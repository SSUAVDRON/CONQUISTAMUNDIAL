// Textos en español. Cada clave está también en textos-en.js, con los mismos
// {datos}; lo comprueba tests/idioma.test.js. Si un texto depende de un
// número: { one: '{n} ciudad', other: '{n} ciudades' }.
export const ES = {
  'boton.cancelar': 'Cancelar',
  'boton.recargar': 'Recargar',
  'boton.reintentar': 'Reintentar',

  // Pantallas de carga: la de arranque y la de cada partida
  'carga.lema': 'Conquista el mundo, casilla a casilla',
  'carga.consejo': 'Consejo',
  'carga.preparando': 'Preparando la batalla',
  'carga.tarda': 'Está tardando más de lo normal.',
  'carga.cuartel': 'Preparando el cuartel…',
  'carga.abriendo': 'Abriendo el cuartel general…',
  'carga.relieve': 'Levantando el relieve…',
  'carga.relieve.corto': 'Relieve',
  'carga.naciones': 'Desplegando naciones…',
  'carga.naciones.corto': 'Naciones',
  'carga.trincheras': 'Cavando trincheras…',
  'carga.trincheras.corto': 'Trincheras',
  'carga.lista': '¡A las trincheras!',
  'carga.primerConsejo': 'Expándete rápido al principio: la tierra libre es más barata que la de tus vecinos.',
  'carga.consejos': [
    'Las montañas y mesetas cuestan más tropas y tiempo: rodéalas.',
    'Tus tropas crecen más rápido cerca del 40 % del máximo: ataca antes de llenarte.',
    'Con la regla de trabajadores: más trabajadores, más oro; más soldados, más fuerza.',
    'La fuerza de ataque es un porcentaje de tus soldados, no de toda la población.',
    'Un puerto lanza mercantes a los puertos de otros jugadores: al llegar, cobráis los dos.',
    'Tus buques de guerra capturan los mercantes enemigos y hunden sus transportes.',
    'Dos misiles a la vez saturan una batería antimisiles.',
    'Aliarte con los vecinos del líder es la mejor defensa.',
    'Romper una alianza te marca como traidor: conquistarte será más barato.',
    'Las fábricas tienden vías: cada tren que llega a una estación te da oro.',
    'Clic derecho (o mantener pulsado) sobre una nación abre su ficha.',
    'Mayús + clic construye varios edificios seguidos.',
    'Si el borde de la pantalla se pone rojo, alguien te está atacando: mira las tarjetas de combate.',
    'Si pierdes de vista tu nación, sigue la flecha del borde o pulsa C.',
    'Cerca de un puesto defensivo, conquistarte cuesta el triple de tiempo y de bajas.',
    'Las colonias son débiles y guardan oro: conquístalas pronto.',
    'Si eliminas a una nación, te quedas con todo su oro.',
    'Haz clic sobre un edificio tuyo con su tipo seleccionado para subirlo de nivel.',
    'Cada compra encarece el resto: elige bien qué construyes primero.',
    'Los antimisiles tardan en construirse: no esperes a ver el misil.',
    'Pulsa V para minimizar el panel de abajo y ver más mapa.',
    'Para un puerto basta con hacer clic cerca de tu costa.',
    'Los ríos son fronteras: no se cruzan por tierra. Si llegan al mar, se navegan y admiten puertos en sus orillas.',
    'Al otro lado de un río solo se llega en barco: necesitas un puerto.',
    'Los edificios están en tres grupos: Economía, Defensa y Ataque.',
  ],

  // Cuando no llega el mapa
  'mapa.fallo.lento': 'El mapa no llega: tu conexión no responde.',
  'mapa.fallo.red': 'No se ha podido descargar el mapa. Comprueba tu conexión a internet.',
  'mapa.fallo.version': 'Hay una versión nueva de Trinchera. Recarga la página para jugar.',
  'mapa.insistiendo': 'La conexión falla: volviendo a pedir el mapa…',

  // Seguir la partida contra la IA tras recargar
  'seguir.titulo': 'Partida a medias',
  'seguir.ir': 'Continuar',
  'seguir.no': 'Dejar esta partida',
  'seguir.datos': '{sitio} · {tiempo} · vas {puesto}.º de {total}',
  'seguir.clasificatoria': 'Clasificatoria · {tiempo} · vas {puesto}.º de {total}. Si la dejas, cuenta como retirada.',
  'seguir.hecho': 'Sigues donde lo dejaste',
  'seguir.fallo': 'No se ha podido recuperar la partida.',

  // En línea: el móvil del anfitrión pasa a segundo plano y cede la partida
  'relevo.cedido': 'Mientras no estabas, {nick} ha pasado a llevar la partida. Tú sigues jugando igual.',
  'relevo.te-toca': 'El móvil del anfitrión está en segundo plano: ahora llevas tú la partida.',
  'relevo.cambia': 'El móvil del anfitrión está en segundo plano: ahora lleva la partida {nick}.',

  // El nombre, antes de la primera partida
  'nombre.titulo': '¿Cómo te llamamos?',
  'nombre.explica': 'Es tu nombre en el mapa, en la clasificación y en las partidas en línea. Puedes cambiarlo cuando quieras en tu perfil.',
  'nombre.campo': 'Tu nombre',
  'nombre.otro': 'Proponer otro nombre',
  'nombre.saltar': 'Saltar',
  'nombre.jugar': '¡A jugar!',
  'nombre.aviso': 'Contamos, sin nombres, cómo van las partidas y qué falla para poder arreglarlo. Puedes apagarlo en Ajustes.',
};
