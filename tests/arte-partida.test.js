import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawTown } from '../src/arquitectura.js';
import { drawBreeze, drawLandmarks, landscape } from '../src/paisaje.js';
import { SOIL } from '../src/suelo.js';
import { Fx } from '../src/fx.js';
import { buildingCell, drawMiniature } from '../src/atlas-edificios.js';
import { CAPITAL_TIERS } from '../src/capital-tier.js';

test('el atlas asigna un recorte distinto a cada edificio y etapa de capital', () => {
  const cells = [];
  for (const { from } of CAPITAL_TIERS) cells.push(buildingCell('capital', from));
  assert.deepEqual(buildingCell('capital', 11), buildingCell('capital', 9));
  for (const kind of ['city', 'port', 'factory', 'fort', 'sam', 'silo']) {
    for (let level = 1; level <= 3; level++) cells.push(buildingCell(kind, level));
    assert.deepEqual(buildingCell(kind, 0), buildingCell(kind, 1));
    assert.deepEqual(buildingCell(kind, 9), buildingCell(kind, 3));
  }
  assert.equal(cells.length, 24);
  for (const [i, [x, y, d]] of cells.entries()) {
    assert.ok(x >= 0 && y >= 0 && x + d <= 1152 && y + d <= 384);
    for (const [u, v, s] of cells.slice(0, i)) assert.ok(x >= u+s || y >= v+s || u >= x+d || v >= y+d);
  }
  assert.equal(buildingCell('warship', 1), null);
  assert.equal(drawMiniature(null, 'city', 12, 12, 24, 1), false);
});

test('el atlas es reproducible, acotado y cubre todos los tipos de tierra', () => {
  const a = landscape(7);
  assert.deepEqual(a, landscape(7));
  assert.notDeepEqual(a.sea, landscape(8).sea);
  for (const soil of Object.values(SOIL)) {
    if (soil === SOIL.WATER) continue;
    assert.equal(a.land[soil].length, 256 * 256);
  }
  assert.equal(new Set([...a.land.filter(Boolean), a.sea]).size, 4);
});

test('la vista mundial omite los detalles sin recorrer el suelo', () => {
  const cam = { x: 0, y: 0, zoom: .2, viewW: 1600, viewH: 900 };
  const map = { get soil() { throw new Error('lectura innecesaria'); } };
  drawLandmarks({}, cam, map, []);
  drawBreeze({}, cam, map, 0);
});

test('el ambiente agrupa los trazos y respeta los límites en los extremos del mapa', () => {
  let samples = 0, strokes = 0;
  const map = { width: 300, height: 280, isLand(t) {
    assert.ok(t >= 0 && t < this.width * this.height);
    samples++;
    return false;
  } };
  const g = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() { strokes++; } };
  drawBreeze(g, { x: -40, y: -70, zoom: 2, viewW: 880, viewH: 830 }, map, 1000);
  assert.equal(strokes, 1);
  assert.ok(samples > 0 && samples <= 96);
});

test('cada edificio tiene tres siluetas y el resto conserva el icono del juego', () => {
  function trace(kind, level) {
    const calls = [];
    const g = new Proxy({}, { get: (_, k) => (...args) => calls.push([k, ...args]) });
    assert.ok(drawTown(g, kind, 12, 12, 24, level, '#465bae'));
    assert.deepEqual(calls.at(-1), ['restore']);
    return calls;
  }
  for (const kind of ['city', 'factory', 'fort', 'port', 'capital']) {
    assert.notDeepEqual(trace(kind, 1), trace(kind, 2));
    assert.notDeepEqual(trace(kind, 2), trace(kind, 3));
    assert.deepEqual(trace(kind, 3), trace(kind, 12));
  }
  assert.equal(drawTown(null, 'sam'), false);
  assert.equal(drawTown(null, 'silo'), false);
});

test('las obras y los derrumbes comparten el límite de partículas del motor', () => {
  const fx = Object.assign(Object.create(Fx.prototype), { parts: [], keep: 1, max: 10 });
  fx.finishSite(24, 35);
  assert.equal(fx.parts.length, 6);
  fx.collapse(24, 35);
  assert.equal(fx.parts.length, 10);
  assert.ok(fx.parts.some(p => p.chunk && p.g > 0));
  assert.ok(fx.parts.some(p => p.sprite === 'dust'));
});

/** Lo que dibuja una pasada del paisaje: cuántas piezas y con qué opacidad. */
function paisaje(cam) {
  let piezas = 0, alfa = 1;
  const ctx = { set globalAlpha(v) { alfa = v; }, get globalAlpha() { return alfa; }, drawImage() { piezas++; this.visto = alfa; }, visto: 0 };
  const suelo = new Proxy({}, { get: () => SOIL.GRASS });
  drawLandmarks(ctx, cam, { width: 4000, height: 2000, soil: suelo }, [{}, {}, {}, {}]);
  return { piezas, alfa: ctx.visto };
}

test('los árboles no parpadean al mover el mapa en pantallas grandes', () => {
  // El corte se decidía contando celdas a la vista, que cambia en una fila o
  // una columna al desplazarse: a según qué zoom, aparecían y desaparecían
  for (const [viewW, viewH] of [[1280, 720], [2560, 1440], [3840, 2160]]) {
    for (let zoom = 1.2; zoom < 4; zoom += .02) {
      const vistos = new Set();
      for (let d = 0; d < 38; d += 9.5) vistos.add(paisaje({ x: 300 + d, y: 300 + d, zoom, viewW, viewH }).piezas > 0);
      assert.equal(vistos.size, 1, `${viewW}×${viewH} con zoom ${zoom.toFixed(2)}`);
    }
  }
});

test('los árboles entran y salen poco a poco con el zoom, y nunca son demasiados', () => {
  for (const [viewW, viewH] of [[390, 844], [1280, 720], [2560, 1440], [3840, 2160]]) {
    let antes = null;
    for (let zoom = 1; zoom < 6; zoom *= 1.01) {
      const { piezas, alfa } = paisaje({ x: 300, y: 300, zoom, viewW, viewH });
      const a = piezas ? alfa : 0;
      assert.ok(piezas < 1300, `${piezas} piezas`);
      if (antes !== null) assert.ok(Math.abs(a - antes) < .12, `${viewW}×${viewH}: salto de ${antes.toFixed(2)} a ${a.toFixed(2)} con zoom ${zoom.toFixed(2)}`);
      antes = a;
    }
    assert.ok(antes > .6, 'de cerca se ven del todo');
  }
});
