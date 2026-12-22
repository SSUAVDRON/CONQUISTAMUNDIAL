// Tests de la API de rangos en PHP (api/rangos.php) con `php -S` y SQLite.
// Si no hay PHP en la máquina, se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyAiResult, ensureSeason, newRank } from '../src/rangos.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") ? 1 : 0;']).stdout?.toString() === '1';
const PORT = 18000 + Math.floor(Math.random() * 1000);
const URL = `http://127.0.0.1:${PORT}/api/rangos.php`;
// La temporada de ahora, como la calcula el servidor (dos meses, en UTC)
const AHORA = new Date();
/** Con cuánto entra como mucho una fila nueva: lo que da ganar las cinco de la colocación. */
const ENTRADA = 950;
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
  assert.equal((await post({ id, secreto, fila: fila({ puntos: 900, partidas: 10 }) })).status, 200);
  await wait(2100); // una escritura cada 8 s por jugador (2 s en pruebas)
  assert.equal((await post({ id, secreto: hex(64), fila: fila({ puntos: 920, partidas: 11 }) })).status, 403, 'otro secreto');
  await wait(2100);
  // Mil PL en una partida, y sin el tiempo de jugarla: se queda en lo que tenía
  const r = await post({ id, secreto, fila: fila({ puntos: 2000, partidas: 11 }) });
  const b = await r.json();
  assert.deepEqual([r.status, b.puntos, b.recortado], [200, 900, true]);
  // Con el tiempo de una partida, lo más que da una: 50
  sql(`UPDATE rangos SET actualizado = actualizado - 3600 WHERE id = '${id}'`);
  listo(id);
  const b2 = await (await post({ id, secreto, fila: fila({ puntos: 2000, partidas: 12 }) })).json();
  assert.deepEqual([b2.puntos, b2.recortado], [950, true]);
  listo(id);
  // Lo que cuadra entra tal cual
  sql(`UPDATE rangos SET actualizado = actualizado - 3600 WHERE id = '${id}'`);
  const b3 = await (await post({ id, secreto, fila: fila({ puntos: 985, partidas: 13 }) })).json();
  assert.deepEqual([b3.ok, b3.puntos, b3.recortado], [true, undefined, undefined]);
  // Bajar sin haber jugado, o tener menos partidas que antes, no cuadra
  listo(id);
  assert.equal((await post({ id, secreto, fila: fila({ puntos: 800, partidas: 13 }) })).status, 422);
  listo(id);
  assert.equal((await post({ id, secreto, fila: fila({ puntos: 985, partidas: 5 }) })).status, 422);
  const g = await (await fetch(`${URL}?temporada=${T}`)).json();
  assert.ok(g.filas.some((f) => f.puntos === 985));
});

test('límite de escrituras y datos no válidos', { skip: !hasPhp && 'sin PHP' }, async () => {
  const id = hex(32);
  const secreto = hex(64);
  assert.equal((await post({ id, secreto, fila: fila() })).status, 200);
  assert.equal((await post({ id, secreto, fila: fila() })).status, 429, 'dos seguidas');
  assert.equal((await post({ id: 'x', secreto, fila: fila() })).status, 400);
  assert.equal((await post({ id: hex(32), secreto, fila: fila({ temporada: '2026-9' }) })).status, 400);
  assert.equal((await post({ id: hex(32), secreto, fila: fila({ temporada: `${AHORA.getUTCFullYear() - 1}-3` }) })).status, 400, 'una temporada que no es la de ahora');
  // Una fila nueva con un rango imposible: entra con lo más que da la colocación, diga las partidas que diga
  const alto = await (await post({ id: hex(32), secreto: hex(64), fila: fila({ puntos: 4999, partidas: 500 }) })).json();
  assert.deepEqual([alto.puntos, alto.recortado], [ENTRADA, true], 'decir que llevas 500 partidas no da para más');
  const cero = await (await post({ id: hex(32), secreto: hex(64), fila: fila({ puntos: 4999, partidas: 0 }) })).json();
  assert.deepEqual([cero.puntos, cero.recortado], [ENTRADA, true]);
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
  // Sin colocar no se tienen puntos; al colocarse, lo más que da la colocación y una partida
  assert.equal(await guardados({ colocado: false, puntos: 0, partidas: 4 }), 0);
  pasaUnaHora();
  assert.equal(await guardados({ puntos: 4300, partidas: 5 }), ENTRADA + 50, 'la colocación no es un ascensor');
  // Decir otra vez que no se está colocado, y que ya sí, no vuelve a subir
  await guardados({ colocado: false, puntos: ENTRADA + 50, partidas: 5 });
  assert.equal(await guardados({ puntos: 4300, partidas: 5 }), ENTRADA + 50, 'colocarse dos veces en la misma temporada');
  // Cinco partidas de golpe, sin que haya pasado el tiempo de jugarlas: nada
  assert.equal(await guardados({ puntos: ENTRADA + 300, partidas: 10 }), ENTRADA + 50, 'cinco partidas en un segundo');
  // …y con el tiempo pasado, sí (las cinco que faltaban por contar ya no: se contaron arriba)
  pasaUnaHora();
  assert.equal(await guardados({ puntos: ENTRADA + 300, partidas: 15 }), ENTRADA + 300);
  // Una hora da para seis partidas de diez minutos (en pruebas), no para veinte
  pasaUnaHora();
  assert.equal(await guardados({ puntos: 4000, partidas: 35 }), ENTRADA + 300 + 6 * 50);
  const antes = ENTRADA + 600;
  // Cambio de temporada: no es la ocasión de ponerse lo que uno quiera…
  sql(`UPDATE rangos SET temporada = '2020-1', actualizado = actualizado - 3600 WHERE id = '${id}'`);
  assert.equal(await guardados({ puntos: 4999, partidas: 0 }), antes, 'temporada nueva con 4999: se queda como estaba');
  // …sino el reinicio suave del juego: de lo de antes hacia abajo, sin colocar
  sql(`UPDATE rangos SET temporada = '2020-1', actualizado = actualizado - 3600 WHERE id = '${id}'`);
  assert.equal(await guardados({ colocado: false, puntos: 1100, partidas: 0 }), 1100);
  pasaUnaHora();
  assert.equal(await guardados({ puntos: 1400, partidas: 2 }), 1400, 'fin de la colocación corta');
  // Volver a una temporada que ya pasó no vale (era otra forma de colocarse cuantas veces se quisiera)
  sql(`UPDATE rangos SET temporada = '2999-1' WHERE id = '${id}'`);
  listo(id);
  assert.equal((await post({ id, secreto, fila: fila({ puntos: 1400, partidas: 2 }) })).status, 422);
});

test('los topes del servidor dejan pasar a quien juega de verdad (las mejores rachas posibles)', () => {
  const php = readFileSync(join(ROOT, 'api', 'rangos.php'), 'utf8');
  const cte = (n) => Number(php.match(new RegExp(`const ${n} = (\\d+);`))?.[1]);
  assert.equal(cte('ENTRADA_MAX'), ENTRADA);
  // Ganar todas desde el principio: lo que da la colocación y lo que da cada partida
  const r = newRank();
  let subida = 0;
  for (let i = 0; i < 250; i++) {
    const antes = r.puntos;
    applyAiResult(r, { place: 1, of: 91 }, { partida: `p${i}`, dur: 700, terr: 0.8 });
    if (i === 4) assert.ok(r.puntos > 0 && r.puntos <= ENTRADA, `la mejor colocación da ${r.puntos}`);
    else subida = Math.max(subida, r.puntos - antes);
  }
  assert.ok(subida > 0 && subida <= cte('PL_MAX_PARTIDA'), `una partida da hasta ${subida}`);
  // Y la colocación corta de la temporada siguiente, ganando las dos
  r.temporada = '2020-1';
  ensureSeason(r);
  const base = r.puntos;
  for (let i = 0; i < 2; i++) applyAiResult(r, { place: 1, of: 91 }, { partida: `t${i}`, dur: 700, terr: 0.8 });
  assert.ok(r.puntos > base && r.puntos - base <= cte('COLOCACION_CORTA_MAX'), `la colocación corta da ${r.puntos - base}`);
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
