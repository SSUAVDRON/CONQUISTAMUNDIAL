// La conexión del multijugador, solo mientras se usa (src/red-uso.js), y la
// consulta ligera de la portada (src/esperan.js), que no se conecta a nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redAlUsarla } from '../src/red-uso.js';
import { leeEsperan, preguntaEsperan } from '../src/esperan.js';

const turno = () => new Promise((r) => setTimeout(r, 0));

/** Una red de mentira: cuenta conexiones y cierres, y se resuelve cuando se le dice. */
function banco({ enUso = () => false, espera = 60000 } = {}) {
  const b = { reloj: 0, conexiones: 0, cerradas: 0, estados: [], uso: enUso, da: null };
  b.red = redAlUsarla({
    conectar: () => {
      b.conexiones++;
      return new Promise((si, no) => {
        b.da = (kind = 'mqtt') => si(kind && { kind, close: () => b.cerradas++ });
        b.falla = () => no(new Error('sin red'));
      });
    },
    alCambiar: (t, estado) => b.estados.push(estado),
    enUso: () => b.uso(),
    espera,
    ahora: () => b.reloj,
  });
  return b;
}

test('no se conecta hasta que alguien lo pide, y todos los que lo piden comparten la misma conexión', async () => {
  const b = banco();
  assert.equal(b.red.estado(), 'reposo');
  b.red.mira();
  assert.equal(b.conexiones, 0, 'mirar no conecta');
  const uno = b.red.pide();
  const dos = b.red.pide();
  assert.equal(b.red.estado(), 'connecting');
  b.da();
  const [t1, t2] = await Promise.all([uno, dos]);
  assert.equal(b.conexiones, 1);
  assert.equal(t1, t2);
  assert.equal(await b.red.pide(), t1, 'ya conectado: la misma');
  assert.equal(b.conexiones, 1);
  assert.deepEqual(b.estados, ['connecting', 'mqtt']);
});

test('se suelta cuando lleva un minuto sin usarse, no antes ni mientras se usa', async () => {
  let usando = true;
  const b = banco({ enUso: () => usando });
  const p = b.red.pide();
  b.da();
  await p;
  b.reloj = 10 * 60000;
  b.red.mira();
  assert.equal(b.cerradas, 0, 'en uso, aunque pase mucho');
  usando = false;
  b.red.mira(); // empieza a contar aquí
  b.reloj += 59000;
  b.red.mira();
  assert.equal(b.cerradas, 0);
  usando = true;
  b.red.mira(); // se ha vuelto a usar: la cuenta empieza de nuevo
  usando = false;
  b.reloj += 5000;
  b.red.mira();
  b.reloj += 59000;
  b.red.mira();
  assert.equal(b.cerradas, 0, 'la cuenta empezó de nuevo');
  b.reloj += 1000;
  b.red.mira();
  assert.equal(b.cerradas, 1);
  assert.equal(b.red.estado(), 'reposo');
  assert.deepEqual(b.estados, ['connecting', 'mqtt', 'reposo']);
  // Y al volver a usarla, otra vez
  const q = b.red.pide();
  b.da();
  assert.equal((await q).kind, 'mqtt');
  assert.equal(b.conexiones, 2);
});

test('pedirla cuenta como usarla: no se suelta justo después', async () => {
  const b = banco();
  const p = b.red.pide();
  b.da();
  await p;
  b.red.mira();
  b.reloj = 50000;
  b.red.pide();
  b.reloj = 70000;
  b.red.mira();
  assert.equal(b.cerradas, 0);
});

test('si no se consigue, queda «sin conexión» y pedirla otra vez lo intenta de nuevo', async () => {
  const b = banco();
  const p = b.red.pide();
  b.falla();
  assert.equal(await p, null, 'no lanza: quien la pide mira si la hay');
  assert.equal(b.red.estado(), null);
  const q = b.red.pide();
  b.da(null);
  assert.equal(await q, null);
  const r = b.red.pide();
  b.da();
  assert.equal((await r).kind, 'mqtt');
  assert.equal(b.conexiones, 3);
});

test('reintentar cierra la que había; conectando ya, no hace nada', async () => {
  const b = banco();
  const p = b.red.pide();
  b.red.reintenta();
  assert.equal(b.conexiones, 1);
  b.da('local');
  await p;
  const q = b.red.reintenta();
  assert.equal(b.cerradas, 1);
  b.da();
  assert.equal((await q).kind, 'mqtt');
});

test('la de Claude (sin cierre) no se suelta', async () => {
  let da;
  let reloj = 0;
  const red = redAlUsarla({ conectar: () => new Promise((r) => (da = r)), enUso: () => false, ahora: () => reloj });
  const p = red.pide();
  da({ kind: 'claude' });
  await p;
  red.mira();
  reloj = 1e7;
  red.mira();
  assert.equal(red.estado(), 'claude');
});

test('cuántos esperan: solo los de esta versión del juego y nada mal formado', () => {
  const m = leeEsperan({ salas: [['mundial-9', 3, 'yo'], ['mundial-9', 5, 'otra'], ['relampago-10', 2, 'yo'], ['relampago-10', 1, 'yo'], 'x', ['malo', 3, 'yo'], ['mundial-11', '4', 'yo']] }, 'yo');
  assert.deepEqual([...m].map(([id, v]) => [id, v.jugadores]), [['mundial-9', 3], ['relampago-10', 2]]);
  assert.equal(leeEsperan(null, 'yo').size, 0);
  assert.equal(leeEsperan({ salas: 7 }, 'yo').size, 0);
});

test('cuántos esperan: pregunta solo cuando toca, una vez cada vez, y si falla se calla', async () => {
  let reloj = 0;
  let toca = false;
  let modo = 'bien';
  const pedidas = [];
  const sabe = [];
  const q = preguntaEsperan({
    url: 'https://x/api/relay.php',
    version: 'yo',
    toca: () => toca,
    alSaber: (m) => sabe.push(m.size),
    ahora: () => reloj,
    pide: async (u) => {
      pedidas.push(u);
      if (modo === 'cae') throw new Error('sin red');
      if (modo === 'viejo') return { ok: false, status: 405, json: async () => ({ error: 'Solo POST.' }) };
      return { ok: true, json: async () => ({ salas: [['mundial-9', 3, 'yo']] }) };
    },
  });
  q.mira();
  assert.equal(pedidas.length, 0, 'con la portada tapada no se pregunta');
  toca = true;
  q.mira();
  q.mira();
  await turno();
  assert.deepEqual(pedidas, ['https://x/api/relay.php?esperan=1']);
  assert.deepEqual(sabe, [1]);
  assert.equal(q.sabe('mundial-9'), 3);
  assert.equal(q.sabe('mundial-10'), 0, 'se ha preguntado y no hay nadie');
  reloj = 14000;
  q.mira();
  assert.equal(pedidas.length, 1, 'cada 15 s como mucho');
  reloj = 15000;
  modo = 'cae';
  q.mira();
  await turno();
  assert.equal(pedidas.length, 2);
  assert.deepEqual(sabe, [1], 'un fallo no borra ni inventa nada');
  reloj = 40000;
  assert.equal(q.sabe('mundial-9'), null, 'pero lo de hace 40 s ya no vale');
  modo = 'viejo';
  q.mira();
  await turno();
  assert.equal(pedidas.length, 3);
  assert.deepEqual(sabe, [1]);
});

test('cuántos esperan: sin web propia (Claude o un archivo suelto) no hay a quién preguntar', () => {
  const q = preguntaEsperan({ url: null, version: 'yo', toca: () => true, pide: () => assert.fail('no debe pedir') });
  q.mira();
  assert.equal(q.sabe('mundial-9'), null);
});
