// Construir y mejorar en lote (documento de gameplay, P0).
//
// Aquí está lo que es puro: cuántas unidades da el oro (recorriendo la
// escalera de precios, que sube con cada edificio y cada nivel) y dónde se
// reparten alrededor del punto tocado. La vista previa y el motor usan la
// misma cuenta de precios; el motor, además, vuelve a comprobar cada casilla
// cuando le llega la orden (src/game.js, `buildBatch` y `upgradeBatch`).
//
// Solo edificios: las unidades (buques y bombas) se siguen comprando de una
// en una, y el silo también (las bombas no deben hacerse más decisivas).

import { BUILDINGS, CONFIG, RES } from './config.js';

/** Tope de un lote: cabe de sobra en un mensaje de la red. */
export const BATCH_MAX = 25;
/** Cantidades que se ofrecen (además de «Máx»). */
export const BATCH_SIZES = [1, 5, 10, 25];
/** Lo que se puede construir o mejorar en lote. */
export const BATCH_KINDS = ['city', 'port', 'factory', 'fort', 'sam'];

/** Cómo se llaman en el resumen del lote: uno y varios. */
export const BATCH_NAMES = {
  city: ['ciudad', 'ciudades'],
  port: ['puerto', 'puertos'],
  factory: ['fábrica', 'fábricas'],
  fort: ['puesto', 'puestos'],
  sam: ['antimisiles', 'antimisiles'],
};

export function batchable(kind) {
  return BATCH_KINDS.includes(kind);
}

/** La cantidad elegida, como número: «max» es el tope; lo demás, de 1 a BATCH_MAX. */
export function batchCount(n) {
  if (n === 'max') return BATCH_MAX;
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.max(1, Math.min(BATCH_MAX, v)) : 1;
}

/**
 * Recorre la escalera de precios `count` veces sin tocar nada del jugador.
 * `owned` son sus contadores (edificios y niveles) y `price(owned)` el precio
 * del siguiente con esos contadores. Devuelve cuántas unidades da el oro, lo
 * que cuesta cada una, el total y el oro que queda; `next` es lo que costaría
 * la siguiente (para decir cuánto falta).
 */
export function planBatch({ kind, count, gold, owned, price }) {
  const n = { ...owned };
  const want = batchCount(count);
  const prices = [];
  let total = 0;
  let left = Number.isFinite(gold) ? Math.max(0, gold) : 0;
  let next = price(n);
  while (prices.length < want) {
    if (!Number.isFinite(next) || next < 0 || left < next) break;
    prices.push(next);
    total += next;
    left -= next;
    n[kind] = (n[kind] || 0) + 1;
    next = price(n);
  }
  return { want, units: prices.length, prices, total, left, next };
}

/** Hasta dónde se busca sitio alrededor del punto tocado (casillas). */
export const SPREAD_R = 24 * RES;

let OFFSETS = null;
/** Desplazamientos (dx, dy) hasta SPREAD_R, del más cercano al más lejano (a igual distancia, por filas). */
function offsets() {
  if (OFFSETS) return OFFSETS;
  const R = SPREAD_R;
  const list = [];
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const d = dx * dx + dy * dy;
      if (d <= R * R) list.push([d, dy, dx]);
    }
  }
  list.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  OFFSETS = new Int16Array(list.length * 2);
  for (let i = 0; i < list.length; i++) {
    OFFSETS[i * 2] = list[i][2];
    OFFSETS[i * 2 + 1] = list[i][1];
  }
  return OFFSETS;
}

/**
 * Reparte hasta `count` edificios nuevos de `kind` alrededor de `tile`: las
 * casillas propias más cercanas donde caben (en la costa los puertos), a la
 * distancia que pide el juego de cualquier edificio y entre sí. Determinista:
 * el mismo estado y el mismo toque dan la misma lista. No mira el oro ni los
 * desbloqueos (eso lo dice `game.batchReason` y el plan de precios).
 */
export function spreadSites(game, p, kind, tile, count) {
  const def = BUILDINGS[kind];
  const map = game.map;
  const want = batchCount(count);
  const out = [];
  if (!def || !batchable(kind) || !p || !Number.isInteger(tile) || tile < 0 || tile >= map.size) return out;
  const x0 = map.x(tile);
  const y0 = map.y(tile);
  const D = Math.max(CONFIG.buildingMinDist, 3 * RES);
  // Solo los edificios que pueden estorbar: los que quedan a tiro de la búsqueda
  const reach = (SPREAD_R + D) * (SPREAD_R + D);
  const near = [];
  for (const b of game.buildings) {
    const bx = map.x(b.tile);
    const by = map.y(b.tile);
    if ((bx - x0) ** 2 + (by - y0) ** 2 >= reach) continue;
    // La capital solo aparta lo justo: alrededor de ella es donde se construye
    const d = b.kind === 'capital' ? Math.min(D, CONFIG.capitalClearance) : D;
    near.push(bx, by, d * d);
  }
  const owner = game.owner;
  const coastal = def.coastal ? map.coastal : null;
  const off = offsets();
  const w = map.width;
  const h = map.height;
  const D2 = D * D;
  const picked = [];
  scan: for (let i = 0; i < off.length && out.length < want; i += 2) {
    const x = x0 + off[i];
    const y = y0 + off[i + 1];
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const t = y * w + x;
    if (owner[t] !== p.id || (coastal && !coastal[t])) continue;
    for (let k = 0; k < picked.length; k += 2) {
      const dx = picked[k] - x;
      const dy = picked[k + 1] - y;
      if (dx * dx + dy * dy < D2) continue scan;
    }
    for (let k = 0; k < near.length; k += 3) {
      const dx = near[k] - x;
      const dy = near[k + 1] - y;
      if (dx * dx + dy * dy < near[k + 2]) continue scan;
    }
    picked.push(x, y);
    out.push(t);
  }
  return out;
}
