# Rendimiento: perfilado en el navegador

Generado por `node herramientas/perfilado.cjs` · compilación `99637ba` · Chromium sin interfaz en la máquina de desarrollo (sin GPU real). Sirve para comparar antes y después, no como medida de dispositivos reales.

Metas internas del plan (no son mediciones): p95 del fotograma ≤ 16,7 ms en el ordenador y ≤ 33,3 ms en el perfil móvil de 30 fps; en la web, LCP ≤ 2,5 s y CLS ≤ 0,1.

## Ordenador (1440×860)

Arranque hasta el menú: 2.9 s · LCP 0.64 s · CLS 0.004 · respuesta a un toque en el menú ≈ 83 ms · sin errores

| Tramo | fps | fotograma p50 / p95 / p99 (ms) | tareas largas (máx.) | simulación por llamada p50 / p95 (ms) | dibujo por fotograma p50 / p95 (ms) | memoria (MB) | naciones vivas | edificios |
|---|---|---|---|---|---|---|---|---|
| Portada (10 s) | 47 | 16.7 / 33.4 / 50 | 0 (0 ms) | 0 / 0 | 0 / 0 | 273 | — | — |
| Partida: primeros segundos (15 s) | 45 | 16.7 / 33.4 / 33.5 | 0 (0 ms) | 4 / 4.1 | 3.3 / 6.3 | 273 | 391 | 91 |
| Partida avanzada, minuto ~10 (15 s) | 54 | 16.7 / 33.4 / 50 | 6 (63 ms) | 3.2 / 7.3 | 2.7 / 5.7 | 273 | 24 | 266 |

## Móvil (Pixel 7, CPU ×4 más lenta)

Arranque hasta el menú: 5.3 s · LCP 4.15 s · CLS 0.001 · respuesta a un toque en el menú ≈ 382 ms · sin errores

| Tramo | fps | fotograma p50 / p95 / p99 (ms) | tareas largas (máx.) | simulación por llamada p50 / p95 (ms) | dibujo por fotograma p50 / p95 (ms) | memoria (MB) | naciones vivas | edificios |
|---|---|---|---|---|---|---|---|---|
| Portada (10 s) | 52 | 16.7 / 33.4 / 50.1 | 4 (118 ms) | 0 / 0 | 0 / 0 | 117 | — | — |
| Partida: primeros segundos (15 s) | 35 | 33.3 / 50 / 66.6 | 12 (77 ms) | 6 / 12.7 | 8.6 / 18.1 | 117 | 391 | 91 |
| Partida avanzada, minuto ~10 (15 s) | 28 | 33.3 / 66.7 / 133.4 | 48 (163 ms) | 4.4 / 16.4 | 11.3 / 22.6 | 117 | 27 | 251 |

