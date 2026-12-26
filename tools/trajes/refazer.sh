#!/bin/sh
# Refaz os trajes provisorios a partir dos inimigos. Depois: godot --headless --import
cd "$(dirname "$0")/../.." || exit 1
D=assets/characters/enemies
python3 tools/trajes/vestir.py $D/bebado/bebado.glb viajante --altura 1.78 --corte 1.47 --gola pele &
python3 tools/trajes/vestir.py $D/general/general.glb general --altura 1.96 --corte 1.46 --elmo &
python3 tools/trajes/vestir.py $D/shinobi/shinobi.glb sombra --altura 1.80 --corte 1.47 &
wait
