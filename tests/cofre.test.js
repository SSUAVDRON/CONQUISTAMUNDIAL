// Tests del cofre de monedas de Progreso: se llena con el tiempo, se recoge
// una vez y la fecha se une con la nube sin perder ni duplicar monedas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHEST_COINS, CHEST_MS, chestState, collectChest, defaultProfile, mergeProfiles, normalizeProfile } from '../src/profile.js';

// collectChest guarda en localStorage si existe; en Node no hace falta
globalThis.localStorage = undefined;

const T0 = Date.UTC(2026, 10, 28, 10, 0, 0);
const HOUR = 3600 * 1000;

test('un perfil nuevo empieza con el cofre lleno', () => {
  const p = defaultProfile();
  assert.equal(p.cofre, 0);
  const st = chestState(p, T0);
  assert.equal(st.full, true);
  assert.equal(st.fill, 1);
  assert.equal(st.coins, CHEST_COINS);
  assert.ok(CHEST_COINS >= 50 && CHEST_COINS <= 150, 'un premio en la línea de los retos diarios');
});

test('se llena poco a poco y avisa de lo que falta', () => {
  const p = defaultProfile();
  p.cofre = T0;
  let st = chestState(p, T0);
  assert.equal(st.full, false);
  assert.equal(st.fill, 0);
  assert.equal(st.msLeft, CHEST_MS);
  st = chestState(p, T0 + CHEST_MS / 4);
  assert.ok(Math.abs(st.fill - 0.25) < 1e-9);
  assert.equal(st.msLeft, (CHEST_MS * 3) / 4);
  assert.equal(st.readyAt, T0 + CHEST_MS);
  st = chestState(p, T0 + CHEST_MS);
  assert.equal(st.full, true);
  // No acumula más de un cofre
  st = chestState(p, T0 + CHEST_MS * 5);
  assert.equal(st.fill, 1);
  assert.equal(st.msLeft, 0);
});

test('recogerlo da las monedas una sola vez y vuelve a empezar', () => {
  const p = defaultProfile();
  p.cofre = T0;
  // Sin llenar, no da nada
  assert.equal(collectChest(p, T0 + HOUR), 0);
  assert.equal(p.monedas, 0);
  assert.equal(p.stats.monedasGanadas, 0);
  const now = T0 + CHEST_MS + 1000;
  assert.equal(collectChest(p, now), CHEST_COINS);
  assert.equal(p.monedas, CHEST_COINS);
  assert.equal(p.stats.monedasGanadas, CHEST_COINS);
  assert.equal(p.cofre, now);
  // Un segundo toque (doble clic) no lo vuelve a dar
  assert.equal(collectChest(p, now), 0);
  assert.equal(collectChest(p, now + HOUR), 0);
  assert.equal(p.monedas, CHEST_COINS);
  assert.equal(chestState(p, now).fill, 0);
  // Y a las 4 horas, otra vez
  assert.equal(collectChest(p, now + CHEST_MS), CHEST_COINS);
  assert.equal(p.monedas, CHEST_COINS * 2);
  assert.equal(p.stats.monedasGanadas - p.stats.monedasGastadas, p.monedas);
});

test('una fecha del futuro (reloj adelantado) cuenta desde ahora', () => {
  const p = defaultProfile();
  p.cofre = T0 + 10 * 24 * HOUR;
  const st = chestState(p, T0);
  assert.equal(st.full, false);
  assert.equal(st.fill, 0);
  assert.equal(st.msLeft, CHEST_MS, 'vuelve a tardar lo de siempre, no diez días');
  assert.equal(p.cofre, T0);
  assert.equal(collectChest(p, T0 + HOUR), 0);
  // Al cargar el perfil también se corrige (y lo que no es una fecha, a 0)
  const far = Date.now() + 365 * 24 * HOUR;
  assert.ok(normalizeProfile({ cofre: far }).cofre <= Date.now());
  assert.equal(normalizeProfile({ cofre: 'mañana' }).cofre, 0);
  assert.equal(normalizeProfile({ cofre: -5 }).cofre, 0);
  assert.equal(normalizeProfile({}).cofre, 0);
});

test('al unir con la nube no se duplica ni se pierde el cofre', () => {
  const now = Date.now();
  // Copia en la nube, de antes de recoger
  const cloud = defaultProfile();
  cloud.stats.monedasGanadas = 500;
  cloud.monedas = 500;
  cloud.cofre = now - CHEST_MS - HOUR;
  cloud.actualizado = now - 2 * HOUR;
  // En este dispositivo se recoge el cofre
  const local = normalizeProfile(JSON.parse(JSON.stringify(cloud)));
  assert.equal(collectChest(local, now - HOUR), CHEST_COINS);
  local.actualizado = now - HOUR;
  for (const [a, b] of [[local, cloud], [cloud, local]]) {
    const m = mergeProfiles(a, b);
    assert.equal(m.cofre, now - HOUR, 'cuenta la última vez que se recogió');
    assert.equal(m.monedas, 500 + CHEST_COINS, 'las monedas del cofre siguen ahí');
    assert.equal(m.stats.monedasGanadas, 500 + CHEST_COINS);
    assert.equal(chestState(m, now).full, false, 'el otro dispositivo no lo puede volver a recoger');
    assert.equal(collectChest(m, now), 0);
    assert.equal(m.monedas, 500 + CHEST_COINS);
  }
  // Un perfil de antes del cofre (sin el campo) no lo reinicia
  const old = JSON.parse(JSON.stringify(cloud));
  delete old.cofre;
  assert.equal(mergeProfiles(old, local).cofre, now - HOUR);
  // Y unir la copia consigo misma no cambia nada
  const again = mergeProfiles(local, local);
  assert.equal(again.monedas, local.monedas);
  assert.equal(again.cofre, local.cofre);
});
