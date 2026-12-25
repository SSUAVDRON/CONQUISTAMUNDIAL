// Fase 4 del plan: el puesto en el HUD, el filtro de avisos, el «＋» de las
// tarjetas de combate y el ayuntamiento que se funda solo (doc-2.10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { RES } from '../src/config.js';
import { eventRelevant, hudRank, placement } from '../src/resumen.js';
import { cleanIntent } from '../src/multiplayer.js';

/** Cinco naciones (la primera, humana) y una colonia, ya en juego. */
function partida(seed = 21) {
  const map = generateMap(220 * RES, 130 * RES, seed);
  const game = new Game({ map, seed });
  const ps = ['A', 'B', 'C', 'D', 'E'].map((n, i) => game.addPlayer(n, [40 * i, 80, 200 - 30 * i], i === 0));
  game.addColonies(1);
  game.human = ps[0];
  game.start();
  const spawn = { done: 0 };
  for (const p of ps) if (game.spawnPlayer(p, game.findSpawnTile())) spawn.done++;
  return { game, ps, spawn };
}

test('puesto en el HUD: nada durante el despliegue; después, el del informe final sobre todas las naciones', () => {
  const { game, ps } = partida();
  assert.equal(hudRank(game, ps[0]), null, 'en el despliegue no hay puesto (antes salía «91.º / 90»)');
  while (game.phase === 'spawn') game.tick();
  game.bots.length = 0;
  const r = hudRank(game, ps[0]);
  assert.deepEqual(r, placement(game, ps[0]));
  assert.equal(r.of, 5, 'las cinco naciones (la colonia no cuenta)');
  // Eliminada: sigue contando sobre el mismo total y nunca pasa de él
  for (let t = 0; t < game.owner.length; t++) if (game.owner[t] === ps[0].id) game.setOwner(t, ps[1].id);
  for (let i = 0; i < 3; i++) game.tick();
  assert.equal(ps[0].alive, false);
  const r2 = hudRank(game, ps[0]);
  assert.equal(r2.of, 5);
  assert.ok(r2.place <= r2.of, `${r2.place}.º de ${r2.of}`);
});

test('avisos: salen los que te tocan a ti o a tus aliados; el primero de la tabla, no por serlo', () => {
  const { game, ps } = partida();
  while (game.phase === 'spawn') game.tick();
  const [a, b, c, d, e] = ps;
  // Tamaños: B, C y D arriba; E, el más pequeño
  b.tiles = 900;
  c.tiles = 800;
  d.tiles = 700;
  e.tiles = 1;
  a.tiles = 2;
  const nbs = game.neighborSummaryView(a).counts;
  assert.equal(eventRelevant(game, a, [a.id]), true, 'tú');
  if (!nbs.has(b.id)) assert.equal(eventRelevant(game, a, [b.id]), false, 'el primero, si no es vecino');
  if (!nbs.has(e.id)) assert.equal(eventRelevant(game, a, [e.id]), false, 'uno pequeño y lejano: solo a la campana');
  a.allies.add(e.id);
  assert.equal(eventRelevant(game, a, [e.id]), true, 'un aliado');
  assert.equal(eventRelevant(null, a, [e.id]), true, 'sin partida, todo');
});

test('«＋» de la tarjeta de combate: otro envío con tu % al mismo ataque (también en línea)', () => {
  const { game, ps } = partida();
  while (game.phase === 'spawn') game.tick();
  game.bots.length = 0;
  const h = ps[0];
  h.troops = 10000;
  assert.ok(game.launchAttack(h, 0, 1000), 'expansión en marcha');
  const atk = h.attacks.get(0);
  const before = atk.troops;
  const left = h.troops;
  game.queueIntent({ type: 'reinforce', targetId: 0, ratio: 0.5, playerId: h.id });
  game.tick();
  assert.ok(atk.troops > before + 1000, `el ataque crece (${before} → ${atk.troops})`);
  assert.ok(h.troops < left, 'salen de tus tropas');
  // Sin ataque en marcha contra ese objetivo, nada
  assert.equal(game.reinforce(h, ps[3].id, 0.5), false);
  // La orden pasa el filtro de la red
  assert.deepEqual(cleanIntent({ type: 'reinforce', targetId: 3, ratio: 0.25, x: 'basura' }), { type: 'reinforce', targetId: 3, ratio: 0.25 });
});

test('ayuntamiento (doc-2.10): todas las naciones lo tienen al empezar, también en una partida en línea con varios jugadores', () => {
  const map = generateMap(220 * RES, 130 * RES, 5);
  const game = new Game({ map, seed: 5 });
  const a = game.addPlayer('A', [255, 0, 0], true);
  const b = game.addPlayer('B', [0, 0, 255], true);
  game.human = a;
  game.start();
  game.spawnPlayer(a, game.findSpawnTile());
  game.spawnPlayer(b, game.findSpawnTile());
  while (game.phase === 'spawn') game.tick();
  for (const p of [a, b]) {
    assert.ok(p.capital, `${p.name} tiene ayuntamiento`);
    assert.equal(p.capital.tile, p.spawnTile);
    assert.equal(game.capitalMoveLeft(p), 0, 'puede mudarlo ya');
  }
});
