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

/** Los edificios que pueden estorbar a menos de `reach` casillas de (cx, cy): [x, y, distancia², …]. */
function blockers(game, cx, cy, reach, D) {
  const map = game.map;
  const near = [];
  const r2 = (reach + D) * (reach + D);
  for (const b of game.buildings) {
    const bx = map.x(b.tile);
    const by = map.y(b.tile);
    if ((bx - cx) ** 2 + (by - cy) ** 2 >= r2) continue;
    // La capital solo aparta lo justo: alrededor de ella es donde se construye
    const d = b.kind === 'capital' ? Math.min(D, CONFIG.capitalClearance) : D;
    near.push(bx, by, d * d);
  }
  return near;
}

/** ¿Cabe un edificio nuevo en (x, y)? Casilla propia (costa si hace falta), lejos de lo que hay y de lo ya elegido. */
function fits(c, x, y) {
  if (x < 0 || y < 0 || x >= c.w || y >= c.h) return false;
  const t = y * c.w + x;
  if (c.owner[t] !== c.pid || (c.coastal && !c.coastal[t])) return false;
  for (let k = 0; k < c.picked.length; k += 2) {
    const dx = c.picked[k] - x;
    const dy = c.picked[k + 1] - y;
    if (dx * dx + dy * dy < c.D2) return false;
  }
  for (let k = 0; k < c.near.length; k += 3) {
    const dx = c.near[k] - x;
    const dy = c.near[k + 1] - y;
    if (dx * dx + dy * dy < c.near[k + 2]) return false;
  }
  return true;
}

function context(game, p, def, near, D) {
  const map = game.map;
  return { owner: game.owner, pid: p.id, coastal: def.coastal ? map.coastal : null, w: map.width, h: map.height, near, picked: [], D2: D * D };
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
  const c = context(game, p, def, blockers(game, x0, y0, SPREAD_R, D), D);
  const off = offsets();
  for (let i = 0; i < off.length && out.length < want; i += 2) {
    const x = x0 + off[i];
    const y = y0 + off[i + 1];
    if (!fits(c, x, y)) continue;
    c.picked.push(x, y);
    out.push(y * c.w + x);
  }
  return out;
}

/** Cuánto se aparta, como mucho, un edificio de su punto de la línea para encontrar hueco (casillas). */
export const LINE_SNAP = 2 * RES;

/**
 * Reparte hasta `count` edificios de `kind` en línea, de la casilla `a` a la
 * `b` (pensado para los puestos defensivos a lo largo de una frontera): a
 * distancias iguales, y nunca más juntos de lo que deja el juego, así que en
 * una línea corta caben menos. Cada uno va a la casilla propia libre más
 * cercana a su punto (a LINE_SNAP como mucho); el punto sin hueco se salta.
 */
export function lineSites(game, p, kind, a, b, count) {
  const def = BUILDINGS[kind];
  const map = game.map;
  const out = [];
  if (!def || !batchable(kind) || !p) return out;
  for (const t of [a, b]) if (!Number.isInteger(t) || t < 0 || t >= map.size) return out;
  const ax = map.x(a);
  const ay = map.y(a);
  const bx = map.x(b);
  const by = map.y(b);
  const len = Math.hypot(bx - ax, by - ay);
  const D = Math.max(CONFIG.buildingMinDist, 3 * RES);
  // Tantos como quepan a la distancia mínima (un margen para no rozarla al redondear)
  const n = Math.max(1, Math.min(batchCount(count), Math.floor(len / (D + 1)) + 1));
  const c = context(game, p, def, blockers(game, (ax + bx) / 2, (ay + by) / 2, len / 2 + LINE_SNAP, D), D);
  const off = offsets();
  const snap2 = LINE_SNAP * LINE_SNAP;
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0 : i / (n - 1);
    const x0 = Math.round(ax + (bx - ax) * f);
    const y0 = Math.round(ay + (by - ay) * f);
    for (let k = 0; k < off.length; k += 2) {
      const dx = off[k];
      const dy = off[k + 1];
      if (dx * dx + dy * dy > snap2) break;
      if (!fits(c, x0 + dx, y0 + dy)) continue;
      c.picked.push(x0 + dx, y0 + dy);
      out.push((y0 + dy) * c.w + x0 + dx);
      break;
    }
  }
  return out;
}
