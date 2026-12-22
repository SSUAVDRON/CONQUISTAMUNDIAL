// Suelo de cada casilla de tierra, tal como se ve en el mapa: hierba (verde y
// llanura seca), tierra (desierto y arena), roca (montaña) o nieve (cumbres).
// Lo usan el pintado del terreno (su color) y la simulación (doc-2.5: lo que
// cuesta conquistar cada casilla), así que lo que ves es lo que pagas.
//
// Puro y determinista: solo aritmética sobre los datos del mapa (altura,
// latitud y ruido con semilla). Las latitudes, que salen de funciones
// trigonométricas, se redondean para que den lo mismo en cualquier navegador.
import { RES, TERRAIN } from './config.js';
import { hash2 } from './noise.js';

const { WATER } = TERRAIN;

/** Clases de suelo (0 = agua). */
export const SOIL = { WATER: 0, GRASS: 1, DRY: 2, DESERT: 3, SAND: 4, ROCK: 5, SNOW: 6 };
/** Tipo de suelo de la simulación por clase: 1 hierba, 2 tierra, 3 roca, 4 nieve. */
const KIND_OF = [0, 1, 1, 2, 2, 3, 4];

const FALLBACK_M = [0, 150, 1200, 2600]; // altura por tipo, si el mapa no trae relieve

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Semilla del dibujo del terreno de un mapa (la misma para el color y la simulación). */
export function terrainSeed(map) {
  return (map.width * 73856093) ^ (map.height * 19349663);
}

/** Latitud de cada fila (grados, redondeada a 1/1000) en los mapas reales; null en los aleatorios. */
function latitudes(map) {
  if (!map.lat) return null;
  const H = map.height;
  const miller = (d) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((d * Math.PI) / 180)));
  const yTop = miller(map.lat[1]);
  const yBottom = miller(map.lat[0]);
  const lats = new Float64Array(H);
  for (let y = 0; y < H; y++) {
    const m = yTop - ((y + 0.5) / H) * (yTop - yBottom);
    lats[y] = Math.round((2.5 * (Math.atan(Math.exp(0.8 * m)) - Math.PI / 4) * 180 * 1000) / Math.PI) / 1000;
  }
  return lats;
}

/** «Altura de color» (m) a la que empieza cada clase: hierba, llanura seca, tierra, roca y nieve. */
export const SOIL_FROM = [0, 0, 300, 430, 430, 1450, 2700];

/** Clase de suelo según la «altura de color» `v` (m); `sandy`: en la tierra, un arenal. */
export function soilClass(v, sandy = false) {
  if (v < 300) return SOIL.GRASS;
  if (v < 430) return SOIL.DRY;
  if (v < 1450) return sandy ? SOIL.SAND : SOIL.DESERT;
  if (v < 2700) return SOIL.ROCK;
  return SOIL.SNOW;
}

/** Aridez (0-1) de la franja de desiertos a la latitud `lat` (en valor absoluto), sin el ruido de la humedad. */
export const dryBand = (lat) => smooth(10, 17, lat) * (1 - smooth(31, 38, lat));
/** Frío (0-1) a la latitud `lat` (en valor absoluto): hacia los polos, la nieve y la roca empiezan mucho más abajo. */
export const coldBand = (lat) => smooth(56, 76, lat);
/** Parte del frío que cuenta a la altura `e` (m): al nivel del mar, nada. */
export const chillAt = (cold, e) => cold * smooth(150, 1000, e);
/** Metros de «altura de color» que suman la aridez y el frío. */
export const DRY_M = 650;
export const COLD_M = 1100;

/**
 * valueNoise fila a fila (mismos números): lo que solo depende de la columna se
 * calcula una vez, y los valores de las esquinas de las celdas, una vez por
 * fila de celdas. `fila(y)` y luego `en(x)`.
 */
class RuidoPorFilas {
  constructor(W, cell, seed) {
    this.cell = cell;
    this.seed = seed;
    this.x0 = new Int32Array(W);
    this.sx = new Float64Array(W);
    for (let x = 0; x < W; x++) {
      const fx = x / cell;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      this.x0[x] = x0;
      this.sx[x] = tx * tx * (3 - 2 * tx);
    }
    const n = this.x0[W - 1] + 2;
    this.y0 = -9;
    this.sy = 0;
    this.arriba = new Float64Array(n);
    this.abajo = new Float64Array(n);
  }

  fila(y) {
    const fy = y / this.cell;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    this.sy = ty * ty * (3 - 2 * ty);
    if (y0 === this.y0) return;
    const { arriba, abajo, seed } = this;
    if (y0 === this.y0 + 1) {
      this.arriba = abajo;
      this.abajo = arriba;
    } else for (let k = 0; k < arriba.length; k++) arriba[k] = hash2(k, y0, seed);
    const nueva = this.abajo;
    for (let k = 0; k < nueva.length; k++) nueva[k] = hash2(k, y0 + 1, seed);
    this.y0 = y0;
  }

  en(x) {
    const k = this.x0[x];
    const sx = this.sx[x];
    const { sy } = this;
    const a = this.arriba[k];
    const b = this.arriba[k + 1];
    const c = this.abajo[k];
    const d = this.abajo[k + 1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
}

/**
 * Recorre la tierra del mapa y dice la clase de suelo de cada casilla (ver
 * SOIL). La clase sale de la altura real de la casilla (el relieve del mapa,
 * interpolado) más lo que suman el clima (la franja de desiertos y el frío de
 * los polos) y un grano fino: las cordilleras se ven donde están, sin manchas
 * de ruido. Si se pasa `sink(i, cls, e, v, dry, cold, chill, speck)`, lo llama
 * por cada casilla de tierra con su clase, su altura y su «altura de color»
 * (m), la aridez, el frío de su latitud, el que cuenta en su altura y el
 * grano, para que el pintado no los recalcule.
 *
 * Devuelve `filas(cls, yA, yB)`, que rellena las filas [yA, yB) de `cls`. Cada
 * fila sale solo de su posición (no de las demás), así que hacerlo por tandas
 * da lo mismo que de una vez.
 */
export function soilScanner(map, sink = null) {
  const { width: W, terrain } = map;
  const seed = terrainSeed(map);
  const latOf = latitudes(map);
  const rel = map.relief;
  const cresta1 = new RuidoPorFilas(W, 2.4 * RES, seed + 21);
  const cresta2 = new RuidoPorFilas(W, 1 * RES, seed + 22);
  const humedad1 = new RuidoPorFilas(W, 30 * RES, seed);
  const humedad2 = new RuidoPorFilas(W, 6 * RES, seed + 3);
  const manchas = new RuidoPorFilas(W, 1.5 * RES, seed + 5);
  const cuencas = new RuidoPorFilas(W, 4 * RES, seed + 7);
  const ruidos = [cresta1, cresta2, humedad1, humedad2, manchas, cuencas];
  return (cls, yA, yB) => {
    for (let y = yA; y < yB; y++) {
      for (const r of ruidos) r.fila(y);
      const lat = latOf ? Math.abs(latOf[y]) : -1;
      const sub = lat >= 0 ? dryBand(lat) : 0;
      const cold = lat >= 0 ? coldBand(lat) : 0;
      const fy = rel ? y / rel.step : 0;
      const y0 = rel ? Math.min(rel.h - 2, fy | 0) : 0;
      const ty = fy - y0;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const t = terrain[i];
        if (t === WATER) continue;
        let e;
        let span = 0; // desnivel entre las muestras de alrededor: lo abrupto del terreno
        if (rel) {
          const fx = x / rel.step;
          const x0 = Math.min(rel.w - 2, fx | 0);
          const tx = fx - x0;
          const k = y0 * rel.w + x0;
          const d = rel.data;
          const a = d[k];
          const b = d[k + 1];
          const c = d[k + rel.w];
          const dd = d[k + rel.w + 1];
          e = a + (b - a) * tx + (c - a) * ty + (a - b - c + dd) * tx * ty;
          span = Math.max(a, b, c, dd) - Math.min(a, b, c, dd);
        } else e = FALLBACK_M[t];
        // Crestas: en las tierras altas y, sobre todo, donde el terreno es abrupto
        const rough = Math.max(smooth(500, 2800, e) * 0.6, smooth(80, 650, span));
        let ridge = 0;
        if (rough > 0) {
          const r1 = 1 - Math.abs(cresta1.en(x) * 2 - 1);
          const r2 = 1 - Math.abs(cresta2.en(x) * 2 - 1);
          ridge = (r1 * 0.65 + r2 * 0.35) * rough;
        }
        // Aridez: en la franja de desiertos (o según la humedad en los mapas
        // aleatorios) las tierras bajas tiran a arena. La humedad varía a lo
        // grande y a lo mediano: el borde del desierto no es una mancha lisa
        const moist = humedad1.en(x) * 0.72 + humedad2.en(x) * 0.28;
        const dry = lat >= 0 ? clamp(sub * (1.3 - moist * 0.8), 0, 1) : smooth(0.34, 0.16, moist);
        const speck = hash2(x, y, seed + 17);
        const patch = manchas.en(x);
        // (el frío solo «sube» lo que ya tiene altura: la tundra llana sigue
        // siendo hierba, pero las montañas y los hielos del norte son roca y nieve)
        const chill = chillAt(cold, e);
        const v = e + ridge * 300 + dry * DRY_M + chill * COLD_M + (patch - 0.5) * 110 + (speck - 0.5) * 70;
        // Arenales: en lo más bajo de los desiertos (las cuencas), no en manchas al azar
        const sandy = dry > 0.4 && e + (cuencas.en(x) - 0.5) * 260 + (speck - 0.5) * 90 < 330;
        const c = soilClass(v, sandy);
        cls[i] = c;
        if (sink) sink(i, c, e, v, dry, cold, chill, speck);
      }
    }
  };
}

/** Clase de suelo de cada casilla (se calcula una vez por mapa). */
export function soilOf(map) {
  if (!map.soil) {
    const cls = new Uint8Array(map.size);
    soilScanner(map)(cls, 0, map.height);
    map.soil = cls;
  }
  return map.soil;
}

/** Tipo de suelo de la simulación de cada casilla: 0 agua, 1 hierba, 2 tierra, 3 roca, 4 nieve. */
export function soilKinds(map) {
  if (!map.soilKind) {
    const cls = soilOf(map);
    const k = new Uint8Array(cls.length);
    for (let i = 0; i < cls.length; i++) k[i] = KIND_OF[cls[i]];
    map.soilKind = k;
  }
  return map.soilKind;
}
