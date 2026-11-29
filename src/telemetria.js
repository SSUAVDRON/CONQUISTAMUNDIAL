// Estadísticas anónimas de cómo empiezan las partidas (plan de pulido P2-02):
// modo, cuándo se elige la salida, casillas al minuto, cuándo se funda el
// ayuntamiento, la primera orden de la reserva, la primera mejora y cómo
// acaba. Solo se manda el tramo (p. ej. «30-60» s), nunca quién juega: el
// servidor (api/telemetria.php) suma recuentos por día. Solo en la web, con
// el ajuste «Estadísticas anónimas» encendido y sin «No rastrear» ni GPC.
import { TICK_MS } from './config.js';

const API = 'api/telemetria.php';

/** Tramo de segundos para fundación, reserva y mejora. */
export function secondsBucket(s) {
  if (s == null) return 'nunca';
  return s < 30 ? '0-30' : s < 60 ? '30-60' : s < 120 ? '60-120' : s < 300 ? '120-300' : '300+';
}

/** Tramo de lo que se tarda en elegir la salida. */
export function spawnBucket(s) {
  if (s == null) return 'auto';
  return s < 5 ? '0-5' : s < 10 ? '5-10' : s < 20 ? '10-20' : '20+';
}

/** Tramo de casillas al minuto de partida. */
export function tilesBucket(n) {
  return n < 100 ? '<100' : n < 300 ? '100-300' : n < 1000 ? '300-1000' : n < 3000 ? '1000-3000' : '3000+';
}

/** ¿Pide el navegador que no se rastree? (No rastrear o Control global de privacidad) */
export function privacyRequested(nav = typeof navigator !== 'undefined' ? navigator : null) {
  return !!nav && (nav.doNotTrack === '1' || nav.globalPrivacyControl === true);
}

export class Telemetry {
  /** `enabled()`: si se puede mandar ahora (web, ajuste encendido, sin «No rastrear»). */
  constructor({ enabled = () => false, fetchFn = typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null, base = '' } = {}) {
    this.enabled = enabled;
    this.fetch = fetchFn;
    this.url = `${base}${API}`;
    this.queue = [];
    this.g = null;
  }

  _push(e, v) {
    if (!this.g || this.g.sent.has(e)) return;
    this.g.sent.add(e);
    this.queue.push({ e, v });
  }

  /** Empieza a seguir una partida (`mode`: rapida, ia, tutorial, reto, clasificatoria u online). */
  start(game, mode) {
    this.finish(null);
    this.g = { game, sent: new Set(), spawnS: null, play0: null, capitals: !!game?.rules?.capitals };
    this._push('partida', mode);
  }

  /** Cada fotograma (barato): anota lo que pase por primera vez. */
  watch(game, human) {
    const g = this.g;
    if (!g || g.game !== game || !human) return;
    if (game.phase === 'spawn') {
      if (human.spawned && g.spawnS == null) g.spawnS = (game.ticks * TICK_MS) / 1000;
      return;
    }
    if (game.phase !== 'playing') return;
    if (g.play0 == null) {
      g.play0 = game.ticks;
      this._push('salida', spawnBucket(g.spawnS));
    }
    const s = ((game.ticks - g.play0) * TICK_MS) / 1000;
    if (s >= 60) this._push('expansion60', tilesBucket(human.tiles));
    if (g.capitals) {
      if (human.capital) this._push('fundacion', secondsBucket(s));
      if (human.bankLast && human.bankLast.amount > 0) this._push('reserva', secondsBucket(s));
      if ((human.capital?.up || 0) >= 1) this._push('mejora', secondsBucket(s));
    }
  }

  /** Fin de la partida (`result`: victoria, derrota, abandono, tiempo; null si no se sabe) y envío. */
  finish(result) {
    const g = this.g;
    if (!g) return;
    if (g.capitals && g.play0 != null) for (const e of ['fundacion', 'reserva', 'mejora']) this._push(e, 'nunca');
    if (result) this._push('fin', result);
    this.g = null;
    this.flush();
  }

  /** Manda lo pendiente (en segundo plano; si falla, se pierde: son solo recuentos). */
  flush() {
    if (!this.queue.length) return;
    const eventos = this.queue.splice(0, 12);
    if (!this.enabled() || !this.fetch) return;
    try {
      this.fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'contar', eventos }), keepalive: true, cache: 'no-store' }).catch(() => {});
    } catch {
      /* sin red: nada */
    }
    if (this.queue.length) this.flush();
  }
}
