// Volver a una partida en línea desde la foto guardada (plan de lanzamiento,
// 1.5): solo se juegan los turnos que faltan, y si la foto no es de la partida
// de los demás se descarta (y se repite entera, como siempre).
import test from 'node:test';
import assert from 'node:assert/strict';
import { opening, same, settled, setup, wild } from './arnes-red.js';

/** `n` turnos con órdenes de todos de vez en cuando. */
function juega(x, n) {
  for (let k = 0; k < n; k += 20) {
    x.S.forEach((s, i) => {
      const g = x.games[i];
      const t = s.stopped || s.recovering ? -1 : wild(g, g.players[i + 1]);
      if (t >= 0) s.localIntent({ type: 'action', tile: t, ratio: 0.1 });
    });
    x.run(20);
  }
}
/** Cuenta los turnos que juega la partida `i` desde ahora. */
function cuenta(x, i) {
  const g = x.games[i];
  const desde = g.ticks;
  return () => g.ticks - desde;
}

test('se vuelve desde la foto: solo se juegan los turnos que faltan y la partida es la misma', () => {
  const x = setup(['a', 'b', 'c']);
  opening(x);
  juega(x, 600);
  const f = x.foto(1);
  const t = x.games[1].ticks;
  juega(x, 100);
  x.reloadFoto(1, f);
  assert.equal(x.games[1].ticks, t, 'empieza donde se guardó');
  const jugados = cuenta(x, 1);
  x.run(60);
  assert.equal(x.S[1].recovering, false);
  assert.ok(jugados() < 300, `${jugados()} turnos`);
  juega(x, 100);
  settled(x);
  assert.ok(same(x.games));
  assert.ok(x.S.every((s) => !s.desynced && !s.dropped));
  x.end();
});

test('mientras no estaba hubo relevo: vuelve con el nuevo anfitrión', () => {
  const x = setup(['a', 'b', 'c']);
  opening(x);
  juega(x, 200);
  const f = x.foto(2);
  juega(x, 60);
  x.S[0].announceLeave('abandono');
  x.net.deliver();
  x.S[0].stop();
  x.S[0].stopped = true;
  juega(x, 200);
  assert.ok(x.S[1].isHost);
  x.reloadFoto(2, f);
  x.run(60);
  assert.equal(x.S[2].hostPeer, 'b');
  assert.equal(x.S[2].recovering, false);
  settled(x);
  assert.ok(same([x.games[1], x.games[2]]));
  assert.ok(!x.S[2].desynced && !x.S[2].dropped);
  x.end();
});

test('quien recarga es el anfitrión: otro toma el relevo y él vuelve de invitado desde su foto', () => {
  const x = setup(['a', 'b', 'c']);
  opening(x);
  juega(x, 300);
  const f = x.foto(0);
  x.net.deliver();
  x.reloadFoto(0, f);
  let mala = 0;
  x.S[0].onFotoMala = () => mala++;
  juega(x, 200);
  assert.equal(mala, 0);
  assert.deepEqual(x.S.map((s) => s.isHost), [false, true, false]);
  assert.equal(x.S[0].recovering, false);
  settled(x);
  assert.ok(same(x.games));
  x.end();
});

test('una foto que no es la partida de los demás se descarta, sin darla por perdida', () => {
  // (el estado no coincide)
  const x = setup(['a', 'b']);
  opening(x);
  juega(x, 200);
  const f = x.foto(1);
  juega(x, 40);
  x.reloadFoto(1, f);
  x.games[1].players[2].troops += 500;
  let mala = 0;
  x.S[1].onFotoMala = () => mala++;
  x.S[1].onDesync = () => assert.fail('no es una desincronización: se repite entera');
  x.run(120);
  assert.equal(mala, 1);
  assert.ok(!x.S[1].dropped && !x.S[1].desynced);
  // Se repite entera, y es la misma
  x.reload(1);
  x.run(200);
  settled(x);
  assert.ok(same(x.games));
  x.end();
});

/** El anfitrión («a») juega un momento a solas, con una orden que nadie más ve, y recarga desde esa foto. */
function aSolas(x) {
  opening(x);
  juega(x, 200);
  x.net.mute('a');
  x.S[0].localIntent({ type: 'action', tile: wild(x.games[0], x.games[0].players[1]), ratio: 0.3 });
  x.run(10, [x.S[0]]);
  const f = x.foto(0);
  x.net.unmute('a');
  const mala = { n: 0 };
  x.reloadFoto(0, f);
  x.S[0].onFotoMala = () => mala.n++;
  x.S[0].onDropped = () => assert.fail('no se echa a nadie');
  return mala;
}

test('los últimos turnos del anfitrión que recarga no llegaron a nadie: al volver los da él y la partida sigue entera', () => {
  const x = setup(['a', 'b', 'c']);
  const mala = aSolas(x);
  x.run(150);
  assert.equal(mala.n, 0);
  settled(x);
  assert.ok(same(x.games));
  x.end();
});

test('y si tampoco llegan entonces, los demás siguen sin ellos y su foto se descarta', () => {
  const x = setup(['a', 'b', 'c']);
  x.net.drop((m) => x.S[0].reentry && m.from.peer === 'a' && m.topic === 'turn');
  const mala = aSolas(x);
  x.run(150);
  assert.equal(mala.n, 1);
  assert.ok(x.S[1].isHost);
  x.end();
});

test('quien ha vuelto desde la foto puede dar la partida entera a otro que recarga', () => {
  const x = setup(['a', 'b']);
  opening(x);
  juega(x, 200);
  const f = x.foto(1);
  juega(x, 60);
  x.reloadFoto(1, f);
  juega(x, 100);
  x.reload(0); // (el anfitrión recarga sin foto: el otro sigue, y le da todos los turnos)
  x.run(300);
  assert.ok(x.S[1].isHost);
  settled(x);
  assert.ok(same(x.games));
  assert.ok(!x.S[0].desynced && !x.S[0].dropped);
  x.end();
});

test('si el aviso de que vuelve se pierde, lo repite: alguien se queda al mando', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const x = setup(['a', 'b']);
  opening(x);
  juega(x, 200);
  const f = x.foto(0);
  let perdidos = 0;
  x.net.drop((m) => m.topic === 'adios' && perdidos++ < 3);
  x.reloadFoto(0, f);
  x.run(40);
  assert.ok(!x.S[1].isHost, 'el otro no se ha enterado');
  for (let s = 0; s < 12; s++) {
    t.mock.timers.tick(1000);
    x.run(10);
  }
  assert.ok(perdidos >= 3);
  assert.ok(x.S[1].isHost && !x.S[0].isHost);
  assert.equal(x.S[0].recovering, false);
  x.end();
});

test('el aviso de que alguien va por su cuenta se quita cuando vuelve a ir como todos', () => {
  const x = setup(['a', 'b', 'c']);
  opening(x);
  juega(x, 100);
  const t = [...x.S[0].hashes.keys()].at(-1);
  x.chans[1].emit('hash', { r: 1, t, h: 1 });
  x.net.deliver();
  assert.match(x.S[0].status, /desincronizado/);
  // (que el tercero vaya bien no dice nada de él)
  x.chans[2].emit('hash', { r: 1, t, h: x.S[0].hashes.get(t) });
  x.net.deliver();
  assert.match(x.S[0].status, /desincronizado/);
  juega(x, 60);
  assert.equal(x.S[0].status, '');
  x.end();
});
