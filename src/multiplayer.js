// Multijugador: salas (vestíbulo de espera) y sincronización "lockstep".
//
// Cómo funciona: todos ejecutan la misma simulación determinista con la misma
// semilla. Solo viajan las acciones. El anfitrión marca el ritmo: en cada tick
// recoge las acciones recibidas, las aplica y las reparte a los demás como un
// "turno". Los invitados avanzan solo cuando tienen el turno siguiente. Los
// mensajes pueden perderse: los invitados piden reenvíos y repiten sus
// acciones hasta verlas confirmadas en un turno.
import { BUILDINGS, BUILDING_KINDS, CONFIG, MAP_IDS, TICK_MS, cleanFlag, cleanRules } from './config.js';
import { BATCH_MAX, batchable } from './lote.js';
import { MECH, PROFILES, rulesetId } from './mecanicas.js';
import { STALE_MS, selfPeer } from './net.js';
import { BreakHold } from './parte.js';
import { cleanSkins } from './skins.js';
import { importPeerKey, isKeyId, verifySig } from './firma.js';
import { SENAL_DE_NIVEL, nivelValido } from './senal.js';

/**
 * Versión del protocolo de la sala y de la sincronización. 2: cada mensaje de
 * la partida lleva su ronda (revancha en la misma sala) y el anfitrión avisa
 * al salir (DEV05). 3: salas de hasta 32 (DEV06): el anfitrión concede las
 * plazas, el inicio viaja en fragmentos con acuse de recibo y las órdenes de
 * cada turno se reparten entre los emisores. 4: la reserva del ayuntamiento
 * con cantidad y número de orden, mudar el ayuntamiento y activar lugares
 * viajan por la red, y la huella incluye oro, reserva y edificios.
 */
export const PROTOCOL = 7; // 6: mensajes firmados, relevo con mandato y acuse, y turnos sin órdenes agrupados al reenviar. 7: rendición con sello de quien se rinde, y nadie releva a un anfitrión que sigue mandando

/**
 * Huella de los parámetros del motor (MECH, perfiles, CONFIG y edificios) y
 * del protocolo: si dos clientes tienen versiones distintas, no coincide.
 */
const FINGERPRINT = (() => {
  // Con la lista de mapas: una versión sin los mapas nuevos no puede jugar con esta
  const s = JSON.stringify([PROTOCOL, MECH, PROFILES, CONFIG, BUILDINGS, MAP_IDS]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
})();

/** Huella de los parámetros del motor de esta versión del juego. */
export const RULES_FINGERPRINT = FINGERPRINT;

/** Identificador completo con el que se simula una sala: versión, perfil y huella. */
export function roomRuleset(rules) {
  return `${rulesetId(cleanRules(rules))}#${FINGERPRINT}`;
}

/**
 * Valida el mensaje de inicio del anfitrión ANTES de simular: datos bien
 * formados y la misma versión de reglas que este cliente. Si no coincide, la
 * partida no empieza (los dos simularían con parámetros distintos).
 */
export function checkStartPayload(d) {
  if (!d || d.v !== 1 || !Number.isFinite(d.seed) || !Array.isArray(d.players) || !d.settings) return { ok: false, reason: 'datos' };
  // Lista completa y sin repetidos (DEV06): ni más plazas de las que hay ni dos veces el mismo
  if (d.players.length < 1 || d.players.length > MAX_HUMANS) return { ok: false, reason: 'datos' };
  if (new Set(d.players.map((p) => texto(p && p.peer))).size !== d.players.length) return { ok: false, reason: 'datos' };
  if (Number.isInteger(d.count) && d.count !== d.players.length) return { ok: false, reason: 'datos' };
  const rules = cleanRules(d.settings.rules);
  const mine = roomRuleset(rules);
  if (d.ruleset !== mine) return { ok: false, reason: 'version', theirs: texto(d.ruleset) || 'desconocida', mine };
  // Un mapa que esta versión no tiene: no se juega en otro (cada uno simularía uno distinto)
  if (d.settings.mapSize != null && !MAP_IDS.includes(d.settings.mapSize)) return { ok: false, reason: 'version', theirs: `mapa ${texto(d.settings.mapSize, '?').slice(0, 24)}`, mine };
  return {
    ok: true,
    payload: {
      seed: d.seed >>> 0,
      ronda: Number.isInteger(d.ronda) && d.ronda > 0 ? d.ronda : 1,
      ruleset: mine,
      settings: {
        mapSize: MAP_IDS.includes(d.settings.mapSize) ? d.settings.mapSize : 'mundo',
        bots: Math.max(0, Math.min(MAX_ONLINE_BOTS, Math.floor(d.settings.bots) || 0)),
        difficulty: ['facil', 'normal', 'dificil', 'imposible'].includes(d.settings.difficulty) ? d.settings.difficulty : 'normal',
        rules,
        clasificatoria: !!d.settings.clasificatoria,
      },
      players: d.players.map((p) => ({ peer: texto(p.peer), ...cleanPlayer(p) })),
    },
  };
}
/** Plazas humanas de una sala (DEV06): de 2 a 32, con accesos directos. */
export const MAX_HUMANS = 32;
/**
 * Mayor aforo validado con la prueba de carga (herramientas/carga-salas.js,
 * docs/carga-salas.md): es el que se ofrece al crear o editar una sala. Si
 * una prueba sobre el servidor publicado no lo supera, se baja aquí.
 */
export const VALIDATED_SEATS = 32;
export const SEAT_SHORTCUTS = [4, 8, 16, 24, 32].filter((n) => n <= VALIDATED_SEATS);
/** Plazas al crear una sala por primera vez. */
export const DEFAULT_SEATS = 8;
/** Naciones de la IA en una sala (las colonias van aparte). */
export const MAX_ONLINE_BOTS = 60;

const TURN_TICKS = 2; // ticks por mensaje del anfitrión (≈5 mensajes/s)
const MAX_MSG_BYTES = 3500; // por debajo del límite de 4 KiB (bytes UTF-8 con la envoltura del transporte)
/** Órdenes de un turno (DEV06): entre todos, por emisor y en bytes (caben en un mensaje con su envoltura). */
const MAX_TICK_INTENTS = 32;
const MAX_SENDER_TICK = 4;
const MAX_SENDER_QUEUE = 64;
const MAX_TICK_BYTES = 2800;
const HASH_EVERY = 100; // ticks entre comprobaciones de sincronía completas (con el mapa)
const HASH_LIGHT_EVERY = 25; // y entre las ligeras (jugadores, azar y unidades: baratas)
const RESEND_AFTER_MS = 700;
const GAP_RESEND_MS = 300; // falta un turno pero ya llegan los siguientes: se pide enseguida
const RESEND_MAX_TURNS = 200; // por petición (los turnos vacíos ocupan ~10 bytes)
const INTENT_RETRY_MS = 1500;
// Reproducción suave del invitado: los turnos llegan de dos en dos (y con los
// vaivenes de la red); se juegan de uno en uno cada 100 ms con un pequeño
// colchón, y si se acumulan muchos (pestaña en segundo plano, corte) se
// recuperan de golpe.
const CATCHUP_TURNS = 10;
const SMOOTH_BUFFER = 2;
// El colchón crece con la red de cada uno: tras un parón, hasta lo que habría
// hecho falta para no notarlo (con tope: es retraso), y baja si no hay más
const BUFFER_MAX = 6;
const BUFFER_CALM_MS = 15000;
/**
 * Cada mensaje de turnos repite los últimos ya enviados: si uno se pierde o
 * llega tarde, el siguiente lo trae y no hay que pedirlo (ida y vuelta al
 * anfitrión). Sin órdenes son unos pocos bytes; con ellas, con tope.
 */
const REPEAT_TICKS = 8;
const REPEAT_BYTES = 1000;
export const OFFLINE_NOTE = 'Sin conexión: reconectando…';
export const ALONE_NOTE = 'Sin señal de los demás jugadores: esperando…';
const LOAD_WAIT_MS = 20000; // el anfitrión espera como mucho esto a que carguen todos
/**
 * Relevo del anfitrión: si se va, el siguiente jugador de la sala (en el orden
 * del inicio) pide a los demás los turnos que le falten y sigue la partida
 * como anfitrión cuando todos han respondido con el turno por el que van y él
 * los ha alcanzado (antes esperaba 1,5 s a ciegas: si una respuesta llegaba
 * tarde, seguía desde un turno anterior y la partida se partía). Si alguien no
 * responde, como mucho espera TAKEOVER_MAX_MS; mientras, repite la petición.
 */
const TAKEOVER_MAX_MS = 4000;
const TAKEOVER_ASK_MS = 500;
/**
 * Quien va muy por detrás (vuelve de un corte largo, o ha vuelto a entrar tras
 * recargar y aún repite la partida) no toma el relevo si hay otro que pueda:
 * lo cede («adios» con motivo «cedo» o «reentrada») y sigue de invitado. Antes
 * lo tomaba desde su turno atrasado y dejaba fuera a todos los demás.
 */
const BEHIND_MAX = 150;
/** Si quien debía tomar el relevo no da señales de hacerlo en este tiempo, se pasa al siguiente. */
const SUCCESSOR_WAIT_MS = 9000;
/** Avisos de reentrada (cada 2 s) mientras no se oye a ningún anfitrión. */
const REENTRY_TELLS = 10;
/**
 * Repitiendo la partida entera tras volver a entrar, casi todo el tiempo de
 * cada fotograma es para la simulación (se ve a saltos, con el tanto por
 * ciento): lo que importa es alcanzar a los demás cuanto antes.
 */
const RECOVER_SLICE_MS = 110;
const RECOVER_STEPS = 240;
/**
 * Tras un relevo por pérdida de conexión, el nuevo anfitrión deja estos turnos
 * sin órdenes (las guarda y las aplica después): así, si el anterior vuelve,
 * lo que jugó a solas antes de darse cuenta del corte coincide con lo que
 * jugaron los demás y puede seguir como invitado.
 */
const GRACE_TICKS = 45;
/** Anfitrión sin oír a nadie (quedando otros en la partida): pasado esto guarda las órdenes; pasado lo otro, se para. */
const HOLD_QUIET_MS = 2500;
const PAUSE_QUIET_MS = 4000;
/**
 * Quién manda (contra trampas): mientras el anfitrión siga dando turnos nadie
 * le quita el sitio, diga lo que diga. Otro solo vale si el actual lleva
 * callado HOST_SILENT_MS (el relevo de verdad llega a los 15 s de no oírle),
 * si dos se han proclamado a la vez (los primeros CONTEST_MS), si quien manda
 * ha estado cortado hace poco (CUT_MEMORY_MS) o si la mayoría de los demás ya
 * sigue al otro. Quien vuelve a entrar tras recargar no sabe quién manda:
 * escucha REENTRY_SILENT_MS por si el de siempre sigue ahí. Cuando no hay
 * turnos que dar (esperando a que carguen, en el parón del parte), el
 * anfitrión repite cada PULSE_MS que sigue ahí.
 */
const HOST_SILENT_MS = 10000;
/**
 * Anfitrión desaparecido sin avisar: si no se oye nada suyo (ni latidos) en
 * HOST_LOST_MS y mi conexión ha ido bien todo ese rato (oigo a otros, o el eco
 * de lo que mando), se da por ido sin esperar a que caduque su plaza (15 s).
 * Es algo más que lo que tarda él en pararse al quedarse solo (PAUSE_QUIET_MS).
 */
const HOST_LOST_MS = 5000;
const LINK_OK_MS = 2500;
/**
 * El móvil del anfitrión pasa a segundo plano: el navegador lo congela en
 * segundos, así que cede el mando al momento (ver segundoPlano). Lo repite
 * cada CEDE_ASK_MS hasta que alguien lo toma, y si en CEDE_MAX_MS despierto y
 * con conexión no lo toma nadie, sigue él.
 */
const CEDE_ASK_MS = 500;
const CEDE_MAX_MS = 6000;
/** Cómo está cada uno para llevar la partida (cuanto menos, mejor; lo dice él mismo en sus huellas). */
const APTO_MOVIL = 1;
const APTO_RED_MALA = 2;
const APTO_OCULTO = 3;
const BUFFER_BAD = 4;
const AVISO_DESFASE = 'Aviso: un jugador se ha desincronizado';
const REENTRY_SILENT_MS = 3000;
const CONTEST_MS = 10000;
const CUT_MEMORY_MS = 20000;
const PULSE_MS = 2000;
/** Mandatos que se pueden saltar de una vez (quien vuelve a entrar se ha perdido varios relevos). */
const TERM_JUMP = 64;
/** Órdenes que se recuerdan de la partida (para quien se quedó atrás o vuelve a entrar); pasado el tope, se olvidan las más viejas. */
const HISTORY_MAX = 40000;
/** Turnos sin órdenes que caben en un tramo `[turno, cuántos]`, y hasta dónde por delante se guardan. */
const MAX_RUN = 5000;
const MAX_AHEAD = 40000;
const NO_INTENTS = Object.freeze([]);
// Parte de guerra: pasado el parón, lo que se espera al anfitrión antes de
// darlo por callado (pedir reenvíos, avisar de que se le espera)
const BREAK_MARGIN_MS = 3000;

/**
 * Reloj de 100 ms para el anfitrión. En una pestaña en segundo plano el
 * navegador frena los temporizadores (hasta uno por minuto); los de un
 * Worker siguen a su ritmo, así la partida no se ralentiza para los demás.
 * Si no se puede crear el Worker, un setInterval normal.
 */
function startTicker(fn) {
  try {
    const src = 'setInterval(function () { postMessage(0); }, 100);';
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = fn;
    return () => {
      w.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = setInterval(fn, 100);
    return () => clearInterval(id);
  }
}
const START_REPEAT_MS = 1500;
const START_REPEAT_FOR_MS = 12000;
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

export function newRoomCode() {
  let code = '';
  for (let i = 0; i < 5; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}

export function normalizeCode(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
}

/** Mínimo de jugadores humanos para empezar una partida en sala. */
export const MIN_HUMANS = 2;
/** Cuenta atrás antes de arrancar (fija participantes, semilla y configuración). */
export const COUNTDOWN_MS = 3000;
/** Visibilidad: «Solo con enlace» (no sale en el vestíbulo) o «Pública». */
export const VISIBILITIES = ['enlace', 'publica'];

/**
 * Texto de algo que manda otro navegador: solo si de verdad es texto (o un
 * número). `String(x)` lanza con `{"toString": null}`, y con una sala así en el
 * vestíbulo a los demás se les rompía la lista entera.
 */
const texto = (v, d = '') => (typeof v === 'string' ? v : Number.isFinite(v) ? String(v) : d);
/** Un entero entre `min` y `max` de lo que mande otro navegador (`d` si no es un número). */
const entero = (v, min, max, d = min) => (Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : d);

/** Nombre, visibilidad y plazas de una sala (no cambian la partida). */
export function cleanRoomInfo(raw, fallbackName = 'Sala') {
  const r = raw && typeof raw === 'object' ? raw : {};
  const name = texto(r.nombre).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 28);
  return {
    nombre: name || String(fallbackName).slice(0, 28),
    visibilidad: VISIBILITIES.includes(r.visibilidad) ? r.visibilidad : 'enlace',
    plazas: entero(r.plazas, MIN_HUMANS, MAX_HUMANS, 4),
    // Clasificatoria: cuándo empieza sola (ms de reloj; 0 = sin espera en marcha)
    espera: entero(r.espera, 0, Number.MAX_SAFE_INTEGER),
    // Clasificatoria con amigos: el anfitrión la abre para su grupo y luego busca rivales
    grupo: r.grupo === true,
    // Escuadra: quiénes iban juntos al buscar rivales (los demás que entren son rivales)
    escuadra: Array.isArray(r.escuadra) ? r.escuadra.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 64).slice(0, MAX_HUMANS) : [],
    // Escuadra: la última búsqueda acabó sin rivales (se dice a todos; una escuadra sola no juega clasificatoria)
    sinRivales: r.sinRivales === true,
    // Partida pública de la portada (src/publicas.js): su id («mundial-123»)
    publica: typeof r.publica === 'string' && /^[a-z]{3,16}-\d{1,10}$/.test(r.publica) ? r.publica : '',
  };
}

/**
 * Nombre en la sala: el del perfil o, si no tiene uno propio (vacío o el de
 * por defecto, «Mi nación»), «Recluta NNNN» con una etiqueta fija de la página:
 * así dos perfiles sin nombre no se confunden desde que entran.
 */
export function roomName(profileName, tag) {
  const n = String(profileName || '').trim();
  return n && n !== 'Mi nación' ? n.slice(0, 18) : `Recluta ${String(tag || '').slice(0, 4) || '0000'}`;
}

/** Lo que sí cambia la partida: si cambia, los invitados tienen que confirmar de nuevo. */
export function gameplayKey(settings) {
  const s = settings || {};
  return JSON.stringify([s.mapSize, s.bots, s.difficulty, cleanRules(s.rules), !!s.clasificatoria]);
}

/** El anuncio de una sala en el vestíbulo, campo a campo (lo escribe otro navegador: no es de fiar). */
function cleanAd(s, peer) {
  const { nombre, plazas, publica } = cleanRoomInfo(s);
  return {
    peer,
    code: s.code,
    nombre,
    visibilidad: 'publica',
    abierta: true,
    jugadores: entero(s.jugadores, 1, MAX_HUMANS),
    plazas,
    bots: entero(s.bots, 0, MAX_ONLINE_BOTS),
    mapa: texto(s.mapa),
    perfil: texto(s.perfil),
    victoria: texto(s.victoria),
    clasificatoria: s.clasificatoria === true,
    publica,
    otraVersion: s.version !== FINGERPRINT,
  };
}

/** Salas públicas que anuncian en el vestíbulo quienes las han creado. Las «Solo con enlace» no aparecen. */
export function openRooms(transport) {
  if (!transport) return [];
  return transport.lobby
    .peers()
    .filter((p) => !p.sameTab && p.presence && p.presence.sala && p.presence.sala.abierta && p.presence.sala.visibilidad === 'publica')
    .filter((p) => typeof p.presence.sala.code === 'string' && /^[a-z0-9]{5}$/.test(p.presence.sala.code))
    .map((p) => cleanAd(p.presence.sala, p.peer))
    .sort((x, y) => y.jugadores - x.jugadores || (x.code < y.code ? -1 : 1));
}

/** ¿Dice este par que es el anfitrión de la sala? */
const claimsHost = (p) => !!(p && p.presence && p.presence.anfitrion && p.presence.jugador);

/**
 * El anfitrión de la sala. Si solo uno dice serlo, ese. Si hay varios (dos la
 * abren a la vez, o alguien que miente): el que ya seguía (`prefer`); si no, el
 * que más siguen los demás (presencia `sigo`); a igualdad, el que llegó antes,
 * y a igual hora el de par menor. La hora la dice cada uno, así que sola no
 * basta: antes, entrar con «llegué el primero» quitaba la sala a quien la abrió.
 */
export function pickHost(peers, { prefer = null } = {}) {
  const list = peers.filter(claimsHost);
  if (list.length < 2) return list[0] || null;
  const known = prefer != null && list.find((p) => p.peer === prefer);
  if (known) return known;
  const fans = (p) => peers.reduce((n, o) => n + (o.peer !== p.peer && !claimsHost(o) && o.presence && o.presence.sigo === p.peer ? 1 : 0), 0);
  const at = (p) => Number(p.presence.desde) || Infinity;
  return list.map((p) => ({ p, fans: fans(p), at: at(p) })).sort((a, b) => b.fans - a.fans || (a.at === b.at ? 0 : a.at - b.at) || (a.p.peer < b.p.peer ? -1 : 1))[0].p;
}

/**
 * Estado de la sala a partir de la presencia de cada par (función pura, la
 * usan la interfaz, el inicio y los tests): jugadores sentados por orden de
 * llegada (el anfitrión primero), quién está listo PARA LA REVISIÓN ACTUAL de
 * la configuración, quién se reconecta o tiene otra versión del juego, y qué
 * impide empezar.
 */
export function roomStatus(peers, { myPeer = null, prefer = null } = {}) {
  const host = pickHost(peers, { prefer });
  const rev = host ? host.presence.rev : null;
  const info = cleanRoomInfo(host && host.presence.info);
  const hostVersion = host ? host.presence.version : null;
  const all = peers.filter((p) => p.presence && p.presence.jugador).sort((a, b) => (b === host) - (a === host) || byArrival(a, b));
  const mk = (p) => {
    const isHost = p === host;
    return {
      peer: p.peer,
      isMe: p.peer === myPeer || !!p.sameTab,
      host: isHost,
      ...cleanPlayer(p.presence.jugador),
      ready: isHost || (rev != null && p.presence.listo === rev),
      stale: !!p.stale,
      red: nivelValido(p.presence.red),
      versionOk: !host || p.presence.version === hostVersion,
    };
  };
  // Nombres repetidos: «Vega» y «Vega (2)», por orden de llegada (los mismos en la lista, los motivos y la partida)
  const seen = new Map();
  const listed = all.map(mk).map((p) => {
    const n = (seen.get(p.name) || 0) + 1;
    seen.set(p.name, n);
    if (n === 1) return p;
    const suffix = ` (${n})`;
    return { ...p, name: `${p.name.slice(0, 18 - suffix.length)}${suffix}` }; // cabe en los 18 de la partida
  });
  // Plazas: primero las que ha concedido el anfitrión (en su orden); las libres,
  // por orden de llegada, hasta que el anfitrión las confirme (DEV06)
  const granted = host && Array.isArray(host.presence.admitidos) ? host.presence.admitidos.map(String) : null;
  let players;
  if (granted) {
    const byPeer = new Map(listed.map((p) => [p.peer, p]));
    const seated = granted.map((id) => byPeer.get(id)).filter(Boolean).slice(0, info.plazas);
    const ids = new Set(seated.map((p) => p.peer));
    for (const p of listed) if (seated.length < info.plazas && !ids.has(p.peer)) seated.push(p), ids.add(p.peer);
    players = seated;
  } else players = listed.slice(0, info.plazas);
  const seatedIds = new Set(players.map((p) => p.peer));
  const waiting = listed.filter((p) => !seatedIds.has(p.peer));
  const blockers = [];
  if (!host) blockers.push('El anfitrión no está en la sala');
  for (const p of players) if (!p.versionOk) blockers.push(`${p.name} tiene otra versión del juego: tiene que recargar la página`);
  for (const p of players) if (p.stale) blockers.push(`${p.name} se está reconectando`);
  const missing = players.filter((p) => !p.ready && !p.stale && p.versionOk).map((p) => p.name);
  if (missing.length) blockers.push(`${missing.length > 1 ? 'Faltan' : 'Falta'} ${missing.length > 1 ? `${missing.slice(0, -1).join(', ')} y ${missing[missing.length - 1]}` : missing[0]}`);
  if (players.length < MIN_HUMANS) blockers.push('Hace falta al menos otro jugador');
  return { host, rev, info, players, waiting, seats: info.plazas, readyCount: players.filter((p) => p.ready).length, total: players.length, blockers, canStart: blockers.length === 0 };
}

/** Copia "segura" de lo que otro jugador dice de sí mismo (datos no fiables). */
function cleanPlayer(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const word = (v, d) => (typeof v === 'string' && /^[a-z]{2,12}$/.test(v) ? v : d);
  const e = p.emblem && typeof p.emblem === 'object' ? p.emblem : {};
  return {
    name: texto(p.name).replace(/[\u0000-\u001f]/g, '').slice(0, 18) || 'Jugador',
    color: hex(p.color, '#888888'),
    emblem: { shape: word(e.shape, 'escudo'), symbol: word(e.symbol, 'estrella'), bg: hex(e.bg, '#888888'), fg: hex(e.fg, '#ffffff'), flag: cleanFlag(e.flag) },
    pattern: word(p.pattern, 'liso'),
    level: Number.isFinite(p.level) ? Math.max(1, Math.min(999, Math.floor(p.level))) : 1,
    title: texto(p.title).slice(0, 24),
    // Aspecto para la presentación de la partida: marco del emblema, estandarte y color del nombre
    frame: word(p.frame, 'ninguno'),
    banner: word(p.banner, 'noche'),
    nameColor: typeof p.nameColor === 'string' && /^[a-z]{2,12}$/.test(p.nameColor) ? p.nameColor : '',
    // Aspecto de sus edificios, barcos y bombas (solo se ve: no cambia la partida)
    skins: cleanSkins(p.skins),
  };
}

// --------------------------------------------------------- fragmentos

const utf8 = new TextEncoder();
/** Bytes UTF-8 de `s`. */
export function utf8Bytes(s) {
  return utf8.encode(s).length;
}
/** Bytes del mensaje tal como lo manda el transporte: con su envoltura y el identificador del remitente. */
export function wireBytes(topic, data, peer = 'Kxxxxxxxxxxxxxxx') {
  return utf8Bytes(JSON.stringify({ t: 'e', topic, data, peer, ep: 1e12, n: 1e6, s: SIG_PAD, k: 1e6 }));
}
/** (lo que ocupa la firma de cada mensaje en los transportes que firman) */
const SIG_PAD = 'x'.repeat(86);

/**
 * Parte el mensaje de inicio en fragmentos que caben en el presupuesto del
 * transporte (DEV06). Cada uno lleva la sala y la ronda, la revisión, su
 * índice y el total; el primero, además, la cabecera (semilla, reglas y
 * configuración). Los jugadores van enteros, con su puesto `x`.
 */
export function startFragments(payload, { code = '', maxBytes = MAX_MSG_BYTES } = {}) {
  const { players, ...head } = payload;
  const k = `${code}.${payload.ronda}.${payload.rev || 0}.${payload.seed}`;
  const base = (i) => ({ v: 2, k, r: payload.ronda, rev: payload.rev || 0, i, n: 99, count: players.length, p: [] });
  const frags = [];
  let cur = { ...base(0), h: head };
  if (wireBytes('inicio', cur) > maxBytes) throw new Error('La configuración no cabe en un mensaje');
  players.forEach((pl, x) => {
    const entry = { ...pl, x };
    cur.p.push(entry);
    if (wireBytes('inicio', cur) <= maxBytes) return;
    cur.p.pop();
    if (cur.p.length) frags.push(cur);
    cur = base(frags.length);
    cur.p.push(entry);
    if (wireBytes('inicio', cur) > maxBytes) throw new Error('Un jugador no cabe en un mensaje');
  });
  frags.push(cur);
  for (const f of frags) f.n = frags.length;
  return frags;
}

/**
 * Reconstruye el inicio a partir de sus fragmentos (DEV06): acepta
 * duplicados idénticos, rechaza los contradictorios (se queda con el primero)
 * y, con todos, comprueba el recuento y que no haya puestos ni jugadores
 * repetidos antes de devolver el mensaje completo.
 */
export class StartAssembler {
  constructor() {
    this.key = null;
    this.total = 0;
    this.parts = new Map(); // índice → texto del fragmento (para comparar duplicados)
    this.frags = new Map();
    this.conflicts = 0;
    this.done = null;
  }

  /** Fragmento recibido: { estado: 'parcial' | 'completo' | 'error' | 'ignorado', payload? }. */
  add(f) {
    if (!f || f.v !== 2 || typeof f.k !== 'string' || f.k.length > 80 || !Number.isInteger(f.i) || !Number.isInteger(f.n) || f.n < 1 || f.n > 64 || f.i < 0 || f.i >= f.n || !Array.isArray(f.p)) return { estado: 'ignorado' };
    if (f.k !== this.key) {
      this.key = f.k;
      this.total = f.n;
      this.parts = new Map();
      this.frags = new Map();
      this.done = null;
    }
    if (this.done) return { estado: 'completo', payload: this.done };
    if (f.n !== this.total) {
      this.conflicts++;
      return { estado: 'ignorado' };
    }
    const text = JSON.stringify(f);
    const prev = this.parts.get(f.i);
    if (prev !== undefined) {
      if (prev !== text) this.conflicts++;
      return { estado: 'parcial' };
    }
    this.parts.set(f.i, text);
    this.frags.set(f.i, f);
    if (this.frags.size < this.total) return { estado: 'parcial' };
    const head = this.frags.get(0).h;
    const players = [];
    for (let i = 0; i < this.total; i++) players.push(...this.frags.get(i).p);
    players.sort((a, b) => a.x - b.x);
    const count = this.frags.get(0).count;
    const okOrder = players.every((pl, i) => pl && pl.x === i);
    if (!head || typeof head !== 'object' || players.length !== count || !okOrder) return { estado: 'error' };
    this.done = { ...head, count, players: players.map(({ x, ...pl }) => pl) };
    return { estado: 'completo', payload: this.done };
  }

  /** Índices que faltan del inicio en curso. */
  missing() {
    const out = [];
    for (let i = 0; i < this.total; i++) if (!this.frags.has(i)) out.push(i);
    return out;
  }
}

/** Orden de llegada a la sala. */
function byArrival(a, b) {
  return (Number(a.presence.desde) || 0) - (Number(b.presence.desde) || 0) || (a.peer < b.peer ? -1 : 1);
}

/**
 * Plazas concedidas por el anfitrión (DEV06): las ya concedidas se mantienen
 * mientras su jugador siga en la sala (también reconectando: la plaza se le
 * reserva) y las libres se dan por orden de llegada. Así la última plaza se
 * concede una sola vez aunque lleguen dos a la vez.
 */
export function admitPeers(peers, { prev = [], seats, hostPeer }) {
  const present = new Map(peers.filter((p) => p.presence && p.presence.jugador).map((p) => [p.peer, p]));
  const list = [hostPeer, ...prev.filter((id) => id !== hostPeer && present.has(id))];
  const cands = [...present.values()].filter((p) => !list.includes(p.peer) && !p.presence.anfitrion).sort(byArrival);
  for (const c of cands) {
    if (list.length >= seats) break;
    list.push(c.peer);
  }
  return list;
}

// ------------------------------------------------------------------ salas

export class Sala {
  /**
   * @param transport  resultado de connectTransport()
   * @param opts { code, isHost, me: {name,color,emblem,pattern,level,title}, settings, info }
   *
   * Llamadas: onChange() al cambiar algo · onStart(payload, hostPeer) al
   * arrancar · onCountdown(ms | null, motivo) al empezar o cancelarse la
   * cuenta atrás · onVersionMismatch(suya, mía) · onConnection(conectado).
   */
  constructor(transport, { code, isHost, me, settings, info }) {
    this.transport = transport;
    this.code = code;
    this.isHost = isHost;
    this.me = me;
    this.settings = settings;
    this.info = cleanRoomInfo(info, `Sala de ${me && me.name ? me.name : 'Trinchera'}`);
    /** Revisión de la configuración: sube cuando cambia algo que afecta a la partida. */
    this.rev = 1;
    /** Ronda de la sala: la revancha es la siguiente (mismo código, semilla nueva). */
    this.ronda = 1;
    this.playedRonda = 0; // la que jugó este cliente (para saber si ya hay revancha)
    this.minRonda = 1; // un invitado no acepta inicios de rondas anteriores
    this._key = gameplayKey(settings);
    /**
     * Partida pública: su nombre, su mapa y sus reglas salen de la hora (los
     * calcula cada uno), no de quien la lleva. Con otras no se juega.
     */
    this.fixed = this.info.publica && settings ? this._key : null;
    this.ready = false;
    this.observer = false;
    this.room = null;
    this.started = false;
    this.countdown = null;
    this.unsubs = [];
    this.onChange = null;
    this.onStart = null;
    this.onCountdown = null;
    this.onConnection = null;
    this._startTimer = null;
    /** Anfitrión: plazas concedidas (pares, en orden); reservadas mientras reconectan. */
    this.admitted = [];
    /** Invitado: fragmentos del inicio recibidos ({ got, total } mientras faltan). */
    this.asm = new StartAssembler();
    this.sync = null;
    /** Anfitrión: quién ha confirmado el inicio completo. */
    this.acks = new Set();
  }

  /** Entra en el canal. `observer`: solo mira (ficha de invitación), sin ocupar plaza. */
  async open({ observer = false } = {}) {
    this.observer = observer && !this.isHost;
    this.openedAt = Date.now();
    this.room = await this.transport.join(`sala-${this.code}`);
    this.unsubs.push(this.room.onPeers(() => this._changed()));
    this.unsubs.push(this.room.on('inicio', (m) => this._onFragment(m)));
    this.unsubs.push(this.room.on('inicio-falta', (m) => this._onMissing(m)));
    this.unsubs.push(this.room.on('inicio-ok', (m) => this._onAck(m)));
    this.unsubs.push(this.room.on('cuenta', (m) => this._onCountdownMsg(m)));
    this.unsubs.push(this.room.on('cancelar', (m) => this._onCancelMsg(m)));
    if (this.room.onConnection) this.unsubs.push(this.room.onConnection((on) => this.onConnection?.(on)) || (() => {}));
    if (this.isHost) {
      await this.room.presence({ jugador: this.me, anfitrion: true, ajustes: this.settings, rev: this.rev, ronda: this.ronda, info: this.info, estado: 'vestibulo', version: FINGERPRINT, desde: Date.now(), rango: this.rankClaim || null });
      this._admit();
      this._advertise();
    } else if (!this.observer) await this.join();
    this._tick = setInterval(() => {
      this._watchHost();
      this._watchCountdown();
      this._watchStart();
    }, 250);
  }

  /**
   * Relevo en el vestíbulo (doc-2.4): si el anfitrión desaparece más de 3 s,
   * el jugador que lleva más tiempo en la sala pasa a serlo, con el mapa, las
   * reglas y el nombre que había (la sala no se queda bloqueada). Todos
   * calculan lo mismo, así que solo uno se pone de anfitrión.
   */
  _watchHost() {
    if (!this.room || this.started) return;
    if (this.isHost && !this.countdown && this._rivalHost()) return this._demote();
    const h = this.host();
    if (h) {
      this._noteHost(h);
      // Que se sepa a quién sigo (quien entre después, o quien dude, lo mira)
      if (!this.isHost && !this.observer && this._sigo !== h.peer) {
        this._sigo = h.peer;
        this.room.presence({ sigo: h.peer });
      }
      return;
    }
    if (this.isHost || this.observer || !this._lastHost || Date.now() - this._lastHost.at < 3000) return;
    const me = this.myPeer();
    const seated = this.room.peers().filter((p) => p.presence && p.presence.jugador && p.peer !== this._lastHost.peer).sort(byArrival);
    if (!me || !seated.length || seated[0].peer !== me) return;
    this._promote();
  }

  /** Quién era el anfitrión y qué había puesto, por si se va. */
  _noteHost(h) {
    this._lastHost = { at: Date.now(), peer: h.peer, ajustes: h.presence.ajustes, info: h.presence.info, rev: h.presence.rev, ronda: h.presence.ronda };
  }

  _promote() {
    const L = this._lastHost || {};
    this.isHost = true;
    this._sigo = null;
    if (L.ajustes && !this.fixed) {
      this.settings = L.ajustes;
      this._key = gameplayKey(this.settings);
    }
    if (!this.fixed) this.info = cleanRoomInfo(L.info || this.info, this.info.nombre);
    this.rev = (Number(L.rev) || this.rev) + 1;
    this.ronda = Math.max(this.ronda, Number(L.ronda) || 1);
    this.admitted = [];
    this.ready = false;
    this.room.presence({ anfitrion: true, sigo: null, listo: null, ajustes: this.settings, rev: this.rev, ronda: this.ronda, info: this.info, estado: 'vestibulo' });
    this._admit();
    this._advertise();
    this.onHostChange?.(true);
    this.onChange?.();
  }

  /**
   * ¿Hay otro anfitrión con más derecho? (las partidas públicas tienen un
   * código fijo: si dos la abren a la vez, se queda el que más sigan o, a
   * igualdad, el que llegó antes. Todos comparan lo mismo, así que solo cede uno.)
   */
  _rivalHost() {
    const me = this.myPeer();
    const best = pickHost(this.room.peers().filter((p) => p.peer === me || !p.stale || !claimsHost(p)));
    return !!best && best.peer !== me;
  }

  /** Deja de ser anfitrión (había otro antes) y se sienta como invitado. */
  _demote() {
    this.isHost = false;
    this.admitted = [];
    this.ready = false;
    this._advertisedPlayers = undefined;
    this.transport.lobby.presence({ sala: null });
    this.room.presence({ anfitrion: false, admitidos: null, ajustes: null, rev: null, info: null, estado: null, listo: null, desde: Date.now() });
    this.onHostChange?.(false);
    this.onChange?.();
  }

  /**
   * Observador sin anfitrión a la vista (partida pública que nadie ha abierto
   * todavía): la abre él con la configuración que trae.
   */
  async claimHost() {
    if (!this.room || this.isHost || this.started || this.host()) return false;
    this.isHost = true;
    this.observer = false;
    this.ready = false;
    this.admitted = [];
    await this.room.presence({ jugador: this.me, anfitrion: true, listo: null, ajustes: this.settings, rev: this.rev, ronda: this.ronda, info: this.info, estado: 'vestibulo', version: FINGERPRINT, desde: Date.now(), rango: this.rankClaim || null });
    this._admit();
    this._advertise();
    this.onHostChange?.(true, true);
    this.onChange?.();
    return true;
  }

  /** Invitado: ocupa su plaza (desde la ficha de invitación). */
  async join() {
    this.observer = false;
    this.ready = false;
    await this.room.presence({ jugador: this.me, listo: null, version: FINGERPRINT, desde: Date.now(), rango: this.rankClaim || null });
  }

  /** Rango firmado que anuncia cada par de la sala (presencia `rango`): Map peer → datos sin comprobar. */
  rankClaims() {
    const out = new Map();
    if (!this.room) return out;
    for (const p of this.room.peers()) if (p.presence && p.presence.rango) out.set(p.peer, p.presence.rango);
    return out;
  }

  myPeer() {
    return this.room ? selfPeer(this.room) : null;
  }

  /** Volver a una partida ya empezada (tras recargar): la sala se da por arrancada con aquel inicio. Antes de open(). */
  resume(payload) {
    this._startHandled = true;
    this.started = true;
    this.ronda = Number(payload && payload.ronda) || 1;
    this.playedRonda = this.ronda;
  }

  host() {
    if (!this.room) return null;
    return pickHost(this.room.peers(), { prefer: this._hostPeer() });
  }

  /** Par que vale como anfitrión mientras siga ahí: yo, si lo soy, o el último al que he seguido. */
  _hostPeer() {
    return this.isHost ? this.myPeer() : (this._lastHost && this._lastHost.peer) || null;
  }

  status() {
    return roomStatus(this.room ? this.room.peers() : [], { myPeer: this.myPeer(), prefer: this._hostPeer() });
  }

  /** Jugadores sentados (el anfitrión primero, luego por orden de llegada). */
  players() {
    return this.status().players;
  }

  hostSettings() {
    const h = this.host();
    return h && h.presence.ajustes ? h.presence.ajustes : null;
  }

  /** Nombre, visibilidad y plazas actuales (las del anfitrión). */
  roomInfo() {
    if (this.isHost || this.fixed) return this.info;
    const h = this.host();
    return cleanRoomInfo(h && h.presence.info);
  }

  /**
   * Ficha de invitación: si se puede entrar y, si no, por qué.
   * estado: 'buscando' | 'lista' | 'llena' | 'empezada' | 'cerrada' | 'version'
   */
  entryState() {
    const h = this.host();
    // Con varios servidores y redes móviles lentas, la sala puede tardar en
    // aparecer: se sigue buscando 12 s antes de darla por cerrada (y, si
    // aparece después, la ficha cambia sola)
    if (!h) return { estado: this.openedAt && Date.now() - this.openedAt > 12000 ? 'cerrada' : 'buscando' };
    const st = this.status();
    const base = { info: st.info, settings: h.presence.ajustes || null, total: st.total, seats: st.seats };
    if (h.presence.estado === 'jugando') return { ...base, estado: 'empezada' };
    if (h.presence.version !== FINGERPRINT) return { ...base, estado: 'version' };
    const meSeated = st.players.some((p) => p.isMe);
    if (!meSeated && st.total >= st.seats) return { ...base, estado: 'llena' };
    return { ...base, estado: 'lista' };
  }

  /** Invitado: «Estoy listo» / «Cancelar listo» (para la revisión actual de la configuración). */
  setReady(on) {
    if (this.isHost || !this.room) return;
    const st = this.status();
    this.ready = !!on && st.rev != null;
    const listo = this.ready ? st.rev : null;
    // Si no cambia nada (sin anfitrión no hay de qué estar listo), no se dice:
    // cada aviso es un cambio de la sala, y quien se marca listo solo con cada
    // cambio no acababa nunca (la página se congelaba al irse el anfitrión)
    const mine = this.room.peers().find((p) => p.sameTab || p.peer === this.myPeer());
    if (mine && (mine.presence?.listo ?? null) === listo) return;
    this.room.presence({ listo });
  }

  /** ¿Sigue valiendo mi «listo»? (si el anfitrión cambió el mapa o las reglas, no) */
  myReadyValid() {
    const st = this.status();
    const me = st.players.find((p) => p.isMe);
    return !!me && me.ready;
  }

  /** Anfitrión: cambia mapa, naciones, dificultad o reglas (los invitados confirman de nuevo). */
  setSettings(settings) {
    this.settings = settings;
    if (!this.isHost || !this.room) return;
    const key = gameplayKey(settings);
    if (key !== this._key) {
      this._key = key;
      this.rev++;
    }
    if (this.countdown) this.cancelCountdown('El anfitrión ha cambiado la configuración');
    this.room.presence({ ajustes: settings, rev: this.rev });
    this._advertise();
  }

  /** Anfitrión: nombre, visibilidad y plazas (no invalidan la preparación). */
  setInfo(info) {
    this.info = cleanRoomInfo({ ...this.info, ...info }, this.info.nombre);
    if (!this.isHost || !this.room) return;
    // El aforo no baja de los que ya tienen plaza (con las reservadas a quien reconecta)
    this.info.plazas = Math.max(this.info.plazas, this.minSeats());
    this.room.presence({ info: this.info });
    this._admit();
    this._advertise();
  }

  /** Aforo mínimo al editar: los jugadores con plaza, incluidos los que reconectan (DEV06). */
  minSeats() {
    return Math.max(MIN_HUMANS, this.isHost ? this.admitted.length : this.status().total);
  }

  /** Anfitrión: concede las plazas libres y lo anuncia (una sola vez cada una). */
  _admit() {
    if (!this.isHost || !this.room) return;
    const me = this.myPeer();
    if (!me) return;
    const list = this.started ? this.admitted.filter((id) => this.room.peers().some((p) => p.peer === id)) : admitPeers(this.room.peers(), { prev: this.admitted, seats: this.info.plazas, hostPeer: me });
    if (list.length === this.admitted.length && list.every((id, i) => id === this.admitted[i])) return;
    this.admitted = list;
    this.room.presence({ admitidos: list });
  }

  _advertise() {
    if (!this.isHost) return;
    const open = !!this.room && !this.started;
    const pub = open && this.info.visibilidad === 'publica';
    const st = pub ? this.status() : null;
    this.transport.lobby.presence({
      sala: pub
        ? {
            code: this.code,
            nombre: this.info.nombre,
            visibilidad: 'publica',
            jugadores: Math.max(1, st.total),
            plazas: this.info.plazas,
            mapa: this.settings.mapSize,
            bots: this.settings.bots,
            perfil: this.settings.rules && this.settings.rules.profile,
            victoria: this.settings.rules && this.settings.rules.victory,
            clasificatoria: !!this.settings.clasificatoria,
            publica: this.info.publica || '',
            version: FINGERPRINT,
            abierta: true,
          }
        : null,
    });
  }

  _changed() {
    if (this.isHost && !this.started) this._admit();
    else if (!this.isHost && !this.started && this.room) {
      // (sin esperar al reloj: si se fuera nada más entrar tú, no lo heredaba nadie)
      const h = this.host();
      if (h) this._noteHost(h);
    }
    if (this.isHost && !this.started) {
      // El número de jugadores del anuncio, al día
      const n = this.status().total;
      if (n !== this._advertisedPlayers) {
        this._advertisedPlayers = n;
        this._advertise();
      }
    }
    this._watchCountdown();
    this.onChange?.();
  }

  // ------------------------------------------------------- cuenta atrás

  /**
   * Anfitrión: si todo está listo, empieza la cuenta atrás de 3 s. Fija los
   * participantes, la semilla y la revisión; si alguien sale, pierde la
   * conexión o deja de estar listo, se cancela y se vuelve al vestíbulo con el
   * motivo. Devuelve null o el motivo por el que no se puede.
   */
  beginCountdown({ partial = false } = {}) {
    if (!this.isHost || this.started || this.countdown || !this.room) return 'Ya se está preparando el inicio';
    const st = this.status();
    // Partida pública a su hora: empieza con los que están listos y conectados (no espera a nadie)
    const who = partial ? st.players.filter((p) => p.ready && !p.stale && p.versionOk) : st.players;
    if (partial ? who.length < MIN_HUMANS : !st.canStart) return partial ? 'Hace falta al menos otro jugador' : st.blockers[0];
    this.countdown = {
      endsAt: Date.now() + COUNTDOWN_MS,
      seed: (Math.random() * 0xffffffff) >>> 0,
      rev: this.rev,
      peers: who.map((p) => p.peer),
      names: Object.fromEntries(who.map((p) => [p.peer, p.name])),
    };
    this.room.presence({ estado: 'cuenta' });
    this._sendCountdown();
    this.onCountdown?.(COUNTDOWN_MS, null);
    return null;
  }

  _sendCountdown() {
    const c = this.countdown;
    if (!c || !this.room) return;
    this.room.emit('cuenta', { v: 1, ms: Math.max(0, c.endsAt - Date.now()), rev: c.rev, peers: c.peers });
    c.lastSent = Date.now();
  }

  /** Anfitrión: cancela la cuenta atrás y lo dice a todos. */
  cancelCountdown(motivo) {
    if (!this.countdown) return;
    this.countdown = null;
    if (this.isHost && this.room) {
      this.room.emit('cancelar', { v: 1, motivo: String(motivo).slice(0, 120) });
      this.room.presence({ estado: 'vestibulo' });
    }
    this.onCountdown?.(null, motivo);
    this.onChange?.();
  }

  /** Comprueba la cuenta atrás en curso (cada 250 ms y con cada cambio). */
  _watchCountdown() {
    const c = this.countdown;
    if (!c || this.started || !this.room) return;
    if (!this.isHost) {
      // Invitado: si el anfitrión desaparece, se vuelve al vestíbulo
      const h = this.host();
      if (!h || h.stale) {
        this.countdown = null;
        this.onCountdown?.(null, 'Se ha perdido la conexión con el anfitrión');
        this.onChange?.();
      }
      return;
    }
    const peers = new Map(this.room.peers().map((p) => [p.peer, p]));
    for (const id of c.peers) {
      const p = peers.get(id);
      const name = c.names[id] || 'Un jugador';
      if (!p || !p.presence || !p.presence.jugador) return this.cancelCountdown(`${name} ha salido de la sala`);
      if (p.stale) return this.cancelCountdown(`${name} ha perdido la conexión`);
      if (!p.presence.anfitrion && p.presence.listo !== c.rev) return this.cancelCountdown(`${name} ya no está listo`);
    }
    if (Date.now() >= c.endsAt) this._launch();
    else if (Date.now() - (c.lastSent || 0) > 600) this._sendCountdown(); // por si se pierde algún mensaje
  }

  _onCountdownMsg(msg) {
    if (this.isHost || this.started || !msg.data || msg.data.v !== 1) return;
    const h = this.host();
    if (!h || msg.peer !== h.peer) return;
    const ms = Math.max(0, Math.min(COUNTDOWN_MS, Number(msg.data.ms) || 0));
    const first = !this.countdown;
    this.countdown = { endsAt: Date.now() + ms, rev: msg.data.rev, peers: Array.isArray(msg.data.peers) ? msg.data.peers.map(String) : [] };
    if (first) this.onCountdown?.(ms, null);
  }

  _onCancelMsg(msg) {
    if (this.isHost || this.started || !msg.data || msg.data.v !== 1) return;
    const h = this.host();
    if (!h || msg.peer !== h.peer) return;
    this.countdown = null;
    this.onCountdown?.(null, (texto(msg.data.motivo) || 'Se ha cancelado el inicio').slice(0, 120));
    this.onChange?.();
  }

  /** Fin de la cuenta atrás: reparte semilla, configuración y jugadores (una sola vez). */
  _launch() {
    const c = this.countdown;
    if (!c || this.started) return;
    const all = new Map(this.status().players.map((p) => [p.peer, p]));
    const players = c.peers.map((id) => all.get(id)).filter(Boolean);
    this.countdown = null;
    this.start({ seed: c.seed, players });
  }

  /**
   * Solo el anfitrión: reparte la semilla y la lista de jugadores. Sin
   * argumentos (pruebas o anfitrión solo) usa la sala tal cual.
   */
  start({ seed = (Math.random() * 0xffffffff) >>> 0, players = this.players() } = {}) {
    if (!this.isHost || this.started) return null;
    this.started = true;
    const payload = {
      v: 1,
      seed,
      ronda: this.ronda,
      rev: this.rev,
      // Versión de reglas con la que simula el anfitrión: cada invitado la comprueba
      ruleset: roomRuleset(this.settings.rules),
      settings: this.settings,
      // Lo que se ve de cada uno en la partida y en la presentación (nivel, título, marco, estandarte…)
      players: players.map(({ peer, name, color, emblem, pattern, level, title, frame, banner, nameColor, skins }) => ({ peer, name, color, emblem, pattern, level, title, frame, banner, nameColor, skins })),
    };
    payload.count = payload.players.length;
    this.payload = payload;
    // En fragmentos dentro del presupuesto del transporte (DEV06); se repiten
    // durante el despliegue hasta que todos confirman que los tienen
    this.fragments = startFragments(payload, { code: this.code });
    this.acks = new Set();
    this._expect = new Set(payload.players.map((p) => p.peer).filter((id) => id !== this.myPeer()));
    for (const f of this.fragments) this.room.emit('inicio', f);
    const t0 = Date.now();
    this._startTimer = setInterval(() => {
      const all = [...this._expect].every((id) => this.acks.has(id));
      if (all || Date.now() - t0 > START_REPEAT_FOR_MS) clearInterval(this._startTimer);
      else for (const f of this.fragments) this.room?.emit('inicio', f);
    }, START_REPEAT_MS);
    this._advertise();
    this.room.presence({ estado: 'jugando' });
    this._accept(payload, this.myPeer(), true);
    return payload;
  }

  /** Invitado: llega un fragmento del inicio (solo vale el del anfitrión). */
  _onFragment(msg) {
    if (this.isHost || msg.isMe || !msg.data || this._startHandled) return;
    const host = this.host();
    if (!host || msg.peer !== host.peer) return;
    const f = msg.data;
    if (!Number.isInteger(f.r) || f.r < this.minRonda) return; // restos de una ronda anterior
    const res = this.asm.add(f);
    if (res.estado === 'ignorado') return;
    if (res.estado === 'parcial') {
      const got = this.asm.frags.size;
      if (!this.sync || this.sync.got !== got) {
        this.sync = { got, total: this.asm.total, since: this.sync?.since || Date.now(), asked: this.sync?.asked || 0 };
        this.onChange?.();
      }
      return;
    }
    if (res.estado === 'error') return;
    this.sync = null;
    if (this._accept(res.payload, msg.peer, false)) this.room.emit('inicio-ok', { r: f.r, k: f.k });
  }

  /** Invitado: pide los fragmentos que faltan (si no llegan solos al poco). */
  _watchStart() {
    const s = this.sync;
    if (!s || this.isHost || this._startHandled || !this.room) return;
    const now = Date.now();
    if (now - s.since < 600 || now - s.asked < 700) return;
    s.asked = now;
    this.room.emit('inicio-falta', { r: Number(this.asm.key?.split('.')[1]) || this.minRonda, k: this.asm.key, falta: this.asm.missing() });
  }

  /** Anfitrión: reenvía los fragmentos pedidos (como mucho uno cada 300 ms por invitado). */
  _onMissing(msg) {
    if (!this.isHost || !this.fragments || !msg.data || msg.data.k !== this.fragments[0].k || !Array.isArray(msg.data.falta)) return;
    const now = Date.now();
    this._missingAt ??= new Map();
    if (now - (this._missingAt.get(msg.peer) || 0) < 300) return;
    this._missingAt.set(msg.peer, now);
    for (const i of msg.data.falta.slice(0, 64)) if (Number.isInteger(i) && this.fragments[i]) this.room.emit('inicio', this.fragments[i]);
  }

  /** Anfitrión: un invitado tiene el inicio completo. */
  _onAck(msg) {
    if (!this.isHost || !this.fragments || !msg.data || msg.data.k !== this.fragments[0].k) return;
    if (!this.acks.has(msg.peer)) {
      this.acks.add(msg.peer);
      this.onChange?.();
    }
  }

  /** Inicio completo (propio o reconstruido): se valida y se arranca una sola vez. */
  _accept(data, peer, isMe) {
    if (this._startHandled) return false;
    const check = checkStartPayload(data);
    if (!check.ok) {
      // Otra versión del juego: no se simula (se avisa una vez y se sigue en la sala)
      if (check.reason === 'version' && !this._versionWarned) {
        this._versionWarned = true;
        this.onVersionMismatch?.(check.theirs, check.mine);
      }
      return false;
    }
    // Una partida pública con otro mapa u otras reglas que las suyas: quien la lleva las ha cambiado
    if (this.fixed && gameplayKey(check.payload.settings) !== this.fixed) return false;
    // Un inicio repetido de una ronda anterior (se reenvía unos segundos) no vale tras volver a la sala
    if (!isMe && check.payload.ronda < this.minRonda) return false;
    this._startHandled = true;
    this.started = true;
    this.countdown = null;
    this.playedRonda = check.payload.ronda;
    this.onStart?.(check.payload, peer);
    return true;
  }

  // ------------------------------------------------------------ revancha

  /**
   * Anfitrión: abre la revancha en el mismo vestíbulo (mismo código, enlace,
   * mapa, reglas y visibilidad). Sube la ronda y la revisión, así que todos
   * confirman «Estoy listo» de nuevo; la cuenta atrás reparte semilla nueva.
   */
  reopen() {
    if (!this.isHost || !this.room) return;
    clearInterval(this._startTimer);
    this.started = false;
    this._startHandled = false;
    this.payload = null;
    this.fragments = null;
    this.acks = new Set();
    this.countdown = null;
    this.ronda++;
    this.rev++;
    this.room.presence({ estado: 'vestibulo', ronda: this.ronda, rev: this.rev });
    this._advertise();
    this.onChange?.();
  }

  /** Invitado: ¿ha abierto ya el anfitrión la revancha de la ronda que jugamos? */
  rematchOpen() {
    const h = this.host();
    return !!(h && !h.stale && h.presence.estado === 'vestibulo' && (h.presence.ronda || 1) > this.playedRonda);
  }

  /** Invitado: vuelve al vestíbulo para la revancha (sin «listo»: hay que confirmar otra vez). */
  async rejoin() {
    if (this.isHost || !this.room) return;
    const h = this.host();
    this.started = false;
    this._startHandled = false;
    this.asm = new StartAssembler();
    this.sync = null;
    this.countdown = null;
    this.ready = false;
    this.minRonda = Math.max(this.playedRonda + 1, (h && h.presence.ronda) || 1);
    await this.room.presence({ listo: null });
    this.onChange?.();
  }

  async leave() {
    clearInterval(this._startTimer);
    clearInterval(this._tick);
    if (this.countdown && this.isHost) this.cancelCountdown('El anfitrión ha salido de la sala');
    for (const u of this.unsubs) u?.();
    this.unsubs = [];
    const room = this.room;
    this.room = null;
    if (this.isHost) this._advertise();
    if (room) await room.leave().catch(() => {});
  }
}

// ------------------------------------------------------------- lockstep

export const INTENT_TYPES = new Set(['action', 'build', 'buildBatch', 'upgradeBatch', 'cancelAttack', 'proposeAlliance', 'respondAlliance', 'breakAlliance', 'donate', 'emoji', 'share', 'research', 'spec', 'proposePact', 'respondPact', 'offerPeace', 'respondPeace', 'askHelp', 'bank', 'activate', 'moveCapital', 'reinforce', 'surrender']);
const SAFE_ID = /^[a-z]{2,16}$/;
/**
 * Lo que cada orden tiene que traer para servir de algo. Una orden a la que le
 * falta un campo (un cliente manipulado: el juego siempre los manda) se
 * descarta entera en vez de llegar al motor a medias.
 */
const REQUIRED = {
  action: ['tile', 'ratio'],
  build: ['kind'],
  cancelAttack: ['targetId'],
  proposeAlliance: ['targetId'],
  respondAlliance: ['fromId'],
  breakAlliance: ['targetId'],
  donate: ['targetId', 'resource', 'ratio'],
  emoji: ['emoji'],
  share: ['share'],
  research: ['tech'],
  spec: ['spec'],
  proposePact: ['targetId'],
  respondPact: ['fromId'],
  offerPeace: ['targetId'],
  respondPeace: ['fromId'],
  bank: ['op'],
  activate: ['what', 'id'],
  moveCapital: ['tile'],
  reinforce: ['targetId', 'ratio'],
  // Lotes: el tipo de edificio, la lista corta de casillas (o cuántos se mejoran) y su número de orden
  buildBatch: ['kind', 'tiles', 'seq'],
  upgradeBatch: ['kind', 'count', 'seq'],
};

/** Solo deja pasar campos conocidos y con tipos válidos. */
export function cleanIntent(raw) {
  if (!raw || typeof raw !== 'object' || !INTENT_TYPES.has(raw.type)) return null;
  const out = { type: raw.type };
  const int = (v) => (Number.isInteger(v) && v >= 0 && v < 1e7 ? v : undefined);
  if (int(raw.tile) !== undefined) out.tile = raw.tile;
  if (int(raw.targetId) !== undefined) out.targetId = raw.targetId;
  if (int(raw.fromId) !== undefined) out.fromId = raw.fromId;
  if (typeof raw.ratio === 'number' && raw.ratio >= 0 && raw.ratio <= 1) out.ratio = raw.ratio;
  if (typeof raw.share === 'number' && raw.share >= 0 && raw.share <= 1) out.share = raw.share;
  if (typeof raw.tech === 'string' && SAFE_ID.test(raw.tech)) out.tech = raw.tech;
  if (typeof raw.spec === 'string' && SAFE_ID.test(raw.spec)) out.spec = raw.spec;
  if (typeof raw.on === 'boolean') out.on = raw.on;
  if (typeof raw.tribute === 'number' && raw.tribute >= 0 && raw.tribute <= 0.5) out.tribute = raw.tribute;
  if (typeof raw.accept === 'boolean') out.accept = raw.accept;
  if (raw.op === 'in' || raw.op === 'out') out.op = raw.op; // reserva del ayuntamiento
  // Reforzar un frente con soldados de la reserva (solo en esa orden)
  if (raw.type === 'reinforce' && raw.fromBank === true) out.fromBank = true;
  // Cantidad exacta de la reserva y número de orden (cada orden se aplica una vez)
  if (Number.isSafeInteger(raw.amount) && raw.amount > 0 && raw.amount < 1e12) out.amount = raw.amount;
  if (Number.isSafeInteger(raw.seq) && raw.seq > 0) out.seq = raw.seq;
  // Activar un lugar de interés o un punto estratégico
  if (raw.what === 'point' || raw.what === 'lugar') out.what = raw.what;
  if (int(raw.id) !== undefined) out.id = raw.id;
  // Lo que se puede pedir desde la barra (la tabla de edificios; la capital nace con la nación)
  // (también «capital»: cada jugador funda la suya)
  if (typeof raw.kind === 'string' && (BUILDING_KINDS.includes(raw.kind) || raw.kind === 'capital')) out.kind = raw.kind;
  if (raw.resource === 'troops' || raw.resource === 'gold') out.resource = raw.resource;
  // Sello de quien se rinde: su clave pública y su firma (ver NetSync._sealed)
  if (raw.type === 'surrender' && typeof raw.pk === 'string' && raw.pk.length <= 100 && typeof raw.s === 'string' && raw.s.length <= 100) {
    out.pk = raw.pk;
    out.s = raw.s;
  }
  if (typeof raw.emoji === 'string' && raw.emoji.length <= 8) out.emoji = raw.emoji;
  // Lotes: solo edificios de lote, una lista de 1 a BATCH_MAX casillas (todas
  // válidas, o la orden entera se descarta) o cuántos se mejoran. Una lista
  // en cualquier otra orden se ignora, como hasta ahora
  if (out.type === 'buildBatch' || out.type === 'upgradeBatch') {
    if (!batchable(out.kind)) return null;
    if (out.type === 'buildBatch' && Array.isArray(raw.tiles) && raw.tiles.length >= 1 && raw.tiles.length <= BATCH_MAX && raw.tiles.every((t) => int(t) !== undefined)) out.tiles = raw.tiles.slice();
    if (out.type === 'upgradeBatch' && Number.isInteger(raw.count) && raw.count >= 1 && raw.count <= BATCH_MAX) out.count = raw.count;
  }
  const need = REQUIRED[out.type];
  if (need) for (const k of need) if (out[k] === undefined) return null;
  return out;
}

/** Puesto en la sala de quien envió una acción (va al principio de su clave «puesto.n»). */
function slotOf(u) {
  const n = typeof u === 'string' ? Number(u.split('.')[0]) : NaN;
  return Number.isInteger(n) ? n : undefined;
}

/**
 * Huella del estado para detectar desincronizaciones. La completa recorre
 * además el mapa (una casilla de cada tres) y los edificios; la ligera
 * (`light`) solo lo que es barato de mirar: cada jugador (vivo o no, tropas,
 * oro, casillas, reserva, ataques y aliados), el azar de la partida y las
 * unidades en marcha. Antes no entraban ni quién sigue vivo ni el azar: una
 * nación caída en un solo equipo tardaba medio minuto en notarse.
 */
export function stateHash(game, light = false) {
  let h = 2166136261 >>> 0;
  if (!light) {
    const owner = game.owner;
    for (let i = 0; i < owner.length; i += 3) h = Math.imul(h ^ owner[i], 16777619);
  }
  // Por jugador: soldados, oro, reserva del ayuntamiento y su nivel (plan de pulido P0-03)
  for (const p of game.players) {
    if (!p) continue;
    h = Math.imul(h ^ (Math.floor(p.troops) & 0xffffff), 16777619);
    h = Math.imul(h ^ (Math.floor(p.gold) & 0xffffff), 16777619);
    h = Math.imul(h ^ (((p.tiles | 0) << 1) | (p.alive ? 1 : 0)), 16777619);
    h = Math.imul(h ^ (((p.attacks ? p.attacks.size : 0) << 8) | (p.allies ? p.allies.size : 0)), 16777619);
    const cap = p.capital;
    if (cap) h = Math.imul(h ^ ((Math.floor(cap.bank || 0) & 0xfffff) ^ ((cap.up || 0) << 20)), 16777619);
  }
  // El azar de la partida y lo que está en marcha
  if (game.rng && game.rng.peek) h = Math.imul(h ^ game.rng.peek(), 16777619);
  h = Math.imul(h ^ (((game.boats ? game.boats.length : 0) << 12) | (game.missiles ? game.missiles.length : 0)), 16777619);
  // Y los edificios (cuántos y sus niveles)
  if (!light) for (const b of game.buildings) h = Math.imul(h ^ ((b.tile & 0xffffff) ^ ((b.level || 0) << 24)), 16777619);
  return h >>> 0;
}

/** ¿Toca huella en el turno `t`? 'full', 'light' o null. */
function hashKind(t) {
  return t % HASH_EVERY === 0 ? 'full' : t % HASH_LIGHT_EVERY === 0 ? 'light' : null;
}

export class NetSync {
  /**
   * @param room     canal de la sala
   * @param game     simulación ya creada (misma semilla en todos)
   * @param opts { isHost, hostPeer, myPlayerId, peerToPlayer: Map<peer, playerId>, mySlot }
   * `mySlot`: puesto del jugador en la sala (único aunque dos jugadores
   * compartan nación en el modo cooperativo).
   */
  constructor(room, game, { isHost, hostPeer, myPlayerId, peerToPlayer, mySlot = myPlayerId, peerToSlot = null, myPeer = null, smooth = false, ronda = 1, now = () => performance.now(), slice = null, succession = null, reentry = false, estado = null, foto = null }) {
    this.room = room;
    /** () => { movil, oculto }: cómo está este equipo (ver _apto). */
    this.estado = estado || (() => ({}));
    /** Ronda de la sala: los mensajes de otra ronda (una revancha, o restos de la anterior) se descartan. */
    this.ronda = ronda;
    this.game = game;
    this.isHost = isHost;
    this.hostPeer = hostPeer;
    this.myPlayerId = myPlayerId;
    this.mySlot = mySlot;
    /** Puesto de cada par en la sala (Map par → puesto): una orden solo vale con la clave de su propio puesto. */
    this.peerToSlot = peerToSlot;
    /** Aviso, una vez, de que este equipo ya no coincide con el anfitrión (o, al anfitrión, de que un invitado no coincide). */
    this.onDesync = null;
    this.peerToPlayer = peerToPlayer;
    // Clave de cada orden: puesto, arranque y número. El arranque (la hora)
    // evita que, al volver a entrar tras recargar, las órdenes nuevas repitan
    // la clave de las de antes y el anfitrión las tire por repetidas
    this.counter = 0;
    this.sid = Date.now().toString(36);
    this._initSeal();
    this.unsubs = [];
    this._hostUnsubs = [];
    this.status = ''; // texto para la interfaz cuando hay problemas
    this.desynced = false;
    this.hostGone = false;
    this.hostGoneReason = '';
    this.onHostLeft = null;
    this.myPeer = myPeer;
    /** true en el juego: el invitado reproduce los turnos a ritmo constante (ver CATCHUP_TURNS). */
    this.smooth = smooth;
    this.now = now;
    /**
     * { ms, behindMs, catchupMs }: reparte cada turno entre fotogramas
     * (Game.tickPart, mismo resultado) con ese tiempo por llamada. Sin él,
     * turnos enteros. `_partial`: el turno que quedó a medias.
     */
    this.slice = slice;
    this._partial = null;

    /**
     * Relevo (doc-2.4): orden de sucesión (los pares en el orden del inicio,
     * el anfitrión primero), quién se ha ido y las órdenes ya jugadas (también
     * los invitados, para dárselas al nuevo anfitrión o para reenviarlas
     * cuando lo sean ellos). `history` solo guarda los turnos que tuvieron
     * órdenes (desde `histFrom` está entero: lo que no aparece fue un turno
     * sin órdenes), así cabe la partida entera y quien se quedó muy atrás, o
     * vuelve a entrar tras recargar, puede repetirla desde el principio.
     */
    this.succession = (succession && succession.length ? succession : [hostPeer, ...[...peerToPlayer.keys()].filter((p) => p !== hostPeer)]).map(String);
    /** Quien ha dejado de dar señales (vuelve a contar en cuanto se le oye otra vez). */
    this.gone = new Set();
    /** Quien avisó de que dejaba la partida: ese no vuelve. */
    this.quit = new Set();
    /** Quien sigue en la partida pero ha dicho que no puede llevarla (va muy atrás o ha vuelto a entrar): no cuenta para el relevo. */
    this.nohost = new Set();
    /** Quien tiene el móvil en segundo plano (no se le oye, pero no se ha ido) y cómo está cada uno para llevar la partida. */
    this.ocultos = new Set();
    this.aptos = new Map();
    /** Anfitrión que ha cedido el mando y espera a que lo tomen: { t: tiempo despierto, asked } */
    this.ceding = null;
    /**
     * He vuelto a entrar tras recargar: empiezo de cero y repito la partida
     * entera con los turnos que me den. Hasta alcanzarla (`recovering`) no se
     * avisa de nada ni se aceptan órdenes mías.
     */
    this.reentry = !!reentry;
    this._caught = !reentry;
    // Parte de guerra (doc-2.17): el parón de 30 s de cada marca (ver update)
    this.breakHold = new BreakHold();
    this._tells = 0;
    /** Espero a que el siguiente tome el relevo desde este instante (0: no espero a nadie). */
    this.expecting = 0;
    this.history = new Map();
    this.histFrom = 1;
    this.histN = 0;
    this.onHostChange = null;
    this.takeover = null;
    /**
     * Mandato del anfitrión: 0 el primero, y sube con cada relevo. Si dos
     * dicen mandar, vale el mandato más alto y, a igualdad, quien va antes en
     * la sucesión; el otro cede. `fork`: el turno desde el que manda este.
     */
    this.term = 0;
    this.fork = 0;
    this.holdUntil = 0;
    /** Última vez que se oyó mandar al anfitrión que sigo (y si se le ha oído alguna vez), y desde cuándo le sigo (o mando yo). */
    this.hostSign = now();
    this.hostSeen = false;
    this.hostSince = now();
    /** Último momento en que estuve cortado (sin conexión, sin oír a nadie o congelado). */
    this.cutAt = -Infinity;
    /** Como cutAt, pero también con un corte breve; y último momento en que no estaba seguro de mi conexión (ver _hostVanished). */
    this.briefCutAt = -Infinity;
    this.linkBad = now();
    /** Colchón de turnos de ahora mismo (ver BUFFER_MAX), y cuándo se notó el último parón. */
    this.buffer = SMOOTH_BUFFER;
    this.bufferAt = now();
    this.lastUpdate = now();
    /** A quién dice seguir cada uno (Map par → puesto de su anfitrión en la sucesión). */
    this.follows = new Map();
    this._pulsed = -Infinity;
    /** Desde qué turno mandó cada relevo de mi partida (Map mandato → turno). */
    this.forks = new Map();
    /** Petición de relevo que llegó antes de saber que el anfitrión se iba: { m, at }. */
    this._early = null;
    /** Acabo de pasar a seguir a otro anfitrión: { e, at } (su mandato y mi turno entonces). */
    this.adopted = null;
    /** Di por perdido al anfitrión y espero a que otro tome el relevo: { old } (si reaparece antes, sigo con él). */
    this.waitingFor = null;
    /**
     * Mis últimos turnos pueden no ser los de los demás: iba por delante de
     * donde siguió el nuevo anfitrión. Se comprueba turno a turno contra los
     * suyos (`verify`: { next, to }); si alguno difiere, mi partida ya es otra.
     */
    this.suspect = false;
    this.verify = null;
    /** La partida siguió sin mí y ya no puedo alcanzarla. */
    this.dropped = false;
    this.onDropped = null;
    /**
     * Vuelvo desde una foto de la partida (ver paraFoto): el turno en que se
     * sacó, hasta comprobar con una huella del anfitrión que es la de todos.
     * Si no lo es, `onFotoMala`: se vuelve repitiéndola entera.
     */
    this.deFoto = null;
    this.onFotoMala = null;
    if (foto) {
      this.deFoto = game.ticks;
      this.term = foto.term;
      this.forks = new Map(foto.forks);
      this.history = new Map(foto.historia);
      this.histFrom = foto.histFrom;
      for (const list of this.history.values()) this.histN += list.length;
    }
    this._announced = -Infinity;
    this._hostTold = '';
    /** Hasta qué turno ha dicho el anfitrión que va, y hasta cuál tengo turnos seguidos. */
    this.hostTop = 0;
    this._contig = 0;
    if (isHost) this._initHost(true);
    else this._initGuest();
    if (this.reentry && myPeer != null) this.nohost.add(String(myPeer));
    // Quien se va (aviso explícito o pérdida de conexión): si era el anfitrión, relevo.
    // Y quien vuelve a dar señales deja de contar como ido (antes no: un invitado
    // que volvía tras un corte se creía el siguiente y los demás no, y acababan
    // dos anfitriones)
    this.unsubs.push(room.onPeers((c) => {
      for (const p of c.left) this._peerLeft(p.peer, 'conexion');
      for (const p of c.joined) this._peerBack(p.peer);
      for (const p of c.updated) if (!p.stale) this._peerBack(p.peer);
    }));
    this.unsubs.push(room.on('adios', (m) => this._mine(m) && !m.isMe && this._onAdios(m)));
    if (this.reentry) this._tellReentry();
    // El nuevo anfitrión pide los turnos que le falten; quien los tenga, se los da
    this.unsubs.push(room.on('relevo', (m) => this._mine(m) && this._onRelevo(m)));
    this.unsubs.push(room.on('anfitrion', (m) => this._mine(m) && this._onNewHost(m)));
    // Los turnos los oye todo el mundo: al invitado le traen la partida; al
    // anfitrión, la noticia de que otro ha tomado el relevo mientras no estaba
    this.unsubs.push(room.on('turn', (m) => this._mine(m) && this._onTurn(m)));
    // Hashes del anfitrión, para que el invitado sepa si se ha desincronizado
    this.unsubs.push(room.on('hash', (m) => this._mine(m) && (this._noteFollow(m), this._onHostHash(m))));
    this.unsubs.push(room.on('tarde', (m) => this._mine(m) && this._onTooLate(m)));
  }

  /**
   * Sello de la rendición: no tiene vuelta atrás, así que va firmada por quien
   * se rinde y cada uno la comprueba antes de aplicarla (antes, un anfitrión
   * manipulado podía rendir a los demás). La mía se firma ya, para poder
   * mandarla en el mismo instante en que se sale de la partida.
   */
  _initSeal() {
    /** Lo comprobado: Map «puesto.n|clave|firma» → true | false (sin poner: por comprobar). */
    this.seals = new Map();
    /** Sube al cambiar de anfitrión: lo que se estuviera comprobando de antes ya no cuenta. */
    this._sealGen = 0;
    this._mySeal = null;
    this._sealWait = null;
    this._sealReady = Promise.resolve();
    /** Puesto → par. Con el canal firmado, el nombre de cada par sale de su clave. */
    this.slotPeer = new Map([...(this.peerToSlot || [])].map(([peer, slot]) => [slot, String(peer)]));
    this.sealedRoom = this.slotPeer.size > 0 && [...this.slotPeer.values()].every(isKeyId);
    const id = this.room.identity;
    if (!this.sealedRoom || !id || id.id !== this.slotPeer.get(this.mySlot)) return;
    const u = `${this.mySlot}.${this.sid}.0`;
    this._sealReady = id.sign(this._sealText(u)).then(
      (s) => {
        this._mySeal = { u, pk: id.pk, s };
      },
      () => {},
    );
  }

  /** Lo que firma quien se rinde: esta sala, esta ronda y la clave de su orden (no vale en otra partida). */
  _sealText(u) {
    return JSON.stringify(['rendicion', this.room.name || '', this.ronda, u]);
  }

  /**
   * ¿Vale esta rendición? true, false o undefined (falta comprobar la firma).
   * Con la misma orden, todos llegan a lo mismo (la partida no se separa).
   */
  _sealed(it) {
    if (!it || it.type !== 'surrender' || !this.sealedRoom) return true;
    const peer = this.slotPeer.get(slotOf(it.u));
    if (!peer || this.peerToPlayer.get(peer) !== it.playerId || typeof it.pk !== 'string' || typeof it.s !== 'string') return false;
    // En cooperativo la nación es de varios: nadie la rinde por los demás
    let owners = 0;
    for (const p of this.peerToPlayer.values()) if (p === it.playerId) owners++;
    if (owners > 1) return false;
    return this.seals.get(`${it.u}|${it.pk}|${it.s}`);
  }

  /** Comprueba las firmas que falten de `list` y llama a `then` (si no ha cambiado el anfitrión mientras tanto). */
  _checkSeals(list, then) {
    const gen = this._sealGen;
    const jobs = list.filter((it) => this._sealed(it) === undefined).slice(0, 64).map(async (it) => {
      const key = `${it.u}|${it.pk}|${it.s}`;
      const pub = await importPeerKey(this.slotPeer.get(slotOf(it.u)), it.pk);
      const ok = !!pub && (await verifySig(pub, this._sealText(it.u), it.s));
      // (las que no valen se olvidan si son muchas: por comprobar o falsas, no se aplican)
      if (this.seals.size > 500) for (const [k, v] of this.seals) if (!v) this.seals.delete(k);
      this.seals.set(key, ok);
    });
    Promise.all(jobs).then(() => {
      if (gen === this._sealGen && !this.dropped) then();
    }, () => {});
  }

  /** Estructuras y escuchas del anfitrión (al empezar o al tomar el relevo). */
  _initHost(initial) {
    const room = this.room;
    const now = this.now;
    this.queue = []; // acciones para el próximo tick
    this.pending = new Map(); // emisor → acciones suyas en la cola
    this.seen = new Set();
    this.batch = [];
    this.hashes = new Map();
    this.acc = 0;
    this.last = now();
    this.lastResend = new Map();
    const on = (topic, fn) => this._hostUnsubs.push(room.on(topic, (m) => this._mine(m) && fn(m)));
    on('intent', (m) => this._onIntent(m));
    on('resend', (m) => this._onResend(m));
    on('hash', (m) => this._onHash(m));
    // Antes del primer turno, espera a que todos hayan cargado el mapa (si
    // no, quien carga despacio pierde parte del despliegue). Al tomar el
    // relevo ya han cargado todos
    this.waiting = initial ? new Set([...this.peerToPlayer.keys()].filter((peer) => peer !== this.hostPeer && peer !== this.myPeer)) : new Set();
    this.waitStart = initial ? now() : null;
    if (initial) on('cargado', (m) => this.waiting.delete(m.peer));
    // Si la pestaña pasa a segundo plano, requestAnimationFrame se para: este
    // reloj mantiene la partida en marcha para los demás.
    this._stopTicker = startTicker(() => this.update());
  }

  /** Estado del invitado (al empezar, o al ceder el puesto de anfitrión). */
  _initGuest() {
    const room = this.room;
    const now = this.now;
    this.turns = new Map();
    this.outbox = new Map(); // uid → { intent, sentAt }
    this.lastAdvance = now();
    this.lastResendAsk = -Infinity;
    this.playLast = now();
    this.playAcc = TICK_MS; // el primer turno se juega en cuanto llega
    this.myHashes = new Map();
    this.hostHashes = new Map();
    this.hostTop = 0;
    this._contig = this.game.ticks;
    // Avisa de que ya ha cargado (y repite hasta que llegue el primer turno)
    clearInterval(this._loadTimer);
    const announce = () => {
      if (this.game.ticks > (this.deFoto ?? 0) || this.turns.size || this.hostGone || this.isHost) {
        clearInterval(this._loadTimer);
        return;
      }
      room.emit('cargado', { r: this.ronda }).catch(() => {});
      // (quien vuelve a entrar lo repite hasta oír a un anfitrión: si el
      // anfitrión era él y los demás no se enteraron, nadie mandaría turnos)
      if (this.reentry && ++this._tells % 2 === 0 && this._tells <= REENTRY_TELLS * 2) this._tellReentry();
    };
    this._loadTimer = setInterval(announce, 1000);
    announce();
  }

  /**
   * Lo que la red necesita para seguir desde una foto de la partida (que se
   * saca justo después): a quién sigo y las órdenes jugadas. null si no vale
   * la pena: aún me pongo al día, o mi partida puede no ser la de los demás.
   */
  paraFoto() {
    if (this.recovering || this.takeover || this.dropped || this.desynced || this.suspect || this.deFoto !== null) return null;
    this._finishPartial(Infinity);
    if (this.isHost) this._flush();
    return { term: this.term, forks: [...this.forks], hostPeer: this.isHost ? this.myPeer : this.hostPeer, histFrom: this.histFrom, historia: [...this.history] };
  }

  /** La foto desde la que volví no es la partida de los demás. Devuelve si alguien se encarga de repetirla entera. */
  _fotoMala() {
    if (this.deFoto === null || !this.onFotoMala) return false;
    this.stop();
    this.hostGone = true; // (esta ya no sigue)
    this.onFotoMala();
    return true;
  }

  /** He vuelto a entrar: que nadie cuente conmigo como anfitrión ni para el relevo. */
  _tellReentry() {
    this.room.emit('adios', { r: this.ronda, motivo: 'reentrada' }).catch(() => {});
  }

  /**
   * «adios» de otro jugador. Con motivo «abandono» o «fuera» se ha ido del
   * todo; con «cedo» o «reentrada» sigue jugando pero no puede llevar la
   * partida: deja de contar para el relevo (y si era a quien se esperaba,
   * pasa el siguiente).
   */
  _onAdios(m) {
    const why = m.data && m.data.motivo;
    if (why !== 'cedo' && why !== 'reentrada') return this._peerLeft(m.peer, why === 'abandono' ? 'abandono' : 'fuera');
    const peer = String(m.peer);
    if (peer === this.myPeer || !this.peerToPlayer.has(peer)) return;
    this._peerBack(peer);
    // (`bg`: tiene el móvil en segundo plano; al volver, puede otra vez)
    if (m.data.bg) this.ocultos.add(peer);
    else this.nohost.add(peer);
    if (this.isHost || this.takeover || peer !== this.hostPeer || this.dropped) return;
    // `top`: quien cede ha dejado de dar turnos ahí; con eso se sigue sin esperar a nadie
    const top = m.data.top;
    this._hostLost(why === 'cedo' && Number.isInteger(top) ? 'cedo' : 'conexion', top);
  }

  /** Cómo estoy yo para llevar la partida. */
  _apto() {
    const { movil, oculto } = this.estado() || {};
    if (movil && oculto) return APTO_OCULTO;
    return this.buffer >= BUFFER_BAD ? APTO_RED_MALA : movil ? APTO_MOVIL : 0;
  }

  /**
   * Cómo está la conexión de cada jugador de la partida, en el orden de la
   * sala: { peer, playerId, senal ('' si no se sabe, ver senal.js) } y en el
   * mío, `ms`. Solo para enseñarlo: no decide nada.
   */
  conexiones() {
    const { room } = this;
    const offline = this._offline();
    const dicen = new Map((room.peers?.() || []).map((p) => [p.peer, nivelValido(p.presence?.red)]));
    const senalDe = (peer) => {
      if (peer === this.myPeer) return offline ? 'cortada' : SENAL_DE_NIVEL[room.senal?.()] || '';
      if (this.gone.has(peer)) return 'fuera';
      if (offline) return '';
      if (this.ocultos.has(peer)) return 'fondo';
      if (room.silence?.(peer) > STALE_MS) return 'cortada';
      return SENAL_DE_NIVEL[dicen.get(peer)] || '';
    };
    return [...this.peerToPlayer].map(([peer, playerId]) => {
      const c = { peer, playerId, senal: senalDe(peer) };
      if (peer === this.myPeer) Object.assign(c, { ms: offline ? null : room.ping?.() ?? null, yo: true });
      if (peer === (this.isHost ? this.myPeer : this.hostPeer)) c.manda = true;
      return c;
    });
  }

  /**
   * La página pasa a segundo plano, o vuelve. Solo importa en un móvil, que
   * la congela: si lleva la partida, la cede al momento a otro que pueda;
   * si no, avisa para que nadie cuente con él ni le espere. Devuelve si cede.
   */
  segundoPlano(oculto) {
    const me = this.myPeer;
    if (!oculto) {
      this.ocultos.delete(me);
      return false;
    }
    if (!this.estado()?.movil || me == null || this.dropped || this.game.phase === 'ended') return false;
    this.ocultos.add(me);
    if (this.isHost) {
      if (this.ceding || this.waiting.size || !this._alt()) return false;
      this._finishPartial(Infinity);
      this._flush();
      this.ceding = { t: 0, asked: this.now() };
    }
    // (dos veces: si se pierde, no habrá otra ocasión)
    for (let i = 0; i < 2; i++) this._tellCede();
    return this.isHost;
  }

  _tellCede() {
    const msg = { r: this.ronda, motivo: 'cedo', bg: 1 };
    if (this.isHost) msg.top = this.game.ticks;
    this.room.emit('adios', msg).catch(() => {});
  }

  /** He cedido y espero a que alguien tome el relevo. Si nadie lo hace, sigo yo (con mandato nuevo: que lo sepan todos). */
  _waitCede(now, dt, offline) {
    const c = this.ceding;
    this.last = now;
    if (now - c.asked >= CEDE_ASK_MS) {
      c.asked = now;
      this._tellCede();
    }
    const heard = typeof this.room.quiet !== 'function' || this.room.quiet() < LINK_OK_MS;
    if (!offline && heard) c.t += Math.min(250, Math.max(0, dt));
    if (c.t < CEDE_MAX_MS) return;
    this.ceding = null;
    this.term++;
    this.fork = this.game.ticks;
    this.forks.set(this.term, this.fork);
    this.hostSince = now;
    this._announce(true);
  }

  /** ¿Sigo repitiendo la partida tras volver a entrar? (no se avisa de nada ni se mandan órdenes hasta alcanzarla) */
  get recovering() {
    return this.reentry && !this._caught && !this.dropped && !this.hostGone;
  }

  /** De 0 a 1: cuánto llevo repetido de lo que el anfitrión ha dicho que lleva. */
  get recovered() {
    return this.hostTop > 0 ? Math.min(1, this.game.ticks / this.hostTop) : 0;
  }

  /** ¿Voy tan atrás que no debo llevar yo la partida? */
  _behind() {
    return this.recovering || this.hostTop - this.game.ticks > BEHIND_MAX;
  }

  /** Alguien se ha ido. Si era el anfitrión, lo releva el siguiente de la sala que siga aquí. */
  _peerLeft(peer, reason) {
    if (peer == null || peer === this.myPeer) return;
    peer = String(peer);
    if (reason !== 'conexion') this.quit.add(peer);
    if (this.gone.has(peer)) return;
    this.gone.add(peer);
    if (this.isHost) {
      this.waiting?.delete(peer);
      return;
    }
    if (peer !== this.hostPeer || this.takeover) return;
    // (quien se sale porque ya no puede seguir —«fuera»— no es un anfitrión que
    // abandona: el relevo siguiente va con las mismas cautelas que tras un corte)
    this._hostLost(reason === 'abandono' ? 'abandono' : 'conexion');
  }

  /** Se vuelve a oír a alguien que se daba por ido (salvo que avisara de que se iba). */
  _peerBack(peer) {
    if (peer == null || !this.gone.size) return;
    peer = String(peer);
    if (!this.quit.has(peer)) this.gone.delete(peer);
  }

  /** ¿Queda en la partida algún otro jugador (que no se haya ido)? `awake`: sin contar los móviles en segundo plano. */
  _othersHere(awake = false) {
    for (const p of this.peerToPlayer.keys()) if (p !== this.myPeer && p !== this.hostPeer && !this.gone.has(p) && !(awake && this.ocultos.has(p))) return true;
    return false;
  }

  /** Siguiente anfitrión: el primero de la sucesión que siga en la sala (puedo ser yo). */
  _successor() {
    const here = (p) => !this.gone.has(p) && p !== this.hostPeer;
    // (si nadie de los que quedan puede llevarla, el primero de ellos; y si no queda nadie, yo)
    const can = this.succession.filter((p) => here(p) && !this.nohost.has(p));
    // Entre los que pueden, quien mejor está (un PC antes que un móvil, y con
    // buena red); a igualdad, el orden de la sucesión. Lo dice cada uno de sí
    // mismo en sus huellas, así todos eligen al mismo
    const awake = can.filter((p) => !this.ocultos.has(p));
    const apto = (p) => this.aptos.get(p) || 0;
    if (awake.length) return awake.reduce((a, b) => (apto(b) < apto(a) ? b : a));
    return can[0] || this.succession.find(here) || this.myPeer;
  }

  /** ¿Hay otro jugador, además de mí, que pueda llevar la partida? */
  _alt() {
    return this.succession.some((p) => p !== this.myPeer && p !== this.hostPeer && !this.gone.has(p) && !this.nohost.has(p) && !this.ocultos.has(p));
  }

  /** No puedo llevar la partida: lo digo y dejo de contar para el relevo. */
  _decline() {
    this.nohost.add(this.myPeer);
    this.room.emit('adios', { r: this.ronda, motivo: 'cedo' }).catch(() => {});
  }

  _hostLost(reason, top = null) {
    if (this.game.phase === 'ended' || this.dropped) return;
    const old = this.hostPeer;
    // Me tocaría a mí, pero voy muy atrás y hay otro que puede: lo cedo
    if (this._successor() === this.myPeer && !this.nohost.has(this.myPeer) && this._behind() && this._alt()) this._decline();
    const next = this._successor();
    if (!next) {
      this.hostGone = true;
      this.hostGoneReason = reason;
      this.onHostLeft?.(reason);
      return;
    }
    const me = next === this.myPeer;
    // Si mi partida puede no ser ya la de los demás, no soy yo quien debe seguirla
    if (me && this.suspect) {
      this._dropOut('relevo');
      return;
    }
    this.hostPeer = next;
    this.hostHashes?.clear();
    this.status = reason === 'cedo' ? '' : me ? 'El anfitrión se ha ido: tomas el relevo…' : 'El anfitrión se ha ido: otro jugador toma el relevo…';
    this.onHostChange?.({ reason, old, next, me, done: false });
    if (me) this._beginTakeover(reason, old, top);
    else {
      this.lastAdvance = this.now();
      this.expecting = this.now();
      this.waitingFor = reason === 'abandono' ? null : { old, cedido: reason === 'cedo' };
      const early = this._early;
      this._early = null;
      if (early && String(early.m.peer) === next && this.now() - early.at < TAKEOVER_MAX_MS) this._onRelevo(early.m);
    }
  }

  /** Nuevo anfitrión: pide a todos los turnos que le falten y por cuál van. */
  _beginTakeover(reason, old = null, top = null) {
    this.waitingFor = null;
    this.expecting = 0;
    this._contig = this.game.ticks;
    this.takeover = { at: this.now(), moved: this.now(), asked: 0, term: this.term + 1, acks: new Map(), grace: reason === 'conexion', reason, old, top: reason === 'cedo' ? top : null };
    this._askRelevo();
  }

  _askRelevo() {
    const tk = this.takeover;
    tk.asked = this.now();
    // (desde el primer turno que me falta: lo ya recibido no se vuelve a pedir)
    if (this._contig < this.game.ticks) this._contig = this.game.ticks;
    while (this.turns.has(this._contig + 1)) this._contig++;
    this.room.emit('relevo', { r: this.ronda, from: this._contig + 1, e: tk.term }).catch(() => {});
  }

  /**
   * `peer` dice mandar con el mandato `e` (lo dice al pedir el relevo, al
   * anunciarse y en cada turno). Si gana a quien sigo —o a mí, si mando o
   * estaba tomando el relevo— y el puesto está libre (`_vacant`), paso a
   * seguirle. Devuelve si es a quien sigo.
   */
  _claim(peer, e) {
    // (sin mandato solo manda el primer anfitrión)
    if (!Number.isInteger(e) || e < (peer === this.succession[0] ? 0 : 1) || peer === this.myPeer || !this.peerToPlayer.has(peer) || this.dropped) return false;
    const mine = this.isHost || !!this.takeover;
    const e0 = this.takeover ? this.takeover.term : this.term;
    const p0 = mine ? this.myPeer : this.hostPeer;
    if (!mine && peer === p0 && e === e0) {
      this.expecting = 0;
      this._heardHost();
      return true;
    }
    if (e > e0 + TERM_JUMP) return false;
    if (e < e0) {
      // Un mandato anterior solo vale si a quien sigo ya no se le oye mandar:
      // pidió el relevo y luego cedió (y yo me quedé esperándole)
      if (mine || peer === p0 || this.now() - this.hostSign <= HOST_SILENT_MS) return false;
      const from = this._shared(e);
      this._follow(peer, e);
      this._forkCheck(e, from);
      return true;
    }
    if (e === e0) {
      // Mismo mandato: quien va antes en la sucesión (salvo que a quien sigo ya lo dé por ido)
      const a = this.succession.indexOf(peer);
      const b = this.succession.indexOf(p0);
      const holderGone = !mine && (p0 == null || this.gone.has(p0));
      if (!holderGone && !((a < 0 ? Infinity : a) < (b < 0 ? Infinity : b))) return false;
    }
    if ((mine || peer !== p0) && !this._vacant(peer, e)) return false;
    this._follow(peer, e);
    return true;
  }

  /** Quien sigo ha dado señales de mandar ahora mismo. */
  _heardHost() {
    this.hostSign = this.now();
    this.hostSeen = true;
  }

  /** Un invitado dice a quién sigue (`q`, con sus huellas; sin él, al primer anfitrión): así se sabe a quién sigue la mayoría. */
  _noteFollow(m) {
    const d = m.data;
    if (m.isMe || !d || d.host) return;
    const peer = String(m.peer);
    this.follows.set(peer, Number.isInteger(d.q) ? d.q : 0);
    if (this.peerToPlayer.has(peer)) {
      this.aptos.set(peer, Number.isInteger(d.s) ? d.s : 0);
      if (d.s === APTO_OCULTO) this.ocultos.add(peer);
      else this.ocultos.delete(peer);
    }
    // Quien yo creía que mandaba dice que sigue a otro
    if (!this.isHost && !this.takeover && peer === this.hostPeer && this.now() - this.hostSince > 1000) this.hostSign = -Infinity;
  }

  /** Último turno que seguro comparto con quien manda con el mandato `e` (desde ahí, lo que jugué fue con otros). */
  _shared(e) {
    let t = this.game.ticks;
    for (const [term, f] of this.forks) if (term >= e) t = Math.min(t, f);
    return t;
  }

  /** ¿Sigue a `host` la mayoría de los demás? (sin contarme a mí ni a `peer`, el que lo discute) */
  _backed(host, peer) {
    const q = this.succession.indexOf(host);
    let all = 0;
    let n = 0;
    for (const p of this.peerToPlayer.keys()) {
      if (p === this.myPeer || p === peer || this.gone.has(p)) continue;
      all++;
      if (this.follows.get(p) === q) n++;
    }
    return n * 2 > all;
  }

  /** ¿He estado cortado hace poco? (entonces los demás han podido seguir con otro) */
  _wasCut() {
    const now = this.now();
    return now - this.cutAt < CUT_MEMORY_MS || now - this.lastUpdate > HOST_SILENT_MS;
  }

  /**
   * ¿Puede `peer` pasar a mandar con el mandato `e`? Solo si no hay nadie
   * mandando de verdad: antes bastaba con decirlo, y un invitado con el juego
   * manipulado se quedaba la partida y decidía las órdenes de todos.
   */
  _vacant(peer, e) {
    if (this.takeover) return true;
    const now = this.now();
    // Dos se han proclamado a la vez y se acaban de oír
    if (e === this.term && now - this.hostSince < CONTEST_MS) return true;
    if (this.isHost) {
      if (this.ceding) return true;
      // (tras un corte breve, si no hay nadie más a quien mirar, se le cree)
      const alone = ![...this.peerToPlayer.keys()].some((p) => p !== this.myPeer && p !== peer && !this.gone.has(p));
      return this._wasCut() || (alone && now - this.briefCutAt < CUT_MEMORY_MS) || this._backed(peer, peer);
    }
    const h = this.hostPeer;
    if (h == null || h === this.myPeer || this.gone.has(h) || this.expecting || this.waitingFor) return true;
    const silent = now - this.hostSign;
    if (this.hostSeen ? silent > HOST_SILENT_MS : this.reentry && silent > REENTRY_SILENT_MS) return true;
    return this._backed(peer, peer);
  }

  /** ¿Ha desaparecido el anfitrión? (nada suyo en HOST_LOST_MS, y mi conexión bien todo ese rato) */
  _hostVanished(now, offline) {
    if (typeof this.room.silence !== 'function' || typeof this.room.link !== 'function') return false;
    if (offline || this.room.link() > LINK_OK_MS) this.linkBad = now;
    if (this.expecting || this.waitingFor || this.recovering || this.hostPeer == null || this.gone.has(this.hostPeer)) return false;
    return this.room.silence(this.hostPeer) > HOST_LOST_MS && now - this.linkBad > HOST_LOST_MS;
  }

  /** Paso a seguir a `peer`, que manda con el mandato `e`. */
  _follow(peer, e, { back = false } = {}) {
    const wasHost = this.isHost;
    const cedido = !!this.ceding;
    const old = this.hostPeer;
    this.takeover = null;
    if (wasHost) this._stepDown();
    if (old && old !== peer && old !== this.myPeer) this.gone.add(old);
    this.hostPeer = peer;
    this.gone.delete(peer);
    for (const term of [...this.forks.keys()]) if (term >= e) this.forks.delete(term);
    this.term = e;
    this.hostSince = this.now();
    this._heardHost();
    this.adopted = { e, at: this.game.ticks };
    this.waitingFor = null;
    this.expecting = 0;
    this.verify = null;
    // Lo recibido del anterior sin jugar se suelta: lo que valga lo reenvía el nuevo
    this.turns.clear();
    this._sealGen++;
    this._contig = this.game.ticks;
    this.hostTop = 0;
    this.hostHashes.clear();
    this.lastAdvance = this.now();
    if (back) {
      this.status = 'El anfitrión sigue en la partida: sincronizando…';
      this.onHostChange?.({ next: peer, me: false, done: true, back: true });
    } else if (old !== peer) {
      this.status = wasHost ? 'Otro jugador lleva ahora la partida: sincronizando…' : 'El anfitrión se ha ido: otro jugador toma el relevo…';
      this.onHostChange?.({ reason: 'conexion', old, next: peer, me: false, done: false, relieved: wasHost, cedido });
    }
  }

  /**
   * `peer` contesta a mi mandato (`no`) que no: que sigue mandando él. Le doy
   * la razón, y vuelvo de invitado, si di por perdido al anfitrión y es él
   * mismo quien contesta, o si ya mando pero estuve cortado o los demás no me
   * siguen. A un anfitrión con la partida detrás no le hace ceder nadie.
   */
  _refused(peer, { e, no, t }) {
    const tk = this.takeover;
    if ((!tk && !this.isHost) || !this.peerToPlayer.has(peer) || this.quit.has(peer)) return false;
    const term = tk ? tk.term : this.term;
    if (!term || no !== term || !Number.isInteger(e) || e < 0 || e > term) return false;
    if (tk ? peer !== tk.old : !this._wasCut() && this._backed(this.myPeer, peer)) return false;
    // Lo que jugué mandando yo puede no ser lo suyo: se compara desde ahí
    let from = this._shared(e);
    if (e > 0 && Number.isInteger(t)) from = Math.min(from, t);
    this._follow(peer, e, { back: true });
    this._forkCheck(e, from);
    return true;
  }

  /** Dejo de ser el anfitrión (otro ha tomado el relevo): sigo como invitado desde mi turno. */
  _stepDown() {
    this._finishPartial(Infinity);
    this._stopTicker?.();
    this._stopTicker = null;
    for (const u of this._hostUnsubs) u();
    this._hostUnsubs = [];
    const mine = this.queue.filter((it) => slotOf(it.u) === this.mySlot);
    this.isHost = false;
    this.ceding = null;
    this.queue = [];
    this.batch = [];
    this.pending = new Map();
    this.waiting = new Set();
    this.waitStart = null;
    this.holdUntil = 0;
    this._initGuest();
    // Mis órdenes que aún no habían entrado en un turno van al nuevo anfitrión
    for (const it of mine) {
      const { playerId, u, ...intent } = it;
      this.outbox.set(u, { intent, sentAt: -Infinity });
    }
  }

  /** El turno `f` desde el que manda el nuevo anfitrión: si yo iba por delante, mis últimos turnos pueden no ser los suyos. */
  _forkCheck(e, f) {
    const a = this.adopted;
    if (!a || a.e !== e || !Number.isInteger(f)) return;
    this.adopted = null;
    if (e > 0) this.forks.set(e, f);
    if (a.at <= f) return;
    this.suspect = true;
    this.verify = { next: f + 1, to: a.at };
  }

  /**
   * Compara mis turnos dudosos con los del anfitrión (`list`, tal como llegan:
   * `[turno, órdenes]` o `[turno, cuántos sin órdenes]`), en orden. Si todos
   * coinciden, mi partida es la suya; si alguno no, ya no hay forma de seguir.
   */
  _verifyTurns(list) {
    const v = this.verify;
    for (const entry of list) {
      if (!Array.isArray(entry) || !Number.isInteger(entry[0])) continue;
      const run = Number.isInteger(entry[1]);
      const end = run ? entry[0] + entry[1] - 1 : entry[0];
      if (!run && !Array.isArray(entry[1])) continue;
      while (v.next >= entry[0] && v.next <= end && v.next <= v.to) {
        const mine = this.history.get(v.next) || NO_INTENTS;
        const theirs = run ? NO_INTENTS : entry[1];
        if (JSON.stringify(mine) !== JSON.stringify(theirs)) {
          this._dropOut('relevo');
          return;
        }
        v.next++;
      }
    }
    if (v.next > v.to) {
      this.verify = null;
      this.suspect = false;
    }
  }

  /** La partida siguió sin mí y ya no puedo alcanzarla: se dice claro y se sale. */
  _dropOut(why) {
    if (this.dropped || this._fotoMala()) return;
    this.dropped = true;
    this.takeover = null;
    if (this.isHost) this._stepDown();
    this.hostGone = true;
    this.hostGoneReason = why;
    this.status = '';
    // Los demás dejan de contar conmigo (para el relevo)
    this.room.emit('adios', { r: this.ronda, motivo: 'fuera' }).catch(() => {});
    if (this.onDropped) this.onDropped(why);
    else this.onHostLeft?.('conexion');
  }

  /** Guarda las órdenes de un turno jugado (los turnos sin órdenes no ocupan). */
  _remember(t, intents) {
    if (!intents || !intents.length) return;
    this.history.set(t, intents);
    this.histN += intents.length;
    if (this.histN <= HISTORY_MAX) return;
    for (const [k, list] of this.history) {
      this.history.delete(k);
      this.histN -= list.length;
      this.histFrom = k + 1;
      if (this.histN <= HISTORY_MAX * 0.9) break;
    }
  }

  /**
   * Turnos jugados de `from` a `to` para un mensaje de `base` bytes: los que
   * tuvieron órdenes como `[turno, órdenes]` y los tramos sin ellas juntos
   * como `[turno, cuántos]`. Devuelve { turns, next } (el primero que no cupo).
   */
  _pack(from, to, base) {
    const turns = [];
    let bytes = base;
    let t = from;
    while (t <= to && turns.length < RESEND_MAX_TURNS) {
      const list = this.history.get(t);
      let entry;
      let span = 1;
      if (list) entry = [t, list];
      else {
        while (t + span <= to && span < MAX_RUN && !this.history.has(t + span)) span++;
        entry = [t, span];
      }
      const size = utf8Bytes(JSON.stringify(entry)) + 1;
      if (bytes + size > MAX_MSG_BYTES) break;
      turns.push(entry);
      bytes += size;
      t += span;
    }
    return { turns, next: t };
  }

  /** Alguien toma el relevo: se le da lo que se tenga a partir de `from`, y por qué turno voy. */
  _onRelevo(m) {
    const d = m.data || {};
    const from = d.from;
    if (m.isMe || m.peer === this.myPeer || !Number.isInteger(from) || from < 1 || this.dropped) return;
    const peer = String(m.peer);
    if (!this.peerToPlayer.has(peer)) return;
    if (!this.isHost) this._finishPartial(Infinity);
    // Lo recibido sin jugar se suelta al seguirle: antes se aparta para dárselo
    const buffered = this.isHost ? [] : [...this.turns].filter(([t]) => t > this.game.ticks && t >= from).sort((a, b) => a[0] - b[0]);
    if (!this._claim(peer, d.e)) {
      // No le sigo (mando yo, o sigo a otro que va antes): que lo sepa
      if (this.isHost) this._announce(false, d.e);
      // (o su petición ha llegado antes que la despedida del anfitrión: se le contesta en cuanto llegue)
      else this._early = { m, at: this.now() };
      return;
    }
    // (si mi partida puede no ser ya la de todos, no se la doy a nadie)
    if (this.suspect) return;
    const top = this.game.ticks;
    const head = { r: this.ronda, turns: [], relevo: 1, top };
    const base = wireBytes('turn', head);
    const send = (turns) => this.room.emit('turn', { ...head, turns }).catch(() => {});
    let sent = 0;
    for (let t = Math.max(from, this.histFrom); t <= top && sent < 60; ) {
      const { turns, next } = this._pack(t, top, base);
      if (!turns.length) break;
      send(turns);
      sent++;
      t = next;
    }
    let turns = [];
    let bytes = base;
    for (const entry of buffered) {
      const size = utf8Bytes(JSON.stringify(entry)) + 1;
      if (turns.length && (bytes + size > MAX_MSG_BYTES || turns.length >= RESEND_MAX_TURNS)) {
        send(turns);
        sent++;
        turns = [];
        bytes = base;
      }
      turns.push(entry);
      bytes += size;
    }
    // (aunque no haya nada que dar, la respuesta lleva por dónde voy: es el acuse)
    if (turns.length || !sent) send(turns);
  }

  /** Un jugador anuncia que ya es el anfitrión (mandato `e`, desde el turno `t`). */
  _onNewHost(m) {
    if (m.isMe || m.peer === this.myPeer || this.dropped) return;
    const peer = String(m.peer);
    const d = m.data || {};
    if (!this._claim(peer, d.e)) {
      if (!this._refused(peer, d) && this.isHost) this._announce(false, d.e);
      return;
    }
    this._forkCheck(d.e, d.t);
    this.lastAdvance = this.now();
    if (this.status.startsWith('El anfitrión se ha ido')) this.status = '';
    const key = `${d.e}|${peer}`;
    if (this._hostTold !== key) {
      this._hostTold = key;
      this.onHostChange?.({ next: peer, me: false, done: true });
    }
  }

  /**
   * Soy el anfitrión: lo anuncio (al tomar el relevo, y a quien no se haya
   * enterado). `no`: el mandato de otro que rechazo porque sigo aquí.
   */
  _announce(force = false, no = null) {
    const now = this.now();
    if (!force && now - this._announced < 500) return;
    this._announced = now;
    const msg = { r: this.ronda, t: this.fork, e: this.term };
    if (Number.isInteger(no) && no > 0) msg.no = no;
    this.room.emit('anfitrion', msg).catch(() => {});
  }

  /** Sin turnos que dar (esperando a que carguen, o en el parón del parte): que se sepa que sigo aquí. */
  _pulse(now) {
    if (now - this._pulsed < PULSE_MS) return;
    this._pulsed = now;
    const head = this._turnHead({ top: this._doneTicks() });
    if (typeof document !== 'undefined' && document.hidden) head.bg = 1;
    this.room.emit('turn', head).catch(() => {});
  }

  /** Fin del relevo: juega lo recogido y sigue como anfitrión. */
  _becomeHost() {
    const tk = this.takeover;
    this._finishPartial(Infinity);
    while (this.turns.has(this.game.ticks + 1)) {
      if (!this._playNext(Infinity)) this._finishPartial(Infinity);
    }
    this.takeover = null;
    this.isHost = true;
    this.term = tk.term;
    this.fork = this.game.ticks;
    this.forks.set(this.term, this.fork);
    this.hostSince = this.now();
    // Quien me ha dado sus turnos me sigue
    for (const p of tk.acks.keys()) this.follows.set(p, this.succession.indexOf(this.myPeer));
    this.adopted = null;
    this.waitingFor = null;
    clearInterval(this._loadTimer);
    this._initHost(false);
    // (si quien cedió llegó más lejos de lo que he podido reunir, con las mismas cautelas que tras un corte)
    this.holdUntil = tk.grace || this.fork < (tk.top || 0) ? this.fork + GRACE_TICKS : 0;
    // Lo ya aplicado no se repite (los demás reenvían lo que no vieron confirmado)
    for (const list of this.history.values()) for (const it of list) if (it && typeof it.u === 'string') this.seen.add(it.u);
    // Mis órdenes sin confirmar, a la cola
    for (const [u, e] of this.outbox) {
      if (this.seen.has(u)) continue;
      this.seen.add(u);
      this.queue.push({ ...e.intent, playerId: this.myPlayerId, u });
    }
    this.outbox.clear();
    this.turns.clear();
    this._sealGen++;
    this.status = '';
    this._announce(true);
    this.onHostChange?.({ next: this.myPeer, me: true, done: true, reason: tk.reason });
  }

  /** Acción del jugador local. */
  localIntent(intent) {
    const clean = cleanIntent(intent);
    // (repitiendo la partida tras volver a entrar, lo que se ve es el pasado: aún no se manda nada)
    if (!clean || this.recovering) return;
    let u = `${this.mySlot}.${this.sid}.${++this.counter}`;
    if (clean.type === 'surrender' && this.sealedRoom) {
      const seal = this._mySeal;
      if (!seal) {
        // (recién entrado: el sello tarda un instante)
        if (!this._sealWait) this._sealWait = this._sealReady.then(() => this._mySeal && this.localIntent(intent));
        return;
      }
      u = seal.u;
      clean.pk = seal.pk;
      clean.s = seal.s;
      this.seals.set(`${u}|${seal.pk}|${seal.s}`, true);
    }
    if (this.isHost) {
      this.queue.push({ ...clean, playerId: this.myPlayerId, u });
    } else {
      this.outbox.set(u, { intent: clean, sentAt: this.now() });
      this.room.emit('intent', { r: this.ronda, u, i: clean }).catch(() => {});
    }
  }

  /** ¿Es de esta ronda? (los mensajes sin ronda son de la 1) */
  _mine(m) {
    if (!m || ((m.data && m.data.r) || 1) !== this.ronda) return false;
    // (quien manda algo sigue aquí, aunque se le hubiera dado por ido)
    if (this.gone.size && !m.isMe && m.topic !== 'adios') this._peerBack(m.peer);
    return true;
  }

  /** Anfitrión: avisa a todos de que deja la partida (la interrupción se ve al momento y con su motivo). */
  announceLeave(motivo = 'abandono') {
    if (!this.isHost) return;
    this._flush();
    this.room.emit('adios', { r: this.ronda, motivo }).catch(() => {});
  }

  // ---- anfitrión

  _onIntent(m) {
    // El remitente no sale de los datos: lo pone la plataforma (en Claude) o lo garantiza su firma (net.js)
    const pid = this.peerToPlayer.get(m.peer);
    const d = m.data;
    if (!pid || !d || typeof d.u !== 'string' || d.u.length > 24 || this.seen.has(d.u)) return;
    const intent = cleanIntent(d.i);
    if (!intent) return;
    // Cola por emisor acotada (DEV06): si alguien manda de más, lo que sobra no
    // se acepta todavía (sin marcarlo como visto: su cliente lo reintenta)
    const sender = slotOf(d.u);
    // La clave lleva el puesto de quien manda: con la de otro puesto no vale
    // (antes, mandando órdenes con las claves de un rival se anulaban las suyas)
    if (this.peerToSlot && this.peerToSlot.get(m.peer) !== sender) return;
    const seal = this._sealed({ ...intent, playerId: pid, u: d.u });
    if (seal === false) return;
    if (seal === undefined) {
      this._checkSeals([{ ...intent, playerId: pid, u: d.u }], () => this.isHost && this._onIntent(m));
      return;
    }
    const pending = this.pending.get(sender) || 0;
    if (pending >= MAX_SENDER_QUEUE) return;
    this.pending.set(sender, pending + 1);
    this.seen.add(d.u);
    this.queue.push({ ...intent, playerId: pid, u: d.u });
  }

  /**
   * Órdenes de este turno (DEV06): por orden de llegada, como mucho
   * MAX_SENDER_TICK de cada emisor y MAX_TICK_INTENTS en total, sin pasar de
   * MAX_TICK_BYTES (así el turno cabe en un mensaje). Lo demás espera al
   * siguiente turno: ni una cola larga ni un solo cliente se quedan con todo.
   */
  _takeIntents() {
    // Tras un relevo por corte, o sin oír a nadie: las órdenes esperan en la cola
    if (this.game.ticks < this.holdUntil || this._hold) return [];
    const out = [];
    const rest = [];
    const per = new Map();
    let bytes = 0;
    for (const it of this.queue) {
      const sender = slotOf(it.u);
      const n = per.get(sender) || 0;
      const size = utf8Bytes(JSON.stringify(it)) + 1;
      if (out.length >= MAX_TICK_INTENTS || n >= MAX_SENDER_TICK || bytes + size > MAX_TICK_BYTES) {
        rest.push(it);
        continue;
      }
      per.set(sender, n + 1);
      bytes += size;
      out.push(it);
      const left = (this.pending.get(sender) || 1) - 1;
      if (left > 0) this.pending.set(sender, left);
      else this.pending.delete(sender);
    }
    this.queue = rest;
    return out;
  }

  _onResend(m) {
    const from = m.data && m.data.from;
    if (!Number.isInteger(from) || from < 1 || m.isMe) return;
    const now = this.now();
    if (now - (this.lastResend.get(m.peer) ?? -Infinity) < 250) return;
    this.lastResend.set(m.peer, now);
    if (from < this.histFrom) {
      // Pide turnos que ya no se guardan (lleva demasiado fuera): se le dice,
      // en vez de dejarle esperando para siempre
      this.room.emit('tarde', { r: this.ronda, p: String(m.peer), from: this.histFrom }).catch(() => {});
      return;
    }
    // Solo turnos terminados (con uno a medias, su lista aún no está en el historial);
    // `top`: por dónde voy, para que sepa cuánto le falta y siga pidiendo
    const done = this._doneTicks();
    const head = this._turnHead({ top: done });
    const { turns } = this._pack(from, done, wireBytes('turn', head));
    if (turns.length) this.room.emit('turn', { ...head, turns }).catch(() => {});
  }

  /** Cabecera de un mensaje de turnos: la ronda y, tras un relevo, el mandato y desde qué turno manda. */
  _turnHead(extra = null) {
    const head = { r: this.ronda, turns: [] };
    if (this.term) {
      head.e = this.term;
      head.f = this.fork;
    }
    return extra ? Object.assign(head, extra) : head;
  }

  _onHash(m) {
    const d = m.data;
    if (m.isMe || !d || d.host || !Number.isInteger(d.t)) return;
    const mine = this.hashes.get(d.t);
    if (mine === undefined) return;
    if (mine === d.h) {
      // (ha vuelto repitiendo la partida: ya va como todos)
      if (this._desfasado === m.peer && this.status === AVISO_DESFASE) this.status = '';
    } else {
      this.status = AVISO_DESFASE;
      this._desfasado = m.peer;
      if (!this._desyncTold) {
        this._desyncTold = true;
        this.onDesync?.('invitado');
      }
    }
  }

  /** Turnos terminados (sin contar uno a medias). */
  _doneTicks() {
    return this.game.midTick ? this.game.ticks - 1 : this.game.ticks;
  }

  /** Sigue el turno a medias hasta `deadline`. Devuelve si ya no queda ninguno. */
  _finishPartial(deadline) {
    const p = this._partial;
    if (!p) return true;
    if (!this.game.tickPart(deadline)) return false;
    this._partial = null;
    if (this.isHost) this._hostAfter(p.intents);
    else this._guestAfter();
    return true;
  }

  /**
   * Plazo de la llamada (performance.now()): sin reparto, ninguno. Con la
   * pestaña oculta tampoco: no hay nada que dibujar, y el navegador espacia
   * los temporizadores (a veces a uno por segundo); con turnos troceados, el
   * anfitrión en segundo plano se quedaría muy por detrás.
   */
  _deadline(ms) {
    if (!this.slice || !ms || (typeof document !== 'undefined' && document.hidden)) return Infinity;
    return performance.now() + ms;
  }

  /** Un turno del anfitrión (o su principio, si no cabe antes de `deadline`). Devuelve si ha terminado. */
  _hostStep(deadline = Infinity) {
    const intents = this._takeIntents();
    for (const it of intents) this._play(it);
    if (!this.game.tickPart(deadline)) {
      this._partial = { intents };
      return false;
    }
    this._hostAfter(intents);
    return true;
  }

  /** Tras el turno del anfitrión: historial, hash y envío. */
  _hostAfter(intents) {
    const t = this.game.ticks;
    this._remember(t, intents);
    const kind = hashKind(t);
    if (kind) {
      const h = stateHash(this.game, kind === 'light');
      this.hashes.set(t, h);
      if (this.hashes.size > 240) this.hashes.delete(t - HASH_LIGHT_EVERY * 240);
      // También a los invitados: cada uno comprueba si sigue sincronizado
      this.room.emit('hash', { r: this.ronda, t, h, host: true }).catch(() => {});
    }
    const entry = [t, intents];
    // El turno, con su envoltura, en bytes UTF-8 (DEV06)
    if (this.batch.length && wireBytes('turn', this._turnHead({ turns: [...this.batch, entry], bg: 1 })) > MAX_MSG_BYTES) this._flush();
    this.batch.push(entry);
    // (con órdenes sale ya: que se vean cuanto antes)
    if (this.batch.length >= TURN_TICKS || intents.length) this._flush();
  }

  _flush() {
    if (!this.batch.length) return;
    // bg: la pestaña del anfitrión está en segundo plano (los invitados lo avisan)
    const bg = typeof document !== 'undefined' && document.hidden ? 1 : 0;
    const head = this._turnHead(bg ? { turns: this.batch, bg } : { turns: this.batch });
    const first = this.batch[0][0];
    const again = this._pack(Math.max(1, this.histFrom, first - REPEAT_TICKS), first - 1, Math.max(wireBytes('turn', head), MAX_MSG_BYTES - REPEAT_BYTES)).turns;
    head.turns = [...again, ...this.batch];
    this.room.emit('turn', head).catch(() => {});
    this.batch = [];
  }

  // ---- invitado

  _onTurn(m) {
    const d = m.data;
    if (m.isMe || m.peer === this.myPeer || !d || !Array.isArray(d.turns) || this.dropped) return;
    const peer = String(m.peer);
    if (d.relevo) {
      // Respuestas a un relevo: solo le valen a quien lo está tomando, y solo
      // de jugadores de la partida. `top`: por dónde va quien responde (su acuse)
      const tk = this.takeover;
      if (!tk || !this.peerToPlayer.has(peer)) return;
      this._store(d.turns);
      if (Number.isInteger(d.top)) tk.acks.set(peer, Math.max(tk.acks.get(peer) || 0, d.top));
      return;
    }
    const e = Number.isInteger(d.e) ? d.e : 0;
    // Los últimos turnos de quien ha cedido el mando, que llegan tras su aviso:
    // valen, pero no se vuelve con él
    const w0 = this.waitingFor;
    const tk0 = this.takeover;
    if ((w0?.cedido && w0.old === peer) || (tk0 && tk0.top !== null && tk0.old === peer)) {
      if (e <= this.term) {
        this._store(d.turns);
        return;
      }
    }
    if (e > 0) {
      // Un turno con mandato dice quién manda: si gana a quien sigo, paso a
      // seguirle (y si el anfitrión era yo —volví de un corte y ya había
      // relevo—, cedo: antes seguía con mi partida a solas)
      if (!this._claim(peer, e)) {
        if (this.isHost) this._announce(false, e);
        return;
      }
      this._forkCheck(e, d.f);
    } else if (this.isHost || this.takeover || this.term !== 0) {
      // Turnos del primer anfitrión cuando ya ha habido relevo: que se entere
      // (o le sigo, si ya no se oye mandar a nadie más)
      if (this.isHost && this.term > 0 && this.peerToPlayer.has(peer)) this._announce();
      if (!this._claim(peer, 0)) return;
    } else if (peer !== this.hostPeer) {
      // ¿Di por perdido al anfitrión y sigue ahí? Si nadie ha tomado el relevo aún, sigo con él
      const w = this.waitingFor;
      if (!w || w.old !== peer) return;
      this.hostPeer = peer;
      this.gone.delete(peer);
      this.waitingFor = null;
      this.expecting = 0;
      if (this.status.startsWith('El anfitrión se ha ido')) this.status = '';
      this.onHostChange?.({ next: peer, me: false, done: true, back: true });
    }
    this._heardHost();
    this.hostBackground = !!d.bg;
    if (Number.isInteger(d.top) && d.top > this.hostTop) this.hostTop = d.top;
    if (this.verify) this._verifyTurns(d.turns);
    if (!this.dropped) this._store(d.turns);
  }

  /** Guarda turnos recibidos: `[turno, órdenes]` o, para un tramo sin órdenes, `[turno, cuántos]`. */
  _store(list) {
    const ticks = this.game.ticks;
    for (const entry of list) {
      if (!Array.isArray(entry) || !Number.isInteger(entry[0])) continue;
      const t0 = entry[0];
      if (Array.isArray(entry[1])) {
        if (t0 > this.hostTop) this.hostTop = t0;
        // (un turno de verdad nunca lleva más de MAX_TICK_INTENTS órdenes)
        if (t0 <= ticks || t0 > ticks + MAX_AHEAD || this.turns.has(t0) || entry[1].length > MAX_TICK_INTENTS) continue;
        // Lleva una rendición por comprobar: el turno espera un instante a su firma
        if (entry[1].some((it) => this._sealed(it) === undefined)) this._checkSeals(entry[1], () => this._store([entry]));
        else this.turns.set(t0, entry[1]);
      } else if (Number.isInteger(entry[1]) && entry[1] > 0 && entry[1] <= MAX_RUN) {
        const end = Math.min(t0 + entry[1] - 1, ticks + MAX_AHEAD);
        for (let t = Math.max(t0, ticks + 1); t <= end; t++) if (!this.turns.has(t)) this.turns.set(t, NO_INTENTS);
        if (end > this.hostTop) this.hostTop = end;
      }
    }
  }

  /** El anfitrión ya no guarda los turnos que me faltan: no hay forma de alcanzar la partida. */
  _onTooLate(m) {
    if (this.isHost || this.takeover || !m.data || m.data.p !== this.myPeer || String(m.peer) !== this.hostPeer) return;
    this._dropOut('tarde');
  }

  /** Una orden del turno, a la partida (sin su sello; una rendición sin sello válido no se aplica). */
  _play(raw) {
    const clean = cleanIntent(raw);
    if (!clean || !Number.isInteger(raw.playerId) || this._sealed(raw) !== true) return;
    delete clean.pk;
    delete clean.s;
    this.game.queueIntent({ ...clean, playerId: raw.playerId, by: slotOf(raw.u) });
  }

  _guestStep(intents, deadline = Infinity) {
    this._lastIntents = intents;
    for (const raw of intents) {
      this._play(raw);
      if (raw && typeof raw.u === 'string') this.outbox.delete(raw.u);
    }
    if (!this.game.tickPart(deadline)) {
      this._partial = {};
      return false;
    }
    this._guestAfter();
    return true;
  }

  /** Tras el turno del invitado: su hash y la comparación con el del anfitrión. */
  _guestAfter() {
    const t = this.game.ticks;
    // Lo jugado se guarda (por si hay que dárselo a un nuevo anfitrión)
    this._remember(t, this._lastIntents);
    const kind = hashKind(t);
    if (kind) {
      const h = stateHash(this.game, kind === 'light');
      const s = this._apto();
      if (this.myPeer != null) this.aptos.set(this.myPeer, s);
      // (repitiendo una partida larga, los de turnos viejos no se mandan: el
      // anfitrión ya no guarda los suyos y serían cientos de mensajes seguidos)
      // `q`: a quién sigo tras un relevo (ver _backed)
      if (t > this.hostTop - HASH_LIGHT_EVERY * 200) {
        const msg = { r: this.ronda, t, h };
        if (this.term) msg.q = this.succession.indexOf(this.hostPeer);
        if (s) msg.s = s; // cómo estoy para llevar la partida (ver _successor)
        this.room.emit('hash', msg).catch(() => {});
      }
      this.myHashes.set(t, h);
      if (this.myHashes.size > 240) this.myHashes.delete(t - HASH_LIGHT_EVERY * 240);
      this._compareHash(t);
    }
  }

  /** Hash del anfitrión para el tick `t`: se compara con el propio en cuanto estén los dos. */
  _onHostHash(m) {
    const d = m.data;
    if (this.isHost || m.peer !== this.hostPeer || !d || !d.host || !Number.isInteger(d.t)) return;
    this._heardHost();
    this.hostHashes.set(d.t, d.h);
    if (this.hostHashes.size > 240) this.hostHashes.delete(d.t - HASH_LIGHT_EVERY * 240);
    this._compareHash(d.t);
  }

  _compareHash(t) {
    const mine = this.myHashes.get(t);
    const host = this.hostHashes.get(t);
    if (mine === undefined || host === undefined || this.desynced || this.dropped) return;
    if (mine === host) {
      this.deFoto = null; // (la foto era buena)
      return;
    }
    if (this._fotoMala()) return;
    if (this.suspect) {
      // Volví de un corte y el relevo siguió desde antes de donde yo iba: no hay forma de reengancharse
      this._dropOut('relevo');
      return;
    }
    this.desynced = true;
    this.onDesync?.('yo');
  }

  // ---- bucle

  /** ¿Se ha cortado nuestra conexión con el servidor? (el canal se reconecta solo) */
  _offline() {
    return typeof this.room.connected === 'function' && !this.room.connected();
  }

  /** Turnos seguidos listos para jugar a partir del siguiente tick. */
  _ready(max = 64) {
    let n = 0;
    while (n < max && this.turns.has(this.game.ticks + 1 + n)) n++;
    return n;
  }

  /** Juega el siguiente turno (o lo empieza, si no cabe antes de `deadline`). Devuelve si ha terminado. */
  _playNext(deadline = Infinity) {
    const t = this.game.ticks + 1;
    const intents = this.turns.get(t);
    this.turns.delete(t);
    return this._guestStep(intents, deadline);
  }

  /**
   * (invitado) ¿Estoy en la marca del parte de guerra, sin más turnos que
   * jugar, y dentro del parón (más un margen)? Apunta cuándo llegué: si me
   * toca tomar el relevo a mitad, sigo el mismo parón en vez de empezar otro.
   */
  _guestBreak(now) {
    const g = this.game;
    if (!g.atBreak() || this.turns.has(g.ticks + 1) || this.hostTop > g.ticks) return false;
    const h = this.breakHold;
    h.holding(g, now);
    return h.tick === g.ticks && now - h.at < h.holdMs + BREAK_MARGIN_MS;
  }

  /**
   * Milisegundos que quedan del parón del parte de guerra visto desde aquí
   * (0 si no se está en uno): lo usa la pantalla del parte. Poniéndose al día
   * (reentrada, relevo o turnos atrasados) se pasa por las marcas sin parar.
   */
  breakLeft() {
    const g = this.game;
    if (g.phase !== 'playing' || this.hostGone || this.dropped || this.recovering || this.takeover) return 0;
    const now = this.now();
    const h = this.breakHold;
    if (this.isHost) return h.left(g, now);
    if (!this._guestBreak(now)) return 0;
    // (pasados los 30 s míos, hasta que llegue el turno del anfitrión: «0»)
    return Math.max(1, h.holdMs - (now - h.at));
  }

  /** Llamar en cada frame: avanza la simulación al ritmo que toque. */
  update() {
    if (this.game.phase === 'ended' || this.hostGone) return;
    const now = this.now();
    const offline = this._offline();
    // Rato sin oír a nadie. Si mando yo, mi conexión va y los que quedan tienen
    // el móvil en segundo plano, es normal: no es un corte
    const asleep = this.isHost && typeof this.room.link === 'function' && this.room.link() <= LINK_OK_MS && !this._othersHere(true);
    const quiet = typeof this.room.quiet === 'function' && !asleep ? this.room.quiet() : 0;
    if (offline || now - this.lastUpdate > HOST_SILENT_MS || quiet > HOST_SILENT_MS) this.cutAt = now;
    if (offline || quiet > PAUSE_QUIET_MS) this.briefCutAt = now;
    if (now - this.lastUpdate > 1000) this.linkBad = now; // (la página ha estado congelada)
    const dt = now - this.lastUpdate;
    this.lastUpdate = now;
    if (this.isHost) {
      if (this.ceding) {
        this._waitCede(now, dt, offline);
        return;
      }
      if (this.waiting.size && now - this.waitStart < LOAD_WAIT_MS) {
        this.last = now;
        this._pulse(now);
        const total = this.peerToPlayer.size - 1;
        this.status = `Sincronizando jugadores (${total - this.waiting.size}/${total})…`;
        return;
      }
      if (this.waitStart !== null) {
        this.waitStart = null;
        this.waiting.clear();
        this.status = '';
      }
      // Aislado (sin conexión, o sin oír a nadie quedando otros en la partida):
      // el anfitrión se para. Antes seguía a solas; si el corte duraba, los
      // demás tomaban el relevo y al volver había dos partidas distintas
      const others = this._othersHere();
      const alone = others && (offline || quiet > PAUSE_QUIET_MS);
      this._hold = others && quiet > HOLD_QUIET_MS;
      if (alone) {
        this.status = offline ? OFFLINE_NOTE : ALONE_NOTE;
        this.last = now;
        if (this._finishPartial(this._deadline(this.slice?.ms))) this._flush();
        return;
      }
      if (this.status === OFFLINE_NOTE || this.status === ALONE_NOTE) this.status = '';
      // Parte de guerra (doc-2.17): en la marca, el anfitrión deja de dar
      // turnos 30 s de reloj. Lo jugado hasta ella sale ya, para que todos
      // lleguen a la marca; los invitados, sin turno siguiente, esperan
      if (this.breakHold.holding(this.game, now)) {
        this.last = now;
        this.acc = 0;
        this._flush();
        this._pulse(now);
        return;
      }
      this.acc += Math.min(1000, now - this.last);
      this.last = now;
      const deadline = this._deadline(this.acc >= 2 * TICK_MS ? this.slice?.behindMs : this.slice?.ms);
      // El turno que quedó a medias va primero (su tiempo ya se descontó)
      const hadPartial = !!this._partial;
      if (!this._finishPartial(deadline)) return;
      let steps = 0;
      // (sin turno a medias, al menos se empieza uno aunque el plazo sea mínimo)
      while (this.acc >= TICK_MS && steps < 10 && !this.breakHold.holding(this.game, now) && (performance.now() < deadline || (!steps && !hadPartial))) {
        this.acc -= TICK_MS;
        steps++;
        if (!this._hostStep(deadline)) break;
      }
      // Al llegar a la marca del parte, el turno sale sin esperar a llenar el mensaje
      if (this.game.atBreak()) this._flush();
      return;
    }
    // Relevo: mientras llegan las respuestas se juega lo que ya se tenga, y se
    // sigue como anfitrión cuando han respondido todos los que quedan y se ha
    // llegado al turno más alto que alguno haya jugado
    if (this.takeover) {
      const tk = this.takeover;
      const deadline = this._deadline(this.slice?.catchupMs);
      const hadPartial = !!this._partial;
      if (!this._finishPartial(deadline)) return;
      let steps = 0;
      while (steps < 60 && this.turns.has(this.game.ticks + 1) && (performance.now() < deadline || (!steps && !hadPartial))) {
        steps++;
        tk.moved = now;
        if (!this._playNext(deadline)) return;
      }
      // Por dónde van los que siguen aquí (lo dicen al responder)
      let top = Math.max(this.game.ticks, tk.top || 0);
      for (const [p, v] of tk.acks) if (v > top && !this.gone.has(p)) top = v;
      const behind = top - this.game.ticks;
      // Voy muy por detrás de los demás y hay otro que puede llevarla: se lo cedo
      if (behind > BEHIND_MAX && !this.nohost.has(this.myPeer) && this._alt()) {
        const reason = tk.reason;
        this.takeover = null;
        this._decline();
        this._hostLost(reason === 'abandono' ? 'abandono' : 'conexion');
        return;
      }
      // (si el anfitrión ha cedido, ya se sabe hasta dónde llegó: no hay que esperar a nadie)
      const pending = tk.top === null && this.succession.some((p) => p !== this.myPeer && !this.gone.has(p) && !tk.acks.has(p));
      // Se sigue como anfitrión con todo lo recibido ya jugado (nunca de golpe
      // al final: en un móvil eran segundos con la pantalla parada) y, salvo
      // que pasen TAKEOVER_MAX_MS sin poder avanzar, no antes de alcanzar a los demás
      const more = this.turns.has(this.game.ticks + 1);
      if (!more && ((!pending && behind <= 0) || now - tk.moved >= TAKEOVER_MAX_MS)) this._becomeHost();
      else if (now - tk.asked >= TAKEOVER_ASK_MS) this._askRelevo();
      return;
    }
    if (this._hostVanished(now, offline)) {
      this._peerLeft(this.hostPeer, 'conexion');
      if (this.takeover || this.dropped) return;
    }
    // Invitado: el turno a medias, primero; si no se acaba, se sigue en la próxima llamada
    const hadPartial = !!this._partial;
    const partialDone = this._finishPartial(this._deadline(this.slice?.ms));
    let steps = 0;
    const ready = partialDone ? this._ready() : 0;
    // Muchos turnos pendientes (tras un corte o con la pestaña en segundo plano): se recuperan de golpe
    if (ready > CATCHUP_TURNS) this.status = this.hostTop - this.game.ticks > 300 ? `Recuperando la partida… ${Math.floor((100 * this.game.ticks) / this.hostTop)} %` : 'Sincronizando partida…';
    // Reentrada: alcanzada la partida, ya soy un jugador más
    if (!this._caught && this.hostTop > 0 && this.hostTop - this.game.ticks <= CATCHUP_TURNS) this._caught = true;
    if (!this.smooth || ready > CATCHUP_TURNS) {
      // Sin suavizado, o muy por detrás: todo lo que haya (hasta 60 por llamada),
      // dejando el colchón para no quedarse sin turnos al momento siguiente
      const keep = this.smooth ? this.buffer : 0;
      // Con reparto, un tope de tiempo por llamada (la pantalla sigue viva mientras se recupera)
      const far = this.recovering && this.slice;
      const deadline = this._deadline(far ? RECOVER_SLICE_MS : this.slice?.catchupMs);
      const max = far ? RECOVER_STEPS : 60;
      const avail = far && partialDone ? this._ready(max + keep) : ready;
      while (steps < max && avail - steps > keep && this.turns.has(this.game.ticks + 1) && (performance.now() < deadline || (!steps && !hadPartial))) {
        steps++;
        if (!this._playNext(deadline)) break;
      }
      this.playAcc = 0;
    } else {
      const dt = Math.min(250, Math.max(0, now - this.playLast));
      if (!ready) this.playAcc = Math.min(TICK_MS, this.playAcc + dt); // el próximo, en cuanto llegue
      else {
        this.playAcc += dt;
        // Llega tras un parón: el colchón que lo habría tapado
        const late = Math.floor((now - this.lastAdvance) / TICK_MS) - 1;
        if (late > 0) {
          this.buffer = Math.min(BUFFER_MAX, Math.max(this.buffer, SMOOTH_BUFFER + late));
          this.bufferAt = now;
        } else if (this.buffer > SMOOTH_BUFFER && now - this.bufferAt > BUFFER_CALM_MS) {
          this.buffer--;
          this.bufferAt = now;
        }
        // A ritmo normal, y algo más deprisa si se acumulan (hasta volver al colchón)
        const every = ready <= this.buffer ? TICK_MS : ready <= this.buffer + 3 ? TICK_MS * 0.9 : TICK_MS * 0.75;
        const deadline = this._deadline(this.playAcc >= 2 * every ? this.slice?.behindMs : this.slice?.ms);
        while (this.playAcc >= every && steps < ready && (performance.now() < deadline || (!steps && !hadPartial))) {
          this.playAcc -= every;
          steps++;
          if (!this._playNext(deadline)) break;
        }
      }
    }
    this.playLast = now;
    // Un turno a medias también es avanzar (no hay que pedir nada ni avisar de espera)
    const progressed = steps > 0 || hadPartial;
    // Parte de guerra: en la marca y sin más turnos, es el parón (el anfitrión
    // no da turnos 30 s): ni se piden reenvíos ni se dice que se le espera
    if (!progressed && this._guestBreak(now)) this.lastAdvance = now;
    if (progressed) {
      this.lastAdvance = now;
      // (mientras se recuperan muchos turnos se sigue viendo «Sincronizando partida…»)
      if (this._ready() <= CATCHUP_TURNS) {
        this.status = this.desynced
          ? 'Te has desincronizado del anfitrión: lo que ves puede no coincidir con los demás'
          : this.hostBackground
            ? 'El anfitrión tiene la partida en segundo plano: puede ir más lenta'
            : '';
      }
    }
    // Falta el siguiente turno pero ya llegan otros posteriores: se ha perdido
    // un mensaje, se pide enseguida. Si no llega nada, se pide pasado un rato.
    // (también si el anfitrión ha dicho que va más lejos de lo que tengo: al
    // recuperar una partida larga se pide el tramo siguiente sin esperar a quedarse sin turnos)
    if (this._contig < this.game.ticks) this._contig = this.game.ticks;
    while (this.turns.has(this._contig + 1)) this._contig++;
    // (y si dudo de mis últimos turnos, se piden desde ahí para compararlos)
    const gap = !!this.verify || this.turns.size > this._contig - this.game.ticks || this.hostTop > this._contig;
    if (gap ? now - this.lastResendAsk > GAP_RESEND_MS : !progressed && now - this.lastAdvance > RESEND_AFTER_MS && now - this.lastResendAsk > 1000) {
      this.lastResendAsk = now;
      this.room.emit('resend', { r: this.ronda, from: this.verify ? this.verify.next : this._contig + 1 }).catch(() => {});
    }
    if (!progressed) {
      if (offline) this.status = OFFLINE_NOTE;
      else if (now - this.lastAdvance > 4000) this.status = 'Esperando al anfitrión…';
      else if (this.status === OFFLINE_NOTE) this.status = '';
    }
    // Quien debía tomar el relevo sigue ahí pero no lo toma (no se enteró, o
    // cedió y su aviso se perdió): pasa el siguiente. Si eran dos a la vez,
    // el mandato decide (ver _claim). Quien ha cedido espera el doble: que
    // lo tome antes otro que sí pueda
    if (this.expecting && !offline && now - this.expecting > SUCCESSOR_WAIT_MS * (this.nohost.has(this.myPeer) ? 2 : 1) && this.hostPeer !== this.myPeer) {
      this.expecting = 0;
      this.nohost.add(this.hostPeer);
      this._hostLost('conexion');
      if (this.takeover || this.dropped) return;
    }
    for (const [u, entry] of this.outbox) {
      if (now - entry.sentAt > INTENT_RETRY_MS) {
        entry.sentAt = now;
        this.room.emit('intent', { r: this.ronda, u, i: entry.intent }).catch(() => {});
      }
    }
  }

  stop() {
    this._sealGen++;
    this._stopTicker?.();
    clearInterval(this._loadTimer);
    for (const u of this.unsubs) u();
    for (const u of this._hostUnsubs) u();
    this.unsubs = [];
    this._hostUnsubs = [];
  }
}
