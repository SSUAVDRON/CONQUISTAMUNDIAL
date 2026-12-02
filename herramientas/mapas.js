// Genera src/mapas-reales.js a partir de datos de Natural Earth (dominio público,
// https://www.naturalearthdata.com) y del relieve de NOAA. Sin dependencias.
//
//   node herramientas/mapas.js <carpeta NE 1:50 M> <relieve> [carpeta NE 1:10 M]
//
// Necesita (descargables de github.com/nvkelso/natural-earth-vector, en geojson/):
//   ne_50m_admin_0_countries.geojson   países (nombre en español: NAME_ES)
//   ne_50m_lakes.geojson               lagos
// y, si se da la tercera carpeta, las mismas capas a 1:10 M (ne_10m_…) para
// los mapas regionales: costas e islas con más detalle (el mundo se queda con
// las de 1:50 M, que es lo que da su tamaño de casilla).
// El relieve mundial, de NOAA (dominio público), uno de estos dos:
//   ETOPO1 (rejilla de 1 minuto de arco, hielo en superficie, registrada en
//   nodos, enteros de 16 bits little-endian, 21601 × 10801 desde 90° N y 180° O):
//   https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO1/data/ice_surface/grid_registered/binary/etopo1_ice_g_i2.zip
//   ETOPO5 (5 minutos, 4320 × 2160 desde 90° N y 0° E):
//   https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO5/TOPO/ETOPO5/ETOPO5.DOS
//
// Para cada mapa se rasteriza en proyección de Miller: agua, llanura, meseta y
// montaña según la altura real (codificado por tramos y en base64), la altura
// en una rejilla algo más gruesa que las casillas para pintar el relieve y
// decidir el suelo, la profundidad del mar en otra más gruesa, y la lista de
// países con la casilla más interior de cada uno (donde aparece su bot).
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AREA, RES } from '../src/config.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WATER = 0;
const PLAINS = 1;
const HIGHLAND = 2;
const MOUNTAIN = 3;
// Medidas pensadas para la rejilla original: RES las adapta a la resolución actual
const MIN_COUNTRY_TILES = 10 * AREA;
// Jugabilidad: nada de islas ni lagos de unas pocas casillas
const MIN_ISLAND_TILES = 40 * AREA;
const MAX_LAKE_TILES = 12 * AREA;
const MAX_COUNTRIES = 200;

// Alturas (m) que separan llanura, meseta y montaña
const HIGHLAND_M = 700;
const MOUNTAIN_M = 1800;
// Rejilla del relieve: una muestra cada `step` casillas. En el mundo, cada 2
// (unos 20 km: se distinguen las cordilleras); en los regionales, cada 3
const RELIEF_STEP = { mundo: 2 };
const RELIEF_STEP_DEFAULT = 3;
const RELIEF_MAX_M = 6500;
// Profundidad del mar: mucho más suave, una muestra cada 12 casillas
const DEPTH_STEP = 12;
const DEPTH_MAX_M = 8000;
const LAKE_DEPTH_M = 40; // los lagos no traen fondo: someros

export const DEFS = [
  // El mundo, de 1000·RES × 500·RES casillas (con RES 3, 3000 × 1500: 2,25 veces
  // las casillas del mapa de referencia del documento de mecánicas, 2000 × 1000)
  { id: 'mundo', name: 'Mundo', lon: [-180, 180], lat: [-60, 82.72], w: 1000 * RES },
  { id: 'europa', name: 'Europa', lon: [-25, 45], lat: [34, 71], w: 640 * RES },
  { id: 'norteamerica', name: 'Norteamérica', lon: [-170, -50], lat: [7, 72], w: 720 * RES },
  { id: 'sudamerica', name: 'Sudamérica', lon: [-92, -30], lat: [-56, 14], w: 480 * RES },
  { id: 'africa', name: 'África', lon: [-20, 55], lat: [-36, 38], w: 560 * RES },
  { id: 'asia', name: 'Asia', lon: [25, 150], lat: [-11, 62], w: 760 * RES },
  // Regiones de cerca: menos casillas que un continente y más detalle por país
  { id: 'mediterraneo', name: 'Mediterráneo', lon: [-10, 37], lat: [29, 47], w: 600 * RES },
  { id: 'orientemedio', name: 'Oriente Medio', lon: [24, 64], lat: [11, 43], w: 560 * RES },
  { id: 'caribe', name: 'Centroamérica', lon: [-118, -58], lat: [5, 33], w: 640 * RES },
  { id: 'sudesteasiatico', name: 'Sudeste Asiático', lon: [90, 142], lat: [-11, 28], w: 600 * RES },
  { id: 'extremooriente', name: 'Extremo Oriente', lon: [100, 150], lat: [18, 54], w: 560 * RES },
  { id: 'asiasur', name: 'Asia del Sur', lon: [58, 100], lat: [5, 40], w: 560 * RES },
];

// Nombres demasiado largos para la etiqueta de una nación
const SHORT_NAMES = {
  'República Democrática del Congo': 'R. D. del Congo',
  'República del Congo': 'Congo',
  'República Centroafricana': 'Centroáfrica',
  'Bosnia y Herzegovina': 'Bosnia',
  'República Dominicana': 'R. Dominicana',
  'Emiratos Árabes Unidos': 'Emiratos Árabes',
  'Estados Federados de Micronesia': 'Micronesia',
  'Islas Malvinas': 'Malvinas',
  'Tierras Australes y Antárticas Francesas': 'Tierras Australes',
  'Islas Georgias del Sur y Sandwich del Sur': 'Georgias del Sur',
  'República Turca del Norte de Chipre': 'Chipre del Norte',
};

// Unidades de Natural Earth que no son un país para una nación del juego
const NOT_COUNTRIES = new Set(['Siachen Glacier']);

/** Nombre corto para la etiqueta: tabla propia o recorte por palabras. */
function shortName(name) {
  if (SHORT_NAMES[name]) return SHORT_NAMES[name];
  if (name.length <= 22) return name;
  let out = '';
  for (const word of name.split(' ')) {
    if ((out + ' ' + word).trim().length > 22) break;
    out = (out + ' ' + word).trim();
  }
  return out || name.slice(0, 22);
}

const miller = (latDeg) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((latDeg * Math.PI) / 180)));
const invMiller = (y) => ((2.5 * Math.atan(Math.exp(0.8 * y)) - (5 * Math.PI) / 8) * 180) / Math.PI;

/**
 * Relieve mundial (ETOPO1 o ETOPO5, según el tamaño del archivo): altura en
 * metros (negativa bajo el mar). `point` interpola entre las cuatro muestras
 * vecinas; `mean` promedia una ventana de dLon × dLat grados (una casilla que
 * abarca varias muestras no se queda con una sola al azar).
 */
function makeDem(buf) {
  const fine = buf.length === 21601 * 10801 * 2;
  const W = fine ? 21601 : 4320;
  const H = fine ? 10801 : 2160;
  const per = fine ? 60 : 12; // muestras por grado
  const cols = fine ? 21600 : 4320; // la columna 21600 de ETOPO1 repite la 0
  if (buf.length !== W * H * 2) throw new Error(`relieve: tamaño inesperado (${buf.length} bytes)`);
  const z = new Int16Array(buf.buffer, buf.byteOffset, W * H);
  const at = (c, r) => z[Math.max(0, Math.min(H - 1, r)) * W + (((c % cols) + cols) % cols)];
  const point = (lon, lat) => {
    const fc = (fine ? lon + 180 : ((lon % 360) + 360) % 360) * per;
    const fr = (90 - lat) * per;
    const c0 = Math.floor(fc);
    const r0 = Math.floor(fr);
    const tx = fc - c0;
    const ty = fr - r0;
    const a = at(c0, r0);
    const b = at(c0 + 1, r0);
    const c = at(c0, r0 + 1);
    const d = at(c0 + 1, r0 + 1);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  const mean = (lon, lat, dLon, dLat) => {
    const nx = Math.max(1, Math.ceil(dLon * per));
    const ny = Math.max(1, Math.ceil(dLat * per));
    if (nx === 1 && ny === 1) return point(lon, lat);
    let sum = 0;
    for (let j = 0; j < ny; j++) {
      const la = lat + ((j + 0.5) / ny - 0.5) * dLat;
      for (let i = 0; i < nx; i++) sum += point(lon + ((i + 0.5) / nx - 0.5) * dLon, la);
    }
    return sum / (nx * ny);
  };
  return { point, mean, name: fine ? 'ETOPO1' : 'ETOPO5' };
}

/**
 * Una rejilla de alturas (o profundidades) para pintar: una muestra cada
 * `step` casillas, en 1 byte (raíz del valor: más detalle en lo bajo). El 0
 * (nada que pintar ahí) va seguido de cuántos ceros repite. Los demás bytes
 * guardan la diferencia con la muestra anterior (el terreno cambia poco de
 * una a otra: al comprimirse en el envío ocupa mucho menos).
 */
function encodeGrid(values, maxM) {
  const bytes = [];
  let prev = 1;
  let i = 0;
  while (i < values.length) {
    const e = values[i];
    if (e > 0) {
      const q = 1 + Math.round(Math.sqrt(Math.min(e, maxM) / maxM) * 254);
      bytes.push(((q - prev + 255) % 255) + 1);
      prev = q;
      i++;
      continue;
    }
    let n = 1;
    while (i + n < values.length && values[i + n] <= 0 && n < 255) n++;
    bytes.push(0, n);
    i += n;
  }
  return Buffer.from(bytes).toString('base64');
}

function makeProjection(def) {
  const [lon0, lon1] = def.lon;
  const yTop = miller(def.lat[1]);
  const yBottom = miller(def.lat[0]);
  const spanX = ((lon1 - lon0) * Math.PI) / 180;
  const w = def.w;
  const h = Math.round((w * (yTop - yBottom)) / spanX);
  return {
    w,
    h,
    project: ([lon, lat]) => [((lon - lon0) / (lon1 - lon0)) * w, ((yTop - miller(Math.max(-85, Math.min(85, lat)))) / (yTop - yBottom)) * h],
  };
}

function polygonsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

/** Rellena un polígono (con agujeros, regla par-impar) llamando a paint(i). */
function fillPolygon(rings, proj, paint) {
  const projected = rings.map((ring) => ring.map(proj.project));
  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const ring of projected) {
    for (const [x, y] of ring) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
  }
  if (maxX < 0 || minX > proj.w || maxY < 0 || minY > proj.h) return;
  const r0 = Math.max(0, Math.ceil(minY - 0.5));
  const r1 = Math.min(proj.h - 1, Math.floor(maxY - 0.5));
  const xs = [];
  for (let r = r0; r <= r1; r++) {
    const yc = r + 0.5;
    xs.length = 0;
    for (const ring of projected) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if ((yi > yc) !== (yj > yc)) xs.push(xi + ((yc - yi) / (yj - yi)) * (xj - xi));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil(xs[k] - 0.5));
      const c1 = Math.min(proj.w - 1, Math.floor(xs[k + 1] - 0.5));
      for (let c = c0; c <= c1; c++) paint(r * proj.w + c);
    }
  }
}

/** Codifica por tramos: cada byte = valor (2 bits) + longitud-1 (6 bits). */
function encodeRle(grid) {
  const bytes = [];
  let i = 0;
  while (i < grid.length) {
    const v = grid[i];
    let n = 1;
    while (i + n < grid.length && grid[i + n] === v) n++;
    i += n;
    while (n > 0) {
      const chunk = Math.min(64, n);
      bytes.push((v << 6) | (chunk - 1));
      n -= chunk;
    }
  }
  return Buffer.from(bytes).toString('base64');
}

/**
 * Componentes conexas (4-vecindad) de tierra o agua: devuelve, por casilla, el
 * tamaño de su componente y si toca el borde del mapa.
 */
function componentSizes(terrain, w, h, wantLand) {
  const size = w * h;
  const comp = new Int32Array(size).fill(-1);
  const sizes = [];
  const edge = [];
  const queue = new Int32Array(size);
  for (let s = 0; s < size; s++) {
    if (comp[s] !== -1 || (terrain[s] !== WATER) !== wantLand) continue;
    const id = sizes.length;
    let head = 0;
    let tail = 0;
    let touches = false;
    queue[tail++] = s;
    comp[s] = id;
    while (head < tail) {
      const t = queue[head++];
      const x = t % w;
      if (x === 0 || x === w - 1 || t < w || t >= size - w) touches = true;
      for (const n of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w]) {
        if (n < 0 || n >= size || comp[n] !== -1 || (terrain[n] !== WATER) !== wantLand) continue;
        comp[n] = id;
        queue[tail++] = n;
      }
    }
    sizes.push(tail);
    edge.push(touches);
  }
  return { comp, sizes, edge };
}

/** Hunde islas pequeñas y rellena lagos pequeños (in situ). */
function removeSpecks(terrain, owner, w, h) {
  let sunk = 0;
  let filled = 0;
  const land = componentSizes(terrain, w, h, true);
  for (let i = 0; i < terrain.length; i++) {
    const c = land.comp[i];
    if (c >= 0 && land.sizes[c] < MIN_ISLAND_TILES) {
      terrain[i] = WATER;
      owner[i] = 0;
      sunk++;
    }
  }
  const water = componentSizes(terrain, w, h, false);
  for (let i = 0; i < terrain.length; i++) {
    const c = water.comp[i];
    if (c >= 0 && !water.edge[c] && water.sizes[c] < MAX_LAKE_TILES) {
      terrain[i] = PLAINS;
      // El hueco pasa al país de alguna casilla vecina
      const x = i % w;
      owner[i] = (x > 0 && owner[i - 1]) || (x < w - 1 && owner[i + 1]) || (i >= w && owner[i - w]) || owner[i + w] || 0;
      filled++;
    }
  }
  return { sunk, filled };
}

/** Distancia (4-vecindad) al borde de la región de cada casilla. */
function interiorDistance(labels, w, h) {
  const size = w * h;
  const d = new Uint16Array(size);
  for (let i = 0; i < size; i++) {
    const o = labels[i];
    if (!o) continue;
    const x = i % w;
    const edge = x === 0 || x === w - 1 || i < w || i >= size - w ||
      labels[i - 1] !== o || labels[i + 1] !== o || labels[i - w] !== o || labels[i + w] !== o;
    d[i] = edge ? 1 : 65535;
  }
  for (let i = 0; i < size; i++) {
    if (d[i] <= 1) continue;
    d[i] = Math.min(d[i], d[i - 1] + 1, d[i - w] + 1);
  }
  for (let i = size - 1; i >= 0; i--) {
    if (d[i] <= 1) continue;
    d[i] = Math.min(d[i], d[i + 1] + 1, d[i + w] + 1);
  }
  return d;
}

function buildMap(def, countries, lakes, dem) {
  const proj = makeProjection(def);
  const yTop = miller(def.lat[1]);
  const yBottom = miller(def.lat[0]);
  const lonOf = (x) => def.lon[0] + (x / proj.w) * (def.lon[1] - def.lon[0]);
  const latOf = (y) => invMiller(yTop - (y / proj.h) * (yTop - yBottom));
  const latRow = Float64Array.from({ length: proj.h }, (_, y) => latOf(y + 0.5));
  const size = proj.w * proj.h;
  const terrain = new Uint8Array(size);
  const owner = new Int16Array(size); // índice de país + 1
  const lake = new Uint8Array(size);

  countries.forEach((f, idx) => {
    for (const poly of polygonsOf(f.geometry)) {
      fillPolygon(poly, proj, (i) => {
        terrain[i] = PLAINS;
        owner[i] = idx + 1;
      });
    }
  });
  for (const f of lakes) {
    for (const poly of polygonsOf(f.geometry)) {
      fillPolygon(poly, proj, (i) => {
        terrain[i] = WATER;
        owner[i] = 0;
        lake[i] = 1; // su fondo no viene en el relieve
      });
    }
  }
  // Altura real de cada casilla (la media de lo que abarca) y tipo de terreno
  const dLon = (def.lon[1] - def.lon[0]) / proj.w;
  const height = new Float32Array(size);
  for (let y = 0; y < proj.h; y++) {
    const lat = latRow[y];
    const dLat = Math.abs(latOf(y) - latOf(y + 1));
    for (let x = 0; x < proj.w; x++) {
      const i = y * proj.w + x;
      const e = dem.mean(lonOf(x + 0.5), lat, dLon, dLat);
      height[i] = e;
      if (terrain[i] === WATER) continue;
      terrain[i] = e >= MOUNTAIN_M ? MOUNTAIN : e >= HIGHLAND_M ? HIGHLAND : PLAINS;
    }
  }
  const cleaned = removeSpecks(terrain, owner, proj.w, proj.h);

  /**
   * Rejilla de una muestra cada `step` casillas: en cada nodo, la media de
   * `value(i)` en las casillas de alrededor que cuentan (las demás, -1); 0 si
   * no hay ninguna.
   */
  const grid = (step, reach, value) => {
    const gw = Math.ceil(proj.w / step) + 1;
    const gh = Math.ceil(proj.h / step) + 1;
    const out = new Float32Array(gw * gh);
    const hop = Math.max(1, Math.floor(reach / 3));
    for (let gy = 0; gy < gh; gy++) {
      const cy = Math.min(proj.h - 1, gy * step);
      for (let gx = 0; gx < gw; gx++) {
        const cx = Math.min(proj.w - 1, gx * step);
        let sum = 0;
        let n = 0;
        for (let y = Math.max(0, cy - reach); y <= Math.min(proj.h - 1, cy + reach); y += hop) {
          for (let x = Math.max(0, cx - reach); x <= Math.min(proj.w - 1, cx + reach); x += hop) {
            const v = value(y * proj.w + x);
            if (v < 0) continue;
            sum += v;
            n++;
          }
        }
        out[gy * gw + gx] = n ? Math.max(1, sum / n) : 0;
      }
    }
    return { w: gw, h: gh, step, data: out };
  };
  // Relieve para el dibujo y el suelo: solo cuenta la tierra (un nodo en el
  // mar junto a la costa guarda la altura de la tierra que tiene al lado, así
  // la costa no se «hunde» al interpolar)
  const step = RELIEF_STEP[def.id] || RELIEF_STEP_DEFAULT;
  // (alcance step - 1: todos los nodos de una celda con tierra la ven)
  const rel = grid(step, step - 1, (i) => (terrain[i] === WATER ? -1 : Math.max(1, height[i])));
  // Fondo del mar: solo cuenta el agua (los lagos, someros)
  const sea = grid(DEPTH_STEP, DEPTH_STEP / 2, (i) => (terrain[i] !== WATER ? -1 : height[i] < 0 && !lake[i] ? -height[i] : LAKE_DEPTH_M));

  // Países: tamaño y casilla más interior (donde aparecerá su bot)
  const dist = interiorDistance(owner, proj.w, proj.h);
  const stats = new Map();
  for (let i = 0; i < size; i++) {
    const o = owner[i];
    if (!o) continue;
    let s = stats.get(o);
    if (!s) stats.set(o, (s = { area: 0, best: -1, bestD: 0 }));
    s.area++;
    if (dist[i] > s.bestD) {
      s.bestD = dist[i];
      s.best = i;
    }
  }
  const list = [...stats.entries()]
    .filter(([o, s]) => s.area >= MIN_COUNTRY_TILES && !NOT_COUNTRIES.has(countries[o - 1].properties.NAME))
    .sort((a, b) => b[1].area - a[1].area)
    .slice(0, MAX_COUNTRIES)
    .map(([o, s]) => {
      const p = countries[o - 1].properties;
      const name = p.NAME_ES || p.NAME;
      const iso = /^[A-Z]{2}$/.test(p.ISO_A2_EH || '') ? p.ISO_A2_EH.toLowerCase() : '';
      return [shortName(name), s.best, s.area, iso];
    });

  let land = 0;
  for (let i = 0; i < size; i++) if (terrain[i] !== WATER) land++;
  console.log(`${def.id}: ${proj.w}×${proj.h}, tierra ${((100 * land) / size).toFixed(0)} %, ${list.length} países, ${cleaned.sunk} casillas de islotes hundidas, ${cleaned.filled} de charcas rellenas`);
  const kinds = [0, 0, 0, 0];
  for (let i = 0; i < size; i++) kinds[terrain[i]]++;
  console.log(`  llanura ${((100 * kinds[1]) / land).toFixed(0)} %, meseta ${((100 * kinds[2]) / land).toFixed(0)} %, montaña ${((100 * kinds[3]) / land).toFixed(0)} %`);
  // d: 1 = bytes en diferencias (ver encodeGrid)
  const relief = { w: rel.w, h: rel.h, step, d: 1, data: encodeGrid(rel.data, RELIEF_MAX_M) };
  const depth = { w: sea.w, h: sea.h, step: DEPTH_STEP, d: 1, data: encodeGrid(sea.data, DEPTH_MAX_M) };
  console.log(`  relieve ${rel.w}×${rel.h} (cada ${step}): ${Math.round(relief.data.length / 1024)} KB · fondo ${sea.w}×${sea.h}: ${Math.round(depth.data.length / 1024)} KB · terreno ${Math.round(encodeRle(terrain).length / 1024)} KB`);
  return { name: def.name, w: proj.w, h: proj.h, lon: def.lon, lat: def.lat, rle: encodeRle(terrain), relief, depth, countries: list };
}

async function main() {
  const dir = process.argv[2];
  const demPath = process.argv[3];
  const dir10 = process.argv[4];
  if (!dir || !demPath) {
    console.error('Uso: node herramientas/mapas.js <carpeta NE 1:50 M> <etopo1_ice_g_i2.bin | ETOPO5.DOS> [carpeta NE 1:10 M]');
    process.exit(1);
  }
  const dem = makeDem(await readFile(demPath));
  const load = async (folder, name) => JSON.parse(await readFile(join(folder, name), 'utf8')).features;
  const real = (fs) => fs.filter((f) => f.properties.CONTINENT !== 'Antarctica');
  const countries = real(await load(dir, 'ne_50m_admin_0_countries.geojson'));
  const lakes = await load(dir, 'ne_50m_lakes.geojson');
  const countries10 = dir10 ? real(await load(dir10, 'ne_10m_admin_0_countries.geojson')) : countries;
  const lakes10 = dir10 ? await load(dir10, 'ne_10m_lakes.geojson') : lakes;
  console.log(`relieve ${dem.name}; costas 1:50 M${dir10 ? ' (mundo) y 1:10 M (regionales)' : ''}`);

  const only = process.env.SOLO ? process.env.SOLO.split(',') : null;
  const maps = {};
  for (const def of DEFS) {
    if (only && !only.includes(def.id)) continue;
    maps[def.id] = def.id === 'mundo' ? buildMap(def, countries, lakes, dem) : buildMap(def, countries10, lakes10, dem);
  }

  const out = `// GENERADO por herramientas/mapas.js — no editar a mano.
// Datos: Natural Earth (dominio público), https://www.naturalearthdata.com, y
// relieve ${dem.name} de NOAA (dominio público), https://www.ngdc.noaa.gov
// Por mapa: ancho, alto, terreno codificado por tramos (base64), relieve
// (una altura cada \`step\` casillas), fondo del mar (otra rejilla, más gruesa)
// y países [nombre, casilla más interior, casillas, código ISO] de mayor a menor.
export const REAL_MAP_DATA = ${JSON.stringify(maps)};
`;
  await writeFile(process.env.SALIDA || join(ROOT, 'src', 'mapas-reales.js'), out);
  console.log(`src/mapas-reales.js: ${Math.round(Buffer.byteLength(out) / 1024)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
