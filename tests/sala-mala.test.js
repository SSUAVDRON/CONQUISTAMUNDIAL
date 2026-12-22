// Lo que otro navegador anuncia o dice de sí mismo no es de fiar: una sala o un
// jugador mal formados no pueden romper la lista de salas de los demás.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_HUMANS, MAX_ONLINE_BOTS, RULES_FINGERPRINT, cleanRoomInfo, openRooms, roomStatus } from '../src/multiplayer.js';

const SIN_TEXTO = JSON.parse('{"toString":null,"valueOf":null}'); // String(esto) lanza
const anuncio = (over = {}) => ({ abierta: true, visibilidad: 'publica', code: 'abcde', nombre: 'Frente', jugadores: 2, plazas: 8, bots: 20, mapa: 'mundo', perfil: 'trinchera', victoria: 'dominacion', version: RULES_FINGERPRINT, ...over });
const lista = (...salas) => openRooms({ lobby: { peers: () => salas.map((sala, i) => ({ peer: `p${i}`, presence: { sala } })) } });

test('una sala con el nombre mal formado sale con uno de repuesto', () => {
  const [r] = lista(anuncio({ nombre: SIN_TEXTO }));
  assert.equal(r.nombre, 'Sala');
  assert.equal(cleanRoomInfo({ nombre: SIN_TEXTO }).nombre, 'Sala');
});

test('cada campo raro se queda en algo que se puede pintar, y las demás salas siguen', () => {
  const rara = Object.fromEntries(['nombre', 'jugadores', 'plazas', 'bots', 'mapa', 'perfil', 'victoria', 'clasificatoria', 'publica', 'version'].map((k) => [k, SIN_TEXTO]));
  const rs = lista(anuncio({ code: 'aaaaa' }), anuncio({ ...rara, code: 'bbbbb' }), null, 7, anuncio({ code: SIN_TEXTO }));
  assert.deepEqual(rs.map((r) => r.code), ['aaaaa', 'bbbbb']);
  for (const r of rs) {
    for (const k of ['nombre', 'mapa', 'perfil', 'victoria', 'publica']) assert.equal(typeof r[k], 'string', k);
    for (const k of ['jugadores', 'plazas', 'bots']) assert.ok(Number.isInteger(r[k]), k);
    assert.equal(typeof r.clasificatoria, 'boolean');
    assert.equal(typeof r.otraVersion, 'boolean');
  }
  assert.equal(rs[1].otraVersion, true);
});

test('las cifras de una sala no se salen de lo posible', () => {
  const [r] = lista(anuncio({ jugadores: 1e9, plazas: 1e9, bots: 1e9 }));
  assert.equal(r.plazas, MAX_HUMANS);
  assert.ok(r.jugadores <= MAX_HUMANS);
  assert.equal(r.bots, MAX_ONLINE_BOTS);
  const [s] = lista(anuncio({ jugadores: -4, plazas: -4, bots: -4 }));
  assert.deepEqual([s.jugadores, s.plazas, s.bots], [1, 2, 0]);
});

test('una sala bien formada sale tal cual', () => {
  const [r] = lista(anuncio({ publica: 'mundial-12', clasificatoria: true }));
  assert.deepEqual({ ...r }, { peer: 'p0', otraVersion: r.otraVersion, code: 'abcde', nombre: 'Frente', visibilidad: 'publica', abierta: true, jugadores: 2, plazas: 8, bots: 20, mapa: 'mundo', perfil: 'trinchera', victoria: 'dominacion', clasificatoria: true, publica: 'mundial-12' });
});

test('un jugador con el nombre o el título mal formados no rompe la sala', () => {
  const st = roomStatus([{ peer: 'h', presence: { anfitrion: true, rev: 1, jugador: { name: SIN_TEXTO, title: SIN_TEXTO } } }], { myPeer: 'yo' });
  assert.equal(st.players[0].name, 'Jugador');
  assert.equal(st.players[0].title, '');
});
