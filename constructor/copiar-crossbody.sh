#!/bin/sh
# Trae el motor del Urban Crossbody desde kyn-catalogo (la fuente; no editar aquí).
# Uso: sh copiar-crossbody.sh /ruta/a/kyn-catalogo
set -e
K=$(cd "$1" && pwd)
cd "$(dirname "$0")"
sed "s#'../data/crossbody-vueltas.json'#'./crossbody-vueltas.json'#" "$K/src/lib/crossbody3d.ts" > src/crossbody3d.ts
cp "$K/src/data/crossbody-vueltas.json" src/crossbody-vueltas.json
