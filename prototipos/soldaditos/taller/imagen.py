# terreno.rgba → img/terreno.webp (el color, con pérdida; la transparencia, exacta)
import sys
from PIL import Image
crudo, destino, ancho, alto = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im = Image.frombytes('RGBA', (ancho, alto), open(crudo, 'rb').read())
im.save(destino, quality=88, alpha_quality=100, method=6, exact=True)
print(im.size)
