// El mapa, el suelo y su dibujo, idénticos a los de siempre (plan 1.2). Estas
// huellas son de antes de acelerar las cuentas: si cambia la del mapa o la del
// suelo, la simulación ya no es la misma (repeticiones, retos y salas en línea);
// si solo cambia la del dibujo, el mapa se ve distinto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MAP_SIZES } from '../src/config.js';
import { generateMap, loadRealMap } from '../src/map.js';
import { soilKinds } from '../src/suelo.js';
import { terrainPixels } from '../src/terreno.js';

const huella = (...v) => {
  const c = createHash('sha256');
  for (const x of v) c.update(ArrayBuffer.isView(x) ? Buffer.from(x.buffer, x.byteOffset, x.byteLength) : JSON.stringify(x ?? null));
  return c.digest('hex').slice(0, 16);
};
const CAMPOS = ['terrain', 'shade', 'river', 'landBody', 'landBodySizes', 'waterBody', 'waterBodySizes', 'waterOpen', 'landCount', 'landTiles', 'coastal', 'coastTiles', 'lat', 'tileKm', 'rowWeight'];
const { pequeno } = MAP_SIZES;
/** Una tabla por casilla, como se guardaba cuando se tomaron las huellas (la masa de tierra y la de agua, cada una en la suya). */
const enTabla = (map, de, cuantas) => (cuantas.length <= 0x7fff ? Int16Array : Int32Array).from({ length: map.size }, (_, t) => de.call(map, t));

for (const [nombre, crea, mapa, suelo, dibujo] of [
  ['mundo', () => loadRealMap('mundo'), 'fbe6a496addc5f38', '9fe79a36f0103768', '641a556c73eea92b'],
  ['europa', () => loadRealMap('europa'), 'c9e604e293c5a13f', 'd7592a3577e37f94', '1636ea962716b9bb'],
  ['mediterraneo', () => loadRealMap('mediterraneo'), '1b0543e1c2f9be16', '5a8669cfa9ae42da', 'fa2798e936f4a2fc'],
  ['uno al azar', () => ({ map: generateMap(pequeno.w, pequeno.h, 11), countries: null }), '53029da486b3ad7d', '4b77fc68d0e92eee', 'cb46cc59d034717a'],
  ['uno al azar y diminuto (varios píxeles por casilla)', () => ({ map: generateMap(360, 210, 3), countries: null }), '9c01de698e0a7dd7', '299888320fb60f33', 'a24bd6d25a927b06'],
]) {
  test(`${nombre}: el mapa, el suelo y el dibujo de siempre`, () => {
    const { map, countries } = crea();
    const datos = { ...map, landBody: enTabla(map, map.masaTierra, map.landBodySizes), waterBody: enTabla(map, map.masaAgua, map.waterBodySizes) };
    assert.equal(huella(...CAMPOS.map((k) => datos[k]), map.relief?.data, map.depth?.data, countries), mapa, 'el mapa');
    assert.equal(huella(terrainPixels(map).pixels), dibujo, 'el dibujo');
    assert.equal(huella(map.soil, soilKinds(map)), suelo, 'el suelo');
  });
}

test('el suelo sale igual lo calcule la simulación o el dibujo', () => {
  const a = generateMap(360, 210, 9);
  const b = generateMap(360, 210, 9);
  soilKinds(a);
  terrainPixels(b);
  assert.equal(huella(a.soil), huella(b.soil));
});
