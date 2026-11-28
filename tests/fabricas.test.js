// doc-2.4: fábricas con 3 conexiones, trenes con rendimiento decreciente,
// oro de las capitales decreciente y mejora del edificio más cercano de su tipo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { buildNow, terminarObras, DOC } from './ayuda.js';
import { CONFIG, RES } from '../src/config.js';
import { MECH } from '../src/mecanicas.js';
import { POI } from '../src/estrategia.js';

/** A con un buen trozo de tierra propia (casillas a menos de `r` de su salida) y oro de sobra. */
function setup(r = 30 * RES, seed = 11) {
  const map = generateMap(260 * RES, 160 * RES, seed);
  const game = new Game({ map, seed, rules: { ...DOC, winShare: 0.95 } });
  const a = game.addPlayer('A', [255, 0, 0], true);
  const b = game.addPlayer('B', [0, 0, 255], false);
  game.start();
  const body = map.landBodySizes.indexOf(Math.max(...map.landBodySizes));
  const inland = [...map.landTiles].filter((t) => map.landBody[t] === body && !map.coastal[t]);
  const ta = inland[Math.floor(inland.length / 2)];
  assert.ok(game.spawnPlayer(a, ta));
  game.spawnPlayer(b, game.findSpawnTile());
  while (game.phase === 'spawn') game.tick();
  game.bots.length = 0;
  const ax = map.x(ta);
  const ay = map.y(ta);
  for (const t of map.landTiles) {
    if (map.landBody[t] !== body || game.owner[t]) continue;
    const dx = map.x(t) - ax;
    const dy = map.y(t) - ay;
    if (dx * dx + dy * dy <= r * r) game.setOwner(t, a.id);
  }
  a.gold = 1e10;
  return { map, game, a, b, ta, body };
}

/** Casilla propia a (dx, dy) de `t` donde se puede construir `kind` (buscando un poco alrededor). */
function near(game, p, t, dx, dy, kind) {
  const map = game.map;
  for (let k = 0; k < 6 * RES; k++) {
    for (const [ox, oy] of [[0, 0], [k, 0], [-k, 0], [0, k], [0, -k]]) {
      const x = map.x(t) + dx + ox;
      const y = map.y(t) + dy + oy;
      if (x < 0 || y < 0 || x >= map.width || y >= map.height) continue;
      const u = map.index(x, y);
      if (game.owner[u] === p.id && game.canBuild(p, kind, u).ok && !game.upgradeTarget(p, kind, u)) return u;
    }
  }
  return -1;
}

test('una fábrica tiende como mucho 3 vías (las 3 estaciones más cercanas)', () => {
  const { game, a, ta } = setup();
  assert.equal(CONFIG.railMaxPerFactory, 3);
  assert.ok(buildNow(game, a, 'factory', ta), 'fábrica');
  const S = 5 * RES;
  const spots = [[S, 0], [-S, 0], [0, S], [0, -S], [S, S], [-S, -S]];
  let built = 0;
  for (const [dx, dy] of spots) {
    const t = near(game, a, ta, dx, dy, 'city');
    if (t >= 0 && buildNow(game, a, 'city', t)) built++;
  }
  assert.ok(built >= 5, `al menos 5 ciudades al alcance (${built})`);
  for (let i = 0; i < CONFIG.railRefresh + 1; i++) game.tick();
  const f = game.buildings.find((x) => x.kind === 'factory' && x.owner === a.id);
  const mine = game.rails.filter((r) => r.factory === f);
  assert.equal(mine.length, 3, 'tres vías');
  // Son las más cercanas
  const links = game.railLinks(f);
  const lens = links.map((l) => l.len);
  const map = game.map;
  const all = game.buildings
    .filter((s) => s !== f && s.kind === 'city' && s.level)
    .map((s) => Math.abs(map.x(s.tile) - map.x(f.tile)) + Math.abs(map.y(s.tile) - map.y(f.tile)))
    .sort((x, y) => x - y);
  assert.deepEqual(lens.sort((x, y) => x - y), all.slice(0, 3));
});

test('con muchas fábricas cada tren rinde menos (doc-2.4)', () => {
  const { game, a, ta } = setup();
  assert.ok(buildNow(game, a, 'factory', ta));
  const ct = near(game, a, ta, 6 * RES, 0, 'city');
  assert.ok(ct >= 0 && buildNow(game, a, 'city', ct));
  const factory = game.buildingAt.get(ta);
  const city = game.buildingAt.get(ct);
  const ride = () => {
    const g0 = a.gold;
    game._trainArrive({ factory, station: city }, city);
    return a.gold - g0;
  };
  const one = ride();
  assert.ok(Math.abs(one - MECH.trainRewards.self * a.goldMult * (1 + a.mods.trade + a.mods.factoryBonus)) < 1e-6, 'con una fábrica, el precio entero');
  a.active.factory = 11;
  const many = ride();
  assert.ok(Math.abs(many - one / (1 + CONFIG.trainDiminish * 10)) < 1e-6, 'con 11, dividido entre 1 + 0,3');
  assert.ok(many < one * 0.8);
});

test('el oro de las capitales que controlas crece cada vez menos (doc-2.4)', () => {
  const { game, a, ta } = setup();
  const map = game.map;
  const own = [...map.landTiles].filter((t) => game.owner[t] === a.id && t !== ta);
  const gold = (n) => {
    game.points = own.slice(0, n).map((tile, i) => ({ id: 900 + i, kind: 'capital', tile, x: map.x(tile), y: map.y(tile), nation: 0, active: 0 }));
    game.pointAt = new Map(game.points.map((pt) => [pt.tile, pt]));
    game._refreshMods(a);
    return a.mods.gold;
  };
  const g0 = gold(0);
  const g1 = gold(1) - g0;
  const g10 = gold(10) - g0;
  const g40 = gold(40) - g0;
  assert.ok(Math.abs(g1 - POI.capitalGold / (1 + POI.capitalGoldFalloff)) < 1e-9);
  assert.ok(g10 < 10 * g1 && g10 > 5 * g1, `10 capitales: +${Math.round(g10 * 100)} %`);
  assert.ok(g40 < 0.55, `40 capitales: +${Math.round(g40 * 100)} % (antes +200 %)`);
});

test('tocar junto a tu antimisiles lo mejora aunque haya otro edificio más cerca en la lista', () => {
  const { game, a, ta } = setup();
  assert.ok(buildNow(game, a, 'city', ta), 'ciudad primero (va antes en la lista)');
  const st = near(game, a, ta, CONFIG.buildingMinDist + 2, 0, 'sam');
  assert.ok(st >= 0 && buildNow(game, a, 'sam', st), 'antimisiles al lado');
  const sam = game.buildingAt.get(st);
  const map = game.map;
  // Una casilla entre los dos, más cerca del antimisiles
  const x = Math.round(map.x(st) - (map.x(st) - map.x(ta)) * 0.3);
  const y = Math.round(map.y(st) - (map.y(st) - map.y(ta)) * 0.3);
  const tap = map.index(x, y);
  assert.ok(!game.buildingAt.has(tap));
  assert.equal(game.upgradeTarget(a, 'sam', tap), sam);
  const check = game.canBuild(a, 'sam', game.snapBuildTile(a, 'sam', tap));
  assert.ok(check.ok && check.upgrade === sam, check.reason);
  assert.ok(buildNow(game, a, 'sam', game.snapBuildTile(a, 'sam', tap)));
  assert.equal(sam.level, 2, 'sube a nivel 2');
  assert.equal(game.samShots(sam), CONFIG.samShots + CONFIG.samShotsPerLevel);
});

test('desde el nivel 2 los edificios del jugador suben solos al tener el oro (y se pueden pausar)', () => {
  const { game, a, b, ta } = setup();
  assert.ok(buildNow(game, a, 'city', ta));
  const city = game.buildingAt.get(ta);
  a.gold = 1e10;
  for (let i = 0; i < 60; i++) game.tick();
  assert.equal(city.level, 1, 'el 1 → 2 no es automático');
  assert.ok(buildNow(game, a, 'city', ta), 'a nivel 2 a mano');
  assert.equal(city.level, 2);
  for (let i = 0; i < 25; i++) game.tick();
  assert.equal(city.target, 3, 'a los pocos turnos empieza solo el 2 → 3');
  terminarObras(game);
  assert.equal(city.level, 3);
  // Pausada: no sube
  game.queueIntent({ type: 'autoUpgrade', tile: ta, on: false, playerId: a.id });
  for (let i = 0; i < 45; i++) game.tick();
  assert.equal(city.autoOff, true);
  assert.equal(city.target, 0, 'en pausa no sube');
  game.queueIntent({ type: 'autoUpgrade', tile: ta, on: true, playerId: a.id });
  for (let i = 0; i < 45; i++) game.tick();
  assert.equal(city.target, 4, 'al reanudar, sigue');
  // Sin oro, nada
  terminarObras(game);
  a.gold = 0;
  for (let i = 0; i < 45; i++) game.tick();
  assert.equal(city.target, 0);
  assert.equal(city.level, 4);
  // Los bots no (tienen su propia lógica)
  assert.equal(b.isHuman, false);
});

test('las mejoras automáticas solo usan oro de sobra y se apagan todas con el ajuste', () => {
  const { game, a, ta } = setup();
  a.gold = 1e10;
  assert.ok(buildNow(game, a, 'city', ta));
  assert.ok(buildNow(game, a, 'city', ta), 'nivel 2 a mano');
  const city = game.buildingAt.get(ta);
  const cost = game.upgradeCost(a, city);
  // Le llega para pagarla pero no le sobra: no la paga sola
  a.gold = cost * 1.5;
  for (let i = 0; i < 25; i++) game.tick();
  assert.equal(city.target, 0, 'con menos del doble del precio, no gasta');
  // Todas apagadas: tampoco con mucho oro
  game.queueIntent({ type: 'autoUpgrade', all: true, on: false, playerId: a.id });
  a.gold = 1e10;
  for (let i = 0; i < 45; i++) game.tick();
  assert.equal(a.autoUpgrade, false);
  assert.equal(city.target, 0, 'apagadas: no sube sola');
  game.queueIntent({ type: 'autoUpgrade', all: true, on: true, playerId: a.id });
  const events = [];
  game.onEvent = (e) => events.push(e);
  for (let i = 0; i < 45; i++) game.tick();
  assert.equal(city.target, 3, 'encendidas otra vez: sube');
  const ev = events.find((e) => e.autoUp);
  assert.ok(ev && ev.autoUp.kind === 'city' && ev.autoUp.level === 3 && ev.autoUp.price > 0, 'el aviso lleva lo pagado (para enseñarlo junto al oro)');
});
