# Missão 1 «A Mata Sem Volta» — Definição de Pronto (DoD)

> **Dono:** Direção da M1. **Data:** 2026-12-19 (rev. 2: a missão passou a ser «sem pressa»).
> **Contrato:** `design/missao1/BRIEF.md` (v2, commit `1a7db8a`).
>
> **Regra da vitória (decisão do usuário):** não há relógio, vaga nem colocação. **Chegar vivo à Torre
> Final e tocá-la vence. Morrer é a única derrota** e devolve Haruki à última Pedra de Descanso. Os rivais
> continuam correndo pela mata e chegando à torre, mas só como vida do mundo e registro no cartão final.
> Os critérios abaixo já estão nessa regra. Os antigos (6 vagas, 3º–6º lugar, falha por vagas) saíram.
> A M1 só é **APTA** quando **todos** os critérios marcados como **[B]** (bloqueante) passam e a evidência
> está retida no disco. Os critérios **[A]** (aconselhado) podem ficar para a polidez, mas precisam de um
> registro do motivo.
> "Testável aqui" quer dizer que dá para medir neste ambiente: Linux, Godot 4.8 headless, xvfb com llvmpipe
> e ffmpeg. "Só no celular" quer dizer que a medida só vale num aparelho real; o xvfb só serve de indício.

## Ferramentas de verificação (onde cada teste roda)

| Sigla | Como | Comando ou arquivo |
|---|---|---|
| **T-sim** | Teste headless da simulação | `godot --headless --path lamina-godot -s tests/rodar.gd`: 0 falhas, e o tempo total ≤ 180 s |
| **T-parse** | Erros de script | `godot --headless --path lamina-godot --quit`: nenhuma linha `SCRIPT ERROR`/`Parse Error` |
| **T-robô** | Robô da prova na sim headless | `tests/test_prova.gd` (robô corre a missão inteira com semente fixa). Registra o tempo, a posição, as lutas e as mortes |
| **T-dados** | Validador do JSON e do bloqueio | script Python/GDScript da frente Labirinto que lê `m1_prova.json` + `bloqueio.u8` e confere a topologia (BFS no grid de 0,5 m) |
| **T-tela** | Captura com renderização | `xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --rendering-method gl_compatibility --resolution 1280x720 --path lamina-godot -s $PWD/production/direcao/ferramentas/rodar_medicao.gd -- <saida> <seg> <celular 0/1>` → `direcao-*.png` + `direcao-metricas-*.json` |
| **T-mm** | Vídeo com Movie Maker | `godot --write-movie saida.avi --fixed-fps 30 ...` sob xvfb, com o robô. Avaliação a olho, quadro a quadro, com ffmpeg |
| **T-cel** | Aparelho real | APK release num Android intermediário (referência: Snapdragon 695 / Adreno 619 ou Helio G99 / Mali-G57, 6 GB). Medir com o monitor de desempenho do Godot pelo depurador remoto ou com `adb shell dumpsys gfxinfo` / Android GPU Inspector |

Todas as capturas são retidas em `production/qa/evidence/` com o prefixo `m1-` (frentes) ou `direcao-`
(direção).

---

## 1. Mapa e labirinto

| # | Critério | Medida | Como testar | Nível |
|---|---|---|---|---|
| M1 | Região própria | `data/mata_sem_volta/` existe com `regiao.json`, `bloqueio.u8`, `cenario.json`, `ambiente.json`. `m1_prova.json` tem `"versao": 2` e `"regiao": "mata_sem_volta"` | T-dados; `test_json_real_se_existir` passa | [B] |
| M2 | Alcançável | Do `inicio` ao `fim`, existe caminho livre no `bloqueio.u8`, com largura ≥ 1,5 m (o raio do herói mais folga) | T-dados (BFS com erosão de 0,75 m) | [B] |
| M3 | Vertentes | **≥ 3 rotas disjuntas em arestas** do início ao fim (fluxo máximo ≥ 3 no grafo) e ≥ 4 cruzamentos de grau ≥ 3 | T-dados no `grafo` + conferência no grid | [B] |
| M4 | Becos sem saída | **≥ 6** nós de grau 1 fora do início e do fim, cada um a ≥ 25 m de trilha do cruzamento mais próximo. ≥ 3 com recompensa e ≥ 2 com emboscada | T-dados | [B] |
| M5 | Laços | **≥ 3** ciclos geométricos de comprimento entre 80 e 300 m que voltam a um cruzamento já visto | T-dados (ciclos do grafo) | [B] |
| M6 | Trilhas enfeitiçadas | **≥ 3** passagens de névoa. Cada uma leva a uma clareira já visitada, com fade ≤ 1,2 s e sem texto. A névoa "errada" tem cor diferente (ΔE ≥ 10 na captura) e não tem som de pássaro | T-sim (evento `enfeiticada`) + T-tela (captura antes/durante/depois) | [B] |
| M7 | Sem paredes de caixa | Nenhum trecho de parede reta de bloqueio com mais de 12 m sem cenário (tronco, rocha, espinheiro, água ou barranco) a cada ≤ 4 m. Na captura, nenhuma barreira invisível onde o jogador vê chão livre | T-dados (amostrar a borda do bloqueio contra as instâncias de `cenario.json`) + T-tela em 10 pontos da borda | [B] |
| M8 | Orientação sem minimapa | 4 marcos altos (árvore morta, torii torto, cachoeira, Torre Final) visíveis por cima das copas em ≥ 70% das clareiras (raio de visão a 1,6 m de altura, com a névoa do celular) | T-tela: 1 captura por clareira, com o marco no quadro. Script conta a visibilidade por raycast | [B] |
| M9 | Comprimento | Rota principal mais curta: **1.200–1.800 m** de trilha. A soma de toda a trilha andável fica ≥ 3.000 m | T-dados | [B] |
| M10 | Variedade de cenário | Ao longo da rota principal: ≥ 2 rios/riachos com ponte ou vau, ≥ 1 ravina com tronco, ≥ 1 trecho montanhoso (desnível ≥ 15 m), ≥ 1 templo/santuário em ruína, ≥ 4 Pedras de Descanso | T-dados + T-tela (1 captura de cada) | [B] |
| M11 | Escape | Nenhum ponto andável fora da área do labirinto (cair do mundo, subir paredes). O robô de exploração aleatória (10 min, 5 sementes) nunca sai do retângulo da região nem fica preso mais de 5 s | T-robô (modo exploração) | [B] |
| M12 | Pedras de Descanso | 4–6 pedras a ≤ 300 m de trilha uma da outra na rota principal. Tocar acende e cura, e a morte volta para a última tocada | T-sim | [B] |
| M13 | Torre Final como guia | A Torre Final aparece por cima das copas a partir de ≥ 60% das clareiras (raycast de 1,6 m de altura até o topo, com a névoa do celular) e fica a ≥ 2 degraus de valor do céu | T-tela + script de visibilidade | [B] |

## 2. Combate e sensação

| # | Critério | Medida | Como testar | Nível |
|---|---|---|---|---|
| C10 | Avisos distintos (§2.9 de `estilos-luta.md`) | Cada golpe perigoso tem **um** aviso com canal próprio (forma + cor + som). O **vermelho saturado** fica só para "não dá para aparar" (golpe vermelho E4 e meia-lua E10). A fúria (E1), a mira (E2), o elite e o dano usam outras cores ou formas. Tabela de avisos em `design/gdd/estilos-luta.md` com a resposta certa de cada um | Revisão da direção + T-tela (1 captura por aviso) | [B] |
| C11 | Avisos legíveis no celular | Em 1280×720, a 8 m: a linha de mira tem **≥ 3 px** de espessura na tela e pulsa; o brilho de preparo cobre **≥ 24×24 px**; todo aviso dura **≥ 0,35 s** antes do impacto (≥ 0,5 s em chefe e arqueiro) e tem som próprio. O aviso continua visível no teste de cinza (diferença de luminância ≥ 0,25 do fundo) | T-tela + ffmpeg (medida em px) + T-cel (6", ao sol) | [B] |
| C1 | Paridade | Os testes de combate e de paridade com o JS passam (`test_combate`, `test_partidas`) | T-sim | [B] |
| C2 | Ritmo de encontros | Na rota principal, com o robô na semente 1–3, o intervalo entre o fim de um encontro e o início do próximo fica entre **20 e 40 s** em ≥ 80% dos casos, e nenhum vazio passa de **60 s** | T-robô: log de `encontro` (inimigo acordado a < 15 m) com o tempo de jogo | [B] |
| C3 | Sem texto na luta | Com inimigo vivo a < 15 m: zero chamadas de `draw_string` fora dos rótulos fixos dos botões. Sem "!", número, nome, faixa ou balão | Teste que conta as chamadas de `_texto` por quadro (`sensacao-combate.md` §6) + T-tela | [B] |
| C4 | Nenhum diálogo na M1 | `game/prova/` não abre caixa de diálogo; o jogo não lê `data/dialogos/m1.json`. Os únicos textos são o cartão de título e o cartão de resultado | grep + T-tela (log "0 cenas de diálogo") | [B] |
| C5 | Itens P1 da sensação | §2.3 #1–#8 de `sensacao-combate.md` com os critérios do §6 de lá (enquadramento 40–50%, oclusão < 5%, sem anéis, sangue ≤ 0,12 m, rastro ≤ 0,08 m) | Critérios e capturas de `sensacao-combate.md` §6 | [B] |
| C6 | Aviso fora da tela (R1) | Cunha vermelha na borda em ≤ 1 quadro do `windup` de inimigo fora do quadro | `sensacao-combate.md` §9.3 | [B] |
| C7 | Pressão justa | No normal, nunca há 2 inimigos corpo a corpo em `attack` ao mesmo tempo; o arqueiro conta à parte | T-sim (120 s, sementes 1–3) | [B] |
| C8 | Mortes justas | Nenhum dano de inimigo fora da tela sem aviso (R1 ou som). O herói nunca recebe > 50% da vida em < 1,5 s com a guarda certa | T-robô (log de dano por janela) | [B] |
| C9 | Resposta tátil | Vibração no aparo perfeito (25 ms), no dano (40 ms) e na quebra (60 ms), e opção para desligar | Leitura do código + T-cel | [A] |

## 3. Criaturas

| # | Critério | Medida | Como testar | Nível |
|---|---|---|---|---|
| K1 | Elenco | 6 criaturas jogáveis (lobo, víbora, javali, urso, aranha da névoa, centopeia), cada uma com GLB + clipes (andar, atacar, levar golpe, morrer) carregados pela `vista_ator` | T-tela: captura de cada uma em luta no mapa real | [B] |
| K2 | Comportamento distinto | Lobo: matilha de 3–5, só 1 morde por vez, cerca. Víbora: escondida até < 3 m e envenena. Javali: investida que bate em árvore e atordoa. Urso: golpe de área e postura alta. Aranha: desce das copas e a teia prende 1,5 s (dá para soltar). Centopeia: segmentos e investida em curva. **Um teste de sim por criatura** | T-sim | [B] |
| K3 | Leitura | Cada ataque de criatura tem preparo visível ≥ 0,35 s (≥ 0,5 s nos chefes) e som próprio | T-mm, quadro a quadro | [B] |
| K4 | Escala | Altura do ombro: lobo 0,75–0,9 m, javali 0,9–1,1 m, urso 1,4–1,7 m (de pé ≥ 2,4 m), aranha com 2,5–3,5 m de envergadura, centopeia com 8–12 m de comprimento. O herói tem ≈1,75 m | T-tela com herói ao lado (captura `m1-personagens-escala.png`) | [B] |
| K5 | Estilo coerente | As criaturas usam a mesma linguagem de material dos humanos (cor e luz da cena, sem cara de primitivas chapadas). Passam no teste de cinza do art bible §6 | Captura in-game + parecer da direção | [B] |
| K6 | Chefe | A centopeia tem arena própria, 2 fases (a 50% da vida acelera e se enterra/salta) e dura **60–150 s** contra o robô | T-robô | [B] |
| K7 | Orçamento | ≤ 3.000 tri por criatura (centopeia ≤ 6.000), 1 material, textura ≤ 512² | Leitura do GLB (script) | [B] |

## 4. Guerreiros rivais e candidatos

| # | Critério | Medida | Como testar | Nível |
|---|---|---|---|---|
| R1 | Elenco | 10 rivais nomeados + 20–28 candidatos de ≥ 8 clãs. **Nenhum é Shirahane** | T-dados | [B] |
| R2 | Correm de verdade | Cada rival segue sua rota de nós. ≥ 3 erram o caminho (entram em beco ou laço e voltam). O tempo de chegada fica a ±15% da fórmula | T-sim (`test_rival_chega_no_tempo_da_formula`) | [B] |
| R3 | Mata viva | Em 10 sementes, sem o jogador, ≥ 6 rivais/candidatos chegam à torre entre 8 e 40 min de jogo, e o cartão final mostra a ordem de chegada (só registro, sem afetar a vitória) | T-robô | [A] |
| R4 | Vale morte | Rival que morre fica morto (também depois da morte de Haruki); quem se rende larga a arma e ajoelha, e o jogador escolhe sem texto (□ executa, afastar poupa). `rv.mizuchi` foge e nunca morre na M1 | T-sim (`test_rende_se_ou_morre`) | [B] |
| R5 | Brigam entre si | ≥ 5 embates entre candidatos/rivais acontecem na rota da maioria das sementes, e o jogador pode encontrá-los em andamento | T-robô (log de `embateFim`) | [B] |
| R6 | Estilo próprio | Cada rival tem **≥ 1 golpe-assinatura** com clipe e um comportamento que se lê (impasse, emboscada do alto, sai da água, escudo) — o mínimo de `estilos-luta.md` P1 | T-sim (1 teste por rival) + T-mm | [B] |
| R7 | Leitura por cor | Cada clã tem cor de pano distinta (ΔE ≥ 20 entre clãs) e o elite tem cordão vermelho. Sem ícone e sem nome sobre a cabeça | T-tela (`m1-personagens-rivais.png`) | [B] |
| R8 | Largada justa | Nos primeiros **45 s** depois do cartão, no máximo 1 encontro, com ≤ 2 inimigos. Nenhum grupo ataca o jogador no portão | T-robô (log) | [B] |

## 5. HUD e UX no toque

| # | Critério | Medida | Como testar | Nível |
|---|---|---|---|---|
| H1 | Textos | Só o cartão de título («A Mata Sem Volta» + «Chegue vivo à torre.») e o de resultado. Rótulos fixos dos botões são permitidos. Nada de "Morte", banner, nome de lugar ou toast | grep nos `_texto` + T-tela | [B] |
| H2 | Sem vagas | O HUD não mostra penas, vagas, relógio nem posição durante o jogo | grep + T-tela | [B] |
| H3 | Bússola | Aponta a direção geral da Torre Final (erro ≤ 10°), não o caminho | T-sim + T-tela | [B] |
| H4 | HUD contextual (R2) | Fora da luta por 3 s, as vitais vão a α 0 em 0,5 s e voltam em ≤ 0,15 s | `sensacao-combate.md` §9.3 | [A] |
| H5 | Alvos de toque | Botões ≥ 9 mm (≈ 84 px a 1280×720 num 6,5"). Nada de interface útil a < 40 px da borda (área de gestos) | Captura com grade + medida | [B] |
| H6 | Morte sem texto | A morte faz fade para preto e volta à última Pedra em ≤ 3 s, com a vida cheia, sem frase ("Morte" e "O caminho recomeça…" do `hud.gd` não aparecem na M1) | T-tela | [B] |
| H7 | Controle | Controle físico funciona em todas as ações | T-cel | [A] |

## 6. Visual

| # | Critério | Medida | Como testar | Nível |
|---|---|---|---|---|
| V1 | Art bible | Paleta da F1 (§2), névoa de profundidade até 150 m no celular (§4), sem vermelho saturado no chão da luta (§6) | T-tela + leitura do `ambiente.json` | [B] |
| V2 | Leitura | O herói passa no teste de cinza (`hue=s=0`) em 10 capturas da rota | T-tela + ffmpeg | [B] |
| V3 | Cara de labirinto | Em 10 capturas aleatórias de trilha, as paredes laterais fecham ≥ 60% da largura da imagem abaixo do horizonte (o jogador vê "corredor de floresta", não campo aberto) | T-tela + avaliação da direção | [B] |
| V4 | Perigos legíveis | Os 10 tipos de perigo do BRIEF §5 aparecem no mapa e se leem antes de ferir (tora e pedras com vermelho, sininhos com som) | T-tela: 1 captura de cada | [B] |
| V5 | Sem defeitos | Nenhuma textura esticada em paredes de rocha visíveis da trilha, nenhum objeto flutuando ou enterrado > 0,3 m, nenhum "pop" de vegetação a < 40 m | T-mm (vídeo da rota inteira) | [B] |

## 7. Desempenho no Android

| # | Critério | Medida | Como testar | Nível |
|---|---|---|---|---|
| P1 | Quadros | **≥ 30 fps** médios em celular intermediário, no pior trecho (luta com 6+ atores e névoa) | **Só no celular** (T-cel). No xvfb, só a comparação entre versões | [B] |
| P2 | Tempo de quadro | **p95 ≤ 40 ms**; nenhum quadro **> 100 ms** depois do cartão de título (hitch) | **Só no celular** para o valor absoluto. Aqui: `direcao-metricas-*.json` conta os picos relativos (um pico ≥ 5× a mediana aqui indica hitch real) | [B] |
| P3 | Chamadas de desenho | **≤ 200** (meta 150) no p95 com `celular = true` | T-tela: `draw_calls_p95` do `direcao-metricas-celular.json` (válido aqui: a contagem não depende da GPU) | [B] |
| P4 | Triângulos | ≤ 400 mil visíveis no p95 | T-tela (`primitivas_p95`) | [B] |
| P5 | Carga | Do toque no ícone ao cartão: ≤ 15 s no celular. Montagem do cenário ≤ 2,5 s no PC daqui | T-tela (log `cenário: ... ms`) + T-cel | [B] |
| P6 | Memória | ≤ 1,2 GB de RAM do processo e ≤ 150 MB de textura no celular | T-cel (`dumpsys meminfo`) | [B] |
| P7 | Atores | No máximo 40 vistas de atores vivas e no máximo 12 animando a toda taxa. Atores a > 60 m não têm vista | Leitura do código + contador no log | [B] |
| P8 | Temperatura | 20 min de jogo sem cair abaixo de 25 fps por calor | **Só no celular** | [A] |
| P9 | APK | ≤ 250 MB | `ls -l build/lamina.apk` | [A] |

## 8. Estabilidade

| # | Critério | Medida | Como testar | Nível |
|---|---|---|---|---|
| S1 | Suíte verde | T-sim com 0 falhas e T-parse limpo | T-sim, T-parse | [B] |
| S2 | Sem erros em execução | 20 min de robô (sementes 1–3) sem `SCRIPT ERROR`, sem `ERROR:` do motor (fora áudio/vsync do xvfb) | T-robô + T-tela longo | [B] |
| S3 | Sem travar | O robô nunca fica parado > 10 s fora de luta nem preso em geometria | T-robô (log de posição a cada 1 s) | [B] |
| S4 | Retorno | Morrer 10 vezes seguidas não vaza atores, vistas ou memória (contagem de nós estável ±2%) | T-tela (Performance.OBJECT_NODE_COUNT antes/depois) | [B] |
| S5 | Pausa/retomada | Sair do app e voltar não perde o estado | **Só no celular** | [A] |

## 9. Jogada completa

| # | Critério | Medida | Como testar | Nível |
|---|---|---|---|---|
| J1 | Do cartão à torre | O robô completa a M1 (toca a Torre Final vivo) nas sementes 1–5, **5 de 5**, com no máximo 8 mortes em cada | T-robô | [B] |
| J2 | Duração (ajuste, não pressão) | Não há limite de tempo para o jogador. Como alvo de **quantidade de conteúdo**, o jogador médio leva **20–30 min** e morre **2–4 vezes** (BRIEF v2 §2; substitui os 15–20 min da 1ª versão). Robô "médio" (com erros de caminho injetados: 2 becos e 1 enfeitiçada) leva 20–30 min de jogo. Nenhum robô termina em < 10 min (sinal de conteúdo de menos) | T-robô (tempo de jogo) + 3 testes de jogo com pessoas | [B] |
| J3 | Morte justa e sem laço | Nenhuma Pedra tem uma "armadilha de retorno": depois de voltar, o jogador fica ≥ 20 s sem inimigo acordado. Com 3 mortes seguidas no mesmo trecho, o trecho afrouxa (−1 inimigo no grupo) | T-sim + T-robô | [B] |
| J4 | Volume de combate | Na rota principal: ≥ 25 encontros, ≥ 60 inimigos derrotados, ≥ 4 duelos com rival e ≥ 2 mini-chefes + o chefe | T-robô (log) | [B] |
| J5 | Criaturas voltam aos poucos | Depois da morte de Haruki, os humanos mortos continuam mortos; as criaturas da área voltam em ≥ 90 s e nunca acima da quantidade original | T-sim | [B] |
| J6 | Vídeo de prova | Vídeo Movie Maker de 3–5 min (abertura, labirinto, enfeitiçada, duelo, chefe, chegada) retido em `production/qa/evidence/m1-jogada.mp4` | T-mm | [B] |
