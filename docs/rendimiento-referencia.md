# Rendimiento: medida de referencia

Generado por `node herramientas/referencia.cjs` · compilación `059d34c` · partida rápida con la semilla 7, salida recomendada y sin tocar nada. Chromium sin interfaz en la máquina de desarrollo (sin gráfica): vale para comparar una compilación con otra, no como medida de un equipo real.

Simulación: milisegundos por turno en los 100 turnos siguientes al indicado. Dibujo: milisegundos de `Renderer.draw` por fotograma con la partida parada (solo JavaScript; lo que tarda el navegador en llevar el lienzo a la pantalla no entra).

## Ordenador (1440×860)

| Momento | naciones vivas | edificios | simulación p50 / p95 / máx. (ms) | dibujo, mapa entero p50 / p95 (ms) | dibujo, de cerca p50 / p95 (ms) | memoria (MB) |
|---|---|---|---|---|---|---|
| Turno 300 (medio minuto) | 391 | 91 | 7.9 / 11.4 / 14.3 | 7.9 / 9.5 | 2.7 / 4.4 | 561 |
| Turno 6000 (minuto 10) | 30 | 268 | 2.7 / 5.7 / 7.6 | 10.8 / 13.4 | 4.4 / 7.5 | 561 |

## Móvil (Pixel 7, CPU ×4 más lenta)

| Momento | naciones vivas | edificios | simulación p50 / p95 / máx. (ms) | dibujo, mapa entero p50 / p95 (ms) | dibujo, de cerca p50 / p95 (ms) | memoria (MB) |
|---|---|---|---|---|---|---|
| Turno 300 (medio minuto) | 391 | 91 | 47.9 / 67 / 83 | 11.9 / 28.1 | 8.2 / 13.7 | 527 |
| Turno 6000 (minuto 10) | 30 | 268 | 12.1 / 21.4 / 35.9 | 25.3 / 85.4 | 11.8 / 33.3 | 527 |

