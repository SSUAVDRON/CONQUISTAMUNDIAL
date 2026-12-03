// Partidas públicas de la portada: libres (sin rango), en línea y con quien
// esté. Se ven de una en una, en la parte del mapa del cartel de inicio: cada
// minuto abre una nueva, por turnos Frente continental, Relámpago y Guerra
// mundial, con su mapa, sus reglas al azar y un minuto para entrar.
//
// Todo sale del reloj: cualquier navegador calcula la misma partida en el
// mismo momento (función pura de la hora y la versión), y cada una tiene un
// código de sala fijo. El primero que entra la abre y hace de anfitrión; los
// demás entran en ella; si dos la abren a la vez, se queda el que llegó antes
// (ver Sala._watchHost). A su hora empieza con los que haya; si no ha venido
// nadie más, se juega contra la IA con las mismas reglas.
//
// Las reglas al azar no alargan las partidas ni hacen las bombas más
// decisivas: los añadidos aceleran (tropas ×2, 10 minutos, oro inicial) o
// quitan cosas (bombas, alianzas, buques); el oro ×2 va siempre sin bombas.
import { DEFAULT_RULES, mapLabel } from './config.js';
import { Rng, hashString } from './rng.js';

/** Una partida nueva cada minuto: ese minuto es el tiempo para entrar. */
export const PUBLIC_PERIOD_MS = 60000;
/** Los últimos segundos ya no se entra (la cuenta atrás de 3 s fija a los participantes). */
export const PUBLIC_CUTOFF_MS = 5000;
/** Si al entrar no aparece el anfitrión en este tiempo, la abres tú. */
export const PUBLIC_CLAIM_MS = 2500;

const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Las tres modalidades. `mapas`: [id, naciones mín., naciones máx.] (todos
 * mapas reales: la portada enseña su región en el mapa del mundo); `extras`:
 * cuántos añadidos de reglas lleva cada partida (mín., máx.).
 */
export const LANES = [
  {
    id: 'mundial',
    nombre: 'Guerra mundial',
    lema: 'El mapa entero, hasta 32 jugadores',
    plazas: 32,
    mapas: [['mundo', 36, 44]],
    extras: [0, 1],
    dificultad: ['normal'],
  },
  {
    id: 'continental',
    nombre: 'Frente continental',
    lema: 'Un continente, hasta 16 jugadores',
    plazas: 16,
    mapas: [
      ['europa', 18, 26],
      ['africa', 18, 26],
      ['asia', 18, 26],
      ['sudamerica', 12, 16],
      ['norteamerica', 10, 14],
      ['orientemedio', 16, 22],
    ],
    extras: [1, 1],
    dificultad: ['normal', 'normal', 'dificil'],
  },
  {
    id: 'relampago',
    nombre: 'Relámpago',
    lema: 'Una región y reglas locas, hasta 8',
    plazas: 8,
    mapas: [
      ['mediterraneo', 10, 14],
      ['caribe', 8, 12],
      ['sudesteasiatico', 8, 11],
      ['extremooriente', 7, 10],
      ['asiasur', 8, 11],
    ],
    extras: [2, 2],
    dificultad: ['normal', 'dificil'],
  },
];

/**
 * Añadidos de reglas (uno como mucho de cada grupo). `corto`: el texto de la
 * ficha; `largo`: lo que hace, para la ayuda.
 */
export const VARIANTS = [
  { id: 'tropas', grupo: 'ritmo', corto: 'Tropas ×2', largo: 'Las tropas crecen el doble de rápido', reglas: { troopMult: 2 } },
  { id: 'corta', grupo: 'tiempo', corto: '10 minutos', largo: 'A los 10 minutos gana quien tenga más territorio', reglas: { timeLimitMin: 10 } },
  { id: 'oro', grupo: 'oro', corto: 'Oro inicial', largo: 'Empiezas con 500.000 de oro', reglas: { startGold: 500000 } },
  { id: 'eco', grupo: 'bombas', corto: 'Oro ×2 sin bombas', largo: 'El doble de oro y sin misiles ni bombas', reglas: { goldMult: 2, missiles: false } },
  { id: 'sinbombas', grupo: 'bombas', corto: 'Sin bombas', largo: 'Sin misiles ni bombas atómicas', reglas: { missiles: false } },
  { id: 'solos', grupo: 'diplo', corto: 'Sin alianzas', largo: 'Todos contra todos: no se puede pactar', reglas: { alliances: false } },
  { id: 'tregua', grupo: 'diplo', corto: 'Tregua 1 min', largo: 'El primer minuto nadie puede atacar a otra nación', reglas: { truceMin: 1 } },
  { id: 'sinbuques', grupo: 'mar', corto: 'Sin buques', largo: 'Sin buques de guerra', reglas: { warships: false } },
];

const DIFF_NAMES = { facil: 'IA fácil', normal: 'IA normal', dificil: 'IA difícil', imposible: 'IA imposible' };

/** Código de sala de 5 caracteres para una partida (el mismo en todos los navegadores de esta versión). */
export function publicCode(laneId, k, version = '') {
  // 31^5 ≈ 28,6 millones de códigos: caben en los 32 bits del hash
  let h = hashString(`publica|${laneId}|${k}|${version}`);
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += CODE_CHARS[h % CODE_CHARS.length];
    h = Math.floor(h / CODE_CHARS.length);
  }
  return code;
}

/** Baraja determinista (Fisher-Yates con la semilla). */
function shuffled(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Orden de las modalidades: una cada minuto, por turnos (la Guerra mundial, cada 3 minutos). */
const ROTATION = ['continental', 'relampago', 'mundial'];

/** Número de la partida que admite gente en un momento. */
export function publicIndex(now) {
  return Math.floor(now / PUBLIC_PERIOD_MS);
}

/** Modalidad de la partida `k`. */
export function laneFor(k) {
  const id = ROTATION[((k % ROTATION.length) + ROTATION.length) % ROTATION.length];
  return LANES.find((l) => l.id === id);
}

/**
 * Partida `k`: modalidad, mapa, naciones, dificultad, plazas, reglas y horas.
 * La misma para todos (solo depende de `k` y la versión).
 */
export function publicLobby(k, version = '') {
  if (!Number.isInteger(k)) return null;
  const lane = laneFor(k);
  // El mapa va en orden barajado por vueltas de su modalidad: no se repite hasta pasar por todos
  const n = lane.mapas.length;
  const lk = Math.floor(k / ROTATION.length);
  const turn = Math.floor(lk / n);
  const order = shuffled(lane.mapas, new Rng(hashString(`mapas|${lane.id}|${turn}`)));
  const [mapa, lo, hi] = order[((lk % n) + n) % n];
  const rng = new Rng(hashString(`publica|${lane.id}|${k}`));
  const bots = rng.int(lo, hi);
  const dificultad = rng.pick(lane.dificultad);
  const count = rng.int(lane.extras[0], lane.extras[1]);
  const variants = [];
  const groups = new Set();
  for (const v of shuffled(VARIANTS, rng)) {
    if (variants.length >= count) break;
    if (groups.has(v.grupo)) continue;
    groups.add(v.grupo);
    variants.push(v);
  }
  // Siempre en el mismo orden en la ficha
  variants.sort((a, b) => VARIANTS.indexOf(a) - VARIANTS.indexOf(b));
  const startsAt = (k + 1) * PUBLIC_PERIOD_MS;
  return {
    id: `${lane.id}-${k}`,
    lane: lane.id,
    k,
    code: publicCode(lane.id, k, version),
    nombre: lane.nombre,
    lema: lane.lema,
    mapa,
    mapaNombre: mapLabel(mapa),
    bots,
    dificultad,
    dificultadNombre: DIFF_NAMES[dificultad] || dificultad,
    plazas: lane.plazas,
    variants: variants.map((v) => ({ id: v.id, corto: v.corto, largo: v.largo })),
    opensAt: startsAt - PUBLIC_PERIOD_MS,
    startsAt,
  };
}

/** La partida que se ve ahora (la que admite gente; en sus últimos segundos, empezando). */
export function publicNow(now, version = '') {
  return publicLobby(publicIndex(now), version);
}

/** Partida a partir de su id («relampago-123»), o null si no es válido. */
export function lobbyFromId(id, version = '') {
  const m = /^([a-z]{3,16})-(\d{1,10})$/.exec(String(id || ''));
  if (!m) return null;
  const lobby = publicLobby(Number(m[2]), version);
  return lobby && lobby.lane === m[1] ? lobby : null;
}

/** Configuración de la sala de una partida pública (perfil Clásico y sus añadidos). */
export function publicSettings(lobby) {
  const rules = { ...DEFAULT_RULES, profile: 'clasico' };
  for (const v of lobby.variants) Object.assign(rules, VARIANTS.find((x) => x.id === v.id)?.reglas || {});
  return { bots: lobby.bots, mapSize: lobby.mapa, difficulty: lobby.dificultad, rules };
}

/** Datos de la sala (nombre, visibilidad, plazas, hora de empezar e id de la partida pública). */
export function publicInfo(lobby) {
  return { nombre: `${lobby.nombre} · ${lobby.mapaNombre}`.slice(0, 28), visibilidad: 'publica', plazas: lobby.plazas, espera: lobby.startsAt, publica: lobby.id };
}

/**
 * Cuántos hay en cada partida pública según los anuncios del vestíbulo
 * (`rooms`: los de openRooms). Map id → { jugadores, code }. Si dos
 * anfitriones la abrieron a la vez (un momento, hasta que uno cede), cuenta
 * la que más tiene.
 */
export function publicCounts(rooms) {
  const out = new Map();
  for (const r of rooms || []) {
    if (!r || typeof r.publica !== 'string' || r.otraVersion) continue;
    const n = Math.max(0, Math.min(64, Number(r.jugadores) || 0));
    const prev = out.get(r.publica);
    if (!prev || n > prev.jugadores) out.set(r.publica, { jugadores: n, code: r.code });
  }
  return out;
}

/** «0:42» / «1:05». */
export function countdownText(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
