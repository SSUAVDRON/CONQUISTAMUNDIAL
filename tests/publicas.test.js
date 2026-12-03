// Partidas públicas de la portada (src/publicas.js): el calendario es el mismo
// en todos los navegadores, las reglas al azar no alargan ni hacen las bombas
// más decisivas, y la sala de código fijo se arregla sola si dos la abren a la
// vez; a su hora empieza con los que estén listos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectTransport } from '../src/net.js';
import { Sala, openRooms, roomStatus } from '../src/multiplayer.js';
import { DEFAULT_RULES, MAP_IDS } from '../src/config.js';
import {
  LANES,
  PUBLIC_CUTOFF_MS,
  PUBLIC_PERIOD_MS,
  VARIANTS,
  countdownText,
  laneIndex,
  lobbyFromId,
  publicCode,
  publicCounts,
  publicInfo,
  publicLobby,
  publicSchedule,
  publicSettings,
} from '../src/publicas.js';

const T = Date.UTC(2026, 11, 3, 18, 0, 7);

test('publicas: el calendario es el mismo para todos y una partida por carril', () => {
  const a = publicSchedule(T, 'v1');
  const b = publicSchedule(T, 'v1');
  assert.deepEqual(a, b);
  assert.equal(a.length, LANES.length);
  assert.deepEqual(a.map((l) => l.lane), LANES.map((l) => l.id));
  for (const l of a) {
    assert.ok(l.startsAt - T > PUBLIC_CUTOFF_MS, 'la que se enseña aún admite gente');
    assert.ok(l.startsAt - T <= PUBLIC_PERIOD_MS + PUBLIC_CUTOFF_MS);
    assert.match(l.code, /^[a-z0-9]{5}$/);
    assert.ok(MAP_IDS.includes(l.mapa), `mapa conocido (${l.mapa})`);
    assert.deepEqual(lobbyFromId(l.id, 'v1'), l, 'se reconstruye desde su id');
  }
  // Desfasados: empiezan a horas distintas
  assert.equal(new Set(a.map((l) => l.startsAt % PUBLIC_PERIOD_MS)).size, LANES.length);
  // Otra versión del juego, otra sala (no se mezclan versiones)
  const c = publicSchedule(T, 'v2');
  assert.notEqual(a[0].code, c[0].code);
  assert.equal(a[0].mapa, c[0].mapa, 'las reglas no dependen de la versión');
});

test('publicas: en los últimos segundos ya se enseña la siguiente', () => {
  const lane = LANES[0];
  const k = laneIndex(lane, T);
  const start = lane.offset + (k + 1) * PUBLIC_PERIOD_MS;
  assert.equal(publicSchedule(start - PUBLIC_CUTOFF_MS - 1000, 'v')[0].k, k);
  assert.equal(publicSchedule(start - PUBLIC_CUTOFF_MS + 1000, 'v')[0].k, k + 1);
  assert.equal(publicSchedule(start + 1, 'v')[0].k, k + 1);
});

test('publicas: reglas al azar sin alargar ni hacer las bombas más decisivas', () => {
  const seen = new Set();
  for (const lane of LANES) {
    const maps = new Set();
    for (let k = 1000; k < 1400; k++) {
      const l = publicLobby(lane.id, k, 'v');
      maps.add(l.mapa);
      const s = publicSettings(l);
      const r = s.rules;
      for (const v of l.variants) seen.add(v.id);
      // Perfil Clásico y la victoria de siempre (50 %)
      assert.equal(r.profile, 'clasico');
      assert.equal(r.victory, DEFAULT_RULES.victory);
      assert.equal(r.winShare, DEFAULT_RULES.winShare);
      // Nada que alargue: ni victoria más alta, ni límite de tiempo largo, ni tregua larga
      assert.ok(r.timeLimitMin === 0 || r.timeLimitMin <= 10);
      assert.ok(r.truceMin <= 1);
      assert.ok(r.troopMult >= 1);
      // Bombas: precios iguales y más oro solo sin misiles
      assert.equal(r.priceMult, 1);
      if (r.goldMult > 1) assert.equal(r.missiles, false, 'el oro ×2 va sin bombas');
      // Un añadido por grupo como mucho
      const groups = l.variants.map((v) => VARIANTS.find((x) => x.id === v.id).grupo);
      assert.equal(new Set(groups).size, groups.length);
      assert.ok(l.variants.length >= lane.extras[0] && l.variants.length <= lane.extras[1]);
      assert.ok(s.bots >= 6 && s.bots <= 60);
      assert.equal(publicInfo(l).plazas, lane.plazas);
      assert.equal(publicInfo(l).visibilidad, 'publica');
    }
    assert.equal(maps.size, lane.mapas.length, `el carril ${lane.id} pasa por todos sus mapas`);
  }
  assert.equal(seen.size, VARIANTS.length, 'salen todos los añadidos');
});

test('publicas: códigos distintos entre partidas seguidas y carriles', () => {
  const codes = new Set();
  for (const lane of LANES) for (let k = 5000; k < 5300; k++) codes.add(publicCode(lane.id, k, 'v'));
  assert.ok(codes.size >= LANES.length * 300 - 2, 'casi sin choques');
  assert.equal(lobbyFromId('nada-12', 'v'), null);
  assert.equal(lobbyFromId('mundial-x', 'v'), null);
  assert.equal(countdownText(61000), '1:01');
  assert.equal(countdownText(400), '0:01');
  assert.equal(countdownText(0), '0:00');
});

test('publicas: cuántos hay en cada una (anuncios del vestíbulo)', () => {
  const m = publicCounts([
    { code: 'aaaaa', publica: 'mundial-1', jugadores: 3 },
    { code: 'aaaaa', publica: 'mundial-1', jugadores: 1 },
    { code: 'bbbbb', publica: 'relampago-2', jugadores: 2, otraVersion: true },
    { code: 'ccccc', jugadores: 4 },
  ]);
  assert.equal(m.get('mundial-1').jugadores, 3);
  assert.equal(m.has('relampago-2'), false);
  assert.equal(m.size, 1);
});

// ------------------------------------------------ salas de código fijo

const me = (name) => ({ name, color: '#2f7dff', emblem: { shape: 'escudo', symbol: 'estrella', bg: '#2f7dff', fg: '#ffffff' }, pattern: 'liso', level: 3 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 5000, what = 'condición') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return;
    await wait(40);
  }
  assert.fail(`no se cumplió a tiempo: ${what}`);
}
let n = 0;
const browser = () => connectTransport({ prefer: 'local', peerId: `q${(++n).toString().padStart(3, '0')}${Math.random().toString(36).slice(2, 7)}` });

test('publicas: dos abren la misma a la vez y se queda uno; los demás entran; se anuncia con su id', async () => {
  const lobby = publicLobby('relampago', 777, 'test');
  const settings = publicSettings(lobby);
  const info = publicInfo(lobby);
  const [ta, tb, tc, watcher] = await Promise.all([browser(), browser(), browser(), browser()]);
  const a = new Sala(ta, { code: lobby.code, isHost: true, me: me('Alba'), settings, info });
  const b = new Sala(tb, { code: lobby.code, isHost: true, me: me('Bruno'), settings, info });
  await Promise.all([a.open(), b.open()]);
  await until(() => a.isHost !== b.isHost, 5000, 'uno de los dos cede');
  const host = a.isHost ? a : b;
  const other = a.isHost ? b : a;
  await until(() => other.status().players.length === 2 && host.status().players.length === 2, 5000, 'los dos sentados');
  const st = roomStatus(other.room.peers());
  assert.equal(st.host.peer, host.myPeer(), 'los dos ven al mismo anfitrión');
  assert.equal(st.players.filter((p) => p.host).length, 1);
  // Un tercero entra como observador y ocupa su plaza
  const c = new Sala(tc, { code: lobby.code, isHost: false, me: me('Clara'), settings, info });
  await c.open({ observer: true });
  await until(() => c.entryState().estado === 'lista', 5000, 'la ve abierta');
  await c.join();
  await until(() => host.status().total === 3, 5000, 'tres en la sala');
  // El anuncio del vestíbulo lleva el id de la partida pública
  await until(() => publicCounts(openRooms(watcher)).get(lobby.id)?.jugadores === 3, 5000, 'anuncio con 3 jugadores');
  for (const s of [a, b, c]) await s.leave();
  for (const t of [ta, tb, tc, watcher]) t.close();
});

test('publicas: nadie la ha abierto y el observador la abre; a su hora empieza con los listos', async () => {
  const lobby = publicLobby('continental', 4242, 'test');
  const settings = publicSettings(lobby);
  const info = publicInfo(lobby);
  const [ta, tb, tc] = await Promise.all([browser(), browser(), browser()]);
  const a = new Sala(ta, { code: lobby.code, isHost: false, me: me('Alba'), settings, info });
  await a.open({ observer: true });
  await wait(200);
  assert.equal(a.entryState().estado, 'buscando');
  assert.ok(await a.claimHost(), 'la abre');
  assert.ok(a.isHost && !a.observer);
  assert.equal(await a.claimHost(), false, 'una vez');
  const b = new Sala(tb, { code: lobby.code, isHost: false, me: me('Bruno'), settings: null });
  await b.open();
  const c = new Sala(tc, { code: lobby.code, isHost: false, me: me('Clara'), settings: null });
  await c.open();
  await until(() => a.status().total === 3, 5000, 'tres sentados');
  assert.equal(a.roomInfo().publica, lobby.id);
  // Solo Bruno se marca listo: a la hora se empieza con él y sin Clara
  b.setReady(true);
  await until(() => a.status().players.find((p) => p.name === 'Bruno')?.ready, 5000, 'Bruno listo');
  assert.ok(a.beginCountdown(), 'sin «parcial» espera a todos');
  let payload = null;
  a.onStart = (p) => (payload = p);
  assert.equal(a.beginCountdown({ partial: true }), null);
  await until(() => payload, 6000, 'arranca');
  assert.deepEqual(payload.players.map((p) => p.name).sort(), ['Alba', 'Bruno']);
  assert.equal(payload.settings.mapSize, lobby.mapa);
  for (const s of [a, b, c]) await s.leave();
  for (const t of [ta, tb, tc]) t.close();
});
