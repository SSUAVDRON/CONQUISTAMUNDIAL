// Seguir la partida contra la IA tras recargar la página (o si el móvil cierra
// la pestaña). Cada poco se guarda una foto de TODA la simulación en este
// navegador (IndexedDB) y la portada ofrece seguirla. Una partida revivida
// sigue exactamente igual que si no se hubiera interrumpido: mismo azar,
// mismos frentes, mismas decisiones de la IA (tests/partida-guardada.test.js
// compara el estado entero).
//
// La foto se saca recorriendo la partida: lo que se añada a la simulación
// entra solo. Si aparece algo que no se sabe guardar (una clase nueva, una
// función), se queja, en vez de perderlo en silencio.
//
// Lo que no se guarda: el mapa (se vuelve a cargar, por su id y su semilla) y
// la memoria de trabajo de la simulación (NO_SE_GUARDA).
import { Attack } from './attack.js';
import { BotBrain, ColonyBrain } from './bot.js';
import { cajon } from './cajon.js';
import { CONFIG, MAP_IDS } from './config.js';
import { Game } from './game.js';
import { MinHeap } from './heap.js';
import { Player } from './player.js';
import { decodeSnap, encodeSnap } from './repeticion-guardada.js';
import { Grabador, placement } from './resumen.js';
import { Rng } from './rng.js';

export const VERSION_FOTO = 1;
/** Pasado este tiempo ya no se ofrece seguirla. */
export const CADUCA_MS = 3 * 24 * 3600e3;
/** Turnos por segundo (config.js, TICK_MS). */
const TURNOS = 10;

/** Campos de Game que no van en la foto: el mapa y lo suyo, memoria de trabajo, el dibujo y el diagnóstico. */
export const NO_SE_GUARDA = new Set([
  'map', 'soil',
  '_stampArr', '_stamp', '_parent', '_queue', '_pathHeap', '_cg', '_heldTmp', '_annexFail', '_annexCode', '_annexTick', '_annexBigs', '_annexBudget',
  'trackDirty', 'dirty', 'dirtyOverflow', 'onEvent', 'trace', '_traceSeq',
]);

/** Tablas con un valor por casilla: van aparte, por tramos. */
const POR_CASILLA = ['owner', 'scorched', 'garrison'];

/** Las clases de la simulación y cómo se crea una vacía (con su constructor: así tienen la forma que espera el motor). */
const CLASES = {
  Player: [Player, () => new Player(0, '', [0, 0, 0], false)],
  Attack: [Attack, () => new Attack(null, 0, 0)],
  MinHeap: [MinHeap, () => new MinHeap(1)],
  BotBrain: [BotBrain, (juego) => new BotBrain(juego, new Player(0, '', [0, 0, 0], false))],
  ColonyBrain: [ColonyBrain, (juego) => new ColonyBrain(juego, new Player(0, '', [0, 0, 0], false))],
};
const NOMBRE = new Map(Object.entries(CLASES).map(([n, [C]]) => [C.prototype, n]));

const esEntero = (v) => typeof v === 'number' && (v | 0) === v && !Object.is(v, -0);

const elDoble = (tabla) => {
  const mayor = new tabla.constructor(tabla.length * 2);
  mayor.set(tabla);
  return mayor;
};

/**
 * Una tabla por casilla, por tramos (valor, casillas seguidas). Se comparan
 * palabras de 32 bits enteras: recorrer ocho millones de casillas así cuesta
 * unos pocos milisegundos.
 */
function porTramos(tabla) {
  const n = tabla.length;
  const porPalabra = 4 / tabla.BYTES_PER_ELEMENT;
  const palabras = new Uint32Array(tabla.buffer, tabla.byteOffset, Math.floor(n / porPalabra));
  const repetida = porPalabra === 2 ? 0x10001 : 0x1010101;
  let out = new Uint32Array(4096);
  let k = 0;
  let i = 0;
  while (i < n) {
    const v = tabla[i];
    let j = i + 1;
    while (j < n && j % porPalabra !== 0 && tabla[j] === v) j++;
    if (j < n && j % porPalabra === 0) {
      const w = Math.imul(v, repetida) >>> 0;
      let p = j / porPalabra;
      while (p < palabras.length && palabras[p] === w) p++;
      j = p * porPalabra;
      while (j < n && tabla[j] === v) j++;
    }
    if (k + 2 > out.length) out = elDoble(out);
    out[k++] = v;
    out[k++] = j - i;
    i = j;
  }
  return out.slice(0, k);
}

/** Lo contrario de porTramos, sobre `tabla`. Se queja si no cuadra. */
function deTramos(tramos, tabla) {
  let p = 0;
  for (let k = 0; k + 1 < tramos.length; k += 2) {
    tabla.fill(tramos[k], p, p + tramos[k + 1]);
    p += tramos[k + 1];
  }
  if (p !== tabla.length) throw new Error('foto-incompleta');
}

/**
 * La foto de `game` entre dos turnos: { v, w, h, rng, casillas, enteros, juego }. Solo
 * datos sueltos (nada de clases ni funciones), listos para IndexedDB, y sin
 * compartir nada con la partida.
 */
export function fotografia(game) {
  if (game.midTick) throw new Error('turno-a-medias');
  const vistos = new Map([[game, { $: 'Game' }]]);
  // Los conjuntos de enteros (casi todos, fronteras: cientos de miles de
  // casillas) van todos seguidos en una sola tabla: guardarla es copiarla de una vez
  let enteros = new Int32Array(1 << 15);
  let usados = 0;
  /** Añade `conjunto` a la tabla; false si tiene algo que no es un entero. */
  const alaTabla = (conjunto) => {
    while (usados + conjunto.size > enteros.length) enteros = elDoble(enteros);
    let k = usados;
    for (const x of conjunto) {
      if (!esEntero(x)) return false;
      enteros[k++] = x;
    }
    usados = k;
    return true;
  };
  const copia = (v, donde) => {
    if (typeof v === 'function') throw new Error(`sin-guardar:${donde}`);
    if (v === null || typeof v !== 'object') return v;
    const ya = vistos.get(v);
    if (ya) return ya;
    let out;
    if (Array.isArray(v)) {
      vistos.set(v, (out = new Array(v.length)));
      for (let i = 0; i < v.length; i++) out[i] = copia(v[i], donde);
    } else if (ArrayBuffer.isView(v)) vistos.set(v, (out = v.slice()));
    else if (v instanceof Set) {
      // (el orden se conserva: la simulación los recorre)
      const desde = usados;
      vistos.set(v, (out = alaTabla(v) ? { $: 'Enteros', d: desde, h: usados } : { $: 'Set', v: [] }));
      if (out.v) for (const x of v) out.v.push(copia(x, donde));
    } else if (v instanceof Map) {
      vistos.set(v, (out = new Map()));
      for (const [k, x] of v) out.set(copia(k, donde), copia(x, donde));
    } else if (v instanceof MinHeap) vistos.set(v, (out = { $: 'MinHeap', k: v.keys.slice(0, v.size), v: v.vals.slice(0, v.size) }));
    else {
      const proto = Object.getPrototypeOf(v);
      const clase = NOMBRE.get(proto);
      if (!clase && proto !== Object.prototype && proto !== null) throw new Error(`sin-guardar:${donde}:${v.constructor?.name}`);
      const campos = {};
      vistos.set(v, (out = clase ? { $: clase, c: campos } : campos));
      for (const k of Object.keys(v)) campos[k] = copia(v[k], `${donde}.${k}`);
    }
    return out;
  };
  const casillas = {};
  for (const k of POR_CASILLA) casillas[k] = porTramos(game[k]);
  const juego = {};
  for (const k of Object.keys(game)) {
    if (NO_SE_GUARDA.has(k)) continue;
    // (el azar, aparte, y las tablas por casilla ya están: aquí solo constan)
    juego[k] = k === 'rng' || POR_CASILLA.includes(k) ? null : copia(game[k], k);
  }
  return { v: VERSION_FOTO, w: game.map.width, h: game.map.height, rng: game.rng.peek(), casillas, enteros: enteros.slice(0, usados), juego };
}

/** La partida de una foto, lista para seguir, en su `map` (el mismo mapa: mismo id y misma semilla). */
export function revive(foto, map) {
  if (!foto || foto.v !== VERSION_FOTO || !foto.juego || !foto.casillas || !foto.enteros || foto.w !== map.width || foto.h !== map.height) throw new Error('foto-de-otro-mapa');
  const game = new Game({ map, seed: foto.juego.seed, rules: foto.juego.rules });
  const vistos = new Map();
  const vuelve = (v) => {
    if (v === null || typeof v !== 'object') return v;
    const ya = vistos.get(v);
    if (ya) return ya;
    let out;
    if (Array.isArray(v)) {
      vistos.set(v, (out = []));
      for (let i = 0; i < v.length; i++) out.push(vuelve(v[i]));
    } else if (ArrayBuffer.isView(v)) vistos.set(v, (out = v));
    else if (v instanceof Map) {
      vistos.set(v, (out = new Map()));
      for (const [k, x] of v) out.set(vuelve(k), vuelve(x));
    } else if (v.$ === 'Game') out = game;
    else if (v.$ === 'Enteros') vistos.set(v, (out = new Set(foto.enteros.subarray(v.d, v.h))));
    else if (v.$ === 'Set') {
      vistos.set(v, (out = new Set()));
      for (const x of v.v) out.add(vuelve(x));
    } else if (v.$ === 'MinHeap') {
      vistos.set(v, (out = new MinHeap(Math.max(64, v.v.length))));
      out.keys.set(v.k);
      out.vals.set(v.v);
      out.size = v.v.length;
    } else {
      const clase = CLASES[v.$];
      vistos.set(v, (out = clase ? clase[1](game) : {}));
      const campos = clase ? v.c : v;
      for (const k of Object.keys(campos)) out[k] = vuelve(campos[k]);
    }
    return out;
  };
  const campos = {};
  for (const k of Object.keys(foto.juego)) if (k !== 'rng' && !POR_CASILLA.includes(k)) campos[k] = vuelve(foto.juego[k]);
  for (const k of POR_CASILLA) deTramos(foto.casillas[k], game[k]);
  // (al final: crear las clases vacías ha podido gastar azar de esta partida)
  Object.assign(game, campos);
  game.rng = new Rng(foto.rng);
  return game;
}

/** Cada foto del mapa de la grabación, ya comprimida (no cambia: se comprime una vez). */
const comprimidas = new WeakMap();
const comprimida = (data) => {
  let c = comprimidas.get(data);
  if (!c) comprimidas.set(data, (c = encodeSnap(data)));
  return c;
};

/** La grabación de la partida (resumen.js) en datos sueltos, para que la pantalla final la cuente entera. */
export function guardaGrabacion(rec) {
  if (!rec) return null;
  return {
    samples: rec.samples.slice(),
    names: [...rec.names],
    moments: rec.moments.slice(),
    keys: [...rec._keys],
    snaps: rec.snaps.map((s) => ({ t: s.t, c: comprimida(s.data) })),
    snapEvery: rec.snapEvery,
    nextSample: rec.nextSample,
    nextSnap: rec.nextSnap,
  };
}

/** La grabación `g` (de guardaGrabacion), sobre la partida revivida. Si no está entera, una nueva desde aquí. */
export function reviveGrabacion(g, game) {
  const rec = new Grabador(game, game.human);
  try {
    const size = rec.sw * rec.sh;
    const snaps = g.snaps.map((s) => ({ t: s.t, data: decodeSnap(s.c, size) }));
    if (snaps.some((s) => !s.data)) throw new Error('grabacion-rota');
    snaps.forEach((s, i) => comprimidas.set(s.data, g.snaps[i].c));
    Object.assign(rec, { samples: g.samples, names: new Map(g.names), moments: g.moments, _keys: new Set(g.keys), snaps, snapEvery: g.snapEvery, nextSample: g.nextSample, nextSnap: g.nextSnap });
    return rec;
  } catch {
    return new Grabador(game, game.human);
  }
}

/**
 * Lo que se guarda de la partida `game` (si hay un turno a medias, lo acaba):
 *  - ficha: lo que la portada necesita para ofrecerla (qué mapa, cuánto se
 *    lleva, en qué puesto) y para volver a montarla (`extra`, datos sueltos);
 *  - foto: la partida, con su grabación. Aparte: solo se lee al seguirla.
 */
export function hazGuardada(game, { mapa, semilla, extra = {}, rec = null }, { reglas, ahora = Date.now() }) {
  while (game.midTick) game.tickPart(Infinity);
  return {
    ficha: { id: 'ficha', reglas, en: ahora, mapa, semilla: semilla >>> 0, segundos: Math.max(0, Math.round((game.ticks - CONFIG.spawnTicks) / TURNOS)), puesto: placement(game, game.human), extra },
    foto: { id: 'foto', en: ahora, ...fotografia(game), rec: guardaGrabacion(rec) },
  };
}

/** La ficha guardada, si su partida se puede seguir; null si es de otra versión de las reglas, ha caducado o no está entera. */
export function abreFicha(f, { reglas, ahora = Date.now() }) {
  if (!f || typeof f !== 'object' || f.reglas !== reglas || !MAP_IDS.includes(f.mapa) || !f.extra) return null;
  if (!Number.isFinite(f.en) || f.en > ahora + 60e3 || ahora - f.en > CADUCA_MS) return null;
  return f;
}

const caja = cajon('trinchera-partida', 'partida', { sigueAbierto: true });
// De una en una y en orden: que guardar y olvidar no se crucen
let turno = Promise.resolve();
const enOrden = (fn) => (turno = turno.then(fn, fn));

/** Guarda la partida (sustituye a la que hubiera). Devuelve si se pudo. */
export const guardaPartida = ({ ficha, foto }) =>
  enOrden(() =>
    caja('readwrite', (a, da) => {
      a.put(ficha);
      a.put(foto);
      da(true);
    }),
  ).then(Boolean);
const lee = (id) => enOrden(() => caja('readonly', (a, da) => (a.get(id).onsuccess = (e) => da(e.target.result || null))));
/** La ficha guardada, tal cual (ver abreFicha), o null. */
export const leeFicha = () => lee('ficha');
/** La foto de esa ficha, o null si ya no está (u otra pestaña ha guardado otra). */
export const leeFoto = (ficha) => lee('foto').then((foto) => (foto && foto.en === ficha.en ? foto : null));
/** Olvida la partida guardada. */
export const olvidaPartida = () =>
  enOrden(() =>
    caja('readwrite', (a, da) => {
      a.clear();
      da(true);
    }),
  ).then(Boolean);
