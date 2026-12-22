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
import { COLD_M, DRY_M, SOIL, SOIL_FROM, chillAt, coldBand, dryBand, soilClass, soilScanner, terrainSeed } from './suelo.js';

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
    // (en medio no hay bordes que mirar: es casi toda la fila)
    const medio = Math.max(r, W - 1 - r);
    let x = 0;
    for (; x < W && x < r; x++) {
      line[x] = sum / n;
      sum += a[o + Math.min(W - 1, x + r + 1)] - a[o];
    }
    for (; x < medio; x++) {
      line[x] = sum / n;
      sum += a[o + x + r + 1] - a[o + x - r];
    }
    for (; x < W; x++) {
      line[x] = sum / n;
      sum += a[o + W - 1] - a[o + x - r];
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
    const de = add === y ? old : a; // (la última fila se lee de la copia)
    const addO = add === y ? mine : add * W;
    const sub = (Math.max(0, y - r) % keep) * W;
    for (let x = 0; x < W; x++) {
      const v = sum[x];
      a[o + x] = v / n;
      sum[x] = v + (de[addO + x] - old[sub + x]);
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

let lastPaint = null; // el terreno pintado del último mapa (mismo mapa = mismo dibujo): { map, result }
let enCurso = null; // el pintado a medias del menú: { map, pasos }
let enPixeles = null; // los píxeles ya calculados en segundo plano, a falta de llevarlos al lienzo: { map, hecho }

/** Da por calculados los píxeles de `map` (vienen de terrainPixels, hechos por el trabajador: ver taller.js). */
export function adoptPixels(map, hecho) {
  enPixeles = { map, hecho };
}

/** ¿Está ya pintado `map` (o a falta solo de llevarlo al lienzo)? */
export function terrainReady(map) {
  return lastPaint?.map === map || enPixeles?.map === map;
}

/**
 * Devuelve { base, scale }: `base` es la imagen del terreno (mar y tierra),
 * `scale` veces mayor que el mapa.
 */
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

/** El pintado entero, en pasos cortos: los píxeles (si no vienen ya hechos) y, con ellos, el lienzo. */
function* paintTerrainSteps(map) {
  const { pixels, scale } = enPixeles?.map === map ? enPixeles.hecho : yield* terrainPixelSteps(map);
  const LW = map.width * scale;
  const LH = map.height * scale;
  const base = makeCanvas(LW, LH);
  const ctx = base.getContext('2d');
  yield;
  // (por franjas: de una vez, el mundo son 8 millones de píxeles)
  for (let y = 0; y < LH; y += 64) {
    const h = Math.min(64, LH - y);
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer, pixels.byteOffset + y * LW * 4, h * LW * 4), LW, h), 0, y);
    yield;
  }
  enPixeles = null; // (son decenas de megas y ya están en el lienzo)
  return { base, scale };
}

/** Los píxeles del terreno (RGBA en 32 bits, `scale` por casilla), sin lienzos: también en segundo plano. */
export function terrainPixels(map) {
  const pasos = terrainPixelSteps(map);
  for (;;) {
    const paso = pasos.next();
    if (paso.done) return paso.value;
  }
}

/** Un color (sin decimales) en un píxel opaco de 32 bits. */
const pixel = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

/**
 * Lo mismo, en pasos muy cortos (unas pocas filas cada uno): cada `yield` es
 * un punto donde se puede soltar el hilo (el dibujo no cambia). Quien lo
 * recorre decide cuántos pasos seguidos da; algunos dicen cuánto se lleva
 * (0-1). De paso deja en `map.soil` la
 * clase de suelo de cada casilla, que también usa la simulación.
 */
export function* terrainPixelSteps(map) {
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
  // El color de cada casilla (r, g, b y opaca), redondeado en cada paso
  const color = new Uint8ClampedArray(size * 4);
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
    const o = i * 4;
    color[o] = rgb[0] * b;
    color[o + 1] = rgb[1] * b;
    color[o + 2] = rgb[2] * b;
  };
  // (por tandas de filas: cada fila es independiente, así que da lo mismo que de una vez)
  const soil = new Uint8Array(size);
  const filas = soilScanner(map, alPintar);
  for (let y = 0; y < H; y += 6) {
    filas(soil, y, Math.min(H, y + 6));
    yield (y / H) * 0.35; // (cuánto va, más o menos: para la barra de la carga)
  }
  if (!map.soil) map.soil = soil;
  // La rejilla del relieve es algo más gruesa que las casillas: un suavizado
  // mínimo quita las facetas sin emborronar las cordilleras
  yield* boxBlurSteps(relief, W, H, 1);
  yield;
  // Sombreado: luz del noroeste; las laderas al sureste, más oscuras
  // (cada fila va en su función: dentro de un generador, los bucles largos
  // salen algo más lentos)
  const sombrea = (y) => {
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
      const o = i * 4;
      color[o] = color[o] * m + (m - 1) * 15 + reliefInk * (trees ? 1.24 : 1);
      color[o + 1] = color[o + 1] * m + reliefInk * (trees ? .74 : 1);
      color[o + 2] = color[o + 2] * m - (m - 1) * 26 + reliefInk * (trees ? .36 : .9);
    }
  };
  for (let y = 1; y < H - 1; y++) {
    if ((y & 15) === 0) yield 0.4 + (y / H) * 0.1;
    sombrea(y);
  }

  // ---- Mar: distancia a la costa (casillas, hasta `reach`), suavizada para
  // que no salgan los rombos de contar por casillas. Los ríos son agua en la
  // partida, pero se dibujan sobre la tierra: no cuentan como mar
  const river = map.river && map.river.some((v) => v) ? map.river : null;
  const isW = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    if ((i & 0x3ffff) === 0x3ffff) yield;
    isW[i] = terrain[i] === WATER && !(river && river[i]) ? 1 : 0;
  }
  yield;
  const reach = 60 * RES;
  const sd = relief; // (el relieve ya está sombreado: se aprovecha su sitio)
  // Dos barridos (de ida mirando a la izquierda y arriba, de vuelta a la
  // derecha y abajo) dan la distancia exacta por casillas
  const ida = (y) => {
    for (let x = 0, i = y * W; x < W; x++, i++) {
      let d = 0;
      if (isW[i]) {
        d = reach;
        if (x > 0 && sd[i - 1] + 1 < d) d = sd[i - 1] + 1;
        if (y > 0 && sd[i - W] + 1 < d) d = sd[i - W] + 1;
      }
      sd[i] = d;
    }
  };
  const vuelta = (y) => {
    for (let x = W - 1, i = y * W + x; x >= 0; x--, i--) {
      let d = sd[i];
      if (x < W - 1 && sd[i + 1] + 1 < d) d = sd[i + 1] + 1;
      if (y < H - 1 && sd[i + W] + 1 < d) d = sd[i + W] + 1;
      sd[i] = d;
    }
  };
  for (let y = 0; y < H; y++) {
    if ((y & 31) === 31) yield;
    ida(y);
  }
  for (let y = H - 1; y >= 0; y--) {
    if ((y & 31) === 31) yield;
    vuelta(y);
  }
  const sr = Math.max(2, 2 * RES);
  yield;
  yield* boxBlurSteps(sd, W, H, sr);
  yield;
  yield* boxBlurSteps(sd, W, H, sr);
  yield;

  // ---- Los píxeles. Con uno por casilla se escriben encima de los colores;
  // con varios (mapas pequeños), en su propia imagen
  const tile = new Uint32Array(color.buffer);
  const pixels = S === 1 ? tile : new Uint32Array(size * S * S);
  yield;
  /** Vecinas (4) del otro tipo, agua o tierra: 1 O, 2 E, 4 N, 8 S. */
  const orilla = (i, x, y) => {
    const w = isW[i];
    return (x > 0 && isW[i - 1] !== w ? 1 : 0) | (x < W - 1 && isW[i + 1] !== w ? 2 : 0) | (y > 0 && isW[i - W] !== w ? 4 : 0) | (y < H - 1 && isW[i + W] !== w ? 8 : 0);
  };
  /** Las 4 de las esquinas (solo con varios píxeles por casilla): 16 NO, 32 NE, 64 SO, 128 SE. */
  const esquinas = (i, x, y) => {
    const w = isW[i];
    const [o, e, n, s] = [x > 0, x < W - 1, y > 0, y < H - 1];
    return (n && o && isW[i - W - 1] !== w ? 16 : 0) | (n && e && isW[i - W + 1] !== w ? 32 : 0) | (s && o && isW[i + W - 1] !== w ? 64 : 0) | (s && e && isW[i + W + 1] !== w ? 128 : 0);
  };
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
  const far = 26 * RES;
  const dep = map.depth;
  const mar = new Uint8ClampedArray(4);
  const marPx = new Uint32Array(mar.buffer);
  mar[3] = 255;
  const pinta = (y) => {
    const gy = dep ? y / dep.step : 0;
    const y0 = dep ? Math.min(dep.h - 2, gy | 0) : 0;
    const ty = gy - y0;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!isW[i]) {
        const rv = river ? river[i] : 0;
        if (rv) {
          // Río: azul algo más claro que el mar (los grandes, un poco más hondos),
          // con la orilla un pelín más oscura y algo de grano
          const c = rv === 2 ? RIVER_BIG : RIVER;
          const orillaRio = riverEdge(i, W, H, river) ? 0.86 : 1;
          for (let py = y * S; py < (y + 1) * S; py++) {
            for (let px = x * S; px < (x + 1) * S; px++) {
              const bank = orillaRio + (hash2(px, py, seed + 41) - 0.5) * 0.05;
              pixels[py * W * S + px] = pixel(clamp(c[0] * bank, 0, 255) | 0, clamp(c[1] * bank, 0, 255) | 0, clamp(c[2] * bank, 0, 255) | 0);
            }
          }
          continue;
        }
        const o = i * 4;
        const r = color[o];
        const g = color[o + 1];
        const b = color[o + 2];
        const m = orilla(i, x, y);
        // Orilla: la casilla pegada al mar, bastante más oscura (el contorno
        // de la costa, sin llegar a una línea negra). Con varios píxeles por
        // casilla, solo la franja que da al agua
        const claro = pixel(r, g, b);
        if (S === 1) {
          pixels[i] = m ? pixel((r * 0.56) | 0, (g * 0.58) | 0, (b * 0.6) | 0) : claro;
          continue;
        }
        const oscuro = pixel((r * 0.56) | 0, (g * 0.58) | 0, (b * 0.6) | 0);
        const todas = m ? m | esquinas(i, x, y) : 0;
        for (let a = 0; a < S; a++) for (let k = 0; k < S; k++) pixels[(y * S + a) * W * S + x * S + k] = m && edgeDist(todas, (x * S + k + 0.5) / S - x, (y * S + a + 0.5) / S - y) < 0.5 ? oscuro : claro;
        continue;
      }
      // Mar: el fondo real (si el mapa lo trae); junto a la costa, siempre una
      // franja clara; mar adentro manda el fondo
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
      if (orilla(i, x, y)) {
        r += 66;
        g += 39;
        b += 31;
      }
      mar[0] = r;
      mar[1] = g;
      mar[2] = b;
      if (S === 1) pixels[i] = marPx[0];
      else for (let a = 0; a < S; a++) pixels.fill(marPx[0], (y * S + a) * W * S + x * S, (y * S + a) * W * S + (x + 1) * S);
    }
  };
  for (let y = 0; y < H; y++) {
    if ((y & 7) === 7) yield 0.7 + (y / H) * 0.3;
    pinta(y);
  }
  return { pixels, scale: S };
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
