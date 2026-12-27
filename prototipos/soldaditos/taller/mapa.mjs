// Prepara el mapa del prototipo a partir del de verdad (src/): el terreno ya
// pintado y la rejilla de casillas gordas en la que se juega.
//   node taller/mapa.mjs <carpeta de trabajo>   → terreno.rgba y mapa.js
// (el .webp lo hace taller/imagen.py con esos píxeles)
import { writeFileSync } from 'node:fs';
import { loadRealMap } from '../../../src/map.js';
import { terrainPixels } from '../../../src/terreno.js';

const LADO = 8; // casillas del juego por casilla de aquí
const X0 = 526, Y0 = 648, W = 212, H = 145;
const { map } = loadRealMap('europa');
const { pixels, scale } = terrainPixels(map);
if (scale !== 1) throw new Error(`escala ${scale}`);

const LW = W * LADO, LH = H * LADO;
const rgba = Buffer.alloc(LW * LH * 4);
for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
  const i = (y + Y0) * map.width + x + X0;
  const p = pixels[i];
  const o = (y * LW + x) * 4;
  rgba[o] = p & 255;
  rgba[o + 1] = (p >> 8) & 255;
  rgba[o + 2] = (p >> 16) & 255;
  // (el mar, algo transparente: así la imagen dice también dónde hay agua)
  rgba[o + 3] = map.terrain[i] || map.river[i] ? 255 : 200;
}
writeFileSync(`${process.argv[2]}/terreno.rgba`, rgba);

const t = new Uint8Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const n = [0, 0, 0, 0];
  for (let b = 0; b < LADO; b++) for (let a = 0; a < LADO; a++) {
    const i = (y * LADO + b + Y0) * map.width + x * LADO + a + X0;
    n[map.river[i] ? 1 : Math.min(3, map.terrain[i])]++;
  }
  const tierra = n[1] + n[2] + n[3];
  t[y * W + x] = tierra < 30 ? 0 : n[3] >= n[2] && n[3] >= n[1] ? 3 : n[2] >= n[1] ? 2 : 1;
}
const lon = (v) => ((v + 25) / 70) * map.width;
const lat = (v) => ((71 - v) / 37) * map.height;
const filas = [];
for (let y = 0; y < H; y++) filas.push([...t.slice(y * W, y * W + W)].join(''));
// Masas de tierra, para comprobar cuál es la grande
const id = new Int32Array(W * H).fill(-1), tam = [];
for (let s = 0; s < W * H; s++) {
  if (!t[s] || id[s] >= 0) continue;
  const q = [s]; id[s] = tam.length; let n = 0;
  while (q.length) {
    const u = q.pop(); n++;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = (u % W) + dx, Y = ((u / W) | 0) + dy, v = Y * W + X;
      if (X >= 0 && Y >= 0 && X < W && Y < H && t[v] && id[v] < 0) { id[v] = tam.length; q.push(v); }
    }
  }
  tam.push(n);
}
const mayor = tam.indexOf(Math.max(...tam));
console.log('masas', [...tam].sort((a, b) => b - a).slice(0, 7));
for (let y = 0; y < H; y += 3) console.log([...t.slice(y * W, y * W + W)].map((v, i) => (v ? (id[y * W + i] === mayor ? '.nM'[v - 1] : ':') : ' ')).filter((_, i) => i % 2 === 0).join(''));
writeFileSync(new URL('../mapa.js', import.meta.url), `// Europa a casillas gordas, sacada del mapa del juego con taller/mapa.mjs:
// 0 mar, 1 llano, 2 colina, 3 montaña
export const ANCHO = ${W};
export const ALTO = ${H};
export const FILAS = [
${filas.map((f) => `  '${f}',`).join('\n')}
];
/** Casilla [x, y] de una longitud y una latitud. */
export const casillaDe = (lon, lat) => [Math.floor((lon + ${(25 - (X0 / map.width) * 70 ).toFixed(4)}) * ${(map.width / 70 / LADO).toFixed(5)}), Math.floor((${(71 - (Y0 / map.height) * 37).toFixed(4)} - lat) * ${(map.height / 37 / LADO).toFixed(5)})];
`);
for (const [n, a, b] of [['Madrid', -3.7, 40.4], ['París', 2.3, 48.8], ['Kiev', 30.5, 50.4], ['Atenas', 23.7, 38]]) console.log(n, ((lon(a) - X0) / LADO).toFixed(1), ((lat(b) - Y0) / LADO).toFixed(1));
