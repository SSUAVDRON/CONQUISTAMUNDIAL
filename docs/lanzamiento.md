# Plan para abrir Trinchera al público

Aprobado el 22-dic-2026. Decisiones: servidor propio más adelante (el
multijugador sale como «beta»), español e inglés, web propia y CrazyGames.
Se congelan ligas, cofres, monedas y modos nuevos hasta tener datos de gente
real. No se toca el equilibrio de las partidas normales, clasificatorias ni en
línea.

Orden: 0.1 → 0.3 → 0.4 → 4.1 → 1.1 → 1.2 → 0.2 → 1.5 → 1.3 y 1.4 → fase 2 →
fase 3 → 4.2 y 4.3 → fase 5 → fase 6.

| Entrega | Qué | Estado |
|---|---|---|
| 0.1 | Fallos que echan al jugador | hecha (22-dic-2026) |
| 0.3 | Integridad que no necesita servidor propio | hecha (22-dic-2026) |
| 0.4 | Recuento de fallos, página del dueño y copias | hecha (22-dic-2026) |
| 4.1 | Base de idiomas | hecha (22-dic-2026) |
| 1.1 | Colocar naciones deprisa | hecha (22-dic-2026) |
| 1.2 | Relieve y suelo en segundo plano | hecha (22-dic-2026) |
| 0.2 | Seguir la partida tras recargar | hecha (22-dic-2026) |
| 1.5 | Multijugador mejor sin servidor propio | hecha (25-dic-2026) |
| 1.3 y 1.4 | Portada ligera y memoria | hecha (25-dic-2026) |
| Fase 2 | La primera partida perfecta | pendiente |
| Fase 3 | Que luzca perfecto | rediseño hecho (25-dic); falta que apruebes las capturas de antes y después |
| 4.2 y 4.3 | Traducir y cambiar de idioma | pendiente |
| Fase 5 | Que se comparta solo | pendiente |
| Fase 6 | Abrir las puertas | pendiente |

## Fase 0 · cerrada el 22-dic-2026

50 partidas automáticas en el navegador (25 en PC y 25 en un móvil simulado, 14
mapas), con el jugador llevado por la IA difícil hasta ganar, perder o caer
eliminado: **0 errores**, y al final las cuentas del territorio, el oro y las
tropas cuadran en todas. Acabaron 28 (22 ganadas) y en 22 el jugador cayó antes.

La primera tanda no valía: la IA del jugador no llegaba a pensar y se quedaba
quieto. Se repitió entera. De la segunda, 4 fallaron al quedarse sin memoria el
equipo de pruebas (corrían a la vez otras mediciones); repetidas aparte, bien.

## 1.5 · Multijugador mejor sin servidor propio

Añadido el 22-dic-2026 a petición del dueño: el servidor sigue para más
adelante, pero lo que hay se mejora ya. Hoy cada mensaje viaja a la vez por
tres servidores públicos gratuitos y por el repetidor de la web.

| Paso | Hoy | Qué se hace | Cómo se sabe que está |
|---|---|---|---|
| 1. Medir | Solo hay medidas con todo en el mismo equipo | Banco de pruebas con retraso, pérdidas y cortes, y las mismas cifras antes y después | Tabla en `docs/carga-salas.md` |
| 2. Entrar antes | Se espera al servidor preferido hasta 5 s aunque otro ya haya contestado | Entrar con el primero que conteste; los demás se suman después | Con el preferido caído, se entra en menos de 1,5 s |
| 3. Que se note menos si se va el anfitrión | Si se corta sin avisar, el relevo llega a los 15 s | Detectarlo antes y dar el mando a quien mejor conexión tenga; un móvil que pasa a segundo plano lo cede | Relevo en 6 s o menos, sin partidas partidas ni relevos falsos con mala red |
| 4. Volver tras un corte | Al recargar se repite la partida entera desde el principio | Partir de la foto guardada (0.2) y pedir solo los turnos que faltan | Volver a una partida de 10 min en menos de 5 s, con la misma huella |
| 5. Ver la conexión | Un aviso cuando ya se ha cortado | Señal de cada jugador en la sala y en la partida | Capturas en PC y móvil |
| 6. Conexión directa entre jugadores | No hay | **No se hace** (decisión del dueño, 25-dic-2026): cada jugador podría averiguar la dirección IP de los demás | – |

Hechos los pasos del 1 al 5 (cifras en `docs/carga-salas.md`, «Con mala red»):
el banco de pruebas; entrar con el primer servidor que conteste; menos parones;
el relevo del anfitrión en unos 5-6 s, que va a quien mejor puede llevar la
partida; el móvil que pasa a segundo plano cede el mando en el acto; tras
recargar se vuelve desde la foto guardada, y la conexión de cada jugador se ve
en la sala y en la partida. Además, dos jugadores ya no salen del mismo color
(todos los nuevos entraban con el azul de fábrica).

No cambia el equilibrio ni las reglas. Lo que sigue necesitando servidor: que
el anfitrión no tenga ningún poder, varias partidas públicas a la vez y no
depender de servicios ajenos.

## Metas

Partida en 5 s o menos en el móvil simulado (hoy, 22,7 s en la web
real) y menos de 300 MB de memoria; quien juega por primera vez gana 7 de cada
10 veces; para salir de la beta, 75 % de quien entra llega a jugar, más de 10
min de media, 12 % vuelve al día siguiente y menos de 1 error por cada 200
partidas.

## 1.3 y 1.4 · Portada ligera y memoria

- **Conexión solo al usarla.** Cada visitante se conectaba al multijugador al
  abrir la página, y el tráfico crecía con el cuadrado de los visitantes.
  Ahora la portada no abre ninguna conexión: hace una consulta pequeña cada
  15 s para saber cuántos esperan en la partida pública. Comprobado con
  navegadores: 0 conexiones en la portada, entrar en la partida pública de un
  toque, dos jugadores que se encuentran, cola, escuadra con enlace, y la
  conexión suelta al minuto de no usarla.
- **Un fallo grave que salió al probarlo:** si quien abría la sala se iba, a
  los demás de una partida pública, de la cola en línea o de una escuadra se
  les congelaba la página. Corregido, con su prueba (`tests/salas.test.js`):
  la sala pasa a quien llevaba más tiempo.
- **Memoria del motor:** las tablas por casilla pasan de 21 a 12 bytes sin
  cambiar ni un resultado (mismas huellas en tres mapas).
- **Memoria del mapa y del dibujo:** la masa de tierra y la de agua de cada
  casilla van en una sola tabla (`GameMap.masas`); las marcas del dibujo, en un
  byte (`Renderer.hot`); y la portada suelta su copia del mundo (23 MB) al
  empezar la partida y la recupera al volver. En el mundo, en el móvil simulado
  y sin contar lo que el navegador tiene por limpiar: 241 MB al elegir sitio y
  276 a los 1.900 turnos (antes de este último paso, 281 y 315).
- **Arranque:** primero solo lo que se ve. El mapa de la tarjeta, las
  ilustraciones de los edificios, Progreso, Tienda, la ficha del perfil y la
  mesa de sonido se preparan con el menú ya abierto (`compuerta` y
  `colaDeFondo`, `src/ratos.js`); si se entra antes en una sección, se hace en
  ese momento. La hoja de estilos va compactada (`herramientas/compacta-css.js`)
  y la letra de los títulos, con el juego (`fuentes/`): no se pide nada a
  Google. `herramientas/carga.cjs` mide ahora como una primera visita de verdad
  (sin sonido hasta tocar la pantalla).

Medido en la web de prueba, con un móvil simulado (procesador cuatro veces más
lento y 9 Mb/s) y pulsando «Jugar» 2,5 s después de salir la portada:

| | Antes | Ahora | Tope |
|---|---|---|---|
| Portada | 6,4-7,5 s | 3,8 s (mediana de 5; de 3,7 a 4,7) | 4 s |
| De pulsar «Jugar» a la partida | 2,1-2,6 s | 2,6 s | 5 s |
| Memoria al empezar | 280 MB | 240 MB | 300 MB |

**Corrección (25-dic, noche).** Esta tabla decía «en cuanto sale la portada», y
no era así. Repetido más tarde, con la máquina de pruebas más lenta: 4,4 s
esperando esos 2,5 s y **6,9 s pulsando al instante, por encima del tope de
5 s**. La versión anterior da lo mismo en las mismas condiciones (4,3 y
6,6-6,9 s). Queda pendiente bajar ese caso (`carga.cjs --movil --ya`).

En PC, la portada pasa de 3,6 a 2,2 s. **Sin comprobar:** móviles de verdad
(sobre todo un iPhone y uno barato), Safari y Firefox.

## Rediseño: todo más limpio (fase 3, adelantada el 25-dic a petición del dueño)

- **Portada:** un solo botón protagonista, los dos modos y cuatro accesos. Los
  iconos salen de una letra propia (`fuentes/iconos.woff2`,
  `herramientas/iconos-fuente.py`), iguales en todos los aparatos; los emojis
  quedan para las reacciones de verdad.
- **Partida:** menos botones a la vez y solo los avisos que te afectan. Lo que
  pasa entre otros va a la campana.
- **Momentos** (`src/momentos.js`, `UI._tira`): conquistar una nación, tomar
  una capital, la primera conquista, subir el ayuntamiento y ponerse en cabeza
  salen en una tira dorada, de una en una; varias naciones seguidas se cuentan
  juntas. En el mapa, dos ondas de tu color (`Fx.celebra`). El móvil da un
  golpe corto (`src/vibracion.js`), que se apaga en Ajustes → Sonido; el
  iPhone no deja vibrar desde una web.
- **Sonido:** cada efecto, a su volumen (`MEZCLA`, `src/sonido.js`; se mide con
  `herramientas/sonidos.cjs`).
- **Menús:** cada dato, una sola vez. Repasados con un perfil nuevo y con uno de
  60 partidas, en nueve tamaños de 320 a 1920 px: sin textos cortados.
- **Fallos encontrados al repasar:** en los móviles de menos de 360 px los tres
  botones de construir salían vacíos; una llave suelta en los estilos dejaba
  sin efecto la regla del portón (no llegó a publicarse; ya hay prueba); un
  Sargento salía como «Recluta» en Competitivo y en la presentación.

**Sin comprobar:** los sonidos y la vibración en un móvil de verdad.
