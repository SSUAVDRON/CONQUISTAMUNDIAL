// La rueda del ratón y el panel táctil del portátil sobre el mapa.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const oyentes = {};
globalThis.window = { addEventListener() {} };
globalThis.document = { addEventListener() {}, hidden: false };
const { Input } = await import('../src/input.js');

function mesa() {
  const zooms = [], fuerza = [];
  const canvas = { addEventListener: (t, fn) => (oyentes[t] = fn), getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }), setPointerCapture() {} };
  const camera = { zoomToward: (x, y, f) => zooms.push(f), viewW: 800, viewH: 600 };
  const input = new Input(canvas, camera, { onRatioStep: (d) => fuerza.push(d) });
  const ev = (over) => ({ preventDefault() {}, clientX: 100, clientY: 100, deltaX: 0, deltaY: 0, deltaMode: 0, shiftKey: false, ctrlKey: false, ...over });
  return { input, zooms, fuerza, rueda: (over) => oyentes.wheel(ev(over)), gesto: (tipo, over) => oyentes[tipo]?.(ev(over)) };
}

test('pellizcar en el panel táctil acerca de verdad (llega como rueda con Ctrl y pasos pequeños)', () => {
  const m = mesa();
  // Un pellizco de los normales: unos 15 avisos de −6
  for (let i = 0; i < 15; i++) m.rueda({ ctrlKey: true, deltaY: -6 });
  const total = m.zooms.reduce((a, f) => a * f, 1);
  assert.ok(total > 2.5 && total < 5, `el pellizco acerca ×${total.toFixed(2)}`);
});

test('pellizcar no se invierte aunque la rueda esté invertida', () => {
  const m = mesa();
  m.input.invertWheel = true;
  m.rueda({ ctrlKey: true, deltaY: -6 });
  assert.ok(m.zooms[0] > 1);
});

test('Ctrl con una rueda de ratón de verdad acerca lo mismo que sin Ctrl', () => {
  const m = mesa();
  m.rueda({ deltaY: -100 });
  m.rueda({ deltaY: -100, ctrlKey: true });
  assert.equal(m.zooms[0], m.zooms[1]);
});

test('Mayús + rueda sube y baja la fuerza también en Mac, donde llega como desplazamiento lateral', () => {
  const m = mesa();
  m.rueda({ shiftKey: true, deltaX: -4 });
  m.rueda({ shiftKey: true, deltaX: 4 });
  m.rueda({ shiftKey: true, deltaY: -100 });
  m.rueda({ shiftKey: true, deltaY: 100 });
  m.rueda({ shiftKey: true });
  assert.deepEqual(m.fuerza.map(Math.sign), [1, -1, 1, -1]);
});

test('en Safari, pellizcar en el panel táctil acerca el mapa (y no la página)', () => {
  const m = mesa();
  let frenado = 0;
  const preventDefault = () => frenado++;
  m.gesto('gesturestart', { scale: 1, preventDefault });
  m.gesto('gesturechange', { scale: 1.5, preventDefault });
  m.gesto('gesturechange', { scale: 3, preventDefault });
  m.gesto('gestureend', { scale: 3, preventDefault });
  assert.equal(frenado, 4);
  assert.ok(Math.abs(m.zooms.reduce((a, f) => a * f, 1) - 3) < 1e-9);
});

test('en el iPhone, el gesto de Safari no se suma al de los dedos', () => {
  const m = mesa();
  m.input.pointers.set(1, {}).set(2, {});
  m.gesto('gesturestart', { scale: 1 });
  m.gesto('gesturechange', { scale: 2 });
  assert.deepEqual(m.zooms, []);
});
