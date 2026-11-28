// Barra de construcción en tres grupos: cada edificio está en uno y solo uno.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, BUILDING_KINDS, BUILD_GROUPS } from '../src/config.js';

test('los grupos de edificios (Economía, Defensa, Ataque) cubren todos una sola vez (la capital, en su panel)', () => {
  assert.deepEqual(BUILD_GROUPS.map((g) => g.name), ['Economía', 'Defensa', 'Ataque']);
  const all = BUILD_GROUPS.flatMap((g) => g.kinds);
  assert.equal(new Set(all).size, all.length, 'sin repetidos');
  // La mejora de la capital va en el panel del ayuntamiento, no en la barra
  assert.ok(!all.includes('capUp'), 'el ayuntamiento no va en la barra');
  assert.deepEqual([...all].sort(), BUILDING_KINDS.filter((k) => k !== 'capUp').sort());
  for (const g of BUILD_GROUPS) assert.ok(BUILDINGS[g.icon], `icono de ${g.name}`);
});
