// Caracteres de las naciones de la IA (documento de gameplay, 05: «IA de
// rivales»). Seis maneras de jugar —expansionista, industrial, comercial,
// defensiva, agresiva y diplomática— hechas solo con lo que ya sabe hacer la
// IA: cada una mueve los umbrales con los que BotBrain (src/bot.js) decide a
// quién atacar, qué construir y con quién pactar. Ninguna recibe oro, tropas
// ni ventajas ocultas: deciden distinto, no tienen más.
//
// Dos reglas fijas, por las prioridades del proyecto:
//   · ningún carácter usa las bombas más que antes (`silo` y `missile` son
//     multiplicadores ≤ 1 y se aplican sobre la agresividad sin carácter);
//   · con la regla `aiProfiles` apagada (competitivo), o con el carácter
//     NEUTRAL, la IA decide exactamente igual que antes de existir esto.
//
// Y una regla de equilibrio: lo que mueve la intensidad de la guerra
// (`aggression`, `keep`, `odds`, `wars`) suma cero, o casi, entre los seis. Lo
// que un carácter tiene de prudente, otro lo tiene de lanzado: así el mundo
// se reparte al mismo ritmo que antes y la partida no se alarga (medido en
// docs/ia-perfiles.md; al tocar un carácter, hay que volver a medir). Y una
// nación que ya es grande (BIG_SHARE de la tierra) deja la prudencia de su
// carácter y remata como las de siempre: una defensiva en cabeza no alarga
// el final.
//
// El carácter de cada nación sale de la semilla y de su número, sin gastar el
// azar de la partida: es el mismo en todos los equipos de una sala.

/** Parte de la tierra a partir de la que una nación deja la prudencia de su carácter en la guerra. */
export const BIG_SHARE = 0.1;

/** Valores de siempre: con ellos BotBrain hace exactamente lo que hacía. */
export const NEUTRAL = Object.freeze({
  // Rasgos (se suman al que le toca por azar)
  aggression: 0,
  diplomacy: 0,
  loyalty: 0,
  cunning: 0, // cuánto se defiende con contraataques
  // Guerra
  keep: 0, // parte del máximo que guarda en casa (se suma)
  odds: 0, // ventaja que pide para atacar (se suma)
  wars: 0, // guerras a la vez (se suma)
  colony: 0.45, // cuánto le atraen las colonias
  pressed: 0.3, // cuánto le atrae quien ya está siendo atacado
  points: 1, // cuánto le atraen los puntos estratégicos del rival (×)
  // Economía y obras
  threat: 1.3, // cuánto más fuerte ha de ser un vecino para levantar un fuerte
  forts: 0, // fuertes de más
  capUp: 0.35, // probabilidad de subir el ayuntamiento cuando puede
  factory1: 0.6, // probabilidad de esa primera fábrica
  factory: 0.35, // probabilidad de las siguientes
  factoryPer: 3000, // casillas (de RES 1) por fábrica
  port: 0.4, // probabilidad de un puerto
  portPer: 5000, // casillas por puerto
  sam: 0.4, // probabilidad de un antimisiles si le alcanza un silo
  upgrade: 0.4, // probabilidad de mejorar un edificio en vez de levantar otro
  silo: 1, // probabilidad de un silo (×, nunca más de 1)
  missile: 1, // probabilidad de lanzar una bomba (×, nunca más de 1)
  warship: 0, // probabilidad de un buque (se suma)
  bankAt: 0.9, // parte del máximo a partir de la que guarda tropas en la reserva
  bankShare: 0.25, // parte que guarda
  help: 0.15, // probabilidad de mandar refuerzos a un aliado atacado
  boats: 1, // desembarcos a la vez (con vecinos por tierra)
  sea: 0.25, // probabilidad de probar por mar
  workers: 0, // reparto soldados/trabajadores (se suma; solo con esa economía)
  spec: null, // especialización (perfil Trinchera); null = según sus rasgos
  tech: null, // orden de las ramas de tecnología; null = según sus rasgos
});

/**
 * Los seis caracteres. `name` va con «nación» (femenino). `short` es lo que
 * ve el jugador en la ficha de la nación: qué esperar de ella. Solo dice lo
 * que la medición confirma (docs/ia-perfiles.md): p. ej. la comercial levanta
 * antes su puerto, pero no acaba con más puertos que las demás, así que su
 * frase habla de lo que sí se nota (más pactos y menos caídas tempranas).
 */
export const AI_PROFILES = Object.freeze({
  expansionista: {
    name: 'Expansionista',
    icon: '🧭',
    short: 'Cruza el mar antes que nadie: desembarca en otras costas en vez de esperar en casa.',
    mods: { colony: 0.75, boats: 2, sea: 0.4, port: 0.55, upgrade: 0.3, silo: 0.8, missile: 0.8 },
  },
  industrial: {
    name: 'Industrial',
    icon: '🏭',
    short: 'Invierte en fábricas y en mejorar los edificios que ya tiene.',
    mods: { factory1: 0.75, factory: 0.5, factoryPer: 2400, capUp: 0.45, upgrade: 0.5, points: 1.3, silo: 0.8, missile: 0.8, workers: -0.05, spec: 'industria', tech: ['eco', 'mil', 'def'] },
  },
  comercial: {
    name: 'Comercial',
    icon: '⚓',
    short: 'Busca socios antes que enemigos: firma más pactos y aguanta mejor el principio.',
    mods: { aggression: -0.06, diplomacy: 0.1, port: 0.55, portPer: 4200, warship: 0.15, colony: 0.55, silo: 0.6, missile: 0.6, workers: -0.05, spec: 'infra', tech: ['eco', 'def', 'mil'] },
  },
  defensivo: {
    name: 'Defensiva',
    icon: '🛡',
    short: 'Se fortifica, guarda reserva y contraataca; solo ataca con ventaja clara.',
    mods: { aggression: -0.1, loyalty: 0.15, cunning: 0.3, keep: 0.05, odds: 0.1, wars: -1, threat: 1.1, forts: 1, sam: 0.7, bankAt: 0.8, bankShare: 0.35, silo: 0.5, missile: 0.6, spec: 'urbano', tech: ['def', 'eco', 'mil'] },
  },
  agresivo: {
    name: 'Agresiva',
    icon: '🗡',
    short: 'Abre guerras con poca ventaja y se lanza sobre quien ya está siendo atacado.',
    mods: { aggression: 0.16, diplomacy: -0.15, loyalty: -0.15, keep: -0.03, odds: -0.06, wars: 1, pressed: 0.5, spec: 'industria', tech: ['mil', 'def', 'eco'] },
  },
  diplomatico: {
    name: 'Diplomática',
    icon: '🕊',
    short: 'Busca alianzas y pactos, rara vez traiciona y acude en ayuda de sus aliados.',
    mods: { aggression: -0.04, diplomacy: 0.3, loyalty: 0.25, help: 0.4, silo: 0.5, missile: 0.6, spec: 'infra', tech: ['eco', 'def', 'mil'] },
  },
});

export const AI_PROFILE_IDS = Object.freeze(Object.keys(AI_PROFILES));

const MODS = new Map(AI_PROFILE_IDS.map((id) => [id, Object.freeze({ ...NEUTRAL, ...AI_PROFILES[id].mods })]));

/** Umbrales de un carácter (los de siempre si no existe). */
export function profileMods(id) {
  return MODS.get(id) || NEUTRAL;
}

/**
 * Carácter de la nación `id` en la partida de semilla `seed`: siempre el
 * mismo, repartido por igual entre los seis y sin gastar el azar del juego.
 */
export function pickAiProfile(seed, id) {
  let h = (Math.imul((seed >>> 0) ^ 0x51ed270b, 2246822519) ^ Math.imul((id >>> 0) + 1, 3266489917)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  return AI_PROFILE_IDS[h % AI_PROFILE_IDS.length];
}

/** Texto de la ficha de una nación: «🛡 Defensiva», o '' si no tiene carácter. */
export function profileLabel(id) {
  const p = AI_PROFILES[id];
  return p ? `${p.icon} ${p.name}` : '';
}
