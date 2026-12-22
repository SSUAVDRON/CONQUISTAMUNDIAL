// Catálogo de la progresión y la economía de la cuenta (doc-2.5): todo lo que
// se ajusta sin tocar el motor está aquí (cuánto da cada cosa, las misiones,
// los rangos, los cofres, la temporada y los precios de la tienda). Solo
// datos y funciones puras: lo usan el perfil (profile.js), la interfaz y el
// servidor (api/economia.json se genera desde aquí con herramientas/economia.js).
//
// Las monedas de la cuenta no tienen nada que ver con el oro de la partida:
// el oro se reinicia en cada partida y no se compra ni se cambia por monedas.
// Nada de lo que se compra da ventaja militar: solo aspecto.
//
// Ritmo (10-dic-2026). Medido con un jugador nuevo de 3 partidas al día que
// gana la mitad: antes juntaba 3.840 monedas el primer día y 45.940 en un mes
// (toda la tienda cuesta 39.450); solo las gestas repartían 25.460. Ahora lo
// que paga es jugar: la partida da lo mismo y todo lo demás (misiones,
// gestas, niveles, cofres y temporada) entre un tercio y un sexto, para que
// un objeto legendario sea cosa de un par de semanas y la tienda entera, de
// varios meses. Los precios no cambian.

// ------------------------------------------------------------- economía

export const ECONOMIA = {
  // Por partida válida (ver partidaValida): 10 y, aparte, solo la mejor de
  // las bonificaciones de puesto (excluyentes)
  partida: { valida: 10, top10: 15, top3: 30, victoria: 60 },
  // Una partida cuenta si duró al menos esto y no se abandonó al principio
  // (contra el «farmeo» de partidas cortas)
  partidaMinSegundos: 180,
  // Cada subida de nivel (y, al cambiar de rango, lo de RANGOS.premio)
  nivel: 15,
  // Las misiones y recompensas hechas se pueden reclamar hasta tantos días
  // después de terminar su día o su semana
  graciaDias: 3,
  // Partidas al día que dan monedas en cada dispositivo (contra el «farmeo»)
  partidasDiaMax: 20,
  // Una partida sin hacer nada (ni construir, ni eliminar, ni pactar, ni
  // pasar de esta parte de la tierra) no cuenta: contra jugar en «piloto automático»
  inactivaPct: 0.003,
};

/** ¿Cuenta la partida para las recompensas? */
export function partidaValida(r) {
  if (!r) return false;
  if (r.interrupted) return false;
  if ((r.seconds || 0) < ECONOMIA.partidaMinSegundos && !(r.won || r.alliedWin)) return false;
  // Abandonar con la partida en marcha (en pie y sin terminar) no da premio de partida
  if (r.alive && !r.ended && !r.won) return false;
  // Inactiva: ni construir, ni eliminar, ni pactar, ni crecer
  if (!r.won && !r.alliedWin && !(r.built > 0) && !(r.kills > 0) && !(r.alliances > 0) && (r.maxShare || 0) < ECONOMIA.inactivaPct) return false;
  return true;
}

/** Monedas de una partida válida: base + la mejor bonificación de puesto. */
export function monedasPartida(r) {
  if (!partidaValida(r)) return { total: 0, base: 0, extra: 0, motivo: 'Partida no válida' };
  const E = ECONOMIA.partida;
  let extra = 0;
  let motivo = 'Partida completada';
  if (r.won || r.alliedWin) {
    extra = E.victoria;
    motivo = 'Victoria';
  } else if (r.place > 0 && r.place <= 3 && (r.of || 0) >= 4) {
    extra = E.top3;
    motivo = 'Entre los 3 primeros';
  } else if (r.place > 0 && r.place <= 10 && (r.of || 0) >= 11) {
    extra = E.top10;
    motivo = 'Entre los 10 primeros';
  }
  return { total: E.valida + extra, base: E.valida, extra, motivo };
}

// ------------------------------------------------------------- rangos

/** Rangos militares por nivel (experiencia y trayectoria, nunca ventaja). */
export const RANGOS = [
  { desde: 1, id: 'recluta', nombre: 'Recluta', color: '#b9c0cf', premio: 0 },
  { desde: 5, id: 'soldado', nombre: 'Soldado', color: '#9fd17a', premio: 40 },
  { desde: 10, id: 'cabo', nombre: 'Cabo', color: '#7fc8ff', premio: 50 },
  { desde: 15, id: 'sargento', nombre: 'Sargento', color: '#6fa8ff', premio: 60 },
  { desde: 20, id: 'teniente', nombre: 'Teniente', color: '#b48cff', premio: 75 },
  { desde: 30, id: 'capitan', nombre: 'Capitán', color: '#d98cff', premio: 90 },
  { desde: 40, id: 'comandante', nombre: 'Comandante', color: '#ff9d6b', premio: 100 },
  { desde: 50, id: 'coronel', nombre: 'Coronel', color: '#ffb84d', premio: 120 },
  { desde: 65, id: 'general', nombre: 'General', color: '#ffd166', premio: 140 },
  { desde: 80, id: 'mariscal', nombre: 'Mariscal', color: '#ffe08a', premio: 160 },
  { desde: 100, id: 'leyenda', nombre: 'Leyenda', color: '#fff4c8', premio: 300 },
];

export function rangoDe(nivel) {
  let r = RANGOS[0];
  for (const x of RANGOS) if (nivel >= x.desde) r = x;
  return r;
}

/** El siguiente rango (o null si ya es el último). */
export function siguienteRango(nivel) {
  return RANGOS.find((x) => x.desde > nivel) || null;
}

/**
 * Experiencia para llegar al nivel n (n ≥ 1): curva que sube poco a poco
 * (60·(n−1)² hasta el 20 y más suave después, para que el 100 sea un objetivo
 * de largo plazo y no imposible). Configurable aquí.
 */
export const NIVEL_MAX = 100;
export function xpParaNivel(n) {
  if (n <= 1) return 0;
  const a = Math.min(n, 20) - 1;
  const base = 60 * a * a;
  if (n <= 20) return base;
  const b = n - 20;
  return base + 2280 * b + 30 * b * b;
}

// ---------------------------------------------- premios de cada nivel

/**
 * Lo que da cada nivel al llegar: monedas siempre; en algunos, un cofre o un
 * objeto; al cambiar de rango, además, su premio. Se reclama (no llega solo).
 */
export function premioNivel(n) {
  const out = { monedas: ECONOMIA.nivel, cofre: null, rango: null };
  const r = RANGOS.find((x) => x.desde === n);
  if (r && n > 1) {
    out.rango = r.id;
    out.monedas += r.premio;
  }
  // Cofre de comandante en los niveles redondos
  if (n % 5 === 0) out.cofre = 'comandante';
  return out;
}

// -------------------------------------------------------------- misiones

/**
 * Misiones. `need`: cuánto hay que acumular; `step(r)`: cuánto suma una
 * partida (válida); `coins`: lo que da; `perfil`: solo con ese perfil de
 * reglas; `nivel`: a partir de qué nivel puede salir.
 */
export const MISIONES_DIARIAS = [
  { id: 'd_jugar2', icon: 'espadas', name: 'Completa 2 partidas', need: 2, coins: 15, step: () => 1 },
  { id: 'd_capital', icon: 'corona', name: 'Conquista una capital enemiga', need: 1, coins: 20, step: (r) => r.capitalsTaken || 0 },
  { id: 'd_alianza', icon: 'pacto', name: 'Firma una alianza', need: 1, coins: 10, step: (r) => r.alliances || 0 },
  { id: 'd_ciudades3', icon: 'ciudad', name: 'Construye 3 ciudades', need: 3, coins: 15, step: (r) => r.citiesBuilt ?? Math.min(3, Math.floor((r.built || 0) / 3)) },
  { id: 'd_eliminar2', icon: 'calavera', name: 'Elimina 2 naciones', need: 2, coins: 20, step: (r) => r.kills || 0 },
  { id: 'd_top10', icon: 'laurel', name: 'Termina entre los 10 mejores', need: 1, coins: 25, step: (r) => (r.won || r.alliedWin || (r.place > 0 && r.place <= 10 && (r.of || 0) >= 11) ? 1 : 0) },
  { id: 'd_victoria', icon: 'trofeo', name: 'Gana una partida', need: 1, coins: 25, nivel: 3, step: (r) => (r.won || r.alliedWin ? 1 : 0) },
  { id: 'd_edificios6', icon: 'martillo', name: 'Construye 6 edificios', need: 6, coins: 15, step: (r) => r.built || 0 },
  { id: 'd_territorio20', icon: 'mapa', name: 'Llega al 20 % de la tierra', need: 1, coins: 20, step: (r) => (r.maxShare >= 0.2 ? 1 : 0) },
  { id: 'd_misil', icon: 'cohete', name: 'Lanza una bomba', need: 1, coins: 15, nivel: 4, step: (r) => r.missiles || 0 },
  { id: 'd_desembarco', icon: 'ancla', name: 'Desembarca 2 veces', need: 2, coins: 15, step: (r) => r.landings || 0 },
  { id: 'd_puntos', icon: 'diana', name: 'Toma 2 puntos estratégicos', need: 2, coins: 15, step: (r) => r.pointsTaken || 0 },
  { id: 'd_sobrevivir', icon: 'escudo', name: 'Sigue en pie a los 10 minutos', need: 1, coins: 15, step: (r) => (r.survivedSeconds >= 600 ? 1 : 0) },
  { id: 'd_equipo', icon: 'equipo', name: 'Juega una partida en línea', need: 1, coins: 20, step: (r) => (r.online ? 1 : 0) },
];
export const BONUS_DIARIO = 25;

export const MISIONES_SEMANALES = [
  { id: 's_partidas15', icon: 'espadas', name: 'Completa 15 partidas', need: 15, coins: 80, step: () => 1 },
  { id: 's_victorias3', icon: 'trofeo', name: 'Consigue 3 victorias', need: 3, coins: 100, step: (r) => (r.won || r.alliedWin ? 1 : 0) },
  { id: 's_eliminar25', icon: 'calavera', name: 'Elimina 25 naciones', need: 25, coins: 60, step: (r) => r.kills || 0 },
  { id: 's_edificios30', icon: 'martillo', name: 'Construye 30 edificios', need: 30, coins: 60, step: (r) => r.built || 0 },
  { id: 's_diarias12', icon: 'diana', name: 'Completa 12 misiones diarias', need: 12, coins: 90, fuente: 'diarias' },
];
export const BONUS_SEMANAL = 120;

/** Misiones especiales de la temporada (ver TEMPORADA). */
export const MISIONES_ESPECIALES = [
  { id: 'e_capitales5', icon: 'corona', name: 'Conquista 5 capitales en la temporada', need: 5, coins: 80, step: (r) => r.capitalsTaken || 0 },
  { id: 'e_victorias10', icon: 'trofeo', name: 'Gana 10 partidas en la temporada', need: 10, coins: 150, step: (r) => (r.won || r.alliedWin ? 1 : 0) },
  { id: 'e_online10', icon: 'equipo', name: 'Juega 10 partidas en línea', need: 10, coins: 100, step: (r) => (r.online ? 1 : 0) },
];

// ---------------------------------------------------------------- gestas

/** Categorías de las gestas (para la pestaña Gestas). */
export const CATEGORIAS_GESTAS = [
  { id: 'conquista', nombre: 'Conquista', icon: 'mapa' },
  { id: 'guerra', nombre: 'Guerra', icon: 'espadas' },
  { id: 'economia', nombre: 'Economía', icon: 'monedas' },
  { id: 'diplomacia', nombre: 'Diplomacia', icon: 'pacto' },
  { id: 'clasificacion', nombre: 'Clasificación', icon: 'laurel' },
  { id: 'trayectoria', nombre: 'Trayectoria', icon: 'insignia' },
];

/** Categoría de cada gesta (las que no están, Trayectoria). */
export const GESTA_CATEGORIA = {
  gran_victoria: 'conquista', relampago: 'conquista', medio_mundo: 'conquista', imperio: 'conquista', capitalino: 'conquista', estratega: 'conquista', emperador: 'conquista', marino: 'conquista', remontada: 'conquista', resistente: 'conquista',
  verdugo: 'guerra', tormenta: 'guerra', centurion: 'guerra', lluvia_fuego: 'guerra', almirante: 'guerra', saqueador: 'guerra', superviviente: 'guerra', aguante: 'guerra',
  arquitecto: 'economia', metropolis: 'economia', urbanista: 'economia', industrial: 'economia', constructor: 'economia', tesoro: 'economia', millonario: 'economia', magnate_oro: 'economia', magnate_mundial: 'economia', cientifico: 'economia', coleccionista: 'economia',
  alianza_victoriosa: 'diplomacia', diplomatico: 'diplomacia', diplomatico_total: 'diplomacia', pacificador: 'diplomacia', traidor: 'diplomacia', cooperativo: 'diplomacia', en_compania: 'diplomacia',
  clasificado: 'clasificacion', liga_bronce: 'clasificacion', liga_plata: 'clasificacion', liga_oro: 'clasificacion', liga_platino: 'clasificacion', liga_diamante: 'clasificacion', liga_maestro: 'clasificacion', racha: 'clasificacion', top10: 'clasificacion', podio: 'clasificacion',
};
export const categoriaGesta = (id) => GESTA_CATEGORIA[id] || 'trayectoria';

/** Lo más que da una gesta. */
export const GESTA_MAX = 250;
/**
 * Monedas de una gesta: la cuarta parte de las que tiene definidas (de 10 a
 * 250). Antes era vez y media (de 100 a 1.500): en las tres primeras
 * partidas caían más de 3.000 monedas solo en gestas.
 */
export function monedasGesta(a) {
  return Math.max(10, Math.min(GESTA_MAX, Math.round(((a && a.coins) || 100) * 0.25 / 5) * 5));
}

// ---------------------------------------------------------------- cofres

/**
 * Cofres. Contenido conocido de antemano (lo que dice `contenido`), salvo el
 * objeto aleatorio, que sale con las probabilidades que se muestran
 * (`probabilidades`, por rareza). Un objeto repetido se cambia por monedas.
 */
export const COFRES = {
  suministros: { id: 'suministros', nombre: 'Cofre de suministros', desc: 'Gratis cada 4 horas', cadaMs: 4 * 3600 * 1000, monedas: [10, 30], probObjeto: 0.05, probabilidades: { poco: 0.75, raro: 0.22, epico: 0.03 }, color: '#c98a3a' },
  campana: { id: 'campana', nombre: 'Cofre de campaña', desc: 'Al completar las misiones de la semana', monedas: [40, 80], probObjeto: 1, probabilidades: { poco: 0.6, raro: 0.3, epico: 0.1 }, color: '#4f8fd6' },
  comandante: { id: 'comandante', nombre: 'Cofre de comandante', desc: 'En los niveles redondos (5, 10, 15…)', monedas: [60, 100], probObjeto: 1, probabilidades: { raro: 0.7, epico: 0.25, legendario: 0.05 }, color: '#b866ff' },
  temporada: { id: 'temporada', nombre: 'Cofre de temporada', desc: 'En el camino de la temporada', monedas: [80, 140], probObjeto: 1, probabilidades: { raro: 0.5, epico: 0.4, legendario: 0.1 }, color: '#ff9d2e' },
};
/** Cofres que se compran con monedas en la tienda (el de suministros es gratis cada 4 horas). */
export const COFRES_VENTA = { campana: 300, comandante: 700 };
/** El cofre que da completar las misiones de la semana. */
export const COFRE_SEMANAL = 'campana';

/**
 * La tienda del día (tienda.js, tiendaDelDia): no todo está a la venta a la
 * vez. Cada día (cambia a medianoche de la España peninsular en invierno: las
 * 23:00 UTC) salen unas ofertas con descuento, que se compran una vez, y unos
 * pocos objetos a su precio; los cofres y los impulsos se venden siempre. La
 * elección sale de la fecha (igual para todos) y el servidor la repite para
 * cobrar las ofertas (api/progreso.php, con economia.json).
 */
export const TIENDA_DIA = {
  desfaseMs: 3600000,
  ofertas: [
    // La oferta del día: grande, de lo mejor
    { rarezas: ['epico', 'legendario'], descuentos: [30, 35, 40] },
    { rarezas: ['raro'], descuentos: [20, 25, 30] },
    // Un cofre rebajado
    { cofres: ['campana', 'comandante'], descuentos: [25, 30, 35] },
  ],
  // A su precio: un hueco por objeto, con las rarezas que pueden salir en él
  enVenta: [['poco'], ['poco'], ['poco', 'raro'], ['raro'], ['raro'], ['epico', 'legendario']],
};

/** Monedas que da un objeto repetido según su rareza. */
export const COMPENSACION_REPETIDO = { comun: 10, poco: 20, raro: 40, epico: 80, legendario: 150 };

// ------------------------------------------------------------- temporada

/** Temporadas de ~30 días: gratis, con su camino, misiones y tema. */
export const TEMPORADA = {
  dias: 30,
  // Primer día de la temporada 1 (UTC)
  inicio: Date.UTC(2026, 10, 1),
  xpPorPaso: 400,
  pasos: 30,
  temas: [
    { nombre: 'Tormenta de invierno', color: '#7fc8ff', acento: '#e6f6ff' },
    { nombre: 'Frente de fuego', color: '#ff8a4c', acento: '#ffe0c8' },
    { nombre: 'Mareas de guerra', color: '#4fd1c5', acento: '#d9fffb' },
    { nombre: 'Corona de hierro', color: '#ffd166', acento: '#fff4d6' },
  ],
};

/** Temporada en `t` (ms): número (desde 1), tema, inicio y fin. */
export function temporadaEn(t = Date.now()) {
  const ms = TEMPORADA.dias * 86400000;
  const n = Math.max(1, Math.floor((t - TEMPORADA.inicio) / ms) + 1);
  const inicio = TEMPORADA.inicio + (n - 1) * ms;
  return { n, id: `T${n}`, tema: TEMPORADA.temas[(n - 1) % TEMPORADA.temas.length], inicio, fin: inicio + ms };
}

/** Lo que da el paso `k` (1..pasos) del camino de la temporada. */
export function premioTemporada(k) {
  if (k % 10 === 0) return { monedas: 60, cofre: 'temporada' };
  if (k % 5 === 0) return { monedas: 40, cofre: null };
  return { monedas: 15 + (k % 3) * 5, cofre: null };
}

// ----------------------------------------------------------------- tienda

/**
 * Precios de la tienda por categoría (lo que vale cada tipo de objeto según
 * su rareza). Un objeto puede fijar el suyo con `precio` en PRECIOS_OBJETO.
 */
export const PRECIOS = {
  emoji: { comun: 150, poco: 150, raro: 250, epico: 400, legendario: 600 },
  forma: { comun: 250, poco: 250, raro: 350, epico: 500, legendario: 800 },
  simbolo: { comun: 250, poco: 250, raro: 350, epico: 500, legendario: 800 },
  marco: { comun: 500, poco: 500, raro: 650, epico: 900, legendario: 1500 },
  estandarte: { comun: 300, poco: 300, raro: 450, epico: 700, legendario: 1200 },
  color: { comun: 250, poco: 250, raro: 400, epico: 600, legendario: 1000 },
  titulo: { comun: 300, poco: 300, raro: 450, epico: 700, legendario: 1200 },
  patron: { comun: 750, poco: 750, raro: 900, epico: 1200, legendario: 2000 },
  edificios: { comun: 1000, poco: 1000, raro: 1500, epico: 2500, legendario: 3500 },
  barcos: { comun: 750, poco: 750, raro: 1200, epico: 2000, legendario: 3000 },
  bombas: { comun: 1000, poco: 1000, raro: 1500, epico: 2000, legendario: 3500 },
  impulso: { comun: 300, poco: 300, raro: 300, epico: 300, legendario: 300 },
};

/** Precio fijo de algunos objetos (sustituye al de su categoría). */
export const PRECIOS_OBJETO = {};

/**
 * Impulsos de progreso: más experiencia durante un tiempo. La experiencia
 * solo desbloquea recompensas fuera de la partida (nunca ventaja militar).
 */
export const IMPULSOS = [
  { id: 'xp2_1h', nombre: 'Doble experiencia · 1 h', mult: 2, ms: 3600 * 1000, precio: 300 },
  { id: 'xp15_24h', nombre: '+50 % de experiencia · 24 h', mult: 1.5, ms: 24 * 3600 * 1000, precio: 600 },
];

/**
 * Lo máximo que puede dar cada tipo de reclamación (lo comprueba también el
 * servidor): el tipo es lo que va antes del primer «:» en su id.
 */
export const LIMITES_RECLAMO = {
  partida: ECONOMIA.partida.valida + ECONOMIA.partida.victoria,
  nivel: ECONOMIA.nivel + Math.max(...RANGOS.map((r) => r.premio)),
  diaria: Math.max(...MISIONES_DIARIAS.map((m) => m.coins)),
  'diaria-bonus': BONUS_DIARIO,
  semanal: Math.max(...MISIONES_SEMANALES.map((m) => m.coins)),
  'semanal-bonus': BONUS_SEMANAL,
  especial: Math.max(...MISIONES_ESPECIALES.map((m) => m.coins)),
  gesta: GESTA_MAX,
  cofre: Math.max(...Object.values(COFRES).map((c) => c.monedas[1])) + Math.max(...Object.values(COMPENSACION_REPETIDO)),
  temporada: 60,
  // Premio de la liga al cambiar de temporada de la clasificatoria (rangos.js)
  liga: 1000,
  // Monedas que se traen de un dispositivo al crear la cuenta (una vez): lo que
  // junta un mes entero quien juega tres partidas al día (14.180; ver
  // tests/ritmo-monedas.test.js). Con 100.000 bastaba una petición a mano para
  // tener la tienda entera.
  migracion: 15000,
};
/**
 * Y los objetos: hasta este valor (a precio de tienda). Lo que no quepa sigue
 * en el dispositivo, pero no pasa a la cuenta.
 */
export const MIGRACION_OBJETOS = 20000;
