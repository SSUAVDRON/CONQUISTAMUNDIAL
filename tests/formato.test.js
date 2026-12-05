// Cifras en pantalla (src/format.js): las abreviadas y la exacta de la ficha de nación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_DATA, TROOP_SCALE, fmtTroops, fmtTroopsExact, fmtTroopsKnown, formatExact, formatNumber, formatTroops } from '../src/format.js';

test('formatExact: entero con los millares separados a partir de cinco cifras', () => {
  assert.equal(formatExact(0), '0');
  assert.equal(formatExact(950), '950');
  assert.equal(formatExact(9999), '9999', 'cuatro cifras van juntas');
  assert.equal(formatExact(10000), '10 000');
  assert.equal(formatExact(12345.9), '12 345', 'sin decimales (hacia abajo)');
  assert.equal(formatExact(1234567), '1 234 567');
  assert.equal(formatExact(-5), '0');
  assert.equal(formatExact(NaN), '0');
});

test('las tropas exactas son la misma cifra que la abreviada redondea (÷ TROOP_SCALE)', () => {
  assert.equal(TROOP_SCALE, 10);
  for (const n of [0, 9, 25000, 99999, 123456, 1214100, 98765432]) {
    const exacta = Number(fmtTroopsExact(n).replace(/ /g, ''));
    assert.equal(exacta, Math.floor(n / TROOP_SCALE));
    // La abreviada (12.3k) y la del mapa salen del mismo número
    assert.equal(fmtTroops(n), formatNumber(n / TROOP_SCALE));
    if (exacta < 10000) assert.equal(formatTroops(n), String(exacta));
  }
  assert.equal(fmtTroopsExact(123456), '12 345');
  assert.equal(fmtTroops(123456), '12.3k');
});

test('si el dato falta se dice «No disponible»: nunca un 0 que parezca cierto', () => {
  for (const v of [undefined, null, NaN, Infinity, 'x']) {
    assert.equal(fmtTroopsExact(v), NO_DATA);
    assert.equal(fmtTroopsKnown(v), NO_DATA);
  }
  assert.equal(NO_DATA, 'No disponible');
  // Un 0 de verdad sí es un dato
  assert.equal(fmtTroopsExact(0), '0');
  assert.equal(fmtTroopsKnown(0), '0');
});
