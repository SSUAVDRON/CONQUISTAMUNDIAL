// Ficha visual de lo que da cada cosa (doc-1.7): la tarjeta que sale al
// pasar el ratón por un edificio de la barra, al mantenerlo pulsado en el
// móvil, mientras colocas uno (en el móvil, encima del panel) y al tocar un
// bono activo. Las cifras salen de fichas.js; aquí solo se pinta y se coloca.

import { BUILDINGS, BUILD_GROUPS, TICK_MS } from './config.js';
import { fmtTroops, formatNumber } from './format.js';
import { buildingCard, minSec } from './fichas.js';

const GROUP_NAMES = Object.fromEntries(BUILD_GROUPS.map((g) => [g.id, g.name]));

/** Enseña u oculta lo avanzado (.av) en toda la partida y avisa (la ficha y el tooltip se recolocan). */
function setAdvanced(on) {
  const root = document.documentElement;
  if (root.classList.contains('info-avanzada') === on) return;
  root.classList.toggle('info-avanzada', on);
  document.dispatchEvent(new CustomEvent('info-avanzada', { detail: on }));
}

const svg = (body, fill = false) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true" ${fill ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"'}>${body}</svg>`;
const ICONS = {
  oro: svg('<ellipse cx="8" cy="5" rx="5" ry="2.2"/><path d="M3 5v6c0 1.2 2.2 2.2 5 2.2s5-1 5-2.2V5M3 8c0 1.2 2.2 2.2 5 2.2S13 9.2 13 8"/>'),
  tropas: svg('<circle cx="5.5" cy="5" r="2"/><circle cx="11" cy="5.5" r="1.7"/><path d="M1.5 13c0-2.5 1.8-4 4-4s4 1.5 4 4M9 9.3c.6-.2 1.3-.3 2-.3 2 0 3.5 1.3 3.5 3.5"/>'),
  techo: svg('<path d="M2.5 14h11M8 11.5V3M4.8 6.2 8 3l3.2 3.2"/>'),
  escudo: svg('<path d="M8 1.8 13 4v3.8c0 3-2.2 5.2-5 6.4-2.8-1.2-5-3.4-5-6.4V4z"/>'),
  alcance: svg('<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2.3"/>'),
  diana: svg('<circle cx="8" cy="8" r="5"/><path d="M8 1v3.5M8 11.5V15M1 8h3.5M11.5 8H15"/>'),
  reloj: svg('<circle cx="8" cy="8" r="6"/><path d="M8 4.6V8l2.4 1.6"/>'),
  barco: svg('<path d="M1.8 10.2h12.4l-2.2 3.3H4zM8 2.5v7.7M8 3.4l4 4.6H8"/>'),
  tren: svg('<rect x="4" y="2" width="8" height="9" rx="2"/><path d="M4 7h8M5.2 14l1.4-3M10.8 14l-1.4-3"/>'),
  bomba: svg('<path d="M8 1.5 9.3 5l3.5-1.4L11.4 7l3.4 1.3-3.4 1.3 1.4 3.4-3.5-1.4L8 14.5l-1.3-3.4-3.5 1.4L4.6 9.6 1.2 8.3 4.6 7 3.2 3.6 6.7 5z"/>'),
  banco: svg('<path d="M2 14V6h2v2h2V6h1.5V3.5h1V6H10v2h2V6h2v8h-4v-3a2 2 0 0 0-4 0v3z"/>', true),
  muralla: svg('<path d="M2 14V6h2.4v2h2.4V6h2.4v2h2.4V6H14v8z"/>', true),
  tienes: svg('<path d="M3 8.5 6.4 12 13 4.5"/>'),
  estrella: svg('<path d="M8 1.8 9.9 5.9l4.4.5-3.3 3 .9 4.4L8 11.6l-3.9 2.2.9-4.4-3.3-3 4.4-.5z"/>', true),
  candado: svg('<rect x="3.5" y="7" width="9" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>'),
  falta: svg('<path d="M8 2.2 14.5 13.5h-13zM8 6.5v3.2M8 11.6v.1"/>'),
};

export const FICHA_ICONS = ICONS;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const seconds = (ticks) => {
  const s = Math.round((ticks * TICK_MS) / 100) / 10;
  return `${String(s).replace('.', ',')} s`;
};

export class FichaUI {
  /**
   * @param host     donde vive la tarjeta (el HUD)
   * @param iconFor  kind → url de su icono (los de la barra)
   * @param onCancel al pulsar «Cancelar» en la tarjeta del móvil mientras colocas
   * @param lote     () → lo que hay que enseñar del lote mientras colocas (o null)
   * @param onBatch  (qué, valor) al tocar la cantidad, «Mejorar ×N» o «Confirmar»
   */
  constructor(host, { iconFor, onCancel, onUpgrade, onUpgradeOwned, lote, onBatch }) {
    const el = document.createElement('div');
    el.className = 'ficha';
    el.setAttribute('role', 'tooltip');
    el.hidden = true;
    host.append(el);
    this.el = el;
    this.iconFor = iconFor;
    this.lote = lote || null;
    this.cur = null; // { type: 'obra' | 'bono', kind, bonus, anchor, mode: 'hover' | 'press' | 'dock' | 'bono' }
    this._html = '';
    this._at = 0;
    // Con el dedo o el ratón pulsado dentro no se rehace (si no, un clic que
    // empieza en «Mejorar» acabaría en un botón nuevo y se perdería)
    this._held = false;
    el.addEventListener('pointerdown', () => (this._held = true));
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => (this._held = false), true);
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-detalles]')) {
        // En el móvil no hay Mayús: este botón enseña (o esconde) lo avanzado
        this._avBtn = !document.documentElement.classList.contains('info-avanzada');
        setAdvanced(this._avBtn);
        return;
      }
      // Mejorar un edificio tuyo tocado en el mapa (doc-2.4): la ficha sigue abierta («En obras»)
      if (e.target.closest('[data-mejorar-obra]')) {
        if (this.cur?.type === 'propio') onUpgradeOwned?.(this.cur.b);
        this._at = 0;
        return;
      }
      // Construir en lote: cantidad, «Mejorar ×N» y «Confirmar»
      const lot = e.target.closest('[data-lote], [data-lote-mejorar], [data-lote-linea], [data-lote-ok]');
      if (lot) {
        if (lot.disabled) return;
        this._at = 0;
        if (lot.hasAttribute('data-lote')) onBatch?.('size', lot.dataset.lote);
        else onBatch?.(lot.hasAttribute('data-lote-ok') ? 'confirm' : lot.hasAttribute('data-lote-linea') ? 'line' : 'upgrade');
        return;
      }
      if (e.target.closest('[data-cancelar]')) onCancel?.(this.cur && this.cur.kind);
      else if (e.target.closest('[data-mejorar]')) {
        onUpgrade?.();
        this._at = 0;
      } else if (e.target.closest('[data-cerrar]')) this.hide();
      else if (this.cur && (this.cur.mode === 'press' || this.cur.mode === 'bono' || (this.cur.mode === 'propio' && !e.target.closest('button')))) this.hide();
    });
    // Al pulsar o soltar Mayús cambia su altura: se vuelve a colocar
    document.addEventListener('info-avanzada', () => {
      if (this.cur) requestAnimationFrame(() => this.cur && this._place());
    });
  }

  get open() {
    return !!this.cur;
  }

  showBuilding(game, p, kind, anchor, mode) {
    this.cur = { type: 'obra', kind, anchor, mode };
    this.refresh(game, p, true);
  }

  /**
   * Ficha de un edificio tuyo tocado en el mapa (doc-2.4): `make()` da su
   * ownedCard y `anchor` su rectángulo en pantalla (sigue al edificio).
   */
  showOwned(b, make, anchor) {
    this.cur = { type: 'propio', b, make, anchor, mode: 'propio' };
    this._at = 0;
    this.refreshOwned(true);
  }

  /** Rehace la ficha del edificio (3 veces por segundo) y la recoloca (siempre). */
  refreshOwned(force = false) {
    const cur = this.cur;
    if (!cur || cur.type !== 'propio') return;
    const now = performance.now();
    if (force || (!this._held && now - this._at >= 330)) {
      this._at = now;
      const c = cur.make();
      if (!c) {
        this.hide();
        return;
      }
      this._render(this._ownedHtml(c));
    } else this._place();
  }

  _ownedHtml(c) {
    const icon = this.iconFor ? this.iconFor(c.kind) : '';
    const pips = `<div class="ficha-pips cinco" aria-label="Nivel ${c.level} de ${c.max}">${Array.from({ length: c.max }, (_, i) => `<span class="${i < c.level ? 'hecho' : i === c.level ? 'siguiente' : ''}"></span>`).join('')}</div>`;
    const maxed = c.level >= c.max;
    const rows = !maxed && c.rows.length
      ? `<section class="ficha-sec"><h4>Nivel ${c.level} → ${c.level + 1}</h4><div class="ficha-niv">${c.rows
          .map((r) => `<div class="fn-fila"><span class="fn-l">${esc(r.label)}</span>${r.from ? `<span class="fn-de">${esc(r.from)}</span><i class="fn-a">→</i>` : ''}<b>${esc(r.to)}</b></div>`)
          .join('')}</div></section>`
      : '';
    let btn;
    if (maxed) btn = '<div class="ficha-tienes"><i class="fi">' + ICONS.tienes + '</i><span>Nivel máximo</span></div>';
    else if (c.upgrading) btn = `<div class="ficha-obras"><span style="width:${Math.round(c.progress * 100)}%"></span><b>En obras · ${Math.round(c.progress * 100)} %</b></div>`;
    else btn = `<button type="button" class="ficha-mejorar" data-mejorar-obra ${c.ok ? '' : 'disabled'}>Mejorar a nivel ${c.level + 1}<small>${c.ok ? `${formatNumber(c.cost)} de oro · ${seconds(c.time)}` : esc(c.reason)}</small></button>`;
    return `
      <div class="ficha-cab">
        <span class="ficha-icono">${icon ? `<img src="${icon}" alt="">` : ''}</span>
        <span class="ficha-titulos"><small>Tuyo · nivel ${c.level} de ${c.max}</small><strong>${esc(c.name)}</strong></span>
      </div>
      ${pips}
      ${rows}
      ${btn}`;
  }

  showBonus(bonus, anchor) {
    this.cur = { type: 'bono', bonus, anchor, mode: 'bono' };
    this._render(this._bonusHtml(bonus));
  }

  hide() {
    if (!this.cur) return;
    this.cur = null;
    if (this._avBtn) {
      this._avBtn = false;
      setAdvanced(false);
    }
    // Con «Información avanzada siempre», al cerrar la ficha vuelve a verse
    if (document.documentElement.dataset.avSiempre === '1') setAdvanced(true);
    this.el.classList.remove('visible');
    clearTimeout(this._hideTimer);
    this._hideTimer = setTimeout(() => {
      if (!this.cur) this.el.hidden = true;
    }, 160);
  }

  /** Vuelve a calcular las cifras (como mucho 3 veces por segundo salvo `force`). */
  refresh(game, p, force = false) {
    const cur = this.cur;
    if (!cur || cur.type !== 'obra' || !game || !p) return;
    const now = performance.now();
    if (!force && (this._held || now - this._at < 330)) return;
    this._at = now;
    const check = cur.mode === 'sheet' && cur.kind === 'capUp' ? game.canBuild(p, 'capUp') : null;
    this._render(this._buildingHtml(buildingCard(game, p, cur.kind), p, cur.mode, check));
  }

  _render(html) {
    const el = this.el;
    const cur = this.cur;
    if (html !== this._html) {
      el.innerHTML = html;
      this._html = html;
    }
    el.classList.toggle('ficha-dock', cur.mode === 'dock');
    el.classList.toggle('ficha-hoja', cur.mode === 'sheet');
    el.classList.toggle('ficha-propio', cur.mode === 'propio');
    el.dataset.grupo = cur.type === 'obra' ? this._group(cur.kind) : cur.type === 'propio' ? this._group(cur.b.kind) : 'bono';
    clearTimeout(this._hideTimer);
    if (el.hidden) {
      el.hidden = false;
      el.classList.remove('visible');
      void el.offsetWidth; // para que entre con su animación
    }
    this._place();
    el.classList.add('visible');
  }

  _group(kind) {
    const g = BUILD_GROUPS.find((x) => x.kinds.includes(kind));
    return g ? g.id : 'economia';
  }

  /** Encima del botón (o del bono), centrada y sin salirse de la pantalla; en el móvil al colocar, fija encima del panel. */
  _place() {
    const el = this.el;
    const cur = this.cur;
    if (cur.mode === 'dock' || !cur.anchor) {
      el.style.left = '';
      el.style.top = '';
      return;
    }
    const r = cur.anchor.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(8, Math.min(vw - w - 8, left));
    let top = r.top - h - 10;
    if (top < 8) top = Math.min(window.innerHeight - h - 8, r.bottom + 10);
    // Si no cabe ni encima ni debajo, arriba del todo (con su propio scroll)
    if (top < 8) top = 8;
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    // La flechita apunta al botón
    el.style.setProperty('--flecha', `${Math.round(Math.max(14, Math.min(w - 14, r.left + r.width / 2 - left)))}px`);
    el.classList.toggle('debajo', top > r.top);
  }

  _buildingHtml(c, p, mode, check = null) {
    const group = this._group(c.kind);
    const icon = this.iconFor ? this.iconFor(c.kind) : '';
    if (mode === 'dock') return this._dockHtml(c, p, icon);
    const short = p.gold < c.cost && !c.maxed;
    const shortT = c.troops && p.troops < c.troops;
    const price = c.maxed
      ? '<b>Máx.</b>'
      : `<b>${formatNumber(c.cost)}</b><small>${short ? `te faltan ${formatNumber(c.cost - p.gold)}` : 'de oro'}</small>${c.troops ? `<small class="${shortT ? 'falta' : 'tropas'}">+ ${fmtTroops(c.troops)} tropas</small>` : ''}`;
    const meta = [c.time ? `${ICONS.reloj}${seconds(c.time)} de obra` : '', c.key ? `<kbd>${esc(c.key)}</kbd>` : ''].filter(Boolean).join('');
    // Lo esencial a la vista; lo avanzado (.av) con Mayús o «Detalles» (la
    // hoja de la capital, que se abre a propósito, lo enseña todo)
    const AV = mode === 'sheet' ? '' : ' av';
    const gives = c.gives
      .map(
        (g) => `<li><i class="fi">${ICONS[g.icon] || ''}</i><span class="fd-txt"><span class="fd-l">${esc(g.label)}</span>${g.note ? `<small class="${AV.trim()}">${esc(g.note)}</small>` : ''}</span>${g.value ? `<b class="fd-v">${esc(g.value)}</b>` : ''}</li>`,
      )
      .join('');
    const next =
      c.next && c.next.rows.length && mode !== 'dock'
        ? `<section class="ficha-sec${AV}"><h4>${esc(c.next.title)}</h4><div class="ficha-niv">${c.next.rows
            .map((r) => `<div class="fn-fila"><span class="fn-l">${esc(r.label)}</span>${r.from ? `<span class="fn-de">${esc(r.from)}</span><i class="fn-a">→</i>` : ''}<b>${esc(r.to)}</b></div>`)
            .join('')}</div></section>`
        : '';
    // Capital: los 12 niveles como una fila de piezas y sus premios (en la
    // hoja, todos; si no, los próximos)
    const pips = c.level != null
      ? `<div class="ficha-pips" aria-label="Nivel ${c.level} de 12">${Array.from({ length: 12 }, (_, i) => `<span class="${i < c.level ? 'hecho' : i === c.level ? 'siguiente' : ''}"></span>`).join('')}</div>`
      : '';
    let perks = '';
    if (c.perks && mode !== 'dock') {
      const list = mode === 'sheet' ? c.perks : c.perks.filter((x) => x.state !== 'hecho').slice(0, 3);
      if (list.length) {
        perks = `<section class="ficha-sec${AV}"><h4>${mode === 'sheet' ? 'Premios por nivel' : 'Próximos premios'}</h4><ul class="ficha-premios">${list
          .map((x) => `<li class="${x.state}"><span class="pk-n">${x.level}</span><span class="pk-t">${esc(x.text)}</span><i class="pk-e">${x.state === 'hecho' ? ICONS.tienes : x.state === 'siguiente' ? ICONS.estrella : ICONS.candado}</i></li>`)
          .join('')}</ul></section>`;
      }
    }
    const upgrade = mode === 'sheet' && c.kind === 'capUp' && !c.maxed
      ? `<button type="button" class="ficha-mejorar" data-mejorar ${check && !check.ok ? 'disabled' : ''}>Mejorar a nivel ${c.level + 1}<small>${check && !check.ok ? esc(check.reason) : `${formatNumber(c.cost)} de oro · ${fmtTroops(c.troops)} tropas · ${seconds(c.time)}`}</small></button>`
      : '';
    const sheet = mode === 'sheet' && c.kind === 'capUp';
    const close = mode === 'sheet' ? '<button type="button" class="ficha-cerrar" data-cerrar aria-label="Cerrar">×</button>' : '';
    const have = c.have && (mode !== 'dock' || c.haveWarn) ? `<div class="ficha-tienes${c.haveWarn ? ' falta' : AV}"><i class="fi">${c.haveWarn ? ICONS.falta : ICONS.tienes}</i><span>${esc(c.have)}</span></div>` : '';
    const how = c.how ? `<div class="ficha-como${AV}">${esc(c.how)}</div>` : '';
    // La primera frase del resumen; el resto, con lo avanzado
    const sum = String(c.summary || '');
    const cut = sum.search(/\.\s/);
    const summary = cut > 0 && cut < sum.length - 2 ? `${esc(sum.slice(0, cut + 1))}<span class="av"> ${esc(sum.slice(cut + 2))}</span>` : esc(sum);
    const more = mode === 'sheet' ? '' : mode === 'hover'
      ? '<div class="ficha-mas solo-resumen">Mantén <kbd>Mayús</kbd> para ver más detalles</div>'
      : '<button type="button" class="ficha-detalles" data-detalles><span class="solo-resumen">Más detalles</span><span class="av">Menos detalles</span></button>';
    const cancel = mode === 'dock' ? '<button type="button" class="ficha-cancelar" data-cancelar>Cancelar</button>' : '';
    return `
      <div class="ficha-cab">
        <span class="ficha-icono">${icon ? `<img src="${icon}" alt="">` : ''}</span>
        <span class="ficha-titulos"><small>${c.tagFull ? esc(c.tag) : `${esc(GROUP_NAMES[group] || '')} · ${esc(c.tag)}`}</small><strong>${esc(c.name)}</strong></span>
        <span class="ficha-precio${short ? ' caro' : ''}">${price}</span>
      </div>
      ${close}
      ${pips}
      ${sheet ? upgrade : ''}
      ${!sheet && meta ? `<div class="ficha-meta av">${meta}</div>` : ''}
      ${!sheet ? `<p class="ficha-resumen">${summary}</p>` : ''}
      ${gives && !sheet ? `<section class="ficha-sec"><h4>${esc(c.givesTitle || 'Qué te da')}</h4><ul class="ficha-da">${gives}</ul></section>` : ''}
      ${c.payback ? `<p class="ficha-amort${AV}" title="Orientativo: con tu oro de ahora; cambia con tu territorio y tus bonos">${ICONS.reloj}<span>Se paga en <b>~${esc(minSec(c.payback.seconds))}</b> de funcionar · ${esc(minSec(c.payback.withBuild))} contando la obra${c.payback.note && mode !== 'dock' ? `<small>${esc(c.payback.note)}</small>` : ''}</span></p>` : ''}
      ${next}
      ${perks}
      ${have}
      ${sheet ? (c.maxed ? how : '') : how}
      ${more}
      ${cancel}`;
  }

  /**
   * Al colocar en el móvil: una franja de una línea encima del panel (qué
   * colocas, cuánto cuesta, qué hacer y cancelar). La ficha entera sale al
   * mantener pulsado su botón; así no tapa medio mapa.
   */
  _dockHtml(c, p, icon) {
    const def = BUILDINGS[c.kind] || {};
    const short = p.gold < c.cost && !c.maxed;
    const what = c.kind === 'capital'
      ? 'Toca dentro de tu territorio (gratis)'
      : def.unit === 'missile'
        ? 'Toca el objetivo enemigo'
        : def.unit === 'ship'
          ? 'Toca el mar donde patrullará'
          : def.coastal
            ? 'Toca tu costa o arrástralo al mapa'
            : c.kind === 'fort'
              ? 'Tócalo en tu territorio: defiende lo que quede en su círculo'
              : 'Toca tu territorio o arrástralo al mapa';
    let price = c.kind === 'capital' ? 'Gratis' : c.maxed ? 'Máx.' : formatNumber(c.cost);
    let name = c.name;
    let sub = short ? `Te faltan ${formatNumber(c.cost - p.gold)} de oro` : what;
    let bad = short;
    // Construir en lote (documento, P0): la cantidad, el coste real del lote
    // y, con la propuesta ya en el mapa, «Confirmar»
    const L = this.lote ? this.lote() : null;
    let lote = '';
    if (L && L.kind === c.kind) {
      const P = L.proposal;
      const many = (n) => `${n} ${L.names[n === 1 ? 0 : 1]}`;
      if (P) {
        name = P.mode === 'upgrade' ? `Mejorar ${many(P.count)}` : many(P.count);
        name = name.charAt(0).toUpperCase() + name.slice(1);
        // Qué pasa (si son menos de los pedidos) y el oro que te queda después
        const left = P.ok && Number.isFinite(P.left) ? `e quedan ${formatNumber(Math.max(0, Math.floor(P.left)))}` : '';
        const how = P.mode === 'upgrade' ? 'Suben un nivel' : 'Otro toque los mueve';
        sub = P.note ? (left ? `${P.note} · t${left}` : P.note) : left ? `T${left} · ${how.charAt(0).toLowerCase()}${how.slice(1)}` : how;
        price = formatNumber(P.total);
        bad = !P.ok;
      } else if (L.n !== 1) {
        if (L.reason) sub = L.reason;
        else if (!L.units) sub = `Te faltan ${formatNumber(L.missing)} de oro`;
        else if (L.line && L.line.on) sub = L.line.from ? 'Ahora toca el otro extremo de la línea' : `Toca un extremo de la línea (hasta ${L.units})`;
        else sub = L.units < L.want && L.n !== 'max' ? `El oro da para ${L.units} de ${L.want}: toca dónde` : `Toca dónde: se reparten ${L.units} alrededor`;
        bad = !!L.reason || !L.units;
        price = L.units ? `×${L.units} · ${formatNumber(L.total)}` : price;
      }
      const chip = (v, text) => `<button type="button" class="lote-n" data-lote="${v}" aria-pressed="${L.n === v}"${v === 'max' ? ' title="Tantos como dé tu oro (hasta 25)"' : ''}>${text}</button>`;
      const chips = L.sizes.map((v) => chip(v, `×${v}`)).join('') + chip('max', 'Máx');
      const up = L.n !== 1 && L.upgradable
        ? `<button type="button" class="lote-mejorar" data-lote-mejorar aria-pressed="${!!(P && P.mode === 'upgrade')}"${L.upN ? '' : ' disabled'} title="Sube un nivel a los que ya tienes, del nivel más bajo al más alto">Mejorar ×${L.upN || Math.min(L.upgradable, L.want)}</button>`
        : '';
      // Los puestos defensivos, también en línea (entre dos toques)
      const line = L.line ? `<button type="button" class="lote-linea" data-lote-linea aria-pressed="${!!L.line.on}" title="Los reparte en línea entre dos toques, para cubrir una frontera">En línea</button>` : '';
      const okBtn = P ? `<button type="button" class="dock-confirmar" data-lote-ok${P.ok ? '' : ' disabled'}>Confirmar · ${formatNumber(P.total)} de oro</button>` : '';
      lote = `<div class="dock-lote" role="group" aria-label="Cuántos a la vez">${chips}${line}${up}</div>${okBtn}`;
    }
    return `
      <div class="dock-fila">
        <span class="ficha-icono">${icon ? `<img src="${icon}" alt="">` : ''}</span>
        <span class="dock-textos"><strong>${esc(name)}</strong><small>${esc(sub)}</small></span>
        <span class="dock-precio${bad ? ' caro' : ''}">${esc(price)}</span>
        <button type="button" class="dock-cancelar" data-cancelar aria-label="Cancelar">✕</button>
      </div>${lote}`;
  }

  _bonusHtml(b) {
    const bar = b.left != null && b.total ? `<div class="ficha-tiempo"><span style="width:${Math.round(Math.min(1, b.left / b.total) * 100)}%"></span></div><div class="ficha-meta">${ICONS.reloj}Te quedan ${b.left} s</div>` : b.left == null ? '<div class="ficha-meta">Para siempre</div>' : '';
    return `
      <div class="ficha-cab">
        <span class="ficha-icono emoji">${esc(b.icon)}</span>
        <span class="ficha-titulos"><small>Bono activo</small><strong>${esc(b.title)}</strong></span>
        <span class="ficha-precio bono"><b>${esc(b.value)}</b></span>
      </div>
      <p class="ficha-resumen">${esc(b.text)}</p>
      ${bar}`;
  }
}
