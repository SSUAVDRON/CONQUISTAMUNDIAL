// Final de una clasificatoria: la insignia de tu liga aparece, los PL
// cuentan y la barra se llena (o se vacía). Si subes o bajas de división, la
// insignia cambia con un destello (o tiembla y cae) y suena una fanfarria (o
// un cuerno que cae). En colocación, se enciende la partida jugada y, al
// acabarla, se descubre tu liga. Solo interfaz: el rango ya está aplicado.
import { PLACEMENT_GAMES, drawBadge, inPlacement, rankOf } from './rangos.js';
import { sinMovimiento } from './movimiento.js';
import { rayosDeLiga } from './insignia-fx.js';
import { breakdownRows, queueLabel, resultPlaces } from './competitivo-datos.js';

const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const ease = (k) => 1 - (1 - k) ** 3;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** Interpola de `from` a `to` en `ms`, llamando a `fn(valor)` en cada fotograma. */
function tween(from, to, ms, fn) {
  return new Promise((res) => {
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      fn(from + (to - from) * ease(k));
      if (k < 1) requestAnimationFrame(step);
      else res();
    };
    requestAnimationFrame(step);
  });
}

/** PL que llenan la barra de una liga (las de élite, de 300 en 300). */
const span = (k) => (k.league.apex ? 300 : 100);

/**
 * Pinta el cambio de rango `o` (lo que devuelve applyAiResult/applyRoomResult
 * con `rank`, `before` y `abandon`) en `box`. `play(nombre, vol)`: efectos.
 */
export function renderRankChange(box, o, { play = () => {} } = {}) {
  box.replaceChildren();
  box.classList.remove('fr-ascenso', 'fr-descenso');
  const r = o.rank;
  const online = r.modalidad === 'online';
  const last = (r.historial && r.historial[0]) || {};
  const beforePts = o.before && typeof o.before === 'object' ? o.before.puntos : Number.isFinite(o.before) ? o.before : o.after - (o.delta || 0);
  const kb = rankOf(beforePts);
  const ka = rankOf(o.after);
  const placingNow = inPlacement(r);

  // ---- Estructura: insignia viva a la izquierda; liga, PL y barra a la derecha
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = el('canvas', 'fr-lienzo');
  canvas.width = canvas.height = Math.round(132 * dpr);
  canvas.setAttribute('aria-hidden', 'true');
  const stage = el('div', 'fr-insignia');
  stage.append(canvas);
  const cola = el('small', 'fr-cola', `Clasificatoria ${queueLabel(online ? 'sala' : 'ia', { beta: true })}`);
  const title = el('strong', 'fr-liga');
  const num = el('b', 'fr-num');
  const of = el('span', 'fr-de');
  const delta = el('span', 'fr-delta');
  const plRow = el('div', 'fr-pl');
  plRow.append(num, of, delta);
  const bar = el('div', 'fr-barra');
  const fill = el('span');
  bar.append(fill);
  const note = el('small', 'fr-nota');
  const info = el('div', 'fr-info');
  info.append(cola, title, plRow, bar, note);
  const scene = el('div', 'fr-escena');
  scene.append(stage, info);
  box.append(scene);

  // ---- Debajo: tus puestos (entre las personas y entre las naciones) y de dónde salen los PL
  const detail = el('div', 'fr-detalle');
  detail.hidden = true;
  box.append(detail);
  const showDetail = (rows = []) => {
    const places = resultPlaces(last);
    const parts = [];
    if (places.length) {
      const ul = el('ul', 'fr-puestos');
      for (const p of places) ul.append(el('li', `fr-puesto fr-p-${p.id}`, p.texto));
      if (o.abandon) ul.append(el('li', 'fr-puesto fr-p-retirada', 'Te retiraste'));
      parts.push(ul);
    }
    if (rows.length) {
      const dl = el('dl', 'fr-desglose');
      for (const row of rows) {
        const dd = el('dd', row.pl > 0 ? 'sube' : row.pl < 0 ? 'baja' : '', `${row.texto} PL`);
        dl.append(el('dt', '', row.label), dd);
      }
      const total = o.delta > 0 ? `+${o.delta}` : o.delta < 0 ? `−${Math.abs(o.delta)}` : '0';
      dl.append(el('dt', 'fr-total', 'Total'), el('dd', `fr-total ${o.delta > 0 ? 'sube' : o.delta < 0 ? 'baja' : ''}`, `${total} PL`));
      parts.push(dl);
    }
    detail.replaceChildren(...parts);
    detail.hidden = !parts.length;
  };

  const setBar = (k01) => fill.style.setProperty('--p', Math.max(0, Math.min(1, k01)).toFixed(4));
  const colorOf = (k) => `rgb(${k.league.color.join(',')})`;
  const setLeague = (k) => {
    title.textContent = k.label;
    title.style.color = colorOf(k);
    box.style.setProperty('--liga', k.league.color.join(', '));
  };
  // (los puestos van debajo, en su fila: aquí ya no se repiten)

  // ---- Insignia viva: estado actual + efectos de transición
  const fx = { league: placingNow && !o.placementDone ? null : kb.league, div: kb.div, pop: 0, flash: 0, rays: 0, shake: 0, dim: 0 };
  if (o.placing) Object.assign(fx, { league: null, div: 0 });
  if (o.void) Object.assign(fx, { league: placingNow ? null : ka.league, div: ka.div });
  let raf = 0;
  let lastPaint = 0;
  const t0 = performance.now();
  const still = sinMovimiento();
  const paint = (now) => {
    raf = 0;
    if (!box.isConnected) return;
    if (now - lastPaint >= 30 || still) {
      lastPaint = now;
      const t = (now - t0) / 1000;
      const ctx = canvas.getContext('2d');
      const W = canvas.width;
      ctx.clearRect(0, 0, W, W);
      const cx = W / 2;
      const cy = W * 0.52;
      // Rayos que giran (al subir)
      if (fx.rays > 0.01 && fx.league) rayosDeLiga(ctx, fx.league.color, cx, cy, W * 0.5, 0.6 * fx.rays, t * 0.6);
      ctx.save();
      const sx = fx.shake ? Math.sin(t * 70) * fx.shake * W * 0.03 : 0;
      ctx.translate(cx + sx, cy);
      const sc = 1 + fx.pop * 0.22;
      ctx.scale(sc, sc);
      if (fx.dim > 0) ctx.globalAlpha = 1 - fx.dim * 0.55;
      drawBadge(ctx, 0, 0, W * 0.6, fx.league, fx.div, { t: still ? NaN : t, ...(fx.league ? {} : { placement: r.colocacion }) });
      ctx.restore();
      // Destello blanco al cambiar
      if (fx.flash > 0.01) {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.5);
        g.addColorStop(0, `rgba(255, 250, 230, ${0.9 * fx.flash})`);
        g.addColorStop(1, 'rgba(255, 250, 230, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, W);
      }
    }
    // Se para cuando la pantalla de fin ya no se ve
    if (!still && box.isConnected && (box.offsetParent !== null || now - t0 < 3000)) raf = requestAnimationFrame(paint);
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(paint);
  };
  kick();

  /** Cambia la insignia con su efecto: 'sube' (destello, rayos) o 'baja' (tiembla y cae). */
  const swap = async (k, how) => {
    if (how === 'baja') {
      await tween(0, 1, 380, (v) => {
        fx.shake = v;
        fx.dim = v;
      });
      fx.league = k ? k.league : null;
      fx.div = k ? k.div : 0;
      await tween(1, 0, 420, (v) => {
        fx.shake = v * 0.5;
        fx.dim = v;
      });
      fx.shake = 0;
      return;
    }
    await tween(0, 1, 220, (v) => (fx.flash = v));
    fx.league = k ? k.league : null;
    fx.div = k ? k.div : 0;
    fx.pop = 1;
    fx.rays = 1;
    await tween(1, 0, 520, (v) => {
      fx.flash = v;
      fx.pop = v;
    });
    tween(1, 0.35, 2200, (v) => (fx.rays = v));
  };

  /** Cuenta los PL de `a` a `b` (con la barra sobre `total`) y un punteo por cada pocos. */
  const count = (a, b, total, ms = 900) => {
    let lastN = a;
    return tween(a, b, ms, (v) => {
      const n = Math.round(v);
      num.textContent = String(n);
      setBar(v / total);
      if (n !== lastN && Math.abs(n - lastN) >= 2) {
        play(b >= a ? 'plSube' : 'plBaja', 0.7);
        lastN = n;
      }
    });
  };

  // ---- Anulada: sin animación de PL
  if (o.void) {
    title.textContent = 'Clasificatoria anulada';
    num.textContent = String(placingNow ? r.colocacion : ka.pl);
    of.textContent = placingNow ? ` / ${PLACEMENT_GAMES} de colocación` : ` / ${span(ka)} PL`;
    delta.textContent = '0 PL';
    setBar(placingNow ? r.colocacion / PLACEMENT_GAMES : ka.pl / span(ka));
    // (las anuladas por desincronización tienen tope por temporada: se dice cuántas llevas)
    note.textContent = `${o.motivo || 'Se perdió al anfitrión'}: no cuenta ni a favor ni en contra. Queda en tu historial.${o.desincMax ? ` Anulaciones por desincronización esta temporada: ${o.desincs} de ${o.desincMax}; después contarán como retirada.` : ''}`;
    return;
  }

  // ---- Colocación (sin terminar): se enciende la partida jugada
  if (o.placing && !o.placementDone) {
    title.textContent = `Colocación ${r.colocacion}/${PLACEMENT_GAMES}`;
    plRow.replaceChildren();
    const dots = el('div', 'fr-puntos');
    for (let i = 0; i < PLACEMENT_GAMES; i++) dots.append(el('i', i < r.colocacion - 1 ? 'hecha' : ''));
    plRow.append(dots);
    bar.hidden = true;
    note.textContent = `Partida de colocación: no da PL, mide tu nivel. ${o.mmrDelta >= 0 ? 'Buena partida: tu nivel oculto sube.' : 'Tu nivel oculto baja un poco.'}`;
    showDetail();
    (async () => {
      await wait(still ? 0 : 600);
      dots.children[r.colocacion - 1]?.classList.add('hecha', 'nueva');
      play('ding', 0.8);
    })();
    return;
  }

  // ---- Con liga: de dónde venías a dónde llegas
  const sign = o.delta > 0 ? '+' : '';
  delta.textContent = `${sign}${o.delta} PL`;
  delta.classList.add(o.delta > 0 ? 'sube' : o.delta < 0 ? 'baja' : 'igual');
  const why = [];
  if (o.shieldUsed) why.push('🛡 El escudo te ha librado de bajar');
  const finalNote = () => {
    const extra = o.placementDone ? `Empiezas con ${ka.pl} PL.` : o.promoted ? `¡Subes a ${ka.label}! Tienes escudo durante 3 partidas.` : o.demoted ? `Bajas a ${ka.label}.` : '';
    note.textContent = [extra, ...why].filter(Boolean).join(' · ');
    // (al acabar la colocación no hay desglose: esos puntos son tu liga de entrada, no los PL de una partida)
    showDetail(o.placementDone ? [] : breakdownRows(o.desglose));
  };
  if (still) {
    setLeague(ka);
    num.textContent = String(ka.pl);
    of.textContent = ` / ${span(ka)} PL`;
    setBar(ka.pl / span(ka));
    fx.league = ka.league;
    fx.div = ka.div;
    delta.classList.add('ver');
    finalNote();
    if (o.promoted || o.placementDone) box.classList.add('fr-ascenso');
    kick();
    return;
  }

  (async () => {
    if (o.placementDone) {
      // Se descubre tu liga
      title.textContent = 'Colocación terminada…';
      num.textContent = '0';
      of.textContent = ` / ${span(ka)} PL`;
      setBar(0);
      await wait(700);
      play('rango', 1);
      await swap(ka, 'sube');
      box.classList.add('fr-ascenso');
      setLeague(ka);
      delta.classList.add('ver');
      await count(0, ka.pl, span(ka));
      finalNote();
      return;
    }
    setLeague(kb);
    num.textContent = String(kb.pl);
    of.textContent = ` / ${span(kb)} PL`;
    setBar(kb.pl / span(kb));
    await wait(550);
    delta.classList.add('ver');
    await wait(350);
    if (o.promoted) {
      await count(kb.pl, span(kb), span(kb), 700);
      play('rango', 1);
      await swap(ka, 'sube');
      box.classList.add('fr-ascenso');
      setLeague(ka);
      of.textContent = ` / ${span(ka)} PL`;
      await count(0, ka.pl, span(ka), 700);
    } else if (o.demoted) {
      await count(kb.pl, 0, span(kb), 700);
      play('descenso', 1);
      await swap(ka, 'baja');
      box.classList.add('fr-descenso');
      setLeague(ka);
      of.textContent = ` / ${span(ka)} PL`;
      await count(span(ka), ka.pl, span(ka), 700);
    } else {
      await count(kb.pl, ka.pl, span(ka), 900);
    }
    finalNote();
  })();
}
