// La vibración del móvil: un golpe corto con lo que importa (tus órdenes, un
// ataque, una conquista, un cofre). Se apaga en Ajustes → Sonido. El iPhone no
// deja vibrar desde una web: allí no pasa nada.

/** Golpe de cada sonido: ms, o [ms, pausa, ms…]. Lo que no está no vibra. */
export const GOLPES = {
  // Tus órdenes: un toque seco
  expandir: 12, ataque: 18, boat: 14, build: 14, despliegue: 30,
  // No se puede
  error: [14, 60, 14], bloqueado: [14, 60, 14],
  // Te atacan
  defensa: [40, 70, 40],
  // Lo que ganas
  conquerColony: 26, conquer: [30, 50, 80], nivel: [20, 40, 50], misionHecha: [18, 40, 28],
  compra: 22, reclamar: 16, cofreAbre: [15, 40, 70], nivelSube: [20, 40, 20, 40, 80], rango: [20, 40, 20, 40, 80],
  // El final
  victory: [40, 60, 40, 60, 160], defeat: 140,
};

const suma = (p) => [].concat(p).reduce((a, n) => a + n, 0);

/** ¿Sirve de algo ofrecerla? (Los ordenadores dicen que saben, pero no tienen con qué.) */
export function puedeVibrar() {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && !!globalThis.matchMedia?.('(pointer: coarse)').matches;
}

export class Vibrador {
  constructor(nav = globalThis.navigator, reloj = () => performance.now()) {
    this.nav = nav;
    this.reloj = reloj;
    this.activa = true;
    this._hasta = 0; // hasta cuándo dura el último golpe (con un respiro detrás)
    this._fuerza = 0;
  }

  /** El golpe del sonido `nombre`. Un golpe grande no lo corta otro más flojo. */
  toca(nombre) {
    const p = GOLPES[nombre];
    if (!this.activa || !p || typeof this.nav?.vibrate !== 'function') return;
    const ahora = this.reloj();
    const fuerza = suma(p);
    if (ahora < this._hasta && fuerza <= this._fuerza) return;
    this._hasta = ahora + fuerza + 200;
    this._fuerza = fuerza;
    this.nav.vibrate(p);
  }
}
