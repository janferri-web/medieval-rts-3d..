#!/usr/bin/env bash
# Refaz o escrivao, o arbitro e as 12 figuras da plateia com as pecas do elenco e
# poe tudo no jogo. Uso, na raiz: PY=python3 tools/torneio/gente.sh [pasta com o que ja foi montado]
# Python com numpy, scipy, pillow e bpy.
set -euo pipefail
PY="${PY:-python3}"
W="${1:-}"
OUT=assets/characters/enemies
P=assets/torneio/plateia
MAP=assets/characters/samurai/bone_map_mixamo.tres
if [ -z "$W" ]; then
  W="$(mktemp -d)"
  printf "%s\n" "torneio_escrivao torneio_arbitro" "artesa carregador mercadora" "pescador guarda camponesa" "moleiro viuva ferreiro" "menina monge taverneiro" \
    | xargs -P4 -I{} sh -c "$PY tools/torneio/gente.py $W {}"
fi
mkdir -p "$P"
for b in torneio_escrivao torneio_arbitro; do mkdir -p "$OUT/$b"; cp "$W/$b.glb" "$OUT/$b/"; done
"$PY" tools/torneio/plateia.py "$W" "$P"
godot --headless --import >/dev/null 2>&1 || true
for b in torneio_escrivao torneio_arbitro; do
  sed -i 's/^compress\/mode=0/compress\/mode=2/; s/^mipmaps\/generate=false/mipmaps\/generate=true/' "$OUT/$b"/*.jpg.import "$OUT/$b"/*.png.import
  sed -i 's/^compress\/normal_map=0/compress\/normal_map=1/' "$OUT/$b"/*relevo*.import
  python3 tools/anim_baker/patch_import.py "$OUT/$b/$b.glb" "$MAP"
done
sed -i 's/^compress\/mode=0/compress\/mode=2/; s/^mipmaps\/generate=false/mipmaps\/generate=true/' "$P"/atlas*.png.import
for f in "$P"/plateia_*.glb; do python3 tools/anim_baker/patch_import.py "$f" "$MAP"; done
godot --headless --import >/dev/null 2>&1 || true
godot --headless -s "$PWD/tools/torneio/plateia.gd" 2>&1 | grep -v "^Godot"
