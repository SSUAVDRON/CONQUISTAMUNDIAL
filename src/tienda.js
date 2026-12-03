// La tienda (doc-2.5): todos los objetos de aspecto que se pueden comprar,
// con su precio (del catálogo, por categoría y rareza) y su rareza. Solo
// datos: la usan la economía (comprar), la interfaz (Tienda y Arsenal) y el
// generador de api/economia.json (precios que comprueba el servidor).
import { BANNERS, FRAMES, NAME_COLORS, PATTERNS, SHAPES, SYMBOLS, TITLES, itemKey } from './profile.js';
import { BOMB_SKINS, BUILDING_SKINS, SHIP_SKINS, rarityOf } from './skins.js';
import { EMOJI_ITEMS } from './emojis.js';
import { COFRES, COFRES_VENTA, IMPULSOS, PRECIOS, PRECIOS_OBJETO, TIENDA_DIA } from './catalogo.js';
import { hashString } from './rng.js';

/** Categorías de la tienda, en el orden en que se muestran. */
export const CATEGORIAS_TIENDA = [
  { id: 'emoji', nombre: 'Emojis', lista: EMOJI_ITEMS },
  { id: 'forma', nombre: 'Formas de emblema', lista: SHAPES },
  { id: 'simbolo', nombre: 'Símbolos', lista: SYMBOLS },
  { id: 'marco', nombre: 'Marcos', lista: FRAMES },
  { id: 'estandarte', nombre: 'Estandartes', lista: BANNERS },
  { id: 'color', nombre: 'Colores de nombre', lista: NAME_COLORS },
  { id: 'titulo', nombre: 'Títulos', lista: TITLES },
  { id: 'patron', nombre: 'Patrones de territorio', lista: PATTERNS },
  { id: 'edificios', nombre: 'Aspecto de edificios', lista: BUILDING_SKINS },
  { id: 'barcos', nombre: 'Aspecto de barcos', lista: SHIP_SKINS },
  { id: 'bombas', nombre: 'Aspecto de bombas', lista: BOMB_SKINS },
];

/** ¿Se vende en la tienda? (los de nivel o de gesta se ganan, no se compran) */
export function seVende(item) {
  return !!(item && item.unlock && item.unlock.price);
}

/** Precio en monedas de un objeto de la tienda (0 si no se vende). */
export function precioDe(item) {
  if (!seVende(item)) return 0;
  const key = itemKey(item);
  if (Object.hasOwn(PRECIOS_OBJETO, key)) return PRECIOS_OBJETO[key];
  const tabla = PRECIOS[item.cat];
  const r = rarityOf(item).id;
  return (tabla && tabla[r]) || item.unlock.price;
}

/** Todo lo que se vende: { key, cat, item, precio, rareza }. */
export function catalogoTienda() {
  const out = [];
  for (const c of CATEGORIAS_TIENDA) {
    for (const item of c.lista) {
      if (!seVende(item)) continue;
      out.push({ key: itemKey(item), cat: c.id, item, precio: precioDe(item), rareza: rarityOf(item).id });
    }
  }
  return out;
}

/** ¿Solo sale en cofres? (no se vende: hay que tener suerte) */
export function soloCofre(item) {
  return !!(item && item.unlock && item.unlock.chest);
}

/** Lo que solo sale en cofres: { key, cat, item, precio: 0, rareza }. */
export function catalogoCofres() {
  const out = [];
  for (const c of CATEGORIAS_TIENDA) {
    for (const item of c.lista) if (soloCofre(item)) out.push({ key: itemKey(item), cat: c.id, item, precio: 0, rareza: rarityOf(item).id });
  }
  return out;
}

/** Lo que puede salir en un cofre: lo que se vende y lo que solo sale en cofres. */
export function poolCofres() {
  return [...catalogoTienda(), ...catalogoCofres()];
}

/** Nombres de los cofres en los que puede salir algo de esa rareza. */
export function cofresCon(rareza) {
  return Object.values(COFRES).filter((c) => (c.probabilidades[rareza] || 0) > 0).map((c) => c.nombre);
}

/** «cualquier cofre» o «el Cofre de comandante y el Cofre de temporada». */
export function cofresTexto(rareza) {
  const n = cofresCon(rareza);
  if (n.length === Object.keys(COFRES).length) return 'cualquier cofre';
  const l = n.map((x) => `el ${x}`);
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] || 'cofres';
}

/** Objeto por su clave («marco:laurel»), o null. */
export function objetoPorClave(key) {
  const i = String(key || '').indexOf(':');
  if (i < 0) return null;
  const cat = key.slice(0, i);
  const id = key.slice(i + 1);
  const c = CATEGORIAS_TIENDA.find((x) => x.id === cat);
  return (c && c.lista.find((it) => it.id === id)) || null;
}

/** Precio de cada cosa que se compra con monedas (objetos e impulsos), por su clave. */
export function preciosTienda() {
  const out = {};
  for (const e of catalogoTienda()) out[e.key] = e.precio;
  for (const imp of IMPULSOS) out[`impulso:${imp.id}`] = imp.precio;
  for (const [tipo, precio] of Object.entries(COFRES_VENTA)) out[`cofre:${tipo}`] = precio;
  return out;
}

/** Claves de todos los objetos que existen (se puedan comprar o no). */
export function objetosConocidos() {
  const out = [];
  for (const c of CATEGORIAS_TIENDA) for (const item of c.lista) out.push(itemKey(item));
  return out;
}

// ------------------------------------------------------- la tienda del día

const DIA = 86400000;

/** Día de la tienda en la hora `t` (cambia a la misma hora para todos). */
export const diaTienda = (t) => Math.floor((t + TIENDA_DIA.desfaseMs) / DIA);
/** Cuándo empieza (en ms) la tienda del día `dia`. */
export const inicioDiaTienda = (dia) => dia * DIA - TIENDA_DIA.desfaseMs;

/**
 * Número de 32 bits de un texto: FNV-1a y la mezcla final de MurmurHash3.
 * api/progreso.php (semilla_tienda) hace exactamente lo mismo.
 */
export function semillaTienda(texto) {
  let h = hashString(texto);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Precio con un `pct` % de descuento, redondeado a la decena (en enteros, como el servidor). */
export const rebaja = (precio, pct) => Math.floor((precio * (100 - pct) + 500) / 1000) * 10;

let _reglas = null;
let _precios = null;

/**
 * De dónde sale cada oferta y cada hueco de la tienda del día: listas de
 * claves en un orden fijo (el del catálogo). Las de las ofertas van también
 * en api/economia.json, para que el servidor elija lo mismo.
 */
export function reglasTienda() {
  if (_reglas) return _reglas;
  const cat = catalogoTienda();
  const de = (rarezas) => cat.filter((e) => rarezas.includes(e.rareza)).map((e) => e.key);
  _reglas = {
    desfaseMs: TIENDA_DIA.desfaseMs,
    ofertas: TIENDA_DIA.ofertas.map((o) => ({ lista: o.cofres ? o.cofres.map((c) => `cofre:${c}`) : de(o.rarezas), descuentos: [...o.descuentos] })),
    enVenta: TIENDA_DIA.enVenta.map((r) => de(r)),
  };
  return _reglas;
}

/** Una clave de `lista` (la de la semilla o, si ya ha salido, la siguiente libre). */
function elegir(lista, semilla, usados) {
  if (!lista.length) return null;
  const i = semillaTienda(semilla) % lista.length;
  for (let k = 0; k < lista.length; k++) {
    const key = lista[(i + k) % lista.length];
    if (!usados.has(key)) return key;
  }
  return null;
}

const _dias = new Map();

/**
 * La tienda del día `dia`: { dia, inicio, fin, ofertas, enVenta }.
 * - ofertas: [{ slot, key: 'oferta:<dia>:<slot>', objeto, base, descuento, precio }]
 *   (se compran con su `key`, una vez cada una).
 * - enVenta: claves de los objetos que se pueden comprar hoy a su precio.
 * Primero las ofertas y luego lo demás, sin repetir nada.
 */
export function tiendaDelDia(dia) {
  if (_dias.has(dia)) return _dias.get(dia);
  const R = reglasTienda();
  if (!_precios) _precios = preciosTienda();
  const usados = new Set();
  const ofertas = [];
  R.ofertas.forEach((o, slot) => {
    const objeto = elegir(o.lista, `tienda:${dia}:o${slot}`, usados);
    if (!objeto) return;
    usados.add(objeto);
    const descuento = o.descuentos[semillaTienda(`tienda:${dia}:o${slot}:d`) % o.descuentos.length];
    const base = _precios[objeto] || 0;
    ofertas.push({ slot, key: `oferta:${dia}:${slot}`, objeto, base, descuento, precio: rebaja(base, descuento) });
  });
  const enVenta = [];
  R.enVenta.forEach((lista, slot) => {
    const key = elegir(lista, `tienda:${dia}:v${slot}`, usados);
    if (!key) return;
    usados.add(key);
    enVenta.push(key);
  });
  const out = { dia, inicio: inicioDiaTienda(dia), fin: inicioDiaTienda(dia + 1), ofertas, enVenta };
  if (_dias.size > 8) _dias.clear();
  _dias.set(dia, out);
  return out;
}

/** La oferta de su clave («oferta:<dia>:<slot>»), o null. */
export function ofertaDe(key) {
  const m = /^oferta:(\d{1,7}):(\d{1,2})$/.exec(String(key || ''));
  if (!m) return null;
  return tiendaDelDia(Number(m[1])).ofertas.find((o) => o.slot === Number(m[2])) || null;
}

/**
 * ¿Se puede comprar hoy (en la hora `t`) el objeto `key`? En una oferta, con
 * su descuento; si no, a su precio si está en lo de hoy. → { key (la clave
 * con la que se compra), precio, oferta? } o null.
 */
export function ventaHoy(key, t) {
  const hoy = tiendaDelDia(diaTienda(t));
  const o = hoy.ofertas.find((x) => x.objeto === key);
  if (o) return { key: o.key, precio: o.precio, oferta: o };
  if (!hoy.enVenta.includes(key)) return null;
  const item = objetoPorClave(key);
  return item ? { key, precio: precioDe(item) } : null;
}
