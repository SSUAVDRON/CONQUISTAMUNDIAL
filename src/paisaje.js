// Una muestra periódica de 256 × 256 por material, generada una vez al
// preparar el mapa. No consume el generador de la partida ni altera el suelo.
import { SOIL } from './suelo.js';

export function landscape(seed) {
  const grove = new Int8Array(65536), rock = new Int8Array(65536);
  const sand = new Int8Array(65536), sea = new Int8Array(65536);
  let state = seed | 0;
  const pick = (n) => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return Math.floor((state >>> 0) * n / 4294967296);
  };
  const at = (x, y) => ((y & 255) << 8) | (x & 255);
  for (let n = 0; n < 82; n++) {
    const x = pick(256), y = pick(256);
    for (let j = 0; j < 5 + n % 6; j++) {
      const u = x + pick(18), v = y + pick(13), h = 3 + pick(4);
      for (let a = 0; a < h; a++) {
        const half = Math.floor(a * .45);
        for (let k = -half; k <= half; k++) {
          grove[at(u+k+2,v+a+2)] = -32;
          grove[at(u+k,v+a)] = k < 0 ? -12 : -56;
        }
      }
      grove[at(u,v)] = 25;
      grove[at(u-1,v+2)] = 12;
    }
  }
  for (let n = 0; n < 355; n++) {
    const x = pick(256), y = pick(256), h = 3 + pick(7);
    for (let a = 0; a < h; a++) {
      for (let k = -a; k <= a; k++) rock[at(x+k,y+a)] = (k < 0 ? 34 : -41) * (1-a/h);
    }
    for (let a = -h; a <= h; a++) {
      const v = y + Math.floor(a*a / (4*h));
      sand[at(x+a,v)] = 15;
      sand[at(x+a,v+1)] = -17;
    }
  }
  for (let j = 0; j < 1120; j++) {
    const x = pick(256), y = pick(256), w = 3+pick(10), light = 4+pick(11);
    for (let i = 0; i < w; i++) {
      const v = y + (i > w*.6 ? 1 : 0);
      sea[at(x+i,v)] = light;
      sea[at(x+i,v+1)] = -5;
    }
  }
  const land = [];
  land[SOIL.GRASS] = grove;
  land[SOIL.DRY] = land[SOIL.SAND] = land[SOIL.DESERT] = sand;
  land[SOIL.ROCK] = land[SOIL.SNOW] = rock;
  return { land, sea };
}

// Pequeños grupos de vegetación y peñascos. La silueta se pinta una vez
// y se reutiliza incluso durante el zoom. Sin texturas a escala del mundo.
function landmark(stone, variant) {
  const c = document.createElement('canvas');
  c.width = 120;
  c.height = 80;
  const g = c.getContext('2d');
  function peak(x, y, h, width) {
    g.fillStyle = 'rgba(25,34,32,.32)';
    g.beginPath();
    g.ellipse(x + width * .65, y, width * 1.4, width * .39, .14, 0, Math.PI * 2);
    g.fill();
    if (!stone) {
      g.fillStyle = '#58432d';
      g.fillRect(x-2, y-10, 4, 12);
      y -= 4;
    }
    const side = (dx, color) => {
      g.beginPath();
      g.moveTo(x, y-h);
      if (!stone) {
        g.lineTo(x + dx*.79, y-h*.41);
        g.lineTo(x + dx*.51, y-h*.48);
      }
      g.lineTo(x + dx, y);
      g.lineTo(x, y-1);
      g.fillStyle = color;
      g.fill();
    };
    side(-width, stone ? '#dec6a2' : '#538358');
    side(width, stone ? '#746351' : '#224e44');
    if (stone) {
      g.fillStyle = '#f9f8ed';
      g.beginPath();
      g.moveTo(x, y-h);
      g.lineTo(x+width*.34, y-h*.66);
      g.lineTo(x, y-h*.79);
      g.lineTo(x-width*.43, y-h*.57);
      g.fill();
    }
  }
  peak(variant ? 40 : 67, 45, 37, stone ? 31 : 14);
  peak(variant ? 75 : 34, 55, 30, stone ? 23 : 12);
  if (!stone) {
    peak(56, 67, 40, 16);
    peak(variant ? 26 : 84, 64, 24, 10);
  }
  return c;
}

/**
 * Cuánto se ve (0-1) un detalle repartido en celdas de `step` casillas: del
 * todo hasta que en la ventana caben tres cuartos de `max`, y de ahí a cero se
 * va poco a poco. Depende del zoom y de la ventana, no de las celdas que asoman
 * justo ahora: contándolas, al mover el mapa cambiaban en una fila y, en
 * pantallas grandes, los árboles aparecían y desaparecían.
 */
function crowd(camera, step, max) {
  const cell = camera.zoom * step;
  const n = (camera.viewW * camera.viewH) / (cell * cell);
  return Math.max(0, Math.min(1, (1 - n / max) * 4));
}

export function drawLandmarks(ctx, camera, map, cache) {
  const z = camera.zoom;
  const span = Math.min(64, z * 10);
  if (span < 12 || !map.soil) return;
  const step = 38;
  const x0 = Math.floor(camera.x / step), y0 = Math.floor(camera.y / step);
  const x1 = Math.ceil((camera.x + camera.viewW/z) / step);
  const y1 = Math.ceil((camera.y + camera.viewH/z) / step);
  const alpha = Math.min(.69, (span-12) * .065) * crowd(camera, step, 1024);
  if (!alpha) return;
  ctx.globalAlpha = alpha;
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const hash = Math.imul(Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801), 2654435761) >>> 0;
    if (hash & 0x40000000) continue;
    const x = i * step + (hash >> 11 & 31) + 3, y = j * step + (hash >> 19 & 31) + 3;
    if (x < 5 || y < 5 || x >= map.width-5 || y >= map.height-5) continue;
    const t = y * map.width + x, soil = map.soil[t];
    const stone = soil === SOIL.ROCK || soil === SOIL.SNOW;
    if (!stone && soil !== SOIL.GRASS) continue;
    if (map.soil[t-4] !== soil || map.soil[t+4] !== soil || map.soil[t-3*map.width] !== soil || map.soil[t+3*map.width] !== soil) continue;
    const k = (stone ? 2 : 0) + (hash >>> 31);
    const img = cache[k] ??= landmark(stone, hash >>> 31);
    const w = span * (.72 + (hash >> 7 & 7) * .05);
    ctx.drawImage(img, (x-camera.x)*z - w/2, (y-camera.y)*z - w/3, w, w*2/3);
  }
  ctx.globalAlpha = 1;
}

// Posiciones fijas en el mundo. Se visitan como mucho un centenar de celdas, con
// un único trazo para todas las crestas y motas visibles de este fotograma.
export function drawBreeze(ctx, camera, map, now) {
  const z = camera.zoom;
  const step = 96;
  const x0 = Math.floor(camera.x / step), y0 = Math.floor(camera.y / step);
  const x1 = Math.ceil((camera.x + camera.viewW/z) / step);
  const y1 = Math.ceil((camera.y + camera.viewH/z) / step);
  const alpha = crowd(camera, step, 72);
  if (!alpha) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const hash = Math.imul(Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801), 2654435761) >>> 0;
    const phase = now * .00125 + (hash & 255);
    const a = Math.sin(phase);
    if (a < .24) continue;
    const x = i * step + (hash >> 10 & 63) + 12, y = j * step + (hash >> 18 & 63) + 12;
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) continue;
    const t = y * map.width + x, u = (x-camera.x)*z, v = (y-camera.y)*z;
    const len = (a-.24) * 9;
    if (!map.isLand(t)) {
      const left = u + Math.cos(phase)*5;
      ctx.moveTo(left-len, v);
      ctx.lineTo(left+len, v);
      ctx.moveTo(left+2,v+3);
      ctx.lineTo(left+2+len,v+3);
    } else if (map.soil?.[t] === SOIL.GRASS) {
      const sx = u + Math.cos(phase)*10, sy = v - a*6;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx+len*.35, sy-1);
    }
  }
  ctx.strokeStyle = 'rgba(217,254,255,.44)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
}
