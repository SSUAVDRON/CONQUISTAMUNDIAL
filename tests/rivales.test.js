// Rivales en línea en el despliegue: quiénes son (los otros humanos, no los
// bots ni tu compañero de nación), cuántos han elegido ya sitio y la línea del
// panel del despliegue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RES } from '../src/config.js';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { hasSpawn, onlineRivals, rivalSpawnCount, rivalSpawnText, shortName } from '../src/rivales.js';

function setup(humans) {
  const map = generateMap(120 * RES, 80 * RES, 11);
  const game = new Game({ map, seed: 11 });
  const hs = [];
  for (let i = 0; i < humans; i++) hs.push(game.addPlayer(`Jugador ${i + 1}`, [40 * i, 120, 200], true));
  game.addBots(4);
  game.human = hs[0];
  game.start();
  return { game, hs };
}

test('contra la IA no hay rivales en línea (los bots no cuentan)', () => {
  const { game } = setup(1);
  assert.deepEqual(onlineRivals(game), []);
  assert.deepEqual(rivalSpawnCount(game), { placed: 0, choosing: 0, total: 0 });
  assert.equal(rivalSpawnText(rivalSpawnCount(game)), '');
});

test('en línea: los otros humanos, primero eligiendo y luego colocados', () => {
  const { game, hs } = setup(3);
  assert.equal(game.phase, 'spawn');
  const rivals = onlineRivals(game);
  assert.deepEqual(rivals, [hs[1], hs[2]], 'los otros dos humanos, no tú');
  assert.ok(rivals.every((p) => !hasSpawn(p)));
  assert.equal(rivalSpawnText(rivalSpawnCount(game)), '2 rivales eligiendo sitio');
  // Uno elige sitio
  assert.ok(game.spawnPlayer(hs[1], game.findSpawnTile()));
  assert.ok(hasSpawn(hs[1]));
  assert.deepEqual(rivalSpawnCount(game), { placed: 1, choosing: 1, total: 2 });
  assert.equal(rivalSpawnText(rivalSpawnCount(game)), '1 rival colocado · 1 eligiendo');
  // Y el otro
  assert.ok(game.spawnPlayer(hs[2], game.findSpawnTile()));
  assert.equal(rivalSpawnText(rivalSpawnCount(game)), 'Los 2 rivales ya han elegido su sitio');
  // Tu propia salida no cuenta como rival
  assert.ok(game.spawnPlayer(hs[0], game.findSpawnTile()));
  assert.equal(rivalSpawnCount(game).total, 2);
});

test('un rival eliminado deja de contar; los textos de uno solo', () => {
  const { game, hs } = setup(2);
  assert.equal(rivalSpawnText(rivalSpawnCount(game)), 'Tu rival aún está eligiendo');
  game.spawnPlayer(hs[1], game.findSpawnTile());
  assert.equal(rivalSpawnText(rivalSpawnCount(game)), 'Tu rival ya ha elegido su sitio');
  hs[1].alive = false;
  assert.deepEqual(onlineRivals(game), []);
});

test('nombres largos se acortan para la etiqueta del mapa', () => {
  assert.equal(shortName('Lucía_88'), 'Lucía_88');
  assert.equal(shortName('Un nombre larguísimo de verdad'), 'Un nombre largu…');
  assert.equal(shortName('Un nombre larguísimo de verdad').length, 16);
  assert.equal(shortName(null), '');
});
