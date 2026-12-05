// Frentes: evolución, zona y refuerzo desde la reserva (documento de gameplay, P2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrontTrend, TREND_MIN_TICKS, TREND_TICKS, compass, frontStatus, frontZone } from '../src/frentes.js';
import { Game } from '../src/game.js';
import { generateMap } from '../src/map.js';
import { DEFAULT_RULES } from '../src/config.js';
import { cleanIntent } from '../src/multiplayer.js';

test('evolución: cuenta lo conquistado en los últimos 10 s y calla hasta tener datos', () => {
  const t = new FrontTrend();
  assert.deepEqual(t.read(0), { tiles: 0, span: 0 });
  t.note(1000, 0);
  t.note(1020, 40);
  assert.equal(frontStatus(t.read(1020)), null, 'con 2 s de datos aún no se dice nada');
  for (let k = 1040; k <= 1100; k += 20) t.note(k, 40 + (k - 1020) * 3);
  const r = t.read(1100);
  assert.equal(r.span, 100);
  assert.equal(r.tiles, 40 + 80 * 3);
  assert.equal(frontStatus(r).kind, 'avanza');
  // Se para: a los 10 s sin ganar nada, «frenado»
  for (let k = 1120; k <= 1220; k += 20) t.note(k, 280);
  assert.equal(t.read(1220).tiles, 0);
  assert.equal(frontStatus(t.read(1220)).kind, 'frenado');
  assert.ok(t.log.length <= TREND_TICKS / 20 + 2, 'no guarda historia sin fin');
});

test('evolución: el ataque que recibes dice lo que pierdes o que lo contienes; en retirada, nada', () => {
  const t = new FrontTrend();
  for (let k = 0; k <= TREND_MIN_TICKS + 20; k += 10) t.note(k, k * 2);
  const r = t.read(TREND_MIN_TICKS + 20);
  assert.equal(frontStatus(r, { incoming: true }).kind, 'pierdes');
  assert.match(frontStatus(r, { incoming: true }).text, /Pierdes 140/);
  assert.equal(frontStatus({ tiles: 0, span: 100 }, { incoming: true }).kind, 'contenido');
  assert.equal(frontStatus(r, { retreating: true }), null);
  // Un ataque nuevo contra el mismo rival (la cuenta vuelve a cero) no arrastra lo anterior
  t.note(400, 0);
  assert.deepEqual(t.read(400), { tiles: 0, span: 0 });
});

test('zona: el rumbo desde tu ayuntamiento (la y crece hacia el sur)', () => {
  assert.equal(compass(10, 0), 'al este');
  assert.equal(compass(0, -10), 'al norte');
  assert.equal(compass(-7, 7), 'al suroeste');
  assert.equal(compass(-10, 1), 'al oeste');
  const map = { x: (t) => t % 100, y: (t) => Math.floor(t / 100) };
  const home = 50 * 100 + 50;
  assert.equal(frontZone(map, home, 50, 20), 'al norte');
  assert.equal(frontZone(map, home, 80, 80), 'al sureste');
  assert.equal(frontZone(map, home, 52, 51, 6), 'junto a tu ayuntamiento');
  assert.equal(frontZone(map, -1, 10, 10), '');
});

/** Partida mínima: tú y un vecino, ya desplegados y con ayuntamiento. */
function partida() {
  const map = generateMap(120, 80, 5);
  const game = new Game({ map, seed: 9, rules: { ...DEFAULT_RULES, profile: 'clasico', colonies: 0, lugares: false } });
  const yo = game.addPlayer('Tú', [40, 120, 255], true);
  game.human = yo;
  game.addBots(3, 'facil');
  game.start();
  game.spawnPlayer(yo, game.findSpawnTile());
  for (let i = 0; i < 400 && (game.phase !== 'playing' || !yo.capital); i++) game.tick();
  return { game, yo };
}

test('un ataque cuenta las casillas que conquista (y solo eso: no decide nada)', () => {
  const { game, yo } = partida();
  assert.equal(game.phase, 'playing');
  game.launchAttack(yo, 0, Math.floor(yo.troops * 0.5));
  const atk = yo.attacks.get(0);
  assert.ok(atk, 'hay ataque a tierra libre');
  assert.equal(atk.won, 0);
  const before = yo.tiles;
  for (let i = 0; i < 60; i++) game.tick();
  assert.ok(atk.won > 0, 'ha conquistado algo');
  assert.ok(yo.tiles - before >= atk.won, 'lo conquistado casilla a casilla, como mucho lo ganado (los cercos van aparte)');
});

test('de la reserva al frente: los mismos soldados salen de la reserva y entran en el ataque', () => {
  const { game, yo } = partida();
  assert.ok(yo.capital, 'hay ayuntamiento');
  const guardados = game.bankDeposit(yo, 0.4);
  assert.ok(guardados > 0);
  game.launchAttack(yo, 0, Math.floor(yo.troops * 0.2));
  const atk = yo.attacks.get(0);
  assert.ok(atk && !atk.done);
  const total = () => yo.troops + yo.capital.bank + atk.troops;
  const antes = { total: total(), casa: yo.troops, reserva: yo.capital.bank, frente: atk.troops };
  // La orden completa, como llega del jugador
  game.queueIntent({ type: 'reinforce', targetId: 0, ratio: 0.5, fromBank: true, playerId: yo.id });
  game._applyIntents ? game._applyIntents() : game.tick();
  const sacados = antes.reserva - yo.capital.bank;
  assert.equal(sacados, Math.floor(antes.reserva * 0.5), 'sale la mitad de la reserva');
  assert.ok(atk.troops > antes.frente, 'y llega al frente');
  // Ni un soldado de más: lo que cambia el total en ese turno es el crecimiento y las bajas, nunca la orden
  const again = partida();
  const y2 = again.yo;
  again.game.bankDeposit(y2, 0.4);
  again.game.launchAttack(y2, 0, Math.floor(y2.troops * 0.2));
  const a2 = y2.attacks.get(0);
  const antes2 = y2.troops + y2.capital.bank + a2.troops;
  assert.equal(antes2, antes.total, 'misma partida, mismo punto de partida');
  assert.ok(again.game._reinforceFromBank(y2, a2, 0.5));
  assert.equal(y2.troops + y2.capital.bank + a2.troops, antes2, 'la orden no crea ni destruye soldados');
  assert.equal(y2.troops, antes.casa, 'los de casa no se tocan');
});

test('de la reserva al frente: sin reserva, sin frente o sin ayuntamiento no pasa nada', () => {
  const { game, yo } = partida();
  game.launchAttack(yo, 0, Math.floor(yo.troops * 0.2));
  const atk = yo.attacks.get(0);
  const frente = atk.troops;
  const casa = yo.troops;
  assert.equal(game.reinforce(yo, 0, 0.5, true), false, 'reserva vacía');
  assert.equal(atk.troops, frente);
  assert.equal(yo.troops, casa);
  game.bankDeposit(yo, 0.3);
  assert.equal(game.reinforce(yo, 7777, 0.5, true), false, 'no hay ataque contra ese rival');
  assert.ok(yo.capital.bank > 0, 'y la reserva sigue donde estaba');
});

test('la orden por la red: «fromBank» solo viaja en un refuerzo y solo si es true', () => {
  assert.deepEqual(cleanIntent({ type: 'reinforce', targetId: 3, ratio: 0.25, fromBank: true }), { type: 'reinforce', targetId: 3, ratio: 0.25, fromBank: true });
  assert.deepEqual(cleanIntent({ type: 'reinforce', targetId: 3, ratio: 0.25, fromBank: 'sí' }), { type: 'reinforce', targetId: 3, ratio: 0.25 });
  assert.equal(cleanIntent({ type: 'cancelAttack', targetId: 3, fromBank: true }).fromBank, undefined);
});
