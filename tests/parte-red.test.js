// Parte de guerra en línea: el parón de 30 s lo marca el anfitrión (deja de
// dar turnos) y los invitados esperan sin pedir reenvíos ni dar la alarma.
// Lo que se comprueba, con una red de mentira y el reloj a mano:
//  · todos llegan a la marca y se quedan en ella los 30 s;
//  · durante el parón no viaja ningún turno ni petición de reenvío, y nadie
//    dice «Esperando al anfitrión…»;
//  · pasados los 30 s la partida sigue y todos llevan la misma;
//  · si el anfitrión se va a mitad del parón, quien toma el relevo termina el
//    mismo parón (no empieza otro de 30 s).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, DEFAULT_RULES, TICK_MS } from '../src/config.js';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { NetSync, stateHash } from '../src/multiplayer.js';

const MARCA = CONFIG.spawnTicks + CONFIG.breakEvery;
const HOLD_TURNS = CONFIG.breakHoldMs / TICK_MS;

/** Red de mentira con cola (como la de relevo.test.js, sin cortes): lo emitido se reparte al llamar a deliver(). */
function network() {
  const channels = [];
  const queue = [];
  const sent = [];
  function channel(peer) {
    const topics = new Map();
    const ch = {
      peer,
      topics,
      heard: 0,
      closed: false,
      clock: () => 0,
      emit(topic, data) {
        if (!ch.closed) {
          sent.push({ peer, topic, data });
          queue.push({ from: ch, topic, data: JSON.parse(JSON.stringify(data)) });
        }
        return Promise.resolve();
      },
      on(topic, fn) {
        if (!topics.has(topic)) topics.set(topic, new Set());
        topics.get(topic).add(fn);
        return () => topics.get(topic).delete(fn);
      },
      onPeers: () => () => {},
      connected: () => true,
      quiet: () => ch.clock() - ch.heard,
    };
    channels.push(ch);
    return ch;
  }
  function deliver() {
    for (let round = 0; round < 8 && queue.length; round++) {
      for (const m of queue.splice(0)) {
        for (const other of channels) {
          if (other === m.from || other.closed) continue;
          other.heard = other.clock();
          for (const fn of [...(other.topics.get(m.topic) || [])]) fn({ topic: m.topic, data: m.data, peer: m.from.peer, isMe: false });
        }
      }
    }
  }
  /** Los latidos de presencia de la red de verdad (cada 1,5 s): nadie se queda «sin oír a nadie». */
  const beat = () => {
    for (const ch of channels) if (!ch.closed) ch.heard = ch.clock();
  };
  return { channel, deliver, sent, beat };
}

function mkGame(n, seed) {
  const map = generateMap(160, 110, 9);
  const g = new Game({ map, seed, rules: { ...DEFAULT_RULES, winShare: 0.9 } });
  for (let i = 0; i < n; i++) g.addPlayer(`J${i}`, [60 * i, 0, 255], true);
  g.addBots(5, 'facil', null);
  g.start();
  return g;
}

function setup(ids, seed = 9) {
  const net = network();
  const games = ids.map(() => mkGame(ids.length, seed));
  const p2p = new Map(ids.map((p, i) => [p, i + 1]));
  const slots = new Map(ids.map((p, i) => [p, i]));
  const T = { clock: 1000 };
  const now = () => T.clock;
  const chans = ids.map((p) => net.channel(p));
  for (const ch of chans) ch.clock = now;
  const S = ids.map((p, i) => new NetSync(chans[i], games[i], { isHost: i === 0, hostPeer: ids[0], myPlayerId: i + 1, mySlot: i, peerToPlayer: p2p, peerToSlot: slots, myPeer: p, succession: ids, now }));
  const quiet = () => {
    for (const s of S) {
      if (s._stopTicker) {
        s._stopTicker();
        s._stopTicker = null;
      }
    }
  };
  quiet();
  net.deliver();
  /** Pasan `n` turnos de reloj: todos avanzan lo suyo y los mensajes llegan. */
  const run = (n) => {
    for (let i = 0; i < n; i++) {
      T.clock += TICK_MS;
      net.beat();
      for (const s of S) if (!s.stopped) s.update();
      quiet();
      net.deliver();
      for (const s of S) if (!s.stopped && !s.isHost) s.update();
      net.deliver();
    }
  };
  const end = () => {
    for (const s of S) s.stop();
  };
  return { net, games, S, T, run, end, chans };
}

function freeTile(g, frac, pid) {
  const m = g.map;
  for (let k = Math.floor(m.landTiles.length * frac); k < m.landTiles.length; k += 13) {
    const t = m.landTiles[k];
    if (g.owner[t] === 0 && g.spawnCheck(g.players[pid], t).ok) return t;
  }
  throw new Error('sin casilla libre');
}

/** Todos eligen dónde nacer y se juega hasta que el anfitrión llega a la marca. */
function hastaLaMarca(x) {
  x.S.forEach((s, i) => s.localIntent({ type: 'action', tile: freeTile(x.games[i], 0.1 + 0.25 * i, i + 1), ratio: 0.2 }));
  for (let k = 0; k < 400 && x.games[0].ticks < MARCA; k++) x.run(10);
  assert.equal(x.games[0].phase, 'playing', 'la partida de prueba llega a la marca');
  assert.equal(x.games[0].ticks, MARCA, 'el anfitrión se para justo en la marca');
}

test('en línea: todos se paran 30 s en la marca, sin turnos ni reenvíos, y luego siguen a la par', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  hastaLaMarca(x);
  x.run(5);
  for (const g of x.games) assert.equal(g.ticks, MARCA, 'todos llegan a la marca');
  for (const s of x.S) assert.ok(s.breakLeft() > 0, `${s.myPeer} sabe que está en el parón`);
  assert.ok(h.breakLeft() <= CONFIG.breakHoldMs && h.breakLeft() > CONFIG.breakHoldMs - 3000);
  // 29 s de parón: no viaja ningún turno ni petición de reenvío, y nadie da la alarma
  const desde = x.net.sent.length;
  x.run(HOLD_TURNS - 20);
  const enParon = x.net.sent.slice(desde);
  const avisos = enParon.filter((m) => m.topic === 'turn');
  assert.equal(avisos.filter((m) => m.data.turns.length).length, 0, 'el anfitrión no da turnos');
  assert.ok(avisos.length >= 10 && avisos.length <= 16, `solo dice que sigue ahí, cada 2 s (${avisos.length})`);
  assert.equal(enParon.filter((m) => m.topic === 'resend').length, 0, 'los invitados no piden reenvíos');
  for (const g of x.games) assert.equal(g.ticks, MARCA);
  for (const s of x.S) assert.equal(s.status, '', `${s.myPeer} no avisa de nada`);
  assert.ok(a.breakLeft() > 0 && b.breakLeft() > 0);
  // Pasados los 30 s, la partida sigue
  x.run(60);
  for (const g of x.games) assert.ok(g.ticks > MARCA + 20, 'la partida sigue');
  for (const s of x.S) assert.equal(s.breakLeft(), 0);
  // …con alto el fuego, y todos con la misma partida
  assert.ok(x.games.every((g) => g.inCeasefire()));
  x.run(20);
  h._flush();
  x.net.deliver();
  for (let k = 0; k < 40; k++) {
    x.T.clock += TICK_MS;
    x.net.beat();
    a.update();
    b.update();
    x.net.deliver();
  }
  const t = Math.min(...x.games.map((g) => g.ticks));
  assert.ok(t > MARCA, 'comparable');
  assert.ok(x.games.every((g) => g.ticks === x.games[0].ticks && stateHash(g) === stateHash(x.games[0])), 'la misma partida en todos');
  x.end();
});

test('en línea: si el anfitrión se va a mitad del parón, el relevo termina el mismo parón', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  hastaLaMarca(x);
  x.run(5);
  const llegada = x.T.clock;
  // 12 s de parón y el anfitrión abandona
  x.run(120);
  h.announceLeave('abandono');
  h.stop();
  h.stopped = true;
  x.chans[0].closed = true;
  x.net.deliver();
  x.run(10);
  assert.ok(a.isHost, 'A toma el relevo');
  assert.equal(x.games[1].ticks, MARCA, 'y sigue en la marca');
  assert.ok(a.breakLeft() > 0 && a.breakLeft() < CONFIG.breakHoldMs - 10000, 'sin volver a empezar los 30 s');
  // A los 30 s de haber llegado (no 30 s después del relevo), la partida sigue
  let salida = 0;
  for (let k = 0; k < 400 && !salida; k++) {
    x.run(1);
    if (x.games[1].ticks > MARCA) salida = x.T.clock;
  }
  assert.ok(salida, 'la partida sigue con el nuevo anfitrión');
  const espera = salida - llegada;
  assert.ok(espera > CONFIG.breakHoldMs - 2000 && espera < CONFIG.breakHoldMs + 4000, `el parón dura lo suyo (${espera} ms)`);
  x.run(40);
  assert.ok(x.games[2].ticks > MARCA + 10, 'B le sigue');
  x.end();
});

test('en línea: en los 30 s del parón, sin turnos, nadie puede quedarse con la partida', () => {
  const x = setup(['h', 'a', 't', 'b']);
  const [h, a, t, b] = x.S;
  hastaLaMarca(x);
  x.run(5);
  t.stop();
  t.stopped = true;
  for (let k = 0; k < 27; k++) {
    x.chans[2].emit('anfitrion', { r: 1, t: MARCA, e: 1 });
    x.chans[2].emit('turn', { r: 1, e: 1, f: MARCA, turns: [[MARCA + 1, []]] });
    x.run(10);
  }
  assert.ok(h.isHost, 'manda el de siempre');
  assert.equal(a.hostPeer, 'h');
  assert.equal(b.hostPeer, 'h');
  for (const i of [0, 1, 3]) assert.equal(x.games[i].ticks, MARCA, 'y nadie se salta el parón');
  x.run(60);
  assert.ok(x.games[0].ticks > MARCA);
  x.end();
});
