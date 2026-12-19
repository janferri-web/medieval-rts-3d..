# Missão 1 — «A Prova da Floresta» (GDD)

> **Status:** rascunho do level designer / systems designer (Claude), aprovação pendente.
> **Canon:** Provisório. **Contrato:** `design/missao1/BRIEF.md` (§2–§4 revisados em 2026-12-19: vale morte,
> 10 rivais, 20–28 candidatos, urso, víbora e mais perigos).
> **Dados:** `lamina-godot/data/missoes/m1_prova.json` (campos em `lamina-godot/data/missoes/LEIAME.md`, seção
> «m1_prova»). **Mapa:** `design/missao1/mapa-rota.png`.
> Coordenadas em metros no espaço de `data/floresta/regiao.json` (x leste, z norte). Tempos em `m:ss` desde a
> largada. Toda a rota foi conferida no `bloqueio.u8` (célula 0) e nos troncos de `terreno.obstaculos`.

## 1. Visão geral (Overview)

A Prova da Floresta é uma **corrida com luta**: Haruki larga do Portão Sul (0, −190) e precisa tocar três
marcos (torii com lanterna) em ordem antes de tocar o **Sino do Topo**, no pátio do dojo (22, 188). Só os 6
primeiros candidatos passam. Os rivais correm de verdade, cada um com rota, ritmo e postos de espera, e
também se matam entre si em cinco **embates roteirizados**. Haruki ganha posições de dois jeitos: **sendo
rápido** (atalhos arriscados) ou **tirando corredores da prova** (duelos). A floresta é densa de candidatos
emboscados, monstros e armadilhas; cada santuário é uma pausa. Duração alvo: **15–20 min** (médio ≈ 17:25).
O jogador médio termina **entre o 3º e o 6º lugar**, com Jun logo atrás dele.

Lembretes que valem para tudo:
- Haruki tem **só a espada** e só a Base (`habilidades.md` §2.2): sem arco, sem técnicas, sem Clarão.
  A finalização é o Fim do Duelo (`FF`); `FC`/`FL`/`FN` só se já aprendidas.
- **Nenhum texto durante o combate.** A corrida aparece só nas 6 penas do HUD e no som de sino distante
  quando alguém chega. Falas só em cena (fora da luta), ≤ 120 caracteres.
- **Vale morte.** Genéricos, monstros, infiltrados e a maioria dos rivais morrem. Jun, Reiko e Daigo se rendem.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 Mapa da prova

| Peça | Posição | Notas |
|---|---|---|
| Largada de Haruki | Portão Sul (0, −190), yaw 0 | junto do Santuário da Entrada (5, −186) |
| Portões dos rivais | Sul (0, −190) · Oeste (−120, −160) · Leste (110, −162) | todos caminháveis |
| **Marco 1** | (2, −46), r 3 | torii vermelho logo depois da Ponte do Ronin; Santuário da Ponte (11, −38) |
| **Marco 2** | (12, 66), r 3 | torii da base da Escadaria dos Espíritos; Santuário da Escadaria (16, 68) |
| **Marco 3** | (22, 112), r 3 | torii do meio da escadaria, onde chega a trilha do acampamento |
| **Sino do Topo** | (22, 188), r 4 | pátio do dojo, depois do Portão do Dojo (22, 168); Santuário do Dojo (26,5, 164) |

**Tocar marco/sino:** botão Usar dentro do raio, fora de combate ativo (nenhum inimigo em `attack` a ≤ 6 m).
O marco aceso vira o ponto de retorno. Tocar o marco 2 antes do 1 não faz nada (a lanterna não acende).

### 2.2 Rotas de Haruki

Comprimentos medidos sobre a grade (`rotasHaruki` no JSON).

**Rota principal (413 m)**, as trilhas `principal` e `escadaria` do `regiao.json`:
(0, −190) → (4, −170) → (−4, −146) → (−8, −124) → (−3, −100) → (0, −84) → ponte (0, −72)…(0, −52) →
**M1** (2, −46) → (7, −30) → contorno oeste da paliçada (−2, −22) → (3, −14) → Clareira (2, 4) →
(8, 28) → (10, 50) → **M2** (12, 66) → (6, 80) → (22, 96) → **M3** (22, 112) → (10, 124) → (26, 138) →
(16, 152) → (22, 164) → portão (22, 168) → **Sino** (22, 188).

| Trecho | Escolhas | Distância | Risco | O que pula |
|---|---|---|---|---|
| T1: Cedros → M1 | **principal** pela ponte | 55 m a partir de (−3, −100) | duelo com Tetsu | — |
| | **A1 Troncos à deriva** (atalho arriscado) | 72 m: (−3, −100) → (14, −86) → (18, −75,5) → troncos → (18, −56) → M1 | queda na água, emboscada de Sango, lobos ×3 perto | o duelo com Tetsu |
| | **Caminho seguro (vau)**, mais longo | 163 m: margem oeste → ponte de corda quebrada → vau (−48, −42) → M1 | nenhum inimigo; vau ×0,75 | o duelo com Tetsu e a briga dos Cedros |
| T2: Clareira → M2 | **principal** pela névoa do vale | 63 m | Ren + dupla Shiose (E2), acampamento Tōmori, fio, tora | — |
| | **A2 Capinzal** (atalho arriscado) | 82 m: (2, 4) → (24, 20) → (28, 34) → (30, 44) → (22, 60) → M2 | estacas, 5 víboras, Hotaru com fogo no capim, vespeiro | a névoa, Ren, Tōmori |
| T3: M2 → M3 | **principal** pela escadaria | 54 m | tora, Gorou no torii, flechas de Akane | — |
| | **A3 Vale** (atalho arriscado) | 76 m: M2 → (4, 64) → (−6, 76) → (−6, 90) → barranco (−2, 98) → (4, 106) → M3 | névoa venenosa, 2 víboras, lobos ×4, pedras rolando, sai embaixo de Akane | Gorou (e a linha de tiro da escada) |
| T4: M3 → Sino | **principal** (só esta) | 93 m | rede + dupla Kanaya, Urso logo antes | — |

Os atalhos não são mais curtos em metros, porque a floresta é aberta. São mais curtos **em tempo**: pulam
um duelo (75–90 s para o jogador médio) e trocam por risco de ambiente. O caminho seguro custa ~35 s a mais
que a ponte sem luta, mas não elimina ninguém. A escolha vale pela fórmula F4.

### 2.3 Ritmo da missão (jogador médio, todos os duelos da principal)

| Tempo | Trecho | Tipo | O que acontece |
|---|---|---|---|
| 0:00–0:35 | Largada → Cedros | respiro / travessia | cena de abertura (fora do relógio); Tetsu zomba e sai na frente |
| 0:35–1:35 | Cedros | **luta (emboscada)** | fosso de estacas (−2, −138) e trio Kuroha atrás dele |
| 1:35–2:00 | Cedros norte | furtividade | Somaya × Hibana brigando (−10, −116); dá para passar pela borda |
| 2:00–2:20 | beira do rio | travessia | lamaçal (−6, −102) na trilha |
| 2:20–3:35 | Ponte do Ronin | **duelo** | Tetsu (0, −82), câmera de duelo |
| 3:35–4:05 | **M1 + Santuário da Ponte** | **respiro** | cena curta com Reiko (pode desafiá-la) |
| 4:05–4:35 | paliçada caída (6, −22) | travessia | contorno oeste livre; o leste tem rede + trio Hasunuma |
| 4:35–6:05 | Clareira dos Guerreiros | **luta + duelo** | E1 vivo: Daigo × trio Iwafune; depois o duelo com Daigo |
| 6:05–6:25 | **Santuário da Clareira** (−14, −6) | **respiro** | |
| 6:25–8:10 | Névoa do vale | **furtividade + duelo** | fio (9, 32) e acampamento Tōmori; E2 vivo: Ren × dupla Shiose às 6:40 |
| 8:10–8:25 | fim da névoa | travessia | tora na corda (10, 52) |
| 8:25–10:55 | **M2** | **duelo → mini-chefe** | duelo com Jun, interrompido pelo **Javali de Musgo**; Haruki e Jun lutam juntos |
| 10:55–11:15 | **Santuário da Escadaria** | **respiro** | vaga de Jun reservada |
| 11:15–12:45 | escadaria | **duelo sob fogo** | tora (9, 84); Gorou no torii (22, 96); flechas de Akane de (0, 104) |
| 12:45–13:30 | encosta | furtividade / luta | chegar em Akane por trás |
| 13:30–14:15 | perto do M3 | luta | infiltrados dos Corvos (fio (10, 108) acorda a dupla oeste) |
| 14:15–16:15 | **M3** | **mini-chefe** | Urso de Cicatriz sai da trilha leste |
| 16:15–16:50 | escadaria final | luta (emboscada) | rede (21, 145) + dupla Kanaya |
| 16:50–17:05 | **Santuário do Dojo** | **respiro** | o último antes do sino |
| 17:05–17:25 | portão → sino | travessia | as penas apagadas contam a história |

Um jogador rápido (atalhos, duelos curtos) termina em ~12–13 min. Um lento, em ~20–22 min, e pode falhar
uma vez (§2.5). Nunca há duas lutas grandes sem um respiro ou uma travessia entre elas.

### 2.4 Corrida das vagas

**HUD:** 6 penas no topo. Uma pena se apaga quando um candidato toca o sino (com o som do sino ao longe).
Sem texto, sem número.

**Corredores:** os 9 rivais que correm (Jun não corre: §2.4.3) e 4 duplas/trios de genéricos `corredor`. Cada
um segue a `rota` com a agenda da fórmula F1. Longe de Haruki (> 40 m ou fora da tela), o corredor é só um
ponto na rota. Perto, vira ator: corre a `corrida` do modelo até o ponto da agenda e, se está adiantado,
espera abaixado olhando em volta. Assim ele nunca passa à frente da agenda nem fica parado à vista sem motivo.

**Postos:** o corredor para no posto até o segundo `ate`. É lá que Haruki o encontra. Se Haruki entra a
≤ 12 m de um rival nomeado no posto (ou ataca), começa o duelo: câmera de duelo (enquadra os dois), e
genéricos a mais de 15 m não entram. Se o rival não for vencido (Haruki foge a > 30 m ou morre), ele
retoma a agenda do ponto onde está, sem descontar o tempo perdido.

#### 2.4.1 Chegada sem interferência de Haruki (com os embates)

| # | Corredor | Portão | Ritmo | Posto (chega → sai) | M1 | M3 | **Sino** | Encontro com Haruki | Ao perder |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Reiko Himuro | leste | 1,037 | M1, santuário (9, −40): 3:07 → 6:00 | 2:58 | 9:01 | **10:30** | M1 (opcional) | rende |
| 2 | «Mizuchi» | oeste | 0,886 | com os Corvos (34, 106): 8:08 → 9:30 | 4:43 | 9:55 | **11:40** | perto do M3 | foge |
| 3 | Sango Hasunuma | sul | 0,894 | na água (20, −66): 2:21 → 7:00 | 7:43 | 11:16 | **13:00** | A1 troncos | morre |
| 4 | Daigo Somaya | sul | 0,605 | Clareira (2, 8): 5:53 → 8:30 | 4:13 | 11:57 | **14:30** | Clareira | rende |
| 5 | Akane Yamabe | leste | 1,058 | encosta (0, 104): 5:47 → 13:30 | 2:54 | 14:02 | **15:30** | escadaria / A3 | morre |
| 6 | Ren Tōmori | oeste | 0,902 | névoa (4, 44): 6:26 → 13:00 | 4:38 | 14:47 | **16:30** | névoa | morre |
| 7 | Gorou Iwafune | sul | 0,837 | torii (22, 96): 6:24 → 15:00 | 3:06 | 15:29 | **17:20** | escadaria | morre |
| — | Tetsu Kanaya | sul | 1,396 | ponte (0, −82): 1:19 → 7:30 | 8:06 | 10:30 | (11:37) **morre em E4** | ponte | morre |
| — | Hotaru Hibana | leste | 1,552 | capinzal (28, 34): 3:05 → 8:00 | 2:02 | — | (10:20) **morre em E3** | A2 capinzal | morre |
| — | dupla Shiose (cd.16–17) | sul | 0,65 / 0,63 | névoa (4, 44): 6:25 → 6:40 | 4:53 | — | (11:23 / 11:32) **morrem em E2** | névoa | morrem |
| — | trio Yamabe (cd.18–20) | leste | ~0,52 | — | 5:41 | 11:30 | (14:26…14:58) **morrem em E5** | M3 | morrem |
| 8–9 | dupla Kuroha (cd.23–24) | sul | 0,366 / 0,362 | — | 6:52 | 15:05 | **19:19 / 19:31** | atrás de Haruki | morrem |
| 10–11 | dupla Himuro (cd.25–26) | leste | 0,370 / 0,366 | — | 8:00 | 16:08 | **20:19 / 20:32** | atrás de Haruki | morrem |
| ★ | Jun Shiose | oeste | 0,807 | M2 (12, 60): 7:30 → espera Haruki | 5:10 | — | **junto com Haruki** | M2 | rende |

Entre parênteses: a hora em que chegaria se sobrevivesse ao embate (vale quando Haruki o cancela, §2.4.2).

#### 2.4.2 Embates roteirizados (rivais lutando e morrendo entre si)

Escolhi **embates fixos** em vez de probabilidade por trecho: são previsíveis, testáveis e o jogador pode
vê-los. Cada embate tem hora, lugar e resultado.

| Id | Hora | Lugar | Lados | Resultado sem Haruki |
|---|---|---|---|---|
| E1 | 6:00 | Clareira (2, 8) | Daigo × trio Iwafune | 2 Iwafune morrem, 1 foge e sai da prova; Daigo fica com −30% de vida |
| E2 | 6:40 | Névoa (4, 44) | Ren × dupla Shiose | a dupla morre |
| E3 | 9:00 | torii da escadaria (22, 96) | Gorou × Hotaru | Hotaru morre |
| E4 | 10:30 | M3 (22, 112) | infiltrados `in.cinza1` × Tetsu | Tetsu morre (os Corvos limpam o caminho de Mizuchi) |
| E5 | 11:30 | M3 (22, 112) | Urso de Cicatriz × trio Yamabe | o trio morre; o urso volta para a toca (44, 112) |

- **Embate vivo:** se Haruki está a ≤ 30 m do lugar na hora, a luta é simulada de verdade. Os dois lados
  brigam entre si e atacam Haruki se ele se aproxima a ≤ 6 m ou acerta algum deles. O resultado é o que
  acontecer.
- **Embate cancelado:** se Haruki já tirou um dos lados da prova, o embate não acontece. O outro lado segue
  inteiro e passa a contar na corrida (a hora entre parênteses da tabela). Exemplo: matar Gorou antes das
  9:00 deixa Hotaru viva (chegaria às 10:20).
- O jogador médio chega na névoa às 6:25: o E2 é quase sempre vivo, então a dupla Shiose costuma morrer na
  mão dele ou de Ren.

#### 2.4.3 Jun e a vaga reservada

- Jun espera no posto do M2 sem limite. O duelo com Jun é interrompido pela investida do Javali: na primeira
  quebra de postura de qualquer um dos dois ou aos 30 s de duelo, o que vier primeiro. Jun não pode ser
  eliminado nesse duelo (vida mínima 1).
- Na luta contra o Javali, Jun é aliado (`combate.md` C.3: sem fogo amigo). Se a vida dele chega a 0, ele
  ajoelha e se levanta depois da luta.
- Morto o Javali, a **vaga de Jun fica reservada**. Uma pena ganha um laço vermelho no HUD (sem texto). Jun
  segue Haruki a 4 m. Ele não briga com rivais nomeados, mas briga com genéricos, monstros e Corvos. Toca o
  sino 1 s depois de Haruki.
- **Plano B**, se os atores aliados (C.3) não estiverem prontos: Jun espera no Santuário do Dojo (26,5, 164)
  e toca o sino junto com Haruki.

#### 2.4.4 Posição esperada

`livres = 6 − tocaram − (1 se a vaga de Jun está reservada)`. A prova falha quando `livres = 0` e Haruki
não tocou o sino.

| Perfil | Tempo | Quem Haruki tira da prova | Chegam antes dele | **Posição** (Jun) | Prazo (5º corredor vivo) |
|---|---|---|---|---|---|
| Rápido | 13:00 | Tetsu, Sango (A1), Daigo, Ren, Akane | Reiko, Mizuchi | **3º** (4º) | 19:31 |
| Médio, toda a principal | 17:25 | Tetsu, Daigo, Ren + Shiose, Gorou, Akane | Reiko, Mizuchi, Sango | **4º** (5º) | 19:31 |
| Médio com A3 (pula Gorou) | 16:10 | Daigo, Ren, Akane (Tetsu morre em E4) | Reiko, Mizuchi, Sango (Gorou chega às 17:20, depois) | **4º** (5º) | 19:19 |
| Médio que evita os duelos | 15:30 | ninguém (Tetsu morre em E4 de qualquer jeito) | Reiko, Mizuchi, Sango, Daigo, Akane | **falha** | 15:30 |
| Lento | 21:00 | Daigo, Ren, Gorou, Akane | Reiko, Mizuchi, Sango, Kuroha ×2 | **falha → retry** | 19:31 |

Na prática, **vencer 3 ou mais dos 4 duelos «de corrida»** (Daigo, Ren, Akane, Gorou) e chegar antes das
~19:20 garante a vaga. Reiko e Sango são o bônus de quem quer o 3º lugar.

### 2.5 Falha e morte

- **Morte de Haruki:** depois de 4 s, ele volta ao **último marco aceso** (ou ao Portão Sul) com vida cheia.
  O relógio da prova **não para**, os corredores seguem e os encontros não vencidos voltam inteiros
  (regra de `adversarios.md` §2.6). Rivais vencidos continuam fora.
- **Falha (6 penas apagadas):** cena `m1.falha`. Haruki volta ao último marco. O relógio volta para a hora em
  que ele tocou esse marco, e cada corredor vivo volta para onde estava naquela hora (instantâneo gravado
  ao tocar o marco), **mais 30 s de atraso por falha** (máximo 90 s). Itens, mortos e eliminados ficam como
  estão. Embates que já aconteceram não se repetem.
- Sem marco aceso, a falha recomeça a prova do portão (com a folga).

### 2.6 Combatentes

Números de luta no formato de `adversarios.md` §2.2. Dano já é o do modo Normal (×1,0). Os ataques
vermelhos não se aparam nem se defendem.

#### Rivais nomeados (duelos)

| Rival | Vida | Postura | Corrida | Guarda / Recuo / Riposta | Armadura | Ataques (dano · alcance · arco) | Especial | Solta |
|---|---|---|---|---|---|---|---|---|
| Tetsu (lança) | 180 | 110 | 4,6 | 0,15 / 0,45 / 0,30 | 0 | estocada 15 · 3,4 m (encadeia); varredura 14 · 3,0 · 140°; **estocada vermelha** 26 · 4,2 m | mantém distância (anel ×1,2) | antídoto |
| Sango (foice) | 150 | 100 | 6,0 | 0,15 / 0,50 / 0,40 | 0 | foice 10, 10 (encadeiam); gancho baixo 13 (`low`); **puxão vermelho** 8 · 3,2 m (derruba) | cérebro `agua`: submersa, aparece em 0,5 s 2 m atrás de quem está num tronco ou na água; foge para a água com vida < 40% | raiz |
| Reiko (katana) | 320 | 220 | 4,8 | 0,60 / 0,20 / 0,60 | 0,3 | 17, 18 (encadeiam); pesado 26 · 140°; **estocada vermelha** 32 · 4,6 m | cérebro `aparo`: apara como o General (`chefes.md` B1, leitura máx. 2) | erva |
| Daigo (machado) | 300 | 200 | 3,6 | 0 / 0 / 0 | 1 | vertical 28 (derruba); **varredura vermelha baixa** 32 · 210° (derruba); ombrada 20 (quebra guarda) | começa com 70% da vida se o E1 aconteceu | erva |
| Ren (cajado e lanterna) | 220 | 150 | 4,3 | 0,40 / 0,20 / 0,45 | 0,3 | giro 16 · 250° (encadeia); estocada 14 · 3,6 m; **lanterna vermelha** 22 · 120° (derruba) | cérebro `lanterna`: na névoa apaga a lanterna, some (fora dos 12 m de visão) e reaparece de lado a cada 8 s | antídoto |
| Gorou (escudo e maça) | 260 | 240 | 4,0 | **0,85** / 0 / 0,30 | 0,5 | maça 22 (encadeia); empurrão de escudo 10 (+30 de postura em Haruki); **maça de cima vermelha** 30 (derruba) | cérebro `escudo`: de frente, golpe leve faz 0 de dano e ½ postura; chute (`K`, `K1`) e pesado quebram a guarda e abrem 1,2 s | erva |
| Akane (arco e faca) | 140 | 90 | 4,4 | 0 / 0,45 / 0 | 0 | flecha 15 (mira 0,95 s); **flecha carregada vermelha** 24 (mira 1,6 s); faca 10 (encadeia); chute 7 | `arqueiroJ`; posto alto (0, 104), 9–32 m; pega pelas costas = assassinato | antídoto |
| Hotaru (bombas) | 140 | 90 | 4,6 | 0,10 / 0,45 / 0,20 | 0 | espada curta 11, 11; **bomba de fogo** (arremesso 8–14 m, preparação 0,7 s, raio 2,2 m, 14 + chão em chamas 6 s; em capim seco acende o fogo, §2.8) | recarga da bomba 4–6 s | erva |
| Mizuchi (ninja cinza) | 200 | 130 | 6,2 | 0,15 / 0,55 / 0,40 | 0 | 11, 11 (encadeiam); golpe baixo 14 (`low`); kunai 2 × 7 | `shinobi`; **foge** com fumaça ao quebrar a postura ou com vida ≤ 30%: some, ganha +20 s de atraso e continua correndo | — |
| Jun (duas lâminas) | 180 | 120 | 6,2 | 0,15 / 0,55 / 0,40 | 0 | 9, 9 (encadeiam), cruzado 11 · 140°; kunai 2 × 6 | `shinobi`; não é eliminado no M2 (§2.4.3) | — |

Base: Tetsu e Akane ≈ Lanceiro/Arqueiro ×3 de vida; Reiko ≈ Samurai com o aparo do General; Daigo ≈
Brutamontes; Gorou é a «muralha»: a postura alta e a guarda frontal ensinam o chute. Nenhum rival tem
`finisherDmg`: o Fim do Duelo mata quem `morre` e faz **render** quem `rende` (modo `render` de
`combate.md` C.1, cena de 2 s: ajoelha, larga a arma, sai da corrida).

#### Candidatos genéricos (26; nenhum Shirahane)

Fichas por modelo (`INIMIGOS`): ronin 70/60 (corte 14 encadeia, pesado 20, estocada vermelha 24) · soldado
70/70 (escudo, 14/13) · lanceiro 60/60 (15, vermelha 26) · lanceiroBandido 58/55 · sohei 80/75 (giro 16,
estocada 14) · arqueiro 46/40 (flecha 15, faca 9) · shinobi 52/45 (10, 12, kunai 2 × 7) · bruto 240/170.

| Grupo | Ids | Clã | Modelos | Posição | Papel |
|---|---|---|---|---|---|
| g.kuroha1 | cd.01–03 | Kuroha | ronin, lanceiroBandido, arqueiro | (−10, −132) | emboscada atrás do fosso de estacas |
| g.somaya | cd.04–05 | Somaya | bruto, soldado | (−10, −116) | briga com g.hibana1 |
| g.hibana1 | cd.06–07 | Hibana | ronin, lanceiro | (−4, −112) | briga com g.somaya |
| g.hasunuma | cd.08–10 | Hasunuma | shinobi, lanceiroBandido, arqueiro | (14, −18) | emboscada com a rede do contorno leste |
| g.iwafune | cd.11–13 | Iwafune | soldado ×2, lanceiro | (−2, 12) | E1 contra Daigo |
| g.tomori | cd.14–15 | Tōmori | sohei, lanceiro | (−6, 38) | acampamento na névoa; o fio acorda |
| g.shiose | cd.16–17 | Shiose | shinobi, ronin | corre (sul) | E2 contra Ren |
| g.yamabe | cd.18–20 | Yamabe | arqueiro, ronin, lanceiro | corre (leste) | E5 contra o Urso |
| g.kanaya | cd.21–22 | Kanaya | lanceiro, lanceiroBandido | (28, 142) | emboscada com a rede da escada final |
| g.kuroha2 | cd.23–24 | Kuroha | ronin, sohei | corre (sul) | chega às 19:19 / 19:31 |
| g.himuro | cd.25–26 | Himuro | soldado, lanceiro | corre (leste) | chega às 20:19 / 20:32 |

- **Briga entre si (g.somaya × g.hibana1):** lutam entre si com a IA comum, cada grupo trata o outro como
  inimigo. Quando Haruki chega a 14 m, os sobreviventes atacam o mais próximo. Esperar de longe deixa ~2
  vivos com metade da vida.
- **Emboscada:** o grupo fica em `dormente` escondido, sem a regra de olhar para os lados. Acorda com a
  armadilha dele ou se Haruki chega a 6 m.
- **Corredores genéricos:** na corrida, mesma regra dos rivais. Perto de Haruki (≤ 10 m), atacam.

#### Monstros

| Monstro | Vida | Postura | Corrida | Armadura | Ataques | Comportamento |
|---|---|---|---|---|---|---|
| **Lobo Cinzento** (`mo.lobos1` ×3 em (26, −96); `mo.lobos2` ×4 em (−24, 96)) | 45 | 35 | 7,0 | 0 | mordida 9 · 1,8 m · 80° (encadeia); **bote vermelho** 16 · 4,5 m (derruba, peso 0,3) | cérebro `matilha`: anel de 5 m, no máx. 2 atacando, um finta pela frente e o outro morde pelas costas 0,5 s depois; quando restam ⅓ da matilha, os outros fogem (conta como vencida). Não entram na névoa venenosa |
| **Víbora do Capim** (5 no capinzal, 2 no vale) | 12 | 10 | — | 0 | bote 6 · 2,0 m (preparação 0,25 s, sibilo audível a 4 m) + **1 dose de veneno** | invisível no capim alto até 3 m (ou até 5 m andando devagar). Dá o bote se Haruki passa a ≤ 1,5 m correndo. Morre com qualquer golpe. Fogo a mata |
| **Javali de Musgo**, mini-chefe 1 (toca (30, 58); arena (16, 58), r 14) | 420 | 200 | 4,0 (investida 11 m/s) | 0,6 | presas 18 · 2,4 m · 120° (encadeia); giro de presas 20 · 2,6 · 220°; **investida vermelha** 28 (derruba): casco raspa 0,9 s antes (aviso), linha reta de até 16 m, largura 1,6 m; **pisoteio vermelho baixo** 22 · raio 3 m · 360° (derruba; pular evita) | se a investida bate numa árvore ou pedra, fica **atordoado 1,8 s** e leva +60 de postura. Abaixo de 50%: investida dupla (vira no fim e volta) e preparação 0,7 s. A arena tem o lamaçal (22, 61): lá ninguém esquiva |
| **Urso de Cicatriz**, mini-chefe 2 (toca (44, 112); arena (28, 110), r 14) | 560 | 260 | 4,6 | 1 | patada 22 · 2,6 m · 140° (encadeia); patada dupla 18 + 24; **patada vermelha** 32 · 3,0 m (derruba); investida curta 20 · 6 m | **rugido** em pé: preparação 1,0 s, raio 6 m, atordoa Haruki 1,2 s (vale contra tudo, menos esquiva perfeita ou estar a > 6 m); recarga 10–14 s. Abaixo de 40%: ruge a cada 7 s e a patada vermelha encadeia. Sai quando Haruki toca o M3 |

Os dois mini-chefes usam as regras de chefe da jornada (`chefes.md` §2.4): recarga ×0,6, 18% mais rápidos
abaixo de 50% e quebra de 2,0 s. A recompensa é a do encontro: o Javali solta 2 `erva` e o Urso, 1 `antidoto`
+ 2 `erva`.

#### Infiltrados dos Corvos de Cinza

`in.cinza1`: 3 `ashigaru` cinza em (32, 104), escondidos com Mizuchi até as 9:30. `in.cinza2`: 1 `ashigaru` em
(6, 110). `in.cinza3`: 1 `arqueiro` em (10, 116). Fichas de `ashigaru` (72/70) e `arqueiro`. O fio
(10, 108) acorda `in.cinza2`; os três grupos se ajudam (raio 20 m). Se Haruki chega ao M3 entre 8:08 e 9:30,
vê Mizuchi com eles: cena `m1.mizuchi` (a pista do espião).

### 2.7 Onde ficam os encontros

| Trecho | Encontro | Posição | Rota |
|---|---|---|---|
| T1 | fosso + trio Kuroha | (−2, −138) / (−10, −132) | principal |
| T1 | briga Somaya × Hibana | (−10, −116) / (−4, −112) | principal (dá para contornar) |
| T1 | lamaçal | (−6, −102), r 7 | principal |
| T1 | duelo com Tetsu | (0, −82) | principal |
| T1 | matilha 1 (3 lobos) | (26, −96), r 14 | A1 |
| T1 | troncos + Sango | (18, −70 a −63) / (20, −66) | A1 |
| T1 | ponte de corda quebrada + vau | (−34, −58) / (−48, −42) | seguro |
| M1 | Reiko (opcional) | (9, −40) | todas |
| T2 | paliçada + rede + trio Hasunuma | (6, −22) / (12, −22) / (14, −18) | contorno leste |
| T2 | E1 + duelo com Daigo; vespeiro (−8, 16) | (2, 8) | principal e A2 (passam pela clareira) |
| T2 | névoa, fio + Tōmori, E2 + Ren, tora | (6, 40), r 22 / (9, 32) / (4, 44) / (10, 52) | principal |
| T2 | estacas, víboras ×5, Hotaru + fogo, vespeiro | (24, 20) / capinzal (26, 32), r 16 / (28, 34) / (32, 48) | A2 |
| M2 | Jun → Javali | (12, 60) / arena (16, 58) | todas |
| T3 | tora; Gorou; flechas de Akane | (9, 84) / (22, 96) / (0, 104) | principal |
| T3 | névoa venenosa, víboras ×2, lobos ×4, barranco + pedras | (−6, 86), r 12 / (−24, 96) / (−2, 98) | A3 |
| T3 | Corvos (5) | (32, 104), (6, 110), (10, 116) | todas |
| M3 | Urso de Cicatriz | arena (28, 110) | todas |
| T4 | rede + dupla Kanaya | (21, 145) / (28, 142) | principal |

### 2.8 Perigos e obstáculos (regras exatas)

Todos afetam inimigos também, menos onde diz o contrário: um lobo também cai no fosso.

| Perigo | Id e posição | Regra |
|---|---|---|
| **Troncos à deriva** | `f.troncos`: (18, −70), (18, −66,5), (18, −63) | Cada tronco oscila no eixo x ±1,5 m, com período de 5 s e fases defasadas em ⅓. A distância entre eles (3,5 m) pede pulo **em disparada** (alcance ~4,3 m). Cair na água funda: a corrente arrasta 12 m para leste, 8 de dano, e Haruki sai na margem sul (32, −78). Sango ataca quem está num tronco ou na água |
| **Ponte de corda quebrada** | `f.ponteCorda` (−34, −58), 14 m | Não se atravessa (colisor nas duas cabeceiras). Leitura: cordas soltas balançando. O desvio é o vau |
| **Vau (desvio pelo riacho)** | `f.vau` (−48, −42), r 6 | Água rasa: velocidade ×0,75, sem disparada. Pode esquivar |
| **Paliçada caída** | `f.palicada` (6, −22), 10 m em x, altura 2,2 | Parede: não pula nem escala. Contorno oeste (−2, −22) livre; contorno leste passa pela rede |
| **Barranco** | `f.barranco` (−2, 98), muro baixo de 8 m × 1,2 m | Só passa escalando (`findLedge`: borda 0,35–1,75 m). Quem escala fica 0,46 s exposto às pedras |
| **Fio com sininhos** | `f.fio1` (9, 32) → g.tomori; `f.fio2` (10, 108,3) → in.cinza2 | Linha de 4 m a 0,3 m do chão. Tocar andando ou correndo acorda o grupo. **Pular por cima não toca.** Os sininhos brilham a ≤ 5 m (≤ 3 m na névoa) |
| **Estacas no fosso** | `f.estacas1` (−2, −138); `f.estacas2` (24, 20); r 1,6 | Cobertas de folhas (mancha mais clara, visível a ≤ 4 m). Pisar: **30 de dano**, derruba (`down` 1,05 s) e Haruki sai pela borda. Depois o fosso fica aberto: dá para empurrar inimigos nele (chute: 30 de dano, derruba) |
| **Rede** | `f.rede1` (12, −22) → g.hasunuma; `f.rede2` (21, 145) → g.kanaya; r 1,2 | Prende Haruki por **2,0 s** (pode só girar). Cada toque de □ ou esquiva tira 0,25 s (mínimo 0,8 s). O grupo acorda e ataca. Uma vez só |
| **Tora presa por corda** | `f.tora1` (10, 52), gatilho (9,5, 47); `f.tora2` (9, 84), gatilho (7, 81) | Pisar no gatilho solta a tora: pêndulo atravessando a trilha, **34 de dano, vermelho, derruba**, largura 1,2 m, período 3,2 s, 3 ciclos e para. Esquivar ou recuar. Aviso: o rangido da corda 0,6 s antes |
| **Pedras rolando** | `f.pedras` de (6, 108) até (−6, 88), faixa de 1,2 m | Com Haruki na faixa, uma pedra a cada 4–6 s. Aviso 1,2 s antes (poeira no alto + som). Rola a 9 m/s. **26 de dano, vermelho, derruba** |
| **Lamaçal** | `z.lamacal1` (−6, −102), r 7; `z.lamacal2` (22, 61), r 4 | Velocidade ×0,5, sem disparada; a esquiva vira um passo curto (sem invulnerabilidade); pulo com v0 ×0,7 |
| **Vespeiro** | `f.vespeiro1` (32, 48); `f.vespeiro2` (−8, 16); r 1,5 | Tocar ou acertar com golpe solta o enxame. Ele segue o alvo mais próximo a até 8 m do ninho por 10 s: **3 de dano/s** (ignora defesa). Acaba ao entrar na água ou se afastar 10 m. Acertar o vespeiro perto de inimigos é uma arma |
| **Névoa venenosa** | `z.venenosa` (−6, 86), r 12 | Visão de 12 m. Dentro dela, +1 dose de Envenenado a cada 3 s (máx. 2), regra do Envenenado de `arco.md` (tique 0,5 s; 2 doses ≈ 8/s; dura 7 s depois da última dose). O Antídoto tira o veneno e dá 30 s de imunidade. Lobos não entram |
| **Capim em chamas** | `z.capinzal` (26, 32), r 16 | O fogo nasce onde uma bomba de Hotaru (ou qualquer fogo) cai em capim seco. Espalha 0,8 m/s até 10 m de raio por foco; cada trecho queima 12 s e vira cinza (não reacende). **8 de dano/s** dentro do fogo + 0,5 s depois de sair. Mata víboras. Hotaru não entra no fogo |
| **Névoa do vale** | `z.nevoaVale` (6, 40), r 22 | Inimigos e itens só aparecem a ≤ 12 m. A percepção dos inimigos lá dentro também é limitada a 12 m. A trava solta a mais de 12 m |

### 2.9 Vale morte e rendição

- Genéricos, monstros, infiltrados e os rivais com `aoPerder: "morre"` morrem pelas regras comuns (vida a
  zero ou Fim do Duelo). O assassinato pelas costas vale em candidatos dormentes.
- **Jun, Reiko e Daigo** (`aoPerder: "rende"`): vida mínima 1. Com vida a zero ou no Fim do Duelo, entram em
  `rendido`: ajoelham, largam a arma e ficam sentados, sem colisão e fora da trava. Saem da corrida. O
  assassinato neles vira um **nocaute** com o cabo (mesmo efeito).
- **Mizuchi** (`foge`): nunca morre nem se rende na M1 (§2.6).
- Um rendido nunca é atacado por ninguém (os embates o ignoram).
- Vencer um rival dá o que já dá o Fim do Duelo (+10% de vida, +1 de foco), mais o item de `solta`.

### 2.10 Câmera de duelo e leitura

- **Duelo em clareira** (todos os nomeados, menos Akane e Mizuchi): a câmera enquadra Haruki e o rival.
  Genéricos e monstros a > 15 m não entram até o duelo acabar. O E1 e o E2 vivos são exceção: são
  lutas de três lados, com câmera normal.
- Sem texto: o rival se apresenta na cena antes do duelo (fora do combate), nunca durante.

## 3. Fórmulas (Formulas)

**F1. Agenda de um corredor**

```
t ← largada
para cada segmento (a → c) da rota:
    t ← t + |c − a| / (velBase × ritmo)
    se c é marco:     t ← t + paradaMarco
    se c é posto:     t ← max(t, posto.ate)
chegada = t no último ponto (sino)
```

| Símbolo | Valor | Fonte |
|---|---|---|
| velBase | 1,0 m/s | «passo de prova»: média com cautela, esconder-se e lutas fora da tela (o ator perto anda a `corrida`, 4–6 m/s, em lances) |
| ritmo | 0,36–1,55 | por corredor; resolvido por bisseção para a chegada-alvo (script em §6) |
| paradaMarco | 10 s | — |
| posto.ate | por corredor | §2.4.1 |

**Exemplo (Daigo):** rota de 413 m, ritmo 0,605. Ele chega à Clareira às 5:53 (353 s), espera até 8:30 (510 s)
e chega ao sino às 14:30 (870 s).

**F2. Vagas livres e falha**

`livres = 6 − tocaram − R_jun`, com `R_jun = 1` depois que o Javali morre. A falha acontece quando
`livres = 0` antes de Haruki tocar o sino.

**F3. Prazo de Haruki**

`prazo = 5º menor valor de chegada entre os corredores vivos e não eliminados (sem Jun)`. Cada corredor
eliminado antes de chegar troca o prazo pelo próximo da lista. Com a lista de §2.4.1 e todos os embates:
nenhum eliminado = 15:30; 1 = 16:30; 2 = 17:20; 3 = 19:19; 4 = 19:31; 5 = 20:19 (contando só eliminados que
chegariam antes do prazo da linha anterior).

**F4. Valor de um duelo × atalho**

`ganho(duelo) = Δprazo − t_duelo`, `ganho(atalho) = t_duelo_evitado − t_risco_atalho`.

- **Exemplo:** o 3º eliminado (por exemplo Gorou) leva o prazo de 17:20 a 19:19 (+119 s). O duelo custa
  ~75 s ao médio, então ganho = +44 s. A3 evita esses 75 s e custa ~45 s de risco (veneno, pedras, lobos),
  então ganho = +30 s, mas Gorou continua correndo (chega às 17:20).
- Para o bom duelista (duelo em 40 s), duelar domina. Para quem luta mal, o atalho domina. É a escolha
  que a prova quer criar.

**F5. Folga da falha**

`atraso_corredor = min(30 × nFalhas, 90)` segundos somados à agenda de cada corredor vivo, a partir do
instantâneo do marco.

**F6. Veneno (herói)**

Por tique de 0,5 s: `max(1, round(3,5 × doses × 0,5))`. 1 dose = 2 por tique (4/s); 2 doses = 4 por tique
(8/s). Dura 7 s depois da última dose (`arco.md`). Exemplo: atravessar o vale venenoso em 15 s ≈ 2 doses
desde os 6 s ≈ (6 + 9 + 7) s × ~6/s ≈ 90 de dano sem antídoto. É por isso que Tetsu, Ren e Akane soltam
antídoto.

**F7. Pulo nos troncos**

`alcance = velocidade × t_ar`, com `t_ar ≈ 0,6 s` (`combate.md` §2.9). Correndo: 5,2 × 0,6 = 3,1 m.
Em disparada: 7,2 × 0,6 = 4,3 m. O vão de 3,5 m entre troncos, mais a oscilação de ±1,5 m, pede disparada e
o momento certo.

## 4. Casos-limite (Edge Cases)

- **Haruki chega a um posto antes do rival:** ele passa sem duelo. O rival chega depois e, se Haruki ainda
  está a ≤ 12 m, o duelo começa. Senão, o rival segue atrás de Haruki (ele está na frente, é bom para ele).
- **Haruki foge de um duelo (> 30 m):** o rival volta a correr de onde está, com a vida que tem (não cura,
  diferente dos encontros comuns). Encontrar de novo é duelo de novo.
- **Haruki mata um lado do embate antes da hora:** o embate é cancelado e o outro lado entra na corrida com a
  hora «se sobreviver» (§2.4.1). Exemplo: matar Ren antes das 6:40 deixa a dupla Shiose viva, que
  chega às 11:23 e 11:32 (duas penas a mais antes do médio) se Haruki não a vencer também, e ela está no
  mesmo lugar.
- **Rival rendido ou morto não conta** para as vagas, mesmo que já tenha passado do M3.
- **Mizuchi quebrado várias vezes:** cada fuga soma +20 s, sem limite. Ele nunca fica fora da prova.
- **Jun cai na luta do Javali:** ajoelha e levanta com 30% da vida depois que o Javali morre. A vaga é
  reservada mesmo assim.
- **Haruki morre depois da reserva de Jun:** a vaga continua reservada. Jun espera no último marco aceso.
- **5 corredores tocaram e a vaga de Jun está reservada:** `livres = 0`, então é falha (Haruki precisava
  chegar antes). Jun volta com Haruki ao marco.
- **Corredor bloqueado por obstáculo físico perto de Haruki** (paliçada, fogo, rede): usa `contornar`
  (`adversarios.md` §2.6). Longe, ele é só a agenda e não sofre armadilhas.
- **Fogo do capinzal alcança um rival em posto:** ele sai da zona (prioridade sobre o posto) e volta depois.
- **Vespeiro solto perto de um duelo:** o enxame pica quem está mais perto, inclusive o rival. Isso vale.
- **Haruki toca o sino com inimigos atrás:** o toque vale se ninguém está em `attack` a ≤ 6 m (§2.1). Os
  perseguidores param no portão do dojo (zona neutra a partir de z 168).
- **Falha antes do M1:** recomeça do portão; a folga vale do mesmo jeito.
- **Dois corredores chegam no mesmo segundo:** desempate pelo id (ordem do JSON). Só um apaga cada pena.
- **Pontos fora da grade:** a ponte (superfície), os troncos e a faixa z ≈ 159 da escada final aparecem como
  bloqueio na grade. A rota usa as superfícies do jogo web; a cena confere os colisores (LEIAME).

## 5. Dependências (Dependencies)

| Sistema | Arquivo | O que a M1 usa / pede |
|---|---|---|
| Combate | `design/gdd/combate.md` | movimento, pulo, escalada, aparo, Fim do Duelo; **pede** o modo `render` (C.1) para candidatos e o ator aliado (C.3) para Jun |
| Adversários | `design/gdd/adversarios.md` | IA comum, percepção, grupos, `contornar`, regras de duelo/encontro |
| Chefes | `design/gdd/chefes.md` | regras de mini-chefe (§2.4) para o Javali e o Urso; aparo do General (B1) para Reiko |
| Golpes e combos | `design/gdd/golpes-combos.md` | finalizações por direção; Haruki começa só com a Base |
| Inventário | `design/gdd/inventario-criacao.md` | `erva`, `raiz`, Antídoto, Envenenado |
| Arco | `design/gdd/arco.md` | fórmula do Envenenado (víbora, névoa venenosa) |
| Narrativa | `design/missao1/roteiro.md`, `data/dialogos/m1.json` | ids de cena em `cenas`; nomes dos rivais |
| Simulação | `sim/jornada/prova.gd`, `cerebros_prova.gd`, `tests/test_prova.gd` | agenda (F1), vagas (F2), embates, cérebros novos: `matilha`, `javali`, `urso`, `cobra`, `agua`, `lanterna`, `escudo`, `bomba`, `aparo` |
| Arte | `monstros.js`, `visual_rivais.json` | lobo, javali, urso, víbora; cores dos clãs (`cor`) |
| Cena e HUD | `lamina-godot/game/**` | 6 penas, laço da vaga de Jun, colisores das peças novas (paliçada, barranco, troncos, ponte de corda, rede, tora, fosso), zonas (névoa, veneno, fogo, lamaçal) |
| Mapa | `data/floresta/regiao.json`, `bloqueio.u8` | trilhas, santuários, coordenadas. Os encontros originais da Floresta **não** são povoados na M1 (a M1 traz os seus) |

## 6. Critérios de aceitação (Acceptance Criteria)

- [ ] `python3 -m json.tool lamina-godot/data/missoes/m1_prova.json` passa, e o arquivo segue o BRIEF §6
      (mais os campos do LEIAME).
- [ ] Todo ponto de `rotasHaruki`, `rivais[].rota` e `candidatos[].rota` está numa célula 0 do `bloqueio.u8`,
      menos as exceções listadas no LEIAME.
- [ ] Sem Haruki (bot parado no portão), a ordem no sino é: Reiko 10:30, Mizuchi 11:40, Sango 13:00, Daigo
      14:30, Akane 15:30, Ren 16:30 (±2 s). Sem a reserva de Jun, a 6ª pena se apaga às 16:30 e a prova
      falha nesse instante.
- [ ] E1–E5 acontecem nas horas da tabela, e os mortos não tocam o sino.
- [ ] Cancelar o E3 (matar Gorou antes das 9:00) faz Hotaru tocar o sino às 10:20.
- [ ] Com Jun reservado e 5 corredores no sino, a prova falha.
- [ ] Na falha, Haruki volta ao último marco, os corredores voltam ao instantâneo + 30 s, e os mortos e
      eliminados continuam fora.
- [ ] Bot com a rota principal e duelos vencidos (perfil «médio») termina entre 15 e 20 min, em 3º–5º.
- [ ] Jun, Reiko e Daigo nunca morrem; Mizuchi nunca sai da prova.
- [ ] Nenhum candidato é do clã Shirahane (o teste lê `clan` de todos os ids).
- [ ] Cada perigo de §2.8 tem um teste de regra (exemplos: o fosso dá 30 e derruba; a rede prende 2,0 s; pular
      o fio não acorda).
- [ ] Nenhum texto aparece durante o combate (inspeção do HUD: só as penas).
- [ ] Screenshot retido em `production/qa/evidence/` do HUD de penas e de cada mini-chefe.

**Como regenerar os tempos:** o JSON foi gerado por script (grade + bisseção do ritmo). Ao mudar uma rota ou
um posto, recalcule `ritmo` para manter as chegadas de §2.4.1, ou atualize a tabela.

## Tabela de ajustes (Tuning Knobs)

| Ajuste | Valor | Faixa segura | Efeito |
|---|---|---|---|
| `vagas` | 6 | 5–8 | dificuldade geral |
| `velBase` | 1,0 m/s | 0,8–1,2 | escala todas as chegadas (mude junto com os `ritmo`) |
| `ritmo` por corredor | §2.4.1 | — | hora de chegada de cada um |
| `postos[].ate` | §2.4.1 | — | janela de encontro com Haruki |
| `paradaMarco` | 10 s | 0–20 | — |
| hora dos embates | 6:00 / 6:40 / 9:00 / 10:30 / 11:30 | ±60 s | quem morre antes de Haruki chegar |
| `regras.vivoSeAproxima` | 30 m | 20–40 | quando o embate vira luta real |
| `falha.folgaPorFalha` / `folgaMax` | 30 / 90 s | 15–60 / 60–180 | ajuda depois de falhar |
| distância do duelo | 12 m | 8–15 | quando começa a câmera de duelo |
| vida e postura dos rivais | §2.6 | ±20% | duração dos duelos (alvo: 60–90 s para o médio) |
| Javali: vida / atordoado na árvore | 420 / 1,8 s | 360–480 / 1,2–2,4 | duração (alvo: ~2 min com Jun) |
| Urso: vida / recarga do rugido | 560 / 10–14 s | 480–640 / 8–16 | duração (alvo: ~2 min) |
| troncos: amplitude / período | 1,5 m / 5 s | 0,5–2,0 / 3–7 | dificuldade do A1 |
| estacas / tora / pedras: dano | 30 / 34 / 26 | 20–40 | castigo das armadilhas |
| rede: tempo preso | 2,0 s (mín. 0,8) | 1,5–3,0 | — |
| névoa do vale: visão | 12 m | 8–16 | furtividade |
| névoa venenosa: dose a cada / máx. | 3 s / 2 | 2–5 / 1–3 | custo do A3 |
| capim: espalhar / dano | 0,8 m/s / 8/s | 0,4–1,2 / 5–12 | custo do A2 |
| vespeiro: dano / duração | 3/s / 10 s | 2–5 / 6–14 | — |
| lamaçal: velocidade | ×0,5 | 0,4–0,7 | — |

## Decisões a confirmar

1. **Vaga reservada de Jun:** com ela, Haruki fica no máximo em 5º (Jun 6º). A alternativa é Jun tocar só se
   sobrar pena, mas aí ele pode não passar, o que contraria o BRIEF.
2. **Mizuchi não pode ser eliminado na M1** (foge com fumaça), para o gancho do fim. A alternativa é deixá-lo
   morrer e mudar a revelação.
3. **Embates fixos** (E1–E5) em vez de probabilidade por trecho.
4. **Jun como aliado na luta do Javali** depende de C.3. O plano B (Jun espera no Santuário do Dojo) está em
   §2.4.3.
5. Os **encontros originais** da Floresta (Ronin da Ponte, General etc.) ficam desligados durante a M1.
6. Os **cérebros novos** (`agua`, `lanterna`, `escudo`, `bomba`, `matilha`, `javali`, `urso`, `cobra`) são pedido
   para a IA. Os números estão aqui.
