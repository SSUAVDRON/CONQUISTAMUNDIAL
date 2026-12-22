// Respaldo para los navegadores que no entienden color-mix() (Safari hasta
// 16.1, Chrome hasta 110, Firefox hasta 112). Con una variable dentro, una
// declaración así no se descarta al leerla sino al aplicarla, y la propiedad se
// queda en blanco: poner otra delante no sirve. Por eso va aparte, dentro de
// @supports, y solo la leen ellos. Se genera al empaquetar.

/** Índice del paréntesis que cierra el que se abre en `i`. */
function cierre(s, i) {
  for (let n = 0; i < s.length; i++) {
    if (s[i] === '(') n++;
    else if (s[i] === ')' && --n === 0) return i;
  }
  return -1;
}

/** Los trozos de `s` separados por comas que no están dentro de un paréntesis. */
function partes(s) {
  const out = [''];
  let n = 0;
  for (const c of s) {
    if (c === '(') n++;
    if (c === ')') n--;
    if (c === ',' && !n) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim());
}

/**
 * `color-mix(in srgb, A p%, B)` → A si pesa la mitad o más; si no, B. Un fondo
 * con un toque de color se queda sin él, que es mejor que un bloque macizo.
 */
function sinMezcla(valor) {
  for (let i; (i = valor.lastIndexOf('color-mix(')) >= 0; ) {
    const fin = cierre(valor, i + 'color-mix'.length);
    const [, a, b] = partes(valor.slice(i + 'color-mix('.length, fin));
    const [, color, peso] = /^([\s\S]*?)\s+([\d.]+)%$/.exec(a) || [null, a, 50];
    valor = valor.slice(0, i) + (Number(peso) >= 50 ? color : b.replace(/\s+[\d.]+%$/, '')) + valor.slice(fin + 1);
  }
  return valor;
}

/** Las reglas de `css` (sin comentarios) que usan color-mix, reescritas sin él y con su @media si lo tienen. */
function reglas(css) {
  const out = [];
  for (let i = 0; i < css.length; ) {
    const abre = css.indexOf('{', i);
    if (abre < 0) break;
    let n = 1;
    let fin = abre + 1;
    for (; fin < css.length && n; fin++) n += css[fin] === '{' ? 1 : css[fin] === '}' ? -1 : 0;
    const cabeza = css.slice(css.lastIndexOf(';', abre) >= i ? css.lastIndexOf(';', abre) + 1 : i, abre).trim();
    const cuerpo = css.slice(abre + 1, fin - 1);
    i = fin;
    if (!cuerpo.includes('color-mix(')) continue;
    if (cuerpo.includes('{')) {
      const dentro = reglas(cuerpo);
      if (dentro) out.push(`${cabeza}{${dentro}}`);
      continue;
    }
    const decl = cuerpo.split(';').filter((d) => d.includes('color-mix(')).map((d) => {
      const k = d.indexOf(':');
      return `${d.slice(0, k).trim()}:${sinMezcla(d.slice(k + 1).trim())}`;
    });
    out.push(`${cabeza}{${decl.join(';')}}`);
  }
  return out.join('\n');
}

export function respaldoColor(css) {
  const r = reglas(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  return r ? `@supports not (color: color-mix(in srgb, red, red)) {\n${r}\n}\n` : '';
}
