// Gestor de edificios (documento de gameplay, P1): la pestaña «Edificios» de
// la ventana «Desarrollo». Agrupa lo que tienes por tipo, cantidad y nivel,
// lleva la cámara a cada uno y mejora varios a la vez con la misma orden de
// lote de la franja de colocar (src/lote.js). Aquí están el resumen (puro: se
// prueba sin pantalla) y su HTML; los botones los atiende src/ui.js.
//
// La capital no sale: tiene su propio panel, el del ayuntamiento.

import { BUILDINGS, CONFIG } from './config.js';
import { formatNumber } from './format.js';
import { shortEffect } from './fichas.js';
import { BATCH_SIZES, batchCount, batchable } from './lote.js';

/** Lo que se administra desde aquí, en el orden de la bandeja. */
export const MANAGED_KINDS = ['city', 'port', 'factory', 'fort', 'sam', 'silo'];

const PLURAL = { city: 'Ciudades', port: 'Puertos', factory: 'Fábricas', fort: 'Puestos defensivos', sam: 'Antimisiles', silo: 'Silos' };

/**
 * Resumen de los edificios de `p`, una fila por tipo permitido en la partida:
 * cuántos tiene, cuántos de cada nivel, cuántos en obras, cuántos se pueden
 * mejorar ya y lo que costaría mejorar `n` de ellos (del nivel más bajo al
 * más alto, cada mejora a su precio de la escalera). El silo se mejora de
 * uno en uno (no entra en los lotes).
 */
export function buildingSummary(game, p, n = 1) {
  const want = batchCount(n);
  const rows = [];
  for (const kind of MANAGED_KINDS) {
    if (!game.isAllowed(kind)) continue;
    const levels = new Map();
    let count = 0;
    let works = 0;
    let maxed = 0;
    for (const b of game.buildings) {
      if (b.owner !== p.id || b.kind !== kind) continue;
      count++;
      if (b.target) works++;
      if (b.level >= CONFIG.maxLevel) maxed++;
      // (una obra nueva aún no tiene nivel: solo cuenta como «en obras»)
      if (b.level > 0) levels.set(b.level, (levels.get(b.level) || 0) + 1);
    }
    const lot = batchable(kind);
    const cands = count ? game.upgradeCandidates(p, kind) : [];
    const ask = Math.min(lot ? want : 1, cands.length);
    const need = game.lockedBy(p, kind);
    const reason = need ? `Se desbloquea con el ayuntamiento a nivel ${need}` : '';
    const plan = ask && !reason ? game.batchPlan(p, kind, ask) : null;
    rows.push({
      kind,
      name: PLURAL[kind] || BUILDINGS[kind].name,
      count,
      levels: [...levels.entries()].sort((a, b) => a[0] - b[0]),
      works,
      maxed,
      upgradable: cands.length,
      ask,
      units: plan ? plan.units : 0,
      total: plan ? plan.total : 0,
      // Lo que cuesta la siguiente mejora (igual que uno nuevo de ese tipo)
      next: game.buildCost(p, kind),
      reason,
      effect: shortEffect(game, p, kind),
      lot,
    });
  }
  return rows;
}

/**
 * Los edificios de `p` de ese tipo para recorrerlos en el mapa: del nivel más
 * bajo al más alto (a igual nivel, el más antiguo); con `level`, solo los de
 * ese nivel.
 */
export function buildingsOf(game, p, kind, level = 0) {
  const list = [];
  for (const b of game.buildings) if (b.owner === p.id && b.kind === kind && (!level || b.level === level)) list.push(b);
  return list.sort((a, b) => a.level - b.level || a.id - b.id);
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * HTML de la pestaña. `n`: cuántos mejora cada botón (1, 5, 10, 25 o 'max');
 * `armed`: el tipo cuyo botón ya se ha tocado una vez (el segundo toque
 * confirma); `iconFor(kind)`: url de su icono.
 */
export function buildingsHtml(rows, { n = 1, armed = null, gold = 0, playing = true, iconFor = null } = {}) {
  const have = rows.filter((r) => r.count);
  const none = rows.filter((r) => !r.count);
  const total = have.reduce((a, r) => a + r.count, 0);
  const chip = (v, text) => `<button type="button" class="pe-n" data-pe-n="${v}" aria-pressed="${n === v}">${text}</button>`;
  const chips = BATCH_SIZES.map((v) => chip(v, `×${v}`)).join('') + chip('max', 'Máx');
  const row = (r) => {
    const icon = iconFor ? iconFor(r.kind) : '';
    const levels = r.levels
      .map(([lv, c]) => `<button type="button" class="pe-nivel${lv >= CONFIG.maxLevel ? ' tope' : ''}" data-pe-ver="${r.kind}" data-nivel="${lv}" title="Ver en el mapa los de nivel ${lv}">Nv ${lv}<b>×${c}</b></button>`)
      .join('');
    const works = r.works ? `<span class="pe-obras">${r.works} en obras</span>` : '';
    let up;
    if (!r.upgradable) up = `<span class="pe-nada">${r.maxed === r.count ? 'Todo al máximo' : r.works ? 'En obras' : 'Nada que mejorar'}</span>`;
    else if (r.reason) up = `<span class="pe-nada">${esc(r.reason)}</span>`;
    else {
      const on = armed === r.kind && r.units > 0;
      const label = on ? 'Confirmar' : r.lot ? `Mejorar ×${r.units || r.ask}` : 'Mejorar';
      const cost = r.units ? `${formatNumber(r.total)} de oro` : `faltan ${formatNumber(Math.max(0, Math.ceil(r.next - gold)))}`;
      up = `<button type="button" class="pe-mejorar${on ? ' armado' : ''}" data-pe-mejorar="${r.kind}" data-cuantos="${r.units}"${r.units && playing ? '' : ' disabled'}>${label}<small>${cost}</small></button>`;
    }
    return `
      <li class="pe-fila">
        <span class="pe-icono">${icon ? `<img src="${icon}" alt="">` : ''}</span>
        <span class="pe-info">
          <strong>${esc(r.name)} <b>×${r.count}</b></strong>
          <span class="pe-niveles">${levels}${works}</span>
          <small>${esc(r.effect)}${r.upgradable ? ` · subir un nivel cuesta ${formatNumber(r.next)}` : ''}</small>
        </span>
        <span class="pe-acciones">
          <button type="button" class="pe-ver" data-pe-ver="${r.kind}" title="Llevar la cámara al siguiente">Ver</button>
          ${up}
        </span>
      </li>`;
  };
  if (!have.length) {
    return `<p class="pd-nota">Aún no tienes edificios. Elige uno en la barra de construir y toca tu territorio; con ×5, ×10 o ×25 levantas varios de una vez.</p>`;
  }
  return `
    <div class="pe-cab">
      <div class="pd-total"><span>Tus edificios</span><strong>${total}</strong><small>tienes ${formatNumber(gold)} de oro</small></div>
      <div class="pe-cuantos" role="group" aria-label="Cuántos mejora cada botón">${chips}</div>
    </div>
    <ul class="pe-lista">${have.map(row).join('')}</ul>
    <p class="pd-nota">«Mejorar» sube un nivel a los de nivel más bajo, cada uno a su precio (cada mejora encarece la siguiente). Toca un nivel o «Ver» para ir a ellos en el mapa.${none.length ? ` Aún no tienes: ${none.map((r) => r.name.toLowerCase()).join(', ')}.` : ''}</p>`;
}
