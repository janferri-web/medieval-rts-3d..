#!/usr/bin/env bash
# Refaz os seis procurados com as pecas do elenco e poe no jogo.
# Uso, na raiz: PY=python3 tools/procurados/gente.sh [pasta com o que ja foi montado]
# Python com numpy, scipy, pillow e bpy. Depois: tools/procurados/retratos.gd
set -euo pipefail
PY="${PY:-python3}"
W="${1:-}"
OUT=assets/characters/enemies
MAP=assets/characters/samurai/bone_map_mixamo.tres
SEIS="dario lena bras vera ren copista"
if [ -z "$W" ]; then
  W="$(mktemp -d)"
  printf "%s\n" $SEIS | xargs -P3 -I{} "$PY" tools/procurados/gente.py "$W" {}
fi
for w in $SEIS; do b="procurado_$w"; mkdir -p "$OUT/$b"; cp "$W/$b.glb" "$OUT/$b/"; done
godot --headless --import >/dev/null 2>&1 || true
for w in $SEIS; do
  b="procurado_$w"
  sed -i 's/^compress\/mode=0/compress\/mode=2/; s/^mipmaps\/generate=false/mipmaps\/generate=true/' "$OUT/$b"/*.jpg.import "$OUT/$b"/*.png.import
  sed -i 's/^compress\/normal_map=0/compress\/normal_map=1/' "$OUT/$b"/*relevo*.import
  python3 tools/anim_baker/patch_import.py "$OUT/$b/$b.glb" "$MAP"
done
godot --headless --import >/dev/null 2>&1 || true
