#!/usr/bin/env bash
# Converte as 85 animacoes da Universal Animation Library (Quaternius, CC0)
# para o esqueleto do samurai e grava assets/animations/samurai_ual.res.
# Uso: tools/anim_baker/bake.sh [caminho/do/godot]
set -euo pipefail
GODOT="${1:-godot}"
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
SRC="$HERE/src"
mkdir -p "$SRC"
BASE="https://raw.githubusercontent.com/IAFahim/humanoid-clips/main/com.humanoid.clips/Models"
for f in UAL1_Standard UAL2_Standard; do
  low=$(echo "$f" | tr 'A-Z' 'a-z' | sed 's/_standard//')
  [ -f "$SRC/$low.fbx" ] || curl -sSLf "$BASE/$f.fbx" -o "$SRC/$low.fbx"
done
cp "$REPO/assets/characters/samurai/samurai.glb" "$SRC/samurai.glb"
cp "$REPO/assets/characters/samurai/bone_map_mixamo.tres" "$HERE/bone_map_mixamo.tres"
# Configuracao de importacao: so renomeia os ossos para o perfil humanoide do Godot.
cd "$HERE"
rm -rf .godot src/*.import
"$GODOT" --headless --import >/dev/null 2>&1 || true
patch_import() { # arquivo caminho_do_esqueleto bone_map
  python3 - "$SRC/$1.import" "$2" "$3" <<'EOT'
import sys
p, skel, bm = sys.argv[1:]
s = open(p).read()
sub = ('_subresources={"nodes": {"PATH:%s": {"retarget/bone_map": Resource("res://%s"), '
       '"retarget/rest_fixer/retarget_method": 0, "retarget/rest_fixer/normalize_position_tracks": false}}}') % (skel, bm)
assert "_subresources={}" in s, p
open(p, "w").write(s.replace("_subresources={}", sub))
EOT
}
patch_import ual1.fbx Armature/Skeleton3D bone_map_ual.tres
patch_import ual2.fbx Armature/Skeleton3D bone_map_ual.tres
patch_import samurai.glb SmartRigArmature/Skeleton3D bone_map_mixamo.tres
rm -rf .godot
"$GODOT" --headless --import >/dev/null 2>&1 || true
"$GODOT" --headless -s res://bake.gd -- res://src/samurai.glb res://samurai_ual.res res://src/ual1.fbx res://src/ual2.fbx
cp samurai_ual.res "$REPO/assets/animations/samurai_ual.res"
echo "OK: assets/animations/samurai_ual.res"
