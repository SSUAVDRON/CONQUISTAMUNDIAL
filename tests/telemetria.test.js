// Estadísticas anónimas (plan P2-02): tramos, una vez por partida, nada sin
// permiso, y el servidor solo cuenta lo permitido (sin guardar quién).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Telemetry, browserKind, cleanFault, deviceKind, fpsBucket, loadBucket, loadClock, matchMode, playersBucket, returnBucket, secondsBucket, slowBucket, spawnBucket, tilesBucket, turnBucket, privacyRequested } from '../src/telemetria.js';
import { DEFAULT_RULES, TICK_MS } from '../src/config.js';
import { configSnapshot } from '../src/repeticion.js';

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
  assert.deepEqual(by, { partida: 'rapida', salida: '5-10', fundacion: '0-30', expansion60: '300-1000', reserva: 'nunca', mejora: 'nunca', fin: 'victoria', acaba: 'rapida.victoria.0-2', visita: 'pc.acaba' });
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

/** Lee la base de datos por detrás. */
const leer = (q) => {
  const r = spawnSync('php', ['-r', `$p = new PDO('sqlite:${join(dir, 't.db')}'); echo json_encode($p->query($argv[1])->fetchAll(PDO::FETCH_ASSOC));`, q]);
  assert.equal(r.status, 0, r.stderr?.toString());
  return JSON.parse(r.stdout.toString());
};

test('servidor: cuenta solo eventos y tramos permitidos, por día y sin identificadores', { skip: !hasPhp && 'sin PHP' }, async () => {
  const call = async (body) => {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/telemetria.php`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const r = await call({ accion: 'contar', eventos: [{ e: 'fundacion', v: '0-30' }, { e: 'fundacion', v: '0-30' }, { e: 'fin', v: 'victoria' }, { e: 'email', v: 'yo@x.com' }, { e: 'fin', v: 'otra cosa' }, { e: 'partida', v: 'rapida', id: 'abc' }] });
  assert.equal(r.status, 200);
  assert.equal(r.body.contados, 4);
  const filas = leer("SELECT dia, evento, valor, n FROM telemetria");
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

// ------------------------------------------ plan 0.4: llegada, carga, regreso y fallos

/** Un almacén en memoria y lo que se manda. */
function banco({ permitido = true } = {}) {
  const m = new Map();
  const enviado = [];
  const storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const t = new Telemetry({ enabled: () => permitido, storage, fetchFn: (url, o) => (enviado.push(JSON.parse(o.body)), Promise.resolve()) });
  const eventos = () => enviado.filter((x) => x.accion === 'contar').flatMap((x) => x.eventos).map((x) => `${x.e}=${x.v}`);
  return { t, enviado, eventos, m };
}

test('la carga va en tramos y el regreso, en días desde la primera vez', () => {
  assert.deepEqual([1.2, 3, 4.9, 7, 15, 25, 90].map(loadBucket), ['0-3', '3-5', '3-5', '5-10', '10-20', '20-40', '40+']);
  assert.deepEqual([0, 1, 2, 6, 7, 8, 29, 30].map(returnBucket), ['d0', 'd1', 'd2-6', 'd2-6', 'd7', 'd8-29', 'd8-29', 'd30+']);
});

test('una visita se cuenta por pasos, cada uno una vez, y con el dispositivo', () => {
  const { t, eventos } = banco();
  t.visit({ device: 'movil', seconds: 6.2 });
  t.visit({ device: 'movil', seconds: 6.2 });
  const game = { phase: 'playing', ticks: 0, rules: {} };
  t.start(game, 'tutorial', { device: 'movil', loadSeconds: 12 });
  t.watch(game, { tiles: 5 });
  game.ticks = Math.round(400000 / TICK_MS);
  t.watch(game, { tiles: 50 });
  t.finish('derrota');
  t.start(game, 'tutorial', { device: 'movil', loadSeconds: 4 });
  t.finish('derrota');
  const l = eventos();
  assert.deepEqual(l.filter((x) => x.startsWith('visita')), ['visita=movil.portada', 'visita=movil.juega', 'visita=movil.acaba']);
  assert.deepEqual(l.filter((x) => x.startsWith('carga')), ['carga_portada=movil.5-10', 'carga_partida=movil.10-20', 'carga_partida=movil.3-5']);
  assert.ok(l.includes('acaba=tuto.derrota.5-10'), l.join(' '));
});

test('dejarlo a medias no cuenta como partida acabada, y se sabe cuándo se deja', () => {
  const { t, eventos } = banco();
  const game = { phase: 'playing', ticks: 0, rules: {} };
  t.start(game, 'clasificatoria', { device: 'pc' });
  t.watch(game, { tiles: 5 });
  game.ticks = Math.round(200000 / TICK_MS);
  t.finish('abandono');
  const l = eventos();
  assert.ok(l.includes('acaba=clas.abandono.2-5'), l.join(' '));
  assert.ok(!l.includes('visita=pc.acaba'));
  // Lo que se tarda, solo si se ha medido (con la pestaña oculta no se mide)
  assert.ok(!l.some((x) => x.startsWith('carga_partida')));
});

test('al empezar a jugar se manda ya: si el móvil cierra la pestaña de golpe, se sabe que no hubo final', () => {
  const { t, eventos } = banco();
  const game = { phase: 'spawn', ticks: 0, rules: {} };
  t.start(game, 'rapida', { device: 'movil', loadSeconds: 4 });
  t.watch(game, { spawned: true, tiles: 1 });
  assert.equal(eventos().length, 0);
  game.phase = 'playing';
  t.watch(game, { tiles: 5 });
  assert.deepEqual(eventos(), ['partida=rapida', 'carga_partida=movil.3-5', 'salida=0-5', 'visita=movil.juega']);
});

test('cerrar la página a media partida cuenta como dejarla; guardarla para volver, no', () => {
  const cierra = (persisted, phase = 'playing') => {
    const { t, eventos } = banco();
    const game = { phase, ticks: 0, rules: {} };
    t.start(game, 'ia', { device: 'pc' });
    t.watch(game, { tiles: 5 });
    t.leave({ persisted });
    t.leave({ persisted });
    return eventos().filter((x) => x.startsWith('acaba'));
  };
  assert.deepEqual(cierra(false), ['acaba=ia.abandono.0-2']);
  assert.deepEqual(cierra(true), []);
  assert.deepEqual(cierra(false, 'spawn'), [], 'aún no había empezado');
  const main = readFileSync(join(ROOT, 'src', 'main.js'), 'utf8');
  assert.match(main, /addEventListener\('pagehide', \(e\) => telemetry\.leave\(e\)\)/);
});

test('seguir una partida guardada no la cuenta otra vez, y descuenta el abandono si se contó', () => {
  const { t, eventos } = banco();
  const game = { phase: 'playing', ticks: 0, rules: { capitals: true } };
  t.start(game, 'rapida', { device: 'movil', loadSeconds: 4 });
  t.watch(game, { tiles: 5 });
  game.ticks = Math.round(400000 / TICK_MS);
  t.leave(); // se recarga la página
  const antes = eventos().length;
  assert.ok(eventos().includes('acaba=rapida.abandono.5-10'));
  t.start(game, 'rapida', { device: 'movil', loadSeconds: 3, retomada: { desde: 0 } });
  t.watch(game, { tiles: 900 });
  game.ticks = Math.round(700000 / TICK_MS);
  t.watch(game, { tiles: 900 });
  t.finish('victoria');
  assert.deepEqual(eventos().slice(antes), ['retoma=rapida.5-10', 'fin=victoria', 'acaba=rapida.victoria.10-15', 'visita=movil.acaba']);
  // Si el móvil la cerró de golpe no se había contado como abandono: nada que descontar
  const otra = { phase: 'playing', ticks: 0, rules: {} };
  const cuantos = eventos().length;
  t.start(otra, 'ia', { device: 'pc', retomada: { desde: 0 } });
  t.finish('derrota');
  assert.ok(!eventos().slice(cuantos).some((x) => x.startsWith('retoma')));
  // Y empezar otra distinta olvida lo anotado
  t.start(otra, 'ia', { device: 'pc' });
  t.watch(otra, { tiles: 5 });
  t.leave();
  t.start(otra, 'ia', { device: 'pc' });
  t.start(otra, 'ia', { device: 'pc', retomada: { desde: 0 } });
  t.finish('derrota');
  assert.equal(eventos().filter((x) => x.startsWith('retoma')).length, 1);
});

test('el regreso se cuenta una vez al día, sin mandar nada que identifique', () => {
  const { t, eventos, enviado, m } = banco();
  const DIA = 86400000;
  const hoy = Date.UTC(2026, 11, 20, 12);
  t.returnVisit(hoy);
  t.returnVisit(hoy + 3600000);
  t.returnVisit(hoy + DIA);
  t.returnVisit(hoy + 7 * DIA);
  assert.deepEqual(eventos(), ['regreso=d0', 'regreso=d1', 'regreso=d7']);
  assert.ok(!JSON.stringify(enviado).includes('2026-12'), 'las fechas no salen del dispositivo');
  // Apagadas: ni se manda ni se guarda nada
  const off = banco({ permitido: false });
  off.t.returnVisit(hoy);
  off.t.visit({ device: 'pc', seconds: 2 });
  assert.equal(off.enviado.length, 0);
  assert.equal(off.m.size, 0);
  assert.ok(m.size > 0, 'el primer día se guarda en el dispositivo');
});

test('un fallo viaja sin datos de nadie, una vez por visita, y marca la partida', () => {
  const sucio = { where: 'dibujo', build: 'abc1234 2026-12-22 10:00 UTC', msg: "No se pudo leer 'https://web.es/api?token=abc' de ana@correo.es en 192.168.1.20 (0123456789abcdef0123456789abcdef)", stack: 'TypeError: x\n    at pinta (https://web.es/?sala=k3j2h:7201:33)\n    at otra (https://web.es/:1:2)' };
  const c = cleanFault(sucio, 'ios.safari');
  assert.equal(c.version, 'abc1234');
  assert.equal(c.donde, 'dibujo');
  assert.equal(c.nav, 'ios.safari');
  assert.equal(c.sitio, 'pinta 7201:33');
  for (const x of ['web.es', 'token', 'ana@', '192.168', '0123456789abcdef', 'k3j2h']) assert.ok(!JSON.stringify(c).includes(x), `${x} en ${JSON.stringify(c)}`);
  assert.match(c.mensaje, /^No se pudo leer/);
  assert.ok(cleanFault({ msg: 'x'.repeat(900), where: 'y'.repeat(90) }, 'pc.otro').mensaje.length <= 160);

  const { t, enviado, eventos } = banco();
  const game = { phase: 'playing', ticks: 0, rules: {} };
  t.start(game, 'ia', { device: 'movil' });
  t.fault(sucio);
  t.fault(sucio);
  t.fault({ ...sucio, msg: 'otro' });
  for (let i = 0; i < 30; i++) t.fault({ ...sucio, msg: `distinto ${String.fromCharCode(97 + i)}` });
  t.finish('derrota');
  const fallos = enviado.filter((x) => x.accion === 'fallo');
  assert.equal(fallos.length, 6, 'cada uno una vez y seis por visita como mucho');
  assert.equal(eventos().filter((x) => x === 'fallo_partida=movil').length, 1, 'una por partida');
  const off = banco({ permitido: false });
  off.t.fault(sucio);
  assert.equal(off.enviado.length, 0);
});

test('el navegador, solo por familias', () => {
  const ua = {
    'ios.safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    'ios.chrome': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0 Mobile/15E148 Safari/604.1',
    'android.chrome': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
    'android.samsung': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36',
    'pc.firefox': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
    'pc.edge': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0',
    'pc.safari': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    'pc.otro': '',
  };
  for (const [k, v] of Object.entries(ua)) assert.equal(browserKind({ userAgent: v, maxTouchPoints: 0 }), k);
  // Un iPad dice ser un Mac: se le nota en los toques
  assert.equal(browserKind({ userAgent: ua['pc.safari'], maxTouchPoints: 5 }), 'ios.safari');
});

test('servidor: los recuentos nuevos, y los fallos agrupados y limpios', { skip: !hasPhp && 'sin PHP' }, async () => {
  const call = async (body) => {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/telemetria.php`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const vale = ['visita=movil.entra', 'visita=pc.acaba', 'carga_portada=movil.5-10', 'carga_partida=pc.40+', 'regreso=d1', 'acaba=clas.abandono.10-15', 'acaba=online.victoria.15+', 'fallo_partida=tableta'];
  const no = ['visita=movil.otra', 'regreso=ana', 'acaba=ia.gana.0-2', 'carga_portada=5-10'];
  const ev = (l) => l.map((x) => ({ e: x.split('=')[0], v: x.split('=')[1] }));
  assert.equal((await call({ accion: 'contar', eventos: ev([...vale, ...no]) })).body.contados, vale.length);
  for (const x of vale) assert.ok(x.split('=')[1].length <= 24);
  const f = { version: 'abc1234', donde: 'dibujo', mensaje: 'No va <script>alert(1)</script> con ana@correo.es en https://x.es/?t=1', sitio: 'pinta 7201:33', nav: 'ios.safari' };
  assert.equal((await call({ accion: 'fallo', fallo: f })).status, 200);
  assert.equal((await call({ accion: 'fallo', fallo: f })).status, 200);
  assert.equal((await call({ accion: 'fallo', fallo: { ...f, nav: 'android.chrome' } })).status, 200);
  const filas = leer('SELECT dia, version, donde, mensaje, sitio, nav, n FROM fallos ORDER BY n DESC');
  assert.equal(filas.length, 2);
  assert.equal(filas[0].n, 2);
  assert.equal(filas[0].nav, 'ios.safari');
  for (const x of ['<', 'ana@', 'x.es']) assert.ok(!filas[0].mensaje.includes(x), filas[0].mensaje);
  // Lo que no tiene forma de fallo no entra
  assert.equal((await call({ accion: 'fallo', fallo: { ...f, version: 'x y', mensaje: '' } })).status, 400);
  assert.equal((await call({ accion: 'fallo', fallo: { ...f, nav: 'nevera' } })).status, 400);
  assert.equal((await call({ accion: 'fallo' })).status, 400);
  // Y el resumen ya no lo lee cualquiera (es de la página del dueño)
  assert.equal((await call({ accion: 'resumen', dias: 7 })).status, 400);
});

test('el reloj de la carga no cuenta lo que pasa con la pestaña oculta', () => {
  const oyentes = [];
  const doc = { visibilityState: 'visible', addEventListener: (t, f) => oyentes.push(f), removeEventListener: (t, f) => oyentes.splice(oyentes.indexOf(f), 1) };
  let ahora = 1000;
  const reloj = loadClock(0, { doc, now: () => ahora });
  ahora = 4200;
  assert.equal(reloj(), 4.2);
  assert.equal(oyentes.length, 0, 'al acabar deja de escuchar');
  const otro = loadClock(ahora, { doc, now: () => ahora });
  doc.visibilityState = 'hidden';
  oyentes[0]();
  doc.visibilityState = 'visible';
  ahora = 90000;
  assert.equal(otro(), null);
  assert.equal(loadClock(0, { doc: { ...doc, visibilityState: 'hidden' }, now: () => 5 })(), null, 'abierta en segundo plano');
});

test('la página cuenta la visita antes de descargar el juego, y no si no se quiere', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const js = html.match(/<script id="comprobar-navegador">([\s\S]*?)<\/script>/)[1];
  const abre = ({ perfil = null, tactil = true, lado = 390, url = 'https://ejemplo.es/', nav = {}, bloqueado = false } = {}) => {
    const enviado = [];
    const u = new URL(url);
    const window = { PointerEvent: 1, ResizeObserver: 1, Promise, AbortController: 1, crypto: 1, setTimeout() {}, matchMedia: () => ({ matches: tactil }), screen: { width: lado, height: 800 } };
    Object.defineProperty(window, 'localStorage', { get() { if (bloqueado) throw new Error('no'); return { getItem: () => perfil }; } });
    const fetch = (dir, o) => (enviado.push([dir, JSON.parse(o.body)]), Promise.resolve());
    window.fetch = fetch;
    new Function('window', 'document', 'navigator', 'location', 'fetch', 'matchMedia', 'screen', 'localStorage', js)(window, { getElementById: () => ({}), body: {}, documentElement: {} }, nav, u, fetch, window.matchMedia, window.screen, undefined);
    return enviado;
  };
  assert.deepEqual(abre(), [['api/telemetria.php', { accion: 'contar', eventos: [{ e: 'visita', v: 'movil.entra' }] }]]);
  assert.equal(abre({ lado: 760 })[0][1].eventos[0].v, 'tableta.entra');
  assert.equal(abre({ tactil: false })[0][1].eventos[0].v, 'pc.entra');
  assert.equal(abre({ bloqueado: true }).length, 1, 'con el almacenamiento prohibido, también');
  for (const x of [{ perfil: '{"ajustes":{"estadisticas":false}}' }, { nav: { doNotTrack: '1' } }, { nav: { globalPrivacyControl: true } }, { nav: { webdriver: true } }, { url: 'https://abc.claudeusercontent.com/' }, { url: 'file:///x.html' }]) assert.equal(abre(x).length, 0, JSON.stringify(x));
});

test('todos los modos que manda el juego los conoce el servidor', () => {
  const main = readFileSync(join(ROOT, 'src', 'main.js'), 'utf8');
  const php = readFileSync(join(ROOT, 'api', 'telemetria.php'), 'utf8');
  const modos = main.match(/state\.config\.modo = (.*);/)[1].match(/'(\w+)'/g).map((x) => x.slice(1, -1));
  assert.ok(modos.length >= 5);
  const lista = php.match(/'partida' => \[(.*)\]/)[1];
  const cortos = php.match(/const MODOS = \[(.*)\]/)[1];
  const corto = { tutorial: 'tuto', clasificatoria: 'clas' };
  for (const m of [...modos, 'rapida', 'online']) {
    assert.ok(lista.includes(`'${m}'`), m);
    assert.ok(cortos.includes(`'${corto[m] || m}'`), m);
  }
});

test('«Jugar rápido» se distingue de una partida contra la IA a medida', () => {
  const de = (x = {}) => ({ ...configSnapshot({ mode: 'ia', mapSize: 'mundo', nations: 90, colonies: 300, difficulty: 'normal', rules: { ...DEFAULT_RULES, profile: 'clasico' }, seed: 1 }), ...x });
  assert.equal(matchMode(de()), 'rapida');
  assert.equal(matchMode(de({ mapa: 'europa' })), 'ia');
  assert.equal(matchMode(de({ naciones: 40 })), 'ia');
  assert.equal(matchMode(de({ perfil: 'otro' })), 'ia');
  assert.equal(matchMode(de({ modo: 'diario' })), 'diario');
  assert.equal(matchMode(de({ modo: 'clasificatoria' })), 'clasificatoria');
  assert.equal(matchMode(de(), true), 'online');
  assert.equal(matchMode(null), 'ia');
});
