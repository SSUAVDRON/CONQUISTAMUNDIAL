// Nombres y banderas sobre el mapa: cada trozo grande de un país lleva o su
// nombre o su bandera (src/render.js, _labelStage y _findExclaves).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RES } from '../src/config.js';
import { Renderer } from '../src/render.js';

/** Un «dibujante» sin lienzo: solo lo que usan los nombres. */
function etiquetas(width, height, owner, players) {
  const r = Object.create(Renderer.prototype);
  r.game = {
    owner,
    players,
    phase: 'playing',
    map: { width, height, x: (t) => t % width, y: (t) => (t / width) | 0 },
  };
  r._eliminations = () => {};
  r.labelById = new Map();
  r.labels = [];
  for (let k = 0; k < 4; k++) r._labelStage(k);
  return r;
}

test('el trozo más grande de un país nunca se queda sin nombre ni bandera', () => {
  const W = 120 * RES;
  const H = 60 * RES;
  const owner = new Uint16Array(W * H);
  const fill = (x0, y0, x1, y1, id) => {
    for (let y = y0 * RES; y < y1 * RES; y++) for (let x = x0 * RES; x < x1 * RES; x++) owner[y * W + x] = id;
  };
  // Nación 1: una franja larga y estrecha (el trozo MAYOR: 100×6 = 600 celdas)…
  fill(10, 5, 110, 11, 1);
  // …y, aparte, una isla cuadrada más pequeña pero más ancha (20×20 = 400): ahí cae el nombre
  fill(50, 30, 70, 50, 1);
  const players = [null, { id: 1, alive: true, weak: false, name: 'Uno' }];
  const r = etiquetas(W, H, owner, players);
  const L = r.labelById.get(1);
  assert.ok(L, 'tiene nombre');
  const enIsla = L.ty > 30 * RES && L.ty < 50 * RES;
  assert.ok(enIsla, 'el nombre va al punto más ancho: la isla');
  // La franja, que es el trozo mayor, lleva su bandera (antes, nada)
  const enFranja = r.exclaves.filter((e) => e.player.id === 1 && e.y > 5 * RES && e.y < 11 * RES);
  assert.equal(enFranja.length, 1, 'la franja lleva una bandera');
  // …y la isla, que ya lleva el nombre, no lleva además bandera
  const enLaIsla = r.exclaves.filter((e) => e.player.id === 1 && e.y > 30 * RES && e.y < 50 * RES);
  assert.equal(enLaIsla.length, 0, 'el trozo del nombre no repite bandera');
});

test('un país de una pieza no lleva banderas sueltas; con varios trozos, una por trozo sin nombre', () => {
  const W = 120 * RES;
  const H = 60 * RES;
  const owner = new Uint16Array(W * H);
  const fill = (x0, y0, x1, y1, id) => {
    for (let y = y0 * RES; y < y1 * RES; y++) for (let x = x0 * RES; x < x1 * RES; x++) owner[y * W + x] = id;
  };
  fill(5, 5, 35, 35, 1); // el principal (y el más ancho): nombre
  fill(50, 5, 62, 17, 1); // dos islas: bandera cada una
  fill(80, 30, 92, 42, 1);
  fill(60, 40, 75, 55, 2); // otra nación, de una pieza
  const players = [null, { id: 1, alive: true, weak: false }, { id: 2, alive: true, weak: false }];
  const r = etiquetas(W, H, owner, players);
  assert.equal(r.exclaves.filter((e) => e.player.id === 1).length, 2);
  assert.equal(r.exclaves.filter((e) => e.player.id === 2).length, 0);
  const L = r.labelById.get(1);
  assert.ok(L.tx < 35 * RES && L.ty < 35 * RES, 'el nombre, en el trozo principal');
});
