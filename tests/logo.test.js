// Logotipo (fase 5): una sola fuente por pieza, generada por herramientas/logo.cjs:
// img/logo.svg (el emblema) e img/logo-letras.svg (el rótulo), que index.html
// copia como <symbol id="logo-trinchera"> y <symbol id="logo-letras"> y usan
// todos los logos de la página; img/logo-mini.svg (solo el escudo), el favicon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const norm = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s+/g, ' ').trim();
const svgOf = (f) => {
  const m = /<svg[^>]*viewBox="([^"]*)"[^>]*>([\s\S]*)<\/svg>/.exec(readFileSync(f, 'utf8'));
  return { viewBox: m[1], inner: m[2] };
};

test('los <symbol> del logotipo en index.html son img/logo.svg e img/logo-letras.svg', () => {
  const html = readFileSync('index.html', 'utf8');
  for (const [id, f] of [['logo-trinchera', 'img/logo.svg'], ['logo-letras', 'img/logo-letras.svg']]) {
    const svg = svgOf(f);
    const sym = new RegExp(`<symbol id="${id}" viewBox="([^"]*)">([\\s\\S]*?)</symbol>`).exec(html);
    assert.ok(sym, `está el símbolo ${id}`);
    assert.equal(sym[1], svg.viewBox, `${id}: mismo viewBox`);
    assert.equal(norm(sym[2]), norm(svg.inner), `si cambias ${f}, vuelve a ejecutar node herramientas/logo.cjs (y node herramientas/iconos.cjs)`);
  }
  assert.equal(svgOf('img/logo.svg').viewBox, '0 0 128 128');
});

test('el rótulo es el SVG de letras (no texto con la fuente) y con su proporción', () => {
  const html = readFileSync('index.html', 'utf8');
  const vb = svgOf('img/logo-letras.svg').viewBox;
  const uses = html.match(/<svg class="logo-letras[^"]*" viewBox="[^"]*" aria-hidden="true"><use href="#logo-letras"\/><\/svg>/g) || [];
  assert.ok(uses.length >= 5, 'arranque, cabecera, dos salas y HUD');
  for (const u of uses) assert.ok(u.includes(`viewBox="${vb}"`), u);
  assert.ok(!/class="logo-texto"/.test(html), 'ya no hay rótulos de texto');
});

test('todos los logos de la página usan el símbolo (ninguno dibujado a mano)', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.ok((html.match(/<use href="#logo-trinchera"\/>/g) || []).length >= 6, 'arranque, cabecera, carga, salas, cuenta y HUD');
  assert.ok(!/M32 4 L56 12 V30/.test(html), 'el escudo viejo ya no está');
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="img\/logo-mini\.svg">/);
  assert.equal(svgOf('img/logo-mini.svg').viewBox.split(' ').slice(2).join('x'), '116x116', 'el favicon, cuadrado');
  assert.match(html, /<link rel="apple-touch-icon" href="img\/icono-180\.png">/);
  for (const f of ['icono-180.png', 'icono-192.png', 'icono-512.png', 'icono-512-adaptable.png']) assert.ok(existsSync(`img/${f}`), f);
});

test('la raíz de la web sirve los iconos con huella (y los guarda un año)', () => {
  const ht = readFileSync('.htaccess', 'utf8');
  assert.match(ht, /\(mini\|icono\)-\[a-z0-9-\]\+\\\.png\)[^\n]*\)\$ web\/\$1/);
  assert.match(ht, /<FilesMatch "\^\(mapas-\[a-z0-9-\]\+\\\.json\|\(mini\|icono\)-/);
  const sh = readFileSync('herramientas/hostinger.sh', 'utf8');
  assert.match(sh, /dist\/web\/icono-\*\.png /);
});
