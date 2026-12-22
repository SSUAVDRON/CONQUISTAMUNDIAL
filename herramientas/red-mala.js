// Banco de pruebas del multijugador con mala red (plan de lanzamiento, 1.5).
//   node herramientas/red-mala.js [--json]
//
// Juega partidas en línea enteras (NetSync de verdad, cada jugador con su
// simulación) sobre una red de mentira con retraso, vaivenes y pérdidas, con
// el reloj a mano: un minuto de partida cuesta un par de segundos y sale
// siempre lo mismo. Mide lo que nota quien juega:
//   - orden: desde que se manda hasta que se ve aplicada;
//   - parones: ratos de más de 0,3 s sin que avance el juego de un invitado;
//   - relevo: cuánto se para la partida si el anfitrión desaparece sin avisar;
//   - microcortes del anfitrión: si le cuestan el puesto o la partida.
import { TICK_MS } from '../src/config.js';
import { NetSync, stateHash } from '../src/multiplayer.js';
import { ROOM_TIMEOUT_MS, STALE_MS } from '../src/net.js';
import { freeTile, mkGame, wild } from '../tests/arnes-red.js';

/** Redes: retraso de ida (ms), vaivén medio, saltos (probabilidad y ms) y pérdidas. */
export const REDES = {
  buena: { base: 50, vaiven: 10, salto: 0, saltoMs: 0, pierde: 0 },
  normal: { base: 90, vaiven: 35, salto: 0.01, saltoMs: 250, pierde: 0.003 },
  movil: { base: 120, vaiven: 90, salto: 0.03, saltoMs: 450, pierde: 0.01 },
  mala: { base: 200, vaiven: 180, salto: 0.06, saltoMs: 900, pierde: 0.04 },
};
const PASO = 20; // ms de reloj por vuelta (50 fotogramas por segundo)
const LATIDO = 1500; // como PeerChannel

function azar(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Una partida de `n` jugadores sobre la red `R`. */
function monta(n, R, semilla, estados = []) {
  const T = { t: 1000 };
  const rnd = azar(semilla);
  const cola = []; // { en, a, topic, data, de }
  const mudos = new Set();
  const helados = new Set(); // el navegador ha congelado la página (y su conexión)
  const ids = Array.from({ length: n }, (_, i) => `p${i}`);
  const canales = ids.map((peer) => {
    const temas = new Map();
    const c = {
      peer, temas, oido: T.t, otros: new Map(ids.filter((p) => p !== peer).map((p) => [p, T.t])), fnPares: new Set(),
      emit(topic, data) {
        if (mudos.has(peer)) return Promise.resolve();
        const d = JSON.stringify(data);
        for (const otro of canales) {
          if (otro === c || rnd() < R.pierde) continue;
          const tarda = R.base - R.vaiven * Math.log(1 - rnd()) + (rnd() < R.salto ? R.saltoMs * (0.5 + rnd()) : 0);
          cola.push({ en: T.t + tarda, a: otro, topic, d, de: peer });
        }
        return Promise.resolve();
      },
      on(topic, fn) {
        if (!temas.has(topic)) temas.set(topic, new Set());
        temas.get(topic).add(fn);
        return () => temas.get(topic).delete(fn);
      },
      onPeers(fn) {
        c.fnPares.add(fn);
        return () => c.fnPares.delete(fn);
      },
      connected: () => true,
      quiet: () => T.t - c.oido,
      link: () => (mudos.has(peer) ? T.t - c.oido : 0),
      silence: (p) => (c.otros.has(p) ? T.t - c.otros.get(p) : Infinity),
      avisa(x) {
        const cambio = { left: [], joined: [], updated: [], ...x };
        for (const fn of [...c.fnPares]) fn(cambio);
      },
    };
    return c;
  });
  const juegos = ids.map(() => mkGame(n, 9));
  const p2p = new Map(ids.map((p, i) => [p, i + 1]));
  const slots = new Map(ids.map((p, i) => [p, i]));
  const S = ids.map((p, i) => new NetSync(canales[i], juegos[i], { isHost: i === 0, hostPeer: ids[0], myPlayerId: i + 1, mySlot: i, peerToPlayer: p2p, peerToSlot: slots, myPeer: p, succession: ids, now: () => T.t, smooth: true, estado: () => estados[i] || {} }));
  const calla = () => {
    for (const s of S) {
      s._stopTicker?.();
      s._stopTicker = null;
    }
  };
  calla();
  let latido = T.t;
  /** Pasa el reloj `ms`; `cada(t)` tras cada vuelta. */
  const pasa = (ms, cada = () => {}) => {
    for (const fin = T.t + ms; T.t < fin; ) {
      T.t += PASO;
      const ya = [];
      for (let i = cola.length - 1; i >= 0; i--) if (cola[i].en <= T.t) ya.push(...cola.splice(i, 1));
      for (const m of ya.sort((a, b) => a.en - b.en)) {
        if (mudos.has(m.a.peer)) continue;
        m.a.oido = T.t;
        const antes = m.a.otros.get(m.de);
        m.a.otros.set(m.de, T.t);
        if (antes === undefined) m.a.avisa({ joined: [{ peer: m.de }] });
        else if (T.t - antes > STALE_MS) m.a.avisa({ updated: [{ peer: m.de, stale: false }] });
        if (m.topic !== 'latido') for (const fn of [...(m.a.temas.get(m.topic) || [])]) fn({ topic: m.topic, data: JSON.parse(m.d), peer: m.de, isMe: false });
      }
      if (T.t - latido >= LATIDO) {
        latido = T.t;
        for (const c of canales) {
          if (helados.has(c.peer)) {
            c.despierta = T.t + LATIDO; // (como PeerChannel: al despertar, el plazo empieza de nuevo)
            continue;
          }
          c.emit('latido', 0);
          const left = [];
          for (const [p, en] of c.otros) {
            if (T.t - Math.max(en, c.despierta || 0) <= ROOM_TIMEOUT_MS) continue;
            c.otros.delete(p);
            left.push({ peer: p });
          }
          if (left.length) c.avisa({ left });
        }
      }
      for (const [i, s] of S.entries()) if (!helados.has(ids[i])) s.update();
      calla();
      cada(T.t);
    }
  };
  return { T, S, juegos, ids, pasa, mudos, helados, rnd, fin: () => S.forEach((s) => s.stop()) };
}

const pct = (l, p) => (l.length ? l.slice().sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))] : 0);
const uno = (v) => Math.round(v);

/** Todos nacen y se juega hasta pasar el despliegue. */
function abre(x) {
  x.S.forEach((s, i) => s.localIntent({ type: 'action', tile: freeTile(x.juegos[i], 0.1 + 0.2 * i, i + 1), ratio: 0.2 }));
  for (let k = 0; k < 200 && x.juegos.some((g) => g.phase === 'spawn'); k++) x.pasa(1000);
  x.pasa(2000);
}

/** Quien siga en la partida acaba con la misma. */
function mismaPartida(x) {
  const viven = x.S.map((s, i) => [s, x.juegos[i]]).filter(([s], i) => !s.dropped && !x.mudos.has(x.ids[i]));
  const t = Math.min(...viven.map(([, g]) => g.ticks));
  const h = viven.find(([s]) => s.isHost);
  // (se para al anfitrión y los demás le alcanzan)
  if (h) {
    h[0]._flush();
    h[0].update = () => {};
  }
  x.pasa(15e3);
  const meta = h ? h[1].ticks : t;
  return viven.every(([s, g]) => !s.desynced && g.ticks === meta && stateHash(g) === stateHash(viven[0][1]));
}

/** Partida seguida de `seg` segundos: órdenes y parones. */
export function normal(red, { n = 4, seg = 90, semilla = 5 } = {}) {
  const x = monta(n, REDES[red], semilla);
  abre(x);
  const esperas = [];
  const avance = x.juegos.map((g) => [g.ticks, x.T.t]);
  const parones = [];
  const pend = new Map();
  let prox = x.T.t + 500;
  const t0 = x.T.t;
  x.pasa(seg * 1000, (t) => {
    if (t >= prox) {
      prox = t + 700 + x.rnd() * 900;
      const i = 1 + Math.floor(x.rnd() * (n - 1));
      const g = x.juegos[i];
      const tile = wild(g, g.players[i + 1]);
      if (tile >= 0 && !pend.has(i)) {
        x.S[i].localIntent({ type: 'action', tile, ratio: 0.1 });
        const u = [...x.S[i].outbox.keys()].pop();
        if (u) pend.set(i, [u, t]);
      }
    }
    for (const [i, [u, en]] of pend) {
      if (x.S[i].outbox.has(u)) continue;
      esperas.push(t - en);
      pend.delete(i);
    }
    for (let i = 1; i < n; i++) {
      const g = x.juegos[i];
      if (g.ticks === avance[i][0]) continue;
      if (t - avance[i][1] > 300) parones.push(t - avance[i][1]);
      avance[i] = [g.ticks, t];
    }
  });
  const min = ((x.T.t - t0) / 60e3) * (n - 1);
  const out = { orden50: uno(pct(esperas, 0.5)), orden95: uno(pct(esperas, 0.95)), paronesMin: +(parones.length / min).toFixed(1), paronMax: uno(Math.max(0, ...parones)), ritmo: +((x.juegos[1].ticks * TICK_MS) / (x.T.t - 1000)).toFixed(3), igual: mismaPartida(x) };
  x.fin();
  return out;
}

/** `quien` (0: el anfitrión) calla `ms` (Infinity: para siempre). ¿Cuánto se para la partida para los demás, y qué pasa con él? */
export function corte(red, ms, { n = 4, semilla = 5, quien = 0 } = {}) {
  const x = monta(n, REDES[red], semilla);
  abre(x);
  x.pasa(5000);
  const p = x.ids[quien];
  x.mudos.add(p);
  const t0 = x.T.t;
  const ult = x.juegos.map((g) => [g.ticks, t0]);
  let peor = 0;
  x.pasa(40e3, (t) => {
    if (t - t0 >= ms) x.mudos.delete(p);
    for (let i = 1; i < n; i++) {
      if (i === quien) continue;
      if (x.juegos[i].ticks !== ult[i][0]) ult[i] = [x.juegos[i].ticks, t];
      else peor = Math.max(peor, t - ult[i][1]);
    }
  });
  const relevo = x.S.slice(1).some((s) => s.isHost);
  const out = { paron: +(peor / 1000).toFixed(1), relevo, fuera: ms < Infinity && !!x.S[quien].dropped, anfitriones: x.S.filter((s, i) => s.isHost && !x.mudos.has(x.ids[i])).length, igual: mismaPartida(x) };
  x.fin();
  return out;
}

/**
 * El móvil de `quien` (0: el anfitrión) pasa a segundo plano y el navegador lo
 * congela `congela` ms después, hasta que vuelve a los `ms`. `estados`: cómo
 * está cada jugador ({ movil, oculto }).
 */
export function segundoPlano(red, ms, { n = 4, semilla = 5, quien = 0, congela = 40, estados = [] } = {}) {
  const como = Array.from({ length: n }, (_, i) => ({ movil: i === quien, oculto: false, ...estados[i] }));
  const x = monta(n, REDES[red], semilla, como);
  abre(x);
  x.pasa(8000);
  const p = x.ids[quien];
  como[quien].oculto = true;
  const cede = x.S[quien].segundoPlano(true);
  const t0 = x.T.t;
  const ult = x.juegos.map((g) => [g.ticks, t0]);
  let peor = 0;
  let nuevo = -1;
  x.pasa(Math.min(ms, 60e3) + 15e3, (t) => {
    if (t - t0 >= congela && t - t0 < ms) {
      x.mudos.add(p);
      x.helados.add(p);
    } else if (t - t0 >= ms && como[quien].oculto) {
      como[quien].oculto = false;
      x.mudos.delete(p);
      x.helados.delete(p);
      x.S[quien].segundoPlano(false);
    }
    for (let i = 0; i < n; i++) {
      if (i === quien) continue;
      if (nuevo < 0 && x.S[i].isHost) nuevo = i;
      if (x.juegos[i].ticks !== ult[i][0]) ult[i] = [x.juegos[i].ticks, t];
      else peor = Math.max(peor, t - ult[i][1]);
    }
  });
  const out = { cede, nuevo, paron: +(peor / 1000).toFixed(1), fuera: !!x.S[quien].dropped, anfitriones: x.S.filter((s, i) => s.isHost && !x.mudos.has(x.ids[i])).length, igual: mismaPartida(x) };
  x.fin();
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const filas = { normal: {}, corte: {} };
  for (const red of Object.keys(REDES)) {
    filas.normal[red] = normal(red);
    console.log(`red ${red.padEnd(7)} orden ${filas.normal[red].orden50}/${filas.normal[red].orden95} ms · parones ${filas.normal[red].paronesMin}/min (el peor, ${filas.normal[red].paronMax} ms) · ritmo ${filas.normal[red].ritmo} · misma partida: ${filas.normal[red].igual ? 'sí' : 'NO'}`);
  }
  for (const red of ['normal', 'movil', 'mala']) {
    for (const ms of [3000, 5000, 8000, 12000, Infinity]) {
      const r = (filas.corte[`${red} ${ms}`] = corte(red, ms));
      console.log(`red ${red.padEnd(7)} el anfitrión calla ${ms === Infinity ? 'para siempre' : `${ms / 1000} s`}: parón ${r.paron} s · relevo ${r.relevo ? 'sí' : 'no'} · el anfitrión queda fuera: ${r.fuera ? 'SÍ' : 'no'} · anfitriones ${r.anfitriones} · misma partida: ${r.igual ? 'sí' : 'NO'}`);
    }
  }
  for (const red of ['normal', 'movil', 'mala']) {
    const r = (filas.corte[`${red} segundo plano`] = segundoPlano(red, 20000));
    console.log(`red ${red.padEnd(7)} el móvil del anfitrión pasa a segundo plano 20 s: parón ${r.paron} s · sigue el jugador ${r.nuevo + 1} · al volver, queda fuera: ${r.fuera ? 'SÍ' : 'no'} · anfitriones ${r.anfitriones} · misma partida: ${r.igual ? 'sí' : 'NO'}`);
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(filas));
}
