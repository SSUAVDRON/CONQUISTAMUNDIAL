// Logotipo (fase 5): una sola fuente (img/logo.svg) que index.html copia como
// <symbol id="logo-trinchera"> y usan todos los logos de la página.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const norm = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s+/g, ' ').trim();

test('el <symbol> del logotipo en index.html es img/logo.svg', () => {
  const html = readFileSync('index.html', 'utf8');
  const svg = readFileSync('img/logo.svg', 'utf8');
  const sym = /<symbol id="logo-trinchera" viewBox="0 0 64 64">([\s\S]*?)<\/symbol>/.exec(html);
  assert.ok(sym, 'está el símbolo');
  const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(svg)[1];
  assert.equal(norm(sym[1]), norm(inner), 'si cambias img/logo.svg, cópialo en index.html (y node herramientas/iconos.cjs)');
});

test('todos los logos de la página usan el símbolo (ninguno dibujado a mano)', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.ok((html.match(/<use href="#logo-trinchera"\/>/g) || []).length >= 6, 'arranque, cabecera, carga, salas, cuenta y HUD');
  assert.ok(!/M32 4 L56 12 V30/.test(html), 'el escudo viejo ya no está');
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="img\/logo\.svg">/);
  assert.match(html, /<link rel="apple-touch-icon" href="img\/icono-180\.png">/);
  for (const f of ['icono-180.png', 'icono-192.png', 'icono-512.png', 'icono-512-adaptable.png']) assert.ok(existsSync(`img/${f}`), f);
});

test('la raíz de la web sirve los iconos con huella (y los guarda un año)', () => {
  const ht = readFileSync('.htaccess', 'utf8');
  assert.match(ht, /\(mini\|icono\)-\[a-z0-9-\]\+\\\.png\)\)\$ web\/\$1/);
  assert.match(ht, /<FilesMatch "\^\(mapas-\[a-z0-9-\]\+\\\.json\|\(mini\|icono\)-/);
  const sh = readFileSync('herramientas/hostinger.sh', 'utf8');
  assert.match(sh, /dist\/web\/icono-\*\.png prueba\//);
});
