// Relevo del anfitrión a prueba de cortes: mandatos (no hay dos anfitriones),
// acuse antes de seguir, anfitrión aislado que se para y cede al volver,
// invitados que vuelven, y recuperación de la partida entera desde el turno 1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RES, TICK_MS } from '../src/config.js';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { NetSync, stateHash, ALONE_NOTE, OFFLINE_NOTE } from '../src/multiplayer.js';

/**
 * Red de mentira con cola: lo emitido se reparte al llamar a deliver().
 * cut(p): p pierde la conexión (y lo sabe). mute(p): lo suyo no llega a nadie
 * ni le llega nada, pero él aún no lo sabe. drop(fn): se pierde lo que fn diga.
 */
function network() {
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

function mkGame(n, seed = 9) {
  const map = generateMap(120 * RES, 80 * RES, seed);
  const g = new Game({ map, seed, rules: { winShare: 0.95 } });
  for (let i = 0; i < n; i++) g.addPlayer(`J${i}`, [60 * i, 0, 255], true);
  g.addBots(2);
  g.start();
  return g;
}

/** Una partida con los pares `ids` (el primero, anfitrión) sobre la red de mentira, con reloj a mano. */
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
  const end = () => {
    for (const s of S) s.stop();
  };
  return { net, games, S, T, run, quiet, chans, end, fresh, reload, p2p, slots, now };
}

function freeTile(g, frac, pid) {
  const m = g.map;
  for (let k = Math.floor(m.landTiles.length * frac); k < m.landTiles.length; k += 13) {
    const t = m.landTiles[k];
    if (g.owner[t] === 0 && g.spawnCheck(g.players[pid], t).ok) return t;
  }
  throw new Error('sin casilla libre');
}
function wild(g, p) {
  const m = g.map;
  for (const t of p.border) for (const n of [t - 1, t + 1, t - m.width, t + m.width]) if (n >= 0 && n < m.size && m.isLand(n) && g.owner[n] === 0) return n;
  return -1;
}
/** Todos eligen dónde nacer y se juega hasta pasar el despliegue. */
function opening(x, ticks = 0) {
  x.S.forEach((s, i) => s.localIntent({ type: 'action', tile: freeTile(x.games[i], 0.1 + 0.2 * i, i + 1), ratio: 0.2 }));
  if (ticks) x.run(ticks);
  else {
    for (let k = 0; k < 100 && x.games.some((g) => g.phase === 'spawn'); k++) x.run(10);
    x.run(20);
  }
}
const same = (games) => games.every((g) => g.ticks === games[0].ticks && stateHash(g) === stateHash(games[0]));
/** Los anfitriones dejan de avanzar un momento y los invitados juegan lo que les falte: ¿misma partida en todos? */
function settled(x, from = 0) {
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
const hostsOf = (S) => S.filter((s) => s.isHost && !s.stopped).map((s) => s.myPeer);

test('anfitrión aislado: se para en vez de seguir solo, y al volver todo sigue igual', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  opening(x);
  assert.ok(settled(x), 'todos a la par');
  // Sin conexión: no avanza (antes seguía jugando a solas)
  x.net.cut('h');
  const t0 = x.games[0].ticks;
  x.run(60);
  assert.ok(x.games[0].ticks <= t0 + 1, 'el anfitrión sin red no sigue la partida');
  assert.equal(h.status, OFFLINE_NOTE);
  // Vuelve antes de que nadie tome el relevo: la partida continúa con él
  x.net.restore('h');
  x.run(40);
  assert.equal(h.status, '');
  assert.deepEqual(hostsOf(x.S), ['h']);
  assert.ok(x.games[0].ticks > t0 + 20);
  assert.ok(settled(x));
  // Sin oír a nadie (aunque él crea que tiene conexión): primero guarda las órdenes, luego se para
  x.net.mute('h');
  const t1 = x.games[0].ticks;
  x.run(80);
  assert.ok(x.games[0].ticks < t1 + 45, 'se para a los 4 s de silencio');
  assert.equal(h.status, ALONE_NOTE);
  // Si de verdad no queda nadie más, sigue (no espera a quien se ha ido)
  h._peerLeft('a', 'conexion');
  h._peerLeft('b', 'conexion');
  const t2 = x.games[0].ticks;
  x.run(10, [h]);
  assert.ok(x.games[0].ticks >= t2 + 9);
  x.end();
  void a;
  void b;
});

test('el anfitrión vuelve tras un corte largo y ya hay relevo: cede y sigue como invitado, sin dos partidas', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  opening(x);
  x.net.cut('h');
  x.run(5);
  // A los 15 s sin señales, los demás lo dan por ido: A toma el relevo
  a._peerLeft('h', 'conexion');
  b._peerLeft('h', 'conexion');
  x.run(8);
  assert.deepEqual(hostsOf(x.S).sort(), ['a', 'h'], 'mientras h no vuelve, cada uno cree lo suyo');
  assert.equal(a.term, 1);
  assert.equal(b.hostPeer, 'a');
  // Las órdenes de los primeros turnos tras el relevo esperan (así el anterior puede reengancharse)
  const before = x.games[2].players[3].tiles;
  b.localIntent({ type: 'action', tile: wild(x.games[2], x.games[2].players[3]), ratio: 0.5 });
  x.run(20);
  assert.equal(b.outbox.size, 1, 'la orden de B aún no ha entrado en un turno');
  // Vuelve el anfitrión de antes: ve que manda A y cede
  x.net.restore('h');
  const changes = [];
  h.onHostChange = (c) => changes.push(c);
  let dropped = null;
  h.onDropped = (why) => (dropped = why);
  x.run(120);
  assert.deepEqual(hostsOf(x.S), ['a'], 'un solo anfitrión');
  assert.equal(h.isHost, false);
  assert.equal(h.hostPeer, 'a');
  assert.ok(changes.some((c) => c.relieved && c.next === 'a'), 'se le avisa de que otro lleva la partida');
  assert.equal(dropped, null, 'no jugó nada distinto a solas: sigue en la partida');
  assert.equal(h.suspect, false, 'comprobado con la huella');
  assert.ok(settled(x), 'los tres con la misma partida');
  assert.equal(b.outbox.size, 0, 'la orden de B se aplicó después');
  assert.ok(x.games[0].players[3].maxTilesReached > before, 'y la ven todos');
  // Y puede seguir jugando como invitado
  h.localIntent({ type: 'action', tile: wild(x.games[0], x.games[0].players[1]), ratio: 0.5 });
  x.run(60);
  assert.equal(h.outbox.size, 0);
  assert.ok(settled(x));
  x.end();
});

test('el anfitrión vuelve, pero a solas jugó una orden que los demás no vieron: se le dice y sale; los demás siguen bien', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  opening(x);
  // Lo suyo deja de llegar, pero aún no lo sabe: aplica una orden propia en un turno que nadie recibe
  x.net.mute('h');
  h.localIntent({ type: 'action', tile: wild(x.games[0], x.games[0].players[1]), ratio: 0.5 });
  x.run(3, [h]);
  x.net.cut('h');
  a._peerLeft('h', 'conexion');
  b._peerLeft('h', 'conexion');
  x.run(30);
  assert.ok(a.isHost);
  x.net.unmute('h');
  x.net.restore('h');
  let dropped = null;
  h.onDropped = (why) => (dropped = why);
  let desync = 0;
  for (const s of x.S) s.onDesync = () => desync++;
  x.run(200);
  assert.equal(dropped, 'relevo', 'se le avisa de que la partida siguió sin él');
  assert.equal(h.hostGone, true);
  assert.equal(desync, 0, 'nadie queda «desincronizado» en silencio');
  assert.deepEqual(hostsOf(x.S), ['a']);
  assert.ok(settled(x, 1), 'A y B siguen a la par');
  assert.ok(a.quit.has('h') && b.quit.has('h'), 'y ya no cuentan con él para otro relevo');
  x.end();
});

test('un invitado vuelve tras un corte y después se va el anfitrión: un solo relevo (antes, dos anfitriones)', () => {
  const x = setup(['h', 'a', 'b', 'c']);
  const [h, a, b, c] = x.S;
  opening(x);
  // A pierde la red 20 s: los demás lo dan por ido. Vuelve y se pone al día
  x.net.cut('a');
  x.run(200, [h, b, c]);
  for (const s of [h, b, c]) s._peerLeft('a', 'conexion');
  x.net.restore('a');
  x.run(260);
  assert.ok(settled(x), 'A ha vuelto y está al día');
  assert.ok(!b.gone.has('a') && !c.gone.has('a'), 'al volver a oírle deja de contar como ido');
  // El anfitrión abandona
  h.announceLeave('abandono');
  h.stop();
  h.stopped = true;
  x.net.deliver();
  assert.ok(a.takeover, 'A toma el relevo');
  assert.ok(!b.takeover && b.hostPeer === 'a' && c.hostPeer === 'a', 'B y C le siguen');
  x.run(5);
  assert.deepEqual(hostsOf(x.S), ['a']);
  for (const [i, s] of [a, b, c].entries()) s.localIntent({ type: 'action', tile: wild(x.games[i + 1], x.games[i + 1].players[i + 2]), ratio: 0.5 });
  x.run(300);
  assert.ok(settled(x, 1), 'los tres con la misma partida');
  x.end();
});

test('dos toman el relevo a la vez: manda quien va antes en la sucesión y el otro cede', () => {
  const x = setup(['h', 'a', 'b', 'c']);
  const [h, a, b, c] = x.S;
  opening(x);
  // B cree que A se ha ido (no es verdad) justo cuando cae el anfitrión
  b._peerLeft('a', 'conexion');
  h.stop();
  h.stopped = true;
  for (const s of [a, b, c]) s._peerLeft('h', 'conexion');
  assert.ok(a.takeover && b.takeover, 'los dos lo intentan');
  x.net.deliver();
  assert.ok(a.takeover && !b.takeover, 'B cede en cuanto ve el de A');
  x.run(10);
  assert.deepEqual(hostsOf(x.S), ['a']);
  assert.equal(b.hostPeer, 'a');
  assert.equal(c.hostPeer, 'a');
  x.run(120);
  assert.ok(settled(x, 1));

  // Y si no se oyen hasta después de proclamarse los dos: al oírse, cede el segundo y sigue como invitado
  const y = setup(['h', 'a', 'b']);
  const [h2, a2, b2] = y.S;
  opening(y);
  h2.stop();
  h2.stopped = true;
  b2._peerLeft('a', 'conexion');
  y.net.drop((m, to) => (m.from.peer === 'a' && to === 'b') || (m.from.peer === 'b' && to === 'a'));
  for (const s of [a2, b2]) s._peerLeft('h', 'conexion');
  y.run(45);
  assert.deepEqual(hostsOf(y.S).sort(), ['a', 'b'], 'sin oírse, cada uno se proclama');
  y.net.drop(null);
  let dropped = null;
  b2.onDropped = (w) => (dropped = w);
  y.run(120);
  assert.deepEqual(hostsOf(y.S), ['a']);
  assert.equal(b2.hostPeer, 'a');
  assert.equal(dropped, null);
  assert.ok(settled(y, 1), 'y coinciden (los primeros turnos de un relevo van sin órdenes)');
  x.end();
  y.end();
  void c;
});

test('relevo con acuse: no sigue hasta alcanzar el turno más alto de los demás, aunque la respuesta se pierda', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  opening(x);
  // A deja de recibir turnos (va por detrás); B los tiene todos y con órdenes
  x.net.drop((m, to) => to === 'a' && m.topic === 'turn');
  b.localIntent({ type: 'action', tile: wild(x.games[2], x.games[2].players[3]), ratio: 0.5 });
  x.run(30, [h, b]);
  assert.ok(x.games[2].ticks > x.games[1].ticks + 20, 'B va por delante de A');
  const topB = x.games[2].ticks;
  // Se va el anfitrión; la primera respuesta de B al relevo de A se pierde
  let lost = 0;
  x.net.drop((m, to) => to === 'a' && m.topic === 'turn' && m.data.relevo && lost++ < 3);
  h.announceLeave('abandono');
  h.stop();
  h.stopped = true;
  x.net.deliver();
  assert.ok(a.takeover);
  // Antes, pasado 1,5 s seguía desde su turno (y B, que iba por delante, quedaba con otra partida)
  x.T.clock += 400;
  a.update();
  assert.ok(a.takeover && !a.isHost, 'sin la respuesta de B, espera');
  x.run(12);
  assert.ok(a.isHost, 'con ella, sigue');
  assert.ok(a.fork >= topB, 'desde el turno más alto que alguien había jugado');
  x.run(80);
  assert.ok(settled(x, 1));
  assert.equal(b.dropped, false);

  // Si alguien no responde nunca, no se espera para siempre
  const y = setup(['h', 'a', 'b']);
  const [h2, a2] = y.S;
  opening(y, 60);
  y.net.mute('b');
  h2.announceLeave('abandono');
  h2.stop();
  h2.stopped = true;
  y.net.deliver();
  y.run(30, [a2]);
  assert.ok(a2.takeover, 'a los 3 s aún espera a B');
  y.run(15, [a2]);
  assert.ok(a2.isHost, 'a los 4 s sigue sin él');
  x.end();
  y.end();
});

test('di por perdido al anfitrión y sigue ahí: si nadie ha tomado el relevo, sigo con él', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  opening(x, 60);
  // Solo B deja de oír al anfitrión un rato; A (el siguiente) sí lo oye y no toma el relevo
  b._peerLeft('h', 'conexion');
  assert.equal(b.hostPeer, 'a');
  x.run(40);
  assert.equal(b.hostPeer, 'h', 'vuelve a seguir al anfitrión de siempre');
  assert.deepEqual(hostsOf(x.S), ['h']);
  assert.ok(settled(x));
  x.end();
  void a;
  void h;
});

test('partida entera desde el turno 1: quien entra de cero (tras recargar) la repite y alcanza a los demás', () => {
  const x = setup(['h', 'g']);
  const [h, g] = x.S;
  opening(x);
  for (let k = 0; k < 6; k++) {
    h.localIntent({ type: 'action', tile: wild(x.games[0], x.games[0].players[1]), ratio: 0.3 });
    g.localIntent({ type: 'action', tile: wild(x.games[1], x.games[1].players[2]), ratio: 0.3 });
    x.run(150);
  }
  assert.ok(x.games[0].ticks > 1000 && settled(x));
  assert.ok(h.history.size < 40, 'solo se guardan los turnos con órdenes');
  // G recarga la página: partida nueva desde cero, mismo par
  g.stop();
  g.stopped = true;
  x.games[1] = mkGame(2);
  const g2 = x.fresh(1);
  x.S[1] = g2;
  const msgs = [];
  x.chans[1].on('turn', (m) => msgs.push(m.data.turns.length));
  const notes = new Set();
  for (let k = 0; k < 400 && x.games[1].ticks < x.games[0].ticks - 2; k++) {
    x.run(1);
    if (g2.status) notes.add(g2.status.replace(/\d+/, 'N'));
  }
  x.run(30);
  assert.ok(settled(x), 'alcanza al anfitrión con el mismo estado');
  assert.ok(notes.has('Recuperando la partida… N %'), 'y mientras, se ve cuánto falta');
  // …y sigue jugando
  g2.localIntent({ type: 'action', tile: wild(x.games[1], x.games[1].players[2]), ratio: 0.5 });
  x.run(40);
  assert.equal(g2.outbox.size, 0);
  assert.ok(settled(x));
  x.end();
});

test('demasiado tiempo fuera: si el anfitrión ya no guarda lo que falta, se dice en vez de esperar para siempre', () => {
  const x = setup(['h', 'g']);
  const [h, g] = x.S;
  opening(x, 120);
  // (como si la partida fuera tan larga que lo más viejo ya se ha olvidado)
  h.histFrom = 90;
  g.stop();
  g.stopped = true;
  x.games[1] = mkGame(2);
  const g2 = x.fresh(1);
  x.S[1] = g2;
  let dropped = null;
  g2.onDropped = (w) => (dropped = w);
  x.run(30);
  assert.equal(dropped, 'tarde');
  assert.equal(g2.hostGone, true);
  x.end();
});

/** Unos cuantos turnos con órdenes de todos (para que haya partida que repetir). */
function play(x, rounds = 4, each = 60) {
  for (let k = 0; k < rounds; k++) {
    x.S.forEach((s, i) => {
      if (s.stopped || s.dropped) return;
      const tile = wild(x.games[i], x.games[i].players[i + 1]);
      if (tile >= 0) s.localIntent({ type: 'action', tile, ratio: 0.3 });
    });
    x.run(each);
  }
}

test('reentrada de un invitado: repite la partida sin mandar nada, la alcanza y ya no cuenta para el relevo', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, , b] = x.S;
  opening(x);
  play(x);
  assert.ok(settled(x));
  const a2 = x.reload(1);
  assert.ok(a2.recovering, 'empieza repitiendo la partida');
  // Lo que pulse mientras ve el pasado no se manda
  a2.localIntent({ type: 'action', tile: freeTile(x.games[1], 0.5, 2), ratio: 0.2 });
  assert.equal(a2.outbox.size, 0);
  let jump = 0;
  for (let k = 0; k < 400 && a2.recovering; k++) {
    const t = x.games[1].ticks;
    x.run(1);
    jump = Math.max(jump, x.games[1].ticks - t);
  }
  assert.ok(!a2.recovering, 'alcanza la partida');
  assert.ok(jump <= 120, 'a trozos, no de golpe');
  assert.ok(h.nohost.has('a') && b.nohost.has('a'), 'los demás saben que ha vuelto a entrar');
  assert.ok(settled(x), 'con el mismo estado que los demás');
  // …y vuelve a jugar
  a2.localIntent({ type: 'action', tile: wild(x.games[1], x.games[1].players[2]), ratio: 0.4 });
  x.run(30);
  assert.equal(a2.outbox.size, 0);
  // Se va el anfitrión: aunque «a» iba antes en la sala, lo releva «b»
  h.announceLeave('abandono');
  h.stop();
  h.stopped = true;
  x.run(60);
  assert.deepEqual(hostsOf(x.S), ['b']);
  assert.equal(a2.hostPeer, 'b');
  assert.ok(settled(x, 1));
  x.end();
});

test('reentrada de quien era el anfitrión: avisa, otro toma el relevo y él sigue de invitado desde cero', () => {
  const x = setup(['h', 'a', 'b']);
  const [, a, b] = x.S;
  opening(x);
  play(x);
  assert.ok(settled(x));
  const top = x.games[1].ticks;
  // El anfitrión recarga y nadie llega a notar que se fue: vuelve sin saber quién manda
  const h2 = x.reload(0, { hostPeer: null });
  x.run(80);
  assert.deepEqual(hostsOf(x.S), ['a'], 'el siguiente toma el relevo');
  assert.equal(b.hostPeer, 'a');
  assert.equal(h2.hostPeer, 'a');
  for (let k = 0; k < 400 && h2.recovering; k++) x.run(1);
  assert.ok(!h2.recovering && x.games[0].ticks > top);
  assert.ok(settled(x), 'los tres con la misma partida');
  assert.ok(!a.dropped && !b.dropped && !h2.dropped);
  // Si ahora se va «a», sigue «b» (quien volvió a entrar no la lleva habiendo otro)
  a.announceLeave('abandono');
  a.stop();
  a.stopped = true;
  x.run(60);
  assert.deepEqual(hostsOf(x.S), ['b']);
  assert.ok(same([x.games[0], x.games[2]]) || settled({ ...x, games: [x.games[0], x.games[2]], S: [x.S[0], x.S[2]] }));
  x.end();
});

test('reentrada y se van todos los demás: quien queda sigue la partida aunque haya vuelto a entrar', () => {
  const x = setup(['h', 'g']);
  const [h] = x.S;
  opening(x);
  play(x);
  const g2 = x.reload(1);
  for (let k = 0; k < 300 && g2.recovering; k++) x.run(1);
  assert.ok(!g2.recovering);
  h.announceLeave('abandono');
  h.stop();
  h.stopped = true;
  const t = x.games[1].ticks;
  x.run(60);
  assert.ok(g2.isHost && x.games[1].ticks > t + 20, 'no hay nadie más: la lleva él');
  x.end();
});

test('un invitado muy atrasado no toma el relevo: lo cede y lo toma el siguiente', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  opening(x);
  // «a» pierde la conexión un buen rato
  x.net.cut('a');
  h._peerLeft('a', 'conexion');
  b._peerLeft('a', 'conexion');
  play(x, 4, 80);
  const behind = x.games[0].ticks - x.games[1].ticks;
  assert.ok(behind > 250);
  // Vuelve, oye por dónde va la partida… y en ese momento se va el anfitrión
  x.net.restore('a');
  x.run(3);
  assert.ok(a.hostTop > x.games[1].ticks + 150 && !b.gone.has('a'));
  h.announceLeave('abandono');
  h.stop();
  h.stopped = true;
  x.net.deliver();
  x.run(80);
  assert.deepEqual(hostsOf(x.S), ['b'], 'lo lleva quien iba al día');
  assert.ok(a.nohost.has('a') && b.nohost.has('a'));
  assert.equal(a.hostPeer, 'b');
  for (let k = 0; k < 300 && x.games[1].ticks < x.games[2].ticks - 3; k++) x.run(1);
  assert.ok(settled(x, 1), 'y el atrasado la alcanza');
  assert.ok(!a.dropped && !b.dropped);
  x.end();
});

test('el atrasado no sabía que lo estaba: al ver por dónde van los demás, cede a mitad del relevo', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  opening(x);
  x.net.cut('a');
  h._peerLeft('a', 'conexion');
  b._peerLeft('a', 'conexion');
  play(x, 4, 80);
  // Vuelve sin haber oído ni un turno, y el anfitrión se va en ese instante
  x.net.restore('a');
  h.announceLeave('abandono');
  h.stop();
  h.stopped = true;
  b._peerBack('a');
  x.run(80);
  assert.deepEqual(hostsOf(x.S), ['b']);
  assert.equal(a.hostPeer, 'b');
  assert.ok(a.nohost.has('a'));
  for (let k = 0; k < 300 && x.games[1].ticks < x.games[2].ticks - 3; k++) x.run(1);
  assert.ok(settled(x, 1));
  assert.ok(!a.dropped && !b.dropped);
  x.end();
});

test('si quien debía tomar el relevo no lo toma (su aviso se perdió), pasa el siguiente', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  opening(x);
  x.net.cut('a');
  h._peerLeft('a', 'conexion');
  b._peerLeft('a', 'conexion');
  play(x, 4, 80);
  x.net.restore('a');
  x.run(3);
  // «a» cede, pero su aviso no llega a nadie
  x.net.drop((m) => m.topic === 'adios' && m.from.peer === 'a');
  h.announceLeave('abandono');
  h.stop();
  h.stopped = true;
  x.net.deliver();
  x.run(30);
  assert.deepEqual(hostsOf(x.S), [], 'cada uno espera al otro');
  x.run(100);
  assert.deepEqual(hostsOf(x.S), ['b'], 'a los 9 s, el siguiente deja de esperar');
  assert.equal(a.hostPeer, 'b');
  for (let k = 0; k < 300 && x.games[1].ticks < x.games[2].ticks - 3; k++) x.run(1);
  assert.ok(settled(x, 1));
  x.end();
});

test('relevo con mucho por jugar: se juega a trozos antes de seguir como anfitrión, nunca de golpe', () => {
  const x = setup(['h', 'g']);
  const [h, g] = x.S;
  opening(x);
  x.net.cut('g');
  h._peerLeft('g', 'conexion');
  play(x, 4, 80);
  x.net.restore('g');
  // Le llega lo que le falta y, antes de jugarlo, el anfitrión se va
  for (let k = 0; k < 12; k++) {
    g.room.emit('resend', { r: 1, from: g._contig + 1 });
    x.net.deliver();
    x.T.clock += 300;
    h.update();
    x.quiet();
    x.net.deliver();
    while (g.turns.has(g._contig + 1)) g._contig++;
  }
  const have = g._contig;
  assert.ok(have > x.games[1].ticks + 250, 'tiene mucho recibido sin jugar');
  h.announceLeave('abandono');
  h.stop();
  h.stopped = true;
  x.net.deliver();
  assert.ok(g.takeover && !g.isHost);
  let jump = 0;
  for (let k = 0; k < 100 && !g.isHost; k++) {
    const t = x.games[1].ticks;
    x.run(1);
    jump = Math.max(jump, x.games[1].ticks - t);
  }
  assert.ok(g.isHost, 'acaba siendo el anfitrión');
  assert.ok(jump <= 120, `a trozos (${jump} turnos como mucho por vez)`);
  assert.ok(g.fork >= have, 'y sigue desde donde llegaba lo recibido');
  x.end();
});
