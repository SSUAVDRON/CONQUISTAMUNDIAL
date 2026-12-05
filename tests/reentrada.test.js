// Partida guardada para volver a entrar tras recargar (sessionStorage).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIdentity } from '../src/firma.js';
import { saveSession, loadSession, touchSession, clearSession, SESSION_MAX_AGE_MS } from '../src/reentrada.js';

function fakeStore() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), size: () => m.size };
}

async function sample() {
  const ident = await createIdentity();
  const payload = { seed: 7, ronda: 1, settings: { mapSize: 'mundo', bots: 4 }, players: [{ peer: 'Kaaaaaaaaaaaaaaa', name: 'Ana' }, { peer: ident.id, name: 'Yo' }] };
  return { ident, data: { version: 'v1', code: 'abcde', peer: ident.id, key: await ident.save(), payload, hostPeer: 'Kaaaaaaaaaaaaaaa' } };
}

test('se guarda, se recupera con la misma identidad y se borra', async () => {
  const store = fakeStore();
  const { ident, data } = await sample();
  assert.ok(saveSession(data, { now: 1000, store }));
  const got = loadSession('v1', { now: 5000, store });
  assert.equal(got.code, 'abcde');
  assert.equal(got.hostPeer, 'Kaaaaaaaaaaaaaaa');
  assert.deepEqual(got.payload, data.payload);
  // Con la clave guardada, la página recargada es el mismo jugador para los demás
  const again = await createIdentity(got.key);
  assert.equal(again.id, ident.id);
  clearSession({ store });
  assert.equal(loadSession('v1', { now: 5000, store }), null);
});

test('no se ofrece si es de otra versión, vieja o está estropeada (y se borra)', async () => {
  const { data } = await sample();
  let store = fakeStore();
  saveSession(data, { now: 1000, store });
  assert.equal(loadSession('v2', { now: 2000, store }), null, 'otra versión del juego');
  assert.equal(store.size(), 0);
  store = fakeStore();
  saveSession(data, { now: 1000, store });
  assert.equal(loadSession('v1', { now: 1000 + SESSION_MAX_AGE_MS + 1, store }), null, 'demasiado tiempo');
  assert.equal(store.size(), 0);
  // Mientras se juega se renueva la hora: sigue valiendo
  store = fakeStore();
  saveSession(data, { now: 1000, store });
  touchSession({ now: 1000 + SESSION_MAX_AGE_MS, store });
  assert.ok(loadSession('v1', { now: 1000 + SESSION_MAX_AGE_MS + 5000, store }));
  for (const bad of [{ ...data, peer: 'x' }, { ...data, key: null }, { ...data, code: '../x' }, { ...data, payload: { ...data.payload, players: [] } }, { ...data, hostPeer: 5 }]) {
    store = fakeStore();
    saveSession(bad, { now: 1000, store });
    assert.equal(loadSession('v1', { now: 2000, store }), null);
  }
  store = fakeStore();
  store.setItem('trinchera.partida', '{no es json');
  assert.equal(loadSession('v1', { now: 2000, store }), null);
  assert.equal(store.size(), 0);
});

test('sin almacenamiento (bloqueado) no falla: simplemente no hay vuelta', async () => {
  const { data } = await sample();
  assert.equal(saveSession(data, { store: null }), false);
  assert.equal(loadSession('v1', { store: null }), null);
  const full = { getItem: () => null, setItem: () => { throw new Error('lleno'); }, removeItem: () => {} };
  assert.equal(saveSession(data, { store: full }), false);
  touchSession({ store: full });
  clearSession({ store: null });
});
