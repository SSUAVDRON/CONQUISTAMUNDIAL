// Suelo de cada casilla de tierra, tal como se ve en el mapa: hierba (verde y
// llanura seca), tierra (desierto y arena), roca (montaña) o nieve (cumbres).
// Lo usan el pintado del terreno (su color) y la simulación (doc-2.5: lo que
// cuesta conquistar cada casilla), así que lo que ves es lo que pagas.
//
// Puro y determinista: solo aritmética sobre los datos del mapa (altura,
// latitud y ruido con semilla). Las latitudes, que salen de funciones
// trigonométricas, se redondean para que den lo mismo en cualquier navegador.
import { RES, TERRAIN } from './config.js';
import { hash2, valueNoise } from './noise.js';

const { WATER } = TERRAIN;

/** Clases de suelo (0 = agua). */
export const SOIL = { WATER: 0, GRASS: 1, DRY: 2, DESERT: 3, SAND: 4, ROCK: 5, SNOW: 6 };
/** Tipo de suelo de la simulación por clase: 1 hierba, 2 tierra, 3 roca, 4 nieve. */
const KIND_OF = [0, 1, 1, 2, 2, 3, 4];
export const SOIL_NAMES = ['Agua', 'Hierba', 'Tierra', 'Roca', 'Nieve'];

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

/** Clase de suelo según la «altura de color» `v` (m), la aridez y el ruido de los claros de arena. */
export function soilClass(v, dry, sand = 0.5) {
  if (v < 300) return SOIL.GRASS;
  if (v < 430) return SOIL.DRY;
  if (v < 1450) return sand > 0.62 && dry > 0.3 ? SOIL.SAND : SOIL.DESERT;
  if (v < 2700) return SOIL.ROCK;
  return SOIL.SNOW;
}

/**
 * Recorre la tierra del mapa y devuelve la clase de suelo de cada casilla
 * (Uint8Array, ver SOIL). Si se pasa `sink(i, e, ridge, patch, speck)`, lo
 * llama por cada casilla de tierra con su altura (m), sus crestas (0-1) y los
 * dos ruidos del tono, para que el pintado no tenga que recalcularlos.
 */
export function scanSoil(map, sink = null) {
  const { width: W, height: H, size, terrain } = map;
  const seed = terrainSeed(map);
  const latOf = latitudes(map);
  const rel = map.relief;
  const cls = new Uint8Array(size);
  for (let y = 0; y < H; y++) {
    const lat = latOf ? Math.abs(latOf[y]) : -1;
    const sub = lat >= 0 ? smooth(10, 17, lat) * (1 - smooth(31, 38, lat)) : 0; // franja de desiertos
    const fy = rel ? y / rel.step : 0;
    const y0 = rel ? Math.min(rel.h - 2, fy | 0) : 0;
    const ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const t = terrain[i];
      if (t === WATER) continue;
      let e;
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
      } else e = FALLBACK_M[t];
      // Crestas: solo en las tierras altas, más marcadas cuanto más alto
      const rough = smooth(500, 2800, e);
      let ridge = 0;
      if (rough > 0) {
        const r1 = 1 - Math.abs(valueNoise(x, y, 2.4 * RES, seed + 21) * 2 - 1);
        const r2 = 1 - Math.abs(valueNoise(x, y, 1 * RES, seed + 22) * 2 - 1);
        ridge = (r1 * 0.65 + r2 * 0.35) * rough;
      }
      // Aridez: en la franja de desiertos (o según la humedad en los mapas
      // aleatorios) las tierras bajas tiran a arena
      const moist = valueNoise(x, y, 30 * RES, seed);
      const dry = lat >= 0 ? clamp(sub * (1.3 - moist * 0.8), 0, 1) : smooth(0.34, 0.16, moist);
      const speck = hash2(x, y, seed + 17);
      const patch = valueNoise(x, y, 3 * RES, seed + 5);
      const v = e + ridge * 300 + dry * 650 + (patch - 0.5) * 260 + (speck - 0.5) * 40;
      const c = soilClass(v, dry, v >= 430 && v < 1450 ? valueNoise(x, y, 9 * RES, seed + 7) : 0.5);
      cls[i] = c;
      if (sink) sink(i, e, ridge, patch, speck);
    }
  }
  return cls;
}

/** Clase de suelo de cada casilla (se calcula una vez por mapa). */
export function soilOf(map) {
  if (!map.soil) map.soil = scanSoil(map);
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
