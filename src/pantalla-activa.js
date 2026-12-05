// Pantalla encendida durante la partida (Screen Wake Lock): en una partida de
// estrategia pasan muchos segundos sin tocar la pantalla, y el móvil la
// atenuaba o la bloqueaba a mitad. Solo se pide mientras se juega; el
// navegador lo suelta solo al cambiar de pestaña, y se vuelve a pedir al volver.

export class PantallaActiva {
  constructor() {
    this.want = false;
    this.lock = null;
    this._asking = false;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && this.want) this._ask();
      });
    }
  }

  /** ¿Se puede en este navegador? */
  get available() {
    return typeof navigator !== 'undefined' && !!navigator.wakeLock?.request;
  }

  /** Mantener (o dejar de mantener) la pantalla encendida. */
  set(on) {
    on = !!on;
    if (on === this.want) return;
    this.want = on;
    if (on) this._ask();
    else this._drop();
  }

  async _ask() {
    if (this.lock || this._asking || !this.available) return;
    this._asking = true;
    try {
      const l = await navigator.wakeLock.request('screen');
      if (!this.want) {
        l.release().catch(() => {});
        return;
      }
      this.lock = l;
      l.addEventListener('release', () => {
        if (this.lock === l) this.lock = null;
      });
    } catch {
      /* batería baja, pestaña oculta o permiso denegado: se queda como estaba */
    } finally {
      this._asking = false;
    }
  }

  _drop() {
    const l = this.lock;
    this.lock = null;
    l?.release().catch(() => {});
  }
}
