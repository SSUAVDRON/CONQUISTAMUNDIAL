// Interfaz de la cuenta: botón «Entrar» de la cabecera, diálogo con las
// pestañas Entrar y Crear cuenta, la sección Ajustes → Cuenta (sesión,
// sincronizar, perfil público y borrar la cuenta), el aviso discreto del
// perfil para los invitados y la tarjeta que invita a los nuevos a guardar su
// progreso. La lógica está en cuenta.js; los botones de Google y Apple, en
// acceso-externo.js.
import { abrirDialogo, cerrarDialogo, sinMovimiento } from './movimiento.js';
import { AccesoExterno } from './acceso-externo.js';
import { accessText } from './cuenta.js';

const $ = (id) => document.getElementById(id);
const DISMISS_KEY = 'trinchera.cuenta.aviso';
const PROFILE_NOTE_KEY = 'trinchera.cuenta.avisoPerfil';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Fuerza de una contraseña: { score 0-4, label }. */
export function passwordStrength(pw) {
  const s = String(pw || '');
  if (!s) return { score: 0, label: '' };
  let score = 0;
  if (s.length >= 8) score++;
  if (s.length >= 12) score++;
  const kinds = [/[a-záéíóúñü]/, /[A-ZÁÉÍÓÚÑÜ]/, /\d/, /[^\wáéíóúñüÁÉÍÓÚÑÜ]/].filter((re) => re.test(s)).length;
  if (kinds >= 2) score++;
  if (kinds >= 3) score++;
  if (s.length < 8) score = Math.min(score, 1);
  return { score, label: ['Muy débil', 'Débil', 'Aceptable', 'Buena', 'Muy buena'][score] };
}

/** «hace un momento», «hace 5 min», «hace 2 h» o la fecha. */
export function timeAgo(ms, now = Date.now()) {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return 'hace un momento';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export class AccountUI {
  /**
   * `account`: la de cuenta.js (o null si este sitio no tiene cuentas).
   * `onSynced()`: el perfil ha cambiado con lo de la cuenta (repintar).
   */
  constructor(account, { profile, onSynced = () => {}, onPublicChange = () => {}, onDeleted = () => {} } = {}) {
    this.account = account;
    this.profile = profile;
    this.onSynced = onSynced;
    // La cuenta se ha borrado del servidor: lo demás que haya tuyo allí (tu fila en la tabla de rangos)
    this.onDeleted = onDeleted;
    this.onPublicChange = onPublicChange;
    this.available = false;
    this.mode = 'entrar';
    this.busy = false;
    if (!$('dialogo-cuenta')) return;
    // Google y Apple: dan un token de identidad que se manda a la API
    this.externo = account
      ? new AccesoExterno(account, {
          onCredential: (prov, token) => this._external(prov, token),
          onError: (text) => this._error(text),
        })
      : null;
    $('cu-apple')?.addEventListener('click', () => this._appleClick());
    $('btn-cuenta').addEventListener('click', () => this.open('entrar'));
    $('tcu-crear').addEventListener('click', () => this.open('crear'));
    $('tcu-entrar').addEventListener('click', () => this.open('entrar'));
    $('tcu-cerrar').addEventListener('click', () => this._dismissCard());
    // Aviso del perfil para los invitados: crear la cuenta o quitarlo
    $('pf-aviso-crear')?.addEventListener('click', () => this.open('crear'));
    $('pf-aviso-cerrar')?.addEventListener('click', () => this._dismissProfileNote());
    // Ajustes → Cuenta: perfil público y borrar la cuenta
    $('aj-perfil-publico')?.addEventListener('change', (e) => {
      if (!this.profile) return;
      this.profile.ajustes.perfilPublico = e.target.checked;
      this.onPublicChange(e.target.checked);
      this.render();
    });
    $('aj-borrar')?.addEventListener('click', () => this._deleteForm(true));
    $('aj-borrar-no')?.addEventListener('click', () => this._deleteForm(false));
    $('aj-borrar-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this._deleteAccount();
    });
    for (const tab of document.querySelectorAll('.cu-pestanas [role="tab"]')) tab.addEventListener('click', () => this.setMode(tab.dataset.modo));
    $('cu-ver').addEventListener('click', () => {
      const input = $('cu-password');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      $('cu-ver').setAttribute('aria-pressed', show ? 'true' : 'false');
      $('cu-ver').setAttribute('aria-label', show ? 'Ocultar la contraseña' : 'Mostrar la contraseña');
    });
    $('cu-password').addEventListener('input', () => this._strength());
    // Al corregir un campo, su error desaparece
    for (const id of ['cu-email', 'cu-password', 'cu-nombre']) {
      $(id).addEventListener('input', () => {
        $(id).classList.remove('mal');
        if ($('cu-error').classList.contains('visible')) this._error('');
      });
    }
    $('cu-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit();
    });
    // Recuperar la contraseña: pedir el enlace y volver
    $('cu-olvide')?.addEventListener('click', () => {
      const email = $('cu-email').value;
      this.setMode('recuperar');
      $('cu-email').value = email;
      $('cu-email').focus({ preventScroll: true });
    });
    $('cu-volver')?.addEventListener('click', () => this.setMode('entrar'));
  }

  /** El enlace del correo (#/recuperar/<token>): pide la contraseña nueva. */
  openReset(token) {
    if (!this.available || !/^[0-9a-f]{64}$/.test(token || '')) return false;
    this._resetToken = token;
    this.open('nueva');
    return true;
  }

  /** ¿Hay cuentas aquí? (lo dice main.js tras preguntar al servidor) */
  setAvailable(on) {
    this.available = !!(on && this.account);
    this.render();
  }

  open(mode = 'entrar') {
    if (!this.available) return;
    $('cu-form').reset();
    $('cu-password').type = 'password';
    $('cu-ver').setAttribute('aria-pressed', 'false');
    for (const id of ['cu-email', 'cu-password', 'cu-nombre']) $(id).classList.remove('mal');
    $('cu-form').hidden = false;
    $('cu-hecho').hidden = true;
    this.setMode(mode, { animate: false });
    if (mode === 'crear' && this.profile && this.profile.nombre) $('cu-nombre').value = this.profile.nombre.slice(0, 18);
    abrirDialogo($('dialogo-cuenta'), { foco: mode === 'nueva' ? '#cu-password' : mode === 'crear' && !$('cu-nombre').value ? '#cu-nombre' : '#cu-email' });
    // Los botones de Google y Apple se preparan ya con el diálogo a la vista (miden su ancho)
    requestAnimationFrame(() => this._providers(true));
  }

  _els() {
    return { google: $('cu-google'), apple: $('cu-apple') };
  }

  /** Enseña los botones de Google y Apple (en Entrar y Crear cuenta) y, si `prepare`, los prepara. */
  _providers(prepare = false) {
    const box = $('cu-proveedores');
    if (!box) return;
    const list = this.externo ? this.externo.proveedores : [];
    const show = this.available && list.length > 0 && (this.mode === 'entrar' || this.mode === 'crear');
    box.hidden = !show;
    if (!show) return;
    const ids = new Set(list.map((p) => p.id));
    $('cu-google').hidden = !ids.has('google');
    $('cu-apple').hidden = !ids.has('apple');
    if (prepare) this.externo.preparar(this._els()).catch(() => {});
  }

  /** Botón de Apple: su ventana tiene que abrirse en este mismo toque. */
  async _appleClick() {
    if (this.busy || !this.externo) return;
    this._error('');
    try {
      const token = await this.externo.apple();
      if (token) await this._external('apple', token);
      else this.externo.renovar(this._els(), 'apple').catch(() => {});
    } catch (err) {
      this._error(err.message || 'Apple no ha dejado entrar. Vuelve a intentarlo.');
      this.externo.renovar(this._els(), 'apple').catch(() => {});
    }
  }

  /** Google o Apple han dado su token: la API lo comprueba y abre la sesión. */
  async _external(prov, token) {
    if (this.busy) return;
    const via = prov === 'apple' ? 'Apple' : 'Google';
    this._busy(true);
    this._error('');
    try {
      const st = await this.account.signInWithProvider(prov, token, this.profile);
      this.onSynced();
      if (st.created) this._done('¡Cuenta creada, comandante!', `Tu cuenta entra con ${via}. Lo que llevas en este dispositivo ya está guardado en ella.`);
      else if (st.linked && st.passwordRemoved) this._done('¡Bienvenido de vuelta!', `Tu cuenta entra ahora con ${via}. Por seguridad, la contraseña que tenía ha dejado de valer y se ha cerrado la sesión en tus otros dispositivos: si quieres otra, pídela con «¿Olvidaste la contraseña?».`);
      else if (st.linked) this._done('¡Bienvenido de vuelta!', `Tu cuenta ya entra también con ${via}. Tu progreso se ha unido al de tu cuenta.`);
      else this._done('¡Bienvenido de vuelta!', 'Tu progreso se ha unido al de tu cuenta.');
    } catch (err) {
      this._error(err.message || `No se ha podido entrar con ${via}. Inténtalo de nuevo.`);
      // Ese nonce ya se gastó: otro para el siguiente intento
      this.externo?.renovar(this._els(), prov).catch(() => {});
    } finally {
      this._busy(false);
    }
  }

  setMode(mode, { animate = true } = {}) {
    const box = $('dialogo-cuenta');
    const body = $('cu-cuerpo');
    const before = body.offsetHeight;
    this.mode = ['crear', 'recuperar', 'nueva'].includes(mode) ? mode : 'entrar';
    box.dataset.modo = this.mode;
    for (const tab of document.querySelectorAll('.cu-pestanas [role="tab"]')) tab.setAttribute('aria-selected', tab.dataset.modo === this.mode ? 'true' : 'false');
    // Recuperar y la contraseña nueva van sin las pestañas
    document.querySelector('.cu-pestanas').hidden = this.mode === 'recuperar' || this.mode === 'nueva';
    for (const el of box.querySelectorAll('[data-solo]')) el.hidden = !el.dataset.solo.split(' ').includes(this.mode);
    const fresh = this.mode === 'crear' || this.mode === 'nueva';
    $('cu-password').setAttribute('autocomplete', fresh ? 'new-password' : 'current-password');
    $('cu-password-etq').textContent = this.mode === 'nueva' ? 'Contraseña nueva' : 'Contraseña';
    if (!this._title) this._title = $('dcu-titulo')?.textContent || 'Tu cuenta';
    if ($('dcu-titulo')) $('dcu-titulo').textContent = this.mode === 'recuperar' ? 'Recuperar la contraseña' : this.mode === 'nueva' ? 'Contraseña nueva' : this._title;
    box.querySelector('.cu-enviar-txt').textContent = { crear: 'Crear cuenta', recuperar: 'Enviarme el enlace', nueva: 'Guardar y entrar' }[this.mode] || 'Entrar';
    this._error('');
    this._strength();
    this._providers(false);
    // La caja cambia de alto con suavidad (Crear cuenta tiene un campo más)
    if (animate && !sinMovimiento() && body.animate) {
      const after = body.offsetHeight;
      if (before && after && before !== after) body.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 260, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
    }
  }

  async submit() {
    if (this.busy || !this.account) return;
    const email = $('cu-email').value.trim();
    const password = $('cu-password').value;
    const name = $('cu-nombre').value.trim();
    if (this.mode !== 'nueva' && !EMAIL_RE.test(email)) return this._error('Escribe un correo válido.', 'cu-email');
    if ((this.mode === 'crear' || this.mode === 'nueva') && password.length < 8) return this._error('La contraseña tiene que tener al menos 8 caracteres.', 'cu-password');
    if (this.mode !== 'recuperar' && !password) return this._error('Escribe tu contraseña.', 'cu-password');
    this._busy(true);
    try {
      if (this.mode === 'recuperar') {
        const msg = await this.account.requestReset(email);
        this._done('Revisa tu correo', msg);
        return;
      }
      if (this.mode === 'nueva') {
        const state = await this.account.resetPassword(this._resetToken, password, this.profile);
        this._resetToken = null;
        this.onSynced();
        this._done('Contraseña cambiada', `Ya has entrado como ${state.label || state.email}. Se ha cerrado la sesión en tus otros dispositivos.`);
        return;
      }
      if (this.mode === 'crear') await this.account.register({ email, password, name }, this.profile);
      else await this.account.signIn({ email, password }, this.profile);
      this.onSynced();
      this._done();
    } catch (err) {
      const field = { email: 'cu-email', password: 'cu-password' }[err.field] || (err.status === 401 ? 'cu-password' : '');
      this._error(err.message || 'Algo ha fallado. Inténtalo de nuevo.', field);
    } finally {
      this._busy(false);
    }
  }

  /** Repinta todo lo de la cuenta (cabecera, tarjeta y perfil). */
  render(state = this.account ? this.account.state : null) {
    if (!$('btn-cuenta')) return;
    const on = this.available && !!state;
    const signedIn = on && state.signedIn;
    $('btn-cuenta').hidden = !on || signedIn;
    $('chip-nube').hidden = !signedIn;
    if (signedIn) $('chip-nube').title = `Progreso guardado en tu cuenta (${state.label || state.email})`;
    const card = $('tarjeta-cuenta');
    // La invitación sale después de la primera partida (DEV10): antes, las entradas a jugar van primero
    const played = (this.profile?.stats?.partidas || 0) > 0;
    const showCard = on && !signedIn && played && !this._dismissed();
    if (card.hidden === showCard) card.hidden = !showCard;
    // Perfil: un aviso de una línea para quien aún juega como invitado
    const note = $('pf-aviso-cuenta');
    if (note) note.hidden = !(on && !signedIn && !this._profileNoteDismissed());
    // Ajustes → Cuenta: perfil público (solo con cuenta) y borrar la cuenta
    const pub = $('aj-perfil-publico');
    if ($('aj-cuenta-lista')) $('aj-cuenta-lista').hidden = !on;
    if (pub) {
      pub.checked = !this.profile || this.profile.ajustes.perfilPublico !== false;
      pub.disabled = !signedIn;
      $('aj-fila-publico').classList.toggle('apagada', !signedIn);
      $('aj-perfil-publico-d').textContent = signedIn
        ? 'Cualquiera con tu enlace ve tu trayectoria: nivel, estadísticas, medallas, rangos y últimas partidas. Nunca tu correo.'
        : 'Con una cuenta tienes un perfil público para compartir tu trayectoria con un enlace.';
    }
    if ($('aj-fila-borrar')) {
      $('aj-fila-borrar').hidden = !signedIn;
      if (!signedIn) this._deleteForm(false);
    }
    const block = $('aj-cuenta-bloque');
    block.hidden = !on;
    if (!on) return;
    block.classList.toggle('con-sesion', signedIn);
    block.classList.toggle('sincronizando', !!state.syncing);
    $('pc-titulo').textContent = signedIn ? state.label || state.email : 'Sin cuenta';
    // Con qué se entra: «Google y correo y contraseña»
    const via = signedIn ? accessText(state.access) : '';
    if ($('pc-acceso')) {
      $('pc-acceso').hidden = !via;
      $('pc-acceso').textContent = via ? `Entras con ${via}` : '';
    }
    $('pc-estado').textContent = signedIn
      ? state.syncing
        ? 'Sincronizando…'
        : state.error
          ? state.error
          : state.syncedAt
            ? `Sincronizado ${timeAgo(state.syncedAt)}`
            : 'Sin sincronizar todavía'
      : state.error || 'Tu progreso solo está en este dispositivo.';
    const btns = $('pc-botones');
    const want = signedIn ? 'sesion' : 'sin';
    if (btns.dataset.estado !== want) {
      btns.dataset.estado = want;
      const mk = (text, cls, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = cls;
        b.textContent = text;
        b.addEventListener('click', fn);
        return b;
      };
      btns.replaceChildren(
        ...(signedIn
          ? [
              mk('Sincronizar ahora', 'btn-sec', () => this.account.sync(this.profile).then(() => this.onSynced()).catch(() => {})),
              mk('Cerrar sesión', 'btn-fantasma', () => this.account.signOut()),
            ]
          : [mk('Crear cuenta', 'principal', () => this.open('crear')), mk('Entrar', 'btn-sec', () => this.open('entrar'))]),
      );
    }
  }

  /** Enseña (o pliega) la confirmación de «Borrar cuenta», con la contraseña. */
  _deleteForm(open) {
    const form = $('aj-borrar-form');
    if (!form) return;
    form.hidden = !open;
    $('aj-borrar').hidden = open;
    $('aj-borrar-error').textContent = '';
    $('aj-borrar-clave').value = '';
    // Las cuentas solo de Google o Apple no tienen contraseña: confirman escribiendo BORRAR
    const pw = !this.account || this.account.state.hasPassword;
    $('aj-borrar-clave').type = pw ? 'password' : 'text';
    $('aj-borrar-clave').setAttribute('autocomplete', pw ? 'current-password' : 'off');
    $('aj-borrar-clave').placeholder = pw ? '' : 'BORRAR';
    if ($('aj-borrar-etq')) $('aj-borrar-etq').textContent = pw ? 'Escribe tu contraseña para confirmar' : 'Escribe BORRAR para confirmar';
    if (open) $('aj-borrar-clave').focus({ preventScroll: true });
  }

  async _deleteAccount() {
    const pw = $('aj-borrar-clave').value;
    const conClave = this.account.state.hasPassword;
    if (!pw || (!conClave && pw.trim().toUpperCase() !== 'BORRAR')) {
      $('aj-borrar-error').textContent = conClave ? 'Escribe tu contraseña.' : 'Escribe BORRAR para confirmar.';
      return;
    }
    $('aj-borrar-si').disabled = true;
    try {
      await this.account.deleteAccount(pw);
      this._deleteForm(false);
      try {
        this.onDeleted();
      } catch {
        /* la cuenta ya está borrada: esto es aparte */
      }
      this.onSynced();
    } catch (err) {
      $('aj-borrar-error').textContent = err.message || 'No se ha podido borrar la cuenta.';
    } finally {
      $('aj-borrar-si').disabled = false;
    }
  }

  _profileNoteDismissed() {
    try {
      return localStorage.getItem(PROFILE_NOTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  _dismissProfileNote() {
    try {
      localStorage.setItem(PROFILE_NOTE_KEY, '1');
    } catch {
      /* sin almacenamiento: vuelve a salir la próxima vez */
    }
    const note = $('pf-aviso-cuenta');
    const hide = () => {
      note.hidden = true;
    };
    if (note.animate && !sinMovimiento()) note.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-4px)' }], { duration: 180, easing: 'ease-in' }).finished.then(hide, hide);
    else hide();
  }

  _done(title = '', text = '') {
    const fresh = this.mode === 'crear';
    $('cu-hecho-titulo').textContent = title || (fresh ? '¡Cuenta creada, comandante!' : '¡Bienvenido de vuelta!');
    $('cu-hecho-texto').textContent = text || (fresh ? 'Tu progreso de este dispositivo ya está en tu cuenta. Entra con ella en cualquier otro y lo tendrás todo.' : 'Tu progreso se ha unido al de tu cuenta.');
    $('cu-form').hidden = true;
    document.querySelector('.cu-pestanas').hidden = true;
    $('cu-hecho').hidden = false;
    $('cu-hecho').querySelector('button').focus({ preventScroll: true });
  }

  _busy(on) {
    this.busy = on;
    document.querySelector('.dialogo-cuenta')?.classList.toggle('cu-ocupado', on);
    $('cu-enviar').classList.toggle('cargando', on);
    $('cu-enviar').disabled = on;
    $('dialogo-cuenta').setAttribute('aria-busy', on ? 'true' : 'false');
  }

  _error(text, fieldId = '') {
    const p = $('cu-error');
    p.textContent = text;
    p.classList.toggle('visible', !!text);
    if (!text) return;
    if (fieldId) {
      $(fieldId).classList.add('mal');
      $(fieldId).focus({ preventScroll: true });
    }
    // Pequeña sacudida de la caja
    const box = document.querySelector('.dialogo-cuenta');
    if (box.animate && !sinMovimiento()) {
      box.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 320, easing: 'ease-out' });
    }
  }

  _strength() {
    const { score, label } = passwordStrength($('cu-password').value);
    const bar = $('cu-fuerza');
    bar.style.transform = `scaleX(${$('cu-password').value ? Math.max(0.12, score / 4) : 0})`;
    bar.dataset.nivel = String(score);
    $('cu-fuerza-txt').textContent = label;
  }

  _dismissed() {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  }

  _dismissCard() {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* sin almacenamiento: vuelve a salir la próxima vez */
    }
    const card = $('tarjeta-cuenta');
    const hide = () => {
      card.hidden = true;
    };
    if (card.animate && !sinMovimiento()) {
      card.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px) scale(0.98)' }], { duration: 220, easing: 'ease-in' }).finished.then(hide, hide);
    } else hide();
  }

  close() {
    cerrarDialogo($('dialogo-cuenta'));
  }
}
