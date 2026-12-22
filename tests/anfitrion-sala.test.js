// Quién manda en la sala de espera: quien la abrió, mientras siga en ella. Antes
// bastaba con entrar diciendo «soy el anfitrión y llegué el primero» para
// quedarse la sala (y el nombre y las reglas que ven los demás).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectTransport } from '../src/net.js';
import { Sala, pickHost, roomStatus } from '../src/multiplayer.js';
import { publicLobby, publicSettings, publicInfo } from '../src/publicas.js';

const me = (name) => ({ name, color: '#2f7dff', emblem: { shape: 'escudo', symbol: 'estrella', bg: '#2f7dff', fg: '#ffffff' }, pattern: 'liso', level: 3 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return;
    await wait(40);
  }
  assert.fail(`no se cumplió a tiempo: ${what}`);
}
let n = 0;
const browser = () => connectTransport({ prefer: 'local', peerId: `s${(++n).toString().padStart(3, '0')}${Math.random().toString(36).slice(2, 7)}` });
const par = (peer, presence = {}) => ({ peer, presence: { jugador: me(peer), version: 'v', desde: 100, ...presence } });

test('pickHost: el que ya sigo, si sigue ahí; si no, el que más siguen; a igualdad, el que llegó antes', () => {
  const H = par('h', { anfitrion: true, desde: 50 });
  const T = par('t', { anfitrion: true, desde: 1 });
  const a = par('a', { sigo: 'h' });
  assert.equal(pickHost([a]), null);
  assert.equal(pickHost([T, H], { prefer: 'h' }).peer, 'h');
  assert.equal(pickHost([T, H, a]).peer, 'h', 'a H ya le sigue alguien');
  assert.equal(pickHost([T, H]).peer, 't', 'sin nadie más, el que llegó antes');
  assert.equal(pickHost([par('x', { anfitrion: true, desde: 1 }), par('b', { anfitrion: true, desde: 1 })]).peer, 'b');
  // Lo que cada uno dice de sí mismo no cuenta como seguidor
  assert.equal(pickHost([par('t', { anfitrion: true, desde: 60, sigo: 't' }), H]).peer, 'h');
});

test('roomStatus: un solo anfitrión en la lista, aunque otro diga serlo', () => {
  const st = roomStatus([par('t', { anfitrion: true, desde: 1 }), par('h', { anfitrion: true, desde: 50, rev: 1, info: { plazas: 8 } }), par('a', { sigo: 'h' })]);
  assert.equal(st.host.peer, 'h');
  assert.equal(st.players[0].peer, 'h', 'el anfitrión, el primero');
  assert.deepEqual(st.players.filter((p) => p.host).map((p) => p.peer), ['h']);
});

test('nadie se queda la sala entrando después con «soy el anfitrión desde siempre»', async (t) => {
  const lobby = publicLobby(991, 'test');
  const settings = publicSettings(lobby);
  const info = publicInfo(lobby);
  const ts = await Promise.all([browser(), browser(), browser(), browser()]);
  const [th, tg, tt, tn] = ts;
  const h = new Sala(th, { code: lobby.code, isHost: true, me: me('Alba'), settings, info });
  const g = new Sala(tg, { code: lobby.code, isHost: false, me: me('Bruno'), settings, info });
  const late = new Sala(tn, { code: lobby.code, isHost: false, me: me('Clara'), settings, info });
  let room = null;
  t.after(async () => {
    await room?.leave();
    for (const s of [h, g, late]) await s.leave();
    for (const x of ts) x.close();
  });
  await h.open();
  await g.open();
  await until(() => g.host()?.peer === h.myPeer() && h.status().total === 2, 5000, 'los dos en la sala');
  await wait(400);
  room = await tt.join(`sala-${lobby.code}`);
  await room.presence({ ...h.room.peers().find((p) => p.isMe).presence, jugador: me('Tramposo'), anfitrion: true, desde: 1, info: { ...info, nombre: 'lo que yo quiera' } });
  await until(() => h.room.peers().length === 3, 5000, 'el que miente ha entrado');
  await wait(1200);
  assert.ok(h.isHost, 'manda quien la abrió');
  assert.equal(g.host().peer, h.myPeer());
  assert.ok(!h.countdown);
  // Quien entra después, tampoco se equivoca
  await late.open();
  await until(() => late.host(), 5000, 've un anfitrión');
  await wait(600);
  assert.equal(late.host().peer, h.myPeer());
  // Y el nombre de una partida pública sale de la partida, no de quien la lleva
  assert.equal(late.roomInfo().nombre, info.nombre);
});

test('partida pública: un inicio con otras reglas que las suyas no se juega', async (t) => {
  const lobby = publicLobby(992, 'test');
  const settings = publicSettings(lobby);
  const info = publicInfo(lobby);
  const [th, tg] = await Promise.all([browser(), browser()]);
  const h = new Sala(th, { code: lobby.code, isHost: true, me: me('Alba'), settings, info });
  const g = new Sala(tg, { code: lobby.code, isHost: false, me: me('Bruno'), settings, info });
  t.after(async () => {
    for (const s of [h, g]) await s.leave();
    for (const x of [th, tg]) x.close();
  });
  await h.open();
  await g.open();
  await until(() => h.status().total === 2 && g.host(), 5000, 'los dos en la sala');
  let empezado = null;
  g.onStart = (p) => (empezado = p);
  h.settings = { ...settings, rules: { ...settings.rules, startGold: 999999, winShare: 0.2 }, bots: 1 };
  h.start();
  await wait(700);
  assert.equal(empezado, null, 'con otras reglas, no');
  h.reopen();
  h.settings = settings;
  h.start();
  await until(() => empezado, 5000, 'con las suyas, sí');
  assert.equal(empezado.settings.mapSize, lobby.mapa);
});
