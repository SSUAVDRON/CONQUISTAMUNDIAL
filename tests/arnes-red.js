// Partidas en línea de mentira para las pruebas: varios jugadores (NetSync) sobre
// una red que se corta, se pierde o se retrasa a voluntad, con el reloj a mano.
import { RES, TICK_MS } from '../src/config.js';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { NetSync, stateHash } from '../src/multiplayer.js';
import { fotografia, revive } from '../src/partida-guardada.js';

/**
 * Red de mentira con cola: lo emitido se reparte al llamar a deliver().
 * cut(p): p pierde la conexión (y lo sabe). mute(p): lo suyo no llega a nadie
 * ni le llega nada, pero él aún no lo sabe. drop(fn): se pierde lo que fn diga.
 */
export function network() {
  const channels = [];
  const queue = [];
  const offline = new Set();
  const muted = new Set();
  let dropFn = null;
  function channel(peer) {
    const topics = new Map();
    const ch = {
      peer,
      topics,
      heard: 0,
      clock: () => 0,
      emit(topic, data) {
        if (!offline.has(peer) && !muted.has(peer)) queue.push({ from: ch, topic, data: JSON.parse(JSON.stringify(data)) });
        return Promise.resolve();
      },
      on(topic, fn) {
        if (!topics.has(topic)) topics.set(topic, new Set());
        topics.get(topic).add(fn);
        return () => topics.get(topic).delete(fn);
      },
      onPeers: () => () => {},
      connected: () => !offline.has(peer),
      quiet: () => ch.clock() - ch.heard,
    };
    channels.push(ch);
    return ch;
  }
  function deliver() {
    for (let round = 0; round < 8 && queue.length; round++) {
      for (const m of queue.splice(0)) {
        for (const other of channels) {
          if (other === m.from || offline.has(other.peer) || muted.has(other.peer) || other.closed) continue;
          if (dropFn && dropFn(m, other.peer)) continue;
          other.heard = other.clock();
          for (const fn of [...(other.topics.get(m.topic) || [])]) fn({ topic: m.topic, data: m.data, peer: m.from.peer, isMe: false });
        }
      }
    }
  }
  return { channel, deliver, cut: (p) => offline.add(p), restore: (p) => offline.delete(p), mute: (p) => muted.add(p), unmute: (p) => muted.delete(p), drop: (fn) => (dropFn = fn) };
}

export function mkGame(n, seed = 9) {
  const map = generateMap(120 * RES, 80 * RES, seed);
  const g = new Game({ map, seed, rules: { winShare: 0.95 } });
  for (let i = 0; i < n; i++) g.addPlayer(`J${i}`, [60 * i, 0, 255], true);
  g.addBots(2);
  g.start();
  return g;
}

/** Una partida con los pares `ids` (el primero, anfitrión) sobre la red de mentira, con reloj a mano. */
export function setup(ids, seed = 9) {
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
  const run = (n, who = S) => {
    for (let i = 0; i < n; i++) {
      T.clock += TICK_MS;
      for (const s of who) if (!s.stopped) s.update();
      quiet();
      net.deliver();
      for (const s of who) if (!s.stopped && !s.isHost) s.update();
      net.deliver();
    }
  };
  const fresh = (i, extra = {}) => new NetSync(chans[i], games[i], { isHost: false, hostPeer: ids[0], myPlayerId: i + 1, mySlot: i, peerToPlayer: p2p, peerToSlot: slots, myPeer: ids[i], succession: ids, now, ...extra });
  /** El jugador `i` recarga la página: partida nueva desde cero y vuelve a entrar con su mismo par. */
  const reload = (i, extra = {}) => {
    S[i].stop();
    S[i].stopped = true;
    games[i] = mkGame(ids.length, seed);
    S[i] = fresh(i, { reentry: true, ...extra });
    quiet();
    return S[i];
  };
  /** Lo que el jugador `i` guarda de su partida (como lo deja IndexedDB). */
  const foto = (i) => {
    const red = S[i].paraFoto();
    return structuredClone({ red, partida: fotografia(games[i]) });
  };
  /** El jugador `i` recarga la página y vuelve desde lo que guardó. */
  const reloadFoto = (i, f, extra = {}) => {
    S[i].stop();
    S[i].stopped = true;
    games[i] = revive(structuredClone(f.partida), mkGame(ids.length, seed).map);
    const host = f.red.hostPeer === ids[i] ? null : f.red.hostPeer;
    S[i] = fresh(i, { reentry: true, hostPeer: host, foto: structuredClone(f.red), ...extra });
    quiet();
    return S[i];
  };
  const end = () => {
    for (const s of S) s.stop();
  };
  return { foto, reloadFoto, net, games, S, T, run, quiet, chans, end, fresh, reload, p2p, slots, now };
}

export function freeTile(g, frac, pid) {
  const m = g.map;
  for (let k = Math.floor(m.landTiles.length * frac); k < m.landTiles.length; k += 13) {
    const t = m.landTiles[k];
    if (g.owner[t] === 0 && g.spawnCheck(g.players[pid], t).ok) return t;
  }
  throw new Error('sin casilla libre');
}
export function wild(g, p) {
  const m = g.map;
  for (const t of p.border) for (const n of [t - 1, t + 1, t - m.width, t + m.width]) if (n >= 0 && n < m.size && m.isLand(n) && g.owner[n] === 0) return n;
  return -1;
}
/** Todos eligen dónde nacer y se juega hasta pasar el despliegue. */
export function opening(x, ticks = 0) {
  x.S.forEach((s, i) => s.localIntent({ type: 'action', tile: freeTile(x.games[i], 0.1 + 0.2 * i, i + 1), ratio: 0.2 }));
  if (ticks) x.run(ticks);
  else {
    for (let k = 0; k < 100 && x.games.some((g) => g.phase === 'spawn'); k++) x.run(10);
    x.run(20);
  }
}
export const same = (games) => games.every((g) => g.ticks === games[0].ticks && stateHash(g) === stateHash(games[0]));
/** Los anfitriones dejan de avanzar un momento y los invitados juegan lo que les falte: ¿misma partida en todos? */
export function settled(x, from = 0) {
  const live = x.S.filter((s) => !s.stopped && !s.dropped);
  for (const s of live) if (s.isHost) s._flush();
  x.net.deliver();
  for (let k = 0; k < 80; k++) {
    x.T.clock += TICK_MS;
    for (const s of live) if (!s.isHost) s.update();
    x.net.deliver();
  }
  return same(x.games.slice(from));
}
export const hostsOf = (S) => S.filter((s) => s.isHost && !s.stopped).map((s) => s.myPeer);
