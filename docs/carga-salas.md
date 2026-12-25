# Prueba de carga de las salas

Generado por `node herramientas/carga-salas.js` (auditoría DEV06). Cada cliente es completo: sala, simulación y lockstep, con el mismo cliente MQTT por WebSocket que la web. Los clientes despliegan y mandan órdenes al azar (expansión, ataques y emojis) cada 2–6 s. «Confirmación» = desde que un invitado manda una orden hasta que la ve aplicada en un turno del anfitrión. «Arranque» = desde «Iniciar partida» (con los 3 s de cuenta atrás) hasta tener el inicio completo.

| Fecha | Clientes | Duración | Mapa | IA / colonias | Ticks/s (anfitrión) | Desincronizaciones | Retraso máx. de un invitado | Confirmación p50 / p95 / máx. | Órdenes | Arranque | Memoria | Equipo · red · build |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-14 13:09 | 16 | 2 min | europa | 60 / 278 | 9.88 | 0 clientes · 0/2 huellas distintas | 0 ticks | 147 / 225 / 303 ms | 353 | 3.3 s (2 fragmentos) | 1645 MB por hilo | 4 × Intel(R) Xeon(R) Processor @ 2.30GHz, 17 GB · servidor de pruebas en el mismo equipo (WebSocket local) · fd0f7ae + entrega C (DEV06) |
| 2026-11-14 13:20 | 32 | 10 min | mediano | 60 / 130 | 9.89 | 0 clientes · 0/11 huellas distintas | 2 ticks | 129 / 216 / 516 ms | 3646 | 3.3 s (3 fragmentos) | 2891 MB por hilo | 4 × Intel(R) Xeon(R) Processor @ 2.30GHz, 17 GB · servidor de pruebas en el mismo equipo (WebSocket local) · fd0f7ae + entrega C (DEV06) |

## Con mala red (1.5)

Generado por `node herramientas/red-mala.js` (17 s): partidas de 4 jugadores sobre una red de mentira con retraso, vaivenes y pérdidas, siempre las mismas. «Orden» = desde que un invitado la manda hasta que se ve aplicada. «Parón» = más de 0,3 s sin que avance su juego. No sustituye a probar con móviles y redes reales.

| Red (ida, vaivén, pérdidas) | Orden 50 % / 95 % antes | Ahora | Parones por minuto antes | Ahora | El peor, antes | Ahora |
|---|---|---|---|---|---|---|
| Buena (50 ms, 10, 0 %) | 320 / 380 ms | 320 / 360 ms | 0 | 0 | – | – |
| Normal (90 ms, 35, 0,3 %) | 480 / 720 ms | 540 / 720 ms | 2 | 0 | 540 ms | – |
| Móvil (120 ms, 90, 1 %) | 700 / 1200 ms | 740 / 1040 ms | 8,9 | 0,4 | 900 ms | 360 ms |
| Mala (200 ms, 180, 4 %) | 1140 / 2240 ms | 1120 / 1940 ms | 14,7 | 2,2 | 1280 ms | 520 ms |

| El anfitrión desaparece sin avisar | Antes | Ahora |
|---|---|---|
| Red normal | 16,8 s parados | 5,4 s |
| Red de móvil | 16,9 s | 5,5 s |
| Red mala | 17,5 s | 6,1 s |

Qué ha cambiado: cada mensaje de turnos repite los ocho últimos (perder uno ya no obliga a pedirlo), los turnos con órdenes salen al momento, el colchón del invitado crece con su red (hasta 0,6 s) y el anfitrión se da por ido a los 5 s de silencio si la conexión propia va bien. Barrido de 117 cortes de 3,5 a 9,5 s con 2, 3 y 4 jugadores: siempre un solo anfitrión, la misma partida para todos y nadie fuera. Un corte del anfitrión de menos de 5 s no le quita el puesto; si vuelve justo al darle por perdido, el parón puede llegar a unos 8 s con la peor red.

| El móvil del anfitrión pasa a segundo plano 20 s (se congela) | Antes | Ahora |
|---|---|---|
| Red normal | como si desapareciera: 16,8 s parados | 0,4 s |
| Red de móvil | 16,9 s | 0,3 s |
| Red mala | 17,5 s | 0,4 s |

Cede el mando en el momento de ocultarse. Barrido de 504 casos (2, 3 y 4 jugadores, tres redes, de 0,2 a 45 s fuera, congelándose antes o después) y otros 1.008 mezclando clientes de la versión anterior: siempre un solo anfitrión, la misma partida para todos y nadie fuera. Con clientes viejos en la sala el parón es de hasta 6,6 s. Con tres navegadores de verdad (Chromium, congelando la página del anfitrión 15 s): 0,1 s, y al volver sigue jugando. Sin probar en móviles reales.

### Volver tras recargar

Tres navegadores de verdad (Chromium; el que recarga, un móvil simulado) con un servidor de salas en el mismo equipo. Antes se repetía la partida entera desde el primer turno; ahora se revive la foto guardada y se juegan los turnos que faltan.

| Duración de la partida | De recargar a poder pulsar «Volver» | De pulsar a ver la partida | De pulsar a estar al día |
|---|---|---|---|
| 10 s | 2,9-3,3 s | 1,9-2,0 s | 2,0-2,1 s |
| 40 s | 2,9-3,4 s | 1,5-1,9 s | 2,1-3,0 s |
| 9 min y medio (5.722 turnos) | 2,9 s | 1,8 s | 2,5 s |

Ya no depende de lo larga que sea la partida. La foto se comprueba con la primera huella del anfitrión; si no coincide, se repite entera como antes.

Barrido con la red de mentira (`tests/arnes-red.js`): 352 partidas de 2 a 4 jugadores con hasta un 10 % de pérdidas y tres recargas en cada una, en momentos al azar y también del anfitrión, y otras 135 mezclando clientes de la versión anterior. Siempre un solo anfitrión y la misma partida para todos. Sin probar en móviles reales ni con los servidores públicos.

Por internet, en la web de prueba y solo con el repetidor de la web (el camino más lento: 450-850 ms de ida y vuelta desde aquí): el invitado está al día 3,5 s después de pulsar y el anfitrión que recarga, 4,9 s; las huellas de los tres, iguales.
