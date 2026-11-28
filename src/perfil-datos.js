// Cuentas del perfil (sin DOM): modo y resultado de cada partida del
// historial, filtros, rendimiento, récords personales, estilo de juego y la
// ficha del perfil público (lo que se publica y lo que se enseña de otro
// jugador). La interfaz está en perfil-ui.js; lo publica social.js.
import { ACHIEVEMENTS, MEDALS_MAX, cleanMedals, hasAchievement, levelInfo, titleName } from './profile.js';
import { rankOf } from './rangos.js';
import { rangoDe } from './catalogo.js';
import { achCategory } from './rpg.js';

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const num = (v, lo = 0, hi = 1e9) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : lo);

/** Partidas del historial que se publican en el perfil público. */
export const PUBLIC_GAMES = 10;
/** Tamaño máximo de la ficha pública en JSON (el servidor también lo mira). */
export const PUBLIC_MAX_BYTES = 16384;

// ------------------------------------------------------------ historial

/** ¿Ganaste esa partida? (también en alianza) */
export function isWin(g) {
  return !!g && typeof g.resultado === 'string' && g.resultado.startsWith('victoria');
}

/** Modo de una partida del historial: 'clasif' (clasificatoria), 'online' o 'ia'. */
export function gameMode(g) {
  if (!g) return 'ia';
  if (g.clasif) return 'clasif';
  return g.online ? 'online' : 'ia';
}

export const MODE_NAMES = { ia: 'Contra la IA', online: 'En línea', clasif: 'Clasificatoria' };

/** Texto del resultado: Victoria, Derrota, Abandonada o Interrumpida. */
export function resultText(g) {
  if (isWin(g)) return g.resultado === 'victoria en alianza' ? 'Victoria en alianza' : 'Victoria';
  if (g && g.resultado === 'abandonada') return 'Abandonada';
  if (g && g.resultado === 'interrumpida') return 'Interrumpida';
  return 'Derrota';
}

/**
 * La partida del rango (rangos.js) que corresponde a una clasificatoria del
 * historial: la de su cola con la fecha más cercana (se anotan a la vez, al
 * acabar; como mucho 10 minutos de diferencia). null si no es clasificatoria
 * o no se encuentra (temporadas anteriores, historial recortado…).
 */
export function rankedEntry(profile, g) {
  if (!g || !g.clasif) return null;
  const online = g.clasif === 'sala' || (g.clasif !== 'ia' && g.online);
  const lists = [online ? profile.rangoOnline : profile.rango, profile.rangoHistorico].filter(Boolean).map((r) => r.historial || []);
  let best = null;
  let gap = 10 * 60 * 1000;
  for (const list of lists) {
    for (const h of list) {
      const d = Math.abs((h.fecha || 0) - (g.fecha || 0));
      if (d <= gap) {
        gap = d;
        best = h;
      }
    }
  }
  return best;
}

/** Cambio de PL de una clasificatoria del historial (o null). */
export function rankedDelta(profile, g) {
  const h = rankedEntry(profile, g);
  if (!h || h.anulada) return null;
  return Number.isFinite(h.delta) ? h.delta : null;
}

/**
 * Filtra el historial: `resultado` ('todas', 'victorias', 'derrotas'),
 * `modo` ('todos', 'ia', 'online', 'clasif') y `mapa` ('todos' o su id).
 */
export function filterHistory(list, { resultado = 'todas', modo = 'todos', mapa = 'todos' } = {}) {
  return (list || []).filter((g) => {
    if (resultado === 'victorias' && !isWin(g)) return false;
    if (resultado === 'derrotas' && isWin(g)) return false;
    if (modo !== 'todos' && gameMode(g) !== modo) return false;
    if (mapa !== 'todos' && g.mapa !== mapa) return false;
    return true;
  });
}

/** Los mapas que salen en el historial, sin repetir (en el orden en que aparecen). */
export function historyMaps(list) {
  return [...new Set((list || []).map((g) => g.mapa).filter(Boolean))];
}

/** Puesto relativo de una partida: 1 el primero, 0 el último (null sin puesto). */
export function placeScore(g) {
  if (!g || !(g.puesto > 0) || !(g.de > 1)) return null;
  return clamp01(1 - (g.puesto - 1) / (g.de - 1));
}

// ------------------------------------------------------------ rendimiento

/** Duración larga en texto: «45 min», «3 h 20 min», «12 h». */
export function durationText(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s < 60) return s ? `${s} s` : '0 min';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h >= 10 || !r ? `${h} h` : `${h} h ${r} min`;
}

/**
 * Rendimiento: las cifras de siempre (stats, de todas tus partidas) y lo que
 * se saca del historial guardado (las últimas partidas): puesto medio,
 * territorio medio y victorias por modo.
 */
export function performanceStats(profile) {
  const s = profile.stats || {};
  const hist = profile.historial || [];
  const placed = hist.filter((g) => g.puesto > 0 && g.de > 1);
  const byMode = { ia: { n: 0, v: 0 }, online: { n: 0, v: 0 }, clasif: { n: 0, v: 0 } };
  for (const g of hist) {
    const m = byMode[gameMode(g)];
    m.n++;
    if (isWin(g)) m.v++;
  }
  const partidas = s.partidas || 0;
  return {
    partidas,
    victorias: s.victorias || 0,
    winRate: partidas ? (s.victorias || 0) / partidas : 0,
    avgPlace: placed.length ? placed.reduce((a, g) => a + g.puesto, 0) / placed.length : null,
    avgPct: hist.length ? hist.reduce((a, g) => a + (Number(g.pct) || 0), 0) / hist.length : null,
    tiempoJugado: s.tiempoJugado || 0,
    eliminaciones: s.eliminaciones || 0,
    edificios: s.edificios || 0,
    alianzas: s.alianzas || 0,
    online: s.online || 0,
    clasificatorias: s.clasificatorias || 0,
    mejorPct: s.mejorPct || 0,
    mejorTiempo: s.mejorTiempo ?? null,
    recientes: hist.length,
    byMode,
  };
}

/**
 * Récords personales, de las estadísticas y del historial: [{ id, icon,
 * label, value, detail, game }] (`game`: la partida del historial, si se sabe).
 */
export function personalRecords(profile, { mapName = (id) => id || '—', time = (s) => `${s}` } = {}) {
  const s = profile.stats || {};
  const hist = profile.historial || [];
  const out = [];
  const when = (g) => (g ? new Date(g.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '');
  const detail = (g) => (g ? `${mapName(g.mapa)} · ${when(g)}` : 'De todas tus partidas');
  const maxBy = (fn) => hist.reduce((best, g) => (fn(g) > (best ? fn(best) : -Infinity) ? g : best), null);
  // Mayor territorio (de siempre; la partida, si sigue en el historial)
  const pctGame = maxBy((g) => Number(g.pct) || 0);
  const bestPct = Math.max(s.mejorPct || 0, pctGame ? pctGame.pct || 0 : 0);
  if (bestPct > 0) out.push({ id: 'territorio', icon: '🗺️', label: 'Mayor territorio', value: `${Math.round(bestPct * 100)} %`, detail: detail(pctGame && Math.abs(pctGame.pct - bestPct) < 1e-6 ? pctGame : null), game: pctGame && Math.abs(pctGame.pct - bestPct) < 1e-6 ? pctGame : null });
  // Victoria más rápida
  const wins = hist.filter(isWin);
  const fastGame = wins.reduce((b, g) => (!b || g.duracion < b.duracion ? g : b), null);
  const fast = s.mejorTiempo ?? (fastGame ? fastGame.duracion : null);
  if (fast != null) out.push({ id: 'rapida', icon: '⚡', label: 'Victoria más rápida', value: time(fast), detail: detail(fastGame && fastGame.duracion === fast ? fastGame : null), game: fastGame && fastGame.duracion === fast ? fastGame : null });
  // Más eliminaciones en una partida
  const elimGame = maxBy((g) => g.elim || 0);
  if (elimGame && elimGame.elim > 0) out.push({ id: 'eliminaciones', icon: '⚔️', label: 'Más eliminaciones', value: String(elimGame.elim), detail: detail(elimGame), game: elimGame });
  // Mejor puesto (entre más naciones, mejor)
  const placeGame = hist.filter((g) => g.puesto > 0 && g.de > 1).reduce((b, g) => (!b || g.puesto < b.puesto || (g.puesto === b.puesto && g.de > b.de) ? g : b), null);
  if (placeGame) out.push({ id: 'puesto', icon: '🏅', label: 'Mejor puesto', value: `${placeGame.puesto}.º de ${placeGame.de}`, detail: detail(placeGame), game: placeGame });
  // Partida más larga
  const longGame = maxBy((g) => g.duracion || 0);
  if (longGame && longGame.duracion > 0) out.push({ id: 'larga', icon: '⏳', label: 'Partida más larga', value: time(longGame.duracion), detail: detail(longGame), game: longGame });
  // Más edificios en una partida
  const buildGame = maxBy((g) => g.edif || 0);
  if (buildGame && buildGame.edif > 0) out.push({ id: 'edificios', icon: '🏗️', label: 'Más edificios', value: String(buildGame.edif), detail: detail(buildGame), game: buildGame });
  // Mejor racha de victorias (en el historial guardado, de la más antigua a la última)
  let streak = 0;
  let run = 0;
  for (const g of [...hist].reverse()) {
    run = isWin(g) ? run + 1 : 0;
    streak = Math.max(streak, run);
  }
  if (streak > 0) out.push({ id: 'racha', icon: '🔥', label: 'Mejor racha', value: `${streak} ${streak === 1 ? 'victoria' : 'victorias seguidas'}`, detail: `Últimas ${hist.length} partidas`, game: null });
  // Mejor liga (de las dos colas, esta temporada y las anteriores)
  const bestPts = bestLeaguePoints(profile);
  if (bestPts != null) out.push({ id: 'liga', icon: '🏆', label: 'Mejor liga', value: rankOf(bestPts).label, detail: 'Clasificatoria', game: null, points: bestPts });
  return out;
}

/** Los mejores puntos de liga que has tenido (null si nunca terminaste la colocación). */
export function bestLeaguePoints(profile) {
  let best = null;
  for (const r of [profile.rango, profile.rangoOnline, profile.rangoHistorico]) {
    if (!r) continue;
    if ((r.colocacion || 0) >= 5) best = Math.max(best ?? 0, r.mejor || 0, r.puntos || 0);
    for (const a of r.anteriores || []) {
      const v = a.mejor ?? a.puntos;
      if (Number.isFinite(v)) best = Math.max(best ?? 0, v);
    }
  }
  return best;
}

// --------------------------------------------------------- estilo de juego

/** Etiquetas del estilo de juego. */
export const STYLE_LABELS = { conquista: 'Conquistador', economia: 'Estratega', diplomacia: 'Diplomático', equilibrado: 'Equilibrado' };
const ECO_ACH = ['arquitecto', 'metropolis', 'urbanista', 'constructor', 'industrial', 'tesoro', 'millonario', 'magnate_oro', 'magnate_mundial'];
const DIP_ACH = ['alianza_victoriosa', 'diplomatico', 'diplomatico_total', 'pacificador', 'cooperativo'];
const WAR_ACH = ['verdugo', 'tormenta', 'centurion', 'medio_mundo', 'imperio', 'gran_victoria', 'capitalino'];

/**
 * En qué destacas (0 a 1 cada una): Conquista (territorio y eliminaciones),
 * Economía (edificios por partida) y Diplomacia (alianzas por partida); un
 * poco también las gestas de cada tipo. `etiqueta`: la que más destaca, o
 * «Equilibrado» si las dos primeras van casi a la par. `pocas`: con menos de
 * 3 partidas aún no dice mucho.
 */
export function playStyle(profile) {
  const s = profile.stats || {};
  const hist = profile.historial || [];
  const n = Math.max(1, s.partidas || 0);
  const avgPct = hist.length ? hist.reduce((a, g) => a + (Number(g.pct) || 0), 0) / hist.length : s.mejorPct || 0;
  const share = (ids) => ids.filter((id) => profile.logros && hasAchievement(profile, id)).length / ids.length;
  const conquista = clamp01(0.45 * Math.min(1, avgPct / 0.35) + 0.4 * Math.min(1, (s.eliminaciones || 0) / n / 8) + 0.15 * share(WAR_ACH));
  const economia = clamp01(0.8 * Math.min(1, (s.edificios || 0) / n / 25) + 0.2 * share(ECO_ACH));
  const diplomacia = clamp01(0.8 * Math.min(1, (s.alianzas || 0) / n / 2.5) + 0.2 * share(DIP_ACH));
  const scores = { conquista, economia, diplomacia };
  const order = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const clave = !s.partidas || order[0][1] - order[1][1] < 0.06 ? 'equilibrado' : order[0][0];
  return { ...scores, clave, etiqueta: STYLE_LABELS[clave], pocas: (s.partidas || 0) < 3 };
}

// ---------------------------------------------------------- perfil público

const RESULT_CODE = { victoria: 'v', 'victoria en alianza': 'va', derrota: 'd', abandonada: 'a', interrumpida: 'i' };
const RESULT_FROM_CODE = { v: 'victoria', va: 'victoria en alianza', d: 'derrota', a: 'abandonada', i: 'interrumpida' };
const rankPublic = (r) => (r ? { puntos: Math.round(r.puntos || 0), colocacion: r.colocacion || 0, partidas: r.partidas || 0, victorias: r.victorias || 0, mejor: Math.round(r.mejor || 0) } : null);

/**
 * Ficha del perfil público: tu trayectoria, sin nada privado (ni correo, ni
 * monedas, ni ajustes, ni identificadores de la tabla de rangos). La etiqueta
 * del clan la pone el servidor. Las partidas, solo con sus datos públicos.
 */
export function publicSummary(profile) {
  const s = profile.stats || {};
  const level = levelInfo(profile.xp || 0).level;
  const style = playStyle(profile);
  const games = (profile.historial || []).slice(0, PUBLIC_GAMES).map((g) => {
    const out = {
      f: Math.round(g.fecha || 0),
      r: RESULT_CODE[g.resultado] || 'd',
      p: g.puesto || 0,
      de: g.de || 0,
      m: String(g.mapa || '').slice(0, 24),
      d: Math.round(g.duracion || 0),
      pct: Math.round(clamp01(g.pct) * 1000) / 1000,
      t: gameMode(g),
    };
    const pl = rankedDelta(profile, g);
    if (pl != null) out.pl = pl;
    return out;
  });
  return {
    v: 1,
    nombre: (profile.nombre || 'Mi nación').slice(0, 18),
    nivel: level,
    rangoMilitar: rangoDe(level).id,
    titulo: titleName(profile) || '',
    emblema: { ...profile.emblema },
    marco: profile.marco,
    estandarte: profile.estandarte,
    colorNombre: profile.colorNombre,
    color: profile.color,
    // El aspecto de tu territorio (la vista previa de la carta)
    patron: profile.patron,
    skinEdificios: profile.skinEdificios,
    skinBarcos: profile.skinBarcos,
    skinBombas: profile.skinBombas,
    stats: {
      partidas: s.partidas || 0,
      victorias: s.victorias || 0,
      eliminaciones: s.eliminaciones || 0,
      edificios: s.edificios || 0,
      alianzas: s.alianzas || 0,
      online: s.online || 0,
      clasificatorias: s.clasificatorias || 0,
      mejorPct: Math.round(clamp01(s.mejorPct) * 1000) / 1000,
      mejorTiempo: s.mejorTiempo ?? null,
      tiempoJugado: Math.round(s.tiempoJugado || 0),
    },
    gestas: ACHIEVEMENTS.filter((a) => hasAchievement(profile, a.id)).length,
    medallas: cleanMedals(profile.medallas).filter((id) => hasAchievement(profile, id)),
    rango: rankPublic(profile.rango),
    rangoOnline: rankPublic(profile.rangoOnline),
    estilo: { conquista: round3(style.conquista), economia: round3(style.economia), diplomacia: round3(style.diplomacia), clave: style.clave },
    partidas: games,
  };
}
const round3 = (v) => Math.round(v * 1000) / 1000;

/**
 * Ficha pública que llega del servidor (de otro jugador), limpia para
 * pintarla: tipos y rangos de cada campo; lo que falte, con su valor por
 * defecto. Las partidas vuelven a la forma del historial (fecha, resultado…).
 */
export function cleanPublic(d) {
  d = d && typeof d === 'object' ? d : {};
  const str = (v, max, dflt = '') => (typeof v === 'string' ? v.slice(0, max) : dflt);
  const id = (v, dflt) => (typeof v === 'string' && /^[a-z0-9_-]{1,24}$/.test(v) ? v : dflt);
  const hex = (v, dflt) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : dflt);
  const e = d.emblema && typeof d.emblema === 'object' ? d.emblema : {};
  const st = d.stats && typeof d.stats === 'object' ? d.stats : {};
  const rank = (r) => (r && typeof r === 'object' ? { puntos: num(r.puntos, 0, 5000), colocacion: num(r.colocacion, 0, 5), partidas: num(r.partidas), victorias: num(r.victorias), mejor: num(r.mejor, 0, 5000), historial: [], anteriores: [] } : null);
  const nivel = Math.round(num(d.nivel, 1, 999)) || 1;
  const estilo = d.estilo && typeof d.estilo === 'object' ? d.estilo : {};
  const clave = Object.hasOwn(STYLE_LABELS, estilo.clave) ? estilo.clave : 'equilibrado';
  return {
    nombre: str(d.nombre, 18, 'Jugador') || 'Jugador',
    nivel,
    titulo: str(d.titulo, 24),
    emblema: { shape: id(e.shape, 'escudo'), symbol: id(e.symbol, 'estrella'), bg: hex(e.bg, '#2f7dff'), fg: hex(e.fg, '#ffffff'), flag: typeof e.flag === 'string' && /^[a-z]{2,3}(-[a-z0-9]{2,5})?$/i.test(e.flag) ? e.flag.toLowerCase() : '' },
    marco: id(d.marco, 'ninguno'),
    estandarte: id(d.estandarte, 'noche'),
    colorNombre: id(d.colorNombre, 'oro'),
    color: hex(d.color, '#2f7dff'),
    patron: id(d.patron, 'liso'),
    skinEdificios: id(d.skinEdificios, 'estandar'),
    skinBarcos: id(d.skinBarcos, 'estandar'),
    skinBombas: id(d.skinBombas, 'estandar'),
    stats: {
      partidas: num(st.partidas), victorias: num(st.victorias), eliminaciones: num(st.eliminaciones), edificios: num(st.edificios), alianzas: num(st.alianzas),
      online: num(st.online), clasificatorias: num(st.clasificatorias), mejorPct: clamp01(st.mejorPct), mejorTiempo: st.mejorTiempo == null ? null : num(st.mejorTiempo), tiempoJugado: num(st.tiempoJugado),
    },
    gestas: num(d.gestas, 0, ACHIEVEMENTS.length),
    medallas: cleanMedals(Array.isArray(d.medallas) ? d.medallas : []).slice(0, MEDALS_MAX),
    rango: rank(d.rango),
    rangoOnline: rank(d.rangoOnline),
    estilo: { conquista: clamp01(estilo.conquista), economia: clamp01(estilo.economia), diplomacia: clamp01(estilo.diplomacia), clave, etiqueta: STYLE_LABELS[clave] },
    partidas: (Array.isArray(d.partidas) ? d.partidas : []).slice(0, PUBLIC_GAMES).filter((g) => g && typeof g === 'object').map((g) => ({
      fecha: num(g.f, 0, 1e13),
      resultado: RESULT_FROM_CODE[g.r] || 'derrota',
      puesto: Math.round(num(g.p, 0, 1e4)),
      de: Math.round(num(g.de, 0, 1e4)),
      mapa: id(g.m, ''),
      duracion: num(g.d, 0, 1e6),
      pct: clamp01(g.pct),
      modo: ['ia', 'online', 'clasif'].includes(g.t) ? g.t : 'ia',
      pl: Number.isFinite(g.pl) ? Math.round(num(g.pl, -500, 500)) : null,
    })),
  };
}

/** Categoría de una gesta (para el color de la medalla). */
export function medalCategory(id) {
  return achCategory(id);
}
