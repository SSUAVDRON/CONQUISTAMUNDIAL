// La partida, despejada (dic-2026): menos botones a la vez y solo los avisos
// que te afectan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eventRelevant } from '../src/resumen.js';
import { pieDelNombre } from '../src/render.js';
import { loMejorDelNivel } from '../src/ayuntamiento.js';

const lee = (r) => readFileSync(new URL(`../${r}`, import.meta.url), 'utf8');

/** Una partida de mentira: tú (1), un aliado (2), dos vecinos (3 y 4) y tres potencias lejanas (5, 6 y 7). */
const juego = () => {
  const yo = { id: 1, alive: true, allies: new Set([2]), tiles: 3 };
  const players = [null, yo, ...[2, 3, 4, 5, 6, 7].map((id) => ({ id, alive: true, tiles: id * 100, allies: new Set() }))];
  return [{ players, neighborSummaryView: () => ({ counts: new Map([[3, 9], [4, 2]]) }) }, yo];
};

test('lo que pasa entre otros solo sale si te toca: a ti, a un aliado o entre vecinos tuyos', () => {
  const [g, yo] = juego();
  assert.equal(eventRelevant(g, yo, [1, 6]), true, 'tú');
  assert.equal(eventRelevant(g, yo, [2, 6]), true, 'un aliado');
  assert.equal(eventRelevant(g, yo, [3, 4]), true, 'dos vecinos que se alían');
  assert.equal(eventRelevant(g, yo, [3]), true, 'un vecino que cae');
  assert.equal(eventRelevant(g, yo, [3, 6]), false, 'un vecino con alguien de lejos');
  assert.equal(eventRelevant(g, yo, [6, 7]), false, 'las potencias, si no son vecinas');
  assert.equal(eventRelevant(null, yo, [6]), true, 'sin partida, todo');
});

test('cada botón de la partida está una sola vez', () => {
  const html = lee('index.html');
  for (const id of ['btn-mi-nacion', 'btn-rendirse']) assert.ok(!html.includes(`id="${id}"`), `${id} ya está en otro sitio`);
  for (const id of ['btn-centrar', 'mp-rendirse', 'btn-emojis']) assert.equal(html.split(`id="${id}"`).length, 2, id);
});

test('con los dedos no hay botones de acercar, alejar ni centrar', () => {
  assert.match(lee('css/estilo.css'), /html body #hud\.hud3\.tactil :is\(#zoom-mas, #zoom-menos, #btn-centrar\) \{ display: none; \}/);
});

test('la cifra de tropas no pisa la placa del nombre', () => {
  // La placa acaba 0,37 veces el tamaño por debajo del punto; la cifra ocupa 0,39 hacia arriba
  assert.ok(pieDelNombre(20, true) - 20 * 0.39 >= 20 * 0.37);
  assert.equal(pieDelNombre(20, false), 12);
});

test('al subir de nivel se cuenta una sola cosa: la mejor', () => {
  assert.equal(loMejorDelNivel({ abre: ['Puerto', 'Fuerte'], premio: 'Corona', oro: 20 }), 'Desbloqueas: Puerto, Fuerte');
  assert.equal(loMejorDelNivel({ abre: [], premio: 'Corona', oro: 20 }), 'Corona');
  assert.equal(loMejorDelNivel({ abre: [], premio: '', oro: 20 }), '+20 % de oro');
});

test('en los móviles más estrechos, los botones de construir conservan su dibujo', () => {
  const css = lee('css/estilo.css');
  for (const m of css.matchAll(/([^{}]*\.g-icono[^{}]*)\{([^}]*)\}/g)) {
    if (/display: none/.test(m[2])) assert.match(m[1], /escritorio/, 'solo el ordenador lo esconde (allí va el nombre)');
  }
});
