// Ritmo de dibujo: cuántos fotogramas se pintan según la pantalla y el límite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GamePace, Pacer, snapHz, targetFps } from '../src/ritmo.js';

/** Simula `ms` de avisos de una pantalla de `hz` (con un poco de temblor) y cuenta lo pintado. */
function simula(pacer, hz, cap, ms, { from = 0, jitter = 0.6, lento = 0 } = {}) {
  const P = 1000 / hz;
  const drawn = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff - 0.5;
  };
  let t = from;
  while (t < from + ms) {
    const now = t + rnd() * jitter;
    if (pacer.tick(now, cap)) {
      drawn.push(now);
      // Un equipo lento: pintar le cuesta `lento` ms y se salta los refrescos que pisa
      if (lento) t += Math.floor(lento / P) * P;
    }
    t += P;
  }
  return drawn;
}

const fps = (drawn, ms) => (drawn.length * 1000) / ms;
function intervals(drawn) {
  const out = [];
  for (let i = 1; i < drawn.length; i++) out.push(drawn[i] - drawn[i - 1]);
  return out;
}

test('la medida de la pantalla se redondea a los ritmos habituales', () => {
  assert.equal(snapHz(59.7), 60);
  assert.equal(snapHz(90.4), 90);
  assert.equal(snapHz(119.2), 120);
  assert.equal(snapHz(143), 144);
  assert.equal(snapHz(66), 66, 'lejos de todos: se queda como está');
});

test('fotogramas que se quieren pintar según la pantalla, el límite y si es táctil', () => {
  // Ordenador sin límite: los de la pantalla
  assert.equal(targetFps(60, 0, false), 60);
  assert.equal(targetFps(144, 0, false), 144);
  // Móvil sin límite: 60, 75 y 90 Hz a su ritmo; de 100 en adelante, a la mitad (o un tercio)
  assert.equal(targetFps(60, 0, true), 60);
  assert.equal(targetFps(90, 0, true), 90);
  assert.equal(targetFps(120, 0, true), 60);
  assert.equal(targetFps(144, 0, true), 72);
  assert.equal(targetFps(165, 0, true), 55);
  // Con límite: el límite, sin pasar de la pantalla
  assert.equal(targetFps(90, 60, true), 60);
  assert.equal(targetFps(60, 30, false), 30);
  assert.equal(targetFps(50, 60, false), 50);
});

test('móvil de 90 Hz sin límite: pinta los 90, no 45', () => {
  const p = new Pacer({ touch: true });
  simula(p, 90, 0, 1000); // (que mida la pantalla)
  assert.equal(Math.round(p.hz), 90);
  const d = simula(p, 90, 0, 3000, { from: 1000 });
  assert.ok(Math.abs(fps(d, 3000) - 90) < 2, `${fps(d, 3000)} fps`);
});

test('pantalla de 90 Hz con límite 60: 60 de media (dos de cada tres), no 45', () => {
  const p = new Pacer({ touch: true });
  simula(p, 90, 60, 1000);
  const d = simula(p, 90, 60, 6000, { from: 1000 });
  assert.ok(Math.abs(fps(d, 6000) - 60) < 2, `${fps(d, 6000)} fps`);
  // Nunca dos refrescos seguidos sin pintar (como mucho 22 ms entre fotogramas)
  assert.ok(Math.max(...intervals(d)) < 24, `hueco de ${Math.max(...intervals(d))} ms`);
});

test('móvil de 120 Hz sin límite: 60 parejos', () => {
  const p = new Pacer({ touch: true });
  simula(p, 120, 0, 1000);
  assert.equal(Math.round(p.hz), 120);
  const d = simula(p, 120, 0, 4000, { from: 1000 });
  assert.ok(Math.abs(fps(d, 4000) - 60) < 2, `${fps(d, 4000)} fps`);
  for (const i of intervals(d)) assert.ok(i > 14 && i < 19.5, `intervalo de ${i} ms`);
});

test('ordenador de 144 Hz sin límite: todos; con límite 60, 60 de media', () => {
  const p = new Pacer({ touch: false });
  simula(p, 144, 0, 1000);
  let d = simula(p, 144, 0, 3000, { from: 1000 });
  assert.ok(Math.abs(fps(d, 3000) - 144) < 3, `${fps(d, 3000)} fps`);
  d = simula(p, 144, 60, 6000, { from: 4000 });
  assert.ok(Math.abs(fps(d, 6000) - 60) < 2, `${fps(d, 6000)} fps`);
});

test('pantalla de 60 Hz: con 60 o sin límite, todos; con 30, uno de cada dos', () => {
  for (const cap of [0, 60]) {
    const p = new Pacer({ touch: true });
    const d = simula(p, 60, cap, 4000);
    assert.ok(Math.abs(fps(d, 4000) - 60) < 2, `límite ${cap}: ${fps(d, 4000)} fps`);
  }
  const p = new Pacer({ touch: true });
  const d = simula(p, 60, 30, 4000);
  assert.ok(Math.abs(fps(d, 4000) - 30) < 1.5, `${fps(d, 4000)} fps`);
  for (const i of intervals(d)) assert.ok(i > 30 && i < 37, `intervalo de ${i} ms`);
});

test('un equipo lento no hace creer que la pantalla es lenta', () => {
  const p = new Pacer({ touch: true });
  simula(p, 60, 0, 1000); // en el menú va bien: mide 60 Hz
  assert.equal(Math.round(p.hz), 60);
  // En partida cada fotograma le cuesta 30 ms: va a 30, pero la pantalla sigue siendo de 60
  const d = simula(p, 60, 0, 4000, { from: 1000, lento: 30 });
  assert.ok(fps(d, 4000) < 35);
  assert.equal(Math.round(p.hz), 60);
  // …y la calidad adaptable ve los 33 ms de verdad
  assert.ok(p.norm(33.3) > 30);
});

test('con el límite en 30, ir a 33 ms cuenta como ir bien para la calidad adaptable', () => {
  const p = new Pacer({ touch: true });
  simula(p, 60, 30, 2000);
  assert.ok(Math.abs(p.norm(33.3) - 16.7) < 0.5, `${p.norm(33.3)}`);
  assert.ok(p.norm(66) > 30, 'pero ir a 15 fps sigue siendo ir lento');
  // A 90 Hz sin límite no se «premia»: 22 ms son 22 ms
  const q = new Pacer({ touch: true });
  simula(q, 90, 0, 2000);
  assert.equal(q.norm(22.2), 22.2);
});

test('tras una pausa larga (pestaña oculta) no pinta una ráfaga para recuperar', () => {
  const p = new Pacer({ touch: true });
  simula(p, 120, 0, 2000);
  const d = simula(p, 120, 0, 1000, { from: 60000 });
  assert.ok(Math.abs(fps(d, 1000) - 60) < 4, `${fps(d, 1000)} fps`);
});

test('ritmo de la partida: a 10 turnos por segundo da 100; si el equipo no llega, lo que llega', () => {
  const g = new GamePace(100);
  assert.equal(g.percent, null, 'sin una ventana entera no dice nada');
  // Algo más de 3 s a 60 fps jugando un turno cada 100 ms
  let acc = 0;
  for (let i = 0; i < 200; i++) {
    acc += 1000 / 60;
    const k = acc >= 100 ? 1 : 0;
    if (k) acc -= 100;
    g.note(1000 / 60, k);
  }
  assert.ok(g.percent >= 97, `${g.percent}`);
  // 3 s a 30 fps en los que solo sale un turno cada 250 ms: va al 40 %
  g.reset();
  for (let i = 0, t = 0; i < 95; i++) {
    t += 33.3;
    const k = t >= 250 ? 1 : 0;
    if (k) t -= 250;
    g.note(33.3, k);
  }
  assert.ok(g.percent >= 37 && g.percent <= 43, `${g.percent}`);
});

test('ritmo de la partida: recuperar turnos atrasados no pasa de 100 y a doble velocidad se pide el doble', () => {
  const g = new GamePace(100);
  for (let i = 0; i < 30; i++) g.note(100, i % 5 === 0 ? 2 : 1); // algún turno de más
  assert.equal(g.percent, 100);
  // A ×2 tocan 20 turnos por segundo: con 10 va a la mitad
  g.reset();
  assert.equal(g.percent, null);
  for (let i = 0; i < 30; i++) g.note(100 * 2, 1);
  assert.equal(g.percent, 50);
});
