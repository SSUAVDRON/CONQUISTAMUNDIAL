// Los menús, sin repetir datos (dic-2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { puestoMedio, queueGame } from '../src/competitivo-datos.js';
import { defaultProfile, tituloVisible } from '../src/profile.js';
import { SECTIONS } from '../src/ajustes.js';

const lee = (r) => readFileSync(new URL(`../${r}`, import.meta.url), 'utf8');

test('la nota de la cola dice el mapa y contra quién, y nada más', () => {
  assert.equal(queueGame('ia', { mapa: 'Mundo', dificultad: 'Normal' }).corta, 'Mundo, contra 90 naciones de la IA');
  assert.match(queueGame('ia', { mapa: 'Mundo', dificultad: 'Normal' }).larga, /dificultad Normal/, 'la dificultad, en la ficha');
  assert.match(queueGame('sala', { mapa: 'Mundo' }).corta, /^Mundo, hasta \d+ jugadores y \d+ naciones de la IA$/);
});

test('una sola «Temporada N»: la de Competitivo; la del camino se llama por su nombre', () => {
  assert.doesNotMatch(lee('src/progreso-ui.js'), /Temporada \$\{/);
});

test('cada apartado de Ajustes lleva su dibujo, del mismo trazo que la barra de arriba', () => {
  for (const s of SECTIONS) assert.match(s.icon, /^M[\d.]/, s.id);
});

test('Progreso no repite lo que ya dicen la barra de arriba y el camino', () => {
  const js = lee('src/progreso-ui.js');
  assert.doesNotMatch(js.slice(js.indexOf('  _cabecera() {'), js.indexOf('  _nivelFuturo(')), /Te faltan|\bp\.nombre/);
  for (const x of ['pz-bolsa', 'pz-proximo', 'pz-bloq-txt']) assert.ok(!js.includes(x), x);
});

test('sin título elegido, el de tu rango: un Sargento no sale como «Recluta»', () => {
  const p = defaultProfile();
  assert.equal(tituloVisible(p), 'Recluta');
  p.xp = 14910; // nivel 16
  assert.equal(tituloVisible(p), 'Sargento');
  assert.ok(!/\|\| 'Recluta'/.test(lee('src/home.js') + lee('src/presentacion.js')));
});

test('el puesto medio, sin decimales de relleno', () => {
  assert.equal(puestoMedio(20), '20.º');
  assert.equal(puestoMedio(7.46), '7,5.º');
  assert.equal(puestoMedio(0), '—');
});

test('los dibujos de trazo no salen rellenos de negro', () => {
  assert.match(lee('css/estilo.css'), /\.cp-vest-cab \.cp-presumir svg \{[^}]*fill: none; stroke: currentColor/);
});

test('los estilos no llevan llaves de más: una suelta anula la regla siguiente (le pasó al portón)', () => {
  const css = lee('css/estilo.css').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, '')).replace(/"[^"\n]*"|'[^'\n]*'/g, '""');
  let abiertas = 0;
  css.split('\n').forEach((l, i) => {
    for (const c of l) {
      if (c === '{') abiertas++;
      if (c === '}') assert.ok(--abiertas >= 0, `línea ${i + 1}: sobra una llave`);
    }
  });
  assert.equal(abiertas, 0, 'falta alguna llave');
});

test('la pantalla final dice tu territorio una vez, y no rellena lo que no hiciste', () => {
  const js = lee('src/fin.js');
  for (const x of ['Tu territorio al acabar', 'Nadie cayó ante ti', 'Tu mayor ejército']) assert.ok(!js.includes(x), x);
  assert.match(js, /formatPercent\(m\.share \|\| 0\) !== formatPercent\(m\.maxShare/, 'el del final, solo si no es el máximo');
});

test('tu nombre cabe entero en tu carta: la letra se ajusta a lo que ocupa', () => {
  assert.match(lee('css/estilo.css'), /input\.tp-nombre[^{]*\{[^}]*var\(--ancho/);
  assert.match(lee('src/perfil-ui.js'), /setProperty\('--ancho'/);
});

test('en la clasificación de la partida, tu nivel no pisa tu nombre (ya sale en tu perfil)', () => {
  assert.match(lee('src/ui.js'), /if \(p\.isHuman && p\.level && p !== human\)/);
});

test('el globo de Progreso solo cuenta lo que hay por recoger (cambiar el nombre no pone «0/57»)', () => {
  const quien = ['home', 'progreso-ui', 'perfil-ui'].filter((f) => lee(`src/${f}.js`).includes("$('cuenta-logros')"));
  assert.deepEqual(quien, ['progreso-ui']);
});
