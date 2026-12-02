// Estadísticas anónimas (plan P2-02): tramos, una vez por partida, nada sin
// permiso, y el servidor solo cuenta lo permitido (sin guardar quién).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Telemetry, deviceKind, fpsBucket, playersBucket, secondsBucket, slowBucket, spawnBucket, tilesBucket, turnBucket, privacyRequested } from '../src/telemetria.js';
import { TICK_MS } from '../src/config.js';

test('tramos y respeto de «No rastrear»', () => {
  assert.equal(secondsBucket(null), 'nunca');
  assert.equal(secondsBucket(12), '0-30');
  assert.equal(secondsBucket(45), '30-60');
  assert.equal(secondsBucket(301), '300+');
  assert.equal(spawnBucket(null), 'auto');
  assert.equal(spawnBucket(7), '5-10');
  assert.equal(tilesBucket(2500), '1000-3000');
  assert.equal(privacyRequested({ doNotTrack: '1' }), true);
  assert.equal(privacyRequested({ globalPrivacyControl: true }), true);
  assert.equal(privacyRequested({}), false);
});

test('cada evento sale una vez por partida, en tramos, y nada si no está permitido', () => {
  const sent = [];
  const fetchFn = (url, o) => {
    sent.push(...JSON.parse(o.body).eventos);
    return Promise.resolve();
  };
  let allowed = true;
  const t = new Telemetry({ enabled: () => allowed, fetchFn });
  const game = { phase: 'spawn', ticks: 0, rules: { capitals: true } };
  const human = { spawned: false, tiles: 52, capital: null, bankLast: null };
  t.start(game, 'rapida');
  game.ticks = 80;
  human.spawned = true;
  t.watch(game, human);
  game.phase = 'playing';
  game.ticks = 300;
  t.watch(game, human);
  game.ticks += Math.round(20000 / TICK_MS);
  human.capital = { up: 0 };
  t.watch(game, human);
  t.watch(game, human);
  game.ticks += Math.round(45000 / TICK_MS);
  human.tiles = 450;
  t.watch(game, human);
  t.finish('victoria');
  const by = Object.fromEntries(sent.map((x) => [x.e, x.v]));
  assert.deepEqual(by, { partida: 'rapida', salida: '5-10', fundacion: '0-30', expansion60: '300-1000', reserva: 'nunca', mejora: 'nunca', fin: 'victoria' });
  assert.equal(sent.filter((x) => x.e === 'fundacion').length, 1, 'una sola vez');
  for (const x of sent) assert.deepEqual(Object.keys(x).sort(), ['e', 'v'], 'solo el evento y su tramo');
  // Sin permiso, no sale nada
  sent.length = 0;
  allowed = false;
  t.start(game, 'ia');
  t.finish('abandono');
  assert.equal(sent.length, 0);
});

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") ? 1 : 0;']).stdout?.toString() === '1';
const PORT = 21000 + Math.floor(Math.random() * 1000);
let server;
let dir;
before(async () => {
  if (!hasPhp) return;
  dir = mkdtempSync(join(tmpdir(), 'tel-'));
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', ROOT], { env: { ...process.env, TRINCHERA_DSN: `sqlite:${join(dir, 't.db')}`, TRINCHERA_SAL: 'x' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`http://127.0.0.1:${PORT}/api/telemetria.php`, { method: 'POST', body: '{"accion":"resumen"}' });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
});
after(() => {
  server?.kill();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test('rendimiento (fase 6): fps, fotograma lento y ms por turno en los minutos 1, 5, 10 y 15, con dispositivo y papel', () => {
  assert.equal(fpsBucket(58), '55+');
  assert.equal(fpsBucket(24), '20-30');
  assert.equal(slowBucket(33), '25-40');
  assert.equal(turnBucket(7), '5-10');
  assert.equal(playersBucket(3), '3-4');
  assert.equal(deviceKind(null), 'pc');
  assert.equal(deviceKind({ matchMedia: () => ({ matches: true }), screen: { width: 412, height: 915 } }), 'movil');
  assert.equal(deviceKind({ matchMedia: () => ({ matches: true }), screen: { width: 810, height: 1080 } }), 'tableta');
  assert.equal(deviceKind({ matchMedia: () => ({ matches: false }), screen: { width: 1920, height: 1080 } }), 'pc');
  const sent = [];
  const t = new Telemetry({ enabled: () => true, fetchFn: (url, o) => (sent.push(...JSON.parse(o.body).eventos), Promise.resolve()) });
  const game = { phase: 'playing', ticks: 0, rules: { capitals: false } };
  const human = { spawned: true, tiles: 52 };
  t.start(game, 'online', { device: 'movil', role: 'anf', humans: 3 });
  t.watch(game, human);
  // Un minuto a ~30 fps con fotogramas lentos de vez en cuando y 6 ms por turno
  const perMin = Math.round(60000 / TICK_MS);
  for (let i = 0; i < 300; i++) t.frame(i % 20 === 0 ? 90 : 33);
  t.sim(6 * perMin, perMin);
  game.ticks += perMin;
  t.watch(game, human);
  // Hasta el minuto 5, a 60 fps
  for (let i = 0; i < 300; i++) t.frame(16.7);
  t.sim(1.5 * 4 * perMin, 4 * perMin);
  game.ticks += 4 * perMin;
  t.watch(game, human);
  t.watch(game, human);
  t.finish('derrota');
  const by = Object.fromEntries(sent.map((x) => [x.e, x.v]));
  assert.equal(by.sala, '3-4');
  assert.equal(by.fps_m1, 'movil.anf.30-45');
  assert.equal(by.lento_m1, 'movil.anf.70-120');
  assert.equal(by.turno_m1, 'movil.anf.5-10');
  assert.equal(by.fps_m5, 'movil.anf.55+');
  assert.equal(by.turno_m5, 'movil.anf.<2');
  assert.equal(by.fps_m10, undefined, 'el 10 aún no ha llegado');
  assert.equal(sent.filter((x) => x.e === 'fps_m1').length, 1, 'una sola vez');
  for (const x of sent) assert.ok(x.v.length <= 24, `cabe en la base de datos: ${x.v}`);
});

test('servidor: cuenta solo eventos y tramos permitidos, por día y sin identificadores', { skip: !hasPhp && 'sin PHP' }, async () => {
  const call = async (body) => {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/telemetria.php`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const r = await call({ accion: 'contar', eventos: [{ e: 'fundacion', v: '0-30' }, { e: 'fundacion', v: '0-30' }, { e: 'fin', v: 'victoria' }, { e: 'email', v: 'yo@x.com' }, { e: 'fin', v: 'otra cosa' }, { e: 'partida', v: 'rapida', id: 'abc' }] });
  assert.equal(r.status, 200);
  assert.equal(r.body.contados, 4);
  const res = await call({ accion: 'resumen', dias: 7 });
  const filas = res.body.filas;
  const n = (e, v) => filas.find((f) => f.evento === e && f.valor === v)?.n || 0;
  assert.equal(n('fundacion', '0-30'), 2);
  assert.equal(n('fin', 'victoria'), 1);
  assert.equal(n('partida', 'rapida'), 1);
  assert.equal(filas.some((f) => f.evento === 'email'), false);
  for (const f of filas) assert.deepEqual(Object.keys(f).sort(), ['dia', 'evento', 'n', 'valor']);
  assert.equal((await call({ accion: 'contar', eventos: new Array(13).fill({ e: 'fin', v: 'victoria' }) })).status, 400, 'como mucho 12 por petición');
  // (fase 6) Rendimiento: dispositivo.papel.tramo; lo demás, fuera
  const p = await call({ accion: 'contar', eventos: [{ e: 'fps_m5', v: 'movil.anf.30-45' }, { e: 'turno_m15', v: 'pc.ia.<2' }, { e: 'sala', v: '3-4' }, { e: 'fps_m5', v: 'nevera.anf.30-45' }, { e: 'fps_m7', v: 'pc.ia.55+' }] });
  assert.equal(p.body.contados, 3);
});
