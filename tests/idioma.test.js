// Idiomas (plan 4.1): los textos nuevos nacen en español y en inglés. Aquí se
// comprueba que las dos tablas dicen lo mismo, que lo que pide el código
// existe y que no se añaden textos fijos en español fuera de las tablas.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fecha, frase, frases, idioma, idiomaInicial, numero, ponIdioma, traduceDom } from '../src/idioma.js';
import { ES } from '../src/textos-es.js';
import { EN } from '../src/textos-en.js';
import { contarFijos } from '../herramientas/textos.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const lee = (...p) => readFileSync(join(ROOT, ...p), 'utf8');
const fuentes = readdirSync(join(ROOT, 'src')).filter((f) => f.endsWith('.js') && !/^(arte-|textos-|mapas-reales|rios|banderas)/.test(f));
/** Las formas de un texto: una, las del plural o las de una lista. */
const formas = (v) => (typeof v === 'string' ? [v] : Object.values(v));
const huecos = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();

afterEach(() => ponIdioma('es'));

test('un texto sale en el idioma elegido, con sus datos en su sitio', () => {
  const tablas = { es: { a: 'Hola, {quien}. {quien}: {n}' }, en: { a: 'Hi, {quien}. {n}' } };
  assert.equal(idioma(), 'es');
  assert.equal(frase('a', { quien: 'Eva', n: 3 }, tablas), 'Hola, Eva. Eva: 3');
  ponIdioma('en');
  assert.equal(frase('a', { quien: 'Eva', n: 3 }, tablas), 'Hi, Eva. 3');
  assert.equal(frase('a', {}, tablas), 'Hi, {quien}. {n}', 'lo que falta se ve, no sale «undefined»');
});

test('singular y plural, según el número', () => {
  const tablas = { es: { x: { one: '{n} ciudad', other: '{n} ciudades' } }, en: { x: { one: '{n} city', other: '{n} cities' } } };
  assert.deepEqual([0, 1, 2].map((n) => frase('x', { n }, tablas)), ['0 ciudades', '1 ciudad', '2 ciudades']);
  ponIdioma('en');
  assert.deepEqual([0, 1, 2].map((n) => frase('x', { n }, tablas)), ['0 cities', '1 city', '2 cities']);
});

test('si falta en inglés sale en español, y si no existe, la clave', () => {
  ponIdioma('en');
  assert.equal(frase('a', null, { es: { a: 'Hola' }, en: {} }), 'Hola');
  assert.equal(frase('no.existe', null, { es: {}, en: {} }), 'no.existe');
  assert.deepEqual(frases('no.existe'), []);
});

test('un idioma que no hay no cambia nada', () => {
  assert.equal(ponIdioma('xx'), 'es');
  assert.equal(ponIdioma('en'), 'en');
  assert.equal(ponIdioma('constructor'), 'en');
});

test('números y fechas, como se escriben en cada idioma', () => {
  assert.equal(numero(12345.6), '12.345,6');
  assert.match(fecha(Date.UTC(2026, 11, 22, 12), { day: 'numeric', month: 'long', timeZone: 'UTC' }), /^22 de diciembre$/);
  ponIdioma('en');
  assert.equal(numero(12345.6), '12,345.6');
  assert.match(fecha(Date.UTC(2026, 11, 22, 12), { day: 'numeric', month: 'long', timeZone: 'UTC' }), /^December 22$/);
});

test('de momento se abre en español; el inglés, solo si se pide', () => {
  const storage = (v) => ({ getItem: () => v });
  assert.equal(idiomaInicial({ busca: '', storage: storage(null) }), 'es');
  assert.equal(idiomaInicial({ busca: '?idioma=en', storage: storage(null) }), 'en');
  assert.equal(idiomaInicial({ busca: '?idioma=xx', storage: storage('en') }), 'en');
  assert.equal(idiomaInicial({ busca: '', storage: storage('klingon') }), 'es');
  assert.equal(idiomaInicial({ busca: '', storage: null }), 'es');
});

test('los textos de la página se traducen por su marca: el contenido y los atributos', () => {
  const nodo = (marcas) => ({ marcas, textContent: 'x', attrs: {}, getAttributeNames: () => Object.keys(marcas), getAttribute: (k) => marcas[k], setAttribute(k, v) { this.attrs[k] = v; } });
  const a = nodo({ class: 'c', 'data-t': 'boton.recargar' });
  const b = nodo({ 'data-t-aria-label': 'boton.recargar', 'data-t-title': 'boton.cancelar' });
  const raiz = { querySelectorAll: () => [a, b] };
  ponIdioma('en');
  traduceDom(raiz);
  assert.equal(a.textContent, EN['boton.recargar']);
  assert.deepEqual(b.attrs, { 'aria-label': EN['boton.recargar'], title: EN['boton.cancelar'] });
  assert.equal(b.textContent, 'x');
});

test('español e inglés tienen los mismos textos, las mismas formas y los mismos datos', () => {
  assert.deepEqual(Object.keys(EN).sort(), Object.keys(ES).sort());
  for (const k of Object.keys(ES)) {
    const [a, b] = [ES[k], EN[k]];
    assert.equal(Array.isArray(a), Array.isArray(b), k);
    assert.deepEqual(typeof a === 'string' ? '' : Object.keys(a), typeof b === 'string' ? '' : Object.keys(b), k);
    formas(a).forEach((s, i) => {
      assert.ok(s.trim() && formas(b)[i].trim(), `${k} está vacío`);
      assert.equal(huecos(s), huecos(formas(b)[i]), `${k}: datos distintos`);
    });
  }
});

test('en inglés no queda nada en español', () => {
  const rastro = /[ñ¿¡áéíóúü«»]|\b(el|la|los|las|una?|del|que|para|con|tus?|por|más|partida|mapa|jugar)\b/i;
  for (const [k, v] of Object.entries(EN)) for (const s of formas(v)) assert.ok(!rastro.test(s), `${k}: ${s}`);
});

test('todo lo que pide el código está en las tablas, y no sobra nada', () => {
  const usadas = new Set();
  for (const f of fuentes) if (f !== 'idioma.js') for (const m of lee('src', f).matchAll(/\b(?:frase|frases)\('([a-z][\w.-]*)'/g)) usadas.add(m[1]);
  const html = lee('index.html');
  for (const m of html.matchAll(/\sdata-t(?:-[a-z-]+)?="([^"]+)"/g)) usadas.add(m[1]);
  assert.ok(usadas.size > 10);
  assert.deepEqual([...usadas].filter((k) => !(k in ES)), [], 'piden un texto que no existe');
  assert.deepEqual(Object.keys(ES).filter((k) => !usadas.has(k)), [], 'textos que no usa nadie');
});

test('ningún módulo que pide frases llama «frase» a otra cosa', () => {
  for (const f of fuentes) {
    const js = lee('src', f);
    if (f === 'idioma.js' || !/import \{[^}]*\bfrases?\b[^}]*\} from '\.\/idioma\.js'/.test(js)) continue;
    assert.ok(!/\b(const|let|var)\s+frases?\b|\bfrases?\s*=>|\(([^()]*,\s*)?frases?\s*[,)]\s*(=>|\{)/.test(js), f);
  }
});

test('lo escrito en la página es lo mismo que dice la tabla en español', () => {
  const html = lee('index.html');
  let vistos = 0;
  for (const m of html.matchAll(/<(\w+)([^>]*?)\sdata-t="([^"]+)"([^>]*)>([^<]*)</g)) {
    assert.equal(m[5].trim(), ES[m[3]], m[3]);
    vistos++;
  }
  for (const [etiqueta] of html.matchAll(/<\w+[^>]*\sdata-t-[^>]*>/g)) for (const m of etiqueta.matchAll(/\sdata-t-([a-z-]+)="([^"]+)"/g)) {
    assert.equal(etiqueta.match(new RegExp(`\\s${m[1]}="([^"]*)"`))?.[1], ES[m[2]], m[2]);
    vistos++;
  }
  assert.equal(vistos, [...html.matchAll(/\sdata-t(?:-[a-z-]+)?="/g)].length, 'una marca está en un elemento con más cosas dentro');
});

test('no se añaden textos fijos en español: los nuevos van a las tablas', async () => {
  const antes = JSON.parse(lee('tests', 'textos-fijos.json'));
  const ahora = await contarFijos();
  const suben = Object.entries(ahora).filter(([f, n]) => n > (antes[f] || 0)).map(([f, n]) => `${f}: ${antes[f] || 0} → ${n}`);
  assert.deepEqual(suben, [], 'pásalos a textos-es.js y textos-en.js y pídelos con frase()');
});
