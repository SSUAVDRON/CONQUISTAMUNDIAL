// Final con aviso (doc-2.8) y objetivos de la partida (A6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { CONFIG, RES } from '../src/config.js';
import { GUIDED_ORDER, NORMAL_ORDER, ObjectiveTracker, objectiveDone, objectiveProgress, objectiveText } from '../src/objetivos.js';

/** Tres naciones (A humana) ya en juego, sin bots que las muevan. */
function partida(seed = 11) {
  const map = generateMap(220 * RES, 130 * RES, seed);
  const game = new Game({ map, seed });
  const a = game.addPlayer('A', [255, 0, 0], true);
  const b = game.addPlayer('B', [0, 255, 0], false);
  const c = game.addPlayer('C', [0, 0, 255], false);
  game.human = a;
  game.start();
  for (const p of [a, b, c]) assert.ok(game.spawnPlayer(p, game.findSpawnTile()));
  while (game.phase === 'spawn') game.tick();
  return { game, a, b, c };
}

/** La victoria por dominio, justo por debajo de lo que tiene `p` (el resto, muy lejos). */
function dominioPara(game, p) {
  game.rules.winShare = (p.tiles * 0.98) / game.map.landCount;
}

test('dominio: al llegar hay que aguantarlo dominionHoldTicks; entonces gana', () => {
  const { game, a, b, c } = partida();
  a.troops = b.troops = c.troops = 0; // nadie se mueve
  for (const p of [b, c]) while (p.tiles >= a.tiles) a.tiles++; // A, el más grande
  dominioPara(game, a);
  game.tick();
  assert.ok(game.dominion, 'empieza la cuenta atrás');
  assert.equal(game.dominion.id, a.id);
  assert.equal(game.phase, 'playing', 'no gana en el acto');
  assert.equal(game.dominionLeft(), Math.ceil(CONFIG.dominionHoldTicks / 10));
  assert.ok(game.eventLog.some((e) => /aguántalo/.test(e.text)), 'aviso a quien lo tiene');
  for (let i = 0; i < CONFIG.dominionHoldTicks - 2; i++) game.tick();
  assert.equal(game.phase, 'playing', 'aún no');
  for (let i = 0; i < 3 && game.phase !== 'ended'; i++) game.tick();
  assert.equal(game.phase, 'ended');
  assert.equal(game.winner, a);
  assert.equal(game.winReason, 'dominio');
});

test('dominio: si baja del objetivo, la cuenta atrás se cancela (y vuelve a empezar de cero)', () => {
  const { game, a, b, c } = partida();
  a.troops = b.troops = c.troops = 0;
  for (const p of [b, c]) while (p.tiles >= a.tiles) a.tiles++;
  dominioPara(game, a);
  game.tick();
  const since = game.dominion.since;
  for (let i = 0; i < 50; i++) game.tick();
  // Pierde terreno: ya no llega
  game.rules.winShare = (a.tiles * 1.5) / game.map.landCount;
  game.tick();
  assert.equal(game.dominion, null, 'cancelada');
  assert.ok(game.eventLog.some((e) => /se cancela/.test(e.text)));
  // Vuelve a llegar: plazo nuevo
  dominioPara(game, a);
  game.tick();
  assert.ok(game.dominion && game.dominion.since > since, 'cuenta atrás nueva');
  assert.equal(game.phase, 'playing');
});

test('dominio: avisos previos al 70 % y al 90 % del objetivo, una sola vez', () => {
  const { game, a, b, c } = partida();
  a.troops = b.troops = c.troops = 0;
  for (const p of [b, c]) while (p.tiles >= a.tiles) a.tiles++;
  game.rules.winShare = a.tiles / game.map.landCount / 0.92; // A está al 92 % del objetivo
  for (let i = 0; i < 20; i++) game.tick();
  const avisos = game.eventLog.filter((e) => /del mundo: al/.test(e.text));
  assert.equal(avisos.length, 2, 'uno por umbral (70 % y 90 %)');
  assert.equal(game.dominion, null);
});

test('último en pie: gana en el acto, sin cuenta atrás', () => {
  const { game, a, b, c } = partida();
  for (const p of [b, c]) {
    for (let t = 0; t < game.owner.length; t++) if (game.owner[t] === p.id) game.setOwner(t, a.id);
  }
  for (let i = 0; i < 3 && game.phase !== 'ended'; i++) game.tick();
  assert.equal(game.phase, 'ended');
  assert.equal(game.winner, a);
  assert.ok(['ultimo', 'dominio'].includes(game.winReason));
});

test('quien elimina a una colonia o a una nación lo lleva en sus estadísticas', () => {
  const { game, a, b } = partida();
  b.weak = true; // B, una colonia
  for (let t = 0; t < game.owner.length; t++) if (game.owner[t] === b.id) {
    game.setOwner(t, a.id);
    b.lastConqueredBy = a.id;
  }
  for (let i = 0; i < 3; i++) game.tick();
  assert.equal(a.stats.colonies, 1);
  assert.equal(a.stats.nations, 0);
});

// ------------------------------------------------------------- objetivos

/** Una partida de mentira con lo que leen los objetivos. */
function falsa({ tiles = 0, land = 1000, capital = null, colonies = 0, nations = 0, cities = 0, place = 50 } = {}) {
  const h = { id: 1, tiles, capital, stats: { colonies, nations } };
  const others = Array.from({ length: place - 1 }, (_, i) => ({ id: i + 2, alive: true, tiles: tiles + 1 + i, weak: false }));
  const g = {
    map: { landCount: land },
    rules: { capitals: true, winShare: 0.5 },
    buildings: Array.from({ length: cities }, () => ({ owner: 1, kind: 'city' })),
    players: [null, { ...h, alive: true, weak: false }, ...others],
    winner: null,
    winningAlliance: null,
  };
  g.players[1] = Object.assign(h, { alive: true, weak: false });
  return { g, h };
}

test('objetivos: cada uno se cumple con lo que pide', () => {
  let { g, h } = falsa();
  assert.equal(objectiveDone('ayto', g, h), false);
  ({ g, h } = falsa({ capital: { up: 0 } }));
  assert.equal(objectiveDone('ayto', g, h), true);
  ({ g, h } = falsa({ tiles: 5, land: 1000 }));
  assert.equal(objectiveProgress('crecer', g, h), 0.5, '0,5 % de 1 %');
  ({ g, h } = falsa({ tiles: 12, land: 1000 }));
  assert.equal(objectiveDone('crecer', g, h), true);
  ({ g, h } = falsa({ colonies: 1 }));
  assert.equal(objectiveDone('colonia', g, h), true);
  ({ g, h } = falsa({ cities: 1 }));
  assert.equal(objectiveDone('ciudad', g, h), true);
  ({ g, h } = falsa({ capital: { up: 1 } }));
  assert.equal(objectiveProgress('nivel', g, h), 0.5);
  ({ g, h } = falsa({ place: 10 }));
  assert.equal(objectiveDone('top10', g, h), true);
  ({ g, h } = falsa({ place: 11 }));
  assert.equal(objectiveDone('top10', g, h), false);
  assert.match(objectiveText('victoria', g), /50 %/);
});

test('objetivos: el seguidor salta los ya cumplidos y avisa de los que se acaban de cumplir', () => {
  const t = new ObjectiveTracker(NORMAL_ORDER);
  let { g, h } = falsa();
  let st = t.update(g, h);
  assert.equal(st.current, 'crecer');
  assert.deepEqual(st.justDone, []);
  // Ya tenía el 1 % y una colonia: los dos de golpe
  ({ g, h } = falsa({ tiles: 20, colonies: 1 }));
  st = t.update(g, h);
  assert.deepEqual(st.justDone, ['crecer', 'colonia']);
  assert.equal(st.current, 'ciudad');
  assert.equal(st.index, 2);
  assert.ok(!NORMAL_ORDER.includes('ayto') && !GUIDED_ORDER.includes('ayto'), 'el ayuntamiento se funda solo (doc-2.10)');
  // La guiada: cinco pasos
  assert.equal(GUIDED_ORDER.length, 5);
  const gt = new ObjectiveTracker(GUIDED_ORDER);
  assert.equal(gt.update(g, h).total, 5);
});

// ------------------------------------------------------------- botín (doc-2.9)

test('botín: quien elimina a alguien se queda con CONFIG.lootShare de su oro, y la previsión lo dice', () => {
  const { game, a, b } = partida();
  b.gold = 100000;
  const tile = [...game.map.landTiles].find((t) => game.owner[t] === b.id);
  assert.equal(game.attackPreview(a, tile, 10).loot, Math.floor(100000 * CONFIG.lootShare));
  for (let t = 0; t < game.owner.length; t++) if (game.owner[t] === b.id) {
    game.setOwner(t, a.id);
    b.lastConqueredBy = a.id;
  }
  const left = b.gold; // (al tomar su ayuntamiento ya se llevó una parte)
  game.tick();
  assert.equal(b.alive, false);
  // (el de la eliminación; tomar su capital estratégica da además su recompensa aparte)
  const fx = game.effects.find((e) => e.kind === 'loot' && e.owner === a.id);
  assert.ok(fx, 'lluvia de monedas del botín');
  assert.equal(fx.gold, Math.floor(left * CONFIG.lootShare));
});

test('una colonia no atesora más oro del que da su tamaño', () => {
  const { game, b } = partida();
  b.weak = true;
  b.gold = 1e9;
  game.tick();
  const area = b.tiles / ((RES / 2) ** 2);
  assert.ok(b.gold <= CONFIG.colonyGoldPerArea * area + 1, `oro ${b.gold} con área ${area}`);
});
