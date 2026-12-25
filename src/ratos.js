// Trabajo de fondo a trocitos (dic-2026). El menú deja cosas hechas por
// adelantado (Progreso, Tienda, la colección de «Aspecto») para que abrirlas
// sea inmediato. Hacerlo de un tirón en un rato libre no vale: si justo
// entonces se toca una pestaña, el toque espera a que acabe el bloque entero
// (se midieron bloques de casi medio segundo en un móvil lento). Esta cola
// reparte ese trabajo en tajos de unos milisegundos, uno por rato libre, y se
// aparta mientras se está usando la página.
//
// Una tarea es una función. Si devuelve un iterador (una función generadora),
// cada `yield` es un punto donde se puede parar y seguir en el rato siguiente.

/** Lleva un iterador hasta el final, de una vez. */
export function apurar(it) {
  if (it && typeof it.next === 'function') while (!it.next().done);
}

/**
 * Cola de trabajo de fondo.
 * - `ocupado()`: se está usando la página → se espera `espera` ms y se vuelve a mirar.
 * - `parado()`: no toca trabajar (otra pantalla encima) → se deja hasta `sigue()`.
 * - `tajo`: milisegundos seguidos de trabajo por rato libre.
 */
export function colaDeFondo({ ocupado = () => false, parado = () => false, tajo = 6, espera = 700, plazo = 3000 } = {}) {
  /** [{ clave, orden, fn }] por hacer, de menor a mayor `orden`. */
  const tareas = [];
  /** La tarea a medias: { clave, it }. */
  let actual = null;
  let agendado = false;
  const ahora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const libre = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: plazo }) : setTimeout(fn, 120));

  function agenda(ms = 0) {
    if (agendado) return;
    agendado = true;
    if (ms > 0) setTimeout(() => libre(tic), ms);
    else libre(tic);
  }

  /** Empieza la siguiente tarea de la lista. Devuelve false si no queda ninguna. */
  function siguiente() {
    const t = tareas.shift();
    if (!t) return false;
    try {
      const r = t.fn();
      actual = r && typeof r.next === 'function' ? { clave: t.clave, it: r } : null;
    } catch {
      actual = null; // se hará cuando haga falta de verdad
    }
    return true;
  }

  /** Un paso de la tarea a medias. */
  function paso() {
    try {
      if (actual.it.next().done) actual = null;
    } catch {
      actual = null;
    }
  }

  function tic() {
    agendado = false;
    if (!actual && !tareas.length) return;
    if (parado()) return;
    if (ocupado()) return agenda(espera);
    const fin = ahora() + tajo;
    do {
      if (actual) paso();
      else if (!siguiente()) break;
    } while (ahora() < fin);
    if (actual || tareas.length) agenda();
  }

  return {
    /** Apunta (o sustituye) la tarea `clave`. Las de menor `orden` van antes. */
    pon(clave, fn, orden = 0) {
      this.quita(clave);
      let i = tareas.length;
      while (i > 0 && tareas[i - 1].orden > orden) i--;
      tareas.splice(i, 0, { clave, orden, fn });
      agenda();
    },
    /** Olvida la tarea `clave` (también si iba a medias). */
    quita(clave) {
      if (actual && actual.clave === clave) actual = null;
      const i = tareas.findIndex((t) => t.clave === clave);
      if (i >= 0) tareas.splice(i, 1);
    },
    /** Hace ya, entera, la tarea `clave` (porque se va a ver). Devuelve si había algo. */
    ya(clave) {
      let hecho = false;
      if (actual && actual.clave === clave) {
        const { it } = actual;
        actual = null;
        apurar(it);
        hecho = true;
      }
      const i = tareas.findIndex((t) => t.clave === clave);
      if (i >= 0) {
        const [t] = tareas.splice(i, 1);
        apurar(t.fn());
        hecho = true;
      }
      return hecho;
    },
    /** ¿Queda por hacer la tarea `clave`? (sin clave: ¿queda algo?) */
    pendiente(clave) {
      if (clave == null) return !!actual || tareas.length > 0;
      return (!!actual && actual.clave === clave) || tareas.some((t) => t.clave === clave);
    },
    /** Vuelve a ponerse en marcha (tras `parado()`). */
    sigue() {
      if (actual || tareas.length) agenda();
    },
  };
}

/**
 * Compuerta: lo que se hace de fondo espera a que se abra (la portada: mientras
 * se carga, todo el tiempo es para lo que se va a ver). Al abrirse sale por
 * orden, cada cosa en su rato libre.
 */
export function compuerta({ plazo = 2500 } = {}) {
  const cola = [];
  let abierta = false;
  let agendado = false;
  const agenda = () => {
    if (agendado || !cola.length) return;
    agendado = true;
    const tic = () => {
      agendado = false;
      const fn = cola.shift();
      try {
        fn?.();
      } catch (err) {
        console.warn(err);
      }
      agenda();
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(tic, { timeout: plazo });
    else setTimeout(tic, 60);
  };
  return {
    /** Hace `fn` en un rato libre, con la compuerta abierta. */
    tras(fn) {
      cola.push(fn);
      if (abierta) agenda();
    },
    abre() {
      abierta = true;
      agenda();
    },
    abierta: () => abierta,
  };
}

/** La de la portada: se abre cuando la pantalla de carga ha dejado paso al menú. */
export const portada = compuerta();
