// Panel del ayuntamiento (tu capital) en la partida: abajo a la izquierda en
// el ordenador y encima del panel de abajo en el móvil. Lo justo a la vista
// (nivel, botón grande de fundar o mejorar con su coste, oro, murallas y
// banco con Guardar y Retirar), popups pequeños al pasar el ratón (o al
// tocar) y «Más» para desplegar lo que da el siguiente nivel y los premios
// que vienen. Las cifras salen de fichas.js y de la partida; aquí solo se
// pinta y se escucha.

import { MECH, capitalPerks } from './mecanicas.js';
import { CAPITAL_TIERS, capitalTier } from './capital-tier.js';
import { buildingCard, minSec } from './fichas.js';
import { fmtTroops, formatNumber } from './format.js';
import { FICHA_ICONS } from './ficha-ui.js';
import { BUILDINGS, CONFIG, TICK_MS, UNLOCK_LEVEL } from './config.js';
import { drawBuildingReal } from './icons.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (x) => `${Math.round(x * 100)} %`;
const dec = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
const clock = (ticks) => {
  const sec = Math.ceil((ticks * TICK_MS) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

/** Lo que desbloquea cada nivel del ayuntamiento (doc-2.5): { nivel: [tipos] }. */
const UNLOCKS = {};
for (const [k, l] of Object.entries(UNLOCK_LEVEL)) (UNLOCKS[l] ||= []).push(k);
const UNLOCK_LEVELS = Object.keys(UNLOCKS).map(Number).sort((a, b) => a - b);

/** Icono de un edificio como imagen (se dibuja una vez y se reutiliza). */
const ICON_URL = {};
function iconUrl(kind) {
  if (!ICON_URL[kind]) {
    const c = document.createElement('canvas');
    c.width = c.height = 40;
    drawBuildingReal(c.getContext('2d'), kind, 20, 20, 34);
    ICON_URL[kind] = c.toDataURL();
  }
  return ICON_URL[kind];
}
const nameOf = (k) => BUILDINGS[k].short || BUILDINGS[k].name;

export class CapitalPanel {
  /**
   * @param handlers  { onFound(), onUpgrade(), onBank(op), onSheet(anchor) }
   */
  constructor(handlers) {
    this.h = handlers;
    this.box = $('pj-banco');
    this.pop = $('ayto-pop');
    this.extra = $('ayto-extra');
    this.open = false;
    this._k = {}; // últimos valores pintados (para no tocar el DOM si no cambian)
    $('ac-i-oro').innerHTML = FICHA_ICONS.oro;
    $('ac-i-muralla').innerHTML = FICHA_ICONS.muralla;
    $('ac-i-banco').innerHTML = FICHA_ICONS.banco;
    $('ayto-mejorar').addEventListener('click', () => {
      if (this.state === 'fundar') this.h.onFound?.();
      else if (this.state === 'mejorar') this.h.onUpgrade?.();
      else this._showPop($('ayto-mejorar'), true);
    });
    $('ayto-mas').addEventListener('click', () => this.toggle());
    // Mudar el ayuntamiento (doc-2.5): gratis, luego 3 minutos de espera
    $('ayto-mover').addEventListener('click', () => {
      if (this._moveLeft > 0) this._showPop($('ayto-mover'), true);
      else this.h.onMove?.();
    });
    this._buildCamino();
    $('banco-guardar').addEventListener('click', () => this.h.onBank?.('in'));
    $('banco-sacar').addEventListener('click', () => this.h.onBank?.('out'));
    // Emblema y título: en el ordenador, popup; al tocar, abre/cierra «Más»
    for (const el of [$('cap-emblema'), this.box.querySelector('.ayto-tit')]) el.addEventListener('click', () => this.toggle());
    // Popups pequeños: ratón encima (o foco); en el móvil, al tocar un chip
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
    this.box.addEventListener('click', (e) => {
      const chip = e.target.closest('.ayto-chip');
      if (chip) this._showPop(chip, true);
    });
  }

  /** Camino de niveles: 12 tramos y, encima, el icono de lo que desbloquea cada nivel. */
  _buildCamino() {
    const C = MECH.capital;
    const box = $('ayto-camino');
    let html = '<span class="ac-tramos">';
    for (let i = 1; i <= C.maxLevel; i++) html += `<i data-l="${i}"${C.perks.some((p) => p.level === i) ? ' class="premio"' : ''}></i>`;
    html += '</span>';
    for (const l of UNLOCK_LEVELS) {
      const k = UNLOCKS[l][0];
      html += `<b class="ac-hito" data-l="${l}" style="left:${(((l - 0.5) / C.maxLevel) * 100).toFixed(2)}%"><img src="${iconUrl(k)}" alt=""></b>`;
    }
    box.innerHTML = html;
  }

  _paintCamino(lvl) {
    const box = $('ayto-camino');
    for (const el of box.querySelectorAll('[data-l]')) {
      const l = Number(el.dataset.l);
      el.classList.toggle('si', lvl >= l);
      el.classList.toggle('sig', lvl + 1 === l);
    }
  }

  /** «Nivel N desbloquea: …» con los iconos (o «Todo desbloqueado»). */
  _paintNext(lvl, rules) {
    const box = $('ayto-sig');
    const next = UNLOCK_LEVELS.find((l) => l > lvl);
    box.hidden = !rules || lvl < 0;
    if (box.hidden) return;
    if (next == null) {
      box.className = 'ayto-sig todo';
      box.innerHTML = '<span class="as-tit">Todo desbloqueado</span>';
      return;
    }
    box.className = 'ayto-sig';
    // «Próximos desbloqueos: ⚓ Puerto + 🚢 Buque» (doc-2.6)
    const items = UNLOCKS[next].map((k) => `<span class="as-it"><img src="${iconUrl(k)}" alt="">${esc(nameOf(k))}</span>`).join('<span class="as-mas" aria-hidden="true">+</span>');
    box.innerHTML = `<span class="as-tit">Próximos desbloqueos<small> · nivel ${next}</small></span><span class="as-items">${items}</span>`;
  }

  /** Abre o cierra la parte de «Más». */
  toggle(force) {
    this.open = force ?? !this.open;
    this.extra.hidden = !this.open;
    this.box.classList.toggle('abierto', this.open);
    $('ayto-mas').setAttribute('aria-expanded', this.open ? 'true' : 'false');
    $('ayto-mas').firstElementChild.textContent = this.open ? 'Menos' : 'Más';
    this._k.extra = null;
    this._hidePop();
    if (this.open && this._last) this._renderExtra(...this._last);
  }

  /** Cada fotograma (barato: solo toca lo que cambia). */
  update(game, human, playing, moveMode = false) {
    const rules = game.rules.capitals && !human.weak && human.alive;
    const cap = human.capital && game.buildingAt.get(human.capital.tile) === human.capital ? human.capital : null;
    const show = !!(rules && (cap || playing));
    if (this.box.hidden !== !show) this.box.hidden = !show;
    if (!show) return;
    this._last = [game, human, cap, playing];
    const C = MECH.capital;
    const lvl = cap ? cap.up || 0 : 0;
    const tier = CAPITAL_TIERS[capitalTier(lvl)];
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
    this._set('nombre', cap ? `${lvl}|${tier.name}` : '-', () => {
      $('ayto-nombre').innerHTML = cap ? `Ayuntamiento<span class="ayto-nv"> · Nv. ${lvl}</span>` : 'Ayuntamiento';
      this.box.querySelector('.ayto-sec').textContent = cap ? tier.name : 'Sin fundar';
      $('cap-nivel').textContent = String(lvl);
      this._paintCamino(cap ? lvl : -1);
      this._paintNext(cap ? lvl : -1, !!game.rules.capitals);
    });
    // Mudarlo: el botón dice cuánto falta si aún no se puede
    const left = cap ? game.capitalMoveLeft(human) : 0;
    this._moveLeft = left;
    const mv = !cap ? 'off' : cap.work ? 'obras' : left > 0 ? clock(left) : 'ok';
    this._set('mover', `${mv}|${moveMode ? 1 : 0}`, () => {
      const b = $('ayto-mover');
      b.hidden = !cap;
      b.classList.toggle('espera', left > 0 || !!(cap && cap.work));
      b.classList.toggle('activo', !!moveMode);
      // En el ordenador, solo el icono salvo con la espera o «Cancelar»
      b.classList.toggle('con-texto', left > 0 || !!moveMode);
      $('ayto-mover-t').textContent = left > 0 ? clock(left) : moveMode ? 'Cancelar' : 'Mover';
      b.setAttribute('aria-label', left > 0 ? `Podrás mudar el ayuntamiento en ${clock(left)}` : 'Mudar el ayuntamiento');
    });
    // Botón grande: fundar, mejorar (con su coste y lo que falta), en obras (con su avance) o al máximo
    const btn = $('ayto-mejorar');
    let title = '';
    let sub = '';
    let can = false;
    let prog = 0;
    if (state === 'fundar') {
      title = 'Fundar ayuntamiento';
      sub = 'Gratis · elige dónde, en tu territorio';
      can = playing;
    } else if (state === 'obras') {
      title = `Subiendo a nivel ${lvl + 1}…`;
      const left = Math.max(0, work.end - game.ticks);
      sub = `quedan ${minSec((left * TICK_MS) / 1000)}`;
      prog = 1 - left / Math.max(1, work.time);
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
      btn.setAttribute('aria-disabled', can || state === 'obras' ? 'false' : 'true');
    });
    this._set('prog', (prog * 100).toFixed(0), () => {
      $('am-progreso').style.width = `${(prog * 100).toFixed(1)}%`;
    });
    // Chips: oro, murallas y banco
    if (cap) {
      const gold = C.gold * lvl + capitalPerks(lvl).gold;
      const bankMax = game.bankCap(human);
      const stored = cap.bank || 0;
      const wall = game.wallDefense(human);
      this._set('oro', gold, () => {
        $('ac-oro').textContent = `+${pct(gold)}`;
      });
      this._set('muro', dec(wall), () => {
        $('cap-def').textContent = `×${dec(wall)}`;
      });
      this._set('banco', `${fmtTroops(stored)}|${fmtTroops(bankMax)}`, () => {
        $('banco-tropas').textContent = fmtTroops(stored);
        $('banco-max').textContent = fmtTroops(bankMax);
      });
      this._set('bancoW', (Math.min(1, stored / Math.max(1, bankMax)) * 100).toFixed(1), (w) => {
        $('banco-relleno').style.width = `${w}%`;
      });
      $('banco-guardar').disabled = !playing || stored >= bankMax - 1 || human.troops < 2;
      $('banco-sacar').disabled = !playing || stored < 1;
    }
    if (this.open) this._renderExtra(game, human, cap, playing);
    // El popup abierto se mantiene al día (p. ej. «te faltan…»)
    if (this._popFor && !this.pop.hidden && performance.now() - (this._popAt || 0) > 400) this._showPop(this._popFor, this._popSticky);
  }

  /** «Más»: lo que da el siguiente nivel (antes → después), los premios que vienen y el enlace a la ficha entera. */
  _renderExtra(game, human, cap, playing) {
    void playing;
    const C = MECH.capital;
    const lvl = cap ? cap.up || 0 : 0;
    const key = `${cap ? 1 : 0}|${lvl}|${Math.round(human.maxTroops() / 1000)}|${cap && cap.work ? 1 : 0}`;
    if (this._k.extra === key) return;
    this._k.extra = key;
    let html = '';
    if (!cap) {
      html += `<p class="ae-txt">Tu ayuntamiento es la capital de tu nación: <b>murallas</b> que multiplican la defensa, un <b>banco de tropas</b> que hay que vaciar antes de entrar en su zona y un <b>escudo antimisiles</b>. Hasta fundarlo no puedes construir nada más.</p>`;
      html += `<p class="ae-txt">Fúndalo lejos de la frontera: es más difícil de tomar.</p>`;
    } else {
      const card = buildingCard(game, human, 'capUp');
      if (card.next && card.next.rows.length) {
        html += `<h4>${esc(card.next.title)}</h4><ul class="ae-filas">${card.next.rows.map((r) => `<li><span>${esc(r.label)}</span><span class="ae-de">${esc(r.from)}</span><span class="ae-fl">→</span><b>${esc(r.to)}</b></li>`).join('')}</ul>`;
      } else if (lvl >= C.maxLevel) html += `<p class="ae-txt">${esc(card.have)}</p>`;
      const next = C.perks.filter((p) => p.level > lvl).slice(0, 3);
      if (next.length) html += `<h4>Premios que vienen</h4><ul class="ae-premios">${next.map((p) => `<li><span class="ae-nv">${p.level}</span>${esc(p.text)}</li>`).join('')}</ul>`;
      html += `<p class="ae-txt ae-pie">Guardar mete el 25 % de tus soldados en el banco (tecla X): mientras tenga tropas, nadie entra en la zona de tu capital.</p>`;
    }
    html += `<button type="button" class="ae-todo" id="ayto-todo">Todos los niveles y premios</button>`;
    this.extra.innerHTML = html;
    $('ayto-todo').addEventListener('click', () => this.h.onSheet?.($('cap-emblema')));
  }

  /** Popup pequeño junto a `el` (1-3 líneas). `sticky`: tocado, se cierra solo a los 3 s. */
  _showPop(el, sticky = false) {
    const game = this._last?.[0];
    const human = this._last?.[1];
    const cap = this._last?.[2];
    if (!game || !human) return;
    const kind = el.dataset.pop || (el.classList.contains('ayto-chip') ? el.dataset.pop : '');
    const C = MECH.capital;
    const lvl = cap ? cap.up || 0 : 0;
    let title = '';
    let lines = [];
    switch (kind) {
      case 'emblema':
        title = cap ? `Ayuntamiento · nivel ${lvl}` : 'Ayuntamiento';
        lines = cap ? [`Capital de ${CAPITAL_TIERS[capitalTier(lvl)].name.toLowerCase()}. Pulsa para ver más.`] : ['Tu capital: murallas, banco de tropas y escudo.', 'Pulsa «Fundar ayuntamiento».'];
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
        lines = this._moveLeft > 0 ? [`Podrás moverlo otra vez en ${clock(this._moveLeft)}.`] : ['Gratis: elige una casilla de tu territorio. Conserva su nivel y su banco.', `Después, ${Math.round((CONFIG.capitalMoveCooldown * TICK_MS) / 60000)} minutos sin poder moverlo.`];
        break;
      case 'camino':
      case 'desbloqueo': {
        title = 'Lo que desbloquea cada nivel';
        lines = UNLOCK_LEVELS.map((l) => `${lvl >= l ? '✓' : '🔒'} Nivel ${l}: ${UNLOCKS[l].map(nameOf).join(', ')}`);
        break;
      }
      case 'oro':
        title = 'Oro pasivo';
        lines = [`+${pct(C.gold * lvl + capitalPerks(lvl).gold)} gracias al ayuntamiento (+${pct(C.gold)} por nivel).`];
        break;
      case 'murallas':
        title = 'Murallas';
        lines = [`Conquistar dentro de ellas cuesta ×${dec(game.wallDefense(human))} de tiempo y bajas, una vez vaciado el banco.`];
        break;
      case 'banco':
        title = 'Banco de tropas';
        lines = [`${fmtTroops(cap?.bank || 0)} guardadas de ${fmtTroops(game.bankCap(human))}.`, 'Mientras tenga tropas, nadie entra en la zona de tu capital.'];
        break;
      case 'guardar':
        title = 'Guardar (X)';
        lines = ['Mete el 25 % de tus soldados en el banco. No atacan ni frenan tu regeneración.'];
        break;
      case 'sacar':
        title = 'Retirar (Mayús + X)';
        lines = ['Devuelve todo el banco a tus soldados al momento.'];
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
