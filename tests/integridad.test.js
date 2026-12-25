// Integridad del motor y de las órdenes: lo que un cliente manipulado o un
// caso límite no puede romper. Órdenes a medias, valores que no son números,
// la reserva de una capital frente a desembarcos y cercos, la huella de
// sincronía y las claves de cada puesto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RES } from '../src/config.js';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { NetSync, cleanIntent, stateHash } from '../src/multiplayer.js';
import { Rng, mulberry32 } from '../src/rng.js';
import { buildNow, casillaPara, sinBloqueos } from './ayuda.js';

function partida(seed = 1234, rules = {}) {
  const map = generateMap(200 * RES, 120 * RES, seed);
  const game = new Game({ map, seed, rules });
  game.addPlayer('A', [255, 0, 0], true);
  game.addPlayer('B', [0, 0, 255], true);
  game.addBots(6);
  game.addColonies(5);
  game.start();
  while (game.phase === 'spawn') game.tick();
  for (let i = 0; i < 50; i++) game.tick();
  return game;
}

/** Una casilla de tierra libre pegada a la frontera de `p`. */
function tierraLibre(game, p) {
  const nb = new Int32Array(4);
  for (const t of p.border) {
    const c = game.map.neighbors(t, nb);
    for (let k = 0; k < c; k++) if (game.map.isLand(nb[k]) && game.owner[nb[k]] === 0) return nb[k];
  }
  return -1;
}

function todoFinito(game) {
  for (const p of game.players) {
    if (!p) continue;
    assert.ok(Number.isFinite(p.troops) && p.troops >= 0, `tropas de ${p.name}: ${p.troops}`);
    assert.ok(Number.isFinite(p.gold) && p.gold >= 0, `oro de ${p.name}: ${p.gold}`);
    if (p.capital) assert.ok(Number.isFinite(p.capital.bank) && p.capital.bank >= 0, `reserva de ${p.name}: ${p.capital.bank}`);
  }
}

test('una orden a la que le falta un campo se descarta entera', () => {
  assert.equal(cleanIntent({ type: 'action', tile: 10 }), null, 'atacar sin porcentaje');
  assert.equal(cleanIntent({ type: 'action', tile: 10, ratio: NaN }), null);
  assert.equal(cleanIntent({ type: 'action', ratio: 0.5 }), null, 'atacar sin casilla');
  assert.equal(cleanIntent({ type: 'donate', targetId: 2, resource: 'gold' }), null, 'enviar sin porcentaje');
  assert.equal(cleanIntent({ type: 'reinforce', targetId: 2 }), null);
  assert.equal(cleanIntent({ type: 'research' }), null);
  assert.equal(cleanIntent({ type: 'spec', spec: 'NO' }), null);
  assert.equal(cleanIntent({ type: 'moveCapital' }), null);
  assert.equal(cleanIntent({ type: 'bank', amount: 5 }), null, 'reserva sin decir si entra o sale');
  // Las de verdad pasan tal cual (las que manda el juego)
  assert.deepEqual(cleanIntent({ type: 'action', tile: 10, ratio: 0.2 }), { type: 'action', tile: 10, ratio: 0.2 });
  assert.deepEqual(cleanIntent({ type: 'build', kind: 'capUp' }), { type: 'build', kind: 'capUp' });
  assert.deepEqual(cleanIntent({ type: 'bank', op: 'in', amount: 5, seq: 7 }), { type: 'bank', op: 'in', amount: 5, seq: 7 });
  assert.deepEqual(cleanIntent({ type: 'respondAlliance', fromId: 3, accept: true }), { type: 'respondAlliance', fromId: 3, accept: true });
  assert.deepEqual(cleanIntent({ type: 'surrender' }), { type: 'surrender' });
  assert.deepEqual(cleanIntent({ type: 'askHelp' }), { type: 'askHelp' });
});

test('aunque llegue al motor, un ataque sin porcentaje no conquista nada ni deja valores rotos', () => {
  const g = partida();
  const A = g.players[1];
  const antes = A.tiles;
  const tile = tierraLibre(g, A);
  assert.ok(tile >= 0);
  for (const ratio of [undefined, NaN, 'todo', null]) g.queueIntent({ type: 'action', tile, ratio, playerId: 1 });
  for (let i = 0; i < 6; i++) g.tick();
  assert.ok(A.tiles < antes + 50, `tenía ${antes} casillas y ahora ${A.tiles}`);
  assert.equal(A.attacks.size, 0, 'ningún ataque en marcha');
  todoFinito(g);
  // Con un porcentaje de verdad sí ataca
  g.queueIntent({ type: 'action', tile: tierraLibre(g, A), ratio: 0.3, playerId: 1 });
  g.tick();
  assert.equal(A.attacks.size, 1);
  todoFinito(g);
});

test('enviar ayuda sin porcentaje no mueve nada ni deja oro o tropas rotos', () => {
  const g = partida(77);
  const [A, B] = [g.players[1], g.players[2]];
  A.allies.add(B.id);
  B.allies.add(A.id);
  A.gold = 500000;
  const oro = [A.gold, B.gold];
  const tropas = [A.troops, B.troops];
  for (const ratio of [undefined, NaN]) {
    assert.equal(g.donate(A, B, 'gold', ratio), false);
    assert.equal(g.donate(A, B, 'troops', ratio), false);
  }
  assert.deepEqual([A.gold, B.gold], oro);
  assert.deepEqual([A.troops, B.troops], tropas);
  assert.equal(g.donate(A, B, 'gold', 0.5), true);
  assert.equal(A.gold, 250000);
  todoFinito(g);
});

test('investigar o especializarse con un nombre heredado («constructor») no hace nada', () => {
  const g = partida(5, { profile: 'trinchera' });
  const A = g.players[1];
  A.gold = 5e6;
  for (const id of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
    assert.ok(!g.startResearch(A, id), id);
    assert.equal(g.setSpec(A, id), false, id);
  }
  assert.equal(A.gold, 5e6, 'sin gastar oro');
  assert.ok(!A.spec && !A.research);
});

test('un desembarco en una capital costera choca antes con su reserva: no la toma con la guarnición intacta', () => {
  const seed = 11;
  const map = generateMap(220 * RES, 130 * RES, seed);
  const mk = () => {
    const game = new Game({ map, seed });
    const a = game.addPlayer('A', [255, 0, 0], true);
    const b = game.addPlayer('B', [0, 255, 0], true);
    game.human = a;
    game.start();
    const body = map.landBodySizes.indexOf(Math.max(...map.landBodySizes));
    const coast = [...map.landTiles].filter((t) => map.masaTierra(t) === body && map.coastal[t]);
    const ta = coast[Math.floor(coast.length * 0.2)];
    assert.ok(game.spawnPlayer(a, ta));
    const tb = coast.find((t) => game.owner[t] === 0 && (map.x(t) - map.x(ta)) ** 2 + (map.y(t) - map.y(ta)) ** 2 > 120 ** 2 && game.spawnCheck(b, t).ok);
    assert.ok(game.spawnPlayer(b, tb));
    while (game.phase === 'spawn') game.tick();
    for (let i = 0; i < 10; i++) game.tick();
    sinBloqueos(game);
    for (const t of map.landTiles) {
      if (game.owner[t] === b.id && map.coastal[t] && game.canMoveCapital(b, t).ok) {
        game.moveCapital(b, t);
        break;
      }
    }
    assert.ok(map.coastal[b.capital.tile], 'la capital de B está en la costa');
    a.gold = 1e8;
    a.troops = 200000;
    b.troops = 20000;
    assert.ok(buildNow(game, a, 'port', casillaPara(game, a, 'port')));
    return { game, a, b };
  };
  const desembarca = ({ game, a, b }, banco, tropas) => {
    const capTile = b.capital.tile;
    b.capital.bank = banco;
    assert.ok(game.launchBoat(a, capTile, tropas));
    for (let i = 0; i < 3000 && game.boats.length; i++) {
      // (que la reserva no se rellene sola por el camino: aquí se mide el choque)
      if (b.capital && b.capital.tile === capTile) b.capital.bank = banco;
      game.tick();
    }
    assert.equal(game.boats.length, 0, 'el barco llegó');
    return capTile;
  };
  // Menos tropas que reserva: rechazado, la capital sigue en su sitio y la reserva baja 1 a 1
  let x = mk();
  let capTile = desembarca(x, 40000, 30000);
  assert.equal(x.game.owner[capTile], x.b.id, 'la casilla de la capital sigue siendo de B');
  assert.equal(x.b.capital.tile, capTile);
  assert.equal(Math.round(x.b.capital.bank), 10000, 'la reserva pierde lo mismo que el desembarco');
  assert.equal(x.a.stats.capitals || 0, 0);
  // Más tropas que reserva: la vacía y entra con lo que queda
  x = mk();
  capTile = desembarca(x, 20000, 90000);
  assert.equal(x.game.owner[capTile], x.a.id, 'vaciada la reserva, el desembarco entra');
  // Sin reserva, como siempre
  x = mk();
  capTile = desembarca(x, 0, 30000);
  assert.equal(x.game.owner[capTile], x.a.id);
});

test('una capital con reserva no cae por cerco; sin reserva, sí', () => {
  const g = partida(21);
  const [A, B] = [g.players[1], g.players[2]];
  const cap = B.capital;
  assert.ok(cap && cap.zone, 'B tiene capital con su zona');
  // Todo lo de B fuera de la zona de su capital pasa a A: queda una bolsa cercada
  const zona = [];
  for (let t = 0; t < g.map.size; t++) {
    if (g.owner[t] !== B.id) continue;
    if (g.capitalZone(B, t)) zona.push(t);
    else g.setOwner(t, A.id);
  }
  // …y un anillo de A alrededor, para que la bolsa no toque nada más
  const nb = new Int32Array(4);
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const borde = [];
    for (let t = 0; t < g.map.size; t++) {
      if (g.owner[t] === B.id || g.owner[t] === A.id || !g.map.isLand(t)) continue;
      const c = g.map.neighbors(t, nb);
      for (let k = 0; k < c; k++) {
        if (g.owner[nb[k]] === B.id) {
          borde.push(t);
          break;
        }
      }
    }
    for (const t of borde) g.setOwner(t, A.id);
  }
  // (una bolsa que toca el mar no está cercada: solo vale si la capital es de interior)
  const toca = zona.some((t) => {
    const c = g.map.neighbors(t, nb);
    for (let k = 0; k < c; k++) if (!g.map.isLand(nb[k])) return true;
    return c < 4;
  });
  assert.ok(!toca, 'la semilla de esta prueba tiene que dar una capital de interior');
  cap.bank = 5000;
  g._annexBudget = 1e9;
  assert.equal(g._tryAnnex(zona[0], A.id), false, 'con reserva, la bolsa no se anexiona');
  assert.equal(g.owner[cap.tile], B.id);
  cap.bank = 0;
  g.ticks++; // (la marca de «ya mirada» es por turno)
  g._annexBudget = 1e9;
  assert.equal(g._tryAnnex(zona[0], A.id), true, 'sin reserva, cae cercada');
});

test('reserva en cooperativo: cada puesto lleva su número de orden', () => {
  const g = partida(3);
  const A = g.players[1];
  sinBloqueos(g);
  A.troops = 100000;
  const antes = A.capital.bank;
  // El compañero (puesto 1) tiene el reloj adelantado: su orden lleva un número mucho mayor
  g.queueIntent({ type: 'bank', op: 'in', amount: 1000, seq: 9_000_000, playerId: 1, by: 1 });
  g.tick();
  g.queueIntent({ type: 'bank', op: 'in', amount: 2000, seq: 5, playerId: 1, by: 0 });
  g.tick();
  assert.equal(Math.round(A.capital.bank - antes), 3000, 'las dos órdenes se aplican');
  // La misma orden repetida (la red la duplica) no se aplica dos veces
  g.queueIntent({ type: 'bank', op: 'in', amount: 2000, seq: 5, playerId: 1, by: 0 });
  g.tick();
  assert.equal(Math.round(A.capital.bank - antes), 3000);
});

test('si las últimas naciones caen en el mismo turno, la partida termina', () => {
  const g = partida(9);
  for (let i = 1; i < g.players.length; i++) {
    const p = g.players[i];
    p.alive = false;
    p.eliminatedTick = p.weak ? g.ticks : 100 + i;
  }
  g._checkVictory();
  assert.equal(g.phase, 'ended');
  assert.ok(g.winner && !g.winner.weak, 'gana una nación, no una colonia');
  const naciones = g.players.filter((p) => p && !p.weak);
  assert.equal(g.winner, naciones[naciones.length - 1], 'la que más aguantó');
});

test('la huella de sincronía cambia si difieren quién sigue vivo, el azar, los ataques o las alianzas', () => {
  const g = partida(31);
  for (const light of [false, true]) {
    const base = stateHash(g, light);
    assert.equal(stateHash(g, light), base, 'estable');
    const B = g.players[2];
    B.alive = false;
    assert.notEqual(stateHash(g, light), base, 'una nación caída');
    B.alive = true;
    assert.equal(stateHash(g, light), base);
    const rng = g.rng;
    g.rng = new Rng(999);
    assert.notEqual(stateHash(g, light), base, 'el azar');
    g.rng = rng;
    B.allies.add(1);
    assert.notEqual(stateHash(g, light), base, 'una alianza');
    B.allies.delete(1);
    B.attacks.set(99, {});
    assert.notEqual(stateHash(g, light), base, 'un ataque');
    B.attacks.delete(99);
    g.boats.push({});
    assert.notEqual(stateHash(g, light), base, 'un barco');
    g.boats.pop();
    assert.equal(stateHash(g, light), base);
  }
  assert.notEqual(stateHash(g, true), stateHash(g, false), 'la ligera no mira el mapa');
});

test('el azar de la partida da la misma serie que antes y enseña su estado', () => {
  const a = new Rng(12345);
  const b = mulberry32(12345);
  for (let i = 0; i < 500; i++) assert.equal(a.float(), b());
  const c = new Rng(12345);
  const d = new Rng(12345);
  assert.equal(c.peek(), d.peek());
  c.float();
  assert.notEqual(c.peek(), d.peek());
  d.int(0, 9);
  assert.equal(c.peek(), d.peek(), 'mismo número de tiradas, mismo estado');
});

test('en línea, una orden solo vale con la clave del puesto de quien la manda', () => {
  const canales = [];
  const canal = (peer) => {
    const topics = new Map();
    const ch = {
      peer,
      topics,
      emit(topic, data) {
        for (const o of canales) for (const fn of [...(o.topics.get(topic) || [])]) fn({ topic, data: JSON.parse(JSON.stringify(data)), peer, isMe: o === ch });
        return Promise.resolve();
      },
      on(topic, fn) {
        if (!topics.has(topic)) topics.set(topic, new Set());
        topics.get(topic).add(fn);
        return () => topics.get(topic).delete(fn);
      },
      onPeers: () => () => {},
    };
    canales.push(ch);
    return ch;
  };
  const g = partida(41);
  const h = canal('h');
  const invitado = canal('g');
  const host = new NetSync(h, g, { isHost: true, hostPeer: 'h', myPlayerId: 1, peerToPlayer: new Map([['h', 1], ['g', 2]]), mySlot: 0, peerToSlot: new Map([['h', 0], ['g', 1]]) });
  host._stopTicker();
  const tile = tierraLibre(g, g.players[2]);
  // Con la clave del puesto 0 (el del anfitrión) no entra, y tampoco «gasta» esa clave
  invitado.emit('intent', { u: '0.1', i: { type: 'action', tile, ratio: 0.2 } });
  assert.equal(host.queue.length, 0);
  assert.ok(!host.seen.has('0.1'), 'la clave ajena no queda marcada como usada');
  // Con la suya, sí
  invitado.emit('intent', { u: '1.1', i: { type: 'action', tile, ratio: 0.2 } });
  assert.equal(host.queue.length, 1);
  assert.equal(host.queue[0].playerId, 2);
  // Y una orden a medias no llega a la cola
  invitado.emit('intent', { u: '1.2', i: { type: 'action', tile } });
  assert.equal(host.queue.length, 1);
  host.stop();
});
