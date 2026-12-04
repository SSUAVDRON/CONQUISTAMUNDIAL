// Muralla del ayuntamiento: el perfil (hasta dónde llega en cada dirección)
// y el trazado que se dibuja. Nunca pisa la frontera ni sale de tu tierra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALL_INSET, WALL_MIN, WALL_RAYS, profileOutline, wallMaterial, wallProfile } from '../src/muralla.js';

const CX = 100;
const CY = 80;
/** Perfil de una capital en (CX, CY) con radio R; `mine(dx, dy)` dice si la casilla es tuya. */
const perfil = (R, mine = () => true, seed = 7) => wallProfile({ cx: CX, cy: CY, R, seed, own: (gx, gy) => mine(gx - CX, gy - CY) });
/** Distancia del centro de la capital al punto del trazado. */
const radio = (s) => Math.hypot(s.x, s.y);

test('con tierra de sobra, la muralla es un lazo cerrado e irregular dentro de su radio', () => {
  const R = 12;
  const p = perfil(R);
  assert.equal(p.length, WALL_RAYS);
  let min = Infinity;
  let max = 0;
  for (const v of p) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  assert.ok(max <= R + 0.5 + 1e-6, `no pasa del radio de las murallas (${max.toFixed(2)})`);
  assert.ok(min >= R + 0.5 - 0.12 * R - 1e-6, `ni se encoge más que su silueta (${min.toFixed(2)})`);
  assert.ok(max - min > 0.3, 'no es un círculo perfecto');
  const o = profileOutline(p, R);
  assert.equal(o.lines.length, 1);
  const L = o.lines[0];
  assert.equal(L.closed, true);
  assert.ok(L.len > 2 * Math.PI * min * 0.98 && L.len < 2 * Math.PI * max * 1.05, `perímetro ${L.len.toFixed(1)}`);
  assert.ok(o.towers.length >= 3, 'torres repartidas');
  assert.ok(o.gate && o.gate.y > min - 0.01 && Math.abs(o.gate.x) < 0.5, 'la puerta, al sur');
  for (const t of o.towers) assert.ok(Math.hypot(t.x - o.gate.x, t.y - o.gate.y) > 2, 'ninguna torre encima de la puerta');
  // Las normales apuntan hacia fuera
  for (const s of L.samples) assert.ok(s.nx * s.x + s.ny * s.y > 0, 'normal hacia fuera');
  for (const s of [...o.towers, o.gate]) assert.ok(s.nx * s.x + s.ny * s.y > 0, 'torres y puerta, también');
});

test('la silueta sale de la casilla de la capital: la misma siempre, distinta en cada capital', () => {
  assert.deepEqual([...perfil(12, undefined, 31)], [...perfil(12, undefined, 31)]);
  assert.notDeepEqual([...perfil(12, undefined, 31)], [...perfil(12, undefined, 32)]);
});

test('un país recién nacido: la muralla nace pegada al ayuntamiento y crece con él, por dentro de la frontera', () => {
  // Demasiado pequeño: aún no hay muralla
  assert.equal(profileOutline(perfil(12, (x, y) => x * x + y * y <= 16), 12).lines.length, 0);
  let antes = 0;
  for (const r of [6, 8, 10, 13]) {
    const o = profileOutline(perfil(12, (x, y) => x * x + y * y <= r * r), 12);
    assert.equal(o.lines.length, 1, `con ${r} casillas de radio`);
    assert.equal(o.lines[0].closed, true);
    let mayor = 0;
    for (const s of o.lines[0].samples) mayor = Math.max(mayor, radio(s));
    assert.ok(mayor <= r - WALL_INSET + 1, `a ${(r - mayor).toFixed(2)} casillas de la frontera (radio ${r})`);
    assert.ok(mayor >= WALL_MIN - 0.01);
    assert.ok(mayor > antes, 'cada vez más ancha');
    antes = mayor;
  }
});

test('junto al mar o a un vecino la muralla se queda por dentro: nunca pisa suelo ajeno', () => {
  // Frontera recta al este, a 5 casillas del ayuntamiento, y una cala que entra por el norte
  const mine = (x, y) => x <= 5 && !(y < -4 && Math.abs(x + 3) <= 1);
  const p = perfil(12, mine);
  const o = profileOutline(p, 12);
  assert.ok(o.lines.length >= 1);
  for (const L of o.lines) {
    for (const s of L.samples) {
      assert.ok(mine(Math.floor(s.x + 0.5), Math.floor(s.y + 0.5)), `muro fuera de tu tierra en ${s.x.toFixed(1)}, ${s.y.toFixed(1)}`);
      // Y con sitio por delante: dos casillas más hacia fuera siguen siendo tuyas
      const r = radio(s);
      assert.ok(mine(Math.floor(s.x * (1 + 2 / r) + 0.5), Math.floor(s.y * (1 + 2 / r) + 0.5)), 'pegada a la frontera');
    }
  }
  // Hacia el oeste, con tierra de sobra, llega a su sitio
  assert.ok(p[WALL_RAYS / 2] > 10);
});

test('si el ayuntamiento está en la costa, la muralla se abre hacia el agua', () => {
  // Mar a una casilla al este
  const o = profileOutline(perfil(12, (x) => x <= 1), 12);
  assert.equal(o.lines.length, 1);
  assert.equal(o.lines[0].closed, false, 'abierta donde da al mar');
  for (const s of o.lines[0].samples) assert.ok(s.x <= 1.01, `muro en el mar en x=${s.x.toFixed(2)}`);
});

test('material por nivel: madera, piedra, torres altas y oro', () => {
  assert.equal(wallMaterial(0).id, 'madera');
  assert.equal(wallMaterial(2).id, 'madera');
  assert.equal(wallMaterial(3).id, 'piedra');
  assert.equal(wallMaterial(6).id, 'piedra-alta');
  assert.equal(wallMaterial(9).id, 'oro');
  assert.equal(wallMaterial(12).id, 'oro');
});
