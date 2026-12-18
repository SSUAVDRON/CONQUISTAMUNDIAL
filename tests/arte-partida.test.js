import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawTown } from '../src/arquitectura.js';
import { drawBreeze, drawLandmarks, landscape } from '../src/paisaje.js';
import { SOIL } from '../src/suelo.js';
import { Fx } from '../src/fx.js';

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
