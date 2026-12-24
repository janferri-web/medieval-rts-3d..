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
# TARGET=<estilo>: converte para um inimigo (depois do bake_enemies.sh) em vez do samurai
TARGET="${TARGET:-samurai}"
if [ "$TARGET" = samurai ]; then
  MODEL="$REPO/assets/characters/samurai/samurai.glb"; RES="$REPO/assets/animations/samurai_ual.res"
else
  MODEL="$REPO/assets/characters/enemies/$TARGET/$TARGET.glb"; RES="$REPO/assets/animations/enemy_$TARGET.res"
fi
if [ $# -eq 0 ] && [ "$TARGET" = conselheiro ]; then
  set -- Capoeira.fbx:Ginga:raiz Esquiva_5.fbx:Esquiva:raiz Fist_Fight_B.fbx:Socos:raiz \
    Chapa-Giratoria.fbx:Chapa:raiz Hurricane_Kick.fbx:Furacao:raiz
elif [ $# -eq 0 ]; then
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
cp "$MODEL" "$SRC/alvo.glb"
cp "$REPO/assets/characters/samurai/bone_map_mixamo.tres" "$HERE/bone_map_mixamo.tres"
cp "$RES" "$HERE/alvo.res"
cd "$HERE"
"$GODOT" --headless --import >/dev/null 2>&1 || true
for spec in "$@"; do python3 patch_import.py "$SRC/${spec%%:*}" bone_map_mixamo.tres Skeleton3D; done
python3 patch_import.py "$SRC/alvo.glb" bone_map_mixamo.tres
rm -rf .godot
"$GODOT" --headless --import >/dev/null 2>&1 || true
"$GODOT" --headless -s res://mixamo.gd -- res://src/alvo.glb res://alvo.res "$@"
cp alvo.res "$RES"
