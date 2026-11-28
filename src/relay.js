// Cliente del repetidor propio (api/relay.php) con la misma forma que
// MqttClient (subscribe, publish, onMessage, onState, isConnected, close):
// MqttBus lo usa como un servidor más. Recibe con peticiones de espera larga
// (una abierta a la vez, con todos los canales) y publica en tandas.

const WAIT_MS = 5000; // espera larga en el servidor
const TIMEOUT_MS = 12000; // la petición entera (si no, se da por perdida)
const BATCH_MS = 12; // los mensajes de un mismo momento van juntos
// Ritmo lento (nadie depende del repetidor: solo sirve para descubrir a quien
// llegue solo por él): una consulta cada SLOW_MS como mucho
const SLOW_MS = 2000;

export class RelayClient {
  constructor(url, { fetchImpl = globalThis.fetch?.bind(globalThis) } = {}) {
    this.url = url;
    this.fetch = fetchImpl;
    this.isRelay = true;
    this.isConnected = false;
    this.closed = false;
    this.topics = new Map(); // canal → último id visto (-1: desde ahora)
    this.msgFns = new Set();
    this.stateFns = new Set();
    this.top = -1; // último id del servidor que conocemos
    this.queue = [];
    this._sending = false;
    this._flushT = 0;
    this._poll = null; // AbortController de la espera abierta
    this._fails = 0;
    this._wake = null;
    this._looping = false;
    /** ¿Ritmo lento? Lo decide quien lo usa (el transporte); por defecto, no. */
    this.isSlow = () => false;
  }

  /** Primera petición: si responde, queda conectado y empieza a escuchar. */
  async connect(timeout = 5000) {
    const r = await this._post({ rx: {} }, timeout);
    if (!r || typeof r.top !== 'number') throw new Error('sin repetidor');
    this.top = r.top;
    this._setState(true);
    this._loop();
    return this;
  }

  subscribe(topic) {
    if (this.topics.has(topic)) return;
    // Desde lo último que sabemos del servidor: no se pierde lo publicado mientras
    this.topics.set(topic, this.top);
    this._restartPoll();
  }

  unsubscribe(topic) {
    this.topics.delete(topic);
  }

  publish(topic, payload) {
    if (this.closed) return;
    this.queue.push([topic, payload]);
    if (!this._flushT) this._flushT = setTimeout(() => this._flush(), BATCH_MS);
  }

  onMessage(fn) {
    this.msgFns.add(fn);
    return () => this.msgFns.delete(fn);
  }

  onState(fn) {
    this.stateFns.add(fn);
    return () => this.stateFns.delete(fn);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this._flushT);
    this._poll?.abort();
    this._wake?.();
    this._setState(false);
  }

  // ----------------------------------------------------------------

  _setState(on) {
    if (on === this.isConnected) return;
    this.isConnected = on;
    for (const fn of [...this.stateFns]) fn(on);
  }

  async _post(body, timeout, ctrl = new AbortController()) {
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await this.fetch(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: ctrl.signal,
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async _flush() {
    this._flushT = 0;
    if (this._sending || !this.queue.length || this.closed) return;
    this._sending = true;
    const batch = this.queue.splice(0, 64);
    const r = await this._post({ tx: batch }, TIMEOUT_MS);
    this._sending = false;
    if (r && typeof r.top === 'number') this.top = Math.max(this.top, r.top);
    if (this.queue.length && !this._flushT) this._flushT = setTimeout(() => this._flush(), 0);
  }

  /** Corta la espera abierta para volver a pedir con los canales nuevos. */
  _restartPoll() {
    if (this._poll) {
      this._restart = true;
      this._poll.abort();
    }
    this._wake?.();
  }

  async _loop() {
    if (this._looping) return;
    this._looping = true;
    while (!this.closed) {
      if (!this.topics.size) {
        // Nada que escuchar: a esperar a que alguien se suscriba
        await new Promise((r) => {
          this._wake = r;
        });
        this._wake = null;
        continue;
      }
      const ctrl = new AbortController();
      this._poll = ctrl;
      this._restart = false;
      const r = await this._post({ rx: Object.fromEntries(this.topics), w: WAIT_MS }, TIMEOUT_MS, ctrl);
      this._poll = null;
      if (this.closed) break;
      if (r && Array.isArray(r.m)) {
        this._fails = 0;
        this._setState(true);
        for (const [topic, id, data] of r.m) {
          const seen = this.topics.get(topic);
          if (seen === undefined || id <= seen) continue;
          this.topics.set(topic, id);
          for (const fn of [...this.msgFns]) fn(topic, data);
        }
        if (typeof r.top === 'number') {
          this.top = Math.max(this.top, r.top);
          // Sin mensajes, todos los canales llegan hasta donde está el servidor
          if (!r.m.length) for (const [t, v] of this.topics) if (v < r.top) this.topics.set(t, r.top);
        }
        // Ritmo lento: espera antes de la siguiente (a trozos, por si hay que acelerar)
        for (let waited = 0; waited < SLOW_MS && !this.closed && this.isSlow() && !this._restart; waited += 250) {
          await new Promise((r2) => {
            const t = setTimeout(r2, 250);
            this._wake = () => {
              clearTimeout(t);
              r2();
            };
          });
          this._wake = null;
        }
        continue;
      }
      // Cortada a propósito (canal nuevo): otra vez, sin esperar
      if (this._restart) continue;
      // Fallo: se reintenta con espera creciente y, tras dos, se da por desconectado
      this._fails++;
      if (this._fails >= 2) this._setState(false);
      await new Promise((r2) => {
        const t = setTimeout(r2, Math.min(15000, 500 * 2 ** this._fails));
        this._wake = () => {
          clearTimeout(t);
          r2();
        };
      });
      this._wake = null;
    }
    this._looping = false;
  }
}

/** Dónde está el repetidor (la API de la propia web) o null (Claude, archivo local o sin fetch). */
export function relayUrl() {
  if (typeof location === 'undefined' || typeof fetch === 'undefined') return null;
  if (!/^https?:$/.test(location.protocol)) return null;
  if (/claude\.ai$|claudeusercontent\.com$/.test(location.hostname)) return null;
  try {
    return new URL('api/relay.php', location.href).toString();
  } catch {
    return null;
  }
}
