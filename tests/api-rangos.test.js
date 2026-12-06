// Tests de la API de rangos en PHP (api/rangos.php) con `php -S` y SQLite.
// Si no hay PHP en la máquina, se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") ? 1 : 0;']).stdout?.toString() === '1';
const PORT = 18000 + Math.floor(Math.random() * 1000);
const URL = `http://127.0.0.1:${PORT}/api/rangos.php`;
// La temporada de ahora, como la calcula el servidor (dos meses, en UTC)
const AHORA = new Date();
const T = `${AHORA.getUTCFullYear()}-${Math.floor(AHORA.getUTCMonth() / 2) + 1}`;
let server;
let dir;
let db;
/** Toca la base de datos por detrás (para simular que ha pasado el tiempo o que la fila es de otra temporada). */
const sql = (q) => {
  const r = spawnSync('php', ['-r', `$p = new PDO('sqlite:${db}'); $p->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION); $p->exec($argv[1]);`, q]);
  assert.equal(r.status, 0, r.stderr?.toString());
};

before(async () => {
  if (!hasPhp) return;
  dir = mkdtempSync(join(tmpdir(), 'rangos-'));
  db = join(dir, 'r.db');
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', ROOT], { env: { ...process.env, TRINCHERA_DSN: `sqlite:${db}`, TRINCHERA_SAL: 'x', TRINCHERA_ESPERA_ID: '2', TRINCHERA_SEG_PARTIDA: '600' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${URL}?temporada=${T}`);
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

const hex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
const post = (body) => fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const fila = (o = {}) => ({ temporada: T, nombre: 'Aurelia', titulo: 'el Temible', color: '#2f7dff', emblema: { shape: 'escudo', symbol: 'estrella', bg: '#2f7dff', fg: '#ffffff' }, puntos: 900, partidas: 6, victorias: 2, colocado: true, ...o });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Como si ya hubiera pasado la espera entre dos escrituras de ese jugador (sin esperarla). */
const listo = (id) => sql(`DELETE FROM limites WHERE clave = 'id:${id}'`);

test('crear y leer una fila; la tabla solo enseña a quien terminó la colocación', { skip: !hasPhp && 'sin PHP' }, async () => {
  const id = hex(32);
  const secreto = hex(64);
  const r = await post({ id, secreto, fila: fila({ nombre: 'Aurelia<script>' }) });
  assert.equal(r.status, 200, await r.clone().text());
  await post({ id: hex(32), secreto: hex(64), fila: fila({ nombre: 'Sin colocar', colocado: false, puntos: 0 }) });
  const g = await (await fetch(`${URL}?temporada=${T}`)).json();
  assert.equal(g.filas.length, 1);
  assert.equal(g.filas[0].nombre, 'Aureliascript', 'sin < ni >');
  assert.equal(g.filas[0].puntos, 900);
  assert.equal(g.filas[0].emblema.symbol, 'estrella');
  assert.ok(!JSON.stringify(g).includes(secreto) && !JSON.stringify(g).includes(id), 'ni el secreto ni el id completo salen');
});

test('solo quien tiene el secreto cambia su fila, y el cambio tiene que ser plausible', { skip: !hasPhp && 'sin PHP' }, async () => {
  const id = hex(32);
  const secreto = hex(64);
  assert.equal((await post({ id, secreto, fila: fila({ puntos: 1000, partidas: 10 }) })).status, 200);
  await wait(2100); // una escritura cada 8 s por jugador (2 s en pruebas)
  assert.equal((await post({ id, secreto: hex(64), fila: fila({ puntos: 1020, partidas: 11 }) })).status, 403, 'otro secreto');
  await wait(2100);
  // Mil PL en una partida, y sin el tiempo de jugarla: se queda en lo que tenía
  const r = await post({ id, secreto, fila: fila({ puntos: 2000, partidas: 11 }) });
  const b = await r.json();
  assert.deepEqual([r.status, b.puntos, b.recortado], [200, 1000, true]);
  // Con el tiempo de una partida, lo más que da una: 60
  sql(`UPDATE rangos SET actualizado = actualizado - 3600 WHERE id = '${id}'`);
  listo(id);
  const b2 = await (await post({ id, secreto, fila: fila({ puntos: 2000, partidas: 12 }) })).json();
  assert.deepEqual([b2.puntos, b2.recortado], [1060, true]);
  listo(id);
  // Lo que cuadra entra tal cual
  sql(`UPDATE rangos SET actualizado = actualizado - 3600 WHERE id = '${id}'`);
  const b3 = await (await post({ id, secreto, fila: fila({ puntos: 1085, partidas: 13 }) })).json();
  assert.deepEqual([b3.ok, b3.puntos, b3.recortado], [true, undefined, undefined]);
  // Bajar sin haber jugado, o tener menos partidas que antes, no cuadra
  listo(id);
  assert.equal((await post({ id, secreto, fila: fila({ puntos: 900, partidas: 13 }) })).status, 422);
  listo(id);
  assert.equal((await post({ id, secreto, fila: fila({ puntos: 1085, partidas: 5 }) })).status, 422);
  const g = await (await fetch(`${URL}?temporada=${T}`)).json();
  assert.ok(g.filas.some((f) => f.puntos === 1085));
});

test('límite de escrituras y datos no válidos', { skip: !hasPhp && 'sin PHP' }, async () => {
  const id = hex(32);
  const secreto = hex(64);
  assert.equal((await post({ id, secreto, fila: fila() })).status, 200);
  assert.equal((await post({ id, secreto, fila: fila() })).status, 429, 'dos seguidas');
  assert.equal((await post({ id: 'x', secreto, fila: fila() })).status, 400);
  assert.equal((await post({ id: hex(32), secreto, fila: fila({ temporada: '2026-9' }) })).status, 400);
  assert.equal((await post({ id: hex(32), secreto, fila: fila({ temporada: `${AHORA.getUTCFullYear() - 1}-3` }) })).status, 400, 'una temporada que no es la de ahora');
  // Una fila nueva con un rango imposible: entra recortada a lo más que se puede traer
  const alto = await (await post({ id: hex(32), secreto: hex(64), fila: fila({ puntos: 4999, partidas: 500 }) })).json();
  assert.deepEqual([alto.puntos, alto.recortado], [2300 + 60 * 10, true], 'decir que llevas 500 partidas no da para tanto');
  const cero = await (await post({ id: hex(32), secreto: hex(64), fila: fila({ puntos: 4999, partidas: 0 }) })).json();
  assert.deepEqual([cero.puntos, cero.recortado], [2300, true]);
  assert.equal((await fetch(`${URL}?temporada=x`)).status, 400);
});

test('los puntos suben al ritmo de las partidas: ni de golpe ni por colocarse otra vez ni por cambiar de temporada', { skip: !hasPhp && 'sin PHP' }, async () => {
  const id = hex(32);
  const secreto = hex(64);
  /** Manda la fila (como si ya tocara escribir) y devuelve los puntos que se han guardado. */
  const guardados = async (o) => {
    listo(id);
    const r = await post({ id, secreto, fila: fila({ nombre: 'Ritmo', ...o }) });
    assert.equal(r.status, 200, await r.clone().text());
    const b = await r.json();
    return b.recortado ? b.puntos : o.puntos;
  };
  const pasaUnaHora = () => sql(`UPDATE rangos SET actualizado = actualizado - 3600 WHERE id = '${id}'`);
  // Sin colocar y con 2000 puntos; al colocarse no se le SUMAN otros 2300
  assert.equal(await guardados({ colocado: false, puntos: 2000, partidas: 4 }), 2000);
  pasaUnaHora();
  assert.equal(await guardados({ puntos: 4300, partidas: 5 }), 2360, 'la colocación no es un ascensor: su tope y una partida');
  // Cinco partidas de golpe, sin que haya pasado el tiempo de jugarlas: nada
  assert.equal(await guardados({ puntos: 2660, partidas: 10 }), 2360, 'cinco partidas en un segundo');
  // …y con el tiempo pasado, sí (las cinco que faltaban por contar ya no: se contaron arriba)
  pasaUnaHora();
  assert.equal(await guardados({ puntos: 2660, partidas: 15 }), 2660);
  // Una hora da para seis partidas de diez minutos (en pruebas), no para veinte
  pasaUnaHora();
  assert.equal(await guardados({ puntos: 4000, partidas: 35 }), 2660 + 6 * 60);
  // Cambio de temporada: no es la ocasión de ponerse lo que uno quiera…
  sql(`UPDATE rangos SET temporada = '2020-1', actualizado = actualizado - 3600 WHERE id = '${id}'`);
  assert.equal(await guardados({ puntos: 4999, partidas: 0 }), 3020, 'temporada nueva con 4999: se queda como estaba');
  // …sino el reinicio suave del juego: de lo de antes hacia abajo, sin colocar
  sql(`UPDATE rangos SET temporada = '2020-1', actualizado = actualizado - 3600 WHERE id = '${id}'`);
  assert.equal(await guardados({ colocado: false, puntos: 1700, partidas: 0 }), 1700);
  pasaUnaHora();
  assert.equal(await guardados({ puntos: 2300, partidas: 2 }), 2300, 'fin de la colocación corta');
});

test('borrar tu fila de la tabla (al borrar la cuenta)', { skip: !hasPhp && 'sin PHP' }, async () => {
  const id = hex(32);
  const secreto = hex(64);
  assert.equal((await post({ id, secreto, fila: fila({ nombre: 'Efimera' }) })).status, 200);
  const antes = await (await fetch(`${URL}?temporada=${T}`)).json();
  assert.ok(antes.filas.some((f) => f.nombre === 'Efimera'));
  listo(id);
  assert.equal((await post({ id, secreto: hex(64), borrar: true })).status, 403, 'con otro secreto, no');
  listo(id);
  const r = await post({ id, secreto, borrar: true });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, borrada: true });
  const despues = await (await fetch(`${URL}?temporada=${T}`)).json();
  assert.ok(!despues.filas.some((f) => f.nombre === 'Efimera'));
  listo(id);
  assert.deepEqual(await (await post({ id, secreto, borrar: true })).json(), { ok: true, borrada: false }, 'borrar lo que no está no falla');
});

test('los límites de uso caducan y una red IPv6 /64 cuenta como una sola conexión', { skip: !hasPhp && 'sin PHP' }, async () => {
  const php = (codigo) => {
    const r = spawnSync('php', ['-r', codigo], { env: { ...process.env, TRINCHERA_DSN: `sqlite:${db}`, TRINCHERA_SAL: 'x' } });
    assert.equal(r.status, 0, r.stderr?.toString());
    return r.stdout.toString();
  };
  const comun = JSON.stringify(join(ROOT, 'api', 'comun.php'));
  const out = php(`$_SERVER['REQUEST_METHOD'] = 'GET'; require ${comun};
    $r = [];
    foreach (['203.0.113.7', '::ffff:203.0.113.7', '2001:db8:1:2:3:4:5:6', '2001:db8:1:2:ffff::1', '2001:db8:1:3::1'] as $ip) { $_SERVER['REMOTE_ADDR'] = $ip; $r[] = conexion(); }
    echo json_encode($r);`);
  const c = JSON.parse(out.slice(out.indexOf('[')));
  assert.equal(c[0], '203.0.113.7');
  assert.equal(c[1], '203.0.113.7', 'una IPv4 escrita como IPv6');
  assert.equal(c[2], c[3], 'misma /64, misma conexión');
  assert.notEqual(c[2], c[4], 'otra /64, otra conexión');
  // Una fila de límites vieja y otra de ahora: la purga se lleva solo la vieja
  sql(`INSERT INTO limites (clave, ventana, n, t) VALUES ('vieja', 1, 1, ${Math.floor(Date.now() / 1000) - 30 * 86400}), ('nueva', 1, 1, ${Math.floor(Date.now() / 1000)})`);
  const quedan = php(`$_SERVER['REQUEST_METHOD'] = 'GET'; require ${comun};
    $pdo = new PDO(getenv('TRINCHERA_DSN'));
    purgar_limites($pdo);
    echo json_encode($pdo->query("SELECT clave FROM limites WHERE clave IN ('vieja', 'nueva')")->fetchAll(PDO::FETCH_COLUMN));`);
  assert.deepEqual(JSON.parse(quedan.slice(quedan.indexOf('['))), ['nueva']);
});

test('sin configurar nada: SQLite fuera de public_html (una para la raíz y otra para …/prueba/)', { skip: !hasPhp && 'sin PHP' }, async () => {
  const { mkdirSync, copyFileSync, existsSync } = await import('node:fs');
  const home = mkdtempSync(join(tmpdir(), 'hosting-'));
  const web = join(home, 'public_html');
  for (const sub of ['api', 'prueba/api', 'web/api']) {
    mkdirSync(join(web, sub), { recursive: true });
    for (const f of ['rangos.php', 'comun.php', 'rangos-comun.php']) copyFileSync(join(ROOT, 'api', f), join(web, sub, f));
  }
  const port = PORT + 1;
  const env = { ...process.env, TRINCHERA_ESPERA_ID: '2' };
  delete env.TRINCHERA_DSN;
  const srv = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', web], { env, stdio: 'ignore' });
  try {
    let ok = null;
    for (let i = 0; i < 50 && !ok; i++) {
      try {
        ok = await fetch(`http://127.0.0.1:${port}/api/rangos.php?temporada=${T}`);
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.equal(ok.status, 200, await ok.clone().text());
    assert.deepEqual(await ok.json(), { filas: [] });
    const yo = { id: hex(32), secreto: hex(64) };
    const r = await fetch(`http://127.0.0.1:${port}/api/rangos.php`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...yo, fila: fila() }) });
    assert.equal(r.status, 200);
    const g = await (await fetch(`http://127.0.0.1:${port}/api/rangos.php?temporada=${T}`)).json();
    assert.equal(g.filas.length, 1);
    await fetch(`http://127.0.0.1:${port}/prueba/api/rangos.php?temporada=${T}`);
    assert.ok(existsSync(join(home, 'trinchera-rangos.sqlite')), 'la de la raíz, fuera de public_html');
    assert.ok(existsSync(join(home, 'trinchera-rangos-prueba.sqlite')), 'la de prueba, aparte');
    assert.ok(existsSync(join(home, 'trinchera-rangos.sal')));
    assert.ok(!existsSync(join(web, 'trinchera-rangos.sqlite')), 'nada dentro de la web');
    const p = await (await fetch(`http://127.0.0.1:${port}/prueba/api/rangos.php?temporada=${T}`)).json();
    assert.equal(p.filas.length, 0, 'prueba no ve las filas de la raíz');
    // …/web/api/ es la copia publicada de producción: misma base de datos que la raíz
    const w = await (await fetch(`http://127.0.0.1:${port}/web/api/rangos.php?temporada=${T}`)).json();
    assert.equal(w.filas.length, 1, 'web/api ve las filas de la raíz');
    assert.ok(!existsSync(join(home, 'trinchera-rangos-web.sqlite')), 'sin base de datos aparte para web/');
    // …y la misma sal: el secreto con el que se creó la fila en la raíz vale en web/api
    await wait(2100);
    const rw = await fetch(`http://127.0.0.1:${port}/web/api/rangos.php`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...yo, fila: fila({ nombre: 'Desde web' }) }) });
    assert.equal(rw.status, 200, await rw.clone().text());
    const tras = await (await fetch(`http://127.0.0.1:${port}/api/rangos.php?temporada=${T}`)).json();
    assert.equal(tras.filas[0].nombre, 'Desde web', 'y la raíz ve lo escrito desde web/api');
  } finally {
    srv.kill();
    rmSync(home, { recursive: true, force: true });
  }
});
