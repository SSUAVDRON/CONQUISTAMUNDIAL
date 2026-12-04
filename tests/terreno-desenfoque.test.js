// Desenfoque del terreno por pasos (boxBlurSteps): la pasada vertical recorre
// la matriz fila a fila y se puede soltar el hilo entre pasos, pero tiene que
// dar exactamente los mismos números que el desenfoque de siempre (columna a
// columna y de una vez): el terreno pintado a ratos en el menú es el mismo,
// píxel a píxel, que el pintado de golpe al empezar una partida.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxBlur, boxBlurSteps } from '../src/terreno.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** El desenfoque original, tal cual estaba (referencia). */
function referencia(a, W, H, r) {
  const line = new Float32Array(Math.max(W, H));
  const n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    const o = y * W;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += a[o + clamp(x, 0, W - 1)];
    for (let x = 0; x < W; x++) {
      line[x] = sum / n;
      sum += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
    }
    a.set(line.subarray(0, W), o);
  }
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += a[clamp(y, 0, H - 1) * W + x];
    for (let y = 0; y < H; y++) {
      line[y] = sum / n;
      sum += a[Math.min(H - 1, y + r + 1) * W + x] - a[Math.max(0, y - r) * W + x];
    }
    for (let y = 0; y < H; y++) a[y * W + x] = line[y];
  }
}

function datos(W, H, seed) {
  const a = new Float32Array(W * H);
  let s = seed >>> 0;
  for (let i = 0; i < a.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    a[i] = (s / 4294967296) * 9000 - 400; // alturas y distancias: de todo un poco
  }
  return a;
}

test('el desenfoque por pasos da exactamente lo mismo que el original', () => {
  for (const [W, H] of [[64, 40], [37, 53], [5, 3], [1, 9], [9, 1], [130, 2]]) {
    for (const r of [1, 2, 4, 6]) {
      const ref = datos(W, H, W * 131 + H * 7 + r);
      const una = ref.slice();
      const pasos = ref.slice();
      referencia(ref, W, H, r);
      boxBlur(una, W, H, r);
      // paso a paso, con pasos de distinto tamaño (y contando que de verdad se parte)
      let n = 0;
      for (const _ of boxBlurSteps(pasos, W, H, r, 3)) n++;
      assert.deepEqual(una, ref, `de una vez, ${W}×${H}, radio ${r}`);
      assert.deepEqual(pasos, ref, `por pasos, ${W}×${H}, radio ${r}`);
      if (H >= 9) assert.ok(n > 2, 'se parte en varios pasos');
    }
  }
});
