// Tests del registro de partidas en línea (api/partidas.php, Competitivo C5)
// con `php -S` y SQLite: informes firmados, una sola vez por jugador y
// partida, validación cruzada, tabla oficial calculada en el servidor y
// paridad de la fórmula de PHP con la del juego. Si no hay PHP, se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keyId, signClaim } from '../src/identidad.js';
import { applyRoomResult, ensureSeason, newRank } from '../src/rangos.js';
import { MatchRegistry, reportData } from '../src/partidas.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") && extension_loaded("openssl") ? 1 : 0;']).stdout?.toString() === '1';
const skip = !hasPhp && 'sin PHP';
const PORT = 19000 + Math.floor(Math.random() * 900);
const URL = `http://127.0.0.1:${PORT}/api/partidas.php`;
const AHORA = new Date();
const T = `${AHORA.getUTCFullYear()}-${Math.floor(AHORA.getUTCMonth() / 2) + 1}`;
let server;
let dir;
let db;

/** Una consulta a la base de datos por detrás → filas. */
const leer = (q) => {
  const r = spawnSync('php', ['-r', `$p = new PDO('sqlite:${db}'); $p->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION); echo json_encode($p->query($argv[1])->fetchAll(PDO::FETCH_ASSOC));`, q]);
  assert.equal(r.status, 0, r.stderr?.toString());
  return JSON.parse(r.stdout.toString());
};

const arrancar = async (port, env) => {
  const srv = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', ROOT], { env: { ...process.env, TRINCHERA_SAL: 'x', ...env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/api/partidas.php?temporada=${T}`);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  return srv;
};

before(async () => {
  if (!hasPhp) return;
  dir = mkdtempSync(join(tmpdir(), 'partidas-'));
  db = join(dir, 'p.db');
  // (-1: sin espera entre dos partidas de una fila; la espera tiene su prueba)
  server = await arrancar(PORT, { TRINCHERA_DSN: `sqlite:${db}`, TRINCHERA_SEG_INFORME: '-1' });
});

after(() => {
  server?.kill();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const hex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
let serie = 0;
const partidaId = () => `SALA${(serie++).toString(36).toUpperCase()}.1.${Math.floor(Math.random() * 1e9)}`;

/** Un jugador: su par de claves (como src/identidad.js), su clave corta y su fila de la tabla. */
async function jugador(nombre = 'Jugador') {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', par.publicKey);
  const pub = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y };
  return { nombre, pub, priv: par.privateKey, clave: await keyId(pub), id: hex(32), secreto: hex(64) };
}

/** El texto que se firma: lo que este jugador dice de la partida. */
function datos(yo, partida, todos, { tipo = 'fin', puesto, vista, naciones = 41, reglas = 'clasico#abc', temporada = T, dur = 600, motivo } = {}) {
  return JSON.stringify({
    v: 1,
    partida,
    temporada,
    cola: 'online',
    reglas,
    build: 'abc1234',
    yo: yo.clave,
    jugadores: todos.map((j) => j.clave).sort(),
    naciones,
    tipo,
    puesto,
    rivales: todos.filter((j) => j !== yo).map((j) => ({ id: j.clave, puesto: vista.get(j)[0], vivo: !!vista.get(j)[1] })),
    dur,
    ...(motivo ? { motivo } : {}),
  });
}

async function enviar(yo, texto, { url = URL, firma = null, cuerpo = {} } = {}) {
  const f = firma || (await signClaim(texto, { pub: yo.pub, priv: yo.priv }));
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'informe', id: yo.id, secreto: yo.secreto, pub: { x: yo.pub.x, y: yo.pub.y }, firma: f.sig, datos: texto, tarjeta: { nombre: yo.nombre, titulo: '', color: '#2f7dff', emblema: { shape: 'escudo', symbol: 'estrella', bg: '#2f7dff', fg: '#ffffff' } }, ...cuerpo }) });
  return { status: r.status, body: await r.json() };
}

/** Informa de una partida: `puestos` = Map(jugador → [puesto, tipo]); cada uno ve los puestos finales de los demás. */
async function jugar(puestos, { partida = partidaId(), naciones = 41, orden = [...puestos.keys()] } = {}) {
  const todos = [...puestos.keys()];
  const out = new Map();
  for (const yo of orden) {
    const [puesto, tipo = 'fin'] = puestos.get(yo);
    const vista = new Map(todos.filter((j) => j !== yo).map((j) => [j, [puestos.get(j)[0], false]]));
    out.set(yo, await enviar(yo, datos(yo, partida, todos, { tipo, puesto, vista, naciones })));
  }
  return { partida, out };
}

const fila = (j) => leer(`SELECT * FROM rangos_online WHERE id = '${j.id}'`)[0];
const tabla = async () => (await (await fetch(`${URL}?temporada=${T}`)).json()).filas;

test('un informe solo queda pendiente; el del otro participante lo confirma y la tabla la calcula el servidor', { skip }, async () => {
  const a = await jugador('Aurelia');
  const b = await jugador('Bruno');
  const partida = partidaId();
  // Bruno cae el 30.º con Aurelia aún en pie; Aurelia gana después
  const r1 = await enviar(b, datos(b, partida, [a, b], { puesto: 30, vista: new Map([[a, [3, true]]]) }));
  assert.equal(r1.status, 200, JSON.stringify(r1.body));
  assert.equal(r1.body.estado, 'pendiente');
  assert.equal(r1.body.oficial.partidas, 0, 'sin confirmar, la fila oficial no se mueve');
  assert.equal(leer(`SELECT estado FROM partidas WHERE id = '${partida}'`)[0].estado, 'pendiente');
  const r2 = await enviar(a, datos(a, partida, [a, b], { puesto: 1, vista: new Map([[b, [30, false]]]) }));
  assert.equal(r2.body.estado, 'valida');
  assert.deepEqual([r2.body.oficial.partidas, r2.body.oficial.victorias, r2.body.oficial.colocacion], [1, 1, 1]);
  // La de Bruno se confirmó a la vez (sin que él vuelva a enviar nada)
  const fb = fila(b);
  assert.deepEqual([Number(fb.partidas), Number(fb.victorias), Number(fb.colocacion)], [1, 0, 1]);
  assert.ok(Number(fila(a).mmr) > 1000 && Number(fb.mmr) < 1000, 'el MMR lo mueve el servidor');
  // El registro: id, temporada, cola, reglas, compilación, jugadores, MMR inicial y estado
  const reg = leer(`SELECT * FROM partidas WHERE id = '${partida}'`)[0];
  assert.deepEqual([reg.temporada, reg.cola, reg.reglas, reg.build, reg.estado], [T, 'online', 'clasico#abc', 'abc1234', 'valida']);
  assert.deepEqual(JSON.parse(reg.jugadores), [a.clave, b.clave].sort());
  assert.deepEqual(JSON.parse(reg.mmr), { [a.clave]: 1000, [b.clave]: 1000 });
  assert.ok(Number(reg.cerrada) > 0, 'con todos los informes, la partida queda cerrada');
  // En colocación no se sale en la tabla
  assert.deepEqual(await tabla(), []);
});

test('un reenvío no duplica nada: ni antes ni después de validarse', { skip }, async () => {
  const a = await jugador();
  const b = await jugador();
  const partida = partidaId();
  const texto = datos(b, partida, [a, b], { puesto: 20, vista: new Map([[a, [2, true]]]) });
  await enviar(b, texto);
  const otra = await enviar(b, texto);
  assert.deepEqual([otra.status, otra.body.repetido, otra.body.estado], [200, true, 'pendiente']);
  // Tampoco con otro resultado para la misma partida: vale el primero
  const cambiado = await enviar(b, datos(b, partida, [a, b], { puesto: 2, vista: new Map([[a, [3, true]]]) }));
  assert.deepEqual([cambiado.body.repetido, cambiado.body.estado], [true, 'pendiente']);
  assert.equal(leer(`SELECT puesto FROM partidas_informes WHERE partida = '${partida}' AND jugador = '${b.clave}'`)[0].puesto, 20);
  const ta = datos(a, partida, [a, b], { puesto: 1, vista: new Map([[b, [20, false]]]) });
  assert.equal((await enviar(a, ta)).body.estado, 'valida');
  for (let i = 0; i < 3; i++) {
    const r = await enviar(a, ta);
    assert.deepEqual([r.body.repetido, r.body.estado, r.body.oficial.partidas, r.body.oficial.victorias], [true, 'valida', 1, 1]);
    assert.equal((await enviar(b, texto)).body.oficial.partidas, 1);
  }
  assert.equal(leer(`SELECT COUNT(*) AS n FROM partidas_informes WHERE partida = '${partida}'`)[0].n, 2);
});

test('cliente manipulado: sin firma buena, firmando por otro o sin ser de la partida no se guarda nada', { skip }, async () => {
  const a = await jugador();
  const b = await jugador();
  const intruso = await jugador();
  const partida = partidaId();
  const texto = datos(a, partida, [a, b], { puesto: 1, vista: new Map([[b, [9, false]]]) });
  const firma = await signClaim(texto, { pub: a.pub, priv: a.priv });
  // El texto cambiado después de firmar
  assert.equal((await enviar(a, texto.replace('"puesto":1', '"puesto":2'), { firma })).status, 403);
  // La firma de otro sobre mi informe
  assert.equal((await enviar(a, texto, { firma: await signClaim(texto, { pub: intruso.pub, priv: intruso.priv }) })).status, 403);
  // Firmado de verdad, pero en nombre de otro jugador («yo» no es quien firma)
  assert.equal((await enviar(intruso, texto)).status, 400);
  // Alguien que no está entre los jugadores
  const fuera = JSON.stringify({ ...JSON.parse(texto), yo: intruso.clave });
  assert.equal((await enviar(intruso, fuera)).status, 400);
  // La misma clave escrita de otra forma (base64 no canónico) no es otra identidad
  const x = a.pub.x.slice(0, -1) + String.fromCharCode(a.pub.x.charCodeAt(a.pub.x.length - 1) + 1);
  const raro = await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'informe', id: a.id, secreto: a.secreto, pub: { x, y: a.pub.y }, firma: firma.sig, datos: texto }) });
  assert.equal(raro.status, 403);
  // Datos que no cuadran: puestos fuera del mapa, jugadores repetidos o sin ordenar, otra cola
  const base = JSON.parse(texto);
  for (const mal of [{ puesto: 99 }, { puesto: 0 }, { jugadores: [a.clave, a.clave] }, { jugadores: [a.clave, b.clave].sort().reverse() }, { cola: 'ia' }, { naciones: 1 }, { rivales: [] }, { v: 2 }, { temporada: '2020-1' }]) {
    const r = await enviar(a, JSON.stringify({ ...base, ...mal }));
    assert.equal(r.status, 400, JSON.stringify(mal));
  }
  assert.equal(leer(`SELECT COUNT(*) AS n FROM partidas_informes WHERE partida = '${partida}'`)[0].n, 0);
  // La fila de otra persona no se puede usar (su secreto no es el mío)
  assert.equal((await enviar(a, texto)).status, 200);
  const p2 = partidaId();
  const robo = await enviar(intruso, datos(intruso, p2, [intruso, b], { puesto: 1, vista: new Map([[b, [9, false]]]) }), { cuerpo: { id: a.id } });
  assert.equal(robo.status, 403);
});

test('dos informes que se contradicen quedan en disputa y no mueven la tabla de ninguno', { skip }, async () => {
  const a = await jugador();
  const b = await jugador();
  const partida = partidaId();
  // Los dos dicen haber ganado
  const r1 = await enviar(a, datos(a, partida, [a, b], { puesto: 1, vista: new Map([[b, [2, false]]]) }));
  const r2 = await enviar(b, datos(b, partida, [a, b], { puesto: 1, vista: new Map([[a, [2, false]]]) }));
  assert.equal(r1.body.estado, 'pendiente');
  assert.equal(r2.body.estado, 'disputa');
  assert.equal(leer(`SELECT estado FROM partidas WHERE id = '${partida}'`)[0].estado, 'disputa');
  for (const j of [a, b]) assert.deepEqual([Number(fila(j).partidas), Number(fila(j).disputas), Number(fila(j).mmr)], [0, 1, 1000]);
  const est = await (await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'estado', clave: a.clave, partidas: [partida, 'no.existe.1'] }) })).json();
  assert.deepEqual(est.partidas, { [partida]: { estado: 'disputa' } });
});

test('con tres jugadores, quien miente queda en disputa y los otros dos se confirman', { skip }, async () => {
  const [a, b, c] = [await jugador(), await jugador(), await jugador()];
  const partida = partidaId();
  const todos = [a, b, c];
  // De verdad: a 1.º, b 12.º, c 30.º. c dice que ganó
  await enviar(c, datos(c, partida, todos, { puesto: 1, vista: new Map([[a, [2, false]], [b, [12, false]]]) }));
  await enviar(b, datos(b, partida, todos, { puesto: 12, vista: new Map([[a, [1, true]], [c, [30, false]]]) }));
  const ra = await enviar(a, datos(a, partida, todos, { puesto: 1, vista: new Map([[b, [12, false]], [c, [30, false]]]) }));
  assert.equal(ra.body.estado, 'valida');
  const est = Object.fromEntries(leer(`SELECT jugador, validado FROM partidas_informes WHERE partida = '${partida}'`).map((i) => [i.jugador, Number(i.validado)]));
  assert.deepEqual([est[a.clave], est[b.clave], est[c.clave]], [1, 1, 2]);
  assert.deepEqual([Number(fila(a).victorias), Number(fila(b).partidas), Number(fila(c).partidas)], [1, 1, 0]);
});

test('versión incompatible: informes con otras reglas no se cruzan y ninguno cuenta', { skip }, async () => {
  const a = await jugador();
  const b = await jugador();
  const partida = partidaId();
  const r1 = await enviar(a, datos(a, partida, [a, b], { puesto: 1, vista: new Map([[b, [9, false]]]), reglas: 'clasico#abc' }));
  const r2 = await enviar(b, datos(b, partida, [a, b], { puesto: 9, vista: new Map([[a, [1, false]]]), reglas: 'clasico#zzz' }));
  assert.deepEqual([r1.body.estado, r2.body.estado], ['pendiente', 'pendiente']);
  assert.equal(leer(`SELECT COUNT(*) AS n FROM partidas WHERE id = '${partida}'`)[0].n, 2, 'cada versión, su registro');
  for (const j of [a, b]) assert.equal(Number(fila(j).partidas), 0);
});

test('anulada para todos (se perdió al anfitrión): queda anulada y no cuenta', { skip }, async () => {
  const a = await jugador();
  const b = await jugador();
  const partida = partidaId();
  const v = (otro) => new Map([[otro, [0, true]]]);
  await enviar(a, datos(a, partida, [a, b], { tipo: 'anulada', puesto: 0, vista: v(b), motivo: 'Se perdió la conexión con el anfitrión' }));
  const r = await enviar(b, datos(b, partida, [a, b], { tipo: 'anulada', puesto: 0, vista: v(a), motivo: 'Se perdió la conexión con el anfitrión' }));
  assert.equal(r.body.estado, 'anulada');
  const reg = leer(`SELECT estado FROM partidas WHERE id = '${partida}'`)[0];
  assert.equal(reg.estado, 'anulada');
  assert.equal(leer(`SELECT motivo FROM partidas_informes WHERE partida = '${partida}' AND jugador = '${a.clave}'`)[0].motivo, 'Se perdió la conexión con el anfitrión');
  for (const j of [a, b]) assert.equal(Number(fila(j).partidas), 0);
  // Anulada solo para uno (se desincronizó): no confirma a los demás ni cuenta para él
  const c = await jugador();
  const p2 = partidaId();
  await enviar(c, datos(c, p2, [a, b, c], { tipo: 'anulada', puesto: 0, vista: new Map([[a, [0, true]], [b, [0, true]]]), motivo: 'Tu partida se desincronizó' }));
  const rb = await enviar(b, datos(b, p2, [a, b, c], { puesto: 20, vista: new Map([[a, [2, true]], [c, [5, true]]]) }));
  assert.equal(rb.body.estado, 'pendiente', 'un informe anulado no confirma a nadie');
  const ra = await enviar(a, datos(a, p2, [a, b, c], { puesto: 1, vista: new Map([[b, [20, false]], [c, [8, false]]]) }));
  assert.equal(ra.body.estado, 'valida');
  assert.deepEqual([Number(fila(a).partidas), Number(fila(b).partidas), Number(fila(c).partidas)], [1, 1, 0]);
});

test('retirarse: cuenta el puesto en que te vas, aunque tu nación siga en el mapa; decir uno mejor no cuela', { skip }, async () => {
  const a = await jugador();
  const b = await jugador();
  // b se va cuando quedaría el 20.º; su nación aguanta hasta el 12.º a ojos de a
  const p1 = partidaId();
  await enviar(b, datos(b, p1, [a, b], { tipo: 'retirada', puesto: 20, vista: new Map([[a, [19, true]]]) }));
  const r = await enviar(a, datos(a, p1, [a, b], { puesto: 1, vista: new Map([[b, [12, false]]]) }));
  assert.equal(r.body.estado, 'valida');
  assert.deepEqual([Number(fila(b).partidas), Number(fila(b).victorias)], [1, 0]);
  // b dice que se fue el 2.º, pero a vio caer su nación la 30.ª
  const p2 = partidaId();
  await enviar(b, datos(b, p2, [a, b], { tipo: 'retirada', puesto: 2, vista: new Map([[a, [1, true]]]) }));
  const r2 = await enviar(a, datos(a, p2, [a, b], { puesto: 1, vista: new Map([[b, [30, false]]]) }));
  assert.equal(r2.body.estado, 'disputa');
  assert.equal(Number(fila(b).partidas), 1);
  // Quien acaba cuando el otro seguía en pie no puede haber quedado por delante de él
  const p3 = partidaId();
  await enviar(b, datos(b, p3, [a, b], { puesto: 3, vista: new Map([[a, [5, true]]]) }));
  const r3 = await enviar(a, datos(a, p3, [a, b], { puesto: 5, vista: new Map([[b, [3, false]]]) }));
  assert.equal(r3.body.estado, 'disputa');
});

test('la tabla oficial sale de la fórmula del servidor, igual que la del juego con los mismos datos', { skip }, async () => {
  const a = await jugador('Ganadora');
  const b = await jugador('Rival');
  // El espejo, con el juego: cada uno frente al MMR que el servidor tenía del otro al registrarse la partida
  const ja = newRank(new Date(), 'online');
  const jb = newRank(new Date(), 'online');
  // (seis partidas: las que cuentan en un día contra un mismo rival)
  const puestos = [[1, 30], [1, 12], [8, 2], [1, 40], [1, 22], [3, 1]];
  for (const [pa, pb] of puestos) {
    const antes = [ja.mmr, jb.mmr];
    const { out } = await jugar(new Map([[a, [pa]], [b, [pb]]]));
    assert.equal(out.get(b).body.estado, 'valida', JSON.stringify(out.get(b).body));
    applyRoomResult(ja, { place: pa, of: 41 }, [{ mmr: Math.round(antes[1] * 1000) / 1000, place: pb }]);
    applyRoomResult(jb, { place: pb, of: 41 }, [{ mmr: Math.round(antes[0] * 1000) / 1000, place: pa }]);
    for (const [j, espejo] of [[a, ja], [b, jb]]) {
      const f = fila(j);
      assert.deepEqual([Number(f.puntos), Number(f.colocacion), Number(f.escudo), Number(f.partidas), Number(f.victorias), Number(f.mejor)], [espejo.puntos, espejo.colocacion, espejo.escudo, espejo.partidas, espejo.victorias, espejo.mejor]);
      assert.ok(Math.abs(Number(f.mmr) - espejo.mmr) < 1e-6);
    }
  }
  // Acabada la colocación (5 partidas confirmadas), salen en la tabla, por puntos
  const t = await tabla();
  const mias = t.filter((f) => ['Ganadora', 'Rival'].includes(f.nombre));
  assert.deepEqual(mias.map((f) => f.nombre), ja.puntos >= jb.puntos ? ['Ganadora', 'Rival'] : ['Rival', 'Ganadora']);
  assert.deepEqual(mias.find((f) => f.nombre === 'Ganadora'), { id: mias.find((f) => f.nombre === 'Ganadora').id, nombre: 'Ganadora', titulo: '', color: '#2f7dff', emblema: { shape: 'escudo', symbol: 'estrella', bg: '#2f7dff', fg: '#ffffff', flag: '' }, puntos: ja.puntos, partidas: 6, victorias: ja.victorias, temporada: T });
  assert.match(mias[0].id, /^[0-9a-f]{16}$/);
  assert.ok(!JSON.stringify(t).includes(a.id) && !JSON.stringify(t).includes(a.clave), 'ni el id de la fila ni la clave salen en la tabla');
  // Lo que se le cuenta al jugador de su fila oficial (con su secreto)
  const est = await (await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'estado', clave: a.clave, partidas: [], id: a.id, secreto: a.secreto }) })).json();
  assert.deepEqual(est.oficial, { temporada: T, puntos: ja.puntos, colocacion: 5, partidas: 6, victorias: ja.victorias, mejor: ja.mejor, colocado: true });
});

test('contra un mismo rival solo cuentan unas pocas partidas al día (cesión de victorias)', { skip }, async () => {
  const a = await jugador();
  const b = await jugador();
  const c = await jugador();
  const src = readFileSync(join(ROOT, 'api', 'partidas.php'), 'utf8');
  const tope = Number(/const PAR_MAX_DIA = (\d+);/.exec(src)[1]);
  for (let i = 0; i < tope; i++) {
    const { out } = await jugar(new Map([[a, [1]], [b, [20]]]));
    assert.equal(out.get(b).body.estado, 'valida');
  }
  const { out, partida } = await jugar(new Map([[a, [1]], [b, [20]]]));
  assert.equal(out.get(b).body.estado, 'sinefecto');
  assert.equal(out.get(b).body.nota, 'repeticion');
  assert.equal(leer(`SELECT estado FROM partidas WHERE id = '${partida}'`)[0].estado, 'valida');
  assert.deepEqual([Number(fila(a).partidas), Number(fila(b).partidas)], [tope, tope], 'la séptima no mueve la tabla de ninguno');
  // Con un tercero en la sala, la partida cuenta, pero solo frente a él
  const antes = Number(fila(a).partidas);
  const tres = await jugar(new Map([[a, [1]], [b, [20]], [c, [9]]]));
  assert.equal(tres.out.get(c).body.estado, 'valida');
  assert.equal(Number(fila(a).partidas), antes + 1);
  // Las de ayer ya no cuentan para el tope
  spawnSync('php', ['-r', `$p = new PDO('sqlite:${db}'); $p->exec("UPDATE partidas_informes SET t = t - 90000 WHERE fila IN ('${a.id}', '${b.id}')");`]);
  const otra = await jugar(new Map([[a, [1]], [b, [20]]]));
  assert.equal(otra.out.get(b).body.estado, 'valida');
});

test('borrar: tu fila oficial y tus informes salen del servidor (con tu secreto)', { skip }, async () => {
  const a = await jugador();
  const b = await jugador();
  await jugar(new Map([[a, [1]], [b, [20]]]));
  const post = (cuerpo) => fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) });
  assert.equal((await post({ accion: 'borrar', id: a.id, secreto: hex(64) })).status, 403);
  const r = await (await post({ accion: 'borrar', id: a.id, secreto: a.secreto })).json();
  assert.deepEqual(r, { ok: true, borrada: true });
  assert.equal(fila(a), undefined);
  assert.equal(leer(`SELECT COUNT(*) AS n FROM partidas_informes WHERE fila = '${a.id}'`)[0].n, 0);
  assert.equal(leer(`SELECT COUNT(*) AS n FROM claves_online WHERE fila = '${a.id}'`)[0].n, 0);
  assert.equal(Number(fila(b).partidas), 1, 'lo de los demás se queda');
  assert.deepEqual(await (await post({ accion: 'borrar', id: a.id, secreto: a.secreto })).json(), { ok: true, borrada: false });
  assert.equal((await post({ accion: 'nada' })).status, 400);
  assert.equal((await fetch(`${URL}?temporada=mal`)).status, 400);
});

test('dos partidas de una misma fila no acaban con menos de dos minutos entre ellas (pero el reenvío sí pasa)', { skip }, async () => {
  const db2 = join(dir, 'espera.db');
  const port = PORT + 1;
  const srv = await arrancar(port, { TRINCHERA_DSN: `sqlite:${db2}`, TRINCHERA_SEG_INFORME: '600' });
  const url = `http://127.0.0.1:${port}/api/partidas.php`;
  try {
    const a = await jugador();
    const b = await jugador();
    const t1 = datos(a, partidaId(), [a, b], { puesto: 1, vista: new Map([[b, [9, false]]]) });
    assert.equal((await enviar(a, t1, { url })).status, 200);
    const r = await enviar(a, datos(a, partidaId(), [a, b], { puesto: 1, vista: new Map([[b, [9, false]]]) }), { url });
    assert.equal(r.status, 429);
    assert.ok(r.body.espera > 0 && r.body.espera <= 600);
    const otra = await enviar(a, t1, { url });
    assert.deepEqual([otra.status, otra.body.repetido], [200, true]);
  } finally {
    srv.kill();
  }
});

test('de punta a punta: el registro del juego (src/partidas.js) contra el servidor de verdad', { skip }, async () => {
  const montar = async (nombre) => {
    const j = await jugador(nombre);
    const dichos = [];
    const reg = new MatchRegistry({
      enabled: () => true,
      card: () => ({ nombre, titulo: 'la Prudente', color: '#c0392b', emblema: { shape: 'escudo', symbol: 'torre', bg: '#c0392b', fg: '#ffffff', flag: 'es' } }),
      onResult: (partida, resp) => dichos.push(resp),
      base: `http://127.0.0.1:${PORT}/`,
      storage: null,
      identity: async () => ({ pub: j.pub, priv: j.priv, id: j.clave }),
      ladderIdentity: () => ({ id: j.id, secreto: j.secreto }),
      retry: () => 0,
    });
    return { j, reg, dichos };
  };
  const a = await montar('Punta');
  const b = await montar('Cabo');
  let ultima = '';
  for (let i = 0; i < 5; i++) {
    const partida = `e2e${i}x.1.${1000 + i}`;
    ultima = partida;
    const comun = { partida, temporada: T, reglas: 'doc-2.16/clasico#abc', build: 'abc1234', naciones: 41, dur: 600 };
    // Cabo cae con Punta aún en pie; Punta gana y ve el puesto final de Cabo
    assert.equal(await b.reg.report(reportData({ ...comun, yo: b.j.clave, tipo: 'fin', puesto: 20 + i, rivales: [{ id: a.j.clave, place: 2, alive: true }] })), true);
    assert.equal(await a.reg.report(reportData({ ...comun, yo: a.j.clave, tipo: 'fin', puesto: 1, rivales: [{ id: b.j.clave, place: 20 + i, alive: false }] })), true);
  }
  assert.deepEqual(b.dichos.map((d) => d.estado), Array(5).fill('pendiente'));
  assert.deepEqual(a.dichos.map((d) => d.estado), Array(5).fill('valida'));
  assert.deepEqual([a.dichos[4].oficial.partidas, a.dichos[4].oficial.victorias, a.dichos[4].oficial.colocado], [5, 5, true]);
  assert.deepEqual([a.reg.pending(), b.reg.pending()], [0, 0]);
  // Cabo pregunta después: sus partidas ya están confirmadas, y tiene fila oficial
  const st = await b.reg.states([ultima, 'e2e0x.1.1000']);
  assert.deepEqual(Object.values(st.partidas).map((p) => p.estado), ['valida', 'valida']);
  assert.deepEqual([st.oficial.partidas, st.oficial.victorias, st.oficial.colocado], [5, 0, true]);
  // La tabla, como la lee el juego: con «tú» marcado por el mismo id público que en la otra tabla
  const t = await a.reg.board(T);
  const mia = t.rows.find((f) => f.id === t.myId);
  assert.deepEqual([mia.nombre, mia.titulo, mia.color, mia.emblema.symbol, mia.emblema.flag, mia.partidas, mia.victorias], ['Punta', 'la Prudente', '#c0392b', 'torre', 'es', 5, 5]);
  assert.equal(mia.puntos, st.oficial.puntos > mia.puntos ? mia.puntos : a.dichos[4].oficial.puntos);
  assert.ok(t.rows.some((f) => f.nombre === 'Cabo'));
  // Y al borrar la cuenta, fuera
  assert.equal(await a.reg.remove(), true);
  assert.equal((await a.reg.board(T)).rows.some((f) => f.nombre === 'Punta'), false);
});

/** Generador con semilla (las mismas partidas cada vez). */
function azar(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('la fórmula de PHP da lo mismo que la del juego: 300 temporadas de partidas al azar y el cambio de temporada', { skip }, () => {
  const rnd = azar(20261206);
  const casos = [];
  const esperado = [];
  for (let k = 0; k < 300; k++) {
    const r = newRank(new Date(2026, 10, 15), 'online');
    // (unos empiezan arriba o abajo, con escudo o a media colocación)
    if (k % 3 === 1) Object.assign(r, { mmr: 400 + rnd() * 2600, puntos: Math.floor(rnd() * 3200), colocacion: 5, escudo: Math.floor(rnd() * 4), partidas: 10, victorias: 3 });
    if (k % 3 === 2) Object.assign(r, { mmr: rnd() * 4000, puntos: Math.floor(rnd() * 5001), colocacion: Math.floor(rnd() * 6), partidas: 1 });
    r.mejor = r.puntos;
    const inicio = { temporada: r.temporada, mmr: r.mmr, puntos: r.puntos, colocacion: r.colocacion, escudo: r.escudo, partidas: r.partidas, victorias: r.victorias, mejor: r.mejor };
    const pasos = [];
    const estados = [];
    for (let i = 0; i < 14; i++) {
      const de = 2 + Math.floor(rnd() * 60);
      const puesto = rnd() < 0.06 ? 0 : 1 + Math.floor(rnd() * de);
      const abandono = rnd() < 0.2;
      const rivales = Array.from({ length: 1 + Math.floor(rnd() * 7) }, () => ({ mmr: Math.round(rnd() * 4000 * 1000) / 1000, puesto: rnd() < 0.1 ? 0 : 1 + Math.floor(rnd() * de) }));
      pasos.push({ puesto, de, abandono, rivales });
      const out = applyRoomResult(r, puesto ? { place: puesto, of: de } : null, rivales.map((h) => ({ mmr: h.mmr, place: h.puesto })), { abandon: abandono });
      estados.push({ mmr: r.mmr, puntos: r.puntos, colocacion: r.colocacion, escudo: r.escudo, partidas: r.partidas, victorias: r.victorias, mejor: r.mejor, delta: out.delta });
    }
    // Y al cambiar de temporada
    ensureSeason(r, new Date(2027, 0, 15));
    casos.push({ inicio, pasos });
    esperado.push({ estados, nueva: { temporada: r.temporada, mmr: r.mmr, puntos: r.puntos, colocacion: r.colocacion, escudo: r.escudo, partidas: r.partidas, victorias: r.victorias, mejor: r.mejor } });
  }
  const php = spawnSync('php', ['-r', `require $argv[1];
    $out = [];
    foreach (json_decode(stream_get_contents(STDIN), true) as $caso) {
      $r = $caso['inicio'];
      $estados = [];
      foreach ($caso['pasos'] as $p) {
        [$r, $c] = sala_resultado($r, $p['puesto'], $p['de'], $p['rivales'], $p['abandono']);
        $estados[] = $r + ['delta' => $c['delta']];
      }
      $out[] = ['estados' => $estados, 'nueva' => rango_temporada($r, '2027-1')];
    }
    echo json_encode($out);`, join(ROOT, 'api', 'partidas-formula.php')], { input: JSON.stringify(casos), maxBuffer: 64 * 1024 * 1024 });
  assert.equal(php.status, 0, php.stderr?.toString());
  const real = JSON.parse(php.stdout.toString());
  assert.equal(real.length, 300);
  let comparados = 0;
  real.forEach((caso, k) => {
    caso.estados.forEach((e, i) => {
      const j = esperado[k].estados[i];
      for (const campo of ['puntos', 'colocacion', 'escudo', 'partidas', 'victorias', 'mejor', 'delta']) assert.equal(e[campo], j[campo], `caso ${k}, partida ${i}, ${campo}`);
      assert.ok(Math.abs(e.mmr - j.mmr) < 1e-6, `caso ${k}, partida ${i}, mmr`);
      comparados++;
    });
    const n = esperado[k].nueva;
    for (const campo of ['temporada', 'puntos', 'colocacion', 'escudo', 'partidas', 'victorias', 'mejor']) assert.equal(caso.nueva[campo], n[campo], `caso ${k}, temporada nueva, ${campo}`);
    assert.ok(Math.abs(caso.nueva.mmr - n.mmr) < 1e-6);
  });
  assert.equal(comparados, 300 * 14);
});

test('las piezas internas no se sirven solas y el registro no guarda quién es nadie', () => {
  const ht = readFileSync(join(ROOT, 'api', '.htaccess'), 'utf8');
  assert.match(ht, /rangos-comun\|partidas-formula\)\\\.php/);
  const src = readFileSync(join(ROOT, 'api', 'partidas.php'), 'utf8');
  // Ni IP ni correo en las tablas del registro (la IP solo va, con sal, a los límites de uso)
  const tablas = src.slice(src.indexOf('function preparar_partidas'), src.indexOf('function purgar_partidas'));
  assert.doesNotMatch(tablas, /\bip\b|correo|email/i);
  assert.match(src, /firmante\(\$cuerpo\['pub'\] \?\? null, \$cuerpo\['firma'\] \?\? null, \$datos\)/);
  assert.match(src, /if \(\$yo === null\) responder\(403/);
});
