// Mecánicas de economía, tropas y expansión según la «Especificación técnica:
// economía, tropas y expansión territorial» (v1.0, 6-11-2026). Fórmulas y
// valores del documento, en un solo sitio y versionados. Lo marcado como
// PROPUESTA es diseño propio del documento o nuestro donde la fuente no da el
// dato exacto; se puede cambiar sin tocar la lógica.
//
// Todo es determinista: las potencias y exponenciales se calculan solo con
// sumas, productos y divisiones (Math.pow, Math.exp y Math.log pueden dar
// resultados distintos según el navegador, y el multijugador necesita que
// todos los equipos calculen exactamente lo mismo).

/**
 * Versión de las reglas (para saber qué fórmulas usa una partida). doc-1.1:
 * correcciones de la revisión (Industria, Milicia, victorias, pactos, cercos,
 * comercio por superficie). doc-1.2: tierra libre al doble de bajas, más
 * tropas = más rápido (también contra países), colonias rápidas y baratas en
 * tierra libre, crecimiento algo más cuadrado y sonda del cerco. doc-1.3:
 * desembarcos solo con puerto, barcos un 40 % más lentos, rutas por los
 * estrechos (Ormuz, Bósforo) y mejor reparto inicial. doc-1.4: los ríos son
 * agua (fronteras; los que llegan al mar se navegan) y colonias ágiles y
 * distintas (ritmo propio, sin depender de su población). doc-1.5: cercos
 * comprobados cada 4 turnos por ataque (más fluido). doc-1.6: economía
 * productiva (impuestos por territorio), capital amurallada con mejoras de
 * industria y población, pesqueros, comercio más frecuente y
 * lugares de interés. En multijugador, versiones distintas no juegan juntas.
 */
export const MECH_VERSION = 'doc-2.18'; // doc-2.18: trenes 2,5 veces más lentos (CONFIG.trainSpeed 0,32 · RES; antes 0,8) con el mismo ritmo de salidas (CONFIG.trainPace: la siguiente no espera a que vuelva el tren, puede haber varios en una vía), así que rinden lo mismo; y el oro de un mercante se anuncia en el puerto de llegada (efecto `trade`). doc-2.17: parte de guerra (regla `breaks`, apagada en competitivo): cada 5 min de partida, una marca; al llegar, la partida se para 30 s de reloj (fuera de la simulación) y los 30 s siguientes son de alto el fuego (ni ataques, ni desembarcos, ni misiles nuevos; frentes, barcos y buques quietos; se construye y se pacta). doc-2.16: puntos en disputa (rondas de 90 s en que unos puntos estratégicos pierden la guarnición y pagan, una vez, a quien los tenga al acabar; regla `disputes`, apagada en competitivo). doc-2.15: caracteres de la IA (seis maneras de decidir, sin ventajas ocultas; regla `aiProfiles`, apagada en competitivo). doc-2.14: reforzar un frente con soldados de la reserva en una sola orden (los mismos soldados: salen de la reserva y entran en el ataque); doc-2.13: órdenes de lote (construir varios edificios o mejorar varios con una sola orden, revalidada casilla a casilla; ni los precios ni las reglas cambian, pero un equipo sin ellas no puede compartir sala); doc-2.12: un desembarco o un cerco ya no se saltan la reserva de una capital (el desembarco choca antes con la guarnición, 1 a 1; la bolsa que incluye la zona de una capital con reserva no se anexiona); la secuencia de la reserva va por puesto; si las últimas naciones caen a la vez, la partida termina; doc-2.11: murallas de la capital que crecen con el nivel (de 3 · RES a nivel 0 a 10 · RES desde el 6, CONFIG.capitalWallRadii; antes fijas en 10);  doc-2.0: RES 4 con las fórmulas que cuentan casillas pasadas a superficie (GRID); doc-2.1: edificios más juntos (3 · RES) y ajuste al hueco libre más cercano; doc-2.2: zona de la capital ajustada al terreno y asedio del banco; doc-2.3: puntos y lugares con guarnición (×5) que se activan pagando oro; doc-2.4: fábricas con 3 conexiones, trenes que rinden menos y oro de capitales decreciente; doc-2.5: coste de conquista según el suelo (hierba, tierra, roca, nieve), victoria al 50 %, puestos tomados que se derriban, zona rojiza de los misiles y edificios que desbloquea el ayuntamiento; doc-2.6: expansión orgánica (el frente avanza desde la frontera con azar, lóbulos y terreno, en diagonal como en recto, y cada jugador recuerda su frente entre un ataque y el siguiente) y mapas reales con relieve más fino (ETOPO1) y suelo según la altura y el clima; doc-2.7: el relleno de tierra libre recupera su ritmo de antes a mitad de partida (rampa de growPace de 0,8 a 1 entre los 90 y los 150 s tras el despliegue); doc-2.8: la victoria por dominio hay que aguantarla 30 s (avisos al 35 % y al 45 %, cuenta atrás para todos y los bots, contra quien la tiene) y, para que la partida no se alargue, las guerras van más deprisa en la segunda mitad (presupuesto contra países de ×1 a ×1,35 entre los minutos 6 y 10); doc-2.9: ciudad y puesto defensivo desde el nivel 0 del ayuntamiento, el botín de eliminar a alguien es el 60 % de su oro (antes, todo) y una colonia no guarda más de 40 de oro por superficie de RES 2 (de la mayor que tuvo); doc-2.10: los jugadores también tienen su ayuntamiento fundado al empezar, donde se desplegaron (antes lo colocaban a mano), y pueden mudarlo la primera vez sin esperar

/**
 * Perfiles de reglas versionados (el ritmo y los añadidos de Trinchera). El
 * id viaja con la partida y se comprueba al empezar una sala multijugador.
 *
 * - clasico: el de FrontWars/OpenFront. Regeneración con la fórmula base
 *   (paceRegen 1: cuadra punto a punto con el HUD de FrontWars a igual reserva
 *   y techo; ver docs/calibracion-clasico.md). paceNeutral y pacePvp son
 *   PROVISIONALES (barrido en herramientas/calibrar.js) hasta tener mediciones
 *   comparables de FrontWars. clasico-2: paceNeutral a la mitad (0,5 → 0,25),
 *   a petición, porque la expansión inicial iba demasiado rápida. clasico-3: con
 *   las fórmulas de doc-1.2 (mismos ritmos); clasico-4, con las de doc-1.3;
 *   clasico-5, con las de doc-1.4; clasico-6, con las de doc-1.5; clasico-7, con las de doc-1.6; clasico-8, con las de doc-1.7; clasico-9, con las de doc-1.8; clasico-10, con las de doc-1.9; clasico-11, con la capital que funda cada jugador; clasico-12, con puntos estratégicos (antes, sin ellos: ni bonos ni botín de
 *   capitales) y sin tecnologías ni especializaciones; clasico-13, con las de doc-2.1; clasico-14, con las de doc-2.2; clasico-15, con las de doc-2.3; clasico-16, con las de doc-2.4; clasico-17, con las de doc-2.5; clasico-18, con las de doc-2.6; clasico-19, con las de doc-2.7; clasico-20, con las de doc-2.8; clasico-21, con las de doc-2.9; clasico-22, con las de doc-2.10; clasico-23, con las de doc-2.11; clasico-24, con las de doc-2.12.
 * - trinchera: el ritmo lento pedido antes (×0,07 tierra libre, ×0,5 guerras,
 *   ×0,6 regeneración) con puntos estratégicos y tecnologías. Es también el
 *   valor histórico: las reglas guardadas sin perfil son de este.
 *
 * paceNeutral y pacePvp multiplican el presupuesto por tick de los ataques
 * (contra tierra libre y contra países); paceRegen, la regeneración.
 */
export const PROFILES = {
  clasico: { id: 'clasico-25', name: 'Clásico', paceNeutral: 0.25, pacePvp: 1, paceRegen: 1, points: true, techs: false, provisional: ['paceNeutral', 'pacePvp'] },
  trinchera: { id: 'trinchera-23', name: 'Trinchera', paceNeutral: 0.07, pacePvp: 0.5, paceRegen: 0.6, points: true, techs: true, provisional: [] },
};

/** Perfil de unas reglas (sin perfil válido, el histórico: trinchera). */
export function profileOf(rules) {
  return PROFILES[rules && rules.profile] || PROFILES.trinchera;
}

/** Identificador de las reglas con las que se simula: versión del motor + perfil. */
export function rulesetId(rules) {
  return `${MECH_VERSION}/${profileOf(rules).id}`;
}

/** Parámetros del documento (sección 06.1, GameRules, y tablas de 01 a 07). */
export const MECH = {
  tickMs: 100,
  initialHumanTroops: 25000,
  initialBotTroops: 10000, // los «bots» del documento son nuestras colonias
  initialNationTroops: 25000, // PROPUESTA: las naciones de la IA, como un humano
  startingRadius: 4,
  startingCenterOffset: -0.5,
  baseGoldPerTickHuman: 100,
  baseGoldPerTickBot: 50,
  baseGoldPerTickNation: 100, // PROPUESTA: el documento solo da humano y bot
  // Techo de tropas: 2 × (casillas^0,6 × 1000 + 50 000) + 250 000 × niveles de ciudad
  troopCapExponent: 0.6,
  troopCapPerTile: 1000,
  troopCapBase: 50000,
  troopCapMult: 2,
  cityCapBonus: 250000,
  // Regeneración: max(0, (10 + tropas^0,73 / 4) × (1 − tropas / techo)) por tick
  regenBase: 10,
  regenExponent: 0.73,
  regenDiv: 4,
  // Bots (colonias): un tercio del techo y la mitad de regeneración
  botCapShare: 1 / 3,
  botRegenMult: 0.5,
  // Naciones de la IA según la dificultad
  nationCapByDifficulty: { facil: 0.5, normal: 0.75, dificil: 1, imposible: 1.25 },
  nationRegenByDifficulty: { facil: 0.9, normal: 0.95, dificil: 1, imposible: 1.05 },
  defaultAttackRatio: 0.2,
  economyMode: 'fixed', // 'fixed' (oro pasivo fijo) | 'workers' (variante con trabajadores)
  // Variante con trabajadores (sección 07, PROPUESTA del documento): +1 oro por tick por cada 100 trabajadores
  workersPerGold: 100,

  // Terreno (sección 05.1; doc-2.5): coste de tiempo y magnitud de combate por
  // suelo (src/suelo.js, el que se ve en el mapa). Hierba ×0,9, tierra ×1,
  // roca ×1,2 y nieve ×1,4; la hierba conserva el ritmo de la antigua llanura
  // (16,5 de tiempo, 80 de magnitud)
  terrain: [null, ...[0.9, 1, 1.2, 1.4].map((mult) => ({ mult, tileCost: (16.5 * mult) / 0.9, mag: (80 * mult) / 0.9 }))],
  // Tierra sin dueño
  neutralTimeK: 2000,
  neutralTimeMin: 5,
  neutralTimeMax: 100,
  neutralBudgetPerFront: 2, // presupuesto por tick = 2 × longitud del frente
  // PROPUESTA (doc-1.2): bajas por casilla = magnitud / 2,5 (32 / 40 / 48: el
  // doble que el documento, a petición: expandirse al principio cuesta más)
  neutralLossDiv: 2.5,
  // PROPUESTA (doc-1.2): más tropas, más rápido también por encima de
  // neutralTimeMin, con rendimiento decreciente (raíz) y hasta este suelo
  neutralTimeFloor: 1.25,
  // PROPUESTA (doc-1.2): las colonias ocupan tierra libre rápido y barato
  // (doc-1.4: bajas ×0,38, antes ×0,5; doc-1.7: ×0,2 y mandan menos cada vez,
  // para que no se queden sin tropas al expandirse; ritmo ×0,85 para que no
  // crezcan más que las naciones)
  colonyNeutralLoss: 0.2,
  colonyNeutralSpeed: 0.85,
  // PROPUESTA (doc-1.4): su velocidad en tierra libre no depende de cuánto
  // mandan: como una nación con este envío (y su ritmo propio, ver bot.js)
  colonyRefTroops: 6600,
  // doc-1.9: una colonia mayor que el 80 % de la nación media avanza a (80 % media / casillas)²,
  // mínimo 0,15, y solo cerca bolsas de un cuarto del tamaño (no encabezan la clasificación)
  colonyBrakeAt: 0.8,
  colonyBrakeMin: 0.15,
  colonyAnnexShare: 0.25,
  // Guerra entre países (sección 05.2)
  pvp: {
    lossBase: 0.463,
    lossPerDensity: 0.0039,
    ratioMin: 0.6,
    ratioMax: 2,
    speedMin: 0.82,
    // PROPUESTA (doc-1.2): por debajo de speedMin (más de 1,22× las tropas del
    // defensor) sigue acelerando, con raíz, hasta speedBoostMax veces
    speedBoostMax: 3,
    speedMax: 7.5,
    speedHighDiv: 20,
    speedHighMax: 50,
    speedDiv: 8.55,
    traitorDebuff: 0.5, // PROPUESTA: atacar a un traidor cuesta la mitad de bajas
  },
  // Retirada (sección 05.3): efectiva a los 20 ticks; contra otro jugador se pierde el 25 %
  retreatTicks: 20,
  retreatPenalty: 0.25,
  // Cerco: bolsas sin costa encerradas por el atacante (PROPUESTA: tamaño máximo de una bolsa)
  annexMaxTiles: 600,
  annexVisitsPerTick: 60000,
  // Sonda del cerco: a partir de cuántas casillas se comprueba en línea recta
  // si la bolsa escapa (la tierra abierta deja de agotar el presupuesto y los
  // cercos de verdad se resuelven para todas las naciones)
  annexProbeAt: 8,
  // doc-1.5: los cercos de cada ataque se comprueban cada 4 turnos con lo que
  // conquistó entretanto (repartidos: cada turno, una parte de los ataques).
  // Antes, en cada turno y por cada casilla: al principio de la partida eran
  // ~3.300 comprobaciones por turno sobre la tierra salvaje del frente, la
  // mitad del turno. Una bolsa cercada se anexiona como mucho 0,3 s después
  annexEvery: 4,

  // Precios (sección 04.2)
  prices: {
    city: { base: 125000, cap: 1000000 }, // min(1M, 125k × 2^nCiudad)
    portFactory: { base: 125000, cap: 1000000 }, // escalera compartida: min(1M, 125k × 2^(nPuerto + nFábrica))
    fort: { step: 50000, cap: 250000 }, // puesto defensivo: min(250k, 50k × (n + 1))
    warship: { step: 250000, cap: 1000000 }, // min(1M, 250k × (n + 1))
    sam: { step: 1500000, cap: 3000000 }, // min(3M, 1,5M × (n + 1))
    silo: 1000000,
    missile: 750000, // bomba atómica
    hbomb: 5000000, // bomba de hidrógeno
    mirv: 25000000, // MIRV (desde 25M; sin coste extra por lanzamientos globales: no está demostrado)
  },

  // Comercio marítimo (sección 04.3, guía 2026): oro = floor((75 000 / (1 + e^(−0,03 (d − 300))) + 50 d) × mult)
  trade: {
    sigmoidMax: 75000,
    sigmoidK: 0.03,
    sigmoidMid: 300,
    perTile: 50,
    checkEvery: 10, // cada puerto consulta si sale un mercante cada 10 ticks
    // PROPUESTA (la fórmula exacta de «boost» y «saturación» depende de la versión):
    // probabilidad = 1 / max(1, floor(100 / boost² / (rechazos + 1) / saturación))
    // con boost = nivel del puerto y saturación = max(0,05, 1 − mercantes / 150)
    // doc-1.6: los mercantes salen bastante más a menudo (antes probBase 100:
    // un puerto de nivel 1 lanzaba uno cada ~100 s y casi no se notaban)
    probBase: 30,
    saturationShips: 150,
    saturationMin: 0.05,
    ownPortShare: 0.6, // sin puertos de otros a mano, a uno propio (cobra solo el dueño, el 60 %)
  },
  // Pesqueros (doc-1.6): cada puerto tiene tantos faenando como su nivel (hasta
  // 3); salen a un caladero cercano, pescan un rato y vuelven con oro:
  // (base + perTile × casillas de ida) × (1 + 0,25 por nivel por encima del 1)
  fishing: { checkEvery: 20, maxPerPort: 3, base: 6000, perTile: 300, levelBonus: 0.25, fishTicks: 100, minDist: 6, maxDist: 20 },
  // Comercio ferroviario (sección 04.4, wiki OpenFront Train): oro al llegar a cada estación según la relación
  // (doc-2.4: antes 10k, 10k y 35k; con muchas fábricas el final de partida daba demasiado oro)
  trainRewards: { self: 8000, neutral: 8000, ally: 25000, enemy: 0 },

  // doc-1.6 (PROPUESTA nuestra): el territorio produce. Oro por turno =
  // taxK × casillas^taxExp, con las casillas del documento (mundo de
  // 2000×1000): 1.000 casillas → +44; 20.000 → +232; medio mundo (~300.000)
  // → +1.030 por turno (10 veces el oro base). Las colonias, la mitad
  tax: { k: 1, exp: 0.55, colonyShare: 0.5 },
  // Capital (doc-1.6, rehecha en doc-1.7 y doc-1.8): cada nación nace con la
  // suya, amurallada. Una sola mejora, de nivel 0 a 12 (el 12, muy difícil):
  // cada nivel cuesta oro (150k × 1,62^nivel) y tropas ((6 % + 3 % × nivel)
  // de tu techo), cada vez más; da +20 % del oro pasivo, más banco de tropas
  // y murallas más fuertes, y algunos niveles traen un premio (perks).
  // Zona de la capital (doc-2.2): tu territorio a menos de las afueras y unido
  // a ella por tierra tuya (se ajusta a costas, ríos y fronteras). Murallas
  // (CONFIG.capitalWallRadii: pequeñas a nivel 0, crecen en cada mejora,
  // doc-2.11): defensa ×6 (+0,4 por nivel); afueras
  // (CONFIG.capitalOuterRadius): ×2,5 (+0,1 por nivel). Las bombas no
  // destruyen lo que hay dentro de las murallas. Asedio: mientras el banco
  // tenga tropas, la zona no se puede tomar; el ataque que llega a ella lo
  // vacía 1 a 1 (siegeRate) y, a 0, entra con la defensa de las murallas.
  // Banco de tropas: guardas soldados (no atacan, no cuentan para el techo
  // ni frenan la regeneración) y los sacas cuando quieras. Cabe techo × (0,3
  // + 0,15 n + 0,01 n²): del 30 % a nivel 0 al 354 % a nivel 12. Con tus
  // tropas al tope, la capital sigue reclutando hacia el banco a la mitad del
  // ritmo máximo. Si cae, el conquistador se lleva botín (oro y la mitad del
  // banco en tropas) y la capital se traslada con la mitad de sus niveles y
  // el banco vacío
  capital: {
    maxLevel: 12,
    gold: 0.2,
    priceBase: 150000,
    priceGrowth: 1.62,
    troopBase: 0.06,
    troopPerLevel: 0.03,
    buildTicks: 50,
    buildTicksPerLevel: 15,
    wallMult: 6,
    wallMultPerLevel: 0.4,
    // Asedio (doc-2.2): mientras haya banco, la zona de la capital no se
    // puede tomar; cada turno cae esta parte del ataque que llega a ella y se
    // lleva las mismas tropas del banco (como mínimo siegeMin)
    siegeRate: 0.02,
    siegeMin: 10,
    outerMult: 2.5,
    outerMultPerLevel: 0.1,
    bankBase: 0.3,
    bankPerLevel: 0.15,
    bankPerLevel2: 0.01,
    bankRecruit: 0.5,
    bankFull: 0.97, // tropas/techo a partir del cual la capital recluta hacia el banco
    bankLoot: 0.5,
    lootBase: 250000, // (es la mitad del oro del ganador, pero bajarlo a 80k alargaba la partida 3 min: ver docs/duracion.md)
    lootShare: 0.2,
    keepShare: 0.5,
    // Premios de algunos niveles (se ven por adelantado en la ficha de la
    // capital). shield: disparos del escudo; outer/wall: casillas de más
    // (× RES); growth, cap, boats, trade, gold: modificadores; wallX: × murallas
    perks: [
      { level: 3, shield: 1, text: '+1 disparo del escudo antimisiles' },
      { level: 4, outer: 3, text: 'Afueras 3 casillas más amplias' },
      { level: 5, growth: 0.1, text: '+10 % de crecimiento de tropas' },
      { level: 6, shield: 1, text: '+1 disparo del escudo antimisiles' },
      { level: 7, boats: 1, text: '+1 barco de transporte a la vez' },
      { level: 8, wall: 2, text: 'Murallas 2 casillas más amplias' },
      { level: 9, shield: 1, text: '+1 disparo del escudo antimisiles' },
      { level: 10, cap: 0.1, text: '+10 % de techo de tropas' },
      { level: 11, trade: 0.25, text: '+25 % de oro de mercantes, trenes y pesqueros' },
      { level: 12, gold: 0.5, wallX: 1.25, shield: 1, text: 'Ciudadela dorada: +50 % de oro, murallas ×1,25 y +1 disparo del escudo' },
    ],
  },
};

/**
 * Oro por turno del territorio (doc-1.6): taxK × casillas^taxExp, con las
 * casillas en unidades del documento (`docArea` casillas actuales por cada una).
 */
export function territoryGold(tiles, docArea = 1) {
  if (tiles <= 0) return 0;
  return MECH.tax.k * detPow(tiles / docArea, MECH.tax.exp);
}

/** Precio del siguiente nivel de una mejora de la capital (`level`: el que tiene ahora). */
/** Lo que suman los premios de la capital hasta el nivel `level` (doc-1.8). */
export function capitalPerks(level) {
  const out = { shield: 0, outer: 0, wall: 0, growth: 0, cap: 0, boats: 0, trade: 0, gold: 0, wallX: 1 };
  for (const pk of MECH.capital.perks) {
    if (pk.level > level) continue;
    for (const [k, v] of Object.entries(pk)) {
      if (k === 'level' || k === 'text') continue;
      if (k === 'wallX') out.wallX *= v;
      else out[k] += v;
    }
  }
  return out;
}

/** Parte del techo de tropas que cabe en el banco de una capital de nivel `level`. */
export function bankShare(level) {
  const C = MECH.capital;
  return C.bankBase + C.bankPerLevel * level + C.bankPerLevel2 * level * level;
}

export function capitalPrice(level) {
  let v = MECH.capital.priceBase;
  for (let i = 0; i < level; i++) v *= MECH.capital.priceGrowth;
  return Math.round(v);
}

// ------------------------------------------------------- matemáticas deterministas

const LN2 = 0.6931471805599453;
const SQRT2 = 1.4142135623730951;

/** e^x con sumas y productos (mismo resultado en todos los navegadores). */
export function detExp(x) {
  if (x > 700) return Infinity;
  if (x < -745) return 0;
  // x = k ln2 + r, |r| ≤ ln2 / 2
  const k = Math.round(x / LN2);
  const r = x - k * LN2;
  // Taylor hasta r^16 (sobra para |r| < 0,35)
  let term = 1;
  let sum = 1;
  for (let i = 1; i <= 16; i++) {
    term = (term * r) / i;
    sum += term;
  }
  // × 2^k multiplicando por 2 (exacto)
  if (k > 0) for (let i = 0; i < k; i++) sum *= 2;
  else for (let i = 0; i < -k; i++) sum /= 2;
  return sum;
}

/** ln(x) para x > 0, con sumas y productos. */
export function detLn(x) {
  if (!(x > 0)) return -Infinity;
  if (x === Infinity) return Infinity;
  // x = m × 2^e con m en [√½, √2)
  let e = 0;
  let m = x;
  while (m >= 2) {
    m /= 2;
    e++;
  }
  while (m < 1) {
    m *= 2;
    e--;
  }
  if (m > SQRT2) {
    m /= 2;
    e++;
  }
  // ln(m) = 2 atanh(u), u = (m − 1) / (m + 1), |u| ≤ 0,172
  const u = (m - 1) / (m + 1);
  const u2 = u * u;
  let term = u;
  let sum = 0;
  for (let n = 1; n <= 27; n += 2) {
    sum += term / n;
    term *= u2;
  }
  return 2 * sum + e * LN2;
}

/** x^y (x ≥ 0) determinista. */
export function detPow(x, y) {
  if (x <= 0) return 0;
  if (y === 0) return 1;
  return detExp(y * detLn(x));
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ------------------------------------------------------------ fórmulas del documento

/** Techo de tropas (sección 03.1): no añade tropas, solo fija el límite. */
export function maxTroopsFor(tiles, cityLevels) {
  return MECH.troopCapMult * (detPow(Math.max(0, tiles), MECH.troopCapExponent) * MECH.troopCapPerTile + MECH.troopCapBase) + MECH.cityCapBonus * cityLevels;
}

/** Tropas que se generan en un tick (sección 03.2), sobre la reserva (no las desplegadas). */
export function regenPerTick(troops, cap) {
  if (cap <= 0 || troops >= cap) return 0;
  return Math.max(0, (MECH.regenBase + detPow(Math.max(0, troops), MECH.regenExponent) / MECH.regenDiv) * (1 - troops / cap));
}

/**
 * Casillas iniciales (sección 02.2): el disco lógico de radio 4 desplazado
 * (−0,5, −0,5): (x + 0,5)² + (y + 0,5)² ≤ 16 con x, y en −4..3 → 52 casillas.
 * Devuelve los desplazamientos [dx, dy] respecto a la casilla elegida.
 */
export function startOffsets(R = MECH.startingRadius) {
  const o = MECH.startingCenterOffset;
  const out = [];
  // Radio en casillas (con más resolución, mayor: la misma superficie)
  const n = Math.ceil(R);
  for (let dy = -n; dy < n; dy++) {
    for (let dx = -n; dx < n; dx++) {
      if ((dx - o) * (dx - o) + (dy - o) * (dy - o) <= R * R) out.push([dx, dy]);
    }
  }
  return out;
}

/**
 * Coste de tiempo de una casilla sin dueño (sección 05.1): 2000 × coste ÷
 * tropas, entre 5 y 100. Por encima de las tropas que dan 5 (unas 6.600 en
 * llanura), más tropas siguen acelerando con rendimiento decreciente:
 * 5 × √(t / 5), hasta neutralTimeFloor (doc-1.2).
 */
export function neutralTimeCost(tileCost, attackTroops) {
  const t = (MECH.neutralTimeK * tileCost) / Math.max(1, attackTroops);
  if (t >= MECH.neutralTimeMin) return Math.min(t, MECH.neutralTimeMax);
  return Math.max(MECH.neutralTimeFloor, MECH.neutralTimeMin * Math.sqrt(t / MECH.neutralTimeMin));
}

/**
 * Factor de velocidad contra un país según defensor ÷ atacante (sección
 * 05.2: entre speedMin y speedMax). Por debajo de speedMin, mandar más tropas
 * sigue acelerando con raíz, hasta speedBoostMax veces (doc-1.2).
 */
export function pvpSpeedRatio(ratio) {
  const P = MECH.pvp;
  if (ratio >= P.speedMin) return Math.min(ratio, P.speedMax);
  return Math.max(P.speedMin / P.speedBoostMax, P.speedMin * Math.sqrt(Math.max(0, ratio) / P.speedMin));
}

/**
 * Combate contra otro país (sección 05.2), por casilla. `def`: tropas del
 * defensor; `atk`: tropas del ataque; `defTiles`: casillas del defensor;
 * `front`: ancho del frente. Devuelve las bajas de cada lado y la fracción de
 * tick que cuesta la casilla (sin los multiplicadores de terreno y defensa).
 */
export function pvpTile(def, atk, defTiles, front, { traitor = false, bigAttacker = 1, bigDefender = 1 } = {}) {
  const P = MECH.pvp;
  const ratio = def / Math.max(1, atk);
  const density = def / Math.max(1, defTiles);
  const attackerLossPerMag = (traitor ? P.traitorDebuff : 1) * clamp(ratio, P.ratioMin, P.ratioMax) * (P.lossBase * bigAttacker * bigDefender + P.lossPerDensity * density);
  const speedCost = (pvpSpeedRatio(ratio) * clamp(ratio / P.speedHighDiv, 1, P.speedHighMax)) / P.speedDiv;
  return { ratio, attackerLossPerMag, defenderLoss: density, speedCost, perFront: speedCost / Math.max(1, front) };
}

/**
 * Bonus de imperio grande (atacante o defensor). El documento los nombra
 * pero no da su función: PROPUESTA neutra (1) hasta tener el dato.
 */
export function bigEmpireBonus() {
  return 1;
}

/** Oro de un mercante para cada propietario (sección 04.3, guía 2026). */
export function tradeGold(distance, mult = 1) {
  const T = MECH.trade;
  return Math.floor((T.sigmoidMax / (1 + detExp(-T.sigmoidK * (distance - T.sigmoidMid))) + T.perTile * distance) * mult);
}

/** Probabilidad de que un puerto lance un mercante en esta consulta (PROPUESTA del documento). */
export function tradeSpawnChance(portLevel, rejections, globalShips) {
  const T = MECH.trade;
  const boost = Math.max(1, portLevel);
  const saturation = Math.max(T.saturationMin, 1 - globalShips / T.saturationShips);
  return 1 / Math.max(1, Math.floor(T.probBase / (boost * boost) / (rejections + 1) / saturation));
}

/**
 * Precio del siguiente edificio o unidad (sección 04.2). `n`: cuántos tiene
 * ya el jugador, contando los niveles subidos (city, port, factory, fort, sam,
 * warship).
 */
export function priceFor(kind, n) {
  const P = MECH.prices;
  const pow2 = (k) => {
    let v = 1;
    for (let i = 0; i < Math.min(k, 40); i++) v *= 2;
    return v;
  };
  switch (kind) {
    case 'city':
      return Math.min(P.city.cap, P.city.base * pow2(n.city || 0));
    case 'port':
    case 'factory':
      return Math.min(P.portFactory.cap, P.portFactory.base * pow2((n.port || 0) + (n.factory || 0)));
    case 'fort':
      return Math.min(P.fort.cap, P.fort.step * ((n.fort || 0) + 1));
    case 'warship':
      return Math.min(P.warship.cap, P.warship.step * ((n.warship || 0) + 1));
    case 'sam':
      return Math.min(P.sam.cap, P.sam.step * ((n.sam || 0) + 1));
    case 'silo':
      return P.silo;
    case 'missile':
      return P.missile;
    case 'hbomb':
      return P.hbomb;
    case 'mirv':
      return P.mirv;
    default:
      return Infinity;
  }
}
