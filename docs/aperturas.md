# Calibración de aperturas

Generado por `node herramientas/aperturas.js` (motor doc-2.6; perfiles clasico-18 / trinchera-16). La partida rápida del menú: el mundo con 90 naciones de la IA en dificultad normal y 300 colonias; semillas 1, 2, 3. Sin pantalla y determinista: para cada semilla, las seis partidas tienen las mismas naciones, colonias y semilla, y solo cambian la salida y las órdenes. 36 partidas en 541 s.

Tropas, techo y banco en cifras del HUD (internas ÷ 10); oro e ingreso pasivo tal cual. «Comprometidas» = tropas en ataques y barcos (ya no defienden). Tiempos en segundos desde el final del despliegue.

**Aperturas**

- **Expansión:** un 25 % de las tropas a tierra libre cada vez que no hay frente abierto; ninguna obra.
- **Economía:** el ayuntamiento a nivel 1 en cuanto se puede y después ciudades en cuanto se pueden pagar (en una casilla propia que no sea frontera), y un 15 % a crecer.
- **Banco y defensa:** guarda el 40 % de las tropas en la capital a los 5 s y luego cada 15 s, mejora la capital en cuanto puede (oro y tropas) y un 15 % a crecer.

**Salidas:** «Recomendada» = la del botón «Elegir por mí» (`recommendSpawn`: zona inicial completa, sitio libre, lejos de las naciones); «Al azar» = una casilla válida al azar, repetible por semilla.

## Clásico (clasico-18)

### Salidas

| Semilla | Salida | Zona inicial | Recortes | Terreno | Sitio libre | Nación más cercana | Ataques < 60 s (expansión / economía / banco) |
|---|---|---|---|---|---|---|---|
| 1 | Recomendada | 88/88 | — | llanura 100 % | amplio | 2876 km | 0 / 0 / 0 |
| 1 | Al azar | 88/88 | — | llanura 100 % | amplio | 342 km | 0 / 0 / 0 |
| 2 | Recomendada | 88/88 | — | llanura 100 % | amplio | 4151 km | 0 / 0 / 0 |
| 2 | Al azar | 64/88 ⚠ | recortada por costa 24 | llanura 100 % | amplio | 1441 km | 0 / 0 / 0 |
| 3 | Recomendada | 88/88 | — | llanura 100 % | amplio | 2261 km | 0 / 0 / 0 |
| 3 | Al azar | 83/88 ⚠ | recortada por costa 5 | meseta 100 % | amplio | 484 km | 0 / 0 / 0 |

Zonas iniciales incompletas: recomendada 0/3, al azar 2/3.

### Resumen a los 120 s (mediana de las semillas)

| Apertura | Salida | Territorio | Techo | Disponibles | Comprometidas | Banco | Oro | Ingreso | Ataques < 60 s | Primera obra |
|---|---|---|---|---|---|---|---|---|---|---|
| Expansión | Recomendada | 3549 cas. | 29,1k | 29,1k | 0 | 8,7k | 168,9k | 1,5k/s | 0,0 | — |
| Expansión | Al azar | 2011 cas. | 23,6k | 23,6k | 0 | 7,1k | 158,3k | 1,4k/s | 0,0 | — |
| Economía | Recomendada | 2463 cas. | 25,3k | 24,5k | 0 | 6,0k | 30,5k | 1,7k/s | 0,0 | Mejorar la capital (113 s) |
| Economía | Al azar | 1199 cas. | 20,0k | 20,0k | 0 | 6,0k | 150,6k | 1,3k/s | 0,0 | Mejorar la capital (120 s) |
| Banco y defensa | Recomendada | 2114 cas. | 24,0k | 23,1k | 0 | 7,2k | 26,9k | 1,6k/s | 0,0 | Mejorar la capital (111 s) |
| Banco y defensa | Al azar | 1061 cas. | 19,3k | 19,3k | 0 | 5,8k | 148,6k | 1,3k/s | 0,0 | — |

### Tabla por semilla y apertura

| Semilla | Salida | Apertura | t | Territorio | Techo | Disponibles | Comprometidas | Banco | Oro | Ingreso | Primera obra |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Expansión | 30 s | 1495 cas. | 21,4k | 12,8k | 924 | 0 | 35,7k | 1,3k/s | — |
| 1 | Recomendada | Expansión | 60 s | 1993 cas. | 23,5k | 22,5k | 27 | 0 | 76,4k | 1,4k/s | — |
| 1 | Recomendada | Expansión | 120 s | 2049 cas. | 23,7k | 24,0k | 0 | 7,1k | 158,5k | 1,4k/s | — |
| 1 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Economía | 30 s | 964 cas. | 18,7k | 12,9k | 450 | 0 | 34,9k | 1,3k/s | — |
| 1 | Recomendada | Economía | 60 s | 1211 cas. | 20,0k | 19,5k | 16 | 182 | 73,4k | 1,3k/s | — |
| 1 | Recomendada | Economía | 120 s | 1212 cas. | 20,0k | 20,0k | 0 | 6,0k | 150,7k | 1,3k/s | Mejorar la capital (120 s) |
| 1 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Banco y defensa | 30 s | 740 cas. | 17,5k | 10,2k | 281 | 4,3k | 34,8k | 1,2k/s | — |
| 1 | Recomendada | Banco y defensa | 60 s | 1049 cas. | 19,2k | 18,5k | 0 | 5,5k | 72,3k | 1,3k/s | — |
| 1 | Recomendada | Banco y defensa | 120 s | 1049 cas. | 19,2k | 19,2k | 0 | 5,8k | 148,6k | 1,3k/s | — |
| 1 | Al azar | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Expansión | 30 s | 1755 cas. | 22,5k | 13,7k | 269 | 0 | 36,1k | 1,3k/s | — |
| 1 | Al azar | Expansión | 60 s | 4058 cas. | 30,7k | 25,0k | 846 | 0 | 78,8k | 1,5k/s | — |
| 1 | Al azar | Expansión | 120 s | 4510 cas. | 32,1k | 32,0k | 0 | 9,6k | 171,4k | 1,5k/s | — |
| 1 | Al azar | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Economía | 30 s | 939 cas. | 18,6k | 12,8k | 495 | 0 | 34,9k | 1,3k/s | — |
| 1 | Al azar | Economía | 60 s | 1199 cas. | 20,0k | 19,4k | 0 | 272 | 73,3k | 1,3k/s | — |
| 1 | Al azar | Economía | 120 s | 1199 cas. | 20,0k | 20,0k | 0 | 6,0k | 150,6k | 1,3k/s | Mejorar la capital (120 s) |
| 1 | Al azar | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Banco y defensa | 30 s | 737 cas. | 17,4k | 10,2k | 287 | 4,3k | 34,8k | 1,2k/s | — |
| 1 | Al azar | Banco y defensa | 60 s | 1056 cas. | 19,2k | 16,6k | 2,2k | 5,5k | 72,3k | 1,3k/s | — |
| 1 | Al azar | Banco y defensa | 120 s | 1061 cas. | 19,3k | 19,3k | 0 | 5,8k | 148,6k | 1,3k/s | — |
| 2 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Expansión | 30 s | 1827 cas. | 22,8k | 14,1k | 62 | 0 | 36,4k | 1,4k/s | — |
| 2 | Recomendada | Expansión | 60 s | 3549 cas. | 29,1k | 26,6k | 0 | 0 | 79,9k | 1,5k/s | — |
| 2 | Recomendada | Expansión | 120 s | 3549 cas. | 29,1k | 29,1k | 0 | 8,7k | 168,9k | 1,5k/s | — |
| 2 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Economía | 30 s | 1131 cas. | 19,6k | 13,6k | 60 | 0 | 35,3k | 1,3k/s | — |
| 2 | Recomendada | Economía | 60 s | 2448 cas. | 25,3k | 23,2k | 35 | 0 | 76,2k | 1,4k/s | — |
| 2 | Recomendada | Economía | 120 s | 2463 cas. | 25,3k | 24,5k | 0 | 7,6k | 11,0k | 1,7k/s | Mejorar la capital (113 s) |
| 2 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Banco y defensa | 30 s | 1007 cas. | 19,0k | 10,3k | 65 | 4,3k | 35,2k | 1,3k/s | — |
| 2 | Recomendada | Banco y defensa | 60 s | 2105 cas. | 24,0k | 20,6k | 33 | 7,2k | 75,5k | 1,4k/s | — |
| 2 | Recomendada | Banco y defensa | 120 s | 2114 cas. | 24,0k | 23,1k | 0 | 7,2k | 8,0k | 1,6k/s | Mejorar la capital (115 s) |
| 2 | Al azar | Expansión | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Expansión | 30 s | 1639 cas. | 22,0k | 12,5k | 666 | 0 | 35,5k | 1,3k/s | — |
| 2 | Al azar | Expansión | 60 s | 2010 cas. | 23,6k | 22,5k | 18 | 0 | 76,3k | 1,4k/s | — |
| 2 | Al azar | Expansión | 120 s | 2011 cas. | 23,6k | 23,6k | 0 | 7,1k | 158,3k | 1,4k/s | — |
| 2 | Al azar | Economía | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Economía | 30 s | 745 cas. | 17,5k | 11,6k | 921 | 0 | 34,3k | 1,2k/s | — |
| 2 | Al azar | Economía | 60 s | 1304 cas. | 20,5k | 19,9k | 0 | 431 | 72,9k | 1,3k/s | — |
| 2 | Al azar | Economía | 120 s | 1304 cas. | 20,5k | 20,5k | 0 | 6,1k | 150,8k | 1,3k/s | Mejorar la capital (120 s) |
| 2 | Al azar | Banco y defensa | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Banco y defensa | 30 s | 660 cas. | 17,0k | 9,4k | 631 | 4,2k | 34,3k | 1,2k/s | — |
| 2 | Al azar | Banco y defensa | 60 s | 1182 cas. | 19,9k | 18,5k | 0 | 5,9k | 72,3k | 1,3k/s | — |
| 2 | Al azar | Banco y defensa | 120 s | 1182 cas. | 19,9k | 19,9k | 0 | 6,0k | 149,4k | 1,3k/s | — |
| 3 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Expansión | 30 s | 1731 cas. | 22,4k | 14,7k | 0 | 0 | 36,7k | 1,3k/s | — |
| 3 | Recomendada | Expansión | 60 s | 8003 cas. | 41,1k | 23,0k | 3,6k | 0 | 83,5k | 1,7k/s | — |
| 3 | Recomendada | Expansión | 120 s | 9457 cas. | 44,4k | 44,1k | 0 | 11,1k | 191,1k | 1,8k/s | — |
| 3 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Economía | 30 s | 1137 cas. | 19,7k | 13,6k | 59 | 0 | 35,3k | 1,3k/s | — |
| 3 | Recomendada | Economía | 60 s | 4377 cas. | 31,7k | 21,3k | 2,9k | 0 | 77,8k | 1,5k/s | — |
| 3 | Recomendada | Economía | 120 s | 6767 cas. | 38,1k | 37,3k | 0 | 3,2k | 30,5k | 2,0k/s | Mejorar la capital (104 s) |
| 3 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Banco y defensa | 30 s | 1010 cas. | 19,0k | 10,3k | 56 | 4,3k | 35,2k | 1,3k/s | — |
| 3 | Recomendada | Banco y defensa | 60 s | 3700 cas. | 29,6k | 18,0k | 2,4k | 8,2k | 76,7k | 1,5k/s | — |
| 3 | Recomendada | Banco y defensa | 120 s | 6258 cas. | 36,9k | 35,7k | 0 | 11,1k | 26,9k | 2,0k/s | Mejorar la capital (106 s) |
| 3 | Al azar | Expansión | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Expansión | 30 s | 772 cas. | 17,7k | 11,6k | 2,2k | 0 | 35,0k | 1,2k/s | — |
| 3 | Al azar | Expansión | 60 s | 860 cas. | 18,2k | 18,0k | 0 | 3,0k | 72,4k | 1,2k/s | — |
| 3 | Al azar | Expansión | 120 s | 860 cas. | 18,2k | 18,2k | 0 | 5,4k | 147,3k | 1,2k/s | — |
| 3 | Al azar | Economía | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Economía | 30 s | 515 cas. | 16,0k | 11,5k | 1,3k | 0 | 34,3k | 1,2k/s | — |
| 3 | Al azar | Economía | 60 s | 583 cas. | 16,5k | 16,3k | 0 | 2,9k | 70,5k | 1,2k/s | — |
| 3 | Al azar | Economía | 120 s | 583 cas. | 16,5k | 16,5k | 0 | 4,9k | 143,0k | 1,2k/s | — |
| 3 | Al azar | Banco y defensa | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Banco y defensa | 30 s | 481 cas. | 15,8k | 9,4k | 918 | 4,2k | 34,3k | 1,2k/s | — |
| 3 | Al azar | Banco y defensa | 60 s | 575 cas. | 16,4k | 16,0k | 0 | 4,9k | 70,4k | 1,2k/s | — |
| 3 | Al azar | Banco y defensa | 120 s | 575 cas. | 16,4k | 16,4k | 0 | 4,9k | 142,9k | 1,2k/s | — |

## Trinchera (trinchera-16)

### Salidas

| Semilla | Salida | Zona inicial | Recortes | Terreno | Sitio libre | Nación más cercana | Ataques < 60 s (expansión / economía / banco) |
|---|---|---|---|---|---|---|---|
| 1 | Recomendada | 88/88 | — | llanura 100 % | amplio | 2876 km | 0 / 0 / 0 |
| 1 | Al azar | 88/88 | — | llanura 100 % | amplio | 342 km | 0 / 0 / 0 |
| 2 | Recomendada | 88/88 | — | llanura 100 % | amplio | 4151 km | 0 / 0 / 0 |
| 2 | Al azar | 64/88 ⚠ | recortada por costa 24 | llanura 100 % | amplio | 1441 km | 0 / 0 / 0 |
| 3 | Recomendada | 88/88 | — | llanura 100 % | amplio | 2261 km | 0 / 0 / 0 |
| 3 | Al azar | 83/88 ⚠ | recortada por costa 5 | meseta 100 % | amplio | 484 km | 0 / 0 / 0 |

Zonas iniciales incompletas: recomendada 0/3, al azar 2/3.

### Resumen a los 120 s (mediana de las semillas)

| Apertura | Salida | Territorio | Techo | Disponibles | Comprometidas | Banco | Oro | Ingreso | Ataques < 60 s | Primera obra |
|---|---|---|---|---|---|---|---|---|---|---|
| Expansión | Recomendada | 2424 cas. | 25,2k | 20,3k | 1,3k | 0 | 149,5k | 1,4k/s | 0,0 | — |
| Expansión | Al azar | 2003 cas. | 23,6k | 20,0k | 308 | 194 | 144,4k | 1,4k/s | 0,0 | — |
| Economía | Recomendada | 1430 cas. | 21,1k | 19,8k | 9 | 0 | 143,6k | 1,3k/s | 0,0 | — |
| Economía | Al azar | 1137 cas. | 19,7k | 17,1k | 439 | 1,8k | 139,3k | 1,3k/s | 0,0 | — |
| Banco y defensa | Recomendada | 1358 cas. | 20,7k | 18,9k | 14 | 6,2k | 143,4k | 1,3k/s | 0,0 | — |
| Banco y defensa | Al azar | 1053 cas. | 19,2k | 16,1k | 595 | 5,5k | 139,3k | 1,3k/s | 0,0 | — |

### Tabla por semilla y apertura

| Semilla | Salida | Apertura | t | Territorio | Techo | Disponibles | Comprometidas | Banco | Oro | Ingreso | Primera obra |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Expansión | 30 s | 344 cas. | 14,7k | 9,5k | 164 | 0 | 34,3k | 1,2k/s | — |
| 1 | Recomendada | Expansión | 60 s | 419 cas. | 15,3k | 14,1k | 29 | 0 | 69,5k | 1,2k/s | — |
| 1 | Recomendada | Expansión | 120 s | 1819 cas. | 22,8k | 20,3k | 1,3k | 0 | 145,5k | 1,3k/s | — |
| 1 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Economía | 30 s | 230 cas. | 13,7k | 9,4k | 119 | 0 | 33,8k | 1,1k/s | — |
| 1 | Recomendada | Economía | 60 s | 281 cas. | 14,2k | 13,2k | 28 | 0 | 68,3k | 1,2k/s | — |
| 1 | Recomendada | Economía | 120 s | 1234 cas. | 20,1k | 18,3k | 417 | 271 | 141,4k | 1,3k/s | — |
| 1 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Recomendada | Banco y defensa | 30 s | 230 cas. | 13,7k | 5,9k | 119 | 3,5k | 33,8k | 1,1k/s | — |
| 1 | Recomendada | Banco y defensa | 60 s | 281 cas. | 14,2k | 11,8k | 28 | 4,2k | 68,3k | 1,2k/s | — |
| 1 | Recomendada | Banco y defensa | 120 s | 1197 cas. | 20,0k | 17,4k | 396 | 5,9k | 141,4k | 1,3k/s | — |
| 1 | Al azar | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Expansión | 30 s | 351 cas. | 14,8k | 9,5k | 152 | 0 | 34,3k | 1,2k/s | — |
| 1 | Al azar | Expansión | 60 s | 427 cas. | 15,4k | 14,1k | 15 | 0 | 69,6k | 1,2k/s | — |
| 1 | Al azar | Expansión | 120 s | 2283 cas. | 24,7k | 21,9k | 308 | 0 | 147,3k | 1,4k/s | — |
| 1 | Al azar | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Economía | 30 s | 235 cas. | 13,7k | 9,5k | 110 | 0 | 33,8k | 1,1k/s | — |
| 1 | Al azar | Economía | 60 s | 285 cas. | 14,2k | 13,3k | 20 | 0 | 68,4k | 1,2k/s | — |
| 1 | Al azar | Economía | 120 s | 1137 cas. | 19,7k | 17,6k | 547 | 0 | 140,8k | 1,3k/s | — |
| 1 | Al azar | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 1 | Al azar | Banco y defensa | 30 s | 235 cas. | 13,7k | 5,9k | 110 | 3,5k | 33,8k | 1,1k/s | — |
| 1 | Al azar | Banco y defensa | 60 s | 285 cas. | 14,2k | 11,9k | 20 | 4,2k | 68,4k | 1,2k/s | — |
| 1 | Al azar | Banco y defensa | 120 s | 1053 cas. | 19,2k | 16,9k | 595 | 5,5k | 140,6k | 1,3k/s | — |
| 2 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Expansión | 30 s | 357 cas. | 14,8k | 9,5k | 141 | 0 | 34,3k | 1,2k/s | — |
| 2 | Recomendada | Expansión | 60 s | 428 cas. | 15,4k | 14,1k | 13 | 0 | 69,7k | 1,2k/s | — |
| 2 | Recomendada | Expansión | 120 s | 2424 cas. | 25,2k | 23,2k | 57 | 0 | 149,5k | 1,4k/s | — |
| 2 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Economía | 30 s | 240 cas. | 13,8k | 9,5k | 101 | 0 | 33,9k | 1,1k/s | — |
| 2 | Recomendada | Economía | 60 s | 288 cas. | 14,2k | 13,3k | 15 | 0 | 68,4k | 1,2k/s | — |
| 2 | Recomendada | Economía | 120 s | 1440 cas. | 21,1k | 19,9k | 9 | 0 | 144,0k | 1,3k/s | — |
| 2 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Recomendada | Banco y defensa | 30 s | 240 cas. | 13,8k | 5,9k | 101 | 3,5k | 33,9k | 1,1k/s | — |
| 2 | Recomendada | Banco y defensa | 60 s | 288 cas. | 14,2k | 11,9k | 15 | 4,2k | 68,4k | 1,2k/s | — |
| 2 | Recomendada | Banco y defensa | 120 s | 1358 cas. | 20,7k | 19,0k | 14 | 6,2k | 143,6k | 1,3k/s | — |
| 2 | Al azar | Expansión | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Expansión | 30 s | 292 cas. | 14,3k | 9,3k | 215 | 0 | 33,9k | 1,2k/s | — |
| 2 | Al azar | Expansión | 60 s | 387 cas. | 15,1k | 13,8k | 44 | 0 | 68,9k | 1,2k/s | — |
| 2 | Al azar | Expansión | 120 s | 2003 cas. | 23,6k | 20,0k | 848 | 194 | 144,4k | 1,4k/s | — |
| 2 | Al azar | Economía | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Economía | 30 s | 186 cas. | 13,3k | 9,2k | 155 | 0 | 33,5k | 1,1k/s | — |
| 2 | Al azar | Economía | 60 s | 248 cas. | 13,9k | 12,9k | 44 | 0 | 67,7k | 1,1k/s | — |
| 2 | Al azar | Economía | 120 s | 1182 cas. | 19,9k | 17,1k | 439 | 1,8k | 139,3k | 1,3k/s | — |
| 2 | Al azar | Banco y defensa | 0 s | 64 cas. | 11,7k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 2 | Al azar | Banco y defensa | 30 s | 186 cas. | 13,3k | 5,8k | 155 | 3,4k | 33,5k | 1,1k/s | — |
| 2 | Al azar | Banco y defensa | 60 s | 248 cas. | 13,9k | 11,6k | 44 | 4,1k | 67,7k | 1,1k/s | — |
| 2 | Al azar | Banco y defensa | 120 s | 1153 cas. | 19,7k | 16,1k | 450 | 5,6k | 139,3k | 1,3k/s | — |
| 3 | Recomendada | Expansión | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Expansión | 30 s | 362 cas. | 14,9k | 9,5k | 132 | 0 | 34,3k | 1,2k/s | — |
| 3 | Recomendada | Expansión | 60 s | 429 cas. | 15,4k | 14,1k | 11 | 0 | 69,7k | 1,2k/s | — |
| 3 | Recomendada | Expansión | 120 s | 3489 cas. | 28,9k | 19,8k | 3,7k | 0 | 150,3k | 1,5k/s | — |
| 3 | Recomendada | Economía | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Economía | 30 s | 236 cas. | 13,8k | 9,5k | 109 | 0 | 33,8k | 1,1k/s | — |
| 3 | Recomendada | Economía | 60 s | 286 cas. | 14,2k | 13,3k | 19 | 0 | 68,4k | 1,2k/s | — |
| 3 | Recomendada | Economía | 120 s | 1430 cas. | 21,1k | 19,8k | 5 | 0 | 143,6k | 1,3k/s | — |
| 3 | Recomendada | Banco y defensa | 0 s | 88 cas. | 12,1k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Recomendada | Banco y defensa | 30 s | 236 cas. | 13,8k | 5,9k | 109 | 3,5k | 33,8k | 1,1k/s | — |
| 3 | Recomendada | Banco y defensa | 60 s | 286 cas. | 14,2k | 11,9k | 19 | 4,2k | 68,4k | 1,2k/s | — |
| 3 | Recomendada | Banco y defensa | 120 s | 1366 cas. | 20,8k | 18,9k | 2 | 6,2k | 143,4k | 1,3k/s | — |
| 3 | Al azar | Expansión | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Expansión | 30 s | 284 cas. | 14,2k | 9,3k | 223 | 0 | 34,0k | 1,2k/s | — |
| 3 | Al azar | Expansión | 60 s | 368 cas. | 14,9k | 13,7k | 55 | 0 | 68,9k | 1,2k/s | — |
| 3 | Al azar | Expansión | 120 s | 562 cas. | 16,3k | 17,1k | 0 | 4,0k | 140,1k | 1,2k/s | — |
| 3 | Al azar | Economía | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Economía | 30 s | 192 cas. | 13,3k | 9,3k | 157 | 0 | 33,6k | 1,1k/s | — |
| 3 | Al azar | Economía | 60 s | 246 cas. | 13,9k | 12,9k | 49 | 0 | 67,8k | 1,1k/s | — |
| 3 | Al azar | Economía | 120 s | 325 cas. | 14,6k | 15,4k | 0 | 4,1k | 137,0k | 1,2k/s | — |
| 3 | Al azar | Banco y defensa | 0 s | 83 cas. | 12,0k | 2,5k | 0 | 0 | 0 | 1,1k/s | — |
| 3 | Al azar | Banco y defensa | 30 s | 192 cas. | 13,3k | 5,9k | 157 | 3,4k | 33,6k | 1,1k/s | — |
| 3 | Al azar | Banco y defensa | 60 s | 246 cas. | 13,9k | 11,6k | 49 | 4,1k | 67,8k | 1,1k/s | — |
| 3 | Al azar | Banco y defensa | 120 s | 332 cas. | 14,6k | 13,3k | 2,0k | 4,3k | 137,0k | 1,2k/s | — |

## Cómo leerlo

- Antes de cambiar un multiplicador, se vuelve a generar este informe con las mismas semillas y se comparan las tres aperturas: un cambio de fórmula dice qué medida quiere corregir (por ejemplo, el territorio de la expansión a los 60 s) y qué les pasa a las otras dos.
- La amortización que muestran las fichas (coste ÷ oro por segundo, más el tiempo de obra) es orientativa. La columna «Ingreso» de la apertura de economía muestra cuánto sube de verdad el oro con el ayuntamiento a nivel 1 en estas partidas.
- Los ataques que entran antes del primer minuto y las zonas incompletas comparan las salidas recomendadas con las de al azar en las mismas partidas.

