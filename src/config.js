// Parámetros de equilibrio del juego. Todo lo "ajustable" vive aquí para poder
// iterar sobre la jugabilidad sin tocar la lógica.

export const TICK_MS = 100; // 10 ticks por segundo de simulación

/**
 * Resolución del mapa: casillas por cada casilla de la rejilla original, en
 * cada eje. Los valores de abajo están pensados para la rejilla original y se
 * adaptan con estos factores: distancias y velocidades × RES, valores por
 * casilla ÷ AREA (así una misma superficie vale lo mismo en tropas y oro).
 */
export const RES = 4;
export const AREA = RES * RES;
/**
 * Resolución con la que se calibraron las fórmulas que cuentan casillas (el
 * techo de tropas, la zona inicial y el coste y las bajas de cada casilla
 * conquistada). Con más resolución hay más casillas en la misma superficie:
 * GRID casillas por casilla calibrada en cada eje y GRID2 en superficie, y
 * esas fórmulas se pasan a superficie, así que la partida es la misma, solo
 * con más píxeles.
 */
export const CALIB_RES = 3;
export const GRID = RES / CALIB_RES;
export const GRID2 = GRID * GRID;

export const TERRAIN = { WATER: 0, PLAINS: 1, HIGHLAND: 2, MOUNTAIN: 3 };
/** Nombre del suelo de cada casilla (Game.soil, doc-2.5: lo que se ve en el mapa). */
export const TERRAIN_NAMES = ['Agua', 'Hierba', 'Tierra', 'Roca', 'Nieve'];


// Radio de las murallas de la capital por nivel del ayuntamiento (0-12), en
// casillas del documento (× RES en CONFIG). Pequeñas al nacer y deprisa en los
// primeros niveles: al 6, cuando llegan las bombas, ya son las de siempre. El
// premio del nivel 8 (+2, MECH.capital.perks) se suma aparte, y por eso la
// tabla baja ahí: con él, 11, 11,25… hasta 12
const CAP_WALL = [3, 4.25, 5.5, 6.75, 8, 9, 10, 10.5, 9, 9.25, 9.5, 9.75, 10];
export const CONFIG = {
  // Fase inicial: los jugadores eligen dónde aparecer
  spawnTicks: 300, // 30 s para elegir dónde empezar (la cuenta atrás del despliegue)
  // La zona inicial (52 casillas), las tropas y el oro iniciales, el techo, la
  // regeneración, los precios, el comercio y el combate están en mecanicas.js
  minSpawnBodySize: 150 * AREA, // no se puede empezar en islotes minúsculos

  // Economía de trabajadores (regla opcional): fracción de la población como
  // soldados al empezar y mínimo del deslizador
  soldierShare: 0.7,
  minSoldierShare: 0.05,

  // Ataques: costes y velocidades en mecanicas.js (documento, sección 05).
  // Forma de la expansión (solo cambia el orden, no la velocidad). El frente
  // avanza desde la frontera: a cada casilla le toca cuando le tocó a la
  // vecina por la que se llega más un «paso» (1 de media) que sale del azar,
  // del suelo y de la zona. El país crece con el borde irregular, se frena en
  // las montañas y saca lóbulos, en vez de dibujar un disco.
  growRough: 1, // azar por casilla (0 = todas igual: rombo liso; 1 = todo azar: borde muy roto)
  growGrain: RES, // tamaño de los grumos del azar (casillas)
  // Un frente irregular tiene más casillas que uno liso y el presupuesto va por
  // casilla del frente: se compensa para que el ritmo de expansión sea el de antes
  // (las colonias ya crecían irregulares: a ellas les cambia menos)
  growPace: 0.8,
  growPaceColony: 0.88,
  // …solo en la apertura: de los 90 s a los 150 s de partida la compensación
  // se retira (turnos desde el final del despliegue)
  // (doc-2.8) Las guerras, más deprisa en la segunda mitad: el presupuesto
  // contra países sube de ×1 a ×(1 + pvpLateBoost) entre estos turnos tras el
  // despliegue (minuto 6 → 10). Compensa los 30 s de aguante de la victoria por
  // dominio sin tocar cómo se sienten las primeras guerras
  pvpRampFrom: 3600,
  pvpRampTo: 6000,
  pvpLateBoost: 0.35,
  growPaceRampFrom: 900,
  growPaceRampTo: 1500,
  growLobes: 0.5, // lóbulos: por unas zonas avanza hasta este tanto antes y por otras después
  growLobeCell: 8 * RES, // tamaño de esas zonas (casillas): la misma superficie con más resolución
  growTerrain: 2.4, // lo que frena el suelo caro: × (1 + esto × sobrecoste), roca ×1,8 y nieve ×2,3
  growCorner: 0.41, // una casilla con dos vecinas propias llega tras √2 − 1 de paso más: sin esto el país crece como un rombo; además cierra los entrantes (sin dientes ni brazos finos)
  frontMemory: 6, // frentes que recuerda cada jugador entre un ataque y el siguiente (ver Player.fronts)
  // Hacia un clic, el lado que mira allí avanza antes: al de detrás le cuesta
  // cada paso × (1 + 2 × growFocusStretch); contra países, × (1 + 2 × growFocusPvp)
  growFocusStretch: 0.2,
  growFocusPvp: 0.8,
  // Contra naciones, lo mismo con menos azar y lóbulos más suaves: el frente
  // avanza irregular, pero sin deshilacharse
  growRoughPvp: 0.8,
  growLobesPvp: 0.4,

  // Barcos de transporte
  maxBoats: 3, // barcos de transporte de tropas a la vez (los puertos no suman)
  // Barcos un 40 % más lentos que antes (× 0,6, a petición): da tiempo a verlos venir
  boatSpeed: 0.33 * RES, // casillas por tick (antes 0,55)

  // Oro: pasivo fijo por tick (mecanicas.js); al eliminar a un rival, todo su oro
  startGold: 0,
  // Tecnologías: cada una encarece la siguiente (×techGrowth) y tarda más
  techBase: 150000,
  techGrowth: 1.6,
  techTicks: 300,
  techTicksPer: 100,
  specChangeCost: 300000, // cambiar de especialización (la primera es gratis)
  // Diplomacia ampliada
  pactTicks: 3000, // pacto de no agresión: 5 min
  peaceTicks: 1200, // paz firmada: 2 min sin ataques entre ambos
  offerTicks: 150, // las ofertas caducan a los 15 s
  offerCooldownTicks: 600, // tras un rechazo, 1 min para volver a ofrecer lo mismo
  helpCooldownTicks: 300, // pedir ayuda: cada 30 s como mucho
  // Victorias alternativas
  capitalShare: 0.4,
  // Victoria por dominio (doc-2.8): quien llega a winShare tiene que aguantarlo
  // este tiempo (45 s) para ganar; si baja, se cancela. Antes, al llegar, ganaba
  // en el acto: sin aviso ni ocasión de reaccionar. Avisos al 70 % y al 90 % de
  // winShare (el 35 % y el 45 % del mundo con la victoria al 50 %)
  dominionHoldTicks: 300,
  // (doc-2.9) Botín: quien elimina a alguien se queda con esta parte de su oro
  // (antes, todo: el botín decidía demasiado). Y una colonia no guarda más de
  // colonyGoldPerArea de oro por cada superficie de RES 2 de su territorio
  // (el mayor que llegó a tener; no gasta: lo acumulaba entero para quien la tomara)
  lootShare: 0.6,
  colonyGoldPerArea: 40,
  dominionWarnAt: [0.7, 0.9],
  capitalHoldTicks: 600,
  economyGoalPerMin: 900000,
  economyHoldTicks: 1200,
  survivalDefaultMin: 20,

  // Colonias: los «bots» del documento (un tercio del techo, mitad de regeneración, 50 de oro)
  colonyLandPer: 500 * AREA, // una colonia por cada tantas casillas de tierra…
  colonyMax: 300, // …hasta este máximo

  // Edificios
  buildingMinDist: 3 * RES, // casillas mínimas entre dos edificios (doc-2.1: antes 5 · RES; los iconos ya no se tocan)
  buildSnap: 3 * RES, // al tocar donde no cabe, el edificio se coloca en el hueco libre más cercano (hasta esta distancia)
  portSnap: 6 * RES, // el puerto se coloca en la orilla propia más cercana al clic (hasta esta distancia)
  fortRadius: 12 * RES,
  // Murallas y afueras de la capital (casillas; mecánica en MECH.capital).
  // doc-2.11: las murallas crecen con el nivel del ayuntamiento
  // (Game.capitalRadiiAt); antes eran fijas (10 · RES) desde el principio y
  // la muralla abrazaba medio país recién nacido. Las afueras, como siempre
  capitalWallRadii: CAP_WALL.map((x) => Math.round(x * RES)), // una entrada por nivel, de 0 a 12 (el premio del nivel 8 va aparte)
  capitalWallRadius: Math.round(CAP_WALL[0] * RES), // (a nivel 0…
  capitalWallRadiusMax: Math.round(CAP_WALL[12] * RES), // …y a nivel 12)
  capitalOuterRadius: 17 * RES, // afueras: menos defensa que dentro de las murallas, pero más que el campo (el premio del nivel 4, aparte)
  // Escudo antimisiles propio de la capital (doc-1.7): como una batería, sin construirla
  capitalSamRange: 26 * RES,
  capitalSamHit: 0.8,
  capitalSamShots: 2, // interceptores por salva (+1 en los niveles 3, 6, 9 y 12 de la capital: MECH.capital.perks)
  // Mudar el ayuntamiento (doc-2.5): gratis, y después hay que esperar 3 minutos
  capitalMoveCooldown: 1800,
  capitalClearance: 3, // casillas libres alrededor de la capital (se construye junto a ella)
  fortDefenseMult: 3, // efecto de defensa (× tiempo y bajas del atacante) dentro del radio del puesto
  // Niveles y obras (el precio de un nivel es el del siguiente edificio de su tipo: mecanicas.js)
  maxLevel: 5,
  upgradeTimeMult: 0.8, // subir de nivel tarda el 80 % de la obra nueva
  // Efecto de cada nivel por encima del 1: ciudad +250k de techo de tropas,
  // fábrica más alcance de vías, puesto defensivo +2 de radio y +0,4 de
  // defensa, silo −15 % de recarga, antimisiles +4 de radio, +3 % de acierto
  // y un interceptor más por salva
  fortRadiusPerLevel: 2 * RES,
  fortMultPerLevel: 0.4,
  siloReloadPerLevel: 0.15,
  samRangePerLevel: 4 * RES,
  samHitPerLevel: 0.03,
  samShotsPerLevel: 1,

  // Buques de guerra
  warshipHp: 100,
  warshipDamage: 1.5, // vida que quitan por tick a otro buque o a un puerto
  warshipRange: 9 * RES, // casillas de alcance de tiro
  warshipSpeed: 0.3 * RES, // casillas por tick (antes 0,5; × 0,6 como todos los barcos)
  warshipPatrol: 22 * RES, // radio de la zona que patrulla cada buque
  warshipGuard: 34 * RES, // persigue a los intrusos que entren hasta aquí (desde el centro de su zona)
  warshipsPerPort: 3,

  // Mercantes de los puertos (cuándo salen y cuánto pagan: mecanicas.js)
  tradeSpeed: 0.252 * RES, // antes 0,42 (× 0,6 como todos los barcos)

  // Raíles y trenes de las fábricas
  railRange: 24 * RES, // alcance de las vías de una fábrica de nivel 1 (casillas de recorrido: en horizontal + en vertical)
  railRangePerLevel: 6 * RES, // y cuánto más por cada nivel extra
  railMaxPerFactory: 3, // conexiones de una fábrica (doc-2.4: antes 12): las 3 estaciones más cercanas, contando los enganches a vías existentes
  railJoinDist: 1.5 * RES, // una fábrica a esta distancia de una vía se engancha a ella (y a sus dos extremos)
  railMaxWater: 2 * RES, // casillas de agua que puede cruzar una vía (un puente corto); si no, no se tiende
  railRefresh: 20, // ticks entre recálculos de la red
  trainEveryMin: 150, // ticks entre trenes de un mismo raíl (con una sola fábrica de nivel 1)
  trainEveryMax: 300,
  trainFactoryBoost: 0.1, // cada fábrica terminada más del mismo dueño: +10 % de trenes en todas sus vías (doc-2.4: antes 20 %)
  trainLevelBoost: 0.25, // y cada nivel de la fábrica, +25 % en las suyas
  trainBoostMax: 2.5, // como mucho ×2,5 (doc-2.4: antes ×4; nunca menos de trainEveryFloor entre dos)
  // Rendimiento decreciente (doc-2.4): cada tren de un dueño con n fábricas
  // rinde 1 / (1 + trainDiminish × (n − 1)): con 10, el 79 %; con 30, el 53 %
  trainDiminish: 0.03,
  trainEveryFloor: 40,
  // doc-2.18: los trenes van 2,5 veces más despacio (antes 0,8 · RES: una vía
  // corriente, de unas 60 casillas, se recorría en 2 s y el tren apenas se
  // veía). Para que rindan lo mismo, las salidas siguen al ritmo de antes
  // (`trainPace`): el siguiente tren no espera a que vuelva el anterior, así
  // que en una vía larga puede haber dos o tres a la vez
  trainSpeed: 0.32 * RES, // casillas por tick (el oro por estación: mecanicas.js)
  trainPace: 0.8 * RES, // velocidad con la que se cuenta cada cuánto sale un tren (ida y vuelta a este paso, más la pausa)

  // Misiles y antimisiles
  missileRadius: 8 * RES, // casillas arrasadas alrededor del impacto (bomba atómica)
  hbombRadius: 2.2, // bomba H: radio × 2,2 (PROPUESTA)
  mirvWarheads: 24, // MIRV: cabezas (PROPUESTA)
  mirvRadius: 0.55, // y su radio, × el de la bomba atómica
  missileSpeed: 1.2 * RES, // casillas por tick (el 40 % de los 3 × RES de antes: se ven venir)
  interceptorSpeed: 3 * RES, // casillas por tick del proyectil antimisiles (más del doble que el misil: siempre lo alcanza, y se le ve volar)
  missileRange: 220 * RES, // distancia máxima desde el silo
  siloReload: 150, // ticks entre lanzamientos de un mismo silo
  missileTroopLoss: 1.2, // × densidad del defensor por casilla arrasada
  // Antimisiles (doc-1.7: mucho más fuertes; antes 22 de radio, un disparo,
  // 65 % de acierto y 20 s de recarga)
  samRange: 30 * RES, // radio de intercepción de una batería
  samShots: 2, // interceptores por salva: dispara uno, y si falla o llega otro misil, el siguiente
  samGap: 3, // ticks entre dos disparos de la misma salva
  samReload: 70, // ticks (7 s) que tarda en recargar la salva entera
  samReloadPerLevel: 0.1, // cada nivel recarga un 10 % más rápido
  samHitChance: 0.85, // probabilidad de derribar el misil con cada disparo
  samHitMax: 0.98,

  // Diplomacia
  maxAllies: 3,
  allianceRequestTicks: 150, // 15 s para responder a una propuesta
  rejectCooldownTicks: 600, // 1 min sin poder volver a proponer a quien te rechazó
  traitorTicks: 600, // 1 min marcado como traidor tras romper una alianza (atacarle cuesta la mitad de bajas)
  emojiTicks: 40, // cuánto dura una burbuja de emoji
  emojiCooldownTicks: 20,

  // Parte de guerra (doc-2.17, regla `breaks`): cada `breakEvery` turnos de
  // partida hay un parón de `breakHoldMs` de reloj (la simulación no avanza:
  // lo marca el bucle en solitario y el anfitrión en línea) y, al reanudar,
  // un alto el fuego de `breakTruce` turnos
  breakEvery: 3000, // 5 min
  breakTruce: 300, // 30 s
  breakHoldMs: 30000, // 30 s

  // Bots
  botThinkMin: 5,
  botThinkMax: 16,
  botDiplomacyStartTicks: 600, // empiezan a negociar al minuto de juego
};

/** Reglas que se eligen al crear la partida (también en las salas online). */
export const DEFAULT_RULES = {
  winShare: 0.5, // doc-2.4: se gana con la mitad del territorio (antes el 70 %)
  startGold: 0,
  missiles: true,
  warships: true,
  colonies: null,
  troopMult: 1, // crecimiento de tropas
  goldMult: 1, // ingresos de oro
  priceMult: 1, // precios de edificios, buques y misiles
  truceMin: 0, // minutos de tregua inicial (sin ataques entre naciones)
  timeLimitMin: 0, // minutos de partida (0 = sin límite); al acabar gana quien tenga más territorio
  alliances: true,
  boats: true, // desembarcos
  factories: true, // fábricas y trenes
  victory: 'dominio', // dominio | capitales | economia | supervivencia
  coop: false, // multijugador: cada dos jugadores llevan una misma nación
  coopRoles: false, // con roles: uno el mando militar y otro la economía y la diplomacia
  economy: 'fixed', // 'fixed': oro pasivo fijo (OpenFront moderno) | 'workers': tropas + trabajadores (variante FrontWars)
  profile: 'clasico', // perfil de reglas (src/mecanicas.js, PROFILES): 'clasico' | 'trinchera'
  capitals: true, // doc-1.6: cada nación tiene su capital amurallada (la IA nace con ella; los jugadores la fundan)
  taxes: true, // doc-1.6: el territorio produce oro
  aiProfiles: true, // doc-2.15: cada nación de la IA tiene su carácter (src/ia-perfiles.js); apagado en competitivo
  disputes: true, // doc-2.16: puntos estratégicos que entran en disputa por rondas (src/estrategia.js, DISPUTA); apagado en competitivo
  breaks: true, // doc-2.17: parte de guerra cada 5 min (parón de 30 s y alto el fuego de otros 30; CONFIG.breakEvery); apagado en competitivo
};
/** Perfiles de reglas (ver PROFILES en src/mecanicas.js). Sin perfil = 'trinchera' (valor histórico). */
export const PROFILE_IDS = ['clasico', 'trinchera'];

/**
 * Reglas guardadas antes de existir los perfiles: se marcan con el perfil
 * histórico ('trinchera') ANTES de combinarlas con DEFAULT_RULES, para que una
 * configuración antigua no cambie de perfil al cargar.
 */
export function migrateRules(r) {
  if (!r || typeof r !== 'object') return r;
  return r.profile === undefined ? { ...r, profile: 'trinchera' } : r;
}
/** Economías: fija (la del documento) o con trabajadores (variante opcional del documento, sección 07). */
export const ECONOMY_MODES = ['fixed', 'workers'];
/** Dificultades de las naciones de la IA (documento: ×0,5 / 0,75 / 1 / 1,25 de techo). */
export const DIFFICULTIES = ['facil', 'normal', 'dificil', 'imposible'];
/**
 * Modos de victoria. Dominio: el territorio de winShare. Capitales: controlar
 * el 40 % de todas las capitales durante 60 s. Economía: ingresar
 * economyGoalPerMin de oro por minuto durante 2 min. Supervivencia: al acabar
 * el tiempo (20 min si no hay límite) gana la mejor puntuación entre los vivos.
 */
export const VICTORY_MODES = ['dominio', 'capitales', 'economia', 'supervivencia'];
/** Valores permitidos de las reglas con opciones fijas. */
export const RULE_MULTS = [0.5, 1, 2];
export const TRUCE_MINS = [0, 1, 3, 5];
export const TIME_LIMITS = [0, 10, 20, 30];
export const WIN_SHARES = [0.5, 0.7, 0.9];
/** Oro inicial que se puede elegir en las partidas personalizadas (deslizador). */
export const GOLD_STEPS = [0, 100000, 250000, 500000, 1000000, 2000000, 3000000, 5000000, 10000000];

/** Normaliza reglas venidas de fuera (perfil, red). */
export function cleanRules(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    winShare: WIN_SHARES.includes(r.winShare) ? r.winShare : DEFAULT_RULES.winShare,
    // Cualquier cantidad entre 0 y el máximo del deslizador
    startGold: Number.isFinite(r.startGold) ? Math.max(0, Math.min(GOLD_STEPS[GOLD_STEPS.length - 1], Math.round(r.startGold))) : DEFAULT_RULES.startGold,
    missiles: r.missiles !== false,
    warships: r.warships !== false,
    // Colonias (bots débiles): null = automático según el mapa; si no, cuántas
    colonies: Number.isFinite(r.colonies) ? Math.max(0, Math.min(CONFIG.colonyMax, Math.round(r.colonies))) : null,
    troopMult: RULE_MULTS.includes(r.troopMult) ? r.troopMult : 1,
    goldMult: RULE_MULTS.includes(r.goldMult) ? r.goldMult : 1,
    priceMult: RULE_MULTS.includes(r.priceMult) ? r.priceMult : 1,
    truceMin: TRUCE_MINS.includes(r.truceMin) ? r.truceMin : 0,
    timeLimitMin: TIME_LIMITS.includes(r.timeLimitMin) ? r.timeLimitMin : 0,
    alliances: r.alliances !== false,
    boats: r.boats !== false,
    factories: r.factories !== false,
    // En Clásico no hay capitales: esa victoria sería inalcanzable
    victory: VICTORY_MODES.includes(r.victory) && !(r.victory === 'capitales' && r.profile === 'clasico') ? r.victory : 'dominio',
    coop: r.coop === true,
    coopRoles: r.coop === true && r.coopRoles === true,
    economy: ECONOMY_MODES.includes(r.economy) ? r.economy : 'fixed',
    profile: PROFILE_IDS.includes(r.profile) ? r.profile : 'trinchera',
    capitals: r.capitals !== false,
    taxes: r.taxes !== false,
    aiProfiles: r.aiProfiles !== false,
    disputes: r.disputes !== false,
    breaks: r.breaks !== false,
  };
}

export const EMOJIS = ['👍', '👎', '🤝', '😠', '😂', '😢', '🔥', '⚔️', '🏳️', '❤️'];

/**
 * Tipos de edificio. `base`: precio sin inflación; `build`: ticks de obra
 * (100 ms cada uno); `fixed`: precio fijo, sin inflación.
 */
/**
 * Bandera de un emblema: un país («es»), una comunidad o subdivisión
 * («es-ct», «gb-sct») o una bandera regional o histórica («eus-bi»,
 * «his-rep2», «reg-bre»). Se valida igual en el perfil, en las salas y en la
 * tabla; si no está en esta versión del juego, simplemente no se dibuja.
 */
export const FLAG_ID = /^[a-z]{2,3}(-[a-z0-9]{2,5})?$/;
export function cleanFlag(v) {
  return typeof v === 'string' && FLAG_ID.test(v) ? v : '';
}

export const BUILDINGS = {
  city: { name: 'Ciudad', fem: true, base: 125000, build: 50, key: 'KeyQ', desc: '+25.000 de techo de tropas por nivel' },
  // La capital: una por nación. La IA nace con ella; cada jugador la funda
  // donde quiere de su territorio (gratis, desde el botón de la capital) y,
  // hasta entonces, no construye nada más. Sus mejoras
  // se compran desde la barra y se aplican al momento, sin elegir sitio
  capital: { name: 'Capital', fem: true, base: 0, build: 0, key: '', unique: true, desc: 'Amurallada (defensa ×6 dentro y ×2,5 en las afueras), con escudo antimisiles y banco de tropas; las bombas no destruyen lo que hay dentro' },
  // Una sola mejora (doc-1.7): más oro y más sitio en el banco de tropas
  capUp: { name: 'Mejorar la capital', short: 'Capital', fem: true, base: 150000, build: 0, key: 'KeyZ', unit: 'capital', track: 'up', desc: '+20 % de oro pasivo, +15 % de capacidad del banco de tropas y murallas más fuertes por nivel (cuesta oro y tropas)' },
  port: { name: 'Puerto', fem: false, base: 125000, build: 60, key: 'KeyE', coastal: true, desc: 'Lanza mercantes a puertos de otros jugadores: los dos cobráis al llegar (comparte precio con las fábricas)' },
  fort: { name: 'Puesto defensivo', short: 'Puesto', fem: false, base: 50000, build: 40, key: 'KeyR', desc: 'Defensa ×3 alrededor (tiempo y bajas del atacante)' },
  factory: { name: 'Fábrica', fem: true, base: 125000, build: 60, key: 'KeyF', desc: 'Tiende vías a las estaciones cercanas; sus trenes dan oro al llegar (10k propia o neutral, 35k aliada). Comparte precio con los puertos' },
  silo: { name: 'Silo', fem: false, base: 1000000, build: 90, key: 'KeyG', fixed: true, desc: 'Permite lanzar bombas' },
  sam: { name: 'Antimisiles', fem: false, base: 1500000, build: 160, key: 'KeyH', desc: 'Derriba bombas enemigas cercanas: salvas de 2 interceptores (+1 por nivel) con un 85 % de acierto cada uno; recarga en 7 s' },
  // No son edificios: el buque se bota desde un puerto y las bombas salen de un silo
  warship: { name: 'Buque', fem: false, base: 250000, build: 0, key: 'KeyT', unit: 'ship', desc: 'Clic en el mar: patrulla esa zona para siempre; hunde buques y transportes y captura mercantes' },
  missile: { name: 'Bomba atómica', short: 'Atómica', fem: true, base: 750000, build: 0, key: 'KeyM', unit: 'missile', fixed: true, desc: 'Arrasa una zona enemiga' },
  hbomb: { name: 'Bomba H', fem: true, base: 5000000, build: 0, key: 'KeyJ', unit: 'missile', fixed: true, desc: 'Bomba de hidrógeno: arrasa una zona mucho mayor' },
  mirv: { name: 'MIRV', fem: false, base: 25000000, build: 0, key: 'KeyK', unit: 'missile', fixed: true, desc: 'Se divide en muchas cabezas que caen por todo el país enemigo' },
};
/** Edificios de verdad (no unidades). */
export const STRUCTURE_KINDS = ['city', 'capital', 'port', 'fort', 'factory', 'silo', 'sam'];
/**
 * Nivel del ayuntamiento (la capital) que desbloquea cada cosa de la barra
 * (doc-2.5; el pueblo ya no existe). Recién fundada está a nivel 0: solo se
 * puede mejorar. Sin capitales en la partida, todo está abierto.
 */
// (doc-2.9) La ciudad y el puesto defensivo, desde el principio (nivel 0): son lo
// básico para crecer y defenderse y antes había que subir el ayuntamiento para ellos
export const UNLOCK_LEVEL = { port: 2, warship: 2, factory: 4, sam: 5, silo: 6, missile: 6, hbomb: 8, mirv: 12 };
export function unlockLevel(kind) {
  return UNLOCK_LEVEL[kind] || 0;
}
/** Lo que se puede pedir desde la barra (la capital aparte: se funda una vez, con el botón de sus mejoras). */
export const BUILDING_KINDS = Object.keys(BUILDINGS).filter((k) => !BUILDINGS[k].unique);
/**
 * Grupos de la barra de construcción (los mismos que el Arsenal del inicio).
 * `icon`: el edificio que la representa en su botón.
 */
export const BUILD_GROUPS = [
  // (la capital tiene su propio panel, el del ayuntamiento: no va en la barra)
  { id: 'economia', name: 'Economía', icon: 'city', kinds: ['city', 'port', 'factory'] },
  { id: 'defensa', name: 'Defensa', icon: 'fort', kinds: ['fort', 'sam', 'warship'] },
  { id: 'ataque', name: 'Ataque', icon: 'missile', kinds: ['silo', 'missile', 'hbomb', 'mirv'] },
];

/** Mapas aleatorios (generados con la semilla). */
/**
 * Colonias de una partida: muchas, según la tierra del mapa (una cada
 * CONFIG.colonyLandPer casillas, hasta CONFIG.colonyMax); con pocos rivales
 * (p. ej. el tutorial), proporcionalmente menos.
 */
export function colonyCount(landCount, bots) {
  const n = Math.round((landCount / CONFIG.colonyLandPer) * Math.min(1, bots / 20));
  return Math.max(3, Math.min(CONFIG.colonyMax, n));
}

export const MAP_SIZES = {
  pequeno: { w: 360 * RES, h: 210 * RES, label: 'Pequeño' },
  mediano: { w: 520 * RES, h: 300 * RES, label: 'Mediano' },
  grande: { w: 720 * RES, h: 420 * RES, label: 'Grande' },
};

/** Mapas del mundo real (datos en mapas-reales.js); los bots son países. */
export const REAL_MAPS = {
  mundo: 'Mundo',
  europa: 'Europa',
  norteamerica: 'Norteamérica',
  sudamerica: 'Sudamérica',
  africa: 'África',
  asia: 'Asia',
  // Regiones de cerca: más detalle por país y partidas más cortas
  mediterraneo: 'Mediterráneo',
  orientemedio: 'Oriente Medio',
  caribe: 'Centroamérica',
  sudesteasiatico: 'Sudeste Asiático',
  extremooriente: 'Extremo Oriente',
  asiasur: 'Asia del Sur',
};

/**
 * Dónde cae cada mapa real (longitudes y latitudes, en grados): las mismas
 * que usa herramientas/mapas.js para recortarlos. La portada las usa para
 * enseñar la región de la partida pública en el mapa del mundo.
 */
export const REAL_MAP_BOUNDS = {
  mundo: { lon: [-180, 180], lat: [-60, 82.72] },
  europa: { lon: [-25, 45], lat: [34, 71] },
  norteamerica: { lon: [-170, -50], lat: [7, 72] },
  sudamerica: { lon: [-92, -30], lat: [-56, 14] },
  africa: { lon: [-20, 55], lat: [-36, 38] },
  asia: { lon: [25, 150], lat: [-11, 62] },
  mediterraneo: { lon: [-10, 37], lat: [29, 47] },
  orientemedio: { lon: [24, 64], lat: [11, 43] },
  caribe: { lon: [-118, -58], lat: [5, 33] },
  sudesteasiatico: { lon: [90, 142], lat: [-11, 28] },
  extremooriente: { lon: [100, 150], lat: [18, 54] },
  asiasur: { lon: [58, 100], lat: [5, 40] },
};

export const MAP_IDS = [...Object.keys(REAL_MAPS), ...Object.keys(MAP_SIZES)];

export function mapLabel(id) {
  return REAL_MAPS[id] || (MAP_SIZES[id] && MAP_SIZES[id].label) || '—';
}
