# Caracteres de la IA: medición

Generado con `node herramientas/ia-perfiles.js` · compilación f6a200f · reglas doc-2.15. El mundo, 90 naciones de la IA (normal), sus colonias y el perfil Clásico; el «jugador» lo lleva una IA difícil sin carácter. Cada semilla se juega dos veces: **con** caracteres (regla `aiProfiles`) y **sin** ellos (la IA de antes). Tope de 30 minutos.

## Lo que no debe empeorar

| | Sin caracteres | Con caracteres |
|---|---|---|
| Partidas que acaban | 24 de 24 | 24 de 24 |
| Fin de la partida (mediana) | 12:37 | 12:10 |
| Fin de la partida (media) | 12:41 | 12:29 |
| Diferencia de duración, semilla a semilla (con − sin) | — | −12 s de media, ± 28 s de error típico (24 partidas) |
| Fin más temprano y más tardío | 10:58 – 17:59 | 10:27 – 17:50 |
| Bombas de todos, por partida (media) | 4,2 | 3,8 |
| Bombas por minuto de partida | 0,32 | 0,30 |
| Primera bomba (mediana) | 8:45 | 9:15 |
| Guerras abiertas entre naciones, por minuto | 155,6 | 159,7 |
| Alianzas firmadas, por partida | 93,0 | 96,5 |
| Naciones vivas al minuto 3 (media) | 83,5 | 83,5 |
| Tierra del líder al minuto 3 | 1,1 % | 1,1 % |
| Naciones vivas al minuto 6 (media) | 58,6 | 61,7 |
| Tierra del líder al minuto 6 | 5,7 % | 6,0 % |
| Naciones vivas al minuto 9 (media) | 37,5 | 38,9 |
| Tierra del líder al minuto 9 | 14,0 % | 14,3 % |

## Partida a partida

| Semilla | Sin: fin | Sin: gana | Sin: bombas (1.ª) | Con: fin | Con: gana | Con: bombas (1.ª) |
|---|---|---|---|---|---|---|
| 1 | 11:09 | Chad | 0 (—) | 13:13 | Guinea (diplomática) | 0 (—) |
| 2 | 11:55 | Tanzania | 5 (9:30) | 11:02 | Congo (comercial) | 0 (—) |
| 3 | 11:37 | Guinea | 4 (8:45) | 13:23 | Burkina Faso (comercial) | 8 (8:45) |
| 4 | 12:44 | Argentina | 0 (—) | 13:36 | Irak (industrial) | 1 (9:00) |
| 5 | 12:40 | Camerún | 1 (12:15) | 12:44 | Egipto (comercial) | 3 (9:15) |
| 6 | 14:20 | el jugador | 3 (12:45) | 14:16 | Argelia (agresiva) | 7 (10:00) |
| 7 | 11:47 | Burkina Faso | 2 (8:15) | 11:17 | Siria (comercial) | 6 (6:00) |
| 8 | 11:05 | Congo | 2 (10:15) | 12:28 | Chad (comercial) | 3 (9:15) |
| 9 | 12:24 | Níger | 4 (8:15) | 10:37 | Costa de Marfil (diplomática) | 0 (—) |
| 10 | 13:05 | el jugador | 0 (—) | 11:33 | Egipto (comercial) | 0 (—) |
| 11 | 12:23 | Turquía | 1 (8:15) | 10:27 | R. D. del Congo (comercial) | 1 (9:15) |
| 12 | 14:55 | Argelia | 6 (12:15) | 15:20 | Sudán (industrial) | 9 (8:45) |
| 13 | 11:42 | Burkina Faso | 5 (7:15) | 10:51 | Zambia (agresiva) | 2 (9:45) |
| 14 | 11:41 | Guinea | 5 (6:45) | 12:46 | Laos (diplomática) | 4 (8:30) |
| 15 | 17:59 | Uzbekistán | 12 (9:15) | 11:39 | R. D. del Congo (comercial) | 0 (—) |
| 16 | 12:55 | Zambia | 9 (9:00) | 13:15 | Ghana (defensiva) | 2 (11:15) |
| 17 | 13:08 | Níger | 11 (7:30) | 11:51 | Ghana (defensiva) | 6 (9:30) |
| 18 | 12:35 | Centroáfrica | 0 (—) | 11:18 | Gabón (agresiva) | 2 (9:30) |
| 19 | 12:42 | Turquía | 6 (8:45) | 11:05 | Turquía (expansionista) | 6 (6:15) |
| 20 | 13:42 | Chad | 10 (8:15) | 14:46 | Malasia (agresiva) | 13 (9:30) |
| 21 | 12:54 | Turquía | 5 (9:15) | 13:01 | Argelia (agresiva) | 1 (13:00) |
| 22 | 10:58 | Somalia | 0 (—) | 17:50 | Turkmenistán (defensiva) | 4 (15:00) |
| 23 | 12:54 | el jugador | 9 (6:30) | 10:49 | Alemania (industrial) | 11 (7:30) |
| 24 | 11:18 | Costa de Marfil | 1 (10:45) | 10:43 | Ghana (defensiva) | 2 (8:15) |

## Qué hace cada carácter

Medias por nación en las partidas con caracteres y, entre paréntesis, **las mismas naciones en la misma partida sin ellos**: así se ve lo que cambia el carácter y no dónde le ha tocado nacer. «Tierra al 4»: la que tiene al acabar el reparto de la tierra libre (0 si ya ha caído). «Tope»: lo más que llega a tener. «Cae antes del 6»: eliminadas en los seis primeros minutos. «Guerras/min»: guerras que abre contra otras naciones por minuto que sigue viva.

| Carácter | Naciones | Tierra al 4 | Tope | Cae antes del 6 | Guerras/min | Colonias que conquista | Desembarcos | Alianzas | Bombas | Gana |
|---|---|---|---|---|---|---|---|---|---|---|
| 🧭 Expansionista | 370 | 0,63 % (0,66 %) | 1,84 % (2,49 %) | 35 % (36 %) | 3,21 (3,15) | 3,11 (3,23) | 3,82 (2,81) | 2,20 (2,11) | 0,02 (0,04) | 1 |
| 🏭 Industrial | 340 | 0,60 % (0,62 %) | 2,36 % (2,33 %) | 39 % (39 %) | 3,23 (3,23) | 2,70 (2,72) | 2,57 (2,77) | 2,06 (2,13) | 0,04 (0,04) | 3 |
| ⚓ Comercial | 389 | 0,65 % (0,61 %) | 3,21 % (3,00 %) | 38 % (44 %) | 3,20 (3,23) | 3,21 (3,08) | 2,84 (2,84) | 2,14 (1,99) | 0,07 (0,05) | 8 |
| 🛡 Defensiva | 344 | 0,65 % (0,64 %) | 2,68 % (2,39 %) | 37 % (38 %) | 2,68 (3,03) | 3,06 (3,21) | 2,66 (2,91) | 2,20 (2,05) | 0,03 (0,05) | 4 |
| 🗡 Agresiva | 371 | 0,55 % (0,61 %) | 2,50 % (2,62 %) | 45 % (42 %) | 3,49 (3,21) | 2,81 (3,13) | 2,43 (2,97) | 1,74 (1,99) | 0,07 (0,05) | 5 |
| 🕊 Diplomática | 346 | 0,65 % (0,61 %) | 2,35 % (2,13 %) | 34 % (42 %) | 2,86 (3,09) | 3,27 (2,89) | 2,97 (2,51) | 2,35 (1,94) | 0,01 (0,05) | 3 |

Lo que tienen construido al minuto 8 las que siguen vivas con caracteres y sin ellos (medias por nación; entre paréntesis, las mismas sin carácter). «Niveles»: la suma de los niveles de sus edificios.

| Carácter | Vivas en las dos | Ciudades | Fábricas | Puertos | Fuertes | Antimisiles | Silos | Buques | Niveles | Ayuntamiento | Aliados |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 🧭 Expansionista | 100 | 1,74 (2,18) | 0,44 (0,56) | 1,55 (1,93) | 1,13 (1,27) | 0,00 (0,02) | 0,01 (0,00) | 0,79 (0,84) | 6,2 (8,3) | 2,39 (2,39) | 1,71 (1,84) |
| 🏭 Industrial | 76 | 2,24 (2,25) | 0,84 (0,66) | 2,08 (1,86) | 1,45 (1,33) | 0,00 (0,00) | 0,01 (0,00) | 0,80 (1,04) | 9,7 (8,4) | 2,57 (2,71) | 1,80 (1,83) |
| ⚓ Comercial | 94 | 2,11 (2,49) | 0,61 (0,73) | 1,88 (2,00) | 1,29 (1,32) | 0,00 (0,00) | 0,00 (0,00) | 0,98 (1,00) | 8,1 (9,0) | 2,47 (2,71) | 1,82 (1,62) |
| 🛡 Defensiva | 88 | 1,95 (2,40) | 0,66 (0,67) | 1,74 (1,88) | 1,90 (1,43) | 0,00 (0,00) | 0,00 (0,01) | 0,60 (0,90) | 8,9 (8,6) | 2,36 (2,58) | 1,59 (1,66) |
| 🗡 Agresiva | 87 | 2,06 (2,13) | 0,59 (0,63) | 1,43 (1,83) | 1,24 (1,25) | 0,00 (0,00) | 0,01 (0,01) | 0,84 (1,01) | 7,0 (7,9) | 2,33 (2,54) | 1,66 (1,92) |
| 🕊 Diplomática | 83 | 2,25 (2,23) | 0,80 (0,63) | 1,92 (1,99) | 1,28 (1,35) | 0,00 (0,00) | 0,01 (0,01) | 0,98 (0,81) | 8,4 (8,7) | 2,52 (2,66) | 2,00 (1,66) |
