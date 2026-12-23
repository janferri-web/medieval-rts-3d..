#!/usr/bin/env bash
# Converte uma animacao do Mixamo (FBX) para o samurai e acrescenta em samurai_ual.res.
# O FBX original nao vai para o repositorio (a licenca nao deixa distribuir o arquivo solto).
# Rodar de novo depois do bake.sh, que refaz o .res do zero.
# Uso: tools/anim_baker/mixamo.sh <godot> <pasta com os FBX> [Arquivo.fbx:Nome:modo ...]
# Sem a lista, converte todas as que o jogo usa (nomes dos arquivos como vem do Mixamo).
set -euo pipefail
GODOT="$1"; DIR="$(realpath "$2")"; shift 2
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
SRC="$HERE/src"
if [ $# -eq 0 ]; then
  set -- Swimming.fbx:Mergulho:lugar \
    Hard_Landing.fbx:Aterrissagem_Pesada:lugar \
    Falling_To_Roll.fbx:Rolar_Queda:lugar \
    Vault_Over_Box.fbx:Saltar_Obstaculo:inteiro \
    Braced_Hang_Shimmy.fbx:Pendurado_Dir:espelho \
    Braced_Hang_To_Crouch.fbx:Subir_Beirada:inteiro \
    Right_Shimmy.fbx:Maos_Dir:espelho \
    Freehang_Climb.fbx:Subir_Maos:inteiro
fi
mkdir -p "$SRC"
rm -rf "$HERE/.godot" "$SRC"/*
for spec in "$@"; do cp "$DIR/${spec%%:*}" "$SRC/${spec%%:*}"; done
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
for spec in "$@"; do patch_import "${spec%%:*}" Skeleton3D; done
patch_import samurai.glb SmartRigArmature/Skeleton3D
rm -rf .godot
"$GODOT" --headless --import >/dev/null 2>&1 || true
"$GODOT" --headless -s res://mixamo.gd -- res://src/samurai.glb res://samurai_ual.res "$@"
cp samurai_ual.res "$REPO/assets/animations/samurai_ual.res"
