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

test('la versión de las etiquetas identifica la frontera muestreada, aunque cambie entre etapas', () => {
  const W = 10 * RES;
  const r = etiquetas(W, W, new Uint16Array(W * W).fill(1), [null, { id: 1, alive: true }]);
  r.game.ownerVersion = 20;
  r._labelStage(0);
  r.game.ownerVersion++;
  r.game.owner.fill(0);
  for (let k = 1; k < 4; k++) r._labelStage(k);
  assert.equal(r._labelVersion, 20);
  assert.equal(r._labelPhase, 'playing');
  assert.ok(r.labelById.has(1));
  r._updateLabels();
  assert.equal(r._labelVersion, 21);
  assert.equal(r.labelById.size, 0);
});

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

test('el trozo del nombre no repite bandera aunque su celda no sea la muestreada (países de dos celdas de fondo)', () => {
  const W = 60 * RES;
  const H = 40 * RES;
  const owner = new Uint16Array(W * H);
  const cell = (x, y, id) => {
    for (let ty = y * RES; ty < (y + 1) * RES; ty++) for (let tx = x * RES; tx < (x + 1) * RES; tx++) owner[ty * W + tx] = id;
  };
  // Trozo A (arriba): su punto más ancho es la celda (11,11), impar-impar; la
  // muestra de la rejilla 2×2 que le toca, (10,10), no es suya
  for (const [x, y] of [[11, 10], [10, 11], [11, 11], [12, 11], [11, 12], [12, 12], [13, 12], [14, 12], [12, 13], [12, 14]]) cell(x, y, 1);
  // Trozo B (abajo): una franja de tres celdas de fondo, mucho mayor e igual de «ancha»
  for (let y = 19; y <= 21; y++) for (let x = 4; x <= 30; x++) cell(x, y, 1);
  const players = [null, { id: 1, alive: true, weak: false, name: 'Uno' }];
  const r = etiquetas(W, H, owner, players);
  const L = r.labelById.get(1);
  assert.equal(Math.floor(L.tx / RES), 11);
  assert.equal(Math.floor(L.ty / RES), 11, 'el nombre cae en el trozo de arriba');
  const flags = r.exclaves.filter((e) => e.player.id === 1);
  assert.equal(flags.length, 1, 'una sola bandera…');
  assert.ok(flags[0].y > 19 * RES && flags[0].y < 22 * RES, '…y en la franja, no junto al nombre (antes: al revés)');
});

/** Lo mínimo para dibujar el rótulo de un trozo suelto sin lienzo. */
function conDibujo(r, { tropas = 123456, aliados = [] } = {}) {
  const dibujos = [];
  r.ctx = { globalAlpha: 1, drawImage: (...a) => dibujos.push(['img', ...a]) };
  r.dpr = 1;
  r.game.human = { id: 9, allies: new Set(aliados) };
  r.game.isTraitor = () => false;
  r.game.ticks = 10;
  r._smoothed = (p, v) => v;
  r._drawTroops = (text, x, y, s2, me) => dibujos.push(['tropas', text, me]);
  r._nameSprite = (p, size) => {
    const e = r._labelEntry(p).name;
    e.hechas = (e.hechas || 0) + (e.size === size ? 0 : 1);
    Object.assign(e, { canvas: { width: 80, height: 20 }, size, w: 50, iconW: 14, tx: 45, ty: 10 });
    return e;
  };
  const p = { id: 1, alive: true, weak: false, name: 'Rival', troops: tropas };
  return { dibujos, p };
}

test('un trozo suelto que se ve grande lleva el nombre y las tropas de su nación; si pisa otro rótulo, no', () => {
  const r = Object.create(Renderer.prototype);
  r.game = { players: [] };
  const { dibujos, p } = conDibujo(r);
  const boxes = [];
  const hits = [];
  const X = { player: p, x: 100, y: 100, r: 30, sx: 200, sy: 300, rp: 40, named: false, alpha: 0, was: false };
  assert.equal(r._drawSecondLabel(X, 1, false, 1, boxes, hits), true);
  assert.equal(X.named, true);
  assert.deepEqual(dibujos.map((d) => d[0]), ['img', 'tropas']);
  // Las tropas, como en el rótulo principal: la cifra en pantalla (÷ 10), abreviada
  assert.deepEqual(dibujos[1], ['tropas', '12.3k', false]);
  assert.equal(boxes.length, 4, 'ocupa su sitio: otros rótulos no lo pisan');
  assert.equal(hits[0], X, 'y se puede tocar como un nombre (lleva a su nación)');
  assert.ok(hits[1] < 200 && hits[3] > 200 && hits[2] < 300 && hits[4] > 300);
  // Otro trozo en el mismo sitio: choca con el anterior y se queda con su bandera
  const Y = { ...X, named: false, alpha: 0 };
  dibujos.length = 0;
  assert.equal(r._drawSecondLabel(Y, 1, false, 1, boxes, hits), false);
  assert.equal(Y.named, false);
  assert.equal(dibujos.length, 0);
  assert.equal(boxes.length, 4);
});

test('los trozos de una nación comparten la imagen de su nombre: no se rehace una por tamaño en cada fotograma', () => {
  const r = Object.create(Renderer.prototype);
  r.game = { players: [] };
  const { p } = conDibujo(r);
  const e = r._labelEntry(p).name;
  const trozo = (sx, rp) => ({ player: p, x: 0, y: 0, r: 10, sx, sy: 100, rp, named: false, alpha: 0, was: false });
  for (let frame = 1; frame <= 5; frame++) {
    const boxes = [];
    // Dos trozos de tamaños distintos, sin rótulo principal a la vista
    assert.ok(r._drawSecondLabel(trozo(100, 60), frame, false, 1, boxes, []));
    assert.ok(r._drawSecondLabel(trozo(400, 30), frame, false, 1, boxes, []));
  }
  assert.equal(e.hechas, 1, 'una sola imagen para los diez dibujos');
  // Y con el rótulo principal dibujado en el fotograma, se usa la suya (a escala)
  r._nameSprite(p, 22);
  e.frame = 6;
  const antes = e.hechas;
  assert.ok(r._drawSecondLabel(trozo(100, 60), 6, false, 1, [], []));
  assert.equal(e.hechas, antes);
  assert.equal(e.size, 22, 'no se ha cambiado el tamaño de la imagen del principal');
});
