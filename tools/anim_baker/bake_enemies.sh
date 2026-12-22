#!/usr/bin/env bash
# Converte as animacoes que os inimigos usam para o esqueleto de cada zumbi
# (modelos Meshy com auto-rig) e grava assets/animations/enemy_<estilo>.res.
# Uso: tools/anim_baker/bake_enemies.sh [caminho/do/godot] [estilo...]
set -euo pipefail
GODOT="${1:-godot}"
shift || true
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
SRC="$HERE/src"
STYLES=("$@")
[ ${#STYLES[@]} -gt 0 ] || STYLES=(ashigaru ronin carnical shinobi general monge dama bebado)
# Pranteadora: BAKE_ONLY="Idle,Zombie_Idle,Zombie_Walk_Fwd,Zombie_Scratch,Walk,Jog_Fwd,Sprint,Hit_Head,Hit_Chest,Hit_Knockback,LayToIdle,Death01,Sword_Idle,Idle_Shield_Break"
# e depois tools/anim_baker/poses.gd (animacoes feitas a mao)
export BAKE_ONLY="${BAKE_ONLY:-$(echo "Sword_Idle,Idle,Zombie_Idle,Zombie_Walk_Fwd,Zombie_Scratch,Walk,Jog_Fwd,Sword_Regular_A,Sword_Regular_B,Sword_Regular_C,Sword_Regular_Combo,Sword_Attack,Sword_Dash,Sword_Heavy_Combo,Sword_Block,Roll,Hit_Head,Hit_Chest,Hit_Knockback,LayToIdle,Idle_Shield_Break,Death01,Consume,Shield_OneShot,Idle_No")}"
[ -f "$SRC/ual1.fbx" ] || { echo "rode bake.sh antes (baixa as fontes UAL)"; exit 1; }
cp "$REPO/assets/characters/samurai/bone_map_mixamo.tres" "$HERE/bone_map_mixamo.tres"
cd "$HERE"
for s in "${STYLES[@]}"; do
  cp "$REPO/assets/characters/enemies/$s/$s.glb" "$SRC/enemy_$s.glb"
done
rm -rf .godot
"$GODOT" --headless --import >/dev/null 2>&1 || true
for s in "${STYLES[@]}"; do
  python3 - "$SRC/enemy_$s.glb.import" <<'EOT'
import sys
p = sys.argv[1]
s = open(p).read()
if "_subresources={}" in s:
    sub = ('_subresources={"nodes": {"PATH:SmartRigArmature/Skeleton3D": {"retarget/bone_map": Resource("res://bone_map_mixamo.tres"), '
           '"retarget/rest_fixer/retarget_method": 0, "retarget/rest_fixer/normalize_position_tracks": false}}}')
    open(p, "w").write(s.replace("_subresources={}", sub))
EOT
done
rm -rf .godot
"$GODOT" --headless --import >/dev/null 2>&1 || true
for s in "${STYLES[@]}"; do
  "$GODOT" --headless -s res://bake.gd -- "res://src/enemy_$s.glb" "res://enemy_$s.res" res://src/ual1.fbx res://src/ual2.fbx
  cp "enemy_$s.res" "$REPO/assets/animations/enemy_$s.res"
  echo "OK: assets/animations/enemy_$s.res"
done
