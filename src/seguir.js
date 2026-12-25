// Cuándo se guarda la partida para poder seguirla tras recargar (qué se guarda:
// partida-guardada.js contra la IA y foto-enlinea.js en línea). Cada poco mientras avanza, y además al
// ocultarse o cerrarse la página; al acabar, al rendirse o al salir de ella,
// se olvida. Si algo falla, la partida sigue igual: solo no se podrá retomar.
import { almacen as almacenLocal } from './almacen.js';
import { abreFicha, guardaPartida, hazGuardada, leeFicha, olvidaPartida } from './partida-guardada.js';

/**
 * Cada cuánto se guarda (ms). Sacar la foto para el juego un instante (unos 40
 * ms en un PC, unos 170 en un móvil lento), así que se espera a que no se esté
 * tocando la pantalla, como mucho ESPERA_MS, y donde cuesta más se hace más de
 * tarde en tarde: DESCANSO veces lo que costó la última.
 */
export const CADA_MS = 30e3;
const ESPERA_MS = 15e3;
const DESCANSO = 600;
const CERROJO = 'trinchera-partida';
const KEY_ACABADA = 'trinchera.acabada';

export class Guardian {
  /** `reglas`: versión de las reglas (una partida solo se sigue con las suyas). `quieto()`: ¿es buen momento? Lo demás, para las pruebas. */
  constructor({ reglas, alFallar = () => {}, quieto = () => true, cada = CADA_MS, descanso = DESCANSO, reloj = () => performance.now(), haz = hazGuardada, guarda = guardaPartida, olvida = olvidaPartida, lee = leeFicha, almacen = almacenLocal(), cerrojos = typeof navigator !== 'undefined' ? navigator.locks : null }) {
    Object.assign(this, { reglas, alFallar, quieto, cada, descanso, _ahora: reloj, _haz: haz, _guarda: guarda, _olvida: olvida, _lee: lee, _almacen: almacen, _cerrojos: cerrojos });
    this.game = null;
    this._suelta = null;
  }

  /**
   * Empieza a guardar la partida `game`, que se llama `id`. `datos()`: lo que
   * va con ella ({ mapa, semilla, extra, rec }, ver hazGuardada). Si hay otra
   * pestaña jugando, el cajón es suyo y esta no guarda.
   */
  async empieza(game, id, datos) {
    this._para();
    this.game = game;
    this.id = id;
    this._datos = datos;
    this._ticks = -1;
    this._mia = !this._cerrojos;
    this._toca = this._ahora() + this.cada;
    this._reloj = setInterval(() => this.mira(), Math.min(1000, this.cada));
    if (this._cerrojos) await this._coge(game);
  }

  /** El cerrojo dice a las demás pestañas que aquí se está jugando; el navegador lo suelta solo al cerrarse esta. */
  _coge(game) {
    return new Promise((ya) => {
      this._cerrojos
        .request(CERROJO, { ifAvailable: true }, (cerrojo) => {
          if (this.game === game) this._mia = !!cerrojo;
          ya();
          return cerrojo && this.game === game ? new Promise((suelta) => (this._suelta = suelta)) : undefined;
        })
        .catch(() => {
          if (this.game === game) this._mia = true; // (no deja usarlos: como si no hubiera)
          ya();
        });
    });
  }

  /** ¿Se está jugando una partida contra la IA en otra pestaña? */
  async enOtraPestana() {
    try {
      const { held } = await this._cerrojos.query();
      return held.some((c) => c.name === CERROJO);
    } catch {
      return false;
    }
  }

  /**
   * La ficha de la partida que se puede seguir, o null (no hay, es de otras
   * reglas, ha caducado o ya se acabó). Si se está jugando en otra pestaña (o la
   * página que se acaba de recargar aún no ha soltado el cerrojo), espera a que
   * la deje: hasta entonces no se sabe.
   */
  async encuentra() {
    while (await this.enOtraPestana()) await this._cerrojos.request(CERROJO, () => {});
    const ficha = abreFicha(await this._lee(), { reglas: this.reglas });
    return ficha && !this.acabada(ficha.extra.id) ? ficha : null;
  }

  /** Si ya toca guardar y es buen momento, guarda. */
  mira() {
    const tarde = this._ahora() - this._toca;
    if (tarde >= 0 && (tarde >= ESPERA_MS || this.quieto())) this.guarda();
  }

  /** Guarda la partida ahora, si ha avanzado y se puede seguir. Devuelve si se ha guardado algo. */
  guarda() {
    if (!this.game || !this._mia || this.game.ticks === this._ticks) return false;
    if (this.game.phase === 'ended' || !this.game.human?.alive) return false;
    const t0 = this._ahora();
    try {
      const g = this._haz(this.game, this._datos(), { reglas: this.reglas });
      if (!g) return false; // (en línea, poniéndose al día: se intenta otra vez enseguida)
      this._ticks = this.game.ticks;
      this._guarda(g);
      const t = this._ahora();
      this._toca = t + Math.max(this.cada, (t - t0) * this.descanso);
      return true;
    } catch (err) {
      this._mia = false;
      this.alFallar(err);
      return false;
    }
  }

  /** La partida ha terminado para quien la juega (o la deja): ya no se puede seguir. */
  acaba() {
    if (!this.game) return;
    const mia = this._mia;
    try {
      // (al momento: el cajón tarda un poco, y la página puede cerrarse antes)
      this._almacen?.setItem(KEY_ACABADA, this.id);
    } catch {
      /* sin sitio: queda el cajón */
    }
    this._para();
    if (mia) this._olvida(this.id);
  }

  /** ¿Es la última que se acabó? (aunque siga en el cajón, no se ofrece) */
  acabada(id) {
    try {
      return this._almacen?.getItem(KEY_ACABADA) === id;
    } catch {
      return false;
    }
  }

  _para() {
    clearInterval(this._reloj);
    this.game = null;
    this._suelta?.();
    this._suelta = null;
  }
}
