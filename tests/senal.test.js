// La señal de conexión de cada jugador (plan de lanzamiento, 1.5): se mide con
// lo que tarda en volver el eco de los propios latidos y viaja con la presencia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PeerChannel, STALE_MS } from '../src/net.js';
import { createIdentity } from '../src/firma.js';
import { roomStatus } from '../src/multiplayer.js';
import { SENALES, barrasDe, nivelDe, peorSenal } from '../src/senal.js';
import { opening, setup } from './arnes-red.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Servidor de mentira: reparte a todos (también a quien lo manda), con el retraso y las pérdidas que se digan. */
function servidor() {
  const buses = [];
  const red = { tarda: 5, pierde: () => false };
  return {
    red,
    bus() {
      const b = {
        fn: null,
        send: (m) => {
          const t = JSON.stringify(m);
          if (!red.pierde(m)) setTimeout(() => buses.forEach((x) => x.fn?.(JSON.parse(t))), red.tarda);
        },
        onMessage: (f) => (b.fn = f),
        connected: () => true,
        onConnection: () => () => {},
        close: () => (b.fn = null),
      };
      buses.push(b);
      return b;
    },
  };
}
async function sala(t, n = 2) {
  const s = servidor();
  const chs = [];
  for (let i = 0; i < n; i++) {
    const id = await createIdentity();
    chs.push(new PeerChannel(s.bus(), id.id, { identity: id, name: 'sala-x', senal: true, latido: 20 }));
  }
  t.after(() => chs.forEach((c) => c.leave({ now: true })));
  return { s, chs };
}

test('de lo que tarda en volver lo mío sale mi señal', () => {
  assert.equal(nivelDe([]), null, 'aún no se sabe');
  assert.equal(nivelDe([80]), null, 'con una sola medida, tampoco');
  assert.equal(nivelDe([80, 120, 900, 100]), 3, 'un tirón suelto no cuenta');
  assert.equal(nivelDe([400, 500, 450, 420]), 2);
  assert.equal(nivelDe([1500, 1400, 90, 1600]), 1);
  assert.equal(nivelDe([80, Infinity, 90, 100, 85, 90]), 2, 'si se pierde alguno, no es buena');
  assert.equal(nivelDe([80, Infinity, Infinity, 90, 90, 90]), 1);
});

test('cada uno mide la suya y los demás la ven con su presencia', async (t) => {
  const { s, chs: [a, b] } = await sala(t);
  await wait(250);
  assert.equal(a.senal(), 3);
  assert.ok(a.ping() >= 4 && a.ping() < 100, `${a.ping()} ms`);
  const vista = () => a.peers().find((p) => p.peer === b.peerId).presence.red;
  assert.equal(vista(), 3);
  // A partir de ahora se pierden sus latidos de vez en cuando
  let k = 0;
  s.red.pierde = (m) => m.peer === b.peerId && m.t === 'p' && k++ % 2 === 0;
  await wait(600);
  assert.equal(b.senal(), 1);
  assert.equal(vista(), 1, 'y yo lo veo');
  assert.equal(a.senal(), 3, 'la mía sigue bien');
});

test('si la página se atasca (al cargar el mapa), no es culpa de la conexión', async (t) => {
  const { s, chs: [a] } = await sala(t);
  await wait(250);
  assert.equal(a.senal(), 3);
  // Cinco veces: sale un latido, la página se atasca y el eco espera en la cola a que respire
  let k = 0;
  s.red.pierde = (m) => {
    const hasta = Date.now() + (m.t === 'p' && m.peer === a.peerId && k++ < 5 ? 350 : 0);
    while (Date.now() < hasta);
    return false;
  };
  while (k < 5) await wait(20);
  assert.equal(a.senal(), 3, `${a._medidas}`);
  await wait(200);
  assert.equal(a.senal(), 3, 'y luego sigue midiendo');
  s.red.pierde = () => true;
  await wait(300);
  assert.equal(a.senal(), 1, 'lo que se pierde sin atascos sí cuenta');
});

test('a solas en la sala no se mide: el repetidor pregunta despacio a propósito', async (t) => {
  const { s, chs: [a] } = await sala(t, 1);
  await wait(200);
  assert.equal(a.senal(), null);
  const id = await createIdentity();
  const b = new PeerChannel(s.bus(), id.id, { identity: id, name: 'sala-x', senal: true, latido: 20 });
  t.after(() => b.leave({ now: true }));
  await wait(250);
  assert.equal(a.senal(), 3, 'al entrar otro, sí');
});

test('el vestíbulo no mide ni lo cuenta (lo ven todos los que están en la web)', async (t) => {
  const s = servidor();
  const id = await createIdentity();
  const c = new PeerChannel(s.bus(), id.id, { identity: id, name: 'vestibulo', latido: 20 });
  t.after(() => c.leave({ now: true }));
  await wait(150);
  assert.equal(c.senal(), null);
  assert.ok(!('red' in c.mine));
});

test('en la sala: la de cada jugador, con lo raro descartado', () => {
  const p = (peer, red, extra = {}) => ({ peer, presence: { jugador: { nombre: peer }, desde: 1, version: 'v', red, ...extra } });
  const st = roomStatus([p('a', 3, { anfitrion: true, rev: 1, info: { plazas: 8 } }), p('b', 1), p('c', 'x'), p('d', 77), p('e', undefined)]);
  assert.deepEqual(Object.fromEntries(st.players.map((x) => [x.peer, x.red])), { a: 3, b: 1, c: null, d: null, e: null });
});

test('en la partida: cómo está cada uno', () => {
  const x = setup(['a', 'b', 'c', 'd']);
  opening(x, 100);
  const [yo] = x.S;
  const callado = { b: 100, c: 100, d: 100 };
  yo.room.silence = (p) => callado[p];
  yo.room.senal = () => 3;
  yo.room.ping = () => 87;
  const red = { b: 3, c: 2, d: 1 };
  yo.room.peers = () => Object.entries(red).map(([peer, r]) => ({ peer, presence: { red: r } }));
  assert.deepEqual(yo.conexiones(), [
    { peer: 'a', playerId: 1, senal: 'buena', ms: 87, yo: true, manda: true },
    { peer: 'b', playerId: 2, senal: 'buena' },
    { peer: 'c', playerId: 3, senal: 'justa' },
    { peer: 'd', playerId: 4, senal: 'mala' },
  ]);
  // Un equipo que va a tirones no es una conexión mala: manda lo medido
  yo.buffer = 99;
  for (const p of ['b', 'c', 'd']) yo.aptos.set(p, 2);
  assert.deepEqual(yo.conexiones().map((c) => c.senal), ['buena', 'buena', 'justa', 'mala']);
  callado.b = STALE_MS + 1;
  yo.ocultos.add('c');
  yo._peerLeft('d', 'abandono');
  assert.deepEqual(yo.conexiones().slice(1).map((c) => c.senal), ['cortada', 'fondo', 'fuera']);
  // Sin conexión, la mala es la mía: de los demás no se sabe nada
  yo.room.connected = () => false;
  assert.deepEqual(yo.conexiones().map((c) => c.senal), ['cortada', '', '', 'fuera']);
  // Donde no se puede medir (la partida de prueba entre pestañas), no se inventa
  yo.room.connected = () => true;
  yo.room.senal = () => null;
  red.b = undefined;
  callado.b = 100;
  assert.deepEqual(yo.conexiones().slice(0, 2).map((c) => c.senal), ['', '']);
  x.end();
});

test('de dos que llevan la misma nación se enseña la peor', () => {
  assert.equal(peorSenal(['buena', 'mala']), 'mala');
  assert.equal(peorSenal(['', 'justa']), 'justa');
  assert.equal(peorSenal(['fuera', 'buena']), 'buena', 'si uno se fue, la del que queda');
  assert.equal(peorSenal(['fuera', 'fuera']), 'fuera');
  assert.equal(peorSenal([]), '');
  for (const s of ['buena', 'justa', 'mala', 'cortada', 'fondo', 'fuera']) assert.ok(SENALES[s]);
});

test('el dibujo: tantas barras como señal, y dicho con palabras para quien no las ve', () => {
  const encendidas = (s) => barrasDe(s).split('class="si"').length - 1;
  assert.deepEqual(['buena', 'justa', 'mala', 'cortada', 'fondo', 'fuera'].map(encendidas), [3, 2, 1, 0, 0, 0]);
  assert.match(barrasDe('mala'), /role="img" aria-label="Conexión mala"/);
  assert.match(barrasDe('mala', { mudo: true }), /aria-hidden="true"/);
  assert.equal(barrasDe(''), '');
});

test('las barras de la sala no pisan el estilo de ningún otro sitio', () => {
  const css = readFileSync(new URL('../css/estilo.css', import.meta.url), 'utf8');
  const ini = css.indexOf('Señal de conexión (senal.js)');
  const fin = css.indexOf('\n/* ===', ini);
  const nuestro = css.slice(ini, fin < 0 ? css.length : fin);
  // (las que van sueltas al empezar la línea: valen en toda la página)
  const clases = new Set([...nuestro.matchAll(/^\.([a-z][\w-]*)/gm)].map((m) => m[1]));
  assert.ok(clases.has('senal'));
  const antes = css.replace(nuestro, '');
  for (const c of clases) assert.ok(!new RegExp(`(?:^|[\\s,}])\\.${c}[\\s{:.,]`, 'm').test(antes), `.${c} ya se usaba`);
});
