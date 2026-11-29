# Economía y apertura: pruebas E01–E05

Generado por `node herramientas/economia-apertura.js` · compilación `720335e` · motor `doc-2.5` · perfil `clasico` · semillas 1, 2 · el mundo con 90 naciones de la IA (dificultad normal) y sus colonias · salida recomendada · registro cada 5 s desde el final del despliegue (las tablas muestran 5, 15, 30… s; los datos enteros van en `docs/economia-apertura.json`). Tropas como en el HUD (÷10); oro/s por fuente, del desglose del motor (`goldBreakdown`).

**«Sin explicar»** = lo que ha subido el oro − lo ingresado por fuentes (base, territorio, trabajadores, bonos, comercio, pesca, conquistas, botín, regalos) + lo gastado. Si una conquista diera oro por una vía no registrada, saldría aquí.

## Semilla 1

### E01 · Sin acciones (oro fijo, ayuntamiento fundado en la salida)

| s | casillas | soldados | trab. | comprom. | reserva / cap. | oro | oro/s base | territorio | trab. | bonos | sin explicar |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 88 | 2,5k | 0 | 0 | 0 / 3,6k | 0 | 1000 | 55 | 0 | 49 | 0,0 |
| 5 | 88 | 4,4k | 0 | 0 | 0 / 3,6k | 5,5k | 1000 | 55 | 0 | 49 | -0,0 |
| 15 | 88 | 8,3k | 0 | 0 | 0 / 3,6k | 16,6k | 1000 | 55 | 0 | 49 | -0,0 |
| 30 | 88 | 11,2k | 0 | 0 | 0 / 3,6k | 33,1k | 1000 | 55 | 0 | 49 | 0,0 |
| 45 | 88 | 11,9k | 0 | 0 | 1,5k / 3,6k | 49,7k | 1000 | 55 | 0 | 49 | 0,0 |
| 60 | 88 | 12,0k | 0 | 0 | 3,6k / 3,6k | 66,2k | 1000 | 55 | 0 | 49 | 0,0 |
| 75 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 82,8k | 1000 | 55 | 0 | 49 | 0,0 |
| 90 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 99,3k | 1000 | 55 | 0 | 49 | 0,0 |
| 105 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 115,9k | 1000 | 55 | 0 | 49 | 0,0 |
| 120 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 132,4k | 1000 | 55 | 0 | 49 | 0,0 |

### E02 · Expansión (25 % a tierra libre cada vez que no hay frente)

| s | casillas | soldados | trab. | comprom. | reserva / cap. | oro | oro/s base | territorio | trab. | bonos | sin explicar | oro por conquista |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 88 | 2,5k | 0 | 0 | 0 / 3,6k | 0 | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 5 | 290 | 3,7k | 0 | 261 | 0 / 4,3k | 5,7k | 1000 | 105 | 0 | 51 | -0,0 | 0 |
| 15 | 421 | 8,5k | 0 | 26 | 0 / 4,6k | 17,4k | 1000 | 129 | 0 | 52 | 0,0 | 0 |
| 30 | 1776 | 14,0k | 0 | 139 | 0 / 6,8k | 36,3k | 1000 | 286 | 0 | 60 | 0,0 | 0 |
| 45 | 3587 | 18,5k | 0 | 1,2k | 0 / 8,8k | 57,2k | 1000 | 421 | 0 | 66 | 0,0 | 0 |
| 60 | 4228 | 26,6k | 0 | 7 | 0 / 9,4k | 80,0k | 1000 | 461 | 0 | 68 | -0,0 | 0 |
| 75 | 5260 | 32,4k | 0 | 0 | 0 / 10,3k | 103,6k | 1000 | 519 | 0 | 70 | 0,0 | 0 |
| 90 | 5260 | 33,7k | 0 | 0 | 3,7k / 10,3k | 127,4k | 1000 | 519 | 0 | 70 | 0,0 | 0 |
| 105 | 5260 | 34,0k | 0 | 0 | 10,3k / 10,3k | 151,3k | 1000 | 519 | 0 | 70 | -0,0 | 0 |
| 120 | 5260 | 34,2k | 0 | 0 | 10,3k / 10,3k | 175,1k | 1000 | 519 | 0 | 70 | -0,0 | 0 |

Casillas ganadas en 120 s: **5172** (E01: 0). Tropas enviadas: 14,3k; aún en el frente: 0; **coste medio por casilla ≈ 2,77** tropas del HUD. Oro por conquistar casillas: 0 (no hay pago por casilla); el territorio solo sube su renta explícita («territorio», regla `taxes`: 55 → 519 oro/s).

### E03 · Reparto con trabajadores frente a oro fijo (sin acciones)

| Economía | soldados 0 s | soldados 120 s | trabajadores 120 s | oro ganado | oro/s a los 120 s | de ello trabajadores | sin explicar |
|---|---|---|---|---|---|---|---|
| Oro fijo | 2,5k | 12,1k | 0 | 132,4k | 1104 | 0 | 0,0 |
| Trabajadores 90/10 | 2,3k | 10,9k | 1,2k | 268,9k | 2359 | 1200 | 0,0 |
| Trabajadores 70/30 | 1,8k | 8,5k | 3,6k | 543,7k | 4891 | 3620 | 0,0 |
| Trabajadores 50/50 | 1,3k | 6,0k | 6,0k | 818,0k | 7413 | 6030 | 0,0 |

### E04 · Fundación y mejora del ayuntamiento

Fundado a 1 s (gratis): reserva para 3,6k, murallas ×6,0, 1104 oro/s. **La mejora a nivel 1 no se pudo pagar en 120 s sin acciones** (cuesta 150,0k oro + 725 tropas; oro a los 120 s: 132,4k).

| s | casillas | soldados | trab. | comprom. | reserva / cap. | oro | oro/s base | territorio | trab. | bonos | sin explicar | nivel |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 88 | 2,5k | 0 | 0 | 0 / 0 | 0 | 1000 | 55 | 0 | 0 | 0,0 | -1 |
| 5 | 88 | 4,4k | 0 | 0 | 0 / 3,6k | 5,5k | 1000 | 55 | 0 | 49 | -0,0 | 0 |
| 15 | 88 | 8,3k | 0 | 0 | 0 / 3,6k | 16,6k | 1000 | 55 | 0 | 49 | -0,0 | 0 |
| 30 | 88 | 11,2k | 0 | 0 | 0 / 3,6k | 33,1k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 45 | 88 | 11,9k | 0 | 0 | 1,5k / 3,6k | 49,7k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 60 | 88 | 12,0k | 0 | 0 | 3,6k / 3,6k | 66,2k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 75 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 82,8k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 90 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 99,3k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 105 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 115,9k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 120 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 132,4k | 1000 | 55 | 0 | 49 | 0,0 | 0 |

### E05 · Reserva: guardar, atacar, retirar y atacar, frente a lo mismo sin reserva

|  | con reserva | sin reserva |
|---|---|---|
| Envío a los 60 s (previsto / real) | 2,4k / 2,4k | 2,4k / 2,4k |
| Envío a los 90 s (previsto / real) | 3,8k / no salió (sin tierra libre al lado) | 3,6k / no salió (sin tierra libre al lado) |
| Reserva a los 60 s | 3,6k | 3,6k |
| Soldados + reserva + comprometidas a los 120 s | 24,8k | 24,6k |
| Oro a los 120 s | 141,1k | 141,2k |
| Sin explicar | 0,0 | -0,0 |

## Semilla 2

### E01 · Sin acciones (oro fijo, ayuntamiento fundado en la salida)

| s | casillas | soldados | trab. | comprom. | reserva / cap. | oro | oro/s base | territorio | trab. | bonos | sin explicar |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 88 | 2,5k | 0 | 0 | 0 / 3,6k | 0 | 1000 | 55 | 0 | 49 | 0,0 |
| 5 | 88 | 4,4k | 0 | 0 | 0 / 3,6k | 5,5k | 1000 | 55 | 0 | 49 | -0,0 |
| 15 | 88 | 8,3k | 0 | 0 | 0 / 3,6k | 16,6k | 1000 | 55 | 0 | 49 | -0,0 |
| 30 | 88 | 11,2k | 0 | 0 | 0 / 3,6k | 33,1k | 1000 | 55 | 0 | 49 | 0,0 |
| 45 | 88 | 11,9k | 0 | 0 | 1,5k / 3,6k | 49,7k | 1000 | 55 | 0 | 49 | 0,0 |
| 60 | 88 | 12,0k | 0 | 0 | 3,6k / 3,6k | 66,2k | 1000 | 55 | 0 | 49 | 0,0 |
| 75 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 82,8k | 1000 | 55 | 0 | 49 | 0,0 |
| 90 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 99,3k | 1000 | 55 | 0 | 49 | 0,0 |
| 105 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 115,9k | 1000 | 55 | 0 | 49 | 0,0 |
| 120 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 132,4k | 1000 | 55 | 0 | 49 | 0,0 |

### E02 · Expansión (25 % a tierra libre cada vez que no hay frente)

| s | casillas | soldados | trab. | comprom. | reserva / cap. | oro | oro/s base | territorio | trab. | bonos | sin explicar | oro por conquista |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 88 | 2,5k | 0 | 0 | 0 / 3,6k | 0 | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 5 | 294 | 3,7k | 0 | 254 | 0 / 4,3k | 5,7k | 1000 | 106 | 0 | 51 | -0,0 | 0 |
| 15 | 426 | 8,5k | 0 | 17 | 0 / 4,6k | 17,4k | 1000 | 130 | 0 | 52 | 0,0 | 0 |
| 30 | 1782 | 14,4k | 0 | 34 | 0 / 6,8k | 36,6k | 1000 | 286 | 0 | 60 | 0,0 | 0 |
| 45 | 3466 | 19,9k | 0 | 944 | 0 / 8,7k | 57,8k | 1000 | 413 | 0 | 65 | 0,0 | 0 |
| 60 | 3917 | 26,6k | 0 | 90 | 0 / 9,1k | 80,3k | 1000 | 442 | 0 | 67 | 0,0 | 0 |
| 75 | 3959 | 29,3k | 0 | 13 | 0 / 9,1k | 102,9k | 1000 | 444 | 0 | 67 | 0,0 | 0 |
| 90 | 4071 | 31,4k | 0 | 0 | 4,0k / 9,2k | 125,6k | 1000 | 451 | 0 | 67 | 0,0 | 0 |
| 105 | 4071 | 31,4k | 0 | 0 | 9,2k / 9,2k | 148,4k | 1000 | 451 | 0 | 67 | 0,0 | 0 |
| 120 | 4071 | 31,4k | 0 | 0 | 9,2k / 9,2k | 171,1k | 1000 | 451 | 0 | 67 | 0,0 | 0 |

Casillas ganadas en 120 s: **3983** (E01: 0). Tropas enviadas: 14,6k; aún en el frente: 0; **coste medio por casilla ≈ 3,66** tropas del HUD. Oro por conquistar casillas: 0 (no hay pago por casilla); el territorio solo sube su renta explícita («territorio», regla `taxes`: 55 → 451 oro/s).

### E03 · Reparto con trabajadores frente a oro fijo (sin acciones)

| Economía | soldados 0 s | soldados 120 s | trabajadores 120 s | oro ganado | oro/s a los 120 s | de ello trabajadores | sin explicar |
|---|---|---|---|---|---|---|---|
| Oro fijo | 2,5k | 12,1k | 0 | 132,4k | 1104 | 0 | 0,0 |
| Trabajadores 90/10 | 2,3k | 10,9k | 1,2k | 268,9k | 2359 | 1200 | 0,0 |
| Trabajadores 70/30 | 1,8k | 8,5k | 3,6k | 543,7k | 4891 | 3620 | 0,0 |
| Trabajadores 50/50 | 1,3k | 6,0k | 6,0k | 818,0k | 7413 | 6030 | 0,0 |

### E04 · Fundación y mejora del ayuntamiento

Fundado a 1 s (gratis): reserva para 3,6k, murallas ×6,0, 1104 oro/s. **La mejora a nivel 1 no se pudo pagar en 120 s sin acciones** (cuesta 150,0k oro + 725 tropas; oro a los 120 s: 132,4k).

| s | casillas | soldados | trab. | comprom. | reserva / cap. | oro | oro/s base | territorio | trab. | bonos | sin explicar | nivel |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 88 | 2,5k | 0 | 0 | 0 / 0 | 0 | 1000 | 55 | 0 | 0 | 0,0 | -1 |
| 5 | 88 | 4,4k | 0 | 0 | 0 / 3,6k | 5,5k | 1000 | 55 | 0 | 49 | -0,0 | 0 |
| 15 | 88 | 8,3k | 0 | 0 | 0 / 3,6k | 16,6k | 1000 | 55 | 0 | 49 | -0,0 | 0 |
| 30 | 88 | 11,2k | 0 | 0 | 0 / 3,6k | 33,1k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 45 | 88 | 11,9k | 0 | 0 | 1,5k / 3,6k | 49,7k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 60 | 88 | 12,0k | 0 | 0 | 3,6k / 3,6k | 66,2k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 75 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 82,8k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 90 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 99,3k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 105 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 115,9k | 1000 | 55 | 0 | 49 | 0,0 | 0 |
| 120 | 88 | 12,1k | 0 | 0 | 3,6k / 3,6k | 132,4k | 1000 | 55 | 0 | 49 | 0,0 | 0 |

### E05 · Reserva: guardar, atacar, retirar y atacar, frente a lo mismo sin reserva

|  | con reserva | sin reserva |
|---|---|---|
| Envío a los 60 s (previsto / real) | 2,4k / 2,4k | 2,4k / 2,4k |
| Envío a los 90 s (previsto / real) | 3,8k / no salió (sin tierra libre al lado) | 3,3k / no salió (sin tierra libre al lado) |
| Reserva a los 60 s | 3,6k | 3,6k |
| Soldados + reserva + comprometidas a los 120 s | 24,1k | 22,1k |
| Oro a los 120 s | 138,9k | 139,0k |
| Sin explicar | 0,0 | -0,0 |

Las dos ramas tienen reserva a los 60 s: con las tropas al tope, el ayuntamiento recluta solo hacia ella (a la mitad del ritmo máximo), se guarde o no a mano.

## Lectura

- La columna «sin explicar» mide si el oro sube por alguna vía que no figura en sus fuentes; con todo registrado, es 0 (salvo redondeos).
- El territorio da renta solo por su regla explícita (`taxes`, «territorio» en el desglose y en la ficha del oro); conquistar casillas no paga nada por sí mismo.
- Son mediciones de esta compilación, no objetivos de equilibrio: compara ejecuciones equivalentes (misma semilla, salida y reglas).
