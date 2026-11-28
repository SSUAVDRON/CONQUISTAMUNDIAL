// DEV09: información para elegir una inversión. La ficha de la mejora de la
// capital da una amortización orientativa (y separa oro, banco y murallas), y
// al terminar una obra el aviso dice qué ha cambiado del ingreso y del techo.
// (doc-2.5: el pueblo ya no existe.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RES } from '../src/config.js';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { buildingCard } from '../src/fichas.js';
import { casillaPara, terminarObras, fundarCapitales } from './ayuda.js';

function playing(seed = 31) {
  const map = generateMap(160 * RES, 100 * RES, seed);
  const game = new Game({ map, seed });
  const h = game.addPlayer('Tú', [40, 120, 255], true);
  game.human = h;
  game.start();
  game.spawnPlayer(h, game.findSpawnTile());
  while (game.phase === 'spawn') game.tick();
  fundarCapitales(game);
  return { game, h };
}

test('amortización: sin ingreso directo no hay cifra; la capital separa oro, banco y murallas', () => {
  const { game, h } = playing(32);
  for (const kind of ['fort', 'sam', 'silo']) assert.equal(buildingCard(game, h, kind).payback, undefined, kind);
  const cap = buildingCard(game, h, 'capUp');
  assert.deepEqual(cap.gives.slice(0, 3).map((g) => g.label), ['Oro pasivo', 'Banco de tropas', 'Murallas']);
  assert.ok(cap.payback && cap.payback.seconds > 0, 'la mejora de la capital se amortiza por su oro');
  assert.match(cap.payback.note, /banco y las murallas son aparte/);
});

test('obra terminada: el aviso dice qué cambia del oro y del techo, con las cifras del motor', () => {
  const { game, h } = playing(33);
  const events = [];
  game.onEvent = (e) => events.push(e.text);
  h.gold = 1e7;
  // La mejora de la capital: oro y banco (y abre la ciudad, doc-2.5)
  h.troops = h.maxTroops();
  assert.ok(game.build(h, 'capUp', -1), 'empieza la mejora');
  h.capital.work.end = game.ticks;
  game._updateSites();
  const cap = events.find((t) => /Capital a nivel 1/.test(t));
  assert.ok(cap, events.join(' | '));
  assert.match(cap, /\/s de oro/);
  assert.match(cap, /de banco/);
  // Una ciudad: el techo
  events.length = 0;
  assert.ok(game.build(h, 'city', casillaPara(game, h, 'city')));
  terminarObras(game);
  const done = events.find((t) => /^Ciudad terminada/.test(t));
  assert.ok(done, events.join(' | '));
  assert.match(done, /de techo/);
});
