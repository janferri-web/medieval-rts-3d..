# Como medir o Lâmina num celular de verdade

O xvfb deste ambiente usa llvmpipe, que renderiza na CPU. Nele, as **contagens** valem: chamadas de
desenho, primitivas, objetos, nós e memória estática. O **tempo de quadro** e o fps não valem. Este guia
mostra como medir num aparelho Android.

- **Referência de celular médio:** Adreno 610/619 ou Mali-G52/G57, 4–6 GB de RAM.
- **Orçamento:** veja a última seção.

## 0. Preparar

1. Ative o modo de desenvolvedor no celular: Configurações → Sobre → toque 7× em «Número da versão».
2. Em Opções do desenvolvedor, ative a **Depuração USB**.
3. Ligue o cabo no PC e confira com `adb devices`. O aparelho deve aparecer como `device`.
   - O `adb` fica em `/opt/android/sdk/platform-tools/adb` depois de rodar `lamina-godot/tools/preparar.sh`.
4. Instale o APK de depuração:
   `adb install -r lamina-godot/build/lamina.apk`

## 1. Log do jogo (erros e prints)

```bash
adb logcat -c                                 # limpa
adb shell monkey -p com.lamina.jornada 1      # abre o jogo (pacote: ver export_presets.cfg → package/unique_name)
adb logcat -s godot:V *:E | tee lamina-logcat.txt
```

Procure por:
- `SCRIPT ERROR` e `ERROR:`. Ignore áudio no emulador.
- A linha `cenário: N nós, M plantas, X ms`, que mostra o tempo de montagem do cenário no aparelho.
- A linha `QA-METRICAS`, se rodar a cena de QA (seção 4).

## 2. Monitor de desempenho do Godot (depurador remoto)

1. No editor do Godot 4.8 (PC), abra `lamina-godot/project.godot`.
2. Em **Depurar**, marque «Implantar com depuração remota». Aparelho e PC devem estar na mesma rede, ou
   use `adb reverse tcp:6007 tcp:6007`.
3. Use o botão **Implantar remoto** (ícone do Android no canto superior direito) para instalar e abrir com o
   depurador ligado.
4. Na aba **Depurador → Monitores**, marque e anote:

| Monitor | O que ver |
|---|---|
| `Time/FPS` e `Time/Process` | média e pior momento, na luta com 6+ atores e na névoa |
| `Raster/Total Draw Calls In Frame` | ≤ 200 |
| `Raster/Total Primitives In Frame` | ≤ 400 000 |
| `Raster/Total Objects In Frame` | (para comparar com o PC) |
| `Video/Video Mem Used` | ≤ 150 MB de textura |
| `Memory/Static` | (cresce depois de 10 mortes? = vazamento) |
| `Object/Nodes` | estável ±2 % depois de morrer e voltar |

5. Na aba **Profiler**, clique em Iniciar, jogue 30 s de luta e pare. Ordene por «Self» e anote as 5
   funções mais caras. O esperado é `_process` do `jogo.gd`, `vista_ator.animar` e o `sim.step`.
6. Na aba **Visual Profiler**, veja o tempo de GPU por etapa. Sombra e vegetação são as suspeitas.

## 3. Medidas do sistema (sem o editor)

```bash
# quadros: janela de 120 quadros com percentis de tempo (Android 10+)
adb shell dumpsys gfxinfo com.lamina.jornada reset
#   ... jogue 30 s ...
adb shell dumpsys gfxinfo com.lamina.jornada | sed -n '/Total frames/,/HISTOGRAM/p'

# memória do processo (PSS total; meta ≤ 1,2 GB)
adb shell dumpsys meminfo com.lamina.jornada | sed -n '1,40p'

# temperatura e redução por calor (20 min de jogo)
adb shell dumpsys thermalservice | grep -i -E "status|temperature" | head
```

`gfxinfo` só mede bem a parte da UI do Android. Para o Godot, o tempo de quadro do monitor (seção 2) é a
fonte principal. Para uma análise de GPU de verdade, use o **Android GPU Inspector** (Adreno/Mali), que é
gratuito, ou o **Snapdragon Profiler** (Adreno).

## 4. A cena de QA no aparelho (opcional)

A cena `res://tools/qa/medir.tscn` não entra no APK, porque o filtro de exportação exclui `tools/*`. Para
medir no aparelho com ela:

1. Copie `tools/qa/medir.*` para uma pasta exportada, por exemplo `game/teste/`.
2. Aponte `run/main_scene` para ela num **preset de exportação separado**.
3. Passe os argumentos em `Projeto → Exportar → Android → Linha de comando`
   (`modo=prova celular=1 quadros=1800`). O JSON sai no `logcat` como a linha `QA-METRICAS {...}`.

Não faça isso no preset principal.

## 5. Roteiro de 10 minutos

1. Abrir o jogo e cronometrar do toque no ícone até o cartão de título (meta ≤ 15 s).
2. Fechar o cartão. Correr até a primeira luta (Lobo Cinzento ou candidatos) e anotar fps, draw calls e
   primitivas no meio da luta.
3. Entrar numa trilha de névoa e anotar os mesmos números (a névoa e a transparência pesam).
4. Morrer de propósito 3 vezes e conferir `Object/Nodes` e `Memory/Static` antes e depois.
5. Jogar 10 min e anotar se o fps cai com o calor.
6. Mandar `lamina-logcat.txt` e as anotações para `production/qa/` (relatorio-qa-N.md).

## Orçamento do celular médio (Adreno 610 / Mali-G52)

| Métrica | Orçamento | Fonte |
|---|---|---|
| Chamadas de desenho | ≤ 200 (meta 150) | tarefa de QA; DoD P3 |
| Triângulos visíveis | ≤ 400 mil | DoD P4 |
| RAM do processo | ≤ 1,5 GB (DoD P6: ≤ 1,2 GB) | |
| Textura (VRAM) | ≤ 150 MB | DoD P6 |
| Tempo de quadro | p95 ≤ 40 ms; nenhum > 100 ms | DoD P2 |
| APK | ≤ 150 MB (DoD P9: ≤ 250 MB [A]) | |
