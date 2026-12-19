# Relatório de QA 1 — linha de base (2026-12-19)

> Autor: QA/desempenho (agente que será fundido com o de Desempenho). Projeto: `lamina-godot/`
> (Godot 4.8, Compatibility). Ambiente de teste: xvfb + llvmpipe com 4 núcleos, carga ~15 (vários agentes
> rodando Godot ao mesmo tempo).
>
> **Tempo de quadro aqui não vale como número absoluto:** deu de 4 a 18 s por quadro por causa da CPU
> disputada. Valem as contagens: draw calls, primitivas, objetos, nós e memória.

## 1. Estado da build

| Item | Resultado |
|---|---|
| Abrir headless (`--editor --quit`) | sem `SCRIPT ERROR` / `Parse Error`. O antigo erro de parse em `game/jogo.gd` **não se reproduz mais** |
| Suíte `tests/rodar.gd` | **58 testes, 0 falhas** (91 s) |
| Jogo modo prova (região `mata_sem_volta`, sim real v2) | roda; sem erro de script |
| Jogo modo jornada (Floresta) | roda; sem erro de script |
| APK de depuração | `lamina-godot/build/lamina.apk`, **113,2 MB** (108 MiB); assinatura v2+v3 válida (apksigner `Verifies`, CN=Android Debug) |

Houve um erro transitório: `Failed loading resource: heroi.glb / shinobi.glb / ronin.glb / lanceiroBandido.glb`
às 17:07. Coincidiu com a reexportação dos GLB pela frente de arte, enquanto o `.import` era regravado. Não
se repetiu nas rodadas seguintes. Se voltar, conta como bug S2.

## 2. Métricas (`production/qa/metricas/20261219-base/`)

| Modo | Draw calls p95 | Primitivas p95 | Objetos p95 | Mem. estática | Mem. vídeo | MultiMesh (nós) | Instâncias MM | Luzes omni | Montagem do cenário |
|---|---|---|---|---|---|---|---|---|---|
| **prova, celular=1** | **1133** | **1,54 M** | 1241 | 276 MB | 223 MB | 2772 | 27,5 k | 12 | 440 ms (2804 nós, 10,9 k plantas) |
| prova, PC | 1669 | 2,00 M | 1743 | 292 MB | 271 MB | 4722 | 33,4 k | 14 | — |
| jornada, celular=1 | 258 | 0,55 M | 327 | 270 MB | 229 MB | 3502 | 36,5 k | 3 | 593 ms |
| jornada, PC | 839 | 1,07 M | 905 | 293 MB | 277 MB | 5577 | 40,8 k | 5 | 770 ms (5636 nós) |
| **Orçamento** (Adreno 610 / Mali-G52) | ≤ 200 | ≤ 400 k | — | RAM ≤ 1,2–1,5 GB | ≤ 150 MB de textura | — | — | — | ≤ 2,5 s |

Leitura:

- A **prova no celular passa o orçamento 5,7× em draw calls e 3,8× em triângulos.** A jornada no celular
  fica perto (258).
- O que diferencia a prova:
  - **12 luzes omni** contra 3 na jornada. No renderizador Compatibility, cada luz que toca um objeto
    acrescenta mais uma passada de desenho nesse objeto.
  - O ramo `ObjetosMata` tem **185 MeshInstance3D soltos e 9 OmniLight3D**
    (`metricas/20261219-base/raiox-prova-cel1.json`).
  - Há 17 vistas de atores (cada ator tem várias superfícies).
- A memória de vídeo, 223–277 MB, passa os 150 MB de textura. As texturas do cenário estão sem compressão
  (§4).
- A suspeita «~5,6 k nós MultiMesh» está **confirmada no PC (5577 na jornada)**. No celular a montagem cai
  para 2,8–3,5 k nós. Ainda é muito para nós de vegetação em células pequenas.

## 3. Robô da Missão 1 (sem tela; `tools/qa/robo_prova.gd`; JSON real v2, `semPressa: true`)

Rodada 1, com as sementes 1–3 e no máximo 2400 s de jogo
(`production/qa/metricas/robo-prova-20261219.json`):

| Semente | Chegou à Torre | Tempo até a Torre | Mortes | Volta à Pedra | Morte sem volta | Observação |
|---|---|---|---|---|---|---|
| 1 | sim | 1154 s (19,2 min) | 5 | 5 | 0 | ~650 s parado nas Pedras (bug B2) |
| 2 | sim | 1132 s (18,9 min) | 5 | 5 | 0 | idem |
| 3 | **não** | — (2400 s) | 5 | 5 | 0 | **preso** em (−64, 67) desde t = 948 s (bug B3) |

Nessa rodada, «parado» contava a partir de 45 s. O script já foi trocado para a regra do DoD S3: parado
> 10 s sem inimigo a menos de 15 m.

A rodada 2, com as sementes 1–5 e a regra nova, ficou rodando em segundo plano. A saída vai para
`production/qa/metricas/20261219-base/robo-prova.json` (e `.log`).

## 4. Bugs

| # | Sev. | Frente | Bug | Passos | Esperado | Obtido |
|---|---|---|---|---|---|---|
| B1 | **S2** | sim/IA + mapa | **Usar na Pedra de Descanso aciona o santuário da jornada, e a Pedra nunca acende.** `data/mata_sem_volta/regiao.json` tem 6 `santuarios` nas posições das Pedras. O `mundo.descansar` consome o Usar e põe o herói em `descanso`; o `Prova._heroi` sai cedo porque `descanso` ∉ LIVRE. Além disso, `reporEncontros` **ressuscita os inimigos** em volta | Teleportar para `pd1`, apertar Usar 6× | `tocarPedra`, `pd.acesa = true`, ponto de retorno marcado, inimigos não voltam | só eventos `descanso`; `acesa = false`; `ultimaPedra = null`; depois do 2º Usar o herói está em `hit` (inimigos repostos). Sonda: `scratchpad/qa/chk/pedra.gd` |
| B2 | S3 | sim/IA (bot) | Consequência de B1 no robô: ele fica ~135 s em cada Pedra apertando Usar até `objetivoT > 150` («desistiu») | `tools/qa/robo_prova.gd sementes=1` | acende e segue | ~650 s de 1150 s parados nas 5 Pedras |
| B3 | **S2** | mapa / sim (nav) | **Trava na geometria:** semente 3, entre os nós `w9` e `w10` do grafo | `godot --headless --path lamina-godot -s tools/qa/robo_prova.gd -- sementes=3 max=2400` | segue para a torre | parado em (−64.0, 67.0) de t = 948 s a 2400 s, alternando `idle/air/land` (pula no lugar). Não chega |
| B4 | **S2** | desempenho (cena/HUD + mapa) | Prova no celular com **1133 draw calls e 1,54 M triângulos** | `smoke.sh` (modo prova, celular=1) | ≤ 200 / ≤ 400 k | 5,7× / 3,8× acima. Suspeitos: 9 omni + 185 malhas em `ObjetosMata`; 12 omni no total; 17 vistas |
| B5 | S3 | cena/HUD | No modo `prova` com `robo = true`, `jogo.gd` chama `bot.jogar(w)`, mas o robô é `BotJornada`, que só tem `passo()` | rodar `main.tscn` com `robo = true` e `modo = "prova"` | robô joga | erro «Nonexistent function jogar» (deduzido do código; `medir.gd` contorna com um adaptador) |
| B6 | S2 | cena/HUD + export | `game/prova/prova_cena.gd` carrega `res://tools/visual_rivais/visual_rival.gd`, mas o preset exclui `tools/*` | `unzip -l build/lamina.apk \| grep visual_rival` | o script vai no APK | não vai: no celular, rivais e candidatos ficam **sem as cores do clã** (`ResourceLoader.exists` falso, sem erro) |
| B7 | S3 | sim/IA (ajuste) | Abertura: ~15 guerreiros em cima do herói nos primeiros 2–3 s (`jogo-prova-cel1.png`) | iniciar a prova e fechar o cartão | começo mais calmo | o herói leva dano e cai logo; as 5 mortes por partida podem vir daí |
| B8 | S4 | QA | O carregamento falhou durante a reexportação dos GLB | — | — | transitório (§1) |

## 5. APK (113 MB): o que pesa e cortes propostos (nada aplicado)

| Parte (comprimida) | MB |
|---|---|
| Cenas GLB importadas (197) | 38,4 |
| Bibliotecas `.so` | 35,9 (`libgodot` 24,7; **`libvoxel` *editor* 9,0**; `libterrain` *debug* 3,5) |
| Texturas `.ctex` (180) | 24,4 |
| Áudio | 2,8 |
| `data/` | 2,8 |
| dex | 1,9 |

Propostas, da maior economia para a menor:

1. **Tirar o Voxel Tools do APK (−9 MB).** Nenhum script de `game/`/`sim/` usa Voxel. A exportação de
   depuração leva o `libvoxel.android.editor.arm64.so`. Desligar o addon ou excluir `addons/zylann.voxel/*`
   no preset. Dono: técnico/cena.
2. **Excluir do APK da M1 os GLB e texturas de outras regiões (~10–14 MB).** Exemplos: `kael`, `espadaKael`,
   `dunas`/`dunasClone`, `nevoaClone`, `general`, `comandante`, `capitao`, `mestre`, `pirata_*` e a pasta
   `data/floresta-node` (`altura.f32` duplicada). Hoje o `export_filter="all_resources"` leva tudo. Usar
   «recursos selecionados» ou uma lista de exclusão por capítulo. Confirmar antes com `sim/sim.gd`, que
   referencia os tipos.
3. **Comprimir as texturas do cenário (77 PNG com `compress/mode=0`, sem compressão e sem mipmaps).** Passar
   para **VRAM Compressed (ETC2/ASTC) com mipmaps**.
   - Os maiores: `terreno/capim.png` e `terreno/floresta.png` (1024², 1,6 MB no APK cada),
     `veg_foliage_cor.png` e `veg_atlas_cor.png` (2048²; **16 MB de VRAM cada sem compressão**, ~5 MB em
     ETC2 com mips) e `rocha.png`.
   - Economia: ~8–10 MB no APK e **~60–80 MB de VRAM**, que é a principal folga para chegar nos 150 MB.
   - Dono: arte de cenário/mapa.
4. **GLB de personagens com 1,3–2,1 MB cada.**
   - Ligar `animation/compression` no import.
   - Avaliar `meshes/create_shadow_meshes = false`, já que os personagens não lançam sombra no celular.
   - Reduzir as texturas embutidas a 1024 ou extraí-las em ETC2.
   - Economia estimada: 30–40 % de 38 MB.
5. A **build release** troca `libgodot` e `libterrain` de *debug* pelos de *release* (−5 a −8 MB) e tira o
   `.idsig`.

Estimativa com 1 + 2 + 3 + 5: **~80–85 MB**.

Propostas para o desempenho (B4), da maior economia para a menor:

- **No celular, as luzes omni de `ObjetosMata` e `Luzes` devem virar emissivo + luz falsa.**
  - Teto de 2 omni ativas perto do herói.
  - Cada omni no Compatibility dobra o custo dos objetos que ela toca.
- **Juntar as 185 malhas de `ObjetosMata` em MultiMesh por tipo**, ou em uma malha por célula, com
  `visibility_range`.
- **Na vegetação, usar células maiores no celular** (64 m em vez de 48 m), para cair de ~2,8 k para < 1 k
  nós MultiMesh.
- Limitar as vistas de atores a 12 a toda taxa (DoD P7).

## 6. Como repetir (um comando)

```bash
lamina-godot/tools/qa/smoke.sh
```

O padrão faz cinco etapas:
1. abre o projeto;
2. roda os testes;
3. roda o jogo em prova e jornada com celular=1, 120 quadros e teto de 480 s;
4. roda o robô da M1 nas sementes 1–3;
5. grava o resumo em `production/qa/metricas/<data-hora>/resumo.json`. O código de saída é 0 se tudo
   passou.

Variações:

```bash
MODOS=prova QUADROS=30 PULAR_TESTES=1 PULAR_ROBO=1 lamina-godot/tools/qa/smoke.sh   # só métricas (~10 min aqui)
SEMENTES=1,2,3,4,5 lamina-godot/tools/qa/smoke.sh                                   # DoD J1
APK=1 lamina-godot/tools/qa/smoke.sh                                                # + APK debug e apksigner
```

Com a máquina carregada, cada quadro leva segundos. Use `QUADROS` pequeno: as contagens se estabilizam em
~10 quadros. O robô leva ~3–8 min por semente.

Medição no celular real: `lamina-godot/tools/qa/perfil_android.md`.

## 7. O que ficou por fazer

- Terminar a rodada do robô com as sementes 1–5 e a regra S3 nova. Ela está rodando; ler `robo-prova.json`.
- Não rodei o `smoke.sh` completo de ponta a ponta numa execução só. Cada etapa foi rodada separada e
  validada.
- Não fiz o vídeo Movie Maker (J6).
- Não fiz o teste de 10 mortes sem vazamento (S4).
- Falta confirmar B5 em execução.
- Não medi num celular real.

## 8. Adendo — robô da prova, sementes 1–5, regra S3 nova (`metricas/20261219-base/robo-prova.json`)

Esta rodada usou o código e os dados do fim da tarde. Outras frentes mudaram coisas no meio: surgiu uma
Pedra nova em (59, 102), e por isso não dá para comparar direto com a rodada 1.

| Semente | Chegou à Torre | Tempo até a Torre | Mortes | Morte sem volta à Pedra | Tempo parado fora de luta |
|---|---|---|---|---|---|
| 1 | **não** | — | 8 | 0 | 335 s |
| 2 | sim | 1365 s | 7 | 0 | 857 s |
| 3 | sim | 1550 s | 7 | 0 | 968 s |
| 4 | sim | 1449 s | **9** | 0 | 909 s |
| 5 | sim | 1269 s | 8 | 0 | 810 s |

Resumo:
- Chegaram **4 de 5**. O DoD J1 pede 5 de 5.
- Média de **7,8 mortes** por partida. A semente 4 passou do limite de 8 mortes do DoD.
- Em todas as sementes, cada morte terminou com volta à Pedra.

### B9 (S2, mapa/navegação ou IA do robô) — semente 1 presa perto do início
- **Onde:** em (−11.4, −181.0), a uns 11 m do início.
- **O que acontece:** primeiro o robô fica em `guardBroken`, de t = 299 s a 438 s. Depois fica em `move` sem
  sair do lugar até t = 2400 s.
- **Repro:** `godot --headless --path lamina-godot -s tools/qa/robo_prova.gd -- sementes=1 max=2400`.

### B1 continua aberto
O robô ainda passa ~800–970 s em `descanso` nas Pedras. Descontado esse tempo, a ida até a Torre leva
~8–10 min.
