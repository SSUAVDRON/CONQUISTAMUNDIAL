// Legibilidad por nivel de zoom (documento de gameplay, especificación 06):
// los umbrales del dibujo, juntos y con nombre en src/zoom.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RES } from '../src/config.js';
import { Camera } from '../src/camera.js';
import { ZOOM, ZOOM_BANDS, ZOOM_PX, visibleAt, zoomBand } from '../src/zoom.js';

const RENDER = readFileSync(new URL('../src/render.js', import.meta.url), 'utf8');

test('zoom: la tabla tiene los valores que llevaba el dibujo (reunirlos no cambia lo que se ve)', () => {
  // Cambiar uno de estos números es cambiar lo que se ve: que sea a propósito
  assert.deepEqual(
    { ...ZOOM },
    {
      capitalAjena: 0.6,
      lugarFicha: 0.9,
      capitalNivelPropio: 0.9,
      edificios: 1.1,
      vias: 1.1,
      capitalAjenaEfectos: 1.2,
      capitalesEstrategicas: 1.2,
      chipExpansion: 1.2,
      combates: 1.2,
      puntoFicha: 1.3,
      puntoNombreEnFicha: 1.8,
      lugarNombre: 2,
      escaramuzasTierraLibre: 2,
      capitalNivelAjeno: 2.4,
      capitalBancoAjeno: 2.4,
      puntoNombre: 2.4,
      zonaInicial: 2.4,
      flechasAjenas: 2.5,
      estelas: 2.5,
      edificiosAjenosConIcono: 2.6,
      barcoTropasAjeno: 4,
      buqueVida: 4,
      traviesas: 5,
      placaNacion: 12,
      placaColonia: 16,
    },
  );
  assert.deepEqual({ ...ZOOM_PX }, { suavizado: 1, destello: 1, brillo: 1.2 });
  assert.ok(Object.isFrozen(ZOOM) && Object.isFrozen(ZOOM_PX) && Object.isFrozen(ZOOM_BANDS));
});

test('zoom: el dibujo no lleva umbrales sueltos; todos salen de la tabla', () => {
  // Ninguna comparación del zoom con un número a mano
  const loose = RENDER.split('\n').filter((l) => /(zoom \* RES|zoom \* \(RES \/ 2\)|zoom \* (this\.)?dpr|\bz \* RES|\bzr|\bzrCap|\bz)\s*(<=?|>=?)\s*\d/.test(l));
  assert.deepEqual(loose, []);
  // Y cada nombre de la tabla se usa de verdad
  for (const k of Object.keys(ZOOM)) assert.ok(RENDER.includes(`ZOOM.${k}`), `ZOOM.${k} se usa en el dibujo`);
  for (const k of Object.keys(ZOOM_PX)) assert.ok(RENDER.includes(`ZOOM_PX.${k}`), `ZOOM_PX.${k} se usa en el dibujo`);
});

test('zoom: de más lejos a más cerca, en orden; lo tuyo antes que lo ajeno y la ficha antes que el nombre', () => {
  const values = Object.values(ZOOM);
  for (let i = 1; i < values.length; i++) assert.ok(values[i] >= values[i - 1], 'la tabla va ordenada');
  assert.ok(ZOOM.capitalNivelPropio < ZOOM.capitalNivelAjeno);
  assert.ok(ZOOM.capitalAjena < ZOOM.capitalAjenaEfectos && ZOOM.capitalAjenaEfectos < ZOOM.capitalNivelAjeno);
  assert.ok(ZOOM.edificios < ZOOM.edificiosAjenosConIcono);
  assert.ok(ZOOM.lugarFicha < ZOOM.lugarNombre);
  assert.ok(ZOOM.puntoFicha < ZOOM.puntoNombreEnFicha && ZOOM.puntoNombreEnFicha < ZOOM.puntoNombre);
  assert.ok(ZOOM.vias < ZOOM.traviesas);
  assert.ok(ZOOM.placaNacion < ZOOM.placaColonia);
  assert.ok(ZOOM.combates <= ZOOM.escaramuzasTierraLibre);
  // Todo llega a verse antes del zoom máximo de la cámara
  const cam = new Camera();
  for (const [k, v] of Object.entries(ZOOM)) assert.ok(v > 0 && v < cam.maxZoom * RES, `${k} se alcanza`);
});

test('zoom: las cuatro escalas del documento y lo que toca en cada una', () => {
  assert.deepEqual(ZOOM_BANDS.map((b) => b.id), ['mundial', 'continental', 'regional', 'cercana']);
  for (let i = 1; i < ZOOM_BANDS.length; i++) assert.ok(ZOOM_BANDS[i].desde > ZOOM_BANDS[i - 1].desde);
  assert.equal(zoomBand(0.3), 'mundial');
  assert.equal(zoomBand(1.1), 'continental');
  assert.equal(zoomBand(2.39), 'continental');
  assert.equal(zoomBand(2.4), 'regional');
  assert.equal(zoomBand(5), 'cercana');
  assert.equal(zoomBand(190), 'cercana');
  const band = (k) => zoomBand(ZOOM[k]);
  // Mundial: naciones y fronteras (siempre) y, como mucho, los ayuntamientos y tu nivel
  assert.deepEqual(visibleAt(0.5), []);
  for (const k of ['capitalAjena', 'capitalNivelPropio', 'lugarFicha']) assert.equal(band(k), 'mundial');
  // Continental: capitales, edificios (como puntos) y vías ya están
  for (const k of ['edificios', 'vias', 'capitalesEstrategicas', 'puntoFicha']) assert.equal(band(k), 'continental');
  for (const k of ['capitalAjena', 'edificios', 'vias']) assert.ok(visibleAt(2.39).includes(k));
  assert.ok(!visibleAt(2.39).includes('edificiosAjenosConIcono'), 'de lejos, los edificios ajenos son puntos');
  // Regional: edificios con icono, niveles, nombres y los ataques de otros
  for (const k of ['edificiosAjenosConIcono', 'capitalNivelAjeno', 'puntoNombre', 'flechasAjenas', 'barcoTropasAjeno', 'buqueVida']) assert.equal(band(k), 'regional');
  for (const k of ['edificiosAjenosConIcono', 'capitalNivelAjeno', 'puntoNombre', 'lugarNombre', 'flechasAjenas']) assert.ok(visibleAt(4.99).includes(k));
  // Cercana: detalles
  for (const k of ['traviesas', 'placaNacion', 'placaColonia']) assert.equal(band(k), 'cercana');
  assert.equal(visibleAt(16).length, Object.keys(ZOOM).length, 'de cerca se ve todo');
});
