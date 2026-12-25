// La foto de una partida en línea, en el dispositivo (src/foto-enlinea.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ponIdb } from './ayuda-idb.js';
import { mkGame } from './arnes-red.js';
import { stateHash } from '../src/multiplayer.js';
import { revive } from '../src/partida-guardada.js';
import { CADUCA_ENLINEA_MS, guardaEnLinea, hazEnLinea, idEnLinea, leeEnLinea, limpiaEnLinea, olvidaEnLinea } from '../src/foto-enlinea.js';

const red = () => ({ term: 0, forks: [], hostPeer: 'a', histFrom: 1, historia: [[3, [{ type: 'x' }]]] });
const idb = ponIdb();
test.after(() => idb.quita());

test('cada partida, sala, ronda y jugador tiene su foto', () => {
  const s = { code: 'abcde', peer: 'K1', payload: { seed: -1, ronda: 2 } };
  assert.equal(idEnLinea(s), 'abcde.2.4294967295.K1');
  assert.notEqual(idEnLinea(s), idEnLinea({ ...s, peer: 'K2' }), 'dos pestañas en la misma sala no se pisan');
  assert.equal(idEnLinea({ ...s, payload: { seed: 7 } }), 'abcde.1.7.K1');
});

test('se guarda, se lee y revive la misma partida; y se olvida', async () => {
  const g = mkGame(2);
  for (let i = 0; i < 40; i++) g.tick();
  const f = hazEnLinea(g, { id: 'p1', red: red(), extra: { camara: 1 } }, { reglas: 'r1' });
  assert.equal(await guardaEnLinea(f), true);
  const leida = await leeEnLinea('p1', { reglas: 'r1' });
  assert.deepEqual(leida.red, red());
  assert.deepEqual(leida.extra, { camara: 1 });
  const vuelta = revive(leida.partida, mkGame(2).map);
  assert.equal(vuelta.ticks, 40);
  assert.equal(stateHash(vuelta), stateHash(g));
  assert.equal(await leeEnLinea('p2', { reglas: 'r1' }), null, 'la de otra partida no sirve');
  assert.equal(await leeEnLinea('p1', { reglas: 'r2' }), null, 'ni con otras reglas');
  assert.equal(await leeEnLinea('p1', { reglas: 'r1', ahora: Date.now() + CADUCA_ENLINEA_MS + 1000 }), null, 'ni pasado el tiempo de volver');
  await olvidaEnLinea('p1');
  assert.equal(await leeEnLinea('p1', { reglas: 'r1' }), null);
  assert.equal(idb.rows.size, 0, 'no queda nada en el dispositivo');
});

test('sin nada fiable que guardar, no hay foto', () => {
  const g = mkGame(2);
  assert.equal(hazEnLinea(g, { id: 'p1', red: null }, { reglas: 'r1' }), null);
});

test('las viejas de otras partidas se borran; las de otra pestaña que sigue jugando, no', async () => {
  const g = mkGame(2);
  const ahora = Date.now();
  await guardaEnLinea(hazEnLinea(g, { id: 'vieja', red: red() }, { reglas: 'r1', ahora: ahora - CADUCA_ENLINEA_MS - 1 }));
  await guardaEnLinea(hazEnLinea(g, { id: 'otra', red: red() }, { reglas: 'r1', ahora: ahora - 60e3 }));
  await limpiaEnLinea({ ahora });
  assert.equal([...idb.rows.keys()].filter((k) => k.includes('vieja')).length, 0);
  assert.ok(await leeEnLinea('otra', { reglas: 'r1' }));
  await olvidaEnLinea('otra');
});
