// Tests del repetidor propio (api/relay.php) con `php -S` y SQLite, y del
// transporte usándolo: un jugador que no llega a ningún servidor público se
// entiende con otro que sí, solo por el repetidor. Sin PHP, se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RelayClient } from '../src/relay.js';
import { MqttTransport, RELAY_INDEX, TOPIC_PREFIX } from '../src/net.js';
import { MqttClient } from '../src/mqtt.js';
import { startBroker } from '../herramientas/broker-local.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") ? 1 : 0;']).stdout?.toString() === '1';
const PORT = 21000 + Math.floor(Math.random() * 1000);
const URL_RELAY = `http://127.0.0.1:${PORT}/api/relay.php`;
let server;
let dir;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) throw new Error(`no llegó a tiempo: ${what}`);
    await wait(30);
  }
}

before(async () => {
  if (!hasPhp) return;
  dir = mkdtempSync(join(tmpdir(), 'relay-'));
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', ROOT], { env: { ...process.env, TRINCHERA_DSN: `sqlite:${join(dir, 'r.db')}`, TRINCHERA_SAL: 'x', PHP_CLI_SERVER_WORKERS: '8' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(URL_RELAY, { method: 'POST', body: '{"rx":{}}' });
      return;
    } catch {
      await wait(100);
    }
  }
});

after(() => {
  server?.kill();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const post = async (body) => {
  const res = await fetch(URL_RELAY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test('repetidor: publica, lee desde un cursor y espera a que llegue algo', { skip: !hasPhp && 'sin PHP' }, async () => {
  const t0 = await post({ rx: {} });
  assert.equal(t0.status, 200);
  const top = t0.body.top;
  await post({ tx: [['prueba/uno', 'a'], ['prueba/dos', 'b'], ['prueba/uno', 'c']] });
  const r = await post({ rx: { 'prueba/uno': top }, w: 0 });
  assert.deepEqual(r.body.m.map((m) => [m[0], m[2]]), [['prueba/uno', 'a'], ['prueba/uno', 'c']], 'solo su canal y en orden');
  // Desde ahora (-1) y sin nada nuevo: espera y vuelve vacío
  const t1 = Date.now();
  const empty = await post({ rx: { 'prueba/uno': -1 }, w: 600 });
  assert.deepEqual(empty.body.m, []);
  assert.ok(Date.now() - t1 >= 500, 'esperó');
  // Con espera, en cuanto alguien publica responde
  const cursor = empty.body.top;
  const pending = post({ rx: { 'prueba/tres': cursor }, w: 5000 });
  await wait(250);
  const t2 = Date.now();
  await post({ tx: [['prueba/tres', 'ya']] });
  const got = await pending;
  assert.deepEqual(got.body.m.map((m) => m[2]), ['ya']);
  assert.ok(Date.now() - t2 < 1500, 'responde al llegar el mensaje, sin agotar la espera');
});

test('repetidor: rechaza canales y cuerpos no válidos', { skip: !hasPhp && 'sin PHP' }, async () => {
  assert.equal((await post({ tx: 'x' })).status, 400);
  const before2 = (await post({ rx: {} })).body.top;
  await post({ tx: [['canal con espacios', 'x'], ['ok/canal', ''], ['ok/canal', 'bien']] });
  const r = await post({ rx: { 'ok/canal': before2, 'canal con espacios': before2 }, w: 0 });
  assert.deepEqual(r.body.m.map((m) => m[2]), ['bien'], 'solo el mensaje válido');
  const big = await fetch(URL_RELAY, { method: 'POST', body: JSON.stringify({ tx: [['a/b', 'x'.repeat(300000)]] }) });
  assert.equal(big.status, 413);
  const get = await fetch(URL_RELAY);
  assert.equal(get.status, 405);
});

test('cuántos esperan en cada partida pública: sin conectarse, a partir de lo que anuncian sus anfitriones', { skip: !hasPhp && 'sin PHP' }, async () => {
  const anuncio = (peer, sala) => [`${TOPIC_PREFIX}/c/vestibulo`, JSON.stringify({ t: 'p', peer, presence: { sala }, s: 'firma' })];
  const sala = { code: 'abcde', abierta: true, visibilidad: 'publica', jugadores: 2, publica: 'mundial-900', version: 'v-actual' };
  await post({
    tx: [
      anuncio('ana', sala),
      anuncio('ana', { ...sala, jugadores: 3 }), // lo último que ha dicho
      anuncio('beto', { ...sala, code: 'zzzzz', jugadores: 1 }), // dos la abren a la vez: la que más tiene
      anuncio('carla', { ...sala, publica: 'relampago-901', jugadores: 9999, version: 'v-vieja' }),
      anuncio('dani', { ...sala, publica: 'mundial-902', abierta: false }), // ya empezada
      anuncio('eva', { ...sala, publica: '<b>malo</b>' }),
      anuncio('fede', { ...sala, publica: '' }), // una sala normal
      [`${TOPIC_PREFIX}/c/vestibulo`, '{"presence":{"sala":{"publica":"roto'],
      [`${TOPIC_PREFIX}/c/sala-x`, anuncio('gema', { ...sala, publica: 'mundial-903' })[1]], // no es el vestíbulo
    ],
  });
  const res = await fetch(`${URL_RELAY}?esperan=1`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control') || '', /public, max-age=[3-9]\b/, 'muchos preguntan lo mismo: vale la misma respuesta unos segundos');
  const { salas } = await res.json();
  assert.deepEqual(
    salas.sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    [['mundial-900', 3, 'v-actual'], ['relampago-901', 64, 'v-vieja']],
  );
});

test('transporte: quien no llega a ningún servidor público se entiende con los demás por el repetidor', { skip: !hasPhp && 'sin PHP' }, async () => {
  const broker = await startBroker(0);
  // A: servidor público y repetidor (a ritmo lento mientras nadie dependa de él); B: solo el repetidor
  const A = new MqttTransport(await new MqttClient(broker.url, { keepAlive: 30 }).connect(3000), 0, broker.url, 'jugadorA');
  const relayA = await new RelayClient(URL_RELAY).connect(3000);
  A.addClient(relayA, RELAY_INDEX);
  const B = new MqttTransport(await new RelayClient(URL_RELAY).connect(3000), RELAY_INDEX, null, 'jugadorB');
  // C: solo el servidor público (como A): entre ellos, el repetidor no hace falta
  const C = new MqttTransport(await new MqttClient(broker.url, { keepAlive: 30 }).connect(3000), 0, broker.url, 'jugadorC');
  const rooms = [];
  try {
    assert.ok(relayA.isSlow(), 'sin nadie que dependa del repetidor, ritmo lento');
    const ra = await A.join('RELAY');
    const rb = await B.join('RELAY');
    const rc = await C.join('RELAY');
    rooms.push(ra, rb, rc);
    await until(() => ra.peers().some((p) => p.peer === 'jugadorB') && rb.peers().some((p) => p.peer === 'jugadorA'), 20000, 'A y B se ven por el repetidor');
    await until(() => !relayA.isSlow(), 10000, 'A acelera al ver a B solo por el repetidor');
    const gotB = [];
    const gotA = [];
    rb.on('turno', (m) => !m.isMe && gotB.push(m.data.n));
    ra.on('turno', (m) => !m.isMe && gotA.push(m.data.n));
    for (let i = 0; i < 6; i++) await ra.emit('turno', { n: i });
    for (let i = 0; i < 3; i++) await rb.emit('turno', { n: 10 + i });
    await until(() => gotB.length >= 6 && gotA.length >= 3, 15000, 'llegan los mensajes en los dos sentidos');
    await wait(400);
    assert.deepEqual(gotB, [0, 1, 2, 3, 4, 5], 'B los recibe una vez y en orden');
    assert.deepEqual(gotA, [10, 11, 12]);
    // C no oye a B (no comparten nada y C no usa el repetidor), pero sí a A
    await until(() => rc.peers().some((p) => p.peer === 'jugadorA'), 10000, 'C ve a A');
  } finally {
    for (const r of rooms) r.leave();
    A.close();
    B.close();
    C.close();
    await broker.close();
  }
});
