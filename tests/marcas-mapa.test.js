// Las marcas por casilla del dibujo (frente de combate, cola por mostrar y
// lista de repintado) van juntas en un byte: en el mundo, cada byte por casilla
// son 8 MB. Se juega una partida de verdad y lo pintado a trozos tiene que ser
// lo mismo que pintarlo todo de cero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRealMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { DEFAULT_RULES } from '../src/config.js';
import { Renderer } from '../src/render.js';

const LADO = 64; // lado de los bloques del dibujo (CHUNK en render.js)

/** Un dibujante sin lienzo: solo la capa del territorio. */
function dibujante(game) {
  const r = Object.create(Renderer.prototype);
  const { width, height, size } = game.map;
  const n = Math.ceil(width / LADO) * Math.ceil(height / LADO);
  Object.assign(r, {
    game, dpr: 1, options: { animations: true }, pixels: new Uint32Array(size), prevOwner: Uint16Array.from(game.owner), camera: { zoom: 0.001 },
    view: { x0: 0, y0: 0, x1: width * 0.6, y1: height }, _chunkDirty: new Uint8Array(n), _chunkList: [], _stale: new Uint8Array(n), _staleList: [],
    _fortCells: null, _fortList: [], _fine: new Map(), _fineEdge: new Uint8Array(n), _glow: { head: 0, t: [], o: [], k: [] }, _battleTmp: [], _wildTmp: [], _fracEarly: 0.4, _spawnStyle: false,
  });
  r._pushGlow = r._pushFlash = () => {};
  r._cw = Math.ceil(width / LADO);
  r._paintAllTerritory = () => {
    for (let i = 0; i < size; i++) r._paintTile(i);
    r._stale.fill(0);
    r._staleList.length = 0;
  };
  r._buildPalette();
  return r;
}

test('lo pintado a trozos es lo mismo que pintarlo de cero, con las marcas en un solo byte', () => {
  const { map, countries } = loadRealMap('caribe');
  const g = new Game({ map, seed: 11, rules: { ...DEFAULT_RULES } });
  g.human = g.addPlayer('Jugador', [40, 120, 255], true);
  g.addBots(14, 'dificil', countries);
  g.addColonies(30);
  g.start();
  const s = g.recommendSpawn(g.human);
  g.spawnPlayer(g.human, s && s.tile != null ? s.tile : s);
  for (let t = 0; t < 700; t++) g.tick();
  g.trackDirty = true;
  g.dirty.length = 0;
  const r = dibujante(g);
  r._paintAllTerritory();
  let conFrente = 0;
  let aMedias = 0;
  for (let t = 0; t < 260; t++) {
    g.tick();
    if (t === 130) g.dirtyOverflow = true; // (pestaña oculta: de golpe)
    r._flushDirty(t * 100);
    r._updateHot();
    if (r._runN) aMedias++;
    if (t % 20 !== 19) continue;
    // Lo que tiene que estar en rojo, contado aparte
    const rojo = new Map();
    for (const a of g.attacks) {
      if (a.done || !a.targetId || !a.inFrontier.size) continue;
      const v = a.attacker === g.human || a.targetId === g.human.id ? 2 : 1;
      for (const c of a.inFrontier) {
        if (g.owner[c] !== a.targetId) continue;
        const x = c % map.width;
        for (const [o, ok] of [[c, true], [c - 1, x > 0], [c + 1, x < map.width - 1], [c - map.width, c >= map.width], [c + map.width, c + map.width < map.size]]) if (ok && (o === c || g.owner[o] === a.attacker.id)) rojo.set(o, Math.max(v, rojo.get(o) || 0));
      }
    }
    for (let i = 0; i < map.size; i++) if ((r.hot[i] & 3) !== (rojo.get(i) || 0)) assert.fail(`turno ${t}: la casilla ${i} del frente vale ${r.hot[i] & 3} y tocaba ${rojo.get(i) || 0}`);
    conFrente += rojo.size;
    const pintado = r.pixels.slice();
    const pendientes = new Set(r._staleList);
    for (let i = 0; i < map.size; i++) {
      const c = ((((i / map.width) | 0) / LADO) | 0) * r._cw + (((i % map.width) / LADO) | 0);
      if (pendientes.has(c)) continue;
      r._paintTile(i);
      if (r.pixels[i] !== pintado[i]) assert.fail(`turno ${t}: la casilla ${i} se quedó con el color de antes`);
    }
    r.pixels.set(pintado);
  }
  assert.ok(conFrente > 200, `hubo combates (${conFrente})`);
  assert.ok(aMedias > 100, `y casillas a medio mostrar (${aMedias})`);
  const porCasilla = Object.entries(r).filter(([k, v]) => ArrayBuffer.isView(v) && v.length === map.size && !['pixels', 'prevOwner'].includes(k));
  assert.equal(porCasilla.reduce((a, [, v]) => a + v.BYTES_PER_ELEMENT, 0), 1, porCasilla.map(([k]) => k).join(', '));
});
