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
| A1 | Testador | `production/qa/plano-celular.md` com a conta de draw calls, primitivas e memória **por categoria**, medida na Mata Sem Volta (modo celular, 3 trechos), e a ordem dos cortes com o ganho esperado de cada um | **APTO com ressalvas** | Números conferidos pela Direção (largada: 754 dc / 1,12 mi / 169 MB, contra os 879 / 1,23 mi / 157 MB do plano; mesma ordem de grandeza). As ressalvas estão no registro abaixo |
| **A2** ⛓ | Mapa | (1) Log `região: res://data/mata_sem_volta` + `prova: ... (real)`; `dados_m1_provisorio.json` apagado com o OK do usuário. (2) B1: a Pedra acende, sem repor inimigos. (3) B3: a semente 3 passa por (−64, 67). (4) O robô chega ao fim do trecho da fatia nas sementes 1–3. (5) Capturas da orla de bambu e da mata velha | **APTO com ressalvas** (só o mapa) | CEN-01 conferido: `prova: ... (real), região mata_sem_volta`. `santuarios: []`. O teste da Pedra acesa existe, mas no fixture (ver registro) |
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
| 19/12 | **A2** Mapa (não commitado) | **APTO com ressalvas** (parte do mapa) | Detalhes logo abaixo |
| 19/12 | **A1** plano do celular | **APTO com ressalvas** | Detalhes logo abaixo |

### A2 — Mapa + Ambiente: **APTO com ressalvas** (só a parte do mapa)

**Evidência própria:**
- Rodei a cena com `medir_m1` no modo celular. O log diz `prova: missão m1.prova v2.0 (real), região mata_sem_volta` e `região: res://data/mata_sem_volta`.
- O cenário tem 776 nós e 11.945 plantas, com carga de 0,9 s.
- `regiao.json` tem `santuarios: []`.
- Capturas: `direcao-a2-largada.png` e `metricas-a2-largada.json`.

**Bom:** a orla de bambu se lê como zona própria e a cena terminou em `prova=fim`.

**Ressalvas** (viram ordens; não bloqueiam o fechamento do A2):
1. **Teste da Pedra (Mestre).** `test_pedras_em_qualquer_ordem_e_portao_do_fim` prova `tocarPedra` e `acesa` **no fixture**, mas não prova duas coisas:
   - que **os inimigos não voltam**;
   - que funciona **no `m1_prova.json` real** (onde estava o bug B1).

   Ordem: um teste novo no JSON real que teleporta para `pd1`, aperta Usar, confere `acesa`, roda 30 s e confere que o número de inimigos vivos a < 30 m não aumentou.
2. **Turba na largada (B7)** continua: no meu teste o herói levou dano aos 3 s, com ~14 guerreiros juntos (`direcao-a2-largada.png`). Hoje o B7 está com **dois donos** (o Mapa no spawn e o Mestre na regra). É preciso escolher **um**. A Direção propõe o Mapa, que tira os corredores com `largada > 0` de perto do portão (dado), e o Mestre só se o dado não bastar.
3. **Capturas** feitas uma geração antes dos dados finais. `m1-cena-nevoa.png` mostra a câmera dentro do bambu (tela coberta) e `m1-cena-torre.png` não mostra a torre. Ordem: refazer as 9 capturas com os dados finais e a Torre provisória visível de perto e de longe.
4. **Duração caiu:** o robô chega em 482 s (8 min). Para a fatia serve; para a M1 inteira, não. Fica registrado.
5. **Escopo:** gerar as 8 zonas e os 9 postos **como dados** é aceitável só se não custar nada. A fatia precisa de um **corte em dados** (ex.: `fatia: {"ate": "pd2"}`) que não carregue a vegetação, os atores nem os objetos além da Pedra 2. Hoje o cenário carrega a região inteira e a sim cria 135 atores. Esse corte entra no B1 e é do Mapa.
6. `game/teste/dados_m1_provisorio.json` continua no disco. Apagar só com o OK do usuário (lista do A5).

### A1 — Plano do celular: **APTO com ressalvas**

**Credibilidade:** os números batem com a minha medição independente (754 contra 879 draw calls e 1,12 contra 1,23 mi; a diferença vem da posição e do número de atores). A divisão por categoria, com a cena congelada e escondendo ramo por ramo, é o método certo. A conta da CPU (7,1 ms/passo, 2 passos por quadro) está correta e é o achado mais importante.

**O que falta no plano** (ordens ao Testador, para somar ao `plano-celular.md`):
1. **Engasgos por compilação de shader.** No Compatibility/Android, cada material novo compila na primeira vez que aparece (golpe, sangue, Morto, efeito). O plano não trata hitches > 100 ms. Ordem: aquecer os shaders na tela de título (desenhar cada material uma vez fora da câmera) e medir no APK os quadros > 100 ms nos primeiros 2 min.
2. **Preenchimento (overdraw).** O bambu e a folhagem perto da câmera cobrem a tela inteira com alfa (`m1-cena-nevoa.png`). No celular, fill-rate pesa mais que draw call. Ordem: medir com `debug_draw = OVERDRAW` nos 5 trechos e cortar a folhagem a < 1,5 m da câmera.
3. **AnimationTree por ator.** O custo de CPU das vistas (31–50 ms no xvfb) entra só como suspeita. Ordem: medir o custo por vista e, nos atores a ½ e ¼, **pausar o AnimationTree** em vez de só reduzir a taxa.
4. **Dono único do B7** (ver A2): o plano manda o mesmo bug para a Sim e para o Mapa.
5. **Sono dos atores (passo 10):** mais da metade dos 7 ms vem de atores fora da fatia. O corte da fatia (A2, ressalva 5) ajuda já, sem mexer na sim. Medir os dois separados.
6. **Partículas:** o orçamento do art bible é ≤ 300 na tela. Medir na luta com sangue e folhas.
7. **Perfil `alto` do 17 Ultra:** ≤ 600 dc está bom, mas o **piso continua sendo a régua da fatia**. O APK do D1 sai no perfil `medio`, e o usuário escolhe o `alto` no menu.

Passos sem risco (1, 3, 5, 7, 8, 9, 11): pode seguir. O passo 13 só com o OK do usuário.

