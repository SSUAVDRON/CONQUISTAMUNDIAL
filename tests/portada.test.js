// Fondo de la partida pública en la portada: el mapa de la partida llena el hueco
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverSpot, regionCrop } from '../src/portada.js';
import { REAL_MAP_BOUNDS } from '../src/config.js';

// Un mundo como el de la portada (solo cuentan su tamaño y sus latitudes)
const WORLD = { w: 2000, h: 1000, lat: REAL_MAP_BOUNDS.mundo.lat };
// Los huecos de `_coverLayout` (src/home.js), con el lienzo al doble de la
// tarjeta: ordenador (alta), ordenador estrecho, tableta (franja ancha),
// móvil, iPhone SE y móvil en horizontal
const card = (w, h, stacked) => ({ W: w * 2, H: h * 2, spot: coverSpot(stacked, h) });
const LAYOUTS = {
  ordenador: card(552, 625, false),
  ordenadorEstrecho: card(440, 560, false),
  tableta: card(780, 420, true),
  movil: card(388, 420, true),
  movilPequeno: card(351, 400, true),
  horizontal: card(860, 300, true),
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
