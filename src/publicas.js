// Partidas públicas de la portada: libres (sin rango), en línea y con quien
// esté. Siempre hay tres a la vista, una por carril (Guerra mundial, Frente
// continental y Relámpago), cada una con su mapa, sus reglas al azar y la
// hora a la que empieza.
//
// Todo sale del reloj: cualquier navegador calcula las mismas partidas en el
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

/** Cada carril abre una partida nueva cada 2 minutos (desfasados: una cada 40 s). */
export const PUBLIC_PERIOD_MS = 120000;
/** Los últimos segundos ya no se entra (la cuenta atrás de 3 s fija a los participantes). */
export const PUBLIC_CUTOFF_MS = 6000;
/** Si al entrar no aparece el anfitrión en este tiempo, la abres tú. */
export const PUBLIC_CLAIM_MS = 2500;

const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Los tres carriles. `mapas`: [id, naciones mín., naciones máx.]; `extras`:
 * cuántos añadidos de reglas lleva cada partida (mín., máx.).
 */
export const LANES = [
  {
    id: 'mundial',
    nombre: 'Guerra mundial',
    lema: 'El mapa entero, hasta 32 jugadores',
    offset: 0,
    plazas: 32,
    mapas: [['mundo', 36, 44]],
    extras: [0, 1],
    dificultad: ['normal'],
  },
  {
    id: 'continental',
    nombre: 'Frente continental',
    lema: 'Un continente, hasta 16 jugadores',
    offset: 40000,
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
    lema: 'Mapa pequeño y reglas locas, hasta 8',
    offset: 80000,
    plazas: 8,
    mapas: [
      ['mediterraneo', 10, 14],
      ['caribe', 8, 12],
      ['sudesteasiatico', 8, 11],
      ['extremooriente', 7, 10],
      ['asiasur', 8, 11],
      ['pequeno', 8, 10],
      ['mediano', 10, 14],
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

/** Número de partida del carril en un momento (la que admite gente ahora). */
export function laneIndex(lane, now) {
  return Math.floor((now - lane.offset) / PUBLIC_PERIOD_MS);
}

/**
 * Partida `k` del carril: mapa, naciones, dificultad, plazas, reglas y
 * horas. La misma para todos (solo depende del carril, `k` y la versión).
 */
export function publicLobby(laneId, k, version = '') {
  const lane = LANES.find((l) => l.id === laneId);
  if (!lane || !Number.isInteger(k)) return null;
  // El mapa va en orden barajado por vueltas: no se repite hasta pasar por todos
  const n = lane.mapas.length;
  const turn = Math.floor(k / n);
  const order = shuffled(lane.mapas, new Rng(hashString(`mapas|${lane.id}|${turn}`)));
  const [mapa, lo, hi] = order[((k % n) + n) % n];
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
  const startsAt = lane.offset + (k + 1) * PUBLIC_PERIOD_MS;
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

/**
 * Las partidas que se ven ahora (una por carril, en el orden de los
 * carriles). En los últimos segundos de una ya se enseña la siguiente.
 */
export function publicSchedule(now, version = '') {
  return LANES.map((lane) => {
    let k = laneIndex(lane, now);
    if (lane.offset + (k + 1) * PUBLIC_PERIOD_MS - now <= PUBLIC_CUTOFF_MS) k++;
    return publicLobby(lane.id, k, version);
  });
}

/** Partida a partir de su id («mundial-123»), o null si no es válido. */
export function lobbyFromId(id, version = '') {
  const m = /^([a-z]{3,16})-(\d{1,10})$/.exec(String(id || ''));
  return m ? publicLobby(m[1], Number(m[2]), version) : null;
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
