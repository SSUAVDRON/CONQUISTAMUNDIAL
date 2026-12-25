// Simulación de la partida. No toca el DOM: se puede ejecutar en Node (tests) o
// en el navegador. Es determinista: misma semilla + mismas acciones = misma partida.
import { AREA, BUILDINGS, CONFIG, GRID, GRID2, RES, STRUCTURE_KINDS, TERRAIN, TICK_MS, cleanRules, unlockLevel } from './config.js';
import { EMOJI_CHARS } from './emojis.js';
import { fmtTroops, formatNumber } from './format.js';
import { BATCH_MAX, batchCount, batchable, planBatch } from './lote.js';
import { Rng, hashString } from './rng.js';
import { MinHeap } from './heap.js';
import { Player } from './player.js';
import { Attack } from './attack.js';
import { BotBrain, ColonyBrain } from './bot.js';
import { generateColonyNames, generateNames } from './names.js';
import { assignNationColors, botColor } from './colors.js';
import { DISPUTA, DISPUTE_DIRS, POI, POI_TYPES, disputeCount, disputeGold, placePoints } from './estrategia.js';
import { LUGARES, LUGAR_CFG, pickLugar } from './lugares.js';
import { soilKinds } from './suelo.js';
import { valueNoise } from './noise.js';
import { SPECS, TECHS, addMods, emptyMods, techAvailable } from './tecnologias.js';
import { bankShare, bigEmpireBonus, capitalPerks, capitalPrice, MECH, neutralTimeCost, priceFor, profileOf, pvpTile, regenPerTick, startOffsets, tradeGold, tradeSpawnChance } from './mecanicas.js';

/** Desplazamientos de la zona inicial: el disco de radio 4 del documento (02.2: 52 casillas calibradas), × GRID con más resolución. */
// La zona inicial: el disco del documento, con la misma superficie a cualquier resolución
const START_OFFSETS = startOffsets(MECH.startingRadius * GRID);
// Las mismas, del borde al centro: si una zona no cabe, casi siempre falla por el borde
const START_RIM = [...START_OFFSETS].sort((a, b) => b[0] * b[0] + b[1] * b[1] - a[0] * a[0] - a[1] * a[1]);
const START_REACH = Math.max(...START_OFFSETS.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));

// Buffers de vecinos, uno por función para evitar reentradas
const NB_SET = new Int32Array(4);
const NB_BORDER = new Int32Array(4);
const NB_COUNT = new Int32Array(4);
const NB_SCAN = new Int32Array(4);
/** Casillas que puede explorar como mucho cada búsqueda por el mar. */
const SEARCH = {
  trade: 15000 * AREA, // el comercio es regional
  fish: 5000 * AREA, // los buques persiguen pesqueros cerca
  fishing: 1500 * AREA, // ruta de un pesquero a su caladero (está a menos de 20 casillas del documento)
  warship: 40000 * AREA,
  landing: 75000 * AREA, // alcance de un desembarco, como antes de subir la resolución
};

const NB_BFS = new Int32Array(4);
const NB_MISC = new Int32Array(4);

/**
 * Las cifras del documento en casillas se pensaron para el mundo de 2000×1000
 * (RES 2). Con más resolución, una misma superficie tiene más casillas:
 * DOC_AREA casillas actuales por cada casilla del documento, y DOC_LEN en
 * distancias.
 */
const DOC_LEN = RES / 2;
const DOC_AREA = DOC_LEN * DOC_LEN;
const ANNEX_MAX_TILES = Math.round(MECH.annexMaxTiles * DOC_AREA);
// Las colonias cercan bolsas más pequeñas (doc-1.9): no saltan cientos de casillas de golpe
const ANNEX_MAX_COLONY = Math.round(ANNEX_MAX_TILES * MECH.colonyAnnexShare);
/** Marca de _annexFail: bolsa demasiado grande para la colonia que la comprueba. */
const ANNEX_BIG = 255;
const ANNEX_VISITS_PER_TICK = Math.round(MECH.annexVisitsPerTick * DOC_AREA);
// Casillas recorridas antes de probar la sonda del cerco (ver _annexProbe)
const ANNEX_PROBE_AT = MECH.annexProbeAt;
// Tope de casillas pendientes de repintar (solo dibujo, ver setOwner)
const DIRTY_MAX = 2_000_000;

// (un valor que no es un número, NaN o undefined, se queda en el mínimo: nunca pasa al motor)
const clamp = (v, a, b) => (v > a ? (v < b ? v : b) : a);

/** Tonos de las colonias: apagados (tierra, piedra, pizarra) y variados. */
const COLONY_TONES = [
  [150, 128, 104], [128, 132, 140], [146, 134, 116], [120, 128, 112], [150, 120, 120], [118, 116, 138],
  [104, 130, 128], [140, 142, 108], [164, 142, 118], [112, 104, 96], [134, 112, 134], [100, 116, 140],
];

/** Edificios a los que llegan las vías de las fábricas (estaciones). */
const RAIL_STATIONS = new Set(['city', 'port', 'factory', 'capital']);

export class Game {
  constructor({ map, seed = 1, rules = null }) {
    this.map = map;
    this.rules = cleanRules(rules);
    /** Perfil de reglas (ritmo, puntos estratégicos, tecnologías): src/mecanicas.js, PROFILES. */
    this.profile = profileOf(this.rules);
    this.seed = seed >>> 0;
    this.rng = new Rng((seed ^ 0x5bd1e995) >>> 0);
    this.owner = new Uint16Array(map.size); // 0 = nadie
    /** Suelo de cada casilla (1 hierba, 2 tierra, 3 roca, 4 nieve): lo que cuesta conquistarla (doc-2.5). */
    this.soil = soilKinds(map);
    /**
     * Tierra arrasada por una bomba (doc-2.5): queda sin dueño y rojiza hasta
     * que alguien la vuelve a conquistar. Solo la usa el dibujo (no entra en
     * el hash), pero sale de la simulación para que todos la vean igual.
     */
    this.scorched = new Uint8Array(map.size);
    this.players = [null]; // el índice coincide con el id; 0 está reservado
    this.bots = [];
    this.attacks = [];
    this.boats = [];
    this.warships = []; // { id, owner, tile, hp, path, pos, progress, fireTick, fireAt }
    this._nextWarshipId = 1;
    this.missiles = []; // { id, owner, from, to, dist, progress, targetId }
    this._nextMissileId = 1;
    /** Proyectiles antimisiles en vuelo: persiguen a su misil y lo destruyen en el aire al alcanzarlo. */
    this.interceptors = []; // { id, owner, from, x, y, px, py, m, hit, shield, dist0 }
    this._nextInterceptorId = 1;
    /** Mercantes de los puertos: { id, owner, kind: 'trade', port, dest, tile, path, pos, progress, value (casillas de agua del viaje) } */
    this.merchants = [];
    this._nextMerchantId = 1;
    /** Efectos visuales recientes: explosiones e intercepciones (no afectan a la simulación). */
    this.effects = [];
    /** Edificios en obras (nuevos o mejorándose). */
    this.sites = [];
    /** Raíles fábrica→estación (ciudad o puerto) y los trenes que circulan por ellos. */
    this.rails = []; // { key, factory, station, len, nextTrain }
    this._railMap = new Map();
    this.trains = []; // { id, rail, pos, dir }
    this._nextTrainId = 1;
    this.buildings = []; // { id, kind, tile, owner }
    /** Capitales en pie (también están en `buildings`) y las que hay que trasladar al final del turno. */
    this.capitals = [];
    this._capitalMoves = [];
    this._ceasefire = false; // (doc-2.17) ¿el turno en curso (o el siguiente, entre turnos) es de alto el fuego?
    /** Lugares de interés (doc-1.6): { id, kind, tile, x, y } y los que tienen que reaparecer (turnos). */
    this.lugares = [];
    this.lugarAt = new Map();
    this._lugarRespawns = [];
    this._nextLugarId = 1;
    /** Jugadores con algún bono temporal en marcha (para quitárselo a tiempo). */
    this._buffed = new Set();
    this.buildingAt = new Map(); // casilla → edificio
    this._nextBuildingId = 1;
    this.brains = new Map(); // id de jugador → BotBrain
    this.requests = []; // propuestas de alianza: { from, to, expires, decideAt }
    /** Ofertas de pacto de no agresión o de paz: { kind: 'pact'|'peace', from, to, tribute, expires, decideAt } */
    this.offers = [];
    /** Pactos en vigor (no agresión o paz): { a, b, until, kind } */
    this.pacts = [];
    /** Quién está cumpliendo el objetivo de victoria alternativo y desde cuándo. */
    this.goalHolder = null;
    this.emojis = []; // { from, to, emoji, tick }
    this.diploVersion = 0; // sube cada vez que cambia una alianza (el render repinta)
    this.winningAlliance = null;
    this.ticks = 0;
    this.phase = 'spawn'; // 'spawn' | 'playing' | 'ended'
    this.nationAvgTiles = 0; // casillas medias de las naciones (cada segundo; frena a las colonias)
    this.winner = null;
    // Por qué acabó: 'dominio', 'ultimo', 'alianza', 'capitales', 'economia', 'supervivencia' o 'tiempo'
    this.winReason = null;
    // Victorias de capitales y economía: quién cumple el objetivo y desde qué turno
    this.goalHolders = new Map();
    this._goalAnnounced = new Map();
    /** Victoria por dominio (doc-2.8): quién tiene winShare y desde qué turno ({ id, since } o null). */
    this.dominion = null;
    this._dominionWarned = new Set(); // «id:umbral» ya avisados (35 %, 45 %)
    /** Puntos en disputa (doc-2.16, regla `disputes`): la ronda en marcha ({ since, until, gold, ids }) o null. */
    this.dispute = null;
    this._disputeAt = 0; // turno en que toca abrir o resolver una ronda (0: regla apagada)
    this._disputeLast = []; // los puntos de la ronda anterior (no repiten)
    this._disputeNations = 0; // naciones que empezaron (con pocas en pie ya no se abren rondas)
    this.intents = [];

    // El renderizador activa esto para saber qué píxeles repintar
    this.trackDirty = false;
    this.dirty = [];
    /** Se pasó el tope de `dirty`: el dibujo debe repintarlo todo. */
    this.dirtyOverflow = false;
    /** Sube con cada casilla que cambia de dueño (invalida resúmenes guardados). */
    this.ownerVersion = 0;

    this.onEvent = null;
    this.eventLog = [];
    /** Diagnóstico (?diag=1, src/diagnostico.js): registro por turno y por evento; null = apagado. */
    this.trace = null;
    this._traceSeq = 0;

    /** Puntos estratégicos (capitales, industria, puertos clave, pasos): casilla → punto. */
    // (en el perfil Clásico no hay: ni bonos, ni capitales, ni botín de captura)
    this.points = this.profile.points ? placePoints(map, this.seed) : [];
    this.pointAt = new Map(this.points.map((pt) => [pt.tile, pt]));
    // Guarniciones (doc-2.3): casillas donde conquistar cuesta ×garrisonMult
    // (alrededor de cada punto y de cada lugar de interés; cuenta cuántos tocan)
    this.garrison = new Uint8Array(map.size);
    for (const pt of this.points) {
      pt.active = 0; // quién lo ha activado pagando (0: nadie)
      this._garrisonStamp(pt.tile, 1);
    }

    // Memoria reutilizable para búsquedas en anchura
    // (2 bytes por casilla: al agotarse los sellos se vacía y se empieza otra
    // vez, ver _nextStamp. En el mundo, cada byte por casilla son 8 MB)
    this._stampArr = new Uint16Array(map.size);
    this._stamp = 0;
    // De qué vecina se llegó a cada casilla (1 izquierda, 2 derecha, 3 arriba,
    // 4 abajo; 0: es el origen): 1 byte por casilla en vez de guardar la
    // casilla entera (4 bytes; en el mundo, 24 MB menos). Ver _from y _back
    this._parent = new Uint8Array(map.size);
    // La cola de las búsquedas en anchura. A* por el mar no usa cola: guarda
    // aquí lo andado hasta cada casilla (las cerradas van en _stampArr con un
    // segundo sello), en vez de tener otras dos tablas de 32 bits
    this._queue = new Int32Array(map.size);
    this._pathHeap = new MinHeap(4096);
    /** Rutas marítimas ya calculadas (el terreno no cambia): from·size+to → camino. */
    this._pathCache = new Map();
    this._nextBoatId = 1;
    // Cerco: casillas ya vistas en este turno que no forman bolsa. 1 byte por
    // casilla: el código del turno (_annexCode, de 1 a 254; 0, sin marcar) o
    // ANNEX_BIG, que solo vale durante una comprobación (ver _flushAnnex)
    this._annexFail = new Uint8Array(map.size);
    this._annexCode = 0;
    this._annexTick = -1; // turno al que corresponde _annexCode
    this._annexBigs = []; // casillas marcadas con ANNEX_BIG
    this._annexBudget = 0;
  }

  // ---------------------------------------------------------------- jugadores

  addPlayer(name, color, isHuman = false) {
    const id = this.players.length;
    if (id > 65000) throw new Error('Demasiados jugadores');
    const p = new Player(id, name, color, isHuman);
    p.troopMult = this.rules.troopMult;
    p.goldMult = this.rules.goldMult;
    p.taxes = this.rules.taxes; // doc-1.6: el territorio produce oro
    p.economy = this.rules.economy;
    p.paceRegen = this.profile.paceRegen;
    this.players.push(p);
    // El primer humano es el jugador local por defecto; en multijugador se fija aparte
    if (isHuman && !this.human) this.human = p;
    return p;
  }

  /**
   * `difficulty`: 'facil' | 'normal' | 'dificil'.
   * `countries` (mapas reales): [{ name, tile }] — los bots son esos países y
   * aparecen en su ubicación.
   */
  addBots(count, difficulty = 'normal', countries = null) {
    const existing = this.players.filter(Boolean).map((p) => p.name);
    // En los mapas reales, primero los países (con su bandera y su sitio);
    // si se piden más, el resto son naciones inventadas repartidas por el mapa
    const real = countries ? countries.slice(0, count) : [];
    const extra = generateNames(this.rng, Math.max(0, count - real.length), [...existing, ...real.map((c) => c.name)]);
    for (let i = 0; i < count; i++) {
      const c = real[i];
      const p = this.addPlayer(c ? c.name : extra[i - real.length], botColor(this.players.length, this.rng), false);
      if (c) {
        p.homeTile = c.tile;
        p.flag = c.iso || '';
      }
      // Naciones de la IA (documento, 03.1-03.2): techo y regeneración según la dificultad
      p.capMult = MECH.nationCapByDifficulty[difficulty] ?? MECH.nationCapByDifficulty.normal;
      p.regenMult = MECH.nationRegenByDifficulty[difficulty] ?? MECH.nationRegenByDifficulty.normal;
      const brain = new BotBrain(this, p, difficulty);
      this.bots.push(brain);
      this.brains.set(p.id, brain);
    }
  }

  /** Colonias: bots débiles con nombres como «Colonia de Valdeoro». */
  addColonies(count) {
    const existing = this.players.filter(Boolean).map((p) => p.name);
    const names = generateColonyNames(this.rng, count, existing);
    for (const name of names) {
      // Tonos apagados (tierra, piedra): se distinguen de las naciones. Doce,
      // para que dos colonias vecinas no salgan casi siempre iguales (la misma
      // tirada de `rng` que con seis: no cambia la partida)
      const base = this.rng.pick(COLONY_TONES);
      const v = this.rng.int(-14, 14);
      const p = this.addPlayer(name, base.map((c) => Math.max(0, Math.min(255, c + v))), false);
      p.weak = true;
      // Los «bots» del documento: un tercio del techo y la mitad de regeneración
      p.capMult = MECH.botCapShare;
      p.regenMult = MECH.botRegenMult;
      const brain = new ColonyBrain(this, p);
      this.bots.push(brain);
      this.brains.set(p.id, brain);
    }
  }

  alivePlayers() {
    return this.players.filter((p) => p && p.alive);
  }

  /**
   * Acaba ya el despliegue (solo partidas contra la IA: «Empezar partida»).
   * El turno siguiente empieza la partida, como al terminar la cuenta atrás.
   */
  skipSpawn() {
    if (this.phase === 'spawn') this.ticks = Math.max(this.ticks, CONFIG.spawnTicks - 1);
  }

  /** Aplica las órdenes pendientes sin avanzar el turno (el despliegue del tutorial, en pausa). */
  applyIntentsNow() {
    if (this.phase === 'spawn') this._applyIntents();
  }

  /** Arranca la fase de despliegue: los bots eligen ya su posición. */
  start() {
    this.ticks = 0;
    this.phase = 'spawn';
    for (const p of this.players) if (p) p.gold = this.rules.startGold;
    for (const bot of this.bots) {
      const p = bot.player;
      const home = p.homeTile;
      // Los países reales, cerca de donde están de verdad pero en un buen
      // sitio (tierra adentro, llano, con su zona inicial entera y algo de
      // espacio); si no hay ninguno así, el sitio libre más cercano
      if (home >= 0) {
        const good = this._goodSpawnNear(home, 10 * RES, 30 * AREA);
        const near = good >= 0 ? good : this._freeTileNear(home, 10 * RES, 30 * AREA);
        if (near >= 0 && this.spawnPlayer(p, near, 30 * AREA)) continue;
      }
      const t = this.findSpawnTile({ colony: !!p.weak });
      if (t >= 0) this.spawnPlayer(p, t);
    }
    this._colorNations();
    this._emit('Elige dónde empezar haciendo clic en el mapa', 'info');
  }

  /**
   * Ya en su sitio, cada nación de la IA toma el color que más se distingue
   * de sus vecinas y de los jugadores (antes iban por orden de llegada y dos
   * vecinas podían salir casi iguales). Solo es dibujo: no gasta `rng` ni
   * cambia la simulación, y sale igual en todos los navegadores.
   */
  _colorNations() {
    const map = this.map;
    const nations = [];
    for (const b of this.bots) {
      const p = b.player;
      if (p.weak || p.spawnTile < 0) continue;
      nations.push({ id: p.id, x: map.x(p.spawnTile), y: map.y(p.spawnTile) });
    }
    if (!nations.length) return;
    const fixed = this.players.filter((p) => p && p.isHuman).map((p) => p.color);
    // Vecinas: a menos de unas 2,5 veces la separación media entre naciones
    const radius = 2.5 * Math.sqrt(map.landCount / nations.length);
    const colors = assignNationColors(nations, fixed, radius);
    for (const [id, c] of colors) this.players[id].color = c;
  }

  /**
   * ¿Cabe entera la zona inicial en `t`? Todas sus casillas son tierra libre
   * de la misma masa (es un disco: si están todas, están unidas). Al empezar
   * se pregunta cientos de miles de veces: sale en cuanto una no vale.
   */
  startFits(t) {
    const map = this.map;
    const W = map.width;
    const x = t % W;
    const y = (t / W) | 0;
    if (x < START_REACH || y < START_REACH || x + START_REACH >= W || y + START_REACH >= map.height) {
      for (const [dx, dy] of START_OFFSETS) if (!map.inBounds(x + dx, y + dy)) return false;
    }
    const rim = (this._zoneRim ??= Int32Array.from(START_RIM, ([dx, dy]) => dy * W + dx));
    const { owner } = this;
    const { masas, terrain } = map;
    const body = masas[t];
    for (let k = 0; k < rim.length; k++) {
      const i = t + rim[k];
      if (terrain[i] === TERRAIN.WATER || owner[i] !== 0 || masas[i] !== body) return false;
    }
    return true;
  }

  /**
   * Casillas de la zona inicial en `t`: tierra libre de la misma masa y unida
   * a `t` por tierra dentro de la zona (un río la corta: no se empieza en las
   * dos orillas).
   */
  _startZone(t, self = 0) {
    const map = this.map;
    const cx = map.x(t);
    const cy = map.y(t);
    const body = map.masaTierra(t);
    // (marcada con `libre`: entra en la zona si se llega a ella; con `dentro`, ya está)
    const libre = this._nextStamp();
    const dentro = this._nextStamp();
    const seen = this._stampArr;
    for (const [dx, dy] of START_OFFSETS) {
      const x = cx + dx;
      const y = cy + dy;
      if (!map.inBounds(x, y)) continue;
      const i = map.index(x, y);
      const o = this.owner[i];
      if (map.isLand(i) && (o === 0 || (self && o === self)) && map.masaTierra(i) === body) seen[i] = libre;
    }
    if (seen[t] !== libre) return [];
    const out = [t];
    seen[t] = dentro;
    const nb = (this._zoneNb ??= new Int32Array(4));
    for (let q = 0; q < out.length; q++) {
      const c = map.neighbors(out[q], nb);
      for (let k = 0; k < c; k++) {
        if (seen[nb[k]] !== libre) continue;
        seen[nb[k]] = dentro;
        out.push(nb[k]);
      }
    }
    return out;
  }

  /**
   * El mejor sitio para empezar a menos de `radius` casillas de `anchor` (el
   * punto real de un país): con la zona inicial entera, tierra adentro, en
   * terreno llano y separado de las naciones ya colocadas; alejarse del punto
   * real penaliza un poco. -1 si no hay ninguno con la zona entera.
   */
  _goodSpawnNear(anchor, radius, minBody) {
    const map = this.map;
    const ax = map.x(anchor);
    const ay = map.y(anchor);
    const full = START_OFFSETS.length;
    const others = [];
    for (const p of this.players) if (p && p.spawned && !p.weak) others.push(p.spawnTile);
    const room = 12 * RES; // separación cómoda con otra nación
    const look = 2 * RES; // a esta distancia se mira si hay agua cerca
    const plain = MECH.terrain[1].tileCost;
    let best = -1;
    let bestScore = Infinity;
    for (let dy = -radius; dy <= radius; dy += 2) {
      for (let dx = -radius; dx <= radius; dx += 2) {
        const d2 = dx * dx + dy * dy;
        if (d2 > radius * radius) continue;
        const x = ax + dx;
        const y = ay + dy;
        if (!map.inBounds(x, y)) continue;
        const t = map.index(x, y);
        if (!map.isLand(t) || this.owner[t] !== 0 || map.landBodySizes[map.masaTierra(t)] < minBody) continue;
        if (!this.startFits(t)) continue;
        // Terreno medio de la zona (llanura 0; montaña ~1)
        let cost = 0;
        for (const [ox, oy] of START_OFFSETS) cost += MECH.terrain[this.soil[map.index(x + ox, y + oy)] || 1].tileCost;
        let score = Math.sqrt(d2) / radius + (cost / full / plain - 1) * 2;
        // Agua cerca (costa): ocho direcciones a `look` casillas
        let wet = 0;
        for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const xx = x + ux * look;
          const yy = y + uy * look;
          if (!map.inBounds(xx, yy) || !map.isLand(map.index(xx, yy))) wet++;
        }
        score += wet * 0.12;
        // Demasiado cerca de otra nación
        for (const s of others) {
          const ex = map.x(s) - x;
          const ey = map.y(s) - y;
          const e = Math.sqrt(ex * ex + ey * ey);
          if (e < room) score += (1 - e / room) * 1.5;
        }
        if (score < bestScore) {
          bestScore = score;
          best = t;
        }
      }
    }
    return best;
  }

  /**
   * Busca una casilla libre lejos del resto. `colony`: para una colonia, que
   * puede quedar más cerca de las naciones (con 90 países reales, sus zonas
   * tapaban casi toda África). En los mapas reales se reparte por superficie
   * de verdad (`map.rowWeight`: el mapa estira el norte) y se prefiere un sitio
   * con la zona inicial entera.
   */
  findSpawnTile({ colony = false } = {}) {
    const map = this.map;
    const spawns = [];
    for (const p of this.players) if (p && p.spawned) spawns.push(p.spawnTile, p.weak ? 1 : 0);
    let minDist = Math.sqrt(map.landCount / Math.max(1, this.players.length - 1)) * 0.9;
    const rows = map.rowWeight || null;
    for (let attempt = 0; attempt < 3000; attempt++) {
      if (attempt % 250 === 249) minDist *= 0.8;
      const t = map.landTiles[this.rng.int(0, map.landTiles.length - 1)];
      if (this.owner[t] !== 0) continue;
      if (map.landBodySizes[map.masaTierra(t)] < CONFIG.minSpawnBodySize) continue;
      const tx = map.x(t);
      const ty = map.y(t);
      if (rows && this.rng.float() > rows[ty]) continue;
      if (attempt < 1500 && !this.startFits(t)) continue;
      const nationDist = colony ? Math.min(minDist, 8 * RES) : minDist;
      let ok = true;
      for (let k = 0; k < spawns.length; k += 2) {
        const s = spawns[k];
        const lim = spawns[k + 1] ? minDist : nationDist;
        const dx = map.x(s) - tx;
        const dy = map.y(s) - ty;
        if (dx * dx + dy * dy < lim * lim) {
          ok = false;
          break;
        }
      }
      if (ok) return t;
    }
    return -1;
  }

  /** Casilla de tierra libre más cercana a `tile` (en espiral, hasta `radius`). */
  _freeTileNear(tile, radius, minBody) {
    const map = this.map;
    const cx = map.x(tile);
    const cy = map.y(tile);
    for (let r = 0; r <= radius; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = cx + dx;
          const y = cy + dy;
          if (!map.inBounds(x, y)) continue;
          const t = map.index(x, y);
          if (map.isLand(t) && this.owner[t] === 0 && map.landBodySizes[map.masaTierra(t)] >= minBody) return t;
        }
      }
    }
    return -1;
  }

  /**
   * Qué te daría empezar en `tile` (DEV03), sin cambiar nada:
   *  - zone: las casillas de tu zona inicial de verdad y `full`, las de una zona entera;
   *  - cut: las que se pierden por costa (mar o lago), río, tierra ocupada u otra isla;
   *  - terrain: [llanura, meseta, montaña] de la zona;
   *  - free: tierra libre conectada alrededor (hasta FREE_CAP casillas);
   *  - rival / colony: la nación y la colonia ya colocadas más cerca ({ player, tiles, km }).
   * null si no se puede empezar ahí.
   */
  spawnInfo(p, tile, { free: withFree = true } = {}) {
    const map = this.map;
    // Tus casillas del despliegue cuentan como libres (al cambiar de sitio se sueltan)
    const self = p.spawned ? p.id : 0;
    const freeAt = (i) => this.owner[i] === 0 || (self && this.owner[i] === self);
    if (this.phase !== 'spawn' || !p.alive || tile < 0 || tile >= map.size || !map.isLand(tile) || !freeAt(tile)) return null;
    if (map.landBodySizes[map.masaTierra(tile)] < CONFIG.minSpawnBodySize) return null;
    const zone = this._startZone(tile, self);
    const inZone = new Set(zone);
    const cx = map.x(tile);
    const cy = map.y(tile);
    const body = map.masaTierra(tile);
    const cut = { costa: 0, rio: 0, ocupada: 0, otra: 0 };
    for (const [dx, dy] of START_OFFSETS) {
      const x = cx + dx;
      const y = cy + dy;
      if (!map.inBounds(x, y)) {
        cut.costa++;
        continue;
      }
      const i = map.index(x, y);
      if (inZone.has(i)) continue;
      if (!map.isLand(i)) {
        if (map.river && map.river[i]) cut.rio++;
        else cut.costa++;
      } else if (!freeAt(i)) cut.ocupada++;
      else cut.otra++; // otra masa de tierra, o suelta del resto de la zona
    }
    const terrain = [0, 0, 0];
    for (const i of zone) terrain[Math.min(2, Math.max(0, this.soil[i] - 1))]++; // hierba, tierra, roca o nieve
    // Tierra libre conectada alrededor de la zona (lo que podrás conquistar sin
    // pelear), hasta FREE_CAP. Recorrido con los búferes de la partida (sin Set)
    const FREE_CAP = 3000 * AREA;
    let free = 0;
    if (withFree && zone.length) {
      const stamp = this._nextStamp();
      const seen = this._stampArr;
      const queue = this._queue;
      const nb = (this._freeNb ??= new Int32Array(4));
      let tail = 0;
      for (const t of zone) {
        seen[t] = stamp;
        queue[tail++] = t;
      }
      for (let q = 0; q < tail && free < FREE_CAP; q++) {
        const c = map.neighbors(queue[q], nb);
        for (let k = 0; k < c; k++) {
          const v = nb[k];
          if (seen[v] === stamp) continue;
          seen[v] = stamp;
          if (!map.isLand(v) || !freeAt(v) || map.masaTierra(v) !== body) continue;
          free++;
          queue[tail++] = v;
        }
      }
    }
    const nearest = (weak) => {
      let best = null;
      for (const o of this.players) {
        if (!o || o === p || !o.alive || !o.spawned || !!o.weak !== weak) continue;
        const d = Math.hypot(map.x(o.spawnTile) - cx, map.y(o.spawnTile) - cy);
        if (!best || d < best.tiles) best = { player: o, tiles: d };
      }
      if (best) best.km = Math.round(best.tiles * (map.tileKm || 5));
      return best;
    };
    return { tile, zone, full: START_OFFSETS.length, cut, terrain, free: withFree ? free : FREE_CAP, freeCap: FREE_CAP, rival: nearest(false), colony: nearest(true) };
  }

  /**
   * Puntuación de una salida (más es mejor): sobre todo la zona inicial
   * entera y sitio libre para crecer; después, lejos de otras naciones y en
   * terreno llano.
   */
  _spawnScore(info) {
    const room = 40 * RES;
    const zone = info.zone.length / info.full;
    const free = Math.min(1, info.free / info.freeCap);
    const rival = info.rival ? Math.min(1, info.rival.tiles / room) : 1;
    const flat = (info.terrain[0] + info.terrain[1] * 0.6) / Math.max(1, info.zone.length);
    return zone * 4 + free * 2.5 + rival * 1.5 + flat * 0.5 - (zone < 1 ? 1 : 0);
  }

  /**
   * Salida recomendada para `p` (DEV03): la mejor de unas cuantas candidatas
   * repartidas por el mapa. Determinista: con la misma semilla y las mismas
   * naciones colocadas, la misma recomendación (no gasta el azar de la partida).
   */
  recommendSpawn(p, samples = 260) {
    const map = this.map;
    const rng = new Rng(hashString(`salida:${this.seed}:${p.id}`));
    const yMin = map.rowWeight ? Math.round(map.height * 0.08) : 0;
    const yMax = map.height - 1 - yMin;
    // 1) Puntuación rápida (sin el recorrido del espacio libre) de todas las candidatas
    const cands = [];
    for (let k = 0, tries = 0; k < samples && tries < samples * 8; tries++) {
      const t = map.landTiles[rng.int(0, map.landTiles.length - 1)];
      const y = map.y(t);
      if (y < yMin || y > yMax) continue;
      const info = this.spawnInfo(p, t, { free: false });
      if (!info) continue;
      k++;
      cands.push({ t, score: this._spawnScore(info) });
    }
    // 2) Las mejores, con su espacio libre de verdad (el orden estable deja el desempate a la semilla)
    cands.sort((a, b) => b.score - a.score);
    let best = -1;
    let bestScore = -Infinity;
    let bestInfo = null;
    for (const c of cands.slice(0, 14)) {
      const info = this.spawnInfo(p, c.t);
      const score = this._spawnScore(info);
      if (score > bestScore) {
        bestScore = score;
        best = c.t;
        bestInfo = info;
      }
    }
    return { tile: best, info: bestInfo };
  }

  /** Coloca (o recoloca, durante el despliegue) a un jugador en `tile`. */
  /** ¿Puede `p` empezar en `tile`? Devuelve el motivo si no (para explicárselo). */
  spawnCheck(p, tile, minBody = CONFIG.minSpawnBodySize) {
    const map = this.map;
    if (this.phase !== 'spawn' || !p.alive) return { ok: false, reason: 'El despliegue ya ha terminado' };
    if (tile < 0 || tile >= map.size) return { ok: false, reason: 'Fuera del mapa' };
    if (!map.isLand(tile)) return { ok: false, reason: 'No puedes empezar en el agua' };
    if (this.owner[tile] !== 0) return { ok: false, reason: 'Esa tierra ya tiene dueño' };
    if (map.landBodySizes[map.masaTierra(tile)] < minBody) return { ok: false, reason: 'Esa isla es demasiado pequeña para empezar' };
    return { ok: true, reason: '' };
  }

  spawnPlayer(p, tile, minBody = CONFIG.minSpawnBodySize) {
    const map = this.map;
    if (!this.spawnCheck(p, tile, minBody).ok) return false;
    if (p.spawned) this._releaseAll(p);

    // Zona inicial (documento, 02.2): el disco lógico de radio 4 desplazado
    // (−0,5, −0,5) → 52 casillas. Si toca mar, un río, otra masa de tierra o
    // casillas ya ocupadas, se recorta (nunca se solapan propietarios)
    for (const i of this._startZone(tile)) this.setOwner(i, p.id);
    p.spawned = true;
    p.spawnTile = tile;
    // Tropas iniciales: humano 25 000, bot 10 000 (naciones, como un humano)
    const start = p.isHuman ? MECH.initialHumanTroops : p.weak ? MECH.initialBotTroops : MECH.initialNationTroops;
    if (p.economy === 'workers') {
      p.workers = Math.round(start * (1 - p.soldierShare));
      p.troops = start - p.workers;
    } else {
      p.troops = start;
      p.workers = 0;
    }
    return true;
  }

  /**
   * Regeneración del turno (documento, 03.2 y 07.2). Economía fija: las
   * tropas crecen con su fórmula (acumulador decimal, sin redondear). Con
   * trabajadores: crece la población P y se reparte al momento según el
   * deslizador (sin crear ni destruir población: lo que se pierde en combate
   * sale de los soldados, y los trabajadores no atacan ni defienden).
   */
  _growPopulation(p) {
    const g = p.growthPerTick();
    if (p.economy !== 'workers') {
      p.troops += g;
      return;
    }
    const P = Math.max(0, p.troops + p.workers + g);
    p.workers = Math.round(P * (1 - p.soldierShare));
    p.troops = P - p.workers;
  }

  // ------------------------------------------------- desarrollo y órdenes

  /** Recalcula los modificadores de `p`: tecnologías, especialización, postura y puntos. */
  _refreshMods(p) {
    if (!p) return;
    const m = emptyMods();
    for (const id of p.techs) addMods(m, TECHS[id].mods);
    if (p.spec && SPECS[p.spec]) addMods(m, SPECS[p.spec].mods);
    let industry = 0;
    let ports = 0;
    let capitals = 0;
    let passes = 0;
    for (const pt of this.points) {
      if (this.owner[pt.tile] !== p.id) continue;
      // (doc-2.3) Los núcleos, puertos y pasos solo cuentan activados (pagados)
      if (pt.kind !== 'capital' && pt.active !== p.id) continue;
      if (pt.kind === 'industria') industry++;
      else if (pt.kind === 'puerto') ports++;
      else if (pt.kind === 'capital') capitals++;
      else if (pt.kind === 'paso') passes++;
    }
    // Rendimiento decreciente: el quinto núcleo industrial rinde menos que el primero
    m.gold += (POI.industryGold * industry) / (1 + 0.15 * industry);
    m.boats += ports;
    m.trade += POI.portTrade * ports;
    m.gold += (POI.capitalGold * capitals) / (1 + POI.capitalGoldFalloff * capitals);
    m.growth += POI.capitalGrowth * capitals;
    if (p.capitalTile >= 0 && this.owner[p.capitalTile] !== p.id) m.growth += POI.capitalLostGrowth;
    // Lugares de interés: mejoras para siempre y bonos que aún duran (doc-1.6)
    if (p.permMods) addMods(m, p.permMods);
    for (const b of p.buffs) if (b.until > this.ticks) addMods(m, LUGARES[b.kind].buff);
    // Mejoras de la capital (doc-1.7: una sola, que sube el oro; el banco va
    // aparte) y los premios de sus niveles (doc-1.8)
    const cap = p.capital;
    if (cap && this.buildingAt.get(cap.tile) === cap) {
      const pk = capitalPerks(cap.up);
      m.gold += MECH.capital.gold * cap.up + pk.gold;
      m.growth += pk.growth;
      m.cap += pk.cap;
      m.boats += pk.boats;
      m.trade += pk.trade;
    }
    p.passes = passes;
    p.mods = m;
  }

  /** Una casilla con punto estratégico cambia de dueño. */
  _pointChanged(pt, oldId, newId) {
    const op = oldId ? this.players[oldId] : null;
    const np = newId ? this.players[newId] : null;
    // (doc-2.3) Cambia de manos: el nuevo dueño tiene que pagar para activarlo
    if (pt.kind !== 'capital') pt.active = 0;
    // Para logros y retos: puntos y capitales tomados durante la partida
    if (np && this.phase === 'playing') {
      np.stats.points++;
      if (pt.kind === 'capital' && pt.nation && newId !== pt.nation) np.stats.capitals++;
    }
    // Al conquistar la capital de otro: botín extra
    if (pt.kind === 'capital' && np && pt.nation && newId !== pt.nation) {
      const bounty = POI.capitalBounty * np.goldMult;
      np.gold += bounty;
      np.income.loot += bounty;
    }
    this._refreshMods(op);
    this._refreshMods(np);
    // Su antigua dueña (si no es la que la pierde ahora) también nota que vuelve o no
    if (pt.kind === 'capital' && pt.nation && pt.nation !== oldId && pt.nation !== newId) this._refreshMods(this.players[pt.nation]);
    if (this.phase !== 'playing') return;
    const h = this.human;
    if (!h) return;
    const what = pt.name;
    if (np === h) {
      const extra = pt.kind === 'capital' && pt.nation !== h.id ? ` (+${formatNumber(POI.capitalBounty * h.goldMult)} de oro)` : '';
      const pay = pt.kind === 'capital' ? '' : `: pulsa 💰 en el mapa para activarlo (${formatNumber(this.activationCost(h, 'point'))} de oro)`;
      this._emit(`⭐ Has tomado ${what}${extra}${pay}`, 'good', { sfx: pt.kind === 'capital' ? 'conquerColony' : 'capture', point: pt.id });
    } else if (op === h) {
      this._emit(`Has perdido ${what} a manos de ${np ? np.name : 'nadie'}`, 'danger', { point: pt.id });
    }
  }

  /**
   * Al empezar: el punto estratégico «capital» de cada nación (no las
   * colonias). Con capitales amuralladas va donde está la suya (los jugadores
   * lo tienen al fundarla); sin ellas, donde se desplegó.
   */
  _placeCapitals() {
    if (!this.profile.points) return; // Clásico: sin capitales
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p.alive || p.weak || p.spawnTile < 0) continue;
      if (this.rules.capitals && !p.capital) continue;
      this._capitalPoint(p, p.capital ? p.capital.tile : p.spawnTile, false);
    }
    for (let i = 1; i < this.players.length; i++) this._refreshMods(this.players[i]);
  }

  /** Punto estratégico de la capital de `p` en `t` (si no hay otro allí). */
  _capitalPoint(p, t, refresh = true) {
    if (this.pointAt.has(t)) return;
    p.capitalTile = t;
    const pt = { id: this.points.length + 1, kind: 'capital', tile: t, x: this.map.x(t), y: this.map.y(t), name: `Capital de ${p.name}`, nation: p.id };
    this.points.push(pt);
    this.pointAt.set(t, pt);
    if (refresh) this._refreshMods(p);
  }

  // ------------------------------------------------------------- capital

  /**
   * Al empezar la partida, cada nación (no las colonias) funda su capital
   * donde se desplegó (doc-1.6); desde doc-2.10 también los jugadores (antes
   * la colocaban ellos, como un edificio más). Quien quiera, la muda luego
   * con «Mover»: la primera vez, sin esperar. Igual en todos los jugadores en
   * línea (solo lee el estado de la partida).
   */
  _foundCapitals() {
    if (!this.rules.capitals) return;
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p.alive || p.weak || p.spawnTile < 0 || p.capital) continue;
      let t = p.spawnTile;
      if (p.isHuman) {
        // Si justo ahí no cabe, la casilla propia libre más cercana al centro de su territorio
        if (this.owner[t] !== p.id || this.pointAt.has(t) || this.buildingAt.has(t) || this.buildingNear(t, CONFIG.buildingMinDist)) t = this._capitalSite(p, p.spawnTile);
        if (t == null || t < 0 || this.owner[t] !== p.id) continue;
      } else if (this.buildingAt.has(t)) continue;
      this._newCapital(p, t, 0);
    }
  }

  /** ¿Puede `p` fundar su capital en `tile`? (gratis; una por nación, donde quiera de su territorio) */
  _canFoundCapital(p, tile) {
    if (!this.rules.capitals) return { ok: false, reason: 'En esta partida no hay capitales' };
    if (p.weak) return { ok: false, reason: 'Las colonias no tienen capital' };
    if (p.capital) return { ok: false, reason: 'Ya tienes capital' };
    if (this.phase !== 'playing') return { ok: false, reason: 'Funda tu capital cuando empiece la conquista' };
    const map = this.map;
    if (tile == null || tile < 0 || tile >= map.size || this.owner[tile] !== p.id) return { ok: false, reason: 'Funda tu capital dentro de tu territorio' };
    if (this.pointAt.has(tile)) return { ok: false, reason: 'Ahí hay un lugar de interés: elige otra casilla' };
    const near = this.buildingAt.get(tile) || this.buildingNear(tile, CONFIG.buildingMinDist);
    if (near) return { ok: false, reason: `Demasiado cerca de otro edificio (${BUILDINGS[near.kind].name})` };
    return { ok: true, reason: '', cost: 0, found: true };
  }

  /** Funda la capital de `p` en `tile`: al momento, con sus murallas, su banco y su punto estratégico. */
  _foundCapital(p, tile) {
    const b = this._newCapital(p, tile, 0);
    if (this.profile.points) this._capitalPoint(p, tile);
    const map = this.map;
    this.effects.push({ kind: 'capitalFound', x: map.x(tile) + 0.5, y: map.y(tile) + 0.5, owner: p.id, tick: this.ticks });
    if (p === this.human) this._emit('🏰 ¡Capital fundada! Ya puedes construir', 'good', { sfx: 'start', tile });
    return !!b;
  }

  /** Turnos que le quedan a `p` para poder mudar otra vez su ayuntamiento (0: ya puede). */
  capitalMoveLeft(p) {
    if (p.capitalMovedAt == null) return 0;
    return Math.max(0, p.capitalMovedAt + CONFIG.capitalMoveCooldown - this.ticks);
  }

  /**
   * ¿Puede `p` mudar su ayuntamiento a `tile`? (doc-2.5) Gratis, a una
   * casilla propia libre (como al fundarlo), sin obras en marcha y, después
   * de mudarlo, no otra vez hasta pasados 3 minutos.
   */
  canMoveCapital(p, tile) {
    const cap = p.capital;
    if (!cap) return { ok: false, reason: 'Aún no tienes ayuntamiento' };
    if (this.phase !== 'playing') return { ok: false, reason: 'Espera a que empiece la conquista' };
    if (cap.work) return { ok: false, reason: 'Espera a que acaben las obras del ayuntamiento' };
    const left = this.capitalMoveLeft(p);
    if (left > 0) {
      const s = Math.ceil((left * TICK_MS) / 1000);
      return { ok: false, reason: `Podrás mudarlo de nuevo en ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, wait: left };
    }
    const map = this.map;
    if (tile == null || tile < 0 || tile >= map.size || this.owner[tile] !== p.id) return { ok: false, reason: 'Múdalo dentro de tu territorio' };
    if (tile === cap.tile) return { ok: false, reason: 'Tu ayuntamiento ya está ahí' };
    if (this.pointAt.has(tile)) return { ok: false, reason: 'Ahí hay un lugar de interés: elige otra casilla' };
    const x = map.x(tile);
    const y = map.y(tile);
    for (const b of this.buildings) {
      if (b === cap) continue;
      const dx = map.x(b.tile) - x;
      const dy = map.y(b.tile) - y;
      if (dx * dx + dy * dy < CONFIG.buildingMinDist * CONFIG.buildingMinDist) return { ok: false, reason: `Demasiado cerca de otro edificio (${BUILDINGS[b.kind].name})` };
    }
    return { ok: true, reason: '' };
  }

  /** Muda el ayuntamiento de `p` a `tile`: conserva su nivel, su banco y su escudo. */
  moveCapital(p, tile) {
    const check = this.canMoveCapital(p, tile);
    if (!check.ok) return false;
    const cap = p.capital;
    const map = this.map;
    const from = cap.tile;
    this.buildingAt.delete(from);
    cap.tile = tile;
    this.buildingAt.set(tile, cap);
    p.capitalMovedAt = this.ticks;
    // Su punto estratégico («Capital de…») se muda con él
    const pt = this.pointAt.get(from);
    if (pt && pt.kind === 'capital' && pt.nation === p.id) {
      this.pointAt.delete(from);
      pt.tile = tile;
      pt.x = map.x(tile);
      pt.y = map.y(tile);
      this.pointAt.set(tile, pt);
      p.capitalTile = tile;
    }
    this._computeCapitalZone(cap);
    this._refreshMods(p);
    this.effects.push({ kind: 'capitalMove', x: map.x(tile) + 0.5, y: map.y(tile) + 0.5, fx: map.x(from) + 0.5, fy: map.y(from) + 0.5, owner: p.id, tick: this.ticks });
    if (p === this.human) this._emit('🏰 Ayuntamiento mudado: conserva su nivel y su banco. Podrás moverlo otra vez en 3 minutos', 'good', { tile });
    return true;
  }

  /** `up`: nivel de la mejora (0-10); `bank`: tropas guardadas; `ammo`/`readyAt`: su escudo antimisiles. */
  _newCapital(p, tile, up) {
    const b = { id: this._nextBuildingId++, kind: 'capital', tile, owner: p.id, level: 1, target: 0, up, bank: 0, work: null, ammo: null, readyAt: 0 };
    this.buildings.push(b);
    this.buildingAt.set(tile, b);
    this.capitals.push(b);
    p.capital = b;
    this._recount(p);
    this._refreshMods(p);
    this._computeCapitalZone(b);
    return b;
  }

  /**
   * Zona de la capital (doc-2.2): tu territorio a menos de las afueras de la
   * capital y unido a ella por tierra tuya (no cruza mar, ríos ni otros
   * países: se ajusta a la costa y a las fronteras). 2 = dentro de las
   * murallas, 1 = afueras. Se calcula al fundarla y después cada 20 turnos
   * (repartido entre capitales) o si cambian sus radios, siempre al principio
   * del turno: igual en todos los jugadores en línea. La interfaz y el dibujo
   * solo la leen.
   */
  _computeCapitalZone(cap) {
    const map = this.map;
    const { wall: R, outer: O } = this.capitalRadii(cap);
    const n = 2 * O + 1;
    const cx = map.x(cap.tile);
    const cy = map.y(cap.tile);
    let z = cap.zone;
    if (!z || z.n !== n) z = cap.zone = { x0: 0, y0: 0, n, R, O, m: new Uint8Array(n * n), tick: 0, tiles: 0 };
    else z.m.fill(0);
    z.x0 = cx - O;
    z.y0 = cy - O;
    z.R = R;
    z.O = O;
    z.tick = this.ticks;
    z.tiles = 0;
    z.touched = false;
    z.id = cap.owner;
    z.tile = cap.tile;
    cap.zoneDirty = false;
    const id = cap.owner;
    const owner = this.owner;
    const W = map.width;
    const H = map.height;
    if (owner[cap.tile] !== id) return z;
    if (!this._zoneQ || this._zoneQ.length < n * n) this._zoneQ = new Int32Array(n * n);
    const q = this._zoneQ;
    const m = z.m;
    const R2 = R * R;
    const O2 = O * O;
    let head = 0;
    let tail = 0;
    const c0 = O * n + O;
    m[c0] = 2;
    q[tail++] = c0;
    z.tiles = 1;
    while (head < tail) {
      const li = q[head++];
      const lx = li % n;
      const ly = (li / n) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = k === 0 ? lx - 1 : k === 1 ? lx + 1 : lx;
        const ny = k === 2 ? ly - 1 : k === 3 ? ly + 1 : ly;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const l2 = ny * n + nx;
        if (m[l2]) continue;
        const dx = nx - O;
        const dy = ny - O;
        const d2 = dx * dx + dy * dy;
        if (d2 > O2) continue;
        const gx = z.x0 + nx;
        const gy = z.y0 + ny;
        if (gx < 0 || gy < 0 || gx >= W || gy >= H || owner[gy * W + gx] !== id) continue;
        m[l2] = d2 <= R2 ? 2 : 1;
        q[tail++] = l2;
        z.tiles++;
      }
    }
    return z;
  }

  /** Zonas de las capitales al día (principio del turno). */
  _updateCapitalZones() {
    for (const cap of this.capitals) {
      if (!cap.zone || cap.zoneDirty || ((this.ticks + cap.id) % 20 === 0 && this._zoneStale(cap))) this._computeCapitalZone(cap);
    }
  }

  /**
   * ¿Ha cambiado algo de lo que depende la zona desde que se calculó? Dueño,
   * casilla y radios de la capital, o alguna casilla de su ventana que era o
   * es de su dueño (z.touched, desde setOwner). Si no, recalcularla daría lo
   * mismo. Una capital que no es la de su dueño se recalcula como siempre.
   */
  _zoneStale(cap) {
    const z = cap.zone;
    if (z.touched || z.id !== cap.owner || z.tile !== cap.tile) return true;
    const p = this.players[cap.owner];
    if (!p || p.capital !== cap) return true;
    const { wall: R, outer: O } = this.capitalRadii(cap);
    return R !== z.R || O !== z.O;
  }

  /** La casilla `t` cambió de dueño: si cae en la ventana de la zona `z`, hay que recalcularla. */
  _touchZone(z, t) {
    if (z.touched) return;
    const W = this.map.width;
    const lx = (t % W) - z.x0;
    const ly = ((t / W) | 0) - z.y0;
    if (lx >= 0 && ly >= 0 && lx < z.n && ly < z.n) z.touched = true;
  }

  /** Radios de las murallas y de las afueras de una capital: crecen con su nivel (solo lectura). */
  capitalRadii(cap) {
    return this.capitalRadiiAt(cap ? cap.up || 0 : 0);
  }

  /**
   * Radios (en casillas) de las murallas y de las afueras a un nivel del
   * ayuntamiento (doc-2.11): las murallas, de CONFIG.capitalWallRadii
   * (pequeñas a nivel 0, las de siempre desde el 6); las afueras, fijas
   * (CONFIG.capitalOuterRadius); más los premios de los niveles 4 y 8. Tabla
   * de enteros: igual en todos los jugadores en línea. Devuelve un objeto
   * compartido por nivel: no modificarlo.
   */
  capitalRadiiAt(level) {
    const M = MECH.capital.maxLevel;
    const L = level > M ? M : level > 0 ? level | 0 : 0;
    const cache = (this._radiiAt ??= []);
    let r = cache[L];
    if (!r) {
      const pk = capitalPerks(L);
      r = cache[L] = Object.freeze({
        wall: CONFIG.capitalWallRadii[L] + pk.wall * RES,
        outer: CONFIG.capitalOuterRadius + pk.outer * RES,
      });
    }
    return r;
  }

  /**
   * Zona de la capital de `p` en la casilla `t`: 2 = dentro de las murallas,
   * 1 = afueras, 0 = fuera (ver _computeCapitalZone; solo lee).
   */
  capitalZone(p, t) {
    const cap = p && p.capital;
    const z = cap && cap.zone;
    if (!z) return 0;
    const map = this.map;
    const lx = map.x(t) - z.x0;
    const ly = map.y(t) - z.y0;
    if (lx < 0 || ly < 0 || lx >= z.n || ly >= z.n) return 0;
    return z.m[ly * z.n + lx];
  }

  /**
   * Defensa de la capital de `p` en la casilla `t` (1 = fuera): murallas
   * ×6 (+0,4 por nivel) y afueras ×2,5 (+0,1 por nivel) (doc-1.7). El banco
   * ya no multiplica: es una guarnición que hay que vaciar antes de entrar
   * (doc-2.2, ver _siegeBank).
   */
  wallMultiplier(p, t) {
    const zone = this.capitalZone(p, t);
    if (!zone) return 1;
    return zone === 1 ? this.outerDefense(p) : this.wallDefense(p);
  }

  /** Defensa dentro de las murallas de la capital de `p`. */
  wallDefense(p) {
    const cap = p && p.capital;
    if (!cap) return 1;
    const C = MECH.capital;
    return (C.wallMult + C.wallMultPerLevel * cap.up) * capitalPerks(cap.up).wallX;
  }

  /** Defensa en las afueras de la capital de `p`. */
  outerDefense(p) {
    const cap = p && p.capital;
    if (!cap) return 1;
    return MECH.capital.outerMult + MECH.capital.outerMultPerLevel * cap.up;
  }

  /** Precio en oro del siguiente nivel de la capital. */
  capitalCost(p) {
    const lvl = p.capital ? p.capital.up || 0 : 0;
    return Math.round(capitalPrice(lvl) * this.rules.priceMult);
  }

  /**
   * Valor económico (clasificación de la partida): el oro más lo que costaría
   * levantar hoy sus edificios terminados (cada nivel al precio de su
   * escalera, desde cero), sus buques y las mejoras de su capital. Solo lee.
   */
  economicValue(p) {
    let v = 0;
    const n = {};
    for (const k of ['city', 'port', 'factory', 'fort', 'sam', 'silo']) {
      const count = p.levels[k] || 0;
      for (let i = 0; i < count; i++) {
        v += priceFor(k, n);
        n[k] = (n[k] || 0) + 1;
      }
    }
    let ships = 0;
    for (const ws of this.warships) if (ws.owner === p.id && !ws.dead) v += priceFor('warship', { warship: ships++ });
    const up = p.capital ? p.capital.up || 0 : 0;
    for (let l = 0; l < up; l++) v += capitalPrice(l);
    return Math.max(0, p.gold) + v * this.rules.priceMult;
  }

  /** Tropas que cuesta el siguiente nivel de la capital: (6 % + 3 % × nivel) del techo (doc-1.8). */
  capitalTroopCost(p) {
    const lvl = p.capital ? p.capital.up || 0 : 0;
    const C = MECH.capital;
    return Math.round(p.maxTroops() * (C.troopBase + C.troopPerLevel * lvl));
  }

  _canUpgradeCapital(p) {
    const b = p.capital;
    if (!b || this.buildingAt.get(b.tile) !== b) return { ok: false, reason: 'No tienes capital' };
    if (b.work) return { ok: false, reason: 'Tu capital ya tiene una obra en marcha' };
    if ((b.up || 0) >= MECH.capital.maxLevel) return { ok: false, reason: 'Tu capital ya está al máximo' };
    const cost = this.capitalCost(p);
    if (p.gold < cost) return { ok: false, reason: `Te falta oro: la mejora cuesta ${formatNumber(cost)}` };
    const troops = this.capitalTroopCost(p);
    if (p.troops < troops) return { ok: false, reason: `Te faltan tropas: la mejora pide ${fmtTroops(troops)} soldados` };
    return { ok: true, reason: '', cost, troops, capital: b };
  }

  _startCapitalWork(p) {
    const b = p.capital;
    const cost = this.capitalCost(p);
    const troops = this.capitalTroopCost(p);
    p.gold -= cost;
    p.troops = Math.max(0, p.troops - troops);
    p.spent.buildings += cost;
    p.stats.built++;
    const C = MECH.capital;
    const time = Math.max(1, Math.round((C.buildTicks + C.buildTicksPerLevel * (b.up || 0)) * (1 - p.mods.buildSpeed)));
    b.work = { track: 'up', end: this.ticks + time, time };
    if (p === this.human) this._emit(`🏰 Obras en la capital: nivel ${(b.up || 0) + 1} (${Math.round(time / 10)} s; ${formatNumber(cost)} de oro y ${fmtTroops(troops)} tropas)`, 'info');
    return true;
  }

  _finishCapitalWork(b) {
    b.work = null;
    const p = this.players[b.owner];
    const before = p && p === this.human ? this._econSnap(p) : null;
    b.up = (b.up || 0) + 1;
    b.zoneDirty = true; // las afueras o las murallas pueden crecer
    if (!p) return;
    this._refreshMods(p);
    p.stats.finished = (p.stats.finished || 0) + 1;
    p.stats.lastFinished = 'city';
    if (p === this.human) {
      const C = MECH.capital;
      const perk = C.perks.find((x) => x.level === b.up);
      const delta = before ? this._econDelta(before, this._econSnap(p), true) : '';
      this._emit(`🏰 Capital a nivel ${b.up}: ${delta || `+${Math.round(C.gold * b.up * 100)} % de oro pasivo`} (banco para ${fmtTroops(this.bankCap(p))})${perk ? ` · Premio: ${perk.text}` : ''}`, 'good', perk ? { sfx: 'logro' } : null);
    }
  }

  /** Oro pasivo por segundo, techo de tropas y sitio en el banco de `p` (DEV09). */
  _econSnap(p) {
    return { gold: p.goldPerTick() * (1000 / TICK_MS), cap: p.maxTroops(), bank: this.bankCap(p) };
  }

  /** Lo que cambió entre dos instantáneas: «+300/s de oro, +6k de techo» ('' si nada). */
  _econDelta(a, b, bank) {
    const sign = (v) => (v > 0 ? '+' : '−');
    const parts = [];
    const dg = b.gold - a.gold;
    if (Math.abs(dg) >= 0.5) parts.push(`${sign(dg)}${formatNumber(Math.abs(dg))}/s de oro`);
    const dc = b.cap - a.cap;
    if (Math.abs(dc) >= 1) parts.push(`${sign(dc)}${fmtTroops(Math.abs(dc))} de techo`);
    const db = b.bank - a.bank;
    if (bank && Math.abs(db) >= 1) parts.push(`${sign(db)}${fmtTroops(Math.abs(db))} de banco`);
    return parts.join(', ');
  }

  // ------------------------------------------------- banco de tropas (doc-1.7)

  /** Tropas que caben en el banco de la capital de `p`. */
  bankCap(p) {
    const cap = p && p.capital;
    if (!cap) return 0;
    return p.maxTroops() * bankShare(cap.up || 0);
  }

  /** ¿Tiene `p` su ayuntamiento en pie (fundado, suyo y en su casilla)? */
  _capitalPlaced(p) {
    const cap = p && p.capital;
    return !!(cap && cap.owner === p.id && this.buildingAt.get(cap.tile) === cap);
  }

  /**
   * Reserva del ayuntamiento (el banco de tropas) de `p`, tal como la aplica
   * el motor (plan de pulido P0-01): soldados disponibles, lo guardado, el
   * sitio, lo máximo que se puede guardar o retirar ahora y, si no se puede,
   * por qué. La interfaz no recalcula nada: lo pinta.
   */
  bankStatus(p) {
    const placed = this._capitalPlaced(p);
    const reserve = placed ? Math.floor(p.capital.bank || 0) : 0;
    const capacity = placed ? Math.floor(this.bankCap(p)) : 0;
    const available = Math.max(0, Math.floor(p ? p.troops : 0));
    const room = Math.max(0, capacity - reserve);
    const common = !p || !p.alive ? 'Has sido derrotado' : this.phase !== 'playing' ? 'La partida aún no ha empezado' : !placed ? 'Funda el ayuntamiento para tener reserva' : '';
    const depositReason = common || (room < 1 ? 'La reserva está llena: mejora el ayuntamiento para que quepan más' : available < 1 ? 'No tienes soldados disponibles' : '');
    const withdrawReason = common || (reserve < 1 ? 'La reserva está vacía' : '');
    return {
      placed,
      available,
      reserve,
      capacity,
      room,
      fill: capacity > 0 ? Math.min(1, reserve / capacity) : 0,
      maxDeposit: depositReason ? 0 : Math.min(available, room),
      maxWithdraw: withdrawReason ? 0 : reserve,
      canDeposit: !depositReason,
      canWithdraw: !withdrawReason,
      depositReason,
      withdrawReason,
      workers: !!p && p.economy === 'workers',
      last: (p && p.bankLast) || null,
    };
  }

  /**
   * Cómo quedaría todo tras guardar (`op` 'in') o retirar ('out') `amount`
   * soldados, ajustado a lo que se puede. Con trabajadores, ya con el reparto
   * del turno siguiente (la población se reparte según el deslizador).
   */
  bankPreview(p, op, amount) {
    const s = this.bankStatus(p);
    const max = op === 'out' ? s.maxWithdraw : s.maxDeposit;
    const want = Math.max(0, Math.floor(Number(amount) || 0));
    const q = Math.min(max, want);
    const d = op === 'out' ? q : -q;
    let available = s.available + d;
    let workers = Math.floor(p.workers || 0);
    if (p.economy === 'workers') {
      const P = Math.max(0, p.troops + p.workers + d);
      workers = Math.round(P * (1 - p.soldierShare));
      available = Math.max(0, Math.floor(P - workers));
    }
    return { amount: q, adjusted: q !== want, available, workers, reserve: s.reserve - d, capacity: s.capacity };
  }

  /**
   * Guarda en la capital `amount` soldados (o, sin cantidad, la parte `ratio`
   * de los disponibles), lo que quepa. Devuelve cuántos.
   */
  bankDeposit(p, ratio = 1, amount = null) {
    if (!this._capitalPlaced(p)) return 0;
    const cap = p.capital;
    const room = Math.max(0, Math.floor(this.bankCap(p) - cap.bank));
    const want = amount != null ? Math.floor(amount) : Math.floor(p.troops * clamp(ratio, 0, 1));
    const q = Math.min(room, Math.floor(Math.max(0, p.troops)), Math.max(0, want));
    if (q < 1) return 0;
    p.troops -= q;
    cap.bank += q;
    return q;
  }

  /** Saca de la reserva `amount` soldados (o la parte `ratio` de lo guardado). Devuelve cuántos. */
  bankWithdraw(p, ratio = 1, amount = null) {
    if (!this._capitalPlaced(p)) return 0;
    const cap = p.capital;
    const stored = Math.floor(cap.bank || 0);
    const want = amount != null ? Math.floor(amount) : Math.floor(cap.bank * clamp(ratio, 0, 1));
    const q = Math.min(stored, Math.max(0, want));
    if (q < 1) return 0;
    cap.bank -= q;
    p.troops += q;
    return q;
  }

  /**
   * Orden de la reserva (intención 'bank'): `op` 'in' o 'out', con cantidad
   * exacta (`amount`) o una parte (`ratio`). Se aplica una sola vez: una
   * orden con `seq` ya visto (repetida por la red o por un doble clic) no
   * hace nada. Guarda el resultado en `p.bankLast` y responde al jugador.
   */
  _bankOrder(p, it) {
    const op = it.op === 'out' ? 'out' : 'in';
    if (it.seq != null) {
      // Cada puesto lleva su cuenta: en cooperativo, el reloj adelantado de tu
      // compañero no invalida tus órdenes (antes, una sola cuenta por nación)
      const by = Number.isInteger(it.by) ? it.by : -1;
      const seqs = (p.bankSeqs ??= new Map());
      if (!Number.isSafeInteger(it.seq) || it.seq <= (seqs.get(by) || 0)) return;
      seqs.set(by, it.seq);
    }
    const s = this.bankStatus(p);
    const hasAmount = it.amount != null;
    const requested = hasAmount ? it.amount : null;
    let reason = op === 'out' ? s.withdrawReason : s.depositReason;
    if (!reason && hasAmount && !(Number.isSafeInteger(it.amount) && it.amount > 0)) reason = 'Cantidad no válida';
    let amount = 0;
    if (!reason) {
      amount = op === 'out' ? this.bankWithdraw(p, it.ratio ?? 1, requested) : this.bankDeposit(p, it.ratio ?? 1, requested);
      if (amount < 1) reason = op === 'out' ? 'La reserva está vacía' : 'No hay soldados que guardar';
    }
    const cap = p.capital;
    p.bankLast = { seq: it.seq ?? null, op, requested, amount, reason, tick: this.ticks };
    if (reason) {
      this._notify(p, reason, 'warn');
      return;
    }
    const left = `${fmtTroops(cap.bank)} / ${fmtTroops(this.bankCap(p))}`;
    const cut = hasAmount && amount < requested ? (op === 'out' ? ` (solo había ${fmtTroops(amount)})` : ` (solo cabían ${fmtTroops(amount)})`) : '';
    if (op === 'out') this._notify(p, `🏰 Retirados ${fmtTroops(amount)} soldados de la reserva${cut}: ya pueden atacar · reserva ${left}`, 'good');
    else this._notify(p, `🏰 Guardados ${fmtTroops(amount)} soldados en la reserva${cut} · reserva ${left}`, 'good');
  }

  /**
   * Asedio (doc-2.2): el ataque `atk` ha llegado a la zona de la capital de
   * `target`, que aún tiene tropas en el banco. Cada turno choca con la
   * guarnición: una parte de los atacantes (MECH.capital.siegeRate, × el ritmo
   * de guerra del perfil) cae y se lleva el mismo número de tropas del banco
   * (1 a 1). Con el banco a 0, el frente ya puede entrar.
   */
  _siegeBank(atk, target, cap, t) {
    const C = MECH.capital;
    const A = atk.attacker;
    const hit = Math.min(cap.bank, atk.troops, Math.max(C.siegeMin, atk.troops * C.siegeRate * this.profile.pacePvp));
    cap.bank -= hit;
    atk.troops -= hit;
    if (cap.bank < 1) cap.bank = 0;
    const map = this.map;
    if (this.ticks - (atk.siegeFx || 0) >= 4) {
      atk.siegeFx = this.ticks;
      this.effects.push({ kind: 'siege', x: map.x(t) + 0.5, y: map.y(t) + 0.5, owner: A.id, tick: this.ticks });
    }
    if (!atk.siegeSaid) {
      atk.siegeSaid = true;
      if (target === this.human) this._emit(`🏰 ${A.name} asedia tu capital: cada soldado suyo que cae se lleva uno de tu banco (quedan ${fmtTroops(cap.bank)})`, 'danger', { tile: t });
      else if (A === this.human) this._emit(`🏰 Asedias la capital de ${target.name}: para entrar tienes que vaciar antes su banco (${fmtTroops(cap.bank)})`, 'info', { tile: t });
    }
    if (cap.bank === 0) {
      if (target === this.human) this._emit(`🏰 ¡Tu banco se ha vaciado! ${A.name} ya puede entrar en tu capital`, 'danger', { sfx: 'fall', tile: t });
      else if (A === this.human) this._emit(`🏰 Has vaciado el banco de ${target.name}: ya puedes entrar en su capital`, 'good', { tile: t });
    }
  }

  /** Con sus tropas al tope, la capital sigue reclutando hacia el banco (a la mitad del ritmo máximo). */
  _bankRecruit(p) {
    const cap = p.capital;
    if (!cap || cap.owner !== p.id) return;
    const C = MECH.capital;
    const max = p.maxTroops();
    const P = p.economy === 'workers' ? p.troops + p.workers : p.troops;
    if (P < max * C.bankFull) return;
    const room = this.bankCap(p) - cap.bank;
    if (room <= 0) return;
    const peak = regenPerTick(max * 0.42, max) * p.paceRegen * p.regenMult * p.troopMult * Math.max(0.1, 1 + p.mods.growth);
    cap.bank += Math.min(room, peak * C.bankRecruit);
  }

  /** Obra en marcha de la capital, de 0 a 1 (o null). */
  capitalProgress(b) {
    if (!b || !b.work) return null;
    return Math.max(0, Math.min(1, 1 - (b.work.end - this.ticks) / Math.max(1, b.work.time)));
  }

  /**
   * La casilla de una capital cambia de dueño: la capital cae. Quien la toma
   * se lleva botín (una parte del oro del dueño y una recompensa); la nación
   * que la pierde la refunda al final del turno con la mitad de sus mejoras.
   */
  _capitalFalls(b, oldId, newId) {
    this.buildings = this.buildings.filter((x) => x !== b);
    this.buildingAt.delete(b.tile);
    this.capitals = this.capitals.filter((x) => x !== b);
    const victim = oldId ? this.players[oldId] : null;
    const winner = newId ? this.players[newId] : null;
    if (victim && victim.capital === b) victim.capital = null;
    if (victim) {
      this._recount(victim);
      this._refreshMods(victim);
      this._capitalMoves.push({ id: victim.id, from: b.tile, up: b.up || 0 });
    }
    const map = this.map;
    this.effects.push({ kind: 'capitalFall', x: map.x(b.tile) + 0.5, y: map.y(b.tile) + 0.5, owner: newId, tick: this.ticks });
    if (!winner || !victim) return;
    const share = Math.floor(victim.gold * MECH.capital.lootShare);
    victim.gold -= share;
    const loot = share + Math.round(MECH.capital.lootBase * winner.goldMult);
    winner.gold += loot;
    winner.income.loot += loot;
    // Y la mitad de las tropas de su banco (el resto se pierde)
    const troops = Math.floor((b.bank || 0) * MECH.capital.bankLoot);
    winner.troops += troops;
    b.bank = 0;
    winner.stats.capitals = (winner.stats.capitals || 0) + 1;
    // Quien toma una capital lo celebra; quien la pierde, se queja (a todos)
    if (!this._botEmote(winner, ['😎', '🔥', '🏆', '👑'], 0, 0.8)) this._botEmote(victim, ['😢', '😱', '😠'], 0, 0.8);
    const extra = troops >= 1 ? ` y ${fmtTroops(troops)} tropas de su banco` : '';
    if (winner === this.human) this._emit(`🏰 Has tomado la capital de ${victim.name}: +${formatNumber(loot)} de oro${extra}`, 'good', { sfx: 'conquerColony', momento: 'capital', nombre: victim.name, botin: loot });
    else if (victim === this.human) this._emit(`🏰 ${winner.name} ha tomado tu capital y se lleva ${formatNumber(share)} de oro${extra}: la corte se traslada`, 'danger', { sfx: 'fall' });
  }

  /** Refunda las capitales caídas (al final del turno, con la mitad de sus mejoras). */
  _relocateCapitals() {
    const moves = this._capitalMoves;
    this._capitalMoves = [];
    const C = MECH.capital;
    for (const mv of moves) {
      const p = this.players[mv.id];
      if (!p || !p.alive || p.tiles <= 0 || p.capital) continue;
      const t = this._capitalSite(p, mv.from);
      if (t < 0) continue;
      // Si hay un edificio propio allí (su mejor ciudad), la capital lo absorbe
      const old = this.buildingAt.get(t);
      if (old) {
        this.buildings = this.buildings.filter((x) => x !== old);
        this.buildingAt.delete(t);
      }
      const b = this._newCapital(p, t, Math.floor(mv.up * C.keepShare));
      if (p === this.human) this._emit(`🏰 Nueva capital a nivel ${b.up} (la mitad de las mejoras) y con el banco vacío`, 'info', { tile: t });
    }
  }

  /**
   * Dónde refundar la capital: su ciudad de más nivel; si no
   * tiene, la casilla propia libre más cercana al centro de su territorio.
   */
  _capitalSite(p, from) {
    let best = null;
    for (const b of this.buildings) {
      if (b.owner !== p.id || b.kind !== 'city' || !b.level) continue;
      const score = b.level;
      if (!best || score > best.score || (score === best.score && b.id < best.b.id)) best = { b, score };
    }
    if (best) return best.b.tile;
    const map = this.map;
    const owner = this.owner;
    const W = map.width;
    const H = map.height;
    // Centro de su territorio (muestreado: una casilla de cada 4 × 4)
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let y = 0; y < H; y += 4) {
      for (let x = 0; x < W; x += 4) {
        if (owner[y * W + x] !== p.id) continue;
        sx += x;
        sy += y;
        n++;
      }
    }
    const cx = n ? Math.round(sx / n) : map.x(from);
    const cy = n ? Math.round(sy / n) : map.y(from);
    // La casilla propia libre más cercana a ese centro, en anillos que crecen
    // (antes, dos pasadas por el mapa entero: un tirón al caer cada capital)
    const ok = (x, y) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const t = y * W + x;
      return owner[t] === p.id && !this.buildingNear(t, CONFIG.capitalClearance);
    };
    // Como mucho 60 casillas alrededor del centro; si no (territorio muy
    // repartido), la casilla de su frontera más cercana a él
    for (let r = 0; r <= 60; r++) {
      for (let dx = -r; dx <= r; dx++) {
        if (ok(cx + dx, cy - r)) return (cy - r) * W + cx + dx;
        if (ok(cx + dx, cy + r)) return (cy + r) * W + cx + dx;
      }
      for (let dy = -r + 1; dy < r; dy++) {
        if (ok(cx - r, cy + dy)) return (cy + dy) * W + cx - r;
        if (ok(cx + r, cy + dy)) return (cy + dy) * W + cx + r;
      }
    }
    // (de la más cercana a la más lejana; mirar los edificios solo de esas)
    const cand = [];
    for (const t of p.border) {
      const dx = map.x(t) - cx;
      const dy = map.y(t) - cy;
      cand.push([dx * dx + dy * dy, t]);
    }
    cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of cand) if (!this.buildingNear(t, CONFIG.capitalClearance)) return t;
    return cand.length ? cand[0][1] : -1;
  }

  // ------------------------------------------------- lugares de interés

  /** Al empezar: unos cuantos lugares repartidos por la tierra libre. */
  _placeLugares() {
    const C = LUGAR_CFG;
    const n = Math.max(C.min, Math.min(C.max, Math.round(this.map.landCount / C.landPer)));
    for (let i = 0; i < n; i++) this._spawnLugar();
  }

  /**
   * Un lugar nuevo en tierra libre, lejos de las salidas y de los demás
   * lugares (con el azar de la partida). Si no queda sitio, nada.
   */
  _spawnLugar() {
    const map = this.map;
    const C = LUGAR_CFG;
    const sep = C.spacing * RES;
    const land = map.landTiles;
    // Primero en tierra libre; si ya casi no queda, dentro de algún país
    // (lo gana quien se la quite a su dueño: un objetivo por el que pelear)
    for (let k = 0; k < 60; k++) {
      const t = land[this.rng.int(0, land.length - 1)];
      if ((k < 40 && this.owner[t]) || this.buildingAt.has(t) || this.pointAt.has(t) || this.wallMultiplier(this.players[this.owner[t]], t) > 1) continue;
      const x = map.x(t);
      const y = map.y(t);
      const near = (tt) => {
        const dx = map.x(tt) - x;
        const dy = map.y(tt) - y;
        return dx * dx + dy * dy < sep * sep;
      };
      if (this.lugares.some((l) => near(l.tile))) continue;
      if (this.players.some((p) => p && p.alive && p.spawnTile >= 0 && near(p.spawnTile))) continue;
      const kind = pickLugar(this.rng);
      const o = this.owner[t];
      // (doc-2.3) Si aparece dentro de un país, es suyo sin activar
      const lg = { id: this._nextLugarId++, kind, tile: t, x, y, born: this.ticks, owner: o && !this.players[o].weak ? o : 0 };
      this.lugares.push(lg);
      this.lugarAt.set(t, lg);
      this._garrisonStamp(t, 1);
      return lg;
    }
    return null;
  }

  /** Apunta que tiene que aparecer un lugar en el turno `at` (lista ordenada). */
  _queueLugar(at) {
    let i = this._lugarRespawns.length;
    while (i > 0 && this._lugarRespawns[i - 1] > at) i--;
    this._lugarRespawns.splice(i, 0, at);
  }

  /**
   * La casilla de un lugar cambia de dueño (doc-2.3): queda suyo sin activar
   * (las colonias no se lo quedan). El premio llega al pagar (activate).
   */
  _lugarOwner(lg, newId) {
    const p = newId ? this.players[newId] : null;
    lg.owner = p && !p.weak ? newId : 0;
    if (p && p === this.human && !p.weak && this.phase === 'playing') {
      const def = LUGARES[lg.kind];
      this._emit(`${def.icon} Has tomado ${def.name}: pulsa 💰 en el mapa para activarlo (${formatNumber(this.activationCost(p, 'lugar'))} de oro)`, 'good', { sfx: 'capture', x: lg.x + 0.5, y: lg.y + 0.5 });
    }
  }

  /** Marca (d = 1) o desmarca (d = −1) la guarnición alrededor de `tile`. */
  _garrisonStamp(tile, d) {
    const map = this.map;
    const R = POI.garrisonRadius;
    const cx = map.x(tile);
    const cy = map.y(tile);
    const g = this.garrison;
    for (let y = Math.max(0, cy - R); y <= Math.min(map.height - 1, cy + R); y++) {
      const dy = y - cy;
      const row = y * map.width;
      for (let x = Math.max(0, cx - R); x <= Math.min(map.width - 1, cx + R); x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy > R * R) continue;
        const i = row + x;
        g[i] = Math.max(0, g[i] + d);
      }
    }
  }

  /** Oro que cuesta activar un punto o un lugar para `p`: sus ingresos de un rato, con un mínimo. */
  activationCost(p, what) {
    const point = what === 'point';
    const secs = point ? POI.activatePointSecs : POI.activateLugarSecs;
    const min = (point ? POI.activatePointMin : POI.activateLugarMin) * (this.rules.priceMult || 1);
    return Math.round(Math.max(min, p.goldPerTick() * secs * (1000 / TICK_MS)));
  }

  /** ¿Puede `p` activar el punto o lugar `id`? { ok, reason, cost, target } */
  canActivate(p, what, id) {
    const target = what === 'point' ? this.points.find((x) => x.id === id) : this.lugares.find((x) => x.id === id);
    if (!target || (what === 'point' && target.kind === 'capital')) return { ok: false, reason: 'No existe' };
    if (this.owner[target.tile] !== p.id || (what === 'lugar' && target.owner !== p.id)) return { ok: false, reason: 'No es tuyo' };
    if (what === 'point' && target.active === p.id) return { ok: false, reason: 'Ya está activado' };
    const cost = this.activationCost(p, what);
    if (p.gold < cost) return { ok: false, reason: `Te falta oro: activarlo cuesta ${formatNumber(cost)}`, cost, target };
    return { ok: true, reason: '', cost, target };
  }

  /** Paga y activa (doc-2.3): un punto da su efecto mientras lo tengas; un lugar, su premio. */
  activate(p, what, id) {
    const c = this.canActivate(p, what, id);
    if (!c.ok) {
      if (p === this.human && c.reason !== 'No existe') this._emit(c.reason, 'warn');
      return false;
    }
    p.gold -= c.cost;
    p.spent.buildings += c.cost;
    if (what === 'point') {
      c.target.active = p.id;
      this._refreshMods(p);
      if (p === this.human) this._emit(`⭐ ${c.target.name} activado: ${POI_TYPES[c.target.kind].desc.toLowerCase()}`, 'good', { sfx: 'logro', point: c.target.id });
    } else this._claimLugar(c.target, p);
    return true;
  }

  /** Se activa un lugar: su dueño se lleva el premio y aparece otro en otro sitio. */
  _claimLugar(lg, p) {
    this.lugares = this.lugares.filter((l) => l !== lg);
    this.lugarAt.delete(lg.tile);
    this._garrisonStamp(lg.tile, -1);
    // Otro aparecerá dentro de un rato (lista ordenada por turno)
    this._queueLugar(this.ticks + this.rng.int(LUGAR_CFG.respawnMin, LUGAR_CFG.respawnMax));
    const def = LUGARES[lg.kind];
    let detail = def.desc;
    if (def.instant === 'gold') {
      const gold = Math.round(LUGAR_CFG.goldBase * p.goldMult + LUGAR_CFG.goldIncomeTicks * p.goldPerTick());
      p.gold += gold;
      p.income.conquest += gold;
      detail = `+${formatNumber(gold)} de oro`;
    } else if (def.instant === 'troops') {
      const before = p.troops;
      p.troops = Math.min(Math.max(p.troops, p.maxTroops()), p.troops * (1 + LUGAR_CFG.troopShare));
      detail = `+${fmtTroops(p.troops - before)} tropas`;
    } else if (def.buff) {
      p.buffs.push({ kind: lg.kind, until: this.ticks + def.ticks });
      this._buffed.add(p.id);
      this._refreshMods(p);
    } else if (def.perm) {
      p.permMods ??= {};
      for (const [k, v] of Object.entries(def.perm)) p.permMods[k] = (p.permMods[k] || 0) + v;
      this._refreshMods(p);
    }
    p.stats.lugares = (p.stats.lugares || 0) + 1;
    this.effects.push({ kind: 'lugar', x: lg.x + 0.5, y: lg.y + 0.5, lugar: lg.kind, owner: p.id, tick: this.ticks });
    if (p === this.human) this._emit(`${def.icon} ${def.name}: ${detail}`, 'good', { sfx: 'logro' });
  }

  /** Quita los bonos temporales que han caducado. */
  _expireBuffs() {
    for (const id of this._buffed) {
      const p = this.players[id];
      if (!p) {
        this._buffed.delete(id);
        continue;
      }
      if (!p.buffs.some((b) => b.until <= this.ticks)) continue;
      p.buffs = p.buffs.filter((b) => b.until > this.ticks);
      if (!p.buffs.length) this._buffed.delete(id);
      this._refreshMods(p);
    }
  }

  /** Lugar de interés a menos de `r` casillas de `t` (el más cercano), o null. */
  lugarNear(t, r = 3 * RES) {
    const map = this.map;
    const x = map.x(t);
    const y = map.y(t);
    let best = null;
    let bd = r * r;
    for (const l of this.lugares) {
      const d = (l.x - x) * (l.x - x) + (l.y - y) * (l.y - y);
      if (d <= bd) {
        bd = d;
        best = l;
      }
    }
    return best;
  }

  // ------------------------------------------------- puntos en disputa (doc-2.16)

  /** Segundos que le quedan a la ronda de puntos en disputa (o null si no hay ninguna). */
  disputeLeft() {
    return this.dispute ? Math.max(0, Math.ceil((this.dispute.until - this.ticks) / 10)) : null;
  }

  /** ¿Está en disputa ahora el punto `pt`? */
  isDisputed(pt) {
    return !!this.dispute && this.dispute.ids.includes(pt.id);
  }

  /** Los puntos en disputa ahora (vacío si no hay ronda). */
  disputedPoints() {
    const d = this.dispute;
    return d ? this.points.filter((pt) => d.ids.includes(pt.id)) : [];
  }

  /** Lo que toca en `_disputeAt`: resolver la ronda en marcha o abrir otra. */
  _tickDispute() {
    if (this.dispute) {
      this._resolveDispute();
      this._disputeAt = this.ticks + DISPUTA.rest;
      return;
    }
    // Con la tregua, o con la partida ya decidiéndose, no es el momento
    const picks = this.inTruce() || this._disputesOver() ? [] : this._pickDisputes();
    if (!picks.length) {
      this._disputeAt = this.ticks + DISPUTA.retry;
      return;
    }
    // El premio: lo que ingresa en un minuto la nación media (el mismo para quien sea)
    let sum = 0;
    let n = 0;
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p || !p.alive || p.weak) continue;
      sum += p.goldPerTick();
      n++;
    }
    const gold = disputeGold(n ? sum / n : 0, this.rules.priceMult);
    this.dispute = { since: this.ticks, until: this.ticks + DISPUTA.hold, gold, ids: picks.map((pt) => pt.id) };
    this._disputeAt = this.dispute.until;
    // Mientras dura, sin guarnición: se pueden tomar como cualquier otra casilla
    for (const pt of picks) this._garrisonStamp(pt.tile, -1);
    const h = this.human;
    if (!h || !h.alive) return;
    const secs = Math.round(DISPUTA.hold / 10);
    const mine = picks.filter((pt) => this.owner[pt.tile] === h.id);
    if (mine.length) {
      this._emit(`🎯 ${mine[0].name}, que es tuyo, entra en disputa: pierde su guarnición ${secs} s. Si lo conservas, te llevas ${formatNumber(gold)} de oro`, 'warn', { sfx: 'war', point: mine[0].id });
    } else {
      const what = picks.length === 1 ? `${picks[0].name} entra en disputa` : `${picks.length} puntos estratégicos entran en disputa`;
      this._emit(`🎯 ${what}: sin guarnición ${secs} s. Quien tenga cada uno al acabar se lleva ${formatNumber(gold)} de oro`, 'info', { point: picks[0].id });
    }
  }

  /**
   * ¿Se está decidiendo ya la partida? Entonces no se abren más rondas: con
   * alguien en su cuenta atrás o cerca de ella (el 70 % de lo que hace falta
   * para ganar) o con menos del 40 % de las naciones que empezaron.
   */
  _disputesOver() {
    if (this.dominion) return true;
    const top = this.leader();
    if (top && top.tiles >= this.map.landCount * this.rules.winShare * DISPUTA.leaderStop) return true;
    let alive = 0;
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      if (p && p.alive && !p.weak) alive++;
    }
    return alive < this._disputeNations * DISPUTA.aliveStop;
  }

  /**
   * Los puntos que entran en disputa: estratégicos (no capitales), que no lo
   * estuvieran en la ronda anterior y con dos naciones en pie (su dueña y
   * otra que no sea su aliada, o dos cualesquiera si no es de ninguna) a su
   * alrededor. Uno por cada `nationsPer` naciones, con el azar de la partida.
   */
  _pickDisputes() {
    const W = this.map.width;
    const H = this.map.height;
    const nation = (id) => {
      const p = id ? this.players[id] : null;
      return p && p.alive && !p.weak ? id : 0;
    };
    let alive = 0;
    for (let i = 1; i < this.players.length; i++) if (nation(i)) alive++;
    const cands = [];
    for (const pt of this.points) {
      if (pt.kind === 'capital' || this._disputeLast.includes(pt.id)) continue;
      const own = nation(this.owner[pt.tile]);
      let other = 0;
      let contested = false;
      scan: for (const r of DISPUTA.near) {
        for (const [dx, dy] of DISPUTE_DIRS) {
          const x = pt.x + ((dx * r) >> 1);
          const y = pt.y + ((dy * r) >> 1);
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const id = nation(this.owner[y * W + x]);
          if (!id || id === own || (own && this.isAllied(own, id))) continue;
          if (own || (other && other !== id)) {
            contested = true;
            break scan;
          }
          other = id;
        }
      }
      if (contested) cands.push(pt);
    }
    const picks = [];
    for (let k = disputeCount(alive, cands.length); k > 0; k--) picks.push(cands.splice(this.rng.int(0, cands.length - 1), 1)[0]);
    return picks;
  }

  /**
   * Se acaba la cuenta: cada punto recupera su guarnición y la nación que lo
   * tenga en ese momento se lleva el premio, una sola vez (haberlo tomado y
   * perdido por el camino no da nada; las colonias no cobran).
   */
  _resolveDispute() {
    const d = this.dispute;
    this.dispute = null;
    this._disputeLast = d.ids;
    const won = [];
    for (const id of d.ids) {
      const pt = this.points.find((x) => x.id === id);
      if (!pt) continue;
      this._garrisonStamp(pt.tile, 1);
      const o = this.owner[pt.tile];
      const p = o ? this.players[o] : null;
      if (!p || !p.alive || p.weak) continue;
      p.gold += d.gold;
      p.income.conquest += d.gold;
      p.stats.disputes = (p.stats.disputes || 0) + 1;
      this.effects.push({ kind: 'disputa', x: pt.x + 0.5, y: pt.y + 0.5, owner: p.id, gold: d.gold, tick: this.ticks });
      won.push({ pt, p });
    }
    const h = this.human;
    if (!h) return;
    const mine = won.filter((w) => w.p === h);
    if (mine.length) {
      const what = mine.length === 1 ? `${mine[0].pt.name} es tuyo al acabar la disputa` : `Te llevas ${mine.length} puntos en disputa`;
      this._emit(`🎯 ${what}: +${formatNumber(d.gold * mine.length)} de oro`, 'good', { sfx: 'logro', point: mine[0].pt.id });
      return;
    }
    const names = [...new Set(won.map((w) => w.p.name))];
    if (!names.length) {
      this._emit('🎯 Disputa resuelta: nadie se lleva el premio', 'info', { who: [] });
      return;
    }
    const list = names.length > 3 ? `${names.slice(0, 3).join(', ')} y ${names.length - 3} más` : names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : names[0];
    this._emit(`🎯 Disputa resuelta: ${list} ${names.length === 1 ? 'se lleva' : 'se llevan'} el premio (${formatNumber(d.gold)} de oro por punto)`, 'info', { who: won.map((w) => w.p.id) });
  }

  /** Precio de la próxima tecnología de `p` (cada una encarece la siguiente). */
  techCost(p) {
    return Math.round(CONFIG.techBase * CONFIG.techGrowth ** p.techs.size * this.rules.priceMult);
  }

  techTime(p) {
    return CONFIG.techTicks + CONFIG.techTicksPer * p.techs.size;
  }

  startResearch(p, id) {
    if (!this.profile.techs) return false; // perfil sin tecnologías (Clásico)
    const check = techAvailable(p, id);
    if (!check.ok) {
      this._notify(p, check.reason, 'warn');
      return false;
    }
    const cost = this.techCost(p);
    if (p.gold < cost) {
      this._notify(p, `Te faltan ${formatNumber(cost - p.gold)} de oro`, 'warn');
      return false;
    }
    p.gold -= cost;
    p.spent.research += cost;
    p.research = { id, start: this.ticks, end: this.ticks + this.techTime(p) };
    if (p === this.human) this._emit(`🔬 Investigando ${TECHS[id].name} (${Math.round(this.techTime(p) / 10)} s)`, 'info', { feedback: true });
    return true;
  }

  _finishResearch(p) {
    const id = p.research.id;
    p.research = null;
    p.techs.add(id);
    this._refreshMods(p);
    if (p === this.human) this._emit(`🔬 ${TECHS[id].name} investigada: ${TECHS[id].desc}`, 'good', { sfx: 'built' });
  }

  /** Especialización económica: la primera es gratis; cambiarla cuesta oro. */
  setSpec(p, id) {
    if (!this.profile.techs || !Object.hasOwn(SPECS, id) || p.spec === id) return false;
    if (p.spec) {
      const cost = Math.round(CONFIG.specChangeCost * this.rules.priceMult);
      if (p.gold < cost) {
        this._notify(p, `Cambiar de especialización cuesta ${formatNumber(cost)} de oro`, 'warn');
        return false;
      }
      p.gold -= cost;
      p.spent.research += cost;
    }
    p.spec = id;
    this._refreshMods(p);
    if (p === this.human) this._emit(`Especialización: ${SPECS[id].name}`, 'good', { feedback: true });
    return true;
  }

  /** Cambia el reparto entre soldados y trabajadores (de minSoldierShare a 1). */
  setSoldierShare(p, share) {
    if (!Number.isFinite(share)) return;
    p.soldierShare = Math.round(Math.min(1, Math.max(CONFIG.minSoldierShare, share)) * 100) / 100;
  }

  _releaseAll(p) {
    p.fronts.clear();
    const owner = this.owner;
    for (let i = 0; i < owner.length; i++) if (owner[i] === p.id) this.setOwner(i, 0);
  }

  // -------------------------------------------------------------- propiedad

  /**
   * Cambia el dueño de una casilla y mantiene coherentes: recuento de casillas,
   * fronteras, píxeles a repintar y frentes de los ataques activos.
   */
  setOwner(t, newId) {
    const owner = this.owner;
    const oldId = owner[t];
    if (oldId === newId) return;
    const map = this.map;
    owner[t] = newId;
    this.ownerVersion++;
    if (newId && this.scorched[t]) this.scorched[t] = 0; // reconquistada: ya no está arrasada
    if (oldId) {
      // Conquistar casillas no da oro (documento, 04.1): solo eliminar a un rival entero
      const op = this.players[oldId];
      op.tiles--;
      if (op.tiles === 0) op.lastTile = t;
      op.border.delete(t);
      if (newId) op.lastConqueredBy = newId;
    }
    let np = null;
    if (newId) {
      np = this.players[newId];
      np.tiles++;
      if (np.tiles > np.maxTilesReached) np.maxTilesReached = np.tiles;
    }
    // La zona de una capital solo depende de qué casillas de su ventana son
    // de su dueño: se marca si esta lo era o pasa a serlo (ver _zoneStale)
    if (oldId) {
      const oc = this.players[oldId].capital;
      if (oc && oc.zone) this._touchZone(oc.zone, t);
    }
    if (np && np.capital && np.capital.zone) this._touchZone(np.capital.zone, t);
    const building = this.buildingAt.get(t);
    if (building) this._transferBuilding(building, oldId, newId);
    const point = this.pointAt.get(t);
    if (point) this._pointChanged(point, oldId, newId);
    if (this.lugarAt.size) {
      const lg = this.lugarAt.get(t);
      if (lg) this._lugarOwner(lg, newId);
    }
    // Casillas para repintar (solo dibujo). Con tope: con la pestaña oculta
    // nadie las recoge (sala multijugador en segundo plano) y crecían sin fin;
    // pasado el tope, el dibujo lo repinta todo al volver
    const track = this.trackDirty && (this.dirty.length < DIRTY_MAX || ((this.dirtyOverflow = true), false));
    if (track) this.dirty.push(t);
    this._updateBorder(t);

    const nb = NB_SET;
    const c = map.neighbors(t, nb);
    for (let k = 0; k < c; k++) {
      const n = nb[k];
      // Solo puede cambiar la frontera de las vecinas del antiguo o del nuevo
      // dueño (para un tercero, `t` era y sigue siendo ajena)
      const on = owner[n];
      if (on && (on === oldId || on === newId)) this._updateBorder(n);
      if (track) this.dirty.push(n);
    }

    // Las casillas vecinas pueden entrar en el frente de algún ataque del nuevo dueño
    if (np && np.attacks.size) {
      const terrain = map.terrain;
      for (let k = 0; k < c; k++) {
        const n = nb[k];
        if (terrain[n] === 0) continue;
        const o = owner[n];
        if (o === newId) continue;
        const atk = np.attacks.get(o);
        if (atk && !atk.done) this._addCandidate(atk, n);
      }
    }
  }

  _updateBorder(t) {
    const o = this.owner[t];
    if (!o) return;
    const p = this.players[o];
    const nb = NB_BORDER;
    const c = this.map.neighbors(t, nb);
    let border = c < 4;
    for (let k = 0; k < c && !border; k++) if (this.owner[nb[k]] !== o) border = true;
    if (border) p.border.add(t);
    else p.border.delete(t);
  }

  _countOwnedNeighbors(t, id) {
    const nb = NB_COUNT;
    const c = this.map.neighbors(t, nb);
    let n = 0;
    for (let k = 0; k < c; k++) if (this.owner[nb[k]] === id) n++;
    return n;
  }

  /** ¿Comparte `p` frontera terrestre con `targetId` (opcionalmente en una masa de tierra)? */
  hasLandBorder(p, targetId, body = -1) {
    const map = this.map;
    const nb = NB_SCAN;
    for (const t of p.border) {
      if (body >= 0 && map.masaTierra(t) !== body) continue;
      const c = map.neighbors(t, nb);
      for (let k = 0; k < c; k++) {
        const n = nb[k];
        if (map.terrain[n] !== 0 && this.owner[n] === targetId) return true;
      }
    }
    return false;
  }

  /**
   * Resumen de vecinos para la IA: casillas de tierra libre y por nación.
   * Se guarda mientras no cambie ninguna casilla (varios bots preguntan por el
   * mismo líder en el mismo turno); el resultado es idéntico al de recalcularlo.
   */
  neighborSummary(p, maxAge = 0) {
    const v = this.ownerVersion;
    const hit = p._nbSummary;
    // `maxAge` (los bots): vale un resumen de hace unos turnos. Con decenas de
    // naciones en guerra el dueño de alguna casilla cambia en cada turno y la
    // caché estricta casi nunca servía (era una séptima parte de la simulación)
    if (hit && ((hit.version === v && hit.tick === this.ticks) || (maxAge > 0 && this.ticks - hit.tick <= maxAge))) return hit.value;
    const value = this._neighborSummary(p);
    p._nbSummary = { version: v, tick: this.ticks, value };
    return value;
  }

  /**
   * Lo mismo para la interfaz, con su propia caché: lo que mira la pantalla
   * (en momentos distintos en cada navegador) no debe cambiar lo que deciden
   * los bots, o una partida en línea se desincronizaría.
   */
  neighborSummaryView(p) {
    const v = this.ownerVersion;
    const hit = p._nbView;
    if (hit && hit.version === v && hit.tick === this.ticks) return hit.value;
    const value = this._neighborSummary(p);
    p._nbView = { version: v, tick: this.ticks, value };
    return value;
  }

  /** ¿Toca `p` alguna casilla de tierra libre? (sale en cuanto encuentra una) */
  hasWildNeighbor(p) {
    const map = this.map;
    const nb = NB_SCAN;
    for (const t of p.border) {
      const c = map.neighbors(t, nb);
      for (let k = 0; k < c; k++) {
        const n = nb[k];
        if (map.terrain[n] !== 0 && this.owner[n] === 0) return true;
      }
    }
    return false;
  }

  _neighborSummary(p) {
    const map = this.map;
    const nb = NB_SCAN;
    const counts = new Map();
    let wild = 0;
    let coastal = false;
    for (const t of p.border) {
      if (map.coastal[t]) coastal = true;
      const c = map.neighbors(t, nb);
      for (let k = 0; k < c; k++) {
        const n = nb[k];
        if (map.terrain[n] === 0) continue;
        const o = this.owner[n];
        if (o === p.id) continue;
        if (o === 0) wild++;
        else counts.set(o, (counts.get(o) || 0) + 1);
      }
    }
    return { wild, counts, coastal };
  }

  // ---------------------------------------------------------------- acciones

  /** Las acciones de los jugadores se encolan y se aplican al inicio del tick. */
  queueIntent(intent) {
    this.intents.push(intent);
  }

  _applyIntents() {
    const intents = this.intents;
    this.intents = [];
    for (const it of intents) {
      const p = this.players[it.playerId];
      if (!p || !p.alive) continue;
      // Cooperativo: marca en el mapa lo que ordena cada jugador de la nación
      if (it.by !== undefined && (it.type === 'action' || it.type === 'build') && it.tile >= 0 && it.tile < this.map.size) {
        this.effects.push({ kind: 'order', x: this.map.x(it.tile) + 0.5, y: this.map.y(it.tile) + 0.5, by: it.by, owner: p.id, what: it.type === 'build' ? it.kind : 'action', tick: this.ticks });
      } else if (it.by !== undefined && it.type === 'buildBatch' && Array.isArray(it.tiles) && it.tiles[0] >= 0 && it.tiles[0] < this.map.size) {
        // Un lote: la marca, en su primera casilla
        this.effects.push({ kind: 'order', x: this.map.x(it.tiles[0]) + 0.5, y: this.map.y(it.tiles[0]) + 0.5, by: it.by, owner: p.id, what: it.kind, tick: this.ticks });
      }
      if (it.type === 'action') {
        if (this.phase === 'spawn') {
          const check = this.spawnCheck(p, it.tile);
          if (!check.ok || !this.spawnPlayer(p, it.tile)) this._notify(p, `No puedes empezar ahí: ${check.reason || 'prueba en otro sitio'}`, 'warn');
        } else if (this.phase === 'playing') {
          this._handleAttackIntent(p, it.tile, it.ratio);
        }
      } else if (it.type === 'share') {
        this.setSoldierShare(p, it.share);
      } else if (it.type === 'bank') {
        // Reserva del ayuntamiento (banco de tropas): guardar o retirar
        this._bankOrder(p, it);
      } else if (it.type === 'build') {
        if (this.phase !== 'playing') continue;
        const tile = this.snapBuildTile(p, it.kind, it.tile);
        const check = this.canBuild(p, it.kind, tile);
        if (check.ok) this.build(p, it.kind, tile);
        else this._notify(p, check.reason, 'warn');
      } else if (it.type === 'buildBatch' || it.type === 'upgradeBatch') {
        // Construir o mejorar en lote: una orden, revalidada casilla a casilla
        if (this.phase !== 'playing') continue;
        this._batchOrder(p, it);
      } else if (it.type === 'moveCapital') {
        // Mudar el ayuntamiento (doc-2.5)
        if (this.phase !== 'playing') continue;
        const check = this.canMoveCapital(p, it.tile);
        if (check.ok) this.moveCapital(p, it.tile);
        else this._notify(p, check.reason, 'warn');
      } else if (it.type === 'activate') {
        this.activate(p, it.what === 'point' ? 'point' : 'lugar', it.id);
      } else if (it.type === 'cancelAttack') {
        const atk = p.attacks.get(it.targetId);
        if (atk) this.retreat(atk);
      } else if (it.type === 'reinforce') {
        // Otro envío a un ataque por tierra en marcha, con tu % (el «＋» de su tarjeta; F4)
        if (this.phase === 'playing') this.reinforce(p, it.targetId, it.ratio, it.fromBank === true);
      } else if (it.type === 'surrender') {
        // Rendirse vale también durante el despliegue
        this.surrender(p);
      } else if (this.phase !== 'playing') {
        // Durante el despliegue no se investiga, ni se especializa, ni hay diplomacia
        if (it.type !== 'emoji') this._notify(p, 'Espera a que empiece la partida', 'warn');
        continue;
      } else if (it.type === 'research') {
        this.startResearch(p, it.tech);
      } else if (it.type === 'spec') {
        this.setSpec(p, it.spec);
      } else if (it.type === 'proposePact') {
        if (it.on === false) this.breakPact(p, this.players[it.targetId]);
        else this.makeOffer(p, this.players[it.targetId], 'pact');
      } else if (it.type === 'offerPeace') {
        this.makeOffer(p, this.players[it.targetId], 'peace', it.tribute);
      } else if (it.type === 'respondPact' || it.type === 'respondPeace') {
        this.respondOffer(p, this.players[it.fromId], it.type === 'respondPact' ? 'pact' : 'peace', !!it.accept);
      } else if (it.type === 'askHelp') {
        this.askHelp(p);
      } else if (it.type === 'proposeAlliance') {
        this.proposeAlliance(p, this.players[it.targetId]);
      } else if (it.type === 'respondAlliance') {
        this.respondAlliance(p, this.players[it.fromId], it.accept);
      } else if (it.type === 'breakAlliance') {
        this.breakAlliance(p, this.players[it.targetId]);
      } else if (it.type === 'donate') {
        this.donate(p, this.players[it.targetId], it.resource, it.ratio);
      } else if (it.type === 'emoji') {
        this.sendEmoji(p, it.targetId, it.emoji);
      }
    }
  }

  /**
   * Rendirse: la nación se retira en ese turno, como si la eliminaran pero sin
   * botín para nadie. Su tierra queda libre y en la clasificación final queda
   * por detrás de todas las que siguen en pie (y por delante de las que ya
   * cayeron). Es una orden más: igual en todos los ordenadores.
   */
  surrender(p) {
    if (!p || !p.alive) return;
    p.surrendered = true;
    p.lastConqueredBy = 0;
    this._releaseAll(p);
    // Durante el despliegue no hay eliminaciones: se retira aquí mismo
    if (this.phase !== 'playing' && p.alive) {
      p.alive = false;
      p.eliminatedTick = this.ticks;
      p.troops = 0;
      p.workers = 0;
    }
  }

  _handleAttackIntent(p, tile, ratio) {
    const map = this.map;
    if (tile < 0 || tile >= map.size || !map.isLand(tile)) return;
    const targetId = this.owner[tile];
    if (targetId === p.id) return;
    if (this.isAllied(p.id, targetId)) {
      this._notify(p, `${this.players[targetId].name} es tu aliado. Rompe la alianza si quieres atacarle`, 'warn');
      return;
    }
    const troops = Math.floor(p.troops * clamp(ratio, 0, 1));
    if (troops < 1) {
      this._notify(p, 'No tienes tropas suficientes', 'warn');
      return;
    }
    if (this.hasLandBorder(p, targetId, map.masaTierra(tile))) {
      this.launchAttack(p, targetId, troops, { focus: tile });
    } else {
      this.launchBoat(p, tile, troops);
    }
  }

  /**
   * Otro envío al ataque por tierra de `p` contra `targetId` (0: tierra
   * libre) que ya está en marcha, con la parte `ratio` de sus tropas y hacia
   * el mismo sitio. Si se estaba retirando, vuelve al frente.
   */
  reinforce(p, targetId, ratio, fromBank = false) {
    const atk = p.attacks.get(targetId);
    if (!atk || atk.done) return false;
    if (fromBank) return this._reinforceFromBank(p, atk, ratio);
    const troops = Math.floor(p.troops * clamp(Number(ratio) || 0, 0, 1));
    if (troops < 1) {
      this._notify(p, 'No tienes tropas suficientes', 'warn');
      return false;
    }
    return this.launchAttack(p, targetId, troops, { focus: atk.focus ?? -1 });
  }

  /**
   * De la reserva del ayuntamiento al frente (doc-2.14): saca la parte
   * `ratio` de lo guardado y la manda a ese ataque en la misma orden. Son los
   * mismos soldados: salen de la reserva y entran en el frente, ni uno más.
   * Si el envío no sale (una tregua, una alianza recién firmada), vuelven a
   * la reserva.
   */
  _reinforceFromBank(p, atk, ratio) {
    const s = this.bankStatus(p);
    if (!s.canWithdraw) {
      this._notify(p, s.withdrawReason, 'warn');
      return false;
    }
    const q = this.bankWithdraw(p, clamp(Number(ratio) || 0, 0, 1));
    if (q < 1) {
      this._notify(p, 'La reserva no da para un envío con ese porcentaje', 'warn');
      return false;
    }
    if (this.launchAttack(p, atk.targetId, q, { focus: atk.focus ?? -1 })) {
      this._notify(p, `🏰 ${fmtTroops(q)} soldados de la reserva, al frente · quedan ${fmtTroops(p.capital.bank)} guardados`, 'good');
      return true;
    }
    this.bankDeposit(p, 1, q);
    return false;
  }

  /**
   * Lanza (o refuerza) un ataque terrestre. Si el objetivo nos está atacando a
   * la vez, las tropas de ambos ataques se anulan primero.
   */
  launchAttack(p, targetId, troops, { deduct = true, focus = -1 } = {}) {
    if (!p.alive || targetId === p.id) return false;
    const target = targetId ? this.players[targetId] : null;
    if (target && (!target.alive || this.isAllied(p.id, targetId))) return false;
    if (this._truceBlocks(p, target)) return false;
    if (this._ceasefireBlocks(p)) return false;
    if (deduct) troops = Math.min(troops, Math.floor(p.troops));
    if (!(troops >= 1)) return false; // (también si no es un número)

    let atk = p.attacks.get(targetId);
    if (atk && !atk.done && focus >= 0 && focus !== atk.focus) this._refocus(atk, focus);
    // Reforzar un ataque que se estaba retirando lo devuelve al frente
    if (atk && !atk.done) atk.retreatAt = 0;
    if (!atk || atk.done) {
      atk = new Attack(p, targetId, 0);
      atk.annexPhase = (this._attackSeq = (this._attackSeq || 0) + 1) % MECH.annexEvery;
      this._aim(atk, focus);
      this._resumeFront(atk);
      this._initFrontier(atk);
      if (atk.inFrontier.size === 0) return false;
      p.attacks.set(targetId, atk);
      this.attacks.push(atk);
      if (target && target === this.human) this._emit(`⚔ ${p.name} te ataca con ${fmtTroops(troops)} tropas`, 'danger', { sfx: 'war' });
      else if (p === this.human && target) this._emit(`⚔ Atacas a ${target.name} con ${fmtTroops(troops)} tropas`, 'info');
      // Un jugador ataca a una nación de la IA por primera vez: se enfada (con un emoji)
      if (p.isHuman && target && !target.isHuman) {
        target.emoteFoes ??= new Set();
        if (!target.emoteFoes.has(p.id)) {
          target.emoteFoes.add(p.id);
          this._botEmote(target, ['😠', '⚔️', '🔥'], p.id, 0.7);
        }
      }
    }
    if (deduct) p.troops -= troops;

    if (target) {
      const opp = target.attacks.get(p.id);
      if (opp && !opp.done) {
        const c = Math.min(opp.troops, troops);
        opp.troops -= c;
        troops -= c;
      }
    }
    atk.troops += troops;
    if (this.trace && this.trace.wants(p)) {
      if (!atk.traceId) atk.traceId = ++this._traceSeq;
      this.trace.push({ t: 'envio', tick: this.ticks, jugador: p.id, idFrente: atk.traceId, objetivo: targetId, enviadas: troops, restantes: atk.troops });
    }
    return true;
  }

  /**
   * Retoma el frente que dejó el último ataque de este jugador al mismo
   * objetivo (ver Player.fronts): las casillas que siguen siendo frente
   * conservan su turno de llegada. Las nuevas las añade _initFrontier.
   */
  _resumeFront(atk) {
    const A = atk.attacker;
    const memo = A.fronts.get(atk.targetId);
    if (!memo) return;
    A.fronts.delete(atk.targetId);
    const { keys, vals, size } = memo.heap;
    const owner = this.owner;
    const tid = atk.targetId;
    for (let i = 0; i < size; i++) {
      const t = vals[i];
      if (owner[t] !== tid || atk.inFrontier.has(t) || this._countOwnedNeighbors(t, A.id) === 0) continue;
      atk.inFrontier.add(t);
      atk.heap.push(keys[i], t);
    }
    atk.now = memo.now;
  }

  _initFrontier(atk) {
    const map = this.map;
    const nb = NB_SCAN;
    const tid = atk.targetId;
    for (const t of atk.attacker.border) {
      const c = map.neighbors(t, nb);
      for (let k = 0; k < c; k++) {
        const n = nb[k];
        if (map.terrain[n] !== 0 && this.owner[n] === tid && !atk.inFrontier.has(n)) this._addCandidate(atk, n);
      }
    }
  }

  /**
   * Apunta el ataque hacia `tile` (el clic): guarda el centro de la frontera
   * del atacante (el origen del crecimiento) y la dirección hacia el clic.
   * Sin clic (bots), en todas direcciones.
   */
  _aim(atk, tile) {
    atk.focus = tile;
    const map = this.map;
    const W = map.width;
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const t of atk.attacker.border) {
      sx += t % W;
      sy += (t / W) | 0;
      n++;
    }
    if (!n) {
      atk.focus = -1;
      return;
    }
    atk.cx = sx / n;
    atk.cy = sy / n;
    if (tile < 0) return;
    const vx = (tile % W) - atk.cx;
    const vy = ((tile / W) | 0) - atk.cy;
    const len = Math.sqrt(vx * vx + vy * vy);
    if (len < 1) {
      atk.focus = -1; // clic encima: en todas direcciones
      return;
    }
    atk.dx = vx / len;
    atk.dy = vy / len;
  }

  /** Un nuevo clic sobre el mismo objetivo: el frente se reordena hacia ese punto. */
  _refocus(atk, tile) {
    this._aim(atk, tile);
    const old = [...atk.inFrontier];
    atk.inFrontier.clear();
    atk.heap = new MinHeap();
    for (const t of old) this._addCandidate(atk, t);
  }

  /**
   * Mete la casilla `t` en el frente del ataque con su turno de llegada. El
   * frente avanza desde la frontera que haya (no desde el centro del país): a
   * cada casilla le toca cuando le tocó a la vecina por la que se llega más
   * un «paso» que depende del azar, del suelo y de la zona. Así el país crece
   * con el borde irregular, se frena en las montañas y saca lóbulos por donde
   * el terreno es fácil, en vez de dibujar un disco.
   */
  _addCandidate(atk, t) {
    const map = this.map;
    const A = atk.attacker;
    const n = this._countOwnedNeighbors(t, A.id);
    // Ya estaba en el frente: solo cambia algo si ahora tiene otra vecina
    // propia (se le da un turno mejor; el antiguo se descarta al salir)
    const known = atk.inFrontier.has(t);
    if (known && n < 2) return;
    if (!known) atk.inFrontier.add(t);
    // Una casilla ya casi rodeada (3 o 4 vecinas propias) va la primera: así no
    // quedan casillas sueltas sin conquistar dentro o en el borde del país
    if (n >= 3) {
      atk.heap.push(-1e9 + atk.step, t);
      return;
    }
    const x = t % map.width;
    const y = (t / map.width) | 0;
    // Suelo más caro (tierra, roca y nieve): el frente tarda más en entrar
    const soil = MECH.terrain[this.soil[t] || 1].mult / MECH.terrain[1].mult - 1;
    // Hacia un clic, ese lado avanza antes (el de detrás, más despacio)
    let aim = 0;
    if (atk.focus >= 0) {
      const vx = x - atk.cx;
      const vy = y - atk.cy;
      const len = Math.sqrt(vx * vx + vy * vy);
      aim = len > 0 ? 1 - (vx * atk.dx + vy * atk.dy) / len : 0;
    }
    const u = this.rng.float();
    // Azar de cola larga (3m², media 1: casi todas entran pronto y alguna se
    // resiste) que va por grumos de un par de casillas y no casilla a
    // casilla: el borde sale a bocados, no a pelos. Y lóbulos: zonas de unas
    // decenas de casillas por las que esta nación avanza antes o después
    // (cada una las suyas: dos vecinas no dibujan lo mismo)
    const seed = (this.seed + Math.imul(A.id, 7919)) | 0;
    const m = valueNoise(x, y, CONFIG.growGrain, seed + 2) * 0.6 + u * 0.4;
    const lobe = valueNoise(x, y, CONFIG.growLobeCell, seed) * 0.6 + valueNoise(x, y, CONFIG.growLobeCell * 0.4, seed + 1) * 0.4;
    let step;
    if (!atk.targetId) {
      // Tierra libre (cada colonia, con su azar)
      const rough = A.growNoise ?? CONFIG.growRough;
      step = Math.max(0.05, 1 - rough + rough * 3 * m * m) * (1 + (lobe - 0.5) * 2 * CONFIG.growLobes) * (1 + aim * CONFIG.growFocusStretch);
    } else {
      // Contra otro país: lo mismo con menos azar (el frente no se deshilacha)
      // y el clic manda más: ese lado avanza bastante antes
      const rough = CONFIG.growRoughPvp;
      step = (1 - rough + rough * 3 * m * m) * (1 + (lobe - 0.5) * 2 * CONFIG.growLobesPvp) * (1 + aim * CONFIG.growFocusPvp);
    }
    // Con dos vecinas propias se llega «en diagonal»: le toca tras √2 pasos y
    // no tras 2 (si no, el país crecería como un rombo) y los entrantes se cierran
    const key = atk.now + step * (1 + soil * CONFIG.growTerrain) * (n === 2 ? CONFIG.growCorner : 1);
    atk.heap.push(key, t);
  }

  /** Centro aproximado del frente de un ataque (casillas, con decimales). */
  attackFront(atk) {
    const W = this.map.width;
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const t of atk.inFrontier) {
      sx += t % W;
      sy += (t / W) | 0;
      if (++n >= 48) break;
    }
    if (n) return [sx / n + 0.5, sy / n + 0.5];
    const t = atk.attacker.spawnTile;
    return [(t % W) + 0.5, Math.floor(t / W) + 0.5];
  }

  /**
   * Efectos de defensa de una casilla del defensor (multiplican el tiempo y
   * las bajas del atacante): puestos defensivos, pasos de montaña y mejoras.
   */
  defenseMult(target, t) {
    return this.fortMultiplier(target, t) * this.passMultiplier(target, t) * Math.max(0.2, 1 + target.mods.defense);
  }

  /**
   * Fuerza con la que defiende un país. Milicia: con trabajadores, una parte
   * de ellos (militia) también defiende; con oro fijo (sin trabajadores), un
   * +60 % de militia sobre sus tropas (+15 % con Milicia).
   */
  defenders(target) {
    const m = target.mods.militia;
    if (!m) return target.troops;
    return target.economy === 'workers' ? target.troops + target.workers * m : target.troops * (1 + 0.6 * m);
  }

  /**
   * Lo que cuesta conquistar la casilla `t` (documento, sección 05) con un
   * ataque de `troops` tropas y un frente de `front` casillas:
   * - tierra sin dueño: tiempo clamp(2000 × coste / tropas, 5, 100) y bajas
   *   magnitud / 5 (16, 20 o 24 según el terreno);
   * - otro país: fracción de tick speedCost × coste × multiplicadores / frente,
   *   bajas del atacante magnitud × … y del defensor sus tropas / casillas.
   * `time` se descuenta del presupuesto del ataque.
   */
  /** Ritmo de una colonia que ya es mayor que el 80 % de la nación media: (80 % media / casillas)², mínimo 0,15. */
  _colonyBrake(p) {
    const ref = this.nationAvgTiles * MECH.colonyBrakeAt;
    if (!ref || p.tiles <= ref) return 1;
    const r = ref / p.tiles;
    return Math.max(MECH.colonyBrakeMin, r * r);
  }

  conquestCost(t, target, troops, front, attacker = null) {
    const T = MECH.terrain[this.soil[t] || 1];
    const speed = Math.max(0.2, 1 + (attacker ? attacker.mods.attackSpeed : 0));
    const lossMul = Math.max(0.3, 1 + (attacker ? attacker.mods.attackCost : 0));
    if (!target) {
      // Las colonias ocupan tierra libre más rápido y con menos bajas
      // Las colonias, a su ritmo propio y sin depender de cuántas tropas mandan
      // (como una nación con un envío normal, × su ritmo de 0,8 a 1,3)
      // (doc-1.9) y frenan al pasar del 80 % de la nación media, para que no
      // encabecen la clasificación
      const colony = attacker && attacker.weak;
      // A superficie (GRID): el presupuesto ya crece con el ancho del frente
      // (× GRID), así que cada casilla cuesta ÷ GRID de tiempo y ÷ GRID2 de bajas
      const time = colony
        ? neutralTimeCost(T.tileCost, Math.max(troops, MECH.colonyRefTroops)) / speed / MECH.colonyNeutralSpeed / (attacker.pace || 1) / this._colonyBrake(attacker)
        : neutralTimeCost(T.tileCost, troops) / speed;
      const gar = this.garrison[t] ? POI.garrisonMult : 1;
      return { time: (time * gar) / GRID, loss: (((T.mag / MECH.neutralLossDiv) * lossMul * (colony ? MECH.colonyNeutralLoss : 1)) * gar) / GRID2, defLoss: 0 };
    }
    const mult = this.defenseMult(target, t) * (this.garrison[t] ? POI.garrisonMult : 1);
    // Densidad del defensor por casilla calibrada; tiempo y bajas por casilla
    // pasadas a superficie (como en tierra libre)
    const c = pvpTile(this.defenders(target), troops, target.tiles / GRID2, front / GRID, {
      traitor: this.isTraitor(target),
      bigAttacker: bigEmpireBonus(attacker, this),
      bigDefender: bigEmpireBonus(target, this),
    });
    return { time: (c.perFront * T.tileCost * mult) / speed / GRID2, loss: (T.mag * c.attackerLossPerMag * mult * lossMul) / GRID2, defLoss: c.defenderLoss / GRID2 };
  }

  /** Multiplicador defensivo si `t` está en el radio de una fortaleza del defensor. */
  fortMultiplier(defender, t) {
    // Murallas de la capital (doc-1.6)
    let best = this.wallMultiplier(defender, t);
    if (!defender.forts.size) return best;
    const map = this.map;
    const x = map.x(t);
    const y = map.y(t);
    // (rendimiento, doc-2.4: con el radio más grande posible se descartan
    // los lejanos sin buscar su nivel; mismo resultado)
    const rMax = this.fortRadius(CONFIG.maxLevel) * (1 + defender.mods.fortRadius);
    const rMax2 = rMax * rMax;
    for (const f of defender.forts) {
      const dx = map.x(f) - x;
      const dy = map.y(f) - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > rMax2) continue;
      const lvl = this.buildingAt.get(f)?.level || 1;
      const r = this.fortRadius(lvl) * (1 + defender.mods.fortRadius);
      if (d2 <= r * r) best = Math.max(best, CONFIG.fortDefenseMult + CONFIG.fortMultPerLevel * (lvl - 1));
    }
    return best;
  }

  /** Punto estratégico a menos de `r` casillas de `t` (el más cercano), o null. */
  pointNear(t, r = 3 * RES) {
    const map = this.map;
    const x = map.x(t);
    const y = map.y(t);
    let best = null;
    let bd = r * r;
    for (const pt of this.points) {
      const d = (pt.x - x) ** 2 + (pt.y - y) ** 2;
      if (d <= bd) {
        bd = d;
        best = pt;
      }
    }
    return best;
  }

  /**
   * Estimación (aproximada) de un ataque de `p` con `troops` contra `targetId`:
   * casillas que puede ganar (en llanura, con las bajas del documento) y
   * riesgo. No cuenta puestos defensivos ni pasos (por eso se avisa de que es
   * incierta si los tiene).
   */
  estimateAttack(p, targetId, troops) {
    const target = targetId ? this.players[targetId] : null;
    const lossMul = Math.max(0.3, 1 + p.mods.attackCost);
    const plain = MECH.terrain[1];
    let perTile;
    if (!target) perTile = ((plain.mag / MECH.neutralLossDiv) * lossMul * (p.weak ? MECH.colonyNeutralLoss : 1)) / GRID2;
    else {
      const c = pvpTile(this.defenders(target), troops, target.tiles / GRID2, 1, { traitor: this.isTraitor(target) });
      perTile = (plain.mag * c.attackerLossPerMag * Math.max(0.2, 1 + target.mods.defense) * lossMul) / GRID2;
    }
    let tiles = Math.floor(troops / Math.max(0.01, perTile));
    if (target) tiles = Math.min(tiles, target.tiles);
    const ratio = target ? troops / Math.max(1, target.troops) : Infinity;
    const risk = !target || ratio > 1.5 ? 'bajo' : ratio > 0.7 ? 'medio' : 'alto';
    return { tiles, risk, uncertain: !!(target && (target.forts.size || target.passes)) };
  }

  /**
   * Desglose de la defensa de `target` en la casilla `t` (DEV04), con los
   * mismos multiplicadores que usa el combate: `mult` es exactamente
   * defenseMult(target, t). `parts`: [{ label, mult }] de lo que aplica
   * (murallas o afueras de la capital, puesto defensivo, paso de montaña,
   * bonificaciones de defensa); `terrain`: el terreno de la casilla y su coste
   * frente a la llanura (tiempo y bajas).
   */
  defenseBreakdown(target, t) {
    const map = this.map;
    const parts = [];
    if (target) {
      const wall = this.wallMultiplier(target, t);
      const fort = this.fortMultiplier(target, t);
      const zone = this.capitalZone(target, t);
      if (fort > wall) parts.push({ label: 'puesto defensivo', mult: fort });
      else if (wall > 1) parts.push({ label: zone === 2 ? 'murallas de la capital' : 'afueras de la capital', mult: wall });
      const pass = this.passMultiplier(target, t);
      if (pass > 1) parts.push({ label: 'paso de montaña', mult: pass });
      const mods = Math.max(0.2, 1 + target.mods.defense);
      if (mods !== 1) parts.push({ label: mods > 1 ? 'bonificaciones de defensa' : 'defensa reducida', mult: mods });
    }
    if (this.garrison[t]) parts.push({ label: 'guarnición', mult: POI.garrisonMult });
    const kind = this.soil[t] || 1;
    const T = MECH.terrain[kind];
    const base = MECH.terrain[2]; // tierra = ×1
    return {
      mult: (target ? this.defenseMult(target, t) : 1) * (this.garrison[t] ? POI.garrisonMult : 1),
      parts,
      terrain: { kind, cost: T.tileCost / base.tileCost, loss: T.mag / base.mag },
    };
  }

  /**
   * Previsión de una orden de ataque de `p` sobre la casilla `tile` con
   * `troops` soldados (DEV04). Separa tres cosas:
   *  - el envío: `send` (lo que se descuenta al ejecutar) y `reserve` (lo que
   *    te queda en casa);
   *  - la previsión de conquista: `tiles` (aproximada, en llanura) y `risk`;
   *  - tu exposición: `incoming` (tropas que te atacan ahora) y `exposure`
   *    ('baja' | 'media' | 'alta') de tu reserva frente a eso.
   * Y los modificadores reales del objetivo en esa casilla (`defense`).
   */
  attackPreview(p, tile, troops) {
    const targetId = tile >= 0 ? this.owner[tile] : 0;
    const send = Math.max(0, Math.min(Math.floor(troops), Math.floor(p.troops)));
    const reserve = Math.max(0, p.troops - send);
    let incoming = 0;
    let attackers = 0;
    for (const q of this.players) {
      if (!q || q === p || !q.alive) continue;
      const a = q.attacks.get(p.id);
      if (a && a.troops > 0) {
        incoming += a.troops;
        attackers++;
      }
    }
    const exposure = !incoming ? 'baja' : incoming > reserve ? 'alta' : incoming > reserve * 0.5 ? 'media' : 'baja';
    const est = this.estimateAttack(p, targetId, send);
    return {
      targetId,
      send,
      reserve,
      incoming,
      attackers,
      exposure,
      // (doc-2.9) El oro que te llevarías si la eliminas (una parte del suyo)
      loot: targetId && this.players[targetId] ? Math.floor(Math.max(0, this.players[targetId].gold) * CONFIG.lootShare) : 0,
      tiles: est.tiles,
      risk: est.risk,
      uncertain: est.uncertain,
      defense: tile >= 0 ? this.defenseBreakdown(targetId ? this.players[targetId] : null, tile) : null,
    };
  }

  /** Pasos de montaña de `defender`: cuesta más conquistar a su alrededor. */
  passMultiplier(defender, t) {
    if (!defender.passes) return 1;
    // Solo los pasos, en el mismo orden (la clase de un punto no cambia y solo
    // se añaden): se mira en cada coste de conquista de un defensor con pasos
    // y recorrer todos los puntos del mapa era parte visible del turno
    let pasos = this._passPts;
    if (!pasos || this._passPtsN !== this.points.length) {
      pasos = this._passPts = this.points.filter((pt) => pt.kind === 'paso');
      this._passPtsN = this.points.length;
    }
    const map = this.map;
    const x = map.x(t);
    const y = map.y(t);
    const R2 = POI.passRadius * POI.passRadius;
    const id = defender.id;
    const owner = this.owner;
    for (let i = 0; i < pasos.length; i++) {
      const pt = pasos[i];
      if (owner[pt.tile] !== id || pt.active !== id) continue;
      const dx = pt.x - x;
      const dy = pt.y - y;
      if (dx * dx + dy * dy <= R2) return POI.passDefense;
    }
    return 1;
  }

  /** Radio de una fortaleza de nivel `lvl`. */
  fortRadius(lvl = 1) {
    return CONFIG.fortRadius + CONFIG.fortRadiusPerLevel * (lvl - 1);
  }

  /** Alcance de los raíles de una fábrica de nivel `lvl`. */
  railRange(lvl = 1) {
    return CONFIG.railRange + CONFIG.railRangePerLevel * (lvl - 1);
  }

  /**
   * Vías que tendería una fábrica `f` ({ id, tile, level, owner }): a la vez,
   * con todas las estaciones a su alcance en la misma masa de tierra
   * (ciudades, puertos, fábricas y capitales, de quien sean; como
   * mucho CONFIG.railMaxPerFactory, las más cercanas) y, si está encima o al
   * lado de una vía que ya existe, se engancha a ella: usa ese mismo trazado
   * hasta sus dos extremos, estén a la distancia que estén. Devuelve
   * [{ station, corner: [x, y] | null, len, join }].
   */
  railLinks(f) {
    const map = this.map;
    const R = this.railRange(f.level || 1) * (1 + (this.players[f.owner]?.mods.railRange || 0));
    const fx = map.x(f.tile);
    const fy = map.y(f.tile);
    const body = map.masaTierra(f.tile);
    const cands = [];
    for (const s of this.buildings) {
      if (s === f || s.tile === f.tile || !RAIL_STATIONS.has(s.kind) || !s.level || map.masaTierra(s.tile) !== body) continue;
      const d = Math.abs(map.x(s.tile) - fx) + Math.abs(map.y(s.tile) - fy);
      if (d <= R) cands.push([d, s]);
    }
    cands.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
    const out = new Map(); // estación → enlace
    for (let k = 0; k < cands.length && out.size < CONFIG.railMaxPerFactory; k++) {
      const [d, s] = cands[k];
      out.set(s, { station: s, corner: null, len: d, join: false });
    }
    // Enganche a las vías por las que pasa (o casi)
    for (const r of this.rails) {
      if (r.factory === f || r.station === f || r.factory.tile === f.tile || r.station.tile === f.tile) continue;
      const on = this._onRail(r, fx, fy, CONFIG.railJoinDist);
      if (!on) continue;
      const a = [map.x(r.factory.tile), map.y(r.factory.tile)];
      const b = [map.x(r.station.tile), map.y(r.station.tile)];
      const c = [r.cx, r.cy];
      // Por el tramo en el que está, recto hasta su extremo; hacia el otro, por la esquina de la vía
      const along = (p, q) => (Math.abs(p[1] - q[1]) <= Math.abs(p[0] - q[0]) ? [fx, p[1]] : [p[0], fy]);
      const near = on === 1 ? a : b;
      const far = on === 1 ? b : a;
      const nearSt = on === 1 ? r.factory : r.station;
      const farSt = on === 1 ? r.station : r.factory;
      const c1 = along(near, c);
      const pathLen = (corner, end) => Math.abs(corner[0] - fx) + Math.abs(corner[1] - fy) + Math.abs(end[0] - corner[0]) + Math.abs(end[1] - corner[1]);
      // (el enganche manda sobre una vía propia a la misma estación: usa la que ya hay)
      if (!out.get(nearSt)?.join) out.set(nearSt, { station: nearSt, corner: c1, len: Math.max(1, pathLen(c1, near)), join: true });
      if (!out.get(farSt)?.join) out.set(farSt, { station: farSt, corner: c, len: Math.max(1, pathLen(c, far)), join: true });
    }
    // Como mucho CONFIG.railMaxPerFactory conexiones (doc-2.4), las más cortas
    const links = [...out.values()];
    if (links.length <= CONFIG.railMaxPerFactory) return links;
    links.sort((x, y) => x.len - y.len || x.station.id - y.station.id);
    return links.slice(0, CONFIG.railMaxPerFactory);
  }

  /**
   * ¿Pasa la vía `r` a menos de `tol` casillas de (x, y)? 1 si es por el
   * primer tramo (de la fábrica a la esquina), 2 si por el segundo, 0 si no.
   */
  _onRail(r, x, y, tol) {
    const map = this.map;
    const ax = map.x(r.factory.tile);
    const ay = map.y(r.factory.tile);
    const bx = map.x(r.station.tile);
    const by = map.y(r.station.tile);
    const seg = (x0, y0, x1, y1) => {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L)) : 0;
      const ex = x0 + dx * t - x;
      const ey = y0 + dy * t - y;
      return ex * ex + ey * ey;
    };
    const t2 = tol * tol;
    if (seg(ax, ay, r.cx, r.cy) <= t2) return 1;
    if (seg(r.cx, r.cy, bx, by) <= t2) return 2;
    return 0;
  }

  /**
   * Ticks hasta el próximo tren de la vía `r`: más trenes cuantas más
   * fábricas terminadas tenga su dueño y cuanto más nivel tenga la fábrica.
   */
  _trainGap(r) {
    const f = r.factory;
    const owner = this.players[f.owner];
    const n = owner ? owner.active.factory || 1 : 1;
    const boost = Math.min(CONFIG.trainBoostMax, 1 + CONFIG.trainFactoryBoost * (n - 1) + CONFIG.trainLevelBoost * ((f.level || 1) - 1));
    return Math.max(CONFIG.trainEveryFloor, Math.round(this.rng.int(CONFIG.trainEveryMin, CONFIG.trainEveryMax) / boost));
  }

  /**
   * Red de vías: cada fábrica terminada tiende a la vez todas sus vías (ver
   * railLinks). Las vías van en ángulo recto (un tramo en horizontal y otro
   * en vertical, por donde cruzan menos agua) y el alcance se mide en ese
   * recorrido; las que se enganchan a una vía existente siguen su trazado.
   * Las vías que siguen existiendo conservan sus trenes; una nueva saca el
   * primero enseguida.
   */
  _updateRailNetwork() {
    const keep = new Map();
    const list = [];
    for (const f of this.buildings) {
      if (f.kind !== 'factory' || !f.level) continue;
      for (const link of this.railLinks(f)) {
        const s = link.station;
        // Entre dos fábricas, una sola vía (la clave no depende del orden)
        const key = s.kind === 'factory' ? `${Math.min(f.id, s.id)}:${Math.max(f.id, s.id)}` : `${f.id}:${s.id}`;
        if (keep.has(key)) continue;
        let r = this._railMap.get(key);
        if (!r) {
          const corner = link.corner || this._railCorner(f.tile, s.tile);
          if (!corner) continue; // demasiada agua en medio
          r = {
            key,
            factory: f,
            station: s,
            cx: corner[0],
            cy: corner[1],
            len: Math.max(1, link.len),
            join: link.join,
            nextTrain: this.ticks + this.rng.int(10, 40),
          };
        }
        keep.set(key, r);
        list.push(r);
      }
    }
    if (this.trains.length) this.trains = this.trains.filter((t) => keep.has(t.rail.key));
    this._railMap = keep;
    this.rails = list;
  }

  /**
   * Esquina de una vía en ángulo recto de `a` a `b`: primero en horizontal
   * ([xb, ya]) o primero en vertical ([xa, yb]), la que cruce menos agua.
   * null si las dos cruzan más de CONFIG.railMaxWater casillas de agua.
   */
  _railCorner(a, b) {
    const map = this.map;
    const W = map.width;
    const t = map.terrain;
    const xa = map.x(a);
    const ya = map.y(a);
    const xb = map.x(b);
    const yb = map.y(b);
    const wetRow = (y, x0, x1) => {
      let n = 0;
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (t[y * W + x] === 0) n++;
      return n;
    };
    const wetCol = (x, y0, y1) => {
      let n = 0;
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) if (t[y * W + x] === 0) n++;
      return n;
    };
    const h = wetRow(ya, xa, xb) + wetCol(xb, ya, yb);
    const v = wetCol(xa, ya, yb) + wetRow(yb, xa, xb);
    if (Math.min(h, v) > CONFIG.railMaxWater) return null;
    return h <= v ? [xb, ya] : [xa, yb];
  }

  /** Punto de la vía `r` a `pos` casillas de la fábrica: [x, y, ángulo] (centros de casilla). */
  railPoint(r, pos) {
    const map = this.map;
    const fx = map.x(r.factory.tile);
    const fy = map.y(r.factory.tile);
    const sx = map.x(r.station.tile);
    const sy = map.y(r.station.tile);
    const first = Math.abs(r.cx - fx) + Math.abs(r.cy - fy);
    if (pos <= first) {
      const k = first ? pos / first : 0;
      return [fx + (r.cx - fx) * k + 0.5, fy + (r.cy - fy) * k + 0.5, Math.atan2(r.cy - fy, r.cx - fx)];
    }
    const second = Math.abs(sx - r.cx) + Math.abs(sy - r.cy);
    const k = second ? Math.min(1, (pos - first) / second) : 1;
    return [r.cx + (sx - r.cx) * k + 0.5, r.cy + (sy - r.cy) * k + 0.5, Math.atan2(sy - r.cy, sx - r.cx)];
  }

  /**
   * Salen trenes, avanzan y pagan al llegar a cada extremo (ida a la estación
   * y vuelta). doc-2.18: la siguiente salida de una vía no espera a que vuelva
   * el tren (van más despacio, `trainSpeed`); se cuenta como antes, un viaje
   * de ida y vuelta al paso `trainPace` más la pausa, así que cada vía da los
   * mismos pagos por minuto.
   */
  _updateTrains() {
    if (this.ticks % CONFIG.railRefresh === 0) this._updateRailNetwork();
    for (const r of this.rails) {
      if (this.ticks < r.nextTrain) continue;
      this.trains.push({ id: this._nextTrainId++, rail: r, pos: 0, dir: 1 });
      r.nextTrain = this.ticks + 2 * Math.ceil(r.len / CONFIG.trainPace) - 1 + this._trainGap(r);
    }
    if (!this.trains.length) return;
    let done = false;
    for (const t of this.trains) {
      const r = t.rail;
      t.pos += CONFIG.trainSpeed * t.dir;
      if (t.dir > 0 && t.pos >= r.len) {
        t.pos = r.len;
        t.dir = -1;
        this._trainArrive(r, r.station);
      } else if (t.dir < 0 && t.pos <= 0) {
        t.pos = 0;
        t.done = true;
        done = true;
        this._trainArrive(r, r.factory);
      }
    }
    if (done) this.trains = this.trains.filter((t) => !t.done);
  }

  /** Oro de un tren que llega a `at` (la estación o, a la vuelta, su fábrica): para el dueño de la fábrica. */
  _trainArrive(r, at) {
    const f = r.factory;
    const s = r.station;
    // Si alguno de los dos edificios ya no existe, el raíl caerá en el próximo recálculo
    if (this.buildingAt.get(f.tile) !== f || this.buildingAt.get(s.tile) !== s) return;
    // Documento (04.4): oro al llegar a cada estación según la relación entre
    // el dueño del tren y el de la estación (propia 10k, neutral 10k, aliada
    // 35k, enemiga 0)
    const owner = this.players[f.owner];
    if (!owner || !owner.alive) return;
    const stationOwner = this.players[at.owner];
    const rel = at.owner === f.owner ? 'self' : this.isAllied(f.owner, at.owner) ? 'ally' : stationOwner && this.atWar(owner, stationOwner) ? 'enemy' : 'neutral';
    const value = MECH.trainRewards[rel];
    if (!value) return;
    // Comercio (tecnología, puertos clave, infraestructura) y, al ser el tren
    // de una fábrica, también la especialización Industria
    // doc-2.4: con muchas fábricas, cada tren rinde menos
    const nf = owner.active.factory || 1;
    const earned = (value * owner.goldMult * (1 + owner.mods.trade + owner.mods.factoryBonus)) / (1 + CONFIG.trainDiminish * (nf - 1));
    owner.gold += earned;
    owner.income.trade += earned;
    owner.stats.trainGold = (owner.stats.trainGold || 0) + earned;
    const map = this.map;
    this.effects.push({ kind: 'train', x: map.x(at.tile) + 0.5, y: map.y(at.tile) + 0.5, gold: earned, owner: f.owner, other: s.owner, tick: this.ticks });
  }

  /**
   * Oro de mercantes para el humano (doc-2.4): antes un aviso por cada barco
   * que llegaba (con su sonido), y con muchos puertos llenaban la lista. Ahora
   * se suma y sale un solo aviso por minuto (_flushTradeNote).
   */
  _noteTrade(gold) {
    this._tradeNote = (this._tradeNote || 0) + gold;
    this._tradeNoteN = (this._tradeNoteN || 0) + 1;
  }

  _flushTradeNote() {
    if (!this._tradeNoteN) return;
    const n = this._tradeNoteN;
    this._emit(`⚓ Comercio: ${n === 1 ? 'un mercante' : `${n} mercantes`} en el último minuto, +${formatNumber(this._tradeNote)} de oro`, 'good');
    this._tradeNote = 0;
    this._tradeNoteN = 0;
  }

  /** Radio de intercepción de unos antimisiles de nivel `lvl`. */
  /** Interceptores por salva de una batería (o del escudo de una capital). */
  samShots(b) {
    if (b.kind === 'capital') return CONFIG.capitalSamShots + capitalPerks(b.up || 0).shield;
    return CONFIG.samShots + CONFIG.samShotsPerLevel * (b.level - 1);
  }

  /** Probabilidad de derribar un misil con cada disparo. */
  samHitChance(b, owner) {
    const base = b.kind === 'capital' ? CONFIG.capitalSamHit : CONFIG.samHitChance + CONFIG.samHitPerLevel * (b.level - 1);
    return Math.min(CONFIG.samHitMax, base + (owner?.mods.samHit || 0));
  }

  samRange(lvl = 1) {
    return CONFIG.samRange + CONFIG.samRangePerLevel * (lvl - 1);
  }

  /**
   * Un tick de un ataque (documento, 05). El presupuesto del tick es 2 ×
   * longitud del frente contra tierra libre y 1 tick contra otro país; cada
   * casilla del frente (en el orden del montículo) se conquista si el
   * presupuesto acumulado alcanza su coste de tiempo, pagando sus bajas.
   */
  _processAttack(atk) {
    if (atk.done) return;
    const A = atk.attacker;
    const tid = atk.targetId;
    const target = tid ? this.players[tid] : null;
    // Retirada: las tropas no avanzan y vuelven a los 20 ticks
    if (atk.retreatAt) {
      if (this.ticks >= atk.retreatAt || !A.alive) this._endAttack(atk, this.retreatOutcome(atk).ratio);
      return;
    }
    if (!A.alive || (target && !target.alive) || atk.troops < 1 || atk.inFrontier.size === 0) {
      this._endAttack(atk);
      return;
    }
    // (doc-2.17) Alto el fuego: el frente no avanza ni acumula presupuesto (las retiradas sí se cumplen, arriba)
    if (this._ceasefire) return;
    atk.step++;
    const front = atk.inFrontier.size;
    const traced = this.trace && atk.traceId ? { troops: atk.troops, tiles: A.tiles } : null;
    // Ritmo del perfil de reglas: × paceNeutral / × pacePvp (ver PROFILES)
    // (growPace: un frente irregular es más largo que uno liso; se compensa en
    // la apertura para que el reparto vaya al ritmo de antes. Pasada la
    // apertura, la compensación se retira poco a poco: los frentes, ya
    // encajados entre países, no son tan irregulares y la partida se alargaba)
    let pace = 1;
    if (!target) {
      const base = A.weak ? CONFIG.growPaceColony : CONFIG.growPace;
      const since = this.ticks - CONFIG.spawnTicks;
      const ramp = clamp((since - CONFIG.growPaceRampFrom) / (CONFIG.growPaceRampTo - CONFIG.growPaceRampFrom), 0, 1);
      pace = base + (1 - base) * ramp;
    }
    let pvp = 0;
    if (target) {
      const late = clamp((this.ticks - CONFIG.spawnTicks - CONFIG.pvpRampFrom) / (CONFIG.pvpRampTo - CONFIG.pvpRampFrom), 0, 1);
      pvp = this.profile.pacePvp * (1 + CONFIG.pvpLateBoost * late);
    }
    atk.budget += target ? pvp : MECH.neutralBudgetPerFront * front * this.profile.paceNeutral * pace;

    const owner = this.owner;
    const aid = A.id;
    const heap = atk.heap;
    // Capital con tropas en el banco (doc-2.2): sus casillas no se pueden
    // tomar hasta vaciarlo; el frente que llega a su zona la asedia
    const cap = target && target.capital && target.capital.bank >= 1 && target.capital.zone ? target.capital : null;
    const held = cap ? (this._heldTmp ??= []) : null;
    if (held) held.length = 0;
    let sieged = false;
    while (heap.size > 0) {
      const t = heap.peek();
      if (owner[t] !== tid || this._countOwnedNeighbors(t, aid) === 0) {
        heap.pop();
        atk.inFrontier.delete(t);
        continue;
      }
      if (cap && cap.bank >= 1 && this.capitalZone(target, t)) {
        // Se aparta (sigue en el frente) y, una vez por turno, se asedia el banco
        held.push(heap.keys[0], t);
        heap.pop();
        if (!sieged) {
          sieged = true;
          this._siegeBank(atk, target, cap, t);
          if (atk.troops < 1) break;
        }
        continue;
      }
      const c = this.conquestCost(t, target, atk.troops, front, A);
      if (atk.budget < c.time) break;
      if (atk.troops < c.loss) {
        // La ofensiva se agota contra esta casilla
        atk.troops = 0;
        break;
      }
      // El turno de llegada de esta casilla es la base de las que destapa
      if (heap.keys[0] > atk.now) atk.now = heap.keys[0];
      heap.pop();
      atk.inFrontier.delete(t);
      atk.budget -= c.time;
      atk.troops -= c.loss;
      if (target) target.troops = Math.max(0, target.troops - c.defLoss);
      this.setOwner(t, aid);
      atk.won++;
      atk.annexQ.push(t);
    }
    if (held) for (let i = 0; i < held.length; i += 2) heap.push(held[i], held[i + 1]);
    // Cercos: cada MECH.annexEvery turnos (en su turno) o al acabar el ataque
    if ((this.ticks + atk.annexPhase) % MECH.annexEvery === 0) this._flushAnnex(atk);
    if (traced) {
      this.trace.push({ t: 'frente', tick: this.ticks, jugador: aid, idFrente: atk.traceId, objetivo: tid, ancho: front, presupuesto: atk.budget, ganadas: A.tiles - traced.tiles, bajas: traced.troops - atk.troops, restantes: atk.troops });
    }
    if (atk.inFrontier.size === 0 || atk.troops < 1) this._endAttack(atk);
  }

  /**
   * Lo que devuelve una retirada si se completara ahora (documento, 05.3): a
   * los retreatTicks turnos vuelven las tropas que siguen en el frente; contra
   * un país vivo se pierde retreatPenalty, contra tierra libre (o un rival ya
   * eliminado) no se pierde nada. Lo usan el motor, el aviso y la tarjeta.
   */
  retreatOutcome(atk) {
    const target = atk.targetId ? this.players[atk.targetId] : null;
    const ratio = target && target.alive ? 1 - MECH.retreatPenalty : 1;
    const troops = Math.max(0, atk.troops);
    const ticksLeft = atk.retreatAt ? Math.max(0, atk.retreatAt - this.ticks) : MECH.retreatTicks;
    return { ratio, troops, refund: troops * ratio, lost: troops * (1 - ratio), ticksLeft, seconds: (ticksLeft * TICK_MS) / 1000 };
  }

  /**
   * Retirada: se hace efectiva a los retreatTicks turnos. Una segunda orden
   * mientras se resuelve no hace nada (un solo reembolso); un refuerzo antes
   * del plazo la cancela y el frente sigue (launchAttack).
   */
  retreat(atk) {
    if (atk.done || atk.retreatAt) return false;
    atk.retreatAt = this.ticks + MECH.retreatTicks;
    const A = atk.attacker;
    if (A === this.human) {
      const o = this.retreatOutcome(atk);
      const secs = o.seconds.toLocaleString('es-ES', { maximumFractionDigits: 1 });
      this._emit(
        o.ratio < 1
          ? `Retirada en ${secs} s: vuelven ~${fmtTroops(o.refund)} de ${fmtTroops(o.troops)} (se pierde el ${Math.round(MECH.retreatPenalty * 100)} %)`
          : `Retirada en ${secs} s: vuelven las ${fmtTroops(o.troops)} tropas`,
        'info',
        { feedback: true },
      );
    }
    return true;
  }

  /**
   * Comprueba los cercos de lo que conquistó `atk` desde la última vez. Las
   * casillas interiores del frente no tienen vecinas libres: en la práctica
   * solo se mira el borde exterior, una vez, en vez de capa a capa.
   */
  _flushAnnex(atk) {
    const q = atk.annexQ;
    if (!q || !q.length) return;
    // Las bolsas «demasiado grandes para una colonia» (ver _tryAnnex) se
    // marcan solo para una comprobación: fuera las de la anterior
    const fail = this._annexFail;
    for (const t of this._annexBigs) if (fail[t] === ANNEX_BIG) fail[t] = 0;
    this._annexBigs.length = 0;
    const aid = atk.attacker.id;
    const owner = this.owner;
    for (let i = 0; i < q.length; i++) {
      if (owner[q[i]] === aid) this._annexAround(q[i], aid, atk.targetId);
    }
    q.length = 0;
  }

  /**
   * Cerco (documento, 05.3): tras conquistar `t`, las bolsas vecinas de
   * tierra sin dueño o del defensor que han quedado rodeadas por el atacante,
   * sin costa (y no muy grandes), pasan a ser suyas al momento y sin bajas.
   */
  _annexAround(t, aid, tid) {
    if (this._annexBudget <= 0) return;
    const map = this.map;
    const nb = (this._annexNb ??= new Int32Array(4));
    const c = map.neighbors(t, nb);
    for (let k = 0; k < c; k++) {
      const n = nb[k];
      const o = this.owner[n];
      if (o === aid || map.terrain[n] === 0 || (o !== tid && o !== 0)) continue;
      const f = this._annexFail[n];
      if (f === ANNEX_BIG || f === this._annexNow()) continue;
      this._tryAnnex(n, aid);
      if (this._annexBudget <= 0) return;
    }
  }

  /**
   * Código de este turno en _annexFail. Cambia con el turno, así que las marcas
   * de los anteriores dejan de valer solas; al acabarse los códigos (cada 254
   * turnos con cercos), se vacía la tabla.
   */
  _annexNow() {
    if (this._annexTick !== this.ticks) {
      this._annexTick = this.ticks;
      if (++this._annexCode >= ANNEX_BIG) {
        this._annexFail.fill(0);
        this._annexCode = 1;
      }
    }
    return this._annexCode;
  }

  /** ¿Es la bolsa de `start` una zona cercada por `aid`? Si lo es, la anexiona. */
  _tryAnnex(start, aid) {
    const map = this.map;
    const owner = this.owner;
    const terrain = map.terrain;
    const river = map.river;
    const o = owner[start];
    const stamp = this._nextStamp();
    const seen = this._stampArr;
    const queue = this._queue;
    const fail = this._annexFail;
    const now = this._annexNow();
    const nb = (this._annexNb2 ??= new Int32Array(4));
    const max = this.players[aid].weak ? ANNEX_MAX_COLONY : ANNEX_MAX_TILES;
    let tooBig = false;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = stamp;
    let ok = true;
    let probed = false;
    let probeSteps = 0;
    while (ok && head < tail) {
      // Bolsa que ya pasa de unas decenas de casillas: casi siempre es tierra
      // abierta que acaba escapando tras recorrer cientos. Una sonda en línea
      // recta lo demuestra mucho antes (mismo resultado, mucho menos trabajo)
      if (!probed && tail >= ANNEX_PROBE_AT) {
        probed = true;
        const escapes = this._annexProbe(start, o, aid);
        probeSteps = this._probeSteps;
        if (escapes) {
          ok = false;
          break;
        }
      }
      const u = queue[head++];
      const cnt = map.neighbors(u, nb);
      if (cnt < 4) {
        ok = false; // toca el borde del mapa
        break;
      }
      for (let k = 0; k < cnt; k++) {
        const v = nb[k];
        if (terrain[v] === 0) {
          if (river[v]) continue; // un río cierra la bolsa como una frontera
          ok = false; // tiene costa: no es un cerco
          break;
        }
        const ov = owner[v];
        if (ov === aid) continue;
        if (ov !== o || fail[v] === now) {
          ok = false; // toca a otro o ya se vio que escapa
          break;
        }
        if (fail[v] === ANNEX_BIG) {
          ok = false; // la misma bolsa grande de antes (solo la marca una colonia)
          tooBig = true;
          break;
        }
        if (seen[v] !== stamp && tail >= max) {
          ok = false; // demasiado grande para este jugador
          tooBig = max < ANNEX_MAX_TILES;
          break;
        }
        if (seen[v] !== stamp) {
          seen[v] = stamp;
          queue[tail++] = v;
        }
      }
    }
    this._annexBudget -= tail + probeSteps;
    if (!ok) {
      // Si solo era grande para una colonia, una nación aún puede cercarla: se
      // marca solo para esta comprobación (la de un ataque de esa colonia).
      // Antes no se marcaba y cada casilla del frente la volvía a recorrer
      // entera (casi la mitad del turno al principio de la partida). Mientras
      // dura una comprobación solo cambian de dueño bolsas cercadas enteras,
      // que no tocan a esta: el resultado es el mismo
      if (tooBig) {
        for (let i = 0; i < tail; i++) {
          fail[queue[i]] = ANNEX_BIG;
          this._annexBigs.push(queue[i]);
        }
      } else for (let i = 0; i < tail; i++) fail[queue[i]] = now;
      return false;
    }
    // Una capital con tropas en la reserva no cae cercada: hay que asediarla
    // (antes el cerco se la llevaba con la guarnición intacta)
    const T = o ? this.players[o] : null;
    if (T && T.capital && T.capital.bank >= 1 && T.capital.zone) {
      for (let i = 0; i < tail; i++) {
        if (this.capitalZone(T, queue[i])) {
          for (let k = 0; k < tail; k++) fail[queue[k]] = now;
          return false;
        }
      }
    }
    const tiles = Array.from(queue.subarray(0, tail));
    for (const u of tiles) this.setOwner(u, aid);
    return true;
  }

  /**
   * Sonda del cerco: desde `start` (de `o`) avanza en línea recta en las
   * cuatro direcciones a la vez, solo por casillas de `o`. Si alguna llega al
   * borde del mapa, al agua, a otro dueño o a una casilla que ya escapó en
   * este turno, o si entre todas pasan del tamaño máximo de una bolsa, la
   * bolsa no está cercada: el recorrido completo fallaría igual (todas esas
   * casillas son de la bolsa). Si las cuatro chocan con `aid`, no se sabe.
   * Devuelve si escapa; los pasos dados quedan en `_probeSteps`.
   */
  _annexProbe(start, o, aid) {
    const map = this.map;
    const W = map.width;
    const owner = this.owner;
    const terrain = map.terrain;
    const fail = this._annexFail;
    const now = this._annexNow();
    const cur = (this._probeCur ??= new Int32Array(4));
    const dirs = (this._probeDirs ??= Int32Array.of(-1, 1, -W, W));
    const room = (this._probeRoom ??= new Int32Array(4));
    // Pasos hasta el borde del mapa en cada dirección (la de salida no está
    // en el borde: el recorrido ya la ha visto con sus cuatro vecinas)
    const x = start % W;
    const y = (start / W) | 0;
    room[0] = x;
    room[1] = W - 1 - x;
    room[2] = y;
    room[3] = map.height - 1 - y;
    cur.fill(start);
    this._probeStart = start;
    let alive = 15; // direcciones aún abiertas (bits)
    let steps = 0;
    while (alive) {
      for (let d = 0; d < 4; d++) {
        if (!(alive & (1 << d))) continue;
        // En el borde: la bolsa toca el límite del mapa
        if (--room[d] < 0) return this._probeEnd(steps, true);
        const v = cur[d] + dirs[d];
        if (terrain[v] === 0 && !map.river[v]) return this._probeEnd(steps, true);
        const ov = owner[v];
        // El cerco propio o un río cierran este rayo
        if (ov === aid || terrain[v] === 0) {
          alive &= ~(1 << d);
          continue;
        }
        if (ov !== o || fail[v] === now) return this._probeEnd(steps, true);
        cur[d] = v;
        // Casillas distintas de la bolsa: la de salida y las de cada rayo
        if (++steps + 1 > ANNEX_MAX_TILES) return this._probeEnd(steps, true);
      }
    }
    return this._probeEnd(steps, false);
  }

  _probeEnd(steps, escapes) {
    this._probeSteps = steps;
    if (escapes) {
      // Los rayos también son de la bolsa que escapa: las búsquedas que los
      // toquen en este turno fallan al momento
      const fail = this._annexFail;
      const now = this._annexNow();
      const cur = this._probeCur;
      const dirs = this._probeDirs;
      const start = this._probeStart;
      for (let d = 0; d < 4; d++) for (let u = start; u !== cur[d]; ) fail[(u += dirs[d])] = now;
    }
    return escapes;
  }

  /** Termina un ataque; las tropas sobrantes (× refund) vuelven a casa. */
  _endAttack(atk, refund = 1) {
    if (atk.done) return;
    // Los cercos que quedaban por comprobar, antes de cerrar el frente
    this._flushAnnex(atk);
    atk.done = true;
    const A = atk.attacker;
    if (this.trace && atk.traceId) {
      this.trace.push({ t: 'fin', tick: this.ticks, jugador: A.id, idFrente: atk.traceId, objetivo: atk.targetId, reembolso: A.alive ? atk.troops * refund : 0, bajas: atk.troops * (1 - refund), retirada: atk.retreatAt > 0 });
    }
    if (A.alive) A.troops += atk.troops * refund;
    atk.troops = 0;
    if (A.attacks.get(atk.targetId) === atk) A.attacks.delete(atk.targetId);
    // El frente que queda se guarda: el siguiente ataque al mismo objetivo lo
    // retoma (como mucho CONFIG.frontMemory objetivos; el más antiguo se olvida,
    // nunca el de la tierra libre)
    if (A.alive && atk.heap && atk.heap.size > 0) {
      A.fronts.delete(atk.targetId);
      A.fronts.set(atk.targetId, { heap: atk.heap, now: atk.now });
      if (A.fronts.size > CONFIG.frontMemory) {
        for (const k of A.fronts.keys()) {
          if (k === 0) continue;
          A.fronts.delete(k);
          break;
        }
      }
    }
    atk.heap = null;
    atk.inFrontier.clear();
  }

  // --------------------------------------------------------------- edificios

  /** ¿Permiten las reglas de esta partida este edificio o unidad? */
  isAllowed(kind) {
    if (!this.rules.missiles && (kind === 'silo' || kind === 'sam' || (BUILDINGS[kind] && BUILDINGS[kind].unit === 'missile'))) return false;
    if (!this.rules.warships && kind === 'warship') return false;
    if (!this.rules.factories && kind === 'factory') return false;
    return true;
  }

  /** Tregua inicial (regla): hasta este tick no se puede atacar a otras naciones. */
  truceUntil() {
    return CONFIG.spawnTicks + this.rules.truceMin * 600;
  }

  inTruce() {
    return this.rules.truceMin > 0 && this.ticks < this.truceUntil();
  }

  // ---- Parte de guerra (doc-2.17, regla `breaks`). Cada CONFIG.breakEvery
  // turnos de partida hay una marca. El parón no es de la simulación (al
  // llegar a la marca nadie la hace avanzar durante CONFIG.breakHoldMs: lo
  // hacen el bucle en solitario y el anfitrión en línea); lo que sí es suyo es
  // el alto el fuego de los CONFIG.breakTruce turnos que siguen: ni ataques,
  // ni desembarcos, ni misiles nuevos, y los frentes, barcos y buques no se
  // mueven. Se construye, se mejora y se pacta como siempre.

  /** ¿El turno `t` es de alto el fuego? */
  _ceasefireAt(t) {
    if (!this.rules.breaks) return false;
    const since = t - CONFIG.spawnTicks;
    if (since <= CONFIG.breakEvery) return false;
    const into = since % CONFIG.breakEvery;
    return into >= 1 && into <= CONFIG.breakTruce;
  }

  /** ¿Hay alto el fuego? (dentro de un turno, en ese turno; entre turnos, en el siguiente: el de las órdenes que se den ahora) */
  inCeasefire() {
    return this._ceasefire;
  }

  /** Turnos de alto el fuego que quedan, contando el siguiente (0 si no lo hay). */
  ceasefireLeft() {
    if (!this._ceasefire) return 0;
    return CONFIG.breakTruce - ((this.ticks - CONFIG.spawnTicks) % CONFIG.breakEvery);
  }

  /** Marcas del parte de guerra ya alcanzadas (0 antes de la primera). */
  breakCount() {
    if (!this.rules.breaks) return 0;
    return Math.max(0, Math.floor((this.ticks - CONFIG.spawnTicks) / CONFIG.breakEvery));
  }

  /** El turno de la próxima marca (Infinity sin la regla). */
  nextBreakTick() {
    return this.rules.breaks ? CONFIG.spawnTicks + (this.breakCount() + 1) * CONFIG.breakEvery : Infinity;
  }

  /** ¿La simulación está parada justo en una marca (su turno, ya jugado entero)? */
  atBreak() {
    if (!this.rules.breaks || this.phase !== 'playing' || this._midTick) return false;
    const since = this.ticks - CONFIG.spawnTicks;
    return since > 0 && since % CONFIG.breakEvery === 0;
  }

  /** ¿El alto el fuego impide a `p` atacar ahora? (se lo dice al jugador) */
  _ceasefireBlocks(p) {
    if (!this._ceasefire) return false;
    this._notify(p, `🕊 Alto el fuego: nadie puede atacar (quedan ${Math.ceil(this.ceasefireLeft() / 10)} s). Aprovecha para construir y pactar`, 'warn');
    return true;
  }

  /** ¿La tregua impide que `p` ataque a `target`? (las colonias y la tierra libre, siempre se pueden) */
  _truceBlocks(p, target) {
    if (target) {
      const pact = this.pactBetween(p.id, target.id);
      if (pact) {
        this._notify(p, `Tenéis un ${pact.kind === 'peace' ? 'acuerdo de paz' : 'pacto de no agresión'} (quedan ${Math.ceil((pact.until - this.ticks) / 10)} s)`, 'warn');
        return true;
      }
    }
    if (!target || target.weak || p.weak || !this.inTruce()) return false;
    const s = Math.ceil((this.truceUntil() - this.ticks) / 10);
    this._notify(p, `Tregua: aún no puedes atacar a otras naciones (quedan ${s} s)`, 'warn');
    return true;
  }

  /**
   * Precio del siguiente (documento, 04.2): ciudades min(1M, 125k × 2^n);
   * puertos y fábricas comparten escalera min(1M, 125k × 2^(nPuerto + nFábrica));
   * puesto defensivo min(250k, 50k × (n + 1)); buque min(1M, 250k × (n + 1));
   * antimisiles min(3M, 1,5M × (n + 1)); silo 1M; bomba atómica 750k; bomba
   * H 5M; MIRV 25M. `n` cuenta también los niveles subidos con mejoras.
   */
  buildCost(p, kind) {
    const def = BUILDINGS[kind];
    if (kind === 'capital') return 0; // fundarla es gratis
    if (def && def.unit === 'capital') return this.capitalCost(p);
    const n = p.owned;
    n.warship = 0;
    for (const ws of this.warships) if (ws.owner === p.id && !ws.dead) n.warship++;
    return this.priceWith(p, kind, n);
  }

  /**
   * El precio de `kind` para `p` si tuviera los contadores `owned`, sin tocar
   * nada: lo usan `buildCost` y la cuenta de un lote (vista previa y motor).
   */
  priceWith(p, kind, owned) {
    let price = priceFor(kind, owned) * this.rules.priceMult;
    if (kind === 'city') price *= 1 + p.mods.cityCost;
    else if (kind === 'factory') price *= 1 + p.mods.factoryCost;
    else if (BUILDINGS[kind] && BUILDINGS[kind].unit === 'missile') price *= 1 + p.mods.missileCost;
    return Math.round(price);
  }

  /** Subir `b` un nivel cuesta lo mismo que uno nuevo de su tipo (el nivel cuenta en la escalera). */
  upgradeCost(p, b) {
    return this.buildCost(p, b.kind);
  }

  /** Edificio propio del tipo `kind` en el clic (o a 2 casillas): se mejoraría. */
  upgradeTarget(p, kind, tile) {
    if (tile < 0 || tile >= this.map.size) return null;
    const at = this.buildingAt.get(tile);
    if (at) return at.owner === p.id && at.kind === kind ? at : null;
    // El tuyo de ese tipo más cercano (doc-2.4: antes el primero que hubiera
    // cerca, de cualquier tipo, y al tocar junto a un antimisiles pegado a la
    // capital no se mejoraba)
    const map = this.map;
    const x = map.x(tile);
    const y = map.y(tile);
    const R2 = 3 * RES * (3 * RES);
    let best = null;
    let bestD = R2;
    for (const b of this.buildings) {
      if (b.owner !== p.id || b.kind !== kind) continue;
      const dx = map.x(b.tile) - x;
      const dy = map.y(b.tile) - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  /** ¿Está en obras (nuevo o mejorándose)? */
  isBuilding(b) {
    return b.target > 0;
  }

  /** Avance de la obra, de 0 a 1. */
  buildProgress(b) {
    if (!b.target) return 1;
    return Math.max(0, Math.min(1, 1 - (b.buildEnd - this.ticks) / Math.max(1, b.buildTime)));
  }

  /** Comprueba si `p` puede construir `kind` en `tile`; si no, explica por qué. */
  /**
   * Nivel del ayuntamiento que le falta a `p` para construir `kind` (doc-2.5);
   * 0 si ya lo tiene, si es una colonia o si la partida no tiene capitales.
   */
  lockedBy(p, kind) {
    const need = unlockLevel(kind);
    if (!need || !this.rules.capitals || p.weak) return 0;
    return (p.capital ? p.capital.up || 0 : 0) >= need ? 0 : need;
  }

  canBuild(p, kind, tile) {
    const map = this.map;
    const def = BUILDINGS[kind];
    if (!def) return { ok: false, reason: 'Edificio desconocido' };
    if (!this.isAllowed(kind)) return { ok: false, reason: 'Desactivado en esta partida' };
    if (kind === 'capital') return this._canFoundCapital(p, tile);
    if (def.unique) return { ok: false, reason: `${def.name}: no se construye` };
    // Sin capital no se construye nada (las colonias no tienen: no les afecta)
    if (this.rules.capitals && !p.weak && !p.capital && p.isHuman) return { ok: false, reason: 'Primero funda tu capital', needCapital: true };
    if (def.unit === 'capital') return this._canUpgradeCapital(p);
    // Lo que desbloquea el ayuntamiento (doc-2.5): ciudad y puesto desde el
    // principio (doc-2.9; antes, a nivel 1), puerto y buque al 2, fábrica al 4, antimisiles al 5, silo y bomba
    // atómica al 6, bomba H al 8 y MIRV al 12
    const need = this.lockedBy(p, kind);
    if (need) return { ok: false, reason: `${def.short || def.name}: se desbloquea con el ayuntamiento a nivel ${need}`, locked: need };
    if (def.unit === 'ship') return this._canBuildWarship(p, tile);
    if (def.unit === 'missile') return this._canLaunchMissile(p, tile, kind);
    if (tile < 0 || tile >= map.size || this.owner[tile] !== p.id) {
      return { ok: false, reason: 'Solo puedes construir en tu territorio' };
    }
    // Sobre un edificio propio del mismo tipo: se sube de nivel
    const up = this.upgradeTarget(p, kind, tile);
    if (up) {
      if (up.target) return { ok: false, reason: `${def.name}: ya está en obras`, upgrade: up };
      if (up.level >= CONFIG.maxLevel) return { ok: false, reason: `${def.name}: ya está al nivel máximo`, upgrade: up };
      const cost = this.upgradeCost(p, up);
      if (p.gold < cost) return { ok: false, reason: `Te falta oro: subir de nivel cuesta ${formatNumber(cost)}`, upgrade: up };
      return { ok: true, reason: '', upgrade: up, cost };
    }
    if (def.coastal && !map.coastal[tile]) return { ok: false, reason: 'El puerto tiene que estar en la costa' };
    const near = this.buildingNear(tile, CONFIG.buildingMinDist);
    if (near) return { ok: false, reason: `Demasiado cerca de otro edificio (${BUILDINGS[near.kind].name})` };
    const cost = this.buildCost(p, kind);
    if (p.gold < cost) return { ok: false, reason: `Te falta oro: ${def.name} cuesta ${formatNumber(cost)}` };
    return { ok: true, reason: '', cost };
  }

  /**
   * No hace falta atinar: si donde se toca no cabe el edificio (otro edificio
   * demasiado cerca), se usa la casilla libre propia más cercana, hasta
   * CONFIG.buildSnap casillas (doc-2.1). Los puertos, además, se pegan a la
   * orilla propia más cercana (hasta CONFIG.portSnap, también desde el
   * agua). Tocar sobre (o junto a) uno tuyo del mismo tipo lo sube de nivel.
   * Determinista; lo usan la orden y la vista previa (cada fotograma), así
   * que solo mira los edificios de alrededor.
   */
  snapBuildTile(p, kind, tile) {
    const def = BUILDINGS[kind];
    const map = this.map;
    if (!def || tile < 0 || tile >= map.size || def.unit) return tile;
    const up = this.upgradeTarget(p, kind, tile);
    if (up) return up.tile;
    // Lejos de tu territorio no se busca (el aviso dirá por qué); el puerto, sí, desde el agua
    if (!def.coastal && this.owner[tile] !== p.id) return tile;
    const R = def.coastal ? CONFIG.portSnap : CONFIG.buildSnap;
    const D = CONFIG.buildingMinDist;
    const x0 = map.x(tile);
    const y0 = map.y(tile);
    // Solo los edificios que pueden estorbar (a menos de R + D)
    const reach = (R + D) * (R + D);
    const near = [];
    for (const b of this.buildings) {
      const bx = map.x(b.tile);
      const by = map.y(b.tile);
      if ((bx - x0) ** 2 + (by - y0) ** 2 < reach) near.push(bx, by, b.kind === 'capital' ? Math.min(D, CONFIG.capitalClearance) : D);
    }
    const free = (t, x, y) => {
      if (this.owner[t] !== p.id || (def.coastal && !map.coastal[t]) || (kind === 'capital' && this.pointAt.has(t))) return false;
      for (let i = 0; i < near.length; i += 3) {
        const dx = near[i] - x;
        const dy = near[i + 1] - y;
        if (dx * dx + dy * dy < near[i + 2] * near[i + 2]) return false;
      }
      return true;
    };
    if (free(tile, x0, y0)) return tile;
    let best = -1;
    let bestD = Infinity;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const d = dx * dx + dy * dy;
        if (d > R * R || d >= bestD || !map.inBounds(x0 + dx, y0 + dy)) continue;
        const t = map.index(x0 + dx, y0 + dy);
        if (!free(t, x0 + dx, y0 + dy)) continue;
        best = t;
        bestD = d;
      }
    }
    return best >= 0 ? best : tile;
  }

  build(p, kind, tile) {
    const check = this.canBuild(p, kind, tile);
    if (!check.ok) return false;
    const def = BUILDINGS[kind];
    if (check.found) return this._foundCapital(p, tile);
    if (def.unit === 'capital') return this._startCapitalWork(p);
    if (check.upgrade) return this._startUpgrade(p, check.upgrade);
    const price = this.buildCost(p, kind);
    p.gold -= price;
    p.spent.buildings += price;
    if (def.unit === 'ship') return this._launchWarship(p, check.water, check.zone);
    if (def.unit === 'missile') return this._launchMissile(p, check.silo, tile, kind);
    p.stats.built++;
    // Empieza la obra: nivel 0 (sin efecto) hasta que termine
    const time = Math.max(1, Math.round(def.build * (1 - p.mods.buildSpeed)));
    const b = { id: this._nextBuildingId++, kind, tile, owner: 0, level: 0, target: 1, buildEnd: this.ticks + time, buildTime: time };
    this.sites.push(b);
    if (kind === 'port') {
      b.water = this._waterNextTo(tile);
      b.rejections = 0;
    }
    if (kind === 'silo' || kind === 'sam') b.readyAt = this.ticks; // listo desde ya
    this.buildings.push(b);
    this.buildingAt.set(tile, b);
    this._transferBuilding(b, 0, p.id, true);
    return true;
  }

  _startUpgrade(p, b, quiet = false) {
    const def = BUILDINGS[b.kind];
    const price = this.upgradeCost(p, b);
    p.gold -= price;
    p.spent.buildings += price;
    p.stats.built++;
    const time = Math.max(1, Math.round(def.build * CONFIG.upgradeTimeMult * (1 - p.mods.buildSpeed)));
    b.target = b.level + 1;
    b.buildEnd = this.ticks + time;
    b.buildTime = time;
    this.sites.push(b);
    this._recount(p); // el nivel en obras ya cuenta para los precios
    if (p === this.human && !quiet) this._emit(`Mejorando ${def.name.toLowerCase()} a nivel ${b.target} (${Math.round(time / 10)} s)`, 'info');
    return true;
  }

  // ------------------------------------------------------------------ lotes

  /**
   * Lo que impide un lote de `kind` sin mirar casillas: que no sea de lote,
   * las reglas de la partida, la capital sin fundar o el nivel del
   * ayuntamiento. Cadena vacía si nada lo impide.
   */
  batchReason(p, kind) {
    const def = BUILDINGS[kind];
    if (!def || !batchable(kind)) return 'Eso se compra de uno en uno';
    if (!this.isAllowed(kind)) return 'Desactivado en esta partida';
    if (this.rules.capitals && !p.weak && !p.capital && p.isHuman) return 'Primero funda tu capital';
    const need = this.lockedBy(p, kind);
    if (need) return `${def.short || def.name}: se desbloquea con el ayuntamiento a nivel ${need}`;
    return '';
  }

  /**
   * Cuántas unidades de `kind` (nuevas o niveles: cuestan lo mismo) da el oro
   * de `p` si pide `count`, con el coste de cada una, el total y lo que le
   * queda. No toca nada: es la cuenta que enseña la vista previa, y el motor
   * cobra exactamente eso si todas las casillas siguen valiendo.
   */
  batchPlan(p, kind, count, gold = p.gold) {
    return planBatch({ kind, count, gold, owned: p.owned, price: (owned) => this.priceWith(p, kind, owned) });
  }

  /** Los edificios de `p` de ese tipo que se pueden mejorar ya: del nivel más bajo al más alto (a igual nivel, el más antiguo). */
  upgradeCandidates(p, kind) {
    const list = [];
    for (const b of this.buildings) if (b.owner === p.id && b.kind === kind && !b.target && b.level > 0 && b.level < CONFIG.maxLevel) list.push(b);
    return list.sort((a, b) => a.level - b.level || a.id - b.id);
  }

  /**
   * Construir en lote: un edificio nuevo de `kind` en cada casilla de `tiles`
   * (como mucho BATCH_MAX), en ese orden. Cada casilla se vuelve a comprobar
   * aquí, con el estado de este turno: la que ya no vale (perdida, sin costa,
   * con otro edificio pegado, repetida) se salta, y una casilla nunca se
   * convierte en mejora ni se mueve a otro hueco. Se cobra solo lo que se
   * construye, cada uno a su precio de la escalera; si el oro se acaba, ahí
   * termina. Devuelve { built, spent, skipped, reason }.
   */
  buildBatch(p, kind, tiles) {
    const out = { built: 0, spent: 0, skipped: 0, reason: '' };
    const why = this.batchReason(p, kind);
    const list = Array.isArray(tiles) ? tiles.slice(0, BATCH_MAX) : [];
    if (why || !list.length) {
      out.skipped = list.length;
      out.reason = why || 'Lote vacío';
      return out;
    }
    const def = BUILDINGS[kind];
    for (let i = 0; i < list.length; i++) {
      const tile = list[i];
      const cost = this.buildCost(p, kind);
      if (p.gold < cost) {
        out.skipped += list.length - i;
        out.reason ||= `Te falta oro: ${def.name} cuesta ${formatNumber(cost)}`;
        break;
      }
      const check = Number.isInteger(tile) ? this.canBuild(p, kind, tile) : { ok: false, reason: 'Casilla no válida' };
      if (!check.ok || check.upgrade) {
        out.skipped++;
        out.reason ||= check.upgrade ? 'Ahí ya tienes uno' : check.reason;
        continue;
      }
      this.build(p, kind, tile);
      out.built++;
      out.spent += cost;
    }
    return out;
  }

  /**
   * Mejorar en lote: sube un nivel a `count` edificios distintos de `kind`,
   * del nivel más bajo al más alto. Los que están en obras o al nivel máximo
   * no cuentan (cada edificio sigue con una obra cada vez). Se cobra cada
   * mejora a su precio; si el oro se acaba, ahí termina.
   */
  upgradeBatch(p, kind, count) {
    const out = { built: 0, spent: 0, skipped: 0, reason: '' };
    const why = this.batchReason(p, kind);
    if (why || !Number.isInteger(count) || count < 1) {
      out.reason = why || 'Lote vacío';
      return out;
    }
    const def = BUILDINGS[kind];
    const list = this.upgradeCandidates(p, kind).slice(0, batchCount(count));
    if (!list.length) out.reason = `${def.name}: no hay nada que mejorar`;
    for (let i = 0; i < list.length; i++) {
      const cost = this.upgradeCost(p, list[i]);
      if (p.gold < cost) {
        out.skipped += list.length - i;
        out.reason ||= `Te falta oro: subir de nivel cuesta ${formatNumber(cost)}`;
        break;
      }
      this._startUpgrade(p, list[i], true);
      out.built++;
      out.spent += cost;
    }
    return out;
  }

  /**
   * Una orden de lote (`buildBatch` o `upgradeBatch`). Se aplica una sola vez:
   * lleva un número que solo crece (como las órdenes de la reserva, uno por
   * puesto en cooperativo) y una orden repetida, o sin número, no hace nada.
   * Guarda el resultado en `p.batchLast` y se lo cuenta al jugador en un aviso.
   */
  _batchOrder(p, it) {
    const by = Number.isInteger(it.by) ? it.by : -1;
    const seqs = (p.batchSeqs ??= new Map());
    if (!Number.isSafeInteger(it.seq) || it.seq <= (seqs.get(by) || 0)) return;
    seqs.set(by, it.seq);
    const up = it.type === 'upgradeBatch';
    const r = up ? this.upgradeBatch(p, it.kind, it.count) : this.buildBatch(p, it.kind, it.tiles);
    p.batchLast = { seq: it.seq, type: it.type, kind: it.kind, ...r, tick: this.ticks };
    if (p !== this.human) return;
    const def = BUILDINGS[it.kind];
    const name = def ? (def.short || def.name).toLowerCase() : 'edificio';
    if (!r.built) {
      this._notify(p, r.reason || 'No se ha podido construir nada', 'warn');
      return;
    }
    const what = up ? `${r.built} ${r.built === 1 ? 'mejora' : 'mejoras'} de ${name} en marcha` : `${r.built} ${r.built === 1 ? 'obra' : 'obras'} de ${name} en marcha`;
    const rest = r.skipped ? ` · ${r.skipped} sin hacer: ${r.reason}` : '';
    this._emit(`${what} (${formatNumber(r.spent)} de oro)${rest}`, r.skipped ? 'warn' : 'info', { feedback: true });
  }

  /** Termina las obras cuyo plazo ha vencido. */
  _updateSites() {
    for (const c of this.capitals) if (c.work && this.ticks >= c.work.end) this._finishCapitalWork(c);
    if (!this.sites.length) return;
    let changed = false;
    for (const b of this.sites) {
      if (!b.target || this.buildingAt.get(b.tile) !== b) {
        changed = true;
        continue;
      }
      if (this.ticks < b.buildEnd) continue;
      const upgraded = b.level > 0;
      b.level = b.target;
      b.target = 0;
      changed = true;
      const p = this.players[b.owner];
      const before = p === this.human ? this._econSnap(p) : null;
      this._recount(p);
      p.stats.finished = (p.stats.finished || 0) + 1;
      p.stats.lastFinished = b.kind;
      if (before) {
        const def = BUILDINGS[b.kind];
        // Qué ha cambiado con la obra (DEV09): ingreso pasivo y techo
        const delta = this._econDelta(before, this._econSnap(p), false);
        this._emit(`${upgraded ? `${def.name} mejorad${def.fem ? 'a' : 'o'} a nivel ${b.level}` : `${def.name} terminad${def.fem ? 'a' : 'o'}`}${delta ? `: ${delta}` : ''}`, 'good');
      }
    }
    if (changed) this.sites = this.sites.filter((b) => b.target && this.buildingAt.get(b.tile) === b);
  }

  /** Recalcula los contadores de edificios de `p` (totales, terminados, niveles, fortalezas). */
  _recount(p) {
    if (!p) return;
    for (const k of STRUCTURE_KINDS) {
      p.buildings[k] = 0;
      p.active[k] = 0;
      p.levels[k] = 0;
      p.owned[k] = 0;
    }
    p.forts.clear();
    for (const b of this.buildings) {
      if (b.owner !== p.id) continue;
      p.buildings[b.kind]++;
      p.owned[b.kind] += Math.max(b.level, b.target || 0);
      if (b.level > 0) {
        p.active[b.kind]++;
        p.levels[b.kind] += b.level;
        if (b.kind === 'fort') p.forts.add(b.tile);
      }
    }
  }

  /**
   * Primer edificio a menos de `dist` casillas de `tile` (o null). La
   * capital solo aparta lo justo (CONFIG.capitalClearance): alrededor de ella
   * es donde se construye.
   */
  buildingNear(tile, dist) {
    const map = this.map;
    const x = map.x(tile);
    const y = map.y(tile);
    const capD = Math.min(dist, CONFIG.capitalClearance);
    for (const b of this.buildings) {
      const dx = map.x(b.tile) - x;
      const dy = map.y(b.tile) - y;
      const d = b.kind === 'capital' ? capD : dist;
      if (dx * dx + dy * dy < d * d) return b;
    }
    return null;
  }

  /** Los edificios cambian de manos con su casilla; sin dueño, se destruyen. */
  _transferBuilding(b, oldId, newId, built = false) {
    if (b.kind === 'capital') return this._capitalFalls(b, oldId, newId);
    const def = BUILDINGS[b.kind];
    const name = def.name;
    const some = `${def.fem ? 'una' : 'un'} ${name.toLowerCase()}`; // "una ciudad", "un puerto"
    // doc-2.5: un puesto defensivo enemigo que se toma no se queda: se derriba
    const razed = !!(newId && oldId && b.kind === 'fort' && !built);
    if (!newId || razed) {
      this.buildings = this.buildings.filter((x) => x !== b);
      this.buildingAt.delete(b.tile);
      if (b.target) this.sites = this.sites.filter((x) => x !== b);
      if (oldId) {
        const op = this.players[oldId];
        this._recount(op);
        if (razed && op === this.human) this._buildingNews('lost', b, this.players[newId].name);
      }
      if (razed) {
        if (this.players[newId] === this.human) this._emit(`Has derribado ${some} de ${this.players[oldId].name}`, 'good', { sfx: 'capture' });
        const map = this.map;
        this.effects.push({ kind: 'razed', x: map.x(b.tile) + 0.5, y: map.y(b.tile) + 0.5, tick: this.ticks });
      }
      return;
    }
    b.owner = newId;
    if (oldId) {
      const op = this.players[oldId];
      this._recount(op);
      if (op === this.human) this._buildingNews('lost', b, this.players[newId].name);
    }
    const np = this.players[newId];
    this._recount(np);
    if (np.buildings.city > np.stats.maxCities) np.stats.maxCities = np.buildings.city;
    if (np.buildings.factory > np.stats.maxFactories) np.stats.maxFactories = np.buildings.factory;
    if (np === this.human) {
      if (built) this._emit(`Obras: ${name.toLowerCase()} lista en ${Math.round(b.buildTime / 10)} s`, 'info');
      else this._buildingNews('got', b);
    }
  }

  /**
   * Edificios tuyos capturados o perdidos: se juntan y se avisa una vez por
   * turno (con un solo sonido). Al conquistar un país entero caían decenas a
   * la vez y cada uno sonaba y avisaba por su cuenta.
   */
  _buildingNews(kind, b, by = '') {
    const n = (this._bNews ??= { got: [], lost: [], by: new Set() });
    n[kind].push(b);
    if (by) n.by.add(by);
  }

  _flushBuildingNews() {
    const n = this._bNews;
    if (!n || (!n.got.length && !n.lost.length)) return;
    const describe = (list) => {
      if (list.length === 1) {
        const b = list[0];
        const def = BUILDINGS[b.kind];
        return `${def.fem ? 'una' : 'un'} ${def.name.toLowerCase()}${b.level > 1 ? ` de nivel ${b.level}` : ''}`;
      }
      return `${list.length} edificios`;
    };
    if (n.got.length) this._emit(`Has capturado ${describe(n.got)}`, 'good', { sfx: 'capture', count: n.got.length });
    if (n.lost.length) {
      const who = [...n.by];
      this._emit(`Has perdido ${describe(n.lost)} a manos de ${who.length === 1 ? who[0] : `${who.length} naciones`}`, 'danger');
    }
    n.got.length = 0;
    n.lost.length = 0;
    n.by.clear();
  }

  // ------------------------------------------------------- economía naval

  _waterNextTo(tile) {
    const nb = NB_MISC;
    const c = this.map.neighbors(tile, nb);
    for (let k = 0; k < c; k++) if (this.map.navigable(nb[k])) return nb[k];
    return -1;
  }

  /**
   * Mercantes (documento, 04.3): cada puerto consulta cada 10 ticks si sale
   * uno, con probabilidad 1 / max(1, floor(100 / boost² / (rechazos + 1) /
   * saturación)) (PROPUESTA: boost = nivel del puerto; saturación según los
   * mercantes que ya navegan). Va a un puerto de otro jugador del mismo mar
   * con el que no esté en guerra y, al llegar, los dos dueños reciben
   * floor((75 000 / (1 + e^(−0,03 (d − 300))) + 50 d) × multiplicador), con
   * d = casillas de agua recorridas.
   */
  _updateMerchants() {
    const map = this.map;
    // Cada puerto consulta cada checkEvery turnos, en su turno (repartidos: antes
    // todos a la vez, y el turno de la consulta daba un tirón). Como mucho una
    // ruta nueva (sin calcular aún) por turno: la primera búsqueda entre dos
    // puertos lejanos puede llevar decenas de ms; las demás esperan su turno
    {
      const every = MECH.trade.checkEvery;
      const phase = this.ticks % every;
      const ports = this.buildings.filter((b) => b.kind === 'port' && b.water >= 0 && b.level > 0);
      let afloat = 0;
      for (const m of this.merchants) if (m.kind === 'trade') afloat++;
      let fresh = 1;
      for (const b of ports) {
        if (b.id % every !== phase) continue;
        const chance = tradeSpawnChance(b.level, b.rejections || 0, afloat);
        if (this.rng.float() >= chance) {
          b.rejections = (b.rejections || 0) + 1;
          continue;
        }
        const owner = this.players[b.owner];
        let options = ports.filter((o) => o.owner !== b.owner && map.masaAgua(o.water) === map.masaAgua(b.water) && !this.atWar(owner, this.players[o.owner]));
        // doc-1.6: sin puertos de otros a mano, a uno propio del mismo mar
        if (!options.length) options = ports.filter((o) => o !== b && o.owner === b.owner && map.masaAgua(o.water) === map.masaAgua(b.water));
        if (!options.length) {
          b.rejections = (b.rejections || 0) + 1;
          continue;
        }
        const dest = options[this.rng.int(0, options.length - 1)];
        if (!this._pathCache.has(`${b.water},${dest.water},${SEARCH.trade}`)) {
          if (fresh <= 0) continue; // ruta nueva: en otro turno
          fresh--;
        }
        const path = this._waterPath(b.water, dest.water, SEARCH.trade);
        if (!path) {
          b.rejections = (b.rejections || 0) + 1;
          continue;
        }
        b.rejections = 0;
        this._spawnMerchant(b, 'trade', dest, path.length - 1, path);
        afloat++;
      }
      this._launchFishing(ports);
    }
    for (const m of this.merchants) {
      const owner = this.players[m.owner];
      if (!owner.alive) {
        m.done = true;
        continue;
      }
      if (m.path) {
        m.progress += CONFIG.tradeSpeed;
        while (m.progress >= 1 && m.pos < m.path.length - 1) {
          m.pos++;
          m.progress -= 1;
        }
        m.tile = m.path[m.pos];
        if (m.pos < m.path.length - 1) continue;
        m.path = null;
      }
      if (m.kind === 'trade') this._arriveTrade(m);
      else if (m.kind === 'fish') this._fishStep(m);
    }
    if (this.merchants.some((m) => m.done)) this.merchants = this.merchants.filter((m) => !m.done);
  }

  _spawnMerchant(port, kind, dest, value, path = null) {
    this.merchants.push({
      out: kind === 'fish' ? path : null,
      id: this._nextMerchantId++,
      owner: port.owner,
      kind,
      port: port.id,
      dest: dest ? dest.id : 0,
      tile: port.water,
      path,
      pos: 0,
      progress: 0,
      value,
      done: false,
    });
  }

  /** Llega un mercante: los dos dueños cobran según la distancia recorrida por el agua (`m.value`). */
  _arriveTrade(m) {
    m.done = true;
    const dest = this.buildings.find((b) => b.id === m.dest);
    if (!dest) return; // el puerto de destino ya no existe
    const owner = this.players[m.owner];
    // La fórmula cuenta la distancia en casillas del documento (mundo de
    // 2000×1000): con más resolución, la misma ruta tiene más casillas
    const d = m.value / DOC_LEN;
    const own = dest.owner === m.owner;
    const earned = tradeGold(d, owner.goldMult) * (1 + owner.mods.trade) * (own ? MECH.trade.ownPortShare : 1);
    owner.gold += earned;
    owner.income.trade += earned;
    // (doc-2.18) El oro se anuncia en el puerto de llegada, como el de trenes y pesqueros
    const x = this.map.x(dest.tile) + 0.5;
    const y = this.map.y(dest.tile) + 0.5;
    this.effects.push({ kind: 'trade', x, y, gold: earned, owner: owner.id, tick: this.ticks });
    const partner = this.players[dest.owner];
    if (partner && partner.alive && partner !== owner) {
      const share = tradeGold(d, partner.goldMult) * (1 + partner.mods.trade);
      partner.gold += share;
      partner.income.trade += share;
      this.effects.push({ kind: 'trade', x, y, gold: share, owner: partner.id, tick: this.ticks });
      if (partner === this.human) this._noteTrade(share);
    }
    if (owner === this.human) this._noteTrade(earned);
  }

  // ---------------------------------------------------------------- pesca

  /**
   * Pesqueros (doc-1.6): cada puerto consulta cada fishing.checkEvery turnos
   * (repartidos) si le falta alguno faenando (tantos como su nivel, hasta 3)
   * y lo manda a un caladero cercano del mismo mar. Como mucho una ruta nueva
   * por turno (las búsquedas por el mar cuestan).
   */
  _launchFishing(ports) {
    const F = MECH.fishing;
    const every = F.checkEvery;
    const phase = this.ticks % every;
    const map = this.map;
    let budget = 1;
    let afloat = null;
    for (const b of ports) {
      if (budget <= 0) break;
      if (b.id % every !== phase) continue;
      // Pesqueros de cada puerto faenando ahora (se cuentan aquí: así un
      // pesquero hundido, capturado o de un dueño eliminado no deja la cuenta mal)
      if (!afloat) {
        afloat = new Map();
        for (const m of this.merchants) if (m.kind === 'fish' && !m.done) afloat.set(m.port, (afloat.get(m.port) || 0) + 1);
      }
      const want = Math.min(F.maxPerPort, b.level);
      if ((afloat.get(b.id) || 0) >= want) continue;
      // Caladeros del puerto: hasta 4, elegidos la primera vez (agua del mismo
      // mar, ni muy cerca ni muy lejos, con el azar de la partida). Sus rutas
      // se guardan: antes cada salida buscaba un camino nuevo por el mar
      if (!b.spots) {
        b.spots = [];
        const R = Math.round(F.maxDist * DOC_LEN);
        const min = F.minDist * DOC_LEN;
        const x0 = map.x(b.water);
        const y0 = map.y(b.water);
        for (let k = 0; k < 24 && b.spots.length < 4; k++) {
          const x = x0 + this.rng.int(-R, R);
          const y = y0 + this.rng.int(-R, R);
          if (!map.inBounds(x, y)) continue;
          const t = map.index(x, y);
          const d2 = (x - x0) * (x - x0) + (y - y0) * (y - y0);
          if (d2 < min * min || d2 > R * R || !map.navigable(t) || map.masaAgua(t) !== map.masaAgua(b.water)) continue;
          b.spots.push(t);
        }
      }
      if (!b.spots.length) continue;
      const spot = b.spots[this.rng.int(0, b.spots.length - 1)];
      if (!this._pathCache.has(`${b.water},${spot},${SEARCH.fishing}`)) budget--;
      const path = this._waterPath(b.water, spot, SEARCH.fishing);
      if (!path || path.length < 3) continue;
      this._spawnMerchant(b, 'fish', null, path.length - 1, path);
      const m = this.merchants[this.merchants.length - 1];
      m.phase = 'out';
      m.level = b.level;
      afloat.set(b.id, (afloat.get(b.id) || 0) + 1);
    }
  }

  /** Un pesquero al final de su tramo: se pone a pescar, vuelve o cobra al llegar. */
  _fishStep(m) {
    const F = MECH.fishing;
    if (m.phase === 'out') {
      m.phase = 'fishing';
      m.until = this.ticks + F.fishTicks;
      return;
    }
    if (m.phase === 'fishing') {
      if (this.ticks < m.until) return;
      // De vuelta por el mismo camino
      m.phase = 'back';
      m.path = m.out.slice().reverse();
      m.pos = 0;
      m.progress = 0;
      return;
    }
    // De vuelta en puerto: cobra su dueño (el de ahora: puede haber sido capturado)
    m.done = true;
    const owner = this.players[m.owner];
    if (!owner || !owner.alive) return;
    const earned = Math.round((F.base + F.perTile * (m.value / DOC_LEN)) * (1 + F.levelBonus * Math.max(0, (m.level || 1) - 1)) * owner.goldMult * (1 + owner.mods.trade));
    owner.gold += earned;
    owner.income.fishing += earned;
    owner.stats.fishGold = (owner.stats.fishGold || 0) + earned;
    const map = this.map;
    this.effects.push({ kind: 'fish', x: map.x(m.tile) + 0.5, y: map.y(m.tile) + 0.5, gold: earned, owner: m.owner, tick: this.ticks });
  }

  /** Un buque se queda con un barco automático enemigo: ahora produce para su nuevo dueño. */
  _captureMerchant(ws, m) {
    const victim = this.players[m.owner];
    const thief = this.players[ws.owner];
    m.owner = ws.owner;
    thief.stats.captured = (thief.stats.captured || 0) + 1;
    if (thief === this.human) this._emit(`🏴 Has capturado un mercante de ${victim.name}`, 'good');
    else if (victim === this.human) this._emit(`🏴 ${thief.name} te ha robado un mercante`, 'danger');
  }

  // ---------------------------------------------------- misiles y antimisiles

  /** Silo propio listo y a tiro de `tile` (el más cercano), o null. */
  readySilo(p, tile) {
    const map = this.map;
    const r2 = CONFIG.missileRange * CONFIG.missileRange;
    let best = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (b.owner !== p.id || b.kind !== 'silo' || !b.level || b.readyAt > this.ticks) continue;
      const dx = map.x(b.tile) - map.x(tile);
      const dy = map.y(b.tile) - map.y(tile);
      const d = dx * dx + dy * dy;
      if (d <= r2 && d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  _canLaunchMissile(p, tile, kind = 'missile') {
    const map = this.map;
    if (this.inTruce()) return { ok: false, reason: `Tregua: aún no se pueden lanzar misiles (quedan ${Math.ceil((this.truceUntil() - this.ticks) / 10)} s)` };
    if (this._ceasefire) return { ok: false, reason: `Alto el fuego: no se pueden lanzar misiles (quedan ${Math.ceil(this.ceasefireLeft() / 10)} s)` };
    if (!p.active.silo) return { ok: false, reason: p.buildings.silo ? 'Tu silo aún está en obras' : 'Necesitas un silo para lanzar misiles' };
    if (tile < 0 || tile >= map.size || !map.isLand(tile)) return { ok: false, reason: 'Apunta a territorio enemigo' };
    const o = this.owner[tile];
    if (!o) return { ok: false, reason: 'Ahí no hay nadie: apunta a territorio enemigo' };
    if (o === p.id || this.isAllied(p.id, o)) return { ok: false, reason: 'No puedes atacar tu territorio ni el de tus aliados' };
    if (this.pactBetween(p.id, o)) return { ok: false, reason: 'Tenéis un pacto: no puedes lanzarle misiles' };
    const cost = this.buildCost(p, kind);
    if (p.gold < cost) return { ok: false, reason: `Te falta oro: ${BUILDINGS[kind].name.toLowerCase()} cuesta ${formatNumber(cost)}` };
    const silo = this.readySilo(p, tile);
    if (!silo) {
      const any = this.buildings.some((b) => b.owner === p.id && b.kind === 'silo' && b.level > 0 && b.readyAt <= this.ticks);
      return { ok: false, reason: any ? 'Fuera del alcance de tus silos' : 'Tus silos están recargando' };
    }
    return { ok: true, reason: '', silo };
  }

  /**
   * Lanza desde `silo`: bomba atómica (un impacto), bomba H (un impacto mucho
   * mayor) o MIRV (se divide en muchas cabezas que caen repartidas por el
   * territorio del país atacado; cada una se puede derribar).
   */
  _launchMissile(p, silo, tile, kind = 'missile') {
    const map = this.map;
    silo.readyAt = this.ticks + Math.round(CONFIG.siloReload * (1 - CONFIG.siloReloadPerLevel * (silo.level - 1)) * (1 + (this.players[silo.owner]?.mods.reload || 0)));
    silo.reloadFrom = this.ticks;
    const targetId = this.owner[tile];
    const shoot = (to, radius) => {
      const dx = map.x(to) - map.x(silo.tile);
      const dy = map.y(to) - map.y(silo.tile);
      this.missiles.push({ id: this._nextMissileId++, owner: p.id, kind, radius, from: silo.tile, to, dist: Math.max(1, Math.sqrt(dx * dx + dy * dy)), progress: 0, targetId });
    };
    if (kind === 'mirv') {
      // Casillas del objetivo, elegidas al azar (con la semilla) entre todas las suyas
      const mine = [];
      const owner = this.owner;
      for (let i = 0; i < owner.length; i++) if (owner[i] === targetId) mine.push(i);
      for (let k = 0; k < CONFIG.mirvWarheads && mine.length; k++) shoot(mine[this.rng.int(0, mine.length - 1)], Math.max(2, Math.round(CONFIG.missileRadius * CONFIG.mirvRadius)));
    } else {
      shoot(tile, Math.round(CONFIG.missileRadius * (kind === 'hbomb' ? CONFIG.hbombRadius : 1)));
    }
    p.stats.missiles++;
    const target = this.players[targetId];
    const what = BUILDINGS[kind].name;
    if (target === this.human) this._emit(`🚀 ¡${p.name} ha lanzado ${kind === 'missile' ? 'una bomba atómica' : kind === 'hbomb' ? 'una bomba H' : 'un MIRV'} contra ti!`, 'danger');
    else if (p === this.human) this._emit(`🚀 ${what} lanzad${kind === 'mirv' ? 'o' : 'a'} contra ${target.name}`, 'info');
    return true;
  }

  /** Posición actual (en casillas, con decimales) de un misil en vuelo. */
  missilePos(m) {
    const W = this.map.width;
    const fx = (m.from % W) + 0.5;
    const fy = Math.floor(m.from / W) + 0.5;
    const tx = (m.to % W) + 0.5;
    const ty = Math.floor(m.to / W) + 0.5;
    return [fx + (tx - fx) * m.progress, fy + (ty - fy) * m.progress];
  }

  _updateMissiles() {
    if (!this.missiles.length && !this.interceptors.length) return;
    const W = this.map.width;
    for (const m of this.missiles) {
      m.progress = Math.min(1, m.progress + CONFIG.missileSpeed / m.dist);
      const [mx, my] = this.missilePos(m);
      // Baterías antimisiles (y escudos de las capitales) enemigas del
      // lanzador que estén listas y a tiro disparan un proyectil que lo
      // persigue (doc-1.7: salvas de varios; si uno va a fallar, el siguiente
      // vuelve a intentarlo). Un misil con un proyectil certero en camino ya
      // no atrae más disparos.
      if (!m.doomed) {
        for (const b of this.buildings) {
          const shield = b.kind === 'capital';
          if ((b.kind !== 'sam' && !shield) || !b.level || b.readyAt > this.ticks || !this._isEnemy(m.owner, b.owner)) continue;
          const bx = (b.tile % W) + 0.5;
          const by = Math.floor(b.tile / W) + 0.5;
          const dx = bx - mx;
          const dy = by - my;
          const range = shield ? CONFIG.capitalSamRange : this.samRange(b.level);
          if (dx * dx + dy * dy > range * range) continue;
          const shooter = this.players[b.owner];
          const shots = this.samShots(b);
          if (!(b.ammo > 0)) b.ammo = shots; // salva recargada
          b.ammo--;
          // Entre dos disparos de la salva, una pausa corta; al vaciarla, la recarga entera
          const reload = Math.round(CONFIG.samReload * (1 - CONFIG.samReloadPerLevel * (Math.min(b.level, CONFIG.maxLevel) - 1)));
          b.readyAt = this.ticks + (b.ammo > 0 ? CONFIG.samGap : Math.max(CONFIG.samGap, reload));
          b.reloadFrom = this.ticks;
          // El acierto se decide al disparar (mismo azar que antes); el
          // derribo, cuando el proyectil alcanza al misil
          const hit = this.rng.float() < this.samHitChance(b, shooter);
          const dist0 = Math.max(1, Math.sqrt(dx * dx + dy * dy));
          this.interceptors.push({ id: this._nextInterceptorId++, owner: b.owner, from: b.tile, x: bx, y: by, px: bx, py: by, m, hit, shield, dist0 });
          this.effects.push({ kind: 'samLaunch', x: bx, y: by, from: b.tile, missile: m.id, tick: this.ticks });
          if (hit) {
            m.doomed = true;
            break;
          }
        }
      }
      if (!m.dead && m.progress >= 1) {
        m.dead = true;
        this._detonate(m);
      }
    }
    this._updateInterceptors();
    this.missiles = this.missiles.filter((m) => !m.dead);
  }

  /**
   * Proyectiles antimisiles: cada uno vuela hacia la posición actual de su
   * misil y, al alcanzarlo, lo destruye en el aire (si el disparo era
   * certero) o pasa de largo y estalla solo. Si el misil ya no existe (ha
   * caído o lo derribó otro), se autodestruye.
   */
  _updateInterceptors() {
    if (!this.interceptors.length) return;
    const speed = CONFIG.interceptorSpeed;
    for (const it of this.interceptors) {
      const m = it.m;
      it.px = it.x;
      it.py = it.y;
      if (m.dead) {
        it.done = true;
        this.effects.push({ kind: 'miss', x: it.x, y: it.y, from: it.from, missile: m.id, interceptor: it.id, tick: this.ticks });
        continue;
      }
      const [mx, my] = this.missilePos(m);
      const dx = mx - it.x;
      const dy = my - it.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > speed) {
        it.x += (dx / d) * speed;
        it.y += (dy / d) * speed;
        continue;
      }
      // Lo alcanza
      it.x = mx;
      it.y = my;
      it.done = true;
      this.effects.push({ kind: it.hit ? 'intercept' : 'miss', x: mx, y: my, from: it.from, missile: m.id, interceptor: it.id, tick: this.ticks });
      if (!it.hit) {
        // Falla: si no queda otro certero en camino, el misil vuelve a ser blanco
        m.doomed = this.interceptors.some((o) => o !== it && !o.done && o.m === m && o.hit);
        continue;
      }
      m.dead = true;
      const shooter = this.players[it.owner];
      const launcher = this.players[m.owner];
      const what = it.shield ? 'el escudo de tu capital' : 'tu antimisiles';
      if (shooter === this.human) this._emit(`🛡 ${what[0].toUpperCase()}${what.slice(1)} ha derribado un misil de ${launcher.name}`, 'good');
      else if (launcher === this.human) this._emit(`Tu misil ha sido derribado por ${shooter.name}`, 'warn');
      else if (this.players[m.targetId] === this.human) this._emit(`🛡 ${shooter.name} ha derribado un misil que iba hacia ti`, 'good');
    }
    this.interceptors = this.interceptors.filter((it) => !it.done);
  }

  /** Impacto: las casillas enemigas del radio quedan libres y sus defensores pierden tropas. */
  _detonate(m) {
    const map = this.map;
    const R = m.radius || CONFIG.missileRadius;
    const cx = map.x(m.to);
    const cy = map.y(m.to);
    const before = new Map(); // id → { tiles, troops } antes del impacto
    const lost = new Map();
    let walled = 0;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy > R * R) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!map.inBounds(x, y)) continue;
        const t = map.index(x, y);
        const o = this.owner[t];
        if (!o || !this._isEnemy(m.owner, o)) continue;
        if (!before.has(o)) before.set(o, { tiles: this.players[o].tiles, troops: this.players[o].troops });
        lost.set(o, (lost.get(o) || 0) + 1);
        // Dentro de las murallas de su capital: mueren tropas, pero la casilla
        // y lo que hay en ella aguantan (doc-1.6)
        if (this.capitalZone(this.players[o], t) === 2) {
          walled++;
          continue;
        }
        this.setOwner(t, 0); // los edificios de esas casillas se destruyen
      }
    }
    // La zona arrasada (doc-2.5): la tierra que queda sin dueño se queda
    // rojiza hasta que alguien la reconquiste (también la que ya era libre)
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy > R * R) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!map.inBounds(x, y)) continue;
        const t = map.index(x, y);
        if (this.owner[t] || !map.isLand(t) || this.scorched[t]) continue;
        this.scorched[t] = 1;
        if (this.trackDirty && this.dirty.length < DIRTY_MAX) this.dirty.push(t);
        else if (this.trackDirty) this.dirtyOverflow = true;
      }
    }
    for (const [o, n] of lost) {
      const v = this.players[o];
      const b = before.get(o);
      const density = b.troops / Math.max(1, b.tiles);
      v.troops = Math.max(0, v.troops - density * n * CONFIG.missileTroopLoss);
      v.lastConqueredBy = m.owner; // si muere por esto, el botín es del lanzador
    }
    // Barcos y buques enemigos alcanzados
    const W = map.width;
    const inBlast = (t) => {
      const dx = (t % W) - cx;
      const dy = ((t / W) | 0) - cy;
      return dx * dx + dy * dy <= (R + 1) * (R + 1);
    };
    for (const boat of this.boats) {
      if (!boat.done && this._isEnemy(m.owner, boat.owner) && inBlast(boat.path[boat.pos])) {
        boat.done = true;
        this.players[boat.owner].boatCount--;
      }
    }
    this.boats = this.boats.filter((b) => !b.done);
    for (const ws of this.warships) {
      if (!ws.dead && this._isEnemy(m.owner, ws.owner) && inBlast(ws.tile)) ws.hp -= 60;
      if (ws.hp <= 0) ws.dead = true;
    }
    this.effects.push({ kind: 'boom', x: cx + 0.5, y: cy + 0.5, r: R, tick: this.ticks });

    const attacker = this.players[m.owner];
    const total = [...lost.values()].reduce((a, b) => a + b, 0) - walled;
    if (attacker === this.human) this._emit(`💥 Impacto: ${total} casillas enemigas arrasadas${walled ? ` (las murallas de una capital aguantan ${walled})` : ''}`, 'good');
    const mine = this.human ? lost.get(this.human.id) : 0;
    if (mine) this._emit(`💥 Un misil de ${attacker.name} ha arrasado ${mine} casillas tuyas`, 'danger');
  }

  // -------------------------------------------------------- buques de guerra

  /** Puerto propio más cercano a `tile` (o null). */
  nearestPort(p, tile) {
    const map = this.map;
    let best = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (b.owner !== p.id || b.kind !== 'port' || !b.level) continue;
      const dx = map.x(b.tile) - map.x(tile);
      const dy = map.y(b.tile) - map.y(tile);
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  _canBuildWarship(p, tile) {
    if (!p.active.port) return { ok: false, reason: p.buildings.port ? 'Tu puerto aún está en obras' : 'Necesitas un puerto para botar buques' };
    // 3 por puerto y 1 más por cada nivel extra de los puertos
    const cap = p.active.port * CONFIG.warshipsPerPort + (p.levels.port - p.active.port);
    if (p.buildings.warship >= cap) {
      return { ok: false, reason: `Máximo ${cap} buques: mejora o construye puertos` };
    }
    const cost = this.buildCost(p, 'warship');
    if (p.gold < cost) return { ok: false, reason: `Te falta oro: un buque cuesta ${formatNumber(cost)}` };
    const map = this.map;
    const inMap = tile >= 0 && tile < map.size;
    // Clic en el mar: esa es su zona para siempre; sale del puerto propio más
    // cercano que dé a ese mismo mar. Clic en tierra: patrulla junto al puerto.
    const sea = inMap && map.terrain[tile] === 0 ? map.masaAgua(tile) : -1;
    let port = null;
    if (sea >= 0) {
      let bestD = Infinity;
      for (const b of this.buildings) {
        if (b.owner !== p.id || b.kind !== 'port' || !b.level || b.water < 0 || map.masaAgua(b.water) !== sea) continue;
        const d = (map.x(b.tile) - map.x(tile)) ** 2 + (map.y(b.tile) - map.y(tile)) ** 2;
        if (d < bestD) {
          bestD = d;
          port = b;
        }
      }
      if (!port) return { ok: false, reason: 'Ningún puerto tuyo da a ese mar' };
    } else port = this.nearestPort(p, inMap ? tile : p.spawnTile);
    const nb = NB_MISC;
    const c = map.neighbors(port.tile, nb);
    for (let k = 0; k < c; k++) {
      if (map.navigable(nb[k])) return { ok: true, reason: '', water: nb[k], zone: sea >= 0 ? tile : nb[k] };
    }
    return { ok: false, reason: 'Ese puerto no tiene agua al lado' };
  }

  /**
   * Bota un buque en `water` (junto a un puerto) con su zona de patrulla
   * `zone`: navega hasta allí y la vigila solo. La zona no se puede cambiar.
   */
  _launchWarship(p, water, zone = water) {
    p.buildings.warship++;
    p.stats.built++;
    const ws = {
      id: this._nextWarshipId++,
      owner: p.id,
      tile: water,
      hp: CONFIG.warshipHp,
      path: null,
      pos: 0,
      progress: 0,
      fireTick: -Infinity,
      fireAt: -1,
      patrol: water,
      nextPatrol: this.ticks + 10,
    };
    this.warships.push(ws);
    if (zone !== water) {
      const path = this._waterPath(water, zone);
      if (path) {
        ws.patrol = zone;
        ws.path = path;
      } else {
        this._notify(p, 'Tu buque no llega a esa zona: patrullará junto a su puerto', 'warn');
        return true;
      }
    }
    this._notify(p, zone !== water ? 'Buque botado: va a su zona y la patrullará siempre' : 'Buque botado: patrullará junto a su puerto', 'good');
    return true;
  }

  /** Ruta por el agua de `from` a `to` (búsqueda en anchura desde el destino). */
  /**
   * Camino por el agua de `from` a `to` (o null). A* con distancia Manhattan
   * algo inflada (×1,25): casi óptimo y explora muy pocas casillas. Las rutas
   * se guardan porque las de comercio entre puertos se repiten mucho.
   */
  _waterPath(from, to, maxNodes = SEARCH.warship, cache = true) {
    if (from === to) return null;
    const map = this.map;
    // Mares distintos: no hace falta buscar
    if (map.masaAgua(from) !== map.masaAgua(to)) return null;
    // El tope de búsqueda forma parte de la clave: «no hay ruta» con un tope
    // corto (comercio) no vale para una búsqueda más larga (buques), ni al revés
    const key = `${from},${to},${maxNodes}`;
    if (cache) {
      const cached = this._pathCache.get(key);
      if (cached !== undefined) return cached;
    }
    // Con tope de casillas exploradas: una ruta que da media vuelta al mundo
    // no merece congelar la partida (se da por imposible)
    // Primero la ruta gruesa (rejilla original) y luego la fina solo por su pasillo
    // (si la gruesa no llega, la fina tampoco: el agua gruesa incluye toda la fina)
    let path = null;
    if (this._coarseCorridor([from], (cell) => cell === this._cellOf(to), maxNodes / AREA)) {
      path = this._astarWater(from, to, maxNodes, true);
      // El pasillo es demasiado estrecho: uno más ancho y, si no, búsqueda fina acotada
      if (!path) {
        this._markCorridor(4);
        path = this._astarWater(from, to, maxNodes, true);
      }
      if (!path) path = this._astarWater(from, to, Math.min(maxNodes, 150000));
    }
    if (cache) {
      // (rendimiento, doc-2.4) Lleno: fuera las 500 más antiguas, no todas
      // (con muchos puertos se vaciaba entera y se volvían a buscar las rutas)
      if (this._pathCache.size >= 4000) {
        let n = 0;
        for (const k of this._pathCache.keys()) {
          this._pathCache.delete(k);
          if (++n >= 500) break;
        }
      }
      this._pathCache.set(key, path);
    }
    return path;
  }

  _astarWater(from, to, maxNodes, corridor = false) {
    const cg = this._cg;
    const W0 = this.map.width;
    const inCorridor = (t) => cg.mark[(((t / W0) | 0) / cg.k | 0) * cg.cw + (((t % W0) / cg.k) | 0)] === cg.markStamp;
    const map = this.map;
    const W = map.width;
    const terrain = map.terrain;
    // Dos sellos: `stamp` = vista (abierta), `done` = cerrada
    const stamp = this._nextStamp();
    const done = this._nextStamp();
    const seen = this._stampArr;
    const parent = this._parent;
    const g = this._queue; // (aquí no hace falta cola)
    const heap = this._pathHeap;
    const nb = NB_BFS;
    const fx = from % W;
    const fy = (from / W) | 0;
    const h = (t) => (Math.abs((t % W) - fx) + Math.abs(((t / W) | 0) - fy)) * 1.25;
    // Se busca de `to` hacia `from` para que el camino salga ya en orden from → to
    heap.clear();
    seen[to] = stamp;
    parent[to] = 0;
    g[to] = 0;
    heap.push(h(to), to);
    let found = false;
    let expanded = 0;
    while (heap.size > 0 && expanded < maxNodes) {
      const t = heap.pop();
      if (seen[t] === done) continue;
      seen[t] = done;
      expanded++;
      if (t === from) {
        found = true;
        break;
      }
      const ng = g[t] + 1;
      const c = map.neighbors(t, nb);
      for (let k = 0; k < c; k++) {
        const n = nb[k];
        if (terrain[n] !== 0 || seen[n] === done) continue;
        if (corridor && !inCorridor(n)) continue;
        if (seen[n] === stamp && g[n] <= ng) continue;
        seen[n] = stamp;
        g[n] = ng;
        parent[n] = this._from(n, t, W);
        heap.push(ng + h(n), n);
      }
    }
    if (!found) return null;
    const path = [];
    for (let t = from; t !== -1; t = this._back(t, W)) path.push(t);
    return Int32Array.from(path);
  }

  /**
   * Rejilla gruesa del agua (una celda = RES×RES casillas, como la rejilla
   * original): con ella se buscan las rutas largas muy deprisa.
   */
  _coarse() {
    if (this._cg) return this._cg;
    const map = this.map;
    const W = map.width;
    const H = map.height;
    const k = RES;
    const cw = Math.ceil(W / k);
    const ch = Math.ceil(H / k);
    const n = cw * ch;
    const water = new Uint8Array(n);
    // Enlaces con la celda de la derecha (east) y la de abajo (south): solo si
    // el agua se toca de verdad en el borde entre las dos. Antes bastaba con
    // que las dos celdas tuvieran algo de agua, y con los ríos la ruta gruesa
    // saltaba de un río a otro por tierra (el Rin y el Danubio, por ejemplo):
    // la búsqueda fina fallaba y caía en la completa, la cara (tirones)
    const east = new Uint8Array(n);
    const south = new Uint8Array(n);
    const terrain = map.terrain;
    for (let y = 0; y < H; y++) {
      const cy = (y / k) | 0;
      const row = cy * cw;
      const lastRow = y % k === k - 1 && y < H - 1;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (terrain[i] !== 0) continue;
        const c = row + ((x / k) | 0);
        water[c] = 1;
        if (x % k === k - 1 && x < W - 1 && terrain[i + 1] === 0) east[c] = 1;
        if (lastRow && terrain[i + W] === 0) south[c] = 1;
      }
    }
    this._cg = {
      k, cw, ch, water, east, south,
      seen: new Uint32Array(n), parent: new Int32Array(n), queue: new Int32Array(n), stamp: 0,
      mark: new Uint32Array(n), markStamp: 0, goal: new Uint32Array(n), goalStamp: 0,
    };
    return this._cg;
  }

  _cellOf(t) {
    const cg = this._coarse();
    const W = this.map.width;
    return (((t / W) | 0) / cg.k | 0) * cg.cw + (((t % W) / cg.k) | 0);
  }

  /**
   * Busca en la rejilla gruesa desde las casillas `starts` hasta una celda que
   * cumpla `isGoal`, y marca como pasillo esa ruta y su contorno. Devuelve si
   * la encontró (si no, o se pasó del tope o el mar no conecta).
   */
  _coarseCorridor(starts, isGoal, maxCells) {
    const cg = this._coarse();
    const { cw, ch, east, south, seen, parent, queue } = cg;
    cg.stamp = cg.stamp >= 0xfffffff0 ? (seen.fill(0), 1) : cg.stamp + 1;
    const st = cg.stamp;
    let head = 0;
    let tail = 0;
    for (const t of starts) {
      const c = this._cellOf(t);
      if (seen[c] === st) continue;
      seen[c] = st;
      parent[c] = -1;
      queue[tail++] = c;
    }
    let found = -1;
    while (head < tail) {
      if (tail > maxCells) return false;
      const c = queue[head++];
      if (isGoal(c)) {
        found = c;
        break;
      }
      const x = c % cw;
      const y = (c / cw) | 0;
      if (x > 0 && east[c - 1] && seen[c - 1] !== st) { seen[c - 1] = st; parent[c - 1] = c; queue[tail++] = c - 1; }
      if (x < cw - 1 && east[c] && seen[c + 1] !== st) { seen[c + 1] = st; parent[c + 1] = c; queue[tail++] = c + 1; }
      if (y > 0 && south[c - cw] && seen[c - cw] !== st) { seen[c - cw] = st; parent[c - cw] = c; queue[tail++] = c - cw; }
      if (y < ch - 1 && south[c] && seen[c + cw] !== st) { seen[c + cw] = st; parent[c + cw] = c; queue[tail++] = c + cw; }
    }
    if (found < 0) return false;
    // Pasillo: la ruta y sus 8 vecinas (la ruta se guarda para ensancharlo)
    const route = (cg.route ??= []);
    route.length = 0;
    for (let c = found; c !== -1; c = parent[c]) route.push(c);
    this._markCorridor(1);
    return true;
  }

  /**
   * Marca como pasillo la última ruta gruesa y las celdas a `r` de ella. Si
   * la búsqueda fina no cabe en el de radio 1, se prueba uno de radio 4 antes
   * de recorrer el mar entero (eso daba tirones de decenas de ms).
   */
  _markCorridor(r) {
    const cg = this._cg;
    const { cw, ch, mark } = cg;
    cg.markStamp = cg.markStamp >= 0xfffffff0 ? (mark.fill(0), 1) : cg.markStamp + 1;
    const ms = cg.markStamp;
    for (const c of cg.route) {
      const x = c % cw;
      const y = (c / cw) | 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= ch) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < cw) mark[yy * cw + xx] = ms;
        }
      }
    }
  }

  /** ¿Son enemigos? (ni la misma nación, ni aliados, ni con un pacto o paz en vigor) */
  _isEnemy(a, b) {
    return a !== b && !this.isAllied(a, b) && !this.pactBetween(a, b);
  }

  /**
   * Buques de guerra autónomos. Cada uno patrulla una zona (al botarlo, la de
   * su puerto; el jugador puede asignarle otra). Por sí solo: dispara a los
   * buques enemigos, hunde los transportes de tropas y captura pesqueros y
   * mercantes; persigue a los intrusos que entren en su zona y, si no hay
   * nadie, navega de un punto a otro de ella. No ataca puertos.
   */
  _updateWarships() {
    if (!this.warships.length) return;
    const map = this.map;
    const r2 = CONFIG.warshipRange * CONFIG.warshipRange;
    const guard2 = CONFIG.warshipGuard * CONFIG.warshipGuard;
    const W = map.width;
    for (const ws of this.warships) {
      if (ws.dead) continue;
      if (!this.players[ws.owner].alive) {
        ws.dead = true;
        continue;
      }
      // Movimiento
      if (ws.path) {
        ws.progress += CONFIG.warshipSpeed;
        while (ws.progress >= 1 && ws.pos < ws.path.length - 1) {
          ws.pos++;
          ws.progress -= 1;
        }
        ws.tile = ws.path[ws.pos];
        if (ws.pos >= ws.path.length - 1) ws.path = null;
      }
      const x = ws.tile % W;
      const y = (ws.tile / W) | 0;
      const dist2 = (t) => {
        const dx = (t % W) - x;
        const dy = ((t / W) | 0) - y;
        return dx * dx + dy * dy;
      };
      // Objetivo a tiro: buques enemigos, luego transportes, luego barcos civiles
      let target = null;
      let kind = '';
      let best = r2 + 1;
      // (rendimiento, doc-2.4: primero la distancia, que es barata, y solo
      // si está a tiro si es enemigo; mismo resultado que al revés)
      for (const other of this.warships) {
        if (other.dead) continue;
        const d = dist2(other.tile);
        if (d < best && this._isEnemy(ws.owner, other.owner)) [best, target, kind] = [d, other, 'warship'];
      }
      if (!target) {
        for (const b of this.boats) {
          if (b.done) continue;
          const d = dist2(b.path[b.pos]);
          if (d < best && this._isEnemy(ws.owner, b.owner)) [best, target, kind] = [d, b, 'boat'];
        }
      }
      if (!target) {
        // Barcos automáticos: se capturan, no se hunden
        for (const m of this.merchants) {
          if (m.done) continue;
          const d = dist2(m.tile);
          if (d < best && this._isEnemy(ws.owner, m.owner)) [best, target, kind] = [d, m, 'merchant'];
        }
      }
      if (!target) {
        this._patrolWarship(ws, guard2);
        continue;
      }
      if (kind === 'merchant') {
        this._captureMerchant(ws, target);
        continue;
      }
      ws.fireTick = this.ticks;
      ws.fireAt = kind === 'boat' ? target.path[target.pos] : target.tile;
      const me = this.players[ws.owner];
      if (kind === 'warship') {
        target.hp -= CONFIG.warshipDamage;
        if (target.hp <= 0) {
          target.dead = true;
          me.stats.sunk++;
          const victim = this.players[target.owner];
          if (me === this.human) this._emit(`Has hundido un buque de ${victim.name}`, 'good', { sfx: 'sink' });
          else if (victim === this.human) this._emit(`${me.name} ha hundido uno de tus buques`, 'danger');
        }
      } else {
        target.done = true;
        const victim = this.players[target.owner];
        victim.boatCount--;
        me.stats.sunk++;
        if (me === this.human) this._emit(`Has hundido un barco de ${victim.name} con ${fmtTroops(target.troops)} tropas`, 'good', { sfx: 'sink' });
        else if (victim === this.human) this._emit(`${me.name} ha hundido tu barco (${fmtTroops(target.troops)} tropas)`, 'danger');
      }
    }
    // Hundidos y buques de naciones eliminadas
    if (this.warships.some((w) => w.dead)) {
      for (const w of this.warships) if (w.dead) this.players[w.owner].buildings.warship--;
      this.warships = this.warships.filter((w) => !w.dead);
    }
    this.boats = this.boats.filter((b) => !b.done);
  }

  /** Sin nadie a tiro: persigue intrusos de su zona o la recorre. */
  _patrolWarship(ws, guard2) {
    if (this.ticks < (ws.nextPatrol || 0)) return;
    const map = this.map;
    const W = map.width;
    const cx = map.x(ws.patrol);
    const cy = map.y(ws.patrol);
    // ¿Algún intruso (buque, transporte o barco civil enemigo) dentro de su zona?
    let prey = -1;
    let best = guard2;
    const body = map.masaAgua(ws.tile);
    const consider = (t, owner) => {
      const dx = (t % W) - cx;
      const dy = ((t / W) | 0) - cy;
      const d = dx * dx + dy * dy;
      if (d >= best || map.masaAgua(t) !== body || !this._isEnemy(ws.owner, owner)) return;
      best = d;
      prey = t;
    };
    for (const o of this.warships) if (!o.dead) consider(o.tile, o.owner);
    for (const b of this.boats) if (!b.done) consider(b.path[b.pos], b.owner);
    for (const m of this.merchants) if (!m.done) consider(m.tile, m.owner);
    if (prey >= 0) {
      ws.nextPatrol = this.ticks + 15; // vuelve a apuntar a menudo: el intruso se mueve
      const path = this._waterPath(ws.tile, prey, SEARCH.fish, false);
      if (path) {
        ws.path = path;
        ws.pos = 0;
        ws.progress = 0;
      }
      return;
    }
    if (ws.path) return;
    ws.nextPatrol = this.ticks + this.rng.int(20, 60);
    // Fuera de su zona: vuelve; dentro: va a otro punto de ella
    const dx = map.x(ws.tile) - cx;
    const dy = map.y(ws.tile) - cy;
    const R = CONFIG.warshipPatrol;
    let path = null;
    if (dx * dx + dy * dy > R * R) path = this._waterPath(ws.tile, ws.patrol, SEARCH.warship, false);
    else path = this._wanderPath(ws.tile, cx, cy, R);
    if (path) {
      ws.path = path;
      ws.pos = 0;
      ws.progress = 0;
    }
  }

  /**
   * Camino corto por el agua desde `from` hasta un punto al azar a menos de
   * R casillas de (cx, cy); si no lo hay, al que más se acerque. Búsqueda en
   * anchura acotada: barata y nunca se pierde.
   */
  _wanderPath(from, cx, cy, R) {
    const map = this.map;
    const W = map.width;
    const terrain = map.terrain;
    const stamp = this._nextStamp();
    const seen = this._stampArr;
    const parent = this._parent;
    const queue = this._queue;
    const nb = NB_BFS;
    let head = 0;
    let tail = 0;
    queue[tail++] = from;
    seen[from] = stamp;
    parent[from] = 0;
    let d = 0; // pasos desde `from`: la cola sale por capas
    let capa = 1; // dónde acaba en la cola la capa `d`
    const near = [];
    let closest = -1;
    let closestD = Infinity;
    while (head < tail) {
      if (head === capa) {
        d++;
        capa = tail;
      }
      const t = queue[head++];
      if (d >= R / 3) {
        const dx = (t % W) - cx;
        const dy = ((t / W) | 0) - cy;
        const dh = dx * dx + dy * dy;
        if (dh <= R * R) near.push(t);
        if (dh < closestD) {
          closestD = dh;
          closest = t;
        }
      }
      if (d >= R) continue;
      const c = map.neighbors(t, nb);
      for (let k = 0; k < c; k++) {
        const n = nb[k];
        if (terrain[n] !== 0 || seen[n] === stamp) continue;
        seen[n] = stamp;
        parent[n] = this._from(n, t, W);
        queue[tail++] = n;
      }
    }
    const goal = near.length ? near[this.rng.int(0, near.length - 1)] : closest;
    if (goal < 0) return null;
    const back = [];
    for (let t = goal; t !== -1; t = this._back(t, W)) back.push(t);
    back.reverse();
    return back.length >= 2 ? Int32Array.from(back) : null;
  }

  // ------------------------------------------------------------------ barcos

  launchBoat(p, tile, troops, { deduct = true } = {}) {
    if (!this.rules.boats) {
      this._notify(p, 'Los desembarcos están desactivados en esta partida', 'warn');
      return false;
    }
    // Sin un puerto terminado no hay barcos (salen de cualquier costa tuya)
    if (!p.active.port) {
      this._notify(p, 'Necesitas un puerto para mandar barcos', 'warn');
      return false;
    }
    if (tile >= 0 && tile < this.map.size && this._truceBlocks(p, this.players[this.owner[tile]])) return false;
    if (this._ceasefireBlocks(p)) return false;
    if (p.boatCount >= p.maxBoats()) {
      this._notify(p, `Ya tienes ${p.maxBoats()} barcos en el mar`, 'warn');
      return false;
    }
    if (deduct) troops = Math.min(troops, Math.floor(p.troops));
    if (!(troops >= 1)) return false; // (también si no es un número)
    if (this.isAllied(p.id, this.owner[tile])) return false;
    const dest = this._findLandingTile(tile);
    if (dest < 0) {
      this._notify(p, 'No hay frontera ni costa a la que llegar', 'warn');
      return false;
    }
    const path = this._findSeaPath(p.id, dest);
    if (!path) {
      this._notify(p, 'No hay frontera ni ruta marítima hasta allí', 'warn');
      return false;
    }
    if (deduct) p.troops -= troops;
    p.boatCount++;
    const targetId = this.owner[dest];
    this.boats.push({
      id: this._nextBoatId++,
      owner: p.id,
      troops,
      path,
      pos: 0,
      progress: 0,
      dest,
      targetId,
      done: false,
    });
    const target = targetId ? this.players[targetId] : null;
    if (target && target === this.human) this._emit(`🚢 ${p.name} envía un barco con ${fmtTroops(troops)} tropas contra ti`, 'danger');
    else if (p === this.human) this._emit(`🚢 Barco en camino con ${fmtTroops(troops)} tropas`, 'info');
    return true;
  }

  _nextStamp() {
    if (this._stamp >= 0xffff) {
      this._stampArr.fill(0);
      this._stamp = 0;
    }
    return ++this._stamp;
  }

  /** Código (para _parent) de la vecina `t` desde la que se llegó a `n`. `W`: ancho del mapa. */
  _from(n, t, W) {
    const d = t - n;
    return d === -1 ? 1 : d === 1 ? 2 : d === -W ? 3 : 4;
  }

  /** La casilla desde la que se llegó a `t` en la última búsqueda (-1 si `t` era el origen). */
  _back(t, W) {
    const c = this._parent[t];
    return c === 0 ? -1 : c === 1 ? t - 1 : c === 2 ? t + 1 : c === 3 ? t - W : t + W;
  }

  /** Casilla costera del mismo dueño más cercana a `tile` (por tierra). */
  _findLandingTile(tile) {
    const map = this.map;
    if (map.coastal[tile]) return tile;
    const o = this.owner[tile];
    const stamp = this._nextStamp();
    const seen = this._stampArr;
    const queue = this._queue;
    const nb = NB_BFS;
    let head = 0;
    let tail = 0;
    queue[tail++] = tile;
    seen[tile] = stamp;
    while (head < tail && head < 20000 * AREA) {
      const t = queue[head++];
      if (map.coastal[t]) return t;
      const c = map.neighbors(t, nb);
      for (let k = 0; k < c; k++) {
        const n = nb[k];
        if (seen[n] === stamp || !map.isLand(n) || this.owner[n] !== o) continue;
        seen[n] = stamp;
        queue[tail++] = n;
      }
    }
    return -1;
  }

  /**
   * Búsqueda en anchura por el agua desde la costa de destino hasta cualquier
   * casilla de agua que toque tierra del jugador. Devuelve la ruta en orden de
   * navegación (origen → destino).
   */
  _findSeaPath(pid, dest) {
    const map = this.map;
    const terrain = map.terrain;
    // Celdas gruesas con agua junto a la costa propia = meta de la ruta gruesa
    const cg = this._coarse();
    cg.goalStamp = cg.goalStamp >= 0xfffffff0 ? (cg.goal.fill(0), 1) : cg.goalStamp + 1;
    const gs = cg.goalStamp;
    const p = this.players[pid];
    const nb0 = NB_MISC;
    for (const t of p.border) {
      if (!map.coastal[t]) continue;
      const c0 = map.neighbors(t, nb0);
      for (let k = 0; k < c0; k++) if (map.navigable(nb0[k])) cg.goal[this._cellOf(nb0[k])] = gs;
    }
    // Solo por agua navegable: un río que no llega al mar no se navega
    const starts = [];
    const c1 = map.neighbors(dest, nb0);
    for (let k = 0; k < c1; k++) if (map.navigable(nb0[k])) starts.push(nb0[k]);
    if (!starts.length) return null;
    if (!this._coarseCorridor(starts, (cell) => cg.goal[cell] === gs, SEARCH.landing / AREA)) return null;
    const W0 = map.width;
    const inCorridor = (t) => cg.mark[(((t / W0) | 0) / cg.k | 0) * cg.cw + (((t % W0) / cg.k) | 0)] === cg.markStamp;
    const seen = this._stampArr;
    const parent = this._parent;
    const queue = this._queue;
    const nb = NB_BFS;
    // Tope de búsqueda: un desembarco no cruza medio planeta (y no congela la partida)
    const cap = SEARCH.landing;
    let found = -1;
    // Primero solo por el pasillo de la ruta gruesa. Si no llega (un estrecho
    // como Ormuz: la ruta gruesa cruza la península por celdas con algo de
    // agua y el pasillo no incluye el canal de verdad), otra vez sin pasillo
    // Pasillo de radio 1, luego de radio 4 y, solo si tampoco, sin pasillo
    for (const widen of [1, 4, 0]) {
      const restrict = widen > 0;
      if (widen > 1) this._markCorridor(widen);
      const stamp = this._nextStamp();
      let head = 0;
      let tail = 0;
      let c = map.neighbors(dest, nb);
      for (let k = 0; k < c; k++) {
        const n = nb[k];
        if (!map.navigable(n) || seen[n] === stamp) continue;
        seen[n] = stamp;
        parent[n] = 0;
        queue[tail++] = n;
      }
      while (head < tail && tail < (restrict ? cap : cap / 3)) {
        const w = queue[head++];
        c = map.neighbors(w, nb);
        for (let k = 0; k < c; k++) {
          const n = nb[k];
          if (terrain[n] !== 0 && this.owner[n] === pid) {
            found = w;
            break;
          }
        }
        if (found >= 0) break;
        for (let k = 0; k < c; k++) {
          const n = nb[k];
          if (terrain[n] !== 0 || seen[n] === stamp || (restrict && !inCorridor(n))) continue;
          seen[n] = stamp;
          parent[n] = this._from(n, w, W0);
          queue[tail++] = n;
        }
      }
      if (found >= 0) break;
    }
    if (found < 0) return null;
    const path = [];
    for (let t = found; t !== -1; t = this._back(t, W0)) path.push(t);
    return Int32Array.from(path);
  }

  _updateBoats() {
    if (!this.boats.length) return;
    for (const boat of this.boats) {
      const p = this.players[boat.owner];
      if (!p.alive) {
        boat.done = true;
        continue;
      }
      boat.progress += CONFIG.boatSpeed * (1 + p.mods.boatSpeed);
      while (boat.progress >= 1 && boat.pos < boat.path.length - 1) {
        boat.pos++;
        boat.progress -= 1;
      }
      if (boat.pos >= boat.path.length - 1) this._landBoat(boat, p);
    }
    this.boats = this.boats.filter((b) => !b.done);
  }

  _landBoat(boat, p) {
    boat.done = true;
    p.boatCount--;
    const dest = boat.dest;
    const o = this.owner[dest];
    if (o === p.id || this.isAllied(p.id, o)) {
      // Llega a casa o a un aliado (la alianza se firmó durante el viaje)
      p.troops += boat.troops;
      return;
    }
    const target = o ? this.players[o] : null;
    // Un pacto o la tregua firmados durante el viaje: no desembarca y las tropas vuelven
    if (target && this._truceBlocks(p, target)) {
      p.troops += boat.troops;
      return;
    }
    // En la zona de una capital con tropas en la reserva, el desembarco choca
    // antes con la guarnición, 1 a 1, como un asedio por tierra (antes entraba
    // con la reserva intacta). Si no la vacía, se pierde contra ella
    const cap = target && target.capital && target.capital.bank >= 1 && target.capital.zone ? target.capital : null;
    if (cap && this.capitalZone(target, dest)) {
      const hit = Math.min(cap.bank, boat.troops);
      cap.bank -= hit;
      boat.troops -= hit;
      if (cap.bank < 1) cap.bank = 0;
      if (cap.bank > 0 || boat.troops < 1) {
        this._notify(p, `Desembarco rechazado por la guarnición de ${target.name}`, 'warn');
        if (target === this.human) this._emit(`🏰 Tu reserva ha rechazado un desembarco de ${p.name} (quedan ${fmtTroops(cap.bank)})`, 'danger', { tile: dest });
        return;
      }
    }
    // La casilla de desembarco se toma como cualquier otra (documento, 05)
    const c = this.conquestCost(dest, target, boat.troops, 1, p);
    if (boat.troops <= c.loss) {
      if (target) target.troops = Math.max(0, target.troops - boat.troops * 0.5);
      this._notify(p, 'Desembarco rechazado', 'warn');
      return;
    }
    boat.troops -= c.loss;
    if (target) target.troops = Math.max(0, target.troops - c.defLoss);
    this.setOwner(dest, p.id);
    p.stats.landings++;
    if (!this.launchAttack(p, o, boat.troops, { deduct: false })) p.troops += boat.troops;
    if (p === this.human) this._emit('Desembarco con éxito', 'good', { sfx: 'land' });
  }

  // -------------------------------------------------------------------- tick

  /** Casillas medias de las naciones vivas (para frenar a las colonias), cada segundo. */
  _updateNationAverage() {
    let n = 0;
    let sum = 0;
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p.alive || p.weak) continue;
      n++;
      sum += p.tiles;
    }
    this.nationAvgTiles = n ? sum / n : 0;
  }

  /** Un turno entero. */
  tick() {
    // Si había un turno a medias (tickPart), se termina ese
    if (!this._midTick && !this._tickStart()) return;
    this._midTick = false;
    this._advance(Infinity);
  }

  /**
   * Un turno por partes, para repartirlo entre fotogramas (en solitario y en
   * línea): hace lo que quepa hasta `deadline` (performance.now()) y devuelve
   * si ha terminado el turno. Cada llamada avanza al menos un paso (un ataque
   * o un bot que piensa), en el mismo orden que tick(): el resultado es
   * idéntico. Entre partes la interfaz solo lee (con sus propias cachés, como
   * en línea) y las órdenes se encolan para el turno siguiente, igual que
   * entre dos turnos.
   */
  tickPart(deadline) {
    if (!this._midTick) {
      if (!this._tickStart()) return true;
      this._midTick = true;
    }
    if (!this._advance(deadline)) return false;
    this._midTick = false;
    return true;
  }

  /**
   * Lo que queda del turno, por etapas: los ataques; obras, barcos, comercio,
   * misiles y trenes; los bots que piensan (uno a uno: hacia el minuto 5 son
   * 40 por turno y alguno busca una ruta por mar, así que de una vez daban
   * tirones de 10-30 ms); y el final. Devuelve si ha terminado.
   */
  _advance(deadline) {
    if (!this._botStage) {
      if (!this._tickAttacks(deadline)) return false;
      this._tickWorld();
      this._botStage = true;
      this._botK = 0;
      if (deadline !== Infinity && performance.now() >= deadline) return false;
    }
    if (!this._tickBots(deadline)) return false;
    this._botStage = false;
    this._tickEnd();
    return true;
  }

  /** ¿Hay un turno a medias (tickPart)? */
  get midTick() {
    return !!this._midTick;
  }

  /** Principio del turno: órdenes, oro, tropas y la lista de ataques. Devuelve si sigue (en juego). */
  _tickStart() {
    if (this.phase === 'ended') return false;
    this.ticks++;
    this._ceasefire = this.phase === 'playing' && this._ceasefireAt(this.ticks);
    this._applyIntents();

    if (this.phase === 'spawn') {
      if (this.ticks >= CONFIG.spawnTicks) this._beginPlaying();
      return false;
    }

    // Orden del tick (documento, 06.3): 1) órdenes (arriba); 2) oro pasivo;
    // 3) límites (el techo se calcula al momento con el territorio y las
    // ciudades terminadas); 4) tropas, con acumulador decimal; 5) ataques en
    // orden estable con su presupuesto y costes; 6) cercos y eliminaciones;
    // después, obras, barcos, comercio, misiles y trenes (oro de eventos)
    if (this.ticks % 10 === 0) this._updateNationAverage();
    if (this.ticks % 600 === 0) this._flushTradeNote();
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p.alive) continue;
      const gb = p.goldBreakdown();
      p.gold += gb.base + gb.tax + gb.workers + gb.bonus;
      p.income.base += gb.base;
      p.income.tax += gb.tax;
      p.income.workers += gb.workers;
      p.income.bonus += gb.bonus;
      // (doc-2.9) Una colonia no atesora más de lo que da su tamaño (el mayor que
      // llegó a tener: si no, al perder casillas perdería también el oro y no
      // dejaría botín)
      if (p.weak && CONFIG.colonyGoldPerArea > 0) {
        const cap = CONFIG.colonyGoldPerArea * (Math.max(p.tiles, p.maxTilesReached) / DOC_AREA);
        if (p.gold > cap) p.gold = cap;
      }
      this._growPopulation(p);
      if (p.capital) this._bankRecruit(p);
      if (p.research && this.ticks >= p.research.end) this._finishResearch(p);
      if (p.gold > p.stats.maxGold) p.stats.maxGold = p.gold;
    }

    this._updateCapitalZones();

    // Cupo de cercos del turno, repartido en turno rotatorio: si siempre
    // empezaba el mismo ataque, las bolsas de los demás podían no
    // comprobarse nunca
    this._annexBudget = ANNEX_VISITS_PER_TICK;
    this._atkN = this.attacks.length;
    this._atkFirst = this._atkN ? this.ticks % this._atkN : 0;
    this._atkK = 0;
    return true;
  }

  /** Los ataques del turno, en orden rotatorio, hasta `deadline`. Devuelve si están todos. */
  _tickAttacks(deadline) {
    const na = this._atkN;
    const first = this._atkFirst;
    while (this._atkK < na) {
      this._processAttack(this.attacks[(first + this._atkK++) % na]);
      if (deadline !== Infinity && this._atkK < na && performance.now() >= deadline) return false;
    }
    return true;
  }

  /** Después de los ataques: obras, barcos, comercio, misiles, trenes, efectos y peticiones. */
  _tickWorld() {
    this.attacks = this.attacks.filter((a) => !a.done);

    this._updateSites();
    // (doc-2.17) Con alto el fuego, los desembarcos y los buques esperan donde
    // están; los misiles que ya volaban, caen
    if (!this._ceasefire) this._updateBoats();
    this._updateMerchants();
    if (!this._ceasefire) this._updateWarships();
    this._updateMissiles();
    this._updateTrains();
    if (this.effects.length && this.effects[0].tick < this.ticks - 30) {
      this.effects = this.effects.filter((e) => e.tick >= this.ticks - 30);
    }
    this._processRequests();
    if (this.emojis.length && this.emojis[0].tick < this.ticks - CONFIG.emojiTicks) {
      this.emojis = this.emojis.filter((e) => e.tick >= this.ticks - CONFIG.emojiTicks);
    }
  }

  /** Los bots a los que les toca pensar, en orden, hasta `deadline`. Devuelve si han acabado todos. */
  _tickBots(deadline) {
    const bots = this.bots;
    while (this._botK < bots.length) {
      const bot = bots[this._botK++];
      if (!bot.player.alive || this.ticks < bot.nextThink) continue;
      bot.think();
      bot.nextThink = this.ticks + Math.round(this.rng.int(CONFIG.botThinkMin, CONFIG.botThinkMax) * bot.thinkScale);
      if (deadline !== Infinity && this._botK < bots.length && performance.now() >= deadline) return false;
    }
    return true;
  }

  /** El final del turno: eliminaciones, capitales movidas, bonos, lugares y victoria. */
  _tickEnd() {
    this._checkEliminations();
    if (this._capitalMoves.length) this._relocateCapitals();
    if (this._buffed.size) this._expireBuffs();
    if (this._lugarRespawns.length && this._lugarRespawns[0] <= this.ticks) {
      this._lugarRespawns.shift();
      // Sin sitio ahora: se vuelve a probar dentro de 30 s
      if (!this._spawnLugar()) this._queueLugar(this.ticks + 300);
    }
    if (this._disputeAt && this.ticks >= this._disputeAt) this._tickDispute();
    this._checkVictory();
    this._flushBuildingNews();
    if (this.trace) this.trace.onTick(this);
    // (doc-2.17) Entre turnos, lo que valga para el siguiente: las órdenes que se den ahora se aplican en él
    const cease = this.phase === 'playing' && this._ceasefireAt(this.ticks + 1);
    if (cease !== this._ceasefire) {
      this._ceasefire = cease;
      // (el principio lo anuncia la interfaz al acabar el parón: aquí todavía no ha empezado para quien mira)
      if (!cease) this._emit('⚔ Fin del alto el fuego: vuelve la guerra', 'warn', { sfx: 'guerra' });
    }
  }

  _beginPlaying() {
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      // Quien se rindió durante el despliegue ya está fuera: no se le sitúa
      if (p.spawned || !p.alive) continue;
      const t = this.findSpawnTile();
      if (t >= 0) this.spawnPlayer(p, t);
      else p.alive = false;
    }
    this.phase = 'playing';
    this._foundCapitals();
    this._placeCapitals();
    this._placeLugares();
    // (doc-2.16) Puntos en disputa: la primera ronda, a los 2 min de empezar
    if (this.rules.disputes && this.points.some((pt) => pt.kind !== 'capital')) {
      this._disputeAt = this.ticks + DISPUTA.first;
      this._disputeNations = this.players.filter((p) => p && p.alive && !p.weak).length;
    }
    for (const bot of this.bots) bot.nextThink = this.ticks + this.rng.int(1, CONFIG.botThinkMax);
    this._emit('¡Comienza la conquista!', 'good', { sfx: 'start' });
    const h = this.human;
    if (h && h.alive && h.capital) this._emit('🏰 Tu ayuntamiento está donde empezaste. Si prefieres otro sitio, muévelo gratis con «Mover» en su panel', 'info', { tile: h.capital.tile });
    else if (h && h.alive && this.rules.capitals && !h.capital) this._emit('🏰 Funda tu capital: pulsa «Capital» y elige dónde, dentro de tu territorio. Hasta entonces no puedes construir', 'info', { capital: true });
  }

  _checkEliminations() {
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p.alive || p.tiles > 0) continue;
      p.alive = false;
      p.eliminatedTick = this.ticks;
      p.troops = 0;
      p.workers = 0;
      // Botín: el oro del eliminado y una recompensa pasan a quien le quitó la
      // última casilla (con su lluvia de monedas allí donde cayó)
      const killer = this.players[p.lastConqueredBy];
      let loot = 0;
      const lt = p.lastTile;
      const lx = lt >= 0 ? this.map.x(lt) + 0.5 : 0;
      const ly = lt >= 0 ? this.map.y(lt) + 0.5 : 0;
      if (killer && killer.alive) {
        killer.stats.kills++;
        if (p.weak) killer.stats.colonies++;
        else killer.stats.nations++;
        // Documento (04.1, 05.3): quien conquista por completo a un rival se queda
        // con su oro; desde doc-2.9, con una parte (CONFIG.lootShare)
        loot = Math.floor(Math.max(0, p.gold) * CONFIG.lootShare);
        killer.gold += loot;
        killer.income.loot += loot;
        if (lt >= 0) this.effects.push({ kind: 'loot', x: lx, y: ly, gold: loot, owner: killer.id, weak: p.weak, tick: this.ticks });
      }
      p.gold = 0;
      for (const atk of [...p.attacks.values()]) this._endAttack(atk);
      for (const id of p.allies) this.players[id].allies.delete(p.id);
      if (p.allies.size) this.diploVersion++;
      p.allies.clear();
      this.requests = this.requests.filter((r) => r.from !== p.id && r.to !== p.id);
      for (const b of this.boats) if (b.owner === p.id) b.done = true;
      this.boats = this.boats.filter((b) => !b.done);
      p.boatCount = 0;
      if (p === this.human) this._emit(p.surrendered ? '🏳️ Te has rendido' : 'Has sido derrotado', 'danger');
      else if (p.surrendered) this._emit(`🏳️ ${p.name} se ha rendido`, 'info', { bot: !p.isHuman, who: [p.id] });
      else if (killer && killer === this.human) {
        this._emit(`🏆 Has conquistado ${p.name}: +${formatNumber(loot)} de oro`, 'good', { sfx: p.weak ? 'conquerColony' : 'conquer', loot, x: lx, y: ly, weak: p.weak, momento: p.weak ? 'colonia' : 'nacion', nombre: p.name, botin: loot });
      } else {
        // `bot`: la muerte de un bot no va al recuadro de avisos (solo la de jugadores)
        // (C4) Las naciones, con quién cae y quién la tumba (las colonias no se avisan)
        this._emit(`${p.name} ha sido eliminado`, 'info', { bot: !p.isHuman, ...(p.weak ? null : { sfx: 'fall', who: killer ? [p.id, killer.id] : [p.id] }) });
      }
    }
  }

  /** Oro ingresado por minuto (todas las fuentes), medido sobre el último minuto. */
  incomePerMin(p) {
    const h = p.incomeHist;
    if (!h || h.length < 2) return 0;
    return ((h[h.length - 1] - h[0]) * 6) / (h.length - 1);
  }

  _totalIncome(p) {
    // Todas las fuentes (antes faltaban el territorio y la pesca: el oro por
    // minuto de la clasificación y de la victoria económica salía por debajo)
    let sum = 0;
    for (const v of Object.values(p.income)) sum += v;
    return sum;
  }

  /** Puntuación de supervivencia: territorio, eliminaciones y oro ganado. */
  survivalScore(p) {
    if (!p.alive) return 0;
    return Math.round((p.tiles / this.map.landCount) * 1000 + p.stats.kills * 20 + this._totalIncome(p) / 20000);
  }

  /** Minutos de partida de la regla de tiempo (supervivencia sin límite: 20). */
  _timeLimitMin() {
    if (this.rules.timeLimitMin > 0) return this.rules.timeLimitMin;
    return this.rules.victory === 'supervivencia' ? CONFIG.survivalDefaultMin : 0;
  }

  /** Estado del objetivo de la partida, para la barra superior. */
  victoryStatus() {
    const mode = this.rules.victory;
    const alive = this.alivePlayers();
    if (mode === 'capitales') {
      const caps = this.points.filter((pt) => pt.kind === 'capital');
      const need = Math.max(1, Math.ceil(caps.length * CONFIG.capitalShare));
      let best = null;
      let bestN = -1;
      for (const p of alive) {
        const n = caps.filter((pt) => this.owner[pt.tile] === p.id).length;
        if (n > bestN) {
          bestN = n;
          best = p;
        }
      }
      return { mode, leader: best, value: bestN, goal: need };
    }
    if (mode === 'economia') {
      let best = null;
      let bestV = -1;
      for (const p of alive) {
        const v = this.incomePerMin(p);
        if (v > bestV) {
          bestV = v;
          best = p;
        }
      }
      return { mode, leader: best, value: bestV, goal: CONFIG.economyGoalPerMin };
    }
    if (mode === 'supervivencia') {
      let best = null;
      let bestV = -1;
      for (const p of alive) {
        const v = this.survivalScore(p);
        if (v > bestV) {
          bestV = v;
          best = p;
        }
      }
      return { mode, leader: best, value: bestV, goal: 0 };
    }
    const leader = this.leader();
    return { mode: 'dominio', leader, value: leader ? leader.tiles / this.map.landCount : 0, goal: this.rules.winShare };
  }

  _win(p, text, reason) {
    this.winner = p;
    this.winReason = reason;
    this.phase = 'ended';
    this._emit(p === this.human ? `¡Victoria! ${text}` : `${p.name}: ${text.toLowerCase()}`, p === this.human ? 'good' : 'danger');
  }

  /** Capitales que controla cada nación (id → número) y cuántas hacen falta. */
  _capitalCounts() {
    const counts = new Map();
    let total = 0;
    for (const pt of this.points) {
      if (pt.kind !== 'capital') continue;
      total++;
      const o = this.owner[pt.tile];
      if (o) counts.set(o, (counts.get(o) || 0) + 1);
    }
    return { counts, need: Math.max(1, Math.ceil(total * CONFIG.capitalShare)) };
  }

  /**
   * Victorias de capitales y de economía: hay que sostener el objetivo un
   * tiempo. Cada nación que lo cumple lleva su propio plazo (si dos se turnan
   * el primer puesto, ninguna pierde lo aguantado); gana la que antes llegue
   * al final. `goalHolder` es la más cercana a ganar (para la barra superior).
   */
  _checkAltVictory() {
    const mode = this.rules.victory;
    if (mode !== 'capitales' && mode !== 'economia') return false;
    const hold = mode === 'capitales' ? CONFIG.capitalHoldTicks : CONFIG.economyHoldTicks;
    const caps = mode === 'capitales' ? this._capitalCounts() : null;
    const goal = caps ? caps.need : CONFIG.economyGoalPerMin;
    const holders = this.goalHolders;
    let best = null;
    for (const p of this.alivePlayers()) {
      const value = caps ? caps.counts.get(p.id) || 0 : this.incomePerMin(p);
      if (value < goal) {
        holders.delete(p.id);
        continue;
      }
      if (!holders.has(p.id)) {
        holders.set(p.id, this.ticks);
        // Un aviso por nación como mucho cada minuto (aunque entre y salga del objetivo)
        const last = this._goalAnnounced.get(p.id);
        if (last === undefined || this.ticks - last >= 600) {
          this._goalAnnounced.set(p.id, this.ticks);
          if (p === this.human) this._emit(caps ? `⭐ Controlas ${value} capitales: aguanta ${hold / 10} s para ganar` : `💰 Tus ingresos alcanzan el objetivo: aguanta ${hold / 600} min para ganar`, 'good');
          else this._emit(caps ? `⭐ ${p.name} controla ${value} capitales: si aguanta ${hold / 10} s, gana` : `💰 ${p.name} alcanza la supremacía económica: si la mantiene ${hold / 600} min, gana`, 'danger');
        }
      }
      const since = holders.get(p.id);
      if (!best || since < best.since) best = { id: p.id, since };
    }
    // Quien ya no está vivo deja de contar
    for (const id of [...holders.keys()]) if (!this.players[id] || !this.players[id].alive) holders.delete(id);
    this.goalHolder = best;
    if (best && this.ticks - best.since >= hold) {
      this._win(this.players[best.id], caps ? 'Controlas las capitales del mapa' : 'Supremacía económica', mode);
      return true;
    }
    return false;
  }

  /**
   * Victoria por dominio con aviso (doc-2.8): quien llega a winShare del
   * mundo tiene que aguantarlo dominionHoldTicks (45 s); todos lo ven venir
   * (avisos al 35 % y al 45 %, y la cuenta atrás) y los bots se vuelcan
   * contra él. Si baja de winShare, la cuenta se cancela. Devuelve true si
   * alguien gana.
   */
  _checkDominion(top, need) {
    const land = this.map.landCount;
    const share = Math.round(this.rules.winShare * 100);
    const d = this.dominion;
    if (d) {
      const p = this.players[d.id];
      if (!p || !p.alive || p.tiles < need) {
        this.dominion = null;
        if (p && p.alive) this._emit(p === this.human ? `Has bajado del ${share} %: se cancela tu cuenta atrás` : `${p.name} baja del ${share} %: se cancela su victoria`, p === this.human ? 'danger' : 'good');
      }
    }
    if (!this.dominion && top && top.tiles >= need) {
      this.dominion = { id: top.id, since: this.ticks };
      const s = Math.round(CONFIG.dominionHoldTicks / 10);
      this._emit(top === this.human ? `🏆 Tienes el ${share} % del mapa: aguántalo ${s} s y ganas` : `⚠️ ${top.name} tiene el ${share} % del mapa: si lo aguanta ${s} s, gana`, top === this.human ? 'good' : 'danger');
    }
    if (this.dominion && this.ticks - this.dominion.since >= CONFIG.dominionHoldTicks) {
      const p = this.players[this.dominion.id];
      this.winner = p;
      this.winReason = 'dominio';
      this.phase = 'ended';
      this._emit(p === this.human ? '¡Victoria! Dominas el mundo' : `${p.name} domina el mapa`, p === this.human ? 'good' : 'danger');
      return true;
    }
    // Avisos previos: una vez por nación y umbral
    if (top && !this.dominion) {
      for (const k of CONFIG.dominionWarnAt) {
        if (top.tiles < need * k) continue;
        const key = `${top.id}:${k}`;
        if (this._dominionWarned.has(key)) continue;
        this._dominionWarned.add(key);
        const pct = Math.round(this.rules.winShare * k * 100);
        this._emit(top === this.human ? `Tienes el ${pct} % del mapa: al ${share} % empieza tu cuenta atrás para ganar` : `⚠️ ${top.name} ya tiene el ${pct} % del mapa (al ${share} % empieza su cuenta atrás)`, top === this.human ? 'good' : 'danger');
      }
    }
    return false;
  }

  /** Segundos que le faltan a quien tiene el dominio para ganar (o null). */
  dominionLeft() {
    if (!this.dominion) return null;
    return Math.max(0, Math.ceil((this.dominion.since + CONFIG.dominionHoldTicks - this.ticks) / 10));
  }

  /**
   * Quién va en cabeza al acabar el tiempo, según el objetivo de la partida:
   * capitales, ingresos o territorio (y, a igualdad, territorio y luego id).
   */
  _timeLimitWinner() {
    const mode = this.rules.victory;
    const caps = mode === 'capitales' ? this._capitalCounts().counts : null;
    const key = (p) => (caps ? caps.get(p.id) || 0 : mode === 'economia' ? this.incomePerMin(p) : p.tiles);
    return this.alivePlayers().sort((a, b) => key(b) - key(a) || b.tiles - a.tiles || a.id - b.id)[0] || null;
  }

  _checkVictory() {
    // Ingresos del último minuto (cada 10 s se guarda el total acumulado)
    if (this.ticks % 100 === 0) {
      for (let i = 1; i < this.players.length; i++) {
        const p = this.players[i];
        if (!p.alive) continue;
        p.incomeHist.push(this._totalIncome(p));
        if (p.incomeHist.length > 7) p.incomeHist.shift();
      }
    }
    // (doc-2.17) Con alto el fuego nadie puede impedirlo: las cuentas atrás de
    // victoria (dominio, capitales, economía) esperan a que vuelva la guerra
    if (this._ceasefire) {
      if (this.dominion) this.dominion.since++;
      for (const [id, since] of this.goalHolders) this.goalHolders.set(id, since + 1);
    }
    if (this._checkAltVictory()) return;
    // Supervivencia: al acabar el tiempo gana la mejor puntuación entre los vivos
    const limit = this._timeLimitMin();
    if (this.rules.victory === 'supervivencia' && this.ticks >= CONFIG.spawnTicks + limit * 600) {
      const st = this.victoryStatus();
      if (st.leader) {
        this._win(st.leader, `Has sobrevivido con la mejor puntuación (${st.value})`, 'supervivencia');
        return;
      }
    }
    // Límite de tiempo (regla): al acabar, gana quien vaya en cabeza según el
    // objetivo de la partida (territorio, capitales o ingresos)
    if (this.rules.victory !== 'supervivencia' && this.rules.timeLimitMin > 0 && this.ticks >= CONFIG.spawnTicks + this.rules.timeLimitMin * 600) {
      const best = this._timeLimitWinner();
      if (best) {
        this.winner = best;
        this.winReason = 'tiempo';
        this.phase = 'ended';
        this._emit(best === this.human ? '¡Se acabó el tiempo y vas en cabeza: victoria!' : `Se acabó el tiempo: ${best.name} va en cabeza`, best === this.human ? 'good' : 'danger');
        return;
      }
    }
    const need = this.map.landCount * this.rules.winShare;
    let alive = 0;
    let last = null;
    let top = null;
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p.alive) continue;
      alive++;
      last = p;
      if (!top || p.tiles > top.tiles) top = p;
    }
    // Las últimas cayeron en el mismo turno: gana la que más aguantó (antes la
    // partida no terminaba nunca)
    if (alive === 0 && this.players.length > 2) {
      let best = null;
      for (let i = 1; i < this.players.length; i++) {
        const p = this.players[i];
        const w = p.weak ? 1 : 0;
        const bw = best && best.weak ? 1 : 0;
        if (!best || w < bw || (w === bw && (p.eliminatedTick || 0) > (best.eliminatedTick || 0))) best = p;
      }
      this.winner = best;
      this.winReason = 'ultimo';
      this.phase = 'ended';
      this._emit(best === this.human ? 'Has sido la última nación en caer: victoria' : `${best.name} ha sido la última nación en caer`, best === this.human ? 'good' : 'danger');
      return;
    }
    // Último en pie: gana en el acto
    if (alive === 1 && this.players.length > 2) {
      this.winner = last;
      this.winReason = last.tiles >= need ? 'dominio' : 'ultimo';
      this.phase = 'ended';
      this._emit(last === this.human ? '¡Victoria! Dominas el mundo' : `${last.name} domina el mapa`, last === this.human ? 'good' : 'danger');
      return;
    }
    if (this._checkDominion(top, need)) return;
    // Si solo quedan naciones aliadas entre sí, gana la alianza
    if (alive > 1) {
      const rest = this.alivePlayers();
      const allAllied = rest.every((a) => rest.every((b) => a === b || a.allies.has(b.id)));
      if (allAllied) {
        rest.sort((a, b) => b.tiles - a.tiles);
        this.winner = rest[0];
        this.winningAlliance = rest;
        this.winReason = 'alianza';
        this.phase = 'ended';
        const human = rest.find((p) => p === this.human);
        this._emit(
          human ? '¡Victoria en alianza!' : `La alianza de ${rest.map((p) => p.name).join(', ')} domina el mapa`,
          human ? 'good' : 'danger',
        );
      }
    }
  }

  // -------------------------------------------------------------- diplomacia

  isAllied(a, b) {
    if (!a || !b || a === b) return false;
    const p = this.players[a];
    return !!p && p.allies.has(b);
  }

  isTraitor(p) {
    return p.traitorUntil > this.ticks;
  }

  /** Nación con más territorio. */
  leader() {
    let best = null;
    for (let i = 1; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.alive && (!best || p.tiles > best.tiles)) best = p;
    }
    return best;
  }

  pendingRequest(fromId, toId) {
    return this.requests.find((r) => r.from === fromId && r.to === toId) || null;
  }

  /** ¿Puede `p` proponer alianza a `target` ahora mismo? Si no, explica por qué. */
  canPropose(p, target) {
    if (!this.rules.alliances) return { ok: false, reason: 'Las alianzas están desactivadas en esta partida' };
    if (!target || target === p || !target.alive) return { ok: false, reason: 'No disponible' };
    if (target.weak || p.weak) return { ok: false, reason: 'Las colonias no firman alianzas' };
    if (p.allies.has(target.id)) return { ok: false, reason: 'Ya sois aliados' };
    if (this.pendingRequest(p.id, target.id)) return { ok: false, reason: 'Propuesta enviada' };
    if (p.allies.size >= CONFIG.maxAllies) return { ok: false, reason: `Máximo ${CONFIG.maxAllies} aliados` };
    if (target.allies.size >= CONFIG.maxAllies) return { ok: false, reason: `${target.name} ya tiene ${CONFIG.maxAllies} aliados` };
    const wait = (p.requestCooldown.get(target.id) || 0) - this.ticks;
    if (wait > 0) return { ok: false, reason: `Rechazada hace poco (espera ${Math.ceil(wait / 10)} s)` };
    return { ok: true, reason: '' };
  }

  proposeAlliance(p, target) {
    const check = this.canPropose(p, target);
    if (!check.ok) {
      this._notify(p, check.reason, 'warn');
      return false;
    }
    // Si el otro ya nos lo había propuesto, se firma directamente
    if (this.pendingRequest(target.id, p.id)) return this._formAlliance(p, target);
    const req = {
      from: p.id,
      to: target.id,
      expires: this.ticks + CONFIG.allianceRequestTicks,
      decideAt: target.isHuman ? Infinity : this.ticks + this.rng.int(10, 40),
    };
    this.requests.push(req);
    if (target === this.human) {
      this._emit(`🤝 ${p.name} te propone una alianza`, 'request', { fromId: p.id });
    } else if (p === this.human) {
      this._emit(`Propuesta de alianza enviada a ${target.name}`, 'info');
    }
    return true;
  }

  respondAlliance(p, from, accept) {
    if (!from) return false;
    const req = this.pendingRequest(from.id, p.id);
    if (!req) return false;
    this.requests = this.requests.filter((r) => r !== req);
    if (accept && from.alive && p.alive && p.allies.size < CONFIG.maxAllies && from.allies.size < CONFIG.maxAllies) {
      return this._formAlliance(p, from);
    }
    from.requestCooldown.set(p.id, this.ticks + CONFIG.rejectCooldownTicks);
    if (from === this.human) this._emit(`${p.name} rechaza tu alianza`, 'warn');
    this.brains.get(from.id)?.onRejected(p);
    return false;
  }

  _formAlliance(a, b) {
    a.allies.add(b.id);
    b.allies.add(a.id);
    a.stats.alliances++;
    b.stats.alliances++;
    // La IA celebra la alianza con un jugador
    if (a.isHuman !== b.isHuman) this._botEmote(a.isHuman ? b : a, ['🤝', '❤️', '👍'], (a.isHuman ? a : b).id, 0.8);
    this.requests = this.requests.filter((r) => !((r.from === a.id && r.to === b.id) || (r.from === b.id && r.to === a.id)));
    // La paz detiene los ataques entre ambos y devuelve las tropas
    const ab = a.attacks.get(b.id);
    if (ab) this._endAttack(ab);
    const ba = b.attacks.get(a.id);
    if (ba) this._endAttack(ba);
    this.diploVersion++;
    const human = a === this.human ? a : b === this.human ? b : null;
    if (human) {
      const other = human === a ? b : a;
      this._emit(`🤝 Alianza firmada con ${other.name}`, 'good', { sfx: 'alliance' });
    } else {
      // (C4) Con quiénes: la interfaz decide si sale en pantalla o solo en el historial
      this._emit(`🤝 ${a.name} y ${b.name} forman una alianza`, 'info', { who: [a.id, b.id] });
    }
    this.brains.get(a.id)?.onAllied(b);
    this.brains.get(b.id)?.onAllied(a);
    return true;
  }

  breakAlliance(p, other) {
    if (!other || !p.allies.has(other.id)) return false;
    p.allies.delete(other.id);
    other.allies.delete(p.id);
    p.traitorUntil = this.ticks + CONFIG.traitorTicks;
    p.betrayals++;
    this.diploVersion++;
    if (p === this.human) this._emit(`Has roto la alianza con ${other.name}. Eres traidor durante ${CONFIG.traitorTicks / 10} s`, 'warn');
    else if (other === this.human) this._emit(`💔 ${p.name} ha roto vuestra alianza`, 'danger', { sfx: 'betray' });
    else this._emit(`💔 ${p.name} traiciona a ${other.name}`, 'info', { who: [p.id, other.id] });
    this.brains.get(other.id)?.onBetrayed(p);
    return true;
  }

  /** Envía una fracción de tropas u oro a un aliado. */
  donate(p, target, resource, ratio) {
    if (!target || !p.allies.has(target.id) || !target.alive) {
      this._notify(p, 'Solo puedes enviar ayuda a tus aliados', 'warn');
      return false;
    }
    const key = resource === 'gold' ? 'gold' : 'troops';
    const amount = Math.floor(p[key] * clamp(ratio, 0, 1));
    if (!(amount >= 1)) return false; // (también si no es un número)
    p[key] -= amount;
    target[key] += amount;
    if (key === 'gold') target.income.gifts += amount;
    const what = key === 'gold' ? `${formatNumber(amount)} de oro` : `${fmtTroops(amount)} tropas`;
    if (p === this.human) this._emit(`Has enviado ${what} a ${target.name}`, 'info');
    if (target === this.human) this._emit(`${p.name} te envía ${what}`, 'good', { sfx: 'coin' });
    return true;
  }

  /**
   * Emoji de `p` (a una nación, `targetId`, o a todos, 0): sale en un globo
   * sobre su nación. No cambia la partida (no gasta azar); como mucho uno
   * cada CONFIG.emojiCooldownTicks.
   */
  sendEmoji(p, targetId, emoji) {
    if (!p || !p.alive || !EMOJI_CHARS.has(emoji) || this.ticks - p.lastEmojiTick < CONFIG.emojiCooldownTicks) return false;
    p.lastEmojiTick = this.ticks;
    this.emojis.push({ from: p.id, to: targetId || 0, emoji, tick: this.ticks });
    const target = this.players[targetId];
    if (target && target === this.human) this._emit(`${p.name} te envía ${emoji}`, 'info', { emoji: true });
    // A todos, de otra persona (en línea): también en los avisos
    else if (!targetId && p.isHuman && p !== this.human) this._emit(`${p.name}: ${emoji}`, 'info', { emoji: true });
    if (target) this.brains.get(target.id)?.onEmoji(p, emoji);
    return true;
  }

  /**
   * La IA reacciona con un emoji a lo que pasa (la atacan, toma o pierde una
   * capital, firma una alianza). Sin gastar el azar de la partida (un hash del
   * turno), como mucho uno cada 30 s por nación y uno cada 2 s entre todas.
   */
  _botEmote(p, emojis, toId = 0, chance = 1) {
    if (!p || p.isHuman || p.weak || !p.alive) return false;
    if (this.ticks - (p.lastEmojiTick ?? -1e9) < 300 || this.ticks - (this._botEmoteAt ?? -1e9) < 20) return false;
    const h = (Math.imul(this.ticks + 1, 2654435761) ^ Math.imul(p.id + 7, 40503) ^ Math.imul(toId + 3, 69069)) >>> 0;
    if ((h % 1000) / 1000 >= chance) return false;
    const list = Array.isArray(emojis) ? emojis : [emojis];
    if (!this.sendEmoji(p, toId, list[(h >>> 10) % list.length])) return false;
    this._botEmoteAt = this.ticks;
    return true;
  }

  // ------------------------------------------ pactos, paz y ayuda

  pactBetween(a, b) {
    for (const pc of this.pacts) if ((pc.a === a && pc.b === b) || (pc.a === b && pc.b === a)) return pc;
    return null;
  }

  pendingOffer(fromId, toId, kind) {
    return this.offers.find((o) => o.from === fromId && o.to === toId && o.kind === kind) || null;
  }

  /** ¿Están `a` y `b` en guerra (algún ataque activo entre ambos)? */
  atWar(a, b) {
    const x = a.attacks.get(b.id);
    const y = b.attacks.get(a.id);
    return !!((x && !x.done) || (y && !y.done));
  }

  /** ¿Puede `p` ofrecer `kind` ('pact' | 'peace') a `target`? */
  canOffer(p, target, kind) {
    if (!target || target === p || !target.alive || !p.alive) return { ok: false, reason: 'No disponible' };
    if (target.weak || p.weak) return { ok: false, reason: 'Las colonias no firman acuerdos' };
    if (p.allies.has(target.id)) return { ok: false, reason: 'Ya sois aliados' };
    if (this.pactBetween(p.id, target.id)) return { ok: false, reason: 'Ya tenéis un acuerdo en vigor' };
    if (this.pendingOffer(p.id, target.id, kind)) return { ok: false, reason: 'Oferta enviada' };
    if (kind === 'peace' && !this.atWar(p, target)) return { ok: false, reason: 'No estáis en guerra' };
    const wait = (p.requestCooldown.get(`${kind}:${target.id}`) || 0) - this.ticks;
    if (wait > 0) return { ok: false, reason: `Rechazada hace poco (espera ${Math.ceil(wait / 10)} s)` };
    return { ok: true, reason: '' };
  }

  /** Ofrece un pacto de no agresión (5 min) o la paz (2 min, con tributo opcional en oro). */
  makeOffer(p, target, kind, tribute = 0) {
    const check = this.canOffer(p, target, kind);
    if (!check.ok) {
      this._notify(p, check.reason, 'warn');
      return false;
    }
    // Si el otro ya nos ofreció lo mismo, se firma directamente
    if (this.pendingOffer(target.id, p.id, kind)) return this.respondOffer(p, target, kind, true);
    const t = kind === 'peace' ? clamp(Number(tribute) || 0, 0, 0.5) : 0;
    this.offers.push({ kind, from: p.id, to: target.id, tribute: t, expires: this.ticks + CONFIG.offerTicks, decideAt: target.isHuman ? Infinity : this.ticks + this.rng.int(10, 40) });
    if (target === this.human) {
      const gold = t ? ` y ${formatNumber(Math.floor(p.gold * t))} de oro` : '';
      const text = kind === 'pact' ? `📜 ${p.name} te propone un pacto de no agresión (${CONFIG.pactTicks / 600} min)` : `🕊 ${p.name} te ofrece la paz${gold}`;
      this._emit(text, 'request', { fromId: p.id, offer: kind });
    } else if (p === this.human) {
      this._emit(kind === 'pact' ? `Pacto de no agresión propuesto a ${target.name}` : `Oferta de paz enviada a ${target.name}`, 'info', { feedback: true });
    }
    return true;
  }

  /** `p` responde a la oferta `kind` de `from`. */
  respondOffer(p, from, kind, accept) {
    if (!from) return false;
    const offer = this.pendingOffer(from.id, p.id, kind);
    if (!offer) return false;
    this.offers = this.offers.filter((o) => o !== offer && !(o.from === p.id && o.to === from.id && o.kind === kind));
    if (!accept || !from.alive || !p.alive || this.pactBetween(p.id, from.id)) {
      from.requestCooldown.set(`${kind}:${p.id}`, this.ticks + CONFIG.offerCooldownTicks);
      if (from === this.human) this._emit(`${p.name} rechaza tu ${kind === 'pact' ? 'pacto' : 'oferta de paz'}`, 'warn');
      return false;
    }
    // Firmado: se acaban los ataques entre ambos (las tropas vuelven)
    const ab = from.attacks.get(p.id);
    if (ab && !ab.done) this._endAttack(ab);
    const ba = p.attacks.get(from.id);
    if (ba && !ba.done) this._endAttack(ba);
    this.pacts.push({ a: from.id, b: p.id, kind, until: this.ticks + (kind === 'pact' ? CONFIG.pactTicks : CONFIG.peaceTicks) });
    from.stats.pacts++;
    p.stats.pacts++;
    let paid = 0;
    if (kind === 'peace' && offer.tribute > 0) {
      paid = Math.floor(from.gold * offer.tribute);
      from.gold -= paid;
      p.gold += paid;
      p.income.gifts += paid;
    }
    this.diploVersion++;
    const human = from === this.human ? from : p === this.human ? p : null;
    if (human) {
      const other = human === from ? p : from;
      const gold = paid ? (human === p ? ` (+${formatNumber(paid)} de oro)` : ` (pagas ${formatNumber(paid)} de oro)`) : '';
      this._emit(kind === 'pact' ? `📜 Pacto de no agresión con ${other.name} (${CONFIG.pactTicks / 600} min)` : `🕊 Paz firmada con ${other.name}${gold}`, 'good', { sfx: 'alliance' });
    }
    return true;
  }

  /** Rompe un pacto antes de tiempo: quien lo rompe queda marcado como traidor. */
  breakPact(p, other) {
    const pc = other && this.pactBetween(p.id, other.id);
    if (!pc) return false;
    this.pacts = this.pacts.filter((x) => x !== pc);
    p.traitorUntil = this.ticks + CONFIG.traitorTicks;
    p.betrayals++;
    this.diploVersion++;
    if (p === this.human) this._emit(`Has roto el pacto con ${other.name}. Eres traidor durante ${CONFIG.traitorTicks / 10} s`, 'warn');
    else if (other === this.human) this._emit(`💔 ${p.name} ha roto vuestro pacto`, 'danger', { sfx: 'betray' });
    this.brains.get(other.id)?.onBetrayed(p);
    return true;
  }

  /** Pide ayuda a los aliados contra quien más fuerte le está atacando. */
  askHelp(p) {
    if (!p.allies.size) {
      this._notify(p, 'No tienes aliados a quien pedir ayuda', 'warn');
      return false;
    }
    const wait = (p.helpAt || -Infinity) + CONFIG.helpCooldownTicks - this.ticks;
    if (wait > 0) {
      this._notify(p, `Acabas de pedir ayuda (espera ${Math.ceil(wait / 10)} s)`, 'warn');
      return false;
    }
    let worst = null;
    for (const atk of this.attacks) {
      if (!atk.done && atk.targetId === p.id && (!worst || atk.troops > worst.troops)) worst = atk;
    }
    const enemy = worst ? worst.attacker : null;
    p.helpAt = this.ticks;
    let answered = 0;
    for (const id of p.allies) {
      const ally = this.players[id];
      if (!ally.alive) continue;
      if (ally === this.human) {
        this._emit(`🆘 ${p.name} te pide ayuda${enemy ? ` contra ${enemy.name}` : ''}`, 'warn', { sfx: 'war' });
        continue;
      }
      if (this.brains.get(id)?.onHelpRequest?.(p, enemy)) answered++;
    }
    if (p === this.human) this._emit(answered ? `🆘 ${answered} aliado${answered > 1 ? 's acuden' : ' acude'} en tu ayuda` : '🆘 Tus aliados no pueden ayudarte ahora', answered ? 'good' : 'warn', { feedback: true });
    return true;
  }

  _processOffers() {
    if (this.pacts.length && this.ticks % 10 === 0) {
      const now = this.ticks;
      const ended = this.pacts.filter((pc) => pc.until <= now || !this.players[pc.a].alive || !this.players[pc.b].alive);
      if (ended.length) {
        this.pacts = this.pacts.filter((pc) => !ended.includes(pc));
        this.diploVersion++;
        for (const pc of ended) {
          const h = this.human;
          if (h && (pc.a === h.id || pc.b === h.id)) {
            const other = this.players[pc.a === h.id ? pc.b : pc.a];
            if (other.alive) this._emit(`El ${pc.kind === 'peace' ? 'acuerdo de paz' : 'pacto'} con ${other.name} ha vencido`, 'warn');
          }
        }
      }
    }
    if (!this.offers.length) return;
    for (const o of [...this.offers]) {
      if (!this.offers.includes(o)) continue;
      const from = this.players[o.from];
      const to = this.players[o.to];
      if (!from.alive || !to.alive) this.offers = this.offers.filter((x) => x !== o);
      else if (this.ticks >= o.decideAt) {
        const brain = this.brains.get(to.id);
        const yes = o.kind === 'pact' ? brain?.wantsPact?.(from) : brain?.wantsPeace?.(from, o.tribute);
        this.respondOffer(to, from, o.kind, !!yes);
      } else if (this.ticks >= o.expires) this.respondOffer(to, from, o.kind, false);
    }
  }

  _processRequests() {
    this._processOffers();
    if (!this.requests.length) return;
    for (const req of [...this.requests]) {
      if (!this.requests.includes(req)) continue;
      const from = this.players[req.from];
      const to = this.players[req.to];
      if (!from.alive || !to.alive) {
        this.requests = this.requests.filter((r) => r !== req);
      } else if (this.ticks >= req.decideAt) {
        this.respondAlliance(to, from, this.brains.get(to.id).wantsAlliance(from));
      } else if (this.ticks >= req.expires) {
        // Sin respuesta: cuenta como rechazo
        this.respondAlliance(to, from, false);
      }
    }
  }

  // ----------------------------------------------------------------- eventos

  _emit(text, kind = 'info', extra = null) {
    const evt = { tick: this.ticks, text, kind, ...extra };
    this.eventLog.push(evt);
    if (this.eventLog.length > 200) this.eventLog.shift();
    if (this.onEvent) this.onEvent(evt);
  }

  /** Respuesta a una acción del jugador humano («Te falta oro», «Buque botado»…). */
  _notify(p, text, kind) {
    if (p === this.human) this._emit(text, kind, { feedback: true });
  }
}
