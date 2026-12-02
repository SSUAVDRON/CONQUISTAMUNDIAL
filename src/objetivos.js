// Objetivos de la partida (A6): una tarjeta «Siguiente: …» que guía sin
// pausar nada. Solo lee el estado de la partida (no toca la simulación, así
// que vale igual en línea): cada objetivo sabe si está cumplido y, si tiene
// sentido, cuánto le falta (0-1). El orden normal sirve para cualquier
// partida; la primera partida guiada usa cinco fijos (GUIDED_ORDER). El
// ayuntamiento ya no es un objetivo: se funda solo al empezar (doc-2.10).
import { CONFIG } from './config.js';
import { placement } from './resumen.js';

const share = (g, h) => h.tiles / Math.max(1, g.map.landCount);
const capLevel = (h) => (h.capital ? h.capital.up || 0 : 0);
const hasBuilt = (g, h, kind) => g.buildings.some((b) => b.owner === h.id && b.kind === kind);
const place = (g, h) => placement(g, h).place;
const pct = (x) => `${String(Math.round(x * 1000) / 10).replace('.', ',')} %`;

/** Cada objetivo: texto, una pista corta y `done` o `progress` (0-1; cumplido al llegar a 1). */
export const OBJECTIVES = {
  ayto: {
    text: 'Funda tu ayuntamiento',
    hint: 'Botón «Fundar ayuntamiento» y toca dentro de tu territorio, lejos de la frontera',
    done: (g, h) => !!h.capital || !g.rules.capitals,
  },
  crecer: {
    text: 'Llega al 1 % del mundo',
    hint: 'Toca la tierra libre junto a tu frontera para expandirte',
    progress: (g, h) => share(g, h) / 0.01,
  },
  colonia: {
    text: 'Conquista una colonia',
    hint: 'Las colonias (tonos de tierra y piedra) se toman fácil y dan oro: toca una vecina',
    done: (g, h) => (h.stats.colonies || 0) >= 1,
  },
  ciudad: {
    text: 'Construye una ciudad',
    hint: 'Más población y tropas: elige la ciudad en Economía y toca tu territorio',
    done: (g, h) => hasBuilt(g, h, 'city'),
  },
  nivel: {
    text: 'Sube el ayuntamiento al nivel 2',
    hint: 'Botón «Mejorar» del ayuntamiento: más tropas y más edificios',
    progress: (g, h) => capLevel(h) / 2,
  },
  top10: {
    text: 'Entra en el top 10',
    hint: 'Sigue creciendo: la clasificación va por territorio',
    done: (g, h) => place(g, h) <= 10,
  },
  nacion: {
    text: 'Elimina una nación',
    hint: 'Ataca a un vecino más débil hasta quitarle la última casilla (te quedas su oro)',
    done: (g, h) => (h.stats.nations || 0) >= 1,
  },
  diez: {
    text: 'Llega al 10 % del mundo',
    hint: 'Las guerras contra naciones débiles hacen crecer más deprisa',
    progress: (g, h) => share(g, h) / 0.1,
  },
  podio: {
    text: 'Entra en el top 3',
    hint: 'Los bots se unen contra el líder: no te quedes sin tropas en casa',
    done: (g, h) => place(g, h) <= 3,
  },
  victoria: {
    text: (g) => `Llega al ${Math.round(g.rules.winShare * 100)} % y aguántalo ${Math.round(CONFIG.dominionHoldTicks / 10)} s`,
    hint: 'Al llegar empieza tu cuenta atrás: todos irán a por ti',
    progress: (g, h) => share(g, h) / g.rules.winShare,
  },
};

/** Orden en cualquier partida (los ya cumplidos se tachan solos al llegarles el turno). */
export const NORMAL_ORDER = ['crecer', 'colonia', 'ciudad', 'nivel', 'top10', 'nacion', 'diez', 'podio', 'victoria'];
/** La primera partida guiada: cinco pasos fijos. */
export const GUIDED_ORDER = ['crecer', 'colonia', 'ciudad', 'nacion', 'victoria'];

/** ¿Está cumplido el objetivo `id`? */
export function objectiveDone(id, g, h) {
  const o = OBJECTIVES[id];
  if (!o) return true;
  return o.done ? !!o.done(g, h) : o.progress(g, h) >= 1;
}

/** Texto del objetivo (algunos dependen de las reglas). */
export function objectiveText(id, g) {
  const t = OBJECTIVES[id]?.text;
  return typeof t === 'function' ? t(g) : t || '';
}

/** Avance (0-1) del objetivo, o null si es de sí o no. */
export function objectiveProgress(id, g, h) {
  const o = OBJECTIVES[id];
  if (!o || !o.progress) return null;
  return Math.max(0, Math.min(1, o.progress(g, h)));
}

/** Detalle del avance para la tarjeta («0,4 % de 1 %»). */
export function objectiveDetail(id, g, h) {
  if (id === 'crecer') return `${pct(share(g, h))} de 1 %`;
  if (id === 'diez') return `${pct(share(g, h))} de 10 %`;
  if (id === 'victoria') return `${pct(share(g, h))} de ${Math.round(g.rules.winShare * 100)} %`;
  if (id === 'nivel') return `nivel ${capLevel(h)} de 2`;
  if (id === 'top10' || id === 'podio') return `vas ${place(g, h)}.º`;
  return '';
}

/**
 * Lleva la cuenta de una lista de objetivos: `update` salta los que ya se
 * cumplen y devuelve el actual (o null al acabar) y los que se acaban de
 * cumplir en esta llamada.
 */
export class ObjectiveTracker {
  constructor(order = NORMAL_ORDER) {
    this.order = order;
    this.index = 0;
  }

  update(g, h) {
    const justDone = [];
    while (this.index < this.order.length && objectiveDone(this.order[this.index], g, h)) justDone.push(this.order[this.index++]);
    return { current: this.order[this.index] || null, justDone, index: this.index, total: this.order.length };
  }
}
