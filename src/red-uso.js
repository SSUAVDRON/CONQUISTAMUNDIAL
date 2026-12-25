// La conexión del multijugador, solo mientras se usa (dic-2026). Antes cada
// visitante se conectaba a los servidores de salas nada más abrir la página,
// aunque fuera a jugar contra la IA: gastaba red y batería, y como todos se
// anuncian a todos, el tráfico crecía con el cuadrado de los visitantes. Ahora
// se conecta quien entra en Multijugador, en una partida pública, en la cola
// en línea o por una invitación, y se suelta al rato de no usarla.
//
// `estado()`: 'reposo' (sin conectar: se hará al usarla), 'connecting', el tipo
// de transporte ('mqtt', 'claude', 'local') o null (se intentó y no hay).

/** Lo que aguanta sin usarse: volver a la portada un momento no la corta. */
export const SIN_USO_MS = 60000;

/**
 * @param conectar   () → Promise<transporte | null>
 * @param alCambiar  (transporte | null, estado) con cada cambio
 * @param enUso      () → bool: ¿la necesita algo ahora mismo?
 */
export function redAlUsarla({ conectar, alCambiar = () => {}, enUso = () => true, espera = SIN_USO_MS, ahora = () => Date.now() }) {
  let t = null;
  let intento = null;
  let estado = 'reposo';
  let libreDesde = null; // desde cuándo no la usa nadie

  const cambia = (nuevo, e) => {
    t = nuevo;
    estado = e;
    alCambiar(t, estado);
  };
  const cierra = () => {
    try {
      t?.close?.();
    } catch {
      /* ya estaba cerrada */
    }
    t = null;
  };

  /** La conexión, conectando si hace falta. Nunca falla: null si no se ha podido. */
  function pide() {
    libreDesde = null;
    if (t) return Promise.resolve(t);
    if (intento) return intento;
    cambia(null, 'connecting');
    // (en una función async: un fallo al llamarla también acaba en el catch)
    intento = (async () => conectar())()
      .catch(() => null)
      .then((nuevo) => {
        intento = null;
        libreDesde = null;
        cambia(nuevo || null, nuevo ? nuevo.kind : null);
        return t;
      });
    return intento;
  }

  return {
    pide,
    estado: () => estado,
    /** «Reintentar»: cierra la que haya y vuelve a buscar. */
    reintenta() {
      if (!intento) cierra();
      return pide();
    },
    /** De vez en cuando: si nadie la usa desde hace rato, se suelta (la de Claude no se cierra: es de la página). */
    mira() {
      if (!t || typeof t.close !== 'function') return;
      if (enUso()) libreDesde = null;
      else if (libreDesde === null) libreDesde = ahora();
      else if (ahora() - libreDesde >= espera) {
        cierra();
        libreDesde = null;
        cambia(null, 'reposo');
      }
    },
  };
}
