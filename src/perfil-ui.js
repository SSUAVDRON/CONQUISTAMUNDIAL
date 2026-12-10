// Perfil (rediseño): la carta de jugador, Resumen (medallas destacadas, rango
// competitivo, cifras, estilo de juego y últimas partidas), Estadísticas
// (rendimiento, gráficas y récords personales), Historial (con filtros), la
// vista previa animada de tu territorio y el perfil público de otro jugador
// (#/jugador/<código>). Lo usa home.js; las cuentas están en perfil-datos.js.
import { drawBuildingReal, drawCapitalEmblem, drawEmblemFramed, PATTERN_FNS } from './icons.js';
import { drawTransport, drawWarship } from './barcos.js';
import { drawMissileSprite } from './fx.js';
import { skinLook } from './skins.js';
import { hexToRgb } from './colors.js';
import { ACHIEVEMENTS, MEDALS_MAX, NAME_COLORS, cleanMedals, hasAchievement, levelInfo, nameColorOf, titleName } from './profile.js';
import { PLACEMENT_GAMES, badgeCanvas, inPlacement, nextGoal, rankOf, seasonName } from './rangos.js';
import { RANGOS, rangoDe, siguienteRango } from './catalogo.js';
import { drawRankBadge } from './arte-progreso.js';
import { mapLabel } from './config.js';
import { formatNumber, formatTime } from './format.js';
import { abrirDialogo, cerrarDialogo, contar, rodar, sinMovimiento, teclasGrupo } from './movimiento.js';
import { drawChart } from './resumen.js';
import { ACH_CATEGORIES, achCategory, attachTip, esc } from './rpg.js';
import { MODE_NAMES, cleanPublic, durationText, filterHistory, gameMode, historyMaps, isWin, performanceStats, personalRecords, placeScore, playStyle, rankedDelta, resultText } from './perfil-datos.js';
import { fetchPublicProfile, profileLink, publicOn } from './social.js';
import { estClass } from './estandartes.js';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) node.setAttribute(k, String(v));
  for (const c of children.flat()) if (c != null) node.append(c);
  return node;
}

// Colores de las gráficas (comprobados contra el fondo oscuro: ver dataviz)
const CHART_GOLD = '#c9921f';
const CHART_BLUE = '#5b87ec';
const pct = (v) => `${Math.round((Number(v) || 0) * 100)} %`;
const dec1 = (v) => (Math.round(v * 10) / 10).toLocaleString('es-ES', { maximumFractionDigits: 1 });
const shortDate = (t) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const dateTime = (t) => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Iconos de las cifras del perfil (16×16, trazo). */
const statIcon = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const STAT_ICONS = {
  bandera: statIcon('M4 14.5V2M4 2.5h8l-2 3 2 3H4'),
  copa: statIcon('M5 2.5h6v3.2a3 3 0 0 1-6 0zM5 3.5H2.8a2.2 2.2 0 0 0 2.4 3M11 3.5h2.2a2.2 2.2 0 0 1-2.4 3M8 8.7v3M5.5 13.5h5'),
  diana: statIcon('M8 14A6 6 0 1 1 8 2a6 6 0 0 1 0 12M8 10.8a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6M8 8.2v-.4'),
  espadas: statIcon('M3 13 11 5M5 14l8-8M10.5 3.5l3-1-1 3M2 11.5l2.5 2.5'),
  mapa: statIcon('M1.8 4 6 2.3l4 1.6 4.2-1.6v9.7L10 13.7l-4-1.6-4.2 1.6zM6 2.3v9.8M10 3.9v9.8'),
  rayo: statIcon('M9 1.5 3.5 9H8l-1 5.5L12.5 7H8z'),
  reloj: statIcon('M8 14A6 6 0 1 1 8 2a6 6 0 0 1 0 12M8 4.8V8l2.3 1.5'),
  castillo: statIcon('M2.5 14V6.5h2v1.8h1.6V6.5h3.8v1.8h1.6V6.5h2V14zM6.5 14v-2.5a1.5 1.5 0 0 1 3 0V14'),
  manos: statIcon('M1.5 7.5 4 5l3 1.5 2.5-1.5 5 2.5M4 5v4l3 3 1.5-1M7 6.5 5.5 8.5l2 1.5M14.5 7.5 12 10l-2 1.5'),
  globo: statIcon('M8 14A6 6 0 1 1 8 2a6 6 0 0 1 0 12M2 8h12M8 2c-2 2-2.6 4-2.6 6S6 12 8 14c2-2 2.6-4 2.6-6S10 4 8 2'),
  podio: statIcon('M1.5 14h13M2.5 14V9.5h3.6V14M6.1 14V6h3.8v8M9.9 14v-6h3.6v6'),
  escudo: statIcon('M8 1.8 13.5 4v4c0 3.2-2.4 5.3-5.5 6.4C4.9 13.3 2.5 11.2 2.5 8V4z'),
};

/** Color de cada categoría de gesta (el de su medalla). */
const MEDAL_COLORS = { conquista: '#e9b955', guerra: '#ff8a70', economia: '#62d394', diplomacia: '#7fb0ff', clasificatoria: '#c79bff', trayectoria: '#d8c9a8' };

/**
 * Rango militar de un nivel (catalogo.js: Recluta… Leyenda), con su color y
 * un galón (uno, dos o tres según lo alto que esté). Va siempre aparte del
 * rango competitivo (la liga de la clasificatoria). Un solo sitio: aquí se
 * cambiará el galón por la insignia dibujada (drawRankBadge, arte-progreso.js).
 */
export function rankChip(level, { compact = false } = {}) {
  const r = rangoDe(level);
  const tier = RANGOS.indexOf(r);
  // La insignia del rango (la misma que en Progreso: arte-progreso.js)
  const ic = el('canvas', { class: 'pf-galon', width: 48, height: 48, 'aria-hidden': 'true' });
  try {
    drawRankBadge(ic.getContext('2d'), 24, 24, 44, tier, r.color);
  } catch {
    /* sin lienzo: queda el nombre del rango */
  }
  const next = siguienteRango(level);
  return el('span', { class: `pf-rango-mil${compact ? ' compacto' : ''}`, style: `--rango:${r.color}`, title: `Rango militar: ${r.nombre} (nivel ${level})${next ? ` · ${next.nombre} en el nivel ${next.desde}` : ''}` }, ic, el('span', { text: r.nombre }));
}

/** Grupo de botones excluyentes (.segmentos con role=radio, como el resto del menú). */
function segmented(options, current, onPick, label) {
  const box = el('div', { class: 'segmentos pf-seg', role: 'radiogroup', 'aria-label': label });
  for (const [value, text] of options) {
    const b = el('button', { type: 'button', role: 'radio', 'aria-checked': String(value === current), text });
    b.addEventListener('click', () => {
      for (const x of box.children) x.setAttribute('aria-checked', String(x === b));
      rodar(box);
      onPick(value);
    });
    box.append(b);
  }
  teclasGrupo(box);
  return box;
}

/** Cabecera de un bloque: título (y una nota o una acción a la derecha). */
function blockHead(title, extra = null, sub = null) {
  return el('header', { class: 'pf-bloque-cab' }, el('div', { class: 'pf-bloque-titulos' }, el('h2', { text: title }), sub ? el('small', { text: sub }) : null), extra);
}

function emptyNote(icon, title, text, ...actions) {
  return el('div', { class: 'pf-vacio' }, el('span', { class: 'pf-vacio-ic', 'aria-hidden': 'true', text: icon }), el('div', { class: 'pf-vacio-txt' }, el('strong', { text: title }), text ? el('small', { text }) : null), actions.length ? el('div', { class: 'pf-vacio-botones' }, ...actions) : null);
}

/** Color del nombre de una ficha pública (o del perfil). */
function nameColorFor(d) {
  if (d.colorNombre === 'propio') return nameColorOf({ colorNombre: 'propio', color: d.color });
  const c = NAME_COLORS.find((x) => x.id === d.colorNombre);
  return c && c.color ? c.color : '#ffd23f';
}

function emblemCanvas(emblema, marco, px) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = el('canvas', { width: Math.round(px * dpr * 1.2), height: Math.round(px * dpr * 1.2), 'aria-hidden': 'true' });
  c.style.width = c.style.height = `${Math.round(px * 1.2)}px`;
  const g = c.getContext('2d');
  drawEmblemFramed(g, emblema, marco, c.width / 2, c.height / 2, c.width * 0.96);
  return c;
}

// ------------------------------------------------------------ piezas comunes

/** Medallas destacadas: tres huecos (las tuyas se eligen; las de otro, solo se ven). */
function medalsBlock(ids, { editable = false, onPick = null } = {}) {
  const list = ids.map((id) => ACHIEVEMENTS.find((a) => a.id === id)).filter(Boolean).slice(0, MEDALS_MAX);
  const slots = [];
  for (let i = 0; i < MEDALS_MAX; i++) {
    const a = list[i];
    if (a) {
      const cat = achCategory(a.id);
      const color = MEDAL_COLORS[cat] || MEDAL_COLORS.trayectoria;
      const inner = [el('span', { class: 'pf-medalla-disco', 'aria-hidden': 'true' }, el('span', { text: a.icon })), el('strong', { class: 'pf-medalla-nombre', text: a.name }), el('small', { class: 'pf-medalla-cat', text: ACH_CATEGORIES.find((c) => c.id === cat)?.name || 'Trayectoria' })];
      const node = editable
        ? el('button', { type: 'button', class: 'pf-medalla', style: `--medalla:${color}`, 'aria-label': `${a.name}: ${a.desc}. Cambiar medalla`, onclick: () => onPick(i) }, ...inner)
        : el('div', { class: 'pf-medalla', style: `--medalla:${color}`, tabindex: '0' }, ...inner);
      attachTip(node, () => `<div class="rt-cab"><strong class="rt-nombre" style="color:${color}">${esc(a.icon)} ${esc(a.name)}</strong><div class="rt-fila"><span>Gesta</span><span class="rt-tipo">${esc(ACH_CATEGORIES.find((c) => c.id === cat)?.name || '')}</span></div></div><p class="rt-desc">${esc(a.desc)}</p>${editable ? '<p class="rt-linea">Clic: cambiar tus medallas</p>' : ''}`);
      slots.push(node);
    } else if (editable) {
      slots.push(el('button', { type: 'button', class: 'pf-medalla vacia', 'aria-label': 'Elegir una medalla', onclick: () => onPick(i) }, el('span', { class: 'pf-medalla-disco', 'aria-hidden': 'true' }, el('span', { text: '+' })), el('strong', { class: 'pf-medalla-nombre', text: 'Elegir medalla' }), el('small', { class: 'pf-medalla-cat', text: 'Una gesta de la que estés orgulloso' })));
    } else {
      slots.push(el('div', { class: 'pf-medalla vacia solo-ver', 'aria-hidden': 'true' }, el('span', { class: 'pf-medalla-disco' }, el('span', { text: '—' })), el('strong', { class: 'pf-medalla-nombre', text: 'Sin medalla' })));
    }
  }
  return el('div', { class: 'pf-medallas-fila' }, ...slots);
}

/** Una cola de la clasificatoria: insignia, liga, PL y lo que falta para la siguiente división. */
function queueCard(r, name) {
  if (!r) return null;
  const placing = inPlacement(r);
  const box = el('div', { class: 'pf-cola' });
  box.append(el('small', { class: 'pf-cola-nombre', text: name }));
  if (!r.partidas && !r.colocacion) {
    box.append(el('div', { class: 'pf-cola-cuerpo' }, badgeCanvas({ puntos: 0, colocacion: 0 }, 40), el('div', { class: 'pf-cola-txt' }, el('strong', { text: 'Sin jugar' }), el('span', { text: 'Aún sin clasificatorias' }))));
    return box;
  }
  if (placing) {
    const dots = el('span', { class: 'pf-cola-puntos', 'aria-label': `${r.colocacion} de ${PLACEMENT_GAMES} partidas de colocación` }, ...Array.from({ length: PLACEMENT_GAMES }, (_, i) => el('i', { class: i < r.colocacion ? 'hecha' : '' })));
    box.append(el('div', { class: 'pf-cola-cuerpo' }, badgeCanvas(r, 40), el('div', { class: 'pf-cola-txt' }, el('strong', { text: `Colocación ${r.colocacion}/${PLACEMENT_GAMES}` }), el('span', { text: 'Sin liga todavía' }))), dots);
    return box;
  }
  const k = rankOf(r.puntos);
  const goal = nextGoal(r);
  let p = k.pl / 100;
  if (k.league.apex) p = goal ? (k.points - k.league.base) / Math.max(1, k.points - k.league.base + goal.need) : 1;
  const col = `rgb(${k.league.color.join(',')})`;
  box.style.setProperty('--liga', col);
  box.append(
    el('div', { class: 'pf-cola-cuerpo' }, badgeCanvas(r, 40), el('div', { class: 'pf-cola-txt' }, el('strong', { text: k.label, style: `color:${col}` }), el('span', {}, el('b', { text: String(k.pl) }), ' PL'))),
    el('div', { class: 'pf-barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(p * 100)), 'aria-label': goal ? `Hacia ${goal.label}` : 'Liga más alta' }, el('span', { style: `--p:${Math.max(0.02, Math.min(1, p)).toFixed(3)}` })),
    el('small', { class: 'pf-cola-pie', text: goal ? `Faltan ${goal.need} PL para ${goal.label}` : 'Lo más alto: Challenger' }),
    el('small', { class: 'pf-cola-pie', text: `${r.victorias} victorias en ${r.partidas} · mejor: ${rankOf(Math.max(r.mejor || 0, r.puntos)).label}` }),
  );
  return box;
}

/** Bloque «Rango competitivo»: las dos colas, aparte del nivel (que es el rango militar). */
function ranksBlock(rIa, rOnline, { season = '', onOpen = null } = {}) {
  return el('section', { class: 'pf-bloque pf-rangos', 'aria-label': 'Rango competitivo' },
    blockHead('Rango competitivo', onOpen ? el('button', { type: 'button', class: 'pf-enlace', onclick: onOpen }, 'Competitivo ', el('span', { 'aria-hidden': 'true', text: '›' })) : null, season ? `Clasificatoria · ${season}` : 'Clasificatoria · se reinicia cada temporada'),
    rIa || rOnline ? el('div', { class: 'pf-colas' }, queueCard(rIa, 'Contra la IA'), queueCard(rOnline, 'En línea')) : emptyNote('🏅', 'Sin clasificatorias', 'Aún no hay rango en ninguna cola.'));
}

/** Cifras principales (con `count`, suben desde cero). */
function figuresBlock(figs, { count = false, title = 'Cifras', sub = null, cls = '', extra = null } = {}) {
  return el('section', { class: `pf-bloque pf-cifras ${cls}`, 'aria-label': title },
    blockHead(title, extra, sub),
    el('div', { class: 'pf-cifras-rejilla' }, ...figs.map(([label, value, fmt, icon, gold]) => {
      const v = el('strong', { class: 'pf-cifra-valor', text: fmt(value) });
      if (count && typeof value === 'number' && value > 0) contar(v, value, { de: 0, ms: 800, formato: fmt });
      const ic = el('span', { class: 'pf-cifra-ic', 'aria-hidden': 'true' });
      ic.innerHTML = STAT_ICONS[icon] || '';
      return el('div', { class: `pf-cifra${gold ? ' oro' : ''}` }, ic, el('div', { class: 'pf-cifra-txt' }, v, el('small', { text: label })));
    })));
}

function mainFigures(s, extra = {}) {
  const int = (n) => formatNumber(Math.round(n));
  return [
    ['Partidas', s.partidas || 0, int, 'bandera'],
    ['Victorias', s.victorias || 0, int, 'copa', true],
    ['% de victorias', s.partidas ? (100 * (s.victorias || 0)) / s.partidas : 0, (n) => `${Math.round(n)} %`, 'diana'],
    ['Mayor territorio', (s.mejorPct || 0) * 100, (n) => `${Math.round(n)} %`, 'mapa', true],
    ['Eliminaciones', s.eliminaciones || 0, int, 'espadas'],
    ['Tiempo jugado', s.tiempoJugado || 0, (n) => durationText(n), 'reloj'],
    ...(extra.more || []),
  ];
}

/** Estilo de juego: un radar pequeño de tres ejes, la etiqueta y tres barras. */
function styleBlock(st) {
  const W = 284;
  const H = 196;
  const cx = W / 2;
  const cy = 112;
  const R = 74;
  const axes = [['conquista', 'Conquista', -90], ['economia', 'Economía', 30], ['diplomacia', 'Diplomacia', 150]];
  const pt = (k, ang) => [cx + Math.cos((ang * Math.PI) / 180) * R * k, cy + Math.sin((ang * Math.PI) / 180) * R * k];
  const ring = (k) => axes.map(([, , a]) => pt(k, a).map((v) => v.toFixed(1)).join(',')).join(' ');
  const shape = axes.map(([id, , a]) => pt(Math.max(0.06, st[id] || 0), a).map((v) => v.toFixed(1)).join(',')).join(' ');
  const radar = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'pf-radar', role: 'img', 'aria-label': `Estilo de juego: conquista ${pct(st.conquista)}, economía ${pct(st.economia)}, diplomacia ${pct(st.diplomacia)}` },
    ...[1 / 3, 2 / 3, 1].map((k) => svg('polygon', { points: ring(k), class: 'pf-radar-red' })),
    ...axes.map(([, , a]) => {
      const [x, y] = pt(1, a);
      return svg('line', { x1: cx, y1: cy, x2: x.toFixed(1), y2: y.toFixed(1), class: 'pf-radar-eje' });
    }),
    svg('polygon', { points: shape, class: 'pf-radar-forma' }),
    ...axes.map(([id, , a]) => {
      const [x, y] = pt(Math.max(0.06, st[id] || 0), a);
      return svg('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 3.5, class: 'pf-radar-punto' });
    }),
    ...axes.map(([, label, a]) => {
      const [x, y] = pt(a === -90 ? 1.12 : 1.08, a);
      return svg('text', { x: x.toFixed(1), y: (y + (a === -90 ? -4 : 6)).toFixed(1), 'text-anchor': a === -90 ? 'middle' : a === 30 ? 'start' : 'end', class: 'pf-radar-etq' }, label);
    }));
  const texts = { conquista: 'Te expandes y eliminas rivales: el mapa es tuyo.', economia: 'Construyes sin parar: ganas con la economía.', diplomacia: 'Haces alianzas: ganas con amigos.', equilibrado: 'Un poco de todo: te adaptas a cada partida.' };
  const bars = el('div', { class: 'pf-estilo-barras' }, ...axes.map(([id, label]) => el('div', { class: `pf-estilo-fila${st.clave === id ? ' destaca' : ''}` },
    el('span', { text: label }),
    el('span', { class: 'pf-barra fina', 'aria-hidden': 'true' }, el('span', { style: `--p:${Math.max(0.02, st[id] || 0).toFixed(3)}` })),
    el('b', { text: pct(st[id]) }))));
  return el('section', { class: 'pf-bloque pf-estilo', 'aria-label': 'Estilo de juego' },
    blockHead('Estilo de juego'),
    el('div', { class: 'pf-estilo-cuerpo' }, radar, el('div', { class: 'pf-estilo-txt' },
      el('strong', { class: 'pf-estilo-etq', text: st.pocas ? 'Por descubrir' : st.etiqueta }),
      el('p', { text: st.pocas ? 'Juega unas partidas y aquí verás en qué destacas.' : texts[st.clave] }),
      bars)));
}

/**
 * Una partida en una lista: resultado, mapa y fecha, modo, puesto, territorio,
 * duración y, en las clasificatorias, los PL. `onOpen`: abre su ficha.
 */
function gameRow(g, { pl = null, onOpen = null, mode = gameMode(g) } = {}) {
  const win = isWin(g);
  const res = resultText(g);
  const tone = win ? 'victoria' : g.resultado === 'abandonada' || g.resultado === 'interrumpida' ? 'neutra' : 'derrota';
  // (en el móvil, el nombre corto)
  const short = { ia: 'IA', online: 'En línea', clasif: '🏅 Clasif.' };
  const modeChip = el('span', { class: `pf-modo ${mode}`, title: MODE_NAMES[mode] }, el('span', { class: 'pf-largo', text: mode === 'clasif' ? '🏅 Clasificatoria' : MODE_NAMES[mode] }), el('span', { class: 'pf-corto', text: short[mode] }));
  const kids = [
    el('span', { class: 'pf-partida-res' }, el('span', { class: 'pf-res-etq', text: res })),
    el('span', { class: 'pf-partida-mapa' }, el('strong', { text: mapLabel(g.mapa) }), el('small', { text: g.fecha ? dateTime(g.fecha) : '' })),
    el('span', { class: 'pf-partida-modo' }, modeChip),
    el('span', { class: 'pf-partida-dato pf-partida-puesto', title: 'Puesto final' }, g.puesto ? el('b', { text: `${g.puesto}.º` }) : el('b', { text: '—' }), g.de ? el('small', { text: `de ${g.de}` }) : null),
    el('span', { class: 'pf-partida-dato pf-partida-pct', title: 'Territorio máximo' }, el('b', { text: pct(g.pct) }), el('span', { class: 'pf-barra fina', 'aria-hidden': 'true' }, el('span', { style: `--p:${Math.max(0.02, Math.min(1, g.pct || 0)).toFixed(3)}` }))),
    el('span', { class: 'pf-partida-dato pf-partida-dur', title: 'Duración' }, el('b', { text: formatTime(g.duracion || 0) }), el('small', { text: 'duración' })),
    el('span', { class: 'pf-partida-pl' }, pl != null ? el('span', { class: `pf-pl ${pl > 0 ? 'sube' : pl < 0 ? 'baja' : ''}`, text: `${pl > 0 ? '+' : pl < 0 ? '−' : '±'}${Math.abs(pl)} PL` }) : null),
  ];
  const label = `${res} en ${mapLabel(g.mapa)}, ${dateTime(g.fecha)}${g.puesto ? `, ${g.puesto}.º de ${g.de}` : ''}`;
  if (onOpen) return el('li', {}, el('button', { type: 'button', class: `pf-partida ${tone}`, 'aria-label': `${label}. Ver la partida`, onclick: () => onOpen(g) }, ...kids));
  return el('li', {}, el('div', { class: `pf-partida ${tone}`, 'aria-label': label }, ...kids));
}

// ------------------------------------------------------------ gráficas

/** Ejes y rejilla de una gráfica (SVG estirado a lo ancho; el texto va aparte en HTML). */
function chartFrame(W, H, pad, yTicks) {
  const g = svg('g', { class: 'pf-graf-rejilla' });
  for (const [v, y] of yTicks) g.append(svg('line', { x1: pad.l, x2: W - pad.r, y1: y.toFixed(1), y2: y.toFixed(1) }));
  return g;
}

/** Territorio en tus últimas partidas: la curva de cada una (la última, en dorado). */
function territoryChart(hist) {
  const games = hist.filter((g) => Array.isArray(g.curva) && g.curva.length > 1).slice(0, 6);
  if (!games.length) return emptyNote('📈', 'Sin curvas todavía', 'Tus próximas partidas dibujarán aquí cómo creció tu territorio.');
  const W = 480;
  const H = 200;
  const pad = { l: 8, r: 8, t: 10, b: 8 };
  const top = Math.max(0.05, ...games.flatMap((g) => g.curva.map((v) => v / 1000))) * 1.1;
  const step = top > 0.5 ? 0.25 : top > 0.2 ? 0.1 : 0.05;
  const Y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / top);
  const ticks = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push([v, Y(v)]);
  const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'pf-graf-svg', role: 'img', 'aria-label': `Tu territorio en tus últimas ${games.length} partidas` }, chartFrame(W, H, pad, ticks));
  // De la más antigua a la última (la última, encima)
  [...games].reverse().forEach((g, i, arr) => {
    const last = i === arr.length - 1;
    const pts = g.curva.map((v, k) => `${(pad.l + (k / (g.curva.length - 1)) * (W - pad.l - pad.r)).toFixed(1)},${Y(v / 1000).toFixed(1)}`).join(' ');
    plot.append(svg('polyline', { points: pts, class: `pf-graf-linea${last ? ' ultima' : ''}`, style: last ? null : `opacity:${(0.35 + (0.4 * i) / Math.max(1, arr.length - 1)).toFixed(2)}`, 'vector-effect': 'non-scaling-stroke' }, svg('title', {}, `${mapLabel(g.mapa)} · ${shortDate(g.fecha)} · ${resultText(g)} · máximo ${pct(g.pct)}`)));
  });
  const axis = el('div', { class: 'pf-graf-y', 'aria-hidden': 'true' }, ...ticks.map(([v, y]) => el('span', { style: `top:${((y / H) * 100).toFixed(2)}%`, text: `${Math.round(v * 100)} %` })));
  return el('div', { class: 'pf-graf' },
    el('div', { class: 'pf-graf-area' }, axis, plot),
    el('div', { class: 'pf-graf-x', 'aria-hidden': 'true' }, el('span', { text: 'Inicio' }), el('span', { text: 'Final de la partida' })),
    el('div', { class: 'pf-leyenda' }, el('span', {}, el('i', { style: `background:${CHART_GOLD}` }), 'Última partida'), el('span', {}, el('i', { style: `background:${CHART_BLUE}` }), `Las ${games.length - 1} anteriores`)));
}

/** Puesto relativo en las últimas partidas (arriba, el primero) con su media móvil. */
function placeChart(hist, onOpen) {
  const games = hist.filter((g) => placeScore(g) != null).slice(0, 20).reverse();
  if (games.length < 2) return emptyNote('📊', 'Pocas partidas con puesto', 'Juega un par de partidas más para ver tu evolución.');
  const W = 480;
  const H = 200;
  const pad = { l: 14, r: 14, t: 14, b: 14 };
  const X = (i) => pad.l + (i / (games.length - 1)) * (W - pad.l - pad.r);
  const Y = (s) => pad.t + (H - pad.t - pad.b) * (1 - s);
  const ticks = [[1, Y(1)], [0.5, Y(0.5)], [0, Y(0)]];
  const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'pf-graf-svg', role: 'img', 'aria-label': `Tu puesto en tus últimas ${games.length} partidas` }, chartFrame(W, H, pad, ticks));
  // Media de las últimas 5 (la tendencia)
  const avg = games.map((_, i) => {
    const w = games.slice(Math.max(0, i - 4), i + 1);
    return w.reduce((a, g) => a + placeScore(g), 0) / w.length;
  });
  plot.append(svg('polyline', { points: avg.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' '), class: 'pf-graf-tendencia', 'vector-effect': 'non-scaling-stroke' }));
  plot.append(svg('polyline', { points: games.map((g, i) => `${X(i).toFixed(1)},${Y(placeScore(g)).toFixed(1)}`).join(' '), class: 'pf-graf-linea fina', 'vector-effect': 'non-scaling-stroke' }));
  // Los puntos, en HTML (redondos aunque la gráfica se estire), con su ficha
  const dots = el('div', { class: 'pf-graf-puntos' }, ...games.map((g, i) => {
    const b = el('button', { type: 'button', class: `pf-graf-punto${isWin(g) ? ' gana' : ''}`, style: `left:${((X(i) / W) * 100).toFixed(2)}%;top:${((Y(placeScore(g)) / H) * 100).toFixed(2)}%`, 'aria-label': `${resultText(g)}: ${g.puesto}.º de ${g.de} en ${mapLabel(g.mapa)}, ${shortDate(g.fecha)}`, onclick: onOpen ? () => onOpen(g) : null });
    attachTip(b, () => `<div class="rt-cab"><strong class="rt-nombre" style="color:#fff">${esc(resultText(g))} · ${g.puesto}.º de ${g.de}</strong><div class="rt-fila"><span>${esc(mapLabel(g.mapa))}</span><span class="rt-tipo">${esc(shortDate(g.fecha))}</span></div></div><p class="rt-linea">Territorio máximo: ${pct(g.pct)} · ${esc(MODE_NAMES[gameMode(g)])}</p>`);
    return b;
  }));
  const axis = el('div', { class: 'pf-graf-y', 'aria-hidden': 'true' }, el('span', { style: `top:${((Y(1) / H) * 100).toFixed(2)}%`, text: '1.º' }), el('span', { style: `top:${((Y(0.5) / H) * 100).toFixed(2)}%`, text: 'Mitad' }), el('span', { style: `top:${((Y(0) / H) * 100).toFixed(2)}%`, text: 'Último' }));
  return el('div', { class: 'pf-graf' },
    el('div', { class: 'pf-graf-area' }, axis, plot, dots),
    el('div', { class: 'pf-graf-x', 'aria-hidden': 'true' }, el('span', { text: 'Más antigua' }), el('span', { text: 'Última' })),
    el('div', { class: 'pf-leyenda' }, el('span', {}, el('i', { class: 'punto', style: `background:${CHART_GOLD}` }), 'Victoria'), el('span', {}, el('i', { class: 'punto', style: `background:${CHART_BLUE}` }), 'Otra'), el('span', {}, el('i', { class: 'raya' }), 'Media de 5')));
}

/** Victorias por modo (del historial guardado) y en total. */
function modeBars(perf) {
  const rows = [['ia', 'Contra la IA'], ['online', 'En línea'], ['clasif', 'Clasificatoria']].map(([id, label]) => {
    const m = perf.byMode[id];
    const r = m.n ? m.v / m.n : 0;
    return el('div', { class: 'pf-modo-fila' },
      el('span', { class: 'pf-modo-etq', text: label }),
      el('span', { class: 'pf-barra', role: 'img', 'aria-label': `${label}: ${m.v} de ${m.n}` }, el('span', { style: `--p:${m.n ? Math.max(0.02, r).toFixed(3) : 0}` })),
      el('b', { text: m.n ? pct(r) : '—' }),
      el('small', { text: m.n ? `${m.v} de ${m.n}` : 'sin partidas' }));
  });
  return el('div', { class: 'pf-modos' }, ...rows, el('p', { class: 'pf-nota', text: `En tus últimas ${perf.recientes} partidas. En total has ganado ${perf.victorias} de ${perf.partidas} (${pct(perf.winRate)}).` }));
}

// ------------------------------------------------------------ vista previa del territorio

/**
 * Tu territorio en miniatura, como se ve en el mapa: el patrón en tu color,
 * la costa, tu capital y tus edificios, un buque que patrulla, una lancha
 * que va y viene y, de vez en cuando, una bomba. Al pasar por encima (o al
 * tocar) de algo, se marca con su nombre. Barato: la tierra se pinta una vez
 * y cada fotograma solo copia esa capa y mueve los barcos (a ~30 fps), y se
 * para si no se ve, si la pestaña está oculta o sin animaciones.
 */
export class TerritoryPreview {
  /**
   * `focus`: lo que se enseña ('edificios', 'barcos' o 'bombas'; la vista
   * previa de un aspecto en la tienda): eso sale más grande y, si es la
   * bomba, cada poco (y también se ve sin animaciones).
   */
  constructor(canvas, { labels = true, focus = null } = {}) {
    this.c = canvas;
    this.labels = labels;
    this.focus = focus;
    this.bomb = focus === 'bombas';
    this.look = null;
    this.hover = null;
    this.raf = 0;
    this.visible = false;
    this.items = [];
    this.t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    if (!canvas) return;
    if (typeof IntersectionObserver !== 'undefined') {
      this.io = new IntersectionObserver((entries) => {
        this.visible = entries.some((e) => e.isIntersecting);
        if (this.visible) this.draw();
        this._loop();
      });
      this.io.observe(canvas);
    } else this.visible = true;
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.draw());
      this.ro.observe(canvas);
    }
    this._onVisibility = () => this._loop();
    document.addEventListener('visibilitychange', this._onVisibility);
    const pick = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      let best = null;
      let bd = Infinity;
      for (const it of this.items) {
        const d = Math.hypot(it.x - x, it.y - y);
        if (d < it.r && d < bd) {
          bd = d;
          best = it;
        }
      }
      return best;
    };
    canvas.addEventListener('pointermove', (e) => {
      const it = pick(e);
      canvas.style.cursor = it ? 'pointer' : '';
      if (it?.id !== this.hover?.id) {
        this.hover = it;
        if (!this.raf) this.draw();
      }
    });
    canvas.addEventListener('pointerleave', () => {
      this.hover = null;
      if (!this.raf) this.draw();
    });
    // En el móvil, tocar marca (y otro toque quita la marca)
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      const it = pick(e);
      this.hover = it && it.id !== this.hover?.id ? it : null;
      if (!this.raf) this.draw();
    });
  }

  /** Lo que se pinta: { color, patron, nombre, nameColor, skinEdificios, skinBarcos, skinBombas }. */
  set(look) {
    const key = JSON.stringify(look);
    if (key === this._key) return;
    this._key = key;
    this.look = look;
    this._static = null;
    this.draw();
    this._loop();
  }

  _running() {
    return !!(this.look && this.visible && this.c.isConnected && !document.hidden && !sinMovimiento());
  }

  _loop() {
    // Fuera de la página (el perfil público se rehace): se suelta todo
    if (this.c && !this.c.isConnected && this._key) {
      this.io?.disconnect();
      this.ro?.disconnect();
      document.removeEventListener('visibilitychange', this._onVisibility);
    }
    if (this._running()) {
      if (this.raf) return;
      let last = 0;
      const tick = (now) => {
        if (!this._running()) {
          this.raf = 0;
          return;
        }
        this.raf = requestAnimationFrame(tick);
        if (now - last < 33) return;
        last = now;
        this.draw(now);
      };
      this.raf = requestAnimationFrame(tick);
    } else if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  _size() {
    const w = this.c.clientWidth;
    const h = this.c.clientHeight;
    if (!w || !h) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(w * dpr);
    const H = Math.round(h * dpr);
    if (this.c.width !== W || this.c.height !== H || this._w !== w) {
      this.c.width = W;
      this.c.height = H;
      this._w = w;
      this._h = h;
      this._dpr = dpr;
      this._static = null;
    }
    return true;
  }

  /** La costa (de arriba abajo) en px de pantalla. */
  _coast(w, h) {
    return [[w * 0.6, 0], [w * 0.5, h * 0.34], [w * 0.68, h * 0.62], [w * 0.55, h]];
  }

  /** Capa fija: mar, tierra con tu patrón, costa, edificios y tu nombre. */
  _buildStatic() {
    const { _w: w, _h: h, _dpr: dpr } = this;
    const L = this.look;
    const s = document.createElement('canvas');
    s.width = this.c.width;
    s.height = this.c.height;
    const g = s.getContext('2d');
    g.scale(dpr, dpr);
    // Mar
    const sea = g.createLinearGradient(0, 0, w, h);
    sea.addColorStop(0, '#1a4a78');
    sea.addColorStop(1, '#0f2f55');
    g.fillStyle = sea;
    g.fillRect(0, 0, w, h);
    const [a, b, c2, d] = this._coast(w, h);
    const land = new Path2D();
    land.moveTo(0, 0);
    land.lineTo(a[0], a[1]);
    land.bezierCurveTo(b[0], b[1], c2[0], c2[1], d[0], d[1]);
    land.lineTo(0, h);
    land.closePath();
    const seaPath = new Path2D();
    seaPath.moveTo(a[0], a[1]);
    seaPath.bezierCurveTo(b[0], b[1], c2[0], c2[1], d[0], d[1]);
    seaPath.lineTo(w, h);
    seaPath.lineTo(w, 0);
    seaPath.closePath();
    this.seaPath = seaPath;
    // Tu territorio: el patrón en tu color, a casillas de 4 px (como en el mapa)
    g.save();
    g.clip(land);
    const [r, gg, bb] = hexToRgb(L.color || '#2f7dff');
    const fn = PATTERN_FNS[L.patron];
    const cell = 4;
    for (let y = 0; y < h / cell; y++) {
      for (let x = 0; x < (w * 0.7) / cell; x++) {
        const k = fn && fn(x, y) ? 0.72 : 1;
        g.fillStyle = `rgb(${Math.round(r * k)},${Math.round(gg * k)},${Math.round(bb * k)})`;
        g.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    // Un velo suave hacia el interior (relieve)
    const shade = g.createRadialGradient(w * 0.2, h * 0.4, 4, w * 0.2, h * 0.4, w * 0.6);
    shade.addColorStop(0, 'rgba(255,255,255,0.08)');
    shade.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = shade;
    g.fillRect(0, 0, w, h);
    g.restore();
    // Costa
    g.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.bezierCurveTo(b[0], b[1], c2[0], c2[1], d[0], d[1]);
    g.stroke();
    // Edificios (con tu aspecto) y tu capital
    const size = Math.max(18, Math.min(34, h * 0.21)) * (this.focus === 'edificios' ? 1.22 : 1);
    const bLook = skinLook('edificio', L.skinEdificios);
    const ring = L.color;
    const items = [
      { id: 'capital', label: 'Tu capital', x: w * 0.13, y: h * 0.26 },
      { id: 'city', label: 'Ciudad', x: w * 0.42, y: h * 0.2 },
      { id: 'factory', label: 'Fábrica', x: w * 0.1, y: h * 0.76 },
      { id: 'sam', label: 'Antimisiles', x: w * 0.33, y: h * 0.8 },
      { id: 'port', label: 'Puerto', x: w * 0.52, y: h * 0.58 },
    ];
    for (const it of items) {
      if (it.id === 'capital') drawCapitalEmblem(g, it.x, it.y, size * 1.15, 5, { ring, outline: true });
      else drawBuildingReal(g, it.id, it.x, it.y, size, { ring, outline: true, skin: bLook });
      it.r = size * 0.75;
    }
    // Tu nombre en tu territorio, como en el mapa
    if (this.labels && L.nombre) {
      const fs = Math.max(11, Math.min(18, h * 0.12));
      g.font = `900 ${fs}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      g.strokeText(L.nombre, w * 0.27, h * 0.5);
      g.fillStyle = L.nameColor || '#ffd23f';
      g.fillText(L.nombre, w * 0.27, h * 0.5);
    }
    this._static = s;
    this._fixed = items;
  }

  draw(now = typeof performance !== 'undefined' ? performance.now() : 0) {
    if (!this.c || !this.look || !this._size()) return;
    if (!this._static) this._buildStatic();
    const { _w: w, _h: h, _dpr: dpr } = this;
    const L = this.look;
    const still = !this.raf;
    const t = still ? 2.2 : (now - this.t0) / 1000;
    const g = this.c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this._static, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Olas: rayitas que se desplazan despacio por el mar
    g.save();
    g.clip(this.seaPath);
    g.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      const y = ((i * 0.37) % 1) * h * 0.9 + h * 0.06;
      const x = ((i * 0.53 + t * 0.012) % 1) * (w * 0.55) + w * 0.45;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 5, y - 3, x + 10, y);
      g.quadraticCurveTo(x + 15, y + 3, x + 20, y);
      g.stroke();
    }
    g.restore();
    const sLook = skinLook('barco', L.skinBarcos);
    const ship = Math.max(9, h * 0.075) * (this.focus === 'barcos' ? 1.7 : 1);
    // Buque de guerra: patrulla una elipse en el mar
    const ang = t * 0.25;
    const wx = w * 0.82 + Math.cos(ang) * w * 0.09;
    const wy = h * 0.55 + Math.sin(ang) * h * 0.24;
    drawWarship(g, wx, wy, ang + Math.PI / 2, ship, L.color, true, null, 1, { look: sLook });
    // Lancha: del puerto hacia mar abierto y vuelta a empezar
    const k = (t * 0.07) % 1;
    const tx = w * 0.6 + (w * 0.36) * k;
    const ty = h * 0.62 - h * 0.48 * k + Math.sin(k * Math.PI) * h * 0.06;
    g.globalAlpha = k < 0.08 ? k / 0.08 : k > 0.9 ? (1 - k) / 0.1 : 1;
    drawTransport(g, tx, ty, -0.85, ship * 2, L.color, true, 1, sLook);
    g.globalAlpha = 1;
    // Bomba: cada 9 s (cada 3,4 s si es lo que se enseña) sale del antimisiles hacia fuera del mapa
    const m = still ? (this.bomb ? 0.42 : -1) : (t % (this.bomb ? 3.4 : 9)) / 2.4;
    if (m >= 0 && m <= 1) {
      const x0 = w * 0.33;
      const y0 = h * 0.8;
      const x1 = w * 1.05;
      const y1 = -h * 0.1;
      const mx = x0 + (x1 - x0) * m;
      const my = y0 + (y1 - y0) * m - Math.sin(m * Math.PI) * h * 0.35;
      const dx = x1 - x0;
      const dy = y1 - y0 - Math.cos(m * Math.PI) * Math.PI * h * 0.35;
      drawMissileSprite(g, mx, my, Math.atan2(dy, dx), Math.max(14, h * (this.bomb ? 0.24 : 0.13)), L.color, t, skinLook('bomba', L.skinBombas));
    }
    // Lo que se puede señalar (los fijos y los barcos, donde están ahora)
    this.items = [...this._fixed, { id: 'buque', label: 'Buque de guerra', x: wx, y: wy, r: ship * 1.6 }, { id: 'lancha', label: 'Lancha de desembarco', x: tx, y: ty, r: ship * 1.6 }];
    const hv = this.hover && this.items.find((it) => it.id === this.hover.id);
    if (hv) {
      g.save();
      g.strokeStyle = 'rgba(255, 227, 161, 0.95)';
      g.shadowColor = 'rgba(242, 179, 61, 0.9)';
      g.shadowBlur = 10;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(hv.x, hv.y, hv.r + 2 + (still ? 0 : Math.sin(t * 6) * 1.2), 0, Math.PI * 2);
      g.stroke();
      g.restore();
      g.font = '800 11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const tw = g.measureText(hv.label).width + 14;
      const bx = Math.max(4, Math.min(w - tw - 4, hv.x - tw / 2));
      const by = hv.y - hv.r - 26 < 4 ? hv.y + hv.r + 6 : hv.y - hv.r - 26;
      g.fillStyle = 'rgba(8, 12, 24, 0.92)';
      g.strokeStyle = 'rgba(233, 185, 85, 0.6)';
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect ? g.roundRect(bx, by, tw, 20, 6) : g.rect(bx, by, tw, 20);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffe3a1';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(hv.label, bx + 7, by + 10.5);
    }
  }
}

/** Lo que pinta la vista previa del territorio de un perfil. */
export function territoryLook(p) {
  return { color: p.color, patron: p.patron, nombre: p.nombre || 'Mi nación', nameColor: nameColorOf(p), skinEdificios: p.skinEdificios, skinBarcos: p.skinBarcos, skinBombas: p.skinBombas };
}

// ------------------------------------------------------------ el perfil

export class ProfileView {
  /**
   * `cb`: { openGame(g), openAspect(), tab(name), go(view), changed(),
   * flash(text, good), quickPlay(), share(link) }.
   */
  constructor(profile, cb) {
    this.profile = profile;
    this.cb = cb;
    this.social = null;
    this.filters = { resultado: 'todas', modo: 'todos', mapa: 'todos' };
    this.statsQueue = 'ia';
    this.cardPreview = new TerritoryPreview($('pf-territorio'), { labels: true });
    this.aspectPreview = new TerritoryPreview($('vp-territorio'), { labels: true });
    $('pf-personalizar')?.addEventListener('click', () => this.cb.openAspect());
    $('pf-compartir')?.addEventListener('click', () => this.share());
    $('dm-guardar')?.addEventListener('click', () => this._saveMedals());
  }

  // -------------------------------------------------------- carta

  /** Tu carta de jugador: estandarte, emblema, nombre, título, rango militar, clan y nivel. */
  renderCard() {
    const p = this.profile;
    const card = $('pf-carta');
    if (!card) return;
    card.className = `pf-carta ${estClass(p.estandarte)}`;
    const c = $('tarjeta-emblema');
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    drawEmblemFramed(g, p.emblema, p.marco, c.width / 2, c.height / 2, c.width * 0.96);
    if (document.activeElement !== $('in-nombre')) $('in-nombre').value = p.nombre || '';
    $('in-nombre').style.color = nameColorOf(p);
    $('tp-color').style.setProperty('--c', p.color);
    const title = titleName(p);
    $('tp-titulo').textContent = title;
    $('tp-titulo').hidden = !title;
    const info = levelInfo(p.xp);
    $('pf-rango-mil').replaceChildren(rankChip(info.level));
    $('tp-nivel').textContent = String(info.level);
    $('tp-xp-barra').style.setProperty('--p', Math.max(0, Math.min(1, info.progress)).toFixed(3));
    const next = siguienteRango(info.level);
    $('tp-xp').textContent = `${formatNumber(p.xp - info.start)} / ${formatNumber(info.next - info.start)} XP para el nivel ${info.level + 1}${next ? ` · ${next.nombre} en el ${next.desde}` : ''}`;
    this._socialChips();
    this.cardPreview.set(territoryLook(p));
  }

  /** La vista previa de «Aspecto» (la misma escena). */
  renderAspectPreview() {
    this.aspectPreview.set(territoryLook(this.profile));
  }

  /** Tu clan y tus amigos (de social-ui.js: null sin cuenta) y si puedes compartir tu perfil. */
  setSocial(sum) {
    const key = JSON.stringify(sum);
    if (key === this._socialKey) return;
    this._socialKey = key;
    this.social = sum;
    this._socialChips();
    // El bloque «Amigos» de la sección, con los datos nuevos
    const old = document.querySelector('#pf-resumen-rejilla .pf-amigos-bloque');
    if (old) old.replaceWith(this._friendsBlock());
  }

  get shareCode() {
    return this.social && this.social.codigo && publicOn(this.profile) ? this.social.codigo : '';
  }

  _socialChips() {
    const box = $('tp-chapas-social');
    if (!box) return;
    const sum = this.social;
    $('pf-compartir').hidden = !this.shareCode;
    if (!sum) {
      box.replaceChildren();
      return;
    }
    const chips = [];
    if (sum.clan) chips.push(el('button', { type: 'button', class: 'pf-chapa chapa-clan', title: `Ir a tu clan: ${sum.clan.nombre}`, onclick: () => this.cb.go('clan') }, el('b', { text: `[${sum.clan.tag}]` }), ` ${sum.clan.nombre}`));
    else chips.push(el('button', { type: 'button', class: 'pf-chapa chapa-clan sin-clan', onclick: () => this.cb.go('clan') }, 'Sin clan · buscar uno ›'));
    chips.push(el('span', { class: 'pf-chapa chapa-amigos', title: 'Amigos conectados / amigos' }, el('i', { class: sum.enLinea ? 'punto-linea' : 'punto-fuera' }), `${sum.enLinea ? `${sum.enLinea} conectados · ` : ''}${sum.amigos} ${sum.amigos === 1 ? 'amigo' : 'amigos'}`));
    box.replaceChildren(...chips);
  }

  /** «Compartir perfil»: copia el enlace a tu perfil público. */
  share() {
    const code = this.shareCode;
    if (!code) return;
    this.cb.share(profileLink(code));
  }

  // -------------------------------------------------------- pestañas

  /** Pinta la pestaña `tab` ('resumen', 'estadisticas' o 'historial'). */
  render(tab, { count = false } = {}) {
    if (tab === 'resumen') this.renderResumen(count);
    else if (tab === 'estadisticas') this.renderStats(count);
    else if (tab === 'historial') this.renderHistory();
  }

  renderResumen(count = false) {
    const box = $('pf-resumen-rejilla');
    if (!box) return;
    const p = this.profile;
    const more = (text, onclick) => el('button', { type: 'button', class: 'pf-enlace', onclick }, `${text} `, el('span', { 'aria-hidden': 'true', text: '›' }));
    const owned = cleanMedals(p.medallas).filter((id) => hasAchievement(p, id));
    const medals = el('section', { class: 'pf-bloque pf-medallas', 'aria-label': 'Medallas destacadas' },
      blockHead('Medallas destacadas', el('button', { type: 'button', class: 'pf-enlace', onclick: () => this.openMedals(0) }, owned.length ? 'Cambiar' : 'Elegir'), 'Tus gestas favoritas, a la vista de todos'),
      medalsBlock(owned, { editable: true, onPick: (i) => this.openMedals(i) }));
    const ranks = ranksBlock(p.rango, p.rangoOnline, { season: p.rango ? seasonName(p.rango.temporada).split(' · ')[0] : '', onOpen: () => this.cb.go('competitivo') });
    const figs = figuresBlock(mainFigures(p.stats), { count, title: 'Cifras', sub: 'De todas tus partidas', extra: more('Estadísticas', () => this.cb.tab('estadisticas')) });
    const hist = p.historial || [];
    const last = el('section', { class: 'pf-bloque pf-ultimas', 'aria-label': 'Últimas partidas' },
      blockHead('Últimas partidas', hist.length ? more('Historial', () => this.cb.tab('historial')) : null),
      hist.length
        ? el('ol', { class: 'pf-partidas compacta' }, ...hist.slice(0, 4).map((g) => gameRow(g, { pl: rankedDelta(p, g), onOpen: (x) => this.cb.openGame(x) })))
        : emptyNote('📜', 'Aún no hay partidas', 'Juega una y aquí verás cómo te fue.', el('button', { type: 'button', class: 'principal', text: 'Partida rápida', onclick: () => this.cb.quickPlay() })));
    box.replaceChildren(medals, ranks, figs, last, styleBlock(playStyle(p)), this._friendsBlock());
  }

  /** «Amigos»: cuántos tienes, cuántos están conectados y lo que espera respuesta; se abren en su ventana. */
  _friendsBlock() {
    const sum = this.social;
    const open = () => this.cb.tab('amigos');
    const n = sum ? sum.pendientes || 0 : 0;
    const head = blockHead('Amigos', el('button', { type: 'button', class: 'pf-enlace', onclick: open }, 'Ver amigos ', n ? el('b', { class: 'pf-aviso-n', text: n > 9 ? '9+' : String(n) }) : null, el('span', { 'aria-hidden': 'true', text: '›' })), sum ? 'Juega con ellos e invítalos a tu sala' : 'Con una cuenta: código de amigo, invitaciones y clan');
    const fila = (cls, big, small, onclick) => el('button', { type: 'button', class: `pf-amigo-dato ${cls}`, onclick }, el('strong', { text: big }), el('small', { text: small }));
    const body = sum
      ? el('div', { class: 'pf-amigos-fila' },
        fila('en-linea', String(sum.enLinea), sum.enLinea === 1 ? 'conectado' : 'conectados', open),
        fila('', String(sum.amigos), sum.amigos === 1 ? 'amigo' : 'amigos', open),
        fila(n ? 'pide' : '', String(n), n === 1 ? 'por responder' : 'por responder', open),
        fila('clan', sum.clan ? `[${sum.clan.tag}]` : '—', sum.clan ? sum.clan.nombre : 'Sin clan', () => this.cb.go('clan')))
      : emptyNote('🤝', 'Añade a tus amigos', 'Busca jugadores por su nombre o su código y juega con ellos.', el('button', { type: 'button', class: 'btn-sec', text: 'Abrir amigos', onclick: open }));
    return el('section', { class: 'pf-bloque pf-amigos-bloque', 'aria-label': 'Amigos' }, head, body);
  }

  // -------------------------------------------------------- medallas

  /** Elegir las medallas destacadas (hasta tres de tus gestas). */
  openMedals() {
    const p = this.profile;
    const owned = ACHIEVEMENTS.filter((a) => hasAchievement(p, a.id));
    this._medalSel = cleanMedals(p.medallas).filter((id) => hasAchievement(p, id));
    const body = $('dm-cuerpo');
    $('dm-guardar').hidden = !owned.length;
    if (!owned.length) {
      body.replaceChildren(emptyNote('🎖️', 'Aún no tienes gestas', 'Consigue gestas jugando y elige aquí tus tres favoritas.', el('button', { type: 'button', class: 'principal', text: 'Ver las gestas', onclick: () => {
        cerrarDialogo($('dialogo-medallas'));
        this.cb.go('logros');
      } })));
      abrirDialogo($('dialogo-medallas'));
      return;
    }
    const counter = el('p', { class: 'dm-cuenta', 'aria-live': 'polite' });
    const grid = el('div', { class: 'dm-rejilla', role: 'group', 'aria-label': 'Tus gestas' });
    const paint = () => {
      const sel = this._medalSel;
      counter.textContent = sel.length >= MEDALS_MAX ? `${MEDALS_MAX} de ${MEDALS_MAX} elegidas: quita una para elegir otra` : `${sel.length} de ${MEDALS_MAX} elegidas`;
      for (const b of grid.children) {
        const i = sel.indexOf(b.dataset.id);
        b.setAttribute('aria-pressed', String(i >= 0));
        b.querySelector('.dm-orden').textContent = i >= 0 ? String(i + 1) : '';
        b.classList.toggle('lleno', i < 0 && sel.length >= MEDALS_MAX);
      }
    };
    // Por categoría, en el orden de Progreso
    const order = new Map(ACH_CATEGORIES.map((c, i) => [c.id, i]));
    for (const a of [...owned].sort((x, y) => order.get(achCategory(x.id)) - order.get(achCategory(y.id)))) {
      const color = MEDAL_COLORS[achCategory(a.id)] || MEDAL_COLORS.trayectoria;
      grid.append(el('button', { type: 'button', class: 'dm-gesta', style: `--medalla:${color}`, 'data-id': a.id, 'aria-pressed': 'false', onclick: () => {
        const sel = this._medalSel;
        const i = sel.indexOf(a.id);
        if (i >= 0) sel.splice(i, 1);
        else if (sel.length < MEDALS_MAX) sel.push(a.id);
        paint();
      } },
      el('span', { class: 'dm-icono', 'aria-hidden': 'true', text: a.icon }),
      el('span', { class: 'dm-txt' }, el('strong', { text: a.name }), el('small', { text: a.desc })),
      el('span', { class: 'dm-orden', 'aria-hidden': 'true' })));
    }
    body.replaceChildren(el('p', { class: 'pf-nota', text: 'Elige hasta tres gestas para tu carta. Salen en tu perfil público y el orden es el de tus clics.' }), counter, grid);
    paint();
    abrirDialogo($('dialogo-medallas'), { foco: '.dm-gesta' });
  }

  _saveMedals() {
    this.profile.medallas = cleanMedals(this._medalSel || []);
    cerrarDialogo($('dialogo-medallas'));
    this.cb.changed();
    this.renderResumen();
    this.cb.flash(this.profile.medallas.length ? 'Medallas guardadas.' : 'Sin medallas destacadas.', true);
  }

  // -------------------------------------------------------- estadísticas

  renderStats(count = false) {
    const box = $('perfil-estadisticas');
    if (!box) return;
    const p = this.profile;
    const perf = performanceStats(p);
    const int = (n) => formatNumber(Math.round(n));
    const figs = figuresBlock([
      ['Partidas', perf.partidas, int, 'bandera'],
      ['Victorias', perf.victorias, int, 'copa', true],
      ['% de victorias', perf.winRate * 100, (n) => `${Math.round(n)} %`, 'diana'],
      ['Puesto medio', perf.avgPlace ?? 0, (n) => (perf.avgPlace == null ? '—' : `${dec1(n)}.º`), 'podio'],
      ['Territorio medio', (perf.avgPct ?? 0) * 100, (n) => (perf.avgPct == null ? '—' : `${Math.round(n)} %`), 'mapa'],
      ['Tiempo jugado', perf.tiempoJugado, (n) => durationText(n), 'reloj'],
      ['Eliminaciones', perf.eliminaciones, int, 'espadas'],
      ['Edificios', perf.edificios, int, 'castillo'],
      ['Alianzas', perf.alianzas, int, 'manos'],
      ['Partidas en línea', perf.online, int, 'globo'],
      ['Clasificatorias', perf.clasificatorias, int, 'escudo'],
      ['Victoria más rápida', perf.mejorTiempo ?? 0, (n) => (perf.mejorTiempo == null ? '—' : formatTime(n)), 'rayo'],
    ], { count, title: 'Rendimiento', sub: perf.recientes ? `Puesto y territorio medios: tus últimas ${perf.recientes} partidas` : 'De todas tus partidas', cls: 'pf-rendimiento' });
    const hist = p.historial || [];
    const open = (g) => this.cb.openGame(g);
    const terr = el('section', { class: 'pf-bloque pf-graf-bloque' }, blockHead('Territorio por partida', null, 'Cómo creció tu territorio en tus últimas partidas'), territoryChart(hist));
    const place = el('section', { class: 'pf-bloque pf-graf-bloque' }, blockHead('Tendencia de puesto', null, hist.length > 1 ? `Tus últimas ${Math.min(20, hist.length)} partidas: arriba, el primero` : 'Arriba, el primero'), placeChart(hist, open));
    const modes = el('section', { class: 'pf-bloque pf-modos-bloque' }, blockHead('Victorias por modo'), hist.length ? modeBars(perf) : emptyNote('⚔', 'Sin partidas todavía', 'Juega y aquí verás cuántas ganas contra la IA, en línea y en las clasificatorias.'));
    // Temporada clasificatoria (la gráfica de PL de antes, con su cola)
    const season = el('section', { class: 'pf-bloque pf-temporada' });
    const paintSeason = () => {
      const r = this.statsQueue === 'sala' ? p.rangoOnline : p.rango;
      const h = [...((r && r.historial) || [])].filter((x) => !x.previa && !x.anulada).reverse();
      const canvas = el('canvas', { class: 'fin-grafica baja pf-temporada-graf', 'aria-label': 'Tus puntos de liga en las últimas clasificatorias' });
      const note = el('p', { class: 'pf-nota' });
      season.replaceChildren(
        blockHead('Temporada clasificatoria', segmented([['ia', 'Contra la IA'], ['sala', 'En línea']], this.statsQueue, (v) => {
          this.statsQueue = v;
          paintSeason();
        }, 'Cola'), r ? seasonName(r.temporada) : ''),
        h.length >= 2 ? canvas : emptyNote('🏅', 'Pocas clasificatorias', 'Juega clasificatorias para ver aquí cómo evolucionan tus puntos.'),
        note);
      note.textContent = r && r.partidas ? `${r.victorias} victorias en ${r.partidas} partidas esta temporada${r.anteriores?.length ? ` · temporada anterior: ${r.anteriores[0].liga || rankOf(r.anteriores[0].mejor ?? r.anteriores[0].puntos ?? 0).label}` : ''}.` : '';
      if (h.length >= 2) {
        requestAnimationFrame(() => {
          if (!canvas.isConnected || !canvas.clientWidth) return;
          drawChart(canvas, [{ me: true, stroke: '#d6b8ff', points: h.map((x, i) => [i + 1, x.puntos]) }], { format: (v) => String(Math.round(v)), xFormat: (v) => `${Math.round(v)}`, fitX: true, fitY: true, fillColor: 'rgba(196, 126, 255, 0.22)' });
        });
      }
    };
    paintSeason();
    // Récords personales
    const recs = personalRecords(p, { mapName: mapLabel, time: formatTime });
    const records = el('section', { class: 'pf-bloque pf-records' }, blockHead('Récords personales', null, 'Lo mejor que has hecho'),
      recs.length
        ? el('div', { class: 'pf-records-rejilla' }, ...recs.map((r) => {
          const kids = [el('span', { class: 'pf-record-ic', 'aria-hidden': 'true', text: r.icon }), el('span', { class: 'pf-record-txt' }, el('small', { text: r.label }), el('strong', { text: r.value }), el('span', { class: 'pf-record-det', text: r.detail }))];
          return r.game ? el('button', { type: 'button', class: 'pf-record', title: 'Ver la partida', onclick: () => open(r.game) }, ...kids) : el('div', { class: 'pf-record' }, ...kids);
        }))
        : emptyNote('🏆', 'Sin récords todavía', 'Tus mejores marcas aparecerán aquí.'));
    box.replaceChildren(figs, el('div', { class: 'pf-dos' }, terr, place), el('div', { class: 'pf-dos' }, modes, season), records);
  }

  // -------------------------------------------------------- historial

  renderHistory() {
    const box = $('perfil-historial');
    if (!box) return;
    const p = this.profile;
    const hist = p.historial || [];
    const f = this.filters;
    const maps = historyMaps(hist);
    if (f.mapa !== 'todos' && !maps.includes(f.mapa)) f.mapa = 'todos';
    const list = filterHistory(hist, f);
    const repaint = () => {
      const keep = document.activeElement?.closest?.('.pf-filtros [role="radio"], .pf-filtros select');
      const idx = keep ? [...box.querySelectorAll('.pf-filtros [role="radio"], .pf-filtros select')].indexOf(keep) : -1;
      this.renderHistory();
      if (idx >= 0) box.querySelectorAll('.pf-filtros [role="radio"], .pf-filtros select')[idx]?.focus({ preventScroll: true });
    };
    const select = el('select', { class: 'pf-select', 'aria-label': 'Mapa', onchange: (e) => {
      f.mapa = e.target.value;
      repaint();
    } }, el('option', { value: 'todos', text: 'Todos los mapas' }), ...maps.map((m) => el('option', { value: m, text: mapLabel(m) })));
    select.value = f.mapa;
    const filters = el('div', { class: 'pf-filtros', role: 'group', 'aria-label': 'Filtros del historial' },
      el('div', { class: 'pf-filtro' }, el('small', { text: 'Resultado' }), segmented([['todas', 'Todas'], ['victorias', 'Victorias'], ['derrotas', 'Derrotas']], f.resultado, (v) => {
        f.resultado = v;
        repaint();
      }, 'Resultado')),
      el('div', { class: 'pf-filtro' }, el('small', { text: 'Modo' }), segmented([['todos', 'Todos'], ['ia', 'IA'], ['online', 'En línea'], ['clasif', 'Clasificatoria']], f.modo, (v) => {
        f.modo = v;
        repaint();
      }, 'Modo')),
      el('label', { class: 'pf-filtro' }, el('small', { text: 'Mapa' }), select));
    const filtered = f.resultado !== 'todas' || f.modo !== 'todos' || f.mapa !== 'todos';
    const wins = list.filter(isWin).length;
    const head = blockHead('Historial', null, hist.length ? `${list.length} ${list.length === 1 ? 'partida' : 'partidas'}${list.length ? ` · ${wins} ${wins === 1 ? 'victoria' : 'victorias'}` : ''}${filtered ? ` (de ${hist.length})` : ''}` : '');
    let body;
    if (!hist.length) body = emptyNote('📜', 'Aún no hay partidas', 'Juega una y aquí verás cómo te fue.', el('button', { type: 'button', class: 'principal', text: 'Partida rápida', onclick: () => this.cb.quickPlay() }));
    else if (!list.length) body = emptyNote('🔎', 'Ninguna partida con esos filtros', 'Prueba con otros o quítalos.', el('button', { type: 'button', class: 'btn-sec', text: 'Quitar filtros', onclick: () => {
      this.filters = { resultado: 'todas', modo: 'todos', mapa: 'todos' };
      this.renderHistory();
    } }));
    else {
      body = el('ol', { class: 'pf-partidas' }, ...list.map((g) => gameRow(g, { pl: rankedDelta(p, g), onOpen: (x) => this.cb.openGame(x) })));
    }
    box.replaceChildren(el('section', { class: 'pf-bloque pf-historial-bloque' }, head, hist.length ? filters : null, body, hist.length ? el('p', { class: 'pf-nota', text: 'Se guardan tus últimas 20 partidas. Pulsa una para ver su ficha: la curva de tu territorio, eliminaciones y edificios.' }) : null));
  }

  // -------------------------------------------------------- perfil público

  /** Página #/jugador/<código>: carga y pinta el perfil público de un jugador. */
  async renderPublic(code, { own = '' } = {}) {
    const box = $('jugador-cuerpo');
    if (!box) return;
    const token = (this._pubToken = {});
    $('pg-jugador-h1').textContent = 'Jugador';
    if (!code) {
      box.replaceChildren(emptyNote('🔗', 'Falta el código del jugador', 'El enlace de un perfil público es como …#/jugador/ABCD2345.'));
      return;
    }
    box.replaceChildren(el('div', { class: 'pf-cargando', role: 'status' }, el('span', { class: 'pf-cargando-punto', 'aria-hidden': 'true' }), 'Cargando el perfil…'));
    let data;
    try {
      data = await fetchPublicProfile(code);
    } catch (err) {
      if (token !== this._pubToken) return;
      const missing = err.status === 404;
      box.replaceChildren(emptyNote(missing ? '🔒' : '📡', missing ? 'Este perfil no existe o es privado' : 'No se ha podido cargar el perfil', missing ? 'Comprueba el enlace: quizá su dueño ha desactivado su perfil público.' : err.message, missing ? null : el('button', { type: 'button', class: 'btn-sec', text: 'Reintentar', onclick: () => this.renderPublic(code, { own }) })));
      return;
    }
    if (token !== this._pubToken) return;
    const d = cleanPublic(data.perfil);
    $('pg-jugador-h1').textContent = d.nombre;
    const mine = !!own && own === data.codigo;
    const parts = [];
    if (mine) parts.push(el('div', { class: 'pf-propio', role: 'note' }, el('span', { text: 'Así ven los demás tu perfil público.' }), el('button', { type: 'button', class: 'btn-sec', text: 'Copiar el enlace', onclick: () => this.cb.share(profileLink(data.codigo)) })));
    parts.push(this._publicCard(d, data.clan));
    const st = { ...d.estilo, pocas: (d.stats.partidas || 0) < 3 };
    parts.push(el('div', { class: 'pf-rejilla' },
      el('section', { class: 'pf-bloque pf-medallas', 'aria-label': 'Medallas destacadas' }, blockHead('Medallas destacadas'), medalsBlock(d.medallas)),
      ranksBlock(d.rango, d.rangoOnline),
      figuresBlock(mainFigures(d.stats), { count: true, title: 'Cifras', sub: d.gestas ? `${d.gestas} gestas conseguidas` : null }),
      el('section', { class: 'pf-bloque pf-ultimas', 'aria-label': 'Últimas partidas' }, blockHead('Últimas partidas'),
        d.partidas.length ? el('ol', { class: 'pf-partidas compacta' }, ...d.partidas.map((g) => gameRow(g, { pl: g.pl, mode: g.modo }))) : emptyNote('📜', 'Sin partidas todavía', '')),
      styleBlock(st)));
    box.replaceChildren(...parts);
  }

  /** Carta de jugador de solo lectura (perfil público). */
  _publicCard(d, clan) {
    const chips = el('div', { class: 'pf-carta-chapas' }, rankChip(d.nivel), clan ? el('span', { class: 'pf-chapa chapa-clan', title: clan.nombre }, el('b', { text: `[${clan.tag}]` }), ` ${clan.nombre}`) : null);
    return el('article', { class: `pf-carta solo-ver ${estClass(d.estandarte)}`, 'aria-label': `Carta de ${d.nombre}` },
      el('div', { class: 'pf-carta-emblema' }, emblemCanvas(d.emblema, d.marco, 132)),
      el('div', { class: 'pf-carta-info' },
        d.titulo ? el('span', { class: 'pf-carta-titulo', text: d.titulo }) : null,
        el('h2', { class: 'pf-carta-nombre', text: d.nombre, style: `color:${nameColorFor(d)}` }),
        chips,
        el('div', { class: 'pf-xp' }, el('span', { class: 'pf-xp-nivel' }, el('small', { text: 'Nivel' }), el('b', { text: String(d.nivel) })), el('div', { class: 'pf-xp-cuerpo' }, el('small', { text: `${formatNumber(d.stats.victorias)} victorias en ${formatNumber(d.stats.partidas)} partidas` })))),
      el('div', { class: 'pf-carta-territorio' }, (() => {
        const c = el('canvas', { role: 'img', 'aria-label': `El territorio de ${d.nombre}` });
        const prev = new TerritoryPreview(c, { labels: true });
        requestAnimationFrame(() => prev.set({ color: d.color, patron: d.patron, nombre: d.nombre, nameColor: nameColorFor(d), skinEdificios: d.skinEdificios, skinBarcos: d.skinBarcos, skinBombas: d.skinBombas }));
        return c;
      })()));
  }
}
