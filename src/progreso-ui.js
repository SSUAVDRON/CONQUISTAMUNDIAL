// Progreso (doc-2.5): la pantalla de recompensas con el estilo de la maqueta
// (azul marino y oro, fondo de trincheras). Pestañas Recompensas, Misiones,
// Gestas y Temporada; cabecera con nivel, rango, experiencia, monedas y
// «Reclamar»; cofres con su animación de apertura; y la tienda (página
// propia), que compra con vista previa. La lógica está en economia.js: aquí
// solo se pinta y se llama.
import { ACHIEVEMENTS, isUnlocked, levelInfo, nameColorOf } from './profile.js';
import { CATEGORIAS_GESTAS, COFRES, COFRES_VENTA, COMPENSACION_REPETIDO, ECONOMIA, IMPULSOS, NIVEL_MAX, TEMPORADA, premioNivel, rangoDe, siguienteRango, temporadaEn, xpParaNivel as xpParaNivelUI } from './catalogo.js';
import {
  abrirCofre, abrirSuministros, ahora, alCambiarSaldo, cofresPendientes, comprar as comprarEco, cuantasDisponibles, ofertaComprada, disponibles, estadoSuministros, gestasCercanas, impulsoActivo, monedas as monedasDe, pasosTemporada, reclamar, reclamarTodo, recompensasDiarias, recompensasGestas, recompensasNivel, recompensasSemanales, recompensasTemporada, temporadaDe,
} from './economia.js';
import { CATEGORIAS_TIENDA, catalogoTienda, cofresTexto, diaTienda, objetoPorClave, tiendaDelDia } from './tienda.js';
import { RARITIES } from './skins.js';
import { estClass } from './estandartes.js';
import { drawRankBadge, drawReward, drawTrincheraBackdrop, rewardImage } from './arte-progreso.js';
import { contar, mostrar, sinMovimiento } from './movimiento.js';
import { FxCofre } from './cofre-fx.js';

const $ = (id) => document.getElementById(id);
const DIA = 86400000;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'style') node.style.cssText = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c != null && c !== false) node.append(c);
  return node;
}

/** Imagen de una recompensa (cacheada en arte-progreso.js). */
function img(kind, size, opts = {}, cls = 'pz-img') {
  let src = '';
  try {
    src = rewardImage(kind, size, opts);
  } catch {
    src = '';
  }
  return el('img', { class: cls, src, width: size, height: size, alt: '', draggable: 'false', decoding: 'async' });
}

const num = (n) => Math.max(0, Math.round(n)).toLocaleString('es-ES');
const moneda = (n, cls = 'pz-pildora') => el('span', { class: cls }, img('moneda', 16, {}, 'pz-moneda-ico'), el('b', { text: num(n) }));

/** «5 h 12 min», «2 d 3 h», «45 s». */
export function plazo(ms) {
  ms = Math.max(0, ms);
  if (ms < 60000) return `${Math.max(1, Math.ceil(ms / 1000))} s`;
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
  return `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ''}`;
}

const RAREZA_NOMBRE = (id) => (RARITIES[id] ? RARITIES[id].name : id);

/**
 * Secciones de la tienda, en su orden (el `id` es también su ancla:
 * abrirTienda('cofres') abre la tienda en los cofres).
 */
const SECCIONES_TIENDA = [
  { id: 'ofertas', nombre: 'Ofertas' },
  { id: 'venta', nombre: 'En venta hoy' },
  { id: 'cofres', nombre: 'Cofres' },
  { id: 'impulsos', nombre: 'Impulsos' },
];

/** Qué es cada objeto (en la ficha, bajo su nombre). */
const TIPO_OBJETO = {
  emoji: 'Emoji para la partida', forma: 'Forma de emblema', simbolo: 'Símbolo de emblema', marco: 'Marco', estandarte: 'Estandarte',
  color: 'Color de nombre', titulo: 'Título', patron: 'Patrón de territorio', edificios: 'Aspecto de edificios', barcos: 'Aspecto de barcos', bombas: 'Aspecto de bombas',
};

/** Cómo se equipa cada categoría (los emojis no: salen todos en la partida). */
const EQUIPAR = {
  forma: (p, id) => (p.emblema.shape = id),
  simbolo: (p, id) => (p.emblema.symbol = id),
  marco: (p, id) => (p.marco = id),
  estandarte: (p, id) => (p.estandarte = id),
  patron: (p, id) => (p.patron = id),
  color: (p, id) => (p.colorNombre = id),
  titulo: (p, id) => (p.titulo = id),
  edificios: (p, id) => (p.skinEdificios = id),
  barcos: (p, id) => (p.skinBarcos = id),
  bombas: (p, id) => (p.skinBombas = id),
};

export class ProgresoUI {
  /**
   * `home`: el inicio (home.js), para el perfil, los avisos, los sonidos,
   * guardar y los dibujos de los objetos (_itemIcon, _itemPreview).
   */
  constructor(home) {
    this.home = home;
    this.tab = 'recompensas';
    this.misTab = 'diarias';
    this.gestaCat = 'todas';
    this.gestaFiltro = 'todas';
    this.tiendaGrupo = 'ofertas';
    this._timer = null;
    this._fondo = null;
    alCambiarSaldo(() => this.monedasCambiadas());
  }

  get p() {
    return this.home.profile;
  }

  _sound(name) {
    this.home.h?.sound?.(name);
  }

  _guardar() {
    this.home.h?.onProfileChange?.(true);
  }

  // ------------------------------------------------------------ pintar

  /** Pinta la vista entera (al entrar en Progreso o al cambiar algo). */
  render() {
    const root = $('pz');
    if (!root) return;
    root.replaceChildren(this._cabecera(), this._pestanas(), el('div', { id: 'pz-panel', class: 'pz-panel' }));
    this._panel();
    this._pintarFondo();
    this.actualizarAvisos();
    this._reloj();
  }

  /** Solo el panel de la pestaña (y la cabecera, que cambia con lo que recoges). */
  refrescar() {
    if (!$('pz')) return;
    const cab = $('pz-cab');
    if (cab) cab.replaceWith(this._cabecera());
    const tabs = document.querySelector('#pz .pz-pestanas');
    if (tabs) tabs.replaceWith(this._pestanas());
    this._pintarFondo();
    this._panel();
    this.actualizarAvisos();
  }

  /** La insignia de la pestaña «Progreso» y del botón Reclamar. */
  actualizarAvisos() {
    const n = cuantasDisponibles(this.p);
    const tab = $('cuenta-logros');
    if (tab) {
      tab.textContent = n ? String(n) : '';
      tab.classList.toggle('pz-aviso', n > 0);
    }
    $('tab-logros')?.classList.toggle('cofre-lleno', n > 0);
    return n;
  }

  /** El saldo del servidor cambió (se confirmó una reclamación): contador y tienda. */
  monedasCambiadas() {
    const n = $('pz-monedas-n');
    if (n) contar(n, monedasDe(this.p), { formato: num });
    this.home.renderChip?.();
    if ($('tienda-saldo')) contar($('tienda-saldo'), monedasDe(this.p), { formato: num });
  }

  _cabecera() {
    const p = this.p;
    const info = levelInfo(p.xp);
    const rango = rangoDe(info.level);
    const sig = siguienteRango(info.level);
    const k = Math.max(0, Math.min(1, info.progress));
    const n = cuantasDisponibles(p);
    const ring = el('div', { class: 'pz-anillo', role: 'img', 'aria-label': `Nivel ${info.level}` });
    ring.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="pz-oro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c2"/><stop offset="0.5" stop-color="#f2b33d"/><stop offset="1" stop-color="#a8721a"/></linearGradient></defs><circle class="pz-anillo-fondo" cx="60" cy="60" r="52"/><circle class="pz-anillo-arco" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${(k * 100).toFixed(2)} 100" transform="rotate(-90 60 60)"/></svg>`;
    ring.append(el('span', { class: 'pz-anillo-txt' }, el('small', { text: 'Nivel' }), el('strong', { text: String(info.level) })));
    const badge = el('canvas', { class: 'pz-insignia', width: 96, height: 96, 'aria-hidden': 'true' });
    try {
      drawRankBadge(badge.getContext('2d'), 48, 48, 88, Math.max(0, RANGOS_INDEX(rango)), rango.color);
    } catch {
      /* sin arte: solo el texto del rango */
    }
    const proximo = this._proximaRecompensa();
    const xpTxt = info.max ? 'Nivel máximo' : `${num(p.xp - info.start)} / ${num(info.next - info.start)} XP`;
    const falta = info.max ? '' : ` · Te faltan ${num(info.next - p.xp)} XP`;
    const btn = el('button', { type: 'button', id: 'pz-reclamar', class: `pz-reclamar${n ? ' activo' : ''}`, onclick: (e) => this.reclamarTodo(e.currentTarget) },
      el('span', { text: n ? 'Reclamar' : 'Al día' }),
      n ? el('b', { class: 'pz-reclamar-n', text: String(n) }) : null);
    if (!n) btn.title = 'No hay nada por recoger ahora';
    const monedas = el('strong', { id: 'pz-monedas-n', class: 'pz-monedas-n' });
    const prev = $('pz-monedas-n')?._cifra;
    monedas._cifra = prev;
    contar(monedas, monedasDe(p), { formato: num });
    const imp = impulsoActivo(p);
    const cab = el('header', { id: 'pz-cab', class: 'pz-cab' },
      el('canvas', { id: 'pz-fondo', class: 'pz-fondo', 'aria-hidden': 'true' }),
      el('div', { class: 'pz-cab-izq' },
        ring,
        el('div', { class: 'pz-cab-info' },
          el('div', { class: 'pz-cab-nombre' },
            badge,
            el('div', {},
              el('strong', { class: 'pz-nombre', text: p.nombre || 'Sin nombre', style: `color:${nameColorOf(p)}` }),
              el('span', { class: 'pz-rango', style: `color:${rango.color}`, text: rango.nombre }),
              sig ? el('small', { class: 'pz-rango-sig', text: `${sig.nombre} en el nivel ${sig.desde}` }) : null)),
          el('div', { class: 'pz-xp', role: 'progressbar', 'aria-label': 'Experiencia', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(k * 100)) },
            el('span', { style: `--p:${k.toFixed(3)}` })),
          el('div', { class: 'pz-xp-pie' },
            el('b', { text: xpTxt }), el('span', { text: falta }),
            imp ? el('span', { class: 'pz-impulso', title: imp.nombre }, img('cohete', 16, {}, 'pz-ico16'), `×${String(imp.mult).replace('.', ',')} · ${plazo(imp.hasta - ahora())}`) : null),
          proximo ? el('button', { type: 'button', class: 'pz-proximo', onclick: () => this.ir('recompensas') }, img(proximo.icono, 22, {}, 'pz-ico22'), el('span', {}, el('small', { text: 'Siguiente recompensa' }), el('b', { text: `${proximo.titulo} · ${proximo.detalle}` }))) : null)),
      el('div', { class: 'pz-cab-der' },
        el('button', { type: 'button', class: 'pz-bolsa', title: 'Tus monedas: ábrelas en la tienda', onclick: () => this.home.go?.('tienda') },
          img('monedas', 44, {}, 'pz-bolsa-ico'),
          el('span', {}, monedas, el('small', { text: 'Monedas' }))),
        btn),
    );
    return cab;
  }

  /** La siguiente recompensa de nivel que aún no tienes. */
  _proximaRecompensa() {
    const lvl = levelInfo(this.p.xp).level;
    if (lvl >= NIVEL_MAX) return null;
    return recompensasNivel(this.p, lvl + 1, lvl + 1)[0] || this._nivelFuturo(lvl + 1);
  }

  _nivelFuturo(n) {
    const pr = premioNivel(n);
    const rg = pr.rango ? rangoDe(n) : null;
    return { ref: `nivel:${n}`, grupo: 'nivel', nivel: n, monedas: pr.monedas, cofre: pr.cofre, rango: rg, estado: 'bloqueada', titulo: rg ? `Rango: ${rg.nombre}` : pr.cofre ? COFRES[pr.cofre].nombre : `${pr.monedas} monedas`, detalle: `Nivel ${n}`, icono: rg ? 'insignia' : pr.cofre ? `cofre-${pr.cofre}` : 'monedas' };
  }

  _pestanas() {
    const tabs = [
      ['recompensas', 'Recompensas'],
      ['misiones', 'Misiones'],
      ['gestas', 'Gestas'],
      ['temporada', 'Temporada'],
    ];
    const nav = el('nav', { class: 'pz-pestanas', role: 'tablist', 'aria-label': 'Progreso' });
    for (const [id, name] of tabs) {
      const b = el('button', { type: 'button', role: 'tab', 'aria-selected': String(this.tab === id), 'data-pz': id, onclick: () => this.ir(id) }, el('span', { text: name }));
      const cnt = this._cuantasEn(id);
      if (cnt) b.append(el('b', { class: 'pz-tab-n', text: String(cnt) }));
      nav.append(b);
    }
    return nav;
  }

  _cuantasEn(tab) {
    const disp = disponibles(this.p);
    if (tab === 'misiones') return disp.filter((x) => x.grupo === 'diaria' || x.grupo === 'semanal' || x.grupo === 'especial').length;
    if (tab === 'gestas') return disp.filter((x) => x.grupo === 'gesta').length;
    if (tab === 'temporada') return disp.filter((x) => x.grupo === 'temporada').length;
    return 0;
  }

  /** Cambia de pestaña. */
  ir(tab) {
    this.tab = tab;
    for (const b of document.querySelectorAll('.pz-pestanas [data-pz]')) b.setAttribute('aria-selected', String(b.dataset.pz === tab));
    this._panel(true);
  }

  _panel(anim = false) {
    const box = $('pz-panel');
    if (!box) return;
    const fn = { recompensas: () => this._recompensas(), misiones: () => this._misiones(), gestas: () => this._gestas(), temporada: () => this._temporada() }[this.tab] || (() => this._recompensas());
    box.replaceChildren(...fn());
    if (anim && !sinMovimiento()) mostrar(box, { y: 8, scale: 1, ms: 200 });
    this._centrarCaminos();
  }

  // -------------------------------------------------------- recompensas

  _recompensas() {
    const p = this.p;
    const out = [];
    const disp = disponibles(p);
    if (disp.length) out.push(this._disponibles(disp));
    out.push(el('div', { class: 'pz-rejilla' },
      this._objetivos(),
      this._camino(),
      this._usos()));
    out.push(el('div', { class: 'pz-fila2' }, this._cofres(), this._gestasCercanas()));
    out.push(this._tiendaRapida());
    return out;
  }

  /** «Recompensas disponibles»: tarjetas con brillo dorado y «Recoger todo». */
  _disponibles(disp) {
    const total = disp.reduce((s, x) => s + x.monedas, 0);
    const lista = el('div', { class: 'pz-disp-lista' });
    for (const r of disp.slice(0, 12)) lista.append(this._tarjeta(r, { compacta: true }));
    return el('section', { class: 'pz-bloque pz-disp', 'aria-labelledby': 'pz-disp-h' },
      el('div', { class: 'pz-bloque-cab' },
        el('h2', { id: 'pz-disp-h', text: 'Recompensas disponibles' }),
        el('button', { type: 'button', class: 'pz-boton-oro', onclick: (e) => this.reclamarTodo(e.currentTarget) }, el('span', { text: 'Recoger todo' }), moneda(total, 'pz-pildora pz-pildora-osc'))),
      lista);
  }

  /** Tarjeta de una recompensa (camino, disponibles o temporada). */
  _tarjeta(r, { compacta = false, siguiente = false, tam = 72 } = {}) {
    const est = r.estado;
    const cls = `pz-tarjeta est-${est}${siguiente ? ' siguiente' : ''}${compacta ? ' compacta' : ''}`;
    const arte = el('div', { class: 'pz-tarjeta-arte' }, img(r.icono || 'monedas', compacta ? 56 : tam, { gris: est === 'bloqueada' && !siguiente }));
    if (est === 'recogida') arte.append(el('span', { class: 'pz-check', 'aria-hidden': 'true', text: '✓' }));
    if (est === 'bloqueada' && !siguiente) arte.append(el('span', { class: 'pz-candado', 'aria-hidden': 'true' }));
    const pie = est === 'disponible'
      ? el('button', { type: 'button', class: 'pz-recoger', onclick: (e) => this.reclamarUna(r.ref, e.currentTarget) }, 'Recoger')
      : est === 'recogida' ? el('span', { class: 'pz-hecho', text: 'Recogida' })
      : siguiente ? el('span', { class: 'pz-siguiente-txt', text: 'Siguiente recompensa' })
      : el('span', { class: 'pz-bloq-txt', text: 'Bloqueada' });
    const card = el('article', { class: cls, 'data-ref': r.ref },
      siguiente ? el('span', { class: 'pz-cinta', text: 'Siguiente' }) : null,
      arte,
      el('strong', { class: 'pz-tarjeta-tit', text: r.titulo }),
      el('small', { class: 'pz-tarjeta-det', text: r.detalle || (r.grupo === 'gesta' ? 'Gesta' : '') }),
      r.monedas && !(r.titulo || '').endsWith('monedas') ? moneda(r.monedas) : null,
      pie);
    return card;
  }

  /** Columna «Objetivos del día»: las tres misiones de hoy y su bonus. */
  _objetivos() {
    const p = this.p;
    const lista = recompensasDiarias(p).filter((x) => x.enCurso);
    const misiones = lista.filter((x) => !x.bonus);
    const bonus = lista.find((x) => x.bonus);
    const fin = misiones[0] ? misiones[0].fin : Date.now() + DIA;
    const ul = el('ul', { class: 'pz-misiones' });
    for (const m of misiones) ul.append(this._filaMision(m));
    return el('section', { class: 'pz-bloque pz-col pz-objetivos', 'aria-labelledby': 'pz-obj-h' },
      el('div', { class: 'pz-bloque-cab' },
        el('h2', { id: 'pz-obj-h', text: 'Objetivos del día' }),
        el('small', { class: 'pz-reloj', 'data-fin': String(fin), text: `Cambian en ${plazo(fin - ahora())}` })),
      ul,
      bonus ? this._filaBonus(bonus) : null,
      el('button', { type: 'button', class: 'pz-enlace', onclick: () => this.ir('misiones') }, 'Ver todas las misiones ›'));
  }

  _filaMision(m) {
    const k = m.progreso ? m.progreso.have / m.progreso.need : 0;
    const accion = m.estado === 'disponible'
      ? el('button', { type: 'button', class: 'pz-recoger pz-recoger-mini', onclick: (e) => this.reclamarUna(m.ref, e.currentTarget) }, img('moneda', 16, {}, 'pz-moneda-ico'), el('b', { text: num(m.monedas) }))
      : m.estado === 'recogida' ? el('span', { class: 'pz-hecho-mini', 'aria-label': 'Recogida', text: '✓' })
      : moneda(m.monedas);
    return el('li', { class: `pz-mision est-${m.estado}`, 'data-ref': m.ref },
      el('span', { class: 'pz-mision-ico' }, img(m.icono, 40)),
      el('div', { class: 'pz-mision-txt' },
        el('strong', { text: m.titulo }),
        el('div', { class: 'pz-barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(m.progreso.need), 'aria-valuenow': String(m.progreso.have) }, el('span', { style: `--p:${k.toFixed(3)}` })),
        el('small', { class: 'pz-mision-num', text: `${num(m.progreso.have)} / ${num(m.progreso.need)}${m.caduca && !m.enCurso ? ` · caduca en ${plazo(m.caduca - ahora())}` : ''}` })),
      accion);
  }

  _filaBonus(b) {
    const puntos = el('span', { class: 'pz-puntos', 'aria-hidden': 'true' });
    for (let i = 0; i < b.progreso.need; i++) puntos.append(el('i', { class: i < b.progreso.have ? 'on' : '' }));
    return el('div', { class: `pz-bonus est-${b.estado}` },
      img(b.icono, 36),
      el('div', {}, el('strong', { text: b.titulo }), puntos),
      b.estado === 'disponible'
        ? el('button', { type: 'button', class: 'pz-recoger pz-recoger-mini', onclick: (e) => this.reclamarUna(b.ref, e.currentTarget) }, img('moneda', 16, {}, 'pz-moneda-ico'), el('b', { text: num(b.monedas) }))
        : b.estado === 'recogida' ? el('span', { class: 'pz-hecho-mini', text: '✓' }) : moneda(b.monedas));
  }

  /** «Camino de recompensas»: tarjetas grandes de nivel, centradas en el siguiente. */
  _camino() {
    const lvl = levelInfo(this.p.xp).level;
    const desde = Math.max(2, lvl - 2);
    const hasta = Math.min(NIVEL_MAX, Math.max(lvl + 6, desde + 7));
    const hechas = recompensasNivel(this.p, desde, lvl);
    const items = [...hechas];
    for (let n = Math.max(desde, lvl + 1); n <= hasta; n++) items.push(this._nivelFuturo(n));
    const sig = items.find((x) => x.estado === 'disponible') || items.find((x) => x.nivel === lvl + 1);
    const lista = el('ol', { class: 'pz-camino', 'data-centrar': sig ? sig.ref : '' });
    for (const r of items) {
      const nodo = el('span', { class: `pz-nodo${r.nivel <= lvl ? ' hecho' : ''}${r === sig ? ' actual' : ''}`, text: String(r.nivel) });
      lista.append(el('li', {}, this._tarjeta(r, { siguiente: r === sig && r.estado === 'bloqueada', tam: 88 }), nodo));
    }
    return el('section', { class: 'pz-bloque pz-col pz-camino-bloque', 'aria-labelledby': 'pz-cam-h' },
      el('div', { class: 'pz-bloque-cab' },
        el('h2', { id: 'pz-cam-h', text: 'Camino de recompensas' }),
        el('small', { class: 'pz-nota', text: 'Cada nivel da su premio; al cambiar de rango, uno especial' })),
      el('div', { class: 'pz-carril' },
        el('button', { type: 'button', class: 'pz-flecha izq', 'aria-label': 'Anteriores', onclick: (e) => e.currentTarget.parentElement.querySelector('.pz-camino').scrollBy({ left: -240, behavior: 'smooth' }) }),
        lista,
        el('button', { type: 'button', class: 'pz-flecha der', 'aria-label': 'Siguientes', onclick: (e) => e.currentTarget.parentElement.querySelector('.pz-camino').scrollBy({ left: 240, behavior: 'smooth' }) })),
      this._siguienteRango(lvl));
  }

  /** Bajo el camino: el próximo rango militar, su insignia y lo que falta. */
  _siguienteRango(lvl) {
    const sig = siguienteRango(lvl);
    if (!sig) return el('p', { class: 'pz-nota', text: '¡Has llegado al rango más alto!' });
    const c = el('canvas', { class: 'pz-rc-insignia', width: 112, height: 112, 'aria-hidden': 'true' });
    try {
      drawRankBadge(c.getContext('2d'), 56, 56, 100, RANGOS_INDEX(sig), sig.color);
    } catch {
      /* sin arte */
    }
    const falta = Math.max(0, xpParaNivelUI(sig.desde) - this.p.xp);
    return el('div', { class: 'pz-rango-camino', style: `--rc:${sig.color}` },
      c,
      el('div', {},
        el('small', { text: 'Próximo rango' }),
        el('strong', { text: sig.nombre }),
        el('span', { text: `Nivel ${sig.desde} · faltan ${num(falta)} XP` })),
      moneda(premioNivel(sig.desde).monedas));
  }

  /** Lleva cada camino a su tarjeta «siguiente» (sin animación). */
  _centrarCaminos() {
    requestAnimationFrame(() => {
      for (const list of document.querySelectorAll('#pz .pz-camino[data-centrar]')) {
        const ref = list.dataset.centrar;
        const card = ref && list.querySelector(`[data-ref="${CSS.escape(ref)}"]`);
        if (!card) continue;
        const li = card.closest('li');
        list.scrollLeft = li.offsetLeft - (list.clientWidth - li.offsetWidth) / 2;
      }
    });
  }

  /** «¿Para qué sirven las monedas?» */
  _usos() {
    const filas = [
      ['cofre-campana', 'Abrir cofres', 'Monedas y objetos de todas las rarezas', 'cofres'],
      ['marco', 'Comprar marcos y avatares', 'Marcos, emblemas, estandartes y títulos', 'venta'],
      ['destello', 'Desbloquear efectos visuales', 'Territorio, edificios, barcos y bombas', 'ofertas'],
      ['cohete', 'Impulsos de progreso', 'Más experiencia durante un tiempo', 'impulsos'],
      ['ticket', 'Tickets de evento', 'Próximamente', null],
    ];
    const ul = el('ul', { class: 'pz-usos' });
    for (const [kind, tit, txt, grupo] of filas) {
      ul.append(el('li', {}, el('button', { type: 'button', class: 'pz-uso', disabled: !grupo, onclick: () => this.abrirTienda(grupo) },
        img(kind, 44, { gris: !grupo }),
        el('span', {}, el('strong', { text: tit }), el('small', { text: txt })),
        grupo ? el('span', { class: 'pz-uso-flecha', 'aria-hidden': 'true', text: '›' }) : null)));
    }
    return el('section', { class: 'pz-bloque pz-col pz-usos-bloque', 'aria-labelledby': 'pz-usos-h' },
      el('div', { class: 'pz-bloque-cab' }, el('h2', { id: 'pz-usos-h', text: '¿Para qué sirven las monedas?' })),
      ul,
      el('p', { class: 'pz-nota', text: 'Las monedas son de tu cuenta: no son el oro de la partida y nada de lo que compras da ventaja en combate.' }));
  }

  /** Cofres: el de suministros (cada 4 horas) y los que tienes por abrir. */
  _cofres() {
    const p = this.p;
    const st = estadoSuministros(p);
    const pend = cofresPendientes(p);
    const sum = el('div', { class: `pz-cofre${st.full ? ' lleno' : ''}`, id: 'pz-sum' },
      el('div', { class: 'pz-cofre-arte' }, img('cofre-suministros', 96, { brillo: st.full ? 1 : 0 })),
      el('div', { class: 'pz-cofre-info' },
        el('strong', { text: COFRES.suministros.nombre }),
        el('small', { text: 'Gratis cada 4 horas' }),
        el('div', { class: 'pz-barra pz-barra-oro', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(st.fill * 100)) }, el('span', { id: 'pz-sum-barra', style: `--p:${st.fill.toFixed(4)}` })),
        el('small', { class: 'pz-reloj', id: 'pz-sum-reloj', text: st.full ? '¡Listo para abrir!' : `Listo en ${plazo(st.msLeft)}` }),
        el('button', { type: 'button', class: `pz-boton-oro${st.full ? ' brilla' : ''}`, disabled: !st.full, onclick: (e) => this.abrirSuministros(e.currentTarget) }, st.full ? 'Abrir' : 'Llenándose…')));
    const lista = el('ul', { class: 'pz-cofres-pend' });
    for (const c of pend) {
      const def = COFRES[c.tipo];
      lista.append(el('li', {},
        img(`cofre-${c.tipo}`, 56),
        el('span', {}, el('strong', { text: def.nombre }), el('small', { text: this._origenCofre(c.ref) })),
        el('button', { type: 'button', class: 'pz-recoger', onclick: () => this.abrirCofre(c.ref) }, 'Abrir')));
    }
    return el('section', { class: 'pz-bloque pz-cofres', 'aria-labelledby': 'pz-cof-h' },
      el('div', { class: 'pz-bloque-cab' },
        el('h2', { id: 'pz-cof-h', text: 'Cofres' }),
        el('button', { type: 'button', class: 'pz-enlace', onclick: () => this._verProbabilidades() }, 'Probabilidades')),
      sum,
      pend.length ? lista : el('p', { class: 'pz-nota', text: 'Los cofres de los niveles redondos, de la semana y de la temporada aparecen aquí para abrirlos.' }));
  }

  _origenCofre(ref) {
    const [tipo, a, b] = ref.split(':');
    if (tipo === 'nivel') return `Nivel ${a}`;
    if (tipo === 'semanal-bonus') return `Misiones de la semana ${a.split('-S')[1] || ''}`;
    if (tipo === 'temporada') return `Temporada ${a.slice(1)} · paso ${b}`;
    if (tipo === 'tienda') return 'Comprado en la tienda';
    return '';
  }

  /** Las 3 gestas más cercanas. */
  _gestasCercanas() {
    const ul = el('ul', { class: 'pz-gestas-cerca' });
    for (const g of gestasCercanas(this.p)) ul.append(this._filaGesta(g));
    return el('section', { class: 'pz-bloque pz-gestas-bloque', 'aria-labelledby': 'pz-gc-h' },
      el('div', { class: 'pz-bloque-cab' },
        el('h2', { id: 'pz-gc-h', text: 'Próximas gestas' }),
        el('button', { type: 'button', class: 'pz-enlace', onclick: () => this.ir('gestas') }, `Ver las ${ACHIEVEMENTS.length} ›`)),
      ul);
  }

  _filaGesta(g) {
    const k = g.progreso ? g.progreso.have / g.progreso.need : g.estado === 'bloqueada' ? 0 : 1;
    return el('li', { class: `pz-gesta est-${g.estado}`, 'data-ref': g.ref },
      el('span', { class: 'pz-gesta-ico', 'aria-hidden': 'true', text: g.emoji }),
      el('div', { class: 'pz-mision-txt' },
        el('strong', { text: g.titulo }),
        el('small', { text: g.detalle }),
        g.estado === 'bloqueada' && g.progreso ? el('div', { class: 'pz-barra' }, el('span', { style: `--p:${k.toFixed(3)}` })) : null),
      g.estado === 'disponible'
        ? el('button', { type: 'button', class: 'pz-recoger pz-recoger-mini', onclick: (e) => this.reclamarUna(g.ref, e.currentTarget) }, img('moneda', 16, {}, 'pz-moneda-ico'), el('b', { text: num(g.monedas) }))
        : g.estado === 'recogida' ? el('span', { class: 'pz-hecho-mini', text: '✓' }) : moneda(g.monedas));
  }

  /** «Tienda rápida»: las ofertas de hoy y lo que hoy se vende y aún no tienes. */
  _tiendaRapida() {
    const lista = el('div', { class: 'pz-carrusel' });
    for (const x of this._destacados()) lista.append(this._fichaTienda(x, { mini: true }));
    const hoy = this._hoy();
    this._diaRapida = hoy.dia;
    return el('section', { class: 'pz-bloque pz-rapida', 'aria-labelledby': 'pz-tr-h' },
      el('div', { class: 'pz-bloque-cab' },
        el('h2', { id: 'pz-tr-h', text: 'Tienda del día' }),
        el('span', { class: 'pz-reloj', 'data-fin': hoy.fin, 'data-txt': 'Cambia en', text: `Cambia en ${plazo(hoy.fin - ahora())}` }),
        el('button', { type: 'button', class: 'pz-enlace', onclick: () => this.abrirTienda('ofertas') }, 'Ver la tienda ›')),
      lista);
  }

  /** La tienda de hoy (la misma para todos; cambia cada día). */
  _hoy() {
    return tiendaDelDia(diaTienda(ahora()));
  }

  /** Lo del catálogo por su clave ({ key, cat, item, precio, rareza }). */
  _entrada(key) {
    if (!this._catalogo) this._catalogo = new Map(catalogoTienda().map((e) => [e.key, e]));
    return this._catalogo.get(key) || null;
  }

  /** Lo destacado de hoy: las ofertas y lo que se vende hoy y aún no tienes. */
  _destacados() {
    const p = this.p;
    const hoy = this._hoy();
    const out = hoy.ofertas.map((o) => this._fichaOferta(o));
    for (const k of hoy.enVenta) {
      const e = this._entrada(k);
      if (e && !isUnlocked(p, e.item)) out.push(this._fichaObjeto(e));
    }
    return out;
  }

  _consumibles() {
    const out = [];
    for (const [tipo, precio] of Object.entries(COFRES_VENTA)) out.push(this._fichaCofre(tipo, { key: `cofre:${tipo}`, precio }));
    for (const imp of IMPULSOS) out.push({ key: `impulso:${imp.id}`, nombre: imp.nombre, precio: imp.precio, kind: 'cohete', rareza: imp.mult >= 2 ? 'epico' : 'raro', grupo: 'impulsos', desc: 'Solo experiencia: no da ventaja en la partida' });
    return out;
  }

  /** Ficha de un cofre a la venta (con lo que puede traer). */
  _fichaCofre(tipo, campos) {
    const def = COFRES[tipo];
    return { nombre: def.nombre, kind: `cofre-${tipo}`, rareza: tipo === 'comandante' ? 'epico' : 'raro', grupo: 'cofres', probs: def.probabilidades, desc: `${def.monedas[0]}–${def.monedas[1]} monedas y un objeto`, ...campos };
  }

  /** Ficha de una oferta del día (un objeto o un cofre, con su descuento). */
  _fichaOferta(o, destacada = false) {
    const oferta = { key: o.key, precio: o.precio, base: o.base, descuento: o.descuento, recibe: o.objeto, comprada: ofertaComprada(this.p, o.key), destacada };
    if (o.objeto.startsWith('cofre:')) return this._fichaCofre(o.objeto.slice(6), oferta);
    const e = this._entrada(o.objeto);
    return { ...this._fichaObjeto(e), ...oferta };
  }

  _fichaObjeto(e) {
    // Lo que solo sale en cofres se enseña (para que se sepa que existe), pero no se vende
    const cofre = !!(e.item.unlock && e.item.unlock.chest);
    return { key: e.key, nombre: e.item.name, precio: e.precio, item: e.item, rareza: e.rareza, cat: e.cat, cofre, desc: cofre ? `No se vende: sale en ${cofresTexto(e.rareza)}.` : undefined };
  }

  /** Ficha de la tienda (grande en la tienda, pequeña en el carrusel; las ofertas, con su descuento). */
  _fichaTienda(x, { mini = false } = {}) {
    const p = this.p;
    const tuyo = x.item ? isUnlocked(p, x.item) : false;
    const rar = RARITIES[x.rareza] || RARITIES.comun;
    const tam = mini ? 64 : x.destacada ? 150 : x.descuento ? 116 : 96;
    const arte = el('div', { class: 'pz-ft-arte' });
    if (x.item && x.item.cat === 'estandarte') arte.append(el('span', { class: `pz-ft-est ${estClass(x.item.id)}` }));
    else if (x.item) {
      try {
        arte.append(this.home._itemIcon(x.item, tam));
      } catch {
        arte.append(img('marco', tam));
      }
    } else arte.append(img(x.kind, tam));
    const caro = monedasDe(p) < x.precio;
    const precio = el('button', { type: 'button', class: `pz-precio${caro ? ' caro' : ''}`, onclick: () => this.vistaPrevia(x) },
      img('moneda', 16, {}, 'pz-moneda-ico'),
      x.base ? el('s', { class: 'pz-antes', text: num(x.base) }) : null,
      el('b', { text: num(x.precio) }));
    const cls = ['pz-ficha-tienda', mini && 'mini', tuyo && 'tuya', x.descuento && 'oferta', x.destacada && !mini && 'destacada', x.comprada && 'comprada'].filter(Boolean).join(' ');
    return el('article', { class: cls, style: `--rar:${rar.color}`, 'data-k': x.key },
      x.destacada && !mini ? el('span', { class: 'pz-ft-rayos', 'aria-hidden': 'true' }) : null,
      el('span', { class: 'pz-rareza', text: rar.name }),
      x.descuento ? el('span', { class: 'pz-dto', text: `−${x.descuento} %` }) : null,
      x.destacada && !mini ? el('span', { class: 'pz-cinta', text: 'Oferta del día' }) : null,
      el('button', { type: 'button', class: 'pz-ft-vista', 'aria-label': `Ver ${x.nombre}`, onclick: () => this.vistaPrevia(x) }, arte),
      el('strong', { class: 'pz-ft-nombre', text: x.nombre }),
      x.cat && !mini ? el('small', { class: 'pz-ft-tipo', text: TIPO_OBJETO[x.cat] || '' }) : null,
      x.desc && !mini && !x.cofre ? el('small', { class: 'pz-ft-desc', text: x.desc }) : null,
      x.probs && !mini ? this._probsCofre(x.probs) : null,
      x.comprada
        ? el('span', { class: 'pz-hecho', text: '✓ Comprada hoy' })
        : tuyo
          ? el('span', { class: 'pz-hecho', text: 'Tuyo' })
          : x.cofre
            ? el('button', { type: 'button', class: 'pz-precio pz-solo-cofre', title: 'No se vende: sale en los cofres', onclick: () => this.vistaPrevia(x) }, el('span', { 'aria-hidden': 'true', text: '🎁' }), el('b', { text: 'Solo en cofres' }))
            : precio);
  }

  /** Lo que puede traer un cofre: una pastilla por rareza con su probabilidad. */
  _probsCofre(probs) {
    const ul = el('ul', { class: 'pz-probs', 'aria-label': 'Rareza del objeto' });
    for (const [r, pr] of Object.entries(probs)) {
      if (!(pr > 0)) continue;
      const rar = RARITIES[r] || RARITIES.comun;
      ul.append(el('li', { style: `--rar:${rar.color}` }, el('b', { text: `${Math.round(pr * 100)} %` }), ` ${rar.name}`));
    }
    return ul;
  }

  // -------------------------------------------------------------- misiones

  _misiones() {
    const seg = el('div', { class: 'pz-seg', role: 'radiogroup', 'aria-label': 'Misiones' });
    for (const [id, name] of [['diarias', 'Del día'], ['semanales', 'De la semana'], ['especiales', 'De temporada']]) {
      seg.append(el('button', { type: 'button', role: 'radio', 'aria-checked': String(this.misTab === id), onclick: () => { this.misTab = id; this._panel(); } }, name));
    }
    const t = ahora();
    let lista = [];
    let titulo = '';
    let reloj = '';
    if (this.misTab === 'diarias') {
      lista = recompensasDiarias(this.p, t);
      const hoy = lista.find((x) => x.enCurso);
      titulo = 'Tres misiones nuevas cada día';
      reloj = hoy ? `Cambian en ${plazo(hoy.fin - t)}` : '';
    } else if (this.misTab === 'semanales') {
      lista = recompensasSemanales(this.p, t);
      const act = lista.find((x) => x.enCurso);
      titulo = 'Cinco misiones cada semana; completarlas da un cofre de campaña';
      reloj = act ? `Cambian en ${plazo(act.fin - t)}` : '';
    } else {
      lista = recompensasTemporada(this.p, t).filter((x) => x.grupo === 'especial');
      const tp = temporadaEn(t);
      titulo = `Misiones especiales de la temporada ${tp.n}`;
      reloj = `Termina en ${plazo(tp.fin - t)}`;
    }
    const ul = el('ul', { class: 'pz-misiones pz-misiones-grande' });
    const orden = { disponible: 0, bloqueada: 1, recogida: 2 };
    // Primero lo que se puede recoger (también de días anteriores), luego en curso y lo recogido; el bonus al final de su día
    const peso = (m) => (m.bonus ? 3 : orden[m.estado]) + (m.enCurso ? 0 : -10);
    for (const m of [...lista].sort((a, b) => peso(a) - peso(b))) ul.append(m.bonus ? el('li', { class: 'pz-mision-bonus' }, this._filaBonus(m)) : this._filaMision(m));
    return [
      el('section', { class: 'pz-bloque pz-misiones-tab' },
        el('div', { class: 'pz-bloque-cab' }, seg, el('small', { class: 'pz-reloj', text: reloj })),
        el('p', { class: 'pz-nota', text: `${titulo}. Lo que completes se puede recoger hasta ${ECONOMIA.graciaDias} días después de que cambien.` }),
        lista.length ? ul : el('p', { class: 'pz-vacio', text: 'No hay misiones aquí ahora.' })),
    ];
  }

  // ---------------------------------------------------------------- gestas

  _gestas() {
    const todas = recompensasGestas(this.p);
    const hechas = todas.filter((g) => g.estado !== 'bloqueada').length;
    const porRecoger = todas.filter((g) => g.estado === 'disponible').length;
    const cats = el('nav', { class: 'pz-cats', 'aria-label': 'Categorías' });
    const chip = (id, nombre, n, total) => el('button', { type: 'button', class: 'pz-cat', 'aria-pressed': String(this.gestaCat === id), onclick: () => { this.gestaCat = id; this._panel(); } }, el('span', { text: nombre }), el('small', { text: `${n}/${total}` }));
    cats.append(chip('todas', 'Todas', hechas, todas.length));
    for (const c of CATEGORIAS_GESTAS) {
      const de = todas.filter((g) => g.categoria === c.id);
      cats.append(chip(c.id, c.nombre, de.filter((g) => g.estado !== 'bloqueada').length, de.length));
    }
    const seg = el('div', { class: 'pz-seg', role: 'radiogroup', 'aria-label': 'Mostrar' });
    for (const [id, name] of [['todas', 'Todas'], ['recoger', 'Por recoger'], ['curso', 'En curso'], ['hechas', 'Conseguidas']]) {
      seg.append(el('button', { type: 'button', role: 'radio', 'aria-checked': String(this.gestaFiltro === id), onclick: () => { this.gestaFiltro = id; this._panel(); } }, name));
    }
    const filtro = { todas: () => true, recoger: (g) => g.estado === 'disponible', curso: (g) => g.estado === 'bloqueada', hechas: (g) => g.estado === 'recogida' }[this.gestaFiltro];
    // Orden: para recoger, las que están cerca, el resto por bloquear y las ya conseguidas
    const peso = (g) => (g.estado === 'disponible' ? 3 : g.estado === 'bloqueada' ? 1 + g.cercania : 0);
    const lista = todas.filter((g) => (this.gestaCat === 'todas' || g.categoria === this.gestaCat) && filtro(g)).sort((a, b) => peso(b) - peso(a));
    const rejilla = el('ul', { class: 'pz-gestas' });
    for (const g of lista) {
      const k = g.progreso ? g.progreso.have / g.progreso.need : g.estado === 'bloqueada' ? 0 : 1;
      rejilla.append(el('li', { class: `pz-gesta-ficha est-${g.estado}`, 'data-ref': g.ref },
        el('span', { class: 'pz-gesta-medalla', 'aria-hidden': 'true', text: g.emoji }),
        el('strong', { text: g.titulo }),
        el('small', { text: g.detalle }),
        g.progreso && g.estado === 'bloqueada' ? el('div', { class: 'pz-barra' }, el('span', { style: `--p:${k.toFixed(3)}` })) : null,
        g.progreso && g.estado === 'bloqueada' ? el('small', { class: 'pz-mision-num', text: `${num(g.progreso.have)} / ${num(g.progreso.need)}` }) : null,
        g.estado === 'disponible'
          ? el('button', { type: 'button', class: 'pz-recoger', onclick: (e) => this.reclamarUna(g.ref, e.currentTarget) }, img('moneda', 16, {}, 'pz-moneda-ico'), el('b', { text: `Recoger ${num(g.monedas)}` }))
          : g.estado === 'recogida' ? el('span', { class: 'pz-hecho', text: 'Conseguida' }) : moneda(g.monedas)));
    }
    return [
      el('section', { class: 'pz-bloque pz-gestas-tab' },
        el('div', { class: 'pz-bloque-cab' },
          el('h2', { text: `Gestas · ${hechas}/${todas.length}` }),
          porRecoger ? el('span', { class: 'pz-aviso-txt', text: `${porRecoger} por recoger` }) : null),
        cats,
        seg,
        lista.length ? rejilla : el('p', { class: 'pz-vacio', text: 'Nada por aquí con este filtro.' })),
    ];
  }

  // ------------------------------------------------------------- temporada

  _temporada() {
    const t = ahora();
    const tp = temporadaDe(this.p, t);
    const info = temporadaEn(t);
    const pasos = pasosTemporada(tp.xp);
    const lista = recompensasTemporada(this.p, t);
    const camino = lista.filter((x) => x.grupo === 'temporada' && x.temporada === tp.id);
    const anteriores = lista.filter((x) => x.grupo === 'temporada' && x.temporada !== tp.id);
    const sig = camino.find((x) => x.estado === 'disponible') || camino.find((x) => x.estado === 'bloqueada');
    const ol = el('ol', { class: 'pz-camino pz-camino-temp', 'data-centrar': sig ? sig.ref : '' });
    for (const r of camino) {
      ol.append(el('li', {}, this._tarjeta({ ...r, detalle: `Paso ${r.paso}` }, { siguiente: r === sig && r.estado === 'bloqueada', tam: 64 }), el('span', { class: `pz-nodo${r.paso <= pasos ? ' hecho' : ''}${r === sig ? ' actual' : ''}`, text: String(r.paso) })));
    }
    const enPaso = tp.xp - pasos * TEMPORADA.xpPorPaso;
    const k = pasos >= TEMPORADA.pasos ? 1 : enPaso / TEMPORADA.xpPorPaso;
    const especiales = lista.filter((x) => x.grupo === 'especial' && x.temporada === tp.id);
    const ul = el('ul', { class: 'pz-misiones' });
    for (const m of especiales) ul.append(this._filaMision(m));
    return [
      el('section', { class: 'pz-bloque pz-temp-cab', style: `--tema:${info.tema.color};--tema2:${info.tema.acento}` },
        el('div', { class: 'pz-temp-tit' },
          el('small', { text: `Temporada ${info.n}` }),
          el('h2', { text: info.tema.nombre }),
          el('span', { class: 'pz-reloj', text: `Termina en ${plazo(info.fin - t)} · gratis para todos` })),
        el('div', { class: 'pz-temp-xp' },
          el('strong', { text: `Paso ${Math.min(TEMPORADA.pasos, pasos)} de ${TEMPORADA.pasos}` }),
          el('div', { class: 'pz-barra pz-barra-tema' }, el('span', { style: `--p:${k.toFixed(3)}` })),
          el('small', { text: pasos >= TEMPORADA.pasos ? '¡Camino completo!' : `${num(enPaso)} / ${num(TEMPORADA.xpPorPaso)} XP para el siguiente paso` }))),
      anteriores.some((x) => x.estado === 'disponible')
        ? this._disponibles(anteriores.filter((x) => x.estado === 'disponible'))
        : null,
      el('section', { class: 'pz-bloque pz-camino-bloque' },
        el('div', { class: 'pz-bloque-cab' }, el('h2', { text: 'Camino de la temporada' }), el('small', { class: 'pz-nota', text: 'La experiencia de cada partida avanza el camino. Al acabar la temporada solo se reinicia este camino.' })),
        el('div', { class: 'pz-carril' }, ol)),
      el('section', { class: 'pz-bloque' },
        el('div', { class: 'pz-bloque-cab' }, el('h2', { text: 'Misiones especiales' })),
        ul),
    ].filter(Boolean);
  }

  // --------------------------------------------------------------- acciones

  /** Recoge una recompensa y lleva sus monedas volando al contador. */
  reclamarUna(ref, desde = null) {
    const p = this.p;
    const antes = monedasDe(p);
    const r = reclamar(p, ref);
    if (!r) {
      this._sound('bloqueado');
      this.refrescar();
      return;
    }
    this._guardar();
    this._sound('reclamar');
    const fin = () => {
      this.home.renderChip?.();
      this.refrescar();
      if (r.rango) this.ascenso(r.rango);
      else if (r.cofre) {
        const c = cofresPendientes(p).find((x) => x.ref === r.ref);
        if (c) this.abrirCofre(c.ref);
      }
    };
    this._volar(desde, r.monedas, antes).then(fin, fin);
  }

  /** «Recoger todo» (o el botón Reclamar de la cabecera). */
  reclamarTodo(desde = null) {
    const p = this.p;
    const antes = monedasDe(p);
    const got = reclamarTodo(p);
    const st = estadoSuministros(p);
    if (!got.recogidas.length) {
      // Nada de la lista: el cofre de suministros o los cofres por abrir
      if (st.full) return this.abrirSuministros(desde);
      const [c] = cofresPendientes(p);
      if (c) return this.abrirCofre(c.ref);
      this._sound('bloqueado');
      this.home._flash?.('No hay nada por recoger ahora. ¡Juega para completar misiones!');
      return;
    }
    this._guardar();
    this._sound('reclamar');
    const rango = got.recogidas.map((x) => x.rango).filter(Boolean).pop();
    const fin = () => {
      this.home.renderChip?.();
      this.refrescar();
      this.home._flash?.(`+${num(got.monedas)} monedas${got.cofres.length ? ` y ${got.cofres.length === 1 ? 'un cofre' : `${got.cofres.length} cofres`}` : ''}`, true);
      if (rango) this.ascenso(rango);
    };
    this._volar(desde, got.monedas, antes).then(fin, fin);
  }

  abrirSuministros(desde = null) {
    const p = this.p;
    const res = abrirSuministros(p);
    if (!res) {
      this._sound('bloqueado');
      return;
    }
    this._guardar();
    this._abrirAnimacion('suministros', res);
  }

  abrirCofre(origen) {
    const c = cofresPendientes(this.p).find((x) => x.ref === origen);
    if (!c) return;
    const res = abrirCofre(this.p, origen);
    if (!res) return;
    this._guardar();
    this._abrirAnimacion(c.tipo, res);
  }

  /**
   * Monedas que vuelan de `desde` al contador de la cabecera (o al de la
   * barra de arriba); el contador cuenta al llegar la primera.
   */
  _volar(desde, cuantas, antes) {
    const dest = $('pz-monedas-n') || $('chip-monedas');
    const fin = () => {
      if (dest) contar(dest, monedasDe(this.p), { de: antes, ms: 650, formato: dest.id === 'pz-monedas-n' ? num : (n) => `🪙 ${num(n)}` });
    };
    if (!cuantas || sinMovimiento() || !desde || !dest || !desde.getBoundingClientRect || !document.body.animate) {
      fin();
      return Promise.resolve();
    }
    const a = desde.getBoundingClientRect();
    const b = (dest.closest('.pz-bolsa') || dest).getBoundingClientRect();
    if (!a.width || !b.width) {
      fin();
      return Promise.resolve();
    }
    const capa = el('div', { class: 'pz-vuelo', 'aria-hidden': 'true' });
    document.body.append(capa);
    const sx = a.left + a.width / 2;
    const sy = a.top + a.height / 2;
    const tx = b.left + 28 - sx;
    const ty = b.top + b.height / 2 - sy;
    const N = Math.min(14, 5 + Math.round(Math.sqrt(cuantas)));
    const src = rewardImage('moneda', 22);
    const anims = [];
    let llegaron = 0;
    for (let i = 0; i < N; i++) {
      const c = el('img', { class: 'pz-moneda-vuela', src, alt: '' });
      c.style.left = `${sx}px`;
      c.style.top = `${sy}px`;
      capa.append(c);
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const r = 30 + Math.random() * 40;
      const bx = Math.cos(ang) * r;
      const by = Math.sin(ang) * r;
      const mx = bx + (tx - bx) * 0.5 + (Math.random() - 0.5) * 60;
      const my = by + (ty - by) * 0.3 - 40;
      const an = c.animate([
        { transform: 'translate(-50%,-50%) scale(0.4)', opacity: 0 },
        { transform: `translate(calc(-50% + ${bx}px), calc(-50% + ${by}px)) scale(1.1)`, opacity: 1, offset: 0.28 },
        { transform: `translate(calc(-50% + ${mx}px), calc(-50% + ${my}px)) scale(0.95)`, opacity: 1, offset: 0.65 },
        { transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(0.6)`, opacity: 0.85 },
      ], { duration: 820 + i * 22, delay: i * 38, easing: 'cubic-bezier(0.3, 0, 0.6, 1)', fill: 'both' });
      an.addEventListener('finish', () => {
        c.remove();
        if (++llegaron === 1) {
          this._sound('monedas');
          fin();
        }
        dest.closest('.pz-bolsa')?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 180 });
      });
      anims.push(an.finished);
    }
    return Promise.race([Promise.all(anims), new Promise((res) => setTimeout(res, 2600))]).finally(() => capa.remove());
  }

  /**
   * Apertura de un cofre (lo que sale ya está anotado antes de verlo): cae y
   * rebota, tiembla cada vez más mientras la luz de lo mejor que trae (el
   * color de su rareza) se escapa por la tapa, revienta con un destello,
   * monedas y chispas, y las cartas salen volando del cofre y se dan la
   * vuelta una a una. Tocar abre antes y, ya abierto, enseña todo; «Saltar»
   * o Escape van al final. Sin animaciones se ve el final directamente.
   */
  _abrirAnimacion(tipo, res) {
    const def = COFRES[tipo];
    const quieto = sinMovimiento();
    const rarId = res.objeto ? res.rareza : null;
    const rar = rarId ? RARITIES[rarId] || RARITIES.comun : null;
    const luz = rar && rarId !== 'comun' ? rar.color : '#ffd36b';
    const especial = rarId === 'epico' || rarId === 'legendario';
    const item = res.objeto ? objetoPorClave(res.objeto) : null;
    const antes = monedasDe(this.p) - res.total;

    // Las cartas (ya en su sitio, para que nada se mueva al salir)
    const carta = (clase, estilo, ...hijos) => el('div', { class: `pz-premio${clase}`, style: estilo }, el('span', { class: 'pz-premio-dorso', 'aria-hidden': 'true' }), ...hijos);
    const cifra = el('strong', { text: `+${num(res.monedas)}` });
    const tarjetas = [carta('', '', img('monedas', 72), cifra, el('small', { text: 'monedas' }))];
    if (res.objeto) {
      const arte = el('div', { class: 'pz-premio-arte' });
      try {
        arte.append(this.home._itemIcon(item, 72));
      } catch {
        arte.append(img('marco', 72));
      }
      tarjetas.push(carta(` pz-premio-obj${res.repetido ? ' repetido' : ''}${especial ? ' top' : ''}`, `--rar:${rar.color}`,
        el('span', { class: 'pz-rareza', text: rar.name }),
        arte,
        el('strong', { text: item ? item.name : res.objeto }),
        el('small', { text: res.repetido ? `Ya lo tenías: +${num(res.compensacion)} monedas` : '¡Nuevo!' })));
    } else if (res.compensacion) tarjetas.push(carta('', '', img('moneda', 56), el('strong', { text: `+${num(res.compensacion)}` }), el('small', { text: 'por repetido' })));
    const equipable = item && !res.repetido && EQUIPAR[item.cat];
    const botones = el('div', { class: 'pz-abrir-botones espera' },
      ...[
        equipable ? el('button', { type: 'button', class: 'pz-boton-oro', onclick: () => { EQUIPAR[item.cat](this.p, item.id); this._sound('equipar'); this.home._profileChanged?.(); cerrar(); } }, 'Equipar') : null,
        el('button', { type: 'button', class: equipable ? 'pz-boton-sec' : 'pz-boton-oro', onclick: () => cerrar() }, 'Continuar'),
      ].filter(Boolean));

    const fxLienzo = el('canvas', { class: 'pz-abrir-fx', 'aria-hidden': 'true' });
    const destello = el('div', { class: 'pz-abrir-destello', 'aria-hidden': 'true' });
    const tit = el('strong', { class: 'pz-abrir-tit', text: def.nombre });
    const hueco = el('div', { class: 'pz-abrir-cofre', 'aria-hidden': 'true' }, el('span', { class: 'pz-abrir-pista', text: 'Toca para abrir' }));
    const premios = el('div', { class: 'pz-abrir-premios espera', 'aria-live': 'polite' }, ...tarjetas);
    const saltar = el('button', { type: 'button', class: 'pz-abrir-saltar' }, 'Saltar');
    const capa = el('div', { class: 'pz-abrir', role: 'dialog', 'aria-modal': 'true', 'aria-label': def.nombre, style: `--luz:${luz}` },
      el('div', { class: 'pz-abrir-rayos', 'aria-hidden': 'true' }),
      fxLienzo, destello, tit, hueco, premios, botones, saltar);
    document.body.append(capa);
    const fx = new FxCofre(fxLienzo);

    // Tiempos (s): cae, rebota, se carga y se abre (antes si se toca)
    const T_CAE = 0.42;
    const T_CARGA = 0.7;
    const DUR_CARTA = 800;
    let tAbre = 1.75;
    let abierto = false;
    let fin = false;
    let tFin = 0;
    let altoIni = 0;
    let chispasAcc = 0;
    const sono = {};
    const timers = [];
    const anims = [];
    const t0 = performance.now();
    const despues = (ms, fn) => timers.push(setTimeout(fn, ms));
    // Dónde está el cofre en la pantalla (en px CSS)
    const sitio = () => {
      const r = hueco.getBoundingClientRect();
      const size = r.width * 0.68;
      return { cx: r.left + r.width / 2, cy: r.top + r.height * 0.54, size, boca: r.top + r.height * 0.54 - size * 0.1 };
    };
    const temblor = (px, ms) => {
      if (!quieto) capa.animate([{ transform: 'none' }, { transform: `translate(${-px}px, ${px * 0.6}px)` }, { transform: `translate(${px * 0.8}px, ${-px * 0.7}px)` }, { transform: `translate(${-px * 0.4}px, ${px * 0.3}px)` }, { transform: 'none' }], { duration: ms, easing: 'ease-out' });
    };

    fx.escena = (ctx, now, dt) => {
      const t = (now - t0) / 1000;
      const { cx, cy, size } = sitio();
      if (!(size > 0)) return !fin;
      let alto = 0;
      let sx = 1;
      let sy = 1;
      let rot = 0;
      let tapa = 0;
      let brillo = 0;
      if (abierto) {
        const a = (now - t0) / 1000 - tAbre;
        const pop = !quieto && a < 2 ? 0.24 * Math.exp(-a * 6) * Math.cos(a * 17) : 0;
        sx = 1 + pop;
        sy = 1 + pop;
        brillo = 1;
      } else if (t < T_CAE) {
        if (!altoIni) altoIni = ((cy + size * 0.6) / size) * 100;
        const f = t / T_CAE;
        alto = altoIni * (1 - f * f);
      } else {
        const a = t - T_CAE;
        if (!sono.cae) {
          sono.cae = true;
          this._sound('cofreCae');
          fx.polvo(cx, cy + size * 0.38, 18);
          temblor(4, 180);
        }
        // Aplastado al caer y un saltito
        const sq = 0.2 * Math.exp(-a * 9) * Math.cos(a * 26);
        sy = 1 - sq;
        sx = 1 + sq * 0.7;
        if (a > 0.06 && a < 0.26) alto = 6 * Math.sin((Math.PI * (a - 0.06)) / 0.2);
        if (t >= T_CARGA) {
          const k = Math.min(1, (t - T_CARGA) / Math.max(0.3, tAbre - T_CARGA));
          if (!sono.carga && tAbre - t > 0.6) {
            sono.carga = true;
            this._sound('cofreCarga');
          }
          capa.classList.add('carga');
          rot = Math.sin(t * 36) * (0.012 + 0.07 * k * k);
          alto += 4 * k * Math.abs(Math.sin(t * 10));
          tapa = k ** 1.4 * (0.3 + 0.5 * Math.max(0, Math.sin(t * 21)));
          brillo = k;
          // Se encoge justo antes de reventar
          const pre = 1 - Math.min(1, Math.max(0, (tAbre - t) / 0.14));
          sy *= 1 - 0.1 * pre;
          sx *= 1 + 0.06 * pre;
          // Chispas de su color que suben por la rendija
          chispasAcc += dt * (8 + 46 * k);
          while (chispasAcc >= 1) {
            chispasAcc -= 1;
            fx.chispas(cx + (Math.random() - 0.5) * size * 0.6, cy - size * 0.12, 1, luz, { ang: -Math.PI / 2, abre: 0.9, vel: 150, g: -50, vida: 0.9, size: 6 });
          }
        }
        if (!sono.abre && t >= tAbre - 0.3) {
          sono.abre = true;
          this._sound('cofreAbre');
        }
        if (t >= tAbre) abrir();
      }
      // Aura de su color alrededor del cofre
      if (brillo > 0) {
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 1.5);
        g.addColorStop(0, `${luz}${Math.round(0x55 * brillo).toString(16).padStart(2, '0')}`);
        g.addColorStop(1, `${luz}00`);
        ctx.fillStyle = g;
        ctx.fillRect(cx - size * 1.5, cy - size * 1.5, size * 3, size * 3);
        ctx.globalCompositeOperation = 'source-over';
      }
      const suelo = cy + size * 0.36;
      ctx.translate(cx, suelo);
      ctx.rotate(rot);
      ctx.scale(sx, sy);
      try {
        drawReward(ctx, `cofre-${tipo}`, 0, -size * 0.36, size, { abierto, brillo, t, tapa, alto, luz });
      } catch {
        /* sin arte */
      }
      // Cuando ya está todo a la vista, unos segundos más de brillo y quieto
      return !(fin && now - tFin > 3500);
    };

    const final = () => {
      if (fin) return;
      fin = true;
      tFin = performance.now();
      timers.forEach(clearTimeout);
      saltar.hidden = true;
      capa.classList.remove('carga');
      premios.classList.remove('espera');
      botones.classList.remove('espera');
      if (!quieto) botones.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
      botones.querySelector('button')?.focus({ preventScroll: true });
      fx.mover();
    };

    // Cada carta al darse la vuelta
    const revelar = (n, sonar = true) => {
      n.classList.add('brilla');
      const r = n.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (n === tarjetas[0]) {
        contar(cifra, res.monedas, { de: 0, ms: sonar ? 700 : 0, formato: (v) => `+${num(v)}` });
        if (sonar) {
          this._sound('monedas');
          if (!quieto) fx.chispas(x, y, 16, '#ffd36b', { vel: 260, vida: 0.7, size: 7 });
        }
        return;
      }
      if (especial) {
        tit.textContent = `¡${rar.name}!`;
        tit.classList.add('raro');
        if (sonar && !quieto) {
          tit.animate([{ transform: 'scale(2.2)', opacity: 0 }, { transform: 'scale(0.92)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(0.2, 1, 0.4, 1)' });
          fx.confeti(x, y - r.height * 0.3, 80, [luz, '#ffd36b', '#ffffff', '#ffe6a3'], { vel: 640 });
          fx.onda(x, y, luz, { r: r.width * 1.2, vida: 0.7, ancho: 8 });
        }
      }
      if (sonar) {
        this._sound(especial ? 'cofreRaro' : 'reclamar');
        if (!quieto) fx.chispas(x, y, especial ? 40 : 22, luz, { vel: especial ? 480 : 320, vida: 0.9, size: 9 });
      }
    };

    // Revienta: destello, temblor, onda, chispas y monedas; luego salen las cartas
    function abrir() {
      if (abierto) return;
      abierto = true;
      tAbre = (performance.now() - t0) / 1000;
      capa.classList.remove('carga');
      capa.classList.add('abierto');
      premios.classList.remove('espera');
      if (quieto) return;
      const { cx, boca, size } = sitio();
      destello.animate([{ opacity: 0.8 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' });
      temblor(9, 320);
      fx.onda(cx, boca, luz, { r: size * 1.5, vida: 0.7, ancho: 12 });
      fx.onda(cx, boca, '#fff6d6', { r: size * 0.9, vida: 0.45, ancho: 6 });
      fx.chispas(cx, boca, 70, luz, { vel: 720, vida: 1.1, size: 12 });
      fx.chispas(cx, boca, 28, '#ffe6a3', { vel: 520, vida: 0.9, size: 9 });
      fx.monedas(cx, boca, Math.max(8, Math.min(26, Math.round(6 + res.monedas / 8))));
      if (especial) fx.confeti(cx, boca, 70, [luz, '#ffd36b', '#ffffff'], { vel: 700 });
      tarjetas.forEach((n, i) => {
        const delay = 300 + i * 380;
        const r = n.getBoundingClientRect();
        const dx = cx - (r.left + r.width / 2);
        const dy = boca - (r.top + r.height / 2);
        const P = 'perspective(800px)';
        anims.push(n.animate([
          { transform: `${P} translate(${dx}px, ${dy}px) scale(0.15) rotateY(180deg)`, opacity: 0, easing: 'cubic-bezier(0.15, 0.8, 0.3, 1)' },
          { opacity: 1, offset: 0.14 },
          { transform: `${P} translate(0px, -26px) scale(1.05) rotateY(180deg)`, offset: 0.5, easing: 'ease-in' },
          { transform: `${P} translate(0px, -12px) scale(1.1) rotateY(90deg)`, offset: 0.7, easing: 'cubic-bezier(0.2, 1.5, 0.4, 1)' },
          { transform: `${P} translate(0px, 0px) scale(1) rotateY(0deg)`, opacity: 1 },
        ], { duration: DUR_CARTA, delay, fill: 'backwards' }));
        anims.push(n.querySelector('.pz-premio-dorso').animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0, offset: 0.71 }, { opacity: 0 }], { duration: DUR_CARTA, delay, fill: 'backwards' }));
        despues(delay + DUR_CARTA * 0.7, () => revelar(n));
      });
      despues(300 + (tarjetas.length - 1) * 380 + DUR_CARTA + 250, final);
    }

    // Saltar: todo a la vista ya
    const terminar = () => {
      if (fin) return;
      timers.forEach(clearTimeout);
      const yaAbierto = abierto;
      abrir();
      anims.forEach((a) => a.finish());
      tarjetas.forEach((n) => revelar(n, false));
      if (!yaAbierto) this._sound(especial ? 'cofreRaro' : 'monedas');
      final();
    };
    const adelantar = () => {
      if (abierto) return;
      const t = (performance.now() - t0) / 1000;
      tAbre = Math.max(T_CARGA + 0.3, Math.min(tAbre, t + 0.3));
    };
    const cerrar = () => {
      timers.forEach(clearTimeout);
      fx.destroy();
      capa.remove();
      document.removeEventListener('keydown', tecla);
      this.home.renderChip?.();
      this.refrescar();
      const n = $('pz-monedas-n');
      if (n) contar(n, monedasDe(this.p), { de: antes, ms: 600, formato: num });
    };
    const tecla = (e) => {
      if (e.key === 'Escape') {
        if (fin) cerrar();
        else terminar();
      }
    };
    document.addEventListener('keydown', tecla);
    saltar.addEventListener('click', terminar);
    capa.addEventListener('click', (e) => {
      if (fin || e.target.closest('button')) return;
      if (abierto) terminar();
      else adelantar();
    });
    if (quieto) {
      this._sound('cofreAbre');
      abrir();
      tarjetas.forEach((n) => revelar(n, false));
      final();
      fx.frame();
      return;
    }
    saltar.focus({ preventScroll: true });
    fx.mover();
  }

  /** Nuevo rango: insignia grande, nombre y fanfarria. */
  ascenso(rango) {
    this._sound('rango');
    const c = el('canvas', { class: 'pz-ascenso-insignia', width: 320, height: 320, 'aria-hidden': 'true' });
    try {
      drawRankBadge(c.getContext('2d'), 160, 160, 280, Math.max(0, RANGOS_INDEX(rango)), rango.color);
    } catch {
      /* sin arte */
    }
    const capa = el('div', { class: 'pz-abrir pz-ascenso abierto', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Nuevo rango: ${rango.nombre}` },
      el('div', { class: 'pz-abrir-rayos', 'aria-hidden': 'true' }),
      el('small', { class: 'pz-ascenso-pre', text: '¡Nuevo rango!' }),
      c,
      el('strong', { class: 'pz-ascenso-nombre', style: `color:${rango.color}`, text: rango.nombre }),
      el('p', { class: 'pz-nota', text: rango.premio ? `Premio de rango: +${num(rango.premio)} monedas (ya en tu cuenta).` : '' }),
      el('div', { class: 'pz-abrir-botones' }, el('button', { type: 'button', class: 'pz-boton-oro', onclick: () => capa.remove() }, '¡A por más!')));
    document.body.append(capa);
    capa.querySelector('button').focus();
    if (!sinMovimiento()) c.animate([{ transform: 'scale(0.3) rotate(-20deg)', opacity: 0 }, { transform: 'scale(1.1) rotate(4deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(0.2, 1.2, 0.4, 1)' });
  }

  _verProbabilidades() {
    const filas = Object.values(COFRES).map((c) => el('div', { class: 'pz-prob' },
      img(`cofre-${c.id}`, 48),
      el('div', {},
        el('strong', { text: c.nombre }),
        el('small', { text: `${c.desc}. ${c.monedas[0]}–${c.monedas[1]} monedas${c.probObjeto < 1 ? ` y un ${Math.round(c.probObjeto * 100)} % de objeto` : ' y un objeto'}:` }),
        el('ul', {}, ...Object.entries(c.probabilidades).map(([r, x]) => el('li', { style: `--rar:${(RARITIES[r] || RARITIES.comun).color}` }, el('span', { text: RAREZA_NOMBRE(r) }), el('b', { text: `${String(Math.round(x * 1000) / 10).replace('.', ',')} %` })))))));
    const capa = el('div', { class: 'pz-abrir pz-probs', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Probabilidades de los cofres' },
      el('div', { class: 'pz-probs-caja' },
        el('h2', { text: 'Probabilidades de los cofres' }),
        ...filas,
        el('p', { class: 'pz-nota', text: `Si sale un objeto que ya tienes, se cambia por monedas: ${Object.entries(COMPENSACION_REPETIDO).map(([r, n]) => `${RAREZA_NOMBRE(r)} ${n}`).join(' · ')}.` }),
        el('button', { type: 'button', class: 'pz-boton-oro', onclick: () => capa.remove() }, 'Entendido')));
    capa.addEventListener('click', (e) => e.target === capa && capa.remove());
    document.body.append(capa);
    capa.querySelector('button').focus();
  }

  // ----------------------------------------------------------------- tienda

  /** Abre la página de la tienda en una sección («ofertas», «cofres», «venta» o «impulsos»). */
  abrirTienda(seccion = 'ofertas') {
    this.tiendaGrupo = SECCIONES_TIENDA.some((x) => x.id === seccion) ? seccion : 'ofertas';
    this.home.go?.('tienda');
  }

  /**
   * Pinta la tienda (página propia), por secciones: las ofertas del día (una
   * grande y dos más, con descuento y una compra de cada una), los cofres (a
   * la venta siempre), lo que hoy se vende a su precio y los impulsos. Todo
   * lo del día cambia a la vez, con su cuenta atrás.
   */
  renderTienda() {
    const root = $('tienda');
    if (!root) return;
    const p = this.p;
    const hoy = this._hoy();
    this._diaTienda = hoy.dia;
    const saldo = el('strong', { id: 'tienda-saldo', class: 'pz-monedas-n' });
    const prev = $('tienda-saldo')?._cifra;
    saldo._cifra = prev;
    contar(saldo, monedasDe(p), { formato: num });
    const falta = hoy.fin - ahora();
    const reloj = (txt, cls = '') => el('span', { class: `pz-reloj td-reloj${cls}`, 'data-fin': hoy.fin, 'data-txt': txt, text: `${txt} ${plazo(falta)}` });
    const hora = new Date(hoy.fin).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const nav = el('nav', { class: 'pz-cats td-nav', 'aria-label': 'Secciones de la tienda' });
    for (const x of SECCIONES_TIENDA) nav.append(el('button', { type: 'button', class: 'pz-cat', 'data-sec': x.id, onclick: () => this._irSeccion(x.id) }, el('span', { text: x.nombre })));
    const seccion = (id, titulo, sub, cuerpo, extra = null) => el('section', { class: `pz-bloque td-sec td-sec-${id}`, id: `td-${id}`, 'aria-labelledby': `td-${id}-h` },
      el('header', { class: 'pz-bloque-cab td-sec-cab' },
        el('div', { class: 'td-sec-tit' }, el('h2', { id: `td-${id}-h`, text: titulo }), sub ? el('small', { text: sub }) : null),
        extra),
      cuerpo);
    // Ofertas: la del día, grande; las otras al lado
    const [dest, ...resto] = hoy.ofertas;
    const ofertas = el('div', { class: 'td-ofertas' });
    if (dest) ofertas.append(this._fichaTienda(this._fichaOferta(dest, true)));
    const otras = el('div', { class: 'td-ofertas-mas' });
    for (const o of resto) otras.append(this._fichaTienda(this._fichaOferta(o)));
    ofertas.append(otras);
    const rejilla = (lista) => {
      const r = el('div', { class: 'pz-tienda-rejilla td-rejilla' });
      for (const x of lista) r.append(this._fichaTienda(x));
      return r;
    };
    const venta = hoy.enVenta.map((k) => this._entrada(k)).filter(Boolean).map((e) => this._fichaObjeto(e));
    const tengo = venta.filter((x) => isUnlocked(p, x.item)).length;
    root.replaceChildren(
      el('div', { class: 'pz-tienda-cab' },
        el('div', { class: 'pz-bolsa' }, img('monedas', 44, {}, 'pz-bolsa-ico'), el('span', {}, saldo, el('small', { text: 'Monedas' }))),
        el('div', { class: 'td-renueva', role: 'status' },
          el('span', { class: 'td-renueva-ico', 'aria-hidden': 'true', text: '⏳' }),
          el('span', {}, el('small', { text: 'Nueva tienda en' }), reloj('', ' td-reloj-grande')))),
      nav,
      seccion('ofertas', 'Ofertas del día', 'Con descuento · una compra de cada una', ofertas, reloj('Terminan en')),
      seccion('venta', 'En venta hoy', tengo === venta.length && venta.length ? 'Ya lo tienes todo: mañana, otros' : 'Seis objetos a su precio · mañana, otros', rejilla(venta), reloj('Cambian en')),
      el('div', { class: 'td-fila' },
        seccion('cofres', 'Cofres', 'Siempre a la venta · monedas y un objeto', rejilla(this._consumibles().filter((x) => x.grupo === 'cofres'))),
        seccion('impulsos', 'Impulsos', 'Más experiencia un tiempo · sin ventaja en la partida', rejilla(this._consumibles().filter((x) => x.grupo === 'impulsos')))),
      el('p', { class: 'pz-nota nota-enlace td-pie' }, `La tienda cambia cada día a las ${hora}: no todo está a la venta a la vez. Todo es aspecto, nada da ventaja en la partida. Lo que compras (y lo que solo sale en cofres) lo ves y lo equipas en `, el('button', { type: 'button', class: 'btn-enlace', onclick: () => {
        this.home._profileTab?.('aspecto', false);
        this.home.go?.('perfil');
      }, text: 'Perfil › Aspecto' }), '.'),
    );
    const ir = this.tiendaGrupo;
    this.tiendaGrupo = null;
    if (ir && ir !== 'ofertas') requestAnimationFrame(() => this._irSeccion(ir, false));
    this._relojTienda();
  }

  /** Lleva a una sección de la tienda. */
  _irSeccion(id, suave = true) {
    $(`td-${id}`)?.scrollIntoView({ behavior: suave && !sinMovimiento() ? 'smooth' : 'auto', block: 'start' });
  }

  /** Cada segundo, mientras se ve la tienda: cuentas atrás y, al cambiar el día, la tienda nueva. */
  _relojTienda() {
    if (this._timerTienda) return;
    this._timerTienda = setInterval(() => {
      const root = $('tienda');
      if (!root || !root.offsetParent) {
        clearInterval(this._timerTienda);
        this._timerTienda = null;
        return;
      }
      if (document.hidden) return;
      const t = ahora();
      if (diaTienda(t) !== this._diaTienda) {
        this.renderTienda();
        return;
      }
      for (const n of root.querySelectorAll('.td-reloj[data-fin]')) {
        const txt = `${n.dataset.txt ? `${n.dataset.txt} ` : ''}${plazo(Number(n.dataset.fin) - t)}`;
        if (n.textContent !== txt) n.textContent = txt;
      }
    }, 1000);
  }

  /** Vista previa grande con su precio y «Comprar». */
  vistaPrevia(x) {
    const p = this.p;
    const tuyo = x.item ? isUnlocked(p, x.item) : false;
    const rar = RARITIES[x.rareza] || RARITIES.comun;
    const muestra = el('div', { class: 'pz-vista-muestra', style: `--rar:${rar.color}` });
    if (x.item) {
      try {
        muestra.append(this.home._itemPreview(x.item));
      } catch {
        muestra.append(img('marco', 120));
      }
    } else muestra.append(img(x.kind, 140));
    const saldo = monedasDe(p);
    const llega = saldo >= x.precio;
    const msg = el('p', { class: 'pz-vista-msg', 'aria-live': 'polite' });
    const no = tuyo || x.cofre || x.comprada;
    const comprar = el('button', { type: 'button', class: 'pz-boton-oro', disabled: no || !llega }, x.comprada ? '✓ Ya la has comprado hoy' : tuyo ? 'Ya es tuyo' : x.cofre ? '🎁 Solo en cofres' : llega ? `Comprar por ${num(x.precio)}` : `Te faltan ${num(x.precio - saldo)}`);
    const capa = el('div', { class: 'pz-abrir pz-vista', role: 'dialog', 'aria-modal': 'true', 'aria-label': x.nombre },
      el('div', { class: 'pz-vista-caja', style: `--rar:${rar.color}` },
        el('span', { class: 'pz-rareza', text: rar.name }),
        muestra,
        el('h2', { text: x.nombre }),
        x.descuento ? el('p', { class: 'pz-vista-oferta' }, el('span', { class: 'pz-dto', text: `−${x.descuento} %` }), ' Oferta de hoy · antes ', el('s', { text: num(x.base) }), x.recibe && x.recibe.startsWith('cofre:') ? ' · se compra una vez' : '') : null,
        el('p', { class: 'pz-nota', text: x.desc || (x.item ? `${(CATEGORIAS_TIENDA.find((c) => c.id === x.cat) || {}).nombre || ''}. Solo aspecto: también lo ven los demás en línea.` : '') }),
        x.cofre ? null : el('div', { class: 'pz-vista-saldo' }, 'Tienes ', moneda(saldo), llega && !no ? el('span', { text: ` · te quedarán ${num(saldo - x.precio)}` }) : null),
        msg,
        el('div', { class: 'pz-abrir-botones' }, comprar, el('button', { type: 'button', class: 'pz-boton-sec', onclick: () => cerrar() }, 'Cerrar'))));
    const cerrar = () => {
      capa.remove();
      document.removeEventListener('keydown', tecla);
    };
    const tecla = (e) => e.key === 'Escape' && cerrar();
    document.addEventListener('keydown', tecla);
    capa.addEventListener('click', (e) => e.target === capa && cerrar());
    comprar.addEventListener('click', async () => {
      comprar.disabled = true;
      comprar.textContent = 'Comprando…';
      const r = await comprarEco(p, x.key);
      if (!r.ok) {
        this._sound('bloqueado');
        msg.textContent = r.motivo;
        comprar.textContent = 'Comprar';
        comprar.disabled = false;
        return;
      }
      this._sound('compra');
      this._guardar();
      cerrar();
      this.home.renderChip?.();
      const recibe = r.recibe || x.key;
      if (recibe.startsWith('cofre:')) {
        const c = cofresPendientes(p).filter((y) => y.tipo === recibe.slice(6)).pop();
        if (c) this.abrirCofre(c.ref);
      } else if (x.item) {
        this.home._flash?.(`¡«${x.nombre}» ya es tuyo! Equípalo en Perfil › Aspecto.`, true);
        if (Object.keys(p.comprados).length >= 5) this.home._grantCollector?.();
      } else this.home._flash?.(`${x.nombre}: activado`, true);
      if ($('tienda')?.offsetParent) this.renderTienda();
      if ($('pz')?.offsetParent) this.refrescar();
    });
    document.body.append(capa);
    (no || !llega ? capa.querySelector('.pz-boton-sec') : comprar).focus();
  }

  // -------------------------------------------------------- fondo y reloj

  _pintarFondo() {
    const c = $('pz-fondo');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const W = Math.max(1, Math.round((r.width || 1200) * dpr));
    const H = Math.max(1, Math.round((r.height || 200) * dpr));
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    try {
      drawTrincheraBackdrop(c.getContext('2d'), W, H, (ahora() / 1000) % 1000);
    } catch {
      /* sin arte: queda el degradado del CSS */
    }
  }

  /** Cada segundo, mientras se ve Progreso: relojes, cofre y humo del fondo. */
  _reloj() {
    if (this._timer) return;
    let tick = 0;
    this._timer = setInterval(() => {
      if (document.hidden || !$('pz') || !$('pz').offsetParent) return;
      tick++;
      const t = ahora();
      for (const n of document.querySelectorAll('#pz .pz-reloj[data-fin]')) {
        const txt = `${n.dataset.txt || 'Cambian en'} ${plazo(Number(n.dataset.fin) - t)}`;
        if (n.textContent !== txt) n.textContent = txt;
      }
      // La tienda del día ha cambiado: la tienda rápida, con lo nuevo
      if (this._diaRapida !== undefined && this._diaRapida !== diaTienda(t)) {
        this.refrescar();
        return;
      }
      const st = estadoSuministros(this.p);
      const box = $('pz-sum');
      if (box && st.full !== box.classList.contains('lleno')) {
        this.refrescar();
        return;
      }
      $('pz-sum-barra')?.style.setProperty('--p', st.fill.toFixed(4));
      const rel = $('pz-sum-reloj');
      if (rel) rel.textContent = st.full ? '¡Listo para abrir!' : `Listo en ${plazo(st.msLeft)}`;
      if (tick % 3 === 0 && !sinMovimiento()) this._pintarFondo();
    }, 1000);
  }
}

const RANGOS_INDEX = (r) => ['recluta', 'soldado', 'cabo', 'sargento', 'teniente', 'capitan', 'comandante', 'coronel', 'general', 'mariscal', 'leyenda'].indexOf(r.id);
