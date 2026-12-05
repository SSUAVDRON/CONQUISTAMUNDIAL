// Guía del juego: un diálogo con pestañas (Controles, Economía, Combate y
// Diplomacia) con textos cortos e iconos. Sustituye a la lista larga de
// «Cómo se juega». Se abre desde Jugar, Ajustes y el menú en partida.
import { abrirDialogo, rodar, teclasGrupo } from './movimiento.js';

/** Iconos pequeños (trazos de 16 × 16). */
const ICONS = {
  raton: 'M8 1.5 a4.5 4.5 0 0 1 4.5 4.5 v4 a4.5 4.5 0 0 1 -9 0 v-4 A4.5 4.5 0 0 1 8 1.5 Z M8 1.5 V6.5 M3.5 6.5 H12.5',
  teclado: 'M1.5 4 h13 v8 h-13 Z M4 6.5 h0.01 M6.5 6.5 h0.01 M9 6.5 h0.01 M11.5 6.5 h0.01 M4.5 9.5 h7',
  bandera: 'M4 14.5 V2 M4 2.5 h8 l-2 3 2 3 H4',
  mapa: 'M1.5 4 l4 -1.5 5 1.5 4 -1.5 v9.5 l-4 1.5 -5 -1.5 -4 1.5 Z M5.5 2.5 v9.5 M10.5 4 v9.5',
  moneda: 'M8 3 a5 2.2 0 1 0 0.01 0 Z M3 5.2 v5.6 c0 1.2 2.2 2.2 5 2.2 s5 -1 5 -2.2 V5.2',
  ciudad: 'M2 14 V7 l3 -2 v9 M5 14 V4 h5 v10 M10 14 V8 h4 v6 M1 14 h14',
  engranaje: 'M8 10 a2 2 0 1 0 0 -4 a2 2 0 1 0 0 4 M8 1.5 v2 M8 12.5 v2 M1.5 8 h2 M12.5 8 h2 M3.4 3.4 l1.4 1.4 M11.2 11.2 l1.4 1.4 M3.4 12.6 l1.4 -1.4 M11.2 4.8 l1.4 -1.4',
  tropas: 'M5.5 3 a2 2 0 1 0 0.01 0 M11 3.5 a1.7 1.7 0 1 0 0.01 0 M1.5 13 c0 -2.5 1.8 -4 4 -4 s4 1.5 4 4 M9 9.3 c0.6 -0.2 1.3 -0.3 2 -0.3 c2 0 3.5 1.3 3.5 3.5',
  espadas: 'M3 3 L13 13 M13 3 L3 13 M2.5 10.5 L5.5 13.5 M10.5 13.5 L13.5 10.5',
  retirada: 'M13.2 8.6 A5.3 5.3 0 1 1 11.6 4.2 M12.2 1.6 V4.8 H9',
  cerco: 'M8 2 a6 6 0 1 0 0.01 0 M8 5.5 a2.5 2.5 0 1 0 0.01 0',
  barco: 'M2 10 h12 l-2 3.5 H4 Z M8 10 V2.5 M8 3 l4 4 H8',
  bomba: 'M7 5 a4.5 4.5 0 1 0 0.01 0 M10 4 l2 -2 M12 2 l1.5 0.5',
  escudo: 'M8 1.5 L13.5 3.5 V8 c0 3.2 -2.4 5.5 -5.5 6.5 C4.9 13.5 2.5 11.2 2.5 8 V3.5 Z',
  manos: 'M1.5 8 l3 -3 3 2 3 -2 4 3 M4.5 5 l-3 3 4 4 M11.5 5 l3 3 -4 4 M6 9.5 l2 2 M8 8 l2 2',
  corona: 'M2.5 12.5 h11 l-1 -7 -3 3 L8 4 6.5 8.5 l-3 -3 Z',
  pergamino: 'M4 2.5 h8 v11 H4 Z M6 5.5 h4 M6 8 h4 M6 10.5 h2.5',
  reloj: 'M8 2.5 a5.5 5.5 0 1 0 0.01 0 M8 5 V8.5 l2.5 1.5',
};

/** Contenido de cada pestaña: [icono, título, texto]. */
const TABS = [
  {
    id: 'controles',
    name: 'Controles',
    items: [
      ['raton', 'Ratón y dedo', 'Arrastra para moverte y usa la rueda (o pellizca) para el zoom. Clic (o toque) en tierra libre, en un vecino o en su nombre: atacar. Clic derecho o mantener pulsado sobre otra nación: su ficha, con sus tropas exactas (no ataca). En el móvil sale recogida en una línea; tócala para desplegarla.'],
      ['bandera', 'Despliegue', 'Tienes 30 segundos para hacer clic donde quieras empezar: un disco de tierra (52 casillas del documento: 87 de las de ahora, más pequeñas) y 2500 tropas. «Elegir por mí» busca un buen sitio. En línea ves dónde se colocan los rivales: un punto de su color con su nombre.'],
      ['teclado', 'Teclas', '1–9 y 0: fuerza de ataque del 10 al 100 % (o Mayús + rueda). C: ir a tu nación. V: ocultar la barra de abajo. I: desarrollo. Y: emojis. Mayús (mantenida): más detalles en las fichas, el tooltip y la clasificación. N: silenciar. + y −: zoom. Esc: cancelar o abrir el menú.'],
      ['ciudad', 'Construir', 'Los edificios van en tres grupos: Economía (Z mejorar la capital · Q ciudad · E puerto · F fábrica), Defensa (R puesto defensivo · H antimisiles · T buque) y Ataque (G silo · M bomba atómica · J bomba H · K MIRV). En el móvil, toca un grupo y elige en la bandeja (o arrastra el edificio de la bandeja al mapa). Luego, clic en el mapa: si no cabe justo ahí, va al hueco libre más cercano; los círculos rojos marcan lo que ocupa cada edificio. Mayús + clic construye varios seguidos. Para levantar varios de golpe (ciudades, puertos, fábricas, puestos y antimisiles), elige cuántos en la franja de colocar (×5, ×10, ×25 o Máx), toca dónde y se reparten alrededor: los ves en el mapa con lo que cuestan de verdad (cada uno sube el precio del siguiente) y no se construye nada hasta «Confirmar» (o Intro). «Mejorar ×N» sube un nivel a los que ya tienes, del más bajo al más alto. Con los puestos defensivos, «En línea» los reparte entre dos toques para cubrir una frontera. En «Desarrollo → Edificios» ves todos tus edificios por tipo y nivel, vas a ellos en el mapa y mejoras varios a la vez. Pasa el ratón por un edificio (o mantenlo pulsado en el móvil) para ver su ficha: qué te da con tus cifras, qué tienes ya y qué cambia al subir de nivel.'],
      ['mapa', 'Minimapa y combates', 'El minimapa (abajo a la izquierda) lleva a cualquier sitio con un clic. Clic en una tarjeta de combate: la cámara vuela a ese frente.'],
    ],
  },
  {
    id: 'economia',
    name: 'Economía',
    items: [
      ['moneda', 'Oro', 'Ganas 100 de oro por turno pase lo que pase y, además, tu territorio produce: cuanto más grande, más (medio mundo da unas diez veces el oro base). Suman también pesqueros, mercantes, trenes, regalos de aliados y el botín de quien elimines.'],
      ['corona', 'Tu ayuntamiento (capital)', 'Tu ayuntamiento, la capital amurallada, se funda solo al empezar la conquista, donde te desplegaste. Si prefieres otro sitio, múdalo con «Mover», en su panel: un toque y eliges la casilla nueva en el mapa. Es gratis, conserva nivel y banco y la primera vez no hay que esperar; después, 3 minutos entre mudanzas. Dentro de las murallas conquistarte cuesta seis veces más, en las afueras dos veces y media, las bombas no arrasan lo que hay dentro y su escudo derriba los misiles que se acercan. Su zona (murallas y afueras) es tu territorio de alrededor unido a ella por tierra: en el mapa, la muralla nace pequeña junto al edificio y se va levantando a medida que crece tu territorio, siempre por dentro de tu frontera y con el metal de su nivel; un tinte dorado marca lo que protege. Junto al nombre de cada nación, un escudo dorado dice el nivel de su capital. Mejorarla es clave pero cuesta oro y tropas, cada vez más (el botón grande de su panel, o Z; en el Arsenal del menú tienes cada nivel al detalle): cada nivel da +20 % de oro, mucho más banco y murallas más fuertes, y los niveles 3 a 12 traen premios (escudo, afueras, crecimiento, barcos, techo, comercio). Del 1 al 12 su emblema pasa de piedra a bronce, plata, oro y oro real; el 12, la ciudadela dorada, es muy difícil.'],
      ['corona', 'Banco de tropas', 'Guarda soldados en tu capital con el botón Guardar (o X: el 25 % de tus soldados cada vez) y sácalos cuando los necesites (Sacar todo o Mayús + X). Lo guardado no ataca ni frena tu regeneración y es la guarnición de la capital: mientras el banco tenga tropas, nadie puede tomar casillas de su zona; quien la ataque va vaciando el banco (cada soldado suyo que cae se lleva uno guardado) y solo con el banco a 0 empieza a entrar, contra las murallas. La zona es tu territorio alrededor de la capital unido a ella por tierra (se ajusta a la costa, los ríos y las fronteras). Con tus tropas al tope, la capital sigue reclutando hacia el banco. Si cae, quien la toma se lleva botín y la mitad del banco, y la refundas con la mitad de las mejoras.'],
      ['tropas', 'Trabajadores', 'Con la regla «Economía con trabajadores», el deslizador «Reparto» divide tu población entre soldados (atacan y defienden) y trabajadores (dan oro).'],
      ['ciudad', 'Edificios', 'Tu ayuntamiento los va desbloqueando al subir de nivel: ciudad y puesto defensivo desde el principio, puerto y buque al 2, fábrica al 4, antimisiles al 5, silo y bomba atómica al 6, bomba H al 8 y MIRV al 12. Ciudades: +25 000 de techo de tropas por nivel. Puertos: pesqueros que vuelven con oro (tantos como su nivel) y mercantes a puertos de otros países que os pagan a los dos. Fábricas: vías a las 3 estaciones más cercanas (o la vía que pisan) y trenes que dan oro en cada estación; cuantas más fábricas, más trenes (y cada uno rinde algo menos). Las obras tardan unos segundos.'],
      ['bandera', 'Lugares de interés', 'Los hexágonos dorados del mapa (tesoros, mercenarios, graneros, forjas, ruinas y fortalezas) dan un premio: oro o tropas al momento, un bono de unos segundos o una pequeña mejora para siempre. Luego aparece otro en otro sitio. Tus bonos activos salen arriba a la derecha con su temporizador debajo.'],
      ['escudo', 'Guarnición y activación', 'Los puntos estratégicos (núcleos, puertos clave y pasos) y los lugares de interés están defendidos por una guarnición fuerte: conquistar dentro de su anillo discontinuo cuesta cinco veces más, como atacar a un país grande. Al tomarlo no da nada todavía: pulsa el 💰 que sale debajo de él en el mapa y paga ese oro, que crece con tus ingresos; ya activo, aparece arriba a la derecha. Si lo pierdes, el nuevo dueño también tiene que pagar.'],
      ['bandera', 'Puntos en disputa', 'Cada tres minutos (la primera vez, a los 2 minutos de partida), varios puntos estratégicos que estén entre dos naciones entran en disputa durante 90 segundos: se quedan sin guarnición —se conquistan como cualquier otra casilla—, laten en dorado con su cuenta atrás y quien tenga cada uno cuando acabe se lleva un premio de oro. El premio es el mismo para cualquiera (lo que ingresa en un minuto una nación media) y solo lo cobra quien lo tiene al final: tomarlo y perderlo por el camino no da nada. La tarjeta 🎯 dice cuál te toca más de cerca, lo que queda y el premio; tócala para ir. Un punto no repite en la ronda siguiente, y cuando la partida ya se está decidiendo —queda en pie menos del 40 % de las naciones que empezaron, o alguien pasa del 35 % del mundo— no se abren más. Las naciones de la IA también van a por ellos. Se apaga en las partidas personalizadas («Puntos en disputa») y no entra en el competitivo ni en tu primera partida.'],
      ['ciudad', 'Mejorar edificios', 'Toca un edificio tuyo en el mapa: su ficha dice su nivel, lo que gana con el siguiente y tiene el botón «Mejorar». Cada nivel lo pagas tú cuando quieras (hasta el 5): nada se compra solo. Cada fábrica une como mucho 3 estaciones, y con muchas fábricas cada tren rinde algo menos.'],
      ['engranaje', 'Precios', 'Cada compra encarece la siguiente de su familia; subir de nivel cuesta lo mismo que uno nuevo. Elige bien qué construyes primero.'],
      ['pergamino', 'Desarrollo (tecla I)', 'Ingresos por fuente y oro por minuto, especialización y, en el perfil Trinchera, 12 tecnologías en tres ramas.'],
    ],
  },
  {
    id: 'combate',
    name: 'Combate',
    items: [
      ['tropas', 'Tropas', 'Se regeneran solas, más rápido cerca del 42 % de tu techo y nada al llenarlo: no esperes con la barra llena. Más territorio y ciudades, más techo.'],
      ['espadas', 'Atacar', 'Sale el % de tus tropas que marque «Fuerza de ataque». En tierra libre cada casilla cuesta 3,2 tropas en hierba; la tierra ×1,1, la roca ×1,3 y la nieve ×1,6 (más bajas y más tiempo: el suelo se ve en el mapa y en el tooltip); contra otro país, más cuantos más defensores tenga. Cuantas más tropas mandes, más rápido avanzas. El frente avanza desde tu frontera, a su aire: se frena en la roca y la nieve (rodea las cordilleras antes de entrar) y tira hacia donde hagas clic.'],
      ['retirada', 'Retirada', 'La ✕ de una tarjeta de combate retira las tropas del frente a los 2 s. Contra otro país pierdes el 25 % de ellas; en tierra libre, nada.'],
      ['mapa', 'Cómo va cada frente', 'Bajo la barra de cada tarjeta: «▲ +N» son las casillas que has conquistado en los últimos 10 s, «■ Frenado» que no avanzas (refuerza, cambia de sitio o retírate) y, si te atacan, «▼ Pierdes N» o «■ Lo contienes». Al lado, hacia dónde queda desde tu ayuntamiento. El «＋» manda otro envío con tu %; el «🏰», tu % de la reserva del ayuntamiento directo a ese frente. Si hay más combates de los que caben, «y N combates más» los despliega todos.'],
      ['cerco', 'Cerco', 'Si rodeas una bolsa sin costa, de tierra libre o de otro país, es tuya enseguida (en menos de medio segundo) y sin bajas. Un río la cierra igual que tu frontera.'],
      ['mapa', 'Ríos', 'Los ríos son fronteras: no se cruzan por tierra. Si llegan al mar se navegan: puedes poner puertos en sus orillas y los barcos pasan por ellos, también para desembarcar en la otra orilla. Pasa el ratón por encima para ver si es navegable.'],
      ['barco', 'Barcos y buques', 'Con al menos un puerto (E), clic en una costa sin frontera por tierra: sale un barco con tropas desde tu costa más cercana (3 a la vez como mucho). Sin puerto no hay barcos. Los buques (T) patrullan la zona del mar que elijas y hunden barcos enemigos.'],
      ['bomba', 'Bombas', 'Con un silo (G) lanzas bombas atómicas (M), bombas H (J) y MIRV (K): arrasan y dejan la zona sin dueño y rojiza hasta que alguien la reconquiste. Vuelan despacio: se ven venir. Los antimisiles (H) las derriban en el aire: lanzan salvas de 2 proyectiles (+1 por nivel) que persiguen al misil, con un 85 % de acierto cada uno, y recargan en 7 s. Tu capital tiene su propio escudo.'],
      ['escudo', 'Defensa', 'Cerca de un puesto defensivo, conquistarte cuesta el triple de tiempo y de bajas (su zona se ve en el mapa: el territorio de dentro del círculo, en un tono más oscuro, y bajo el edificio, cuánto aguanta: ×3 y más con cada nivel); en la zona de tu capital, nadie entra mientras su banco tenga tropas y, una vez vaciado, las murallas cuestan seis veces más. Las fronteras donde se lucha se ponen rojas (más intenso en tus combates) y, si el borde de la pantalla se pone rojo, te atacan.'],
    ],
  },
  {
    id: 'diplomacia',
    name: 'Diplomacia',
    items: [
      ['manos', 'Alianzas', 'En la ficha de otra nación: proponer o romper alianzas, enviar tropas u oro y mandarle un emoji (a todos, con 😀 arriba o la tecla Y; la IA también contesta y reacciona). Los aliados no pueden atacarse. Romper una alianza te marca como traidor 60 s.'],
      ['pergamino', 'Pactos y paz', 'Pacto de no agresión de 5 minutos, paz (con un tributo si quieres) y «Pedir ayuda» a tus aliados contra quien más te ataca.'],
      ['manos', 'Caracteres de la IA', 'Cada nación de la IA tiene su carácter, y lo ves en su ficha: 🧭 expansionista (cruza el mar antes que nadie y desembarca en otras costas), 🏭 industrial (fábricas y mejoras de lo que ya tiene), ⚓ comercial (busca socios antes que enemigos y aguanta mejor el principio), 🛡 defensiva (fuertes, reserva y contraataques; solo ataca con ventaja clara), 🗡 agresiva (abre guerras con poca ventaja y se lanza sobre quien ya está siendo atacado) y 🕊 diplomática (alianzas y pactos; rara vez traiciona y acude en ayuda de sus aliados). Deciden distinto, pero ninguna tiene más oro ni más tropas, y ninguna usa las bombas más que antes. Cuando una ya es grande, deja la prudencia y remata como las demás. En una partida personalizada se pueden apagar («Caracteres de la IA»); en Competitivo la IA es la de siempre.'],
      ['corona', 'Amigos y clanes', 'En la web, con tu cuenta: en Perfil, en «Ver amigos», tienes tu código de amigo; búscalos por el nombre de su nación o por su código y verás si están en línea, en una sala o jugando. Con una sala abierta, invítales y les saldrá un aviso para unirse. En Perfil › Clan puedes fundar uno con su etiqueta e insignia o unirte a otro (abierto o con solicitud): el líder y los oficiales aceptan solicitudes y gestionan los rangos.'],
      ['corona', 'Victoria', 'Según la partida: dominación (llegar al 50 % de la tierra y aguantarlo 30 s: todos ven la cuenta atrás y los bots van a por quien lo tiene), capitales, economía o supervivencia. También ganas si solo quedáis en pie tú y tus aliados.'],
      ['reloj', 'Reto diario', 'En la portada, «Reto diario»: cada día una partida contra la IA que es la misma para todo el mundo (mapa, naciones, dificultad, reglas y reparto), y cambia a medianoche, hora peninsular. Entre semana la IA es normal y el fin de semana, difícil; la mitad de los días lleva un añadido (sin bombas, tregua, tropas ×2…). Tu marca del día es ganar lo antes posible y, si no ganas, el máximo de territorio que llegues a tener; puedes repetirlo para mejorarla. Jugarlo cada día suma tu racha 🔥. Al acabar, «Compartir» manda tu marca con un enlace para jugar esa misma partida. La marca y la racha se guardan en este dispositivo.'],
      ['reloj', 'Repeticiones', 'Al acabar, la pestaña «Repetición» enseña la partida sobre el mapa, con tus momentos clave marcados en la barra. La de tus cinco últimas partidas se queda guardada en tu dispositivo: vuelve a verla con «Ver repetición» en «Última partida» o en la ficha de cada partida del historial. «Vídeo» crea un vídeo corto para compartirlo o descargarlo (donde el navegador no sabe grabar vídeo, una imagen del mapa final). No se sube nada.'],
      ['reloj', 'Perfiles de reglas', 'Clásico: ritmo ágil, con puntos estratégicos (capitales, núcleos industriales, puertos clave y pasos de montaña) y sin tecnologías. Trinchera: más lento, con puntos estratégicos y tecnologías.'],
    ],
  },
];

const $ = (id) => document.getElementById(id);

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name] || ICONS.bandera);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.5');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

let built = false;

function build() {
  built = true;
  const tabs = $('guia-pestanas');
  const body = $('guia-cuerpo');
  for (const t of TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.id = `guia-tab-${t.id}`;
    b.dataset.guia = t.id;
    b.setAttribute('aria-controls', `guia-${t.id}`);
    b.textContent = t.name;
    b.addEventListener('click', () => show(t.id));
    tabs.append(b);
    const panel = document.createElement('ul');
    panel.className = 'guia-lista';
    panel.id = `guia-${t.id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', b.id);
    panel.hidden = true;
    for (const [ic, title, text] of t.items) {
      const li = document.createElement('li');
      const i = document.createElement('span');
      i.className = 'guia-icono';
      i.append(icon(ic));
      const d = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = title;
      const p = document.createElement('p');
      p.textContent = text;
      d.append(strong, p);
      li.append(i, d);
      panel.append(li);
    }
    body.append(panel);
  }
  teclasGrupo(tabs, '[role="tab"]');
}

function show(id) {
  for (const b of $('guia-pestanas').querySelectorAll('[data-guia]')) b.setAttribute('aria-selected', String(b.dataset.guia === id));
  rodar($('guia-pestanas'));
  for (const t of TABS) $(`guia-${t.id}`).hidden = t.id !== id;
  $('guia-cuerpo').scrollTop = 0;
}

/** Abre la guía (en la pestaña `tab`, por defecto la primera). */
export function abrirGuia(tab = 'controles') {
  if (!$('guia')) return;
  if (!built) build();
  show(TABS.some((t) => t.id === tab) ? tab : 'controles');
  abrirDialogo($('guia'), { foco: '[role="tab"][aria-selected="true"]' });
}
