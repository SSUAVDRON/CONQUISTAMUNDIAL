// Partida pública de la portada, como un cartel: de fondo, el relieve de su
// mapa (lo pinta src/portada.js; home.js lo cambia con onLobby) y abajo sus
// datos: «Únete a la siguiente partida», el nombre del mapa con su modalidad
// y sus reglas, cuántos hay dentro (con su barra) y, a la derecha, un anillo
// grande con los segundos que faltan. Se ve una cada vez, con un minuto para
// entrar. Pulsar en cualquier parte de la tarjeta te mete en su sala y pasa a
// «Estás dentro» (la tarjeta se enciende en dorado) con los jugadores que
// hay; pulsarla otra vez te saca, sin botón de por medio (para el teclado hay
// un botón «Unirse»/«Salir» que solo se ve al llegar a él). Puedes moverte
// por el menú mientras (el aviso flotante lo recuerda) y la partida empieza
// sola a su hora.
import { frase } from './idioma.js';
import { PUBLIC_CUTOFF_MS, PUBLIC_PERIOD_MS, countdownText, publicLobby, publicNow } from './publicas.js';

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c != null && c !== false) e.append(c);
  return e;
}

const SVG = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
function icon(d, { fill = false, cls = '' } = {}) {
  const s = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  if (cls) s.setAttribute('class', cls);
  s.append(svgEl('path', fill ? { d, fill: 'currentColor' } : { d, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  return s;
}

/** Icono de cada modalidad. */
const LANE_ICONS = {
  // Globo con meridianos
  mundial: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3c2.6 2.5 3.8 5.5 3.8 9s-1.2 6.5-3.8 9M12 3c-2.6 2.5-3.8 5.5-3.8 9s1.2 6.5 3.8 9',
  // Mapa plegado
  continental: 'M3 6.5l5-2.5 8 3 5-2.5v13l-5 2.5-8-3-5 2.5zM8 4v13M16 7v13',
  // Rayo
  relampago: 'M13.5 2.5L4.5 13.5h6l-1 8 9-11h-6z',
};
/** Nombre corto de cada modalidad, para su etiqueta. */
const LANE_SHORT = { mundial: 'Mundial', continental: 'Continental', relampago: 'Relámpago' };
const PEOPLE = 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM2.8 19.5c.3-3.4 2.9-5.6 6.2-5.6s5.9 2.2 6.2 5.6M16 4.8a3 3 0 0 1 0 5.8M18.2 13.9c1.8.7 2.9 2.6 3 5.6';
const CHEVRON = 'M9 5l7 7-7 7';
const CHECK = 'M5 12.6l4.6 4.6L19 7.4';
/**
 * Entre dos pulsaciones de la tarjeta que cuentan: un doble toque (o el
 * segundo clic de un doble clic) no deshace lo que acaba de hacer el primero.
 */
export const TAP_GUARD_MS = 450;

/**
 * Qué hace pulsar la tarjeta: 'salir' si estás dentro, 'entrar' si se puede
 * entrar en la que se ve, y nada (null) si no toca o si es un doble toque.
 */
export function tapAction({ joined = false, canJoin = false, sinceLast = Infinity } = {}) {
  if (sinceLast < TAP_GUARD_MS) return null;
  if (joined) return 'salir';
  return canJoin ? 'entrar' : null;
}
/** Cuántos hay dentro. Sin nadie (o sin saberlo), cuántos caben: «0/16» solo dice que está vacía. */
export function textoGente({ n, plazas, dentro = false, sinRed = false }) {
  if (sinRed && !dentro) return frase('publica.sin-red');
  return n > 0 || dentro ? `${n}/${plazas}` : frase('publica.caben', { n: plazas });
}

/** Desde cuántos conectados se dice la cifra: por debajo cuenta más bien lo contrario de lo que quiere. */
const EN_LINEA_MIN = 5;
/** La etiqueta de la tarjeta: cuántos hay en línea, si se sabe y son unos cuantos. */
export function textoRed(online) {
  return online != null && online >= EN_LINEA_MIN ? frase('publica.en-linea', { n: online }) : frase('publica.en-directo');
}

/** Circunferencia del anillo de la cuenta atrás (r = 44 en un lienzo de 100). */
const RING = 2 * Math.PI * 44;

/** Color de fondo legible para la inicial de un jugador. */
function safeColor(c) {
  return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#5b6b88';
}

export class PublicasUI {
  /**
   * @param box   la <section id="publicas">
   * @param opts  { onJoin(id), onLeave(), onLobby(partida) al cambiar la que se ve,
   *                onUpcoming(partida) unos segundos antes de que salga la siguiente,
   *                visible() → bool, onTick() cada medio segundo }
   */
  constructor(box, { onJoin, onLeave, onLobby, onUpcoming, visible, onTick } = {}) {
    this.box = box;
    this.body = box.querySelector('#pub-cuerpo');
    this.onJoin = onJoin;
    this.onLeave = onLeave;
    this.onLobby = onLobby || null;
    this.onUpcoming = onUpcoming || null;
    this.visible = visible || (() => true);
    this.onTick = onTick || null;
    this.counts = new Map();
    this.online = null; // jugadores en el vestíbulo (o null si no se sabe)
    this.net = 'reposo'; // (ver red-uso.js: sin conectar hasta que se pulsa)
    this.joined = null; // { sala, lobby, estado, status }; sin sala mientras se conecta
    this.lobby = null; // la que se ve
    this.refs = null;
    this._upcoming = null;
    this._timer = 0;
    this._tapAt = -Infinity;
    // Toda la tarjeta (el mapa y los datos) se pulsa: entra y, si ya estás
    // dentro, sale. El botón queda para el teclado y los lectores de pantalla
    box.addEventListener('click', (e) => {
      if (e.target.closest('button, a, input, select')) return;
      this._tap();
    });
  }

  /** Pulsar la tarjeta: te apunta o te quita (ver `tapAction`). */
  _tap(now = performance.now()) {
    const what = tapAction({ joined: !!this.joined, canJoin: this._canJoin(), sinceLast: now - this._tapAt });
    if (!what) return;
    this._tapAt = now;
    if (what === 'salir') this.onLeave?.();
    else this.onJoin?.(this.lobby.id);
  }

  /** ¿Se puede entrar ya en la que se ve? (no estás en ninguna y aún hay tiempo; la conexión se hace al entrar) */
  _canJoin(now = Date.now()) {
    return !!this.lobby && !this.joined && this.lobby.startsAt - now > PUBLIC_CUTOFF_MS;
  }

  /** Cuántos hay en cada partida (Map id → { jugadores }) y en línea ahora. */
  setCounts(counts, online = null) {
    this.counts = counts || new Map();
    this.online = online;
    this.update();
  }

  /** Estado de la conexión ('reposo' | 'connecting' | tipo de transporte | null = se ha intentado y no hay). */
  setNet(kind) {
    this.net = kind;
    this.box.classList.toggle('sin-red', kind === null);
    this.update();
  }

  /** Tu partida pública (o null al salir o empezar). Sin sala: aún se está conectando. */
  setRoom(sala, lobby, { estado = 'dentro', status = '' } = {}) {
    const was = !!this.joined;
    this.joined = lobby ? { sala, lobby, estado, status } : null;
    const want = this._lobby();
    if (want.id !== this.lobby?.id || was !== !!this.joined) this.render(want);
    else this.update();
  }

  start() {
    if (this._timer) return;
    this.render();
    this._timer = setInterval(() => this.tick(), 500);
    this._ringTimer = setInterval(() => this._ring(), 125);
  }

  stop() {
    clearInterval(this._timer);
    clearInterval(this._ringTimer);
    this._timer = 0;
  }

  /**
   * El anillo de la cuenta atrás, 8 veces por segundo y en pasos de menos de
   * un píxel. Antes avanzaba con una transición continua de medio segundo, y
   * el navegador tenía que repintar el anillo (con su resplandor) en todos
   * los fotogramas mientras se veía la portada.
   */
  _ring() {
    const lobby = this.lobby;
    const r = this.refs;
    if (!lobby || !r || document.hidden || (!this.visible() && !this.joined)) return;
    const frac = Math.max(0, Math.min(1, (lobby.startsAt - Date.now()) / PUBLIC_PERIOD_MS));
    const v = (RING * (1 - frac)).toFixed(2);
    if (v === r.arcoV) return;
    r.arcoV = v;
    r.arco.setAttribute('stroke-dashoffset', v);
  }

  /** Cada medio segundo: si ha cambiado la partida, la nueva; si no, solo las cifras. */
  tick() {
    this.onTick?.();
    if (!this.visible() && !this.joined) return;
    const lobby = this._lobby();
    if (lobby.id !== this.lobby?.id) return this.render(lobby);
    this.update();
    // La siguiente se prepara antes (el mapa de su región se pinta sin prisa)
    const left = lobby.startsAt - Date.now();
    if (left < 15000 && this._upcoming !== lobby.k + 1) {
      this._upcoming = lobby.k + 1;
      this.onUpcoming?.(publicLobby(lobby.k + 1));
    }
  }

  /** La que se ve: la tuya mientras esperas en ella; si no, la que admite gente ahora. */
  _lobby(now = Date.now()) {
    return this.joined?.lobby || publicNow(now);
  }

  render(lobby = this._lobby()) {
    const changed = this.lobby && lobby.id !== this.lobby.id;
    const lane = this.lobby?.lane;
    this.lobby = lobby;
    const joined = this.joined?.lobby.id === lobby.id;
    if (lane !== lobby.lane) {
      this.box.classList.remove('carril-mundial', 'carril-continental', 'carril-relampago');
      this.box.classList.add(`carril-${lobby.lane}`);
    }
    this.box.classList.toggle('dentro', joined);
    const refs = {};
    // Etiquetas: la modalidad, las reglas al azar (o las de siempre) y contra quién
    const chips = [
      el('span', { class: 'pub-chip carril', title: `${lobby.nombre}: ${lobby.lema}` }, icon(LANE_ICONS[lobby.lane] || LANE_ICONS.mundial, { fill: lobby.lane === 'relampago' }), LANE_SHORT[lobby.lane] || lobby.nombre),
      ...(lobby.variants.length
        ? lobby.variants.map((v) => el('span', { class: `pub-chip v-${v.id}`, title: v.largo, text: v.corto }))
        : [el('span', { class: 'pub-chip v-clasico', title: 'Las reglas de siempre', text: 'Clásica' })]),
      el('span', { class: 'pub-chip v-ia', title: `${lobby.bots} naciones de la IA (${lobby.dificultadNombre}); sin rango`, text: `${lobby.bots} naciones` }),
    ];
    // Anillo de la cuenta atrás: se vacía en el minuto que hay para entrar
    const ring = svgEl('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    ring.append(svgEl('circle', { class: 'pub-anillo-fondo', cx: 50, cy: 50, r: 44 }));
    refs.arco = svgEl('circle', { class: 'pub-anillo', cx: 50, cy: 50, r: 44, 'stroke-dasharray': RING.toFixed(2), transform: 'rotate(-90 50 50)' });
    ring.append(refs.arco);
    refs.reloj = el('b', { class: 'pub-reloj-num' });
    refs.relojTxt = el('small', { class: 'pub-reloj-txt' });
    refs.relojBox = el('div', { class: 'pub-reloj', role: 'timer', title: 'Tiempo para entrar: a su hora empieza con los que haya' }, ring, el('span', { class: 'pub-reloj-dentro' }, refs.reloj, refs.relojTxt));
    // «Unirse» o «Salir» para el teclado y los lectores de pantalla (la tarjeta
    // entera ya se pulsa); a la vista, solo la pista de que pulsando sales
    refs.btn = el(
      'button',
      {
        type: 'button',
        class: 'pub-unirse',
        'aria-label': joined ? `Salir de la partida de ${lobby.mapaNombre}` : `Unirse a ${lobby.nombre} en ${lobby.mapaNombre}`,
        onclick: () => (this.joined?.lobby.id === lobby.id ? this.onLeave?.() : this.onJoin?.(lobby.id)),
      },
      joined ? 'Salir' : 'Unirse',
    );
    const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    refs.pista = el('span', { class: 'pub-pista', 'aria-hidden': 'true', text: touch ? 'Toca para salir' : 'Pulsa para salir' });
    refs.aviso = el('span', { class: 'pub-aviso-txt' });
    refs.gente = el('b', { class: 'pub-gente-txt' });
    refs.avatares = el('span', { class: 'pub-avatares', 'aria-hidden': 'true' });
    refs.plazas = el('i');
    refs.estado = el('span', { class: 'pub-estado-txt', 'aria-live': 'polite' });
    refs.estadoBox = el('p', { class: 'pub-estado' }, refs.estado, joined ? refs.pista : null);
    const info = el(
      'div',
      { class: 'pub-info' },
      el('p', { class: 'pub-aviso' }, icon(CHECK, { cls: 'pub-ok' }), refs.aviso, icon(CHEVRON)),
      el('div', { class: 'pub-titulo' }, el('h2', { class: 'pub-mapa', id: 'pub-mapa', text: lobby.mapaNombre }), el('div', { class: 'pub-chips' }, ...chips)),
      el('div', { class: 'pub-gente', title: `Jugadores dentro (hasta ${lobby.plazas}); si a su hora no hay nadie más, contra la IA` }, icon(PEOPLE), refs.gente, refs.avatares, el('span', { class: 'pub-plazas', 'aria-hidden': 'true' }, refs.plazas)),
      refs.estadoBox,
    );
    this.body.replaceChildren(info, refs.relojBox, refs.btn);
    this.refs = refs;
    // La nueva entra con su animación (y el mapa de detrás va a su región);
    // al entrar o salir de la misma, sin repetirla
    this.body.classList.remove('cambia');
    if (changed) {
      void this.body.offsetWidth;
      this.body.classList.add('cambia');
    }
    this.onLobby?.(lobby);
    this.update();
  }

  /** Cifras vivas: cuenta atrás, anillo, jugadores (y su barra) y estado de la tuya. */
  update() {
    const lobby = this.lobby;
    const r = this.refs;
    if (!lobby || !r) return;
    const now = Date.now();
    const left = Math.max(0, lobby.startsAt - now);
    const joined = this.joined?.lobby.id === lobby.id ? this.joined : null;
    const st = joined?.sala && !joined.sala.observer ? joined.sala.status() : null;
    const n = st ? st.total : this.counts.get(lobby.id)?.jugadores || 0;
    const closed = left <= PUBLIC_CUTOFF_MS;
    setText(r.reloj, left >= 60000 ? countdownText(left) : `${Math.ceil(left / 1000)}s`);
    setText(r.relojTxt, joined?.estado === 'cuenta' || left <= 0 ? '¡Ya!' : 'Empieza en');
    this._ring();
    r.relojBox.classList.toggle('pronto', left <= 10000);
    this.box.classList.toggle('con-gente', n > 0);
    // Jugadores: cuántos de cuántos, con su barra; en la tuya, sus iniciales con su color
    setText(r.gente, textoGente({ n, plazas: lobby.plazas, dentro: !!st, sinRed: this.net === null }));
    r.plazas.style.transform = `scaleX(${Math.min(1, n / lobby.plazas).toFixed(4)})`;
    if (st) {
      const key = st.players.map((p) => `${p.peer}:${p.name}:${p.color}`).join('|');
      if (r._avKey !== key) {
        r._avKey = key;
        const shown = st.players.slice(0, 6);
        r.avatares.replaceChildren(
          ...shown.map((p) => el('i', { class: p.isMe ? 'yo' : '', style: `--c:${safeColor(p.color)}`, title: p.name, text: (p.name || '?').trim().charAt(0).toUpperCase() })),
          ...(st.players.length > shown.length ? [el('i', { class: 'mas', text: `+${st.players.length - shown.length}` })] : []),
        );
      }
    } else if (r._avKey !== '') {
      r._avKey = '';
      r.avatares.replaceChildren();
    }
    // Lo de arriba: la invitación o cómo va la tuya
    let aviso = frase('publica.unete');
    let estado = '';
    const entrando = joined?.estado === 'conectando' || joined?.estado === 'entrando';
    if (joined) {
      if (joined.estado === 'conectando') aviso = frase('publica.conectando');
      else if (joined.estado === 'entrando') aviso = frase('publica.entrando');
      else if (joined.estado === 'cuenta') aviso = frase('publica.ya');
      else aviso = frase('publica.dentro');
      if (joined.status) estado = joined.status;
      else if (entrando || joined.estado === 'cuenta') estado = '';
      else if (n <= 1) estado = 'Si no viene nadie más, juegas contra la IA.';
      else estado = `Con ${n - 1} ${n - 1 === 1 ? 'jugador más' : 'jugadores más'}.`;
    } else if (closed) aviso = frase('publica.cerrada');
    else if (this.net === null) aviso = frase('publica.reintenta');
    setText(r.aviso, aviso);
    setText(r.estado, estado);
    r.estadoBox.hidden = !joined;
    this.box.classList.toggle('entrando', entrando);
    this.box.classList.toggle('empieza', !!joined && joined.estado === 'cuenta');
    this.box.classList.toggle('se-puede', this._canJoin(now));
    this.box.classList.toggle('cerrada', !joined && closed);
    // Sin tiempo para entrar (los últimos segundos): el botón espera a la siguiente
    r.btn.disabled = !joined && closed;
    const red = this.box.querySelector('#pub-red');
    setText(red, textoRed(this.online));
  }

  /** Para el aviso flotante: tu partida y cuánto le falta. */
  pill() {
    const j = this.joined;
    if (!j) return null;
    return { texto: `${j.lobby.nombre} · ${j.lobby.mapaNombre}`, tiempo: countdownText(j.lobby.startsAt - Date.now()) };
  }
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}
