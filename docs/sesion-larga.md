# Sesión larga: rendimiento y memoria

Generado por `node herramientas/sesion-larga.cjs` · compilación `8c3290f` · 30 min seguidos por perfil, a velocidad real, partida tras partida (el «jugador» lo lleva la IA difícil). Chromium sin interfaz en la máquina de desarrollo, sin GPU real: **no es un teléfono**. Sirve para ver si algo se degrada con el tiempo o se queda memoria colgada, y para comparar antes y después; los fps de un móvil de verdad hay que medirlos en el móvil (ajuste «Contador de fps», que también avisa si el juego va más lento que el reloj).

Presupuestos del documento: 60 fps en el ordenador (16,7 ms por fotograma) y 30 fps como mínimo en un móvil de gama media (33,3 ms); 30 minutos sin bloqueos, sin degradación progresiva y sin fuga de memoria.

## Móvil (Pixel 7, CPU ×4 más lenta)

- **Fotogramas:** 24 fps de mediana (el peor minuto, 18); p95 del fotograma 66,7 ms de mediana y 99,9 ms en el peor minuto. Dentro del presupuesto de 33,3 ms: 0 de 30 minutos.
- **Ritmo de la partida:** 83 % del tiempo real de mediana (el peor minuto, 41 %). Por debajo de 100, el equipo no da para los 10 turnos por segundo y el juego va más lento en vez de acumular retraso.
- **Bloqueos:** 0 de 30 minutos con alguna tarea de 200 ms o más (la más larga de la sesión, 166 ms).
- **Degradación:** p95 del primer tercio 75 ms → último tercio 66,7 ms; fps 20 → 23. (Cada partida pesa más según avanza; lo que importa es que una partida nueva vuelva a empezar ligera: se ve en la tabla.)
- **Memoria** (tras recoger la basura): de 401,9 MB en el minuto 1 a 416,1 MB en el 30; máximo 423,7 MB; tendencia 0 MB por minuto. En el menú, entre partidas: 67,8 MB → 341,8 MB → 340,3 MB.
- **Arranque de cada partida** (su primer minuto medido): 34 fps → 37 fps → 35 fps; p95 50 ms → 49,9 ms → 50 ms; memoria 401,9 MB → 404,8 MB → 404,6 MB; nodos de la página 5009 → 6117 → 5914.
- **Partidas jugadas:** 3. Errores de la página: ninguno.

| Min | Partida (su minuto) | fps | fotograma p50 / p95 / p99 (ms) | peor fotograma | tareas largas (máx.) | simulación p95 | dibujo p95 | ritmo | memoria (MB) | nodos | naciones vivas | edificios | barcos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 1 (0.4) | 34 | 33,3 / 50 / 66,7 | 133 ms | 62 (133 ms) | 12,7 ms | 19,5 ms | 49 % | 401,9 | 5009 | 391 | 91 | 0 |
| 2 | 1 (0.8) | 29 | 33,3 / 50,1 / 66,7 | 100 ms | 93 (87 ms) | 12,8 ms | 22,1 ms | 41 % | 402,6 | 5009 | 379 | 128 | 0 |
| 3 | 1 (1.5) | 28 | 33,3 / 66,6 / 83,2 | 133 ms | 162 (144 ms) | 12,7 ms | 27,2 ms | 70 % | 412,2 | 5009 | 315 | 156 | 3 |
| 4 | 1 (2.4) | 25 | 33,4 / 66,7 / 83,3 | 150 ms | 233 (148 ms) | 12,8 ms | 29,4 ms | 92 % | 412,6 | 5029 | 255 | 181 | 10 |
| 5 | 1 (3.2) | 18 | 50 / 99,9 / 116,7 | 133 ms | 485 (139 ms) | 15,6 ms | 41 ms | 77 % | 413,6 | 5043 | 214 | 202 | 18 |
| 6 | 1 (4.1) | 19 | 50 / 83,3 / 100 | 133 ms | 438 (125 ms) | 15,4 ms | 33,3 ms | 86 % | 414,8 | 5062 | 178 | 230 | 36 |
| 7 | 1 (4.9) | 18 | 50 / 83,4 / 100 | 117 ms | 523 (119 ms) | 15,1 ms | 36,3 ms | 79 % | 416 | 5113 | 146 | 260 | 60 |
| 8 | 1 (5.7) | 20 | 50 / 66,7 / 83,4 | 117 ms | 416 (118 ms) | 15,5 ms | 29,6 ms | 87 % | 417,1 | 5055 | 112 | 287 | 70 |
| 9 | 1 (6.6) | 20 | 50 / 83,3 / 100 | 150 ms | 394 (143 ms) | 15 ms | 31,9 ms | 89 % | 417,5 | 5028 | 78 | 290 | 57 |
| 10 | 1 (7.5) | 19 | 50 / 83,4 / 100 | 117 ms | 471 (117 ms) | 16,7 ms | 33,6 ms | 85 % | 418,5 | 5049 | 66 | 293 | 52 |
| 11 | 1 (8.3) | 18 | 50 / 83,4 / 100 | 133 ms | 569 (130 ms) | 17,3 ms | 35,1 ms | 83 % | 419,5 | 5068 | 55 | 289 | 64 |
| 12 | 1 (9.1) | 18 | 50 / 83,3 / 100 | 133 ms | 565 (146 ms) | 18,2 ms | 31,3 ms | 83 % | 420,4 | 5088 | 43 | 307 | 61 |
| 13 | 1 (10.1) | 22 | 50 / 66,7 / 83,4 | 117 ms | 347 (109 ms) | 14,8 ms | 27,9 ms | 96 % | 420,2 | 5072 | 37 | 308 | 58 |
| 14 | 1 (11.1) | 28 | 33,3 / 50,1 / 83,3 | 133 ms | 127 (142 ms) | 14,3 ms | 23,8 ms | 99 % | 421,7 | 5096 | 27 | 309 | 66 |
| 15 | 1 (12.1) | 26 | 33,4 / 50,1 / 66,8 | 100 ms | 124 (97 ms) | 13,4 ms | 23,8 ms | 99 % | 421,8 | 5070 | 22 | 300 | 61 |
| 16 | 1 (13.1) | 24 | 33,4 / 66,7 / 100 | 117 ms | 257 (107 ms) | 22,4 ms | 27,8 ms | 99 % | 422,9 | 5015 | 15 | 285 | 51 |
| 17 | 1 (13.6) | 42 | 16,7 / 50 / 66,7 | 200 ms | 102 (166 ms) | 17,3 ms | 29,7 ms | — | 423,7 | 5554 | 11 | 285 | 44 |
| 18 | 2 (0.4) | 37 | 33,3 / 49,9 / 50 | 117 ms | 16 (109 ms) | 12,7 ms | 16,6 ms | 50 % | 404,8 | 6117 | 391 | 91 | 0 |
| 19 | 2 (0.8) | 29 | 33,3 / 50 / 66,7 | 83 ms | 74 (69 ms) | 12,7 ms | 21,5 ms | 42 % | 405,5 | 6137 | 382 | 133 | 0 |
| 20 | 2 (1.3) | 26 | 33,4 / 50,1 / 66,7 | 100 ms | 130 (83 ms) | 12,7 ms | 23,1 ms | 67 % | 404,5 | 6097 | 328 | 157 | 0 |
| 21 | 2 (2) | 24 | 33,4 / 66,7 / 83,4 | 150 ms | 263 (138 ms) | 12,7 ms | 28,5 ms | 83 % | 415 | 6111 | 293 | 173 | 3 |
| 22 | 2 (2.8) | 20 | 50 / 83,3 / 100 | 167 ms | 431 (138 ms) | 14,7 ms | 36,3 ms | 81 % | 415,9 | 6126 | 242 | 208 | 26 |
| 23 | 2 (3.6) | 20 | 50 / 83,3 / 83,4 | 167 ms | 403 (135 ms) | 16,2 ms | 32,6 ms | 86 % | 416,4 | 6158 | 204 | 224 | 38 |
| 24 | 2 (4.5) | 19 | 50 / 83,3 / 100,1 | 117 ms | 505 (122 ms) | 15,4 ms | 33,9 ms | 84 % | 417,4 | 6163 | 181 | 252 | 54 |
| 25 | 2 (5.3) | 20 | 50 / 83,3 / 100 | 133 ms | 449 (128 ms) | 15,6 ms | 31,1 ms | 83 % | 418,5 | 5870 | 145 | 268 | 72 |
| 26 | 3 (0.4) | 35 | 33,3 / 50 / 50,1 | 83 ms | 26 (80 ms) | 12,7 ms | 16,8 ms | 47 % | 404,6 | 5914 | 391 | 91 | 0 |
| 27 | 3 (0.8) | 31 | 33,3 / 50 / 66,7 | 100 ms | 56 (104 ms) | 12,7 ms | 18,9 ms | 42 % | 405,9 | 5914 | 386 | 124 | 0 |
| 28 | 3 (1.3) | 32 | 33,3 / 50 / 66,6 | 100 ms | 61 (90 ms) | 12,6 ms | 19,2 ms | 71 % | 404,6 | 5907 | 332 | 148 | 0 |
| 29 | 3 (2.1) | 29 | 33,3 / 50,1 / 83,3 | 167 ms | 124 (166 ms) | 12,6 ms | 23,6 ms | 90 % | 415,5 | 5926 | 280 | 178 | 1 |
| 30 | 3 (2.9) | 22 | 49,9 / 66,7 / 83,4 | 167 ms | 317 (152 ms) | 13,2 ms | 30,8 ms | 88 % | 416,1 | 5941 | 218 | 208 | 16 |

## Ordenador (1440×860)

- **Fotogramas:** 57,5 fps de mediana (el peor minuto, 37); p95 del fotograma 16,8 ms de mediana y 50 ms en el peor minuto. Dentro del presupuesto de 16,7 ms: 18 de 30 minutos.
- **Ritmo de la partida:** 100 % del tiempo real de mediana (el peor minuto, 100 %). Por debajo de 100, el equipo no da para los 10 turnos por segundo y el juego va más lento en vez de acumular retraso.
- **Bloqueos:** 0 de 30 minutos con alguna tarea de 200 ms o más (la más larga de la sesión, 116 ms).
- **Degradación:** p95 del primer tercio 33,3 ms → último tercio 16,8 ms; fps 55 → 59. (Cada partida pesa más según avanza; lo que importa es que una partida nueva vuelva a empezar ligera: se ve en la tabla.)
- **Memoria** (tras recoger la basura): de 402,1 MB en el minuto 1 a 423,7 MB en el 30; máximo 425 MB; tendencia 0,3 MB por minuto. En el menú, entre partidas: 94,7 MB → 339,4 MB → 339,1 MB.
- **Arranque de cada partida** (su primer minuto medido): 60 fps → 60 fps → 60 fps; p95 16,8 ms → 16,7 ms → 16,7 ms; memoria 402,1 MB → 405,1 MB → 405,3 MB; nodos de la página 5009 → 6087 → 6217.
- **Partidas jugadas:** 3. Errores de la página: ninguno.

| Min | Partida (su minuto) | fps | fotograma p50 / p95 / p99 (ms) | peor fotograma | tareas largas (máx.) | simulación p95 | dibujo p95 | ritmo | memoria (MB) | nodos | naciones vivas | edificios | barcos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 1 (0.8) | 60 | 16,7 / 16,8 / 16,8 | 50 ms | 0 (0 ms) | 4,1 ms | 5,4 ms | 100 % | 402,1 | 5009 | 380 | 128 | 0 |
| 2 | 1 (1.8) | 59 | 16,7 / 16,8 / 16,8 | 33 ms | 0 (0 ms) | 4,2 ms | 6,6 ms | 100 % | 413,2 | 5030 | 289 | 165 | 2 |
| 3 | 1 (2.8) | 56 | 16,7 / 33,3 / 33,4 | 50 ms | 0 (0 ms) | 5 ms | 9,2 ms | 100 % | 415 | 5053 | 238 | 201 | 18 |
| 4 | 1 (3.8) | 53 | 16,7 / 33,3 / 33,4 | 83 ms | 0 (0 ms) | 5,1 ms | 8,6 ms | 100 % | 416,4 | 5035 | 188 | 240 | 31 |
| 5 | 1 (4.8) | 54 | 16,7 / 33,3 / 33,4 | 50 ms | 0 (0 ms) | 5,4 ms | 7,7 ms | 100 % | 417,8 | 5091 | 155 | 267 | 52 |
| 6 | 1 (5.8) | 37 | 16,7 / 50 / 66,6 | 83 ms | 1 (58 ms) | 5,9 ms | 10,9 ms | 100 % | 419 | 5103 | 116 | 292 | 61 |
| 7 | 1 (6.8) | 46 | 16,7 / 33,4 / 50 | 117 ms | 2 (116 ms) | 5,4 ms | 8,7 ms | 100 % | 420,8 | 5069 | 93 | 299 | 52 |
| 8 | 1 (7.8) | 49 | 16,7 / 33,4 / 50 | 67 ms | 3 (66 ms) | 5,4 ms | 9,5 ms | 100 % | 422,6 | 5486 | 62 | 301 | 54 |
| 9 | 2 (0.8) | 60 | 16,7 / 16,7 / 16,8 | 50 ms | 1 (51 ms) | 4,1 ms | 5,5 ms | 100 % | 405,1 | 6087 | 379 | 131 | 0 |
| 10 | 2 (1.7) | 60 | 16,7 / 16,7 / 16,8 | 33 ms | 0 (0 ms) | 4,1 ms | 5,5 ms | 100 % | 414,6 | 6070 | 310 | 157 | 0 |
| 11 | 2 (2.5) | 60 | 16,7 / 16,8 / 16,8 | 33 ms | 0 (0 ms) | 4,8 ms | 6,5 ms | 100 % | 415,6 | 6074 | 255 | 193 | 13 |
| 12 | 2 (3.4) | 57 | 16,7 / 33,3 / 33,4 | 83 ms | 1 (72 ms) | 5,3 ms | 7,9 ms | 100 % | 417 | 6058 | 207 | 228 | 30 |
| 13 | 2 (4.4) | 58 | 16,7 / 16,8 / 33,4 | 50 ms | 0 (0 ms) | 5,2 ms | 6,8 ms | 100 % | 418,8 | 6099 | 169 | 251 | 54 |
| 14 | 2 (5.4) | 57 | 16,7 / 33,3 / 33,4 | 50 ms | 1 (62 ms) | 5,4 ms | 7,2 ms | 100 % | 420 | 6089 | 133 | 275 | 87 |
| 15 | 2 (6.4) | 57 | 16,7 / 16,8 / 33,4 | 67 ms | 0 (0 ms) | 5,6 ms | 6 ms | 100 % | 421 | 6114 | 94 | 292 | 78 |
| 16 | 2 (7.4) | 59 | 16,7 / 16,8 / 33,4 | 50 ms | 1 (61 ms) | 5,2 ms | 6 ms | 100 % | 421,4 | 6108 | 64 | 304 | 59 |
| 17 | 2 (8.4) | 59 | 16,7 / 16,8 / 33,3 | 67 ms | 0 (0 ms) | 5,4 ms | 5,6 ms | 100 % | 422,8 | 6104 | 44 | 299 | 54 |
| 18 | 2 (9.4) | 52 | 16,7 / 33,4 / 50 | 67 ms | 0 (0 ms) | 5,8 ms | 7,8 ms | 100 % | 423,4 | 6141 | 33 | 275 | 51 |
| 19 | 2 (10.4) | 54 | 16,7 / 33,3 / 50 | 67 ms | 0 (0 ms) | 6,9 ms | 6,9 ms | 100 % | 423,6 | 6071 | 28 | 261 | 52 |
| 20 | 2 (11) | 48 | 16,7 / 33,4 / 50 | 100 ms | 1 (74 ms) | 5,6 ms | 12,1 ms | — | 425 | 6202 | 26 | 259 | 47 |
| 21 | 3 (0.8) | 60 | 16,7 / 16,7 / 16,8 | 33 ms | 0 (0 ms) | 4,1 ms | 5,3 ms | 100 % | 405,3 | 6217 | 378 | 132 | 0 |
| 22 | 3 (1.7) | 60 | 16,7 / 16,7 / 16,8 | 33 ms | 0 (0 ms) | 4,1 ms | 5,6 ms | 100 % | 415,3 | 6232 | 294 | 156 | 1 |
| 23 | 3 (2.5) | 60 | 16,7 / 16,8 / 16,8 | 33 ms | 0 (0 ms) | 4,3 ms | 5,2 ms | 100 % | 416 | 6247 | 250 | 171 | 12 |
| 24 | 3 (3.4) | 60 | 16,7 / 16,8 / 16,8 | 33 ms | 0 (0 ms) | 5 ms | 5,8 ms | 100 % | 416,8 | 6262 | 208 | 215 | 26 |
| 25 | 3 (4.4) | 59 | 16,7 / 16,8 / 33,3 | 34 ms | 0 (0 ms) | 5,2 ms | 6,9 ms | 100 % | 418,3 | 6287 | 170 | 237 | 46 |
| 26 | 3 (5.4) | 58 | 16,7 / 16,8 / 33,4 | 50 ms | 0 (0 ms) | 5,4 ms | 6,7 ms | 100 % | 419,5 | 6241 | 127 | 271 | 71 |
| 27 | 3 (6.4) | 57 | 16,7 / 33,2 / 33,4 | 217 ms | 1 (65 ms) | 5,4 ms | 6,4 ms | 100 % | 420,7 | 6262 | 89 | 286 | 56 |
| 28 | 3 (7.4) | 57 | 16,7 / 16,8 / 33,4 | 50 ms | 0 (0 ms) | 5,3 ms | 6,3 ms | 100 % | 421,5 | 6257 | 72 | 291 | 56 |
| 29 | 3 (8.4) | 59 | 16,7 / 16,8 / 33,3 | 50 ms | 0 (0 ms) | 5,5 ms | 6,2 ms | 100 % | 422,5 | 6260 | 49 | 280 | 59 |
| 30 | 3 (9.4) | 57 | 16,7 / 16,8 / 33,4 | 67 ms | 1 (60 ms) | 5,4 ms | 6,5 ms | 100 % | 423,7 | 6295 | 32 | 265 | 52 |

