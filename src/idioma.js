// Idiomas (plan 4.1). Los textos están en textos-es.js y textos-en.js, con las
// mismas claves, y se piden con frase('clave', { datos }). Lo escrito en index.html
// lleva su clave en data-t (el contenido) o data-t-<atributo>.
//
// De momento el juego se abre en español: casi todo lo de antes sigue fijo en
// el código (`node herramientas/textos.js` dice cuánto). Con ?idioma=en se ve
// lo que ya está pasado. Elegirlo en Ajustes y detectarlo llegan cuando esté
// todo (4.3).
//
// frase() devuelve texto, no HTML: si va a innerHTML, los datos que escriba un
// jugador se escapan antes, como siempre. (No se llama t: medio juego llama t a
// una casilla.)
import { almacen } from './almacen.js';
import { ES } from './textos-es.js';
import { EN } from './textos-en.js';

const TABLAS = { es: ES, en: EN };
const REGION = { es: 'es-ES', en: 'en-US' };
const KEY = 'trinchera.idioma';
const hay = (id) => Object.hasOwn(TABLAS, id);

let actual = 'es';
let plural = new Intl.PluralRules('es');

/** El idioma en uso: 'es' o 'en'. */
export function idioma() {
  return actual;
}

/** Cambia de idioma (uno que no hay no cambia nada). Devuelve el que queda. */
export function ponIdioma(id) {
  if (hay(id)) {
    actual = id;
    plural = new Intl.PluralRules(id);
    if (typeof document !== 'undefined') document.documentElement.lang = id;
  }
  return actual;
}

/** Con qué idioma se abre: ?idioma=, el guardado o español. */
export function idiomaInicial({ busca = typeof location !== 'undefined' ? location.search : '', storage = almacen() } = {}) {
  const pedido = new URLSearchParams(busca).get('idioma');
  if (hay(pedido)) return pedido;
  try {
    const guardado = storage?.getItem(KEY);
    if (hay(guardado)) return guardado;
  } catch {
    /* sin almacenamiento: el de siempre */
  }
  return 'es';
}

/** Lo que dice la tabla del idioma en uso; si le falta, la española. */
const busca = (clave, tablas) => tablas[actual]?.[clave] ?? tablas.es[clave];

/**
 * El texto de `clave` con sus {datos}. Si depende de un número, la tabla lleva
 * { one, other } y elige `datos.n`. Una clave que no existe se devuelve tal cual.
 */
export function frase(clave, datos = null, tablas = TABLAS) {
  let s = busca(clave, tablas);
  if (s && typeof s === 'object') s = s[plural.select(Number(datos?.n))] ?? s.other;
  if (typeof s !== 'string') return clave;
  return datos ? s.replace(/\{(\w+)\}/g, (hueco, k) => (Object.hasOwn(datos, k) ? String(datos[k]) : hueco)) : s;
}

/** Una lista de textos (los consejos). */
export function frases(clave, tablas = TABLAS) {
  const l = busca(clave, tablas);
  return Array.isArray(l) ? l : [];
}

/** Un número como se escribe en el idioma (12.345,6 o 12,345.6). */
export function numero(v, opciones) {
  return Number(v).toLocaleString(REGION[actual], { useGrouping: 'always', ...opciones });
}

/** Una fecha en el idioma (`opciones`: las de Intl.DateTimeFormat). */
export function fecha(v, opciones) {
  return new Date(v).toLocaleString(REGION[actual], opciones);
}

/** Pone en el idioma los textos marcados de la página (data-t y data-t-<atributo>). */
export function traduceDom(raiz) {
  for (const el of raiz.querySelectorAll('*')) {
    for (const a of el.getAttributeNames()) {
      if (a === 'data-t') el.textContent = frase(el.getAttribute(a));
      else if (a.startsWith('data-t-')) el.setAttribute(a.slice(7), frase(el.getAttribute(a)));
    }
  }
}

// Al cargar el módulo, no más tarde: hay textos que se piden al importar los demás
if (typeof document !== 'undefined') ponIdioma(idiomaInicial());
