// Tests del arte de los emblemas y sus marcos: el módulo se importa sin DOM,
// cada forma, símbolo y marco del catálogo tiene dibujo y se dibuja sobre un
// lienzo de mentira sin números rotos y cerrando cada save() con su restore().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_EXTENT, SHAPES, SYMBOLS, mix, paintEmblem, paintFrame, paintFrameBack, rgbOf, rimMetal } from '../src/arte-emblemas.js';
import { FRAMES, SHAPES as SHAPE_ITEMS, SYMBOLS as SYMBOL_ITEMS } from '../src/profile.js';
import { drawEmblem, drawEmblemFramed, drawFrame, emblemFor } from '../src/icons.js';

const METODOS = [
  'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'beginPath', 'closePath', 'moveTo', 'lineTo',
  'quadraticCurveTo', 'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'fill', 'stroke', 'clip', 'fillRect',
  'strokeRect', 'clearRect', 'drawImage', 'setLineDash',
];

function fakeCtx() {
  const calls = [];
  let depth = 0;
  const numeros = (name, args) => {
    for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${name}(${args.join(', ')}) con un número no finito`);
  };
  const gradient = (name, args) => {
    numeros(name, args);
    return {
      addColorStop(o, c) {
        assert.ok(o >= 0 && o <= 1, `parada fuera de 0-1: ${o}`);
        assert.match(c, /^rgba?\(\d+, \d+, \d+(, [\d.]+)?\)$/, `color inesperado: ${c}`);
      },
    };
  };
  const ctx = {
    calls,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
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

test('se importa sin DOM y cubre todo el catálogo del perfil', () => {
  assert.equal(typeof document, 'undefined');
  for (const s of SHAPE_ITEMS) assert.ok(SHAPES[s.id], `forma sin dibujo: ${s.id}`);
  for (const s of SYMBOL_ITEMS) assert.ok(SYMBOLS[s.id], `símbolo sin dibujo: ${s.id}`);
  for (const f of FRAMES) assert.ok(f.id in FRAME_EXTENT, `marco sin dibujo: ${f.id}`);
});

test('cada forma con cada símbolo se dibuja a varios tamaños sin fallar', () => {
  const colores = [['#7a1f2b', '#ffd23f'], ['rgb(31, 181, 255)', '#1b2133'], ['#f2f4f8', '#ffffff']];
  for (const shape of Object.keys(SHAPES)) {
    for (const symbol of Object.keys(SYMBOLS)) {
      for (const [i, px] of [16, 48, 120].entries()) {
        const [bg, fg] = colores[i];
        const ctx = fakeCtx();
        paintEmblem(ctx, { shape, symbol, bg, fg }, px, px);
        assert.equal(ctx.depth, 0, `${shape}/${symbol}: save/restore descompensados`);
        assert.ok(ctx.calls.filter((c) => c === 'fill').length >= 4, `${shape}/${symbol}: apenas dibuja`);
      }
    }
  }
});

test('cada marco (y su fondo) se dibuja; «ninguno» no dibuja nada', () => {
  for (const kind of Object.keys(FRAME_EXTENT)) {
    for (const size of [30, 100]) {
      const ctx = fakeCtx();
      paintFrameBack(ctx, kind, size);
      paintFrame(ctx, kind, size);
      assert.equal(ctx.depth, 0, `${kind}: save/restore descompensados`);
      if (kind === 'ninguno') assert.equal(ctx.calls.length, 0);
      else assert.ok(ctx.calls.filter((c) => c === 'fill').length >= 5, `${kind}: apenas dibuja`);
    }
  }
  const ctx = fakeCtx();
  paintFrame(ctx, 'no-existe', 80);
  assert.equal(ctx.calls.length, 0);
});

test('los adornos de cada marco caben en su extensión', () => {
  // Los marcos más ricos ocupan más (y el emblema se encoge para dejarles sitio)
  assert.ok(FRAME_EXTENT.corona > FRAME_EXTENT.bronce);
  for (const v of Object.values(FRAME_EXTENT)) assert.ok(v >= 50 && v <= 100);
});

test('colores: hex, rgb() y mezcla; el aro sale del color de la figura', () => {
  assert.deepEqual(rgbOf('#ff8000'), [255, 128, 0]);
  assert.deepEqual(rgbOf('#f80'), [255, 136, 0]);
  assert.deepEqual(rgbOf('rgb(12, 34, 56)'), [12, 34, 56]);
  assert.deepEqual(rgbOf('basura'), [128, 128, 128]);
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(rimMetal('#ffd23f')[1], '#ffd87a', 'figura dorada → aro de oro');
  assert.equal(rimMetal('#ffffff')[0], '#ffffff', 'figura blanca → aro de plata');
  assert.equal(rimMetal('#ff4d6d').length, 4);
});

test('icons.js: emblema, marco y emblema con marco se dibujan sin lienzos', () => {
  const e = { shape: 'escudo', symbol: 'aguila', bg: '#7a1f2b', fg: '#ffd23f' };
  const ctx = fakeCtx();
  drawEmblem(ctx, e, 50, 50, 40);
  drawFrame(ctx, 'oro', 50, 50, 40);
  const size = drawEmblemFramed(ctx, e, 'corona', 50, 50, 100);
  assert.ok(size > 40 && size < 55, `con corona el emblema se encoge (${size})`);
  assert.ok(drawEmblemFramed(ctx, e, null, 50, 50, 100) > 85, 'sin marco ocupa casi todo');
  drawEmblem(ctx, null, 0, 0, 10);
  assert.equal(ctx.depth, 0);
  // Bots: emblema estable que sale del nombre y usa símbolos con dibujo
  const bot = { name: 'Borgonia', color: [40, 120, 200] };
  const a = emblemFor(bot);
  assert.ok(SYMBOLS[a.symbol] && SHAPES[a.shape]);
  assert.equal(emblemFor({ name: 'Borgonia', color: [40, 120, 200] }).symbol, a.symbol);
});
