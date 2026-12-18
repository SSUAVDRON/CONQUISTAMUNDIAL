// Miniaturas en coordenadas de taller. Solo se trazan al llenar la caché.
// Un tejado, una torre o una chimenea extra distinguen las tres siluetas.
export function drawTown(g, kind, x, y, size, level, color, mine = false) {
  if (!['city', 'factory', 'port', 'fort', 'capital'].includes(kind)) return false;
  const tier = Math.min(3, Math.max(1, level || 1));
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.lineJoin = 'round';
  const ink = '#18243a';
  function face(fill, points, width = 3) {
    g.beginPath();
    g.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (width) {
      g.strokeStyle = ink;
      g.lineWidth = width;
      g.stroke();
    }
  }
  function block(x, base, w, h, light = '#ffe4ae', dark = '#a37861') {
    const l = x - w / 2, r = l + w, y = base - h;
    face(light, [l,y, r,y, r,base, l,base]);
    face(dark, [x+w*.15,y, r,y, r,base, x+w*.15,base], 0);
    g.fillStyle = ink;
    g.fillRect(x - w*.29, base - h*.61, w*.19, h*.61);
  }
  function house(x, base, w, h, roof = '#db5937') {
    block(x, base, w, h);
    const y = base - h, r = w * .62;
    face(roof, [x-r,y, x,y-w*.5, x+r,y]);
    face('#fff3bc', [x-r,y, x,y-w*.5, x-r*.34,y-2], 0);
    face('rgba(26,31,56,.35)', [x,y-w*.5, x+r,y, x+w*.1,y], 0);
  }
  function flag(x, y) {
    g.fillStyle = ink;
    g.fillRect(x - 2, y, 4, 23);
    face(color, [x,y, x+24,y+1, x+18,y+8, x+24,y+15, x,y+14], 2.8);
    g.fillStyle = '#ffdf74';
    g.fillRect(x-2, y-3, 5, 5);
  }
  if (kind === 'capital') {
    // Las casas del arrabal quedan detrás del castillo principal.
    for (let i = 0; i < tier; i++) {
      const dx = 42 + i * 7;
      house(-dx, 30+i*3, 25, 32-i*5, color);
      house(dx, 29+i*3, 24, 26-i*4, color);
    }
    flag(-43, -45);
  } else {
    face(color, [-53,20, -32,7, 37,7, 53,24, 28,46, -26,46], 6);
    face(kind === 'port' ? '#38b8cf' : '#cda975', [-49,20, -28,5, 36,5, 49,21, 26,37, -26,37], 2);
    if (mine) {
      g.strokeStyle = '#fff9d8';
      g.lineWidth = 3;
      g.stroke();
    }
    if (kind === 'city') {
      if (tier > 1) house(-27, 16, 29, 34, color);
      if (tier > 2) house(27, 12, 27, 42, '#397ca1');
      house(1, 21, 38, tier*8+27, '#3881a8');
      house(-21, 32, 34, 24);
      house(19, 34, 34, 30);
      if (tier > 1) flag(1, -35-tier*8);
    } else if (kind === 'factory') {
      for (let i = 0; i < tier; i++) {
        const a = 19 - i * 19;
        block(a, 2, 15, 54-i*7, '#cd6041', '#873830');
        g.fillStyle = '#fff0d6';
        g.fillRect(a-7, -44+i*7, 14, 8);
      }
      block(0, 29, 76, 33, '#dc9967', '#8e5444');
      for (let j = -36; j < 36; j += 24) {
        face('#78a6b8', [j-3,-4,j+21,-21,j+21,-4]);
        g.fillStyle = '#ffe698';
        g.fillRect(j+5, 4, 13, 9);
      }
    } else if (kind === 'port') {
      face('#714831', [-44,8, 41,8, 41,16, -44,16]);
      block(-20, 12, 21, 36+tier*6, '#fff5dd', '#a8bbce');
      g.fillStyle = '#e05131';
      g.fillRect(-30, -15, 20, 10);
      house(-20, -21-tier*6, 27, 11);
      face('#fdf4d4', [14,-31, 14,3, 41,3]);
      if (tier > 1) face(color, [10,-22, 10,3, -4,3]);
      face('#7c422c', [-7,6, 45,6, 33,21, 3,21]);
      if (tier > 2) flag(14,-48);
      g.fillStyle = '#c9fbff';
      g.fillRect(-34, 25, 29, 4);
      g.fillRect(6, 29, 23, 3);
    } else {
      block(0, 28, 73, 36, '#b8c0ce', '#758399');
      for (const a of [-28, 28, 0]) {
        const top = a ? -17-tier*4 : -27-tier*6;
        if (!a && tier === 1) continue;
        block(a, a ? 27 : 32, 26, (a ? 27 : 32)-top, '#e1d8be', '#7b8292');
        face('#f5e5c4', [a-15,top+6,a-15,top-6,a-7,top-6,a-7,top,a+6,top,a+6,top-6,a+15,top-6,a+15,top+6]);
      }
      flag(0, tier === 1 ? -36 : -56);
    }
  }
  g.restore();
  return true;
}
