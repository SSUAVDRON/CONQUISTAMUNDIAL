// La página del dueño (api/panel.php y panel.html): solo la ve quien tiene su
// cuenta autorizada; y la copia diaria de la base de datos, con su
// restauración probada. Si no hay PHP en la máquina, se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") ? 1 : 0;']).stdout?.toString() === '1';
const skip = !hasPhp && 'sin PHP';
const PORT = 23000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}/api/`;
let server;
let dir;
let db;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function arranca(env = {}) {
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', ROOT], { env: { ...process.env, TRINCHERA_DSN: `sqlite:${db}`, TRINCHERA_SAL: 'sal de prueba', TRINCHERA_COPIAS: '1', TRINCHERA_REGISTROS_HORA: '500', ...env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${BASE}panel.php`);
      return;
    } catch {
      await wait(100);
    }
  }
}
async function para() {
  const fin = new Promise((r) => server.once('exit', r));
  server.kill();
  await fin;
}

before(async () => {
  if (!hasPhp) return;
  dir = mkdtempSync(join(tmpdir(), 'panel-'));
  db = join(dir, 'trinchera-rangos.sqlite');
  await arranca();
});
after(() => {
  server?.kill();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const post = async (file, body) => {
  const r = await fetch(`${BASE}${file}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, text, body: JSON.parse(text || '{}') };
};
let n = 0;
async function cuenta() {
  const email = `panel${Date.now()}${n++}@ejemplo.com`;
  const r = await post('cuentas.php', { accion: 'registro', email, password: 'trinchera123' });
  assert.equal(r.status, 200, r.text);
  return { email, token: r.body.token };
}
const copias = () => (existsSync(join(dir, 'trinchera-copias')) ? readdirSync(join(dir, 'trinchera-copias')).filter((f) => f.endsWith('.sqlite')).sort() : []);

test('el panel solo se abre con la cuenta del dueño; los demás ven su código, que no dice quiénes son', { skip }, async () => {
  assert.equal((await post('panel.php', {})).status, 401);
  assert.equal((await post('panel.php', { token: 'f'.repeat(64) })).status, 401);
  const ana = await cuenta();
  const otro = await cuenta();
  const r = await post('panel.php', { token: ana.token });
  assert.equal(r.status, 403);
  assert.match(r.body.codigo, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.ok(!r.text.includes(ana.email) && r.body.resumen === undefined && r.body.eventos === undefined);
  assert.notEqual((await post('panel.php', { token: otro.token })).body.codigo, r.body.codigo);
  assert.equal((await post('panel.php', { token: ana.token })).body.codigo, r.body.codigo, 'siempre el mismo');
  // Con su código autorizado, entra; la otra cuenta, no
  await para();
  await arranca({ TRINCHERA_DUENOS: r.body.codigo });
  await post('telemetria.php', { accion: 'contar', eventos: [{ e: 'visita', v: 'movil.entra' }, { e: 'regreso', v: 'd0' }] });
  await post('telemetria.php', { accion: 'fallo', fallo: { version: 'abc1234', donde: 'dibujo', mensaje: 'No va', sitio: 'pinta 1:2', nav: 'ios.safari' } });
  const si = await post('panel.php', { token: ana.token, dias: 7 });
  assert.equal(si.status, 200, si.text);
  assert.deepEqual(si.body.eventos.find((x) => x.evento === 'visita'), { dia: new Date().toISOString().slice(0, 10), evento: 'visita', valor: 'movil.entra', n: 1 });
  assert.equal(si.body.fallos[0].mensaje, 'No va');
  assert.equal(si.body.fallos[0].n, 1);
  assert.equal(si.body.cuentas.total, 2);
  assert.ok(!si.text.includes('@'), 'ni un correo');
  assert.equal((await post('panel.php', { token: otro.token })).status, 403);
});

test('hay una copia de la base de datos al día, comprobada, y se guardan las de dos semanas', { skip }, async () => {
  const hoy = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < 30 && !copias().length; i++) await wait(100);
  assert.deepEqual(copias(), [`trinchera-rangos-${hoy}.sqlite`]);
  const ruta = join(dir, 'trinchera-copias', copias()[0]);
  assert.equal(statSync(ruta).mode & 0o077, 0, 'solo la puede leer el servidor');
  const antes = statSync(ruta).mtimeMs;
  await post('telemetria.php', { accion: 'contar', eventos: [] });
  await wait(300);
  assert.equal(statSync(ruta).mtimeMs, antes, 'una al día');
  // Con copias de hace mucho, se quedan las 14 últimas
  for (let i = 1; i <= 20; i++) writeFileSync(join(dir, 'trinchera-copias', `trinchera-rangos-2020-01-${String(i).padStart(2, '0')}.sqlite`), 'x');
  writeFileSync(join(dir, 'trinchera-copias', 'nota mía.txt'), 'x');
  rmSync(ruta);
  await post('telemetria.php', { accion: 'contar', eventos: [] });
  for (let i = 0; i < 30 && !existsSync(ruta); i++) await wait(100);
  await wait(200);
  assert.equal(copias().length, 14);
  assert.ok(existsSync(ruta));
  assert.ok(existsSync(join(dir, 'trinchera-copias', 'nota mía.txt')), 'lo que no es una copia no se toca');
  // Desde fuera solo se ve si la de hoy está hecha (para comprobar el servidor al publicar)
  const estado = async () => (await fetch(`${BASE}telemetria.php`, { method: 'POST', body: '{"accion":"contar","eventos":[]}' })).headers.get('x-trinchera-copia');
  assert.equal(await estado(), 'hecha');
  rmSync(ruta);
  writeFileSync(join(dir, 'trinchera-copias', 'trinchera-rangos.fallo'), '');
  assert.equal(await estado(), 'fallo');
  rmSync(join(dir, 'trinchera-copias', 'trinchera-rangos.fallo'));
  assert.equal(await estado(), 'pendiente');
  for (let i = 0; i < 30 && !existsSync(ruta); i++) await wait(100);
});

test('restaurar: con la base de datos perdida, poner la copia en su sitio devuelve las cuentas', { skip }, async () => {
  const eva = await cuenta();
  const hoy = join(dir, 'trinchera-copias', `trinchera-rangos-${new Date().toISOString().slice(0, 10)}.sqlite`);
  rmSync(hoy, { force: true });
  await post('telemetria.php', { accion: 'contar', eventos: [] });
  for (let i = 0; i < 30 && !existsSync(hoy); i++) await wait(100);
  await wait(200);
  // El desastre: el archivo se estropea
  await para();
  writeFileSync(db, 'basura');
  // Los pasos de docs/copias.md
  const pasos = readFileSync(join(ROOT, 'docs', 'copias.md'), 'utf8');
  for (const x of ['trinchera-rangos.sqlite-wal', 'trinchera-rangos.sqlite-shm', 'trinchera-copias']) assert.ok(pasos.includes(x), x);
  mkdirSync(join(dir, 'aparte'), { recursive: true });
  for (const x of ['', '-wal', '-shm']) rmSync(`${db}${x}`, { force: true });
  copyFileSync(hoy, db);
  await arranca();
  const r = await post('cuentas.php', { accion: 'entrar', email: eva.email, password: 'trinchera123' });
  assert.equal(r.status, 200, r.text);
  assert.equal((await post('panel.php', { token: eva.token })).status, 403, 'y su sesión sigue abierta');
});

test('panel.html no se anuncia a los buscadores ni lleva datos dentro', () => {
  const html = readFileSync(join(ROOT, 'panel.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.ok(!/innerHTML/.test(html), 'los textos de los fallos se pintan como texto');
  assert.ok(!/@[a-z]+\.(com|es)/i.test(html));
});

test('las cuentas del panel: llegar a jugar, volver al día siguiente, fallos por partida y qué se deja a medias', () => {
  const html = readFileSync(join(ROOT, 'panel.html'), 'utf8');
  const js = html.match(/<script id="calculo">([\s\S]*?)<\/script>/)[1];
  const { resumir, enTexto } = new Function(`${js}; return { resumir, enTexto };`)();
  const e = (dia, evento, valor, n) => ({ dia, evento, valor, n });
  const [A, B] = ['2026-12-20', '2026-12-21'];
  const d = {
    dias: 3, hoy: B,
    eventos: [
      e(A, 'visita', 'movil.entra', 60), e(B, 'visita', 'pc.entra', 40), e(B, 'visita', 'movil.portada', 80), e(B, 'visita', 'pc.juega', 50), e(B, 'visita', 'pc.acaba', 20),
      e(A, 'regreso', 'd0', 40), e(B, 'regreso', 'd0', 10), e(B, 'regreso', 'd1', 6), e(B, 'regreso', 'd7', 2),
      e(A, 'partida', 'rapida', 60), e(B, 'partida', 'rapida', 16), e(B, 'partida', 'tutorial', 24), e(B, 'fallo_partida', 'movil', 1),
      e(B, 'acaba', 'rapida.victoria.10-15', 3), e(B, 'acaba', 'rapida.derrota.5-10', 5), e(B, 'acaba', 'rapida.tiempo.15+', 1), e(B, 'acaba', 'rapida.abandono.0-2', 1), e(B, 'acaba', 'rapida.abandono.5-10', 3),
      e(B, 'retoma', 'rapida.5-10', 1), // (una de esas se siguió al volver: no era un abandono)
      e(B, 'carga_portada', 'movil.0-3', 1), e(B, 'carga_portada', 'tableta.3-5', 1), e(B, 'carga_portada', 'movil.10-20', 2),
      e(B, 'fps_m1', 'movil.ia.55+', 3), e(B, 'fps_m1', 'movil.anf.20-30', 1),
    ],
    fallos: [
      { version: 'aaa1111', donde: 'dibujo', mensaje: 'x', sitio: 'f 1:2', nav: 'ios.safari', n: 2, primero: A, ultimo: A },
      { version: 'aaa1111', donde: 'dibujo', mensaje: 'x', sitio: 'f 1:2', nav: 'pc.chrome', n: 1, primero: B, ultimo: B },
    ],
    cuentas: { total: 9, nuevas: 1, activas: 2 },
    copias: { hechas: [], fallo: false, activas: true },
  };
  const r = resumir(d);
  assert.equal(r.llega, 50);
  assert.equal(r.vuelve, 15, 'los de hoy aún no han podido volver: 6 de 40');
  assert.deepEqual(r.porDia.map((x) => x.n), [0, 40, 18]);
  assert.equal(r.fallosPor200, 2);
  assert.equal(r.abandono, 25);
  assert.deepEqual(r.modos.map((m) => [m.id, m.total, m.victoria, m.derrota, m.abandono]), [['rapida', 12, 25, 50, 25], ['tuto', 0, null, null, null]]);
  assert.ok(Math.abs(r.modos[0].pronto - 100 / 12) < 1e-9);
  assert.equal(r.modos[0].sinFinal, 25, '4 de 16: los días de antes de contar los finales no valen');
  assert.equal(r.carga.portada.movil.rapida, 50);
  assert.equal(r.carga.portada.pc.total, 0);
  assert.equal(r.fps[0].movil.bien, 75);
  assert.equal(r.fallos.length, 1, 'el mismo fallo en dos navegadores, en una fila');
  assert.deepEqual([r.fallos[0].n, r.fallos[0].navs, r.fallos[0].ultimo], [3, ['ios.safari', 'pc.chrome'], B]);
  assert.match(enTexto(r, d), /llega a jugar 50\s%/);
  // Sin nada todavía, no se inventa nada
  const cero = resumir({ ...d, eventos: [], fallos: [] });
  assert.equal(cero.llega, null);
  assert.equal(cero.vuelve, null);
  assert.equal(cero.fallosPor200, null);
});

test('la página del dueño se publica con el juego, y sus piezas internas no se sirven', () => {
  const sh = readFileSync(join(ROOT, 'herramientas', 'hostinger.sh'), 'utf8');
  assert.match(sh, /cp panel\.html prueba\//);
  assert.match(sh, /cp prueba\/panel\.html web\//);
  assert.match(readFileSync(join(ROOT, '.htaccess'), 'utf8'), /RewriteRule \^panel\\\.html\$ web\/panel\.html \[L\]/);
  const ht = readFileSync(join(ROOT, 'api', '.htaccess'), 'utf8');
  const interno = new RegExp(ht.match(/<FilesMatch "(\^\(\(.*)">/)[1]);
  for (const f of ['duenos.php', 'telemetria-comun.php', 'comun.php', 'sesion.php']) assert.ok(interno.test(f), f);
  for (const f of ['panel.php', 'telemetria.php']) assert.ok(!interno.test(f), f);
});
