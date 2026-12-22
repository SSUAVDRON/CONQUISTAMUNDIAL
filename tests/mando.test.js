// Quién manda en una partida en línea: mientras el anfitrión siga jugando nadie
// puede quitarle el sitio diciendo «ahora mando yo» (antes bastaba un mensaje y
// el que lo mandaba decidía las órdenes de todos). El relevo de verdad, cuando
// el anfitrión se corta, está en relevo.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, opening, wild, settled, hostsOf } from './arnes-red.js';

/** El jugador `i` pasa a ser un cliente manipulado: deja de jugar limpio y habla a mano por su canal. */
function tramposo(x, i) {
  x.S[i].stop();
  x.S[i].stopped = true;
  const honestos = x.S.filter((s) => !s.stopped);
  const claim = (e, extra = {}) => {
    const t = Math.max(...honestos.map((s) => s.game.ticks));
    x.chans[i].emit('relevo', { r: 1, from: t + 1, e });
    x.chans[i].emit('anfitrion', { r: 1, t, e, ...extra });
    // Turnos suyos: que los demás tiren su ejército contra lo primero que pillen
    const orden = (pid) => ({ type: 'action', tile: wild(x.games[0], x.games[0].players[pid]), ratio: 1, playerId: pid, u: `${pid - 1}.x.${t}` });
    const turns = [[t + 1, honestos.map((s) => orden(s.myPlayerId))]];
    for (let k = 2; k <= 30; k++) turns.push([t + k, []]);
    x.chans[i].emit('turn', { r: 1, e, f: t, top: t + 30, turns });
    x.net.deliver();
  };
  return { honestos, claim };
}
/** Los que juegan limpio siguen con el anfitrión `host` y tienen la misma partida. */
function siguenCon(x, honestos, host) {
  assert.deepEqual(hostsOf(x.S), [host], 'un solo anfitrión, el de siempre');
  for (const s of honestos) if (!s.isHost) assert.equal(s.hostPeer, host, `${s.myPeer} sigue a ${host}`);
}

test('un invitado no se queda con la partida mientras el anfitrión sigue jugando', () => {
  const x = setup(['h', 'a', 't', 'b']);
  opening(x);
  const { honestos, claim } = tramposo(x, 2);
  for (const e of [1, 2, 1000, Number.MAX_SAFE_INTEGER]) {
    claim(e);
    siguenCon(x, honestos, 'h');
    x.run(10);
  }
  // Y machacando cada segundo, tampoco
  for (let k = 0; k < 20; k++) {
    claim(1);
    x.run(10);
  }
  siguenCon(x, honestos, 'h');
  const t0 = x.games[0].ticks;
  x.run(30);
  assert.ok(x.games[0].ticks >= t0 + 29, 'la partida no se para');
  assert.ok(honestos.every((s) => !s.desynced && !s.dropped));
  // Los tres que juegan limpio tienen la misma partida
  x.games.splice(2, 1);
  x.S.splice(2, 1);
  assert.ok(settled(x));
  x.end();
});

test('ni antes del primer turno, mientras el anfitrión espera a que carguen todos', () => {
  const x = setup(['h', 'a', 't', 'b']);
  const { honestos, claim } = tramposo(x, 2);
  x.S[0].waiting.add('b'); // (b todavía está cargando para el anfitrión)
  for (let k = 0; k < 15; k++) {
    x.run(10);
    claim(1);
  }
  assert.equal(x.games[0].ticks, 0, 'el anfitrión sigue esperando');
  siguenCon(x, honestos, 'h');
  x.run(80);
  assert.ok(x.games[0].ticks > 10, 'pasados los 20 s empieza');
  siguenCon(x, honestos, 'h');
  x.end();
});

test('ni a quien vuelve a entrar tras recargar', () => {
  const x = setup(['h', 'a', 't', 'b']);
  opening(x);
  const { honestos, claim } = tramposo(x, 2);
  const b = x.reload(3);
  // Lo primero que oye al volver es al que miente
  for (let k = 0; k < 6; k++) {
    claim(1);
    x.run(5);
  }
  assert.equal(b.hostPeer, 'h');
  x.run(60);
  siguenCon(x, [...honestos.filter((s) => !s.stopped), b], 'h');
  assert.ok(Math.abs(x.games[3].ticks - x.games[0].ticks) <= 3, 'y alcanza la partida de verdad');
  x.end();
});

test('quien iba antes en la sucesión no le quita el sitio a un relevo que ya lleva un rato', () => {
  const x = setup(['h', 't', 'a', 'b']);
  const [h, , a, b] = x.S;
  opening(x);
  const { claim } = tramposo(x, 1);
  h.stop();
  h.stopped = true;
  for (const s of [a, b]) {
    s._peerLeft('t', 'conexion');
    s._peerLeft('h', 'conexion');
  }
  x.run(60);
  assert.deepEqual(hostsOf(x.S), ['a'], 'A lleva la partida');
  x.run(120);
  // T estaba delante de A en la lista y dice el mismo mandato
  for (let k = 0; k < 12; k++) {
    claim(1);
    x.run(10);
  }
  assert.deepEqual(hostsOf(x.S), ['a']);
  assert.equal(b.hostPeer, 'a');
  x.end();
});

test('nadie hace ceder al anfitrión diciendo «sigo mandando yo»', () => {
  const x = setup(['h', 'a', 't', 'b']);
  const [h, a, , b] = x.S;
  opening(x);
  tramposo(x, 2);
  // Relevo de verdad: A releva a H
  h.stop();
  h.stopped = true;
  for (const s of [a, b]) s._peerLeft('h', 'conexion');
  x.run(80);
  assert.deepEqual(hostsOf(x.S), ['a']);
  for (let k = 0; k < 10; k++) {
    x.chans[2].emit('anfitrion', { r: 1, t: 1, e: 0, no: 1 });
    x.chans[2].emit('anfitrion', { r: 1, t: 1, e: 1, no: 1 });
    x.run(10);
  }
  assert.deepEqual(hostsOf(x.S), ['a']);
  assert.equal(b.hostPeer, 'a');
  x.end();
});

test('al anfitrión no se le oye pero él sí oye a los demás: cuando la mayoría sigue a otro, cede', () => {
  const x = setup(['h', 'a', 'b', 'c']);
  const [h, a, b, c] = x.S;
  opening(x);
  // Lo que manda H no llega a nadie (y él no lo nota: sigue oyéndolos)
  x.net.drop((m) => m.from.peer === 'h');
  x.run(150);
  for (const s of [a, b, c]) s._peerLeft('h', 'conexion');
  x.run(100);
  assert.ok(a.isHost && b.hostPeer === 'a' && c.hostPeer === 'a');
  x.net.drop(null);
  x.run(60);
  assert.deepEqual(hostsOf(x.S), ['a'], 'un solo anfitrión');
  assert.equal(h.isHost, false);
  assert.ok(settled(x, 1), 'A, B y C con la misma partida');
  x.end();
});

test('sigo a uno que pidió el relevo y luego cedió: paso a seguir a quien manda de verdad', () => {
  const x = setup(['h', 'a', 'b']);
  const [h, a, b] = x.S;
  opening(x);
  // A releva a H (que se corta) y B le sigue; H vuelve sin saber nada, pero A y B no se oyen
  x.net.drop((m) => m.from.peer === 'h');
  x.run(150);
  a._peerLeft('h', 'conexion');
  b._peerLeft('h', 'conexion');
  x.run(3);
  assert.equal(b.hostPeer, 'a');
  assert.equal(b.term, 1);
  // A cede a H antes de que B se entere, y B se queda siguiendo a A
  x.net.drop((m, to) => (m.from.peer === 'a' && to === 'b') || (m.from.peer === 'b' && to !== 'x'));
  b.follows.clear();
  a.follows.clear();
  x.run(150);
  x.net.drop(null);
  x.run(150);
  assert.equal(hostsOf(x.S).length, 1, 'un solo anfitrión');
  const [host] = hostsOf(x.S);
  for (const s of [h, a, b]) if (!s.isHost && !s.dropped) assert.equal(s.hostPeer, host, `${s.myPeer} sigue a ${host}`);
  const t0 = x.games[2].ticks;
  x.run(30);
  assert.ok(b.dropped || x.games[2].ticks > t0 + 20, 'B no se queda parado');
  x.end();
});

test('solo uno deja de oír al anfitrión y toma el relevo por error: los demás no le siguen y, al volver a oírlo, cede él', () => {
  const x = setup(['h', 'a', 'b', 'c']);
  const [h, a, b, c] = x.S;
  opening(x);
  // A no oye a H (ni H a A); B y C oyen a los dos
  x.net.drop((m, to) => (m.from.peer === 'h' && to === 'a') || (m.from.peer === 'a' && to === 'h'));
  x.run(150);
  a._peerLeft('h', 'conexion');
  x.run(60);
  assert.ok(a.isHost && h.isHost, 'mientras no se oyen, cada uno cree mandar');
  assert.ok(b.hostPeer === 'h' && c.hostPeer === 'h', 'B y C siguen con H, que nunca se fue');
  assert.ok(x.games[2].ticks >= x.games[0].ticks - 3, 'y su partida no se ha parado');
  x.net.drop(null);
  x.run(80);
  assert.deepEqual(hostsOf(x.S), ['h']);
  assert.ok(a.dropped || a.hostPeer === 'h');
  assert.ok(settled(x), 'todos con la misma partida (los primeros turnos de un relevo van sin órdenes)');
  x.end();
});
