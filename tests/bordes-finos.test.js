// Fronteras suaves de cerca (src/bordes-finos.js) y cómo las usa el dibujo.
// Lo que se comprueba:
//  · lo liso y las fronteras rectas no cambian; una diagonal de escalones de
//    una casilla pasa a escalones de media (una pasada) o de un cuarto (dos);
//  · de dos colores que se tocan solo uno recorta al otro (si recortaran los
//    dos, el escalón quedaba igual, solo desplazado);
//  · un bloque casa sin costura con sus vecinos: da lo mismo que calcular el
//    mapa entero, también en el borde que usa el suavizado;
//  · en el borde del mapa no se lee fuera;
//  · es solo dibujo: la partida no lo importa, y si el equipo no puede con
//    ello se quita solo (primero el filtro, luego la capa), antes de bajar la
//    resolución.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FINE_HALO, fineBlock, fineMargin, fineSize, scale2x } from '../src/bordes-finos.js';

const lee = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

/** El bloque suave de un trozo del mapa: { out, ow, oh, m (margen), k (píxeles por casilla) }. */
function bloque(P, W, H, bx, by, cw, ch, passes = 1) {
  const [ow, oh] = fineSize(cw, ch, passes);
  const [tw, th] = fineSize(cw, ch, 1);
  const out = new Uint32Array(ow * oh);
  fineBlock(P, W, H, bx, by, cw, ch, out, passes, new Uint32Array(tw * th));
  return { out, ow, oh, m: fineMargin(passes), k: passes > 1 ? 4 : 2 };
}

/** Mapa de W × H casillas con el color que diga `f(x, y)`. */
function mapa(W, H, f) {
  const P = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) P[y * W + x] = f(x, y);
  return P;
}

/** Números al azar repetibles (los tests no dependen de la suerte). */
function azar(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Un mapa con manchas de varios colores (fronteras de todas las formas). */
function manchas(W, H, semilla, colores = 5) {
  const r = azar(semilla);
  const focos = Array.from({ length: 14 }, () => ({ x: r() * W, y: r() * H, c: 1 + Math.floor(r() * colores) }));
  return mapa(W, H, (x, y) => {
    let mejor = focos[0];
    let d0 = Infinity;
    for (const f of focos) {
      const d = (f.x - x) ** 2 + (f.y - y) ** 2;
      if (d < d0) {
        d0 = d;
        mejor = f;
      }
    }
    return mejor.c;
  });
}

test('tamaños: 2 píxeles por casilla con una pasada, 4 con dos, más el margen', () => {
  assert.equal(FINE_HALO, 1);
  assert.deepEqual(fineSize(64, 64, 1), [132, 132]);
  assert.deepEqual(fineSize(64, 40, 2), [264, 168]);
  assert.equal(fineMargin(1), 2);
  assert.equal(fineMargin(2), 4);
});

test('lo liso se queda liso, también en la esquina del mapa (no se lee fuera)', () => {
  const P = mapa(6, 5, () => 7);
  for (const passes of [1, 2]) {
    const b = bloque(P, 6, 5, 0, 0, 6, 5, passes);
    assert.ok(b.out.every((v) => v === 7), `pasadas ${passes}`);
  }
});

test('una frontera recta no cambia', () => {
  for (const f of [(x) => (x < 5 ? 3 : 9), (x, y) => (y < 4 ? 9 : 3)]) {
    const P = mapa(10, 8, f);
    for (const passes of [1, 2]) {
      const { out, ow, m, k } = bloque(P, 10, 8, 0, 0, 10, 8, passes);
      for (let y = 0; y < 8 * k; y++) for (let x = 0; x < 10 * k; x++) assert.equal(out[(y + m) * ow + x + m], f((x / k) | 0, (y / k) | 0));
    }
  }
});

test('una diagonal pasa de escalones de una casilla a escalones de media (o de un cuarto)', () => {
  const W = 12;
  for (const [a, b] of [[1, 2], [2, 1]]) {
    const P = mapa(W, W, (x, y) => (x > y ? b : a));
    for (const passes of [1, 2]) {
      const { out, ow, m, k } = bloque(P, W, W, 0, 0, W, W, passes);
      // Dónde empieza el segundo color en cada fila de la salida
      const corte = [];
      for (let y = 0; y < W * k; y++) {
        let x = 0;
        while (x < W * k && out[(y + m) * ow + x + m] === a) x++;
        corte.push(x);
      }
      // Lejos de las esquinas del mapa, la frontera avanza un píxel por fila:
      // sin suavizar avanzaría `k` píxeles cada `k` filas
      for (let y = 2 * k; y < (W - 2) * k; y++) assert.equal(corte[y + 1] - corte[y], 1, `colores ${a}/${b}, pasadas ${passes}, fila ${y}`);
    }
  }
});

test('solo recorta un color: el de valor mayor entra en el otro, nunca al revés', () => {
  const W = 40;
  const H = 30;
  for (const semilla of [1, 2, 3, 4]) {
    const P = manchas(W, H, semilla);
    const { out, ow, m } = bloque(P, W, H, 0, 0, W, H, 1);
    let cambiados = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = P[y * W + x];
        const vecinas = [P[y * W + Math.max(0, x - 1)], P[y * W + Math.min(W - 1, x + 1)], P[Math.max(0, y - 1) * W + x], P[Math.min(H - 1, y + 1) * W + x]];
        for (let j = 0; j < 2; j++) {
          for (let i = 0; i < 2; i++) {
            const v = out[(y * 2 + j + m) * ow + x * 2 + i + m];
            if (v === p) continue;
            cambiados++;
            assert.ok(v > p, `(${x}, ${y}) pasó de ${p} a ${v}, que es menor`);
            assert.ok(vecinas.includes(v), `(${x}, ${y}) tomó ${v}, que no es de una casilla vecina`);
          }
        }
      }
    }
    assert.ok(cambiados > 0, 'el mapa de prueba tiene esquinas que recortar');
  }
});

test('un bloque casa con sus vecinos: da lo mismo que calcular el mapa entero', () => {
  const W = 48;
  const H = 36;
  const P = manchas(W, H, 11, 6);
  for (const passes of [1, 2]) {
    const todo = bloque(P, W, H, 0, 0, W, H, passes);
    for (const [bx, by, cw, ch] of [[8, 5, 16, 12], [0, 0, 16, 16], [32, 20, 16, 16], [16, 0, 16, 9]]) {
      const b = bloque(P, W, H, bx, by, cw, ch, passes);
      const { k, m } = b;
      // El interior y un píxel más por cada lado (lo que lee el suavizado al estirarlo)
      for (let y = -1; y <= ch * k; y++) {
        for (let x = -1; x <= cw * k; x++) {
          const gx = bx * k + x;
          const gy = by * k + y;
          if (gx < 0 || gy < 0 || gx >= W * k || gy >= H * k) continue;
          assert.equal(b.out[(y + m) * b.ow + x + m], todo.out[(gy + m) * todo.ow + gx + m], `pasadas ${passes}, bloque ${bx},${by}, píxel ${x},${y}`);
        }
      }
    }
  }
});

test('la segunda pasada dobla la primera', () => {
  const W = 20;
  const H = 14;
  const P = manchas(W, H, 5);
  const una = bloque(P, W, H, 2, 2, 8, 6, 1);
  const dos = bloque(P, W, H, 2, 2, 8, 6, 2);
  const esperado = new Uint32Array(dos.ow * dos.oh);
  scale2x(una.out, una.ow, una.oh, 0, 0, una.ow, una.oh, esperado, 0);
  assert.deepEqual(dos.out, esperado);
});

test('es solo dibujo: la partida no lo usa y no hay azar ni reloj dentro', () => {
  const codigo = lee('src/bordes-finos.js');
  assert.ok(!/Math\.random|performance\.now|Date\.now/.test(codigo));
  assert.ok(!/^import /m.test(codigo), 'no depende de nada');
  assert.ok(!lee('src/game.js').includes('bordes-finos'));
  assert.ok(lee('src/render.js').includes("from './bordes-finos.js'"));
});

test('el dibujo lo usa solo de cerca y suelta las copias al alejarse o al acabar', () => {
  const r = lee('src/render.js');
  assert.match(r, /const fine = this\.options\.smooth !== false && z >= FINE_PX;/);
  assert.match(r, /this\.fineActive = fine;/);
  assert.match(r, /if \(fine\) this\._drawFine\(ctx, x0, y0, x1, y1, now, z\);/);
  // Sin copia lista de un trozo, se pinta el territorio de siempre (nunca un hueco)
  assert.match(r, /ctx\.drawImage\(f\.canvas, m, m, cw \* k, ch \* k, bx, by, cw, ch\);/);
  assert.match(r, /ctx\.drawImage\(this\.territoryCanvas, bx, by, cw, ch, bx, by, cw, ch\);/);
  assert.match(r, /if \(this\._fine\.size && now - this\._fineAt > FINE_IDLE_MS\) this\._fineFree\(\);/);
  // Cada trozo del territorio que cambia deja vieja su copia suave
  assert.match(r, /_fineStale\(\) \{/);
  assert.equal(r.split('this._fineStale()').length - 1, 2, 'al repintar el territorio entero (las dos maneras)');
  assert.equal(r.split('this._fineFree()').length - 1, 3, 'al alejarse, al recuperar los lienzos y al cerrar');
  // Las copias que ya no se ven se sueltan contando memoria (una de dos pasadas vale por cuatro)
  assert.match(r, /units \+= f\.passes > 1 \? 4 : 1;/);
  assert.match(r, /if \(units > FINE_KEEP\) \{/);
  // Un tope de trabajo por fotograma: lo que no cabe, al siguiente
  assert.match(r, /const FINE_BUDGET = COARSE \? 4 : 10;/);
  assert.match(r, /const FINE_MS = 2\.5;/);
});

test('si el equipo no puede, se quita solo: primero el filtro, luego la capa, y antes que la resolución', () => {
  const m = lee('src/main.js');
  const ini = m.indexOf('function adaptQuality(');
  assert.ok(ini > 0);
  const cuerpo = m.slice(ini, m.indexOf('\n}\n', ini));
  const plano = cuerpo.indexOf('quality.plain < 2 && quality.ema > 22 && state.renderer?.fineActive');
  const resolucion = cuerpo.indexOf("profile.ajustes.resolucion !== 'auto'");
  assert.ok(plano > 0 && resolucion > plano, 'el suavizado se suelta antes de tocar la resolución');
  assert.match(m, /smooth: a\.efectosMapa !== false && !quality\.lite && quality\.plain < 2,/);
  assert.match(m, /smoothFilter: quality\.plain < 1,/);
  // Cada partida empieza con todo puesto
  assert.match(m, /quality\.plain = 0;\s*\n?\s*quality\.plainMs = 0;/);
});

test('el lienzo del mapa es opaco en táctil (el navegador no lo mezcla con el fondo)', () => {
  assert.match(lee('src/render.js'), /this\.ctx = canvas\.getContext\('2d', \{ alpha: !COARSE \}\);/);
});
