// Los menús, sin repetir datos (dic-2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { queueGame } from '../src/competitivo-datos.js';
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
