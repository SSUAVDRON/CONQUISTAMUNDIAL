// Registro de las clasificatorias en línea, en el navegador (src/partidas.js,
// Competitivo C5): qué dice un informe, cómo se firma y se envía (y qué pasa
// si no hay conexión o el servidor no lo acepta), cómo se anota en el
// historial lo que el servidor sabe de cada partida, y que el final de la
// partida informa en los tres casos (acabar, retirarse y anulada).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MatchRegistry, REPORT_QUEUE, VALIDATION, noteValidation, openValidations, reportData, reportRules } from '../src/partidas.js';
import { keyId, verifyClaim } from '../src/identidad.js';
import { archiveEntry, newRank, normalizeRank, rivalsAtWithdrawal } from '../src/rangos.js';
import { VALIDATION_TEXT, historyRow } from '../src/competitivo-datos.js';
import { Telemetry, queueWaitBucket } from '../src/telemetria.js';

const lee = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const A = 'a'.repeat(16);
const B = 'b'.repeat(16);
const C = 'c'.repeat(16);
const base = (o = {}) => ({ partida: 'abcde.3.123456', temporada: '2026-6', reglas: 'doc-2.16/clasico#1x2y3z', build: '82f7c78', yo: B, rivales: [{ id: A, place: 3, alive: true }, { id: C, place: 30, alive: false }], naciones: 41, tipo: 'fin', puesto: 12, dur: 734.4, ...o });

test('el informe dice lo justo: la partida, las reglas, los jugadores por su clave, tu puesto y cómo viste a los demás', () => {
  assert.deepEqual(reportData(base()), {
    v: 1,
    partida: 'abcde.3.123456',
    temporada: '2026-6',
    cola: 'online',
    reglas: 'doc-2.16-clasico#1x2y3z',
    build: '82f7c78',
    yo: B,
    jugadores: [A, B, C],
    naciones: 41,
    tipo: 'fin',
    puesto: 12,
    rivales: [{ id: A, puesto: 3, vivo: true }, { id: C, puesto: 30, vivo: false }],
    dur: 734,
  });
  // Ni PL, ni MMR, ni nombre: eso no lo dice el navegador
  assert.doesNotMatch(JSON.stringify(reportData(base())), /mmr|puntos|delta|nombre/);
  assert.equal(reportRules('doc-2.16/clasico#abc'), 'doc-2.16-clasico#abc', 'las reglas, con los caracteres que admite el registro');
  // Retirada sin puesto conocido (cuenta como el último) y anulada (sin puestos, con su motivo)
  assert.equal(reportData(base({ tipo: 'retirada', puesto: 0 })).puesto, 0);
  const anulada = reportData(base({ tipo: 'anulada', puesto: 7, motivo: 'Se perdió la conexión con el anfitrión' }));
  assert.deepEqual([anulada.puesto, anulada.rivales.map((h) => h.puesto), anulada.motivo], [0, [0, 0], 'Se perdió la conexión con el anfitrión']);
  // Un puesto sin sentido no pasa del número de naciones
  assert.equal(reportData(base({ rivales: [{ id: A, place: Infinity, alive: false }, { id: C, place: 999, alive: false }] })).rivales.map((h) => h.puesto).join(), '0,41');
});

test('no se informa de lo que no se puede validar: un jugador sin clave firmada, sin rivales o datos que no cuadran', () => {
  for (const mal of [
    { rivales: [{ id: '', place: 3, alive: true }] },
    { rivales: [] },
    { rivales: [{ id: B, place: 3 }] },
    { rivales: [{ id: A, place: 3 }, { id: A, place: 4 }] },
    { rivales: Array.from({ length: 8 }, (_, i) => ({ id: String(i).repeat(16), place: 1 })) },
    { tipo: 'fin', puesto: 0 },
    { tipo: 'otra' },
    { naciones: 1 },
    { partida: 'con espacios' },
    { partida: '' },
    { temporada: '2026-7' },
    { yo: 'x' },
    { reglas: '' },
  ]) assert.equal(reportData(base(mal)), null, JSON.stringify(mal));
  assert.equal(reportData(), null);
});

/** Un registro de pruebas: identidad de verdad, almacén en memoria y un servidor de mentira. */
async function montar(responder, { enabled = true } = {}) {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', par.publicKey);
  const pub = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y };
  const ident = { pub, priv: par.privateKey, id: await keyId(pub) };
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const calls = [];
  const results = [];
  const retries = [];
  const reg = new MatchRegistry({
    enabled: () => enabled,
    card: () => ({ nombre: 'Aurelia', titulo: '', color: '#2f7dff', emblema: { shape: 'escudo' } }),
    onResult: (partida, resp) => results.push([partida, resp]),
    fetchFn: async (url, init) => {
      calls.push({ url, body: init && init.body ? JSON.parse(init.body) : null });
      return responder(calls.length, calls[calls.length - 1]);
    },
    storage,
    identity: async () => ident,
    ladderIdentity: () => ({ id: '1'.repeat(32), secreto: '2'.repeat(64) }),
    retry: (fn, ms) => retries.push([fn, ms]),
  });
  return { reg, ident, calls, results, retries, mem };
}
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('el informe va firmado con tu clave y con tu fila de la tabla; al aceptarlo el servidor, sale de la espera', async () => {
  const m = await montar(() => json(200, { ok: true, estado: 'pendiente', oficial: { partidas: 0 } }));
  const data = reportData(base({ yo: m.ident.id }));
  assert.equal(await m.reg.report(data), true);
  assert.equal(m.calls.length, 1);
  const { url, body } = m.calls[0];
  assert.equal(url, 'api/partidas.php');
  assert.deepEqual([body.accion, body.id, body.secreto, body.tarjeta.nombre], ['informe', '1'.repeat(32), '2'.repeat(64), 'Aurelia']);
  assert.deepEqual(JSON.parse(body.datos), data);
  assert.equal(await verifyClaim(body.datos, m.ident.pub, body.firma), true, 'la firma es de ese texto, con esa clave');
  assert.deepEqual(body.pub, { x: m.ident.pub.x, y: m.ident.pub.y });
  assert.deepEqual(m.results, [['abcde.3.123456', { ok: true, estado: 'pendiente', oficial: { partidas: 0 } }]]);
  assert.equal(m.reg.pending(), 0);
});

test('sin conexión el informe espera en el navegador y se reintenta; si el servidor pide esperar, también', async () => {
  let caido = true;
  const m = await montar(() => {
    if (caido) throw new Error('sin red');
    return json(200, { ok: true, estado: 'valida' });
  });
  await m.reg.report(reportData(base({ yo: m.ident.id })));
  assert.equal(m.reg.pending(), 1);
  assert.deepEqual(m.results, []);
  assert.equal(m.retries.length, 1, 'un reintento programado (no uno por informe)');
  assert.ok(JSON.parse(m.mem.get('trinchera.informes'))[0].firma, 'queda guardado ya firmado');
  // La misma partida otra vez no ocupa dos sitios
  await m.reg.report(reportData(base({ yo: m.ident.id })));
  assert.equal(m.reg.pending(), 1);
  caido = false;
  await m.retries[0][0]();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(m.reg.pending(), 0);
  assert.deepEqual(m.results.map(([p, r]) => [p, r.estado]), [['abcde.3.123456', 'valida']]);
  // 429: se queda y se reintenta pasado lo que diga el servidor
  const lento = await montar(() => json(429, { error: 'Demasiado seguido', espera: 90 }));
  await lento.reg.report(reportData(base({ yo: lento.ident.id })));
  assert.equal(lento.reg.pending(), 1);
  assert.equal(lento.retries[0][1], 92000);
  // Un fallo del servidor tampoco lo tira
  const roto = await montar(() => json(500, {}));
  await roto.reg.report(reportData(base({ yo: roto.ident.id })));
  assert.equal(roto.reg.pending(), 1);
});

test('lo que el servidor no acepta no se reintenta; y sin servidor (o con otra identidad) no se informa', async () => {
  const m = await montar(() => json(403, { error: 'La firma del informe no es válida.' }));
  await m.reg.report(reportData(base({ yo: m.ident.id })));
  assert.equal(m.reg.pending(), 0);
  assert.deepEqual(m.results.map(([p, r]) => [p, r.estado]), [['abcde.3.123456', 'rechazada']]);
  // Un sitio sin registro (404) no dice nada de la partida
  const sin = await montar(() => json(404, {}));
  await sin.reg.report(reportData(base({ yo: sin.ident.id })));
  assert.deepEqual([sin.reg.pending(), sin.results.length], [0, 0]);
  // En el enlace de Claude no hay servidor: ni se firma ni se guarda
  const off = await montar(() => json(200, {}), { enabled: false });
  assert.equal(await off.reg.report(reportData(base({ yo: off.ident.id }))), false);
  assert.deepEqual([off.calls.length, off.reg.pending()], [0, 0]);
  // El informe de otra clave no se firma con la mía
  const otro = await montar(() => json(200, {}));
  assert.equal(await otro.reg.report(reportData(base({ yo: B }))), false);
  assert.equal(otro.calls.length, 0);
  // Como mucho REPORT_QUEUE en espera (los más viejos se descartan)
  const lleno = await montar(() => {
    throw new Error('sin red');
  });
  for (let i = 0; i < REPORT_QUEUE + 3; i++) await lleno.reg.report(reportData(base({ yo: lleno.ident.id, partida: `abcde.${i}.999` })));
  assert.equal(lleno.reg.pending(), REPORT_QUEUE);
});

test('estado de tus partidas, tu fila oficial y la tabla en línea', async () => {
  const m = await montar((n, call) => {
    if (call.body && call.body.accion === 'estado') return json(200, { partidas: { 'abcde.3.123456': { estado: 'valida', delta: 14 } }, oficial: { puntos: 864, colocado: true } });
    return json(200, { filas: [{ id: 'f'.repeat(16), nombre: 'Bórea<b>', puntos: 99999, partidas: 9, victorias: 3, color: 'rojo', emblema: {} }] });
  });
  const st = await m.reg.states(['abcde.3.123456', 42]);
  assert.deepEqual(m.calls[0].body, { accion: 'estado', clave: m.ident.id, partidas: ['abcde.3.123456'], id: '1'.repeat(32), secreto: '2'.repeat(64) });
  assert.deepEqual(st, { partidas: { 'abcde.3.123456': { estado: 'valida', delta: 14 } }, oficial: { puntos: 864, colocado: true } });
  const t = await m.reg.board('2026-6');
  assert.equal(m.calls[1].url, 'api/partidas.php?temporada=2026-6');
  assert.equal(t.available, true);
  assert.match(t.myId, /^[0-9a-f]{16}$/);
  // Las filas de otros se limpian como las de la otra tabla
  assert.deepEqual([t.rows[0].puntos, t.rows[0].color, t.rows[0].temporada], [5000, '#888888', '2026-6']);
  const caido = await montar(() => json(503, {}));
  assert.deepEqual(await caido.reg.board('2026-6'), { available: false, rows: [], myId: null, error: '' });
  assert.equal(await caido.reg.states([]), null);
  // Borrar la cuenta: se pide quitar tu fila oficial y se vacía la espera
  const b = await montar(() => json(200, { ok: true, borrada: true }));
  assert.equal(await b.reg.remove(), true);
  assert.deepEqual(b.calls[0].body, { accion: 'borrar', id: '1'.repeat(32), secreto: '2'.repeat(64) });
});

test('lo que el servidor sabe de cada partida se anota en el historial, y se enseña sin confundirlo con los PL', () => {
  const r = newRank(new Date(2026, 10, 15), 'online');
  r.historial = [
    { fecha: 3, puntos: 900, delta: 14, tipo: 'sala', partida: 'p.3.1', rivales: 1, puesto: 2, de: 41, desglose: [['humanos', 14]] },
    { fecha: 2, puntos: 886, delta: -9, tipo: 'sala', partida: 'p.2.1', rivales: 1, puesto: 30, de: 41, desglose: [['humanos', -9]] },
    { fecha: 1, puntos: 895, delta: 0, tipo: 'sala', partida: 'p.1.1', anulada: true, motivo: 'Se perdió al anfitrión' },
  ];
  assert.equal(noteValidation(r, 'p.3.1', 'pendiente'), true);
  assert.equal(noteValidation(r, 'p.3.1', 'pendiente'), false, 'sin cambios no hay nada que guardar');
  assert.equal(noteValidation(r, 'p.2.1', 'disputa'), true);
  assert.equal(noteValidation(r, 'p.1.1', 'anulada'), true);
  assert.equal(noteValidation(r, 'no.esta.1', 'valida'), false);
  assert.equal(noteValidation(r, 'p.3.1', 'inventado'), false);
  assert.deepEqual(r.historial.map((h) => h.val), ['p', 'd', 'a']);
  assert.deepEqual(openValidations(r), ['p.3.1', 'p.2.1'], 'las que aún pueden cambiar');
  assert.equal(noteValidation(r, 'p.3.1', 'valida'), true);
  assert.deepEqual(openValidations(r), ['p.2.1']);
  // En la fila: los PL son los de tu rango; la validación va aparte
  const fila = historyRow(r.historial[0]);
  assert.deepEqual([fila.delta, fila.validez.texto, fila.validez.clase], ['+14 PL', 'Resultado validado', 'valida']);
  assert.equal(historyRow(r.historial[1]).validez.texto, 'En disputa');
  assert.equal(historyRow(r.historial[2]).validez, null, 'una anulada ya dice que no cuenta');
  assert.equal(historyRow({ ...r.historial[0], tipo: 'ia' }).validez, null, 'contra la IA no hay nada que confirmar');
  assert.equal(historyRow({ ...r.historial[0], val: undefined }).validez, null, 'las de antes de C5, sin estado');
  for (const k of ['p', 'v', 'd', 's', 'r']) assert.ok(VALIDATION_TEXT[k].texto && VALIDATION_TEXT[k].titulo && VALIDATION_TEXT[k].clase, k);
  assert.deepEqual(Object.keys(VALIDATION).sort(), ['anulada', 'disputa', 'pendiente', 'rechazada', 'sinefecto', 'valida']);
  // Se conserva al resumir la partida y al limpiar el perfil
  assert.equal(archiveEntry(r.historial[0], '2026-6').val, 'v');
  assert.equal(normalizeRank(JSON.parse(JSON.stringify(r)), 'online').historial[0].val, 'v');
  const html = lee('src/home.js');
  assert.match(html, /row\.validez \? el\('small', \{ class: `cp-val \$\{row\.validez\.clase\}`, text: row\.validez\.texto \}\) : null/);
  assert.match(lee('css/estilo.css'), /\.cp-res \.cp-val\.valida \{ color:/);
});

test('la partida a medias guarda las reglas de la sala y la clave de cada rival, para informar si se cierra la página', () => {
  const guardados = rivalsAtWithdrawal([{ mmr: 1180, place: 3, alive: true, id: A }, { mmr: 990, place: 30, alive: false, id: C }, { mmr: 1000, place: 5, alive: true, id: '' }], 12);
  assert.deepEqual(guardados, [{ mmr: 1180, place: 3, id: A, vivo: 1 }, { mmr: 990, place: 30, id: C }, { mmr: 1000, place: 5 }]);
  const r = normalizeRank({ ...newRank(new Date(2026, 10, 15), 'online'), pendiente: { tipo: 'sala', inicio: 1, partida: 'abcde.3.1', reglas: 'doc-2.16-clasico#abc', puesto: 12, de: 41, rivales: [...guardados, { mmr: 1000, place: 2, id: '<script>', vivo: 1 }] } }, 'online');
  assert.equal(r.pendiente.reglas, 'doc-2.16-clasico#abc');
  assert.deepEqual(r.pendiente.rivales, [{ mmr: 1180, place: 3, id: A, vivo: 1 }, { mmr: 990, place: 30, id: C }, { mmr: 1000, place: 5 }, { mmr: 1000, place: 2 }], 'una clave que no lo es no se guarda');
  assert.equal('reglas' in normalizeRank({ ...newRank(), pendiente: { tipo: 'ia', partida: 'ia.1.x' } }).pendiente, false);
});

test('el final de una sala clasificatoria informa al servidor: al acabar, al retirarte y si se anula', () => {
  const main = lee('src/main.js');
  // La clave firmada de cada jugador y las reglas de la sala se guardan al empezar
  assert.match(main, /if \(v\) state\.rankedIds\.set\(p\.peer, v\.id\);/);
  assert.match(main, /state\.rankedRules = reportRules\(roomRuleset\(payload\.settings\.rules\)\);/);
  assert.match(main, /pendiente = \{ tipo: 'sala', inicio: Date\.now\(\), partida: state\.rankedMatch, reglas: state\.rankedRules \};/);
  const i = main.indexOf('function applyRanked(result) {');
  const cuerpo = main.slice(i, main.indexOf('\n}\n', i));
  // Anulada (se perdió al anfitrión o se desincronizó): sin puestos, con su motivo
  assert.match(cuerpo, /if \(out && state\.ranked === 'sala'\) reportRanked\(\{ partida, reglas, tipo: 'anulada',/);
  // Acabar o retirarse: tu puesto y cómo viste a los demás; al final de la partida nadie «sigue en pie»
  assert.match(cuerpo, /alive: h\.alive && !ended/);
  assert.match(cuerpo, /reportRanked\(\{ partida, reglas, tipo: frozen \|\| leaving \? 'retirada' : 'fin', puesto: place \? place\.place : 0, naciones, seen, dur: facts\.dur \|\| 0 \}\);/);
  // Solo si el resultado se aplicó aquí (un final repetido no informa dos veces)
  assert.ok(cuerpo.indexOf('if (out) {') < cuerpo.indexOf("tipo: frozen || leaving ? 'retirada' : 'fin'"));
  // La que quedó a medias al cerrar la página, también (como retirada)
  assert.match(main, /if \(out && tipo === 'sala'\) reportRanked\(\{ partida, reglas: r\.pendiente\.reglas \|\| '', tipo: 'retirada',/);
  // El informe no lleva PL ni MMR: reportData no los admite
  const j = main.indexOf('function reportRanked(');
  assert.equal(/mmr|puntos:|delta/.test(main.slice(j, main.indexOf('\n}\n', j)).replace('profile.rangoOnline.temporada', '')), false);
  // Solo en la web del juego; y al borrar la cuenta se quita tu fila oficial
  assert.match(main, /enabled: \(\) => Ladder\.webAvailable\(\),/);
  assert.match(main, /ladder\.remove\(\)\.catch\(\(\) => \{\}\);\s*registry\.remove\(\)\.catch\(\(\) => \{\}\);/);
  // Lo que diga el servidor se anota en el historial y se repinta la tabla
  assert.match(main, /if \(noteValidation\(profile\.rangoOnline, partida, resp\.estado\)\) saveProfile\(profile\);/);
});

test('estadísticas anónimas de la cola: cuánto se espera y cómo acaba la búsqueda (solo el tramo, y solo si están encendidas)', () => {
  assert.deepEqual([0, 14.9, 15, 29, 30, 59, 60, 119, 120, 900].map(queueWaitBucket), ['0-15', '0-15', '15-30', '15-30', '30-60', '30-60', '60-120', '60-120', '120+', '120+']);
  const enviados = [];
  let on = true;
  const t = new Telemetry({ enabled: () => on, fetchFn: async (url, init) => (enviados.push(JSON.parse(init.body)), { ok: true }) });
  t.count('cola_espera', '15-30');
  assert.deepEqual(enviados, [{ accion: 'contar', eventos: [{ e: 'cola_espera', v: '15-30' }] }]);
  on = false;
  t.count('cola_cancela', '0-15');
  assert.equal(enviados.length, 1, 'con las estadísticas apagadas no sale nada');
  const main = lee('src/main.js');
  assert.match(main, /telemetry\.count\('cola_cancela', queueWaitBucket\(/);
  assert.match(main, /const found = \(\) => telemetry\.count\('cola_espera', queueWaitBucket\(/);
  assert.match(main, /telemetry\.count\('cola_fin', 'sin_rivales'\);/);
  assert.match(main, /telemetry\.count\('anulada', state\.rankedVoidDesync \? 'desinc' : 'anfitrion'\);/);
  // El servidor solo cuenta lo que tiene en su lista
  const php = lee('api/telemetria.php');
  assert.match(php, /const TRAMOS_COLA = \['0-15', '15-30', '30-60', '60-120', '120\+'\];/);
  for (const e of ["'cola_espera' => TRAMOS_COLA", "'cola_cancela' => TRAMOS_COLA", "'cola_fin' => ['sin_rivales']", "'anulada' => ['anfitrion', 'desinc']"]) assert.ok(php.includes(e), e);
});
