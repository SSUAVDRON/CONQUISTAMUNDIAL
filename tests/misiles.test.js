// Tests de fábricas, silos, misiles y antimisiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { buildNow, terminarObras, DOC } from './ayuda.js';
import { BUILDINGS, CONFIG, RES } from '../src/config.js';

/** Tres naciones en la masa de tierra mayor, ya en juego y con oro de sobra. */
function setup(seed = 11) {
  const map = generateMap(240 * RES, 140 * RES, seed);
  // Victoria al 90 %: B crece mucho (para tener qué arrasar) y no debe ganar la partida
  const game = new Game({ map, seed, rules: { ...DOC, winShare: 0.9 } });
  const a = game.addPlayer('A', [255, 0, 0], true);
  const b = game.addPlayer('B', [0, 0, 255], false);
  const c = game.addPlayer('C', [0, 255, 0], false);
  game.start();
  const body = map.landBodySizes.indexOf(Math.max(...map.landBodySizes));
  const inland = [...map.landTiles].filter((t) => map.masaTierra(t) === body && !map.coastal[t]);
  const ta = inland[Math.floor(inland.length * 0.2)];
  const tb = inland.find((t) => {
    const d = Math.hypot(map.x(t) - map.x(ta), map.y(t) - map.y(ta));
    return d > 40 * RES && d < 80 * RES && game.owner[t] === 0;
  });
  assert.ok(game.spawnPlayer(a, ta) && game.spawnPlayer(b, tb));
  game.spawnPlayer(c, game.findSpawnTile());
  while (game.phase === 'spawn') game.tick();
  game.bots.length = 0;
  // B crece para tener algo que arrasar
  for (let i = 0; i < 20; i++) {
    b.troops = 1e5;
    game.launchAttack(b, 0, 8000);
    // (la expansión va al ritmo del juego: × paceNeutral del perfil)
    for (let k = 0; k < 100; k++) game.tick();
  }
  for (const atk of [...b.attacks.values()]) game._endAttack(atk);
  a.gold = b.gold = 1e7;
  return { map, game, a, b, c, ta, tb };
}

test('la fábrica no da oro por turno y comparte escalera de precio con los puertos', () => {
  const { game, a, ta } = setup();
  a.mods.factoryCost = 0;
  const before = a.goldPerTick();
  assert.equal(game.buildCost(a, 'factory'), BUILDINGS.factory.base);
  assert.ok(buildNow(game, a, 'factory', ta));
  assert.equal(a.goldPerTick(), before, 'su oro llega con los trenes');
  // Documento (04.2): min(1M, 125k × 2^(nPuerto + nFábrica))
  assert.equal(game.buildCost(a, 'factory'), 250000);
  assert.equal(game.buildCost(a, 'port'), 250000, 'el puerto sube con ella');
  assert.ok(buildNow(game, a, 'factory', ta), 'clic sobre la fábrica = mejorarla');
  assert.equal(game.buildCost(a, 'port'), 500000, 'el nivel también cuenta');
  assert.equal(a.buildings.factory, 1, 'sigue siendo una fábrica');
});

test('sin silo no hay misiles; con silo, el misil arrasa la zona y quita tropas', () => {
  const { map, game, a, b, ta, tb } = setup();
  assert.equal(game.canBuild(a, 'missile', tb).ok, false, 'sin silo no se puede');
  assert.ok(buildNow(game, a, 'silo', ta));
  assert.equal(game.canBuild(a, 'missile', ta).ok, false, 'no se puede atacar territorio propio');

  // B deja de expandirse para medir solo el efecto del misil
  for (const atk of [...b.attacks.values()]) game._endAttack(atk);
  b.regenMult = 0; // sin regenerar mientras vuela, para medir solo las bajas
  const tilesBefore = b.tiles;
  const troopsBefore = b.troops;
  const goldBefore = a.gold;
  assert.ok(buildNow(game, a, 'missile', tb));
  assert.equal(a.gold, goldBefore - BUILDINGS.missile.base);
  assert.equal(game.missiles.length, 1);
  assert.equal(game.canBuild(a, 'missile', tb).ok, false, 'el silo está recargando');
  for (let i = 0; i < 200 && game.missiles.length; i++) game.tick();
  assert.equal(game.missiles.length, 0, 'el misil debería haber llegado');
  assert.ok(b.tiles < tilesBefore - 100, `B debería perder muchas casillas: ${tilesBefore} → ${b.tiles}`);
  assert.ok(b.troops < troopsBefore, 'y tropas');
  assert.equal(game.owner[tb], 0, 'el centro del impacto queda libre');
  assert.ok(game.effects.some((e) => e.kind === 'boom'));
  // doc-2.5: la zona queda arrasada (rojiza) hasta que alguien la reconquista
  assert.equal(game.scorched[tb], 1, 'el centro, arrasado');
  const burnt = [...map.landTiles].filter((t) => game.scorched[t]);
  assert.ok(burnt.length > 100 && burnt.every((t) => game.owner[t] === 0), 'toda la zona arrasada está sin dueño');
  game.setOwner(tb, b.id);
  assert.equal(game.scorched[tb], 0, 'al reconquistarla deja de estar arrasada');
  // El silo vuelve a estar listo tras recargar
  for (let i = 0; i < CONFIG.siloReload; i++) game.tick();
  assert.ok(game.readySilo(a, [...b.border][0]));
});

test('los misiles no dañan a los aliados ni se pueden lanzar contra ellos', () => {
  const { game, a, b, ta, tb } = setup();
  buildNow(game, a, 'silo', ta);
  game.proposeAlliance(a, b);
  game.proposeAlliance(b, a);
  assert.equal(game.canBuild(a, 'missile', tb).ok, false);
});

test('los antimisiles derriban casi todos los misiles: salvas de varios interceptores (si uno falla, el siguiente lo intenta) y recargan', () => {
  const { map, game, a, b, ta, tb } = setup();
  for (const atk of [...b.attacks.values()]) game._endAttack(atk);
  buildNow(game, a, 'silo', ta);
  const dist = (t, u) => Math.hypot(map.x(t) - map.x(u), map.y(t) - map.y(u));
  const samTile = [...map.landTiles].find((t) => game.owner[t] === b.id && dist(t, tb) < 6 && game.canBuild(b, 'sam', t).ok);
  assert.ok(samTile !== undefined && buildNow(game, b, 'sam', samTile), 'B construye antimisiles');
  const sam = game.buildings.find((x) => x.owner === b.id && x.kind === 'sam');
  const silo = game.buildings.find((x) => x.owner === a.id && x.kind === 'silo');
  let shots = 0;
  let hits = 0;
  let rounds = 0;
  let retried = 0;
  for (let round = 0; round < 16; round++) {
    // Objetivo a tiro de la batería pero fuera del radio de la explosión
    const target = [...map.landTiles].find((t) => {
      const d = dist(t, samTile);
      return game.owner[t] === b.id && d > CONFIG.missileRadius + 2 && d < CONFIG.samRange - 4;
    });
    if (target === undefined) break;
    a.gold = 1e7;
    silo.readyAt = 0;
    sam.readyAt = 0;
    sam.ammo = 0; // salva entera (si no, la del misil anterior puede quedar a medias)
    const t0 = game.ticks;
    assert.ok(buildNow(game, a, 'missile', target));
    for (let i = 0; i < 200 && game.missiles.length; i++) game.tick();
    const fired = game.effects.filter((e) => e.tick > t0 && (e.kind === 'intercept' || e.kind === 'miss'));
    rounds++;
    shots += fired.length;
    hits += fired.filter((e) => e.kind === 'intercept').length;
    // Tras un fallo, la salva lanza otro proyectil (aunque, si el misil ya
    // cae, no siempre llegue a tiempo)
    const launches = game.effects.filter((e) => e.tick > t0 && e.kind === 'samLaunch').length;
    if (fired.length && fired[0].kind === 'miss' && launches > 1) retried++;
  }
  assert.ok(game.buildings.includes(sam), 'la batería sigue en pie');
  assert.ok(rounds >= 8 && shots >= rounds, `la batería debería disparar a cada misil que pasa: ${shots} disparos, ${rounds} misiles`);
  assert.ok(hits >= rounds * 0.8, `derriba casi todos: ${hits}/${rounds}`);
  // Si un interceptor falla, el segundo de la salva vuelve a disparar al mismo misil
  if (shots > hits) assert.ok(retried >= 1, 'tras un fallo, otro disparo');
});

test('el antimisiles lanza un proyectil que vuela hasta el misil y lo destruye en el aire (no al instante)', () => {
  const { map, game, a, b, ta, tb } = setup();
  for (const atk of [...b.attacks.values()]) game._endAttack(atk);
  buildNow(game, a, 'silo', ta);
  const dist = (t, u) => Math.hypot(map.x(t) - map.x(u), map.y(t) - map.y(u));
  const samTile = [...map.landTiles].find((t) => game.owner[t] === b.id && dist(t, tb) < 6 && game.canBuild(b, 'sam', t).ok);
  assert.ok(samTile !== undefined && buildNow(game, b, 'sam', samTile));
  const target = [...map.landTiles].find((t) => {
    const d = dist(t, samTile);
    return game.owner[t] === b.id && d > CONFIG.missileRadius + 2 && d < CONFIG.samRange - 4;
  });
  a.gold = 1e7;
  assert.ok(buildNow(game, a, 'missile', target));
  const m = game.missiles[0];
  // El misil va al 40 % de la velocidad de antes
  assert.equal(CONFIG.missileSpeed, 1.2 * RES);
  let launchedAt = -1;
  let flying = 0;
  for (let i = 0; i < 400 && (game.missiles.length || game.interceptors.length); i++) {
    game.tick();
    if (game.interceptors.length) {
      if (launchedAt < 0) launchedAt = game.ticks;
      flying++;
      // Mientras el proyectil vuela, el misil sigue en el aire
      if (game.interceptors.some((it) => it.m === m)) assert.ok(game.missiles.includes(m) || m.dead);
    }
  }
  assert.ok(launchedAt > 0, 'la batería dispara');
  assert.ok(flying >= 1, 'el proyectil tarda al menos un turno en llegar');
  const hit = game.effects.find((e) => e.kind === 'intercept' && e.missile === m.id);
  const launch = game.effects.find((e) => e.kind === 'samLaunch' && e.missile === m.id);
  assert.ok(launch, 'efecto de lanzamiento en la batería');
  if (hit) {
    assert.ok(hit.tick > launch.tick, 'el derribo llega después del disparo');
    assert.ok(Math.hypot(hit.x - launch.x, hit.y - launch.y) > 1, 'se destruye lejos de la batería, en el aire');
  }
  assert.equal(game.interceptors.length, 0, 'no quedan proyectiles colgados');
});
