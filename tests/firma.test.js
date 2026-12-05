// Remitente autenticado: en un canal público (como un tema MQTT) cualquiera
// puede publicar lo que quiera; con la firma de cada par, nadie puede hablar
// en nombre de otro ni repetir sus mensajes viejos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIdentity, importPeerKey, verifySig, isKeyId } from '../src/firma.js';
import { PeerChannel, MqttTransport } from '../src/net.js';
import { RES } from '../src/config.js';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { NetSync } from '../src/multiplayer.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Espera a que se cumpla `fn` (firmar y comprobar es asíncrono). */
async function until(fn, ms = 3000) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) throw new Error('no llegó a tiempo');
    await wait(5);
  }
}

/** «Servidor» público: reparte a todos lo que publique cualquiera, y deja ver y repetir lo que pasa. */
function publicTopic() {
  const subs = new Set();
  const log = [];
  const topic = {
    log,
    bus() {
      const bus = {
        fn: null,
        send(m) {
          const s = JSON.stringify(m);
          log.push(s);
          for (const b of subs) if (b !== bus) b.fn?.(JSON.parse(s));
        },
        onMessage(fn) {
          bus.fn = fn;
        },
        connected: () => true,
        onConnection(fn) {
          queueMicrotask(() => fn(true));
          return () => {};
        },
        close() {
          subs.delete(bus);
        },
      };
      subs.add(bus);
      return bus;
    },
    /** Un intruso publica `m` tal cual (o repite un mensaje grabado). */
    inject(m) {
      const s = typeof m === 'string' ? m : JSON.stringify(m);
      for (const b of subs) b.fn?.(JSON.parse(s));
    },
  };
  return topic;
}

async function signedChannel(topic, name = 'sala-abcde') {
  const identity = await createIdentity();
  const ch = new PeerChannel(topic.bus(), identity.id, { timeout: 15000, identity, name });
  return { ch, identity, id: identity.id };
}

test('identidad: el identificador sale de la clave, y una clave ajena no vale para él', async () => {
  const a = await createIdentity();
  const b = await createIdentity();
  assert.ok(isKeyId(a.id) && isKeyId(b.id) && a.id !== b.id);
  assert.ok(!isKeyId('abc') && !isKeyId('k0123456789abcde') && !isKeyId(null));
  const key = await importPeerKey(a.id, a.pk);
  assert.ok(key, 'su clave se acepta');
  assert.equal(await importPeerKey(a.id, b.pk), null, 'la de otro, no');
  assert.equal(await importPeerKey(a.id, 'basura'), null);
  const s = await a.sign('hola');
  assert.equal(await verifySig(key, 'hola', s), true);
  assert.equal(await verifySig(key, 'holA', s), false);
  assert.equal(await verifySig(key, 'hola', await b.sign('hola')), false);
  // Guardada y recuperada (para volver a entrar tras recargar) es la misma
  const again = await createIdentity(await a.save());
  assert.equal(again.id, a.id);
  assert.equal(await verifySig(key, 'otra vez', await again.sign('otra vez')), true);
});

test('canal firmado: los pares se ven y se oyen; lo que manda un intruso en su nombre no llega', async () => {
  const topic = publicTopic();
  const A = await signedChannel(topic);
  const B = await signedChannel(topic);
  const got = [];
  B.ch.on('orden', (m) => got.push([m.peer, m.data]));
  await until(() => A.ch.peers().length === 2 && B.ch.peers().length === 2);
  await A.ch.presence({ nombre: 'Ana' });
  await until(() => B.ch.peers().find((p) => p.peer === A.id)?.presence.nombre === 'Ana');

  // Lo que se firma es lo que viaja, aunque quien lo manda lo cambie después
  const data = { n: 1, lista: [1, 2, 3] };
  A.ch.emit('orden', data);
  data.n = 99;
  await until(() => got.length === 1);
  assert.deepEqual(got[0], [A.id, { n: 1, lista: [1, 2, 3] }]);

  // Intruso: sin firma, con una firma inventada, y con su propia clave pero el nombre de A
  const real = JSON.parse(topic.log.findLast((s) => JSON.parse(s).topic === 'orden'));
  topic.inject({ t: 'e', topic: 'orden', data: { n: 2 }, peer: A.id });
  topic.inject({ t: 'e', topic: 'orden', data: { n: 3 }, peer: A.id, ep: real.ep, n: real.n + 1, s: real.s });
  topic.inject({ ...real, data: { n: 4 } }); // el de verdad, con otro contenido
  topic.inject({ ...real, topic: 'otra', n: real.n + 5 });
  const X = await createIdentity();
  topic.inject({ t: 'e', topic: 'orden', data: { n: 5 }, peer: A.id, pk: X.pk, ep: real.ep, n: real.n + 2, s: await X.sign('x') });
  // Y repetir el de verdad tal cual no lo entrega dos veces
  topic.inject(real);
  topic.inject(real);
  await wait(60);
  assert.equal(got.length, 1, 'nada de eso llega');

  // Una presencia falsa tampoco cambia la de A, ni una despedida falsa lo echa
  topic.inject({ t: 'p', presence: { nombre: 'Falso' }, peer: A.id });
  topic.inject({ t: 'adios', peer: A.id });
  topic.inject({ t: 'adios', peer: A.id, ep: real.ep, n: 0, s: real.s });
  await wait(60);
  assert.equal(B.ch.peers().find((p) => p.peer === A.id)?.presence.nombre, 'Ana');

  // La de verdad sí: y antes sale lo que A mandó justo al irse
  A.ch.emit('orden', { n: 6 });
  await A.ch.leave();
  await until(() => B.ch.peers().length === 1);
  assert.deepEqual(got.at(-1), [A.id, { n: 6 }]);
  await B.ch.leave();
});

test('canal firmado: los mensajes viejos de un jugador no se pueden repetir a quien llega después, ni cuando él vuelve', async () => {
  const topic = publicTopic();
  const A = await signedChannel(topic);
  const B = await signedChannel(topic);
  await until(() => A.ch.peers().length === 2 && B.ch.peers().length === 2);
  A.ch.emit('orden', { rendirse: true });
  await wait(40);
  const grabado = topic.log.filter((s) => JSON.parse(s).peer === A.id);
  assert.ok(grabado.some((s) => JSON.parse(s).topic === 'orden'));

  // C llega después: le repiten todo lo que dijo A (su saludo con la clave incluido), en orden
  const C = await signedChannel(topic);
  const got = [];
  C.ch.on('orden', (m) => got.push(m.data));
  await until(() => C.ch.peers().length === 3);
  for (const s of grabado) topic.inject(s);
  await wait(80);
  assert.deepEqual(got, [], 'lo grabado antes de que C llegara no le llega como nuevo');

  // A se va: su despedida grabada no sirve para echarlo cuando vuelva a entrar
  await A.ch.leave();
  await until(() => B.ch.peers().length === 2);
  const adios = topic.log.findLast((s) => JSON.parse(s).t === 'adios' && JSON.parse(s).peer === A.id);
  const A2 = new PeerChannel(topic.bus(), A.id, { timeout: 15000, identity: A.identity, name: 'sala-abcde' });
  await until(() => B.ch.peers().length === 3 && C.ch.peers().length === 3);
  topic.inject(adios);
  for (const s of grabado) topic.inject(s); // ni lo de su canal anterior
  await wait(80);
  assert.equal(B.ch.peers().length, 3, 'sigue en la sala');
  assert.deepEqual(got, []);
  // Y lo que diga ahora sí llega
  A2.emit('orden', { ahora: 1 });
  await until(() => got.length === 1);
  assert.deepEqual(got, [{ ahora: 1 }]);

  // Una firma hecha para otra sala no vale en esta
  const otra = publicTopic();
  const A3 = new PeerChannel(otra.bus(), A.id, { timeout: 15000, identity: A.identity, name: 'sala-zzzzz' });
  const D = await signedChannel(otra, 'sala-zzzzz');
  await until(() => D.ch.peers().length === 2);
  A3.emit('orden', { deOtraSala: 1 });
  await wait(40);
  for (const s of otra.log.filter((x) => JSON.parse(x).peer === A.id)) topic.inject(s);
  await wait(80);
  assert.deepEqual(got, [{ ahora: 1 }]);
  for (const ch of [A2, B.ch, C.ch, A3, D.ch]) await ch.leave();
});

test('canal firmado: si se pierde el saludo, se repite solo y acaban viéndose', async () => {
  const topic = publicTopic();
  const A = await signedChannel(topic);
  await wait(30);
  // B entra, pero A no oye nada suyo al principio (se pierde su saludo y su respuesta)
  const busB = topic.bus();
  const send = busB.send;
  let mudo = true;
  busB.send = (m) => {
    if (!mudo) send(m);
  };
  const idB = await createIdentity();
  const chB = new PeerChannel(busB, idB.id, { timeout: 15000, identity: idB, name: 'sala-abcde' });
  await wait(60);
  assert.equal(A.ch.peers().length, 1);
  mudo = false;
  // Con el siguiente latido de B (1,5 s), A pide el saludo y se completan
  await until(() => A.ch.peers().length === 2 && chB.peers().length === 2, 6000);
  await A.ch.leave();
  await chB.leave();
});

// ---- la partida, con el canal de verdad sobre un tema público

function mkGame(seed) {
  const map = generateMap(200 * RES, 120 * RES, seed);
  const game = new Game({ map, seed });
  game.addPlayer('Anfitriona', [255, 0, 0], true);
  game.addPlayer('Invitado', [0, 0, 255], true);
  game.addBots(4);
  game.start();
  return game;
}

test('partida: ni una rendición ni un turno del anfitrión falsificados tienen efecto', async () => {
  const topic = publicTopic();
  const H = await signedChannel(topic);
  const G = await signedChannel(topic);
  await until(() => H.ch.peers().length === 2 && G.ch.peers().length === 2);
  const gh = mkGame(5);
  const gg = mkGame(5);
  const peerToPlayer = new Map([[H.id, 1], [G.id, 2]]);
  const peerToSlot = new Map([[H.id, 0], [G.id, 1]]);
  let t = 0;
  const now = () => t;
  const host = new NetSync(H.ch, gh, { isHost: true, hostPeer: H.id, myPlayerId: 1, peerToPlayer, peerToSlot, myPeer: H.id, now, mySlot: 0 });
  const guest = new NetSync(G.ch, gg, { isHost: false, hostPeer: H.id, myPlayerId: 2, peerToPlayer, peerToSlot, myPeer: G.id, now, mySlot: 1 });
  host._stopTicker();
  const step = async (n) => {
    for (let i = 0; i < n; i++) {
      t += 100;
      host.update();
      await wait(4);
      guest.update();
      await wait(4);
    }
  };
  await step(30);
  assert.ok(gh.ticks > 10 && gg.ticks > 5, 'la partida avanza en los dos');

  // Un tercero publica una rendición «del invitado» y un turno «del anfitrión»
  topic.inject({ t: 'e', topic: 'intent', data: { r: 1, u: '1.900', i: { type: 'surrender' } }, peer: G.id });
  const next = gg.ticks + 1;
  topic.inject({ t: 'e', topic: 'turn', data: { r: 1, turns: [[next, [{ type: 'surrender', playerId: 1, u: '0.99' }]], [next + 1, []]] }, peer: H.id });
  // …y también firmados con su propia clave, diciendo ser ellos
  const X = await createIdentity();
  topic.inject({ t: 'e', topic: 'intent', data: { r: 1, u: '1.901', i: { type: 'surrender' } }, peer: G.id, pk: X.pk, ep: Date.now(), n: 1, s: await X.sign('x') });
  await step(20);
  assert.equal(gh.players[2].alive, true, 'el invitado sigue vivo en el anfitrión');
  assert.ok(!gh.players[2].surrendered);
  assert.equal(gg.players[1].alive, true, 'la anfitriona sigue viva en el invitado');
  assert.equal(guest.desynced, false);

  // La rendición de verdad sí vale
  guest.localIntent({ type: 'surrender' });
  await step(12);
  assert.equal(gh.players[2].surrendered, true);
  host.stop();
  guest.stop();
  await H.ch.leave();
  await G.ch.leave();
});

// ---- copias por varios servidores

/** Cliente de mentira de un servidor MQTT: lo publicado llega a todos los suscritos al tema. */
function fakeBroker() {
  const clients = new Set();
  return {
    publishRaw(topic, payload) {
      for (const c of clients) if (c.topics.has(topic)) for (const fn of c.fns) fn(topic, payload);
    },
    client() {
      const c = {
        isConnected: true,
        topics: new Set(),
        fns: new Set(),
        onMessage(fn) {
          c.fns.add(fn);
          return () => c.fns.delete(fn);
        },
        onState: () => () => {},
        subscribe: (t) => c.topics.add(t),
        unsubscribe: (t) => c.topics.delete(t),
        publish: (topic, payload) => {
          for (const o of clients) if (o.topics.has(topic)) for (const fn of o.fns) fn(topic, payload);
        },
        close: () => clients.delete(c),
      };
      clients.add(c);
      return c;
    },
  };
}

test('varios servidores: nadie puede hacer que un mensaje firmado se tire «por repetido» adelantándose con su número', async () => {
  const b1 = fakeBroker();
  const b2 = fakeBroker();
  const mk = async () => {
    const identity = await createIdentity();
    const t = new MqttTransport(b1.client(), 0, 'ws://uno', identity.id, ['ws://uno', 'ws://dos'], identity);
    t.addClient(b2.client(), 1);
    return { t, id: identity.id, room: await t.join('abcde') };
  };
  const A = await mk();
  const B = await mk();
  const got = [];
  B.room.on('orden', (m) => got.push(m.data.n));
  await until(() => A.room.peers().length === 2 && B.room.peers().length === 2);
  // El intruso se adelanta con el par de A y los números `k` que vendrán
  const topicName = [...b1.client().topics][0] || `trinchera-ssuav/v1/c/sala-abcde`;
  for (let k = 0; k < 400; k++) b1.publishRaw(topicName, JSON.stringify({ t: 'e', topic: 'orden', data: { n: -1 }, peer: A.id, k }));
  for (let n = 1; n <= 5; n++) A.room.emit('orden', { n });
  await until(() => got.length >= 5);
  await wait(40);
  assert.deepEqual(got, [1, 2, 3, 4, 5], 'llegan todos, una sola vez (aunque vayan por dos servidores)');
  A.t.close();
  B.t.close();
  await A.room.leave({ now: true });
  await B.room.leave({ now: true });
});
