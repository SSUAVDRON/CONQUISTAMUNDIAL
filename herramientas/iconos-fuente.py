#!/usr/bin/env python3
"""Hace fuentes/iconos.woff2: los iconos de la interfaz, como una letra más.

Los textos del juego llevan símbolos (la moneda, el castillo, las espadas…).
Con los emojis de cada aparato salían distintos en cada móvil y desentonaban
con lo demás. Con esta letra, los mismos caracteres se ven con un solo estilo.

    pip install fonttools brotli
    npm pack @iconify-json/game-icons      (y se descomprime)
    python3 herramientas/iconos-fuente.py <carpeta>/package/icons.json

Escribe la letra y actualiza el `unicode-range` de css/estilo.css. Un emoji
nuevo en la interfaz se añade aquí (tests/iconos-fuente.test.js lo vigila).
Los dibujos son de game-icons.net (CC BY 3.0); la moneda es nuestra.
"""
import json
import math
import re
import sys
from pathlib import Path

from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont

RAIZ = Path(__file__).resolve().parent.parent
EM = 1000
LADO = 1010       # el dibujo ocupa un poco más que la letra (como un emoji)
BASE = -150       # y baja por debajo de la línea
AVANCE = 1090

# Colores fijos (los demás toman el color del texto)
COLORES = {'oro': '#ffcf4d', 'fuego': '#ff9d4a', 'rojo': '#ff8a73', 'verde': '#8fe3b0', 'azul': '#9fd0ff', 'canto': '#6b3f06', 'sello': '#a9670f'}

ICONOS = {
    '🏰': 'tower-flag', '⚔': 'crossed-swords', '🎯': 'archery-target', '🤝': ('shaking-hands', 'verde'), '🔥': ('fire', 'fuego'),
    '🛡': ('checked-shield', 'azul'), '🏆': ('trophy', 'oro'), '💰': ('swap-bag', 'oro'), '🕊': ('peace-dove', 'verde'), '🏅': ('sport-medal', 'oro'),
    '⭐': ('round-star', 'oro'), '📜': 'scroll-unfurled', '🔒': 'padlock', '🔓': 'padlock-open', '🚀': ('rocket', 'fuego'), '🏳': 'flying-flag',
    '🏴': 'black-flag', '🚩': 'flying-flag', '⚑': 'flying-flag', '⚠': ('hazard-sign', 'oro'), '⚓': ('anchor', 'azul'), '💥': ('mine-explosion', 'fuego'),
    '🌐': 'wireframe-globe', '🌍': 'earth-africa-europe', '💔': ('broken-heart', 'rojo'), '🎁': ('present', 'oro'), '🆘': ('ringing-bell', 'rojo'),
    '🏁': 'checkered-flag', '📅': 'calendar', '🗓': 'calendar', '🗺': 'treasure-map', '⏳': 'hourglass', '⏱': 'stopwatch', '📈': 'progression',
    '📊': 'chart', '🎖': ('star-medal', 'oro'), '🧭': 'compass', '🗡': 'plain-dagger', '🚢': ('battleship', 'azul'), '⛵': ('sailboat', 'azul'),
    '⚡': ('power-lightning', 'oro'), '🏗': 'crane', '💀': 'death-skull', '☠': 'skull-crossed-bones', '👑': ('queen-crown', 'oro'), '🏭': 'factory',
    '💡': ('light-bulb', 'oro'), '🔬': 'microscope', '🏦': 'bank', '🧱': 'brick-wall', '🏙': 'modern-city', '🌆': 'modern-city', '👥': 'three-friends',
    '💎': ('cut-diamond', 'azul'), '💠': ('cut-diamond', 'azul'), '🥇': ('laurel-crown', 'oro'), '🥈': 'laurel-crown', '🥉': 'laurels', '🔟': 'laurels',
    '🏛': 'greek-temple', '⚙': 'cog', '☁': 'cloud-ring', '🔎': 'magnifying-glass', '📡': 'radar-dish', '📖': 'open-book', '🎲': 'perspective-dice-six-faces-random',
    '🌱': ('sprout', 'verde'), '🎓': 'graduate-cap', '🫱': 'hand', '🏃': 'run', '🌪': 'tornado', '🏵': 'star-medal', '🛍': 'shopping-bag',
    '⛰': 'mountains', '🔗': 'linked-rings', '🤖': 'vintage-robot', '🌾': 'wheat', '📲': 'smartphone', '🔄': 'cycle', '💣': 'unlit-bomb',
    '💬': 'talk', '🖌': 'paint-brush', '🎚': 'settings-knobs', '🎮': 'gamepad', 'ℹ': 'info', '🔊': 'speaker', '🔨': 'flat-hammer', '🔔': 'ringing-bell', '⌨': 'keyboard', '🪦': 'tombstone',
}
VS16 = 0xFE0F


def dibuja(trazos, escala, dx=0.0, dy=0.0):
    """Un glifo a partir de trazos SVG de 512 × 512 (y hacia abajo)."""
    pen = TTGlyphPen(None)
    t = TransformPen(Cu2QuPen(pen, max_err=1.2), (escala, 0, 0, -escala, dx, dy))
    for d in trazos:
        parse_path(d, t)
    return pen.glyph()


def circulo(r):
    n = 0.5522847 * r
    c = 256
    return f'M{c} {c - r}C{c + n} {c - r} {c + r} {c - n} {c + r} {c}C{c + r} {c + n} {c + n} {c + r} {c} {c + r}C{c - n} {c + r} {c - r} {c + n} {c - r} {c}C{c - r} {c - n} {c - n} {c - r} {c} {c - r}Z'


def estrella(r, r2):
    p = [(256 + (r if i % 2 == 0 else r2) * math.sin(math.pi * i / 5), 262 - (r if i % 2 == 0 else r2) * math.cos(math.pi * i / 5)) for i in range(10)]
    return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in p) + 'Z'


def main():
    datos = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))['icons']
    e = LADO / 512
    dx = (AVANCE - LADO) / 2
    dy = BASE + LADO
    glifos = {'.notdef': TTGlyphPen(None).glyph(), 'vs16': TTGlyphPen(None).glyph()}
    cmap = {VS16: 'vs16'}
    capas = {}
    orden = list(COLORES)
    for ch, que in ICONOS.items():
        nombre, color = que if isinstance(que, tuple) else (que, None)
        g = 'g_' + nombre.replace('-', '_')
        if g not in glifos:
            glifos[g] = dibuja(re.findall(r' d="([^"]+)"', datos[nombre]['body']), e, dx, dy)
        if color:
            c = f'{g}_{color}'
            glifos[c] = glifos[g]
            capas[c] = [(g, orden.index(color))]
            g = c
        cmap[ord(ch)] = g
    # La moneda: canto oscuro, disco de oro y una estrella
    for n, d in (('m_canto', circulo(232)), ('m_disco', circulo(196)), ('m_sello', estrella(118, 52))):
        glifos[n] = dibuja([d], e, dx, dy)
    glifos['moneda'] = glifos['m_canto']
    capas['moneda'] = [('m_canto', orden.index('canto')), ('m_disco', orden.index('oro')), ('m_sello', orden.index('sello'))]
    cmap[ord('🪙')] = 'moneda'

    nombres = list(glifos)
    fb = FontBuilder(EM, isTTF=True)
    fb.setupGlyphOrder(nombres)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glifos)
    metr = {}
    for n in nombres:
        g = fb.font['glyf'][n]
        metr[n] = (0 if n == 'vs16' else AVANCE, getattr(g, 'xMin', 0) or 0)
    fb.setupHorizontalMetrics(metr)
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, sTypoLineGap=0, usWinAscent=870, usWinDescent=200)
    fb.setupNameTable({'familyName': 'Trinchera Iconos', 'styleName': 'Regular'})
    fb.setupPost(keepGlyphNames=False)
    rgb = [tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)) + (1.0,) for h in COLORES.values()]
    fb.font['CPAL'] = buildCPAL([rgb])
    fb.font['COLR'] = buildCOLR(capas, version=0)
    sal = RAIZ / 'fuentes' / 'iconos.woff2'
    fb.font.flavor = 'woff2'
    fb.save(sal)

    # unicode-range del CSS: justo lo que trae
    cods = sorted(TTFont(sal).getBestCmap())
    tramos = []
    for c in cods:
        if tramos and c == tramos[-1][1] + 1:
            tramos[-1][1] = c
        else:
            tramos.append([c, c])
    rango = ', '.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in tramos)
    css = RAIZ / 'css' / 'estilo.css'
    s = css.read_text(encoding='utf-8')
    s, n = re.subn(r"(font-family: 'Trinchera Iconos';[^}]*unicode-range: )[^;]*;", lambda m: m[1] + rango + ';', s, count=1)
    print(f'{sal.name}: {sal.stat().st_size / 1024:.1f} KB, {len(cods) - 1} caracteres' + ('' if n else '; falta el @font-face en css/estilo.css'))


    css.write_text(s, encoding='utf-8')


main()
