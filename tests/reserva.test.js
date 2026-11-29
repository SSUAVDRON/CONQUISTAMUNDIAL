// Reserva del ayuntamiento (banco de tropas): casos de aceptación B01–B07
// del plan de pulido (P0-01). Cada transferencia aislada conserva la suma de
// soldados y reserva (con trabajadores, la población entera).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { RES } from '../src/config.js';
import { MECH } from '../src/mecanicas.js';
import { cleanIntent, INTENT_TYPES, stateHash } from '../src/multiplayer.js';
import { fundarCapitales } from './ayuda.js';

function play(rules = {}, seed = 9) {
  const map = generateMap(220 * RES, 130 * RES, seed);
  const game = new Game({ map, seed, rules: { profile: 'clasico', ...rules } });
  const h = game.addPlayer('Yo', [0, 0, 255], true);
  const o = game.addPlayer('Otro', [255, 0, 0], false);
  game.human = h;
  game.addColonies(3);
  game.start();
  game.spawnPlayer(h, game.findSpawnTile());
  game.spawnPlayer(o, game.findSpawnTile());
  while (game.phase === 'spawn') game.tick();
  fundarCapitales(game);
  game.bots.length = 0;
  return { game, h, o };
}

const total = (h) => h.troops + (h.workers || 0) + (h.capital?.bank || 0);
const order = (game, h, it) => game._bankOrder(h, { type: 'bank', ...it });

test('B01: guardar y retirar una cantidad válida mueve exactamente esa cantidad y conserva la suma', () => {
  const { game, h } = play();
  h.troops = 50000;
  const sum = total(h);
  order(game, h, { op: 'in', amount: 12000 });
  assert.equal(h.capital.bank, 12000);
  assert.equal(h.troops, 38000);
  assert.equal(total(h), sum);
  assert.deepEqual({ op: h.bankLast.op, amount: h.bankLast.amount, reason: h.bankLast.reason }, { op: 'in', amount: 12000, reason: '' });
  order(game, h, { op: 'out', amount: 5000 });
  assert.equal(h.capital.bank, 7000);
  assert.equal(h.troops, 43000);
  assert.equal(total(h), sum);
  // Por partes (lo que hace la tecla X: el 25 %)
  order(game, h, { op: 'in', ratio: 0.25 });
  assert.equal(h.capital.bank, 7000 + Math.floor(43000 * 0.25));
  assert.equal(total(h), sum);
  // La orden por la cola de intenciones llega igual (con el crecimiento del turno aparte)
  const t0 = h.troops;
  const b0 = h.capital.bank;
  game.queueIntent({ type: 'bank', op: 'out', amount: 1000, playerId: h.id });
  game.tick();
  assert.equal(Math.round(b0 - h.capital.bank), 1000);
  assert.ok(h.troops >= t0 + 1000, 'vuelven a los soldados (más lo que crecen en el turno)');
});

test('B02: cantidades no válidas o excesivas: se rechazan o se ajustan con su motivo', () => {
  const { game, h } = play();
  h.troops = 10000;
  for (const bad of [0, -5, 1.5, Number.NaN, 'mil', Infinity]) {
    const sum = total(h);
    order(game, h, { op: 'in', amount: bad });
    assert.equal(total(h), sum);
    assert.equal(h.capital.bank, 0, `nada con ${bad}`);
    assert.equal(h.bankLast.reason, 'Cantidad no válida');
  }
  // Más de lo que tienes: se guarda lo que hay, y lo dice
  const cap = game.bankCap(h);
  assert.ok(cap > 10000, 'cabe todo');
  order(game, h, { op: 'in', amount: 999999 });
  assert.equal(h.bankLast.amount, 10000);
  assert.equal(h.troops, 0);
  assert.equal(h.capital.bank, 10000);
  // Retirar más de lo guardado: sale lo guardado
  order(game, h, { op: 'out', amount: 50000 });
  assert.equal(h.bankLast.amount, 10000);
  assert.equal(h.capital.bank, 0);
  assert.equal(h.troops, 10000);
  // La vista previa da lo mismo que la orden
  const pv = game.bankPreview(h, 'in', 4000);
  assert.deepEqual([pv.amount, pv.available, pv.reserve], [4000, 6000, 4000]);
  assert.equal(game.bankPreview(h, 'in', 1e9).adjusted, true);
});

test('B03: reserva llena o vacía: no se puede, con motivo, y no se mueve nada', () => {
  const { game, h } = play();
  let s = game.bankStatus(h);
  assert.equal(s.canWithdraw, false);
  assert.match(s.withdrawReason, /vacía/);
  order(game, h, { op: 'out', amount: 100 });
  assert.match(h.bankLast.reason, /vacía/);
  h.troops = game.bankCap(h) * 3;
  order(game, h, { op: 'in', ratio: 1 });
  s = game.bankStatus(h);
  assert.equal(s.reserve, s.capacity, 'llena hasta su sitio');
  assert.equal(s.canDeposit, false);
  assert.match(s.depositReason, /llena/);
  const sum = total(h);
  order(game, h, { op: 'in', amount: 500 });
  assert.equal(total(h), sum);
  assert.match(h.bankLast.reason, /llena/);
  // Sin ayuntamiento no hay reserva
  const sin = play({ capitals: true });
  sin.game.buildingAt.delete(sin.h.capital.tile);
  assert.equal(sin.game.bankStatus(sin.h).canDeposit, false);
  assert.match(sin.game.bankStatus(sin.h).depositReason, /Funda/);
});

test('B04: una orden repetida (doble clic, atajo a la vez, la red) se aplica una sola vez', () => {
  const { game, h } = play();
  h.troops = 40000;
  const seq = 1_800_000_000_123;
  game.queueIntent({ type: 'bank', op: 'in', amount: 3000, seq, playerId: h.id });
  game.queueIntent({ type: 'bank', op: 'in', amount: 3000, seq, playerId: h.id });
  game.tick();
  assert.equal(h.capital.bank >= 3000 && h.capital.bank < 3000 + 1000, true, 'solo una vez');
  // Una orden más vieja que la última aplicada tampoco
  const b = h.capital.bank;
  order(game, h, { op: 'in', amount: 3000, seq: seq - 1 });
  assert.equal(h.capital.bank, b);
  // Una nueva, sí
  order(game, h, { op: 'in', amount: 3000, seq: seq + 1 });
  assert.equal(h.capital.bank, b + 3000);
});

test('B05: con un ataque en marcha, guardar solo toca los soldados disponibles (no los comprometidos)', () => {
  const { game, h } = play();
  h.troops = 60000;
  let target = -1;
  const nb = [];
  for (const t of game.map.landTiles) {
    if (game.owner[t] !== 0) continue;
    const c = game.map.neighbors(t, nb);
    let touches = false;
    for (let k = 0; k < c; k++) if (game.owner[nb[k]] === h.id) touches = true;
    if (touches) {
      target = t;
      break;
    }
  }
  assert.ok(target >= 0);
  game.queueIntent({ type: 'action', tile: target, ratio: 0.5, playerId: h.id });
  game.tick();
  const committed = h.troopsInAttacks();
  assert.ok(committed > 0, 'hay un ataque');
  const sum = total(h);
  order(game, h, { op: 'in', ratio: 1 });
  assert.equal(h.troopsInAttacks(), committed, 'el ataque no cambia');
  assert.ok(Math.abs(total(h) - sum) < 1e-6);
  assert.ok(game.bankStatus(h).available === 0 || game.bankStatus(h).room < 1);
});

test('B06: mejorar, mudar y perder el ayuntamiento; el techo que baja no borra lo guardado', () => {
  const { game, h, o } = play();
  h.troops = 30000;
  h.gold = 1e9;
  order(game, h, { op: 'in', amount: 10000 });
  const cap0 = game.bankCap(h);
  // Mejora: conserva la reserva y gana sitio
  h.troops = h.maxTroops();
  game.queueIntent({ type: 'build', kind: 'capUp', playerId: h.id });
  game.tick();
  while (h.capital.work) game.tick();
  assert.ok(h.capital.bank >= 10000, 'conserva lo guardado');
  assert.ok(game.bankCap(h) > cap0, 'más sitio');
  // Mudanza: conserva la reserva
  const before = h.capital.bank;
  let dest = -1;
  for (const t of game.map.landTiles) {
    if (game.owner[t] === h.id && game.canMoveCapital(h, t).ok) {
      dest = t;
      break;
    }
  }
  assert.ok(dest >= 0);
  game.moveCapital(h, dest);
  assert.equal(h.capital.bank, before);
  assert.equal(game.bankStatus(h).reserve, Math.floor(before));
  // Si el techo baja por debajo de lo guardado: se conserva, pero no cabe más
  h.capital.bank = game.bankCap(h) + 5000;
  const kept = h.capital.bank;
  assert.equal(game.bankStatus(h).canDeposit, false);
  order(game, h, { op: 'in', amount: 100 });
  assert.equal(h.capital.bank, kept);
  // Captura: el que la toma se lleva la mitad y el resto se pierde
  const cap = h.capital;
  cap.bank = 8000;
  const oTroops = o.troops;
  game._capitalFalls(cap, h.id, o.id);
  assert.equal(cap.bank, 0);
  assert.ok(o.troops >= oTroops + 8000 * MECH.capital.bankLoot - 1, 'la mitad al conquistador');
  assert.equal(game.bankStatus(h).canDeposit, false);
});

test('B07: por la red viajan la cantidad y el número de orden; dos clientes acaban igual', () => {
  const clean = cleanIntent({ type: 'bank', op: 'in', amount: 2500, seq: 1_790_000_000_001, extra: 'x' });
  assert.deepEqual(clean, { type: 'bank', op: 'in', amount: 2500, seq: 1_790_000_000_001 });
  assert.equal(cleanIntent({ type: 'bank', op: 'in', amount: -3 }).amount, undefined);
  // Todo lo que entiende el motor pasa el filtro de la red (antes se perdían «activate» y «moveCapital»)
  const src = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  const kinds = new Set([...src.matchAll(/it\.type === '([a-zA-Z]+)'/g)].map((m) => m[1]));
  for (const k of kinds) assert.ok(INTENT_TYPES.has(k), `la red deja pasar «${k}»`);
  assert.deepEqual(cleanIntent({ type: 'activate', what: 'point', id: 7 }), { type: 'activate', what: 'point', id: 7 });
  assert.deepEqual(cleanIntent({ type: 'moveCapital', tile: 1234 }), { type: 'moveCapital', tile: 1234 });
  // Dos clientes con las mismas órdenes (una repetida por la red) acaban con la misma huella
  const a = play();
  const b = play();
  const orders = [
    { type: 'bank', op: 'in', amount: 4000, seq: 11 },
    { type: 'bank', op: 'in', amount: 4000, seq: 11 },
    { type: 'bank', op: 'out', amount: 1500, seq: 12 },
  ];
  for (const g of [a, b]) {
    g.h.troops = 20000;
    for (const it of orders) g.game.queueIntent({ ...it, playerId: g.h.id });
    for (let i = 0; i < 20; i++) g.game.tick();
  }
  assert.equal(stateHash(a.game), stateHash(b.game));
  assert.equal(a.h.capital.bank, b.h.capital.bank);
});

test('Con trabajadores: la vista previa ya trae el reparto del turno siguiente', () => {
  const { game, h } = play({ economy: 'workers' });
  h.workers = 30000;
  h.troops = 70000;
  h.soldierShare = 0.7;
  const pv = game.bankPreview(h, 'in', 10000);
  const sum = total(h);
  order(game, h, { op: 'in', amount: 10000 });
  assert.equal(total(h), sum, 'la población entera se conserva');
  const g = h.growthPerTick();
  game.tick();
  assert.ok(Math.abs(h.troops - pv.available) <= g + 2, `disponibles tras el turno ≈ vista previa (${h.troops} vs ${pv.available})`);
});
