#!/usr/bin/env bash
# Converte uma animacao do Mixamo (FBX) para o samurai e acrescenta em samurai_ual.res.
# O FBX original nao vai para o repositorio (a licenca nao deixa distribuir o arquivo solto).
# Rodar de novo depois do bake.sh, que refaz o .res do zero.
# Uso: tools/anim_baker/mixamo.sh <godot> <arquivo.fbx> <Nome>     ex.: Swimming.fbx Mergulho
set -euo pipefail
GODOT="$1"; FBX="$(realpath "$2")"; NAME="$3"
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
SRC="$HERE/src"
mkdir -p "$SRC"
rm -rf "$HERE/.godot" "$SRC"/*
cp "$FBX" "$SRC/mixamo.fbx"
cp "$REPO/assets/characters/samurai/samurai.glb" "$SRC/samurai.glb"
cp "$REPO/assets/characters/samurai/bone_map_mixamo.tres" "$HERE/bone_map_mixamo.tres"
cp "$REPO/assets/animations/samurai_ual.res" "$HERE/samurai_ual.res"
cd "$HERE"
"$GODOT" --headless --import >/dev/null 2>&1 || true
patch_import() { # arquivo caminho_do_esqueleto
  python3 - "$SRC/$1.import" "$2" <<'EOT'
import sys
p, skel = sys.argv[1:]
s = open(p).read()
sub = ('_subresources={"nodes": {"PATH:%s": {"retarget/bone_map": Resource("res://bone_map_mixamo.tres"), '
       '"retarget/rest_fixer/retarget_method": 0, "retarget/rest_fixer/normalize_position_tracks": false}}}') % skel
assert "_subresources={}" in s, p
open(p, "w").write(s.replace("_subresources={}", sub))
EOT
}
patch_import mixamo.fbx Skeleton3D
patch_import samurai.glb SmartRigArmature/Skeleton3D
rm -rf .godot
"$GODOT" --headless --import >/dev/null 2>&1 || true
"$GODOT" --headless -s res://mixamo.gd -- res://src/samurai.glb res://samurai_ual.res res://src/mixamo.fbx "$NAME"
cp samurai_ual.res "$REPO/assets/animations/samurai_ual.res"
