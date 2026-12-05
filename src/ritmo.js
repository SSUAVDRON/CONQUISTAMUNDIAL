// Ritmo de dibujo: qué fotogramas de la pantalla se pintan.
//
// El navegador avisa (requestAnimationFrame) una vez por refresco de la
// pantalla: 60 veces por segundo en casi todas, 90, 120 o 144 en muchas de
// ahora. Aquí se mide ese ritmo y se decide cuáles de esos avisos se dibujan
// para cumplir el límite de fotogramas sin tirones:
//
//  - Con límite elegido (30 o 60), se lleva la cuenta acumulada («el
//    siguiente toca en t + periodo»), no «¿han pasado ya N ms desde el
//    último?»: así el ritmo medio es el pedido en cualquier pantalla. Antes,
//    en una de 90 Hz con límite 60 solo se pintaba uno de cada dos (45 fps).
//  - En el móvil sin límite: las pantallas de 100 Hz o más van a la mitad
//    (120 → 60, 144 → 72: el doble de dibujo no se nota en un mapa y sí en la
//    batería); las de 60, 75 y 90 Hz, a su ritmo.
//
// Solo interfaz: no toca la simulación (los turnos van por su reloj).

/** Ritmos de pantalla habituales: la medida se redondea al más cercano. */
const COMUNES = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240];

/** El ritmo habitual más cercano a `hz` si queda a menos de un 5 %; si no, `hz`. */
export function snapHz(hz) {
  let best = hz;
  let gap = 0.05;
  for (const c of COMUNES) {
    const g = Math.abs(hz - c) / c;
    if (g < gap) {
      gap = g;
      best = c;
    }
  }
  return best;
}

/**
 * Fotogramas por segundo que se quieren pintar en una pantalla de `hz`.
 * @param {number} hz    ritmo de la pantalla
 * @param {number} cap   límite elegido (0 = sin límite)
 * @param {boolean} touch pantalla táctil (móvil o tableta)
 */
export function targetFps(hz, cap, touch) {
  if (cap) return Math.min(cap, hz);
  if (touch && hz >= 100) return hz / Math.max(1, Math.round(hz / 60));
  return hz;
}

const VENTANA = 24;

export class Pacer {
  /** @param {{touch?: boolean}} [opts] */
  constructor({ touch = false } = {}) {
    this.touch = touch;
    /** Periodo de la pantalla (ms entre refrescos), el menor medido. */
    this.period = 1000 / 60;
    this._d = new Float64Array(VENTANA);
    this._s = new Float64Array(VENTANA);
    this._n = 0;
    this._raw = 0;
    this._due = 0;
    /** Periodo objetivo entre fotogramas pintados (ms). */
    this.target = this.period;
  }

  /** Ritmo de la pantalla (Hz). */
  get hz() {
    return 1000 / this.period;
  }

  _measure(now) {
    const d = now - this._raw;
    this._raw = now;
    // (pestaña oculta, un tirón largo o el primer aviso: no dicen nada de la pantalla)
    if (!(d > 2 && d < 50)) return;
    this._d[this._n++] = d;
    if (this._n < VENTANA) return;
    this._n = 0;
    // El cuartil bajo de la ventana: un equipo que pierde fotogramas da
    // intervalos dobles, y un aviso suelto pegado al anterior, uno corto;
    // ninguno de los dos mueve el cuartil
    this._s.set(this._d);
    this._s.sort();
    const p = 1000 / snapHz(1000 / this._s[VENTANA >> 2]);
    // Solo a menos: un equipo lento estira los intervalos, pero su pantalla
    // sigue yendo igual de rápido (en el menú, que es ligero, se ve cuánto)
    if (p < this.period - 0.2 && p >= 1000 / 250) this.period = p;
  }

  /**
   * En cada aviso del navegador: ¿toca pintar este fotograma?
   * @param {number} now tiempo del aviso (ms)
   * @param {number} cap límite elegido (0 = sin límite)
   */
  tick(now, cap) {
    this._measure(now);
    const fps = targetFps(this.hz, cap, this.touch);
    const T = 1000 / fps;
    this.target = T;
    // La pantalla no va más deprisa que lo pedido: se pintan todos
    if (this.hz <= fps * 1.08) {
      this._due = now + T;
      return true;
    }
    // Un cuarto de refresco de margen, por el temblor del reloj
    if (now < this._due - this.period * 0.25) return false;
    // Muy tarde (pestaña oculta, tirón): se empieza a contar desde ahora
    this._due = now - this._due > T ? now + T : this._due + T;
    return true;
  }

  /**
   * Intervalo entre fotogramas pintados, llevado a la escala de 60 Hz, que es
   * la de los umbrales de la calidad adaptable (más de 25 ms = va justo): con
   * el límite en 30, ir a 33 ms es ir bien, no ir lento.
   */
  norm(dt) {
    const base = 1000 / 60;
    return this.target > base ? (dt * base) / this.target : dt;
  }
}

/**
 * Ritmo de la partida: qué parte de los turnos que tocaban se han jugado.
 *
 * La simulación va a 10 turnos por segundo (por la velocidad elegida). Si el
 * equipo no da para tanto, el juego va más lento en vez de acumular retraso
 * (bucle de main.js): los fps pueden parecer buenos y la partida ir a medio
 * gas. Esto lo mide en ventanas de unos segundos para enseñarlo junto al
 * contador de fps. Solo lee: no toca la simulación.
 */
export class GamePace {
  /**
   * @param {number} tickMs        lo que dura un turno (ms)
   * @param {number} [windowTicks] turnos debidos por ventana de medida
   */
  constructor(tickMs, windowTicks = 30) {
    this.tickMs = tickMs;
    this.window = windowTicks * tickMs;
    /** La partida que se está midiendo (la pone quien lo usa). */
    this.game = null;
    this.reset();
  }

  reset() {
    this._due = 0;
    this._done = 0;
    /** % del ritmo debido en la última ventana completa (null: aún sin medir). */
    this.percent = null;
  }

  /**
   * @param {number} dueMs  tiempo de juego que tocaba avanzar en este fotograma
   * @param {number} ticks  turnos que se han jugado en él
   */
  note(dueMs, ticks) {
    this._due += dueMs;
    this._done += ticks;
    if (this._due < this.window) return;
    // (recuperar un turno atrasado puede dar algo más de 100: no es ir «más rápido»)
    this.percent = Math.min(100, Math.round(((this._done * this.tickMs) / this._due) * 100));
    this._due = 0;
    this._done = 0;
  }
}
