// Muralla vectorial del ayuntamiento (fase 5): el contorno sale de la zona
// (2 = dentro de las murallas, 1 = afueras), sin muro junto al mar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallMaterial, wallOutline } from '../src/muralla.js';

/** Zona n×n con un disco de radio r «dentro» y el resto «afueras». */
function zona(n, r, seaFrom = Infinity) {
  const m = new Uint8Array(n * n);
  const c = (n - 1) / 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) m[y * n + x] = x >= seaFrom ? 0 : Math.hypot(x - c, y - c) <= r ? 2 : 1;
  return { n, m, x0: 0, y0: 0, seaFrom };
}

test('un disco amurallado da una sola línea cerrada, con torres, puerta y normales hacia fuera', () => {
  const z = zona(21, 6);
  const o = wallOutline(z, () => true);
  assert.equal(o.lines.length, 1);
  const L = o.lines[0];
  assert.equal(L.closed, true);
  assert.ok(L.len > 2 * Math.PI * 6 * 0.8 && L.len < 2 * Math.PI * 6 * 1.4, `perímetro ${L.len.toFixed(1)}`);
  assert.ok(o.towers.length >= 3, 'torres repartidas');
  assert.ok(o.gate && o.gate.y > 10, 'la puerta, abajo');
  // Las normales apuntan hacia fuera: un paso hacia fuera aleja del centro
  const c = 10;
  const bad = L.samples.filter((s) => Math.hypot(s.x + s.nx - c, s.y + s.ny - c) < Math.hypot(s.x - c, s.y - c));
  assert.ok(bad.length < L.samples.length * 0.05, `${bad.length} de ${L.samples.length} hacia dentro`);
});

test('junto al mar no hay muro: la costa ya hace de borde', () => {
  // Media zona es mar (x ≥ 10): el disco toca el agua por la derecha
  const z = zona(21, 6, 10);
  const o = wallOutline(z, (gx) => gx < 10);
  assert.ok(o.lines.length >= 1);
  for (const L of o.lines) {
    assert.equal(L.closed, false, 'abierta donde da al mar');
    for (const s of L.samples) assert.ok(s.x <= 10.01, `muro en el mar en x=${s.x}`);
  }
});

// doc-2.11: con el radio de las murallas, la muralla es su círculo
/** Zona de la simulación: ventana de 2·O+1, capital en el centro; `mine(dx, dy)` dice si la casilla es tuya. */
function zonaSim(R, O, mine = () => true) {
  const n = 2 * O + 1;
  const m = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d2 = (x - O) ** 2 + (y - O) ** 2;
      if (d2 <= O * O && mine(x - O, y - O)) m[y * n + x] = d2 <= R * R ? 2 : 1;
    }
  }
  return { n, m, x0: 50, y0: 70, R, O };
}

test('con su radio, la muralla es un círculo alrededor del ayuntamiento', () => {
  const o = wallOutline(zonaSim(12, 24), () => true);
  assert.equal(o.lines.length, 1);
  const L = o.lines[0];
  assert.equal(L.closed, true);
  assert.ok(Math.abs(L.len - 2 * Math.PI * 12.5) < 0.01, `perímetro ${L.len.toFixed(2)}`);
  for (const s of L.samples) {
    assert.ok(Math.abs(Math.hypot(s.x - 24.5, s.y - 24.5) - 12.5) < 1e-9, 'todas las muestras, a su radio');
    assert.ok(Math.abs(s.nx * (s.x - 24.5) + s.ny * (s.y - 24.5) - 12.5) < 1e-9, 'normal hacia fuera');
  }
  assert.ok(o.gate && o.gate.y > 36.9, 'la puerta, al sur');
  assert.ok(o.towers.length >= 3);
});

test('la muralla no abraza la frontera: donde tu tierra no llega a su radio, no hay tramo', () => {
  // Un país recién nacido (un disco de 6 casillas) dentro de un radio de 12: sin muralla todavía
  assert.equal(wallOutline(zonaSim(12, 24, (x, y) => x * x + y * y <= 36), () => true).lines.length, 0);
  // Brecha al norte: el círculo se abre ahí y el resto sigue en su sitio
  const o = wallOutline(zonaSim(12, 24, (x, y) => !(y < -6 && Math.abs(x) < 4)), () => true);
  assert.equal(o.lines.length, 1);
  assert.equal(o.lines[0].closed, false);
  assert.ok(o.len > 2 * Math.PI * 12.5 * 0.8 && o.len < 2 * Math.PI * 12.5 * 0.98, `${o.len.toFixed(1)} casillas de muro`);
  for (const s of o.lines[0].samples) assert.ok(!(s.y < 24.5 - 11 && Math.abs(s.x - 24.5) < 1.5), 'sin muro en la brecha');
  // Un hueco de una casilla no parte la muralla
  assert.equal(wallOutline(zonaSim(12, 24, (x, y) => !(y < -11 && x === 0)), () => true).lines[0].closed, true);
});

test('la muralla redonda tampoco se mete en el mar, y su firma solo cambia si cambia el dibujo', () => {
  // Mar al este (x > 5 desde el ayuntamiento)
  const mar = (gx) => gx - 50 - 24 <= 5;
  const z = zonaSim(12, 24, (x) => x <= 5);
  const o = wallOutline(z, mar);
  assert.ok(o.lines.length >= 1);
  for (const L of o.lines) {
    assert.equal(L.closed, false);
    for (const s of L.samples) assert.ok(s.x <= 24.5 + 6.5, `muro en el mar en x=${s.x.toFixed(1)}`);
  }
  // Recalcular la misma zona (o perder tierra lejos del muro) da la misma firma
  const z2 = zonaSim(12, 24, (x, y) => x <= 5 && !(x < -20 && y > 10));
  assert.equal(wallOutline(z2, mar).sig, o.sig);
  assert.notEqual(wallOutline(zonaSim(14, 28, (x) => x <= 5), mar).sig, o.sig, 'otro radio, otra firma');
});

test('material por nivel: madera, piedra, torres altas y oro', () => {
  assert.equal(wallMaterial(0).id, 'madera');
  assert.equal(wallMaterial(2).id, 'madera');
  assert.equal(wallMaterial(3).id, 'piedra');
  assert.equal(wallMaterial(6).id, 'piedra-alta');
  assert.equal(wallMaterial(9).id, 'oro');
  assert.equal(wallMaterial(12).id, 'oro');
});
