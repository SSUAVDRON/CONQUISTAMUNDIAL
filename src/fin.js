// Pantalla de fin de partida: el resultado con tu medalla (puesto), tus
// cifras, la clasificación final contigo marcada, las recompensas y el rango;
// y, en pestañas, las gráficas, los momentos clave y la repetición del mapa.
// Los datos vienen de la partida y de su grabación (resumen.js).
import { abrirDialogo, contar, rodar, sinMovimiento, teclasGrupo } from './movimiento.js';
import { drawChart, drawSnap, finalStandings, mmss, playerSummary, standingsWindow, territorySeries } from './resumen.js';
import { fmtTroops, formatNumber, formatPercent, formatTime } from './format.js';
import { flagCss, hasFlag } from './icons.js';

const $ = (id) => document.getElementById(id);
const SPEEDS = [[1, '×1'], [2, '×2'], [4, '×4']];
/** Fotos por segundo de la repetición a ×1. */
const FPS = 3;
const TAU = Math.PI * 2;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** «3.º» */
export function ordinal(n) {
  return `${n}.º`;
}

// ------------------------------------------------------------------ iconos

/** Iconos de trazo (16 × 16), como los de la barra de la partida. */
const ICONS = {
  bandera: '<path d="M4 14V2.5M4 3h8l-2 3 2 3H4"/>',
  espadas: '<path d="M3 2.5 11.5 11M9.6 12.6l3-3M12 12l1.5 1.5M13 2.5 4.5 11M6.4 12.6l-3-3M4 12l-1.5 1.5"/>',
  oro: '<ellipse cx="8" cy="5" rx="5" ry="2.2"/><path d="M3 5v6c0 1.2 2.2 2.2 5 2.2s5-1 5-2.2V5M3 8c0 1.2 2.2 2.2 5 2.2S13 9.2 13 8"/>',
  tropas: '<circle cx="5.5" cy="5" r="2"/><circle cx="11" cy="5.5" r="1.7"/><path d="M1.5 13c0-2.5 1.8-4 4-4s4 1.5 4 4M9 9.3c.6-.2 1.3-.3 2-.3 2 0 3.5 1.3 3.5 3.5"/>',
  reloj: '<circle cx="8" cy="8" r="6"/><path d="M8 4.6V8l2.4 1.5"/>',
  mundo: '<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c2.2 2 2.2 10 0 12M8 2c-2.2 2-2.2 10 0 12"/>',
  corona: '<path d="M2.6 12.5h10.8M3 10.5 2.4 5l3.1 2.4L8 3.4l2.5 4L13.6 5l-.6 5.5z"/>',
  ver: '<path d="M5.5 3.5v9l7-4.5z"/>',
};

function icon(name, cls = '') {
  const span = el('span', `fin-ico ${cls}`);
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

/** Corona de laurel (dos ramas con sus hojas) para la medalla del puesto. */
function laurelSvg() {
  const C = 60;
  const R = 47;
  const f = (n) => n.toFixed(1);
  const leaf = (x, y, ang, len, wid) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const P = (lx, ly) => `${f(x + lx * c - ly * s)} ${f(y + lx * s + ly * c)}`;
    return `M${P(0, 0)}Q${P(len * 0.45, -wid)} ${P(len, 0)}Q${P(len * 0.45, wid)} ${P(0, 0)}Z`;
  };
  let d = '';
  // Rama izquierda: de abajo (casi en el centro) hacia arriba por la izquierda
  const N = 8;
  for (let k = 0; k < N; k++) {
    const a = ((108 + k * 20) * Math.PI) / 180;
    const x = C + Math.cos(a) * R;
    const y = C + Math.sin(a) * R;
    const t = a + Math.PI / 2; // tangente (hacia arriba por la izquierda)
    const len = 15 - k * 0.5;
    d += leaf(x, y, t - 0.62, len, 3.6) + leaf(x, y, t + 0.5, len * 0.92, 3.3);
  }
  const a0 = (104 * Math.PI) / 180;
  const a1 = ((108 + (N - 1) * 20 + 10) * Math.PI) / 180;
  const stem = `M${f(C + Math.cos(a0) * R)} ${f(C + Math.sin(a0) * R)}A${R} ${R} 0 0 1 ${f(C + Math.cos(a1) * R)} ${f(C + Math.sin(a1) * R)}`;
  const half = `<path class="fm-tallo" d="${stem}"/><path d="${d}"/>`;
  return `<svg class="fm-laurel" viewBox="0 0 120 120"><defs><linearGradient id="fm-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--m1)"/><stop offset="0.55" style="stop-color:var(--m2)"/><stop offset="1" style="stop-color:var(--m3)"/></linearGradient></defs><g fill="url(#fm-metal)" stroke="none">${half}<g transform="translate(120 0) scale(-1 1)">${half}</g></g></svg>`;
}

const SOURCES = { base: 'ingreso base', tax: 'impuestos', bonus: 'bonos', workers: 'trabajadores', trade: 'comercio', fishing: 'pesca', conquest: 'conquistas', loot: 'botín', gifts: 'regalos' };
const plural = (n, one, many) => `${formatNumber(n)} ${n === 1 ? one : many}`;

/** Las cuatro gráficas de la pestaña (una cada vez). */
const METRICS = [
  { id: 'territorio', label: 'Territorio' },
  { id: 'tropas', label: 'Tropas' },
  { id: 'oro', label: 'Oro' },
  { id: 'puesto', label: 'Puesto' },
];

export class PantallaFin {
  constructor() {
    this.data = null;
    this.tab = 'resumen';
    this.speed = 1;
    this.frame = 0;
    this.playing = false;
    this.metric = 'territorio';
    this.allRows = false;
    for (const b of document.querySelectorAll('#fin-pestanas [data-fin]')) b.addEventListener('click', () => this.showTab(b.dataset.fin));
    teclasGrupo($('fin-pestanas'), '[role="tab"]');
    $('repe-play').addEventListener('click', () => (this.playing ? this.pause() : this.play()));
    $('repe-barra').addEventListener('input', () => {
      this.pause();
      this.frame = Number($('repe-barra').value);
      this._drawFrame();
    });
    const vel = $('repe-vel');
    vel.replaceChildren(
      ...SPEEDS.map(([v, label]) => {
        const b = el('button', '', label);
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(v === this.speed));
        b.addEventListener('click', () => {
          this.speed = v;
          for (const x of vel.children) x.setAttribute('aria-checked', String(x === b));
          rodar(vel);
        });
        return b;
      }),
    );
    teclasGrupo(vel);
    // Qué gráfica se ve
    const met = $('fin-metricas');
    met.replaceChildren(
      ...METRICS.map((m) => {
        const b = el('button', '', m.label);
        b.type = 'button';
        b.dataset.metrica = m.id;
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(m.id === this.metric));
        b.addEventListener('click', () => this.showMetric(m.id));
        return b;
      }),
    );
    teclasGrupo(met);
    // Pasar por la gráfica: la cifra de cada serie en ese instante
    const marco = $('fin-graf-marco');
    const over = (e) => this._hover(e);
    marco.addEventListener('pointermove', over);
    marco.addEventListener('pointerdown', over);
    // (con el dedo, la lectura se queda hasta tocar otra cosa)
    marco.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && this._hover(null));
    marco.addEventListener('pointercancel', () => this._hover(null));
    $('fin-clasif-ver').addEventListener('click', () => {
      this.allRows = !this.allRows;
      this._paintStandings(false);
    });
    // Un momento clave → ese instante en la repetición
    $('fin-lista-momentos').addEventListener('click', (e) => {
      const li = e.target.closest?.('.momento[data-t]');
      if (li) this.jumpTo(Number(li.dataset.t));
    });
    window.addEventListener('resize', () => {
      if ($('fin').hidden) return;
      if (this.tab === 'graficas') this._drawChart(1);
      if (this.tab === 'resumen') this._drawSpark();
    });
    $('fin-compartir').addEventListener('click', () => this.share());
  }

  /** Texto para compartir el resultado (y el enlace del reto, si lo hay). */
  shareText() {
    const d = this.data;
    const s = d.stats || {};
    const where = d.share && d.share.map ? ` en ${d.share.map}` : '';
    const url = d.share && d.share.url;
    const head = url ? '¿Me superas? He jugado' : d.outcome === 'victoria' ? '¡He ganado' : d.outcome === 'derrota' ? (d.rendido ? 'Me he rendido en' : 'He caído') : 'He terminado';
    const place = d.place ? `${ordinal(d.place.place)} de ${d.place.of}` : '';
    return `${head} una partida de Trinchera${where}: ${place}${place ? ', ' : ''}${formatPercent(s.maxShare || 0)} del mapa como máximo y ${formatNumber(s.kills || 0)} eliminaciones en ${formatTime(s.seconds || 0)}.`;
  }

  /** Compartir: el menú del sistema si lo hay; si no, se copia el texto. */
  async share() {
    const d = this.data;
    if (!d) return;
    const url = (d.share && d.share.url) || '';
    const text = this.shareText();
    const b = $('fin-compartir').querySelector('.fb-txt') || $('fin-compartir');
    const done = (label) => {
      b.textContent = label;
      clearTimeout(this._shareT);
      this._shareT = setTimeout(() => (b.textContent = 'Compartir'), 1800);
    };
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Trinchera', text, ...(url ? { url } : {}) });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url ? `${text} ${url}` : text);
      done('¡Copiado!');
    } catch {
      done('No se pudo copiar');
    }
  }

  /**
   * data: { title, text, progress, rec, game, human, place, outcome
   * ('victoria' | 'derrota' | 'fin' | 'interrumpida'), stats, share, modo,
   * renderRank (ver rango-fin.js) }
   */
  show(data) {
    this.data = data;
    this.pause();
    this._stopFx();
    this.allRows = false;
    this.metric = 'territorio';
    this.spec = null;
    this.geo = null;
    this._hoverT = null;
    this.sum = data.game && data.human ? playerSummary(data.game, data.human, data.rec || null) : null;
    $('fin-tarjeta').dataset.res = data.outcome || 'fin';
    $('fin-titulo').textContent = data.title;
    $('fin-texto').textContent = data.text;
    this._renderHero();
    this._renderStats();
    this._renderStandings();
    this._renderProgress();
    this._renderRank();
    this._renderMoments();
    this._prepareReplay();
    // Sin grabación (p. ej. una partida de prueba): solo el resumen
    const hasRec = !!(data.rec && data.rec.samples.length > 1);
    for (const b of document.querySelectorAll('#fin-pestanas [data-fin]')) b.hidden = !hasRec && b.dataset.fin !== 'resumen';
    $('fin-pestanas').hidden = !hasRec;
    for (const b of $('fin-metricas').children) b.setAttribute('aria-checked', String(b.dataset.metrica === this.metric));
    rodar($('fin-metricas'));
    this.showTab('resumen', false);
    $('fin-cuerpo').scrollTop = 0;
    requestAnimationFrame(() => this._drawSpark());
    if (data.outcome === 'victoria') this._confetti();
  }

  hide() {
    this.pause();
    this._stopFx();
    cancelAnimationFrame(this._chartRaf || 0);
  }

  showTab(tab, anim = true) {
    this.tab = tab;
    for (const b of document.querySelectorAll('#fin-pestanas [data-fin]')) b.setAttribute('aria-selected', String(b.dataset.fin === tab));
    rodar($('fin-pestanas'));
    for (const id of ['resumen', 'graficas', 'momentos', 'repeticion']) {
      const panel = $(`fin-${id}`);
      panel.hidden = id !== tab;
      if (id === tab && anim && !sinMovimiento()) panel.animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
    $('fin-cuerpo').scrollTop = 0;
    if (tab !== 'repeticion') this.pause();
    if (tab === 'graficas') requestAnimationFrame(() => this._animateChart());
    if (tab === 'repeticion') requestAnimationFrame(() => this._drawFrame());
    if (tab === 'resumen') requestAnimationFrame(() => this._drawSpark());
  }

  // --------------------------------------------------------------- cabecera

  /** La medalla con tu puesto, de qué partida se trata y cuánto duró. */
  _renderHero() {
    const d = this.data;
    const s = d.stats || {};
    const medal = $('fin-medalla');
    const place = d.place && d.place.place;
    const tier = !place ? 'acero' : place === 1 ? 'oro' : place === 2 ? 'plata' : place === 3 ? 'bronce' : 'acero';
    medal.className = `fin-medalla ${tier}${d.outcome === 'victoria' ? ' rayos' : ''}`;
    medal.innerHTML = `<span class="fm-rayos"></span>${laurelSvg()}`;
    const disc = el('span', 'fm-disco');
    if (place) {
      const num = el('b', `fm-num${place >= 100 ? ' c3' : place >= 10 ? ' c2' : ''}`, String(place));
      disc.append(num, el('i', '', '.º'));
      // El número baja hasta tu puesto, como si adelantaras a las demás
      const from = Math.max(place, Math.min(d.place.of, place + 40));
      if (from !== place) setTimeout(() => contar(num, place, { de: from, ms: 900 }), 380);
      medal.append(disc, el('span', 'fm-cinta', `de ${d.place.of}`));
    } else {
      disc.append(el('b', 'fm-num glifo', d.outcome === 'interrumpida' ? '⚠' : '🏁'));
      medal.append(disc);
    }
    const mode = d.modo || (d.share && d.share.online ? 'En línea' : '');
    const map = d.share && d.share.map;
    $('fin-ante').textContent = [mode, map].filter(Boolean).join(' · ');
    const chips = [];
    const chip = (ic, text, title = '') => {
      const li = el('li', 'fin-dato');
      li.append(icon(ic), el('span', '', text));
      if (title) li.title = title;
      li.style.setProperty('--i', String(chips.length));
      chips.push(li);
    };
    chip('reloj', `${d.outcome === 'derrota' ? 'Aguantaste ' : ''}${formatTime(s.seconds || 0)}`, d.outcome === 'derrota' ? 'Lo que aguantó tu nación' : 'Duración de la partida');
    if (d.place) chip('tropas', `${d.place.of} naciones`, 'Naciones que empezaron la partida');
    if (this.sum && d.human.alive) chip('bandera', `${formatPercent(this.sum.share)} del mundo`, 'Tu territorio al acabar');
    $('fin-datos').replaceChildren(...chips);
  }

  // ---------------------------------------------------------------- resumen

  /** Tus cuatro cifras grandes y, debajo, lo demás que hiciste (solo lo que no es cero). */
  _renderStats() {
    const d = this.data;
    const s = d.stats || {};
    const m = this.sum || { maxShare: s.maxShare || 0, kills: s.kills || 0, built: s.built || 0, earned: 0, peakTroops: 0, nations: 0, colonies: 0 };
    const alive = !!(d.human && d.human.alive);
    let i = 0;
    const cell = (ic, label, value, format, sub = '', cls = '') => {
      const c = el('div', `fin-cifra ${cls}`);
      c.style.setProperty('--i', String(i++));
      const v = el('span', 'fc-valor', format(0));
      c.append(icon(ic, 'fc-ico'), v, el('span', 'fc-etq', label));
      if (sub) c.append(el('span', 'fc-sub', sub));
      setTimeout(() => contar(v, value, { de: 0, ms: 900, formato: format }), 260 + i * 70);
      return c;
    };
    const cells = [];
    const terr = cell('bandera', 'Territorio máximo', m.maxShare, formatPercent, alive ? `Acabas con el ${formatPercent(m.share || 0)}` : m.bestRank ? `Mejor puesto: ${ordinal(m.bestRank)}` : '', 'terr');
    const spark = el('canvas', 'fc-chispa');
    spark.setAttribute('aria-hidden', 'true');
    terr.append(spark);
    cells.push(terr);
    const parts = [];
    if (m.nations) parts.push(plural(m.nations, 'nación', 'naciones'));
    if (m.colonies) parts.push(plural(m.colonies, 'colonia', 'colonias'));
    cells.push(cell('espadas', 'Eliminaciones', m.kills, (n) => formatNumber(Math.round(n)), parts.join(' · ') || 'Nadie cayó ante ti'));
    if (this.sum) {
      cells.push(cell('oro', 'Oro ganado', m.earned, (n) => formatNumber(Math.round(n)), m.mainSource ? `Sobre todo, de ${SOURCES[m.mainSource] || m.mainSource}` : ''));
      cells.push(cell('tropas', 'Tropas máximas', m.peakTroops, (n) => fmtTroops(n), 'Tu mayor ejército'));
    }
    $('fin-cifras').replaceChildren(...cells);

    // Lo demás, en fichas pequeñas
    const extras = [];
    const extra = (emoji, text) => {
      const li = el('li', 'fin-extra');
      li.style.setProperty('--i', String(extras.length));
      li.append(el('span', 'fe-ico', emoji), el('span', '', text));
      extras.push(li);
    };
    const built = this.sum ? m.built : s.built || 0;
    if (built) extra('🏗️', plural(built, 'edificio', 'edificios'));
    if (alive && m.bestRank && !(d.place && m.bestRank >= d.place.place)) extra('📈', `Mejor puesto: ${ordinal(m.bestRank)}`);
    if (m.loot >= 1000) extra('💰', `${formatNumber(Math.round(m.loot))} de botín`);
    if (m.spent >= 1000) extra('🪙', `${formatNumber(Math.round(m.spent))} invertidos`);
    if (m.capitals) extra('🏰', plural(m.capitals, 'capital tomada', 'capitales tomadas'));
    if (m.points) extra('⭐', plural(m.points, 'lugar tomado', 'lugares tomados'));
    if (m.landings) extra('⚓', plural(m.landings, 'desembarco', 'desembarcos'));
    if (m.sunk) extra('💥', plural(m.sunk, 'barco hundido', 'barcos hundidos'));
    if (m.missiles) extra('🚀', plural(m.missiles, 'misil', 'misiles'));
    if (m.alliances) extra('🤝', plural(m.alliances, 'alianza', 'alianzas'));
    if (m.betrayals) extra('💔', plural(m.betrayals, 'traición', 'traiciones'));
    $('fin-extras').replaceChildren(...extras);
    $('fin-extras').hidden = !extras.length;

    // Cómo acabó la ronda y si cuenta (interrupciones, anulaciones; DEV05)
    const col = $('fin-cifras').parentElement;
    col.querySelector('.fin-motivo')?.remove();
    if (d.motivo || d.validez) {
      const mo = el('p', 'fin-motivo');
      if (d.motivo) mo.append(el('strong', '', d.motivo));
      if (d.validez) mo.append(el('span', '', d.validez));
      $('fin-extras').after(mo);
    }
    // Reto por enlace: ¿superado?
    col.querySelector('.fin-reto')?.remove();
    if (d.challenge) {
      const ok = d.challenge.superado;
      const r = el('p', `fin-reto ${ok ? 'si' : 'no'}`, ok ? `🎯 ¡Reto superado! Has pasado el ${formatPercent(d.challenge.meta / 1000)} de ${d.challenge.de}.` : `🎯 Reto de ${d.challenge.de}: superar el ${formatPercent(d.challenge.meta / 1000)}. Esta vez no.`);
      $('fin-extras').after(r);
    }
  }

  /** La curva de tu territorio, de fondo en su cifra. */
  _drawSpark() {
    const rec = this.data && this.data.rec;
    const c = document.querySelector('#fin-cifras .fc-chispa');
    if (!c || !rec || rec.samples.length < 3 || !c.clientWidth) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(64, rec.samples.length);
    let max = 1e-9;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const v = rec.samples[Math.round((i * (rec.samples.length - 1)) / (n - 1))].me[0];
      if (v > max) max = v;
      pts.push(v);
    }
    ctx.beginPath();
    pts.forEach((v, i) => {
      const x = (i / (n - 1)) * w;
      const y = h - 2 - (v / max) * (h - 6);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 227, 161, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255, 214, 120, 0.22)');
    grad.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.fillStyle = grad;
    ctx.fill();
  }

  /** Clasificación final de las naciones, contigo marcada. */
  _renderStandings() {
    const d = this.data;
    const box = $('fin-clasif');
    this.rows = d.game && d.game.players && d.human ? finalStandings(d.game) : [];
    box.hidden = this.rows.length < 2;
    if (box.hidden) return;
    $('fin-clasif-t').textContent = d.game.phase === 'ended' ? 'Clasificación final' : 'Clasificación al caer';
    this._paintStandings(true);
  }

  _paintStandings(anim) {
    const rows = this.rows;
    const meId = this.data.human.id;
    const small = typeof matchMedia === 'function' && matchMedia('(max-width: 720px)').matches;
    const win = standingsWindow(rows, meId, small ? 3 : 5, small ? 1 : 2, small ? 6 : 10);
    const list = this.allRows ? rows : win;
    const lead = Math.max(1e-9, ...rows.map((r) => (r.alive ? r.share : 0)));
    const box = $('fin-tabla');
    let i = 0;
    let mine = null;
    box.replaceChildren(
      ...list.map((r) => {
        if (!r) {
          const gap = el('li', 'fin-salto', '· · ·');
          gap.setAttribute('aria-hidden', 'true');
          return gap;
        }
        const me = r.id === meId;
        const li = el('li', `fin-fila${me ? ' yo' : ''}${r.alive ? '' : ' caida'}${r.winner ? ' ganadora' : ''}`);
        if (anim) li.style.setProperty('--i', String(Math.min(i++, 14)));
        else li.classList.add('quieta');
        li.append(el('span', `ff-puesto${r.place <= 3 ? ` p${r.place}` : ''}`, String(r.place)));
        const mark = el('span', 'ff-marca');
        if (hasFlag(r.flag)) {
          mark.classList.add('bandera');
          mark.style.cssText = flagCss(r.flag, 22);
        } else mark.style.background = `rgb(${r.color.join(',')})`;
        const name = el('span', 'ff-nombre');
        name.append(el('span', 'ff-txt', r.name));
        if (r.winner) {
          const crown = icon('corona', 'ff-corona');
          crown.title = 'Gana la partida';
          name.append(crown);
        }
        if (me) name.append(el('span', 'ff-tu', 'Tú'));
        else if (r.human) name.append(el('span', 'ff-jug', r.level ? `Nv ${r.level}` : 'Jugador'));
        const val = el('span', 'ff-valor', r.alive ? formatPercent(r.share) : mmss(r.out));
        const bar = el('span', 'ff-barra');
        const fill = el('i');
        fill.style.setProperty('--w', (r.alive ? Math.max(0.02, r.share / lead) : 0).toFixed(3));
        bar.append(fill);
        li.append(mark, name, val, bar);
        li.title = r.alive ? `${r.name}: ${formatPercent(r.share)} del mundo (máximo ${formatPercent(r.maxShare)})${r.kills ? ` · ${plural(r.kills, 'eliminación', 'eliminaciones')}` : ''}` : `${r.name}: cayó en el ${mmss(r.out)} (llegó al ${formatPercent(r.maxShare)})`;
        if (!r.alive) val.setAttribute('aria-label', `cayó en el ${mmss(r.out)}`);
        if (me) mine = li;
        return li;
      }),
    );
    const more = $('fin-clasif-ver');
    more.hidden = !win.includes(null);
    more.textContent = this.allRows ? 'Ver menos' : `Ver las ${rows.length}`;
    more.setAttribute('aria-expanded', String(this.allRows));
    $('fin-clasif').classList.toggle('entera', this.allRows);
    // Con la lista entera, tu fila a la vista
    if (this.allRows && mine) requestAnimationFrame(() => (box.scrollTop = Math.max(0, mine.offsetTop - box.offsetTop - box.clientHeight / 2 + mine.offsetHeight / 2)));
    else box.scrollTop = 0;
  }

  /** Recompensas: experiencia (con la barra de tu nivel), monedas y lo conseguido. */
  _renderProgress() {
    const progress = this.data.progress;
    const box = $('fin-progreso');
    box.replaceChildren();
    if (!progress) return;
    const head = el('div', 'fp-cab');
    const lv = progress.nivel || null;
    const nXp = el('b', '', '+0');
    const nCoins = el('b', '', '+0');
    if (lv) {
      const badge = el('span', 'fp-nivel');
      badge.append(el('b', '', String(lv.level)), el('small', '', 'Nivel'));
      const mid = el('div', 'fp-xp');
      const line = el('div', 'fp-linea');
      const gain = el('strong', 'fp-gana');
      gain.append(nXp, ' XP');
      line.append(gain);
      if (progress.levelUp) line.append(el('span', 'fp-sube', `¡Nivel ${progress.level}!`));
      line.append(el('span', 'fp-resto', lv.max ? 'Nivel máximo' : `${formatNumber(Math.round(lv.xp - lv.start))} / ${formatNumber(Math.round(lv.next - lv.start))}`));
      const bar = el('div', 'fp-barra');
      const fill = el('i');
      const before = progress.levelUp || lv.next <= lv.start ? 0 : Math.max(0, Math.min(1, (lv.xp - (progress.xp || 0) - lv.start) / (lv.next - lv.start)));
      fill.style.setProperty('--p', before.toFixed(4));
      bar.append(fill);
      mid.append(line, bar);
      head.append(badge, mid);
      setTimeout(() => fill.style.setProperty('--p', Math.max(0, Math.min(1, lv.progress)).toFixed(4)), sinMovimiento() ? 0 : 520);
    } else {
      const gain = el('strong', 'fp-gana');
      gain.append(nXp, ' XP');
      head.append(gain);
      if (progress.levelUp) head.append(el('span', 'fp-sube', `¡Nivel ${progress.level}!`));
    }
    const coins = el('span', 'fp-monedas');
    coins.append(nCoins, el('span', 'fp-moneda', '🪙'));
    if (progress.coins && progress.motivoMonedas) coins.title = `${progress.motivoMonedas}: +${progress.coins}`;
    head.append(coins);
    box.append(head);

    // Lo conseguido, en fichas (se recoge en Progreso)
    const chips = [];
    const chip = (ic, text, title, cls = '') => {
      const li = el('li', `fp-logro ${cls}`);
      li.style.setProperty('--i', String(Math.min(chips.length, 10)));
      li.append(el('span', 'fl-ico', ic), el('span', '', text));
      li.title = title;
      chips.push(li);
    };
    if (progress.rango) chip('🎖️', `Rango: ${progress.rango.nombre}`, '¡Nuevo rango!', 'rango');
    if (progress.impulso) chip('🚀', `XP ×${String(progress.impulso.mult).replace('.', ',')}`, `${progress.impulso.nombre}: experiencia ×${String(progress.impulso.mult).replace('.', ',')}`);
    const tipos = { diaria: 'Misión del día', semanal: 'Misión de la semana', especial: 'Misión de temporada' };
    for (const m of progress.misiones || []) chip('✔', m.name, `${tipos[m.tipo] || 'Misión'} cumplida: +${m.coins} 🪙 (recógela en Progreso)`, 'mision');
    for (const a of progress.achievements || []) chip(a.icon, a.name, 'Gesta conseguida (recógela en Progreso)', 'gesta');
    if (progress.pasosTemporada > 0) chip('⭐', `+${progress.pasosTemporada} ${progress.pasosTemporada === 1 ? 'paso' : 'pasos'} de temporada`, 'Avanzas en el camino de la temporada');
    if (chips.length) {
      // Como mucho seis a la vista; el resto, en una ficha «+N»
      const MAX = 6;
      const shown = chips.length > MAX ? chips.slice(0, MAX - 1) : chips;
      if (chips.length > MAX) {
        const rest = chips.slice(MAX - 1);
        const more = el('li', 'fp-logro mas', `+${rest.length} más`);
        more.style.setProperty('--i', String(MAX - 1));
        more.title = rest.map((li) => li.lastChild.textContent).join(' · ');
        shown.push(more);
      }
      const ul = el('ul', 'fp-logros');
      ul.append(...shown);
      box.append(ul);
    }
    const notes = [];
    if (progress.coins && progress.motivoMonedas) notes.push(`Monedas por ${progress.motivoMonedas.toLowerCase()}`);
    else if (progress.valida === false) notes.push('Partida demasiado corta o sin actividad: no da monedas');
    if (progress.topeDiario) notes.push('Has llegado al tope de partidas con monedas de hoy');
    if ((progress.misiones || []).length || (progress.achievements || []).length) notes.push('Recoge tus premios en Progreso');
    if (notes.length) box.append(el('p', 'fp-nota', `${notes.join(' · ')}.`));
    setTimeout(() => {
      contar(nXp, progress.xp || 0, { de: 0, ms: 900, formato: (n) => `+${Math.round(n)}` });
      contar(nCoins, progress.coins || 0, { de: 0, ms: 900, formato: (n) => `+${Math.round(n)}` });
    }, 480);
  }

  /** Cambio de rango (partidas clasificatorias): lo pinta `data.renderRank(caja)`. */
  _renderRank() {
    const box = $('fin-rango');
    box.replaceChildren();
    box.hidden = !this.data.renderRank;
    if (this.data.renderRank) this.data.renderRank(box);
  }

  // --------------------------------------------------------------- gráficas

  /** La gráfica elegida: sus series, cómo se dibuja y sus cifras de cabecera. */
  _chartSpec() {
    const rec = this.data.rec;
    const sum = this.sum || {};
    const pct = (v, max) => `${(v * 100).toLocaleString('es-ES', { maximumFractionDigits: max < 0.1 ? 1 : 0 })} %`;
    const mine = (k, zeroIsGap = false) => rec.samples.map((s) => [s.t, zeroIsGap && !s.me[k] ? null : s.me[k]]);
    const lastOf = (pts) => {
      for (let i = pts.length - 1; i >= 0; i--) if (pts[i][1] != null) return pts[i][1];
      return 0;
    };
    switch (this.metric) {
      case 'tropas': {
        const pts = mine(1);
        return {
          series: [{ me: true, stroke: '#a9d2ff', color: [169, 210, 255], name: 'Tus tropas', points: pts }],
          opts: { format: (v) => fmtTroops(v), fillColor: 'rgba(120, 180, 255, 0.3)', peak: true },
          text: (v) => fmtTroops(v),
          facts: [['Máximo', fmtTroops(sum.peakTroops || 0)], ['Al acabar', fmtTroops(lastOf(pts))]],
        };
      }
      case 'oro': {
        const pts = mine(2);
        let max = 0;
        for (const p of pts) if (p[1] > max) max = p[1];
        return {
          series: [{ me: true, stroke: '#ffd66b', color: [255, 214, 107], name: 'Tu oro', points: pts }],
          opts: { format: (v) => formatNumber(Math.round(v)), fillColor: 'rgba(255, 200, 80, 0.3)', peak: true },
          text: (v) => formatNumber(Math.round(v)),
          facts: [['Ganado en total', formatNumber(Math.round(sum.earned || 0))], ['Máximo en caja', formatNumber(Math.round(max))]],
        };
      }
      case 'puesto': {
        const pts = mine(4, true);
        return {
          series: [{ me: true, stroke: '#b9f2cf', color: [185, 242, 207], name: 'Tu puesto', points: pts }],
          opts: { format: (v) => ordinal(Math.round(v)), invert: true, fill: false, peak: true, peakLabel: 'mejor' },
          text: (v) => ordinal(Math.round(v)),
          facts: [['Mejor puesto', sum.bestRank ? ordinal(sum.bestRank) : '—'], ['Puesto final', this.data.place ? ordinal(this.data.place.place) : '—']],
        };
      }
      default: {
        const series = territorySeries(rec, 6);
        return {
          series,
          legend: true,
          opts: { format: pct, peak: true },
          text: (v) => formatPercent(v),
          facts: [['Máximo', formatPercent(sum.maxShare || 0)], ['Al acabar', formatPercent(sum.share || 0)]],
        };
      }
    }
  }

  showMetric(id) {
    if (this.metric === id) return;
    this.metric = id;
    for (const b of $('fin-metricas').children) b.setAttribute('aria-checked', String(b.dataset.metrica === id));
    rodar($('fin-metricas'));
    this._animateChart();
  }

  /** La gráfica aparece dibujándose de izquierda a derecha. */
  _animateChart() {
    cancelAnimationFrame(this._chartRaf || 0);
    this._hoverT = null;
    $('fin-graf-pista').hidden = true;
    const rec = this.data && this.data.rec;
    if (!rec || $('fin-graficas').hidden) return;
    this.spec = this._chartSpec();
    // Cifras de cabecera y leyenda
    $('fin-graf-cifras').replaceChildren(
      ...this.spec.facts.map(([label, value]) => {
        const li = el('li');
        li.append(el('b', '', value), el('small', '', label));
        return li;
      }),
    );
    const legend = $('fin-leyenda');
    legend.hidden = !this.spec.legend;
    if (this.spec.legend) {
      legend.replaceChildren(
        ...[...this.spec.series].reverse().map((s) => {
          const li = el('li', s.me ? 'yo' : '');
          const dot = el('span', 'fl-color');
          dot.style.background = s.me ? '#ffe9b8' : `rgb(${s.color.join(',')})`;
          li.append(dot, el('span', '', s.me ? `${s.name} (tú)` : s.name));
          return li;
        }),
      );
    }
    if (sinMovimiento()) {
      this._drawChart(1);
      return;
    }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 750);
      this._drawChart(1 - (1 - k) ** 3);
      if (k < 1) this._chartRaf = requestAnimationFrame(step);
    };
    this._chartRaf = requestAnimationFrame(step);
  }

  _drawChart(progress = 1) {
    const rec = this.data && this.data.rec;
    if (!rec || $('fin-graficas').hidden) return;
    this.spec ??= this._chartSpec();
    this.geo = drawChart($('fin-grafica'), this.spec.series, { ...this.spec.opts, progress, hoverT: this._hoverT });
  }

  /** El puntero sobre la gráfica: señala ese instante y enseña sus cifras. */
  _hover(e) {
    const tip = $('fin-graf-pista');
    if (!this.geo || !this.spec || $('fin-graficas').hidden) return;
    if (!e) {
      if (this._hoverT == null) return;
      this._hoverT = null;
      tip.hidden = true;
      this._drawChart(1);
      return;
    }
    cancelAnimationFrame(this._chartRaf || 0);
    const box = $('fin-grafica').getBoundingClientRect();
    const t = this.geo.tAt(e.clientX - box.left);
    // La muestra más cercana a ese instante
    const samples = this.data.rec.samples;
    let k = 0;
    for (let i = 1; i < samples.length; i++) if (Math.abs(samples[i].t - t) < Math.abs(samples[k].t - t)) k = i;
    const at = samples[k].t;
    if (at === this._hoverT && !tip.hidden) return;
    this._hoverT = at;
    this._drawChart(1);
    const rows = [];
    for (const s of this.spec.series) {
      const v = s.points[k] ? s.points[k][1] : null;
      if (v != null) rows.push({ s, v });
    }
    if (!this.spec.opts.invert) rows.sort((a, b) => b.v - a.v);
    tip.replaceChildren(
      el('strong', '', mmss(at)),
      ...rows.map(({ s, v }) => {
        const li = el('span', `fgp-fila${s.me ? ' yo' : ''}`);
        const dot = el('i');
        dot.style.background = s.me ? s.stroke || '#ffe9b8' : `rgb(${s.color.join(',')})`;
        li.append(dot, el('span', '', s.me && this.spec.legend ? 'Tú' : s.name), el('b', '', this.spec.text(v)));
        return li;
      }),
    );
    tip.hidden = false;
    // A la derecha del puntero, o a la izquierda si no cabe
    const x = e.clientX - box.left;
    const w = tip.offsetWidth;
    tip.style.transform = `translate(${Math.round(x + 14 + w > box.width ? Math.max(0, x - w - 14) : x + 14)}px, 10px)`;
  }

  // ------------------------------------------------------- momentos clave

  _renderMoments() {
    const rec = this.data.rec;
    const list = $('fin-lista-momentos');
    if (!rec || !rec.moments.length) {
      list.replaceChildren(el('li', 'momento-vacio', 'Una partida tranquila: no hubo grandes momentos.'));
      return;
    }
    const canJump = rec.snaps.length > 1;
    list.replaceChildren(
      ...rec.moments.map((m, i) => {
        const li = el('li', `momento ${m.tone || ''}`);
        li.style.setProperty('--i', String(Math.min(i, 12)));
        li.append(el('span', 'mo-tiempo', mmss(m.t)), el('span', 'mo-icono', m.icon), el('span', 'mo-texto', m.text));
        if (canJump) {
          li.dataset.t = String(m.t);
          const b = el('button', 'mo-ver');
          b.type = 'button';
          b.title = 'Ver en la repetición';
          b.setAttribute('aria-label', `Ver el minuto ${mmss(m.t)} en la repetición`);
          b.append(icon('ver'));
          li.append(b);
        }
        return li;
      }),
    );
  }

  /** Abre la repetición en el segundo `t` de la partida. */
  jumpTo(t) {
    const rec = this.data && this.data.rec;
    if (!rec || rec.snaps.length < 2) return;
    let k = 0;
    for (let i = 1; i < rec.snaps.length; i++) if (Math.abs(rec.snaps[i].t - t) < Math.abs(rec.snaps[k].t - t)) k = i;
    this.pause();
    this.frame = k;
    this.showTab('repeticion');
  }

  // ------------------------------------------------------------ repetición

  _prepareReplay() {
    const rec = this.data.rec;
    const c = $('fin-repe');
    $('repe-marcas').replaceChildren();
    if (!rec || !rec.snaps.length) return;
    c.width = rec.sw;
    c.height = rec.sh;
    c.style.aspectRatio = `${rec.sw} / ${rec.sh}`;
    $('fin-repeticion').style.setProperty('--ar', (rec.sw / rec.sh).toFixed(4));
    this.palette = rec.palette();
    this.frame = rec.snaps.length - 1;
    $('repe-barra').max = String(rec.snaps.length - 1);
    $('repe-barra').value = String(this.frame);
    // Los momentos clave, marcados sobre la barra
    const total = rec.snaps[rec.snaps.length - 1].t || 1;
    $('repe-marcas').replaceChildren(
      ...rec.moments.slice(0, 40).map((m) => {
        const i = el('i', m.tone || '');
        i.style.left = `${(Math.max(0, Math.min(1, m.t / total)) * 100).toFixed(2)}%`;
        return i;
      }),
    );
  }

  _drawFrame() {
    const rec = this.data && this.data.rec;
    if (!rec || !rec.snaps.length) return;
    const snap = rec.snaps[Math.max(0, Math.min(rec.snaps.length - 1, this.frame))];
    drawSnap($('fin-repe').getContext('2d'), rec, snap, this.palette, this.data.human.id);
    const total = rec.snaps[rec.snaps.length - 1].t;
    $('repe-tiempo').textContent = `${mmss(snap.t)} / ${mmss(total)}`;
    $('repe-barra').value = String(this.frame);
    $('repe-barra').style.setProperty('--p', `${rec.snaps.length > 1 ? (this.frame / (rec.snaps.length - 1)) * 100 : 100}%`);
    // Tu territorio y tu puesto en ese instante
    let k = 0;
    for (let i = 1; i < rec.samples.length; i++) if (Math.abs(rec.samples[i].t - snap.t) < Math.abs(rec.samples[k].t - snap.t)) k = i;
    const s = rec.samples[k];
    $('repe-dato').textContent = s && s.me[3] > 0 ? `Tú: ${formatPercent(s.me[0])}${s.me[4] ? ` · ${ordinal(s.me[4])}` : ''}` : s ? 'Tú: eliminado' : '';
  }

  play() {
    const rec = this.data && this.data.rec;
    if (!rec || rec.snaps.length < 2) return;
    if (this.frame >= rec.snaps.length - 1) this.frame = 0;
    this.playing = true;
    $('repe-play').textContent = '❚❚';
    $('repe-play').setAttribute('aria-label', 'Pausa');
    let last = performance.now();
    let acc = 0;
    const step = (now) => {
      if (!this.playing) return;
      acc += ((now - last) / 1000) * FPS * this.speed;
      last = now;
      if (acc >= 1) {
        this.frame = Math.min(rec.snaps.length - 1, this.frame + Math.floor(acc));
        acc %= 1;
        this._drawFrame();
        if (this.frame >= rec.snaps.length - 1) {
          this.pause();
          return;
        }
      }
      this._raf = requestAnimationFrame(step);
    };
    this._drawFrame();
    this._raf = requestAnimationFrame(step);
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this._raf || 0);
    const b = $('repe-play');
    if (b) {
      b.textContent = '▶';
      b.setAttribute('aria-label', 'Reproducir');
    }
  }

  // ------------------------------------------------------------- efectos

  /** Victoria: papelillos dorados que caen sobre la tarjeta (unos segundos). */
  _confetti() {
    if (sinMovimiento()) return;
    const c = $('fin-fx');
    const card = $('fin-tarjeta');
    const start = () => {
      const w = card.clientWidth;
      const h = card.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const ctx = c.getContext('2d');
      const mine = this.data.human && this.data.human.color ? `rgb(${this.data.human.color.join(',')})` : '#ffffff';
      const cols = ['#ffe3a1', '#f2b33d', '#fff6dd', '#ffb45c', '#ffffff', mine];
      const n = Math.max(40, Math.min(130, Math.round(w / 7)));
      const parts = [];
      for (let i = 0; i < n; i++) {
        parts.push({
          x: w * (0.08 + Math.random() * 0.84),
          y: -10 - Math.random() * h * 0.5,
          vx: (Math.random() - 0.5) * 60,
          vy: 90 + Math.random() * 170,
          a: Math.random() * TAU,
          va: (Math.random() - 0.5) * 9,
          f: Math.random() * TAU,
          vf: 3 + Math.random() * 6,
          s: 4 + Math.random() * 5,
          c: cols[i % cols.length],
          sway: 20 + Math.random() * 40,
        });
      }
      const t0 = performance.now();
      let last = t0;
      const LIFE = 4200;
      const step = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const age = now - t0;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        if (age > LIFE) {
          this._fxRaf = 0;
          return;
        }
        ctx.globalAlpha = Math.min(1, (LIFE - age) / 900);
        for (const p of parts) {
          p.y += p.vy * dt;
          p.x += (p.vx + Math.sin(age / 400 + p.f) * p.sway) * dt;
          p.a += p.va * dt;
          p.f += p.vf * dt;
          if (p.y < -12 || p.y > h + 12) continue;
          const c2 = Math.cos(p.a);
          const s2 = Math.sin(p.a);
          const flip = Math.cos(p.f);
          ctx.setTransform(dpr * c2, dpr * s2, -dpr * s2 * flip, dpr * c2 * flip, dpr * p.x, dpr * p.y);
          ctx.fillStyle = p.c;
          ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        }
        ctx.globalAlpha = 1;
        this._fxRaf = requestAnimationFrame(step);
      };
      this._fxRaf = requestAnimationFrame(step);
    };
    // Cuando la tarjeta ya está colocada
    this._fxT = setTimeout(start, 380);
  }

  _stopFx() {
    clearTimeout(this._fxT);
    cancelAnimationFrame(this._fxRaf || 0);
    this._fxRaf = 0;
    const c = $('fin-fx');
    if (c && c.width) c.getContext('2d').clearRect(0, 0, c.width, c.height);
  }
}

/** Abre el diálogo de fin (con su entrada en dos tiempos) y la pantalla. */
export function abrirFin(pantalla, data) {
  pantalla.show(data);
  abrirDialogo($('fin'), { ms: 450, tarjeta: false, foco: '#fin-nueva', sinFondo: true, alCerrar: () => pantalla.hide() });
  const card = $('fin').querySelector('.tarjeta');
  if (card && card.animate && !sinMovimiento()) {
    card.animate(
      [{ opacity: 0, transform: 'translateY(22px) scale(0.95)' }, { opacity: 1, transform: 'none' }],
      { duration: 460, delay: 120, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' },
    );
  }
}
