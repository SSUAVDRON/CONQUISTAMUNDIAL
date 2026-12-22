// Multijugador con mala red (plan de lanzamiento, 1.5): que se note lo menos
// posible. Las cifras salen de herramientas/red-mala.js, que juega de verdad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { corte, normal, segundoPlano } from '../herramientas/red-mala.js';
import { opening, same, settled, setup } from './arnes-red.js';

test('perder un mensaje de turnos no para a nadie: el siguiente lo trae repetido', () => {
  const x = setup(['a', 'b', 'c']);
  opening(x);
  let perdidos = 0;
  let pedidos = 0;
  // Uno de cada tres mensajes de turnos se pierde para «b»
  let n = 0;
  x.net.drop((m, para) => {
    if (m.topic === 'resend') pedidos++;
    return m.topic === 'turn' && para === 'b' && ++n % 3 === 0 && ++perdidos > 0;
  });
  x.run(120);
  assert.ok(perdidos > 10);
  assert.equal(pedidos, 0, 'no hace falta pedir nada otra vez');
  assert.ok(x.games[0].ticks - x.games[1].ticks <= 4, `${x.games[0].ticks - x.games[1].ticks} turnos por detrás`);
  x.net.drop(null);
  settled(x);
  assert.ok(same(x.games));
  x.end();
});

test('lo repetido no hincha los mensajes: sin órdenes, unos pocos bytes', () => {
  const x = setup(['a', 'b']);
  opening(x);
  let mayor = 0;
  const emit = x.chans[0].emit;
  x.chans[0].emit = (topic, data) => {
    if (topic === 'turn') mayor = Math.max(mayor, JSON.stringify(data).length);
    return emit(topic, data);
  };
  x.run(60);
  assert.ok(mayor < 80, `${mayor} bytes`);
  x.end();
});

test('con la red de un móvil casi no hay parones, y todos juegan la misma partida', () => {
  const r = normal('movil', { seg: 60 });
  assert.ok(r.igual);
  assert.ok(r.paronesMin <= 2, `${r.paronesMin} parones por minuto`);
  assert.ok(r.orden95 <= 1200, `órdenes: ${r.orden95} ms`);
});

test('el anfitrión desaparece sin avisar: otro sigue en 6 segundos', () => {
  for (const red of ['normal', 'mala']) {
    const r = corte(red, Infinity);
    assert.ok(r.relevo && r.igual && r.anfitriones === 1, JSON.stringify(r));
    assert.ok(r.paron <= 6.8, `${red}: ${r.paron} s parados`);
  }
});

test('un microcorte del anfitrión no le quita el puesto; uno largo sí, pero sigue en la partida', () => {
  const breve = corte('movil', 3500);
  assert.deepEqual([breve.relevo, breve.fuera, breve.igual], [false, false, true]);
  for (const ms of [8000, 12000]) {
    const r = corte('movil', ms);
    assert.deepEqual([r.relevo, r.fuera, r.anfitriones, r.igual], [true, false, 1, true], `${ms} ms: ${JSON.stringify(r)}`);
  }
});

test('si quien se corta es un invitado, no toma el relevo ni se nota en los demás; al volver sigue en la partida', () => {
  for (const ms of [6000, 14000]) {
    const r = corte('movil', ms, { quien: 1 });
    assert.deepEqual([r.relevo, r.fuera, r.igual], [false, false, true], `${ms} ms: ${JSON.stringify(r)}`);
    assert.ok(r.paron < 1, `los demás, ${r.paron} s parados`);
  }
});

test('con 2 y 3 jugadores, el anfitrión que vuelve justo al darle por perdido no parte la partida', () => {
  for (const [n, ms] of [[2, 4500], [2, 6000], [3, 5000], [3, 6000]]) {
    const r = corte('mala', ms, { n });
    assert.deepEqual([r.fuera, r.anfitriones, r.igual], [false, 1, true], `${n} jugadores, ${ms} ms: ${JSON.stringify(r)}`);
  }
});

test('el móvil del anfitrión pasa a segundo plano: cede el mando al momento y al volver sigue de invitado', () => {
  for (const red of ['normal', 'movil', 'mala']) {
    const r = segundoPlano(red, 20000);
    assert.deepEqual([r.cede, r.fuera, r.anfitriones, r.igual], [true, false, 1, true], `${red}: ${JSON.stringify(r)}`);
    assert.ok(r.paron <= (red === 'mala' ? 3 : 1.6), `${red}: ${r.paron} s parados`);
  }
});

test('un vistazo a otra aplicación (1 s), o sin llegar a congelarse, tampoco parte la partida', () => {
  for (const o of [{ ms: 1000 }, { ms: 300 }, { ms: 8000, congela: 1e9 }]) {
    const r = segundoPlano('movil', o.ms, o);
    assert.deepEqual([r.fuera, r.anfitriones, r.igual], [false, 1, true], JSON.stringify([o, r]));
    assert.ok(r.paron <= 2.5, `${r.paron} s parados`);
  }
});

test('el relevo va a quien mejor puede llevarlo: antes un PC que un móvil, y nunca a un móvil en segundo plano', () => {
  assert.equal(segundoPlano('buena', 20000, { estados: [{}, { movil: true }, {}, {}] }).nuevo, 2);
  assert.equal(segundoPlano('buena', 20000, { estados: [{}, { movil: true }, { movil: true }, { movil: true }] }).nuevo, 1);
  assert.equal(segundoPlano('buena', 20000, { estados: [{}, { movil: true, oculto: true }, { movil: true }, { movil: true, oculto: true }] }).nuevo, 2);
});

test('con dos jugadores: el invitado mira otra aplicación y el anfitrión no se queda parado', () => {
  for (const red of ['normal', 'mala']) {
    const r = segundoPlano(red, 20000, { n: 2, quien: 1 });
    assert.deepEqual([r.cede, r.nuevo, r.fuera, r.anfitriones, r.igual], [false, 0, false, 1, true], JSON.stringify(r));
    assert.ok(r.paron < 1, `${red}: ${r.paron} s parados`);
  }
});

test('con dos jugadores: el móvil del anfitrión cede y el otro sigue sin pararse', () => {
  for (const red of ['normal', 'mala']) {
    const r = segundoPlano(red, 20000, { n: 2 });
    assert.deepEqual([r.cede, r.nuevo, r.fuera, r.anfitriones, r.igual], [true, 1, false, 1, true], JSON.stringify(r));
    assert.ok(r.paron < 3, `${red}: ${r.paron} s parados`);
  }
});

test('si no hay a quien cederlo, el anfitrión se lo queda; y en un PC no se cede', () => {
  assert.equal(segundoPlano('buena', 3000, { n: 2, estados: [{}, { movil: true, oculto: true }], congela: 1e9 }).cede, false);
  assert.equal(segundoPlano('buena', 3000, { estados: [{ movil: false }], congela: 1e9 }).cede, false);
});
