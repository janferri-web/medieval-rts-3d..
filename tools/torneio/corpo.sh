#!/usr/bin/env bash
# Poe no jogo os modelos do elenco feitos no Tripo (glb com esqueleto Mixamo):
# reduz texturas, liga o mapa de ossos e converte as animacoes.
# Uso, na raiz: PY=python3 tools/torneio/corpo.sh pasta_com_glbs torneio_mara [torneio_lia...]
set -euo pipefail
IN="$1"; shift
PY="${PY:-python3}"
OUT=assets/characters/enemies
for b in "$@"; do
  mkdir -p "$OUT/$b"
  side=1024; case "$b" in plateia_*) side=512;; esac
  "$PY" tools/torneio/corpo.py "$IN/$b.glb" "$OUT/$b/$b.glb" "$side"
done
godot --headless --import >/dev/null 2>&1 || true
for b in "$@"; do  # texturas comprimidas na memoria de video, como as dos outros
  sed -i 's/^compress\/mode=0/compress\/mode=2/; s/^mipmaps\/generate=false/mipmaps\/generate=true/' "$OUT/$b"/*.jpg.import "$OUT/$b"/*.png.import
  sed -i 's/^compress\/normal_map=0/compress\/normal_map=1/' "$OUT/$b"/*relevo*.import
done
for b in "$@"; do python3 tools/anim_baker/patch_import.py "$OUT/$b/$b.glb" assets/characters/samurai/bone_map_mixamo.tres; done
godot --headless --import >/dev/null 2>&1 || true
tools/anim_baker/bake_enemies.sh godot "$@"
godot --headless --import >/dev/null 2>&1 || true
godot --headless -s "$PWD/tools/torneio/golpes.gd" -- "$@"
