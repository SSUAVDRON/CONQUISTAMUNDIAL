// Reconexión e integridad en línea (plan de pulido P0-03): dos clientes, el
// invitado pierde la red 5 s, 30 s o 60 s mientras ataca, mueve la reserva del
// ayuntamiento o lo mejora; al volver, recupera los turnos que faltan y los
// dos acaban en el mismo turno y con la misma huella (tropas, oro, reserva,
// nivel y edificios), sin órdenes duplicadas ni perdidas. Diez ciclos por
// escenario.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RES, TICK_MS } from '../src/config.js';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { NetSync, stateHash } from '../src/multiplayer.js';
import { spreadSites } from '../src/lote.js';

/** Red de mentira con cola: un compañero puede quedarse sin red (no envía ni recibe). */
function cuttableNetwork() {
  const channels = [];
  const queue = [];
  const offline = new Set();
  function channel(peer) {
    const topics = new Map();
    const ch = {
      peer,
      topics,
      emit(topic, data) {
        if (!offline.has(peer)) queue.push({ from: ch, topic, data: JSON.parse(JSON.stringify(data)) });
        return Promise.resolve();
      },
      on(topic, fn) {
        if (!topics.has(topic)) topics.set(topic, new Set());
        topics.get(topic).add(fn);
        return () => topics.get(topic).delete(fn);
      },
      onPeers: () => () => {},
      connected: () => !offline.has(peer),
    };
    channels.push(ch);
    return ch;
  }
  function deliver() {
    for (let round = 0; round < 4 && queue.length; round++) {
      for (const m of queue.splice(0)) {
        for (const other of channels) {
          if (other === m.from || offline.has(other.peer)) continue;
          for (const fn of [...(other.topics.get(m.topic) || [])]) fn({ topic: m.topic, data: m.data, peer: m.from.peer, isMe: false });
        }
      }
    }
  }
  return { channel, deliver, cut: (p) => offline.add(p), restore: (p) => offline.delete(p) };
}

function makeGame(seed, bots) {
  const map = generateMap(160 * RES, 100 * RES, seed);
  // (victoria al 90 %: la partida dura los 10 cortes)
  const game = new Game({ map, seed, rules: { profile: 'clasico', startGold: 3_000_000, winShare: 0.9 } });
  game.addPlayer('Anfitriona', [255, 0, 0], true);
  game.addPlayer('Invitado', [0, 0, 255], true);
  // Con naciones de la IA hay guerra de verdad; sin ellas, el invitado no
  // pierde su ayuntamiento a mitad de una prueba de varios minutos
  if (bots) game.addBots(bots);
  game.start();
  return game;
}

function freeTile(game, frac) {
  const m = game.map;
  for (let k = Math.floor(m.landTiles.length * frac); k < m.landTiles.length; k += 13) {
    const t = m.landTiles[k];
    if (game.owner[t] === 0 && m.landBodySizes[m.masaTierra(t)] > 300 && game.spawnCheck(game.players[2], t).ok) return t;
  }
  throw new Error('sin casilla libre');
}

/** Una casilla libre junto a la frontera de `p` (para un ataque a tierra libre). */
function wildNextTo(game, p) {
  const m = game.map;
  for (const t of p.border) for (const n of [t - 1, t + 1, t - m.width, t + m.width]) if (n >= 0 && n < m.size && m.isLand(n) && game.owner[n] === 0) return n;
  return -1;
}

/** Monta anfitrión e invitado y juega hasta que el invitado tenga su ayuntamiento. */
function setup(seed, bots = 0) {
  const net = cuttableNetwork();
  const hostGame = makeGame(seed, bots);
  const guestGame = makeGame(seed, bots);
  const peerToPlayer = new Map([['h', 1], ['g', 2]]);
  let clock = 1000;
  const now = () => clock;
  const host = new NetSync(net.channel('h'), hostGame, { isHost: true, hostPeer: 'h', myPlayerId: 1, peerToPlayer, myPeer: 'h', now });
  const guest = new NetSync(net.channel('g'), guestGame, { isHost: false, hostPeer: 'h', myPlayerId: 2, peerToPlayer, myPeer: 'g', now });
  host._stopTicker();
  const env = {
    net,
    hostGame,
    guestGame,
    host,
    guest,
    me: () => guestGame.players[2],
    /** `n` turnos del anfitrión con la red repartiendo y el reloj avanzando. */
    step(n = 1) {
      for (let i = 0; i < n; i++) {
        clock += TICK_MS;
        host._hostStep();
        if (i % 2 === 1) host._flush();
        net.deliver();
        guest.update();
        net.deliver();
      }
      host._flush();
      net.deliver();
    },
    /** Deja que el invitado alcance al anfitrión (pide lo que falta y reintenta lo suyo). */
    catchUp(maxRounds = 400) {
      // (el anfitrión no espera: aquí solo da los turnos que confirman lo pendiente)
      for (let k = 0; k < maxRounds && (guestGame.ticks < hostGame.ticks || guest.outbox.size); k++) {
        clock += 800;
        guest.update();
        net.deliver();
        net.deliver();
        if (guest.outbox.size && guestGame.ticks >= hostGame.ticks) env.step(1);
      }
    },
    advanceClock(ms) {
      clock += ms;
    },
  };
  net.deliver();
  // Despliegue: cada uno elige su salida
  host.localIntent({ type: 'action', tile: freeTile(hostGame, 0.15), ratio: 0.2 });
  guest.localIntent({ type: 'action', tile: freeTile(guestGame, 0.7), ratio: 0.2 });
  net.deliver();
  for (let i = 0; i < 400 && hostGame.phase !== 'playing'; i++) env.step(1);
  env.catchUp();
  assert.equal(guestGame.phase, 'playing');
  // Los dos tienen ya su ayuntamiento (doc-2.10: se funda solo al empezar), igual en los dos
  env.step(6);
  env.catchUp();
  assert.ok(guestGame.players[2].capital, 'el invitado tiene su ayuntamiento');
  assert.equal(hostGame.players[2].capital.tile, guestGame.players[2].capital.tile, 'en el mismo sitio para los dos');
  return env;
}

function same(env, what) {
  assert.equal(env.guestGame.ticks, env.hostGame.ticks, `${what}: mismo turno`);
  assert.equal(stateHash(env.guestGame), stateHash(env.hostGame), `${what}: misma huella`);
  assert.equal(env.guest.outbox.size, 0, `${what}: sin órdenes por confirmar`);
}

/** Corta la red del invitado `secs` segundos; `during` se llama al cortar (órdenes sin red). */
function cutCycle(env, secs, during) {
  env.net.cut('g');
  during?.();
  const n = Math.round((secs * 1000) / TICK_MS);
  env.step(n);
  // Sin red, el invitado se ha quedado atrás (el anfitrión no le espera;
  // si la partida ya terminó, no hay más turnos)
  if (env.hostGame.phase === 'playing') assert.ok(env.hostGame.ticks - env.guestGame.ticks >= n - 2, `el corte de ${secs} s deja al invitado ${n} turnos atrás`);
  env.net.restore('g');
  env.catchUp();
}

const LENGTHS = [5, 30, 5, 60, 5, 30, 5, 30, 5, 60];

test('reconexión durante un ataque: 10 cortes de 5 a 60 s, mismo estado al volver', () => {
  // (semilla con la que la partida dura los 10 cortes y el invitado no cae
  // antes; con los caracteres de la IA, doc-2.15, la 74 de antes ya no valía:
  // la sincronía se cumplía igual, pero al invitado no le dejaban crecer)
  const env = setup(78, 3);
  let ended = 0;
  try {
    for (let c = 0; c < LENGTHS.length; c++) {
      const me = env.me();
      const t = wildNextTo(env.guestGame, me);
      if (t >= 0) env.guest.localIntent({ type: 'action', tile: t, ratio: 0.3 });
      env.net.deliver();
      env.step(4);
      cutCycle(env, LENGTHS[c]);
      same(env, `ataque, ciclo ${c + 1} (${LENGTHS[c]} s)`);
      if (env.hostGame.phase !== 'playing') break;
      ended = c + 1;
    }
    assert.equal(ended, LENGTHS.length, `los ${LENGTHS.length} ciclos con la partida en juego`);
    assert.ok(env.me().tiles > 60, 'el invitado se expandió');
  } finally {
    env.host.stop();
    env.guest.stop();
  }
});

test('reconexión con órdenes de la reserva dadas sin red: se aplican una sola vez al volver (10 ciclos)', () => {
  const env = setup(72);
  try {
    let seq = 1_000;
    for (let c = 0; c < LENGTHS.length; c++) {
      const me = env.me();
      const op = c % 2 === 0 ? 'in' : 'out';
      const s = ++seq;
      cutCycle(env, LENGTHS[c], () => {
        // Sin red: la orden queda en la bandeja de salida (y el jugador la repite)
        env.guest.localIntent({ type: 'bank', op, amount: 500, seq: s });
        env.guest.localIntent({ type: 'bank', op, amount: 500, seq: s });
      });
      same(env, `reserva, ciclo ${c + 1} (${LENGTHS[c]} s)`);
      const last = me.bankLast;
      assert.ok(last && last.seq === s, `la orden ${s} llegó`);
      const host2 = env.hostGame.players[2];
      assert.deepEqual(host2.bankLast, last, 'el anfitrión vio el mismo resultado');
      assert.ok(last.amount === 500 || last.reason, 'una sola vez: 500 o su motivo');
    }
  } finally {
    env.host.stop();
    env.guest.stop();
  }
});

test('reconexión con lotes dados sin red (construir y mejorar): se aplican una sola vez al volver (10 ciclos)', () => {
  const env = setup(72);
  try {
    let seq = 5_000;
    let built = 0;
    let upgraded = 0;
    for (let c = 0; c < LENGTHS.length; c++) {
      const me = env.me();
      const s = ++seq;
      // El invitado se va expandiendo por la tierra libre: hace falta sitio
      const wild = wildNextTo(env.guestGame, me);
      if (wild >= 0) env.guest.localIntent({ type: 'action', tile: wild, ratio: 0.4 });
      env.net.deliver();
      env.step(30);
      env.catchUp();
      // Pares: dos puestos nuevos alrededor del ayuntamiento (si caben); impares: mejorar dos
      const tiles = spreadSites(env.guestGame, me, 'fort', me.capital.tile, 2);
      const it = c % 2 === 0 && tiles.length ? { type: 'buildBatch', kind: 'fort', tiles, seq: s } : { type: 'upgradeBatch', kind: 'fort', count: 2, seq: s };
      const before = env.hostGame.buildings.filter((b) => b.owner === 2 && b.kind === 'fort').length;
      cutCycle(env, LENGTHS[c], () => {
        // Sin red: la orden queda en la bandeja de salida (y el jugador la repite)
        env.guest.localIntent(it);
        env.guest.localIntent(it);
      });
      same(env, `lote, ciclo ${c + 1} (${LENGTHS[c]} s)`);
      const last = me.batchLast;
      assert.ok(last && last.seq === s, `el lote ${s} llegó`);
      assert.deepEqual(env.hostGame.players[2].batchLast, last, 'el anfitrión vio el mismo resultado');
      const after = env.hostGame.buildings.filter((b) => b.owner === 2 && b.kind === 'fort').length;
      if (it.type === 'buildBatch') {
        assert.equal(after - before, last.built, 'una sola vez: tantos puestos nuevos como dice el resultado');
        assert.ok(last.built <= tiles.length);
        built += last.built;
      } else {
        assert.equal(after, before, 'mejorar no añade edificios');
        assert.ok(last.built <= 2);
        upgraded += last.built;
      }
      assert.equal(env.guestGame.buildings.length, env.hostGame.buildings.length);
    }
    assert.ok(built >= 2, `se construyó de verdad (${built})`);
    assert.ok(upgraded >= 2, `y se mejoró (${upgraded})`);
  } finally {
    env.host.stop();
    env.guest.stop();
  }
});

test('reconexión mientras se mejora el ayuntamiento (10 ciclos): la obra y el nivel siguen iguales en los dos', () => {
  const env = setup(73);
  try {
    for (let c = 0; c < LENGTHS.length; c++) {
      const me = env.me();
      cutCycle(env, LENGTHS[c], () => {
        if (!me.capital.work) env.guest.localIntent({ type: 'build', kind: 'capUp' });
      });
      same(env, `mejora, ciclo ${c + 1} (${LENGTHS[c]} s)`);
      const h2 = env.hostGame.players[2];
      assert.equal(h2.capital.up, me.capital.up, 'mismo nivel');
      assert.equal(!!h2.capital.work, !!me.capital.work, 'misma obra');
    }
    assert.ok(env.me().capital.up >= 2, `subió de nivel (nivel ${env.me().capital.up})`);
  } finally {
    env.host.stop();
    env.guest.stop();
  }
});
