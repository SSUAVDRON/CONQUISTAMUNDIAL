// Miniaturas ya hechas de los mapas reales (PNG), para el menú de la web: así
// el menú no tiene que bajar el terreno de todos los mapas para enseñarlos.
// Se pintan igual que en el juego (paintMapPreview) sobre un lienzo de mentira
// y se guardan en PNG con el color a 5 bits por canal (a ese tamaño no se
// nota y pesan la mitad).
import zlib from 'node:zlib';
import { decodeRelief, markRivers } from '../src/map.js';
import { RIVERS } from '../src/rios.js';
import { paintMapPreview } from '../src/terreno.js';

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** PNG en color (RGB, sin alfa) de unos píxeles RGBA, con el filtro Paeth. */
export function encodePng(w, h, rgba) {
  const q = (k) => rgba[k] & 0xf8;
  const stride = w * 3;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    const o = y * (stride + 1);
    raw[o] = 4;
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        const i = (y * w + x) * 4 + c;
        const v = q(i);
        const a = x ? q(i - 4) : 0;
        const b = y ? q(i - w * 4) : 0;
        const d = x && y ? q(i - w * 4 - 4) : 0;
        const p = a + b - d;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - d);
        raw[o + 1 + x * 3 + c] = (v - (pa <= pb && pa <= pc ? a : pb <= pc ? b : d)) & 255;
      }
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8; // bits por canal
  head[9] = 2; // RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Terreno de un mapa real (decodifica el RLE de mapas-reales.js). */
export function decodeTerrain({ w, h, rle }) {
  const terrain = new Uint8Array(w * h);
  const bin = Buffer.from(rle, 'base64');
  for (let k = 0, i = 0; k < bin.length; k++) {
    const b = bin[k];
    terrain.fill(b >> 6, i, i + (b & 63) + 1);
    i += (b & 63) + 1;
  }
  return terrain;
}

/** Miniatura PNG (`width` de ancho) del mapa real `id` con sus datos `d`. */
export function miniPng(id, d, width) {
  const { w, h } = d;
  const terrain = decodeTerrain(d);
  // (como decodePreview de src/home.js, que las pinta en el navegador)
  const mid = d.lat ? (((d.lat[0] + d.lat[1]) / 2) * Math.PI) / 180 : 0;
  const tileKm = d.lon ? ((d.lon[1] - d.lon[0]) * 111 * Math.max(0.3, Math.cos(mid))) / w : 5;
  const data = { w, h, terrain, relief: d.relief ? decodeRelief(d.relief) : null, tileKm, lat: d.lat || null, river: markRivers(w, h, terrain, RIVERS[id] || []) };
  const height = Math.round((width * h) / w);
  let img = null;
  const canvas = {
    width,
    height,
    getContext: () => ({
      createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
      putImageData: (i) => {
        img = i;
      },
    }),
  };
  paintMapPreview(canvas, data);
  if (!img) throw new Error(`miniatura de ${id}: paintMapPreview no pintó`);
  return encodePng(width, height, img.data);
}
