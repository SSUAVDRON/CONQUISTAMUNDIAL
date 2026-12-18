// Terreno del mapa, pintado una sola vez al empezar la partida, casilla a
// casilla (cada una es un píxel con su color):
// - la tierra, según su altura real y su clima: verdes en las tierras bajas,
//   ocres en mesetas y desiertos (con arenales en las cuencas), roca parda en
//   las montañas y nieve en las cumbres y hacia los polos. Dentro de cada
//   suelo el tono cambia con la altura, y el relieve se sombrea con luz del
//   noroeste: las cordilleras se ven donde están;
// - el mar, azul marino según su fondo real (plataformas claras, fosas
//   oscuras) con una franja más clara junto a la costa;
// - la costa, con la orilla algo más oscura; los ríos, en azul.
// Mar y tierra se juntan en una sola imagen opaca (barata de dibujar).
// Todo esto es solo visual: el suelo de cada casilla (lo que cuesta
// conquistarla) lo decide src/suelo.js, y aquí se pinta ese mismo suelo.
import { RES, TERRAIN } from './config.js';
import { hash2 } from './noise.js';
import { landscape } from './paisaje.js';
import { COLD_M, DRY_M, SOIL, SOIL_FROM, chillAt, coldBand, dryBand, scanSoilRows, soilClass, terrainSeed } from './suelo.js';

const { WATER } = TERRAIN;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Desenfoque de caja (radio r) en el sitio, por filas y luego por columnas,
 * en pasos (cada `yield`, un punto donde soltar el hilo). La pasada vertical
 * también recorre la matriz fila a fila (las sumas de todas las columnas a la
 * vez), que es como está en memoria: da exactamente los mismos números que
 * hacerlo columna a columna y tarda bastante menos.
 */
export function* boxBlurSteps(a, W, H, r, cada = 24) {
  const line = new Float32Array(W);
  const n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    if (y % cada === cada - 1) yield;
    const o = y * W;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += a[o + clamp(x, 0, W - 1)];
    for (let x = 0; x < W; x++) {
      line[x] = sum / n;
      sum += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
    }
    a.set(line, o);
  }
  yield;
  // Vertical: `sum[x]` es la suma de la ventana de la columna x. Las filas ya
  // escritas hacen falta sin desenfocar para restarlas: se guardan las r + 1 últimas
  const sum = new Float64Array(W);
  for (let y = -r; y <= r; y++) {
    const o = clamp(y, 0, H - 1) * W;
    for (let x = 0; x < W; x++) sum[x] += a[o + x];
  }
  const keep = r + 1;
  const old = new Float32Array(keep * W);
  for (let y = 0; y < H; y++) {
    if (y % cada === cada - 1) yield;
    const o = y * W;
    const mine = (y % keep) * W; // la fila y, tal como estaba
    old.set(a.subarray(o, o + W), mine);
    const add = Math.min(H - 1, y + r + 1);
    const addO = add === y ? -1 : add * W; // (la última fila se lee de la copia)
    const sub = (Math.max(0, y - r) % keep) * W;
    for (let x = 0; x < W; x++) {
      a[o + x] = sum[x] / n;
      sum[x] += (addO < 0 ? old[mine + x] : a[addO + x]) - old[sub + x];
    }
  }
}

/** Lo mismo, de una vez. */
export function boxBlur(a, W, H, r) {
  const pasos = boxBlurSteps(a, W, H, r);
  while (!pasos.next().done);
}

// Paleta: cada suelo va de un tono (al empezar su franja de altura) a otro
// (al acabarla). [desde, hasta, metros que abarca la franja]
const RAMPS = [
  null,
  [[77, 139, 90], [137, 171, 96], 300], // hierba: de la vega al pie de monte
  [[158, 174, 100], [178, 174, 108], 130], // llanura seca
  [[198, 169, 114], [160, 136, 99], 1020], // tierra: mesetas y desiertos
  [[222, 194, 139], [204, 174, 116], 1020], // arenales
  [[152, 138, 118], [140, 136, 132], 1250], // roca
  [[224, 226, 228], [248, 249, 252], 1800], // nieve
];
// Con frío (hacia los polos), la hierba tira a bosque boreal y la tierra, a tundra
const BOREAL = [96, 132, 86];
const TUNDRA = [150, 152, 128];
const SEA_SHELF = [28, 91, 135]; // plataforma y orillas
const SEA_MID = [17, 54, 98];
const SEA_DEEP = [8, 28, 60]; // fosas
export const SEA = SEA_MID; // mar de las vistas previas
// Ríos: azul de agua dulce (algo más claro que el mar) y el de los grandes, más hondo
const RIVER = [52, 92, 146];
const RIVER_BIG = [40, 74, 126];

/**
 * Color [r, g, b] de una casilla de suelo `cls` con «altura de color» `v` y
 * frío `cold` (0-1). Lo usan el mapa de la partida y las vistas previas.
 */
function soilColor(cls, v, cold, out) {
  const ramp = RAMPS[cls];
  const t = clamp((v - SOIL_FROM[cls]) / ramp[2], 0, 1);
  let r = lerp(ramp[0][0], ramp[1][0], t);
  let g = lerp(ramp[0][1], ramp[1][1], t);
  let b = lerp(ramp[0][2], ramp[1][2], t);
  if (cold > 0 && cls <= SOIL.SAND) {
    const to = cls <= SOIL.DRY ? BOREAL : TUNDRA;
    const k = cold * 0.85;
    r = lerp(r, to[0], k);
    g = lerp(g, to[1], k);
    b = lerp(b, to[2], k);
  }
  out[0] = r;
  out[1] = g;
  out[2] = b;
  return out;
}

/** ¿Toca la casilla de río `i` tierra sin río? (orilla, algo más oscura) */
function riverEdge(i, W, H, river) {
  const x = i % W;
  return (x > 0 && !river[i - 1]) || (x < W - 1 && !river[i + 1]) || (i >= W && !river[i - W]) || (i < W * (H - 1) && !river[i + W]);
}

/** Píxeles de terreno por casilla: más en mapas pequeños, sin pasarse de memoria. */
export function terrainScale(map) {
  return clamp(Math.floor(Math.sqrt(3.2e6 / map.size)), 1, 4);
}

/**
 * Devuelve { base, scale }: `base` es la imagen del terreno (mar y tierra),
 * `scale` veces mayor que el mapa.
 */
let lastPaint = null; // el terreno pintado del último mapa (mismo mapa = mismo dibujo)
let enCurso = null; // el pintado a medias del menú: { map, pasos }

export function paintTerrain(map) {
  if (lastPaint && lastPaint.map === map) return lastPaint.result;
  // Si el menú lo estaba pintando a ratos, se remata aquí (no se empieza de cero)
  const pasos = enCurso && enCurso.map === map ? enCurso.pasos : paintTerrainSteps(map);
  enCurso = null;
  let paso = pasos.next();
  while (!paso.done) paso = pasos.next();
  const result = paso.value;
  lastPaint = { map, result };
  return result;
}

/**
 * Lo mismo que paintTerrain, pero soltando el hilo cada pocos milisegundos
 * (`pausa()` devuelve una promesa que se cumple en el siguiente rato libre,
 * si quiere con los milisegundos que se pueden gastar en él): el menú deja
 * así pintado el mundo sin tirones. Cada rato trabaja como mucho ese tiempo
 * (o `ms`); los pasos del pintado son de unas pocas filas, así que en un
 * equipo lento simplemente hay más ratos. Si entre medias empieza una
 * partida, paintTerrain remata lo que falte.
 */
export async function prepareTerrain(map, pausa, ms = 6) {
  if (lastPaint && lastPaint.map === map) return;
  const mio = { map, pasos: paintTerrainSteps(map) };
  enCurso = mio;
  for (;;) {
    const libre = await pausa();
    if (lastPaint && lastPaint.map === map) return;
    if (enCurso !== mio) return; // otro mapa, o lo remató una partida
    const tope = Number.isFinite(libre) ? libre : ms;
    const t0 = performance.now();
    do {
      const paso = mio.pasos.next();
      if (paso.done) {
        lastPaint = { map, result: paso.value };
        enCurso = null;
        return;
      }
    } while (performance.now() - t0 < tope);
  }
}

/**
 * Olvida el terreno guardado (el del último mapa). Si el navegador descarta el
 * contenido de los lienzos (Chrome en Android, con poca memoria o al volver de
 * otra app), la imagen guardada queda en blanco y hay que volver a pintarla.
 */
export function forgetTerrain() {
  lastPaint = null;
  enCurso = null;
}

/**
 * El pintado, en pasos muy cortos (unas pocas filas cada uno): cada `yield` es
 * un punto donde se puede soltar el hilo (el dibujo no cambia). Quien lo
 * recorre decide cuántos pasos seguidos da (prepareTerrain: unos milisegundos).
 */
function* paintTerrainSteps(map) {
  const { width: W, height: H, size, terrain } = map;
  const S = terrainScale(map);
  const seed = terrainSeed(map);
  const { land: atlas, sea: waves } = landscape(seed);

  // ---- Tierra: color según el suelo (src/suelo.js, el mismo que usa la
  // simulación para el coste de conquista) y su altura, y sombreado del
  // relieve con luz del noroeste. La altura sale de map.relief (mapas reales:
  // datos de NOAA; aleatorios: el ruido del generador).
  // Relieve visual (sin unidades) para el sombreado: la pendiente real,
  // exagerada según los km por casilla
  const kz = 30 / (Math.max(0.5, map.tileKm || 4) * 1000);
  const relief = new Float32Array(size);
  yield;
  const R = new Uint8ClampedArray(size);
  const G = new Uint8ClampedArray(size);
  const B = new Uint8ClampedArray(size);
  yield;
  const rgb = [0, 0, 0];
  const alPintar = (i, c, e, v, dry, cold, chill, speck) => {
    // Se sombrea la altura real (suave); las crestas y el grano (lo que la
    // «altura de color» añade a la altura, sin el clima) aclaran u oscurecen
    // la casilla: en lo abrupto se ven las cumbres, píxel a píxel
    relief[i] = e * kz;
    const fine = v - dry * DRY_M - chill * COLD_M - e;
    soilColor(c, v, cold, rgb);
    const b = 1 + (speck - 0.5) * 0.05 + clamp(fine / 300, -0.3, 1.1) * 0.09;
    R[i] = rgb[0] * b;
    G[i] = rgb[1] * b;
    B[i] = rgb[2] * b;
  };
  // (por tandas de filas: cada fila es independiente, así que da lo mismo que de una vez)
  const soil = new Uint8Array(size);
  for (let y = 0; y < H; y += 6) {
    scanSoilRows(map, soil, alPintar, y, Math.min(H, y + 6));
    yield;
  }
  if (!map.soil) map.soil = soil;
  // La rejilla del relieve es algo más gruesa que las casillas: un suavizado
  // mínimo quita las facetas sin emborronar las cordilleras
  yield* boxBlurSteps(relief, W, H, 1);
  yield;
  // Sombreado: luz del noroeste; las laderas al sureste, más oscuras
  for (let y = 1; y < H - 1; y++) {
    if ((y & 15) === 0) yield;
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (terrain[i] === WATER) continue;
      const h0 = relief[i];
      const hl = terrain[i - 1] === WATER ? h0 : relief[i - 1];
      const hr = terrain[i + 1] === WATER ? h0 : relief[i + 1];
      const hu = terrain[i - W] === WATER ? h0 : relief[i - W];
      const hd = terrain[i + W] === WATER ? h0 : relief[i + W];
      const dx = (hr - hl) * 0.5;
      const dy = (hd - hu) * 0.5;
      const lit = (dx + dy + 1) / Math.sqrt(1 + dx * dx + dy * dy); // 1 en llano
      // Luz cálida en las cumbres y sombra fría en las laderas. Se hornea
      // en la base una sola vez, sin tocar las clases de suelo de la partida.
      const m = clamp(1 + (lit - 1) * 0.5, 0.66, 1.21);
      const reliefInk = atlas[soil[i]][((y & 255) << 8) | (x & 255)];
      const trees = soil[i] === SOIL.GRASS;
      R[i] = R[i] * m + (m - 1) * 15 + reliefInk * (trees ? 1.24 : 1);
      G[i] = G[i] * m + reliefInk * (trees ? .74 : 1);
      B[i] = B[i] * m - (m - 1) * 26 + reliefInk * (trees ? .36 : .9);
    }
  }

  // ---- Qué vecinos son de otro tipo (agua/tierra), para la orilla
  //  bits: 1 O, 2 E, 4 N, 8 S, 16 NO, 32 NE, 64 SO, 128 SE
  // Los ríos son agua en la partida, pero se dibujan sobre la tierra: no
  // cuentan como mar para la costa ni para el color del mar
  const river = map.river && map.river.some((v) => v) ? map.river : null;
  const edge = new Uint8Array(size);
  const isW = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    if ((i & 0x3ffff) === 0x3ffff) yield;
    isW[i] = terrain[i] === WATER && !(river && river[i]) ? 1 : 0;
  }
  yield;
  for (let y = 0; y < H; y++) {
    if ((y & 31) === 31) yield;
    const up = y > 0;
    const down = y < H - 1;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const w = isW[i];
      const left = x > 0;
      const right = x < W - 1;
      let m = 0;
      if (left && isW[i - 1] !== w) m |= 1;
      if (right && isW[i + 1] !== w) m |= 2;
      if (up && isW[i - W] !== w) m |= 4;
      if (down && isW[i + W] !== w) m |= 8;
      if (up && left && isW[i - W - 1] !== w) m |= 16;
      if (up && right && isW[i - W + 1] !== w) m |= 32;
      if (down && left && isW[i + W - 1] !== w) m |= 64;
      if (down && right && isW[i + W + 1] !== w) m |= 128;
      edge[i] = m;
    }
  }
  /** Distancia (en casillas) desde (fx, fy) dentro de la casilla al borde con el otro tipo. */
  const edgeDist = (m, fx, fy) => {
    let d = 9;
    if (m & 1) d = Math.min(d, fx);
    if (m & 2) d = Math.min(d, 1 - fx);
    if (m & 4) d = Math.min(d, fy);
    if (m & 8) d = Math.min(d, 1 - fy);
    if (m & 16) d = Math.min(d, Math.hypot(fx, fy));
    if (m & 32) d = Math.min(d, Math.hypot(1 - fx, fy));
    if (m & 64) d = Math.min(d, Math.hypot(fx, 1 - fy));
    if (m & 128) d = Math.min(d, Math.hypot(1 - fx, 1 - fy));
    return d;
  };

  // ---- Tierra a alta resolución
  const LW = W * S;
  const LH = H * S;
  const land = makeCanvas(LW, LH);
  const lctx = land.getContext('2d');
  yield;
  // Por franjas de BH filas, con un solo búfer que se reutiliza: se pintan y
  // se vuelcan sobre la marcha (antes, una imagen entera del tamaño del mapa:
  // decenas de megas y un volcado largo de una vez)
  const BH = Math.min(64, LH);
  const img = lctx.createImageData(LW, BH);
  const px = new Uint32Array(img.data.buffer);
  yield;
  for (let py = 0; py < LH; py++) {
    const by = py % BH; // fila dentro de la franja
    if (by === 0 && py) px.fill(0);
    else if ((py & 7) === 0) yield;
    const ty = (py + 0.5) / S;
    const cy = Math.floor(ty);
    const fy = ty - cy;
    for (let pxl = 0; pxl < LW; pxl++) {
      const tx = (pxl + 0.5) / S;
      const cx = Math.floor(tx);
      const fx = tx - cx;
      const i = cy * W + cx;
      const o = by * LW + pxl;
      const m = edge[i];
      const rv = river ? river[i] : 0;
      if (terrain[i] === WATER && !rv) continue; // el mar va en su propia capa
      if (rv) {
        // Río: azul algo más claro que el mar (los grandes, un poco más hondos),
        // con la orilla un pelín más oscura y algo de grano
        const bank = (riverEdge(i, W, H, river) ? 0.86 : 1) + (hash2(pxl, py, seed + 41) - 0.5) * 0.05;
        const c = rv === 2 ? RIVER_BIG : RIVER;
        px[o] = ((255 << 24) | ((clamp(c[2] * bank, 0, 255) | 0) << 16) | ((clamp(c[1] * bank, 0, 255) | 0) << 8) | (clamp(c[0] * bank, 0, 255) | 0)) >>> 0;
        continue;
      }
      let r = R[i];
      let g = G[i];
      let b = B[i];
      if (m & 15) {
        // Orilla: la casilla pegada al mar, bastante más oscura (el contorno
        // de la costa, sin llegar a una línea negra). Con varios píxeles por
        // casilla, solo la franja que da al agua
        if (S === 1 || edgeDist(m, fx, fy) < 0.5) {
          r *= 0.56;
          g *= 0.58;
          b *= 0.6;
        }
      }
      px[o] = ((255 << 24) | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)) >>> 0;
    }
    // Franja completa (o la última, más corta): a la imagen
    if (by === BH - 1 || py === LH - 1) {
      yield;
      lctx.putImageData(img, 0, py - by, 0, 0, LW, by + 1);
      yield;
    }
  }

  // ---- Mar: fondo real (si el mapa lo trae) y distancia a la costa → color
  const dist = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  const nb = new Int32Array(4);
  let head = 0;
  let tail = 0;
  yield;
  for (let i = 0; i < size; i++) {
    if ((i & 0x3ffff) === 0x3ffff) yield;
    if (!isW[i]) {
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  const reach = 60 * RES;
  yield;
  while (head < tail) {
    if ((head & 0x3fff) === 0x3fff) yield;
    const t = queue[head++];
    if (dist[t] >= reach) continue;
    const c = map.neighbors(t, nb);
    for (let k = 0; k < c; k++) {
      const n = nb[k];
      if (dist[n] === 255) {
        dist[n] = dist[t] + 1;
        queue[tail++] = n;
      }
    }
  }
  // Distancia suavizada (sin los rombos de la distancia por casillas)
  const sd = new Float32Array(size);
  yield;
  for (let i = 0; i < size; i++) {
    if ((i & 0x3ffff) === 0x3ffff) yield;
    sd[i] = dist[i] === 255 ? reach : dist[i];
  }
  const sr = Math.max(2, 2 * RES);
  yield;
  yield* boxBlurSteps(sd, W, H, sr);
  yield;
  yield* boxBlurSteps(sd, W, H, sr);
  yield;
  const water = makeCanvas(W, H);
  const wctx = water.getContext('2d');
  yield;
  const WB = Math.min(96, H);
  const wimg = wctx.createImageData(W, WB);
  yield;
  const wd = wimg.data;
  const far = 26 * RES;
  const dep = map.depth;
  for (let y = 0; y < H; y++) {
    if ((y & 15) === 15) yield;
    const gy = dep ? y / dep.step : 0;
    const y0 = dep ? Math.min(dep.h - 2, gy | 0) : 0;
    const ty = gy - y0;
    const wy = y % WB; // fila dentro de la franja
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const o = (wy * W + x) * 4;
      wd[o + 3] = 255;
      if (!isW[i]) {
        // debajo de la tierra no se ve (negro: el búfer viene de la franja anterior)
        wd[o] = wd[o + 1] = wd[o + 2] = 0;
        continue;
      }
      // Junto a la costa, siempre una franja clara; mar adentro manda el fondo
      const near = 1 - smooth(0, far, sd[i]);
      let deep; // 0 plataforma … 1 fosa
      if (dep) {
        const gx = x / dep.step;
        const x0 = Math.min(dep.w - 2, gx | 0);
        const tx = gx - x0;
        const k = y0 * dep.w + x0;
        const d = dep.data;
        // Media de las cuatro muestras de alrededor según la cercanía; una
        // muestra a 0 es tierra y no cuenta como fondo
        const wa = d[k] > 0 ? (1 - tx) * (1 - ty) : 0;
        const wb = d[k + 1] > 0 ? tx * (1 - ty) : 0;
        const wc = d[k + dep.w] > 0 ? (1 - tx) * ty : 0;
        const wdd = d[k + dep.w + 1] > 0 ? tx * ty : 0;
        const ws = wa + wb + wc + wdd;
        const m = ws > 0 ? (d[k] * wa + d[k + 1] * wb + d[k + dep.w] * wc + d[k + dep.w + 1] * wdd) / ws : d[k] || d[k + 1] || d[k + dep.w] || d[k + dep.w + 1] || 0;
        deep = Math.sqrt(clamp(m / 5200, 0, 1));
      } else deep = 1 - near;
      // Punteado mínimo: el degradado no hace bandas
      const t = clamp(deep * (1 - near * 0.4) + (hash2(x, y, seed + 31) - 0.5) * 0.02, 0, 1);
      const lo = t < 0.45 ? SEA_SHELF : SEA_MID;
      const hi = t < 0.45 ? SEA_MID : SEA_DEEP;
      const u = t < 0.45 ? t / 0.45 : (t - 0.45) / 0.55;
      let r = lerp(lo[0], hi[0], u);
      let g = lerp(lo[1], hi[1], u);
      let b = lerp(lo[2], hi[2], u);
      // Aguas someras: reutilizar la distancia suavizada para que la costa
      // se lea también al alejar la cámara, sin otra textura ni otra pasada.
      const shelf = Math.max(0, 1 - sd[i] / (9 * RES));
      const wave = waves[((y & 255) << 8) | (x & 255)];
      r += wave * .6;
      g += 49 * shelf * shelf + wave;
      b += 26 * shelf * shelf + wave;
      if (edge[i] & 15) {
        r += 66;
        g += 39;
        b += 31;
      }
      wd[o] = r;
      wd[o + 1] = g;
      wd[o + 2] = b;
    }
    if (wy === WB - 1 || y === H - 1) {
      yield;
      wctx.putImageData(wimg, 0, y - wy, 0, 0, W, wy + 1);
      yield;
    }
  }
  // Mar y tierra en una sola imagen opaca: en cada fotograma se dibuja una
  // vez (y solo la parte visible), en lugar de dos capas con transparencia
  const base = makeCanvas(W * S, H * S);
  const bctx = base.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  yield;
  // (por franjas: lo mismo que de una vez, sin escalado suave y con S entero)
  for (let y = 0; y < H; y += 128) {
    const h = Math.min(128, H - y);
    bctx.drawImage(water, 0, y, W, h, 0, y * S, W * S, h * S);
    bctx.drawImage(land, 0, y * S, W * S, h * S, 0, y * S, W * S, h * S);
    yield;
  }
  return { base, scale: S };
}

/**
 * Vista previa ligera de un mapa (miniaturas y portada del inicio), con el
 * mismo estilo que la partida: el color de cada suelo según la altura y el
 * clima, el relieve sombreado, la orilla oscura y el mar azul marino.
 * Muestrea casillas en vez de pintarlas todas.
 * `data`: { w, h, terrain, relief, tileKm }; `crop`: [x0, y0, x1, y1] en casillas.
 */
export function paintMapPreview(canvas, data, crop = null) {
  const it = paintMapPreviewSteps(canvas, data, crop, 1 << 30);
  while (!it.next().done);
}

/**
 * Lo mismo que `paintMapPreview`, a ratos: para cada `filas` filas (el
 * resultado es el mismo píxel a píxel; solo se reparte el trabajo). Lo usan
 * los pintados que se hacen de fondo en el inicio, para no dar tirones.
 */
export function* paintMapPreviewSteps(canvas, data, crop = null, filas = 12) {
  const { w, h, terrain, relief } = data;
  const [x0, y0, x1, y1] = crop || [0, 0, w, h];
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const sx = (x1 - x0) / W;
  const sy = (y1 - y0) / H;
  const FALLBACK_M = [0, 150, 1200, 2600];
  const elev = (tx, ty) => {
    const xi = Math.max(0, Math.min(w - 1, tx | 0));
    const yi = Math.max(0, Math.min(h - 1, ty | 0));
    const t = terrain[yi * w + xi];
    if (t === WATER) return -1;
    if (!relief) return FALLBACK_M[t];
    const fx = Math.max(0, tx) / relief.step;
    const fy = Math.max(0, ty) / relief.step;
    const gx = Math.max(0, Math.min(relief.w - 2, fx | 0));
    const gy = Math.max(0, Math.min(relief.h - 2, fy | 0));
    const ax = Math.min(1, fx - gx);
    const ay = Math.min(1, fy - gy);
    const k = gy * relief.w + gx;
    const r = relief.data;
    return r[k] + (r[k + 1] - r[k]) * ax + (r[k + relief.w] - r[k]) * ay + (r[k] - r[k + 1] - r[k + relief.w] + r[k + relief.w + 1]) * ax * ay;
  };
  // Latitud de cada fila (mapas reales): para pintar los desiertos y el frío
  if (data.lat && !data.latOf) {
    const miller = (deg) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((deg * Math.PI) / 180)));
    const yTop = miller(data.lat[1]);
    const yBottom = miller(data.lat[0]);
    data.latOf = (ty) => {
      const m = yTop - (ty / h) * (yTop - yBottom);
      return (2.5 * (Math.atan(Math.exp(0.8 * m)) - Math.PI / 4) * 180) / Math.PI;
    };
  }
  const kz = 30 / (Math.max(0.5, data.tileKm || 4) * 1000);
  const rgb = [0, 0, 0];
  const sea = (k) => terrain[k] === WATER && !(data.river && data.river[k]);
  for (let py = 0; py < H; py++) {
    const ty = y0 + (py + 0.5) * sy;
    const lat = data.latOf ? Math.abs(data.latOf(ty)) : -1;
    const dry = lat >= 0 ? dryBand(lat) * 0.9 : 0;
    const cold = lat >= 0 ? coldBand(lat) : 0;
    for (let px = 0; px < W; px++) {
      const tx = x0 + (px + 0.5) * sx;
      const i = Math.min(h - 1, ty | 0) * w + Math.min(w - 1, tx | 0);
      const o = (py * W + px) * 4;
      d[o + 3] = 255;
      // Río (agua en la partida, pero dibujado sobre la tierra)
      if (data.river && data.river[i]) {
        const c = data.river[i] === 2 ? RIVER_BIG : RIVER;
        d[o] = c[0];
        d[o + 1] = c[1];
        d[o + 2] = c[2];
        continue;
      }
      if (terrain[i] === WATER) {
        d[o] = SEA[0];
        d[o + 1] = SEA[1];
        d[o + 2] = SEA[2];
        continue;
      }
      const e = elev(tx, ty);
      const speck = hash2(px, py, 17);
      const v = e + dry * DRY_M + chillAt(cold, e) * COLD_M + (speck - 0.5) * 70;
      soilColor(soilClass(v, dry > 0.4 && e < 330), v, cold, rgb);
      // Relieve: luz del noroeste (con las casillas de al lado de la vista previa)
      const el = elev(tx - sx, ty);
      const er = elev(tx + sx, ty);
      const eu = elev(tx, ty - sy);
      const ed = elev(tx, ty + sy);
      const dx = ((er < 0 ? e : er) - (el < 0 ? e : el)) * 0.5 * kz;
      const dy = ((ed < 0 ? e : ed) - (eu < 0 ? e : eu)) * 0.5 * kz;
      let m = clamp(1 + ((dx + dy + 1) / Math.sqrt(1 + dx * dx + dy * dy) - 1) * 0.42, 0.72, 1.16) * (1 + (speck - 0.5) * 0.04);
      // Orilla: más oscura (junto al mar, no junto a un río)
      if (sea(Math.min(h - 1, (ty + sy) | 0) * w + Math.min(w - 1, tx | 0)) || sea(Math.min(h - 1, ty | 0) * w + Math.min(w - 1, (tx + sx) | 0))) m *= 0.58;
      d[o] = clamp(rgb[0] * m, 0, 255);
      d[o + 1] = clamp(rgb[1] * m, 0, 255);
      d[o + 2] = clamp(rgb[2] * m, 0, 255);
    }
    if ((py + 1) % filas === 0 && py + 1 < H) yield;
  }
  ctx.putImageData(img, 0, 0);
}
