# Rendimiento: perfilado en el navegador

Generado por `node herramientas/perfilado.cjs` · compilación `99a75b5` · Chromium sin interfaz en la máquina de desarrollo (sin GPU real). Sirve para comparar antes y después, no como medida de dispositivos reales.

Metas internas del plan (no son mediciones): p95 del fotograma ≤ 16,7 ms en el ordenador y ≤ 33,3 ms en el perfil móvil de 30 fps; en la web, LCP ≤ 2,5 s y CLS ≤ 0,1.

## Ordenador (1440×860)

Arranque hasta el menú: 5.3 s · LCP 0.65 s · CLS 0.022 · respuesta a un toque en el menú ≈ 21 ms · sin errores

| Tramo | fps | fotograma p50 / p95 / p99 (ms) | tareas largas (máx.) | simulación por llamada p50 / p95 (ms) | dibujo por fotograma p50 / p95 (ms) | memoria (MB) | naciones vivas | edificios |
|---|---|---|---|---|---|---|---|---|
| Portada (10 s) | 54 | 16.7 / 33.3 / 33.4 | 0 (0 ms) | 0 / 0 | 0 / 0 | 159 | — | — |
| Partida: primeros segundos (15 s) | 55 | 16.7 / 33.3 / 33.4 | 1 (60 ms) | 4 / 4.1 | 4.7 / 7.4 | 159 | 391 | 90 |
| Partida avanzada, minuto ~10 (15 s) | 59 | 16.7 / 16.8 / 33.3 | 0 (0 ms) | 4.7 / 9.2 | 3.6 / 6.3 | 159 | 35 | 316 |

## Móvil (Pixel 7, CPU ×4 más lenta)

Arranque hasta el menú: 15.4 s · LCP 14.16 s · CLS 0.074 · respuesta a un toque en el menú ≈ 31 ms · sin errores

| Tramo | fps | fotograma p50 / p95 / p99 (ms) | tareas largas (máx.) | simulación por llamada p50 / p95 (ms) | dibujo por fotograma p50 / p95 (ms) | memoria (MB) | naciones vivas | edificios |
|---|---|---|---|---|---|---|---|---|
| Portada (10 s) | 60 | 16.7 / 16.7 / 16.8 | 0 (0 ms) | 0 / 0 | 0 / 0 | 159 | — | — |
| Partida: primeros segundos (15 s) | 27 | 33.3 / 50.1 / 66.7 | 31 (120 ms) | 9.7 / 12.7 | 13.7 / 22.1 | 159 | 391 | 90 |
| Partida avanzada, minuto ~10 (15 s) | 30 | 33.3 / 50.1 / 100 | 33 (124 ms) | 5.5 / 21.2 | 12.1 / 21.8 | 159 | 32 | 315 |

