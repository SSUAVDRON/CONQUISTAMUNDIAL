# Puntos en disputa: medición

Generado con `node herramientas/disputas.js` · compilación c95edd6 · reglas doc-2.16. El mundo, 90 naciones de la IA (normal, con su carácter), sus colonias y el perfil Clásico; al jugador lo lleva una IA difícil. 48 semillas (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48), cada una jugada con la regla `disputes` y sin ella, hasta 30 min como mucho.

## Lo que no debe empeorar

| | Sin disputas | Con disputas |
|---|---|---|
| Partidas que acaban | 48 de 48 | 48 de 48 |
| Fin de la partida (mediana) | 12:29 | 12:49 |
| Fin de la partida (media) | 12:42 | 12:41 |
| Diferencia de duración, semilla a semilla (con − sin) | — | −0 s de media, ± 19 s de error típico; 25 de 48 acaban antes |
| Fin más temprano y más tardío | 9:13 – 17:50 | 9:51 – 17:00 |
| Bombas de todos, por partida (media) | 3,2 | 2,5 |
| Bombas por minuto de partida | 0,25 | 0,20 |
| Primera bomba (mediana) | 9:23 | 10:08 |
| Guerras abiertas entre naciones, por minuto | 157,7 | 158,5 |
| Naciones vivas al minuto 3 (media) | 83,6 | 83,6 |
| Tierra del líder al minuto 3 | 1,1 % | 1,1 % |
| Naciones vivas al minuto 6 (media) | 61,1 | 60,4 |
| Tierra del líder al minuto 6 | 5,9 % | 5,9 % |
| Naciones vivas al minuto 9 (media) | 38,2 | 38,8 |
| Tierra del líder al minuto 9 | 13,9 % | 13,9 % |

## Qué pasa en las rondas

| | |
|---|---|
| Rondas por partida (media) | 2,8 |
| Puntos por ronda (media) | 5,2 |
| Puntos que cambian de manos mientras dura | 41 % |
| Puntos por los que alguien cobra | 98 % |
| Los cobra la nación más grande | 11 % |
| Los cobra una de las tres más grandes | 22 % |
| Los cobra una nación de la mitad de abajo | 12 % |
| Ofensivas de la IA apuntadas a un punto, por ronda | 27,9 |
| El premio, sobre todo el oro ingresado en la partida | 0,59 % |

## Partida a partida

| Semilla | Sin: fin | Sin: gana | Sin: bombas (1.ª) | Con: fin | Con: gana | Con: bombas (1.ª) | Rondas (puntos; cambian) |
|---|---|---|---|---|---|---|---|
| 1 | 13:13 | Guinea | 0 (—) | 11:27 | Namibia | 0 (—) | 3 (17; 7) |
| 2 | 11:02 | Congo | 0 (—) | 13:14 | Turkmenistán | 0 (—) | 3 (17; 6) |
| 3 | 13:23 | Burkina Faso | 8 (8:45) | 10:23 | Siria | 4 (8:15) | 3 (15; 9) |
| 4 | 13:36 | Irak | 1 (9:00) | 11:15 | Camerún | 3 (10:15) | 3 (10; 6) |
| 5 | 12:44 | Egipto | 3 (9:15) | 12:50 | Bielorrusia | 0 (—) | 3 (17; 5) |
| 6 | 14:16 | Argelia | 7 (10:00) | 12:18 | Burkina Faso | 0 (—) | 3 (11; 7) |
| 7 | 11:17 | Siria | 6 (6:00) | 15:13 | Venezuela | 8 (10:30) | 2 (10; 4) |
| 8 | 12:28 | Chad | 3 (9:15) | 15:13 | Somalia | 1 (9:45) | 3 (15; 6) |
| 9 | 10:37 | Costa de Marfil | 0 (—) | 10:33 | Argelia | 3 (6:30) | 2 (11; 4) |
| 10 | 11:33 | Egipto | 0 (—) | 13:25 | el jugador | 4 (12:00) | 2 (8; 2) |
| 11 | 10:27 | R. D. del Congo | 1 (9:15) | 13:02 | R. D. del Congo | 0 (—) | 2 (9; 3) |
| 12 | 15:20 | Sudán | 9 (8:45) | 14:10 | el jugador | 0 (—) | 3 (15; 8) |
| 13 | 10:51 | Zambia | 2 (9:45) | 10:26 | Malí | 1 (10:15) | 3 (16; 6) |
| 14 | 12:46 | Laos | 4 (8:30) | 15:21 | Uganda | 0 (—) | 3 (15; 5) |
| 15 | 11:39 | R. D. del Congo | 0 (—) | 13:02 | Mauritania | 1 (12:30) | 3 (17; 9) |
| 16 | 13:15 | Ghana | 2 (11:15) | 11:20 | Chad | 0 (—) | 3 (15; 5) |
| 17 | 11:51 | Ghana | 6 (9:30) | 13:44 | Bielorrusia | 0 (—) | 3 (14; 6) |
| 18 | 11:18 | Gabón | 2 (9:30) | 12:48 | Sudáfrica | 5 (10:45) | 3 (16; 4) |
| 19 | 11:05 | Turquía | 6 (6:15) | 10:19 | Somalia | 2 (8:45) | 2 (11; 3) |
| 20 | 14:46 | Malasia | 13 (9:30) | 13:21 | Somalia | 14 (6:30) | 3 (16; 6) |
| 21 | 13:01 | Argelia | 1 (13:00) | 10:07 | Sudán | 0 (—) | 3 (14; 4) |
| 22 | 17:50 | Turkmenistán | 4 (15:00) | 10:50 | Kenia | 1 (9:00) | 3 (15; 3) |
| 23 | 10:49 | Alemania | 11 (7:30) | 11:32 | Etiopía | 0 (—) | 2 (12; 4) |
| 24 | 10:43 | Ghana | 2 (8:15) | 13:27 | Uzbekistán | 3 (9:30) | 3 (17; 5) |
| 25 | 12:54 | el jugador | 0 (—) | 13:12 | Uganda | 0 (—) | 3 (17; 12) |
| 26 | 11:54 | Sudán del Sur | 5 (7:00) | 12:33 | Sudán del Sur | 0 (—) | 3 (18; 3) |
| 27 | 11:53 | Guinea | 0 (—) | 12:59 | Guinea | 2 (12:00) | 3 (15; 5) |
| 28 | 15:54 | Guinea | 4 (13:15) | 13:33 | Sudán | 0 (—) | 3 (16; 9) |
| 29 | 12:53 | Afganistán | 2 (11:15) | 14:22 | Burkina Faso | 7 (10:30) | 2 (12; 7) |
| 30 | 12:55 | Ucrania | 0 (—) | 12:33 | Alemania | 5 (6:45) | 3 (14; 10) |
| 31 | 13:39 | Uruguay | 0 (—) | 12:32 | Mauritania | 3 (10:45) | 3 (14; 4) |
| 32 | 11:14 | Uganda | 2 (9:15) | 12:15 | R. D. del Congo | 0 (—) | 3 (18; 10) |
| 33 | 16:53 | R. D. del Congo | 10 (11:30) | 15:38 | Laos | 1 (15:15) | 3 (16; 8) |
| 34 | 12:37 | Ghana | 19 (8:15) | 11:09 | Gabón | 2 (10:00) | 2 (10; 2) |
| 35 | 12:22 | Centroáfrica | 0 (—) | 13:27 | Ucrania | 0 (—) | 3 (15; 8) |
| 36 | 12:01 | Siria | 0 (—) | 17:00 | Bielorrusia | 4 (10:30) | 3 (14; 4) |
| 37 | 11:47 | Gabón | 1 (11:45) | 11:06 | Chad | 6 (9:00) | 3 (16; 6) |
| 38 | 11:50 | Zimbabue | 0 (—) | 10:15 | Marruecos | 7 (8:00) | 2 (12; 2) |
| 39 | 13:29 | Mauritania | 0 (—) | 12:41 | Argelia | 11 (6:30) | 3 (15; 8) |
| 40 | 12:12 | Chad | 1 (—) | 14:01 | Guyana | 1 (10:15) | 3 (17; 6) |
| 41 | 12:29 | Marruecos | 1 (11:00) | 11:02 | Marruecos | 3 (9:00) | 3 (15; 3) |
| 42 | 12:29 | el jugador | 6 (8:15) | 15:05 | Argelia | 1 (13:45) | 3 (16; 11) |
| 43 | 9:13 | Sudán del Sur | 5 (6:30) | 9:51 | Sudán del Sur | 4 (8:15) | 2 (12; 7) |
| 44 | 11:29 | Níger | 0 (—) | 13:58 | Uganda | 0 (—) | 2 (12; 2) |
| 45 | 13:16 | Polonia | 2 (12:00) | 10:54 | Yemen | 7 (7:30) | 3 (17; 9) |
| 46 | 14:45 | Congo | 4 (9:45) | 13:07 | Nigeria | 2 (11:45) | 3 (16; 8) |
| 47 | 12:24 | Costa de Marfil | 0 (—) | 11:08 | Burkina Faso | 0 (—) | 2 (12; 7) |
| 48 | 17:07 | Chad | 1 (16:30) | 15:19 | Chad | 4 (10:45) | 3 (17; 7) |
