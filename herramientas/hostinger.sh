#!/usr/bin/env bash
# Publica la web del juego en Hostinger, que despliega la rama main en la raíz
# de la web. El juego va empaquetado (index.html con su JavaScript y su CSS
# dentro; cada mapa en su mapas-<id>-<huella>.json y su miniatura en
# mini-<id>-<huella>.png, que se guardan en caché para siempre)
# dentro del propio repositorio, en dos pasos:
#
#   bash herramientas/hostinger.sh prueba       → carpeta prueba/  (…/prueba/)
#        con su propia copia de api/ y su propia base de datos: se valida ahí
#   bash herramientas/hostinger.sh produccion   → carpeta web/  (la raíz)
#        copia EXACTAMENTE lo ya validado en prueba/; el .htaccess de la raíz
#        sirve web/index.html en «/». Después: purgar la caché de la CDN en hPanel
#
#   MENSAJE="texto" bash herramientas/hostinger.sh prueba
#
# Cada paso hace un commit en la rama actual y lo sube a esa rama y a main.
# Un solo archivo no puede mezclar versiones (con módulos sueltos, la caché
# podía servir parte del JavaScript antiguo con el HTML nuevo) y carga mucho
# antes que los ~90 módulos de desarrollo.
set -euo pipefail
cd "$(dirname "$0")/.."
DESTINO=${1:-}
case "$DESTINO" in
  prueba | produccion) ;;
  *)
    echo "Uso: bash herramientas/hostinger.sh prueba|produccion" >&2
    exit 1
    ;;
esac
RAMA=$(git rev-parse --abbrev-ref HEAD)
if [ -n "$(git status --porcelain --untracked-files=no)" ] && [ "${FORZAR:-}" != 1 ]; then
  echo "Hay cambios sin guardar: haz commit antes de publicar (o FORZAR=1)." >&2
  exit 1
fi

if [ "$DESTINO" = prueba ]; then
  npm run empaquetar >/dev/null
  mkdir -p prueba
  rm -f prueba/index.html prueba/mapas-*.json prueba/mini-*.png prueba/icono-*.png prueba/sw.js prueba/manifest.webmanifest
  cp dist/web/index.html dist/web/mapas-*.json dist/web/mini-*.png dist/web/icono-*.png dist/web/sw.js dist/web/manifest.webmanifest prueba/
  # API en PHP (rangos, cuentas, progreso…): en prueba/api/ crea su propia base
  # de datos (trinchera-rangos-prueba.sqlite, ver api/comun.php)
  rm -rf prueba/api
  mkdir -p prueba/api
  cp api/*.php api/*.json api/.htaccess prueba/api/
  CARPETA=prueba
else
  if [ ! -f prueba/index.html ]; then
    echo "No hay nada en prueba/: publica antes en prueba." >&2
    exit 1
  fi
  mkdir -p web
  rm -f web/index.html web/mapas-*.json web/mini-*.png web/icono-*.png web/sw.js web/manifest.webmanifest
  cp prueba/index.html prueba/mapas-*.json prueba/mini-*.png prueba/icono-*.png prueba/sw.js prueba/manifest.webmanifest web/
  CARPETA=web
fi

# Comprobación: están todos los mapas, miniaturas e iconos que pide index.html
for f in $(grep -oE '(mapas-[a-z0-9-]*\.json|(mini|icono)-[a-z0-9-]*\.png)' "$CARPETA/index.html" | sort -u); do
  if [ ! -f "$CARPETA/$f" ]; then
    echo "Falta $CARPETA/$f, que pide index.html." >&2
    exit 1
  fi
done
# (y la web instalable: el trabajador de servicio y el manifiesto)
for f in sw.js manifest.webmanifest; do
  if [ ! -f "$CARPETA/$f" ]; then
    echo "Falta $CARPETA/$f." >&2
    exit 1
  fi
done
BUILD=$(grep -o -m1 '<meta name="trinchera-build" content="[^"]*"' "$CARPETA/index.html" | head -1 | sed 's/.*content="//; s/"$//')

git add -A "$CARPETA"
if git diff --cached --quiet; then
  echo "$CARPETA/ ya tiene la compilación $BUILD."
else
  git commit -q -m "${MENSAJE:-Web ($DESTINO): compilación $BUILD}"
fi
# Sube la rama actual y main (Hostinger despliega main). Reintenta si falla la red
for intento in 1 2 3 4; do
  if git push -q -u origin "$RAMA" && { [ "$RAMA" = main ] || git push -q origin "$RAMA:main"; }; then
    echo "Publicado en $CARPETA/ (rama $RAMA y main): compilación $BUILD."
    exit 0
  fi
  sleep $((2 ** intento))
done
echo "No se pudo subir a GitHub." >&2
exit 1
