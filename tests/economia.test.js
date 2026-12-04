// Economía de doc-1.6 y doc-1.7: el territorio produce oro, la capital
// amurallada (una mejora, banco de tropas, murallas y afueras, escudo
// antimisiles, botín y traslado si cae), los pueblos y los lugares de interés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { BUILDINGS, CONFIG, RES, UNLOCK_LEVEL } from '../src/config.js';
import { MECH, bankShare, capitalPerks, capitalPrice, territoryGold } from '../src/mecanicas.js';
import { LUGARES } from '../src/lugares.js';
import { POI } from '../src/estrategia.js';
import { buildNow, fundarCapitales } from './ayuda.js';

function play(rules = {}) {
  const map = generateMap(220 * RES, 130 * RES, 9);
  const game = new Game({ map, seed: 9, rules: { profile: 'clasico', ...rules } });
  const h = game.addPlayer('Yo', [0, 0, 255], true);
  const o = game.addPlayer('Otro', [255, 0, 0], false);
  game.addColonies(3);
  game.start();
  game.spawnPlayer(h, game.findSpawnTile());
  game.spawnPlayer(o, game.findSpawnTile());
  while (game.phase === 'spawn') game.tick();
  fundarCapitales(game);
  game.bots.length = 0;
  return { game, h, o, map };
}

test('economía: el territorio produce oro (más cuanto más grande, con rendimiento decreciente); las colonias, la mitad', () => {
  assert.ok(Math.abs(territoryGold(1000) - 44.7) < 0.1);
  assert.ok(Math.abs(territoryGold(300000) - 1029) < 1);
  assert.ok(territoryGold(20000) / territoryGold(1000) < 20, 'decreciente');
  const { game, h } = play();
  const b = h.goldBreakdown();
  assert.ok(b.tax > 0);
  assert.ok(Math.abs(b.tax - territoryGold(h.tiles, (RES / 2) ** 2)) < 1e-9);
  const g0 = h.gold;
  game.tick();
  assert.ok(Math.abs(h.gold - g0 - h.goldPerTick()) < 1e-6, 'se cobra cada turno');
  const col = game.players.find((p) => p && p.weak && p.tiles);
  assert.ok(Math.abs(col.goldBreakdown().tax - territoryGold(col.tiles, (RES / 2) ** 2) * MECH.tax.colonyShare) < 1e-9);
  // Sin la regla, nada del territorio
  assert.equal(play({ taxes: false }).h.goldBreakdown().tax, 0);
});

test('capital: todas las naciones (también el jugador, doc-2.10) la tienen al empezar, donde se desplegaron; la primera mudanza, sin esperar', () => {
  const map = generateMap(220 * RES, 130 * RES, 9);
  const game = new Game({ map, seed: 9, rules: { profile: 'trinchera' } });
  const h = game.addPlayer('Yo', [0, 0, 255], true);
  const o = game.addPlayer('Otro', [255, 0, 0], false);
  game.addColonies(3);
  game.human = h;
  game.start();
  game.spawnPlayer(h, game.findSpawnTile());
  game.spawnPlayer(o, game.findSpawnTile());
  // En el despliegue aún no hay
  assert.ok(!h.capital && !o.capital);
  assert.equal(game.canBuild(h, 'capital', h.spawnTile).ok, false);
  while (game.phase === 'spawn') game.tick();
  game.bots.length = 0;
  assert.ok(o.capital, 'la IA la tiene desde el principio');
  assert.equal(o.capital.tile, o.spawnTile);
  assert.ok(game.players.filter((p) => p && p.weak).every((p) => !p.capital), 'las colonias no');
  assert.ok(h.capital, 'el jugador también');
  assert.equal(h.capital.tile, h.spawnTile, 'donde se desplegó');
  assert.equal(h.capital.up, 0);
  assert.ok(game.eventLog.some((e) => /Tu ayuntamiento está donde empezaste/.test(e.text)), 'se le dice que puede moverlo');
  // Su punto estratégico va con ella (perfil Trinchera)
  assert.equal(game.pointAt.get(h.spawnTile)?.kind, 'capital');
  assert.equal(game.pointAt.get(h.spawnTile).nation, h.id);
  // Una sola, y ya se puede construir
  h.gold = 1e9;
  assert.equal(game.canBuild(h, 'capital', h.spawnTile).ok, false);
  assert.equal(game.canBuild(h, 'capUp').ok, true);
  const d = (t) => Math.hypot(map.x(t) - map.x(h.spawnTile), map.y(t) - map.y(h.spawnTile));
  const spot = [...map.landTiles].filter((t) => game.owner[t] === h.id && game.canMoveCapital(h, t).ok).sort((x, y) => d(y) - d(x))[0];
  assert.ok(spot !== undefined, 'tiene dónde mudarla');
  assert.notEqual(game.canBuild(h, 'city', spot).reason, 'Primero funda tu capital');
  // Mudarla la primera vez: al momento, sin esperar (con la orden de la partida, como en línea)
  assert.equal(game.capitalMoveLeft(h), 0);
  game.queueIntent({ type: 'moveCapital', tile: spot, playerId: h.id });
  game.tick();
  assert.equal(h.capital.tile, spot, 'mudada');
  assert.equal(game.pointAt.get(spot)?.kind, 'capital', 'con su punto estratégico');
  assert.ok(game.capitalMoveLeft(h) > 0, 'la siguiente, después de esperar');
  // Sin la regla, ni capital ni bloqueo
  const sin = play({ capitals: false });
  assert.ok(!sin.h.capital && !sin.o.capital);
  assert.notEqual(sin.game.canBuild(sin.h, 'city', sin.h.spawnTile).reason, 'Primero funda tu capital');
});

test('capital: una sola mejora, sin elegir sitio; cuesta oro y tropas, tarda, encarece, llega al 12 y da oro y sitio en el banco', () => {
  const { game, h } = play();
  h.gold = 1e9;
  h.troops = h.maxTroops();
  const base = h.goldBreakdown();
  const bank0 = game.bankCap(h);
  assert.ok(Math.abs(bank0 - h.maxTroops() * MECH.capital.bankBase) < 1e-6, 'el banco nace con el 30 % del techo');
  assert.equal(game.buildCost(h, 'capUp'), capitalPrice(0));
  const troopCost = game.capitalTroopCost(h);
  assert.ok(Math.abs(troopCost - h.maxTroops() * MECH.capital.troopBase) < 1, 'tropas: el 6 % del techo');
  const t0 = h.troops;
  game.queueIntent({ type: 'build', kind: 'capUp', playerId: h.id });
  game.tick();
  assert.ok(h.capital.work, 'en obras');
  assert.ok(h.troops < t0 - troopCost * 0.9, 'se pagan las tropas');
  assert.equal(game.canBuild(h, 'capUp').ok, false, 'una obra a la vez');
  while (h.capital.work) game.tick();
  assert.equal(h.capital.up, 1);
  const b = h.goldBreakdown();
  assert.ok(Math.abs(b.bonus - (b.base + b.tax) * h.mods.gold) < 1e-9);
  assert.ok(b.bonus - base.bonus > (b.base + b.tax) * 0.19, '+20 % del oro pasivo');
  assert.ok(Math.abs(game.bankCap(h) - h.maxTroops() * bankShare(1)) < 1e-6, 'más banco');
  assert.equal(game.buildCost(h, 'capUp'), capitalPrice(1), 'el siguiente nivel cuesta más oro');
  assert.ok(game.capitalTroopCost(h) > troopCost, 'y más tropas');
  // Sin tropas suficientes no se puede
  h.troops = 0;
  assert.equal(game.canBuild(h, 'capUp').ok, false, 'faltan tropas');
  h.troops = h.maxTroops();
  // Tope: nivel 12, con el banco de 3,5 techos
  assert.equal(MECH.capital.maxLevel, 12);
  assert.ok(bankShare(12) > 3.5 && bankShare(12) < 3.6);
  h.capital.up = MECH.capital.maxLevel;
  assert.equal(game.canBuild(h, 'capUp').ok, false, 'tope de nivel');
});

test('capital: banco de tropas; se guarda y se saca con órdenes, cabe lo que dice su nivel y recluta con el excedente', () => {
  const { game, h } = play();
  const cap = h.capital;
  h.troops = 10000;
  game.queueIntent({ type: 'bank', op: 'in', ratio: 0.4, playerId: h.id });
  game.tick();
  assert.equal(cap.bank, 4000, 'guarda el 40 % de sus soldados');
  assert.ok(h.troops < 6000 + 300 && h.troops >= 6000, 'que salen de los soldados (más lo que regeneran en el turno)');
  // No cabe más de lo que dice su nivel
  h.troops = game.bankCap(h) * 5;
  game.bankDeposit(h, 1);
  assert.ok(Math.abs(cap.bank - game.bankCap(h)) < 1, 'lleno');
  // Sacarlo todo
  const before = h.troops;
  const stored = cap.bank;
  game.queueIntent({ type: 'bank', op: 'out', playerId: h.id });
  game.tick();
  assert.ok(cap.bank < stored * 0.05, 'se vacía (salvo lo que la capital recluta en ese turno: sus tropas quedan al tope)');
  assert.ok(h.troops >= before + stored - 1, 'vuelven a los soldados');
  // Con las tropas al tope, la capital recluta hacia el banco
  h.troops = h.maxTroops();
  game.tick();
  assert.ok(cap.bank > 0, 'recluta con el excedente');
  // El banco ya no multiplica las murallas (doc-2.2): es una guarnición que hay que vaciar
  cap.bank = 0;
  const empty = game.wallMultiplier(h, cap.tile);
  cap.bank = h.maxTroops() * 3;
  assert.equal(game.wallMultiplier(h, cap.tile), empty);
});

test('capital: premios de nivel (escudo, afueras y murallas más amplias, crecimiento, barcos, techo, comercio y la ciudadela dorada)', () => {
  const { game, h } = play();
  const cap = h.capital;
  const r0 = game.capitalRadii(cap);
  const shots0 = game.samShots(cap);
  const boats0 = h.maxBoats();
  const growth0 = h.mods.growth;
  cap.up = 12;
  game._refreshMods(h);
  const pk = capitalPerks(12);
  assert.equal(game.samShots(cap), shots0 + 4, '+1 disparo en los niveles 3, 6, 9 y 12');
  // Las murallas crecen con el nivel (doc-2.11) y los premios de los niveles 4 y 8 amplían afueras y murallas
  const r12 = game.capitalRadii(cap);
  assert.deepEqual(r0, { wall: CONFIG.capitalWallRadius, outer: CONFIG.capitalOuterRadius }, 'a nivel 0, las más pequeñas');
  assert.equal(r12.outer, CONFIG.capitalOuterRadius + 3 * RES);
  assert.equal(r12.wall, CONFIG.capitalWallRadiusMax + 2 * RES);
  assert.equal(h.maxBoats(), boats0 + 1);
  assert.ok(Math.abs(h.mods.growth - growth0 - pk.growth) < 1e-9);
  assert.ok(Math.abs(game.wallDefense(h) - (MECH.capital.wallMult + MECH.capital.wallMultPerLevel * 12) * 1.25) < 1e-9, 'murallas ×1,25 a nivel 12');
});

test('capital: las murallas crecen en cada nivel, de pequeñas a las de siempre (doc-2.11)', () => {
  const { game, h } = play();
  const cap = h.capital;
  assert.ok(CONFIG.capitalWallRadius * 3 <= CONFIG.capitalWallRadiusMax, 'al principio, mucho más pequeña');
  let prev = game.capitalRadiiAt(0);
  assert.equal(prev.wall, CONFIG.capitalWallRadius);
  for (let lvl = 1; lvl <= MECH.capital.maxLevel; lvl++) {
    const r = game.capitalRadiiAt(lvl);
    assert.ok(r.wall > prev.wall, `murallas más amplias al nivel ${lvl}`);
    assert.ok(r.outer >= prev.outer, `las afueras no encogen al nivel ${lvl}`);
    assert.ok(Number.isInteger(r.wall) && Number.isInteger(r.outer), 'en casillas enteras');
    assert.ok(r.outer > r.wall);
    prev = r;
  }
  // Cuando llegan las bombas (nivel 6) ya son las de antes del cambio, y a nivel máximo también (10 y 17 · RES más los premios)
  assert.equal(game.capitalRadiiAt(6).wall, 10 * RES);
  assert.deepEqual({ ...prev }, { wall: 12 * RES, outer: 20 * RES });
  assert.equal(game.capitalRadiiAt(99), prev, 'no pasa del nivel máximo');
  // La zona de la capital sigue al nivel: al subir, lo que era afueras queda dentro de las murallas
  const c = cap.tile;
  ownAround(game, h, c, game.capitalRadiiAt(3).outer + 4);
  game._computeCapitalZone(cap);
  const t = c + game.capitalRadiiAt(0).wall + 2;
  assert.equal(game.capitalZone(h, t), 1, 'a nivel 0, afueras');
  cap.up = 3;
  cap.zoneDirty = true;
  game._updateCapitalZones();
  assert.equal(game.capitalZone(h, t), 2, 'a nivel 3, dentro de las murallas');
  assert.equal(cap.zone.R, game.capitalRadiiAt(3).wall);
});

/** Hace de `p` todo el círculo de radio `r` alrededor de `c` que sea tierra (y recalcula la zona de su capital). */
function ownAround(game, p, c, r) {
  const map = game.map;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = map.x(c) + dx;
      const y = map.y(c) + dy;
      if (dx * dx + dy * dy > r * r || !map.inBounds(x, y)) continue;
      const t = map.index(x, y);
      if (map.isLand(t) && game.owner[t] !== p.id) game.setOwner(t, p.id);
    }
  }
  if (p.capital) game._computeCapitalZone(p.capital);
}

test('capital: murallas fuertes, afueras reforzadas y las bombas no arrasan lo que hay dentro', () => {
  const { game, h, o, map } = play();
  const c = h.capital.tile;
  ownAround(game, h, c, CONFIG.capitalOuterRadius + 4);
  const inside = game.wallMultiplier(h, c);
  assert.ok(inside >= MECH.capital.wallMult);
  assert.equal(game.capitalZone(h, c), 2);
  assert.ok(game.fortMultiplier(h, c) >= inside, 'cuenta como defensa');
  // Una casilla de tierra tuya en las afueras y otra más allá (en cualquier dirección)
  const at = (r) => {
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      const x = Math.round(map.x(c) + Math.cos(a) * r);
      const y = Math.round(map.y(c) + Math.sin(a) * r);
      if (!map.inBounds(x, y)) continue;
      const t = map.index(x, y);
      if (game.owner[t] === h.id && (r > CONFIG.capitalOuterRadius || game.capitalZone(h, t))) return t;
    }
    return -1;
  };
  const outer = at(CONFIG.capitalWallRadius + 3);
  assert.ok(outer >= 0, 'hay afueras en tierra');
  assert.equal(game.capitalZone(h, outer), 1, 'afueras');
  assert.equal(game.wallMultiplier(h, outer), MECH.capital.outerMult);
  const far = at(CONFIG.capitalOuterRadius + 3);
  if (far >= 0) assert.equal(game.wallMultiplier(h, far), 1);
  // Una bomba sobre la capital: las casillas de dentro de la muralla siguen siendo suyas
  const before = h.tiles;
  game._detonate({ owner: o.id, to: c, radius: CONFIG.missileRadius });
  assert.equal(game.owner[c], h.id, 'la capital aguanta');
  assert.ok(game.buildingAt.get(c) === h.capital);
  assert.ok(h.tiles > 0 && h.tiles <= before);
});

test('capital: su escudo derriba los misiles que se le acercan', () => {
  const { game, h, o, map } = play();
  const c = h.capital.tile;
  let shots = 0;
  let hits = 0;
  for (let i = 0; i < 12; i++) {
    h.capital.readyAt = 0;
    h.capital.ammo = null;
    // Un misil enemigo que cae sobre la capital, lanzado desde fuera del alcance del escudo
    const from = map.index(Math.max(0, map.x(c) - CONFIG.capitalSamRange - 20), map.y(c));
    game.missiles.push({ owner: o.id, targetId: h.id, from, to: c, progress: 0, dist: CONFIG.capitalSamRange + 20, radius: CONFIG.missileRadius });
    const t0 = game.ticks;
    for (let k = 0; k < 60 && game.missiles.length; k++) game.tick();
    game.missiles.length = 0;
    const fired = game.effects.filter((e) => e.tick > t0 && e.from === c);
    shots += fired.length;
    hits += fired.filter((e) => e.kind === 'intercept').length;
  }
  assert.ok(hits >= 9, `derriba casi todos: ${hits}/12 (${shots} disparos)`);
});

test('capital: si cae, quien la toma se lleva botín (oro y tropas del banco) y la nación la refunda con la mitad de sus mejoras', () => {
  const { game, h, o } = play();
  h.gold = 1e9;
  h.capital.up = 5;
  // Con una ciudad: la capital se refundará en ella
  const city = findOwn(game, h);
  assert.ok(buildNow(game, h, 'city', city));
  h.capital.bank = 8000;
  h.gold = 1000000;
  const oGold = o.gold;
  const oTroops = o.troops;
  const tile = h.capital.tile;
  game.setOwner(tile, o.id);
  assert.ok(!game.buildingAt.has(tile) || game.buildingAt.get(tile).kind !== 'capital', 'la capital cae');
  assert.equal(h.capital, null);
  // (y, con puntos estratégicos, la recompensa por tomar una capital ajena)
  const loot = 0.2 * 1000000 + MECH.capital.lootBase + (game.pointAt.get(tile)?.kind === 'capital' ? POI.capitalBounty * o.goldMult : 0);
  assert.ok(Math.abs(o.gold - oGold - loot) < 1, 'botín: el 20 % de su oro y una recompensa');
  assert.ok(Math.abs(o.troops - oTroops - 4000) < 1, 'y la mitad de su banco');
  assert.ok(Math.abs(h.gold - 800000) < 1);
  game.tick();
  assert.ok(h.capital, 'refundada al final del turno');
  assert.equal(h.capital.up, 2);
  assert.equal(h.capital.bank, 0, 'con el banco vacío');
  assert.equal(h.capital.tile, city, 'en su mejor ciudad');
  assert.equal(game.owner[h.capital.tile], h.id);
});

/** Una casilla propia libre para construir (lejos de la capital). */
function findOwn(game, p) {
  for (let t = 0; t < game.map.size; t++) if (game.owner[t] === p.id && game.canBuild(p, 'city', t).ok) return t;
  return -1;
}

test('el ayuntamiento desbloquea los edificios por nivel; ciudad y puesto, desde el nivel 0 (doc-2.9)', () => {
  const { game, h } = play();
  h.gold = 1e10;
  h.troops = h.maxTroops();
  assert.equal(BUILDINGS.village, undefined);
  assert.deepEqual(UNLOCK_LEVEL, { port: 2, warship: 2, factory: 4, sam: 5, silo: 6, missile: 6, hbomb: 8, mirv: 12 });
  // Recién fundada (nivel 0): ciudad y puesto, ya; el puerto, no
  assert.equal(h.capital.up || 0, 0);
  const t = [...game.map.landTiles].find((x) => game.owner[x] === h.id && !game.buildingNear(x, CONFIG.buildingMinDist + 2));
  assert.ok(game.canBuild(h, 'city', t).ok, game.canBuild(h, 'city', t).reason);
  assert.ok(game.canBuild(h, 'fort', t).ok, game.canBuild(h, 'fort', t).reason);
  const port = game.canBuild(h, 'port', t);
  assert.equal(port.ok, false);
  assert.equal(game.lockedBy(h, 'port'), 2);
  assert.ok(game.canBuild(h, 'capUp').ok, 'mejorar, sí');
  // Nivel a nivel, lo que se abre
  for (const [lvl, open, closed] of [[0, ['city', 'fort'], ['port', 'factory']], [2, ['port'], ['factory']], [4, ['factory'], ['sam']], [5, ['sam'], ['silo']], [6, ['silo'], ['hbomb', 'mirv']], [8, [], ['mirv']]]) {
    h.capital.up = lvl;
    for (const k of open) assert.equal(game.lockedBy(h, k), 0, `${k} a nivel ${lvl}`);
    for (const k of closed) assert.ok(game.lockedBy(h, k) > lvl, `${k} cerrado a nivel ${lvl}`);
  }
  h.capital.up = 12;
  for (const k of Object.keys(UNLOCK_LEVEL)) assert.equal(game.lockedBy(h, k), 0);
  // Sin capitales en la partida, todo abierto
  const free = play({ capitals: false });
  assert.equal(free.game.lockedBy(free.h, 'mirv'), 0);
});

test('lugares de interés: repartidos en tierra libre; al conquistarlos y activarlos dan su premio y reaparecen en otro sitio', () => {
  const { game, h } = play();
  assert.ok(game.lugares.length >= 6);
  for (const l of game.lugares) assert.equal(game.owner[l.tile], 0, 'en tierra libre');
  // Conquistar y pagar para activar (doc-2.3); el oro para activarlos, aparte
  const take = (lg) => {
    game.setOwner(lg.tile, h.id);
    h.gold += game.activationCost(h, 'lugar');
    assert.ok(game.activate(h, 'lugar', lg.id), 'activado');
  };
  // Un tesoro: oro al momento
  const lg = game.lugares[0];
  lg.kind = 'tesoro';
  const g0 = h.gold;
  take(lg);
  assert.ok(h.gold > g0 + 100000, 'tesoro: oro');
  assert.ok(!game.lugares.includes(lg), 'desaparece');
  assert.equal(game._lugarRespawns.length, 1, 'y otro aparecerá');
  // Un granero: bono durante su tiempo y luego se va
  const gr = game.lugares[0];
  gr.kind = 'granero';
  const grow0 = h.mods.growth;
  take(gr);
  assert.ok(Math.abs(h.mods.growth - grow0 - LUGARES.granero.buff.growth) < 1e-9);
  for (let i = 0; i < LUGARES.granero.ticks + 2; i++) game.tick();
  assert.ok(Math.abs(h.mods.growth - grow0) < 1e-9, 'el bono caduca');
  // Ruinas: para siempre
  const ru = game.lugares[0];
  ru.kind = 'ruinas';
  const gold0 = h.mods.gold;
  take(ru);
  for (let i = 0; i < 50; i++) game.tick();
  assert.ok(Math.abs(h.mods.gold - gold0 - LUGARES.ruinas.perm.gold) < 1e-9);
});


test('capital: su zona es tu territorio unido a ella por tierra (no cruza el agua ni otros países)', () => {
  const { game, h, o, map } = play();
  const c = h.capital.tile;
  ownAround(game, h, c, CONFIG.capitalOuterRadius + 4);
  const z = h.capital.zone;
  assert.ok(z && z.tiles > 50, 'tiene zona');
  // Una franja de otro dueño corta las afueras por el este: lo de detrás ya no es zona
  const R = CONFIG.capitalWallRadius;
  const cut = R + 3;
  for (let dy = -CONFIG.capitalOuterRadius - 2; dy <= CONFIG.capitalOuterRadius + 2; dy++) {
    const x = map.x(c) + cut;
    const y = map.y(c) + dy;
    if (map.inBounds(x, y) && map.isLand(map.index(x, y))) game.setOwner(map.index(x, y), o.id);
  }
  game._computeCapitalZone(h.capital);
  const beyond = map.index(map.x(c) + cut + 2, map.y(c));
  const before = map.index(map.x(c) + cut - 1, map.y(c));
  if (game.owner[beyond] === h.id && game.owner[before] === h.id) {
    assert.equal(game.capitalZone(h, before), 1, 'antes del corte, afueras');
    // Detrás del corte solo si se llega rodeando por tierra propia dentro del radio
    const z2 = game.capitalZone(h, beyond);
    assert.ok(z2 === 0 || z2 === 1);
  }
  // El agua y lo ajeno nunca son zona
  for (let i = 0; i < z.n * z.n; i++) {
    if (!z.m[i]) continue;
    const x = z.x0 + (i % z.n);
    const y = z.y0 + ((i / z.n) | 0);
    assert.equal(game.owner[map.index(x, y)], h.id);
  }
});

test('capital: asedio, el ataque vacía el banco 1 a 1 y solo después entra en su zona', () => {
  const { game, h, o, map } = play();
  const c = h.capital.tile;
  ownAround(game, h, c, CONFIG.capitalOuterRadius + 6);
  // El rival, pegado a las afueras por un lado con tierra (en la dirección en que la haya)
  const edge = CONFIG.capitalOuterRadius + 5;
  let dir = null;
  for (let k = 0; k < 32 && !dir; k++) {
    const a = (k / 32) * Math.PI * 2;
    let ok = true;
    for (let r = CONFIG.capitalWallRadius; r <= edge + 8 && ok; r++) {
      const x = Math.round(map.x(c) + Math.cos(a) * r);
      const y = Math.round(map.y(c) + Math.sin(a) * r);
      ok = map.inBounds(x, y) && map.isLand(map.index(x, y));
    }
    if (ok) dir = [Math.cos(a), Math.sin(a)];
  }
  assert.ok(dir, 'hay tierra alrededor de la capital');
  for (let r = edge; r <= edge + 8; r++) {
    for (let w = -6; w <= 6; w++) {
      const x = Math.round(map.x(c) + dir[0] * r - dir[1] * w);
      const y = Math.round(map.y(c) + dir[1] * r + dir[0] * w);
      if (map.inBounds(x, y) && map.isLand(map.index(x, y))) game.setOwner(map.index(x, y), o.id);
    }
  }
  game._computeCapitalZone(h.capital);
  const cap = h.capital;
  cap.bank = 40000;
  o.troops = 400000;
  h.troops = 1000;
  assert.ok(game.launchAttack(o, h.id, 300000), 'el rival ataca');
  const zoneLost = () => {
    let n = 0;
    for (let i = 0; i < cap.zone.n * cap.zone.n; i++) {
      if (!cap.zone.m[i]) continue;
      const t = map.index(cap.zone.x0 + (i % cap.zone.n), cap.zone.y0 + ((i / cap.zone.n) | 0));
      if (game.owner[t] !== h.id) n++;
    }
    return n;
  };
  let sieged = false;
  let lostWhileBank = 0;
  for (let i = 0; i < 400 && cap.bank > 0; i++) {
    const atk = o.attacks.get(h.id);
    const tBefore = atk ? atk.troops : 0;
    const bBefore = cap.bank;
    game.tick();
    if (cap.bank < bBefore) {
      sieged = true;
      // 1 a 1: el ataque pierde al menos lo que pierde el banco
      const atk2 = o.attacks.get(h.id);
      if (atk2 && tBefore) assert.ok(tBefore - atk2.troops >= bBefore - cap.bank - 1e-6);
    }
    lostWhileBank = Math.max(lostWhileBank, cap.bank > 0 ? zoneLost() : 0);
    if (!o.attacks.get(h.id)) break;
  }
  assert.ok(sieged, 'el frente llega a la zona y asedia el banco');
  assert.equal(lostWhileBank, 0, 'mientras queda banco no se toma ninguna casilla de la zona');
  assert.equal(cap.bank, 0, 'el banco acaba vacío');
  // Ya sin banco, el ataque (con refuerzos) entra en la zona
  o.troops = 2e6;
  game.launchAttack(o, h.id, 1.5e6);
  for (let i = 0; i < 300 && zoneLost() === 0; i++) game.tick();
  assert.ok(zoneLost() > 0, 'con el banco a 0, avanza');
});

test('el ayuntamiento se muda gratis, conserva nivel y banco, y luego hay que esperar 3 minutos (doc-2.5)', () => {
  const { game, h, map } = play();
  const cap = h.capital;
  cap.up = 3;
  cap.bank = 1234;
  const from = cap.tile;
  // Una casilla propia libre, lejos de la actual
  const to = [...map.landTiles].find((t) => game.owner[t] === h.id && Math.hypot(map.x(t) - map.x(from), map.y(t) - map.y(from)) > 3 && game.canMoveCapital(h, t).ok);
  assert.ok(to !== undefined, 'hay sitio');
  assert.equal(game.canMoveCapital(h, from).ok, false, 'no al mismo sitio');
  const gold = h.gold;
  game.queueIntent({ type: 'moveCapital', tile: to, playerId: h.id });
  game.tick();
  assert.equal(h.capital, cap, 'el mismo ayuntamiento');
  assert.equal(cap.tile, to);
  assert.equal(game.buildingAt.get(to), cap);
  assert.ok(!game.buildingAt.has(from), 'la casilla vieja queda libre');
  assert.equal(cap.up, 3, 'conserva el nivel');
  assert.equal(cap.bank, 1234, 'y el banco');
  assert.ok(h.gold >= gold, 'gratis');
  assert.ok(game.effects.some((e) => e.kind === 'capitalMove'));
  // Y ahora, 3 minutos de espera
  const again = game.canMoveCapital(h, from);
  assert.equal(again.ok, false);
  assert.match(again.reason, /de nuevo en 3:00|de nuevo en 2:5/);
  assert.equal(CONFIG.capitalMoveCooldown, 1800);
  for (let i = 0; i < CONFIG.capitalMoveCooldown; i++) game.tick();
  assert.equal(game.capitalMoveLeft(h), 0);
  if (game.owner[from] === h.id) assert.ok(game.canMoveCapital(h, from).ok, game.canMoveCapital(h, from).reason);
});

test('el oro por minuto (clasificación y victoria económica) cuenta todas las fuentes, también el territorio y la pesca', () => {
  const { game, h } = play();
  h.income = { base: 100, tax: 50, bonus: 10, workers: 0, trade: 5, fishing: 7, conquest: 0, loot: 3, gifts: 2 };
  assert.equal(game._totalIncome(h), 177);
});
