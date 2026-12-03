// Botones «Continuar con Google» y «Continuar con Apple» del diálogo de la
// cuenta (solo en la web, y solo los que el servidor tenga configurados).
//
// - Google: su biblioteca (Google Identity Services) pinta su propio botón y,
//   al pulsarlo, abre su ventana y nos da un token de identidad firmado.
// - Apple: nuestro botón (con su logo, según sus normas) abre su ventana con
//   `AppleID.auth.signIn()`; tiene que llamarse en el mismo toque (si no, el
//   navegador bloquea la ventana), así que la biblioteca y el nonce se preparan
//   al abrir el diálogo.
// Cada intento lleva un nonce nuevo que da nuestro servidor (vuelve dentro del
// token y solo vale una vez). El token se manda a la API (cuenta.js), que lo
// comprueba. Las bibliotecas se cargan solo al abrir el diálogo, nunca antes.

const SCRIPTS = {
  google: 'https://accounts.google.com/gsi/client',
  apple: 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/es_ES/appleid.auth.js',
};
/** Un nonce sirve 15 min en el servidor: se renueva antes. */
const NONCE_MS = 10 * 60 * 1000;
const cargas = new Map();

/** Carga un script de fuera una sola vez (si falla, se puede volver a intentar). */
export function cargarScript(src, { timeout = 15000, doc = document } = {}) {
  if (cargas.has(src)) return cargas.get(src);
  const p = new Promise((resolve, reject) => {
    const s = doc.createElement('script');
    s.src = src;
    s.async = true;
    const t = setTimeout(() => reject(new Error('tiempo')), timeout);
    s.onload = () => {
      clearTimeout(t);
      resolve();
    };
    s.onerror = () => {
      clearTimeout(t);
      s.remove();
      reject(new Error('carga'));
    };
    doc.head.appendChild(s);
  });
  cargas.set(src, p);
  p.catch(() => cargas.delete(src));
  return p;
}

const azar = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

/** ¿Es que la persona cerró la ventana de Apple? (eso no es un error que enseñar) */
export function appleCancelado(err) {
  const e = String((err && (err.error || err.message)) || err || '');
  return /popup_closed_by_user|user_cancelled_authorize|user_trigger_new_signin_flow/.test(e);
}

export class AccesoExterno {
  /**
   * `account`: la de cuenta.js. `onCredential(proveedor, token)` cuando Google
   * o Apple dan el token; `onError(texto)` si algo falla al prepararlos.
   */
  constructor(account, { onCredential = () => {}, onError = () => {}, win = typeof window !== 'undefined' ? window : null, cargar = cargarScript } = {}) {
    this.account = account;
    this.cargar = cargar;
    this.onCredential = onCredential;
    this.onError = onError;
    this.win = win;
    this.listo = { google: 0, apple: 0 };
    this._apple = null;
  }

  get proveedores() {
    return this.account ? this.account.providers : [];
  }

  /**
   * Prepara los botones (al abrir el diálogo): `els.google` es donde Google
   * pinta el suyo; `els.apple`, nuestro botón de Apple. Si ya estaban listos
   * hace poco, no hace nada.
   */
  async preparar(els, { forzar = false } = {}) {
    const ahora = Date.now();
    const tareas = [];
    for (const { id, cliente } of this.proveedores) {
      if (!forzar && ahora - this.listo[id] < NONCE_MS) continue;
      if (id === 'google' && els.google) tareas.push(this._google(els.google, cliente));
      if (id === 'apple' && els.apple) tareas.push(this._prepApple(els.apple, cliente));
    }
    await Promise.all(tareas);
  }

  /** Tras un intento (bien o mal), el nonce ya está gastado: otro para el siguiente. */
  renovar(els, proveedor) {
    this.listo[proveedor] = 0;
    return this.preparar(els);
  }

  async _google(el, cliente) {
    try {
      el.setAttribute('aria-busy', 'true');
      await this.cargar(SCRIPTS.google);
      const nonce = await this.account.nonce();
      const gis = this.win.google?.accounts?.id;
      if (!gis) throw new Error('sin google');
      gis.initialize({
        client_id: cliente,
        nonce,
        callback: (r) => {
          if (r && typeof r.credential === 'string') this.onCredential('google', r.credential);
        },
        auto_select: false,
        cancel_on_tap_outside: true,
        ux_mode: 'popup',
        itp_support: true,
      });
      // Su botón: blanco con borde (sobre el fondo oscuro), en píldora y en español
      const ancho = Math.round(Math.max(200, Math.min(400, el.clientWidth || 320)));
      el.replaceChildren();
      gis.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', logo_alignment: 'center', width: ancho, locale: 'es' });
      this.listo.google = Date.now();
      el.hidden = false;
    } catch (err) {
      this.listo.google = 0;
      this.onError(err && err.status ? err.message : 'No se ha podido cargar el botón de Google. ¿Tienes un bloqueador de anuncios? Prueba sin él o entra con tu correo.');
    } finally {
      el.removeAttribute('aria-busy');
    }
  }

  async _prepApple(btn, cliente) {
    this._apple = null;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.hidden = false;
    try {
      await this.cargar(SCRIPTS.apple);
      const nonce = await this.account.nonce();
      const auth = this.win.AppleID?.auth;
      if (!auth) throw new Error('sin apple');
      const state = azar();
      // La dirección de vuelta tiene que estar dada de alta en Apple (la del juego)
      const loc = this.win.location;
      auth.init({ clientId: cliente, scope: 'email', redirectURI: `${loc.origin}${loc.pathname}`, state, nonce, usePopup: true });
      this._apple = { auth, state };
      this.listo.apple = Date.now();
      btn.disabled = false;
    } catch (err) {
      this.listo.apple = 0;
      this.onError(err && err.status ? err.message : 'No se ha podido preparar el inicio con Apple. Prueba otra vez o entra con tu correo.');
    } finally {
      btn.removeAttribute('aria-busy');
    }
  }

  /**
   * Al pulsar el botón de Apple: abre su ventana en el mismo toque. Devuelve
   * el token, o null si la persona la cerró.
   */
  async apple() {
    const a = this._apple;
    if (!a) return null;
    // El nonce se gasta con este intento, salga como salga
    this._apple = null;
    this.listo.apple = 0;
    let data;
    try {
      data = await a.auth.signIn();
    } catch (err) {
      if (appleCancelado(err)) return null;
      throw new Error('Apple no ha dejado entrar. Vuelve a intentarlo.');
    }
    const auth = data && data.authorization;
    if (!auth || typeof auth.id_token !== 'string') throw new Error('Apple no ha dejado entrar. Vuelve a intentarlo.');
    if (auth.state && auth.state !== a.state) throw new Error('La respuesta de Apple no coincide. Vuelve a intentarlo.');
    return auth.id_token;
  }
}
