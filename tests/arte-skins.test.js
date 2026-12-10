// Tests del escaparate de los aspectos del mapa (edificios, barcos y bombas)
// y de los dibujos nuevos de buques, lanchas, misiles y cofres: se importan
// sin DOM, cada aspecto se dibuja a todos los tamaños sobre un lienzo de
// mentira sin dejar números rotos (NaN) ni un save() sin su restore(), cada
// cofre se distingue por su remate y la tienda enseña lo que trae cada uno.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SKIN_CATS, drawSkinShowcase, skinShowcase } from '../src/arte-skins.js';
import { drawTransport, drawWarship } from '../src/barcos.js';
import { drawMissileSprite } from '../src/fx.js';
import { drawReward } from '../src/arte-progreso.js';
import { BOMB_SKINS, BUILDING_SKINS, SHIP_SKINS } from '../src/skins.js';
import { COFRES } from '../src/catalogo.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), 'utf8');

/**
 * Contexto 2D de mentira: acepta cualquier orden del lienzo, apunta las
 * llamadas y comprueba que los números son finitos, que no hay radios
 * negativos y cuántos save() quedan abiertos.
 */
function fakeCtx() {
  const calls = [];
  let depth = 0;
  let minDepth = 0;
  const numeros = (name, args) => {
    for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${name}(${args.join(', ')}) con un número no finito`);
  };
  const base = {
    calls,
    canvas: { width: 300, height: 300 },
    globalAlpha: 1,
    lineWidth: 1,
    get depth() {
      return depth;
    },
    get minDepth() {
      return minDepth;
    },
    measureText: (t) => ({ width: String(t).length * 6 }),
  };
  return new Proxy(base, {
    get(obj, prop) {
      if (prop in obj) return obj[prop];
      if (typeof prop !== 'string') return undefined;
      // Lo que no es una orden son propiedades de estilo (se leen tal como se pusieron)
      if (/^(fill|stroke)Style$|^line(Width|Cap|Join|DashOffset)$|^global|^shadow|^font$|^text(Align|Baseline)$|^imageSmoothing|^filter$|^miterLimit$/.test(prop)) return undefined;
      return (...args) => {
        numeros(prop, args);
        if (prop === 'save') depth++;
        if (prop === 'restore') {
          depth--;
          minDepth = Math.min(minDepth, depth);
        }
        if (prop === 'arc' && args[2] < 0) assert.fail('arc con radio negativo');
        if (prop === 'ellipse' && (args[2] < 0 || args[3] < 0)) assert.fail('ellipse con radio negativo');
        calls.push(prop);
        if (/^create(Linear|Radial|Conic)Gradient$/.test(prop)) {
          return {
            addColorStop(o) {
              assert.ok(o >= 0 && o <= 1, `parada de color fuera de 0-1: ${o}`);
            },
          };
        }
        return undefined;
      };
    },
    set(obj, prop, value) {
      if (typeof value === 'number') assert.ok(Number.isFinite(value), `${String(prop)} = ${value}`);
      obj[prop] = value;
      return true;
    },
  });
}

// Los módulos ya se han importado (sin DOM: las importaciones van antes que
// esto). Para dibujar, el misil pide lienzos pequeños donde guarda su llama
// ya pintada: se los da un documento de mentira.
const sinDom = typeof document === 'undefined';
// Los pictogramas de los edificios son trazados guardados (Path2D): aquí, de mentira
globalThis.Path2D ??= class {
  moveTo() {}
  lineTo() {}
  rect() {}
  arc() {}
  ellipse() {}
  quadraticCurveTo() {}
  bezierCurveTo() {}
  closePath() {}
  addPath() {}
  roundRect() {}
};
globalThis.DOMMatrix ??= class {
  translate() {
    return this;
  }
  rotate() {
    return this;
  }
  scale() {
    return this;
  }
};
if (sinDom) {
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, style: {}, setAttribute() {}, getContext: () => fakeCtx() }),
  };
}

/** Se dibujó algo, cada save() se cerró y no se cerró ninguno de más. */
function sano(ctx, que) {
  assert.ok(ctx.calls.length > 0, `${que}: no dibuja nada`);
  assert.equal(ctx.depth, 0, `${que}: save() sin su restore()`);
  assert.equal(ctx.minDepth, 0, `${que}: restore() de más`);
}

const POR_CAT = { edificios: BUILDING_SKINS, barcos: SHIP_SKINS, bombas: BOMB_SKINS };
const TAMANOS = [[150, 100], [100, 100], [84, 56], [56, 56], [380, 214]];

test('el escaparate se importa sin DOM y cubre los tres aspectos del mapa', () => {
  assert.ok(sinDom, 'los módulos se importaron sin documento');
  assert.deepEqual([...SKIN_CATS].sort(), ['barcos', 'bombas', 'edificios']);
  // El lienzo ya pintado: al doble de resolución y con su tamaño en pantalla
  const c = skinShowcase('barcos', null, 100, '#3d9cff', 1.5);
  assert.deepEqual([c.width, c.height, c.style.width, c.style.height, c.className], [300, 200, '150px', '100px', 'skin-escena']);
});

test('cada aspecto de edificios, barcos y bombas tiene su escena a todos los tamaños', () => {
  for (const [cat, lista] of Object.entries(POR_CAT)) {
    assert.ok(lista.length >= 6, `${cat}: faltan aspectos`);
    for (const skin of lista) {
      for (const [w, h] of TAMANOS) {
        const ctx = fakeCtx();
        drawSkinShowcase(ctx, cat, skin.look, w, h, '#3d9cff');
        sano(ctx, `${cat}/${skin.id} a ${w}×${h}`);
      }
    }
  }
});

test('una categoría sin escaparate no dibuja nada', () => {
  const ctx = fakeCtx();
  drawSkinShowcase(ctx, 'marcos', null, 100, 100, '#3d9cff');
  assert.equal(ctx.calls.length, 0);
});

test('el buque se dibuja con cada aspecto a todos los tamaños, quieto, navegando y disparando', () => {
  for (const skin of SHIP_SKINS) {
    for (const r of [4, 7, 9, 11, 13, 21, 60]) {
      for (const [aim, moving] of [[null, 0], [null, 1], [1.2, 0.5]]) {
        const ctx = fakeCtx();
        drawWarship(ctx, 100, 100, 0.7, r, '#3d9cff', r > 10, aim, moving, { look: skin.look });
        sano(ctx, `buque ${skin.id} r=${r}`);
      }
    }
  }
});

test('el buque guarda su sombra aparte: solo la sombra, o el buque sin ella', () => {
  const todo = fakeCtx();
  drawWarship(todo, 0, 0, 0, 21, '#3d9cff', false, null, 0, {});
  const sombra = fakeCtx();
  drawWarship(sombra, 0, 0, 0, 21, '#3d9cff', false, null, 0, { only: 'shadow' });
  const sin = fakeCtx();
  drawWarship(sin, 0, 0, 0, 21, '#3d9cff', false, null, 0, { shadow: false });
  sano(sombra, 'solo la sombra');
  sano(sin, 'sin sombra');
  const rellenos = (c) => c.calls.filter((m) => m === 'fill').length;
  assert.equal(rellenos(sombra), 1, 'la sombra es un solo relleno');
  assert.equal(rellenos(sin), rellenos(todo) - 1, 'sin sombra: un relleno menos');
});

test('de cerca el buque lleva más detalle que de lejos (puente, chimenea y torres dobles)', () => {
  const ordenes = (r) => {
    const ctx = fakeCtx();
    drawWarship(ctx, 0, 0, 0, r, '#3d9cff', false, null, 0, { shadow: false });
    return ctx.calls.length;
  };
  assert.ok(ordenes(21) > ordenes(11), 'a 21 px, más que a 11');
  assert.ok(ordenes(11) > ordenes(6), 'a 11 px, más que a 6');
});

test('cada aspecto de barcos deja su marca en el casco (no es solo otro color)', () => {
  const ordenes = (look) => {
    const ctx = fakeCtx();
    drawWarship(ctx, 0, 0, 0, 21, '#3d9cff', false, null, 0, { look, shadow: false });
    return ctx.calls.length;
  };
  const base = ordenes(null);
  for (const skin of SHIP_SKINS) {
    if (!skin.look) continue;
    assert.ok(skin.look.detail, `${skin.id}: sin detalle propio`);
    assert.ok(ordenes(skin.look) > base, `${skin.id}: no añade nada al casco`);
  }
  assert.equal(new Set(SHIP_SKINS.filter((s) => s.look).map((s) => s.look.detail)).size, SHIP_SKINS.length - 1, 'cada uno, un detalle distinto');
});

test('la lancha se dibuja con cada aspecto a todos los tamaños', () => {
  for (const skin of SHIP_SKINS) {
    for (const len of [5, 8, 12, 16, 22, 30, 90]) {
      const ctx = fakeCtx();
      drawTransport(ctx, 50, 50, -0.4, len, '#3d9cff', len > 20, 1, skin.look);
      sano(ctx, `lancha ${skin.id} len=${len}`);
    }
  }
});

test('el misil se dibuja con cada aspecto, pequeño y grande', () => {
  for (const skin of BOMB_SKINS) {
    for (const len of [10, 18, 26, 60, 140]) {
      const ctx = fakeCtx();
      drawMissileSprite(ctx, 80, 80, -0.6, len, '#3d9cff', 3.7, skin.look);
      sano(ctx, `misil ${skin.id} len=${len}`);
    }
  }
  // De cerca lleva más piezas (aletas, juntas, brillo) que de lejos
  const ordenes = (len) => {
    const ctx = fakeCtx();
    drawMissileSprite(ctx, 0, 0, 0, len, '#3d9cff', 0, null);
    return ctx.calls.length;
  };
  assert.ok(ordenes(60) > ordenes(14));
});

test('cada cofre se distingue por su remate, no solo por el color', () => {
  const firma = (kind, opts = {}) => {
    const ctx = fakeCtx();
    drawReward(ctx, kind, 50, 50, 100, opts);
    sano(ctx, kind);
    return ctx.calls.join(',');
  };
  const cofres = ['cofre-suministros', 'cofre-campana', 'cofre-comandante', 'cofre-temporada'];
  const cerrados = cofres.map((k) => firma(k));
  assert.equal(new Set(cerrados).size, cofres.length, 'los cuatro cofres cerrados se dibujan distinto');
  // Abierto, el remate se va con la tapa: menos órdenes de tapa, y sigue cerrando sus save()
  for (const k of cofres) firma(k, { abierto: true });
  const arte = fuente('src/arte-progreso.js');
  for (const adorno of ['clavos', 'alas', 'corona', 'llama']) assert.match(arte, new RegExp(`adorno: '${adorno}'`), `falta el remate ${adorno}`);
});

test('la tienda enseña lo que trae cada cofre: sus monedas y la probabilidad de cada rareza', () => {
  const ui = fuente('src/progreso-ui.js');
  assert.match(ui, /monedas: def\.monedas/, 'la ficha del cofre lleva sus monedas');
  assert.match(ui, /class: 'td-trae'/, 'pastillas de contenido en la ficha');
  assert.match(ui, /td-trae-monedas/);
  for (const [id, def] of Object.entries(COFRES)) {
    assert.ok(Array.isArray(def.monedas) && def.monedas[0] <= def.monedas[1], `${id}: monedas [mín, máx]`);
    const suma = Object.values(def.probabilidades || {}).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(suma - 1) < 1e-9, `${id}: las probabilidades suman 1`);
  }
  const css = fuente('css/estilo.css');
  for (const cls of ['.td-trae', '.td-trae-corte', '.pz-premio-rayos', '.pz-premio-pie.nuevo', '.pz-premio-pie.repe', '.compra-mapa-caja']) {
    assert.ok(css.includes(cls), `falta el estilo ${cls}`);
  }
});

test('la colección, la tienda y los cofres pintan los aspectos del mapa con su escena', () => {
  const home = fuente('src/home.js');
  assert.match(home, /SKIN_CATS\.has\(item\.cat\)\) return skinShowcase\(/, 'el icono grande es la escena');
  assert.match(home, /new TerritoryPreview\(c, \{ labels: true, focus: item\.cat \}\)/, 'la vista previa es el territorio en vivo');
  // La caja del buque ya pintado deja sitio a lo que sobresale del casco
  const render = fuente('src/render.js');
  assert.match(render, /back: mv \? R \* 2\.5 : glow \? R \* 1\.9 : R \* 1\.1, front: glow \? R \* 1\.9 : R \* 1\.06/);
});
