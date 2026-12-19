# Quadro de tarefas — Fatia Jogável da M1

> **Dono:** Direção. **Revisão 4:** 2026-12-19, sobre o commit `cbf220b`.
>
> **Referências:**
> - plano: `production/direcao/plano-fatia-jogavel.md` (etapas A→D);
> - regras e donos de arquivo: `production/direcao/regras-agentes.md`;
> - régua: `missao1-pronto.md`.
>
> **BRIEF congelado.** Nada entra fora da fatia até o D2.
>
> **Estados:** a fazer · fazendo · entregue (a Direção ainda não testou) · **APTO** / **NÃO APTO** · estacionada.
> Uma entrega só vira APTO com **evidência**: testes verdes + capturas ou vídeo + métricas quando houver. Sem evidência, é NÃO APTO.

## Caminho crítico da fatia

```
A2 cena abre a Mata Sem Volta + B1/B3 ──► B1 cortes do celular (≤200 dc / ≤400 mil pol.) ──► C1 combate ligado na cena ─┐
   (Mapa)                                    (Testador + Mapa + Animador)                     C2 golpe e clipe no tempo ─┴──► D1 APK + vídeo + auditoria 2
A1 plano do celular ─► B1                                                                       (Animador + Mestre)            (Testador + Direção)
A3 golpes na sim ─► A4 clipes ─► C2
```

Hoje o gargalo é o **A2**: a QA ainda mede na `floresta`.

## Etapa A — Base sólida

| # | Dono | Critério de aceite (Direção) | Estado | Evidência / nota da Direção |
|---|---|---|---|---|
| A1 | Testador | `production/qa/plano-celular.md` com a conta de draw calls, primitivas e memória **por categoria**, medida na Mata Sem Volta (modo celular, 3 trechos), e a ordem dos cortes com o ganho esperado de cada um | a fazer | O arquivo ainda não existe. A base atual (`20261219-base`) foi medida na `floresta`, então não serve |
| **A2** ⛓ | Mapa | (1) Log `região: res://data/mata_sem_volta` + `prova: ... (real)`; `dados_m1_provisorio.json` apagado com o OK do usuário. (2) B1: a Pedra acende, sem repor inimigos. (3) B3: a semente 3 passa por (−64, 67). (4) O robô chega ao fim do trecho da fatia nas sementes 1–3. (5) Capturas da orla de bambu e da mata velha | fazendo | O `236f01a` (renascer sem santuário) cobre só parte do B1: falta a prova de que a Pedra **acende** |
| A3 | Mestre de Combate | N19, N20 (entrada nova), N22, E1, E2, E4, E5 e E6 na sim, cada um com teste; cada golpe perigoso emite `preparo` ≥ 0,35 s antes (≥ 0,5 s no arqueiro); tabela de campos e tempos entregue ao Animador; paridade regerada | fazendo | `combate_m1.gd` e `test_m1.gd` existem, mas não estão commitados |
| A4 | Animador | Mortos da Mata (GLB ≤ 3 superfícies, ≤ 6 mil tri, `mtGrab` legível nos 0,58 s) + reações (frente, costas, pesado, quebra, queda, morte) para humanos, lobo e javali; tiras `anim-*.png`; `--quit` sem `Failed loading` depois do `--import` | fazendo | — |
| A5 | Testador | Árvore sem mudança órfã: lista do que fica e do que sai em `audio/*` (177 arquivos M) e nos diffs da Cena (`game/*`), **aprovada pelo usuário** antes de qualquer reversão | a fazer | Proibido usar `git checkout`/`reset` sem o OK do usuário (regras §1.5) |
| — | Sessão principal | Cérebro dos Mortos (posto 9 m, 1 ataca por vez, volta a 20 m sem curar) | **APTO (só a sim)** | Suíte de 19/12 com `bc9ea59`: **68 testes, 0 falhas**; os 3 testes dos Mortos passam. Falta a parte visual (A4) |

**Alerta da suíte:** `test_json_real_v2` levou **133 s**, e a suíte toda 249 s. A DoD pede ≤ 180 s.
**Ordem para a sessão principal:** separar o robô completo do teste rápido (ex.: `-- rapido`), mantendo o
completo no smoke do Testador.

## Etapa B — Leve no celular

| # | Dono | Critério de aceite (Direção) | Estado |
|---|---|---|---|
| **B1** ⛓ | Testador (motor) + Mapa (cenário) + Animador (LOD) | No modo celular, nas 2 zonas e no pior trecho (luta com ≥ 8 atores): draw calls p95 ≤ 200, primitivas p95 ≤ 400 mil, memória de vídeo ≤ 150 MB. Tabela antes/depois **por corte** e capturas antes/depois no mesmo ponto. O robô ainda chega ao fim. Hoje: 1.133–1.363 e 1,5–1,7 milhão | a fazer |
| B2 | Testador | Preset baixo/médio/alto; limite de 30 fps; painel de medição escondido (gesto) funcionando **no APK** (captura do painel) | a fazer |
| B3 | Mapa | Paredes do labirinto em faixas de tronco (MultiMesh); só o cenário fica em ≤ 150 draw calls e ≤ 300 mil tri | a fazer |

## Etapa C — Combate junto na tela

| # | Dono | Critério de aceite (Direção) | Estado |
|---|---|---|---|
| **C1** ⛓ | Testador | Variante do □, situação, reação e evento dos Mortos tocam o clipe certo. **Vídeo de 1 min** de luta (robô ou roteiro): 0 repetições seguidas do □ e nenhum evento da sim sem clipe (log vazio) | a fazer |
| **C2** ⛓ | Animador + Mestre | No vídeo a 30 q/s, o quadro de impacto do clipe bate com o `ativo` da sim ±1 quadro. Cada aviso aparece a 8 m com linha ≥ 3 px ou brilho ≥ 24×24 px, passa no teste de cinza, e o vermelho saturado fica só para «não dá para aparar» | a fazer |
| C3 | Testador | Câmera: < 2% dos quadros com > 25% da tela coberta por tronco ou raiz a < 1 m; alvo visível em ≥ 95% dos quadros de luta; 3 capturas em trechos estreitos | a fazer |
| C4 | Testador | Som mínimo tocando no jogo (golpe, aparo, passo, dor, morte, ambiente), sem retrabalho; vídeo com áudio de −16 a −13 LUFS | a fazer |

## Etapa D — Fatia na mão do usuário

| # | Dono | Critério de aceite (Direção) | Estado |
|---|---|---|---|
| **D1** ⛓ | Testador + Direção | APK ≤ 150 MB instala; vídeo da jogada da fatia (largada → 2 Pedras → Torre provisória); smoke verde; **auditoria 2** da Direção com veredito por área contra a DoD, restrita à fatia | a fazer |
| D2 | Usuário | Joga no celular dele; o feedback vira a lista da próxima rodada | a fazer |
| D3 | Direção + sessão principal | Descongelar o escopo nesta ordem: zonas restantes → ciclo do dia → mais criaturas → resto | a fazer |

## Estacionado até depois do D2 (nada descartado)

- **Mapa:** as 6 zonas além de bambu e mata velha (MAP-02, MAP-10), o ciclo do dia (MAP-07), a noite (MAP-11), mais criaturas e postos (MAP-03, MAP-12) e o `missao.md` completo (MAP-05).
- **Combate:** golpes-assinatura dos rivais e arquétipos (MC-02), combos novos (MC-04), N21/N23/N24/N27, E3/E7/E8/E10/E11/E12 e criaturas além de lobo e javali (aranha, víbora, urso, centopeia).
- **Animação e efeitos:** ANI-09 (efeitos completos) e as variações dos Mortos além de 1.
- **Som:** retrabalho, sons de aviso, ambiente por zona e hora (SOM-01…04). Só o som mínimo entra (C4).
- **Testes de sim da auditoria:** PRI-01 entra **só** `test_largada_justa`, junto do A2. O resto fica para depois.

## Vereditos da Direção (registro)

| Data | Entrega | Veredito | Motivo / ordem |
|---|---|---|---|
| 19/12 | Auditoria 1 (estado geral) | NÃO APTO | `auditoria-1.md` |
| 19/12 | Mortos da Mata na sim (`7cd9b18`) | NÃO APTO | `test_morto_guarda_o_posto` falhou («olham para onde o posto aponta») |
| 19/12 | Correção dos Mortos (`bc9ea59`) | **APTO (sim)** | 68/68 verdes. A parte visual segue no A4 |
