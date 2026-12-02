// Web instalable (fase 6). En la web empaquetada (con sus mapas aparte,
// window.__TRINCHERA_MAPAS) y con conexión segura, registra el trabajador de
// servicio (sw.js: la segunda visita carga casi al instante y contra la IA se
// juega sin conexión) y ofrece «Instalar Trinchera» en Ajustes › Más cuando el
// navegador lo permite; en el iPhone y el iPad, cómo hacerlo a mano
// (Compartir › Añadir a pantalla de inicio). En el fichero único y en el
// enlace de Claude no hace nada; en las pruebas automáticas tampoco, salvo
// con window.__pwaPrueba.

let deferred = null;

/** ¿Se está ejecutando ya como aplicación instalada? */
export function isInstalled(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  return !!(win.matchMedia?.('(display-mode: standalone)').matches || win.matchMedia?.('(display-mode: fullscreen)').matches || win.navigator?.standalone === true);
}

/** ¿iPhone o iPad (sin aviso de instalar del navegador)? */
export function isIos(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false;
  return /iphone|ipad|ipod/i.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
}

/** Estado de la instalación: «instalada», «disponible» (hay aviso del navegador), «ios» (a mano) o «no». */
export function installState() {
  if (isInstalled()) return 'instalada';
  if (deferred) return 'disponible';
  if (isIos()) return 'ios';
  return 'no';
}

/** Abre el aviso del navegador para instalar; true si se aceptó. */
export async function install() {
  if (!deferred) return false;
  const ev = deferred;
  deferred = null;
  ev.prompt();
  try {
    const choice = await ev.userChoice;
    return choice?.outcome === 'accepted';
  } catch {
    return false;
  }
}

/** Pinta la fila «Instalar Trinchera» de Ajustes › Más según el estado. */
function renderRow() {
  const row = document.getElementById('aj-fila-instalar');
  if (!row) return;
  const st = installState();
  row.hidden = st === 'no';
  const desc = document.getElementById('aj-instalar-d');
  const btn = document.getElementById('aj-instalar');
  if (desc) {
    desc.textContent =
      st === 'instalada'
        ? 'Ya la tienes instalada en este dispositivo.'
        : st === 'ios'
          ? 'En Safari: botón Compartir y «Añadir a pantalla de inicio». Se abre a pantalla completa, carga al momento y contra la IA funciona sin conexión.'
          : 'Como una aplicación: icono en tu pantalla de inicio, a pantalla completa, carga al momento y contra la IA funciona sin conexión.';
  }
  if (btn) btn.hidden = st !== 'disponible';
}

/** Arranca: el trabajador de servicio (solo en la web empaquetada) y la fila de Ajustes. */
export function initPwa() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    renderRow();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    renderRow();
  });
  document.getElementById('aj-instalar')?.addEventListener('click', async () => {
    await install();
    renderRow();
  });
  renderRow();
  const web = !!window.__TRINCHERA_MAPAS;
  if (web && 'serviceWorker' in navigator && window.isSecureContext && (!navigator.webdriver || window.__pwaPrueba)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
