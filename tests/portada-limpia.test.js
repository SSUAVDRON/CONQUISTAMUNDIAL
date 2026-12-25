// La portada, limpia (dic-2026): un botón protagonista, dos modos al lado y
// cuatro accesos. Antes salían a la vez el saludo, cuatro cifras a cero, seis
// botones y la ficha de la partida pública con cinco etiquetas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { etiquetasDe } from '../src/publicas-ui.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const trozo = (a, b) => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));

test('la portada tiene un solo botón principal, dos modos y cuatro accesos', () => {
  const botones = trozo('<div class="portada-botones">', '<!-- /portada-botones -->');
  assert.equal((botones.match(/class="principal/g) || []).length, 1);
  assert.equal((botones.match(/class="[^"]*\btecla-modo\b/g) || []).length, 2);
  assert.equal((trozo('<div class="portada-mas">', '</div>').match(/<button/g) || []).length, 4);
  for (const id of ['portada-datos', 'portada-saludo', 'btn-repetir', 'btn-tutorial']) assert.ok(!html.includes(`id="${id}"`), `${id} repetía lo que ya se ve en otro sitio`);
});

test('la partida pública solo enseña lo que cambia las reglas', () => {
  assert.deepEqual(etiquetasDe({ variants: [] }), []);
  assert.deepEqual(etiquetasDe({ variants: [{ id: 'sinbombas', corto: 'Sin bombas', largo: 'x' }] }).map((v) => v.corto), ['Sin bombas']);
});
