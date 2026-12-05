// Un ataque es un "frente" de casillas candidatas que el atacante va
// conquistando tick a tick mientras le queden tropas. La lógica de avance vive
// en Game; aquí solo está el estado.
import { MinHeap } from './heap.js';

export class Attack {
  constructor(attacker, targetId, troops) {
    this.attacker = attacker;
    this.targetId = targetId; // 0 = tierra libre
    /** Casilla hacia la que avanza (donde se hizo clic); -1 = en todas direcciones. */
    this.focus = -1;
    /** Centro del frente y dirección hacia el clic (vector unitario). */
    this.cx = 0;
    this.cy = 0;
    this.dx = 0;
    this.dy = 0;
    this.troops = troops;
    this.heap = new MinHeap();
    /** Casillas presentes en el montículo (evita duplicados). */
    this.inFrontier = new Set();
    this.step = 0;
    /** Turno de llegada de la última casilla conquistada: de él parten las que destapa. */
    this.now = 0;
    this.budget = 0;
    this.done = false;
    /** Retirada en curso: tick en el que las tropas vuelven a casa (0 = no se retira). */
    this.retreatAt = 0;
    /** Casillas conquistadas cuyos cercos faltan por comprobar (ver Game._flushAnnex). */
    this.annexQ = [];
    /** Turno (módulo MECH.annexEvery) en el que se comprueban sus cercos. */
    this.annexPhase = 0;
    /**
     * Casillas que ha conquistado este ataque, una a una (los cercos no
     * cuentan). Solo se lee para enseñar cómo va el frente: no decide nada.
     */
    this.won = 0;
  }
}
