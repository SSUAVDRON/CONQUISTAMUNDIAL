# Trinchera

> Repositorio: `SSUAVDRON/CONQUISTAMUNDIAL`. La rama `main` tiene el código y,
> en `web/` y `prueba/`, la web empaquetada que publica Hostinger. Algunos nombres
> internos (`dist/dominia.html`, `package.json`) conservan el primer nombre
> provisional del proyecto, «dominia».

Juego de estrategia de conquista territorial en el navegador. Empiezas con un
pequeño territorio en un mundo generado al azar y compites contra naciones
controladas por el ordenador por dominar el mundo, casilla a casilla.

Sin dependencias ni paso de compilación: HTML + CSS + JavaScript (módulos ES).

**Plan de lanzamiento, 1.5: multijugador mejor sin servidor propio (25-dic-2026).**

Las cifras, antes y después, en `docs/carga-salas.md` («Con mala red»); salen de
`node herramientas/red-mala.js`, que juega partidas de verdad sobre una red de
mentira con retraso, pérdidas y cortes.

- **Entrar antes** (`connectTransport`, `src/net.js`): con el primer servidor que
  conteste; los preferidos tienen 0,4 s de margen y los demás se suman después.
- **Menos parones**: cada mensaje de turnos repite los ocho últimos
  (`REPEAT_TICKS`), los que llevan órdenes salen al momento y el colchón del
  invitado crece con su red (`BUFFER_MAX`).
- **El anfitrión desaparece sin avisar**: se le da por ido a los 5 s de silencio
  si la conexión propia va bien (`_hostVanished`), no a los 15.
- **El móvil del anfitrión pasa a segundo plano** (`segundoPlano`): cede el mando
  en el acto y dice hasta qué turno llegó, así que otro sigue sin esperar a
  nadie. Al volver es un jugador más. Un invitado con el móvil en segundo plano
  ya no para la partida de los demás.
- **A quién le toca** (`_successor`): antes un PC que un móvil, y antes quien
  tiene buena red. Cada uno dice cómo está en sus huellas (`s`), así todos
  eligen al mismo. Los empates los decide la sucesión, como siempre.
- Al despertar un móvil congelado, los demás ya no cuentan como idos
  (`_expire`): antes podía reclamar una partida que seguía sin él.

- **Volver tras recargar** (`src/foto-enlinea.js`): la partida en línea se guarda
  como la de la IA (`Guardian`), con lo que la red necesita (`NetSync.paraFoto`:
  a quién se sigue y las órdenes jugadas, para poder dárselas a otro). Al volver
  se revive y solo se piden los turnos que faltan. Solo se guarda lo que se sabe
  que es la partida de todos, y al volver se comprueba con la primera huella del
  anfitrión: si no coincide (`onFotoMala`) o falla algo, se repite entera, como
  antes. Va en su propio cajón: no pisa la partida contra la IA. Se olvida al
  salir o al acabar, y caduca con la vuelta (20 min).
- **La conexión de cada uno** (`src/senal.js`): tres barras en la sala, junto al
  reloj de la partida y, al tocarlas, la lista de todos (`src/senal-ui.js`). En la
  clasificación solo se marca a quien tiene problemas. Se mide con lo que tarda
  en volver el eco de los propios latidos y viaja con la presencia (`red`): ni
  un mensaje más. No cuenta lo que tarde una página atascada (cargando el mapa):
  eso no es la red. A solas en la sala tampoco se mide. No decide nada, es para
  saber por qué va lento.
- **Cada jugador, su color** (`coloresDeJugadores`, `src/colors.js`): si dos se
  confunden, uno toma otro, igual en todas las pantallas. Conserva el suyo quien
  lo eligió; cede el de fábrica. Solo es dibujo.

El protocolo sigue siendo el 7: quien tenga abierta la versión anterior juega con
los demás, con los tiempos de antes. Pruebas: `red-mala`, `volver-foto`,
`foto-enlinea`, `senal`, `colores` y más casos en `conexion`.

**Plan de lanzamiento, 1.3 y 1.4: portada ligera y memoria (25-dic-2026).** No
cambia la simulación (`MECH_VERSION` sigue en `doc-2.18`): mismas huellas.

- Al abrir solo se prepara lo que se ve; el resto espera a que se abra el menú
  (`compuerta` en `src/ratos.js`). La conexión del multijugador, solo al usarlo
  (`src/red-uso.js`).
- `herramientas/compacta-css.js` compacta la hoja de estilos al empaquetar.
- Memoria: `GameMap.masas` (tierra y agua en una tabla: `masaTierra(t)` y
  `masaAgua(t)`), `Renderer.hot` (todas las marcas del dibujo en un byte) y la
  portada, que suelta su mundo durante la partida (`Home.hide`).
- Cifras y lo que falta por comprobar: `docs/lanzamiento.md`.

**Plan de lanzamiento, 0.2: seguir la partida tras recargar (22-dic-2026).**

La partida contra la IA se guarda sola en el navegador (IndexedDB). Si se
recarga la página o el móvil cierra la pestaña, la portada ofrece «Continuar».

- `src/partida-guardada.js`: la foto de toda la simulación y su vuelta. Una
  partida revivida sigue exactamente igual que sin interrumpir (se compara el
  estado entero en `tests/partida-guardada-sigue.test.js`). Lo que se añada a
  la simulación entra solo; una clase nueva hay que apuntarla en `CLASES`.
- `src/seguir.js` (`Guardian`): cuándo se guarda. Cada 30 s o más, según lo que
  cueste en ese equipo y sin tocar la pantalla; y siempre al ocultar o cerrar
  la página. Al terminar, rendirse o salir, se olvida.
- Solo se puede seguir con las mismas reglas (`MECH_VERSION` y huella) y
  durante 3 días. Con dos pestañas, guarda la que empezó antes.
- Clasificatoria contra la IA: recargar ya no cuenta como abandono si se sigue.
  Dejarla, o empezar otra, cuenta como retirada. Mientras no se sabe si se
  puede seguir, no se resuelve.
- Recuento anónimo: `retoma` descuenta el abandono que se contó al salir.
- Las partidas en línea llevan su propia foto (1.5). La guiada no se guarda.

**Plan de lanzamiento, 1.1 y 1.2: entrar a jugar en segundos (22-dic-2026).**
No cambia la simulación (`MECH_VERSION` sigue en `doc-2.18`): con la misma
semilla salen las mismas posiciones, el mismo suelo y los mismos píxeles que
antes (`tests/colocar.test.js` y `tests/mapa-huellas.test.js` guardan las
huellas del código anterior).

- **Colocar las naciones** (`startFits` y `_startZone`, `src/game.js`): de 2,1 s
  a 0,3 s en un PC. Se deja de mirar un sitio en cuanto una casilla no vale, y
  las marcas son sellos en una tabla en vez de conjuntos.
- **El mapa se calcula y se pinta en segundo plano** (`src/taller.js` lo encarga,
  `src/taller-fondo.js` lo hace en un trabajador). Los mapas reales se reparten
  entre dos trabajadores a la vez (uno si hay menos de 4 núcleos): uno calcula
  masas, costas y países y el otro pinta. En la web, el mapa del mundo empieza a
  bajarse y prepararse **nada más abrirse la página**, sin esperar al juego
  (`adelanto`, en `herramientas/empaquetar.js`). Las naciones se crean mientras
  se acaba el dibujo (`createGame` y `mountGame`, `src/main.js`).
- **Si el navegador no puede** (sin trabajadores, archivo que no llega, uno que
  se calla más de 8 s), lo hace la página a ratos, como antes.
- **Los mismos cálculos, más rápidos**: masas y sombreado en dos pasadas sin
  cola (`src/map.js`), el suelo fila a fila (`soilScanner`, `src/suelo.js`) y el
  desenfoque del relieve (`src/terreno.js`).

Medido con `node herramientas/carga.cjs --movil` (procesador 4 veces más
lento, también para los trabajadores) y el juego servido en local: tras pulsar
«Jugar», de **27,8 s a 2,6 s**. Pruebas nuevas: `colocar`, `mapa-huellas` y
`taller`.

**Plan de lanzamiento, 4.1: base de idiomas (22-dic-2026).** Todos siguen
viendo el juego en español; esto es la base para el inglés.

- **Los textos nuevos nacen en los dos idiomas:** están en `src/textos-es.js` y
  `src/textos-en.js`, con las mismas claves, y se piden con `frase('clave',
  { datos })` (`src/idioma.js`). En `index.html`, el elemento lleva su clave en
  `data-t` (o `data-t-title`, `data-t-aria-label`…).
- **Pasados ya:** las dos pantallas de carga con sus consejos, el fallo del mapa
  y el diálogo del nombre. Se ven en inglés con `?idioma=en`.
- **Los de antes** se pasan en la entrega 4.2. `node herramientas/textos.js` los
  cuenta por archivo (con `--ver home.js`, los enseña) y la prueba
  `tests/idioma.test.js` no deja que la cuenta suba. Al pasar unos cuantos,
  `--apuntar` guarda la cuenta nueva.

**Plan de lanzamiento, 0.4: enterarse de los fallos (22-dic-2026).** No cambia
la simulación.

- **Los errores llegan solos** y sin decir de quién son: día, versión, dónde,
  mensaje, sitio del código y familia de navegador. El juego quita antes las
  direcciones y los correos (`cleanFault` en `src/telemetria.js`) y el servidor
  lo repite. Cada uno se manda una vez por visita; se borran a los 90 días.
- **La visita, paso a paso:** abre la página (se cuenta en `index.html`, antes
  de bajar el juego), ve la portada, empieza una partida y la acaba. También
  cuánto tardan en cargar la portada y la partida, si se vuelve otro día y cómo
  acaba cada modo. Todo en tramos, con el mismo ajuste, «No rastrear» y aviso
  antes de la primera partida. Las pruebas automáticas no cuentan.
- **La página del dueño** (`panel.html` y `api/panel.php`) lo enseña con la
  sesión del juego. A quien no tiene permiso le sale un código; para dárselo, se
  añade a `api/duenos.php` y se publica. El resumen público de antes ya no existe.
- **Copia diaria de la base de datos**, comprobada, con las 14 últimas guardadas
  fuera de la web (`programar_copia` en `api/comun.php`). Cómo se restaura:
  `docs/copias.md`; `tests/panel.test.js` lo ensaya.
- **Arreglado:** «Jugar rápido» se contaba como una partida contra la IA
  cualquiera, y las del reto diario no se contaban.

**Plan de lanzamiento, 0.3: juego limpio sin servidor propio (22-dic-2026).**
No cambia la simulación (`MECH_VERSION` sigue en `doc-2.18`). El protocolo de
red pasa a la versión 7: quien tenga una pestaña abierta de antes tiene que
recargar para jugar con los demás.

- **El mando de la partida** solo cambia de manos si quien lo lleva se ha ido o
  calla de verdad (`_vacant` en `src/multiplayer.js`). Cada uno dice a quién
  sigue, y un corte de red que separa a unos de otros se vuelve a unir solo. En
  los parones (carga y parte de guerra) el anfitrión manda un pulso cada 2 s.
- **La rendición va firmada** por quien se rinde, para esa sala y esa ronda, y
  cada navegador la comprueba antes de aplicarla (`_sealed`). En cooperativo
  nadie rinde la nación que comparte.
- **La sala de espera** es de quien la abrió mientras siga en ella
  (`pickHost`). El nombre, el mapa y las reglas de una partida pública los
  calcula cada uno, y no se empieza con otros.
- **Crear cuenta** trae del dispositivo hasta 15.000 monedas (lo que se junta en
  un mes jugando tres partidas al día) y objetos por valor de 20.000. Lo que ya
  tiene cada cuenta no se toca, y si algo no cabe se dice.
- **La tabla contra la IA**: una fila nueva entra como mucho con lo que da la
  colocación (950) y sube hasta 50 puntos por partida, una cada cinco minutos.
  Son los máximos reales de la fórmula (lo comprueba `tests/api-rangos.test.js`),
  así que jugando no se notan. Si tu fila va por detrás de tu rango, se dice
  bajo la tabla.
- **Lo que queda para cuando haya servidor propio**: el anfitrión sigue
  repartiendo las órdenes de cada turno, y el resultado contra la IA lo sigue
  diciendo el navegador. Por eso el multijugador sale como «beta».

Pruebas nuevas: `mando`, `rendicion` y `anfitrion-sala`, y más casos en
`api-rangos`, `api-progreso`, `parte-red` y `ladder`.

**Plan de lanzamiento, 0.1: fallos que echaban al jugador (22-dic-2026).**
Primera entrega del plan para abrir el juego al público (`docs/lanzamiento.md`).
No cambia la simulación (`MECH_VERSION` sigue en `doc-2.18`) ni el servidor.

- **El mapa que no llega.** La descarga no tenía límite y, agotados los
  intentos, se volvía al menú sin decir nada. Ahora se corta a los 12 s sin
  recibir NADA (una red lenta pero viva sigue hasta acabar), se insiste solo un
  poco y, si no hay manera, la propia pantalla de carga pregunta: «Reintentar»
  o «Cancelar» (`insistir` y `avisoFallo` en `src/mapas-carga.js`,
  `ejecutarPaso` en `src/loading.js`). Si el archivo ya no está porque se ha
  publicado otra versión, el botón es «Recargar». En línea, cancelar sale de la
  sala y los demás no esperan; una clasificatoria que no ha llegado a empezar
  no cuenta como abandono. El mapa de la primera partida guiada también se
  guarda para jugar sin red.
- **Almacenamiento prohibido** (cookies bloqueadas, el juego dentro de otra
  web): el juego no arrancaba, porque solo nombrar `localStorage` lanza. Todos
  lo piden ya a `almacen()` (`src/almacen.js`), que devuelve null.
- **Árboles que parpadeaban** al mover el mapa en pantallas de 2560×1440 o más:
  el corte contaba las celdas a la vista, que cambian en una fila al
  desplazarse. Ahora depende del zoom y del tamaño de la ventana y entran y
  salen poco a poco (`crowd` en `src/paisaje.js`).
- **Salas mal formadas.** Un anuncio con un nombre que no es texto rompía la
  lista de salas de todos. El anuncio se limpia campo a campo (`cleanAd` en
  `src/multiplayer.js`), y los datos de cada jugador, también.
- **Panel táctil y Mac.** Pellizcar acercaba un 18 %; ahora, unas tres veces.
  En Safari el pellizco mueve el mapa y no la página. Mayús + rueda baja la
  fuerza de ataque además de subirla.
- **Navegadores antiguos.** `src/compat.js` pone lo que falta (`roundRect`,
  `Object.hasOwn`), el empaquetado añade un respaldo para `color-mix()`
  (`herramientas/respaldo-css.js`) y, si el navegador no puede con el juego o
  no tiene JavaScript, se dice en vez de dejar la carga parada. A los 30 s sin
  arrancar se ofrece recargar.

Pruebas nuevas: `almacen`, `mapas-carga`, `carga-pasos`, `sala-mala`, `rueda`,
`compat` y dos en `arte-partida`.

**Las monedas se ganan más despacio (10-dic-2026).** Con unas pocas partidas
sobraban monedas para todo. Medido con el código real de la economía
(`tests/ritmo-monedas.test.js`): un jugador nuevo que juega 3 partidas al día
y gana la mitad juntaba **3.840 monedas el primer día** (3.040 solo en
gestas), 15.485 en una semana y **45.940 en un mes**, cuando todo lo que se
vende en la tienda cuesta 39.450. No cambia la simulación ni los precios.

- **Jugar paga lo mismo** (10 por partida válida y, aparte, +15, +30 o +60
  por el puesto): ahora es la fuente que más da.
- **Todo lo demás da entre un tercio y un sexto** (`src/catalogo.js`): las
  gestas, la cuarta parte de su peso (de 10 a 250; antes vez y media, de 100
  a 1.500: las 57 juntas pasan de 25.460 a 4.270); subir de nivel 15 (antes
  50) y el rango nuevo de 40 a 300 (antes de 150 a 1.000); las misiones del
  día de 10 a 25 y 25 por hacer las tres (antes de 40 a 100 y 100); las de la
  semana de 60 a 100 y 120 por todas (antes de 250 a 400 y 500); las de
  temporada 80, 100 y 150; el camino de la temporada 780 en total (antes
  2.970); y las monedas de los cofres: suministros 10–30 (antes 60–100) con
  un 5 % de objeto (antes 15 %), campaña 40–80, comandante 60–100 y temporada
  80–140. Un objeto repetido devuelve 10, 20, 40, 80 o 150 según su rareza
  (antes de 40 a 600).
- **Con el mismo jugador**: 805 monedas el primer día, 4.155 la primera
  semana y 14.180 en un mes (un 36 % de la tienda), con 14 objetos salidos de
  cofres (antes 21). Con una partida al día y ganando una de cada cuatro,
  4.070 en un mes: un objeto legendario (3.500) es cosa de semanas.
- **Lo que ya se tenía no se toca**: las monedas y los objetos de cada cuenta
  siguen ahí. Solo cambia lo que se gana desde ahora.
- **Servidor** (`api/progreso.php`): si alguien reclama un premio con más
  monedas de las que da (una pestaña abierta desde antes del cambio), se le
  da lo que da ahora en vez de rechazarlo; antes ese premio se perdía. Pedir
  de más sigue sin dar más. `api/economia.json` se regenera desde el catálogo.
- Pruebas: `tests/ritmo-monedas.test.js` (6: el ritmo de un jugador nuevo con
  el código real, que la partida es la fuente principal y los topes de cada
  premio) y `tests/api-progreso.test.js` (pedir de más da lo justo).

**Cofres, tienda y aspectos con mejor diseño (10-dic-2026).** Solo cambia
cómo se ve: ni la simulación (`MECH_VERSION` sigue en `doc-2.18`) ni los
precios, las probabilidades o lo que se gana.

- **Buques, lanchas y misiles redibujados** (`src/barcos.js`, `src/fx.js`),
  en la partida y en los menús. El buque tiene casco con volumen (luz por
  babor, sombra por estribor), la cubierta del color de su dueño, puente con
  ventanal y chimenea, dos torres dobles (la de popa mira atrás en reposo) y,
  navegando, el bigote de espuma de la proa; la lancha, amura achaflanada,
  rampa con nervios y los cascos de la tropa; el misil, tobera, aletas en
  flecha, juntas y brillo de cilindro. El detalle se añade solo cuando el
  dibujo es lo bastante grande para verse (de lejos cuesta lo mismo que antes).
- **Cada aspecto de barcos deja su marca en el casco, no solo otro color**
  (`skinDetail`): tablones y tachuelas de latón (Roble), remaches y galones
  (Acero pavonado), proa blanca reforzada (Rompehielos), dientes y banderín
  negro (Corsario), mascarón y faroles (Armada real) y quilla y cuadernas de
  luz, con la estela teñida (Flota espectral).
- **Escaparate de los aspectos del mapa** (`src/arte-skins.js`, nuevo). En la
  tienda, en las cartas de los cofres y en la colección, un aspecto de
  edificios, barcos o bombas ya no es un icono suelto: es una escena con lo
  que cambia (tres edificios sobre tu territorio, el buque y la lancha
  navegando, o el misil en vuelo con su humo), pintada con los mismos dibujos
  de la partida y en tu color. En la tienda el dibujo de una oferta pasa de
  104 a 148 px sin que la ficha crezca.
- **La vista previa de la compra es tu territorio en vivo**
  (`TerritoryPreview` con `focus`, `src/perfil-ui.js`): al tocar un aspecto de
  edificios, barcos, bombas o un patrón se ve puesto en el mini-mapa del
  perfil, con lo que estás mirando más grande (y, con las bombas, un misil
  cada 3,4 s).
- **Cada cofre se reconoce por su forma** (`chestCrest`,
  `src/arte-progreso.js`): tachuelas de bronce (suministros), alas de plata y
  zafiro (campaña), corona con perlas (comandante) y llama viva (temporada);
  todos con asas, patas y una gema en cada fleje. Antes solo cambiaba el color.
- **La ficha de cada cofre dice lo que trae**: las monedas («150–250») y una
  pastilla por rareza con su probabilidad y su color (en el móvil, en dos
  líneas).
- **Apertura de cofres**: el cofre es más grande y los premios son cartas con
  el color de su rareza, rayos que giran, el tipo de objeto y un pie que dice
  «¡Nuevo!» o «Repetido · +N monedas».
- **Colección**: las cartas de aspectos del mapa llevan la escena a 150 × 100
  y las que aún no tienes se apagan menos (antes casi no se distinguían).
- Pruebas: `tests/arte-skins.test.js` (12: cada aspecto se dibuja a todos los
  tamaños sin números rotos ni `save()` sin cerrar, cada aspecto de barcos
  añade su detalle, cada cofre se dibuja distinto y la tienda enseña lo que
  trae). Comprobado en el navegador a 1440 × 860 y 393 × 780, y en una partida
  real con un aspecto distinto en cada nación.

**Trenes más lentos, y el oro de trenes y barcos cuadra con la barra (8-dic-2026).**
Los trenes iban demasiado rápido y lo que anunciaban en el mapa no se
correspondía con lo que enseñaba la economía; con los barcos pasaba lo mismo.
Cambia la simulación: `MECH_VERSION` pasa a `doc-2.18`.

- **Trenes 2,5 veces más lentos** (`CONFIG.trainSpeed`: de 0,8 a 0,32 · RES
  casillas por turno). Medido en el mundo, una vía corriente tiene unas 60
  casillas (como mucho ~120): el tren la recorría en 2 s y casi no se veía;
  ahora tarda unos 5 s en llegar. **Rinden lo mismo que antes**: la siguiente
  salida de una vía ya no espera a que vuelva el tren, sino que se cuenta como
  siempre (`CONFIG.trainPace`: un viaje de ida y vuelta al paso antiguo más la
  pausa), así que una vía larga puede llevar dos o tres trenes a la vez. Cada
  uno va por su derecha, para que el que va y el que vuelve se crucen en vez
  de atravesarse. Antes y después en tres partidas del mundo de 11 minutos
  (90 naciones de la IA): 6,04 → 6,07 pagos por vía y minuto, y los trenes
  siguen siendo el 3,7–3,8 % de todo el oro ingresado.
- **El «+X/s» de la barra de oro cuenta ya todo lo que entra de continuo**
  (`src/ui.js`): el oro pasivo de ahora más lo que han traído trenes,
  mercantes y pesqueros en el último medio minuto. Antes solo el pasivo: en
  una prueba con 6 fábricas y 4 puertos entraban 10,9k por segundo entre
  trenes y pesqueros y la barra decía «+2,8k/s». El desglose sale al pasar el
  ratón, y el panel de Desarrollo → Economía separa **Trenes** y **Mercantes**
  (antes iban juntos). El botín y los regalos siguen aparte: llegan de golpe.
- **Los «+oro» del mapa dicen lo que paga cada viaje** (`goldLabel`,
  `src/fx.js`). Antes un rótulo absorbía todo lo que llegara a menos de 24
  casillas mientras siguiera vivo, y cada pago lo alargaba: con varias
  fábricas no se apagaba nunca y su cifra crecía sin parar («+27,6k» cuando
  cada tren pagaba 7k). Ahora cada pago tiene su rótulo, pegado a su
  edificio; solo se juntan los que llegan a la vez al mismo sitio, y lo dicen
  («+7k ×2»). Como mucho ocho a la vez.
- **Los mercantes también anuncian su oro**: al llegar, un «+oro» en el
  puerto de destino para cada uno que cobra (efecto `trade`), como ya hacían
  trenes y pesqueros. El aviso de comercio de cada minuto sigue igual.
- La moneda de un tren **solo suena si el oro es tuyo** (antes sonaba también
  cuando el tren de otro paraba en tu estación, sin pagarte nada).
- Pruebas: `tests/trenes.test.js` (la velocidad, que sale un tren cada mismo
  número de turnos que antes vuelva o no el anterior, y los pagos por minuto
  en una vía larga), `tests/comercio.test.js` (el efecto del mercante dice lo
  que cobra cada uno) y `tests/oro-mapa.test.js` (los rótulos no acumulan, el
  ritmo de la barra con trenes, mercantes y pesqueros, y la moneda).

**Parte de guerra: parón de 30 s cada 5 minutos y 30 s de alto el fuego (8-dic-2026).**
Cada 5 minutos de partida el mundo se para medio minuto y te enseña cómo vas;
al volver, otro medio minuto en el que nadie puede atacar. Cambia la
simulación: `MECH_VERSION` pasa a `doc-2.17` (quien tenga una versión anterior
no puede compartir sala con esta).

- **La regla** (`breaks`, «Parte de guerra cada 5 min» en Crear partida →
  reglas). Encendida en la partida rápida, las personalizadas, las salas y el
  reto diario; **apagada en Competitivo** (regla fija) y en la primera partida
  guiada. Los tiempos están en `src/config.js`: `breakEvery` (3000 turnos,
  5 min), `breakHoldMs` (30 s de reloj) y `breakTruce` (300 turnos, 30 s).
- **El parón** (`BreakHold`, `src/parte.js`). Al llegar a la marca la
  simulación no avanza durante 30 s de reloj: no gasta turnos, así que el
  tiempo de partida, el límite de tiempo y las cuentas atrás no corren. En
  solitario se puede acabar antes con «Continuar» (o Intro); un jugador ya
  eliminado que solo mira no tiene parón. **En línea** el parón es común: lo
  marca el anfitrión, nadie puede saltárselo y los invitados no enseñan
  «Esperando al anfitrión…» mientras dura. Una partida de 30 min dura unos
  2,5 min más de reloj.
- **La pantalla del parte** (`src/parte-ui.js`, `#parte`). La cámara se aleja
  hasta que cabe el mundo entero y el mapa se queda limpio: solo territorios
  (sin edificios, barcos ni nombres), con marcas para ti, tus vecinos
  peligrosos (numerados y con el color de la lista), el podio y tus aliados, y
  una leyenda. Alrededor:
  - **Titular**: «Vas bien», «Atento» o «Peligro», con el motivo en una frase
    (te atacan, eres el líder, tropas al máximo, una presa a tu alcance…).
  - **Clasificación general**: las primeras naciones y siempre tu fila, con
    territorio, tropas y lo que ha subido o bajado cada una desde el parte
    anterior; debajo, **a qué se juega** (dominar un %, capitales, oro por
    minuto o puntos) con una barra del líder y tu marca.
  - **Vecinos peligrosos**: hasta cuatro, ordenados por peligro (te está
    atacando, es más fuerte, es un traidor…), cada uno con su puesto en el
    mundo, hacia dónde queda, cuánta frontera compartís y una barra «tú contra
    ellos». Un vecino claramente más débil y sin pacto sale como **Presa**.
  - **Tu situación**: puesto, territorio, tropas (y si están al máximo), oro e
    ingresos, frentes abiertos, aliados, edificios y conquistas, con la
    gráfica de tu territorio durante la partida.
  - Al pasar el ratón (o tocar) una fila, esa nación se señala en el mapa.
  Diseñada para ordenador (tres columnas alrededor del mundo), tableta,
  móvil en vertical (versión compacta, sin desplazar) y móvil apaisado. Con
  «Reducir animaciones» todo aparece a la vez.
- **El alto el fuego** (`inCeasefire()`, `src/game.js`). Los 30 s siguientes
  no sale ningún ataque: ni contra naciones, ni a tierra libre, ni
  desembarcos, ni misiles (los que ya volaban caen; las retiradas se
  resuelven; los buques esperan). Sí se puede **construir, mejorar, mover el
  ayuntamiento y hacer diplomacia** (alianzas y envíos), y la
  economía sigue. Las cuentas atrás de victoria esperan a que acabe. Lo avisa
  una franja arriba con los segundos que quedan y un borde azul que respira
  en la pantalla; un intento de atacar contesta «🕊 Alto el fuego: nadie
  puede atacar (quedan N s). Aprovecha para construir y pactar». Los bots
  respetan la misma regla (no reciben diplomacia de más).
- **Sonido** (`src/sonido.js`, sintetizado, sin ficheros): al abrirse el
  parte, un soplo (el mapa que se aleja), redoble corto de caja, golpe y una
  llamada de cuernos; al empezar el alto el fuego, dos campanas suaves, un
  coro y un cuerno lejano; al volver la guerra, dos golpes de tambor, acero y
  los cuernos.
- Pruebas: `tests/parte.test.js` (13: las marcas, el alto el fuego y lo que
  deja y no deja hacer, que la regla apagada no cambia nada, los datos del
  parte —clasificación, vecinos, presas, situación y objetivo— sin tocar la
  partida, y que la pantalla tiene todos sus elementos y deja el mapa limpio)
  y `tests/parte-red.test.js` (2: anfitrión e invitado paran en el mismo
  turno y siguen con el mismo estado). Además, en el navegador: el parte a
  360, 393, 820, 851×360, 1280, 1440 y 1920 px, el segundo parte (con sus
  subidas y bajadas) y una sala en línea con dos pestañas.

**Repaso visual, fronteras suaves de cerca y rendimiento medido (6-dic-2026).**
Después de Competitivo (C1–C5): un barrido de todas las pantallas buscando
fallos, una mejora del mapa de cerca y una medición a fondo. Solo dibujo,
estilos e interfaz: la simulación no se toca (`MECH_VERSION` sigue en
`doc-2.16`).

- **Fallos visuales arreglados.** Se recorrieron todos los apartados del menú
  y una partida (con sus paneles) a 320, 393, 851×360 y 1440 px, buscando lo
  que se sale, se corta, se tapa o es demasiado pequeño para el dedo:
  - En ordenador, la **barra de arriba no cabía** entre ~1300 y ~1900 px de
    ancho: el nombre de tu nación salía cortado («ALM…»), los botones del
    final se encogían hasta 18 px y a 1440 px el de salir asomaba fuera de la
    pantalla. Ahora el rótulo «Trinchera» solo sale con sitio de sobra (desde
    1800 px; el escudo, desde 1440) y los botones no bajan de 30 px. Medido de
    1024 a 1920 px: nada se sale, y un nombre de longitud normal entra entero
    desde ~1536 px (más estrecho, se acorta con puntos suspensivos).
  - En táctil, **zonas de toque** de al menos ~40 px en los controles pequeños
    que quedaban (cerrar, «Ahora no», puntos del carrusel, enlaces, pestañas y
    cabeceras de los paneles de la partida, botones de confirmar…): con un
    `::after` invisible, sin mover ni agrandar nada a la vista.
  - El pie de «Crear partida» y el panel de Desarrollo **transparentaban** lo
    que tenían debajo: ahora son opacos.
  - El consejo «mantén pulsada otra nación» salía **dos veces** a la vez (como
    aviso y como consejo): queda solo el consejo.
- **Fronteras y terreno suaves de cerca** (`src/bordes-finos.js`,
  `src/render.js`). El territorio se guarda a un píxel por casilla; al
  acercar la cámara, cada casilla era un cuadrado grande y las fronteras, una
  escalera. Desde 4 píxeles de pantalla por casilla, el mapa se dibuja con
  una copia del territorio al doble de resolución (al cuádruple desde 9 px)
  en la que las esquinas de los escalones están recortadas, estirada con
  suavizado; el terreno ampliado también se suaviza. Las diagonales pasan de
  escalones de una casilla a escalones de media o de un cuarto. Lejos, todo
  sigue igual (píxeles nítidos). Va con el ajuste «Animaciones del mapa».
  - *Coste acotado*: las copias son por bloques de 64 casillas, se rehacen
    solo cuando su bloque cambia, como mucho 4 por fotograma en táctil (10 en
    ordenador) y 2,5 ms; las que no se ven se sueltan (contando memoria).
  - *Si el equipo no puede, se quita solo* y antes de bajar la resolución:
    con más de ~22 ms por fotograma con la capa puesta, primero se quita el
    filtro (quedan píxeles nítidos más finos) y, si sigue, la capa entera.
    Cada partida empieza con todo puesto.
- **Rendimiento: lo que se midió y lo que no se pudo mejorar.** Con perfil de
  móvil y la CPU frenada ×4 (navegador de pruebas, que pinta el lienzo SIN
  tarjeta gráfica; un teléfono real sí la usa, así que estas cifras son un
  suelo, no lo que verás):
  - A 6 px por casilla: sin la capa suave, ~46 fps; con ella y sin filtro,
    42–48 fps (lo mismo); con filtro, 30 fps quieto y 22 moviendo la cámara.
    El filtro es lo caro sin tarjeta gráfica, y por eso es lo primero que se
    quita solo (a los ~1,5 s en la prueba; la capa, a los ~3 s). En
    ordenador, 60 fps en todos los casos.
  - Reparto de un fotograma en partida avanzada (74 naciones, turno 4500):
    dibujo 25 ms, de los que 13 son pegar el mapa y el territorio en el
    lienzo, y simulación 11 ms. El «punto caliente» que señalaba el perfil
    (`setTransform`) resultó ser ese pegado del mapa, cobrado en la llamada
    siguiente: no hay llamada que ahorrar. La simulación no se ha tocado
    (cambiarla exige las pruebas de determinismo y no había un atajo seguro).
  - Lo único que se añade: en táctil el lienzo del mapa es **opaco**
    (`alpha: false`), para que el navegador no lo mezcle con el fondo en cada
    fotograma. Es una indicación estándar; aquí no se puede medir su efecto.
  En resumen: los gráficos mejoran sin coste medible cuando no hay filtro y
  con salvaguarda cuando lo hay, pero **no hay una subida de fps que
  anunciar**. Falta la prueba que vale: un teléfono real.

**Competitivo, registro de partidas y validación en servidor · C5 (6-dic-2026).**
Quinta y última entrega del cotejo de Competitivo. No cambia cuántos PL da una
partida ni la simulación (`MECH_VERSION` sigue en `doc-2.16`).

- **Cada clasificatoria en línea queda registrada en el servidor**
  (`api/partidas.php`, `src/partidas.js`). Al acabar TU partida (eliminado,
  retirado o al final), tu navegador manda un informe firmado con su clave
  (ECDSA P-256, la de `src/identidad.js`): tu puesto y cómo viste quedar a los
  demás. El informe no lleva PL ni MMR. El servidor guarda la partida (id,
  temporada, cola, reglas, compilación, jugadores, MMR inicial de cada uno,
  resultado y estado) una sola vez: reenviar un informe devuelve lo mismo y no
  cambia nada. Sin conexión, el informe espera en el navegador (hasta 12) y
  sale al volver a abrir el juego.
- **Validación cruzada.** Un resultado solo cuenta cuando lo confirma el
  informe de otro participante. Estados: `pendiente` (falta que otro lo
  confirme), `valida`, `disputa` (los informes se contradicen: no cuenta para
  quien contradice a la mayoría, ni para ninguno si son dos), `anulada`
  (se perdió al anfitrión o se desincronizó) y `sinefecto` (confirmada, pero
  no mueve la tabla: más de 6 partidas al día contra el mismo rival, o de una
  temporada ya cerrada). Reglas distintas entre informes, un jugador sin
  clave firmada o una firma que no cuadra: no se valida.
- **Tabla oficial en línea, calculada por el servidor**
  (`api/partidas-formula.php`: las mismas cuentas que `src/rangos.js`, con un
  test que pasa 300 temporadas por las dos y exige el mismo resultado). El
  servidor aplica cada resultado confirmado una vez, con el MMR que él guarda
  de cada jugador; no se fía de los PL, las victorias ni el MMR que diga un
  navegador. La pestaña «En línea · beta» de la tabla de rangos ya enseña esa
  tabla (antes no se publicaba), con «Tu puesto» o tu colocación en ella.
- **El historial dice si cada partida en línea está confirmada**: «Pendiente
  de validación», «Resultado validado», «En disputa», «Validada, sin efecto
  en la tabla» o «No registrada». Al abrirlo se pregunta al servidor por las
  que siguen abiertas.
- **Tu rango en este dispositivo no cambia de sitio**: se sigue calculando
  aquí, al momento, como antes. La tabla oficial puede ir por detrás (solo
  cuenta lo confirmado) y no coincidir al punto con tus PL locales.
- **Lo que esto NO impide** (y por eso la cola sigue en beta): dos jugadores,
  o dos navegadores de la misma persona, que se pongan de acuerdo para
  informar de un resultado falso. Lo frena (una partida cada dos minutos por
  fila y 6 al día contra el mismo rival), pero impedirlo exige que el
  servidor juegue o repita la partida.
- **Solo en la web del juego.** En el enlace de Claude no hay servidor: la
  pestaña de la tabla en línea lo dice y no se registra nada.
- **Privacidad.** El registro guarda la clave pública abreviada del
  navegador, tu fila de la tabla (la misma identidad que en `api/rangos.php`)
  y los puestos; no guarda la dirección IP (solo la huella con sal para los
  límites, como el resto de la API). Borrar la cuenta quita tu fila oficial y
  tus informes; el registro se borra solo a los 200 días.
- **Estadísticas anónimas de la cola** (`api/telemetria.php`, con el ajuste
  encendido): en tramos, cuánto se tarda en encontrar partida o en dejar de
  buscar, si la búsqueda se quedó sin rivales y por qué se anula una
  clasificatoria. El texto del ajuste lo dice.
- **Fallo arreglado: «Ver historial» se cerraba solo.** Al pulsarlo en el
  final de una clasificatoria, la ventana se abría y se cerraba antes de un
  segundo: el «atrás» del navegador que saca de la partida llegaba después y
  la tomaba por la entrada que se iba. Ahora la ventana espera a ese «atrás»
  (`afterBack`, `src/home.js`).

Comprobado en el navegador con dos pestañas que juegan una clasificatoria en
línea contra un servidor PHP local: el primer informe queda pendiente, el
segundo valida los dos, las filas oficiales se mueven una vez, los dos
historiales dicen «Resultado validado» y la tabla en línea enseña tu
colocación, sin errores en la página.

**Competitivo, historial, tabla y controles táctiles · C4 (6-dic-2026).**
Cuarta entrega del cotejo de Competitivo. No cambia cuántos PL da una partida
ni la simulación (`MECH_VERSION` sigue en `doc-2.16`).

- **El historial ya no se borra al cambiar de temporada** (`ensureSeason`,
  `archiveEntry`, `src/rangos.js`). Las partidas de la temporada que acaba
  pasan a `archivo`, cada una con su temporada (hasta `ARCHIVE` = 20); las
  cifras de la nueva empiezan de cero y el premio se sigue dando una sola
  vez. Para no engordar el perfil de la cuenta (tope de 64 KB en
  `api/cuentas.php`), el archivo va resumido y, en la temporada en curso,
  solo las `HISTORY_DETAIL` = 16 partidas más recientes guardan el desglose de
  los PL: los dos rangos llenos pesan unos 29 KB.
- **Ventana del historial con filtros** (`_renderHistoryWindow`,
  `src/home.js`; datos en `src/competitivo-datos.js`). Hereda la cola de la
  página, con su selector a la vista (cambiarlo no cambia la cola de la
  página), y se filtra por temporada y por resultado (Todas, Victorias, Suben
  PL, Bajan PL, Anuladas). Cada partida dice su estado sin ambigüedad: PL con
  signo, «Colocación 3/5» o «No cuenta» con su motivo; debajo, tu puesto
  entre los jugadores, lo que duró y el territorio máximo (se guardan desde
  ahora con cada clasificatoria). Su ficha añade el desglose, la regla y el
  identificador. Con una temporada anterior se enseña cómo acabó; «Ver más»
  de 15 en 15.
- **Tabla de rangos completa, por cola** (`_ranksTable`, `ladderView`,
  `ownPosition`). Selector «Contra la IA / En línea · beta» (la de en línea
  sigue sin publicarse: se dice, y no se enseña la otra en su lugar), tu
  rango en esa cola con «Tu puesto: 24.º de 28», buscador por nombre (sin
  tildes ni mayúsculas, y sin cambiar el puesto de nadie), «Ir a mi fila» y
  cabeceras rotuladas («PL de división»). «Ver completa» abre la de la cola
  que estás mirando. En el móvil la tabla cabe entera, sin desplazarla de
  lado (antes se cortaba la última columna); a 320 px se quita «Partidas».
- **Controles táctiles de 44 × 44 px** (bloque final de `css/estilo.css`,
  solo con `pointer: coarse`). Crecen el selector de cola, los atajos, las
  pestañas Amigos/Clan y de las tablas, las filas de la tabla y los botones
  del final de la partida; el «?», «Ver completa», volver, cerrar y
  «Presumir» amplían solo la zona que se toca, sin moverse. Quedan fuera los
  nueve hitos de la pista de ligas (informativos, no son acciones).
- **Final de una clasificatoria a 320 px**: con el botón «Ver historial» de
  C3 el texto se salía de los botones. En el móvil la botonera va ahora en
  dos filas, con «Buscar otra partida» a todo el ancho.
- **Un rival con MMR 0** contaba como «sin nivel conocido» (1000). Ahora es
  un 0. No afecta a nadie en la práctica (hacen falta cientos de derrotas
  seguidas), pero el cálculo era incorrecto.

**Hallazgo de las pruebas de la fórmula (sin cambiar nada).** La parte entre
personas del MMR es de suma cero, pero la del puesto entre naciones no: está
centrada en el cuarto de cabeza (rendimiento 0,75) y mueve de −15 a +5 de MMR
por partida. Quien acabe en mitad de la tabla de naciones baja unos 5 de MMR
por partida gane o pierda a sus rivales. Es una decisión de diseño pendiente
(la especificación pide no tocar la fórmula sin simularla y aprobarla).

Comprobado en el navegador a 320, 390 y 1440 px con un historial sembrado
(dos colas, dos temporadas, anuladas y colocación) y la API de la tabla de
mentira: sin desbordes, sin errores y sin controles de menos de 44 px.

**Competitivo, resultado y partida · C3 (6-dic-2026).** Tercera entrega del
cotejo de Competitivo: al acabar una clasificatoria se entiende qué ha pasado
y qué hacer después. No cambia cuántos PL da una partida ni la simulación
(`MECH_VERSION` sigue en `doc-2.16`); solo se explica el resultado.

- **De dónde salen los PL** (`breakdownLines`, `src/rangos.js`;
  `breakdownRows`, `src/competitivo-datos.js`). Bajo el rango, la pantalla
  final desglosa el cambio línea a línea: «Frente a los jugadores» y «Puesto
  entre naciones» en línea, «Puesto frente a lo esperado» contra la IA,
  «Nivel oculto», «Victoria» y, si actuaron, «Límite por partida» (−35/+50, el
  +1 mínimo o el suelo de 0 puntos) y «Escudo de división». Las líneas son
  enteras y suman EXACTAMENTE el total (el redondeo se lo lleva la parte
  mayor). El desglose se guarda con la partida en el historial.
- **Tu puesto, dicho dos veces cuando hay personas** (`resultPlaces`). En
  línea: «2.º de 4 jugadores» y «7.º de 45 naciones»; contra la IA, solo el
  de naciones. Si te rendiste o saliste, «Te retiraste». Antes «7.º de 45» no
  decía si contaba a las personas o a todas las naciones.
- **«Buscar otra partida» y «Ver historial»** en la pantalla final de una
  clasificatoria (`endActions`, `rankedNext`, `src/main.js`). Contra la IA
  empieza otra clasificatoria; en línea vuelve a Competitivo y entra en la
  cola (antes ofrecía la revancha de sala, que no existe en clasificatoria).
  «Ver historial» abre el de la cola de esa partida.
- **El menú de pausa dice qué partida es** (`matchLabel`): «Clasificatoria en
  línea · beta — 2 jugadores y 40 naciones de la IA», «Clasificatoria contra
  la IA — Tú contra 90 naciones de la IA (Normal)», y lo mismo en partida
  pública, en línea y contra la IA.
- **Colocación**: la nota dice que esa partida no da PL y mide tu nivel; no
  se enseña desglose (no hay PL que explicar), pero sí tus puestos.

Comprobado en el navegador con una clasificatoria contra la IA (móvil 390 y
PC) y con una clasificatoria en línea real entre dos pestañas: «2.º de 2
jugadores · 42.º de 42 naciones · Te retiraste», −22 y −9 que suman −31, y
«Buscar otra partida» devuelve a la cola en línea.

**Competitivo, integridad en el cliente · C2 (6-dic-2026).** Segunda entrega
del cotejo de Competitivo: cierra las formas de librarse de una derrota o de
puntuar sin rivales. Cambia cómo se resuelve una clasificatoria (no la
simulación: `MECH_VERSION` sigue en `doc-2.16`).

- **Abandonar ya no sale más barato que perder** (`pendingRivals`,
  `rivalsAtWithdrawal`, `src/rangos.js`). Una clasificatoria en línea que se
  dejaba cerrando la página se resolvía SIN rivales: solo contaba el puesto
  entre naciones (−9 PL como mucho) en vez del Elo contra las personas (hasta
  −35). Ahora, con la partida a medias se guardan también los rivales (su
  nivel y cómo quedaría cada uno si te fueras: los que siguen en pie, por
  delante), desde el primer momento y con cada puesto. Sin ningún puesto
  guardado cuentas como el último frente a todos.
- **Perder la conexión cuenta como retirada**, igual que cerrar la página
  (`state.net.onDropped`). Antes la partida se anulaba para ti: cortar la red
  libraba de una derrota. Si vuelves a tiempo, sigues jugando como siempre.
- **Desincronización: anulada, con tope** (`DESYNC_VOIDS` = 3 por temporada y
  cola, `canVoidDesync`). Si tu partida deja de coincidir con la de los demás
  no cuenta para ti, pero solo tres veces por temporada; después cuenta como
  retirada en el último puesto guardado antes de desincronizarte. El resultado
  dice cuántas llevas.
- **Una escuadra sin rivales no empieza** (`lobbyDecision`,
  `src/emparejamiento.js`; `autoMatch`). Pasados los 30 s de búsqueda, una
  sala con solo tu escuadra empezaba como clasificatoria (y se repartían PL
  entre amigos). Ahora deja de buscar y lo dice a toda la escuadra: «una
  escuadra sola no juega clasificatoria»; el líder puede volver a buscar.
- **El premio de temporada exige acabar la colocación** (`ensureSeason`). Con
  una sola partida jugada se cobraban 🪙 150. Sin colocación acabada no hay
  premio y la temporada queda en el resumen como «Sin clasificar» (y no cuenta
  como mejor liga en el perfil).
- **Arreglo**: tras una clasificatoria en línea anulada, la siguiente contra
  la IA salía anulada también (la marca no se limpiaba al empezar).
- Los textos lo dicen igual: la ficha del «?», «Rendirse» y la nueva regla
  «Anulaciones» de «Cómo funcionan los PL», y la nota del premio.

Comprobado con una clasificatoria en línea real entre dos pestañas
(`?red=local`): se emparejan, juegan, una cierra la página y al volver su
abandono se resuelve frente a su rival (MMR −63 en vez de −15); la otra sigue
jugando sin anulación.

**Competitivo, estados claros · C1 (6-dic-2026).** Primera entrega de las
cinco que salen de cotejar la especificación de Competitivo con el juego. No
toca ninguna regla ni la simulación (`MECH_VERSION` sigue en `doc-2.16`): solo
lo que la página dice. Los textos y sus pequeños cálculos están en
`src/competitivo-datos.js` (sin DOM, con pruebas).

- **Cada cola enseña solo su tabla** (`queueBoard`, `boardRows`,
  `Home._renderTop`). Con la cola en línea elegida se veía la tabla de la cola
  contra la IA con una nota debajo. Ahora la ficha dice de qué cola es
  («Clasificación · Cola contra la IA / Cola en línea») y la de en línea
  enseña «Tabla en línea: pendiente de validación» (no hay filas ni «Ver
  completa» hasta que sus resultados se validen en el servidor, entrega C5).
- **Los PL de una fila, rotulados igual** (`rankCell`). La ficha decía
  «187 PL» (puntos totales) y la tabla completa «87» (PL de la división) con
  el mismo rótulo. Ahora las dos dan la liga con su división y los PL de esa
  división: «Hierro III · 87 PL». La tabla completa dice además que es la de
  la cola contra la IA.
- **En colocación no se promete premio** (`rewardStatus`). La caja del premio
  enseñaba «🪙 150» y la ventana «Ligas» marcaba Hierro como tuya antes de
  tener liga. Ahora: «Completa tu colocación · Te faltan N partidas…», sin
  cifra ni liga marcada.
- **Quién es persona y quién IA** (`queueGame`). «Mundo · 40 naciones · hasta
  8 jugadores» pasa a «Mundo · hasta 8 jugadores · 40 naciones de la IA»; la
  cola contra la IA, «90 naciones de la IA · dificultad Normal». Lo mismo en
  la ficha del «?».
- **La cola en línea, marcada como beta** (`ONLINE_BETA`): chapa «Beta» en el
  selector de cola y junto a «Tu rango en línea», línea en la ficha del «?»,
  regla «En pruebas (beta)» en «Cómo funcionan los PL» y «Clasificatoria en
  línea · beta» en el resultado. Dice lo que hay: el rango se guarda y cuenta
  para el premio, pero el resultado aún no lo valida el servidor.
- **Cola vacía** (`searchStatus`, `LONELY_AFTER_MS` = 45 s). Buscando, el
  recuadro dice «solo tú en cola» en vez de «1 en cola»; tras 45 s sin nadie
  más aparece «No hay nadie más buscando ahora» con dos botones: «Seguir
  buscando» (quita el aviso) e «Ir a la cola contra la IA» (deja la búsqueda
  y cambia de cola: la partida la empiezas tú con «Buscar partida»). Nunca se
  cambia de cola sin pulsarlo.

Quedan para las entregas siguientes: integridad en el cliente (C2), resultado
y partida (C3), tabla, historial y controles táctiles (C4) y registro de
partidas con validación en el servidor (C5). Las ligas siguen siendo las ocho
de siempre (sin Esmeralda ni Gran Maestro).

**Partida pública: se entra y se sale tocando la tarjeta (6-dic-2026).** En
la portada, la tarjeta de la partida pública (la del mapa) ya se pulsaba
entera para entrar, pero para salir había que acertar con un botón «Salir»
pequeño. Solo interfaz (`MECH_VERSION` sigue en `doc-2.16`).

- **Un toque te apunta y otro te quita** (`PublicasUI._tap` y `tapAction`,
  `src/publicas-ui.js`). Vale cualquier parte: el mapa, el título, el reloj o
  los datos. Ya no hay botón «Salir» a la vista: en su sitio, la pista «Toca
  para salir» («Pulsa…» con ratón). Un doble toque no deshace lo que acaba de
  hacer el primero (450 ms de guarda). Para el teclado y los lectores de
  pantalla queda el botón oculto, que ahora dice «Unirse» o «Salir».
- **Dentro, la tarjeta se enciende** (`css/estilo.css`, `.pub-reflejo`). Antes
  apenas cambiaba (un halo fino en el reloj). Ahora: marco de luz dorada con
  resplandor desde abajo que late, un reflejo que cruza la tarjeta cada 3 s,
  marca ✓ junto a «Estás dentro» y halo intenso en el reloj.
- **Y cuesta menos que antes.** El halo viejo animaba la sombra del reloj y
  obligaba a repintar en cada fotograma. Lo nuevo son capas que solo cambian
  de opacidad o de sitio, y fuera de la partida no existen. Medido con la CPU
  4 veces más lenta, en 2 s dentro de una partida (móvil): pasos por el hilo
  principal 120 → 37, pintado 177 → 58 ms, entrega 926 → 362 ms.

**Arranque sin parpadeo y menú que descansa (6-dic-2026).** Fluidez de la
cabecera y de los cambios de sección en móvil y ordenador, y el parpadeo que
hacía el menú justo después de abrirse la pantalla de carga. Solo interfaz: la
simulación no se toca (`MECH_VERSION` sigue en `doc-2.16`).

- **El parpadeo.** El menú entraba con una clase (`#inicio.entrada`) que se
  quitaba 1,7 s después de abrirse las puertas. Al quitarla, el bloque de la
  portada cambiaba de animación (de la de entrada a la suya propia) y **volvía
  a entrar desde cero**: eso era el parpadeo. Ahora la entrada es una
  animación suelta (`Home.playEntrance`, `src/home.js`) que al acabar no deja
  nada aplicado; no hay clase que quitar.
- **La carga lo deja todo hecho** (`bootLoader().done`, `src/loading.js`).
  Antes el menú empezaba a pintarse 0,4 s antes de abrirse las puertas, o sea
  durante la apertura. Ahora, con la pantalla de carga todavía delante: el
  menú se pinta entero, **Progreso y Tienda quedan preparadas**
  (`Home.warmBehindLoader`), se cargan el reto del día y las repeticiones, la
  fanfarria de las puertas se deja horneada y se espera a que la página esté
  quieta (`calma()`, `src/movimiento.js`: cuatro fotogramas seguidos sin
  tirón, con tope). Entonces se abren.
- **El arranque ya no pinta lo que no se ve.** Tres cuartas partes del bloque
  más largo del arranque eran las cientos de miniaturas de la ventana
  «Aspecto» (escudos, marcos, estandartes…), que casi nunca se abre. Ahora se
  pinta al abrirla (igual de rápido: ya está adelantada) y, mientras, se
  adelanta en ratos libres.
- **Trabajo de fondo a trocitos** (`src/ratos.js`, nuevo). Una cola que
  reparte lo que se adelanta (Progreso, Tienda, «Aspecto» miniatura a
  miniatura) en tajos de pocos milisegundos, uno por rato libre, y se aparta
  0,7 s cada vez que se toca, se desliza o se cambia de sección. De paso se
  arregla un fallo: el adelanto de Progreso y Tienda **no llegaba a ejecutarse
  al arrancar** (solo al volver de una partida), así que la primera visita a
  cada una siempre daba un tirón.
- **El bucle descansa en el menú** (`nextFrame`/`wakeLoop`, `src/main.js`).
  Sin partida no hay nada que simular ni dibujar, pero el bucle pedía un
  fotograma en cada refresco y obligaba al navegador a pasar por el hilo
  principal 60 veces por segundo (recalcular lo animado, repasar capas,
  entregarlas). Era lo único que lo pedía con el menú quieto. Ahora, a los
  2,5 s sin partida, late cada 250 ms; al empezar una partida o volver de ella
  se despierta al instante. Las animaciones del menú y su desplazamiento
  quedan para el compositor.
- **Menos capas gráficas, mismo dibujo** (`css/estilo.css`). 64 animaciones de
  entrada tenían relleno `both`: al acabar seguían «aplicadas» y su elemento
  se quedaba en una capa propia para siempre (pasan a `backwards`). El fondo
  fijo de `#inicio` era una capa a pantalla completa (ahora es parte de su
  fondo), el lienzo del mapa seguía componiéndose vacío bajo el menú (se
  oculta), la pastilla de la cabecera animaba su anchura (maquetación en cada
  fotograma; ahora se desliza con una transformación) y el disco de rayos de
  las ofertas de la Tienda medía el doble de lo que se ve.
- **La web publicada arrancaba distinto que la de desarrollo**
  (`herramientas/empaquetar.js`). `<body class="arrancando">` deja el menú sin
  pintar hasta que la pantalla de carga lo pide, pero el empaquetador escribía
  un `<body>` pelado: en la web y en el fichero único el menú se pintaba y
  animaba debajo de la carga desde el primer momento, compitiendo con ella.
  Ahora las clases de `<body>` viajan con la página (y el fragmento, que no
  tiene `<body>` propio, se las pone él).

Medido con Chromium sin pantalla y la CPU 4 veces más lenta, la versión
anterior y esta una detrás de otra (móvil / ordenador):

| | Antes | Ahora |
|---|---|---|
| Parpadeo tras abrirse las puertas | sí (a los 1,7 s) | no |
| Bloque más largo del arranque | 1525 / 1262 ms | 649 / 497 ms |
| Se abren las puertas | 4127 / 4383 ms | 4000 / 3584 ms |
| Primera visita a Tienda: código del toque y fotogramas en 0,7 s | 83 ms, 24 | 24 ms, 35 |
| Primera visita a Progreso: ídem | 58 ms, 20 | 29 ms, 35 |
| 14 cambios de sección: fotogramas de más de 34 ms | 13 / 45 | 4 / 37 |
| Menú quieto, pasos por el hilo principal en 2 s (portada, Tienda, Perfil) | 120, 120, 120 | 24, 36, 8 |
| Capas de la portada en el móvil (memoria gráfica aprox.) | 43 (132 MB) | 31 (95 MB) |
| Capas del perfil en el móvil | 38 (102 MB) | 23 (68 MB) |
| Capas de la Tienda en el móvil | 75 (119 MB) | 68 (89 MB) |

Tras el arranque queda trabajo de fondo unos segundos (la colección): en esa
máquina, tajos de menos de 0,1 s (una miniatura cuesta lo que cuesta) que se
apartan al tocar; antes ese mismo trabajo era un único bloque de 1,5 s
durante la carga. Lo que no cambia: Competitivo sigue entrando por su portón
(su primer pintado ocurre con las puertas cerradas).

Comprobado que no cambia nada a la vista: capturas de todas las secciones y de
la ventana «Aspecto» (abierta nada más arrancar y tras esperar) comparadas
píxel a píxel con la versión anterior —«Aspecto», idéntica; en el resto solo
lo que depende del momento de la captura (la partida pública del minuto, el
cielo de Progreso) y un píxel de desplazamiento en bloques del perfil que ya
no viven en una capa propia—, y una partida → menú → partida con el bucle en
descanso. `tests/ratos.test.js` cubre la cola y vigila en el CSS las dos
causas del parpadeo. En un móvil real conviene mirarlo con «Contador de fps»
(Ajustes): estas cifras salen de un navegador sin tarjeta gráfica.

**Puntos en disputa (5-dic-2026).** Tercera y última entrega de lo que el
documento de gameplay dejaba para después (P2): los «objetivos estratégicos
dinámicos». No hay sistema nuevo: son los puntos estratégicos que ya existían
(núcleos industriales, puertos clave y pasos; no las capitales), que por rondas
se vuelven importantes un rato.

- **La regla** (`DISPUTA` en `src/estrategia.js`, regla `disputes`). A los 2
  minutos de partida, y después cada 3, varios puntos que tengan dos naciones a
  su alrededor (su dueña y otra que no sea su aliada) entran en disputa
  durante 90 s: uno por cada ocho naciones en pie, hasta seis. Mientras dura
  **pierden su guarnición** (se conquistan como cualquier otra casilla) y,
  cuando acaba la cuenta, **la nación que tenga cada uno cobra un premio de
  oro**. Tres cosas que pedía el documento, con su prueba:
  - *nada que exprimir*: se cobra una vez, al acabar, por tenerlo en ese
    momento; tomarlo y perderlo por el camino no da nada, las colonias no
    cobran y un punto no repite en la ronda siguiente;
  - *ni premio ni castigo por ir en cabeza*: el premio es el mismo para
    cualquiera —lo que ingresa en un minuto la nación media, fijado al abrir la
    ronda— y no depende de quién lo gane;
  - *no cambia cómo se gana*: ninguna condición de victoria se toca.
  Las rondas dejan de abrirse cuando la partida ya se está decidiendo (queda
  en pie menos del 40 % de las naciones que empezaron, o alguien tiene el 70 %
  de lo que hace falta para ganar: el 35 % del mundo) y durante la tregua.
- **La IA también juega a esto**, solo con lo que ya sabía hacer: un vecino
  con un punto en disputa le vale más como objetivo (lo mismo que un rencor) y
  la ofensiva apunta hacia el punto, como cuando tú tocas un sitio del mapa.
- **Cómo se ve.** El punto late con un anillo dorado y lleva encima su cuenta
  atrás (roja los últimos 15 s); en el minimapa son puntos dorados. La tarjeta
  🎯 del HUD pasa a ser de la ronda mientras dura: el punto que más te toca
  (uno tuyo: «Conserva…»; el de un vecino: «Toma… (de Fulano)»; si no, el más
  cercano), lo que queda y el premio; al tocarla la cámara va hasta él y, si
  hay varios, al siguiente. La × la quita esa ronda. Al cobrar sale el oro
  sobre el mapa, y en la pantalla final, «puntos en disputa ganados».
- **Medido, no supuesto** (`node herramientas/disputas.js` →
  `docs/disputas.md`). 48 semillas del mundo con 90 naciones, cada una jugada
  con la regla y sin ella. **La partida no se alarga**: la media es la misma
  (12:42 y 12:41; semilla a semilla −0 s ± 19 s, 25 de 48 acaban antes) y la
  mediana de las diferencias es −13 s; la mediana de cada lado sube 20 s
  (12:29 → 12:49), dentro del ruido. **Se lanzan menos bombas** (3,2 → 2,5 por
  partida; la primera, 45 s más tarde). En las rondas: 2,8 por partida, 5,2
  puntos cada una, el 41 % cambia de manos mientras dura, la nación más grande
  cobra el 11 % de los premios y todo el premio junto es el 0,59 % del oro de
  la partida. La primera versión (rondas hasta el final) alargaba la partida
  20 s de media y se descartó: por eso ya no se abren cuando se está
  decidiendo.
- **Dónde no está.** Competitivo no la lleva (`RANKED_FIXED_RULES`), la
  primera partida guiada tampoco, y en una partida personalizada se apaga con
  «Puntos en disputa». Apagada, la partida es bit a bit la de antes (misma
  huella).

El motor pasa a `doc-2.16` (versiones distintas no comparten sala). La «fase
de dominación» que el documento pedía probar ya existía desde doc-2.8 (cuenta
atrás de 45 s al llegar al 50 %, con avisos al 35 % y al 45 %) y no se ha
tocado. Pruebas en `tests/disputa.test.js`.

**Naciones con carácter, reto diario y repeticiones guardadas (5-dic-2026).**
Segunda entrega de lo que el documento de gameplay dejaba para después (P2: IA
y retención).

- **Caracteres de la IA** (`src/ia-perfiles.js`, regla `aiProfiles`). Cada
  nación de la IA tiene uno de seis caracteres —🧭 expansionista, 🏭 industrial,
  ⚓ comercial, 🛡 defensiva, 🗡 agresiva o 🕊 diplomática— y lo ves en su ficha,
  con una frase de qué esperar. Están hechos solo con lo que la IA ya sabía
  hacer: cada carácter mueve los umbrales con los que `BotBrain` decide a
  quién atacar, qué construir y con quién pactar. **Ninguno recibe oro ni
  tropas de más.** Tres reglas fijas, con su prueba:
  - ninguno usa las bombas más que la IA de antes (silos y lanzamientos solo
    pueden bajar, y se deciden con la agresividad sin carácter);
  - lo que mueve la intensidad de la guerra suma (casi) cero entre los seis,
    y una nación que ya tiene el 10 % de la tierra deja la prudencia de su
    carácter y remata como las de siempre (una defensiva en cabeza alargaba
    el final);
  - con la regla apagada, la IA es bit a bit la de antes (misma huella).
  El carácter sale de la semilla y del número de la nación, sin gastar el azar
  de la partida: es el mismo en todos los equipos de una sala. **Competitivo
  no los lleva** (`RANKED_FIXED_RULES` en `src/rangos.js`: la IA de las
  clasificatorias sigue siendo la misma para todos); en una partida
  personalizada se apagan con «Caracteres de la IA».
- **Medido, no supuesto** (`node herramientas/ia-perfiles.js` →
  `docs/ia-perfiles.md`). 24 semillas del mundo con 90 naciones, cada una
  jugada con y sin caracteres. Con ellos la partida **no se alarga** (mediana
  12:37 → 12:10; diferencia semilla a semilla −12 s ± 28 s) y **se lanzan
  menos bombas** (4,2 → 3,8 por partida, la primera más tarde). El informe
  dice también qué hace de verdad cada carácter, comparando cada nación
  consigo misma sin carácter: la agresiva abre más guerras y firma menos
  alianzas, la defensiva levanta más fuertes y abre menos guerras, la
  diplomática firma más alianzas, la expansionista desembarca un 36 % más, la
  industrial tiene más fábricas y más niveles. Las frases de la ficha solo
  dicen lo que el informe confirma: la comercial, por ejemplo, no acaba con
  más puertos, así que su frase habla de lo que sí se nota (más pactos y menos
  caídas tempranas). Hicieron falta siete pasadas: las primeras variantes
  alargaban la partida un minuto y se descartaron.
- **Reto diario** (`src/reto-diario.js`, botón en la portada). Cada día, una
  partida contra la IA que es la misma para todo el mundo: mapa (doce, en
  orden barajado, sin repetir hasta pasar por todos), naciones, reglas
  (Clásico y, la mitad de los días, un añadido de los de las partidas
  públicas) y reparto (la semilla sale de la fecha). Entre semana la IA es
  normal; el fin de semana, difícil. Cambia a medianoche, hora peninsular.
  Tu marca del día es ganar lo antes posible (o, si no ganas, el máximo de
  territorio); puedes repetirlo para mejorarla, y los días seguidos hacen
  racha. Rendirse en el primer minuto no cuenta. **Todo se guarda en tu
  navegador**: no hay tabla en el servidor ni se envía nada (eso sería
  telemetría, y está sin decidir). Al compartir, el texto lleva tu marca y el
  enlace es un reto normal de «Supera mi partida».
- **Repeticiones guardadas** (`src/repeticion-guardada.js`). La repetición
  del mapa de la pantalla final se perdía al salir. Ahora la de tus cinco
  últimas partidas se guarda en tu dispositivo (IndexedDB), muy comprimida:
  la primera foto por tramos y las demás solo con lo que cambia (una partida
  mundial pasa de 10 MB a unos 230 KB, y vuelve idéntica). Se ve con «Ver
  repetición» en «Última partida» o en la ficha de cada partida del
  historial, con el mismo reproductor que la pantalla final
  (`src/repeticion-ui.js`).
- **Compartir como vídeo.** El botón «Vídeo» del reproductor crea un vídeo
  corto de la repetición (cabecera con el mapa y el resultado, el mapa y un
  pie con el tiempo y tu territorio) en el propio navegador —lienzo y
  `MediaRecorder`; mp4 donde se puede, si no webm— y después lo comparte con
  la hoja del sistema o lo descarga. Son dos pulsaciones porque el navegador
  solo deja compartir justo después de una. Donde no se puede grabar vídeo,
  comparte una imagen del mapa final. No se sube nada a ningún sitio.
- **Arreglos de paso.** En la pantalla final, si te rendías y el mundo seguía
  de fondo, «reproducir» no volvía al principio (la grabación seguía
  creciendo): el reproductor se queda ahora con las fotos que hay al abrirlo.
  Y la ficha de una partida del historial siempre se titulaba «Partida»
  (había tres elementos con el mismo `id`): ya dice «Victoria · Europa».

El motor pasa a `doc-2.15` (con caracteres, la IA decide distinto: versiones
distintas no comparten sala). Las repeticiones deterministas —volver a simular
la partida orden a orden— no se han hecho a propósito: atarían las partidas
guardadas a una versión exacta del motor, que cambia a menudo. Pruebas en
`tests/ia-perfiles.test.js`, `tests/reto-diario.test.js` y
`tests/repeticion-guardada.test.js`.

**Frentes: cómo va cada uno, dónde queda y la reserva al frente (5-dic-2026).**
Primera entrega de lo que el documento de gameplay dejaba para después (P2:
frentes, objetivos, IA y retención).

- **Cómo va cada frente.** Cada tarjeta de combate dice ahora lo conquistado
  en los últimos 10 s: «▲ +N» si avanzas, «■ Frenado» si no ganas ni una
  casilla; en los ataques que recibes, «▼ Pierdes N» o «■ Lo contienes». Es
  un dato del motor: cada ataque cuenta las casillas que conquista
  (`Attack.won`; solo se lee, no decide nada).
- **Dónde queda.** Al lado, el rumbo desde tu ayuntamiento («al norte»,
  «al suroeste», «junto a tu ayuntamiento»), con la posición real del frente.
- **Todos los combates.** En un móvil vertical solo cabe una tarjeta y las
  demás no se podían ver: «y N combates más» las despliega todas (hasta 12) y
  «Ver menos» las vuelve a plegar.
- **La reserva, al frente.** El «🏰» de tu tarjeta manda a ese frente tu % de
  la reserva del ayuntamiento en una sola orden. Son los mismos soldados:
  salen de la reserva y entran en el ataque (si el envío no puede salir,
  vuelven a la reserva). Antes había que retirarlos a casa y reenviarlos.
- **Arreglo:** en cooperativo con roles, el «＋» de reforzar no le estaba
  permitido a ninguno de los dos; ahora es del mando militar.

El motor pasa a `doc-2.14` (la orden nueva viaja por la red: versiones
distintas no comparten sala). Las partidas no cambian: la huella de la
simulación es la misma. Código en `src/frentes.js`; pruebas en
`tests/frentes.test.js` (evolución, zona, que la orden no crea ni destruye
soldados, y lo que viaja por la red).

**Medir antes de tocar: economía por minuto, sesión larga y tabla de zoom (5-dic-2026).**

Octava entrega, segunda parte, y cierre del repaso del documento de gameplay.
No cambia ni las reglas ni lo que se ve: son herramientas de medida, un arreglo
del diagnóstico y orden en el dibujo. El estado de cada punto del documento
—hecho o pendiente, con su motivo— está en la sección 11 de
`docs/auditoria-gameplay.md`.

- **Economía de la partida, minuto a minuto**
  (`node herramientas/economia-partida.js` → `docs/economia-partida.md` y
  `.json`). Partidas rápidas completas sin pantalla, deterministas por semilla
  (el mundo, 90 naciones de la IA y un «jugador» llevado por la IA difícil).
  Por minuto, para el «jugador», para quien va primero y para el mundo: oro
  que entra por fuente (pasivo, comercio y pesca, conquista y botín), oro
  gastado, oro parado (en minutos del propio ingreso), tropas y techo,
  edificios y niveles, silos y bombas lanzadas, nivel del ayuntamiento y
  cambios de frontera (casillas ganadas y perdidas; tierra que pasa de libre a
  nación y de nación a nación). Con `--comparar informe-anterior.json` añade
  el antes y después con las mismas semillas: es la condición para tocar
  cualquier número de equilibrio. No recoge nada de partidas de jugadores.
- **Lo que dice hoy** (6 semillas, mediana de fin 12:18). Con la IA no sobra
  oro: el ganador gasta del 98 % al 100 % de lo que ingresa. La partida se
  decide por botín entre el minuto 10 y el 12 (al líder le entran 2,5M por
  minuto en el 9 y 10,3M en el 10). Las bombas son pocas (de 0 a 5 por partida
  entre todas las naciones) y casi todas del que ya va ganando. Entre el 16 %
  y el 28 % de la tierra cambia de nación cada minuto. Es IA contra IA: para
  saber si a las personas les sobra oro hacen falta partidas de personas.
- **Diagnóstico local (`?diag=1`).** El oro pasivo de cada turno no sumaba el
  impuesto del territorio y el de eventos no sumaba la pesca. Ahora las dos
  cifras salen de lo que el motor ha ingresado de verdad en ese turno, así que
  la suma de los turnos cuadra con el total por fuentes.
- **Tabla de zoom** (`src/zoom.js`). Los 25 umbrales que deciden qué se ve a
  cada distancia (ayuntamientos, edificios como puntos o con icono, niveles,
  fichas y nombres de puntos y lugares, vías, flechas de ataques ajenos,
  estelas, placas…) estaban sueltos por `src/render.js`, cada uno con su
  número. Ahora están juntos, con nombre, ordenados y repartidos en las cuatro
  escalas del documento (mundial, continental, regional y cercana). Los
  valores son los mismos: no cambia nada de lo que se ve.
- **Sesión larga** (`node herramientas/sesion-larga.cjs` →
  `docs/sesion-larga.md`). Treinta minutos seguidos en el navegador, a
  velocidad real y partida tras partida, en un perfil de móvil (CPU cuatro
  veces más lenta) y otro de ordenador. Cada minuto: fps, tiempo por fotograma
  (p50, p95, p99), tareas largas, simulación y dibujo, ritmo de la partida,
  memoria tras recoger la basura y nodos de la página. Compara el primer
  tercio con el último, el arranque de cada partida y la memoria en el menú
  entre partidas; las medidas quedan también en `docs/sesion-larga.json`
  (`--desde` rehace el informe con ellas).
- **Lo que dio la primera pasada** (Chromium sin GPU: tendencias, no los fps
  de un teléfono). Ni un bloqueo de 200 ms, ninguna degradación de una partida
  a la siguiente y ninguna fuga (cada partida mundial ocupa unos 400 MB y la
  siguiente vuelve a empezar en lo mismo). El ordenador va a 57,5 fps de
  mediana con la partida al 100 % de su ritmo. El perfil de móvil frenado no
  llega a los 30 fps y, sobre todo, la partida va más lenta que el reloj: 83 %
  de mediana y 41–50 % en los dos primeros minutos de una partida mundial.
  Hay que verlo en un teléfono de verdad.
- **El contador de fps avisa del ritmo.** Con «Contador de fps» activado, si
  la partida en solitario va por debajo del 90 % de sus 10 turnos por segundo
  pone «juego al N %» debajo de los fps (`GamePace` en `src/ritmo.js`). Solo
  lee: no cambia la simulación. En móvil y tableta el contador queda a la
  izquierda de los botones del mapa (antes pisaba el de acercar).

Pruebas: `tests/zoom.test.js` (la tabla tiene los valores que llevaba el
dibujo, no quedan umbrales sueltos, lo tuyo sale antes que lo ajeno y la ficha
antes que el nombre, y cada umbral cae en su escala) y la del diagnóstico
ampliada (la suma de los turnos cuadra con lo ingresado, impuesto y pesca
incluidos) y `tests/ritmo.test.js` (el ritmo de la partida: 100 % a 10 turnos
por segundo, lo que llegue si el equipo no da, nunca más de 100 al recuperar);
548 en total.

**Gestor de edificios, puestos en línea y oro restante (5-dic-2026).**

Octava entrega, primera parte: lo que quedaba del documento de gameplay sobre
construir (especificación 03) después de los lotes. Usa las mismas órdenes
(`buildBatch` y `upgradeBatch`), así que la versión de reglas no cambia.

- **Pestaña «Edificios» en «Desarrollo»** (botón de la barra o tecla I). Una
  fila por tipo de edificio que tienes: cuántos, cuántos de cada nivel, cuántos
  en obras, lo que da cada uno y lo que cuesta subir un nivel. **«Ver»** cierra
  la ventana y lleva la cámara al siguiente de ese tipo (tocar un nivel va a
  los de ese nivel). **«Mejorar ×N»** sube un nivel a los N de nivel más bajo
  con una sola orden y enseña el coste real antes; pide un segundo toque
  («Confirmar») para no gastar por error. La cantidad (×1 · ×5 · ×10 · ×25 ·
  Máx) se elige arriba; si el oro no llega para todos, el botón dice para
  cuántos da, y si no llega para ninguno, cuánto falta. El silo se mejora de
  uno en uno, como en el mapa. El resumen es una función pura
  (`buildingSummary` en `src/gestor.js`) que usa el mismo plan de precios que
  el motor.
- **Puestos defensivos en línea.** Con un puesto elegido y más de uno a la
  vez, la franja ofrece **«En línea»**: tocas un extremo, tocas el otro y los
  puestos se reparten a distancias iguales entre los dos, para cubrir una
  frontera. Nunca quedan más juntos de lo que deja el juego (en una línea corta
  caben menos y se dice), cada uno va a la casilla tuya libre más cercana a su
  punto y el que no tiene hueco se salta (`lineSites` en `src/lote.js`). Se ve
  la línea y el círculo de cada puesto antes de confirmar.
- **Oro que te queda.** La propuesta de un lote dice, además del coste, el oro
  que te quedará después («Te quedan 6.13M»), tanto al construir como al
  mejorar.

Pruebas: tres nuevas en `tests/lote.test.js` (la línea, el resumen del gestor
contra lo que cobra la orden y el HTML de la pestaña) y las de la franja
ampliadas; 542 en total. Comprobado en el navegador en móvil vertical,
apaisado y ordenador.

**Construir y mejorar en lote (5-dic-2026, `doc-2.13`).**

Séptima entrega del pulido (documento de gameplay, P0). Levantar cinco ciudades
eran quince toques en el móvil; ahora es elegir cuántas, tocar y confirmar. Ni
los precios ni las reglas cambian: lo nuevo son dos órdenes (`buildBatch` y
`upgradeBatch`), así que la versión de reglas sube a `doc-2.13` (perfiles
`clasico-25` y `trinchera-23`) y un equipo sin actualizar no puede compartir
sala con uno actualizado.

- **Cantidad en la franja de colocar.** Al elegir ciudad, puerto, fábrica,
  puesto defensivo o antimisiles sale ×1 · ×5 · ×10 · ×25 · Máx, igual en el
  ordenador y en el móvil. Con ×1 todo funciona como antes. La cantidad se
  recuerda durante la partida.
- **Coste real a la vista.** Cada edificio sube el precio del siguiente, así
  que la franja enseña lo que cuesta el lote entero (125k + 250k + 500k…), y
  cuántos da tu oro si no llega para todos. La cuenta la hace una función pura
  (`planBatch` en `src/lote.js`, con `game.priceWith`), la misma con la que
  cobra el motor.
- **Reparto alrededor del toque, con vista previa.** Tocas un punto y los
  edificios se reparten en las casillas tuyas libres más cercanas (los puertos,
  en tu costa), a la distancia que pide el juego entre sí y de lo que ya hay
  (`spreadSites`). Se ven en el mapa —con el círculo que defenderá cada
  puesto— y nada se construye hasta **«Confirmar»** (o Intro). Otro toque los
  mueve; en el ordenador la propuesta sigue al ratón antes del clic. Si caben
  menos o el oro da para menos, se dice cuántos y por qué.
- **«Mejorar ×N».** Sube un nivel a N edificios distintos de ese tipo, del
  nivel más bajo al más alto; los que están en obras o al nivel máximo no
  cuentan, y un edificio sigue con una obra cada vez.
- **Una sola orden, revalidada.** El lote viaja como una orden con una lista
  corta de casillas (25 como mucho; la red descarta la orden entera si la lista
  viene mal). El motor vuelve a comprobar cada casilla en su turno: la que ya
  no vale (perdida, sin hueco, repetida) se salta, ninguna se convierte en
  mejora ni se mueve de sitio, y se cobra solo lo que se construye; si el oro
  se acaba a mitad, ahí termina. Cada lote lleva su número (uno por puesto en
  cooperativo) y se aplica una sola vez aunque llegue repetido. El resultado
  sale en un aviso: «5 obras de ciudad en marcha (2.88M de oro)».
- **Lo que queda fuera, a propósito.** Buques y bombas se siguen comprando de
  uno en uno, y el silo también: las bombas no deben hacerse más decisivas. En
  cooperativo el lote pasa por el mismo reparto de papeles que construir de uno
  en uno.
- **Pruebas.** `tests/lote.test.js` (15): la escalera de precios, el reparto,
  oro que se acaba a mitad, lote repetido, casilla perdida antes de ejecutarse,
  dos casillas al mismo hueco, nivel máximo, el mismo resultado en dos equipos,
  el filtro de la red y la franja. `tests/reconexion.test.js` suma el lote dado
  sin red (diez cortes: se aplica una vez y los dos equipos acaban iguales).
  La huella de una partida sin lotes es idéntica a la de antes.

**Leer las tropas de un rival en el móvil (5-dic-2026).**

Sexta entrega del pulido (documento de gameplay, P0). Solo interfaz y dibujo:
la simulación no cambia.

- **Ficha de nación compacta.** En el móvil (y en pantallas pequeñas) la ficha
  que se abre con la pulsación larga sale recogida en una línea —bandera,
  nombre, relación y tropas—: 350 × 48 px en vez de 350 × 396, así que ya no
  tapa media pantalla. Tocarla (o su flecha) la despliega con todo lo de antes;
  al elegir otra nación conserva cómo estaba. En el ordenador no cambia. Es la
  misma ficha (`#panel-nacion`, `ui.openNation`), no un segundo sistema.
- **Cifra exacta al desplegar.** Recogida, las tropas van abreviadas (12.3k);
  desplegada, exactas con los millares separados (12 345). Si el dato faltara
  se dice «No disponible», nunca un 0 (`formatExact`, `fmtTroopsExact` y
  `fmtTroopsKnown` en `src/format.js`).
- **Que se sepa que existe.** En pantallas táctiles, a los 20 s de partida:
  «Mantén pulsada otra nación para ver sus tropas». Sale en las tres primeras
  partidas del dispositivo o hasta que se usa una vez; respeta el ajuste de
  consejos. La guía lo cuenta también. El toque sigue siendo «atacar».
- **Los trozos sueltos grandes llevan nombre y tropas.** Antes solo el trozo
  más ancho de cada nación llevaba el rótulo y los demás, una bandera: si el
  rótulo quedaba lejos o fuera de pantalla no se sabía cuántas tropas tenía ese
  rival. Ahora los trozos que se ven grandes (radio de 24 px o más) llevan
  nombre y tropas, los mayores primero y hasta 6 por pantalla, con el mismo
  antisolape; los pequeños, y los que no caben, siguen con su bandera. La
  imagen del nombre es la del rótulo principal, a escala: no se dibuja otra.
- **Arreglos de paso.** El trozo del nombre ya no repite bandera en países de
  dos celdas de fondo (y el mayor se quedaba sin nada); y en el móvil apaisado
  la ficha desplegada ya no se sale por abajo ni tapa los controles.

**Memoria y descarga: mapas grandes en móviles y actualizaciones ligeras (5-dic-2026).**

Quinta entrega del pulido. Las reglas no cambian y la simulación da exactamente
lo mismo (misma huella de partida antes y después, en tres mapas).

- **Menos memoria por casilla.** En el mapa del mundo (8 millones de casillas)
  cada tabla de 32 bits por casilla son 32 MB. Fuera `_closed` (la búsqueda de
  ruta por agua marca «cerrado» con un segundo sello en la tabla que ya había),
  `_parent` pasa a 1 byte (guarda la dirección de llegada, no la casilla), las
  etiquetas de masas de tierra y de agua van en 16 bits cuando caben (siempre,
  salvo mapas con más de 32 767 masas) y la marca de repintado del terreno es de
  1 byte. Unos **112 MB menos** en el mapa del mundo. (Probado y descartado:
  sellos de 16 bits; en el mundo se agotarían cada ~19 s y limpiar la tabla
  cuesta más de lo que ahorra.)
- **Lienzos que se sueltan.** Las murallas guardaban hasta tres lienzos por
  capital (de hasta 2048 px, 16 MB cada uno) y no se liberaban nunca: ahora se
  sueltan las que llevan 12 s sin dibujarse y, al salir de la partida, todas
  las cachés de dibujo (murallas, barcos, etiquetas de banco, rastros, «tú»,
  viñeta).
- **Aviso en móviles con poca memoria.** Con 2 GB o menos (según el navegador)
  y un mapa de más de 4,5 millones de casillas, un aviso al entrar («Este
  dispositivo tiene poca memoria… prueba uno regional»), una vez por sesión. No
  bloquea nada.
- **El arte, en su archivo.** Insignias, banderas, emblemas y estandartes
  (~590 KB) salen de la página a `arte-<huella>.js`, que el navegador guarda un
  año: cada actualización del juego baja la página (2,7 MB en vez de 3,3) y no
  el arte. Si ese archivo no llega (un corte en la primera visita), se pide
  hasta tres veces más y, si tampoco, se dice con un botón de reintentar en vez
  de dejar la pantalla de carga para siempre. Los ficheros únicos
  (`dominia.html`, el fragmento del enlace de Claude) lo siguen llevando dentro.
- **El trabajador de servicio no vuelve a bajar lo que no cambia.** Al instalar
  una versión nueva copiaba otra vez el mapa del mundo y los iconos; ahora lo
  que lleva huella en el nombre se copia de la caché de la versión anterior.
- **La fuente no frena el primer pintado.** (Desde el 25-dic-2026 va con el
  juego, en `fuentes/`, con su licencia OFL: no se pide a Google.)

Pendiente a propósito: el territorio se guarda tres veces (casillas, lienzo y
«dueño anterior»), y `_annexFail` sigue en 32 bits; tocarlos pide rehacer el
pintado.

**Red: mensajes firmados, un solo anfitrión y volver tras recargar (5-dic-2026).**

Cuarta entrega del pulido. Las reglas de la partida no cambian (`doc-2.12`);
cambia el protocolo de red (versión 6: todos los de una sala tienen que estar
en la misma versión del juego, como siempre) y lo que pasa cuando la conexión
falla.

- **Cada mensaje va firmado por quien lo manda** (`src/firma.js`, `src/net.js`).
  En los servidores públicos cualquiera que conozca el canal de una sala
  puede publicar en él; antes bastaba poner el identificador de otro jugador
  para rendirle, mover sus tropas o hacerse pasar por el anfitrión. Ahora cada
  página tiene un par de claves (ECDSA P-256, WebCrypto), su identificador
  sale de la clave pública («K» y 15 caracteres) y todo lo que emite lleva
  firma, época y contador: lo que no viene firmado por su autor se tira, y un
  mensaje grabado no vale repetido, ni en otra sala, ni para quien entra
  después. Dentro de Claude no hace falta (el remitente lo pone la
  plataforma) y sin HTTPS no hay WebCrypto: ahí la red va como antes.
  **Límite conocido:** el anfitrión reparte los turnos, así que un anfitrión
  tramposo (o quien reenvía turnos durante un relevo) aún puede inventarse
  órdenes de otros; cerrarlo pide que cada orden lleve la firma de su autor
  hasta el final. Queda apuntado.
- **Nunca dos anfitriones** (`NetSync`, `src/multiplayer.js`). Antes, con un
  corte de más de 15 s, el anfitrión seguía jugando solo, los demás nombraban
  a otro y al volver había dos partidas distintas sin que nadie lo supiera.
  Ahora: el anfitrión **se para** si se queda sin red o deja de oír a los
  demás (a los 2,5 s guarda las órdenes, a los 4 s se detiene: «Sin señal de
  los demás jugadores: esperando…»); cada relevo lleva un **mandato** que
  sube, y si dos dicen mandar gana el mandato más alto (a igualdad, quien iba
  antes en la sala) y el otro **cede y sigue de invitado**; quien se daba por
  ido vuelve a contar en cuanto se le oye; el que toma el relevo **espera el
  acuse** de todos (por qué turno va cada uno) y no sigue hasta alcanzar al
  más adelantado (antes esperaba 1,5 s a ciegas), como mucho 4 s sin poder
  avanzar; quien va muy atrás (más de 15 s de partida) **cede el relevo** al
  siguiente en vez de tomarlo desde su turno atrasado; y si quien debía
  tomarlo no lo hace en 9 s, pasa el siguiente.
- **Si ya no se puede seguir, se dice.** Quien vuelve de un corte y resulta
  que jugó a solas algo que los demás no vieron (se comprueba turno a turno
  contra los del nuevo anfitrión), o lleva tanto fuera que ya nadie guarda lo
  que le falta, sale con «Has salido de la partida», el motivo y su informe;
  en clasificatoria no le cuenta. Antes se quedaba en «Esperando al
  anfitrión…» para siempre o seguía una partida que ya no era la de los demás.
- **Volver tras recargar** (`src/reentrada.js`). Al empezar una partida en
  línea se guarda en la pestaña (sessionStorage) el código de la sala, el
  inicio y la identidad de red de la página. Si se recarga, al arrancar sale
  «Estabas en una partida»: con «Volver a la partida» se entra con la misma
  identidad y el juego **repite la partida desde el primer turno** con lo que
  guardan los demás (el historial ya solo guarda los turnos con órdenes, así
  que cabe la partida entera) hasta alcanzarlos («Recuperando la partida…
  N %»); mientras tanto no suenan avisos ni se mandan órdenes. Si quien
  recarga era el anfitrión, otro toma el relevo y él vuelve de invitado.
  Quien ha vuelto a entrar no toma relevos mientras haya otro que pueda.
  «No volver» lo olvida (en clasificatoria cuenta como haberla dejado). Vale
  20 minutos y solo con la misma versión del juego; no existe dentro de
  Claude (allí la identidad la da la plataforma). En un móvil, repetir una
  partida larga puede tardar un par de minutos.
- **Pruebas:** `tests/firma.test.js` (suplantación, repetición, otra sala,
  saludo perdido), `tests/relevo.test.js` (anfitrión aislado, dos a la vez,
  acuse, anfitrión que vuelve, órdenes a solas, atrasado que cede, relevo que
  no llega, reentrada de invitado y de anfitrión, partida entera desde el
  turno 1, demasiado tarde) y `tests/reentrada.test.js` (lo guardado). Además,
  probado en navegador con dos pestañas: recarga el invitado, recarga el
  anfitrión y «No volver».

**Servidor: clasificación, monedero, cuentas y despliegue (5-dic-2026).**

Tercera entrega del pulido. Nada de la partida: las reglas (`doc-2.12`) y el
protocolo de red no cambian. Es lo que hay detrás (los PHP de `api/`) y cómo
se publica.

- **Clasificación** (`api/rangos.php`). El rango lo sigue diciendo el
  navegador, pero ya no vale cualquier cosa: la temporada tiene que ser la de
  ahora (antes bastaba mandar otra para ponerse lo que uno quisiera), los
  puntos suben como mucho 60 por partida y una partida cada dos minutos desde
  la última escritura, terminar la colocación llega **hasta** 2300 (antes se
  sumaban a lo que hubiera: colocarse otra vez era un ascensor) y una fila
  nueva entra con lo de la colocación y diez partidas como mucho. Lo que pasa
  de ahí **se recorta, no se rechaza** (`{ recortado: true, puntos }`):
  rechazarlo dejaba atascado para siempre a quien llegara con un rango alto
  de verdad; recortado, se pone al día jugando. Ponerse el primero pasa de
  una petición a más de una hora de peticiones. `{ borrar: true }` quita tu
  fila. Impedirlo del todo pide validar las partidas en el servidor: queda
  apuntado para antes de abrir el juego al público.
- **Monedero** (`api/progreso.php`). Cada premio da lo suyo: `nivel:<n>`
  (del 2 al 100, con su cifra), `gesta:<id>` (las 57 del juego, con la suya),
  `temporada:T<n>:<paso>` (la de ahora o la de al lado) y los cofres, que
  solo salen de donde el juego los da (`cofre:nivel:5`,
  `cofre:semanal-bonus:…`, `cofre:temporada:T<n>:10`, `cofre:tienda:<tipo>:…`
  y el de suministros), con el máximo de su tipo. El `objeto` solo lo da un
  cofre y solo de las rarezas que ese cofre saca (antes cualquier reclamación
  podía traer cualquier objeto del catálogo). Los cofres de la tienda se abren
  si constan comprados (más tres de antes de tener cuenta). **Topes por tipo
  y cuenta** (`TOPES`: 40 partidas al día, 16 misiones diarias, 30 cofres…):
  el que no cabe responde 429 con `tope` y el juego lo deja en su cola sin
  frenar a los demás premios (`src/cartera-remota.js`), así que a quien juega
  limpio no le quita nada. Traer el saldo del dispositivo baja de un millón a
  100 000 y solo trae objetos que se compran o salen en cofres. Las tablas
  salen de `api/economia.json` (`herramientas/economia.js`: `premios`,
  `cofres`, `origenCofres`, `pool`).
- **Cuentas** (`api/cuentas.php`). Al entrar con Google o Apple en una cuenta
  que ya existía con ese correo, la contraseña que tuviera **deja de valer**
  y sus sesiones se cierran: el registro no comprueba que el correo sea tuyo,
  así que otra persona podía registrarlo antes y quedarse dentro de tu cuenta
  (el juego lo avisa; «¿Olvidaste la contraseña?» pone otra). Hay que tenerlo
  antes de activar esos botones. Los diez intentos fallidos bloquean ese
  correo **desde esa conexión** (antes, a todo el mundo: cualquiera podía
  dejar fuera al dueño) y cien, desde donde sea.
- **Límites de uso** (`api/comun.php`). La tabla pasa a `limites`, con fecha:
  lo que lleva 8 días sin usarse se borra (antes se quedaba para siempre una
  fila por cada conexión que hubiera pasado). En IPv6 se cuenta por red /64
  (cambiar de dirección dentro de casa ya no salta el límite). Los errores de
  PHP no salen nunca en la respuesta.
- **Despliegue.** Producción servía la `api/` de la raíz, que es la de
  desarrollo y cambia con cada subida a `main` (también las de «prueba»): un
  cambio en la API llegaba a los jugadores antes de validarlo.
  `hostinger.sh produccion` copia ahora también `prueba/api/` a `web/api/`,
  el `.htaccess` sirve esa copia como `/api/` (si no existe, la de la raíz) y
  usa la base de datos y la sal de la raíz. Cada copia dice cuál es en la
  cabecera `X-Trinchera-Api` (`api/version.txt`). Cabeceras `nosniff`, HSTS y
  `Referrer-Policy` para toda la web.
- **Trabajador de servicio** (`herramientas/sw.js`). Las cachés llevan su
  sitio en el nombre (la raíz y `…/prueba/` se borraban la una a la otra al
  activarse); con una copia guardada, la red tiene 4 s para dar la página
  (en una conexión que no responde salía en blanco hasta que el navegador se
  rendía) y la nueva se guarda por detrás; y solo se guarda lo del juego
  (antes, cualquier cosa que se pidiera).
- **Privacidad.** Borrar la cuenta quita también tu fila de la tabla de rangos
  (se quedaba). El texto de «Estadísticas anónimas» dice lo que se manda de
  verdad (también la fluidez por tipo de dispositivo) y que de la conexión
  solo queda aparte, unos días, una huella para limitar el uso.

`tests/api-rangos.test.js`, `tests/api-progreso.test.js` (con una prueba que
reclama **todo** lo que el juego da de verdad —99 niveles, 57 gestas, 30 pasos
y sus cofres— y comprueba que el servidor lo acepta), `tests/api-cuentas.test.js`,
`tests/api-identidad.test.js`, `tests/cartera-remota.test.js`,
`tests/sw.test.js` (el trabajador de servicio en un navegador de mentira) y
`tests/despliegue.test.js` (las tres copias de la API en un `public_html`
de prueba).

**Fluidez en el móvil y fallos de entrada (5-dic-2026).**

Segunda entrega del pulido. Solo interfaz y dibujo: las reglas (`doc-2.12`) y
la simulación no cambian.
- **Límite de fotogramas bien hecho** (`src/ritmo.js`, `Pacer`). El juego mide
  el ritmo de la pantalla y decide qué fotogramas pinta con cuenta acumulada.
  Antes comparaba «¿han pasado ya N ms desde el último?», y en un móvil de
  90 Hz eso pintaba uno de cada dos: **45 fps** aunque el equipo diera para
  más. Ahora, en el móvil sin límite: pantallas de 60, 75 y 90 Hz, a su ritmo;
  de 120 Hz o más, la mitad (120 → 60, 144 → 72). Con el límite en 60 sobre
  90 Hz salen 60 de media, no 45.
- **La calidad adaptable ya no se confunde con el límite.** Con «30 fps»
  (el preajuste Ahorro) cada fotograma dura 33 ms por diseño, pero la
  resolución automática lo tomaba por un equipo lento: bajaba el mapa al
  mínimo en 9 s y quitaba los efectos. Ahora mide contra el ritmo pedido
  (`Pacer.norm`).
- **Avisos y paneles más baratos.** Las medidas del HUD (alto del pie, del
  minimapa, de la pila de avisos…) se escribían como variables CSS en la raíz
  de la página: cada cambio recalculaba los estilos de todo, menús incluidos
  (14 ms en el móvil de pruebas; en `#hud`, 8). La de los avisos, que cambia
  en cada fotograma mientras uno se pliega, va solo a la columna que la usa y
  solo con el valor final. Las cifras que ruedan se escriben 15 veces por
  segundo en el móvil.
- **Bajo la pantalla final, el mapa se pinta menos** (15 veces por segundo si
  la partida sigue por detrás, 8 si ya acabó): las gráficas y la repetición se
  quedan con el equipo.
- **Pantalla siempre encendida durante la partida** (`src/pantalla-activa.js`,
  ajuste nuevo en Ajustes › Partida, activado): el móvil ya no atenúa ni
  bloquea la pantalla a mitad. Se suelta al acabar y en el menú.
- **Paneles altos con la barra del navegador a la vista**: los límites de alto
  del HUD usan `100dvh` donde existe (`--alto-visible`); con `100vh` se salían
  por abajo en el móvil.
- **Teclado y dedos.** Al cambiar de ventana con una tecla o un dedo puestos
  ya no se queda el mapa deslizándose solo ni el siguiente toque pasa por
  pellizco (`Input.reset`); los atajos del navegador (Ctrl+C, Ctrl+D, ⌘+1…)
  no dan órdenes al juego; una tecla mantenida no repite órdenes (el zoom sí);
  y capturar un puntero que ya no existe no rompe el gesto.
- **Nombres y banderas** (`Renderer._findExclaves`). El nombre de un país va
  a su punto más ancho, que no siempre está en su trozo más grande; como las
  banderas de los trozos sueltos se saltaban «el mayor», ese trozo podía
  quedarse sin nombre ni bandera. Ahora se salta el trozo del nombre.
- **Limpieza.** `dprSteps()` ya no crea una lista por fotograma; el
  diagnóstico de servidores usa un solo temporizador (al reintentar la
  conexión se acumulaban); una pestaña abierta en segundo plano no se conecta
  a los servidores de salas hasta que se mira.
- **Medida reproducible** (`node herramientas/referencia.cjs` →
  `docs/rendimiento-referencia.md`): siempre la misma partida (`?semilla=7`,
  que vale para cualquier partida contra la IA salvo las clasificatorias),
  medida en los turnos 300 y 6000 con la simulación parada. Sirve para
  comparar una compilación con otra, que con el perfilado al azar no se podía.

**Motor y órdenes a prueba de trampas (5-dic-2026, `doc-2.12`).**

Primera entrega del pulido previo a la salida al público. Cierra los fallos
del motor y del protocolo en línea que encontró el análisis; las reglas solo
cambian en los tres puntos marcados con `doc-2.12` (perfiles `clasico-24` y
`trinchera-22`). `tests/integridad.test.js` los cubre uno a uno.
- **Órdenes a medias, fuera.** Una orden sin sus campos obligatorios se
  descarta entera (`REQUIRED` y `cleanIntent` en `src/multiplayer.js`): antes
  un «atacar» sin porcentaje llegaba al motor como `NaN`, pasaba todas las
  comprobaciones y conquistaba el 99 % del mapa en un turno. Por si acaso, el
  motor tampoco se fía: `clamp` ya no deja pasar `NaN` y los ataques, barcos y
  envíos exigen `>= 1` de verdad (`!(x >= 1)`).
- **Nombres heredados.** `setSpec('constructor')` e investigar `'constructor'`
  ya no cuelan (se mira con `Object.hasOwn`).
- **La reserva de la capital defiende de verdad** (`doc-2.12`). Un desembarco
  en la zona de una capital con reserva choca antes con ella, 1 a 1
  (`_landBoat`): si no la vacía, queda rechazado. Y una capital con reserva no
  cae por cerco (`_tryAnnex`): hay que asediarla. Antes las dos vías se
  saltaban la guarnición entera.
- **Reserva en cooperativo** (`doc-2.12`). El número de orden de la reserva va
  por puesto (`p.bankSeqs`), no por nación: con dos personas llevando el mismo
  país, el reloj de una ya no anula las órdenes de la otra.
- **Final de partida** (`doc-2.12`). Si las últimas naciones caen en el mismo
  turno, la partida termina y gana la que más aguantó (antes se quedaba
  corriendo sin nadie).
- **Sincronía más vigilada.** La huella que comparan los jugadores
  (`stateHash`) incluye ahora quién sigue vivo, los ataques y alianzas de cada
  nación, los barcos y misiles en vuelo y el estado del azar (`Rng.peek`).
  Además de la completa cada 100 turnos hay una ligera cada 25, y cuando no
  coincide se avisa (`NetSync.onDesync`): al que se ha desviado, que su
  partida ya no cuenta para la clasificación; al anfitrión, que alguien se ha
  desincronizado. Antes solo se apuntaba en silencio.
- **Cada orden, con la clave de su puesto.** El anfitrión solo acepta órdenes
  cuya clave (`u`) lleve el puesto de quien las manda (`peerToSlot`): ya no
  se puede gastar la numeración de otro jugador para que sus órdenes se
  ignoren. Protocolo `5`: las salas con versiones mezcladas no arrancan.

**Murallas que crecen con tu país y ayuntamiento simplificado (4-dic-2026).**

Solo interfaz y dibujo: las reglas (`doc-2.11`) y la simulación no cambian.
- **Murallas orgánicas** (`src/muralla.js`, `Renderer._drawCapitalWalls`).
  La muralla ya no es un anillo que aparece por arcos según vas teniendo ese
  suelo. Ahora es un **perfil radial** de 128 rayos desde el ayuntamiento
  (`wallProfile`): en cada dirección llega hasta su radio (el de las reglas,
  con una silueta algo irregular que sale de la casilla de la capital) o, si
  tu tierra se acaba antes, hasta **3 casillas por dentro de tu frontera**
  (`WALL_INSET`). Así nace como un lazo pequeño pegado al edificio, **se va
  levantando a la vez que te expandes** y nunca tapa el frente ni los píxeles
  de la frontera; junto al mar o a un vecino se queda por dentro y, si el
  ayuntamiento está en la costa, se abre hacia el agua. El perfil se suaviza
  (mínimo y medias entre rayos vecinos) y **avanza con inercia** hacia su
  sitio (≈1,1 s), de modo que el muro crece sin saltos. `profileOutline`
  convierte el perfil en el trazado (tramos, torres a ángulos fijos y la
  puerta al sur) y `drawWall` lo pinta como antes (madera, piedra, torres
  altas, oro).
- **Coste**. El objetivo se sondea 2-4 veces por segundo leyendo el dueño
  *dibujado* de cada casilla (128 rayos cortos, sin recorrer el país). El
  muro va en un lienzo propio centrado en la capital que solo se repinta si
  el perfil cambia, como mucho 8 veces por segundo (4 en equipos justos) y,
  mientras crece, a menor resolución y estirado entre repintados. Postes y
  almenas van en un solo trazo. Medido con la CPU frenada ×4: 0,37 ms por
  fotograma en reposo (sin repintar) y ≈2,4 ms mientras crece.
- **Panel del ayuntamiento, lo justo** (`src/ayuntamiento.js`, estilos en un
  solo bloque de `css/estilo.css`: se han quitado 35 KB de reglas viejas).
  En la partida solo quedan el castillo con su nivel, **Mejorar** con su
  coste (lo que falta, en rojo), la **Reserva** y **Mover**. Fuera el camino
  de niveles, «Próximos desbloqueos», las cifras de oro y murallas y el
  desplegable «Más». En el móvil es **una fila** encima del panel de abajo
  (antes, al desplegarlo, tapaba la pantalla entera) y cabe sin cortar el
  coste hasta en 360 px; en el ordenador, una tarjeta un tercio más baja
  (156 px, antes 233).
- **Mudar el ayuntamiento, a un toque**. «Mover» está siempre a la vista: lo
  tocas, el botón pasa a «Cancelar», el aviso dice «Toca en tu territorio,
  donde quieras tu ayuntamiento» y el siguiente toque en el mapa lo muda.
  En espera, el botón enseña la cuenta atrás. Comprobado en móvil con una
  prueba de extremo a extremo (tocar «Mover», tocar el mapa, capital mudada).
- **El detalle, en el menú**. El Arsenal de la portada estrena «**Tu
  ayuntamiento, nivel a nivel**» (`Home._arsenalCapital`): del 0 al 12, lo
  que cuesta cada mejora (oro y parte del techo de tropas), el oro, la
  reserva, el multiplicador y el radio de las murallas, lo que desbloquea y
  su premio; sale de `MECH.capital`, `capitalPrice`, `bankShare`,
  `capitalPerks`, `UNLOCK_LEVEL` y `CONFIG.capitalWallRadii`. En la partida,
  el castillo abre la ficha entera en el ordenador y, en el móvil, dos
  líneas con sus cifras.
- Pruebas: `tests/muralla.test.js` reescrito para el perfil (lazo cerrado e
  irregular, silueta fija por capital, muralla que nace y crece por dentro
  de la frontera, nunca sobre suelo ajeno, abierta hacia el mar). 450/450.

**Competitivo en panel, portón más lento y zona de los puestos defensivos (4-dic-2026).**

Solo interfaz y dibujo: las reglas (`doc-2.11`) y la simulación no cambian.

- **Zona de los puestos defensivos** (`render.js` › `_syncForts`,
  `_fortified`, `_drawFortRings`, `_drawFortTag`). No se veía qué defendía un
  puesto. Ahora las casillas de su dueño dentro del radio (las mismas que
  cuenta `game.fortMultiplier`: mismo radio, con la tecnología que lo amplía)
  van en un tono más oscuro (`FORT_SHADE`) en la propia capa del territorio,
  así que no cuesta nada en cada fotograma: una vez por turno se compara la
  lista de puestos (`_fortList`) y solo se marcan para repintar los bloques
  que toca el que cambia (obra terminada, mejora, conquista, derribo o
  radio). Encima va el aro del radio (claro en los tuyos, verde en los de
  aliados, oscuro en los demás; a trazos mientras está en obras; de lejos
  solo los tuyos y los de tus aliados) y, bajo el icono, un escudo con su
  defensa («×3», «×3,4»…). Al colocarlo, el círculo va relleno en oscuro con
  «Defensa ×3 dentro del círculo»; al mejorarlo, «Defensa ×3 → ×3,4 y más
  radio». La ficha del edificio, la franja de colocación del móvil y la guía
  lo cuentan.
- **Competitivo en panel** (`index.html` › `#cp-panel`, `home.js` ›
  `renderCompetitive`, `_renderSeasonCard`, `_renderTop`, `_renderLastGames`,
  `_renderLeagueTrack`, `_renderFriendsPanel`, `_openCp`; `social-ui.js` ›
  `renderSidePanel`). Fuera los seis desplegables: una rejilla de 24 columnas
  con la ficha de la temporada (cartel, cifras y curva de puntos), la
  escuadra en el centro (insignia, estandarte, cuatro huecos para invitar,
  «Buscar partida» y «Jugar con amigos») y el panel de amigos y clan (en
  línea y desconectados, buscar, invitar con un toque: si no hay sala, la
  crea). Debajo, tres fichas: los cinco mejores de la tabla, tus últimas
  partidas y el camino de ligas con el siguiente objetivo y el premio de la
  temporada. Arriba, las dos colas y tres atajos (Historial, Ligas, Cómo
  funcionan los PL) que abren el detalle en una ventana (`cp-historial`,
  `cp-ligas`, `cp-guia`). «Presumir» sube a la cabecera de la escuadra. En
  pantallas medianas la escuadra va arriba a todo el ancho y lo demás en dos
  columnas; en portátiles bajos (menos de 800 px de alto) se encoge para que
  «Buscar partida» quede a la vista; en el móvil, una columna (jugar,
  últimas partidas, ligas, temporada, tabla y amigos) y los huecos vacíos se
  esconden si juegas solo.
- **Portón de Competitivo** (`porton.js`, `sonido.js`). Dura ~2,4 s (antes
  ~1,8 s): las hojas tardan más en juntarse, un cerrojo gira antes de abrir
  (sonido nuevo `portonCerrojo`) y se abren más despacio, con haces de luz,
  motas y polvo. Las etapas arrancan cuando la animación de cierre termina de
  verdad (`finished`), no con un temporizador desde el clic: en equipos
  lentos ya no se abre antes de haberse cerrado. Diseño nuevo de las hojas
  (cuarterones con filete de latón, herrajes con gema de la liga, zócalo) y
  del sello (corona dentada, pasadores, rayos). Se sigue saltando con un
  toque y no sale con «reducir movimiento».

**HUD ligero cuando el equipo va justo, anillo de la portada y limpieza (4-dic-2026).**

Solo rendimiento y limpieza: ni las reglas (`doc-2.11`) ni el aspecto cambian,
y la simulación sale idéntica (tres partidas completas comparadas casilla a
casilla con el código anterior, además de las pruebas).

- **Dónde se iba el tiempo.** Trazando la partida en un móvil con la CPU 4
  veces más lenta, con el HUD oculto se pasaba de 31 a 47 fotogramas por
  segundo: casi un tercio de cada fotograma era el navegador recalculando
  estilos, maquetando y repintando los paneles, no el mapa. Dos causas: las
  cifras que ruedan (el oro, la clasificación) cambian el documento en cada
  fotograma, y las barras con transición continua (población, progreso del
  ayuntamiento, tiempo de los avisos) obligan a recalcular estilos en todos.
- **Modo «equipo justo»** (`body.equipo-justo`, `main.js` › `frame`,
  `UI.animate`): solo cuando la partida baja de ~45 fotogramas por segundo
  (y se quita al volver a 57 o más). Las cifras que ruedan se escriben ~15
  veces por segundo en vez de en cada fotograma (`ui.numbersGap`; el recorrido
  de cada cifra es el mismo), las barras del panel avanzan sin transición (la
  de población se actualiza 5 veces por segundo en pasos de menos de un
  píxel) y los avisos no llevan la rayita del tiempo. En el perfil del móvil
  lento, el trabajo del navegador con los paneles baja un ~30 % (de ~185 a
  ~125 ms por segundo). En un equipo que va sobrado no cambia nada.
- **Escrituras repetidas fuera**: los botones de edificios ponían `hidden` y
  `disabled` en cada repaso aunque no cambiaran (cuenta como cambio del
  documento).
- **Anillo de la portada** (`PublicasUI._ring`): la cuenta atrás de la
  siguiente partida avanzaba con una transición continua de
  `stroke-dashoffset`, que ninguna tarjeta gráfica puede llevar sola: el
  navegador repintaba el anillo, con su resplandor, en todos los fotogramas
  mientras se veía la portada. Ahora avanza 8 veces por segundo en pasos de
  medio píxel (se ve igual de continuo). El resto de animaciones del menú y
  del HUD ya eran de `transform`/`opacity`/`filter`.
- **Pasos de montaña** (`Game.passMultiplier`): cada coste de conquista contra
  un defensor con pasos recorría todos los puntos del mapa; ahora solo los
  pasos, en el mismo orden (era un ~3 % de la partida avanzada).
- **Limpieza**: fuera 165 reglas y 25 selectores de CSS de pantallas que ya
  no existen (62 clases sin uso: la tienda antigua, selectores viejos…), 5
  `@keyframes` repetidos y 1 sin uso (755 → 738 KB; las 5 823 reglas que
  quedan son las mismas y en el mismo orden, comparadas ya interpretadas por
  el navegador); 4 funciones exportadas y 1 método que nadie llamaba
  (`estPintado`, `decodeDepth`, `isMood`, `tituloVentana`, `_isNotable`); y la
  imagen `docs/muralla-antes-despues.png` (1,7 MB, solo ilustraba un cambio
  antiguo). No hay módulos, imágenes ni herramientas sin referencias.
- Lo que queda por fotograma en un móvil justo es sobre todo la simulación
  (un tercio) y dibujar el mapa y el territorio a pantalla completa; se
  miraron y no tienen un atajo que no cambie el resultado.

**Estandartes de liga, insignias animadas, toque limpio y portada sin tirones (4-dic-2026).**

Solo interfaz y rendimiento: las reglas (`doc-2.11`) y la simulación no cambian
(el mapa sale idéntico bit a bit; ver abajo).

- **Competitivo: la insignia arriba y el estandarte revestido**
  (`src/estandarte-rango.js`, `Home.renderCompetitive`, `memberCard`): tu
  insignia va arriba, algo más pequeña, y de ella cuelga el estandarte con tu
  emblema y tu nombre, ahora con un **revestimiento del material de tu liga**
  dibujado en un lienzo encima: marco, cenefa superior, remates, punta y joyas
  propios de cada una (`LIGAS`: sin clasificar en acero, hierro forjado con
  picaduras y óxido, bronce batido con pátina, plata pulida con filete grabado,
  oro bruñido, platino satinado, diamante en facetas, amatista con vetas y, en
  Challenger, oro con esmalte azul). Los cantos se biselan desde la máscara de
  la pieza (`pieza`) y la textura sale de un generador con semilla fija
  (`textura`), así que cada estandarte es siempre igual. Se guarda por liga,
  forma (banderín en el ordenador, ficha en el móvil), tamaño y densidad de
  pantalla. Las tarjetas de la escuadra llevan lo mismo.
- **Brillos que crecen con el rango** (`BRILLOS`): una capa animada encima del
  revestimiento, recortada con su máscara para que la luz solo toque el metal.
  En las ligas bajas, un barrido de luz de vez en cuando y algún guiño; en las
  altas, además, luces que recorren el marco, joyas que laten, escarcha, runas,
  ascuas y, en Challenger, llamas y fogonazos. Va a 30 fotogramas por segundo
  en el mismo turno que el destello de la insignia (`TURNO`), solo cuando se
  ve (IntersectionObserver), baja sola a la mitad si el equipo va justo y se
  queda quieta con las animaciones apagadas.
- **Insignias** (`src/insignia-fx.js`, `src/rangos.js`): «Sin clasificar»
  estrena emblema (un escudo de acero con una interrogación; las cinco
  partidas de colocación se ven como muescas) y cada liga tiene su propia
  animación en la insignia grande.
- **Toque limpio en el móvil** (`css/estilo.css`, `src/movimiento.js`): fuera
  el recuadro azul del navegador al pulsar (`-webkit-tap-highlight-color`) y el
  anillo de foco solo sale al navegar con el teclado (`focoSoloConTeclado`).
- **Portada sin tirones** (misma calidad, mismo resultado):
  - El mapa del mundo que se prepara de fondo al abrir el juego
    (`prepareRealMap`, `prepareTerrain`) se hace **a ratos**, con el tiempo
    libre que dice el navegador: la decodificación, la sombra, los ríos, la
    costa, el relieve y las masas de tierra van en pasos de pocos milisegundos
    (generadores; no cambia el orden de las operaciones). Si empiezas una
    partida a medias, `loadRealMap` retoma donde iba. Los doce mapas reales
    salen **idénticos bit a bit** de golpe y a ratos
    (`tests/mapa-a-ratos.test.js`), y el pintado del terreno, píxel a píxel
    (`tests/terreno-desenfoque.test.js`).
  - Las miniaturas de mapas del menú y la vista siguiente del mapa de la
    portada (`paintMapPreviewSteps`, `Cover.prepare`, `mapThumbIdle`) también
    se pintan a ratos; si hacen falta ya, se acaban en el momento.
  - Medido en esta máquina (`docs/rendimiento-perfil.md`), 10 s de portada en
    reposo: en el ordenador, de 12 tareas largas (la peor, 122 ms) a
    **ninguna**; en el móvil con la CPU 4 veces más lenta, de 38 a 52-59
    fotogramas por segundo y de 29 tareas largas (la peor, 457 ms) a entre 1 y
    6 según la pasada (la peor, de 53 a 118 ms). Los pasos de preparar el mapa
    pasan de hasta 171 ms (440 ms en el móvil lento) a menos de 9 ms (21 ms).
    Dentro de la partida no cambia nada (ni la simulación ni el dibujo se han
    tocado): medido el código anterior y el nuevo uno detrás de otro, el
    móvil lento da 28-31 y 31-35 fotogramas por segundo; las filas de partida
    del informe varían de una pasada a otra con la carga de la máquina.

**Competitivo en la portada con su portón, banda sonora épica y tienda de feria (4-dic-2026).**

Solo interfaz y sonido: las reglas (`doc-2.11`) y la simulación no cambian.

- **Tu rango, en la portada** (`.placa-rango`, `Home._renderRankPlate`): junto a
  «Jugar rápido» hay una placa con tu insignia, tu liga y división, tus PL, la
  barra hasta la siguiente división y lo que te falta («Faltan 55 PL para
  Oro II»), del color de tu liga. En colocación enseña las cinco partidas como
  muescas. Es el rango de la cola elegida (contra la IA o en línea) y es el
  botón que lleva a Competitivo. En una placa estrecha la racha (🔥) se quita
  para que el texto no se corte (consultas de contenedor).
- **Portón de Competitivo** (`src/porton.js`): al entrar, dos hojas de puerta
  (tablones, herrajes y remaches) cierran la pantalla de golpe, tu insignia
  aparece en el sello del centro con tu liga debajo y el portón se abre hacia
  dentro dejando pasar la luz; la página se cambia por debajo mientras está
  cerrado. Dura 1,8 s, solo anima `transform` y `opacity`, se salta con un
  toque o una tecla, no se repite al ir atrás o adelante en el historial y con
  «sin animaciones» no sale. Suena a portazo (`portonCierra`) y a goznes, coro
  y llamada de cuernos re–la–re (`portonAbre`).
- **Banda sonora de Competitivo** (`src/musica.js`): tres ambientes nuevos sobre
  el mismo re menor del juego, con orquesta sintetizada —cuerdas con arco y en
  *spiccato*, timbales afinados, metales a octavas, platillos y campana—:
  - `liga`, la página: marcha heroica (92 ppm) con dos temas nuevos, «gloria»
    (re m – si♭ – fa – do, que empieza con la misma quinta re–la–re del portón)
    y «juramento» (re m – si♭ – sol m – la). Frases de cuatro en cuatro:
    respiro, el tema en un cuerno solo mientras crece la caja y dos frases con
    toda la orquesta. Con el portón entra **justo al acabar la llamada de
    cuernos** (`setMood('liga', { en: 2.6 })` corta el compás que suene con un
    fundido);
  - `duelo`, la clasificatoria en calma: cuerdas graves que laten, coro y cuerno;
  - `gesta`, la clasificatoria en guerra (108 ppm): galope de cuerdas, timbales
    y el tema «carga» en los metales, con las cuerdas agudas contestando.
  Medido con un render sin pantalla: `liga` queda 1 dB por encima de la música
  del menú y `gesta` igual que la de guerra (más instrumentos, no más volumen).
  **La música cuesta ahora la mitad de procesar**: los tambores se renderizan
  una vez (tres versiones de cada golpe) y los golpes de arco y los timbales se
  calculan una vez por registro, como ya hacía el laúd; también se nota en la
  música de siempre (un compás de guerra, de 680 a ~350 ms en la máquina de
  pruebas).
- **Tienda de feria** (`ProgresoUI.renderTienda` y el bloque «Tienda de feria»
  de `css/estilo.css`): el lenguaje de las tiendas de los juegos de arena para
  móvil con la estética de Trinchera. Cada sección es una bandeja con su
  **cinta de color** (ofertas, venta, cofres e impulsos; la cuenta atrás va en
  la de ofertas); las fichas son **gordas, con relieve y del color de su
  rareza**, con rayos tras el dibujo; el precio es un **botón de oro con
  canto** (la cifra, en rojo si no te llega) y el descuento, una **pegatina en
  estrella que late**. Con vida: al entrar las cintas se despliegan y las
  fichas saltan a su sitio una detrás de otra, los cofres se menean, los
  cohetes flotan, las ofertas brillan, lo legendario y lo épico destella, y al
  comprar la ficha salta, se enciende y cae su sello «✓ Tuyo» mientras la
  bolsa acusa el gasto. **Ya no se encoge para caber en una pantalla**: es una
  página que se desliza hacia abajo **por categorías** (ofertas, en venta hoy,
  cofres e impulsos), con dibujos grandes (128 px la oferta destacada y 88–108
  el resto en ordenador; en móvil la destacada ocupa todo el ancho y debajo van
  filas de dos y de tres). Los cofres dicen lo que traen («150–250 monedas y un
  objeto») y cada categoría se anima **cuando asoma al deslizar**
  (`entradaTienda`, con `IntersectionObserver`; sin él, o con «sin
  animaciones», se enseña todo de golpe).

**Barra de secciones nueva, Arsenal desplegable y murallas que crecen (4-dic-2026, `doc-2.11`).**

- **Barra de secciones (el índice)**: cinco secciones —Jugar, Tienda,
  Progreso, Perfil y Ajustes— en una **cápsula**, y la activa lleva una
  **pastilla dorada que se desliza** de una a otra (`.ini-subrayado`, que
  coloca `Home._moveUnderline`; se recoloca sola si una pestaña cambia de
  ancho). En el ordenador va centrada en la cabecera (sin iconos hasta
  1360 px, para que quepan siempre junto al logo, el clan y tu ficha); en
  tableta ocupa su fila con las cinco a partes iguales; en el móvil es un
  **dock flotante** abajo, con icono y nombre, y lo que pasa por debajo se
  funde con el fondo. Si algún día no cupieran, se deslizan dentro de la
  cápsula.
- **Arsenal**: ya no es una sección de la barra. Es un **bloque desplegable
  al final de la portada** (`<details id="arsenal-plegable">`): plegado
  enseña el título, qué es y sus grupos; al abrirlo aparecen las fichas de
  Economía, Defensa y Ataque y los puntos del mapa. El chip **Arsenal** de
  la portada (junto a Tutorial y Guía) y la dirección `#/arsenal` lo
  despliegan y lo traen a la vista (`Home.openArsenal`). Sus dibujos (una
  veintena de lienzos) ya no se hacen al arrancar, sino la primera vez que
  se abre.
- **Murallas del ayuntamiento** (`doc-2.11`, perfiles `clasico-23` y
  `trinchera-21`): antes medían 10·RES casillas de radio desde el primer
  segundo y, como el país recién nacido es más pequeño que eso, la
  empalizada se pegaba a toda su frontera y saltaba cada vez que crecía.
  Ahora **nacen pequeñas y se amplían con cada nivel**: 3·RES de radio a
  nivel 0, 4,25 · 5,5 · 6,75 · 8 · 9 y, al nivel 6 (cuando llegan las
  bombas), las 10·RES de siempre; después 10,5 y, con el premio del nivel 8,
  de 11 a 12 (`CONFIG.capitalWallRadii`, `Game.capitalRadiiAt`; tabla de
  enteros, igual en todos los jugadores en línea). Las afueras no cambian
  (17·RES, 20 desde el nivel 4). *(El dibujo que sigue, el anillo por
  tramos, se sustituyó el 4-dic-2026 por el perfil que crece con tu país:
  ver arriba.)* La muralla **solo se dibuja sobre su
  círculo** (`ringOutline` en `src/muralla.js`): es un anillo alrededor del
  edificio que aparece por tramos según vas teniendo ese suelo, con huecos
  donde te han abierto brecha y sin muro en la costa; ya no recorre la
  frontera del país. Al cambiar, el dibujo anterior se funde con el nuevo
  (0,4 s) y, al subir de nivel, **el anillo se ensancha a la vista**
  (0,9 s, con un destello). La ficha de la mejora dice el radio que ganas
  («Radio de las murallas: 3 → 4,25 casillas»). Si tu país aún no llega al
  círculo (ayuntamiento de nivel alto en un país diminuto), no se ve muro:
  la zona se sigue marcando con su tinte.
- **Medido** (`herramientas/duracion.js`, 14 partidas del mundo,
  `docs/duracion.md`): mediana de fin **11:52** (de 10:49 a 16:10); con las
  murallas grandes de antes, 13:01. Las capitales recién fundadas caen
  antes, así que la partida **no se alarga** (se acorta algo más de un
  minuto); a partir del nivel 6 el refugio contra las bombas es el mismo
  que antes.

**Menús integrados y más fluidos (4-dic-2026).**

- **Sin sub-pestañas**: cada sección del menú es una sola página con lo
  importante a la vista y, cuando hay más que ver, se abre **en una ventana
  encima** (`src/ventana.js`, `#ventana`: tarjeta centrada en el ordenador,
  pantalla completa en el móvil; se cierra con la ✕, Esc, tocando fuera o
  «atrás»). Ya no hay tiras ni carruseles que se deslicen de lado en ningún
  tamaño de pantalla (se retiró `src/tiras.js`, que les ponía el fundido).
- **Tienda**: es una sección más de la barra (Jugar, **Tienda**, Progreso,
  Perfil y Ajustes; el Arsenal pasó después a la portada, ver arriba) y
  **cabe entera en una pantalla**, sin barra de
  secciones ni desplazamiento: Ofertas del día y Cofres arriba, En venta hoy
  e Impulsos debajo (en tableta de pie y móvil, ofertas y venta a lo ancho y
  cofres e impulsos lado a lado). Los dibujos de las fichas se ajustan a la
  altura de la pantalla (`--td-ico`) para que quepa desde 1001×680 en el
  ordenador, 768×954 en tableta y 360×740 en el móvil; en pantallas más
  bajas la página se desplaza unos píxeles.
- **Perfil**: la ficha, las últimas partidas, tu estilo y los amigos en una
  página; **Estadísticas**, **Historial**, **Amigos** y **Cambiar aspecto**
  se abren en ventana. En la de aspecto, las cinco categorías y el filtro
  van en una sola barra (rejilla de cinco en el móvil) y los grupos de
  banderas son fichas que saltan de línea.
- **Progreso**: recompensas por recoger, los cinco próximos pasos del camino,
  las misiones, la temporada y las gestas resumidos en la página; «Todas»,
  «Ver las gestas», la temporada y «Ver camino» abren su ventana con la
  lista entera en rejilla (sin tira horizontal).
- **Ajustes**: calidad gráfica en un toque arriba y una tarjeta por apartado
  que abre sus opciones en ventana.
- **Móvil**: barra de arriba en una sola fila (logo, cuenta, clan y tu
  ficha), barra de abajo con las seis secciones y ventanas a pantalla
  completa. En portátiles y tabletas (1001–1360 px) las seis pestañas caben
  siempre en la barra: sin icono y, hasta 1180 px, con el rótulo más pequeño
  y el clan solo con su insignia.
- **Fluidez**: al cambiar de sección la página aparece al instante, no se
  vuelve a pintar si nada ha cambiado, las imágenes de las recompensas se
  cargan cuando hacen falta y las secciones se preparan en los ratos libres
  (`_warmViews`, `src/home.js`). La barra ya no usa desenfoque de fondo y
  los latidos de las tarjetas animan solo opacidad.
- **Arranque sin tirón**: preparar el mundo por adelantado (`prewarmWorld`,
  `src/main.js`) congelaba el menú unos 2,2 s en un ordenador (768 ms del
  mapa y 1437 ms del terreno, de una vez). Ahora el mismo trabajo se hace
  **a trozos de 0,1 s como mucho**, solo cuando llevas 0,6 s sin tocar nada y
  la pestaña está a la vista (`prepareRealMap` en `src/map.js`,
  `prepareTerrain` en `src/terreno.js`, `soilScanner` en `src/suelo.js`; desde
  el 22-dic-2026 lo hace un trabajador en segundo plano, y esto es el respaldo).
  Empezar una partida a medias no falla: se acaba de golpe lo que falte.
  El resultado es **idéntico byte a byte** al de antes (comprobado en los 12
  mapas reales, el suelo y los píxeles del terreno), así que las partidas en
  línea siguen cuadrando.

**Pantalla final nueva (3-dic-2026).**

- **Cabecera del resultado**: una medalla con corona de laurel y **tu
  puesto** (oro, plata, bronce o acero), el título con el color del
  resultado (dorado si ganas, rojo si caes, azul si gana otro) y tres datos:
  duración, naciones y tu territorio. Al ganar, rayos que giran tras la
  medalla y papelillos que caen unos segundos.
- **Clasificación final contigo marcada**: junto al resumen (debajo de tus
  cifras en el móvil), las primeras naciones y las de tu alrededor, con tu
  fila en dorado y la etiqueta «Tú»; «Ver las 91» la despliega entera y deja
  tu fila a la vista. Las que siguen en pie llevan su territorio y una
  barra; las eliminadas, el minuto en que cayeron. Mismo orden y mismos
  puestos que el informe (`finalStandings`, `src/resumen.js`).
- **Más información, más simple**: cuatro cifras grandes (territorio máximo
  con su curva de fondo, eliminaciones, **oro ganado** y **tropas
  máximas**), cada una con una línea de detalle, y debajo fichas pequeñas
  solo con lo que hiciste (edificios, botín, capitales y lugares tomados,
  desembarcos, misiles, alianzas, mejor puesto…). Las recompensas, en un
  bloque: la barra de tu nivel que se llena, las monedas y las gestas y
  misiones como fichas.
- **Gráficas con mejor aspecto**: una cada vez (Territorio, Tropas, Oro y
  **Puesto**, nueva), con curvas suaves, tu línea con brillo y relleno, ejes
  en cifras redondas, tu máximo marcado y las cifras clave arriba. Se
  dibujan de izquierda a derecha al aparecer y, **al pasar el ratón o el
  dedo**, enseñan la cifra de cada nación en ese instante. El mismo dibujo
  mejora las gráficas del historial y de los rangos (`drawChart`).
- **Momentos y repetición**: los momentos clave son una línea de tiempo y,
  al pulsar uno, la repetición salta a ese instante; la barra de la
  repetición lleva marcados los momentos y arriba se ve tu territorio y tu
  puesto en cada foto.
- La tarjeta tiene alto fijo (cambiar de pestaña ya no la hace saltar), en
  el móvil ocupa toda la pantalla con los botones al pie, y todo respeta
  «Animaciones» de Ajustes.
- Pruebas: `tests/resumen.test.js` (la clasificación final da los mismos
  puestos que el informe, la ventana de filas, tus cifras y tu puesto en
  cada muestra).

**Partida fluida hacia el minuto 5 (3-dic-2026).**

- **Por qué bajaba**: hacia el minuto 5 hay decenas de barcos, buques,
  desembarcos y capitales con banco, y cada uno se redibujaba entero en
  cada fotograma (casco, contenedores, bandera, estela, texto). Además, el
  turno de los bots se hacía de golpe y, cuando varios buscaban ruta por mar
  a la vez, un fotograma se iba a 40–60 ms. Y la interfaz forzaba al
  navegador a recolocar la página: animaciones CSS de sombra y de fondo,
  medidas de las tarjetas de combate en cada turno y el destello de la
  clasificación.
- **Simulación**: los bots piensan **de uno en uno entre fotogramas**
  (`_tickBots`, igual que ya hacían los ataques), así que un turno nunca
  bloquea un fotograma entero. El resultado es idéntico al turno de una vez
  (`tests/turno-partes.test.js`), y en línea sigue siendo determinista.
- **Dibujo**: barcos mercantes, pesqueros, transportes y buques se pintan
  **una vez como imagen** por color, tamaño y aspecto y luego solo se giran y
  se colocan (`_shipSprite` / `_blitShip`, `src/render.js`). Lo mismo con las
  dianas de desembarco, el rótulo de tropas de los barcos, el cartel del
  banco de cada capital, los segundos de recarga, los emojis y el brillo de
  las capitales. El texto ya no cambia la fuente del lienzo en cada
  fotograma, y con muchos barcos se pinta menos espuma.
- **Interfaz**: las animaciones infinitas (pulso del «VS», avance del
  frente, destello de la clasificación) solo cambian opacidad o posición,
  que no obligan a repintar; las tarjetas de combate solo miden su posición
  cuando cambia el orden.
- **Medido** en el minuto 5, con la versión anterior al lado: a zoom medio,
  de 17 a 31 fps y de 74 a 7 fotogramas de más de 50 ms; operaciones de
  dibujo por fotograma, de 2.948 a 1.698 (solo los barcos mercantes, de
  ~1.100 a ~60); en 4 s, el navegador recoloca estilos 159 veces en vez de
  266 y repinta la interfaz 382 veces en vez de 868. De cerca, de 26 a 31
  fps; de lejos, de 25 a 30 (la prueba usa un Chromium sin tarjeta
  gráfica; en un PC normal la diferencia es mayor).

**Tienda por secciones que cambia cada día (3-dic-2026).**

- **Secciones**, cada una en su recuadro (la barra para saltar de una a otra
  se quitó el 4-dic-2026: ahora cabe todo en una pantalla): **Ofertas del día** (la grande, destacada, y dos más), **En
  venta hoy** (seis objetos a su precio), **Cofres** e **Impulsos** (estas dos,
  lado a lado en el ordenador). Arriba, «⏳ Nueva tienda en 5 h 12 min»; cada
  sección lleva su propia cuenta atrás y, al llegar a cero, la tienda se
  renueva sola sin recargar.
- **No está todo a la venta a la vez**: cada día salen 3 ofertas (una épica o
  legendaria con un 30–40 % de descuento, una rara con un 20–30 % y un cofre
  de campaña o de comandante con un 25–35 %) y 6 objetos a su precio (dos
  especiales, uno especial o raro, dos raros y uno épico o legendario), sin repetir.
  Cambia **a las 00:00 de España** (23:00 UTC; a la 1:00 en verano) y es la
  misma para todos: sale de una semilla del día (`tiendaDelDia`,
  `src/tienda.js`; los huecos en `TIENDA_DIA`, `src/catalogo.js`). En un mes
  sale más del 80 % del catálogo. Los cofres y los impulsos se venden siempre.
- **Cada oferta se compra una vez** («✓ Comprada hoy») y solo su día. Con
  cuenta, **el servidor elige las mismas ofertas con el mismo precio**
  (`api/progreso.php`, `ofertas_del_dia`, con las reglas de
  `api/economia.json` → `tienda`): cobra el precio rebajado una sola vez por
  cuenta (la referencia es la propia oferta), rechaza la de ayer o la de
  mañana (con 2 min de margen al cambiar el día) y da el objeto o el cofre que
  toca. Lo que hoy no está en la tienda no se puede comprar (tampoco desde
  Perfil › Aspecto, que lo marca «📅 Otro día» y tiene el filtro «En tienda
  hoy»).
- Las fichas de oferta llevan la cinta «Oferta del día», el «−35 %», el precio
  de antes tachado y rayos que giran; la vista previa dice cuánto ahorras y
  enseña las probabilidades de los cofres. La tienda rápida de Progreso
  enseña lo de hoy con su cuenta atrás.
- Pruebas: `tests/tienda-dia.test.js` (cambio de día, 120 días sin repetir y
  con la rareza de cada hueco, compras, ofertas una vez y solo su día, y el
  servidor elige lo mismo que el navegador durante 400 días) y la de ofertas
  en `tests/api-progreso.test.js` (precio del servidor, una vez por cuenta,
  410 fuera de su día).

**Apertura de cofres nueva y sin «null» (3-dic-2026).**

- **El cofre cae** desde arriba con su sombra en el suelo, golpea con polvo y
  un temblor, y rebota. Luego **se carga**: tiembla cada vez más, la tapa da
  saltitos y por la rendija sale **la luz del color de lo mejor que trae**
  (verde especial, azul raro, morado épico, naranja legendario; dorado si
  es común o solo hay monedas), con chispas que suben y «Toca para abrir».
- **Revienta** con un destello, un temblor de pantalla, ondas, chispas y una
  lluvia de monedas que giran y caen (más cuantas más monedas). Las **cartas
  salen volando del cofre** de una en una, boca abajo con el dorso de su
  color, y **se dan la vuelta** con un brillo que las cruza. Las monedas
  cuentan desde 0. Si es **épico o legendario**: «¡ÉPICO!» / «¡LEGENDARIO!»
  en grande, confeti, fanfarria y la carta latiendo.
- Tocar durante la carga **lo abre ya**; tocar después, o «Saltar» o Escape,
  **enseña todo**. Con las animaciones apagadas (Ajustes o el sistema) se ve
  directamente el cofre abierto con los premios. Sonidos nuevos: golpe al
  caer, carga y fanfarria de rareza (`src/sonido.js`). Los efectos van en un
  lienzo a pantalla completa (`src/cofre-fx.js`) que solo se anima mientras
  hay algo moviéndose.
- **El «null» que salía a veces** al abrir un cofre era el hueco del botón
  «Equipar» cuando no había nada que equipar (el de suministros solo trae
  objeto un 15 % de las veces, y tampoco hay botón si el objeto estaba
  repetido): el navegador escribía «null» al lado de «Continuar». Arreglado,
  y revisadas el resto de pantallas (sin más casos).

**Partida pública en la portada, una cada minuto (3-dic-2026).**

- En el inicio, en el recuadro de la derecha de «Conquista el mundo», la
  **partida pública** que admite gente ahora, como un cartel: de fondo, el
  **relieve del mapa donde se va a jugar** a toda la tarjeta, limpio (sin
  países, rótulos ni flechas): Sudamérica, el Mediterráneo, Asia o el Mundo
  entero, nítido a la resolución de la pantalla. Abajo, sobre una sombra
  suave, «Únete a la siguiente partida», el **nombre del mapa** en grande con
  sus etiquetas (modalidad, reglas y naciones), los **jugadores dentro con su
  barra** («3/16») y, a la derecha, un **anillo grande con los segundos** que
  faltan («34s · Empieza en»). Arriba a la derecha, cuántos hay en línea.
- **Toda la tarjeta es el botón**: un clic o un toque en cualquier sitio te
  une (no hay botón a la vista). Con el ratón encima el mapa se acerca y se
  aviva y la flecha del aviso avanza. Con el teclado, «Unirse» está ahí y al
  llegar a él se marca la tarjeta.
- **Una cada minuto, de una en una.** Tienes ese minuto para entrar: el
  anillo de la cuenta atrás se vacía. A su hora empieza con los que hayan
  entrado (si no hay nadie más, contra la IA con las mismas reglas) y sale la
  siguiente con un fundido del mapa. Los últimos 5 s ya no se entra
  («Empezando… la siguiente, en nada»).
- Las modalidades se turnan: **Frente continental** (un continente u Oriente
  Medio, hasta 16; azul), **Relámpago** (una región: Mediterráneo, Caribe,
  Sudeste Asiático, Extremo Oriente o Asia del Sur, hasta 8; fuego) y
  **Guerra mundial** (el mundo, hasta 32; oro). Cada una recorre sus mapas
  barajados sin repetir hasta pasar por todos.
- **Reglas al azar** sin alargar la partida ni hacer las bombas más
  decisivas: perfil Clásico con 0–2 añadidos de entre tropas ×2, 10 minutos,
  oro inicial, oro ×2 sin bombas, sin bombas, sin alianzas, tregua de 1 minuto
  y sin buques. Victoria al 50 % de siempre. Sin rango.
- Dentro: «Estás dentro», el anillo se dora, salen las iniciales de quién
  hay, cómo va y «Salir». Fuera de «Jugar», una píldora dice en cuál estás y
  cuánto falta.
- En la tableta y el móvil la tarjeta baja bajo los botones como una franja
  inclinada con la línea dorada, con la misma disposición.
- Detalles en [Partidas públicas](#partidas-públicas).

**Entrar con Google y Apple (3-dic-2026).**

- En el diálogo de la cuenta, arriba de todo, **Continuar con Google** y
  **Continuar con Apple** (dos botones blancos en píldora, como piden sus
  normas), y debajo «o con tu correo». Salen solo en la web y solo los que
  tengan su identificador configurado (ver abajo): mientras no lo tengan, el
  diálogo queda como antes.
- Primera vez: si Google o Apple dan un **correo verificado** que ya tiene
  cuenta, se entra en esa cuenta y queda vinculada (la contraseña sigue
  valiendo). Si no, cuenta nueva sin contraseña, con el nombre del perfil de
  este dispositivo (nunca el nombre real de Google o Apple, que saldría en las
  tablas). Si Apple no da el correo, la cuenta se ve como «Nombre · Apple».
- Ajustes › Cuenta dice con qué entras («Entras con Google y correo y
  contraseña»). Una cuenta solo de Google o Apple se borra escribiendo BORRAR;
  si quiere también contraseña, la pide con «¿Olvidaste la contraseña?».
- Seguridad: el navegador recibe de Google o Apple un token firmado y lo
  manda a la API, que comprueba la firma con sus claves públicas, el emisor,
  que va dirigido a Trinchera, la caducidad y un **nonce de un solo uso** que
  antes ha dado el servidor. No hace falta ninguna clave secreta.
- Archivos: `api/identidad.php`, `api/proveedores.json`, `api/cuentas.php`
  (acciones `nonce` y `proveedor`), `src/acceso-externo.js`. Pruebas:
  `tests/api-identidad.test.js` (tokens firmados con claves propias: buenos,
  caducados, de otra web, con otra firma, `alg: none`, nonce repetido,
  vincular, sin correo, borrar) y `tests/acceso-externo.test.js`.

**Sonido sin cortes ni saturación, mejores efectos y barrido de fallos (3-dic-2026).**

- **Por qué se trababa el sonido**: cada efecto montaba decenas de osciladores
  en el hilo del juego, sin tope de voces; en una batalla grande se juntaban
  cientos, el audio se atascaba (chasquidos, cortes, retrasos) y varias
  explosiones a la vez saturaban. La música, nota a nota con medio segundo de
  margen, se cortaba con cualquier tirón del juego.
- **Motor nuevo** (`src/sonido.js`): cada efecto se «hornea» la primera vez
  (se renderiza aparte, fuera del hilo del juego) y luego es una sola fuente;
  los de la partida se hornean al empezarla, por tandas y sin prisa (18 MB
  como mucho; se sueltan los menos usados). **Tope de 22 voces** y pocas del
  mismo efecto: si falta sitio se apaga suave la más vieja de lo menos
  importante, y fanfarrias y avisos nunca quedan tapados por la batalla de
  fondo. Al final, compresión suave, **limitador y recorte redondo**: nunca
  satura. El audio se recupera solo al volver a la pestaña o tras una llamada
  en el iPhone, y en el móvil usa un búfer algo mayor para no chasquear.
- **Música** (`src/musica.js`): cada compás se renderiza aparte unos segundos
  antes de sonar (izquierda, derecha y eco), así un tirón no deja huecos. Al
  cambiar de ambiente se rehacen solo los compases que aún no han empezado
  (la guerra entra con gong en el compás siguiente). Instrumentos colocados en
  estéreo y entrada sin chasquido.
- **Calidad**: eco de sala de piedra en estéreo, compartido por música y
  efectos (primeras reflexiones distintas en cada oído y cola que se
  oscurece). Lo que pasa en el mapa suena por su lado de la pantalla; lo
  lejano, más flojo, apagado y con más eco. Los efectos de batalla tienen 2-3
  versiones y un poco de tono al azar, para que repetidos no suenen idénticos.
  Efectos rehechos con capas: misil (encendido, motor y silbido), explosiones
  (chasquido, golpe, retumbo y cascotes), interceptación, cañonazo con eco
  sobre el agua, monedas con timbre de metal…
- **Fallos visuales arreglados**: barra superior que cabe en cualquier móvil
  (hasta 320 px); tarjeta de objetivo y clasificación opacas en el móvil; los
  carteles de puntos de interés y lugares ya no tapan los nombres de los
  países ni se pisan entre sí (si no caben a un lado, prueban el otro; si
  tampoco, no se dibujan); el tesoro decía «Oro al momento al momento» (ahora
  «Oro extra»); la clasificación ya no baila cuando dos países van empatados;
  las tiras que se deslizan de lado (pestañas del perfil, de la tienda, de
  Ajustes, el camino de recompensas) se funden en el borde para que se vea que
  hay más, y la pestaña tocada se pone entera a la vista (`src/tiras.js`).
- **Rendimiento**: medido antes y después con `lag-final` (final de partida,
  vista de todo el mundo y de cerca): los mismos fps.
- Pruebas: `tests/sonido.test.js` (cada efecto suena sin números rotos ni
  rampas inválidas y acaba en menos de 9 s; el recorte final no pasa de 1;
  cambios de ambiente de la música; tope de voces). `revisar-hud`: 0 solapes.

**Estandartes pintados, cofres y colección por rareza (3-dic-2026).**

- **28 estandartes pintados** (`src/arte-estandartes.js`): escenas medievales y
  bélicas hechas con lienzo, sin imágenes (castillos, armadas, ejércitos con
  estandartes, asedios con torres, muro de escudos, carga de caballería,
  dragón, fénix, manada de lobos, corona de hierro, orden de caballeros…).
  `src/estandartes.js` pinta cada escena una sola vez en un rato libre (2–6 ms),
  la guarda como imagen y la pone en la clase `.est-<id>` de siempre: vale para
  tu tarjeta, la chapa de la cabecera, el competitivo, la presentación en
  línea, los amigos, la colección y la tienda. Mientras se pinta se ve el
  degradado de antes.
- **Tienda y cofres**: de común a legendario (300 a 1200 monedas). Cinco
  estandartes **solo salen en cofres** (Torres de asedio, Manada del norte,
  Carga de caballería, Dragón de guerra y Fénix):
  la tienda los enseña con «🎁 Solo en cofres» y dice en qué cofres salen,
  pero no se pueden comprar. El servidor ya los acepta al reclamar un cofre
  (`api/economia.json`, `objetos`) y no les da precio.
- **Colección por rareza** (Perfil › Aspecto): cartas grandes agrupadas de
  común a legendario, con una cabecera por rareza («tienes 2/3», ✔ si está
  completa), la cinta de la rareza, su brillo (épico y legendario con un
  destello que cruza la carta) y el estado: ✔ equipado, Tuyo, 🪙 precio,
  🔒 cómo se gana o 🎁 sale en cofres. Estandartes y patrones van a lo ancho;
  en el móvil, dos por fila.
- Pruebas: `tests/estandartes.test.js` (escena para cada estandarte, pintado
  sin números rotos, solo-cofre fuera de la tienda y dentro de los cofres).

**Escudos, marcos, skins y personalización renovados (2-dic-2026).**

- **Escudos nuevos** (`src/arte-emblemas.js`): las 9 formas y los 27 símbolos
  se dibujan de nuevo con borde de metal (oro, plata, bronce o hierro según el
  color del símbolo), campo con rayos y sombra interior, símbolo en relieve
  (degradado, contorno, sombra y filos de luz) y brillo. Por debajo de 30 px el
  símbolo crece y el borde adelgaza para que se lea. Se pintan una vez y se
  guardan (`icons.js`, caché con tope de memoria).
- **12 marcos ornamentados** al estilo de las insignias del competitivo
  (bronce con remaches, plata, oro con alas y estrellas, laurel, gemas,
  hielo, llamas, corona y diamante), con un fondo oscuro detrás del escudo.
  `drawEmblemFramed` encaja escudo y marco en la misma caja en todas partes.
- **Perfil › Aspecto más sencillo**: 5 pestañas (Escudo, Marco, Tarjeta, En el
  mapa, Emojis) con una frase que dice dónde se ve cada cosa. A la izquierda,
  tu escudo con su marco a lo grande y «lo que llevas» (toca una ficha para
  cambiarla). El escudo se hace en 5 pasos: escudos listos (un toque),
  forma, símbolo, colores heráldicos (cada uno pintado sobre tu escudo; los
  colores propios, plegados) y bandera (opcional, plegada). Cartas grandes
  con su estado: ✔ Equipado, 🪙 precio o 🔒 cómo se gana. En el móvil, la
  vista se queda arriba y compacta. Al arrastrar un color propio solo se
  repinta la vista grande (7 ms en vez de 150 ms).
- **Skins con material propio**: edificios de piedra (sillares y remaches),
  bronce martillado, mármol con vetas, obsidiana tallada con destellos, oro
  imperial con corona de laurel y lazo, y sello arcano con anillo de runas;
  todos con bisel, sombra y pictograma en relieve. Barcos con tablones,
  remaches, proa rompehielos, banderín corsario, mascarón de oro o quilla
  espectral. Bombas con manchas de camuflaje, rayo, vetas de plasma y brillo
  del cilindro. Son solo aspecto: no cambian nada de la partida.

**Competitivo más vistoso, plegable y pensado para el móvil (2-dic-2026).**

- **Tu rango, arriba y a lo grande**: la insignia con un estallido de luz al
  entrar (halo, onda y el nombre de la liga con brillo metálico), los PL que
  cuentan desde 0 y la barra que se llena con `transform` (la anima el
  compositor). Debajo, fichas con tus victorias, derrotas, porcentaje, racha
  («🔥 3 seguidas») y escudo.
- **Todo plegado y ampliable**: Ligas, Esta temporada, Tus partidas, Mejores,
  Recompensas y Cómo funcionan los PL son apartados que se abren con su
  cabecera (`<h2><button aria-expanded>`; el cuerpo plegado es `inert`). Cada
  cabecera, cerrada, ya resume lo importante en una línea y una vista previa:
  - Ligas: los ocho escalones con el tuyo latiendo y los PL que te faltan.
  - Esta temporada: victorias, porcentaje, racha y la curva de tus PL.
  - Tus partidas: la última (puesto, PL, hace cuánto) y las cinco últimas en
    color.
  - Mejores: tu puesto o quién lidera, con las insignias del podio.
  - Recompensas: las monedas que te llevas ahora mismo.
  - Cómo funcionan los PL: lo que ganas si ganas y lo que pierdes si quedas
    el último.
  El contenido de un apartado solo se dibuja al abrirlo, y los que dejas
  abiertos se recuerdan (`trinchera.cpAbiertos`).
- **Presumir**: botón junto a tu rango que dibuja tu tarjeta de rango en una
  imagen de 1080×1350 (`src/presumir.js`): la insignia grande con la luz de tu
  liga, la liga y los PL con su barra, tu emblema y tu nombre en su color, tu
  título y nivel, y cuatro cifras de la temporada. En el móvil se comparte
  directamente (WhatsApp, Instagram…) con `navigator.share`; donde no se
  puede, «Guardar imagen».
- **Móvil**: tu ficha pasa a ser una píldora (emblema, nombre, título y
  nivel) y los huecos de la escuadra, fichas de una línea, así que la
  insignia, la liga, los PL y «Buscar partida» caben sin desplazarse. Las
  cabeceras de los apartados ponen la vista previa bajo el resumen.

**Depuración: rendimiento y limpieza (2-dic-2026).**

- **HUD sin `:has()`**: diez reglas del HUD miraban con `:has()` dentro de
  `#hud` y de `body` (clasificación ampliada o plegada, ayuntamiento abierto,
  bonos, aviso, ficha fija, reserva visible). Con ellas, cada cifra que cambia
  en el HUD (oro, tropas… en cada fotograma) hacía que el navegador volviera a
  comprobarlas y recalculara columnas, avisos y minimapa. Ahora son clases de
  `#hud` (`h-lb-ampliada`, `h-banco`…) que pone un observador de solo esos
  elementos (`watchHudFlags`, `src/ui.js`), con la misma especificidad.
  Recálculo de estilos en el móvil emulado (CPU ×4): de 817 a ~260–390 ms
  cada 6 s.
- **Barras con `transform`**: la de tropas, la de obras del ayuntamiento y la
  de la reserva se llenan con `scaleX` (las anima el compositor) y no con
  `width`, que obligaba a rehacer el diseño en cada fotograma. El brillo de la
  barra de tropas se desplaza con `transform` y no con `background-position`.
- **Cifras del panel después del mapa** y sin escribir lo que no cambia
  (coste de los edificios, flecha que señala tu país): menos escrituras en la
  página a mitad de fotograma.
- Resultado en el móvil emulado (Pixel 7, CPU ×4, primeros segundos de
  partida): de 51–53 ms a ~46 ms de trabajo por fotograma en el hilo
  principal; en 12 s, 253 fotogramas en vez de 220–232.
- **Perfilado completo** (`herramientas/perfilado.cjs`, misma máquina, antes
  `ab83a8b` y después; `docs/rendimiento-perfil.md`):
  - Ordenador: partida avanzada de 46 a 58 fps (p95 del fotograma de 33,4 a
    16,8 ms, sin tareas largas); primeros segundos de 31 a 36–39 fps (tareas
    largas de 16 a 1–7).
  - Móvil emulado: primeros segundos de 18 a 18–22 fps y partida avanzada de
    20 a 17–28 fps según la pasada (el estado de la partida cambia de una a
    otra); en la mejor, tareas largas de 149 a 63 y de 117 a 49, y p95 de
    83 a 67 ms.
  - Memoria: sin cambios (~163 MB de montón tras recoger basura; casi todo es
    el mapa del mundo precargado para el menú).
- **Zona del ayuntamiento** (`_computeCapitalZone`, el 10 % de la simulación):
  se recalculaba cada 20 turnos aunque no hubiera cambiado nada. Ahora solo si
  cambió de dueño alguna casilla de su ventana que era o pasa a ser del dueño
  de la capital (`_touchZone` en `setOwner`), o sus radios, su dueño o su
  sitio. Mismo resultado (comprobado en 14 049 recálculos de una partida del
  mundo de 6 minutos: 0 diferencias) con un 55 % menos de recálculos; el
  dibujo de la muralla, que se rehacía con cada recálculo, también se rehace
  menos.
- **Limpieza**: 109 reglas CSS muertas fuera (y 12 recortadas: 609 → 599 kB),
  funciones sin uso (`carteraRemota`, `medalCategory`, `deslizar`,
  `placementScore`, `RANK_ART_IDS`), `docs/logo-propuestas.png` (logo
  descartado) y tres copias de trabajo de agentes ya fusionadas (24 MB).

**Emblemas de rango, Challenger, animación de PL y «Rendirse» (2-dic-2026).**

- **Ocho ligas con los emblemas del autor**: Hierro, Bronce, Plata, Oro,
  Platino, Diamante (con divisiones IV–I de 100 PL), Maestro (desde 2400 PL) y
  **Challenger** (desde 2800 PL, sin techo). Gran Maestro y Leyenda pasan a ser
  Challenger; los PL no cambian, así que no hace falta migrar nada.
  - Las ocho imágenes se recortaron de la hoja original (fondo quitado) y van
    en un solo sprite WebP dentro de `src/arte-rangos.js` (`RANK_SPRITE`,
    casillas de 208 px), que se carga una vez y sin peticiones.
  - `drawBadge` (`src/rangos.js`) las anima: respiran con un halo del color de
    la liga, flotan un poco, les pasa un brillo cada pocos segundos y, desde
    Oro, sueltan chispas. La cinta con la división va debajo. Respeta «menos
    movimiento» y solo se anima mientras se ve (a ~30 fps).
  - Se ven en Competitivo, la escalera de ligas, la cabecera, las salas y la
    presentación de la partida.
- **Animación de PL y rango al acabar una clasificatoria** (`src/rango-fin.js`):
  la insignia viva aparece, los PL cuentan con un punteo y la barra se llena o
  se vacía con el color de la liga.
  - Si **subes**, destello, rayos que giran y fanfarria; si **bajas**, la
    insignia tiembla, se apaga y suena un cuerno que cae.
  - En colocación se enciende la partida jugada (5 puntos) y, al acabarla, se
    descubre tu liga.
  - La nota dice el puesto («Puesto 12.º de 91 (te retiraste)»), el escudo y
    si subes o bajas.
- **Rendirse**: botón con bandera blanca en la barra de arriba de la partida y
  «🏳️ Rendirse» en el menú de partida (no sale en el despliegue ni en el
  cooperativo, donde la nación es de los dos).
  - Es una orden de la partida (`surrender`), así que vale igual en línea: tu
    nación se retira al momento, su tierra queda libre y **nadie se lleva
    botín**.
  - **Sin castigo aparte**: cuenta el puesto en que te retiras, como si te
    eliminaran en ese momento (detrás de todas las naciones que siguen en pie y
    delante de las ya eliminadas; `withdrawPlace` en `src/resumen.js`). Así no
    se puede rendirse yendo segundo por casillas para quedar segundo.
  - Igual al **salir** a media clasificatoria, y si **cierras la página**: el
    puesto de retirada se guarda cada 15 s y al ocultar la pestaña, y al volver
    se aplica ese.
  - El diálogo dice el puesto antes de confirmar («Tu nación se retira ahora
    (34.º de 91)»).

**Logo de calidad, iconos de los grupos y ayuntamiento desde el principio (2-dic-2026).**

- **Logotipo rehecho** (`node herramientas/logo.cjs`, que escribe los tres
  SVG y los copia en `index.html`):
  - **Emblema** (`img/logo.svg`, 128×128): escudo con borde de oro en relieve
    y campo azul; dentro, una torre de piedra con la bandera roja sobre los
    sacos terreros de la trinchera; detrás, dos espadas cruzadas; encima, una
    estrella.
  - **Rótulo** «TRINCHERA» (`img/logo-letras.svg`): las letras de Cinzel 900
    (Google Fonts, OFL) pasadas a trazos y en arco, con sombra, filo oscuro,
    canto de bronce, cara de oro con bisel y brillo. Antes era texto con la
    fuente y un degradado: ahora se ve igual en todos los navegadores y sin
    esperar a la fuente (sale ya en la pantalla de carga estática).
  - **Escudo solo** (`img/logo-mini.svg`), sin espadas ni estrella: el favicon.
  - Se usan con `<symbol id="logo-trinchera">` y `<symbol id="logo-letras">`
    en el arranque, la cabecera, las salas, la carga, la cuenta y la barra del
    HUD; la bandera de la portada lleva el escudo nuevo (`src/ilustraciones.js`)
    y los iconos de la app se regeneran con `node herramientas/iconos.cjs`.
    `tests/logo.test.js` comprueba que los símbolos coinciden con los SVG.
- **Iconos de Economía, Defensa y Ataque** (`src/arte-grupos.js`), con el
  mismo estilo pintado que el castillo del ayuntamiento: monedas y un saco
  de oro; muralla con sacos terreros; cañón con su bala. El candado de lo
  bloqueado, también dibujado («Nv 2» en una pastilla dorada).
- **El ayuntamiento sale donde empiezas**: al elegir sitio en el despliegue
  ves tu castillo en esa casilla («✓ Tu ayuntamiento irá aquí») y se funda
  ahí al empezar; luego lo puedes mover como siempre.

**Rendimiento medido, web instalable y atajos (2-dic-2026).** Sexta fase del
plan:

- **Telemetría de rendimiento** (`src/telemetria.js`, `api/telemetria.php`),
  dentro de las estadísticas anónimas de siempre (mismo ajuste, «No
  rastrear» respetado, solo recuentos por día y tramo): en los minutos 1, 5,
  10 y 15 de cada partida, los fps (mediana de los últimos segundos), el
  fotograma lento (p95, ms) y los ms por turno de la simulación, cada uno con
  el valor `dispositivo.papel.tramo` (`movil|tableta|pc`,
  `ia|anf|inv`): así se ve si el lag es del móvil, del anfitrión o de la
  partida a partir de cierto minuto. Y los humanos de cada sala. Se ven en la
  página del dueño (`panel.html`).
- **Web instalable (PWA):** manifiesto con el logo
  (`manifest.webmanifest`) y trabajador de servicio (`sw.js`, de la plantilla
  `herramientas/sw.js`): la página va primero por la red (llegan las
  versiones nuevas) y sin conexión sale la guardada; mapas, miniaturas e
  iconos (con huella) se guardan para siempre; la API y la web de prueba no
  se tocan; cada compilación nueva borra las cachés viejas. La segunda visita
  carga al momento y contra la IA se juega sin internet (comprobado: sin
  conexión, el menú en 2 s y la partida rápida). «Instalar Trinchera» en
  Ajustes › Más cuando el navegador lo ofrece; en el iPhone y el iPad, cómo
  hacerlo a mano. Solo en la web empaquetada (no en el fichero único ni en
  el enlace de Claude).
- **Atajos de teclado:** la tecla `?` (o Ajustes › Más › Ver atajos) abre la
  lista de los que ya había: cámara, fuerza de ataque, clic mantenido,
  edificios (sacados de su tabla), reserva e interfaz.

**Logo y muralla nuevos (2-dic-2026).** Quinta fase del plan:

- **Logotipo nuevo** (de tres propuestas, la A; después se rehízo con más
  calidad, ver arriba): escudo heráldico con borde de metal dorado en relieve, campo azul
  acero, bandera roja ondeando y una trinchera de sacos terreros; el rótulo
  «TRINCHERA», en letras de metal con filo oscuro. Una sola fuente,
  `img/logo.svg`, que `index.html` copia como `<symbol id="logo-trinchera">`
  y usan todos los logos (arranque, cabecera, carga, salas, cuenta y la marca
  del HUD, que antes era otro dibujo); `tests/logo.test.js` comprueba que
  coinciden. Con él, favicon SVG, icono de Apple y los iconos de la web
  instalable (`node herramientas/iconos.cjs` → `img/icono-*.png`; en la web
  van con su huella en el nombre, como los mapas).
- **Muralla del ayuntamiento en vector** (`src/muralla.js`; antes, un anillo
  de casillas con almenas en damero y un borde naranja discontinuo que
  parecía otra frontera): el contorno de la zona amurallada se saca una vez
  por zona (aristas encadenadas y suavizadas) y se dibuja a resolución de
  pantalla con sombra, muro, almenas por fuera, torres repartidas y una
  puerta, del material de su nivel: empalizada de troncos (0-2), piedra
  (3-5), piedra con torres altas (6-8) y remates dorados con estandartes del
  dueño (9-12). Junto al mar no hay muro (la costa hace de borde). Más
  gruesa cuanto más banco; apagada si está vacío. En caché por zona y por
  escalón de zoom: cada fotograma solo se copia. Las afueras quedan con un
  tinte suave.
- **El emblema del mapa es el castillo** del panel del ayuntamiento, con la
  bandera del color de su dueño sobre una peana de ese color (la tuya, con
  filo blanco); el icono «Capital de…» solo sale si el ayuntamiento cayó.

**Interfaz en partida y ayuntamiento automático (2-dic-2026, `doc-2.10`).**
Cuarta fase del plan:

- **El ayuntamiento se funda solo** al empezar la conquista, donde te
  desplegaste, como ya hacía la IA (si justo ahí no cabe, en la casilla libre
  más cercana al centro de tu territorio). Si prefieres otro sitio, «Mover» en
  su panel: la primera mudanza no espera; después, 3 minutos entre una y otra.
  Igual para todos en línea. El objetivo «Funda tu ayuntamiento» desaparece y
  la partida guiada empieza por «Llega al 1 % del mundo».
- **Tu país, un solo rótulo** (C1): nombre, tropas y «TÚ» juntos; el emblema
  de la capital ya no lo tapa.
- **Cámara que acompaña** (C3) los primeros minutos, alejándose según crece
  tu país, hasta que la mueves tú (Ajustes › Controles › Cámara automática).
  El mapa ya no se escapa de la pantalla al arrastrar.
- **Avisos que importan** (C4): lo que pasa entre otros (alianzas, traiciones,
  eliminaciones) solo sale en pantalla si toca a ti, a tus aliados, a tus
  vecinos o a los tres primeros; el resto, en la campana.
- **Nada se pisa en el móvil ni en la tableta** (C5). En vertical, abajo hay
  una pila: el pie, el ayuntamiento, el cartel del dominio, el aviso central
  o la ficha del edificio, la pista y los avisos (que antes tapaban el
  objetivo y los combates). En horizontal y en la tableta, el ayuntamiento a
  la izquierda y el pie a su derecha. `herramientas/revisar-hud.cjs` lo
  comprueba en 7 pantallas (Pixel 7 en vertical y horizontal, iPhone SE en
  vertical y horizontal, iPad, 1366×768 y 1920×1080) y 6 momentos de la
  partida, con capturas; hoy, 0 solapes (`docs/revisar-hud.md`).
- **Barra de edificios** (C6): lo disponible primero; lo que el ayuntamiento
  aún no desbloquea, en una sola ficha por grupo («🔒 Nv 2 · puerto +1»).
- **Seguir atacando** (C7): «＋» junto a tus tropas en cada tarjeta de combate
  manda otro envío con tu %; mantenido, uno cada 0,5 s. En el ordenador,
  mantener el clic sobre el objetivo hace lo mismo. Es una orden normal
  (`reinforce`): vale en línea.
- **Fallos:** el puesto ya no sale «91.º / 90» (mismo total que el informe
  final y nada durante el despliegue); la ficha de tu capital, en dos líneas;
  sin huecos de «Invitar» en la cola contra la IA; «Conectado» en vez de
  «varios servidores a la vez».

**Ayuntamiento y botín (2-dic-2026, `doc-2.9`).** Tercera fase del plan:

- **Ciudad y puesto defensivo desde el principio** (nivel 0 del ayuntamiento;
  antes, a nivel 1). El resto de desbloqueos no cambia (puerto y buque al 2,
  fábrica al 4…).
- **Menos botín al eliminar:** quien elimina a alguien se queda con el 60 % de
  su oro (`CONFIG.lootShare`; antes, todo). **Las colonias ya no atesoran:**
  como mucho 40 de oro por superficie de RES 2 del mayor tamaño que tuvieron
  (`CONFIG.colonyGoldPerArea`); caen con una mediana de 56k (antes 143k).
- **El botín, antes de atacar:** en la ficha del ataque («💰 Botín si la
  eliminas: ~240k»), en la pista del móvil y en la ficha de la nación.
- **Medido** (`herramientas/duracion.js`, 14 partidas, que ahora también
  desglosa el botín): mediana de fin 13:01, igual que antes. Del oro del
  «jugador», un 62 % sigue viniendo del botín: un 10 % de eliminar a otros y un
  50 % de **tomar ayuntamientos** (250k fijos más el 20 % del oro del dueño).
  Bajar esos 250k a 80k dejaba el botín en el 46 %, pero alargaba la partida a
  16:17 (ese oro es lo que hace despegar al líder), así que se deja como estaba.

**Final con aviso, objetivos y partida guiada (2-dic-2026, `doc-2.8`).**
Segunda fase del plan de depuración:

- **Final con aviso.** Llegar al 50 % ya no gana en el acto: hay que
  aguantarlo **30 s** (`CONFIG.dominionHoldTicks`). Todos lo ven: un cartel
  arriba («Italia tiene el 50 % del mundo · 23 s», rojo y latiendo en los
  10 últimos; dorado si eres tú; en el móvil, abajo), la cuenta en la
  clasificación, un aviso al empezar y un tambor por segundo al final. Si baja
  del 50 %, se cancela (y si vuelve, empieza de cero). Avisos previos al 35 % y
  al 45 % (una vez por nación). Los bots se vuelcan contra quien lo tiene o
  está a punto (aunque tengan otras guerras y con menos ventaja). El último en
  pie y la alianza siguen ganando en el acto. Para que la partida no se
  alargue, las guerras van más deprisa en la segunda mitad (el presupuesto
  contra países sube de ×1 a ×1,35 entre los minutos 6 y 10; la primera mitad,
  igual). Medido con `herramientas/duracion.js` (14 partidas del mundo):
  mediana de fin **13:00** (de 11:48 a 15:18), antes 13:48 sin aviso. La
  herramienta admite `--pvp` para probar otro ritmo de guerra sin tocar el
  código. El logro «Guerra relámpago» pasa a menos de 13 min. Arreglado:
  la telemetría leía `game.endReason` (no existe) y nunca anotaba «tiempo».
- **Objetivos (A6).** Una tarjeta 🎯 bajo la clasificación con el siguiente
  objetivo, su pista y su avance: funda el ayuntamiento, llega al 1 %,
  conquista una colonia, construye una ciudad, sube el ayuntamiento al nivel 2,
  entra en el top 10, elimina una nación, llega al 10 %, entra en el top 3 y
  gana. Se tacha sola al cumplirlo (con su sonido) y pasa a la siguiente; los ya
  cumplidos se saltan. Solo lee la partida (`src/objetivos.js`), así que vale
  también en línea. Se puede cerrar (×) o apagar en Ajustes → Partida. En el
  móvil, una línea bajo el puesto (tocándola, la pista).
- **Partida guiada (A5), en lugar del tutorial de 13 pasos.** Una partida de
  verdad, sin pausas: el Mediterráneo con 14 naciones fáciles y 30 colonias,
  y cinco objetivos fijos («Paso 2 de 5»: ayuntamiento, colonia, ciudad,
  eliminar una nación y ganar) con un mensaje corto en cada paso. La primera
  vez sale en el inicio «¿Nuevo aquí? Juega tu primera partida guiada»; el
  botón Tutorial y Ajustes la lanzan. Al acabarla (o al cumplir sus pasos), el
  logro Recluta. Se borran `src/tutorial.js`, su HTML y sus estilos.
- Quien elimina a alguien lo apunta aparte (`stats.colonies`, `stats.nations`).

**Web rápida y camino corto hasta jugar (2-dic-2026, `doc-2.7`).** Primera
fase del plan de depuración (móvil y PC):

- **Duración de antes.** Con la expansión orgánica la partida contra la IA se
  había alargado. El relleno de tierra libre recupera su ritmo a mitad de
  partida: `growPace` sube de 0,8 a 1 entre los 90 y los 150 s tras el
  despliegue (`growPaceRampFrom`/`growPaceRampTo`; la apertura no cambia).
  Herramienta nueva `herramientas/duracion.js`: juega partidas completas sin
  pantalla (el mundo, 90 naciones, sus colonias) y escribe `docs/duracion.md`.
  Con 14 semillas, mediana de 13:48 (antes de doc-2.6, 13:34).
- **La web publica el paquete.** Hostinger sirve el juego empaquetado desde el
  propio repositorio (`web/` y `prueba/`, ver «Publicarlo en la web»), no los
  ~90 módulos sueltos.
- **Cada mapa en su archivo.** El menú ya no baja los 7 MB de todos los mapas:
  arranca con el del mundo (~620 KB comprimido) y cada uno de los demás se baja
  al elegirlo o al jugarlo. Las miniaturas del menú vienen ya hechas
  (`mini-<id>-<huella>.png`, 25-90 KB cada una) y se piden solo cuando se ven.
- **Arranque sin esperas.** Un consejo y la barra salen en el HTML antes de que
  llegue el código; el menú ya no espera a la cuenta (se sincroniza por
  detrás), al mapa del mundo ni a pintar su relieve (se prepara en un rato
  libre), ni a «Toca para entrar» (la música empieza con el primer toque).
  En local, el menú sale a los ~2 s (antes ~6).
- **Directo a elegir sitio.** Contra la IA ya no hay presentación (la
  clasificatoria la deja, 3 s; las salas en línea también, 3 s). Mientras
  eliges sitio el HUD queda limpio: sin edificios, ataque, ayuntamiento ni
  clasificación, y los lugares del mapa, solo con su icono pequeño.
- **Un solo nombre.** Quien no tiene nombre recibe uno al azar («Comandante
  Robles») que se usa igual en la cabecera, en la partida y en línea (adiós a
  «Sin nombre», «Mi nación» y «Recluta 1234»); antes de la primera partida se
  ofrece cambiarlo, una sola vez. El botón «Mi nación» pasa a «Ir a mi país».

**Píxeles, expansión orgánica y mapas nuevos (2-dic-2026, `doc-2.6`).** Tres
cambios que se ven nada más empezar:

- **Expansión orgánica.** Los países ya no crecen como discos ni dejan
  fronteras rectas. El frente avanza desde la frontera que haya (no desde el
  centro del país): a cada casilla le toca cuando le tocó a la vecina por la
  que se llega más un «paso» que depende del azar (por grumos de un par de
  casillas: el borde sale a bocados, no a pelos), de la zona (lóbulos propios
  de cada nación) y del suelo (la roca y la nieve frenan: el país rodea las
  cordilleras antes de entrar). En diagonal se avanza igual que en recto (una
  casilla con dos vecinas propias llega tras √2 pasos, no 2: sin rombos) y
  los entrantes se cierran solos. Cada jugador **recuerda su frente** entre
  un ataque y el siguiente (`Player.fronts`), así que la forma no depende de
  en cuántos envíos se conquiste. Vale también contra otros países: las
  guerras ya no dejan diagonales rectas. El ritmo de la partida es el mismo
  (un frente irregular tiene más casillas y el presupuesto va por casilla del
  frente: `growPace` lo compensa; medido en el mundo con 90 naciones y 300
  colonias, la ocupación a los 30, 60 y 90 s y las eliminaciones a los 5 y
  9 min quedan como antes). Parámetros en `CONFIG.grow*` (`src/config.js`).
- **Territorio en píxel puro.** Un píxel por casilla, sin suavizar: la casilla
  del borde, entera, en el tono oscuro de la nación (blanca la tuya, verde la
  de tus aliados) y la de justo detrás a medio camino; el relleno, más vivo y
  casi opaco (78 %; las colonias, 66 % y con algo más de color para que no se
  confundan con el terreno). Desaparece la capa «fina» de un cuarto de
  casilla con bandas y mosaico (y su memoria): cada casilla es un cuadrado
  nítido a cualquier zoom.
- **Mapas rehechos.** El relieve sale ahora de ETOPO1 de NOAA (1 minuto de
  arco; antes ETOPO5, 5 minutos), promediado por casilla, con una muestra cada
  2 casillas en el mundo y cada 3 en los regionales (antes cada 4). Los mapas
  regionales usan las costas de Natural Earth a 1:10 M (el mundo sigue con
  1:50 M). El terreno se pinta casilla a casilla: el color de cada suelo cambia
  con la altura, el relieve se sombrea de verdad (se ven los Alpes, el Atlas o
  los Andes donde están), hacia los polos las montañas son roca y hielo
  (Groenlandia es blanca), los arenales están en las cuencas de los desiertos
  y no en manchas al azar, la orilla es una casilla más oscura en vez de una
  línea negra y **el mar lleva su fondo real** (plataformas claras, fosas
  oscuras). El suelo de la simulación sale del mismo dato, así que sigue
  valiendo «lo que ves es lo que pagas»; el reparto de suelos del mundo casi
  no cambia (hierba 40 %, tierra 41 %, roca 12 %, nieve 7 %).

**Auditoría de desarrollo (14-nov-2026, DEV01–DEV10).** Repetición fiel de
partidas («Repetir partida» con la misma configuración o el mismo escenario),
tutorial legible durante el despliegue (con pausa y «Empezar ya»), salidas
informadas (la zona inicial de verdad y por qué se recorta, «Elegir por mí» y
«Empezar partida» en solitario), previsión de cada orden (envío, reserva,
defensa y riesgo), informe de partida interrumpida y revancha en la misma sala,
cifras y textos coherentes entre HUD, informe e historial, información para
invertir (amortización, tropas disponibles/en ataques/en el banco, qué cambia
al terminar una obra) con `herramientas/aperturas.js` → `docs/aperturas.md`,
inicio móvil con las tres entradas a la vista y configurador común con
borrador del anfitrión, salas de hasta 32 humanos (`herramientas/carga-salas.js`
→ `docs/carga-salas.md`) y rangos separados contra la IA y en línea.

## Plan de pulido del núcleo (29/11/2026)

Lo hecho del documento «Trinchera: pulido del núcleo jugable», por prioridad
(detalle en cada apartado de este README):

- **P0-01 Reserva del ayuntamiento:** ficha única con cantidad, vista previa y
  resultado real; motor como única fuente (`bankStatus`, `bankPreview`); órdenes
  con cantidad y número (una sola vez); pruebas B01–B07 (`tests/reserva.test.js`)
  y B08 en el navegador.
- **P0-02 Economía:** pruebas E01–E05 con la cuenta del oro
  (`docs/economia-apertura.md`); sin renta oculta. El oro por minuto
  (clasificación «Economía», victoria económica) contaba sin el territorio ni la
  pesca: corregido (+3-4 %). Observación sin tocar: en una partida de 90
  naciones la victoria económica se alcanza hacia el minuto 5, sobre todo por
  botín.
- **P0-03 Red:** 10 cortes por escenario (`tests/reconexion.test.js`); mudar
  el ayuntamiento y activar lugares se perdían en línea (arreglado; protocolo
  4); la huella incluye oro, reserva y edificios. Límite que queda: recargar
  la página en una partida en línea no recupera el asiento (los turnos se
  guardan 5 minutos, sin instantánea del estado).
- **P1-01 Contraseña:** recuperación por correo (ver «Cuentas»).
- **P1-02/03:** consejos sin el fallo «fuerte34» (registro propio, prueba);
  inicio con una acción principal («Jugar rápido») y tres accesos
  (Competitivo, Multijugador, Crear partida); un solo «Historial» (el del
  perfil); Tienda ↔ Aspecto enlazados; tutorial con la reserva.
- **P1-04/P2:** zonas táctiles de ~44 px y matriz de gestos comprobada;
  contraste ≥ 4,5:1 medido, movimiento reducido y foco visible; «Borrar los
  datos de este dispositivo» (distinto de cerrar sesión y de borrar la
  cuenta); perfilado (`docs/rendimiento-perfil.md`; CLS del móvil de 0,28 a
  0,074); estadísticas anónimas agregadas con su ajuste.

## Pantallas

**Al abrir el juego**, una pantalla de carga (ya en el HTML, se ve desde el
primer pintado) cubre todo mientras se preparan las fuentes, las banderas, el
mapa del mundo, su terreno, la cuenta y el menú. Con estilo de juego móvil
(propio): fondo con el horizonte, el frente que avanza y brasas que suben;
**el logo grande**, que entra con un rebote y flota, con **rayos dorados que
giran** detrás y el lema en una pastilla; abajo, una **tarjeta gruesa con el
consejo** (pestaña dorada «Consejo» y consejos que van rotando con sus
puntos), el texto del paso y una **barra gruesa** (pista hundida y relleno
dorado con rayas que avanzan) con el porcentaje dentro. Sin filas de iconos ni
mapa con banderas (además, el arranque ya no pinta esa vista previa: menos
trabajo en el móvil). Todo se anima con `transform` y `opacity` (en la tarjeta
gráfica, y el relleno de la barra se desplaza en vez de estirarse, para que las
rayas no se deformen), así que no se para aunque un paso ocupe el hilo
principal. Al terminar, «Listo»,
y la pantalla se abre como **dos puertas** (arriba y abajo) que dejan ver el
menú, que entra escalonado: cabecera, pestañas y tarjetas. Dura lo justo
(medio segundo como mínimo: el menú no espera a la cuenta, al mapa del mundo
ni a pintar su relieve, que se preparan después) y, con movimiento reducido,
sin animaciones. Lo que salía al abrir (un reto `?reto`, una
clasificatoria que quedó a medias) espera a que acabe.

El menú va fluido también en móviles. Medido con Playwright en un Pixel 7 con
la CPU ×4 (15 cambios de pestaña y de página seguidos), los
fotogramas lentos al navegar bajaron de 51–66 a ~23 y las tareas largas a la
mitad; en el ordenador, de 541 a 74 ms. Lo que lo hace:

- **Sin partida de fondo detrás del menú**: sus pantallas tienen fondo opaco,
  así que no se crea ni se simula nada detrás (antes, un mundo con 30 naciones
  que no se veía: casi 1 s congelado al salir de cada partida y trabajo tirado
  en el menú). Al salir, el menú entra sobre el último fotograma de la partida
  y ese fotograma se borra en cuanto el menú lo tapa (`home.menuCovers()`),
  para que no asome en las transiciones entre pantallas.
- **Sin fotograma de la pantalla anterior**: el menú, la sala y el informe
  final se quitan con la pantalla de carga aún delante (`withLoading` →
  `onReady`), y la partida (HUD y red) entra mientras se desvanece la
  presentación (`presentMatch` → `onEnd`); en línea, los rangos de los rivales
  se esperan dentro de la carga.
- **La portada animada** pinta una vez lo fijo (puntos estratégicos, banderas,
  nombres y capitales) y los buques ya dibujados (un sprite girado por buque);
  en cada fotograma solo se mueven las flechas y los barcos.
- **La vista que entra empieza su animación cuando ya está pintada**
  (`mostrar(…, { diferir: true })`): el fotograma en que aparece es largo y la
  animación se saltaba su primer tramo. Lo que hay que rehacer de una página
  (Competitivo, Clasificación) se hace mientras sale la anterior, no en el
  clic.
- **La bandera del logo** de la barra ondea dos veces y luego solo al pasar por
  encima (animar un trazo SVG obliga a repintar en cada fotograma).
- **La escena de la portada** se repinta solo si cambia de tamaño
  (`ResizeObserver`): antes salía estirada y se repintaba al volver a «Jugar».
- **Las miniaturas de los mapas** se pintan de una en una en tiempo libre (la
  elegida primero) y los mapas decodificados para ellas no se guardan en
  memoria (solo el mundo y Europa, que usan la portada y los dibujos).

El inicio tiene cuatro tarjetas ilustradas: **Partida rápida** (mundo real
contra 90 países y cientos de colonias, un clic) y tres que abren **su propia
página**, sin desplegables en el menú: **Competitivo**, **Crear partida** y
**Multijugador**. Cada página tiene arriba «← Volver»; el botón atrás del
navegador o del móvil y la tecla Escape también vuelven, y cada una tiene su
dirección (`#/competitivo`, `#/crear`, `#/multijugador`, `#/clasificacion`) para
abrirla directamente. Las secciones (Jugar, Tienda, Progreso, Perfil y Ajustes;
el Arsenal es un desplegable de la portada desde el 4-dic-2026)
van en la barra de arriba; **en el móvil, en una barra de iconos abajo** (en
las páginas se oculta: tienen «Volver» y su propio pie). El historial también
cubre lo que va encima del menú: «atrás» en Crear sala vuelve a la página de la
que vino, en una sala te saca de ella y **en partida abre el menú de la partida
en vez de sacarte** (otra vez, lo cierra); al terminar una partida se vuelve a
la página desde la que empezó (Crear partida, Competitivo o Multijugador).
Antes de cada partida hay una **pantalla de carga con el mismo estilo** que la
de arranque (horizonte, brasas, siluetas del frente y rayos): el escudo, «Preparando la
batalla» en una pastilla y el nombre del mapa en grande, **la vista previa del
mapa elegido** enmarcada (en cuanto el primer paso lo lee; se descubre con el
escáner, sin banderas ni iconos encima), la tarjeta del consejo, el paso y la
misma barra gruesa. Las animaciones van con
`transform` y `opacity` (siguen aunque el paso ocupe el navegador); el texto del
paso entra sin opacidad, para que no se quede invisible si el paso siguiente
bloquea el navegador.

- **Competitivo** (al estilo de los clientes de juegos competitivos, con el arte
  de Trinchera): un **vestíbulo de escuadra** (`src/competitivo-ui.js`) con
  **tu estandarte en el centro** (emblema, marco, título y nivel) y tu
  **insignia de rango colgando** (rayos, chispas y un destello que la cruza,
  pintado sobre el metal con `drawBadge(…, { shine })`), la liga y división,
  la barra de PL, victorias, derrotas y escudo; a los lados, **cuatro huecos
  para tu escuadra**. Arriba, la cola: **Contra la IA** (el mundo, 90 naciones,
  la IA según tu liga) o **En línea**, con **emparejamiento automático**
  (`src/emparejamiento.js`): entras en una cola que se anuncia en el vestíbulo
  (el canal de las salas públicas) con tu MMR; manda el que más lleva esperando
  (tras 3 s, para ver a los demás), que elige a los de MMR más parecido (el
  margen empieza en ±200 y se abre 25 por segundo de espera) y, con 4 o más (o
  con 2 tras 12 s), crea una sala clasificatoria de 8 plazas y avisa a los
  elegidos; estos entran solos y se marcan listos. **La sala espera 30 s** con
  los jugadores dentro (aro de cuenta atrás y un punto por plaza): mientras,
  el anfitrión sigue en la cola con su sala y avisa a más gente de rango
  parecido (`planRecruit`), hasta llenarla; al acabar la espera (o al llenarse)
  la partida empieza sola (si no ha llegado nadie, vuelve a la cola). Abajo,
  **«Buscar partida»** grande (en el móvil, pegado abajo mientras se ve el
  vestíbulo).
  **Escuadra**: pulsa **«+»** en un hueco y se crea (en línea, en la propia
  página: sin pantalla de sala) una clasificatoria de grupo; la ventana de
  invitar da el **código y el enlace** (sirve sin cuenta: quien lo abre entra
  en tu escuadra) y tus **amigos en línea** (con cuenta). Tus amigos aparecen a
  tu lado con su estandarte, su insignia y una animación al llegar; entrar por
  una invitación aceptada es directo. El líder pulsa «Buscar partida»: con
  amigos, la sala se completa con rivales de la cola durante 30 s (se anota
  quién iba en la escuadra, `info.escuadra`, para no confundirlos con los
  rivales) y empieza sola; solo, va a la cola normal. Mientras tanto, todos
  pueden moverse por el menú: un **aviso flotante** dice «Tu escuadra 2/5»,
  «Buscando rivales 0:12» o «Buscando partida» (con ✕), y la **cuenta atrás**
  sale encima de cualquier página. «Salir de la escuadra» la deja.
  **Cómo funcionan los PL**: un bloque con **lo que te daría tu próxima
  partida** según cómo quedes (barras que salen del centro, calculadas con
  `previewResults` sobre una copia de tu rango: 1.º, 5.º, 15.º, media tabla y
  último contra la IA; 1.º a 5.º de 5 en línea), tu **siguiente
  objetivo** (`nextGoal`: «te faltan 50 PL, unas 2 victorias»), tu nivel oculto
  (`mmrLag`, ±10 PL) y el escudo, y las reglas en fichas (divisiones de 100 PL,
  escudo, colocación, nivel oculto, qué cuenta, límites, ligas de élite y
  temporadas). **Insignias**: los emblemas de cada liga (`src/arte-rangos.js`),
  animados en lienzo por `drawBadge` con su halo, brillo y chispas, y la cinta
  con la división.
  Las salas clasificatorias
  tienen su propio aspecto de competición: **sin código ni enlace** (se entra
  por la cola o por invitación), jugadores como tarjetas con su insignia de
  rango (animada) y plazas libres que «buscan» con un radar. Lo largo (cómo se
  puntúa, la cola, cada liga, cada partida del historial) va en fichas
  emergentes al pasar el ratón o mantener pulsado; la insignia grande tiene un
  destello que la cruza, chispas del color de la liga y halo que respira, y
  **estalla en luz al subir** de división o de liga (se recuerda la última vez
  que la viste). Mientras buscas, la página enseña un radar con el tiempo, el rango
  de los rivales que se buscan y cuántos hay en cola, con «Cancelar búsqueda»;
  puedes moverte por el menú y un aviso flotante abajo sigue contando (clic para
  volver, ✕ para cancelar). Debajo: la **escalera de
  las nueve ligas** (las superadas iluminadas, la tuya con «TÚ» y la mejor de la
  temporada con ★), **esta temporada** (porcentaje de victorias en un anillo,
  partidas, puesto medio, racha y mejor rango, con la gráfica de tus puntos en
  las últimas partidas), el **historial** de clasificatorias (franja dorada si
  ganas, verde si sumas, roja si restas; puesto, cola, rango tras la partida y
  ±PL), **los mejores de la temporada** (con enlace a la clasificación
  completa) y las **recompensas** de cada liga con la tuya marcada, más tus
  temporadas anteriores. La tarjeta del inicio lleva tu insignia dibujada sobre
  una fortaleza y tu rango en una línea.
- **Crear partida** (antes «Contra la IA» y «Partida personalizada»): mapa con
  la galería, rivales y dificultad, y las **reglas siempre a la vista** en su
  propio bloque (sin el desplegable «Reglas avanzadas»), con un pie fijo que
  resume la partida y «Empezar partida».
- **Multijugador**: crear sala, unirse con código y las salas públicas, con el
  estado de la conexión en la cabecera.
- **Clasificación** (Rangos, Global, Tus récords e Historial) es ahora una página
  a la que se llega desde Competitivo.

**Presentación de la partida.** En la clasificatoria y en las salas en línea
(contra la IA se va directo a elegir sitio), 3 s a pantalla completa con **los participantes** en tarjetas de
estandarte: su emblema con el **marco** que llevan, nombre (con su color),
título, **nivel** y, en la clasificatoria, **su rango** (insignia, liga y PL; «En
colocación» si aún no tiene). Contra la IA, tu tarjeta junto a la de la IA (sus
naciones y la dificultad). Debajo, **las naciones en juego** con sus banderas, y
una cuenta atrás con redoble, cuernos y un tambor en los tres últimos
segundos. Las tarjetas se adaptan a cuántos son: grandes hasta 4, medianas hasta
8 y, con más, fichas compactas en rejilla (emblema, nombre, nivel y rango). En la
clasificatoria contra la IA se puede saltar («Empezar ya», Intro o Escape); en una sala dura lo mismo
para todos y el anfitrión espera además a que todos hayan cargado. La partida
**no avanza** ni durante la carga ni durante la presentación (antes, en una sala,
cada uno podía adelantar unos turnos por su cuenta antes de sincronizarse). En
partida, la clasificación muestra el nivel de cada jugador junto a su nombre.

**Cuenta** (en la web, con `api/cuentas.php`): «Entrar» en la cabecera abre
un diálogo con las pestañas Entrar y Crear cuenta (correo y contraseña de 8
caracteres como mínimo). La cuenta guarda **todo el perfil** (nivel, logros,
monedas, compras, aspecto, rango, historial y ajustes) y lo une con el de cada
dispositivo al entrar, al arrancar, al cambiar algo y al acabar una partida;
la fila de la tabla de rangos es la misma en todos tus dispositivos. Con
sesión, una nube verde en tu ficha y el bloque «Cuenta» del perfil
(sincronizar ahora, cerrar sesión). A los jugadores sin cuenta, una tarjeta en
Jugar les invita a guardar su progreso (se puede descartar). También se
entra con **Google y Apple** (ver «Entrar con Google y Apple», más abajo). En
el enlace de Claude no hay cuentas: sigue la nube de Claude.

**Perfil renovado, amigos y clanes.** El perfil tiene cinco pestañas:
**Resumen**, **Estadísticas**, **Historial**, **Aspecto** y **Amigos** (el clan
tiene su propia página). La cuenta (crear, entrar, sincronizar, cerrar sesión,
perfil público y borrar la cuenta) está en **Ajustes → Cuenta**; en el perfil,
un invitado solo ve un aviso de una línea.

- **Resumen** (`src/perfil-ui.js`): la **carta de jugador** (tu estandarte de
  fondo, el emblema con su marco, el nombre, el título, tu **rango militar** por
  nivel —Recluta… Leyenda—, tu clan y tu nivel, y tu territorio en miniatura, que
  se mueve un poco); tus **medallas destacadas** (hasta tres gestas); el **rango
  competitivo** de las dos colas (insignia, PL y lo que falta para la siguiente
  división), aparte del nivel; tus cifras; las últimas partidas y tu **estilo de
  juego** (Conquistador, Estratega, Diplomático o Equilibrado).
- **Estadísticas:** rendimiento, el territorio de tus últimas partidas, la
  tendencia de tu puesto, victorias por modo, tu temporada clasificatoria y tus
  **récords personales**.
- **Historial:** tus últimas 20 partidas (puesto, mapa, duración, territorio,
  modo y PL de las clasificatorias) con filtros por resultado, modo y mapa.
- **Perfil público** (`#/jugador/<código>`): con cuenta, «Compartir perfil» copia
  el enlace a tu trayectoria; lo ve cualquiera, también sin cuenta. Se puede
  ocultar en Ajustes → Cuenta.
- **Amigos** (con cuenta, en la web; `api/social.php`): tu **código de amigo**
  (8 letras y números, como `KWWE-9355`, con «Copiar»); un buscador por nombre
  de nación (desde 2 letras) o por código; las solicitudes recibidas (Aceptar o
  Rechazar) y enviadas (Cancelar); y tus amigos con su emblema, estandarte,
  clan, título, nivel y liga, y si están **en línea**, **en una sala**,
  **jugando** o cuándo se les vio. Si os pedís amistad el uno al otro, sois
  amigos al momento.
- **Invitar a tu sala:** con una sala abierta, «Invitar» junto a cada amigo en
  línea. Al amigo le sale un aviso arriba («Aquitania te invita a su sala
  ABC23», con Unirme y Ahora no) y la invitación queda en su pestaña Amigos 10
  minutos. En mitad de una partida no se avisa.
- **Clan:** fundar uno con nombre, **etiqueta** de 2 a 5 letras (única,
  como `[LDA]`), descripción, insignia (forma, símbolo y dos colores) y si es
  **abierto** (cualquiera entra) o **con solicitud**. Un clan a la vez y hasta
  30 miembros. El **ranking de clanes** (por victorias de sus miembros) y un
  buscador por nombre o etiqueta; al tocar un clan, sus miembros. El clan tiene
  tres rangos:
  - **líder:** asciende y degrada oficiales, pasa el liderazgo y expulsa;
  - **oficial:** acepta solicitudes, edita el clan y expulsa miembros;
  - **miembro**.

  Si el líder se va, el clan pasa al oficial más antiguo (o al miembro más
  antiguo); si se queda vacío, se disuelve. Las acciones que no se deshacen
  (quitar, expulsar, pasar el liderazgo, salir) piden un segundo toque.
- **Avisos:** un número dorado en la pestaña Perfil y en Amigos o Clan cuando
  tienes solicitudes o invitaciones. Los datos se refrescan cada 30 s en el
  menú (cada 90 s en partida, solo para seguir «en línea»).
- **Sin cuenta:** las pestañas invitan a crearla. En el enlace de Claude
  explican que amigos y clanes están en la web con cuenta.

Las pestañas cambian con una transición corta (sale la vista y entra la nueva)
y un subrayado que se desliza; se manejan también con el teclado (flechas,
Inicio y Fin). Los diálogos (fin de partida, confirmación, guía, compra,
novedades, menú en partida) atrapan el foco, se cierran con Escape o tocando
fuera y devuelven el foco a donde estaba. Todo respeta «Animaciones» de
Ajustes y la preferencia del sistema de reducir el movimiento.

| Pestaña | Qué hay |
|---|---|
| Jugar | Portada animada con nuestro mapa del mundo (solo se anima mientras se ve), «Jugar ahora», **Guía** y Tutorial; los cuatro modos; misiones diarias con barras, la última partida y las novedades (fundido entre ellas y «Ver todas» en un diálogo); el arsenal por categorías. **Contra la IA** es un solo formulario: mapa (selector de tarjetas con miniatura, el mismo que en «Crear sala» y en el editor de la sala), rivales y dificultad arriba; «Reglas avanzadas» plegables con su resumen; y una barra fija abajo con el resumen de la partida y «Empezar partida». «Partida personalizada» abre el mismo formulario con las reglas desplegadas. **Multijugador** muestra tarjetas de carga al conectar, «Crea la primera» si no hay salas públicas y «Reintentar» si no hay conexión. |
| Progreso | *(Desde el 4-dic-2026 sin sub-pestañas: lo de más abajo se reparte entre la página y sus ventanas; ver «Menús integrados» arriba.)* Con el estilo de la maqueta (azul marino y oro, fondo de trincheras; `src/progreso-ui.js` y el arte en `src/arte-progreso.js`). **Cabecera**: anillo de nivel, **rango militar** con su insignia (Recluta, Soldado, Cabo, Sargento, Teniente, Capitán, Comandante, Coronel, General, Mariscal y Leyenda, por nivel), barra de experiencia («110 / 180 XP · Te faltan 70 XP»), la siguiente recompensa, tus monedas y **Reclamar** con el número de cosas por recoger (un toque lo recoge todo). Pestañas: **Recompensas** (las disponibles con brillo dorado y «Recoger todo»; *Objetivos del día*; *Camino de recompensas*, tarjetas grandes centradas en tu siguiente nivel, con su pista numerada y el próximo rango; *¿Para qué sirven las monedas?*; *Cofres*: el de suministros, gratis cada 4 horas, los que tienes por abrir y sus probabilidades; las tres *gestas* más cercanas; y la *tienda rápida*), **Misiones** (del día, de la semana y de temporada, con lo que queda de plazo), **Gestas** (las 57 por categorías —Conquista, Guerra, Economía, Diplomacia, Clasificación y Trayectoria— y filtro Todas / Por recoger / En curso / Conseguidas; primero las que se pueden recoger y las más cercanas) y **Temporada** (tema, días que quedan, camino de 30 pasos y misiones especiales). Los cofres se abren con una animación de unos 3 s (cae, se carga con la luz de su mejor rareza, revienta y las cartas salen volando y se dan la vuelta; tocar la adelanta y «Saltar» la acaba; el premio ya está anotado antes de verlo); si sale un objeto nuevo, «Equipar». Las monedas vuelan al contador y cada cosa tiene su sonido (recoger, monedas, abrir cofre, compra, nivel, rango, misión y «no se puede»). En el móvil, una columna: disponibles, nivel, camino, misiones del día y gestas. |
| Perfil | *(Desde el 4-dic-2026 sin sub-pestañas: lo de más abajo se reparte entre la página y sus ventanas; ver «Menús integrados» arriba.)* **Resumen**: el **nombre** se escribe en la propia cabecera (clic y escribir; Intro o salir lo guarda) y el punto de color de al lado abre la paleta del territorio; **ficha del comandante**: tu estandarte con el emblema y el marco en el centro, nombre, título, chapas de clan, amigos y liga, nivel con su barra y una escena con tus edificios, buque, barco y bomba tal como se ven en el mapa; a los lados, **diez huecos** con lo que llevas puesto (forma, símbolo, marco, estandarte y patrón; color del nombre, título, edificios, barcos y bombas), cada uno con el icono en un marco del color de su rareza, su ficha emergente y clic para abrir esa parte de la colección. Debajo, «Atributos» (estadísticas que suben al abrirlo: partidas, victorias, puesto medio y mejor puesto, clasificatorias, retos, monedas ganadas…), tu rango con la gráfica de tus PL y tus últimas partidas (cada una abre su ficha con la curva de tu territorio). **Aspecto** (la colección): pestañas Emblema, Marco, Estandarte, Patrón, Nombre, Título, **Edificios**, **Barcos**, **Bombas** y **Emojis** con «tienes/total», filtro Todo / Lo tengo / Me falta / En venta y el total de la colección; una vista previa fija de tu nación (estandarte, patrón y la escena del mapa) que cambia en directo. Emblema (9 formas, 27 símbolos y colores, o una **bandera**, que se elige por su dibujo en una rejilla —el nombre sale en su ficha— por pestañas: Comunidades (las 17 comunidades autónomas y Ceuta y Melilla), Euskal Herria (la ikurriña y sus territorios), Históricas (II República, Castilla, León, Aragón, Navarra, Borgoña…), Regiones (Escocia, Gales, Bretaña, Córcega…) y Países (casi todos los del mundo), o con el buscador, sin tildes; unas 300 en dos atlas: `src/banderas.js` (los países de los mapas) y `src/banderas-extra.js` (el resto, generado con `herramientas/banderas-extra.cjs`; fuentes en `herramientas/LICENCIAS.md`). La bandera elegida sale contigo en la partida —en el mapa, la clasificación y tus barcos, también en línea— y se valida igual en el perfil, las salas, la tabla y la API), marco (12), estandarte (20, algunos animados), patrón del territorio (15), color del nombre (14), títulos y los **aspectos de lo que pones en el mapa** (`src/skins.js`): 7 de edificios (estándar, piedra labrada, bronce bruñido, mármol y oro, obsidiana, imperial con laurel y arcano con anillo de runas: placa, aros, adornos y pictograma), 7 de barcos (roble, acero pavonado, rompehielos, corsario, armada real y flota espectral translúcida: casco, filete y puente de los barcos de desembarco y los buques) y 6 de bombas (camuflaje, carmesí, tormenta, ojiva dorada y plasma: cuerpo, ojiva, aletas, franja y color de la llama). **Emojis de partida** (`src/emojis.js`): 34, de ellos 10 de serie, 5 por nivel, 5 por gestas y 14 a la venta (de 150 a 300 monedas); no se equipan: todos los tuyos salen en el panel 😀 de la partida. El patrón y los aspectos de edificios, barcos y bombas los ven también los demás online (viajan con tu identidad de la sala y se limpian al recibirlos). **Rarezas**: común (gris), poco común (verde), rara (azul), épica (violeta) y legendaria (naranja), según cómo se consigue (nivel, precio o gesta) si el objeto no trae la suya. Cada objeto lleva el borde de su rareza (las épicas y legendarias con brillo) y, al pasar el ratón, enfocarlo con el teclado o mantenerlo pulsado en el móvil, una **ficha emergente**: nombre en el color de su rareza, rareza y tipo, qué es, y si es tuyo, su precio y lo que te falta, el nivel que pide o la gesta que lo da (con tu progreso). Se desbloquean con nivel, con gestas o **comprándolos con monedas**: al pulsar uno a la venta sale una ficha con la muestra, el precio y lo que te queda. |
| Arsenal | *(Desde el 4-dic-2026 no es una sección de la barra: es un bloque desplegable al final de la portada, que también abren el chip «Arsenal» y `#/arsenal`.)* Todo lo que se construye o lanza, con su precio, su tecla y, al pasar el ratón o enfocar la tarjeta, el detalle, en tres grupos (Economía —con la capital y su mejora—, Defensa y Ataque), con el nivel del ayuntamiento que desbloquea cada uno. Debajo, **Puntos de interés del mapa**: cada punto estratégico y cada lugar de interés con su medallón, lo que da en una etiqueta («+15 % oro»), la explicación y cuánto dura. |
| Clasificación | **Rangos** (tu rango y la tabla global de la temporada), Global (todos los jugadores del enlace), tus récords y tu historial (con puesto y la curva de tu territorio), en sub-pestañas. Pulsar a un jugador abre su ficha pública; pulsar una partida, su ficha. |
| Ajustes | *(Desde el 4-dic-2026 sin sub-pestañas: lo de más abajo se reparte entre la página y sus ventanas; ver «Menús integrados» arriba.)* Por secciones (a la izquierda en el ordenador; pestañas arriba en el móvil; recuerda la última), cada opción en su fila con lo que hace y su control, y todo se aplica al momento (también en una partida en curso). **Gráficos**: calidad en un toque con cuatro preajustes (Ahorro, Rendimiento, Equilibrada —por defecto— y Máxima; si se toca una opción suelta, «Personalizada»), resolución del mapa (automática según los fps, alta, media o baja), límite de fotogramas (sin límite, 60 o 30; en el móvil, «sin límite» llega como mucho a 60, porque en pantallas de 90-120 Hz se pintaba el doble para nada), animaciones del mapa, partículas (muchas, normales o pocas), temblor y destellos de las explosiones, viñeta y contador de fps; debajo, la densidad de la pantalla, la del mapa y los fps medios de la última partida. **Mapa**: nombres de los países (todos, las 24 naciones más grandes o solo jugadores), banderas junto a los nombres, tropas de cada ataque, puntero, emojis y borde rojo. **Partida**: consejos, objetivos (tarjeta 🎯), información avanzada siempre a la vista (sin mantener Mayús) y minimapa. **Interfaz**: tamaño de los paneles de la partida (pequeño, normal, grande o muy grande; más grande solo hasta donde quepan) y animaciones de los menús. **Sonido**: volumen general, música y efectos con su volumen. **Controles**: velocidad de la cámara, zoom con la rueda, invertir la rueda y los atajos de teclado. **Más**: partida guiada, guía, «Restablecer ajustes» (con confirmación), créditos, versión y último error. Cada sección tiene su «Restablecer». Los valores, los preajustes y su descripción están en `src/ajustes.js`; la página, en `src/ajustes-ui.js`. |

**Clasificatoria** (tarjeta en Jugar): partidas que cuentan para tu rango de
la temporada. **Contra la IA y en línea tienen cada una su progresión**
(liga, PL, colocación, historial y temporada): una partida contra la IA solo
mueve la de la IA y una en línea, solo la de en línea. Competitivo enseña el
rango de la cola elegida y explica cómo se puntúa en ella. Cada resultado se
guarda con su modalidad, temporada, versión de reglas e identificador de
partida, y se aplica una sola vez (aunque el final llegue repetido o se
recargue la página). El rango mixto de antes de separarlas se conserva tal
cual como «Rango mixto (histórico)»; las dos colas empezaron sus colocaciones
con tu nivel oculto de entonces como punto de partida (se avisa una vez). La
tabla global de la temporada es la de la cola contra la IA.

- **Ligas**: Hierro, Bronce, Plata, Oro, Platino y Diamante, con divisiones IV–I
  de 100 puntos de liga (PL); luego Maestro (2400 PL) y Challenger (2800 PL),
  sin divisiones. Insignia propia de cada liga (también junto a tu emblema en la
  cabecera).
- **Colocación**: las 5 primeras partidas no dan rango visible: miden tu nivel
  oculto (MMR, empieza en 1000) y te colocan en una liga.
- **PL**: según tu puesto entre las naciones frente a lo esperado de tu rango
  (ganar da unos +20; quedar a media tabla o abajo, resta), ajustados si tu MMR
  va por delante o por detrás de tu rango. Tras ascender, **escudo** de 3
  partidas: no bajas de división.
- **Contra la IA**: el mundo, 90 naciones, perfil Clásico y reglas fijas; la IA
  es más difícil cuanto más alta tu liga. **Rendirte o salir no tiene castigo
  aparte**: cuenta el puesto en que te retiras (el de quedar eliminado en ese
  momento), también si cierras la página a medias (al volver se resuelve con
  el último puesto guardado).
- **Salas clasificatorias** (multijugador): el mundo, Clásico, 40 naciones de la
  IA y reglas fijas. Elo entre las personas (quién quedó por delante de quién) y
  una parte pequeña según tu puesto entre todas las naciones. Cada navegador
  firma su rango para la sala con una clave ECDSA P-256 y los demás lo
  comprueban. Si se va el anfitrión, **se anula**: no cuenta para nadie, y
  queda en tu historial como «Anulada» con el motivo.
- **Temporadas** de dos meses: al cambiar, recompensa en monedas según tu mejor
  liga y reinicio suave (el MMR se acerca a 1000 y repites 2 partidas de
  colocación).
- **Tabla global**: en el enlace de Claude, en su base de datos; en la web, con
  `api/rangos.php` (ver «Publicarlo en la web»); si no hay ninguna, el rango se
  guarda en tu perfil.

**Al acabar una partida** sale su **resumen** sobre el mapa, en pestañas:
Resumen (puesto «3.º de 91», duración, máximo de territorio, eliminaciones,
edificios, recompensas que suben y el cambio de rango), Gráficas (tu territorio y
el de las 6 primeras naciones, tus tropas y tu oro), Momentos clave
(eliminaciones, alianzas, traiciones, capitales, bombas…) y Repetición (el mapa
cada 6 s, con reproducir, barra y ×1/×2/×4). La grabación solo observa la
partida, así que vale también en multijugador.

**Social**: «Compartir» (el menú del sistema o copiar el texto) y, en la web,
un **reto por enlace** («¿Me superas?»): quien lo abre juega exactamente esa
partida (mapa, rivales, dificultad, reglas y semilla) y ve si supera tu máximo
de territorio.

**En partida**, el botón «Menú» (o Escape, si no hay nada que cancelar) abre
un menú con «Continuar», la calidad gráfica (los cuatro preajustes), ajustes
rápidos (música, efectos, animaciones del mapa, puntero y contador de fps), la
Guía, «🏳️ Rendirse» y «Abandonar» (los dos con confirmación). La partida no
se pausa.
La **Guía** reúne lo esencial en cuatro pestañas: Controles, Economía, Combate
y Diplomacia.

Cada partida da experiencia (territorio, eliminaciones, edificios, victoria…)
y, si es válida, monedas; los niveles desbloquean formas de emblema, patrones
y emojis, y las monedas se gastan en la **Tienda**. El perfil se guarda en el
navegador y, en el enlace de Claude o con cuenta en la web, también en la nube.

### Progresión y economía de la cuenta (doc-2.5)

Todo lo ajustable está en `src/catalogo.js` (cuánto da cada cosa, misiones,
rangos, cofres, temporada y precios); la lógica, en `src/economia.js`, y el
monedero, en `src/cartera.js`. Las **monedas** son de la cuenta y no tienen
nada que ver con el oro de la partida; nada de lo que se compra da ventaja
militar (solo aspecto y experiencia).

- **Ingresos**: partida válida 10, y aparte la mejor de: entre los 10 primeros
  +15, entre los 3 primeros +30 o victoria +60. No cuentan las partidas
  interrumpidas, las abandonadas en pie, las de menos de 3 minutos (salvo una
  victoria) ni las inactivas (sin construir, eliminar, pactar ni crecer), y
  solo pagan 20 partidas al día por dispositivo. Subir de nivel: 15 (más el
  premio del rango nuevo, de 40 a 300) y un cofre de comandante en los
  niveles 5, 10, 15…; misiones del día (3 al día, de 10 a 25, y 25 por hacer
  las tres), de la semana (5, de 60 a 100, y 120 y un cofre de campaña por
  hacerlas todas) y de temporada; gestas (de 10 a 250); el cofre de
  suministros (10–30 cada 4 horas); y el camino de la temporada. Jugar es lo
  que más da: el resto se bajó el 10-dic-2026 (ver arriba), cuando en un mes
  se juntaba más de lo que cuesta toda la tienda.
- **Se reclama** (no llega solo, salvo lo de la partida): cada recompensa está
  bloqueada, disponible o recogida, y lo hecho se puede recoger hasta 3 días
  después de que acabe su día, su semana o su temporada.
- **Una sola vez**: cada cobro y cada compra llevan una **referencia** única
  (`nivel:12`, `gesta:veterano`, `diaria:2026-11-28:d_jugar2`…); la misma no
  se cobra dos veces. Al unir dos copias del perfil (dos dispositivos o la
  nube) cada una aporta lo que la otra no tiene: no se pierden ni se duplican
  monedas. Los movimientos de las últimas semanas quedan registrados en el
  perfil.
- **Cofres**: suministros (gratis cada 4 h), campaña, comandante y temporada,
  con las **probabilidades a la vista**; un objeto que ya tienes se cambia por
  monedas según su rareza (Común, Especial, Raro, Épico y Legendario).
- **Temporadas** de 30 días, gratis: solo se reinicia su camino y sus
  misiones; el nivel, las monedas y los objetos se quedan.
- **Tienda** (página propia, por secciones): **Ofertas del día** (3, con
  descuento, una vez cada una), **En venta hoy** (6 objetos de aspecto a su
  precio: emojis 150, avatares 250, marcos 500, patrones 750, edificios
  1.000… según rareza), **Cofres** e **Impulsos** de experiencia (×2 una hora
  o +50 % un día). Las ofertas y lo que está en venta **cambian cada día** a
  las 00:00 de España, iguales para todos; con vista previa, y lo comprado se
  equipa en Perfil › Aspecto.
- **Perfiles de antes**: conservan nivel, monedas, gestas y objetos; los
  premios de nivel y de gestas que ya se cobraron con el sistema anterior
  cuentan como recogidos.
- **Con cuenta en la web** manda el servidor (`api/progreso.php`): saldo,
  movimientos con referencia única (`UNIQUE(cuenta, ref)`), compras atómicas
  que comprueban el saldo (`UPDATE … WHERE saldo >= precio`, nunca en
  negativo), límites de cada tipo de cobro (`api/economia.json`, generado
  desde el catálogo con `herramientas/economia.js`), hora del servidor para el
  cofre de suministros y una cola en el navegador para lo que se reclama sin
  conexión (`src/cartera-remota.js`). La primera vez, las monedas y los objetos
  del dispositivo pasan a la cuenta.
- **Límite honesto**: la partida se simula en el navegador (no hay servidor de
  juego), así que el servidor no puede comprobar que lo que se reclama pasó de
  verdad; sí comprueba que cada cobro es único, que no pasa del máximo de su
  tipo, el tiempo del cofre, el saldo de cada compra y el límite de
  operaciones por hora. Sin cuenta, todo vive en el navegador.

## Mapas

- **Mundo real:** Mundo, Europa, Norteamérica, Sudamérica, África y Asia, y
  seis regiones de cerca, con más detalle por país y partidas más cortas:
  **Mediterráneo** (35 países), **Oriente Medio** (36), **Centroamérica** con el
  Caribe (19), **Sudeste Asiático** (17), **Extremo Oriente** (12) y **Asia del
  Sur** (17). Los bots son países reales con su bandera (los más grandes del
  mapa, hasta uno por país) y aparecen cerca de su ubicación, en el mejor
  hueco. Cordilleras y mesetas reales hacen más lento y caro avanzar. En
  «Crear partida» los quince mapas se ven en rejilla en el ordenador y en una
  tira de dos filas en el móvil. La lista de mapas entra en la huella de
  versión del multijugador, y una sala con un mapa que tu versión no tiene no
  empieza (antes se habría jugado en otro mapa y desincronizado).
- **Aleatorios:** pequeño, mediano y grande, generados con la semilla.
- **Ríos** (`doc-1.4`): en todos los mapas (los reales, con los ríos de
  verdad; en los aleatorios nacen en las montañas y bajan hasta el mar). Son
  **agua**: fronteras que no se cruzan por tierra (al otro lado se llega en
  barco). Si llegan al mar o a un lago son **navegables**: puertos en sus
  orillas, y desembarcos, mercantes y buques navegan por ellos; si no, son solo
  frontera (el tooltip lo dice). Al cargar, los tramos sueltos se unen por el
  camino más corto (hasta 24 casillas) al agua o a otro río, sin cerrar
  anillos; el Nilo y el Rin llevan su desembocadura marcada (si no, el Nilo
  acababa en Suez y el Rin se unía al Danubio). La tierra que queda aislada
  entre ríos con menos de 12 casillas pasa a río, y los puntos reales que caen
  en uno pasan a la tierra más cercana. Un río cierra un cerco como una
  frontera (el mar no) y la zona inicial no cruza ríos.

En todos los mapas se eliminan las islas de menos de 40 casillas y los lagos de
menos de 12, para no perder el tiempo conquistando islotes.

Los mapas reales salen de [Natural Earth](https://www.naturalearthdata.com)
(países y lagos: a 1:50 M el mundo y a 1:10 M los regionales, con costas e
islas más finas) y del relieve mundial
[ETOPO1 de NOAA](https://www.ngdc.noaa.gov/mgg/global/) (1 minuto de arco, con
el hielo en superficie), todo de dominio público. La altura real, promediada
en lo que abarca cada casilla, decide el terreno (llanura por debajo de 700 m,
meseta hasta 1800 m, montaña por encima), el suelo (`src/suelo.js`) y el dibujo
del relieve. Cada mapa lleva tres capas: el terreno por tramos, el **relieve**
(una altura cada 2 casillas en el mundo y cada 3 en los regionales) y el
**fondo del mar** (una profundidad cada 12 casillas, solo para el dibujo). Las
dos rejillas guardan en cada byte la diferencia con la muestra anterior: en el
envío comprimido ocupan bastante menos (los doce mapas, 7,2 MB sin comprimir y
3,6 MB con gzip; se descargan una vez y el navegador los guarda). Para
regenerarlos o añadir regiones (`DEFS` en el script):

```bash
node herramientas/mapas.js <carpeta NE 1:50 M> <etopo1_ice_g_i2.bin> [carpeta NE 1:10 M]
```

Una región nueva va en `DEFS` de `herramientas/mapas.js` y de
`herramientas/rios.js` (el mismo recorte) y en `REAL_MAPS` de `config.js`.
`NOT_COUNTRIES` deja fuera unidades de Natural Earth que no son una nación (el
glaciar de Siachen). `SOLO=europa,mundo` regenera solo esos mapas y `SALIDA=`
escribe en otro archivo (para probar).

Necesita `ne_50m_admin_0_countries` y `ne_50m_lakes` (GeoJSON, en
github.com/nvkelso/natural-earth-vector; con la tercera carpeta, también
`ne_10m_admin_0_countries` y `ne_10m_lakes`) y el relieve
`etopo1_ice_g_i2.bin` de NOAA (vale también el antiguo `ETOPO5.DOS`, más
basto). Escribe `src/mapas-reales.js`. Los ríos van aparte (`src/rios.js`),
desde `ne_50m_rivers_lake_centerlines` de Natural Earth:

```bash
node herramientas/rios.js <ne_50m_rivers_lake_centerlines.geojson>
```

Las banderas son de [flag-icons](https://github.com/lipis/flag-icons) (MIT).
Para regenerar el sprite (`src/banderas.js`) con los SVG `4x3` de esa colección:

```bash
node herramientas/banderas.cjs <carpeta con los .svg>
```

Créditos y licencias de terceros: `herramientas/LICENCIAS.md`.

## Partidas públicas

La partida pública de la portada (`src/publicas.js` y `src/publicas-ui.js`).
Sin servidor propio: todo sale del reloj.

- **Calendario**: una partida por minuto. La partida `k` admite gente de
  `k × 60 s` a `(k + 1) × 60 s`, cuando empieza; en ese momento sale la `k + 1`.
  Las modalidades se turnan por `k` (continental, relámpago, mundial) y cada
  una recorre sus mapas barajados por vueltas, sin repetir hasta pasar por
  todos. Naciones, dificultad y reglas salen de una semilla de la modalidad y
  `k`, y su **código de sala** de 5 caracteres, de la misma semilla y la
  versión del juego. Así todos los navegadores calculan la misma partida en el
  mismo momento, y versiones distintas no se mezclan. El id de la partida es
  `<modalidad>-<k>` (`lobbyFromId` lo deshace).
- **Entrar**: el navegador mira en el vestíbulo si la sala ya se anuncia. Si
  la ve, entra como invitado y se marca listo solo. Si no, la abre él y hace
  de anfitrión. Si dos la abren a la vez, se queda el que llegó antes (y, si
  empatan, el de identificador menor): el otro cede y entra como invitado
  (`Sala._rivalHost` y `_demote`). Si entra como observador y en 2,5 s no
  aparece ningún anfitrión, la abre él (`Sala.claimHost`). Si se va el
  anfitrión, otro toma el relevo como en cualquier sala. Los últimos 5 s ya
  no se puede entrar.
- **Empezar**: en cuanto se llena, o 3 s antes de su hora, el anfitrión lanza
  la cuenta atrás con los que están listos y conectados
  (`beginCountdown({ partial: true })`, mínimo 2). Si no hay nadie más, a su
  hora juega contra la IA con la misma configuración. Quien llega con la
  cuenta atrás ya en marcha vuelve a la portada con un aviso para entrar en
  la siguiente.
- **En la portada**: la tarjeta es el recuadro del mapa de la derecha
  (`.heroe-mapa`). De fondo, el mapa del mundo (`CoverArt`, `src/portada.js`)
  pintado con el relieve del juego (`paintMapPreview`) y nada encima;
  `regionCrop` lo encuadra en la región del mapa de la partida
  (`REAL_MAP_BOUNDS`, en `src/config.js`, las mismas coordenadas que
  `herramientas/mapas.js`). Al cambiar de partida pasa a la nueva con un
  fundido y un leve zum (solo entonces se dibuja: no hay animación continua),
  y la siguiente se pinta antes, en reposo, para que el cambio no dé tirones.
  El lienzo tiene la forma y los píxeles del recuadro (por la densidad de la
  pantalla, hasta 2 y sin pasar de ~1,4 Mpx). `coverSpot` dice dónde cae la
  región: casi toda la tarjeta, menos la diagonal de arriba y algo de los
  datos de abajo. `regionCrop` hace que la región llene ese hueco: entre
  «cabe entera» y «llena el hueco», con un 90 % de la región a la vista como
  mínimo (`FILL_MIN`). La centra en el hueco y no sale del mundo si puede,
  pero nunca a costa de sacar la región del hueco (una región en el borde,
  como Sudamérica, no baja bajo los datos); lo que caiga fuera del mundo se
  pinta del mismo mar, sin costura.
  Pruebas: `tests/portada.test.js`.
- **Unirse con un clic**: `PublicasUI` escucha el clic en toda la tarjeta
  (salvo en sus botones) y entra si se puede (`_canJoin`: hay partida, red,
  no estás dentro y faltan más de 5 s). Entonces la tarjeta lleva la clase
  `se-puede` (cursor de mano, mapa que se acerca y se aclara con el ratón).
  «Unirse» es un botón solo para el teclado y los lectores de pantalla.
- **En la tarjeta**: el aviso («Únete a la siguiente partida», «Estás
  dentro», «Entrando en la sala…», «¡Empieza ya!», «Sin conexión»), el mapa,
  sus etiquetas (modalidad, reglas o «Clásica», naciones de la IA), cuántos
  hay dentro de cuántos con su barra (por los anuncios del vestíbulo, con el
  id de la partida) y sus iniciales con su color si estás dentro, y el anillo
  de los segundos que faltan; si estás dentro, cómo va la sala y «Salir».
  La lista de salas de Multijugador no enseña estas salas.
- Al acabar una partida pública, el fin ofrece «Volver al inicio» (sin
  revancha: la siguiente ya está en la portada).
- Pruebas: `tests/publicas.test.js` (una partida a la vez e igual para todos,
  turno de modalidades y mapas reales con su encuadre, reglas dentro de los
  límites, códigos sin choques, recuento del vestíbulo, dos anfitriones que
  se quedan en uno y arranque con solo los listos).

## Multijugador

**Salas.** Desde Multijugador: «Crear sala» (mapa, nombre, visibilidad y
plazas; las reglas, en «Reglas avanzadas»), «Unirse con código» y la lista de
salas públicas (miniatura, mapa, modo y plazas libres). En la sala:

- **De 2 a 32 plazas humanas** (8 al crear una sala), con − y + y accesos a 4,
  8, 16, 24 y 32. Las naciones de la IA (hasta 60) y las colonias van aparte, y
  el resumen dice las tres cifras («8 plazas humanas · 40 naciones de la IA ·
  280 colonias»). Las plazas las **concede el anfitrión** por orden de llegada,
  una sola vez aunque dos pidan la última a la vez, y se reservan a quien se
  está reconectando; el aforo no se puede bajar de los que ya tienen plaza. La
  lista resume las plazas libres en una línea y se compacta con más de 8.
- **Configurador común** (IA, crear sala y anfitrión): reglas en tres grupos
  (objetivo y duración, economía y tropas, combate y diplomacia) y el
  cooperativo desde la creación (con un número impar, el último lleva su nación
  en solitario y la lista lo marca). El anfitrión edita mapa, naciones,
  dificultad y reglas sobre un **borrador**: el pie de la sala dice qué falta
  por aplicar y ofrece «Aplicar cambios» o «Descartar»; aplicar es una sola
  revisión (los invitados confirman de nuevo y se les explica qué ha cambiado)
  y no se puede empezar con cambios a medias. La configuración de la IA y la de
  las salas se guardan por separado en el perfil. En un mapa generado, la
  semilla que reparte el anfitrión sale al cargar y en el resumen de la partida.

- **Invitar**: «Copiar enlace» (o el código de 5 caracteres). El enlace abre una
  ficha de entrada con el nombre, el mapa y las plazas, y el botón «Unirme»; si
  la sala está llena, ya empezó, se cerró o usa otra versión, dice por qué.
- **Prepararse**: cada invitado pulsa «Estoy listo». La confirmación se ata a
  la revisión de la configuración: si el anfitrión cambia mapa, naciones,
  dificultad o reglas, hay que confirmar de nuevo (nombre, visibilidad y plazas
  no la invalidan). El pie dice cuántos están preparados y qué falta.
- **Empezar**: con todos listos y conectados (mínimo 2), el anfitrión inicia una
  cuenta atrás de 3 s que fija participantes, semilla y configuración; si alguien
  sale, se desconecta o deja de estar listo, se vuelve a la sala con el motivo.
  Antes de simular, cada invitado comprueba que tiene la misma versión de reglas.
- **Inicio en fragmentos**: la configuración y la lista de jugadores viajan en
  fragmentos de como mucho 3500 bytes (UTF-8, con la envoltura del mensaje).
  Cada uno lleva sala, ronda, revisión, índice y total; el invitado acepta
  duplicados idénticos, rechaza los contradictorios, pide los que faltan
  («Sincronizando jugadores (k/n)») y, con la lista completa y comprobada
  (recuento, sin repetidos, reglas y versión), confirma la recepción.
- **Órdenes por turno**: como mucho 4 de cada emisor y 32 en total, sin pasar
  de 2800 bytes; la cola de cada emisor está acotada (lo que sobra lo reintenta
  su cliente), así que ni una cola larga ni un solo jugador acaparan el turno.
- **Al empezar**: el anfitrión espera a que todos hayan cargado el mapa (como mucho 20 s) antes del primer turno. Cada invitado compara su estado con el del anfitrión y, si se desincroniza, se le avisa. El reloj del anfitrión va en un Worker: la partida no se frena si su pestaña queda en segundo plano (y, si lo está, los invitados lo ven).
- **Reconexión**: quien pierde la conexión sale como «Reconectando…» y conserva
  su plaza unos 15 s. Si el corte es tuyo, no das por ido a nadie: al volver
  tienen margen para dar señales (antes, un invitado con la red caída 15 s
  «perdía» al anfitrión y la partida acababa).
- **Conexión estable**: los servidores se prueban a la vez y gana el primero de
  la lista que funcione (todos acaban en el mismo; si el preferido no responde,
  no se esperan 5 s por cada uno). El cliente manda un latido cada 3 s y, si
  pasan 7 s sin recibir nada (una conexión «colgada», como al pasar de wifi a
  datos), reconecta; al volver a la pestaña o recuperar la red lo comprueba en
  el momento (y si había un intento colgado de cuando no había red, otro en el
  acto). Reintentos desde 0,5 s (como mucho cada 5 s). En partida, el
  aviso «Sin conexión: reconectando…»; al volver, el invitado pide lo que se
  perdió (hasta 200 turnos por mensaje; el anfitrión solo reenvía turnos
  terminados) y se pone al día en unos 3 s tras un corte de 10 s, con la
  pantalla viva (la recuperación también va repartida entre fotogramas).
  Comprobado con un servidor local: cortes de 10 s del invitado y del
  anfitrión, sin desincronizarse (mismos hashes turno a turno).

**Por dónde va.**

- **En el enlace de Claude** (capacidad `room`): entre quienes tienen el enlace
  con acceso de colaborador.
- **En la web** (Hostinger u otro hosting): por un servidor MQTT público y
  gratuito (EMQX, HiveMQ o Eclipse) desde cualquier dispositivo. Es público:
  quien conozca el canal podría leer los mensajes, y no hay garantía de
  servicio. **Se conecta a todos a la vez** (desde la ronda de la capital): el
  primero de la lista que responde es el principal y va en el enlace de
  invitación (`&b=`), pero los mensajes salen por todos los que estén
  conectados y se descartan los repetidos (por jugador y número de mensaje).
  Así dos amigos se ven con que compartan uno, aunque al invitado no le llegue
  el del anfitrión (antes, el invitado acababa en otro servidor y la sala «no
  existía»). Los que fallan al empezar se reintentan cada 45 s. Con
  `?broker=wss://…` se usa solo uno propio.
- **Solo mientras se usa** (dic-2026, `src/red-uso.js`): abrir la portada no
  conecta con nada. Se conecta al entrar en Multijugador o en la cola en
  línea, al pulsar la partida pública (la tarjeta dice «Conectando…» y entra
  sola), con una invitación, al montar una escuadra o para volver a una
  partida; tras un minuto sin que nada la use, se suelta. La tarjeta de la
  portada pregunta cuántos esperan con una consulta pequeña cada 15 s
  (`api/relay.php?esperan=1`, `src/esperan.js`); sin nadie dentro dice cuántos
  caben, no «0/16», y «N en línea» sale a partir de 5.
- **Repetidor propio** (`api/relay.php` + `src/relay.js`): en la web de
  Hostinger, el juego también se conecta a un repetidor en la propia web
  (mismo sitio, puerto 443: llega siempre que cargue la página). Los
  servidores públicos de EMQX y HiveMQ usan los puertos 8084 y 8884, que
  bloquean muchas wifis y operadores, y el de Eclipse falla a menudo; antes, un
  móvil sin ninguno caía en silencio a «solo pestañas». Funciona como un
  servidor más del canal: cada jugador manda su **presencia** también por el
  repetidor (sin nadie que dependa de él, uno de cada tres latidos, y lo
  consulta cada 2 s); si alguien **solo se oye por el repetidor** (no comparte
  ningún servidor público), o si tú no llegas a ninguno, todos los mensajes de
  ese canal van también por él y se consulta con espera larga (5 s en el
  servidor, responde en cuanto llega algo). PHP con una SQLite propia
  (`trinchera-relay*.sqlite`, fuera de `public_html`; con MySQL configurado,
  una tabla en ella), mensajes de 64 KB como mucho y 2 minutos de vida, y un
  límite por IP. Medido con tres jugadores: con los servidores públicos bien,
  menos de 1 petición por segundo y jugador; con alguien que solo llega por el
  repetidor, unas 4. Probado con tres navegadores sin ningún servidor público
  (cola en línea en 14 s, partida sincronizada y entrada por código en 2 s) y
  con tres que no comparten ninguno. En **Multijugador** se ve a qué servidores
  llegas («Conectado a EMQX · HiveMQ · Trinchera») y cuántos jugadores llegan
  solo por el de Trinchera. Para pruebas, `?brokers=ws://…,ws://…` cambia la
  lista de servidores públicos.
- **Versiones distintas:** si la sala del enlace usa otra versión del juego, el
  invitado mira si hay una versión nueva publicada (compara la huella de
  `main.js` de la página con la del servidor); si la hay, recarga solo y vuelve
  a la invitación; si no, la versión vieja es la del anfitrión y se le dice que
  recargue. La búsqueda de la sala espera 12 s antes de decir que no existe
  (antes 5).
- **Sin servidor** (o con `?red=local`): solo entre pestañas del mismo
  navegador, como prueba («Prueba entre pestañas»).
- Para probar en local: `node herramientas/broker-local.js` y abrir el juego con
  `?broker=ws://localhost:1884/mqtt`.
- **Prueba de carga**: `node herramientas/carga-salas.js --clientes 32 --min 10`
  lanza N clientes completos (sala, simulación y lockstep) contra el servidor de
  pruebas o uno propio (`--broker`) y añade a `docs/carga-salas.md` ticks por
  segundo, desincronizaciones, retraso y la confirmación de órdenes (p50, p95,
  máximo).

Funciona por *lockstep*: todos ejecutan la misma simulación determinista con la
misma semilla y solo viajan las acciones. El anfitrión marca el ritmo y reparte
las acciones de cada tick (de dos en dos); el invitado los juega **de uno en
uno cada 100 ms** con un colchón pequeño, algo más deprisa si se acumulan y de
golpe si va muy atrás (pestaña en segundo plano, corte), así que se ve tan
fluido como el anfitrión en vez de a saltos. Si falta un turno pero llegan los
siguientes, lo pide al momento; si no llega nada, a los 0,7 s. Repite sus
acciones hasta verlas confirmadas. Cada 10 s se comparan huellas del
estado para detectar desincronizaciones. Por eso la simulación no usa
`Math.pow` ni nada que pueda variar entre navegadores.

## Jugar

**Sin instalar nada:** genera el juego en un solo fichero y ábrelo con doble clic.

```bash
cd dominia
npm run empaquetar
```

Se crea `dist/dominia.html`: funciona sin servidor ni conexión, en cualquier
navegador. Es el fichero que puedes mandar a alguien o subir tal cual. El
JavaScript va **compactado** (sin comentarios ni sangría, ~20 % menos; ver
`herramientas/compactar.js`, que solo quita eso y tiene su test de que la
simulación da la misma partida turno a turno). Se crea también `dist/web/`, lo
que se sube al hosting: `index.html` **sin el terreno de los mapas** (~860 KB
comprimido), un `mapas-<id>-<huella>.json` por mapa (terreno, relieve, fondo
del mar y ríos; el del mundo, ~620 KB comprimido) y una miniatura
`mini-<id>-<huella>.png` por mapa para el menú (pintada como en el juego por
`herramientas/miniaturas.js`, con el color a 5 bits). Se baja solo el mapa que
se juega: el del mundo nada más abrirse la página y los demás al elegirlos o al
empezar una partida en ellos (`src/mapas-carga.js`). Los mapas casi nunca
cambian y llevan la huella en el nombre: el navegador los guarda para siempre.
Si la descarga de un mapa falla, se reintenta sola.

**Para desarrollar:**

```bash
cd dominia
npm start
```

Abre <http://localhost:8080> **en el mismo ordenador** donde ejecutas el
comando (`localhost` siempre es tu propia máquina). `index.html` sin servidor no
funciona: los módulos ES necesitan HTTP; para eso está `dist/dominia.html`.

## Entrar con Google y Apple

Los botones salen cuando `api/proveedores.json` tiene el identificador de
cada uno (el de Google está puesto desde el 10-dic-2026; el de Apple, aún no). Son **identificadores públicos** (van en la página), no claves
secretas: se pueden subir al repositorio. También valen `google_cliente` y
`apple_cliente` en `trinchera-config.php`, o `TRINCHERA_GOOGLE_CLIENTE` y
`TRINCHERA_APPLE_CLIENTE`.

```json
{ "google": "1234567890-abc123.apps.googleusercontent.com", "apple": "com.tudominio.trinchera" }
```

**Google** (gratis), en Google Cloud Console:

1. Crea un proyecto y, en «Pantalla de consentimiento de OAuth», pon el nombre
   (Trinchera), el correo de soporte y el logo; tipo «Externo», y publícala.
2. En «Credenciales» › «Crear credenciales» › «ID de cliente de OAuth», tipo
   «Aplicación web». En **Orígenes de JavaScript autorizados**:
   `https://blue-snake-656209.hostingersite.com` (y tu dominio, si lo cambias).
   No hacen falta URI de redireccionamiento.
3. Copia el «ID de cliente» (acaba en `.apps.googleusercontent.com`).

**Apple** (necesita el Apple Developer Program, 99 $ al año), en
Certificates, Identifiers & Profiles:

1. «Identifiers» › un **App ID** con «Sign In with Apple» activado.
2. «Identifiers» › un **Services ID** (por ejemplo `com.tudominio.trinchera`)
   con «Sign In with Apple» activado; en «Configure» elige el App ID anterior y
   añade el dominio `blue-snake-656209.hostingersite.com` y las **Return
   URLs** `https://blue-snake-656209.hostingersite.com/` y
   `https://blue-snake-656209.hostingersite.com/prueba/` (exactas, con la barra final).
3. El identificador que va en `apple` es el del **Services ID** (no el del App
   ID). Si Apple pide verificar el dominio con un archivo, ese archivo va en
   `.well-known/` de la raíz.

Con la ventana emergente de Apple solo se usa el token de identidad: no hace
falta la clave `.p8` ni el «client secret».

## Publicarlo en la web (Hostinger u otro hosting)

El juego son ficheros estáticos. La **tabla global de rangos** y las
**cuentas** de la web usan además un PHP pequeño (`api/rangos.php`,
`api/cuentas.php` y sus piezas comunes en `api/comun.php`; PHP 8 + PDO con
SQLite o MySQL); sin él, el juego funciona igual, sin cuentas, y el rango se
guarda en cada navegador.

**Con Git (Hostinger), en dos pasos.** Hostinger despliega la rama `main` en
la raíz de la web (hPanel → Avanzado → Git, con despliegue automático por
webhook). La web sirve el juego **empaquetado en un solo archivo**
(`index.html` con su JavaScript y su CSS dentro, de `dist/web/`), que carga
mucho antes que los ~90 módulos de desarrollo y no puede mezclar versiones con
la caché de la CDN. Va dentro del propio repositorio:

```bash
bash herramientas/hostinger.sh prueba       # → carpeta prueba/  (https://tu-web/prueba/)
bash herramientas/hostinger.sh produccion   # → carpeta web/ (la raíz): lo mismo validado en prueba
```

- **`prueba`** empaqueta, copia `dist/web/` a `prueba/` con su propia copia de
  `api/` (y por tanto su propia base de datos, `trinchera-rangos-prueba.sqlite`),
  hace un commit y sube la rama actual y `main`. Se valida en
  `https://tu-web/prueba/` (Ajustes muestra la compilación).
- **`produccion`** copia byte a byte lo de `prueba/` a `web/` (también su
  `api/`, a `web/api/`), hace un commit y sube. Después, **purga la caché de
  la CDN** en hPanel.
- El `.htaccess` de la raíz sirve `web/index.html` en `/` (la dirección no
  cambia) y los `mapas-*.json`, `mini-*.png`, `arte-*.js` y `taller-*.js` que pide desde `web/`. La API
  de producción (`/api/…`) es **`web/api/`**, la copia que se validó en
  prueba, con la base de datos de la raíz; la carpeta `api/` de la raíz es la
  de desarrollo (cambia con cada subida a `main`) y solo responde si en
  `web/api/` falta el archivo. Para saber qué copia contesta:
  `curl -sI 'https://tu-web/api/rangos.php?temporada=2026-6' | grep -i x-trinchera-api`
  (`produccion <compilación>`; sin cabecera, es la de desarrollo). El `index.html` de desarrollo de la raíz no se sirve: quien
  lo pida a mano va a `/`. Tampoco se sirven `.git`, `tests/`, `herramientas/`,
  `docs/` ni los `.md`. Los HTML se revalidan siempre (`no-cache`) y los mapas
  llevan su huella en el nombre, así que se guardan un año (`immutable`).
- `web/` y `prueba/` están marcadas en `.gitattributes` como generadas (sin
  diferencias línea a línea). Las antiguas ramas `hostinger` y
  `hostinger-prueba` ya no se usan.
- Cuando hay una versión nueva publicada, la entrada a una sala lo detecta
  comparando el sello de compilación (`<meta name="trinchera-build">`) y
  recarga sola.

**A mano:** sube `dist/dominia.html` como `index.html` a la carpeta que quieras
(todo en uno), o el contenido de `dist/web/` (más ligero en cada versión).

**Tabla de rangos en Hostinger**: `api/rangos.php` va con la web (en `main`, y
su copia en `prueba/api/`) y **no hace falta configurar nada**: la primera
vez crea una base de datos SQLite **fuera de `public_html`** (junto a esa
carpeta, donde la web no la puede servir): `trinchera-rangos.sqlite`, y
`trinchera-rangos-prueba.sqlite` para el despliegue de `…/prueba/`. Para
comprobarla, abre `https://tu-web/api/rangos.php?temporada=2026-6`: debe
responder `{"filas":[]}` (o las filas que haya). El registro de partidas en
línea (`api/partidas.php`, C5) usa la misma base de datos y tampoco pide
configuración: `https://tu-web/api/partidas.php?temporada=2026-6` responde
igual.

**Con MySQL en su lugar** (opcional, para mucho tráfico):

1. En hPanel → Bases de datos → MySQL, crea una base de datos y su usuario.
2. Crea, **fuera de `public_html`** (en la carpeta de tu usuario, junto a
   `public_html`), el archivo `trinchera-config.php`:

   ```php
   <?php return [
     'dsn'  => 'mysql:host=localhost;dbname=uXXXX_trinchera;charset=utf8mb4',
     'user' => 'uXXXX_trinchera',
     'pass' => 'la contraseña del usuario',
     'sal'  => 'una cadena larga al azar',
   ];
   ```

3. Las tablas se crean solas la primera vez; desde entonces se usa MySQL en
   vez de la SQLite.

Cada navegador tiene un id y un secreto aleatorios; el servidor guarda solo el
hash del secreto, limita las escrituras (una cada 8 s por jugador y 120 por hora
por conexión), valida los datos y rechaza cambios de rango que no cuadran con
las partidas jugadas. Para probarla en local:
`TRINCHERA_DSN=sqlite:/tmp/rangos.db php -S localhost:8000` (los tests lo hacen
solos si hay PHP).

**Cuentas** (`api/cuentas.php`, misma base de datos y misma configuración):
tablas `cuentas`, `cuenta_proveedores` (Google y Apple: proveedor y sujeto → cuenta),
`sesiones` y `perfiles` (con versión). Contraseñas con `password_hash`; el
token de sesión es aleatorio y el servidor guarda solo su sha-256 con la sal;
las sesiones caducan a los 180 días sin uso; límites de 10 cuentas nuevas por
hora y conexión, y de intentos de entrar por conexión y por correo; perfiles de
64 KB como mucho; mismo mensaje si el correo no existe o la contraseña no es.
El token va en el cuerpo JSON (Hostinger quita la cabecera `Authorization`).
Cada cuenta se puede borrar con `borrar_cuenta` (token y contraseña: se va
todo lo suyo, también sus amistades, invitaciones, su ficha pública y su sitio
en el clan, que pasa a otro o se disuelve).

**Recuperar la contraseña** (plan P1-01): `recuperar { email }` responde
siempre lo mismo (no dice si la cuenta existe) y, si existe, manda un correo
con un enlace `#/recuperar/<token>`: token aleatorio de 32 bytes del que se
guarda solo el sha-256 con la sal, de un solo uso, que caduca a los 30 minutos
y anula los anteriores (tabla `recuperaciones`). Límites: 10 peticiones por
conexión y 3 por correo cada hora. `restablecer { token, password }` cambia la
contraseña, cierra todas las sesiones de la cuenta y entra con una nueva. El
enlace se arma con la dirección configurada (`url` en `trinchera-config.php` o
`TRINCHERA_URL`) o con este servidor si su nombre está en la lista de
permitidos (`hosts`), nunca con la cabecera Host del navegador. El correo sale
con `mail()` del hosting desde `no-responder@<dominio>` (o `correo` en la
configuración); en pruebas, `TRINCHERA_CORREO_ARCHIVO` lo guarda en un
archivo. En el juego: «¿Olvidaste la contraseña?» en Entrar, y el enlace (al
abrirlo o pegado en la pestaña) pide la contraseña nueva y se borra de la
dirección.

**Estadísticas anónimas** (`api/telemetria.php`, plan P2-02): solo recuentos
por día de (evento, tramo): modo de partida, tiempo hasta elegir la salida,
casillas al minuto, fundación del ayuntamiento, primera orden de la reserva,
primera mejora y final. Sin cuenta, nombre, IP ni identificador. El cliente
(`src/telemetria.js`) solo manda en la web, con el ajuste «Estadísticas
anónimas» encendido y sin «No rastrear» ni GPC. Se leen en la página del dueño
(`panel.html`).

Para comprobar las cuentas:
`curl -X POST -d '{"accion":"proveedores"}' https://tu-web/api/cuentas.php`
debe responder `{"proveedores":[]}`.

**Amigos y clanes** (`api/social.php`, con el token de la cuenta). Las piezas
internas (`api/sesion.php` y `api/social-comun.php`) no se sirven. Tablas:

- `publicos`: la **ficha pública** de cada cuenta. Es lo único que ven los demás:
  nombre de la nación, nivel, título, emblema, marco, estandarte, color del
  nombre, victorias, partidas y liga; nunca el correo ni las monedas. Guarda
  también su código de amigo y cuándo se le vio por última vez.
- `amistades`: pendiente o aceptada.
- `invitaciones`: a una sala, duran 10 minutos.
- `clanes`: nombre y etiqueta únicos.
- `clan_miembros`: con su rango.
- `clan_solicitudes`.

- `perfiles_publicos`: el **perfil público** (`#/jugador/<código>`): nivel,
  rango militar, aspecto, cifras, medallas, las dos ligas, estilo de juego y las
  últimas 10 partidas (solo puesto, mapa, duración, territorio, modo y PL); como
  mucho 16 KB, limpiado campo a campo. `visible` 0 si el jugador lo oculta.

Acciones: `ficha` (sin sesión: el perfil público de un código; 404 igual si no
existe que si es privado; límite por IP), `ficha_guardar` (la ficha y, con
`perfil` y `publico`, el perfil público), `social` (todo de una vez, y te marca en línea con
«menú», «sala» o «partida»), `buscar`, `amigo_solicitar` (por código),
`amigo_responder`, `amigo_quitar`, `invitar`, `invitacion_borrar`, `clanes`,
`clan_ver`, `clan_crear`, `clan_unirse`, `clan_cancelar`, `clan_responder`,
`clan_salir`, `clan_expulsar`, `clan_rol` y `clan_editar`.

Límites de uso por cuenta:

- 40 solicitudes de amistad por hora;
- 200 amigos y 50 solicitudes sin responder;
- 5 clanes fundados al día;
- 5 solicitudes de clan pendientes;
- búsquedas.

Las búsquedas no aceptan comodines. El límite de cuentas nuevas por conexión
se puede cambiar con la variable `TRINCHERA_REGISTROS_HORA` (los tests la
suben).

Fuera del enlace de Claude y sin cuenta, el perfil y la clasificación general
se guardan en cada navegador; el multijugador entre ordenadores va por el
servidor de salas público.

## Economía, capital y lugares de interés (doc-1.6 a doc-1.9)

Versión de reglas `doc-2.13` (`doc-2.13`: órdenes de lote para construir o mejorar varios edificios a la vez, sin cambiar precios ni reglas; perfiles `clasico-25` y `trinchera-23`. `doc-2.12`: un desembarco en la zona de una capital choca antes con su reserva, una capital con reserva no cae por cerco, el número de orden de la reserva va por puesto y la partida termina si las últimas naciones caen a la vez; perfiles `clasico-24` y `trinchera-22`; `doc-2.11`: las murallas de la capital nacen pequeñas, 3·RES de radio, y crecen con cada nivel del ayuntamiento hasta las 10·RES de siempre al nivel 6; perfiles `clasico-23` y `trinchera-21`; `doc-2.10`: los jugadores también tienen su ayuntamiento fundado al empezar, donde se desplegaron, y la primera mudanza no espera; perfiles `clasico-22` y `trinchera-20`; `doc-2.9`: ciudad y puesto desde el nivel 0, botín del 60 % al eliminar y colonias con tope de oro; perfiles `clasico-21` y `trinchera-19`; `doc-2.8`: la victoria por dominio hay que aguantarla 30 s, con avisos al 35 % y al 45 %, y las guerras van más deprisa en la segunda mitad, ×1 a ×1,35 entre los minutos 6 y 10; perfiles `clasico-20` y `trinchera-18`; `doc-2.7`: el relleno de tierra libre recupera su ritmo a mitad de partida, rampa de `growPace` de 0,8 a 1 entre los 90 y los 150 s; perfiles `clasico-19` y `trinchera-17`; `doc-2.6`: expansión orgánica y mapas con relieve más fino, ver arriba; perfiles `clasico-18` y `trinchera-16`; `doc-2.5`: coste de conquista según el suelo, victoria al 50 %, puestos tomados que se derriban, zona arrasada por las bombas, ayuntamiento que desbloquea los edificios y se puede mudar, sin pueblos; perfiles `clasico-17` y `trinchera-15`; `doc-2.4`: fábricas con 3 conexiones, trenes que rinden menos, oro de las capitales decreciente, pueblos hasta 1M y mejora tocando el edificio; perfiles `clasico-16` y `trinchera-14`; `doc-2.3`: los puntos estratégicos y los lugares de interés tienen guarnición, ×5, y hay que pagar oro para activarlos; perfiles `clasico-15` y `trinchera-13`; `doc-2.0`: mapas a `RES` 4 con las fórmulas por superficie; `doc-2.1`: edificios más juntos, a 3 · `RES`, y ajuste al hueco libre más cercano; `doc-2.2`: el banco de la capital se asedia antes de poder entrar en su zona, y la zona se ajusta al terreno; perfiles `clasico-14` y `trinchera-12`; la capital la funda cada jugador desde `clasico-11` y `trinchera-10`); `doc-1.6`
trajo la economía, la capital y los lugares; `doc-1.7`, el banco de tropas,
murallas, afueras y escudo más fuertes, antimisiles mucho más eficaces y
colonias que no se quedan sin tropas; `doc-1.8`, la capital hasta el nivel 12
con coste en oro y tropas, premios por nivel y murallas que dependen del banco;
`doc-1.9`, colonias que frenan al pasar del 80 % de la nación media —ritmo ×
(80 % media / casillas)², como poco ×0,15— y cercan bolsas de un cuarto del
tamaño, para que no encabecen la clasificación: a los 60 s una colonia media
sigue teniendo ~80 % de lo de una nación, pero ninguna adelanta a las mayores): en línea,
versiones distintas no juegan juntas. Todo está en `MECH` (`mecanicas.js`) y
en `src/lugares.js`.

- **El territorio produce.** Oro por turno = `taxK × casillas^0,55` (casillas
  del documento, el mundo de 2000 × 1000): 1.000 casillas dan +44, 20.000 dan
  +232 y medio mundo (~300.000) +1.030 por turno, diez veces el oro base. Las
  colonias, la mitad. Antes el oro pasivo era fijo y con medio mundo apenas se
  ganaba más que al empezar. Regla `taxes` (activada por defecto).
- **Capital amurallada.** Cada nación de la IA nace con su capital donde se
  despliega; **cada jugador la funda él mismo** como un edificio más («Fundar
  capital», gratis y al momento, donde quiera de su territorio, en cuanto
  empieza la conquista) y, **hasta tenerla, no puede construir nada** (las
  colonias no tienen). El punto estratégico de su capital va con ella. Desde
  `doc-1.7`, mucho más dura:
  **murallas** hasta 10·RES casillas alrededor (antes 7; desde `doc-2.11`
  empiezan en 3·RES y llegan a 10·RES al nivel 6), donde conquistarte
  cuesta ×6 de tiempo y bajas (+0,4 por nivel; antes ×4), y **afueras** hasta
  17·RES, a ×2,5 (+0,1 por nivel). Desde `doc-2.2` solo cuenta como zona tu
  territorio unido a la capital por tierra, y antes hay que vaciar su banco
  (ver «Asedio de la capital»). Las
  bombas matan tropas pero no arrasan ni la casilla ni lo que hay dentro de
  las murallas, y la capital tiene su **escudo antimisiles** (como una batería
  sin construirla: 26·RES de alcance, 80 % de acierto, salvas de 2
  interceptores, +1 cada 3 niveles). **Una sola mejora** desde la barra (sin
  elegir sitio, tecla Z): cada nivel da +25 % del oro pasivo, +15 % de
  capacidad del banco de tropas y murallas más fuertes; cuesta 150k × 1,75^n y
  tarda (una obra a la vez, hasta nivel 10). Así no hace falta llenar el mapa
  de edificios. Si cae, quien la toma se lleva el 20 % del oro del dueño más
  250k y la mitad de las tropas de su banco, y la nación la refunda al final
  del turno en su mejor ciudad (o cerca del centro de su territorio) con la
  mitad de los niveles y el banco vacío. Alrededor de la capital se puede
  construir (solo aparta 3 casillas). Regla `capitals`.
- **Banco de tropas** (`doc-1.7`). La capital guarda soldados: **Guardar**
  (o **X**) mete la fuerza de ataque elegida y **Sacar** (o **Mayús + X**) lo
  devuelve todo a tus soldados al momento. Lo guardado no ataca, no cuenta
  para el techo y no frena la regeneración (que es más rápida hacia el 42 %
  del techo: guardar lo que sobra te hace regenerar más). Caben el 30 % del
  techo de tropas más un 15 % por nivel de la capital. Con tus tropas al tope
  (97 %), la capital sigue **reclutando hacia el banco** a la mitad del ritmo
  máximo de regeneración. Desde `doc-2.2` es la **guarnición** de la zona de
  la capital (ver «Asedio de la capital»). Es una
  orden más del multijugador (`bank`, con `op` «in»/«out»); en el cooperativo
  con roles la da el mando militar.
- **Reserva del ayuntamiento** (plan de pulido P0-01; el banco de tropas con
  nombre nuevo). Una sola ficha (`src/reserva-ui.js`), que se abre desde el
  botón «Reserva» del ayuntamiento, la píldora «Reserva» de la barra de arriba
  (ordenador) o las propias tropas: **disponibles** (atacan y defienden) y **en
  reserva** por separado, su ocupación, **Guardar / Retirar** con cantidad
  (25 %, 50 %, Todo o deslizador) y una **vista previa** de disponibles,
  reserva y próximo envío con la fuerza de ataque (con trabajadores, ya con el
  reparto del turno siguiente). El botón dice la cantidad o, deshabilitado, el
  motivo (sin fundar, llena, vacía, sin soldados, fuera de partida); mientras
  la orden espera su turno dice «Guardando…» y después el **resultado real**
  del motor («Guardados 1,6k soldados», «solo cabían…»). En el ordenador sale
  sobre el ayuntamiento; en el móvil, panel inferior que deja ver el mapa (se
  cierra con ✕ o Escape, sin tocar el mapa). X guarda el 25 % y Mayús+X retira
  todo, como antes. El motor es la única fuente: `game.bankStatus(p)` y
  `game.bankPreview(p, op, n)`; la orden admite cantidad exacta (`amount`,
  entera y positiva; se ajusta a lo que cabe o hay, y lo dice) y número de
  orden (`seq`: una orden repetida —doble clic, tecla a la vez, la red— se
  aplica una sola vez) y deja su resultado en `p.bankLast`. Si el techo baja
  por debajo de lo guardado, se conserva pero no cabe más. Pruebas B01–B07 en
  `tests/reserva.test.js` (y B07–B08 en el navegador: dos clientes, giro).
- **Pueblos:** ya no existen (doc-2.5). En su lugar, el ayuntamiento desbloquea
  los edificios por nivel (ver «Ayuntamiento que desbloquea»).
- **Puertos.** Lanzan **pesqueros** (tantos como su nivel, hasta 3) a sus
  caladeros cercanos (hasta 4 por puerto, con la ruta guardada): pescan 10 s y
  vuelven con (6.000 + 300 × casillas) de oro, +25 % por nivel del puerto. Los
  **mercantes** salen bastante más a menudo (probabilidad base 1/30 en vez de
  1/100) hacia puertos de otros países (cobráis los dos) y, si no hay ninguno a
  mano, a uno propio (el 60 %, solo el dueño).
- **Lugares de interés.** Medallones del color de su premio, con un halo que late, en tierra libre (uno cada ~81.000
  casillas de tierra, entre 6 y 30). Quien los conquista y paga su activación (doc-2.3) se lleva el premio:
  tesoro (150k + 30 s de sus ingresos), mercenarios (+20 % de tropas), granero
  (+60 % de crecimiento 60 s), forja antigua (ataques un 30 % más baratos 45
  s), ruinas (+4 % de oro para siempre) o fortaleza olvidada (+5 % de techo
  para siempre). Reaparecen en otro sitio al cabo de 1-2 min; cuando ya no
  queda tierra libre, dentro de algún país (un objetivo por el que pelear). Las
  colonias no los cobran. De cerca llevan una etiqueta con lo que dan
  («+20 % tropas») y, más de cerca, su nombre; su ficha dice qué dan, cuánto
  dura y cómo se consigue.
- **Bots:** mejoran su capital (también para desbloquear lo que quieren construir) y se llevan los lugares al
  expandirse. Con el banco: guardan una cuarta parte de sus soldados cuando van
  por encima del 90 % del techo y lo sacan todo si están en guerra (atacando o
  atacados) con menos del 30 %.

En pantalla:

- **Frontera roja donde se lucha:** en cada ataque contra un país o una
  colonia, las dos casillas a cada lado de la línea de frente se pintan de
  rojo en la propia capa del territorio (más intenso si es tu combate). Se
  actualiza cada 3 turnos y solo repinta las casillas que entran o salen del
  frente: no cuesta nada en cada fotograma.
- **Destino de los barcos:** cada lancha marca dónde va a desembarcar con una
  diana que late (roja si viene a por ti) y la ruta que le queda, discontinua.
- La **capital** se ve siempre (más grande, con su bandera en la torre); su
  muralla, un anillo almenado (la tuya en cuanto se distingue; las demás, de
  cerca). Los **pesqueros** son barquitas de madera con la franja de su dueño
  y, faenando, la red echada.
- **Tooltip** más pequeño y simple (quién, tropas y territorio; debajo, solo el
  edificio, las murallas o la defensa, el lugar de interés y la estimación del
  próximo envío) y escala con el zoom (del 80 % alejado al 110 % de cerca).
- **Colores:** paleta de 108 (36 tonos × 3 luces); con 90 naciones casi no se
  repite ninguno (88 distintos) y las vecinas siguen distinguiéndose. Las
  colonias, más tenues y con frontera suave.
- **Sonidos de captura:** al conquistar un país con muchos edificios sonaba la
  campana o el yunque de «edificio terminado» por cada uno capturado (contaba
  los edificios activos). Ahora solo suena al terminar una obra tuya; las
  capturas se avisan una vez por turno («Has capturado 7 edificios») y los
  sonidos que llegan en ráfaga se espacian y bajan de volumen.

Rendimiento (partida del mundo con 90 naciones y 300 colonias, 5,5 min en
Node): 3,9 ms por turno de media y ningún turno por encima de 40 ms (refundar
una capital llegaba a 150 ms: ahora busca en espiral desde el centro del país,
con la frontera como alternativa). Los bots reutilizan el resumen de sus
vecinos hasta 10 turnos (la interfaz tiene su propia caché, para no cambiar
lo que deciden y desincronizar una partida en línea) y las rutas de los
pesqueros se guardan. En el dibujo, las insignias de nivel de los edificios
se pintan una vez y se reutilizan.


### La capital hasta el nivel 12 (doc-1.8)

- **Mejorar cuesta oro y tropas, cada vez más:** oro 150k × 1,62^nivel (del
  1.º, 150k, al 12.º, ~30M; ~79M en total) y tropas (6 % + 3 % × nivel) de tu
  techo, que salen de tus soldados. Tarda 5 s + 1,5 s por nivel. Hasta el
  **nivel 12**, muy difícil. Cada nivel da +20 % de oro pasivo, murallas +0,4
  y **mucho más banco**: cabe techo × (0,3 + 0,15 n + 0,01 n²), del 30 % a
  nivel 0 al 354 % a nivel 12.
- **Premios por nivel** (`MECH.capital.perks`), que se ven por adelantado en
  su ficha: 3, 6 y 9: +1 disparo del escudo; 4: afueras 3 casillas más
  amplias; 5: +10 % de crecimiento; 7: +1 barco de transporte; 8: murallas 2
  casillas más amplias; 10: +10 % de techo; 11: +25 % de oro de mercantes,
  trenes y pesqueros; 12, **ciudadela dorada**: +50 % de oro, murallas ×1,25
  y +1 disparo.
- **El banco defiende** (`doc-1.8` a `doc-2.1`): dentro de las murallas,
  defensa ×(6 + 0,4 n) × (1 + 0,6 × banco / techo). Desde `doc-2.2` ya no
  multiplica las murallas: es una guarnición que hay que vaciar (abajo).
- **Murallas como frontera de píxeles:** en el mapa, un anillo de casillas
  (solo las tuyas) con almenas, del metal de su nivel, de 2 a 4 casillas de
  grueso según lo que guardes (40 % y 150 % de tu techo), y las afueras como
  un punteado de tu color. Se pinta a una casilla por píxel en un lienzo
  aparte (se rehace cada segundo) y se escala sin suavizar.
- **Emblema que se dora:** la capital es un escudo de metal con tres almenas
  arriba (el relieve de una muralla; antes, un medallón redondo) y el castillo
  en relieve: piedra (0), bronce (1-2), plata (3-5), oro (6-8), oro real
  (9-11) y ciudadela dorada (12, con corona). Desde bronce, un resplandor que
  late; desde plata, un brillo que lo cruza; desde oro, chispas; a nivel 12,
  rayos que giran. El mismo emblema en el mapa, en el panel y en el botón de
  mejorar (`src/capital-tier.js`, `drawCapitalEmblem` y `drawCapitalFx` en
  `src/icons.js`). Bajo la capital, una pastilla con las tropas del banco.
- **Panel del ayuntamiento** (`src/ayuntamiento.js`; antes, la mejora era un
  botón más de la barra de Economía y el banco un bloque aparte): abajo a la
  izquierda, con su emblema animado y el nivel, «Nivel N · metal» y 12
  piezas (las de premio, marcadas), un **botón grande** que según el momento
  dice «Fundar ayuntamiento» (late), «Mejorar a nivel N» con su coste en oro y
  tropas (dorado si puedes; si no, lo que falta y una barra de cuánto oro
  tienes), «Subiendo a nivel N…» con su avance o «Nivel máximo»; tres chips
  (oro pasivo, murallas y banco) y «Guardar» / «Retirar». **Popups pequeños**
  al pasar el ratón (o al tocar un chip): qué da el siguiente nivel, cuánto
  cuesta y la tecla, qué hacen las murallas o el banco. **«Más»** despliega
  el siguiente nivel en antes → después, los tres premios que vienen, cómo
  funciona el banco y «Todos los niveles y premios», que abre la ficha entera.
  En el móvil es una fila (emblema, botón grande, Guardar y «Más») encima del
  panel de abajo; «Más» la abre entera. La tecla Z sigue mejorando. Al tocar
  el emblema se abre o cierra «Más»; la **ficha** entera tiene: nivel en 12 piezas, el botón «Mejorar a nivel N» con su
  coste (oro, tropas y tiempo, o lo que falta), el siguiente nivel en antes →
  después y los 10 premios (✓ conseguidos, ★ el siguiente, 🔒 los que vendrán).
- **Bots:** solo mejoran la capital si tienen más de la mitad de su techo.

### Guarnición y activación de los lugares estratégicos (doc-2.3)

- **Guarnición.** Cada punto estratégico que no es capital (núcleo industrial,
  puerto clave, paso de montaña) y cada lugar de interés marca un círculo de
  radio `POI.garrisonRadius` (4·RES casillas) en `game.garrison` (un
  `Uint8Array` que cuenta cuántos tocan cada casilla). Conquistar una casilla
  de la guarnición cuesta **×5** (`POI.garrisonMult`) en tiempo y bajas, en
  tierra libre y contra otra nación (aparece en el desglose de defensa como
  «guarnición»). En el mapa, un anillo discontinuo del color del tipo.
- **Activación.** Al tomar un punto o un lugar no da nada: hay que pagar
  `activationCost` = máx(mínimo × `priceMult`, ingresos de oro de un rato), con
  60 s de ingresos y 40.000 como mínimo en los puntos, y 20 s y 15.000 en los
  lugares. El punto guarda quién lo pagó (`pt.active`). Si cambia de dueño, se
  desactiva y el nuevo dueño también tiene que pagar. El lugar guarda su dueño
  pendiente (`lg.owner`; si aparece dentro de un país que no es colonia, ya es
  suyo sin activar). Al pagarlo, su dueño se lleva el premio, desaparece su
  guarnición y sale otro en otro sitio. Las colonias no activan nada.
- **Interfaz.** Lo tuyo sin activar lleva debajo, en el mapa, un botón 💰 con
  su precio (dorado y latiendo cuando te llega el oro, gris si no): se paga
  pulsándolo, y ya activo aparece arriba a la derecha (desde `doc-2.4`; antes
  también salía allí en gris). La intención es `{ type: 'activate', what:
  'point' | 'lugar', id }`, así que también vale en línea. Los bots activan lo
  suyo cuando tienen 1,4 veces el precio (`_activateSpots`).

### Ayuntamiento que desbloquea, suelo, bombas y relevo (doc-2.5)

- **El ayuntamiento desbloquea los edificios** (`UNLOCK_LEVEL` en
  `src/config.js`; `Game.lockedBy`): recién fundado está a nivel 0. **Desde
  el principio** (desde `doc-2.9`; antes, a nivel 1): ciudad y puesto defensivo. **2:** puerto (y
  buque). **4:** fábrica. **5:** antimisiles. **6:** silo y bomba atómica.
  **8:** bomba H. **12:** MIRV. Sin capitales en la partida, todo abierto. En
  la barra, lo bloqueado sale en gris con «🔒 Nv N»; la ficha y el Arsenal lo
  dicen, y el aviso de subida de nivel lista lo que se abre. Los bots suben el
  ayuntamiento cuando quieren algo que aún no tienen. **El pueblo ya no existe.**
- **Panel del ayuntamiento** rediseñado: camino de 12 niveles con el icono de
  lo que desbloquea cada uno, el siguiente desbloqueo a la vista, el coste en
  dos fichas (oro y tropas; lo que falta, en rojo) y las cifras con su nombre.
- **Mudar el ayuntamiento** (orden `moveCapital`): gratis, a una casilla tuya
  libre; conserva nivel, banco, escudo y su punto estratégico. Después, **3
  minutos** sin poder moverlo (`CONFIG.capitalMoveCooldown`, 1800 turnos); el
  botón «Mover» muestra la cuenta atrás.
- **Subida de nivel:** rótulo dorado en el centro, sin recuadro, con un
  destello horizontal, al estilo de los RPG.
- **Suelo con coste** (`src/suelo.js`, compartido por el dibujo y la
  simulación, así que lo que ves es lo que pagas): **hierba ×0,9** (el ritmo de
  la antigua llanura), **tierra ×1**, **roca ×1,2** y **nieve ×1,4**, en tiempo y
  en bajas. El tooltip de la tierra libre dice su suelo («Roca ×1,2»).
- **Victoria al 50 %** de la tierra (antes 70 %); los perfiles guardados se
  migran una vez.
- **Puestos defensivos:** el del enemigo que tomas se **derriba** (no te lo
  quedas); el resto de edificios se captura como antes.
- **Bombas:** estela de humo larga que se desvanece, caída al rojo vivo con
  cola de fuego y mira de impacto, rescoldos; la zona de impacto queda
  **arrasada** (rojiza, `Game.scorched`) y sin dueño hasta que alguien la
  reconquiste.
- **Relevo del anfitrión:** si el anfitrión se va (de la sala o de la
  partida), el siguiente de la lista toma el relevo y la partida sigue para
  todos, sincronizada (`NetSync`, mensajes `relevo` y `anfitrion`).
- **Clan** en su propia página con botón en la cabecera; **Perfil** con cinta
  de cifras; **banderas**: los países del mundo primero, por continentes.

### Economía de las fábricas, final de partida y mejoras (doc-2.4)

Medido en el mundo con 60 naciones y 30 colonias (`oro-final`, 20 minutos de
partida): el líder pasaba de ~930k de oro por segundo con el 58 % del mundo,
casi todo de trenes (34,6M por minuto con 57 fábricas y más de 300 vías) y de
los bonos sobre el oro pasivo (+350 %: +5 % por cada capital sin tope y los
pueblos a 400k comprados por cientos). Ahora, a igual punto, ~270-300k/s:

- **Fábricas:** como mucho **3 conexiones** cada una (`railMaxPerFactory`, antes
  12): las 3 estaciones más cercanas, contando los enganches a vías.
  Cada tren da **8k** (propia o neutral) y **25k** en una estación aliada (antes
  10k y 35k); cada fábrica más da +10 % de trenes (antes +20 %; como mucho
  ×2,5, antes ×4), y con `n` fábricas cada tren rinde `1 / (1 + 0,03 (n − 1))`.
- **Capitales:** el oro de las que controlas crece cada vez menos:
  `5 % × n / (1 + 0,08 n)` (10 → +28 %, 40 → +48 %; el crecimiento sigue a +5 %
  cada una).
- **Pueblos:** su precio sube hasta 1M (antes 400k).
- **Mejoras:** tocar un edificio tuyo (no en modo construir) abre su ficha
  (`ownedCard`): su nivel, lo que gana con el siguiente (el antimisiles:
  alcance, disparos, acierto y recarga) y «Mejorar». Tocar junto a un edificio con el mismo tipo
  elegido mejora el tuyo más cercano de ese tipo (antes, el primero de
  cualquier tipo que hubiera cerca).
- **Vías y trenes:** vías finas (balasto tenue, dos carriles y, de cerca,
  traviesas; las de otros, más transparentes) y trenes más pequeños, con
  locomotora del color del dueño, cabina, chimenea y faro, y dos vagones
  (sprite por color y tamaño).
- **Oro en pantalla sin amontonarse:** los «+oro» de trenes y pesqueros se
  suman con el que haya cerca (como mucho 5 a la vez, `fx.goldLabel`), y los
  mercantes ya no ponen un aviso cada uno: uno por minuto con el total.
- **Sin mejoras automáticas:** los edificios solo suben de nivel cuando lo
  pide el jugador (tocándolo y «Mejorar», o con el mismo edificio elegido
  sobre él). Hubo unas horas en que desde el nivel 2 se pagaban solos y
  parecía que el oro bajaba sin motivo: se quitaron del todo.
- **Rendimiento al final de la partida** (medido con 15 naciones, ~800
  edificios, ~150 mercantes y ~60 buques, minuto 14 del mundo): la simulación
  pasa de 5,4 a ~3 ms por turno (los buques miran la distancia antes que si es
  enemigo, los puestos defensivos descartan los lejanos sin buscar su nivel, la
  caché de rutas por mar ya no se vacía entera y los bots repasan sus vecinos
  cada 2 s); el dibujo, la sombra de los edificios va dentro de su imagen, los
  barcos se pintan desde imágenes por dueño, tamaño y rumbo (32) mientras no
  crecen con el zoom, de lejos los edificios de los demás son puntos de su
  color, la viñeta solo pinta el borde y las traviesas de las vías solo de
  cerca. Si aun así el equipo va a más de ~33 ms por fotograma con la
  resolución al mínimo, se bajan solos los efectos (antes solo en el móvil).
- **Competitivo:** tu tarjeta, las de tu escuadra y las filas de la sala
  encontrada llevan el marco de su liga (color, brillo y, desde Diamante, un
  destello que lo cruza).
- **Ayuntamiento:** cada subida de nivel sale en el centro de la pantalla con lo
  que otorga (oro, banco, murallas y premio), sin tapar los clics.
- **Bonos arriba a la derecha:** debajo de cada emoji, el temporizador (m:ss); la
  capital, su nivel.

### Asedio de la capital y su zona (doc-2.2)

- **La zona de la capital** es tu territorio a 17·RES casillas o menos de ella
  **unido a la capital por tierra tuya** (búsqueda en anchura desde la
  capital): las murallas hasta 10·RES y las afueras hasta 17·RES. Lo que queda
  al otro lado del mar, de un río o de un vecino no cuenta, así que la zona se
  ajusta a la costa y a las fronteras. Se guarda como una máscara en la capital
  (`cap.zone`) y se recalcula cada 20 turnos (repartidas entre capitales) o al
  mejorarla; el dibujo y el panel solo la leen.
- **Asedio:** mientras el banco tenga tropas, ningún ataque puede tomar una
  casilla de la zona: esas casillas se apartan del frente y, en cada turno, el
  banco y el atacante pierden lo mismo, `máx(10, 2 % del ataque × ritmo
  PvP)`, sin pasar de lo que quede en el banco ni en el ataque
  (`MECH.capital.siegeRate` y `siegeMin`). Cuando el banco llega a 0, el
  ataque entra en la zona casilla a casilla con las murallas y las afueras de
  siempre. Fuera de la zona, el ataque sigue normal. Avisos al empezar el
  asedio («Asedian tu capital») y al vaciarse el banco, y chispas de combate
  en la capital mientras dura.
- **En el mapa:** la muralla sigue el borde de la zona solo por donde tu tierra
  continúa (no por la costa), de 2 a 4 casillas de grueso según el banco y más
  apagada si está vacío; almenas por fuera; el borde de las afueras, punteado
  solo donde toca a otro dueño; y un tinte dorado suave dentro (más fuerte
  dentro de las murallas).
- **Nivel en la bandera:** junto al nombre de cada nación con capital, un
  escudo dorado pequeño con el nivel de su capital (su «ayuntamiento»).

## Reglas

| Concepto | Cómo funciona |
|---|---|
| Reglas personalizables | Colonias o bots débiles (automático según el mapa, o de 0 a 300), oro inicial (0 a 10M), modo de victoria (dominación, capitales, economía o supervivencia), victoria al 50/70/90 % en dominación, crecimiento de tropas, ingresos de oro y precios de los edificios (×0,5, ×1 o ×2), tregua inicial (sin, 1, 3 o 5 min: nadie puede atacar a otras naciones ni lanzar misiles, pero sí expandirse y conquistar colonias; se ve una cuenta atrás), límite de tiempo (sin, 10, 20 o 30 min: al acabar gana quien tenga más territorio; el reloj marca lo que queda) y qué está permitido: misiles y antimisiles, buques de guerra, alianzas, desembarcos y fábricas con sus trenes. Las mismas en «Contra la IA» y en la sala multijugador, donde las ve todo el mundo en el resumen; en la sala, además, el cooperativo por parejas (con roles opcionales). |
| Despliegue | Los primeros 30 s haces clic donde quieres empezar (puedes cambiarlo). Arriba, un panel con un reloj y una barra que se vacía (ámbar en los últimos 10 s, rojo en los últimos 5; verde cuando ya has elegido) y «Elegir por mí»; los últimos 5 s, cuenta atrás grande con un «tic» por segundo. Si no eliges, se te asigna un sitio. Cada nación es su zona inicial: un disco de casillas (52, filas de 4-6-8-8-8-8-6-4) con un aro de una casilla en su color y el interior teñido y translúcido sobre el terreno; al empezar pasa al estilo normal del territorio. Cambiar de sitio es inmediato y no deja rastro en el sitio anterior. Alejado no se ven las placas de nombre de los bots (solo la tuya, la de otros jugadores y aliados): salen al acercar la cámara o cuando el país se ve grande. **En línea**, donde ha elegido empezar cada rival se marca con un punto de su color, ondas que se abren y su nombre, del mismo tamaño a cualquier zoom y encima de todo; si queda fuera de la vista o debajo del HUD, su insignia va al borde libre más cercano con una punta hacia él. También salen en el minimapa, y el panel del despliegue dice cuántos han elegido sitio y cuántos siguen eligiendo (un punto por rival, relleno si ya tiene sitio). |
| Expansión | Al hacer clic en tierra libre (o en un vecino), tu país crece **en todas direcciones, algo más hacia donde has hecho clic** (el centro se desplaza hacia allí, pero sin brazos finos: las esquinas y huecos se rellenan antes de alargar puntas); otro clic en otra dirección reorienta el avance. En tierra libre las casillas se conquistan **por distancia al centro del país** (con un poco de azar para que el borde no salga recto y algo más tarde en meseta y montaña): todas las naciones crecen **parejas, en círculo**. Los bots se expanden en todas direcciones, con casi la misma parte de sus tropas, y refuerzan la ofensiva cuando se queda sin tropas, así que al empezar crecen a ritmo constante. La forma es limpia de cerca: una casilla casi rodeada por ti (3 o 4 vecinas tuyas) se conquista la primera, y la tierra libre que queda encerrada dentro de tu país pasa a ser tuya sola, así que no quedan casillas sueltas difíciles de clicar.|
| Mapa | Casillas muy pequeñas: `RES` 4 en `config.js` (el mundo, 4000×2000 = 8 M de casillas; antes `RES` 3, 3000×1500: 1,78 veces más píxeles en la misma geografía; el resto de mapas reales y aleatorios en proporción). Las distancias y velocidades de `CONFIG` se adaptan con `RES`. **Las fórmulas del documento que cuentan casillas se pasan a superficie** con `GRID = RES / CALIB_RES` (`CALIB_RES` 3, la resolución con la que se calibraron): el techo de tropas cuenta casillas ÷ GRID², la zona inicial es el disco de radio 4 × GRID (la misma superficie que las 52 casillas del documento: 87 con `RES` 4), y cada casilla conquistada cuesta ÷ GRID de tiempo y ÷ GRID² de bajas (contra otro país, con su densidad por casilla calibrada); los lugares de interés y las colonias van por superficie. Así la partida es la misma, solo con más píxeles: medido en el mundo con 90 naciones, la tierra ocupada a los 30, 60, 120 y 300 s es 52,7/87,6/97,4/99,6 % con `RES` 4 frente a 52,3/86,8/97,4/99,5 % con `RES` 3 (`node --expose-gc herramientas/medir-res.js`). Coste: unos 5-11 ms por turno (antes 4-8) y ~130 MB más de memoria. En el ordenador la capa del territorio pasa a 1 píxel por casilla (la frontera, una casilla). Los mapas reales se regeneran con `node herramientas/mapas.js` y `node herramientas/rios.js`. Las rutas por mar se buscan primero en una rejilla gruesa y luego solo por ese pasillo, así que siguen siendo rápidas. |
| Tropas | Reglas del documento «Especificación técnica: economía, tropas y expansión territorial» (en `src/mecanicas.js`). Empiezas con **52 casillas** (el disco de radio 4 desplazado −0,5; menos si toca el mar o a otro) y **25.000 tropas** (colonias 10.000). **Techo** = 2 × (casillas^0,6 × 1000 + 50.000) + 250.000 por nivel de ciudad terminado (121.411 con 52 casillas). **Regeneración** por turno = (10 + tropas^0,73 ÷ 4) × (1 − tropas ÷ techo): lo más rápido hacia el **42 %** del techo (3.303/s al empezar), 0 en el techo y nunca negativa. Las colonias tienen un tercio del techo y la mitad de regeneración; las naciones de la IA, ×0,5 / 0,75 / 1 / 1,25 de techo y ×0,9 / 0,95 / 1 / 1,05 de regeneración en fácil / normal / difícil / imposible. La **fuerza de ataque** (20 % al empezar) sale de la reserva al momento y la reserva sigue regenerándose. Regla opcional **«Economía con trabajadores»** (variante del documento, sección 07): población = soldados + trabajadores con el deslizador **Reparto** (el cambio es inmediato y no crea ni destruye población) y +1 de oro por turno cada 100 trabajadores. |
| Atacar | Clic en tierra libre o en una nación vecina: se envía el % de tus tropas que marque **Fuerza de ataque**. Repetir el clic refuerza el ataque. |
| Coste | Tierra libre: 3 tropas por casilla, así que te expandes en proporción a las tropas que mandas: con pocas, poco; con muchas, mucho (en el mundo con 90 naciones, hacia el minuto 1 está ocupado un 40 % de la tierra y a los 3 minutos casi toda). Naciones: depende de su densidad (tropas ÷ casillas). Mesetas ×1,4 y montañas ×2 en coste y tiempo. |
| Contraataque | Si dos naciones se atacan a la vez, las tropas de ambos ataques se anulan primero. |
| Retirada | El botón ✕ de un ataque lo cancela; vuelve la mitad de sus tropas. |
| Velocidad de conquista | Cuantas más tropas mandas, más rápido avanzas: en tierra libre según las tropas por casilla de frente, contra una nación según tu superioridad sobre su densidad (hasta ×3,5). |
| Barcos | Clic en una costa sin frontera terrestre: sale un barco de transporte desde tu costa más cercana (máx. 3 a la vez; los puertos no suman). **Hace falta al menos un puerto terminado** (si no, «Necesitas un puerto para mandar barcos»); los bots que quieren cruzar el mar se hacen primero uno. Todos los barcos (desembarcos, buques y mercantes) van un 40 % más lentos que antes (`doc-1.3`). Navegan también por los ríos que llegan al mar (`doc-1.4`): un río sirve para desembarcar en la otra orilla, pero uno que no llega al mar no se navega. Las rutas cruzan los estrechos: si la búsqueda por el pasillo de la ruta gruesa no llega (Ormuz, donde la ruta gruesa cruzaba la península de Musandam), se repite con un pasillo más ancho y, solo si tampoco, sin pasillo (con un tope menor); la ruta gruesa solo une dos celdas si su agua se toca de verdad por el borde (`doc-1.5`; antes podía «saltar» un istmo y obligar a la búsqueda cara). Los mercantes calculan como mucho una ruta nueva por turno (las ya calculadas se reutilizan) y un bot que no encuentra ruta para un desembarco espera 20 s antes de volver a intentarlo; el Bósforo y los Dardanelos se abren al cargar el mapa (con ~13 km por casilla desaparecían y el Mar Negro quedaba aislado). |
| Naciones | Hasta 200 rivales en cualquier mapa (partida rápida: 90). En los mapas reales primero salen los países de verdad, con su bandera y cerca de su sitio real (a menos de 10·RES casillas, en el mejor hueco: con la zona inicial entera, tierra adentro, en llano y separados de los demás; de media a 2-3 casillas de su punto) (mundo 156, Europa 52, África 72, Asia 74, Sudamérica 20, Norteamérica 17, Mediterráneo 35, Oriente Medio 36, Centroamérica 19, Sudeste Asiático 17, Extremo Oriente 12, Asia del Sur 17); si pides más, el resto son naciones inventadas repartidas por el mapa. La IA mantiene sus tropas hacia el 42 % del techo (donde más rápido se regeneran) y ataca con lo que sobra: elige al vecino que mejor puede ganar (pocas tropas por casilla, colonias, naciones ya en guerra con otros, traidores, rencores y el líder si se escapa), remata refuerzando un ataque que se agota, contraataca para anular tus ofensivas grandes (más en difícil e imposible) y los más agresivos pelean mientras se expanden. |
| Colonias | Además de las naciones aparecen colonias («Colonia de…», «Aldea de…», «Misión de…»): tienen menos tropas, cuesta menos conquistarlas, no construyen ni firman alianzas y guardan su oro. Presa fácil al empezar. En tierra libre se expanden casi al ritmo de una nación (`doc-1.4`): mandan una parte de sus tropas en cuanto no tienen expansión en marcha (o la que tienen se queda sin tropas) y avanzan como una nación con un envío normal (6.600 tropas) aunque manden menos. Desde `doc-1.7` **no se quedan sin tropas al expandirse**: mandan el 16-26 % (antes 30-45 %) y pagan ×0,2 de bajas (antes ×0,38), con un ritmo ×0,85 para no crecer más que las naciones. Medido en el mundo: a los 30 s, la mitad de las colonias tenían el ~1 % de su techo de tropas y ahora el ~28 % (las naciones, ~21 %); a los 60 s, un 88 % de las casillas de una nación (antes 51 %). Cada una es distinta (sale de la semilla y su id, sin gastar el azar de la partida): su ritmo va de ×0,8 a ×1,3 y su forma, de redonda a irregular. Hay muchísimas: una por cada 500 casillas de tierra de la rejilla original, hasta 300 (las 300 en el mundo); con menos de 20 rivales, proporcionalmente menos. Se reparten por superficie real (en el mapa del mundo, de proyección Miller, el norte sale estirado: antes ~125 de 300 caían al norte de 60°N y solo ~17 en África, tapada por las zonas de sus 34 países; ahora ~84 y ~43), pueden quedar más cerca de las naciones (24 casillas) que entre ellas y empiezan con su zona inicial entera. |
| Buques de guerra | Se botan desde un puerto propio terminado (máx. 3 por puerto y 1 más por cada nivel extra de puerto; min(1M, 250k × (buques + 1))). Van solos y su zona **se elige al botarlos y ya no se cambia**: con la T, clic en el mar (sale del puerto propio más cercano que dé a ese mar y la vista previa muestra el círculo que patrullará) o en tu costa (patrulla junto al puerto). La zona solo se ve al colocarlo (en la vista previa); en el mapa el buque es un casco con la cubierta del color de su dueño (filo blanco si es tuyo), su estela y su barra de vida, sin aro ni círculo alrededor. A tiro disparan a buques enemigos, hunden transportes de tropas y **capturan** mercantes rivales (pasan a ser tuyos); si un intruso entra en su zona, lo persiguen. No atacan puertos. |
| Barcos de tropas | Con al menos un puerto, salen de cualquier costa tuya. La casilla de desembarco se toma con las mismas bajas que cualquier otra. Dejan una línea fina desde donde salieron (y punteada hasta donde van): todos ven de dónde viene un desembarco. |
| Alerta | Si te atacan por tierra, mar o con un misil, el borde de la pantalla se pone rojo: más rojo y con latido más rápido cuanto más te atacan (tropas frente a las tuyas, número de atacantes, misiles). Desactivable en Ajustes. |
| Tropas a la vista | Cada combate tuyo tiene una tarjeta debajo de la clasificación: quién ataca a quién, tropas del atacante **VS** tropas del defensor, con una leyenda bajo cada cifra («te ataca con» / «tus tropas», «atacas con» / «sus tropas») y una barra de fuerzas. **Roja** si te atacan (van primero) y **verde** si atacas tú; los marcadores del mapa usan los mismos colores. También para desembarcos y misiles (con la cuenta atrás del impacto). Clic en la tarjeta: la cámara vuela al frente y lo marca. En el mapa, cada frente lleva además su marcador de tropas: una pastilla pequeña (15 px de alto, algo translúcida) del lado del atacante, detrás del frente, para que se vea lo que se ataca; las flechas del frente son discretas. |
| Avisos | Arriba a la derecha (bajo las propuestas de alianza), solo lo importante: alianzas y traiciones (de todos), jugadores derrotados (la muerte de los bots no se avisa), las naciones que conquistas tú, barcos y misiles que vienen hacia ti, tu puerto destruido, logros e inicio de partida. Con icono según el tipo; los repetidos se agrupan (×N) y se van solos. La **campana** de la barra guarda los últimos 15 (con su minuto), marca con un punto rojo los que no has visto y deja ocultarlos en pantalla. Las respuestas a tus acciones («Te falta oro», «Buque botado»…) salen como una pista breve encima del panel. |
| Paneles plegables | Clasificación, combates y avisos se pliegan desde su cabecera (se recuerda). Plegados, la clasificación muestra tu puesto, los combates cuántos te atacan y cuántos ataques tuyos hay, y los avisos cuántos nuevos tienes. |
| Clasificación | Por **territorio** (el puesto que cuenta para ganar) o por **economía** (`economicValue`: el oro más lo que costaría levantar hoy sus edificios terminados, buques y mejoras de la capital), con un selector arriba (se recuerda). Corta: los 3 primeros y tú, con su porcentaje de tierra, la meta de victoria (el líder frente a ella; ámbar si se acerca) y «Ver las N naciones» para ampliarla a diez con oro y tropas (se recuerda). Con Mayús también se amplía. Tus aliados salen en verde; las colonias, en gris cursiva; tu nombre, en tu color de nombre. |
| Interfaz en el ordenador | Con pantalla ancha y ratón: arriba a la izquierda, la clasificación en tabla (puesto, nación, tierra, oro y tropas; tu fila siempre, y menos filas si falta altura); abajo a la izquierda, tus cifras y el ataque (con el minimapa encima); abajo en el centro, la barra de edificios (tecla, icono, precio y cuántos tienes); abajo a la derecha, los avisos. Al empezar la conquista, la cámara vuela a tu región. |
| Panel de abajo | Abajo en el centro: la **fuerza de ataque** en una barra (⚔, porcentaje, deslizador y el próximo envío; y el reparto, con la economía de trabajadores) encima de los edificios. El **ayuntamiento** (la capital: fundarla, mejorarla y su banco) tiene su propio panel abajo a la izquierda (ver «Panel del ayuntamiento»), con el minimapa y los botones de zoom encima. Los edificios van en **tres grupos: Economía** (ciudad, puerto, fábrica), **Defensa** (puesto, antimisiles, buque) y **Ataque** (silo y bombas). En el móvil se ven solo los tres grupos (40 px, con un punto si hay algo que puedas pagar); al tocar uno sube una bandeja con sus edificios, nombre y precio, y al elegir uno se cierra (el grupo queda resaltado con su icono). En el ordenador, los tres grupos a la vista con su título de color, icono y precio (el nombre sale al pasar el ratón; en gris los que no puedes pagar, con una barra de cuánto oro te falta y un martillo si hay obras), **siempre en una sola fila** (`doc-1.7`: antes, entre 1100 y 1500 px se partía en dos filas desiguales): cada botón mide lo que deja el hueco entre el panel y los avisos entre 12, de 40 a 62 px, y por debajo de 1440 px la tecla sale solo al pasar el ratón. Las pestañas de los grupos ya no cortan «Economía» y la bandeja usa nombres cortos («Puesto», «Atómica»). Las teclas no cambian. **Fichas de lo que da cada cosa** (`src/fichas.js` calcula, `src/ficha-ui.js` pinta): al pasar el ratón por un edificio (en el móvil, al mantenerlo pulsado) sale una tarjeta con el color de su grupo: icono, nombre, precio (o lo que te falta), tiempo de obra y tecla; una frase de qué es; **Qué te da** con las cifras de tu partida (oro por segundo con tus bonos, techo de tropas, defensa, alcance, acierto…); el **siguiente nivel** en antes → después (la capital, los antimisiles, los puestos…); lo que **ya tienes** (o lo que falta, en naranja: un silo, un puerto) y cómo se usa. En la bandeja del móvil, cada botón lleva debajo lo principal en verde («+312/s · +6k», «Defensa ×3») y, al elegir uno, su ficha queda fija encima del panel con un botón «Cancelar». Los **bonos activos** (lugares de interés de un rato, los de para siempre y el nivel de la capital) salen **arriba a la derecha como iconos cuadrados**, de derecha a izquierda: su emoji (el de la capital, su emblema), un **barrido oscuro** con el tiempo que ha pasado y lo que queda debajo («39s», «2m»; los de siempre, su cifra); parpadean los últimos 5 s y entran con un pequeño salto. Al pasar el ratón o tocar, su ficha con lo que dan y una barra del tiempo. La ficha de la nación y las propuestas bajan para dejarles sitio. En el móvil, a la izquierda de los botones de la derecha. En el mapa, de cerca, cada lugar de interés dice debajo de su nombre lo que da. Se minimiza con su botón o la tecla **V**. |
| Gráficos | Mapa físico en píxeles nítidos, casilla a casilla: verdes en las tierras bajas, ocres en mesetas y desiertos (con arenales en las cuencas), roca parda en las montañas y nieve en las cumbres y hacia los polos, según la altura real y el clima (en la franja de desiertos las tierras bajas tiran a arena); dentro de cada suelo el tono cambia con la altura y el relieve se sombrea con luz del noroeste. En los mapas reales la altura es la de verdad (ETOPO1 de NOAA); en los aleatorios, la del generador. La orilla es una casilla más oscura y el mar, azul marino según su fondo real (plataformas claras, fosas oscuras), con una franja clara junto a la costa. **Territorio en píxel puro** (`doc-2.6`): un píxel por casilla sin suavizar; relleno con saturación hasta 0,6 y luz 0,45-0,66 al 78 % de opacidad (el tuyo, hasta 0,82 de saturación), las colonias en tonos de tierra y piedra al 66 %. Frontera de dos casillas en dos tonos: la del borde, entera, en el tono **oscuro y saturado** de la nación, y la de detrás a medio camino (la tuya, blanca y tu color vivo; tus aliados, verde). **Cada nación de la IA elige su color al empezar** (`assignNationColors` en `colors.js`): de una paleta de 72 (24 tonos × 3 luces), el que más se distingue a la vista (ΔE en CIELAB, tal como se pinta) de sus vecinas y de los jugadores, sin azar (igual en todos los navegadores en línea) y sin tocar la simulación; las colonias, en 12 tonos apagados de tierra y piedra. **Los barcos llevan la bandera de su país** en un mástil (o un paño de su color con su emblema si es una nación inventada); en las lanchas de desembarco va dentro de la etiqueta de sus tropas. **Los trozos sueltos de una nación** (un enclave, una isla, lo que queda al otro lado de un río) llevan su bandera: se buscan en la rejilla de los nombres, en un fotograma aparte (medio milisegundo en el Mediterráneo): la capa del territorio lleva 2×2 píxeles por casilla y la frontera solo ocupa la mitad que da al vecino (media casilla; entre dos países, una casilla en total). Nombres y tropas en gris oscuro. Tu nación se resalta: frontera blanca por fuera y tu color por dentro, y nombre en color vivo. **De cerca, fronteras finas y con textura** (`_drawDetail` en `render.js`): con la casilla a 2,6 píxeles de pantalla o más (3 en el móvil), el territorio se pinta en una capa aparte a 4×4 píxeles por casilla, por bloques de 32×32 casillas que se pintan al verse (con un tope de 4-5 ms por fotograma; mientras, la capa normal) y se sueltan al alejar un rato: la frontera es una línea oscura y saturada de un cuarto de casilla (blanca la tuya, verde la de tus aliados), una banda del color vivo de la nación y otra a medias hasta el relleno, que lleva un ligero mosaico de 4 tonos; las colonias, más suaves. Como mucho 360 bloques (240 en el móvil); si la vista pide más, la capa normal. Alejado, cuando un píxel de la capa normal mide menos de uno de pantalla, se dibuja suavizada para que las fronteras no salgan a trozos. **Repintado diferido:** con el mundo a zoom de juego se ve ~4 % del mapa, así que lo que cambia lejos de la pantalla (fuera de la vista y un bloque de margen) no se pinta: su bloque de 64×64 casillas se marca y se repinta entero al acercarse a la vista (0,2 ms por bloque, con tope de 5-6 ms por fotograma; al alejarse del todo, lo que se ve queda al día en ~0,3 s). Comprobado píxel a píxel contra un repintado completo (5,3 M de casillas, 0 distintas). En un Pixel 7 con la CPU ×4 más lenta, el repintado del territorio pasó de ~3,7 s a ~1 s de cada 20 y los fotogramas lentos de ~20-40 % a ~6-15 %. Las **pastillas de ataque** se dibujan con su fondo y emoji ya dibujados y la cifra con dígitos ya dibujados (antes, el emoji en cada fotograma), y los ataques en los que estás se buscan una vez por turno en vez de recorrer los cientos del mundo en cada fotograma. Las casillas recién conquistadas brillan un instante (se pintan en el propio territorio, sin coste por fotograma), saltan chispas y humo en los frentes y unas flechas marcan hacia dónde avanza cada ataque. Barcos dibujados con su rumbo y estela; misiles con humo y sombra; explosión con fogonazo, onda expansiva, hongo de humo y cráter; los misiles vuelan al 40 % de la velocidad de antes (se ven venir) y los antimisiles **lanzan un proyectil** que sale de la batería con un fogonazo, persigue al misil con su estela y, si acierta, lo **revienta en el aire** (estallido, metralla que cae y rótulo «¡DERRIBADO!»; si falla, «FALLO» y el misil sigue). Todo se desactiva con «Animaciones del mapa» en Ajustes → Gráficos (y las partículas, el temblor y la viñeta, por separado). |
| Edificios en el mapa | Pictogramas lisos (bloque de edificios, ancla, fábrica, torre, misil, lanzador, barco), pequeños y discretos: en el mapa, en claro sobre un disco oscuro semitransparente (un triángulo para silo y antimisiles) con un anillo fino del color del dueño (y filo blanco si son tuyos). En el panel, el pictograma blanco con su tecla arriba a la izquierda y el precio. |
| Territorio y nombres | Cada nación se pinta en su color, casi opaco (el relieve se intuye debajo), con un borde de casillas enteras en su tono oscuro; el tuyo con borde blanco y tus aliados con franjas y borde verdes. Los nombres van en texto oscuro con un halo claro y las tropas de los rivales en blanco con un contorno oscuro suave (lo tuyo, en tu color vivo). Al alejar la cámara los nombres no encogen con el país: tienen un tamaño mínimo legible (las colonias, algo menor); los de los bots solo salen con la cámara cerca o si el país se ve grande, y, si dos se pisan, se ve el del país más grande (antes tú, tus aliados y los demás jugadores; las colonias, al final). Los **jugadores de verdad** llevan delante del nombre una insignia redonda de su color con una silueta de persona, para distinguirlos de los bots.|
| Sonido | **Música medieval y bélica** compuesta y sintetizada al momento (`src/musica.js`, sin ficheros de audio), en re menor (eólico, dórico y la cadencia andaluza): laúd de cuerda pulsada de verdad (Karplus-Strong), cuerno de guerra, flauta con soplo, coro de voces graves («ah», con formantes), bordón de zanfona (re y la de fondo) y tambores de guerra, tamboril, caja con redoble y gong. Tres ambientes que se cruzan en el compás siguiente: **menú** (procesión majestuosa, 84 pulsaciones: laúd, cuerno con el tema y tambores lentos), **calma** (76: laúd y flauta, tambor como un latido) y **guerra** (100: tambores de batalla, bajo al galope, coro y llamadas de cuerno), que suena mientras luchas contra una nación (no una colonia) o te atacan, y 20 s después; al acabar la guerra vuelve la calma al terminar la frase. Cada frase de 4 compases elige progresión y arreglo, así que no se repite igual. Las fanfarrias y avisos grandes apartan la música un momento. **Efectos del menú**: madera al pulsar, un roce casi inaudible al pasar el ratón por modos, pestañas y botones principales, pergamino al cambiar de pestaña, diálogos que se despliegan y se recogen, pestillo en los interruptores, tambor y acorde de laúd al elegir modo, espada que se desenvaina al equipar, monedas al comprar, tambor y cuerno al decir «Estoy listo», un tambor por segundo en la cuenta atrás de la sala y fanfarria al subir de nivel (campana con logros nuevos). **Tonos de apertura**: mientras carga el juego, un amanecer en las trincheras (coro grave que crece, un tambor lejano y una llamada de cuerno suave); cuando las puertas se abren y se despliega el menú, una fanfarria (golpe y gong, un rasgueo de laúd en re mayor, cuernos y coro) y empieza la música del menú, que espera hasta entonces. Los navegadores no dejan sonar nada antes del primer gesto: si es así, el menú se abre igual (sin «Toca para entrar») y la música empieza con el primer toque. **Efectos de la batalla**, pensados para no cansar aunque ataques o te ataquen mucho: un aviso corto **solo al dar una orden de ataque nueva** (dos golpes apagados de tambor y una quinta de laúd contra una nación; una nota de laúd contra tierra libre o una colonia), como mucho uno cada 0,9 s y más flojo si se amontonan; **cuando una nación empieza a atacarte**, un tambor lejano y un cuerno suave, como mucho uno cada 20 s; nada mientras avanzas ni al perder casillas, ni choques o gritos de fondo (la música ya pasa a «guerra»). Estandarte clavado al desplegarte, tambores, cuernos y gong al empezar la conquista, cuerno suave que baja al retirarte, martillo en las obras y cada edificio terminado con su sonido (campana de iglesia en la ciudad, de barco en el puerto, yunque en la fábrica, piedra en el puesto defensivo, mecanismo en el silo y los antimisiles), fanfarria con gong y coro al conquistar una nación, tambor y campana lejana cuando cae otra (como mucho uno cada 3 s), arpa y campana al firmar una alianza, cuernos disonantes en una traición, remos al botar un barco, explosión mayor con la bomba H, y victoria (fanfarria, coro, campanas y gong) o derrota (lamento del coro y cuerno que cae). Las envolventes empiezan en silencio desde que se crean (antes, la primera muestra de cada sonido salía a volumen completo: un chasquido). En Ajustes: música y efectos por separado con su volumen; botón de altavoz en la barra superior (o tecla **N**) para silenciarlo todo. Empieza a sonar con el primer clic (los navegadores no dejan sonar antes). |
| Rendimiento | Mar y tierra van en una sola imagen y solo se dibuja la parte visible (alejado, desde una copia reducida); el territorio se sube a la tarjeta gráfica por bloques de 64×64 casillas (128×128 píxeles) y solo los que cambian y se ven; las alianzas entre bots no obligan a repintar; los nombres se recalculan sobre una rejilla gruesa y en tres fotogramas seguidos (sin tirón periódico), conservan su opacidad entre cálculos y el que ya se ve tiene preferencia si dos se pisan (no parpadean); la clasificación se reordena una vez por segundo y solo mide sus filas si cambia el orden. Solo brilla el terreno ganado en combate: el de tierra libre no (al empezar crecen cientos de países a la vez y el brillo hacía latir el mapa entero). En pantallas de alta densidad, si el equipo no llega a ~40 fps el mapa se dibuja a menos píxeles (los paneles siguen nítidos). **El turno se reparte entre fotogramas** (`Game.tickPart`, con el mismo resultado que `tick()`, probado en `tests/turno-partes.test.js` y en línea en `tests/conexion.test.js`): 4 ms de simulación por fotograma (12-14 si va atrasada), en solitario y en línea; antes, en plena expansión del mundo cada turno alargaba un fotograma (un tirón diez veces por segundo; en el ordenador, de 79 fotogramas lentos en 30 s a 13). Con la pestaña oculta, turnos enteros. Como mucho 3 turnos por fotograma: si el equipo va justo, la partida va un pelín más lenta en vez de dar tirones. El cerco marca durante cada comprobación la bolsa que es demasiado grande para una colonia (antes cada casilla de su frente la volvía a recorrer entera): la mitad de casillas recorridas por turno al principio de la partida. Los nombres se guardan ya dibujados como imágenes (solo se rehacen si cambian) y las cifras de tropas se componen con un juego de dígitos pre-dibujados, en vez de dibujar texto con contorno en cada fotograma. La IA no repite cálculos de vecinos dentro del mismo turno y las colonias solo miran su frontera si de verdad pueden expandirse. Las estelas de los barcos fuera de pantalla no se dibujan y las de barcos ajenos van sin contorno oscuro; los cercos se buscan por tandas y las rutas de mercantes, de una en una (ver Combate y Barcos): en un Pixel 7 con la CPU ×4 más lenta, los fotogramas de más de 100 ms pasaron de ser habituales a ~5 de cada 2.000. Cada casilla que cambia de dueño repinta ella y sus vecinas: se apuntan sin repetir y se pintan una vez por fotograma (en un frente compacto la misma casilla salía hasta 9 veces; comprobado píxel a píxel). **En el móvil**, con la resolución automática ya al mínimo y aún por encima de ~30 ms por fotograma unos segundos, en esa partida se bajan solos los efectos del mapa y las partículas (sin tocar tus ajustes). Los nombres bajo los puntos de interés también se guardan como imagen. |
| Estabilidad | Si el navegador descarta el contenido de los lienzos (Chrome en Android, con poca memoria o al volver de otra app: el mapa se quedaba en negro y sin territorio el resto de la partida), se detecta (eventos `contextlost`/`contextrestored`, `isContextLost()` cada 2 s y al volver a la pestaña) y se rehace todo: terreno, territorio (sus píxeles siguen en memoria), nombres, sprites, minimapa e iconos del panel; en el menú de partida, «🔄 Repintar el mapa» lo fuerza a mano. Cada fotograma pide el siguiente antes de nada y aísla simulación, dibujo, minimapa y paneles: un fallo no congela la partida, se registra (`src/errores.js`) y se puede copiar en Ajustes → Más → Último error. Al empezar otra partida o volver al menú se suelta la anterior antes de crear la nueva (~120 MB menos en el menú del móvil). Un cambio de alianza solo repinta las naciones afectadas; en el móvil, como mucho 2 turnos por fotograma. |
| Móvil | En vertical, el panel de abajo va en tres filas cortas (cifras, fuerza de ataque en una línea y los 8 edificios a la vez, sin deslizar); en horizontal, todo en una sola fila baja. Clasificación (3 primeros y tú), un combate y los dos últimos avisos, más pequeños; galería de mapas con tarjetas pequeñas. En pantallas táctiles el mapa se dibuja a 1,5× como mucho (y baja antes si va justo), sin viñeta, sin desenfoque detrás de los paneles (obligaba a recalcularlo en cada fotograma) ni rayas animadas. Un mapa apaisado en un móvil en vertical empieza más cerca (no como una franja). |
| Barra superior | (doc-2.6, con el estilo de la maqueta) De lado a lado, con filete dorado: la marca con su escudo, **tu bandera** (o tu emblema) y tu nombre, **tropas** (y su techo, la regeneración por segundo y una barra fina), **oro** (y lo que ganas por segundo) y **territorio** (porcentaje y casillas), cada cifra con su medallón dorado; el reloj, la campana de avisos, desarrollo, sonido, «Ir a mi país», emojis y el menú (engranaje). En el móvil, una sola barra corta: tu bandera y nombre, las tres cifras, el reloj, la campana y el menú. |
| Abajo a la izquierda | (doc-2.6) El **ayuntamiento** con su castillo (dibujado en canvas, `src/arte-hud.js`: tejados de pizarra, teja, azules y dorados y más torres según el nivel; en gris si aún no está fundado), «Ayuntamiento · Nv. N», los **próximos desbloqueos** y el botón grande de fundar o mejorar; debajo, oro, murallas y el banco con Guardar y Retirar. Sus cifras (oro, murallas y banco) llevan solo icono y valor; el rótulo sale al pasar el ratón. En el centro, la **fuerza de ataque** y, debajo, la **barra de edificios** con los tres grupos (Economía, Defensa y Ataque) a la vista y sus teclas. |
| Derecha | (doc-2.6) Pantalla completa, acercar, alejar y «tu nación»; debajo, el minimapa. En el móvil, columna de botones bajo la barra (tu nación, zoom, minimapa —plegado al empezar—, desarrollo y emojis), la clasificación plegada en una píldora («91.º / 91») y, abajo, el ayuntamiento en una fila y la fuerza de ataque con los tres grupos en otra. |
| Mapa | (doc-2.6) Los lugares de interés llevan una píldora oscura con filete dorado (verde si es tuyo) que nace de su icono: su nombre en dorado y lo que da («+1 barco · +25 % comercio»). La marca «TÚ» es verde. |
| Información avanzada | Todo enseña primero lo esencial; **manteniendo Mayús** se ve lo avanzado: en las fichas de los edificios, la obra, las notas, la amortización, los niveles y cómo se usa; en el tooltip del mapa, lo que te queda en casa, la defensa y el terreno; en la clasificación, oro y tropas de cada nación; en la barra, los barcos. En el móvil (sin Mayús), cada ficha lleva «Más detalles». |
| Oro | **Pasivo y fijo**: 100 por turno (1.000/s; las colonias 50), × el multiplicador de oro de la sala. No depende del territorio ni de las tropas, y expandirte o conquistar casillas **no da oro**. Al **eliminar** a un rival por completo te quedas con todo su oro (lluvia de monedas hasta tu contador y fanfarria). Además: **mercantes** (los dos dueños cobran floor((75.000 ÷ (1 + e^(−0,03 (d − 300))) + 50 d) × mult), con d = casillas de agua recorridas: ~5.185 a 100, 13.556 a 200, 52.500 a 300, 99.814 a 500), **trenes** (10.000 en estación propia o neutral, 35.000 aliada, 0 enemiga) y regalos de aliados. Oro inicial opcional: de 0 a 10M en las partidas personalizadas. |
| Edificios | Se construyen en tu territorio con oro, a 3 · `RES` casillas o más de otro edificio (`CONFIG.buildingMinDist`; antes 5 · `RES`: los iconos ya no se tocan; junto a la capital basta con 3). **No hace falta atinar**: si donde tocas no cabe, el edificio va al hueco libre propio más cercano (hasta 3 · `RES`, `CONFIG.buildSnap`; el puerto, además, a la orilla propia más cercana), en la orden y en la vista previa (`snapBuildTile`, determinista). Al elegir uno, unos círculos rojos tenues marcan lo que ocupa cada edificio, y el fantasma lleva encima qué es y cuánto cuesta, o por qué no se puede («Sin hueco: hay otro edificio al lado»); si falla, sigues en modo construir. **En el móvil**: al elegirlo sale una franja de una línea encima del panel (icono, nombre, precio, qué hacer y ✕), no la ficha entera, que sale al **mantener pulsado** su botón; y se puede **arrastrar de la bandeja al mapa**: el fantasma va un poco por encima del dedo, al soltar se construye ahí, soltarlo sobre los paneles lo cancela y cerca del borde el mapa se desplaza. Si te conquistan la casilla, el edificio (con su nivel) pasa al conquistador. |
| Obras | Cada edificio tarda en construirse y no hace nada hasta terminar (anillo de progreso sobre el icono): fortaleza 4 s, ciudad 5 s, puerto y fábrica 6 s, silo 9 s, **antimisiles 16 s**. Subir de nivel tarda el 80 % de eso. |
| Precios | Del documento (04.2): **ciudad** min(1M, 125k × 2^ciudades); **puerto y fábrica comparten escalera** min(1M, 125k × 2^(puertos + fábricas)); **puesto defensivo** min(250k, 50k × (n + 1)); **buque** min(1M, 250k × (n + 1)); **antimisiles** min(3M, 1,5M × (n + 1)); **silo** 1M; **bomba atómica** 750k; **bomba H** 5M; **MIRV** 25M. Los niveles subidos cuentan como edificios para la escalera. |
| Niveles | Con un edificio seleccionado, clic sobre uno tuyo del mismo tipo: sube de nivel (hasta 5; el número del nivel sale en una chapa dorada encima del edificio). Cuesta lo mismo que el siguiente de su tipo. Cada nivel repite el efecto: ciudad +250.000 de techo, fábrica +6 × RES casillas de alcance de las vías y +25 % de trenes, puesto defensivo +2 de radio y +0,4 de defensa, silo −15 % de recarga, antimisiles +4 de radio, +3 % de acierto, un interceptor más por salva y −10 % de recarga; los puertos de más nivel lanzan mercantes más a menudo. |
| Ciudad | +250.000 de techo de tropas por nivel (no añade tropas: sube el límite y con él la regeneración). |
| Puerto | En la costa: basta con hacer clic cerca de tu orilla (se coloca en la casilla costera libre más cercana, hasta `portSnap` = 6 × RES casillas, también si pulsas en el agua). Cada 10 turnos puede lanzar un mercante (probabilidad 1 ÷ max(1, floor(100 ÷ nivel² ÷ (rechazos + 1) ÷ saturación)), PROPUESTA del documento) hacia el puerto de otro jugador del mismo mar con el que no estés en guerra: al llegar cobráis **los dos**. No da oro por turno. Para subirlo de nivel, clic sobre él (o en el agua de al lado). |
| Puesto defensivo | En un radio de 12 casillas, el tiempo y las bajas de quien te ataca se multiplican por 3 («efectos de defensa» del combate del documento). |
| Fábrica | +35 % de oro. Además tiende **vías en ángulo recto** (un tramo en horizontal y otro en vertical, por donde crucen menos agua) **a la vez hasta todas las estaciones a su alcance** —ciudades, puertos, otras fábricas y capitales; 24 × RES casillas de recorrido, +6 × RES por nivel, como mucho 12, las más cercanas, en la misma masa de tierra—, **también las de otros jugadores, enemigos incluidos**. **Si la colocas encima de una vía** (o a 1,5 × RES casillas), se engancha a ella y usa sus dos extremos sin tender otra. Al colocarla se ve el alcance y cada vía nueva (en dorado las de la vía que pisa: «N vías a la vez · M por la vía que pisa»). Por cada vía sale un tren cada 15-30 s, **y más a menudo cuantas más fábricas tengas**: cada fábrica terminada más da +20 % de trenes en todas tus vías y cada nivel de la fábrica +25 % en las suyas (como mucho ×4). Al llegar a la estación y al volver a la fábrica da oro al dueño de la fábrica (3k + 30 por casilla de vía, +25 % por nivel); si la estación es de otro, su dueño se lleva la mitad. Verás «+oro» cuando llega uno tuyo o pasa por tu estación. 400k. |
| Silo | Icono triangular. Permite lanzar misiles; cada silo recarga en 15 s. 2M fijo. |
| Bombas | Desde un silo, a 220 × RES casillas como máximo y a 1,2 × RES casillas por tick (el 40 % de antes, para que se vean venir y dé tiempo a los antimisiles): **bomba atómica** (750k, radio 8 × RES), **bomba H** (5M, radio ×2,2) y **MIRV** (25M: 24 cabezas pequeñas repartidas al azar por todo el país atacado, cada una se puede derribar). Arrasan: las casillas enemigas quedan libres, se destruyen sus edificios, el defensor pierde tropas y los barcos y buques alcanzados sufren daños. Nunca afectan a ti ni a tus aliados. |
| Antimisiles | Icono triangular. Mucho más fuertes desde `doc-1.7`: dispara a los misiles enemigos que pasan a **30 casillas** o menos (antes 22) con **salvas de 2 interceptores** (+1 por nivel), cada uno con un **85 %** de acierto (antes 65 %, un solo disparo; tope 98 %): si el primero falla, el segundo vuelve a intentarlo 0,3 s después, y si llega otro misil, le dispara a él. Vaciada la salva, **recarga en 7 s** (antes 20; −10 % por nivel). Cada interceptor es un **proyectil de verdad** (a 3 × RES casillas por tick, más del doble que el misil): sale de la batería, persigue al misil y lo destruye en el aire al alcanzarlo (el acierto se decide al lanzarlo, igual en todos los navegadores en línea); se ve su estela y un rótulo «¡DERRIBADO!» o «FALLO»; mientras recarga, un anillo azul se llena con los segundos que faltan (los silos, igual en naranja) y, listo, un punto verde. Un MIRV (24 cabezas) sigue saturando una sola batería. |
| Alianzas | Los aliados se ven con **franjas verdes** sobre su territorio, frontera verde y 🤝 junto al nombre. Clic derecho (o mantener pulsado) sobre otra nación abre su ficha: proponer alianza, enviar tropas u oro (solo a aliados, según la fuerza de ataque) y emojis. Máximo 3 aliados. Los aliados no pueden atacarse; al firmar, los ataques entre ambos se detienen y las tropas vuelven. Además: **pactos de no agresión** de 5 min (no podéis atacaros ni lanzaros misiles; se ve el tiempo que queda; romperlo te marca como traidor), **ofertas de paz** cuando estáis en guerra (paran los ataques 2 min, con un tributo opcional del 10 o 25 % de tu oro) y **pedir ayuda** a tus aliados (los bots atacan a quien te ataca o te mandan tropas). La IA ofrece pactos a vecinos mucho más fuertes y pide la paz cuando va perdiendo. |
| Emojis | Botón 😀 en la barra de arriba (o tecla Y): un panel con tus emojis, que se mandan **a todos** y salen en un globo sobre tu nación; desde la ficha de otra nación, solo a ella (le llega un aviso). Uno cada 2 s; el panel se cierra al elegir o al tocar fuera. Los tuyos son los 10 de serie, los de nivel (👋 2, 😎 4, 🤔 6, 😱 8, 💀 10), los de gestas (👑 🏆 🕊️ ⚓ 🪓) y los que compres en la tienda (Perfil → Aspecto → Emojis). La partida acepta cualquiera del catálogo (`EMOJI_CHARS`, `src/emojis.js`), así que en línea se ven los de todos; nada más pasa la limpieza de órdenes. **La IA también los usa**: contesta a los tuyos y reacciona cuando una persona la ataca por primera vez (😠 ⚔️ 🔥), al firmar una alianza con ella (🤝 ❤️ 👍) y al tomar o perder una capital (😎 🔥 🏆 👑 / 😢 😱 😠), sin gastar el azar de la partida (un hash del turno) y como mucho uno cada 30 s por nación y uno cada 2 s entre todas. Los globos se pueden ocultar en Ajustes → Mapa. |
| Propuestas | Las que recibes aparecen con Aceptar/Rechazar y caducan a los 15 s. Si te rechazan, debes esperar 1 min para volver a proponer. |
| Traición | Romper una alianza (pide doble confirmación) te marca como traidor 60 s: conquistarte cuesta ×0,6 y los bots no se fían de ti. |
| Victoria | Cuatro modos (en las reglas de la partida): **dominación** (el 50 % de la tierra desde doc-2.5; también 70 o 90 %), **capitales** (controlar el 40 % de todas las capitales durante 60 s), **economía** (ingresar 900.000 de oro por minuto durante 2 min) y **supervivencia** (al acabar el tiempo —20 min si no hay límite— gana la mejor puntuación entre los vivos: territorio, eliminaciones y oro ganado). En todos, también se gana siendo el último en pie o si solo quedan naciones aliadas. La barra superior muestra el objetivo del modo y, si alguien lo cumple, cuánto le falta para ganar. |
| Puntos estratégicos | Rombos en el mapa, siempre visibles: **capitales** (corona; una por nación, donde está su capital amurallada (la de los jugadores, donde la fundan): conquistar una ajena da 30.000 de oro y su dueño crece un 15 % menos hasta recuperarla; cada capital que controles da +5 % de oro y de crecimiento), **núcleos industriales** (engranaje: +15 % de oro pasivo, con rendimiento decreciente), **puertos clave** (timón: +1 barco de transporte y +25 % de oro de trenes y mercantes) y **pasos de montaña** (picos: conquistar a su alrededor cuesta un 60 % más). Unos 1 por cada 25.000 casillas de tierra a la resolución del documento (unos 24 en el mundo; entre 10 y 48), separados y colocados con la semilla. También en el perfil Clásico desde `clasico-12`. En el mapa, un medallón del color de su tipo con una etiqueta de lo que dan («+15 % oro»). Avisos al tomarlos o perderlos; la IA los busca. |
| Perfiles de reglas | Versionados en `PROFILES` (`src/mecanicas.js`); el id viaja con la partida y se comprueba al empezar una sala. **Clásico** (`clasico-16`, el de Partida rápida y el de los jugadores nuevos): ritmo ágil, con puntos estratégicos desde `clasico-12` (hasta `clasico-11` no los tenía; `clasico-13`, con los edificios más juntos de `doc-2.1`; `clasico-14`, con el asedio de la capital de `doc-2.2`; `clasico-15`, con la guarnición y la activación de `doc-2.3`; `clasico-16`, con la economía de `doc-2.4`) y sin tecnologías ni especialización; `paceRegen` 1 (cerrado: cuadra con el HUD de FrontWars a igual reserva y techo), `paceNeutral` **0,25** (la mitad del 0,5 de `clasico-1`, más cercano a FrontWars, porque la expansión inicial iba demasiado rápida) y `pacePvp` **1** (provisional). En el mundo de 3000×1500 con 90 naciones, contando desde que empieza la partida (con los 30 s de despliegue), la tierra ocupada va por ~1 % a los 30 s, ~28 % al minuto, ~74 % al minuto y medio y ~97 % a los 2 minutos; es decir, ~28 %, ~74 % y ~97 % a los 30, 60 y 90 s de juego (con `doc-1.2` las colonias ocupan tierra libre el doble de rápido: a los 30 s de juego tienen ~525 casillas de mediana, frente a ~2.700 de una nación). **Trinchera** (`trinchera-14`): ×0,07 en tierra libre, ×0,5 en guerras y ×0,6 de regeneración, con puntos estratégicos y tecnologías; en el mapa del mundo con 90 naciones la tierra ocupada va por ~7 % al minuto, ~40 % a los 2 y ~95 % a los 4. Las reglas guardadas antes de los perfiles se migran a `trinchera` (el valor histórico) antes de combinarse con los valores por defecto (`migrateRules`). Calibración: `node herramientas/calibrar.js` → `docs/calibracion-clasico.md`. |
| Cifras en pantalla | Las tropas se muestran **÷ 10** (`TROOP_SCALE` en `src/format.js`), como en el juego de referencia: por dentro siguen siendo las del documento (25.000 al empezar), en pantalla 2.500; el techo con 52 casillas sale como 12,1k y una ciudad suma 25.000. El oro no cambia. |
| Combate | Del documento (sección 05), con los cambios de `doc-1.2` (versión del motor). **Tierra libre**: presupuesto por turno = 2 × casillas del frente (× ritmo); cada casilla cuesta 2000 × coste ÷ tropas de tiempo, como mucho 100 (coste 16,5 llanura, 20 meseta, 25 montaña); por debajo de 5 (más de ~6.600 tropas en llanura) **más tropas siguen acelerando** con rendimiento decreciente, 5 × √(t ÷ 5), hasta 1,25 (×4, hacia las 100.000 tropas). El coste se recalcula con las tropas que le quedan al ataque: un ejército grande arranca rápido y frena al gastarse. Bajas: magnitud ÷ 2,5 (**32 / 40 / 48**, 3,2 / 4 / 4,8 en pantalla: el doble que el documento). Las **colonias** pagan la mitad (16 / 20 / 24) y van el doble de rápido en tierra libre. Orden de conquista (`doc-2.6`): el frente avanza desde la frontera; a cada casilla le toca cuando le tocó a la vecina por la que se llega más un paso (1 de media) × azar por grumos × lóbulos de la nación × suelo (roca ×1,8, nieve ×2,3) × clic (el lado opuesto, hasta ×1,4); con dos vecinas propias, ×0,41 (la diagonal). Crece irregular, se frena en las montañas y recuerda su frente entre ataques. **Contra otro país**: ratio = tropas del defensor ÷ del ataque; bajas del atacante por casilla = magnitud × traidor × clamp(ratio, 0,6, 2) × (0,463 + 0,0039 × tropas del defensor por casilla); el defensor pierde sus tropas ÷ casillas por cada casilla; cada casilla cuesta speedCost × coste × efectos de defensa ÷ ancho del frente (speedCost = f(ratio) × clamp(ratio ÷ 20, 1, 50) ÷ 8,55, con f = ratio entre 0,82 y 7,5; por debajo de 0,82, es decir con más de 1,22 veces las tropas del defensor, **sigue acelerando**: f = 0,82 × √(ratio ÷ 0,82), hasta ×3 más rápido; las bajas no cambian). **Retirada**: a los 20 turnos; contra otro país se pierde el 25 %. **Cerco**: una bolsa sin costa rodeada por ti (de tierra libre o del defensor) pasa a ser tuya al momento. Para no recorrer cientos de casillas de tierra abierta en cada conquista, a partir de 8 casillas una sonda en línea recta comprueba si la bolsa escapa (al borde, al agua, a otro dueño o por tamaño); da el mismo resultado que el recorrido completo, pero gasta mucho menos, así que el presupuesto del turno ya no se agota y los cercos se resuelven para todas las naciones. Desde `doc-1.5` cada ataque guarda las casillas que conquista y busca cercos alrededor de ellas cada 4 turnos (0,4 s), con su fase propia para que no coincidan todos: lo mismo que antes, pero sin tirones cuando cientos de países crecen a la vez. Los bonus de «imperio grande» del documento no tienen fórmula pública: quedan neutros (×1). Sin órdenes de ataque (rápido, preparado, fortificar ni avance continuo). |
| Desarrollo (tecla I) | **Economía**: oro por minuto e ingresos del último minuto por fuente (trabajadores, comercio, conquistas, botín, regalos) y gastos; qué daría construir ahora una ciudad (techo y regeneración), una fábrica o un puerto. **Especialización**: industria (+25 % de oro pasivo y los trenes de tus fábricas un 50 % más rentables, pero fábricas más caras), infraestructura (trenes y mercantes +60 %, raíles más largos, +1 barco) o desarrollo urbano (+15 % de población máxima, +10 % de crecimiento, ciudades un 20 % más baratas); la primera es gratis y cambiarla cuesta 300.000. **Tecnologías**: 12 en tres ramas (economía, ejército, defensa) con dos niveles; una a la vez, 150.000 la primera y cada una ×1,6 la siguiente (y 10 s más), así que no se pueden tener todas. La IA investiga según su carácter. |
| Información útil | Tooltip con el punto estratégico cercano y una **estimación del ataque** (casillas que ganarías y riesgo, «incierto» si hay puestos defensivos o pasos); al atacar, la misma estimación como pista; al elegir ciudad, fábrica o puerto, su rendimiento estimado. **Consejos** (💡, desactivables en Ajustes): población al máximo, oro sin usar, un vecino con muchos más soldados en tu frontera, soldados ociosos o un punto estratégico libre cerca. |
| Cooperativo | En la sala multijugador, «cada dos jugadores llevan una misma nación» (por orden de llegada: 1.º y 2.º, 3.º y 4.º…; el último va solo si sois impares) y, opcional, **roles**: el primero, mando militar (ataques, puestos defensivos, silos, antimisiles, buques y bombas); el segundo, economía y diplomacia (ciudades, puertos, fábricas, reparto, tecnologías, especialización, alianzas, pactos y ayudas). Lo que ordena tu compañero se ve en el mapa con su nombre. Si los dos dan órdenes a la vez, vale la última. |

### Controles

- **Arrastrar**: mover el mapa (al soltar en movimiento sigue un poco y frena) · **Rueda / pellizco**: zoom (la rueda, suave y hacia el cursor; con dos dedos también se desplaza) · **WASD / flechas**: desplazarse
- **1–9 / 0**: fuerza de ataque 10 %–100 % · **Mayús + rueda**: ajuste fino
- **Q / E / R / F / G / H / T**: ciudad / puerto / puesto defensivo / fábrica / silo / antimisiles / buque (o los botones del panel), luego clic en el mapa
- **Z**: mejorar la capital (al momento) · **X** / **Mayús + X**: guardar el 25 % de tus soldados en el banco de la capital / sacarlo todo
- **M / J / K**: apuntar una bomba atómica / bomba H / MIRV (clic en territorio enemigo)
- **✕** en la tarjeta de un ataque: retirada (a los 2 s; contra otro país se pierde el 25 %)
- **T + clic en el mar**: botar un buque de guerra con esa zona de patrulla (fija)
- **Mayús + clic** al construir: colocar varios seguidos · **Esc / clic derecho**: cancelar
- **×5 / ×10 / ×25 / Máx** en la franja de colocar (ciudad, puerto, fábrica, puesto y antimisiles): un toque reparte el lote alrededor y **Confirmar** (o **Intro**) lo construye; **Mejorar ×N** sube un nivel a los que ya tienes
- **Clic derecho / mantener pulsado** sobre otra nación: ficha de diplomacia
- **C** o botón **Ir a mi país**: la cámara vuela a tu nación · **+ / −**: zoom · **Esc**: cancelar lo abierto o, si no hay nada, abrir el menú en partida
- **Puntero**: sobre tu nación flota la marca «TÚ»; si la pierdes de vista, una flecha en el borde de la pantalla apunta hacia ella (pulsarla te lleva). Se desactiva en Ajustes.
- **Clic en una tarjeta de combate** (a la derecha): la cámara vuela a ese frente
- Clic en la clasificación: la cámara vuela a esa nación y abre su ficha · Minimapa: un toque vuela allí; arrastrando, la vista sigue al dedo
- **Con el dedo** (`src/toque.js`): tocar el **nombre** de un país lo ataca a él (los nombres suelen salirse de sus fronteras; también con ratón). Hay tolerancia de ~24 px: si el toque cae en el agua, en lo tuyo o en un aliado, la orden va a lo atacable por tierra más cercano; si cae en un país al que irías en barco, solo se desvía a un país con frontera muy cerca (el barco a propósito se respeta). Unos anillos pequeños marcan a dónde va la orden. Un temblor de hasta 10 px sigue siendo un toque, cuenta el punto donde se apoyó el dedo y el toque que frena el mapa en movimiento no ataca. El lienzo mide lo mismo que la pantalla visible (antes, con `100vh`, se veía estirado con la barra del navegador y los toques caían más abajo).
- **Despliegue**: «🎲 Elegir por mí» busca un sitio donde quepa entera la zona inicial, lejos de los polos y con espacio respecto a las demás naciones (entre los que tienen espacio, al azar); las islas demasiado pequeñas salen en sombra y, si no puedes empezar en un sitio, se dice por qué. Los últimos 5 s, cuenta atrás grande y «¡Comienza!».
- **Al perder** (sin conexión): ×1 / ×2 / ×4 en la barra superior para mirar el resto de la partida. Mientras juegas, la partida va siempre a su ritmo.
- **Fin de partida**: la cámara se aleja hasta ver todo el mapa y aparece el resultado sobre él; «Revancha» repite la partida (mapa, rivales y reglas) con otra semilla.

En el mapa, tu frontera es blanca, la de tus aliados verde y los traidores llevan ⚠.

### Los bots

Cada bot tiene personalidad: agresividad, ritmo de expansión, gusto por la
diplomacia y lealtad. Expanden, construyen, se alían con vecinos de su talla y
contra el líder (y le abandonan si pasa del 35 %), envían refuerzos a aliados
atacados, no perdonan una traición y contestan a tus emojis.

Desde doc-2.15, además, cada nación tiene un **carácter** (expansionista,
industrial, comercial, defensiva, agresiva o diplomática) que mueve esos
rasgos y los umbrales con los que decide; se ve en su ficha. No les da oro ni
tropas, no usan más las bombas y, apagando la regla «Caracteres de la IA», la
IA es exactamente la de antes. Está medido en `docs/ia-perfiles.md`.

Desde doc-2.16 van también a por los **puntos en disputa**: un vecino que
tiene uno les vale más como objetivo y su ofensiva apunta hacia él
(`docs/disputas.md`).

## Estructura del código

```
CONQUISTAMUNDIAL/
├── index.html          Menú, HUD y pantalla de fin
├── css/estilo.css
├── servidor.js         Servidor estático para desarrollo (npm start)
├── api/rangos.php      Tabla global de rangos para la web (PHP 8 + PDO; configuración fuera de public_html)
├── api/cuentas.php     Cuentas: registro, entrar, sesiones y perfil con versiones
├── api/comun.php       Piezas comunes de la API (base de datos, respuesta, límites; no se sirve)
├── api/sesion.php      Tablas de cuentas y comprobación del token (no se sirve)
├── api/social.php      Amigos, invitaciones a sala y clanes
├── api/social-comun.php Tablas sociales, ficha pública y borrado (no se sirve)
├── api/partidas.php    Registro de las clasificatorias en línea, validación cruzada y tabla oficial en línea
├── api/partidas-formula.php Las cuentas del rango en línea en el servidor (no se sirve)
├── api/rangos-comun.php Temporadas y limpieza de la ficha, comunes a rangos y partidas (no se sirve)
├── api/progreso.php    Monedero de la cuenta: saldo, reclamaciones sin duplicados, compras atómicas y hora del servidor
├── api/progreso-comun.php Tablas del monedero (no se sirve)
├── api/economia.json   GENERADO: límites, precios, objetos del catálogo y reglas de las ofertas del día (herramientas/economia.js; no se sirve)
├── herramientas/
│   ├── empaquetar.js   Genera dist/dominia.html (todo en un fichero) y dist/web (npm run empaquetar)
│   ├── compactar.js    Quita comentarios y sangría del JavaScript del paquete
│   ├── mapas.js        Genera src/mapas-reales.js desde Natural Earth
│   ├── logo.cjs        El logotipo: img/logo.svg, logo-mini.svg y logo-letras.svg (y sus <symbol> en index.html)
│   ├── iconos.cjs      Iconos PNG de la aplicación a partir de img/logo.svg
│   ├── sw.js           Plantilla del trabajador de servicio (empaquetar.js la completa)
│   ├── revisar-hud.cjs Comprueba que los paneles del HUD no se pisan (7 pantallas, capturas)
│   └── rios.js         Genera src/rios.js (ríos de los mapas reales)
├── src/
│   ├── config.js       ← Números de equilibrio propios (empieza aquí para ajustar)
│   ├── mecanicas.js    ← Fórmulas y valores del documento de mecánicas (tropas, oro, precios, combate, comercio)
│   ├── main.js         Bucle principal y unión de las piezas
│   ├── game.js         Simulación: propiedad de casillas, ataques, barcos, victoria
│   ├── bot.js          IA de las naciones rivales
│   ├── ia-perfiles.js  Caracteres de la IA: los umbrales que mueve cada uno, el reparto por semilla y las frases de la ficha
│   ├── map.js          Mundo procedural y carga de mapas reales
│   ├── mapas-reales.js GENERADO: mapas reales (herramientas/mapas.js)
│   ├── mapas-carga.js  En la web, descarga aparte el terreno y el relieve de los mapas
│   ├── descarga.js     Bajar un mapa con límite de silencio (lo usan la página y el trabajador)
│   ├── taller.js       Encarga el mapa de la partida en segundo plano y recoge lo que va saliendo
│   ├── taller-fondo.js El trabajador: calcula el mapa y lo pinta (va en su propio archivo)
│   ├── player.js       Estado de cada nación
│   ├── attack.js       Estado de un ataque (frente de casillas)
│   ├── render.js       Dibujo en canvas: terreno, territorios, barcos, nombres
│   ├── bordes-finos.js Fronteras suaves de cerca: dobla un bloque del territorio recortando los escalones (solo dibujo)
│   ├── camera.js       Zoom y desplazamiento
│   ├── input.js        Ratón, táctil y teclado
│   ├── ritmo.js        Ritmo de dibujo: mide la pantalla (60, 90, 120 Hz…) y decide qué fotogramas se pintan con el límite elegido
│   ├── pantalla-activa.js La pantalla no se apaga durante la partida (Screen Wake Lock)
│   ├── ui.js           Interfaz de la partida: panel, construcción, diplomacia, avisos
│   ├── home.js         Pantallas de inicio: navegación por páginas con historial, Competitivo, Crear partida, Multijugador, perfil y aspecto, tienda, progreso, ajustes y sala
│   ├── ajustes.js      Ajustes: valores por defecto, preajustes de calidad gráfica y la descripción de cada opción
│   ├── ajustes-ui.js   Página de Ajustes por secciones y el selector de calidad del menú en partida
│   ├── movimiento.js   Transiciones de la interfaz: mostrar/ocultar, diálogos, cifras que suben, barras, teclado en pestañas, onda al pulsar
│   ├── ratos.js        Trabajo de fondo a trocitos: lo que el menú adelanta (Progreso, Tienda, la colección) en ratos libres y sin estorbar
│   ├── guia.js         Guía del juego (diálogo con pestañas)
│   ├── parte.js        Parte de guerra: reloj del parón (BreakHold) y los datos del parte (clasificación, vecinos, situación, objetivo)
│   ├── parte-ui.js     Pantalla del parte de guerra y aviso del alto el fuego
│   ├── resumen.js      Grabación de la partida (muestras, momentos, fotos del mapa), puesto final y gráficas
│   ├── fin.js          Pantalla de fin: resumen, gráficas, momentos clave, repetición y compartir
│   ├── repeticion-ui.js Reproductor de la repetición (pantalla final y ficha del historial) y «compartir como vídeo»
│   ├── repeticion-guardada.js Repeticiones de las últimas partidas, comprimidas, en IndexedDB
│   ├── reto-diario.js  Reto diario: la partida de cada día (por la fecha), la marca y la racha
│   ├── rangos.js       Ligas, PL, MMR, colocación, escudo, temporadas e insignias
│   ├── ladder.js       Tabla global de rangos (base de datos de Claude o api/rangos.php)
│   ├── cuenta.js       Cuenta en la web: sesión, entrar, crear cuenta y sincronizar el perfil
│   ├── cuenta-ui.js    Interfaz de la cuenta: botón Entrar, diálogo, Ajustes → Cuenta, aviso del perfil y tarjeta
│   ├── social.js       Amigos, invitaciones y clanes: cliente de api/social.php y ficha pública
│   ├── social-ui.js    Pestaña Amigos (conectados primero) y página del Clan, y aviso de invitación a sala
│   ├── perfil-ui.js    Perfil: carta de jugador, Resumen, Estadísticas, Historial, territorio animado y perfil público
│   ├── perfil-datos.js Cuentas del perfil (sin DOM): filtros, récords, estilo de juego y ficha del perfil público
│   ├── identidad.js    Identidad firmada (ECDSA P-256) para las salas clasificatorias
│   ├── partidas.js     Informes firmados de las clasificatorias en línea: cola de envío, estados y tabla oficial
│   ├── reto.js         Retos por enlace («Supera mi partida»)
│   ├── portada.js      Portada animada del inicio (el mapa del mundo encuadra la región de la partida pública)
│   ├── minimapa.js     Minimapa de la partida (clic para ir)
│   ├── musica.js       Música medieval y bélica (laúd, cuerno, flauta, coro, zanfona y tambores) e instrumentos sintetizados
│   ├── sonido.js       Efectos del menú y de la batalla, ambiente de los frentes y cambio de música según la partida
│   ├── loading.js      Pantallas de carga: arranque y antes de cada partida (logo, consejo, barra gruesa y vista previa del mapa)
│   ├── presentacion.js Presentación de la partida: participantes (marco, nivel, rango) y naciones en juego
│   ├── emparejamiento.js Cola de la clasificatoria en línea: grupos de rango parecido y sala automática
│   ├── objetivos.js    Objetivos de la partida (tarjeta 🎯) y los cinco de la partida guiada
│   ├── muralla.js      Muralla del ayuntamiento en vector: contorno de la zona y su dibujo por nivel
│   ├── pwa.js          Web instalable: registra sw.js y la fila «Instalar» de Ajustes
│   ├── atajos.js       Lista de atajos de teclado (tecla ?)
│   ├── banderas.js     GENERADO: sprite de banderas (herramientas/banderas.cjs)
│   ├── profile.js      Perfil, niveles, logros y estadísticas
│   ├── catalogo.js     Progresión y economía configurables: ingresos, rangos, misiones, cofres, temporada y precios
│   ├── cartera.js      Monedero: movimientos con referencia única y unión de dispositivos sin perder monedas
│   ├── economia.js     Recompensas (bloqueada/disponible/recogida), misiones, cofres, temporada, impulsos y compras
│   ├── cartera-remota.js Cliente del monedero del servidor (api/progreso.php) con cola sin conexión
│   ├── tienda.js       Lo que se vende, su precio (por categoría y rareza) y la tienda de cada día (ofertas y en venta)
│   ├── progreso-ui.js  Pantalla de Progreso y página de la Tienda
│   ├── arte-progreso.js Dibujos de recompensas, cofres, insignias de rango y fondo de trincheras (canvas)
│   ├── arte-skins.js   Escaparate de los aspectos del mapa: la escena de edificios, barcos o bombas para tienda, cofres y colección
│   ├── cofre-fx.js     Efectos de la apertura de cofres: el cofre, chispas, monedas, confeti y ondas en un lienzo a pantalla completa
│   ├── arte-hud.js     Castillo del ayuntamiento para el HUD de la partida (canvas)
│   ├── skins.js        Aspectos de edificios, barcos y bombas (cómo se pintan) y rarezas de todo lo coleccionable
│   ├── rpg.js          Categorías y puntos de las gestas y ficha emergente de objetos (estilo RPG de fantasía)
│   ├── publicas.js     Partida pública de la portada: una por minuto, modalidades por turno, reglas al azar y código de sala fijos
│   ├── publicas-ui.js  Ficha de la partida pública dentro del mapa de la portada (anillo de cuenta atrás, quién hay dentro)
│   ├── multiplayer.js  Salas (hasta 32 plazas concedidas por el anfitrión), inicio en fragmentos y sincronización lockstep
│   ├── configurador.js Configurador común: qué cambia entre dos configuraciones, resumen de plazas y configuraciones guardadas
│   ├── repeticion.js   Configuración completa de cada partida para repetirla (misma o con el mismo escenario)
│   ├── salida.js       Texto de la salida durante el despliegue (zona inicial, recortes, terreno, sitio libre, rival)
│   ├── rivales.js      Rivales en línea durante el despliegue (quiénes, cuántos han elegido sitio, texto del panel)
│   ├── net.js          Transporte: room de Claude o pestañas del navegador
│   ├── firma.js        Identidad de red de cada página (par de claves) y firma de sus mensajes
│   ├── reentrada.js    Partida en línea guardada en la pestaña para volver a ella tras recargar
│   ├── cloud.js        Perfil en la nube y clasificación global (db + user)
│   ├── icons.js        Iconos de edificios, emblemas y patrones
│   └── rng.js, noise.js, heap.js, colors.js, names.js, format.js
└── tests/              simulación, edificios, buques, misiles, comercio, diplomacia, mapas, perfil y multijugador
```

Decisiones de diseño que conviene conservar:

- **La simulación (`game.js`, `map.js`, `bot.js`…) no toca el DOM.** Se puede
  ejecutar en Node; así funcionan los tests y así podrá correr en un servidor.
- **Es determinista.** Toda la aleatoriedad sale de un generador con semilla y
  las acciones del jugador entran como *intents* que se aplican al inicio de cada
  tick. Misma semilla + mismas acciones = misma partida. Es la base del
  multijugador (cada navegador simula la partida con las mismas acciones).
- **Tick fijo de 100 ms** independiente de los FPS. Las partidas van siempre a
  velocidad normal (no hay pausa ni aceleración en la partida).
- **Imports simples.** El empaquetador solo entiende `import { a } from './x.js'`
  y `export function|class|const`. Si añades otra forma, falla con un mensaje
  claro en vez de generar un fichero roto.

## Diagnóstico

Con `?diag=1` en la dirección, la partida registra por turno y por evento (en
unidades internas; al exportar se añaden las visibles): build, versión del
motor, perfil, semilla, reglas, turno, jugador, casillas, reserva y techo,
trabajadores, regeneración, oro pasivo y de eventos, y por cada frente su
objetivo, ancho, presupuesto, tropas enviadas, casillas ganadas, bajas y
reembolso. Se descarga en JSON con **Ctrl+Mayús+D** o
`__trinchera.diag.exportar()`. El identificador de reglas que sirve el hosting
se ve en Ajustes (y en `__trinchera.version`).

## Tests

```bash
cd dominia
npm test
```

Comprueban la generación del mapa, la coherencia de los datos tras miles de
ticks de bots, el determinismo, el despliegue del jugador, los ataques, los
barcos, el oro, los edificios y la diplomacia (que nunca haya ataques entre
aliados, traiciones, envíos, caducidad de propuestas, victoria en alianza).

`tests/especificacion.test.js` reproduce los casos de prueba T01-T14 del
documento de mecánicas (52 casillas, techo 121.410,76, regeneración 330,27 por
turno, 10.000 de oro en 100 turnos, coste 6,6 y 32 bajas en llanura (doc-1.2), 500.000 la
segunda compra compartida…), los criterios de aceptación y una partida simulada
de 5 minutos.

El test de multijugador simula una red que pierde el 30 % de los mensajes y
comprueba que anfitrión e invitado acaban con exactamente el mismo estado.
`tests/reconexion.test.js` corta la red del invitado 5, 30 y 60 s (10 cortes
por escenario) durante un ataque, con órdenes de la reserva dadas sin red y
mientras se mejora el ayuntamiento: al volver, mismo turno, misma huella
(tropas, oro, reserva, nivel y edificios) y cada orden aplicada una vez. Otra
prueba comprueba que el filtro de órdenes de la red conoce todas las del motor
(antes se perdían «mudar el ayuntamiento» y «activar lugar» en línea).

`tests/ritmo.test.js` simula pantallas de 60, 90, 120 y 144 Hz con y sin
límite y comprueba cuántos fotogramas se pintan; `tests/etiquetas.test.js`,
que cada trozo grande de un país lleva o su nombre o su bandera.

`tests/ratos.test.js` cubre la cola de trabajo de fondo del menú (reparte una
tarea en varios ratos libres, respeta el orden, espera mientras se usa la
página, termina en el momento lo que se va a ver y no se queda con datos
viejos) y vigila en `css/estilo.css` las dos causas del parpadeo del menú al
arrancar (la clase de entrada que se quitaba y las animaciones con relleno
`both`).

`tests/publicas-ui.test.js` cubre la tarjeta de la partida pública: pulsarla
entra o sale según estés, un doble toque no deshace, sin red o con la partida
empezando no hace nada, lo que se pulsa en un botón lo atiende el botón; y
vigila en el CSS que el brillo de «Estás dentro» solo anime opacidad o
transformación y no exista fuera de la partida.

`tests/competitivo-datos.test.js` cubre lo que Competitivo dice de cada cola
(C1): la cola en línea no enseña la tabla de la IA, la ficha da los cinco
primeros y tu fila, los PL de una fila son los de su división, en colocación
no aparece ninguna cifra de premio, las descripciones dicen «naciones de la
IA», la marca de beta está en sus cuatro sitios, el aviso de cola vacía sale
a los 45 s solo si no hay nadie más, y la cola solo cambia al pulsar su botón.

`tests/competitivo-integridad.test.js` cubre la integridad de las
clasificatorias (C2, T02–T05 de la especificación): el premio exige acabar la
colocación, una anulada no gasta colocación, una escuadra sin rivales no
empieza, un resultado o una anulación repetidos no se aplican dos veces,
cerrar la página cuesta lo mismo que perder jugando, sin puesto guardado
cuentas como el último, los rivales se guardan saneados con el perfil y las
anulaciones por desincronización tienen tope y vuelven a empezar con la
temporada.

`tests/competitivo-resultado.test.js` cubre el resultado de una clasificatoria
(C3): el desglose suma exactamente el cambio de PL (redondeos, límite por
partida, suelo de 0 puntos y escudo) en 240 combinaciones contra la IA y 80 en
línea, el resultado en línea trae el puesto entre jugadores aparte del de
naciones y los dos sobreviven a guardar y abrir el perfil, en colocación no
hay desglose, los rótulos de puestos y líneas, lo que dice el menú de pausa en
cada modalidad, y que la pantalla final de una clasificatoria ofrece «Buscar
otra partida» (en línea, de vuelta a la cola) y «Ver historial».

`tests/competitivo-historial.test.js` cubre el historial y la tabla (C4; T01,
T09 y T10): el historial pasa al archivo al cambiar de temporada y el premio
se da una vez, cada cola cierra la suya, el archivo va resumido y los dos
rangos llenos caben en el perfil de la cuenta, los filtros por temporada y
resultado, cómo se rotula cada partida (PL, colocación n/5, anulada con
motivo, 0 PL de verdad, partidas de antes), la tabla de una sola cola con su
búsqueda y tu posición, y que lo que se pulsa en pantallas táctiles mide
44 × 44 px. `tests/competitivo-formula.test.js` documenta la fórmula que hay
(T06): suma cero entre personas de 2 a 8 jugadores (280 salas con semilla) y
en una temporada simulada, empates, monotonía contra la IA (en las cuatro
dificultades) y en línea, límites con rangos extremos, el peso acotado del
puesto entre naciones, que superar lo esperado nunca resta y que en
colocación el MMR se mueve el doble.

`tests/api-partidas.test.js` arranca `api/partidas.php` con PHP y SQLite (C5;
T02, T03 y T05): el primer informe queda pendiente y el segundo valida los
dos, reenviar no cambia nada, un cliente manipulado (firma falsa, firma de
otro, quien no jugó, clave no canónica, datos que no cuadran, la fila de
otro), disputa entre dos y un mentiroso entre tres, reglas distintas,
anuladas, retiradas, la tabla oficial contra la fórmula del juego, el tope de
partidas contra un mismo rival, borrar, la cadencia, el cliente de verdad
(`MatchRegistry`) contra el servidor, la paridad de la fórmula PHP con la de
JavaScript (300 temporadas con semilla) y que las piezas internas no se
sirven ni se guarda la IP. `tests/partidas.test.js` cubre el lado del
navegador: qué lleva un informe y cuándo no se puede registrar, la cola de
informes sin conexión, con 429, 500, 403 y 404, los estados en el historial y
el archivo, y las estadísticas de la cola (solo el tramo, y solo encendidas).

`tests/bordes-finos.test.js` cubre las fronteras suaves: lo liso y lo recto
no cambian, una diagonal pasa a escalones de media casilla (o de un cuarto),
solo un color recorta al otro, un bloque casa con sus vecinos (da lo mismo
que calcular el mapa entero, también en el borde que lee el suavizado), la
segunda pasada dobla la primera, y que es solo dibujo y se quita solo antes
de bajar la resolución. `tests/pulido-visual.test.js` guarda los arreglos
del repaso visual (zonas de toque, barra de arriba del ordenador, fondos
opacos y el consejo sin repetir).

`tests/sw.test.js` arranca el trabajador de servicio con cachés, red y reloj
de mentira (dos sitios en el mismo origen, red lenta, sin red, error del
servidor); `tests/despliegue.test.js` monta `api/`, `prueba/api/` y `web/api/`
en un `public_html` temporal y mira qué base de datos, qué cabecera y qué
enlaces de correo da cada una.

`tests/integridad.test.js` cubre lo que un cliente manipulado o un caso límite
no puede romper: órdenes sin sus campos, valores que no son números, nombres
heredados, la reserva de la capital frente a desembarcos y cercos, el número
de orden de la reserva por puesto, el final con todas las naciones caídas, la
huella de sincronía (completa y ligera) y la clave de puesto de cada orden.

`tests/lote.test.js` cubre construir y mejorar en lote: la cuenta de precios
(sin tocar al jugador), el reparto de casillas, y la orden del motor cuando el
oro se acaba a mitad, llega repetida, pierde una casilla antes de ejecutarse,
trae dos casillas al mismo hueco o topa con el nivel máximo; además, que dos
equipos con las mismas órdenes acaban con la misma huella.

Mediciones (no son tests; regeneran su informe en `docs/`):

- `node herramientas/economia-apertura.js` → `docs/economia-apertura.md`:
  pruebas E01–E05 (sin acciones, expansión, reparto 90/10-70/30-50/50 frente
  a oro fijo, fundación y mejora, reserva) con un registro cada 5 s de 0 a
  120 s y la cuenta del oro (lo que sube menos lo ingresado por fuentes más lo
  gastado: 0, sin renta oculta).
- `node herramientas/perfilado.cjs` → `docs/rendimiento-perfil.md`:
  fotogramas p50/p95/p99, tareas largas, simulación y dibujo, memoria, LCP,
  CLS y respuesta a un toque, en ordenador y en móvil con la CPU ×4 más lenta
  (con el juego servido en el puerto 8081).
- `node herramientas/revisar-hud.cjs [url]` → `docs/revisar-hud.md` y
  capturas en `dist/revisar-hud/`: que ningún panel del HUD pise a otro en 7
  pantallas y 6 momentos de la partida (por defecto, contra la web
  empaquetada en el puerto 8082; sale con código 1 si hay solapes).
- `node herramientas/duracion.js` → `docs/duracion.md`: duración de partidas
  completas sin pantalla.
- `node herramientas/ia-perfiles.js` → `docs/ia-perfiles.md` y
  `node herramientas/disputas.js` → `docs/disputas.md`: la misma partida del
  mundo con una regla y sin ella, semilla a semilla (duración, bombas, guerras
  y ventaja del líder), para los caracteres de la IA y los puntos en disputa.
- `node herramientas/referencia.cjs` → `docs/rendimiento-referencia.md`: la
  misma partida siempre (semilla 7) en dos turnos fijos; simulación por turno
  y dibujo por fotograma, en ordenador y en móvil con la CPU ×4 más lenta
  (con el juego servido en el puerto 8093).
- `node herramientas/aperturas.js` y `node herramientas/calibrar.js`, como
  antes.

Para depurar en el navegador, el estado está en la consola como
`window.__dominia` (`__dominia.game`, `__dominia.human`, `__dominia.profile`…).

## Capacidades del enlace de Claude

Al publicar como artefacto se declaran:

- `room` con los temas `start`, `turn`, `intent`, `resend` y `hash` abiertos a
  colaboradores (los lectores pueden mirar pero no jugar online).
- `db` con reglas: `clasificacion` la leen todos y cada persona solo escribe su
  propia fila (`clasificacion/{self}`); `data/users/<id>/perfil` es privado.
- `user` para saber qué fila es de cada persona (sin nombres ni correos).

Sin estas capacidades (fuera de Claude) el juego funciona igual, en local.

### Iconos del mapa (sin discos)

Desde la ronda del ayuntamiento casi ningún icono es un disco (`badgePath` en
`src/icons.js`): la capital es un **escudo con almenas** (también su punto
estratégico, con la corona), los **puntos estratégicos** son **rombos**, los
**lugares de interés hexágonos** (y su halo que late, también), los
**edificios placas cuadradas** con las esquinas redondeadas (los de ataque
siguen en triángulo; los aspectos con forma propia la conservan) y los
botones redondos del móvil, cuadrados redondeados.
