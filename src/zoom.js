// Qué se ve a cada nivel de zoom (documento de gameplay, especificación 06:
// legibilidad por nivel de zoom).
//
// Antes cada cosa llevaba su número suelto en el dibujo (src/render.js); aquí
// están todos juntos y con nombre, para leerlos de un vistazo, probarlos
// (tests/zoom.test.js) y poder afinarlos en un solo sitio. Reunirlos no ha
// cambiado ningún valor: se ve lo mismo que antes.
//
// La unidad es el tamaño en pantalla de una casilla del documento, en píxeles
// CSS: `camera.zoom * RES` (una casilla del documento son RES × RES casillas
// del mapa). Algo se ve cuando ese tamaño llega a su umbral: `zr >= ZOOM.x`.
// Lo tuyo y lo de tus aliados sale antes que lo de los demás, y la ficha de
// algo, antes que su nombre.
//
// (Aparte de estos umbrales, hay cosas que dependen del tamaño que ocupan en
// pantalla y no del zoom: las placas de las naciones según el radio de su
// territorio, las murallas según su radio en píxeles… Eso sigue en el dibujo.)

/** Las cuatro escalas del documento y desde qué tamaño de casilla empieza cada una. */
export const ZOOM_BANDS = Object.freeze([
  Object.freeze({ id: 'mundial', desde: 0, prioridad: 'Naciones, fronteras y grandes conflictos' }),
  Object.freeze({ id: 'continental', desde: 1.1, prioridad: 'Capitales, edificios como puntos y vías' }),
  Object.freeze({ id: 'regional', desde: 2.4, prioridad: 'Edificios con su icono, niveles, puntos y nombres' }),
  Object.freeze({ id: 'cercana', desde: 5, prioridad: 'Detalles: traviesas, placas de todos los países' }),
]);

/** Umbral de cada cosa (px CSS por casilla del documento), de lo que se ve de más lejos a lo que pide más cerca. */
export const ZOOM = Object.freeze({
  // —— Escala mundial ——
  /** Ayuntamientos de los demás (icono y hueco de su placa); el tuyo y los de tus aliados, siempre. */
  capitalAjena: 0.6,
  /** Ficha de un lugar de interés (lo que da y cuánto dura). */
  lugarFicha: 0.9,
  /** Nivel de tu ayuntamiento. */
  capitalNivelPropio: 0.9,
  // —— Escala continental ——
  /** Edificios: los tuyos y los de tus aliados con su icono (y el aro de sus puestos); los demás, como puntos de su color. */
  edificios: 1.1,
  /** Vías del tren. */
  vias: 1.1,
  /** Brillos y chispas de los ayuntamientos de los demás. */
  capitalAjenaEfectos: 1.2,
  /** Todas las capitales estratégicas (de más lejos, solo las que importan). */
  capitalesEstrategicas: 1.2,
  /** Cifra de tus frentes de expansión por tierra libre (los de guerra, siempre). */
  chipExpansion: 1.2,
  /** Chispas de combate en las fronteras que cambian. */
  combates: 1.2,
  /** Ficha de un punto estratégico. */
  puntoFicha: 1.3,
  /** Nombre del punto dentro de su ficha. */
  puntoNombreEnFicha: 1.8,
  /** Nombre de un lugar de interés. */
  lugarNombre: 2,
  /** Chispas al avanzar por tierra libre. */
  escaramuzasTierraLibre: 2,
  // —— Escala regional ——
  /** Nivel del ayuntamiento de los demás. */
  capitalNivelAjeno: 2.4,
  /** Tropas guardadas en el ayuntamiento de los demás. */
  capitalBancoAjeno: 2.4,
  /** Nombre de un punto estratégico bajo su icono. */
  puntoNombre: 2.4,
  /** Al elegir dónde empezar: las casillas que tendrías. */
  zonaInicial: 2.4,
  /** Flechas de los ataques entre otros países (las tuyas y las que recibes, siempre). */
  flechasAjenas: 2.5,
  /** Estela de los barcos. */
  estelas: 2.5,
  /** Edificios de los demás con su icono y el aro de sus puestos (de más lejos son puntos). */
  edificiosAjenosConIcono: 2.6,
  /** Tropas que lleva un barco de otro país (las de los tuyos, siempre). */
  barcoTropasAjeno: 4,
  /** Barra de vida de un buque entero (si está tocado, siempre). */
  buqueVida: 4,
  // —— Escala cercana ——
  /** Traviesas de las vías. */
  traviesas: 5,
  /** Placa de cualquier nación de la IA, por pequeño que se vea su territorio. */
  placaNacion: 12,
  /** Placa de cualquier colonia. */
  placaColonia: 16,
});

/**
 * Umbrales que van en píxeles del dispositivo por casilla del mapa
 * (`camera.zoom * dpr`): dependen de si una casilla llega a medir un píxel de
 * verdad, no de la escala del mapa.
 */
export const ZOOM_PX = Object.freeze({
  /** Por debajo, el mapa se suaviza al reducirlo (varias casillas por píxel). */
  suavizado: 1,
  /** Destello de las casillas recién conquistadas. */
  destello: 1,
  /** Brillo de las casillas que cambian de dueño. */
  brillo: 1.2,
});

/** La escala del documento a la que corresponde ese tamaño de casilla. */
export function zoomBand(zr) {
  let band = ZOOM_BANDS[0];
  for (const b of ZOOM_BANDS) if (zr >= b.desde) band = b;
  return band.id;
}

/** Lo que ya se ve con ese tamaño de casilla (nombres de ZOOM). */
export function visibleAt(zr) {
  return Object.keys(ZOOM).filter((k) => zr >= ZOOM[k]);
}
