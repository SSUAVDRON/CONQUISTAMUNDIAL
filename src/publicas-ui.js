// Partida pública de la portada: vive en la parte del mapa del cartel de
// inicio (a la derecha de la línea dorada; en el móvil, debajo de los
// botones). Se ve una cada vez, con un minuto para entrar: su modalidad, el
// nombre del mapa, naciones y dificultad, reglas al azar, cuántos hay dentro y
// la cuenta atrás. El mapa de detrás va a su región (lo mueve home.js con
// onLobby). Pulsar en cualquier parte de la zona (o «Unirse») te mete en su
// sala y la zona pasa a «Estás dentro» con
// los jugadores que hay; puedes moverte por el menú mientras (el aviso
// flotante lo recuerda) y la partida empieza sola a su hora.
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
function icon(d, { fill = false } = {}) {
  const s = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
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
const PEOPLE = 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM2.8 19.5c.3-3.4 2.9-5.6 6.2-5.6s5.9 2.2 6.2 5.6M16 4.8a3 3 0 0 1 0 5.8M18.2 13.9c1.8.7 2.9 2.6 3 5.6';
/** Circunferencia del anillo de la cuenta atrás (r = 25). */
const RING = 2 * Math.PI * 25;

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
    this.bar = box.querySelector('#pub-barra');
    this.onJoin = onJoin;
    this.onLeave = onLeave;
    this.onLobby = onLobby || null;
    this.onUpcoming = onUpcoming || null;
    this.visible = visible || (() => true);
    this.onTick = onTick || null;
    this.counts = new Map();
    this.online = null; // jugadores en el vestíbulo (o null si no se sabe)
    this.net = 'connecting';
    this.joined = null; // { sala, lobby, estado, status }
    this.lobby = null; // la que se ve
    this.refs = null;
    this._upcoming = null;
    this._timer = 0;
    // Toda la zona (el mapa y la ficha) se pulsa para entrar; el botón sigue
    // ahí para el teclado y como aviso de que se puede
    box.addEventListener('click', (e) => {
      if (e.target.closest('button, a, input, select')) return;
      if (this._canJoin()) this.onJoin?.(this.lobby.id);
    });
  }

  /** ¿Se puede entrar ya en la que se ve? (no estás en ninguna, hay red y aún hay tiempo) */
  _canJoin(now = Date.now()) {
    return !!this.lobby && !this.joined && this.net !== null && this.lobby.startsAt - now > PUBLIC_CUTOFF_MS;
  }

  /** Cuántos hay en cada partida (Map id → { jugadores }) y en línea ahora. */
  setCounts(counts, online = null) {
    this.counts = counts || new Map();
    this.online = online;
    this.update();
  }

  /** Estado de la conexión ('connecting' | tipo de transporte | null = sin red). */
  setNet(kind) {
    this.net = kind;
    this.box.classList.toggle('sin-red', kind === null);
    this.update();
  }

  /** Tu partida pública (o null al salir o empezar). */
  setRoom(sala, lobby, { estado = 'dentro', status = '' } = {}) {
    const was = !!this.joined;
    this.joined = sala && lobby ? { sala, lobby, estado, status } : null;
    const want = this._lobby();
    if (want.id !== this.lobby?.id || was !== !!this.joined) this.render(want);
    else this.update();
  }

  start() {
    if (this._timer) return;
    this.render();
    this._timer = setInterval(() => this.tick(), 500);
  }

  stop() {
    clearInterval(this._timer);
    this._timer = 0;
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
    const chips = lobby.variants.length
      ? lobby.variants.map((v) => el('span', { class: `pub-chip v-${v.id}`, title: v.largo, text: v.corto }))
      : [el('span', { class: 'pub-chip v-clasico', title: 'Las reglas de siempre', text: 'Reglas clásicas' })];
    // Anillo de la cuenta atrás: se vacía en el minuto que hay para entrar
    const ring = svgEl('svg', { viewBox: '0 0 60 60', 'aria-hidden': 'true' });
    ring.append(svgEl('circle', { class: 'pub-anillo-fondo', cx: 30, cy: 30, r: 25 }));
    refs.arco = svgEl('circle', { class: 'pub-anillo', cx: 30, cy: 30, r: 25, 'stroke-dasharray': RING.toFixed(2), transform: 'rotate(-90 30 30)' });
    ring.append(refs.arco);
    refs.reloj = el('b', { class: 'pub-reloj-num' });
    refs.relojBox = el('div', { class: 'pub-reloj', role: 'timer', title: 'Tiempo para entrar: a su hora empieza con los que haya' }, ring, refs.reloj);
    refs.btn = el(
      'button',
      {
        type: 'button',
        class: joined ? 'pub-salir' : 'pub-unirse principal',
        'aria-label': joined ? `Salir de la partida de ${lobby.mapaNombre}` : `Unirse a ${lobby.nombre} en ${lobby.mapaNombre}`,
        onclick: () => (this.joined?.lobby.id === lobby.id ? this.onLeave?.() : this.onJoin?.(lobby.id)),
      },
      joined ? 'Salir' : 'Unirse',
    );
    refs.gente = el('span', { class: 'pub-gente-txt' });
    refs.avatares = el('span', { class: 'pub-avatares', 'aria-hidden': 'true' });
    refs.estado = el('small', { class: 'pub-estado', 'aria-live': 'polite' });
    this.body.replaceChildren(
      el('div', { class: 'pub-modo' }, icon(LANE_ICONS[lobby.lane] || LANE_ICONS.mundial, { fill: lobby.lane === 'relampago' }), el('span', { text: lobby.nombre })),
      el('h2', { class: 'pub-mapa', id: 'pub-mapa', text: lobby.mapaNombre }),
      el('p', { class: 'pub-datos', text: `${lobby.bots} naciones · ${lobby.dificultadNombre} · hasta ${lobby.plazas} jugadores` }),
      el('div', { class: 'pub-chips' }, ...chips),
      el('div', { class: 'pub-accion' }, refs.relojBox, el('div', { class: 'pub-accion-der' }, refs.btn, el('span', { class: 'pub-gente' }, icon(PEOPLE), refs.avatares, refs.gente))),
      refs.estado,
      el('p', { class: 'pub-pie', text: 'Sin rango · reglas al azar · si a su hora no hay nadie más, contra la IA' }),
    );
    this.refs = refs;
    if (changed) {
      // La nueva entra con su animación (y el mapa de detrás va a su región)
      this.body.classList.remove('cambia');
      void this.body.offsetWidth;
      this.body.classList.add('cambia');
    }
    this.onLobby?.(lobby);
    this.update();
  }

  /** Cifras vivas: cuenta atrás, anillo, barra, jugadores y estado de la tuya. */
  update() {
    const lobby = this.lobby;
    const r = this.refs;
    if (!lobby || !r) return;
    const now = Date.now();
    const left = Math.max(0, lobby.startsAt - now);
    const joined = this.joined?.lobby.id === lobby.id ? this.joined : null;
    const st = joined && !joined.sala.observer ? joined.sala.status() : null;
    const n = st ? st.total : this.counts.get(lobby.id)?.jugadores || 0;
    const frac = Math.max(0, Math.min(1, left / PUBLIC_PERIOD_MS));
    setText(r.reloj, countdownText(left));
    r.arco.setAttribute('stroke-dashoffset', (RING * (1 - frac)).toFixed(2));
    r.relojBox.classList.toggle('pronto', left <= 10000);
    if (this.bar) this.bar.style.transform = `scaleX(${frac.toFixed(4)})`;
    this.box.classList.toggle('con-gente', n > 0);
    // Jugadores: en la tuya, sus iniciales con su color; si no, la cifra del vestíbulo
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
    setText(r.gente, n > 0 ? `${n}/${lobby.plazas} dentro` : this.net === null ? 'Sin conexión' : 'Sé el primero en entrar');
    // La tuya: entrando, esperando o empezando
    let estado = '';
    if (joined) {
      if (joined.estado === 'entrando') estado = 'Entrando en la sala…';
      else if (joined.estado === 'cuenta') estado = '¡Empieza ya!';
      else if (joined.status) estado = joined.status;
      else if (n <= 1) estado = 'Estás dentro. Si no viene nadie más, juegas contra la IA.';
      else estado = `Estás dentro con ${n - 1} ${n - 1 === 1 ? 'jugador más' : 'jugadores más'}.`;
    }
    setText(r.estado, estado);
    r.estado.hidden = !estado;
    this.box.classList.toggle('entrando', !!joined && joined.estado === 'entrando');
    this.box.classList.toggle('empieza', !!joined && joined.estado === 'cuenta');
    this.box.classList.toggle('se-puede', this._canJoin(now));
    // Sin tiempo para entrar (los últimos segundos) o sin red: el botón espera a la siguiente
    if (!joined) {
      const closed = left <= PUBLIC_CUTOFF_MS;
      r.btn.disabled = closed || this.net === null;
      setText(r.btn, closed ? 'Empezando…' : 'Unirse');
    }
    const red = this.box.querySelector('#pub-red');
    if (this.online != null) setText(red, `${this.online} en línea`);
    red.hidden = this.online == null;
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
