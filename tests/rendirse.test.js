// Rendirse: orden determinista (vale en línea), puesto de retirada y sin botín.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { CONFIG, RES } from '../src/config.js';
import { placement, withdrawPlace } from '../src/resumen.js';
import { cleanIntent } from '../src/multiplayer.js';

function partida(seed = 9) {
  const map = generateMap(200 * RES, 120 * RES, seed);
  const game = new Game({ map, seed, rules: { profile: 'clasico' } });
  const h = game.addPlayer('Yo', [255, 0, 0], true);
  game.addBots(6, 'normal', null);
  game.start();
  return { game, h };
}

const vivas = (game, p) => game.players.filter((x) => x && !x.weak && x.alive && x !== p).length;

test('rendirse en partida: te retiras en el puesto de eliminado, tu tierra queda libre y nadie se lleva botín', () => {
  const { game, h } = partida();
  for (let i = 0; i < CONFIG.spawnTicks + 120; i++) game.tick();
  assert.ok(h.alive && h.tiles > 0, 'sigue en pie');
  const antes = withdrawPlace(game, h);
  assert.equal(antes.place, vivas(game, h) + 1, 'detrás de todas las que siguen en pie');
  h.gold = 50000;
  const oro = new Map(game.players.filter(Boolean).map((p) => [p.id, p.income.loot]));
  game.queueIntent({ type: 'surrender', playerId: h.id });
  game.tick();
  game.tick();
  assert.equal(h.alive, false);
  assert.ok(h.surrendered);
  assert.equal(h.tiles, 0);
  assert.ok(!game.owner.includes(h.id), 'ninguna casilla sigue siendo suya');
  assert.ok(!game.buildings.some((b) => b.owner === h.id), 'ni edificios');
  for (const p of game.players) if (p && p !== h) assert.equal(p.income.loot, oro.get(p.id), `${p.name} no se lleva botín`);
  // El puesto final es el de retirada (nadie más cayó en esos dos turnos)
  assert.deepEqual(placement(game, h), antes);
  assert.ok(game.eventLog.some((e) => e.text === '🏳️ Te has rendido'));
});

test('rendirse en el despliegue: fuera al momento y no se le sitúa al empezar', () => {
  const { game, h } = partida(11);
  game.tick();
  game.queueIntent({ type: 'surrender', playerId: h.id });
  game.tick();
  assert.equal(h.alive, false);
  for (let i = 0; i < CONFIG.spawnTicks + 5; i++) game.tick();
  assert.equal(game.phase, 'playing');
  assert.equal(h.alive, false);
  assert.equal(h.tiles, 0);
  assert.ok(!game.owner.includes(h.id));
});

test('la orden de rendirse pasa el filtro del multijugador y no lleva datos de más', () => {
  assert.deepEqual(cleanIntent({ type: 'surrender' }), { type: 'surrender' });
  assert.deepEqual(cleanIntent({ type: 'surrender', playerId: 3, tile: 5 }).type, 'surrender');
});

test('puesto de retirada: tras las vivas y delante de las eliminadas; las colonias no cuentan', () => {
  const P = (id, o) => ({ id, weak: false, alive: true, tiles: 10, ...o });
  const yo = P(1, { tiles: 900 });
  const game = { players: [null, yo, P(2), P(3), P(4, { alive: false, eliminatedTick: 50 }), { id: 5, weak: true, alive: true }] };
  assert.deepEqual(withdrawPlace(game, yo), { place: 3, of: 4 }, 'aunque vayas primero por casillas');
});
