// Quita de una hoja de estilos lo que solo sirve para leerla (comentarios,
// sangrías y espacios que sobran), sin tocar textos ni direcciones. No cambia
// de orden ni junta reglas: lo que ve el navegador es lo mismo.

/** Dónde acaba el texto entre comillas que empieza en `i` (incluidas). */
function finTexto(css, i) {
  const q = css[i];
  let j = i + 1;
  while (j < css.length && css[j] !== q) j += css[j] === '\\' ? 2 : 1;
  return Math.min(css.length, j + 1);
}

export function compactaCss(css) {
  const out = [];
  let previo = ''; // último carácter escrito
  let espacio = false; // hay un espacio pendiente de decidir
  const escribe = (s) => {
    const c = s[0];
    if (espacio) {
      const sobra = !previo || '{};,'.includes(previo) || '{},'.includes(c) || (previo === ':' && c !== ';' && c !== '}') || (c === ';' && previo !== ':');
      // (tras «:», un valor vacío conserva su espacio: «--x: ;»)
      if ((c === '}' || c === ';') && previo === ':') out.push(' ');
      else if (!sobra) out.push(' ');
      espacio = false;
    }
    // El último «;» de un bloque no hace falta
    if (c === '}' && out[out.length - 1] === ';') out.pop();
    out.push(s);
    previo = s[s.length - 1];
  };
  for (let i = 0; i < css.length; ) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const j = css.indexOf('*/', i + 2);
      i = j < 0 ? css.length : j + 2;
    } else if (/\s/.test(c)) {
      espacio = true;
      i++;
    } else if (c === '"' || c === "'") {
      const j = finTexto(css, i);
      escribe(css.slice(i, j));
      i = j;
    } else if ((c === 'u' || c === 'U') && /^url\(/i.test(css.slice(i, i + 4))) {
      // La dirección, tal cual hasta su paréntesis (con o sin comillas)
      let j = i + 4;
      while (j < css.length && /\s/.test(css[j])) j++;
      if (css[j] === '"' || css[j] === "'") j = finTexto(css, j);
      j = css.indexOf(')', j);
      j = j < 0 ? css.length : j + 1;
      escribe(css.slice(i, j));
      i = j;
    } else {
      escribe(c);
      i++;
    }
  }
  return out.join('');
}
