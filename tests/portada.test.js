// Fondo de la partida pública en la portada: el mapa de la partida llena el hueco
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CoverArt, coverSpot, regionCrop } from '../src/portada.js';
import { REAL_MAP_BOUNDS } from '../src/config.js';

// Un mundo como el de la portada (solo cuentan su tamaño y sus latitudes)
const WORLD = { w: 2000, h: 1000, lat: REAL_MAP_BOUNDS.mundo.lat };
// La miniatura se ve entera, al lado del reloj y los datos de la partida.
const card = (w, h) => ({ W: w * 2, H: h * 2, spot: coverSpot() });
const LAYOUTS = {
  ordenador: card(158, 100),
  ordenadorEstrecho: card(102, 100),
  tableta: card(160, 100),
  movil: card(78, 84),
  movilPequeno: card(55, 84),
  horizontal: card(120, 84),
};

/** La región en píxeles del lienzo: [x0, y0, x1, y1]. */
function regionOnCanvas(crop, W) {
  const k = W / ((crop.x1 - crop.x0) * WORLD.w);
  const a = crop.area;
  return [(a.x0 - crop.x0) * WORLD.w * k, (a.y0 - crop.y0) * WORLD.h * k, (a.x1 - crop.x0) * WORLD.w * k, (a.y1 - crop.y0) * WORLD.h * k];
}

test('el mapa de cada partida llena el hueco de la portada sin perder más de un 10 %', () => {
  for (const [lay, { W, H, spot }] of Object.entries(LAYOUTS)) {
    const s = [spot.x0 * W, spot.y0 * H, spot.x1 * W, spot.y1 * H];
    for (const [id, bounds] of Object.entries(REAL_MAP_BOUNDS)) {
      const crop = regionCrop(WORLD, bounds, W, H, spot);
      const r = regionOnCanvas(crop, W);
      const eps = 0.5;
      // De lado a lado en al menos un eje: no queda un recuadro pequeño en medio
      const coversX = r[0] <= s[0] + eps && r[2] >= s[2] - eps;
      const coversY = r[1] <= s[1] + eps && r[3] >= s[3] - eps;
      assert.ok(coversX || coversY, `${id} en ${lay}: no llena el hueco (${r.map(Math.round)} / ${s.map(Math.round)})`);
      // Y de la región se ve casi todo, en el hueco
      for (const [a, b] of [[0, 2], [1, 3]]) {
        const len = r[b] - r[a];
        const seen = Math.min(r[b], s[b]) - Math.max(r[a], s[a]);
        assert.ok(seen >= Math.min(len, s[b] - s[a]) * 0.9 - eps || seen >= len * 0.9 - eps, `${id} en ${lay}: se ve poco de la región`);
        assert.ok(seen / len >= 0.89, `${id} en ${lay}: recorta más de un 10 % (${(seen / len).toFixed(2)})`);
      }
    }
  }
});

test('la región no se va del hueco aunque esté en el borde del mundo', () => {
  // Sudamérica toca el sur del mundo: antes el recorte subía para no salirse y la región bajaba bajo la ficha
  const { W, H, spot } = LAYOUTS.movilPequeno;
  const crop = regionCrop(WORLD, REAL_MAP_BOUNDS.sudamerica, W, H, spot);
  const r = regionOnCanvas(crop, W);
  const mid = (r[1] + r[3]) / 2;
  assert.ok(mid > spot.y0 * H && mid < spot.y1 * H, `centro de Sudamérica en y=${Math.round(mid)}, fuera de ${spot.y0 * H}–${spot.y1 * H}`);
});

test('durante la partida el mapa de la portada suelta el mundo (23 MB) y al volver lo recupera', () => {
  // Un lienzo de mentira: aquí importa quién guarda los datos, no el dibujo
  const lienzo = () => {
    const nada = () => {};
    const ctx = new Proxy({}, { get: (_, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nada), set: () => true });
    return { width: 64, height: 40, getContext: () => ctx };
  };
  const antes = globalThis.document;
  const estilo = globalThis.window;
  globalThis.document = { createElement: lienzo, body: { classList: { contains: () => true } } };
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  try {
    const w = 120;
    const h = 60;
    const mundo = () => ({ w, h, terrain: new Uint8Array(w * h).fill(1), relief: null, river: null, tileKm: 5, lat: [-55, 72] });
    const c = new CoverArt(lienzo(), mundo(), { crop: { x0: 0.2, x1: 0.6, y0: 0.1 } });
    const vista = c.view;
    c.suelta();
    assert.equal(c.data, null);
    // Sin datos no se pinta nada nuevo, pero la imagen de siempre sigue ahí y nada falla
    c.setCrop({ x0: 0.5, x1: 0.9, y0: 0.2 });
    c.prepare({ x0: 0.4, x1: 0.8, y0: 0.2 });
    assert.equal(c.resize(80, 40, null), false);
    c.start();
    c.stop();
    c.draw();
    assert.equal(c.view, vista);
    // De vuelta: con los datos puede cambiar de región y de tamaño
    c.recibe(mundo());
    c.setCrop({ x0: 0.5, x1: 0.9, y0: 0.2 });
    assert.notEqual(c.view, vista);
    assert.equal(c.resize(80, 40, { x0: 0.5, x1: 0.9, y0: 0.2 }), true);
  } finally {
    globalThis.document = antes;
    globalThis.window = estilo;
  }
});
