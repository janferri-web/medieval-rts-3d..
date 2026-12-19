---
status: draft
date: 2026-12-19
author: combat-feel (Claude)
approved-by: pendente
---

# Sensação do combate e do movimento — Lâmina: Jornada Samurai

> Análise quadro a quadro dos 21 vídeos de referência do usuário, comparada com o corte do
> Godot (`heroi_previa.mp4` e a gravação `gG/mv/`). As referências servem só de conceito:
> copiamos mecânica e sensação, nunca nomes, personagens, interface ou modelos.
> Quadros extraídos em `/tmp/claude-0/s/871126873025/scratchpad/sensacao/` (`ref/`, `burst/`, `nosso/`).
> A maioria dos vídeos foi gravada a 24 q/s (41,7 ms por quadro), e a precisão das medidas é de ±1 quadro.
> Os números marcados com ≈ foram estimados a olho sobre o mosaico.

## 1. Visão geral (Overview)

As regras do nosso combate já estão no ritmo das referências. O corte leve leva 0,42 s com
impacto aos 0,15 s; nas referências, o corte leve dura ≈0,33 s e o impacto vem no 2.º ou 3.º
quadro. O aparo, a esquiva com i-frames e a quebra de postura também batem. **O que falta é a
apresentação.** Os quatro piores problemas são:
1. A câmera é longe e aberta: o herói ocupa 14–34% da altura da tela, contra 40–55% nas referências.
2. Em duelo, a câmera fica atrás do herói e na linha do inimigo, e o corpo do herói esconde o oponente.
3. Os efeitos de impacto estão errados:
   - anéis no chão com um quadrado translúcido em volta;
   - "bolhas" vermelhas enormes no lugar de sangue;
   - rastro da lâmina em forma de cartão branco;
   - textos e "!" na tela.
4. A locomoção com alvo travado roda os clipes de andar a 2,5–3,6× a velocidade natural, e os pés deslizam.

Este documento propõe uma lista priorizada:
- **P1:** só vista, câmera e efeitos. Não mexe na simulação nem na paridade.
- **P2:** ajustes no `TUNING`. São feitos no JS e regerados, e mantêm a paridade se o
  `esperado_js.json` for regerado.
- **P3:** conteúdo novo (clipes) e IA.

Toda resposta continua visual e sonora: **nenhum texto, número ou contador durante a luta.**

## 2. Regras detalhadas (Detailed Rules)

### 2.1 Referências, vídeo a vídeo

Os nomes de jogo aparecem só quando o próprio vídeo mostra o título.

| Vídeo | O que é | Mecânicas que valem a pena (medidas) |
|---|---|---|
| `00e3e1c0` | Ação sombria estilo soulslike; duelo contra chefe num campo de flores. | **Corte leve** de 8 q (0,33 s): 2 q de preparo, 2 q ativos e 4 q de recuperação. **Pesado** de 10 q: 4 q de preparo (170 ms), 3 q ativos e 3 q de recuperação. **Câmera de duelo lateral:** a linha herói→inimigo fica a ≈60° do eixo da câmera, e o herói ocupa ≈50% da altura. Ao reposicionar, a câmera gira ≈45° em 6 q (0,25 s). A pose da execução fica parada por 7 q (0,29 s). |
| `0d6e900f` | *Phantom Blade Zero* (título no vídeo); chefe. | **Meia-lua vermelha:** brilho de 4 q (170 ms), com faíscas e rastro de chão por até 12 q (0,5 s). **Golpes grandes do chefe:** a câmera recua, e o herói cai para ≈25–30% da altura. **Esquiva:** deixa uma pós-imagem por 2–3 q. |
| `0f8c83a6`, `b686e0af` | Fantasia ocidental (o mesmo vídeo duas vezes); arqueiro escalando um golem. | **Mira:** câmera sobre o ombro, com o herói no terço esquerdo e ≈60% da altura. **Ponto fraco:** brilha (roxo) e é o alvo do tiro. **Gigante andando:** a câmera treme leve e contínua. |
| `33055b96` | **Não é jogo** (apresentação de dança). | Descartado. |
| `51f3a667` | *Onimusha: Way of the Sword* (trailer). | **Aparo:** clarão branco de 3 q (125 ms) com faíscas radiais; o inimigo recua por 3 q. **Preparo de inimigo comum:** naginata segurada por ≈18 q (0,75 s). **Corte mortal:** 3 q com borrão, e o jato de sangue dura 8 q (0,33 s). **Troca arco→espada:** com passo lateral de 4 q (165 ms). |
| `575e9050` | Hack-and-slash mitológico; mostra contador de combo, que **não** queremos. | **Rastro de fogo:** largo, com onda no chão de ≈8 q. **Sangue:** fica no chão. **Câmera:** fixa e longe (herói ≈10%), o que serve para multidões, não para duelos. |
| `63447121` | Fantasia ocidental; arqueiro contra dragão. | **Câmera de ombro:** herói em ≈55–60% da altura, e o FOV abre para enquadrar o monstro. **Disparo:** brasas e faíscas. |
| `742d028b` | Ação sombria; chefe num salão. | **Aparo do chefe:** preparo de 7 q (0,29 s) com rastro dourado (leitura). **Contato:** clarão de 7 q, com o mundo a ≈30% da velocidade e faíscas por mais 3 q. **Depois:** a câmera chega ≈30% mais perto e faz um plano de contra-golpe de ≈0,9 s. |
| `7ad03aba` | Samurai em mundo aberto (interface em português); luta em grupo numa escadaria. | **Golpe imbloqueável:** a arma brilha em vermelho por ≈20 q (0,8 s) antes. **Golpe forte:** arremessa o corpo inteiro. **Câmera:** baixa e perto (herói ≈45%). |
| `819cd502` | Samurai da era PS2; 1 contra 2 numa vila à noite. | **Grupo:** os inimigos esperam a vez a ≈3–4 m. **Corte:** o corpo pisca em vermelho por 2 q. **Câmera:** média (herói ≈25%), parecida com a nossa arte. |
| `928c0bd2` | *Ghost of Tsushima* (legenda no vídeo); mortes brutais. | **Investida:** ≈4 m em 3 q. **Morte:** jato de sangue em arco e poça no chão. **Na água:** respingos a cada passo. **Execução:** a câmera chega perto. |
| `a5d4986d` | *Phantom Blade Zero* (logo no vídeo). | **Rajadas:** 3–4 cortes em ≈0,5 s, com meia-luas vermelhas. **Sangue:** marcas no chão que ficam. **Câmera:** média (≈30%). |
| `a9d37e5a` | Ação estilo Nioh (interface em espanhol); grupo de 5–6. | **Ataques:** só 1–2 inimigos atacam por vez. **Câmera:** mais alta e longe no grupo (≈25%). **Almas:** vermelhas, flutuam sobre os corpos. |
| `c7874b5f` | Samurai da era PS2; duelo numa ponte. | **Duelo:** 1 contra 1, e os outros esperam. **Golpe pesado:** rastro largo de 3 q e hit-stop de 3 q (125 ms). |
| `d7ad6189` | *Onimusha: Way of the Sword* (legenda); chefe ogro. | **Telegrafia:** brilho no corpo do chefe. **Golpe de área:** a câmera recua. **Impacto:** detritos por 5–8 q. |
| `ddb99f24` | *Onimusha: Way of the Sword*, exploração. | **Câmera de exploração:** perto (herói ≈50%). **Herói:** gira 180° em ≈5 q (0,21 s) e leva ≈7 q (0,29 s) do parado à corrida cheia. |
| `deaa61b1` | *Onimusha: Way of the Sword*, lutas em grupo. | **Investida:** 3 q (125 ms), fecha ≈2–3 m. **Deflexão:** clarão de 4 q. **Sangue:** spray fino, não bolhas. **Chute:** abre a guarda. |
| `e6ba7aba` | Luta de anime estilo ninja. | **Choques:** um a cada ≈8–10 q (0,35–0,4 s), com hit-stop de 3 q (125 ms). **Cada choque:** clarão branco de 1 q, linhas de velocidade por 2–3 q e faíscas por 6–10 q. |
| `fa6d1aab` | *Onimusha: Way of the Sword*, grupo na floresta. | **Troca de alvo:** a câmera gira ≈90° em 6 q (0,25 s). **Herói:** ataca a cada ≈8 q. **Inimigos:** um ataca por vez. **Deflexão:** brilho azul de 2 q. |
| `fce763c6` | Samurai da era PS2; 3 inimigos na vila. | **Investida:** fecha ≈3 m em 2–3 q. **Impasse:** os três seguram a guarda por ≈0,4 s. **Golpe pesado:** hit-stop de ≈5 q (0,2 s). |

### 2.2 Lacunas: referência × nosso jogo

"Nosso" vem do código: `sim_dados.gd`, `camera_jogo.gd`, `vista_ator.gd` e `efeitos.gd`.

| Aspecto | Referências (medido) | Nosso | Lacuna |
|---|---|---|---|
| Arranque da corrida | 0→cheia em ≈0,29 s, com passo de arranque | `accel 34` dá 0→5,2 m/s em 0,15 s, sem clipe de arranque | Responde bem, mas não tem peso. |
| Parada | ≈0,2–0,25 s, com pé plantado | `decel 26` = 0,2 s; o clipe de corrida desacelera e desliza até `speed<0,45`, depois troca para idle (fade 0,18) | Desliza e "estala". |
| Giro / pivô | 180° em ≈0,21 s, com o corpo inclinado | `turn 16 rad/s` (0,2 s) e suavização de yaw 28/s; sem inclinação | O tempo está certo, mas parece um boneco rígido. |
| Disparada | 5–6 m/s, câmera +FOV | `sprint 7,2`, `blSprint` a 1,47× (nat. 4,89) | Aceitável. |
| Passo lateral travado | ≈1,6–2,2 m/s, com clipes de strafe | `strafe 3,4` com `klWalkL/R` (nat. 0,95) a **3,6×**, e `klWalk` a 2,5× para frente | **Os pés deslizam e o passo fica acelerado.** |
| Ritmo da cadeia | Um corte a cada 0,33–0,4 s | `cancel` em 0,25–0,28 s (L1/L2/L3) | Bom. Pode ganhar ≈0,03 s de peso. |
| Preparo / compromisso | Leve: 2 q (≈85 ms). Pesado: 4 q (≈170 ms) | L1 com `hit` 0,15; H com `hit` 0,40 | Bom. |
| Ímã / avanço | Fecha 2–4 m em 3 q (≈0,125 s) | `lunge` × 2,2 se d > 3 m; `pickTarget` com 5,5 m e 1,4 rad | Bom, mas não lê como investida: não há borrão nem pós-imagem. |
| Hit-stop | Leve ≈2 q (0,06–0,08 s). Pesado/choque 3–5 q (0,12–0,2 s). As faíscas continuam se mexendo | `light 0.05`, `heavy 0.09`; o mundo congela e as partículas andam a 2% (`rdt*0.02`) | Curto e "morto". |
| Cambaleio do inimigo | Leve ≈0,3 s; pesado ≈1 s com corpo arremessado | `hit` 0,42 s (0,6 pesado); `stagger` 0,95 s; empurrão de 0,78 × `push` m | Bom. |
| Rastro da arma | Arco contínuo e afinado, 3–4 q; meia-lua no pesado | Um ponto por quadro e vida de 0,14 s. Num golpe rápido vira um "cartão" branco de 2–3 segmentos | **Feio.** |
| Sangue / faíscas | Spray fino, gotas esticadas, jato em arco, poça no chão | Nuvens de 0,26–0,48 m com α 0,85, e "bolha" vermelha chapada na execução | **Feio e opaco.** |
| Aparo | Clarão branco/dourado na lâmina por 3–7 q, faíscas, mundo a ≈30% e câmera que chega perto | hit-stop 0,12, lento 0,35 s a 35%, faíscas 60, **anel de 2,6 m no ar** e tinta branca na tela | O anel é ruído. Falta o clarão no ponto de contato. |
| Postura | Quebra = clarão, cambaleio, som de metal | Anel dourado no chão e no HUD; `_lento(0.4, 0.35)` | Os anéis de chão saem com quadrado (ver §4). |
| Esquiva | Passo de 2,5–3 m em ≈0,3 s, com pós-imagem | `dist 4.0` em 0,38 s; i-frames 0,24; para frente sai `blSprint` acelerado | Longa demais para câmera perto. A esquiva para frente parece corrida. |
| Pressão inimiga | 1 atacante corpo a corpo por vez (2 com arqueiro); outros a 3–5 m; brilho vermelho ≈0,8 s antes do imbloqueável | `tokens` 2 (normal); losango "!" no HUD | O "!" é texto. Falta o brilho na lâmina em 3D. |
| Câmera: distância e FOV | Herói em 40–55% no duelo e 25–35% no grupo | `fov 55` vertical (≈98° horizontais a 20:9), `dist 4.3 +0.7 duelo +0.35 trava` → **≈33%** (gG) e **≈14%** (prévia) | **Herói pequeno demais.** |
| Câmera: enquadramento da trava | Linha da luta a 40–60° do eixo; inimigo sempre visível | `duelAngle 0.42` (24°), `shoulder × (1−0,7·duel)`; o herói tapa o inimigo (gG, quadro com o lanceiro) | **Oclusão.** |
| Tremor / FOV kick | Empurrão direcional curto; tremor só no pesado | Tremor aleatório 0,18 m × trauma²; leve 0,22 (≈0,9 cm), pesado 0,42 (≈3 cm); FOV −1,2/−3 | Bom. Falta o empurrão direcional. |
| Animação (vídeo nosso) | — | Pés deslizam na trava. O chapéu some quando a câmera encosta (fade perto). Vácuo de 300 ms após o aparo (quadros 120–128 da prévia). Faixa "Saqueadores da clareira" durante o combate | Ver P1/P2. |

### 2.3 Lista priorizada de mudanças

Legenda de paridade:
- **V:** só vista. Não toca a simulação; paridade intacta.
- **J:** muda o `TUNING` em `coroas/src/lamina/sim.js`, regera `sim_dados.gd` com
  `tools/trace-gerar-dados.mjs` e regera `tests/esperado_js.json` com
  `trace-js.mjs esperado`. O jogo web muda junto, e a paridade continua valendo.
- **G:** lógica só no GDScript. Quebra a paridade, e é preciso atualizar as expectativas.

#### P1 — maior ganho, menor trabalho (vista, câmera e efeitos; paridade intacta)

| # | Mudança | Onde | Atual → alvo | Par. |
|---|---|---|---|---|
| 1 | **Aproximar a câmera e fechar o FOV** | `camera_jogo.gd` `CAM` e `data/floresta/ambiente.json` `render.fov` | `fov` 55 → **47**; `dist` 4,3 → **3,9**; `duelDist` 0,7 → **0,5**; trava +0,35 → **+0,15**; `height` 1,55 → **1,45**; `pitch` 0,24 → **0,20**. Alvo: herói com **40–45%** da altura no duelo travado (F1) | V |
| 2 | **Enquadrar o duelo de lado e acabar com a oclusão** | `camera_jogo.gd` | `duelAngle` 0,42 → **0,70** rad; ombro `× (1−0,7·duel)` → **`× (1−0,2·duel)`**; `duel` sobe a 1,6/s → **4/s**. Regra nova: se o inimigo em foco estiver a < 0,30 rad do centro da tela **e** atrás do herói (F2), forçar `duel_side` e girar a **6/s** sem zona morta | V |
| 3 | **Grupo abre o plano** | `CAM.crowd`/`crowdMax` | `crowd` 0,3 → **0,45** por inimigo além do 1.º; `crowdMax` 1,4 → **2,0**; mais **+1,5° de FOV** por inimigo, até +6°. Alvo: ≈30–35% com 4 inimigos | V |
| 4 | **Zero texto na luta** | `hud.gd` | Trocar o losango "!" do golpe vermelho por **brilho vermelho na lâmina em 3D** (`vista.flash` mais um sprite aditivo de 0,35 m em `ponto_lamina(0.7)`, pulsando a 8 Hz) e pelo som `perigo`. A cruz 2D do `glint` vira um sprite 3D branco (0,25 s). `banner`/`local_` ficam proibidos se houver inimigo vivo a < 15 m (adiar até o fim do encontro). Confirmar que nenhum contador de combo é desenhado | V |
| 5 | **Impacto sem anéis** | `jogo.gd` eventos `hit`/`parry`/`postureBreak`/`perfectDodge` e `efeitos.gd` | Tirar `fx.anel` desses quatro eventos (fica só em pouso, salto e mergulho). No lugar entra um **clarão de contato**: billboard aditivo de 0,8 m (leve) a 1,4 m (pesado/aparo) que dura **1 q cheio + 3 q decaindo** (≈0,1 s). No aparo, a cor é branco-dourada e 60 faíscas **esticadas** pela velocidade (×4) | V |
| 6 | **Sangue de verdade** | `efeitos.gd` `sangue()` | Partículas de 0,26–0,48 m → **0,04–0,12 m** esticadas pela velocidade (comprimento 3–5×); quantidade 12–18 → **30–50**; `g` 0,04 → **9,8**; vida 0,35–0,6 s; α 0,85 → 1,0 no núcleo. Mais **marca no chão** (decal de 0,3–0,6 m que dura 8 s, no máximo 24 vivas). A execução ganha um jato em arco (60 gotas num leque de 40°). Tirar a "bolha" chapada | V |
| 7 | **Rastro contínuo** | `efeitos.gd` `rastro()`, `jogo.gd` `_rastro` | De 1 ponto por quadro → **sub-amostrar** com Catmull-Rom até a distância entre pontos ficar ≤ **0,08 m** (F3). Vida 0,14 → **0,10 s** (leve) / **0,18 s** (pesado, HC, execução). Largura afinando na ponta. Cor por golpe: leve branco-azulado, pesado dourado, execução/Clarão vermelho. **Congela** no hit-stop (não desbota) | V |
| 8 | **Hit-stop vivo** | `jogo.gd` (passo de `fx.atualizar`) e `vista_ator.gd` | No hit-stop, as partículas andam a **0,25×** `rdt` (hoje 0,02×). A vítima treme ±**0,03 m** a 50 Hz (só a malha). A câmera leva um **empurrão direcional** de 0,05 m (leve) a 0,12 m (pesado) no sentido do golpe, que volta em 0,12 s. Reservar o tremor aleatório para pesado, chão e dano recebido | V |
| 9 | **Inclinação no giro e no arranque** | `vista_ator.gd` (`raiz.rotation`) | Rolagem `−0,06·ω` com teto de **±10°** e aceleração para frente/trás **±8°** (F4), que voltam com meia-vida de 0,1 s. Desligado em golpes, esquiva e trava | V |
| 10 | **Trava sem pés deslizando (curto prazo)** | `vista_ator.gd` ramo `"move"` com trava | Teto do ritmo dos clipes de andar em **1,6×**. Com trava e `|frente| > 0,6`, `speed > 2,4`: usar `klRun`. Para trás, `klWalkB` com teto de 1,6× | V |
| 11 | **Chapéu e câmera** | `camera_jogo.gd`, fade perto | Com a câmera mais perto (#1), subir o "perto" mínimo de colisão de 0,9 → **1,2 m** e baixar o fade do chapéu só abaixo de 0,8 m. Hoje ele some a ~1 m | V |

#### P2 — sim (feito no JS e regerado; paridade mantida com expectativas novas)

| # | Mudança | Chave (`TUNING`) | Atual → alvo | Par. |
|---|---|---|---|---|
| 12 | Hit-stop com peso | `hitstop` | `light` 0,05 → **0,07**; `heavy` 0,09 → **0,12**; `finisher` 0,10 → **0,14**; `block` 0,04 → **0,05**; `parry` fica em 0,12 | J |
| 13 | Passo lateral travado mais lento | `player.strafe` | 3,4 → **2,2** m/s (o andar defendendo fica em 1,8) | J |
| 14 | Esquiva curta e legível | `dodge` | `dist` 4,0 → **3,2**; `dur` 0,38 → **0,34**; `iframes` 0,24 (fica: 70% da esquiva); `cancel` 0,28 → **0,24** | J |
| 15 | Um atacante por vez no normal | `DIFFICULTY.normal.tokens` | 2 → **1** (mais 1 vaga só para o lanceiro e para quem ataca de longe); fácil 1, difícil 2 → **2** | J |
| 16 | Arranque e parada com peso | `player.accel` / `decel` | 34 → **26** (0→5,2 m/s em 0,2 s) / 26 → **22** (para em 0,24 s) | J |
| 17 | Ritmo da cadeia um pouco mais pesado | `moves.L1/L2.cancel`, `L3.cancel` | 0,25 → **0,27**; L3 0,28 → **0,30** (o corte fica ≈0,3 s, como nas referências) | J |

#### P3 — conteúdo e IA (mais trabalho)

| # | Mudança | Onde | Detalhe | Par. |
|---|---|---|---|---|
| 18 | **Strafe e guarda de verdade para o herói** | `tools/exportar-personagens.cjs` → `clipes.json` | O esqueleto do herói é **igual** ao do `bandido` (58 ossos, mesmos nomes). Exportar `swStrafeL/R` (nat. 0,94 m/s), `swGuard`, `swRetreat`, `nvDash` e `nvDashCut` para o `heroi`. A 2,2 m/s, o ritmo fica em ≈2,3× com `sw*` e cai para ≈1,2× se o strafe virar meia-corrida (`nvRun`) | V |
| 19 | Arranque, parada com pé plantado e pivô de 180° | clipes novos e `anim/misturador.gd` | Parada: escolher a fase da passada mais próxima do pé plantado (0 ou 0,5) e misturar para idle em 0,2 s. Pivô: tocar um clipe de 0,25 s quando o giro pedido passar de 2,4 rad com `speed > 3` | V |
| 20 | Esquiva para frente | `vista_ator.gd` ramo `"dodge"` | Trocar o `blSprint` acelerado por `nvDash` (#18), ou por pose fixa inclinada 15°, com **pós-imagem** (3 cópias translúcidas, 0,06 s entre elas) | V |
| 21 | Reações direcionais e recuo de aparo nos inimigos | clipes `blRecoil`/`gnDeflect` para todos | O inimigo aparado recua 0,3 m em 3 q e mostra a lâmina rebatida. Hoje há um vácuo de ≈0,3 s sem leitura | V |
| 22 | IA de grupo legível | `sim.js` (`circle`) | Os que esperam rodeiam a 3,5–5 m. Só flanqueiam pelas costas quando não há atacante. Entre preparos de atacantes diferentes, no mínimo **0,6 s** | J |
| 23 | Investida que se lê | `vista_ator.gd` | Golpes com `lunge` × 2,2 > 1,5 m ganham borrão (rastro do corpo de 0,1 s) e FOV +3° | V |

### 2.4 Toque e celular

- **Buffer de entrada:** 0,35 s (`bufferT`) é bom para ataques no toque.
  - A esquiva deve guardar só **0,2 s**. Com 0,35 s, ela "rouba" o próximo golpe. (J: mudança de lógica em `bufferInput`; ver se o JS aceita a mesma regra.)
  - O aparo não usa buffer e deve continuar assim.
- **Janela de aparo no toque:** a tela tem ≈50–80 ms de latência. No toque, usar `parryWindow` **0,18** em vez de 0,16.
  - Essa regra fica atrás de uma flag `toque` na entrada, como opção do jogador ("assistência de aparo"), porque mexe na sim (J).
- **Ímã:**
  - Com toque, o `pickTarget` fica com **6,5 m** e **1,6 rad** (hoje 5,5 m e 1,4 rad).
  - Com alvo entre 3 e 6 m, o 1.º golpe da cadeia vira uma investida que fecha até **3,5 m em 0,125 s**. É o que fazem as referências.
  - Força do giro de mira no ataque: virar até 100% para o alvo escolhido no 1.º quadro (hoje já vira; manter).
- **Trava:** no toque, a **trava suave** (`focus_enemy`, sem R1) é o padrão. O R1 fica para a trava dura. Arrastar rápido (> 900 px/s) na metade direita troca de alvo para o lado do arraste.
- **Layout (`toque.gd`):**
  - A esquiva (L1) fica a ≈165 px do botão de defesa. Aparar e esquivar pedem o mesmo polegar em cantos opostos.
  - Proposta: esquiva como **deslizar** em qualquer direção sobre o grupo de botões, ou botão de esquiva entre □ e ○.
  - □ e ○ passam de raio 36 → **42**, porque são os mais usados.
  - Os rótulos dos botões são interface fixa, não texto de luta. Continuam, mas sem nada piscando no centro da tela.
- **Resposta sem texto:** todo aviso é luz na lâmina, som e vibração.
  - Aparo perfeito: vibração de 25 ms.
  - Golpe recebido: 40 ms.
  - Quebra de postura: 60 ms.
  - Usar `Input.vibrate_handheld`, com opção de desligar.

## 3. Fórmulas (Formulas)

**F1. Fração da tela ocupada pelo herói**

`H = 2 · d · tan(fov/2)`
`fração = altura_herói / H`

| Símbolo | Valor | Descrição |
|---|---|---|
| d | m | distância câmera→pivô: `dist + crowd·(n−1) + trava + duelDist·duel − 0,5·punch` |
| fov | graus | FOV vertical do Camera3D (Godot e three medem na vertical) |
| altura_herói | 1,86 m | `clipes.json` → `heroi.altura` |

- **Hoje:** d = 4,3 + 0,7 + 0,35 = 5,35, fov 55 → H = 5,57 m → **33%**. Bate com o quadro medido em `gG/mv`.
- **Alvo #1:** d = 3,9 + 0,5 + 0,15 = 4,55, fov 47 → H = 3,96 m → **47%** no duelo travado.
  - Com 4 inimigos (+1,35 m, +4,5° de FOV): H = 5,74 m → **32%**.
- **Limites:** fração no duelo entre 0,40 e 0,50; com grupo de 4 ou mais, ≥ 0,28.

**F2. Oclusão do inimigo**

`θ = |wrap(yaw_câmera − atan2(foco − herói))|`

- **Condição:** há oclusão se `θ < 0,30 rad` e `dist(câmera, foco) > dist(câmera, herói)`.
- **Ação:** `duel_side = sign(wrap(yaw − want))` (ou +1 se for zero); girar com `k = 6/s` até `θ ≥ duelAngle`.

**F3. Sub-amostragem do rastro**

`n = ceil(|ponta_t − ponta_{t−1}| / 0,08)`, com 1 ≤ n ≤ 8

- **Pontos novos:** Catmull-Rom com `p_{t−2}, p_{t−1}, p_t` e a extrapolação `2p_t − p_{t−1}`, para a base e para a ponta.
- **Exemplo:** L1 a 30 q/s, ponta a ≈1,1 m do pulso girando a ≈14 rad/s → 0,5 m por quadro → n = 7.

**F4. Inclinação do corpo (só a vista)**

- `roll = clamp(−0,06 · ω, −0,175, 0,175)`, com ω = giro do yaw em rad/s.
- `pitch = clamp(0,012 · a_frente, −0,14, 0,14)`, com a_frente em m/s².
- **Suavização:** `x += (alvo − x) · (1 − exp(−7·dt))`.
- **Exemplo:** giro de 180° em 0,2 s (ω ≈ 15,7) → roll = 0,94 rad, limitado a **0,175 rad (10°)**.

**F5. Hit-stop percebido**

`t_congelado = TUNING.hitstop.k`

- **Partículas:** andam `0,25 · t_congelado`.
- **Tremor da vítima:** `0,03 · sin(2π·50·t) · (1 − t/t_congelado)`.
- **Faixa-alvo:** leve 2 q a 30 q/s (0,07 s); pesado 3–4 q (0,12 s). Os choques do anime medem 3 q, ou 0,125 s.

**F6. Empurrão direcional da câmera**

- `off = dir_golpe · A · e^(−t/0,04)`, com A = 0,05 m (leve) / 0,12 m (pesado) e duração de 0,12 s.
- **Soma:** entra junto com o `trauma²` atual, que fica só para pesado, chão e dano recebido.

## 4. Casos-limite (Edge Cases)

- **Hit-stop durante câmera lenta:** os dois se multiplicam. O hit-stop é absoluto (tempo real) e a câmera lenta é retomada depois. Hoje é assim na sim, e fica igual.
- **Hit-stop seguido:** em 3 inimigos atingidos pelo mesmo golpe, aplicar **um** hit-stop pelo maior, não somar. A sim já usa `max`.
- **Câmera perto em lugar apertado:** a colisão encurta para no mínimo 1,2 m (#11). Abaixo de 0,8 m, o chapéu e a cabeça ganham fade.
  - Na floresta densa, a câmera mais perto **reduz** os cortes de colisão em troncos.
- **Duelo com vários inimigos:** o enquadramento lateral (#2) vale só para o foco. Se surgir um atacante fora da tela (> 1,2 rad do eixo e < 4 m), o `crowd` sobe na hora e a câmera não gira sozinha. O aviso é o brilho vermelho na lâmina e o som vindo da direção.
- **Inimigo morre no meio da cadeia:** a trava suave pula para o próximo em até 4 m, sem girar mais de 1,2 rad num quadro (k = 6/s).
- **Retrato:** o `fovPortrait` fica em 70 (o herói continua visível). As regras #1–#3 valem só na horizontal.
- **Arco:** a mira (`aim`) sobrepõe a distância e o ombro, como hoje. O #1 não altera a mira.
- **Execução:** o plano lateral (`cine`) e as faixas pretas continuam (não são texto). O jato de sangue em arco (#6) sai no `kill 0.48`.
- **Celular fraco:** o sangue respeita o teto de partículas do `efeitos.gd`. Os decals ficam em 24 (12 em `celular`). A sub-amostragem do rastro fica limitada a n ≤ 8.
- **Fog sobre efeitos aditivos:** no renderizador Compatibility, a neblina **soma cor** a quads aditivos mesmo com α = 0. É a causa provável do quadrado em volta dos anéis.
  - Os materiais de `anel`, `rastro`, faíscas e clarão precisam de `render_mode fog_disabled`, ou do equivalente no StandardMaterial3D.
  - Confirmar com captura de tela antes e depois.
- **Paridade:** os itens J mudam números que o `trace-js.mjs` compara (hit, parry, duração).
  - Regerar `tests/esperado_js.json` no mesmo commit em que se regera `sim_dados.gd`.
  - Nenhum item G foi proposto.

## 5. Dependências (Dependencies)

- **GDDs:**
  - `design/gdd/combate.md` (golpes, aparo, esquiva, hit-stop);
  - `adversarios.md` (tokens, `circle`, cambaleio);
  - `chefes.md` (aparo de chefe, telegrafia);
  - `arco.md` (câmera de mira).
- **Vista:**
  - `lamina-godot/game/camera_jogo.gd` (`CAM`, `focus_enemy`, `avoid_jornada`);
  - `vista_ator.gd` (`animar`, `_loco`, `loco_weights`);
  - `anim/misturador.gd` (`locomover`, fases de passada);
  - `efeitos.gd` (`sangue`, `faiscas`, `anel`, `rastro`);
  - `jogo.gd` (eventos → efeitos, `_lento`, passo do `fx`);
  - `hud.gd` (aviso vermelho, glint, banner);
  - `toque.gd` (layout).
- **Sim:**
  - `coroas/src/lamina/sim.js` → `tools/trace-gerar-dados.mjs` → `lamina-godot/sim/sim_dados.gd`;
  - paridade: `tools/trace-js.mjs esperado`.
- **Conteúdo:** `tools/exportar-personagens.cjs` → `assets/personagens/clipes.json` (clipes novos do herói).
- **Dados:** `data/floresta/ambiente.json` (`render.fov`).

## 6. Critérios de aceitação (Acceptance Criteria)

Cada critério visual exige captura retida em `production/qa/evidence/sensacao/`, com o antes e o depois na mesma cena e semente.

- [ ] **Enquadramento:** em 1280×720, duelo travado contra 1 soldado, o herói mede **40–50%** da altura da tela. Com 4 inimigos a < 7 m, mede **≥ 28%**.
- [ ] **Oclusão:** num duelo de 20 s gravado pelo robô (semente 1), o inimigo em foco fica escondido atrás do herói em **< 5%** dos quadros. Medir pela projeção do centro do inimigo dentro do retângulo projetado do herói.
- [ ] **Nenhum texto na luta:** com inimigo vivo a < 15 m, o `hud.gd` não chama `_texto` fora da barra fixa (vida, fôlego e arma). Sem "!", número, contador ou faixa. Verificar com teste que conta chamadas de `_texto` por quadro.
- [ ] **Sem anéis no impacto:** os eventos `hit`, `parry`, `postureBreak` e `perfectDodge` não criam `anel`. Os anéis de pouso não mostram quadrado em captura com neblina ligada.
- [ ] **Rastro contínuo:** em L1 a 30 q/s, a distância máxima entre pontos consecutivos do rastro é **≤ 0,08 m**, e o rastro some em ≤ 0,10 s (leve).
- [ ] **Sangue:** nenhuma partícula de sangue com mais de 0,12 m de lado. Os decals no chão somem em 8 s e nunca passam de 24.
- [ ] **Hit-stop (itens J):** L1 congela 0,07 s; H, 0,12 s; aparo, 0,12 s. A diferença de quadros congelados na gravação a 60 q/s é de 4/7/7 ±1. As faíscas se movem durante o congelamento.
- [ ] **Locomoção travada:** o ritmo de nenhum clipe de andar passa de **1,6×** a velocidade natural (log do `misturador`). Os pés não deslizam mais de 0,1 m por passada na captura lateral.
- [ ] **Esquiva (J):** a esquiva cobre 3,2 m ±0,05 em 0,34 s, com i-frames de 0,24 s. Na prévia, a esquiva para frente não usa `blSprint`.
- [ ] **Pressão (J):** no normal, nunca há 2 inimigos corpo a corpo em `attack` ao mesmo tempo (teste de 120 s, semente 1–3).
- [ ] **Paridade:** `trace-js.mjs esperado` foi regerado, e os testes do Godot (`tests/`) passam com o `esperado_js.json` novo nos cenários arena#1, arena#2, névoa, dunas, general e jornada.
- [ ] **Toque:** no celular, um aparo feito 0,17 s antes do impacto conta com a assistência ligada e não conta com ela desligada.

## 9. Referências novas (2 vídeos, 2026-12-19) (New References)

> **Estudo interno.** Os mosaicos `production/qa/evidence/ref2-*.png` são capturas de jogos de
> terceiros, usadas só para estudo da equipe. Não entram no jogo, em material de divulgação nem em
> repositório público. Copiamos o conceito (tempo, enquadramento, leitura), nunca arte, nomes ou
> interface.
> Quadros em `/tmp/claude-0/s/871126873025/scratchpad/ref2/` (4 q/s nos mosaicos gerais e 8 q/s
> nos trechos de ação). Os dois vídeos estão a 24 q/s (41,7 ms por quadro), gravados de uma tela com
> barras laterais. A precisão é de ±1 quadro, e os números com ≈ foram estimados a olho.
> Esta seção lista **só o que é novo ou diferente** de §1–§6, de `golpes-combos.md` e de
> `combate.md` (incluindo as mudanças P2 de 2026-12-19).

### 9.1 O que cada vídeo mostra

**`72dc0b03` (12,8 s): luta em grupo num acampamento de areia, de dia.**
- **Câmera:** alta e longe, inclinada ≈35° para baixo. O herói ocupa ≈25–30% da altura da tela, e
  dá para ver 3–4 inimigos e os corpos no chão ao mesmo tempo.
- **0,0–0,6 s:** golpe de ombro ou chute que **arremessa** o inimigo ≈2,5–3 m. O corpo rola no chão, com
  nuvem de areia por 3–4 q. O inimigo fica caído, e um ícone de botão aparece sobre o corpo:
  é a finalização no chão.
- **1,1–2,3 s:** um inimigo fora da tela prepara um ataque à distância. Um **traço vermelho na borda
  da tela** aponta para ele por ≈1,1 s, até ele entrar no quadro. O aviso volta em 10,75–11,75 s.
- **2,25–2,9 s:** o herói corre ≈3–4 m até o próximo alvo, e a câmera gira junto com borrão de
  movimento por ≈0,6 s (15 q).
- **3,0–5,0 s:** o herói fica parado numa pose de ≈2 s ao lado de um inimigo ajoelhado, e a barra
  de recurso esvazia. Pode ser uma técnica carregada; a leitura não é clara e não serve de base.
- **5,0–10,5 s:** sem inimigo perto, o **HUD some por completo** e volta junto com a ameaça.
- **7,0 s:** ao ser atingido pelo inimigo de escudo, aparece um **estouro de faíscas douradas**
  (≈2–3 q) no ombro do herói: é a defesa.
- **Interface:** uma fileira de ≈10 contas pequenas no canto inferior esquerdo, ícones sobre a
  cabeça só nos inimigos especiais (um de escudo e um de elite) e sangue que fica na areia.

**`9398bdbd` (14,6 s): duelo 1 contra 1 num campo de folhas vermelhas ao pôr do sol.**
- **Câmera:** fixa, baixa e de lado. A linha entre os dois lutadores fica a ≈80–90° do eixo da
  câmera, e os dois aparecem de corpo inteiro, com ≈40–45% da altura. Quando eles trocam de lado
  (3,25–3,5 s), a câmera **não** vira. Não há interface nenhuma.
- **1,25–1,75 s:** investida de abertura que fecha ≈5 m em ≈0,5 s (12 q). É mais lenta e legível do
  que a investida de grupo (§2.1: 3 q).
- **Choques:** 1,75–3,25 s e 8,75–11,75 s, em rajadas de **2–4 trocas** separadas por
  ≈0,4–0,5 s (10–12 q). Cada choque tem faísca branca de 1–2 q na lâmina.
- **Impasse:** 5,0–8,5 s (**3,5 s**) e 12,25–14,5 s. Os dois rodeiam devagar, a ≈4–5 m, com a guarda
  alta, e o vento carrega folhas o tempo todo.
- **9,75 s (8,5 + 1,25):** o herói **abaixa** sob um corte horizontal. O corte do inimigo deixa um
  **arco branco largo** de ≈2–3 q (10,5 s), que mostra a altura do golpe.
- **10,0 s:** golpe recebido. A tela fica **toda vermelha e forte** por ≈3 q (0,125 s) e desbota
  em mais ≈3 q.
- **Folhas:** a cada passo forte e a cada choque, folhas do chão sobem por ≈6–10 q.

Mosaicos (estudo interno):
- `production/qa/evidence/ref2-grupo-investida.png`: vídeo `72dc0b03`, 0–3 s a 8 q/s
  (arremesso, inimigo no chão, aviso fora da tela, corrida até o próximo alvo).
- `production/qa/evidence/ref2-duelo-troca.png`: vídeo `9398bdbd`, 8,5–11,5 s a 8 q/s (investida,
  choque, abaixar, tela vermelha no golpe recebido, arco branco do corte inimigo).
- `production/qa/evidence/ref2-hud-ameaca.png`: vídeo `72dc0b03`, quadros de 0,25 / 2,0 / 7,0 / 10,9 s
  (ícones sobre inimigos, traço de ameaça na borda, faísca dourada, volta do HUD).

**Nosso vídeo atual** (`video-heroi-lutando-v2.mp4`, 16 s a 30 q/s), visto para comparar:
- O herói ocupa ≈35–40% da altura, e o plano de execução com faixas pretas funciona.
- A barra de vida fica sempre no canto superior esquerdo, mesmo andando sem inimigos (0–2 s, 14–16 s).
- Os inimigos mortos caem no lugar, sem arremesso.
- Não existe aviso de ameaça fora da tela.

### 9.2 Itens novos ou diferentes

Legenda de área: **sim** = `sim.js` → `sim_dados.gd` (paridade J); **cena/câmera** =
`camera_jogo.gd`/`jogo.gd`; **HUD** = `hud.gd`; **anim** = clipes e `vista_ator.gd`; **VFX** =
`efeitos.gd`.

| # | Técnica / sensação | O que o vídeo faz (tempo) | O que temos hoje | Recomendação com números | Prior. | Área / arquivo |
|---|---|---|---|---|---|---|
| R1 | **Aviso de ameaça fora da tela** | Um traço vermelho na borda aponta para o atacante fora do quadro por ≈1,1 s, até ele aparecer (`72dc0b03` 1,1–2,3 s e 10,75–11,75 s) | §4 diz "o aviso é o brilho na lâmina e o som", mas a lâmina está fora da tela; não há nada na borda | Quando um inimigo entra em preparo (`windup`) fora do quadro (projeção fora de 0,9× a tela, ou atrás da câmera) e a < 12 m, desenhar **arco/cunha vermelha sem texto** na borda, na direção dele: 60 px de comprimento e 6 px de espessura, α 0,8. Pulsar a 6 Hz nos últimos 0,4 s antes do impacto e sumir 0,1 s depois do impacto ou quando ele entra no quadro. No máximo 3 ao mesmo tempo. Golpe vermelho (`red`): cunha 1,5× maior. Arqueiros de outros clãs na floresta (missão 1) são o caso principal | **P1** | HUD (`hud.gd`, nova `_ameacas_fora()`); lê `e.state`/`e.t` do mundo (V) |
| R2 | **HUD contextual: some fora da luta** | O HUD inteiro some em ≈0,5 s sem inimigo perto e volta junto com o aviso (`72dc0b03` 5,0–10,75 s) | Vida, fôlego e foco ficam sempre na tela (nosso vídeo, 0–2 s e 14–16 s) | Sem inimigo vivo a < 15 m e sem dano por 3 s: o α das barras vai a 0 em **0,5 s**. Volta a 1 em **0,15 s** quando há dano, um inimigo a < 15 m entra em `approach`/`attack`, a vida fica < 30% ou o jogador cura. A vinheta de vida baixa continua sempre | **P2** | HUD (`hud.gd` `_draw`, α global das vitais) (V) |
| R3 | **Arremesso e inimigo no chão** | Chute ou ombro arremessa ≈2,5–3 m, o corpo rola, a areia sobe por 3–4 q e o caído fica disponível para finalizar (`72dc0b03` 0,0–0,6 s) | O chute `K` só abre a guarda (empurrão curto); o estado `down` de inimigo e o `FD` estão só no design (`golpes-combos.md` §2.4) | Implementar o `down` de inimigo: `K` em inimigo `stagger`/`parried`, `KH` e `HH` arremessam **2,6 m em 0,35 s** (curva `1−(1−u)^2`), e o inimigo fica caído **1,4 s** (levantar 0,6 s), vulnerável ao `FD`. Na cena: poeira (folhas na floresta) de 0,6 m por 0,15 s no ponto de queda e tremor leve | **P2** | sim (`K`/`KH`/`HH` → `knockdown`, novo estado `down`, J); anim (`gnDown`/`gnGetUp`); VFX (`poeira()`) |
| R4 | **Rajada e impasse nos duelos com rivais** | Rajadas de 2–4 trocas a cada ≈0,4–0,5 s, separadas por impasses de **2,2–3,5 s** em que os dois rodeiam a 4–5 m (`9398bdbd` 1,75–3,25, 5,0–8,5 e 8,75–11,75 s) | O inimigo comum ataca quando tem vaga (`tokens`); não existe o ritmo de impasse do duelo | Para guerreiros rivais (perfil `duelista`, usado nos participantes de outros clãs na missão 1): depois de **2–4 golpes** (o herói ou ele), o duelista recua 1,5 m e rodeia (`circle`) por **1,8–3,0 s** (semente fixa por ator), a 0,9 m/s, de guarda. Durante o impasse, um golpe do herói é aparado com 60% de chance (não é janela livre). Encerra o impasse quando o herói avança a < 2,5 m | **P2** | sim (IA `adversarios.md`, `circle` + `duelPause`, J) |
| R5 | **Câmera de impasse (duelo largo de lado)** | Plano fixo e baixo; a linha da luta fica a ≈80–90° do eixo, e os dois aparecem de corpo inteiro com ≈40–45% da altura. A câmera não vira quando eles trocam de lado (`9398bdbd` 0–14 s) | §2.3 #2 propõe `duelAngle` 0,70 rad (≈40°), atrás do ombro do herói | Modo novo só no **1 contra 1 com duelista ou chefe humano**, enquanto ambos estão em `circle` por mais de 0,8 s: `duelAngle` → **1,25 rad** (≈72°), câmera a 5,5 m do ponto médio dos dois, altura 1,2 m e `pitch` 0,08. Se o herói cruzar a linha, ficar do lado atual (sem girar 180°). Ao começar a troca de golpes, voltar ao #2 em **0,35 s** | **P2** | cena/câmera (`camera_jogo.gd`, estado `impasse`) (V) |
| R6 | **Golpe recebido: tela vermelha forte e curta** | Vermelho na tela inteira, quase opaco por ≈3 q (0,125 s), desbotando em mais ≈3 q (`9398bdbd` 10,0 s) | `hud.tint(Color(0.55,0,0), 0.35, 0.18)` → α efetivo ≈0,21 por 0,18 s; fraco demais no celular ao sol | Dano comum: α efetivo **0,40** (`tint` 0,65) por **0,22 s**, com curva que segura 0,1 s e desbota. Dano com `knock`: 0,50. Somar a vibração de 40 ms (§2.4). Não usar no dano por bloqueio | **P2** | HUD (`jogo.gd` evento de dano → `hud.tint`) (V) |
| R7 | **Arco do golpe inimigo que mostra a altura** | O corte horizontal do inimigo deixa arco branco largo de 2–3 q, e o herói abaixa por baixo (`9398bdbd` 9,75–10,5 s) | O rastro é só do herói (#7); o inimigo avisa por brilho vermelho na lâmina (#4). O `low` existe na sim, mas a altura do golpe não aparece | Rastro para golpes inimigos pesados com a mesma malha do #7, vida de **0,12 s**, mais largo (0,25 m na base). Cor: **branca** para golpe alto (dá para abaixar), **amarelo-âmbar** para golpe `low` (pular ou aparar) e vermelha para `red`. Fica só nos inimigos a < 8 m (teto de 4 rastros) | **P2** | VFX (`efeitos.gd` `rastro()` reaproveitado) e cena (`jogo.gd` lê `golpe.low`) (V) |
| R8 | **Corrida de troca de alvo com câmera** | Depois de derrubar um, o herói corre ≈3–4 m até o próximo, e a câmera gira junto com borrão por ≈0,6 s (`72dc0b03` 2,25–2,9 s) | #23 (borrão na investida) e a troca suave de alvo (§4) já cobrem o golpe; a corrida entre alvos não tem tratamento | Quando a trava suave muda de alvo a > 3 m e o herói corre até ele, a câmera gira com `k` **8/s** (em vez de 6) e o FOV abre **+2°** por 0,4 s. Sem borrão de tela inteira (custo no celular); usar só o rastro do corpo do #23 | **P3** | cena/câmera (`camera_jogo.gd`) (V) |
| R9 | **Câmera mais alta em grupo** | Com 3–4 inimigos, a câmera fica alta, inclinada ≈35°, e mostra todos e os corpos (`72dc0b03` 0–3 s) | #3 abre só por distância e FOV (`crowd`, +1,5° por inimigo); o `pitch` fica 0,20 | Com **3 ou mais** inimigos a < 7 m: `pitch` +**0,06 rad** por inimigo além do 2.º, até +0,18 (0,20 → 0,38 rad, ≈22°), e `height` +0,25 m. Volta em 0,8 s quando o grupo cai para ≤ 2. Não passar de 0,38 rad, para não esconder o céu e a floresta | **P2** | cena/câmera (`camera_jogo.gd` `CAM.crowdPitch`) (V) |
| R10 | **Investida de abertura do duelo** | Fecha ≈5 m em ≈0,5 s (12 q), legível e com o corpo baixo (`9398bdbd` 1,25–1,75 s) | `R` e o ímã fecham 3,5 m em 0,125 s (para grupo); não há abertura de duelo | Contra duelista a 4–6 m, no impasse (R4), **△ segurado 0,25 s** solta uma investida de **5 m em 0,45 s** que termina em `H`; sai com postura +10 se acertar. Reaproveita o `nvDashCut` (#18) | **P3** | sim (golpe novo `RD`, J); anim (`nvDashCut`) |
| R11 | **Folhas e poeira que reagem à luta** | Folhas do chão sobem a cada passo forte e a cada choque, por 6–10 q; o vento leva folhas o tempo todo (`9398bdbd`). Areia sobe na queda dos corpos (`72dc0b03`) | Os efeitos são sangue, faísca, anel e rastro; o chão não reage | Partícula de **folha** (8–14 por evento, 0,05–0,08 m, gravidade 2 m/s² e arrasto alto, vida 0,6–1,0 s) na esquiva, na investida, no choque de aparo e na queda de corpo (R3). Cor pela textura do chão: folha na floresta, areia nas dunas. Teto: 120 folhas vivas (60 em `celular`) | **P3** | VFX (`efeitos.gd`, `folhas()`) (V) |
| R12 | **Leitura do tipo de inimigo** | Ícone pequeno sobre a cabeça só dos inimigos especiais (escudo e elite); os comuns não têm nada (`72dc0b03` 0,0–0,25 s) | Sem marcas sobre inimigos (decisão do usuário: sem nome e sem vida) | **Sem ícone e sem texto.** Na missão 1, os participantes de outros clãs se leem pela **cor do clã** (faixa ou capa com cor forte), e o elite ganha um **cordão vermelho** no ombro, com brilho leve (emissão 0,3) quando está a < 10 m. O escudo se lê pela silhueta | **P3** | anim/arte (materiais por clã em `vista_ator.gd`) (V) |

**Já coberto** (os vídeos confirmam; nada muda):
- A faísca dourada da defesa (`72dc0b03` 7,0 s) bate com o #5.
- O sangue que fica no chão bate com o #6.
- O abaixar sob o golpe horizontal já existe (`combate.md` §2.6, `duck`).
- O plano de execução com faixas pretas já existe.

### 9.3 Ordem sugerida

1. **R1** (aviso fora da tela): é barato, é só HUD e é o que mais protege o jogador na floresta da
   missão 1, onde há arqueiros e emboscadas.
2. **R6** (tela vermelha) e **R2** (HUD contextual): só HUD, sem paridade.
3. **R9** e **R5** (câmera de grupo e de impasse): na mesma passada do #1–#3.
4. **R4** e **R3** (impasse dos duelistas e arremesso com `down`): mudam a sim (J), e precisam
   regerar `sim_dados.gd` e `tests/esperado_js.json` no mesmo commit. O R3 destrava o `FD`.
5. **R7**, depois R8, R10, R11 e R12.

**Critérios de aceitação desta seção** (captura retida em `production/qa/evidence/sensacao/`):
- [ ] **R1:** com um arqueiro atrás da câmera em preparo, a cunha aparece na borda certa em ≤ 1 quadro do início do `windup`, e some ≤ 0,1 s depois do disparo. Nenhum texto é desenhado.
- [ ] **R2:** 3 s depois do último inimigo morrer, as barras ficam com α = 0. Ao tomar dano, voltam a α = 1 em ≤ 0,15 s.
- [ ] **R3:** o `K` num inimigo `stagger` leva o corpo a 2,6 ±0,1 m em 0,35 s, e ele fica em `down` por 1,4 s (teste de sim com paridade).
- [ ] **R4:** num duelo de 60 s com duelista (semente 1), há ao menos 3 impasses de 1,8–3,0 s, e nenhuma rajada passa de 4 golpes seguidos.
- [ ] **R5:** no impasse, os dois lutadores aparecem inteiros no quadro em ≥ 95% do tempo, com 38–48% da altura cada, e a câmera não gira mais de 0,3 rad quando eles trocam de lado.
