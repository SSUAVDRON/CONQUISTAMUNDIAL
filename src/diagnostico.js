// Diagnóstico local (auditoría técnica): con ?diag=1 en la dirección, la
// partida registra por turno y por evento lo necesario para comparar reglas
// (reserva, techo, regeneración, oro, frentes, envíos, bajas y reembolsos).
// Todo en unidades internas; al exportar se añaden las visibles (÷ 10).
// Exportar: __trinchera.diag.exportar() o Ctrl+Mayús+D (descarga un JSON).
// Sin ?diag=1, game.trace es null y el motor no hace nada de esto.
import { TROOP_SCALE } from './format.js';

/** Máximo de registros guardados (unos 25 min de partida a 10 turnos/s con un frente). */
const MAX_EVENTS = 40000;
/** Campos con tropas internas: al exportar se añade su cifra visible (`campo_vis`). */
const TROOP_FIELDS = ['reserva', 'techo', 'trabajadores', 'regeneracion', 'enviadas', 'bajas', 'restantes', 'reembolso'];

/**
 * Lo ingresado por un jugador hasta ahora: el oro pasivo (base, impuesto del
 * territorio, trabajadores y bonos) y el de eventos (comercio, pesca,
 * conquistas, botín y regalos). Entre los dos suman todo `p.income`.
 */
function incomeOf(p) {
  const i = p.income;
  return { pasivo: i.base + i.tax + i.workers + i.bonus, eventos: i.trade + i.fishing + i.conquest + i.loot + i.gifts };
}

export class Diagnostico {
  /** `info`: { build, mechVersion, ruleset } de esta versión del juego. */
  constructor(game, info = {}) {
    this.game = game;
    this.events = [];
    this.dropped = 0;
    /** Jugadores que se registran turno a turno (por defecto, el humano local). */
    this.players = new Set(game.human ? [game.human.id] : []);
    /** Lo ingresado por cada jugador hasta el turno anterior: { pasivo, eventos }. */
    this.lastIncome = new Map();
    for (const id of this.players) if (game.players[id]) this.lastIncome.set(id, incomeOf(game.players[id]));
    this.header = { ...info, seed: game.seed, rules: game.rules, perfil: game.profile.id, mapa: game.map.width + '×' + game.map.height, inicio: new Date().toISOString() };
    game.trace = this;
  }

  push(e) {
    if (this.events.length < MAX_EVENTS) this.events.push(e);
    else this.dropped++;
  }

  /** Lo llama el motor al final de cada turno de juego. */
  onTick(game) {
    for (const id of this.players) {
      const p = game.players[id];
      if (!p || !p.alive) continue;
      // Lo que el motor le ha ingresado de verdad en este turno, por diferencia
      // con el anterior: así la suma de los turnos cuadra con `p.income`. (Un
      // jugador añadido después no tiene turno anterior: su primer registro
      // lleva el oro pasivo calculado y ningún evento.)
      const now = incomeOf(p);
      const before = this.lastIncome.get(id);
      this.lastIncome.set(id, now);
      this.push({
        t: 'turno',
        tick: game.ticks,
        jugador: id,
        casillas: p.tiles,
        reserva: p.troops,
        techo: p.maxTroops(),
        trabajadores: p.workers,
        regeneracion: p.growthPerTick(),
        oroPasivo: before ? now.pasivo - before.pasivo : p.goldPerTick(),
        oroEvento: before ? now.eventos - before.eventos : 0,
        oro: p.gold,
      });
    }
  }

  /** ¿Se registra este jugador? */
  wants(p) {
    return p && this.players.has(p.id);
  }

  exportar(descargar = true) {
    const events = this.events.map((e) => {
      const o = { ...e };
      for (const k of TROOP_FIELDS) if (typeof o[k] === 'number') o[`${k}_vis`] = Math.round((o[k] / TROOP_SCALE) * 10) / 10;
      return o;
    });
    const data = { ...this.header, fin: new Date().toISOString(), turnos: this.game.ticks, descartados: this.dropped, eventos: events };
    if (descargar && typeof document !== 'undefined') {
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `trinchera-diag-${this.header.perfil}-${this.game.seed}-t${this.game.ticks}.json`;
      document.body.append(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 1000);
    }
    return data;
  }
}
