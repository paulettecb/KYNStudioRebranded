#!/bin/sh
# Trae la escena del paseo desde kyn-catalogo (la fuente; no editar aquí).
# Uso: sh copiar-paseo.sh /ruta/a/kyn-catalogo
set -e
K=$(cd "$1" && pwd)
cd "$(dirname "$0")"
mkdir -p src/paseo
for f in crossbody3d pegar correa3d collar3d tornillo; do cp "$K/src/lib/$f.ts" src/paseo/; done
sed -i "s#'../data/crossbody-#'./crossbody-#" src/paseo/crossbody3d.ts
cp "$K"/src/data/crossbody-vueltas*.json src/paseo/
M="$K/public/models"
for f in personaje-mono kenna letras-kenai hebilla ojillos argolla-cuadrada tornillo-macho tornillo-hembra; do
  cp "$M/$f.glb" "../assets/kyn3d-paseo-$f.glb"
done
cp "$M/parque-ancho.webp" ../assets/kyn3d-paseo-parque-ancho.webp
cp "$M/parque-alto.webp" ../assets/kyn3d-paseo-parque-alto.webp
