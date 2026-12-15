import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Minimap } from '../src/minimapa.js';

function fixture() {
  let draws = 0;
  let paints = 0;
  const ctx = {
    setTransform() {},
    drawImage() {},
    strokeRect() { draws++; },
  };
  const m = new Minimap({ getContext: () => ctx, addEventListener() {} }, () => {});
  Object.assign(m, {
    game: { phase: 'playing', map: { width: 100 }, players: [] },
    base: {}, terr: {}, pw: 100, ph: 50, dpr: 1,
    camera: { x: 0, y: 0, zoom: 1, viewW: 40, viewH: 30 },
    _paintTerritory() { paints++; },
    _lastTerritory: -Infinity,
  });
  return { m, counts: () => [draws, paints] };
}

test('minimapa en reposo: el territorio se actualiza aunque el último dibujo sea reciente', () => {
  const { m, counts } = fixture();
  for (const t of [0, 10, 30, 60]) m.draw(t);
  assert.deepEqual(counts(), [1, 1]);
  m.draw(68);
  m.draw(390);
  assert.deepEqual(counts(), [3, 1]);
  m.draw(400);
  assert.deepEqual(counts(), [4, 2]);
});

test('minimapa: movimiento, zoom, cambio de tamaño y despliegue no esperan al siguiente refresco', () => {
  const { m, counts } = fixture();
  m.draw(0);
  m.camera.x++;
  m.draw(1);
  m.camera.zoom = 2;
  m.draw(2);
  m.camera.viewH++;
  m.draw(3);
  m.game.phase = 'spawn';
  m.draw(4);
  m.draw(5);
  assert.deepEqual(counts(), [6, 1]);
});
