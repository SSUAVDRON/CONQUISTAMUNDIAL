// doc-1.2: tierra libre al doble de bajas, más tropas = más rápido (también
// contra países), colonias rápidas y baratas y crecimiento orgánico (doc-2.6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { CONFIG, GRID2, RES } from '../src/config.js';
import { MECH, neutralTimeCost, pvpSpeedRatio, pvpTile } from '../src/mecanicas.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

/** Una nación en el interior de la mayor masa de tierra (con sitio libre alrededor), ya en juego. */
function solo(seed = 5, R = 18 * RES) {
  const map = generateMap(240 * RES, 140 * RES, seed);
  const game = new Game({ map, seed, rules: { winShare: 0.9 } });
  const a = game.addPlayer('A', [255, 0, 0], true);
  game.addPlayer('B', [0, 0, 255], false);
  game.start();
  const body = map.landBodySizes.indexOf(Math.max(...map.landBodySizes));
  const open = (t) => {
    const x = map.x(t);
    const y = map.y(t);
    for (let dy = -R; dy <= R; dy += 3) {
      for (let dx = -R; dx <= R; dx += 3) {
        if (!map.inBounds(x + dx, y + dy)) return false;
        const u = map.index(x + dx, y + dy);
        if (!map.isLand(u) || map.masaTierra(u) !== body || map.coastal[u]) return false;
      }
    }
    return true;
  };
  const ta = [...map.landTiles].filter((t) => map.masaTierra(t) === body).find(open);
  assert.ok(ta !== undefined && game.spawnPlayer(a, ta), 'sitio para empezar');
  while (game.phase === 'spawn') game.tick();
  game.bots.length = 0;
  return { map, game, a, ta };
}

test('tierra libre: por encima de ~6.600 tropas más tropas siguen acelerando (raíz, hasta un suelo)', () => {
  // Por debajo, como el documento (2000 × coste ÷ tropas)
  assert.ok(near(neutralTimeCost(16.5, 5000), 6.6));
  assert.ok(near(neutralTimeCost(16.5, 6600), 5));
  // Por encima: 4 veces las tropas → el doble de rápido; suelo en 1,25 (×4)
  assert.ok(near(neutralTimeCost(16.5, 26400), 2.5));
  assert.equal(neutralTimeCost(16.5, 105600), MECH.neutralTimeFloor);
  assert.equal(neutralTimeCost(16.5, 1e7), MECH.neutralTimeFloor);
  let prev = Infinity;
  for (const troops of [200, 1000, 5000, 6600, 10000, 30000, 80000, 200000]) {
    const t = neutralTimeCost(16.5, troops);
    assert.ok(t <= prev, `${troops} tropas no van más lentas que menos tropas`);
    prev = t;
  }
});

test('tierra libre: un ejército grande gana más casillas por turno que uno de 6.600', () => {
  const run = (troops) => {
    const { map, game, a } = solo(5);
    const before = a.tiles;
    a.troops = troops * 2;
    game.launchAttack(a, 0, troops);
    for (let i = 0; i < 25; i++) game.tick();
    return a.tiles - before;
  };
  const mid = run(6600);
  const big = run(40000);
  assert.ok(big > mid * 1.6, `${mid} casillas con 6.600 frente a ${big} con 40.000 en 2,5 s`);
});

test('tierra libre al doble de bajas; las colonias pagan menos y su ritmo no depende de su población', () => {
  const { map, game, a } = solo(5);
  const colony = game.addPlayer('Colonia', [0, 200, 0], false);
  colony.weak = true;
  const plain = [...map.landTiles].find((t) => map.terrain[t] === 1 && game.owner[t] === 0);
  const nation = game.conquestCost(plain, null, 5000, 10, a);
  const col = game.conquestCost(plain, null, 5000, 10, colony);
  // 32 por casilla calibrada (con más resolución, ÷ GRID2 por casilla: la misma superficie)
  assert.ok(near(nation.loss * GRID2, 32));
  assert.ok(near(col.loss * GRID2, 32 * MECH.colonyNeutralLoss));
  // Con pocas tropas, la colonia avanza como una nación con un envío normal
  const poor = game.conquestCost(plain, null, 800, 10, colony);
  const ref = game.conquestCost(plain, null, MECH.colonyRefTroops, 10, a);
  assert.ok(near(poor.time, ref.time / MECH.colonyNeutralSpeed));
  assert.ok(near(col.time, ref.time / MECH.colonyNeutralSpeed));
  assert.ok(col.time < nation.time);
  // Cada colonia lleva su ritmo propio
  colony.pace = 1.25;
  assert.ok(near(game.conquestCost(plain, null, 800, 10, colony).time, poor.time / 1.25));
  // La estimación del aviso usa las mismas bajas
  assert.equal(game.estimateAttack(a, 0, 3200).tiles, Math.floor((3200 * GRID2) / 32 + 1e-9));
  assert.equal(game.estimateAttack(colony, 0, 3200).tiles, Math.floor((3200 * GRID2) / (32 * MECH.colonyNeutralLoss) + 1e-9));
});

test('cada colonia es algo distinta (ritmo y forma), sin gastar el azar de la partida', async () => {
  const { ColonyBrain } = await import('../src/bot.js');
  const { game } = solo(7);
  const twin = solo(7).game;
  const paces = new Set();
  for (let i = 0; i < 6; i++) {
    const c = game.addPlayer(`C${i}`, [0, 120, 0], false);
    c.weak = true;
    new ColonyBrain(game, c);
    assert.ok(c.pace >= 0.8 && c.pace <= 1.3, `ritmo ${c.pace}`);
    assert.ok(c.growNoise > 0);
    paces.add(c.pace.toFixed(3));
  }
  assert.ok(paces.size >= 5, 'ritmos distintos');
  // El azar de la partida sigue igual que en una gemela sin colonias nuevas
  assert.equal(game.rng.float(), twin.rng.float());
});

test('contra países: más de 1,22× las tropas del defensor sigue acelerando, hasta ×3', () => {
  const P = MECH.pvp;
  assert.equal(pvpSpeedRatio(P.speedMin), P.speedMin);
  assert.equal(pvpSpeedRatio(2), 2);
  assert.equal(pvpSpeedRatio(100), P.speedMax);
  assert.ok(near(pvpSpeedRatio(0.25), P.speedMin * Math.sqrt(0.25 / P.speedMin)));
  assert.equal(pvpSpeedRatio(0.001), P.speedMin / P.speedBoostMax);
  // Mismo defensor: 1,5× sus tropas frente a 4× y 20×
  const t15 = pvpTile(10000, 15000, 500, 10).perFront;
  const t4 = pvpTile(10000, 40000, 500, 10).perFront;
  const t20 = pvpTile(10000, 200000, 500, 10).perFront;
  assert.ok(t4 < t15 && t20 < t4, `${t15} > ${t4} > ${t20}`);
  assert.ok(near(pvpTile(10000, 1e9, 500, 10).perFront * P.speedBoostMax, pvpTile(10000, 10000 / P.speedMin, 500, 10).perFront, 1e-12));
  // Las bajas por casilla no cambian por mandar más (mismo tope de ratio)
  assert.equal(pvpTile(10000, 40000, 500, 10).attackerLossPerMag, pvpTile(10000, 200000, 500, 10).attackerLossPerMag);
});

/** Forma de un territorio: variación del radio del borde, redondez y casillas en brazos de una de ancho. */
function shapeOf(map, game, a) {
  const W = map.width;
  const mine = [...map.landTiles].filter((t) => game.owner[t] === a.id);
  const own = new Set(mine);
  const cx = mine.reduce((s, t) => s + map.x(t), 0) / mine.length;
  const cy = mine.reduce((s, t) => s + map.y(t), 0) / mine.length;
  const ds = mine.filter((t) => [1, -1, W, -W].some((d) => !own.has(t + d))).map((t) => Math.hypot(map.x(t) - cx, map.y(t) - cy));
  const mean = ds.reduce((s, v) => s + v, 0) / ds.length;
  const cv = Math.sqrt(ds.reduce((s, v) => s + (v - mean) ** 2, 0) / ds.length) / mean;
  let per = 0;
  let thin = 0;
  for (const t of mine) {
    for (const d of [1, -1, W, -W]) if (!own.has(t + d)) per++;
    if ((!own.has(t - 1) && !own.has(t + 1)) || (!own.has(t - W) && !own.has(t + W))) thin++;
  }
  return { tiles: mine, cv, round: (4 * Math.PI * mine.length) / (per * per), thin: thin / mine.length, rmin: Math.min(...ds) / mean, rmax: Math.max(...ds) / mean };
}

test('el crecimiento en tierra libre es orgánico: borde irregular, pero compacto y sin brazos finos', () => {
  const grow = (seed) => {
    const { map, game, a } = solo(seed);
    for (let i = 0; i < 2; i++) {
      a.troops = 1e5;
      game.launchAttack(a, 0, 15000);
      for (let k = 0; k < 150; k++) game.tick();
    }
    return shapeOf(map, game, a);
  };
  for (const seed of [11, 5, 8]) {
    const s = grow(seed);
    assert.ok(s.tiles.length > 800, `ha crecido: ${s.tiles.length} casillas`);
    // Un disco tiene el borde a la misma distancia del centro (variación ~0,05) y
    // una redondez de ~0,6; aquí el borde entra y sale, sin llegar a deshacerse
    assert.ok(s.cv > 0.1 && s.cv < 0.35, `semilla ${seed}: borde irregular, no un disco ni una estrella (variación ${s.cv.toFixed(3)})`);
    assert.ok(s.round > 0.1 && s.round < 0.45, `semilla ${seed}: borde a bocados (redondez ${s.round.toFixed(3)})`);
    assert.ok(s.rmin > 0.3 && s.rmax < 1.9, `semilla ${seed}: compacto (radio del borde entre ${s.rmin.toFixed(2)} y ${s.rmax.toFixed(2)} veces el medio)`);
    assert.ok(s.thin < 0.05, `semilla ${seed}: sin brazos de una casilla de ancho (${(s.thin * 100).toFixed(1)} %)`);
  }
  // Misma semilla, misma forma (en línea, todos ven el mismo mapa)
  assert.deepEqual(grow(11).tiles, grow(11).tiles);
});

test('sin azar ni lóbulos el país crece redondo, no como un rombo (la diagonal cuenta √2)', () => {
  const keep = { rough: CONFIG.growRough, lobes: CONFIG.growLobes, terrain: CONFIG.growTerrain };
  CONFIG.growRough = 0;
  CONFIG.growLobes = 0;
  CONFIG.growTerrain = 0;
  try {
    const { map, game, a } = solo(11);
    a.troops = 1e5;
    game.launchAttack(a, 0, 20000);
    for (let k = 0; k < 200; k++) game.tick();
    const s = shapeOf(map, game, a);
    const xs = s.tiles.map((t) => map.x(t));
    const ys = s.tiles.map((t) => map.y(t));
    const box = s.tiles.length / ((Math.max(...xs) - Math.min(...xs) + 1) * (Math.max(...ys) - Math.min(...ys) + 1));
    // Un rombo llena la mitad de su caja; un círculo, el 78 %
    assert.ok(s.tiles.length > 400, `ha crecido: ${s.tiles.length} casillas`);
    assert.ok(box > 0.7 && box < 0.9, `relleno de la caja ${box.toFixed(3)} (rombo 0,5; círculo 0,78)`);
    assert.ok(s.cv < 0.09, `borde a la misma distancia del centro (variación ${s.cv.toFixed(3)})`);
  } finally {
    CONFIG.growRough = keep.rough;
    CONFIG.growLobes = keep.lobes;
    CONFIG.growTerrain = keep.terrain;
  }
});

test('el frente se recuerda entre ataques: la forma no depende de en cuántos envíos se conquiste', () => {
  const grow = (sends) => {
    const { map, game, a } = solo(11);
    for (let s = 0; s < sends; s++) {
      a.troops = 1e5;
      game.launchAttack(a, 0, Math.round(24000 / sends));
      for (let k = 0; k < Math.round(240 / sends); k++) game.tick();
    }
    // Lo que queda de frente al acabar un ataque se guarda para el siguiente
    for (let k = 0; k < 400 && a.attacks.size; k++) game.tick();
    return { ...shapeOf(map, game, a), game, a };
  };
  const one = grow(1);
  const many = grow(12);
  assert.ok(one.a.fronts.has(0) && many.a.fronts.has(0), 'el frente contra la tierra libre queda guardado');
  assert.ok(many.tiles.length > 500, `ha crecido: ${many.tiles.length} casillas`);
  // Con doce envíos cortos el país sigue siendo orgánico y compacto (antes,
  // cada envío empezaba el frente de cero y el país crecía por capas)
  assert.ok(many.cv > 0.08 && many.cv < 0.38, `borde irregular también a base de envíos cortos (variación ${many.cv.toFixed(3)})`);
  assert.ok(many.thin < 0.06 && many.rmax < 2, `compacto (${(many.thin * 100).toFixed(1)} % de casillas finas, saliente ${many.rmax.toFixed(2)})`);
  // Al retomarlo no quedan casillas que ya no son frente
  const g = many.game;
  many.a.troops = 1e5;
  g.launchAttack(many.a, 0, 2000);
  const atk = many.a.attacks.get(0);
  assert.ok(atk && atk.inFrontier.size > 0);
  for (const t of atk.inFrontier) assert.ok(g.owner[t] === 0 && g._countOwnedNeighbors(t, many.a.id) > 0, 'todo el frente retomado sigue siendo frente');
});
