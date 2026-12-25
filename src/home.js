// Pantallas de inicio: jugar (IA y multijugador), perfil, apariencia, logros,
// clasificación, y la sala de espera del multijugador.
import { BUILDINGS, CONFIG, DEFAULT_RULES, GOLD_STEPS, MAP_SIZES, REAL_MAPS, REAL_MAP_BOUNDS, RES, TIME_LIMITS, TRUCE_MINS, WIN_SHARES, colonyCount, mapLabel, migrateRules, unlockLevel } from './config.js';
import { MECH, PROFILES, bankShare, capitalPerks, capitalPrice } from './mecanicas.js';
import { DEFAULT_SEATS, MAX_ONLINE_BOTS, MIN_HUMANS, RULES_FINGERPRINT, SEAT_SHORTCUTS, VALIDATED_SEATS } from './multiplayer.js';
import { REAL_MAP_DATA } from './mapas-reales.js';
import { loadMapData, mapReady } from './mapas-carga.js';
import { configSummary, replayPlan } from './repeticion.js';
import { decodeRelief, generateMap, markRivers } from './map.js';
import { RIVERS } from './rios.js';
import { paintMapPreview, paintMapPreviewSteps } from './terreno.js';
import { CoverArt, coverSpot, regionCrop } from './portada.js';
import { drawModeArt, drawNewsArt } from './ilustraciones.js';
import { hexToRgb } from './colors.js';
import { FLAG_CATALOG } from './banderas-extra.js';
import { PATTERN_FNS, drawBuildingReal, drawCapitalEmblem, drawEmblem, drawEmblemFramed, drawMedallion, drawPointIcon, flagCss, flagName } from './icons.js';
import { POI, POI_TYPES } from './estrategia.js';
import { EMOJI_ITEMS } from './emojis.js';
import { LUGARES, lugarSpan } from './lugares.js';
import { drawTransport, drawWarship } from './barcos.js';
import { drawMissileSprite } from './fx.js';
import { formatNumber, formatPercent, formatTime } from './format.js';
import { abrirDialogo, cerrarDialogo, contar, llenarAlVer, mostrar, ocultar, rodar, sinMovimiento, teclasGrupo } from './movimiento.js';
import { abrirPorton, portonActivo, saltarPorton } from './porton.js';
import { abrirGuia } from './guia.js';
import { errorReport } from './errores.js';
import { drawChart, drawSparkline } from './resumen.js';
import { VideoBoton, crearReproductor } from './repeticion-ui.js';
import { REPLAY_KEEP, clearReplays, loadReplay } from './repeticion-guardada.js';
import { olvidaPartida } from './partida-guardada.js';
import { frase } from './idioma.js';
import { mmss } from './resumen.js';
import { LEAGUES, PLACEMENT_GAMES, RANKED_AI, RANKED_FIXED_RULES, RANKED_ROOM, UNRANKED, aiDifficultyFor, badgeCanvas, drawBadge, inPlacement, nextGoal, paintBadge, paintBadgeIn, pointsFromMmr, previewResults, rankOf, rankText, seasonEnd, seasonName, seasonReward, rankArtReady, whenRankArt } from './rangos.js';
import {
  ACHIEVEMENTS, BANNERS, FRAMES, NAME_COLORS, PATTERNS, SHAPES, SYMBOLS, TITLES,
  achievementProgress, defaultProfile, grantAchievement, hasAchievement, isUnlocked, itemKey, levelInfo, nameColorOf, rememberConfig, rewardsOf, titleName, unlockText,
} from './profile.js';
import { ahora as ahoraEco, comprar as comprarEco, monedas as monedasDe, recompensasDiarias, reclamar as reclamarEco } from './economia.js';
import { cofresTexto, diaTienda, precioDe, soloCofre, ventaHoy } from './tienda.js';

/** ¿Se puede comprar hoy? (la tienda cambia cada día) → { key, precio, oferta? } o null */
const ventaDe = (item) => ventaHoy(itemKey(item), ahoraEco());
import { ProgresoUI, plazo } from './progreso-ui.js';
import { coopSlots, seatsSummary, settingsDiff } from './configurador.js';
import { BOMB_SKINS, BUILDING_SKINS, RARITIES, SHIP_SKINS, rarityOf } from './skins.js';
import { ACH_CATEGORIES, achCategory, achPoints, attachTip, esc, hideTip, itemTipHtml } from './rpg.js';
import { LOBBY_WAIT_MS } from './emparejamiento.js';
import { SECTIONS, sectionKeys } from './ajustes.js';
import { SettingsUI } from './ajustes-ui.js';
import { BadgeShine, SQUAD, emptySlot, memberCard, renderPlGuide } from './competitivo-ui.js';
import { HISTORY_RESULTS, LONELY_NOTICE, NO_RIVALS_TEXT, ONLINE_BETA, boardRows, filterHistory, historyRow, historySeasons, ladderView, officialLine, onlinePosition, ownPosition, queueBoard, queueGame, queueLabel, rankCell, rewardStatus, searchStatus } from './competitivo-datos.js';
import { rankCard } from './presumir.js';
import { ProfileView, TerritoryPreview } from './perfil-ui.js';
import { SKIN_CATS, skinShowcase } from './arte-skins.js';
import { abrirVentana, cerrarVentana, ventanaAbierta } from './ventana.js';
import { apurar, colaDeFondo, portada } from './ratos.js';
import { estClass } from './estandartes.js';
import { revestir } from './estandarte-rango.js';
import { PublicasUI } from './publicas-ui.js';
import { publicCounts, publicNow } from './publicas.js';
import { SENALES, SENAL_DE_NIVEL, barrasDe } from './senal.js';

/** Todo lo coleccionable, por catálogo (para contar la colección y buscar recompensas). */
const COLLECTION = [
  { cat: 'forma', col: 'emblema', name: 'Forma', type: 'Forma del emblema', list: SHAPES, desc: 'La forma de tu emblema.' },
  { cat: 'simbolo', col: 'emblema', name: 'Símbolo', type: 'Símbolo del emblema', list: SYMBOLS, desc: 'El símbolo de tu emblema.' },
  { cat: 'marco', col: 'marco', name: 'Marco', type: 'Marco del emblema', list: FRAMES, desc: 'Rodea tu emblema en el menú, en las salas y en la presentación de la partida.' },
  { cat: 'estandarte', col: 'estandarte', name: 'Estandarte', type: 'Estandarte', list: BANNERS, desc: 'El fondo de tu ficha y de tu insignia en el menú.' },
  { cat: 'patron', col: 'patron', name: 'Patrón', type: 'Patrón del territorio', list: PATTERNS, desc: 'El dibujo de tu territorio en el mapa; también lo ven los demás online.' },
  { cat: 'color', col: 'nombre', name: 'Nombre', type: 'Color del nombre', list: NAME_COLORS, desc: 'El color de tu nombre sobre el mapa.' },
  { cat: 'titulo', col: 'titulo', name: 'Título', type: 'Título', list: TITLES, desc: 'Acompaña a tu nombre en las fichas, las salas y la presentación.' },
  { cat: 'edificios', col: 'edificios', name: 'Edificios', type: 'Aspecto de edificios', list: BUILDING_SKINS, desc: '' },
  { cat: 'barcos', col: 'barcos', name: 'Barcos', type: 'Aspecto de barcos', list: SHIP_SKINS, desc: '' },
  { cat: 'bombas', col: 'bombas', name: 'Bombas', type: 'Aspecto de bombas', list: BOMB_SKINS, desc: '' },
  { cat: 'emoji', col: 'emoji', name: 'Emojis', type: 'Emoji de partida', list: EMOJI_ITEMS, desc: 'Se manda en la partida y sale en un globo sobre tu nación (también en línea).' },
];
const CATALOG = new Map(COLLECTION.map((c) => [c.cat, c]));
/** Pestañas de Aspecto: cinco grupos (cada parte de la colección va en uno). */
const COL_TABS = [['escudo', 'Escudo'], ['marco', 'Marco'], ['tarjeta', 'Tarjeta'], ['mapa', 'En el mapa'], ['emoji', 'Emojis']];
const GROUP_OF = { emblema: 'escudo', marco: 'marco', estandarte: 'tarjeta', nombre: 'tarjeta', titulo: 'tarjeta', patron: 'mapa', edificios: 'mapa', barcos: 'mapa', bombas: 'mapa', emoji: 'emoji' };
/** Qué es cada pestaña, en una frase. */
const COL_HELP = {
  escudo: 'Tu escudo sale en tu ficha, en las salas, en la clasificación y sobre tu país en el mapa.',
  marco: 'El marco rodea tu escudo en el menú, las salas y la presentación de la partida.',
  tarjeta: 'El fondo, el color de tu nombre y el título de tu ficha.',
  mapa: 'Cómo se ven tu territorio, tus edificios, tus barcos y tus bombas en la partida (también para los demás en línea).',
  emoji: 'Se mandan en la partida con el botón 😀 y salen en un globo sobre tu país.',
};
/** Escudos listos: forma, símbolo y colores de una vez. */
const PRESETS = [
  { name: 'Vanguardia', shape: 'escudo', symbol: 'estrella', bg: '#9b1c2c', fg: '#ffd23f' },
  { name: 'Marea', shape: 'circulo', symbol: 'ola', bg: '#1b4f9c', fg: '#f2f4f8' },
  { name: 'Cumbre', shape: 'escudo', symbol: 'montana', bg: '#1f6b3a', fg: '#ffd23f' },
  { name: 'Diana', shape: 'circulo', symbol: 'diana', bg: '#15171c', fg: '#ff4d6d' },
  { name: 'Cruzada', shape: 'escudo', symbol: 'cruz', bg: '#f2f4f8', fg: '#b3122e' },
  { name: 'Corazón', shape: 'escudo', symbol: 'corazon', bg: '#5b2a86', fg: '#f2f4f8' },
  { name: 'Bosque', shape: 'octogono', symbol: 'arbol', bg: '#1f6b3a', fg: '#e8eef8' },
  { name: 'Corona', shape: 'escudo', symbol: 'corona', bg: '#5b2a86', fg: '#ffd23f' },
  { name: 'Almirante', shape: 'rombo', symbol: 'ancla', bg: '#1b3f8f', fg: '#ffd23f' },
  { name: 'Pirata', shape: 'hexagono', symbol: 'calavera', bg: '#15171c', fg: '#e8eef8' },
  { name: 'Imperio', shape: 'estandarte', symbol: 'aguila', bg: '#15171c', fg: '#ffd23f' },
  { name: 'Realeza', shape: 'insignia', symbol: 'lis', bg: '#1b3f8f', fg: '#ffd23f' },
];
/** Colores heráldicos (fondo y símbolo) para el escudo. */
const PALETTES = [
  ['Gules y oro', '#9b1c2c', '#ffd23f'], ['Azur y plata', '#1b4f9c', '#f2f4f8'], ['Sinople y oro', '#1f6b3a', '#ffd23f'], ['Sable y oro', '#15171c', '#ffd23f'],
  ['Púrpura y plata', '#5b2a86', '#f2f4f8'], ['Azur y oro', '#1b3f8f', '#ffd23f'], ['Gules y plata', '#b3122e', '#ffffff'], ['Sable y plata', '#1b2133', '#e8eef8'],
  ['Naranja y negro', '#ff7a1c', '#1b2133'], ['Oro y gules', '#e6b422', '#9b1c2c'], ['Plata y azur', '#e8eef8', '#1b3f8f'], ['Turquesa y blanco', '#138a8a', '#ffffff'],
];

/** Plazas que se ofrecen: hasta el mayor aforo validado (DEV06). */
const MAX_HUMANS = VALIDATED_SEATS;

/** Colores rápidos para el territorio y el emblema. */
const SWATCHES = [
  '#2f7dff', '#1fb5ff', '#20c997', '#3ddc84', '#8bd346', '#ffd23f', '#ffa23d', '#ff6b3d',
  '#ff4d6d', '#e0483f', '#c2185b', '#b05cff', '#7b5cff', '#5b6b8c', '#f2f4f8', '#1b2133',
];

/** Lo que se muestra en el arsenal: dibujo del juego, nombre y para qué sirve (según las reglas). */
const ARSENAL = {
  capital: { name: 'Capital', text: 'Tu ayuntamiento: murallas, banco de tropas y escudo antimisiles. Se funda solo al empezar', price: 'Gratis', detail: 'Al empezar la conquista ya la tienes, donde te desplegaste; si prefieres otro sitio, múdala con «Mover» (gratis, conserva nivel y banco). Lejos de la frontera es más difícil de tomar; si cae, la corte se traslada con la mitad de sus mejoras.' },
  capUp: { name: 'Mejorar la capital', text: '+20 % de oro, más banco y murallas más fuertes y más amplias por nivel (hasta 12)', price: '150k oro + tropas' },
  city: { text: '+25 000 de techo de tropas por nivel' },
  port: { text: 'Mercantes: oro para ti y para el puerto de destino' },
  factory: { text: 'Vías y trenes: 10 000 de oro por tren (35 000 si es aliado)' },
  fort: { text: 'Conquistar a su alrededor cuesta ×3 de tiempo y bajas' },
  sam: { text: 'Intenta derribar las bombas que caen cerca' },
  warship: { text: 'Patrulla una zona del mar y hunde barcos' },
  transporte: { name: 'Desembarco', text: 'Lleva tropas por mar a otra costa', price: 'Tropas' },
  silo: { text: 'Lanza las bombas' },
  missile: { text: 'Arrasa una zona y la deja libre' },
  hbomb: { text: 'Arrasa una zona enorme' },
  mirv: { text: '24 cabezas repartidas por un país' },
};
/** Categorías del arsenal (portada y vista «Arsenal»). */
const ARSENAL_CATS = [
  { id: 'economia', name: 'Economía', text: 'Tu capital, oro, tropas, comercio y trenes', icon: 'factory', items: ['capital', 'capUp', 'city', 'port', 'factory'] },
  { id: 'defensa', name: 'Defensa', text: 'Protege tus fronteras y tu cielo', icon: 'fort', items: ['fort', 'sam', 'warship'] },
  { id: 'ataque', name: 'Ataque', text: 'Desembarcos y bombas', icon: 'missile', items: ['transporte', 'silo', 'missile', 'hbomb', 'mirv'] },
];

/** Novedades: las tres primeras salen en el carrusel de la portada; «Ver todas», la lista entera. */
const NEWS = [
  { tag: 'Mapa', title: 'Puntos en disputa', text: 'Cada tres minutos, varios puntos estratégicos del mapa —núcleos industriales, puertos clave y pasos que estén entre dos naciones— entran en disputa durante 90 segundos: pierden su guarnición, laten en dorado con su cuenta atrás y quien tenga cada uno cuando acabe se lleva un premio de oro, el mismo para cualquiera. La tarjeta 🎯 te dice cuál te toca más de cerca y te lleva hasta él. Solo cobra quien lo tiene al final: tomarlo y perderlo no da nada. Se puede apagar en las partidas personalizadas y no entra en el competitivo.', art: 2 },
  { tag: 'Partida', title: 'Repeticiones guardadas y en vídeo', text: 'La repetición de tus cinco últimas partidas se queda guardada en tu dispositivo: ábrela con «Ver repetición» en «Última partida» o desde la ficha de cada partida de tu historial. Y con «Vídeo» —también en la pantalla final— el juego crea un vídeo corto de la partida sobre el mapa para compartirlo o descargarlo. Todo se hace en tu navegador: no se sube nada a ningún sitio.', art: 1 },
  { tag: 'Partida', title: 'Reto diario y naciones con carácter', text: 'Cada día hay un reto: la misma partida para todo el mundo (mismo mapa, mismas naciones, mismas reglas y mismo reparto). Está en la portada, en «Reto diario»: gana lo antes posible, mejora tu marca y no rompas la racha. Y las naciones de la IA ya no juegan todas igual: cada una tiene su carácter —expansionista, industrial, comercial, defensiva, agresiva o diplomática— y lo ves en su ficha. En tus combates, cada tarjeta dice cómo va ese frente (▲ avanzas, ■ frenado, ▼ pierdes) y hacia dónde queda, y el 🏰 lo refuerza con la reserva de tu ayuntamiento.', art: 2 },
  { tag: 'Partida', title: 'Murallas que crecen contigo y ayuntamiento más simple', text: 'La muralla de tu ayuntamiento ya no aparece por tramos en círculo: nace pequeña junto al edificio y se va levantando a la vez que crece tu territorio, siempre por dentro de tu frontera, sin tapar el frente. Y su panel se queda en lo justo: el castillo con su nivel, Mejorar, la Reserva y Mover. En el móvil es una sola fila y mudar el ayuntamiento es tocar «Mover» y luego el sitio nuevo en el mapa. ¿Quieres todos los números? El Arsenal del menú tiene ahora «Tu ayuntamiento, nivel a nivel».', art: 1 },
  { tag: 'Partida', title: 'Se ve qué defiende cada puesto', text: 'Al levantar un puesto defensivo, tu territorio dentro de su círculo queda en un tono más oscuro: eso es lo que protege. Bajo el edificio, un escudo dice cuánto aguanta (×3, y más con cada nivel), y al colocarlo o mejorarlo ves el círculo y la cifra antes de pagar. También se ven las zonas de los rivales: sabrás dónde atacar sale caro.', art: 1 },
  { tag: 'Competitivo', title: 'Competitivo, de un vistazo', text: 'La página de Competitivo es ahora un panel, sin desplegables: la temporada y tus cifras a la izquierda, tu estandarte con los huecos para invitar y «Buscar partida» en el centro, y tus amigos y tu clan a la derecha, para invitarlos con un toque. Debajo, los mejores de la tabla, tus últimas partidas y el camino de ligas con tu premio. Y el portón de la entrada va un poco más despacio y luce más: cuarterones, herrajes, cerrojo que gira y haces de luz al abrirse.', art: 0 },
  { tag: 'Partida', title: 'Más fotogramas en equipos justos', text: 'Si tu móvil u ordenador no llega a los fotogramas, la partida ahora aligera sola los paneles (las cifras se refrescan algo menos y las barras avanzan sin transición): era casi un tercio de cada fotograma y el mapa se ve igual. En un equipo que va sobrado no cambia nada. Además, la portada trabaja menos en reposo y hemos limpiado código y estilos que ya no se usaban.', art: 2 },
  { tag: 'Competitivo', title: 'Estandartes de cada liga', text: 'En Competitivo tu insignia va arriba y de ella cuelga tu estandarte, ahora con un marco del material de tu liga: hierro forjado, bronce batido, plata, oro, platino, diamante… con brillos que van a más con el rango, hasta las llamas de Challenger (también en tu escuadra). «Sin clasificar» estrena emblema y cada insignia tiene su propia animación. Además, el menú va más suelto: lo pesado se prepara a ratos, sin tirones, y en el móvil ya no sale el recuadro azul al pulsar.', art: 0 },
  { tag: 'Competitivo', title: 'El portón de Competitivo', text: 'Tu rango ya se ve en la portada, en una placa con tu insignia, tus PL y lo que te falta para subir. Al entrar en Competitivo se cierra un portón con tu insignia en el sello y se abre de par en par, y dentro suena una banda sonora nueva, más épica, con cuerdas, timbales y metales (también en las clasificatorias). Y la tienda estrena aspecto: se desliza hacia abajo por categorías, con cintas de color, fichas grandes con relieve, pegatinas de descuento y todo con más vida.', art: 0 },
  { tag: 'Novedad', title: 'Menú más limpio y murallas que crecen', text: 'El menú va más ligero: cada sección es una sola página (lo demás se abre en una ventana), la tienda cabe en una pantalla y la barra de secciones es nueva, con cinco apartados. El Arsenal ahora se despliega aquí, en la portada. En la partida, las murallas de tu ayuntamiento nacen pequeñas, alrededor del edificio, y se amplían con cada nivel.', art: 1 },
  { tag: 'Competitivo', title: 'Presume de tu rango', text: 'La página de Competitivo es más vistosa: tu insignia entra con un fogonazo, tus PL suben a la vista y tus cifras van en fichas (con tu racha 🔥). «Presumir» crea una tarjeta con tu rango para compartirla o guardarla. Lo demás (ligas, temporada, partidas, mejores, recompensas y cómo se ganan los PL) va plegado con un resumen: tócalo para abrirlo.', art: 0 },
  { tag: 'Web', title: 'Instálala y juega sin conexión', text: 'Trinchera se instala como una aplicación (Ajustes › Más › Instalar; en el iPhone, Compartir › Añadir a pantalla de inicio): icono propio, carga al momento y contra la IA se juega sin internet. Logo nuevo, murallas de verdad alrededor de tu ayuntamiento (madera, piedra, torres y oro según su nivel) y, en el ordenador, la tecla ? con todos los atajos.', art: 2 },
  { tag: 'Partida', title: 'Directo a jugar', text: 'Tu ayuntamiento se funda solo al empezar, donde te despliegas (si prefieres otro sitio, «Mover» en su panel, la primera vez sin esperar). Una tarjeta 🎯 te dice el siguiente objetivo, quien llega al 50 % tiene que aguantarlo 30 s con todos avisados, la previsión de ataque dice el botín y en el móvil ya no se tapan los paneles. Y la primera partida es una guiada en el Mediterráneo.', art: 1 },
  { tag: 'Partida', title: 'Tu ayuntamiento abre el camino', text: 'Ya no hay pueblos: cada nivel del ayuntamiento desbloquea edificios (ciudad y puesto desde el principio, puerto al 2, fábrica al 4, antimisiles al 5, silo y bomba atómica al 6, bomba H al 8 y MIRV al 12), y su panel lo enseña en un camino de niveles. Puedes mudarlo gratis (luego, 3 minutos de espera). El suelo cuenta: la hierba se conquista antes que la roca o la nieve. Se gana con el 50 % del mundo, los puestos enemigos que tomas se derriban y las bombas dejan una zona arrasada que hay que reconquistar.', art: 1 },
  { tag: 'En línea', title: 'Si se va el anfitrión, seguís jugando', text: 'La sala y la partida ya no se acaban cuando se va quien la creó: el siguiente toma el relevo y seguís todos sincronizados. Y el clan tiene su propia página, con botón arriba: estandarte, cifras y la tabla de miembros. En las banderas, los países del mundo van primero, por continentes.', art: 0 },
  { tag: 'Partida', title: 'Más fluido al final de la partida', text: 'Con cientos de edificios y barcos el final iba a tirones: ahora la simulación es un 40 % más ligera, los barcos y los edificios lejanos se dibujan desde imágenes guardadas (los de otros países, de lejos, como puntos de su color) y, si tu equipo va justo, el juego baja solo los efectos. El oro ya no baja «solo»: ningún edificio se mejora sin que lo pidas. Y en el competitivo, cada jugador lleva el marco de su liga.', art: 0 },
  { tag: 'Partida', title: 'Mejora tus edificios tocándolos', text: 'Toca un edificio tuyo para ver su nivel, lo que gana con el siguiente y el botón «Mejorar» (también el antimisiles: más alcance, más disparos y más acierto). Y cada subida del ayuntamiento sale en el centro de la pantalla con lo que te da. Las fábricas unen como mucho 3 estaciones, las vías y los trenes son más finos y el final de partida ya no da tanto oro.', art: 1 },
  { tag: 'Mapa', title: 'Lugares estratégicos con guarnición', text: 'Núcleos, puertos clave, pasos y lugares de interés están defendidos por una guarnición fuerte: conquistar a su alrededor cuesta cinco veces más (el anillo discontinuo marca la zona). Y tomarlos ya no basta: al conquistarlo sale un 💰 con su precio debajo de él en el mapa: hasta que lo pulses y pagues ese oro (más cuanto más ingresas) no da nada, y ya activo aparece arriba a la derecha. Si lo pierdes, el nuevo dueño también tiene que pagar.', art: 2 },
  { tag: 'Partida', title: 'Tu ayuntamiento, a la vista', text: 'Subir la capital ya no es un botón más: tiene su panel con el nivel, un botón grande con lo que cuesta (o lo que te falta), oro, murallas y banco, y popups pequeños al pasar el ratón; «Más» despliega lo que da el siguiente nivel y los premios. Los bonos activos salen arriba a la derecha con su temporizador, y los iconos del mapa ya no son discos: escudos con almenas, rombos, hexágonos y placas.', art: 1 },
  { tag: 'Mapa', title: 'Colores vivos y más fluidez', text: 'Las naciones tienen ahora colores intensos y cada frontera lleva una línea oscura y una franja del color de la nación: se distinguen de un vistazo a cualquier zoom. Y la partida va más suelta: lo que cambia lejos de tu pantalla se pinta cuando llegas, y las cifras de ataque cuestan mucho menos de dibujar.', art: 2 },
  { tag: 'En línea', title: 'Jugar con amigos, sin fallos de conexión', text: 'Si tu wifi o tu operador bloquea los servidores públicos de salas, el juego ahora usa también un servidor propio de Trinchera en la misma web: si la página carga, podéis encontraros en la cola en línea y entrar por código. En Multijugador ves a qué servidores llegas.', art: 0 },
  { tag: 'Partida', title: 'Asedio a la capital', text: 'El banco de la capital es su guarnición: mientras tenga tropas, nadie toma su zona, y quien la ataca lo va vaciando soldado a soldado; solo con el banco a 0 empieza a entrar. La zona se ajusta a tu tierra (costas, ríos y fronteras) y se ve mejor, y el nivel de cada capital sale en un escudo junto a su nombre. Además, fronteras nítidas y con textura al acercarte, y jugar con amigos en línea es más fiable: si su servidor no te llega, se usa otro que compartáis.', art: 1 },
  { tag: 'Móvil', title: 'Construir es más fácil', text: 'Arrastra un edificio de la bandeja al mapa y suéltalo donde lo quieras. Si tocas un sitio sin hueco, se coloca en el hueco libre más cercano, y los edificios pueden ir más juntos que antes. Al elegir uno sale una franja pequeña en vez de la ficha entera (la ficha, manteniendo pulsado). Además: menús más compactos, pantallas de carga nuevas y el juego va más fluido en el móvil.', art: 0 },
  { tag: 'Partida', title: 'Emojis en la partida', text: 'Pulsa 😀 arriba (o la tecla Y) y manda un emoji a todos: sale en un globo sobre tu nación, también en línea. Desde la ficha de una nación, solo a ella. La IA también contesta y reacciona: se enfada si la atacas, celebra las alianzas y presume al tomar una capital. Hay 10 de serie, más por nivel y por gestas, y 14 en la tienda (Perfil → Aspecto → Emojis).', art: 1 },
  { tag: 'Mapa', title: 'Puntos de interés, más claros', text: 'Los puntos estratégicos vuelven a Partida rápida (capitales, núcleos industriales, puertos clave y pasos de montaña) y hay el triple. Ahora son medallones del color de su tipo con una etiqueta de lo que dan («+15 % oro», «Defensa ×1,6»), y los lugares de interés brillan con su premio. El Arsenal tiene una sección con todos ellos, y también la capital y los pueblos.', art: 2 },
  { tag: 'Perfil', title: 'Tu nombre, tu color y tu bandera', text: 'Tu nombre se escribe en la cabecera del perfil y el color se elige justo al lado. En el emblema puedes poner una bandera eligiéndola por su dibujo: comunidades autónomas, Euskal Herria y sus territorios, la II República, reinos históricos, regiones y casi todos los países del mundo. Y sale contigo en la partida.', art: 0 },
  { tag: 'Partida', title: 'Funda tu capital', text: 'Ahora cada jugador coloca su capital como un edificio: al empezar la conquista, pulsa «Fundar capital» y elige dónde, dentro de tu territorio (es gratis y ves sus murallas antes de colocarla). Hasta tenerla no puedes construir nada más. Las naciones de la IA nacen con la suya.', art: 2 },
  { tag: 'Competitivo', title: 'Tu escuadra y emblemas nuevos', text: 'Competitivo renovado: tu estandarte en el centro y cuatro huecos para tu escuadra. Pulsa «+» para invitar con un enlace (sin cuenta) o a tus amigos, y buscad partida juntos. Mientras buscas puedes moverte por el menú: un aviso flotante te sigue. Insignias de liga redibujadas y una guía de los PL con lo que te daría tu próxima partida.', art: 1 },
  { tag: 'Diseño', title: 'Pantallas de carga renovadas', text: 'Los pasos de la carga (cuartel, banderas, mapa, terreno…) son ahora insignias con su icono que se doran con un sello al terminar, unidas por una línea que se llena. Barra dorada con punta luminosa, mapa con marco y rosa de los vientos, y antes de cada partida, la vista previa de tu mapa con las banderas de sus países.', art: 2 },
  { tag: 'Ajustes', title: 'Ajustes gráficos y más fluidez', text: 'Ajustes renovados por secciones: calidad gráfica en un toque (Ahorro, Rendimiento, Equilibrada o Máxima), resolución del mapa, límite de fps, partículas, temblor, viñeta y contador de fps; qué nombres se ven en el mapa, tamaño de los paneles, volumen general, velocidad de la cámara y atajos de teclado. Y la partida va más fluida: el turno se reparte entre fotogramas, salir al menú es instantáneo y la conexión se recupera antes tras un corte.', art: 0 },
  { tag: 'Mapas', title: 'Mapas con más píxeles', text: 'Todos los mapas tienen ahora 1,78 veces más casillas (el mundo, 4000 × 2000) con la misma geografía: costas, ríos y fronteras más finos. La partida va al mismo ritmo: el techo de tropas, la zona inicial y el coste de conquistar cuentan superficie, no píxeles.', art: 2 },
  { tag: 'Competitivo', title: 'Clasificatorias con amigos', text: 'Al encontrar partida, la sala espera 30 s a que entre más gente de tu rango. Juega con amigos: abre una clasificatoria de grupo, invítales y busca rivales. Salas de competición sin código, rangos animados que estallan al subir y menos texto: lo demás, al pasar el ratón. En partida, la clasificación también por economía.', art: 1 },
  { tag: 'Partida', title: 'Interfaz de partida más limpia', text: 'Tus tropas, oro y territorio en una barra arriba; la clasificación con los tres primeros y tú; el banco aparte y la fuerza de ataque encima de los edificios. Las fichas enseñan lo esencial: mantén Mayús (o toca «Más detalles» en el móvil) para ver todo.', art: 2 },
  { tag: 'Novedades', title: 'Aspectos, gestas y ficha del comandante', text: 'Aspectos nuevos para tus edificios, barcos y bombas, que también ven los demás online. Todo lo coleccionable tiene rareza (común, poco común, rara, épica y legendaria) y una ficha al pasar el ratón o mantener pulsado. Perfil con tu ficha de comandante y Progreso renovado: camino de recompensas, diario de campaña, «casi lo tienes» y gestas por categorías con puntos.', art: 1 },
  { tag: 'Batalla', title: 'Interceptores y fábricas en red', text: 'Los misiles vuelan más despacio y los antimisiles lanzan un proyectil que se ve subir y los revienta en el aire. Cada fábrica tiende vías a varias estaciones a la vez, aprovecha la vía que pisa y, cuantas más fábricas, más trenes y más oro.', art: 2 },
  { tag: 'Novedades', title: 'Salas de 32 y rangos por cola', text: 'Salas de hasta 32 jugadores con accesos a 4, 8, 16, 24 y 32 plazas; el anfitrión edita las reglas en borrador y las aplica de una vez. La clasificatoria contra la IA y la de en línea tienen ahora rangos separados (tu rango de antes queda como histórico). Y más: salidas explicadas, previsión de cada ataque, amortización en las fichas y repetir tu última partida tal cual.', art: 1 },
  { tag: 'Mejoras', title: 'Más ligero y más pulido', text: 'Cada versión nueva se descarga en una quinta parte (los mapas se guardan en tu navegador), arreglos en amigos y clanes, colonias que ya no encabezan la clasificación, Arsenal y Progreso mejor colocados y nuevas animaciones al pulsar y al poder construir.', art: 0 },
  { tag: 'Social', title: 'Amigos y clanes', text: 'Añade amigos con tu código, mira quién está en línea e invítales a tu sala. Funda un clan con su etiqueta e insignia o únete a uno. Y un perfil renovado, con tus cifras a la vista.', art: 0 },
  { tag: 'Capital', title: 'Una capital que crece hasta el nivel 12', text: 'Murallas de píxeles que se engrosan con las tropas del banco, un botón para guardar y un emblema que pasa de piedra a oro. Cada nivel cuesta oro y tropas y trae premios que ves por adelantado.', art: 1 },
  { tag: 'Defensa', title: 'Capital con banco de tropas', text: 'Guarda soldados en tu capital y sácalos cuando los necesites. Una sola mejora le da oro y más banco; sus murallas, afueras y escudo antimisiles la hacen mucho más dura. Los antimisiles disparan salvas y casi no fallan.', art: 1 },
  { tag: 'Economía', title: 'Tu capital y un territorio que produce', text: 'Cuanto más grande, más oro. Fundas tu capital amurallada donde quieras y la mejoras sin llenar el mapa de edificios; hay pueblos, pesqueros y lugares de interés con premios.', art: 1 },
  { tag: 'Mapa', title: 'Frentes en rojo', text: 'Las fronteras donde se lucha se ponen rojas, los barcos marcan dónde van a desembarcar y el tooltip es más pequeño y claro.', art: 2 },
  { tag: 'Mapa', title: 'Colores y banderas', text: 'Cada país se distingue de sus vecinos, los barcos llevan su bandera y los territorios sueltos de una nación, también.', art: 2 },
  { tag: 'Mapas', title: 'Seis regiones nuevas', text: 'Mediterráneo, Oriente Medio, Centroamérica y el Caribe, Sudeste Asiático, Extremo Oriente y Asia del Sur: más detalle por país y partidas más cortas.', art: 2 },
  { tag: 'Menús', title: 'Menú más fluido', text: 'Pestañas y páginas cambian sin tirones y el menú gasta mucho menos mientras lo miras, también en el móvil.', art: 0 },
  { tag: 'Mapa', title: 'Cámara fluida', text: 'El zoom y el desplazamiento se deslizan con suavidad, con inercia al soltar, y la cámara vuela hasta cada frente.', art: 2 },
  { tag: 'Partida', title: 'Fin de partida y revancha', text: 'Al acabar, la cámara enseña el mapa entero y puedes jugar la revancha con las mismas reglas.', art: 1 },
  { tag: 'Menús', title: 'Menús renovados', text: 'Transiciones suaves, Perfil y Aspecto juntos, guía de juego y un menú en partida con ajustes rápidos.', art: 0 },
  { tag: 'Reglas', title: 'Mecánicas nuevas', text: 'Techo de tropas, regeneración, combate, cerco y retirada siguen ahora la especificación al pie de la letra.', art: 0 },
  { tag: 'Arsenal', title: 'Bomba H y MIRV', text: 'El silo lanza dos bombas nuevas: la H arrasa una zona enorme y el MIRV reparte 24 cabezas por un país.', art: 1 },
  { tag: 'Mapas', title: 'El mundo, más grande', text: 'Mapa del mundo de 4000 × 2000 casillas con 156 países y sus ríos de verdad.', art: 2 },
];
const NEWS_SLIDES = 3;

const $ = (id) => document.getElementById(id);
const DIFFICULTY = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil', imposible: 'Imposible' };
const VICTORY_NAMES = { dominio: 'Dominación', capitales: 'Capitales', economia: 'Economía', supervivencia: 'Supervivencia' };
/** Naciones de la IA en una partida online (más cargan demasiado el lockstep). */
const ONLINE_MAX_BOTS = MAX_ONLINE_BOTS;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c != null) node.append(c);
  return node;
}

// ------------------------------------------------- Competitivo: utilidades

/** Racha de clasificatorias: del último resultado hacia atrás, mientras sea del mismo signo. */
function rankedStreak(hist) {
  let n = 0;
  let sign = 0;
  for (const h of hist) {
    const sg = h.delta > 0 || (h.delta === 0 && h.puesto === 1) ? 1 : h.delta < 0 || h.abandono ? -1 : 0;
    if (!sg) break;
    if (!sign) sign = sg;
    if (sg !== sign) break;
    n++;
  }
  return { n, sign };
}

/** Color de un resultado: victoria (oro), suma (verde), resta (rojo) o neutro. */
function resultClass(h) {
  if (h.anulada) return 'neutra';
  if (!h.abandono && h.puesto === 1) return 'victoria';
  if (h.delta > 0) return 'buena';
  return h.delta < 0 ? 'derrota' : 'neutra';
}

/** Partidas que enseña el historial de Competitivo de una vez («Ver más» añade otras tantas). */
const HISTORY_PAGE = 15;

/** «hace 5 min», «hace 3 h», «hace 2 días». */
function haceTiempo(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return `hace ${Math.max(1, m)} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} día${d === 1 ? '' : 's'}`;
}

/** Curva pequeña de tus PL para la cabecera de «Esta temporada». */
/** Icono de trazo (viewBox 24) para las fichas de Competitivo. */
function trazo(d) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'trazo');
  svg.innerHTML = `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  return svg;
}
const CP_ICO = {
  maquina: 'M8 8h8a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3zM12 8V4.5M9.5 13v1.5M14.5 13v1.5M2.5 12.5v3M21.5 12.5v3',
  mundo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c3.2 3.2 3.2 14.8 0 18M12 3c-3.2 3.2-3.2 14.8 0 18',
  amigos: 'M8.5 11a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M2.5 19.5c.4-3.4 2.8-5.3 6-5.3s5.6 1.9 6 5.3M16.5 11.2a2.7 2.7 0 1 0-.9-5.2M17.5 14.4c2.3.5 3.7 2.2 4 5.1',
  clan: 'M12 3l7 3v5c0 4.4-3 7.8-7 9-4-1.2-7-4.6-7-9V6zM9 12l2 2 4-4',
  copa: 'M8 21h8M12 16.5V21M7 4h10v5a5 5 0 0 1-10 0zM7 6H4.5a2.5 2.5 0 0 0 2.6 3.6M17 6h2.5a2.5 2.5 0 0 1-2.6 3.6',
  espadas: 'M4 4l11 11M4 4v3.2M4 4h3.2M12.5 16.5l4-4M15.5 15.5l4 4M20 4L9 15M20 4v3.2M20 4h-3.2M11.5 16.5l-4-4M8.5 15.5l-4 4',
  bandera: 'M5 21V4M5 4h11l-2 4 2 4H5',
  barras: 'M4 20V11M10 20V5M16 20v-6M2 20h20',
  diana: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18M12 16.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9M12 12.6v-1.2',
  cima: 'M3 19l6-10 3.5 5.5L15 11l6 8zM9 9V4.5M9 4.5h4l-1.2 1.6L13 7.7H9',
  regalo: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3.6-6-3.4-5 0M12 7c1.5-3.6 6-3.4 5 0',
  racha: 'M12 21c-3.6 0-6-2.4-6-5.6 0-2.6 1.6-4.2 2.8-5.8.9-1.2 1.4-2.6 1.2-4.6 2.6 1.2 4.2 3.4 4.4 5.8.8-.6 1.3-1.5 1.5-2.6 1.4 1.6 2.1 3.6 2.1 5.6 0 4-2.6 7.2-6 7.2z',
};

/**
 * La curva de tus puntos (de la partida más antigua a la última): la
 * cabecera con lo que has ganado o perdido y el dibujo. `id` distingue el
 * relleno de cada copia (la ficha de la temporada y la ventana del historial).
 */
function plChart(pts, id) {
  const W = 320;
  const H = 90;
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const span = Math.max(40, hi - lo);
  const y = (v) => H - 8 - ((v - lo) / span) * (H - 18);
  const x = (i) => 6 + (i / (pts.length - 1)) * (W - 12);
  const line = pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'cp-curva');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Tus puntos en las últimas ${pts.length} partidas: de ${pts[0]} a ${pts[pts.length - 1]}`);
  // Estirada a todo el ancho; el trazo, del mismo grosor
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.innerHTML = `<defs><linearGradient id="cp-relleno-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(242,179,61,0.35)"/><stop offset="1" stop-color="rgba(242,179,61,0)"/></linearGradient></defs>
      <polygon points="${x(0)},${H} ${line} ${x(pts.length - 1)},${H}" fill="url(#cp-relleno-${id})"/>
      <polyline points="${line}" fill="none" stroke="#f2b33d" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  const dif = pts[pts.length - 1] - pts[0];
  return [el('div', { class: 'cp-curva-cab' }, el('small', { text: 'Tus puntos' }), el('small', { class: dif >= 0 ? 'sube' : 'baja', text: `${dif >= 0 ? '+' : '−'}${Math.abs(dif)} en ${pts.length - 1} partida${pts.length === 2 ? '' : 's'}` })), svg];
}

/**
 * Datos de un mapa real ya decodificados (terreno, relieve y ríos). Los que
 * se usan sin parar (el mundo y Europa, en la portada y los dibujos) se
 * guardan; para una miniatura se decodifica, se pinta y se suelta: con doce
 * mapas reales, guardarlos todos eran decenas de MB en el móvil.
 */
const realCache = new Map();
/** Llama a `fn` cuando esté el mapa real `id` (en la web cada uno llega aparte; si falla la descarga, se reintenta). */
function whenMaps(fn, id = 'mundo') {
  loadMapData(id).then(fn, () => setTimeout(() => whenMaps(fn, id), 2000));
}
function decodePreview(id) {
  const it = decodePreviewSteps(id);
  let r;
  do r = it.next();
  while (!r.done);
  return r.value;
}
/** Lo mismo, con una parada tras cada parte (terreno, relieve y ríos): para hacerlo de fondo sin tirón. */
function* decodePreviewSteps(id) {
  const data = REAL_MAP_DATA[id];
  const { w, h } = data;
  const terrain = new Uint8Array(w * h);
  const bin = atob(data.rle);
  yield;
  for (let k = 0, i = 0; k < bin.length; k++) {
    const b = bin.charCodeAt(k);
    terrain.fill(b >> 6, i, i + (b & 63) + 1);
    i += (b & 63) + 1;
  }
  yield;
  const mid = data.lat ? (((data.lat[0] + data.lat[1]) / 2) * Math.PI) / 180 : 0;
  const tileKm = data.lon ? ((data.lon[1] - data.lon[0]) * 111 * Math.max(0.3, Math.cos(mid))) / w : 5;
  const relief = data.relief ? decodeRelief(data.relief) : null;
  yield;
  return { w, h, terrain, relief, tileKm, countries: data.countries, lat: data.lat || null, river: markRivers(w, h, terrain, RIVERS[id] || []) };
}
/** Lo mismo que realPreviewData, a pasos (para hacerlo de fondo). */
function* realPreviewSteps(id) {
  if (!realCache.has(id)) {
    const d = yield* decodePreviewSteps(id);
    if (!realCache.has(id)) realCache.set(id, d);
  }
  return realCache.get(id);
}
function realPreviewData(id) {
  let d = realCache.get(id);
  if (!d) realCache.set(id, (d = decodePreview(id)));
  return d;
}

/**
 * Un trozo de unos datos ya decodificados, entre las longitudes `lon` y las
 * latitudes `lat` (proyección de Miller, la de los mapas): Europa sale del
 * mundo sin bajar su mapa.
 */
function cropPreview(d, lon, lat) {
  const miller = (deg) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((deg * Math.PI) / 180)));
  const top = miller(d.lat[1]);
  const fy = (deg) => (top - miller(deg)) / (top - miller(d.lat[0]));
  const step = d.relief?.step || 1;
  // (el origen, en la rejilla del relieve)
  const ax = Math.floor((((lon[0] + 180) / 360) * d.w) / step) * step;
  const ay = Math.floor((fy(lat[1]) * d.h) / step) * step;
  const w = Math.round(((lon[1] + 180) / 360) * d.w) - ax;
  const h = Math.round(fy(lat[0]) * d.h) - ay;
  const cut = (src, sw, x0, y0, cw, ch) => {
    const out = new src.constructor(cw * ch);
    for (let y = 0; y < ch; y++) out.set(src.subarray((y0 + y) * sw + x0, (y0 + y) * sw + x0 + cw), y * cw);
    return out;
  };
  let relief = null;
  if (d.relief) {
    const r = d.relief;
    const gx = ax / step;
    const gy = ay / step;
    const gw = Math.min(r.w - gx, Math.ceil(w / step) + 2);
    const gh = Math.min(r.h - gy, Math.ceil(h / step) + 2);
    relief = { w: gw, h: gh, step, data: cut(r.data, r.w, gx, gy, gw, gh) };
  }
  // Latitudes reales del borde de arriba y de abajo del trozo
  const latAt = (f) => {
    const m = top - f * (top - miller(d.lat[0]));
    return (2.5 * (Math.atan(Math.exp(0.8 * m)) - Math.PI / 4) * 180) / Math.PI;
  };
  return {
    w,
    h,
    terrain: cut(d.terrain, d.w, ax, ay, w, h),
    relief,
    river: d.river ? cut(d.river, d.w, ax, ay, w, h) : null,
    tileKm: d.tileKm,
    lat: [latAt((ay + h) / d.h), latAt(ay / d.h)],
  };
}

/** Casillas de tierra de un mapa (para calcular las colonias automáticas sin cargarlo). */
const landCache = new Map();
function landTilesOf(id) {
  if (landCache.has(id)) return landCache.get(id);
  let n = 0;
  if (REAL_MAP_DATA[id] && !REAL_MAP_DATA[id].rle) {
    // (en la web, antes de que llegue el terreno: la cuenta del paquete)
    return REAL_MAP_DATA[id].land || Math.round(REAL_MAP_DATA[id].w * REAL_MAP_DATA[id].h * 0.3);
  }
  if (REAL_MAP_DATA[id]) {
    // Se cuentan los tramos de tierra del terreno codificado, sin decodificarlo entero
    const bin = atob(REAL_MAP_DATA[id].rle);
    for (let k = 0; k < bin.length; k++) {
      const b = bin.charCodeAt(k);
      if (b >> 6) n += (b & 63) + 1;
    }
  } else {
    const size = MAP_SIZES[id] || MAP_SIZES.mediano;
    n = Math.round(size.w * size.h * 0.42);
  }
  landCache.set(id, n);
  return n;
}

/** Miniatura de un mapa (real o aleatorio con semilla fija) con el mismo estilo que la partida. */
function thumbData(id) {
  if (REAL_MAP_DATA[id]) return realCache.get(id) || decodePreview(id);
  const size = MAP_SIZES[id];
  const map = generateMap(Math.round(size.w / (3 * RES)), Math.round(size.h / (3 * RES)), 7 + Object.keys(MAP_SIZES).indexOf(id));
  return { w: map.width, h: map.height, terrain: map.terrain, relief: map.relief, tileKm: map.tileKm * 3, river: map.river };
}
function mapThumb(id, width = 168) {
  const data = thumbData(id);
  const c = el('canvas', { width, height: Math.round((width * data.h) / data.w), 'aria-hidden': 'true' });
  paintMapPreview(c, data);
  return c;
}
/** Un rato libre del navegador: resuelve con los milisegundos que se pueden gastar. */
const freeTime = () =>
  new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback((d) => resolve(d.didTimeout ? 6 : Math.max(3, Math.min(10, d.timeRemaining() - 1))), { timeout: 300 });
    else setTimeout(() => resolve(6), 16);
  });
/**
 * La miniatura pintada a ratos (las que se hacen de fondo, sin prisa): primero
 * los datos del mapa y luego el pintado, unas filas en cada rato libre. Sale
 * la misma imagen que de golpe.
 */
async function mapThumbIdle(id, width) {
  let data = REAL_MAP_DATA[id] ? realCache.get(id) : thumbData(id);
  if (!data) {
    const pasos = decodePreviewSteps(id);
    for (let r = pasos.next(); !(data = r.value); r = pasos.next()) await freeTime();
  }
  const c = el('canvas', { width, height: Math.round((width * data.h) / data.w), 'aria-hidden': 'true' });
  const it = paintMapPreviewSteps(c, data, null, 6);
  for (;;) {
    const ms = await freeTime();
    const t0 = performance.now();
    let r;
    do r = it.next();
    while (!r.done && performance.now() - t0 < ms);
    if (r.done) return c;
  }
}

/**
 * Miniatura ya hecha de un mapa real (en la web, un PNG del paquete): así el
 * menú enseña los mapas sin bajar su terreno. Promesa de la imagen (o null).
 */
const miniImages = new Map();
function miniImage(id) {
  const file = REAL_MAP_DATA[id]?.mini;
  if (!file || typeof Image === 'undefined') return Promise.resolve(null);
  let p = miniImages.get(id);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = file;
    });
    miniImages.set(id, p);
  }
  return p;
}

/** Miniaturas ya pintadas (una por mapa y ancho): se copian en vez de rehacerlas. */
const thumbCache = new Map();
/** ¿Se puede pintar ya la miniatura (sin esperar a nada)? */
const thumbNow = (id, width) => thumbCache.has(`${id}:${width}`) || !REAL_MAP_DATA[id] || mapReady(id);
function thumbSource(id, width) {
  const key = `${id}:${width}`;
  let src = thumbCache.get(key);
  if (!src) {
    src = mapThumb(REAL_MAP_DATA[id] || MAP_SIZES[id] ? id : 'mundo', width);
    thumbCache.set(key, src);
  }
  return src;
}
/** Como `thumbSource`, pero si hay que pintarla se pinta a ratos (y si entre tanto alguien la pintó de golpe, vale esa). */
async function thumbSourceIdle(id, width) {
  const key = `${id}:${width}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const c = await mapThumbIdle(REAL_MAP_DATA[id] || MAP_SIZES[id] ? id : 'mundo', width);
  if (!thumbCache.has(key)) thumbCache.set(key, c);
  return thumbCache.get(key);
}
/**
 * La miniatura, cuando se pueda: con el mapa ya en memoria (o uno aleatorio)
 * se pinta; si no, se escala la ya hecha del paquete; y si tampoco hay, se
 * espera al mapa.
 */
async function thumbSourceAsync(id, width) {
  if (thumbNow(id, width)) return thumbSourceIdle(id, width);
  const img = await miniImage(id);
  if (thumbNow(id, width)) return thumbSourceIdle(id, width);
  if (!img) {
    await new Promise((resolve) => whenMaps(resolve, id));
    return thumbSourceIdle(id, width);
  }
  const c = el('canvas', { width, height: Math.round(width * thumbRatio(id)), 'aria-hidden': 'true' });
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  thumbCache.set(`${id}:${width}`, c);
  return c;
}
function thumbCopy(id, width) {
  if (!thumbNow(id, width)) return lazyThumb(id, width, true);
  const src = thumbSource(id, width);
  const c = el('canvas', { width: src.width, height: src.height, 'aria-hidden': 'true' });
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

/** Proporción (alto / ancho) de la miniatura de un mapa, sin pintarla. */
function thumbRatio(id) {
  if (REAL_MAP_DATA[id]) return REAL_MAP_DATA[id].h / REAL_MAP_DATA[id].w;
  const size = MAP_SIZES[id] || MAP_SIZES.mediano;
  return Math.round(size.h / (3 * RES)) / Math.round(size.w / (3 * RES));
}

/**
 * Miniatura que se pinta cuando haya un rato libre (una por vez, la elegida
 * antes): el lienzo, ya con su tamaño, sale al momento y se rellena después.
 * Antes se pintaban todas al arrancar, de golpe, y con quince mapas era lo
 * que más tardaba en abrirse el menú.
 */
const thumbQueue = [];
let thumbPumping = false;
/** Algo pesado y sin prisa, cuando el navegador no tenga nada que hacer. */
function idleRun(fn) {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 4000 });
  else setTimeout(fn, 200);
}

function lazyThumb(id, width, first = false) {
  if (thumbCache.has(`${id}:${width}`)) return thumbCopy(id, width);
  const c = el('canvas', { width, height: Math.round(width * thumbRatio(id)), 'aria-hidden': 'true', class: 'por-pintar' });
  const job = { id, width, c };
  const queue = () => {
    if (first) thumbQueue.unshift(job);
    else thumbQueue.push(job);
    pumpThumbs();
  };
  // En la web, una miniatura que hay que bajar espera a verse (las galerías
  // se crean al arrancar, ocultas, y no deben quitarle red al mapa del mundo)
  if (!thumbNow(id, width) && typeof IntersectionObserver === 'function') {
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      queue();
    });
    seen.observe(c);
  } else queue();
  return c;
}
function pumpThumbs() {
  if (thumbPumping || !thumbQueue.length) return;
  thumbPumping = true;
  if (!portada.abierta()) {
    // (mientras se abre la página no se ve ninguna)
    portada.tras(() => {
      thumbPumping = false;
      pumpThumbs();
    });
    return;
  }
  const idle = typeof requestIdleCallback === 'function' ? (fn) => requestIdleCallback(fn, { timeout: 1200 }) : (fn) => setTimeout(fn, 40);
  idle(async () => {
    const job = thumbQueue.shift();
    if (job) {
      try {
        const src = await thumbSourceAsync(job.id, job.width);
        if (job.c.height !== src.height) job.c.height = src.height;
        job.c.getContext('2d').drawImage(src, 0, 0);
        job.c.classList.remove('por-pintar');
      } catch (err) {
        console.warn('Miniatura de mapa', job.id, err);
      }
    }
    thumbPumping = false;
    pumpThumbs();
  });
}

/** Todos los mapas: [id, nombre, detalle]. */
function mapEntries() {
  return [
    ...Object.entries(REAL_MAPS).map(([id, name]) => [id, name, `${REAL_MAP_DATA[id].countries.length} países`]),
    ...Object.entries(MAP_SIZES).map(([id, m]) => [id, `Aleatorio ${m.label.toLowerCase()}`, 'Nuevo mundo cada vez']),
  ];
}

/**
 * Selector de mapa (el mismo en «Contra la IA», «Crear sala» y el editor de
 * la sala): tarjetas con miniatura en una tira. Devuelve { set(id) }.
 */
function mapPicker(box, value, onChange) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  box.classList.add('selector-mapas');
  box.setAttribute('role', 'radiogroup');
  if (!box.hasAttribute('aria-labelledby')) box.setAttribute('aria-label', 'Mapa');
  const show = (id, smooth) => {
    const b = box.querySelector(`[data-map="${id}"]`);
    if (!b || box.scrollWidth <= box.clientWidth) return;
    const l = b.offsetLeft - box.offsetLeft;
    if (l < box.scrollLeft || l + b.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollTo({ left: l - 8, behavior: smooth && !sinMovimiento() ? 'smooth' : 'auto' });
  };
  const set = (id, smooth = false) => {
    for (const b of box.children) b.setAttribute('aria-checked', String(b.dataset.map === id));
    rodar(box);
    show(id, smooth);
  };
  box.replaceChildren(
    ...mapEntries().map(([id, name, sub]) => {
      const thumb = lazyThumb(id, Math.round(168 * dpr), id === value);
      return el(
        'button',
        {
          type: 'button',
          role: 'radio',
          class: 'mapa-tarjeta',
          'aria-checked': String(id === value),
          'data-map': id,
          onclick: () => {
            set(id, true);
            onChange(id);
          },
        },
        el('span', { class: 'mapa-mini' }, thumb),
        el('strong', { text: name }),
        el('small', { text: sub }),
      );
    }),
  );
  teclasGrupo(box);
  rodar(box);
  requestAnimationFrame(() => show(value, false));
  return { set };
}

const MULT_OPTS = [[0.5, '×0,5'], [1, '×1'], [2, '×2']];

/**
 * Editor de reglas de la partida, igual en «Contra la IA» y en la sala
 * multijugador: colonias, oro inicial, victoria, ritmos de tropas y oro,
 * precios, tregua, límite de tiempo y qué está permitido. Modifica `rules` en
 * el sitio y llama a `onChange()` tras cada cambio. `ctx.autoColonies()`:
 * cuántas colonias saldrían en automático. `refresh()` actualiza esa nota.
 */
function rulesEditor(prefix, rules, onChange, ctx) {
  const id = (s) => `${prefix}-${s}`;
  const change = () => onChange();
  // Colonias (bots débiles): «Auto» o un número fijo
  const colOut = el('strong');
  const colNote = el('small');
  const col = el('input', { id: id('colonias'), type: 'range', min: '-1', max: String(CONFIG.colonyMax), value: String(rules.colonies ?? -1) });
  const syncCol = () => {
    const v = Number(col.value);
    colOut.textContent = v < 0 ? 'Auto' : String(v);
    colNote.textContent = v < 0 ? `(${ctx.autoColonies()} en este mapa)` : '';
  };
  col.addEventListener('input', () => {
    const v = Number(col.value);
    rules.colonies = v < 0 ? null : v;
    syncCol();
    change();
  });
  // Oro inicial por escalones
  const goldOut = el('strong');
  const gold = el('input', { id: id('oro'), type: 'range', min: '0', max: String(GOLD_STEPS.length - 1), step: '1' });
  const goldIdx = (g) => GOLD_STEPS.reduce((best, v, i) => (Math.abs(v - g) < Math.abs(GOLD_STEPS[best] - g) ? i : best), 0);
  gold.value = String(goldIdx(rules.startGold || 0));
  const syncGold = () => {
    const v = GOLD_STEPS[Number(gold.value)];
    goldOut.textContent = v ? formatNumber(v) : 'Nada';
    rules.startGold = v;
  };
  gold.addEventListener('input', () => {
    syncGold();
    change();
  });
  syncGold();
  const seg = (label, key, options) => {
    const box = el('div', { class: 'segmentos', role: 'radiogroup', 'aria-label': label });
    segmented(box, options, rules[key], (v) => {
      rules[key] = v;
      change();
    });
    return el('div', { class: 'campo' }, el('span', { text: label }), box);
  };
  const toggle = (label, key) => {
    const input = el('input', { type: 'checkbox', id: id(key) });
    input.checked = rules[key] !== false;
    input.addEventListener('change', () => {
      rules[key] = input.checked;
      change();
    });
    return el('label', { class: 'interruptor' }, input, el('span', { text: label }));
  };
  // Modo de victoria: en Clásico no hay capitales, así que esa opción no sale.
  // Si estaba elegida y cambias a Clásico, pasa a Dominación y se dice junto al selector (DEV08)
  const victoryBox = el('div', { class: 'segmentos', role: 'radiogroup', 'aria-label': 'Modo de victoria' });
  const victoryNote = el('small', { class: 'nota-victoria', role: 'status' });
  const syncVictory = (fromProfile = false) => {
    const opts = [['dominio', 'Dominación'], ['capitales', 'Capitales'], ['economia', 'Economía'], ['supervivencia', 'Supervivencia']]
      .filter(([v]) => !(v === 'capitales' && rules.profile === 'clasico'));
    let note = rules.profile === 'clasico' ? 'En Clásico no hay victoria por capitales: no tiene puntos estratégicos.' : '';
    if (!opts.some(([v]) => v === rules.victory)) {
      if (fromProfile && rules.victory === 'capitales') note = 'Has elegido Clásico, que no tiene capitales que conquistar: el objetivo ha pasado de Capitales a Dominación.';
      rules.victory = 'dominio';
    }
    victoryNote.textContent = note;
    victoryNote.hidden = !note;
    victoryNote.classList.toggle('aviso', note.startsWith('Has elegido'));
    segmented(victoryBox, opts, rules.victory, (v) => {
      rules.victory = v;
      victoryNote.classList.remove('aviso');
      change();
    });
  };
  syncVictory();
  const profileNote = el('small', { class: 'nota-perfil' });
  const syncProfileNote = () => {
    const P = PROFILES[rules.profile] || PROFILES.trinchera;
    profileNote.textContent = rules.profile === 'clasico'
      ? 'Ritmo ágil, con puntos estratégicos y sin tecnologías'
      : 'Ritmo lento, con puntos estratégicos y tecnologías';
    profileNote.title = `Versión de las reglas: ${P.id}`;
  };
  syncProfileNote();
  const profileBox = el('div', { class: 'segmentos', role: 'radiogroup', 'aria-label': 'Perfil de reglas' });
  segmented(profileBox, Object.entries(PROFILES).map(([k, P]) => [k, P.name]), rules.profile, (v) => {
    rules.profile = v;
    syncProfileNote();
    syncVictory(true);
    change();
  });
  // Reglas en tres grupos (DEV10): objetivo y duración, economía y tropas, combate y diplomacia
  const group = (title, ...fields) => el('fieldset', { class: 'reglas-grupo' }, el('legend', { text: title }), ...fields);
  const box = el('div', { class: 'reglas-rejilla' },
    el('div', { class: 'campo campo-perfil' }, el('span', {}, 'Perfil de reglas ', profileNote), profileBox),
    group('Objetivo y duración',
      el('div', { class: 'campo' }, el('span', { text: 'Modo de victoria' }), victoryBox, victoryNote),
      seg('Victoria al conquistar (dominación)', 'winShare', WIN_SHARES.map((v) => [v, `${Math.round(v * 100)} %`])),
      seg('Límite de tiempo (gana quien tenga más)', 'timeLimitMin', TIME_LIMITS.map((v) => [v, v ? `${v} min` : 'Sin límite'])),
    ),
    group('Economía y tropas',
      el('label', { class: 'campo' }, el('span', {}, 'Colonias (bots débiles) ', colOut, ' ', colNote), col),
      el('label', { class: 'campo' }, el('span', {}, 'Oro inicial ', goldOut), gold),
      seg('Economía', 'economy', [['fixed', 'Oro fijo'], ['workers', 'Con trabajadores']]),
      seg('Crecimiento de tropas', 'troopMult', MULT_OPTS),
      seg('Ingresos de oro', 'goldMult', MULT_OPTS),
      seg('Precios de edificios', 'priceMult', MULT_OPTS),
    ),
    group('Combate y diplomacia',
      seg('Tregua inicial (sin ataques entre naciones)', 'truceMin', TRUCE_MINS.map((v) => [v, v ? `${v} min` : 'No'])),
      el('div', { class: 'interruptores' },
        toggle('Misiles y antimisiles', 'missiles'),
        toggle('Buques de guerra', 'warships'),
        toggle('Alianzas', 'alliances'),
        toggle('Desembarcos', 'boats'),
        toggle('Fábricas y trenes', 'factories'),
        toggle('Caracteres de la IA', 'aiProfiles'),
        toggle('Puntos en disputa', 'disputes'),
        toggle('Parte de guerra cada 5 min (parón y alto el fuego)', 'breaks'),
      ),
    ),
  );
  // Salas (al crearlas y al editarlas): nación compartida por parejas y roles opcionales
  if (prefix === 'sala' || prefix === 'crear') {
    const optIn = (label, key, title) => {
      const input = el('input', { type: 'checkbox', id: id(key) });
      input.checked = rules[key] === true;
      input.addEventListener('change', () => {
        rules[key] = input.checked;
        if (key === 'coop' && !input.checked) {
          rules.coopRoles = false;
          const roles = document.getElementById(id('coopRoles'));
          if (roles) roles.checked = false;
        }
        change();
      });
      return el('label', { class: 'interruptor', title }, input, el('span', { text: label }));
    };
    box.append(group('Cooperativo',
      el('div', { class: 'interruptores coop' },
        optIn('Cooperativo: cada dos jugadores llevan una misma nación', 'coop', 'Por orden de llegada a la sala: 1.º y 2.º juntos, 3.º y 4.º juntos…'),
        optIn('Con roles: uno el mando militar y otro la economía y la diplomacia', 'coopRoles', 'Evita compras o ataques por accidente: cada uno solo puede hacer lo suyo'),
      ),
      el('small', { class: 'nota', text: 'Con un número impar de jugadores, el último en llegar lleva su nación en solitario (se marca en la lista de la sala).' }),
    ));
  }
  box.refresh = syncCol;
  syncCol();
  return box;
}

/**
 * Plazas de una sala (DEV06): − y + y accesos a 4, 8, 16, 24 y 32. `min()`
 * da el aforo mínimo (los que ya tienen plaza, con los que reconectan).
 */
function seatPicker(value, min, onChange) {
  let v = value;
  const out = el('output', { text: String(v) });
  const less = el('button', { type: 'button', 'aria-label': 'Una plaza menos', text: '−' });
  const more = el('button', { type: 'button', 'aria-label': 'Una plaza más', text: '+' });
  const cuts = el('div', { class: 'atajos-plazas' });
  const note = el('small', { class: 'nota nota-plazas' });
  const set = (n) => {
    const lo = Math.max(MIN_HUMANS, min());
    const next = Math.max(lo, Math.min(MAX_HUMANS, n));
    if (next !== v) {
      v = next;
      onChange(v);
    }
    paint();
  };
  const paint = () => {
    const lo = Math.max(MIN_HUMANS, min());
    out.textContent = String(v);
    less.disabled = v <= lo;
    more.disabled = v >= MAX_HUMANS;
    cuts.replaceChildren(...SEAT_SHORTCUTS.map((n) => el('button', { type: 'button', class: 'atajo-plazas', 'aria-pressed': String(v === n), disabled: n < lo, text: String(n), onclick: () => set(n) })));
    note.textContent = lo > MIN_HUMANS ? `No puede bajar de ${lo}: ya tienen plaza (contando a quien se está reconectando).` : '';
  };
  less.addEventListener('click', () => set(v - 1));
  more.addEventListener('click', () => set(v + 1));
  paint();
  const box = el('div', { class: 'selector-plazas' }, el('div', { class: 'paso', role: 'group', 'aria-label': 'Plazas' }, less, out, more), cuts, note);
  box.refresh = (value) => {
    if (Number.isFinite(value)) v = value;
    paint();
  };
  return box;
}

/** Control segmentado (botones excluyentes). */
function segmented(box, options, current, onChange) {
  box.replaceChildren(
    ...options.map(([value, label]) => {
      const btn = el('button', { type: 'button', role: 'radio', 'aria-checked': String(value === current), text: label });
      btn.addEventListener('click', () => {
        for (const b of box.children) b.setAttribute('aria-checked', String(b === btn));
        rodar(box);
        onChange(value);
      });
      return btn;
    }),
  );
  teclasGrupo(box);
  rodar(box);
}

/** Resumen de las reglas para la sala: "Victoria 70 % · sin misiles…". */
export function rulesSummary(r) {
  if (!r) return '';
  const modes = { capitales: 'victoria por capitales', economia: 'victoria económica', supervivencia: 'supervivencia' };
  const parts = [(PROFILES[r.profile] || PROFILES.trinchera).name, modes[r.victory] || `victoria al ${Math.round(r.winShare * 100)} %`];
  if (r.economy === 'workers') parts.push('economía con trabajadores');
  if (r.startGold) parts.push(`${formatNumber(r.startGold)} de oro inicial`);
  if (Number.isFinite(r.colonies)) parts.push(`${r.colonies} ${r.colonies === 1 ? 'colonia' : 'colonias'}`);
  const mult = (v) => (v === 0.5 ? '×0,5' : `×${v}`);
  if (r.troopMult && r.troopMult !== 1) parts.push(`tropas ${mult(r.troopMult)}`);
  if (r.goldMult && r.goldMult !== 1) parts.push(`oro ${mult(r.goldMult)}`);
  if (r.priceMult && r.priceMult !== 1) parts.push(`precios ${mult(r.priceMult)}`);
  if (r.truceMin) parts.push(`tregua de ${r.truceMin} min`);
  if (r.timeLimitMin) parts.push(`límite de ${r.timeLimitMin} min`);
  if (r.alliances === false) parts.push('sin alianzas');
  if (r.coop) parts.push(r.coopRoles ? 'cooperativo por parejas con roles' : 'cooperativo por parejas');
  if (r.boats === false) parts.push('sin desembarcos');
  if (r.factories === false) parts.push('sin fábricas');
  if (!r.missiles) parts.push('sin misiles');
  if (!r.warships) parts.push('sin buques');
  return parts.join(' · ');
}

/**
 * Pestañas del selector de banderas del emblema (los grupos del catálogo;
 * «org» va con los países). Los países del mundo, primero y por continentes.
 */
const FLAG_GROUPS = [
  ['pais', 'Países del mundo'],
  ['es', 'España'],
  ['eus', 'Euskal Herria'],
  ['his', 'Históricas'],
  ['reg', 'Regiones'],
];
const CONTINENTS = [
  ['', 'Todos'],
  ['europa', 'Europa', 'ax al de ad at by be ba bg cz cy hr dk sk si es ee fi fr gi gr gg hu ie im is fo it je xk lv li lt lu mk mt md mc me no nl pl pt gb ro ru sm rs se ch ua va eu'],
  ['america', 'América', 'ai ag ar aw bs bb bz bm bo br bq ca cl co cr cu cw dm ec sv us gd gl gp gt gf gy ht hn jm ky fk tc vg vi mq mx ms ni pa py pe pr do bl kn mf pm vc lc sx sr tt uy ve gs'],
  ['asia', 'Asia', 'af sa am az bd bh bn bt kh qa cn kp kr ae ge ph hk in id iq ir il jp jo kz kg kw la lb mo my mv mn mm np om pk ps sg sy lk tw tj th tl tr tm uz vn ye cx cc'],
  ['africa', 'África', 'ao dz bj bw bf bi cv cm td km cg ci eg er sz et ga gm gh gn gq gw ke ls lr ly mg mw ml ma mu mr yt mz na ne ng cd cf re rw eh sh st sn sc sl so za sd ss tz tg tn ug dj zm zw'],
  ['oceania', 'Oceanía', 'au fj gu nf ck mp mh pn sb ki fm nr nu nc nz pw pg pf ws as tk to tv vu wf aq'],
];
/** Continente de cada país (para filtrar la rejilla). */
const CONTINENT_OF = new Map(CONTINENTS.flatMap(([id, , list]) => (list ? list.split(' ').map((c) => [c, id]) : [])));

/** Máximo de bots en un mapa real: uno por país disponible. */
/** Máximo de naciones rivales en cualquier mapa (en los reales, las que pasen de los países son inventadas). */
const MAX_BOTS = 200;
function maxBotsFor() {
  return MAX_BOTS;
}


/** «1:05» a partir de milisegundos. */
function clock(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function emblemCanvas(emblem, size = 32) {
  const c = el('canvas', { width: size * 2, height: size * 2, class: 'emblema', 'aria-hidden': 'true' });
  c.style.width = c.style.height = `${size}px`;
  drawEmblem(c.getContext('2d'), emblem, size, size, size * 1.8);
  return c;
}

function patternCanvas(patternId, color, w = 96, h = 56) {
  const c = el('canvas', { width: w, height: h, 'aria-hidden': 'true' });
  const ctx = c.getContext('2d');
  const [r, g, b] = hexToRgb(color);
  const fn = PATTERN_FNS[patternId];
  const cell = 4;
  for (let y = 0; y < h / cell; y++) {
    for (let x = 0; x < w / cell; x++) {
      const alt = fn && fn(x, y);
      const k = alt ? 0.72 : 1;
      ctx.fillStyle = `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  return c;
}

/** Subrayado que se desliza bajo la pestaña elegida de un grupo de sub-pestañas. */
function underline(nav, anim) {
  if (!nav) return;
  let u = nav.querySelector(':scope > .subrayado-pestana');
  if (!u) {
    u = el('span', { class: 'subrayado-pestana', 'aria-hidden': 'true' });
    nav.append(u);
    nav.classList.add('con-subrayado');
  }
  const tab = nav.querySelector('[aria-selected="true"]');
  if (!tab || !tab.offsetWidth) return;
  u.classList.toggle('sin-transicion', !anim || sinMovimiento());
  u.style.width = `${tab.offsetWidth}px`;
  u.style.transform = `translateX(${tab.offsetLeft}px)`;
  u.style.opacity = '1';
}

/** Mini gráfica de tu territorio en una partida del historial (o nada si no hay curva). */
function sparkline(curve, cls = 'curva') {
  if (!Array.isArray(curve) || curve.length < 2) return null;
  const c = el('canvas', { class: cls, 'aria-hidden': 'true' });
  // Se pinta cuando ya tiene tamaño en pantalla
  requestAnimationFrame(() => requestAnimationFrame(() => drawSparkline(c, curve)));
  return c;
}

/** «3.º de 91» si la partida guardó su puesto. */
function placeText(g) {
  return g && g.puesto ? `${g.puesto}.º de ${g.de}` : '';
}

/** Estado vacío con diseño: icono, título, texto y acciones opcionales. */
function emptyState(icon, title, text, ...actions) {
  return el('div', { class: 'estado-vacio' },
    el('span', { class: 'ev-icono', 'aria-hidden': 'true', text: icon }),
    el('span', { class: 'ev-textos' }, el('strong', { text: title }), text ? el('small', { text }) : null),
    actions.length ? el('span', { class: 'ev-botones' }, ...actions) : null);
}

// ------------------------------------------------------------ navegación

/** Páginas del menú (se abren encima de su sección, con «← Volver»). */
const PAGES = new Set(['competitivo', 'crear', 'multijugador', 'clasificacion', 'clan', 'jugador']);
/** A dónde vuelve cada página si no hay historial (y qué pestaña se marca mientras tanto). */
const PARENT = { competitivo: 'jugar', crear: 'jugar', multijugador: 'jugar', clasificacion: 'competitivo', clan: 'jugar', jugador: 'jugar' };
/**
 * Ventanas del perfil (ventana.js): lo que antes eran sus sub-pestañas se abre encima de la sección.
 */
const WINDOWS = {
  estadisticas: { titulo: 'Estadísticas', sub: 'Tu rendimiento, partida a partida' },
  historial: { titulo: 'Historial', sub: 'Tus últimas partidas' },
  amigos: { titulo: 'Amigos', sub: 'Tu código, solicitudes e invitaciones' },
  aspecto: { titulo: 'Aspecto', sub: 'Todo lo que se ve de tu nación', ancha: true },
};
/** Dirección de cada sección o página (#/competitivo…; el inicio, sin nada). El perfil público lleva además el código: #/jugador/ABCD2345. */
const SLUG = { jugar: '', logros: 'progreso', perfil: 'perfil', arsenal: 'arsenal', ajustes: 'ajustes', competitivo: 'competitivo', crear: 'crear', multijugador: 'multijugador', clasificacion: 'clasificacion', clan: 'clan', tienda: 'tienda', jugador: 'jugador' };

/** Sección o página de una dirección (#/competitivo → 'competitivo'), o null. */
export function viewFromHash(hash = typeof location !== 'undefined' ? location.hash : '') {
  const slug = String(hash || '').replace(/^#\/?/, '').split('/')[0];
  if (!slug) return null;
  for (const [view, sl] of Object.entries(SLUG)) if (sl === slug) return view;
  return null;
}

/** Código del perfil público de la dirección (#/jugador/ABCD2345 → «ABCD2345»), o ''. */
export function playerFromHash(hash = typeof location !== 'undefined' ? location.hash : '') {
  const [slug, code] = String(hash || '').replace(/^#\/?/, '').split('/');
  if (slug !== 'jugador' || !code) return '';
  const c = code.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return /^[A-Z0-9]{8}$/.test(c) ? c : '';
}

/** La conexión de un jugador de la sala (nada si no se sabe). */
function senalSala(senal) {
  if (!senal) return null;
  const caja = el('span', { class: 'sala-senal' });
  caja.innerHTML = barrasDe(senal);
  return caja;
}

/** Entrada del historial del navegador; si no se puede cambiar la dirección (marcos aislados), sin ella. */
function histOp(op, state, slug) {
  const url = slug == null ? null : `${location.pathname}${location.search}${slug ? `#/${slug}` : ''}`;
  try {
    if (url === null) history[op](state, '');
    else history[op](state, '', url);
    return true;
  } catch {
    try {
      history[op](state, '');
      return true;
    } catch {
      return false;
    }
  }
}

export class Home {
  /**
   * handlers: onProfileChange(), onQuickPlay(opts), onCreateRoom(), onJoinRoom(code),
   *           onLeaveRoom(), onStartRoom(), onRoomSettings(settings), onCopyCode()
   */
  constructor(profile, handlers) {
    this.profile = profile;
    this.h = handlers;
    // Progreso y tienda (doc-2.5): progreso-ui.js
    this.progreso = new ProgresoUI(this);
    this.view = 'jugar';
    this.table = 'rangos';
    this.rankQueue = 'ia'; // la cola de la tabla de rangos completa
    this._rankSearch = '';
    this.ladder = { available: false, rows: [], error: '', myId: null, source: '' };
    // La tabla oficial en línea (del servidor: partidas confirmadas) y tu fila oficial
    this.ladderOnline = { available: false, rows: [], error: '', myId: null, oficial: null };
    this.global = { available: false, rows: [], error: '', stale: false, myId: null };
    this.rooms = [];

    // Último gesto en el menú: lo que se adelanta en ratos libres espera a que esté quieto
    for (const ev of ['pointerdown', 'pointermove', 'wheel', 'scroll', 'keydown', 'touchmove']) {
      $('inicio').addEventListener(ev, () => (this._touchAt = performance.now()), { capture: true, passive: true });
    }
    // Lo que el menú deja hecho por adelantado (Progreso, Tienda, la colección):
    // a trocitos, con el menú quieto y a la vista (ratos.js)
    this._fondo = colaDeFondo({
      ocupado: () => !portada.abierta() || this._busy(),
      parado: () => $('inicio').hidden,
    });
    // Los dibujos de la portada hechos con el mapa del mundo: salen, fundidos,
    // en cuanto se abre (sin esperar a que se deje de tocar)
    this._arte = colaDeFondo({ ocupado: () => !portada.abierta(), parado: () => $('inicio').hidden, espera: 60, plazo: 200 });
    const nav = document.querySelector('.ini-pestanas');
    for (const tab of nav.querySelectorAll('[data-vista]')) {
      tab.setAttribute('aria-controls', `vista-${tab.dataset.vista}`);
      tab.addEventListener('click', () => this.go(tab.dataset.vista));
    }
    for (const sec of document.querySelectorAll('.vista[data-vista]')) sec.id ||= `vista-${sec.dataset.vista}`;
    teclasGrupo(nav, '[role="tab"]');
    // Pastilla de la pestaña activa: se desliza de una a otra (arriba en el ordenador, abajo en el móvil)
    this._underline = el('span', { class: 'ini-subrayado', 'aria-hidden': 'true' });
    nav.append(this._underline);
    nav.classList.add('con-subrayado');
    requestAnimationFrame(() => this._moveUnderline(false));
    document.fonts?.ready.then(() => this._moveUnderline(false));
    window.addEventListener('resize', () => this._moveUnderline(false));
    // La pastilla mide lo que su pestaña: si esta cambia de ancho (aparece un contador), se recoloca
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => this._moveUnderline(false));
      for (const tab of nav.querySelectorAll('[data-vista]')) ro.observe(tab);
    }
    $('chip-perfil').addEventListener('click', () => this.go('perfil'));
    // Páginas: «← Volver», enlaces a otras páginas y el botón atrás del navegador o del móvil
    for (const b of document.querySelectorAll('#inicio [data-volver]')) b.addEventListener('click', () => this.back());
    for (const b of document.querySelectorAll('#inicio [data-pagina]')) b.addEventListener('click', () => this.go(b.dataset.pagina));
    window.addEventListener('popstate', (e) => {
      this._onPop(e.state);
      this._backArrived();
    });
    // Escape en una página: atrás (si no hay un diálogo abierto, que se cierra antes)
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !PAGES.has(this.view) || !this.menuVisible()) return;
      if (document.querySelector('[aria-modal="true"]:not([hidden])')) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      this.back();
    });
    // Dirección de entrada (#/competitivo…): esa página; la entrada actual del historial es la base
    const first = viewFromHash();
    // #/arsenal: la portada con el Arsenal desplegado (se recoloca cuando las fuentes dan a la página su alto final)
    if (first === 'arsenal') {
      requestAnimationFrame(() => this.openArsenal({ smooth: false }));
      document.fonts?.ready.then(() => setTimeout(() => this.openArsenal({ smooth: false }), 400));
    } else if (first && first !== 'jugar') this.view = first;
    this.playerCode = playerFromHash();
    histOp('replaceState', { trinchera: true, vista: this.view, n: 0 }, this._slug(this.view) ?? '');

    // Tarjetas de modo
    for (const card of document.querySelectorAll('.modo[data-modo]')) {
      card.addEventListener('click', () => this._mode(card.dataset.modo));
    }

    // Partida contra la IA: su propia configuración guardada (la de las salas va aparte, DEV10)
    const a = this.profile.ajustes.ia;
    this.choice = { map: REAL_MAPS[a.mapa] || MAP_SIZES[a.mapa] ? a.mapa : 'mundo', difficulty: a.dificultad, rules: { ...DEFAULT_RULES, ...migrateRules(a.reglas) } };
    this._galleryIA = mapPicker($('galeria-mapas'), this.choice.map, (id) => {
      this.choice.map = id;
      this._syncBots();
    });
    // Portada con nuestro mapa (un poco después, para que el menú salga al instante)
    const cover = $('portada-mapa');
    if (cover) {
      whenMaps(() =>
        this._arte.pon('tarjeta', function* () {
          // De fondo de la tarjeta de la partida pública: la región de su mapa, con su relieve
          const world = yield* realPreviewSteps('mundo');
          this._coverWorld = world;
          const lay = this._coverLayout();
          cover.width = lay.W;
          cover.height = lay.H;
          this._useCoverLayout(lay);
          const first = this._pubCrop(this._coverMapa());
          this.cover = new CoverArt(cover, world, { crop: first || { x0: 0.415, x1: 0.655, y0: 0.085 } });
          cover.classList.add('pintada');
          if (!$('inicio').hidden) this.cover.start();
        }.bind(this)),
      );
      // El lienzo toma la forma y los píxeles de su hueco (alto en el ordenador, franja en el móvil)
      let coverTimer = 0;
      const refit = () => {
        clearTimeout(coverTimer);
        coverTimer = setTimeout(() => this._ajustaTarjeta(), 200);
      };
      if (typeof ResizeObserver === 'function') new ResizeObserver(refit).observe(cover);
      else window.addEventListener('resize', refit);
    }
    // Ilustraciones de las tarjetas de modo y fondo de los menús
    whenMaps(() => this._arte.pon('modos', () => this._artePasos(), 1));
    segmented($('seg-dificultad'), Object.entries(DIFFICULTY), this.choice.difficulty, (v) => {
      this.choice.difficulty = v;
      this._syncSummaryIA();
    });
    // Reglas (las mismas que en la sala multijugador)
    this._rulesIA = rulesEditor('ia', this.choice.rules, () => this._syncSummaryIA(), {
      autoColonies: () => colonyCount(landTilesOf(this.choice.map), Number($('in-bots').value)),
    });
    $('reglas-ia').replaceChildren(this._rulesIA);
    this._syncBots = () => {
      const max = maxBotsFor(this.choice.map);
      $('in-bots').max = String(max);
      if (Number($('in-bots').value) > max) $('in-bots').value = String(max);
      $('out-bots').textContent = $('in-bots').value;
      const flags = REAL_MAP_DATA[this.choice.map]?.countries.length;
      $('nota-rivales').textContent = flags ? `(${flags} países reales; el resto, inventados)` : '';
      $('campo-semilla').hidden = !!REAL_MAPS[this.choice.map];
      this._rulesIA?.refresh();
      this._syncSummaryIA();
    };
    $('in-bots').addEventListener('input', this._syncBots);
    $('form-rapida').addEventListener('submit', (e) => {
      e.preventDefault();
      const opts = {
        bots: Number($('in-bots').value),
        mapSize: this.choice.map,
        difficulty: this.choice.difficulty,
        seed: REAL_MAPS[this.choice.map] ? '' : $('in-semilla').value.trim(),
        rules: { ...this.choice.rules },
      };
      rememberConfig(this.profile, 'ia', { bots: opts.bots, mapa: opts.mapSize, dificultad: opts.difficulty, reglas: opts.rules });
      this.h.onProfileChange?.(false);
      this.h.onQuickPlay?.(opts);
    });

    // Ajustes: la página por secciones (ajustes-ui.js). Cada cambio se guarda y se aplica al momento
    this.settingsUI = new SettingsUI(this.profile, {
      onChange: (key, live) => {
        // Mientras se arrastra un volumen, solo se aplica (se guarda al soltarlo)
        if (!live) this.h.onProfileChange?.(false);
        this.h.onSettings?.();
      },
      info: () => this.h.graphicsInfo?.(),
      onFlash: (text) => this._flash(text, true),
      openPanel: (panel, o) => this.openPanel(panel, o),
    });
    $('aj-tutorial').addEventListener('click', () => this.h.onTutorial?.());
    $('aj-guia').addEventListener('click', () => abrirGuia());
    $('btn-guia').addEventListener('click', () => abrirGuia());
    $('aj-restablecer').addEventListener('click', () => abrirDialogo($('dialogo-restablecer'), { foco: '[data-cerrar]' }));
    // Borrar los datos de este dispositivo: antes dice qué se conserva y qué se pierde
    $('aj-borrar-local').addEventListener('click', () => {
      const st = this.h.accountState?.() || null;
      $('dbl-texto').textContent = st && st.signedIn
        ? `Tienes sesión con ${st.label || st.email}: tu cuenta y lo guardado en ella no se borran. Al volver a entrar, tu progreso vuelve. Se borran de este navegador tu perfil local, tus ajustes y la sesión.`
        : 'No tienes cuenta en este dispositivo: tu nivel, tus monedas, tu aspecto, tu rango y tu historial se perderán para siempre. Si quieres conservarlos, crea antes una cuenta.';
      abrirDialogo($('dialogo-borrar-local'), { foco: '[data-cerrar]' });
    });
    $('dbl-si').addEventListener('click', () => {
      try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && /^(trinchera|dominia)[.\-]/.test(k)) keys.push(k); // (dominia: el nombre antiguo del perfil)
        }
        for (const k of keys) localStorage.removeItem(k);
      } catch {
        /* sin almacenamiento: no había nada que borrar */
      }
      // (y las repeticiones guardadas; si la base de datos no contesta, no se espera más de un momento)
      Promise.race([Promise.all([clearReplays(), olvidaPartida()]), new Promise((r) => setTimeout(r, 800))]).then(() => location.reload());
    });
    $('aj-error-copiar').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(errorReport());
        this._flash('Copiado. Pégalo donde quieras enviarlo.', true);
      } catch {
        // Sin portapapeles: el texto queda seleccionado para copiarlo a mano
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents($('aj-error-texto'));
        sel.removeAllRanges();
        sel.addRange(range);
      }
    });
    $('dr-si').addEventListener('click', () => {
      this._resetSettings();
      cerrarDialogo($('dialogo-restablecer'));
      this._flash('Ajustes restablecidos.', true);
    });

    // Portada, arsenal y muestras de color
    $('btn-jugar-ya').addEventListener('click', () => this._mode('rapida'));
    // Competitivo: cola (contra la IA o en línea), tu escuadra y «Buscar partida»
    this.queue = this.profile.ajustes.colaClasif === 'sala' ? 'sala' : 'ia';
    this.party = null;
    segmented($('cp-colas'), [['ia', 'Contra la IA'], ['sala', 'En línea']], this.queue, (v) => this._setQueue(v));
    // (cada cola, con su icono: la máquina y el mundo)
    [...$('cp-colas').children].forEach((btn, i) => btn.prepend(trazo(i ? CP_ICO.mundo : CP_ICO.maquina)));
    // (la cola en línea está en pruebas: se dice en el propio selector)
    $('cp-colas').children[1].append(el('span', { class: 'cp-beta', text: ONLINE_BETA.etiqueta }));
    $('cp-colas').children[1].title = ONLINE_BETA.texto;
    $('cp-buscar').addEventListener('click', () => this._findMatch());
    // El aviso de cola vacía: seguir esperando o pasar (tú) a la cola contra la IA
    $('cp-sola-tit').textContent = LONELY_NOTICE.titulo;
    $('cp-sola-texto').textContent = LONELY_NOTICE.texto;
    $('cp-sola-seguir').textContent = LONELY_NOTICE.seguir;
    $('cp-sola-ia').textContent = LONELY_NOTICE.ia;
    $('cp-sola-seguir').addEventListener('click', () => {
      this._solaVista = true;
      this.renderQueue();
    });
    $('cp-sola-ia').addEventListener('click', () => {
      if (this.search) this.h.onFindMatch?.(); // (deja la cola en línea)
      this._setQueue('ia');
    });
    $('cp-con-amigos').addEventListener('click', () => this._openInvite());
    // Lo que se consulta de vez en cuando se abre en una ventana: el historial, las ligas con sus premios y la guía de los PL
    $('cp-ver-historial').addEventListener('click', () => this._openCp('historial'));
    // La ventana del historial: su cola (la hereda de la página), la temporada y el resultado
    this._hist = { cola: 'ia', temporada: '', resultado: 'todas', n: HISTORY_PAGE };
    const histTo = (patch) => {
      Object.assign(this._hist, { n: HISTORY_PAGE }, patch);
      this._renderHistoryWindow();
    };
    segmented($('cp-hist-colas'), [['ia', 'Contra la IA'], ['sala', 'En línea']], 'ia', (v) => histTo({ cola: v, temporada: '', resultado: 'todas' }));
    segmented($('cp-hist-res'), HISTORY_RESULTS.map((f) => [f.id, f.label]), 'todas', (v) => histTo({ resultado: v }));
    $('cp-hist-temporada').addEventListener('change', (e) => histTo({ temporada: e.target.value }));
    $('cp-hist-mas').addEventListener('click', () => {
      this._hist.n += HISTORY_PAGE;
      this._renderHistoryWindow();
    });
    // «Ver completa»: la tabla de rangos de la cola que estás mirando
    $('cp-top-ver')?.addEventListener('click', () => {
      this.rankQueue = this.queue;
      this._rankSearch = '';
      this.table = 'rangos';
      if (this.view === 'clasificacion') this.renderTable();
    });
    $('cp-ver-ligas').addEventListener('click', () => this._openCp('ligas'));
    $('cp-ver-pl').addEventListener('click', () => this._openCp('guia'));
    for (const btn of document.querySelectorAll('[data-cp-ventana]')) btn.addEventListener('click', () => this._openCp(btn.dataset.cpVentana));
    // A la derecha, tus amigos o tu clan (los pinta social-ui.js)
    this.cpList = 'amigos';
    segmented($('cp-am-pestanas'), [['amigos', 'Amigos'], ['clan', 'Clan']], this.cpList, (v) => {
      this.cpList = v;
      this._renderFriendsPanel();
    });
    [...$('cp-am-pestanas').children].forEach((btn, i) => btn.prepend(trazo(i ? CP_ICO.clan : CP_ICO.amigos)));
    $('cp-presumir').addEventListener('click', () => this._openBrag());
    $('dp-compartir').addEventListener('click', () => this._shareBrag());
    $('dp-guardar').addEventListener('click', () => this._saveBrag());
    $('cp-salir-grupo').addEventListener('click', () => this.h.onPartyLeave?.());
    $('cp-invitar-cerrar').addEventListener('click', () => this._closeInvite());
    $('cp-invitar-copiar').addEventListener('click', () => this.h.onPartyCopy?.());
    // La ventana de invitar se cierra al tocar fuera o con Esc
    document.addEventListener('pointerdown', (e) => {
      const box = $('cp-invitar');
      if (!box.hidden && !box.contains(e.target) && !e.target.closest?.('.cp-hueco-mas')) this._closeInvite();
    });
    document.addEventListener('keydown', (e) => e.key === 'Escape' && !$('cp-invitar').hidden && this._closeInvite());
    // Tu insignia grande: un destello la cruza de vez en cuando
    this._shine = new BadgeShine($('cp-insignia'), () => this.view === 'competitivo' && this.menuVisible());
    this.search = null;
    // Partida pública de la portada (en la parte del mapa del héroe): el mapa va a su región
    this.pubUI = new PublicasUI($('publicas'), {
      onJoin: (id) => this.h.onPublicJoin?.(id),
      onLeave: () => this.h.onPublicLeave?.(),
      onLobby: (lobby) => this.cover?.setCrop(this._pubCrop(lobby.mapa)),
      // La siguiente se pinta antes, cuando no hay nada que hacer (el cambio luego es un fundido)
      onUpcoming: (lobby) => idleRun(() => this.cover?.prepare(this._pubCrop(lobby.mapa))),
      visible: () => this.menuVisible() && this.view === 'jugar' && !document.hidden,
      onTick: () => this.pubUI.joined && this._renderPill(),
    });
    this.pubUI.start();
    $('bp-ir').addEventListener('click', () => this.go(this._pillMode === 'publica' ? 'jugar' : 'competitivo'));
    $('bp-cancelar').addEventListener('click', () => (this._pillMode === 'publica' ? this.h.onPublicLeave?.() : this.h.onFindMatch?.()));
    $('btn-repetir').addEventListener('click', () => this._replay());
    $('btn-diario').addEventListener('click', () => this.h.onDaily?.());
    $('btn-tutorial').addEventListener('click', () => this.h.onTutorial?.());
    $('seguir-ir').addEventListener('click', () => this.h.onSeguir?.());
    $('seguir-no').addEventListener('click', () => this.h.onSeguirNo?.());
    // ¿Nuevo aquí? (A5): la partida guiada, o «no, gracias» (no vuelve a salir)
    $('na-jugar').addEventListener('click', () => this.h.onTutorial?.());
    $('na-no').addEventListener('click', () => {
      this.profile.ajustes.nuevoAquiNo = Date.now();
      $('nuevo-aqui').hidden = true;
      this.h.onProfileChange?.(false);
    });
    $('novedades-todas').addEventListener('click', () => this._allNews());
    for (const b of document.querySelectorAll('[data-ir]')) {
      if (b.id !== 'chip-perfil') b.addEventListener('click', () => this.go(b.dataset.ir));
    }
    // El Arsenal va plegado en la portada: sus dibujos se hacen al desplegarlo
    $('arsenal-plegable').addEventListener('toggle', () => {
      if ($('arsenal-plegable').open) this._fillArsenal();
    });
    this._buildNews();
    this._buildSwatches();

    // Multijugador
    $('btn-crear-sala').addEventListener('click', () => this.showCreate());
    $('form-unirse').addEventListener('submit', (e) => {
      e.preventDefault();
      this.h.onJoinRoom?.($('in-codigo').value);
    });
    $('lista-salas').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-code]');
      if (b && !b.disabled) this.h.onJoinRoom?.(b.dataset.code);
      if (e.target.closest('[data-crear]')) this.showCreate();
      if (e.target.closest('[data-reintentar]')) this.h.onRetryNet?.();
    });
    // Crear sala
    for (const id of ['crear-atras', 'crear-volver']) $(id).addEventListener('click', () => this.hideCreate());
    $('crear-confirmar').addEventListener('click', () => this._submitCreate());
    $('crear-nombre').addEventListener('input', () => {
      this.create.name = $('crear-nombre').value;
    });
    $('plazas-menos').addEventListener('click', () => this._seats(-1));
    $('plazas-mas').addEventListener('click', () => this._seats(1));

    // Perfil
    // Escribir el nombre o arrastrar el color: como mucho un redibujado por
    // fotograma (cada uno rehace decenas de miniaturas)
    $('in-nombre').addEventListener('input', () => {
      this.profile.nombre = $('in-nombre').value.trim().slice(0, 18);
      this.profile.nombreAuto = false; // (ya no es el propuesto al azar)
      this._profileChangedSoon();
    });
    // Intro o Esc: listo (sale del campo)
    $('in-nombre').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') $('in-nombre').blur();
    });
    $('in-color').addEventListener('input', () => {
      this.profile.color = $('in-color').value;
      $('tp-color').style.setProperty('--c', this.profile.color);
      this._profileChangedSoon();
    });
    // El punto de color de la cabecera abre (y cierra) la paleta del territorio
    $('tp-color').addEventListener('click', () => this._toggleColors());
    document.addEventListener('pointerdown', (e) => {
      if ($('tp-colores').hidden || e.target.closest?.('#tp-colores, #tp-color')) return;
      this._toggleColors(false);
    });
    // Bandera del emblema: pestañas por grupo y buscador (sin tildes ni mayúsculas)
    this._flagGroup = null;
    $('in-bandera-buscar').addEventListener('input', () => this._renderFlagPicker());
    // Colores propios del escudo: al arrastrar solo cambia la vista grande; las
    // cartas (unos 40 escudos) se repintan al soltar (cuestan ~150 ms)
    const embColor = (field, input) => {
      this.profile.emblema[field] = input.value;
      this.renderPreview();
      clearTimeout(this._embColorT);
      this._embColorT = setTimeout(() => this._profileChanged(), 320);
    };
    $('in-emb-fondo').addEventListener('input', () => embColor('bg', $('in-emb-fondo')));
    $('in-emb-figura').addEventListener('input', () => embColor('fg', $('in-emb-figura')));

    // Perfil (perfil-ui.js): una sola página; estadísticas, historial, aspecto y amigos, en ventanas
    this.profileTab = 'resumen';
    this.pf = new ProfileView(this.profile, {
      openGame: (g) => this.openGameCard(g),
      openAspect: () => this._profileTab('aspecto'),
      tab: (t) => this._profileTab(t),
      go: (v) => this.go(v),
      changed: () => this._profileChanged(),
      flash: (text, good) => this.flash(text, good),
      quickPlay: () => this._mode('rapida'),
      share: (link) => this.h.onShareProfile?.(link),
    });
    $('dc-comprar').addEventListener('click', () => this._confirmBuy());

    // Clasificación
    for (const b of document.querySelectorAll('#tabla-pestanas [data-tabla]')) {
      b.addEventListener('click', () => {
        this.table = b.dataset.tabla;
        this.renderTable(true);
      });
    }
    teclasGrupo($('tabla-pestanas'), '[role="tab"]');
    window.addEventListener('resize', () => {
      for (const nav of document.querySelectorAll('.vista:not([hidden]) .sub-pestanas')) underline(nav, false);
    });

    // Pie fijo de «Crear sala» y de la sala: el contenido acaba justo encima
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        for (const e of entries) {
          const h = e.target.offsetHeight;
          if (h) e.target.closest('.pantalla-sala')?.style.setProperty('--alto-pie', `${h}px`);
        }
      });
      for (const pie of document.querySelectorAll('.pantalla-sala .sala-pie')) ro.observe(pie);
      // Alto de la cabecera del inicio: la vista previa de «Aspecto» se queda fija justo debajo
      const bar = document.querySelector('.ini-barra');
      if (bar) new ResizeObserver(() => { if (bar.offsetHeight) $('inicio').style.setProperty('--alto-cabecera', `${bar.offsetHeight}px`); }).observe(bar);
    }

    // Sala
    $('btn-salir-sala').addEventListener('click', () => this.h.onLeaveRoom?.());
    $('btn-rivales').addEventListener('click', () => this.h.onSearchRivals?.());
    $('btn-empezar').addEventListener('click', () => {
      // Con cambios a medias no se empieza: o se aplican (y los invitados confirman) o se descartan
      if (this.draftPending()) {
        this._notice('Tienes cambios sin aplicar en las reglas: pulsa «Aplicar cambios» o «Descartar» antes de empezar.', 'aviso');
        $('sala-ajustes').hidden = false;
        $('btn-editar-reglas').setAttribute('aria-expanded', 'true');
        $('btn-editar-reglas').textContent = 'Cerrar reglas';
        $('sala-borrador')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
      this.h.onStartRoom?.();
    });
    $('btn-listo').addEventListener('click', () => this.h.onReady?.());
    $('btn-copiar-enlace').addEventListener('click', () => this.h.onCopyLink?.());
    $('btn-copiar-codigo').addEventListener('click', () => this.h.onCopyCode?.());
    $('sala-aplicar').addEventListener('click', () => this._applyDraft());
    $('sala-descartar').addEventListener('click', () => this._discardDraft());
    // Móvil: la vista del mapa de la sala va plegada; tocarla la despliega
    document.querySelector('.sala-mapa .mapa-vista')?.addEventListener('click', (e) => e.currentTarget.classList.toggle('desplegada'));
    $('btn-editar-reglas').addEventListener('click', () => {
      const box = $('sala-ajustes');
      box.hidden = !box.hidden;
      $('btn-editar-reglas').setAttribute('aria-expanded', String(!box.hidden));
      $('btn-editar-reglas').textContent = box.hidden ? 'Editar reglas' : 'Cerrar reglas';
    });

    $('in-bots').value = a.bots;
    this._syncBots();
  }

  /** Clic en una tarjeta de modo: la partida rápida empieza ya; el resto abre su página. */
  _mode(mode) {
    if (mode === 'rapida') {
      // Partida rápida: el perfil Clásico, siempre (elegido aquí, no por los valores por defecto)
      this.h.onQuickPlay?.({ bots: 90, mapSize: 'mundo', difficulty: this.profile.ajustes.ia.dificultad, seed: '', rules: { ...DEFAULT_RULES, profile: 'clasico' } });
    } else if (mode === 'tutorial') {
      this.h.onTutorial?.();
    } else if (mode === 'online') {
      this.go('multijugador');
    } else if (mode === 'personalizada' || mode === 'ia') {
      this.go('crear');
    } else this.go(mode);
  }

  // ------------------------------------------------------------ historial

  /**
   * Va a una sección o página del menú con su entrada en el historial: el
   * botón atrás (del navegador, del móvil o «← Volver») vuelve a la anterior.
   */
  go(view, { replace = false, porton = true } = {}) {
    // A Competitivo se entra por su portón: se cierra, la página cambia por debajo y se abre
    if (view === 'competitivo' && porton && this.view !== 'competitivo' && PARENT[this.view] !== 'competitivo' && this.menuVisible() && !sinMovimiento() && !portonActivo()) {
      this._throughGate(() => this.go('competitivo', { replace, porton: false }));
      return;
    }
    // «Apariencia» es la ventana «Aspecto» del perfil
    let win = null;
    if (view === 'apariencia') {
      win = 'aspecto';
      view = 'perfil';
    }
    if (view === 'online') view = 'multijugador';
    // «Arsenal» ya no es una sección: es el bloque desplegable de la portada
    const fold = view === 'arsenal';
    if (!document.querySelector(`.vista[data-vista="${view}"]`)) view = 'jugar';
    const cur = history.state && history.state.trinchera ? history.state : null;
    // Desde una ventana abierta, la nueva sección ocupa su entrada del historial (la ventana se cierra)
    if (cur && cur.capa === 'ventana' && ventanaAbierta()) replace = true;
    const same = !replace && cur && cur.vista === view && !cur.capa;
    const n = cur ? cur.n || 0 : 0;
    histOp(replace || same ? 'replaceState' : 'pushState', { trinchera: true, vista: view, n: replace || same ? n : n + 1 }, this._slug(view));
    this.setView(view);
    if (win) this.openWindow(win);
    if (fold) this.openArsenal();
  }

  /**
   * El portón de Competitivo (porton.js) con tu insignia en el sello. `enter`
   * cambia de página con la pantalla tapada; las animaciones de entrada de la
   * página (tus PL que suben, la barra) esperan a que empiece a abrirse.
   */
  _throughGate(enter) {
    const r = this._queueRank() || this.profile.rango;
    const placing = !r || inPlacement(r);
    const k = rankOf(r ? r.puntos : 0);
    this._gateEntering = true;
    // El tema de Competitivo entra cuando acaba la llamada de cuernos del portón
    // (se abre a los 1,04 s y la llamada dura algo menos de dos)
    this.h.menuMood?.('liga', { en: 3 });
    abrirPorton({
      color: placing ? UNRANKED.color : k.league.color,
      titulo: 'Competitivo',
      sub: placing ? 'Colocación' : k.label,
      pintar: (c) => paintBadgeIn(c, placing ? null : k.league, placing ? 0 : k.div, { y: placing ? 0.5 : 0.53, h: placing ? 0.84 : 0.9, ...(placing ? { placement: r.colocacion } : {}) }),
      alCerrar: enter,
      alAbrir: () => {
        this._gateEntering = false;
        if (this.view === 'competitivo' && this.menuVisible()) this.renderCompetitive({ entrada: true });
      },
      sonar: (name) => this.h.sound?.(name),
    });
  }

  /**
   * Despliega el Arsenal de la portada y lo trae a la vista (el chip
   * «Arsenal», la dirección #/arsenal y quien antes iba a su sección).
   */
  openArsenal({ smooth = true } = {}) {
    const box = $('arsenal-plegable');
    if (!box) return;
    this._fillArsenal();
    box.open = true;
    requestAnimationFrame(() => box.scrollIntoView({ block: 'start', behavior: smooth && !sinMovimiento() ? 'smooth' : 'auto' }));
  }

  /** Dirección de una sección o página (el perfil público, con su código). */
  _slug(view) {
    return view === 'jugador' && this.playerCode ? `jugador/${this.playerCode}` : SLUG[view];
  }

  /** Abre el perfil público de un jugador por su código (#/jugador/<código>). */
  openPlayer(code) {
    const c = String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (!c) return;
    this.playerCode = c;
    this.go('jugador');
  }

  /** «← Volver»: atrás en el historial si se llegó desde otra pantalla; si no, a la sección de la que cuelga. */
  back() {
    const cur = history.state;
    if (cur && cur.trinchera && cur.n > 0) history.back();
    else this.go(PARENT[this.view] || 'jugar', { replace: true });
  }

  /** Capa sobre el menú (crear sala, sala, partida) con su propia entrada: atrás la cierra. */
  pushLayer(capa, slug = capa) {
    const cur = history.state && history.state.trinchera ? history.state : { n: 0 };
    if (cur.capa === capa) return;
    // Una capa sustituye a otra (crear sala → sala → partida): atrás vuelve al menú, no a la anterior
    const op = cur.capa ? 'replaceState' : 'pushState';
    histOp(op, { trinchera: true, vista: this.view, capa, n: cur.capa ? cur.n : (cur.n || 0) + 1 }, slug);
  }

  /** Cierra la capa `capa` del historial (al salir con un botón): vuelve a la entrada de debajo. */
  closeLayer(capa) {
    const cur = history.state;
    if (!cur || cur.capa !== capa) return;
    if (cur.n > 0) {
      // (ese «atrás» llega un poco después: lo que se abra encima espera en afterBack)
      this._backPending = true;
      history.back();
    } else histOp('replaceState', { trinchera: true, vista: this.view, n: 0 }, this._slug(this.view));
  }

  /**
   * Hace `fn` cuando haya llegado el «atrás» que dejó pendiente closeLayer (ya
   * mismo si no hay ninguno). Una ventana abierta antes se cerraba sola: ese
   * «atrás» la tomaba por la entrada que se iba.
   */
  afterBack(fn) {
    if (!this._backPending) {
      fn();
      return;
    }
    this._afterBack = fn;
    // (por si el navegador no avisa del «atrás»)
    setTimeout(() => this._afterBack === fn && this._backArrived(), 500);
  }

  _backArrived() {
    this._backPending = false;
    const fn = this._afterBack;
    this._afterBack = null;
    fn?.();
  }

  /**
   * Al cerrar la capa de la partida, ir a `view` (p. ej. Multijugador al
   * salir de una partida en línea). El «atrás» del historial llega un poco
   * después: se resuelve en _onPop, o al rato si no hubo «atrás».
   */
  returnTo(view) {
    this._returnTo = view;
    setTimeout(() => {
      if (this._returnTo !== view) return;
      this._returnTo = null;
      this.go(view, { replace: true });
    }, 400);
  }

  /** El navegador ha ido atrás o adelante. */
  _onPop(st) {
    if (this.h.onHistory?.(st)) return; // la partida o la sala lo resuelven
    if (this._returnTo && this.menuVisible()) {
      const v = this._returnTo;
      this._returnTo = null;
      this.go(v, { replace: true });
      return;
    }
    if (!$('crear-sala').hidden && st?.capa !== 'crear-sala') this._closeCreate();
    // «Atrás» con una ventana abierta: se cierra (su entrada del historial ya se ha ido)
    if (ventanaAbierta() && st?.capa !== 'ventana') cerrarVentana('atras');
    if (!this.menuVisible()) return;
    const view = (st && st.vista) || viewFromHash() || 'jugar';
    if (view !== this.view) this.setView(view);
  }

  /**
   * Repite una partida del historial (DEV01) con la configuración que tuvo
   * (no con tus preferencias de ahora). `scenario`: también la misma semilla.
   * Los registros antiguos, sin esa configuración, abren el configurador con
   * lo que se puede recuperar y un aviso para revisarlo.
   */
  _replay(entry = this.profile.historial[0], { scenario = false } = {}) {
    const plan = replayPlan(entry, { scenario });
    if (!plan) return this._mode('rapida');
    if (plan.kind === 'tutorial') return this.h.onTutorial?.();
    if (plan.kind === 'online') return this.go('multijugador');
    if (plan.kind === 'revisar') {
      if (plan.prefill.mapSize) {
        this.choice.map = plan.prefill.mapSize;
        this._galleryIA?.set(plan.prefill.mapSize);
        this._syncBots?.();
      }
      this.go('crear');
      this.flash('Esa partida es de antes de guardar su configuración completa: revisa mapa, rivales y reglas antes de empezar.');
      return;
    }
    const bots = Math.min(maxBotsFor(plan.opts.mapSize), plan.opts.bots);
    this.h.onQuickPlay?.({ ...plan.opts, bots });
  }

  /** Dibujos de las tarjetas de modo y fondo de los menús, parándose tras cada uno. */
  *_artePasos() {
    // (Europa, recortada del mundo: así no hay que bajar su mapa para la portada)
    const world = yield* realPreviewSteps('mundo');
    const data = { world, europe: cropPreview(world, [-25, 45], [34, 71]), badge: this._badgePainter() };
    // A la densidad de la pantalla (tope 2): nítidas en móviles y pantallas retina
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const card of document.querySelectorAll('.modo[data-modo]')) {
      const c = card.querySelector('.modo-arte');
      if (!c) continue;
      c.width = Math.round(360 * dpr);
      c.height = Math.round(200 * dpr);
      c._escala = dpr;
      drawModeArt(card.dataset.modo, c, data);
      c.classList.add('pintada');
      yield;
    }
    this._paintBackdrop();
  }

  /** Fondo de los menús: el mundo en puntos azules muy apagados, como un mapa de mando. */
  _paintBackdrop() {
    const d = realPreviewData('mundo');
    const step = 6;
    const W = 1500;
    const H = Math.round((W * d.h) / d.w);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(96, 140, 220, 0.2)';
    for (let y = step / 2; y < H; y += step) {
      const ty = Math.floor((y * d.h) / H) * d.w;
      for (let x = step / 2; x < W; x += step) {
        if (d.terrain[ty + Math.floor((x * d.w) / W)]) ctx.fillRect(x - 1.1, y - 1.1, 2.2, 2.2);
      }
    }
    // Meridianos y paralelos
    ctx.strokeStyle = 'rgba(120, 160, 230, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += W / 12) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += H / 6) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
      ctx.stroke();
    }
    c.toBlob?.((blob) => {
      if (blob) document.documentElement.style.setProperty('--fondo-mundo', `url(${URL.createObjectURL(blob)})`);
    });
  }

  /**
   * La miniatura de la partida pública se adapta al espacio real que ocupa.
   * El texto y el reloj quedan fuera del lienzo en escritorio.
   */
  _coverLayout() {
    const box = $('portada-mapa');
    const bw = box?.offsetWidth || 0;
    const bh = box?.offsetHeight || 0;
    const spot = coverSpot();
    if (bw < 40 || bh < 40) return { W: 240, H: 160, spot };
    const s = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1.4e6 / (bw * bh)));
    return {
      W: Math.max(8, Math.round((bw * s) / 8) * 8),
      H: Math.max(8, Math.round((bh * s) / 8) * 8),
      spot,
    };
  }

  /** La tarjeta, a la forma de su hueco y con la región de la partida que toca. */
  _ajustaTarjeta() {
    if (!this.cover || !$('portada-mapa').offsetWidth) return;
    const lay = this._coverLayout();
    this._useCoverLayout(lay);
    const crop = this._pubCrop(this._coverMapa(), lay.W, lay.H);
    if (!this.cover.resize(lay.W, lay.H, crop)) this.cover.setCrop(crop);
  }

  /** Toma la forma: el encuadre de las regiones. */
  _useCoverLayout(lay) {
    this._coverSpot = lay.spot;
  }

  /** El mapa que enseña la portada: el de la partida pública que se ve. */
  _coverMapa() {
    return this.pubUI?.lobby?.mapa || publicNow(Date.now()).mapa;
  }

  /** Recorte del mapa del mundo de la portada que enseña la región de un mapa (null si aún no está). */
  _pubCrop(mapa, W, H) {
    const c = $('portada-mapa');
    if (!this._coverWorld || !c) return null;
    // El encuadre va con la forma que tiene ya el lienzo (aunque ahora no se vea)
    return regionCrop(this._coverWorld, REAL_MAP_BOUNDS[mapa], W || c.width, H || c.height, this._coverSpot);
  }

  /** Resumen de la partida contra la IA (barra de abajo) y de sus reglas (cabecera de «Reglas avanzadas»). */
  _syncSummaryIA() {
    const c = this.choice;
    $('ia-mapa-actual').textContent = mapLabel(c.map);
    const n = Number($('in-bots').value);
    const col = c.rules.colonies ?? colonyCount(landTilesOf(c.map), n);
    $('ia-resumen').replaceChildren(
      el('strong', { text: mapLabel(c.map) }),
      ` · ${n} ${n === 1 ? 'nación' : 'naciones'} de la IA · ${col} colonia${col === 1 ? '' : 's'}${c.rules.colonies == null ? ' (auto)' : ''} · ${DIFFICULTY[c.difficulty] || 'Normal'}`,
      el('small', { text: rulesSummary(c.rules) }),
    );
    $('ia-reglas-resumen').textContent = rulesSummary(c.rules);
  }

  /** Abre directamente una página (por ejemplo, Multijugador al volver de una sala). */
  openPanel(name) {
    const view = name === 'online' ? 'multijugador' : name;
    if (this.view !== view) this.go(view);
  }

  _profileChanged() {
    this._keepFocus(() => {
      this.renderChip();
      this.renderIdentity();
      this.renderCard();
      this._aspectStale(); // (se pinta ya si la ventana «Aspecto» está a la vista)
      this.renderHero();
    });
    this.h.onProfileChange?.(true);
  }

  _profileChangedSoon() {
    if (this._changeRaf) return;
    this._changeRaf = requestAnimationFrame(() => {
      this._changeRaf = 0;
      this._profileChanged();
    });
  }

  /**
   * Rehace partes del menú sin perder el foco del teclado: si el foco estaba
   * en una opción (data-k), vuelve a la misma opción ya redibujada.
   */
  _keepFocus(fn) {
    const a = document.activeElement;
    const key = a && a.dataset ? a.dataset.k : null;
    const box = key ? a.parentElement && a.parentElement.id : null;
    fn();
    if (!key || !box) return;
    const again = document.getElementById(box)?.querySelector(`[data-k="${CSS.escape(key)}"]`);
    if (again && again !== document.activeElement) again.focus({ preventScroll: true });
  }

  // ------------------------------------------------------- portada y arsenal

  /** Saludo y datos rápidos de la portada. */
  renderHero() {
    const p = this.profile;
    const info = levelInfo(p.xp);
    $('portada-saludo').textContent = p.nombre ? `A las trincheras, ${p.nombre}` : 'A las trincheras';
    const pill = (icon, value, label, cls = '') =>
      el('span', { class: `dato-portada${cls}` }, el('span', { class: 'dato-icono', 'aria-hidden': 'true', text: icon }), el('b', { text: value }), ` ${label}`);
    $('portada-datos').replaceChildren(
      pill('★', String(info.level), 'nivel'),
      pill('🏆', String(p.stats.victorias), 'victorias'),
      pill('⚔', String(p.stats.partidas), 'partidas'),
      pill('🎖', `${ACHIEVEMENTS.filter((a) => hasAchievement(p, a.id)).length}/${ACHIEVEMENTS.length}`, 'logros'),
    );
    const last = p.historial[0];
    $('btn-repetir').hidden = !last;
    // Primera vez: sin partidas ni guiada hecha
    $('nuevo-aqui').hidden = !!p.tutorial || p.stats.partidas > 0 || !!p.ajustes.nuevoAquiNo;
    this.renderMissions();
    this.renderLastGame();
  }

  /** La partida contra la IA que se puede seguir (`ficha`, partida-guardada.js), o null. */
  renderSeguir(ficha) {
    const caja = $('seguir');
    caja.hidden = !ficha;
    if (caja.hidden) return;
    const { segundos, puesto, extra } = ficha;
    const datos = { sitio: mapLabel(ficha.mapa), tiempo: mmss(segundos), puesto: puesto.place, total: puesto.of };
    $('seguir-datos').textContent = extra.clas ? frase('seguir.clasificatoria', datos) : frase('seguir.datos', datos);
  }

  /** Misiones del día en la portada (las mismas que en «Progreso»): se recogen aquí mismo. */
  renderMissions() {
    const lista = recompensasDiarias(this.profile).filter((x) => x.enCurso);
    const fin = lista[0] ? lista[0].fin : Date.now();
    $('misiones-reloj').textContent = `⏱ ${plazo(fin - Date.now())}`;
    const items = lista.map((m) => {
      const prog = m.progreso.have;
      const done = m.estado !== 'bloqueada';
      return el(
        'li',
        { class: `${done ? 'hecha' : ''}${m.bonus ? ' mision-bonus' : ''}` },
        el('span', { class: 'mision-check', 'aria-hidden': 'true', text: done ? '✓' : m.bonus ? '★' : '' }),
        el('span', { class: 'mision-nombre', text: m.bonus ? (done ? '¡Las tres hechas!' : 'Completa las tres') : m.titulo }),
        el('span', { class: 'mision-prog', text: `${prog}/${m.progreso.need}` }),
        m.estado === 'disponible'
          ? el('button', { type: 'button', class: 'mision-premio mision-recoger', onclick: () => {
              if (reclamarEco(this.profile, m.ref)) {
                this.h.sound?.('reclamar');
                this.h.onProfileChange?.(true);
                this.renderChip();
                this.renderMissions();
                this.progreso.actualizarAvisos();
              }
            } }, `Recoger 🪙 ${m.monedas}`)
          : el('b', { class: 'mision-premio', text: m.estado === 'recogida' ? '✓' : `🪙 ${m.monedas}` }),
        m.bonus ? null : el('span', { class: 'mision-barra llena-al-ver', 'aria-hidden': 'true' }, el('span', { style: `--p:${(prog / m.progreso.need).toFixed(3)}` })),
      );
    });
    $('misiones-lista').replaceChildren(...items);
    llenarAlVer($('misiones-lista'));
  }

  /** Tarjeta de la última partida: mapa, resultado y «jugar otra vez». */
  renderLastGame() {
    const g = this.profile.historial[0];
    const box = $('ultima-partida');
    if (!g) {
      // (sin otro botón de jugar: la acción principal es «Jugar rápido», arriba)
      box.replaceChildren(el('p', { class: 'nota', text: 'Aún no has terminado ninguna partida. Pulsa «Jugar rápido» para empezar la primera.' }));
      return;
    }
    const win = g.resultado.startsWith('victoria');
    const saved = !!this.replays && this.replays.has(g.fecha);
    const key = `${g.mapa}|${g.fecha}|${saved ? 'r' : ''}`;
    if (box.dataset.clave === key) return;
    box.dataset.clave = key;
    const buttons = this._replayButtons(g);
    if (saved) {
      // Su repetición está guardada: se ve en la ficha de la partida
      const ver = el('button', { type: 'button', class: 'btn-sec ultima-escenario', title: 'Ver cómo fue la partida sobre el mapa', onclick: () => this.openGameCard(g, { replay: true }), text: 'Ver repetición' });
      const row = buttons.find((x) => x.classList && x.classList.contains('ultima-repetir'));
      const last = row && row.lastElementChild;
      if (last && last.tagName === 'BUTTON') {
        const group = el('span', { class: 'ultima-botones' });
        last.replaceWith(group);
        group.append(last, ver);
      } else buttons.push(el('div', { class: 'ultima-repetir' }, el('small', { class: 'ultima-config', text: 'Repetición guardada' }), ver));
    }
    const thumb = el('div', { class: 'ultima-mapa' }, thumbCopy(g.mapa, 260));
    thumb.append(el('span', { class: `ultima-resultado${win ? ' gana' : ''}`, text: g.resultado }));
    box.replaceChildren(
      thumb,
      el(
        'div',
        { class: 'ultima-datos' },
        el('strong', { text: mapLabel(g.mapa) }),
        el('span', { text: `${placeText(g) ? `${placeText(g)} · ` : ''}${formatPercent(g.pct)} del mapa · ${formatTime(g.duracion)}` }),
        sparkline(g.curva),
        el('small', { text: `${new Date(g.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}${g.config ? '' : g.rivales ? ` · ${g.rivales} ${g.rivales === 1 ? 'rival' : 'rivales'}` : ''}${g.online ? ' · online' : ''}` }),
      ),
      ...buttons,
    );
  }

  /** Fechas (id) de las partidas del historial con la repetición guardada (repeticion-guardada.js). */
  setReplays(ids) {
    this.replays = new Set(Array.isArray(ids) ? ids : []);
    if (this.profile) this.renderLastGame();
  }

  /**
   * Botones para repetir una partida del historial (DEV01): «Repetir
   * configuración» (reparto nuevo) y «Mismo escenario» (misma semilla), con
   * el resumen de la configuración y un aviso si las reglas han cambiado.
   */
  _replayButtons(g) {
    const plan = replayPlan(g);
    const profName = (id) => PROFILES[id]?.name || id;
    const difName = (id) => ({ facil: 'Fácil', normal: 'Normal', dificil: 'Difícil', imposible: 'Imposible' })[id] || id;
    if (!plan || plan.kind !== 'jugar') {
      const label = plan?.kind === 'online' ? 'Ir a Multijugador' : plan?.kind === 'tutorial' ? 'Repetir la partida guiada' : 'Revisar y jugar';
      return [el('button', { type: 'button', class: 'ultima-jugar', 'aria-label': label, title: label, onclick: () => this._replay(g) }, el('span', { 'aria-hidden': 'true', text: '▶' }))];
    }
    const out = [
      el('button', { type: 'button', class: 'ultima-jugar', 'aria-label': 'Repetir configuración: mismo mapa, rivales y reglas, con otro reparto', title: 'Repetir configuración (mismo mapa, rivales y reglas; reparto nuevo)', onclick: () => this._replay(g) }, el('span', { 'aria-hidden': 'true', text: '▶' })),
      el(
        'div',
        { class: 'ultima-repetir' },
        el('small', { class: 'ultima-config', text: configSummary(g.config, profName, difName) }),
        el('button', { type: 'button', class: 'btn-sec ultima-escenario', title: 'Repetir escenario: también la misma semilla (el mismo reparto inicial)', onclick: () => this._replay(g, { scenario: true }), text: plan.versionChanged ? 'Mismo escenario (reglas nuevas)' : 'Mismo escenario' }),
      ),
    ];
    if (plan.versionChanged) out.push(el('p', { class: 'ultima-aviso', text: `Se jugó con las reglas ${plan.version || 'antiguas'}; ahora son otras, así que el mismo escenario no saldrá idéntico.` }));
    return out;
  }

  /** Carrusel de novedades (pasa solo cada 7 s mientras se ve el inicio): fundido entre una y otra. */
  _buildNews() {
    const slides = NEWS.slice(0, NEWS_SLIDES).map((n, i) =>
      el(
        'article',
        { class: `novedad${i === 0 ? ' activa' : ''}`, 'data-i': String(i), 'aria-hidden': String(i !== 0) },
        el('div', { class: 'novedad-arte' }, this._newsArt(n), el('span', { class: 'novedad-tag', text: n.tag })),
        el('div', { class: 'novedad-texto' }, el('strong', { text: n.title }), el('p', { text: n.text })),
      ),
    );
    $('novedades').replaceChildren(...slides);
    const dots = NEWS.slice(0, NEWS_SLIDES).map((n, i) =>
      el('button', { type: 'button', role: 'tab', 'aria-label': n.title, 'aria-selected': String(i === 0), onclick: () => this._news(i, true) }),
    );
    $('novedades-puntos').replaceChildren(...dots);
    teclasGrupo($('novedades-puntos'), '[role="tab"]');
    this.newsIndex = 0;
    this._newsTimer = setInterval(() => {
      if (!$('inicio').hidden && this.view === 'jugar' && !document.hidden) this._news((this.newsIndex + 1) % NEWS_SLIDES);
    }, 7000);
  }

  /** Dibujo de una novedad, nítido en pantallas densas. */
  _newsArt(n) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const c = el('canvas', { width: Math.round(320 * dpr), height: Math.round(150 * dpr), 'aria-hidden': 'true' });
    c._escala = dpr;
    drawNewsArt(c, n.art);
    return c;
  }

  _news(i, manual = false) {
    this.newsIndex = i;
    for (const s of $('novedades').children) {
      const on = Number(s.dataset.i) === i;
      s.classList.toggle('activa', on);
      s.setAttribute('aria-hidden', String(!on));
    }
    [...$('novedades-puntos').children].forEach((d, k) => d.setAttribute('aria-selected', String(k === i)));
    rodar($('novedades-puntos'));
    if (manual) {
      clearInterval(this._newsTimer);
      this._newsTimer = setInterval(() => {
        if (!$('inicio').hidden && this.view === 'jugar' && !document.hidden) this._news((this.newsIndex + 1) % NEWS_SLIDES);
      }, 9000);
    }
  }

  /** «Ver todas»: todas las novedades en un diálogo. */
  _allNews() {
    const list = $('dn-lista');
    if (!list.children.length) {
      list.replaceChildren(
        ...NEWS.map((n) =>
          el(
            'article',
            { class: 'novedad-fila' },
            el('div', { class: 'novedad-arte' }, this._newsArt(n), el('span', { class: 'novedad-tag', text: n.tag })),
            el('div', { class: 'novedad-texto' }, el('strong', { text: n.title }), el('p', { text: n.text })),
          ),
        ),
      );
    }
    abrirDialogo($('dialogo-novedades'));
  }

  /** Un dibujo del juego para el arsenal (edificio, barco o bomba). */
  _weaponArt(kind, size = 112) {
    const c = el('canvas', { width: size, height: size, 'aria-hidden': 'true' });
    const ctx = c.getContext('2d');
    const m = size / 2;
    const color = '#2f7dff';
    if (kind === 'capUp') drawCapitalEmblem(ctx, m, m + size * 0.02, size * 0.62, 5, {});
    else if (kind === 'warship') drawWarship(ctx, m, m, -0.5, size * 0.39, color, true, -0.9, 0);
    else if (kind === 'transporte') drawTransport(ctx, m, m, -0.5, size * 0.57, color, true, 0);
    else if (kind === 'missile') drawMissileSprite(ctx, m, m, -0.8, size * 0.57, '#e0483f', 0);
    else drawBuildingReal(ctx, kind, m, m, size * 0.75, { ring: kind === 'hbomb' ? '#ff7a45' : kind === 'mirv' ? '#b05cff' : color });
    return c;
  }

  /** Pinta el Arsenal la primera vez que se despliega (dibuja una veintena de imágenes). */
  _fillArsenal() {
    if (this._arsenalDone) return;
    this._arsenalDone = true;
    this._buildArsenal();
  }

  /** Arsenal: lo que se construye y se lanza, por grupos, y los puntos del mapa. */
  _buildArsenal() {
    const nameOf = (kind) => ARSENAL[kind].name || BUILDINGS[kind]?.name || kind;
    // Precio y, si lo tiene, el nivel del ayuntamiento que lo desbloquea (doc-2.5)
    const priceOf = (kind) => {
      const price = ARSENAL[kind].price || (BUILDINGS[kind] ? `${formatNumber(BUILDINGS[kind].base)} oro` : '');
      const need = unlockLevel(kind);
      return need ? `${price} · 🔓 Ayunt. ${need}` : price;
    };
    const keyOf = (kind, short = false) => {
      const k = BUILDINGS[kind]?.key?.replace('Key', '');
      if (short) return k || 'Clic';
      return k ? `Tecla ${k} en la partida` : 'Clic en otra costa';
    };
    let n = 0;
    $('arsenal').replaceChildren(
      el('p', { class: 'arsenal-intro', text: 'Con su precio inicial y en los mismos grupos que la barra de la partida. Tu capital se funda sola al empezar. Subir de nivel cuesta lo mismo que uno nuevo.' }),
      // Cada familia en su bloque: Economía y Defensa lado a lado, Ataque a lo ancho
      ...ARSENAL_CATS.map((cat) =>
        el(
          'section',
          { class: `arsenal-familia cat-${cat.id}`, style: `--n:${cat.items.length}` },
          el('h3', { class: `arsenal-grupo cat-${cat.id}` }, el('span', { class: 'arsenal-cat-icono' }, this._weaponArt(cat.icon, 56)), el('span', { text: cat.name }), el('small', { text: cat.text })),
          el(
            'div',
            { class: 'arsenal' },
            ...cat.items.map((kind) =>
              el(
                'div',
                { class: 'arma', style: `--i:${n++}`, tabindex: '0', 'aria-label': `${nameOf(kind)}: ${ARSENAL[kind].text}. ${priceOf(kind)}. ${keyOf(kind)}` },
                el('span', { class: 'arma-tecla', title: 'Tecla en la partida', text: keyOf(kind, true) }),
                el('div', { class: 'arma-dibujo' }, this._weaponArt(kind)),
                el('strong', { text: nameOf(kind) }),
                el('span', { class: 'arma-texto', text: ARSENAL[kind].text }),
                el('span', { class: 'arma-precio', text: priceOf(kind) }),
                // Detalle al pasar el ratón o al tocar (enfocar) la tarjeta
                el('span', { class: 'arma-detalle', 'aria-hidden': 'true' }, el('strong', { text: nameOf(kind) }), el('span', { text: ARSENAL[kind].detail || BUILDINGS[kind]?.desc || 'Haz clic en una costa enemiga o libre sin frontera por tierra: sale un barco con tropas desde tu costa (máximo 3 a la vez).' }), el('small', { text: kind === 'capital' ? 'Tecla Z (o el botón de la capital) al empezar' : keyOf(kind) })),
              ),
            ),
          ),
        ),
      ),
      this._arsenalCapital(),
      this._arsenalPoints(),
    );
  }

  /**
   * «Tu ayuntamiento, nivel a nivel»: lo que cuesta cada mejora y lo que da
   * (oro, reserva, murallas), lo que desbloquea y su premio. En la partida su
   * panel solo enseña lo justo; el detalle está aquí. Cifras de las reglas
   * (mecanicas.js y config.js), con los precios sin el ajuste de cada sala.
   */
  _arsenalCapital() {
    const C = MECH.capital;
    const dec = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
    const pc = (x) => `${Math.round(x * 100)} %`;
    const unlocks = {};
    for (const k of Object.keys(BUILDINGS)) {
      const l = unlockLevel(k);
      if (l) (unlocks[l] ||= []).push(BUILDINGS[k].short || BUILDINGS[k].name);
    }
    const dato = (label, value) => el('span', { class: 'an-dato' }, el('small', { text: label }), el('b', { text: value }));
    const rows = [];
    for (let l = 0; l <= C.maxLevel; l++) {
      const pk = capitalPerks(l);
      const perk = C.perks.find((x) => x.level === l);
      const news = [];
      if (l === 0) news.push(['abre', 'De salida: ciudad y puesto defensivo']);
      if (unlocks[l]) news.push(['abre', `Desbloquea: ${unlocks[l].join(', ')}`]);
      if (perk) news.push(['premio', perk.text]);
      rows.push(
        el(
          'li',
          { class: 'an-fila' },
          el('span', { class: 'an-nv', text: String(l), 'aria-label': `Nivel ${l}` }),
          el('span', { class: 'an-coste' }, el('b', { text: l === 0 ? 'Gratis' : `${formatNumber(capitalPrice(l - 1))} oro` }), el('small', { text: l === 0 ? 'se funda solo' : `y el ${pc(C.troopBase + C.troopPerLevel * (l - 1))} de tu techo de tropas` })),
          el(
            'span',
            { class: 'an-datos' },
            dato('Oro', `+${pc(C.gold * l + pk.gold)}`),
            dato('Reserva', pc(bankShare(l))),
            dato('Murallas', `×${dec((C.wallMult + C.wallMultPerLevel * l) * pk.wallX)}`),
            dato('Radio', dec((CONFIG.capitalWallRadii[l] + pk.wall * RES) / RES)),
          ),
          el('span', { class: 'an-novedades' }, ...news.map(([kind, text]) => el('span', { class: `an-nov an-${kind}`, text }))),
        ),
      );
    }
    return el(
      'section',
      { class: 'arsenal-familia arsenal-niveles' },
      el('h3', { class: 'arsenal-grupo cat-economia' }, el('span', { class: 'arsenal-cat-icono' }, this._weaponArt('capital', 56)), el('span', { text: 'Tu ayuntamiento, nivel a nivel' }), el('small', { text: 'Lo que cuesta cada mejora, lo que da y lo que desbloquea' })),
      el('p', { class: 'an-nota', text: 'Reserva: cuánto cabe en el banco, respecto a tu techo de tropas. Murallas: cuánto más cuesta conquistarte dentro de ellas. Radio: hasta dónde llegan, en casillas.' }),
      el('ol', { class: 'an-lista' }, ...rows),
    );
  }

  /**
   * Arsenal: los puntos del mapa que se conquistan por lo que dan. Puntos
   * estratégicos (para quien los controle y los active) y lugares de interés
   * (un premio al activarlos; luego aparece otro en otro sitio). Todos con
   * guarnición (doc-2.3): conquistar a su alrededor cuesta ×5.
   */
  _arsenalPoints() {
    const art = (draw) => {
      const c = el('canvas', { width: '96', height: '96', 'aria-hidden': 'true' });
      draw(c.getContext('2d'));
      return c;
    };
    const card = (color, canvas, name, chip, text, extra) =>
      el('div', { class: 'punto-ficha', style: `--c:${color}` },
        el('div', { class: 'pf-dibujo' }, canvas),
        el('strong', { text: name }),
        el('span', { class: 'pf-chip', text: chip }),
        el('p', { text }),
        extra ? el('small', { text: extra }) : null);
    const pois = ['industria', 'puerto', 'paso', 'capital'].map((k) => {
      const T = POI_TYPES[k];
      return card(T.color, art((g) => drawPointIcon(g, k, 48, 48, 58)), T.name, T.short, T.desc, k === 'capital' ? 'Una por nación: donde está su capital' : `Guarnición ×${POI.garrisonMult} · tómalo y paga oro para activarlo`);
    });
    const lugares = Object.entries(LUGARES).map(([k, d]) =>
      card(d.color, art((g) => drawMedallion(g, 48, 48, 58, d.color, (x, s) => {
        x.font = `${Math.round(s * 2.05)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(d.icon, 0, s * 0.1);
      })), d.name, `${d.short} · ${lugarSpan(d)}`, d.desc, `Guarnición ×${POI.garrisonMult} · tómalo y paga oro; luego sale otro`),
    );
    return el('section', { class: 'arsenal-familia arsenal-puntos' },
      el('h3', { class: 'arsenal-grupo cat-puntos' }, el('span', { text: 'Puntos de interés del mapa' }), el('small', { text: `Defendidos por una guarnición (conquistar a su alrededor cuesta ×${POI.garrisonMult}). Al tomarlos, paga oro para activarlos (más cuanto más ingresas)` })),
      el('h4', { class: 'pf-sub', text: 'Puntos estratégicos · para quien los controle y los active' }),
      el('div', { class: 'puntos-rejilla' }, ...pois),
      el('h4', { class: 'pf-sub', text: 'Lugares de interés · un premio al activarlos' }),
      el('div', { class: 'puntos-rejilla' }, ...lugares));
  }

  /** Muestras de color rápidas junto a cada selector de color. */
  _buildSwatches() {
    for (const box of document.querySelectorAll('.muestras[data-campo]')) {
      const input = $(box.dataset.campo);
      box.replaceChildren(
        ...SWATCHES.map((c) =>
          el('button', {
            type: 'button',
            class: 'muestra-color',
            style: `--c:${c}`,
            title: c,
            'aria-label': `Color ${c}`,
            onclick: () => {
              input.value = c;
              input.dispatchEvent(new Event('input'));
            },
          }),
        ),
      );
    }
  }

  // ------------------------------------------------------ tarjeta y aspecto

  /** Paleta del color del territorio bajo tu nombre (abrir, cerrar o alternar). */
  _toggleColors(open = $('tp-colores').hidden) {
    $('tp-colores').hidden = !open;
    $('tp-color').setAttribute('aria-expanded', String(open));
  }

  /** Tu carta de jugador (arriba en Perfil; perfil-ui.js). */
  renderCard() {
    this.pf.renderCard();
  }

  /** Lo que llevas puesto de un catálogo. */
  _equippedId(cat) {
    const p = this.profile;
    return { forma: p.emblema.shape, simbolo: p.emblema.symbol, marco: p.marco, estandarte: p.estandarte, patron: p.patron, color: p.colorNombre, titulo: p.titulo, edificios: p.skinEdificios, barcos: p.skinBarcos, bombas: p.skinBombas }[cat];
  }

  /**
   * Icono de un objeto de la colección (con tu emblema y tu color). Los
   * aspectos del mapa (edificios, barcos y bombas), cuando hay sitio, salen
   * como una escena (arte-skins.js): el icono suelto se queda pequeño.
   */
  _itemIcon(item, px = 40, look = null) {
    const p = this.profile;
    if (px >= 56 && SKIN_CATS.has(item.cat)) return skinShowcase(item.cat, look || item.look, px, p.color);
    const cv = () => {
      const c = el('canvas', { width: px * 2, height: px * 2, 'aria-hidden': 'true' });
      c.style.width = c.style.height = `${px}px`;
      return c;
    };
    switch (item.cat) {
      case 'forma':
        return emblemCanvas({ ...p.emblema, shape: item.id, flag: '' }, px);
      case 'simbolo':
        return emblemCanvas({ ...p.emblema, symbol: item.id, flag: '' }, px);
      case 'marco': {
        const c = cv();
        const g = c.getContext('2d');
        drawEmblemFramed(g, p.emblema, item.id, px, px, px * 1.94);
        return c;
      }
      case 'estandarte':
        return el('span', { class: `est-icono ${estClass(item.id)}`, style: `width:${px}px;height:${px}px` });
      case 'patron': {
        const c = patternCanvas(item.id, p.color, px * 2, px * 2);
        c.style.width = c.style.height = `${px}px`;
        c.classList.add('patron-icono');
        return c;
      }
      case 'color':
        return el('span', { class: 'color-icono', style: `color:${item.color || nameColorOf({ ...p, colorNombre: 'propio' })};font-size:${Math.round(px * 0.5)}px`, text: 'Aa' });
      case 'titulo':
        return el('span', { class: 'titulo-icono', style: `font-size:${Math.round(px * 0.55)}px`, text: '📜' });
      case 'edificios': {
        const c = cv();
        drawBuildingReal(c.getContext('2d'), 'city', px, px, px * 1.3, { ring: p.color, skin: look || item.look });
        return c;
      }
      case 'barcos': {
        const c = cv();
        drawWarship(c.getContext('2d'), px, px * 1.05, -0.55, px * 0.6, p.color, false, null, 0, { look: look || item.look, shadow: false });
        return c;
      }
      case 'bombas': {
        const c = cv();
        drawMissileSprite(c.getContext('2d'), px * 1.2, px * 0.82, -0.62, px * 1.2, p.color, 0.3, look || item.look);
        return c;
      }
      case 'emoji':
        return el('span', { class: 'titulo-icono', style: `font-size:${Math.round(px * 0.7)}px`, text: item.e });
      default:
        return el('span');
    }
  }

  /** Ficha emergente de un objeto: rareza, tipo, para qué sirve y cómo se consigue. */
  _itemTip(item, { slot = false } = {}) {
    const p = this.profile;
    const C = CATALOG.get(item.cat);
    const ok = isUnlocked(p, item);
    const lines = [];
    if (item.cat === 'emoji' && ok) lines.push({ text: 'Es tuyo · mándalo en partida con 😀 (tecla Y) o desde la ficha de una nación', tone: 'bien' });
    else if (this._equippedId(item.cat) === item.id) lines.push({ text: '✔ Equipado', tone: 'bien' });
    else if (ok) lines.push({ text: 'Es tuyo · clic para equipar', tone: 'bien' });
    else if (item.unlock && item.unlock.price) {
      const v = ventaDe(item);
      if (v) {
        const have = monedasDe(p);
        lines.push({ text: v.oferta ? `Oferta de hoy: 🪙 ${formatNumber(v.precio)} (−${v.oferta.descuento} %)` : `En la tienda hoy: 🪙 ${formatNumber(v.precio)}`, tone: 'oro' });
        lines.push(have >= v.precio ? { text: 'Clic para comprarlo', tone: 'bien' } : { text: `Te faltan 🪙 ${formatNumber(v.precio - have)}`, tone: 'mal' });
      } else {
        lines.push({ text: '📅 Hoy no está en la tienda: la tienda cambia cada día', tone: 'aviso' });
        lines.push({ text: `Cuando sale cuesta 🪙 ${formatNumber(precioDe(item))}`, tone: '' });
      }
    } else if (soloCofre(item)) {
      lines.push({ text: '🎁 No se vende: solo sale en cofres', tone: 'aviso' });
      lines.push({ text: `Sale en ${cofresTexto(rarityOf(item).id)}`, tone: '' });
    } else if (item.unlock && item.unlock.level) {
      lines.push({ text: `Requiere nivel ${item.unlock.level} (tienes el ${levelInfo(p.xp).level})`, tone: 'mal' });
    } else if (item.unlock && item.unlock.ach) {
      const a = ACHIEVEMENTS.find((x) => x.id === item.unlock.ach);
      const prog = a ? achievementProgress(p, a) : null;
      lines.push({ text: `Se consigue con la gesta «${a ? a.name : item.unlock.ach}»`, tone: 'aviso' });
      if (a) lines.push({ text: `${a.desc}${prog ? ` (${formatNumber(prog.have)}/${formatNumber(prog.need)})` : ''}`, tone: '' });
    }
    if (slot) lines.push({ text: 'Clic: abrir esta parte de la colección', tone: '' });
    const onMap = item.cat === 'edificios' || item.cat === 'barcos' || item.cat === 'bombas';
    const desc = item.desc ? `${item.desc}${onMap ? ' Se ve en el mapa, también para los demás online.' : ''}` : C.desc;
    return itemTipHtml({ name: item.name, item, type: C.type, desc, lines });
  }

  /** Abre la colección (la ventana «Aspecto» del perfil) en una de sus partes. */
  openCollection(col) {
    hideTip();
    this.colTab = GROUP_OF[col] || col;
    if (this.view !== 'perfil') this.go('perfil');
    this.openWindow('aspecto');
    const target = col !== this.colTab && document.querySelector(`#perfil-aspecto [data-sec="${col}"]`);
    requestAnimationFrame(() => {
      if (target) target.scrollIntoView({ block: 'start', behavior: sinMovimiento() ? 'auto' : 'smooth' });
      else $('vn-cuerpo').scrollTop = 0;
    });
  }

  /** Cuántos objetos tienes de una parte de la colección (o de toda). */
  _collectionCount(col = null) {
    const p = this.profile;
    let have = 0;
    let total = 0;
    for (const c of COLLECTION) {
      if (col && GROUP_OF[c.col] !== col) continue;
      total += c.list.length;
      have += c.list.filter((i) => isUnlocked(p, i)).length;
    }
    return { have, total };
  }

  /** Pestañas, filtro y total de la colección; enseña la parte elegida. */
  renderCollectionNav() {
    if (!$('col-pestanas')) return;
    if (!COL_HELP[this.colTab]) this.colTab = GROUP_OF[this.colTab] || 'escudo';
    this.colFilter ??= 'todos';
    $('col-pestanas').replaceChildren(
      ...COL_TABS.map(([id, name]) => {
        const n = this._collectionCount(id);
        return el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === this.colTab), 'data-col': id, onclick: () => {
          this.colTab = id;
          this.renderCollectionNav();
        } }, el('span', { text: name }), el('small', { class: `col-n${n.have === n.total ? ' completa' : ''}`, text: `${n.have}/${n.total}` }));
      }),
    );
    underline($('col-pestanas'), true);
    rodar($('col-pestanas'));
    segmented($('col-filtro'), [['todos', 'Todo'], ['tengo', 'Lo tengo'], ['faltan', 'Me falta'], ['venta', 'En tienda hoy']], this.colFilter, (v) => {
      this.colFilter = v;
      this._applyColFilter();
    });
    for (const b of document.querySelectorAll('#perfil-aspecto .col-bloque')) b.hidden = b.dataset.col !== this.colTab;
    $('asp-ayuda').textContent = COL_HELP[this.colTab];
    const all = this._collectionCount();
    $('col-total').textContent = `Colección ${all.have}/${all.total}`;
    $('col-total').title = `Tienes ${all.have} de ${all.total} objetos (${Math.round((100 * all.have) / Math.max(1, all.total))} %)`;
    this._applyColFilter();
  }

  /** Filtro de la colección: todo, lo que tienes, lo que te falta o lo que está a la venta. */
  _applyColFilter() {
    const p = this.profile;
    const f = this.colFilter || 'todos';
    for (const btn of document.querySelectorAll('#perfil-aspecto [data-k]')) {
      const item = this._byKey(btn.dataset.k);
      if (!item) continue;
      const ok = isUnlocked(p, item);
      const sale = !ok && !!(item.unlock && item.unlock.price) && !!ventaDe(item);
      btn.hidden = f === 'tengo' ? !ok : f === 'faltan' ? ok : f === 'venta' ? !sale : false;
    }
    for (const h of document.querySelectorAll('#perfil-aspecto .col-grupo')) {
      let n = h.nextElementSibling;
      let visible = false;
      for (; n && !n.classList.contains('col-grupo'); n = n.nextElementSibling) if (!n.hidden) visible = true;
      h.hidden = !visible;
    }
  }

  /** Objeto por su clave («marco:rubi»). */
  _byKey(key) {
    if (!this._keyIndex) this._keyIndex = new Map(COLLECTION.flatMap((c) => c.list.map((i) => [itemKey(i), i])));
    return this._keyIndex.get(key);
  }

  /**
   * Viste los objetos de la colección: color de su rareza, ficha emergente
   * y, los bloqueados, sin `disabled` (así su ficha dice cómo conseguirlos).
   */
  _decorateCollection(root = $('perfil-aspecto')) {
    for (const btn of root.querySelectorAll('[data-k]')) {
      const item = this._byKey(btn.dataset.k);
      if (!item) continue;
      const rar = rarityOf(item);
      btn.style.setProperty('--rar', rar.color);
      btn.dataset.rareza = rar.id;
      if (btn.disabled) {
        btn.disabled = false;
        btn.setAttribute('aria-disabled', 'true');
      }
      btn.removeAttribute('title');
      if (!btn._tip) {
        btn._tip = true;
        attachTip(btn, () => this._itemTip(this._byKey(btn.dataset.k)));
      }
    }
  }

  /** Aspectos de edificios, barcos y bombas en la colección. */
  *_skinsPasos() {
    const p = this.profile;
    for (const [box, list, field, cat] of [['sel-edificios', BUILDING_SKINS, 'skinEdificios', 'edificios'], ['sel-barcos', SHIP_SKINS, 'skinBarcos', 'barcos'], ['sel-bombas', BOMB_SKINS, 'skinBombas', 'bombas']]) {
      if (!$(box)) continue;
      yield* this._cartasPasos($(box), list, { kind: 'skin', current: p[field], apply: (item) => (p[field] = item.id), art: (item) => skinShowcase(cat, item.look, 100, p.color, 1.5) });
    }
  }

  /** Estandartes, marcos, colores del nombre, títulos y aspectos de la colección (a pasos: ver _aspectPasos). */
  *_appearancePasos() {
    const p = this.profile;
    // Estandartes: la escena a lo ancho
    yield* this._cartasPasos($('sel-estandartes'), BANNERS, { kind: 'estandarte', current: p.estandarte, apply: (b) => (p.estandarte = b.id), art: (b) => el('span', { class: `col-est ${estClass(b.id)}` }) });
    // Marcos: tu escudo dentro de cada uno
    yield* this._cartasPasos($('sel-marcos'), FRAMES, { kind: 'marco', current: p.marco, apply: (f) => (p.marco = f.id), art: (f) => {
      const cv = el('canvas', { width: 208, height: 208, 'aria-hidden': 'true' });
      drawEmblemFramed(cv.getContext('2d'), p.emblema, f.id, 104, 104, 204);
      return cv;
    } });
    // Color del nombre: tu nombre escrito en ese color
    yield* this._cartasPasos($('sel-color-nombre'), NAME_COLORS, { kind: 'color', current: p.colorNombre, apply: (n) => (p.colorNombre = n.id), art: (n) => el('span', { class: 'col-color-muestra', style: `color:${n.color || nameColorOf({ ...p, colorNombre: 'propio' })}`, text: p.nombre || 'Mi nación' }) });
    // Títulos: tu nombre con el título debajo, en una cinta
    yield* this._cartasPasos($('sel-titulos'), TITLES, { kind: 'titulo', current: p.titulo, apply: (t) => (p.titulo = t.id), art: (t) => el('span', { class: 'col-titulo-cinta' }, el('small', { text: p.nombre || 'Mi nación' }), el('b', { text: t.id ? t.name : '—' })) });
    yield* this._skinsPasos();
    for (const id of ['sel-estandartes', 'sel-marcos', 'sel-color-nombre', 'sel-titulos', 'sel-patrones', 'sel-formas', 'sel-simbolos', 'sel-edificios', 'sel-barcos', 'sel-bombas']) {
      teclasGrupo($(id));
      rodar($(id));
    }
    yield;
    this._decorateCollection();
    yield;
    this.renderCollectionNav();
    yield;
  }

  /** ¿Se ve el menú de inicio (y no una sala o «Crear sala»)? */
  menuVisible() {
    return !$('inicio').hidden && $('sala').hidden && $('crear-sala').hidden;
  }

  /** ¿Lo que se ve necesita la conexión del multijugador? (sus salas o la cola en línea; con la pestaña oculta, no) */
  usaRed() {
    if (document.hidden) return false;
    if (!$('sala').hidden || !$('crear-sala').hidden) return true;
    return this.menuVisible() && (this.view === 'multijugador' || (this.view === 'competitivo' && this.queue === 'sala'));
  }

  _pideRed() {
    if (this.usaRed()) this.h.onNetUse?.();
  }

  /**
   * ¿Tapa el menú todo el mapa? Sus pantallas tienen fondo opaco: mientras se
   * ven quietas (sin entrar ni salir), lo de detrás no se ve (al salir de una
   * partida, su último fotograma se borra entonces).
   */
  menuCovers() {
    // (Sin getAnimations: obliga a recalcular estilos y, en cada fotograma, salía caro)
    const a = this._screenAnim;
    if (a && a.playState === 'running') return false;
    return !$('inicio').hidden || !$('sala').hidden || !$('crear-sala').hidden;
  }

  /**
   * Entrada del menú cuando se abren las puertas del arranque: la cabecera
   * baja, las secciones entran una tras otra y el contenido sube escalonado.
   * Son animaciones de la gráfica (transform y opacidad) que no dejan nada
   * puesto al terminar.
   */
  playEntrance() {
    const root = $('inicio');
    if (sinMovimiento() || !root.animate) return;
    const E = 'cubic-bezier(0.2, 0.9, 0.3, 1)';
    // (un solo fotograma clave: acaba en lo que el elemento tenga de suyo)
    const go = (node, from, ms, delay = 0, easing = E) => node.animate([{ offset: 0, opacity: 0, transform: from }], { duration: ms, delay, easing, fill: 'backwards' });
    // Móvil: las secciones van en el dock de abajo, que cuelga de la cabecera: esta no se mueve y ellas suben
    const dock = !!window.matchMedia?.('(max-width: 720px)').matches;
    const bar = root.querySelector('.ini-barra');
    if (bar && !dock) go(bar, 'translateY(-18px)', 700);
    Array.from(root.querySelectorAll('.ini-pestanas > button')).forEach((b, i) => go(b, dock ? 'translateY(14px)' : 'translateY(-18px)', 550, Math.min(i, 5) * 40, 'cubic-bezier(0.2, 0.9, 0.3, 1.2)'));
    const view = root.querySelector('.vista:not([hidden])');
    Array.from(view ? view.children : []).forEach((c, i) => go(c, c.classList.contains('heroe') ? 'scale(0.94)' : 'translateY(26px) scale(0.985)', 750, [120, 200, 280, 360][i] ?? 420));
  }

  /** Entrada de una pantalla: se desliza desde un lado (`dir` 1 derecha, -1 izquierda, 0 fundido). */
  _slideIn(screen, dir) {
    if (!screen || sinMovimiento() || !screen.animate) return;
    this._screenAnim = screen.animate([{ opacity: 0, transform: `translateX(${dir * 32}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  }

  show() {
    const was = $('inicio').hidden;
    const from = !$('sala').hidden || !$('crear-sala').hidden;
    $('inicio').hidden = false;
    $('sala').hidden = true;
    $('crear-sala').hidden = true;
    if (was) this._slideIn($('inicio'), from ? -1 : 0);
    this.renderAll();
    if (this.view === 'jugar' || !this.view) this.cover?.start();
    this._renderPill();
    this._pideRed();
    this._warmViews();
    this._fondo.sigue();
    this._arte.sigue();
    if (this.cover && !this._coverWorld) this._arte.pon('mundo', () => this._mundoPasos());
  }

  /** De vuelta de una partida: los datos del mundo que soltó `hide`, y la tarjeta al día. */
  *_mundoPasos() {
    this._coverWorld = yield* realPreviewSteps('mundo');
    this.cover.recibe(this._coverWorld);
    this._ajustaTarjeta();
  }

  hide() {
    $('inicio').hidden = true;
    // En la partida, el mundo de la portada sobra (23 MB: en un móvil justo de
    // memoria, el navegador cierra la pestaña)
    this._coverWorld = null;
    this.cover?.suelta();
    realCache.clear();
    saltarPorton(); // empieza una partida con el portón a medias: fuera
    this.cover?.stop();
    $('busqueda-pill').hidden = true;
  }

  setView(view) {
    // «Apariencia» es la ventana «Aspecto» del perfil
    let win = null;
    if (view === 'apariencia') {
      win = 'aspecto';
      view = 'perfil';
    }
    // «Arsenal» (una dirección o una entrada antigua del historial): la portada con su bloque desplegado
    if (view === 'arsenal') {
      view = 'jugar';
      requestAnimationFrame(() => this.openArsenal());
    }
    const prev = this.view;
    this.view = view;
    if (view === 'perfil') this._fondo.ya('ficha');
    this._touchAt = performance.now(); // cambiando de sección: el trabajo de fondo espera
    // Competitivo (y su clasificación) tiene su propia música; el resto, la del menú
    this.h.menuMood?.(view === 'competitivo' || PARENT[view] === 'competitivo' ? 'liga' : 'menu');
    // Al cambiar de sección, la ventana que hubiera abierta se cierra
    if (prev !== view && ventanaAbierta()) cerrarVentana('vista');
    const nav = document.querySelector('.ini-pestanas');
    // En una página se marca la sección de la que cuelga (Competitivo y Crear partida: Jugar)
    let tabView = view;
    while (PARENT[tabView]) tabView = PARENT[tabView];
    for (const tab of nav.querySelectorAll('[data-vista]')) {
      tab.setAttribute('aria-selected', String(tab.dataset.vista === tabView));
    }
    $('inicio').classList.toggle('en-pagina', PAGES.has(view));
    $('inicio').dataset.seccion = view;
    rodar(nav);
    this._moveUnderline(true);
    $('chip-perfil').classList.toggle('activo', view === 'perfil');
    $('btn-clan')?.classList.toggle('activo', view === 'clan');
    // El clan (su página) se pinta al verse (social-ui.js)
    if (view === 'clan') $('perfil-pestanas').dispatchEvent(new CustomEvent('pestana', { detail: 'clan' }));
    else if (prev === 'clan') $('perfil-pestanas').dispatchEvent(new CustomEvent('pestana', { detail: null }));
    this._renderPill();
    this._pideRed();
    // El mapa animado de la portada solo corre mientras se ve «Jugar»
    if (view === 'jugar' && !$('inicio').hidden) this.cover?.start();
    else this.cover?.stop();
    const secs = this._secs || (this._secs = Array.from(document.querySelectorAll('.vista[data-vista]')));
    const next = secs.find((sec) => sec.dataset.vista === view);
    clearTimeout(this._viewTimer);
    // Lo que hay que rehacer de la sección que entra. Cada una solo se
    // repinta si ha cambiado algo desde la última vez (perfil, monedas, día):
    // volver a una sección ya vista no cuesta nada
    this._prepareView(view);
    // La nueva entra en el mismo fotograma (la anterior se quita sin esperar
    // a que salga: el cambio se nota al instante) con una entrada corta que
    // mueve la gráfica sola. Las páginas entran desde la derecha y, al
    // volver, la sección llega desde la izquierda
    const dir = PAGES.has(view) && !PAGES.has(prev) ? 1 : PAGES.has(prev) && !PAGES.has(view) ? -1 : PAGES.has(view) ? 1 : 0;
    for (const sec of secs) {
      if (sec === next) continue;
      if (sec._salida) {
        sec._salida.cancel();
        sec._salida = null;
      }
      sec.hidden = true;
    }
    const same = prev === view && !next.hidden;
    if ($('inicio').scrollTop) $('inicio').scrollTop = 0;
    if (same || $('inicio').hidden) next.hidden = false;
    else mostrar(next, dir ? { x: dir * 22, y: 0, scale: 1, ms: 190, diferir: true } : { y: 8, scale: 1, ms: 170, diferir: true });
    for (const n of next.querySelectorAll('.sub-pestanas')) underline(n, false);
    llenarAlVer(next);
    if (win) this.openWindow(win);
  }

  /** Firma barata del perfil: cambia cuando cambia algo que las secciones enseñan. */
  _profileSig() {
    try {
      return JSON.stringify(this.profile);
    } catch {
      return String(Math.random());
    }
  }

  /**
   * Prepara la sección `view` antes de enseñarla. Las que cuestan (Progreso,
   * Tienda, Perfil) se saltan el repintado si nada ha cambiado.
   */
  _prepareView(view) {
    if (view === 'clasificacion') this.renderTable();
    else if (view === 'competitivo') this.renderCompetitive({ entrada: !this._gateEntering }); // por el portón, la entrada espera a que se abra
    else if (view === 'tienda') {
      this.progreso.renderTienda({ siCambia: true });
      this.progreso.entradaTienda();
    } else if (view === 'logros') this.progreso.render({ siCambia: true });
    else if (view === 'perfil') {
      const sig = this._profileSig();
      const first = this._pfSig === undefined;
      if (sig !== this._pfSig) {
        this._pfSig = sig;
        this.pf.render('resumen', { count: first });
      }
    } else if (view === 'jugador') {
      this.playerCode = playerFromHash() || this.playerCode;
      this.pf.renderPublic(this.playerCode, { own: this.pf.social?.codigo || '' });
    }
  }

  /**
   * Deja hechas las secciones que más cuestan la primera vez (Progreso y
   * Tienda dibujan muchas imágenes): entrar en ellas es instantáneo. Van a
   * la cola de fondo, por delante de la colección. Si no ha cambiado nada
   * desde la última vez (`siCambia`), no cuestan nada.
   */
  _warmViews() {
    if (this.view !== 'logros') this._fondo.pon('progreso', () => this.progreso.render({ siCambia: true, oculto: true }), 0);
    if (this.view !== 'tienda') this._fondo.pon('tienda', () => this.progreso.renderTienda({ siCambia: true, oculto: true }), 1);
  }

  /** Coloca la pastilla de la barra de secciones tras la pestaña activa (deslizándose si `anim`). */
  _moveUnderline(anim) {
    const u = this._underline;
    if (!u) return;
    const tab = document.querySelector('.ini-pestanas [aria-selected="true"]');
    if (!tab || !tab.offsetWidth) {
      u.style.opacity = '0';
      return;
    }
    const w = tab.offsetWidth;
    const x = tab.offsetLeft;
    // De dónde sale: de donde se ve ahora mismo (si aún iba de camino a otra pestaña) o de su último sitio
    let from = this._pill;
    if (this._pillAnim && this._pillAnim.playState === 'running' && from) {
      const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(u).transform);
      const v = m ? m[1].split(',').map(Number) : null;
      if (v && v.length === 6 && Number.isFinite(v[0]) && Number.isFinite(v[4])) from = { x: v[4], w: from.w * v[0] };
    }
    this._pillAnim?.cancel();
    this._pillAnim = null;
    u.style.width = `${w}px`;
    u.style.transform = `translateX(${x}px)`;
    u.style.opacity = '1';
    this._pill = { x, w };
    // Se desliza solo con transform (lo mueve la gráfica): ya está en su sitio
    // y con su ancho, y la animación la trae desde donde estaba. Antes se
    // animaba también el ancho, que es volver a maquetar la barra en cada
    // fotograma justo cuando el navegador está ocupado pintando la sección nueva
    if (anim && !sinMovimiento() && from && u.animate && (Math.abs(from.x - x) > 0.5 || Math.abs(from.w - w) > 0.5)) {
      this._pillAnim = u.animate([{ transform: `translateX(${from.x}px) scaleX(${from.w / w})` }, { transform: `translateX(${x}px) scaleX(1)` }], { duration: 380, easing: 'cubic-bezier(0.2, 1.35, 0.4, 1)' });
    }
    // Si la pestaña queda fuera (barra con scroll en pantallas estrechas), se trae a la vista
    const nav = tab.parentElement;
    if (nav.scrollWidth > nav.clientWidth + 2) {
      const l = tab.offsetLeft - nav.scrollLeft;
      if (l < 0 || l + tab.offsetWidth > nav.clientWidth) nav.scrollTo({ left: tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2, behavior: anim && !sinMovimiento() ? 'smooth' : 'auto' });
    }
  }

  renderAll() {
    this.renderChip();
    this.renderRanked();
    this.renderHero();
    // Tu ficha del perfil no se ve desde la portada: mientras se abre la página,
    // se deja para luego (o para cuando se entre en Perfil: ver setView)
    if (portada.abierta() || this.view === 'perfil') this.renderCard();
    else this._fondo.pon('ficha', () => this.renderCard(), -1);
    this.renderIdentity();
    this._aspectStale(); // la ventana «Aspecto» se pinta al abrirla (o en ratos libres)
    this.renderProgress();
    this.renderAchievements();
    this.renderTable();
    this.renderRooms();
    this.renderLastError();
    // La dirección de entrada (#/perfil, #/jugador/<código>…): su sección, la primera vez
    if (!this._routed) {
      this._routed = true;
      const sec = document.querySelector(`.vista[data-vista="${this.view}"]`);
      if (sec && sec.hidden) this.setView(this.view);
    }
  }

  /** Ajustes → Más: el último fallo registrado (para copiarlo y enviarlo). */
  renderLastError() {
    const box = $('aj-error');
    if (!box) return;
    const text = errorReport();
    box.hidden = !text;
    $('aj-error-texto').textContent = text;
  }

  // ------------------------------------------------------------ rangos

  /** Tarjeta «Competitivo» del inicio: tu rango en una línea y tu insignia en el dibujo. */
  renderRanked() {
    const r = this.profile.rango;
    if (!r) return;
    this._renderRankPlate();
    const key = inPlacement(r) ? 'col' : String(rankOf(r.puntos).index * 10 + rankOf(r.puntos).div);
    if (this._artBadge !== key) {
      this._artBadge = key;
      const card = document.querySelector('.modo[data-modo="competitivo"] .modo-arte');
      if (card && card._escala) drawModeArt('competitivo', card, { badge: this._badgePainter() });
      if (!rankArtReady()) {
        whenRankArt(() => {
          this._artBadge = null;
          this.renderRanked();
        });
      }
    }
    if (this.view === 'competitivo') this.renderCompetitive();
  }

  /**
   * Placa de Competitivo en la portada: tu insignia, tu liga, tus PL y lo que
   * te falta para la siguiente división (en colocación, las partidas jugadas).
   * Es el rango de la cola elegida, el mismo que enseña la página.
   */
  _renderRankPlate() {
    const box = $('btn-competitivo');
    const r = this._queueRank() || this.profile.rango;
    if (!box || !r || !$('plr-liga')) return;
    const placing = inPlacement(r);
    const k = rankOf(r.puntos);
    const col = placing ? UNRANKED.color : k.league.color;
    box.style.setProperty('--liga', col.join(', '));
    box.classList.toggle('en-colocacion', placing);
    paintBadgeIn($('plr-insignia'), placing ? null : k.league, placing ? 0 : k.div, { y: 0.53, h: 0.92 });
    const days = Math.max(0, Math.ceil((seasonEnd(r.temporada) - Date.now()) / 86400000));
    $('plr-temp').textContent = `${seasonName(r.temporada).split(' · ')[0]} · ${days === 1 ? 'queda 1 día' : `quedan ${days} días`}`;
    $('plr-liga').textContent = placing ? 'Sin clasificar' : k.label;
    $('plr-pl').textContent = placing ? `${r.colocacion}/${PLACEMENT_GAMES}` : `${formatNumber(k.pl)} PL`;
    const bar = $('plr-barra');
    const goal = placing ? null : nextGoal(r);
    let meta;
    let extra = '';
    if (placing) {
      // Colocación: una muesca por partida
      const left = PLACEMENT_GAMES - r.colocacion;
      bar.className = 'plr-barra plr-muescas';
      bar.replaceChildren(...Array.from({ length: PLACEMENT_GAMES }, (_, i) => el('i', { class: i < r.colocacion ? 'hecha' : '' })));
      meta = r.colocacion ? `${left === 1 ? 'Falta 1 partida' : `Faltan ${left} partidas`} para tu rango` : `Juega ${PLACEMENT_GAMES} partidas para clasificarte`;
    } else {
      const frac = k.league.apex ? (goal ? k.pl / (k.pl + goal.need) : 1) : k.pl / 100;
      if (bar.className !== 'plr-barra' || !$('plr-llena')) {
        bar.className = 'plr-barra';
        bar.replaceChildren(el('span', { id: 'plr-llena' }));
      }
      $('plr-llena').style.transform = `scaleX(${Math.max(0.02, Math.min(1, frac)).toFixed(3)})`;
      meta = !goal ? 'En lo más alto de la clasificación' : goal.promotion ? `A ${goal.need} PL de ascender a ${goal.label}` : `Faltan ${goal.need} PL para ${goal.label}`;
      const hist = (r.historial || []).filter((h) => !h.previa && !h.anulada);
      const streak = rankedStreak(hist);
      // La racha (o el escudo) va aparte: en una placa estrecha se quita y el texto no se corta
      if (streak.sign > 0 && streak.n >= 2) extra = `🔥 ${streak.n} seguidas`;
      else if (r.escudo) extra = `🛡 ${r.escudo}`;
    }
    $('plr-meta').replaceChildren(el('span', { class: 'plr-falta' }, meta), extra ? el('span', { class: 'plr-extra' }, extra) : '');
    box.setAttribute('aria-label', `Competitivo: ${placing ? `colocación, ${r.colocacion} de ${PLACEMENT_GAMES} partidas` : `${k.label}, ${k.pl} PL`}. ${meta}${extra ? `, ${extra}` : ''}. Entrar`);
  }

  /** Dibuja tu insignia (para las ilustraciones): (ctx, cx, cy, alto). */
  _badgePainter() {
    const r = this.profile.rango;
    const placing = inPlacement(r);
    const k = rankOf(r.puntos);
    return (ctx, cx, cy, size) => drawBadge(ctx, cx, cy, size, placing ? null : k.league, placing ? 0 : k.div, placing ? { placement: r.colocacion } : {});
  }

  // ------------------------------------------------------- competitivo

  /** Página Competitivo entera (se llama al abrirla y cuando cambia el rango). */
  /** Rango de la cola elegida en Competitivo (DEV07). */
  _queueRank() {
    return this.queue === 'sala' ? this.profile.rangoOnline : this.profile.rango;
  }

  renderCompetitive({ entrada = false } = {}) {
    const r = this._queueRank();
    if (!r || !$('cp-insignia')) return;
    const p = this.profile;
    const placing = inPlacement(r);
    const k = rankOf(r.puntos);
    const days = Math.max(0, Math.ceil((seasonEnd(r.temporada) - Date.now()) / 86400000));
    $('cp-temporada').textContent = seasonName(r.temporada);
    $('cp-fin').textContent = `Acaba en ${days} día${days === 1 ? '' : 's'}`;
    // Tu comandante: estandarte, emblema y marco, nombre, título y nivel
    $('cp-comandante').className = `cp-comandante ${estClass(p.estandarte)}`;
    const ec = $('cp-emblema');
    const ectx = ec.getContext('2d');
    ectx.clearRect(0, 0, ec.width, ec.height);
    drawEmblemFramed(ectx, p.emblema, p.marco, ec.width / 2, ec.height / 2, ec.width * 0.96);
    $('cp-nombre').textContent = p.nombre || 'Sin nombre';
    $('cp-nombre').style.color = nameColorOf(p);
    $('cp-titulo').textContent = titleName(p) || 'Recluta';
    $('cp-nivel').textContent = `Nivel ${levelInfo(p.xp).level}`;
    // El rango: insignia grande con su luz (y un destello que la cruza), liga, PL y victorias
    const big = $('cp-insignia');
    // (el lienzo es 1,6 veces la caja de la insignia: los rayos y las chispas tienen sitio alrededor)
    this._shine.set((ctx, shine, t) => drawBadge(ctx, big.width / 2, big.height * 0.525, big.height * 0.45, placing ? null : k.league, placing ? 0 : k.div, { shine, t, sombra: true, ...(placing ? { placement: r.colocacion } : {}) }));
    if (!placing) whenRankArt(() => this._shine.set(this._shine.draw));
    this._rankMotion(r, placing, k);
    const col = placing ? UNRANKED.color : k.league.color;
    const band = document.querySelector('.cp-portada');
    band.style.setProperty('--liga', col.join(', '));
    // (doc-2.4) Tu tarjeta con el marco de tu liga, como las de tu escuadra
    const yo = $('cp-yo');
    yo.className = `cp-yo marco-liga liga-${placing ? 'sin' : k.league.id}`;
    yo.style.setProperty('--liga', col.join(', '));
    yo.style.setProperty('--liga-osc', (placing ? [80, 66, 40] : k.league.dark).join(', '));
    // El estandarte, revestido con el metal y los adornos de la liga (cuelga bajo la insignia)
    revestir($('cp-comandante'), $('cp-revestido'), placing ? -1 : LEAGUES.indexOf(k.league));
    band.classList.toggle('en-colocacion', placing);
    // (la cola en línea está en pruebas: se dice junto a su rango)
    $('cp-cola-rango').replaceChildren(this.queue === 'sala' ? 'Tu rango en línea' : 'Tu rango contra la IA', this.queue === 'sala' ? el('span', { class: 'cp-beta', title: ONLINE_BETA.texto, text: ONLINE_BETA.etiqueta }) : '');
    $('cp-liga').textContent = placing ? 'Sin clasificar' : k.label;
    // Tus PL (al entrar, suben desde cero) y su barra
    const plBox = $('cp-pl');
    if (placing) {
      plBox.textContent = `Colocación: ${r.colocacion} de ${PLACEMENT_GAMES} partidas`;
    } else {
      let num = plBox.querySelector('b');
      if (!num) {
        num = el('b', {});
        plBox.replaceChildren(num, el('span', {}));
      }
      plBox.lastChild.textContent = k.league.apex ? ' PL' : ' / 100 PL';
      contar(num, k.pl, { de: entrada ? 0 : undefined, formato: (n) => formatNumber(Math.round(n)), ms: entrada ? 1100 : undefined });
    }
    const frac = placing ? r.colocacion / PLACEMENT_GAMES : k.league.apex ? Math.min(1, k.pl / 300) : k.pl / 100;
    const bar = $('cp-barra');
    if (entrada && !sinMovimiento()) {
      bar.style.transition = 'none';
      bar.style.transform = 'scaleX(0)';
      void bar.offsetWidth;
      bar.style.transition = '';
    }
    bar.style.transform = `scaleX(${Math.min(1, frac).toFixed(3)})`;
    // Tus cifras, en fichas: victorias, derrotas, porcentaje, racha y escudo
    const hist = (r.historial || []).filter((h) => !h.previa && !h.anulada);
    const streak = rankedStreak(hist);
    const losses = Math.max(0, r.partidas - r.victorias);
    const pct = r.partidas ? Math.round((r.victorias / r.partidas) * 100) : 0;
    $('cp-vd').replaceChildren(
      el('span', { class: 'cp-chip cp-v', text: `${r.victorias} V` }),
      el('span', { class: 'cp-chip cp-d', text: `${losses} D` }),
      el('span', { class: 'cp-chip', text: `${pct} %` }),
      streak.sign > 0 && streak.n >= 2 ? el('span', { class: 'cp-chip cp-racha', title: 'Partidas seguidas sumando PL', text: `🔥 ${streak.n} seguidas` }) : '',
      r.escudo ? el('span', { class: 'cp-chip cp-escudo', title: 'No bajas de división en estas partidas', text: `🛡 ${r.escudo}` }) : '',
    );
    $('cp-presumir').hidden = placing && !r.partidas;
    if (entrada && !sinMovimiento()) {
      const rango = document.querySelector('.cp-rango');
      rango.classList.remove('cp-entra');
      void rango.offsetWidth;
      rango.classList.add('cp-entra');
      clearTimeout(this._entraT);
      this._entraT = setTimeout(() => rango.classList.remove('cp-entra'), 1600);
    }
    this._squadKey = null;
    this._renderSquad();
    this.renderQueue();
    this._renderHow(r);
    // El panel: la temporada, la tabla, tus últimas partidas, las ligas con su premio y tus amigos
    this._renderSeasonCard(r, days);
    this._renderTop(r);
    this._renderLastGames(r);
    this._renderLeagueTrack(r);
    this._renderFriendsPanel();
  }

  /**
   * Abre una ventana de Competitivo: 'historial' (tus cifras, la curva de tus
   * puntos y las partidas), 'ligas' (la escalera y los premios de cada una) o
   * 'guia' (cómo funcionan los PL, con lo que te daría tu próxima partida).
   */
  _openCp(name) {
    const r = this._queueRank();
    if (!r) return;
    const cola = this.queue === 'sala' ? 'en línea' : 'contra la IA';
    const w = {
      historial: { panel: 'cp-historial', titulo: 'Historial', sub: 'Tus clasificatorias, por cola y temporada', pintar: () => {
        Object.assign(this._hist, { cola: this.queue, temporada: '', resultado: 'todas', n: HISTORY_PAGE });
        this._renderHistoryWindow();
        // (en línea: se pregunta al servidor por las partidas aún sin confirmar)
        this.h.onLadderRefresh?.();
      } },
      ligas: { panel: 'cp-ligas', titulo: 'Ligas y recompensas', sub: seasonName(r.temporada), ancha: true, pintar: () => (this._renderLeagues(r), this._renderRewards(r)) },
      guia: { panel: 'cp-guia', titulo: 'Cómo funcionan los PL', sub: `Cola ${cola}`, ancha: true, pintar: () => renderPlGuide(r, this.queue) },
    }[name];
    if (!w || !this.openPanel(w.panel, { titulo: w.titulo, sub: w.sub, ancha: !!w.ancha })) return;
    w.pintar();
  }

  /** La ficha de la temporada: su cartel, cuándo acaba, tus cifras y la curva de tus puntos. */
  _renderSeasonCard(r, days) {
    const [, n] = String(r.temporada).split('-').map(Number);
    const meses = seasonName(r.temporada).split(' · ')[1] || '';
    $('cp-temp-tit').textContent = `Temporada ${n || ''}`.trim();
    $('cp-temp-meses').textContent = meses.charAt(0).toUpperCase() + meses.slice(1);
    $('cp-temp-fin').textContent = `Acaba en ${days} día${days === 1 ? '' : 's'}`;
    // El cartel (la fortaleza al atardecer) se pinta una vez
    const art = $('cp-temp-arte');
    if (!art._escala) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      art.width = Math.round(360 * dpr);
      art.height = Math.round(190 * dpr);
      art._escala = dpr;
      drawModeArt('competitivo', art, {});
    }
    // Solo las de esta cola y temporada: ni las del rango mixto de antes ni las anuladas (DEV07)
    const hist = (r.historial || []).filter((h) => !h.previa && !h.anulada);
    const games = hist.filter((h) => !h.abandono && h.de > 0);
    const avg = games.length ? games.reduce((a, h) => a + h.puesto, 0) / games.length : 0;
    const losses = Math.max(0, r.partidas - r.victorias);
    const pct = r.partidas ? Math.round((r.victorias / r.partidas) * 100) : 0;
    const streak = rankedStreak(hist);
    const row = (ico, label, value, cls = '') => el('div', { class: `cp-temp-fila ${cls}` }, el('dt', {}, trazo(ico), el('span', { text: label })), el('dd', { text: value }));
    $('cp-temp-cifras').replaceChildren(
      row(CP_ICO.copa, 'Partidas jugadas', formatNumber(r.partidas)),
      row(CP_ICO.espadas, 'Victorias', formatNumber(r.victorias), 'bien'),
      row(CP_ICO.bandera, 'Derrotas', formatNumber(losses), 'mal'),
      row(CP_ICO.barras, 'Victorias (%)', r.partidas ? `${pct} %` : '—'),
      row(CP_ICO.diana, 'Puesto medio', avg ? `${avg.toFixed(1).replace('.', ',')}.º` : '—'),
      row(CP_ICO.racha, 'Racha', streak.n ? `${streak.n} ${streak.sign > 0 ? (streak.n === 1 ? 'buena' : 'buenas') : streak.n === 1 ? 'mala' : 'malas'}` : '—', streak.n >= 2 ? (streak.sign > 0 ? 'bien' : 'mal') : ''),
      row(CP_ICO.cima, 'Mejor rango', r.partidas && !inPlacement(r) ? rankOf(Math.max(r.mejor, r.puntos)).label : '—'),
    );
    const pts = hist.slice(0, 20).map((h) => h.puntos).reverse();
    $('cp-temp-curva').replaceChildren(...(pts.length >= 2 ? plChart(pts, 'ficha') : [el('p', { class: 'nota', text: 'Juega un par de clasificatorias y verás aquí la curva de tus puntos.' })]));
  }

  /** Tus últimas clasificatorias, en la ficha: insignia tras la partida, resultado, ±PL y cuándo. */
  _renderLastGames(r) {
    const hist = (r.historial || []).slice(0, 4);
    const list = $('cp-ultimas');
    if (!hist.length) {
      list.replaceChildren(el('li', { class: 'cp-vacio' }, emptyState('⚔', 'Aún no hay clasificatorias', 'Tus partidas aparecerán aquí con el puesto y los puntos que ganes o pierdas.')));
      return;
    }
    list.replaceChildren(
      ...hist.map((h) => {
        const won = !h.abandono && !h.anulada && h.puesto === 1;
        const where = h.puesto ? `${h.puesto}.º de ${h.de}` : '—';
        const title = h.anulada ? 'Anulada' : won ? 'Victoria' : h.abandono ? `Retirada · ${where}` : where;
        const delta = h.anulada ? 'No cuenta' : h.delta ? `${h.delta > 0 ? '+' : '−'}${Math.abs(h.delta)} PL` : 'Colocación';
        return el('li', { class: `cp-ult-fila ${resultClass(h)}` },
          el('span', { class: 'cp-ult-insignia' }, badgeCanvas(h.puntos, 40)),
          el('span', { class: 'cp-ult-textos' }, el('strong', { text: title }), el('b', { text: delta })),
          el('span', { class: 'cp-ult-cuando' }, el('span', { text: h.tipo === 'sala' ? 'En línea' : 'Contra la IA' }), el('small', { text: haceTiempo(h.fecha) })));
      }),
    );
  }

  /** Las ligas en una pista (las superadas, encendidas; la tuya, destacada) y el premio de la temporada. */
  _renderLeagueTrack(r) {
    const placing = inPlacement(r);
    const cur = placing ? -1 : rankOf(r.puntos).index;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const node = (L, state, tip) => {
      const c = document.createElement('canvas');
      c.width = c.height = Math.round(44 * dpr);
      c.setAttribute('aria-hidden', 'true');
      paintBadgeIn(c, L, 0);
      const li = el('li', { class: `cp-pista-liga ${state}`, style: `--liga: ${(L ? L.color : UNRANKED.color).join(', ')}`, tabindex: '0', 'aria-label': tip }, c, el('i', { 'aria-hidden': 'true' }));
      attachTip(li, () => `<div class="rt-cab"><strong class="rt-nombre" style="color:rgb(${(L ? L.color : UNRANKED.color).join(',')})">${esc(L ? L.name : 'Sin clasificar')}</strong></div><p class="rt-linea ${state === 'superada' ? 'bien' : state === 'actual' ? 'oro' : ''}">${esc(tip)}</p>`);
      return li;
    };
    $('cp-pista').replaceChildren(
      node(null, placing ? 'actual' : 'superada', placing ? `Colocación: ${r.colocacion} de ${PLACEMENT_GAMES} partidas` : 'Colocación hecha'),
      ...LEAGUES.map((L, i) => node(L, i === cur ? 'actual' : i < cur ? 'superada' : 'pendiente', i === cur ? 'Estás aquí' : i < cur ? `Superada · 🪙 ${formatNumber(seasonReward(L.base).coins)}` : `Por alcanzar · 🪙 ${formatNumber(seasonReward(L.base).coins)}`)),
    );
    // Tu siguiente objetivo: la colocación, la división de arriba o la cima
    const k = rankOf(r.puntos);
    const goal = placing ? null : nextGoal(r);
    const frac = placing ? r.colocacion / PLACEMENT_GAMES : k.league.apex ? 1 : k.pl / 100;
    const box = $('cp-meta');
    box.style.setProperty('--liga', (placing ? UNRANKED.color : k.league.color).join(', '));
    box.replaceChildren(
      el('div', { class: 'cp-meta-linea' }, el('strong', { text: placing ? 'Colocación' : k.label }), el('span', { text: placing ? `${r.colocacion} de ${PLACEMENT_GAMES} partidas para entrar en tu liga` : goal ? `Faltan ${goal.need} PL para ${goal.label}` : 'La liga más alta: cada victoria suma' })),
      el('div', { class: 'cp-meta-barra', 'aria-hidden': 'true' }, el('span', { style: `transform: scaleX(${Math.min(1, frac).toFixed(3)})` })),
    );
    // El premio: lo que te llevas ahora mismo al acabar la temporada (y lo que da la liga siguiente)
    // (en colocación no se promete ninguna cifra: aún no hay liga)
    const rw = rewardStatus(r);
    $('cp-premio').classList.toggle('pendiente', rw.estado !== 'liga');
    $('cp-premio').replaceChildren(
      el('span', { class: 'cp-premio-ico', 'aria-hidden': 'true' }, trazo(CP_ICO.regalo)),
      el('span', { class: 'cp-premio-textos' }, el('strong', { text: rw.estado === 'liga' ? 'Recompensa de temporada' : rw.titulo }), el('small', { text: rw.texto })),
      rw.estado === 'liga' ? el('b', { class: 'cp-premio-monedas', text: `🪙 ${formatNumber(rw.coins)}`, title: 'Lo que recibirás al acabar la temporada' }) : '',
    );
  }

  /** Amigos o clan, a la derecha: quién está en línea y un «+» para invitarle a tu escuadra. */
  _renderFriendsPanel() {
    const box = $('cp-amigos');
    if (!box) return;
    const o = { tab: this.cpList, asegurarSala: () => this._ensureParty(), abrirAmigos: () => this.openWindow('amigos'), abrirClan: () => this.go('clan'), invitarEnlace: () => this._openInvite(), avisar: (text, ok) => this._flash(text, ok) };
    if (this.h.onSidePanel) this.h.onSidePanel(box, o);
    else box.replaceChildren(el('p', { class: 'nota', text: 'Los amigos y los clanes están en la web de Trinchera, con tu cuenta.' }));
  }

  /** Crea tu escuadra en línea si aún no la hay (sin abrir la ventana de invitar). */
  _ensureParty() {
    if (this.party) return;
    if (this.queue !== 'sala') this._setQueue('sala');
    this.h.onPartyCreate?.();
  }

  /** Datos de tu tarjeta para presumir. */
  _bragData() {
    const p = this.profile;
    const r = this._queueRank();
    const hist = (r.historial || []).filter((h) => !h.previa && !h.anulada);
    const streak = rankedStreak(hist);
    return {
      r,
      cola: this.queue,
      temporada: seasonName(r.temporada),
      nombre: p.nombre || 'Sin nombre',
      colorNombre: nameColorOf(p),
      titulo: titleName(p) || 'Recluta',
      nivel: levelInfo(p.xp).level,
      emblema: p.emblema,
      marco: p.marco,
      racha: streak.sign > 0 ? streak.n : 0,
      mejor: r.partidas && !inPlacement(r) ? rankOf(Math.max(r.mejor, r.puntos)).label : '—',
    };
  }

  /** «Presumir»: dibuja tu tarjeta de rango y la enseña con «Compartir» y «Guardar imagen». */
  async _openBrag() {
    const btn = $('cp-presumir');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const data = this._bragData();
      const blob = await rankCard(data);
      const k = rankOf(data.r.puntos);
      this._brag = {
        blob,
        file: typeof File === 'function' ? new File([blob], 'trinchera-rango.png', { type: 'image/png' }) : null,
        text: inPlacement(data.r) ? 'Estoy jugando la colocación en Trinchera. ¿Te atreves?' : `Soy ${k.label} en Trinchera (${formatNumber(k.pl)} PL). ¿Te atreves a alcanzarme?`,
      };
      if (this._bragUrl) URL.revokeObjectURL(this._bragUrl);
      this._bragUrl = URL.createObjectURL(blob);
      $('dp-imagen').src = this._bragUrl;
      let share = false;
      try {
        share = !!(this._brag.file && navigator.canShare && navigator.canShare({ files: [this._brag.file] }));
      } catch {
        share = false;
      }
      $('dp-compartir').hidden = !share;
      $('dp-nota').textContent = share ? 'Compártela con tus amigos o guárdala en tu galería.' : 'Guárdala y compártela donde quieras.';
      abrirDialogo($('dialogo-presumir'), { foco: share ? '#dp-compartir' : '#dp-guardar' });
      this.h.sound?.('nivel');
    } catch {
      this._flash('No se pudo crear tu tarjeta. Inténtalo otra vez.');
    } finally {
      btn.disabled = false;
    }
  }

  async _shareBrag() {
    const b = this._brag;
    if (!b?.file) return;
    try {
      await navigator.share({ files: [b.file], title: 'Mi rango en Trinchera', text: b.text });
    } catch (e) {
      if (e?.name !== 'AbortError') this._saveBrag();
    }
  }

  _saveBrag() {
    if (!this._bragUrl) return;
    const a = el('a', { href: this._bragUrl, download: 'trinchera-rango.png' });
    document.body.append(a);
    a.click();
    a.remove();
  }

  /**
   * Animación del rango: si has subido de división o de liga desde la última
   * vez que lo viste, la insignia estalla en luz; la barra de PL crece desde
   * donde estaba. Se recuerda por cola.
   */
  _rankMotion(r, placing, k) {
    const key = `trinchera.cpVisto.${this.queue}`;
    let seen = null;
    try {
      seen = JSON.parse(localStorage.getItem(key) || 'null');
    } catch {
      seen = null;
    }
    const step = placing ? -1 : k.index * 10 + (5 - k.div);
    const band = document.querySelector('.cp-rango');
    if (seen && seen.t === r.temporada && step > seen.step && !sinMovimiento()) {
      band.classList.remove('ascenso');
      void band.offsetWidth;
      band.classList.add('ascenso');
      this.h.sound?.('nivel');
      clearTimeout(this._ascensoT);
      this._ascensoT = setTimeout(() => band.classList.remove('ascenso'), 2600);
    }
    try {
      localStorage.setItem(key, JSON.stringify({ t: r.temporada, step, pts: r.puntos }));
    } catch {
      /* sin almacenamiento */
    }
  }

  /**
   * Cómo se obtiene el puesto en la cola elegida y, si lo hay, el rango mixto
   * de antes de separar las colas (histórico, DEV07). El texto va en la
   * ficha emergente del «?» de «Buscar partida»; a la vista, solo el histórico.
   */
  _renderHow(r) {
    const online = this.queue === 'sala';
    if (!this._howTip) {
      this._howTip = true;
      attachTip($('cp-info'), () => `<div class="rt-cab"><strong class="rt-nombre" style="color:#ffe08a">Cómo se puntúa</strong><div class="rt-fila"><span>${this.queue === 'sala' ? 'En línea' : 'Contra la IA'}</span><span class="rt-tipo">${esc(seasonName(this._queueRank().temporada))}</span></div></div><p class="rt-desc">${esc($('cp-como').textContent)}</p><p class="rt-linea">${esc(this._queueNote || '')}</p>${this.queue === 'sala' ? `<p class="rt-linea oro">${esc(ONLINE_BETA.texto)}</p>` : ''}`);
    }
    $('cp-como').textContent = online
      ? `En línea: tus puntos salen de quién queda por delante de quién entre las personas de la sala (Elo, con el nivel de cada una) y, un poco, de tu puesto entre todas las naciones. Rendirte, salir o perder la conexión cuenta como retirarte en el puesto en el que vas: quedas por detrás de quien siga en pie. Si se pierde al anfitrión y nadie puede seguir, la partida se anula: no cuenta para nadie. Las ${PLACEMENT_GAMES} primeras partidas de la temporada son de colocación.`
      : `Contra la IA: cuenta tu puesto final entre las ${RANKED_AI.bots + 1} naciones, comparado con lo que se espera de tu nivel frente a esa dificultad (la IA se ajusta a tu liga). Rendirte o salir cuenta como retirarte en el puesto en el que vas. Es el rango de la tabla de la temporada. Las ${PLACEMENT_GAMES} primeras partidas son de colocación.`;
    const h = this.profile.rangoHistorico;
    const box = $('cp-historico');
    box.hidden = !h;
    if (!h) return;
    const placed = !inPlacement(h);
    const k = rankOf(h.puntos);
    box.replaceChildren(
      el('div', { class: 'cp-historico-cab' }, badgeCanvas(h, 28), el('span', {}, el('strong', { text: 'Rango mixto (histórico)' }), el('small', { text: `${placed ? `${k.label} · ${k.pl} PL` : `Colocación ${h.colocacion}/${PLACEMENT_GAMES}`} · ${h.partidas} partidas · ${seasonName(h.temporada)}` }))),
      el('p', { class: 'nota', text: 'Antes, las partidas contra la IA y en línea sumaban al mismo rango. Ahora cada cola tiene el suyo: el mixto se queda aquí tal cual, y las dos colas empezaron sus colocaciones con tu nivel de entonces como punto de partida.' }),
    );
  }

  /** Cambia de cola (DEV07: cada una con su rango). En escuadra solo hay «En línea». */
  _setQueue(v) {
    if (v === 'ia' && this.party) {
      this._flash('En escuadra se juega en línea: sal de la escuadra para jugar contra la IA.');
      v = 'sala';
    }
    this.queue = v;
    for (const b of $('cp-colas').children) b.setAttribute('aria-checked', String(b === $('cp-colas').children[v === 'ia' ? 0 : 1]));
    rodar($('cp-colas'));
    if (this.profile.ajustes.colaClasif !== v) {
      this.profile.ajustes.colaClasif = v;
      this.h.onProfileChange?.(false);
    }
    this._pideRed();
    // Se repinta la página entera con el rango de esa cola (y la placa de la portada)
    this.renderCompetitive();
    this._renderRankPlate();
  }

  /** A Competitivo en la cola `queue` y, si se pide, con una de sus ventanas abierta ('historial'). */
  showRanked(queue, ventana = '') {
    this.go('competitivo', { replace: true, porton: false });
    if (this.queue !== queue && !(queue === 'ia' && this.party)) this._setQueue(queue);
    // La ventana, cuando el historial del navegador ya ha salido de la partida (si no, se cerraba al momento)
    if (ventana) {
      this.afterBack(() => {
        if (!this.menuVisible()) return;
        if (this.view !== 'competitivo') this.go('competitivo', { replace: true, porton: false });
        this._openCp(ventana);
      });
    }
  }

  /** La cola elegida y qué hará «Buscar partida» (solo, en escuadra o buscando). */
  renderQueue() {
    if (!$('cp-buscar')) return;
    const r = this._queueRank();
    const dif = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil', imposible: 'Imposible' }[aiDifficultyFor(r)];
    const btn = $('cp-buscar');
    const sala = this.party?.sala || null;
    const ia = $('cp-colas').children[0];
    if (ia) {
      ia.disabled = !!sala;
      ia.title = sala ? 'En escuadra se juega en línea' : '';
    }
    $('cp-salir-grupo').hidden = !sala;
    // «Jugar con amigos» crea tu escuadra (en línea) y abre la invitación; con escuadra o buscando, sobra
    $('cp-con-amigos').hidden = !!sala || (this.queue === 'sala' && !!this.search);
    btn.hidden = false;
    const setBtn = (text, { primary = true, disabled = false } = {}) => {
      btn.textContent = text;
      btn.disabled = disabled;
      btn.classList.toggle('principal', primary);
      btn.classList.toggle('secundario', !primary);
      btn.classList.toggle('btn-brillo', primary && !disabled);
    };
    const extra = (text) => ($('cp-cola-extra').textContent = text);
    // (quién es persona y quién IA, dicho igual a la vista y en la ficha del «?»)
    const game = queueGame(this.queue, { mapa: mapLabel((this.queue === 'ia' ? RANKED_AI : RANKED_ROOM).mapSize), dificultad: dif });
    this._queueNote = game.larga;
    $('cp-cola-nota').textContent = game.corta;
    const sola = $('cp-sola');
    sola.hidden = true;
    if (this.queue === 'ia') {
      extra(inPlacement(r) ? `Partidas de colocación: ${r.colocacion} de ${PLACEMENT_GAMES}` : 'La IA se ajusta a tu liga.');
      $('cp-buscando').hidden = true;
      setBtn('Buscar partida');
      return;
    }
    const net = this.netKind;
    if (sala) {
      // En escuadra: el líder busca; los demás esperan (y pueden moverse por el menú)
      const st = sala.status();
      const members = this._squadMembers(sala, st);
      const hunt = this._partyHunt(sala);
      $('cp-busca-titulo').textContent = 'Buscando rivales';
      $('cp-buscando').hidden = !hunt;
      if (hunt) {
        this._partyTick();
        // Mientras busca, el recuadro con el reloj ocupa el sitio del botón (no hay nada que pulsar)
        setBtn('Buscando rivales…', { primary: false, disabled: true });
        btn.hidden = true;
        extra('Puedes moverte por el menú: la partida empezará sola.');
      } else if (sala.isHost) {
        setBtn('Buscar partida', { disabled: !!sala.countdown });
        extra(this.party.status || (sala.roomInfo().sinRivales ? NO_RIVALS_TEXT : members.length > 1 ? `Escuadra de ${members.length}: completamos la sala con rivales de rango parecido durante 30 s. Sin rivales no empieza.` : 'Invita con «+» o busca partida tú solo.'));
      } else {
        setBtn('Esperando al líder…', { primary: false, disabled: true });
        extra(this.party.status || (sala.roomInfo().sinRivales ? NO_RIVALS_TEXT : st.host ? 'El líder de la escuadra busca la partida. Mientras, puedes moverte por el menú.' : 'Buscando al líder de la escuadra…'));
      }
      return;
    }
    const searching = !!this.search;
    $('cp-busca-titulo').textContent = 'Buscando partida';
    $('cp-buscando').hidden = !searching;
    if (searching) {
      setBtn('Cancelar búsqueda', { primary: false });
      // Un rato sin nadie más en la cola: se avisa y se OFRECE la cola contra la IA (no se cambia sola)
      const lonely = searchStatus(this.search).sola && !this._solaVista;
      sola.hidden = !lonely;
      extra(lonely ? '' : 'Puedes moverte por el menú mientras buscas: personaliza tu perfil, mira el arsenal…');
    } else if (net === null || net === 'none') {
      setBtn('Buscar partida', { disabled: true });
      extra('Sin conexión con el servidor de salas.');
    } else if (net === 'connecting') {
      setBtn('Buscar partida', { disabled: true });
      extra('Conectando con el servidor de salas…');
    } else {
      setBtn('Buscar partida');
      extra('Rivales de rango parecido; la partida empieza sola.');
    }
  }

  /** «Buscar partida»: en escuadra, la busca el líder; contra la IA, al momento; en línea, la cola. */
  _findMatch() {
    if (this.party) {
      this.h.onPartySearch?.();
      return;
    }
    if (this.queue === 'ia') {
      this.h.onRanked?.('ia');
      return;
    }
    // En línea: la cola de emparejamiento (o cancelarla si ya se está buscando)
    this.h.onFindMatch?.();
  }

  /**
   * Estado de la búsqueda en línea: info = { waited, window, inQueue } o null
   * (sin buscar); `estado` 'encontrada' cuando ya se ha formado la partida.
   */
  setSearch(info, estado = '') {
    this.search = info;
    if (info) {
      const r = this.profile.rangoOnline;
      const lo = rankOf(pointsFromMmr(r.mmr - info.window)).label;
      const hi = rankOf(pointsFromMmr(r.mmr + info.window)).label;
      $('cp-busca-tiempo').textContent = clock(info.waited);
      $('cp-busca-info').textContent = `${lo === hi ? `Rivales de ${lo}` : `Rivales entre ${lo} y ${hi}`} · ${searchStatus(info).gente}`;
    } else this._solaVista = false;
    this._renderPill();
    if (estado === 'encontrada') this._flash('¡Partida encontrada! Entrando en la sala…', true);
    if (this.view === 'competitivo') this.renderQueue();
  }

  /**
   * Aviso flotante por el menú (fuera de Competitivo): buscando partida (con
   * ✕ para cancelar), la escuadra buscando rivales o, sin más, tu escuadra.
   */
  _renderPill() {
    const pill = $('busqueda-pill');
    const sala = this.party?.sala || null;
    const hunt = sala ? this._partyHunt(sala) : null;
    const pub = !this.search && !sala ? this.pubUI?.pill() : null;
    const mode = this.search ? 'buscar' : hunt ? 'rivales' : sala ? 'escuadra' : pub ? 'publica' : '';
    this._pillMode = mode;
    const show = !!mode && this.menuVisible() && this.view !== (mode === 'publica' ? 'jugar' : 'competitivo');
    if (pill.hidden === show) pill.hidden = !show;
    if (!mode) return;
    pill.dataset.modo = mode;
    if (mode === 'publica') {
      if ($('bp-texto').textContent !== pub.texto) $('bp-texto').textContent = pub.texto;
      if ($('bp-tiempo').textContent !== pub.tiempo) $('bp-tiempo').textContent = pub.tiempo;
      $('bp-cancelar').hidden = false;
      $('bp-cancelar').setAttribute('aria-label', 'Salir de la partida pública');
      $('bp-tiempo').hidden = false;
      $('bp-escuadra').hidden = true;
      return;
    }
    $('bp-cancelar').setAttribute('aria-label', 'Cancelar la búsqueda');
    $('bp-texto').textContent = mode === 'buscar' ? 'Buscando partida' : mode === 'rivales' ? 'Buscando rivales' : 'Tu escuadra';
    $('bp-cancelar').hidden = mode !== 'buscar';
    $('bp-tiempo').hidden = mode === 'escuadra';
    const n = sala ? this._squadMembers(sala).length : 0;
    $('bp-escuadra').hidden = !sala;
    $('bp-escuadra').textContent = `${n}/${SQUAD}`;
    if (mode === 'buscar') $('bp-tiempo').textContent = clock(this.search.waited);
    else if (mode === 'rivales') $('bp-tiempo').textContent = clock(Date.now() - hunt.start);
  }

  // ------------------------------------------------ competitivo: escuadra

  /** Los de tu escuadra (al buscar rivales se anota quién iba: los que entren después son rivales). */
  _squadMembers(sala, st = sala.status()) {
    const list = sala.roomInfo().escuadra;
    const squad = list && list.length ? new Set(list) : null;
    return st.players.filter((p) => p.isMe || !squad || squad.has(p.peer));
  }

  /** La escuadra buscando rivales: { start, deadline } (o null). */
  _partyHunt(sala) {
    const info = sala.roomInfo();
    return info.espera > 0 ? { deadline: info.espera, start: info.espera - LOBBY_WAIT_MS } : null;
  }

  /** Reloj de «Buscando rivales» (en la página y en el aviso flotante). */
  _partyTick() {
    const sala = this.party?.sala;
    const hunt = sala ? this._partyHunt(sala) : null;
    if (!hunt) {
      clearInterval(this._partyTimer);
      this._partyTimer = 0;
      return;
    }
    const st = sala.status();
    const left = Math.max(0, Math.ceil((hunt.deadline - Date.now()) / 1000));
    $('cp-busca-tiempo').textContent = clock(Date.now() - hunt.start);
    $('cp-busca-info').textContent = `Escuadra de ${this._squadMembers(sala, st).length} · ${st.total}/${st.seats} en la sala · ${left > 0 ? `empieza en ${left} s` : 'empezando…'}`;
    this._renderPill();
  }

  /**
   * Tu escuadra (la sala clasificatoria en grupo, en la propia página): la
   * pinta main cada vez que cambia la sala; `sala` null = sin escuadra.
   */
  renderParty(sala, kind = this.netKind, status = '') {
    const had = !!this.party;
    this.party = sala ? { sala, kind, status } : null;
    if (sala && this.queue !== 'sala') {
      this.queue = 'sala';
      for (const b of $('cp-colas').children) b.setAttribute('aria-checked', String(b === $('cp-colas').children[1]));
      rodar($('cp-colas'));
      if (this.view === 'competitivo') this.renderCompetitive();
    }
    if (!sala) {
      $('cp-invitar').hidden = true;
      this._inviteWanted = false;
    }
    clearInterval(this._partyTimer);
    this._partyTimer = sala && this._partyHunt(sala) ? setInterval(() => this._partyTick(), 500) : 0;
    if (this.view === 'competitivo') {
      this._renderSquad();
      this.renderQueue();
      if (!$('cp-invitar').hidden) this._renderInvite();
    }
    this._renderPill();
    if (had && !sala && this.view === 'competitivo') this.renderCompetitive();
  }

  /** De la ficha de invitación (pantalla de la sala) a tu escuadra en Competitivo. */
  enterParty() {
    const fromLayer = !$('sala').hidden;
    if (fromLayer) {
      $('sala').hidden = true;
      this.closeLayer('sala');
    }
    if ($('inicio').hidden) this.show();
    if (this.view === 'competitivo') return;
    if (fromLayer) {
      this.setView('competitivo');
      this.returnTo('competitivo');
    } else this.go('competitivo');
  }

  /** Los huecos de la escuadra: tus amigos a los lados (con su estandarte e insignia) y «+» en los libres. */
  _renderSquad() {
    if (!$('cp-huecos-izq')) return;
    const sala = this.party?.sala || null;
    const st = sala ? sala.status() : null;
    const others = sala ? this._squadMembers(sala, st).filter((p) => !p.isMe) : [];
    const claims = sala && sala.rankClaims ? sala.rankClaims() : new Map();
    const hunt = sala ? this._partyHunt(sala) : null;
    const net = this.netKind;
    const netOk = net === 'claude' || net === 'mqtt' || net === 'local' || net === 'reposo' || net === undefined; // (en reposo, invitar conecta)
    $('cp-lider').hidden = !(sala && sala.isHost && others.length);
    // Los huecos se ven en las dos colas: desde la de la IA, invitar pasa a la de en línea (la escuadra juega en línea)
    $('cp-huecos-izq').closest('.cp-escuadra')?.classList.toggle('sin-escuadra', !others.length);
    const key = JSON.stringify([!!sala, !!hunt, netOk, net, others.map((p) => [p.peer, p.name, p.stale, p.host, p.level, p.banner, p.frame, p.title, p.nameColor, claims.get(p.peer)?.puntos ?? null])]);
    if (key === this._squadKey) return;
    this._squadKey = key;
    const seen = this._squadPeers;
    this._squadPeers = new Set(others.map((p) => p.peer));
    const cards = others.map((p) => {
      const claim = claims.get(p.peer);
      const pts = claim && Number.isFinite(claim.puntos) ? claim.puntos : null;
      return memberCard(p, { points: pts, leader: !!p.host, fresh: !!seen && !seen.has(p.peer), onOpen: () => this.openPlayerCard({ ...p, rank: pts != null ? rankOf(pts).label : '' }, 'sala') });
    });
    const hint = !netOk ? (net === 'connecting' ? 'Conectando…' : 'Sin conexión') : hunt ? 'Buscando rivales' : '';
    for (let i = cards.length; i < SQUAD - 1; i++) cards.push(emptySlot({ onInvite: () => this._openInvite(), disabled: !!hint, hint }));
    // Los dos primeros, a tu izquierda (el primero, a tu lado); el resto, a tu derecha
    $('cp-huecos-izq').replaceChildren(...cards.slice(0, 2).reverse());
    $('cp-huecos-der').replaceChildren(...cards.slice(2));
    if (seen && others.some((p) => !seen.has(p.peer))) this.h.sound?.('listo');
  }

  /** «+»: abre la ventana de invitar (y, si aún no hay escuadra, la crea en línea). */
  _openInvite() {
    if (!this.party) {
      if (this.queue !== 'sala') this._setQueue('sala');
      this.h.onPartyCreate?.();
    }
    $('cp-invitar').hidden = false;
    this._inviteAt = 0;
    this._renderInvite();
  }

  _closeInvite() {
    $('cp-invitar').hidden = true;
  }

  /** Ventana de invitar: código y enlace (sirve sin cuenta) y tus amigos en línea (con cuenta). */
  _renderInvite() {
    const sala = this.party?.sala || null;
    const kind = this.party?.kind || this.netKind;
    $('cp-invitar-codigo').textContent = sala ? sala.code.toUpperCase() : '·····';
    const copy = $('cp-invitar-copiar');
    copy.disabled = !sala;
    if (!this._copyPartyT) copy.textContent = kind === 'mqtt' ? 'Copiar enlace' : 'Copiar código';
    $('cp-invitar-nota').textContent = !sala
      ? 'Preparando tu escuadra…'
      : kind === 'local'
        ? 'Prueba entre pestañas: abre otra pestaña de este navegador y entra con el código en Multijugador.'
        : kind === 'claude'
          ? 'Pásale el código: lo escribe en Multijugador → Unirse y entra en tu escuadra.'
          : 'Envíale el enlace: al abrirlo entra en tu escuadra, aunque no tenga cuenta.';
    const friends = $('cp-invitar-amigos');
    if (!sala) friends.replaceChildren();
    else if (!this._inviteAt || performance.now() - this._inviteAt > 10000) {
      this._inviteAt = performance.now();
      this.h.onInvitePicker?.(friends);
    }
  }

  /** Enlace o código de la escuadra copiado (o, si falla, a la vista para copiarlo a mano). */
  partyCopied(ok, text = '') {
    const b = $('cp-invitar-copiar');
    if (ok) {
      b.textContent = '¡Copiado!';
      clearTimeout(this._copyPartyT);
      this._copyPartyT = setTimeout(() => {
        this._copyPartyT = 0;
        this._renderInvite();
      }, 1800);
      return;
    }
    $('cp-invitar-nota').textContent = `Cópialo a mano: ${text}`;
  }

  /** Escalera de las nueve ligas: las superadas iluminadas, la tuya destacada y la mejor de la temporada marcada. */
  _renderLeagues(r) {
    const placing = inPlacement(r);
    const cur = placing ? -1 : rankOf(r.puntos).index;
    const best = r.partidas ? rankOf(Math.max(r.mejor, r.puntos)).index : -1;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    $('cp-ligas').replaceChildren(
      ...LEAGUES.map((L, i) => {
        const c = document.createElement('canvas');
        c.width = c.height = Math.round(58 * dpr);
        c.setAttribute('aria-hidden', 'true');
        paintBadgeIn(c, L, 0);
        const state = i === cur ? 'actual' : i < cur ? 'superada' : 'pendiente';
        const li = el('li', { class: `cp-liga-item ${state}${i === best && !placing ? ' mejor' : ''}`, style: `--liga: ${L.color.join(', ')}`, tabindex: '0' },
          i === cur ? el('span', { class: 'cp-tu', text: 'TÚ' }) : null,
          c,
          el('strong', { text: L.name }));
        attachTip(li, () => `<div class="rt-cab"><strong class="rt-nombre" style="color:rgb(${L.color.join(',')})">${esc(L.name)}</strong><div class="rt-fila"><span>${L.apex ? 'Liga más alta' : 'Divisiones IV → I'}</span><span class="rt-tipo">desde ${formatNumber(L.base)} puntos</span></div></div><p class="rt-linea ${state === 'superada' ? 'bien' : state === 'actual' ? 'oro' : ''}">${state === 'actual' ? 'Estás aquí' : state === 'superada' ? 'Superada' : 'Por alcanzar'}${i === best && !placing ? ' · tu mejor de la temporada' : ''}</p>`);
        return li;
      }),
    );
  }

  /** Cifras de la temporada y la gráfica de tus PL. */
  _renderSeasonStats(r) {
    // Solo las de esta cola y temporada: ni las del rango mixto de antes ni las anuladas (DEV07)
    const hist = (r.historial || []).filter((h) => !h.previa && !h.anulada);
    const games = hist.filter((h) => !h.abandono && h.de > 0);
    const avg = games.length ? games.reduce((a, h) => a + h.puesto, 0) / games.length : 0;
    const { n: streak, sign } = rankedStreak(hist);
    const pct = r.partidas ? Math.round((r.victorias / r.partidas) * 100) : 0;
    const ring = el('span', { class: 'cp-anillo', style: `--p: ${pct / 100}`, 'aria-hidden': 'true' }, el('span', { text: `${pct}%` }));
    const card = (label, value, extra = null) => el('div', { class: 'cp-cifra' }, extra, el('strong', { text: value }), el('small', { text: label }));
    $('cp-stats').replaceChildren(
      card(`victorias de ${r.partidas}`, String(r.victorias), ring),
      card('Puesto medio', avg ? avg.toFixed(1).replace('.', ',') : '—'),
      card('Racha', streak ? `${streak} ${sign > 0 ? (streak === 1 ? 'buena' : 'buenas') : streak === 1 ? 'mala' : 'malas'}` : '—'),
      card('Mejor rango', r.partidas ? rankOf(Math.max(r.mejor, r.puntos)).label : '—'),
    );
    // Gráfica: tus puntos tras cada partida (de la más antigua a la última)
    const pts = hist.slice(0, 20).map((h) => h.puntos).reverse();
    $('cp-grafica').replaceChildren(...(pts.length >= 2 ? plChart(pts, 'ventana') : [el('p', { class: 'nota', text: 'Juega un par de clasificatorias para ver cómo evolucionan tus puntos.' })]));
  }

  /**
   * La ventana del historial: las clasificatorias de UNA cola (la de la
   * página al abrirla; se cambia con su selector, sin cambiar la de la
   * página), filtradas por temporada y por resultado. Con la temporada de
   * ahora, sus cifras y la curva de tus puntos; con una anterior, cómo acabó.
   */
  _renderHistoryWindow() {
    const H = this._hist;
    const r = H.cola === 'sala' ? this.profile.rangoOnline : this.profile.rango;
    if (!r || !$('cp-hist-colas')) return;
    const seasons = historySeasons(r);
    if (!seasons.some((s) => s.id === H.temporada)) H.temporada = r.temporada;
    // Los tres selectores, al día
    [...$('cp-hist-colas').children].forEach((b, i) => b.setAttribute('aria-checked', String((i === 1) === (H.cola === 'sala'))));
    rodar($('cp-hist-colas'));
    [...$('cp-hist-res').children].forEach((b, i) => b.setAttribute('aria-checked', String(HISTORY_RESULTS[i].id === H.resultado)));
    rodar($('cp-hist-res'));
    const sel = $('cp-hist-temporada');
    sel.replaceChildren(...seasons.map((s) => el('option', { value: s.id, text: `${s.label} (${s.n})` })));
    sel.value = H.temporada;
    sel.disabled = seasons.length < 2;
    // Arriba: las cifras de la temporada de ahora o el resumen de la elegida
    const current = H.temporada === r.temporada;
    $('cp-stats').hidden = H.temporada === 'todas';
    $('cp-grafica').hidden = !current;
    if (current) this._renderSeasonStats(r);
    else if (H.temporada !== 'todas') {
      const a = (r.anteriores || []).find((x) => x.temporada === H.temporada);
      const card = (label, value) => el('div', { class: 'cp-cifra' }, el('strong', { text: value }), el('small', { text: label }));
      $('cp-stats').replaceChildren(
        card('Acabaste en', a ? (a.sinLiga ? 'Sin clasificar' : rankOf(a.puntos).label) : '—'),
        card('Mejor liga', a ? a.liga : '—'),
        card('Partidas guardadas', String(seasons.find((s) => s.id === H.temporada)?.n || 0)),
      );
    }
    // La lista
    const all = filterHistory(r, { temporada: H.temporada, resultado: H.resultado });
    const shown = all.slice(0, H.n);
    const list = $('cp-historial');
    const filtered = H.resultado !== 'todas';
    $('cp-hist-cuenta').textContent = all.length ? `${all.length} partida${all.length === 1 ? '' : 's'}${shown.length < all.length ? ` · se ven las ${shown.length} últimas` : ''}` : '';
    $('cp-hist-mas').hidden = shown.length >= all.length;
    if (!all.length) {
      const cola = queueLabel(H.cola);
      list.replaceChildren(el('li', { class: 'cp-vacio' }, filtered
        ? emptyState('🔎', 'Ninguna partida con ese filtro', 'Prueba con «Todas» o con otra temporada.')
        : emptyState('⚔', current ? `Aún no hay clasificatorias ${cola} esta temporada` : `No hay clasificatorias ${cola} guardadas de esa temporada`, 'Tus partidas aparecen aquí con el puesto y los puntos que ganes o pierdas.')));
      return;
    }
    list.replaceChildren(
      ...shown.map((h) => {
        const row = historyRow(h);
        // Debajo del título: tu puesto entre los jugadores (en línea), lo que duró y hasta dónde llegaste
        const sub = [...row.puestos.filter((t) => /jugadores/.test(t)), ...row.datos, ...(H.temporada === 'todas' ? [seasonName(h.temporada).split(' · ')[0]] : [])].join(' · ') || row.cola;
        const li = el('li', { class: `cp-partida ${row.clase} ${row.estado}`, tabindex: '0' },
          el('span', { class: 'cp-res' }, el('strong', { text: row.titulo }), el('small', { text: sub }),
            // (en línea: si el servidor ya la tiene confirmada)
            row.validez ? el('small', { class: `cp-val ${row.validez.clase}`, text: row.validez.texto }) : null),
          el('span', { class: 'cp-tras' }, badgeCanvas(h.puntos, 18)),
          el('span', { class: 'cp-delta', text: row.delta }),
          el('small', { class: 'cp-cuando', text: haceTiempo(h.fecha) }));
        attachTip(li, () => {
          const line = (t, cls = '') => `<p class="rt-linea ${cls}">${esc(t)}</p>`;
          return `<div class="rt-cab"><strong class="rt-nombre" style="color:#fff">${esc(row.titulo)}</strong><div class="rt-fila"><span>${esc(rankOf(h.puntos).label)}</span><span class="rt-tipo">${esc(row.delta)}</span></div></div>`
            + line(row.cola)
            + (row.puestos.length ? line(`${row.puestos.join(' · ')}${row.retirada ? ' · te retiraste' : ''}`) : '')
            + (row.datos.length ? line(row.datos.join(' · ')) : '')
            + row.lineas.map((l) => line(`${l.label}: ${l.texto} PL`, l.pl > 0 ? 'bien' : l.pl < 0 ? 'mal' : '')).join('')
            + (row.motivo ? line(`Motivo: ${row.motivo}`) : '')
            + (row.validez ? line(`${row.validez.texto}. ${row.validez.titulo}`, row.validez.clase === 'valida' ? 'bien' : row.validez.clase === 'disputa' ? 'mal' : '') : '')
            + line(`${seasonName(h.temporada).split(' · ')[0]} · ${new Date(h.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`)
            + line(`${row.regla}${row.id ? ` · partida ${row.id}` : ''}`);
        });
        return li;
      }),
    );
  }

  /**
   * Los mejores de la temporada EN LA COLA ELEGIDA: los cinco primeros y, si
   * vas más abajo, tu fila. Cada cola, su tabla (DEV07): la de la IA es la
   * que sube cada navegador; la de en línea, la oficial del servidor, con las
   * partidas que confirma otro participante (C5). Nunca una en lugar de la otra.
   */
  _renderTop(r) {
    const box = $('cp-top');
    const L = this._ladderOf(this.queue);
    const board = queueBoard(this.queue);
    // (el título dice de qué cola es la tabla; en dos líneas, para que quepa entero en el móvil)
    $('cp-top-tit').replaceChildren(board.titulo, el('small', { text: board.subtitulo }));
    const ver = $('cp-top-ver');
    if (ver) ver.hidden = !board.publicada;
    if (!board.publicada) {
      box.replaceChildren(emptyState(board.vacio.icono, board.vacio.titulo, board.vacio.texto));
      return;
    }
    const rows = boardRows(L, this.queue, r.temporada);
    if (!rows.length) {
      // (la de en línea dice lo suyo: sin servidor en este sitio, o sin partidas confirmadas aún)
      const say = this.queue === 'sala' ? (L.available ? board.vacio : board.fuera) : null;
      box.replaceChildren(say
        ? emptyState(say.icono, say.titulo, say.texto)
        : emptyState('🏅', L.available ? 'Nadie tiene rango todavía esta temporada' : 'La tabla de la temporada aún no está disponible', L.available ? 'Juega una clasificatoria para estrenarla.' : L.error || 'Tu rango se guarda y sube a la tabla en cuanto haya conexión.'));
      return;
    }
    box.replaceChildren(
      el('ol', { class: 'cp-mejores' },
        ...rows.map(([row, i]) => {
          // (liga, división y PL de esa división: lo mismo que dice la tabla completa)
          const cell = rankCell(row.puntos);
          return el('li', { class: `${row.id === L.myId ? 'yo' : ''}${i < 3 ? ` top${i + 1}` : ''}` },
            el('span', { class: 'cp-puesto', text: String(i + 1) }),
            el('button', { type: 'button', class: 'celda-nacion celda-boton', title: 'Ver su ficha', onclick: () => this.openPlayerCard(row, 'rango') }, emblemCanvas(row.emblema, 26), el('strong', { text: row.nombre })),
            el('span', { class: 'celda-rango', title: cell.texto }, badgeCanvas(row.puntos, 20), el('span', { class: 'cp-top-rango' }, el('span', { class: 'cp-top-liga', text: cell.liga }), el('span', { class: 'num', text: `${cell.pl} PL` }))));
        })),
    );
  }

  /** Recompensas por la mejor liga de la temporada y temporadas anteriores. */
  _renderRewards(r) {
    // (en colocación aún no hay liga: no se marca ninguna ni se promete su premio)
    const rw = rewardStatus(r);
    const best = rw.best;
    $('cp-rec-nota').textContent = rw.nota;
    $('cp-recompensas').replaceChildren(
      ...LEAGUES.map((L, i) => el('li', { class: `cp-premio${i === best ? ' actual' : i < best ? ' conseguida' : ''}`, style: `--liga: ${L.color.join(', ')}` },
        el('strong', { text: L.name }),
        el('span', { text: `🪙 ${formatNumber(seasonReward(L.base).coins)}` }))),
    );
    const prev = r.anteriores || [];
    $('cp-anteriores').replaceChildren(
      ...(prev.length
        ? [el('h3', { text: 'Temporadas anteriores' }), el('ul', {}, ...prev.slice(0, 6).map((a) => el('li', {}, badgeCanvas(a.sinLiga ? { puntos: 0, colocacion: 0 } : (a.mejor ?? a.puntos ?? 0), 20), el('span', { text: seasonName(a.temporada) }), el('strong', { text: a.liga || rankOf(a.mejor ?? a.puntos ?? 0).label }))))]
        : []),
    );
  }

  /**
   * Reto diario en la portada: si ya lo has jugado hoy y los días seguidos
   * que llevas (la marca del botón; el reto en sí lo abre src/main.js).
   */
  setDaily({ done = false, streak = 0, summary = '' } = {}) {
    const b = $('btn-diario');
    const mark = $('bd-marca');
    b.classList.toggle('hecho', done);
    mark.textContent = streak > 1 ? `🔥 ${streak}` : done ? '✓' : '';
    mark.hidden = !mark.textContent;
    b.title = `${summary ? `Hoy: ${summary}. ` : ''}La misma partida para todos, una al día${done ? ' (ya la has jugado hoy: puedes mejorar tu marca)' : ''}${streak > 1 ? ` · ${streak} días seguidos` : ''}`;
  }

  /** Clasificación global de rangos: { available, rows, error, myId, source }. */
  setLadder(state) {
    this.ladder = { ...this.ladder, ...state };
    if (this.view === 'clasificacion' && this.table === 'rangos') this.renderTable();
    if (this.view === 'competitivo') this._renderTop(this._queueRank());
  }

  /**
   * La tabla oficial en línea: { available, rows, myId, oficial } (`oficial`:
   * tu fila en el servidor, con solo las partidas confirmadas). Se repinta
   * donde se esté viendo, y el historial (el estado de cada partida).
   */
  setLadderOnline(state) {
    this.ladderOnline = { ...this.ladderOnline, ...state };
    if (this.view === 'clasificacion' && this.table === 'rangos' && this.rankQueue === 'sala') this.renderTable();
    if (this.view === 'competitivo' && this.queue === 'sala') this._renderTop(this._queueRank());
    if (this._hist && this._hist.cola === 'sala' && $('cp-historial')?.closest('[data-vn]') && !$('cp-historial').closest('[data-vn]').hidden) this._renderHistoryWindow();
  }

  /** La tabla de una cola: la de la IA o la oficial en línea. */
  _ladderOf(queue) {
    return queue === 'sala' ? this.ladderOnline : this.ladder;
  }

  /**
   * La tabla de rangos completa de UNA cola (su selector, arriba): tu rango
   * en esa cola con tu puesto en la tabla, la temporada, un buscador por
   * nombre y las filas. La de en línea es la oficial del servidor: cuentan
   * las partidas que confirma otro participante, así que tu fila puede ir
   * por detrás de tu rango (y se dice). Nunca se enseña una en lugar de la otra.
   */
  _ranksTable() {
    const cola = this.rankQueue === 'sala' ? 'sala' : 'ia';
    const r = cola === 'sala' ? this.profile.rangoOnline : this.profile.rango;
    const L = this._ladderOf(cola);
    const board = queueBoard(cola);
    const view = ladderView(L, { cola, temporada: r.temporada, busca: this._rankSearch });
    const placing = inPlacement(r);
    const k = rankOf(r.puntos);
    const days = Math.max(0, Math.ceil((seasonEnd(r.temporada) - Date.now()) / 86400000));
    const pos = cola === 'sala' ? onlinePosition(view, L.oficial) : ownPosition(view, r);
    // (en línea: tu fila oficial, si no coincide con tu rango de este dispositivo)
    const official = cola === 'sala' && view.estado !== 'no-disponible' ? officialLine(L.oficial, r) : '';
    const selector = el('div', { class: 'segmentos tabla-colas', id: 'tabla-colas', role: 'radiogroup', 'aria-label': 'Cola de la tabla' });
    segmented(selector, [['ia', 'Contra la IA'], ['sala', 'En línea']], cola, (v) => {
      this.rankQueue = v;
      this._rankSearch = '';
      this.renderTable();
      $('tabla-colas')?.querySelector('[aria-checked="true"]')?.focus();
    });
    selector.children[1].append(el('span', { class: 'cp-beta', text: ONLINE_BETA.etiqueta }));
    const me = el('div', { class: 'rango-yo' },
      badgeCanvas(r, 56),
      el('div', { class: 'ry-textos' },
        el('small', { text: `${seasonName(r.temporada)} · cola ${queueLabel(cola, { beta: true })}` }),
        el('strong', { text: placing ? `Colocación ${r.colocacion}/${PLACEMENT_GAMES}` : k.label, style: placing ? '' : `color: rgb(${k.league.color.join(',')})` }),
        el('span', { text: placing ? 'Juega las partidas de colocación para tener liga.' : `${k.pl} PL · ${r.victorias} victorias en ${r.partidas} partidas · mejor: ${rankOf(Math.max(r.mejor, r.puntos)).label}` }),
        pos ? el('span', { class: 'ry-puesto', id: 'tabla-mi-puesto', text: pos }) : null,
        official ? el('span', { class: 'ry-oficial', id: 'tabla-oficial', text: official, title: 'En la tabla en línea solo cuentan las partidas que confirma otro participante.' }) : null),
      el('button', { type: 'button', class: 'principal', onclick: () => {
        this.go('competitivo');
        if (this.queue !== cola && !(cola === 'ia' && this.party)) this._setQueue(cola);
      }, text: 'Buscar partida' }));
    const out = [selector, me];
    if (view.estado === 'no-publicada') {
      out.push(emptyState(view.vacio.icono, view.vacio.titulo, view.vacio.texto));
      return out;
    }
    if (view.estado === 'no-disponible') {
      out.push(board.fuera
        ? emptyState(board.fuera.icono, board.fuera.titulo, board.fuera.texto)
        : emptyState('🏅', 'La tabla de rangos global estará disponible pronto', L.error || 'Tu rango se guarda en este navegador y sube a la tabla cuando haya conexión.'));
      return out;
    }
    if (view.estado === 'vacia') {
      out.push(cola === 'sala'
        ? emptyState(board.vacio.icono, board.vacio.titulo, board.vacio.texto)
        : emptyState('🏅', 'Nadie tiene rango todavía esta temporada', 'Juega una clasificatoria para estrenar la tabla.'));
      return out;
    }
    // Buscador y «Ir a mi fila»: buscar no cambia el puesto de nadie
    const body = el('tbody');
    const count = el('p', { class: 'tabla-cuenta', role: 'status' });
    const fill = () => {
      const v = ladderView(L, { cola, temporada: r.temporada, busca: this._rankSearch });
      body.replaceChildren(
        ...v.filas.map(({ row, puesto }) => {
          const rk = rankOf(row.puntos);
          return el('tr', { class: row.id === L.myId ? 'yo' : '' },
            el('td', { class: 'num', text: String(puesto) }),
            el('td', {}, el('button', { type: 'button', class: 'celda-nacion celda-boton', title: 'Ver su ficha', onclick: () => this.openPlayerCard(row, 'rango') }, emblemCanvas(row.emblema, 22), el('span', {}, el('strong', { text: row.nombre }), row.titulo ? el('small', { text: row.titulo }) : null))),
            el('td', {}, el('span', { class: 'celda-rango' }, badgeCanvas(row.puntos, 18), el('span', { text: rk.label, style: `color: rgb(${rk.league.color.join(',')})` }))),
            el('td', { class: 'num', text: String(rk.pl) }),
            el('td', { class: 'num col-partidas', text: String(row.partidas) }));
        }),
      );
      count.textContent = v.busca
        ? (v.filas.length ? `${v.filas.length} de ${v.total} naciones` : 'Ninguna nación con ese nombre en la tabla.')
        : `${v.total} ${v.total === 1 ? 'nación' : 'naciones'} con rango · acaba en ${days} día${days === 1 ? '' : 's'}${cola === 'sala' ? ' · solo partidas confirmadas' : ''}`;
    };
    const input = el('input', { type: 'search', id: 'tabla-buscar', class: 'tabla-buscar', placeholder: 'Buscar nación…', 'aria-label': 'Buscar una nación en la tabla', value: this._rankSearch, maxlength: 18, autocomplete: 'off', spellcheck: 'false' });
    input.addEventListener('input', () => {
      this._rankSearch = input.value;
      fill();
    });
    const mine = view.mio
      ? el('button', { type: 'button', class: 'btn-sec tabla-ir', text: 'Ir a mi fila', onclick: () => {
          if (this._rankSearch) {
            this._rankSearch = '';
            input.value = '';
            fill();
          }
          body.querySelector('tr.yo')?.scrollIntoView({ block: 'center', behavior: sinMovimiento() ? 'auto' : 'smooth' });
        } })
      : null;
    out.push(el('div', { class: 'tabla-herr' }, input, mine));
    const table = el('table', { class: 'tabla tabla-rangos' });
    table.append(el('thead', {}, el('tr', {},
      el('th', { text: '#' }),
      el('th', { text: 'Nación' }),
      el('th', { text: 'Rango' }),
      el('th', { class: 'num', title: 'Puntos de liga dentro de su división (de 0 a 100)' }, 'PL', el('small', { text: ' de división' })),
      el('th', { class: 'num col-partidas', title: 'Partidas jugadas' }, el('span', { class: 'th-largo', text: 'Partidas' }), el('abbr', { class: 'th-corto', title: 'Partidas jugadas', text: 'PJ' })))));
    fill();
    table.append(body);
    // (en el móvil las cabeceras van abreviadas: se dice debajo qué es cada una)
    out.push(count, table, el('p', { class: 'tabla-leyenda' }, el('span', { text: 'PL: puntos de liga dentro de su división' }), el('span', { class: 'col-partidas', text: ' · PJ: partidas jugadas' })));
    if (L.source) out.push(el('p', { class: 'nota', text: L.source }));
    return out;
  }

  // ------------------------------------------------------------- cabecera

  renderChip() {
    const p = this.profile;
    const c = $('chip-emblema');
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    drawEmblemFramed(ctx, p.emblema, p.marco, c.width / 2, c.height / 2, c.width);
    $('chip-perfil').className = `chip-perfil ${estClass(p.estandarte)}${this.view === 'perfil' ? ' activo' : ''}`;
    $('chip-nombre').style.color = nameColorOf(p);
    const info = levelInfo(p.xp);
    $('chip-nombre').textContent = p.nombre || 'Sin nombre';
    const title = titleName(p);
    $('chip-nivel').textContent = `Nivel ${info.level}${title ? ` · ${title}` : ''}`;
    $('chip-xp').style.width = `${Math.round(info.progress * 100)}%`;
    contar($('chip-xp-txt'), p.xp, { formato: (n) => `${formatNumber(Math.round(n))} / ${formatNumber(info.next)} XP` });
    const total = ACHIEVEMENTS.filter((a) => hasAchievement(p, a.id)).length;
    $('cuenta-logros').textContent = `${total}/${ACHIEVEMENTS.length}`;
    const coins = (n) => `🪙 ${formatNumber(Math.round(n))}`;
    const before = $('chip-monedas')._cifra;
    const saldo = monedasDe(p);
    contar($('chip-monedas'), saldo, { formato: coins });
    if (before != null && saldo > before && !sinMovimiento()) {
      $('chip-monedas').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
    }
    contar($('bolsa-monedas'), saldo, { formato: coins });
    // Insignia del rango junto al emblema
    const chipRank = $('chip-rango');
    if (chipRank) {
      const r = p.rango;
      const show = r && (r.partidas > 0 || r.colocacion > 0);
      chipRank.hidden = !show;
      if (show) {
        let c = chipRank.querySelector('canvas');
        if (!c) {
          c = badgeCanvas(r, 18);
          chipRank.replaceChildren(c);
        } else paintBadge(c, r);
        chipRank.title = rankText(r);
      }
    }
  }

  // ---------------------------------------------------------------- tienda

  /** Estado de un objeto del catálogo: libre, bloqueado o a la venta (y si llega el dinero). */
  _shop(item) {
    const p = this.profile;
    const ok = isUnlocked(p, item);
    if (ok) return { ok, cls: '', disabled: false, label: item.name, title: item.name };
    if (soloCofre(item)) return { ok, cls: ' bloqueada cofre', disabled: false, label: '🎁 Solo en cofres', title: `${item.name}: solo sale en cofres` };
    if (!precioDe(item)) return { ok, cls: ' bloqueada', disabled: true, label: `🔒 ${unlockText(item)}`, title: `${item.name}: ${unlockText(item)}` };
    const v = ventaDe(item);
    if (!v) return { ok, cls: ' bloqueada otro-dia', disabled: false, label: '📅 Otro día', title: `${item.name}: hoy no está en la tienda (cambia cada día)` };
    const price = v.precio;
    const afford = monedasDe(p) >= price;
    return {
      ok,
      cls: ` bloqueada en-venta${afford ? '' : ' cara'}`,
      disabled: false,
      label: `🪙 ${formatNumber(price)}`,
      title: afford ? `${item.name}: cómpralo por ${formatNumber(price)} monedas` : `${item.name}: te faltan ${formatNumber(price - monedasDe(p))} monedas`,
    };
  }

  /** Clic en un objeto: si es tuyo, se equipa; si está a la venta, se abre la ficha de compra. */
  _pick(item, equip) {
    const p = this.profile;
    if (!isUnlocked(p, item)) {
      if (!precioDe(item)) {
        // Bloqueado: dice cómo se consigue (nivel, gesta o cofres)
        this.h.sound?.('bloqueado');
        this._flash(soloCofre(item) ? `🎁 «${item.name}» no se vende: sale en ${cofresTexto(rarityOf(item).id)}.` : `🔒 «${item.name}»: ${unlockText(item)}.`);
        return;
      }
      if (!ventaDe(item)) {
        this.h.sound?.('bloqueado');
        this._flash(`📅 «${item.name}» hoy no está en la tienda: la tienda cambia cada día. Mira lo de hoy en la Tienda.`);
        return;
      }
      this._buying = { item, equip };
      this._openBuy(item);
      return;
    }
    if (item.cat === 'emoji') {
      // Los emojis no se equipan: todos los tuyos salen en el panel de la partida
      const btn = document.querySelector(`#sel-emojis [data-k="${itemKey(item)}"]`);
      btn?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
      return;
    }
    equip();
    this.h.sound?.('equipar');
    this._profileChanged();
    this.renderAchievements();
  }

  /** Ficha de compra: muestra del objeto, precio y «Comprar» (o cuánto falta). */
  _openBuy(item) {
    const p = this.profile;
    const v = ventaDe(item);
    const price = v ? v.precio : precioDe(item);
    const have = monedasDe(p);
    const afford = have >= price;
    $('dc-titulo').textContent = item.name;
    $('dc-muestra').replaceChildren(this._itemPreview(item));
    $('dc-texto').replaceChildren(
      el('span', { class: 'compra-precio', text: `🪙 ${formatNumber(price)}${v && v.oferta ? ` · oferta de hoy (−${v.oferta.descuento} %)` : ''}` }),
      el('small', { text: afford ? `Tienes 🪙 ${formatNumber(have)}; te quedarán ${formatNumber(have - price)}.` : `Tienes 🪙 ${formatNumber(have)}: te faltan ${formatNumber(price - have)}. Gánalas con partidas, misiones, gestas y cofres en Progreso.` }),
    );
    const buy = $('dc-comprar');
    buy.disabled = !afford;
    buy.textContent = afford ? `Comprar por 🪙 ${formatNumber(price)}` : 'Monedas insuficientes';
    abrirDialogo($('dialogo-compra'), { foco: afford ? '#dc-comprar' : '[data-cerrar]' });
  }

  async _confirmBuy() {
    const b = this._buying;
    if (!b) return;
    const p = this.profile;
    const btn = $('dc-comprar');
    btn.disabled = true;
    const r = await comprarEco(p, itemKey(b.item));
    if (!r.ok) {
      btn.disabled = false;
      this.h.sound?.('bloqueado');
      this._flash(r.motivo);
      return;
    }
    this._buying = null;
    cerrarDialogo($('dialogo-compra'));
    this._flash(`¡Comprado! «${b.item.name}» ya es tuyo.`, true);
    this.h.sound?.('compra');
    this._grantCollector();
    b.equip();
    this._profileChanged();
    this.renderAchievements();
  }

  /** Gesta «Coleccionista» al tener 5 objetos comprados (se recoge en Progreso). */
  _grantCollector() {
    const p = this.profile;
    if (Object.keys(p.comprados).length < 5) return;
    const a = grantAchievement(p, 'coleccionista');
    if (a) this._flash(`¡Gesta: ${a.name}! Recógela en Progreso.`, true);
  }

  /** Muestra pequeña de un objeto de la tienda (para la ficha de compra). */
  _itemPreview(item) {
    const p = this.profile;
    // Lo que se ve en el mapa, como se verá en la partida: tu territorio en miniatura con eso puesto
    // (los barcos navegan y, si es una bomba, sale una cada poco)
    const campo = { edificios: 'skinEdificios', barcos: 'skinBarcos', bombas: 'skinBombas', patron: 'patron' }[item.cat];
    if (campo) {
      const c = el('canvas', { class: 'compra-mapa', 'aria-hidden': 'true' });
      const prev = new TerritoryPreview(c, { labels: true, focus: item.cat });
      requestAnimationFrame(() => prev.set({ color: p.color, patron: p.patron, nombre: p.nombre || 'Mi nación', nameColor: nameColorOf(p), skinEdificios: p.skinEdificios, skinBarcos: p.skinBarcos, skinBombas: p.skinBombas, [campo]: item.id }));
      return el('span', { class: 'compra-mapa-caja', style: `--rar:${rarityOf(item).color}` }, c);
    }
    // El estandarte, como tu tarjeta: tu escudo y tu nombre encima de la escena
    if (item.cat === 'estandarte') return el('div', { class: `${estClass(item.id)} compra-estandarte` }, emblemCanvas(p.emblema, 72), el('span', { class: 'est-nombre', style: `color:${nameColorOf(p)}`, text: p.nombre || 'Mi nación' }));
    if (item.cat === 'color') return el('span', { class: 'compra-nombre', style: `color:${item.color || nameColorOf(p)}`, text: p.nombre || 'Mi nación' });
    if (item.cat === 'titulo') return el('span', { class: 'compra-titulo-txt' }, el('strong', { text: p.nombre || 'Mi nación' }), el('span', { text: item.name }));
    if (item.cat === 'emoji') return el('span', { class: 'compra-emoji', 'aria-hidden': 'true', text: item.e });
    const c = el('canvas', { width: 192, height: 192, class: 'emblema', 'aria-hidden': 'true' });
    c.style.width = c.style.height = '96px';
    const cx = c.getContext('2d');
    const emb = item.cat === 'forma' ? { ...p.emblema, shape: item.id, flag: '' } : item.cat === 'simbolo' ? { ...p.emblema, symbol: item.id, flag: '' } : p.emblema;
    drawEmblemFramed(cx, emb, item.cat === 'marco' ? item.id : null, 96, 96, 184);
    return c;
  }

  /** Aviso breve encima de todo (para main.js). */
  flash(text, good = false) {
    this._flash(text, good);
  }

  /** Aviso breve encima de todo (compras, monedas que faltan). */
  _flash(text, good = false) {
    let box = document.getElementById('aviso-tienda');
    if (!box) {
      box = el('div', { id: 'aviso-tienda', class: 'aviso-tienda', role: 'status' });
      document.body.append(box);
    }
    box.textContent = text;
    box.classList.toggle('bien', good);
    box.classList.remove('visible');
    void box.offsetWidth;
    box.classList.add('visible');
    clearTimeout(this._flashT);
    this._flashT = setTimeout(() => box.classList.remove('visible'), 2600);
  }

  // --------------------------------------------------------------- perfil

  /** Tu nombre y tus colores en sus campos (la carta del perfil y el escudo). */
  renderIdentity() {
    const p = this.profile;
    if (document.activeElement !== $('in-nombre')) $('in-nombre').value = p.nombre;
    $('in-color').value = p.color;
    $('tp-color').style.setProperty('--c', p.color);
    $('in-emb-fondo').value = p.emblema.bg;
    $('in-emb-figura').value = p.emblema.fg;
  }

  // ------------------------------------------------- «Aspecto», a demanda

  /**
   * La ventana «Aspecto» (la colección, el escudo, las banderas, los
   * patrones…) son cientos de miniaturas. Pintarlas era tres cuartas partes
   * de lo que tardaba el arranque y cada cambio del perfil, casi siempre sin
   * verse. Ahora se apunta que hay que rehacerla: con la ventana a la vista
   * se pinta en el momento; si no, al abrirla, y mientras tanto se adelanta
   * en la cola de fondo, miniatura a miniatura (_aspectPasos).
   */
  _aspectStale() {
    // Solo si ha cambiado algo de lo que enseña (el perfil, las monedas o la tienda del día):
    // volver al menú con todo igual no la rehace
    const sig = `${this._profileSig()}|${diaTienda(ahoraEco())}|${monedasDe(this.profile)}`;
    if (sig !== this._aspectSig) {
      this._aspectSig = sig;
      this._fondo.pon('aspecto', () => this._aspectPasos(), 5);
    }
    if (ventanaAbierta() === 'aspecto') this._paintAspect();
  }

  /** ¿Se está usando el menú ahora mismo (un toque, la rueda, una tecla hace un momento)? */
  _busy() {
    return performance.now() - (this._touchAt || 0) < 700;
  }

  /** Pinta lo que quede pendiente de «Aspecto» (todo de una vez: se va a ver). */
  _paintAspect() {
    this._fondo.ya('aspecto');
  }

  /**
   * «Aspecto» entera, parándose (`yield`) tras cada miniatura. Si el perfil
   * cambia a medias, la cola la empieza de nuevo (_aspectStale): nunca se
   * queda con datos viejos.
   */
  *_aspectPasos() {
    try {
      yield* this._aspectTodo();
    } catch (err) {
      this._aspectSig = null; // a medias: la próxima vez se rehace entera
      throw err;
    }
  }

  *_aspectTodo() {
    const p = this.profile;
    this._renderFlagPicker();
    yield;
    this._renderEmojiShop();
    yield;
    yield* this._presetsPasos();
    yield* this._cartasPasos($('sel-formas'), SHAPES, {
      kind: 'emblema',
      current: p.emblema.shape,
      apply: (item) => (p.emblema.shape = item.id),
      art: (item) => emblemCanvas({ ...p.emblema, shape: item.id, flag: '' }, 76),
    });
    this._decorateCollection($('sel-formas'));
    yield;
    // Elegir un símbolo quita la bandera (si no, no se vería)
    yield* this._cartasPasos($('sel-simbolos'), SYMBOLS, {
      kind: 'emblema',
      current: p.emblema.flag ? null : p.emblema.symbol,
      apply: (item) => {
        p.emblema.symbol = item.id;
        p.emblema.flag = '';
      },
      art: (item) => emblemCanvas({ ...p.emblema, symbol: item.id, flag: '' }, 76),
    });
    this._decorateCollection($('sel-simbolos'));
    yield;
    yield* this._palettesPasos();
    yield* this._appearancePasos();
    yield* this._patternsPasos();
    this.renderPreview();
  }

  /** Estado de un objeto en su carta: equipado, tuyo, en venta (precio) o bloqueado (cómo se gana). */
  _chip(s, on) {
    if (on) return el('small', { class: 'asp-chip puesto', text: '✔ Equipado' });
    if (s.ok) return null;
    return el('small', { class: `asp-chip ${s.cls.includes('en-venta') ? 'precio' : s.cls.includes('cofre') ? 'cofre' : 'gesta'}`, text: s.label.replace('Logro: ', '') });
  }

  /** Paso 1: escudos listos (forma, símbolo y colores de una vez). */
  *_presetsPasos() {
    const box = $('sel-presets');
    if (!box) return;
    const p = this.profile;
    const e = p.emblema;
    const lc = (c) => String(c || '').toLowerCase();
    const out = [];
    for (const pr of PRESETS) {
      out.push((() => {
        const parts = [SHAPES.find((i) => i.id === pr.shape), SYMBOLS.find((i) => i.id === pr.symbol)].filter(Boolean);
        const missing = parts.filter((i) => !isUnlocked(p, i));
        const on = !e.flag && e.shape === pr.shape && e.symbol === pr.symbol && lc(e.bg) === lc(pr.bg) && lc(e.fg) === lc(pr.fg);
        const price = missing.reduce((t, i) => t + ((ventaDe(i) || {}).precio || 0), 0);
        const locked = missing.find((i) => !ventaDe(i));
        const chip = on
          ? el('small', { class: 'asp-chip puesto', text: '✔ Equipado' })
          : locked
            ? el('small', { class: 'asp-chip gesta', text: precioDe(locked) ? '📅 Otro día' : `🔒 ${unlockText(locked).replace('Logro: ', '')}` })
            : missing.length
              ? el('small', { class: 'asp-chip precio', text: `🪙 ${formatNumber(price)}` })
              : null;
        return el('button', {
          type: 'button',
          class: `asp-preset${missing.length ? ' bloqueada' : ''}`,
          'aria-pressed': String(on),
          'aria-label': `${pr.name}${missing.length ? `: ${chip.textContent}` : ''}`,
          title: locked ? `${pr.name}: ${precioDe(locked) ? `${locked.name.toLowerCase()} hoy no está en la tienda` : unlockText(locked)}` : pr.name,
          onclick: () => this._applyPreset(pr),
        }, emblemCanvas({ shape: pr.shape, symbol: pr.symbol, bg: pr.bg, fg: pr.fg, flag: '' }, 64), el('span', { class: 'asp-nombre', text: pr.name }), chip);
      })());
      yield;
    }
    box.replaceChildren(...out);
  }

  /** Pone un escudo listo; si le falta una parte, se compra (o se dice cómo ganarla). */
  _applyPreset(pr) {
    const p = this.profile;
    const parts = [SHAPES.find((i) => i.id === pr.shape), SYMBOLS.find((i) => i.id === pr.symbol)].filter(Boolean);
    const missing = parts.filter((i) => !isUnlocked(p, i));
    const locked = missing.find((i) => !ventaDe(i));
    if (locked) {
      this.h.sound?.('bloqueado');
      this._flash(`Para «${pr.name}» necesitas ${locked.name.toLowerCase()}: ${precioDe(locked) ? 'hoy no está en la tienda (cambia cada día)' : unlockText(locked)}.`);
      return;
    }
    if (missing.length) {
      this._pick(missing[0], () => this._applyPreset(pr));
      return;
    }
    Object.assign(p.emblema, { shape: pr.shape, symbol: pr.symbol, bg: pr.bg, fg: pr.fg, flag: '' });
    this.h.sound?.('equipar');
    this._profileChanged();
  }

  /** Paso 4: colores heráldicos, cada uno como tu escudo pintado con ellos. */
  *_palettesPasos() {
    const box = $('sel-paletas');
    if (!box) return;
    const e = this.profile.emblema;
    const lc = (c) => String(c || '').toLowerCase();
    const out = [];
    for (const [name, bg, fg] of PALETTES) {
      const on = lc(e.bg) === lc(bg) && lc(e.fg) === lc(fg);
      out.push(
        el('button', {
          type: 'button',
          role: 'radio',
          class: 'asp-paleta',
          'aria-checked': String(on),
          title: name,
          'aria-label': name,
          onclick: () => {
            Object.assign(this.profile.emblema, { bg, fg });
            this.h.sound?.('equipar');
            this._profileChanged();
          },
        }, emblemCanvas({ shape: e.shape, symbol: e.symbol, bg, fg, flag: '' }, 44), el('span', { class: 'asp-nombre', text: name })),
      );
      yield;
    }
    box.replaceChildren(...out);
    teclasGrupo(box);
  }

  /**
   * Bandera como emblema: una rejilla de banderas (no de nombres), por
   * grupos (comunidades, Euskal Herria, históricas, regiones y países) o lo
   * que se busque. El nombre, al pasar el ratón y arriba la elegida.
   */
  _renderFlagPicker() {
    const box = $('bandera-rejilla');
    if (!box) return;
    const cur = this.profile.emblema.flag || '';
    const groups = FLAG_GROUPS;
    if (!this._flagGroup) {
      // Se abre por el grupo de la bandera que llevas (o por los países del mundo,
      // en el continente de la tuya)
      const g = (FLAG_CATALOG.find(([id]) => id === cur) || [])[2] || 'pais';
      this._flagGroup = g === 'org' ? 'pais' : g;
      this._flagCont = CONTINENT_OF.get(cur) || '';
    }
    const fold = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = fold($('in-bandera-buscar').value.trim());
    // Pestañas (se apagan mientras se busca)
    const tabs = $('bandera-grupos');
    if (!tabs.children.length) {
      tabs.replaceChildren(
        ...groups.map(([id, name]) =>
          el('button', { type: 'button', role: 'tab', 'data-grupo': id, text: name, onclick: () => {
            this._flagGroup = id;
            $('in-bandera-buscar').value = '';
            this._renderFlagPicker();
          } }),
        ),
      );
      teclasGrupo(tabs, '[role="tab"]');
    }
    for (const b of tabs.children) b.setAttribute('aria-selected', String(!q && b.dataset.grupo === this._flagGroup));
    tabs.classList.toggle('buscando', !!q);
    // Continentes (solo en los países del mundo)
    let conts = $('bandera-continentes');
    if (!conts) {
      conts = el('div', { id: 'bandera-continentes', class: 'bandera-continentes', role: 'radiogroup', 'aria-label': 'Continente' });
      tabs.after(conts);
      conts.replaceChildren(
        ...CONTINENTS.map(([id, name]) =>
          el('button', { type: 'button', role: 'radio', 'data-cont': id, text: name, onclick: () => {
            this._flagCont = id;
            this._renderFlagPicker();
          } }),
        ),
      );
    }
    conts.hidden = !!q || this._flagGroup !== 'pais';
    for (const b of conts.children) b.setAttribute('aria-checked', String(b.dataset.cont === (this._flagCont || '')));
    const cont = this._flagGroup === 'pais' ? this._flagCont || '' : '';
    const list = FLAG_CATALOG.filter(([id, name, g]) => (q ? fold(name).includes(q) || id === q : (g === this._flagGroup || (this._flagGroup === 'pais' && g === 'org')) && (!cont || CONTINENT_OF.get(id) === cont)));
    const pick = (id) => {
      this.profile.emblema.flag = id;
      this._profileChanged();
    };
    const option = (id, name) => {
      const b = el('button', { type: 'button', role: 'option', class: `bandera-opcion${id === cur ? ' elegida' : ''}`, 'aria-selected': String(id === cur), title: name, 'aria-label': name, onclick: () => pick(id) });
      if (id) b.append(el('i', { class: 'bandera', style: flagCss(id, 48), 'aria-hidden': 'true' }));
      else b.append(el('span', { class: 'bandera-ninguna', 'aria-hidden': 'true', text: '∅' }));
      return b;
    };
    const items = list.map(([id, name]) => option(id, name));
    box.replaceChildren(...(q ? [] : [option('', 'Sin bandera (forma y símbolo)')]), ...items);
    if (q && !items.length) box.append(el('p', { class: 'nota', text: 'No hay ninguna bandera con ese nombre.' }));
    // La elegida, con su nombre y para quitarla
    $('bandera-actual').replaceChildren(
      ...(cur
        ? [el('i', { class: 'bandera', style: flagCss(cur, 20), 'aria-hidden': 'true' }), el('strong', { text: flagName(cur) || cur }), el('button', { type: 'button', class: 'btn-mini', text: 'Quitar', onclick: () => pick('') })]
        : [el('small', { text: 'Ninguna: se ven la forma y el símbolo' })]),
    );
  }

  /** Emojis de partida en la colección: los tuyos, los que se ganan y los que se compran. */
  _renderEmojiShop() {
    const box = $('sel-emojis');
    if (!box) return;
    this._cartas(box, EMOJI_ITEMS, { kind: 'emoji', art: (item) => el('span', { class: 'col-emoji', 'aria-hidden': 'true', text: item.e }) });
    this._decorateCollection(box);
  }

  /**
   * Cartas de la colección (dic-2026): una por objeto, grande, con su arte,
   * la cinta y el brillo de su rareza, el nombre y su estado (equipado,
   * precio, cómo se gana o «solo en cofres»). Van agrupadas por rareza, de
   * común a legendario, con lo que tienes de cada grupo.
   */
  _cartas(box, items, opts) {
    apurar(this._cartasPasos(box, items, opts));
  }

  /** Las cartas de `_cartas`, parándose (`yield`) tras cada una: su arte es lo que cuesta. */
  *_cartasPasos(box, items, { kind, art, current = null, apply = null }) {
    if (!box) return;
    const p = this.profile;
    const out = [];
    for (const rar of Object.values(RARITIES).sort((a, b) => a.order - b.order)) {
      const grupo = items.filter((i) => rarityOf(i).id === rar.id);
      if (!grupo.length) continue;
      const have = grupo.filter((i) => isUnlocked(p, i)).length;
      out.push(el('div', { class: 'col-grupo', 'data-rareza': rar.id, style: `--rar:${rar.color}`, 'aria-hidden': 'true' },
        el('span', { class: 'col-grupo-gema' }),
        el('b', { text: rar.name }),
        el('small', { class: have === grupo.length ? 'completo' : '', text: `${have}/${grupo.length}` })));
      for (const item of grupo) {
        out.push(this._carta(item, { kind, art: art(item), on: current != null && item.id === current, apply }));
        yield;
      }
    }
    box.replaceChildren(...out);
  }

  /** Una carta de la colección (ver _cartas). */
  _carta(item, { kind, art, on, apply }) {
    const s = this._shop(item);
    const rar = rarityOf(item);
    const emoji = kind === 'emoji';
    const chip = this._chip(s, on && !emoji) || el('small', { class: 'asp-chip tuyo', text: emoji ? '✓ Tuyo' : 'Tuyo' });
    return el('button', {
      type: 'button',
      role: emoji ? null : 'radio',
      'aria-checked': emoji ? null : String(on),
      'aria-label': emoji ? `${item.e} ${item.name}: ${s.ok ? 'tuyo' : s.label}` : null,
      class: `col-carta col-${kind}${s.cls}`,
      'data-k': itemKey(item),
      'data-rareza': rar.id,
      style: `--rar:${rar.color}`,
      onclick: () => this._pick(item, () => apply?.(item)),
    },
    el('span', { class: 'col-cinta', text: rar.name }),
    el('span', { class: 'col-arte' }, art),
    el('span', { class: 'col-nombre', text: item.name }),
    chip);
  }

  /**
   * La pestaña del perfil que se ve (Resumen, Estadísticas o Historial;
   * perfil-ui.js); con `count`, las cifras suben desde cero.
   */
  renderProgress(count = false) {
    this._pfSig = this._profileSig();
    this.pf.render('resumen', { count });
    const w = ventanaAbierta();
    if (w === 'estadisticas' || w === 'historial') this.pf.render(w, { count });
  }

  // ------------------------------------------------------------ fichas

  /** Ficha pública de un jugador (de una tabla o de la sala). `kind`: 'rango', 'global' o 'sala'. */
  openPlayerCard(row, kind) {
    const emb = emblemCanvas(row.emblema || row.emblem || {}, 64);
    const head = el('div', { class: 'fj-cab' }, emb,
      el('div', { class: 'fj-textos' },
        el('strong', { class: 'fj-nombre', text: row.nombre || row.name || 'Jugador' }),
        row.titulo || row.title ? el('small', { text: row.titulo || row.title }) : null));
    const facts = [];
    if (kind === 'rango') {
      const rk = rankOf(row.puntos);
      head.append(badgeCanvas(row.puntos, 40));
      facts.push(['Rango', rk.label], ['PL', String(rk.pl)], ['Partidas', String(row.partidas)], ['Victorias', String(row.victorias)]);
      if (row.partidas) facts.push(['% de victorias', `${Math.round((100 * row.victorias) / row.partidas)} %`]);
    } else if (kind === 'global') {
      facts.push(['Nivel', String(row.nivel)], ['Victorias', String(row.victorias)], ['Partidas', String(row.partidas)], ['Mayor territorio', formatPercent(row.mejorPct)]);
    } else {
      facts.push(['Nivel', String(row.level || 1)]);
      if (row.rank) facts.push(['Rango', row.rank]);
    }
    $('dj-titulo').textContent = kind === 'sala' ? 'Jugador de la sala' : 'Ficha de jugador';
    // Con su código (jugadores con cuenta), su perfil público
    const code = row.codigo || row.code || '';
    const more = code ? el('button', { type: 'button', class: 'btn-sec fj-perfil', text: 'Ver su perfil', onclick: () => {
      cerrarDialogo($('dialogo-jugador'));
      this.openPlayer(code);
    } }) : null;
    $('dj-cuerpo').replaceChildren(head, el('dl', { class: 'estadisticas fj-datos' }, ...facts.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])), more);
    abrirDialogo($('dialogo-jugador'));
  }

  /**
   * Ficha de una partida del historial: resultado, cifras, la curva de tu
   * territorio y, si está guardada (las últimas), su repetición sobre el
   * mapa. Con `replay`, la repetición empieza sola.
   */
  openGameCard(g, { replay = false } = {}) {
    const win = g.resultado.startsWith('victoria');
    // (`dpa-`: «dp-titulo» es el rótulo del despliegue en la partida; con el mismo id, la ficha se quedaba en «Partida»)
    $('dpa-titulo').textContent = `${win ? 'Victoria' : g.resultado === 'abandonada' ? 'Abandonada' : 'Derrota'} · ${mapLabel(g.mapa)}`;
    const facts = [
      ['Fecha', new Date(g.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })],
      ['Puesto', placeText(g) || '—'],
      ['Duración', formatTime(g.duracion)],
      ['Máximo territorio', formatPercent(g.pct)],
      ['Eliminaciones', g.elim != null ? String(g.elim) : '—'],
      ['Edificios', g.edif != null ? String(g.edif) : '—'],
      ['Rivales', g.rivales ? String(g.rivales) : '—'],
      ['Tipo', `${g.clasif ? '🏅 Clasificatoria' : 'Normal'}${g.online ? ' · online' : ''}`],
    ];
    if (g.reto) facts.push(['Reto', `de ${g.reto.de}: superar el ${formatPercent(g.reto.meta / 1000)} · ${g.reto.superado ? '✓ superado' : '✗ no'}`]);
    const parts = [el('dl', { class: 'estadisticas dp-datos' }, ...facts.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]))];
    let chart = null;
    if (Array.isArray(g.curva) && g.curva.length > 1) {
      chart = el('canvas', { class: 'fin-grafica baja', 'aria-label': 'Tu territorio a lo largo de la partida' });
      parts.unshift(el('h3', { text: 'Tu territorio' }), chart);
    }
    $('dp-cuerpo').replaceChildren(...parts);
    // (al cerrar la ficha, o al abrir otra, se para la repetición y el vídeo a medias)
    if (this._gameCard) this._gameCard.stop?.();
    const card = (this._gameCard = { stop: null });
    abrirDialogo($('dialogo-partida'), {
      alCerrar: () => {
        card.stop?.();
        if (this._gameCard === card) this._gameCard = null;
      },
    });
    loadReplay(g.fecha).then((rec) => {
      if (!rec || this._gameCard !== card) return;
      const { root, player, video } = crearReproductor();
      const vb = new VideoBoton(video, () => ({ rec, meId: rec.meId, info: { mapa: g.mapa, resultado: g.resultado }, text: `Mi partida de Trinchera en ${mapLabel(g.mapa)}` }));
      card.stop = () => {
        player.pause();
        vb.reset();
      };
      player.load(rec, rec.meId);
      $('dp-cuerpo').append(el('h3', { text: 'Repetición' }), root, el('p', { class: 'repe-nota', text: `Se guarda la repetición de tus ${REPLAY_KEEP} últimas partidas, solo en este dispositivo.` }));
      player.draw();
      if (replay) {
        root.scrollIntoView?.({ block: 'nearest' });
        player.play();
      }
    });
    if (chart) {
      const step = g.duracion / (g.curva.length - 1);
      requestAnimationFrame(() => drawChart(chart, [{ me: true, points: g.curva.map((v, i) => [i * step, v / 1000]) }], { format: (v, max) => `${(v * 100).toLocaleString('es-ES', { maximumFractionDigits: max < 0.1 ? 1 : 0 })} %` }));
    }
  }

  /**
   * Lo que antes eran sub-pestañas del perfil: 'resumen' es la propia
   * sección; 'estadisticas', 'historial', 'aspecto' y 'amigos' se abren en
   * una ventana (el clan es una página aparte).
   */
  _profileTab(tab) {
    if (tab === 'clan') {
      this.go('clan');
      return;
    }
    if (!WINDOWS[tab]) {
      if (WINDOWS[ventanaAbierta()]) cerrarVentana();
      return;
    }
    this.openWindow(tab);
  }

  /**
   * Abre la ventana del menú (ventana.js) con el panel `panel` y su entrada
   * en el historial: «atrás» (del navegador o del móvil) la cierra.
   */
  openPanel(panel, o = {}) {
    if ($('inicio').hidden) return false;
    hideTip();
    const was = ventanaAbierta();
    const ok = abrirVentana(panel, {
      ...o,
      alCerrar: (motivo) => {
        o.alCerrar?.(motivo);
        // «atras»: su entrada ya se ha ido; «vista»: la ocupa la sección nueva; «cambio»: sigue abierta
        if (motivo !== 'cambio' && motivo !== 'atras' && motivo !== 'vista') this.closeLayer('ventana');
      },
    });
    if (ok && !was) this.pushLayer('ventana', this._slug(this.view));
    return ok;
  }

  /** Abre una ventana del perfil ('estadisticas', 'historial', 'aspecto' o 'amigos') sobre la sección. */
  openWindow(name) {
    const w = WINDOWS[name];
    if (!w) return;
    const hub = $('perfil-pestanas');
    const ok = this.openPanel(name, {
      ...w,
      alCerrar: (motivo) => {
        if (this.profileTab === name) this.profileTab = 'resumen';
        if (motivo === 'cambio') return;
        hub.dispatchEvent(new CustomEvent('pestana', { detail: null }));
        // Lo que se haya cambiado dentro (aspecto, medallas) se ve ya en la sección
        if (this.view === 'perfil' && motivo !== 'vista') this._prepareView('perfil');
      },
    });
    if (!ok) return;
    this.profileTab = name;
    if (name === 'estadisticas' || name === 'historial') this.pf.render(name, { count: true });
    if (name === 'aspecto') {
      this._paintAspect(); // lo que faltara por pintar de la colección
      this.renderCollectionNav();
      this.pf.renderAspectPreview();
    }
    // Los amigos (social-ui.js) se pintan al verse
    hub.dispatchEvent(new CustomEvent('pestana', { detail: name }));
    requestAnimationFrame(() => {
      for (const n of $('ventana').querySelectorAll('.sub-pestanas')) underline(n, false);
    });
  }

  /**
   * Tu clan y tus amigos en la carta del perfil (los pone social-ui.js
   * cuando llegan los datos, con tu código para compartir el perfil; null sin cuenta).
   */
  setSocialSummary(sum) {
    this.pf.setSocial(sum);
  }

  /** Vista previa fija de tu nación en «Aspecto»: estandarte, emblema con marco, nombre, título y tu territorio (animado). */
  renderPreview() {
    const p = this.profile;
    $('vp-estandarte').className = `vp-estandarte ${estClass(p.estandarte)}`;
    const c = $('vp-emblema');
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    drawEmblemFramed(ctx, p.emblema, p.marco, c.width / 2, c.height / 2, c.width * 0.96);
    $('vp-nombre').textContent = p.nombre || 'Mi nación';
    $('vp-nombre').style.color = nameColorOf(p);
    $('vp-titulo').textContent = titleName(p) || 'Sin título';
    this._renderWorn();
    this.pf.renderAspectPreview();
  }

  /** «Lo que llevas»: una ficha por parte (marco, tarjeta y mapa) que lleva a cambiarla. */
  _renderWorn() {
    const box = $('asp-puesto');
    if (!box) return;
    const p = this.profile;
    const find = (list, id) => list.find((i) => i.id === id) || list[0];
    const slots = [
      ['marco', 'Marco', find(FRAMES, p.marco)],
      ['estandarte', 'Fondo', find(BANNERS, p.estandarte)],
      ['titulo', 'Título', find(TITLES, p.titulo)],
      ['patron', 'Patrón', find(PATTERNS, p.patron)],
      ['edificios', 'Edificios', find(BUILDING_SKINS, p.skinEdificios)],
      ['barcos', 'Barcos', find(SHIP_SKINS, p.skinBarcos)],
      ['bombas', 'Bombas', find(BOMB_SKINS, p.skinBombas)],
    ];
    box.replaceChildren(
      ...slots.map(([sec, label, item]) =>
        el('button', { type: 'button', class: 'asp-hueco', 'data-sec': sec, style: `--rar:${rarityOf(item).color}`, 'aria-label': `${label}: ${item.name}. Cambiar`, onclick: () => this.openCollection(sec) },
          el('span', { class: 'asp-hueco-icono' }, this._itemIcon(item, 40)),
          el('span', { class: 'asp-hueco-txt' }, el('small', { text: label }), el('b', { text: item.name })))),
    );
  }

  /** «Restablecer ajustes»: todas las opciones como venían (el perfil, las monedas y el rango no cambian). */
  _resetSettings() {
    const d = defaultProfile().ajustes;
    const a = this.profile.ajustes;
    const keys = new Set(['silencio', 'minimapa']);
    for (const s of SECTIONS) for (const k of sectionKeys(s.id)) keys.add(k);
    for (const k of keys) {
      if (k in d) a[k] = d[k];
      else delete a[k];
    }
    this.syncSettings();
    this.h.onProfileChange?.(false);
    this.h.onSettings?.();
  }

  /** Pone los controles de Ajustes según el perfil (tras cambiarlos desde el menú en partida o al restablecer). */
  syncSettings() {
    this.settingsUI?.sync();
  }

  setCloudNote(text) {
    $('nota-nube').textContent = text;
  }

  // ----------------------------------------------------------- apariencia

  *_patternsPasos() {
    const p = this.profile;
    yield* this._cartasPasos($('sel-patrones'), PATTERNS, { kind: 'patron', current: p.patron, apply: (item) => (p.patron = item.id), art: (item) => patternCanvas(item.id, p.color, 240, 120) });
    this._decorateCollection($('sel-patrones'));
    this._applyColFilter();
  }

  // --------------------------------------------------------------- logros

  /** Progreso (doc-2.5): cabecera, cofre de monedas, retos, camino de recompensas y gestas. */
  /** Progreso (progreso-ui.js) y su aviso en la pestaña. */
  renderAchievements() {
    if (this.view === 'logros') this.progreso.render({ siCambia: true });
    else this.progreso.actualizarAvisos();
    if (this.view === 'tienda') this.progreso.renderTienda({ siCambia: true });
  }

  setGlobal(state) {
    this.global = { ...this.global, ...state };
    if (this.view === 'clasificacion' && this.table === 'global') this.renderTable();
  }

  renderTable(anim = false) {
    for (const b of document.querySelectorAll('#tabla-pestanas [data-tabla]')) b.setAttribute('aria-selected', String(b.dataset.tabla === this.table));
    rodar($('tabla-pestanas'));
    underline($('tabla-pestanas'), anim);
    const box = $('tabla-clasificacion');
    if (anim && !sinMovimiento()) box.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
    if (this.table === 'rangos') {
      // (si llega la tabla mientras escribes en el buscador, el cursor sigue donde estaba)
      const typing = document.activeElement && document.activeElement.id === 'tabla-buscar' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
      box.replaceChildren(...this._ranksTable());
      if (typing && $('tabla-buscar')) {
        $('tabla-buscar').focus();
        try {
          $('tabla-buscar').setSelectionRange(typing[0], typing[1]);
        } catch {}
      }
      if (anim) this.h.onLadderRefresh?.();
    }
    else if (this.table === 'global') box.replaceChildren(...this._globalTable());
    else if (this.table === 'records') box.replaceChildren(...this._recordsTable());
    else {
      // (el historial de partidas vive en la ventana «Historial» del perfil: aquí no se repite)
      this.table = 'rangos';
      box.replaceChildren(...this._ranksTable());
    }
  }

  _globalTable() {
    const g = this.global;
    const records = () => el('button', { type: 'button', class: 'btn-sec', onclick: () => {
      this.table = 'records';
      this.renderTable(true);
    }, text: 'Ver tus récords' });
    if (!g.available) {
      return [emptyState('🌐', 'La tabla global estará disponible pronto', 'Mientras tanto, aquí tienes tus récords.', records())];
    }
    const out = [];
    if (g.error) out.push(el('p', { class: 'nota', text: g.error }));
    if (!g.rows.length) {
      out.push(emptyState('🏁', 'Todavía no hay nadie', 'Juega una partida para aparecer aquí.', el('button', { type: 'button', class: 'principal', onclick: () => this._mode('rapida'), text: 'Partida rápida' })));
      return out;
    }
    const table = el('table', { class: 'tabla' });
    table.append(
      el('thead', {}, el('tr', {}, ...['#', 'Nación', 'Nivel', 'Victorias', 'Partidas', 'Mayor %'].map((h) => el('th', { text: h })))),
    );
    const body = el('tbody');
    g.rows.forEach((r, i) => {
      body.append(
        el(
          'tr',
          { class: r.id === g.myId ? 'yo' : '' },
          el('td', { class: 'num', text: String(i + 1) }),
          el(
            'td',
            {},
            el('button', { type: 'button', class: 'celda-nacion celda-boton', title: 'Ver su ficha', onclick: () => this.openPlayerCard(r, 'global') }, emblemCanvas(r.emblema, 22), el('span', {}, el('strong', { text: r.nombre }), r.titulo ? el('small', { text: r.titulo }) : null)),
          ),
          el('td', { class: 'num', text: String(r.nivel) }),
          el('td', { class: 'num', text: String(r.victorias) }),
          el('td', { class: 'num', text: String(r.partidas) }),
          el('td', { class: 'num', text: formatPercent(r.mejorPct) }),
        ),
      );
    });
    table.append(body);
    out.push(table);
    if (g.stale) out.push(el('p', { class: 'nota', text: 'Mostrando datos guardados; se actualizarán en cuanto haya conexión.' }));
    return out;
  }

  _recordsTable() {
    const p = this.profile;
    const s = p.stats;
    const best = [...p.historial].sort((a, b) => b.pct - a.pct).slice(0, 5);
    const records = el(
      'dl',
      { class: 'estadisticas' },
      ...[
        ['Mayor territorio', formatPercent(s.mejorPct)],
        ['Victoria más rápida', s.mejorTiempo == null ? '—' : formatTime(s.mejorTiempo)],
        ['Victorias', String(s.victorias)],
        ['Naciones eliminadas', String(s.eliminaciones)],
      ].flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]),
    );
    const out = [records, el('h3', { text: 'Mejores partidas' })];
    if (!best.length) out.push(emptyState('🏆', 'Sin récords todavía', 'Juega una partida para ver aquí tus mejores marcas.'));
    else out.push(this._gamesTable(best));
    // Todas tus partidas, con filtros: en el perfil (un solo «Historial»)
    out.push(el('p', { class: 'nota nota-enlace' }, el('button', { type: 'button', class: 'btn-enlace', onclick: () => {
      this.go('perfil');
      this.openWindow('historial');
    }, text: 'Ver todas tus partidas en tu historial ›' })));
    return out;
  }

  _gamesTable(games) {
    const table = el('table', { class: 'tabla' });
    table.append(el('thead', {}, el('tr', {}, ...['Fecha', 'Resultado', 'Puesto', 'Territorio', 'Duración', 'Mapa'].map((x) => el('th', { text: x })))));
    const body = el('tbody');
    for (const g of games) {
      body.append(
        el(
          'tr',
          { class: 'fila-boton', tabindex: '0', title: 'Ver la partida', onclick: () => this.openGameCard(g), onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), this.openGameCard(g)) },
          el('td', { text: new Date(g.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) }),
          el('td', { text: `${g.resultado}${g.online ? ' · online' : ''}` }),
          el('td', { class: 'num', text: placeText(g) || '—' }),
          el('td', { class: 'num celda-curva' }, sparkline(g.curva), el('span', { text: formatPercent(g.pct) })),
          el('td', { class: 'num', text: formatTime(g.duracion) }),
          el('td', { text: mapLabel(g.mapa) }),
        ),
      );
    }
    table.append(body);
    return table;
  }

  // ------------------------------------------------------------- en línea

  /** kind: 'reposo' (sin conectar hasta que haga falta) | 'connecting' | 'claude' | 'mqtt' | 'local' | null; detail: texto opcional. */
  setNetStatus(kind, detail = '') {
    this.netKind = kind;
    this.pubUI?.setNet(kind || null);
    const chip = $('estado-red');
    const labels = { claude: 'En línea', mqtt: 'En línea', local: 'Prueba entre pestañas', none: 'No disponible', connecting: 'Conectando…', reposo: 'Conectando…' };
    chip.textContent = labels[kind || 'none'];
    chip.className = `chip ${kind === 'claude' || kind === 'mqtt' ? 'bien' : kind === 'local' ? 'aviso' : ''}`;
    const usable = kind === 'claude' || kind === 'local' || kind === 'mqtt';
    $('btn-crear-sala').disabled = !usable;
    $('form-unirse').querySelector('button').disabled = !usable;
    $('nota-red').textContent =
      detail ||
      (kind === 'claude'
        ? 'Comparte el código con quien tenga este enlace. Para jugar necesitan permiso de colaborador.'
        : kind === 'mqtt'
          ? 'Conectado. Entra quien tenga el enlace o el código, desde cualquier dispositivo; las salas públicas salen aquí.'
          : kind === 'local'
            ? 'Prueba entre pestañas: sin conexión con el servidor de salas, solo pueden unirse otras pestañas de este navegador. Copia el código y ábrelo en otra pestaña.'
            : kind === 'connecting' || kind === 'reposo'
              ? ''
              : 'Este navegador no permite el modo multijugador.');
    this.renderRooms();
    if (this.view === 'competitivo') this.renderQueue();
  }

  /**
   * Diagnóstico de conexión: a qué servidores llegas (nombres) y cuántos
   * jugadores se oyen solo por el repetidor. Va en la ficha de Multijugador
   * (y como pista en el chip de estado).
   */
  setNetServers(names, relayOnly = 0) {
    const key = `${names.join(',')}|${relayOnly}`;
    if (key === this._netServersKey) return;
    this._netServersKey = key;
    const chip = $('estado-red');
    chip.title = names.length ? `Conectado a: ${names.join(', ')}` : '';
    let box = $('red-servidores');
    if (!box) {
      box = el('p', { id: 'red-servidores', class: 'nota red-servidores' });
      $('nota-red').after(box);
    }
    box.hidden = !names.length;
    const parts = [el('span', { class: 'rs-tit', text: 'Conectado a' }), ...names.map((n) => el('span', { class: `rs-srv${n === 'Trinchera' ? ' rs-propio' : ''}`, text: n }))];
    if (relayOnly) parts.push(el('span', { class: 'rs-nota', text: `${relayOnly} ${relayOnly === 1 ? 'jugador llega' : 'jugadores llegan'} solo por el servidor de Trinchera` }));
    box.replaceChildren(...parts);
  }

  setRooms(rooms, online = null) {
    // Las partidas públicas de la portada van en su panel, no en la lista de salas
    this.rooms = rooms.filter((r) => !r.publica);
    this.pubUI?.setCounts(publicCounts(rooms), online);
    this.renderRooms();
    if (this.view === 'competitivo') this.renderQueue();
  }

  /** Cuántos esperan en cada partida pública, sin estar conectado (esperan.js). */
  setPublicCounts(salas) {
    this.pubUI?.setCounts(salas, null);
  }

  /** Vestíbulo público: tarjetas con miniatura, mapa, modo y plazas libres (o un estado vacío con diseño). */
  renderRooms() {
    const list = $('lista-salas');
    const kind = this.netKind;
    const empty = (cls, icon, title, text, ...buttons) =>
      el('li', { class: `vacia estado-vacio ${cls}` },
        el('span', { class: 'ev-icono', 'aria-hidden': 'true', text: icon }),
        el('span', { class: 'ev-textos' }, el('strong', { text: title }), el('small', { text })),
        el('span', { class: 'ev-botones' }, ...buttons));
    if (kind === 'connecting' || kind === 'reposo' || kind === undefined) {
      // Conectando: tarjetas de carga
      list.replaceChildren(...[0, 1].map(() => el('li', { class: 'sala-esqueleto', 'aria-hidden': 'true' }, el('span'), el('span'), el('span'))));
      list.setAttribute('aria-busy', 'true');
      return;
    }
    list.removeAttribute('aria-busy');
    if (!kind || kind === 'none') {
      list.replaceChildren(empty('sin-red', '📡', 'Sin conexión con el servidor de salas', 'Comprueba tu conexión a internet y vuelve a intentarlo.',
        el('button', { type: 'button', class: 'principal', 'data-reintentar': '1', text: 'Reintentar' })));
      return;
    }
    if (!this.rooms.length) {
      list.replaceChildren(empty('sin-salas', '🏳', 'No hay salas públicas ahora mismo', kind === 'local' ? 'Prueba entre pestañas: crea una sala y ábrela en otra pestaña.' : 'Crea una pública y aparecerá aquí para que entren otros.',
        el('button', { type: 'button', class: 'principal', 'data-crear': '1', text: 'Crea la primera' }),
        kind === 'local' ? el('button', { type: 'button', class: 'secundario', 'data-reintentar': '1', text: 'Reintentar conexión' }) : null));
      return;
    }
    list.replaceChildren(
      ...this.rooms.map((r) => {
        const full = (r.jugadores || 1) >= (r.plazas || 8);
        const P = PROFILES[r.perfil] || PROFILES.trinchera;
        const blocked = full || r.otraVersion;
        return el(
          'li',
          {},
          el(
            'button',
            { type: 'button', class: `sala-tarjeta-pub${blocked ? ' bloqueada' : ''}`, 'data-code': r.code, disabled: blocked, title: r.otraVersion ? 'Esta sala usa otra versión del juego' : full ? 'Sala llena' : `Entrar en ${r.nombre}` },
            el('span', { class: 'sala-mini' }, this._thumb(r.mapa, 168)),
            el(
              'span',
              { class: 'sala-info' },
              el('strong', { text: String(r.nombre || 'Sala').slice(0, 28) }),
              el('small', { text: `${r.clasificatoria ? '🏅 Clasificatoria · ' : ''}${mapLabel(r.mapa)} · ${P.name} · ${VICTORY_NAMES[r.victoria] || 'Dominación'}` }),
              el('small', { text: `${Math.max(0, (r.plazas || 8) - (r.jugadores || 1))} plaza${(r.plazas || 8) - (r.jugadores || 1) === 1 ? '' : 's'} libre${(r.plazas || 8) - (r.jugadores || 1) === 1 ? '' : 's'} · ${r.jugadores || 1}/${r.plazas || 8} · ${Number(r.bots) || 0} ${Number(r.bots) === 1 ? 'nación de la IA' : 'naciones de la IA'}` }),
            ),
            el('span', { class: 'sala-entrar', text: r.otraVersion ? 'Otra versión' : full ? 'Llena' : 'Entrar' }),
          ),
        );
      }),
    );
  }

  /** Miniatura de un mapa, una sola vez por mapa y tamaño. */
  _thumb(id, width) {
    return thumbCopy(id, width);
  }

  /**
   * Pinta el mapa `id` en un lienzo grande (recortado para llenarlo). En la
   * web, primero su miniatura ya hecha y, en cuanto llega el mapa (se baja al
   * elegirlo: si se juega, ya estará), el dibujo nítido.
   */
  _paintMapInto(canvas, id) {
    if (canvas.dataset.mapa === id) return;
    canvas.dataset.mapa = id;
    if (thumbNow(id, 640)) return this._drawMapInto(canvas, thumbSource(id, 640));
    miniImage(id).then((img) => {
      if (img && canvas.dataset.mapa === id && !mapReady(id)) this._drawMapInto(canvas, img);
    });
    whenMaps(() => {
      if (canvas.dataset.mapa === id) this._drawMapInto(canvas, thumbSource(id, 640));
    }, id);
  }
  _drawMapInto(canvas, src) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const k = Math.max(W / src.width, H / src.height);
    const w = src.width * k;
    const h = src.height * k;
    ctx.fillStyle = '#132f5c';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
  }

  /** Ajustes fijos de una sala clasificatoria. */
  _rankedSettings() {
    return { bots: RANKED_ROOM.bots, mapSize: RANKED_ROOM.mapSize, difficulty: RANKED_ROOM.difficulty, rules: { ...DEFAULT_RULES, profile: RANKED_ROOM.profile, ...RANKED_FIXED_RULES }, clasificatoria: true };
  }

  /** Chips del resumen: perfil, bots y modo de victoria. */
  _chips(box, settings) {
    const s = settings || {};
    const r = s.rules || {};
    const P = PROFILES[r.profile] || PROFILES.trinchera;
    // (replaceChildren escribe «null» si le llega un null: solo los que existen, DEV08)
    const nBots = Number(s.bots) || 0;
    const nCol = Number.isFinite(r.colonies) ? r.colonies : null;
    box.replaceChildren(
      ...[
        s.clasificatoria ? el('span', { class: 'chip-sala chip-clasif' }, el('span', { class: 'chip-ico', 'aria-hidden': 'true', text: '🏅' }), 'Clasificatoria') : null,
        el('span', { class: 'chip-sala', title: `Perfil de reglas ${P.id}` }, el('span', { class: 'chip-ico', 'aria-hidden': 'true', text: '⚙' }), P.name),
        el('span', { class: 'chip-sala', title: 'Naciones que lleva la IA' }, el('span', { class: 'chip-ico', 'aria-hidden': 'true', text: '🤖' }), `${nBots} ${nBots === 1 ? 'nación de la IA' : 'naciones de la IA'}`),
        nCol !== null ? el('span', { class: 'chip-sala', title: 'Colonias: presas débiles repartidas por el mapa' }, el('span', { class: 'chip-ico', 'aria-hidden': 'true', text: '⌂' }), `${nCol} ${nCol === 1 ? 'colonia' : 'colonias'}`) : null,
        el('span', { class: 'chip-sala' }, el('span', { class: 'chip-ico', 'aria-hidden': 'true', text: '⚑' }), VICTORY_NAMES[r.victory] || 'Dominación'),
        r.coop ? el('span', { class: 'chip-sala' }, el('span', { class: 'chip-ico', 'aria-hidden': 'true', text: '🤝' }), r.coopRoles ? 'Cooperativo con roles' : 'Cooperativo') : null,
      ].filter(Boolean),
    );
  }

  // --------------------------------------------------------- crear sala

  /** Pantalla «Crear sala»: mapa y quién entra; las reglas, en «Reglas avanzadas». */
  showCreate({ ranked = false } = {}) {
    const a = this.profile.ajustes.online;
    if (!this.create) {
      this.create = {
        map: REAL_MAPS[a.mapa] || MAP_SIZES[a.mapa] ? a.mapa : 'europa',
        name: `Sala de ${this.profile.nombre || 'Trinchera'}`,
        visibility: 'enlace',
        seats: DEFAULT_SEATS,
        bots: Math.min(ONLINE_MAX_BOTS, a.bots || 40),
        difficulty: a.dificultad || 'normal',
        rules: { ...DEFAULT_RULES, ...migrateRules(a.reglas) },
      };
    }
    this.create.ranked = ranked;
    // Sala clasificatoria: mapa y reglas fijos
    $('crear-h1').textContent = ranked ? 'Crear sala clasificatoria' : 'Crear sala';
    $('crear-clasif').hidden = !ranked;
    $('crear-mapas').hidden = ranked;
    $('crear-avanzadas').hidden = ranked;
    $('inicio').hidden = true;
    if ($('crear-sala').hidden) {
      $('crear-sala').hidden = false;
      this._slideIn($('crear-sala'), 1);
    }
    $('crear-nombre').value = this.create.name;
    $('crear-error').textContent = '';
    this._busyCreate(false);
    this._renderCreate();
    this.pushLayer('crear-sala', 'multijugador/crear-sala');
  }

  /** «Atrás» en Crear sala: vuelve a la página de la que vino (Multijugador o Competitivo). */
  hideCreate() {
    const below = history.state?.capa === 'crear-sala' && history.state.n > 0;
    if (below) {
      history.back(); // el historial la cierra (ver _onPop)
      return;
    }
    this.closeLayer('crear-sala');
    this._closeCreate();
    if (!PAGES.has(this.view)) this.go('multijugador');
  }

  _closeCreate() {
    if ($('crear-sala').hidden) return;
    $('crear-sala').hidden = true;
    $('inicio').hidden = false;
    this._slideIn($('inicio'), -1);
  }

  _renderCreate() {
    const c = this.create;
    // Mapas: el grande y una tira con todos
    const shownMap = c.ranked ? RANKED_ROOM.mapSize : c.map;
    this._paintMapInto($('crear-mapa-img'), shownMap);
    $('crear-mapa-nombre').textContent = mapLabel(shownMap);
    if (!this._createPicker) {
      this._createPicker = mapPicker($('crear-mapas'), c.map, (id) => {
        c.map = id;
        this._renderCreate();
      });
    } else this._createPicker.set(c.map);
    segmented($('crear-visibilidad'), [['enlace', '🔒 Solo con enlace'], ['publica', '🌐 Pública']], c.visibility, (v) => {
      c.visibility = v;
      this._renderCreate();
    });
    $('crear-vis-nota').textContent = c.visibility === 'publica' ? 'Sale en la lista de salas públicas de Multijugador.' : 'No sale en la lista: se entra con el enlace o el código.';
    $('plazas-valor').textContent = String(c.seats);
    $('plazas-menos').disabled = c.seats <= MIN_HUMANS;
    $('plazas-mas').disabled = c.seats >= MAX_HUMANS;
    // Accesos directos: 4, 8, 16, 24 y 32 plazas (DEV06)
    $('plazas-atajos').replaceChildren(...SEAT_SHORTCUTS.map((n) => el('button', { type: 'button', class: 'atajo-plazas', 'aria-pressed': String(c.seats === n), text: String(n), onclick: () => this._seats(n - c.seats) })));
    this._chips($('crear-resumen'), c.ranked ? this._rankedSettings() : { bots: c.bots, rules: c.rules });
    this._createSummary();
    // Reglas avanzadas: naciones, dificultad y el editor de reglas
    if (!this._createRules) {
      const out = el('strong', { text: String(c.bots) });
      const bots = el('input', { type: 'range', min: '0', max: String(ONLINE_MAX_BOTS), value: String(c.bots) });
      bots.addEventListener('input', () => {
        c.bots = Number(bots.value);
        out.textContent = bots.value;
        this._chips($('crear-resumen'), { bots: c.bots, rules: c.rules });
        this._createSummary();
        this._createRules?.refresh();
      });
      const dif = el('div', { class: 'segmentos', role: 'radiogroup', 'aria-label': 'Dificultad' });
      segmented(dif, Object.entries(DIFFICULTY), c.difficulty, (v) => {
        c.difficulty = v;
      });
      this._createRules = rulesEditor('crear', c.rules, () => (this._chips($('crear-resumen'), { bots: c.bots, rules: c.rules }), this._createSummary()), {
        autoColonies: () => colonyCount(landTilesOf(c.map), c.bots),
      });
      $('crear-reglas').replaceChildren(
        el('label', { class: 'campo' }, el('span', {}, 'Naciones de la IA ', out), bots),
        el('div', { class: 'campo' }, el('span', { text: 'Dificultad' }), dif),
        this._createRules,
      );
    }
    this._createRules.refresh();
  }

  /** «4 plazas humanas · 40 naciones de la IA · 25 colonias» al crear la sala (DEV10). */
  _createSummary() {
    const c = this.create;
    const set = c.ranked ? this._rankedSettings() : { bots: c.bots, mapSize: c.map, rules: c.rules };
    $('crear-plazas-resumen').textContent = seatsSummary({ seats: c.seats, humans: c.seats, bots: set.bots, rules: set.rules, landCount: landTilesOf(set.mapSize || c.map) });
  }

  _seats(d) {
    this.create.seats = Math.max(MIN_HUMANS, Math.min(MAX_HUMANS, this.create.seats + d));
    this._renderCreate();
  }

  _busyCreate(on) {
    this.creating = on;
    const b = $('crear-confirmar');
    b.disabled = on;
    b.textContent = on ? 'Creando sala…' : 'Crear sala';
  }

  /** Crear: una sola sala aunque se pulse dos veces; si falla, se conserva todo y se puede reintentar. */
  async _submitCreate() {
    if (this.creating) return;
    const c = this.create;
    c.name = $('crear-nombre').value.trim() || `Sala de ${this.profile.nombre || 'Trinchera'}`;
    this._busyCreate(true);
    $('crear-error').textContent = '';
    // Las reglas elegidas pasan a ser las del jugador (las de una clasificatoria son fijas)
    if (!c.ranked) {
      rememberConfig(this.profile, 'online', { bots: c.bots, mapa: c.map, dificultad: c.difficulty, reglas: c.rules });
      this.h.onProfileChange?.(false);
    }
    try {
      await this.h.onCreateRoom?.({
        settings: c.ranked ? this._rankedSettings() : { bots: c.bots, mapSize: c.map, difficulty: c.difficulty, rules: { ...c.rules } },
        info: { nombre: c.name, visibilidad: c.visibility, plazas: c.seats },
      });
      $('crear-sala').hidden = true;
    } catch (err) {
      $('crear-error').textContent = `${err && err.message ? err.message : 'No se ha podido crear la sala.'} Revisa la conexión y vuelve a intentarlo.`;
      $('crear-confirmar').textContent = 'Reintentar';
      this.creating = false;
      $('crear-confirmar').disabled = false;
      return;
    }
    this._busyCreate(false);
  }

  // ---------------------------------------------------------------- sala

  showLobby() {
    this._lobbyMode = null;
    this._lobbyPeers = null;
    this._lobbyReady = null;
    $('inicio').hidden = true;
    $('busqueda-pill').hidden = true;
    $('crear-sala').hidden = true;
    if ($('sala').hidden) {
      $('sala').hidden = false;
      this._slideIn($('sala'), 1);
    }
    $('sala-ajustes').hidden = true;
    $('btn-editar-reglas').textContent = 'Editar reglas';
    $('sala-copia').hidden = true;
    delete $('sala-ajustes').dataset.host;
    this._hostDraft = null;
    this._showDraftBar();
    this.pushLayer('sala');
  }

  hideLobby() {
    $('sala').hidden = true;
    this.hideCountdown();
  }

  /** Aviso bajo la cabecera (motivos, errores, reconexión, prueba entre pestañas). */
  _notice(text, tone = '') {
    const n = $('sala-aviso');
    n.hidden = !text;
    n.textContent = text || '';
    n.className = `sala-aviso${tone ? ` ${tone}` : ''}`;
  }

  /**
   * Ficha de invitación: nombre, mapa y plazas, con «Unirme» o el motivo por
   * el que no se puede entrar (llena, empezada, cerrada, otra versión).
   */
  renderEntry(sala, state) {
    this._lobbyMode = 'entrada';
    $('sala-rejilla').hidden = true;
    $('sala-pie').hidden = true;
    $('btn-copiar-enlace').hidden = true;
    const box = $('sala-entrada');
    box.hidden = false;
    const info = state.info || sala.roomInfo();
    $('sala-nombre').textContent = state.info ? info.nombre : 'Invitación a una sala';
    $('sala-codigo').textContent = sala.code.toUpperCase();
    $('sala-visibilidad').textContent = info.visibilidad === 'publica' ? '🌐 Pública' : '🔒 Solo con enlace';
    $('sala-visibilidad').hidden = !state.info;
    const reasons = {
      buscando: 'Buscando sala…',
      llena: 'La sala está llena.',
      empezada: 'La partida ya ha empezado.',
      cerrada: 'La sala no existe, ha caducado o se ha cerrado. Revisa el código o pide un enlace nuevo.',
      version: 'La sala usa otra versión del juego. Comprobando si hay una versión nueva…',
      'version-anfitrion': 'Tu amigo tiene una versión anterior del juego: que recargue la página (y cree la escuadra o la sala otra vez) y vuelve a entrar con el enlace.',
      actualizando: 'Hay una versión nueva del juego: actualizando y volviendo a la invitación…',
      sinred: 'No hay conexión con el servidor de salas. Comprueba tu conexión a internet.',
      error: `No se ha podido abrir la sala.${state.detalle ? ` ${state.detalle}` : ''}`,
    };
    const s = state.settings;
    const parts = [];
    if (s) {
      const card = el('div', { class: 'entrada-mapa' }, this._thumb(s.mapSize, 320), el('span', { class: 'mapa-etiqueta', text: mapLabel(s.mapSize) }));
      const chips = el('div', { class: 'chips-sala' });
      this._chips(chips, s);
      parts.push(card, chips, el('p', { class: 'entrada-plazas', text: `${state.total || 1} de ${state.seats || 4} plazas ocupadas` }));
    }
    if (state.estado === 'lista') {
      parts.push(el('button', { type: 'button', class: 'principal grande', onclick: () => this.h.onEntryJoin?.(), text: 'Unirme' }));
    } else if (state.estado === 'buscando' || state.estado === 'actualizando') {
      parts.push(el('p', { class: 'entrada-buscando', text: reasons[state.estado] }));
    } else {
      parts.push(el('p', { class: 'entrada-motivo', text: reasons[state.estado] || 'No se puede entrar en esta sala.' }));
      const again = ['cerrada', 'sinred', 'error', 'llena', 'version-anfitrion'].includes(state.estado);
      parts.push(
        el(
          'div',
          { class: 'entrada-botones' },
          again ? el('button', { type: 'button', class: 'principal', onclick: () => this.h.onEntryRetry?.(), text: 'Reintentar' }) : null,
          state.estado === 'version' ? el('button', { type: 'button', class: 'principal', onclick: () => location.reload(), text: 'Recargar la página' }) : null,
          el('button', { type: 'button', class: 'secundario', onclick: () => this.h.onLeaveRoom?.(), text: '← Volver a Multijugador' }),
        ),
      );
    }
    box.replaceChildren(...parts);
  }

  /** Vestíbulo de la sala: invitación, mapa y reglas, jugadores, preparación y motivo. */
  renderLobby(sala, kind, status = '') {
    if (!sala) return;
    // Al pasar de la ficha de invitación a la sala, se vuelve arriba
    if (this._lobbyMode !== 'sala') {
      this._lobbyMode = 'sala';
      document.querySelector('#sala .sala-cuerpo').scrollTop = 0;
    }
    $('sala-entrada').hidden = true;
    $('sala-rejilla').hidden = false;
    $('sala-pie').hidden = false;
    $('btn-copiar-enlace').hidden = false;
    // Con invitados remotos (servidor de salas), el enlace; en la prueba entre pestañas o en Claude, el código
    this._inviteLabel = kind === 'mqtt' ? 'Copiar enlace' : 'Copiar código';
    const lbl = $('btn-copiar-enlace').querySelector('span');
    if (!this._copyTimer && lbl.textContent !== this._inviteLabel) lbl.textContent = this._inviteLabel;
    const st = sala.status();
    const info = sala.roomInfo();
    const s = sala.isHost ? sala.settings : sala.hostSettings();
    // Clasificatoria: aspecto de competición, sin código ni enlace (se entra
    // por la cola o por invitación de un amigo)
    const rankedRoom = !!(s && s.clasificatoria);
    $('sala').classList.toggle('sala-competitiva', rankedRoom);
    const section = document.querySelector('#sala .sala-seccion');
    if (section) section.textContent = rankedRoom ? 'Competitivo' : 'Multijugador';
    $('sala-nombre').textContent = rankedRoom ? (info.grupo ? 'Clasificatoria en grupo' : 'Clasificatoria') : info.nombre;
    $('sala-visibilidad').hidden = false;
    $('sala-visibilidad').textContent = info.visibilidad === 'publica' ? '🌐 Pública' : '🔒 Solo con enlace';
    $('sala-codigo').textContent = sala.code.toUpperCase();
    $('sala-red').textContent = kind === 'local' ? 'Prueba entre pestañas' : kind === 'mqtt' ? 'Servidor público' : '';
    if (s) {
      this._paintMapInto($('sala-mapa-img'), s.mapSize);
      $('sala-mapa-nombre').textContent = mapLabel(s.mapSize);
      this._chips($('sala-chips'), s);
      // Quién juega: plazas humanas, naciones de la IA y colonias, por separado (DEV10)
      const seed = REAL_MAPS[s.mapSize] ? '' : ' · mapa generado: la semilla se reparte al empezar';
      $('sala-resumen').textContent = `${seatsSummary({ seats: st.seats, humans: st.total, bots: s.bots, rules: s.rules, landCount: landTilesOf(s.mapSize) })}${seed}`;
    }
    // Jugadores: anfitrión, invitados y plazas libres. Los que acaban de
    // entrar aparecen con una animación y la marca de «listo» da un saltito
    const seen = this._lobbyPeers;
    const wasReady = this._lobbyReady;
    this._lobbyPeers = new Set(st.players.map((p) => p.peer));
    this._lobbyReady = new Set(st.players.filter((p) => p.ready).map((p) => p.peer));
    const claims = sala.rankClaims ? sala.rankClaims() : new Map();
    // Cooperativo: la pareja de cada uno y, con un número impar, quién va en solitario (DEV10)
    const slots = coopSlots(st.players.length, !!(s && s.rules && s.rules.coop));
    const rows = st.players.map((p, i) => {
      const claim = claims.get(p.peer);
      const card = () => this.openPlayerCard({ ...p, rank: claim && Number.isFinite(claim.puntos) ? rankOf(claim.puntos).label : '' }, 'sala');
      const tag = p.host ? ['Anfitrión', 'anfitrion'] : !p.versionOk ? ['Otra versión', 'error'] : p.stale ? ['Reconectando…', 'aviso'] : p.ready ? ['Listo', 'listo'] : ['Preparando', 'preparando'];
      const senal = p.stale ? 'cortada' : SENAL_DE_NIVEL[p.red] || '';
      const fresh = seen && !seen.has(p.peer);
      const pop = wasReady && p.ready && !wasReady.has(p.peer);
      // Lo justo a la vista (emblema, nombre, rango y si está listo); nivel,
      // título y rango completo, en su ficha emergente
      const hasRank = claim && Number.isFinite(claim.puntos);
      const rk = hasRank ? rankOf(claim.puntos) : null;
      const li = el(
        'li',
        {
          // (doc-2.4) En la sala clasificatoria, cada fila con el marco de su liga
          class: `${p.isMe ? 'yo' : ''}${p.stale ? ' desconectado' : ''}${fresh ? ' entra' : ''}${pop ? ' pop' : ''}${rankedRoom ? ` marco-liga liga-${rk ? rk.league.id : 'sin'}` : ''} fila-boton`,
          style: rankedRoom ? `--liga: ${(rk ? rk.league.color : UNRANKED.color).join(', ')}; --liga-osc: ${(rk ? rk.league.dark : UNRANKED.dark).join(', ')}` : null,
          tabindex: '0',
          onclick: card,
          onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), card()),
        },
        el('span', { class: 'sala-escudo' }, emblemCanvas(p.emblem, rankedRoom ? 56 : 34)),
        el('span', { class: 'sala-nombre' }, el('strong', { text: `${p.name}${p.isMe ? ' (tú)' : ''}` }), el('span', { class: 'sala-bajo' }, slots[i] ? el('small', { text: slots[i].solo ? 'Nación en solitario' : `Pareja ${slots[i].pair}` }) : el('small', { class: 'sala-nivel', text: `Nv ${p.level}` }), senalSala(senal))),
        hasRank ? el('span', { class: 'sala-rango', style: `--liga: ${rk.league.color.join(', ')}` }, badgeCanvas(claim.puntos, rankedRoom ? 46 : 22), rankedRoom ? el('small', { text: rk.label }) : null) : rankedRoom ? el('span', { class: 'sala-rango sin', text: 'Sin rango' }) : null,
        el('span', { class: `tag-sala ${tag[1]}`, text: tag[0] }),
        el('span', { class: `check-sala${p.ready ? ' si' : ''}`, 'aria-label': p.ready ? 'Preparado' : 'Sin preparar', text: p.ready ? '✓' : '' }),
      );
      attachTip(li, () => `<div class="rt-cab"><strong class="rt-nombre" style="color:#fff">${esc(p.name)}</strong><div class="rt-fila"><span style="color:${hasRank ? `rgb(${rk.league.color.join(',')})` : '#c9cdd3'}">${esc(hasRank ? rk.label : 'Sin rango')}</span><span class="rt-tipo">Nivel ${p.level}</span></div></div>${p.title ? `<p class="rt-desc">${esc(p.title)}</p>` : ''}${senal ? `<p class="rt-desc">${esc(SENALES[senal].texto())}</p>` : ''}<p class="rt-linea">${esc(tag[0])} · clic para ver su ficha</p>`);
      return li;
    });
    // Las plazas libres, en una sola fila (con 32 plazas, la lista no se alarga)
    const free = st.seats - st.players.length;
    // Clasificatoria: cada plaza libre es una tarjeta que «busca» rival
    if (rankedRoom) for (let i = 0; i < Math.min(free, 12); i++) rows.push(el('li', { class: 'libre buscando', 'aria-hidden': 'true' }, el('span', { class: 'sala-radar' }, el('i'), el('i')), el('small', { text: info.espera > 0 ? 'Buscando…' : 'Plaza libre' })));
    else if (free > 0) rows.push(el('li', { class: 'libre' }, el('span', { class: 'sala-escudo libre', text: '+' }), el('span', { class: 'sala-nombre' }, el('strong', { text: free === 1 ? '1 plaza libre' : `${free} plazas libres` }), el('small', { text: 'Comparte el código o el enlace para que entren' }))));
    $('sala-jugadores').replaceChildren(...rows);
    // Con muchas plazas, filas compactas (y a dos columnas en el ordenador)
    $('sala-jugadores').classList.toggle('muchos', st.players.length > 8);
    $('sala-cuenta').textContent = `${st.total}/${st.seats}`;
    $('sala-cuenta').title = `${st.total} de ${st.seats} plazas ocupadas`;
    // Pie: invitados listos («15/17 invitados listos»), el motivo y la acción (DEV06)
    const guests = st.players.filter((p) => !p.host);
    const guestsReady = guests.filter((p) => p.ready).length;
    $('sala-preparados').textContent = guests.length ? `${guestsReady}/${guests.length} invitado${guests.length === 1 ? '' : 's'} listo${guests.length === 1 ? '' : 's'}` : 'Sin invitados todavía';
    if (sala.isHost) this._seatPicker?.refresh(sala.info.plazas);
    const me = st.players.find((p) => p.isMe);
    const waiting = !me && st.waiting.some((p) => p.isMe);
    const counting = !!sala.countdown;
    $('btn-empezar').hidden = !sala.isHost;
    $('btn-listo').hidden = sala.isHost;
    let motivo = '';
    if (sala.isHost) {
      $('btn-empezar').disabled = !st.canStart || counting;
      $('btn-empezar').textContent = counting ? 'Empezando…' : 'Iniciar partida';
      motivo = st.canStart ? 'Todo listo' : st.blockers[0] || '';
    } else {
      const hostOk = st.host && st.host.presence.version === RULES_FINGERPRINT;
      const ready = !!me && me.ready;
      $('btn-listo').disabled = !me || !hostOk || counting;
      if (ready && wasReady && !wasReady.has(me.peer) && !sinMovimiento()) {
        $('btn-listo').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(0.98)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
      }
      $('btn-listo').textContent = ready ? 'Cancelar listo' : 'Estoy listo';
      $('btn-listo').classList.toggle('secundario', ready);
      $('btn-listo').classList.toggle('principal', !ready);
      motivo = !st.host ? 'Esperando al anfitrión…' : !hostOk ? 'Otra versión del juego: recarga la página' : waiting ? 'La sala está llena' : ready ? 'Esperando a que el anfitrión inicie' : sala.ready ? 'Las reglas han cambiado: revisa y confirma de nuevo' : 'Revisa la configuración y pulsa «Estoy listo»';
    }
    motivo = this._rankedLobby(sala, st, s, motivo);
    $('sala-motivo').textContent = motivo;
    $('sala-motivo').classList.toggle('ok', sala.isHost && st.canStart);
    // Reglas: solo el anfitrión las edita
    $('btn-editar-reglas').hidden = !sala.isHost;
    if (sala.isHost) this._hostEditor(sala, s);
    else {
      $('sala-ajustes').hidden = true;
      delete $('sala-ajustes').dataset.host;
      this._hostDraft = null;
      this._showDraftBar();
    }
    // Invitado: si el anfitrión aplica cambios, se explica qué ha cambiado (DEV10)
    if (!sala.isHost && s) {
      const prev = this._guestSeen;
      if (prev && prev.code === sala.code && prev.rev !== st.rev) {
        const diff = settingsDiff(prev.settings, s, mapLabel);
        if (diff.length) this._changeNote = { text: `El anfitrión ha cambiado: ${diff.join(' · ')}. Revisa y confirma de nuevo.`, until: performance.now() + 20000 };
      }
      this._guestSeen = { code: sala.code, rev: st.rev, settings: JSON.parse(JSON.stringify(s)) };
      if (me && me.ready) this._changeNote = null;
    } else this._changeNote = null;
    const change = this._changeNote && performance.now() < this._changeNote.until ? this._changeNote.text : '';
    // Invitado: el inicio llega en fragmentos (DEV06)
    const syncing = !sala.isHost && sala.sync ? `Sincronizando jugadores (${sala.sync.got}/${sala.sync.total})…` : '';
    // Aviso: lo que se pase, lo que ha cambiado o la prueba entre pestañas
    if (status) this._notice(status, /no |otra versión|perdid|ha salido|llena|cerrad|cancel/i.test(status) ? 'error' : '');
    else if (syncing) this._notice(syncing, 'aviso');
    else if (change) this._notice(change, 'aviso');
    else if (kind === 'local') this._notice('Prueba entre pestañas: solo pueden entrar otras pestañas de este navegador. Copia el código y ábrelo en otra pestaña.', 'aviso');
    else this._notice('');
  }

  /**
   * Sala clasificatoria en línea: la espera de 30 s a que entren más
   * jugadores (cuenta atrás con aro y plazas) y, en la de amigos, invitar y
   * «Buscar rivales». Devuelve el texto del pie (el motivo).
   */
  _rankedLobby(sala, st, s, motivo) {
    const info = sala.roomInfo ? sala.roomInfo() : sala.info;
    const ranked = !!(s && s.clasificatoria);
    const group = ranked && !!info.grupo;
    const waiting = ranked && info.espera > 0;
    const box = $('sala-clasif');
    box.hidden = !(waiting || group);
    $('sala-amigos').hidden = !(group && sala.isHost && !waiting);
    $('btn-rivales').hidden = !(group && sala.isHost && !waiting);
    $('btn-rivales').disabled = !!sala.countdown;
    if (ranked && (waiting || group) && sala.isHost) $('btn-empezar').hidden = true;
    // Plazas: un punto por plaza, lleno si hay alguien
    $('sc-plazas').replaceChildren(...Array.from({ length: Math.min(st.seats, 12) }, (_, i) => el('i', { class: i < st.total ? 'lleno' : '' })));
    const paint = () => {
      const left = Math.max(0, (info.espera || 0) - Date.now());
      const secs = Math.ceil(left / 1000);
      box.classList.toggle('espera', waiting);
      if (waiting) {
        $('sc-segundos').textContent = String(secs);
        $('sc-aro').style.setProperty('--p', Math.min(1, left / LOBBY_WAIT_MS).toFixed(3));
        $('sc-titulo').textContent = secs > 0 ? `La partida empieza en ${secs} s` : 'Empezando…';
        $('sc-texto').textContent = st.total >= st.seats ? 'Sala llena' : `Buscando más jugadores de tu rango · ${st.total}/${st.seats}`;
      } else {
        $('sc-segundos').textContent = '👥';
        $('sc-aro').style.setProperty('--p', '1');
        $('sc-titulo').textContent = 'Clasificatoria con amigos';
        $('sc-texto').textContent = sala.isHost ? 'Invita a tus amigos y pulsa «Buscar rivales»: completamos la sala con jugadores de rango parecido durante 30 s.' : 'Esperando a que el anfitrión busque rivales…';
      }
      return left;
    };
    paint();
    clearInterval(this._esperaTimer);
    if (waiting) {
      this._esperaTimer = setInterval(() => {
        if ($('sala').hidden || paint() <= 0) clearInterval(this._esperaTimer);
      }, 250);
    }
    // Amigos: la lista se pide al abrirse y cada 10 s
    if (!$('sala-amigos').hidden && (!this._amigosAt || performance.now() - this._amigosAt > 10000)) {
      this._amigosAt = performance.now();
      this.h.onInvitePicker?.($('sala-amigos-lista'));
    } else if ($('sala-amigos').hidden) this._amigosAt = 0;
    if (!ranked) return motivo;
    if (waiting) return sala.isHost ? 'Empieza sola al acabar la cuenta atrás (o al llenarse)' : motivo;
    if (group && sala.isHost) return st.total > 1 ? `${st.total - 1} amigo${st.total === 2 ? '' : 's'} en tu grupo` : 'Aún estás solo: invita a alguien o busca rivales';
    return motivo;
  }

  /**
   * Editor del anfitrión, con los mismos controles que «Crear sala» (DEV10).
   * Nombre, visibilidad y plazas se aplican al momento: no cambian la
   * partida. Mapa, naciones, dificultad y reglas se editan sobre un borrador:
   * «Aplicar cambios» los manda de una vez (una sola revisión: los invitados
   * confirman de nuevo y se cancela la cuenta atrás) y «Descartar» vuelve a lo
   * que hay aplicado. Las reglas de la IA no se tocan.
   */
  _hostEditor(sala, s) {
    const box = $('sala-ajustes');
    if (box.dataset.host) return;
    box.dataset.host = '1';
    this._hostSala = sala;
    const info = sala.info;
    const name = el('input', { maxlength: '28', value: info.nombre, 'aria-label': 'Nombre de la sala' });
    name.addEventListener('change', () => this.h.onRoomInfo?.({ nombre: name.value.trim() || info.nombre }));
    const vis = el('div', { class: 'segmentos visibilidad', role: 'radiogroup', 'aria-label': 'Visibilidad' });
    segmented(vis, [['enlace', '🔒 Solo con enlace'], ['publica', '🌐 Pública']], info.visibilidad, (v) => this.h.onRoomInfo?.({ visibilidad: v }));
    const seats = seatPicker(info.plazas, () => sala.minSeats(), (v) => this.h.onRoomInfo?.({ plazas: v }));
    this._seatPicker = seats;
    if (s.clasificatoria) {
      // Clasificatoria: solo nombre, visibilidad y plazas
      box.replaceChildren(
        el('p', { class: 'nota', text: 'Sala clasificatoria: el mapa, las naciones de la IA y las reglas son fijos.' }),
        el('label', { class: 'campo' }, el('span', { text: 'Nombre de la sala' }), name),
        el('div', { class: 'fila-2' }, el('div', { class: 'campo' }, el('span', { text: 'Visibilidad' }), vis), el('div', { class: 'campo' }, el('span', { text: 'Plazas' }), seats)),
      );
      return;
    }
    const draft = (this._hostDraft = { bots: Math.min(ONLINE_MAX_BOTS, s.bots), mapSize: s.mapSize, difficulty: s.difficulty, rules: { ...DEFAULT_RULES, ...migrateRules(s.rules) } });
    const maps = el('div', { class: 'crear-mapas', 'aria-label': 'Mapa' });
    mapPicker(maps, draft.mapSize, (id) => {
      draft.mapSize = id;
      this._draftChanged();
    });
    const dif = el('div', { class: 'segmentos', role: 'radiogroup', 'aria-label': 'Dificultad' });
    segmented(dif, Object.entries(DIFFICULTY), draft.difficulty, (v) => {
      draft.difficulty = v;
      this._draftChanged();
    });
    const botsOut = el('strong', { id: 'sala-out-bots', text: String(draft.bots) });
    const bots = el('input', { id: 'sala-bots', type: 'range', min: '0', max: String(ONLINE_MAX_BOTS), value: String(draft.bots) });
    bots.addEventListener('input', () => {
      draft.bots = Number(bots.value);
      botsOut.textContent = bots.value;
      this._draftChanged();
    });
    const rulesSlot = el('div', { class: 'sala-reglas' });
    const mountRules = () => {
      this._rulesSala = rulesEditor('sala', draft.rules, () => this._draftChanged(), {
        autoColonies: () => colonyCount(landTilesOf(draft.mapSize || 'mundo'), draft.bots),
      });
      rulesSlot.replaceChildren(this._rulesSala);
      this._rulesSala.refresh();
    };
    mountRules();
    // Restablecer cambia el borrador; hay que aplicarlo para que cuente
    const reset = el('button', { type: 'button', class: 'btn-mini', text: 'Restablecer reglas', title: 'Vuelve a las reglas por defecto en el borrador (se aplican con «Aplicar cambios»)' });
    reset.addEventListener('click', () => {
      for (const k of Object.keys(draft.rules)) delete draft.rules[k];
      Object.assign(draft.rules, DEFAULT_RULES);
      mountRules();
      this._draftChanged();
    });
    box.replaceChildren(
      el('p', { class: 'nota', text: 'El nombre, la visibilidad y las plazas cambian al momento. El mapa, las naciones, la dificultad y las reglas se aplican juntos con «Aplicar cambios»: entonces los invitados confirman de nuevo.' }),
      el('label', { class: 'campo' }, el('span', { text: 'Nombre de la sala' }), name),
      el('div', { class: 'fila-2' }, el('div', { class: 'campo' }, el('span', { text: 'Visibilidad' }), vis), el('div', { class: 'campo' }, el('span', { text: 'Plazas' }), seats)),
      el('div', { class: 'campo' }, el('span', { text: 'Mapa' }), maps),
      el('div', { class: 'fila-2' },
        el('label', { class: 'campo' }, el('span', {}, 'Naciones de la IA ', botsOut), bots),
        el('div', { class: 'campo' }, el('span', { text: 'Dificultad' }), dif)),
      rulesSlot,
      el('div', { class: 'borrador-extra' }, reset),
    );
    this._draftChanged();
  }

  /** Lo que el borrador cambia respecto de lo aplicado (barra con Aplicar y Descartar). */
  _draftChanged() {
    const sala = this._hostSala;
    const draft = this._hostDraft;
    if (!sala || !draft || !$('sala-borrador')) return;
    this._rulesSala?.refresh();
    const diff = sala.isHost ? settingsDiff(sala.settings, draft, mapLabel) : [];
    this._showDraftBar(diff);
  }

  /** Pie de la sala con cambios sin aplicar: el texto y Descartar / Aplicar en lugar de «Iniciar partida». */
  _showDraftBar(diff = []) {
    const on = diff.length > 0;
    $('sala-borrador').hidden = !on;
    $('sala-borrador-texto').textContent = on ? `Sin aplicar: ${diff.join(' · ')}.` : '';
    $('sala-pie').classList.toggle('con-borrador', on);
  }

  /** ¿Hay cambios del anfitrión sin aplicar? (no se puede empezar con ellos a medias) */
  draftPending() {
    const sala = this._hostSala;
    return !!(sala && sala.isHost && this._hostDraft && settingsDiff(sala.settings, this._hostDraft).length);
  }

  /** Aplica el borrador de una vez: una revisión, y se guarda como la configuración de las salas. */
  _applyDraft() {
    const d = this._hostDraft;
    if (!d || !this.draftPending()) return;
    const settings = { bots: d.bots, mapSize: d.mapSize, difficulty: d.difficulty, rules: { ...d.rules } };
    rememberConfig(this.profile, 'online', { bots: d.bots, mapa: d.mapSize, dificultad: d.difficulty, reglas: d.rules });
    this.h.onProfileChange?.(false);
    this.h.onRoomSettings?.(settings);
    this._draftChanged();
  }

  /** Descarta el borrador: el editor vuelve a lo que hay aplicado. */
  _discardDraft() {
    const sala = this._hostSala;
    if (!sala) return;
    delete $('sala-ajustes').dataset.host;
    this._hostEditor(sala, sala.settings);
  }

  /** Cuenta atrás grande sobre la sala (ms) o la quita (null). */
  showCountdown(ms) {
    const box = $('sala-cuenta-atras');
    clearInterval(this._cdTimer);
    const end = performance.now() + ms;
    const num = $('sala-cuenta-num');
    const paint = () => {
      const left = Math.max(0, end - performance.now());
      const txt = String(Math.max(1, Math.ceil(left / 1000)));
      if (num.textContent !== txt) {
        num.textContent = txt;
        this.h.sound?.('cuenta');
        // Cada cifra entra girando
        if (!sinMovimiento()) num.animate?.([{ transform: 'perspective(400px) rotateX(-90deg)', opacity: 0 }, { transform: 'perspective(400px) rotateX(12deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'ease-out' });
      }
      if (left <= 0) clearInterval(this._cdTimer);
    };
    num.textContent = '';
    box.hidden = false;
    paint();
    this._cdTimer = setInterval(paint, 100);
  }

  hideCountdown() {
    clearInterval(this._cdTimer);
    $('sala-cuenta-atras').hidden = true;
  }

  /**
   * Tu partida pública (en su tarjeta de la portada y en el aviso flotante):
   * `sala` null al salir o al empezar. opts: { lobby, estado, status }.
   */
  renderPublic(sala, { lobby = null, estado = 'dentro', status = '' } = {}) {
    this.pubUI?.setRoom(sala, lobby, { estado, status });
    this._renderPill();
  }

  /** Enlace copiado o, si el portapapeles falla, el enlace a la vista para seleccionarlo. */
  showCopy(ok, link) {
    if (ok) {
      const b = $('btn-copiar-enlace');
      const label = b.querySelector('span');
      label.textContent = '¡Copiado!';
      clearTimeout(this._copyTimer);
      this._copyTimer = setTimeout(() => {
        this._copyTimer = null;
        label.textContent = this._inviteLabel || 'Copiar enlace';
      }, 1800);
      $('sala-copia').hidden = true;
      return;
    }
    $('sala-copia').hidden = false;
    $('sala-enlace').value = link;
    $('sala-enlace').focus();
    $('sala-enlace').select();
  }
}

/**
 * El cofre de monedas de Progreso (doc-2.5), dibujado aquí: caja de madera
 * con flejes dorados, tapa abombada (se abre con la clase `abierto`), el
 * interior con monedas y su luz, rayos y chispas (cuando está lleno).
 */
