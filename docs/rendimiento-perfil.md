# Rendimiento: perfilado en el navegador

Generado por `node herramientas/perfilado.cjs` · compilación `960e854` · Chromium sin interfaz en la máquina de desarrollo (sin GPU real). Sirve para comparar antes y después, no como medida de dispositivos reales.

Metas internas del plan (no son mediciones): p95 del fotograma ≤ 16,7 ms en el ordenador y ≤ 33,3 ms en el perfil móvil de 30 fps; en la web, LCP ≤ 2,5 s y CLS ≤ 0,1.

## Ordenador (1440×860)

Arranque hasta el menú: 2.5 s · LCP 0.65 s · CLS 0.016 · respuesta a un toque en el menú ≈ 52 ms · sin errores

| Tramo | fps | fotograma p50 / p95 / p99 (ms) | tareas largas (máx.) | simulación por llamada p50 / p95 (ms) | dibujo por fotograma p50 / p95 (ms) | memoria (MB) | naciones vivas | edificios |
|---|---|---|---|---|---|---|---|---|
| Portada (10 s) | 53 | 16.7 / 33.3 / 33.4 | 0 (0 ms) | 0 / 0 | 0 / 0 | 307 | — | — |
| Partida: primeros segundos (15 s) | 39 | 33.2 / 33.4 / 50 | 1 (84 ms) | 4 / 4.2 | 3.9 / 8.9 | 307 | 391 | 91 |
| Partida avanzada, minuto ~10 (15 s) | 58 | 16.7 / 16.8 / 33.4 | 0 (0 ms) | 4.5 / 8.1 | 3 / 5.3 | 307 | 36 | 292 |

## Móvil (Pixel 7, CPU ×4 más lenta)

Arranque hasta el menú: 4.3 s · LCP 2.91 s · CLS 0.116 · respuesta a un toque en el menú ≈ 38 ms · sin errores

| Tramo | fps | fotograma p50 / p95 / p99 (ms) | tareas largas (máx.) | simulación por llamada p50 / p95 (ms) | dibujo por fotograma p50 / p95 (ms) | memoria (MB) | naciones vivas | edificios |
|---|---|---|---|---|---|---|---|---|
| Portada (10 s) | 57 | 16.7 / 16.8 / 50 | 5 (109 ms) | 0 / 0 | 0 / 0 | 169 | — | — |
| Partida: primeros segundos (15 s) | 22 | 49.9 / 66.7 / 83.3 | 63 (164 ms) | 12 / 12.9 | 11.7 / 23.1 | 169 | 391 | 91 |
| Partida avanzada, minuto ~10 (15 s) | 28 | 33.3 / 66.7 / 100 | 49 (113 ms) | 7.6 / 21.8 | 10.9 / 23.7 | 169 | 29 | 295 |

