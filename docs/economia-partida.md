# Economía de la partida rápida, minuto a minuto

Generado por `node herramientas/economia-partida.js` (compilación 8c3290f; motor doc-2.13; perfil clasico-25). El mundo con 90 naciones de la IA (normal), sus colonias y un «jugador» llevado por la IA (dificil) con el techo y la regeneración de un humano; semillas 1, 2, 3, 4, 5, 6; tope de 30 min. Es una simulación local y determinista: sirve para comparar reglas con las mismas semillas, no para saber cómo juega una persona.

**Mediana de fin: 12:18** (de 11:09 a 14:20).

## Por partida: el ganador

| Semilla | Fin | Gana | Motivo | Oro ingresado | Pasivo | Comercio y pesca | Conquista y botín | Gastado | Sin gastar al final | Bombas de todos (la primera) | Bombas del ganador |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 11:09 | Chad | dominio | 64,0M | 10 % | 25 % | 64 % | 63,0M (98 %) | 1,02M | 0 | 0 |
| 2 | 11:55 | Tanzania | dominio | 66,5M | 11 % | 34 % | 55 % | 65,7M (99 %) | 797k | 5 (9:28) | 4 |
| 3 | 11:37 | Guinea | dominio | 75,8M | 10 % | 28 % | 62 % | 75,5M (100 %) | 344k | 4 (8:34) | 4 |
| 4 | 12:44 | Argentina | dominio | 54,4M | 13 % | 36 % | 50 % | 53,8M (99 %) | 612k | 0 | 0 |
| 5 | 12:40 | Camerún | dominio | 96,0M | 10 % | 28 % | 63 % | 95,9M (100 %) | 43,4k | 1 (12:04) | 1 |
| 6 | 14:20 | el jugador | dominio | 54,7M | 20 % | 41 % | 39 % | 54,1M (99 %) | 562k | 3 (12:45) | 2 |

Cómo leer las tablas de abajo. Cada fila es la mediana, entre las partidas que siguen en juego, de lo ocurrido **durante ese minuto**. «Entra/min» es todo el oro ingresado en el minuto y las tres columnas siguientes, su reparto. «Otras salidas» es el oro que se va sin ser un gasto (tributos y regalos dados, lo que se llevan al tomarle el ayuntamiento). «Oro parado» es el oro que tiene al cerrar el minuto dividido por lo que ingresó en él: cuántos minutos de su propio ingreso guarda sin gastar. «Tropas» cuenta también las que tiene en ataques y barcos (por eso puede pasar del techo). «Edificios» no incluye el ayuntamiento; entre paréntesis, la suma de sus niveles. «Bombas» son las lanzadas en el minuto. «Casillas + / −» son las que gana y pierde en el minuto. El gasto junta edificios, mejoras, buques y bombas (el motor los apunta juntos) y, aparte, la investigación.

## El «jugador» (IA dificil)

| Min | Partidas | Tierra | Entra/min | Pasivo | Comercio y pesca | Conquista y botín | Gasta/min | Otras salidas | Oro al cierre | Oro parado | Tropas / techo | Edificios (niveles) | Silos | Bombas | Ayto. | Casillas + / − |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 6 | 0,5 % | 95,9k | 98 % | 0 % | 0 % | 0 | 0 | 94,5k | 1,0 min | 14,8k / 50,8k | 0 (0) | 0 | 0 | 0 | +12,5k / −0 |
| 2 | 6 | 1,1 % | 197k | 71 % | 0 % | 28 % | 150k | 0 | 141k | 0,7 min | 31,7k / 74,1k | 0 (0) | 0 | 0 | 1 | +14,8k / −0 |
| 3 | 6 | 2,0 % | 331k | 62 % | 0 % | 38 % | 368k | 0 | 99,6k | 0,3 min | 50,1k / 101k | 1 (1) | 0 | 0 | 2 | +21,0k / −0 |
| 4 | 6 | 3,7 % | 505k | 52 % | 7 % | 39 % | 438k | 0 | 150k | 0,3 min | 84,0k / 188k | 3 (3) | 0 | 0 | 2 | +36,5k / −0 |
| 5 | 6 | 5,6 % | 860k | 38 % | 15 % | 43 % | 748k | 0 | 266k | 0,3 min | 138k / 230k | 4 (4) | 0 | 0 | 2 | +49,1k / −0 |
| 6 | 6 | 8,1 % | 1,99M | 21 % | 8 % | 45 % | 1,80M | 0 | 336k | 0,2 min | 159k / 276k | 7 (8) | 0 | 0 | 3 | +68,7k / −0 |
| 7 | 6 | 11,3 % | 1,75M | 31 % | 13 % | 27 % | 1,46M | 0 | 669k | 0,4 min | 149k / 380k | 9 (11) | 0 | 0 | 4 | +73,7k / −0 |
| 8 | 6 | 13,6 % | 2,53M | 27 % | 17 % | 55 % | 2,79M | 0 | 108k | 0,0 min | 204k / 450k | 13 (19) | 0 | 0 | 4 | +54,2k / −1,7k |
| 9 | 6 | 16,0 % | 1,65M | 45 % | 29 % | 2 % | 1,59M | 0 | 226k | 0,1 min | 222k / 512k | 17 (25) | 0 | 0 | 4 | +54,8k / −259 |
| 10 | 6 | 18,8 % | 2,20M | 40 % | 32 % | 1 % | 2,00M | 0 | 199k | 0,1 min | 288k / 635k | 22 (33) | 0 | 0 | 4 | +48,0k / −867 |
| 11 | 6 | 16,8 % | 3,65M | 28 % | 25 % | 23 % | 3,63M | 0 | 116k | 0,1 min | 177k / 508k | 24 (35) | 0 | 0 | 4 | +45,8k / −19,7k |
| 12 | 3 | 10,5 % | 1,92M | 42 % | 56 % | 2 % | 1,96M | 0 | 28,2k | 0,0 min | 29,7k / 356k | 10 (18) | 0 | 0 | 4 | +0 / −0 |
| 13 | 1 | 43,5 % | 12,5M | 12 % | 35 % | 52 % | 12,0M | 0 | 522k | 0,0 min | 1,36M / 1,89M | 104 (146) | 0 | 0 | 5 | +52,9k / −0 |
| 14 | 1 | 54,7 % | 10,5M | 17 % | 54 % | 29 % | 10,5M | 0 | 530k | 0,1 min | 3,10M / 3,25M | 159 (241) | 2 | 2 | 6 | +267k / −0 |

## Quien va primero en cada minuto

| Min | Partidas | Tierra | Entra/min | Pasivo | Comercio y pesca | Conquista y botín | Gasta/min | Otras salidas | Oro al cierre | Oro parado | Tropas / techo | Edificios (niveles) | Silos | Bombas | Ayto. | Casillas + / − |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 6 | 0,5 % | 94,3k | 100 % | 0 % | 0 % | 0 | 0 | 92,9k | 1,0 min | 11,3k / 50,8k | 0 (0) | 0 | 0 | 0 | +12,5k / −0 |
| 2 | 6 | 1,2 % | 197k | 71 % | 0 % | 28 % | 150k | 0 | 127k | 0,7 min | 32,1k / 76,1k | 0 (0) | 0 | 0 | 1 | +15,4k / −0 |
| 3 | 6 | 2,1 % | 332k | 62 % | 0 % | 39 % | 368k | 0 | 99,6k | 0,3 min | 50,1k / 101k | 1 (1) | 0 | 0 | 2 | +21,7k / −0 |
| 4 | 6 | 3,7 % | 505k | 52 % | 7 % | 39 % | 438k | 0 | 150k | 0,3 min | 84,0k / 188k | 3 (3) | 0 | 0 | 2 | +36,5k / −0 |
| 5 | 6 | 5,6 % | 860k | 38 % | 11 % | 43 % | 775k | 0 | 186k | 0,2 min | 130k / 230k | 4 (5) | 0 | 0 | 2 | +49,1k / −12 |
| 6 | 6 | 8,4 % | 1,48M | 29 % | 16 % | 44 % | 1,47M | 0 | 327k | 0,2 min | 165k / 281k | 7 (8) | 0 | 0 | 3 | +74,5k / −9 |
| 7 | 6 | 11,9 % | 1,75M | 31 % | 13 % | 27 % | 1,46M | 0 | 607k | 0,4 min | 149k / 339k | 9 (11) | 0 | 0 | 3 | +92,0k / −1 |
| 8 | 6 | 14,0 % | 2,50M | 28 % | 18 % | 50 % | 2,48M | 0 | 189k | 0,1 min | 189k / 463k | 18 (27) | 0 | 0 | 4 | +42,2k / −331 |
| 9 | 6 | 17,7 % | 2,50M | 36 % | 38 % | 26 % | 2,10M | 0 | 226k | 0,1 min | 276k / 559k | 27 (37) | 0 | 0 | 5 | +58,7k / −1 |
| 10 | 6 | 23,7 % | 10,3M | 10 % | 33 % | 52 % | 10,8M | 0 | 287k | 0,0 min | 1,20M / 1,39M | 69 (101) | 0 | 0 | 6 | +274k / −0 |
| 11 | 6 | 38,3 % | 12,3M | 12 % | 46 % | 39 % | 12,5M | 0 | 390k | 0,0 min | 2,13M / 1,82M | 103 (145) | 0 | 0 | 6 | +354k / −0 |
| 12 | 3 | 41,3 % | 20,3M | 7 % | 29 % | 64 % | 19,9M | 0 | 428k | 0,0 min | 2,47M / 2,10M | 114 (172) | 0 | 0 | 5 | +274k / −0 |
| 13 | 1 | 43,5 % | 12,5M | 12 % | 35 % | 52 % | 12,0M | 0 | 522k | 0,0 min | 1,36M / 1,89M | 104 (146) | 0 | 0 | 5 | +52,9k / −0 |
| 14 | 1 | 54,7 % | 10,5M | 17 % | 54 % | 29 % | 10,5M | 0 | 530k | 0,1 min | 3,10M / 3,25M | 159 (241) | 2 | 2 | 6 | +267k / −0 |

## El mundo

«Cambian de dueño» es la parte de la tierra que pasa de estar libre a ser de alguien, y la que pasa de una nación a otra, en ese minuto. «Oro parado» es el de todas las naciones vivas, en minutos de su ingreso conjunto.

| Min | Partidas | Naciones vivas | Colonias | Tierra ocupada | Tierra del líder | De libre a nación | De nación a nación | Oro parado | Bombas lanzadas |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 6 | 90 | 276 | 88,8 % | 0,5 % | 87,39 % | 0,15 % | 0,7 min | 0 |
| 2 | 6 | 85 | 197 | 97,2 % | 1,2 % | 8,27 % | 16,91 % | 0,3 min | 0 |
| 3 | 6 | 75 | 148 | 97,7 % | 2,1 % | 0,54 % | 16,26 % | 0,3 min | 0 |
| 4 | 6 | 67 | 117 | 98,0 % | 3,7 % | 0,38 % | 16,04 % | 0,3 min | 0 |
| 5 | 6 | 60 | 76 | 98,8 % | 5,6 % | 0,70 % | 19,28 % | 0,3 min | 0 |
| 6 | 6 | 51 | 46 | 99,2 % | 8,4 % | 0,46 % | 21,96 % | 0,3 min | 0 |
| 7 | 6 | 46 | 19 | 99,7 % | 11,9 % | 0,36 % | 23,31 % | 0,4 min | 0 |
| 8 | 6 | 39 | 10 | 99,8 % | 14,0 % | 0,13 % | 17,64 % | 0,2 min | 0 |
| 9 | 6 | 32 | 3 | 99,9 % | 17,7 % | 0,11 % | 21,32 % | 0,3 min | 0 |
| 10 | 6 | 28 | 1 | 99,9 % | 23,7 % | 0,01 % | 23,42 % | 0,2 min | 0 |
| 11 | 6 | 24 | 0 | 99,9 % | 38,3 % | 0,00 % | 27,13 % | 0,2 min | 0 |
| 12 | 3 | 23 | 0 | 100,0 % | 41,3 % | 0,00 % | 28,31 % | 0,2 min | 0 |
| 13 | 1 | 21 | 0 | 100,0 % | 43,5 % | 0,00 % | 3,71 % | 0,2 min | 1 |
| 14 | 1 | 14 | 0 | 100,0 % | 54,7 % | 0,00 % | 18,59 % | 0,1 min | 2 |

