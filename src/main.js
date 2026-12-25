// Punto de entrada: inicio, partidas (contra la IA y online), bucle, perfil y
// nube. La simulación vive en game.js; aquí solo se orquesta.
import { suplir } from './compat.js';
import { BUILDINGS, BUILDING_KINDS, CONFIG, DEFAULT_RULES, MAP_SIZES, REAL_MAPS, RES, TICK_MS, colonyCount, mapLabel, migrateRules } from './config.js';
import { generateMap, loadRealMap, prepareRealMap } from './map.js';
import { Game } from './game.js';
import { Renderer } from './render.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Home } from './home.js';
import { coloresDeJugadores, hexToRgb, rgbToCss, rgbToHex } from './colors.js';
import { installFlagSprite, loadFlags } from './icons.js';
import { hashString } from './rng.js';
import { fmtTroops, formatNumber, formatPercent, formatTime } from './format.js';

import { commanderName } from './names.js';
import { grantAchievement, levelInfo, loadProfile, mergeProfiles, ownedEmojis, saveProfile, titleName, nameColorOf } from './profile.js';
import { ajustarReloj, ingresoExterno, registrarPartida, saldoCambiado, usarCarteraRemota } from './economia.js';
import { CarteraRemota } from './cartera-remota.js';
import { saldo } from './cartera.js';
import { CargaCancelada, bootLoader, withLoading } from './loading.js';
import { avisoFallo, insistir, loadMapData } from './mapas-carga.js';
import { pideAtlas } from './atlas-edificios.js';
import { portada } from './ratos.js';
import { paintTerrain, prepareTerrain } from './terreno.js';
import { encargaMapa, encargoEnMarcha, setTallerFallo } from './taller.js';
import { Account } from './cuenta.js';
import { AccountUI } from './cuenta-ui.js';
import { frase, idioma, traduceDom } from './idioma.js';
import { Telemetry, deviceKind, loadClock, matchMode, privacyRequested, queueWaitBucket } from './telemetria.js';
import { initPwa } from './pwa.js';
import { initShortcuts } from './atajos.js';
import { Social } from './social.js';
import { SocialUI } from './social-ui.js';
import { getCloud, pullProfile, pushLeaderboard, pushProfile, watchLeaderboard } from './cloud.js';
import { connectTransport, RELAY_INDEX, BROKER_NAMES } from './net.js';
import { createIdentity } from './firma.js';
import { redAlUsarla } from './red-uso.js';
import { relayUrl } from './relay.js';
import { preguntaEsperan } from './esperan.js';
import { clearSession, loadSession, saveSession, touchSession } from './reentrada.js';
import { COUNTDOWN_MS, MIN_HUMANS, NetSync, RULES_FINGERPRINT, Sala, cleanRoomInfo, newRoomCode, normalizeCode, openRooms, roomName, roomRuleset } from './multiplayer.js';
import { PUBLIC_CLAIM_MS, PUBLIC_CUTOFF_MS, lobbyFromId, publicCounts, publicInfo, publicSettings } from './publicas.js';
import { MECH_VERSION, PROFILES, startOffsets } from './mecanicas.js';
import { BATCH_NAMES, BATCH_SIZES, batchCount, batchable, lineSites, spreadSites } from './lote.js';
import { Diagnostico } from './diagnostico.js';

/** ?diag=1: diagnóstico local de la partida (src/diagnostico.js). */
const DIAG = typeof location !== 'undefined' && new URLSearchParams(location.search).get('diag') === '1';
import { Sound } from './sonido.js';
import { Vibrador } from './vibracion.js';
import { Minimap } from './minimapa.js';
import { PARTICLES, applyPreset, fixedDpr } from './ajustes.js';
import { presetPicker, syncPresetPicker } from './ajustes-ui.js';
import { abrirDialogo, calma, cerrarDialogo, focoSoloConTeclado, hayDialogo, ondasAlPulsar } from './movimiento.js';
import { TAP_RADIUS_MAX, TAP_RADIUS_PX, nearestTileOf, resolveTap } from './toque.js';
import { installGlobalHandlers, reportError, setErrorContext, setErrorNotifier } from './errores.js';
import { abrirGuia } from './guia.js';
import { Grabador, compactCurve, placement, withdrawPlace } from './resumen.js';
import { Ladder, rankRow } from './ladder.js';
import { BreakHold } from './parte.js';
import { WarReport } from './parte-ui.js';
import { MatchRegistry, noteValidation, openValidations, reportData, reportRules } from './partidas.js';
import { claimText, getIdentity, signClaim, verifiedRank } from './identidad.js';
import { challengeBeaten, challengeLink, parseChallenge } from './reto.js';
import { applyDaily, cleanDaily, dailyChallenge, dailyDate, dailyKey, dailyResultText, dailyShareText, dailySummary, liveStreak, todayBest } from './reto-diario.js';
import { packReplay, replayIds, saveReplay } from './repeticion-guardada.js';
import { leeFoto, olvidaPartida, revive, reviveGrabacion } from './partida-guardada.js';
import { guardaEnLinea, hazEnLinea, idEnLinea, leeEnLinea, limpiaEnLinea, olvidaEnLinea } from './foto-enlinea.js';
import { Guardian } from './seguir.js';
import { peorSenal } from './senal.js';
import { ConexionUI } from './senal-ui.js';
import { RANKED_AI, RANKED_FIXED_RULES, RANKED_ROOM, aiDifficultyFor, alreadyApplied, applyAiResult, applyRoomResult, canVoidDesync, ensureSeason, inPlacement, pendingRivals, rankOf, rivalsAtWithdrawal, seasonName, voidResult } from './rangos.js';
import { renderRankChange } from './rango-fin.js';
import { cleanSkins } from './skins.js';
import { presentMatch } from './presentacion.js';
import { configSnapshot } from './repeticion.js';
import { LOBBY_WAIT_MS, MATCH_SEATS, Matchmaker, lobbyDecision } from './emparejamiento.js';
import { NO_RIVALS_TEXT, matchLabel } from './competitivo-datos.js';
import { pintarYa } from './estandartes.js';
import { GamePace, Pacer } from './ritmo.js';
import { PantallaActiva } from './pantalla-activa.js';

suplir(); // lo que le falte a un navegador de hace unos años

const canvas = document.getElementById('lienzo');
const camera = new Camera();
// Parte de guerra (regla `breaks`): el reloj del parón en solitario y su pantalla (se crea con la entrada del mapa)
const breakHold = new BreakHold();
/** Guarda la partida contra la IA cada poco, para seguirla tras recargar (seguir.js). */
const REGLAS_FOTO = `${MECH_VERSION}.${RULES_FINGERPRINT}`;
const alGuardar = { reglas: REGLAS_FOTO, alFallar: (err) => reportError(err, 'guardar'), quieto: () => performance.now() - ultimoToque > 700 };
const guardian = new Guardian(alGuardar);
/** Lo mismo con la partida en línea: al volver a ella tras recargar solo hay que jugar los turnos que faltan (foto-enlinea.js). */
const guardianRed = new Guardian({ ...alGuardar, haz: hazEnLinea, guarda: guardaEnLinea, olvida: olvidaEnLinea, almacen: null, cerrojos: null });
let ultimoToque = -1e9;
for (const tipo of ['pointerdown', 'pointermove', 'wheel', 'keydown']) window.addEventListener(tipo, () => (ultimoToque = performance.now()), { passive: true, capture: true });
let parte = null;
const ui = new UI();
const conexionUI = new ConexionUI();
const profile = loadProfile();
// Tu estandarte, pintado ya (los demás, en ratos libres al verlos)
pintarYa(profile.estandarte);
// Un solo nombre en todas partes (cabecera, partida y en línea): quien aún no
// tiene, recibe uno propuesto al azar («Comandante Robles»), que se le
// ofrece cambiar una vez antes de su primera partida (askName)
if (!profile.nombre) {
  profile.nombre = commanderName();
  profile.nombreAuto = true;
  saveProfile(profile);
}
let cloud = null;
let transport = null;

// Lo escrito en la página está en español: en otro idioma se cambia antes de pintar nada
if (idioma() !== 'es') traduceDom(document);

const state = {
  game: null,
  renderer: null,
  human: null,
  demo: true, // en el menú (sin partida en juego)
  online: false,
  sala: null,
  net: null,
  mapSize: 'mediano',
  speed: 1,
  ratio: 0.2,
  acc: 0,
  last: performance.now(),
  lastHud: 0,
  hover: { tile: -1, x: 0, y: 0 },
  // Edificio arrastrado desde la bandeja (con el dedo) y el último sitio donde no cupo
  drag: null,
  buildFail: null,
  buildMode: null,
  // Construir en lote: la cantidad elegida (1, 5, 10, 25 o 'max'), la
  // propuesta fijada con un toque (a falta de «Confirmar») y la que sigue al ratón.
  // `line`: los puestos defensivos, en línea entre dos toques (`a`: el primero)
  batch: { n: 1, plan: null, hover: null, line: false, a: -1 },
  endShown: false,
  defeatShown: false,
  recorded: false,
};

/**
 * Resolución adaptable del lienzo: en pantallas de alta densidad se dibuja a
 * menos píxeles si el equipo no llega a ~40 fps (y se vuelve a subir si va
 * sobrado). Los paneles (HTML) siguen nítidos; solo cambia el mapa.
 */
const quality = { level: 0, slowMs: 0, fastMs: 0, ema: 16.7, drops: 0, liteMs: 0, lite: false, plainMs: 0, plain: 0 };
// Pantalla táctil como puntero principal (móvil o tableta): el lienzo empieza
// a 1,5× como mucho (en pantallas de 2,5-3× apenas se nota en el mapa y cuesta
// el triple de píxeles), baja antes si va justo y no hay tooltip que calcular
const TOUCH = !!window.matchMedia?.('(pointer: coarse)').matches;
// (se pregunta en cada fotograma: la lista solo se rehace si cambia la densidad de la pantalla)
let dprList = null;
let dprOf = 0;
function dprSteps() {
  const dpr = window.devicePixelRatio || 1;
  if (dpr !== dprOf) {
    dprOf = dpr;
    const native = Math.min(TOUCH ? 1.5 : 2, dpr);
    dprList = [...new Set([native, 1.5, 1.25, 1].filter((d) => d <= native))];
  }
  return dprList;
}
// Ritmo de dibujo (qué fotogramas de la pantalla se pintan) y pantalla encendida en partida
const pacer = new Pacer({ touch: TOUCH });
const pantallaActiva = new PantallaActiva();
function currentDpr() {
  // Ajuste «Resolución del mapa»: fija, o la automática (según los fps)
  const fixed = fixedDpr(profile.ajustes.resolucion, dprSteps()[0]);
  if (fixed) return fixed;
  const steps = dprSteps();
  return steps[Math.min(quality.level, steps.length - 1)];
}
function adaptQuality(dt) {
  if (dt > 200 || state.demo || !state.game) return; // pestaña oculta o menú
  quality.ema += (dt - quality.ema) * 0.05;
  // Lo primero que se quita si va justo, con el mapa de cerca (en esta partida, sin tocar tus ajustes):
  // el filtro que lo suaviza (donde el lienzo no lo dibuja la tarjeta gráfica es lo que más cuesta; las
  // fronteras siguen finas, en píxeles nítidos) y, si aun así no da, las fronteras finas. Bajar la
  // resolución, que se nota más, viene después
  if (quality.plain < 2 && quality.ema > 22 && state.renderer?.fineActive) {
    quality.plainMs += dt;
    if (quality.plainMs > (TOUCH ? 1000 : 2000)) {
      quality.plain++;
      quality.plainMs = 0;
      quality.slowMs = 0;
      quality.ema = 20;
      applySettings();
    }
    return;
  }
  quality.plainMs = 0;
  if (profile.ajustes.resolucion !== 'auto') return; // resolución elegida a mano
  const steps = dprSteps();
  if (quality.ema > 25 && quality.level < steps.length - 1) {
    quality.slowMs += dt;
    if (quality.slowMs > (TOUCH ? 1200 : 2500)) {
      quality.level++;
      quality.drops++;
      quality.slowMs = quality.fastMs = 0;
      resize();
    }
  } else quality.slowMs = 0;
  // Móvil con la resolución ya al mínimo y aún lento (más de ~30 ms por
  // fotograma unos segundos): en esta partida, efectos del mapa y partículas
  // al mínimo (como el preajuste «Ahorro», pero sin tocar tus ajustes)
  // (doc-2.4) También en el ordenador si va muy justo (más de ~33 ms): al
  // final de la partida, con cientos de edificios y barcos, pasaba
  if (!quality.lite && quality.level >= steps.length - 1 && quality.ema > (TOUCH ? 30 : 33)) {
    quality.liteMs += dt;
    if (quality.liteMs > (TOUCH ? 3000 : 5000)) {
      quality.lite = true;
      applySettings();
    }
  } else quality.liteMs = 0;
  // Subir otra vez solo si va muy holgado un buen rato (y no tras dos bajadas)
  if (quality.ema < 17.5 && quality.level > 0 && quality.drops < 2) {
    quality.fastMs += dt;
    if (quality.fastMs > 20000) {
      quality.level--;
      quality.fastMs = 0;
      resize();
    }
  } else quality.fastMs = 0;
}

/**
 * Ajuste «Tamaño de los paneles»: más pequeño, siempre; más grande, solo lo
 * que quepa (los paneles de abajo y el minimapa piden ~1440 px de ancho a
 * tamaño normal; si no, se pisarían).
 */
function applyUiScale() {
  const want = profile.ajustes.escalaUI || 1;
  const fit = want <= 1 ? want : Math.max(1, Math.min(want, window.innerWidth / 1440, window.innerHeight / 860));
  document.documentElement.style.setProperty('--escala-ui', String(Math.round(fit * 100) / 100));
}

function resize() {
  applyUiScale();
  const dpr = currentDpr();
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  // El tamaño en pantalla, el mismo que el de la cámara: con 100vh, en el
  // móvil (con la barra del navegador) el mapa se veía estirado y los toques
  // caían más abajo de donde se veían
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  camera.setView(w, h);
  state.renderer?.setDpr(dpr);
}
window.addEventListener('resize', resize);
// Al volver a la pestaña (o de otra app en el móvil): ¿se perdió el
// contenido de los lienzos? En el móvil, el territorio se vuelve a subir
// entero (sus píxeles siguen en memoria; es barato)
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !state.renderer) return;
  state.renderer.checkCanvases();
  if (TOUCH) state.renderer.refreshTerritory();
});
window.visualViewport?.addEventListener('resize', () => {
  if (canvas.width !== Math.round(window.innerWidth * currentDpr()) || canvas.height !== Math.round(window.innerHeight * currentDpr())) resize();
});
resize();

function randomSeed() {
  return (Math.random() * 0xffffffff) >>> 0;
}

/** Lo que este jugador muestra a los demás (nombre, color, emblema…). */
/** Etiqueta fija de esta página para jugar en sala sin nombre propio («Recluta 4821»). */
const RECRUIT_TAG = String(1000 + Math.floor(Math.random() * 9000));

function myIdentity() {
  return {
    name: profile.nombre || 'Mi nación',
    color: profile.color,
    emblem: { ...profile.emblema },
    pattern: profile.patron,
    level: levelInfo(profile.xp).level,
    title: titleName(profile),
    frame: profile.marco || 'ninguno',
    banner: profile.estandarte || 'noche',
    nameColor: profile.colorNombre || '',
    // Aspecto de tus edificios, barcos y bombas (también lo ven los demás online)
    skins: { edificio: profile.skinEdificios, barco: profile.skinBarcos, bomba: profile.skinBombas },
  };
}

// ------------------------------------------------------------- partidas

/**
 * Crea una partida. `humans`: identidades en orden (ids 1..n); `localIndex`:
 * cuál es este navegador (-1 = nadie: solo bots).
 */
function loadMap(mapSize, seed) {
  if (REAL_MAPS[mapSize]) return loadRealMap(mapSize); // los bots serán países reales
  const size = MAP_SIZES[mapSize] || MAP_SIZES.mediano;
  return { map: generateMap(size.w, size.h, seed), countries: null };
}

/**
 * Un respiro para que la pantalla de carga siga moviéndose cuando el mapa lo
 * tiene que hacer la página: se trabaja en ratos de RATO_MS.
 */
const respiro = () => new Promise((ok) => setTimeout(ok, 0));
const RATO_MS = 24;

/**
 * Prepara y crea el mapa de una partida: en la web, cada mapa real se baja
 * aparte (ver mapas-carga.js), y si falla la red se insiste un poco. Lo
 * calcula el trabajador en segundo plano (taller.js; el del mundo suele estar
 * ya hecho desde la portada) y, si este navegador no puede, la página a ratos.
 * Con el mapa van `suelo()` y `pintado()`: esperan a que esté el suelo (ya se
 * puede crear la partida) y el dibujo (ya se puede enseñar).
 */
async function loadMapAsync(mapSize, seed, avisar) {
  const real = !!REAL_MAPS[mapSize];
  let encargo = encargoEnMarcha(mapSize); // (el que empezó la página al abrirse baja el mapa él mismo)
  let hecho = encargo && (await encargo.mapa);
  if (!hecho) {
    if (real) await insistir(mapSize, { avisar });
    encargo = encargaMapa(mapSize, seed);
    hecho = await encargo.mapa;
  }
  if (!hecho) {
    if (real) await prepareRealMap(mapSize, respiro, RATO_MS);
    hecho = loadMap(mapSize, seed);
  }
  const { map } = hecho;
  const pintado = async () => {
    await encargo.listo;
    await prepareTerrain(map, respiro, RATO_MS); // (si ya vienen los píxeles, solo los lleva al lienzo)
  };
  return { ...hecho, pintado, suelo: async () => (await encargo.suelo) || pintado() };
}

/** Primer paso de la carga de una partida: su mapa (si no llega, se pregunta si se reintenta). */
const mapStep = (mapSize, seed) => ({ label: frase('carga.relieve'), name: frase('carga.relieve.corto'), icon: 'terreno', run: (_, avisar) => loadMapAsync(mapSize, seed, avisar), fallo: avisoFallo });

/** Segundo paso: las naciones, mientras acaba de pintarse el mapa, y la partida lista para verse (`opciones`: las de createGame). */
const nationsStep = (opciones) => ({
  label: frase('carga.naciones'),
  name: frase('carga.naciones.corto'),
  icon: 'banderas',
  run: async (loaded) => {
    releaseGame();
    await loaded.suelo();
    await respiro();
    const game = createGame({ ...opciones, loaded });
    await loaded.pintado();
    await respiro();
    return mountGame(game, opciones.mapSize);
  },
});

/** El segundo paso cuando se sigue una partida guardada: revivirla (`partida`: su foto) en vez de colocar naciones. */
const reviveStep = (partida, mapSize) => ({
  ...nationsStep({}),
  run: async (loaded) => {
    releaseGame();
    await loaded.suelo();
    await respiro();
    const game = revive(partida, loaded.map);
    await loaded.pintado();
    await respiro();
    return mountGame(game, mapSize);
  },
});

/**
 * La partida no ha llegado a empezar: el jugador ha cancelado la carga (el mapa
 * no llegaba) o ha fallado algo. Se vuelve al menú diciéndolo, y en línea se
 * sale de la sala para que los demás no le esperen. `volver`: entrar otra vez
 * en una partida ya empezada (si era clasificatoria, dejarla sí cuenta).
 */
function startFailed(err, { volver = false } = {}) {
  const online = !!state.sala;
  if (!(err instanceof CargaCancelada)) {
    reportError(err, volver ? 'volver a la partida' : 'empezar la partida');
    home.flash?.(volver ? 'No se ha podido volver a la partida.' : 'No se ha podido empezar la partida. Vuelve a intentarlo.');
  } else if (online) home.flash?.('Has salido de la partida: no se ha podido descargar el mapa.');
  // Una clasificatoria sin empezar no cuenta como abandono
  const r = state.ranked ? queueRank(state.ranked) : null;
  if (r && !volver && r.pendiente?.partida === state.rankedMatch) {
    r.pendiente = null;
    saveProfile(profile);
  }
  state.ranked = null;
  state.daily = null;
  state.challenge = null;
  if (online) {
    leaveOnline();
    home.closeLayer('sala');
  }
  backToMenu();
}

/**
 * Suelta la partida que hubiera (la anterior) antes de crear otra o al volver
 * al menú: si no, durante un momento convivían dos o tres partidas del
 * mundo en memoria, y en el móvil el navegador acababa descartando lienzos
 * (el mapa en negro) o cerrando la pestaña.
 */
function releaseGame() {
  guardian.acaba();
  guardianRed.acaba();
  if (state.game) state.game.onEvent = null;
  try {
    state.renderer?.dispose();
  } catch (err) {
    reportError(err, 'liberar la partida');
  }
  state.renderer = null;
  state.game = null;
  state.human = null;
  state.rec = null;
  state.diag = null;
  state.ping = null;
  minimap.release();
  ui.releaseGame();
  sound.releaseGame();
}

/** Crea la partida (la simulación, sin dibujar nada todavía: ver mountGame) en el mapa `loaded`. */
function createGame({ seed, mapSize, bots, difficulty, humans, localIndex, rules = DEFAULT_RULES, loaded }) {
  const { map, countries } = loaded;
  const game = new Game({ map, seed, rules });
  const used = new Set();
  // Cooperativo: cada dos jugadores (en el orden de la sala) llevan una nación
  const groups = coopGroups(humans.length, game.rules.coop);
  // (todos los nuevos entran con el mismo color: que se distingan en el mapa)
  const colores = coloresDeJugadores(groups.map(([i]) => hexToRgb(humans[i].color)));
  const players = groups.map((members, k) => {
    const h = humans[members[0]];
    const base = members.map((i) => humans[i].name).join(' y ');
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    used.add(name.toLowerCase());
    const p = game.addPlayer(name, colores[k], true);
    p.emblem = h.emblem;
    p.pattern = h.pattern;
    p.skins = cleanSkins(h.skins);
    // Bandera de un país elegida como emblema: también junto a su nombre y en la clasificación
    p.flag = (h.emblem && h.emblem.flag) || '';
    // Nivel del jugador (se ve junto a su nombre en la clasificación de la partida)
    p.level = Math.max(...members.map((i) => Number(humans[i].level) || 0));
    return p;
  });
  const myGroup = localIndex >= 0 ? groups.findIndex((g) => g.includes(localIndex)) : -1;
  game.human = myGroup >= 0 ? players[myGroup] : null;
  // Compañero y rol (si la sala reparte roles: el primero, mando militar)
  state.coop = null;
  if (myGroup >= 0 && groups[myGroup].length > 1) {
    const members = groups[myGroup];
    const partner = members.find((i) => i !== localIndex);
    state.coop = {
      mySlot: localIndex,
      partnerSlot: partner,
      partnerName: humans[partner].name,
      names: Object.fromEntries(members.map((i) => [i, humans[i].name])),
      role: game.rules.coopRoles ? (members[0] === localIndex ? 'militar' : 'economia') : null,
    };
  }
  game.addBots(bots, difficulty, countries);
  // Colonias: muchas presas fáciles repartidas por el mapa
  // Las reglas pueden fijar cuántas colonias; si no, según la tierra del mapa
  game.addColonies(game.rules.colonies ?? colonyCount(map.landCount, bots));
  game.start();
  // Instantánea de la configuración (DEV01): para repetirla tal cual desde el historial
  state.config = configSnapshot({
    mode: humans.length > 1 ? 'online' : 'ia',
    mapSize,
    nations: game.players.filter((p) => p && !p.isHuman && !p.weak).length,
    colonies: game.players.filter((p) => p && p.weak).length,
    difficulty,
    rules: game.rules,
    seed,
  });
  return game;
}

/** Pone la partida en pantalla (con el mapa ya pintado: ver loadMapAsync). */
function mountGame(game, mapSize) {
  const { map } = game;
  state.game = game;
  state.human = game.human;
  state.mapSize = mapSize;
  wakeLoop(); // (en el menú el bucle descansa: la partida lo quiere a todo ritmo ya)
  // Diagnóstico local: ?diag=1 registra la partida (exportar con Ctrl+Mayús+D o __trinchera.diag.exportar())
  state.diag = DIAG ? new Diagnostico(game, { build: RULES_FINGERPRINT, mechVersion: MECH_VERSION, ruleset: roomRuleset(game.rules) }) : null;
  state.renderer = new Renderer(canvas, game, camera);
  state.backdrop = false;
  // Si el navegador descartó los lienzos y el mapa se ha rehecho, también el
  // minimapa y los iconos del panel (que se dibujan una sola vez)
  state.renderer.onRestored = () => {
    if (minimap.game === game) minimap.restore();
    ui.repaintIcons();
  };
  // La misma densidad con la que se creó el lienzo (en móviles de 2,5-3× no es
  // la del dispositivo): si no, el mapa salía desplazado y los toques no
  // caían donde se veía
  state.renderer.setDpr(currentDpr());
  quality.lite = false; // los efectos bajados por lentitud valen para una partida
  quality.liteMs = 0;
  quality.plain = 0;
  quality.plainMs = 0;
  applySettings();
  state.acc = 0;
  state.buildMode = null;
  state.batch = { n: 1, plan: null, hover: null, line: false, a: -1 };
  state.drag = null;
  state.buildFail = null;
  state.endShown = false;
  state.defeatShown = false;
  state.recorded = false;
  camera.fit(map.width, map.height);
  return game;
}

/**
 * Vuelta al menú: suelta la partida (el menú, opaco, no necesita nada detrás)
 * y enseña el inicio. `background`: sin salir de la sala ni tapar la ficha de
 * una invitación o la sala que estén a la vista (al arrancar o al volver al
 * vestíbulo).
 */
function backToMenu({ background = false } = {}) {
  state.holdSim = false;
  parte?.reset();
  // Salir a mitad de partida cuenta como abandono (si ya terminó, no hace nada)
  telemetry.finish(state.game && !state.demo && state.game.phase === 'playing' ? 'abandono' : null);
  if (!background) {
    leaveOnline();
    // Fuera de la partida: se vuelve a la página desde la que se empezó (Competitivo, Crear partida…)
    home.closeLayer('partida');
  }
  state.demo = true;
  // El menú es opaco: detrás no hace falta ninguna partida. Antes se creaba
  // un mundo con 30 naciones (casi 1 s parado al salir de cada partida, con
  // el mapa pelado a la vista) y se simulaba sin verse. Ahora se suelta la
  // partida: el menú entra sobre su último fotograma y después se limpia
  releaseGame();
  state.backdrop = true;
  wakeLoop();
  state.speed = 1;
  ui.hideHud();
  ui.closeNation();
  if (state.sala || state.pendingEntry) {
    home.renderAll(); // el inicio, listo para cuando se vuelva
    return;
  }
  if (background && home.menuVisible()) return;
  home.show();
}

// Minimapa abajo a la izquierda (oculto en el menú)
const minimap = new Minimap(document.getElementById('minimapa-lienzo'), (wx, wy, first) => {
  if (first) camera.flyTo(wx, wy, camera.zoom, 380);
  else camera.centerOn(wx, wy);
});
const minimapBox = document.getElementById('minimapa');
const finBox = document.getElementById('fin');
// Su tamaño, para que la clasificación y la barra del centro no lo pisen
if (typeof ResizeObserver !== 'undefined') {
  // (en #hud, que es donde se usan: en la raíz, cada cambio obligaba a
  // recalcular los estilos de toda la página, menús incluidos)
  const root = document.getElementById('hud').style;
  const setVar = (name, v) => {
    if (root.getPropertyValue(name) !== v) root.setProperty(name, v);
  };
  new ResizeObserver(() => {
    setVar('--mm-alto', `${Math.round(minimapBox.offsetHeight)}px`);
    setVar('--mm-ancho', `${Math.round(minimapBox.offsetWidth)}px`);
  }).observe(minimapBox);
}
function setMinimapFolded(folded) {
  const box = document.getElementById('minimapa');
  box.classList.toggle('plegado', folded);
  document.getElementById('minimapa-plegar').setAttribute('aria-label', folded ? 'Mostrar el minimapa' : 'Ocultar el minimapa');
}
/** Pantalla pequeña (móvil): el minimapa empieza plegado y se abre con el botón del globo (doc-2.6). */
const smallScreen = () => TOUCH || window.innerWidth <= 720 || window.innerHeight <= 500;
document.getElementById('minimapa-plegar').addEventListener('click', () => {
  const folded = !document.getElementById('minimapa').classList.contains('plegado');
  setMinimapFolded(folded);
  if (smallScreen()) profile.ajustes.minimapaMovil = !folded;
  else profile.ajustes.minimapa = !folded;
  saveProfile(profile);
});

/**
 * Móvil con poca memoria (lo dice el navegador, y solo Chrome): los mapas más
 * grandes pueden hacer que cierre la pestaña sin avisar. Se dice una vez.
 */
let lowMemoryTold = false;
function warnLowMemory(game) {
  const gb = Number(navigator.deviceMemory) || 0;
  if (lowMemoryTold || !TOUCH || !gb || gb > 2 || game.map.size < 4500000) return;
  lowMemoryTold = true;
  setTimeout(() => state.game === game && ui.hint(`Este dispositivo tiene poca memoria (${gb} GB) para un mapa tan grande. Si el navegador se cierra, prueba uno regional: Mediterráneo, Caribe…`, 'warn'), 3000);
}

/** `retomada`: se sigue una partida guardada ({ rec, objetivo }: su grabación y por qué objetivo iba). */
function enterGame(game, { retomada = null } = {}) {
  warnLowMemory(game);
  ui.lookHint = TOUCH && lookHintCount() < LOOK_TIMES;
  const small = TOUCH || window.innerWidth <= 720 || window.innerHeight <= 500;
  // En el ordenador, del ancho del panel de la izquierda (va justo encima)
  const desk = document.getElementById('hud').classList.contains('escritorio');
  minimap.setMaxSize(small ? 132 : desk ? (window.innerWidth >= 1600 ? 300 : 250) : 220, small ? 96 : desk ? 140 : 170);
  minimap.setGame(game, state.renderer, camera);
  setMinimapFolded(small ? profile.ajustes.minimapaMovil !== true : profile.ajustes.minimapa === false);
  state.demo = false;
  // Estadísticas anónimas: el modo de la partida (sin nada de quién juega)
  // (fase 6) Con el dispositivo, el papel (contra la IA, anfitrión o invitado) y los humanos de la sala, para cruzar el rendimiento
  const humans = game.players.filter((p) => p && p.isHuman).length;
  const role = state.net ? (state.net.isHost ? 'anf' : 'inv') : 'ia';
  telemetry.start(game, matchMode(state.config, !!state.net), { device: deviceKind(), role, humans, loadSeconds: state.loadSeconds ?? null, retomada: retomada && { desde: CONFIG.spawnTicks } });
  state.loadSeconds = null;
  socialUI.hideToast(); // una invitación no saca a nadie de su partida
  // La simulación arranca ahora (ni durante la carga ni durante la presentación)
  state.holdSim = false;
  state.acc = 0;
  parte?.reset();
  // La partida tiene su entrada en el historial: el botón atrás abre su menú en vez de sacarte
  home.pushLayer('partida');
  // Resumen de partida: graba cómo va (sin tocar la simulación)
  state.rec = !game.human ? null : retomada ? reviveGrabacion(retomada.rec, game) : new Grabador(game, game.human);
  // Se llama en mitad del turno: un fallo de la interfaz no debe dejar el
  // turno a medias (ni desincronizar una sala)
  game.onEvent = (evt) => {
    try {
      if (state.rec && state.rec.game === game) state.rec.onEvent(evt);
      // Repitiendo la partida tras volver a entrar: lo que pasa es el pasado (sin avisos ni sonidos)
      if (state.net?.recovering) return;
      if (!state.demo) sound.onEvent(evt);
      // Botín al eliminar a alguien: monedas que vuelan del mapa a tu oro
      if (evt.loot && !state.demo && evt.tick >= game.ticks - 2 && state.renderer?.anim) {
        const [sx, sy] = camera.worldToScreen(evt.x, evt.y);
        ui.flyCoins(sx, sy, evt.weak);
        setTimeout(() => sound.play('coins', 0.9, 0), 850);
      }
      if (evt.kind === 'request') ui.addRequest(game, evt);
      else ui.pushEvent(evt);
    } catch (err) {
      reportError(err, 'avisos de la partida');
    }
  };
  // (al seguir una guardada, lo que pasó antes ya se avisó)
  if (!retomada) for (const evt of game.eventLog) game.onEvent(evt);
  state.speed = 1; // la partida va siempre a velocidad normal
  ui.setRatio(state.ratio);
  ui.setNetNote('');
  conexionUI.vacia();
  ui.senales = null;
  home.hide();
  home.hideLobby();
  // Objetivos (A6): la partida guiada lleva los suyos, fijos
  ui.objectiveOrder = state.guided ? 'guiada' : 'normal';
  ui.showHud();
  if (retomada) ui.objectiveIndex = retomada.objetivo;
  if (!state.net && !state.guided && game.human) guardian.empieza(game, state.soloId, datosPartida);
}

// ------------------------------------------------- seguir la partida guardada

/** Lo que se guarda con la partida contra la IA para volver a montarla igual (ver seguirPartida). */
function datosPartida() {
  const { game, lastOpts } = state;
  return {
    mapa: state.mapSize,
    semilla: game.seed,
    rec: state.rec && state.rec.game === game ? state.rec : null,
    extra: {
      id: state.soloId,
      titulo: state.soloTitulo,
      opts: lastOpts,
      config: state.config,
      reto: state.challenge,
      diario: state.daily,
      clas: state.ranked ? { cola: state.ranked, partida: state.rankedMatch, dificultad: state.rankedDifficulty } : null,
      camara: dondeMira(),
      objetivo: ui.objectiveIndex,
    },
  };
}

/** Lo que se guarda con la partida en línea (ver startOnlineGame y beginOnlineGame). */
const datosEnLinea = () => ({
  id: guardianRed.id,
  red: state.net ? state.net.paraFoto() : null,
  rec: state.rec && state.rec.game === state.game ? state.rec : null,
  extra: { config: state.config, coop: state.coop, camara: dondeMira(), objetivo: ui.objectiveIndex },
});

/** El punto del mapa que se está mirando, y de cerca que está. */
function dondeMira() {
  const [x, y] = camera.screenToWorld(camera.viewW / 2, camera.viewH / 2);
  return { x, y, zoom: camera.zoom };
}
function vuelveAMirar({ x, y, zoom }) {
  camera.zoom = zoom;
  camera.centerOn(x, y);
}

/** Al abrir la página: ¿hay una partida que seguir? Hasta saberlo, una clasificatoria a medias ni se ofrece ni se da por dejada. */
function buscaGuardada() {
  const busca = guardian.encuentra().catch(() => null);
  state.buscando = busca;
  return busca.then((ficha) => {
    if (state.buscando !== busca) return; // (ya se está jugando otra)
    state.buscando = null;
    state.guardada = ficha;
    home.renderSeguir(ficha);
    settlePendingRanked({ keep: esperanVuelta() });
  });
}

/** Se deja la partida guardada: si era clasificatoria, cuenta como retirarse. */
function olvidaGuardada() {
  const { guardada, buscando } = state;
  if (!guardada && !buscando) return;
  state.guardada = null;
  state.buscando = null;
  home.renderSeguir(null);
  if (guardada) olvidaPartida(); // (sin saber aún cuál es, puede ser de otra pestaña)
  settlePendingRanked({ keep: esperanVuelta() });
}

/**
 * Clasificatorias a medias que no se han dejado: la de en línea a la que se
 * puede volver (reentrada), la guardada contra la IA (o la que haya, si aún no
 * se ha podido mirar) y la que se está jugando.
 */
function esperanVuelta() {
  const { reentry, guardada, buscando, game, demo, ranked, rankedMatch } = state;
  return [
    reentry && `${reentry.code}.${reentry.payload.ronda}.${reentry.payload.seed >>> 0}`,
    guardada?.extra.clas?.partida,
    buscando && profile.rango.pendiente?.partida,
    game && !demo && ranked && rankedMatch,
  ].filter(Boolean);
}

/** «Continuar partida»: la misma partida, en el turno en que se quedó. */
async function seguirPartida() {
  const ficha = state.guardada;
  if (state.loading || !ficha) return;
  state.loading = true;
  const { extra } = ficha;
  if (state.mm) stopMatchmaking();
  state.match = null;
  leaveOnline();
  state.holdSim = true;
  const reloj = loadClock(performance.now());
  try {
    const foto = await leeFoto(ficha);
    if (!foto) throw new Error('sin-foto');
    const game = await withLoading(extra.titulo || mapLabel(ficha.mapa), [
      mapStep(ficha.mapa, ficha.semilla),
      reviveStep(foto, ficha.mapa),
    ], { onReady: hideScreensForGame });
    // Desde aquí es la partida de siempre: lo que startGame deja dicho
    state.guardada = null;
    home.renderSeguir(null);
    Object.assign(state, {
      guided: false, soloId: extra.id, soloTitulo: extra.titulo, lastOpts: extra.opts, lastSeed: ficha.semilla, config: extra.config,
      challenge: extra.reto, daily: extra.diario, dailyOut: null, pubPlaying: null, coop: null,
      ranked: extra.clas?.cola || null, rankedMatch: extra.clas?.partida || '', rankedDifficulty: extra.clas?.dificultad,
      rankedDone: false, rankedVoid: false, rankedVoidDesync: false, rankedFrozen: false, rankOut: null, loadSeconds: reloj(),
    });
    vuelveAMirar(extra.camara);
    enterGame(game, { retomada: { rec: foto.rec, objetivo: extra.objetivo } });
    ui.hint(frase('seguir.hecho'));
  } catch (err) {
    if (err instanceof CargaCancelada) backToMenu(); // (el mapa no llegaba: sigue guardada)
    else {
      reportError(err, 'seguir');
      olvidaGuardada();
      backToMenu();
      home.flash?.(frase('seguir.fallo'));
    }
  } finally {
    state.loading = false;
  }
}

/**
 * Al acabar la carga, con la pantalla aún tapándolo todo: fuera el menú, la
 * sala y el informe final, para que detrás quede el mapa de la partida nueva
 * (y no reaparezca la pantalla anterior al desvanecerse la carga ni la
 * presentación).
 */
function hideScreensForGame() {
  home.hide();
  home.hideLobby();
  ui.hideEnd?.();
}

/** Partida contra la IA, con su pantalla de carga. */
/**
 * Antes de la primera partida, una sola vez: el nombre propuesto al azar,
 * para cambiarlo o dejarlo («Saltar» se queda con el que haya).
 */
function askName() {
  const box = document.getElementById('dialogo-nombre');
  if (!box || !profile.nombreAuto || profile.ajustes.nombrePedido) return Promise.resolve();
  // (las pruebas automáticas no lo ven, salvo que lo pidan)
  if (navigator.webdriver && !window.__pedirNombre) return Promise.resolve();
  const input = document.getElementById('dn-nombre');
  input.value = profile.nombre;
  document.getElementById('dn-aviso').hidden = !telemetry.enabled();
  return new Promise((resolve) => {
    const otro = () => {
      input.value = commanderName();
      input.focus();
      input.select();
    };
    const listo = () => cerrarDialogo(box, 'listo');
    const enter = (e) => {
      if (e.key === 'Enter') listo();
    };
    document.getElementById('dn-otro').addEventListener('click', otro);
    document.getElementById('dn-jugar').addEventListener('click', listo);
    input.addEventListener('keydown', enter);
    abrirDialogo(box, {
      foco: '#dn-nombre',
      alCerrar: () => {
        document.getElementById('dn-otro').removeEventListener('click', otro);
        document.getElementById('dn-jugar').removeEventListener('click', listo);
        input.removeEventListener('keydown', enter);
        const name = input.value.trim().slice(0, 18);
        if (name && name !== profile.nombre) {
          profile.nombre = name;
          profile.nombreAuto = false;
        }
        profile.ajustes.nombrePedido = Date.now();
        saveProfile(profile);
        home.renderChip();
        resolve();
      },
    });
    input.select();
  });
}

async function startGame(opts) {
  if (state.loading) return;
  state.loading = true;
  try {
    await askName();
  } catch (err) {
    reportError(err, 'pedir el nombre');
  }
  // Para la revancha: la misma partida con otra semilla (la guiada no; un reto, sin el reto)
  state.guided = !!opts.guided;
  // (el reto diario sí conserva su semilla: la revancha es volver a intentarlo)
  state.lastOpts = opts.guided ? null : { ...opts, seed: '', seedNum: opts.daily ? opts.seedNum : undefined, challenge: undefined, title: opts.challenge ? undefined : opts.title };
  state.challenge = opts.challenge || null;
  state.daily = (!opts.guided && opts.daily) || null;
  state.dailyOut = null;
  state.pubPlaying = null;
  // Clasificatoria: queda «pendiente» hasta que se aplique su resultado
  state.ranked = opts.ranked || null;
  state.rankedDone = false;
  // (sin marcas de la partida anterior: tras una clasificatoria en línea anulada, la siguiente contra la IA salía anulada también)
  state.rankedVoid = false;
  state.rankedVoidDesync = false;
  state.rankedFrozen = false;
  state.rankOut = null;
  if (state.mm) stopMatchmaking();
  state.match = null;
  leaveOnline();
  // ?semilla=N en la dirección: la misma partida contra la IA cada vez (para
  // medir y comparar, ver herramientas/referencia.cjs). Las clasificatorias,
  // siempre al azar
  const fija = opts.ranked ? NaN : Number(new URLSearchParams(location.search).get('semilla') ?? NaN);
  const seed = Number.isFinite(opts.seedNum) ? opts.seedNum >>> 0 : opts.seed ? hashString(opts.seed) : Number.isFinite(fija) ? fija >>> 0 : randomSeed();
  state.lastSeed = opts.guided ? null : seed;
  state.soloId = opts.ranked ? state.rankedMatch : `solo.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 8)}`;
  state.soloTitulo = opts.title || '';
  state.holdSim = true;
  const reloj = loadClock(performance.now());
  try {
    const game = await withLoading(opts.title || mapLabel(opts.mapSize), [
      mapStep(opts.mapSize, seed),
      nationsStep({ seed, mapSize: opts.mapSize, bots: opts.bots, difficulty: opts.difficulty, rules: opts.rules, humans: [myIdentity()], localIndex: 0 }),
      { label: frase('carga.trincheras'), name: frase('carga.trincheras.corto'), icon: 'frente', run: (game) => game },
    ], { onReady: hideScreensForGame });
    state.loadSeconds = reloj();
    // Qué partida es (para repetirla desde el historial)
    if (state.config) state.config.modo = opts.guided ? 'tutorial' : opts.ranked ? 'clasificatoria' : opts.challenge ? 'reto' : opts.daily ? 'diario' : 'ia';
    // Contra la IA se va directo a elegir sitio; solo la clasificatoria
    // enseña antes, 3 s, tu tarjeta con tu rango frente a la IA. La partida
    // entra mientras la presentación se va
    let entered = false;
    const enter = () => {
      if (entered || state.game !== game) return;
      entered = true;
      if (!opts.guided) olvidaGuardada(); // (solo se guarda una: la que se juega)
      enterGame(game);
    };
    if (opts.ranked && !opts.guided) await presentMatch({ ...soloPresentation(game, opts), ms: 3000, onEnd: enter });
    if (state.game !== game) return;
    enter();
    if (opts.guided) guidedIntro();
  } catch (err) {
    startFailed(err);
  } finally {
    state.loading = false;
  }
}

const DIFF_NAMES = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil', imposible: 'Imposible' };
/** «1 nación» / «3 naciones». */
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Tu tarjeta para la presentación (con tu rango si es clasificatoria). */
function myCard(ranked) {
  const r = queueRank(ranked);
  return { ...myIdentity(), nameColor: nameColorOf(profile), me: true, rank: ranked ? { points: r.puntos, placing: inPlacement(r) } : null };
}

/** Rango de una cola (DEV07): 'sala' u 'online', el de en línea; si no, el de contra la IA. */
function queueRank(cola) {
  return cola === 'sala' || cola === 'online' ? profile.rangoOnline : profile.rango;
}

/** Las naciones de la partida (sin humanos ni colonias), con su bandera si es un mapa real. */
function nationsOf(game) {
  return game.players.filter((p) => p && !p.isHuman && !p.weak).map((p) => ({ name: p.name, color: `rgb(${p.color.join(',')})`, flag: p.flag || '' }));
}

/** Presentación de una partida contra la IA (o clasificatoria contra la IA). */
function soloPresentation(game, opts) {
  const nations = nationsOf(game);
  const dif = DIFF_NAMES[opts.difficulty] || 'Normal';
  const prof = PROFILES[game.rules.profile]?.name || 'Clásico';
  const colonies = game.players.filter((p) => p && p.weak).length;
  const ranked = !!opts.ranked;
  return {
    kicker: ranked ? `Clasificatoria · ${seasonName(profile.rango.temporada)}` : opts.challenge ? 'Reto' : opts.daily ? 'Reto diario' : 'Partida contra la IA',
    title: opts.title && !ranked ? opts.title : mapLabel(opts.mapSize),
    details: `${plural(nations.length, 'nación', 'naciones')} · ${plural(colonies, 'colonia', 'colonias')} · perfil ${prof} · IA ${dif}`,
    players: [myCard(ranked)],
    ai: { name: 'La IA', title: `Ejércitos de ${nations.length} ${nations.length === 1 ? 'nación' : 'naciones'}`, note: `Dificultad ${dif}`, color: '#b5402f', emblem: { shape: 'escudo', symbol: 'espadas', bg: '#3a1418', fg: '#f2b33d', flag: '' }, frame: ranked ? 'oro' : 'bronce', banner: 'volcan' },
    nations,
    ranked,
    sound,
  };
}

/**
 * Primera partida guiada (A5, en lugar del tutorial de 13 pasos): una
 * partida de verdad en el Mediterráneo, con 14 naciones fáciles y pocas
 * colonias, sin pausas. La guían los cinco objetivos fijos de la tarjeta
 * (objetivos.js, GUIDED_ORDER) y un mensaje corto en cada paso.
 */
function startGuided() {
  startGame({ guided: true, title: 'Tu primera partida', mapSize: 'mediterraneo', bots: 14, difficulty: 'facil', seed: '', rules: { ...DEFAULT_RULES, profile: 'clasico', colonies: 30, disputes: false, breaks: false } });
}

/** Al empezar la guiada: qué hacer ahora mismo (el resto, en la tarjeta de objetivos). */
function guidedIntro() {
  ui.pushEvent({ text: '👋 Tu primera partida: toca el mapa donde quieras empezar (o «Elegir por mí»). Después, sigue la tarjeta 🎯 de la izquierda', kind: 'good' });
}

const GUIDED_TIPS = {
  crecer: '🌍 Ya tienes el 1 % del mapa. Las colonias (tonos de tierra y piedra) dan oro al caer: conquista una',
  colonia: '💰 Las colonias dan oro al caer. Ahora usa ese oro: una ciudad da más población y tropas',
  ciudad: '🏙️ Ciudad construida. Ahora ve a por una nación vecina más débil: mira sus tropas al pasar por encima',
  nacion: '⚔️ ¡Nación eliminada! Te quedas su oro. Sigue creciendo hasta la mitad del mapa',
};

/** Un paso de la guiada cumplido: su mensaje y, al acabar, la guiada queda hecha. */
function guidedStep(id, st) {
  if (GUIDED_TIPS[id]) ui.pushEvent({ text: GUIDED_TIPS[id], kind: 'good' });
  if (!st.current) guidedDone();
}

/** La guiada cuenta como hecha al cumplir sus objetivos o al acabar la partida (gane o pierda). */
function guidedDone() {
  if (profile.tutorial) return;
  profile.tutorial = true;
  const ach = grantAchievement(profile, 'recluta');
  if (ach) ui.pushEvent({ text: `${ach.icon} Logro: ${ach.name}`, kind: 'good' });
  saveProfile(profile);
  scheduleCloudSync();
}

/** Ajustes del jugador que afectan a la partida (render e interfaz). */
// Sonido: arranca con el primer gesto (los navegadores no dejan sonar antes)
const sound = new Sound();
const vibrador = new Vibrador();
sound.alSonar = (nombre) => vibrador.toca(nombre);
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => sound.unlock(), true);
// Sonidos del interfaz: pestañas (pergamino), modos de juego (tambor y laúd)
// y madera en cualquier otro botón
document.addEventListener('click', (e) => {
  const el = e.target instanceof Element ? e.target.closest('button') : null;
  if (!el || el.disabled) return;
  if (el.matches('[role="tab"], .sub-pestanas button, [data-volver], [data-pagina]')) sound.play('pagina', 0.8, 60);
  else if (el.matches('.modo')) sound.play('elegir', 0.8, 120);
  else sound.play('click', 0.6, 40);
});
// Al pasar el ratón por los elementos principales del menú, un roce muy suave
let hovered = null;
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
  const el = e.target.closest('.modo, [role="tab"], button.principal, .sub-pestanas button');
  if (el === hovered) return;
  hovered = el;
  if (el && !el.disabled) sound.play('hover', 1, 50);
});
// Interruptores de ajustes: pestillo que se abre o se cierra
document.addEventListener('change', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type === 'checkbox') sound.play(e.target.checked ? 'interruptorOn' : 'interruptorOff', 0.9, 40);
});
// Diálogos que se despliegan y se recogen
document.addEventListener('dialogo', (e) => sound.play(e.detail === 'abrir' ? 'abrir' : 'cerrar', 0.8, 80));

/** Botón de la barra superior (y tecla N): silencia o activa todo el sonido. */
function toggleMute() {
  profile.ajustes.silencio = !profile.ajustes.silencio;
  saveProfile(profile);
  applySettings();
}
document.getElementById('btn-sonido')?.addEventListener('click', toggleMute);
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyN' && !e.ctrlKey && !e.metaKey && !(e.target instanceof HTMLInputElement) && state.game && !state.demo) toggleMute();
  // Y: el panel de emojis (a todos)
  if (e.code === 'KeyY' && !e.ctrlKey && !e.metaKey && !(e.target instanceof HTMLInputElement) && state.game && !state.demo && state.game.phase === 'playing') ui.toggleEmojis();
  // X: guardar tropas en la capital; Mayús+X: sacarlas
  if (e.code === 'KeyX' && !e.ctrlKey && !e.metaKey && !e.repeat && !(e.target instanceof HTMLInputElement) && state.game && !state.demo) bankTroops(e.shiftKey ? 'out' : 'in');
});

function applySettings() {
  const a = profile.ajustes;
  // Los emojis que tienes (de serie, ganados o comprados), para mandarlos en la partida
  ui.setEmojis(ownedEmojis(profile).map((x) => x.e));
  sound.setOptions({
    music: a.musica !== false,
    sfx: a.efectos !== false,
    musicVol: a.volMusica ?? 0.5,
    sfxVol: a.volEfectos ?? 0.8,
    masterVol: a.volGeneral ?? 1,
    muted: !!a.silencio,
  });
  vibrador.activa = a.vibracion !== false;
  const muteBtn = document.getElementById('btn-sonido');
  if (muteBtn) {
    muteBtn.setAttribute('aria-pressed', String(!!a.silencio));
    muteBtn.classList.toggle('silencio', !!a.silencio);
  }
  state.pointerOn = a.puntero !== false;
  if (state.renderer) {
    // Modo ligero en pantallas táctiles: sin viñeta y nombres recolocados con menos frecuencia
    state.renderer.lite = TOUCH;
    state.renderer.coop = state.coop;
    state.renderer.options = {
      badges: a.marcadores !== false,
      emojis: a.emojis !== false,
      pointer: state.pointerOn,
      animations: a.efectosMapa !== false && !quality.lite && !matchMedia('(prefers-reduced-motion: reduce)').matches,
      // Fronteras y terreno suaves de cerca: con los efectos del mapa (fuera en «Ahorro» o si el equipo no da)
      smooth: a.efectosMapa !== false && !quality.lite && quality.plain < 2,
      smoothFilter: quality.plain < 1,
      shake: a.temblor !== false,
      vignette: a.vineta !== false && !quality.lite,
      names: a.nombres,
      flags: a.banderas !== false,
      nameColor: nameColorOf(profile),
    };
    const P = quality.lite ? PARTICLES.baja || PARTICLES.normal : PARTICLES[a.particulas] || PARTICLES.normal;
    state.renderer.fx.max = P.max;
    state.renderer.fx.keep = P.keep;
    // Con nombres o banderas distintos, las placas se vuelven a dibujar
    state.renderer.lastLabelTime = 0;
  }
  // Resolución del mapa: si cambia, el lienzo se rehace con la nueva
  if (canvas.width !== Math.round(camera.viewW * currentDpr())) resize();
  if (fpsBox) fpsBox.hidden = !a.contadorFps;
  input.panSpeed = a.velCamara || 1;
  input.zoomSpeed = a.zoomRueda || 1;
  input.invertWheel = !!a.invertirRueda;
  ui.setAlwaysAdvanced?.(!!a.infoAvanzada);
  applyUiScale();
  document.documentElement.style.setProperty('--color-nombre', nameColorOf(profile));
  ui.redAlert = a.alerta !== false;
  ui.tips = a.consejos !== false;
  ui.objectives = a.objetivos !== false;
  ui.coop = state.coop;
  document.body.classList.toggle('sin-animaciones', a.animaciones === false);
}

// --------------------------------------------------------- multijugador

/** La partida en línea guardada para volver tras recargar ya no vale (se salió de ella o terminó). */
function forgetSession() {
  clearInterval(state.sessionTimer);
  state.sessionTimer = 0;
  clearSession();
  guardianRed.acaba();
}

function leaveOnline() {
  clearInterval(state.rematchWatch);
  forgetSession();
  const net = state.net;
  const sala = state.sala;
  // El anfitrión deja una partida en curso: avisa a todos (interrupción
  // explícita, no un corte) y sale un momento después, para que llegue el aviso
  const hostAbandon = !!(net && net.isHost && state.game && !state.demo && state.game.phase !== 'ended');
  if (hostAbandon) net.announceLeave('abandono');
  if (net) net.stop();
  if (state.oldNet) state.oldNet.stop();
  state.oldNet = null;
  state.net = null;
  if (sala) stopRecruiter();
  if (sala) {
    if (hostAbandon) setTimeout(() => sala.leave(), 400);
    else sala.leave();
  }
  state.sala = null;
  state.online = false;
  if (home.party) home.renderParty(null);
  if (state.pub || state.pubWant) {
    state.pub = null;
    state.pubWant = null;
    clearInterval(state.pubTimer);
    home.renderPublic(null);
  }
}

/**
 * Botones de la pantalla final en línea (DEV05): solo lo que se puede hacer.
 * `ended`: la ronda ha terminado (si no, te han derrotado y sigue para el resto).
 */
function onlineEndActions(ended) {
  if (!state.online) return {};
  const sala = state.sala;
  const host = !!(sala && sala.isHost);
  // Partida pública de la portada: sin revancha; se vuelve al inicio (y a la siguiente)
  if (state.pubPlaying) return { nueva: { hidden: true }, menu: { label: ended ? 'Volver al inicio' : 'Salir al inicio' } };
  if (!ended) return { nueva: { hidden: true }, menu: { label: host ? 'Salir (se interrumpe para todos)' : 'Salir a Multijugador' } };
  if (state.ranked || !sala) return { nueva: { hidden: true }, menu: { label: 'Volver a Multijugador' } };
  if (host) return { nueva: { label: 'Abrir revancha', title: 'Vuelve al vestíbulo con el mismo código, mapa y reglas; la próxima ronda tiene semilla nueva' }, menu: { label: 'Salir a Multijugador' } };
  const open = sala.rematchOpen();
  return { nueva: { label: open ? 'Unirse a la revancha' : 'Esperando la revancha…', disabled: !open, title: open ? '' : 'Cuando el anfitrión la abra, podrás unirte' }, menu: { label: 'Salir a Multijugador' } };
}

/**
 * Botones de la pantalla final. En una clasificatoria (contra la IA o en
 * línea): «Buscar otra partida» y «Ver historial» (C3); en el resto, los de
 * siempre (revancha contra la IA o la de la sala).
 */
function endActions(ended) {
  const a = onlineEndActions(ended);
  if (state.ranked && !state.pubPlaying) {
    a.nueva = { label: 'Buscar otra partida', title: state.ranked === 'sala' ? 'Vuelve a Competitivo y entra en la cola en línea' : 'Otra clasificatoria contra la IA' };
    a.historial = { label: 'Ver historial', title: 'Tus clasificatorias de esta cola' };
  }
  return a;
}

/**
 * De la pantalla final de una clasificatoria a Competitivo, en su cola: a
 * buscar otra partida (en línea: entra en la cola; contra la IA la empieza
 * `onRematch`) o a su historial.
 */
function rankedNext(what) {
  const queue = state.ranked === 'sala' ? 'sala' : 'ia';
  const wasOnline = state.online;
  if (wasOnline && stillPlaying() && !state.coop) humanIntent({ type: 'surrender' });
  finishGame();
  backToMenu();
  home.showRanked(queue, what === 'historial' ? 'historial' : '');
  if (what === 'buscar' && queue === 'sala' && !state.mm && !state.sala) toggleMatchmaking();
}

/** Invitado con la pantalla final abierta: el botón se activa cuando el anfitrión abre la revancha. */
function watchRematch() {
  clearInterval(state.rematchWatch);
  if (!state.online || !state.sala || state.sala.isHost || state.ranked) return;
  const sala = state.sala;
  state.rematchWatch = setInterval(() => {
    if (state.sala !== sala || !state.online) clearInterval(state.rematchWatch);
    else ui.setEndActions(endActions(true));
  }, 700);
}

/** De la pantalla final al vestíbulo de la misma sala (revancha). */
function backToRoom() {
  clearInterval(state.rematchWatch);
  finishGame();
  ui.hideEnd();
  const net = state.net;
  if (net && net.isHost) {
    // Un invitado rezagado aún puede pedir los últimos turnos de esta ronda: se atienden un minuto
    if (state.oldNet) state.oldNet.stop();
    state.oldNet = net;
    setTimeout(() => {
      net.stop();
      if (state.oldNet === net) state.oldNet = null;
    }, 60000);
  } else if (net) net.stop();
  state.net = null;
  state.online = false;
  state.ranked = null;
  backToMenu({ background: true });
  home.showLobby();
}

/** Anfitrión: abre la revancha en el mismo vestíbulo (DEV05). */
function openRematch() {
  const sala = state.sala;
  if (!sala || !sala.isHost) return;
  backToRoom();
  sala.reopen();
}

/** Invitado: vuelve a la sala para la revancha (hay que confirmar «Estoy listo» otra vez). */
function joinRematch() {
  const sala = state.sala;
  if (!sala || sala.isHost || !sala.rematchOpen()) return;
  backToRoom();
  sala.rejoin();
}

/** Ajustes de partida por defecto para una sala (los del jugador). */
function defaultRoomSettings() {
  // La configuración de las salas, aparte de la de la IA (DEV10)
  const c = profile.ajustes.online;
  return {
    bots: Math.min(60, c.bots),
    mapSize: c.mapa,
    difficulty: c.dificultad,
    rules: { ...DEFAULT_RULES, ...migrateRules(c.reglas) },
  };
}

// ------------------------------------------------------- emparejamiento

/** «Buscar partida» en línea: entra en la cola (o sale, si ya estaba). */
async function toggleMatchmaking() {
  if (state.mm) {
    // (cuánto se esperó antes de dejar de buscar: estadística anónima de la cola)
    telemetry.count('cola_cancela', queueWaitBucket((Date.now() - (state.mmSince || Date.now())) / 1000));
    stopMatchmaking();
    return;
  }
  if (!(await conRed()) || state.mm || (state.game && !state.demo)) return;
  const r = profile.rangoOnline;
  const reward = ensureSeason(r);
  if (reward) grantSeasonReward(reward, r);
  state.mmSince = Date.now();
  const found = () => telemetry.count('cola_espera', queueWaitBucket((Date.now() - state.mmSince) / 1000));
  state.mm = new Matchmaker(transport, {
    version: RULES_FINGERPRINT,
    mmr: r.mmr,
    newCode: newRoomCode,
    onUpdate: (info) => home.setSearch(info),
    onHost: (code, members) => {
      found();
      // La sala espera LOBBY_WAIT_MS con los jugadores dentro: el mismo
      // emparejador sigue avisando a más gente de la cola (recruiter)
      const deadline = Date.now() + LOBBY_WAIT_MS;
      state.recruiter = state.mm;
      state.recruiter.onRecruit = (peers) => state.match?.code === code && state.match.expect.push(...peers);
      state.mm = null;
      state.match = { code, host: true, expect: [...members], deadline };
      home.setSearch(null, 'encontrada');
      sound.play('listo', 0.9, 0);
      openSala(code, true, {
        settings: rankedRoomSettings(),
        info: { nombre: 'Clasificatoria', visibilidad: 'enlace', plazas: MATCH_SEATS, espera: deadline },
      }).catch(() => {
        state.match = null;
        stopRecruiter();
        home.flash?.('No se ha podido crear la sala. Vuelve a buscar partida.');
      });
    },
    onJoin: (code) => {
      found();
      state.mm = null;
      state.match = { code, host: false };
      home.setSearch(null, 'encontrada');
      sound.play('listo', 0.9, 0);
      openSala(code, false, { auto: true });
    },
  });
  state.mm.start();
}

function stopMatchmaking() {
  state.mm?.stop();
  state.mm = null;
  home.setSearch(null);
}

/** Deja de avisar a gente de la cola para la sala que espera. */
function stopRecruiter() {
  state.recruiter?.stop();
  state.recruiter = null;
}

/** Configuración fija de una sala clasificatoria en línea. */
function rankedRoomSettings() {
  return { bots: RANKED_ROOM.bots, mapSize: RANKED_ROOM.mapSize, difficulty: RANKED_ROOM.difficulty, rules: { ...DEFAULT_RULES, profile: RANKED_ROOM.profile, ...RANKED_FIXED_RULES }, clasificatoria: true };
}

/**
 * Escuadra (clasificatoria con amigos): una sala clasificatoria para tu
 * grupo que vive en la propia página Competitivo (tú en el centro, tus amigos
 * a los lados). Invitas con «+» y, cuando estéis, «Buscar partida» la llena
 * con gente de la cola de rango parecido (30 s) y empieza sola. Mientras,
 * puedes moverte por el menú.
 */
async function startRankedGroup() {
  if (state.sala && home.party) return;
  if (!(await conRed())) {
    home.renderParty(null);
    return;
  }
  if ((state.sala && home.party) || (state.game && !state.demo)) return; // (mientras conectaba)
  if (state.mm) {
    stopMatchmaking();
    home.flash?.('Búsqueda cancelada: invita a tu escuadra y buscad juntos.');
  }
  const code = newRoomCode();
  state.match = { code, host: true, group: true, expect: [], deadline: 0 };
  openSala(code, true, {
    settings: rankedRoomSettings(),
    info: { nombre: `Escuadra de ${roomName(profile.nombre, RECRUIT_TAG)}`.slice(0, 28), visibilidad: 'enlace', plazas: MATCH_SEATS, grupo: true },
    party: true,
  }).catch(() => {
    state.match = null;
    home.renderParty(null);
    home.flash?.('No se ha podido crear la escuadra. Revisa la conexión y vuelve a intentarlo.');
  });
}

/** «Buscar partida» del líder de la escuadra: con amigos, rivales para la sala; solo, la cola normal. */
function searchAsParty() {
  const sala = state.sala;
  if (!sala || !sala.isHost || !home.party) return;
  if (sala.status().players.length <= 1) {
    // Nadie más en la escuadra: mejor la cola normal (entras en las salas de los demás)
    state.match = null;
    leaveOnline();
    toggleMatchmaking();
    return;
  }
  searchRivals();
}

/** Sala clasificatoria con amigos: el anfitrión busca rivales en la cola (30 s) y empieza solo. */
function searchRivals() {
  const sala = state.sala;
  const m = state.match;
  if (!sala || !sala.isHost || !m || m.code !== sala.code || m.deadline) return;
  const r = profile.rangoOnline;
  const deadline = Date.now() + LOBBY_WAIT_MS;
  m.deadline = deadline;
  // Un grupo cuenta con la media de su MMR (los demás, firmados en la sala)
  const claims = sala.rankClaims ? [...sala.rankClaims().values()] : [];
  const mmrs = [r.mmr, ...claims.map((c) => c.mmr).filter(Number.isFinite)];
  const mmr = mmrs.reduce((a, b) => a + b, 0) / mmrs.length;
  const already = sala.status().players.filter((p) => !p.isMe).map((p) => p.peer);
  stopRecruiter();
  state.recruiter = new Matchmaker(transport, { version: RULES_FINGERPRINT, mmr, newCode: newRoomCode });
  state.recruiter.recruit(sala.code, { para: already, until: deadline, seats: sala.info.plazas, onRecruit: (peers) => state.match?.code === sala.code && state.match.expect.push(...peers) });
  // Quién va en la escuadra: los que entren después son rivales
  sala.setInfo({ espera: deadline, escuadra: sala.status().players.map((p) => p.peer), sinRivales: false });
  sound.play('listo', 0.7, 0);
  if (home.party) home.renderParty(sala, transport.kind);
}

/**
 * Sala formada por el emparejamiento: los invitados se marcan listos solos y
 * el anfitrión empieza en cuanto están todos (o, pasado el plazo, con los que
 * haya; si no ha venido nadie, vuelve a la cola).
 */
function autoMatch(sala) {
  const m = state.match;
  if (!m || m.code !== sala.code || sala.started || sala.countdown) return;
  if (!m.host) {
    if (!sala.observer && !sala.myReadyValid()) sala.setReady(true);
    return;
  }
  // Clasificatoria con amigos: espera a que el anfitrión pulse «Buscar rivales»
  if (!m.deadline) return;
  const st = sala.status();
  // Espera a que entre más gente (LOBBY_WAIT_MS) salvo que la sala se llene.
  // Quién va en la escuadra lo dice la propia sala (los que estaban al buscar):
  // los demás son rivales, y sin ninguno no hay clasificatoria (C2)
  const mates = new Set(sala.roomInfo().escuadra);
  const squad = m.group ? Math.max(1, st.players.filter((p) => mates.has(p.peer)).length) : 1;
  const what = lobbyDecision({ total: st.total, seats: st.seats, canStart: st.canStart, squad, now: Date.now(), deadline: m.deadline });
  if (what === 'empezar') {
    stopRecruiter();
    sala.beginCountdown();
  } else if (what === 'sin-rivales') {
    // Solo está la escuadra: no empieza (una escuadra sola no puntúa). Se deja
    // de buscar y el líder decide: volver a buscar o jugar una sala normal
    m.deadline = 0;
    stopRecruiter();
    sala.setInfo({ espera: 0, escuadra: [], sinRivales: true });
    telemetry.count('cola_fin', 'sin_rivales');
    sound.play('error', 0.6, 0);
    if (home.party) home.renderParty(sala, transport ? transport.kind : undefined);
    home.flash?.(NO_RIVALS_TEXT);
  } else if (what === 'nadie') {
    // No ha venido nadie: fuera de la sala y otra vez a la cola
    state.match = null;
    stopRecruiter();
    leaveOnline();
    home.show();
    home.go('competitivo', { replace: true, porton: false });
    toggleMatchmaking();
  }
}

/**
 * Abre una sala. Anfitrión: con la configuración y los datos del formulario
 * «Crear sala» (si falla, lanza el error para que el formulario lo muestre).
 * Invitado: entra como observador y, si se puede, ocupa su plaza (con
 * `auto`, al momento; desde un enlace, tras pulsar «Unirme» en la ficha).
 */
async function openSala(code, isHost, { settings = null, info = null, auto = true, party = false, pub = null } = {}) {
  if (!transport && !(await conexion.pide())) throw new Error('Sin conexión para el multijugador.');
  if (state.match?.code !== code) {
    state.match = null;
    if (state.mm) stopMatchmaking();
  }
  leaveOnline();
  const sala = new Sala(transport, { code, isHost, me: { ...myIdentity(), name: roomName(profile.nombre, RECRUIT_TAG) }, settings: settings || defaultRoomSettings(), info });
  state.sala = sala;
  // Partida pública de la portada: se espera en la propia portada (su tarjeta)
  if (pub) state.pub = { lobby: pub, sala };
  // (doc-2.4) El anfitrión se fue del vestíbulo: ahora lo eres tú (la sala sigue).
  // En una partida pública da igual quién la abra: sin aviso
  sala.onHostChange = (on, claimed) => {
    if (state.sala === sala && on && !claimed && !pub) home.flash?.('El anfitrión se ha ido: ahora eres el anfitrión de la sala');
  };
  // Tu rango, firmado para esta sala (en una clasificatoria, los demás lo usan en el Elo)
  try {
    const ident = await getIdentity();
    const r = profile.rangoOnline;
    const signed = ident ? await signClaim(claimText(code, r.mmr, r.puntos), ident) : null;
    if (signed) sala.rankClaim = { mmr: Math.round(r.mmr), puntos: r.puntos, ...signed };
  } catch {
    /* sin WebCrypto: sin firma (cuenta como 1000) */
  }
  const kind = transport.kind;
  // ¿Es una escuadra? La tuya o, de invitado, la clasificatoria en grupo de un
  // amigo (no la de un rival que te ha traído la cola): se ve en Competitivo
  const isParty = () => {
    if (party) return true;
    if (sala.isHost || (state.match && state.match.code === code)) return false;
    const s = sala.hostSettings();
    return !!(s && s.clasificatoria && sala.roomInfo().grupo);
  };
  const render = (status = '') => {
    if (state.sala !== sala || sala.started) return;
    if (pub) {
      renderPublicRoom(sala, status);
      return;
    }
    if (sala.observer) {
      let entry = sala.entryState();
      if (auto && entry.estado === 'lista') {
        sala.join().then(() => render());
        return;
      }
      // Otra versión del juego: si hay una más nueva publicada, es la tuya la
      // vieja (se actualiza sola y vuelve a esta invitación); si no, la del anfitrión
      if (entry.estado === 'version') {
        if (state.updateCheck === undefined) {
          state.updateCheck = null;
          checkForUpdate().then((v) => {
            state.updateCheck = v;
            if (v === 'nueva') setTimeout(() => location.reload(), 900);
            render();
          });
        }
        if (state.updateCheck === 'nueva') entry = { ...entry, estado: 'actualizando' };
        else if (state.updateCheck === 'igual') entry = { ...entry, estado: 'version-anfitrion' };
      }
      home.renderEntry(sala, entry);
    } else if (isParty()) {
      // En la escuadra se está listo sin más (el líder busca la partida)
      if (!sala.isHost && !sala.myReadyValid()) sala.setReady(true);
      if (!home.party) {
        // Entrar por el enlace ya está hecho: fuera de la dirección (una recarga no vuelve a pedirlo)
        state.pendingEntry = null;
        const clean = () => {
          if (!new URLSearchParams(location.search).has('sala')) return;
          const url = new URL(location.href);
          for (const k of ['sala', 'b']) url.searchParams.delete(k);
          history.replaceState(history.state, '', url);
        };
        home.enterParty();
        // (al cerrar la ficha se vuelve atrás en el historial: se limpia también después)
        clean();
        setTimeout(clean, 700);
      }
      home.renderParty(sala, kind, status);
    } else home.renderLobby(sala, kind, status);
  };
  sala.onChange = () => {
    render();
    autoMatch(sala);
    autoPublic(sala);
  };
  if (pub) {
    clearInterval(state.pubTimer);
    state.pubTimer = setInterval(() => {
      if (state.sala !== sala || sala.started || state.pub?.sala !== sala) clearInterval(state.pubTimer);
      else {
        autoPublic(sala);
        render();
      }
    }, 500);
  }
  // Sala del emparejamiento: comprobar también con el reloj (plazo para que lleguen)
  if (state.match?.code === code) {
    clearInterval(state.matchTimer);
    state.matchTimer = setInterval(() => {
      if (state.sala !== sala || sala.started || state.match?.code !== code) clearInterval(state.matchTimer);
      else autoMatch(sala);
    }, 1000);
  }
  sala.onStart = (payload, hostPeer) => {
    stopRecruiter();
    home.hideCountdown();
    beginOnlineGame(sala, payload, hostPeer).catch((err) => state.sala === sala && startFailed(err));
  };
  sala.onCountdown = (ms, motivo) => {
    if (state.sala !== sala) return;
    if (ms) home.showCountdown(ms);
    else {
      home.hideCountdown();
      render(motivo ? `Inicio cancelado: ${motivo}.` : '');
    }
  };
  sala.onConnection = (on) => {
    if (state.sala !== sala || sala.started) return;
    render(on ? '' : 'Reconectando… (tu plaza se guarda unos segundos)');
  };
  // El anfitrión simula con otra versión de las reglas: no se empieza
  sala.onVersionMismatch = (theirs, mine) => {
    if (state.sala !== sala) return;
    render(`La sala usa otra versión del juego (${theirs}; la tuya, ${mine}). Recargad la página los dos y volved a entrar.`);
  };
  if (pub) home.renderPublic(sala, { lobby: pub, estado: 'entrando' });
  else if (party) home.renderParty(sala, kind, 'Preparando tu escuadra…');
  else home.showLobby();
  if (!isHost && !pub) home.renderEntry(sala, { estado: 'buscando' });
  try {
    await sala.open({ observer: !isHost });
  } catch (err) {
    if (state.sala === sala) state.sala = null;
    const c = err && err.code;
    const why =
      c === 'not_permitted'
        ? 'No tienes permiso para jugar online en este enlace (hace falta acceso de colaborador).'
        : c === 'limit_reached'
          ? 'Hay demasiadas salas abiertas ahora mismo. Inténtalo en un momento.'
          : 'No se ha podido abrir la sala.';
    if (pub) {
      leaveOnline();
      home.flash?.(`${why} Vuelve a intentarlo en un momento.`);
      return;
    }
    if (isHost) {
      if (party) home.renderParty(null);
      else home.hideLobby();
      throw new Error(why);
    }
    if (!state.pendingEntry) state.pendingEntry = code;
    home.renderEntry(sala, { estado: 'error', detalle: why });
    return;
  }
  render();
  if (!isHost && !pub) {
    // Sin anfitrión a la vista: la ficha dirá que la sala no existe o se ha cerrado
    setTimeout(() => state.sala === sala && !sala.started && render(), 12200);
  }
}

// --------------------------------------------------- partidas públicas

/**
 * «Unirse» a una partida pública de la portada (src/publicas.js). Si alguien
 * ya la ha abierto (su anuncio está en el vestíbulo), se entra en su sala;
 * si no, la abres tú. Mientras, se espera en la propia portada.
 */
async function joinPublic(id) {
  const lobby = lobbyFromId(id, RULES_FINGERPRINT);
  if (!lobby || state.loading) return;
  if (state.pubWant === id || (state.pub && state.pub.lobby.id === id)) return;
  const tarde = () => lobby.startsAt - Date.now() <= PUBLIC_CUTOFF_MS;
  if (tarde()) {
    home.flash?.(frase('publica.tarde'));
    return;
  }
  conexion.pide(); // (se conecta mientras se pregunta el nombre)
  // El nombre, antes de entrar (es el que ven los demás en la sala)
  try {
    await askName();
  } catch (err) {
    reportError(err, 'pedir el nombre');
  }
  if (state.mm) stopMatchmaking();
  sound.play('listo', 0.6, 0);
  if (!transport) {
    // La tarjeta dice «Conectando…» y entra sola (otro toque, o irse a otra cosa, lo deja)
    state.pubWant = id;
    home.renderPublic(null, { lobby, estado: 'conectando' });
    const t = await conexion.pide();
    if (state.pubWant !== id) return;
    state.pubWant = null;
    if (!t || tarde()) {
      home.renderPublic(null);
      home.flash?.(t ? frase('publica.tarde') : frase('red.sin-partidas'));
      return;
    }
  }
  // ¿La ha abierto alguien? Recién conectado aún no se oye a nadie: lo dice la
  // consulta de la portada y, si no se sabe, se entra a mirar (y se abre si no hay nadie)
  const aviso = esperan.sabe(id);
  const hasHost = publicCounts(openRooms(transport)).has(id) || aviso > 0 || (aviso === null && Date.now() - state.redDesde < PUBLIC_CLAIM_MS);
  await openSala(lobby.code, !hasHost, { settings: publicSettings(lobby), info: publicInfo(lobby), auto: true, pub: lobby }).catch((err) => {
    leaveOnline();
    home.renderPublic(null);
    home.flash?.(err && err.message ? err.message : 'No se ha podido entrar en la partida.');
  });
}

/** «Salir» de la partida pública en la que esperas. */
function leavePublic() {
  if (!state.pub && !state.pubWant) return;
  leaveOnline();
  sound.play('cancelar', 0.6, 0);
}

/** Estado de tu partida pública en la portada. */
function renderPublicRoom(sala, status = '') {
  const p = state.pub;
  if (!p || p.sala !== sala) return;
  if (sala.observer) {
    const entry = sala.entryState();
    if (entry.estado === 'lista') {
      sala.join().then(() => state.pub?.sala === sala && renderPublicRoom(sala));
      home.renderPublic(sala, { lobby: p.lobby, estado: 'entrando' });
      return;
    }
    if (entry.estado === 'empezada' || entry.estado === 'llena' || entry.estado === 'version') {
      const why = entry.estado === 'llena' ? 'Esa partida se ha llenado' : entry.estado === 'empezada' ? 'Esa partida acaba de empezar' : 'Esa partida usa otra versión del juego';
      leaveOnline();
      home.flash?.(`${why}: únete a la siguiente.`);
      return;
    }
    home.renderPublic(sala, { lobby: p.lobby, estado: 'entrando' });
    return;
  }
  home.renderPublic(sala, { lobby: p.lobby, estado: sala.countdown ? 'cuenta' : 'dentro', status });
}

/**
 * Lo que hace tu partida pública con el reloj (cada medio segundo y con cada
 * cambio de la sala): abrirla si nadie la ha abierto, marcarte listo y, si
 * eres el anfitrión, empezar a su hora con los que haya (o llena, antes). Si
 * a la hora no ha venido nadie más, se juega contra la IA con sus reglas.
 */
function autoPublic(sala) {
  const p = state.pub;
  if (!p || p.sala !== sala || state.sala !== sala || sala.started) return;
  const lobby = p.lobby;
  const now = Date.now();
  if (sala.observer) {
    // Nadie la ha abierto todavía (o su anuncio era viejo): la abres tú
    if (!sala.host() && sala.openedAt && now - sala.openedAt >= PUBLIC_CLAIM_MS) sala.claimHost();
    return;
  }
  if (!sala.isHost) {
    if (!sala.myReadyValid()) sala.setReady(true);
    // Pasada la hora sin que el anfitrión empiece ni ceda: contra la IA
    if (now > lobby.startsAt + 15000) soloPublic(lobby, 'La partida no ha llegado a empezar: juegas contra la IA con las mismas reglas.');
    return;
  }
  if (sala.countdown) return;
  const st = sala.status();
  const ready = st.players.filter((x) => x.ready && !x.stale && x.versionOk);
  const full = st.total >= st.seats && ready.length >= st.total;
  if (!full && now < lobby.startsAt - COUNTDOWN_MS) return;
  if (ready.length >= MIN_HUMANS) sala.beginCountdown({ partial: true });
  else if (now >= lobby.startsAt) soloPublic(lobby);
}

/** Nadie más a la hora: la misma partida contra la IA. */
function soloPublic(lobby, why = 'Nadie más se ha unido a tiempo: juegas contra la IA con las mismas reglas.') {
  leaveOnline();
  const s = publicSettings(lobby);
  home.flash?.(why, true);
  startGame({ mapSize: s.mapSize, bots: s.bots, difficulty: s.difficulty, rules: s.rules, title: `${lobby.nombre} · ${lobby.mapaNombre}` });
}

/**
 * ¿Hay publicada una versión más nueva que la que corre? Compara la huella de
 * esta página con la del index.html del servidor (sin caché): en el juego
 * empaquetado (la web), el sello de compilación (`<meta name="trinchera-build">`);
 * con los módulos sueltos (desarrollo), la huella de main.js.
 * 'nueva' | 'igual' | null (no se sabe: sin red o sin huella).
 */
async function checkForUpdate() {
  try {
    if (!/^https?:$/.test(location.protocol)) return null;
    const build = document.querySelector('meta[name="trinchera-build"]')?.getAttribute('content');
    const module = document.querySelector('script[type="module"][src*="main.js?v="]')?.getAttribute('src')?.match(/v=([0-9a-f]+)/)?.[1];
    if (!build && !module) return null;
    const res = await fetch(`${location.pathname}?actualizar=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const html = await res.text();
    const theirs = build ? html.match(/<meta name="trinchera-build" content="([^"]*)"/)?.[1] : html.match(/src="\.\/src\/main\.js\?v=([0-9a-f]+)"/)?.[1];
    if (!theirs) return null;
    return theirs === (build || module) ? 'igual' : 'nueva';
  } catch {
    return null;
  }
}

/** Enlace de invitación: esta página con ?sala=CÓDIGO (y el servidor de salas usado). */
function inviteLink(sala) {
  const code = sala.code.toUpperCase();
  if (!transport || transport.kind === 'claude' || !/^https?:$/.test(location.protocol)) return null;
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('sala', code);
  if (transport.kind === 'mqtt') {
    if (transport.brokerIndex >= 0) url.searchParams.set('b', String(transport.brokerIndex));
    else url.searchParams.set('broker', transport.brokerUrl);
  }
  if (transport.kind === 'local') url.searchParams.set('red', 'local');
  return url.toString();
}

function copyText(text, ok, fail) {
  if (navigator.clipboard && window.isSecureContext !== false) navigator.clipboard.writeText(text).then(ok, fail);
  else fail();
}

/**
 * `reentry`: se vuelve a una partida ya empezada tras recargar ({ pub: su
 * partida pública, si lo era; foto: la que se guardó en este dispositivo, si
 * la hay; sin ella se repite desde el primer turno }).
 */
async function beginOnlineGame(sala, payload, hostPeer, { reentry = null } = {}) {
  if (state.sala !== sala) return;
  // La sala del emparejamiento ya ha empezado (y la escuadra, con ella)
  state.match = null;
  clearInterval(state.matchTimer);
  home.renderParty(null);
  const pub = reentry ? reentry.pub || null : state.pub && state.pub.sala === sala ? state.pub.lobby : null;
  const myPeer = sala.myPeer();
  const index = payload.players.findIndex((p) => p.peer === myPeer);
  if (index < 0) {
    if (reentry) {
      leaveOnline();
      return;
    }
    if (pub) {
      leaveOnline();
      home.flash?.('Llegaste justo cuando empezaba: únete a la siguiente partida pública.');
      return;
    }
    home.renderLobby(sala, transport.kind, 'La partida ha empezado sin ti (la sala estaba llena). Crea otra sala.');
    return;
  }
  // Partida pública: ya no se espera en la portada
  state.pubPlaying = pub;
  if (pub) {
    state.pub = null;
    clearInterval(state.pubTimer);
    home.renderPublic(null);
  }
  state.online = true;
  // Sala clasificatoria: cuenta para el rango (si te rindes o sales, tu puesto de retirada)
  state.ranked = payload.settings.clasificatoria ? 'sala' : null;
  state.rankedDone = false;
  state.rankedVoid = false;
  state.rankedVoidDesync = false;
  state.rankedFrozen = false;
  state.rankOut = null;
  state.lastOpts = null;
  // Rango de cada uno (sala clasificatoria): el que anuncian firmado para esta sala
  const rankPoints = new Map();
  let ranksReady = Promise.resolve();
  if (state.ranked) {
    // Identificador de la partida (el mismo para todos): su resultado se aplica una vez (DEV07)
    state.rankedMatch = `${sala.code}.${payload.ronda}.${payload.seed >>> 0}`;
    // (con las reglas de la sala: van en el informe de la partida al servidor, C5)
    state.rankedRules = reportRules(roomRuleset(payload.settings.rules));
    profile.rangoOnline.pendiente = { tipo: 'sala', inicio: Date.now(), partida: state.rankedMatch, reglas: state.rankedRules };
    saveProfile(profile);
    // MMR de los demás: el que anuncian firmado para esta sala (si no cuadra, 1000)
    state.rankedMmr = new Map();
    // Y la clave con la que lo firman: identifica a cada uno en el informe de la partida
    state.rankedIds = new Map();
    // (de vuelta tras recargar, se da un momento a que lleguen los rangos que anuncian los demás)
    ranksReady = (reentry ? new Promise((r) => setTimeout(r, 1500)) : Promise.resolve()).then(() => {
      const claims = sala.rankClaims();
      return Promise.all(payload.players.map(async (p) => {
        const v = await verifiedRank(sala.code, claims.get(p.peer)).catch(() => null);
        state.rankedMmr.set(p.peer, v ? v.mmr : 1000);
        if (v) rankPoints.set(p.peer, v.puntos);
        if (v) state.rankedIds.set(p.peer, v.id);
      }));
    }).then(() => {
      // Con quién te mides queda guardado desde el principio: si cierras antes
      // de que haya puestos, cuenta como el último frente a todos ellos (C2)
      const p = profile.rangoOnline.pendiente;
      if (!p || p.partida !== state.rankedMatch || p.rivales) return;
      p.rivales = payload.players.filter((x) => x.peer !== myPeer).map((x) => ({ mmr: Math.round(state.rankedMmr.get(x.peer) ?? 1000), place: 0, ...(state.rankedIds.get(x.peer) ? { id: state.rankedIds.get(x.peer), vivo: 1 } : {}) }));
      saveProfile(profile);
    });
  }
  // La simulación espera a la sincronización (si no, cada uno avanzaría por su cuenta)
  state.holdSim = true;
  const foto = reentry?.foto || null;
  const game = await withLoading(
    // En un mapa generado, la semilla que reparte el anfitrión (la misma para todos, DEV10)
    `${mapLabel(payload.settings.mapSize)}${REAL_MAPS[payload.settings.mapSize] ? '' : ` · semilla ${payload.seed >>> 0}`} · ${transport && transport.kind === 'local' ? 'prueba local' : 'online'}`,
    [
      mapStep(payload.settings.mapSize, payload.seed),
      foto ? reviveStep(foto.partida, payload.settings.mapSize) : nationsStep({
        seed: payload.seed,
        mapSize: payload.settings.mapSize,
        bots: payload.settings.bots,
        difficulty: payload.settings.difficulty,
        rules: payload.settings.rules,
        humans: payload.players,
        localIndex: index,
      }),
      // Los rangos de los demás (para la presentación), con la carga aún delante:
      // antes se esperaban después y el mapa pelado asomaba hasta casi 1 s
      { label: 'Pasando revista…', name: 'Revista', icon: 'revista', run: async (game) => (await Promise.race([ranksReady, new Promise((r) => setTimeout(r, 900))]), game) },
    ],
    { minMs: 500, onReady: hideScreensForGame }, // online no hay que hacer esperar al resto
  );
  if (state.sala !== sala) return;
  // La partida entra (red y HUD) mientras la presentación se desvanece, una sola vez
  let entered = false;
  const enter = () => {
    if (entered || state.sala !== sala || state.game !== game) return;
    entered = true;
    startOnlineGame(sala, game, payload, { index, hostPeer, myPeer, reentry });
  };
  // De vuelta a una partida en marcha: sin presentación, directo a alcanzarla
  if (reentry) {
    enter();
    return;
  }
  // Presentación (3 s): los participantes de la sala (y su rango en la clasificatoria) y las naciones.
  // Dura lo mismo para todos; el anfitrión espera además a que todos hayan cargado.
  {
    const nations = nationsOf(game);
    const prof = PROFILES[game.rules.profile]?.name || 'Clásico';
    const ranked = !!state.ranked;
    const grupos = coopGroups(payload.players.length, game.rules.coop);
    const colorDe = (i) => rgbToHex(game.players[grupos.findIndex((g) => g.includes(i)) + 1].color);
    await presentMatch({
      kicker: ranked ? `Sala clasificatoria · en línea · ${seasonName(profile.rangoOnline.temporada)}` : `Multijugador · sala ${sala.code.toUpperCase()}`,
      title: mapLabel(payload.settings.mapSize),
      details: `${plural(payload.players.length, 'jugador', 'jugadores')} · ${plural(nations.length, 'nación de la IA', 'naciones de la IA')} · perfil ${prof}`,
      players: payload.players.map((p, i) => ({
        ...p,
        nameColor: nameColorOf({ colorNombre: p.nameColor, color: colorDe(i) }),
        me: p.peer === myPeer,
        rank: ranked ? (p.peer === myPeer ? { points: profile.rangoOnline.puntos, placing: inPlacement(profile.rangoOnline) } : rankPoints.has(p.peer) ? { points: rankPoints.get(p.peer), placing: false } : { points: 0, placing: true }) : null,
      })),
      nations,
      ranked,
      ms: 3000,
      skippable: false,
      sound,
      onEnd: enter,
    });
  }
  enter();
}

/** Cada segundo, cómo está la conexión de cada jugador: la lista (senal-ui.js) y la marca en la clasificación de quien la tiene mal. */
function pintaConexiones(now) {
  if (now - (state.redAt || 0) < 1000) return;
  state.redAt = now;
  const { net, game, nicks } = state;
  const lista = net.conexiones().map((c) => ({ ...c, nick: nicks.get(c.peer), color: rgbToCss(game.players[c.playerId].color) }));
  conexionUI.pinta(lista);
  const senales = new Map();
  for (const c of lista) senales.set(c.playerId, peorSenal([senales.get(c.playerId), c.senal]));
  ui.senales = senales;
}

/** La red de la partida en línea (lockstep), sus avisos y la entrada en partida. */
function startOnlineGame(sala, game, payload, { index, hostPeer, myPeer, reentry = null }) {
  const foto = reentry?.foto || null;
  if (foto) {
    // Lo que deja dicho createGame, y a mirar donde se estaba mirando
    state.config = foto.extra.config;
    state.coop = foto.extra.coop;
    vuelveAMirar(foto.extra.camara);
  }
  // Los humanos se añaden primero: el jugador i tiene id i + 1 (en cooperativo,
  // cada pareja comparte el id de su nación)
  const groups = coopGroups(payload.players.length, game.rules.coop);
  const playerOf = (i) => groups.findIndex((g) => g.includes(i)) + 1;
  const peerToPlayer = new Map(payload.players.map((p, i) => [p.peer, playerOf(i)]));
  state.nicks = new Map(payload.players.map((p) => [p.peer, p.name]));
  // De vuelta tras recargar: siempre como invitado (si el anfitrión era yo, ya lo lleva otro), desde la foto o desde cero
  const llevaba = foto ? foto.red.hostPeer : hostPeer;
  state.net = new NetSync(sala.room, game, { isHost: reentry ? false : sala.isHost, hostPeer: reentry && llevaba === myPeer ? null : llevaba, myPlayerId: playerOf(index), peerToPlayer, mySlot: index, peerToSlot: new Map(payload.players.map((p, i) => [p.peer, i])), myPeer, smooth: true, ronda: payload.ronda || 1, slice: NET_SLICE, succession: payload.players.map((p) => p.peer), reentry: !!reentry, foto: foto?.red, estado: () => ({ movil: TOUCH, oculto: document.hidden }) });
  // Y la foto de cómo va, para volver a ella sin repetirla entera
  const guardaFotos = () => {
    guardianRed.empieza(game, idEnLinea({ code: sala.code, payload, peer: myPeer }), datosEnLinea);
    limpiaEnLinea();
  };
  if (reentry) guardaFotos();
  // La foto no era la partida de los demás (muy raro): se vuelve sin ella
  state.net.onFotoMala = () => {
    if (state.game !== game || state.sala !== sala) return;
    state.net = null;
    beginOnlineGame(sala, payload, hostPeer, { reentry: { pub: reentry.pub } }).catch((err) => state.sala === sala && startFailed(err, { volver: true }));
  };
  // Para volver si se recarga la página: se guarda en esta pestaña (reentrada.js).
  // Solo con identidad de clave (en la web): es lo que permite seguir siendo el mismo jugador
  if (!reentry) {
    const ident = transport && transport.identity;
    const pub = state.pubPlaying;
    if (ident && typeof ident.save === 'function') {
      ident.save().then(
        (key) => {
          if (!state.net || state.game !== game || game.phase === 'ended') return;
          if (saveSession({ version: RULES_FINGERPRINT, code: sala.code, peer: myPeer, key, payload, hostPeer, pub: pub ? pub.id || null : null })) guardaFotos();
        },
        () => {},
      );
    }
  }
  clearInterval(state.sessionTimer);
  state.sessionTimer = setInterval(() => (state.game === game && game.phase !== 'ended' ? touchSession() : forgetSession()), 20000);
  // Desincronización: se dice claro y, si es tu equipo el que ya no coincide,
  // la clasificatoria no cuenta (antes era solo una nota pequeña y contaba)
  state.net.onDesync = (who) => {
    if (state.game !== game || game.phase === 'ended') return;
    if (who === 'yo') {
      // Clasificatoria: se anula mientras queden anulaciones esta temporada; agotadas,
      // cuenta como retirada en el último puesto guardado antes de desincronizarse (C2)
      const spare = state.ranked ? canVoidDesync(queueRank(state.ranked)) : false;
      if (state.ranked && !state.rankedFrozen) {
        notePendingPlace(); // (el último puesto fiable: desde aquí tu partida ya no es la de los demás)
        state.rankedFrozen = true;
        if (spare) {
          state.rankedVoid = true;
          state.rankedVoidDesync = true;
          state.rankedVoidReason = 'Tu partida se desincronizó de la del anfitrión';
        }
      }
      ui.hint(!state.ranked ? 'Tu partida ya no coincide con la de los demás: lo que ves puede ser distinto' : state.rankedVoid ? 'Tu partida ya no coincide con la de los demás: no contará para tu rango' : 'Tu partida ya no coincide con la de los demás: contará como retirada (ya no te quedan anulaciones por desincronización esta temporada)', 'danger');
    } else ui.hint('Un jugador se ha desincronizado: su partida ya no coincide con la tuya', 'warn');
  };
  // (doc-2.4) Si se va el anfitrión, el siguiente toma el relevo y la partida sigue
  state.net.onHostChange = ({ next, me, done, relieved, back, reason, cedido }) => {
    // (repitiendo la partida tras volver a entrar, estos cambios ya pasaron: sin avisos)
    if (state.game !== game || game.phase === 'ended' || state.net?.recovering) return;
    const name = payload.players.find((p) => p.peer === next)?.name || 'otro jugador';
    // Volví de un corte y, mientras, otro tomó el relevo: sigo de invitado (antes seguía a solas con otra partida)
    if (cedido) ui.hint(frase('relevo.cedido', { nick: name }));
    else if (relieved) ui.hint(`Tu conexión se cortó y ${name} lleva ahora la partida: sigues como invitado`, 'warn');
    else if (back) ui.hint('El anfitrión ha vuelto: la partida sigue con él', 'good');
    else if (!done && reason === 'cedo') ui.hint(me ? frase('relevo.te-toca') : frase('relevo.cambia', { nick: name }));
    else if (!done) ui.hint(me ? 'El anfitrión se ha ido: tomas el relevo y la partida sigue' : `El anfitrión se ha ido: ${name} toma el relevo y la partida sigue`, 'warn');
    else if (me && reason !== 'cedo') ui.hint('Ahora eres el anfitrión: la partida sigue', 'good');
  };
  // La partida siguió sin mí y ya no se puede alcanzar (antes: «Esperando al
  // anfitrión…» para siempre, o una partida distinta sin saberlo). Se dice
  // claro por qué, con el informe de lo jugado. En una clasificatoria cuenta
  // como retirada en el puesto en que ibas, igual que cerrar la página (C2:
  // antes se anulaba, y cortar la conexión libraba de una derrota)
  state.net.onDropped = (why) => {
    if (game.phase === 'ended' || state.game !== game || state.endShown) return;
    state.endShown = true;
    const late = why === 'tarde';
    const progress = finishGame({ interrupted: true });
    const extra = endExtra('interrumpida');
    extra.motivo = late
      ? 'Has estado demasiado tiempo sin conexión: la partida ha seguido sin ti y ya no se puede recuperar.'
      : 'Tu conexión se cortó y otro jugador tomó el relevo desde antes de tus últimas órdenes: tu partida ya no coincide con la de los demás y no se puede recuperar tu sitio.';
    extra.validez = state.ranked ? (state.rankedVoid ? 'Clasificatoria anulada para ti: no cuenta para tu rango.' : 'Clasificatoria: cuenta como retirada en el puesto en el que ibas, igual que si hubieras cerrado la partida.') : 'Los demás siguen jugando; para ti queda en el historial como interrumpida.';
    extra.actions = { nueva: { hidden: true }, seguir: { hidden: true }, menu: { label: state.pubPlaying ? 'Volver al inicio' : 'Volver a Multijugador' } };
    ui.showEnd('Has salido de la partida', `Seguiste en ella ${formatTime(extra.stats.seconds)}.`, progress, extra);
  };
  // Rivales humanos para el Elo: su MMR (verificado) y su puesto al acabar
  state.rankedRivals = () =>
    payload.players
      .map((p, i) => ({ p, player: game.players[playerOf(i)] }))
      .filter(({ p }) => p.peer !== myPeer)
      .map(({ p, player }) => ({ mmr: state.rankedMmr?.get(p.peer) ?? 1000, place: player ? placement(game, player).place : Infinity, alive: !!(player && player.alive), id: state.rankedIds?.get(p.peer) || '' }));
  // Sin nadie que tome el relevo (no debería pasar: como mucho, tú mismo), la
  // partida se interrumpe con su informe completo (duración real, cifras,
  // motivo y si cuenta), una sola vez aunque lleguen avisos repetidos (DEV05)
  state.net.onHostLeft = (reason) => {
    if (game.phase === 'ended' || state.game !== game || state.endShown) return;
    state.endShown = true;
    // Si se va el anfitrión, la clasificatoria no cuenta para nadie
    if (state.ranked) {
      state.rankedVoid = true;
      state.rankedVoidReason = reason === 'abandono' ? 'El anfitrión abandonó la partida' : 'Se perdió la conexión con el anfitrión';
    }
    const progress = finishGame({ interrupted: true });
    const extra = endExtra('interrumpida');
    extra.motivo = reason === 'abandono' ? 'El anfitrión ha abandonado la partida.' : 'Se ha perdido la conexión con el anfitrión.';
    extra.validez = state.ranked ? 'Clasificatoria anulada: no cuenta para el rango de nadie.' : 'La ronda no se ha completado: queda en tu historial como interrumpida.';
    extra.actions = { nueva: { hidden: true }, seguir: { hidden: true }, menu: { label: state.pubPlaying ? 'Volver al inicio' : 'Volver a Multijugador' } };
    ui.showEnd('Partida interrumpida', `Se interrumpió a los ${formatTime(extra.stats.seconds)} de partida.`, progress, extra);
  };
  enterGame(game, { retomada: foto && { rec: foto.rec, objetivo: foto.extra.objetivo } });
}

// --------------------------------------------------------------- perfil

let cloudTimer = null;
function scheduleCloudSync(delay = 2500) {
  scheduleAccountSync(delay);
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(() => {
    if (!cloud) return;
    pushProfile(cloud, profile);
    pushLeaderboard(cloud, profile);
  }, delay);
}

// Cuenta (solo en la web, con la API de cuentas): el perfil entero en el servidor
/** Estadísticas anónimas (telemetria.js): solo en la web, con el ajuste encendido y sin «No rastrear» (y las pruebas automáticas no cuentan). */
const telemetry = new Telemetry({ enabled: () => Account.available() && profile.ajustes.estadisticas !== false && !privacyRequested() && !navigator.webdriver });
// Si se cierra la pestaña a media partida, lo medido hasta entonces no se pierde
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') telemetry.flush();
});
window.addEventListener('pagehide', (e) => telemetry.leave(e));
// La partida, guardada tal como está al irse (al recargar, «beforeunload»
// llega antes de que la página se vaya, y a la base de datos le da tiempo)
const guardaYa = () => (guardian.guarda(), guardianRed.guarda());
window.addEventListener('beforeunload', guardaYa);
document.addEventListener('visibilitychange', () => {
  // En línea: un móvil en segundo plano se congela; si llevaba la partida, cede el mando al momento
  state.net?.segundoPlano(document.hidden);
  if (document.hidden) guardaYa();
});

/**
 * El enlace del correo para cambiar la contraseña (#/recuperar/<token>): se
 * guarda y se quita de la dirección al momento (que no quede en el historial
 * ni se comparta por error); al acabar el arranque se pide la contraseña nueva.
 */
let resetToken = null;
{
  const m = /^#\/recuperar\/([0-9a-f]{64})$/.exec(typeof location !== 'undefined' ? location.hash || '' : '');
  if (m) {
    resetToken = m[1];
    try {
      history.replaceState(history.state, '', location.pathname + location.search);
    } catch {
      /* marcos aislados: se queda en la dirección */
    }
  }
}
const account = Account.available()
  ? new Account({
      onChange: (st) => {
        accountUI?.render(st);
        onAccountChange(st);
      },
    })
  : null;
const accountUI = new AccountUI(account, {
  profile,
  onSynced: afterAccountSync,
  // Ajustes → Cuenta → Perfil público: se guarda y se avisa al servidor al momento
  onPublicChange: () => {
    saveProfile(profile);
    scheduleAccountSync();
    social?.saveCard(profile);
    home.renderCard();
  },
  // Borrar la cuenta se lleva también tu fila de la tabla de rangos
  onDeleted: () => {
    ladder.remove().catch(() => {});
    registry.remove().catch(() => {});
  },
});
state.account = account; // para pruebas automáticas

// Amigos, invitaciones a sala y clanes (en la web, con cuenta)
const social = account ? new Social(account, { onChange: (data) => socialUI.update(data) }) : null;
const socialUI = new SocialUI(social, {
  accountUI,
  getRoom: roomForInvite,
  onJoinInvite: joinInvite,
  onSummary: (sum) => home.setSocialSummary(sum),
  onOpenProfile: (code) => home.openPlayer(code),
  isBusy: () => !!(state.game && !state.demo),
});
state.socialUI = socialUI; // (para las pruebas en el navegador)
state.social = social;
if (social) {
  // Lo que ven tus amigos: menú, sala o partida
  social.estadoFn = () => (state.game && !state.demo ? 'partida' : state.sala && !state.sala.started ? 'sala' : 'menu');
}
let socialSignedIn = false;
// Monedero de la cuenta en el servidor (doc-2.5, api/progreso.php): con
// sesión, el saldo, las reclamaciones y las compras las decide el servidor
const cartera = account ? new CarteraRemota(account) : null;
state.cartera = cartera;
let walletSignedIn = false;
async function syncWallet() {
  if (!cartera || !account.signedIn) return;
  try {
    let st = await cartera.estado();
    // La primera vez, las monedas y los objetos de este dispositivo pasan a la cuenta
    if (!st.migrado) {
      st = await cartera.migrar(saldo(profile), Object.keys(profile.comprados || {}));
      if (st.recortado) home.flash?.('Tu cuenta ya tiene tus monedas y objetos, hasta el máximo que se puede traer de un dispositivo. El resto de objetos sigue en este.', true);
    }
    ajustarReloj(cartera.desfase);
    // Lo que la cuenta tiene (de otro dispositivo) también es tuyo aquí
    let nuevos = 0;
    for (const k of st.inventario || []) {
      if (typeof k === 'string' && !k.startsWith('impulso:') && !Object.hasOwn(profile.comprados, k)) {
        profile.comprados[k] = Date.now();
        nuevos++;
      }
    }
    if (nuevos) saveProfile(profile);
    await cartera.vaciarCola();
    saldoCambiado();
  } catch (err) {
    if (err && err.status !== 0 && err.status !== 404) reportError(err, 'cartera');
  }
}
function onWalletChange(st) {
  if (!cartera || st.signedIn === walletSignedIn) return;
  walletSignedIn = st.signedIn;
  usarCarteraRemota(st.signedIn ? cartera : null);
  if (st.signedIn) syncWallet();
  else {
    ajustarReloj(0);
    saldoCambiado();
  }
}
if (cartera && typeof addEventListener === 'function') addEventListener('online', () => cartera.vaciarCola().then(saldoCambiado, () => {}));
/** Al entrar o salir de la cuenta: amigos y clan aparecen o se van. */
function onAccountChange(st) {
  onWalletChange(st);
  if (!social || st.signedIn === socialSignedIn) return;
  socialSignedIn = st.signedIn;
  social.forgetCard(); // otra cuenta: su ficha pública se manda de nuevo
  if (st.signedIn) {
    social.saveCard(profile).finally(() => social.refresh());
    social.poll(30000);
  } else {
    social.poll(0);
    social.data = null;
    socialUI.update(null);
  }
}
/** Tu sala abierta (para invitar a amigos): { code, red } o null. */
function roomForInvite() {
  const sala = state.sala;
  // (la red local solo llega a otras pestañas de este navegador: no sirve para invitar)
  if (!sala || sala.started || !transport || transport.kind === 'claude' || transport.kind === 'local') return null;
  return { code: sala.code, red: roomNet() };
}
/** El servidor de salas, como en el enlace de invitación («b=1» o «red=local»). */
function roomNet() {
  if (!transport) return '';
  if (transport.kind === 'mqtt' && transport.brokerIndex >= 0) return `b=${transport.brokerIndex}`;
  if (transport.kind === 'local') return 'red=local';
  return '';
}
/** Unirse a la sala de una invitación: aquí mismo si es el mismo servidor de salas; si no, con su enlace. */
function joinInvite(inv) {
  // En mitad de una partida no: la invitación sigue ahí al volver al menú
  if (state.game && !state.demo) return;
  social?.dismissInvite(inv.id).catch(() => {});
  const code = normalizeCode(inv.sala);
  if (code.length !== 5) return;
  // Del servidor de salas solo se acepta su número («b=1»): nada más del enlace
  const red = /^b=\d{1,2}$/.test(inv.red || '') ? inv.red : '';
  inv = { ...inv, red };
  // Sin conectar todavía: directamente con el servidor de la invitación
  if (!transport && red) transportOpts.prefer = Number(red.slice(2));
  if (!transport || (inv.red || '') === roomNet()) {
    // La invitación ya está aceptada: se entra sin pasar por «Unirme»
    state.pendingEntry = code;
    state.autoEntry = code;
    home.showLobby();
    home.renderEntry(entryStub(code), { estado: 'buscando' });
    if (transport) openEntry();
    else conexion.pide(); // (al conectar se abre la ficha)
    return;
  }
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('sala', code.toUpperCase());
  for (const [k, v] of new URLSearchParams(inv.red || '')) url.searchParams.set(k, v);
  location.assign(url.toString());
}
/** El perfil cambió con lo de la cuenta: repinta el inicio y aplica los ajustes. */
function afterAccountSync() {
  try {
    social?.saveCard(profile);
    applySettings();
    home.renderChip();
    if (state.demo) home.renderAll();
  } catch (err) {
    reportError(err, 'cuenta');
  }
}
let accountTimer = null;
function scheduleAccountSync(delay = 4000) {
  if (!account || !account.signedIn) return;
  clearTimeout(accountTimer);
  accountTimer = setTimeout(() => {
    account
      .sync(profile)
      .then(afterAccountSync)
      .catch(() => {});
  }, Math.max(delay, 1500));
}

function gameResult() {
  const { game, human } = state;
  const seconds = (Math.max(0, game.ticks - CONFIG.spawnTicks) * TICK_MS) / 1000;
  const survived = human.alive ? seconds : (Math.max(0, human.eliminatedTick - CONFIG.spawnTicks) * TICK_MS) / 1000;
  const alliedWin = !!(game.winningAlliance && game.winningAlliance.includes(human));
  const place = placement(game, human);
  const rec = state.rec && state.rec.game === game ? state.rec : null;
  const maxShare = human.maxTilesReached / game.map.landCount;
  return {
    ranked: state.ranked || null,
    challenge: state.challenge || null,
    challengeBeaten: challengeBeaten(state.challenge, maxShare),
    place: place.place,
    of: place.of,
    curve: rec ? compactCurve(rec.samples) : [],
    won: game.winner === human && !game.winningAlliance,
    alliedWin,
    mapSize: state.mapSize,
    seconds,
    maxShare: human.maxTilesReached / game.map.landCount,
    kills: human.stats.kills,
    built: human.stats.built,
    landings: human.stats.landings,
    alliances: human.stats.alliances,
    betrayals: human.betrayals,
    maxGold: human.stats.maxGold,
    maxCities: human.stats.maxCities,
    maxFactories: human.stats.maxFactories,
    missiles: human.stats.missiles,
    online: state.online,
    pointsTaken: human.stats.points || 0,
    capitalsTaken: human.stats.capitals || 0,
    pacts: human.stats.pacts || 0,
    techs: human.techs ? human.techs.size : 0,
    loot: human.income ? human.income.loot : 0,
    sunk: human.stats.sunk || 0,
    coop: !!state.coop,
    victory: game.rules.victory,
    alive: human.alive,
    survivedSeconds: survived,
    ended: game.phase === 'ended',
    rivals: game.players.length - 2,
    config: state.config && state.config.semilla === (game.seed >>> 0) ? state.config : null,
  };
}

/** Anota la partida en el perfil (una vez). Devuelve el progreso para mostrarlo. */
/** Al ver el resultado: fanfarria si has subido de nivel, o campana si hay logros nuevos. */
function endFanfare(progress, ms) {
  if (!progress) return;
  const name = progress.rango ? 'rango' : progress.levelUp ? 'nivelSube' : progress.achievements?.length || progress.misiones?.length ? 'misionHecha' : null;
  if (name) setTimeout(() => sound.play(name, 1, 0), ms);
}

/**
 * Anota la partida en el perfil (una sola vez por partida). `interrupted`:
 * la interrumpió otro (el anfitrión se fue): cuenta aunque dure poco.
 */
function finishGame({ interrupted = false } = {}) {
  const { game, human } = state;
  if (state.recorded || state.demo || !game || !human) return null;
  state.recorded = true;
  guardian.acaba();
  // Acabada (o interrumpida) la partida en línea, una recarga ya no ofrece volver a ella
  if (state.online) forgetSession();
  if (state.rec && state.rec.game === game) state.rec.finish();
  const result = gameResult();
  result.interrupted = interrupted;
  applyRanked(result);
  // Reto diario: cuenta la partida jugada hasta el final (ganada, perdida o
  // eliminado); rendirse en el primer minuto no cuenta como haberlo jugado
  if (state.daily && !interrupted && (game.phase === 'ended' || (!human.alive && result.seconds >= 60))) recordDaily(result);
  // Abandonos tuyos de menos de un minuto no cuentan
  if (!interrupted && game.phase !== 'ended' && human.alive && result.seconds < 60) return null;
  const out = registrarPartida(profile, result);
  keepReplay(profile.historial[0], state.rec && state.rec.game === game ? state.rec : null);
  scheduleCloudSync(0);
  for (const a of out.achievements) ui.pushEvent({ text: `${a.icon} Logro: ${a.name}`, kind: 'good' });
  const nivel = levelInfo(profile.xp);
  return { ...out, level: nivel.level, nivel };
}

/**
 * Guarda la repetición de la partida recién apuntada (`entry`, su fila del
 * historial) para verla después desde su ficha. Solo en este navegador, y un
 * momento después, para no frenar la pantalla final.
 */
function keepReplay(entry, rec) {
  if (!entry || !rec || rec.snaps.length < 2 || Date.now() - entry.fecha > 5000) return;
  setTimeout(() => {
    const pack = packReplay(rec, { id: entry.fecha, info: { mapa: entry.mapa, resultado: entry.resultado, duracion: entry.duracion, nombre: profile.name } });
    if (pack) saveReplay(pack).then((ids) => home.setReplays(ids));
  }, 900);
}

/** Cómo ha ganado `who` (tú si `mine`), según el motivo con el que acabó la partida. */
function winText(game, mine, who, land) {
  switch (game.winReason) {
    case 'capitales':
      return mine ? 'Has controlado las capitales del mapa el tiempo necesario' : `${who.name} controla las capitales del mapa`;
    case 'economia':
      return mine ? 'Has mantenido la supremacía económica' : `${who.name} logra la supremacía económica`;
    case 'supervivencia':
      return mine ? 'Has sobrevivido con la mejor puntuación' : `${who.name} sobrevive con la mejor puntuación`;
    case 'tiempo':
      return mine ? 'Se acabó el tiempo y vas en cabeza' : `Se acabó el tiempo y ${who.name} va en cabeza`;
    case 'ultimo':
      return mine ? 'Eres la última nación en pie' : `${who.name} es la última nación en pie`;
    default:
      return mine ? `Has conquistado el ${formatPercent(who.tiles / land)} del mapa` : `${who.name} domina el mapa`;
  }
}

// ------------------------------------------------------------ clasificatoria

const ladder = new Ladder((st) => home.setLadder(st));
/**
 * Registro de las clasificatorias en línea (C5): cada partida se informa al
 * servidor, firmada; cuando otro participante la confirma, cuenta en la tabla
 * oficial en línea. Solo en la web del juego.
 */
const registry = new MatchRegistry({
  enabled: () => Ladder.webAvailable(),
  card: () => {
    const row = rankRow(profile);
    return { nombre: row.nombre, titulo: row.titulo, color: row.color, emblema: row.emblema };
  },
  onResult: (partida, resp) => {
    if (noteValidation(profile.rangoOnline, partida, resp.estado)) saveProfile(profile);
    if (resp.oficial) state.onlineOfficial = resp.oficial;
    refreshOnlineBoard();
  },
});
/** Vuelve a pedir la tabla oficial en línea (y la pinta donde se esté viendo). */
function refreshOnlineBoard() {
  registry.board(profile.rangoOnline.temporada).then((st) => home.setLadderOnline({ ...st, oficial: state.onlineOfficial || null }));
}
/** Pregunta al servidor por las partidas en línea aún sin confirmar (y por tu fila oficial). */
function refreshValidations() {
  registry.states(openValidations(profile.rangoOnline)).then((st) => {
    if (!st) return;
    let changed = false;
    for (const [partida, e] of Object.entries(st.partidas)) changed = noteValidation(profile.rangoOnline, partida, e && e.estado) || changed;
    if (changed) saveProfile(profile);
    if (st.oficial) state.onlineOfficial = st.oficial;
    refreshOnlineBoard();
  });
}
/**
 * Informa al servidor de tu resultado en una sala clasificatoria. `seen`:
 * los demás como los viste al acabar ([{ id, place, alive }]).
 */
function reportRanked({ partida, reglas, tipo, puesto = 0, naciones = 0, seen = [], dur = 0, motivo = '' }) {
  if (!Ladder.webAvailable()) return;
  getIdentity()
    .then((ident) => {
      const build = (document.querySelector('meta[name="trinchera-build"]')?.getAttribute('content') || '').split(' ')[0];
      const data = ident && reportData({ partida, temporada: profile.rangoOnline.temporada, reglas, build, yo: ident.id, rivales: seen, naciones, tipo, puesto, dur, motivo });
      return data ? registry.report(data) : false;
    })
    .catch(() => {});
}
/** Sube tu fila a la tabla de rangos (y al perfil de la nube). */
function pushRankRow() {
  ladder.push(profile);
  scheduleCloudSync(0);
}

/** Clasificatoria contra la IA: el mundo, 90 naciones, perfil Clásico; la dificultad, según tu liga. */
function startRanked() {
  // (la que quedó a medias se resuelve antes de apuntar esta)
  if (state.buscando || state.guardada?.extra.clas) olvidaGuardada();
  const r = profile.rango;
  const reward = ensureSeason(r);
  if (reward) grantSeasonReward(reward, r);
  const difficulty = aiDifficultyFor(r);
  state.rankedMatch = `ia.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 8)}`;
  r.pendiente = { tipo: 'ia', inicio: Date.now(), partida: state.rankedMatch };
  saveProfile(profile);
  state.rankedDifficulty = difficulty;
  startGame({
    ranked: 'ia',
    title: 'Clasificatoria',
    mapSize: RANKED_AI.mapSize,
    bots: RANKED_AI.bots,
    difficulty,
    seed: '',
    rules: { ...DEFAULT_RULES, profile: RANKED_AI.profile, ...RANKED_FIXED_RULES },
  });
}

/** Recompensa de la temporada anterior (al cambiar de temporada). */
function grantSeasonReward(reward, r) {
  ingresoExterno(profile, `liga:${r.modalidad || 'ia'}:${r.temporada}`, reward.coins, `Premio de liga: ${reward.league.name}`);
  home.flash?.(`Nueva temporada. Por tu ${reward.league.name} de la anterior: +🪙 ${reward.coins}`, true);
}

/**
 * Aplica (una sola vez) el resultado de una clasificatoria: al acabar, al
 * caer, al rendirte o al salir (cuenta el puesto en que te retiras).
 */
function applyRanked(result) {
  if (!state.ranked || state.rankedDone || !state.human) return;
  state.rankedDone = true;
  // Cada cola, su progresión (DEV07): contra la IA o en línea
  const r = queueRank(state.ranked);
  const partida = (r.pendiente && r.pendiente.partida) || state.rankedMatch || '';
  // Para el informe de la partida al servidor (en línea, C5): las reglas de la sala y cuántas naciones había
  const reglas = (r.pendiente && r.pendiente.reglas) || state.rankedRules || '';
  const naciones = state.game ? state.game.players.filter((x) => x && !x.weak).length : 0;
  if (state.rankedVoid) {
    // Se perdió al anfitrión (o tu partida se desincronizó y aún te quedan
    // anulaciones): anulada (no cuenta), con su motivo en el historial
    const out = voidResult(r, { partida, motivo: state.rankedVoidReason || 'Se perdió al anfitrión', desinc: !!state.rankedVoidDesync });
    r.pendiente = null;
    saveProfile(profile);
    if (out) telemetry.count('anulada', state.rankedVoidDesync ? 'desinc' : 'anfitrion');
    if (out && state.ranked === 'sala') reportRanked({ partida, reglas, tipo: 'anulada', naciones, seen: (state.rankedRivals ? state.rankedRivals() : []).map((h) => ({ id: h.id, place: 0, alive: true })), dur: result ? result.seconds : 0, motivo: state.rankedVoidReason || 'Se perdió al anfitrión' });
    if (out) state.rankOut = { ...out, rank: { ...r } };
    home.renderRanked?.();
    return;
  }
  // Rendirse o salir a media partida: cuenta el puesto en que te retiras (el
  // de quedar eliminado ahora), sin castigo aparte
  const leaving = state.game.phase !== 'ended' && state.human.alive;
  // Desincronizada y sin anulaciones: lo que ves ya no es la partida de los
  // demás, así que cuenta lo último que se guardó antes (puesto y rivales)
  const frozen = state.ranked === 'sala' && state.rankedFrozen && r.pendiente;
  const abandon = !!frozen || leaving || !!state.human.surrendered;
  const place = frozen ? (r.pendiente.puesto > 0 && r.pendiente.de >= r.pendiente.puesto ? { place: r.pendiente.puesto, of: r.pendiente.de } : null) : leaving ? withdrawPlace(state.game, state.human) : { place: result.place, of: result.of };
  const before = { puntos: r.puntos, colocacion: r.colocacion };
  // Para el historial: cuánto duró y hasta dónde llegaste
  const facts = result ? { dur: result.seconds, terr: (result.maxShare || 0) * 100 } : {};
  let out;
  if (state.ranked === 'sala') {
    // Al retirarte, los que siguen en pie quedan por delante de ti (antes, el que iba el último de los vivos empataba contigo)
    const all = state.rankedRivals ? state.rankedRivals() : [];
    const rivals = frozen ? pendingRivals(r.pendiente) : leaving && place ? rivalsAtWithdrawal(all, place.place).map((h) => ({ mmr: h.mmr, place: h.place || Infinity })) : all;
    out = applyRoomResult(r, place, rivals, { abandon, partida, ...facts });
    // Al servidor: tu puesto y cómo viste quedar a los demás (irte no es lo
    // mismo que caer: tu nación sigue en el mapa de los demás)
    if (out) {
      const ended = state.game.phase === 'ended';
      const kept = (list) => list.map((h) => ({ id: h.id, place: h.place, alive: !!h.vivo }));
      const seen = frozen ? kept(r.pendiente.rivales || []) : leaving && place ? kept(rivalsAtWithdrawal(all, place.place)) : all.map((h) => ({ id: h.id, place: Number.isFinite(h.place) ? h.place : 0, alive: h.alive && !ended }));
      reportRanked({ partida, reglas, tipo: frozen || leaving ? 'retirada' : 'fin', puesto: place ? place.place : 0, naciones, seen, dur: facts.dur || 0 });
    }
  } else out = applyAiResult(r, place, { difficulty: state.rankedDifficulty, abandon, partida, ...facts });
  r.pendiente = null;
  saveProfile(profile);
  if (!out) return; // ese final ya se había aplicado (recarga o final repetido)
  state.rankOut = { ...out, abandon, before, rank: { ...r } };
  pushRankRow();
  home.renderRanked?.();
  home.renderChip();
}

/**
 * Partida clasificatoria que quedó a medias (se cerró la página): cuenta el
 * último puesto en que te retirabas (se guarda cada poco y al cerrar), sin
 * castigo aparte. Sin ninguno guardado, el último. `keep`: las que aún se
 * pueden seguir, que esperan (ver esperanVuelta).
 */
function settlePendingRanked({ keep = [] } = {}) {
  for (const r of [profile.rango, profile.rangoOnline]) {
    const reward = ensureSeason(r);
    if (reward) grantSeasonReward(reward, r);
    if (!r.pendiente) continue;
    const { tipo, partida, puesto, de } = r.pendiente;
    if (keep.includes(partida)) continue;
    const place = puesto > 0 && de >= puesto ? { place: puesto, of: de } : null;
    // Ya resuelta (se aplicó antes de cerrar): no se cuenta otra vez
    // (en línea, frente a los rivales guardados con la partida: antes se resolvía sin ellos y abandonar salía más barato que perder)
    const out = alreadyApplied(r, partida) ? null : tipo === 'sala' ? applyRoomResult(r, place, pendingRivals(r.pendiente), { abandon: true, partida }) : applyAiResult(r, place, { abandon: true, partida });
    // (en línea: también se informa al servidor, como una retirada en ese puesto)
    if (out && tipo === 'sala') reportRanked({ partida, reglas: r.pendiente.reglas || '', tipo: 'retirada', puesto: place ? place.place : 0, naciones: de, seen: (r.pendiente.rivales || []).map((h) => ({ id: h.id, place: h.place, alive: !!h.vivo })) });
    r.pendiente = null;
    saveProfile(profile);
    if (!out) continue;
    if (tipo !== 'sala') pushRankRow();
    const cola = tipo === 'sala' ? 'en línea' : 'contra la IA';
    const sign = out.delta > 0 ? `+${out.delta}` : `${out.delta}`;
    const donde = place ? `te retiraste ${place.place}.º de ${place.of}` : 'cuenta como el último puesto';
    whenBooted(() => setTimeout(() => home.flash?.(`Dejaste una clasificatoria ${cola} sin terminar: ${donde} (${sign} PL).`), 500));
  }
}

/**
 * Clasificatoria en curso: guarda el puesto en que te retirarías ahora, por
 * si se cierra la página sin salir (cada poco y al ocultarse la pestaña).
 */
function notePendingPlace() {
  const { game, human } = state;
  if (!state.ranked || state.rankedDone || state.rankedFrozen || state.demo || !game || !human || !human.alive || game.phase !== 'playing') return;
  const r = queueRank(state.ranked);
  if (!r.pendiente) return;
  const w = withdrawPlace(game, human);
  // En línea, también con quién te mides y cómo quedaría cada uno si te fueras ahora
  const rivales = state.ranked === 'sala' && state.rankedRivals ? rivalsAtWithdrawal(state.rankedRivals(), w.place) : null;
  const key = rivales ? JSON.stringify(rivales) : '';
  if (r.pendiente.puesto === w.place && r.pendiente.de === w.of && (!rivales || JSON.stringify(r.pendiente.rivales || null) === key)) return;
  r.pendiente.puesto = w.place;
  r.pendiente.de = w.of;
  if (rivales) r.pendiente.rivales = rivales;
  saveProfile(profile);
}
setInterval(notePendingPlace, 15000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') notePendingPlace();
});
window.addEventListener('pagehide', notePendingPlace);

/**
 * Enlace «Supera mi partida»: la misma partida contra la IA (mapa, rivales,
 * dificultad, semilla y reglas) y tu máximo de territorio como meta. Solo en
 * la web (en el enlace de Claude, la dirección de la página no sirve para
 * abrirla) y no en multijugador.
 */
function challengeUrl(r) {
  if (state.online || state.lastSeed == null || !state.lastOpts || !Ladder.webAvailable()) return '';
  const o = state.lastOpts;
  return challengeLink(`${location.origin}${location.pathname}`, {
    m: state.mapSize, b: o.bots, d: o.difficulty, s: state.lastSeed, r: state.game.rules, p: r.maxShare * 1000, n: profile.nombre || 'Alguien', t: r.place, o: r.of,
  });
}

// ------------------------------------------------------------- reto diario
// (src/reto-diario.js). La marca y la racha se guardan en este navegador: no
// se envían a ningún servidor ni van con la cuenta.

const DAILY_STORE = 'trinchera.diario';

function loadDaily() {
  try {
    return cleanDaily(JSON.parse(localStorage.getItem(DAILY_STORE) || 'null'));
  } catch {
    return cleanDaily(null);
  }
}

function saveDaily(store) {
  try {
    localStorage.setItem(DAILY_STORE, JSON.stringify(store));
  } catch {
    /* sin almacenamiento: la marca dura lo que la pestaña */
  }
}

/** La marca del botón de la portada: hecho hoy y días seguidos. */
function refreshDaily() {
  const today = dailyKey();
  const store = loadDaily();
  home.setDaily({ done: !!todayBest(store, today), streak: liveStreak(store, today), summary: dailySummary(dailyChallenge(today)) });
}

/** Apunta la partida del reto que acaba de terminar. */
function recordDaily(result) {
  const out = applyDaily(loadDaily(), state.daily, result);
  saveDaily(out.store);
  state.dailyOut = { key: state.daily, first: out.first, improved: out.improved, record: out.record, best: out.store.mejor, streak: out.store.racha };
  refreshDaily();
}

/** Lo que enseña la pantalla de fin de una partida del reto diario. */
function dailyEnd() {
  const o = state.dailyOut;
  if (!o) return null;
  const ch = dailyChallenge(o.key);
  return {
    fecha: dailyDate(o.key),
    marca: dailyResultText(o.record),
    mejor: o.improved ? '' : dailyResultText(o.best),
    mejora: o.improved && !o.first,
    racha: o.streak,
    texto: dailyShareText(ch, o.best, o.streak),
  };
}

// Al volver a la pestaña puede ser otro día: la marca del botón se pone al día
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.booted) refreshDaily();
});

/** La ficha del reto de hoy, para jugarlo. */
function offerDaily() {
  const today = dailyKey();
  const ch = dailyChallenge(today);
  if (!ch) return;
  const store = loadDaily();
  const best = todayBest(store, today);
  const streak = liveStreak(store, today);
  document.getElementById('dre-titulo').textContent = ch.title;
  const box = document.getElementById('dre-cuerpo');
  const meta = document.createElement('div');
  meta.className = 'reto-meta diario';
  const big = document.createElement('span');
  big.className = 'rm-num';
  big.textContent = ch.mapName;
  const txt = document.createElement('span');
  txt.textContent = `${ch.bots} naciones · IA ${ch.difficultyName} · ${ch.variant ? ch.variant.largo : 'reglas del perfil Clásico'}.`;
  meta.append(big, txt);
  const info = document.createElement('p');
  info.className = 'nota';
  info.textContent = 'La misma partida para todo el mundo hoy: mismo mapa, mismas naciones, mismas reglas y mismo reparto. Cambia a medianoche (hora peninsular). Gana lo antes posible; si no ganas, cuenta el máximo de territorio que llegues a tener.';
  const mine = document.createElement('p');
  mine.className = 'reto-diario-marca';
  const b = document.createElement('b');
  b.textContent = best ? dailyResultText(best) : 'Aún no lo has jugado hoy';
  mine.append(best ? 'Tu marca de hoy: ' : '', b, streak > 1 ? ` · 🔥 ${streak} días seguidos` : '');
  box.replaceChildren(meta, info, mine);
  const go = document.getElementById('dre-aceptar');
  go.textContent = best ? 'Mejorar mi marca' : 'Jugar el reto';
  go.onclick = () => {
    cerrarDialogo(document.getElementById('dialogo-reto'));
    startGame({ mapSize: ch.mapSize, bots: ch.bots, difficulty: ch.difficulty, seedNum: ch.seed, rules: ch.rules, daily: ch.key, title: ch.title });
  };
  abrirDialogo(document.getElementById('dialogo-reto'), { foco: '#dre-aceptar' });
}

/** Al abrir un enlace con ?reto=…: la ficha del reto para aceptarlo. */
function offerChallenge(c) {
  const map = mapLabel(c.m);
  const pct = (c.p / 10).toLocaleString('es-ES', { maximumFractionDigits: 1 });
  document.getElementById('dre-titulo').textContent = `${c.n} te reta`;
  const box = document.getElementById('dre-cuerpo');
  const meta = document.createElement('div');
  meta.className = 'reto-meta';
  const num = document.createElement('span');
  num.className = 'rm-num';
  num.textContent = `${pct} %`;
  const txt = document.createElement('span');
  txt.textContent = `Supera su máximo de territorio en ${map}${c.t ? ` (quedó ${c.t}.º de ${c.o})` : ''}.`;
  meta.append(num, txt);
  const info = document.createElement('p');
  info.className = 'nota';
  info.textContent = `La misma partida: ${map}, ${c.b} rivales, IA ${{ facil: 'Fácil', normal: 'Normal', dificil: 'Difícil', imposible: 'Imposible' }[c.d]} y las mismas reglas y semilla.`;
  box.replaceChildren(meta, info);
  document.getElementById('dre-aceptar').textContent = 'Aceptar el reto';
  document.getElementById('dre-aceptar').onclick = () => {
    cerrarDialogo(document.getElementById('dialogo-reto'));
    startGame({ mapSize: c.m, bots: c.b, difficulty: c.d, seedNum: c.s, rules: c.r, challenge: c, title: `Reto de ${c.n}` });
  };
  abrirDialogo(document.getElementById('dialogo-reto'), { foco: '#dre-aceptar' });
}

/** Lo que necesita la pantalla de fin: grabación, puesto y cifras de la partida. */
function endExtra(outcome) {
  const { game, human } = state;
  const r = gameResult();
  return {
    rec: state.rec && state.rec.game === game ? state.rec : null,
    game,
    human,
    outcome,
    rendido: !!human.surrendered,
    place: { place: r.place, of: r.of },
    stats: { seconds: outcome === 'derrota' ? r.survivedSeconds : r.seconds, maxShare: r.maxShare, kills: r.kills, built: r.built },
    share: { map: mapLabel(state.mapSize), online: !!state.online, url: challengeUrl(r) },
    modo: state.ranked ? (state.online ? 'Clasificatoria en línea' : 'Clasificatoria') : state.pubPlaying ? 'Partida pública' : state.online ? 'En línea' : state.guided ? 'Primera partida' : state.challenge ? `Reto de ${state.challenge.n}` : state.daily ? 'Reto diario' : 'Contra la IA',
    challenge: state.challenge ? { de: state.challenge.n, meta: state.challenge.p, superado: r.challengeBeaten } : null,
    daily: dailyEnd(),
    renderRank: state.rankOut ? (box) => renderRankChange(box, state.rankOut, { play: (n, v) => sound.play(n, v, 50) }) : null,
  };
}

function checkEnd() {
  const { game, human } = state;
  if (state.demo || !human) return;
  const land = game.map.landCount;
  if (game.phase === 'ended' && !state.endShown) {
    state.endShown = true;
    telemetry.finish(game.winner === human || game.winningAlliance?.includes(human) ? 'victoria' : game.winReason === 'tiempo' ? 'tiempo' : 'derrota');
    if (state.guided) guidedDone();
    const progress = finishGame();
    let title;
    let text;
    if (game.winningAlliance && game.winningAlliance.includes(human)) {
      const others = game.winningAlliance.filter((p) => p !== human).map((p) => p.name).join(', ');
      title = '¡Victoria en alianza!';
      text = `Solo quedáis tú y tus aliados (${others}).`;
    } else if (game.winner === human) {
      title = '¡Victoria!';
      text = `${winText(game, true, human, land)}.`;
    } else if (game.winningAlliance) {
      title = 'Fin de la partida';
      text = `La alianza de ${game.winningAlliance.map((p) => p.name).join(', ')} domina el mapa.`;
    } else {
      title = 'Fin de la partida';
      text = `${winText(game, false, game.winner, land)}.`;
    }
    // Un momento para ver el final: la cámara se aleja hasta ver todo el
    // mapa y después aparece el resultado
    const map = game.map;
    const fit = Math.min(camera.viewW / map.width, camera.viewH / map.height) * 0.9;
    camera.flyTo(map.width / 2, map.height / 2, fit, 1300);
    const won = game.winner === human || !!(game.winningAlliance && game.winningAlliance.includes(human));
    const extra = endExtra(won ? 'victoria' : 'fin');
    extra.actions = endActions(true);
    setTimeout(() => {
      if (state.game !== game) return;
      ui.showEnd(title, text, progress, extra);
      watchRematch();
    }, 1500);
    endFanfare(progress, 2600);
  } else if (!human.alive && !state.defeatShown && game.phase !== 'ended') {
    state.defeatShown = true;
    telemetry.finish('derrota');
    const progress = finishGame();
    const extra = endExtra('derrota');
    extra.actions = endActions(false);
    setTimeout(() => {
      if (state.game !== game) return;
      // (la duración y tu máximo van en las cifras del informe)
      const left = game.players.filter((p) => p && p.alive && !p.weak).length;
      const when = left === 1 ? 'cuando solo quedaba una nación en pie' : `cuando quedaban ${left} naciones en pie`;
      ui.showEnd(human.surrendered ? 'Te has rendido' : 'Has sido derrotado', `${human.surrendered ? 'Entregas tu nación' : 'Tu nación ha caído'} ${when}.`, progress, extra);
    }, 1200);
    endFanfare(progress, 4200);
  }
}

// ---------------------------------------------------------------- inicio

const home = new Home(profile, {
  // Para «Borrar este dispositivo»: ¿hay sesión en una cuenta? (para decir qué se conserva)
  accountState: () => (account ? account.state : null),
  onProfileChange(identity) {
    saveProfile(profile);
    if (identity) scheduleCloudSync();
    else scheduleAccountSync(); // la cuenta guarda todo el perfil (también los ajustes)
    applySettings();
  },
  onQuickPlay: startGame,
  onDaily() {
    offerDaily();
  },
  onSeguir: () => seguirPartida(),
  onSeguirNo: () => olvidaGuardada(),
  onTutorial() {
    startGuided();
  },
  onSettings: applySettings,
  /** Para Ajustes → Gráficos: densidad de la pantalla, la del mapa y los fps medios de la última partida. */
  graphicsInfo: () => ({ pantalla: window.devicePixelRatio || 1, mapa: currentDpr(), auto: profile.ajustes.resolucion === 'auto', fps: state.lastFps || 0 }),
  sound: (name) => sound.play(name, 0.9, 0),
  /** Música del menú: 'liga' en la página de Competitivo. */
  menuMood: (m, opts) => sound.setMenuMood(m, opts),
  /** «Buscar partida» en línea (cola de emparejamiento): entrar o cancelar. */
  onFindMatch() {
    toggleMatchmaking();
  },
  /** Escuadra en Competitivo: crearla (al invitar), buscar partida juntos, salir y copiar el enlace. */
  onPartyCreate: () => startRankedGroup(),
  onPartySearch: () => searchAsParty(),
  onPartyLeave() {
    state.match = null;
    leaveOnline();
    home.renderParty(null);
  },
  onPartyCopy() {
    const sala = state.sala;
    if (!sala) return;
    const code = sala.code.toUpperCase();
    const link = transport && transport.kind === 'mqtt' ? inviteLink(sala) : null;
    const text = link || (transport && transport.kind === 'local' ? code : `Únete a mi escuadra de Trinchera con el código ${code}`);
    copyText(text, () => home.partyCopied(true), () => home.partyCopied(false, link || code));
  },
  onSearchRivals: () => searchRivals(),
  /** Partidas públicas de la portada: entrar en una o salir de la tuya. */
  onPublicJoin: (id) => joinPublic(id),
  onPublicLeave: () => leavePublic(),
  /** «Compartir perfil»: el enlace a tu perfil público, al portapapeles (como las invitaciones). */
  onShareProfile(link) {
    copyText(link, () => home.flash('Enlace a tu perfil copiado: compártelo con quien quieras.', true), () => home.flash(`Copia este enlace: ${link}`));
  },
  onInvitePicker: (box) => socialUI.renderInvitePicker(box),
  /** Competitivo: la lista de amigos (o del clan) de la derecha, con «+» para invitar a la escuadra. */
  onSidePanel: (box, o) => socialUI.renderSidePanel(box, o),
  /** «Jugar clasificatoria» (contra la IA) o «Sala clasificatoria» (multijugador). */
  onRanked(kind) {
    if (kind === 'sala') startRankedGroup();
    else startRanked();
  },
  onLadderRefresh: () => {
    ladder.refresh();
    refreshValidations();
  },
  /** «Reintentar» en Multijugador: vuelve a buscar el servidor de salas. */
  onRetryNet: () => conexion.reintenta(),
  /** Se ha entrado en algo que necesita la conexión (Multijugador o la cola en línea). */
  onNetUse: () => state.booted && conexion.pide(),
  /** «Crear sala» (devuelve una promesa: el formulario espera y, si falla, permite reintentar). */
  onCreateRoom({ settings, info }) {
    return openSala(newRoomCode(), true, { settings, info });
  },
  onJoinRoom(text) {
    const code = normalizeCode(text);
    if (code.length !== 5) {
      home.setNetStatus(conexion.estado(), 'El código tiene 5 letras o números.');
      return;
    }
    openSala(code, false, { auto: true });
  },
  onEntryJoin() {
    const sala = state.sala;
    if (!sala || !sala.observer) return;
    if (sala.entryState().estado !== 'lista') {
      home.renderEntry(sala, sala.entryState());
      return;
    }
    state.pendingEntry = null;
    sala.join().then(() => home.renderLobby(sala, transport.kind));
  },
  onReady() {
    const sala = state.sala;
    if (!sala || sala.isHost) return;
    const ready = !sala.myReadyValid();
    sala.setReady(ready);
    if (ready) sound.play('listo', 0.9, 300);
    home.renderLobby(sala, transport.kind);
  },
  onRoomInfo(info) {
    state.sala?.setInfo(info);
    if (state.sala) home.renderLobby(state.sala, transport.kind);
  },
  onCopyLink() {
    const sala = state.sala;
    if (!sala) return;
    const link = transport && transport.kind === 'mqtt' ? inviteLink(sala) : null;
    const code = sala.code.toUpperCase();
    if (transport && transport.kind === 'local') {
      // Prueba entre pestañas: el código, para escribirlo en otra pestaña
      copyText(code, () => home.showCopy(true), () => home.showCopy(false, code));
      return;
    }
    if (!link) {
      // Dentro de Claude: el enlace es el del juego; se copia el código
      copyText(`Únete a mi sala de Trinchera con el código ${code}`, () => home.showCopy(true), () => home.showCopy(false, code));
      return;
    }
    copyText(link, () => home.showCopy(true), () => home.showCopy(false, link));
  },
  onLeaveRoom() {
    state.match = null;
    leaveOnline();
    if (state.pendingEntry) {
      // La invitación ya se ha usado: fuera de la dirección (una recarga no vuelve a ella)
      state.pendingEntry = null;
      const url = new URL(location.href);
      for (const k of ['sala', 'b']) url.searchParams.delete(k);
      history.replaceState(null, '', url);
    }
    // La sala tenía su entrada en el historial: se cierra y se vuelve a la página de antes
    const below = history.state?.capa === 'sala' && history.state.n > 0;
    home.closeLayer('sala');
    home.show();
    if (!below) home.openPanel('online');
  },
  /** Atrás o adelante en el navegador (o el botón atrás del móvil). true = resuelto aquí. */
  onHistory(st) {
    // En partida, atrás no te saca de golpe: abre (o cierra) el menú de la partida
    if (state.game && !state.demo) {
      const menu = document.getElementById('menu-partida');
      if (st?.capa !== 'partida') home.pushLayer('partida');
      if (menu && !menu.hidden) cerrarDialogo(menu);
      else openGameMenu();
      return true;
    }
    // En una sala (o su ficha de entrada): atrás es salir de ella
    if ((state.sala || state.pendingEntry) && !document.getElementById('sala').hidden && st?.capa !== 'sala') {
      leaveOnline();
      if (state.pendingEntry) {
        state.pendingEntry = null;
        const url = new URL(location.href);
        for (const k of ['sala', 'b']) url.searchParams.delete(k);
        history.replaceState(history.state, '', url);
      }
      home.show();
      home.setView(st?.vista && st.vista !== 'jugar' ? st.vista : 'multijugador');
      return true;
    }
    return false;
  },
  onEntryRetry() {
    if (!state.pendingEntry && state.sala) state.pendingEntry = state.sala.code;
    if (!state.pendingEntry) return;
    home.renderEntry(entryStub(state.pendingEntry), { estado: 'buscando' });
    if (transport) openEntry();
    else conexion.pide();
  },
  onStartRoom() {
    const sala = state.sala;
    if (!sala) return;
    const why = sala.beginCountdown();
    if (why) home.renderLobby(sala, transport.kind, why);
  },
  onRoomSettings(settings) {
    state.sala?.setSettings(settings);
  },
  onCopyCode() {
    const code = state.sala ? state.sala.code.toUpperCase() : '';
    const done = () => home.renderLobby(state.sala, transport.kind, `Código ${code} copiado.`);
    copyText(code, done, () => selectCode());
  },
});

function selectCode() {
  const node = document.getElementById('sala-codigo');
  const range = document.createRange();
  range.selectNodeContents(node);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

// ------------------------------------------------------------------ entrada

/**
 * Objetivo de un clic o toque en partida. Sobre el nombre de un país (que
 * suele salirse de sus fronteras): ese país, en su casilla más cercana. Con
 * el dedo, además, tolerancia: si la casilla tocada no se puede atacar por
 * tierra (agua, lo tuyo, un aliado o un país sin frontera contigo), la más
 * cercana que sí, a unos 24 px (ver src/toque.js).
 */
function aimTap(sx, sy, tile, touch) {
  const { game, renderer, human } = state;
  const named = renderer?.labelAt(sx, sy, touch ? 6 : 0);
  if (named && named.player !== human) {
    const L = named;
    const [wx, wy] = camera.screenToWorld(sx, sy);
    const t = nearestTileOf(game, L.player.id, wx, wy, Math.max(8, L.r + Math.hypot(wx - L.x, wy - L.y)));
    if (t >= 0) return t;
  }
  if (!touch) return tile;
  return resolveTap(game, human, tile, Math.min(TAP_RADIUS_MAX, TAP_RADIUS_PX / camera.zoom));
}

function tileAt(sx, sy) {
  const game = state.game;
  if (!game) return -1;
  const [wx, wy] = camera.screenToWorld(sx, sy);
  const x = Math.floor(wx);
  const y = Math.floor(wy);
  if (!game.map.inBounds(x, y)) return -1;
  return game.map.index(x, y);
}

function setRatio(r) {
  state.ratio = Math.min(1, Math.max(0.01, r));
  ui.setRatio(state.ratio);
}

/** Lleva la cámara al combate de una tarjeta ("a<atacante>-<objetivo>", "b<barco>", "m<misil>"). */
function focusFront(key) {
  const game = state.game;
  if (!game) return;
  const W = game.map.width;
  let at = null;
  let danger = false;
  if (key[0] === 'a') {
    const [from, to] = key.slice(1).split('-').map(Number);
    const atk = game.players[from]?.attacks.get(to);
    if (atk && !atk.done) {
      at = game.attackFront(atk);
      danger = to === state.human?.id;
    }
  } else if (key[0] === 'b') {
    const boat = game.boats.find((b) => b.id === Number(key.slice(1)));
    if (boat) {
      const t = boat.path[boat.pos];
      at = [(t % W) + 0.5, Math.floor(t / W) + 0.5];
      danger = boat.targetId === state.human?.id;
    }
  } else if (key[0] === 'm') {
    const m = game.missiles.find((x) => x.id === Number(key.slice(1)));
    if (m) {
      at = [(m.to % W) + 0.5, Math.floor(m.to / W) + 0.5];
      danger = m.targetId === state.human?.id;
    }
  }
  if (!at) return;
  camera.flyTo(at[0], at[1], Math.max(camera.zoom, 5 / RES));
  state.ping = { x: at[0], y: at[1], t: performance.now(), danger };
}

/** Dónde está tu nación: el punto más interior de tu territorio principal. */
function myPosition() {
  const { game, human, renderer } = state;
  if (!game || !human || !human.spawned || !human.alive) return null;
  const label = renderer && renderer.labels.find((l) => l.player === human);
  if (label) return [label.x, label.y];
  return [game.map.x(human.spawnTile) + 0.5, game.map.y(human.spawnTile) + 0.5];
}

/**
 * (C3) Cámara que acompaña: los primeros minutos, mientras tu país crece, se
 * aleja poco a poco para que quepa entero (que ocupe un tercio de la pantalla)
 * y lo sigue si se desplaza; nunca se acerca. Deja de hacerlo en cuanto
 * mueves la cámara tú (arrastrar, rueda, pellizco o teclas: tocar para atacar
 * no cuenta) y se puede apagar en Ajustes → Controles.
 */
const FOLLOW_TICKS = 4 * 600;
function followCamera(now) {
  const { game, human, renderer } = state;
  if (!game || state.demo || !human || !human.alive || game.phase !== 'playing' || camera.touched || camera.moving) return;
  if (profile.ajustes.camaraAuto === false || game.ticks > CONFIG.spawnTicks + FOLLOW_TICKS) return;
  if (now < (state.followAt || 0)) return;
  state.followAt = now + 1200;
  const L = renderer && renderer.labels.find((l) => l.player === human);
  if (!L || !L.r) return;
  const want = Math.min(camera.zoom, (Math.min(camera.viewW, camera.viewH) * 0.33) / (2 * L.r));
  const cx = camera.x + camera.viewW / camera.zoom / 2;
  const cy = camera.y + camera.viewH / camera.zoom / 2;
  const off = Math.hypot(L.x - cx, L.y - cy) * camera.zoom;
  if (want < camera.zoom * 0.92 || off > Math.min(camera.viewW, camera.viewH) * 0.2) camera.flyTo(L.x, L.y, want, 1600);
}

/** Vuela hasta tu nación y la marca (tecla C, botón «Ir a mi país» y puntero). */
function centerOnHuman() {
  const at = myPosition();
  if (!at) return;
  camera.flyTo(at[0], at[1], Math.max(camera.zoom, 3.5 / RES));
  state.ping = { x: at[0], y: at[1], t: performance.now(), danger: false };
}

// ---------------------------------------------------------------- puntero

const pointerBtn = document.getElementById('puntero');
const pointerArrow = pointerBtn.querySelector('.puntero-flecha');
let panelTop = Infinity;
let panelCheck = 0;
let barBottom = 0;
// Recuadros del HUD que tapan el mapa (para no dibujar marcas debajo)
const HUD_BLOCKS = ['barra-superior', 'despliegue', 'clasificacion', 'minimapa', 'panel-jugador', 'pie-centro', 'mapa-controles', 'btn-desarrollo', 'btn-emojis'];
let hudBlocks = [];

/** Mide (cada medio segundo) dónde acaban la barra de arriba y dónde empieza tu panel. */
function measureHudEdges(now) {
  if (now - panelCheck <= 500) return;
  panelCheck = now;
  const panel = document.getElementById('panel-jugador');
  panelTop = panel && !panel.closest('[hidden]') ? panel.getBoundingClientRect().top : camera.viewH;
  const bar = document.getElementById('barra-superior');
  barBottom = bar && !bar.closest('[hidden]') ? bar.getBoundingClientRect().bottom : 0;
  hudBlocks = [];
  for (const id of HUD_BLOCKS) {
    const el = document.getElementById(id);
    if (!el || el.closest('[hidden]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) hudBlocks.push([r.left, r.top, r.right, r.bottom]);
  }
}

/** Franja de la pantalla que no tapa el HUD (marcas de los rivales en el borde). */
function safeBand(now) {
  measureHudEdges(now);
  return { top: Math.max(56, barBottom + 26), bottom: Math.min(camera.viewH - 28, panelTop - 26), blocks: hudBlocks };
}

/**
 * Si tu nación queda fuera de la vista, coloca una flecha en el borde de la
 * pantalla que apunta hacia ella (sin tapar la barra superior ni tu panel).
 */
function updatePointer(now) {
  const at = !state.demo && state.pointerOn !== false ? myPosition() : null;
  if (!at) {
    if (!pointerBtn.hidden) pointerBtn.hidden = true;
    return;
  }
  measureHudEdges(now);
  const W = camera.viewW;
  const H = camera.viewH;
  // Márgenes: la punta de la flecha sobresale ~42 px del centro del botón
  const top = 96;
  const bottom = Math.min(H - 44, panelTop - 44);
  const side = 46;
  const [sx, sy] = camera.worldToScreen(at[0], at[1]);
  if (sx > side && sx < W - side && sy > top && sy < bottom) {
    if (!pointerBtn.hidden) pointerBtn.hidden = true; // a la vista: basta con la marca «TÚ» del mapa
    return;
  }
  const cx = W / 2;
  const cy = (top + bottom) / 2;
  const dx = sx - cx;
  const dy = sy - cy;
  const k = Math.min((W / 2 - side) / Math.max(1e-6, Math.abs(dx)), ((bottom - top) / 2) / Math.max(1e-6, Math.abs(dy)));
  if (pointerBtn.hidden) pointerBtn.hidden = false;
  const tr = `translate(${Math.round(cx + dx * k - 26)}px, ${Math.round(cy + dy * k - 26)}px)`;
  if (pointerBtn.style.transform !== tr) pointerBtn.style.transform = tr;
  // Ángulo acumulado: gira siempre por el camino corto (con atan2 a secas,
  // al cruzar ±180° la transición daba la vuelta entera)
  const target = Math.atan2(dy, dx) + Math.PI / 2;
  if (arrowAngle === null) arrowAngle = target;
  else {
    const TAU = Math.PI * 2;
    arrowAngle += ((((target - arrowAngle) % TAU) + TAU + Math.PI) % TAU) - Math.PI;
  }
  const rot = `rotate(${arrowAngle.toFixed(3)}rad)`;
  if (pointerArrow.style.transform !== rot) pointerArrow.style.transform = rot;
}
let arrowAngle = null;

pointerBtn.addEventListener('click', centerOnHuman);

// Velocidad al mirar: solo cuando ya no juegas (has perdido) y sin conexión;
// mientras juegas, la partida va siempre a su ritmo
const speedBox = document.getElementById('velocidad');
speedBox.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-v]');
  if (!b) return;
  state.speed = Number(b.dataset.v);
  for (const x of speedBox.querySelectorAll('button')) x.classList.toggle('activo', x === b);
});
function updateSpeedBox() {
  const { game, human } = state;
  const show = !!(game && human && !state.demo && !state.net && !human.alive && game.phase !== 'ended');
  if (speedBox.hidden === show) speedBox.hidden = !show;
  if (!show && state.speed !== 1 && !state.demo) {
    state.speed = 1;
    for (const x of speedBox.querySelectorAll('button')) x.classList.toggle('activo', x.dataset.v === '1');
  }
}

/**
 * «Elegir por mí» en el despliegue: un sitio válido lo más lejos posible de
 * las demás naciones. Se busca con el azar del navegador, no con el de la
 * simulación (en multijugador, todos tienen que tirar los mismos dados).
 */
const START_AREA = startOffsets();

/** ¿Cabe entera la zona inicial (52 casillas) en `t`? Tierra libre de la misma masa. */
function fullStart(game, t) {
  const map = game.map;
  const cx = map.x(t);
  const cy = map.y(t);
  const body = map.masaTierra(t);
  for (const [dx, dy] of START_AREA) {
    const x = cx + dx;
    const y = cy + dy;
    if (!map.inBounds(x, y)) return false;
    const i = map.index(x, y);
    if (!map.isLand(i) || game.owner[i] !== 0 || map.masaTierra(i) !== body) return false;
  }
  return true;
}

/**
 * «Elegir por mí»: un sitio donde quepa entera la zona inicial, lejos de los
 * polos y con espacio respecto a los demás. Pasado cierto espacio, cualquiera
 * vale (al azar): antes buscaba el más alejado de todos y acababa en el
 * borde del mapa o en el Ártico.
 */
function suggestSpawn(game, human) {
  const map = game.map;
  const others = [];
  for (const p of game.players) if (p && p !== human && p.spawned && p.spawnTile >= 0) others.push(p.spawnTile);
  const yMin = Math.round(map.height * 0.08);
  const yMax = map.height - 1 - yMin;
  const roomy = (20 * RES) ** 2;
  let best = -1;
  let bestScore = -1;
  for (let k = 0; k < 800; k++) {
    const t = map.landTiles[Math.floor(Math.random() * map.landTiles.length)];
    const y = map.y(t);
    if (y < yMin || y > yMax || !game.spawnCheck(human, t).ok || !fullStart(game, t)) continue;
    let d = Infinity;
    const x = map.x(t);
    for (const s of others) d = Math.min(d, (map.x(s) - x) ** 2 + (map.y(s) - y) ** 2);
    const score = Math.min(d, roomy) + Math.random();
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  // Sin sitio así (mapas pequeños o muy llenos): cualquiera válido
  for (let k = 0; best < 0 && k < 600; k++) {
    const t = map.landTiles[Math.floor(Math.random() * map.landTiles.length)];
    if (game.spawnCheck(human, t).ok) best = t;
  }
  return best;
}

document.getElementById('dp-empezar').addEventListener('click', () => {
  // Contra la IA: empezar ya, sin esperar el resto de la cuenta atrás (DEV03)
  const { game, human } = state;
  if (state.demo || state.net || !game || !human?.spawned || game.phase !== 'spawn') return;
  game.skipSpawn();
});

/**
 * Salida que se mira durante el despliegue (DEV03): la casilla bajo el ratón
 * o, si no, la elegida. Se calcula solo cuando cambia de casilla.
 */
function updateSpawnPreview() {
  const { game, human } = state;
  if (state.demo || !game || !human || game.phase !== 'spawn') {
    if (state.spawnPreview) {
      state.spawnPreview = null;
      ui.setSpawnInfo(null);
    }
    return;
  }
  const hover = !TOUCH && state.hover.tile >= 0 ? state.hover.tile : -1;
  const tile = hover >= 0 && game.map.isLand(hover) ? hover : human.spawned ? human.spawnTile : -1;
  const key = `${tile}:${human.spawnTile}`;
  if (state.spawnKey === key) return;
  state.spawnKey = key;
  state.spawnPreview = tile >= 0 ? game.spawnInfo(human, tile) : null;
  ui.setSpawnInfo(state.spawnPreview);
}

document.getElementById('aviso-auto').addEventListener('click', () => {
  const { game, human } = state;
  if (state.demo || !game || !human || game.phase !== 'spawn') return;
  // La salida recomendada: zona entera y sitio para crecer; la misma con la misma semilla (DEV03)
  const rec = game.recommendSpawn(human);
  const t = rec.tile >= 0 ? rec.tile : suggestSpawn(game, human);
  if (t < 0) {
    ui.hint('No encuentro un buen sitio: elige tú en el mapa', 'warn');
    return;
  }
  humanIntent({ type: 'action', tile: t, ratio: state.ratio });
  camera.flyTo(game.map.x(t) + 0.5, game.map.y(t) + 0.5, Math.max(camera.zoom, 3.5 / RES));
});
document.getElementById('btn-centrar').addEventListener('click', centerOnHuman);

/**
 * Pista de la pulsación larga (táctil): «mantén pulsada otra nación para ver
 * sus tropas». Sale en las tres primeras partidas de este dispositivo, o
 * hasta que se usa una vez. Es una ayuda de este navegador, no del perfil.
 */
const LOOK_KEY = 'trinchera.pista.mirar';
const LOOK_TIMES = 3;
function lookHintCount() {
  try {
    return Number(localStorage.getItem(LOOK_KEY)) || 0;
  } catch {
    return LOOK_TIMES; // sin almacenamiento no se puede recordar: mejor no repetirla siempre
  }
}
function setLookHintCount(n) {
  try {
    localStorage.setItem(LOOK_KEY, String(n));
  } catch {
    /* sin almacenamiento */
  }
}

function openNation(id) {
  // En pantallas pequeñas, recogida: una línea que no tapa el mapa (se despliega al tocarla)
  ui.openNation(id, { compact: TOUCH || window.innerWidth <= 720 || window.innerHeight <= 500 });
  ui.update(state.game, state.human, state.ratio, state.buildMode);
}

/**
 * Cooperativo: reparte `n` jugadores en parejas (el último, solo si son
 * impares). Sin cooperativo, cada uno su nación.
 */
function coopGroups(n, coop) {
  const groups = [];
  for (let i = 0; i < n; i += coop ? 2 : 1) groups.push(coop && i + 1 < n ? [i, i + 1] : [i]);
  return groups;
}

/** Con roles en el cooperativo: qué decide cada uno (para evitar compras o ataques por accidente). */
const ROLE_TYPES = {
  militar: new Set(['action', 'cancelAttack', 'reinforce', 'bank']),
  economia: new Set(['activate', 'share', 'research', 'spec', 'proposeAlliance', 'respondAlliance', 'breakAlliance', 'donate', 'emoji', 'proposePact', 'respondPact', 'offerPeace', 'respondPeace', 'askHelp']),
};
const MILITARY_BUILDS = new Set(['fort', 'warship', 'missile', 'hbomb', 'mirv', 'silo', 'sam']);
// Construir de uno en uno o en lote: el mismo reparto de papeles
const BUILD_TYPES = new Set(['build', 'buildBatch', 'upgradeBatch']);
const ROLE_NAMES = { militar: 'mando militar', economia: 'economía y diplomacia' };

function roleAllows(role, intent) {
  if (!role) return true;
  // La capital la funda cualquiera de los dos (sin ella nadie construye)
  if (intent.type === 'build' && intent.kind === 'capital') return true;
  if (BUILD_TYPES.has(intent.type)) return (role === 'militar') === MILITARY_BUILDS.has(intent.kind);
  return ROLE_TYPES[role].has(intent.type);
}

/** Toda acción del jugador pasa por aquí: local o por la red. */
function humanIntent(intent) {
  const { game, human } = state;
  if (state.demo || !human) return false;
  const role = state.coop?.role;
  if (!roleAllows(role, intent)) {
    const other = role === 'militar' ? 'economia' : 'militar';
    ui.hint(`Eso lo decide ${state.coop.partnerName} (${ROLE_NAMES[other]})`, 'warn');
    return false;
  }
  if (state.net) {
    state.net.localIntent(intent);
    return true;
  }
  game.queueIntent({ ...intent, playerId: human.id });
  return true;
}

/**
 * Número de cada orden de la reserva: crece siempre (también tras recargar,
 * porque parte del reloj), y el motor aplica cada número una sola vez.
 */
let lastBankSeq = 0;
function nextBankSeq() {
  lastBankSeq = Math.max(lastBankSeq + 1, Date.now());
  return lastBankSeq;
}

/**
 * Reserva del ayuntamiento (banco de tropas): guardar ('in') o retirar ('out')
 * `amount` soldados, o sin cantidad la parte de siempre (teclas: X guarda el
 * 25 % de tus disponibles, Mayús+X retira todo). Mientras una orden espera su
 * turno, no sale otra (doble clic o la tecla a la vez). Devuelve su número.
 */
function bankOrder(op, amount = null) {
  const { game, human } = state;
  if (state.demo || !human || !human.alive || game.phase !== 'playing' || !human.capital) return null;
  if (ui.reserva.busy()) return null;
  const seq = nextBankSeq();
  const intent = { type: 'bank', op, seq };
  if (amount != null) intent.amount = Math.floor(amount);
  else intent.ratio = op === 'in' ? BANK_STEP : 1;
  if (!humanIntent(intent)) return null;
  ui.reserva.sent(seq, op);
  return seq;
}

function bankTroops(op) {
  bankOrder(op);
}

/** ¿Le falta al jugador fundar su capital? (sin ella no se construye nada) */
function needsCapital(game, p) {
  return !!(game && p && game.rules.capitals && !p.weak && !p.capital && p.alive);
}

/** Activa (o desactiva si ya estaba) el modo de colocar un edificio. */
function setBuildMode(kind) {
  const { game, human } = state;
  if (state.demo || !human || !human.alive || game.phase !== 'playing') return;
  // Sin capital, el botón de la capital (o cualquier otro) sirve para fundarla: se coloca en el mapa
  if (needsCapital(game, human)) {
    if (kind !== 'capital' && BUILDINGS[kind]?.unit !== 'capital') ui.hint('Primero funda tu capital: elige dónde, dentro de tu territorio', 'warn');
    kind = 'capital';
  }
  // Mudar el ayuntamiento (doc-2.5): se elige la casilla en el mapa
  if (kind === 'moveCap') {
    const left = game.capitalMoveLeft(human);
    if (!human.capital) return;
    if (left > 0 && state.buildMode !== 'moveCap') {
      ui.hint(game.canMoveCapital(human, -1).reason, 'warn');
      return;
    }
    state.buildMode = state.buildMode === 'moveCap' ? null : 'moveCap';
    ui.update(game, human, state.ratio, state.buildMode);
    return;
  }
  // Las mejoras de la capital no se colocan: se piden al momento
  if (BUILDINGS[kind] && BUILDINGS[kind].unit === 'capital') {
    state.buildMode = null;
    humanIntent({ type: 'build', kind });
    ui.update(game, human, state.ratio, state.buildMode);
    return;
  }
  state.buildMode = state.buildMode === kind ? null : kind;
  ui.update(game, human, state.ratio, state.buildMode);
}

/**
 * Coloca el edificio elegido donde se toca (o se suelta al arrastrarlo). Si
 * ahí no cabe, se ajusta al hueco libre más cercano (game.snapBuildTile); si
 * aun así no se puede, sigues en modo construir: el fantasma se queda en rojo
 * un momento y el aviso dice por qué.
 */
function placeBuilding(tile, { keep = false } = {}) {
  const { game, human } = state;
  const kind = state.buildMode;
  if (!game || !human || !kind || tile < 0) return false;
  if (kind === 'moveCap') {
    const check = game.canMoveCapital(human, tile);
    if (!check.ok) {
      state.buildFail = { tile, until: performance.now() + 1800 };
      ui.hint(check.reason, 'warn');
      sound.play('error', 0.7, 300);
      return false;
    }
    humanIntent({ type: 'moveCapital', tile });
    state.buildFail = null;
    state.buildMode = null;
    const m = game.map;
    state.ping = { x: m.x(tile) + 0.5, y: m.y(tile) + 0.5, t: performance.now(), danger: false, small: true };
    return true;
  }
  // En lote: el toque no construye, propone el reparto alrededor (se ve en
  // el mapa) y espera a «Confirmar»; otro toque lo mueve
  if (batchActive()) {
    const b = state.batch;
    state.buildFail = null;
    // Puestos en línea: el primer toque marca un extremo; el segundo, el otro
    if (lineMode() && (b.a < 0 || b.plan)) {
      b.a = tile;
      b.plan = null;
      b.hover = null;
      ui.refreshDock();
      ui.update(game, human, state.ratio, state.buildMode);
      return true;
    }
    const prop = batchProposal(tile, lineMode() ? b.a : -1);
    b.a = -1;
    state.batch.plan = prop.ok ? prop : null;
    if (!prop.ok) {
      ui.hint(prop.note, 'warn');
      sound.play('error', 0.7, 300);
    }
    ui.refreshDock();
    ui.update(game, human, state.ratio, state.buildMode);
    return prop.ok;
  }
  const at = game.snapBuildTile(human, kind, tile);
  const check = game.canBuild(human, kind, at);
  if (!check.ok) {
    state.buildFail = { tile: at, until: performance.now() + 1800 };
    ui.hint(check.reason, 'warn');
    sound.play('error', 0.7, 300);
    return false;
  }
  humanIntent({ type: 'build', tile: at, kind });
  state.buildFail = null;
  if (!keep) state.buildMode = null; // Mayús mantiene el modo para construir varios
  const m = game.map;
  state.ping = { x: m.x(at) + 0.5, y: m.y(at) + 0.5, t: performance.now(), danger: false, small: true };
  return true;
}

// ------------------------------------------------------ construir en lote

/** El edificio que se está colocando, si es de lote y la cantidad elegida pasa de 1. */
function batchActive() {
  const kind = state.buildMode;
  return kind && batchable(kind) && state.batch.n !== 1 && state.game?.phase === 'playing' && state.human?.alive ? kind : null;
}

/** ¿Se están colocando puestos defensivos en línea (entre dos toques)? */
function lineMode() {
  return state.batch.line && batchActive() === 'fort';
}

/**
 * Propuesta de un lote alrededor de `tile` (o, con `from`, en línea desde esa
 * casilla hasta `tile`): las casillas (las que da el oro y caben), lo que
 * cuestan de verdad (cada una a su precio de la escalera), el oro que te
 * quedaría y, si son menos de las pedidas, por qué.
 */
function batchProposal(tile, from = -1) {
  const { game, human } = state;
  const kind = state.buildMode;
  const asked = batchCount(state.batch.n);
  const base = { mode: 'build', kind, tile, from, tiles: [], count: 0, total: 0, left: human.gold, asked, note: '', ok: false, at: performance.now() };
  const reason = game.batchReason(human, kind);
  if (reason) return { ...base, note: reason };
  const plan = game.batchPlan(human, kind, asked);
  if (!plan.units) return { ...base, note: `Te faltan ${formatNumber(Math.ceil(plan.next - human.gold))} de oro` };
  const tiles = from >= 0 ? lineSites(game, human, kind, from, tile, plan.units) : spreadSites(game, human, kind, tile, plan.units);
  if (!tiles.length) return { ...base, note: from >= 0 ? 'En esa línea no hay sitio tuyo libre' : BUILDINGS[kind].coastal ? 'No hay costa tuya libre cerca de ahí' : 'No hay sitio tuyo libre cerca de ahí' };
  let total = 0;
  for (let i = 0; i < tiles.length; i++) total += plan.prices[i];
  let note = '';
  if (tiles.length < plan.units) note = from >= 0 ? `En esa línea caben ${tiles.length}` : `Cerca de ahí solo caben ${tiles.length}`;
  else if (plan.units < asked && state.batch.n !== 'max') note = `El oro da para ${plan.units} de ${asked}`;
  return { ...base, tiles, count: tiles.length, total, left: human.gold - total, note, ok: true };
}

/** Propuesta de «Mejorar ×N»: los edificios de ese tipo que subirían un nivel (del más bajo al más alto) y lo que cuesta. */
function upgradeProposal() {
  const { game, human } = state;
  const kind = state.buildMode;
  const asked = batchCount(state.batch.n);
  const base = { mode: 'upgrade', kind, tile: -1, from: -1, tiles: [], count: 0, total: 0, left: human.gold, asked, note: '', ok: false, at: performance.now() };
  const reason = game.batchReason(human, kind);
  if (reason) return { ...base, note: reason };
  const cands = game.upgradeCandidates(human, kind);
  if (!cands.length) return { ...base, note: 'No hay nada que mejorar ahora' };
  const plan = game.batchPlan(human, kind, Math.min(asked, cands.length));
  if (!plan.units) return { ...base, note: `Te faltan ${formatNumber(Math.ceil(plan.next - human.gold))} de oro` };
  const list = cands.slice(0, plan.units);
  let note = '';
  if (plan.units < Math.min(asked, cands.length)) note = `El oro da para ${plan.units} de ${Math.min(asked, cands.length)}`;
  else if (cands.length < asked && state.batch.n !== 'max') note = `Solo hay ${cands.length} para mejorar`;
  return { ...base, tiles: list.map((b) => b.tile), count: list.length, total: plan.total, left: plan.left, note, ok: true };
}

/** La propuesta fijada, si sigue valiendo para lo que se está colocando. */
function batchPlanNow() {
  const b = state.batch;
  if (b.plan && (b.plan.kind !== state.buildMode || !batchActive())) b.plan = null;
  return b.plan;
}

/**
 * Lo que se pinta en el mapa del lote: la propuesta fijada (se rehace cuatro
 * veces por segundo: el oro y el mapa cambian mientras decides) o, con el
 * ratón, la que sigue al cursor.
 */
function batchOverlay(now) {
  const kind = batchActive();
  const b = state.batch;
  if (!kind) {
    b.plan = null;
    b.hover = null;
    b.a = -1;
    return null;
  }
  let plan = batchPlanNow();
  if (plan) {
    if (now - plan.at > 250) {
      plan = plan.mode === 'upgrade' ? upgradeProposal() : batchProposal(plan.tile, plan.from);
      b.plan = plan;
    }
    return plan;
  }
  // En línea: con un extremo ya marcado, se ve (y con el ratón, la línea hasta el cursor)
  const line = lineMode();
  const from = line ? b.a : -1;
  const mark = from >= 0 ? { mode: 'build', kind, tiles: [], count: 0, total: 0, from, tile: -1 } : null;
  if (TOUCH || state.drag || state.hover.tile < 0 || (line && from < 0)) return mark;
  const h = b.hover;
  if (h && h.tile === state.hover.tile && h.from === from && h.kind === kind && h.n === b.n && now - h.at < 250) return h.prop;
  // (al mover el ratón, como mucho 12 veces por segundo)
  if (h && h.from === from && h.kind === kind && h.n === b.n && now - h.at < 80) return h.prop;
  const prop = batchProposal(state.hover.tile, from);
  b.hover = { tile: state.hover.tile, from, kind, n: b.n, at: now, prop };
  return prop;
}

/** Puestos defensivos en línea (entre dos toques) o repartidos alrededor de uno. */
function toggleBatchLine() {
  const { game, human } = state;
  const b = state.batch;
  b.line = !b.line;
  b.a = -1;
  b.plan = null;
  b.hover = null;
  if (game && human) ui.update(game, human, state.ratio, state.buildMode);
}

/** Cambia la cantidad del lote (1, 5, 10, 25 o 'max'). La propuesta fijada se rehace con la nueva. */
function setBatchSize(n) {
  const { game, human } = state;
  const v = n === 'max' ? 'max' : BATCH_SIZES.includes(Number(n)) ? Number(n) : 1;
  const b = state.batch;
  b.n = v;
  b.hover = null;
  if (b.plan && batchActive()) {
    const next = b.plan.mode === 'upgrade' ? upgradeProposal() : batchProposal(b.plan.tile, b.plan.from);
    b.plan = next.ok ? next : null;
  } else b.plan = null;
  if (game && human) ui.update(game, human, state.ratio, state.buildMode);
}

/** «Mejorar ×N»: propone (o retira) la mejora en lote de lo que se está colocando. */
function toggleBatchUpgrade() {
  const { game, human } = state;
  if (!game || !human || !batchActive()) return;
  const b = state.batch;
  b.a = -1;
  if (b.plan && b.plan.mode === 'upgrade') b.plan = null;
  else {
    const prop = upgradeProposal();
    b.plan = prop.ok ? prop : null;
    if (!prop.ok) {
      ui.hint(prop.note, 'warn');
      sound.play('error', 0.7, 300);
    }
  }
  ui.update(game, human, state.ratio, state.buildMode);
}

/** «Confirmar»: manda el lote como una sola orden, con su número (se aplica una vez). */
function confirmBatch() {
  const { game, human } = state;
  let plan = batchPlanNow();
  if (!game || !human || !plan) return false;
  // Con lo que vale ahora mismo, no con lo de hace un momento
  plan = plan.mode === 'upgrade' ? upgradeProposal() : batchProposal(plan.tile, plan.from);
  if (!plan.ok) {
    state.batch.plan = null;
    ui.hint(plan.note || 'Ya no se puede', 'warn');
    sound.play('error', 0.7, 300);
    ui.update(game, human, state.ratio, state.buildMode);
    return false;
  }
  const sent = plan.mode === 'upgrade'
    ? humanIntent({ type: 'upgradeBatch', kind: plan.kind, count: plan.count, seq: nextBankSeq() })
    : humanIntent({ type: 'buildBatch', kind: plan.kind, tiles: plan.tiles, seq: nextBankSeq() });
  state.batch.plan = null;
  if (sent) {
    state.buildMode = null;
    const m = game.map;
    const t = plan.tiles[0];
    state.ping = { x: m.x(t) + 0.5, y: m.y(t) + 0.5, t: performance.now(), danger: false, small: true };
  }
  ui.update(game, human, state.ratio, state.buildMode);
  return sent;
}

/** Lo que enseña la franja de colocar sobre el lote (o null si lo que se coloca no es de lote). */
function batchInfo() {
  const { game, human } = state;
  const kind = state.buildMode;
  if (!game || !human || !kind || !batchable(kind) || game.phase !== 'playing') return null;
  const n = state.batch.n;
  const want = batchCount(n);
  const reason = game.batchReason(human, kind);
  const plan = game.batchPlan(human, kind, want);
  const cands = n === 1 || reason ? 0 : game.upgradeCandidates(human, kind).length;
  return {
    kind,
    n,
    sizes: BATCH_SIZES,
    want,
    reason,
    units: plan.units,
    total: plan.total,
    missing: plan.units ? 0 : Math.ceil(plan.next - human.gold),
    upgradable: cands,
    upN: Math.min(cands, plan.units),
    names: BATCH_NAMES[kind],
    proposal: batchPlanNow(),
    // Puestos en línea: null si no toca; si no, activado o no y si ya hay un extremo marcado
    line: kind === 'fort' && n !== 1 ? { on: state.batch.line, from: state.batch.line && state.batch.a >= 0 } : null,
  };
}

/** El fantasma sale este trozo por encima del dedo, para verlo al arrastrar. */
const DRAG_LIFT = 56;

/**
 * Arrastrar un edificio desde la bandeja hasta el mapa (con el dedo): el
 * fantasma sigue al dedo (un poco por encima) en verde o en rojo y al soltar
 * se construye ahí. Soltarlo sobre los paneles lo cancela; cerca del borde,
 * el mapa se desplaza.
 */
function buildDrag(phase, kind, cx, cy) {
  const { game, human } = state;
  if (phase === 'start') {
    if (state.demo || !game || !human || !human.alive || game.phase !== 'playing') return false;
    if (BUILDINGS[kind]?.unit === 'capital') return false; // la mejora de la capital no se coloca
    if (needsCapital(game, human)) kind = 'capital';
    state.buildMode = kind;
    state.buildFail = null;
    state.drag = { kind, tile: -1, x: cx, y: cy };
    ui.update(game, human, state.ratio, state.buildMode);
    return true;
  }
  const d = state.drag;
  if (!d) return false;
  const r = canvas.getBoundingClientRect();
  const over = document.elementFromPoint(cx, cy);
  const onMap = over === canvas;
  d.x = cx - r.left;
  d.y = cy - r.top;
  d.tile = onMap ? tileAt(d.x, d.y - DRAG_LIFT) : -1;
  if (phase === 'move') return true;
  state.drag = null;
  if (phase === 'end' && d.tile >= 0) placeBuilding(d.tile);
  else state.buildMode = null; // soltado fuera del mapa: se cancela
  if (game && human) ui.update(game, human, state.ratio, state.buildMode);
  return true;
}

/** Mientras se arrastra un edificio cerca del borde de la pantalla, el mapa se desplaza. */
function dragEdgePan(dt) {
  const d = state.drag;
  if (!d) return;
  const m = 48;
  const v = 420 * Math.min(0.05, dt / 1000);
  let dx = 0;
  let dy = 0;
  if (d.x < m) dx = v;
  else if (d.x > camera.viewW - m) dx = -v;
  if (d.y - DRAG_LIFT < m) dy = v;
  if (dx || dy) {
    camera.pan(dx, dy);
    d.tile = tileAt(d.x, d.y - DRAG_LIFT);
  }
}

/** Edificios que suben de nivel tocándolos (la capital tiene su panel). */
const LEVELED = new Set(['city', 'port', 'factory', 'fort', 'sam', 'silo']);

/**
 * Edificio tuyo bajo el toque (sx, sy), si el toque cae en tu territorio: el
 * más cercano a menos de ~16 px (o de su tamaño en pantalla).
 */
function ownBuildingAt(sx, sy, tile) {
  const { game, human } = state;
  if (!game || !human || tile < 0 || game.owner[tile] !== human.id) return null;
  const m = game.map;
  const reach = Math.max(16, camera.zoom * RES * 2.2);
  let best = null;
  let bestD = reach * reach;
  for (const b of game.buildings) {
    if (b.owner !== human.id || !LEVELED.has(b.kind)) continue;
    const [bx, by] = camera.worldToScreen(m.x(b.tile) + 0.5, m.y(b.tile) + 0.5);
    const d = (bx - sx) * (bx - sx) + (by - sy) * (by - sy);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/** Dónde se dibuja la vista previa del edificio: el dedo que arrastra, el último sitio sin hueco o el ratón. */
function buildPreviewTile(now) {
  if (state.drag) return state.drag.tile;
  if (state.buildFail && now < state.buildFail.until) return state.buildFail.tile;
  return TOUCH ? -1 : state.hover.tile;
}

/** Parte de tus soldados que guarda cada pulsación de «Guardar» (o X). */
const BANK_STEP = 0.25;

const buildKeys = Object.fromEntries(BUILDING_KINDS.map((k) => [BUILDINGS[k].key, k]));

const input = new Input(canvas, camera, {
  onClick(sx, sy, shift, touch = false) {
    if (state.demo || !state.human || !state.human.alive) return;
    let tile = tileAt(sx, sy);
    if (tile < 0) return;
    if (state.buildMode) {
      placeBuilding(tile, { keep: shift });
      return;
    }
    if (state.game.phase === 'playing') {
      // (doc-2.3) La etiqueta «Activar · coste» de un punto o lugar tuyo
      const act = state.renderer?.activateAt(sx, sy);
      if (act) {
        humanIntent({ type: 'activate', what: act.what, id: act.id });
        return;
      }
      // (doc-2.4) Un edificio tuyo: su ficha con «Mejorar» (antes solo se
      // mejoraba eligiéndolo en la barra y tocándolo, y casi nadie lo sabía)
      const own = ownBuildingAt(sx, sy, tile);
      if (own) {
        if (ui.ownedOpen(own)) ui.hideFicha();
        else ui.showOwnedBuilding(state.game, state.human, own, () => {
          const m = state.game.map;
          const [bx, by] = camera.worldToScreen(m.x(own.tile) + 0.5, m.y(own.tile) + 0.5);
          const r = canvas.getBoundingClientRect();
          return [r.left + bx, r.top + by];
        });
        return;
      }
      tile = aimTap(sx, sy, tile, touch);
    }
    // Los buques no se mueven (su zona se elige al botarlos); en el despliegue
    // el clic en el agua sí llega, para explicar por qué no se puede empezar ahí
    if (!state.game.map.isLand(tile) && state.game.phase !== 'spawn') return;
    humanIntent({ type: 'action', tile, ratio: state.ratio });
    // Marcar el destino de la orden tanto con ratón como con pantalla táctil.
    if (state.game.phase === 'playing' && state.game.owner[tile] !== state.human.id && !state.game.inCeasefire() && !state.human.allies.has(state.game.owner[tile])) {
      const m = state.game.map;
      state.ping = { x: m.x(tile) + 0.5, y: m.y(tile) + 0.5, t: performance.now(), danger: false, small: true };
    }
    // Información útil: lo que se espera de este ataque (aproximado)
    const g = state.game;
    const h = state.human;
    const o = g.owner[tile];
    // (doc-2.17) En el alto el fuego no hay previsión: la orden no sale y el juego ya lo avisa
    if (g.phase === 'playing' && !g.inCeasefire() && o !== h.id && !(o && h.allies.has(o))) {
      // El mismo envío que muestra el panel (mismo turno, misma cifra)
      const troops = ui.nextSend(h);
      if (troops >= 1) {
        // Envío y reserva; previsión; y, aparte, tu exposición si te atacan (DEV04)
        const pv = g.attackPreview(h, tile, troops);
        const who = o ? g.players[o].name : 'Tierra libre';
        const expo = pv.incoming ? ` · ⚠ te atacan con ${fmtTroops(pv.incoming)}${pv.exposure === 'alta' ? ' (tus soldados no bastan)' : ''}` : '';
        // (doc-2.9) Lo que te llevarías si la eliminas
        const loot = pv.loot >= 1000 ? ` · botín si la eliminas ~${formatNumber(pv.loot)}` : '';
        ui.hint(`${who}: envías ${fmtTroops(pv.send)}, te quedan ${fmtTroops(pv.reserve)} · previsión ~${formatNumber(pv.tiles)} cas.${o ? ` (riesgo ${pv.risk})` : ''}${loot}${expo}`, pv.exposure === 'alta' || (o && pv.risk === 'alto') ? 'warn' : 'info');
      }
    }
  },
  // (F4) Mantener el clic sobre un objetivo: otro envío con tu % cada 0,5 s
  // (devuelve false para dejar de repetir: tu tierra, un aliado, el mar…)
  onHold(sx, sy) {
    const { game, human } = state;
    if (state.demo || !game || !human || !human.alive || state.buildMode || game.phase !== 'playing') return false;
    const tile = tileAt(sx, sy);
    if (tile < 0 || !game.map.isLand(tile)) return false;
    const o = game.owner[tile];
    if (o === human.id || (o && human.allies.has(o))) return false;
    // (doc-2.17) En el alto el fuego no se repite: el primer clic ya recibió el aviso
    if (game.inCeasefire()) return false;
    humanIntent({ type: 'action', tile, ratio: state.ratio });
    return true;
  },
  onRightClick(sx, sy) {
    if (state.buildMode) {
      state.buildMode = null;
      return;
    }
    if (state.demo || !state.human) return;
    // Clic derecho / pulsación larga sobre otra nación: abrir su ficha
    const tile = tileAt(sx, sy);
    const owner = tile >= 0 ? state.game.owner[tile] : 0;
    if (owner && owner !== state.human.id) {
      openNation(owner);
      // Ya sabe mirar sin atacar: la pista no vuelve a salir
      if (ui.lookHint || lookHintCount() < LOOK_TIMES) setLookHintCount(LOOK_TIMES);
      ui.lookHint = false;
    } else ui.closeNation();
  },
  onEscape() {
    // Escape: primero cancela lo que haya abierto (construir, ficha, desarrollo); si no hay nada, el menú
    const dev = document.getElementById('panel-desarrollo');
    const nation = document.getElementById('panel-nacion');
    if (state.buildMode || !nation.hidden || !dev.hidden) {
      state.buildMode = null;
      ui.closeNation();
      if (!dev.hidden) ui.toggleDev(false);
      return;
    }
    if (!state.demo && state.game && !hayDialogo()) openGameMenu();
  },
  buildKeys,
  onBuildKey: setBuildMode,
  onHover(sx, sy) {
    state.hover = { tile: sx < 0 ? -1 : tileAt(sx, sy), x: sx, y: sy };
    if (!state.demo && state.game && !TOUCH) ui.updateTooltip(state.game, state.hover.tile, sx, sy, camera.zoom);
  },
  onRatio: setRatio,
  onRatioStep: (d) => setRatio(state.ratio + d),
  onCenter: centerOnHuman,
});

parte = new WarReport({ camera, sound, input, renderer: () => state.renderer });

// Intro confirma el lote propuesto (lo mismo que su botón «Confirmar»)
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.repeat || !batchPlanNow() || hayDialogo()) return;
  const t = e.target;
  // (escribiendo, o con el foco en un botón, Intro es de ellos: no dos órdenes)
  if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(t.tagName))) return;
  e.preventDefault();
  confirmBatch();
});

ui.on({
  // Objetivos (A6): sonido al cumplir uno y, si se cierra la tarjeta, queda apagada en Ajustes
  onObjectiveDone: (id, st) => {
    sound.play(st.current ? 'misionHecha' : 'logro', 0.9, 0);
    if (state.guided) guidedStep(id, st);
  },
  onObjectivesOff: () => {
    profile.ajustes.objetivos = false;
    saveProfile(profile);
    ui.hint('Objetivos ocultos: se pueden volver a activar en Ajustes → Partida');
  },
  onZoom: (f) => camera.zoomToward(camera.viewW / 2, camera.viewH / 2, f),
  onRatio: setRatio,
  onShare: (share) => humanIntent({ type: 'share', share }),
  // Reserva del ayuntamiento: la ficha manda una cantidad exacta
  onBankOrder: bankOrder,
  onUpgradeCapital: () => setBuildMode('capUp'),
  onBuildDrag: buildDrag,
  // Desarrollo y diplomacia ampliada
  onSpec: (spec) => humanIntent({ type: 'spec', spec }),
  onActivate: (what, id) => humanIntent({ type: 'activate', what, id }),
  onUpgradeBuilding: (b) => {
    const { game, human } = state;
    if (!game || !human) return;
    const check = game.canBuild(human, b.kind, b.tile);
    if (!check.ok) {
      ui.hint(check.reason, 'warn');
      sound.play('error', 0.7, 300);
      return;
    }
    humanIntent({ type: 'build', kind: b.kind, tile: b.tile });
  },
  onResearch: (tech) => humanIntent({ type: 'research', tech }),
  onPact: (id, on) => humanIntent({ type: 'proposePact', targetId: id, on }),
  onPeace: (id, tribute) => humanIntent({ type: 'offerPeace', targetId: id, tribute }),
  onAskHelp: () => humanIntent({ type: 'askHelp' }),
  onRespondOffer: (fromId, kind, accept) => humanIntent({ type: kind === 'pact' ? 'respondPact' : 'respondPeace', fromId, accept }),
  onFocusFront: focusFront,
  onExit(force) {
    // Botón «Menú»: el menú en partida (continuar, ajustes rápidos, guía, abandonar)
    if (!force && !state.demo) {
      openGameMenu();
      return;
    }
    const wasOnline = state.online;
    // En línea, quien sale a media partida se rinde (su tierra queda libre
    // para todos igual) en vez de dejar su nación quieta
    if (wasOnline && stillPlaying() && !state.coop) humanIntent({ type: 'surrender' });
    finishGame();
    backToMenu();
    if (wasOnline) home.returnTo('multijugador');
  },
  /** «Ver historial» de la pantalla final de una clasificatoria. */
  onRankedHistory() {
    if (state.ranked) rankedNext('historial');
  },
  /** Botón «Rendirse»: pregunta con el puesto en que te retirarías. */
  onSurrenderAsk() {
    if (!stillPlaying() || state.coop) return;
    ui.confirmExit(!!state.ranked, { surrender: true, place: withdrawPlace(state.game, state.human) });
  },
  /** Confirmado: la orden va por la partida (también en línea); el final sale al caer tu nación. */
  onSurrender() {
    if (!stillPlaying() || state.coop) return;
    notePendingPlace();
    humanIntent({ type: 'surrender' });
  },
  /** Revancha: misma partida contra la IA; en línea, la revancha de grupo en la misma sala. */
  onRematch() {
    // Clasificatoria en línea: no hay revancha en la sala; se vuelve a la cola (C3)
    if (state.online && state.ranked === 'sala') {
      rankedNext('buscar');
      return;
    }
    if (state.online) {
      if (state.sala?.isHost) openRematch();
      else joinRematch();
      return;
    }
    finishGame();
    if (!state.lastOpts) {
      ui.hideEnd();
      backToMenu();
      return;
    }
    // El informe final se quita con la carga ya delante (si no, asomaba el mapa acabado)
    if (state.lastOpts.ranked === 'ia') startRanked();
    else startGame(state.lastOpts);
  },
  onBuildMode: setBuildMode,
  // Construir en lote
  batchInfo,
  onBatchSize: setBatchSize,
  onBatchUpgrade: toggleBatchUpgrade,
  onBatchLine: toggleBatchLine,
  // Gestor de edificios («Desarrollo → Edificios»): ir a uno en el mapa y mejorar varios
  onLocateBuilding: (b) => {
    const m = state.game?.map;
    if (!m || !b) return;
    const x = m.x(b.tile) + 0.5;
    const y = m.y(b.tile) + 0.5;
    camera.flyTo(x, y, Math.max(camera.zoom, 5 / RES));
    state.ping = { x, y, t: performance.now(), danger: false, small: true };
  },
  // (doc-2.16) La tarjeta de un punto en disputa: ir hasta él
  onLocatePoint: (pt) => {
    if (!state.game || !pt) return;
    const x = pt.x + 0.5;
    const y = pt.y + 0.5;
    camera.touched = true; // lo has pedido tú: la cámara que acompaña no te devuelve a tu país
    camera.flyTo(x, y, Math.max(camera.zoom, 3 / RES));
    state.ping = { x, y, t: performance.now(), danger: false, small: true };
  },
  onManagerUpgrade: (kind, count) => {
    const { game, human } = state;
    if (!game || !human || !Number.isInteger(count) || count < 1) return;
    if (batchable(kind)) {
      humanIntent({ type: 'upgradeBatch', kind, count, seq: nextBankSeq() });
      return;
    }
    // (el silo no entra en los lotes: se mejora uno, el de nivel más bajo)
    const b = game.upgradeCandidates(human, kind)[0];
    if (!b) return;
    const check = game.canBuild(human, kind, b.tile);
    if (check.ok) humanIntent({ type: 'build', kind, tile: b.tile });
    else {
      ui.hint(check.reason, 'warn');
      sound.play('error', 0.7, 300);
    }
  },
  onBatchConfirm: confirmBatch,
  onFocusPlayer(id) {
    const label = state.renderer?.labels.find((l) => l.player.id === id);
    if (label) camera.flyTo(label.x, label.y, Math.max(camera.zoom, 3.5 / RES));
    if (state.human && id !== state.human.id) openNation(id);
  },
  onProposeAlliance(id) {
    const incoming = state.game.pendingRequest(id, state.human?.id);
    if (incoming) humanIntent({ type: 'respondAlliance', fromId: id, accept: true });
    else humanIntent({ type: 'proposeAlliance', targetId: id });
  },
  onBreakAlliance: (id) => humanIntent({ type: 'breakAlliance', targetId: id }),
  onDonate: (id, resource) => humanIntent({ type: 'donate', targetId: id, resource, ratio: state.ratio }),
  onLookHint: () => setLookHintCount(lookHintCount() + 1),
  onEmoji: (id, emoji) => humanIntent({ type: 'emoji', targetId: id, emoji }),
  onRespondAlliance: (fromId, accept) => humanIntent({ type: 'respondAlliance', fromId, accept }),
  onCancelAttack: (targetId) => humanIntent({ type: 'cancelAttack', targetId }),
  // «＋» de una tarjeta de combate: otro envío con tu % (F4)
  // (con `fromBank`, los soldados salen de la reserva del ayuntamiento: el «🏰» de la tarjeta)
  onReinforce: (targetId, fromBank = false) => humanIntent(fromBank ? { type: 'reinforce', targetId, ratio: state.ratio, fromBank: true } : { type: 'reinforce', targetId, ratio: state.ratio }),
});

// -------------------------------------------------------------------- bucle

// Turnos de simulación por fotograma, como mucho: si el equipo va justo, la
// partida va un pelín más lenta en vez de dar tirones intentando recuperar
// (en el móvil, 2: un fotograma con 3 turnos y el dibujo se notaba)
const MAX_TICKS_PER_FRAME = TOUCH ? 2 : 3;
// Tiempo de simulación por fotograma (ms): el turno se reparte entre fotogramas.
// Con la simulación atrasada, más (para que no se vaya quedando lenta)
const SIM_SLICE_MS = 4;
const SIM_SLICE_BEHIND_MS = TOUCH ? 12 : 14;
// En línea, lo mismo (y al recuperar turnos atrasados, hasta 40 ms por fotograma)
const NET_SLICE = { ms: SIM_SLICE_MS, behindMs: SIM_SLICE_BEHIND_MS, catchupMs: 40 };

// El bucle en el menú (dic-2026). Sin partida no hay nada que dibujar ni que
// simular, pero pedir un fotograma en cada refresco obligaba al navegador a
// pasar por el hilo principal 60 (o 90, o 120) veces por segundo: recalcular
// los estilos de todo lo que se anima, repasar las capas y entregarlas. Con
// el menú quieto era lo único que lo pedía. Ahora, tras un par de segundos
// sin partida, el bucle descansa (un latido cada cuarto de segundo, para el
// sonido y poco más): las animaciones del menú y su desplazamiento quedan
// enteros para el compositor, y el teléfono se calienta menos. Al empezar una
// partida (o al volver de ella) se despierta al instante (wakeLoop).
const LOOP_REST_AFTER_MS = 2500;
const LOOP_REST_BEAT_MS = 250;
let loopTimer = 0;

/** ¿Puede descansar el bucle? Solo en el menú, sin partida ni su último fotograma por borrar. */
function loopCanRest(now) {
  let idle = false;
  try {
    idle = state.booted && !state.game && !state.backdrop && !document.hidden && home.menuCovers();
  } catch {
    idle = false;
  }
  if (!idle) state.loopBusyAt = now;
  return idle && now - (state.loopBusyAt || 0) > LOOP_REST_AFTER_MS;
}

/** Pide el fotograma siguiente: en cada refresco, o al paso lento si el bucle descansa. */
function nextFrame(now) {
  if (loopCanRest(now)) {
    loopTimer = setTimeout(() => {
      loopTimer = 0;
      requestAnimationFrame(frame);
    }, LOOP_REST_BEAT_MS);
  } else requestAnimationFrame(frame);
}

/** Saca al bucle de su descanso (empieza una partida, se vuelve de ella). */
function wakeLoop() {
  state.loopBusyAt = performance.now();
  if (!loopTimer) return;
  clearTimeout(loopTimer);
  loopTimer = 0;
  // (los latidos lentos no son fotogramas de la partida: el contador de fps empieza de cero)
  fpsStat.n = 0;
  fpsStat.at = 0;
  requestAnimationFrame(frame);
}

/**
 * (en solitario) ¿Toca esperar por el parte de guerra? Con tu nación en pie y
 * sin la pantalla final delante: de espectador, la partida no se para.
 */
function soloBreak(game, now) {
  if (state.demo || state.holdSim || !state.human?.alive || !finBox.hidden) return false;
  return breakHold.holding(game, now);
}

/**
 * Parte de guerra (regla `breaks`): con la partida parada en una marca se
 * enseña el parte; cuando sigue, se cierra y arriba queda el aviso del alto
 * el fuego. En solitario el parón lo lleva `breakHold`; en línea lo marca el
 * anfitrión, que deja de dar turnos (multiplayer.js).
 */
function frameBreak(now, game) {
  if (!parte) return;
  const human = state.human;
  const on = !!game && !state.demo && !!human && game.phase === 'playing' && finBox.hidden;
  const left = !on ? 0 : state.net ? state.net.breakLeft() : breakHold.left(game, now);
  if (left > 0 && !parte.isOpen) {
    parte.open(game, human, { leftMs: left, onSkip: state.net ? null : () => breakHold.skip(game), rec: state.rec });
  } else if (left <= 0 && parte.isOpen) parte.close();
  if (parte.isOpen) parte.tick(now, left);
  parte.truce(on && !parte.isOpen && game.inCeasefire() ? game.ceasefireLeft() : 0);
}

/**
 * Un fotograma. El siguiente se pide lo primero y cada parte va por separado:
 * si algo falla (simulación, dibujo, minimapa o paneles), se registra (ver
 * errores.js) y la partida sigue; antes, un solo fallo la dejaba congelada.
 */
function frame(now) {
  nextFrame(now);
  // Ajuste «Límite de fotogramas»: los que sobran se saltan enteros (ver
  // ritmo.js). En el móvil, «sin límite» pinta la mitad en pantallas de
  // 120 Hz o más (el doble de dibujo era más calor y batería para nada); las
  // de 90 Hz van a 90 (antes se quedaban en 45: uno de cada dos)
  if (!pacer.tick(now, profile.ajustes.fpsMax || 0)) return;
  countFps(now);
  const dt = Math.min(250, now - state.last);
  state.last = now;
  const game = state.game;
  try {
    updateSpeedBox();
    // (con el límite en 30, ir a 33 ms es ir bien: antes bajaba la resolución sola)
    // (repitiendo una partida tras volver a entrar, los fotogramas son largos adrede: ni bajan la calidad ni cuentan)
    const recovering = !!state.net?.recovering;
    if (!recovering) adaptQuality(pacer.norm(now - (state.lastRaw || now)));
    if (state.lastRaw && !recovering) telemetry.frame(now - state.lastRaw);
    state.lastRaw = now;
    if (game && game.phase !== 'ended') {
      // (fase 6) Lo que tarda la simulación por turno, para la telemetría de rendimiento
      const simT0 = performance.now();
      const simK0 = game.ticks;
      if (state.net) {
        state.net.update();
      } else if (soloBreak(game, now)) {
        // Parte de guerra: la partida espera 30 s de reloj en la marca (ver frameBreak)
        state.acc = 0;
      } else if (state.speed > 0 && !state.holdSim) {
        state.acc += dt * state.speed;
        // El turno se reparte entre fotogramas (tickPart, mismo resultado):
        // unos milisegundos por fotograma en vez de un turno entero de golpe.
        // Antes, con el mundo en plena expansión, cada turno (10 por segundo)
        // alargaba un fotograma: un tirón constante. Si la simulación se queda
        // atrás, el presupuesto crece para alcanzarla
        const deadline = performance.now() + (state.acc >= 2 * TICK_MS ? SIM_SLICE_BEHIND_MS : SIM_SLICE_MS);
        let steps = 0;
        if (game.midTick && game.tickPart(deadline)) steps++;
        // (al llegar a una marca del parte de guerra se deja de dar turnos)
        while (!game.midTick && state.acc >= TICK_MS && steps < MAX_TICKS_PER_FRAME && performance.now() < deadline && !soloBreak(game, now)) {
          state.acc -= TICK_MS;
          if (game.tickPart(deadline)) steps++;
        }
        // Si el equipo no da para más, la partida va un pelín más lenta en vez de acumular deuda
        if (state.acc > MAX_TICKS_PER_FRAME * TICK_MS) state.acc = MAX_TICKS_PER_FRAME * TICK_MS;
        // …y se mide cuánto, para enseñarlo junto a los fps (ritmo.js)
        if (gamePace.game !== game) {
          gamePace.reset();
          gamePace.game = game;
        }
        gamePace.note(dt * state.speed, game.ticks - simK0);
      }
      telemetry.sim(performance.now() - simT0, game.ticks - simK0);
    }
  } catch (err) {
    reportError(err, 'simulación');
  }
  try {
    frameBreak(now, game);
  } catch (err) {
    reportError(err, 'parte de guerra');
  }
  try {
    frameWorld(now, dt, game);
  } catch (err) {
    reportError(err, 'cámara y sonido');
  }
  // (en el menú no hay partida que dibujar)
  if (!state.demo) {
    try {
      dragEdgePan(dt);
      // Con la pantalla final encima (un velo oscuro y una tarjeta grande
      // sobre el mapa) no hace falta pintarlo a todo ritmo: unas 15 veces por
      // segundo si la partida sigue por detrás (te han eliminado y los demás
      // continúan), unas 8 si ya acabó y el mapa no cambia. Así la pantalla
      // final, sus gráficas y la repetición se quedan con el equipo entero
      const tapado = !!game && !finBox.hidden && !camera.moving && !state.drag;
      if (!tapado || now - (state.tapadoAt || 0) >= (game.phase === 'ended' ? 120 : 62)) {
        state.tapadoAt = now;
        const lote = game ? batchOverlay(now) : null; // (sin nada que colocar, olvida la propuesta)
        state.renderer?.draw(now, { buildMode: state.buildMode, hoverTile: batchActive() && !state.drag ? -1 : buildPreviewTile(now), batch: lote, ping: state.ping, spawn: state.spawnPreview, dragging: !!state.drag, safe: game && game.phase === 'spawn' ? safeBand(now) : null });
      }
    } catch (err) {
      reportError(err, 'dibujo del mapa');
    }
    // Cifras vivas del panel DESPUÉS del mapa: si se escribe en la página
    // antes, el primer `ctx.font` del dibujo obliga al navegador a recalcular
    // los estilos a mitad de fotograma (y luego otra vez al final)
    try {
      // Equipo justo (menos de ~45 fotogramas por segundo): las cifras que
      // ruedan se escriben ~15 veces por segundo; si va sobrado, en cada uno
      // (y las barras del panel avanzan a saltos pequeños en vez de con una
      // transición continua, que obligaba a recalcular estilos en todos los
      // fotogramas: ver «equipo-justo» en estilo.css)
      // En el móvil, las cifras siempre a ~15 por segundo: a 60 o 90 no se
      // leen mejor y cada escritura es un recálculo de estilos del panel
      const justo = quality.ema > 22 ? true : quality.ema < 17.5 ? false : !!state.justo;
      if (justo !== !!state.justo) {
        state.justo = justo;
        document.body.classList.toggle('equipo-justo', justo);
      }
      ui.numbersGap = justo || TOUCH ? 62 : 0;
      ui.liveNumbers(state.game, state.human);
      ui.animate(dt);
    } catch (err) {
      reportError(err, 'paneles');
    }
  }
  // Sin partida detrás del menú: el último fotograma de la anterior se borra en
  // cuanto el menú la tapa, para que no asome en las transiciones entre pantallas
  if (state.backdrop && !state.game && home.menuCovers()) {
    state.backdrop = false;
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
  }
  // Y mientras el menú lo tapa y no hay partida, el lienzo del mapa ni se
  // compone: era una capa a pantalla completa (vacía) debajo de todo el menú
  const tapado = !state.game && !state.backdrop && home.menuCovers();
  if (tapado !== !!state.lienzoOculto) {
    state.lienzoOculto = tapado;
    canvas.style.visibility = tapado ? 'hidden' : '';
  }
  try {
    if (!state.demo && state.game && !minimapBox.classList.contains('plegado')) minimap.draw(now);
    sound.update(state.game, camera, state.human, state.demo, !!state.ranked);
    updatePointer(now);
  } catch (err) {
    reportError(err, 'minimapa y sonido');
  }
  // Pantalla encendida mientras dura la partida (y solo entonces)
  if (now - (state.wakeAt || 0) > 1000) {
    state.wakeAt = now;
    pantallaActiva.set(profile.ajustes.pantallaActiva !== false && !state.demo && !!state.game && state.game.phase !== 'ended' && finBox.hidden);
  }
  if (!state.demo && state.human && now - state.lastHud > 200) {
    state.lastHud = now;
    try {
      ui.soloSpawn = !state.net;
      updateSpawnPreview();
      ui.update(state.game, state.human, state.ratio, state.buildMode);
      if (state.hover.tile >= 0 && !TOUCH) ui.updateTooltip(state.game, state.hover.tile, state.hover.x, state.hover.y, camera.zoom);
      if (state.net) {
        ui.setNetNote(state.net.status);
        pintaConexiones(now);
      }
    } catch (err) {
      reportError(err, 'paneles');
    }
    try {
      checkEnd();
      telemetry.watch(state.game, state.human);
    } catch (err) {
      reportError(err, 'final de partida');
    }
  }
}

/**
 * Contador de fps (ajuste «Contador de fps»): fotogramas de cada medio
 * segundo. La media de la partida queda para la página de Ajustes.
 */
const fpsBox = document.getElementById('fps-contador');
const fpsStat = { n: 0, at: 0, sum: 0, samples: 0 };
/** Ritmo de la partida en solitario: por debajo de PACE_SLOW % se avisa junto a los fps. */
const gamePace = new GamePace(TICK_MS);
const PACE_SLOW = 90;
function countFps(now) {
  fpsStat.n++;
  if (!fpsStat.at) fpsStat.at = now;
  const span = now - fpsStat.at;
  if (span < 500) return;
  const fps = (fpsStat.n * 1000) / span;
  fpsStat.n = 0;
  fpsStat.at = now;
  if (state.demo || !state.game || document.hidden) return;
  fpsStat.sum += fps;
  fpsStat.samples++;
  state.lastFps = Math.round(fpsStat.sum / fpsStat.samples);
  if (fpsBox && !fpsBox.hidden) {
    // Los fps pueden ir bien y la partida no: si el equipo no llega a los 10
    // turnos por segundo, el juego va más lento. Se dice al lado
    const g = state.game;
    const measured = !state.net && state.speed > 0 && !state.holdSim && g.phase !== 'ended' && gamePace.game === g;
    const slow = measured && gamePace.percent != null && gamePace.percent < PACE_SLOW;
    fpsBox.textContent = slow ? `${Math.round(fps)} fps\njuego al ${gamePace.percent} %` : `${Math.round(fps)} fps`;
    fpsBox.classList.toggle('justo', fps < 40 || slow);
  }
}

/** Lo que va entre la simulación y el dibujo: resumen, cuenta atrás, demo, cámara y paneles vivos. */
function frameWorld(now, dt, game) {
  // (con el turno a medias se espera a que termine: el resumen ve turnos enteros)
  if (!state.demo && state.rec && state.rec.game === game && !game.midTick) state.rec.update();
  // Últimos 5 s del despliegue: un «tic» por segundo
  if (game && !state.demo && game.phase === 'spawn' && state.human?.alive) {
    const left = Math.ceil(((CONFIG.spawnTicks - game.ticks) * TICK_MS) / 1000);
    if (left !== state.spawnLeft) {
      state.spawnLeft = left;
      if (left >= 1 && left <= 5) sound.play('tick', left === 1 ? 1 : 0.75, 0);
    }
  }
  // Empieza la conquista: la cámara vuela a tu zona y se acerca hasta ver la
  // región (unas 80 casillas originales de ancho), aunque el mapa sea el mundo
  if (game && !state.demo && state.lastPhase === 'spawn' && game.phase === 'playing') {
    const at = myPosition();
    if (at) camera.flyTo(at[0], at[1], Math.max(camera.zoom, camera.viewW / (80 * RES)), 900);
    camera.touched = false; // (C3) desde aquí la cámara te acompaña hasta que la muevas
  }
  followCamera(now);
  state.lastPhase = game ? game.phase : null;

  if (state.buildMode && (state.game.phase !== 'playing' || !state.human?.alive)) state.buildMode = null;
  input.update(dt);
  camera.update(now);
}

// ------------------------------------------------------------ arranque

installFlagSprite(document.documentElement);
applySettings();

// ------------------------------------------------------------ menú en partida

/** ¿Sigue la partida para ti (no ha acabado y sigues en pie)? */
function stillPlaying() {
  return !state.demo && state.game && state.game.phase !== 'ended' && !!state.human?.alive;
}

/** Menú en partida: la partida no se pausa (en multijugador no se puede). */
function openGameMenu() {
  const a = profile.ajustes;
  for (const input of document.querySelectorAll('#menu-partida [data-ajuste]')) input.checked = a[input.dataset.ajuste] !== false;
  // Calidad gráfica: los mismos preajustes que en Ajustes, al momento
  const mpQ = document.getElementById('mp-calidad');
  mpQ.replaceChildren(
    presetPicker(a, (id) => {
      applyPreset(profile.ajustes, id);
      saveProfile(profile);
      applySettings();
      home.syncSettings();
      syncPresetPicker(mpQ.firstElementChild, profile.ajustes);
    }, { compact: true }),
  );
  syncPresetPicker(mpQ.firstElementChild, a);
  // Qué partida es y quién juega: personas y naciones de la IA (C3)
  const nations = state.game ? state.game.players.filter((p) => p && !p.weak) : [];
  const people = Math.max(1, nations.filter((p) => p.isHuman).length);
  const label = matchLabel({
    modo: state.ranked === 'sala' ? 'clasif-linea' : state.ranked ? 'clasif-ia' : state.pubPlaying ? 'publica' : state.online ? 'linea' : 'normal',
    humanos: people,
    ia: Math.max(0, nations.length - people),
    dificultad: state.online ? '' : DIFF_NAMES[state.ranked ? state.rankedDifficulty : state.lastOpts?.difficulty] || '',
  });
  document.getElementById('mp-modo-tit').textContent = label.titulo;
  document.getElementById('mp-modo-det').textContent = label.detalle;
  document.getElementById('mp-salir').textContent = stillPlaying() ? 'Abandonar' : 'Volver al menú';
  // Rendirse: mientras sigues en pie (en el cooperativo no: la nación es de los dos)
  document.getElementById('mp-rendirse').hidden = !stillPlaying() || !!state.coop;
  document.getElementById('mp-nota').textContent = state.online ? 'La partida sigue para todos mientras tanto.' : 'La partida sigue mientras tanto.';
  abrirDialogo(document.getElementById('menu-partida'), { foco: '#mp-continuar' });
}
for (const input of document.querySelectorAll('#menu-partida [data-ajuste]')) {
  input.addEventListener('change', () => {
    profile.ajustes[input.dataset.ajuste] = input.checked;
    saveProfile(profile);
    applySettings();
    home.syncSettings();
    syncPresetPicker(document.getElementById('mp-calidad').firstElementChild, profile.ajustes);
  });
}
document.getElementById('mp-guia').addEventListener('click', () => abrirGuia());
// Por si el navegador descartó los lienzos sin avisar: rehace mapa, territorio y minimapa
document.getElementById('mp-repintar').addEventListener('click', () => state.renderer?.restoreCanvases());
document.getElementById('mp-rendirse').addEventListener('click', () => {
  cerrarDialogo(document.getElementById('menu-partida'));
  ui.handlers.onSurrenderAsk?.();
});
document.getElementById('mp-salir').addEventListener('click', () => {
  cerrarDialogo(document.getElementById('menu-partida'));
  if (stillPlaying()) ui.confirmExit(!!state.ranked, { host: !!(state.online && state.net?.isHost), guests: state.sala ? Math.max(0, state.sala.players().length - 1) : 0, place: state.ranked ? withdrawPlace(state.game, state.human) : null });
  else {
    finishGame();
    backToMenu();
  }
});

// Acceso desde la consola del navegador para depurar: __dominia.game, __dominia.human…
window.__dominia = state;
window.__trinchera = state;
// (diagnóstico: el sonido, para comprobar desde la consola qué música suena)
Object.defineProperty(state, 'sonido', { value: sound, enumerable: false });
state.applySettings = applySettings; // (para las pruebas automáticas)
// Ctrl+Mayús+D: descarga el diagnóstico de la partida (solo con ?diag=1)
if (DIAG) {
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyD' && state.diag) {
      e.preventDefault();
      state.diag.exportar();
    }
  });
}
// Identificador de reglas (para comprobar qué versión sirve el hosting)
state.version = { motor: MECH_VERSION, perfiles: Object.fromEntries(Object.entries(PROFILES).map(([k, P]) => [k, P.id])), huella: RULES_FINGERPRINT, ruleset: (rules) => roomRuleset(rules) };
{
  const v = document.getElementById('version-reglas');
  // Compilación: el sello del paquete (herramientas/empaquetar.js) o «desarrollo» con módulos sueltos
  const build = typeof window.__TRINCHERA_BUILD === 'string' ? window.__TRINCHERA_BUILD : 'desarrollo';
  state.version.build = build;
  if (v) v.textContent = `Compilación ${build} · reglas: motor ${MECH_VERSION} · perfiles ${Object.values(PROFILES).map((P) => P.id).join(' / ')} · huella ${RULES_FINGERPRINT}`;
}
state.camera = camera; // para pruebas automáticas
state.sound = sound;
state.profile = profile;

// Fallos: con qué partida y versión ocurrieron, y un aviso discreto (como
// mucho uno cada 30 s; la partida sigue)
setErrorContext(() => ({
  build: state.version.build,
  tick: state.game ? state.game.ticks : null,
  phase: state.game ? (state.demo ? 'menú' : state.game.phase) : null,
  map: state.mapSize || null,
  device: `${TOUCH ? 'táctil' : 'ratón'} · ${window.innerWidth}×${window.innerHeight} · ${navigator.userAgent.slice(0, 120)}`,
}));
let lastErrorHint = -Infinity;
setErrorNotifier((e) => {
  telemetry.fault(e);
  home.renderLastError?.();
  const now = performance.now();
  if (now - lastErrorHint < 30000 || state.demo) return;
  lastErrorHint = now;
  ui.hint('Algo ha fallado, pero la partida sigue. Si se repite: Ajustes → Más → Último error', 'warn');
});
installGlobalHandlers();

// Arranque: la pantalla de carga (ya en el HTML) cubre todo mientras se
// preparan las fuentes, las banderas, el mapa del mundo, su terreno, la
// cuenta y el menú; después entra el menú. Lo que salía
// al abrir (un reto, una clasificatoria a medias…) espera a que acabe.
state.demo = true;
state.booted = false;
const afterBoot = [];
/** Ejecuta `fn` cuando haya terminado la pantalla de arranque (o ya). */
function whenBooted(fn) {
  if (state.booted) fn();
  else afterBoot.push(fn);
}
async function boot() {
  const reloj = loadClock(0); // desde que se abrió la página
  const loader = bootLoader();
  focoSoloConTeclado(); // sin recuadro de foco al tocar: solo con el teclado
  ondasAlPulsar(); // la onda dorada al pulsar los botones
  // Sonido: la música espera al menú; si el navegador ya deja sonar (o hay un
  // toque durante la carga), suena el tono de carga
  sound.hold(true);
  sound.onUnlock = () => {
    if (!state.booted) sound.play('carga', 0.9, 0);
  };
  sound.prime().then((ok) => {
    if (ok && !state.booted) sound.play('carga', 0.9, 0);
  });
  const paint = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  /** Lo que se tiene que ver ya puesto al abrirse el menú. */
  const porVer = [];
  const atMost = (promise, ms) => Promise.race([Promise.resolve(promise).catch(() => {}), new Promise((resolve) => setTimeout(resolve, ms))]);
  // En la web el mapa del mundo llega aparte: la descarga empieza ya, en
  // paralelo (y la página lo está preparando ya en segundo plano, ver
  // taller.js); el menú no lo espera (ver prewarmWorld)
  portada.tras(pideAtlas); // las ilustraciones de los edificios, con el menú abierto
  setTallerFallo((motivo) => telemetry.fault({ where: 'taller', msg: motivo }));
  if (!encargoEnMarcha('mundo')) loadMapData().then(() => encargaMapa('mundo')).catch(() => {});
  else loadMapData().catch(() => {}); // (la portada también lo usa)
  try {
    loader?.step(frase('carga.cuartel'), 0.45, 600, 'cuartel');
    // Las letras y las banderas, a la vez y con tope: si tardan, el menú sale
    // igual. La partida que se puede seguir se busca mientras (ver `ready`)
    porVer.push(atMost(buscaGuardada(), 1200));
    await Promise.all([atMost(document.fonts?.load?.('700 16px Cinzel'), 1200), atMost(document.fonts?.load?.('16px "Trinchera Iconos"', '💀'), 1200), atMost(loadFlags(), 1500)]);
    loader?.step(frase('carga.abriendo'), 0.85, 400, 'perfil');
    await paint();
    home.renderChip();
    home.renderHero();
    // Clasificatoria que quedó a medias al cerrar la página: cuenta como abandono
    // (salvo la de una partida en línea a la que se ofrece volver: ver offerReentry)
    settlePendingRanked({ keep: esperanVuelta() });
    // Colas separadas (DEV07): se avisa una vez de cómo queda el rango de antes
    if (profile.rangoMigrado && !profile.ajustes.avisoColas) {
      profile.ajustes.avisoColas = Date.now();
      saveProfile(profile);
      const h = profile.rangoHistorico;
      whenBooted(() => setTimeout(() => home.flash?.(`Ahora la clasificatoria contra la IA y la de en línea tienen rangos separados. Tu rango de antes${h && !inPlacement(h) ? ` (${rankOf(h.puntos).label})` : ''} se guarda como histórico en Competitivo; las dos colas empiezan con 5 partidas de colocación a partir de tu nivel.`, true), 1200));
    }
    home.renderAll();
    if (!state.game) backToMenu({ background: true });
    // Lo que el menú enseña desde el principio, ya puesto antes de abrir (no
    // aparece de golpe después): el reto de hoy y qué repeticiones hay guardadas
    refreshDaily();
    replayIds().then((ids) => home.setReplays(ids));
    // La cuenta se sincroniza por detrás: con sesión, el perfil se pone al día al llegar
    syncAtBoot().catch((err) => reportError(err, 'sincronizar la cuenta'));
  } catch (err) {
    reportError(err, 'arranque');
    // Que el menú salga igualmente
    try {
      home.renderAll();
      if (!state.game) backToMenu({ background: true });
    } catch (err2) {
      reportError(err2, 'arranque (menú)');
    }
  } finally {
    // El menú entra (escalonado) justo cuando se abren las puertas, y las
    // puertas no se abren hasta que el menú, ya pintado debajo, está quieto.
    // Sin «pulsa para entrar»: si el navegador aún no deja sonar, la música
    // empieza con el primer toque (sound.unlock, más abajo)
    await loader?.done({
      // Con la carga aún delante se espera a la ilustración de la portada y a
      // que el menú deje de trabajar (con tope). Lo que no se ve —Progreso,
      // Tienda, miniaturas— se adelanta luego, a ratos
      ready: () => Promise.all([...porVer, atMost(escenaLista(), 700), calma({ tope: 350 })]),
      onOpen: () => {
        portada.abre();
        home.playEntrance();
        // Se abren las puertas: fanfarria y empieza la música del menú
        sound.hold(false);
        sound.play('apertura', 1, 0);
      },
    });
    if (!loader) {
      document.body.classList.remove('arrancando');
      sound.hold(false);
      portada.abre();
      home.playEntrance();
    }
    state.booted = true;
    home._warmViews(); // Progreso y Tienda, hechas en ratos libres
    setTimeout(() => portada.tras(() => sound.prepara()), 1200);
    telemetry.returnVisit();
    telemetry.visit({ device: deviceKind(), seconds: reloj() });
    for (const fn of afterBoot.splice(0)) {
      try {
        fn();
      } catch (err) {
        reportError(err, 'tras el arranque');
      }
    }
    prewarmWorld();
    // (fase 6) Web instalable: el trabajador de servicio y «Instalar» en Ajustes › Más; y «?», los atajos
    try {
      initShortcuts();
      initPwa();
    } catch (err) {
      reportError(err, 'web instalable');
    }
  }
}

/** Espera a que la ilustración de la portada se pueda pintar (se pide detrás de todo lo demás). */
function escenaLista() {
  const escena = document.querySelector('.heroe-escena');
  const url = escena && /url\("?([^")]+)"?\)/.exec(getComputedStyle(escena).backgroundImage)?.[1];
  if (!url) return Promise.resolve();
  const img = new Image();
  img.src = url;
  return img.decode();
}

/**
 * El mundo (la partida rápida) se prepara con el menú ya abierto: su mapa y el
 * terreno pintado, que la primera partida reutiliza. Las cuentas las hace el
 * trabajador en segundo plano (taller.js) y aquí solo se lleva el dibujo al
 * lienzo; si el navegador no puede, todo se hace aquí. Va en pasos cortos,
 * cada uno en un rato libre y nunca justo después de tocar algo, para que el
 * menú no se quede congelado mientras tanto. Si se empieza a jugar antes, se
 * deja: la partida recoge lo que haya (y espera a lo que falte).
 */
let lastTouch = 0;
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'pointermove', 'click', 'keydown', 'wheel', 'scroll', 'touchstart', 'touchmove']) window.addEventListener(ev, () => (lastTouch = performance.now()), { capture: true, passive: true });
}
function prewarmWorld() {
  const free = () => !state.game && !state.loading;
  const STOP = Symbol('parar');
  /**
   * Hasta el siguiente rato libre (y con el menú quieto un momento). Se cumple
   * con los milisegundos que se pueden gastar en él: lo que le sobra al
   * fotograma (entre 3 y 10); si el navegador no encuentra hueco, un rato
   * corto cada 300 ms, para que en un equipo justo también se acabe.
   */
  const pausa = () =>
    new Promise((ok, no) => {
      const go = () => {
        if (!free()) return no(STOP);
        const busy = () => document.hidden || performance.now() - lastTouch < 600;
        if (busy()) return setTimeout(go, 250);
        // (se vuelve a mirar al llegar el rato libre: puede haberse tocado algo mientras se esperaba)
        const run = (d) => (!free() ? no(STOP) : busy() ? go() : ok(d && !d.didTimeout ? Math.max(3, Math.min(10, d.timeRemaining() - 1)) : 6));
        if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 300 });
        else setTimeout(run, 50);
      };
      go();
    });
  loadMapData().then(
    async () => {
      try {
        const { mapa, listo } = encargaMapa('mundo');
        let hecho = await mapa;
        await listo;
        await pausa();
        if (!hecho) {
          await prepareRealMap('mundo', pausa);
          await pausa();
          hecho = loadRealMap('mundo'); // ya está hecho: no calcula nada
        }
        await prepareTerrain(hecho.map, pausa);
      } catch (err) {
        if (err !== STOP) reportError(err, 'preparar el mundo');
      }
    },
    () => setTimeout(prewarmWorld, 3000),
  );
}
/** Al arrancar: ¿hay cuentas en este servidor? Y, con sesión, trae el perfil guardado. */
// El mismo enlace pegado en la pestaña del juego ya abierta (sin recargar)
window.addEventListener('hashchange', () => {
  const m = /^#\/recuperar\/([0-9a-f]{64})$/.exec(location.hash || '');
  if (!m) return;
  try {
    history.replaceState(history.state, '', location.pathname + location.search);
  } catch {
    /* marcos aislados */
  }
  if (state.booted && accountUI.available) accountUI.openReset(m[1]);
  else resetToken = m[1];
});

async function syncAtBoot() {
  const openReset = (ok) => {
    if (!resetToken) return;
    const tok = resetToken;
    resetToken = null;
    whenBooted(() => {
      if (!ok || !accountUI.openReset(tok)) home.flash?.('Este enlace para cambiar la contraseña solo funciona en la web del juego, con conexión.', true);
    });
  };
  if (!account) return openReset(false);
  const ok = await account.probe();
  accountUI.setAvailable(ok);
  openReset(ok);
  socialUI.setAvailable(ok);
  if (ok && account.signedIn) {
    await account.sync(profile).catch(() => {});
    onAccountChange(account.state);
  }
}
boot();
requestAnimationFrame(frame);

// Multijugador: room de Claude o, fuera de Claude, pestañas de este navegador
// En la web: servidor MQTT público (?b=N el del anfitrión, ?broker=ws… uno propio, ?red=local solo pestañas)
const startParams = new URLSearchParams(location.search);
{
  // ?reto=…: «Supera mi partida» (se quita de la dirección para no volver a preguntarlo al recargar)
  const reto = parseChallenge(startParams.get('reto'));
  if (startParams.has('reto')) {
    try {
      const u = new URL(location.href);
      u.searchParams.delete('reto');
      history.replaceState(null, '', u.toString());
    } catch {
      /* sin history: no pasa nada */
    }
  }
  if (reto) whenBooted(() => setTimeout(() => offerChallenge(reto), 400));
}
const transportOpts = (() => {
  const b = Number(startParams.get('b'));
  // ?brokers=ws://…,ws://…: otra lista de servidores (pruebas con varios a la vez)
  const brokers = (startParams.get('brokers') || '').split(',').filter((u) => /^wss?:\/\//.test(u));
  return { prefer: startParams.get('red') === 'local' ? 'local' : Number.isInteger(b) && startParams.has('b') ? b : null, brokerUrl: startParams.get('broker'), brokers: brokers.length ? brokers : null };
})();

/** Ficha de una invitación sin sala todavía (buscando, sin conexión o error). */
function entryStub(code) {
  return { code, roomInfo: () => cleanRoomInfo(null, 'Sala') };
}

/**
 * Enlace de invitación (?sala=CÓDIGO): la ficha aparece al momento con
 * «Buscando sala…» y termina en «Unirme» o en el motivo, con «Reintentar».
 */
function openEntry() {
  const code = state.pendingEntry;
  if (!code) return;
  if (!transport) {
    home.renderEntry(entryStub(code), { estado: 'sinred' });
    return;
  }
  openSala(code, false, { auto: state.autoEntry === code }).catch((err) => {
    if (state.pendingEntry === code) home.renderEntry(entryStub(code), { estado: 'error', detalle: err && err.message });
  });
}

/** Diagnóstico: a qué servidores llega este jugador (y quién solo por el repetidor), cada 2 s. */
let serversTimer = 0;
function watchServers(t) {
  const tick = () => {
    if (transport !== t || t.closed) return;
    // Los públicos por su orden y el de Trinchera al final
    const ids = t.brokers().sort((a, b) => (a === RELAY_INDEX) - (b === RELAY_INDEX) || a - b);
    const names = ids.map((i) => (i === RELAY_INDEX ? 'Trinchera' : BROKER_NAMES[i] || 'Propio'));
    const buses = [...t.buses];
    const relayOnly = new Set(buses.flatMap((b) => b.relayOnlyPeers()));
    home.setNetServers(names, relayOnly.size);
    state.netDiag = { servidores: names, soloRepetidor: relayOnly.size };
  };
  tick();
  // (un temporizador por conexión: al reintentar se quedaban todos los anteriores)
  clearInterval(serversTimer);
  serversTimer = setInterval(() => {
    if (transport !== t || t.closed) clearInterval(serversTimer);
    else tick();
  }, 2000);
}

/**
 * Partida en línea guardada en esta pestaña (se recargó la página a media
 * partida): si es de esta versión y reciente, se ofrecerá volver. Con una
 * invitación en la dirección no: se va a esa sala.
 */
{
  const saved = loadSession(RULES_FINGERPRINT);
  const invited = normalizeCode(startParams.get('sala'));
  // (si la dirección aún lleva la invitación de esa misma sala, vale; si es de otra, se va a la otra)
  state.reentry = saved && (!invited || invited === normalizeCode(saved.code)) ? saved : null;
  if (saved && !state.reentry) {
    clearSession();
    olvidaEnLinea(idEnLinea(saved));
  }
}

/** Para volver a la partida hay que ser el mismo jugador: la red se abre con la identidad guardada. */
async function restoreIdentity() {
  const saved = state.reentry;
  if (!saved || transportOpts.identity) return;
  const ident = await createIdentity(saved.key).catch(() => null);
  if (ident && ident.id === saved.peer) transportOpts.identity = ident;
  else dropReentry();
}

/** No se vuelve a la partida guardada: se olvida y, si era clasificatoria, cuenta como dejarla. */
function dropReentry() {
  if (!state.reentry) return;
  olvidaEnLinea(idEnLinea(state.reentry));
  state.reentry = null;
  clearSession();
  settlePendingRanked({ keep: esperanVuelta() });
}

/** «Estabas en una partida en línea»: volver a ella o dejarla. */
function offerReentry(t) {
  const saved = state.reentry;
  if (!saved) return;
  // Sin red, con otra identidad o ya en otra cosa: no hay vuelta
  if (!t || !t.identity || t.identity.id !== saved.peer || state.sala || (state.game && !state.demo)) return dropReentry();
  const el = document.getElementById('dialogo-volver');
  const names = saved.payload.players.filter((p) => p.peer !== saved.peer).map((p) => p.name).filter(Boolean);
  let nicks = names.slice(0, 3).join(', ');
  if (names.length > 3) nicks = frase('volver.nicks', { nicks, n: names.length - 3 });
  document.getElementById('dvo-texto').textContent = nicks ? frase('volver.texto-con', { nicks }) : frase('volver.texto');
  let accepted = false;
  document.getElementById('dvo-volver').onclick = () => {
    accepted = true;
    cerrarDialogo(el);
    reenterOnline(saved).catch((err) => {
      startFailed(err, { volver: true });
      settlePendingRanked({ keep: esperanVuelta() }); // (dejarla cuenta: ya estaba empezada)
    });
  };
  abrirDialogo(el, { foco: '#dvo-volver', sinFondo: true, alCerrar: () => !accepted && dropReentry() });
}

/** Vuelve a la partida guardada: misma sala, mismo inicio, y a jugar los turnos que faltan desde la foto (o desde el primero, si no hay). */
async function reenterOnline(saved) {
  state.reentry = null;
  if (!transport) throw new Error('sin red');
  state.match = null;
  if (state.mm) stopMatchmaking();
  // (salir de lo que hubiera olvida la partida guardada: se vuelve a guardar al momento)
  leaveOnline();
  saveSession({ version: RULES_FINGERPRINT, code: saved.code, peer: saved.peer, key: saved.key, payload: saved.payload, hostPeer: saved.hostPeer, pub: saved.pub });
  const sala = new Sala(transport, { code: saved.code, isHost: false, me: { ...myIdentity(), name: roomName(profile.nombre, RECRUIT_TAG) }, settings: saved.payload.settings, info: null });
  state.sala = sala;
  sala.resume(saved.payload);
  sala.onStart = (payload, hostPeer) => beginOnlineGame(sala, payload, hostPeer).catch((err) => state.sala === sala && startFailed(err));
  const [foto] = await Promise.all([leeEnLinea(idEnLinea(saved), { reglas: REGLAS_FOTO }), sala.open()]);
  if (state.sala !== sala) return;
  const pub = saved.pub ? lobbyFromId(saved.pub, RULES_FINGERPRINT) : null;
  const entra = (con) => beginOnlineGame(sala, saved.payload, saved.hostPeer, { reentry: { pub, foto: con } });
  if (!foto) return entra(null);
  try {
    await entra(foto);
  } catch (err) {
    if (err instanceof CargaCancelada || state.sala !== sala) throw err;
    reportError(err, 'volver desde la foto');
    await entra(null);
  }
}

/**
 * La conexión del multijugador, solo mientras se usa (red-uso.js): al entrar
 * en Multijugador o en la cola en línea, en una partida pública, con una
 * invitación o para volver a una partida. Al minuto de no usarla, se suelta.
 */
const conexion = redAlUsarla({
  conectar: () => restoreIdentity().then(() => connectTransport(transportOpts)),
  alCambiar(t, estado) {
    transport = t;
    state.transport = t;
    home.setNetStatus(estado);
    if (estado === 'connecting') return;
    if (estado === 'reposo') {
      home.setRooms([], null);
      return;
    }
    state.redDesde = Date.now();
    if (state.reentry) whenBooted(() => offerReentry(t));
    // Salas públicas del vestíbulo (y cuántos hay en línea, para las partidas públicas de la portada)
    if (t) t.lobby.onPeers(() => transport === t && home.setRooms(openRooms(t), t.lobby.peers().filter((p) => !p.stale).length));
    if (t && t.kind === 'mqtt') watchServers(t);
    if (state.pendingEntry) openEntry();
  },
  enUso: () => !!(state.sala || state.net || state.oldNet || state.mm || state.recruiter || state.pubWant || state.pendingEntry || state.reentry || home.usaRed()),
});

/** La conexión para lo que la necesita: conecta si hace falta y avisa si no se puede. */
async function conRed() {
  const t = transport || (await conexion.pide());
  if (!t) home.flash?.(frase('red.sin-salas'));
  return t;
}

/** Cuántos esperan en la partida pública de la portada, sin conectarse a nada (esperan.js). */
const esperan = preguntaEsperan({
  url: relayUrl(),
  version: RULES_FINGERPRINT,
  toca: () => !transport && state.booted && !document.hidden && home.view === 'jugar' && home.menuVisible(),
  alSaber: (salas) => !transport && home.setPublicCounts(salas),
});
whenBooted(() => {
  if (home.usaRed()) conexion.pide(); // (se abrió la página ya en Multijugador)
  esperan.mira();
  setInterval(() => {
    conexion.mira();
    esperan.mira();
  }, 3000);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (state.booted && home.usaRed()) conexion.pide();
  esperan.mira();
});

{
  const code = normalizeCode(startParams.get('sala'));
  // (si se va a ofrecer volver a la partida de esa sala, no se abre su ficha de invitación)
  if (code.length === 5 && !state.reentry) {
    state.pendingEntry = code;
    home.showLobby();
    home.renderEntry(entryStub(code), { estado: 'buscando' });
  }
  // Con una invitación o una partida a la que volver, ya; si no, al usarla
  if (state.pendingEntry || state.reentry) conexion.pide();
}

// Nube: perfil entre dispositivos y clasificación global
getCloud().then(async (c) => {
  cloud = c;
  // Tabla de rangos: en Claude, su base de datos; en la web, la API PHP; si no, local
  ladder.start(c, profile.rango.temporada);
  // La de en línea: informes que quedaron sin enviar, partidas aún sin confirmar y la tabla oficial
  if (!c && Ladder.webAvailable()) registry.flush().then(refreshValidations);
  else home.setLadderOnline({ available: false, rows: [], myId: null, error: '' });
  if (!c) {
    // En la web, el bloque «Cuenta» dice si además está en tu cuenta
    home.setCloudNote(account ? '' : 'Tu perfil se guarda en este navegador.');
    home.setGlobal({ available: false });
    return;
  }
  home.setCloudNote('Tu perfil se guarda en tu cuenta y lo verás en cualquier dispositivo.');
  const remote = await pullProfile(c);
  if (remote) {
    Object.assign(profile, mergeProfiles(profile, remote));
    saveProfile(profile);
    if (!state.game || state.demo) home.renderAll();
  }
  home.setGlobal({ available: true, myId: c.id });
  watchLeaderboard(
    c,
    (rows, { stale }) => home.setGlobal({ rows, stale, error: '' }),
    (error) => home.setGlobal({ error }),
  );
});
