// Navegadores de hace unos años: lo que les falta y se puede suplir, se suple;
// si no pueden con el juego, se dice claro en vez de dejar la carga parada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { suplir } from '../src/compat.js';
import { respaldoColor } from '../herramientas/respaldo-css.js';

test('sin Object.hasOwn (Safari 15, Chrome 92) se pone uno que hace lo mismo', () => {
  const g = { Object: { prototype: Object.prototype } };
  suplir(g);
  assert.equal(g.Object.hasOwn({ a: 1 }, 'a'), true);
  assert.equal(g.Object.hasOwn({ a: 1 }, 'toString'), false);
});

test('sin roundRect (Safari 15, Firefox 111) se dibuja con arcos, dentro del rectángulo', () => {
  class Ctx {
    constructor() { this.pasos = []; }
    moveTo(...a) { this.pasos.push(['m', ...a]); }
    lineTo(...a) { this.pasos.push(['l', ...a]); }
    arcTo(...a) { this.pasos.push(['a', ...a]); }
    closePath() { this.pasos.push(['z']); }
  }
  const g = { Object, CanvasRenderingContext2D: Ctx };
  suplir(g);
  const c = new Ctx();
  c.roundRect(10, 20, 100, 40, 8);
  assert.equal(c.pasos.filter((p) => p[0] === 'a').length, 4);
  assert.deepEqual(c.pasos.at(-1), ['z']);
  // El radio nunca pasa de la mitad del lado (como el de verdad), y admite la lista de radios
  c.pasos = [];
  c.roundRect(0, 0, 20, 10, [99]);
  assert.ok(c.pasos.filter((p) => p[0] === 'a').every((p) => p[5] === 5));
  c.pasos = [];
  c.roundRect(0, 0, 100, 100, [1, 2, 3, 4]);
  assert.deepEqual(c.pasos.filter((p) => p[0] === 'a').map((p) => p[5]), [2, 3, 4, 1]);
  c.pasos = [];
  c.roundRect(0, 0, 100, 100, [6, 0]);
  assert.deepEqual(c.pasos.filter((p) => p[0] === 'a').map((p) => p[5]), [0, 6, 0, 6]);
});

test('si el navegador ya lo trae, no se toca', () => {
  const propio = () => {};
  class Ctx {}
  Ctx.prototype.roundRect = propio;
  suplir({ Object, CanvasRenderingContext2D: Ctx });
  assert.equal(Ctx.prototype.roundRect, propio);
});

test('colores mezclados: el empaquetado añade un respaldo para quien no los entiende', () => {
  const css = [
    '.a { color: red; border-color: color-mix(in srgb, var(--rar) 55%, transparent); }',
    '.b { background: linear-gradient(color-mix(in srgb, var(--c1, #fff) 8%, transparent), #123) , var(--x); }',
    '@media (max-width: 600px) { .c { color: color-mix(in srgb, var(--rar) 30%, #fff); padding: 0; } }',
    '.d { color: blue; }',
  ].join('\n');
  const extra = respaldoColor(css);
  assert.match(extra, /^@supports not \(color: color-mix\(in srgb, red, red\)\) \{/);
  assert.ok(extra.includes('.a{border-color:var(--rar)}'), extra);
  assert.ok(extra.includes('.b{background:linear-gradient(transparent, #123) , var(--x)}'), extra);
  assert.ok(extra.includes('@media (max-width: 600px){.c{color:#fff}}'), extra);
  assert.ok(!extra.includes('.d') && !extra.includes('padding'));
});

test('colores mezclados: en la hoja del juego no queda ninguno sin respaldo', () => {
  const css = readFileSync('css/estilo.css', 'utf8');
  const extra = respaldoColor(css);
  const mezclas = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/[{;\s][\w-]+\s*:[^;{}]*color-mix\(/g).length;
  assert.equal(extra.slice(extra.indexOf('{')).match(/color-mix/g), null);
  assert.ok(mezclas > 60 && (extra.match(/[{;][\w-]+:/g) || []).length >= mezclas, `${mezclas} mezclas`);
});

/** El aviso de la página (script clásico de index.html) en un navegador dado. */
function aviso(globales) {
  const html = readFileSync('index.html', 'utf8');
  const [, src] = /<script id="comprobar-navegador">([\s\S]*?)<\/script>/.exec(html) || [];
  assert.ok(src, 'falta el script de comprobación');
  assert.doesNotMatch(src.replace(/'[^'\n]*'|\/\/.*/g, ''), /=>|\bconst\b|\blet\b|`|\?\./, 'tiene que entenderlo un navegador antiguo');
  const caja = { hidden: true, className: '' };
  const relojes = [];
  const document = { getElementById: (id) => (id === 'navegador-viejo' ? caja : null), body: { className: 'arrancando' }, documentElement: { className: '' } };
  const window = { document, setTimeout: (fn, ms) => relojes.push([fn, ms]), ...globales };
  window.window = window;
  vm.runInNewContext(src, window);
  return { caja, relojes, document };
}
const MODERNO = { PointerEvent: class {}, ResizeObserver: class {}, Promise: { allSettled() {} }, crypto: { getRandomValues() {}, subtle: {} }, fetch() {}, AbortController: class {} };

test('un navegador al día no ve ningún aviso', () => {
  assert.equal(aviso(MODERNO).caja.hidden, true);
});

test('un navegador que no puede con el juego ve el aviso en vez de la carga parada', () => {
  assert.equal(aviso({ ...MODERNO, PointerEvent: undefined }).caja.hidden, false);
  assert.equal(aviso({ ...MODERNO, ResizeObserver: undefined }).caja.hidden, false);
  // (y si no entiende la sintaxis: `new Function` lanza)
  assert.equal(aviso({ ...MODERNO, Function: function () { throw new SyntaxError('?.'); } }).caja.hidden, false);
});

test('si a los 30 s sigue sin arrancar, se ofrece recargar', () => {
  const { relojes, document } = aviso(MODERNO);
  const [fn, ms] = relojes.at(-1);
  assert.equal(ms, 30000);
  fn();
  assert.match(document.documentElement.className, /tarda/);
  const listo = aviso(MODERNO);
  listo.document.body.className = '';
  listo.relojes.at(-1)[0]();
  assert.doesNotMatch(listo.document.documentElement.className, /tarda/);
});

test('ningún alto depende solo de dvh (Safari 15.3 y anteriores no lo entienden)', () => {
  // `--alto-visible` es 100vh donde no hay dvh; si no, la línea lleva antes su vh
  for (const l of readFileSync('css/estilo.css', 'utf8').split('\n')) {
    if (/:[^;]*\d+dvh/.test(l) && !/--alto-visible:|@supports/.test(l)) assert.match(l, /\d+vh/, l.trim().slice(0, 120));
  }
});

test('sin JavaScript se explica qué hace falta', () => {
  assert.match(readFileSync('index.html', 'utf8'), /<noscript>[\s\S]*JavaScript[\s\S]*<\/noscript>/);
});

test('una web que prohíbe `new Function` (la de Claude) no se toma por un navegador antiguo', () => {
  assert.equal(aviso({ ...MODERNO, Function: function () { throw new EvalError('CSP'); } }).caja.hidden, true);
});
