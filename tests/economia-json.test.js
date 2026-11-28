// api/economia.json tiene que estar al día con el catálogo del juego: si no,
// el servidor de la cartera (api/progreso.php) comprobaría con otros precios
// o límites que los del cliente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { economiaJson } from '../herramientas/economia.js';
import { COFRES, LIMITES_RECLAMO } from '../src/catalogo.js';
import { objetosConocidos, preciosTienda } from '../src/tienda.js';

test('api/economia.json está al día con src/catalogo.js y src/tienda.js', async () => {
  const { actual, nuevo } = await economiaJson();
  assert.ok(actual, 'falta api/economia.json: node herramientas/economia.js');
  assert.equal(actual, nuevo, 'api/economia.json no está al día: node herramientas/versionar.js (o herramientas/economia.js)');
});

test('api/economia.json lleva los límites, los precios, los objetos y el cofre del catálogo', async () => {
  const e = JSON.parse((await economiaJson()).nuevo);
  assert.match(e.version, /^[0-9a-f]{10}$/);
  assert.deepEqual(e.limites, LIMITES_RECLAMO);
  assert.ok(e.limites.migracion > 0);
  assert.deepEqual(e.precios, preciosTienda());
  assert.deepEqual(e.objetos, [...new Set(objetosConocidos())]);
  assert.equal(e.cofres.suministros.cadaMs, COFRES.suministros.cadaMs);
  // Todo lo que se vende es un objeto conocido, un impulso o un cofre (que se gastan)
  for (const [k, precio] of Object.entries(e.precios)) {
    assert.ok(k.startsWith('impulso:') || k.startsWith('cofre:') || e.objetos.includes(k), `${k} no es un objeto conocido`);
    assert.ok(Number.isInteger(precio) && precio > 0, `${k}: precio ${precio}`);
  }
  // Los límites son enteros (el servidor los compara con importes enteros)
  for (const [k, v] of Object.entries(e.limites)) assert.ok(Number.isInteger(v) && v >= 0, `${k}: ${v}`);
});
