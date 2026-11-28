// Tests del arte de la pantalla de progreso: el módulo se importa sin DOM y
// dibujar cada premio (con todas sus variantes), cada insignia de rango y el
// fondo de trincheras sobre un lienzo de mentira no falla, no deja números
// rotos (NaN) en las llamadas y cierra cada save() con su restore().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARTE_KINDS, drawRankBadge, drawReward, drawTrincheraBackdrop, rewardImage } from '../src/arte-progreso.js';

const ESPERADOS = [
  'monedas', 'moneda', 'cofre-suministros', 'cofre-campana', 'cofre-comandante', 'cofre-temporada', 'cofre-cerrado-gris',
  'marco', 'destello', 'cohete', 'ticket', 'corona', 'diana', 'laurel', 'espadas', 'equipo', 'carrito', 'trofeo',
  'insignia', 'mapa', 'ciudad', 'martillo', 'calavera', 'pacto', 'ancla', 'escudo',
];

/** Métodos del contexto 2D que el arte puede usar (los demás no existen en el lienzo de mentira). */
const METODOS = [
  'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'beginPath', 'closePath', 'moveTo', 'lineTo',
  'quadraticCurveTo', 'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'fill', 'stroke', 'clip', 'fillRect',
  'strokeRect', 'clearRect', 'drawImage', 'setLineDash',
];

/** Contexto 2D de mentira: apunta las llamadas y comprueba que los números son finitos. */
function fakeCtx() {
  const calls = [];
  let depth = 0;
  const numeros = (name, args) => {
    for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${name}(${args.join(', ')}) con un número no finito`);
  };
  const gradient = (name, args) => {
    numeros(name, args);
    return {
      stops: [],
      addColorStop(o, c) {
        assert.ok(o >= 0 && o <= 1, `parada de color fuera de 0-1: ${o}`);
        assert.match(c, /^rgba?\(/, `color inesperado: ${c}`);
        this.stops.push([o, c]);
      },
    };
  };
  const ctx = {
    calls,
    canvas: { width: 300, height: 300 },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    get depth() {
      return depth;
    },
    createLinearGradient: (...a) => gradient('createLinearGradient', a),
    createRadialGradient: (...a) => {
      assert.ok(a[2] >= 0 && a[5] >= 0, 'radio negativo en createRadialGradient');
      return gradient('createRadialGradient', a);
    },
  };
  for (const m of METODOS) {
    ctx[m] = (...args) => {
      numeros(m, args);
      if (m === 'save') depth++;
      if (m === 'restore') depth--;
      if ((m === 'arc' && args[2] < 0) || (m === 'ellipse' && (args[2] < 0 || args[3] < 0))) assert.fail(`${m} con radio negativo`);
      calls.push(m);
    };
  }
  return ctx;
}

test('se importa sin DOM y la lista de premios está completa', () => {
  assert.equal(typeof document, 'undefined');
  assert.deepEqual([...ARTE_KINDS].sort(), [...ESPERADOS].sort());
  assert.equal(new Set(ARTE_KINDS).size, ARTE_KINDS.length, 'sin repetidos');
});

test('cada premio se dibuja con todas sus variantes sin fallar', () => {
  const variantes = [{}, { gris: true }, { abierto: true }, { brillo: 1, t: 2.5 }, { abierto: true, gris: true, brillo: 0.5, t: 7 }];
  for (const kind of ARTE_KINDS) {
    for (const opts of variantes) {
      for (const size of [40, 72, 120]) {
        const ctx = fakeCtx();
        assert.equal(drawReward(ctx, kind, size / 2, size / 2, size, opts), true, `${kind} ${JSON.stringify(opts)}`);
        assert.equal(ctx.depth, 0, `${kind}: save/restore descompensados`);
        assert.ok(ctx.calls.filter((c) => c === 'fill').length >= 3, `${kind}: apenas dibuja`);
      }
    }
  }
});

test('un tipo desconocido o un tamaño nulo no dibuja nada', () => {
  const ctx = fakeCtx();
  assert.equal(drawReward(ctx, 'no-existe', 10, 10, 40), false);
  assert.equal(drawReward(ctx, 'moneda', 10, 10, 0), false);
  assert.equal(ctx.calls.length, 0);
});

test('las 11 insignias de rango se dibujan (y los valores raros se acotan)', () => {
  const colores = ['#b9c0cf', '#9fd17a', '#7fc8ff', '#6fa8ff', '#b48cff', '#d98cff', '#ff9d6b', '#ffb84d', '#ffd166', '#ffe08a', '#fff4c8'];
  const fills = [];
  for (let i = 0; i <= 10; i++) {
    const ctx = fakeCtx();
    drawRankBadge(ctx, 50, 50, 100, i, colores[i]);
    assert.equal(ctx.depth, 0);
    fills.push(ctx.calls.length);
  }
  // cada vez más rica: la última tiene más trazos que la primera
  assert.ok(fills[10] > fills[0] * 2, `la insignia de Leyenda debería ser más rica (${fills[0]} → ${fills[10]})`);
  for (const [i, c] of [[-3, '#fff'], [99, 'rojo'], [NaN, undefined]]) {
    const ctx = fakeCtx();
    drawRankBadge(ctx, 20, 20, 40, i, c);
    assert.equal(ctx.depth, 0);
    assert.ok(ctx.calls.length > 10);
  }
});

test('el fondo de trincheras se dibuja a varios tamaños y momentos', () => {
  for (const [W, H] of [[1400, 220], [412, 180], [80, 40]]) {
    for (const t of [0, 3.7, 120]) {
      const ctx = fakeCtx();
      drawTrincheraBackdrop(ctx, W, H, t);
      assert.equal(ctx.depth, 0);
      assert.ok(ctx.calls.length > 50, `${W}×${H}: apenas dibuja`);
    }
  }
  const vacio = fakeCtx();
  drawTrincheraBackdrop(vacio, 0, 100);
  assert.equal(vacio.calls.length, 0);
});

test('rewardImage sin documento devuelve una cadena vacía', () => {
  assert.equal(rewardImage('moneda', 64), '');
  assert.equal(rewardImage('cofre-temporada', 96, { abierto: true }), '');
});
