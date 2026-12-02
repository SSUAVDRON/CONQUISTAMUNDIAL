# Duración de la partida rápida

Generado por `node herramientas/duracion.js` (motor doc-2.9; perfil clasico-21). El mundo con 90 naciones de la IA (normal), sus colonias y un «jugador» llevado por la IA dificil; semillas 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14; tope 30 min. 14 partidas en 202 s.

**Mediana de fin: 13:01** (de 10:43 a 15:05).

| Semilla | Fin | Gana | Motivo | Tierra al 50 % | Al 90 % | Sin colonias | Jugador eliminado |
|---|---|---|---|---|---|---|---|
| 1 | 14:44 | Paraguay | dominio | 0:30 | 1:15 | 11:45 | 12:15 |
| 2 | 11:59 | Burkina Faso | dominio | 0:30 | 1:15 | 11:30 | — |
| 3 | 12:40 | Zambia | dominio | 0:30 | 1:15 | — | — |
| 4 | 13:45 | China | dominio | 0:30 | 1:15 | 11:30 | 10:45 |
| 5 | 12:32 | Mozambique | dominio | 0:30 | 1:15 | 11:45 | 12:15 |
| 6 | 12:42 | Malí | dominio | 0:30 | 1:15 | 11:30 | 11:45 |
| 7 | 12:07 | Sudán del Sur | dominio | 0:30 | 1:15 | — | — |
| 8 | 13:28 | Libia | dominio | 0:30 | 1:15 | 11:30 | — |
| 9 | 13:57 | España | dominio | 0:30 | 1:15 | 10:45 | — |
| 10 | 15:05 | Botsuana | dominio | 0:30 | 1:15 | 10:00 | — |
| 11 | 14:52 | Yemen | dominio | 0:30 | 1:15 | 12:30 | 13:15 |
| 12 | 13:21 | Nigeria | dominio | 0:30 | 1:15 | 12:45 | 7:30 |
| 13 | 10:43 | Egipto | dominio | 0:30 | 1:15 | 10:00 | 9:00 |
| 14 | 12:29 | Zambia | dominio | 0:30 | 1:15 | 11:00 | 10:15 |

**Botín.** Parte de todo el oro ingresado que viene de eliminar a otros: el «jugador», mediana 62 %; el ganador, mediana 60 %. Oro con el que cae una colonia: mediana 56k (máximo 256k); una nación: mediana 22k (máximo 23396k).
Del oro del «jugador» (mediana): eliminar a otros 10 %, tomar ayuntamientos 50 %, capitales estratégicas 0 %.

Tierra del líder (mediana de las semillas, en %) al final de cada minuto:

| Minuto | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Líder | 0 | 0,5 | 1,1 | 2,1 | 3,5 | 4,8 | 6,3 | 7,9 | 10,2 | 12,8 | 17 | 26 | 35,5 | 37,5 | 32,9 | 56,7 |

**Prueba descartada (doc-2.9): menos botín al tomar un ayuntamiento.** Con 80k fijos en lugar de 250k (`MECH.capital.lootBase`), el botín pasa a ser el 46 % del oro del «jugador» (29 % del ganador), pero la mediana de fin sube a **16:17** (de 12:28 a 20:48): ese oro es lo que hace despegar al líder al final. Se deja en 250k para no alargar la partida.
