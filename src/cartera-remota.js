// Cartera de la cuenta en el servidor (api/progreso.php): las monedas, los
// objetos y los movimientos de quien juega con cuenta en la web, con la hora
// del servidor. Sin cuenta, la cartera es la local del perfil.
//
// Las reclamaciones (premios de partida, misiones, cofres…) pasan por una
// cola que se guarda en este dispositivo: sin conexión, se mandan después y
// en orden. Cada una lleva su `ref` (su clave): mandarla dos veces no suma dos
// veces, así que reintentar es seguro. Las compras no esperan en cola:
// necesitan la respuesta del servidor.
//
// Orden al entrar con la cuenta: estado() → migrar(saldo, objetos) si
// !migrado → reclamar()/comprar(). Y vaciarCola() al volver la conexión.
//
// Sin DOM: `fetchFn`, `base` y `storage` se pueden cambiar en los tests.

const API = 'api/progreso.php';
export const CLAVE_COLA = 'trinchera-cartera-cola';
const COLA_MAX = 200;

/** Error de la API de la cartera con su código HTTP (0 sin conexión) y el cuerpo de la respuesta. */
export class CarteraError extends Error {
  constructor(message, status = 0, body = {}) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

/**
 * ¿El servidor ha dicho que no a esa reclamación para siempre? Los 4xx sí,
 * salvo 429 (vas rápido), 401 (la sesión caducó: vale al volver a entrar),
 * 404 (en este servidor no hay API) y 408: esas se quedan para después.
 */
function rechazoFinal(status) {
  return status >= 400 && status < 500 && ![401, 404, 408, 429].includes(status);
}

const valida = (x) => !!x && typeof x.ref === 'string' && typeof x.cuenta === 'string';

export class CarteraRemota {
  /**
   * `account`: la cuenta de la web (src/cuenta.js), de la que se usa
   * `session.token` (y `session.email`, para que la cola de una cuenta no se
   * mande con otra).
   */
  constructor(account, { fetchFn = typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null, base = '', storage = typeof localStorage !== 'undefined' ? localStorage : null } = {}) {
    this.account = account;
    this.fetch = fetchFn;
    this.url = `${base}${API}`;
    this.storage = storage;
    // La última cartera que ha dado el servidor (estado o migrar)
    this.ultimo = null;
    // Hora del servidor − hora de este dispositivo, en ms (0 mientras no se sepa)
    this.desfase = 0;
    this.error = '';
    this._respondio = false;
    this._memoria = [];
    this._almacen = !!storage;
    this._esperando = new Set();
    this._resultados = new Map();
    this._vaciando = null;
    this._otraVez = false;
  }

  /** ¿Hay sesión y la API ha contestado al menos una vez? */
  get disponible() {
    return !!this._sesion().token && this._respondio;
  }

  /** Reclamaciones de esta cuenta que esperan en la cola. */
  get pendientes() {
    const { cuenta } = this._sesion();
    return this._leerCola().filter((x) => x.cuenta === cuenta).length;
  }

  /** Monedas de las reclamaciones de esta cuenta que esperan en la cola (para enseñar el saldo al momento). */
  get importePendiente() {
    const { cuenta } = this._sesion();
    return this._leerCola()
      .filter((x) => x.cuenta === cuenta)
      .reduce((s, x) => s + Math.max(0, Math.floor(Number(x.importe) || 0)), 0);
  }

  /** Hora del servidor (la de aquí corregida con el desfase). */
  ahoraServidor() {
    return Date.now() + (this.desfase || 0);
  }

  /** La cartera del servidor: { saldo, migrado, movimientos, inventario, cofre, ahora… }. */
  async estado() {
    const body = await this._post('cartera');
    this.ultimo = body;
    return body;
  }

  /** Solo la hora del servidor (no hace falta sesión): ajusta el desfase. */
  async hora() {
    return (await this._post('hora')).ahora;
  }

  /**
   * Trae a la cuenta las monedas y los objetos (lista de claves) de este
   * dispositivo. Solo vale la primera vez por cuenta; después el servidor
   * no cambia nada y devuelve la cartera como está.
   */
  async migrar(saldo, objetos = []) {
    const lista = Array.from(objetos || []).filter((o) => typeof o === 'string');
    const body = await this._post('migrar', { saldo: Math.max(0, Math.floor(Number(saldo) || 0)), objetos: lista });
    this.ultimo = body;
    return body;
  }

  /**
   * Reclama un premio (`ref` «tipo:…», p. ej. «partida:…» o
   * «cofre:suministros:…»). Pasa por la cola y no lanza errores:
   *   { ok: true, saldo, ahora, repetida? }        → apuntado (o ya lo estaba)
   *   { ok: false, pendiente: true, error }         → en cola: se manda más tarde
   *   { ok: false, rechazada: true, status, error, espera_ms? } → el servidor dijo que no
   */
  async reclamar({ ref, importe, motivo = '', objeto = null } = {}) {
    const { token, cuenta } = this._sesion();
    if (!token) return { ok: false, rechazada: true, status: 401, error: 'Inicia sesión para usar la cartera de la cuenta.' };
    const item = { ref: String(ref || ''), importe, motivo: String(motivo || '').slice(0, 80), cuenta, t: Date.now() };
    if (objeto) item.objeto = String(objeto);
    const cola = this._leerCola();
    if (!cola.some((x) => x.ref === item.ref && x.cuenta === cuenta)) {
      cola.push(item);
      this._guardarCola(cola);
    }
    const clave = `${cuenta}\n${item.ref}`;
    this._esperando.add(clave);
    try {
      await this.vaciarCola();
      const r = this._resultados.get(clave);
      if (r) return r;
      return { ok: false, pendiente: true, error: this.error || 'Sin conexión: se guardará al volver.' };
    } finally {
      this._esperando.delete(clave);
      this._resultados.delete(clave);
    }
  }

  /**
   * Compra un objeto de la tienda (`ref` propia, p. ej. «compra:…»; no puede
   * ser de un tipo de reclamación). No pasa por la cola: lanza CarteraError
   * si no se puede (402 sin monedas, 409 si ya lo tienes, 0 sin conexión).
   * → { ok: true, saldo, ahora, repetida? }
   */
  async comprar({ ref, objeto, motivo = '' } = {}) {
    // Antes, lo que haya en cola: quizá con eso ya llegue
    await this.vaciarCola().catch(() => {});
    let body;
    try {
      body = await this._post('comprar', { ref, objeto, ...(motivo ? { motivo } : {}) });
    } catch (err) {
      this._anotarSaldo(err.body && err.body.saldo);
      throw err;
    }
    this._anotarSaldo(body.saldo);
    // Lo que se recibe (en una oferta, el objeto que la tiene; lo dice el servidor)
    const recibe = String(body.objeto || objeto);
    const inv = this.ultimo && this.ultimo.inventario;
    if (Array.isArray(inv) && !/^(impulso|cofre|oferta):/.test(recibe) && !inv.includes(recibe)) inv.push(recibe);
    return body;
  }

  /**
   * Manda en orden las reclamaciones de la cola de esta cuenta. Las que el
   * servidor rechaza (4xx salvo 429) se quitan; sin conexión o con un 5xx, se
   * para y se quedan para la próxima. → cuántas quedan.
   */
  vaciarCola() {
    if (this._vaciando) {
      // Ya hay una vuelta en marcha: otra justo después (con lo nuevo)
      this._otraVez = true;
      return this._vaciando;
    }
    this._vaciando = (async () => {
      try {
        do {
          this._otraVez = false;
          await this._vaciar();
        } while (this._otraVez);
      } finally {
        this._vaciando = null;
      }
      return this.pendientes;
    })();
    return this._vaciando;
  }

  async _vaciar() {
    const { token, cuenta } = this._sesion();
    if (!token) return;
    // (las ya tratadas en esta vuelta no se repiten aunque no se haya podido guardar la cola)
    const hechas = new Set();
    for (;;) {
      const item = this._leerCola().find((x) => x.cuenta === cuenta && !hechas.has(x.ref));
      if (!item) return;
      hechas.add(item.ref);
      let resultado;
      try {
        const datos = { ref: item.ref, importe: item.importe, motivo: item.motivo };
        if (item.objeto) datos.objeto = item.objeto;
        resultado = { ...(await this._post('reclamar', datos)), ok: true };
        this.error = '';
      } catch (err) {
        this.error = err.message || 'No se ha podido guardar.';
        // Tope de ese tipo de premio (429 con `tope`): esa se queda en la
        // cola para más tarde, pero las demás (de otro tipo) siguen su camino
        if (err.status === 429 && err.body && err.body.tope) continue;
        // Sin conexión, el servidor falla, vas rápido o la sesión caducó: para después
        if (!rechazoFinal(err.status)) return;
        resultado = { ...(err.body || {}), ok: false, rechazada: true, status: err.status, error: err.message };
      }
      this._guardarCola(this._leerCola().filter((x) => !(x.ref === item.ref && x.cuenta === cuenta)));
      if (resultado.ok) this._anotarSaldo(resultado.saldo);
      const clave = `${cuenta}\n${item.ref}`;
      if (this._esperando.has(clave)) this._resultados.set(clave, resultado);
    }
  }

  _sesion() {
    const a = this.account || {};
    const s = a.session || a;
    return { token: typeof s.token === 'string' ? s.token : '', cuenta: typeof s.email === 'string' ? s.email : '' };
  }

  _anotarSaldo(saldo) {
    if (this.ultimo && typeof saldo === 'number') this.ultimo.saldo = saldo;
  }

  _leerCola() {
    if (this._almacen) {
      try {
        const c = JSON.parse(this.storage.getItem(CLAVE_COLA) || '[]');
        return Array.isArray(c) ? c.filter(valida) : [];
      } catch {
        // Sin almacenamiento (o roto): la cola vive en memoria mientras dure la pestaña
        this._almacen = false;
      }
    }
    return this._memoria.slice();
  }

  _guardarCola(cola) {
    this._memoria = cola.slice(-COLA_MAX);
    if (!this._almacen) return;
    try {
      if (this._memoria.length) this.storage.setItem(CLAVE_COLA, JSON.stringify(this._memoria));
      else this.storage.removeItem(CLAVE_COLA);
    } catch {
      this._almacen = false;
    }
  }

  async _post(accion, data = {}) {
    if (!this.fetch) throw new CarteraError('Sin conexión.');
    const { token } = this._sesion();
    if (!token && accion !== 'hora') throw new CarteraError('Inicia sesión para usar la cartera de la cuenta.', 401);
    const t0 = Date.now();
    let res;
    try {
      res = await this.fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion, token, ...data }), cache: 'no-store' });
    } catch {
      throw new CarteraError('No hay conexión con el servidor. Inténtalo de nuevo.');
    }
    let body = {};
    try {
      body = (await res.json()) || {};
    } catch {
      /* respuesta vacía o no JSON */
    }
    // La hora del servidor, contra la mitad del viaje de ida y vuelta
    if (typeof body.ahora === 'number' && Number.isFinite(body.ahora)) this.desfase = Math.round(body.ahora - (t0 + Date.now()) / 2);
    if (!res.ok) {
      const msg = res.status === 404 ? 'Este servidor no tiene cartera de cuenta.' : body.error || 'Algo ha fallado. Inténtalo de nuevo.';
      throw new CarteraError(msg, res.status, body);
    }
    this._respondio = true;
    return body;
  }
}
