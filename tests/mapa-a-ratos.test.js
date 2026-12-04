// El mapa real preparado a ratos (lo que hace el menú con el mundo) tiene que
// salir idéntico al cargado de una vez: en línea, todos calculan el mismo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { loadRealMap, prepareRealMap } from '../src/map.js';

/** Huella de todo lo que lleva el mapa (tablas incluidas) y de sus países. */
function huella({ map, countries }) {
  const h = createHash('sha256');
  for (const k of Object.keys(map).sort()) {
    const v = map[k];
    h.update(k + ':');
    if (ArrayBuffer.isView(v)) h.update(Buffer.from(v.buffer, v.byteOffset, v.byteLength));
    else if (v && typeof v === 'object' && ArrayBuffer.isView(v.data)) {
      h.update(JSON.stringify({ ...v, data: 0 }));
      h.update(Buffer.from(v.data.buffer, v.data.byteOffset, v.data.byteLength));
    } else h.update(JSON.stringify(v) ?? 'undefined');
  }
  h.update(JSON.stringify(countries));
  return h.digest('hex');
}

const ID = 'caribe';
const OTRO = 'mediterraneo'; // cargar otro mapa hace olvidar el anterior
const enSeguida = () => new Promise((ok) => setImmediate(ok));

test('preparado a ratos, el mapa sale idéntico (con trozos de varios tamaños)', async () => {
  const deUnaVez = huella(loadRealMap(ID));
  for (const trozo of [1 << 15, 4099, 613]) {
    loadRealMap(OTRO);
    let ratos = 0;
    await prepareRealMap(ID, () => (ratos++, enSeguida()), 0, trozo);
    assert.ok(ratos > 50, `con trozos de ${trozo} casillas fueron ${ratos} ratos`);
    assert.equal(huella(loadRealMap(ID)), deUnaVez, `trozos de ${trozo} casillas`);
  }
});

test('una partida que empieza a mitad remata el mapa desde donde iba (y sale idéntico)', async () => {
  const deUnaVez = huella(loadRealMap(ID));
  for (const corte of [1, 7, 60, 400, 1500]) {
    loadRealMap(OTRO);
    let ratos = 0;
    let rematado = null;
    await prepareRealMap(
      ID,
      () => {
        if (++ratos === corte) rematado = huella(loadRealMap(ID));
        return enSeguida();
      },
      0,
      2048,
    );
    assert.ok(rematado, `no se llegó al rato ${corte} (fueron ${ratos})`);
    assert.equal(rematado, deUnaVez, `rematado en el rato ${corte}`);
    assert.ok(ratos <= corte + 1, `siguió preparando después de rematado (${ratos} ratos, corte en ${corte})`);
    assert.equal(huella(loadRealMap(ID)), deUnaVez);
  }
});

test('si se deja a medias, no se queda guardado: la carga siguiente empieza de cero y sale igual', async () => {
  const deUnaVez = huella(loadRealMap(ID));
  loadRealMap(OTRO);
  const PARAR = new Error('parar');
  let ratos = 0;
  await assert.rejects(prepareRealMap(ID, () => (++ratos > 40 ? Promise.reject(PARAR) : enSeguida()), 0, 2048), PARAR);
  assert.equal(huella(loadRealMap(ID)), deUnaVez);
});
