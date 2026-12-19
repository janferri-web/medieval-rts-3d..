# Auditoria 1 da Direção — Missão 1 «A Mata Sem Volta»

> **Data:** 2026-12-19. **Base:** commit `1a7db8a` mais o trabalho não commitado das frentes.
> **Régua:** `production/direcao/missao1-pronto.md` (rev. 2, sem pressa).
> **Veredito geral: NÃO APTO.** O que existe é uma boa **simulação** da M1 rodando sobre o mapa errado e
> com dados provisórios.
> - Não há labirinto.
> - A largada joga o jogador numa turba.
> - O desempenho no modo celular está **6,8× acima** do orçamento de chamadas de desenho (1.363 contra 200).
> - O escopo de golpes e animações cresceu além do que dá para entregar com qualidade.
>
> Nada aqui é desmerecer: a sim e os testes estão sólidos. Mas a M1 ainda não existe como jogo.

## 0. O que foi testado (reprodutível)

| Teste | Comando | Resultado |
|---|---|---|
| Suíte | `godot --headless --path lamina-godot -s tests/rodar.gd` | 1ª rodada (antes do `1a7db8a`): **54 testes, 11 falhas** (`test_prova.gd` todo vermelho; fixture v2 contra teste v1). 2ª rodada (depois): **59 testes, 0 falhas**, 91,7 s. `test_json_real_se_existir` agora diz «`m1_prova.json` ainda é v1: pulado» |
| Parse | `godot --headless --path lamina-godot --quit` | Sem `SCRIPT ERROR`. Durante a rodada, **24 `ERROR: Failed loading resource`** (`heroi.glb`, `shinobi.glb`, `samurai.glb`, texturas `mat_cor_*`, `*_orm`...). A causa: os GLB estavam sendo reexportados por outra frente ao mesmo tempo (arquivos de 17:07, `.import` de 17:08). Os atores viraram **cápsulas brancas** (`direcao-execucao-capsulas.png`). Na rodada seguinte, já com o cache refeito, os erros sumiram |
| Robô da prova (sim) | `test_robo_da_prova_chega_ao_fim` | Chega à torre em **213 s de jogo**, com 1 morte, no fixture de 16 nós. O alvo é **20–30 min**: hoje há **~7× menos conteúdo** que o necessário |
| Tela + métricas | `production/direcao/ferramentas/rodar_medicao.gd` (xvfb, llvmpipe, 1280×720, robô da jornada dirigindo) | Modo `celular = true`, com os GLB reais e 119 atores no mundo: **draw calls p50 1.345 / p95 1.363**, **primitivas p95 1,68 milhão**, memória de vídeo 269 MB (`metricas-celular-real.json`). Uma rodada anterior, com cápsulas no lugar dos GLB, já dava 631 draw calls só de cenário. Tempo de quadro no llvmpipe (133 ms) **não vale** para o celular |
| Vídeo | `video-heroi-lutando-v2.mp4` (16 s, 30 q/s; mosaico em `direcao-video-v2-mosaico.png`) | Modo jornada, não a M1. A floresta aparece **aberta** (campos e trilhas largas), o oposto de labirinto. Ainda aparecem marcas 2D sobre o inimigo (círculo/estrela amarela) e respingos vermelhos chapados |
| Capturas da direção | `production/qa/evidence/direcao-*.png` | Largada com 12–14 guerreiros juntos (`direcao-largada-turba*.png`). Câmera atrás de uma raiz gigante que cobre 60% da tela (`direcao-camera-raiz-placeholder.png`). Parede de rocha com textura esticada (`direcao-parede-rocha-esticada.png`) |

## 1. Veredito por área

| Área | Veredito | Resumo |
|---|---|---|
| Mapa / labirinto | **NÃO APTO** | `data/mata_sem_volta/` **não existe**. A ferramenta `tools/mata_sem_volta/*.py` existe, mas ainda não gerou nada. `m1_prova.json` real ainda é **v1** (`regiao: floresta`, marcos em ordem, sino, 11 `cenas` de diálogo). `design/missao1/missao.md` ainda descreve a v1 («Prova da Floresta», 3 marcos, sino). Tudo roda na Floresta dos Antigos, que é aberta |
| Simulação e IA | **APTO COM RESSALVAS** | 17/17 testes da prova, com pedras, enfeitiçadas, 6 criaturas, perigos, rendição/fuga e `semPressa`. As ressalvas: o fixture é pequeno (16 nós); não há teste de ritmo de encontros nem de «largada justa»; `jogo.gd` com `robo = true` no modo prova chama `bot.jogar(w)` num `BotJornada`, que não tem esse método, e quebra |
| Combate e sensação | **NÃO APTO (perto)** | Os P1 de câmera foram aplicados (`camera_jogo.gd`: fov 47, dist 3,9, duelAngle 0,70), assim como a cunha de ameaça (`hud._atualizar_ameacas`) e as gotas de sangue. Falta: aviso na **largada**, vibração (`vibrate_handheld` não existe no código), rastro e hit-stop sem prova retida. A tabela de avisos (§2.9) tem conflito de cores |
| Criaturas | **NÃO APTO** | Os 6 GLB existem e são leves (378–1.918 tri, 1 material, 4–10 clipes), mas o **estilo low-poly facetado e chapado** destoa dos humanos (texturas PBR, `_orm`, normal). Escala do lobo suspeita na captura `m1-personagens-monstros.png`. Nenhuma captura de criatura **lutando no mapa** |
| Guerreiros rivais | **NÃO APTO** | Dados e visuais por clã existem (`visual_rivais.json`, 10 rivais), mas sem rota (os dados provisórios só têm `x/z`) eles ficam parados em fila 21 m à frente da largada e atacam juntos |
| HUD / UX no toque | **APTO COM RESSALVAS** | A caixa de diálogo saiu da M1 (`prova_cena.gd`: «Sem falas e sem texto»), e a bússola apareceu. Pendências: `hud.gd` ainda tem «Morte» / «O caminho recomeça no último santuário», banner e toasts (precisa `sem_texto = true` garantido na M1); `ui.vaga`/`ui.falha` sobram no som; letterbox da execução fica por baixo dos botões |
| Visual | **NÃO APTO** | A cena da largada é **escura demais**: o herói de armadura escura some contra o sub-bosque escuro (falha no teste de cinza do art bible §6). Câmera sem colisão com raízes. Rocha com UV esticado. Não existe nenhum elemento de labirinto para avaliar |
| Som | **NÃO APTO (integração)** | Os arquivos são bons como base: 57 eventos e 2,75 MB, o mp3 de amostra fica em −14,9 LUFS integrado com pico −0,8 dBTP, e o `teste_som` passa. Mas o `project.godot` **não tem o autoload `Som`**, e `jogo._som()` continua um stub vazio, ou seja, **o jogo não faz nenhum som**. Por decisão do usuário, a direção só julga gravado **dentro do jogo**. Também faltam os sons dos **avisos**: preparo do golpe vermelho, corda do arco (E2), rugido de fúria (E1), facão no alto (E9) e redemoinho (E11) |
| Desempenho Android | **NÃO APTO** | Draw calls p95 **1.363** contra 200 no modo celular (≈630 só de cenário e ≈730 dos atores), primitivas p95 **1,68 mi** contra 400 mil, vídeo 269 MB contra 150 MB. O cenário é a floresta inteira (5.636 nós, 15.598 plantas). Ainda não houve nenhuma medição em aparelho real |
| Estabilidade | **APTO COM RESSALVAS** | A suíte está verde e o parse limpo. Os riscos são de **processo**: (a) reexportar GLB sem rodar `--import` quebra todo mundo por alguns minutos; (b) a cena e a sim mudaram de contrato no meio da auditoria (a 1ª suíte deu 11 falhas) |
| Jogada completa | **NÃO APTO** | Não dá para jogar a M1 do cartão à torre no mapa certo. O robô da cena não sai da largada em 30 s de jogo (preso na turba) |

## 2. Os problemas mais graves, em ordem

Cada item é uma **ordem de retrabalho** pronta para encaminhar. Formato: **Frente · Arquivo(s) · O que
está errado · O que se espera · Como verificar.**

### 1. Não existe labirinto (bloqueia tudo)
- **Frente:** Labirinto.
- **Arquivos:** `lamina-godot/data/mata_sem_volta/**`, `lamina-godot/data/missoes/m1_prova.json`,
  `design/missao1/missao.md`.
- **Errado:** a região não foi gerada; o JSON real é v1 com `cenas` de diálogo, `sino` e `marcos`; o GDD é v1.
- **Esperado:**
  - rodar `tools/mata_sem_volta` e gerar `regiao.json`, `bloqueio.u8`, `cenario.json` e `ambiente.json`;
  - reescrever `m1_prova.json` em v2 (`semPressa: true`, `fim` = Torre Final, `grafo`, ≥ 3 `enfeiticadas`, 4 `marcosAltos`, rotas de nós para **todos** os 10 rivais e os 24 candidatos, `perigos` com os 10 tipos), **sem** `cenas`, `vagas`, `sino` ou `marcos`;
  - reescrever `missao.md` para a v2.
- **Verificar:**
  - `test_json_real_v2` passa **com o arquivo real** (não pulado);
  - o log do jogo diz `prova: ... (real), região mata_sem_volta` e `região: res://data/mata_sem_volta`;
  - o validador T-dados imprime M2–M5 e M9 (`missao1-pronto.md` §1), com fluxo ≥ 3, ≥ 6 becos, ≥ 3 laços e rota principal de 1.200–1.800 m;
  - entregar `design/missao1/mapa-labirinto.png` com a rota principal, os becos e as enfeitiçadas marcados.

### 2. A M1 tem ~7× menos conteúdo que o alvo
- **Frentes:** Labirinto + Simulação.
- **Arquivos:** `m1_prova.json`, `tests/test_prova.gd`.
- **Errado:** o robô termina em 213 s de jogo. O alvo do BRIEF é de 20–30 min com 2–4 mortes.
- **Esperado:** densidade de encontros pela fórmula da rota principal, com 1 encontro a cada 20–40 s de caminhada (≈ 100–150 m de trilha a 5 m/s). Isso dá **≥ 25 encontros** na rota principal, mais becos e laços.
- **Verificar:** novo teste `test_robo_medio_duracao` (semente 1–3, com erros injetados: 2 becos e 1 enfeitiçada) deve dar 20–30 min de jogo e registrar ≥ 25 eventos de encontro, com nenhum vazio > 60 s (C2, J2, J4).

### 3. Desempenho: 1.363 chamadas de desenho no modo celular (6,8× o orçamento)
- **Frentes:** Cena e HUD (com a Labirinto e o technical-artist).
- **Arquivos:** `game/cenario_floresta.gd`, `game/mundo/capim_perto.gd`, `data/mata_sem_volta/ambiente.json`, `game/vista_ator.gd`.
- **Errado:** com os GLB reais, p95 de 1.363 draw calls e 1,68 milhão de primitivas (orçamento: 200 e 400 mil), com 119 atores no mundo. Com cápsulas no lugar dos personagens, o p95 era 631, então o cenário sozinho já passa 3× do orçamento e os atores somam mais ≈730. Os personagens humanos têm vários materiais/superfícies cada (`heroi.glb` tem 4,2 MB).
- **Esperado:**
  - p95 ≤ 200 com `celular = true` no pior trecho (luta com 12 atores);
  - mais detalhes: a vegetação em MultiMesh por célula de 40–64 m, com `visibility_range` para LOD;
  - no celular, cortar sombra de sub-bosque e capim;
  - vistas de ator só a ≤ 40 m e no máximo 12 animando a toda taxa (P7);
  - personagens humanos com ≤ 3 superfícies (atlas único por modelo) e LOD a > 15 m;
  - o labirinto ajuda: com paredes de mata densas, dá para usar um `visibility_range` agressivo (≤ 90 m) atrás da névoa de 150 m... ou trazer a névoa para 90–110 m no celular.
- **Verificar:** `xvfb-run ... rodar_medicao.gd -- <saida> 12 1` → `direcao-metricas-celular.json` com `draw_calls_p95 ≤ 200` e `primitivas_p95 ≤ 400000`, nos 3 pontos: largada, enfeitiçada e arena da centopeia. Depois, **medição no aparelho** (P1/P2).

### 4. A largada é uma turba de 12–14 guerreiros
- **Frentes:** Cena e HUD (dados provisórios) + Simulação.
- **Arquivos:** `game/teste/dados_m1_provisorio.json`, `sim/jornada/cerebros_prova.gd`.
- **Errado:** 24 candidatos em fila a `z = -165`, 21 m à frente do início, sem rota. Todos acordam e atacam o jogador nos primeiros 5 s (`direcao-largada-turba.png`, `direcao-largada-turba-2.png`). Ninguém aprende a lutar assim, e não é «correr de verdade».
- **Esperado:** cada candidato com `rota` de nós e portão de entrada **diferente** (BRIEF §1). Nos primeiros 45 s, no máximo 1 encontro com ≤ 2 inimigos (R8). Candidatos em duplas/trios que **brigam entre si** (R5) antes de olhar para Haruki.
- **Verificar:** um teste novo, `test_largada_justa`, que conta os inimigos acordados a < 15 m de Haruki parado no início por 45 s (≤ 2). Mais uma captura `m1-largada.png` aos 10 s sem nenhum inimigo a < 10 m.

### 5. O jogo não tem som
- **Frente:** Som (agora dona da integração).
- **Arquivos:** `project.godot` (`[autoload]`), `game/jogo.gd` (`_som`), `game/prova/*.gd`, `audio/eventos.json`.
- **Errado:** não há autoload `Som`, e `_som()` está vazio. Faltam os eventos de **aviso**, e sobram `ui.vaga` e `ui.falha` (não existem mais na M1 sem pressa).
- **Esperado:**
  - autoload registrado e todos os ganchos da tabela §5.2 de `som-missao1.md` ligados;
  - eventos novos: `aviso.vermelho` (golpe que não se apara, 0,35 s antes), `arco.tensao` (corda, E2), `furia.rugido` (E1), `gigante.ergue` (E9), `folhas.redemoinho` (E11), `flecha.voo` e `flecha.crava`;
  - remover `ui.vaga` e `ui.falha`;
  - trocar o grunhido do herói, o javali e o urso, e dar «abelhas individuais» ao enxame (pontos fracos que o usuário mandou eliminar).
- **Verificar:** vídeo Movie Maker **com áudio** (`--write-movie m1-som.avi`, 90 s: largada, lobo, duelo, arqueiro, enfeitiçada) em `production/qa/evidence/m1-som-jogo.mp4`. Medir com `ffmpeg ebur128`: −16 a −13 LUFS integrado, pico ≤ −1 dBTP, e o aviso do golpe vermelho ≥ 6 dB acima do leito de luta na janela de 0,35 s. Passada de ouvido num alto-falante de celular registrada em `design/audio/som-missao1.md` §7.

### 6. O escopo de golpes e animações estourou (estilos-luta §2.8 + §2.9)
- **Frente:** Estilos de luta (com Golpes/combos e o technical-artist).
- **Arquivo:** `design/gdd/estilos-luta.md`.
- **Errado:** §2.8 lista ≈75 linhas de clipes, e §2.9 soma mais 9 P1 + 8 P2 + 6. Não há animador: os clipes saem de `coroas/src/lamina/exportar/animacoes.js`. Com ~95 clipes, a qualidade média cai, e a M1 não fecha.
- **Esperado:** um **corte M1** explícito, com no máximo **15 clipes novos** no total, e todo o resto marcado «M2+». A proposta da direção para o P1 da M1:
  - `hrShoulderCharge` (N20, com outra entrada: ver o item 7);
  - `hrGroundStab` (N19);
  - `xxLaunchLand` + `xxGetUp` (E5/R3, que destravam N19 e N20);
  - `xxKneelYield` (rendição, já está na sim);
  - `xxStuckBlade` (E9, gigante preso);
  - `mzLeafVanish` (E11, fuga da Mizuchi);
  - `swStrafeL/R` + `swGuard` reexportados (custo zero);
  - de 1 a 3 golpes-assinatura de rival, **só para os 4 rivais que o jogador certamente encontra** na rota principal.
  - **Fora da M1:**
    - N21, porque o arco contradiz o BRIEF §1 (Haruki entra só com a espada);
    - N24 e N27;
    - E3 e E12, o clã Kasaori com guarda-chuva e disco: é um clã, duas armas e uma física de fio novos, puro escopo;
    - E10, a meia-lua, que é um projétil novo e entra como P2 só se sobrar tempo.
- **Verificar:** §2.9.3 e §2.8 reescritas com a coluna «M1 / M2+». A soma dos clipes M1 ≤ 15 sai num `grep -c` da tabela M1.

### 7. N20 (Investida de Ombro) colide com a defesa no toque
- **Frente:** Estilos de luta + Golpes/combos.
- **Arquivos:** `design/gdd/estilos-luta.md` §2.9.1, `game/toque.gd`.
- **Errado:** «○ segurado + avanço do analógico» é exatamente **andar defendendo**, que já existe (1,8 m/s). O jogador que só quer avançar de guarda solta uma investida.
- **Esperado:** outra entrada **sem ambiguidade**. Por exemplo: **L1 (esquiva) + □ dentro da esquiva**, como cancelamento da esquiva para frente, ou um gesto de **deslizar para frente** sobre □. Escrever a regra de desempate e o tempo de entrada.
- **Verificar:** teste de sim com «○ segurado + analógico para frente por 2 s», que não pode produzir `IO`. Outro teste com a entrada nova produzindo `IO` em ≤ 1 quadro.

### 8. Vermelho demais: os avisos do §2.9 viram ruído no celular
- **Frente:** Estilos de luta (regra) + Cena e HUD (efeito).
- **Arquivos:** `estilos-luta.md` §2.9.2 e §2.9.5, `sensacao-combate.md` §9, `game/efeitos.gd`, `game/hud.gd`.
- **Errado:** usam vermelho ao mesmo tempo:
  - a fúria (E1, rachaduras);
  - a mira (E2, linha);
  - o golpe vermelho (E4);
  - a meia-lua (E10);
  - o disco (E12);
  - a cunha fora da tela (R1);
  - a tela de dano (R6);
  - o cordão do elite (R12);
  - o sangue.

  O art bible §1.3 reserva o vermelho para «dano e perigo». Com 9 sentidos diferentes, o jogador não sabe **qual resposta dar**, e a regra «resposta diferente para cada aviso» morre.
- **Esperado:** uma **tabela de avisos única**, com forma + cor + som + resposta:
  - vermelho saturado = **não dá para aparar** (E4, E10): pular ou esquivar;
  - âmbar/dourado = golpe baixo, pular;
  - branco = dá para aparar (brilho já existente);
  - laranja-brasa com vapor = fúria (E1);
  - linha **branca que fica vermelha** nos últimos 0,2 s = mira (E2);
  - cordão do elite em outra cor (dourado);
  - em todos os casos, sem texto.
- **Verificar:** C10 e C11 da DoD:
  - 1 captura por aviso em `m1-aviso-*.png` a 8 m;
  - medir em px (linha ≥ 3 px, brilho ≥ 24×24 px);
  - teste de cinza `ffmpeg -vf hue=s=0` com diferença de luminância ≥ 0,25;
  - duração ≥ 0,35 s (≥ 0,5 s para o arqueiro) conferida em teste de sim com os eventos `mira` e `preparo`.

### 9. Herói ilegível na mata escura
- **Frente:** Cena e HUD + technical-artist.
- **Arquivos:** `data/mata_sem_volta/ambiente.json`, `game/cenario_floresta.gd` (`luz_heroi`).
- **Errado:** em `direcao-largada-turba-2.png`, o herói (armadura escura) e os inimigos têm o mesmo valor do sub-bosque. Na tela pequena, a luta vira uma mancha.
- **Esperado:** art bible §6, com o herói a ≥ 2 degraus de valor do fundo. Opções: subir `heroi.preenchimento` (0,55 → 0,8), clarear o chão da trilha (luminância 0,25–0,4) e afastar o sub-bosque escuro da trilha (≥ 1,6 m).
- **Verificar:** 10 capturas da rota passam pelo teste de cinza, e um script mede a luminância média do retângulo do herói contra um anel de 40 px em volta (Δ ≥ 0,15).

### 10. A câmera entra em raízes e troncos
- **Frente:** Cena e HUD.
- **Arquivo:** `game/camera_jogo.gd`.
- **Errado:** `direcao-camera-raiz-placeholder.png`: uma raiz cobre ≈ 60% da tela. O `colMin` 1,2 m não trata a geometria do cenário, ou a colisão só olha o terreno. Num labirinto de troncos colados, isso acontece o tempo todo.
- **Esperado:**
  - raycast da câmera também contra as caixas de colisão do cenário (raízes, troncos, rochas, ou o `bloqueio.u8` amostrado);
  - aproximar até 1,2 m;
  - abaixo disso, desbotar a malha que oclui (dither) em vez de entrar nela.
- **Verificar:** um teste que percorre a rota principal com o robô e mede a fração de quadros com > 25% da tela coberta por geometria a < 1 m da câmera (deve dar < 2%). Mais 3 capturas em trechos estreitos.

### 11. Os dados da cena e da sim divergem; o robô quebra no modo prova
- **Frente:** Cena e HUD.
- **Arquivos:** `game/jogo.gd` (linha ~287), `game/teste/dados_m1_provisorio.json`.
- **Errado:**
  - com `robo = true` e `modo = "prova"`, roda `bot.jogar(w)` num `BotJornada` (que só tem `passo()`) e quebra;
  - a cena usa dados provisórios sem grafo (só `x/z`), enquanto a sim usa o fixture com grafo: a cena não testa o que a sim testa.
- **Esperado:**
  - no modo prova, usar `bot.passo()`;
  - apagar `dados_m1_provisorio.json` assim que o item 1 entregar o JSON real;
  - até lá, a cena carrega o **mesmo** `tests/dados/m1_fixture.json` que a sim.
- **Verificar:** `rodar_prova.tscn` com `robo = true` roda 120 s sem `SCRIPT ERROR` e com o herói a > 100 m da largada.

### 12. Criaturas com outra linguagem visual e sem captura em luta
- **Frente:** Criaturas e guerreiros (arte).
- **Arquivos:** `coroas/src/lamina/exportar/monstros.js`, `assets/personagens/monstros/**`.
- **Errado:**
  - facetado low-poly e cor chapada, ao lado de humanos com textura PBR;
  - o lobo parece pequeno demais ao lado do urso (`m1-personagens-monstros.png`);
  - as pernas da aranha são cilindros finos e brancos, que vão sumir na névoa clara e piscar (aliasing) no celular.
- **Esperado:**
  - normais suavizadas;
  - textura de pelagem/quitina de 256–512² com variação (não só paleta);
  - escala pela tabela K4 da DoD;
  - pernas da aranha ≥ 6 cm de espessura, com cor escura contra a névoa;
  - 1 captura **no mapa, em luta com Haruki**, para cada criatura.
- **Verificar:** `m1-personagens-escala.png` com o herói ao lado de cada criatura (medir em px a altura do ombro contra a altura do herói), mais 6 capturas `m1-luta-<criatura>.png`. Passa no teste de cinza.

### 13. Texto que sobrou no HUD do jogo
- **Frente:** Cena e HUD.
- **Arquivos:** `game/hud.gd`, `game/prova/hud_prova.gd`.
- **Errado:** `hud.gd` desenha «Morte», «O caminho recomeça no último santuário», `_banner`, `_local` e toasts quando `sem_texto` é falso. Hoje o subtítulo do cartão vem dos dados.
- **Esperado:**
  - no modo prova, `sem_texto = true` fixo;
  - morte = fade para preto + som, sem frase;
  - os rótulos «L1 Esquiva» e «R1 Mira» podem ficar, mas «Mira» não faz sentido sem arco: trocar por «Foco» ou tirar.
- **Verificar:** teste que conta chamadas de `_texto`/`draw_string` por quadro no modo prova, fora dos 2 cartões e dos rótulos fixos, com resultado 0 (C3, H1).

### 14. Ritmo de encontros e mortes justas sem medição
- **Frente:** Simulação.
- **Arquivo:** `tests/test_prova.gd`.
- **Errado:** não existe teste para C2 (20–40 s entre encontros), C8 (dano fora da tela sem aviso), J3 (sem armadilha no retorno à Pedra) e J5 (criaturas voltam aos poucos).
- **Esperado:** 4 testes novos com semente fixa, rodando sobre o JSON real.
- **Verificar:** os nomes `test_ritmo_de_encontros`, `test_sem_dano_sem_aviso`, `test_retorno_sem_emboscada` e `test_criaturas_voltam_aos_poucos` aparecem verdes no `rodar.gd`.

### 15. Processo: reexportar asset derruba a cena de todos
- **Frentes:** Criaturas e guerreiros (arte) + Golpes/combos (exportador de clipes).
- **Arquivos:** `tools/exportar-personagens.cjs`, `coroas/src/lamina/exportar/*.js`.
- **Errado:** os GLB de 13 personagens foram reescritos sem reimportar. Por alguns minutos, qualquer rodada viu `Failed loading resource` e personagens em cápsula, o que contamina as medições e as capturas das outras frentes.
- **Esperado:**
  - todo exportador termina com `godot --headless --path lamina-godot --import`;
  - a frente avisa a sessão principal antes de trocar asset compartilhado;
  - um asset novo entra **lado a lado** (nome novo) até a troca.
- **Verificar:** o log do exportador mostra o passo de import, e a rodada de `--quit` logo depois fica sem `Failed loading`.

### 16. O labirinto e a Android: risco de escopo do mapa
- **Frente:** Labirinto (com a Cena).
- **Errado (risco):**
  - paredes de mata «que não se atravessam» precisam ser **densas** (troncos colados, espinheiros), e isso multiplica a vegetação em cima de um orçamento que **já** estourou 6,8×;
  - a névoa enfeitiçada com fade e 4 marcos altos visíveis por cima das copas exige distância de visão longa, que briga com cortar a distância.
- **Esperado:**
  - paredes feitas de **poucas malhas grandes** (cortinas de tronco em faixa de 8–12 m, em MultiMesh), não de milhares de árvores soltas;
  - marcos altos como impostores (billboard) além de 90 m;
  - orçamento por célula de 40 m escrito em `missao.md`.
- **Verificar:** a mesma medição do item 3 nos 3 trechos mais densos do labirinto.

## 3. Medições (números brutos)

Arquivos: `production/direcao/metricas-celular-placeholders.json` e `metricas-celular-real.json`. Atores no mundo: 45 na 1ª rodada e 119 na 2ª (os dados provisórios da cena mudaram entre as rodadas). Modo celular (`celular = true`, 1280×720, llvmpipe):

| Medida | Cápsulas (GLB ausentes) | GLB reais | Orçamento |
|---|---|---|---|
| draw calls p95 | 631 | **1.363** | ≤ 200 |
| primitivas p95 | 511 mil | **1,68 mi** | ≤ 400 mil |
| memória de vídeo | 262 MB | 269 MB | ≤ 150 MB de textura |
| carga da cena | 1,3 s (cenário 0,56–0,78 s) | 2,7 s | ≤ 2,5 s aqui |

O tempo de quadro aqui é de CPU com renderização por software (llvmpipe): 133 ms por quadro **não diz
nada** sobre o celular. Fps, p95 de 40 ms e hitches só valem em aparelho (T-cel).

## 4. Riscos do plano

1. **Dependência em cadeia.**
   - A Labirinto bloqueia a Sim (rotas reais), a Cena (dados reais), a Som (posição dos laços e perigos) e a QA (duração).
   - É o caminho crítico: deve ser a **única** prioridade 1 até a região existir.
2. **Contratos se movendo.**
   - O BRIEF mudou 2 vezes num dia (v2, depois «sem pressa»).
   - A `prova.gd` ainda carrega a lógica de vagas, que agora é só registro.
   - Congelar o BRIEF até a 1ª jogada completa.
3. **Escopo de animação** (item 6): é o maior risco de qualidade.
4. **Desempenho**: nada foi medido num aparelho. Pedir um APK de teste **agora**, ainda na Floresta, para ter a 1ª linha de base real (fps, p95, temperatura), antes de o labirinto adensar a cena.
5. **Vídeos de referência de terceiros**: o §2.9 fica no nível de mecânica, e está certo. Manter fora do repositório os quadros de jogos comerciais, como o próprio §9 de `sensacao-combate.md` já pede.

## 5. Próxima auditoria

A auditoria 2 acontece quando o item 1 entregar a região. Antes disso, a direção recebe só os itens 3, 4, 5, 11 e 13, que não
dependem do mapa.
