// El almacenamiento del navegador puede estar prohibido (cookies bloqueadas,
// una ventana dentro de otra web, políticas de empresa): entonces solo NOMBRAR
// `localStorage` lanza SecurityError. El juego tiene que arrancar igual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { almacen } from '../src/almacen.js';
import { Account } from '../src/cuenta.js';
import { CarteraRemota } from '../src/cartera-remota.js';
import { MatchRegistry } from '../src/partidas.js';
import { apiIdentity, setApiIdentity } from '../src/ladder.js';
import { getIdentity } from '../src/identidad.js';

/** Ejecuta `fn` en un navegador que prohíbe el almacenamiento. */
async function bloqueado(fn) {
  const antes = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('Access is denied for this document.', 'SecurityError');
    },
  });
  try {
    return await fn();
  } finally {
    if (antes) Object.defineProperty(globalThis, 'localStorage', antes);
    else delete globalThis.localStorage;
  }
}

test('almacén: con el almacenamiento prohibido devuelve null en vez de lanzar', async () => {
  assert.equal(await bloqueado(() => almacen()), null);
});

test('almacén: con el almacenamiento permitido es el del navegador', async () => {
  const falso = { getItem: () => null, setItem() {} };
  const antes = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: falso });
  try {
    assert.equal(almacen(), falso);
  } finally {
    if (antes) Object.defineProperty(globalThis, 'localStorage', antes);
    else delete globalThis.localStorage;
  }
});

test('almacén prohibido: la cuenta, el monedero, los informes y las identidades arrancan sin él', async () => {
  await bloqueado(async () => {
    const cuenta = new Account({ fetchFn: null });
    assert.equal(cuenta.signedIn, false);
    assert.ok(new CarteraRemota(cuenta, { fetchFn: null }));
    assert.ok(new MatchRegistry({ fetchFn: null }));
    assert.equal(apiIdentity(), null);
    assert.equal(setApiIdentity({ id: 'a'.repeat(32), secreto: 'b'.repeat(64) }), false);
    // (la clave de firma vale para esta sesión: se puede jugar en línea)
    assert.ok((await getIdentity()).id);
  });
});

test('almacén: ningún módulo nombra localStorage en el valor por defecto de un parámetro', () => {
  // Ahí no hay try que valga: lanza antes de entrar en la función
  for (const f of readdirSync('src').filter((x) => x.endsWith('.js') && x !== 'almacen.js')) {
    assert.doesNotMatch(readFileSync(`src/${f}`, 'utf8'), /typeof (local|session)Storage/, `src/${f}: usa almacen()`);
  }
});
