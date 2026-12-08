// Pantalla del parte de guerra (regla `breaks`, doc-2.17) y aviso del alto el
// fuego. Cada 5 minutos de partida la simulación llega a una marca y espera
// 30 s de reloj (ver BreakHold en parte.js): mientras tanto la cámara se aleja
// hasta ver el mundo entero y se enseñan la clasificación, los vecinos más
// peligrosos y tu situación. Al cerrarse empieza el alto el fuego (30 s de
// partida sin ataques), con su aviso arriba.
//
// Aquí solo hay pantalla: los datos salen de parte.js (que solo lee la
// partida) y nada de esto toca la simulación.
import { rgbToCss } from './colors.js';
import { CONFIG } from './config.js';
import { formatNumber, formatPercent, formatTime, fmtTroops } from './format.js';
import { flagCss, hasFlag } from './icons.js';
import { REPORT_TOP, REPORT_TOP_NARROW, REPORT_TOP_TALL, buildReport, deltaText, incomeText } from './parte.js';

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
/** Perímetro del anillo de la cuenta atrás (r = 19). */
const RING = 2 * Math.PI * 19;
const LEVELS = { alta: 'Alta', media: 'Media', baja: 'Baja' };
/** La frase del parte, según cómo vayas: icono y título. */
const VERDICTS = { bien: { icon: '✓', title: 'Vas bien' }, ojo: { icon: '!', title: 'Atento' }, mal: { icon: '✕', title: 'Peligro' } };
/** Una flecha para cada rumbo de `compass` (frentes.js). */
const ARROWS = { 'al norte': '↑', 'al noreste': '↗', 'al este': '→', 'al sureste': '↘', 'al sur': '↓', 'al suroeste': '↙', 'al oeste': '←', 'al noroeste': '↖' };
/** Puntos de la gráfica de tu territorio (como mucho). */
const TREND_POINTS = 60;
/** Lo que tarda la cámara en alejarse y en volver. */
const FLY_OUT_MS = 1100;
const FLY_BACK_MS = 900;
/** Lo que dura la salida de las tarjetas. */
const EXIT_MS = 380;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}

/** La bandera de una nación o, si no tiene, su color. */
function mark(p, w = 20) {
  const s = el('span', 'pdg-band');
  if (hasFlag(p.flag)) s.style.cssText = flagCss(p.flag, w);
  else {
    s.classList.add('color');
    s.style.background = rgbToCss(p.color);
  }
  return s;
}

const easeOut = (k) => 1 - (1 - k) ** 3;

export class WarReport {
  /**
   * @param camera   cámara del mapa
   * @param sound    mesa de sonido (play)
   * @param input    entrada del mapa (se bloquea mientras se ve el parte)
   * @param renderer función que devuelve el dibujo de la partida (para saber dónde está cada nación)
   */
  constructor({ camera, sound, input, renderer }) {
    this.camera = camera;
    this.sound = sound;
    this.input = input;
    this.getRenderer = renderer;
    this.root = $('parte');
    this.banner = $('tregua');
    this.edge = $('tregua-borde');
    this._open = false;
    this._prev = null; // { game, snapshot }: el parte anterior de esta partida
    this._marks = [];
    this._lines = [];
    this._rolls = [];
    this._names = new Map(); // id → «2.º Australia», para la marca de la fila señalada
    this._focusLi = null;
    this._focusMark = null;
    this._trend = null;
    this._cam = null;
    this._sec = -1;
    this._exit = 0;
    this._truce = 0; // turnos de alto el fuego que quedaban la última vez
    this._truceEnd = 0;
    this._onResize = () => {
      if (this._open) this._frameWorld(300);
    };
    $('pdg-seguir')?.addEventListener('click', () => this._skip?.());
    // Intro también sigue (en solitario; en línea el parón es de todos)
    this._onKey = (e) => {
      if (!this._open || !this._skip || e.repeat || e.key !== 'Enter') return;
      e.preventDefault();
      this._skip();
    };
    // Pasar por una fila (o tocarla) señala esa nación en el mapa
    for (const id of ['pdg-clasi', 'pdg-amenazas']) {
      const list = $(id);
      if (!list) continue;
      list.addEventListener('pointerover', (e) => {
        if (e.pointerType === 'mouse') this._focusRow(e.target.closest?.('li[data-id]') || null);
      });
      list.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse') this._focusRow(null);
      });
      list.addEventListener('click', (e) => {
        if (e.pointerType === 'mouse') return;
        const li = e.target.closest?.('li[data-id]') || null;
        this._focusRow(li === this._focusLi ? null : li);
      });
    }
  }

  get isOpen() {
    return this._open;
  }

  /**
   * Abre el parte de la marca en la que está la partida. `leftMs`: lo que
   * queda de parón; `onSkip`: si se puede seguir ya (en solitario), qué hacer;
   * `rec`: el grabador del informe final (de ahí sale la gráfica de tu territorio).
   */
  open(game, human, { leftMs = CONFIG.breakHoldMs, onSkip = null, rec = null } = {}) {
    if (this._open || !this.root) return;
    const prev = this._prev && this._prev.game === game && this._prev.n < game.breakCount() ? this._prev.snapshot : null;
    // En el móvil, las cuatro primeras y tú (la clasificación va a media pantalla); en pantallas grandes, las ocho primeras
    const w = window.innerWidth;
    const h = window.innerHeight;
    const top = w <= 619 || h <= 560 ? REPORT_TOP_NARROW : w > 960 && h >= 820 ? REPORT_TOP_TALL : REPORT_TOP;
    // Tu territorio a lo largo de la partida: [segundo, parte del mundo], con pocos puntos
    const samples = rec && rec.game === game && rec.human === human ? rec.samples : null;
    this._trend = null;
    if (samples) {
      // (desde que tienes tierra: mientras se elige dónde nacer no hay nada que pintar)
      let from = 0;
      while (from < samples.length && !(samples[from].me[0] > 0)) from++;
      const n = samples.length - from;
      if (n >= 4) {
        const step = Math.max(1, Math.ceil(n / TREND_POINTS));
        this._trend = [];
        for (let i = from; i < samples.length; i += step) this._trend.push([samples[i].t, samples[i].me[0]]);
        const last = samples[samples.length - 1];
        if (this._trend[this._trend.length - 1][0] !== last.t) this._trend.push([last.t, last.me[0]]);
      }
    }
    const data = buildReport(game, human, prev, { top });
    if (game.map) this.root.style.setProperty('--pdg-aspecto', (game.map.height / game.map.width).toFixed(3));
    this._prev = { game, n: data.n, snapshot: data.snapshot };
    this._open = true;
    this._game = game;
    this._human = human;
    this._skip = onSkip;
    this._sec = -1;
    this._total = Math.max(CONFIG.breakHoldMs, leftMs);
    clearTimeout(this._exit);
    this._render(data);
    const root = this.root;
    root.hidden = false;
    root.classList.remove('sale');
    // (reinicia las animaciones de entrada aunque el anterior acabara hace nada)
    root.classList.remove('entra');
    void root.offsetWidth;
    root.classList.add('entra');
    document.body.classList.add('en-parte');
    this.input.locked = true;
    const r = this.getRenderer();
    if (r) r.reportView = true;
    this.input.reset?.();
    // La cámara se aleja hasta ver el mundo en el hueco del centro; se guarda dónde estaba
    const cam = this.camera;
    this._cam = { cx: cam.x + cam.viewW / cam.zoom / 2, cy: cam.y + cam.viewH / cam.zoom / 2, zoom: cam.zoom, minZoom: cam.minZoom, touched: cam.touched };
    this._frameWorld(document.body.classList.contains('sin-animaciones') ? 1 : FLY_OUT_MS);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKey);
    this.sound.play('parte', 1, 0);
    this.tick(performance.now(), leftMs);
  }

  /** La cámara encuadra el mapa entero en el hueco del parte (`#pdg-mundo`). */
  _frameWorld(ms) {
    const cam = this.camera;
    const r = $('pdg-mundo').getBoundingClientRect();
    if (r.width < 40 || r.height < 40 || !(cam.mapW > 1)) return;
    const zoom = Math.min(r.width / cam.mapW, r.height / cam.mapH) * 0.97;
    // (más lejos de lo que deja el zoom a mano: solo mientras dura el parte)
    cam.minZoom = Math.min(this._cam.minZoom, zoom);
    const wx = cam.mapW / 2 + (cam.viewW / 2 - (r.left + r.width / 2)) / zoom;
    const wy = cam.mapH / 2 + (cam.viewH / 2 - (r.top + r.height / 2)) / zoom;
    cam.flyTo(wx, wy, zoom, ms);
    // Las esquinas de visor enmarcan el mapa (que no llena el hueco si es más apaisado o más alto)
    const mw = cam.mapW * zoom;
    const mh = cam.mapH * zoom;
    const visor = $('pdg-visor');
    visor.style.left = `${(r.left + (r.width - mw) / 2 - 5).toFixed(0)}px`;
    visor.style.top = `${(r.top + (r.height - mh) / 2 - 5).toFixed(0)}px`;
    visor.style.width = `${(mw + 10).toFixed(0)}px`;
    visor.style.height = `${(mh + 10).toFixed(0)}px`;
    // El velo deja un claro sobre el mundo
    const s = this.root.style;
    s.setProperty('--mx', `${(r.left + r.width / 2).toFixed(0)}px`);
    s.setProperty('--my', `${(r.top + r.height / 2).toFixed(0)}px`);
    s.setProperty('--mw', `${(Math.max(r.width, cam.mapW * zoom) * 0.62).toFixed(0)}px`);
    s.setProperty('--mh', `${(Math.max(r.height, cam.mapH * zoom) * 0.74).toFixed(0)}px`);
  }

  _render(data) {
    const { ranking, threats, situation, goal } = data;
    $('pdg-sobre').textContent = `Parte n.º ${data.n} · ${formatTime(data.secs)} de partida`;
    const sub = [`Quedan ${ranking.alive} de ${ranking.of} naciones`];
    if (data.fallen) sub.push(`${data.fallen === 1 ? 'ha caído 1' : `han caído ${data.fallen}`} desde el último parte`);
    if (goal && goal.timeLeft) sub.push(`quedan ${formatTime(goal.timeLeft)}`);
    $('pdg-sub').textContent = sub.join(' · ');
    $('pdg-quedan').textContent = `${ranking.alive}/${ranking.of}`;
    $('pdg-quedan-l').textContent = `${ranking.alive} de ${ranking.of} en pie`;
    this._rolls = [];
    this._names = new Map();
    this._focusRow(null);
    const alive = situation.alive;

    // ---- la frase del parte
    const verdict = alive
      ? situation.verdict
      : { kind: 'mal', text: this._human ? 'Tu nación ha caído: sigues la partida como espectador' : 'Sigues la partida como espectador' };
    const v = VERDICTS[verdict.kind] || VERDICTS.ojo;
    $('pdg-veredicto').className = `pdg-veredicto ${verdict.kind}`;
    $('pdg-v-ico').textContent = v.icon;
    $('pdg-v-tit').textContent = alive ? v.title : 'Eliminado';
    $('pdg-v-txt').textContent = verdict.text;

    // ---- clasificación
    const list = $('pdg-clasi');
    list.textContent = '';
    const lead = Math.max(1e-9, ranking.rows.length ? ranking.rows[0].share : 1);
    ranking.rows.forEach((r, i) => {
      if (ranking.cut && r.me && i === ranking.rows.length - 1) list.append(el('li', 'pdg-salto', '···'));
      const li = el('li', r.me ? 'yo' : r.ally ? 'aliado' : '');
      li.dataset.id = r.id;
      li.style.setProperty('--i', i);
      this._names.set(r.id, `${r.place}.º ${r.name}`);
      li.append(el('span', 'pdg-pos', String(r.place)), mark(r));
      const nom = el('span', 'pdg-nom');
      nom.append(el('span', 'pdg-nom-txt', r.name));
      if (r.me) nom.append(el('em', 'pdg-tu', 'Tú'));
      else if (r.ally) nom.append(el('em', 'pdg-ali', 'Aliado'));
      else if (r.neighbor) {
        // (el mismo número y color que lleva en «Vecinos más peligrosos» y en el mapa)
        const vec = el('em', `pdg-vec ${r.neighbor.prey ? 'presa' : r.neighbor.level}`, String(r.neighbor.n));
        vec.title = 'Hace frontera contigo: mira «Vecinos más peligrosos»';
        nom.append(vec);
      }
      li.append(nom);
      const d = el('span', `pdg-delta ${r.delta > 0 ? 'sube' : r.delta < 0 ? 'baja' : ''}`, deltaText(r.delta));
      if (r.delta) d.title = r.delta > 0 ? `Ha subido ${r.delta} desde el último parte` : `Ha bajado ${-r.delta} desde el último parte`;
      li.append(d);
      const pct = el('span', 'pdg-pct');
      this._roll(pct, r.share, formatPercent, 250 + i * 45);
      li.append(pct, el('span', 'pdg-tro', fmtTroops(r.troops)));
      const bar = el('span', 'pdg-barra');
      const fill = el('i');
      fill.style.width = `${Math.max(2, Math.round((r.share / lead) * 100))}%`;
      if (!hasFlag(r.flag) || r.me) fill.style.background = r.me ? '' : rgbToCss(r.color);
      bar.append(fill);
      li.append(bar);
      list.append(li);
    });

    // ---- a qué se juega (dentro de la clasificación; en el móvil, en una tira aparte)
    for (const box of [$('pdg-meta'), $('pdg-meta-tira')]) {
      if (!box) continue;
      box.hidden = !goal;
      if (!goal) continue;
      box.querySelector('.pdg-meta-obj').textContent = goal.title;
      box.querySelector('.pdg-meta-barra i').style.width = `${Math.max(1.5, goal.fill * 100).toFixed(1)}%`;
      const yo = box.querySelector('.pdg-meta-barra u');
      yo.hidden = goal.mine === null;
      if (goal.mine !== null) yo.style.left = `${(goal.mine * 100).toFixed(1)}%`;
      const txt = box.querySelector('.pdg-meta-txt');
      txt.textContent = '';
      txt.append(el('span', 'lid', goal.text));
      if (goal.mineText) txt.append(' · ', el('span', 'yo', `tú: ${goal.mineText}`));
      box.title = `Para ganar: ${goal.title.charAt(0).toLowerCase()}${goal.title.slice(1)}`;
    }

    // ---- vecinos peligrosos
    const tl = $('pdg-amenazas');
    tl.textContent = '';
    $('pdg-tarjeta-amenazas').hidden = !alive;
    if (alive && !threats.length) tl.append(el('li', 'pdg-vacio', 'Sin vecinos peligrosos a la vista: nadie te amenaza de cerca'));
    threats.forEach((t, i) => {
      const kind = t.prey ? 'presa' : t.level;
      const li = el('li', `pdg-amenaza ${kind}`);
      li.dataset.id = t.id;
      li.style.setProperty('--i', i);
      this._names.set(t.id, `${t.place}.º ${t.name}`);
      li.append(el('span', 'pdg-num', String(i + 1)), mark(t, 24));
      const txt = el('span', 'pdg-am-txt');
      txt.append(el('b', 'pdg-am-nom', t.name), el('span', 'pdg-am-por', t.why));
      li.append(txt);
      const nivel = el('span', 'pdg-nivel', t.prey ? 'Presa' : LEVELS[t.level]);
      nivel.title = t.prey ? 'Más débil que tú y sin pacto: una presa' : `Amenaza ${LEVELS[t.level].toLowerCase()}`;
      li.append(nivel);
      // Tus tropas frente a las suyas, con sus cifras
      const vs = el('span', 'pdg-vs');
      const mine = el('span', 'pdg-vs-tu');
      mine.append(el('small', '', 'Tú'), fmtTroops(situation.troops));
      const bal = el('span', 'pdg-balanza');
      const theirs = el('i', 'el');
      theirs.style.width = `${Math.round(Math.max(0.06, Math.min(0.94, t.ratio / (1 + t.ratio))) * 100)}%`;
      bal.append(el('i', 'tu'), theirs);
      vs.append(mine, bal, el('span', 'pdg-vs-el', fmtTroops(t.troops)));
      vs.title = `Tus tropas (${fmtTroops(situation.troops)}) frente a las suyas (${fmtTroops(t.troops)})`;
      li.append(vs);
      // Lo demás, en etiquetas: su puesto, por dónde queda, cuánta frontera y si es de fiar
      const tags = el('span', 'pdg-etqs');
      tags.append(el('em', '', `${t.place}.º del mundo`));
      if (t.dir) tags.append(el('em', '', `${ARROWS[t.dir] || ''} ${t.dir}`.trim()));
      if (t.border) tags.append(el('em', '', `↔ ${formatNumber(t.border)} de frontera`));
      else if (t.attacking) tags.append(el('em', '', '⛵ viene por mar'));
      if ((t.attacking || t.pact) && t.ratio >= 1.05) tags.append(el('em', '', `×${t.ratio.toFixed(1)} tus tropas`));
      if (t.traitor) tags.append(el('em', 'mal', '🗡 traidor'));
      li.append(tags);
      tl.append(li);
    });

    // ---- tu situación
    const box = $('pdg-datos');
    box.textContent = '';
    this._drawTrend(alive ? this._trend : null);
    if (alive) {
      const s = situation;
      /** Una casilla: nombre, cifra (texto, o función que la pinta), lo que ha cambiado y una línea de contexto. */
      const tile = (label, value, extra, { cls = '', trend = '', up = null } = {}) => {
        const d = el('div', `pdg-dato ${cls}`);
        d.append(el('span', 'pdg-dato-nom', label));
        const val = el('b', 'pdg-dato-val');
        const num = el('span', 'pdg-dato-num');
        if (typeof value === 'function') value(num);
        else num.textContent = value;
        val.append(num);
        if (trend) val.append(el('em', `pdg-dato-tend ${up ? 'sube' : 'baja'}`, trend));
        d.append(val);
        if (extra) d.append(extra);
        box.append(d);
        return d;
      };
      const note = (text, good) => el('small', `pdg-dato-extra ${good === true ? 'bien' : good === false ? 'mal' : ''}`, text);
      tile('Puesto', `${s.place}.º`, note(`de ${s.of}`), { trend: deltaText(s.placeDelta), up: s.placeDelta > 0 });
      const pts = s.shareDelta * 100;
      const casillas = note(`${formatNumber(s.tiles)} `);
      casillas.append(el('span', 'pdg-largo', 'casillas'), el('span', 'pdg-corto', 'cas.'));
      tile('Territorio', (n) => this._roll(n, s.share, formatPercent, 300), casillas, {
        trend: Math.abs(pts) >= 0.05 ? `${pts > 0 ? '▲' : '▼'}${Math.abs(pts).toFixed(1)}` : '',
        up: pts > 0,
      });
      const full = s.troopsFill >= 0.9;
      const tropas = tile('Tropas', (n) => this._roll(n, s.troops, fmtTroops, 350), note(full ? 'al máximo' : `de ${fmtTroops(s.maxTroops)}`), { cls: full ? 'lleno' : '' });
      const fill = el('i');
      fill.style.width = `${Math.round(s.troopsFill * 100)}%`;
      const bar = el('span', 'pdg-dato-barra');
      bar.append(fill);
      tropas.append(bar);
      tile('Oro', (n) => this._roll(n, s.gold, formatNumber, 400), note(incomeText(s.incomePerMin), true));
      // En pantallas estrechas la casilla mide 60 px: sin el punto de en medio y con el texto corto
      const frentes = note('', s.attacksIn ? false : null);
      if (s.attacksIn) frentes.append(el('span', 'pdg-largo', 'te atacan '), el('span', 'pdg-corto', '−'), fmtTroops(s.incomingTroops));
      else frentes.append(el('span', 'pdg-largo', 'nadie te ataca'), el('span', 'pdg-corto', 'en calma'));
      const fr = tile('Frentes', (n) => n.append(`⚔ ${s.attacksOut}`, el('i', 'pdg-sep', ' · '), `🛡 ${s.attacksIn}`), frentes, { cls: s.attacksIn ? 'alerta' : '' });
      fr.title = `Atacas en ${s.attacksOut} ${s.attacksOut === 1 ? 'frente' : 'frentes'} y te atacan en ${s.attacksIn}`;
      tile('Aliados', String(s.allies), note(s.allies ? s.allyNames.join(', ') : 'vas por libre', s.allies ? true : null));
      tile('Edificios', String(s.buildings), note(s.buildingsText || 'aún ninguno'), { cls: 'pdg-extra' });
      tile('Conquistas', String(s.kills), note(s.kills === 1 ? 'nación eliminada' : s.kills ? 'naciones eliminadas' : 'aún ninguna'), { cls: 'pdg-extra' });
    }

    // ---- sobre el mapa: tú, las amenazas, el podio y tus aliados
    this._buildMarks(data);
    const skip = $('pdg-seguir');
    skip.hidden = !this._skip;
    $('pdg-espera').hidden = !!this._skip;
  }

  /** La gráfica de tu territorio a lo largo de la partida (del grabador del informe final). */
  _drawTrend(points) {
    const box = $('pdg-tend');
    const svg = $('pdg-tend-svg');
    if (!box || !svg) return;
    // (se conserva el degradado del relleno, que va en <defs>)
    for (const n of [...svg.children]) if (n.tagName.toLowerCase() !== 'defs') n.remove();
    box.hidden = !points || points.length < 4;
    if (box.hidden) return;
    const W = 120;
    const H = 26;
    const t0 = points[0][0];
    const span = Math.max(1, points[points.length - 1][0] - t0);
    // De lo mínimo a lo máximo que has tenido (con un margen: sin cambios, una línea recta y no ruido)
    let max = 0;
    let min = Infinity;
    for (const [, v] of points) {
      if (v > max) max = v;
      if (v < min) min = v;
    }
    const range = Math.max(1e-6, max - min, max * 0.3);
    const base = Math.max(0, max - range);
    const xy = points.map(([t, v]) => [((t - t0) / span) * (W - 4) + 2, H - 3 - (Math.max(0, v - base) / range) * (H - 7)]);
    const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const area = document.createElementNS(SVG, 'path');
    area.setAttribute('class', 'area');
    area.setAttribute('d', `${line} L${xy[xy.length - 1][0].toFixed(1)} ${H} L${xy[0][0].toFixed(1)} ${H} Z`);
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('class', 'linea');
    path.setAttribute('pathLength', '1');
    path.setAttribute('d', line);
    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('cx', xy[xy.length - 1][0].toFixed(1));
    dot.setAttribute('cy', xy[xy.length - 1][1].toFixed(1));
    dot.setAttribute('r', '2.6');
    svg.append(area, path, dot);
  }

  _buildMarks(data) {
    const box = $('pdg-marcas');
    const svg = $('pdg-lineas');
    box.textContent = '';
    svg.textContent = '';
    this._marks = [];
    this._lines = [];
    // (las amenazas llevan solo su número, el de la lista: a esta escala los vecinos quedan pegados y los nombres se pisaban)
    const add = (id, cls, badge, text, order) => {
      const m = el('div', `pdg-marca ${cls}`);
      m.style.setProperty('--i', order);
      m.append(el('span', 'pdg-anillo', text ? null : badge));
      if (text) {
        const chip = el('span', 'pdg-chip');
        if (badge) chip.append(el('b', '', badge));
        chip.append(el('span', '', text));
        m.append(chip);
      }
      box.append(m);
      const rec = { id, el: m, sx: 0, sy: 0, on: false };
      this._marks.push(rec);
      return rec;
    };
    const me = this._human && data.situation.alive ? this._human : null;
    const shown = new Set();
    let mine = null;
    if (me) {
      mine = add(me.id, 'yo', `${data.situation.place}.º`, 'Tú', 0);
      shown.add(me.id);
    }
    data.threats.forEach((t, i) => {
      const kind = t.prey ? 'presa' : t.level;
      const rec = add(t.id, `amenaza ${kind}`, String(i + 1), '', i + 1);
      shown.add(t.id);
      if (mine) {
        const line = document.createElementNS(SVG, 'line');
        line.setAttribute('class', `pdg-linea ${kind}`);
        line.style.setProperty('--i', i + 1);
        svg.append(line);
        this._lines.push({ line, from: mine, to: rec });
      }
    });
    // El podio: quien va en cabeza, con su nombre; el 2.º y el 3.º, solo el puesto (en verde si es tu aliado)
    let leaderShown = false;
    let allies = 0;
    data.ranking.rows.slice(0, 3).forEach((r, i) => {
      if (shown.has(r.id) || r.place > 3) return;
      if (r.ally) allies++;
      if (i === 0) {
        add(r.id, `lider ${r.ally ? 'amigo' : ''}`, '1.º', r.name, 4);
        leaderShown = true;
      } else add(r.id, `podio ${r.ally ? 'amigo' : ''}`, `${r.place}.º`, '', 4 + i);
      shown.add(r.id);
    });
    // Tus aliados (hasta cuatro)
    if (me) {
      for (const id of me.allies) {
        if (allies >= 4 || shown.has(id) || !this._game.players[id]?.alive) continue;
        add(id, 'aliado', '', '', 7 + allies);
        shown.add(id);
        allies++;
      }
    }
    // La nación que se señala al pasar por una fila (o tocarla)
    this._focusMark = add(0, 'foco', '', ' ', 0);
    this._focusMark.el.hidden = true;
    // La leyenda, solo con lo que hay en el mapa
    const first = data.threats[0];
    const vec = $('pdg-ley-vec');
    vec.hidden = !first;
    if (first) vec.className = `vec ${first.prey ? 'presa' : first.level}`;
    $('pdg-ley-lid').hidden = !leaderShown;
    $('pdg-ley-ali').hidden = !allies;
    $('pdg-leyenda').hidden = !me && !leaderShown;
  }

  /** Señala en el mapa la nación de una fila (de la clasificación o de los vecinos); `null`: ninguna. */
  _focusRow(li) {
    if (this._focusLi === li) return;
    this._focusLi?.classList.remove('foco');
    this._focusLi = li || null;
    const m = this._focusMark;
    if (!li) {
      if (m) {
        m.id = 0;
        m.on = false;
        m.el.hidden = true;
      }
      return;
    }
    li.classList.add('foco');
    if (!m) return;
    const id = Number(li.dataset.id);
    m.id = id;
    m.sx = m.sy = -1e9;
    const own = this._marks.some((x) => x !== m && x.id === id && (x.el.classList.contains('yo') || x.el.classList.contains('lider')));
    m.el.classList.toggle('sin-nombre', own);
    m.el.querySelector('.pdg-chip span').textContent = this._names?.get(id) || '';
  }

  /** Coloca las marcas sobre las naciones (la cámara se mueve al abrir y al cerrar). */
  _place() {
    const cam = this.camera;
    const labels = this.getRenderer()?.labelById;
    const map = this._game?.map;
    for (const m of this._marks) {
      let wx = null;
      let wy = null;
      const L = labels?.get(m.id);
      if (L) {
        wx = L.x;
        wy = L.y;
      } else {
        // (aún sin nombre dibujado: su ayuntamiento, o donde empezó)
        const p = this._game?.players[m.id];
        const t = p ? (p.capital && p.capital.tile >= 0 ? p.capital.tile : p.spawnTile) : -1;
        if (map && t >= 0) {
          wx = map.x(t) + 0.5;
          wy = map.y(t) + 0.5;
        }
      }
      const on = wx !== null;
      if (on !== m.on) {
        m.on = on;
        m.el.hidden = !on;
      }
      if (!on) continue;
      const [sx, sy] = cam.worldToScreen(wx, wy);
      if (Math.abs(sx - m.sx) > 0.25 || Math.abs(sy - m.sy) > 0.25) {
        m.sx = sx;
        m.sy = sy;
        m.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      }
    }
    for (const l of this._lines) {
      const on = l.from.on && l.to.on;
      l.line.style.display = on ? '' : 'none';
      if (!on) continue;
      // De borde a borde de los anillos, no de centro a centro
      const dx = l.to.sx - l.from.sx;
      const dy = l.to.sy - l.from.sy;
      const d = Math.hypot(dx, dy) || 1;
      const pad = Math.min(16, d / 3);
      l.line.setAttribute('x1', (l.from.sx + (dx / d) * pad).toFixed(1));
      l.line.setAttribute('y1', (l.from.sy + (dy / d) * pad).toFixed(1));
      l.line.setAttribute('x2', (l.to.sx - (dx / d) * pad).toFixed(1));
      l.line.setAttribute('y2', (l.to.sy - (dy / d) * pad).toFixed(1));
    }
  }

  /** Una cifra que sube hasta su valor al entrar. */
  _roll(node, to, fmt, delay = 0, ms = 650) {
    if (document.body.classList.contains('sin-animaciones')) {
      node.textContent = fmt(to);
      return;
    }
    node.textContent = fmt(0);
    this._rolls.push({ node, to, fmt, t0: performance.now() + delay, ms });
  }

  /** Cada fotograma con el parte abierto: cuenta atrás, cifras y marcas. */
  tick(now, leftMs) {
    if (!this._open) return;
    const sec = Math.max(0, Math.ceil(leftMs / 1000));
    if (sec !== this._sec) {
      const first = this._sec < 0;
      this._sec = sec;
      $('pdg-seg').textContent = String(sec);
      $('pdg-espera').textContent = sec > 0 ? `La partida sigue en ${sec} s` : 'Esperando al anfitrión…';
      const reloj = $('pdg-reloj');
      reloj.classList.toggle('acaba', sec <= 5);
      // Últimos 3 s: un «tic» por segundo
      if (!first && sec >= 1 && sec <= 3) this.sound.play('tick', sec === 1 ? 0.9 : 0.65, 0);
    }
    $('pdg-arco').style.strokeDashoffset = (RING * (1 - Math.max(0, Math.min(1, leftMs / this._total)))).toFixed(1);
    if (this._rolls.length) {
      let live = 0;
      for (const r of this._rolls) {
        if (r.done) continue;
        const k = Math.max(0, Math.min(1, (now - r.t0) / r.ms));
        r.node.textContent = r.fmt(r.to * easeOut(k));
        if (k >= 1) r.done = true;
        else live++;
      }
      if (!live) this._rolls = [];
    }
    this._place();
  }

  /** Cierra el parte: las tarjetas se van y la cámara vuelve a donde estaba. */
  close({ instant = false } = {}) {
    if (!this._open) return;
    this._open = false;
    this._skip = null;
    this._focusRow(null);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKey);
    document.body.classList.remove('en-parte');
    this.input.locked = false;
    const r = this.getRenderer();
    if (r) r.reportView = false;
    const cam = this.camera;
    const c = this._cam;
    this._cam = null;
    if (c) {
      cam.minZoom = c.minZoom;
      if (instant) {
        cam.zoom = c.zoom;
        cam.centerOn(c.cx, c.cy);
      } else cam.flyTo(c.cx, c.cy, c.zoom, document.body.classList.contains('sin-animaciones') ? 1 : FLY_BACK_MS);
      cam.touched = c.touched;
    }
    const root = this.root;
    root.classList.remove('entra');
    clearTimeout(this._exit);
    if (instant || document.body.classList.contains('sin-animaciones')) root.hidden = true;
    else {
      root.classList.add('sale');
      this.sound.play('cerrar', 0.7, 0);
      this._exit = setTimeout(() => {
        root.hidden = true;
        root.classList.remove('sale');
      }, EXIT_MS);
    }
  }

  /**
   * Aviso del alto el fuego. `left`: turnos que le quedan (0 = no hay). Se
   * llama a menudo: cuando empieza baja el aviso, mientras dura cuenta los
   * segundos, y al acabar avisa de que vuelve la guerra.
   */
  truce(left, now = performance.now()) {
    const banner = this.banner;
    if (!banner) return;
    const was = this._truce;
    this._truce = left;
    if (left > 0) {
      if (!(was > 0)) {
        clearTimeout(this._truceEnd);
        banner.hidden = false;
        banner.classList.remove('fin', 'sale');
        banner.classList.remove('entra');
        void banner.offsetWidth;
        banner.classList.add('entra');
        $('tg-titulo').textContent = 'Alto el fuego';
        $('tg-sub').textContent = 'Nadie puede atacar: construye, mejora y pacta';
        $('tg-ico').textContent = '🕊';
        if (this.edge) {
          this.edge.hidden = false;
          this.edge.classList.remove('sale');
        }
        document.body.classList.add('alto-el-fuego');
        this.sound.play('tregua', 1, 0);
      }
      const sec = Math.ceil(left / 10);
      if (sec !== this._truceSec) {
        this._truceSec = sec;
        $('tg-seg').textContent = String(sec);
      }
      $('tg-barra').style.transform = `scaleX(${Math.max(0, Math.min(1, left / CONFIG.breakTruce)).toFixed(3)})`;
    } else if (was > 0) {
      // Se acabó: «vuelve la guerra» un momento, y fuera
      this._truceSec = -1;
      document.body.classList.remove('alto-el-fuego');
      banner.classList.remove('entra');
      banner.classList.add('fin');
      $('tg-titulo').textContent = '¡Vuelve la guerra!';
      $('tg-sub').textContent = 'Se acabó el alto el fuego';
      $('tg-ico').textContent = '⚔';
      $('tg-seg').textContent = '';
      this.edge?.classList.add('sale');
      clearTimeout(this._truceEnd);
      this._truceEnd = setTimeout(() => this._hideTruce(), document.body.classList.contains('sin-animaciones') ? 1500 : 2200);
    }
    return now;
  }

  _hideTruce() {
    clearTimeout(this._truceEnd);
    this._truce = 0;
    this._truceSec = -1;
    document.body.classList.remove('alto-el-fuego');
    if (this.banner) {
      this.banner.hidden = true;
      this.banner.classList.remove('fin', 'entra', 'sale');
    }
    if (this.edge) {
      this.edge.hidden = true;
      this.edge.classList.remove('sale');
    }
  }

  /** Al salir de la partida (o empezar otra): todo fuera, sin animación, y se olvida el parte anterior. */
  reset() {
    this.close({ instant: true });
    clearTimeout(this._exit);
    if (this.root) {
      this.root.hidden = true;
      this.root.classList.remove('sale', 'entra');
    }
    document.body.classList.remove('en-parte');
    this.input.locked = false;
    this._hideTruce();
    this._prev = null;
    this._game = null;
    this._human = null;
  }
}
