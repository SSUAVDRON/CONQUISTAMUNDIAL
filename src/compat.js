// Lo que les falta a los navegadores de hace unos años y se puede suplir (el
// iPhone 7, por ejemplo, se quedó en Safari 15). Lo que no tiene arreglo lo
// mira antes el script «comprobar-navegador» de index.html, que avisa.

/** Radios de las cuatro esquinas (desde arriba a la izquierda, como las agujas del reloj), con las reglas del estándar. */
function radios(r, w, h) {
  const l = (Array.isArray(r) ? r : [r ?? 0]).map((x) => Math.max(0, Number(x && typeof x === 'object' ? x.x : x) || 0));
  const [a, b = a, c = a, d = b] = l;
  // Si dos esquinas seguidas no caben en su lado, se encogen todas por igual
  const k = Math.min(1, w / (a + b || 1), w / (c + d || 1), h / (a + d || 1), h / (b + c || 1));
  return [a, b, c, d].map((x) => x * k);
}

/** Rectángulo de esquinas redondas con arcos (roundRect: Safari 16, Chrome 99, Firefox 112). */
function roundRect(x, y, w, h, r) {
  const [a, b, c, d] = radios(r, Math.abs(w), Math.abs(h));
  const sx = Math.sign(w) || 1;
  const sy = Math.sign(h) || 1;
  this.moveTo(x + a * sx, y);
  this.lineTo(x + w - b * sx, y);
  this.arcTo(x + w, y, x + w, y + b * sy, b);
  this.lineTo(x + w, y + h - c * sy);
  this.arcTo(x + w, y + h, x + w - c * sx, y + h, c);
  this.lineTo(x + d * sx, y + h);
  this.arcTo(x, y + h, x, y + h - d * sy, d);
  this.lineTo(x, y + a * sy);
  this.arcTo(x, y, x + a * sx, y, a);
  this.closePath();
}

/** Completa el navegador `g` con lo que no traiga (lo que ya trae no se toca). */
export function suplir(g = globalThis) {
  if (!g.Object.hasOwn) g.Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  for (const C of [g.CanvasRenderingContext2D, g.OffscreenCanvasRenderingContext2D, g.Path2D]) {
    if (C && !C.prototype.roundRect) C.prototype.roundRect = roundRect;
  }
}
