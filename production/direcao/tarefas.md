# Quadro de tarefas — Missão 1 «A Mata Sem Volta»

> **Dono:** Direção da M1. Este quadro é **vivo**: a Direção atualiza o estado depois de cada entrega.
> **Atualizado:** 2026-12-19, sobre o commit `66f7dc2` mais o trabalho não commitado (visto no `git status`).
> **Régua de aceite:** `production/direcao/missao1-pronto.md` (DoD). **Auditoria:** `production/direcao/auditoria-1.md`.
>
> **Estados:**
> - **a fazer**;
> - **fazendo** (há arquivo mexido no `git status`);
> - **entregue** (a frente diz que acabou e a Direção ainda não testou);
> - **APTO** / **NÃO APTO** (a Direção testou).
>
> **Prioridade:** P0 = caminho crítico · P1 = precisa para a M1 · P2 = melhora · P3 = depois.
> ⛓ marca o **caminho crítico**.

## Caminho crítico

```
MAP-01 região v2 (entregue) ─► CEN-01 a cena carrega a mata_sem_volta ─► DES-01 orçamento na região real
        │                                                    │                         │
        └─► PRI-01 testes de sim no JSON real                └─► QA-02 robô na cena    └─► QA-03 APK + medição no aparelho
                                                                                                  │
                                         ANI-01/02 (□ variado, reações) ─► CEN-06 ligar ──────────┤
                                         AMB-01 ciclo do dia ─► DES-03 custo do ciclo ────────────┤
                                                                                                  ▼
                                                                   QA-05 jogada completa (J1, J6) ─► Direção: veredito M1
```

O gargalo de hoje é o **CEN-01**. A região existe (`data/mata_sem_volta/`), mas a cena ainda abre a
`floresta`: a medição da QA (`production/qa/metricas/20261219-base/jogo-prova-cel1.json`) registrou
`"regiao": "floresta"`. Enquanto o CEN-01 não fechar, nenhuma medição de desempenho, captura de zona ou
teste de jogada vale para a M1.

## Quadro

| id | frente | tarefa | critério de aceite (verificável) | prioridade | depende de | estado | evidência |
|---|---|---|---|---|---|---|---|
| **MAP-01** ⛓ | Mapa | Gerar a região e o JSON v2 | `data/mata_sem_volta/` completo. `m1_prova.json` v2 com `semPressa`, grafo, 4 enfeitiçadas, 10 becos, 12 laços e 3 rotas de 405–658 m. `test_json_real_v2` passa **sem pular** | P0 | — | entregue | `data/mata_sem_volta/estatisticas.json`, `design/missao1/mapa-labirinto.png` (não commitados) |
| MAP-02 | Mapa | 8 zonas do BRIEF §3b | `m1_prova.json` `zonas` com **8** entradas (hoje 4), cada uma com polígono. Mais uma captura por zona, `m1-zona-<id>.png`, mostrando relevo e vegetação próprios. Penhasco com desnível ≥ 15 m e queda que mata | P1 | MAP-01, CEN-01 | fazendo | `m1_prova.json` com `zonas: 4` |
| MAP-03 | Mapa | Mais criaturas e Mortos da Mata no mapa | ≥ 45 grupos de criaturas (hoje 37). Mortos da Mata (`cr.morto`) em grupos de 2–4 **só** no Campo de batalha antigo, em ruínas e na névoa. Sem vazio > 60 s nas 3 rotas (`estatisticas.json` `gapMax ≤ 60`; hoje 68–107 s) | P1 | MAP-01, PRI-02 | a fazer | `estatisticas.json` `gapMax` |
| MAP-04 | Mapa | Rota leste e centro densas o bastante | `gapMax` ≤ 60 s nas 3 rotas. Nenhuma rota termina em < 18 min no robô médio | P1 | MAP-03 | a fazer | idem |
| MAP-05 | Mapa | `missao.md` em v2 | Sem «sino», «marcos em ordem», «vagas» como derrota nem diálogo. Descreve zonas, rotas, becos, laços e enfeitiçadas com coordenadas | P2 | MAP-01 | fazendo | `git status`: `design/missao1/missao.md` M |
| MAP-06 | Mapa | Paredes de mata baratas | Paredes feitas de faixas de tronco em MultiMesh (não árvores soltas). `estatisticas.json` `orcamento.mata_celular.drawMax` ≤ 150 (hoje 402) e `triMax` ≤ 300 mil (hoje 1,19 mi), **só de cenário** | P0 | MAP-01 | a fazer | `estatisticas.json` `orcamento` |
| **CEN-01** ⛓ | Cena/HUD | A cena da prova abre a região real | Log: `região: res://data/mata_sem_volta` e `prova: ... (real)`. `dados_m1_provisorio.json` apagado. A QA mede com `"regiao": "mata_sem_volta"` | P0 | MAP-01 | a fazer | `jogo-prova-cel1.json` `regiao: floresta` |
| CEN-02 | Cena/HUD | Robô no modo prova sem quebrar | `jogo.gd` usa `bot.passo()` no modo prova. `rodar_prova.tscn` com `robo = true` roda 120 s sem `SCRIPT ERROR`, e o herói fica a > 100 m da largada | P1 | CEN-01 | a fazer | auditoria-1 item 11 |
| CEN-03 | Cena/HUD | HUD sem texto na M1 | `sem_texto = true` fixo no modo prova. Teste que conta `draw_string` por quadro fora dos 2 cartões e dos rótulos fixos dá 0. «Mira» tirado ou trocado | P1 | — | fazendo | `hud.gd` M |
| CEN-04 | Cena/HUD | Avisos legíveis (tabela única) | Uma captura por aviso (`m1-aviso-*.png`, 8 m, 1280×720): linha de mira ≥ 3 px, brilho ≥ 24×24 px, passa no teste de cinza. Vermelho saturado só para «não dá para aparar» (C10/C11) | P1 | ESL tabela (feito em §2.9.6) | fazendo | `game/teste/rodar_avisos.tscn` (novo) |
| CEN-05 | Cena/HUD | Câmera não entra em raiz/tronco | < 2% dos quadros com > 25% da tela coberta por geometria a < 1 m, na rota principal com robô. Mais 3 capturas em trechos estreitos | P1 | CEN-01 | fazendo | `camera_jogo.gd` M |
| CEN-06 | Cena/HUD | Ligar as variantes do □ e as reações | `vista_ator.gd` sorteia 1 de 3 variantes por passo, nunca a mesma 2× seguidas (teste com 200 □: 0 repetições consecutivas). Reação de costas e de frente escolhida pelo ângulo do golpe | P1 | ANI-01, ANI-02 | a fazer | — |
| CEN-07 | Cena/HUD | Herói legível na mata escura e à noite | Teste de cinza: Δ de luminância do herói contra um anel de 40 px ≥ 0,15, em 10 capturas de dia e 5 de noite | P1 | CEN-01, AMB-01 | a fazer | `direcao-largada-turba-2.png` (falha) |
| CEN-08 | Cena/HUD | Efeitos de combate (sangue, rastro, hit-stop, vibração) | Critérios §6 de `sensacao-combate.md` com captura retida. `Input.vibrate_handheld` no aparo (25 ms), no dano (40 ms) e na quebra (60 ms), com opção de desligar | P2 | — | fazendo | `efeitos.gd` |
| **ANI-01** | Animador | □ que nunca repete | 3 variantes × 4 passos da cadeia leve do herói (12 clipes), com os mesmos tempos da sim (preparo/ativo/recuperação ±1 quadro). Mais estocada (> 2 m), pegada invertida (costas) e duas mãos contra pesado. Tira de quadros `anim-*.png` de cada um | P1 | — | fazendo | `tools/animacao/tiras.tscn`, `anim-bl*.png` (não commitados) |
| ANI-02 | Animador | Reações de todos os humanos (`xx`) | Leve de frente, leve de costas, pesado (recua 1 m), postura quebrada (1,2 s), arremesso, caído, levantar, e morte de frente, de costas e ajoelhando: 10 clipes no esqueleto de 58 ossos, com tira de quadros | P1 | — | a fazer | — |
| ANI-03 | Animador | Ataques e reações das 6 criaturas | Por criatura: ≥ 2 ataques com preparo visível ≥ 0,35 s (≥ 0,5 s chefe), reação leve, reação pesada/quebra e morte. Escala da DoD K4. Captura `m1-personagens-escala.png` | P1 | — | fazendo | `monstros.js` M |
| ANI-04 | Animador | Mortos da Mata: modelo e clipes | GLB ≤ 3 superfícies, ≤ 6 mil tri, esqueleto de 58 ossos. Clipes: andar torto, sair do chão, corte de cima (preparo 0,8 s), agarrão, reação sem recuo, cair, levantar de novo (4 s), morte por N19. Teste de cinza em captura no Campo de batalha | P1 | — | a fazer | — |
| ANI-05 | Animador | Clipes do corte M1 (§2.9.6) | `hrShoulderCharge`, `hrGroundStab`, `xxLaunchLand`, `xxGetUp`, `xxKneelYield`, `xxStuckBlade`, `mzLeafVanish` e os `sw*` reexportados | P1 | — | fazendo | `animacoes.js` (novo) |
| ANI-06 | Animador | Humanos baratos | Cada humano com ≤ 3 superfícies (atlas) e LOD acima de 15 m. Hoje o `heroi.glb` tem 4,2 MB | P0 | DES-01 | a fazer | auditoria-1 item 3 |
| ANI-07 | Animador | Exportar sem derrubar ninguém | Todo exportador termina com `godot --headless --path lamina-godot --import`. O `--quit` logo depois não mostra `Failed loading` | P1 | — | a fazer | auditoria-1 item 15 |
| **SOM-01** | Som | Som dentro do jogo | Autoload `Som` registrado e ganchos ligados. Vídeo Movie Maker **com áudio** (90 s: largada, lobo, duelo, arqueiro, enfeitiçada) em `production/qa/evidence/m1-som-jogo.mp4`: −16 a −13 LUFS, pico ≤ −1 dBTP | P1 | CEN-01 | fazendo | `project.godot` com `Som=`, `game/audio/ponte_som.gd` |
| SOM-02 | Som | Sons de aviso | `aviso.vermelho`, `arco.tensao`, `furia.rugido`, `gigante.ergue`, `folhas.redemoinho`, `flecha.voo` e `flecha.crava`. No vídeo, o aviso fica ≥ 6 dB acima do leito de luta na janela de 0,35 s. `ui.vaga` e `ui.falha` removidos | P1 | SOM-01 | fazendo | `eventos.json` M |
| SOM-03 | Som | Refazer os sons fracos | Grunhido do herói, javali, urso e enxame refeitos. Passada de ouvido registrada em `som-missao1.md` §7, num alto-falante de celular (ou fone, dizendo qual) | P2 | SOM-01 | fazendo | `gerar.py` M, `medir_mix.py` |
| SOM-04 | Som | Ambiente por hora e por zona; Mortos da Mata | Leito de ambiente por zona (8) com troca em ≤ 3 s. Pássaros de manhã, insetos ao anoitecer, silêncio na névoa. Mortos com gemido, arrasto e ossos. Teste: `teste_som` toca os 8 leitos e os 5 horários | P2 | AMB-01, MAP-02 | a fazer | — |
| **QA-01** | QA | Smoke a cada entrega | `tools/qa/smoke.sh`: suíte 0 falhas, `--quit` sem erro, 1 captura da prova. Resultado em `production/qa/smoke-<data>.md` | P1 | — | fazendo | `tools/qa/smoke.sh` |
| QA-02 ⛓ | QA | Robô completa a M1 na cena | Sementes 1–5: chega à torre em 5/5 (hoje 2/3; a semente 3 parou em «descanso» em 2.369 s), 20–30 min de jogo, ≥ 1 enfeitiçada atravessada (hoje 0) | P0 | CEN-01, CEN-02 | fazendo | `production/qa/metricas/robo-prova-20261219.json` |
| QA-03 ⛓ | QA | APK e 1ª medição no aparelho | APK release instala. Em aparelho intermediário: fps médio, p95 do tempo de quadro e hitches > 100 ms nos 3 trechos (largada, névoa, chefe), em `production/qa/metricas/aparelho-<data>.json`. Se não houver aparelho, dizer isso | P0 | CEN-01, DES-01 | a fazer | `tools/qa/perfil_android.md` |
| QA-04 | QA | Métricas no xvfb por trecho | `tools/qa/medir.tscn` na região real, nos 3 trechos e no modo celular: draw calls p95, primitivas p95, memória de vídeo e atores com vista | P1 | CEN-01 | fazendo | `20261219-base/` (ainda na floresta) |
| QA-05 ⛓ | QA | Jogada completa em vídeo | `m1-jogada.mp4`, 3–5 min com abertura, 3 zonas, enfeitiçada, Mortos, chefe e chegada (J6) | P0 | tudo P0/P1 | a fazer | — |
| **DES-01** ⛓ | Desempenho | Orçamento do celular | Com `celular = true` na região real, pior trecho: draw calls p95 ≤ 200, primitivas p95 ≤ 400 mil, vídeo ≤ 150 MB. Hoje: 1.133–1.363 e 1,5–1,7 mi | P0 | CEN-01 | a fazer | `metricas-celular-real.json`, `jogo-prova-cel1.json` |
| DES-02 | Desempenho | Atores baratos | No máximo 12 vistas animando a toda taxa; o resto com animação a ¼ ou parado; sem vista a > 40 m. Hoje há 119 atores na sim e 17 vistas. Teste: contador no log | P0 | DES-01 | a fazer | — |
| DES-03 | Desempenho | Custo do ciclo do dia | O ciclo ligado custa ≤ +5 draw calls e ≤ +1 ms de CPU (comparar com ele desligado no mesmo trecho) | P1 | AMB-01 | a fazer | — |
| DES-04 | Desempenho | Luzes | No celular, ≤ 2 luzes omni ativas (hoje 12 na cena) | P1 | — | a fazer | `jogo-prova-cel1.json` `luzes_omni: 12` |
| **AMB-01** | Ambientação | Ciclo do dia de 20 min | `ambiente.json` `ciclo` com 5 etapas e transição contínua. Começa no amanhecer. Capturas `m1-hora-<etapa>.png` no mesmo ponto. A sim não muda (teste de paridade igual) | P1 | CEN-01 | a fazer | — |
| AMB-02 | Ambientação | Visual das 8 zonas | Paleta, névoa e vegetação por zona, com troca suave na fronteira. Uma captura por zona, de dia, e outra à noite em 3 delas. Cada zona se reconhece sem texto (teste com 3 pessoas ou parecer da Direção) | P1 | MAP-02 | a fazer | — |
| AMB-03 | Ambientação | Noite jogável | Herói e avisos passam no teste de cinza à noite. Lanternas e fogueiras dentro do limite de 2 luzes (DES-04) | P1 | AMB-01, CEN-07 | a fazer | — |
| **PRI-01** | Sessão principal | Testes de sim (auditoria itens 2, 4 e 14) | `test_robo_medio_duracao`, `test_largada_justa`, `test_ritmo_de_encontros`, `test_sem_dano_sem_aviso`, `test_retorno_sem_emboscada` e `test_criaturas_voltam_aos_poucos`, todos verdes no **JSON real** | P0 | MAP-01 | a fazer | — |
| PRI-02 | Sessão principal | Cérebro dos Mortos da Mata | Teste de sim: leve não faz recuar; levanta 4 s depois; N19 mata de vez; acorda a 10 m | P1 | — | a fazer | — |
| PRI-03 | Sessão principal | Regras novas na sim | E5/R3 (arremesso e `down`), N19, N20 com a entrada nova, E1, E9 e E11, cada um com teste e paridade regerada | P1 | — | a fazer | estilos-luta §2.9.4 |
| PRI-04 | Sessão principal | Guarda de arquivos entre frentes | `ambiente.json` da `mata_sem_volta`: o Mapa é dono das chaves de vegetação; a Ambientação, de `ciclo` e `zonas`. Escrever isso no BRIEF §6 | P0 | — | a fazer | — |
| DIR-01 | Direção | Auditoria 2 | Quando CEN-01 + DES-01 + QA-02 entregarem: veredito por área com a DoD | — | CEN-01, DES-01, QA-02 | a fazer | — |

## Ordens para repassar

> Cada bloco pode ser colado como está para a frente indicada. Todas as frentes: **não fazer commit,
> não editar arquivo de outra frente**, entregar com evidência retida e avisar a sessão principal.

### Para a frente **Mapa**
1. **MAP-06 (P0), paredes baratas.**
   - Seu `estatisticas.json` mede, só de cenário no modo celular, `drawMax` 402 e `triMax` 1,19 milhão. O jogo inteiro tem orçamento de 200 e 400 mil.
   - Troque as paredes de árvores soltas por **faixas de tronco** (cortinas de 8–12 m em MultiMesh, 1 material), com espinheiro e rocha como malhas grandes.
   - Aceite: `orcamento.mata_celular.drawMax ≤ 150` e `triMax ≤ 300000`.
2. **MAP-02 + MAP-03, 8 zonas e mais criaturas.**
   - `zonas` com as 8 do BRIEF §3b (hoje 4), cada uma com polígono.
   - ≥ 45 grupos de criaturas, com Mortos da Mata (`cr.morto`, 2–4 por grupo) só no Campo de batalha antigo, nas ruínas e na névoa.
   - `gapMax ≤ 60` s nas 3 rotas (hoje oeste 90,5, centro 68,1 e leste 106,7).
   - Entregar `estatisticas.json` atualizado e `mapa-labirinto.png` com as zonas coloridas.
3. **MAP-05:** termine `design/missao1/missao.md` na v2 (sem sino, marcos em ordem ou vagas como derrota).

### Para a frente **Cena/HUD**
1. **CEN-01 (P0, caminho crítico):**
   - O jogo da prova ainda abre a `floresta`: a QA mediu `"regiao": "floresta"`. Faça a cena usar `M.regiao` (`mata_sem_volta`) e apague `game/teste/dados_m1_provisorio.json`.
   - Aceite: o log mostra `região: res://data/mata_sem_volta` e `prova: ... (real)`.
   - Avise assim que fechar: QA, Desempenho e Ambientação dependem disso.
2. **CEN-02:** no modo prova, `jogo.gd` chama `bot.jogar(w)` num `BotJornada`, que só tem `passo()`, e quebra com `robo = true`.
   - Aceite: `rodar_prova.tscn` com `robo = true` roda 120 s sem `SCRIPT ERROR`, com o herói a > 100 m da largada.
3. **CEN-03 + CEN-04:**
   - `sem_texto = true` fixo no modo prova, e teste que conta `draw_string` fora dos cartões e dos rótulos (deve dar 0).
   - Capturas `m1-aviso-*.png` de cada aviso a 8 m, com linha ≥ 3 px, brilho ≥ 24×24 px e teste de cinza aprovado.
   - Vermelho saturado só para «não dá para aparar».

### Para a frente **Animador**
1. **ANI-01, □ que nunca repete:**
   - 3 variantes por passo da cadeia leve (12 clipes), com os tempos da sim exatos (±1 quadro em preparo, ativo e recuperação), mais estocada, pegada invertida e duas mãos.
   - Entregue a tira de quadros de cada uma (`anim-*.png`) e a lista dos nomes em `clipes.json`.
2. **ANI-02 + ANI-04, reações e Mortos da Mata:**
   - 10 reações `xx` para todos os humanos.
   - O Morto da Mata: GLB ≤ 3 superfícies, ≤ 6 mil tri, esqueleto de 58 ossos, com os clipes de `estilos-luta.md` §2.9.7.
   - Captura de cada um no mapa.
3. **ANI-06 + ANI-07:**
   - Cada humano com ≤ 3 superfícies (atlas) e LOD acima de 15 m.
   - Todo exportador termina com `godot --headless --path lamina-godot --import`. Na última reexportação, 24 recursos falharam e os personagens viraram cápsulas para as outras frentes.

### Para a frente **Som**
1. **SOM-01:** o autoload `Som` já está no `project.godot`. Agora ligue os ganchos de `jogo.gd`/`prova` (pela ponte em `game/audio/`, combinada com a Cena) e grave **dentro do jogo**.
   - `m1-som-jogo.mp4` com 90 s de largada, lobo, duelo, arqueiro e enfeitiçada.
   - −16 a −13 LUFS e pico ≤ −1 dBTP.
   - A Direção só julga esse vídeo.
2. **SOM-02:**
   - Criar `aviso.vermelho`, `arco.tensao`, `furia.rugido`, `gigante.ergue`, `folhas.redemoinho`, `flecha.voo` e `flecha.crava`.
   - Apagar `ui.vaga` e `ui.falha`.
   - No vídeo, o aviso fica ≥ 6 dB acima da luta na janela de 0,35 s antes do golpe.
3. **SOM-03/04:** refazer o grunhido do herói, o javali, o urso e o enxame; depois, o leito por zona e por hora e os sons dos Mortos da Mata.

### Para a frente **QA/Tester**
1. **QA-04:** assim que a Cena fechar o CEN-01, repita `tools/qa/medir.tscn` **na `mata_sem_volta`**, nos 3 trechos (largada, Bosque da névoa e arena da centopeia), no modo celular. Sua base de hoje é da `floresta` e não vale para a M1.
2. **QA-02:** investigue a semente 3 do robô. Ela parou em «descanso» (2.369 s, 832 m, não chegou). Também veja por que 0 enfeitiçadas foram atravessadas nas 3 sementes. Entregue o log de posição a cada 1 s e o ponto onde ele trava.
3. **QA-03:** monte o APK release e diga se há aparelho para medir. Se houver: fps, p95 e hitches nos 3 trechos, em `production/qa/metricas/aparelho-<data>.json`. Se não houver, escreva isso no relatório.

### Para a frente **Desempenho**
1. **DES-01 (P0):** a meta é ≤ 200 draw calls e ≤ 400 mil primitivas no p95, no modo celular, no pior trecho da região real.
   - Hoje: 1.133 (QA) / 1.363 (Direção) e 1,5–1,7 milhão.
   - Entregue a **conta por categoria** (cenário, capim, atores, efeitos, HUD), antes e depois, com o mesmo trecho e a mesma semente.
2. **DES-02 + DES-04:**
   - No máximo 12 vistas animando a toda taxa e nenhuma vista a > 40 m.
   - ≤ 2 luzes omni ativas no celular (a QA contou 12).
   - Sombras só da luz direcional, 1 cascata, até 32 m.
3. Combine com o Mapa (MAP-06) e o Animador (ANI-06) **antes** de mexer nos dados deles: você mede e propõe, e eles mudam os próprios arquivos.

### Para a frente **Ambientação**
1. **AMB-01:** ciclo de 20 min em `data/mata_sem_volta/ambiente.json` → `ciclo` (amanhecer, dia, tarde, anoitecer, noite), com transição contínua e início no amanhecer.
   - Capturas `m1-hora-<etapa>.png` no mesmo ponto e com a mesma câmera.
   - Só mexa nas chaves `ciclo` e `zonas` (as outras são do Mapa) até a sessão principal escrever a divisão no BRIEF §6.
2. **AMB-03:** a noite precisa ser jogável. O herói e os avisos passam no teste de cinza (`ffmpeg -vf hue=s=0`), com Δ de luminância ≥ 0,15. Lua e lanternas ficam dentro do limite de 2 luzes.
3. **AMB-02 (quando o Mapa entregar o MAP-02):** visual das 8 zonas, com uma captura por zona de dia e 3 à noite.

### Para a **Sessão principal**
1. **PRI-04 (P0):** escrever no BRIEF §6 quem é dono de cada chave de `data/mata_sem_volta/ambiente.json`. Hoje o Mapa, a Ambientação e o Desempenho querem o mesmo arquivo.
2. **PRI-01:** os 6 testes de sim (duração, largada justa, ritmo, dano sem aviso, retorno sem emboscada e criaturas voltando aos poucos) rodando no `m1_prova.json` real.
3. **PRI-02:** o cérebro dos Mortos da Mata com teste, antes do ANI-04 chegar, para os clipes terem onde entrar.
