// Estadísticas anónimas de cómo empiezan las partidas (plan de pulido P2-02):
// modo, cuándo se elige la salida, casillas al minuto, cuándo se funda el
// ayuntamiento, la primera orden de la reserva, la primera mejora y cómo
// acaba. Y, desde la fase 6, el rendimiento: en los minutos 1, 5, 10 y 15,
// los fps (mediana), el fotograma lento (p95, en ms) y los ms que tarda cada
// turno de la simulación, juntos con el tipo de dispositivo (móvil, tableta u
// ordenador) y el papel (contra la IA, anfitrión o invitado de una sala), para
// saber dónde y cuándo hay lag. Solo se manda el tramo (p. ej. «30-60» s), nunca quién juega: el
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

/** Tramo de fps (mediana de los últimos segundos). */
export function fpsBucket(fps) {
  return fps < 20 ? '<20' : fps < 30 ? '20-30' : fps < 45 ? '30-45' : fps < 55 ? '45-55' : '55+';
}

/** Tramo del fotograma lento (p95, en ms). */
export function slowBucket(ms) {
  return ms < 25 ? '<25' : ms < 40 ? '25-40' : ms < 70 ? '40-70' : ms < 120 ? '70-120' : '120+';
}

/** Tramo de lo que tarda un turno de la simulación (ms). */
export function turnBucket(ms) {
  return ms < 2 ? '<2' : ms < 5 ? '2-5' : ms < 10 ? '5-10' : ms < 20 ? '10-20' : '20+';
}

/** Humanos en la sala. */
export function playersBucket(n) {
  return n <= 1 ? '1' : n === 2 ? '2' : n <= 4 ? '3-4' : n <= 8 ? '5-8' : '9+';
}

/** Tramo de lo que se espera en la cola en línea (segundos) hasta encontrar partida o dejar de buscar. */
export function queueWaitBucket(s) {
  return s < 15 ? '0-15' : s < 30 ? '15-30' : s < 60 ? '30-60' : s < 120 ? '60-120' : '120+';
}

/** Tipo de dispositivo: «movil», «tableta» o «pc» (por el puntero y el tamaño de la pantalla). */
export function deviceKind(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return 'pc';
  const coarse = !!win.matchMedia?.('(pointer: coarse)').matches;
  if (!coarse) return 'pc';
  const side = Math.min(win.screen?.width || win.innerWidth || 0, win.screen?.height || win.innerHeight || 0);
  return side && side < 600 ? 'movil' : 'tableta';
}

/** Minutos de partida en que se mide el rendimiento. */
export const PERF_MINUTES = [1, 5, 10, 15];

/** Percentil `q` (0-1) de una lista de números. */
function percentile(list, q) {
  if (!list.length) return 0;
  const a = Float64Array.from(list).sort();
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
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

  /**
   * Un recuento suelto, fuera de una partida: de la cola en línea, cuánto se
   * esperó hasta encontrar partida (`cola_espera`) o hasta dejar de buscar
   * (`cola_cancela`), si se quedó sin rivales (`cola_fin`) y por qué se anuló
   * una clasificatoria (`anulada`). Como todo lo demás: solo el tramo, nunca quién.
   */
  count(e, v) {
    this.queue.push({ e, v });
    this.flush();
  }

  /**
   * Empieza a seguir una partida (`mode`: rapida, ia, tutorial, reto,
   * clasificatoria u online). `ctx`: { device ('movil', 'tableta', 'pc'),
   * role ('ia', 'anf', 'inv'), humans (en la sala) }.
   */
  start(game, mode, ctx = {}) {
    this.finish(null);
    const role = ctx.role || 'ia';
    this.g = { game, sent: new Set(), spawnS: null, play0: null, capitals: !!game?.rules?.capitals, perf: { tag: `${ctx.device || 'pc'}.${role}`, frames: [], simMs: 0, simTicks: 0 } };
    this._push('partida', mode);
    if (role !== 'ia') this._push('sala', playersBucket(ctx.humans || 1));
  }

  /** Lo que tardó un fotograma (ms, de uno al siguiente). Barato: guarda los últimos ~10 s. */
  frame(ms) {
    const P = this.g?.perf;
    if (!P || !(ms > 0) || ms > 2000) return;
    P.frames.push(ms);
    if (P.frames.length > 900) P.frames.splice(0, P.frames.length - 600);
  }

  /** Tiempo de simulación de este fotograma (`ms`) y turnos que avanzó (`ticks`). */
  sim(ms, ticks) {
    const P = this.g?.perf;
    if (!P) return;
    P.simMs += ms;
    P.simTicks += ticks;
  }

  /** Rendimiento al llegar a un minuto de PERF_MINUTES: fps, fotograma lento y ms por turno. */
  _perfMark(m) {
    const P = this.g.perf;
    if (P.frames.length >= 30) {
      const fps = 1000 / percentile(P.frames, 0.5);
      this._push(`fps_m${m}`, `${P.tag}.${fpsBucket(fps)}`);
      this._push(`lento_m${m}`, `${P.tag}.${slowBucket(percentile(P.frames, 0.95))}`);
    }
    if (P.simTicks >= 10) this._push(`turno_m${m}`, `${P.tag}.${turnBucket(P.simMs / P.simTicks)}`);
    P.frames = [];
    P.simMs = 0;
    P.simTicks = 0;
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
    for (const m of PERF_MINUTES) if (s >= m * 60 && !g.sent.has(`fps_m${m}`) && !g.sent.has(`turno_m${m}`)) this._perfMark(m);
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
