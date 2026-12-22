// La rendición no tiene vuelta atrás, así que viaja firmada por quien se rinde y
// todos lo comprueban: ni siquiera el anfitrión (que reparte las órdenes de cada
// turno) puede rendir a otro. Con el canal firmado de verdad (firma.js, net.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIdentity } from '../src/firma.js';
import { PeerChannel } from '../src/net.js';
import { NetSync, stateHash } from '../src/multiplayer.js';
import { mkGame } from './arnes-red.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Tema público en memoria. */
function tema() {
  const subs = new Set();
  return () => {
    const bus = {
      fn: null,
      send(m) {
        const s = JSON.stringify(m);
        for (const b of subs) if (b !== bus) b.fn?.(JSON.parse(s));
      },
      onMessage: (fn) => (bus.fn = fn),
      connected: () => true,
      onConnection(fn) {
        queueMicrotask(() => fn(true));
        return () => {};
      },
      close: () => subs.delete(bus),
    };
    subs.add(bus);
    return bus;
  };
}

/** Partida con canales firmados: el primero es el anfitrión. */
async function partida(n, { coop = false } = {}) {
  const bus = tema();
  const ids = await Promise.all(Array.from({ length: n }, () => createIdentity()));
  const chans = ids.map((identity) => new PeerChannel(bus(), identity.id, { timeout: 15000, identity, name: 'sala-abcde' }));
  for (let k = 0; k < 400 && !chans.every((c) => c.peers().length === n); k++) await wait(5);
  const peers = ids.map((i) => i.id);
  const p2p = new Map(peers.map((p, i) => [p, coop ? 1 : i + 1]));
  const slots = new Map(peers.map((p, i) => [p, i]));
  const T = { clock: 1000 };
  const mk = (i, extra = {}) => new NetSync(chans[i], games[i], { isHost: i === 0, hostPeer: peers[0], myPlayerId: p2p.get(peers[i]), mySlot: i, peerToPlayer: p2p, peerToSlot: slots, myPeer: peers[i], succession: peers, now: () => T.clock, ...extra });
  const games = peers.map(() => mkGame(coop ? 1 : n));
  const S = peers.map((_, i) => mk(i));
  S[0]._stopTicker();
  const run = async (turnos) => {
    for (let k = 0; k < turnos; k++) {
      T.clock += 100;
      for (const s of S) if (!s.stopped) s.update();
      await wait(3);
    }
  };
  const recarga = (i) => {
    S[i].stop();
    games[i] = mkGame(n);
    S[i] = mk(i, { reentry: true });
    return S[i];
  };
  const fin = async () => {
    for (const s of S) s.stop();
    for (const c of chans) await c.leave();
  };
  return { S, games, chans, peers, T, run, recarga, fin };
}
const rendido = (g, id) => !!g.players[id].surrendered;

test('un anfitrión manipulado no puede rendir a los demás', async (t) => {
  const x = await partida(3);
  t.after(x.fin);
  await x.run(20);
  const [h] = x.S;
  // Mete en su cola la rendición de los otros dos: sin firma, y con la suya propia
  h.queue.push({ type: 'surrender', playerId: 2, u: '1.x.1' });
  h.localIntent({ type: 'surrender' }); // (la suya, de verdad: firmada para él)
  await x.run(2);
  const suya = [...h.history.values()].flat().find((it) => it.type === 'surrender' && it.playerId === 1) || h.queue.find((it) => it.playerId === 1);
  assert.ok(suya && suya.pk && suya.s, 'la rendición de verdad va firmada');
  h.queue.push({ ...suya, playerId: 3 });
  h.queue.push({ ...suya, playerId: 3, u: '2.x.7' });
  await x.run(30);
  for (const i of [1, 2]) {
    assert.ok(!rendido(x.games[i], 2), 'en los demás, el 2 sigue en pie');
    assert.ok(!rendido(x.games[i], 3), 'y el 3 también');
    assert.ok(rendido(x.games[i], 1), 'el que se ha rendido de verdad es él');
  }
  assert.equal(stateHash(x.games[1]), stateHash(x.games[2]), 'los que juegan limpio siguen a la par');
});

test('la rendición de verdad llega a todos, aunque quien se rinde se vaya en ese momento', async (t) => {
  const x = await partida(3);
  t.after(x.fin);
  await x.run(20);
  // Como al pulsar «Menú»: se rinde y sale en el mismo instante
  x.S[1].localIntent({ type: 'surrender' });
  x.S[1].stop();
  x.S[1].stopped = true;
  await x.chans[1].leave();
  await x.run(20);
  assert.ok(rendido(x.games[0], 2), 'en el anfitrión');
  assert.ok(rendido(x.games[2], 2), 'y en el otro invitado');
  // Y quien recarga la página después repite la partida entera y la comprueba igual,
  // aunque el que se rindió ya no esté para dar su clave
  const c = x.recarga(2);
  await x.run(60);
  assert.ok(!c.recovering);
  assert.ok(rendido(x.games[2], 2));
  assert.ok(!c.desynced);
});

test('una rendición de otra ronda no vale en esta', async (t) => {
  const x = await partida(2);
  t.after(x.fin);
  await x.run(10);
  const otra = new NetSync(x.chans[1], mkGame(2), { isHost: false, hostPeer: x.peers[0], myPlayerId: 2, mySlot: 1, peerToPlayer: new Map([[x.peers[0], 1], [x.peers[1], 2]]), peerToSlot: new Map([[x.peers[0], 0], [x.peers[1], 1]]), myPeer: x.peers[1], ronda: 2, now: () => x.T.clock });
  await wait(20);
  otra.localIntent({ type: 'surrender' });
  const [[u, { intent }]] = [...otra.outbox];
  otra.stop();
  x.S[0].queue.push({ ...intent, playerId: 2, u });
  await x.run(20);
  assert.ok(!rendido(x.games[1], 2));
});

test('en cooperativo nadie puede rendir la nación que comparte con otro', async (t) => {
  const x = await partida(2, { coop: true });
  t.after(x.fin);
  await x.run(10);
  x.S[1].localIntent({ type: 'surrender' });
  await x.run(20);
  assert.ok(!rendido(x.games[0], 1));
  assert.ok(!rendido(x.games[1], 1));
});
