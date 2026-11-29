# Calibración de aperturas

Generado por `node herramientas/aperturas.js` (motor doc-2.5; perfiles clasico-17 / trinchera-15). La partida rápida del menú: el mundo con 90 naciones de la IA en dificultad normal y 300 colonias; semillas 1, 2, 3. Sin pantalla y determinista: para cada semilla, las seis partidas tienen las mismas naciones, colonias y semilla, y solo cambian la salida y las órdenes. 36 partidas en 405 s.

Tropas, techo y banco en cifras del HUD (internas ÷ 10); oro e ingreso pasivo tal cual. «Comprometidas» = tropas en ataques y barcos (ya no defienden). Tiempos en segundos desde el final del despliegue.

**Aperturas**

- **Expansión:** un 25 % de las tropas a tierra libre cada vez que no hay frente abierto; ninguna obra.
- **Economía:** el ayuntamiento a nivel 1 en cuanto se puede y después ciudades en cuanto se pueden pagar (en una casilla propia que no sea frontera), y un 15 % a crecer.
- **Banco y defensa:** guarda el 40 % de las tropas en la capital a los 5 s y luego cada 15 s, mejora la capital en cuanto puede (oro y tropas) y un 15 % a crecer.

**Salidas:** «Recomendada» = la del botón «Elegir por mí» (`recommendSpawn`: zona inicial completa, sitio libre, lejos de las naciones); «Al azar» = una casilla válida al azar, repetible por semilla.

## Clásico (clasico-17)

### Salidas

| Semilla | Salida | Zona inicial | Recortes | Terreno | Sitio libre | Nación más cercana | Ataques < 60 s (expansión / economía / banco) |
|---|---|---|---|---|---|---|---|
| 1 | Recomendada | 88/88 | — | llanura 100 % | amplio | 2892 km | 0 / 0 / 0 |
| 1 | Al azar | 88/88 | — | llanura 100 % | amplio | 342 km | 0 / 0 / 0 |
| 2 | Recomendada | 88/88 | — | llanura 100 % | amplio | 4123 km | 0 / 0 / 0 |
| 2 | Al azar | 64/88 ⚠ | recortada por costa 24 | llanura 100 % | amplio | 1441 km | 0 / 0 / 0 |
| 3 | Recomendada | 88/88 | — | llanura 100 % | amplio | 2233 km | 0 / 0 / 0 |
| 3 | Al azar | 83/88 ⚠ | recortada por costa 5 | meseta 100 % | amplio | 484 km | 0 / 0 / 0 |

Zonas iniciales incompletas: recomendada 0/3, al azar 2/3.

### Resumen a los 120 s (mediana de las semillas)

| Apertura | Salida | Territorio | Techo | Disponibles | Comprometidas | Banco | Oro | Ingreso | Ataques < 60 s | Primera obra |
|---|---|---|---|---|---|---|---|---|---|---|
| Expansión | Recomendada | 4230 cas. | 31,2k | 31,4k | 0 | 9,4k | 171,4k | 1,5k/s | 0,0 | — |
| Expansión | Al azar | 1877 cas. | 23,0k | 23,0k | 0 | 6,9k | 157,6k | 1,4k/s | 0,0 | — |
| Economía | Recomendada | 3193 cas. | 27,9k | 27,1k | 0 | 7,5k | 13,8k | 1,7k/s | 0,0 | Mejorar la capital (112 s) |
| Economía | Al azar | 1097 cas. | 19,4k | 19,4k | 0 | 5,8k | 150,1k | 1,3k/s | 0,0 | Mejorar la capital (120 s) |
| Banco y defensa | Recomendada | 3019 cas. | 27,3k | 26,2k | 0 | 8,2k | 11,9k | 1,7k/s | 0,0 | Mejorar la capital (113 s) |
| Banco y defensa | Al azar | 959 cas. | 18,7k | 18,7k | 0 | 5,6k | 148,5k | 1,3k/s | 0,0 | — |

### Tabla por semilla y apertura

| Semilla | Salida | Apertura | t | Territorio | Techo | Disponibles | Comprometidas | Banco | Oro | Ingreso | Primera obra |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Expansión | 30 s | 1776 cas. | 22,6k | 14,0k | 139 | 0 | 36,3k | 1,3k/s | — |
| 1 | Recomendada | Expansión | 60 s | 4228 cas. | 31,2k | 26,6k | 7 | 0 | 80,0k | 1,5k/s | — |
| 1 | Recomendada | Expansión | 120 s | 5260 cas. | 34,2k | 34,2k | 0 | 10,3k | 175,1k | 1,6k/s | — |
| 1 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Economía | 30 s | 1091 cas. | 19,4k | 13,8k | 84 | 0 | 35,3k | 1,3k/s | — |
| 1 | Recomendada | Economía | 60 s | 2921 cas. | 27,0k | 20,5k | 2,5k | 0 | 76,2k | 1,4k/s | — |
| 1 | Recomendada | Economía | 120 s | 4114 cas. | 30,9k | 30,1k | 0 | 8,2k | 18,9k | 1,8k/s | Mejorar la capital (109 s) |
| 1 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Banco y defensa | 30 s | 968 cas. | 18,8k | 10,2k | 74 | 4,6k | 35,2k | 1,3k/s | — |
| 1 | Recomendada | Banco y defensa | 60 s | 2671 cas. | 26,1k | 18,7k | 1,6k | 7,0k | 75,4k | 1,4k/s | — |
| 1 | Recomendada | Banco y defensa | 120 s | 3526 cas. | 29,0k | 28,1k | 0 | 8,7k | 15,2k | 1,8k/s | Mejorar la capital (111 s) |
| 1 | Al azar | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Expansión | 30 s | 1720 cas. | 22,4k | 14,2k | 139 | 0 | 36,4k | 1,3k/s | — |
| 1 | Al azar | Expansión | 60 s | 4297 cas. | 31,4k | 25,9k | 81 | 0 | 79,4k | 1,5k/s | — |
| 1 | Al azar | Expansión | 120 s | 4378 cas. | 31,7k | 31,6k | 0 | 9,5k | 171,6k | 1,5k/s | — |
| 1 | Al azar | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Economía | 30 s | 1034 cas. | 19,1k | 13,8k | 132 | 0 | 35,3k | 1,3k/s | — |
| 1 | Al azar | Economía | 60 s | 1097 cas. | 19,4k | 19,1k | 0 | 1,4k | 73,6k | 1,3k/s | — |
| 1 | Al azar | Economía | 120 s | 1097 cas. | 19,4k | 19,4k | 0 | 5,8k | 150,1k | 1,3k/s | Mejorar la capital (120 s) |
| 1 | Al azar | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Banco y defensa | 30 s | 903 cas. | 18,4k | 10,2k | 126 | 4,6k | 35,2k | 1,3k/s | — |
| 1 | Al azar | Banco y defensa | 60 s | 959 cas. | 18,7k | 17,9k | 0 | 5,6k | 73,0k | 1,3k/s | — |
| 1 | Al azar | Banco y defensa | 120 s | 959 cas. | 18,7k | 18,7k | 0 | 5,6k | 148,5k | 1,3k/s | — |
| 2 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Expansión | 30 s | 1782 cas. | 22,6k | 14,4k | 34 | 0 | 36,6k | 1,3k/s | — |
| 2 | Recomendada | Expansión | 60 s | 3917 cas. | 30,3k | 26,6k | 90 | 0 | 80,3k | 1,5k/s | — |
| 2 | Recomendada | Expansión | 120 s | 4071 cas. | 30,7k | 31,4k | 0 | 9,2k | 171,1k | 1,5k/s | — |
| 2 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Economía | 30 s | 1086 cas. | 19,4k | 14,1k | 38 | 0 | 35,5k | 1,3k/s | — |
| 2 | Recomendada | Economía | 60 s | 2345 cas. | 24,9k | 23,1k | 100 | 0 | 76,3k | 1,4k/s | — |
| 2 | Recomendada | Economía | 120 s | 2346 cas. | 24,9k | 24,1k | 0 | 7,5k | 10,6k | 1,7k/s | Mejorar la capital (113 s) |
| 2 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Banco y defensa | 30 s | 956 cas. | 18,7k | 10,2k | 31 | 4,8k | 35,4k | 1,3k/s | — |
| 2 | Recomendada | Banco y defensa | 60 s | 1948 cas. | 23,3k | 20,6k | 13 | 7,0k | 75,5k | 1,4k/s | — |
| 2 | Recomendada | Banco y defensa | 120 s | 2053 cas. | 23,8k | 22,8k | 0 | 7,1k | 7,6k | 1,6k/s | Mejorar la capital (115 s) |
| 2 | Al azar | Expansión | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Expansión | 30 s | 1686 cas. | 22,2k | 13,2k | 421 | 0 | 35,8k | 1,3k/s | — |
| 2 | Al azar | Expansión | 60 s | 1877 cas. | 23,0k | 22,2k | 0 | 0 | 76,4k | 1,4k/s | — |
| 2 | Al azar | Expansión | 120 s | 1877 cas. | 23,0k | 23,0k | 0 | 6,9k | 157,6k | 1,4k/s | — |
| 2 | Al azar | Economía | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Economía | 30 s | 982 cas. | 18,8k | 12,5k | 393 | 0 | 34,6k | 1,3k/s | — |
| 2 | Al azar | Economía | 60 s | 1274 cas. | 20,3k | 19,8k | 0 | 367 | 73,3k | 1,3k/s | — |
| 2 | Al azar | Economía | 120 s | 1274 cas. | 20,3k | 20,3k | 0 | 6,1k | 151,0k | 1,3k/s | Mejorar la capital (120 s) |
| 2 | Al azar | Banco y defensa | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Banco y defensa | 30 s | 760 cas. | 17,6k | 10,0k | 262 | 4,2k | 34,5k | 1,2k/s | — |
| 2 | Al azar | Banco y defensa | 60 s | 1153 cas. | 19,7k | 18,4k | 0 | 5,9k | 72,5k | 1,3k/s | — |
| 2 | Al azar | Banco y defensa | 120 s | 1153 cas. | 19,7k | 19,7k | 0 | 5,9k | 149,4k | 1,3k/s | — |
| 3 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Expansión | 30 s | 1636 cas. | 22,0k | 14,6k | 23 | 0 | 36,6k | 1,3k/s | — |
| 3 | Recomendada | Expansión | 60 s | 4100 cas. | 30,8k | 23,5k | 638 | 0 | 79,8k | 1,5k/s | — |
| 3 | Recomendada | Expansión | 120 s | 4230 cas. | 31,2k | 31,2k | 0 | 9,4k | 171,4k | 1,5k/s | — |
| 3 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Economía | 30 s | 1087 cas. | 19,4k | 14,1k | 36 | 0 | 35,5k | 1,3k/s | — |
| 3 | Recomendada | Economía | 60 s | 2678 cas. | 26,1k | 21,3k | 311 | 0 | 76,1k | 1,4k/s | — |
| 3 | Recomendada | Economía | 120 s | 3193 cas. | 27,9k | 27,1k | 0 | 6,0k | 13,8k | 1,7k/s | Mejorar la capital (112 s) |
| 3 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Banco y defensa | 30 s | 955 cas. | 18,7k | 10,2k | 33 | 4,8k | 35,4k | 1,3k/s | — |
| 3 | Recomendada | Banco y defensa | 60 s | 2396 cas. | 25,1k | 19,4k | 173 | 6,7k | 75,4k | 1,4k/s | — |
| 3 | Recomendada | Banco y defensa | 120 s | 3019 cas. | 27,3k | 26,2k | 182 | 8,2k | 11,9k | 1,7k/s | Mejorar la capital (113 s) |
| 3 | Al azar | Expansión | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Expansión | 30 s | 911 cas. | 18,4k | 12,3k | 1,8k | 0 | 35,3k | 1,3k/s | — |
| 3 | Al azar | Expansión | 60 s | 1198 cas. | 20,0k | 19,6k | 0 | 1,8k | 73,7k | 1,3k/s | — |
| 3 | Al azar | Expansión | 120 s | 1198 cas. | 20,0k | 20,0k | 0 | 6,0k | 150,9k | 1,3k/s | — |
| 3 | Al azar | Economía | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Economía | 30 s | 656 cas. | 16,9k | 12,3k | 911 | 0 | 34,5k | 1,2k/s | — |
| 3 | Al azar | Economía | 60 s | 790 cas. | 17,8k | 17,5k | 0 | 2,4k | 71,6k | 1,2k/s | — |
| 3 | Al azar | Economía | 120 s | 790 cas. | 17,8k | 17,8k | 0 | 5,3k | 145,8k | 1,2k/s | — |
| 3 | Al azar | Banco y defensa | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Banco y defensa | 30 s | 586 cas. | 16,5k | 9,9k | 520 | 4,2k | 34,5k | 1,2k/s | — |
| 3 | Al azar | Banco y defensa | 60 s | 663 cas. | 17,0k | 16,5k | 0 | 5,1k | 71,0k | 1,2k/s | — |
| 3 | Al azar | Banco y defensa | 120 s | 663 cas. | 17,0k | 17,0k | 0 | 5,1k | 144,3k | 1,2k/s | — |

## Trinchera (trinchera-15)

### Salidas

| Semilla | Salida | Zona inicial | Recortes | Terreno | Sitio libre | Nación más cercana | Ataques < 60 s (expansión / economía / banco) |
|---|---|---|---|---|---|---|---|
| 1 | Recomendada | 88/88 | — | llanura 100 % | amplio | 2892 km | 0 / 0 / 0 |
| 1 | Al azar | 88/88 | — | llanura 100 % | amplio | 342 km | 0 / 0 / 0 |
| 2 | Recomendada | 88/88 | — | llanura 100 % | amplio | 4123 km | 0 / 0 / 0 |
| 2 | Al azar | 64/88 ⚠ | recortada por costa 24 | llanura 100 % | amplio | 1441 km | 0 / 0 / 0 |
| 3 | Recomendada | 88/88 | — | llanura 100 % | amplio | 2233 km | 0 / 0 / 0 |
| 3 | Al azar | 83/88 ⚠ | recortada por costa 5 | meseta 100 % | amplio | 484 km | 0 / 0 / 0 |

Zonas iniciales incompletas: recomendada 0/3, al azar 2/3.

### Resumen a los 120 s (mediana de las semillas)

| Apertura | Salida | Territorio | Techo | Disponibles | Comprometidas | Banco | Oro | Ingreso | Ataques < 60 s | Primera obra |
|---|---|---|---|---|---|---|---|---|---|---|
| Expansión | Recomendada | 2394 cas. | 25,1k | 22,9k | 28 | 0 | 149,4k | 1,4k/s | 0,0 | — |
| Expansión | Al azar | 1933 cas. | 23,3k | 20,8k | 428 | 0 | 145,6k | 1,4k/s | 0,0 | — |
| Economía | Recomendada | 1416 cas. | 21,0k | 19,8k | 28 | 0 | 144,5k | 1,3k/s | 0,0 | — |
| Economía | Al azar | 905 cas. | 18,4k | 18,0k | 0 | 1,8k | 140,5k | 1,3k/s | 0,0 | — |
| Banco y defensa | Recomendada | 1330 cas. | 20,6k | 19,0k | 24 | 6,1k | 144,2k | 1,3k/s | 0,0 | — |
| Banco y defensa | Al azar | 772 cas. | 17,7k | 17,1k | 0 | 5,3k | 140,4k | 1,2k/s | 0,0 | — |

### Tabla por semilla y apertura

| Semilla | Salida | Apertura | t | Territorio | Techo | Disponibles | Comprometidas | Banco | Oro | Ingreso | Primera obra |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Expansión | 30 s | 366 cas. | 14,9k | 9,6k | 125 | 0 | 34,4k | 1,2k/s | — |
| 1 | Recomendada | Expansión | 60 s | 429 cas. | 15,4k | 14,1k | 11 | 0 | 69,8k | 1,2k/s | — |
| 1 | Recomendada | Expansión | 120 s | 2394 cas. | 25,1k | 22,9k | 67 | 0 | 149,0k | 1,4k/s | — |
| 1 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Economía | 30 s | 248 cas. | 13,9k | 9,5k | 87 | 0 | 33,9k | 1,1k/s | — |
| 1 | Recomendada | Economía | 60 s | 291 cas. | 14,3k | 13,3k | 10 | 0 | 68,5k | 1,2k/s | — |
| 1 | Recomendada | Economía | 120 s | 1416 cas. | 21,0k | 19,8k | 28 | 0 | 144,0k | 1,3k/s | — |
| 1 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Banco y defensa | 30 s | 248 cas. | 13,9k | 6,0k | 87 | 3,5k | 33,9k | 1,1k/s | — |
| 1 | Recomendada | Banco y defensa | 60 s | 291 cas. | 14,3k | 11,9k | 10 | 4,2k | 68,5k | 1,2k/s | — |
| 1 | Recomendada | Banco y defensa | 120 s | 1330 cas. | 20,6k | 19,0k | 24 | 6,1k | 143,7k | 1,3k/s | — |
| 1 | Al azar | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Expansión | 30 s | 373 cas. | 14,9k | 9,6k | 112 | 0 | 34,4k | 1,2k/s | — |
| 1 | Al azar | Expansión | 60 s | 432 cas. | 15,4k | 14,2k | 6 | 0 | 69,8k | 1,2k/s | — |
| 1 | Al azar | Expansión | 120 s | 2202 cas. | 24,3k | 21,9k | 428 | 0 | 147,6k | 1,4k/s | — |
| 1 | Al azar | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Economía | 30 s | 249 cas. | 13,9k | 9,5k | 85 | 0 | 33,9k | 1,1k/s | — |
| 1 | Al azar | Economía | 60 s | 292 cas. | 14,3k | 13,3k | 8 | 0 | 68,5k | 1,2k/s | — |
| 1 | Al azar | Economía | 120 s | 905 cas. | 18,4k | 18,1k | 0 | 1,8k | 141,7k | 1,3k/s | — |
| 1 | Al azar | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Banco y defensa | 30 s | 249 cas. | 13,9k | 6,0k | 85 | 3,5k | 33,9k | 1,1k/s | — |
| 1 | Al azar | Banco y defensa | 60 s | 292 cas. | 14,3k | 11,9k | 8 | 4,3k | 68,5k | 1,2k/s | — |
| 1 | Al azar | Banco y defensa | 120 s | 772 cas. | 17,7k | 17,3k | 0 | 5,3k | 141,2k | 1,2k/s | — |
| 2 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Expansión | 30 s | 373 cas. | 14,9k | 9,6k | 112 | 0 | 34,4k | 1,2k/s | — |
| 2 | Recomendada | Expansión | 60 s | 435 cas. | 15,4k | 14,2k | 0 | 0 | 69,8k | 1,2k/s | — |
| 2 | Recomendada | Expansión | 120 s | 2400 cas. | 25,1k | 23,6k | 28 | 0 | 150,6k | 1,4k/s | — |
| 2 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Economía | 30 s | 248 cas. | 13,9k | 9,5k | 87 | 0 | 33,9k | 1,1k/s | — |
| 2 | Recomendada | Economía | 60 s | 293 cas. | 14,3k | 13,3k | 6 | 0 | 68,5k | 1,2k/s | — |
| 2 | Recomendada | Economía | 120 s | 1461 cas. | 21,2k | 17,2k | 2,9k | 0 | 144,7k | 1,3k/s | — |
| 2 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Banco y defensa | 30 s | 248 cas. | 13,9k | 6,0k | 87 | 3,5k | 33,9k | 1,1k/s | — |
| 2 | Recomendada | Banco y defensa | 60 s | 293 cas. | 14,3k | 11,9k | 6 | 4,3k | 68,5k | 1,2k/s | — |
| 2 | Recomendada | Banco y defensa | 120 s | 1359 cas. | 20,7k | 16,5k | 2,8k | 6,1k | 144,3k | 1,3k/s | — |
| 2 | Al azar | Expansión | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Expansión | 30 s | 311 cas. | 14,4k | 9,4k | 180 | 0 | 34,0k | 1,2k/s | — |
| 2 | Al azar | Expansión | 60 s | 395 cas. | 15,1k | 13,9k | 29 | 0 | 69,1k | 1,2k/s | — |
| 2 | Al azar | Expansión | 120 s | 1933 cas. | 23,3k | 20,8k | 935 | 0 | 145,6k | 1,4k/s | — |
| 2 | Al azar | Economía | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Economía | 30 s | 196 cas. | 13,4k | 9,3k | 137 | 0 | 33,5k | 1,1k/s | — |
| 2 | Al azar | Economía | 60 s | 253 cas. | 13,9k | 13,0k | 35 | 0 | 67,8k | 1,1k/s | — |
| 2 | Al azar | Economía | 120 s | 1255 cas. | 20,2k | 18,0k | 293 | 634 | 140,5k | 1,3k/s | — |
| 2 | Al azar | Banco y defensa | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Banco y defensa | 30 s | 196 cas. | 13,4k | 5,9k | 137 | 3,4k | 33,5k | 1,1k/s | — |
| 2 | Al azar | Banco y defensa | 60 s | 253 cas. | 13,9k | 11,6k | 35 | 4,1k | 67,8k | 1,1k/s | — |
| 2 | Al azar | Banco y defensa | 120 s | 1234 cas. | 20,1k | 17,1k | 264 | 5,9k | 140,4k | 1,3k/s | — |
| 3 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Expansión | 30 s | 373 cas. | 14,9k | 9,6k | 112 | 0 | 34,4k | 1,2k/s | — |
| 3 | Recomendada | Expansión | 60 s | 435 cas. | 15,4k | 14,2k | 0 | 0 | 69,8k | 1,2k/s | — |
| 3 | Recomendada | Expansión | 120 s | 2009 cas. | 23,6k | 22,4k | 16 | 0 | 149,4k | 1,4k/s | — |
| 3 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Economía | 30 s | 248 cas. | 13,9k | 9,5k | 87 | 0 | 33,9k | 1,1k/s | — |
| 3 | Recomendada | Economía | 60 s | 293 cas. | 14,3k | 13,3k | 6 | 0 | 68,5k | 1,2k/s | — |
| 3 | Recomendada | Economía | 120 s | 1367 cas. | 20,8k | 19,9k | 23 | 0 | 144,5k | 1,3k/s | — |
| 3 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Banco y defensa | 30 s | 248 cas. | 13,9k | 6,0k | 87 | 3,5k | 33,9k | 1,1k/s | — |
| 3 | Recomendada | Banco y defensa | 60 s | 293 cas. | 14,3k | 11,9k | 6 | 4,3k | 68,5k | 1,2k/s | — |
| 3 | Recomendada | Banco y defensa | 120 s | 1293 cas. | 20,4k | 19,1k | 19 | 6,1k | 144,2k | 1,3k/s | — |
| 3 | Al azar | Expansión | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Expansión | 30 s | 303 cas. | 14,4k | 9,4k | 185 | 0 | 34,1k | 1,2k/s | — |
| 3 | Al azar | Expansión | 60 s | 377 cas. | 15,0k | 13,8k | 37 | 0 | 69,1k | 1,2k/s | — |
| 3 | Al azar | Expansión | 120 s | 704 cas. | 17,2k | 19,3k | 0 | 519 | 141,2k | 1,2k/s | — |
| 3 | Al azar | Economía | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Economía | 30 s | 205 cas. | 13,5k | 9,4k | 131 | 0 | 33,7k | 1,1k/s | — |
| 3 | Al azar | Economía | 60 s | 253 cas. | 13,9k | 13,0k | 35 | 0 | 68,0k | 1,1k/s | — |
| 3 | Al azar | Economía | 120 s | 393 cas. | 15,1k | 16,0k | 0 | 2,7k | 137,8k | 1,2k/s | — |
| 3 | Al azar | Banco y defensa | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Banco y defensa | 30 s | 205 cas. | 13,5k | 5,9k | 131 | 3,5k | 33,7k | 1,1k/s | — |
| 3 | Al azar | Banco y defensa | 60 s | 253 cas. | 13,9k | 11,7k | 35 | 4,1k | 68,0k | 1,1k/s | — |
| 3 | Al azar | Banco y defensa | 120 s | 394 cas. | 15,1k | 15,8k | 0 | 4,5k | 137,8k | 1,2k/s | — |

## Cómo leerlo

- Antes de cambiar un multiplicador, se vuelve a generar este informe con las mismas semillas y se comparan las tres aperturas: un cambio de fórmula dice qué medida quiere corregir (por ejemplo, el territorio de la expansión a los 60 s) y qué les pasa a las otras dos.
- La amortización que muestran las fichas (coste ÷ oro por segundo, más el tiempo de obra) es orientativa. La columna «Ingreso» de la apertura de economía muestra cuánto sube de verdad el oro con el ayuntamiento a nivel 1 en estas partidas.
- Los ataques que entran antes del primer minuto y las zonas incompletas comparan las salidas recomendadas con las de al azar en las mismas partidas.

