// Transporte en tiempo real para el multijugador. Las tres variantes ofrecen
// la misma interfaz (la de la capacidad `room` de Claude):
//   canal.emit(tema, datos) · canal.on(tema, fn) · canal.presence(parche)
//   canal.peers() · canal.onPeers(fn) · canal.connected() · canal.leave()
//
// - Dentro de Claude: `room` conecta a todas las personas con el enlace abierto.
// - En la web (Hostinger u otro hosting): un servidor MQTT público por
//   WebSocket seguro conecta navegadores de distintos dispositivos. Es gratis
//   y sin cuentas, pero público: cualquiera que conozca el canal puede leer o
//   escribir, así que el juego valida todo lo que recibe.
// - Si no hay ninguno (o con ?red=local): BroadcastChannel entre pestañas del
//   mismo navegador, para probar.
import { MqttClient } from './mqtt.js';
import { RelayClient, relayUrl } from './relay.js';

/** Servidores MQTT públicos por WebSocket seguro, en orden de preferencia. */
/** Índice del repetidor propio (api/relay.php) entre los servidores del transporte. */
export const RELAY_INDEX = -2;
/** Nombres cortos de los servidores (diagnóstico de conexión). */
export const BROKER_NAMES = ['EMQX', 'HiveMQ', 'Eclipse'];
export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt'];
/** Prefijo de los temas MQTT del juego (cambia con incompatibilidades de protocolo). */
export const TOPIC_PREFIX = 'trinchera-ssuav/v1';

const HEARTBEAT_MS = 1500;
/** Tras este silencio, un par se marca «reconectando» (sigue en la lista). */
export const STALE_MS = 4000;
/** Vestíbulo: se olvida a quien lleva este tiempo sin dar señales. */
const LOBBY_TIMEOUT_MS = 6000;
/** Salas: la plaza se reserva este tiempo para que pueda volver a conectar. */
export const ROOM_TIMEOUT_MS = 15000;

const hasWindow = typeof window !== 'undefined';

/**
 * Identidad de esta página: la misma mientras siga abierta, también tras un
 * corte de conexión (el cliente MQTT se reconecta solo y la presencia vuelve
 * con el mismo par, así que conserva su plaza en la sala).
 */
const PAGE_PEER = Math.random().toString(36).slice(2, 12);
function tabPeerId() {
  return PAGE_PEER;
}

/**
 * Elige el transporte. `prefer`: 'local' (solo pestañas), un índice de
 * servidor MQTT (el del anfitrión, que llega en el enlace de invitación) o
 * nada (el primero que responda).
 */
export async function connectTransport({ prefer = null, brokerUrl = null, peerId = null, brokers = null } = {}) {
  // `brokers`: otra lista de servidores en lugar de BROKERS (para pruebas: ?brokers=ws://…,ws://…)
  const list = Array.isArray(brokers) && brokers.length ? brokers : BROKERS;
  const pid = peerId || tabPeerId();
  const claude = hasWindow ? window.claude : null;
  if (claude && typeof claude.use === 'function') {
    try {
      const room = await claude.use('room');
      if (room) return new ClaudeTransport(room);
    } catch {
      /* sin room: probamos las alternativas */
    }
  }
  if (prefer !== 'local' && typeof WebSocket !== 'undefined') {
    // El repetidor de la propia web (si la hay): una vía más que llega siempre que llegue la página
    const relay = relayUrl();
    const viaRelay = (t) => {
      if (!relay) return t;
      new RelayClient(relay).connect(5000).then(
        (c) => t.addClient(c, RELAY_INDEX),
        () => t.retryLater(RELAY_INDEX),
      );
      return t;
    };
    // Servidor propio o de pruebas (?broker=ws://…): solo ese (y el repetidor)
    if (brokerUrl) {
      try {
        const client = await new MqttClient(brokerUrl, { clientId: `trinchera-${tabPeerId()}-${Math.random().toString(36).slice(2, 6)}` }).connect(5000);
        return viaRelay(new MqttTransport(client, -1, brokerUrl, pid));
      } catch {
        /* sigue con los públicos */
      }
    }
    const order = Number.isInteger(prefer) && list[prefer] ? [prefer, ...list.keys()].filter((v, i, a) => a.indexOf(v) === i) : [...list.keys()];
    // A todos los servidores a la vez (doc de red v2): el preferido es el
    // principal (va en los enlaces), pero se queda conectado a todos los que
    // respondan y lo envía todo por todos. Así dos jugadores se ven con que
    // compartan uno, aunque a uno de ellos no le llegue el del otro
    const attempts = order.map((i) => new MqttClient(list[i], { clientId: `trinchera-${tabPeerId()}-${Math.random().toString(36).slice(2, 6)}` }).connect(5000));
    // El repetidor va el último: es el principal solo si no llega ningún servidor público
    const idx = [...order];
    if (relay) {
      attempts.push(new RelayClient(relay).connect(5000));
      idx.push(RELAY_INDEX);
    }
    const won = await firstByPreference(attempts.map((p) => () => p), { keep: true });
    if (won) {
      const t = new MqttTransport(won.value, idx[won.index], null, pid, list);
      attempts.forEach((p, k) => {
        if (k === won.index) return;
        p.then(
          (c) => t.addClient(c, idx[k]),
          () => t.retryLater(idx[k]),
        );
      });
      return t;
    }
  }
  if (typeof BroadcastChannel !== 'undefined') return new LocalTransport(pid);
  return null;
}

/**
 * Lanza todos los intentos a la vez y se queda con el primero de la lista que
 * funcione: el n.º 2 solo gana si el n.º 1 ya ha fallado (todos los jugadores
 * deben acabar en el mismo servidor para verse). Así, si el preferido no
 * responde, no hay que esperar 5 s por cada uno, uno detrás de otro. Los que
 * conectan y no se usan se cierran. Devuelve { value, index } o null.
 */
export function firstByPreference(starts, { keep = false } = {}) {
  return new Promise((resolve) => {
    const n = starts.length;
    const state = new Array(n).fill('wait');
    const values = new Array(n);
    let done = false;
    const settle = () => {
      if (done) return;
      for (let k = 0; k < n; k++) {
        if (state[k] === 'wait') return; // uno preferido aún puede llegar
        if (state[k] === 'ok') {
          done = true;
          if (!keep) for (let j = 0; j < n; j++) if (j !== k && state[j] === 'ok') values[j]?.close?.();
          resolve({ value: values[k], index: k });
          return;
        }
      }
      done = true;
      resolve(null);
    };
    starts.forEach((start, k) => {
      let p;
      try {
        p = Promise.resolve(start());
      } catch (err) {
        p = Promise.reject(err);
      }
      p.then(
        (v) => {
          values[k] = v;
          state[k] = 'ok';
          if (done && !keep) v?.close?.(); // llegó tarde: ya se eligió otro
          settle();
        },
        () => {
          state[k] = 'fail';
          settle();
        },
      );
    });
    if (!n) resolve(null);
  });
}

/** Etiqueta de esta pestaña dentro de un canal (o null si aún no se sabe). */
export function selfPeer(channel) {
  const me = channel.peers().find((p) => p.sameTab);
  return me ? me.peer : null;
}

class ClaudeTransport {
  constructor(room) {
    this.kind = 'claude';
    this.lobby = room;
  }

  join(name) {
    return this.lobby.join(name);
  }
}

// ---------------------------------------------- buses (por dónde viajan)

/** Pestañas del mismo navegador. */
class LocalBus {
  constructor(name) {
    this.bc = new BroadcastChannel(`dominia:${name}`);
    this.fn = null;
    this.bc.onmessage = (e) => this.fn?.(e.data);
  }

  send(m) {
    this.bc?.postMessage(m);
  }

  onMessage(fn) {
    this.fn = fn;
  }

  connected() {
    return !!this.bc;
  }

  onConnection(fn) {
    queueMicrotask(() => fn(this.connected()));
    return () => {};
  }

  close() {
    this.bc?.close();
    this.bc = null;
  }
}

/** Un tema MQTT por canal, compartido por todos sus pares. */
/** Número de mensaje de esta página (con el par, identifica cada mensaje para descartar copias). */
let MSG_SEQ = 0;
/** Copias recientes que se recuerdan por canal para descartar las repetidas. */
const DEDUPE_KEEP = 4096;
/** Un par «solo por el repetidor»: oído por él hace menos de esto y por ningún servidor público. */
const RELAY_ONLY_MS = 5000;

/**
 * Canal sobre uno o varios servidores MQTT a la vez (los del transporte, y
 * los que se le sumen después): publica en todos y entrega cada mensaje una
 * sola vez (por su par y su número `k`; los que no lo llevan, tal cual).
 */
class MqttBus {
  constructor(transport, name) {
    this.transport = transport;
    this.topic = `${TOPIC_PREFIX}/c/${name}`;
    this.fn = null;
    this.links = []; // { client, unsubMsg, unsubState }
    this.seen = new Set();
    this.order = [];
    this.connFns = new Set();
    this.wasOn = false;
    // Por dónde se oye a cada par: { m: último por un servidor público, r: último por el repetidor }
    this.via = new Map();
    this._viaPrune = 0;
    this._pN = 0;
    for (const c of transport.clients) this.attach(c.client);
    transport.buses.add(this);
  }

  /** Suma un servidor más (al conectar tarde o al volver). */
  attach(client) {
    if (this.links.some((l) => l.client === client)) return;
    const unsubMsg = client.onMessage((topic, payload) => {
      if (topic !== this.topic) return;
      let m;
      try {
        m = JSON.parse(payload);
      } catch {
        return;
      }
      if (m && typeof m === 'object' && typeof m.peer === 'string' && m.peer !== this.transport.peerId) {
        let v = this.via.get(m.peer);
        if (!v) this.via.set(m.peer, (v = { m: 0, r: 0 }));
        if (client.isRelay) {
          v.r = Date.now();
          // Alguien que solo llega por el repetidor: a ritmo rápido ya
          if (Date.now() - v.m > RELAY_ONLY_MS) client._wake?.();
        } else v.m = Date.now();
      }
      if (m && typeof m === 'object' && typeof m.peer === 'string' && m.k != null) {
        const key = `${m.peer}|${m.k}`;
        if (this.seen.has(key)) return;
        this.seen.add(key);
        this.order.push(key);
        if (this.order.length > DEDUPE_KEEP) this.seen.delete(this.order.shift());
      }
      this.fn?.(m);
    });
    const unsubState = client.onState(() => this._state());
    this.links.push({ client, unsubMsg, unsubState });
    client.subscribe(this.topic);
    this._state();
  }

  send(m) {
    const data = JSON.stringify({ ...m, k: ++MSG_SEQ });
    // Por el repetidor: la presencia siempre (así se encuentra a quien solo
    // llega por él) y lo demás solo si hace falta
    // (sin nadie que dependa de él, la presencia periódica va uno de cada tres latidos)
    const relay = this.needsRelay() || m.t === 'hola' || m.t === 'adios' || (m.t === 'p' && this._pN++ % 3 === 0);
    for (const l of this.links) {
      if (!l.client.isConnected || (l.client.isRelay && !relay)) continue;
      l.client.publish(this.topic, data);
    }
  }

  /**
   * ¿Hay que mandarlo todo también por el repetidor? Si no llegamos a ningún
   * servidor público, o si algún par solo se oye por el repetidor (no
   * comparte ningún servidor público con nosotros).
   */
  needsRelay() {
    if (!this.links.some((l) => l.client.isConnected && !l.client.isRelay)) return true;
    const now = Date.now();
    let need = false;
    for (const [peer, v] of this.via) {
      if (now - v.r < RELAY_ONLY_MS && now - v.m > RELAY_ONLY_MS) need = true;
      else if (now - Math.max(v.r, v.m) > 60000 && now - this._viaPrune > 10000) this.via.delete(peer);
    }
    if (now - this._viaPrune > 10000) this._viaPrune = now;
    return need;
  }

  /** Pares que solo se oyen por el repetidor (diagnóstico). */
  relayOnlyPeers() {
    const now = Date.now();
    return [...this.via].filter(([, v]) => now - v.r < RELAY_ONLY_MS && now - v.m > RELAY_ONLY_MS).map(([p]) => p);
  }

  onMessage(fn) {
    this.fn = fn;
  }

  connected() {
    return this.links.some((l) => l.client.isConnected);
  }

  /** Conectado si lo está con al menos un servidor; avisa al cambiar. */
  _state() {
    const on = this.connected();
    if (on === this.wasOn) return;
    this.wasOn = on;
    for (const fn of [...this.connFns]) fn(on);
  }

  onConnection(fn) {
    queueMicrotask(() => fn(this.connected()));
    this.connFns.add(fn);
    return () => this.connFns.delete(fn);
  }

  close() {
    this.transport.buses.delete(this);
    for (const l of this.links) {
      l.unsubMsg();
      l.unsubState();
      l.client.unsubscribe(this.topic);
    }
    this.links = [];
    this.connFns.clear();
    this.fn = null;
  }
}

class LocalTransport {
  constructor(peerId = tabPeerId()) {
    this.kind = 'local';
    this.peerId = peerId;
    this.lobby = new PeerChannel(new LocalBus('vestibulo'), this.peerId, { timeout: LOBBY_TIMEOUT_MS });
  }

  async join(name) {
    return new PeerChannel(new LocalBus(`sala:${name}`), this.peerId, { timeout: ROOM_TIMEOUT_MS });
  }

  close() {
    this.lobby.leave();
  }
}

export class MqttTransport {
  constructor(client, brokerIndex, brokerUrl = null, peerId = tabPeerId(), list = BROKERS) {
    this.kind = 'mqtt';
    this.list = list;
    /** El servidor principal (el que va en los enlaces); `clients`, todos a los que está conectado. */
    this.client = client;
    this.clients = [{ client, index: brokerIndex }];
    if (client.isRelay) this._pace(client);
    this.buses = new Set();
    /** Índice en BROKERS (va en el enlace de invitación), -1 si es uno propio (brokerUrl) o RELAY_INDEX (el repetidor). */
    this.brokerIndex = brokerIndex;
    this.brokerUrl = brokerUrl || list[brokerIndex];
    this.peerId = peerId;
    this.closed = false;
    this._retries = new Map();
    this.lobby = new PeerChannel(new MqttBus(this, 'vestibulo'), this.peerId, { timeout: LOBBY_TIMEOUT_MS });
  }

  /** Índices de los servidores a los que está conectado ahora. */
  brokers() {
    return this.clients.filter((c) => c.client.isConnected).map((c) => c.index);
  }

  /** Otro servidor que ha respondido: los canales abiertos también lo usan. */
  addClient(client, index) {
    if (this.closed || this.clients.some((c) => c.index === index)) {
      client.close();
      return;
    }
    this.clients.push({ client, index });
    if (client.isRelay) this._pace(client);
    for (const bus of this.buses) bus.attach(client);
  }

  /** El repetidor va a ritmo lento mientras ningún canal dependa de él. */
  _pace(client) {
    client.isSlow = () => ![...this.buses].some((b) => b.needsRelay());
  }

  /** Un servidor que no respondió al principio se vuelve a probar cada 45 s. */
  retryLater(index) {
    const isRelay = index === RELAY_INDEX && !!relayUrl();
    if (this.closed || (!isRelay && (index < 0 || !this.list[index])) || this._retries.has(index)) return;
    const timer = setTimeout(() => {
      this._retries.delete(index);
      if (this.closed || this.clients.some((c) => c.index === index)) return;
      (isRelay ? new RelayClient(relayUrl()) : new MqttClient(this.list[index], { clientId: `trinchera-${this.peerId}-${Math.random().toString(36).slice(2, 6)}` }))
        .connect(5000)
        .then(
          (c) => this.addClient(c, index),
          () => this.retryLater(index),
        );
    }, 45000);
    this._retries.set(index, timer);
  }

  async join(name) {
    return new PeerChannel(new MqttBus(this, `sala-${name}`), this.peerId, { timeout: ROOM_TIMEOUT_MS });
  }

  close() {
    this.closed = true;
    for (const t of this._retries.values()) clearTimeout(t);
    this._retries.clear();
    this.lobby.leave();
    for (const c of this.clients) c.client.close();
  }
}

// ------------------------------------------- canal con presencia (común)

/**
 * Presencia por latidos: cada par repite la suya cada 1,5 s; quien calla más
 * de STALE_MS se marca «reconectando» (stale) y, pasado `timeout`, sale de la
 * lista. Al volver con la misma identidad recupera su sitio.
 */
export class PeerChannel {
  constructor(bus, peerId, { timeout = LOBBY_TIMEOUT_MS } = {}) {
    this.bus = bus;
    this.peerId = peerId;
    this.timeout = timeout;
    this.mine = {};
    this.others = new Map(); // peer → { presence, updatedAt, lastSeen }
    this.topics = new Map(); // tema → Set(fn)
    this.peerFns = new Set();
    this.open = true;
    bus.onMessage((m) => this._recv(m));
    this._hb = setInterval(() => {
      this._send({ t: 'p', presence: this.mine });
      this._expire();
    }, HEARTBEAT_MS);
    // Al volver la conexión, se anuncia de nuevo (los demás responden con la suya).
    // Si el corte era nuestro, los demás no se han ido: se les da margen para
    // volver a dar señales antes de quitarlos de la lista.
    this._unConn = bus.onConnection((on) => {
      if (!on || !this.open) return;
      const grace = Date.now() - STALE_MS - 1;
      for (const info of this.others.values()) info.lastSeen = Math.max(info.lastSeen, grace);
      this._send({ t: 'hola', presence: this.mine });
    });
    this._onHide = () => this.leave();
    if (hasWindow) window.addEventListener('pagehide', this._onHide);
    this._send({ t: 'hola', presence: this.mine });
  }

  _send(m) {
    if (this.open) this.bus.send({ ...m, peer: this.peerId });
  }

  _recv(m) {
    if (!m || typeof m !== 'object' || typeof m.peer !== 'string' || m.peer === this.peerId) return;
    if (m.t === 'p' || m.t === 'hola') {
      const prev = this.others.get(m.peer);
      const presence = m.presence && typeof m.presence === 'object' ? m.presence : {};
      const changed = !prev || JSON.stringify(prev.presence) !== JSON.stringify(presence);
      const wasStale = prev && Date.now() - prev.lastSeen > STALE_MS;
      this.others.set(m.peer, {
        presence: Object.freeze({ ...presence }),
        updatedAt: changed ? Date.now() : prev.updatedAt,
        lastSeen: Date.now(),
      });
      if (m.t === 'hola') this._send({ t: 'p', presence: this.mine });
      if (!prev) this._notify({ joined: [this._peer(m.peer)] });
      else if (changed || wasStale) this._notify({ updated: [this._peer(m.peer)] });
    } else if (m.t === 'adios') {
      if (this.others.delete(m.peer)) this._notify({ left: [{ peer: m.peer, presence: {} }] });
    } else if (m.t === 'e' && typeof m.topic === 'string') {
      const info = this.others.get(m.peer);
      if (info) info.lastSeen = Date.now();
      this._deliver(m.topic, m.data, m.peer, false);
    }
  }

  _expire() {
    // Sin conexión no sabemos nada de los demás: no se les da por ido
    if (!this.bus.connected()) return;
    const now = Date.now();
    const left = [];
    const stale = [];
    for (const [peer, info] of this.others) {
      const quiet = now - info.lastSeen;
      if (quiet > this.timeout) {
        this.others.delete(peer);
        left.push({ peer, presence: info.presence });
      } else if (quiet > STALE_MS && !info.flagged) {
        info.flagged = true;
        stale.push(this._peer(peer));
      } else if (quiet <= STALE_MS && info.flagged) {
        info.flagged = false;
        stale.push(this._peer(peer));
      }
    }
    if (left.length || stale.length) this._notify({ left, updated: stale });
  }

  _peer(peer) {
    if (peer === this.peerId) {
      return { peer, presence: this.mine, isMe: true, sameTab: true, by: null, kind: 'viewer', guest: false, updatedAt: Date.now(), stale: !this.connected() };
    }
    const info = this.others.get(peer);
    const quiet = info ? Date.now() - info.lastSeen : Infinity;
    return { peer, presence: info ? info.presence : {}, isMe: false, sameTab: false, by: null, kind: 'viewer', guest: false, updatedAt: info ? info.updatedAt : 0, stale: quiet > STALE_MS };
  }

  _deliver(topic, data, peer, mine) {
    const fns = this.topics.get(topic);
    if (!fns) return;
    const msg = { topic, data, peer, isMe: mine, sameTab: mine, by: null, kind: 'viewer', guest: false };
    for (const fn of [...fns]) fn(msg);
  }

  _notify({ joined = [], left = [], updated = [] }) {
    const change = { peers: this.peers(), joined, left, updated };
    for (const fn of [...this.peerFns]) fn(change);
  }

  emit(topic, data) {
    this._send({ t: 'e', topic, data });
    queueMicrotask(() => this._deliver(topic, data, this.peerId, true));
    return Promise.resolve();
  }

  on(topic, fn) {
    if (!this.topics.has(topic)) this.topics.set(topic, new Set());
    this.topics.get(topic).add(fn);
    return () => this.topics.get(topic)?.delete(fn);
  }

  presence(patch) {
    const next = { ...this.mine };
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) delete next[k];
      else next[k] = v;
    }
    this.mine = Object.freeze(next);
    this._send({ t: 'p', presence: this.mine });
    queueMicrotask(() => this._notify({ updated: [this._peer(this.peerId)] }));
    return Promise.resolve();
  }

  peers() {
    return [this._peer(this.peerId), ...[...this.others.keys()].map((p) => this._peer(p))];
  }

  onPeers(fn) {
    this.peerFns.add(fn);
    queueMicrotask(() => fn({ peers: this.peers(), joined: this.peers(), left: [], updated: [] }));
    return () => this.peerFns.delete(fn);
  }

  connected() {
    return this.open && this.bus.connected();
  }

  /** fn(true|false) al conectar o perder la conexión (MQTT); con pestañas, siempre true. */
  onConnection(fn) {
    return this.bus.onConnection(fn);
  }

  leave() {
    if (!this.open) return Promise.resolve();
    this._send({ t: 'adios' });
    this.open = false;
    clearInterval(this._hb);
    this._unConn?.();
    if (hasWindow) window.removeEventListener('pagehide', this._onHide);
    this.bus.close();
    this.topics.clear();
    this.peerFns.clear();
    return Promise.resolve();
  }
}
