// Ficha de la reserva del ayuntamiento (el banco de tropas), plan de pulido
// P0-01. Una sola ficha, se abra desde el ayuntamiento o desde las tropas de
// la barra de arriba: soldados disponibles y guardados por separado, la
// ocupación, guardar o retirar una cantidad con su vista previa (disponibles,
// reserva y próximo envío) y el resultado real de la orden, no una animación.
// Las cifras y los motivos salen del motor (game.bankStatus/bankPreview):
// aquí solo se pinta y se escucha.

import { fmtTroops, hudSnapshot } from './format.js';
import { FICHA_ICONS } from './ficha-ui.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (x) => `${Math.round(x * 100)} %`;
/** Tiempo máximo para ver aplicada una orden (luego se avisa y se puede repetir). */
const PENDING_MS = 4000;

export class ReservaUI {
  /** @param handlers { onOrder(op, amount) → seq|null } */
  constructor(handlers) {
    this.h = handlers;
    this.el = $('reserva');
    this.op = 'in';
    this.f = 0.25; // parte de lo máximo (guardar: de los disponibles que caben; retirar: de lo guardado)
    this.pending = null; // { seq, op, at }
    this.result = null; // { text, kind, at }
    this._k = {};
    this._opener = null;
    $('rs-ic').innerHTML = FICHA_ICONS.banco;
    $('rs-cerrar').addEventListener('click', () => this.close());
    for (const b of this.el.querySelectorAll('.rs-modo [data-op]')) {
      b.addEventListener('click', () => this.setOp(b.dataset.op));
    }
    $('rs-rango').addEventListener('input', (e) => {
      this.f = Number(e.target.value) / 100;
      this._k = {};
    });
    for (const b of this.el.querySelectorAll('.rs-rapidos [data-f]')) {
      b.addEventListener('click', () => {
        this.f = Number(b.dataset.f);
        $('rs-rango').value = Math.round(this.f * 100);
        this._k = {};
      });
    }
    $('rs-ok').addEventListener('click', () => this._confirm());
    // Las teclas dentro de la ficha no llegan al mapa ni a los atajos; Escape la cierra
    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
      e.stopPropagation();
    });
    // Los gestos sobre la ficha no mueven la cámara ni atacan
    for (const ev of ['pointerdown', 'wheel', 'touchstart']) this.el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  }

  get isOpen() {
    return !this.el.hidden;
  }

  /** ¿Hay una orden enviada que aún no se ha aplicado? (los atajos esperan) */
  busy() {
    return !!this.pending && performance.now() - this.pending.at < PENDING_MS;
  }

  open(op = null, opener = null) {
    if (op) this.setOp(op);
    this._opener = opener || document.activeElement;
    if (!this.isOpen) {
      this.el.hidden = false;
      this.el.classList.remove('entra');
      void this.el.offsetWidth;
      this.el.classList.add('entra');
    }
    this._k = {};
    this._expanded(true);
    // El foco va a la acción (sin desplazar la página)
    requestAnimationFrame(() => $('rs-ok').focus({ preventScroll: true }));
  }

  close() {
    if (!this.isOpen) return;
    this.el.hidden = true;
    this._expanded(false);
    // El foco vuelve a la partida (o a quien la abrió)
    const back = this._opener;
    this._opener = null;
    if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
    else document.activeElement?.blur?.();
  }

  toggle(op = null, opener = null) {
    if (this.isOpen && (!op || op === this.op)) this.close();
    else this.open(op, opener);
  }

  setOp(op) {
    this.op = op === 'out' ? 'out' : 'in';
    for (const b of this.el.querySelectorAll('.rs-modo [data-op]')) b.setAttribute('aria-selected', b.dataset.op === this.op ? 'true' : 'false');
    this.el.dataset.op = this.op;
    // Retirar empieza por todo; guardar, por el 25 % (lo mismo que la tecla X)
    this.f = this.op === 'out' ? 1 : 0.25;
    $('rs-rango').value = Math.round(this.f * 100);
    this._k = {};
  }

  /** Una orden enviada desde fuera (las teclas X y Mayús+X). */
  sent(seq, op) {
    if (seq == null) return;
    this.pending = { seq, op, at: performance.now() };
    this.result = null;
    this._k = {};
  }

  _expanded(on) {
    for (const id of ['ayto-reserva', 'bs-reserva']) $(id)?.setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  _confirm() {
    if (this.busy() || !this._last) return;
    const { status } = this._last;
    const max = this.op === 'out' ? status.maxWithdraw : status.maxDeposit;
    const amount = Math.max(0, Math.round(max * this.f));
    if (amount < 1) return;
    const seq = this.h.onOrder?.(this.op, amount);
    if (seq != null) this.sent(seq, this.op);
  }

  /** Cada fotograma de la partida (barato: solo toca el DOM si algo cambia). */
  update(game, human, ratio) {
    if (!game || !human) return;
    // La respuesta del motor a la orden pendiente
    const last = human.bankLast;
    if (this.pending && last && last.seq != null && last.seq >= this.pending.seq) {
      this.result = last.reason
        ? { text: last.reason, kind: 'error', at: performance.now() }
        : { text: `${last.op === 'out' ? 'Retirados' : 'Guardados'} ${fmtTroops(last.amount)} soldados${last.requested && last.amount < last.requested ? ` (${last.op === 'out' ? 'solo había' : 'solo cabían'} ${fmtTroops(last.amount)})` : ''}`, kind: 'ok', at: performance.now() };
      this.pending = null;
      this._k = {};
    } else if (this.pending && !this.busy()) {
      this.result = { text: 'No llegó la respuesta: comprueba la conexión y vuelve a intentarlo', kind: 'error', at: performance.now() };
      this.pending = null;
      this._k = {};
    }
    if (!this.isOpen) return;
    const status = game.bankStatus(human);
    const max = this.op === 'out' ? status.maxWithdraw : status.maxDeposit;
    const amount = Math.max(0, Math.round(max * this.f));
    const pv = game.bankPreview(human, this.op, amount);
    this._last = { status, pv };
    const lvl = human.capital ? human.capital.up || 0 : 0;
    const showResult = !!this.result && performance.now() - this.result.at < 6000;
    const key = [status.available, status.reserve, status.capacity, this.op, this.f, Math.round((ratio || 0) * 100), status.depositReason, status.withdrawReason, lvl, this.busy() ? 1 : 0, showResult ? this.result.text : '', game.phase].join('|');
    if (this._k.all === key) return;
    this._k.all = key;
    $('rs-sub').textContent = status.placed ? `Banco de tropas · Ayuntamiento Nv. ${lvl}` : 'Banco de tropas · sin ayuntamiento';
    $('rs-disp').textContent = fmtTroops(status.available);
    $('rs-res').textContent = fmtTroops(status.reserve);
    $('rs-cap').textContent = fmtTroops(status.capacity);
    $('rs-pct').textContent = `${pct(status.fill)} ocupado`;
    $('rs-relleno').style.width = `${(status.fill * 100).toFixed(1)}%`;
    // En la barra, lo que cambia con la orden (verde si entra, ámbar si sale)
    const cap = Math.max(1, status.capacity);
    const from = Math.min(status.reserve, pv.reserve) / cap;
    const span = Math.abs(pv.reserve - status.reserve) / cap;
    const chg = $('rs-cambio');
    chg.style.left = `${Math.min(100, from * 100).toFixed(1)}%`;
    chg.style.width = `${Math.min(100 - Math.min(100, from * 100), span * 100).toFixed(1)}%`;
    $('rs-num').textContent = fmtTroops(pv.amount);
    $('rs-rango').disabled = max < 1;
    $('rs-ayuda-trab').hidden = !status.workers;
    // Vista previa: disponibles, reserva y próximo envío, antes → después
    const r = Math.min(1, Math.max(0, ratio || 0));
    const sendNow = hudSnapshot(status.available, r).envio;
    const sendAfter = hudSnapshot(pv.available, r).envio;
    const row = (label, a, b, extra = '') => `<div class="rs-fila"><dt>${esc(label)}</dt><dd><span>${esc(a)}</span><i aria-hidden="true">→</i><b>${esc(b)}</b>${extra}</dd></div>`;
    let html = row('Disponibles', fmtTroops(status.available), fmtTroops(pv.available));
    html += row('En reserva', fmtTroops(status.reserve), fmtTroops(pv.reserve), `<small> de ${esc(fmtTroops(status.capacity))}</small>`);
    html += row(`Próximo envío (${Math.round(r * 100)} %)`, fmtTroops(sendNow), fmtTroops(sendAfter));
    if (status.workers) html += row('Trabajadores', fmtTroops(Math.floor(human.workers || 0)), fmtTroops(pv.workers));
    $('rs-previa').innerHTML = html;
    // Botón: la acción con su cantidad, o deshabilitado con su motivo
    const reason = this.op === 'out' ? status.withdrawReason : status.depositReason;
    const ok = $('rs-ok');
    const busy = this.busy();
    ok.disabled = !!reason || pv.amount < 1 || busy;
    ok.textContent = busy ? (this.op === 'out' ? 'Retirando…' : 'Guardando…') : reason ? (this.op === 'out' ? 'Retirar' : 'Guardar') : `${this.op === 'out' ? 'Retirar' : 'Guardar'} ${fmtTroops(pv.amount)}`;
    const st = $('rs-estado');
    if (reason) {
      st.textContent = reason;
      st.className = 'rs-estado aviso';
    } else if (showResult) {
      st.textContent = `${this.result.kind === 'ok' ? '✓ ' : ''}${this.result.text}`;
      st.className = `rs-estado ${this.result.kind === 'ok' ? 'bien' : 'aviso'}`;
    } else {
      st.textContent = pv.amount < 1 ? 'Elige cuántos' : this.op === 'out' ? 'Vuelven a tus soldados disponibles al momento.' : 'Salen de tus soldados disponibles al momento.';
      st.className = 'rs-estado';
    }
    for (const b of this.el.querySelectorAll('.rs-rapidos [data-f]')) b.classList.toggle('activo', Math.abs(Number(b.dataset.f) - this.f) < 0.001);
  }
}
