#!/usr/bin/env bash
# Conferência de ENTREGA — o mesmo comando para o agente e para a Direção (regras-agentes.md §4).
#   lamina-godot/tools/entrega.sh                  # testes rápidos + jogo medido no modo celular (prova)
#   LENTOS=1 lamina-godot/tools/entrega.sh         # + testes lentos e robô da M1 (entrega de etapa)
#   APK=1 lamina-godot/tools/entrega.sh            # + exporta o APK
#   ORCAMENTO=duro lamina-godot/tools/entrega.sh   # reprova se passar do orçamento do celular
# ORCAMENTO=aviso (padrão até o fim da etapa B da fatia): o estouro aparece no resumo, mas não reprova.
# Saída: production/qa/metricas/<data-hora>/ (resumo.txt / resumo.json, capturas, logs).
set -uo pipefail
PROJ="$(cd "$(dirname "$0")/.." && pwd)"
ORCAMENTO=${ORCAMENTO:-aviso}
export MODOS=${MODOS:-prova}
export CELULAR=1
[ -z "${LENTOS:-}" ] && export PULAR_ROBO=1
[ -n "${LENTOS:-}" ] && export LAMINA_TESTES_LENTOS=1
"$PROJ/tools/qa/smoke.sh"; RC=$?
RES=$(ls -d "$PROJ"/../production/qa/metricas/*/ | sort | tail -1)
if [ -f "$RES/resumo.json" ]; then
  ACIMA=$(python3 -c "import json,sys;r=json.load(open(sys.argv[1]));print(' '.join(f'{k}:{\",\".join(v[\"acima\"])}' for k,v in r['modos'].items() if v['acima']))" "$RES/resumo.json")
  if [ -n "$ACIMA" ]; then
    echo "[entrega] ACIMA DO ORÇAMENTO DO CELULAR: $ACIMA (modo $ORCAMENTO)"
    [ "$ORCAMENTO" = "duro" ] && RC=1
  fi
fi
echo "[entrega] resultado: $([ $RC -eq 0 ] && echo PASSOU || echo REPROVADO) — $RES"
exit $RC
