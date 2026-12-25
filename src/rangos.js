// Rangos (partidas clasificatorias): ligas con divisiones, puntos de liga
// (PL), un MMR oculto que mide tu nivel real, 5 partidas de colocación,
// escudo tras ascender y temporadas de dos meses con reinicio suave.
//
// Todo el rango cabe en un número, `puntos` (≥ 0):
//   Hierro…Diamante: 400 por liga, 100 por división (IV, III, II, I);
//   Maestro desde 2400 y Challenger desde 2800 (sin divisiones: los PL
//   siguen sumando).
// Así subir o bajar de división es solo sumar o restar.
//
// Las insignias son los emblemas de src/arte-rangos.js (uno por liga) y, sin
// clasificar, el escudo del interrogante de src/insignia-fx.js. Cuando se
// animan (drawBadge con opts.t) flotan, respira su luz y cada liga tiene sus
// efectos propios (rayos, runas, ojos que arden…: los de insignia-fx.js).

import { RANK_SPRITE, RANK_TILE } from './arte-rangos.js';
import { arteSinClasificar, fxDelante, fxDetras } from './insignia-fx.js';

export const LEAGUES = [
  { id: 'hierro', name: 'Hierro', base: 0, color: [150, 154, 162], dark: [62, 66, 74] },
  { id: 'bronce', name: 'Bronce', base: 400, color: [212, 140, 82], dark: [96, 54, 24] },
  { id: 'plata', name: 'Plata', base: 800, color: [208, 218, 230], dark: [92, 104, 122] },
  { id: 'oro', name: 'Oro', base: 1200, color: [244, 196, 78], dark: [130, 88, 16] },
  { id: 'platino', name: 'Platino', base: 1600, color: [72, 214, 184], dark: [16, 88, 86] },
  { id: 'diamante', name: 'Diamante', base: 2000, color: [110, 170, 255], dark: [30, 60, 150] },
  { id: 'maestro', name: 'Maestro', base: 2400, apex: true, color: [190, 120, 255], dark: [74, 26, 130] },
  { id: 'challenger', name: 'Challenger', base: 2800, apex: true, color: [255, 214, 120], dark: [34, 66, 150] },
];
export const DIVISIONS = ['IV', 'III', 'II', 'I'];
/** Colores de «sin clasificar» (colocación): el acero frío de su emblema. */
export const UNRANKED = { color: [158, 186, 228], dark: [40, 50, 72] };
export const PLACEMENT_GAMES = 5;
export const SHIELD_GAMES = 3;
export const MMR_START = 1000;
export const MAX_POINTS = 5000;
const HISTORY = 40;
/**
 * Clasificatorias de temporadas anteriores que se conservan (el historial no
 * se borra al cambiar de temporada). Van resumidas (`archiveEntry`): el perfil
 * con cuenta tiene un tope de tamaño en el servidor (api/cuentas.php).
 */
export const ARCHIVE = 20;
/** Partidas de la temporada que guardan todo su detalle (el desglose de los PL); las más antiguas van resumidas, como las del archivo. */
export const HISTORY_DETAIL = 16;

/** Nivel de la IA de cada dificultad (en la escala del MMR). */
export const AI_RATING = { facil: 800, normal: 1100, dificil: 1400, imposible: 1700 };

/** Partida clasificatoria contra la IA: siempre la misma (reglas bloqueadas). */
export const RANKED_AI = { mapSize: 'mundo', bots: 90, profile: 'clasico' };
/** Sala clasificatoria (multijugador): también fija; menos bots para que el lockstep vaya holgado. */
export const RANKED_ROOM = { mapSize: 'mundo', bots: 40, profile: 'clasico', difficulty: 'normal' };
/**
 * Reglas que el competitivo fija además del perfil: la IA de siempre, sin
 * caracteres (doc-2.15), para que los resultados de una temporada se puedan
 * comparar entre sí. Cambiarlo es una decisión de diseño, no un ajuste.
 */
export const RANKED_FIXED_RULES = Object.freeze({ aiProfiles: false, disputes: false, breaks: false });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Liga, división y PL de unos puntos. */
export function rankOf(points) {
  const p = clamp(Math.floor(points || 0), 0, MAX_POINTS);
  let i = LEAGUES.length - 1;
  while (i > 0 && p < LEAGUES[i].base) i--;
  const L = LEAGUES[i];
  if (L.apex) return { league: L, index: i, div: 0, pl: p - L.base, label: L.name, points: p };
  const div = Math.floor((p - L.base) / 100); // 0 = IV … 3 = I
  return { league: L, index: i, div: 4 - div, pl: (p - L.base) % 100, label: `${L.name} ${DIVISIONS[div]}`, points: p };
}

/** Índice de división (para saber si se sube o se baja): 0 = Hierro IV … 23 = Diamante I, 24+ las ligas sin división. */
export function divisionIndex(points) {
  const r = rankOf(points);
  return r.league.apex ? 24 + (r.index - 6) : Math.floor(r.points / 100);
}

/** Primer punto de la división de `points` (lo que protege el escudo). */
export function divisionFloor(points) {
  const r = rankOf(points);
  return r.league.apex ? r.league.base : Math.floor(r.points / 100) * 100;
}

/** Puntos con los que se empieza tras la colocación, según el MMR. */
export function pointsFromMmr(mmr) {
  return clamp(Math.round((mmr - 700) * 2), 0, 2300);
}

/** MMR que corresponde a un rango (para ajustar los PL si tu MMR va por delante o por detrás). */
export function mmrFromPoints(points) {
  return points / 2 + 700;
}

/** Temporada de una fecha: dos meses (ene-feb = 1 … nov-dic = 6). */
export function seasonOf(date = new Date()) {
  const n = Math.floor(date.getMonth() / 2) + 1;
  return `${date.getFullYear()}-${n}`;
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** «Temporada 6 · noviembre y diciembre de 2026» */
export function seasonName(id) {
  const [y, n] = String(id).split('-').map(Number);
  if (!y || !n) return '';
  return `Temporada ${n} · ${MONTHS[(n - 1) * 2]} y ${MONTHS[(n - 1) * 2 + 1]} de ${y}`;
}

/** Cuándo acaba una temporada (primer día de la siguiente, a las 0:00). */
export function seasonEnd(id) {
  const [y, n] = String(id).split('-').map(Number);
  return new Date(y, n * 2, 1);
}

/**
 * Versión de las reglas de las clasificatorias (DEV07): va con cada rango y
 * cada partida, para saber con qué reglas se consiguió.
 */
export const RANKED_VERSION = 'clasico';
/** Partidas aplicadas que se recuerdan (para no aplicar dos veces el mismo final). */
const APPLIED = 40;

/** Rango vacío de un jugador nuevo, de la cola `modalidad` ('ia' u 'online'). */
export function newRank(date = new Date(), modalidad = 'ia') {
  return {
    modalidad,
    version: RANKED_VERSION,
    aplicadas: [], // identificadores de las partidas ya resueltas
    temporada: seasonOf(date),
    mmr: MMR_START,
    puntos: 0,
    colocacion: 0, // partidas de colocación jugadas (hasta PLACEMENT_GAMES)
    partidas: 0,
    victorias: 0,
    escudo: 0, // partidas que quedan con escudo tras ascender
    mejor: 0, // mejores puntos de la temporada
    desincs: 0, // partidas anuladas por desincronización esta temporada (tope: DESYNC_VOIDS)
    pendiente: null, // partida clasificatoria empezada y sin terminar: { tipo, inicio, partida, puesto, de, rivales }
    historial: [], // [{ fecha, puntos, delta, puesto, de, tipo }] de ESTA temporada
    archivo: [], // las de temporadas anteriores (cada una con su `temporada`), hasta ARCHIVE
    anteriores: [], // [{ temporada, puntos, liga }]
  };
}

/** Rango guardado, limpio (o uno nuevo). */
export function normalizeRank(r, modalidad = 'ia') {
  const d = newRank(new Date(), modalidad);
  if (!r || typeof r !== 'object') return d;
  const num = (v, dflt, lo, hi) => (Number.isFinite(v) ? clamp(v, lo, hi) : dflt);
  return {
    ...d,
    temporada: typeof r.temporada === 'string' && /^\d{4}-[1-6]$/.test(r.temporada) ? r.temporada : d.temporada,
    mmr: num(r.mmr, MMR_START, 0, 4000),
    puntos: Math.floor(num(r.puntos, 0, 0, MAX_POINTS)),
    colocacion: Math.floor(num(r.colocacion, 0, 0, PLACEMENT_GAMES)),
    partidas: Math.floor(num(r.partidas, 0, 0, 1e6)),
    victorias: Math.floor(num(r.victorias, 0, 0, 1e6)),
    escudo: Math.floor(num(r.escudo, 0, 0, SHIELD_GAMES)),
    mejor: Math.floor(num(r.mejor, 0, 0, MAX_POINTS)),
    modalidad: r.modalidad === 'online' || r.modalidad === 'mixta' ? r.modalidad : modalidad,
    version: typeof r.version === 'string' ? r.version.slice(0, 24) : RANKED_VERSION,
    aplicadas: Array.isArray(r.aplicadas) ? r.aplicadas.filter((x) => typeof x === 'string').slice(0, APPLIED) : [],
    desincs: Math.floor(num(r.desincs, 0, 0, 99)),
    pendiente: r.pendiente && typeof r.pendiente === 'object'
      ? {
          tipo: r.pendiente.tipo === 'sala' ? 'sala' : 'ia',
          inicio: Number(r.pendiente.inicio) || 0,
          partida: typeof r.pendiente.partida === 'string' ? r.pendiente.partida.slice(0, 64) : '',
          // (en línea: las reglas de la sala, para el informe al servidor si se cierra la página)
          ...(typeof r.pendiente.reglas === 'string' && r.pendiente.reglas ? { reglas: r.pendiente.reglas.slice(0, 40) } : {}),
          // Puesto en que te retirarías (se guarda durante la partida, por si se cierra)
          puesto: Math.max(0, Math.min(999, Math.floor(Number(r.pendiente.puesto) || 0))),
          de: Math.max(0, Math.min(999, Math.floor(Number(r.pendiente.de) || 0))),
          // En línea: los demás jugadores (su nivel y su puesto) tal como quedarían si te retiraras
          ...(Array.isArray(r.pendiente.rivales)
            ? { rivales: r.pendiente.rivales.filter((h) => h && typeof h === 'object').slice(0, 16).map((h) => ({ mmr: Math.round(num(Number(h.mmr), MMR_START, 0, 4000)), place: Math.max(0, Math.min(999, Math.floor(Number(h.place) || 0))), ...rivalKey(h) })) }
            : {}),
        }
      : null,
    historial: Array.isArray(r.historial) ? r.historial.filter((h) => h && Number.isFinite(h.puntos)).slice(0, HISTORY) : [],
    archivo: Array.isArray(r.archivo) ? r.archivo.filter((h) => h && Number.isFinite(h.puntos) && typeof h.temporada === 'string' && /^\d{4}-[1-6]$/.test(h.temporada)).slice(0, ARCHIVE) : [],
    anteriores: Array.isArray(r.anteriores) ? r.anteriores.slice(0, 12) : [],
  };
}

/** ¿Está todavía en colocación (sin rango visible)? */
export function inPlacement(r) {
  return r.colocacion < PLACEMENT_GAMES;
}

/** Dificultad de la IA en la clasificatoria, según la liga (en colocación, Normal). */
export function aiDifficultyFor(r) {
  if (inPlacement(r)) return 'normal';
  const i = rankOf(r.puntos).index;
  return i === 0 ? 'facil' : i <= 2 ? 'normal' : i <= 4 ? 'dificil' : 'imposible';
}

/**
 * Lo que se espera de ti contra una IA de nivel `ai` (puntuación de puesto
 * de 0 a 1): con el mismo nivel, quedar en el primer cuarto; mucho mejor,
 * casi ganar; mucho peor, a media tabla.
 */
export function expectedPerf(mmr, ai) {
  return 0.75 + 0.2 * Math.tanh((mmr - ai) / 300);
}

/** Recompensa al cambiar de temporada, según los mejores puntos de la anterior. */
export function seasonReward(best) {
  const i = rankOf(best).index;
  return { coins: 150 + 100 * i, league: LEAGUES[i] };
}

/**
 * Una partida del historial, resumida para el archivo: lo que se enseña de
 * ella (fecha, puntos, PL, puestos, estado, duración, territorio e
 * identificador), sin el desglose de los PL ni la versión de las reglas.
 */
export function archiveEntry(h, season) {
  const out = { fecha: h.fecha, puntos: h.puntos, delta: h.delta || 0, temporada: h.temporada || season, tipo: h.tipo === 'sala' ? 'sala' : 'ia' };
  for (const k of ['puesto', 'de', 'rivales', 'colocacion', 'dur', 'terr']) if (Number.isFinite(h[k]) && h[k] > 0) out[k] = h[k];
  if (Array.isArray(h.entre)) out.entre = h.entre.slice(0, 2);
  for (const k of ['abandono', 'anulada', 'previa']) if (h[k]) out[k] = true;
  if (h.anulada && h.motivo) out.motivo = String(h.motivo).slice(0, 60);
  if (h.partida) out.partida = String(h.partida).slice(0, 64);
  // (en línea: si el servidor la confirmó, C5)
  if (typeof h.val === 'string' && h.val.length === 1) out.val = h.val;
  // (con liga y 0 PL de verdad: que no se confunda con una de colocación)
  if (!out.delta && !out.anulada && !out.colocacion && Array.isArray(h.desglose)) out.desglose = [];
  return out;
}

/**
 * Cambio de temporada: reinicio suave (el MMR se acerca a la mitad al de
 * partida y se repiten 2 partidas de colocación). Devuelve la recompensa de
 * la temporada anterior o null si no hacía falta.
 */
export function ensureSeason(r, date = new Date()) {
  const now = seasonOf(date);
  if (r.temporada === now) return null;
  const old = r.temporada;
  const played = r.partidas > 0;
  // El premio es por la liga alcanzada: sin acabar la colocación no hay liga ni premio (C2)
  const placed = played && !inPlacement(r);
  const reward = placed ? seasonReward(Math.max(r.mejor, r.puntos)) : null;
  if (played) r.anteriores = [{ temporada: r.temporada, puntos: r.puntos, mejor: Math.max(r.mejor, r.puntos), liga: placed ? rankOf(Math.max(r.mejor, r.puntos)).label : 'Sin clasificar', ...(placed ? {} : { sinLiga: true }) }, ...r.anteriores].slice(0, 12);
  r.temporada = now;
  r.mmr = MMR_START + (r.mmr - MMR_START) * 0.5;
  r.colocacion = played ? PLACEMENT_GAMES - 2 : 0;
  r.puntos = played ? Math.max(0, pointsFromMmr(r.mmr) - 200) : 0;
  r.mejor = r.puntos;
  r.partidas = 0;
  r.victorias = 0;
  r.escudo = 0;
  r.desincs = 0;
  // El historial no se borra: las partidas de la temporada que acaba pasan al
  // archivo, cada una con su temporada (las cifras de la nueva empiezan de cero)
  r.archivo = [...(r.historial || []).map((h) => archiveEntry(h, old)), ...(r.archivo || [])].slice(0, ARCHIVE);
  r.historial = [];
  return reward;
}

/**
 * Aplica un cambio de MMR y de PL. `perf`/`expected` en la escala de 0 a 1;
 * `pl` es el cambio de PL ya calculado (sin escudo ni límites).
 */
function applyChange(r, { mmrDelta, pl, won, info, parts = null, raw = pl }) {
  const before = r.puntos;
  const placing = inPlacement(r);
  r.mmr = clamp(r.mmr + mmrDelta, 0, 4000);
  r.partidas++;
  if (won) r.victorias++;
  const out = { before, after: before, delta: 0, placing, placementDone: false, promoted: false, demoted: false, shieldUsed: false, mmrDelta };
  if (placing) {
    r.colocacion++;
    if (!inPlacement(r)) {
      r.puntos = Math.max(r.puntos, pointsFromMmr(r.mmr));
      out.placementDone = true;
      out.after = r.puntos;
      out.delta = r.puntos - before;
    }
  } else {
    let after = clamp(before + Math.round(pl), 0, MAX_POINTS);
    if (r.escudo > 0) {
      const floor = divisionFloor(before);
      if (after < floor) {
        after = floor;
        out.shieldUsed = true;
      }
      r.escudo--;
    }
    out.promoted = divisionIndex(after) > divisionIndex(before);
    out.demoted = divisionIndex(after) < divisionIndex(before);
    if (out.promoted) r.escudo = SHIELD_GAMES;
    r.puntos = after;
    out.after = after;
    out.delta = after - before;
    // De dónde salen esos PL, línea a línea (suman exactamente el cambio)
    if (parts) out.desglose = breakdownLines(parts, raw, out.delta, { shield: out.shieldUsed });
  }
  r.mejor = Math.max(r.mejor, r.puntos);
  // (las de colocación no dan PL: se anota cuál de las cinco fue)
  r.historial.unshift({ fecha: Date.now(), puntos: r.puntos, delta: out.delta, temporada: r.temporada, version: RANKED_VERSION, ...info, ...(placing ? { colocacion: r.colocacion } : {}), ...(out.desglose ? { desglose: out.desglose.map((l) => [l.id, l.pl]) } : {}) });
  trimHistory(r);
  remember(r, info.partida);
  return out;
}

/**
 * El historial de la temporada, en su tamaño: como mucho HISTORY partidas, y
 * solo las HISTORY_DETAIL más recientes con todo su detalle (las demás se
 * resumen: el perfil con cuenta tiene un tope de tamaño en el servidor).
 */
function trimHistory(r) {
  r.historial.length = Math.min(r.historial.length, HISTORY);
  for (let i = HISTORY_DETAIL; i < r.historial.length; i++) {
    const h = r.historial[i];
    if (h && (h.version || (h.desglose && h.desglose.length))) r.historial[i] = archiveEntry(h, r.temporada);
  }
}

/** Anota la partida como resuelta. */
function remember(r, id) {
  if (!id) return;
  r.aplicadas = [id, ...(r.aplicadas || []).filter((x) => x !== id)].slice(0, APPLIED);
}

/** ¿Ya se resolvió esta partida? (un final repetido o tras recargar, DEV07) */
export function alreadyApplied(r, id) {
  return !!id && Array.isArray(r.aplicadas) && r.aplicadas.includes(id);
}

/**
 * Partida anulada (en línea, si se pierde al anfitrión o tu partida deja de
 * coincidir con la de los demás): no cuenta ni a favor ni en contra, pero
 * queda en el historial con su motivo. Una sola vez. Las anuladas por
 * desincronización (`desinc`) se cuentan: tienen tope por temporada.
 */
export function voidResult(r, { partida = '', motivo = '', desinc = false } = {}) {
  if (alreadyApplied(r, partida)) return null;
  if (desinc) r.desincs = (r.desincs || 0) + 1;
  r.historial.unshift({ fecha: Date.now(), puntos: r.puntos, delta: 0, tipo: r.modalidad === 'online' ? 'sala' : 'ia', anulada: true, ...(desinc ? { desinc: true } : {}), motivo: String(motivo).slice(0, 120), partida: partida || undefined, temporada: r.temporada, version: RANKED_VERSION });
  trimHistory(r);
  remember(r, partida);
  return { void: true, motivo, before: r.puntos, after: r.puntos, delta: 0, ...(desinc ? { desincs: r.desincs, desincMax: DESYNC_VOIDS } : {}) };
}

/**
 * Anulaciones por desincronización que se admiten por temporada y cola. Una
 * desincronización suele ser un fallo (y entonces lo justo es que no cuente),
 * pero también es la forma de librarse de una derrota con un cliente
 * manipulado: pasado el tope, cuenta como retirada.
 */
export const DESYNC_VOIDS = 3;

/** ¿Se puede anular todavía una partida por desincronización esta temporada? */
export function canVoidDesync(r) {
  return (r.desincs || 0) < DESYNC_VOIDS;
}

/**
 * Los demás jugadores tal como quedan si te retiras AHORA en el puesto `mine`
 * (rendirte, salir, cerrar la página o perder la conexión): los que siguen en
 * pie quedan por delante de ti; los ya eliminados conservan su puesto, por
 * detrás. rivals: [{ mmr, place, alive }]. Devuelve [{ mmr, place }] que se
 * puede guardar (place 0 = sin puesto conocido).
 */
export function rivalsAtWithdrawal(rivals, mine) {
  const ahead = Math.max(1, (Number.isFinite(mine) && mine > 0 ? mine : 2) - 1);
  return (rivals || []).map((h) => {
    const p = Number.isFinite(h.place) && h.place > 0 ? Math.floor(h.place) : 0;
    return { mmr: Math.round(Number(h.mmr) || MMR_START), place: h.alive ? Math.min(p || ahead, ahead) : p, ...rivalKey({ id: h.id, vivo: h.alive }) };
  });
}

/**
 * La clave firmada de un rival (16 hex) y si seguía en pie, para el informe
 * de la partida al servidor (C5). Sin clave no se guarda nada de esto.
 */
function rivalKey(h) {
  return typeof h.id === 'string' && /^[0-9a-f]{16}$/.test(h.id) ? { id: h.id, ...(h.vivo ? { vivo: 1 } : {}) } : {};
}

/**
 * Los rivales guardados con una clasificatoria en línea que quedó a medias
 * (`r.pendiente`), listos para `applyRoomResult`. Sin puesto tuyo guardado
 * cuentas como el último: todos quedan por delante. (Antes un abandono se
 * resolvía sin rivales y salía mucho más barato que perder jugando.)
 */
export function pendingRivals(pendiente) {
  const list = pendiente && Array.isArray(pendiente.rivales) ? pendiente.rivales : [];
  const mine = pendiente && pendiente.puesto > 0;
  return list.map((h) => ({ mmr: Number(h.mmr) || MMR_START, place: mine ? (h.place > 0 ? h.place : Infinity) : 1 }));
}

/**
 * Migración a colas separadas (DEV07). El rango mixto de antes se guarda
 * entero como histórico; las dos colas empiezan sus colocaciones con tu nivel
 * oculto (MMR) de entonces como punto de partida, y cada una se lleva sus
 * partidas del historial. Devuelve { ia, online, historico }.
 */
export function splitRanks(old, date = new Date()) {
  const mixed = normalizeRank(old, 'mixta');
  const played = mixed.partidas > 0 || mixed.colocacion > 0 || mixed.anteriores.length > 0;
  const seed = (modalidad, tipo) => {
    const r = newRank(date, modalidad);
    r.temporada = mixed.temporada;
    if (played) r.mmr = mixed.mmr;
    r.historial = mixed.historial.filter((h) => (h.tipo === 'sala' ? 'sala' : 'ia') === tipo).map((h) => ({ ...h, previa: true }));
    return r;
  };
  return { ia: seed('ia', 'ia'), online: seed('online', 'sala'), historico: played ? { ...mixed, modalidad: 'mixta', pendiente: null, cerrado: date.getTime() } : null };
}

/**
 * PL de una partida: lo que mejoras lo esperado (`parts`: [{ id, valor }], una
 * o varias partes), ajustado si tu MMR va por delante o por detrás de tu
 * rango, más el extra por ganar, dentro de los límites. Devuelve { pl, raw,
 * parts }: los PL, la suma antes de límites y redondeo, y todas las partes
 * (las tuyas más 'nivel' y, si ganas, 'victoria') para el desglose.
 */
function plParts(r, parts, won) {
  const lag = clamp((r.mmr - mmrFromPoints(r.puntos)) / 50, -10, 10);
  const gain = parts.reduce((a, p) => a + p.valor, 0);
  const raw = gain + lag + (won ? 8 : 0);
  let pl = clamp(raw, -35, 50);
  if (gain >= 0 && pl < 1) pl = 1; // hacerlo mejor de lo esperado nunca resta
  return { pl: Math.round(pl), raw, parts: [...parts, { id: 'nivel', valor: lag }, ...(won ? [{ id: 'victoria', valor: 8 }] : [])] };
}

/** Lo que se sabe de la partida para el historial: duración (s) y territorio máximo (%, con un decimal). */
function matchFacts(dur, terr) {
  const out = {};
  if (Number.isFinite(dur) && dur > 0) out.dur = Math.min(86400, Math.round(dur));
  if (Number.isFinite(terr) && terr > 0) out.terr = Math.min(100, Math.round(terr * 10) / 10);
  return out;
}

/**
 * El desglose de los PL de una partida, en líneas enteras que suman
 * exactamente `delta` (lo que de verdad cambió tu rango): cada parte
 * redondeada (el redondeo se lo lleva la mayor) y, si los límites por partida,
 * el suelo de 0 puntos o el escudo cambiaron el total, una línea más
 * ('limite' o 'escudo') con esa diferencia. Devuelve [{ id, pl }].
 */
export function breakdownLines(parts, raw, delta, { shield = false } = {}) {
  const lines = parts.map((p) => ({ id: p.id, pl: Math.round(p.valor) || 0 })); // (|| 0: nunca un −0)
  const whole = Math.round(raw);
  const fold = whole - lines.reduce((a, l) => a + l.pl, 0);
  if (fold && lines.length) lines.reduce((a, l) => (Math.abs(l.pl) > Math.abs(a.pl) ? l : a), lines[0]).pl += fold;
  if (delta !== whole) lines.push({ id: shield ? 'escudo' : 'limite', pl: delta - whole });
  return lines;
}

/**
 * Resultado de una clasificatoria contra la IA. `place`: { place, of } entre
 * las naciones. Rendirse o irse (`abandon`) no tiene castigo aparte: cuenta
 * el puesto en el que te retiras (el de quedar eliminado en ese momento).
 * Sin puesto conocido, cuenta como el último.
 */
export function applyAiResult(r, place, { difficulty = aiDifficultyFor(r), abandon = false, partida = '', dur = 0, terr = 0 } = {}) {
  if (alreadyApplied(r, partida)) return null;
  const perf = !place ? 0 : place.of <= 1 ? 1 : 1 - (place.place - 1) / (place.of - 1);
  const ai = AI_RATING[difficulty] || AI_RATING.normal;
  // El MMR se mueve según lo esperado de tu nivel real; los PL, según lo
  // esperado de tu rango (y luego se ajustan si tu MMR va por delante o detrás)
  const expected = expectedPerf(r.mmr, ai);
  const expectedRank = expectedPerf(mmrFromPoints(r.puntos), ai);
  const won = !abandon && place && place.place === 1;
  const K = inPlacement(r) ? 120 : 60;
  const pl = plParts(r, [{ id: 'puesto', valor: 60 * (perf - expectedRank) }], won);
  return applyChange(r, {
    mmrDelta: K * (perf - expected),
    ...pl,
    won,
    info: { tipo: 'ia', puesto: place ? place.place : 0, de: place ? place.of : 0, abandono: abandon || undefined, partida: partida || undefined, ...matchFacts(dur, terr) },
  });
}

/**
 * Resultado de una sala clasificatoria: Elo entre las personas (cada pareja,
 * quién quedó por delante) y una parte pequeña según tu puesto entre todas
 * las naciones. `humans`: [{ mmr, place }] de los demás jugadores.
 */
export function applyRoomResult(r, place, humans, { abandon = false, partida = '', dur = 0, terr = 0 } = {}) {
  if (alreadyApplied(r, partida)) return null;
  // Rendirse o irse: cuenta el puesto en que te retiras, sin castigo aparte
  const perf = !place ? 0 : place.of <= 1 ? 1 : 1 - (place.place - 1) / (place.of - 1);
  const mine = place ? place.place : Infinity;
  let s = 0;
  let e = 0;
  let eRank = 0;
  for (const h of humans) {
    const theirs = Number.isFinite(h.place) && h.place > 0 ? h.place : Infinity;
    s += mine < theirs ? 1 : mine === theirs ? 0.5 : 0;
    // (un rival sin nivel conocido cuenta como uno de partida; uno con MMR 0 es un 0, no un desconocido)
    const theirMmr = h.mmr != null && Number.isFinite(Number(h.mmr)) ? Number(h.mmr) : MMR_START;
    e += 1 / (1 + 10 ** ((theirMmr - r.mmr) / 400));
    eRank += 1 / (1 + 10 ** ((theirMmr - mmrFromPoints(r.puntos)) / 400));
  }
  const n = Math.max(1, humans.length);
  const elo = (s - e) / n; // de -1 a 1
  const eloRank = (s - eRank) / n;
  const nations = perf - 0.75;
  const won = !abandon && place && place.place === 1;
  const K = inPlacement(r) ? 96 : 48;
  // Tu puesto entre las PERSONAS de la sala (1 + las que quedaron por delante)
  const entre = humans.length ? [1 + humans.filter((h) => (Number.isFinite(h.place) && h.place > 0 ? h.place : Infinity) < mine).length, humans.length + 1] : undefined;
  const pl = plParts(r, [{ id: 'humanos', valor: 45 * eloRank }, { id: 'naciones', valor: 12 * nations }], won);
  const out = applyChange(r, {
    mmrDelta: K * elo + 20 * nations,
    ...pl,
    won,
    info: { tipo: 'sala', puesto: place ? place.place : 0, de: place ? place.of : 0, rivales: humans.length, entre, abandono: abandon || undefined, partida: partida || undefined, ...matchFacts(dur, terr) },
  });
  if (entre) out.humanos = { place: entre[0], of: entre[1] };
  return out;
}

/**
 * Ajuste de PL por partida (de −10 a +10) cuando tu nivel oculto (MMR) va por
 * delante (+) o por detrás (−) de tu rango.
 */
export function mmrLag(r) {
  return Math.round(clamp((r.mmr - mmrFromPoints(r.puntos)) / 50, -10, 10));
}

/**
 * Lo que te daría la próxima partida según cómo quedes, calculado sobre una
 * copia de tu rango (el tuyo no se toca). En colocación, como si ya la
 * hubieras acabado con tu nivel de ahora (`estimate`: ese rango estimado).
 * kind 'ia': tu puesto entre las naciones; 'sala': entre 5 personas de tu nivel.
 */
export function previewResults(r, kind = 'ia') {
  const base = normalizeRank(JSON.parse(JSON.stringify(r)), r.modalidad);
  base.aplicadas = [];
  const placing = inPlacement(base);
  if (placing) {
    base.colocacion = PLACEMENT_GAMES;
    base.puntos = Math.max(base.puntos, pointsFromMmr(base.mmr));
  }
  const run = (fn) => {
    const c = JSON.parse(JSON.stringify(base));
    const out = fn(c);
    return out ? out.delta : 0;
  };
  let rows;
  if (kind === 'sala') {
    const total = RANKED_ROOM.bots + 5;
    // Tú y 4 personas de tu nivel; tu puesto entre ellas y, aproximado, entre todas las naciones
    const spots = [
      { human: 1, place: 1, label: '1.º de 5', sub: 'ganas la partida' },
      { human: 2, place: 4, label: '2.º de 5', sub: 'por delante de 3' },
      { human: 3, place: 9, label: '3.º de 5', sub: 'a media tabla' },
      { human: 5, place: 26, label: '5.º de 5', sub: 'el último de las personas' },
    ];
    rows = spots.map((sp) => ({
      label: sp.label,
      sub: sp.sub,
      delta: run((c) => applyRoomResult(c, { place: sp.place, of: total }, [1, 2, 3, 4, 5].filter((h) => h !== sp.human).map((h) => ({ mmr: base.mmr, place: h < sp.human ? h : h + 30 })))),
    }));
  } else {
    const total = RANKED_AI.bots + 1;
    const mid = Math.round(total / 2);
    const spots = [
      [1, '1.º', 'ganas la partida'],
      [5, '5.º', 'entre los mejores'],
      [15, '15.º', 'primer sexto'],
      [mid, `${mid}.º`, 'a media tabla'],
      [total, `${total}.º`, 'el último'],
    ];
    rows = spots.map(([place, label, sub]) => ({ label, sub, delta: run((c) => applyAiResult(c, { place, of: total })) }));
  }
  return { rows, placing, estimate: placing ? rankOf(base.puntos).label : '', lag: mmrLag(base), shield: base.escudo };
}

/**
 * Tu próximo objetivo: la división o liga siguiente y los PL que faltan
 * (null en Challenger: ya no hay más arriba).
 */
export function nextGoal(r) {
  const k = rankOf(r.puntos);
  if (k.index === LEAGUES.length - 1) return null;
  if (k.league.apex) {
    const L = LEAGUES[k.index + 1];
    return { label: L.name, need: L.base - k.points, league: L };
  }
  const nextPts = Math.floor(k.points / 100) * 100 + 100;
  const n = rankOf(nextPts);
  return { label: n.label, need: nextPts - k.points, league: n.league, promotion: n.index > k.index };
}

/** Texto corto del rango: «Plata II · 45 PL», «Colocación 2/5». */
export function rankText(r) {
  if (inPlacement(r)) return `Colocación ${r.colocacion}/${PLACEMENT_GAMES}`;
  const k = rankOf(r.puntos);
  return `${k.label} · ${k.pl} PL`;
}

// ---------------------------------------------------------------- insignia

const rgb = (c, a = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
const mix = (c, k) => c.map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
const TAU = Math.PI * 2;

// Los emblemas (una tira con las 8 ligas) se cargan una vez; mientras tanto
// (o fuera del navegador) se dibuja un medallón sencillo con los colores de la liga
let artImg = null;
let artOk = false;
const artWaiting = new Set();
function rankArt() {
  if (!artImg && typeof Image !== 'undefined') {
    artImg = new Image();
    artImg.decoding = 'async';
    artImg.onload = () => {
      artOk = true;
      for (const fn of artWaiting) {
        try {
          fn();
        } catch {
          /* un lienzo que ya no existe */
        }
      }
      artWaiting.clear();
    };
    artImg.src = RANK_SPRITE;
  }
  return artOk ? artImg : null;
}
rankArt();

/** ¿Están cargados los emblemas? */
export function rankArtReady() {
  return !!rankArt();
}

/** Llama a `fn` cuando los emblemas estén listos (ya, si lo están). */
export function whenRankArt(fn) {
  if (rankArt()) fn();
  else if (artImg) artWaiting.add(fn);
}

// Lienzo de trabajo para el destello (solo sobre el dibujo, no sobre el fondo)
let shineCanvas = null;

/**
 * Dibuja la insignia de una liga en (cx, cy) con alto `size`: el emblema de
 * la liga (Hierro… Challenger) y, si tiene división, una cinta con ella.
 * `league` null = sin clasificar (colocación): el escudo del interrogante y,
 * con `opts.placement` (partidas de colocación jugadas), una cinta con cinco
 * rombos que se van encendiendo.
 * `opts.shine` (0-1): una franja de luz que cruza el emblema (se repinta para
 * animarla). `opts.t` (segundos): insignia viva, que flota, respira su luz y
 * despliega los efectos de su liga (insignia-fx.js).
 */
export function drawBadge(ctx, cx, cy, size, league, div = 0, opts = {}) {
  const s = size / 100;
  const tier = league ? Math.max(0, LEAGUES.indexOf(league)) : -1;
  const t = Number(opts.t);
  const live = Number.isFinite(t);
  const L = league || UNRANKED;
  const C = L.color;
  const lite = mix(C, 0.55);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // (la imagen, a los píxeles que va a ocupar de verdad)
  const img = league ? rankArt() : arteSinClasificar(ctx.getTransform ? Math.abs(ctx.getTransform().a) * 128 : undefined);

  // ---- Luz detrás (respira si está viva)
  {
    const k = (league ? 0.1 + tier * 0.045 : 0.07) + (live ? 0.08 * Math.sin(t * 2.1) : 0);
    const g = ctx.createRadialGradient(0, -6, 6, 0, -6, 74);
    g.addColorStop(0, rgb(C, Math.max(0, k)));
    g.addColorStop(1, rgb(C, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -6, 74, 0, TAU);
    ctx.fill();
  }
  const bob = live ? Math.sin(t * 1.7) * 2.2 : 0;
  if (live && img) fxDetras(ctx, tier, t);
  // ---- Sombra de la pieza sobre el fondo (insignias grandes: `opts.sombra`)
  if (opts.sombra && img) {
    const g = ctx.createRadialGradient(0, 6, 20, 0, 6, 66);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
    g.addColorStop(0.7, 'rgba(0, 0, 0, 0.3)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 6, 66, 0, TAU);
    ctx.fill();
  }

  if (img) {
    // ---- Emblema (una casilla de la tira de ligas, o el de «sin clasificar»)
    const T = league ? RANK_TILE : img.width;
    const sx = league ? tier * T : 0;
    const box = 128;
    const x = -box / 2;
    const y = -70 + bob;
    ctx.drawImage(img, sx, 0, T, T, x, y, box, box);
    // ---- Destello (solo sobre el dibujo)
    const shine = Number(opts.shine);
    if (shine >= 0 && shine <= 1 && typeof document !== 'undefined') {
      const S = RANK_TILE;
      if (!shineCanvas) {
        shineCanvas = document.createElement('canvas');
        shineCanvas.width = shineCanvas.height = S;
      }
      const sc = shineCanvas.getContext('2d');
      sc.globalCompositeOperation = 'source-over';
      sc.clearRect(0, 0, S, S);
      sc.drawImage(img, sx, 0, T, T, 0, 0, S, S);
      sc.globalCompositeOperation = 'source-in';
      const bx = -0.35 * S + shine * 1.7 * S;
      const g = sc.createLinearGradient(bx - S * 0.2, 0, bx + S * 0.2, S * 0.6);
      g.addColorStop(0, 'rgba(255, 255, 255, 0)');
      g.addColorStop(0.5, 'rgba(255, 250, 235, 0.55)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      sc.fillStyle = g;
      sc.fillRect(0, 0, S, S);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(shineCanvas, x, y, box, box);
      ctx.restore();
    }
    // ---- Lo propio de cada liga, por delante (chispas, centelleos, ojos, órbitas)
    if (live) fxDelante(ctx, tier, t, bob);
  } else {
    // ---- Medallón sencillo (colocación, o mientras cargan los emblemas)
    const D = L.dark;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.arc(0, -4 + bob, 37, 0, TAU);
    const metal = ctx.createLinearGradient(-30, -44, 30, 40);
    metal.addColorStop(0, rgb(lite));
    metal.addColorStop(0.4, rgb(C));
    metal.addColorStop(1, rgb(mix(D, -0.35)));
    ctx.fillStyle = metal;
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = rgb(mix(D, -0.6));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -4 + bob, 27, 0, TAU);
    const plate = ctx.createLinearGradient(0, -30, 0, 22);
    plate.addColorStop(0, rgb(mix(D, -0.15)));
    plate.addColorStop(1, rgb(mix(D, -0.6)));
    ctx.fillStyle = plate;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = rgb(mix(C, 0.2), 0.55);
    ctx.stroke();
    ctx.fillStyle = rgb(lite);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 32.5, -4 + bob + Math.sin(a) * 32.5, 1.7, 0, TAU);
      ctx.fill();
    }
    ctx.font = '900 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    const mark = league ? league.name[0] : '?';
    ctx.strokeText(mark, 0, -2 + bob);
    ctx.fillStyle = '#f2f4f8';
    ctx.fillText(mark, 0, -2 + bob);
  }

  // ---- Cinta: la división o, sin clasificar, las partidas de colocación jugadas
  const label = league && div ? DIVISIONS[4 - div] : '';
  const hechas = league ? NaN : Number(opts.placement);
  if (Number.isFinite(hechas)) {
    const y = 47;
    const half = 34;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.moveTo(-half, y - 1);
    ctx.lineTo(half, y - 1);
    ctx.lineTo(half + 4, y + 6);
    ctx.lineTo(half, y + 13);
    ctx.lineTo(-half, y + 13);
    ctx.lineTo(-half - 4, y + 6);
    ctx.closePath();
    const rib = ctx.createLinearGradient(0, y - 1, 0, y + 13);
    rib.addColorStop(0, 'rgb(46, 55, 76)');
    rib.addColorStop(1, 'rgb(16, 20, 31)');
    ctx.fillStyle = rib;
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(196, 210, 236, 0.75)';
    ctx.stroke();
    for (let i = 0; i < PLACEMENT_GAMES; i++) {
      const px = (i - (PLACEMENT_GAMES - 1) / 2) * 12.4;
      const on = i < hechas;
      // La siguiente por jugar late (si la insignia está viva)
      const next = live && i === hechas ? 0.5 + 0.5 * Math.sin(t * 3.2) : 0;
      ctx.beginPath();
      ctx.moveTo(px, y + 1.6);
      ctx.lineTo(px + 4.2, y + 6);
      ctx.lineTo(px, y + 10.4);
      ctx.lineTo(px - 4.2, y + 6);
      ctx.closePath();
      if (on) {
        const g = ctx.createLinearGradient(px, y + 1.6, px, y + 10.4);
        g.addColorStop(0, 'rgb(255, 255, 255)');
        g.addColorStop(1, 'rgb(150, 200, 255)');
        ctx.save();
        ctx.shadowColor = 'rgba(150, 205, 255, 0.95)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = `rgba(${Math.round(9 + 120 * next)}, ${Math.round(12 + 150 * next)}, ${Math.round(20 + 190 * next)}, 1)`;
        ctx.fill();
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = `rgba(150, 166, 196, ${0.55 + 0.4 * next})`;
        ctx.stroke();
      }
    }
  }
  if (label) {
    const D = L.dark;
    const y = 47;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.moveTo(-19, y - 1);
    ctx.lineTo(19, y - 1);
    ctx.lineTo(22, y + 6);
    ctx.lineTo(19, y + 13);
    ctx.lineTo(-19, y + 13);
    ctx.lineTo(-22, y + 6);
    ctx.closePath();
    const rib = ctx.createLinearGradient(0, y - 1, 0, y + 13);
    rib.addColorStop(0, rgb(mix(D, -0.1)));
    rib.addColorStop(1, rgb(mix(D, -0.55)));
    ctx.fillStyle = rib;
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = rgb(lite, 0.9);
    ctx.stroke();
    ctx.font = '900 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff6dc';
    ctx.fillText(label, 0, y + 6.5);
  }
  ctx.restore();
}

/** Un lienzo con la insignia del rango `r` (o de unos puntos), a la densidad de la pantalla. */
export function badgeCanvas(r, px = 48, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return null;
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  const c = doc.createElement('canvas');
  c.width = c.height = Math.round(px * dpr * 1.3);
  c.style.width = c.style.height = `${Math.round(px * 1.3)}px`;
  c.className = 'insignia';
  c.setAttribute('aria-hidden', 'true');
  paintBadge(c, r);
  return c;
}

/** Repinta un lienzo de insignia con el rango `r` ({ puntos, colocacion } o un número de puntos). */
export function paintBadge(c, r) {
  const placing = typeof r === 'object' && r && inPlacement(r);
  const k = rankOf(typeof r === 'number' ? r : r ? r.puntos : 0);
  paintBadgeIn(c, placing ? null : k.league, placing ? 0 : k.div, placing && c.width >= 96 ? { placement: r.colocacion } : {});
}

/**
 * Pinta la insignia de `league` llenando el lienzo `c` (lo borra antes) y la
 * repinta cuando carguen los emblemas si aún no estaban. `y`/`h`: centro y
 * alto en fracciones del alto del lienzo.
 */
export function paintBadgeIn(c, league, div = 0, { y = 0.54, h = 0.72, ...opts } = {}) {
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  drawBadge(ctx, c.width / 2, c.height * y, c.height * h, league, div, opts);
  if (league && !artOk) whenRankArt(() => paintBadgeIn(c, league, div, { y, h, ...opts }));
}
