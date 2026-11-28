// Pantallas de inicio: jugar (IA y multijugador), perfil, apariencia, logros,
// clasificación, y la sala de espera del multijugador.
import { BUILDINGS, CONFIG, DEFAULT_RULES, GOLD_STEPS, MAP_SIZES, REAL_MAPS, RES, TIME_LIMITS, TRUCE_MINS, WIN_SHARES, colonyCount, mapLabel, migrateRules, unlockLevel } from './config.js';
import { PROFILES } from './mecanicas.js';
import { DEFAULT_SEATS, MAX_ONLINE_BOTS, MIN_HUMANS, RULES_FINGERPRINT, SEAT_SHORTCUTS, VALIDATED_SEATS } from './multiplayer.js';
import { REAL_MAP_DATA } from './mapas-reales.js';
import { loadMapData } from './mapas-carga.js';
import { configSummary, replayPlan } from './repeticion.js';
import { decodeRelief, generateMap, markRivers } from './map.js';
import { RIVERS } from './rios.js';
import { paintMapPreview } from './terreno.js';
import { CoverArt } from './portada.js';
import { drawHeroScene, drawModeArt, drawNewsArt } from './ilustraciones.js';
import { hexToRgb } from './colors.js';
import { FLAG_CATALOG } from './banderas-extra.js';
import { PATTERN_FNS, drawBuildingReal, drawCapitalEmblem, drawEmblem, drawFrame, drawMedallion, drawPointIcon, flagCss, flagName } from './icons.js';
import { POI, POI_TYPES } from './estrategia.js';
import { EMOJI_ITEMS } from './emojis.js';
import { LUGARES, lugarSpan } from './lugares.js';
import { drawTransport, drawWarship } from './barcos.js';
import { drawMissileSprite } from './fx.js';
import { formatNumber, formatPercent, formatTime } from './format.js';
import { abrirDialogo, cerrarDialogo, contar, llenarAlVer, mostrar, ocultar, rodar, sinMovimiento, teclasGrupo } from './movimiento.js';
import { abrirGuia } from './guia.js';
import { errorReport } from './errores.js';
import { drawChart, drawSparkline } from './resumen.js';
import { LEAGUES, PLACEMENT_GAMES, RANKED_AI, RANKED_ROOM, aiDifficultyFor, badgeCanvas, drawBadge, inPlacement, paintBadge, pointsFromMmr, rankOf, rankText, seasonEnd, seasonName, seasonReward } from './rangos.js';
import {
  ACHIEVEMENTS, BANNERS, DAILY, DAILY_BONUS, FRAMES, NAME_COLORS, PATTERNS, SHAPES, SYMBOLS, TITLES, WEEKLY, WEEKLY_BONUS, ensureWeekly,
  achievementProgress, buyItem, defaultProfile, ensureDaily, grantAchievement, hasAchievement, isUnlocked, itemKey, levelInfo, nameColorOf, rememberConfig, rewardsOf, titleName, unlockText,
  CHEST_COINS, CHEST_MS, chestState, collectChest,
} from './profile.js';
import { coopSlots, seatsSummary, settingsDiff } from './configurador.js';
import { BOMB_SKINS, BUILDING_SKINS, SHIP_SKINS, rarityOf, skinLook } from './skins.js';
import { ACH_CATEGORIES, achCategory, achPoints, attachTip, esc, hideTip, itemTipHtml } from './rpg.js';
import { LOBBY_WAIT_MS } from './emparejamiento.js';
import { SECTIONS, sectionKeys } from './ajustes.js';
import { SettingsUI } from './ajustes-ui.js';
import { BadgeShine, SQUAD, emptySlot, memberCard, renderPlGuide } from './competitivo-ui.js';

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
/** Pestañas de la colección (Aspecto). */
const COL_TABS = [
  ['emblema', 'Emblema'], ['marco', 'Marco'], ['estandarte', 'Estandarte'], ['patron', 'Patrón'], ['nombre', 'Nombre'], ['titulo', 'Título'], ['edificios', 'Edificios'], ['barcos', 'Barcos'], ['bombas', 'Bombas'], ['emoji', 'Emojis'],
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
  capital: { name: 'Fundar capital', text: 'Tu primer edificio: murallas, banco de tropas y escudo antimisiles. Sin ella no construyes nada', price: 'Gratis', detail: 'Al empezar la conquista, pulsa «Fundar capital» y elige dónde, dentro de tu territorio. Lejos de la frontera es más difícil de tomar; si cae, la corte se traslada con la mitad de sus mejoras.' },
  capUp: { name: 'Mejorar la capital', text: '+20 % de oro, más banco y murallas más fuertes por nivel (hasta 12)', price: '150k oro + tropas' },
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
  { tag: 'Partida', title: 'Tu ayuntamiento abre el camino', text: 'Ya no hay pueblos: cada nivel del ayuntamiento desbloquea edificios (ciudad y puesto al 1, puerto al 2, fábrica al 4, antimisiles al 5, silo y bomba atómica al 6, bomba H al 8 y MIRV al 12), y su panel lo enseña en un camino de niveles. Puedes mudarlo gratis (luego, 3 minutos de espera). El suelo cuenta: la hierba se conquista antes que la roca o la nieve. Se gana con el 50 % del mundo, los puestos enemigos que tomas se derriban y las bombas dejan una zona arrasada que hay que reconquistar.', art: 1 },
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

/** Iconos de las fichas de estadísticas del perfil (16×16, trazo). */
const statIcon = (d, fill = false) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'}/></svg>`;
const STAT_ICONS = {
  bandera: statIcon('M4 14.5V2M4 2.5h8l-2 3 2 3H4'),
  copa: statIcon('M5 2.5h6v3.2a3 3 0 0 1-6 0zM5 3.5H2.8a2.2 2.2 0 0 0 2.4 3M11 3.5h2.2a2.2 2.2 0 0 1-2.4 3M8 8.7v3M5.5 13.5h5'),
  diana: statIcon('M8 14A6 6 0 1 1 8 2a6 6 0 0 1 0 12M8 10.8a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6M8 8.2v-.4'),
  espadas: statIcon('M3 13 11 5M5 14l8-8M10.5 3.5l3-1-1 3M2 11.5l2.5 2.5'),
  mapa: statIcon('M1.8 4 6 2.3l4 1.6 4.2-1.6v9.7L10 13.7l-4-1.6-4.2 1.6zM6 2.3v9.8M10 3.9v9.8'),
  rayo: statIcon('M9 1.5 3.5 9H8l-1 5.5L12.5 7H8z'),
  reloj: statIcon('M8 14A6 6 0 1 1 8 2a6 6 0 0 1 0 12M8 4.8V8l2.3 1.5'),
  castillo: statIcon('M2.5 14V6.5h2v1.8h1.6V6.5h3.8v1.8h1.6V6.5h2V14zM6.5 14v-2.5a1.5 1.5 0 0 1 3 0V14'),
  manos: statIcon('M1.5 7.5 4 5l3 1.5 2.5-1.5 5 2.5M4 5v4l3 3 1.5-1M7 6.5 5.5 8.5l2 1.5M14.5 7.5 12 10l-2 1.5'),
  globo: statIcon('M8 14A6 6 0 1 1 8 2a6 6 0 0 1 0 12M2 8h12M8 2c-2 2-2.6 4-2.6 6S6 12 8 14c2-2 2.6-4 2.6-6S10 4 8 2'),
  podio: statIcon('M1.5 14h13M2.5 14V9.5h3.6V14M6.1 14V6h3.8v8M9.9 14v-6h3.6v6'),
  medalla: statIcon('M5.5 1.5 8 6l2.5-4.5M8 15a4 4 0 1 1 0-8 4 4 0 0 1 0 8M8 9.4v2.2'),
  escudo: statIcon('M8 1.8 13.5 4v4c0 3.2-2.4 5.3-5.5 6.4C4.9 13.3 2.5 11.2 2.5 8V4z'),
  check: statIcon('M8 14A6 6 0 1 1 8 2a6 6 0 0 1 0 12M5.3 8.2l1.9 1.9 3.6-3.8'),
  moneda: statIcon('M8 14.2A6.2 6.2 0 1 1 8 1.8a6.2 6.2 0 0 1 0 12.4M8 4.5v7M10 5.8c-.5-.6-1.2-.9-2-.9-1.2 0-2 .6-2 1.5 0 2 4 1 4 3.1 0 .9-.9 1.6-2.1 1.6-.9 0-1.7-.4-2.1-1'),
};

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

/**
 * Datos de un mapa real ya decodificados (terreno, relieve y ríos). Los que
 * se usan sin parar (el mundo y Europa, en la portada y los dibujos) se
 * guardan; para una miniatura se decodifica, se pinta y se suelta: con doce
 * mapas reales, guardarlos todos eran decenas de MB en el móvil.
 */
const realCache = new Map();
/** Llama a `fn` cuando estén los mapas (en la web llegan aparte; si falla la descarga, se reintenta). */
function whenMaps(fn) {
  loadMapData().then(fn, () => setTimeout(() => whenMaps(fn), 2000));
}
function decodePreview(id) {
  const data = REAL_MAP_DATA[id];
  const { w, h } = data;
  const terrain = new Uint8Array(w * h);
  const bin = atob(data.rle);
  for (let k = 0, i = 0; k < bin.length; k++) {
    const b = bin.charCodeAt(k);
    terrain.fill(b >> 6, i, i + (b & 63) + 1);
    i += (b & 63) + 1;
  }
  const mid = data.lat ? (((data.lat[0] + data.lat[1]) / 2) * Math.PI) / 180 : 0;
  const tileKm = data.lon ? ((data.lon[1] - data.lon[0]) * 111 * Math.max(0.3, Math.cos(mid))) / w : 5;
  return { w, h, terrain, relief: data.relief ? decodeRelief(data.relief) : null, tileKm, countries: data.countries, lat: data.lat || null, river: markRivers(w, h, terrain, RIVERS[id] || []) };
}
function realPreviewData(id) {
  let d = realCache.get(id);
  if (!d) realCache.set(id, (d = decodePreview(id)));
  return d;
}

/** Casillas de tierra de un mapa (para calcular las colonias automáticas sin cargarlo). */
const landCache = new Map();
function landTilesOf(id) {
  if (landCache.has(id)) return landCache.get(id);
  let n = 0;
  if (REAL_MAP_DATA[id] && !REAL_MAP_DATA[id].rle) {
    // (en la web, antes de que llegue el terreno: una estimación, sin guardarla)
    return Math.round(REAL_MAP_DATA[id].w * REAL_MAP_DATA[id].h * 0.3);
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
function mapThumb(id, width = 168) {
  let data;
  if (REAL_MAP_DATA[id]) data = realCache.get(id) || decodePreview(id);
  else {
    const size = MAP_SIZES[id];
    const map = generateMap(Math.round(size.w / (3 * RES)), Math.round(size.h / (3 * RES)), 7 + Object.keys(MAP_SIZES).indexOf(id));
    data = { w: map.width, h: map.height, terrain: map.terrain, relief: map.relief, tileKm: map.tileKm * 3, river: map.river };
  }
  const height = Math.round((width * data.h) / data.w);
  const c = el('canvas', { width, height, 'aria-hidden': 'true' });
  paintMapPreview(c, data);
  return c;
}

/** Miniaturas ya pintadas (una por mapa y ancho): se copian en vez de rehacerlas. */
const thumbCache = new Map();
function thumbSource(id, width) {
  const key = `${id}:${width}`;
  let src = thumbCache.get(key);
  if (!src) {
    // (en la web, si los mapas aún no han llegado, un mapa aleatorio de momento, sin guardarlo)
    if (REAL_MAP_DATA[id] ? !REAL_MAP_DATA[id].rle : !MAP_SIZES[id] && !REAL_MAP_DATA.mundo?.rle) return mapThumb('mediano', width);
    src = mapThumb(REAL_MAP_DATA[id] || MAP_SIZES[id] ? id : 'mundo', width);
    thumbCache.set(key, src);
  }
  return src;
}
function thumbCopy(id, width) {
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
function lazyThumb(id, width, first = false) {
  if (thumbCache.has(`${id}:${width}`)) return thumbCopy(id, width);
  const c = el('canvas', { width, height: Math.round(width * thumbRatio(id)), 'aria-hidden': 'true', class: 'por-pintar' });
  const job = { id, width, c };
  if (first) thumbQueue.unshift(job);
  else thumbQueue.push(job);
  pumpThumbs();
  return c;
}
function pumpThumbs() {
  if (thumbPumping || !thumbQueue.length) return;
  thumbPumping = true;
  const idle = typeof requestIdleCallback === 'function' ? (fn) => requestIdleCallback(fn, { timeout: 1200 }) : (fn) => setTimeout(fn, 40);
  idle(() => {
    thumbPumping = false;
    const job = thumbQueue.shift();
    if (job) {
      try {
        const src = thumbSource(job.id, job.width);
        if (job.c.height !== src.height) job.c.height = src.height;
        job.c.getContext('2d').drawImage(src, 0, 0);
        job.c.classList.remove('por-pintar');
      } catch (err) {
        console.warn('Miniatura de mapa', job.id, err);
      }
    }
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
  drawEmblem(c.getContext('2d'), emblem, size, size, size * 1.9);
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
const PAGES = new Set(['competitivo', 'crear', 'multijugador', 'clasificacion', 'clan']);
/** A dónde vuelve cada página si no hay historial (y qué pestaña se marca mientras tanto). */
const PARENT = { competitivo: 'jugar', crear: 'jugar', multijugador: 'jugar', clasificacion: 'competitivo', clan: 'jugar' };
/** Dirección de cada sección o página (#/competitivo…; el inicio, sin nada). */
const SLUG = { jugar: '', logros: 'progreso', perfil: 'perfil', arsenal: 'arsenal', ajustes: 'ajustes', competitivo: 'competitivo', crear: 'crear', multijugador: 'multijugador', clasificacion: 'clasificacion', clan: 'clan' };

/** Sección o página de una dirección (#/competitivo → 'competitivo'), o null. */
export function viewFromHash(hash = typeof location !== 'undefined' ? location.hash : '') {
  const slug = String(hash || '').replace(/^#\/?/, '').split('/')[0];
  if (!slug) return null;
  for (const [view, sl] of Object.entries(SLUG)) if (sl === slug) return view;
  return null;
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
    this.view = 'jugar';
    this.table = 'rangos';
    this.ladder = { available: false, rows: [], error: '', myId: null, source: '' };
    this.global = { available: false, rows: [], error: '', stale: false, myId: null };
    this.rooms = [];

    const nav = document.querySelector('.ini-pestanas');
    for (const tab of nav.querySelectorAll('[data-vista]')) {
      tab.setAttribute('aria-controls', `vista-${tab.dataset.vista}`);
      tab.addEventListener('click', () => this.go(tab.dataset.vista));
    }
    for (const sec of document.querySelectorAll('.vista[data-vista]')) sec.id ||= `vista-${sec.dataset.vista}`;
    teclasGrupo(nav, '[role="tab"]');
    // Subrayado de la pestaña activa: se desliza de una a otra
    this._underline = el('span', { class: 'ini-subrayado', 'aria-hidden': 'true' });
    nav.append(this._underline);
    nav.classList.add('con-subrayado');
    requestAnimationFrame(() => this._moveUnderline(false));
    document.fonts?.ready.then(() => this._moveUnderline(false));
    window.addEventListener('resize', () => this._moveUnderline(false));
    $('chip-perfil').addEventListener('click', () => this.go('perfil'));
    // Páginas: «← Volver», enlaces a otras páginas y el botón atrás del navegador o del móvil
    for (const b of document.querySelectorAll('#inicio [data-volver]')) b.addEventListener('click', () => this.back());
    for (const b of document.querySelectorAll('#inicio [data-pagina]')) b.addEventListener('click', () => this.go(b.dataset.pagina));
    window.addEventListener('popstate', (e) => this._onPop(e.state));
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
    if (first && first !== 'jugar') this.view = first;
    histOp('replaceState', { trinchera: true, vista: this.view, n: 0 }, SLUG[this.view] ?? '');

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
        setTimeout(() => {
          // Europa, el Mediterráneo y Oriente Próximo (a la derecha de la portada, tras la línea dorada)
          this.cover = new CoverArt(cover, realPreviewData('mundo'), { crop: { x0: 0.415, x1: 0.655, y0: 0.085 }, labelFrom: 0.2 });
          if (!$('inicio').hidden) this.cover.start();
        }, 60),
      );
    }
    // Ilustraciones de la portada y de las tarjetas de modo (después del primer pintado)
    whenMaps(() => setTimeout(() => this._paintArt(), 30));
    // La escena de la portada se repinta solo si cambia de tamaño (antes se
    // pintaba al arrancar con una altura provisional, se quedaba estirada y se
    // repintaba, con su tirón, cada vez que se volvía a «Jugar»)
    const hero = $('heroe-escena');
    let resizeTimer = 0;
    const repaint = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => this._paintHero(), 120);
    };
    if (hero && typeof ResizeObserver === 'function') new ResizeObserver(repaint).observe(hero);
    else window.addEventListener('resize', repaint);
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
    });
    $('aj-tutorial').addEventListener('click', () => this.h.onTutorial?.());
    $('aj-guia').addEventListener('click', () => abrirGuia());
    $('btn-guia').addEventListener('click', () => abrirGuia());
    $('aj-restablecer').addEventListener('click', () => abrirDialogo($('dialogo-restablecer'), { foco: '[data-cerrar]' }));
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
    $('cp-buscar').addEventListener('click', () => this._findMatch());
    $('cp-ver-pl').addEventListener('click', () => $('cp-pl-guia').scrollIntoView({ behavior: sinMovimiento() ? 'auto' : 'smooth', block: 'start' }));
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
    $('bp-ir').addEventListener('click', () => this.go('competitivo'));
    $('bp-cancelar').addEventListener('click', () => this.h.onFindMatch?.());
    $('btn-repetir').addEventListener('click', () => this._replay());
    $('btn-tutorial').addEventListener('click', () => this.h.onTutorial?.());
    $('novedades-todas').addEventListener('click', () => this._allNews());
    for (const b of document.querySelectorAll('[data-ir]')) {
      if (b.id !== 'chip-perfil') b.addEventListener('click', () => this.go(b.dataset.ir));
    }
    this._buildArsenal();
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
    $('in-emb-fondo').addEventListener('input', () => {
      this.profile.emblema.bg = $('in-emb-fondo').value;
      this._profileChanged();
    });
    $('in-emb-figura').addEventListener('input', () => {
      this.profile.emblema.fg = $('in-emb-figura').value;
      this._profileChanged();
    });

    // Perfil: sub-pestañas Resumen y Aspecto
    this.profileTab = 'resumen';
    for (const b of document.querySelectorAll('#perfil-pestanas [data-perfil]')) b.addEventListener('click', () => this._profileTab(b.dataset.perfil));
    teclasGrupo($('perfil-pestanas'), '[role="tab"]');
    $('ir-aspecto').addEventListener('click', () => this._profileTab('aspecto'));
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
  go(view, { replace = false } = {}) {
    if (view === 'apariencia') {
      this._profileTab('aspecto', false);
      view = 'perfil';
    }
    if (view === 'online') view = 'multijugador';
    if (!document.querySelector(`.vista[data-vista="${view}"]`)) view = 'jugar';
    const cur = history.state && history.state.trinchera ? history.state : null;
    const same = !replace && cur && cur.vista === view && !cur.capa;
    const n = cur ? cur.n || 0 : 0;
    histOp(replace || same ? 'replaceState' : 'pushState', { trinchera: true, vista: view, n: replace || same ? n : n + 1 }, SLUG[view]);
    this.setView(view);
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
    if (cur.n > 0) history.back();
    else histOp('replaceState', { trinchera: true, vista: this.view, n: 0 }, SLUG[this.view]);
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

  /** Escena de la portada y dibujos de las tarjetas de modo. */
  _paintArt() {
    this._paintHero();
    this._paintBackdrop();
    const data = { world: realPreviewData('mundo'), europe: realPreviewData('europa'), badge: this._badgePainter() };
    // A la densidad de la pantalla (tope 2): nítidas en móviles y pantallas retina
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const card of document.querySelectorAll('.modo[data-modo]')) {
      const c = card.querySelector('.modo-arte');
      if (!c) continue;
      c.width = Math.round(360 * dpr);
      c.height = Math.round(200 * dpr);
      c._escala = dpr;
      drawModeArt(card.dataset.modo, c, data);
    }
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

  /** La escena al atardecer, al tamaño real de la portada (nítida en pantallas densas). */
  _paintHero() {
    const c = $('heroe-escena');
    if (!c || !c.clientWidth) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(c.clientWidth * dpr);
    const H = Math.round(c.clientHeight * dpr);
    if (c.width === W && c.height === H && c._painted) return;
    c.width = W;
    c.height = H;
    const narrow = c.clientWidth < 700;
    drawHeroScene(c.getContext('2d'), W, H, 0, narrow ? 0.7 : 0.5);
    c._painted = true;
  }

  /** Resumen de la partida contra la IA (barra de abajo) y de sus reglas (cabecera de «Reglas avanzadas»). */
  _syncSummaryIA() {
    const c = this.choice;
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
      this.renderPatterns();
      this.renderAppearance();
      this.renderPreview();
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
    this.renderMissions();
    this.renderLastGame();
  }

  /** Misiones diarias en la portada (los mismos retos que en «Progreso»). */
  renderMissions() {
    const p = this.profile;
    const d = ensureDaily(p);
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const mins = Math.max(1, Math.round((midnight - now) / 60000));
    $('misiones-reloj').textContent = `⏱ ${Math.floor(mins / 60)} h ${mins % 60} min`;
    const items = d.retos.flatMap((id) => {
      const r = DAILY.find((x) => x.id === id);
      if (!r) return [];
      const prog = Math.min(r.need, d.progreso[id] || 0);
      const done = !!d.hechos[id];
      return el(
        'li',
        { class: done ? 'hecha' : '' },
        el('span', { class: 'mision-check', 'aria-hidden': 'true', text: done ? '✓' : '' }),
        el('span', { class: 'mision-nombre' }, r.name, r.perfil ? el('small', { class: 'mision-perfil', title: 'En Clásico (el de Partida rápida) no se puede cumplir', text: ` · solo en ${PROFILES[r.perfil]?.name || r.perfil}` }) : null),
        el('span', { class: 'mision-prog', text: `${prog}/${r.need}` }),
        el('b', { class: 'mision-premio', text: `🪙 ${r.coins}` }),
        el('span', { class: 'mision-barra llena-al-ver', 'aria-hidden': 'true' }, el('span', { style: `--p:${(prog / r.need).toFixed(3)}` })),
      );
    });
    const doneCount = d.retos.filter((id) => d.hechos[id]).length;
    items.push(
      el(
        'li',
        { class: `mision-bonus${d.bonus ? ' hecha' : ''}` },
        el('span', { class: 'mision-check', 'aria-hidden': 'true', text: d.bonus ? '✓' : '★' }),
        el('span', { class: 'mision-nombre', text: d.bonus ? '¡Las tres hechas!' : 'Completa las tres' }),
        el('span', { class: 'mision-prog', text: `${doneCount}/3` }),
        el('b', { class: 'mision-premio', text: `🪙 ${DAILY_BONUS}` }),
      ),
    );
    $('misiones-lista').replaceChildren(...items);
    llenarAlVer($('misiones-lista'));
  }

  /** Tarjeta de la última partida: mapa, resultado y «jugar otra vez». */
  renderLastGame() {
    const g = this.profile.historial[0];
    const box = $('ultima-partida');
    if (!g) {
      box.replaceChildren(
        el('p', { class: 'nota', text: 'Aún no has terminado ninguna partida. ¡Empieza la primera!' }),
        el('button', { type: 'button', class: 'secundario', onclick: () => this._mode('rapida'), text: 'Partida rápida' }),
      );
      return;
    }
    const win = g.resultado.startsWith('victoria');
    const key = `${g.mapa}|${g.fecha}`;
    if (box.dataset.clave === key) return;
    box.dataset.clave = key;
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
      ...this._replayButtons(g),
    );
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
      const label = plan?.kind === 'online' ? 'Ir a Multijugador' : plan?.kind === 'tutorial' ? 'Repetir el tutorial' : 'Revisar y jugar';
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

  /** Arsenal: tres categorías en la portada y la lista completa en su vista. */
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
    $('arsenal-cats')?.replaceChildren(
      ...ARSENAL_CATS.map((cat, i) =>
        el(
          'article',
          { class: `arsenal-cat cat-${cat.id}`, style: `--i:${i}` },
          el(
            'header',
            {},
            el('span', { class: 'arsenal-cat-icono' }, this._weaponArt(cat.icon, 72)),
            el('div', {}, el('strong', { text: cat.name }), el('small', { text: cat.text })),
          ),
          el(
            'div',
            { class: 'arsenal-cat-fichas' },
            ...cat.items.filter((k) => k !== 'capUp').slice(0, 4).map((kind) => el('span', { class: 'ficha-arma', title: `${nameOf(kind)}: ${ARSENAL[kind].text}` }, this._weaponArt(kind, 72), el('small', { text: nameOf(kind) }))),
          ),
          el('button', { type: 'button', class: 'enlace-ini', onclick: () => this.setView('arsenal') }, 'Ver todo ', el('span', { 'aria-hidden': 'true', text: '›' })),
        ),
      ),
    );
    let n = 0;
    $('arsenal').replaceChildren(
      el('h2', { class: 'titulo-seccion' }, el('span', { text: 'Arsenal' })),
      el('p', { class: 'arsenal-intro', text: 'Todo lo que puedes construir y lanzar en una partida, con su precio inicial, en los mismos grupos que la barra de la partida. Lo primero, fundar tu capital. Subir de nivel cuesta lo mismo que uno nuevo.' }),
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
      this._arsenalPoints(),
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

  /** Tarjeta de perfil: estandarte, emblema con marco, nombre, título y nivel. */
  renderCard() {
    const p = this.profile;
    $('fc-estandarte').className = `fc-estandarte est-${p.estandarte}`;
    const c = $('tarjeta-emblema');
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    drawEmblem(ctx, p.emblema, c.width / 2, c.height / 2, c.width * 0.62);
    drawFrame(ctx, p.marco, c.width / 2, c.height / 2, c.width * 0.62);
    if (document.activeElement !== $('in-nombre')) $('in-nombre').value = p.nombre || '';
    $('in-nombre').style.color = nameColorOf(p);
    $('tp-color').style.setProperty('--c', p.color);
    $('tp-titulo').textContent = titleName(p) || 'Recluta';
    const info = levelInfo(p.xp);
    $('tp-nivel').textContent = String(info.level);
    $('tp-xp-barra').style.setProperty('--p', Math.max(0, Math.min(1, info.progress)).toFixed(3));
    $('tp-xp').textContent = `${formatNumber(p.xp - info.start)} / ${formatNumber(info.next - info.start)} XP para el nivel ${info.level + 1}`;
    const winRate = p.stats.partidas ? Math.round((100 * p.stats.victorias) / p.stats.partidas) : 0;
    // Cifras del comandante en una cinta (doc-2.5): victorias, partidas, % ganadas y mejor territorio
    const cifra = (n, label, cls = '') => el('span', { class: `tp-cifra ${cls}` }, el('b', { text: n }), el('small', { text: label }));
    $('tp-datos').replaceChildren(
      cifra(formatNumber(p.stats.victorias), 'victorias', 'oro'),
      cifra(formatNumber(p.stats.partidas), 'partidas'),
      cifra(p.stats.partidas ? `${winRate} %` : '—', 'ganadas'),
      cifra(formatPercent(p.stats.mejorPct || 0), 'mejor territorio'),
    );
    // Liga de la clasificatoria
    const r = p.rango;
    const liga = $('tp-chapas-liga');
    if (liga) {
      if (r && r.partidas > 0 && !inPlacement(r)) {
        const k = rankOf(r.puntos);
        liga.replaceChildren(el('span', { class: 'tp-chapa chapa-liga', style: `--liga: rgb(${k.league.color.join(',')})` }, badgeCanvas(r, 16), k.label));
      } else liga.replaceChildren();
    }
    // Huecos del equipo: lo que llevas puesto en cada uno (clic: su parte de la colección)
    const slot = (cat) => {
      const C = CATALOG.get(cat);
      const item = C.list.find((x) => x.id === this._equippedId(cat)) || C.list[0];
      const rar = rarityOf(item);
      const btn = el('button', { type: 'button', class: 'fc-hueco', style: `--rar:${rar.color}`, 'aria-label': `${C.name}: ${item.name}. Abrir la colección`, onclick: () => this.openCollection(C.col) },
        el('span', { class: 'fc-icono' }, this._itemIcon(item, 38)),
        el('span', { class: 'fc-textos' }, el('small', { text: C.name }), el('strong', { text: item.name, style: `color:${rar.color}` })));
      attachTip(btn, () => this._itemTip(item, { slot: true }));
      return btn;
    };
    $('fc-izq').replaceChildren(...['forma', 'simbolo', 'marco', 'estandarte', 'patron'].map(slot));
    $('fc-der').replaceChildren(...['color', 'titulo', 'edificios', 'barcos', 'bombas'].map(slot));
    $('fc-pedestal').replaceChildren(this._skinScene(320, 96));
  }

  /** Lo que llevas puesto de un catálogo. */
  _equippedId(cat) {
    const p = this.profile;
    return { forma: p.emblema.shape, simbolo: p.emblema.symbol, marco: p.marco, estandarte: p.estandarte, patron: p.patron, color: p.colorNombre, titulo: p.titulo, edificios: p.skinEdificios, barcos: p.skinBarcos, bombas: p.skinBombas }[cat];
  }

  /** Icono pequeño de un objeto de la colección (con tu emblema y tu color). */
  _itemIcon(item, px = 40, look = null) {
    const p = this.profile;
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
        drawEmblem(g, p.emblema, px, px, px * 1.15);
        drawFrame(g, item.id, px, px, px * 1.15);
        return c;
      }
      case 'estandarte':
        return el('span', { class: `est-icono est-${item.id}`, style: `width:${px}px;height:${px}px` });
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

  /** Escena pequeña con tus aspectos: costa con dos edificios, un buque, un barco y una bomba en el aire. */
  _skinScene(w = 320, h = 96) {
    const p = this.profile;
    const c = el('canvas', { width: w * 2, height: h * 2, class: 'fc-escena', 'aria-hidden': 'true' });
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    const g = c.getContext('2d');
    g.scale(2, 2);
    // Tierra y mar
    g.fillStyle = '#1b4a75';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7e9a62';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w * 0.52, 0);
    g.bezierCurveTo(w * 0.46, h * 0.35, w * 0.6, h * 0.6, w * 0.5, h);
    g.lineTo(0, h);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    g.lineWidth = 1.5;
    g.stroke();
    const ring = p.color;
    const bLook = skinLook('edificio', p.skinEdificios);
    drawBuildingReal(g, 'city', w * 0.14, h * 0.55, 30, { ring, outline: true, skin: bLook });
    drawBuildingReal(g, 'factory', w * 0.3, h * 0.32, 26, { ring, outline: true, skin: bLook });
    drawBuildingReal(g, 'sam', w * 0.34, h * 0.76, 26, { ring, outline: true, skin: bLook });
    const sLook = skinLook('barco', p.skinBarcos);
    drawWarship(g, w * 0.66, h * 0.66, -0.3, 13, p.color, true, null, 1, { look: sLook });
    drawTransport(g, w * 0.86, h * 0.32, 2.6, 26, p.color, true, 1, sLook);
    drawMissileSprite(g, w * 0.72, h * 0.2, -0.25, 30, p.color, 0.4, skinLook('bomba', p.skinBombas));
    return c;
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
      const have = p.monedas || 0;
      const price = item.unlock.price;
      lines.push({ text: `Precio: 🪙 ${formatNumber(price)}`, tone: 'oro' });
      lines.push(have >= price ? { text: 'Clic para comprarlo', tone: 'bien' } : { text: `Te faltan 🪙 ${formatNumber(price - have)}`, tone: 'mal' });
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

  /** Abre la colección (Perfil → Aspecto) en una de sus partes. */
  openCollection(col) {
    hideTip();
    this.colTab = col;
    if (this.view !== 'perfil') this.go('perfil');
    this._profileTab('aspecto', true);
    this.renderCollectionNav();
    requestAnimationFrame(() => $('col-pestanas')?.scrollIntoView({ block: 'start', behavior: sinMovimiento() ? 'auto' : 'smooth' }));
  }

  /** Cuántos objetos tienes de una parte de la colección (o de toda). */
  _collectionCount(col = null) {
    const p = this.profile;
    let have = 0;
    let total = 0;
    for (const c of COLLECTION) {
      if (col && c.col !== col) continue;
      total += c.list.length;
      have += c.list.filter((i) => isUnlocked(p, i)).length;
    }
    return { have, total };
  }

  /** Pestañas, filtro y total de la colección; enseña la parte elegida. */
  renderCollectionNav() {
    if (!$('col-pestanas')) return;
    this.colTab ??= 'emblema';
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
    segmented($('col-filtro'), [['todos', 'Todo'], ['tengo', 'Lo tengo'], ['faltan', 'Me falta'], ['venta', 'En venta']], this.colFilter, (v) => {
      this.colFilter = v;
      this._applyColFilter();
    });
    for (const b of document.querySelectorAll('#perfil-aspecto .col-bloque')) b.hidden = b.dataset.col !== this.colTab;
    const all = this._collectionCount();
    $('col-total').textContent = `Colección: ${all.have}/${all.total} · ${Math.round((100 * all.have) / Math.max(1, all.total))} %`;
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
      const sale = !ok && !!(item.unlock && item.unlock.price);
      btn.hidden = f === 'tengo' ? !ok : f === 'faltan' ? ok : f === 'venta' ? !sale : false;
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
  _renderSkins() {
    const p = this.profile;
    for (const [box, list, field] of [['sel-edificios', BUILDING_SKINS, 'skinEdificios'], ['sel-barcos', SHIP_SKINS, 'skinBarcos'], ['sel-bombas', BOMB_SKINS, 'skinBombas']]) {
      if (!$(box)) continue;
      $(box).replaceChildren(
        ...list.map((item) => {
          const s = this._shop(item);
          return el('button', { type: 'button', role: 'radio', 'aria-checked': String(item.id === p[field]), class: `opcion opcion-skin${s.cls}`, 'data-k': itemKey(item), onclick: () => this._pick(item, () => (p[field] = item.id)) },
            this._itemIcon(item, 64),
            el('span', { class: 'skin-nombre', text: item.name }),
            s.ok ? null : el('small', { class: 'skin-req', text: s.label }));
        }),
      );
    }
  }

  renderAppearance() {
    const p = this.profile;
    // Estandartes
    $('sel-estandartes').replaceChildren(
      ...BANNERS.map((b) => {
        const s = this._shop(b);
        return el(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(b.id === p.estandarte),
            class: `estandarte est-${b.id}${s.cls}`,
            'data-k': itemKey(b),
            disabled: s.disabled,
            title: s.title,
            onclick: () => this._pick(b, () => (p.estandarte = b.id)),
          },
          el('span', { class: 'est-nombre', text: b.name }),
          s.ok ? null : el('span', { class: 'est-req', text: s.label }),
        );
      }),
    );
    // Marcos
    $('sel-marcos').replaceChildren(
      ...FRAMES.map((f) => {
        const s = this._shop(f);
        const cv = el('canvas', { width: 80, height: 80, class: 'emblema', 'aria-hidden': 'true' });
        cv.style.width = cv.style.height = '40px';
        const cx = cv.getContext('2d');
        drawEmblem(cx, p.emblema, 40, 40, 44);
        drawFrame(cx, f.id, 40, 40, 44);
        return el(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(f.id === p.marco),
            class: `opcion${s.cls}`,
            'data-k': itemKey(f),
            disabled: s.disabled,
            title: s.title,
            onclick: () => this._pick(f, () => (p.marco = f.id)),
          },
          cv,
          el('span', { text: s.ok ? f.name : s.label }),
        );
      }),
    );
    // Color del nombre
    $('sel-color-nombre').replaceChildren(
      ...NAME_COLORS.map((n) => {
        const s = this._shop(n);
        const color = n.color || nameColorOf({ ...p, colorNombre: 'propio' });
        return el(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(n.id === p.colorNombre),
            class: `color-nombre${s.cls}`,
            'data-k': itemKey(n),
            disabled: s.disabled,
            style: `--c:${color}`,
            title: s.title,
            onclick: () => this._pick(n, () => (p.colorNombre = n.id)),
          },
          el('span', { class: 'cn-muestra', text: p.nombre || 'Mi nación' }),
          el('span', { class: 'cn-nombre', text: s.ok ? n.name : s.label }),
        );
      }),
    );
    // Títulos: fichas en vez de un desplegable
    $('sel-titulos').replaceChildren(
      ...TITLES.map((t) => {
        const s = this._shop(t);
        return el(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(t.id === p.titulo),
            class: `ficha-titulo${s.cls}`,
            'data-k': itemKey(t),
            disabled: s.disabled,
            title: s.title,
            onclick: () => this._pick(t, () => (p.titulo = t.id)),
          },
          el('span', { class: 'ft-nombre', text: t.name }),
          s.ok ? null : el('small', { class: 'ft-req', text: s.label }),
        );
      }),
    );
    this._renderSkins();
    for (const id of ['sel-estandartes', 'sel-marcos', 'sel-color-nombre', 'sel-titulos', 'sel-patrones', 'sel-formas', 'sel-simbolos', 'sel-edificios', 'sel-barcos', 'sel-bombas']) {
      teclasGrupo($(id));
      rodar($(id));
    }
    this._decorateCollection();
    this.renderCollectionNav();
  }

  /** ¿Se ve el menú de inicio (y no una sala o «Crear sala»)? */
  menuVisible() {
    return !$('inicio').hidden && $('sala').hidden && $('crear-sala').hidden;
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
    requestAnimationFrame(() => this._paintHero());
    this._renderPill();
  }

  hide() {
    $('inicio').hidden = true;
    this.cover?.stop();
    $('busqueda-pill').hidden = true;
  }

  setView(view) {
    // «Apariencia» ahora es la sub-pestaña «Aspecto» del perfil
    if (view === 'apariencia') {
      this._profileTab('aspecto', false);
      view = 'perfil';
    }
    const prev = this.view;
    this.view = view;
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
    // Amigos (pestaña del perfil) y clan (su página) se pintan al verse (social-ui.js)
    if (view === 'clan') $('perfil-pestanas').dispatchEvent(new CustomEvent('pestana', { detail: 'clan' }));
    else if (prev === 'clan') $('perfil-pestanas').dispatchEvent(new CustomEvent('pestana', { detail: view === 'perfil' ? this.profileTab : null }));
    // Lo que hay que rehacer de la página que entra (lienzos de rangos, tabla…).
    // Se hace mientras sale la vista anterior (esa animación la mueve la
    // gráfica sola), no en el clic: así la salida empieza al instante
    let prepared = false;
    const prepare = () => {
      if (prepared || this.view !== view) return;
      prepared = true;
      if (view === 'clasificacion') this.renderTable();
      if (view === 'competitivo') this.renderCompetitive();
    };
    this._renderPill();
    // El mapa animado de la portada solo corre mientras se ve «Jugar»
    if (view === 'jugar' && !$('inicio').hidden) this.cover?.start();
    else this.cover?.stop();
    // La vista que se va sale (rápido) y luego entra la nueva
    const secs = Array.from(document.querySelectorAll('.vista[data-vista]'));
    const next = secs.find((sec) => sec.dataset.vista === view);
    const leaving = secs.filter((sec) => sec !== next && !sec.hidden && !sec._salida);
    clearTimeout(this._viewTimer);
    // Las páginas entran desde la derecha y, al volver, la sección llega desde la izquierda
    const dir = PAGES.has(view) && !PAGES.has(prev) ? 1 : PAGES.has(prev) && !PAGES.has(view) ? -1 : PAGES.has(view) ? 1 : 0;
    const enter = () => {
      prepare();
      for (const sec of secs) if (sec !== next && !sec._salida) sec.hidden = true;
      $('inicio').scrollTo?.({ top: 0 });
      mostrar(next, dir ? { x: dir * 30, y: 0, scale: 1, ms: 280, diferir: true } : { y: 10, scale: 1, ms: 240, diferir: true });
      if (view === 'perfil' && this.profileTab === 'resumen') this.renderProgress(true);
      for (const nav of next.querySelectorAll('.sub-pestanas')) underline(nav, false);
      llenarAlVer(next);
    };
    if (prev === view || $('inicio').hidden || sinMovimiento() || !leaving.length) {
      for (const sec of secs) sec.hidden = sec !== next;
      enter();
      return;
    }
    for (const sec of leaving) ocultar(sec, dir ? { x: -dir * 18, y: 0, scale: 1, ms: 110 } : { y: -4, scale: 1, ms: 110 });
    // Tras pintar el fotograma en que empieza la salida
    requestAnimationFrame(() => setTimeout(prepare, 0));
    this._viewTimer = setTimeout(enter, 110);
  }

  /** Coloca el subrayado bajo la pestaña activa (deslizándose si `anim`). */
  _moveUnderline(anim) {
    const u = this._underline;
    if (!u) return;
    const tab = document.querySelector('.ini-pestanas [aria-selected="true"]');
    if (!tab || !tab.offsetWidth) {
      u.style.opacity = '0';
      return;
    }
    const inset = Math.min(12, tab.offsetWidth * 0.12);
    u.classList.toggle('sin-transicion', !anim || sinMovimiento());
    u.style.width = `${tab.offsetWidth - inset * 2}px`;
    u.style.transform = `translateX(${tab.offsetLeft + inset}px)`;
    u.style.opacity = '1';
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
    this.renderCard();
    this.renderAppearance();
    this.renderIdentity();
    this.renderProgress();
    this.renderPatterns();
    this.renderPreview();
    this.renderHistoryShort();
    this.renderAchievements();
    this.renderTable();
    this.renderRooms();
    this.renderLastError();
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
    const corto = $('modo-corto-competitivo');
    if (corto) corto.textContent = rankText(r);
    const key = inPlacement(r) ? 'col' : String(rankOf(r.puntos).index * 10 + rankOf(r.puntos).div);
    if (this._artBadge !== key) {
      this._artBadge = key;
      const card = document.querySelector('.modo[data-modo="competitivo"] .modo-arte');
      if (card && card._escala) drawModeArt('competitivo', card, { badge: this._badgePainter() });
    }
    if (this.view === 'competitivo') this.renderCompetitive();
  }

  /** Dibuja tu insignia (para las ilustraciones): (ctx, cx, cy, alto). */
  _badgePainter() {
    const r = this.profile.rango;
    const placing = inPlacement(r);
    const k = rankOf(r.puntos);
    return (ctx, cx, cy, size) => drawBadge(ctx, cx, cy, size, placing ? null : k.league, placing ? 0 : k.div);
  }

  // ------------------------------------------------------- competitivo

  /** Página Competitivo entera (se llama al abrirla y cuando cambia el rango). */
  /** Rango de la cola elegida en Competitivo (DEV07). */
  _queueRank() {
    return this.queue === 'sala' ? this.profile.rangoOnline : this.profile.rango;
  }

  renderCompetitive() {
    const r = this._queueRank();
    if (!r || !$('cp-insignia')) return;
    const p = this.profile;
    const placing = inPlacement(r);
    const k = rankOf(r.puntos);
    const days = Math.max(0, Math.ceil((seasonEnd(r.temporada) - Date.now()) / 86400000));
    $('cp-temporada').textContent = seasonName(r.temporada);
    $('cp-fin').textContent = `Acaba en ${days} día${days === 1 ? '' : 's'}`;
    // Tu comandante: estandarte, emblema y marco, nombre, título y nivel
    $('cp-comandante').className = `cp-comandante est-${p.estandarte}`;
    const ec = $('cp-emblema');
    const ectx = ec.getContext('2d');
    ectx.clearRect(0, 0, ec.width, ec.height);
    drawEmblem(ectx, p.emblema, ec.width / 2, ec.height / 2, ec.width * 0.62);
    drawFrame(ectx, p.marco, ec.width / 2, ec.height / 2, ec.width * 0.62);
    $('cp-nombre').textContent = p.nombre || 'Sin nombre';
    $('cp-nombre').style.color = nameColorOf(p);
    $('cp-titulo').textContent = titleName(p) || 'Recluta';
    $('cp-nivel').textContent = `Nivel ${levelInfo(p.xp).level}`;
    // El rango: insignia grande con su luz (y un destello que la cruza), liga, PL y victorias
    const big = $('cp-insignia');
    this._shine.set((ctx, shine) => drawBadge(ctx, big.width / 2, big.height * 0.54, big.height * 0.72, placing ? null : k.league, placing ? 0 : k.div, { shine: placing ? NaN : shine }));
    this._rankMotion(r, placing, k);
    const col = placing ? [196, 170, 120] : k.league.color;
    const band = document.querySelector('.cp-portada');
    band.style.setProperty('--liga', col.join(', '));
    // (doc-2.4) Tu tarjeta con el marco de tu liga, como las de tu escuadra
    const yo = $('cp-yo');
    yo.className = `cp-yo marco-liga liga-${placing ? 'sin' : k.league.id}`;
    yo.style.setProperty('--liga', col.join(', '));
    yo.style.setProperty('--liga-osc', (placing ? [80, 66, 40] : k.league.dark).join(', '));
    band.classList.toggle('en-colocacion', placing);
    $('cp-cola-rango').textContent = this.queue === 'sala' ? 'Tu rango en línea' : 'Tu rango contra la IA';
    $('cp-liga').textContent = placing ? 'Sin clasificar' : k.label;
    $('cp-pl').textContent = placing ? `Colocación: ${r.colocacion} de ${PLACEMENT_GAMES} partidas` : k.league.apex ? `${k.pl} PL` : `${k.pl} / 100 PL`;
    const frac = placing ? r.colocacion / PLACEMENT_GAMES : k.league.apex ? Math.min(1, k.pl / 300) : k.pl / 100;
    $('cp-barra').style.setProperty('--p', frac.toFixed(3));
    const losses = Math.max(0, r.partidas - r.victorias);
    const pct = r.partidas ? Math.round((r.victorias / r.partidas) * 100) : 0;
    $('cp-vd').replaceChildren(
      el('span', { class: 'cp-v', text: `${r.victorias} V` }),
      ' · ',
      el('span', { class: 'cp-d', text: `${losses} D` }),
      ` · ${pct} % de victorias`,
      r.escudo ? el('span', { class: 'cp-escudo', title: 'No bajas de división en estas partidas', text: ` · 🛡 escudo ${r.escudo}` }) : '',
    );
    this._squadKey = null;
    this._renderSquad();
    this.renderQueue();
    this._renderHow(r);
    this._renderLeagues(r);
    this._renderSeasonStats(r);
    this._renderRankedHistory(r);
    this._renderTop(r);
    this._renderRewards(r);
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
      attachTip($('cp-info'), () => `<div class="rt-cab"><strong class="rt-nombre" style="color:#ffe08a">Cómo se puntúa</strong><div class="rt-fila"><span>${this.queue === 'sala' ? 'En línea' : 'Contra la IA'}</span><span class="rt-tipo">${esc(seasonName(this._queueRank().temporada))}</span></div></div><p class="rt-desc">${esc($('cp-como').textContent)}</p><p class="rt-linea">${esc(this._queueNote || '')}</p>`);
    }
    renderPlGuide(r, this.queue);
    $('cp-como').textContent = online
      ? `En línea: tus puntos salen de quién queda por delante de quién entre las personas de la sala (Elo, con el nivel de cada una) y, un poco, de tu puesto entre todas las naciones. Abandonar cuenta como quedar el último. Si se pierde al anfitrión, la partida se anula: no cuenta para nadie. Las ${PLACEMENT_GAMES} primeras partidas de la temporada son de colocación.`
      : `Contra la IA: cuenta tu puesto final entre las ${RANKED_AI.bots + 1} naciones, comparado con lo que se espera de tu nivel frente a esa dificultad (la IA se ajusta a tu liga). Abandonar cuenta como quedar el último. Es el rango de la tabla de la temporada. Las ${PLACEMENT_GAMES} primeras partidas son de colocación.`;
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
    // Se repinta la página entera con el rango de esa cola
    this.renderCompetitive();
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
    btn.hidden = false;
    const setBtn = (text, { primary = true, disabled = false } = {}) => {
      btn.textContent = text;
      btn.disabled = disabled;
      btn.classList.toggle('principal', primary);
      btn.classList.toggle('secundario', !primary);
      btn.classList.toggle('btn-brillo', primary && !disabled);
    };
    const extra = (text) => ($('cp-cola-extra').textContent = text);
    if (this.queue === 'ia') {
      this._queueNote = `${mapLabel(RANKED_AI.mapSize)}, ${RANKED_AI.bots} naciones, perfil Clásico, contra la IA ${dif}. Cuenta tu puesto final; abandonar cuenta como derrota.`;
      $('cp-cola-nota').textContent = `🗺 ${mapLabel(RANKED_AI.mapSize)} · ${RANKED_AI.bots} naciones · IA ${dif}`;
      extra(inPlacement(r) ? `Partidas de colocación: ${r.colocacion} de ${PLACEMENT_GAMES}` : 'La IA se ajusta a tu liga. Para ir con amigos, pulsa «+».');
      $('cp-buscando').hidden = true;
      setBtn('Buscar partida');
      return;
    }
    const net = this.netKind;
    this._queueNote = `${mapLabel(RANKED_ROOM.mapSize)}, ${RANKED_ROOM.bots} naciones, perfil Clásico. Tus puntos dependen de quién queda por delante de quién entre los jugadores. Al encontrar sala, se espera 30 s a que entre más gente.`;
    $('cp-cola-nota').textContent = `🗺 ${mapLabel(RANKED_ROOM.mapSize)} · ${RANKED_ROOM.bots} naciones · hasta 8 jugadores`;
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
        extra(this.party.status || (members.length > 1 ? `Escuadra de ${members.length}: completamos la sala con rivales de rango parecido durante 30 s.` : 'Invita con «+» o busca partida tú solo.'));
      } else {
        setBtn('Esperando al líder…', { primary: false, disabled: true });
        extra(this.party.status || (st.host ? 'El líder de la escuadra busca la partida. Mientras, puedes moverte por el menú.' : 'Buscando al líder de la escuadra…'));
      }
      return;
    }
    const searching = !!this.search;
    $('cp-busca-titulo').textContent = 'Buscando partida';
    $('cp-buscando').hidden = !searching;
    if (searching) {
      setBtn('Cancelar búsqueda', { primary: false });
      extra('Puedes moverte por el menú mientras buscas: personaliza tu perfil, mira el arsenal…');
    } else if (!net || net === 'none') {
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
      $('cp-busca-info').textContent = `${lo === hi ? `Rivales de ${lo}` : `Rivales entre ${lo} y ${hi}`} · ${info.inQueue} en cola`;
    }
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
    const mode = this.search ? 'buscar' : hunt ? 'rivales' : sala ? 'escuadra' : '';
    const show = !!mode && this.menuVisible() && this.view !== 'competitivo';
    if (pill.hidden === show) pill.hidden = !show;
    if (!mode) return;
    pill.dataset.modo = mode;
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
    const netOk = net === 'claude' || net === 'mqtt' || net === 'local';
    $('cp-lider').hidden = !(sala && sala.isHost && others.length);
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
    const hint = !netOk ? (net === 'connecting' || net === undefined ? 'Conectando…' : 'Sin conexión') : hunt ? 'Buscando rivales' : '';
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
        drawBadge(c.getContext('2d'), c.width / 2, c.height * 0.54, c.height * 0.72, L, 0);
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
    // Racha: del último resultado hacia atrás, mientras sea del mismo signo
    let streak = 0;
    let sign = 0;
    for (const h of hist) {
      const sg = h.delta > 0 || (h.delta === 0 && h.puesto === 1) ? 1 : h.delta < 0 || h.abandono ? -1 : 0;
      if (!sg) break;
      if (!sign) sign = sg;
      if (sg !== sign) break;
      streak++;
    }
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
    const box = $('cp-grafica');
    if (pts.length < 2) {
      box.replaceChildren(el('p', { class: 'nota', text: 'Juega un par de clasificatorias para ver cómo evolucionan tus puntos.' }));
      return;
    }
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
    svg.innerHTML = `<defs><linearGradient id="cp-relleno" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(242,179,61,0.35)"/><stop offset="1" stop-color="rgba(242,179,61,0)"/></linearGradient></defs>
      <polygon points="${x(0)},${H} ${line} ${x(pts.length - 1)},${H}" fill="url(#cp-relleno)"/>
      <polyline points="${line}" fill="none" stroke="#f2b33d" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
    box.replaceChildren(el('div', { class: 'cp-curva-cab' }, el('small', { text: 'Tus puntos' }), el('small', { text: `${pts[pts.length - 1] - pts[0] >= 0 ? '+' : '−'}${Math.abs(pts[pts.length - 1] - pts[0])} en ${pts.length - 1} partidas` })), svg);
  }

  /** Historial de clasificatorias: franja de color por resultado, puesto, cola y ±PL. */
  _renderRankedHistory(r) {
    const hist = (r.historial || []).slice(0, 10);
    const list = $('cp-historial');
    if (!hist.length) {
      list.replaceChildren(el('li', { class: 'cp-vacio' }, emptyState('⚔', 'Aún no hay clasificatorias esta temporada', 'Tus partidas aparecerán aquí con el puesto y los puntos que ganes o pierdas.')));
      return;
    }
    const ago = (t) => {
      const m = Math.round((Date.now() - t) / 60000);
      if (m < 60) return `hace ${Math.max(1, m)} min`;
      const h = Math.round(m / 60);
      if (h < 24) return `hace ${h} h`;
      const d = Math.round(h / 24);
      return `hace ${d} día${d === 1 ? '' : 's'}`;
    };
    list.replaceChildren(
      ...hist.map((h) => {
        const won = !h.abandono && !h.anulada && h.puesto === 1;
        const good = won || h.delta > 0;
        const cls = h.anulada ? 'neutra' : h.abandono ? 'derrota' : won ? 'victoria' : good ? 'buena' : h.delta < 0 ? 'derrota' : 'neutra';
        const title = h.anulada ? 'Anulada' : h.abandono ? 'Abandono' : won ? 'Victoria' : h.puesto ? `${h.puesto}.º de ${h.de}` : '—';
        const delta = h.anulada ? 'No cuenta' : h.delta ? `${h.delta > 0 ? '+' : '−'}${Math.abs(h.delta)} PL` : 'Colocación';
        const detail = `${h.tipo === 'sala' ? `En línea · ${h.rivales || 1} rival${h.rivales === 1 ? '' : 'es'}` : 'Contra la IA'}${h.previa ? ' · rango mixto' : ''}${h.anulada && h.motivo ? ` · ${h.motivo}` : ''}`;
        const li = el('li', { class: `cp-partida ${cls}`, tabindex: '0' },
          el('span', { class: 'cp-res' }, el('strong', { text: title })),
          el('span', { class: 'cp-tras' }, badgeCanvas(h.puntos, 18)),
          el('span', { class: 'cp-delta', text: delta }),
          el('small', { class: 'cp-cuando', text: ago(h.fecha) }));
        attachTip(li, () => `<div class="rt-cab"><strong class="rt-nombre" style="color:#fff">${esc(title)}</strong><div class="rt-fila"><span>${esc(rankOf(h.puntos).label)}</span><span class="rt-tipo">${esc(delta)}</span></div></div><p class="rt-linea">${esc(detail)}</p><p class="rt-linea">${esc(new Date(h.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p>`);
        return li;
      }),
    );
  }

  /** Los mejores de la temporada (de la tabla global) con tu fila marcada. */
  _renderTop(r) {
    const box = $('cp-top');
    const L = this.ladder;
    const rows = L.available ? L.rows.filter((x) => x.temporada === r.temporada).slice(0, 8) : [];
    // La tabla global es la de la cola contra la IA (DEV07); la de en línea, cuando su resultado esté validado
    const note = this.queue === 'sala' ? el('p', { class: 'nota cp-top-nota', text: 'Esta es la tabla de la cola contra la IA. La de en línea se publicará cuando su resultado se pueda validar en todos los clientes; tu rango en línea se guarda en tu perfil.' }) : null;
    if (!rows.length) {
      box.replaceChildren(note || '', emptyState('🏅', L.available ? 'Nadie tiene rango todavía esta temporada' : 'La tabla de la temporada aún no está disponible', L.available ? 'Juega una clasificatoria para estrenarla.' : L.error || 'Tu rango se guarda y sube a la tabla en cuanto haya conexión.'));
      return;
    }
    box.replaceChildren(
      note || '',
      el('ol', { class: 'cp-mejores' },
        ...rows.map((row, i) => {
          const rk = rankOf(row.puntos);
          return el('li', { class: row.id === L.myId ? 'yo' : '' },
            el('span', { class: 'cp-puesto', text: String(i + 1) }),
            el('button', { type: 'button', class: 'celda-nacion celda-boton', title: 'Ver su ficha', onclick: () => this.openPlayerCard(row, 'rango') }, emblemCanvas(row.emblema, 22), el('strong', { text: row.nombre })),
            el('span', { class: 'celda-rango' }, badgeCanvas(row.puntos, 18), el('span', { text: rk.label, style: `color: rgb(${rk.league.color.join(',')})` })),
            el('span', { class: 'num', text: `${rk.pl} PL` }));
        })),
    );
  }

  /** Recompensas por la mejor liga de la temporada y temporadas anteriores. */
  _renderRewards(r) {
    const best = r.partidas ? rankOf(Math.max(r.mejor, r.puntos)).index : -1;
    $('cp-rec-nota').textContent = best >= 0 ? `Al acabar la temporada recibirás 🪙 ${formatNumber(seasonReward(Math.max(r.mejor, r.puntos)).coins)} por haber llegado a ${LEAGUES[best].name}. Cuanto más alto llegues, más.` : 'Al acabar la temporada recibes monedas según la mejor liga que alcances.';
    $('cp-recompensas').replaceChildren(
      ...LEAGUES.map((L, i) => el('li', { class: `cp-premio${i === best ? ' actual' : i < best ? ' conseguida' : ''}`, style: `--liga: ${L.color.join(', ')}` },
        el('strong', { text: L.name }),
        el('span', { text: `🪙 ${formatNumber(seasonReward(L.base).coins)}` }))),
    );
    const prev = r.anteriores || [];
    $('cp-anteriores').replaceChildren(
      ...(prev.length
        ? [el('h3', { text: 'Temporadas anteriores' }), el('ul', {}, ...prev.slice(0, 6).map((a) => el('li', {}, badgeCanvas(a.mejor ?? a.puntos ?? 0, 20), el('span', { text: seasonName(a.temporada) }), el('strong', { text: a.liga || rankOf(a.mejor ?? a.puntos ?? 0).label }))))]
        : []),
    );
  }

  /** Clasificación global de rangos: { available, rows, error, myId, source }. */
  setLadder(state) {
    this.ladder = { ...this.ladder, ...state };
    if (this.view === 'clasificacion' && this.table === 'rangos') this.renderTable();
    if (this.view === 'competitivo') this._renderTop(this._queueRank());
  }

  _ranksTable() {
    const r = this.profile.rango;
    const placing = inPlacement(r);
    const k = rankOf(r.puntos);
    const me = el('div', { class: 'rango-yo' },
      badgeCanvas(r, 56),
      el('div', { class: 'ry-textos' },
        el('small', { text: seasonName(r.temporada) }),
        el('strong', { text: placing ? `Colocación ${r.colocacion}/${PLACEMENT_GAMES}` : k.label, style: placing ? '' : `color: rgb(${k.league.color.join(',')})` }),
        el('span', { text: placing ? 'Juega las partidas de colocación para tener liga.' : `${k.pl} PL · ${r.victorias} victorias en ${r.partidas} partidas · mejor: ${rankOf(Math.max(r.mejor, r.puntos)).label}` })),
      el('button', { type: 'button', class: 'principal', onclick: () => this.go('competitivo'), text: 'Buscar partida' }));
    const out = [me];
    const L = this.ladder;
    if (!L.available) {
      out.push(emptyState('🏅', 'La tabla de rangos global estará disponible pronto', L.error || 'Tu rango se guarda en este navegador y sube a la tabla cuando haya conexión.'));
      return out;
    }
    const rows = L.rows.filter((x) => x.temporada === r.temporada);
    if (!rows.length) {
      out.push(emptyState('🏅', 'Nadie tiene rango todavía esta temporada', 'Juega una clasificatoria para estrenar la tabla.'));
      return out;
    }
    const table = el('table', { class: 'tabla tabla-rangos' });
    table.append(el('thead', {}, el('tr', {}, ...['#', 'Nación', 'Rango', 'PL', 'Partidas'].map((h) => el('th', { text: h })))));
    const body = el('tbody');
    rows.forEach((row, i) => {
      const rk = rankOf(row.puntos);
      body.append(
        el('tr', { class: row.id === L.myId ? 'yo' : '' },
          el('td', { class: 'num', text: String(i + 1) }),
          el('td', {}, el('button', { type: 'button', class: 'celda-nacion celda-boton', title: 'Ver su ficha', onclick: () => this.openPlayerCard(row, 'rango') }, emblemCanvas(row.emblema, 22), el('span', {}, el('strong', { text: row.nombre }), row.titulo ? el('small', { text: row.titulo }) : null))),
          el('td', {}, el('span', { class: 'celda-rango' }, badgeCanvas(row.puntos, 18), el('span', { text: rk.label, style: `color: rgb(${rk.league.color.join(',')})` }))),
          el('td', { class: 'num', text: String(rk.pl) }),
          el('td', { class: 'num', text: String(row.partidas) })),
      );
    });
    table.append(body);
    out.push(table);
    if (L.source) out.push(el('p', { class: 'nota', text: L.source }));
    return out;
  }

  // ------------------------------------------------------------- cabecera

  renderChip() {
    const p = this.profile;
    const c = $('chip-emblema');
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    const framed = p.marco && p.marco !== 'ninguno';
    drawEmblem(ctx, p.emblema, c.width / 2, c.height / 2, c.width * (framed ? 0.72 : 0.95));
    drawFrame(ctx, p.marco, c.width / 2, c.height / 2, c.width * 0.72);
    $('chip-perfil').className = `chip-perfil est-${p.estandarte}${this.view === 'perfil' ? ' activo' : ''}`;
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
    contar($('chip-monedas'), p.monedas || 0, { formato: coins });
    if (before != null && (p.monedas || 0) > before && !sinMovimiento()) {
      $('chip-monedas').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
    }
    contar($('bolsa-monedas'), p.monedas || 0, { formato: coins });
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
    const price = !ok && item.unlock && item.unlock.price;
    if (ok) return { ok, cls: '', disabled: false, label: item.name, title: item.name };
    if (!price) return { ok, cls: ' bloqueada', disabled: true, label: `🔒 ${unlockText(item)}`, title: `${item.name}: ${unlockText(item)}` };
    const afford = (p.monedas || 0) >= price;
    return {
      ok,
      cls: ` bloqueada en-venta${afford ? '' : ' cara'}`,
      disabled: false,
      label: `🪙 ${formatNumber(price)}`,
      title: afford ? `${item.name}: cómpralo por ${formatNumber(price)} monedas` : `${item.name}: te faltan ${formatNumber(price - (p.monedas || 0))} monedas`,
    };
  }

  /** Clic en un objeto: si es tuyo, se equipa; si está a la venta, se abre la ficha de compra. */
  _pick(item, equip) {
    const p = this.profile;
    if (!isUnlocked(p, item)) {
      if (!(item.unlock && item.unlock.price)) return;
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
    const price = item.unlock.price;
    const have = p.monedas || 0;
    const afford = have >= price;
    $('dc-titulo').textContent = item.name;
    $('dc-muestra').replaceChildren(this._itemPreview(item));
    $('dc-texto').replaceChildren(
      el('span', { class: 'compra-precio', text: `🪙 ${formatNumber(price)}` }),
      el('small', { text: afford ? `Tienes 🪙 ${formatNumber(have)}; te quedarán ${formatNumber(have - price)}.` : `Tienes 🪙 ${formatNumber(have)}: te faltan ${formatNumber(price - have)}. Gánalas con partidas, logros y retos diarios.` }),
    );
    const buy = $('dc-comprar');
    buy.disabled = !afford;
    buy.textContent = afford ? `Comprar por 🪙 ${formatNumber(price)}` : 'Monedas insuficientes';
    abrirDialogo($('dialogo-compra'), { foco: afford ? '#dc-comprar' : '[data-cerrar]' });
  }

  _confirmBuy() {
    const b = this._buying;
    if (!b) return;
    const p = this.profile;
    if (!buyItem(p, b.item)) return;
    this._buying = null;
    cerrarDialogo($('dialogo-compra'));
    this._flash(`¡Comprado! «${b.item.name}» ya es tuyo.`, true);
    this.h.sound?.('coins');
    if (Object.keys(p.comprados).length >= 5) {
      const a = grantAchievement(p, 'coleccionista');
      if (a) this._flash(`¡Logro: ${a.name}! +🪙 ${a.coins}`, true);
    }
    b.equip();
    this._profileChanged();
    this.renderAchievements();
  }

  /** Muestra pequeña de un objeto de la tienda (para la ficha de compra). */
  _itemPreview(item) {
    const p = this.profile;
    if (item.cat === 'edificios' || item.cat === 'barcos' || item.cat === 'bombas') return el('span', { class: 'compra-skin', style: `--rar:${rarityOf(item).color}` }, this._itemIcon(item, 96));
    if (item.cat === 'estandarte') return el('div', { class: `estandarte est-${item.id} compra-estandarte` }, el('span', { class: 'est-nombre', text: p.nombre || 'Mi nación' }));
    if (item.cat === 'patron') return patternCanvas(item.id, p.color, 192, 96);
    if (item.cat === 'color') return el('span', { class: 'compra-nombre', style: `color:${item.color || nameColorOf(p)}`, text: p.nombre || 'Mi nación' });
    if (item.cat === 'titulo') return el('span', { class: 'compra-titulo-txt' }, el('strong', { text: p.nombre || 'Mi nación' }), el('span', { text: item.name }));
    if (item.cat === 'emoji') return el('span', { class: 'compra-emoji', 'aria-hidden': 'true', text: item.e });
    const c = el('canvas', { width: 192, height: 192, class: 'emblema', 'aria-hidden': 'true' });
    c.style.width = c.style.height = '96px';
    const cx = c.getContext('2d');
    const emb = item.cat === 'forma' ? { ...p.emblema, shape: item.id, flag: '' } : item.cat === 'simbolo' ? { ...p.emblema, symbol: item.id, flag: '' } : p.emblema;
    drawEmblem(cx, emb, 96, 96, 110);
    if (item.cat === 'marco') drawFrame(cx, item.id, 96, 96, 110);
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

  renderIdentity() {
    const p = this.profile;
    if (document.activeElement !== $('in-nombre')) $('in-nombre').value = p.nombre;
    $('in-color').value = p.color;
    $('tp-color').style.setProperty('--c', p.color);
    $('in-emb-fondo').value = p.emblema.bg;
    $('in-emb-figura').value = p.emblema.fg;

    this._renderFlagPicker();
    this._renderEmojiShop();

    this._renderSelector($('sel-formas'), SHAPES, p.emblema.shape, (item) => ({ ...p.emblema, shape: item.id }), (id) => {
      p.emblema.shape = id;
    });
    this._renderSelector($('sel-simbolos'), SYMBOLS, p.emblema.symbol, (item) => ({ ...p.emblema, symbol: item.id }), (id) => {
      p.emblema.symbol = id;
    });
    this._decorateCollection($('sel-formas'));
    this._decorateCollection($('sel-simbolos'));
    this._applyColFilter();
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
    box.replaceChildren(
      ...EMOJI_ITEMS.map((item) => {
        const s = this._shop(item);
        return el(
          'button',
          { type: 'button', class: `opcion opcion-emoji${s.ok ? ' tuyo' : ''}${s.cls}`, 'data-k': itemKey(item), title: s.ok ? `${item.name}: tuyo` : s.title, 'aria-label': `${item.e} ${item.name}: ${s.ok ? 'tuyo' : s.label}`, onclick: () => this._pick(item, () => {}) },
          el('span', { class: 'oe-glifo', 'aria-hidden': 'true', text: item.e }),
          el('span', { class: 'oe-nombre', text: item.name }),
          el('span', { class: 'oe-estado', text: s.ok ? '✓ Tuyo' : s.label }),
        );
      }),
    );
    this._decorateCollection(box);
  }

  _renderSelector(box, items, current, preview, apply) {
    box.replaceChildren(
      ...items.map((item) => {
        const s = this._shop(item);
        const btn = el(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(item.id === current),
            class: `opcion${s.cls}`,
            'data-k': itemKey(item),
            disabled: s.disabled,
            title: s.title,
            onclick: () => this._pick(item, () => apply(item.id)),
          },
          emblemCanvas({ ...preview(item), flag: '' }, 30),
          el('span', { text: s.ok ? item.name : s.label }),
        );
        return btn;
      }),
    );
  }

  /** Nivel, XP y estadísticas; con `count`, las cifras suben desde cero. */
  renderProgress(count = false) {
    const p = this.profile;
    const s = p.stats;
    const int = (n) => formatNumber(Math.round(n));
    // [etiqueta, valor, formato, icono, destacada]
    const rows = [
      ['Partidas', s.partidas, int, 'bandera'],
      ['Victorias', s.victorias, int, 'copa', true],
      ['De cada 100, ganadas', s.partidas ? (100 * s.victorias) / s.partidas : 0, (n) => `${Math.round(n)} %`, 'diana'],
      ['Naciones eliminadas', s.eliminaciones, int, 'espadas'],
      ['Mayor territorio', s.mejorPct || 0, formatPercent, 'mapa', true],
      ['Victoria más rápida', s.mejorTiempo, (n) => (n == null ? '—' : formatTime(n)), 'rayo'],
      ['Tiempo jugado', s.tiempoJugado || 0, (n) => formatTime(Math.round(n)), 'reloj'],
      ['Edificios construidos', s.edificios, int, 'castillo'],
      ['Alianzas firmadas', s.alianzas, int, 'manos'],
      ['Partidas online', s.online, int, 'globo'],
    ];
    // Puesto medio y mejor puesto (de las partidas del historial que lo guardaron)
    const placed = p.historial.filter((g) => g.puesto > 0 && g.de > 1);
    if (placed.length) {
      rows.push(['Puesto medio', placed.reduce((a, g) => a + g.puesto, 0) / placed.length, (n) => `${Math.round(n)}.º`, 'podio']);
      rows.push(['Mejor puesto', Math.min(...placed.map((g) => g.puesto)), (n) => `${Math.round(n)}.º`, 'medalla']);
    }
    rows.push(['Clasificatorias', s.clasificatorias || 0, int, 'escudo']);
    rows.push(['Retos completados', (s.retosDiarios || 0) + (s.retosSemanales || 0), int, 'check']);
    rows.push(['Monedas ganadas', s.monedasGanadas || 0, int, 'moneda']);
    $('estadisticas').replaceChildren(
      ...rows.map(([k, v, fmt, ic, big]) => {
        const val = el('strong', { class: 'ef-valor', text: fmt(v) });
        if (count && typeof v === 'number' && v > 0) contar(val, v, { de: 0, ms: 800, formato: fmt });
        const icono = el('span', { class: 'ef-icono' });
        icono.innerHTML = STAT_ICONS[ic] || '';
        return el('div', { class: `est-ficha${big ? ' grande' : ''}` }, icono, val, el('small', { class: 'ef-etq', text: k }));
      }),
    );
    llenarAlVer($('perfil-resumen'));
    this.renderProfileRank();
  }

  /** Bloque «Clasificatoria» del perfil: rango, cifras y la gráfica de tus PL. */
  renderProfileRank() {
    const r = this.profile.rango;
    if (!r || !$('pc-cab')) return;
    const placing = inPlacement(r);
    const k = rankOf(r.puntos);
    $('pc-cab').replaceChildren(
      badgeCanvas(r, 40),
      el('div', { class: 'ry-textos' },
        el('strong', { text: placing ? `Colocación ${r.colocacion}/${PLACEMENT_GAMES}` : k.label, style: placing ? '' : `color: rgb(${k.league.color.join(',')})` }),
        el('span', { text: placing ? 'Sin liga todavía' : `${k.pl} PL · mejor esta temporada: ${rankOf(Math.max(r.mejor, r.puntos)).label}` })),
    );
    const hist = [...r.historial].reverse();
    const c = $('perfil-graf-pl');
    c.hidden = hist.length < 2;
    $('pc-nota').textContent = hist.length < 2 ? 'Juega clasificatorias para ver aquí cómo evolucionan tus puntos.' : `${r.victorias} victorias en ${r.partidas} partidas esta temporada${r.anteriores.length ? ` · temporada anterior: ${r.anteriores[0].liga}` : ''}.`;
    if (hist.length >= 2 && !$('perfil-resumen').hidden && this.view === 'perfil') {
      requestAnimationFrame(() => drawChart(c, [{ me: true, stroke: '#d6b8ff', points: hist.map((h, i) => [i + 1, h.puntos]) }], {
        format: (v) => String(Math.round(v)),
        xFormat: (v) => `${Math.round(v)}`,
        fitX: true,
        fitY: true,
        fillColor: 'rgba(196, 126, 255, 0.25)',
      }));
    }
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
    $('dj-cuerpo').replaceChildren(head, el('dl', { class: 'estadisticas fj-datos' }, ...facts.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])));
    abrirDialogo($('dialogo-jugador'));
  }

  /** Ficha de una partida del historial: resultado, cifras y la curva de tu territorio. */
  openGameCard(g) {
    const win = g.resultado.startsWith('victoria');
    $('dp-titulo').textContent = `${win ? 'Victoria' : g.resultado === 'abandonada' ? 'Abandonada' : 'Derrota'} · ${mapLabel(g.mapa)}`;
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
    abrirDialogo($('dialogo-partida'));
    if (chart) {
      const step = g.duracion / (g.curva.length - 1);
      requestAnimationFrame(() => drawChart(chart, [{ me: true, points: g.curva.map((v, i) => [i * step, v / 1000]) }], { format: (v, max) => `${(v * 100).toLocaleString('es-ES', { maximumFractionDigits: max < 0.1 ? 1 : 0 })} %` }));
    }
  }

  /** Sub-pestaña del perfil: 'resumen', 'amigos' o 'aspecto' (el clan es una página aparte). */
  _profileTab(tab, anim = true) {
    // El clan tiene su propia página (doc-2.5)
    if (tab === 'clan') {
      this.go('clan');
      return;
    }
    if (!$(`perfil-${tab}`)) tab = 'resumen';
    this.profileTab = tab;
    for (const b of document.querySelectorAll('#perfil-pestanas [data-perfil]')) b.setAttribute('aria-selected', String(b.dataset.perfil === tab));
    rodar($('perfil-pestanas'));
    const on = $(`perfil-${tab}`);
    for (const pnl of document.querySelectorAll('#perfil-pestanas ~ .perfil-panel')) if (pnl !== on) pnl.hidden = true;
    if (anim && this.view === 'perfil') mostrar(on, { y: 8, scale: 1, ms: 220 });
    else on.hidden = false;
    underline($('perfil-pestanas'), anim);
    if (tab === 'resumen' && this.view === 'perfil') this.renderProgress(true);
    // Amigos y clan (social-ui.js) se pintan al verse
    $('perfil-pestanas').dispatchEvent(new CustomEvent('pestana', { detail: tab }));
  }

  /**
   * Chapas sociales de la tarjeta del perfil: tu clan y tus amigos (las pone
   * social-ui.js cuando llegan los datos; null sin cuenta).
   */
  setSocialSummary(sum) {
    const box = $('tp-chapas-social');
    if (!box) return;
    if (!sum) {
      box.replaceChildren();
      return;
    }
    const chips = [];
    // El clan, como atajo a su página (doc-2.5)
    if (sum.clan) chips.push(el('button', { type: 'button', class: 'tp-chapa chapa-clan', title: `Ir a tu clan: ${sum.clan.nombre}`, onclick: () => this.go('clan') }, el('b', { text: `[${sum.clan.tag}]` }), ` ${sum.clan.nombre}`));
    else chips.push(el('button', { type: 'button', class: 'tp-chapa chapa-clan sin-clan', onclick: () => this.go('clan') }, 'Sin clan · buscar uno ›'));
    chips.push(el('span', { class: 'tp-chapa chapa-amigos', title: 'Amigos en línea / amigos' }, el('i', { class: sum.enLinea ? 'punto-linea' : 'punto-fuera' }), `${sum.enLinea ? `${sum.enLinea} en línea · ` : ''}${sum.amigos} ${sum.amigos === 1 ? 'amigo' : 'amigos'}`));
    box.replaceChildren(...chips);
  }

  /** Vista previa fija de tu nación en «Aspecto»: estandarte, emblema con marco, nombre, título y patrón. */
  renderPreview() {
    const p = this.profile;
    $('vp-estandarte').className = `vp-estandarte est-${p.estandarte}`;
    const c = $('vp-emblema');
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    drawEmblem(ctx, p.emblema, c.width / 2, c.height / 2, c.width * 0.62);
    drawFrame(ctx, p.marco, c.width / 2, c.height / 2, c.width * 0.62);
    $('vp-nombre').textContent = p.nombre || 'Mi nación';
    $('vp-nombre').style.color = nameColorOf(p);
    $('vp-titulo').textContent = titleName(p) || 'Sin título';
    // El patrón sobre tu color, con un trozo de costa, como se ve en el mapa
    const pc = $('vp-patron');
    const src = patternCanvas(p.patron, p.color, pc.width, pc.height);
    const g = pc.getContext('2d');
    g.fillStyle = '#16365f';
    g.fillRect(0, 0, pc.width, pc.height);
    g.save();
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(pc.width * 0.78, 0);
    g.bezierCurveTo(pc.width * 0.7, pc.height * 0.3, pc.width * 0.86, pc.height * 0.62, pc.width * 0.74, pc.height);
    g.lineTo(0, pc.height);
    g.closePath();
    g.clip();
    g.drawImage(src, 0, 0);
    g.restore();
    g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(pc.width * 0.78, 0);
    g.bezierCurveTo(pc.width * 0.7, pc.height * 0.3, pc.width * 0.86, pc.height * 0.62, pc.width * 0.74, pc.height);
    g.stroke();
    $('vp-etiqueta').textContent = p.nombre || 'Mi nación';
    $('vp-etiqueta').style.color = nameColorOf(p);
    $('vp-escena')?.replaceChildren(this._skinScene(320, 96));
  }

  /** Últimas partidas en el resumen del perfil (el historial entero, en Clasificación). */
  renderHistoryShort() {
    const h = this.profile.historial;
    const box = $('perfil-historial');
    const all = el('button', { type: 'button', class: 'enlace-ini', onclick: () => {
      this.table = 'historial';
      this.setView('clasificacion');
    } }, 'Ver todo el historial ', el('span', { 'aria-hidden': 'true', text: '›' }));
    if (!h.length) {
      box.replaceChildren(emptyState('📜', 'Aún no hay partidas', 'Juega una y aquí verás cómo te fue.', el('button', { type: 'button', class: 'principal', onclick: () => this._mode('rapida'), text: 'Partida rápida' })));
      return;
    }
    box.replaceChildren(
      el('ul', { class: 'historial-corto' },
        ...h.slice(0, 5).map((g) => {
          const win = g.resultado.startsWith('victoria');
          return el('li', { class: 'fila-boton', tabindex: '0', title: 'Ver la partida', onclick: () => this.openGameCard(g), onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), this.openGameCard(g)) },
            el('span', { class: `hc-resultado${win ? ' gana' : ''}`, text: win ? 'Victoria' : 'Derrota' }),
            el('span', { class: 'hc-mapa' }, el('strong', { text: mapLabel(g.mapa) }), el('small', { text: `${new Date(g.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}${placeText(g) ? ` · ${placeText(g)}` : ''}${g.online ? ' · online' : ''}` })),
            el('span', { class: 'hc-dato', text: formatPercent(g.pct) }),
            el('span', { class: 'hc-dato', text: formatTime(g.duracion) }));
        })),
      all,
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

  renderPatterns() {
    const p = this.profile;
    $('sel-patrones').replaceChildren(
      ...PATTERNS.map((item) => {
        const s = this._shop(item);
        return el(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(item.id === p.patron),
            class: `patron${s.cls}`,
            'data-k': itemKey(item),
            disabled: s.disabled,
            title: s.title,
            onclick: () => this._pick(item, () => (p.patron = item.id)),
          },
          patternCanvas(item.id, p.color),
          el('span', { class: 'patron-nombre', text: item.name }),
          s.ok ? null : el('span', { class: 'patron-req', text: s.label }),
        );
      }),
    );
    this._decorateCollection($('sel-patrones'));
    this._applyColFilter();
  }

  // --------------------------------------------------------------- logros

  /** Progreso (doc-2.5): cabecera, cofre de monedas, retos, camino de recompensas y gestas. */
  renderAchievements() {
    this._renderProgressHead();
    this._renderChest();
    this.renderDaily();
    this._renderRewardPath();
    this._renderDeeds();
    this._chestClock();
  }

  /** Cabecera: anillo de nivel, nombre, barra de experiencia y tus monedas. */
  _renderProgressHead() {
    const p = this.profile;
    const info = levelInfo(p.xp);
    const k = Math.max(0, Math.min(1, info.progress));
    const done = ACHIEVEMENTS.filter((a) => hasAchievement(p, a.id)).length;
    const col = this._collectionCount();
    const ring = el('div', { class: 'prg-anillo', role: 'img', 'aria-label': `Nivel ${info.level}: llevas el ${Math.round(k * 100)} % del camino al nivel ${info.level + 1}` });
    // (estático: es un trazo de SVG; lo que se mueve es la barra)
    ring.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="prg-anillo-oro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c2"/><stop offset="0.5" stop-color="#f2b33d"/><stop offset="1" stop-color="#b47f22"/></linearGradient></defs><circle class="prg-anillo-fondo" cx="60" cy="60" r="52"/><circle class="prg-anillo-arco${k < 0.01 ? ' vacio' : ''}" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${(k * 100).toFixed(2)} 100" transform="rotate(-90 60 60)"/></svg>`;
    ring.append(el('span', { class: 'prg-anillo-txt' }, el('small', { text: 'Nivel' }), el('strong', { text: String(info.level) })));
    const coins = el('strong', { id: 'prg-monedas-n', class: 'prg-monedas-n' });
    const head = $('prg-cab');
    const prevCoins = $('prg-monedas-n')?._cifra;
    head.replaceChildren(
      ring,
      el('div', { class: 'prg-cab-info' },
        el('div', { class: 'prg-cab-nombre' },
          el('strong', { text: p.nombre || 'Sin nombre', style: `color:${nameColorOf(p)}` }),
          el('span', { text: titleName(p) || 'Recluta' })),
        el('div', { class: 'prg-xp llena-al-ver', role: 'progressbar', 'aria-label': 'Experiencia', 'aria-valuemin': '0', 'aria-valuemax': String(info.next - info.start), 'aria-valuenow': String(p.xp - info.start) },
          el('span', { style: `--p:${k.toFixed(3)}` })),
        el('div', { class: 'prg-xp-pie' },
          el('b', { text: `${formatNumber(p.xp - info.start)} / ${formatNumber(info.next - info.start)} XP` }),
          el('small', { text: `Te faltan ${formatNumber(info.next - p.xp)} XP para el nivel ${info.level + 1}` }))),
      el('div', { class: 'prg-cab-datos' },
        el('button', { type: 'button', class: 'prg-dato prg-dato-monedas', title: 'Tus monedas: gástalas en la tienda', onclick: () => this.openCollection(this.colTab || 'emblema') },
          el('span', { class: 'prg-moneda', 'aria-hidden': 'true', id: 'prg-monedas-ico' }),
          el('span', { class: 'prg-dato-txt' }, coins, el('small', { text: 'Monedas · tienda ›' }))),
        el('div', { class: 'prg-dato' },
          el('span', { class: 'prg-dato-ico', 'aria-hidden': 'true', text: '🏆' }),
          el('span', { class: 'prg-dato-txt' }, el('strong', { text: `${done}/${ACHIEVEMENTS.length}` }), el('small', { text: 'Gestas' }))),
        el('button', { type: 'button', class: 'prg-dato', title: 'Abrir tu colección', onclick: () => this.openCollection(this.colTab || 'emblema') },
          el('span', { class: 'prg-dato-ico', 'aria-hidden': 'true', text: '🎒' }),
          el('span', { class: 'prg-dato-txt' }, el('strong', { text: `${col.have}/${col.total}` }), el('small', { text: 'Colección' })))),
    );
    // La cifra sigue desde la que había (el cofre la hace subir contando)
    coins._cifra = prevCoins;
    contar(coins, p.monedas || 0, { formato: coinText });
    llenarAlVer(head);
  }

  // -------------------------------------------------------- cofre de monedas

  /** Cofre de monedas: se llena solo en 4 horas; lleno, «Recoger». `nuevo`: acaba de vaciarse. */
  _renderChest(nuevo = false) {
    const box = $('prg-cofre');
    if (!box || this._chestBusy) return;
    const st = chestState(this.profile);
    const hours = Math.round(CHEST_MS / 3600000);
    const art = el('div', { class: `prg-cofre-arte${st.full ? ' lleno' : ''}`, 'aria-hidden': 'true' });
    art.innerHTML = CHEST_SVG;
    const btn = el('button', { type: 'button', class: `principal prg-recoger${st.full ? ' btn-brillo' : ''}`, disabled: !st.full, 'aria-label': st.full ? `Recoger ${CHEST_COINS} monedas` : 'El cofre se está llenando', onclick: () => this._collectChest() },
      el('span', { class: 'prg-moneda', 'aria-hidden': 'true' }),
      el('span', { text: st.full ? `Recoger ${CHEST_COINS}` : 'Llenándose…' }));
    box.classList.toggle('lleno', st.full);
    box.replaceChildren(
      el('div', { class: 'prg-bloque-cab' },
        el('h2', { id: 'prg-cofre-h', text: 'Cofre de monedas' }),
        el('span', { class: 'prg-premio', title: `Da ${CHEST_COINS} monedas` }, el('span', { class: 'prg-moneda', 'aria-hidden': 'true' }), el('b', { text: String(CHEST_COINS) }))),
      el('div', { class: 'prg-cofre-cuerpo' },
        art,
        el('div', { class: 'prg-cofre-info' },
          el('strong', { class: 'prg-cofre-estado', 'aria-live': 'polite', text: st.full ? '¡Está lleno!' : 'Se está llenando' }),
          el('div', { class: 'prg-cofre-barra', role: 'progressbar', 'aria-label': 'Cofre', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.floor(st.fill * 100)) },
            el('span', { class: 'prg-cofre-relleno', style: `--p:${(nuevo ? 0 : st.fill).toFixed(4)}` })),
          el('small', { class: 'prg-cofre-reloj', role: 'timer', text: this._chestText(st) }),
          btn)),
      el('p', { class: 'prg-nota', text: `Se rellena solo cada ${hours} horas, juegues o no. Recógelo cuando esté lleno y vuelve a empezar.` }),
    );
    this._chestFull = st.full;
    $('tab-logros')?.classList.toggle('cofre-lleno', st.full);
    // Recién vaciado: la barra sale de cero (sin saltos)
    if (nuevo) requestAnimationFrame(() => requestAnimationFrame(() => box.querySelector('.prg-cofre-relleno')?.style.setProperty('--p', st.fill.toFixed(4))));
  }

  /** «Se llena en 2 h 13 min» (o «Recógelo ya»). */
  _chestText(st) {
    if (st.full) return `Recoge ${CHEST_COINS} monedas ya`;
    const ms = st.msLeft;
    if (ms < 60000) return `Se llena en ${Math.max(1, Math.ceil(ms / 1000))} s`;
    const mins = Math.ceil(ms / 60000);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `Se llena en ${h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`}`;
  }

  /**
   * Reloj de Progreso: cada segundo, mientras se ve, la cuenta atrás del
   * cofre (y, cuando se llena, el cofre lleno) y la de los retos. El aviso
   * de la pestaña también se enciende si se llena estando en otra vista.
   */
  _chestClock() {
    if (this._chestTimer) return;
    this._chestTimer = setInterval(() => {
      if ($('inicio').hidden || document.hidden || this._chestBusy) return;
      const st = chestState(this.profile);
      if (st.full !== this._chestFull) {
        this._renderChest();
        if (st.full && this.view === 'logros' && !sinMovimiento()) $('prg-cofre')?.querySelector('.prg-cofre-arte')?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(0.2, 1.35, 0.4, 1)' });
        return;
      }
      if (this.view !== 'logros') return;
      const box = $('prg-cofre');
      const bar = box?.querySelector('.prg-cofre-relleno');
      if (bar) {
        bar.style.setProperty('--p', st.fill.toFixed(4));
        bar.parentElement.setAttribute('aria-valuenow', String(Math.floor(st.fill * 100)));
      }
      const clock = box?.querySelector('.prg-cofre-reloj');
      const text = this._chestText(st);
      if (clock && clock.textContent !== text) clock.textContent = text;
      const rc = $('prg-retos-reloj');
      const rt = this._challengeClock(this.retoModo === 'semana');
      if (rc && rc.textContent !== rt) rc.textContent = rt;
    }, 1000);
  }

  /** «Recoger»: suma las monedas y, con animación, abre el cofre y las lleva volando a tu contador. */
  _collectChest() {
    if (this._chestBusy) return;
    const p = this.profile;
    const before = p.monedas || 0;
    const got = collectChest(p);
    if (!got) {
      this._renderChest();
      return;
    }
    this.h.onProfileChange?.(true); // guardar y subir a la nube / la cuenta
    const art = $('prg-cofre')?.querySelector('.prg-cofre-arte');
    const done = () => {
      this._chestBusy = false;
      this.renderChip();
      this._renderProgressHead();
      this._renderChest(true);
    };
    if (sinMovimiento() || !art || !art.animate) {
      this.h.sound?.('coins');
      done();
      this._flash(`+${got} monedas del cofre`, true);
      return;
    }
    this._chestBusy = true;
    this._chestBurst(art, got, before).then(done, done);
  }

  /**
   * La animación de recoger: el cofre se encoge, salta y se abre; sale un
   * destello y las monedas estallan hacia arriba y vuelan en curva hasta el
   * contador de arriba (el de la barra si se ve, si no el de la cabecera),
   * que cuenta hacia arriba con cada llegada. Solo transform y opacidad.
   */
  _chestBurst(art, got, before) {
    const box = $('prg-cofre');
    const btn = box.querySelector('.prg-recoger');
    btn.disabled = true;
    btn.classList.remove('btn-brillo');
    btn.lastChild.textContent = '¡Recogido!';
    btn.setAttribute('aria-label', `Recogidas ${got} monedas`);
    box.querySelector('.prg-cofre-estado').textContent = `+${got} monedas`;
    const visible = (n) => {
      if (!n) return null;
      const r = n.getBoundingClientRect();
      return r.width && r.bottom > 0 && r.top < innerHeight && r.left >= 0 && r.right <= innerWidth ? r : null;
    };
    const chip = $('chip-monedas');
    const heroIco = $('prg-monedas-ico');
    const target = visible(chip) ? chip : heroIco;
    const tr = target.getBoundingClientRect();
    const ar = art.getBoundingClientRect();
    const sx = ar.left + ar.width / 2;
    const sy = ar.top + ar.height * 0.42;
    const tx = (visible(chip) ? tr.left + 16 : tr.left + tr.width / 2) - sx;
    const ty = tr.top + tr.height / 2 - sy;
    const layer = el('div', { class: 'prg-vuelo', 'aria-hidden': 'true' });
    document.body.append(layer);
    const anims = [];
    const add = (node, frames, opts) => {
      const a = node.animate(frames, { fill: 'both', ...opts });
      anims.push(a);
      return a;
    };
    // 1) El cofre: se agacha, salta y se abre (la tapa la mueve la clase)
    this.h.sound?.('abrir');
    add(art, [
      { transform: 'none' },
      { transform: 'translateY(4px) scale(1.08, 0.88)', offset: 0.22 },
      { transform: 'translateY(-14px) scale(0.94, 1.08)', offset: 0.5 },
      { transform: 'translateY(0) scale(1.03, 0.97)', offset: 0.78 },
      { transform: 'none' },
    ], { duration: 560, easing: 'ease-out', fill: 'none' });
    setTimeout(() => art.classList.add('abierto'), 200);
    // 2) Destello y «+80» que sube
    const at = (x, y, cls, text = '') => {
      const n = el('span', { class: cls, text });
      n.style.left = `${x}px`;
      n.style.top = `${y}px`;
      layer.append(n);
      return n;
    };
    add(at(sx, sy, 'prg-destello'), [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(0.2)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.35 },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(1.7)' },
    ], { duration: 900, delay: 260, easing: 'ease-out' });
    add(at(sx, ar.top + ar.height * 0.2, 'prg-mas', `+${got}`), [
      { opacity: 0, transform: 'translate(-50%, 10px) scale(0.6)' },
      { opacity: 1, transform: 'translate(-50%, -14px) scale(1.15)', offset: 0.25 },
      { opacity: 1, transform: 'translate(-50%, -28px) scale(1)', offset: 0.7 },
      { opacity: 0, transform: 'translate(-50%, -42px) scale(1)' },
    ], { duration: 1400, delay: 620, easing: 'ease-out' });
    // Chispas alrededor
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
      const d = 60 + Math.random() * 40;
      add(at(sx, sy, 'prg-chispa-vuela'), [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(0.3)' },
        { opacity: 1, transform: `translate(calc(-50% + ${Math.cos(ang) * d * 0.5}px), calc(-50% + ${Math.sin(ang) * d * 0.5}px)) scale(1)`, offset: 0.3 },
        { opacity: 0, transform: `translate(calc(-50% + ${Math.cos(ang) * d}px), calc(-50% + ${Math.sin(ang) * d}px)) scale(0.4)` },
      ], { duration: 700, delay: 280 + i * 12, easing: 'ease-out' });
    }
    // 3) Las monedas: estallan hacia arriba y vuelan en curva hasta el contador
    const N = 14;
    const FLY = 980;
    let landed = 0;
    for (let i = 0; i < N; i++) {
      const ang = -Math.PI / 2 + (i / (N - 1) - 0.5) * 2.4 + (Math.random() - 0.5) * 0.3;
      const r = 58 + Math.random() * 46;
      const bx = Math.cos(ang) * r;
      const by = Math.sin(ang) * r * 0.9 - 10;
      // Punto de control de la curva: hacia un lado del camino, según dónde salió
      const mx = bx + (tx - bx) * 0.55 + (bx > 0 ? 40 : -40);
      const my = by + (ty - by) * 0.35 - 30;
      const coin = at(sx, sy, 'prg-moneda prg-moneda-vuela');
      const spin = (Math.random() < 0.5 ? -1 : 1) * (200 + Math.random() * 260);
      const a = add(coin, [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(0.3) rotate(0deg)', easing: 'cubic-bezier(0.15, 0.7, 0.3, 1)' },
        { opacity: 1, transform: `translate(calc(-50% + ${bx}px), calc(-50% + ${by}px)) scale(1.15) rotate(${spin * 0.4}deg)`, offset: 0.3, easing: 'ease-in-out' },
        { opacity: 1, transform: `translate(calc(-50% + ${bx * 1.04}px), calc(-50% + ${by + 8}px)) scale(1.05) rotate(${spin * 0.5}deg)`, offset: 0.42, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' },
        { opacity: 1, transform: `translate(calc(-50% + ${mx}px), calc(-50% + ${my}px)) scale(0.9) rotate(${spin * 0.8}deg)`, offset: 0.72, easing: 'cubic-bezier(0.3, 0, 0.9, 0.6)' },
        { opacity: 0.9, transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(0.55) rotate(${spin}deg)` },
      ], { duration: FLY + i * 18, delay: 330 + i * 42 });
      a.addEventListener('finish', () => {
        coin.remove();
        landed++;
        // La primera que llega pone a contar los contadores; cada una da un golpecito
        if (landed === 1) {
          this.h.sound?.('coins');
          this.renderChip();
          contar($('prg-monedas-n'), this.profile.monedas || 0, { de: before, ms: 700, formato: coinText });
        }
        target.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' });
      });
    }
    // 4) Cuando acaban todas: se cierra la tapa y se quita la capa
    const all = Promise.all(anims.map((a) => a.finished)).then(() => new Promise((res) => setTimeout(res, 160)));
    const safety = new Promise((res) => setTimeout(res, 4000));
    return Promise.race([all, safety]).finally(() => {
      art.classList.remove('abierto');
      layer.remove();
    });
  }

  // --------------------------------------------------------------- retos

  /** «Cambian en 18 h 49 min» (hoy) o «Cambian en 2 d 19 h» (semana). */
  _challengeClock(week) {
    const now = new Date();
    if (week) {
      const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((8 - (now.getDay() || 7)) % 7 || 7));
      const hours = Math.max(1, Math.round((monday - now) / 3600000));
      return `Cambian en ${Math.floor(hours / 24)} d ${hours % 24} h`;
    }
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const mins = Math.max(1, Math.round((midnight - now) / 60000));
    return `Cambian en ${Math.floor(mins / 60)} h ${mins % 60} min`;
  }

  /** Retos: los tres de hoy (o de la semana) en tarjetas grandes, con su barra, su premio y el bonus. */
  renderDaily() {
    const p = this.profile;
    this.retoModo ??= 'hoy';
    const daily = ensureDaily(p);
    const weekly = ensureWeekly(p);
    const week = this.retoModo === 'semana';
    const d = week ? weekly : daily;
    const pool = week ? WEEKLY : DAILY;
    const bonus = week ? WEEKLY_BONUS : DAILY_BONUS;
    const count = (x) => x.retos.filter((id) => x.hechos[id]).length;
    const modo = $('prg-retos-modo');
    const hadFocus = modo.contains(document.activeElement);
    segmented(modo, [['hoy', `Hoy ${count(daily)}/3`], ['semana', `Semana ${count(weekly)}/3`]], this.retoModo, (v) => {
      this.retoModo = v;
      this.renderDaily();
    });
    if (hadFocus) modo.querySelector('[aria-checked="true"]')?.focus();
    $('prg-retos-reloj').textContent = this._challengeClock(week);
    const list = $('prg-retos-lista');
    list.replaceChildren(
      ...d.retos.flatMap((id) => {
        const r = pool.find((x) => x.id === id);
        if (!r) return [];
        const prog = Math.min(r.need, d.progreso[id] || 0);
        const hecho = !!d.hechos[id];
        const only = r.perfil ? `Solo con el perfil ${PROFILES[r.perfil]?.name || r.perfil}` : '';
        return el('li', { class: `prg-reto${hecho ? ' hecho' : ''}` },
          el('span', { class: 'prg-reto-icono', 'aria-hidden': 'true', text: r.icon }),
          el('div', { class: 'prg-reto-texto' },
            el('strong', { text: r.name }),
            only ? el('small', { text: only }) : null),
          el('div', { class: 'prg-reto-pie' },
            el('div', { class: 'prg-reto-barra llena-al-ver', 'aria-hidden': 'true' }, el('span', { style: `--p:${(prog / r.need).toFixed(3)}` })),
            el('span', { class: 'prg-reto-cuenta', text: hecho ? '✓ Hecho' : `${formatNumber(prog)} / ${formatNumber(r.need)}` }),
            el('span', { class: 'prg-premio', title: `${r.coins} monedas` }, el('span', { class: 'prg-moneda', 'aria-hidden': 'true' }), el('b', { text: coinText(r.coins) }))));
      }),
    );
    const n = count(d);
    $('prg-retos-bonus').classList.toggle('hecho', !!d.bonus);
    $('prg-retos-bonus').replaceChildren(
      el('span', { class: 'prg-pips', 'aria-hidden': 'true' }, ...[0, 1, 2].map((i) => el('span', { class: i < n ? 'on' : '' }))),
      el('span', { class: 'prg-bonus-txt', text: d.bonus ? `¡Los tres ${week ? 'de la semana' : 'de hoy'}! Bonus conseguido.` : `Haz los tres ${week ? 'de la semana' : 'de hoy'} y ganas un bonus` }),
      el('span', { class: 'prg-premio' }, el('span', { class: 'prg-moneda', 'aria-hidden': 'true' }), el('b', { text: `+${coinText(bonus)}` })),
    );
    llenarAlVer(list);
  }

  // ------------------------------------------------- camino de recompensas

  /** Camino de recompensas: tu nivel y los próximos niveles con lo que dan, en una pista horizontal. */
  _renderRewardPath() {
    const p = this.profile;
    const info = levelInfo(p.xp);
    const lvl = info.level;
    const byLevel = new Map();
    for (const item of COLLECTION.flatMap((c) => c.list)) {
      const L = item.unlock && item.unlock.level;
      if (!L || L <= lvl) continue;
      if (!byLevel.has(L)) byLevel.set(L, []);
      byLevel.get(L).push(item);
    }
    const levels = [...byLevel.keys()].sort((a, b) => a - b).slice(0, 6);
    const box = $('prg-camino');
    if (!levels.length) {
      $('prg-camino-nota').textContent = '';
      box.replaceChildren(el('li', { class: 'prg-camino-vacio' }, emptyState('🏅', 'Camino completado', 'Ya tienes todo lo que se gana con el nivel. Lo demás está en la tienda y en las gestas.')));
      return;
    }
    $('prg-camino-nota').textContent = `Próximo premio en el nivel ${levels[0]}`;
    const nodes = [
      el('li', { class: 'prg-paso actual' },
        el('span', { class: 'prg-paso-nivel' }, el('b', { text: String(lvl) })),
        el('small', { class: 'prg-paso-nombre', text: 'Tu nivel' })),
    ];
    for (const L of levels) {
      const items = byLevel.get(L);
      const shown = items.length <= 3 ? items : items.slice(0, 2);
      nodes.push(el('li', { class: 'prg-paso' },
        el('span', { class: 'prg-paso-nivel' }, el('b', { text: String(L) })),
        el('span', { class: 'prg-paso-premios' },
          ...shown.map((item) => {
            const rar = rarityOf(item);
            const b = el('button', { type: 'button', class: 'prg-paso-icono', style: `--rar:${rar.color}`, 'aria-label': `Nivel ${L}: ${item.name}`, onclick: () => this.openCollection(CATALOG.get(item.cat).col) }, this._itemIcon(item, 30));
            attachTip(b, () => this._itemTip(item));
            return b;
          }),
          items.length > shown.length ? el('span', { class: 'prg-paso-mas', text: `+${items.length - shown.length}` }) : null),
        el('small', { class: 'prg-paso-nombre', text: items.length === 1 ? items[0].name : `${items.length} premios` })));
    }
    box.replaceChildren(...nodes);
    // El tramo hasta el siguiente nivel se llena con la experiencia que llevas
    box.style.setProperty('--p', Math.max(0, Math.min(1, info.progress)).toFixed(3));
  }

  // --------------------------------------------------------------- gestas

  /** Gestas: categorías, filtro, «casi lo tienes» y una rejilla limpia con premio y progreso. */
  _renderDeeds() {
    const p = this.profile;
    this.gestaCat ??= 'todas';
    this.gestaFilter ??= 'todas';
    const done = ACHIEVEMENTS.filter((a) => hasAchievement(p, a.id)).length;
    const points = ACHIEVEMENTS.reduce((s, a) => s + (hasAchievement(p, a.id) ? achPoints(a) : 0), 0);
    $('logros-resumen').textContent = `${done} de ${ACHIEVEMENTS.length} · ${formatNumber(points)} puntos`;
    const inCat = (a) => this.gestaCat === 'todas' || achCategory(a.id) === this.gestaCat;
    const cats = [{ id: 'todas', name: 'Todas', icon: '📚' }, ...ACH_CATEGORIES];
    $('gestas-cats').replaceChildren(
      ...cats.map((c) => {
        const all = ACHIEVEMENTS.filter((a) => c.id === 'todas' || achCategory(a.id) === c.id);
        const got = all.filter((a) => hasAchievement(p, a.id)).length;
        return el('button', { type: 'button', class: 'prg-cat', 'aria-pressed': String(c.id === this.gestaCat), onclick: () => {
          this.gestaCat = c.id;
          this._renderDeeds();
          document.querySelector('#gestas-cats [aria-pressed="true"]')?.focus();
        } },
        el('span', { 'aria-hidden': 'true', text: c.icon }),
        el('span', { text: c.name }),
        el('small', { text: `${got}/${all.length}` }));
      }),
    );
    const filtro = $('gestas-filtro');
    const hadFocus = filtro.contains(document.activeElement);
    segmented(filtro, [['todas', 'Todas'], ['hechas', 'Conseguidas'], ['pendientes', 'Pendientes']], this.gestaFilter, (v) => {
      this.gestaFilter = v;
      this._renderDeeds();
    });
    if (hadFocus) filtro.querySelector('[aria-checked="true"]')?.focus();
    // «Casi lo tienes»: las tres pendientes más avanzadas de esta categoría
    const near = ACHIEVEMENTS.filter((a) => inCat(a) && !hasAchievement(p, a.id))
      .map((a) => ({ a, prog: achievementProgress(p, a) }))
      .filter((x) => x.prog && x.prog.have > 0 && x.prog.have < x.prog.need)
      .sort((x, y) => y.prog.have / y.prog.need - x.prog.have / x.prog.need)
      .slice(0, 3);
    const casi = $('prg-casi');
    casi.hidden = !near.length || this.gestaFilter === 'hechas';
    casi.replaceChildren(
      el('span', { class: 'prg-casi-etq', text: 'Casi lo tienes' }),
      ...near.map(({ a, prog }) => el('span', { class: 'prg-casi-item', title: a.desc },
        el('span', { 'aria-hidden': 'true', text: a.icon }),
        el('span', { class: 'prg-casi-txt' },
          el('b', { text: a.name }),
          el('span', { class: 'prg-mini-barra llena-al-ver', 'aria-hidden': 'true' }, el('span', { style: `--p:${(prog.have / prog.need).toFixed(3)}` }))),
        el('small', { text: `${formatNumber(prog.have)}/${formatNumber(prog.need)}` }))),
    );
    const rewardItems = (id) => COLLECTION.flatMap((c) => c.list.filter((i) => i.unlock && i.unlock.ach === id));
    const list = ACHIEVEMENTS.filter(inCat).filter((a) => {
      const has = hasAchievement(p, a.id);
      return this.gestaFilter === 'hechas' ? has : this.gestaFilter === 'pendientes' ? !has : true;
    });
    const rows = list.map((a) => {
      const when = hasAchievement(p, a.id) ? p.logros[a.id] : 0;
      const prog = when ? null : achievementProgress(p, a);
      const icons = rewardItems(a.id).map((item) => {
        const rar = rarityOf(item);
        const b = el('button', { type: 'button', class: 'prg-gesta-obj', style: `--rar:${rar.color}`, 'aria-label': `Premio: ${item.name}`, onclick: () => this.openCollection(CATALOG.get(item.cat).col) }, this._itemIcon(item, 20));
        attachTip(b, () => this._itemTip(item));
        return b;
      });
      return el('li', { class: `prg-gesta ${when ? 'hecha' : 'pendiente'}`, 'data-cat': achCategory(a.id) },
        el('span', { class: 'prg-gesta-icono', 'aria-hidden': 'true' }, el('span', { text: a.icon })),
        el('div', { class: 'prg-gesta-texto' },
          el('strong', { text: a.name }),
          el('small', { text: a.desc }),
          prog ? el('span', { class: 'prg-gesta-prog' },
            el('span', { class: 'prg-mini-barra llena-al-ver', 'aria-hidden': 'true' }, el('span', { style: `--p:${(prog.have / prog.need).toFixed(3)}` })),
            el('small', { text: `${formatNumber(prog.have)}/${formatNumber(prog.need)}` })) : null),
        el('div', { class: 'prg-gesta-pie' },
          when ? el('span', { class: 'prg-gesta-fecha', text: `✓ ${new Date(when).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}` }) : null,
          el('span', { class: 'prg-gesta-premios' },
            a.coins ? el('span', { class: 'prg-premio', title: `${a.coins} monedas` }, el('span', { class: 'prg-moneda', 'aria-hidden': 'true' }), el('b', { text: coinText(a.coins) })) : null,
            ...icons)));
    });
    $('lista-logros').replaceChildren(...(rows.length ? rows : [el('li', { class: 'prg-gesta-vacia' }, emptyState('📜', 'Nada por aquí', this.gestaFilter === 'hechas' ? 'Aún no tienes gestas de esta categoría.' : 'Las tienes todas. ¡Enhorabuena!'))]));
    llenarAlVer($('lista-logros'));
    llenarAlVer(casi);
  }

  // --------------------------------------------------------- clasificación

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
      box.replaceChildren(...this._ranksTable());
      if (anim) this.h.onLadderRefresh?.();
    }
    else if (this.table === 'global') box.replaceChildren(...this._globalTable());
    else if (this.table === 'records') box.replaceChildren(...this._recordsTable());
    else box.replaceChildren(...this._historyTable());
  }

  _globalTable() {
    const g = this.global;
    const records = () => el('button', { type: 'button', class: 'btn-sec', onclick: () => {
      this.table = 'records';
      this.renderTable(true);
    }, text: 'Ver tus récords' });
    if (!g.available) {
      return [emptyState('🌐', 'La tabla global estará disponible pronto', 'Mientras tanto, aquí tienes tus récords y tu historial.', records())];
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
    return out;
  }

  _historyTable() {
    const h = this.profile.historial;
    if (!h.length) return [emptyState('📜', 'Aún no has terminado ninguna partida', 'Cuando acabes una, saldrá aquí con su resultado, territorio y duración.', el('button', { type: 'button', class: 'principal', onclick: () => this._mode('rapida'), text: 'Partida rápida' }))];
    return [this._gamesTable(h)];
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

  /** kind: 'claude' | 'mqtt' | 'local' | 'connecting' | null; detail: texto opcional. */
  setNetStatus(kind, detail = '') {
    this.netKind = kind;
    const chip = $('estado-red');
    const labels = { claude: 'En línea', mqtt: 'En línea', local: 'Prueba entre pestañas', none: 'No disponible', connecting: 'Conectando…' };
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
          ? 'Las salas van por varios servidores a la vez (los públicos y el de Trinchera): entra quien tenga el enlace o el código desde cualquier dispositivo. Las públicas salen aquí.'
          : kind === 'local'
            ? 'Prueba entre pestañas: sin conexión con el servidor de salas, solo pueden unirse otras pestañas de este navegador. Copia el código y ábrelo en otra pestaña.'
            : kind === 'connecting'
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

  setRooms(rooms) {
    this.rooms = rooms;
    this.renderRooms();
    if (this.view === 'competitivo') this.renderQueue();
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
    if (kind === 'connecting' || kind === undefined) {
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

  /** Pinta el mapa `id` en un lienzo grande (recortado para llenarlo). */
  _paintMapInto(canvas, id) {
    if (canvas.dataset.mapa === id) return;
    canvas.dataset.mapa = id;
    const src = thumbCopy(id, 640);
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
    return { bots: RANKED_ROOM.bots, mapSize: RANKED_ROOM.mapSize, difficulty: RANKED_ROOM.difficulty, rules: { ...DEFAULT_RULES, profile: RANKED_ROOM.profile }, clasificatoria: true };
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
          style: rankedRoom ? `--liga: ${(rk ? rk.league.color : [196, 170, 120]).join(', ')}; --liga-osc: ${(rk ? rk.league.dark : [80, 66, 40]).join(', ')}` : null,
          tabindex: '0',
          onclick: card,
          onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), card()),
        },
        el('span', { class: 'sala-escudo' }, emblemCanvas(p.emblem, rankedRoom ? 56 : 34)),
        el('span', { class: 'sala-nombre' }, el('strong', { text: `${p.name}${p.isMe ? ' (tú)' : ''}` }), slots[i] ? el('small', { text: slots[i].solo ? 'Nación en solitario' : `Pareja ${slots[i].pair}` }) : el('small', { class: 'sala-nivel', text: `Nv ${p.level}` })),
        hasRank ? el('span', { class: 'sala-rango', style: `--liga: ${rk.league.color.join(', ')}` }, badgeCanvas(claim.puntos, rankedRoom ? 46 : 22), rankedRoom ? el('small', { text: rk.label }) : null) : rankedRoom ? el('span', { class: 'sala-rango sin', text: 'Sin rango' }) : null,
        el('span', { class: `tag-sala ${tag[1]}`, text: tag[0] }),
        el('span', { class: `check-sala${p.ready ? ' si' : ''}`, 'aria-label': p.ready ? 'Preparado' : 'Sin preparar', text: p.ready ? '✓' : '' }),
      );
      attachTip(li, () => `<div class="rt-cab"><strong class="rt-nombre" style="color:#fff">${esc(p.name)}</strong><div class="rt-fila"><span style="color:${hasRank ? `rgb(${rk.league.color.join(',')})` : '#c9cdd3'}">${esc(hasRank ? rk.label : 'Sin rango')}</span><span class="rt-tipo">Nivel ${p.level}</span></div></div>${p.title ? `<p class="rt-desc">${esc(p.title)}</p>` : ''}<p class="rt-linea">${esc(tag[0])} · clic para ver su ficha</p>`);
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
const CHEST_SVG = (() => {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const pt = (d, r) => `${(80 + Math.cos(a + d) * r).toFixed(1)},${(72 + Math.sin(a + d) * r).toFixed(1)}`;
    return `<polygon points="80,72 ${pt(-0.11, 92)} ${pt(0.11, 92)}"/>`;
  }).join('');
  const star = (x, y, s) => `<path class="prgc-chispa" d="M${x} ${y - s} Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y} Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s} Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y} Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s} Z"/>`;
  const coin = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="4" fill="url(#prgc-oro)" stroke="#8a5a10" stroke-width="1"/>`;
  return `<svg viewBox="0 0 160 150" aria-hidden="true">
<defs>
<linearGradient id="prgc-madera" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d552a"/><stop offset="1" stop-color="#4a2810"/></linearGradient>
<linearGradient id="prgc-madera-tapa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a86a33"/><stop offset="1" stop-color="#6a3916"/></linearGradient>
<linearGradient id="prgc-oro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="0.45" stop-color="#f2b33d"/><stop offset="1" stop-color="#a36a12"/></linearGradient>
<radialGradient id="prgc-luz" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff6d2" stop-opacity="0.95"/><stop offset="0.45" stop-color="#ffc94d" stop-opacity="0.42"/><stop offset="1" stop-color="#ffb300" stop-opacity="0"/></radialGradient>
<radialGradient id="prgc-rayo" gradientUnits="userSpaceOnUse" cx="80" cy="72" r="92"><stop offset="0.25" stop-color="#ffd36b" stop-opacity="0.55"/><stop offset="1" stop-color="#ffb300" stop-opacity="0"/></radialGradient>
<clipPath id="prgc-tapa-forma"><path d="M24 64 V46 C24 24 48 16 80 16 C112 16 136 24 136 46 V64 Z"/></clipPath>
</defs>
<g class="prgc-rayos" fill="url(#prgc-rayo)">${rays}</g>
<circle class="prgc-halo" cx="80" cy="72" r="72" fill="url(#prgc-luz)"/>
<ellipse class="prgc-sombra" cx="80" cy="134" rx="60" ry="7"/>
<g class="prgc-todo">
<g class="prgc-dentro"><ellipse cx="80" cy="64" rx="55" ry="11" fill="#2a1505"/>${coin(58, 62)}${coin(76, 60)}${coin(94, 61)}${coin(67, 57)}${coin(86, 56)}${coin(104, 63)}<ellipse cx="80" cy="56" rx="48" ry="14" fill="url(#prgc-luz)"/></g>
<g class="prgc-caja">
<rect x="22" y="64" width="116" height="64" rx="8" fill="url(#prgc-madera)" stroke="#2a1505" stroke-width="2"/>
<path d="M24 86 H136 M24 107 H136" stroke="#33190a" stroke-width="2" opacity="0.65"/>
<rect x="36" y="64" width="11" height="64" fill="url(#prgc-oro)"/><rect x="113" y="64" width="11" height="64" fill="url(#prgc-oro)"/>
<rect x="20" y="121" width="120" height="8" rx="3" fill="url(#prgc-oro)" stroke="#6b4310"/>
<rect x="67" y="72" width="26" height="30" rx="5" fill="url(#prgc-oro)" stroke="#6b4310" stroke-width="1.2"/>
<circle cx="80" cy="84" r="4" fill="#2a1505"/><path d="M78.4 85.5 h3.2 l1 7.5 h-5.2 z" fill="#2a1505"/>
<circle cx="41.5" cy="96" r="1.8" fill="#7a4d0e"/><circle cx="41.5" cy="114" r="1.8" fill="#7a4d0e"/><circle cx="118.5" cy="96" r="1.8" fill="#7a4d0e"/><circle cx="118.5" cy="114" r="1.8" fill="#7a4d0e"/>
</g>
<g class="prgc-tapa">
<path d="M24 64 V46 C24 24 48 16 80 16 C112 16 136 24 136 46 V64 Z" fill="url(#prgc-madera-tapa)" stroke="#2a1505" stroke-width="2"/>
<g clip-path="url(#prgc-tapa-forma)"><path d="M24 42 C44 33 116 33 136 42" stroke="#4e2a10" stroke-width="2" fill="none" opacity="0.6"/><rect x="36" y="10" width="11" height="60" fill="url(#prgc-oro)"/><rect x="113" y="10" width="11" height="60" fill="url(#prgc-oro)"/></g>
<path d="M32 33 C44 24 62 21 78 20.5" stroke="#ffe2b0" stroke-opacity="0.4" stroke-width="3" fill="none" stroke-linecap="round"/>
<rect x="20" y="58" width="120" height="9" rx="3" fill="url(#prgc-oro)" stroke="#6b4310"/>
<rect x="71" y="56" width="18" height="17" rx="3.5" fill="url(#prgc-oro)" stroke="#6b4310" stroke-width="1.2"/>
</g>
</g>
<g class="prgc-chispas">${star(22, 30, 7)}${star(140, 24, 6)}${star(146, 92, 5)}${star(12, 98, 5)}</g>
</svg>`;
})();

/** Monedas con todas sus cifras («1250», «12.500»): en Progreso se ven contar. */
function coinText(n) {
  return Math.max(0, Math.round(n)).toLocaleString('es-ES');
}
