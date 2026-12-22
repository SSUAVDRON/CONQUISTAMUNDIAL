// Partidas para probar la foto (partida-guardada.js).
import { BotBrain } from '../src/bot.js';
import { DEFAULT_RULES } from '../src/config.js';
import { Game } from '../src/game.js';
import { fotografia } from '../src/partida-guardada.js';

/** Una partida con su jugador llevado por la IA (así hace de todo: atacar, construir, pactar…). */
export function partida(map, countries, { seed = 7, bots = 14, colonias = 30, reglas = {} } = {}) {
  const game = new Game({ map, seed, rules: { ...DEFAULT_RULES, ...reglas } });
  const yo = game.addPlayer('Ana', [200, 60, 40], true);
  yo.skins = { muralla: 'x' };
  yo.level = 12;
  game.human = yo;
  game.addBots(bots, 'dificil', countries);
  game.addColonies(colonias);
  game.start();
  const cerebro = new BotBrain(game, yo, 'dificil');
  game.brains.set(yo.id, cerebro);
  game.bots.push(cerebro); // (sin esto no piensa: se queda quieto toda la partida)
  return game;
}
export const avanza = (game, n) => {
  for (let i = 0; i < n; i++) game.tick();
};
/** Como la deja IndexedDB: copiada, y sin las clases. */
export const guardada = (game) => structuredClone(fotografia(game));
