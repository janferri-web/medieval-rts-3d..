#!/usr/bin/env bash
# Smoke de QA do Lâmina (Godot 4.8, Android). Um comando, da raiz do repositório:
#   lamina-godot/tools/qa/smoke.sh                 # tudo: abre, testes, prova + jornada, robô da M1
#   MODOS=prova QUADROS=300 lamina-godot/tools/qa/smoke.sh
#   PULAR_TESTES=1 PULAR_ROBO=1 lamina-godot/tools/qa/smoke.sh
#   APK=1 lamina-godot/tools/qa/smoke.sh           # também exporta o APK de depuração e confere a assinatura
# Saída: production/qa/metricas/<data-hora>/ (logs + JSON por etapa) e resumo.json/resumo.txt.
# Código de saída: 0 = tudo passou; 1 = algo falhou (erro de script, teste, execução ou APK).
# Observa, não julga: o orçamento abaixo só marca "acima" no resumo (ver relatorio-qa-*.md).
set -uo pipefail
QA="$(cd "$(dirname "$0")" && pwd)"
PROJ="$(cd "$QA/../.." && pwd)"
RAIZ="$(cd "$PROJ/.." && pwd)"
GODOT=${GODOT:-godot}
MODOS=${MODOS:-"prova jornada"}
QUADROS=${QUADROS:-120}
AQUECER=${AQUECER:-10}
LIMITE=${LIMITE:-480}
SEMENTES=${SEMENTES:-1,2,3}
# 1 = cortes do celular (o que vale para o orçamento: DoD P3); 0 = PC
CELULAR=${CELULAR:-1}
ROBO_MAX=${ROBO_MAX:-2400}
CARIMBO=$(date +%Y%m%d-%H%M)
OUT=${OUT:-"$RAIZ/production/qa/metricas/$CARIMBO"}
mkdir -p "$OUT"
FALHAS=()
log() { echo "[smoke] $*" | tee -a "$OUT/smoke.log"; }

# erros que contam como falha (o resto — ALSA, V-Sync, aviso de região reserva — é ruído do ambiente)
erros() { grep -E "SCRIPT ERROR|Parse Error|Failed to load script|Failed loading resource|Invalid call|Nonexistent function|Cannot call|Out of bounds|Invalid access" "$1" | sort | uniq -c | sort -rn | head -20; }

# 1) abrir o projeto sem tela (importa e compila os scripts)
log "1/5 abrir o projeto (headless --editor --quit)"
timeout 600 "$GODOT" --headless --editor --quit --path "$PROJ" > "$OUT/abrir.log" 2>&1
E=$(erros "$OUT/abrir.log"); if [ -n "$E" ]; then FALHAS+=("abrir"); log "ERROS ao abrir:"; echo "$E" | tee -a "$OUT/smoke.log"; else log "ok"; fi

# 2) testes da simulação
if [ -z "${PULAR_TESTES:-}" ]; then
  log "2/5 testes (tests/rodar.gd)"
  timeout 1200 "$GODOT" --headless --path "$PROJ" -s tests/rodar.gd > "$OUT/testes.log" 2>&1; RC=$?
  RES=$(grep -E "^[0-9]+ testes, [0-9]+ falhas" "$OUT/testes.log" | tail -1)
  log "rc=$RC ${RES:-(sem linha de resumo)}"
  [ $RC -ne 0 ] && FALHAS+=("testes")
  grep -E "^  FALHOU|NÃO CARREGOU" "$OUT/testes.log" | head -20 | tee -a "$OUT/smoke.log"
fi

# 3) o jogo com tela (xvfb + llvmpipe): N quadros por modo, robô jogando
for M in $MODOS; do
  log "3/5 jogo modo=$M celular=$CELULAR quadros=$QUADROS (aquecer $AQUECER, teto ${LIMITE}s)"
  timeout $((LIMITE + 300)) xvfb-run -a "$GODOT" --rendering-driver opengl3 --rendering-method gl_compatibility \
    --path "$PROJ" res://tools/qa/medir.tscn -- modo=$M celular=$CELULAR quadros=$QUADROS aquecer=$AQUECER limite=$LIMITE \
    saida="$OUT/jogo-$M.json" foto="$OUT/jogo-$M.png" > "$OUT/jogo-$M.log" 2>&1; RC=$?
  E=$(erros "$OUT/jogo-$M.log")
  if [ $RC -ne 0 ] || [ ! -f "$OUT/jogo-$M.json" ]; then FALHAS+=("jogo-$M(rc=$RC)"); log "FALHOU rc=$RC"; fi
  [ -n "$E" ] && { FALHAS+=("erros-jogo-$M"); log "erros no jogo $M:"; echo "$E" | tee -a "$OUT/smoke.log"; }
done

# 4) robô da Missão 1 sem tela: tempo até a Torre, mortes, travamentos
if [ -z "${PULAR_ROBO:-}" ]; then
  log "4/5 robô da prova (sementes $SEMENTES, até ${ROBO_MAX}s de jogo)"
  timeout 3600 "$GODOT" --headless --path "$PROJ" -s tools/qa/robo_prova.gd -- sementes=$SEMENTES max=$ROBO_MAX saida="$OUT/robo-prova.json" > "$OUT/robo-prova.log" 2>&1; RC=$?
  [ $RC -ne 0 ] && FALHAS+=("robo(rc=$RC)")
  E=$(erros "$OUT/robo-prova.log"); [ -n "$E" ] && { FALHAS+=("erros-robo"); echo "$E" | tee -a "$OUT/smoke.log"; }
  grep "QA-ROBO-RESUMO" "$OUT/robo-prova.log" | tee -a "$OUT/smoke.log"
fi

# 5) APK de depuração (opcional)
if [ -n "${APK:-}" ]; then
  log "5/5 APK de depuração"
  mkdir -p "$PROJ/build"
  timeout 1800 "$GODOT" --headless --path "$PROJ" --export-debug Android build/lamina.apk > "$OUT/apk.log" 2>&1; RC=$?
  AS=$(ls -d ${ANDROID_HOME:-/opt/android/sdk}/build-tools/*/ 2>/dev/null | sort -V | tail -1)apksigner
  if [ $RC -eq 0 ] && [ -f "$PROJ/build/lamina.apk" ]; then
    "$AS" verify --verbose "$PROJ/build/lamina.apk" > "$OUT/apksigner.txt" 2>&1 || FALHAS+=("assinatura")
    log "APK $(du -m "$PROJ/build/lamina.apk" | cut -f1) MB; $(grep -E 'Verifies|v2 scheme' "$OUT/apksigner.txt" | tr '\n' ' ')"
  else FALHAS+=("apk(rc=$RC)"); log "APK FALHOU rc=$RC"; fi
fi

# resumo contra o orçamento do celular médio (Adreno 610 / Mali-G52)
python3 - "$OUT" "${FALHAS[@]+"${FALHAS[@]}"}" <<'PY' | tee "$OUT/resumo.txt"
import json, os, sys, glob
out, falhas = sys.argv[1], sys.argv[2:]
ORC = {"draw_calls": 200, "primitivas": 400000, "mem_mb": 1536, "apk_mb": 150}
res = {"pasta": out, "falhas": falhas, "orcamento": ORC, "modos": {}}
for f in sorted(glob.glob(os.path.join(out, "jogo-*.json"))):
    m = json.load(open(f)); k = m["modo"]
    d = {"frame_ms_p50": m["frame_ms"].get("p50"), "frame_ms_p95": m["frame_ms"].get("p95"), "frame_ms_max": m["frame_ms"].get("max"),
         "hitches_100ms": m["hitches_100ms"], "draw_calls_p95": m["draw_calls"].get("p95"), "draw_calls_max": m["draw_calls"].get("max"),
         "primitivas_p95": m["primitivas"].get("p95"), "objetos_p95": m["objetos"].get("p95"),
         "mem_estatica_mb": round(m["mem_estatica_mb"], 1), "mem_video_mb": round(m["mem_video_mb"], 1),
         "multimesh_nos": m["cena"].get("multimesh_nos"), "nos_total": m["cena"].get("nos_total"), "carga_ms": m["carga_ms"],
         "quadros": m["quadros_medidos"], "parcial": m.get("parcial_por_tempo", False)}
    d["acima"] = [n for n, v, lim in [("draw_calls", d["draw_calls_p95"], ORC["draw_calls"]), ("primitivas", d["primitivas_p95"], ORC["primitivas"]),
                  ("memoria", d["mem_estatica_mb"] + d["mem_video_mb"], ORC["mem_mb"])] if v is not None and v > lim]
    res["modos"][k] = d
r = os.path.join(out, "robo-prova.json")
if os.path.exists(r):
    res["robo_prova"] = json.load(open(r))["resumo"]
json.dump(res, open(os.path.join(out, "resumo.json"), "w"), indent=2, ensure_ascii=False)
print(json.dumps(res, indent=2, ensure_ascii=False))
print("RESULTADO:", "PASSOU" if not falhas else "FALHOU " + ", ".join(falhas))
PY
[ ${#FALHAS[@]} -eq 0 ]
