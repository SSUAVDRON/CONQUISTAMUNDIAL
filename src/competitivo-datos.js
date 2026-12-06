// Competitivo: lo que la página DICE de cada cola (no las reglas, que están en
// src/rangos.js). Textos y pequeños cálculos sin DOM, para poder probarlos:
// qué tabla enseña cada cola, cómo se rotulan los PL de una fila, qué se dice
// del premio de la temporada, cómo se describe la partida de cada cola y
// cuándo se avisa de que no hay nadie más buscando.
import { LEAGUES, PLACEMENT_GAMES, RANKED_AI, RANKED_ROOM, inPlacement, rankOf, seasonName, seasonReward } from './rangos.js';
import { MATCH_SEATS } from './emparejamiento.js';

/**
 * La cola en línea está en pruebas: su resultado lo calcula cada navegador
 * (aún no lo valida el servidor) y por eso no tiene tabla pública.
 */
export const ONLINE_BETA = {
  etiqueta: 'Beta',
  texto: 'La cola en línea está en pruebas: tu rango se guarda y cuenta para tu premio de temporada, pero los resultados aún no se validan en el servidor y su tabla todavía no se publica.',
};

/** Rótulo de una cola: «contra la IA» o «en línea» (con «· beta» si se pide). */
export function queueLabel(queue, { beta = false } = {}) {
  return queue === 'sala' ? `en línea${beta ? ' · beta' : ''}` : 'contra la IA';
}

/**
 * La tabla de la temporada de una cola. Cada cola enseña SOLO la suya: la de
 * la IA es la tabla global; la de en línea no se publica hasta que sus
 * resultados se validen (y entonces no se enseña la otra en su lugar).
 */
export function queueBoard(queue) {
  if (queue === 'sala') {
    return {
      cola: 'sala',
      titulo: 'Clasificación',
      subtitulo: 'Cola en línea',
      publicada: false,
      vacio: { icono: '⏳', titulo: 'Tabla en línea: pendiente de validación', texto: 'Se publicará cuando los resultados en línea se validen en el servidor. Mientras, tu rango en línea se guarda y cuenta para tu premio de temporada.' },
    };
  }
  return { cola: 'ia', titulo: 'Clasificación', subtitulo: 'Cola contra la IA', publicada: true, vacio: null };
}

/**
 * Las filas que enseña la ficha de la tabla: las `top` primeras de la
 * temporada y, si vas más abajo, la tuya. Devuelve pares [fila, índice].
 * Una cola sin tabla publicada no enseña filas (ni las de la otra cola).
 */
export function boardRows(ladder, queue, temporada, top = 5) {
  if (!queueBoard(queue).publicada || !ladder || !ladder.available) return [];
  const all = (ladder.rows || []).filter((x) => x.temporada === temporada);
  const rows = all.slice(0, top).map((row, i) => [row, i]);
  const mine = all.findIndex((x) => x.id === ladder.myId);
  if (mine >= top) rows.push([all[mine], mine]);
  return rows;
}

/**
 * El rango de una fila, rotulado igual en todas las tablas: la liga con su
 * división y los PL DENTRO de esa división (no los puntos totales, que con el
 * mismo rótulo «PL» parecían otra cifra).
 */
export function rankCell(points) {
  const k = rankOf(points);
  return { liga: k.label, pl: k.pl, texto: `${k.label} · ${k.pl} PL` };
}

/**
 * Qué se dice del premio de la temporada con el rango `r`. En colocación no
 * se promete ninguna cifra: aún no hay liga, y sin acabarla no hay premio
 * (`ensureSeason`). Con liga, lo que da la mejor alcanzada y lo que daría la
 * siguiente.
 */
export function rewardStatus(r) {
  if (inPlacement(r)) {
    const left = Math.max(1, PLACEMENT_GAMES - r.colocacion);
    return {
      estado: 'colocacion',
      best: -1,
      coins: 0,
      titulo: 'Completa tu colocación',
      texto: `Te ${left === 1 ? 'falta 1 partida' : `faltan ${left} partidas`} de colocación para optar a la recompensa: depende de la liga que alcances.`,
      nota: `Completa tu colocación (${r.colocacion} de ${PLACEMENT_GAMES}) para optar a la recompensa de la temporada: depende de la mejor liga que alcances. Sin acabar la colocación no hay recompensa.`,
    };
  }
  const top = Math.max(r.mejor || 0, r.puntos || 0);
  const k = rankOf(top);
  const next = LEAGUES[k.index + 1] || null;
  const coins = seasonReward(top).coins;
  return {
    estado: 'liga',
    best: k.index,
    coins,
    titulo: `Por llegar a ${k.league.name}`,
    texto: `Por llegar a ${k.league.name}${next ? ` · en ${next.name}, 🪙 ${seasonReward(next.base).coins.toLocaleString('es-ES')}` : ''}`,
    nota: `Al acabar la temporada recibirás 🪙 ${coins.toLocaleString('es-ES')} por haber llegado a ${k.league.name}. Cuanto más alto llegues, más.`,
  };
}

/**
 * Cómo es la partida de cada cola, sin ambigüedad sobre quién es persona y
 * quién IA: `corta` va a la vista junto a «Buscar partida»; `larga`, en la
 * ficha del «?». `mapa` y `dificultad` llegan ya rotulados.
 */
export function queueGame(queue, { mapa = '', dificultad = '' } = {}) {
  if (queue === 'sala') {
    return {
      corta: `🗺 ${mapa} · hasta ${MATCH_SEATS} jugadores · ${RANKED_ROOM.bots} naciones de la IA`,
      larga: `${mapa}, hasta ${MATCH_SEATS} jugadores y ${RANKED_ROOM.bots} naciones de la IA, perfil Clásico. Tus puntos dependen de quién queda por delante de quién entre los jugadores. Al encontrar sala, se espera 30 s a que entre más gente.`,
    };
  }
  return {
    corta: `🗺 ${mapa} · ${RANKED_AI.bots} naciones de la IA · dificultad ${dificultad}`,
    larga: `${mapa}, tú contra ${RANKED_AI.bots} naciones de la IA (dificultad ${dificultad}), perfil Clásico. Cuenta tu puesto final; si te rindes, el puesto en que te retiras.`,
  };
}

/** Tiempo buscando en solitario tras el que se avisa de que no hay nadie más. */
export const LONELY_AFTER_MS = 45000;

/**
 * Estado de la cola en línea mientras buscas: cuánta gente hay y, si llevas
 * un rato sin nadie más, el aviso con la alternativa (que se OFRECE: nunca
 * se cambia de cola sin que lo pidas). info = { waited, inQueue } o null.
 */
export function searchStatus(info) {
  if (!info) return { gente: '', sola: false };
  const others = Math.max(0, (info.inQueue || 1) - 1);
  const gente = others === 0 ? 'solo tú en cola' : `${others + 1} en cola`;
  return { gente, sola: others === 0 && (info.waited || 0) >= LONELY_AFTER_MS };
}

/** Lo que se dice a una escuadra cuya búsqueda acaba sin rivales (no empieza como clasificatoria). */
export const NO_RIVALS_TEXT = 'No se han encontrado rivales: una escuadra sola no juega clasificatoria. Volved a buscar o jugad una sala normal en Multijugador.';

/** El aviso de cola vacía. */
export const LONELY_NOTICE = {
  titulo: 'No hay nadie más buscando ahora',
  texto: 'Puedes seguir esperando o jugar una clasificatoria contra la IA: es otra cola, con su propio rango.',
  seguir: 'Seguir buscando',
  ia: 'Ir a la cola contra la IA',
};

// ------------------------------------------------- resultado y partida (C3)

/** Cómo se llama cada línea del desglose de PL (`breakdownLines`, src/rangos.js). */
export const PL_LINES = {
  humanos: 'Frente a los jugadores',
  naciones: 'Puesto entre naciones',
  puesto: 'Puesto frente a lo esperado',
  nivel: 'Nivel oculto',
  victoria: 'Victoria',
  limite: 'Límite por partida',
  escudo: 'Escudo de división',
};

const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

/**
 * Las filas del desglose para la pantalla final: [{ id, label, pl, texto }].
 * Acepta las líneas tal como salen del resultado ([{ id, pl }]) o como se
 * guardan en el historial ([[id, pl]]). Las partes que no movieron nada se
 * callan, salvo las que dicen de qué va la partida (personas, naciones o
 * puesto), que salen siempre.
 */
export function breakdownRows(desglose) {
  const always = new Set(['humanos', 'naciones', 'puesto']);
  return (Array.isArray(desglose) ? desglose : [])
    .map((l) => (Array.isArray(l) ? { id: l[0], pl: l[1] } : l))
    .filter((l) => l && PL_LINES[l.id] && Number.isFinite(l.pl) && (l.pl !== 0 || always.has(l.id)))
    .map((l) => ({ id: l.id, label: PL_LINES[l.id], pl: l.pl, texto: signed(l.pl) }));
}

/**
 * Tus puestos en una clasificatoria, dichos sin ambigüedad: entre las
 * personas (en línea) y entre todas las naciones. `h`: la partida tal como
 * queda en el historial ({ puesto, de, entre: [puesto, de] }).
 */
export function resultPlaces(h) {
  const out = [];
  if (h && Array.isArray(h.entre) && h.entre[0] > 0 && h.entre[1] > 1) out.push({ id: 'jugadores', texto: `${h.entre[0]}.º de ${h.entre[1]} jugadores` });
  if (h && h.puesto > 0 && h.de > 0) out.push({ id: 'naciones', texto: `${h.puesto}.º de ${h.de} naciones` });
  return out;
}

/**
 * Qué partida es esta, para el menú de pausa: la modalidad y quién juega
 * (personas y naciones de la IA). `modo`: 'clasif-ia' | 'clasif-linea' |
 * 'publica' | 'linea' | 'normal'.
 */
export function matchLabel({ modo = 'normal', humanos = 1, ia = 0, dificultad = '' } = {}) {
  const titulo = { 'clasif-ia': 'Clasificatoria contra la IA', 'clasif-linea': 'Clasificatoria en línea · beta', publica: 'Partida pública', linea: 'Partida en línea', normal: 'Partida contra la IA' }[modo] || 'Partida';
  const gente = humanos > 1 ? `${humanos} jugadores` : 'Tú';
  const maquinas = ia === 1 ? '1 nación de la IA' : `${ia} naciones de la IA`;
  const detalle = `${gente}${ia > 0 ? `${humanos > 1 ? ' y ' : ' contra '}${maquinas}` : ''}${dificultad && ia > 0 ? ` (${dificultad})` : ''}`;
  return { titulo, detalle };
}

// ---------------------------------------------- historial y tabla (C4)

/**
 * Todas tus clasificatorias de una cola, de la más reciente a la más antigua:
 * las de esta temporada y las archivadas de las anteriores (cada una con su
 * `temporada`).
 */
export function rankedGames(rank) {
  if (!rank) return [];
  return [...(rank.historial || []).map((h) => ({ ...h, temporada: h.temporada || rank.temporada })), ...(rank.archivo || [])];
}

/** Los filtros de resultado del historial. */
export const HISTORY_RESULTS = [
  { id: 'todas', label: 'Todas' },
  { id: 'victorias', label: 'Victorias' },
  { id: 'suben', label: 'Suben PL' },
  { id: 'bajan', label: 'Bajan PL' },
  { id: 'anuladas', label: 'Anuladas' },
];

/** ¿Pasa esta partida el filtro de resultado? */
export function historyMatches(h, resultado = 'todas') {
  if (resultado === 'victorias') return !h.anulada && !h.abandono && h.puesto === 1;
  if (resultado === 'suben') return !h.anulada && h.delta > 0;
  if (resultado === 'bajan') return !h.anulada && h.delta < 0;
  if (resultado === 'anuladas') return !!h.anulada;
  return true;
}

/**
 * Las temporadas que se pueden elegir en el historial de una cola: la de
 * ahora (aunque no tenga partidas), las anteriores con partidas guardadas y,
 * si hay más de una, «Todas». Cada una con cuántas partidas tiene.
 */
export function historySeasons(rank) {
  if (!rank) return [];
  const games = rankedGames(rank);
  const ids = [...new Set([rank.temporada, ...games.map((h) => h.temporada)])].sort().reverse();
  const out = ids.map((id) => ({ id, actual: id === rank.temporada, label: id === rank.temporada ? 'Esta temporada' : seasonName(id), n: games.filter((h) => h.temporada === id).length }));
  if (out.length > 1) out.push({ id: 'todas', actual: false, label: 'Todas las temporadas', n: games.length });
  return out;
}

/** El historial de una cola, filtrado por temporada ('todas' o su id) y por resultado. */
export function filterHistory(rank, { temporada = rank ? rank.temporada : '', resultado = 'todas' } = {}) {
  return rankedGames(rank).filter((h) => (temporada === 'todas' || h.temporada === temporada) && historyMatches(h, resultado));
}

/** «12 min», «45 s», «1 h 5 min». */
function durationText(s) {
  if (!(s > 0)) return '';
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/**
 * Lo que se dice de una partida del historial: su color y título (victoria,
 * puesto, retirada o anulada), los PL o su estado (colocación / no cuenta),
 * los puestos entre jugadores y entre naciones, duración y territorio si se
 * guardaron, la cola, el desglose de los PL, el motivo de una anulada, y el
 * identificador y la regla de la partida.
 */
export function historyRow(h) {
  const won = !h.anulada && !h.abandono && h.puesto === 1;
  const estado = h.anulada ? 'anulada' : h.colocacion > 0 || (!h.delta && !h.desglose) ? 'colocacion' : 'valida';
  const where = h.puesto > 0 && h.de > 0 ? `${h.puesto}.º de ${h.de}` : '—';
  const titulo = h.anulada ? 'Anulada' : h.abandono ? `🏳️ ${where}` : won ? 'Victoria' : where;
  const delta = estado === 'anulada' ? 'No cuenta' : estado === 'colocacion' ? (h.colocacion > 0 ? `Colocación ${h.colocacion}/${PLACEMENT_GAMES}` : 'Colocación') : `${signed(h.delta || 0)} PL`;
  const clase = h.anulada ? 'neutra' : won ? 'victoria' : h.delta > 0 ? 'buena' : h.delta < 0 ? 'derrota' : 'neutra';
  const datos = [];
  if (h.dur > 0) datos.push(durationText(h.dur));
  if (h.terr > 0) datos.push(`${String(h.terr).replace('.', ',')} % del mapa`);
  const cola = `${h.tipo === 'sala' ? `En línea · ${h.rivales || 1} rival${(h.rivales || 1) === 1 ? '' : 'es'}` : 'Contra la IA'}${h.previa ? ' · rango mixto' : ''}`;
  return {
    estado,
    clase,
    titulo,
    delta,
    puestos: h.anulada ? [] : resultPlaces(h).map((p) => p.texto),
    retirada: !h.anulada && !!h.abandono,
    datos,
    cola,
    lineas: estado === 'valida' ? breakdownRows(h.desglose) : [],
    motivo: h.anulada && h.motivo ? String(h.motivo) : '',
    id: h.partida ? String(h.partida) : '',
    regla: h.version === 'clasico' || !h.version ? 'Perfil Clásico' : `Perfil ${h.version}`,
  };
}

/** Filas que devuelve la tabla global como mucho (api/rangos.php y la del enlace). */
export const LADDER_ROWS = 100;

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * La tabla completa de una cola en una temporada, con búsqueda por nombre:
 * { estado, filas: [{ row, puesto }], total, mio }. Buscar no cambia el puesto
 * de nadie (es el de la tabla entera). `estado`: 'no-publicada' (la cola en
 * línea, hasta que se valide en el servidor), 'no-disponible' (sin conexión
 * con la tabla), 'vacia' (nadie con rango aún) u 'ok'.
 */
export function ladderView(ladder, { cola = 'ia', temporada = '', busca = '' } = {}) {
  const board = queueBoard(cola);
  const base = { cola, filas: [], total: 0, mio: null, busca: fold(busca), vacio: board.vacio };
  if (!board.publicada) return { ...base, estado: 'no-publicada' };
  if (!ladder || !ladder.available) return { ...base, estado: 'no-disponible' };
  const all = (ladder.rows || []).filter((x) => x.temporada === temporada);
  if (!all.length) return { ...base, estado: 'vacia' };
  const mine = ladder.myId ? all.findIndex((x) => x.id === ladder.myId) : -1;
  const filas = all.map((row, i) => ({ row, puesto: i + 1 })).filter((f) => !base.busca || fold(f.row.nombre).includes(base.busca));
  return { ...base, estado: 'ok', filas, total: all.length, mio: mine >= 0 ? { puesto: mine + 1, de: all.length } : null };
}

/** Tu posición en la tabla de una cola, dicha en una línea (o por qué no sales). */
export function ownPosition(view, rank) {
  if (!view || view.estado === 'no-publicada' || !rank) return '';
  if (inPlacement(rank)) return 'Acaba la colocación para entrar en la tabla.';
  if (view.mio) return `Tu puesto: ${view.mio.puesto}.º de ${view.mio.de}`;
  if (view.estado !== 'ok') return '';
  return view.total >= LADDER_ROWS ? `Fuera de los ${LADDER_ROWS} primeros` : 'Aún no apareces en la tabla: se actualiza al acabar una clasificatoria con conexión.';
}
