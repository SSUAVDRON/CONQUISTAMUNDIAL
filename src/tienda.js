// La tienda (doc-2.5): todos los objetos de aspecto que se pueden comprar,
// con su precio (del catálogo, por categoría y rareza) y su rareza. Solo
// datos: la usan la economía (comprar), la interfaz (Tienda y Arsenal) y el
// generador de api/economia.json (precios que comprueba el servidor).
import { BANNERS, FRAMES, NAME_COLORS, PATTERNS, SHAPES, SYMBOLS, TITLES, itemKey } from './profile.js';
import { BOMB_SKINS, BUILDING_SKINS, SHIP_SKINS, rarityOf } from './skins.js';
import { EMOJI_ITEMS } from './emojis.js';
import { COFRES, COFRES_VENTA, IMPULSOS, PRECIOS, PRECIOS_OBJETO } from './catalogo.js';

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
