// Fronteras suaves de cerca (solo dibujo). El territorio se guarda a un píxel
// por casilla; con el zoom cerca, cada casilla es un cuadrado de muchos
// píxeles y las fronteras salen a escalones. Aquí se dobla la resolución de un
// bloque del territorio recortando las esquinas de esos escalones, y el dibujo
// lo estira después con suavizado. La regla viene del «Scale2x» de los
// gráficos de píxeles (una esquina toma el color de sus dos vecinas cuando
// coinciden), con un cambio: de los dos colores que se tocan solo recorta uno
// (el de valor mayor entra en el otro). Con la regla original, en una
// diagonal cada color recortaba al otro y el escalón quedaba igual de grande,
// solo desplazado; así, una diagonal de escalones de una casilla pasa a
// escalones de media.
// No toca la partida: lee los colores ya pintados y devuelve otros.

/** Casillas de margen alrededor del bloque (para que los bloques casen sin costura al suavizar). */
export const FINE_HALO = 1;

/**
 * Píxeles de salida para un bloque de `cw` × `ch` casillas (con su margen):
 * con una pasada, 2 por casilla; con dos (muy de cerca), 4.
 */
export function fineSize(cw, ch, passes = 1) {
  const k = passes > 1 ? 4 : 2;
  return [(cw + 2 * FINE_HALO) * k, (ch + 2 * FINE_HALO) * k];
}

/** Píxeles de margen de la salida por cada lado (lo que se salta al dibujar el bloque). */
export function fineMargin(passes = 1) {
  return FINE_HALO * (passes > 1 ? 4 : 2);
}

/**
 * El bloque suave completo: una pasada (`tmp` no hace falta) o dos (la segunda
 * dobla la salida de la primera, que va a `tmp`). `out` mide fineSize(cw, ch, passes).
 */
export function fineBlock(P, W, H, bx, by, cw, ch, out, passes = 1, tmp = null) {
  if (passes < 2) return scale2x(P, W, H, bx, by, cw, ch, out);
  const w1 = (cw + 2 * FINE_HALO) * 2;
  const h1 = (ch + 2 * FINE_HALO) * 2;
  scale2x(P, W, H, bx, by, cw, ch, tmp);
  return scale2x(tmp, w1, h1, 0, 0, w1, h1, out, 0);
}

/**
 * Dobla el bloque (bx, by, cw × ch) de `P` (colores del mapa entero, `W` × `H`,
 * un valor de 32 bits por casilla) en `out`, de (cw + 2·halo)·2 píxeles de ancho: cada
 * casilla pasa a 2 × 2, con las esquinas de los escalones recortadas. Fuera
 * del mapa se repite la casilla del borde.
 */
export function scale2x(P, W, H, bx, by, cw, ch, out, halo = FINE_HALO) {
  const ow = (cw + 2 * halo) * 2;
  for (let ty = -halo; ty < ch + halo; ty++) {
    const y = by + ty < 0 ? 0 : by + ty >= H ? H - 1 : by + ty;
    const up = y > 0 ? -W : 0;
    const dn = y < H - 1 ? W : 0;
    let k = (ty + halo) * 2 * ow;
    for (let tx = -halo; tx < cw + halo; tx++, k += 2) {
      const x = bx + tx < 0 ? 0 : bx + tx >= W ? W - 1 : bx + tx;
      const i = y * W + x;
      const p = P[i];
      const a = P[i + up];
      const d = P[i + dn];
      const l = x > 0 ? P[i - 1] : p;
      const r = x < W - 1 ? P[i + 1] : p;
      if (a !== d && l !== r) {
        out[k] = l === a && a > p ? a : p;
        out[k + 1] = a === r && r > p ? r : p;
        out[k + ow] = d === l && l > p ? l : p;
        out[k + ow + 1] = r === d && d > p ? d : p;
      } else {
        out[k] = p;
        out[k + 1] = p;
        out[k + ow] = p;
        out[k + ow + 1] = p;
      }
    }
  }
  return out;
}
