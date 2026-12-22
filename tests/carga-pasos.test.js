// La pantalla de carga: si un paso falla y se puede arreglar, se pregunta
// (Reintentar o Cancelar) en vez de volver al menú sin decir nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CargaCancelada, ejecutarPaso } from '../src/loading.js';

test('un paso que va bien no pregunta nada', async () => {
  const r = await ejecutarPaso({ run: (x) => x + 1 }, 1, { preguntar: () => assert.fail('no hay que preguntar') });
  assert.equal(r, 2);
});

test('si falla y se dice que sí, se repite con el resultado del paso anterior', async () => {
  let veces = 0;
  const paso = { run: (x) => { if (++veces < 3) throw new Error('red'); return `${x}!`; }, fallo: (err) => ({ texto: err.message }) };
  const avisos = [];
  assert.equal(await ejecutarPaso(paso, 'mapa', { preguntar: async (a) => (avisos.push(a.texto), true) }), 'mapa!');
  assert.deepEqual(avisos, ['red', 'red']);
});

test('si se cancela, la carga termina con CargaCancelada (que no es un fallo del juego)', async () => {
  const paso = { run: () => { throw new Error('red'); }, fallo: () => ({ texto: 'x' }) };
  await assert.rejects(ejecutarPaso(paso, null, { preguntar: async () => false }), CargaCancelada);
});

test('un fallo sin arreglo sale tal cual, sin preguntar', async () => {
  const err = new Error('un fallo de verdad');
  await assert.rejects(ejecutarPaso({ run: () => { throw err; }, fallo: () => null }, null, {}), err);
  await assert.rejects(ejecutarPaso({ run: () => { throw err; } }, null, {}), err);
});
