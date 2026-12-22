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
//
// Plan de lanzamiento 0.4: además, los pasos de cada visita (entra → portada →
// juega → acaba), lo que tarda en cargar, cuántos días después de la primera
// vez se vuelve (el primer día se guarda en el dispositivo; solo sale «d1») y
// los fallos (`fault`): versión, dónde, el mensaje limpio y la familia del
// navegador. Los lee el dueño en panel.html (api/panel.php).
import { almacen } from './almacen.js';
import { TICK_MS } from './config.js';

const API = 'api/telemetria.php';
/** En el dispositivo: el primer día que se jugó y el último contado (días desde 1970). */
const KEY_DIAS = 'trinchera.dias';
/** Al cerrar la página a media partida: qué abandono se ha contado, por si luego se sigue. */
const KEY_DEJADA = 'trinchera.dejada';
/** Fallos distintos que se mandan por visita. */
const MAX_FALLOS = 6;
const DIA_MS = 86400000;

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

/** Tramo de lo que tarda en cargar (segundos). */
export function loadBucket(s) {
  return s < 3 ? '0-3' : s < 5 ? '3-5' : s < 10 ? '5-10' : s < 20 ? '10-20' : s < 40 ? '20-40' : '40+';
}

/**
 * Reloj de una carga que empezó en `t0` (ms): al llamarlo da los segundos que
 * ha tardado, o null si la pestaña ha estado oculta en algún momento (el
 * navegador la frena y la cifra no diría nada).
 */
export function loadClock(t0, { doc = typeof document !== 'undefined' ? document : null, now = () => performance.now() } = {}) {
  let hidden = !doc || doc.visibilityState === 'hidden';
  const look = () => {
    if (doc.visibilityState === 'hidden') hidden = true;
  };
  doc?.addEventListener('visibilitychange', look);
  return () => {
    doc?.removeEventListener('visibilitychange', look);
    return hidden ? null : (now() - t0) / 1000;
  };
}

/** Días desde la primera vez que se entró: «d1» es volver al día siguiente. */
export function returnBucket(d) {
  return d <= 0 ? 'd0' : d === 1 ? 'd1' : d < 7 ? 'd2-6' : d === 7 ? 'd7' : d < 30 ? 'd8-29' : 'd30+';
}

/** Tramo de los minutos de partida al acabar. */
export function endBucket(min) {
  return min < 2 ? '0-2' : min < 5 ? '2-5' : min < 10 ? '5-10' : min < 15 ? '10-15' : '15+';
}

/** Modos, en corto (el valor entero cabe en 24 letras). */
const MODO_CORTO = { tutorial: 'tuto', clasificatoria: 'clas' };

/** Familia del navegador, sin versión ni modelo: «ios.safari», «android.chrome», «pc.firefox»… */
export function browserKind(nav = typeof navigator !== 'undefined' ? navigator : null) {
  const ua = String((nav && nav.userAgent) || '');
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && Number(nav.maxTouchPoints) > 1);
  const so = ios ? 'ios' : /Android/.test(ua) ? 'android' : 'pc';
  const app = /SamsungBrowser/.test(ua) ? 'samsung' : /Edg(e|A|iOS)?\//.test(ua) ? 'edge' : /Firefox|FxiOS/.test(ua) ? 'firefox' : /Chrome|CriOS/.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : 'otro';
  return `${so}.${app}`;
}

/**
 * Un fallo listo para mandar, sin nada de nadie: fuera direcciones, correos,
 * números de red y claves (también las de una sala). De la pila, solo la
 * primera línea que es del juego: su función y su posición.
 */
export function cleanFault(e, nav = browserKind()) {
  const limpio = (s, max) =>
    String(s || '')
      .replace(/\b(?:https?|wss?|blob|file|data):[^\s'")]*/gi, '(dirección)')
      .replace(/[^\s@'"]+@[^\s@'"]+/g, '(correo)')
      .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '(ip)')
      .replace(/\b[0-9a-f]{16,}\b/gi, '(clave)')
      .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max);
  // «at pinta (https://…:7201:33)» en Chrome; «pinta@https://…:7201:33» en Safari y Firefox
  let sitio = '';
  for (const l of String((e && e.stack) || '').split('\n')) {
    const m = /^\s*(?:at\s+)?(?:([\w$.<>\s]*?)\s*[(@])?[^\s(]*?:(\d+):(\d+)\)?\s*$/.exec(l);
    if (!m) continue;
    sitio = limpio(`${(m[1] || '').replace(/^(async|new)\s+/, '').trim()} ${m[2]}:${m[3]}`, 60);
    break;
  }
  const version = /^[0-9a-f]{7,12}(-dirty)?/.exec(String((e && e.build) || ''));
  return { version: version ? version[0] : 'desarrollo', donde: limpio(e && e.where, 32) || 'desconocido', mensaje: limpio(e && e.msg, 160) || 'Error', sitio, nav };
}

/** Tipo de dispositivo: «movil», «tableta» o «pc» (por el puntero y el tamaño de la pantalla). */
export function deviceKind(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return 'pc';
  const coarse = !!win.matchMedia?.('(pointer: coarse)').matches;
  if (!coarse) return 'pc';
  const side = Math.min(win.screen?.width || win.innerWidth || 0, win.screen?.height || win.innerHeight || 0);
  return side && side < 600 ? 'movil' : 'tableta';
}

/** Modo de una partida para contarla, de su instantánea (configSnapshot, repeticion.js). */
export function matchMode(config, online = false) {
  if (online) return 'online';
  const c = config || {};
  const rapida = c.modo === 'ia' && c.perfil === 'clasico' && c.mapa === 'mundo' && c.naciones === 90; // como la lanza la portada (home.js)
  return rapida ? 'rapida' : c.modo || 'ia';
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
  constructor({ enabled = () => false, fetchFn = typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null, base = '', storage = almacen() } = {}) {
    this.enabled = enabled;
    this.storage = storage;
    /** Pasos de esta visita ya contados, y fallos ya mandados. */
    this.steps = new Set();
    this.faults = new Set();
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

  /** Un paso de la visita («portada», «juega» o «acaba»), una vez. */
  _step(device, step) {
    if (this.steps.has(step)) return;
    this.steps.add(step);
    this.queue.push({ e: 'visita', v: `${device}.${step}` });
  }

  /** La portada ya está lista. `seconds`: lo que ha tardado (null si no se ha podido medir). */
  visit({ device = 'pc', seconds = null } = {}) {
    if (this.steps.has('portada')) return;
    this._step(device, 'portada');
    if (seconds != null) this.queue.push({ e: 'carga_portada', v: `${device}.${loadBucket(seconds)}` });
    this.flush();
  }

  /** Cuenta que hoy se ha entrado (una vez al día) y cuántos días van desde la primera vez. */
  returnVisit(now = Date.now()) {
    if (!this.enabled() || !this.storage) return;
    const hoy = Math.floor(now / DIA_MS);
    try {
      const [primero, ultimo] = String(this.storage.getItem(KEY_DIAS) || '').split(',').map(Number);
      const desde = primero > 0 && primero <= hoy ? primero : hoy;
      if (ultimo === hoy) return;
      this.storage.setItem(KEY_DIAS, `${desde},${hoy}`);
      this.count('regreso', returnBucket(hoy - desde));
    } catch {
      /* sin sitio para guardarlo no se cuenta (saldría siempre como nuevo) */
    }
  }

  /** Un fallo (lo que apunta errores.js): una vez cada uno, y pocos por visita. */
  fault(e) {
    if (this.g) this._push('fallo_partida', this.g.device);
    if (!this.enabled() || !this.fetch || this.faults.size >= MAX_FALLOS) return;
    const fallo = cleanFault(e);
    const k = `${fallo.donde}|${fallo.mensaje}|${fallo.sitio}`;
    if (this.faults.has(k)) return;
    this.faults.add(k);
    this._send({ accion: 'fallo', fallo });
  }

  /**
   * Empieza a seguir una partida (`mode`: rapida, ia, tutorial, reto, diario,
   * clasificatoria u online). `ctx`: { device ('movil', 'tableta', 'pc'),
   * role ('ia', 'anf', 'inv'), humans (en la sala), loadSeconds (lo que ha
   * tardado en cargar, si se ha medido), retomada ({ desde: turno en que se
   * empezó a jugar }, si se sigue una guardada) }.
   */
  start(game, mode, ctx = {}) {
    this.finish(null);
    const role = ctx.role || 'ia';
    const device = ctx.device || 'pc';
    this.g = { game, mode: MODO_CORTO[mode] || mode, device, sent: new Set(), spawnS: null, play0: null, capitals: !!game?.rules?.capitals, perf: { tag: `${device}.${role}`, frames: [], simMs: 0, simTicks: 0 } };
    if (this._retoma(ctx.retomada)) return;
    this._push('partida', mode);
    if (ctx.loadSeconds != null) this._push('carga_partida', `${device}.${loadBucket(ctx.loadSeconds)}`);
    if (role !== 'ia') this._push('sala', playersBucket(ctx.humans || 1));
  }

  /**
   * Una partida guardada que se sigue ya se contó al empezar: solo falta su
   * final. Si al cerrar la página se contó como abandono, `retoma` lo descuenta.
   */
  _retoma(retomada) {
    let dejada = null;
    try {
      dejada = this.storage?.getItem(KEY_DEJADA);
      if (dejada) this.storage.removeItem(KEY_DEJADA);
    } catch {
      /* sin almacenamiento: no se anotó */
    }
    if (!retomada) return false;
    if (dejada) this.count('retoma', dejada);
    // (lo del principio de la partida ya se contó, o ya no se puede medir)
    for (const e of ['partida', 'salida', 'expansion60', 'fundacion', 'reserva', 'mejora']) this.g.sent.add(e);
    for (const m of PERF_MINUTES) if (((this.g.game.ticks - retomada.desde) * TICK_MS) / 60000 >= m) this.g.sent.add(`fps_m${m}`).add(`lento_m${m}`).add(`turno_m${m}`);
    if (this.g.game.phase === 'playing') this.g.play0 = retomada.desde;
    return true;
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
      this._step(g.device, 'juega');
      // Lo primero sale ya: si el móvil cierra la pestaña de golpe (sin
      // memoria), se ve que la partida empezó y no tuvo final
      this.flush();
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
    if (result) {
      this._push('fin', result);
      if (g.play0 != null) this._push('acaba', `${g.mode}.${result}.${endBucket(((g.game.ticks - g.play0) * TICK_MS) / 60000)}`);
      if (result !== 'abandono' && g.play0 != null) this._step(g.device, 'acaba');
    }
    this.g = null;
    this.flush();
  }

  /** Se cierra la página (`pagehide`). Si el navegador la guarda para volver, la partida sigue. */
  leave({ persisted = false } = {}) {
    const g = this.g;
    if (!persisted && g) {
      const aMedias = g.play0 != null && g.game.phase === 'playing';
      this.finish(aMedias ? 'abandono' : null);
      try {
        if (aMedias) this.storage?.setItem(KEY_DEJADA, `${g.mode}.${endBucket(((g.game.ticks - g.play0) * TICK_MS) / 60000)}`);
      } catch {
        /* sin sitio: si se sigue, constará un abandono de más */
      }
    }
    this.flush();
  }

  /** Manda lo pendiente (en segundo plano; si falla, se pierde: son solo recuentos). */
  flush() {
    if (!this.queue.length) return;
    const eventos = this.queue.splice(0, 12);
    if (!this.enabled() || !this.fetch) return;
    this._send({ accion: 'contar', eventos });
    if (this.queue.length) this.flush();
  }

  _send(body) {
    try {
      this.fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true, cache: 'no-store' }).catch(() => {});
    } catch {
      /* sin red: nada */
    }
  }
}
