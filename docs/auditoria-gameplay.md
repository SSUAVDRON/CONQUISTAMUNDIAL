# Auditoría local: «Trinchera: evolución del gameplay y rendimiento» (V1.0)

Inventario de lo que el documento pide frente a lo que el juego ya hace, antes de tocar nada (paso 0 del documento). 4-dic-2026.

**Cómo se ha hecho.** Lectura del código de `src/`, `index.html`, `css/`, `tests/`, `herramientas/` y `docs/`. Dos cosas se han ejecutado de verdad: la pulsación larga sobre un rival en un móvil de 390 × 844 (navegador sin pantalla) y la medición de partidas completas de `herramientas/duracion.js` con las reglas de hoy. Lo demás es lectura: donde pone «sin comprobar» no se ha visto funcionando.

**Estado del repositorio.** `main`, `desarrollo` y el árbol de trabajo son idénticos (`ce20664`); no hay cambios locales sin guardar que se puedan pisar.

Estados: **ya existe** · **parcial** · **ausente** · **no aplica**.

## Las tres fricciones reales

| Fricción que cuentan los jugadores | Qué hay hoy | Estado |
|---|---|---|
| En móvil no se sabe cuántas tropas tiene un rival grande si su etiqueta queda fuera o está partido | Hay una ficha de nación que se abre con pulsación larga desde cualquier casilla suya, pero no se anuncia en ningún sitio y ocupa 328 × 412 px (media pantalla). Los fragmentos secundarios solo llevan bandera, sin nombre ni tropas | parcial |
| Tedio al colocar muchos edificios con mucho oro | Un edificio por orden: 3 toques por edificio en móvil; en PC, Mayús mantiene el modo. No hay lotes ni lista de edificios propios | ausente |
| Estancamiento en fases avanzadas | Ver «Economía y fase avanzada»: los precios tienen tope y el oro no se convierte en fuerza; con solo IA la partida acaba hacia el minuto 12 | sin medir con humanos |

## 1. Lectura de tropas en móvil (Spec 02, P0)

| Qué pide | Dónde está | Qué hace hoy | Estado | Riesgo | Propuesta |
|---|---|---|---|---|---|
| Resolver el dueño desde cualquier fragmento | `src/main.js` `tileAt` (2243), `onRightClick` (2854) | La casilla tocada da el dueño (`game.owner[tile]`): funciona igual en el cuerpo principal y en un exclave | ya existe | — | Reutilizar tal cual |
| Tarjeta de nación (nombre, color, tropas) | `index.html` `#panel-nacion` (1282); `src/ui.js` `openNation` / `closeNation` / `_updateNation` (906–923) | Ficha completa: bandera, nombre, relación, tropas, territorio, botín, aliados y diplomacia. Se refresca cada 200 ms, se cierra con ✕ y sola si la nación cae. Es un panel fijo del HUD: no se mueve con la cámara | ya existe, pero grande | En móvil tapa media pantalla (comprobado: 328 × 412 en 390 × 844) | Estado compacto de la misma ficha (una línea: bandera, nombre, tropas) encima de los controles; «ver más» abre la de hoy. Nada de un segundo sistema |
| Abrirla sin atacar en móvil | `src/input.js` `LONG_PRESS_MS = 500` (8), temporizador (84–89) | Pulsación larga = clic derecho: abre la ficha y no ataca al levantar. Arrastrar o pellizcar la cancela (umbral táctil 10 px) | ya existe (comprobado en móvil: se abre, 0 ataques) | Nadie sabe que existe: no hay pista ni se explica en la guía de la partida | Pista la primera vez y una línea en la guía. Botón «inspeccionar» solo si lo decides (ver decisiones) |
| Que un toque no ataque por accidente | `src/main.js` `aimTap` (2230); `src/toque.js` `resolveTap`, `TAP_RADIUS_PX = 24` | Un toque sobre un rival ataca. Tocar su etiqueta también. Un toque en mar, tierra propia o aliada se desvía al objetivo atacable más cercano | decisión de diseño | Cambiar esto toca la costumbre de combate de todos | No cambiarlo: el toque sigue siendo «atacar» y la pulsación larga «mirar» |
| Cifra abreviada y exacta al ampliar | `src/format.js` `formatNumber`, `formatTroops`, `fmtTroops` | Abreviadas (12.3k, 1.45M) y exacta solo hasta 9 999 | parcial | — | Añadir un formato exacto con separador de miles |
| «No disponible», nunca 0, si no se conoce el dato | — | No hay niebla: las tropas de todos son públicas (mapa, ficha, clasificación) | no aplica | — | Solo como salvaguarda si falta el dato; no inventar reglas de inteligencia |
| Persistir al mover la cámara o el zoom; cerrar con ✕ o al elegir otra; invalidar si muere | `src/ui.js` 906–923 | Ya lo hace | ya existe | — | Conservar en el estado compacto |
| En PC, hover o selección | `src/ui.js` `updateTooltip` (3123) / `_tipHtml`; clic derecho | Tooltip sobre cualquier casilla (nombre, tropas, %, edificio, defensa). Clic derecho abre la ficha | ya existe | — | Nada |
| Etiquetas secundarias (nombre + tropas) en fragmentos grandes | `src/render.js` `_labelStage` (≈1276), `_findExclaves` (≈1397), `_drawLabels` (≈4186), banderas de exclaves (4343–4360), `labelAt` (1740) | Una etiqueta por nación, en su zona más ancha, recalculada cada 500 ms. Los fragmentos secundarios (hasta 8) solo pintan la bandera. Ya hay antisolape y recorte por pantalla | parcial | Coste de dibujo en móvil; solapes con edificios y murallas | Nombre y tropas en los fragmentos que se ven grandes en pantalla, con el antisolape que ya existe y un tope por pantalla. Solo dibujo: no toca la simulación |
| Etiqueta principal coherente | `src/render.js` `_labelStage` / `_findExclaves` | El nombre va a la zona «más gruesa» y los exclaves se calculan respecto a la «más grande»: pueden no coincidir | posible fallo, sin comprobar | — | Comprobarlo y unificar el criterio en esta misma entrega |
| Clasificación como acceso | `src/main.js` `onFocusPlayer` (2970) | Tocar una fila lleva la cámara a la nación y abre su ficha. En móvil la fila no muestra tropas salvo en la lista ampliada | ya existe | — | Nada |

## 2. Construcción y mejoras múltiples (Spec 03, P0)

| Qué pide | Dónde está | Qué hace hoy | Estado | Riesgo | Propuesta |
|---|---|---|---|---|---|
| Multiplicadores ×1 / ×5 / ×10 / ×25 / máximo | `src/ui.js` (bandeja de construir), `src/main.js` `onClick` | Una orden = un edificio. PC: 2 acciones, y Mayús mantiene el modo. Móvil: 3 toques por edificio | ausente | — | Selector de cantidad en la bandeja, igual en PC y móvil |
| Coste acumulado real en la vista previa | `src/mecanicas.js` `priceFor` (464); `src/game.js` `buildCost` (3145) | El precio sube con cada edificio **y** cada nivel, y tiene tope: ciudad 125k · 2ⁿ hasta 1M; puerto y fábrica comparten escalera; puesto 50k · (n+1) hasta 250k; antimisiles 1,5M · (n+1) hasta 3M. Mejorar cuesta lo mismo que uno nuevo | ya existe (unitario) | `buildCost` escribe en el jugador: la vista previa no puede llamarlo N veces sin más | Una función pura que recorra la escalera N veces y devuelva unidades válidas, coste total y oro restante. La usan la vista previa **y** el motor |
| Una sola orden de lote, revalidada en el motor y cobrada una vez | `src/multiplayer.js` `INTENT_TYPES` (994), `cleanIntent` (998), límites `MAX_MSG_BYTES 3500`, `MAX_TICK_BYTES 2800`; `src/game.js` `_applyIntents`, `canBuild` (3213), `build` (3304) | No hay orden de lote y `cleanIntent` descarta las listas. `build` valida y cobra en el acto | ausente | Es simulación compartida (lockstep): un error desincroniza la partida en línea | Orden nueva con una lista corta de casillas (máximo 25, cabe de sobra en el tope de bytes). El motor revalida cada casilla en orden y cobra solo lo que construye |
| Idempotencia (id único de lote) | `src/game.js` 1264 (`bankSeq` de la reserva) | La reserva ya ignora órdenes repetidas con un número de secuencia | ya existe el patrón | — | Mismo patrón: número de lote por jugador |
| Restricciones (costa, separación, desbloqueos) | `src/game.js` `canBuild`, `upgradeTarget` (3165), `snapBuildTile` (3259); `src/config.js` `buildingMinDist` (130) | Costa para puertos; 3 casillas entre edificios; desbloqueo por nivel del ayuntamiento. Una casilla a menos de 3 de un edificio propio del mismo tipo se convierte en **mejora** | ya existe | En un lote, una casilla puede volverse mejora sin avisar, y dos casillas pueden ir al mismo hueco | La vista previa enseña qué será edificio nuevo, qué mejora y qué se descarta, con el motivo |
| Mejorar varios a la vez | `src/game.js` `upgradeTarget`, `upgradeCost` | Una obra por edificio; no se pueden encadenar niveles en una orden. Nivel máximo 5 | ausente | — | «Mejorar ×N» = N edificios distintos de ese tipo, del nivel más bajo al más alto. Un edificio sigue con una obra cada vez |
| Construcción espacial (zona, línea para puestos) | `src/main.js` `onClick`; `src/bot.js` `_pickBuildTile` (usa el azar de la partida: no vale para la interfaz) | No existe | ausente | Arrastrar en móvil choca con mover el mapa | Primero, reparto automático alrededor del punto tocado con vista previa y «Confirmar». La línea para puestos, después y solo si hace falta |
| Cooperativo | `src/main.js` `roleAllows` (2555) | Separa construcción militar y económica por papel | ya existe | — | El lote pasa por el mismo filtro |
| Unidades (buques, bombas) | `src/game.js` `_canBuildWarship`, `_canLaunchMissile` | Se compran de una en una | — | Las bombas no deben hacerse más decisivas | Fuera del lote |
| Pruebas de integridad | `tests/edificios.test.js`, `fabricas`, `buques`, `reserva` (secuencia), `reconexion` | Ninguna de lotes | ausente | — | La tabla del documento, como pruebas: oro que se acaba a mitad, lote repetido, casilla perdida antes de ejecutar, dos casillas al mismo hueco, nivel máximo, mismo resultado en dos equipos, reconexión |

## 3. Gestor de infraestructura (Spec 03, P1)

| Qué pide | Dónde está | Qué hace hoy | Estado | Riesgo | Propuesta |
|---|---|---|---|---|---|
| Lista de edificios por tipo, cantidad y nivel; localizar; mejorar varios | — | No hay panel de edificios propios. La bandeja solo cuenta cuántos puedes pagar | ausente | El documento lo sitúa «en el panel del ayuntamiento», y ese panel se acaba de simplificar a petición tuya | Pestaña «Edificios» en la ventana «Desarrollo» (botón y tecla I), que ya existe. El panel del ayuntamiento no crece |
| Rentabilidad solo con fórmulas reales | `src/ui.js` «Si construyes ahora» (≈2369); `tests/amortizacion.test.js` | La pestaña Economía ya calcula el retorno de ciudad, fábrica y puerto. Puertos y fábricas tienen ingreso con azar | parcial | Prometer cifras que luego no se cumplen | Reutilizar ese cálculo y marcarlo como estimación donde hay azar |

## 4. Economía y fase avanzada (Spec 04, P1)

| Qué pide | Dónde está | Qué hace hoy | Estado | Riesgo | Propuesta |
|---|---|---|---|---|---|
| Medir antes de tocar el equilibrio | `herramientas/duracion.js` → `docs/duracion.md`; `herramientas/economia-apertura.js`, `calibrar.js`; `src/resumen.js` `Grabador` (228) | Partidas completas sin pantalla, deterministas por semilla (14 semillas en unos 3 min): fin, ganador, botín y tierra del líder por minuto. El grabador muestrea solo al humano | parcial | — | Ampliar la herramienta: oro por fuente y minuto, gasto, oro parado, tropas, edificios y cambios de frontera. Mismas semillas antes y después |
| Ingresos por fuente | `src/game.js` (≈4786, `goldBreakdown`), `p.income` (9 fuentes), `p.spent`, `p.incomeHist` | Ya se acumula todo por fuente | ya existe | — | Nada |
| Desglose económico en la partida | `src/ui.js` `_devTab` (2288), `_sampleEconomy`; `index.html` `#pd-economia` | «Desarrollo → Economía»: oro por minuto y por fuente, gastado, «si construyes ahora». En la barra, «+X/s» | ya existe | — | No duplicar |
| No bajar ingresos por intuición | — | — | — | Norma vigente: no alargar las partidas ni hacer más decisivas las bombas | Cualquier cambio de equilibrio, después de medir y con antes y después |
| Diagnóstico local | `src/diagnostico.js` (38–52) | `oroPasivo` no suma el impuesto del territorio y `oroEvento` no suma la pesca (comprobado en el código) | fallo menor | Solo afecta a `?diag=1` | Corregirlo en la entrega de medición |
| Especializaciones del ayuntamiento (P2) | `src/tecnologias.js` `TECHS` (36), `SPECS` (57); `src/mecanicas.js` `PROFILES` (50–51) | Ya hay tecnologías (economía, militar, defensa) y especializaciones (industria, infraestructura, urbano), pero solo en el perfil «Trinchera». «Clásico», el de la partida rápida, las tiene apagadas | ya existe (solo en un perfil) | Duplicar un sistema que ya existe | Si se quiere en Clásico, activar y adaptar lo que hay, bajo un interruptor |

**Qué se ve en el código (hipótesis, no medido con humanos).** El oro pasivo crece con el territorio y con el nivel del ayuntamiento (+20 % por nivel). Los precios, en cambio, tienen tope (1M desde la cuarta ciudad, puerto o fábrica). Lo único sin tope es el ayuntamiento (150k × 1,62 por nivel: unos 30M el nivel 12) y las bombas (750k / 5M / 25M). El oro no compra tropas. Resultado probable: en la fase avanzada sobra oro y no hay en qué gastarlo salvo bombas, y las murallas, la reserva y el «todos contra el líder» frenan al que pasa del 35–45 % del mapa.

**Qué dice la medición (vuelta a pasar hoy, reglas actuales).** `node herramientas/duracion.js`, 14 semillas, el mundo con 90 naciones de la IA y un «jugador» llevado por la IA difícil: **mediana de fin 11:52** (de 10:49 a 16:10), las 14 por dominio. El resultado es idéntico, partida a partida, al informe anterior: los cambios de murallas y del panel no han movido la simulación. Tierra del líder (mediana): 9,8 % en el minuto 8, 17,5 % en el 10, 39,8 % en el 12; las partidas que siguen vivas después se quedan dos o tres minutos con el líder entre el 36 % y el 41 %. El 61 % del oro del ganador viene de eliminar a otros.

Es decir: con solo IA la partida se decide entre el minuto 10 y el 12, y cuando no se decide ahí es cuando se atasca. Eso encaja con lo que cuentan los jugadores, pero no lo demuestra: falta verlo en partidas con humanos (decisiones 6 y 7).

## 5. Guerra, objetivos e IA (Spec 05, P2)

| Qué pide | Dónde está | Qué hace hoy | Estado | Propuesta |
|---|---|---|---|---|
| Vista táctica de frentes | `src/attack.js` `Attack` (6); `src/ui.js` `#combates`, `MAX_FRONTS = 4` (85) | Cada ataque es una entidad con tropas y frontera. El HUD muestra hasta 4 tarjetas con barra, retirar, reforzar y centrar | parcial | Añadir solo lo que falte tras las entregas P0 y P1 |
| Reserva hacia un frente | `src/game.js` (reserva: depositar, sacar, secuencia); `src/reserva-ui.js` | La reserva se saca al país, no directa a un frente | ausente | Decisión de diseño; no antes de medir |
| Objetivos estratégicos dinámicos | `src/estrategia.js` (capitales estratégicas, fijas), `src/lugares.js` (lugares que reaparecen), `src/objetivos.js` (lista personal) | Hay puntos fijos, lugares que rotan y objetivos personales | parcial | Reutilizar los lugares; nada nuevo sin datos |
| Fase de dominación | `src/game.js` `_checkDominion` (5085); `src/config.js` `dominionHoldTicks 300` (112) | Ya existe: quien llega a la meta de territorio y la mantiene 30 s gana | ya existe | Experimentos solo con interruptor |
| Perfiles de IA | `src/bot.js` `BotBrain` (20) | Rasgos continuos (agresividad, diplomacia, lealtad…), 4 dificultades; ya van contra el líder | parcial | Arquetipos con nombre solo si la medición lo pide |

## 6. Rendimiento y legibilidad (Spec 06, P1)

| Qué pide | Dónde está | Qué hace hoy | Estado | Propuesta |
|---|---|---|---|---|
| Legibilidad por nivel de zoom | `src/render.js` (umbrales repartidos por el dibujo) | Los edificios, capitales, lugares, vías y flechas aparecen según el zoom, pero cada uno con su número suelto | parcial | Reunir los umbrales en una tabla con nombre, sin cambiar lo que se ve, y probarla |
| Plan de medición | `herramientas/perfilado.cjs` → `docs/rendimiento-perfil.md`; telemetría de fps (min 1, 5, 10, 15); contador de fps opcional | Hay perfilado y telemetría de fps. No hay prueba de sesión larga ni de memoria | parcial | Guion de 30 min que mida fps, tiempo de fotograma y memoria; presupuestos del documento como umbrales |
| Calidad adaptable | `src/render.js` `adaptQuality`, modo ligero, `equipo-justo` | Ya baja calidad sola en equipos justos | ya existe | Nada |
| WebGL o workers | — | Canvas 2D, sin workers | ausente | Solo si el perfil demuestra que compensa (lo dice el documento) |

## 7. Retención (Spec 07, P2)

Ya existen: partida rápida, partida guiada, consejos, guía, enlace de sala, reto con la misma semilla (`?reto=`), temporadas de 30 días y competitivo. Ausentes: reto diario con semilla, repeticiones que se puedan ver, otros idiomas y torneos. Nada de esto entra en P0 ni P1 y el documento pide no rediseñar menús.

## 8. Dependencias con murallas, puerta y panel del ayuntamiento

- **Murallas y puerta.** Son solo dibujo (`src/muralla.js`, `src/render.js`): salen de la casilla y el nivel del ayuntamiento. El lote no las toca. Las etiquetas secundarias y la vista previa de un lote se dibujan encima y hay que comprobar que no se pisan.
- **Panel del ayuntamiento.** Su botón «Mejorar» sigue siendo de un nivel cada vez (la obra del ayuntamiento es única y lleva tiempo): los multiplicadores no le afectan. El gestor de edificios no va dentro de este panel.
- **Tarjeta compacta de nación.** En móvil tiene que caber encima del panel del ayuntamiento y de la barra de ataque sin tapar ninguno de los dos.

## 9. Decisiones de diseño pendientes

1. **Cómo se abre la tarjeta en móvil.** Hoy: pulsación larga. Opciones: dejarla y enseñarla (pista y guía), o añadir además un botón «inspeccionar» en la barra. Recomendado: sin botón nuevo.
2. **Tocar la etiqueta de un rival en móvil.** Hoy ataca. Opciones: seguir atacando o abrir la tarjeta. Recomendado: seguir atacando (el toque es atacar, la pulsación larga es mirar).
3. **Dónde caen los edificios de un lote.** Reparto automático alrededor del punto tocado con vista previa y «Confirmar», o arrastrar una zona. Recomendado: reparto automático; la línea para puestos, después si hace falta.
4. **Si el lote no se puede cumplir entero** (falta oro o se pierde una casilla antes de ejecutarse). Construir lo que quepa y cobrar solo eso, o todo o nada. Recomendado: lo que quepa, avisando de cuántos se han hecho.
5. **Dónde va el gestor de edificios.** Pestaña «Edificios» en «Desarrollo» o dentro del panel del ayuntamiento. Recomendado: en «Desarrollo».
6. **Dónde se nota el estancamiento.** ¿Partida rápida contra la IA, salas con amigos o competitivo? ¿Perfil Clásico o Trinchera? ¿Hacia qué minuto? Sin esto no se puede reproducir.
7. **Telemetría anónima de economía y duración** (oro parado y duración de la partida, sin datos personales). Recomendado: sí; es la única manera de ver partidas con humanos.

## 10. Lo que no se ha comprobado

- La ficha de nación en tableta y en móvil apaisado.
- El posible desajuste entre la etiqueta principal y los exclaves.
- El coste de dibujo de las etiquetas en un móvil real.
- El estancamiento con jugadores humanos: la medición es de partidas con solo IA.
