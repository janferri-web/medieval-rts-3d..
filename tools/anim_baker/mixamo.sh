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
# OUT=machado ou OUT=arco: grava num .res separado, com os movimentos dessa arma
if [ -n "${OUT:-}" ]; then RES="$REPO/assets/animations/$OUT.res"; fi
if [ $# -eq 0 ] && [ "${OUT:-}" = machado ]; then
  set -- standing_idle.fbx:M_Parado:lugar standing_block_idle.fbx:M_Defesa:lugar \
    standing_melee_attack_backhand.fbx:M_Reves:raiz standing_melee_attack_downward.fbx:M_Cima:raiz \
    standing_melee_attack_horizontal.fbx:M_Lado:raiz standing_melee_attack_360_high.fbx:M_Giro_Alto:raiz \
    standing_melee_attack_360_low.fbx:M_Giro_Baixo:raiz standing_melee_combo_attack_ver._1.fbx:M_Combo_A:raiz \
    standing_melee_combo_attack_ver._2.fbx:M_Combo_B:raiz standing_melee_combo_attack_ver._3.fbx:M_Combo_C:raiz \
    standing_melee_run_jump_attack.fbx:M_Salto:raiz standing_melee_attack_kick_ver._1.fbx:M_Chute:raiz \
    standing_taunt_battlecry.fbx:M_Grito:raiz standing_walk_forward.fbx:M_Andar:lugar standing_run_forward.fbx:M_Correr:lugar
elif [ $# -eq 0 ] && [ "${OUT:-}" = arco ]; then
  set -- standing_idle_01.fbx:A_Parado:lugar standing_draw_arrow.fbx:A_Flecha:lugar standing_aim_overdraw.fbx:A_Puxa:lugar \
    standing_aim_recoil.fbx:A_Solta:lugar standing_aim_walk_forward.fbx:A_Frente:lugar standing_aim_walk_back.fbx:A_Tras:lugar \
    standing_aim_walk_left.fbx:A_Esquerda:lugar standing_aim_walk_right.fbx:A_Direita:lugar standing_dive_forward.fbx:A_Mergulho:raiz
elif [ $# -eq 0 ] && [ "$TARGET" = conselheiro ]; then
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
rm -f "$HERE/alvo.res"
if [ -f "$RES" ] && [ -z "${OUT:-}" ]; then cp "$RES" "$HERE/alvo.res"; fi
cd "$HERE"
"$GODOT" --headless --import >/dev/null 2>&1 || true
for spec in "$@"; do python3 patch_import.py "$SRC/${spec%%:*}" bone_map_mixamo.tres Skeleton3D; done
python3 patch_import.py "$SRC/alvo.glb" bone_map_mixamo.tres
rm -rf .godot
"$GODOT" --headless --import >/dev/null 2>&1 || true
"$GODOT" --headless -s res://mixamo.gd -- res://src/alvo.glb res://alvo.res "$@"
cp alvo.res "$RES"
