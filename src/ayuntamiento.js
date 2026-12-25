// Panel del ayuntamiento (tu capital) en la partida: abajo a la izquierda en
// el ordenador y, en el móvil, una fila encima del panel de abajo. Solo lo
// que hace falta mientras juegas: el castillo con su nivel, el botón grande
// (fundar o mejorar, con su coste), la reserva con su ocupación (abre su
// ficha: reserva-ui.js) y «Mover», que con un toque te deja elegir la casilla
// nueva en el mapa. Sin desplegables: el detalle de cada nivel está en el
// Arsenal del menú («Tu ayuntamiento, nivel a nivel»). Popups de 1 a 3 líneas
// al pasar el ratón (o al tocar el castillo). Las cifras salen de fichas.js y
// de la partida; aquí solo se pinta y se escucha.

import { frase } from './idioma.js';
import { MECH, capitalPerks } from './mecanicas.js';
import { capitalTier } from './capital-tier.js';
import { buildingCard, minSec } from './fichas.js';
import { fmtTroops, formatNumber } from './format.js';
import { FICHA_ICONS } from './ficha-ui.js';
import { CONFIG, TICK_MS } from './config.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (x) => `${Math.round(x * 100)} %`;
const dec = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
const clock = (ticks) => {
  const sec = Math.ceil((ticks * TICK_MS) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

/** De todo lo que da un nivel, lo que más importa (para el aviso de subida). */
export function loMejorDelNivel({ abre, premio, oro }) {
  if (abre.length) return frase('nivel.abre', { cosas: abre.join(', ') });
  return premio || frase('nivel.oro', { oro });
}

export class CapitalPanel {
  /**
   * @param handlers  { onFound(), onUpgrade(), onMove(), onReserve(opener), onSheet(anchor) }
   *                  onSheet: la ficha entera (solo en el ordenador, al pulsar el castillo)
   */
  constructor(handlers) {
    this.h = handlers;
    this.box = $('pj-banco');
    this.pop = $('ayto-pop');
    this._k = {}; // últimos valores pintados (para no tocar el DOM si no cambian)
    $('ac-i-banco').innerHTML = FICHA_ICONS.banco;
    $('ayto-mejorar').addEventListener('click', () => {
      if (this.state === 'fundar') this.h.onFound?.();
      else if (this.state === 'mejorar') this.h.onUpgrade?.();
      else this._showPop($('ayto-mejorar'), true);
    });
    // Mudar el ayuntamiento (doc-2.5): gratis; un toque y se elige la casilla
    // en el mapa (otro toque, cancela). En espera, dice cuánto falta
    $('ayto-mover').addEventListener('click', () => {
      this._hidePop();
      if (!this._moving && (this._moveLeft > 0 || this._works)) this._showPop($('ayto-mover'), true);
      else this.h.onMove?.();
    });
    // La reserva (el banco de tropas): abre su ficha, la misma que desde las tropas
    $('ayto-reserva').addEventListener('click', () => this.h.onReserve?.($('ayto-reserva')));
    // El castillo: en el ordenador abre su ficha entera; en el móvil despliega o recoge la tira
    $('cap-emblema').addEventListener('click', () => {
      if ($('hud').classList.contains('escritorio')) {
        this._hidePop();
        this.h.onSheet?.($('cap-emblema'));
      } else this._abre(!this.box.classList.contains('abierto'));
    });
    // Popups pequeños: ratón encima (o foco con el teclado)
    this.box.addEventListener('pointerover', (e) => {
      const t = e.target.closest('[data-pop]');
      if (t && e.pointerType === 'mouse') this._showPop(t);
    });
    this.box.addEventListener('pointerout', (e) => {
      const t = e.target.closest('[data-pop]');
      if (t && e.pointerType === 'mouse' && !t.contains(e.relatedTarget)) this._hidePop();
    });
    this.box.addEventListener('focusin', (e) => {
      const t = e.target.closest('[data-pop]');
      if (t && t.matches(':focus-visible')) this._showPop(t);
    });
    this.box.addEventListener('focusout', () => this._hidePop());
  }

  /** (Móvil) Recogida solo se ve el castillo, y «Mejorar» cuando ya se puede. */
  _abre(abierta) {
    this._hidePop();
    this.box.classList.toggle('abierto', abierta);
    $('cap-emblema').setAttribute('aria-expanded', String(abierta));
  }

  /** Cada fotograma (barato: solo toca lo que cambia). */
  update(game, human, playing, moveMode = false) {
    const rules = game.rules.capitals && !human.weak && human.alive;
    const cap = human.capital && game.buildingAt.get(human.capital.tile) === human.capital ? human.capital : null;
    const show = !!(rules && (cap || playing));
    if (this.box.hidden !== !show) this.box.hidden = !show;
    if (!show) return;
    this._last = [game, human, cap];
    const C = MECH.capital;
    const lvl = cap ? cap.up || 0 : 0;
    const max = lvl >= C.maxLevel;
    const work = cap && cap.work;
    let state;
    if (!cap) state = 'fundar';
    else if (work) state = 'obras';
    else if (max) state = 'maximo';
    else state = 'mejorar';
    this.state = state;
    this._set('state', state, () => {
      this.box.dataset.estado = state;
    });
    this._set('tier', `${capitalTier(lvl)}`, () => {
      this.box.dataset.tier = String(capitalTier(lvl));
    });
    this._set('nombre', cap ? lvl : -1, () => {
      $('cap-nivel').textContent = String(lvl);
      $('cap-emblema').setAttribute('aria-label', cap ? `Tu ayuntamiento, nivel ${lvl}` : 'Tu ayuntamiento, sin fundar');
    });
    // Mudarlo: el botón dice cuánto falta si aún no se puede y «Cancelar» mientras eliges
    const left = cap ? game.capitalMoveLeft(human) : 0;
    this._moveLeft = left;
    this._works = !!work;
    this._moving = !!moveMode;
    const wait = left > 0 && !moveMode;
    const mv = !cap ? 'off' : wait ? clock(left) : moveMode ? 'cancelar' : work ? 'obras' : 'ok';
    this._set('mover', mv, () => {
      const b = $('ayto-mover');
      b.hidden = !cap;
      b.classList.toggle('espera', wait || (!!work && !moveMode));
      b.classList.toggle('activo', !!moveMode);
      $('ayto-mover-t').textContent = wait ? clock(left) : moveMode ? 'Cancelar' : 'Mover';
      b.setAttribute('aria-label', wait ? `Podrás mudar el ayuntamiento en ${clock(left)}` : moveMode ? 'Cancelar la mudanza' : 'Mudar el ayuntamiento: elige la casilla en el mapa');
      b.setAttribute('aria-pressed', moveMode ? 'true' : 'false');
    });
    // Botón grande: fundar, mejorar (con su coste y lo que falta), en obras (con su avance) o al máximo
    const btn = $('ayto-mejorar');
    let title = '';
    let sub = '';
    let can = false;
    let prog = 0;
    if (state === 'fundar') {
      title = 'Fundar ayuntamiento';
      sub = 'Gratis · elige dónde';
      can = playing;
    } else if (state === 'obras') {
      title = `Subiendo a nivel ${lvl + 1}…`;
      const rest = Math.max(0, work.end - game.ticks);
      sub = `quedan ${minSec((rest * TICK_MS) / 1000)}`;
      prog = 1 - rest / Math.max(1, work.time);
    } else if (state === 'maximo') {
      title = 'Nivel máximo';
      sub = 'Ciudadela dorada';
    } else {
      const gold = game.buildCost(human, 'capUp');
      const troops = game.capitalTroopCost(human);
      title = `Mejorar a nivel ${lvl + 1}`;
      const needG = gold - human.gold;
      const needT = troops - human.troops;
      can = playing && needG <= 0 && needT <= 0;
      // Coste en dos fichas (oro y tropas); la que falta, en rojo con lo que falta
      sub = `<span class="am-c${needG > 0 ? ' falta' : ''}">${FICHA_ICONS.oro}${needG > 0 ? `faltan ${formatNumber(needG)}` : formatNumber(gold)}</span><span class="am-c${needT > 0 ? ' falta' : ''}">${FICHA_ICONS.tropas}${needT > 0 ? `faltan ${fmtTroops(needT)}` : fmtTroops(troops)}</span>`;
      prog = Math.min(1, human.gold / Math.max(1, gold));
    }
    this._set('btn', `${title}|${sub}|${can}`, () => {
      $('am-tit').textContent = title;
      if (sub.startsWith('<')) $('am-coste').innerHTML = sub;
      else $('am-coste').textContent = sub;
      btn.classList.toggle('puede', can);
      this.box.classList.toggle('puede', can);
      btn.setAttribute('aria-disabled', can || state === 'obras' ? 'false' : 'true');
    });
    this._set('prog', (prog * 100).toFixed(0), () => {
      $('am-progreso').style.transform = `scaleX(${prog.toFixed(3)})`;
      this.box.style.setProperty('--avance', prog.toFixed(2)); // (el aro del castillo, recogida)
    });
    // La reserva (cifras del motor)
    if (cap) {
      const rs = game.bankStatus(human);
      this._set('banco', `${fmtTroops(rs.reserve)}|${fmtTroops(rs.capacity)}|${pct(rs.fill)}`, () => {
        $('banco-tropas').textContent = fmtTroops(rs.reserve);
        $('banco-max').textContent = fmtTroops(rs.capacity);
        $('banco-pct').textContent = pct(rs.fill);
        $('ayto-reserva').setAttribute('aria-label', `Reserva del ayuntamiento: ${fmtTroops(rs.reserve)} de ${fmtTroops(rs.capacity)} (${pct(rs.fill)}). Abrir para guardar o retirar soldados`);
        $('ayto-reserva').classList.toggle('llena', rs.fill >= 0.999);
      });
      this._set('bancoW', (rs.fill * 100).toFixed(1), (w) => {
        $('banco-relleno').style.transform = `scaleX(${(w / 100).toFixed(3)})`;
      });
    }
    // El popup abierto se mantiene al día (p. ej. «te faltan…»)
    if (this._popFor && !this.pop.hidden && performance.now() - (this._popAt || 0) > 400) this._showPop(this._popFor, this._popSticky, true);
  }

  /** Popup pequeño junto a `el` (1-3 líneas). `sticky`: tocado, se cierra solo a los 3 s. */
  _showPop(el, sticky = false, refresh = false) {
    const game = this._last?.[0];
    const human = this._last?.[1];
    const cap = this._last?.[2];
    if (!game || !human) return;
    const C = MECH.capital;
    const lvl = cap ? cap.up || 0 : 0;
    let title = '';
    let lines = [];
    switch (el.dataset.pop) {
      case 'emblema':
        if (cap) {
          title = `Ayuntamiento · nivel ${lvl}`;
          lines = [`Oro +${pct(C.gold * lvl + capitalPerks(lvl).gold)} · murallas ×${dec(game.wallDefense(human))}`, 'Cada nivel, al detalle: en el Arsenal del menú.'];
        } else {
          title = 'Ayuntamiento';
          lines = ['Tu capital: murallas, banco de tropas y escudo.', 'Pulsa «Fundar ayuntamiento».'];
        }
        break;
      case 'mejorar':
        if (this.state === 'fundar') {
          title = 'Fundar ayuntamiento';
          lines = ['Gratis y al momento: elige dónde, dentro de tu territorio.'];
        } else if (this.state === 'obras') {
          title = 'Obras en marcha';
          lines = ['Una obra a la vez. Al terminar, más oro, banco y murallas.'];
        } else if (this.state === 'maximo') {
          title = 'Nivel máximo';
          lines = ['Ya tienes la ciudadela dorada.'];
        } else {
          title = `Nivel ${lvl} → ${lvl + 1}`;
          const card = buildingCard(game, human, 'capUp');
          lines = card.gives.slice(0, 3).map((g) => `${g.label}: ${g.value || g.note}`);
          lines.push(`Cuesta ${formatNumber(game.buildCost(human, 'capUp'))} de oro y ${fmtTroops(game.capitalTroopCost(human))} tropas · tecla Z`);
        }
        break;
      case 'mover':
        title = 'Mudar el ayuntamiento';
        if (this._moving) lines = ['Toca la casilla nueva en tu territorio (o pulsa aquí para cancelar).'];
        else if (this._moveLeft > 0) lines = [`Podrás moverlo otra vez en ${clock(this._moveLeft)}.`];
        else if (this._works) lines = ['Espera a que acaben las obras.'];
        else lines = ['Gratis: elige una casilla de tu territorio. Conserva su nivel y su banco.', `Después, ${Math.round((CONFIG.capitalMoveCooldown * TICK_MS) / 60000)} minutos sin poder moverlo.`];
        break;
      default:
        return;
    }
    const html = `<strong>${esc(title)}</strong>${lines.map((l) => `<span>${esc(l)}</span>`).join('')}`;
    if (this.pop.innerHTML !== html) this.pop.innerHTML = html;
    this.pop.hidden = false;
    this._popFor = el;
    this._popAt = performance.now();
    this._popSticky = sticky;
    // Encima del elemento, dentro del panel
    const br = this.box.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const pw = this.pop.offsetWidth;
    const left = Math.max(4, Math.min(br.width - pw - 4, er.left - br.left + er.width / 2 - pw / 2));
    this.pop.style.left = `${left}px`;
    this.pop.style.bottom = `${br.bottom - er.top + 6}px`;
    // (al refrescarlo no se reinicia su cuenta atrás: si no, tocado no se cerraría nunca)
    if (refresh) return;
    clearTimeout(this._popT);
    if (sticky) this._popT = setTimeout(() => this._hidePop(), 3200);
  }

  _hidePop() {
    clearTimeout(this._popT);
    this.pop.hidden = true;
    this._popFor = null;
  }

  _set(key, value, fn) {
    if (this._k[key] === value) return;
    this._k[key] = value;
    fn(value);
  }
}
