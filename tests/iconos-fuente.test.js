// Los símbolos de los textos se dibujan con nuestra letra de iconos
// (fuentes/iconos.woff2, herramientas/iconos-fuente.py): así se ven iguales en
// todos los aparatos. Las reacciones entre jugadores (src/emojis.js) sí usan
// los emojis de cada uno.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { EMOJI_CHARS } from '../src/emojis.js';

const raiz = new URL('../', import.meta.url);
const css = readFileSync(new URL('css/estilo.css', raiz), 'utf8');
const rango = /font-family: 'Trinchera Iconos';[^}]*unicode-range: ([^;]*);/.exec(css)?.[1] || '';
const tramos = rango.split(',').map((t) => t.trim().slice(2).split('-').map((x) => parseInt(x, 16)));
const tiene = (c) => tramos.some(([a, b = a]) => c >= a && c <= b);
const EMOJI = /\p{Extended_Pictographic}/gu;
// Letras de siempre, que cualquier aparato dibuja igual: marcas y flechas
const TEXTO = new Set([...'✓✔✕✗★➜↔↖↗↘↙▶❚©™']);

test('cada símbolo de la interfaz está en nuestra letra de iconos', () => {
  const reacciones = new Set([...EMOJI_CHARS].flatMap((e) => [...e]));
  const faltan = new Set();
  const ficheros = readdirSync(new URL('src/', raiz)).filter((f) => f.endsWith('.js') && f !== 'emojis.js').map((f) => `src/${f}`);
  for (const f of [...ficheros, 'index.html']) {
    const s = readFileSync(new URL(f, raiz), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
    for (const m of s.matchAll(EMOJI)) if (!tiene(m[0].codePointAt(0)) && !TEXTO.has(m[0]) && !reacciones.has(m[0])) faltan.add(`${m[0]} (${f})`);
  }
  assert.deepEqual([...faltan], [], 'se añaden en herramientas/iconos-fuente.py');
});

test('los textos usan la letra con los iconos, y las reacciones no', () => {
  const sueltos = css.split('\n').filter((l) => /system-ui/.test(l) && !l.includes('--letra:') && !l.startsWith('.navegador-viejo'));
  assert.deepEqual(sueltos, [], 'con var(--letra) en vez de system-ui');
  assert.match(css, /\.emojis button[^{]*\{[^}]*font-family: var\(--letra-emoji\)/);
  assert.ok(statSync(new URL('fuentes/iconos.woff2', raiz)).size < 26 * 1024, 'la letra de iconos ha engordado');
});
