// Los momentos grandes de una partida: conquistar una nación, tomar una
// capital, la primera conquista y ponerse en cabeza. Cada uno sale en una tira
// dorada (UI._tira); lo demás va a los avisos de siempre.
import { formatNumber } from './format.js';
import { frase } from './idioma.js';

const oro = (n) => (n > 0 ? frase('momento.oro', { oro: formatNumber(n) }) : '');

/**
 * El momento que cuenta un aviso de la partida, o null si no es de los
 * grandes. `colonias`: las que llevas (solo la primera se celebra).
 */
export function momentoDe(evt, { colonias = 0 } = {}) {
  const { momento: tipo, nombre = '', botin = 0 } = evt;
  const datos = { nombre };
  if (tipo === 'nacion') return { tipo, nombre, botin, veces: 1, icono: '🏆', titulo: frase('momento.nacion', datos), linea: oro(botin) };
  if (tipo === 'capital') return { tipo, nombre, botin, icono: '🏰', titulo: frase('momento.capital', datos), linea: oro(botin) };
  if (tipo === 'colonia' && colonias === 1) return { tipo, icono: '🚩', titulo: frase('momento.primera'), linea: oro(botin) };
  if (tipo === 'lider') return { tipo, icono: '👑', titulo: frase('momento.lider'), linea: frase('momento.liderLinea') };
  return null;
}

/**
 * Dos momentos seguidos que se cuentan como uno: varias naciones, o la
 * capital de una nación y la nación entera. null: cada uno en su tira.
 */
export function juntaMomentos(a, b) {
  if (b.tipo !== 'nacion') return null;
  const botin = (a.botin || 0) + b.botin;
  if (a.tipo === 'capital' && a.nombre === b.nombre) return { ...b, botin, linea: oro(botin) };
  if (a.tipo !== 'nacion') return null;
  const veces = a.veces + b.veces;
  return { ...b, botin, veces, titulo: frase('momento.naciones', { n: veces }), linea: oro(botin) };
}
