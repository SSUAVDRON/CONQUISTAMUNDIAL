// Consejos de la partida (💡): cada uno sale como mucho una vez cada cierto
// tiempo. El registro es un Map de clave → instante, aparte de todo lo demás
// (antes era un objeto que compartía nombre con el texto del tooltip y, al
// convertirse en una cadena, fallaba con «Cannot create property 'fuerte34'
// on string»). Se vacía al empezar cada partida.

export class AdviceLog {
  constructor() {
    this.last = new Map();
  }

  /** ¿Puede salir ya el consejo `key`? Si sí, queda anotado en `now`. */
  allow(key, now, every) {
    const k = String(key);
    const prev = this.last.get(k);
    if (prev !== undefined && now - prev < every) return false;
    this.last.set(k, now);
    return true;
  }

  /** ¿Ha salido alguna vez en esta partida? */
  seen(key) {
    return this.last.has(String(key));
  }

  mark(key, now) {
    this.last.set(String(key), now);
  }

  reset() {
    this.last.clear();
  }
}

/**
 * Consejo para quien tiene muchos soldados sin usar: con trabajadores,
 * pasar parte al reparto; con oro fijo (sin reparto), atacar o guardarlos.
 */
export function idleAdvice(economy, hasCapital) {
  if (economy === 'workers') return 'Muchos soldados sin usar: pasa parte a trabajadores (Reparto) para ganar más oro';
  return hasCapital
    ? 'Muchos soldados sin usar: lanza un ataque o guarda una parte en la reserva del ayuntamiento (tecla X)'
    : 'Muchos soldados sin usar: lanza un ataque o funda tu ayuntamiento para guardarlos en su reserva';
}
