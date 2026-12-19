# Missão 1 — «A Mata Sem Volta» (GDD, v2)

> **Status:** rascunho do level designer (Claude), aprovação pendente. **Canon:** Provisório.
> **Contrato:** `design/missao1/BRIEF.md` v2 (sem pressa: vence quem chega vivo à Torre Final).
> **Dados:** `lamina-godot/data/missoes/m1_prova.json` (campos em `lamina-godot/data/missoes/LEIAME.md`, seção
> «m1_prova») e a região `lamina-godot/data/mata_sem_volta/`. **Mapa:** `design/missao1/mapa-labirinto.png`.
> **Fatia Jogável (celular):** `m1_fatia.json` + `data/mata_fatia/` + `design/missao1/mapa-fatia.png`, geradas
> por `gerar.py --fatia` (§0). A missão inteira continua intacta; o escopo está congelado até a fatia rodar.
> **Tudo é gerado** por `lamina-godot/tools/mata_sem_volta/gerar.py` (semente 1919): planta do labirinto em
> `planta.py`, missão em `missao.py`. Os números deste documento saem da última geração
> (`data/mata_sem_volta/estatisticas.json`). Coordenadas em metros (x leste, z norte); tempos em `m:ss`.
> Fichas de luta (rivais, arquétipos, criaturas): `design/gdd/estilos-luta.md`.

## 0. Fatia Jogável (celular) — o que vai no primeiro APK

Recorte da missão para o celular (`production/direcao/plano-fatia-jogavel.md`). É uma missão à parte, com região
própria. A cena a carrega com `-- fatia=1` ou com a configuração `lamina/fatia`; sem isso, carrega a missão inteira.

| Item | Fatia |
|---|---|
| Zonas | orla de bambu (largada) e mata velha (labirinto) |
| Trecho | largada (Pedra 1) → Muro Partido → ponte de pedra → Clareira das Cinzas (Pedra 2, c5) → Torre provisória (10, 47) |
| Grafo | 18 clareiras, 18 trilhas, 1 laço (S–a1–c1–x1–w2–w1), 4 becos com prêmio (d1, e2, x2, d3), sem névoa enfeitiçada |
| Rotas | centro 241 m (~12 min no modelo) · oeste pelo laço 336 m (~14 min) |
| Inimigos | 5 matilhas (15 lobos), 1 javali (Muro Partido), 2 postos de Mortos da Mata (ponte de pedra e portão da Torre, 2 cada), 6 guerreiros de 2 clãs (Kuroha ×4, Iwafune ×2), um veterano por grupo |
| Fora da fatia | rivais nomeados, embates roteirizados, víboras, aranhas, ursos, Centopeia, as outras 6 zonas, o ciclo do dia |
| Perigos | 3 dos que já existiam no trecho: fosso (a1–c1), lamaçal (c2–d3), tora (w1–w2) |
| Cenário | só até 18 m do chão andável (o resto é névoa e terreno); 4,9 mil plantas contra 17 mil da missão inteira |

Na fatia, todos os guerreiros guardam posto: nenhum larga do portão (B7). O teste `tests/test_mata.gd` confere o
recorte e a largada justa, e o robô chega à Torre provisória.

## 1. Visão geral (Overview)

A Mata Sem Volta é a primeira prova do exame entre clãs. Haruki entra **só com a espada** pelo Portão Sul
(0, −188) de uma floresta-labirinto e precisa **chegar vivo à Torre Final**: uma torre de vigia de ~32 m na
clareira central-norte (−22, 181), visível por cima das copas. **Não há relógio.** A única derrota é morrer, e
a morte devolve Haruki à última Pedra de Descanso com a vida cheia.

A mata é o inimigo. São 63 clareiras ligadas por 74 trilhas de 4–7 m, separadas por paredes de floresta que não
se atravessam: troncos juntos, espinheiros, bambuzais, rochedos, uma garganta funda e o rio. Há 3 rotas
principais (oeste, centro, leste), 12 laços, 10 becos sem saída e 4 trilhas enfeitiçadas que devolvem o
jogador a uma clareira já vista.

No caminho há:
- **40 grupos de inimigos (99)**: 31 de criaturas (82 bichos) e 9 postos de Mortos da Mata (17);
- 25 candidatos de outros clãs, em 12 grupos;
- 10 rivais nomeados que correm até a torre. São atmosfera: erram o caminho, esperam e morrem em embates;
- 21 perigos;
- 15 recompensas nos becos.

O jogador médio deve levar **20–30 min**, com 2–4 mortes. O modelo dá 23–26 min (oeste 24:08, centro 22:46,
leste 25:58).

Lembretes:
- Nenhum texto durante o jogo além de dois cartões. O de título diz «A Mata Sem Volta» / «Chegue vivo à
  torre.». O de resultado diz «chegou vivo»; a ordem de chegada aparece só como registro.
- Sem falas e sem NPC.
- Os nomes de lugar deste documento são de trabalho: **não aparecem na tela**.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 O labirinto

| Medida | Valor |
|---|---|
| Área útil | x −168…168, z −200…192 (terreno da Floresta dos Antigos, relevo retocado) |
| Clareiras (nós) / trilhas (arestas) | 63 / 74 |
| Largura das trilhas | projeto 4,8–7,5 m; **mínima medida 4,1 m** (fora das pontes); média das mínimas 10,3 m |
| Rotas principais (largada → torre) | oeste 521 m · centro 405 m · leste 658 m. Pela navegação da sim: 514 / 402 / 652 m |
| Cruzamentos entre rotas | travessas x1 (centro→oeste), x2 (centro→leste), c5–w6, w9–c7, c6–TO, e10–c9, c9–pd5–w11 |
| Laços (E − V + 1) | 12 (lista no texto abaixo) |
| Becos sem saída | 10: d1–d8, Templo Abandonado (tp), Cratera das Aranhas (rC) |
| Trilhas enfeitiçadas | 4 (§2.3) |
| Pedras de Descanso | 6 (§2.4) |
| Pontes | ponte de pedra (c3–c4, sobre o rio), tronco caído do rio (e5–e6), tronco caído da garganta (w9–w10) |
| Marcos altos | Árvore Morta gigante (−37, 24; 45 m), Torii Torto vermelho (72, 30; inclinado 0,14 rad), Cachoeira (−119, 39), Torre Final (−22, 181; 32 m) |

Os laços marcados no mapa são:
- laço sudoeste: w2–wl1–wl2–w3;
- laço do meio: w6–c5–T–w8–w7;
- laço da Árvore Morta;
- laço leste: e8–rSE–e9–TO.

As paredes são feitas de floresta, em camadas a partir da borda da trilha: primeiro arbustos e espinheiros,
depois raízes e rochas, depois troncos a cada 2,6 m e, por fim, árvores de fundo. Há três zonas próprias:
**bambuzal** (sudoeste e nordeste), **rochoso** (garganta e Morro do Anel) e **espinheiro** (arbustos
avermelhados).

A garganta é uma ravina de 6 m de (−132, 70) a (−30, 96). Ela só se cruza pelo tronco caído w9–w10. Ao longo
das rotas, a cada 32–48 m, há fitas de pano caídas nos troncos (33 no total): elas mostram por onde outros
candidatos passaram.

### 2.2 Rotas, ritmo e onde se luta

**Encontro:** lutas, perigos ou rivais a menos de 20 m um do outro contam como um só (a armadilha acorda o
grupo). Nas tabelas, «m» é a distância desde a largada pela rota.

**Rota oeste** — a rota das feras. 521 m, 9 encontros, intervalo de 31–90 m (média 58 m ≈ 19 s de caminhada).

| m | Onde | Encontro |
|---|---|---|
| 62 | w1–w2, clareira dos Jizō | tora em pêndulo + briga Kuroha × Yamabe (2 + 2) |
| 146 | w3–w4 | matilha de 4 lobos |
| 183 | w4–w5, baixada de lama | lamaçal + **javali** comum + 2 víboras |
| 232 | w6, Torre Caída | dupla Himuro (morre no E3 às 11:10 se Haruki não chegar antes) |
| 276 | w7 | **mini-chefe: Urso da Cachoeira** |
| 366 | w9–w10 | fio com sininhos (acorda as aranhas da Gruta) |
| 406 | w10, Gruta da Garganta | 3 aranhas + Akane de tocaia (até 14:00); E4 aranhas × Shiose |
| 437 | w11–w12 | 3 lobos + pedras rolando |
| 483 | F | vespeiro + **Centopeia** (chefe) |

Fora da rota oeste, mas ligados a ela:
- becos d1 (3 lobos guardam erva e moedas), d4 (3 víboras, erva, moedas) e d7 (2 aranhas, 2 ervas);
- as névoas ef1, ef2 e ef4, cada uma com aranhas na trilha da névoa;
- o laço sudoeste, com 3 lobos em wl2;
- a matilha que ronda R1, que passa por w9 e w8.

**Rota centro** — a rota quente, sem trégua. 405 m, 9 encontros, intervalo de 24–53 m (média 45 m ≈ 15 s).

| m | Onde | Encontro |
|---|---|---|
| 41 | a1–c1 | fosso de estacas + emboscada Kuroha (3) |
| 86 | c2, Muro Partido | dupla Iwafune (morre no E1 às 5:30 se Haruki não chegar antes) |
| 110 | c3, cabeceira da ponte de pedra | 3 víboras de margem |
| 162 | c4–c5 | rede + emboscada Hasunuma (2) |
| 186 | c5, Clareira das Cinzas (Pedra) | Reiko medita até 7:00 (duelo provável) |
| 239 | c6–c7 | capim seco + 3 víboras + acampamento Hibana (2); E7 aranhas × Hibana |
| 289 | c8 | matilha de 4 lobos |
| 321 | c9, Toca do Javali | **mini-chefe: Javali de Musgo** |
| 369 | c10–F | névoa venenosa + **Centopeia** |

Fora da rota centro, mas ligados a ela:
- beco d3 (3 lobos de emboscada + lamaçal, antídoto);
- beco d6 (2 aranhas, tora, erva);
- névoa ef2 (3 aranhas);
- a matilha que ronda R1, que cruza c7.

**Rota leste** — a mais longa, com o único sossego de verdade. 658 m, 12 encontros, intervalo de 20–107 m
(média 55 m ≈ 18 s).

| m | Onde | Encontro |
|---|---|---|
| 69 | e1–e2 | 3 víboras no capim |
| 112 | e2–e3 | fosso de estacas |
| 155 | e3–e4 | vespeiro |
| 200 | e5, margem do rio | 3 víboras + Sango na água (até 10:00) |
| 220 | e5–e6, tronco caído | água com troncos à deriva |
| 287 | e7 | matilha de 5 lobos |
| 316 | e7–e8 | rede + emboscada Somaya (2); E6 matilha R2 × Somaya |
| 364 | TO, Torii Torto | capim seco + Hotaru ateando fogo (até 12:00) |
| — | **sossego**, 364–470 m (e9 → Pedra do Morro rW, ~35 s) | — |
| 470 | e10 | 2 aranhas |
| 519 | rN, Covil do Urso | **mini-chefe: Urso de Cicatriz**; E5 Urso × Hotaru |
| 607 | e12–F | pedras rolando |
| 639 | F | **Centopeia** |

Fora da rota leste, mas ligados a ela:
- beco d2 (vespeiro, antídoto);
- Templo Abandonado tp (Mizuchi espera até 9:00; erva, moedas);
- beco d5 (4 lobos de emboscada, pedras rolando, moedas);
- Cratera rC (4 aranhas, remédio, moedas);
- beco d8 (3 lobos, antídoto, moedas);
- névoa ef3 (2 aranhas);
- a matilha que ronda R2, que percorre e8–rSE–e9–TO.

**Sossego (Haruki sozinho).** São só dois trechos, curtos de propósito:
1. Leste, do Torii Torto ao Morro do Anel (e9 → rW): 106 m, ~35 s. Termina numa Pedra, antes do Urso.
2. Oeste, o respiro da Lagoa da Cachoeira (Pedra w8 → w9, ~30 s), depois do Urso da Cachoeira.

O centro não tem trégua. Nenhum trecho de rota passa de 90 s sem luta: o maior intervalo é 107 m, ≈ 36 s de
caminhada.

**Mini-chefes e chefe:**
- Javali de Musgo (c9, centro);
- Urso de Cicatriz (rN, leste);
- Urso da Cachoeira (w7, oeste);
- Centopeia Gigante (F, todas as rotas; guarda a torre).

Cada rota tem exatamente um mini-chefe antes da Centopeia. Quem cruza de rota pode enfrentar dois.

### 2.3 Trilhas enfeitiçadas

| id | Sai de | Ponta da névoa | Devolve em | Criaturas na trilha |
|---|---|---|---|---|
| ef1 | w4 | (−126, −84) | w2 (de volta ao sul) | 2 aranhas |
| ef2 | c7 | (−24, 70) | c5, Clareira das Cinzas | 3 aranhas (E7) |
| ef3 | rN | (122, 176) | e8 (volta ~300 m) | 2 aranhas |
| ef4 | w11 | (−104, 166) | w8, Lagoa | 2 aranhas |

Na ponta de cada trilha há um círculo de 4 m. Quem entra nele passa por um fade de névoa de 1,2 s, sem texto, e
reaparece na saída virado para o meio da clareira.

A névoa «errada» se distingue da normal:
- é mais branca (#e8ecea);
- cobre 12 m, com visão de 6 m;
- **não tem som de pássaro**.

### 2.4 Pedras de Descanso

| id | Nó | Lugar | Distância na rota |
|---|---|---|---|
| pd1 | S | Portão Sul (acesa no começo) | 0 |
| pd2 | e4 | Pedra do Espinheiro | leste 174 m |
| pd3 | c5 | Clareira das Cinzas | centro 186 m |
| pd4 | w8 | Lagoa da Cachoeira | oeste 315 m |
| pd5 | rW | Morro do Anel | leste 433 m |
| pd6 | pd5 | Pedra da Crista (ramo c9–w11) | entre centro e oeste |

Tocar uma Pedra (Usar) faz três coisas:
- acende a Pedra;
- enche a vida;
- vira o ponto de volta.

As Pedras não precisam de ordem. Inimigos a ≤ 30 m de uma Pedra não voltam.

### 2.5 Morte, volta das criaturas e limite de ativas

**Morte:** Haruki volta à última Pedra acesa com a vida cheia. Quem ele já matou fica morto; candidatos e
rivais não voltam.

**Criaturas voltam devagar:**
- depois de uma morte, a cada **150 s** volta **1 grupo** de criaturas comuns que já morreu;
- o grupo só volta se estiver a mais de 40 m de Haruki;
- mini-chefes e a Centopeia não voltam.

**Limite de desempenho (celular):**
- no máximo **12 criaturas acordadas** perto de Haruki ao mesmo tempo;
- um grupo acorda a 40 m e volta a dormir a 70 m;
- acima do limite, as mais distantes dormem primeiro.

No JSON, esses valores ficam em `regras.desempenho`.

### 2.6 Criaturas por habitat

| Tipo | Grupos | Bichos | Onde (habitat) |
|---|---|---|---|
| Lobo Cinzento | 11 | 39 | clareiras abertas e becos (matilhas de 3–5); 2 matilhas **rondam** entre nós a 1,6 m/s (R1: c7–w9–w8–T; R2: e8–rSE–e9–TO) |
| Víbora do Capim | 6 | 17 | capim alto (e1–e2, c6–c7, d4) e margens de água (c3, e5, w5) |
| Aranha da Névoa | 9 | 22 | copa fechada e as 4 trilhas de névoa; Gruta, Cratera, d6, d7, e10 |
| Javali | 2 | 2 | baixadas de lama: Javali de Musgo (c9, mini-chefe) e um javali comum na lama de w4–w5 |
| Urso | 2 | 2 | Urso de Cicatriz (rN) e Urso da Cachoeira (w7) |
| Centopeia Gigante | 1 | 1 | arena F diante da torre (chefe da missão) |
| **Total** | **31** | **83** | |

Grupos no caminho de cada rota (ou que o cruzam): oeste 8, centro 6, leste 7. Somam-se a eles os grupos dos
ramos (becos e névoas).

### 2.6b Mortos da Mata (postos)

Samurais mortos-vivos (aparência de zumbi), guardas de **posto** nos gargalos. Atacam quem passa a ≤ 9 m
(`r`), caçam até 20 m do posto (`raioCaca`) e voltam a ele olhando para `posto.yaw` (o nó de onde se chega). A
trilha passa sempre a ≤ 9 m do posto. Quase todo posto tem desvio por outra trilha.

| id | Nº | Onde | Desvio |
|---|---|---|---|
| mortos1 | 2 | ponte de pedra, cabeceira norte (c3–c4) | x1 → oeste ou x2 → leste |
| mortos2 | 2 | tronco caído do rio, margem norte (e5–e6) | x2 → c2 → ponte de pedra |
| mortos3 | 2 | tronco caído da garganta (w9–w10) | w9 → c7 → centro |
| mortos4 | 1 | ruína da Torre Caída (w6) | w6 → c5 → centro |
| mortos5 | 3 | Campo da Batalha Velha (c8) | c7 → w9 ou c6 → TO |
| mortos6 | 2 | entrada do Bosque da Névoa, centro (c10) | c9 → pd5 → w11 |
| mortos7 | 1 | entrada do Bosque da Névoa, oeste (w12) | — |
| mortos8 | 2 | trilha do penhasco (e11–e12) | e10 → c9 |
| mortos9 | 2 | escada do Templo Abandonado (tp0–tp) | o templo é beco |

### 2.7 Guerreiros de outros clãs

**10 rivais nomeados** (fichas em `estilos-luta.md` §2.3) correm a rota deles até a torre.
- Alguns erram de propósito: Tetsu entra no beco d2, Akane no d7, Mizuchi espera no Templo (um beco) e Ren se
  perde na névoa ef2.
- Postos de espera:
  - Reiko em c5 até 7:00;
  - Mizuchi em tp até 9:00;
  - Sango em e5 até 10:00;
  - Hotaru em TO até 12:00;
  - Akane em w10 até 14:00.
- Ao perder: Jun, Reiko e Daigo se rendem; Mizuchi foge; os outros morrem.

**25 candidatos** formam 12 grupos: 9 grupos parados (emboscada, briga entre clãs, acampamento) e 3 duplas que
correm. O líder de cada grupo de posto é **veterano** (`veterano: true`): só ele usa a fúria (golpe E1).

**Largada justa (B7).** Ninguém nasce no portão junto de Haruki. Quem larga depois dele (`largada` > 0: os 10
rivais e as 3 duplas que correm) nasce no **primeiro nó da rota a mais de 24 m do início** (a1, w1 ou e1) e
larga dali. Os grupos que entram pela trilha (Iwafune, Yamabe) também. Com Haruki parado na largada por 45 s, há
no máximo 2 inimigos a menos de 15 m (hoje: nenhum).

**Embates roteirizados.** Se Haruki estiver a ≤ 30 m, a luta é de verdade; senão, o resultado vale na hora.

| id | Hora | Nó | Quem | Resultado sem Haruki |
|---|---|---|---|---|
| E1 | 5:30 | c2 | Daigo × dupla Iwafune | Iwafune morrem; Daigo segue com 70% da vida |
| E2 | 6:25 | e4 | Tetsu × dupla Kanaya (corre) | Kanaya morrem |
| E3 | 11:10 | w6 | Gorou × dupla Himuro | Himuro morrem |
| E4 | 11:10 | w10 | aranhas da Gruta × dupla Shiose (corre) | Shiose morrem |
| E6 | 11:40 | e8 | matilha R2 × dupla Somaya | lobos morrem; Somaya feridos (−40%) |
| E7 | 12:40 | c7 | aranhas da névoa × acampamento Hibana | Hibana morrem |
| E5 | 19:45 | rN | Urso de Cicatriz × Hotaru | Hotaru morre |

E4, E5, E6 e E7 são **criatura × guerreiro**. E6 e E7 têm `ouHarukiA: 45`: começam antes da hora se Haruki
chegar a 45 m do nó, para ele pegar a briga no meio. As horas deles batem com a chegada média de Haruki nesses
nós.

### 2.8 Perigos

São 21 no total:

| Perigo | Quantos |
|---|---|
| fosso de estacas | 3 |
| rede (acorda grupos) | 2 |
| tora em pêndulo | 2 |
| pedras rolando | 3 |
| lamaçal | 2 |
| vespeiro | 3 |
| névoa venenosa | 1 |
| capim seco (o fogo de Hotaru acende) | 2 |
| água com troncos (sob o tronco caído do leste) | 1 |
| fio com sininhos | 2 |

As regras exatas de cada tipo estão no LEIAME §`perigos[]` e no BRIEF §5.

### 2.9 Recompensas

São 15 itens, todos em becos ou fins de ramo: o beco paga a volta.

| Item | Quanto |
|---|---|
| erva | 5 montes (7 ervas) |
| antídoto | 3 |
| remédio | 1 |
| moedas | 6 bolsas (20–50) |

Quase todo beco tem uma criatura em cima da recompensa.

### 2.10 Chegada dos rivais (registro, sem Haruki interferir)

| Corredor | Rota | Chegada |
|---|---|---|
| Jun | oeste | 13:00 |
| Reiko | centro | 15:00 |
| Mizuchi | leste (via Templo) | 17:00 |
| Tetsu | leste (erra em d2) | 19:00 |
| Akane | oeste (erra em d7) | 21:00 |
| Gorou | centro → oeste por x1 | 23:00 |
| Daigo | centro | 25:30 |
| cd.24, cd.25 (Himuro) | leste | 26:30, 26:50 |
| Ren | centro (névoa ef2, Pedra da Crista) | 27:30 |
| Sango | leste | 29:30 |

Hotaru morre no E5; as duplas Shiose e Kanaya morrem nos embates. Sem Haruki, 6 chegam até 23:00; o resto é
registro. Como não há pressa, a ordem só aparece no cartão final.

### 2.11 Zonas (BRIEF §3b)

A região se divide em 8 zonas, cada uma com relevo, parede de mata e chão próprios. O mapa é
`data/mata_sem_volta/zonas.u8`: células de 2 m, com a descrição em `regiao.json → zonas`.

| Zona | Onde | Parede de mata | Chão |
|---|---|---|---|
| Orla de bambu | sul, a largada (z < −142) | bambu denso | trilha |
| Mata velha | o fundo, do centro-sul ao norte | cedros gigantes e escuros, muitas raízes e tocos | folhas |
| Campina aberta | oeste | capim alto dourado, moitas, pinheiros soltos | capim |
| Rio e riachos | o rio largo, os riachos e a cachoeira (−119, 38) | juncos | margem |
| Pedreiras | leste | rochas grandes e pinheiros tortos | rocha nua |
| Penhasco | trilha rN → e11 → e12, com paredão ao norte e queda ao sul | rocha; nada do lado da queda | rocha |
| Campo de batalha antigo | em volta de c8 | tom cinza, estandartes, carroça, tenda rasgada | terra e cinza |
| Bosque da névoa | perto da Torre | cedros jovens pálidos, flores vermelhas na beira | folhas |

`ambiente_ciclo.json` usa o mesmo mapa (`zonas.mapa`). As áreas dele saem do `zonas.u8` por
`tools/mata_sem_volta/alinhar_ciclo.py`. O ciclo do dia está parado até a fatia.

## 3. Fórmulas (Formulas)

**F1 — agenda de um corredor.** Seja a rota `n0 … nk`, com `L(a,b)` o comprimento da trilha entre dois nós
vizinhos:
- `t(n0) = largada`;
- `t(n_i) = max(t(n_{i-1}) + L(n_{i-1}, n_i) / (velBase · ritmo), ate(n_i))`.

Aqui `velBase = 1,0 m/s` e `ate` é o fim do posto, se houver. O gerador acha o `ritmo` por bisseção para bater
a chegada-alvo.

**F2 — tempo do jogador médio até a torre** (por rota):

`T = T_andar + T_lutas + T_ramos + T_repostas + T_corredores + T_mortes`

| Termo | Fórmula | Constantes |
|---|---|---|
| `T_andar` | `L_rota · (1 + EXTRA) / V` | `V = 3,0 m/s` (anda, para, olha); `EXTRA = 1,4` (becos, voltas, névoa: ~2,4× a rota) |
| `T_lutas` | soma de `t_luta` dos encontros da rota | por bicho: lobo 9 s, víbora 4 s, aranha 12 s, candidato 20 s; por luta: javali-chefe 120 s, javali comum 50 s, urso 130 s, centopeia 150 s, rival 70 s; perigos 5–12 s |
| `T_ramos` | `VISITA · Σ t_luta` dos becos e névoas ligados à rota | `VISITA = 0,5` |
| `T_repostas` | `REPOE · Σ t_luta` de lobos, víboras e aranhas da rota | `REPOE = 0,3` |
| `T_corredores` | `P_DUELO · 70 s ·` número de corredores que cruzam Haruki num nó (diferença ≤ 60 s ou ultrapassagem), fora dos primeiros 60 m | `P_DUELO = 0,7` |
| `T_mortes` | `N_MORTES · T_MORTE` | `N_MORTES = 3`, `T_MORTE = 55 s` (volta da Pedra) |

Resultado da geração atual:

| Rota | Andar | Lutas | Ramos | Repostas | Corredores | Mortes | **Até a torre** |
|---|---|---|---|---|---|---|---|
| oeste | 417 s | 656 s | 74 s | 32 s | 49 s | 165 s | **23:12** |
| centro | 324 s | 614 s | 49 s | 18 s | 98 s | 165 s | **21:08** |
| leste | 526 s | 599 s | 76 s | 28 s | 98 s | 165 s | **24:53** |

As matilhas que rondam não entram no modelo. Elas cruzam a rota com ~50% de chance, o que soma ~20 s.

**F3 — densidade.** `intervalo = s(encontro_{i+1}) − s(encontro_i)`, em metros da rota. Encontros a menos de
`JUNTA = 20 m` contam como um só. A meta é uma média de 40–60 m: oeste 58, centro 45, leste 55.

**F4 — volta de criaturas.** Depois de uma morte, em `t = 150 · k` s (k = 1, 2, …), volta 1 grupo comum já
morto. A casa dele precisa estar a > 40 m de Haruki e a > 30 m de uma Pedra acesa.

## 4. Casos-limite (Edge Cases)

- **Haruki morre antes de tocar qualquer Pedra:** volta ao Portão Sul (pd1 já começa acesa).
- **Morre longe da última Pedra**, por exemplo no Covil do Urso com a última Pedra em e4: pd5 (rW) fica 86 m
  antes do Urso justamente para isso. No oeste, pd4 (w8) fica 39 m depois do Urso da Cachoeira.
- **Entra na névoa durante uma luta:** quem o persegue perde o alvo. Os inimigos acordados voltam a dormir a
  70 m.
- **Entra na névoa logo depois de sair dela:** não há laço infinito. O círculo de entrada fica na ponta da
  trilha; a saída fica no meio de outra clareira, longe de qualquer círculo.
- **Um rival morre antes do embate dele:** o embate é cancelado, e o outro lado segue vivo.
- **Haruki chega num embate criatura × guerreiro:** os dois lados lutam. As criaturas atacam quem estiver mais
  perto, inclusive Haruki. Com mais de 12 criaturas acordadas, as mais distantes dormem (§2.5).
- **Cruzar rotas:** permitido pelas 7 travessas. Quem cruza pode enfrentar dois mini-chefes.
- **Tocar a torre:** o círculo `fim` tem 6,5 m em volta do centro da torre (as pernas ficam a ±1,76 m).
  Chegar ao pé da torre por qualquer lado conta. A Centopeia guarda a arena F, 25 m antes; dá para contorná-la
  sem matar.
- **Grupos de candidatos que brigam entre si:** se Haruki espera de longe, sobram ~2 feridos.
- **Nó e6** (lado norte do tronco caído do leste): fica no barranco da margem, e o centro do nó é declive. A
  passagem é pela rampa a leste; a navegação acha esse caminho (49 m em vez de 44).

## 5. Dependências (Dependencies)

| Sistema | O que precisa | Estado |
|---|---|---|
| `sim/regiao.gd` | `Regiao.porNome("mata_sem_volta")` | **ok**: carrega. O teste `tools/mata_sem_volta/teste_regiao.gd` acha caminho nas 74 trilhas e nas 3 rotas |
| `sim/jornada/prova.gd` | ler o v2 | ok. **Falta ler:** o perigo `aguaTroncos`, a `patrulha` das matilhas, o `ouHarukiA` dos embates, `regras.desempenho` (limite de 12 ativas) e `criaturasVoltam.porVez` |
| `tests/test_prova.gd` | um fixture com coordenadas que batam com a região dele | **quebrado:** o fixture (`tests/dados/m1_fixture.json`) diz `regiao: mata_sem_volta`, mas as coordenadas são da Floresta. Agora que a região existe, os testes do fixture rodam no labirinto e 3 falham. O fixture deve apontar `floresta`. `test_json_real_v2` passa: o robô chega à torre em 18:03, com 5 mortes |
| Cena (`game/`) | mapas do Terrain3D, fitas, marcos e Pedras | `t3d_controle.u32` e `t3d_cor.png` vêm da pasta da região (a cena já lê). **Falta desenhar** as `fitas` do `cenario.json`. A Torre, a Árvore Morta, o Torii e as Pedras são desenhados por `objetos_mata.gd` a partir de `fim`, `marcosAltos` e `pedras`; o `cenario.json` só tem os colisores. Os `locais` não podem virar texto na M1 |
| Arte | modelos da aranha e da centopeia (`assets/personagens/monstros/`) | em outra frente |
| Combate | fichas de `estilos-luta.md` | em outra frente |

## 6. Critérios de aceitação (Acceptance Criteria)

1. `python3 tools/mata_sem_volta/gerar.py --so-validar` termina com «validação ok». Isso confere que:
   - cada trilha liga só os dois nós dela;
   - as 3 rotas ligam sozinhas a largada à torre;
   - becos e névoas não vazam;
   - a largura é ≥ 4 m.
2. `godot --headless --path lamina-godot -s res://tools/mata_sem_volta/teste_regiao.gd` imprime `OK`.
3. `python3 -m json.tool data/missoes/m1_prova.json` passa, e `test_json_real_v2` passa (o robô chega à torre).
4. Pelo modelo F2, as 3 rotas ficam entre 20:00 e 30:00. No playtest, o jogador médio leva 20–30 min, com 2–4
   mortes.
5. Cada rota tem média de 40–60 m entre encontros, e nenhum trecho passa de 90 s sem luta.
6. No celular, nunca há mais de 12 criaturas acordadas (contador de QA) e a cena mede ≤ 200 draw calls.
7. Nenhum texto na tela durante a missão além dos 2 cartões; a névoa enfeitiçada não mostra texto.

## 7. Tabela de ajustes (Tuning Knobs)

| Ajuste | Onde | Valor | Efeito |
|---|---|---|---|
| Semente | `gerar.py` `SEMENTE` | 1919 | posição da vegetação e das decorações |
| Largura das trilhas | `planta.py` `ARESTAS` | 4,8–7,5 m | espaço de luta × sensação de aperto |
| Raio das clareiras | `planta.py` `NOS` | 4–16 m | arenas maiores para chefes e matilhas |
| Grupos de criaturas | `missao.py` `CRIATURAS` | 31 grupos / 83 bichos | densidade de luta |
| Ativas ao mesmo tempo | `missao.py` `DESEMPENHO.criaturasAtivasMax` | 12 | desempenho no celular |
| Acorda / dorme | `DESEMPENHO.acordaA` / `dormeA` | 40 / 70 m | quando a luta começa |
| Volta das criaturas | `CRIATURAS_VOLTAM` | 150 s, 1 grupo, > 40 m | o quanto a mata «se refaz» |
| Patrulha | `patrulhaVeloc` | 1,6 m/s | matilhas que rondam |
| Embates | `EMBATES[*].t`, `ouHarukiA` | §2.7 | brigas que Haruki pega no meio |
| Postos e chegadas | `RIVAIS` | §2.10 | atmosfera |
| Modelo de tempo | `V_EXPLORAR`, `EXTRA_EXPLORAR`, `T_LUTA`, `T_MORTE`, `N_MORTES`, `REPOE`, `VISITA_BECOS`, `P_DUELO` | §3 | estimativa de duração |
| Névoa geral | `ambiente.json` `nevoa` | fim 120 m (celular 100), densidade 0,014 | clima e alcance de visão |
| Vegetação de fundo | `cenario.json` `longe` | 150 m (árvores) | draw calls |

**Orçamento de draw calls.** Estimado com uma câmera a cada 20 m das rotas, pelo mesmo método da Floresta:

| Medida (celular) | Mata | Floresta (mesmo método) |
|---|---|---|
| draw calls, média / máx. | 532 / 822 | 712 / 814 |
| sombra, média | 310 | 225 |

O estimador conta mais que a cena real (a Floresta mede ≈ 160 no PC), então só a razão vale. A mata fica ~25%
mais leve em draw calls e ~35% mais pesada em sombras, porque há mais troncos perto da trilha. Se o celular
passar de 200 medidos, o primeiro ajuste é tirar a sombra das camadas k ≥ 8 (as árvores de fundo).
