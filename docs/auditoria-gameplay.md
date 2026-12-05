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
| Objetivos estratégicos dinámicos | `src/estrategia.js` (capitales estratégicas, fijas), `src/lugares.js` (lugares que reaparecen), `src/objetivos.js` (lista personal) | Hay puntos fijos, lugares que rotan, objetivos personales y, desde doc-2.16, puntos en disputa por rondas (`DISPUTA` en `src/estrategia.js`) | hecho (9b) | Medido en `docs/disputas.md`; nada más sin datos |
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

## 11. Estado tras las entregas (5-dic-2026)

Segundo repaso del documento, punto por punto, después de las entregas 6 (lectura de tropas), 7 (lotes) y 8 (gestor, línea, medición). **Hecho** quiere decir publicado y con pruebas. Lo **pendiente** lleva el motivo. Las secciones 1 a 10 se quedan como estaban: son la foto de antes.

### Especificación 02 · Lectura de tropas en móvil (P0)

| Punto del documento | Estado | Dónde está o por qué no |
|---|---|---|
| Inspector de nación desde cualquier fragmento, sin atacar | Hecho | Pulsación larga (ya existía) y ficha recogida en una línea (350 × 48 px) que se despliega al tocarla; pista en las tres primeras partidas del dispositivo y línea en la guía |
| Cifra abreviada, exacta al ampliar y «No disponible» (nunca 0) | Hecho | `formatExact`, `fmtTroopsExact`, `fmtTroopsKnown` en `src/format.js` |
| Se mantiene al mover la cámara o el zoom; se cierra con ✕, al elegir otra o si la nación cae | Hecho | Ya lo hacía la ficha; se conserva recogida |
| Etiqueta secundaria (nombre y tropas) en fragmentos grandes, con límite por pantalla y sin solapes | Hecho | Trozos de radio ≥ 24 px, hasta 6 por pantalla, mayores primero |
| Etiqueta principal coherente con los fragmentos | Hecho | Arreglado en la entrega 6 |
| Botón «inspeccionar»; que tocar la etiqueta abra la ficha | No se hace (decisiones 1 y 2) | El toque sigue siendo «atacar» y la pulsación larga «mirar»: cambiarlo toca la costumbre de combate de todos |
| Verlo en una tableta y medir el coste de las etiquetas en un móvil real | Pendiente | En este entorno no hay dispositivos: solo navegador emulado |

### Especificación 03 · Construir y mejorar varios (P0) y gestor (P1)

| Punto del documento | Estado | Dónde está o por qué no |
|---|---|---|
| Multiplicadores ×1 · ×5 · ×10 · ×25 · máximo | Hecho | Franja de colocar, igual en el ordenador y en el móvil |
| Vista previa con unidades válidas, coste acumulado real, oro restante y restricciones | Hecho | `planBatch`; el oro restante («Te quedan 6.13M») llegó en la entrega 8 |
| Una sola orden por lote, revalidada en el motor, cobrada una vez e idempotente | Hecho | `buildBatch` y `upgradeBatch` (`doc-2.13`), número de orden por jugador |
| Construcción espacial con vista previa y confirmación | Hecho, con reparto automático | Los edificios se reparten alrededor del toque. Arrastrar una zona no se hace: en el móvil choca con mover el mapa (decisión 3) |
| Construcción lineal para puestos defensivos | Hecho (entrega 8) | «En línea»: dos toques y se reparten entre ambos (`lineSites`) |
| Puertos solo en costa; separación y reglas existentes | Hecho | La vista previa y el motor usan las mismas comprobaciones |
| Mejorar varios | Hecho | «Mejorar ×N» son N edificios distintos, del nivel más bajo al más alto. Encadenar varios niveles en un mismo edificio no: el juego tiene una obra por edificio |
| Gestor de infraestructura: por tipo, cantidad y nivel; localizar; mejorar varios | Hecho (entrega 8) | Pestaña «Edificios» de «Desarrollo» (`src/gestor.js`). No va en el panel del ayuntamiento, que se simplificó a petición tuya |
| Rentabilidad con fórmulas reales | Parcial | El gestor dice lo que da cada tipo con tus cifras y lo que cuesta subirlo. El retorno estimado sigue en «Economía → Si construyes ahora», sin duplicarlo |
| Tabla de integridad | Hecho | Como pruebas: `tests/lote.test.js` (18) y la de reconexión con lotes |
| Buques, bombas y silo en lote | No se hace, a propósito | Las bombas no deben hacerse más decisivas |

### Especificación 04 · Economía y fase avanzada (P1; especializaciones, P2)

| Punto del documento | Estado | Dónde está o por qué no |
|---|---|---|
| Medir por minuto ingresos por fuente, gasto, oro parado, tropas, edificios y cambios de frontera, con las mismas semillas | Hecho (entrega 8) | `herramientas/economia-partida.js` → `docs/economia-partida.md` y `.json`; `--comparar` saca el antes y después |
| Desglose económico en la partida | Ya existía | «Desarrollo → Economía» |
| Diagnóstico local (`?diag=1`) fiable | Hecho (entrega 8) | El oro pasivo ya lleva el impuesto del territorio y el de eventos, la pesca; sale de lo que el motor ingresó de verdad |
| No bajar ingresos por intuición | Se cumple | No se ha tocado ningún número de equilibrio en estas entregas |
| Medirlo con personas | Pendiente (decisiones 6 y 7) | Hace falta telemetría anónima —no aprobada— o partidas de prueba observadas |
| Especializaciones del ayuntamiento y planes de inversión | Pendiente (P2) | Ya hay tecnologías y especializaciones en el perfil «Trinchera». Llevarlas a «Clásico» es un cambio de equilibrio: primero medir |

**Qué dice la medición nueva** (6 semillas, el mundo con 90 naciones de la IA; detalle en `docs/economia-partida.md`):

- **Con la IA no sobra oro.** Desde el minuto 3 quien va primero guarda menos de medio minuto de su propio ingreso, y el ganador acaba habiendo gastado del 98 % al 100 % de todo lo que ingresó. La hipótesis de la sección 4 («en la fase avanzada sobra oro y no hay en qué gastarlo») no se ve en la simulación: la IA siempre encuentra qué comprar (más de 100 edificios y 145 niveles en el minuto 11). A una persona le costaba quince toques levantar cinco ciudades; eso es lo que han quitado los lotes y el gestor. Si después de esto a los jugadores les sigue sobrando oro, el problema es de reglas y habrá que verlo con partidas de personas.
- **La partida se decide por botín, entre el minuto 10 y el 12.** Al líder le entran 2,5M por minuto en el minuto 9 y 10,3M en el 10; en los minutos 10 a 13, entre el 39 % y el 64 % de lo que ingresa es conquista y botín. Coincide con lo medido antes (mediana de fin 12:18 con estas seis semillas).
- **Las bombas son pocas y las lanza quien ya va ganando.** Entre 0 y 5 por partida contando a todas las naciones (en dos de las seis, ninguna); la primera no llega antes de 8:34, y 11 de las 13 las lanza quien acaba ganando. Rematan, no dan la vuelta a la partida. Es el número a vigilar si algún día se toca el oro: que no suba.
- **El mapa no se para.** Entre el 16 % y el 28 % de la tierra cambia de nación cada minuto desde el minuto 2. El único minuto de parón visto (3,7 %) es el 13 de la partida que llega a 14:20.

Todo esto es IA contra IA. Sirve para comparar reglas con las mismas semillas; no dice cómo juega una persona.

### Especificación 05 · Guerra, objetivos e IA (P2)

Era lo último del documento (P2) y se ha empezado después de cerrar P0 y P1, cuando lo pediste.

- **Frentes — hecho (entrega 9a, doc-2.14).** Cada tarjeta de combate dice cómo va ese frente (avanzas, frenado, pierdes, lo contienes), hacia dónde queda y deja reforzarlo con la reserva del ayuntamiento en una orden. `src/frentes.js`.
- **Perfiles de la IA — hecho (entrega 9c, doc-2.15).** Seis caracteres hechos solo con acciones que la IA ya tenía, sin oro ni tropas de más. Medido con 24 semillas (`docs/ia-perfiles.md`): la partida no se alarga (mediana 12:37 → 12:10; −12 s ± 28 s semilla a semilla) y hay menos bombas (4,2 → 3,8). Competitivo no los lleva. Lo que **no** se ha conseguido y queda dicho: la expansionista sale algo más débil que sin carácter (cruzar el mar le cuesta tropas) y la comercial no acaba con más puertos que las demás; sus frases en la ficha no prometen lo que no hacen.
- **Objetivos estratégicos dinámicos — hecho (entrega 9b, doc-2.16).** «Puntos en disputa»: por rondas de 90 s, unos cuantos puntos estratégicos que ya existían (no las capitales) y que están entre dos naciones pierden su guarnición y pagan un premio de oro, una sola vez, a quien los tenga al acabar. El premio es el mismo para cualquiera (un minuto de ingresos de la nación media) y un punto no repite en la ronda siguiente: nada que se pueda exprimir reconquistando y nada que premie o castigue ir en cabeza. La IA los tiene en cuenta con lo que ya sabía hacer. Medido con 48 semillas (`docs/disputas.md`): la partida no se alarga (−0 s ± 19 s semilla a semilla) y hay menos bombas (3,2 → 2,5). Competitivo y la partida guiada no la llevan. La «fase de dominación» que el documento pedía probar ya existía (doc-2.8) y las condiciones de victoria no se han tocado.
- Con la medición de economía, lo primero que habría que mirar —si se confirma con personas— sigue siendo el salto de botín del minuto 10.

### Especificación 06 · Rendimiento y legibilidad (P1)

| Punto del documento | Estado | Dónde está o por qué no |
|---|---|---|
| Legibilidad por nivel de zoom | Hecho (la tabla) | `src/zoom.js`: los 25 umbrales del dibujo, con nombre, ordenados y repartidos en las cuatro escalas del documento (mundial, continental, regional, cercana), con prueba. Reunirlos no cambia lo que se ve. Mover alguno es ya un ajuste visual, a decidir viéndolo en el móvil |
| Culling, agrupación y límite de etiquetas | Ya existía | Edificios ajenos como puntos de lejos, placas con antisolape, hasta 6 rótulos secundarios |
| Plan de medición: fps, p95, simulación, memoria, tareas largas; sesión de 30 min | Hecho (herramienta y una pasada) | `herramientas/sesion-larga.cjs` → `docs/sesion-larga.md` y `.json`. Resultado, abajo |
| Dispositivos reales | Pendiente | No hay dispositivos en este entorno. En el Redmi: ajuste «Contador de fps» durante una partida mundial entera, mirando sobre todo los dos primeros minutos (fps y si sale «juego al N %») |
| Draw calls; 100, 500, 1.000 y 5.000 edificios | No aplica tal cual | El dibujo es Canvas 2D (no hay llamadas de dibujo que contar: se mide el tiempo de dibujo por fotograma). El documento pide esos volúmenes «solo si son válidos»: la sesión medida dice cuántos edificios llega a haber de verdad |
| Red | Medida aparte | `docs/carga-salas.md` |
| Calidad adaptable y reducir efectos | Ya existía | `adaptQuality`, modo ligero, HUD ligero en equipos justos |
| WebGL o workers | No se hace | El documento lo condiciona a que el perfil lo pida, y no lo pide |
| Feedback ligero de las mejoras del ayuntamiento | Ya existía | Murallas que crecen con el nivel (entrega del 4-dic) |

**Resultado de la sesión larga** (30 minutos por perfil, tres partidas mundiales seguidas en cada uno; tablas en `docs/sesion-larga.md`, medidas en `docs/sesion-larga.json`). Es Chromium sin interfaz y sin GPU, no un teléfono: vale para ver tendencias, no para saber a cuántos fps va el Redmi.

- **Sin bloqueos.** Ninguna tarea de 200 ms o más en ninguno de los dos perfiles (la más larga, 166 ms en el móvil frenado y 116 ms en el ordenador).
- **Sin degradación progresiva.** Cada partida pesa más según avanza y la siguiente vuelve a empezar igual de ligera: 34 → 37 → 35 fps en el primer minuto de cada una en el perfil de móvil, 60 → 60 → 60 en el ordenador.
- **Sin fuga de memoria.** Dentro de una partida la memoria sube unos 20 MB (de 402 a 425 MB) y al empezar la siguiente vuelve a su sitio (402 → 405 → 405 MB). En el menú, entre partidas, 340 MB las dos veces. Lo que sí se ve es el tamaño: una partida mundial ocupa unos 400 MB, mucho para un móvil de 4 GB; cuadra con el pendiente de que el territorio se guarda por triplicado.
- **Ordenador: en presupuesto casi siempre.** 57,5 fps de mediana y la partida al 100 % de su ritmo los 30 minutos. 18 de 30 minutos con el p95 en un fotograma (16,7 ms); el resto pierde alguno (p95 de 33 ms) con el mundo más lleno, hacia los 300 edificios y 50–90 barcos. El peor minuto, 37 fps.
- **Perfil de móvil frenado (CPU ×4): no llega.** 24 fps de mediana, p95 de 66,7 ms y ningún minuto dentro de los 33,3 ms. Aquí pesa que el dibujo va por software; en un teléfono lo hace la GPU. No lo doy por malo ni por bueno hasta verlo en el Redmi.
- **El dato que más importa: con una CPU así, la partida va más lenta que el reloj.** 83 % de mediana, y 41–50 % en los dos primeros minutos de cada partida mundial, cuando unas 390 naciones y colonias se expanden a la vez (cada turno cuesta más de lo que cabe en un fotograma y el juego frena en vez de acumular retraso). Hacia el final vuelve al 99 %. En un equipo así, una partida de 12 minutos dura unos 15: justo lo que no quieres. Si pasa en el Redmi, lo que hay que abaratar es la simulación del arranque, no el dibujo.
- **Para comprobarlo sin cronómetro**, el «Contador de fps» de Ajustes ahora lo dice: si la partida va por debajo del 90 % de su ritmo, pone «juego al N %» debajo de los fps (`GamePace` en `src/ritmo.js`; solo lee, no toca la simulación; en línea no sale, ahí el ritmo lo marca la red). Probado en el navegador: con la CPU frenada sale «24 fps / juego al 43 %»; en el ordenador, solo «60 fps».
- **Edificios de verdad:** en todo el mundo llega a haber unos 310 a la vez (y hasta 87 barcos). Los volúmenes de 500, 1.000 y 5.000 del documento no se dan en una partida rápida mundial.
- **Nodos de la página: no es una fuga.** Pasa de unos 5.000 en la primera partida a unos 6.000–6.300 en las siguientes. Mirado aparte (tres partidas cortas seguidas, contando por zonas): lo que sube tras la primera es el menú, que se rellena con lo de la partida jugada (unos 500), la pantalla de fin, que se queda rellena hasta la siguiente (unos 200 con una partida corta, más con una entera) y el HUD (unos 120). De la segunda a la tercera, 21 nodos más en el menú y nada en el resto.

### Especificación 07 · Retención (P2)

- **Reto diario con semilla — hecho (entrega 9d).** La misma partida para todos cada día, con marca y racha. Solo en el navegador: sin tabla en el servidor, porque enviar resultados es telemetría y esa decisión (la 7) sigue abierta. Un botón en la portada; no se ha rediseñado nada.
- **Repeticiones — hecho (entrega 9e).** La repetición del mapa de las cinco últimas partidas se guarda comprimida en el dispositivo y se ve desde la ficha de cada partida; «Vídeo» la convierte en un vídeo corto para compartir. Las repeticiones deterministas (volver a simular orden a orden) no se han hecho: atarían lo guardado a una versión exacta del motor.
- **Otros idiomas — descartado** (dijiste que no hace falta). **Torneos — pendiente**, sin pedir.

### Decisiones

Resueltas con la opción recomendada (te las conté al empezar las entregas): 1 (pulsación larga y pista, sin botón nuevo), 2 (tocar la etiqueta sigue atacando), 3 (reparto automático con vista previa; la línea para puestos, hecha), 4 (se construye lo que quepa y se cobra solo eso) y 5 (el gestor, en «Desarrollo»). **Siguen abiertas la 6 y la 7:** dónde notas tú el estancamiento, y si quieres telemetría anónima de economía y duración. Sin una de las dos no se puede ir más allá de la IA.

### Lo que sigue sin comprobar

- Nada de esto se ha visto en un teléfono de verdad: todo es navegador emulado (móvil vertical y apaisado, y ordenador).
- Si en el Redmi la partida va más lenta que el reloj al empezar una partida mundial (el contador de fps lo dice).
- La ficha de nación en tableta.
- El coste de dibujo de las etiquetas y de la vista previa de un lote en un móvil real.
- El estancamiento y el oro parado con personas.
