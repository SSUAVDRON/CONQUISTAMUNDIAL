// Panel «Partidas públicas» de la portada (en el ordenador, el tercio derecho
// del héroe, sobre el mapa; en el móvil, debajo de los botones). Tres
// tarjetas, una por carril (src/publicas.js): miniatura del mapa, naciones y
// dificultad, reglas al azar, cuántos esperan y cuánto falta para empezar.
// «Unirse» te mete en su sala y la tarjeta pasa a «Estás dentro» con los
// jugadores que hay; puedes moverte por el menú mientras (el aviso flotante
// lo recuerda) y la partida empieza sola a su hora.
import { PUBLIC_PERIOD_MS, countdownText, publicSchedule } from './publicas.js';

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
function icon(d, { fill = false } = {}) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  if (fill) p.setAttribute('fill', 'currentColor');
  else {
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '1.9');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
  }
  s.append(p);
  return s;
}

/** Icono de cada carril. */
const LANE_ICONS = {
  // Globo con meridianos
  mundial: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3c2.6 2.5 3.8 5.5 3.8 9s-1.2 6.5-3.8 9M12 3c-2.6 2.5-3.8 5.5-3.8 9s1.2 6.5 3.8 9',
  // Bandera clavada en un mapa plegado
  continental: 'M3 6.5l5-2.5 8 3 5-2.5v13l-5 2.5-8-3-5 2.5zM8 4v13M16 7v13',
  // Rayo
  relampago: 'M13.5 2.5L4.5 13.5h6l-1 8 9-11h-6z',
};
const CLOCK = 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17zM12 7.5V12l3 2';
const PEOPLE = 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM2.8 19.5c.3-3.4 2.9-5.6 6.2-5.6s5.9 2.2 6.2 5.6M16 4.8a3 3 0 0 1 0 5.8M18.2 13.9c1.8.7 2.9 2.6 3 5.6';
const CHECK = 'M5 12.5l4.2 4.2L19 7';

/** Color de fondo legible para la inicial de un jugador. */
function safeColor(c) {
  return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#5b6b88';
}

export class PublicasUI {
  /**
   * @param box   el <aside id="publicas">
   * @param opts  { onJoin(id), onLeave(), thumb(mapa, ancho) → canvas, visible() → bool, onTick() cada medio segundo }
   */
  constructor(box, { onJoin, onLeave, thumb, visible, onTick } = {}) {
    this.box = box;
    this.list = box.querySelector('#pub-lista');
    this.onJoin = onJoin;
    this.onLeave = onLeave;
    this.thumb = thumb;
    this.visible = visible || (() => true);
    this.onTick = onTick || null;
    this.counts = new Map();
    this.online = null; // jugadores en el vestíbulo (o null si no se sabe)
    this.net = 'connecting';
    this.joined = null; // { sala, lobby, estado, status }
    this.cards = new Map(); // carril → { li, lobby, refs }
    this._timer = 0;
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
    const before = this.joined?.lobby?.id;
    this.joined = sala && lobby ? { sala, lobby, estado, status } : null;
    if (before !== this.joined?.lobby?.id) this.render();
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

  /** Cada medio segundo: si ha cambiado alguna partida, la tarjeta nueva; si no, solo las cifras. */
  tick() {
    this.onTick?.();
    if (!this.visible() && !this.joined) return;
    const lobbies = this._lobbies();
    if (lobbies.some((l) => this.cards.get(l.lane)?.lobby.id !== l.id)) this.render(lobbies);
    else this.update(lobbies);
  }

  /** Las que se enseñan: el calendario, con la tuya en su carril mientras esperas. */
  _lobbies(now = Date.now()) {
    const list = publicSchedule(now);
    const mine = this.joined?.lobby;
    return mine ? list.map((l) => (l.lane === mine.lane ? mine : l)) : list;
  }

  render(lobbies = this._lobbies()) {
    const keep = new Set();
    lobbies.forEach((lobby, i) => {
      keep.add(lobby.lane);
      const old = this.cards.get(lobby.lane);
      if (old && old.lobby.id === lobby.id && old.joined === (this.joined?.lobby.id === lobby.id)) return;
      const card = this._card(lobby);
      this.cards.set(lobby.lane, card);
      if (old) {
        old.li.replaceWith(card.li);
        card.li.classList.add('entra');
      } else this.list.append(card.li);
      card.li.style.setProperty('--i', i);
    });
    for (const [lane, c] of this.cards) if (!keep.has(lane)) (c.li.remove(), this.cards.delete(lane));
    this.update(lobbies);
  }

  _card(lobby) {
    const joined = this.joined?.lobby.id === lobby.id;
    const refs = {};
    const art = el('span', { class: 'pub-arte', 'aria-hidden': 'true' });
    if (this.thumb) {
      try {
        art.append(this.thumb(lobby.mapa, 240));
      } catch {
        /* sin miniatura: el degradado basta */
      }
    }
    const chips = lobby.variants.length
      ? lobby.variants.map((v) => el('span', { class: `pub-chip v-${v.id}`, title: v.largo, text: v.corto }))
      : [el('span', { class: 'pub-chip v-clasico', title: 'Las reglas de siempre', text: 'Reglas clásicas' })];
    refs.reloj = el('b', { class: 'pub-reloj-num', text: '' });
    refs.relojBox = el('span', { class: 'pub-reloj', title: 'Empieza a su hora con los que haya' }, icon(CLOCK), refs.reloj);
    refs.gente = el('span', { class: 'pub-gente-txt' });
    refs.avatares = el('span', { class: 'pub-avatares', 'aria-hidden': 'true' });
    refs.estado = el('small', { class: 'pub-estado' });
    refs.barra = el('i');
    refs.btn = el('button', {
      type: 'button',
      class: joined ? 'pub-salir' : 'pub-unirse',
      'aria-label': joined ? `Salir de ${lobby.nombre}` : `Unirse a ${lobby.nombre} en ${lobby.mapaNombre}`,
      onclick: (e) => {
        e.stopPropagation();
        if (this.joined?.lobby.id === lobby.id) this.onLeave?.();
        else this.onJoin?.(lobby.id);
      },
    }, joined ? 'Salir' : 'Unirse');
    const li = el(
      'li',
      { class: `pub-tarjeta carril-${lobby.lane}${joined ? ' dentro' : ''}`, 'data-id': lobby.id },
      art,
      el('span', { class: 'pub-brillo', 'aria-hidden': 'true' }),
      el(
        'div',
        { class: 'pub-cuerpo' },
        el('div', { class: 'pub-fila' }, el('span', { class: 'pub-carril' }, icon(LANE_ICONS[lobby.lane] || LANE_ICONS.mundial, { fill: lobby.lane === 'relampago' }), lobby.nombre), refs.relojBox),
        el('strong', { class: 'pub-mapa', text: lobby.mapaNombre }),
        el('small', { class: 'pub-datos', text: `${lobby.bots} naciones · ${lobby.dificultadNombre} · ${lobby.plazas} plazas` }),
        el('div', { class: 'pub-chips' }, ...chips),
        el('div', { class: 'pub-fila pub-pie-tarjeta' }, el('span', { class: 'pub-gente' }, icon(PEOPLE), refs.avatares, refs.gente), refs.btn),
        refs.estado,
      ),
      el('span', { class: 'pub-barra', 'aria-hidden': 'true' }, refs.barra),
    );
    // Toda la tarjeta se puede pulsar para unirse (el botón, para salir)
    if (!joined) li.addEventListener('click', () => this.onJoin?.(lobby.id));
    return { li, lobby, refs, joined };
  }

  /** Cifras vivas: cuenta atrás, barra, jugadores y estado de la tuya. */
  update(lobbies = null) {
    const now = Date.now();
    const list = lobbies || [...this.cards.values()].map((c) => c.lobby);
    let total = 0;
    for (const lobby of list) {
      const c = this.cards.get(lobby.lane);
      if (!c || c.lobby.id !== lobby.id) continue;
      const left = lobby.startsAt - now;
      const joined = this.joined?.lobby.id === lobby.id ? this.joined : null;
      const st = joined && !joined.sala.observer ? joined.sala.status() : null;
      const n = st ? st.total : this.counts.get(lobby.id)?.jugadores || 0;
      total += n;
      setText(c.refs.reloj, countdownText(left));
      c.refs.relojBox.classList.toggle('pronto', left <= 15000);
      const frac = Math.max(0, Math.min(1, 1 - left / PUBLIC_PERIOD_MS));
      c.refs.barra.style.transform = `scaleX(${frac.toFixed(4)})`;
      c.li.classList.toggle('con-gente', n > 0);
      // Jugadores: en la tuya, sus iniciales con su color; en las demás, la cifra
      if (st) {
        const key = st.players.map((p) => `${p.peer}:${p.name}:${p.color}`).join('|');
        if (c._avKey !== key) {
          c._avKey = key;
          const shown = st.players.slice(0, 6);
          c.refs.avatares.replaceChildren(
            ...shown.map((p) => el('i', { class: p.isMe ? 'yo' : '', style: `--c:${safeColor(p.color)}`, title: p.name, text: (p.name || '?').trim().charAt(0).toUpperCase() })),
            ...(st.players.length > shown.length ? [el('i', { class: 'mas', text: `+${st.players.length - shown.length}` })] : []),
          );
        }
      } else if (c._avKey !== '') {
        c._avKey = '';
        c.refs.avatares.replaceChildren();
      }
      setText(c.refs.gente, n > 0 ? `${n}/${lobby.plazas}` : this.net === null ? 'Sin conexión' : 'Sé el primero');
      // La tuya: entrando, esperando o empezando
      let estado = '';
      if (joined) {
        if (joined.estado === 'entrando') estado = 'Entrando en la sala…';
        else if (joined.estado === 'cuenta') estado = '¡Empieza ya!';
        else if (joined.status) estado = joined.status;
        else if (n <= 1) estado = 'Esperando a más jugadores. Si no viene nadie, contra la IA.';
        else estado = `Estás dentro con ${n - 1} ${n - 1 === 1 ? 'jugador más' : 'jugadores más'}. Empieza a su hora.`;
      }
      setText(c.refs.estado, estado);
      c.refs.estado.hidden = !estado;
      c.li.classList.toggle('entrando', !!joined && joined.estado === 'entrando');
      c.li.classList.toggle('empieza', !!joined && joined.estado === 'cuenta');
      c.refs.btn.disabled = !joined && (left <= 0 || this.net === null);
    }
    if (this.online != null) setText(this.box.querySelector('#pub-red'), `${this.online} en línea`);
    this.box.querySelector('#pub-red').hidden = this.online == null;
    this._total = total;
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
