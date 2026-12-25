// Interfaz HTML de la partida: panel del jugador, clasificación, diplomacia,
// eventos, tooltip y pantalla de fin. (El inicio está en home.js.)
import { GUIDED_ORDER, NORMAL_ORDER, ObjectiveTracker, objectiveDetail, objectiveProgress, objectiveText, OBJECTIVES } from './objetivos.js';
import { BUILDINGS, BUILD_GROUPS, CONFIG, EMOJIS, RES, TERRAIN_NAMES, TICK_MS, UNLOCK_LEVEL } from './config.js';
import { rgbToCss } from './colors.js';
import { fmtTroops, fmtTroopsCount, fmtTroopsExact, fmtTroopsKnown, formatCount, formatNumber, formatPercent, formatShare, formatTime, hudSnapshot } from './format.js';
import { drawBuildingReal, drawEmblem, drawFlag, flagCss, hasFlag } from './icons.js';
import { drawCastillo } from './arte-hud.js';
import { drawTown } from './arquitectura.js';
import { atlasReady, whenAtlasLoads } from './atlas-edificios.js';
import { drawGroupIcon, drawPadlock } from './arte-grupos.js';
import { POI, POI_TYPES } from './estrategia.js';
import { BRANCHES, SPECS, SPEC_IDS, TECHS, TECH_IDS, techAvailable } from './tecnologias.js';
import { MECH, bankShare, capitalPerks, regenPerTick, tradeGold } from './mecanicas.js';
import { LUGARES } from './lugares.js';
import { FichaUI } from './ficha-ui.js';
import { batchable } from './lote.js';
import { FrontTrend, frontStatus, frontZone } from './frentes.js';
import { AI_PROFILES } from './ia-perfiles.js';
import { buildingSummary, buildingsHtml, buildingsOf } from './gestor.js';
import { CapitalPanel, loMejorDelNivel } from './ayuntamiento.js';
import { frase } from './idioma.js';
import { juntaMomentos, momentoDe } from './momentos.js';
import { ReservaUI } from './reserva-ui.js';
import { AdviceLog, idleAdvice } from './consejos.js';
import { reportError } from './errores.js';
import { activeBonuses, ownedCard, shortEffect } from './fichas.js';
import { drawCapitalEmblem, drawCapitalFx } from './icons.js';
import { CAPITAL_TIERS, capitalTier } from './capital-tier.js';
import { eventRelevant, hudRank, placement } from './resumen.js';
import { describeSpawn } from './salida.js';
import { hasSpawn, onlineRivals, rivalSpawnCount, rivalSpawnText } from './rivales.js';
import { abrirDialogo, actualizarHtml, alternar, cerrarDialogo, cerrarDialogos, mostrar, ocultar, sinMovimiento } from './movimiento.js';
import { PantallaFin, abrirFin } from './fin.js';
import { SENALES, barrasDe } from './senal.js';

const $ = (id) => document.getElementById(id);
const MAX_EVENTS = 5;
const EVENT_MS = 6000;

/** Iconos de los avisos (SVG de 16×16, trazo con currentColor). */
const EVENT_ICONS = {
  ataque: '<path d="M3 13 L11 5 M5 14 L13 6 M10.5 3.5 L13.5 2.5 L12.5 5.5 M13 13 L5 5 M11 14 L3 6 M5.5 3.5 L2.5 2.5 L3.5 5.5" />',
  naval: '<circle cx="8" cy="3.5" r="1.5"/><path d="M8 5v9 M5 7.5h6 M2.5 9.5c0 3 2.5 4.5 5.5 4.5s5.5-1.5 5.5-4.5"/>',
  misil: '<path d="M10.5 2.5 L13.5 2.5 L13.5 5.5 L7 12 L4 9 Z M4 9 L2 9.5 L2.5 7.5 L5 7 M7 12 L6.5 14 L8.5 13.5 L9 11 M3 13 L5 11"/>',
  escudo: '<path d="M8 1.8 L13.5 4 V8 C13.5 11 11 13.3 8 14.3 C5 13.3 2.5 11 2.5 8 V4 Z M5.5 8 L7.3 9.8 L10.8 6.2"/>',
  alianza: '<path d="M1.5 7 L4.5 4.5 L7.5 6 L10 4.5 L14.5 7 M4.5 4.5 L2 10 L6.5 13.5 L8.5 12 M14.5 7 L12 11 L9.5 13 L7 10.5 M12 11 L9 8.5"/>',
  oro: '<ellipse cx="8" cy="5" rx="5" ry="2.2"/><path d="M3 5v6c0 1.2 2.2 2.2 5 2.2s5-1 5-2.2V5 M3 8c0 1.2 2.2 2.2 5 2.2S13 9.2 13 8"/>',
  edificio: '<path d="M2 14 V7 L6 4 L10 7 V14 Z M10 14 V9 H14 V14 M1 14 H15 M5 14 V11 H7 V14"/>',
  muerte: '<path d="M8 2 C4.7 2 3 4.3 3 7 C3 8.7 3.8 9.8 5 10.5 V13 H11 V10.5 C12.2 9.8 13 8.7 13 7 C13 4.3 11.3 2 8 2 Z M6.5 13 V11.5 M9.5 13 V11.5"/><circle cx="6" cy="7" r="1.1"/><circle cx="10" cy="7" r="1.1"/>',
  logro: '<path d="M8 1.8 L9.9 5.8 L14.2 6.3 L11 9.2 L11.9 13.5 L8 11.3 L4.1 13.5 L5 9.2 L1.8 6.3 L6.1 5.8 Z"/>',
  info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.2 V11.2 M8 4.8 V5"/>',
};

/**
 * Solo los avisos importantes llegan al recuadro: paces y roturas, jugadores
 * derrotados (la muerte de los bots no), a quién conquistas tú, barcos y
 * misiles contra ti, tu puerto destruido, logros e inicio. El resto (obras, saqueos, tus propios ataques…) ya se ve en el
 * mapa o en las tarjetas de combate.
 */
const IMPORTANT = [
  /alianza|traiciona|traidor/i,
  /eliminad|derrotad|has conquistado/i,
  /^💡|pacto|paz firmada|te ofrece la paz|🆘|^⭐|^🎯|investigada|capitales|supremacía/i,
  /contra ti|casillas tuyas|iba hacia ti|tu antimisiles/i,
  /uno de tus puertos/i,
  /logro|comienza la conquista/i,
  // Obra acabada que cambia tu ingreso o tu techo (DEV09): «Ciudad terminada: +25k de techo»
  /(terminad[oa]|mejorad[oa] a nivel \d+): [+−]|capital a nivel/i,
];
const NOT_IMPORTANT = [/propuesta de alianza enviada/i];
function isImportant(text) {
  return IMPORTANT.some((r) => r.test(text)) && !NOT_IMPORTANT.some((r) => r.test(text));
}

/** Tipo de aviso según su texto (para el icono). */
function eventCategory(text) {
  const t = text.toLowerCase();
  if (/logro/.test(t)) return 'logro';
  if (/terminad[oa]|mejorad[oa] a nivel|capital a nivel/.test(t)) return 'edificio';
  if (/misil|💥|🚀|arrasad/.test(t)) return /derribad/.test(t) ? 'escudo' : 'misil';
  if (/derribad|🛡/.test(t)) return 'escudo';
  if (/alianza|aliad|traici|traidor|🤝|💔/.test(t)) return 'alianza';
  if (/eliminad|derrotad|ha caído/.test(t)) return 'muerte';
  if (/oro|botín|robado|🏴/.test(t)) return 'oro';
  if (/barco|buque|puerto|mercante|pesquero|desembar|🚢|⚓|mar\b/.test(t)) return 'naval';
  if (/construid|ciudad|fortaleza|fábrica|silo|antimisiles|edificio|mejorad|nivel/.test(t)) return 'edificio';
  if (/ataca|tropas|⚔|conquista|frontera/.test(t)) return 'ataque';
  return 'info';
}

/** Quita el emoji del principio (el aviso ya lleva su icono). */
const stripLeadingEmoji = (text) => text.replace(/^(?:\p{Extended_Pictographic}|[⚔⚓])\uFE0F?\s*/u, '');
/** Segundos de partida sobre los que se promedia el oro de trenes, mercantes y pesqueros en la barra de arriba. */
const EVENT_RATE_SECONDS = 30;
const MAX_FRONTS = 4;
/** Con «ver todos», hasta estos (más ya no se leen). */
const MAX_FRONTS_ALL = 12;
const FRONT_GRACE_MS = 1800; // un combate que termina se queda un momento atenuado

/** Cifra que se acerca suavemente a su valor (sin saltos ni parpadeos). */
/**
 * Cifra animada: cuando cambia el objetivo, va hasta él a ritmo constante en
 * `dur` ms. Si el objetivo cambia a cada turno y `dur` dura lo mismo que un
 * turno, la cifra cuenta de forma continua (sin acelerones ni frenazos).
 */
class Counter {
  constructor(el, fmt = formatNumber, dur = 210) {
    this.el = el;
    this.fmt = fmt;
    this.dur = dur;
    this.value = null;
    this.target = 0;
    this.from = 0;
    this.t = 0;
    this.text = '';
  }

  /** Durante `ms` la cifra no se mueve (p. ej. hasta que llegan las monedas del botín). */
  hold(ms) {
    this.holdUntil = performance.now() + ms;
  }

  set(target) {
    if (this.value === null) {
      this.value = this.target = this.from = target;
      this._write();
      return;
    }
    if (this.holdUntil && performance.now() < this.holdUntil) return;
    if (target === this.target) return;
    this.target = target;
    this.from = this.value;
    this.t = 0;
  }

  step(dt) {
    if (this.value === null || this.value === this.target) return;
    this.t += dt;
    const k = Math.min(1, this.t / this.dur);
    this.value = this.from + (this.target - this.from) * k;
    this._write();
  }

  _write() {
    const t = this.fmt(this.value);
    if (t !== this.text) {
      this.text = t;
      this.el.textContent = t;
    }
  }
}

/** «murallas de la capital ×6 · montaña ×1,5» (lo que aplica de verdad en la casilla; DEV04). */
export function defenseText(d) {
  if (!d) return '';
  const x = (v) => `×${(Math.round(v * 10) / 10).toString().replace('.', ',')}`;
  const out = d.parts.map((p) => `${p.label} ${x(p.mult)}`);
  if (d.terrain && Math.abs(d.terrain.cost - 1) > 0.01) out.push(`${(TERRAIN_NAMES[d.terrain.kind] || 'terreno').toLowerCase()} ${x(d.terrain.cost)}`);
  return out.join(' · ');
}

/**
 * Dibujo de cada grupo de edificios para su botón (arte-grupos.js: saco de
 * oro, torre con parapeto y cañón, con el estilo del castillo del
 * ayuntamiento y un contorno oscuro que lo despega del fondo).
 */
function drawGroupArt(canvas, group) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  const w = canvas.width;
  if (!drawGroupIcon(g, group.id, w / 2, w / 2, w * 0.94, { contorno: w * 0.035 })) drawBuildingReal(g, group.icon, w / 2, w / 2, w * 0.88);
}

function drawBuildButton(canvas, kind) {
  const g = canvas.getContext('2d');
  const size = canvas.width, mid = size / 2;
  g.clearRect(0, 0, size, size);
  if (!atlasReady() && kind !== 'capital' && drawTown(g, kind, mid, mid, size * .82, 2, '#529edf')) return;
  drawBuildingReal(g, kind, mid, mid, size * .97, { level: kind === 'capital' ? 0 : 2 });
}

/**
 * Estado del HUD como clases de #hud (h-…), para el CSS. Antes eran reglas
 * con :has() sobre #hud y body, y con ellas cada cifra que cambiaba dentro
 * del HUD (oro, tropas… en cada fotograma) obligaba al navegador a volver a
 * comprobarlas y a recalcular columnas, avisos y minimapa. Un observador de
 * solo esos elementos pone las clases antes de pintar (es una microtarea).
 */
function watchHudFlags() {
  const hud = $('hud');
  const lb = $('clasificacion');
  const banco = $('pj-banco');
  const bonos = $('bonos');
  const aviso = $('aviso');
  if (!hud || !lb || !banco || !bonos || !aviso) return;
  const watched = new WeakSet();
  const mo = new MutationObserver(() => sync());
  const sync = () => {
    let dock = false;
    for (const c of hud.children) {
      if (!c.classList.contains('ficha')) continue;
      if (!watched.has(c)) {
        watched.add(c);
        mo.observe(c, { attributes: true, attributeFilter: ['class', 'hidden'] });
      }
      if (c.classList.contains('ficha-dock') && !c.hidden) dock = true;
    }
    const flags = {
      'h-lb-ampliada': lb.classList.contains('lb-ampliada'),
      'h-lb-plegada': lb.classList.contains('plegado'),
      'h-banco': !banco.hidden,
      'h-bonos': !!bonos.firstChild,
      'h-aviso': !aviso.hidden && !aviso.hasAttribute('data-red'),
      'h-ficha-dock': dock,
    };
    for (const k in flags) if (hud.classList.contains(k) !== flags[k]) hud.classList.toggle(k, flags[k]);
  };
  mo.observe(lb, { attributes: true, attributeFilter: ['class'] });
  mo.observe(banco, { attributes: true, attributeFilter: ['class', 'hidden'] });
  mo.observe(bonos, { childList: true });
  mo.observe(aviso, { attributes: true, attributeFilter: ['hidden', 'data-red'] });
  mo.observe(hud, { childList: true }); // la ficha de los edificios entra después
  sync();
}

export class UI {
  constructor() {
    watchHudFlags();
    this.handlers = {};
    this._ratio = 0.2;
    this._fronts = new Map(); // clave → { li, a, d, gone }
    this._lbRows = new Map(); // id → fila de la clasificación
    this._lbAt = -Infinity; // última vez que se actualizó
    this._lbIndex = new Map();
    this._counters = new Set();
    this._lastEvent = null;
    // Las del panel cambian a cada turno (cada 100 ms): se animan en lo que dura uno
    // La reserva no se anima: cambia de golpe en cada turno, igual que el próximo envío (hudSnapshot)
    this._snap = null;
    this._pop = this._counter($('pj-pob'), fmtTroopsCount, 115);
    this._troopsMax = this._counter($('pj-tropas-max'), fmtTroops, 115);
    this._gold = this._counter($('pj-oro'), formatCount, 115);
    this._liveTick = -1;

    $('ratio').addEventListener('input', () => this.handlers.onRatio?.(Number($('ratio').value) / 100));
    // Reparto soldados / trabajadores: se envía al soltar y, mientras se
    // arrastra, como mucho cada 0,25 s (en multijugador va por la red)
    const reparto = $('reparto');
    const sendShare = () => {
      this._shareSentAt = performance.now();
      this.handlers.onShare?.(Number(reparto.value) / 100);
    };
    reparto.addEventListener('input', () => {
      this._shareDragAt = performance.now();
      this._showShare(Number(reparto.value) / 100);
      if (!(performance.now() - (this._shareSentAt || 0) < 250)) sendShare();
    });
    reparto.addEventListener('change', sendShare);
    // Ayuntamiento (tu capital): fundar, mejorar, mudarlo, su reserva y (en el ordenador, al pulsar el castillo) su ficha entera
    this._capPanel = new CapitalPanel({
      onFound: () => this.handlers.onBuildMode?.('capital'),
      onMove: () => this.handlers.onBuildMode?.('moveCap'),
      onUpgrade: () => this.handlers.onUpgradeCapital?.(),
      onReserve: (opener) => this.reserva.toggle(null, opener),
      onSheet: (anchor) => {
        if (!this._game || !this._human) return;
        if (this._ficha.cur?.mode === 'sheet') this._ficha.hide();
        else this._ficha.showBuilding(this._game, this._human, 'capUp', anchor, 'sheet');
      },
    });

    // Reserva del ayuntamiento (banco de tropas): una ficha, desde el
    // ayuntamiento, la píldora de la barra de arriba o las propias tropas
    this.reserva = new ReservaUI({ onOrder: (op, amount) => this.handlers.onBankOrder?.(op, amount) ?? null });
    $('bs-reserva').addEventListener('click', (e) => this.reserva.toggle(null, e.currentTarget));
    const pob = $('pj-pob').closest('.cifra-pob');
    pob.classList.add('abre-reserva');
    pob.setAttribute('role', 'button');
    pob.tabIndex = 0;
    const openFromTroops = () => {
      if (this._human?.capital) this.reserva.toggle(null, pob);
    };
    pob.addEventListener('click', openFromTroops);
    pob.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openFromTroops();
      }
    });

    $('btn-salir').addEventListener('click', () => this.handlers.onExit?.());
    $('fin-seguir').addEventListener('click', () => this.hideEnd());
    $('fin-menu').addEventListener('click', () => this.handlers.onExit?.(true));
    // Revancha: la misma partida (mapa, rivales y reglas) con otra semilla
    $('fin-nueva').addEventListener('click', () => this.handlers.onRematch?.());
    // (clasificatorias: de la pantalla final al historial de Competitivo)
    $('fin-historial').addEventListener('click', () => this.handlers.onRankedHistory?.());
    $('conf-no').addEventListener('click', () => cerrarDialogo($('confirmar')));
    $('conf-si').addEventListener('click', () => {
      cerrarDialogo($('confirmar'));
      if (this._confirmSurrender) this.handlers.onSurrender?.();
      else this.handlers.onExit?.(true);
    });

    // Ficha de nación (diplomacia)
    this.nationId = 0;
    this._breakArmedUntil = 0;
    $('pn-cerrar').addEventListener('click', () => this.closeNation());
    // Ficha compacta (móvil): tocar la cabecera, o su botón, la despliega o la recoge
    this.nationCompact = false;
    $('pn-cabecera').addEventListener('click', (e) => {
      if (!$('panel-nacion').classList.contains('plegable') || e.target.closest('#pn-cerrar')) return;
      this._setNationCompact(!this.nationCompact);
    });
    $('pn-alianza').addEventListener('click', () => {
      const id = this.nationId;
      if (!id) return;
      if ($('pn-alianza').dataset.action === 'break') {
        // Romper exige un segundo clic: te marca como traidor
        if (performance.now() < this._breakArmedUntil) {
          this._breakArmedUntil = 0;
          this.handlers.onBreakAlliance?.(id);
        } else {
          this._breakArmedUntil = performance.now() + 4000;
          $('pn-alianza').textContent = '¿Seguro? Pulsa otra vez';
        }
      } else {
        this.handlers.onProposeAlliance?.(id);
      }
    });
    $('pn-env-tropas').addEventListener('click', () => this.handlers.onDonate?.(this.nationId, 'troops'));
    $('pn-env-oro').addEventListener('click', () => this.handlers.onDonate?.(this.nationId, 'gold'));
    // Emojis: los tuyos (de serie, ganados o comprados), en la ficha de una nación y en el panel de la barra
    this.setEmojis(EMOJIS);
    $('btn-emojis').addEventListener('click', () => this.toggleEmojis());
    document.addEventListener('pointerdown', (e) => {
      if ($('emoji-panel').hidden || e.target.closest?.('#emoji-panel, #btn-emojis')) return;
      this.toggleEmojis(false);
    });

    // Diplomacia ampliada: pacto (romperlo pide confirmación), paz y ayuda
    this._pactArmedUntil = 0;
    $('pn-pacto').addEventListener('click', () => {
      const id = this.nationId;
      if (!id) return;
      if ($('pn-pacto').dataset.action === 'break') {
        if (performance.now() < this._pactArmedUntil) {
          this._pactArmedUntil = 0;
          this.handlers.onPact?.(id, false);
        } else {
          this._pactArmedUntil = performance.now() + 4000;
          $('pn-pacto').textContent = '¿Romper el pacto? Pulsa otra vez';
        }
      } else this.handlers.onPact?.(id, true);
    });
    $('pn-paz').addEventListener('click', () => this.handlers.onPeace?.(this.nationId, Number($('pn-tributo').value)));
    $('pn-ayuda').addEventListener('click', () => this.handlers.onAskHelp?.());

    // Panel de desarrollo
    $('btn-desarrollo').addEventListener('click', () => this.toggleDev());
    $('pd-cerrar').addEventListener('click', () => this.toggleDev(false));
    for (const tab of document.querySelectorAll('[data-pd]')) {
      tab.addEventListener('click', () => this._devTab(tab.dataset.pd));
    }
    $('pd-economia').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-spec]');
      if (b && !b.disabled) this.handlers.onSpec?.(b.dataset.spec);
    });
    $('pd-tecnologias').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tech]');
      if (b && !b.disabled) this.handlers.onResearch?.(b.dataset.tech);
    });
    // Gestor de edificios: cuántos mejora cada botón, ir a ellos en el mapa y mejorar varios
    this._peN = 5;
    this._peArmed = null;
    this._peCursor = new Map();
    $('pd-edificios').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled || !this._game || !this._human) return;
      this._devAt = 0;
      if (b.dataset.peN) {
        this._peN = b.dataset.peN === 'max' ? 'max' : Number(b.dataset.peN);
        this._peArmed = null;
      } else if (b.dataset.peVer) {
        // El siguiente de ese tipo (o de ese nivel), del nivel más bajo al más alto
        const kind = b.dataset.peVer;
        const level = Number(b.dataset.nivel) || 0;
        const list = buildingsOf(this._game, this._human, kind, level);
        if (!list.length) return;
        const key = `${kind}:${level}`;
        const i = ((this._peCursor.get(key) ?? -1) + 1) % list.length;
        this._peCursor.set(key, i);
        this.toggleDev(false); // el mapa, a la vista
        this.handlers.onLocateBuilding?.(list[i]);
      } else if (b.dataset.peMejorar) {
        // Dos toques: el primero enseña «Confirmar» (4 s); el segundo lo manda
        const kind = b.dataset.peMejorar;
        const now = performance.now();
        if (this._peArmed && this._peArmed.kind === kind && now < this._peArmed.until) {
          this._peArmed = null;
          this.handlers.onManagerUpgrade?.(kind, Number(b.dataset.cuantos));
        } else this._peArmed = { kind, until: now + 4000 };
      }
      if (this._game && this._human) this._renderDev(this._game, this._human);
    });

    // Propuestas recibidas (alianza, pacto o paz)
    this._requests = new Map(); // clave → tarjeta
    $('solicitudes').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-from]');
      if (!btn) return;
      const from = Number(btn.dataset.from);
      const accept = btn.dataset.accept === '1';
      const kind = btn.dataset.offer || '';
      if (kind) this.handlers.onRespondOffer?.(from, kind, accept);
      else this.handlers.onRespondAlliance?.(from, accept);
      this._removeRequest(kind ? `${kind}:${from}` : from);
    });

    // Edificios en tres grupos (Economía, Defensa y Ataque). En el ordenador
    // se ven todos, con el título de su grupo; en el móvil, solo los tres
    // grupos y al tocar uno sube una bandeja con sus edificios
    this._buildButtons = new Map();
    this._buildIcons = new Map();
    this._groups = [];
    const bar = $('construir');
    bar.classList.add('agrupado');
    for (const group of BUILD_GROUPS) {
      const box = document.createElement('div');
      box.className = 'grupo-obras';
      box.dataset.grupo = group.id;
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'g-tab';
      tab.setAttribute('aria-expanded', 'false');
      tab.title = group.name;
      const gIcon = document.createElement('canvas');
      gIcon.width = 80;
      gIcon.height = 80;
      gIcon.className = 'g-icono';
      drawGroupArt(gIcon, group);
      const gName = document.createElement('span');
      gName.className = 'g-nombre';
      gName.textContent = group.name;
      // Cuántos de sus edificios puedes pagar ahora («(2)»)
      const gCount = document.createElement('span');
      gCount.className = 'g-cuenta';
      const dot = document.createElement('span');
      dot.className = 'g-punto';
      dot.setAttribute('aria-hidden', 'true');
      tab.append(gIcon, gName, gCount, dot);
      tab.addEventListener('click', () => this.openGroup(this._openGroup === group.id ? null : group.id));
      const list = document.createElement('div');
      list.className = 'g-items';
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', group.name);
      for (const kind of group.kinds) {
        const def = BUILDINGS[kind];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'obra';
        btn.dataset.kind = kind;
        // Lo que da cada uno: una ficha al pasar el ratón (o al mantenerlo
        // pulsado en el móvil), no el título del navegador (doc-1.7)
        const icon = document.createElement('canvas');
        icon.width = icon.height = 96;
        drawBuildButton(icon, kind);
        this._buildIcons.set(kind, icon);
        // El nombre se muestra tanto en la barra como en la bandeja táctil.
        btn.setAttribute('aria-label', def.name);
        const name = document.createElement('span');
        name.className = 'b-nombre';
        name.textContent = def.short || def.name;
        const text = document.createElement('span');
        text.className = 'b-texto';
        text.innerHTML = '<span class="b-coste"></span>';
        const count = document.createElement('span');
        count.className = 'b-num';
        // La tecla, arriba a la izquierda
        const key = document.createElement('span');
        key.className = 'b-tecla';
        key.textContent = def.key.slice(3);
        // Lo principal que da, en una línea (se ve en la bandeja del móvil)
        const effect = document.createElement('span');
        effect.className = 'b-efecto';
        btn.append(key, icon, name, text, effect, count);
        btn.addEventListener('click', () => {
          // Tras mantenerlo pulsado (para ver su ficha) no se elige
          if (this._pressedKind === kind) {
            this._pressedKind = null;
            return;
          }
          this._ficha?.hide();
          this.handlers.onBuildMode?.(kind);
          this.openGroup(null);
        });
        btn.addEventListener('pointerenter', (e) => {
          if (e.pointerType === 'mouse' && this._game && this._human) this._ficha.showBuilding(this._game, this._human, kind, btn, 'hover');
        });
        btn.addEventListener('pointerleave', (e) => {
          clearTimeout(this._pressTimer);
          if (e.pointerType === 'mouse' && this._ficha.cur?.mode === 'hover') this._ficha.hide();
        });
        btn.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse') return;
          clearTimeout(this._pressTimer);
          this._pressedKind = null;
          // Con el dedo: mantener pulsado enseña su ficha; arrastrarlo al mapa lo coloca
          this._drag = { kind, id: e.pointerId, x0: e.clientX, y0: e.clientY, active: false };
          this._pressTimer = setTimeout(() => {
            if (!this._game || !this._human || this._drag?.active) return;
            this._pressedKind = kind;
            this._ficha.showBuilding(this._game, this._human, kind, btn, 'press');
          }, 420);
        });
        btn.addEventListener('pointermove', (e) => {
          const d = this._drag;
          if (!d || d.id !== e.pointerId || d.kind !== kind) return;
          if (!d.active) {
            if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 14) return;
            clearTimeout(this._pressTimer);
            if (this._ficha.cur?.mode === 'press') this._ficha.hide();
            if (this.handlers.onBuildDrag?.('start', kind, e.clientX, e.clientY) !== true) {
              this._drag = null;
              return;
            }
            d.active = true;
            this._pressedKind = kind; // el clic que llega al soltar no lo vuelve a elegir
            try {
              btn.setPointerCapture(e.pointerId);
            } catch {}
            // La bandeja se aparta (sin quitar el botón, que lleva el dedo)
            $('hud').classList.add('arrastrando-obra');
          }
          this.handlers.onBuildDrag?.('move', kind, e.clientX, e.clientY);
        });
        const endDrag = (e, phase) => {
          clearTimeout(this._pressTimer);
          const d = this._drag;
          if (!d || d.id !== e.pointerId) return;
          this._drag = null;
          if (!d.active) return;
          $('hud').classList.remove('arrastrando-obra');
          this.handlers.onBuildDrag?.(phase, kind, e.clientX, e.clientY);
          this.openGroup(null);
        };
        btn.addEventListener('pointerup', (e) => endDrag(e, 'end'));
        btn.addEventListener('pointercancel', (e) => endDrag(e, 'cancel'));
        btn.addEventListener('contextmenu', (e) => e.preventDefault());
        list.append(btn);
        this._buildButtons.set(kind, btn);
      }
      // Lo que el ayuntamiento aún no desbloquea, en una sola ficha al final
      // del grupo (C6): candado «Nv 2» y «puerto»; lo disponible va primero
      const lock = document.createElement('button');
      lock.type = 'button';
      lock.className = 'obra obra-candado';
      lock.hidden = true;
      lock.innerHTML = '<span class="oc-nv"><canvas class="oc-candado" width="40" height="40" aria-hidden="true"></canvas><b></b></span><span class="oc-que"></span>';
      drawPadlock(lock.querySelector('canvas').getContext('2d'), 20, 20, 38);
      lock.addEventListener('click', () => {
        if (lock._msg) this.hint(lock._msg, 'info');
      });
      lock.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse' && lock._kind && this._game && this._human) this._ficha.showBuilding(this._game, this._human, lock._kind, lock, 'hover');
      });
      lock.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse' && this._ficha.cur?.mode === 'hover') this._ficha.hide();
      });
      list.append(lock);
      box.append(tab, list);
      bar.append(box);
      this._groups.push({ group, box, tab, list, lock, icon: gIcon, count: gCount, shown: 'grupo' });
    }
    whenAtlasLoads(() => this.repaintIcons());
    // Ficha de lo que da cada cosa (doc-1.7)
    this._ficha = new FichaUI($('hud'), {
      iconFor: (k) => {
        this._iconUrls ??= new Map();
        if (!this._iconUrls.has(k)) {
          // (la capital y su mejora: el emblema del ayuntamiento)
          const c = k === 'capital' || k === 'capUp' ? this._capIcon() : this._buildIcons.get(k);
          this._iconUrls.set(k, c ? c.toDataURL() : '');
        }
        return this._iconUrls.get(k);
      },
      onCancel: (k) => k && this.handlers.onBuildMode?.(k),
      // Construir en lote: lo que se enseña y lo que se toca en la franja de colocar
      lote: () => this.handlers.batchInfo?.() || null,
      onBatch: (what, v) => {
        if (what === 'size') this.handlers.onBatchSize?.(v === 'max' ? 'max' : Number(v));
        else if (what === 'upgrade') this.handlers.onBatchUpgrade?.();
        else if (what === 'line') this.handlers.onBatchLine?.();
        else this.handlers.onBatchConfirm?.();
      },
      onUpgrade: () => this.handlers.onUpgradeCapital?.(),
      onUpgradeOwned: (b) => this.handlers.onUpgradeBuilding?.(b),
    });
    // Tocar fuera cierra la ficha que se abrió al mantener pulsado o al tocar un bono
    document.addEventListener('pointerdown', (e) => {
      const f = this._ficha;
      if (!f.cur || f.cur.mode === 'hover' || f.cur.mode === 'dock') return;
      if (e.target.closest?.('#cap-emblema')) return;
      if (f.el.contains(e.target) || (f.cur.anchor && f.cur.anchor.contains(e.target))) return;
      f.hide();
    });
    // Bonos activos (lugares de interés, capital, para siempre): iconos arriba a la derecha
    $('bonos').addEventListener('pointerover', (e) => {
      const chip = e.target.closest('.bufo');
      if (e.pointerType === 'mouse' && chip) this._showBonus(chip);
    });
    $('bonos').addEventListener('pointerout', (e) => {
      if (e.pointerType === 'mouse' && this._ficha.cur?.mode === 'bono' && !e.relatedTarget?.closest?.('.bufo')) this._ficha.hide();
    });
    $('bonos').addEventListener('click', (e) => {
      const chip = e.target.closest('.bufo');
      if (!chip) return;
      if (this._ficha.cur?.mode === 'bono' && this._ficha.cur.anchor === chip) this._ficha.hide();
      else this._showBonus(chip);
    });


    // Bandeja del móvil: flota encima del panel (que recorta lo que sobresale)
    const tray = document.createElement('div');
    tray.id = 'bandeja-obras';
    tray.className = 'bandeja-obras';
    tray.hidden = true;
    $('hud').append(tray);
    this._tray = tray;
    // El tutorial abre un grupo para enseñar uno de sus edificios
    bar.addEventListener('abrir-grupo', (e) => this.openGroup(e.detail || null));
    // La bandeja se cierra al tocar fuera o con Escape
    document.addEventListener('pointerdown', (e) => {
      if (this._openGroup && !bar.contains(e.target) && !tray.contains(e.target)) this.openGroup(null);
    });
    window.addEventListener('resize', () => this.openGroup(null));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this._openGroup) this.openGroup(null);
    });

    // Clasificación, combates y avisos: cabecera que pliega el panel (se recuerda)
    this._unread = 0;
    for (const id of ['clasificacion', 'combates', 'avisos']) {
      this._foldable($(id), (folded) => {
        if (id === 'avisos' && !folded) this._setUnread(0);
      });
    }

    // Panel inferior: se puede minimizar (botón o tecla V); se recuerda
    const panel = $('panel-jugador');
    const setFolded = (folded, animate = false) => {
      // La altura pasa de una a otra con una transición (antes saltaba)
      const h0 = animate && !panel.hidden && !document.body.classList.contains('sin-animaciones') ? panel.getBoundingClientRect().height : 0;
      panel.classList.toggle('plegado', folded);
      $('hud').classList.toggle('pj-plegado', folded);
      if (h0 && panel.animate) {
        const h1 = panel.getBoundingClientRect().height;
        if (Math.abs(h1 - h0) > 2) {
          panel.style.overflow = 'hidden';
          const a = panel.animate([{ height: `${h0}px` }, { height: `${h1}px` }], { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
          a.onfinish = a.oncancel = () => {
            panel.style.overflow = '';
          };
        }
      }
      $('pj-plegar').setAttribute('aria-expanded', String(!folded));
      $('pj-plegar').title = folded ? 'Mostrar el panel completo (tecla V)' : 'Minimizar el panel (tecla V)';
      try {
        localStorage.setItem('trinchera.panelPlegado', folded ? '1' : '0');
      } catch {
        // sin almacenamiento: solo dura esta visita
      }
    };
    let folded = false;
    try {
      folded = localStorage.getItem('trinchera.panelPlegado') === '1';
    } catch {
      folded = false;
    }
    setFolded(folded);
    $('pj-plegar').addEventListener('click', () => setFolded(!panel.classList.contains('plegado'), true));
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || $('hud').hidden) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      // Atajos: V panel, I desarrollo
      if (e.code === 'KeyV') setFolded(!panel.classList.contains('plegado'), true);
      else if (e.code === 'KeyI') this.toggleDev();
    });
    // En el ordenador (pantalla ancha y ratón): edificios en una barra propia
    // abajo en el centro y el resto del panel abajo a la izquierda. En el
    // móvil y las pantallas estrechas, todo junto como siempre.
    const obras = panel.querySelector('.pj-obras');
    const wide = window.matchMedia?.('(min-width: 1240px) and (min-height: 620px) and (hover: hover) and (pointer: fine)');
    const layout = () => {
      const desk = !!wide?.matches;
      if (desk) this.openGroup(null);
      $('hud').classList.toggle('escritorio', desk);
      // Con los dedos se acerca pellizcando, y a tu nación te lleva la flecha «TÚ»
      $('hud').classList.toggle('tactil', !desk && !!window.matchMedia?.('(pointer: coarse)').matches);
      // En el ordenador, los edificios a la vista en la barra del centro, bajo
      // la fuerza de ataque; en el móvil, los grupos en el panel y su bandeja
      $('barra-obras').hidden = !desk;
      if (desk && obras.parentElement !== $('barra-obras')) $('barra-obras').append(obras);
      else if (!desk && obras.parentElement !== panel) panel.append(obras);
    };
    layout();
    wide?.addEventListener?.('change', layout);
    // Su altura real, para que los avisos se coloquen encima cuando no caben al lado
    if (typeof ResizeObserver !== 'undefined') {
      const pie = $('pie-centro') || panel;
      // En #hud, que es donde se usan todas: escritas en la raíz, cada cambio
      // obligaba a recalcular los estilos de la página entera (menús
      // incluidos), y en un móvil eso son 14 ms por escritura frente a 8
      const root = $('hud').style;
      // (solo si cambia: escribir lo mismo vuelve a medir y encadena avisos)
      const setVar = (name, v, st = root) => {
        if (st.getPropertyValue(name) !== v) st.setProperty(name, v);
      };
      new ResizeObserver(() => setVar('--pj-alto', `${Math.round(pie.offsetHeight)}px`)).observe(pie);
      // Y la del banco (el minimapa va encima; en pantallas medianas, el pie a
      // su derecha); 0 si no hay capital
      const banco = $('pj-banco');
      new ResizeObserver(() => {
        setVar('--banco-alto', `${Math.round(banco.offsetHeight)}px`);
        setVar('--banco-w', `${Math.round(banco.offsetWidth)}px`);
      }).observe(banco);
      // La pila de abajo en el móvil (C5): el cartel del dominio; encima, el
      // aviso central o la ficha del edificio que colocas; luego la pista; y
      // arriba del todo, los avisos. Cada altura lleva ya su separación (8 px)
      // y vale 0 si no está.
      const ficha = this._ficha?.el;
      const tall = (el) => (el && !el.hidden && el.offsetHeight ? `${Math.round(el.offsetHeight) + 8}px` : '0px');
      const stack = () => {
        const dock = ficha && ficha.classList.contains('ficha-dock') ? ficha : null;
        const aviso = $('aviso');
        setVar('--dominio-alto', tall($('dominio')));
        setVar('--modo-alto', tall(!aviso.hidden && aviso.offsetHeight ? aviso : dock));
        setVar('--pista-alto', tall($('pista')));
        // La altura de los avisos solo le sirve a la columna izquierda (su
        // alto máximo) y cambia en cada fotograma mientras un aviso se pliega:
        // se escribe allí, y solo el valor final
        clearTimeout(avisosT);
        avisosT = setTimeout(() => setVar('--avisos-alto', tall($('avisos')), izq), 140);
      };
      const izq = $('columna-izquierda').style;
      let avisosT = 0;
      const ro = new ResizeObserver(stack);
      for (const el of [$('dominio'), $('aviso'), $('pista'), $('avisos'), ficha]) if (el) ro.observe(el);
    }

    // Clasificación: los 3 primeros y tú; «Ver todas» la amplía (se recuerda)
    const lb = $('clasificacion');
    let wideLb = false;
    try {
      wideLb = localStorage.getItem('trinchera.clasifAmpliada') === '1';
    } catch {
      wideLb = false;
    }
    const setWideLb = (on) => {
      lb.classList.toggle('lb-ampliada', on);
      $('lb-ver').setAttribute('aria-expanded', String(on));
      this._lbVerTxt = '';
      try {
        localStorage.setItem('trinchera.clasifAmpliada', on ? '1' : '0');
      } catch {
        // sin almacenamiento
      }
    };
    setWideLb(wideLb);
    $('lb-ver').addEventListener('click', () => setWideLb(!lb.classList.contains('lb-ampliada')));
    // Territorio o valor económico (oro + edificios); se recuerda
    try {
      this._lbMode = localStorage.getItem('trinchera.clasifModo') === 'valor' ? 'valor' : 'tierra';
    } catch {
      this._lbMode = 'tierra';
    }
    const paintMode = () => {
      for (const b of document.querySelectorAll('#lb-modo [data-lb]')) b.setAttribute('aria-checked', String(b.dataset.lb === this._lbMode));
      lb.classList.toggle('lb-valor', this._lbMode === 'valor');
      const head = lb.querySelector('.lb-cab .pct');
      if (head) head.textContent = this._lbMode === 'valor' ? 'Valor' : 'Tierra';
    };
    paintMode();
    $('lb-modo')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lb]');
      if (!b || b.dataset.lb === this._lbMode) return;
      this._lbMode = b.dataset.lb;
      try {
        localStorage.setItem('trinchera.clasifModo', this._lbMode);
      } catch {
        // sin almacenamiento
      }
      paintMode();
      this._lbAt = 0;
      if (this._game && this._human) this._updateLeaderboard(this._game, this._human, this._game.map.landCount);
    });

    // Controles del mapa (doc-2.6): zoom, tu nación, pantalla completa y minimapa
    $('zoom-mas')?.addEventListener('click', () => this.handlers.onZoom?.(1.45));
    $('zoom-menos')?.addEventListener('click', () => this.handlers.onZoom?.(1 / 1.45));
    $('btn-minimapa')?.addEventListener('click', () => $('minimapa-plegar')?.click());
    const fsBtn = $('btn-pantalla');
    if (fsBtn) {
      const root = document.documentElement;
      if (!root.requestFullscreen && !root.webkitRequestFullscreen) fsBtn.hidden = true;
      fsBtn.addEventListener('click', () => {
        const on = document.fullscreenElement || document.webkitFullscreenElement;
        try {
          if (on) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
          else (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root)?.catch?.(() => {});
        } catch {
          /* el navegador no deja: nada */
        }
      });
      document.addEventListener('fullscreenchange', () => fsBtn.classList.toggle('activo', !!document.fullscreenElement));
    }
    // Avisos: los que llegan salen arriba a la derecha (bajo las propuestas
    // de alianza) y la campana guarda los últimos
    $('columna-derecha').append($('avisos'));
    this._history = [];
    const hist = $('avisos-historial');
    const bell = $('btn-avisos');
    const closeHist = () => {
      hist.hidden = true;
      bell.setAttribute('aria-expanded', 'false');
    };
    bell.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!hist.hidden) return closeHist();
      this._renderHistory();
      hist.hidden = false;
      bell.setAttribute('aria-expanded', 'true');
      this._setUnread(0);
    });
    document.addEventListener('pointerdown', (e) => {
      if (!hist.hidden && !hist.contains(e.target) && !bell.contains(e.target)) closeHist();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !hist.hidden) closeHist();
    });
    $('ah-silenciar').addEventListener('click', () => {
      $('avisos').querySelector('.cab-plegable').click();
      this._renderHistory();
    });

    // Información avanzada: mientras se mantiene Mayús (en el móvil, el botón
    // «Detalles» de cada ficha). Lo marcado con .av solo se ve entonces
    const setAdvanced = (on) => {
      const root = document.documentElement;
      if (root.classList.contains('info-avanzada') === on) return;
      root.classList.toggle('info-avanzada', on);
      document.dispatchEvent(new CustomEvent('info-avanzada', { detail: on }));
    };
    this.setAdvanced = setAdvanced;
    // Ajuste «Información avanzada siempre»: Mayús ya no hace falta, y al soltarla sigue a la vista
    this.alwaysAdvanced = false;
    this.setAlwaysAdvanced = (on) => {
      this.alwaysAdvanced = !!on;
      document.documentElement.dataset.avSiempre = on ? '1' : '';
      setAdvanced(this.alwaysAdvanced);
    };
    document.addEventListener('info-avanzada', () => (this._tipSize = null));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Shift' && !e.repeat) setAdvanced(true);
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') setAdvanced(this.alwaysAdvanced);
    });
    window.addEventListener('blur', () => setAdvanced(this.alwaysAdvanced));

    $('lista-clasificacion').addEventListener('click', (e) => {
      const li = e.target.closest('li[data-id]');
      if (li) this.handlers.onFocusPlayer?.(Number(li.dataset.id));
    });

    // Tarjetas de combate: ✕ = retirarse; el resto de la tarjeta lleva la cámara al frente
    $('frentes').addEventListener('click', (e) => {
      // «y N combates más»: se despliegan todos (o se vuelven a plegar)
      if (e.target.closest('.f-todos')) {
        this._allFronts = !this._allFronts;
        return;
      }
      if (e.target.closest('.f-mas')) return; // (lo lleva su propio botón)
      const retreat = e.target.closest('button[data-target]');
      if (retreat) {
        this.handlers.onCancelAttack?.(Number(retreat.dataset.target));
        return;
      }
      const card = e.target.closest('[data-key]');
      if (card) this.handlers.onFocusFront?.(card.dataset.key);
    });
    $('frentes').addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.key) {
        e.preventDefault();
        this.handlers.onFocusFront?.(e.target.dataset.key);
      }
    });
  }

  on(handlers) {
    Object.assign(this.handlers, handlers);
  }

  /**
   * Suelta todo lo que guardaba de la partida anterior (la pantalla final y
   * los datos de economía la mantenían viva durante la siguiente: en el
   * móvil, más de 100 MB del mapa del mundo).
   */
  releaseGame() {
    if (this.fin) {
      this.fin.hide();
      this.fin.data = null;
    }
    if (this._ecoSnaps) this._ecoSnaps.length = 0;
    this._textTweens?.clear();
  }

  /** Vuelve a dibujar los iconos del panel de construir (si el navegador descartó su contenido). */
  repaintIcons() {
    this._iconUrls?.clear();
    this._emblemLvl = this._capIconLvl = null;
    for (const [kind, icon] of this._buildIcons) drawBuildButton(icon, kind);
    for (const group of this._groups) group.shown = null;
  }

  /** Oculta la interfaz de partida (al volver al inicio). */
  hideHud() {
    this.reserva?.close();
    // Solo los diálogos de la partida (los del menú, como la guía abierta desde el inicio, siguen)
    cerrarDialogos((el) => ['fin', 'confirmar', 'menu-partida'].includes(el.id));
    $('hud').hidden = true;
    $('fin').hidden = true;
    $('confirmar').hidden = true;
    $('eventos').replaceChildren();
    this._setUnread(0);
  }

  /** Mensaje fijo de estado de la red (o vacío para quitarlo). */
  setNetNote(text) {
    const box = $('aviso');
    if (text) {
      $('aviso-texto').textContent = text;
      box.hidden = false;
      box.dataset.red = '1';
    } else if (box.dataset.red) {
      delete box.dataset.red;
      box.hidden = true;
    }
  }

  /** Por qué objetivo se va (para guardar la partida y seguirla). */
  get objectiveIndex() {
    return this._obj ? this._obj.index : 0;
  }

  set objectiveIndex(n) {
    if (this._obj) this._obj.index = Math.max(0, Math.min(this._obj.order.length, n | 0));
  }

  showHud() {
    // Los consejos empiezan de cero en cada partida
    this._advice?.reset();
    // Objetivos (A6): de cero en cada partida
    this._obj = new ObjectiveTracker(this.objectiveOrder === 'guiada' ? GUIDED_ORDER : NORMAL_ORDER);
    this._obj.guided = this.objectiveOrder === 'guiada';
    this._objOff = false;
    this._objKey = '';
    this._objFlashUntil = 0;
    // (doc-2.16) y la tarjeta del punto en disputa, también
    this._dispRound = null;
    this._dispOff = null;
    this._dispPoints = null;
    this._dispKey = '';
    $('objetivo').classList.remove('disputa', 'urgente');
    $('objetivo').hidden = true;
    this._bindObjective();
    this._fullSince = 0;
    this._idleSince = 0;
    this._lookSince = 0;
    cerrarDialogos();
    $('hud').hidden = false;
    $('fin').hidden = true;
    $('eventos').replaceChildren();
    this._setUnread(0);
    $('frentes').replaceChildren();
    $('combates').hidden = true;
    $('solicitudes').replaceChildren();
    $('lista-clasificacion').replaceChildren();
    this._requests.clear();
    for (const f of this._fronts.values()) this._dropFront(f);
    this._fronts.clear();
    this._lbRows.clear();
    this._lbAt = -Infinity;
    this._lbIndex.clear();
    for (const c of [this._pop, this._troopsMax, this._gold]) c.value = null;
    this._snap = null;
    this.closeNation();
  }

  // ------------------------------------------------------------- diplomacia

  /**
   * Abre la ficha de la nación `id`. Con `compact` (pantallas pequeñas) sale
   * recogida: una línea con bandera, nombre, relación y tropas que apenas tapa
   * el mapa, y se despliega al tocarla. Si ya había una abierta, la nueva
   * hereda cómo estaba (quien la tenía desplegada está comparando naciones).
   */
  openNation(id, { compact = false } = {}) {
    const panel = $('panel-nacion');
    const open = this.nationId !== 0 && !panel.hidden && !panel._salida;
    this.nationId = id;
    this._breakArmedUntil = 0;
    panel.classList.toggle('plegable', compact);
    this._setNationCompact(compact && (open ? this.nationCompact : true));
    mostrar(panel, { x: 12, y: 0 });
  }

  _setNationCompact(compact) {
    this.nationCompact = compact;
    $('panel-nacion').classList.toggle('compacta', compact);
    const more = $('pn-mas');
    more.setAttribute('aria-expanded', String(!compact));
    more.setAttribute('aria-label', compact ? 'Ver más' : 'Ver menos');
  }

  closeNation() {
    this.nationId = 0;
    ocultar($('panel-nacion'), { x: 12, y: 0 });
  }

  _updateNation(game, human, ratio) {
    if (!this.nationId) return;
    const p = game.players[this.nationId];
    if (!p || !p.alive) {
      this.closeNation();
      return;
    }
    const allied = human.allies.has(p.id);
    const swatch = $('pn-color');
    if (hasFlag(p.flag)) {
      swatch.className = 'bandera grande';
      swatch.style.cssText = flagCss(p.flag, 24);
    } else {
      swatch.className = 'muestra';
      swatch.style.cssText = `background:${rgbToCss(p.color)}`;
    }
    $('pn-nombre').textContent = p.name;
    // (doc-2.15) Carácter de una nación de la IA: qué esperar de ella
    const character = AI_PROFILES[p.aiProfile];
    const chRow = $('pn-caracter');
    chRow.hidden = !character;
    if (character && chRow.dataset.id !== p.aiProfile) {
      chRow.dataset.id = p.aiProfile;
      const b = document.createElement('b');
      b.textContent = `${character.icon} ${character.name}`;
      chRow.replaceChildren(b, ` · ${character.short}`);
    }
    // Exactas en la ficha desplegada; abreviadas en la compacta (y «No
    // disponible», nunca un 0, si el dato faltara)
    $('pn-tropas').textContent = fmtTroopsExact(p.troops);
    const mini = fmtTroopsKnown(p.troops);
    $('pn-mini-tropas').textContent = mini;
    $('pn-mini').setAttribute('aria-label', `Tropas: ${mini}`);
    $('pn-terr').textContent = formatShare(p.tiles, game.map.landCount);
    // (doc-2.9) Lo que te llevarías de su oro si la eliminas
    $('pn-botin').textContent = `~${formatNumber(Math.floor(Math.max(0, p.gold) * CONFIG.lootShare))}`;
    $('pn-aliados').textContent = p.allies.size
      ? [...p.allies].map((id) => game.players[id].name).join(', ')
      : 'ninguno';

    const chip = $('pn-relacion');
    let relation = 'Neutral';
    let tone = '';
    if (allied) [relation, tone] = ['Aliado', 'bien'];
    else if (p.attacks.has(human.id)) [relation, tone] = ['Te ataca', 'mal'];
    else if (human.attacks.has(p.id)) [relation, tone] = ['En guerra', 'mal'];
    if (game.isTraitor(p)) [relation, tone] = [allied ? 'Aliado · traidor' : 'Traidor', 'mal'];
    chip.textContent = relation;
    chip.className = `chip ${tone}`;

    const btn = $('pn-alianza');
    const playing = game.phase === 'playing' && human.alive;
    let note = '';
    if (allied) {
      btn.dataset.action = 'break';
      if (performance.now() >= this._breakArmedUntil) btn.textContent = 'Romper alianza';
      btn.disabled = !playing;
      btn.className = 'peligro';
      note = `Romperla te marca como traidor ${CONFIG.traitorTicks / 10} s y te hace más fácil de conquistar.`;
    } else {
      btn.dataset.action = 'propose';
      btn.className = 'principal';
      const check = game.canPropose(human, p);
      const incoming = game.pendingRequest(p.id, human.id);
      btn.textContent = incoming ? 'Aceptar su alianza' : check.ok ? 'Proponer alianza' : check.reason;
      btn.disabled = !playing || (!check.ok && !incoming);
      if (game.isTraitor(p)) note = 'Ha traicionado una alianza hace poco.';
    }
    const pct = Math.round(ratio * 100);
    $('pn-env-tropas').textContent = `Enviar ${pct}% tropas (${fmtTroops(human.troops * ratio)})`;
    $('pn-env-oro').textContent = `Enviar ${pct}% oro (${formatNumber(human.gold * ratio)})`;
    $('pn-env-tropas').disabled = $('pn-env-oro').disabled = !allied || !playing;
    if (!allied && !note) note = 'Solo puedes enviar tropas y oro a tus aliados. La cantidad sigue la fuerza de ataque.';
    $('pn-nota').textContent = note;

    // Pacto de no agresión, paz y ayuda
    const diplo = document.querySelector('.pn-diplo');
    diplo.hidden = p.weak;
    const pact = game.pactBetween(human.id, p.id);
    if (pact) {
      const left = formatTime(Math.max(0, (pact.until - game.ticks) / 10));
      chip.textContent = `${pact.kind === 'peace' ? 'Paz' : 'Pacto'} · ${left}`;
      chip.className = 'chip bien';
    }
    const pb = $('pn-pacto');
    if (pact) {
      pb.dataset.action = 'break';
      if (performance.now() >= this._pactArmedUntil) pb.textContent = `Romper ${pact.kind === 'peace' ? 'la paz' : 'el pacto'}`;
      pb.className = 'peligro';
      pb.disabled = !playing;
    } else {
      pb.dataset.action = 'propose';
      pb.className = '';
      const check = game.canOffer(human, p, 'pact');
      const incoming = game.pendingOffer(p.id, human.id, 'pact');
      pb.textContent = incoming ? 'Aceptar su pacto' : check.ok ? `Pacto de no agresión (${CONFIG.pactTicks / 600} min)` : check.reason;
      pb.disabled = !playing || (!check.ok && !incoming) || allied;
      if (allied) pb.textContent = 'Pacto: ya sois aliados';
    }
    const war = game.atWar(human, p);
    document.querySelector('.pn-paz').hidden = !war || !!pact;
    const peace = game.canOffer(human, p, 'peace');
    $('pn-paz').disabled = !playing || !peace.ok;
    $('pn-paz').textContent = peace.ok ? 'Ofrecer paz' : peace.reason;
    $('pn-ayuda').hidden = !allied;
    const helpWait = Math.ceil(((human.helpAt ?? -Infinity) + CONFIG.helpCooldownTicks - game.ticks) / 10);
    $('pn-ayuda').disabled = !playing || helpWait > 0;
    $('pn-ayuda').textContent = helpWait > 0 ? `🆘 Ayuda pedida (${helpWait} s)` : '🆘 Pedir ayuda a tus aliados';
  }

  addRequest(game, evt) {
    const kind = evt.offer || '';
    const key = kind ? `${kind}:${evt.fromId}` : evt.fromId;
    if (this._requests.has(key)) return;
    const p = game.players[evt.fromId];
    const card = document.createElement('div');
    card.className = `solicitud ${kind ? `sol-${kind}` : ''}`;
    const offer = kind ? game.pendingOffer(p.id, game.human?.id, kind) : null;
    const gold = offer && offer.tribute ? ` y <b>${formatNumber(Math.floor(p.gold * offer.tribute))}</b> de oro` : '';
    const what = kind === 'pact' ? `te propone un pacto de no agresión (${CONFIG.pactTicks / 600} min)` : kind === 'peace' ? `te ofrece la paz${gold}` : 'te propone una alianza';
    card.innerHTML = `
      <div class="sol-texto"><span class="muestra" style="background:${rgbToCss(p.color)}"></span>
        <span><b>${escapeHtml(p.name)}</b> ${what}</span></div>
      <div class="sol-botones">
        <button type="button" data-from="${p.id}" data-offer="${kind}" data-accept="0">Rechazar</button>
        <button type="button" class="principal" data-from="${p.id}" data-offer="${kind}" data-accept="1">Aceptar</button>
      </div>
      <div class="sol-tiempo"><div></div></div>`;
    card.hidden = true;
    $('solicitudes').prepend(card);
    mostrar(card, { x: 16, y: 0 });
    this._requests.set(key, card);
  }

  _removeRequest(key) {
    const card = this._requests.get(key);
    this._requests.delete(key);
    if (!card) return;
    // Sale deslizándose y luego se quita
    ocultar(card, { x: 16, y: 0 });
    setTimeout(() => card.remove(), 200);
  }

  _updateRequests(game, human) {
    for (const [key, card] of this._requests) {
      const offer = typeof key === 'string' ? key.split(':') : null;
      const req = offer ? game.pendingOffer(Number(offer[1]), human.id, offer[0]) : game.pendingRequest(key, human.id);
      if (!req) {
        this._removeRequest(key);
        continue;
      }
      const left = Math.max(0, (req.expires - game.ticks) / (offer ? CONFIG.offerTicks : CONFIG.allianceRequestTicks));
      card.querySelector('.sol-tiempo div').style.width = `${left * 100}%`;
    }
  }

  /**
   * Confirmación de abandonar o de rendirse (`surrender`). `host`: eres el
   * anfitrión de una partida en línea con otros jugadores (si sales, se
   * interrumpe para todos, DEV05). Rendirse o abandonar no tiene castigo
   * aparte: te retiras en el puesto en que vas (por detrás de todos los que
   * siguen en pie); en una clasificatoria, ese puesto es el que cuenta.
   */
  confirmExit(ranked = false, { host = false, guests = 0, surrender = false, place = null } = {}) {
    this._confirmSurrender = surrender;
    const parts = [];
    if (host && !surrender) parts.push(`Eres el anfitrión: si sales, la partida se interrumpe para ${guests === 1 ? 'el otro jugador' : (guests ? `los otros ${guests} jugadores` : 'los demás jugadores')} y nadie podrá seguirla.`);
    const where = place ? ` (${place.place}.º de ${place.of})` : '';
    if (surrender) parts.push(`Tu nación se retira ahora${where} y su tierra queda libre. ${ranked ? 'Es una clasificatoria: cuenta ese puesto, sin castigo aparte.' : 'Podrás seguir mirando la partida.'}`);
    else parts.push(ranked ? `Es una clasificatoria: te retiras en el puesto en que vas${where}, sin castigo aparte.` : 'Volverás al menú y se perderá esta partida.');
    $('conf-titulo').textContent = surrender ? '¿Rendirte?' : '¿Abandonar la partida?';
    $('conf-si').textContent = surrender ? '🏳️ Rendirse' : 'Abandonar';
    $('conf-texto').textContent = parts.join(' ');
    abrirDialogo($('confirmar'), { foco: '#conf-no' });
  }

  /**
   * Fin de partida. `progress`: lo que devuelve registrarPartida (economia.js:
   * xp, coins, level, levelUp, achievements, misiones, rango…) o null. `extra`: { rec, game, human, place, stats,
   * outcome, renderRank } (ver fin.js).
   */
  showEnd(title, text, progress = null, extra = {}) {
    this.fin ??= new PantallaFin();
    this.setEndActions(extra.actions || {});
    abrirFin(this.fin, { title, text, progress, ...extra });
  }

  /**
   * Botones de la pantalla final (solo los que de verdad se pueden usar,
   * DEV05): `{ nueva: { label, hidden, disabled, title }, menu: { label }, seguir: { hidden } }`.
   * Sin datos, los de siempre (Revancha, Menú, Seguir mirando).
   */
  setEndActions(a = {}) {
    const set = (id, o = {}, label) => {
      const b = $(id);
      // (los que llevan icono guardan el texto en su .fb-txt)
      (b.querySelector('.fb-txt') || b).textContent = o.label || label;
      b.hidden = !!o.hidden;
      b.disabled = !!o.disabled;
      b.title = o.title || '';
    };
    set('fin-nueva', a.nueva, 'Revancha');
    set('fin-menu', a.menu, 'Menú');
    set('fin-seguir', a.seguir, 'Seguir mirando');
    set('fin-historial', a.historial || { hidden: true }, 'Ver historial');
    // (con un botón más, en el móvil la botonera va en dos filas: ver css)
    $('fin-historial').parentElement.classList.toggle('con-historial', !!a.historial);
  }

  hideEnd() {
    this.fin?.hide();
    cerrarDialogo($('fin'));
  }

  /** Rótulo del reparto: «70 % soldados · 30 % trabajadores». */
  _showShare(s) {
    const pct = Math.round(s * 100);
    $('reparto-valor').textContent = `${pct}%`;
    $('reparto-txt').textContent = `soldados · ${100 - pct}% trab.`;
    $('reparto').style.setProperty('--valor', `${pct}%`);
  }

  setRatio(r) {
    this._ratio = r;
    $('ratio').value = Math.round(r * 100);
    $('ratio-valor').textContent = `${Math.round(r * 100)}%`;
    if (this._snap) this._paintReserve({ ...hudSnapshot(this._snap.reserva, r), fija: this._snap.fija });
  }

  /** Reserva y próximo envío, del mismo turno (una sola fuente de datos). */
  _paintReserve(snap) {
    this._snap = snap;
    const reserva = fmtTroopsCount(snap.reserva);
    // Con oro fijo, la cifra grande de «Tropas» es la reserva: la misma, sin animar
    if (snap.fija && $('pj-pob').textContent !== reserva) $('pj-pob').textContent = reserva;
    const envio = `Envías ${fmtTroops(snap.envio)}`;
    const quedan = `Quedan ${fmtTroops(snap.reserva - snap.envio)}`;
    if ($('ratio-resto').textContent !== quedan) $('ratio-resto').textContent = quedan;
    if ($('pj-tropas').textContent !== reserva) $('pj-tropas').textContent = reserva;
    if ($('ratio-tropas').textContent !== envio) $('ratio-tropas').textContent = envio;
  }

  /** El próximo envío con la fuerza de ataque actual (internas), el mismo que ves en el panel. */
  nextSend(human) {
    if (this._snap) return this._snap.envio;
    return human ? hudSnapshot(human.troops, this._ratio).envio : 0;
  }

  /** Al historial de la campana (los últimos 15). */
  _remember(evt) {
    if (!this._history) return;
    this._history.unshift({ text: stripLeadingEmoji(evt.text), kind: evt.kind || 'info', cat: eventCategory(evt.text), tick: evt.tick ?? this._game?.ticks ?? 0 });
    if (this._history.length > 15) this._history.length = 15;
    if (!$('avisos-historial').hidden) this._renderHistory();
  }

  /** ¿Te toca a ti, a un aliado o es entre vecinos tuyos? */
  _relevant(ids) {
    return eventRelevant(this._game, this._human, ids);
  }

  pushEvent(evt) {
    // Respuestas a tus acciones: una pista breve encima del panel
    if (evt.feedback) {
      this._hint(stripLeadingEmoji(evt.text), evt.kind);
      return;
    }
    // Lo grande sale en la tira dorada (y queda en la campana); las colonias se
    // ven caer en el mapa, con sus monedas: de ellas, solo se celebra la primera
    if (evt.momento) {
      const m = momentoDe(evt, { colonias: this._human?.stats.colonies || 0 });
      this._remember(evt);
      if (m) this._tira(m);
      return;
    }
    if (!isImportant(evt.text)) return;
    // Lo que pasa entre otros (alianzas, traiciones, eliminaciones) solo sale
    // en pantalla si te toca (eventRelevant); si no, queda en la campana
    if (evt.bot && !evt.who) return; // (las colonias que caen: se ve en el mapa)
    if (evt.who && !this._relevant(evt.who)) {
      this._remember(evt);
      return;
    }
    if (/^🏰 Capital a nivel/u.test(evt.text)) {
      this._remember(evt); // (ya lo cuenta la tira dorada: showLevelUp)
      return;
    }
    const box = $('eventos');
    const now = performance.now();
    // El mismo aviso varias veces seguidas: un solo aviso con contador
    const last = this._lastEvent;
    if (last && last.text === evt.text && now - last.at < 4000 && last.el.isConnected) {
      last.count++;
      last.at = now;
      last.el.querySelector('.ev-veces').textContent = `×${last.count}`;
      last.el.classList.remove('rebote');
      void last.el.offsetWidth; // reinicia la animación del rebote
      last.el.classList.add('rebote');
      return;
    }
    const el = document.createElement('div');
    const cat = eventCategory(evt.text);
    this._remember(evt);
    el.className = `evento ${evt.kind || 'info'} cat-${cat}`;
    el.style.setProperty('--dur', `${EVENT_MS}ms`);
    const icon = document.createElement('span');
    icon.className = 'ev-icono';
    icon.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${EVENT_ICONS[cat]}</svg>`;
    const text = document.createElement('span');
    text.className = 'ev-texto';
    text.textContent = stripLeadingEmoji(evt.text);
    const times = document.createElement('span');
    times.className = 'ev-veces';
    const bar = document.createElement('span');
    bar.className = 'ev-tiempo';
    el.append(icon, text, times, bar);
    // Los nuevos entran por abajo, junto a la esquina; los viejos suben y se van
    box.append(el);
    this._lastEvent = { text: evt.text, at: now, count: 1, el };
    const live = [...box.children].filter((c) => !c.classList.contains('saliendo'));
    for (const old of live.slice(0, Math.max(0, live.length - MAX_EVENTS))) this._dismissEvent(old);
    setTimeout(() => this._dismissEvent(el), EVENT_MS);
    if ($('avisos').classList.contains('plegado')) {
      this._setUnread(this._unread + 1);
      const cab = $('avisos').querySelector('.cab-plegable');
      cab.classList.remove('aviso-nuevo', 'aviso-peligro');
      void cab.offsetWidth;
      cab.classList.add(evt.kind === 'danger' ? 'aviso-peligro' : 'aviso-nuevo');
    }
    this._syncAvisos();
  }

  /**
   * Pulsar repite (F4): `fire` al pulsar y, mientras se mantenga, cada 0,5 s
   * (con el ratón, el dedo o la tecla Intro/Espacio).
   */
  _holdRepeat(el, fire) {
    let timer = 0;
    const stop = () => {
      clearInterval(timer);
      timer = 0;
      el.classList.remove('pulsado');
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      stop();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      el.classList.add('pulsado');
      fire();
      timer = setInterval(fire, 500);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, stop);
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      // (el teclado: Intro o Espacio dan un clic sin pointerdown)
      if (e.detail === 0) fire();
    });
  }

  /**
   * La ficha del candado de un grupo (C6): el nivel del ayuntamiento que
   * desbloquea lo siguiente y qué («🔒 Nv 2 · puerto y buque»; «+1» si hay
   * más para después). Oculta si no queda nada bloqueado.
   */
  _lockChip(g, game) {
    const low = (s) => (/^[A-ZÁÉÍÓÚÑ]{2,}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
    const locked = g.group.kinds.filter((k) => game.isAllowed(k) && this._buildButtons.get(k)._need > 0).map((k) => ({ k, need: this._buildButtons.get(k)._need }));
    const lock = g.lock;
    if (!locked.length) {
      if (!lock.hidden) lock.hidden = true;
      return;
    }
    const lvl = Math.min(...locked.map((x) => x.need));
    const next = locked.filter((x) => x.need === lvl);
    const names = next.map((x) => low(BUILDINGS[x.k].short || BUILDINGS[x.k].name));
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : names[0];
    const more = locked.length - next.length;
    const key = `${lvl}|${list}|${more}`;
    if (lock._key !== key) {
      lock._key = key;
      lock._kind = next[0].k;
      lock._msg = `Sube el ayuntamiento al nivel ${lvl} para desbloquear ${list}`;
      lock.querySelector('.oc-nv b').textContent = `Nv ${lvl}`;
      lock.querySelector('.oc-que').textContent = more ? `${list} +${more}` : list;
      lock.title = locked
        .slice()
        .sort((a, b) => a.need - b.need)
        .map((x) => `Nv ${x.need}: ${low(BUILDINGS[x.k].name)}`)
        .join(' · ');
      lock.setAttribute('aria-label', lock._msg);
    }
    if (lock.hidden) lock.hidden = false;
  }

  /** Pista breve (2,5 s) encima del panel de abajo. */
  /** Pista breve encima del panel (pública). */
  hint(text, kind = 'info') {
    if (text) this._hint(text, kind);
  }

  _hint(text, kind = 'info') {
    const el = $('pista');
    el.textContent = text;
    el.className = `pista ${kind}`;
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('visible');
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => {
      el.classList.remove('visible');
      this._hintTimer = setTimeout(() => {
        el.hidden = true;
      }, 300);
    }, 2500);
  }

  /** Sale deslizándose a la derecha y se pliega para que los demás bajen sin saltos. */
  _dismissEvent(el) {
    if (!el.isConnected || el.classList.contains('saliendo')) return;
    el.style.maxHeight = `${el.offsetHeight}px`;
    void el.offsetHeight;
    el.classList.add('saliendo');
    setTimeout(() => {
      el.remove();
      this._syncAvisos();
    }, 450);
  }

  /** El recuadro de avisos se oculta si no hay ninguno (salvo plegado, para poder abrirlo). */
  _syncAvisos() {
    $('avisos').classList.toggle('vacio', !$('eventos').children.length && !this._unread);
  }

  /** Lista de los últimos avisos (la campana). */
  _renderHistory() {
    const list = $('ah-lista');
    const items = (this._history || []).map((h) => {
      const li = document.createElement('li');
      li.className = `ah-item ${h.kind} cat-${h.cat}`;
      const icon = document.createElement('span');
      icon.className = 'ev-icono';
      icon.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${EVENT_ICONS[h.cat]}</svg>`;
      const text = document.createElement('span');
      text.className = 'ah-texto';
      text.textContent = h.text;
      const when = document.createElement('small');
      when.className = 'ah-cuando';
      when.textContent = formatTime(Math.max(0, ((h.tick - CONFIG.spawnTicks) * TICK_MS) / 1000));
      li.append(icon, text, when);
      return li;
    });
    list.replaceChildren(...items);
    $('ah-vacio').hidden = items.length > 0;
    const muted = $('avisos').classList.contains('plegado');
    const b = $('ah-silenciar');
    b.textContent = muted ? 'Mostrar en pantalla' : 'Ocultar en pantalla';
    b.setAttribute('aria-pressed', String(muted));
  }

  _setUnread(n) {
    this._unread = n;
    const dot = $('avisos-punto');
    if (dot) {
      dot.hidden = !n;
      dot.textContent = n > 9 ? '9+' : n ? String(n) : '';
    }
    const badge = $('cab-avisos');
    badge.textContent = n ? String(n) : '';
    badge.classList.toggle('nuevos', n > 0);
    this._syncAvisos();
  }

  /**
   * Panel plegable: la cabecera (.cab-plegable) pliega o despliega el cuerpo.
   * El estado se recuerda en este navegador. `onChange(folded)` opcional.
   */
  _foldable(section, onChange) {
    const key = `trinchera.plegado.${section.dataset.plegable}`;
    const btn = section.querySelector('.cab-plegable');
    const set = (folded, save = true) => {
      section.classList.toggle('plegado', folded);
      btn.setAttribute('aria-expanded', String(!folded));
      if (save) {
        try {
          localStorage.setItem(key, folded ? '1' : '0');
        } catch {
          // sin almacenamiento: dura esta visita
        }
      }
      onChange?.(folded);
    };
    // En el móvil (también en horizontal), la clasificación empieza plegada (una píldora con tu puesto) si no se eligió otra cosa
    const smallDefault = section.dataset.plegable === 'clasificacion' && typeof matchMedia === 'function' && matchMedia('(max-width: 720px), (max-height: 500px)').matches;
    let folded = smallDefault;
    try {
      const saved = localStorage.getItem(smallDefault ? `${key}.movil` : key);
      if (saved != null) folded = saved === '1';
    } catch {
      // sin almacenamiento
    }
    set(folded, false);
    btn.addEventListener('click', () => {
      const f = !section.classList.contains('plegado');
      set(f, !smallDefault);
      if (smallDefault) {
        try {
          localStorage.setItem(`${key}.movil`, f ? '1' : '0');
        } catch {
          // sin almacenamiento
        }
      }
    });
  }

  /**
   * Botín: monedas que salen de (sx, sy) en pantalla, se abren un poco y
   * vuelan hasta tu contador de oro, que da un golpe al recibirlas.
   */
  flyCoins(sx, sy, small = false) {
    const target = $('pj-oro');
    if (!target || target.closest('[hidden]')) return;
    const r = target.getBoundingClientRect();
    const tx = r.left + Math.min(24, r.width / 2);
    const ty = r.top + r.height / 2;
    const n = small ? 7 : 12;
    // El oro sube cuando llegan las monedas, no antes
    this._gold.hold(820);
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'moneda-vuela';
      document.body.append(c);
      const jx = sx + (Math.random() - 0.5) * 90;
      const jy = sy - 20 - Math.random() * 50;
      const anim = c.animate(
        [
          { transform: `translate(${sx}px, ${sy}px) scale(0.5)`, opacity: 0 },
          { transform: `translate(${jx}px, ${jy}px) scale(1.15)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${tx}px, ${ty}px) scale(0.75)`, opacity: 0.95 },
        ],
        { duration: 850 + i * 40, delay: i * 40, easing: 'cubic-bezier(0.45, 0, 0.7, 0.5)', fill: 'both' },
      );
      anim.onfinish = () => {
        c.remove();
        // Cada moneda que llega da un pequeño salto a la cifra
        target.animate?.([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
      };
    }
    clearTimeout(this._goldHit);
    this._goldHit = setTimeout(() => {
      target.classList.remove('oro-golpe');
      void target.offsetWidth; // reinicia la animación
      target.classList.add('oro-golpe');
    }, 850);
  }

  _counter(el, fmt, dur) {
    const c = new Counter(el, fmt, dur);
    this._counters.add(c);
    return c;
  }

  /**
   * Cifras principales del panel (tropas, población, máximo y oro): se leen
   * en cuanto cambia el turno, no cada 200 ms, para que cuenten sin tirones.
   * Llamar en cada fotograma; solo hace algo cuando hay turno nuevo.
   */
  liveNumbers(game, human) {
    if (!human || game.ticks === this._liveTick) return;
    this._liveTick = game.ticks;
    const fija = human.economy !== 'workers';
    this._paintReserve({ ...hudSnapshot(human.troops, this._ratio), fija });
    if (!fija) this._pop.set(human.population());
    this._troopsMax.set(human.maxTroops());
    this._gold.set(human.gold);
  }

  /**
   * Cuenta atrás grande en los últimos 5 s del despliegue y, al empezar la
   * conquista, el sello «¡Comienza!».
   */
  _countdown(game) {
    const box = $('cuenta-atras');
    let text = '';
    if (game.phase === 'spawn') {
      const left = Math.ceil(((CONFIG.spawnTicks - game.ticks) * TICK_MS) / 1000);
      if (left >= 1 && left <= 5) text = String(left);
    } else if (game.phase === 'playing' && game.ticks - CONFIG.spawnTicks < 9) text = '¡Comienza!';
    if (text === (this._countText || '')) return;
    const prev = this._countText;
    this._countText = text;
    if (!text) {
      ocultar(box, { y: 0, scale: 1.1, ms: 260, base: 'translate(-50%, -50%)' });
      return;
    }
    box.textContent = text;
    box.classList.toggle('sello', text.length > 1);
    box.hidden = false;
    if (box._salida) {
      box._salida.cancel();
      box._salida = null;
    }
    if (box.animate && !document.body.classList.contains('sin-animaciones')) {
      box.animate(
        [{ opacity: 0, transform: 'translate(-50%, -50%) scale(1.8)' }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.35 }, { opacity: 1, transform: 'translate(-50%, -50%) scale(0.96)' }],
        { duration: prev && prev.length > 1 ? 400 : 700, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      );
    }
  }

  /** Botones de la tarjeta de objetivos (una vez). */
  _bindObjective() {
    if (this._objBound) return;
    this._objBound = true;
    const box = $('objetivo');
    $('ob-cerrar').addEventListener('click', (e) => {
      e.stopPropagation();
      // (doc-2.16) Con un punto en disputa en la tarjeta: se quita solo esta ronda
      if (box.classList.contains('disputa')) {
        this._dispOff = this._dispRound;
        return;
      }
      this._objOff = true;
      ocultar(box, { x: -10 });
      // Fuera de la partida guiada, queda apagado también para las siguientes (Ajustes → Partida)
      if (!this._obj?.guided) this.handlers.onObjectivesOff?.();
    });
    // En el móvil, tocar la tarjeta enseña la pista; con un punto en disputa, lleva hasta él
    box.addEventListener('click', () => {
      if (!box.classList.contains('disputa')) {
        box.classList.toggle('ver-pista');
        return;
      }
      const pts = this._dispPoints || [];
      if (!pts.length) return;
      this.handlers.onLocatePoint?.(pts[(this._dispTap = (this._dispTap || 0) + 1) % pts.length]);
    });
  }

  /**
   * Tarjeta de objetivos (A6, objetivos.js): el siguiente objetivo con su
   * pista y su avance. Al cumplirse se tacha y brilla un momento
   * (`onObjectiveDone`, para el sonido) y pasa al siguiente. En la partida
   * guiada sale siempre («Paso 2 de 5»); en las demás, si está activada en
   * Ajustes.
   */
  _updateObjective(game, human) {
    const box = $('objetivo');
    const tr = this._obj;
    if (this._updateDispute(game, human, box)) return;
    const show = tr && !this._objOff && (tr.guided || this.objectives !== false) && human && human.alive && game.phase === 'playing';
    if (!show) {
      if (!box.hidden) box.hidden = true;
      return;
    }
    const now = performance.now();
    if (now < (this._objAt || 0) || now < this._objFlashUntil) return;
    this._objAt = now + 400;
    const st = tr.update(game, human);
    if (st.justDone.length) {
      const id = st.justDone[st.justDone.length - 1];
      $('ob-paso').textContent = tr.guided ? `Paso ${st.index} de ${st.total} · ¡hecho!` : '¡Objetivo cumplido!';
      $('ob-texto').textContent = objectiveText(id, game);
      $('ob-pista').textContent = st.current ? `Siguiente: ${objectiveText(st.current, game)}` : tr.guided ? '¡Has completado la partida guiada!' : '';
      $('ob-barra').style.transform = 'scaleX(1)';
      $('ob-barra-caja').hidden = false;
      box.classList.add('cumplido');
      if (box.hidden) mostrar(box, { x: -10 });
      this._objKey = '';
      this._objFlashUntil = now + 1800;
      this.handlers.onObjectiveDone?.(id, st);
      return;
    }
    box.classList.remove('cumplido');
    box.classList.toggle('guiada', !!tr.guided);
    if (!st.current) {
      if (!box.hidden) ocultar(box, { x: -10 });
      return;
    }
    const id = st.current;
    const prog = objectiveProgress(id, game, human);
    const detail = objectiveDetail(id, game, human);
    const key = `${id}|${detail}`;
    if (key !== this._objKey) {
      this._objKey = key;
      $('ob-paso').textContent = tr.guided ? `Paso ${st.index + 1} de ${st.total}` : 'Siguiente objetivo';
      $('ob-texto').textContent = objectiveText(id, game);
      $('ob-pista').textContent = detail ? `${OBJECTIVES[id].hint} · ${detail}` : OBJECTIVES[id].hint;
      box.title = $('ob-pista').textContent;
      $('ob-barra-caja').hidden = prog == null;
    }
    if (prog != null) $('ob-barra').style.transform = `scaleX(${prog.toFixed(3)})`;
    if (box.hidden) mostrar(box, { x: -10 });
  }

  /**
   * Puntos en disputa (doc-2.16): mientras dura una ronda, la tarjeta de
   * objetivos es suya (también con los objetivos apagados en Ajustes): el
   * punto que más te toca —uno tuyo, el de un vecino o el más cercano—, lo
   * que queda y el premio. Tocarla lleva hasta él (y, si hay varios, al
   * siguiente); la × la quita esta ronda. Devuelve si la tarjeta es suya.
   */
  _updateDispute(game, human, box) {
    const d = game.phase === 'playing' && human && human.alive && !this._obj?.guided ? game.dispute : null;
    if (!d || this._dispOff === d.since) {
      if (this._dispRound != null) {
        // Se acabó (o se cerró): la tarjeta vuelve a lo suyo
        this._dispRound = null;
        this._dispPoints = null;
        this._dispKey = '';
        box.classList.remove('disputa', 'urgente', 'ver-pista');
        this._objKey = '';
        this._objAt = 0;
        if (!box.hidden) box.hidden = true;
      }
      return false;
    }
    const left = game.disputeLeft();
    if (this._dispRound !== d.since) {
      this._dispRound = d.since;
      this._dispTap = -1;
      this._dispKey = '';
    }
    const key = `${left}|${game.ownerVersion}`;
    if (key !== this._dispKey) {
      this._dispKey = key;
      // Primero los tuyos, luego los de tus vecinos y después por cercanía a tu capital
      const from = human.capitalTile >= 0 ? human.capitalTile : human.spawnTile;
      const fx = from >= 0 ? game.map.x(from) : 0;
      const fy = from >= 0 ? game.map.y(from) : 0;
      const nbs = game.neighborSummaryView ? game.neighborSummaryView(human).counts : null;
      const rank = (pt) => {
        const o = game.owner[pt.tile];
        return o === human.id ? 0 : o && nbs && nbs.has(o) ? 1 : 2;
      };
      const dist = (pt) => (pt.x - fx) * (pt.x - fx) + (pt.y - fy) * (pt.y - fy);
      const pts = game.disputedPoints().sort((a, b) => rank(a) - rank(b) || dist(a) - dist(b));
      this._dispPoints = pts;
      const pt = pts[0];
      if (!pt) return false;
      const o = game.owner[pt.tile];
      const p = o ? game.players[o] : null;
      const kind = rank(pt);
      const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      $('ob-paso').textContent = `En disputa · ${clock} · +${formatNumber(d.gold)} de oro`;
      $('ob-texto').textContent = kind === 0 ? `Conserva ${pt.name}` : kind === 1 ? `Toma ${pt.name} (de ${p.name})` : `${pt.name}, en disputa`;
      const more = pts.length > 1 ? ` Hay ${pts.length} puntos en disputa: toca para ir de uno a otro.` : ' Toca para ir.';
      $('ob-pista').textContent = `Sin guarnición mientras dura la cuenta. Quien lo tenga al acabar se lleva el premio.${more}`;
      box.title = $('ob-pista').textContent;
      box.classList.toggle('urgente', left <= 15);
    }
    $('ob-barra').style.transform = `scaleX(${Math.max(0, Math.min(1, (d.until - game.ticks) / Math.max(1, d.until - d.since))).toFixed(3)})`;
    if ($('ob-barra-caja').hidden) $('ob-barra-caja').hidden = false;
    if (!box.classList.contains('disputa')) {
      box.classList.remove('cumplido', 'guiada', 'ver-pista');
      box.classList.add('disputa');
    }
    if (box.hidden) mostrar(box, { x: -10 });
    return true;
  }

  /**
   * Victoria por dominio (doc-2.8): mientras alguien tiene el 50 % del mapa,
   * un cartel arriba con quién es y los segundos que le faltan para ganar
   * (dorado si eres tú; rojo, y latiendo en los últimos 10 s, si es otro).
   */
  _dominionBanner(game, human) {
    const box = $('dominio');
    const d = game.phase === 'playing' ? game.dominion : null;
    const hud = $('hud');
    if (!d) {
      if (!box.hidden) ocultar(box, { y: -8, scale: 0.96, base: 'translateX(-50%)' });
      if (hud.classList.contains('con-dominio')) hud.classList.remove('con-dominio');
      this._domKey = '';
      return;
    }
    const p = game.players[d.id];
    const left = game.dominionLeft();
    const mine = p === human;
    const ally = human && !mine && human.allies.has(p.id);
    const share = Math.round(game.rules.winShare * 100);
    const key = `${d.id}|${left}`;
    if (key !== this._domKey) {
      this._domKey = key;
      $('dominio-quien').textContent = mine ? `Tienes el ${share} % del mapa` : `${p.name} tiene el ${share} % del mapa`;
      $('dominio-que').textContent = mine ? 'Aguanta sin bajar de ahí y ganas' : ally ? 'Es tu aliado: si lo aguanta, gana la partida' : 'Quítale territorio antes de que acabe la cuenta';
      $('dominio-seg').textContent = `${left} s`;
      box.classList.toggle('mio', mine);
      box.classList.toggle('urgente', left <= 10);
    }
    const total = CONFIG.dominionHoldTicks;
    const frac = Math.max(0, Math.min(1, (d.since + total - game.ticks) / total));
    $('dominio-barra').style.transform = `scaleX(${frac.toFixed(3)})`;
    if (box.hidden) mostrar(box, { y: -8, scale: 0.96, base: 'translateX(-50%)' });
    if (!hud.classList.contains('con-dominio')) hud.classList.add('con-dominio');
  }

  /**
   * Panel del despliegue: los segundos que quedan en un reloj circular y una
   * barra que se vacía; dorado, ámbar en los últimos 10 s y rojo (latiendo)
   * en los últimos 5. Con la posición ya elegida, verde.
   */
  _spawnBanner(game, human) {
    const box = $('despliegue');
    if (game.phase !== 'spawn' || !human.alive) {
      if (!box.hidden) ocultar(box, { y: -10, scale: 0.96, base: 'translateX(-50%)' });
      return;
    }
    mostrar(box, { y: -10, scale: 0.96, base: 'translateX(-50%)' });
    const totalMs = CONFIG.spawnTicks * TICK_MS;
    const leftMs = Math.max(0, (CONFIG.spawnTicks - game.ticks) * TICK_MS);
    const left = Math.ceil(leftMs / 1000);
    const frac = leftMs / totalMs;
    txt('dp-segundos', String(left));
    const estado = left <= 5 ? 'urgente' : left <= 10 ? 'aviso' : 'normal';
    if (box.dataset.estado !== estado) box.dataset.estado = estado;
    box.classList.toggle('elegido', !!human.spawned);
    txt('dp-titulo', human.spawned ? '✓ Tu ayuntamiento irá aquí' : 'Elige dónde empezar');
    // Lo que te da la salida que señalas o la elegida (DEV03): zona efectiva, recortes, sitio libre y rival cercano
    const d = describeSpawn(this._spawnInfo);
    const base = human.spawned ? frase('despliegue.otro') : left <= 5 ? frase('despliegue.rapido') : frase('despliegue.elige');
    txt('dp-texto', d ? `${this._spawnInfo.tile === human.spawnTile && human.spawned ? 'Tu salida' : 'Aquí'}: ${d.line}` : base);
    $('dp-texto').classList.toggle('dp-mala', !!(d && d.warn));
    // En línea: los rivales, un punto de su color (relleno si ya han elegido sitio)
    const rivals = onlineRivals(game, human);
    const rk = rivals.map((p) => `${p.id}:${hasSpawn(p) ? 1 : 0}`).join(',');
    if (this._rivalKey !== rk) {
      this._rivalKey = rk;
      const box2 = $('dp-rivales');
      box2.hidden = !rivals.length;
      if (rivals.length) {
        const dots = rivals
          .slice(0, 10)
          .map((p) => `<i class="${hasSpawn(p) ? 'puesto' : ''}" style="--c: rgb(${p.color.join(', ')})" title="${escapeHtml(p.name)}"></i>`)
          .join('');
        box2.innerHTML = `<span class="dp-puntos" aria-hidden="true">${dots}</span>${escapeHtml(rivalSpawnText(rivalSpawnCount(game, human)))}`;
      }
    }
    // Contra la IA, «Empezar partida» acorta el despliegue en cuanto eliges (en línea manda la sala)
    const startNow = !!(human.spawned && this.soloSpawn);
    if ($('dp-empezar').hidden === startNow) $('dp-empezar').hidden = !startNow;
    // Barra y aro: se vacían de forma continua (transición de 200 ms entre actualizaciones)
    cssProp($('dp-barra'), 'transform', `scaleX(${frac.toFixed(4)})`);
    cssProp($('dp-aro'), 'stroke-dashoffset', `${(125.66 * (1 - frac)).toFixed(2)}`);
    // Cada segundo, la cifra da un pequeño salto (más fuerte al final)
    if (this._spawnLeft !== left) {
      this._spawnLeft = left;
      const num = $('dp-segundos');
      if (!document.body.classList.contains('sin-animaciones')) num.animate?.([{ transform: `scale(${left <= 5 ? 1.45 : 1.18})` }, { transform: 'scale(1)' }], { duration: left <= 5 ? 420 : 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
  }

  /** Salida que se está mirando durante el despliegue (ver game.spawnInfo). */
  setSpawnInfo(info) {
    this._spawnInfo = info;
  }

  /**
   * Avanza las cifras animadas (llamar en cada frame). Con `numbersGap` (ms;
   * lo pone main.js cuando el equipo no llega a los fotogramas) las cifras
   * que ruedan se escriben como mucho cada tanto: cada escritura obliga al
   * navegador a recalcular estilos, maquetar y repintar los paneles, y en un
   * móvil justo eso era casi un tercio del fotograma. El recorrido de cada
   * cifra es el mismo (el tiempo se acumula); solo cambia cada cuánto se ve.
   */
  animate(dt) {
    if (this.numbersGap) {
      const now = performance.now();
      if (now - (this._animAt || 0) < this.numbersGap) {
        this._animDt = (this._animDt || 0) + dt;
        return;
      }
      this._animAt = now;
    }
    if (this._animDt) {
      dt += this._animDt;
      this._animDt = 0;
    }
    for (const c of this._counters) c.step(dt);
    this._stepTextTweens();
  }

  update(game, human, ratio, buildMode) {
    this._ratio = ratio;
    this._game = game;
    this._human = human;
    const landCount = game.map.landCount;
    this._checkLevelUp(game, human);
    this._checkLeader(game, human);

    // Aviso central: despliegue o construcción en curso
    const aviso = $('aviso');
    const avisoTxt = $('aviso-texto');
    const auto = $('aviso-auto');
    const setAviso = (text) => {
      if (avisoTxt.textContent !== text) avisoTxt.textContent = text;
    };
    this._countdown(game);
    this._spawnBanner(game, human);
    this._dominionBanner(game, human);
    this._updateObjective(game, human);
    // Eligiendo sitio: HUD limpio (sin edificios, ataque, ayuntamiento ni clasificación; ver estilo.css)
    const spawning = game.phase === 'spawn';
    const hud = $('hud');
    if (hud.classList.contains('fase-despliegue') !== spawning) hud.classList.toggle('fase-despliegue', spawning);
    // «Elegir por mí»: solo mientras no hayas elegido sitio
    const showAuto = game.phase === 'spawn' && human.alive && !human.spawned;
    if (auto.hidden === showAuto) auto.hidden = !showAuto;
    if (aviso.dataset.red) {
      // el estado de la red tiene prioridad
    } else if (game.phase === 'spawn') {
      ocultar(aviso, { y: -6, base: 'translateX(-50%)' });
    } else if (buildMode === 'moveCap') {
      // Mudar el ayuntamiento (doc-2.5)
      setAviso($('hud').classList.contains('escritorio') ? 'Haz clic en tu territorio, donde quieras tu ayuntamiento (conserva nivel y banco). Esc para cancelar' : 'Toca en tu territorio, donde quieras tu ayuntamiento');
      mostrar(aviso, { y: -6, base: 'translateX(-50%)' });
    } else if (buildMode && !$('hud').classList.contains('escritorio') && BUILDINGS[buildMode]?.unit !== 'capital') {
      // Móvil y pantallas estrechas: la ficha del edificio, encima del panel, hace de aviso
      ocultar(aviso, { y: -6, base: 'translateX(-50%)' });
    } else if (buildMode) {
      const def = BUILDINGS[buildMode];
      const cost = formatNumber(game.buildCost(human, buildMode));
      const what = shortEffect(game, human, buildMode);
      if (buildMode === 'capital') {
        setAviso('Toca dentro de tu territorio para fundar tu capital (gratis). Lejos de la frontera es más difícil de tomar. Esc para cancelar');
      } else if (def.unit === 'missile') {
        setAviso(`Elige un objetivo enemigo para el misil (${cost} de oro). Esc para cancelar`);
      } else if (def.unit === 'ship') {
        setAviso(`Haz clic en el mar donde patrullará el buque (${cost} de oro): la zona no se podrá cambiar. Esc para cancelar`);
      } else {
        const where = def.coastal ? 'en tu costa' : 'en tu territorio';
        const up = ` · Sobre ${def.fem ? 'una' : 'uno'} tuy${def.fem ? 'a' : 'o'}: subir de nivel`;
        setAviso(`Toca ${where} para construir: ${def.name} (${cost} de oro${what ? ` · ${what}` : ''})${up}. Esc para cancelar`);
      }
      mostrar(aviso, { y: -6, base: 'translateX(-50%)' });
    } else if (game.inTruce?.()) {
      // Regla de tregua: recordatorio con la cuenta atrás
      const left = Math.ceil(((game.truceUntil() - game.ticks) * TICK_MS) / 1000);
      setAviso(`Tregua: nadie puede atacar a otras naciones durante ${formatTime(left)}. Expándete y conquista colonias`);
      mostrar(aviso, { y: -6, base: 'translateX(-50%)' });
    } else {
      ocultar(aviso, { y: -6, base: 'translateX(-50%)' });
    }

    const playingTicks = Math.max(0, game.ticks - CONFIG.spawnTicks);
    const limit = game._timeLimitMin ? game._timeLimitMin() : game.rules?.timeLimitMin || 0;
    // Con límite de tiempo, el reloj muestra cuánto queda
    txt('reloj', limit
      ? `${formatTime(Math.max(0, limit * 60 - (playingTicks * TICK_MS) / 1000))} restantes`
      : formatTime((playingTicks * TICK_MS) / 1000));

    // Panel del jugador
    const pc = rgbToCss(human.color);
    if (this._pjColor !== pc) {
      this._pjColor = pc;
      $('pj-color').style.background = pc;
      $('panel-jugador').style.setProperty('--pj-color', pc);
    }
    // Su bandera (o su emblema) junto al nombre
    const flagCode = human.flag || human.emblem?.flag || '';
    const flagKey = `${flagCode}|${JSON.stringify(human.emblem || null)}`;
    if (this._pjFlag !== flagKey) {
      const c = $('pj-bandera');
      const g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height);
      let ok = false;
      if (flagCode && hasFlag(flagCode)) ok = drawFlag(g, flagCode, c.width / 2, c.height / 2, c.height - 4) !== false;
      else if (human.emblem) {
        drawEmblem(g, human.emblem, c.width / 2, c.height / 2, c.height - 2);
        ok = true;
      }
      c.hidden = !ok;
      $('pj-color').hidden = ok;
      // (si la bandera aún no ha cargado, se vuelve a intentar)
      if (ok || !flagCode) this._pjFlag = flagKey;
    }
    txt('pj-nombre', human.name);
    const max = human.maxTroops();
    const coop = this.coop;
    const roleName = coop?.role === 'militar' ? 'Mando militar' : coop?.role === 'economia' ? 'Economía y diplomacia' : '';
    txt('pj-estado', !human.alive ? 'Derrotado · modo espectador' : coop ? `${roleName ? `${roleName} · ` : ''}con ${coop.partnerName}` : '');
    // Economía fija (la del documento): solo tropas, sin reparto ni trabajadores
    const workersMode = human.economy === 'workers';
    $('panel-jugador').classList.toggle('economia-fija', !workersMode);
    $('hud').classList.toggle('economia-fija', !workersMode);
    const label = workersMode ? 'Población' : 'Tropas';
    if ($('pj-pob-etq').textContent !== label) txt('pj-pob-etq', label);
    const pop = human.population();
    const fill = Math.min(1, pop / max);
    cssProp($('pj-barra'), 'transform', `scaleX(${fill.toFixed(3)})`);
    // Dentro de la barra: la parte de soldados (dorada) y la de trabajadores
    cssProp($('pj-barra'), '--soldados', `${pop > 0 ? Math.round((100 * human.troops) / pop) : 100}%`);
    // Casi al máximo: la barra brilla (buen momento para atacar)
    $('pj-barra').parentElement.classList.toggle('lleno', fill >= 0.95 && human.alive);
    const perSecond = 1000 / TICK_MS;
    const playing = game.phase === 'playing';
    if (this._snap && ratio !== this._snapRatio) this._paintReserve({ ...hudSnapshot(this._snap.reserva, ratio), fija: this._snap.fija });
    this._snapRatio = ratio;
    if (human.economy === 'workers') this._pop.set(pop);
    this._troopsMax.set(max);
    const growth = human.growthPerTick() * perSecond;
    txt('pj-crec', playing ? `${growth < 0 ? '−' : '+'}${fmtTroops(Math.abs(growth))}/s` : '');
    $('pj-crec').classList.toggle('baja', growth < 0);
    // Tropas disponibles, en ataques (y barcos) y en el banco, por separado (DEV09)
    let committed = human.troopsInAttacks();
    for (const b of game.boats) if (b.owner === human.id) committed += b.troops;
    const banked = human.capital && game.buildingAt.get(human.capital.tile) === human.capital ? human.capital.bank || 0 : 0;
    txt('pj-comprometidas', committed >= 1 ? `⚔ ${fmtTroops(committed)}` : '');
    const troopsTitle = `Disponibles: ${fmtTroops(human.troops)} (atacan y defienden) · En ataques y barcos: ${fmtTroops(committed)} · En la reserva del ayuntamiento: ${fmtTroops(banked)} · Techo: ${fmtTroops(max)}. Se regeneran más rápido cerca del 42 % del techo.${human.capital ? ' Pulsa para abrir la reserva' : ''}`;
    const pobBox = $('pj-pob').closest('.cifra-pob');
    if (pobBox.title !== troopsTitle) pobBox.title = troopsTitle;
    txt('pj-trab', `${fmtTroops(human.workers)} trab.`);
    // El deslizador sigue al reparto real salvo mientras lo estás moviendo
    if (!(performance.now() - (this._shareDragAt || 0) < 1500)) {
      $('reparto').value = Math.round(human.soldierShare * 100);
      this._showShare(human.soldierShare);
    }
    this._gold.set(human.gold);
    // (doc-2.18) El ritmo cuenta todo lo que entra de forma continua: el oro
    // pasivo de ahora más lo que han traído trenes, mercantes y pesqueros en
    // el último medio minuto. Antes solo el pasivo: con fábricas y puertos la
    // cifra se quedaba en una fracción de lo que de verdad entraba
    const ev = this._eventRate();
    txt('pj-oro-ritmo', playing ? `+${formatNumber(human.goldPerTick() * perSecond + ev.total)}/s` : '');
    // Desglose por segundo (DEV09); el botín y los regalos van aparte, cuando llegan
    const gb = human.goldBreakdown();
    const ps = (v) => formatNumber(v * perSecond);
    const evTxt = ev.total > 0 ? ` · trenes +${formatNumber(ev.train)} · mercantes +${formatNumber(ev.merchant)} · pesqueros +${formatNumber(ev.fishing)} (media de los últimos ${EVENT_RATE_SECONDS} s)` : '';
    const goldTitle = `Oro por segundo: base +${ps(gb.base)} · territorio +${ps(gb.tax)}${gb.workers ? ` · trabajadores +${ps(gb.workers)}` : ''} · bonos +${ps(gb.bonus)}${evTxt}. El botín y los regalos llegan aparte (panel de desarrollo → Economía)`;
    const goldBox = $('pj-oro').parentElement;
    if (goldBox.title !== goldTitle) goldBox.title = goldTitle;
    // Porcentaje grande y las casillas debajo (como el resto de cifras de la barra)
    txt('pj-terr', formatPercent(landCount > 0 ? human.tiles / landCount : 0));
    txt('pj-cas', `${formatNumber(human.tiles)} casillas`);
    txt('pj-barcos', `${human.boatCount}/${human.maxBoats()}`);
    txt('pj-buques', human.buildings.warship ? ` · ${human.buildings.warship} buque${human.buildings.warship > 1 ? 's' : ''}` : '');
    // Ayuntamiento (tu capital): nivel, mejora, oro, murallas y banco
    const capB = human.capital && game.buildingAt.get(human.capital.tile) === human.capital ? human.capital : null;
    this._capPanel.update(game, human, playing, buildMode === 'moveCap');
    // La reserva: su píldora arriba (ordenador) y su ficha si está abierta
    const rs = capB ? game.bankStatus(human) : null;
    const pill = $('bs-reserva');
    if (pill.hidden !== !rs) pill.hidden = !rs;
    if (rs) txt('bs-reserva-v', fmtTroops(rs.reserve));
    if (!rs && this.reserva.isOpen && !human.capital) this.reserva.close();
    this.reserva.update(game, human, ratio);
    if (!$('pj-banco').hidden) this._drawCapitalEmblem(capB || { up: 0 }, !!capB);
    txt('ratio-valor', `${Math.round(ratio * 100)}%`);
    cssProp($('ratio'), '--valor', `${Math.round(ratio * 100)}%`);

    const works = {};
    for (const b of game.sites) if (b.owner === human.id) works[b.kind] = (works[b.kind] || 0) + 1;
    // Sin capital no se construye nada: el botón de la capital sirve para fundarla (late) y el resto espera
    const needCap = !!(game.rules.capitals && !human.weak && !human.capital && human.alive);
    $('construir').classList.toggle('sin-capital', needCap && playing);
    // (para fundarla está el botón del ayuntamiento, que late mientras tanto)
    for (const [kind, btn] of this._buildButtons) {
      const cost = game.buildCost(human, kind);
      let unavailable = human.gold < cost;
      // Lo que falta para poder pagarlo, como relleno del botón
      cssProp(btn, '--progreso', `${Math.round(Math.min(1, human.gold / cost) * 100)}%`);
      btn.classList.toggle('en-obras', !!works[kind]);
      const founding = needCap && BUILDINGS[kind].unit === 'capital';
      if (btn.classList.contains('fundar') !== founding) {
        btn.classList.toggle('fundar', founding);
        btn.querySelector('.b-nombre').textContent = founding ? 'Fundar capital' : BUILDINGS[kind].short || BUILDINGS[kind].name;
        btn.setAttribute('aria-label', founding ? 'Fundar tu capital' : BUILDINGS[kind].name);
      }
      // El coste y la marca de la esquina se calculan primero y se escriben una
      // vez al final (si cambian): escribir el coste y luego el candado eran
      // dos cambios en la página en cada repaso
      let coste;
      let num = '';
      if (founding) {
        // Fundar la capital: gratis, se coloca en el mapa
        cssProp(btn, '--progreso', '100%');
        coste = 'Gratis';
        unavailable = false;
      } else if (BUILDINGS[kind].unit === 'capital') {
        // Mejora de la capital: su nivel y si está en obras
        const cap = human.capital;
        const lvl = cap ? cap.up || 0 : 0;
        const working = !!(cap && cap.work);
        btn.classList.toggle('en-obras', working);
        coste = lvl >= MECH.capital.maxLevel ? 'Máx.' : formatNumber(cost);
        // Nivel en estrellas (corto: va en la esquina del botón; la obra ya se marca con su clase)
        num = cap && lvl ? `★${lvl}` : '';
        // (también cuesta tropas: canBuild lo mira todo)
        unavailable = unavailable || !cap || !!cap.work || lvl >= MECH.capital.maxLevel || !game.canBuild(human, kind).ok;
      } else if (BUILDINGS[kind].unit === 'missile') {
        // Coste y silos listos
        const silos = game.buildings.filter((b) => b.owner === human.id && b.kind === 'silo');
        const ready = silos.filter((b) => b.readyAt <= game.ticks).length;
        coste = silos.length ? `${formatNumber(cost)} · ${ready}/${silos.length}` : formatNumber(cost);
        unavailable = unavailable || !ready;
      } else {
        coste = formatNumber(cost);
        num = human.buildings[kind] ? `×${human.buildings[kind]}` : '';
      }
      // Aún sin desbloquear por el ayuntamiento (doc-2.5): candado y el nivel que falta
      const need = founding || needCap ? 0 : game.lockedBy(human, kind);
      btn._need = need;
      if (btn.classList.contains('bloqueado') !== !!need) btn.classList.toggle('bloqueado', !!need);
      if (need) {
        unavailable = true;
        coste = `🔒 Nv ${need}`;
        num = '';
      }
      setText(btn.querySelector('.b-coste'), coste);
      setText(btn.querySelector('.b-num'), num);
      // Recién asequible: un destello para que se note (no en el primer repaso)
      if (this._buildSeen && playing && !unavailable && btn.classList.contains('caro') && !btn.hidden) {
        btn.classList.remove('ya-puedes');
        void btn.offsetWidth;
        btn.classList.add('ya-puedes');
        clearTimeout(btn._yaT);
        btn._yaT = setTimeout(() => btn.classList.remove('ya-puedes'), 1000);
      }
      if (needCap && !founding) unavailable = true;
      btn.classList.toggle('caro', unavailable);
      // (lo bloqueado va en la ficha del candado de su grupo)
      // (solo si cambia: escribir el mismo valor también cuenta como cambio del documento)
      const oculto = !game.isAllowed(kind) || !!need;
      if (btn.hidden !== oculto) btn.hidden = oculto;
      btn.classList.toggle('activo', buildMode === kind || (founding && buildMode === 'capital'));
      const parado = !playing || !human.alive;
      if (btn.disabled !== parado) btn.disabled = parado;
    }
    this._buildSeen = playing; // (el primer repaso de la partida solo anota)
    // Grupos: un punto si hay algo que puedas pagar; el del edificio elegido,
    // resaltado y con su icono
    for (const g of this._groups) {
      const btns = g.group.kinds.map((k) => this._buildButtons.get(k));
      const visible = btns.filter((b) => !b.hidden);
      this._lockChip(g, game);
      const sinNada = !visible.length && g.lock.hidden;
      if (g.box.hidden !== sinNada) g.box.hidden = sinNada;
      const affordable = playing ? visible.filter((b) => !b.classList.contains('caro')).length : 0;
      g.tab.classList.toggle('listo', affordable > 0);
      const cnt = `(${affordable})`;
      if (g.count.textContent !== cnt) {
        g.count.textContent = cnt;
        g.count.dataset.n = String(affordable);
        g.count.classList.toggle('cero', !affordable);
      }
      const active = g.group.kinds.includes(buildMode) ? buildMode : buildMode === 'capital' && g.group.id === 'economia' ? 'capital' : null;
      g.tab.classList.toggle('activo', !!active);
      const want = active || 'grupo';
      if (g.shown !== want) {
        g.shown = want;
        if (active) drawBuildButton(g.icon, active);
        else drawGroupArt(g.icon, g.group);
      }
    }

    this._updateAttacks(game, human);
    this._updateTopBar(game, human);
    this._updateThreat(game, human);
    this._updateLeaderboard(game, human, landCount);
    this._updateNation(game, human, ratio);
    this._updateRequests(game, human);
    this._updateOrders(game, human);
    this._sampleEconomy(game, human);
    if (!$('panel-desarrollo').hidden) this._renderDev(game, human);
    // Un fallo en los consejos no para el HUD (queda registrado con el turno y la fase)
    try {
      this._advise(game, human);
    } catch (err) {
      reportError(err, 'consejos');
    }
    this._updateFichas(game, human, buildMode);
  }

  /** La franja de colocar se rehace en la próxima actualización (sin esperar su turno). */
  refreshDock() {
    if (this._ficha) this._ficha._at = 0;
  }

  /**
   * Fichas de lo que da cada cosa (doc-1.7): la del edificio que colocas (en
   * el móvil, encima del panel), las que están abiertas, la línea corta de
   * cada botón de la bandeja y los bonos activos de la cabecera del panel.
   */
  _updateFichas(game, human, buildMode) {
    const f = this._ficha;
    const desk = $('hud').classList.contains('escritorio');
    // (en el ordenador solo para lo que se construye en lote: ahí va la cantidad)
    const dock = buildMode && BUILDINGS[buildMode] && (!desk || batchable(buildMode)) && BUILDINGS[buildMode].unit !== 'capital' && game.phase === 'playing' && human.alive;
    if (dock && !(f.cur && f.cur.mode === 'dock' && f.cur.kind === buildMode) && !(f.cur && (f.cur.mode === 'press' || f.cur.mode === 'hover'))) {
      f.showBuilding(game, human, buildMode, null, 'dock');
    } else if (!dock && f.cur && f.cur.mode === 'dock') {
      f.hide();
    }
    if (f.cur) {
      if (f.cur.type === 'obra') f.refresh(game, human);
      else if (f.cur.type === 'propio') f.refreshOwned();
      else if (f.cur.type === 'bono') {
        const b = activeBonuses(game, human).find((x) => x.id === f.cur.bonus.id);
        if (b && (b.left !== f.cur.bonus.left || b.value !== f.cur.bonus.value)) f.showBonus(b, f.cur.anchor);
        else if (!b) f.hide();
      }
    }
    const now = performance.now();
    if (now - (this._fichasAt || 0) < 500) return;
    this._fichasAt = now;
    for (const [kind, btn] of this._buildButtons) {
      const el = btn.querySelector('.b-efecto');
      const t = btn.classList.contains('fundar') ? 'Murallas y banco' : shortEffect(game, human, kind);
      if (el.textContent !== t) el.textContent = t;
    }
    // Bonos activos: iconos arriba a la derecha (los de un rato, con su tiempo)
    const list = activeBonuses(game, human);
    this._bonuses = list;
    this._renderBuffs(list, game);
  }

  /**
   * Iconos de bonos arriba a la derecha: cuadrados con su emoji (el de la
   * capital, su emblema), un barrido oscuro con el tiempo que ha pasado y lo
   * que queda debajo; parpadean en los últimos 5 s. Los de para siempre y el
   * de la capital llevan su cifra. Se crean y quitan uno a uno (sin rehacer
   * los demás: el ratón encima no pierde el popup).
   */
  _renderBuffs(list, game) {
    void game;
    const box = $('bonos');
    const seen = new Set();
    let prev = null;
    for (const b of list) {
      seen.add(b.id);
      let el = box.querySelector(`[data-id="${CSS.escape(b.id)}"]`);
      const kind = b.id === 'capital' ? 'capital' : b.left != null ? 'temporal' : 'siempre';
      if (!el) {
        el = document.createElement('button');
        el.type = 'button';
        el.className = `bufo ${kind} entra`;
        el.dataset.id = b.id;
        el.setAttribute('role', 'listitem');
        const ic = document.createElement('span');
        ic.className = 'bufo-ic';
        if (kind === 'capital') {
          const img = document.createElement('img');
          img.alt = '';
          img.src = this._capIcon().toDataURL();
          ic.append(img);
        } else ic.textContent = b.icon;
        const sweep = document.createElement('span');
        sweep.className = 'bufo-barrido';
        const t = document.createElement('span');
        t.className = 'bufo-t';
        el.append(ic, sweep, t);
        setTimeout(() => el.classList.remove('entra'), 400);
      }
      // En su sitio (el orden de la lista: capital, los de un rato y los de siempre)
      if (prev ? prev.nextElementSibling !== el : box.firstElementChild !== el) {
        if (prev) prev.after(el);
        else box.prepend(el);
      }
      prev = el;
      // (doc-2.4) Debajo del emoji, el temporizador (m:ss); la capital, su nivel; los de siempre, nada
      const label = b.left != null ? `${Math.floor(b.left / 60)}:${String(b.left % 60).padStart(2, '0')}` : kind === 'capital' ? `Nv ${this._human?.capital?.up || 0}` : '';
      const t = el.lastElementChild;
      if (t.textContent !== label) t.textContent = label;
      if (b.left != null && b.total) el.style.setProperty('--f', String(Math.min(1, Math.max(0, 1 - b.left / b.total))));
      el.classList.toggle('acaba', b.left != null && b.left <= 5);
      const aria = `${b.title}: ${b.value}${b.left != null ? `, quedan ${b.left} s` : ''}`;
      if (el.getAttribute('aria-label') !== aria) el.setAttribute('aria-label', aria);
      if (kind === 'capital' && (this._capIconLvl == null || el.dataset.lvl !== String(this._human?.capital?.up || 0))) {
        el.querySelector('img').src = this._capIcon().toDataURL();
        el.dataset.lvl = String(this._capIconLvl);
      }
    }
    for (const el of [...box.children]) if (!seen.has(el.dataset.id)) el.remove();
  }

  /**
   * Subida de nivel del ayuntamiento: una tira estrecha arriba con el nivel y
   * lo mejor que da. No se puede pulsar, no tapa la guerra y se va sola.
   */
  _checkLevelUp(game, human) {
    const cap = human && human.capital && game.buildingAt.get(human.capital.tile) === human.capital ? human.capital : null;
    const up = cap ? cap.up || 0 : -1;
    if (this._lvlGame !== game) {
      this._lvlGame = game;
      this._lvlSeen = up;
      this._quitaTiras();
      return;
    }
    if (up > this._lvlSeen && up > 0 && game.phase === 'playing') this.showLevelUp(human, up);
    this._lvlSeen = up;
  }

  showLevelUp(human, lvl) {
    const pk = capitalPerks(lvl);
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = 128;
    drawCapitalEmblem(lienzo.getContext('2d'), 64, 64, 124, lvl, {});
    this._tira({
      tipo: 'nivel',
      lienzo,
      titulo: frase('nivel.titulo', { nivel: lvl }),
      linea: loMejorDelNivel({
        abre: Object.keys(UNLOCK_LEVEL).filter((k) => BUILDINGS[k] && UNLOCK_LEVEL[k] === lvl).map((k) => BUILDINGS[k].name),
        premio: MECH.capital.perks.find((x) => x.level === lvl)?.text || '',
        oro: Math.round((MECH.capital.gold * lvl + pk.gold) * 100),
      }),
    });
  }

  /** La primera vez que te pones en cabeza (pasado el primer minuto), se celebra. */
  _checkLeader(game, human) {
    const now = performance.now();
    if (this._liderGame !== game) {
      this._liderGame = game;
      this._liderVisto = null; // null: aún no se ha mirado
      this._liderAt = 0;
    }
    if (this._liderVisto || now - this._liderAt < 1000 || game.phase !== 'playing' || !human?.alive || game.ticks < CONFIG.spawnTicks + 600) return;
    this._liderAt = now;
    const primero = placement(game, human).place === 1;
    // (si la primera vez que se mira ya vas en cabeza, no hay nada que celebrar)
    if (primero && this._liderVisto === false) this._tira(momentoDe({ momento: 'lider' }));
    this._liderVisto = primero;
  }

  /**
   * Una tira dorada arriba con algo grande: el nivel del ayuntamiento, una
   * nación conquistada… No se puede pulsar y se va sola. Si llega otra, espera
   * su turno; las que cuentan lo mismo se juntan en una.
   */
  _tira(m) {
    const cola = (this._tiras ??= []);
    const junta = cola.length ? juntaMomentos(cola[cola.length - 1], m) : this._tiraYa ? juntaMomentos(this._tiraYa, m) : null;
    if (junta && cola.length) cola[cola.length - 1] = junta;
    else if (junta || !this._tiraYa) this._pintaTira(junta || m);
    else {
      cola.push(m);
      if (cola.length > 2) cola.shift(); // más de dos esperando ya no vienen a cuento
    }
  }

  _pintaTira(m) {
    this._tiraYa = m;
    let box = document.getElementById('tira-dorada');
    if (!box) {
      box = document.createElement('div');
      box.id = 'tira-dorada';
      box.className = 'tira-dorada';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      $('hud').append(box);
    }
    let icono = m.lienzo;
    if (!icono) {
      icono = document.createElement('i');
      icono.setAttribute('aria-hidden', 'true');
      icono.textContent = m.icono;
    }
    const letras = document.createElement('span');
    const titulo = document.createElement('strong');
    titulo.textContent = m.titulo;
    letras.append(titulo);
    if (m.linea) {
      const linea = document.createElement('small');
      linea.textContent = m.linea;
      letras.append(linea);
    }
    box.replaceChildren(icono, letras);
    box.classList.remove('ver');
    void box.offsetWidth;
    box.classList.add('ver');
    clearTimeout(this._tiraTimer);
    this._tiraTimer = setTimeout(() => {
      box.classList.remove('ver');
      this._tiraTimer = setTimeout(() => {
        this._tiraYa = null;
        const sig = this._tiras?.shift();
        if (sig) this._pintaTira(sig);
      }, 380);
    }, this._tiras?.length ? 2200 : 3200);
  }

  /** Partida nueva: nada de la anterior. */
  _quitaTiras() {
    clearTimeout(this._tiraTimer);
    this._tiraYa = null;
    this._tiras = [];
    document.getElementById('tira-dorada')?.classList.remove('ver');
  }

  /** El emblema del ayuntamiento en un lienzo (para las fichas), rehecho al cambiar de nivel. */
  _capIcon() {
    const lvl = this._human?.capital ? this._human.capital.up || 0 : 0;
    if (!this._capIconC || this._capIconLvl !== lvl) {
      this._capIconLvl = lvl;
      const c = (this._capIconC ??= document.createElement('canvas'));
      c.width = c.height = 64;
      const g = c.getContext('2d');
      g.clearRect(0, 0, 64, 64);
      drawCapitalEmblem(g, 32, 32, 62, lvl, {});
    }
    return this._capIconC;
  }

  /**
   * Emblema de la capital en el panel (doc-1.8): el medallón de su metal,
   * con su resplandor, brillo, chispas y rayos (unas 25 veces por segundo).
   */
  _drawCapitalEmblem(cap, founded = true) {
    const lvl = cap.up || 0;
    const tier = capitalTier(lvl);
    const box = $('pj-banco');
    if (box.dataset.tier !== String(tier)) box.dataset.tier = String(tier);
    const now = performance.now();
    const animated = CAPITAL_TIERS[tier].glow > 0 && !document.hidden;
    if (this._emblemLvl === lvl && this._emblemFounded === founded && (!animated || now - (this._emblemAt || 0) < 40)) return;
    this._emblemAt = now;
    const c = $('cap-icono');
    if (this._emblemLvl !== lvl || this._emblemFounded !== founded || !this._emblemSprite) {
      this._emblemLvl = lvl;
      this._emblemFounded = founded;
      // El castillo del ayuntamiento (doc-2.6), en gris si aún no está fundado
      const s = document.createElement('canvas');
      s.width = c.width;
      s.height = c.height;
      drawCastillo(s.getContext('2d'), s.width / 2, s.height / 2, s.width * 0.98, lvl, { fundado: founded });
      this._emblemSprite = s;
      this._iconUrls?.delete('capital');
      this._iconUrls?.delete('capUp');
    }
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    const size = c.width * 0.42;
    if (animated && founded) drawCapitalFx(g, c.width / 2, c.height * 0.46, size, lvl, now, { back: true });
    g.drawImage(this._emblemSprite, 0, 0);
    if (animated && founded) drawCapitalFx(g, c.width / 2, c.height * 0.46, size, lvl, now, { back: false });
  }

  /**
   * Ficha de un edificio tuyo tocado en el mapa (doc-2.4), con su nivel, lo
   * que gana con el siguiente y «Mejorar». `at()` da su posición en pantalla.
   */
  showOwnedBuilding(game, human, b, at) {
    const anchor = {
      getBoundingClientRect: () => {
        const [x, y] = at();
        return { left: x - 14, right: x + 14, top: y - 16, bottom: y + 12, width: 28, height: 28 };
      },
      contains: () => false,
    };
    const make = () => (game.buildingAt.get(b.tile) === b && b.owner === human.id ? ownedCard(game, human, b) : null);
    this._ficha.showOwned(b, make, anchor);
  }

  /** ¿Está abierta la ficha de este edificio? (tocarlo otra vez la cierra) */
  ownedOpen(b) {
    return this._ficha.cur?.type === 'propio' && this._ficha.cur.b === b;
  }

  hideFicha() {
    this._ficha.hide();
  }

  _showBonus(chip) {
    const b = (this._bonuses || []).find((x) => x.id === chip.dataset.id);
    if (b) this._ficha.showBonus(b, chip);
  }

  /**
   * Abre la bandeja de un grupo de edificios (en el móvil) o la cierra con
   * null. En el ordenador los grupos se ven siempre y esto no cambia nada.
   */
  openGroup(id) {
    id = id || null;
    // En el ordenador los grupos se ven enteros: no hay bandeja
    if ($('hud').classList.contains('escritorio')) id = null;
    if (id === this._openGroup) return;
    this._openGroup = id;
    const bar = $('construir');
    const tray = this._tray;
    bar.classList.toggle('con-bandeja', !!id);
    for (const g of this._groups) {
      const open = g.group.id === id;
      g.box.classList.toggle('abierto', open);
      g.tab.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    clearTimeout(this._trayTimer);
    if (!id) {
      // Se desvanece y sus botones vuelven a su grupo
      tray.classList.remove('abierto');
      const back = () => {
        for (const g of this._groups) if (g.list.parentElement !== g.box) g.box.append(g.list);
        tray.hidden = true;
      };
      if (tray.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) back();
      else this._trayTimer = setTimeout(back, 220);
      return;
    }
    const g = this._groups.find((x) => x.group.id === id);
    for (const o of this._groups) if (o !== g && o.list.parentElement !== o.box) o.box.append(o.list);
    tray.dataset.grupo = id;
    tray.replaceChildren(g.list);
    // Encima del panel, con su mismo ancho
    const r = $('panel-jugador').getBoundingClientRect();
    tray.style.left = `${Math.round(r.left)}px`;
    tray.style.width = `${Math.round(r.width)}px`;
    tray.style.bottom = `${Math.round(window.innerHeight - r.top + 8)}px`;
    const wasHidden = tray.hidden;
    tray.hidden = false;
    if (wasHidden) {
      tray.classList.remove('abierto');
      void tray.offsetWidth; // que la transición arranque desde cerrada
    }
    tray.classList.add('abierto');
  }

  // ---------------------------------------------------- órdenes y desarrollo

  _updateOrders(game, human) {
    // Aviso en el botón de desarrollo: hay oro para investigar y nada en marcha
    const can = game.profile.techs && game.phase === 'playing' && human.alive && !human.research && human.gold >= game.techCost(human);
    $('btn-desarrollo').querySelector('.punto-aviso').hidden = !can;
    // Sin tecnologías (Clásico): el panel sigue, solo con la economía
    const tabTec = document.querySelector('[data-pd="tecnologias"]');
    if (tabTec && tabTec.hidden === game.profile.techs) {
      tabTec.hidden = !game.profile.techs;
      if (!game.profile.techs) this._devTab('economia');
    }
  }

  toggleDev(force) {
    const panel = $('panel-desarrollo');
    const open = force ?? (panel.hidden || !!panel._salida);
    alternar(panel, open, { y: 10, base: 'translateX(-50%)' });
    $('btn-desarrollo').setAttribute('aria-pressed', String(open));
    if (open) {
      this._devAt = 0;
      this.closeNation();
    }
  }

  _devTab(tab) {
    for (const b of document.querySelectorAll('[data-pd]')) b.setAttribute('aria-selected', String(b.dataset.pd === tab));
    $('pd-economia').hidden = tab !== 'economia';
    $('pd-edificios').hidden = tab !== 'edificios';
    $('pd-tecnologias').hidden = tab !== 'tecnologias';
    this._peArmed = null;
    this._devAt = 0;
  }

  /** Guarda cada segundo lo ganado y gastado por fuente (para el ritmo por minuto). */
  _sampleEconomy(game, human) {
    const snaps = (this._ecoSnaps ??= []);
    const last = snaps[snaps.length - 1];
    if (last && (last.game !== game || game.ticks < last.t)) snaps.length = 0;
    else if (last && game.ticks - last.t < 10) return;
    // (doc-2.18) Los trenes, aparte de los mercantes (los dos van en income.trade)
    snaps.push({ game, t: game.ticks, income: { ...human.income, train: human.stats.trainGold || 0 }, spent: { ...human.spent } });
    while (snaps.length > 61) snaps.shift();
  }

  /**
   * Oro por segundo de lo que llega por viajes (trenes, mercantes y
   * pesqueros): la media de los últimos EVENT_RATE_SECONDS segundos de partida.
   */
  _eventRate() {
    const snaps = this._ecoSnaps || [];
    const out = { train: 0, merchant: 0, fishing: 0, total: 0 };
    if (snaps.length < 2) return out;
    const b = snaps[snaps.length - 1];
    const a = snaps[Math.max(0, snaps.length - 1 - EVENT_RATE_SECONDS)];
    // Con menos historia (recién empezada la partida), sobre lo que haya: al menos 10 s
    const sec = Math.max(10, (b.t - a.t) / 10);
    out.train = Math.max(0, b.income.train - a.income.train) / sec;
    out.merchant = Math.max(0, b.income.trade - a.income.trade - (b.income.train - a.income.train)) / sec;
    out.fishing = Math.max(0, b.income.fishing - a.income.fishing) / sec;
    out.total = out.train + out.merchant + out.fishing;
    return out;
  }

  /** Ritmo por minuto de cada fuente (último minuto). */
  _rates() {
    const snaps = this._ecoSnaps || [];
    if (snaps.length < 2) return null;
    const a = snaps[0];
    const b = snaps[snaps.length - 1];
    const k = 600 / Math.max(1, b.t - a.t);
    const out = { income: {}, spent: {} };
    for (const key in b.income) out.income[key] = (b.income[key] - a.income[key]) * k;
    for (const key in b.spent) out.spent[key] = (b.spent[key] - a.spent[key]) * k;
    // `train` ya va dentro de `trade`: los mercantes son el resto (y no se suma dos veces)
    out.income.merchant = Math.max(0, out.income.trade - out.income.train);
    delete out.income.trade;
    return out;
  }

  /**
   * Qué daría comprar ahora una ciudad, una fábrica o un puerto (con las
   * reglas del documento de mecánicas): la ciudad sube el techo de tropas y,
   * con él, la regeneración; fábricas y puertos dan oro con trenes y mercantes.
   */
  _roi(game, h) {
    const out = {};
    const cap = h.maxTroops();
    const extra = MECH.cityCapBonus * h.capMult * (1 + h.mods.cap);
    const P = h.economy === 'workers' ? h.troops + h.workers : h.troops;
    const k = h.paceRegen * h.regenMult * h.troopMult * Math.max(0.1, 1 + h.mods.growth) * 10;
    const gain = (regenPerTick(P, cap + extra) - regenPerTick(P, cap)) * k;
    out.city = `${BUILDINGS.city.name} (${formatNumber(game.buildCost(h, 'city'))}): +${fmtTroops(extra)} de techo de tropas → ~+${fmtTroops(Math.max(0, gain))} tropas/s ahora`;
    out.factory = `${BUILDINGS.factory.name} (${formatNumber(game.buildCost(h, 'factory'))}): vías a las ${CONFIG.railMaxPerFactory} estaciones más cercanas (ciudades, puertos, fábricas y capitales; o la vía que pise); más fábricas, más trenes; cada tren da ${formatNumber(MECH.trainRewards.self)} de oro (${formatNumber(MECH.trainRewards.ally)} en estaciones aliadas), algo menos cuantas más fábricas tengas`;
    out.port = `${BUILDINGS.port.name} (${formatNumber(game.buildCost(h, 'port'))}): mercantes a puertos de otros jugadores; al llegar, los dos cobráis (~${formatNumber(tradeGold(100))} en una ruta corta, ~${formatNumber(tradeGold(300))} en una larga)`;
    return out;
  }

  /** Contenido del panel de desarrollo (4 veces por segundo como mucho). */
  _renderDev(game, h) {
    const now = performance.now();
    if (now - (this._devAt || 0) < 250) return;
    this._devAt = now;
    if (!$('pd-economia').hidden) {
      const r = this._rates();
      const inc = r ? r.income : {};
      const sp = r ? r.spent : {};
      const total = Object.values(inc).reduce((a, b) => a + b, 0);
      // Desglose por fuente (TR04): la base pasiva aparte de los bonos y los eventos
      const techs = game.profile.techs;
      const rows = [
        ['Oro base (pasivo, cada turno)', inc.base],
        ['Territorio (cuanto más grande, más)', inc.tax],
        [game.profile.points || techs ? 'Bonos (capital, puntos, tecnologías…)' : 'Mejoras de la capital', inc.bonus],
        ['Pesqueros', inc.fishing],
        h.economy === 'workers' ? ['Trabajadores', inc.workers] : null,
        ['Trenes', inc.train],
        ['Mercantes', inc.merchant],
        game.profile.points ? ['Puntos estratégicos tomados', inc.conquest] : null,
        ['Botín (eliminaciones)', inc.loot],
        ['Regalos de aliados', inc.gifts],
      ].filter(Boolean);
      const bar = (v) => `<span class="pd-barra"><span style="width:${total > 0 ? Math.round((100 * (v || 0)) / total) : 0}%"></span></span>`;
      const roi = this._roi(game, h);
      const specCost = h.spec ? formatNumber(CONFIG.specChangeCost * game.rules.priceMult) : 'gratis';
      actualizarHtml($('pd-economia'), `
        <div class="pd-total"><span>Oro por minuto</span><strong>${formatNumber(total)}</strong><small>último minuto · ahora tienes ${formatNumber(h.gold)}</small></div>
        <table class="pd-tabla"><tbody>
          ${rows.map(([n, v]) => `<tr><td>${n}</td><td>${formatNumber(v || 0)}</td><td>${bar(v)}</td></tr>`).join('')}
          <tr class="gasto"><td>Gastado en edificios</td><td>${formatNumber(sp.buildings || 0)}</td><td></td></tr>
          ${techs ? `<tr class="gasto"><td>Gastado en investigación</td><td>${formatNumber(sp.research || 0)}</td><td></td></tr>` : ''}
        </tbody></table>
        <h4>Si construyes ahora</h4>
        <ul class="pd-roi">${['city', 'factory', 'port'].map((k) => `<li>${roi[k]}</li>`).join('')}</ul>
        ${techs ? `<h4>Especialización <small>(${h.spec ? `cambiarla cuesta ${specCost}` : 'la primera es gratis'})</small></h4>
        <div class="pd-specs">${SPEC_IDS.map((id) => `
          <button type="button" class="pd-spec${h.spec === id ? ' activa' : ''}" data-spec="${id}" ${h.spec === id || game.phase !== 'playing' ? 'disabled' : ''}>
            <strong>${SPECS[id].name}</strong><span>${SPECS[id].desc}</span></button>`).join('')}</div>` : `<p class="pd-nota">Perfil ${game.profile.name}: sin tecnologías ni especialización.</p>`}`);
    } else if (!$('pd-edificios').hidden) {
      // Gestor de edificios (documento, P1): por tipo, cantidad y nivel
      if (this._peArmed && now >= this._peArmed.until) this._peArmed = null;
      const playing = game.phase === 'playing' && h.alive;
      actualizarHtml($('pd-edificios'), buildingsHtml(buildingSummary(game, h, this._peN), { n: this._peN, armed: this._peArmed ? this._peArmed.kind : null, gold: h.gold, playing, iconFor: (k) => this._ficha.iconFor(k) }));
    } else {
      const cost = game.techCost(h);
      const time = Math.round(game.techTime(h) / 10);
      const res = h.research;
      const head = res
        ? `<div class="pd-invest">Investigando <b>${TECHS[res.id].name}</b><span class="pd-barra"><span style="width:${Math.round((100 * (game.ticks - res.start)) / Math.max(1, res.end - res.start))}%"></span></span>${Math.ceil((res.end - game.ticks) / 10)} s</div>`
        : `<div class="pd-invest"><span>Siguiente investigación: <b>${formatNumber(cost)}</b> de oro · ${time} s. Cada una encarece la siguiente: no podrás tenerlas todas.</span></div>`;
      const col = (branch) => TECH_IDS.filter((id) => TECHS[id].branch === branch).map((id) => {
        const t = TECHS[id];
        const done = h.techs.has(id);
        const doing = res && res.id === id;
        const av = techAvailable(h, id);
        const state = done ? '<em class="ok">✓ Investigada</em>' : doing ? '<em>En marcha…</em>' : av.ok ? `<em>${formatNumber(cost)} · ${time} s</em>` : `<em class="no">${av.reason}</em>`;
        const dis = done || doing || !av.ok || h.gold < cost || game.phase !== 'playing';
        return `<button type="button" class="pd-tec${done ? ' hecha' : ''}${doing ? ' marcha' : ''}" data-tech="${id}" ${dis ? 'disabled' : ''}>
          <span class="pd-nivel">Nv ${t.tier}</span><strong>${t.name}</strong><span>${t.desc}</span>${state}</button>`;
      }).join('');
      actualizarHtml($('pd-tecnologias'), `${head}<div class="pd-ramas">${Object.keys(BRANCHES).map((b) => `<div class="pd-rama"><h4>${BRANCHES[b]}</h4>${col(b)}</div>`).join('')}</div>`);
    }
  }

  /**
   * Consejos (💡): población al máximo, oro sin usar, un vecino mucho más
   * fuerte en tu frontera, soldados ociosos o un punto estratégico libre
   * cerca. Cada uno, como mucho cada minuto o dos.
   */
  _advise(game, h) {
    if (this.tips === false || game.phase !== 'playing' || !h.alive) return;
    const now = performance.now();
    if (now - (this._adviceAt || 0) < 1000) return;
    this._adviceAt = now;
    const log = (this._advice ??= new AdviceLog());
    const say = (key, text, every) => {
      if (!log.allow(key, now, every)) return false;
      this.pushEvent({ text: `💡 ${text}`, kind: 'warn', tick: game.ticks });
      return true;
    };
    // (táctil) Mirar sin atacar: la pulsación larga no se descubre sola. A los
    // 20 s de partida, una vez, mientras no se haya usado (lo decide main.js
    // con `lookHint`: unas pocas partidas, o hasta que se use)
    if (this.lookHint) {
      this._lookSince ||= now;
      // (solo en los avisos: antes salía además en la pastilla de pistas, lo mismo dos veces y una encima de la otra)
      if (now - this._lookSince > 20000 && say('mirar', 'Mantén pulsada otra nación para ver su ficha y sus tropas sin atacarla', Infinity)) {
        this.lookHint = false;
        this.handlers.onLookHint?.();
        return;
      }
    }
    const max = h.maxTroops();
    const pop = h.population();
    this._fullSince = pop >= max * 0.97 ? this._fullSince || now : 0;
    if (this._fullSince && now - this._fullSince > 10000 && say('lleno', 'Tu población está al máximo y ya no crece: amplía territorio, construye ciudades o ataca', 90000)) return;
    const cheapest = Math.min(game.buildCost(h, 'city'), game.buildCost(h, 'fort'));
    if (h.gold > Math.max(600000, cheapest * 2) && !h.research && say('oro', `Tienes ${formatNumber(h.gold)} de oro sin usar: construye o investiga${$('hud').classList.contains('tactil') ? '' : ' (tecla I)'}`, 120000)) return;
    const nbs = game.neighborSummaryView(h).counts;
    for (const id of nbs.keys()) {
      const t = game.players[id];
      if (!t || t.weak || h.allies.has(id) || game.pactBetween(h.id, id)) continue;
      if (t.troops > Math.max(500, h.troops * 2.5) && say(`fuerte${id}`, `${t.name} tiene ${Math.round(t.troops / Math.max(1, h.troops))} veces tus soldados en tu frontera: construye puestos defensivos (R), propón un pacto o pide ayuda`, 120000)) return;
    }
    let attacking = false;
    for (const [id, atk] of h.attacks) if (id && !atk.done) attacking = true;
    // (el consejo depende de la economía: sin trabajadores no hay «Reparto»)
    const workers = h.economy === 'workers';
    this._idleSince = !attacking && (!workers || h.soldierShare >= 0.7) && pop >= max * 0.8 ? this._idleSince || now : 0;
    if (this._idleSince && now - this._idleSince > 60000 && say('ociosos', idleAdvice(h.economy, !!h.capital), 150000)) return;
    const home = h.capitalTile >= 0 ? h.capitalTile : h.spawnTile;
    if (home >= 0) {
      for (const pt of game.points) {
        if (game.owner[pt.tile] !== 0 || log.seen(`p${pt.id}`)) continue;
        const d2 = (pt.x - game.map.x(home)) ** 2 + (pt.y - game.map.y(home)) ** 2;
        if (d2 < (40 * RES) ** 2) {
          log.mark(`p${pt.id}`, now);
          say(`punto${pt.id}`, `Hay un ${POI_TYPES[pt.kind].name.toLowerCase()} libre cerca: pulsa en él para conquistarlo (${POI_TYPES[pt.kind].desc.toLowerCase()})`, 0);
          return;
        }
      }
    }
  }

  /**
   * Borde rojo mientras te atacan (desactivable en Ajustes). Su intensidad va
   * de 0 a 1 según cuánto te atacan: tropas enemigas frente a las tuyas,
   * cuántos atacantes y si hay misiles en camino. Sube y baja poco a poco.
   */
  _updateThreat(game, human) {
    const box = $('alerta-roja');
    let incoming = 0;
    let fronts = 0;
    if (this.redAlert !== false && human.alive) {
      for (const a of game.attacks) {
        if (!a.done && a.targetId === human.id && a.troops >= 1) {
          incoming += a.troops;
          fronts++;
        }
      }
      for (const b of game.boats) {
        if (b.targetId === human.id) {
          incoming += b.troops;
          fronts++;
        }
      }
    }
    const missiles = this.redAlert !== false && human.alive ? game.missiles.filter((m) => m.targetId === human.id).length : 0;
    let target = 0;
    if (fronts || missiles) {
      const ratio = incoming / Math.max(1, human.troops);
      target = Math.min(1, 0.12 + Math.min(0.5, ratio * 0.45) + (fronts - 1) * 0.1 + missiles * 0.3);
    }
    this._threat = (this._threat || 0) + (target - (this._threat || 0)) * 0.35;
    if (this._threat < 0.02) this._threat = 0;
    // En pasos de 0,05 y solo si cambia: repintar el degradado de toda la
    // pantalla 5 veces por segundo costaba, y cambiar la duración del latido
    // a mitad lo hacía saltar (ahora va por niveles fijos)
    const q = Math.round(this._threat * 20) / 20;
    if (q !== this._threatShown) {
      this._threatShown = q;
      box.style.setProperty('--amenaza', q.toFixed(2));
      box.classList.toggle('activa', q > 0);
      const lvl = q >= 0.66 ? 3 : q >= 0.33 ? 2 : 1;
      if (box.dataset.nivel !== String(lvl)) box.dataset.nivel = String(lvl);
    }
  }

  /**
   * Tarjetas de combate a la derecha: quién ataca a quién y con cuántas tropas
   * (ataques, desembarcos y misiles en los que participa el jugador). Las que
   * le atacan van primero y en rojo. Clic = la cámara va a ese frente.
   *
   * Sin parpadeos: cada tarjeta se crea una vez y se actualiza en su sitio;
   * solo se mueve si cambia el orden, y al terminar el combate se queda un
   * momento atenuada en vez de desaparecer (un ataque que se reanuda enseguida
   * reutiliza su tarjeta).
   */
  _updateAttacks(game, human) {
    const list = $('frentes');
    const now = performance.now();
    const cards = [];
    // Para la zona de cada frente (respecto a tu ayuntamiento) y el botón de la reserva
    const home = human.capital ? human.capital.tile : human.spawnTile;
    const reserve = game.bankStatus(human).reserve;
    const side = (p, fallback) =>
      p ? { name: p === human ? 'Tú' : p.name, flag: p.flag, color: p.color, me: p === human } : { name: fallback, flag: '', color: null };
    for (const atk of game.attacks) {
      if (atk.done || atk.troops < 1) continue;
      const mine = atk.attacker === human;
      const incoming = atk.targetId === human.id;
      if (!mine && !incoming) continue;
      const target = atk.targetId ? game.players[atk.targetId] : null;
      cards.push({
        key: `a${atk.attacker.id}-${atk.targetId}`,
        kind: target ? 'ataque' : 'expansion',
        incoming,
        left: side(atk.attacker),
        right: side(target, 'Tierra libre'),
        a: atk.troops,
        d: target ? target.troops : null,
        middle: target ? 'VS' : 'Expansión',
        captions: incoming
          ? ['te ataca con', 'tus tropas']
          : target ? ['atacas con', 'sus tropas'] : ['expandes con', ''],
        retreat: mine && !atk.retreatAt ? atk.targetId : null,
        more: mine ? atk.targetId : null,
        prep: atk.retreatAt > 0,
        // Evolución y zona del frente (src/frentes.js): datos del motor. La
        // zona, solo contra otro país (una expansión va en todas direcciones)
        won: atk.won || 0,
        zone: target ? frontZone(game.map, home, ...game.attackFront(atk), 8 * RES) : '',
        // Retirada: lo que volvería (el mismo cálculo que aplica el motor)
        outcome: mine ? game.retreatOutcome(atk) : null,
      });
    }
    for (const b of game.boats) {
      const mine = b.owner === human.id;
      const incoming = b.targetId === human.id;
      if (!mine && !incoming) continue;
      const target = b.targetId ? game.players[b.targetId] : null;
      cards.push({
        key: `b${b.id}`,
        kind: 'desembarco',
        incoming,
        left: side(game.players[b.owner]),
        right: side(target, 'Tierra libre'),
        a: b.troops,
        d: target ? target.troops : null,
        middle: 'Desembarco',
        captions: incoming
          ? ['desembarca con', 'tus tropas']
          : target ? ['desembarcas con', 'sus tropas'] : ['desembarcas con', ''],
      });
    }
    for (const m of game.missiles) {
      const mine = m.owner === human.id;
      const incoming = m.targetId === human.id;
      if (!mine && !incoming) continue;
      cards.push({
        key: `m${m.id}`,
        kind: 'misil',
        incoming,
        left: side(game.players[m.owner]),
        right: side(game.players[m.targetId], '—'),
        a: null,
        aText: 'Misil',
        d: null,
        dText: `${Math.max(0, Math.ceil(((1 - m.progress) * m.dist) / CONFIG.missileSpeed / (1000 / TICK_MS)))} s`,
        progress: m.progress,
        middle: 'Impacto',
        captions: [incoming ? 'misil enemigo' : 'tu misil', 'impacta en'],
      });
    }
    cards.sort((x, y) => Number(y.incoming) - Number(x.incoming));

    const limit = this._allFronts ? MAX_FRONTS_ALL : MAX_FRONTS;
    const shown = cards.slice(0, limit);
    const live = new Set();
    // Posición de cada tarjeta antes de reordenar (para que se deslicen). Solo
    // si el orden cambia: leer posiciones obliga al navegador a recalcular la
    // página entera, y con varios combates abiertos esto pasa a cada momento
    let reorder = false;
    for (let i = 0; i < shown.length && !reorder; i++) {
      const f = this._fronts.get(shown[i].key);
      reorder = !f || list.children[i] !== f.li;
    }
    const flip = reorder && !document.body.classList.contains('sin-animaciones') && !$('combates').hidden;
    const before = new Map();
    if (flip) for (const f of this._fronts.values()) if (f.li.isConnected) before.set(f.li, f.li.getBoundingClientRect().top);
    let moved = false;
    shown.forEach((c, i) => {
      live.add(c.key);
      let f = this._fronts.get(c.key);
      if (!f) {
        f = this._newFront(c);
        this._fronts.set(c.key, f);
      }
      if (f.gone) {
        f.gone = 0;
        f.li.classList.remove('saliendo');
      }
      const o = c.outcome;
      const mid = c.prep && o ? `Retirada ${o.seconds.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s` : c.middle;
      if (f.vs.textContent !== mid) f.vs.textContent = mid;
      f.li.classList.toggle('retirada', !!c.prep);
      if (o && f.caps) {
        // En retirada: qué vuelve y qué se pierde; si no, las leyendas normales
        const caps = c.prep ? [`vuelven ~${fmtTroops(o.refund)}`, o.lost >= 1 ? `pierdes ~${fmtTroops(o.lost)}` : 'sin pérdidas'] : c.captions;
        caps.forEach((t, k) => {
          if (f.caps[k] && f.caps[k].textContent !== t) f.caps[k].textContent = t;
        });
      }
      // Cómo va (lo conquistado en los últimos 10 s) y hacia dónde queda
      if (f.estado) {
        let st = null;
        if (c.won !== undefined) {
          f.trend.note(game.ticks, c.won);
          st = frontStatus(f.trend.read(game.ticks), { incoming: c.incoming, retreating: !!c.prep });
        }
        const kind = st ? st.kind : '';
        if (f.estado.dataset.como !== kind) f.estado.dataset.como = kind;
        const text = st ? st.text : '';
        if (f.como.textContent !== text) f.como.textContent = text;
        const tip = st ? st.title : '';
        if (f.como.title !== tip) f.como.title = tip;
        const zone = c.zone || '';
        if (f.zona.textContent !== zone) f.zona.textContent = zone;
        const empty = !text && !zone;
        if (f.estado.hidden !== empty) f.estado.hidden = empty;
      }
      // «🏰»: solo con soldados en la reserva y sin retirada en marcha
      if (f.bank) {
        const off = !(reserve >= 1) || !!c.prep;
        if (f.bank.hidden !== off) f.bank.hidden = off;
      }
      if (f.btn) {
        // Una sola orden: mientras se resuelve, sin ✕
        f.btn.hidden = !!c.prep;
        f.btn.disabled = !!c.prep;
        if (o && !c.prep) {
          const secs = ((MECH.retreatTicks * TICK_MS) / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 });
          const title = o.ratio < 1
            ? `Retirarse: en ${secs} s vuelven ~${fmtTroops(o.refund)} de ${fmtTroops(o.troops)} (se pierde el ${Math.round(MECH.retreatPenalty * 100)} %)`
            : `Retirarse: en ${secs} s vuelven las ${fmtTroops(o.troops)} tropas, sin pérdidas`;
          if (f.btn.title !== title) f.btn.title = title;
        }
      }
      // Cifras (animadas) y barra de fuerzas
      if (c.a === null) f.aEl.textContent = c.aText;
      else f.a.set(c.a);
      if (c.d === null) f.dEl.textContent = c.dText || '—';
      else {
        // El defensor pierde tropas: la cifra «encaja el golpe»
        if (f.lastD !== undefined && c.d < f.lastD * 0.985) this._pulse(f.dEl, 'golpe', now);
        f.lastD = c.d;
        f.d.set(c.d);
      }
      const share = c.kind === 'misil' ? c.progress : c.d === null ? 1 : c.a / (c.a + Math.max(1, c.d));
      const pct = Math.round(Math.max(0.04, Math.min(1, share)) * 100);
      f.barA.style.width = `${pct}%`;
      f.barD.style.width = `${100 - pct}%`;
      // Solo se mueve si no está ya en su sitio (moverla reiniciaría animaciones)
      if (list.children[i] !== f.li) {
        list.insertBefore(f.li, list.children[i] || null);
        moved = true;
      }
    });
    // Las que cambiaron de sitio se deslizan desde donde estaban
    if (flip && moved) {
      for (const [li, top] of before) {
        if (!li.isConnected || !li.animate) continue;
        const dy = top - li.getBoundingClientRect().top;
        if (Math.abs(dy) >= 1) li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      }
    }
    for (const [key, f] of this._fronts) {
      if (live.has(key)) continue;
      if (!f.gone) {
        f.gone = now;
        f.li.classList.add('saliendo');
        f.vs.textContent = 'Fin';
      } else if (now - f.gone > FRONT_GRACE_MS) {
        this._dropFront(f);
        this._fronts.delete(key);
      }
    }
    // Cabecera: cuántos te atacan y cuántos ataques tuyos hay
    const inc = cards.filter((c) => c.incoming).length;
    const out = cards.length - inc;
    const box = $('combates');
    alternar(box, !!list.querySelector('.frente'), { x: -10, y: 0 });
    box.classList.toggle('amenaza', inc > 0);
    const cab = `${inc ? `<span class="cc-rojo">🛡 ${inc}</span>` : ''}${out ? `<span class="cc-verde">⚔ ${out}</span>` : ''}`;
    if (cab !== this._cabCombates) {
      this._cabCombates = cab;
      $('cab-combates').innerHTML = cab;
    }
    // Más de los que caben: una fila para verlos todos (y para volver a plegar).
    // Cuántos caben lo decide la hoja de estilos según la pantalla (en un móvil
    // vertical, uno solo): se cuenta mirando cuáles se ven, y solo cuando cambia
    // el número de combates o el tamaño de la ventana (leerlo obliga a recalcular)
    box.classList.toggle('todos', !!this._allFronts);
    const fitKey = `${shown.length}|${window.innerWidth}x${window.innerHeight}|${box.classList.contains('plegado')}`;
    if (!this._allFronts && !box.hidden && fitKey !== this._fitKey) {
      this._fitKey = fitKey;
      let fit = 0;
      for (const c of shown) if (this._fronts.get(c.key).li.offsetParent !== null) fit++;
      // (con el panel plegado no se ve ninguno: no dice nada de cuántos caben)
      if (fit > 0 || !shown.length) this._frontsFit = fit;
    }
    const fit = Math.min(this._frontsFit ?? MAX_FRONTS, MAX_FRONTS);
    let more = this._moreFronts;
    if (cards.length > fit) {
      if (!more) {
        more = this._moreFronts = document.createElement('li');
        more.className = 'f-todos';
        const b = document.createElement('button');
        b.type = 'button';
        more.append(b);
      }
      const rest = cards.length - (this._allFronts ? shown.length : fit);
      const text = this._allFronts ? (rest > 0 ? `y ${rest} más · Ver menos ▴` : 'Ver menos ▴') : `y ${rest} combate${rest > 1 ? 's' : ''} más ▾`;
      const b = more.firstChild;
      if (b.textContent !== text) b.textContent = text;
      b.setAttribute('aria-expanded', String(!!this._allFronts));
      if (list.lastElementChild !== more) list.append(more);
    } else if (more) {
      more.remove();
      this._allFronts = false;
    }
  }

  /** Reinicia una animación CSS en `el` (como mucho cada 1,5 s: sin agobiar). */
  _pulse(el, cls, now) {
    if (now - (el._pulseAt || 0) < 1500) return;
    el._pulseAt = now;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  _dropFront(f) {
    f.li.remove();
    this._counters.delete(f.a);
    this._counters.delete(f.d);
  }

  /** Crea una tarjeta "A · tropas  VS  tropas · B" (una sola vez por combate). */
  _newFront(c) {
    const li = document.createElement('li');
    li.className = `frente ${c.incoming ? 'entrante' : 'saliente'} tipo-${c.kind} nueva`;
    // Se quita al acabar el barrido de brillo (el último): la entrada de la
    // tarjeta acaba antes y, si se quitaba entonces, el barrido se cortaba
    const done = (e) => {
      if (e.animationName !== 'barrido') return;
      li.classList.remove('nueva');
      li.removeEventListener('animationend', done);
    };
    li.addEventListener('animationend', done);
    li.dataset.key = c.key;
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.title = 'Ir a este frente';
    const who = (s, align) => {
      const box = document.createElement('span');
      box.className = `f-lado ${align}${s.me ? ' yo' : ''}`;
      const mark = document.createElement('span');
      if (hasFlag(s.flag)) {
        mark.className = 'bandera';
        mark.style.cssText = flagCss(s.flag, 16);
      } else {
        mark.className = 'muestra';
        mark.style.background = s.color ? rgbToCss(s.color) : 'transparent';
      }
      const name = document.createElement('span');
      name.className = 'f-nombre';
      name.textContent = s.name;
      if (align === 'der') box.append(name, mark);
      else box.append(mark, name);
      return box;
    };
    const top = document.createElement('div');
    top.className = 'f-fila';
    top.append(who(c.left, 'izq'), who(c.right, 'der'));
    const mid = document.createElement('div');
    mid.className = 'f-fila f-cifras';
    const aEl = document.createElement('strong');
    aEl.className = 'f-a';
    const vs = document.createElement('span');
    vs.className = 'f-vs';
    vs.textContent = c.middle;
    const dEl = document.createElement('strong');
    dEl.className = 'f-d';
    mid.append(aEl, vs, dEl);
    // Qué es cada cifra («te ataca con» / «tus tropas»…)
    const legend = document.createElement('div');
    legend.className = 'f-fila f-leyenda';
    const caps = [];
    for (const text of c.captions || ['', '']) {
      const s = document.createElement('span');
      s.textContent = text;
      legend.append(s);
      caps.push(s);
    }
    // Barra de fuerzas: atacante (rojo si te atacan, verde si atacas) frente a defensor
    const bar = document.createElement('div');
    bar.className = 'f-barra';
    const barA = document.createElement('span');
    barA.className = 'f-barra-a';
    const barD = document.createElement('span');
    barD.className = 'f-barra-d';
    bar.append(barA, barD);
    li.append(top, mid, legend, bar);
    li.setAttribute('aria-label', c.incoming ? `Te atacan: ${c.left.name}` : `Atacas: ${c.right.name}`);
    // «＋»: otro envío con tu % (mantenerlo pulsado repite cada 0,5 s; F4)
    let bank = null;
    if (c.more !== null && c.more !== undefined) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'f-mas';
      more.dataset.mas = c.more;
      more.title = 'Enviar más tropas (mantén pulsado para seguir enviando)';
      more.setAttribute('aria-label', 'Enviar más tropas');
      more.textContent = '＋';
      this._holdRepeat(more, () => this.handlers.onReinforce?.(Number(more.dataset.mas)));
      aEl.after(more); // junto a tus tropas: «948 ＋  VS  1,2k»
      // «🏰»: manda al frente tu % de la reserva del ayuntamiento (los mismos soldados)
      bank = document.createElement('button');
      bank.type = 'button';
      bank.className = 'f-mas f-reserva';
      bank.dataset.mas = c.more;
      bank.hidden = true;
      bank.title = 'Reforzar con la reserva: manda a este frente tu % de lo que guardas en el ayuntamiento';
      bank.setAttribute('aria-label', 'Reforzar con la reserva del ayuntamiento');
      bank.textContent = '🏰';
      bank.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handlers.onReinforce?.(Number(bank.dataset.mas), true);
      });
      more.after(bank);
    }
    // Estado del frente: cómo va y hacia dónde queda (solo ataques por tierra)
    let estado = null;
    let como = null;
    let zona = null;
    if (c.won !== undefined) {
      estado = document.createElement('div');
      estado.className = 'f-fila f-estado';
      estado.hidden = true;
      como = document.createElement('span');
      como.className = 'f-como';
      zona = document.createElement('span');
      zona.className = 'f-zona';
      estado.append(como, zona);
      li.append(estado);
    }
    let btn = null;
    if (c.retreat !== null && c.retreat !== undefined) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'f-retirar';
      btn.dataset.target = c.retreat;
      btn.title = 'Retirarse';
      btn.setAttribute('aria-label', 'Retirarse');
      btn.textContent = '✕';
      li.append(btn);
    }
    $('frentes').append(li);
    return { li, vs, aEl, dEl, barA, barD, caps, btn, bank, estado, como, zona, trend: new FrontTrend(), a: this._counter(aEl, fmtTroops), d: this._counter(dEl, fmtTroops), gone: 0 };
  }

  /** Barra superior: tu puesto y el líder frente a la meta de victoria. */
  _updateTopBar(game, human) {
    const alive = game.players.filter((p) => p && p.alive && p.tiles > 0).sort((a, b) => b.tiles - a.tiles);
    // El mismo puesto que el informe final: entre las naciones (las colonias, aparte; DEV08)
    const pl = placement(game, human);
    const colonies = alive.reduce((n, p) => n + (p.weak ? 1 : 0), 0);
    const puesto = game.phase === 'playing' || game.phase === 'ended' ? `${pl.place}.º de ${pl.of}` : `${pl.of} naciones`;
    if ($('dato-puesto').textContent !== puesto) $('dato-puesto').textContent = puesto;
    const tip = `Tu puesto entre las ${pl.of} naciones (el mismo que en el informe final)${colonies ? ` · ${colonies} ${colonies === 1 ? 'colonia en pie' : 'colonias en pie'}, que se cuentan aparte` : ''}`;
    if ($('dato-puesto-caja').title !== tip) $('dato-puesto-caja').title = tip;
    // Objetivo de la partida según el modo de victoria
    const st = game.victoryStatus ? game.victoryStatus() : null;
    const leader = st ? st.leader : alive[0];
    if (leader) {
      const name = leader === human ? 'Tú' : leader.name;
      let text;
      let near;
      if (!st || st.mode === 'dominio') {
        const goal = Math.round(game.rules.winShare * 100);
        const share = Math.round((leader.tiles / game.map.landCount) * 100);
        text = `${name} ${share} % / ${goal} %`;
        near = share >= goal * 0.75;
        // (doc-2.8) Con el 50 %: los segundos que le faltan para ganar
        const left = game.dominionLeft?.();
        if (left != null) {
          const holder = game.players[game.dominion.id];
          const who = holder && holder !== leader ? `${holder === human ? 'tú' : holder.name} ` : '';
          text += ` · ${who}gana en ${left} s`;
          near = true;
        }
      } else if (st.mode === 'capitales') {
        text = `${name} ${st.value}/${st.goal} capitales`;
        near = st.value >= st.goal * 0.75;
      } else if (st.mode === 'economia') {
        text = `${name} ${formatNumber(st.value)}/${formatNumber(st.goal)} oro/min`;
        near = st.value >= st.goal * 0.75;
      } else {
        text = `${name} ${formatNumber(st.value)} puntos`;
        near = false;
      }
      // Quien más cerca está de ganar por aguantar el objetivo (puede no ser el líder)
      const hold = game.goalHolder;
      if (hold && st && (st.mode === 'capitales' || st.mode === 'economia')) {
        const need = st.mode === 'capitales' ? CONFIG.capitalHoldTicks : CONFIG.economyHoldTicks;
        const holder = game.players[hold.id];
        const who = holder && holder.id !== leader.id ? `${holder === human ? 'tú' : holder.name} ` : '';
        text += ` · ${who}gana en ${Math.max(0, Math.ceil((hold.since + need - game.ticks) / 10))} s`;
        near = true;
      }
      $('dato-lider').textContent = text;
      $('dato-lider-caja').classList.toggle('cerca', near && leader !== human);
    }
  }

  /**
   * Clasificación con filas estables: se actualizan en su sitio y, si alguien
   * sube o baja de puesto, la fila cambia de color brevemente.
   */
  _updateLeaderboard(game, human, landCount) {
    // Una vez por segundo: con muchos jugadores el orden cambia sin parar y
    // las animaciones de las filas se pisaban (y medirlas cuesta)
    const now = performance.now();
    if (now - this._lbAt < 950) return;
    this._lbAt = now;
    const list = $('lista-clasificacion');
    // Solo naciones (DEV08): el puesto coincide con el del informe final; las colonias, en una línea aparte
    const everyone = game.players.filter((p) => p && p.alive && p.tiles > 0);
    // Por territorio (el puesto oficial) o por valor económico: oro + edificios
    const byValue = this._lbMode === 'valor';
    const score = new Map();
    for (const p of everyone) if (!p.weak) score.set(p.id, byValue ? game.economicValue(p) : p.tiles);
    const alive = everyone.filter((p) => !p.weak).sort((a, b) => score.get(b.id) - score.get(a.id) || b.tiles - a.tiles);
    // Casi empatados (al principio todos van igual): se queda el orden de
    // antes, o las filas se cruzaban cada segundo. Tú no (tu puesto es el oficial)
    for (let i = 1; i < Math.min(alive.length, 11); i++) {
      const a = alive[i - 1];
      const b = alive[i];
      if (a === human || b === human) continue;
      const pa = this._lbIndex.get(a.id);
      const pb = this._lbIndex.get(b.id);
      const sa = score.get(a.id);
      if (pa !== undefined && pb !== undefined && pb < pa && sa - score.get(b.id) <= Math.max(2, Math.abs(sa) * 0.01)) {
        alive[i - 1] = b;
        alive[i] = a;
      }
    }
    const colonies = everyone.length - alive.length;
    const rows = alive.slice(0, 10);
    const rank = alive.indexOf(human);
    if (rank >= 10) rows.push(human);
    // «91.º» y, plegada (la píldora del móvil), «/ 91»: por territorio, el
    // puesto del informe final sobre todas las naciones; por valor, entre las
    // que siguen en pie. Durante el despliegue, sin puesto (F4)
    const pl = hudRank(game, human);
    const puesto = !pl ? '—' : byValue ? (rank >= 0 ? `${rank + 1}.º` : '—') : `${pl.place}.º`;
    const total = pl && byValue ? alive.length : game.players.reduce((n, p) => n + (p && !p.weak ? 1 : 0), 0);
    const cabKey = `${puesto}|${total}`;
    if ($('cab-puesto').dataset.k !== cabKey) {
      $('cab-puesto').dataset.k = cabKey;
      $('cab-puesto').innerHTML = `${puesto}<small class="cab-de"> / ${total}</small>`;
    }
    const verTxt = $('clasificacion').classList.contains('lb-ampliada') ? 'Ver menos ‹' : 'Ver todas ›';
    const enPartida = `${alive.length} naciones`;
    const ep = $('lb-en-partida');
    if (ep && ep.dataset.n !== enPartida) {
      ep.dataset.n = enPartida;
      ep.innerHTML = `En partida: <b>${enPartida}</b>`;
    }
    if (this._lbVerTxt !== verTxt) {
      this._lbVerTxt = verTxt;
      $('lb-ver').textContent = verTxt;
    }
    const colTxt = colonies ? `${colonies} ${colonies === 1 ? 'colonia' : 'colonias'} en pie (no cuentan en el puesto)` : '';
    if ($('lb-colonias').textContent !== colTxt) $('lb-colonias').textContent = colTxt;
    $('lb-colonias').hidden = !colonies;
    const leaderTiles = alive.length ? Math.max(1, score.get(alive[0].id)) : 1;
    // Resaltar la subida/bajada sin cruzar los nombres al cambiar el orden.
    // Las filas ocultas tampoco necesitan mediciones ni animaciones de posición.
    const animate = !sinMovimiento() && !$('clasificacion').classList.contains('plegado');

    rows.forEach((p, i) => {
      let li = this._lbRows.get(p.id);
      if (!li) {
        li = document.createElement('li');
        li.dataset.id = p.id;
        li.innerHTML = '<span class="pos"></span><span class="marca-pais"></span><span class="nom"><span class="nom-txt"></span><span class="lb-red"></span><span class="marcas"></span></span><span class="pct"></span><span class="oro"></span><span class="tro"></span><span class="lb-barra"><span></span></span>';
        const mark = li.querySelector('.marca-pais');
        if (hasFlag(p.flag)) {
          mark.className = 'marca-pais bandera';
          mark.style.cssText = flagCss(p.flag, 20);
        } else {
          mark.className = 'marca-pais muestra';
          mark.style.background = rgbToCss(p.color);
        }
        li.querySelector('.nom-txt').textContent = p.name;
        // Otros jugadores de verdad: su nivel junto al nombre (el tuyo ya lo sabes)
        if (p.isHuman && p.level && p !== human) {
          const lv = document.createElement('span');
          lv.className = 'lb-nivel';
          lv.title = `Nivel ${p.level}`;
          lv.textContent = `Nv ${p.level}`;
          li.querySelector('.nom').insertBefore(lv, li.querySelector('.lb-red'));
        }
        this._lbRows.set(p.id, li);
      }
      const rank = alive.indexOf(p) + 1;
      const set = (sel, text) => {
        const el = li.querySelector(sel);
        if (el.textContent !== text) el.textContent = text;
      };
      set('.pos', String(rank));
      // Las cifras van hasta su nuevo valor poco a poco (se actualizan una vez por segundo)
      // Al cambiar de modo la cifra se pone de golpe (no va de un % a un millón)
      const pct = li.querySelector('.pct');
      if (li.dataset.modo !== (byValue ? 'valor' : 'tierra')) {
        li.dataset.modo = byValue ? 'valor' : 'tierra';
        this._textTweens?.delete(pct);
      }
      if (byValue) this._tweenText(pct, score.get(p.id), formatNumber);
      else this._tweenText(pct, p.tiles / landCount, formatPercent);
      this._tweenText(li.querySelector('.oro'), p.gold, formatNumber);
      this._tweenText(li.querySelector('.tro'), p.troops, fmtTroops);
      set('.marcas', `${human.allies.has(p.id) ? ' 🤝' : ''}${game.isTraitor(p) ? ' ⚠' : ''}`);
      // En línea: un jugador que tiene problemas de conexión (las buenas no se marcan; todas, en senal-ui.js)
      const senal = this.senales?.get(p.id) || '';
      const mal = SENALES[senal]?.ojo ? senal : '';
      if ((li.dataset.red || '') !== mal) {
        li.dataset.red = mal;
        li.querySelector('.lb-red').innerHTML = barrasDe(mal);
      }
      li.querySelector('.lb-barra span').style.width = `${Math.round((Math.max(0, score.get(p.id)) / leaderTiles) * 100)}%`;
      li.classList.toggle('yo', p === human);
      li.classList.toggle('aliado', human.allies.has(p.id));
      li.classList.toggle('colonia', !!p.weak);
      // Destello al subir o bajar de puesto
      const prev = this._lbIndex.get(p.id);
      if (prev !== undefined && prev !== rank && animate) {
        // Para repetir el destello se alterna el nombre de la animación (clase
        // «alt»): sin forzar al navegador a maquetar la página fila a fila
        li._lbAlt = !li._lbAlt;
        li.classList.remove('sube', 'baja');
        li.classList.add(rank < prev ? 'sube' : 'baja');
        li.classList.toggle('alt', li._lbAlt);
      }
      this._lbIndex.set(p.id, rank);
      const fresh = !li.isConnected;
      if (list.children[i] !== li) list.insertBefore(li, list.children[i] || null);
      // Una fila nueva entra deslizándose
      if (fresh && animate && li.animate) {
        li.animate([{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      }
    });
    const keep = new Set(rows.map((p) => p.id));
    for (const [id, li] of this._lbRows) {
      if (!keep.has(id)) {
        li.remove();
        this._lbRows.delete(id);
      }
    }
  }

  /**
   * Cifra de texto que va hasta `value` en ~0,6 s (la avanza `animate`). La
   * primera vez, o sin animaciones, se pone directamente.
   */
  _tweenText(el, value, fmt) {
    const t = (this._textTweens ??= new Map());
    const cur = t.get(el);
    const still = document.body.classList.contains('sin-animaciones');
    if (!cur || still) {
      t.set(el, { from: value, to: value, shown: value, t0: 0, fmt });
      const text = fmt(value);
      if (el.textContent !== text) el.textContent = text;
      return;
    }
    if (cur.to === value) return;
    cur.from = cur.shown;
    cur.to = value;
    cur.t0 = performance.now();
    cur.fmt = fmt;
  }

  _stepTextTweens() {
    const t = this._textTweens;
    if (!t || !t.size) return;
    const now = performance.now();
    for (const [el, tw] of t) {
      if (!el.isConnected) {
        t.delete(el);
        continue;
      }
      if (tw.shown === tw.to) continue;
      const k = Math.min(1, (now - tw.t0) / 600);
      const e = 1 - (1 - k) ** 3;
      tw.shown = k >= 1 ? tw.to : tw.from + (tw.to - tw.from) * e;
      const text = tw.fmt(tw.shown);
      if (el.textContent !== text) el.textContent = text;
    }
  }

  /**
   * Los emojis que puedes mandar (los tuyos): en la ficha de una nación (a
   * esa nación) y en el panel del botón de la barra (a todos).
   */
  setEmojis(list) {
    const key = list.join('');
    if (key === this._emojiKey) return;
    this._emojiKey = key;
    const button = (emoji, to) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = emoji;
      b.setAttribute('aria-label', `Enviar ${emoji}`);
      b.addEventListener('click', () => {
        this.handlers.onEmoji?.(to(), emoji);
        if (!to()) this.toggleEmojis(false);
      });
      return b;
    };
    $('pn-emojis').replaceChildren(...list.map((e) => button(e, () => this.nationId)));
    $('ep-rejilla').replaceChildren(...list.map((e) => button(e, () => 0)));
  }

  /** Abre o cierra el panel de emojis de la barra de arriba. */
  toggleEmojis(open = $('emoji-panel').hidden) {
    $('emoji-panel').hidden = !open;
    $('btn-emojis').setAttribute('aria-expanded', String(open));
  }

  /** Línea del tooltip con el punto estratégico cercano y su efecto. */
  _pointTip(game, tile) {
    // Lugar de interés (doc-1.6): qué da al tomarlo
    const lg = game.lugarNear ? game.lugarNear(tile) : null;
    if (lg) {
      const def = LUGARES[lg.kind];
      const h = game.human;
      const mine = h && lg.owner === h.id && game.owner[lg.tile] === h.id;
      const lo = lg.owner ? game.players[lg.owner] : null;
      const how = mine
        ? `Es tuyo: actívalo por ${formatNumber(game.activationCost(h, 'lugar'))} de oro (pulsa su etiqueta)`
        : lo
          ? `De ${escapeHtml(lo.name)}: guarnición ×${POI.garrisonMult} alrededor; tómalo y paga para el premio`
          : `Guarnición ×${POI.garrisonMult} alrededor; tómalo y paga oro para el premio`;
      return `<div class="tip-punto" style="--c:${def.color}"><span class="tp-ico">${def.icon}</span><span><b>${def.name}</b><span class="tp-da">${def.desc}</span><span class="tp-como">${how}</span></span></div>`;
    }
    const pt = game.pointNear(tile);
    if (!pt) return '';
    const T = POI_TYPES[pt.kind];
    const o = game.owner[pt.tile];
    const h = game.human;
    const cap = pt.kind === 'capital';
    const gar = cap ? '' : ` (guarnición ×${POI.garrisonMult})`;
    const who = !o
      ? `Sin dueño${gar}: tómalo${cap ? '' : ' y paga oro para activarlo'}`
      : h && o === h.id
        ? cap || pt.active === h.id
          ? 'Es tuyo: activo'
          : `Es tuyo sin activar: ${formatNumber(game.activationCost(h, 'point'))} de oro`
        : `De ${escapeHtml(game.players[o].name)}${cap ? '' : pt.active === o ? ', activo' : ', sin activar'}${gar}: quítaselo${cap ? '' : ' y paga para activarlo'}`;
    return `<div class="tip-punto" style="--c:${T.color}"><span class="tp-ico">⭐</span><span><b>${escapeHtml(pt.kind === 'capital' ? pt.name : T.name)}</b><span class="tp-da">${T.desc}</span><span class="tp-como">${who}</span></span></div>`;
  }

  /**
   * Lo que haría una orden aquí con la fuerza de ataque actual (DEV04), en
   * tres partes que no se mezclan: el envío y lo que te queda en casa; la
   * previsión de conquista; y, aparte, tu exposición si te están atacando.
   * Más los modificadores de defensa reales de esa casilla.
   */
  _attackTip(game, targetId, tile) {
    const h = game.human;
    if (!h || !h.alive || game.phase !== 'playing' || targetId === h.id || (targetId && h.allies.has(targetId))) return '';
    const troops = this.nextSend(h);
    if (troops < 1) return '';
    const pv = game.attackPreview(h, tile, troops);
    const lines = [];
    lines.push(`<div class="tip-orden ${targetId ? 'ataque' : 'expansion'}">${targetId ? '⚔' : '➜'} ${fmtTroops(pv.send)} · ~${formatNumber(pv.tiles)} cas.${targetId ? ` · riesgo ${pv.risk}` : ''}<span class="av"> · te quedan ${fmtTroops(pv.reserve)} en casa${pv.uncertain ? ' · previsión incierta' : ''}</span></div>`);
    // (doc-2.9) Botín si la eliminas: una parte de su oro
    if (targetId && pv.loot >= 1000) lines.push(`<div class="tip-botin">💰 Botín si la eliminas: ~${formatNumber(pv.loot)}</div>`);
    const mods = defenseText(pv.defense);
    if (mods) lines.push(`<div class="tip-mods av">${targetId ? 'Defensa aquí' : 'Terreno'}: ${mods}</div>`);
    if (pv.incoming) lines.push(`<div class="tip-expo ${pv.exposure}${pv.exposure === 'alta' ? '' : ' av'}">⚠ Te atacan con ${fmtTroops(pv.incoming)}${pv.attackers > 1 ? ` en ${pv.attackers} frentes` : ''}: ${pv.exposure === 'alta' ? 'tus soldados no les alcanzan' : `exposición ${pv.exposure}`}</div>`);
    lines.push('<div class="tip-mas">Mayús: más datos</div>');
    return lines.join('');
  }

  updateTooltip(game, tile, sx, sy, zoom = 1) {
    const tip = $('tooltip');
    // Tamaño según el zoom: algo más pequeño alejado, algo más grande de cerca
    const zr = Math.max(0.05, zoom * RES);
    const k = Math.round(Math.max(0.8, Math.min(1.1, 0.86 + 0.09 * Math.log2(zr))) * 20) / 20;
    if (tile < 0) {
      tip.hidden = true;
      this._tipTile = -1;
      return;
    }
    const map = game.map;
    // En el mar no hay nada que contar; en un río, si se navega o es solo frontera
    if (!map.isLand(tile) && !map.river[tile]) {
      tip.hidden = true;
      this._tipTile = -1;
      return;
    }
    // El texto se rehace al cambiar de casilla o, en la misma, cada 150 ms
    // (las tropas cambian); moverse por la misma casilla solo lo recoloca
    const now = performance.now();
    if (tile !== this._tipTile || now - (this._tipAt || 0) > 150) {
      this._tipTile = tile;
      this._tipAt = now;
      const html = this._tipHtml(game, tile);
      if (html !== this._tipLast) {
        this._tipLast = html;
        tip.innerHTML = html;
        this._tipSize = null;
      }
    }
    if (tip.hidden) {
      tip.hidden = false;
      this._tipSize = null;
    }
    // Dentro de la ventana: se mide la caja (solo si cambió el texto) y, si
    // no cabe a la derecha o debajo del ratón, va al otro lado; nunca fuera
    const size = (this._tipSize ??= [tip.offsetWidth, tip.offsetHeight]);
    const w = size[0] * k;
    const h = size[1] * k;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = sx + 16 + w > vw - 8 ? sx - 16 - w : sx + 16;
    let top = sy + 16 + h > vh - 8 ? sy - 16 - h : sy + 16;
    left = Math.max(8, Math.min(vw - w - 8, left));
    top = Math.max(8, Math.min(vh - h - 8, top));
    // Con transform (sin recolocar la página)
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px) scale(${k})`;
  }

  /** Texto del tooltip de una casilla de tierra (o de un río). */
  _tipHtml(game, tile) {
    const map = game.map;
    if (!map.isLand(tile)) {
      return map.navigable(tile)
        ? '<b>Río</b> <span class="suave">· navegable</span><span class="suave av">: puertos en sus orillas y barcos</span>'
        : '<b>Río</b> <span class="suave">· frontera</span><span class="suave av">: no se cruza por tierra</span>';
    }
    const kind = game.soil[tile] || 1;
    const mult = MECH.terrain[kind].mult;
    // Suelo y lo que cuesta conquistarlo (doc-2.5): «Roca ×1,2»
    const terrain = `${TERRAIN_NAMES[kind]} ×${String(mult).replace('.', ',')}`;
    const o = game.owner[tile];
    if (o) {
      // Lo justo: quién, tropas y territorio; debajo, solo lo que importa ahí
      // (edificio, murallas o defensa)
      const p = game.players[o];
      const b = game.buildingNear(tile, 2 * RES);
      const extra = [];
      const extraAv = [];
      if (b) {
        if (b.kind === 'capital') extra.push(`🏰 Capital${b.up ? ` ★${b.up}` : ''}${b.bank >= 1 ? ` · banco ${fmtTroops(b.bank)}` : ''}`);
        else extra.push(`${BUILDINGS[b.kind].name}${b.level > 1 ? ` ${b.level}` : ''}${b.target ? ` · obras ${Math.round(game.buildProgress(b) * 100)} %` : ''}`);
      }
      const def = game.fortMultiplier(p, tile);
      if (def > 1 && !(b && b.kind === 'capital')) {
        const zone = game.capitalZone ? game.capitalZone(p, tile) : 0;
        const wall = game.wallMultiplier(p, tile);
        extraAv.push(zone && wall >= def ? `${zone === 2 ? 'murallas' : 'afueras'} ×${def.toFixed(1)}` : `defensa ×${def.toFixed(1)}`);
      }
      const human = game.human;
      // Tu capital: dos líneas (antes repetía nombre y cifras, el castillo y la tarjeta «Capital de…»)
      if (p === human && b && b.kind === 'capital' && b.owner === p.id) {
        return `<b>${escapeHtml(p.name)}</b> <span class="suave">(tú) · ${fmtTroops(p.troops)} · ${formatShare(p.tiles, map.landCount)}</span><br><span class="suave">🏰 Tu ayuntamiento, nivel ${b.up || 0}${b.bank >= 1 ? ` · reserva ${fmtTroops(b.bank)}` : ''}</span>`;
      }
      const tag = p === human ? ' <span class="suave">(tú)</span>' : human && human.allies.has(p.id) ? ' 🤝' : game.isTraitor(p) ? ' ⚠' : p.weak ? ' <span class="suave">· colonia</span>' : '';
      return `<b>${escapeHtml(p.name)}</b>${tag}<br>${fmtTroops(p.troops)} · ${formatShare(p.tiles, map.landCount)}${extra.length ? `<br><span class="suave">${extra.join(' · ')}</span>` : ''}${extraAv.length ? `<span class="suave av">${extra.length ? ' · ' : '<br>'}${extraAv.join(' · ')}</span>` : ''}${this._pointTip(game, tile)}${this._attackTip(game, o, tile)}`;
    }
    return `<b>Tierra libre</b> <span class="suave">· ${terrain}</span>${this._pointTip(game, tile)}${this._attackTip(game, 0, tile)}`;
  }
}

/** Escribe el texto de #id solo si cambia (no obliga al navegador a repintar). */
function txt(id, text) {
  const e = $(id);
  if (e && e.textContent !== text) e.textContent = text;
}

/** Pone una propiedad de estilo (o variable CSS) solo si cambia. */
/** Texto de un elemento, solo si cambia (escribirlo igual también obliga a recalcular estilos). */
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function cssProp(el, prop, value) {
  const cache = (el._css ??= {});
  if (cache[prop] === value) return;
  cache[prop] = value;
  el.style.setProperty(prop, value);
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
