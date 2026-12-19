---
status: draft
date: 2026-12-19
author: pesquisador de mecânicas de combate e movimento (Claude), frente Missão 1
approved-by: pendente
contrato: design/missao1/BRIEF.md v2 «A Mata Sem Volta» (manda sobre este arquivo)
dados de base: lamina-godot/data/missoes/m1_prova.json (campo `luta` dos rivais), lamina-godot/sim/jornada/cerebros_prova.gd (MONSTROS), lamina-godot/sim/jornada/prova.gd (TUNING da prova)
clipes: lamina-godot/assets/personagens/clipes.json (160 mantidos, 64 descartados), lamina-godot/assets/personagens/monstros/clipes.json
---

# Estilos de luta — Missão 1 «A Mata Sem Volta» — Lâmina: Jornada Samurai

## 1. Visão geral (Overview)

A Missão 1 (BRIEF v2) é um labirinto de floresta **sem falas**: Haruki só precisa sobreviver e chegar ao
Portão do Fim entre os 6 primeiros, com combate do início ao fim. Cada oponente luta de um jeito próprio. Cada um tem seu movimento, suas cadeias de golpes,
sua defesa, seu ritmo de duelo e uma fraqueza que o jogador aprende a explorar. Este documento traz:

1. **Pesquisa** (§2.1): o que mais de vinte jogos (incluindo PS2, PS3 e PS4) de referência fazem bem para dar identidade de combate a cada
   inimigo, e o princípio que levamos de cada um. Cada ideia tem a sua fonte.
2. **Fichas de estilo** (§2.3–§2.5) para todos os oponentes da missão:
   - os 10 rivais nomeados;
   - 4 arquétipos de candidatos genéricos, com uma variação por clã;
   - as 6 criaturas (lobo, víbora, javali, urso, Aranha da Névoa e Centopeia Gigante, o chefe da missão).
3. **Haruki** (§2.6): o que faz uma longa sequência de lutas ser boa (grupo, transições rápidas,
   finalizações contra criaturas) e o que mais falta no movimento dele, em ordem de prioridade.
4. **Arsenal de Haruki** (§2.7): a proposta completa de golpes, chutes, posturas, cancelamentos e
   execuções, jogável no toque.
5. **Fila de animação** (§2.8): uma lista única de todos os clipes novos, com prioridade.

As fichas partem dos números que já estão nos dados: o campo `luta` de `m1_prova.json` e as definições
`MONSTROS` de `cerebros_prova.gd`. As cadeias novas ficam dentro das faixas de `adversarios.md` e de
`chefes.md`:
- dano por golpe de 6 a 34;
- golpes vermelhos de no máximo 34;
- preparo de 0,22 a 1,1 s;
- a vida e a postura dos rivais não mudam.

Haruki começa **só com a espada e com a Base**, sem técnicas avançadas, sem arco e sem Clarão.
As fraquezas foram escolhidas para que ele possa explorá-las com o que tem: corte, forte, chute,
esquiva, abaixar, pulo, aparo, defesa e Fim do Duelo.

**Regras fixas:**
- **Nenhum texto na tela durante a luta.** Todo aviso é postura, luz na arma, som ou vibração.
- **Tudo dá para jogar no toque, na horizontal.** Nenhuma resposta pede dois botões no mesmo quadro.
- **Nenhum nome, golpe, personagem ou animação copiado.** As referências entram só como conceito, e
  todos os nomes de golpe aqui são próprios.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 Pesquisa: identidade de combate nas referências

**Método.**
- Fontes escritas: guias de combate, wikis com listas de golpes, análises de design e artigos baseados
  em palestras da GDC.
- Os dois vídeos que o usuário mandou já estão analisados em `sensacao-combate.md` §9 (quadros em
  `/tmp/claude-0/s/871126873025/scratchpad/ref2/` e `/tmp/claude-0/s/871126873025/scratchpad/sensacao/`).
  O ritmo R4 e o aviso fora da tela R1 saíram deles.
- **Bloqueado:** baixar vídeos novos do YouTube com `yt-dlp`. O site pediu login ("confirme que não é um
  robô"; HTTP 429). Não insisti. A pesquisa nova é só de fontes escritas.
- **Jogos de PS2, PS3 e PS4** (pedido do usuário, P16–P27): levamos a mecânica, o ritmo e a estrutura. Os
  nomes de golpe, as animações, a arte e os personagens desses jogos **não** são copiados. Cada técnica tem
  nome próprio no Arsenal (§2.7).

| # | Referência | O que faz bem na identidade por inimigo ou personagem | Princípio que levamos | Onde entra aqui | Fonte |
|---|---|---|---|---|---|
| P1 | Ghost of Tsushima | Quatro arquétipos de inimigo (espada, escudo, lança, brutamontes) com silhueta própria, e cada um pede uma resposta diferente. O escudo cai com golpe pesado; o brutamontes se vence esquivando e batendo pelas costas. O arqueiro é frágil de perto. | **Arquétipo = pergunta.** Cada tipo pede uma ferramenta diferente, e a silhueta diz qual é antes do primeiro golpe. | Os 4 arquétipos genéricos (§2.4), e as fraquezas de Gorou, Daigo e Akane | [Android Central](https://www.androidcentral.com/ghost-tsushima-list-all-enemies-and-their-weaknesses), [Fextralife: Stances](https://ghostoftsushima.wiki.fextralife.com/stances) |
| P2 | Sekiro | Os golpes perigosos trazem um aviso único e cada tipo tem a sua resposta: na estocada, pisar na arma; na varredura baixa, pular (e chutar do alto); no agarrão, esquivar. A postura é o centro do duelo, e o chefe recupera postura rápido, então não adianta bater e sair. | **O vermelho tem tipo.** Cada tipo tem uma resposta que dá postura, e não só a esquiva. A pressão é contínua: postura que volta rápido. | Haruki §2.6 itens H1 e H2; vermelhos marcados por tipo nas fichas | [Fextralife: Combat](https://sekiroshadowsdietwice.wiki.fextralife.com/Combat), [Fextralife: Mikiri Counter](https://sekiroshadowsdietwice.wiki.fextralife.com/Mikiri+Counter), [Game Wisdom](https://game-wisdom.com/critical/breakdown-sekiros-combat-broken) |
| P3 | Nioh 2 | O golpe forte do inimigo brilha em vermelho e pode ser **contra-atacado** no último instante. A janela é a mesma, mas o tempo muda de inimigo para inimigo; alguns atrasam o golpe, e a janela não muda. | **Mesma linguagem de aviso para todos; o ritmo é a identidade.** O aviso diz o quê, e o personagem diz quando. | Brilho branco, âmbar e vermelho comum a todas as fichas; preparo próprio por personagem | [RPG Site](https://www.rpgsite.net/feature/9545-nioh-2-combat-tips-guide-burst-counter-yokai-shift-and-more-strategies-to-beat-any-boss), [GameSkinny](https://www.gameskinny.com/4ide9/nioh-2-burst-counter-guide-how-to-use-feral-phantom-and-brute-counters) |
| P4 | Wo Long | Aparar o golpe crítico (brilho vermelho) derruba muito o espírito do inimigo e abre a finalização. Aparar é a jogada de risco que vale mais. | **Recompensa proporcional ao risco:** responder certo a um golpe grande dá mais postura do que bater. | Fórmula E5 (resposta certa ao vermelho = postura alta) | [PC Gamer](https://www.pcgamer.com/au/wo-long-fallen-dynasty-deflect-difficulty/), [Videogamer](https://www.videogamer.com/guides/wo-long-fallen-dynasty-deflect/) |
| P5 | Rise of the Ronin | O estilo do jogador tem vantagem ou desvantagem conforme a **arma do inimigo**. Os inimigos comuns seguem "padrões de pão com manteiga" de cada estilo de arma. | **A arma define o padrão.** Dois inimigos com a mesma arma compartilham a base, e o clã muda o tempero. | Arquétipos por arma (§2.4) + variação por clã (§2.4.5) | [GamesRadar](https://gamesradar.com/rise-of-the-ronin-styles-combat-stances), [Wccftech](https://wccftech.com/how-to/rise-of-the-ronin-guide-combat/) |
| P6 | Onimusha: Way of the Sword | A defesa certa depende do tipo de ataque: corte apara ou desvia; soco, chute e agarrão pedem esquiva. O desvio devolve projéteis. Um contra-corte falho deixa o herói exposto. | **Tabela clara de "golpe → resposta"**, e o projétil pode ser rebatido. | Bombas de Hotaru e flechas de Akane; Haruki H9 | [allthings.how](https://allthings.how/onimusha-way-of-the-sword-combat-mastering-issen-parry-and-deflect/), [Game Informer](https://gameinformer.com/exclusive-feature/2026/08/04/how-capcom-reinvented-and-updated-onimushas-combat-in-way-of-the-sword) |
| P7 | Trek to Yomi | Crítica recorrente: poucos tipos de inimigo (com e sem armadura) e só dois combos úteis, o que torna tudo repetitivo. O lanceiro obriga a fechar distância, e o blindado tem combos mais longos. | **Lição pelo avesso:** cada personagem precisa de 3–5 cadeias distintas, e o herói precisa de motivo para variar. | Mínimo de 3 cadeias por rival; fraquezas que pedem ferramentas diferentes | [Gamepur](https://gamepur.com/reviews/trek-to-yomi-review), [Digital Trends](https://digitaltrends.com/gaming/trek-to-yomi-review) |
| P8 | Naruto Ultimate Ninja Storm | Arenas 1 contra 1 com investida que fecha distância e se cancela em combo, e a substituição que leva o lutador para as costas de quem ataca, gastando um recurso. | **Mobilidade com custo** para os rivais rápidos: o sumiço para as costas existe, mas tem recarga visível. | Jun e Mizuchi (investida e reaparecer atrás); impasse e investida de abertura (R4, R10) | [GameSpot](https://www.gamespot.com/reviews/naruto-shippuden-ultimate-ninja-storm-generations-/1900-6367130/), [GameSkinny](https://www.gameskinny.com/c9t2i/naruto-shippuden-ultimate-ninja-storm-4-battle-and-online-tips) |
| P9 | Ninja Gaiden (4, CEDEC 2026) | O desenho parte da pressão desejada e a transforma em regras: com que frequência o inimigo ameaça, quanto tempo avisa, **de que direção ataca** e se pode sobrepor o golpe mortal de outro. O inimigo é ameaça, não alvo. | **Ficha com números de pressão:** frequência, aviso, direção e sobreposição definidas por personagem. | Campos "aproximação" e "flanqueio" de cada ficha; regra de não sobrepor vermelhos (§4) | [Final Boss](https://finalboss.io/ninja-gaiden-4-cedec-2026-how-dont-hide-combat-stays-readable), [Game*Spark](https://www.gamespark.jp/article/2026/01/09/161417.html) |
| P10 | For Honor | Arquétipos por arma com troca clara: o pesado troca velocidade por força, o assassino troca guarda por esquiva rápida. O golpe imbloqueável e a quebra de guarda são assinaturas de cada herói, não regra geral. | **Assinatura:** cada rival tem um golpe que só ele faz e que diz quem ele é. | O golpe-assinatura de cada rival (marcado ★ nas fichas) | [GamesRadar](https://gamesradar.com/for-honor-class-guide), [PCGamesN](https://www.pcgamesn.com/for-honor/for-honor-classes-guide) |
| P11 | Sifu | Cada chefe tem um estilo de luta próprio, e há inimigos de chute rápido e "o grandão". O inimigo derrotado pode **se render**. As animações foram feitas com um mestre de kung fu, buscando técnica crível com enquadramento estético. | **O estilo nasce de uma arte marcial crível**, e a rendição é um estado animado. | Rendição de Jun, Reiko e Daigo (clipes de ajoelhar); a postura de cada clã | [PlayStation Blog](https://blog.playstation.com/2021/11/18/how-sifus-kung-fu-combat-works/), [MP1st](https://mp1st.com/news/sloclap-talks-sifu-inspiration-aging-and-martial-arts-interview), [Unreal Engine](https://www.unrealengine.com/en-US/developer-interviews/old-boy-john-wick-sifu-the-design-of-a-pak-mei-master) |
| P12 | Elden Ring / Dark Souls | O moveset de chefe é memorável, mas o **atraso excessivo** do golpe virou meme e queixa: a animação avisa, e o golpe vem tarde demais para quem esquiva na hora. A leitura é a chance de reconhecer padrão e resposta. | **No começo do jogo, no máximo um golpe atrasado por personagem**, sempre com aviso sonoro. A leitura vem antes da surpresa. | Daigo D5 (único atraso da missão); regra E1 | [Automaton](https://automaton-media.com/en/news/20220316-10577/), [Game Developer: readability](https://www.gamedeveloper.com/game-platforms/designing-for-difficulty-readability-in-arpgs) |
| P13 | Análises de IA corpo a corpo (God of War e outros) | O aviso é o começo da animação do golpe, e golpes fortes têm aviso mais óbvio. Cerca de 1 ataque a cada 2–3 s. Grupo perto e grupo longe, com fichas (tokens) de agressão por tipo. Não atacar de fora da tela. Papéis: o que "reforça" uma mecânica e o que "exige" uma. | **Fichas por tipo, não só por dificuldade;** quem exige uma mecânica precisa mostrar claramente que o golpe errado não funciona. | Gorou e o urso (exigem); lobos (fichas da matilha); R1 | [Game Developer: melee AI](https://gamedeveloper.com/design/enemy-design-and-enemy-ai-for-melee-combat-systems), [Game Developer: telegraphing](https://gamedeveloper.com/design/enemy-attacks-and-telegraphing), [notas da palestra](https://coconote.app/notes/d7ee8609-618e-4cad-a470-0fff6b470dc4) |
| P14 | Círculo de luta (Kingdoms of Amalur, "battle circle") | Os inimigos cercam e atacam em turnos. Lutar contra dois é muito mais difícil que contra um, porque eles batem juntos e você só responde a um. | **Matilha = um morde, os outros giram.** A ameaça é a posição, não o número de golpes. | Lobo (§2.5.1) | [Tuts+](https://code.tutsplus.com/battle-circle-ai-let-your-player-feel-like-theyre-fighting-lots-of-enemies--gamedev-13535t), [Signals and Light](https://signalsandlight.substack.com/p/how-do-simultaneous-enemy-attacks) |
| P15 | Vídeos do usuário (`9398bdbd`, `72dc0b03`) | No duelo, rajadas de 2–4 trocas e impasses de 2,2–3,5 s rodeando a 4–5 m; o arco branco do golpe mostra a altura; o arremesso deixa o inimigo no chão; o aviso fora da tela aponta o atirador. | **R4 por personagem:** o impasse também tem estilo (Daigo descansa, Sango afunda, Akane recua). | Campo "ritmo de duelo" de cada ficha | `sensacao-combate.md` §9 |
| P16 | Onimusha 2 (PS2) | O contra-corte de saque sai na direção certa sozinho (corte lateral contra golpes de cima, corte ascendente contra golpes aéreos), sem trava e sem precisar estar de frente. A janela é estrita, e o remaster a manteve de propósito: a dificuldade de acertar o tempo é parte do jogo. | **Janela estrita, mas a direção é automática:** o toque não precisa mirar, só acertar o tempo. | Saque Contido (N2) | [speedrun.com: tutorial de Issen](https://www.speedrun.com/onimusha_warlords/guide/ckwqj), [Automaton](https://automaton-media.com/en/news/onimusha-2-remaster-devs-decided-not-to-lower-the-skill-floor-for-performing-issen-staying-true-to-series-roots/) |
| P17 | Ninja Gaiden Black / Sigma (Xbox / PS3) | O golpe que fecha a distância e mata alguns inimigos de uma vez; a finalização de agarrar no ar e bater no chão como o golpe de assinatura; o inimigo como ameaça que vem de todo lado. | **Fechar a distância e finalizar com o corpo**, não só com a lâmina; e respostas para quem ataca por trás. | Corrente de Abates (N15), Lâmina Invertida (N7), lobo cravado no chão (S3) | [Giant Bomb: conceito](https://giantbomb.com/wiki/Concepts/Izuna_Drop), [LP Archive](https://lparchive.org/Ninja-Gaiden-Black-Sigma/Update%2005), [Final Boss](https://finalboss.io/ninja-gaiden-4-cedec-2026-how-dont-hide-combat-stays-readable) |
| P18 | Shinobi (PS2) | A espada fica mais forte a cada abate seguido e obriga a ir de um inimigo ao próximo depressa; a investida curta é a ferramenta principal; os inimigos são perigosos mas frágeis; o poder cresce pela habilidade do jogador. | **Momento:** abates seguidos rendem mais, e o jogador escolhe a ordem. Inimigos comuns morrem rápido. | Fio que Acorda (N14), Corrente de Abates (S2/N15), Corte de Passagem (N6) | [Game Developer](https://www.gamedeveloper.com/design/shinobi-the-way-of-the-badass), [Dread Central](https://www.dreadcentral.com/editorials/491314/shinobis-fighting-mechanics-drive-you-to-be-a-panicked-relentless-killer/) |
| P19 | Tenchu (PS1 / PS2) | A morte silenciosa é um botão perto de um guarda desatento, e **a animação muda com o ângulo de chegada**. As versões seguintes premiam o tempo certo com uma morte mais longa. | **Um botão, variantes por ângulo:** o gesto repetido não cansa. | Morte Silenciosa por ângulo (N13), S6 | [StrategyWiki](https://strategywiki.org/wiki/Tenchu:_Stealth_Assassins/Stealth_Kills), [Wikipedia](https://en.wikipedia.org/wiki/Tenchu:_Stealth_Assassins) |
| P20 | Way of the Samurai 1–2 (PS2) | Posturas alta, média e baixa por estilo de espada. O 2 acrescenta a postura embainhada, ataques que quebram postura e mortes instantâneas. Defender é "tão complexo quanto atacar". | **Postura e bainha como manejo da espada**, e a defesa com contra própria. | Saque da Bainha (N1), Resposta da Guarda (N5), Guarda Alta e Baixa (N11, N12) | [MobyGames](https://www.mobygames.com/game/18966), [Wikipedia (WotS 2)](https://www.wikipedia.org/wiki/Way_of_the_Samurai_2), [GameSpot](https://gamespot.com/reviews/way-of-the-samurai/1900-2870143/) |
| P21 | Devil May Cry 3 (PS2) | O lançador seguido de cancelamentos de pulo no ar; a habilidade está no **tempo entre os cancelamentos**, não em martelar. A investida e o lançador desmontam quem defende. | **Ritmo, não martelar:** a cadeia premia o tempo certo. | Erguer (N10, P3); a janela do Pé e Lâmina (N4) | [Into the Blue Sky](https://intothebluesky.com/2021/03/20/devil-may-cry-files-04-dmc3-launchers/), [Devil's Lair](https://devils-lair.org/dmc3tutorial.php) |
| P22 | Samurai Warriors (PS2 →) | A cadeia "normal, normal, normal, forte" acerta muitos de uma vez; cada número de normais antes do forte dá um forte diferente (um quebra a guarda, outro lança). | **O forte muda conforme o lugar na cadeia.** Já é a nossa árvore (□△ = `H2`, □□□△ = `HC`), e confirma o desenho. | Cadeias da Base (§2.7.2) | [Xbox Wire](https://news.xbox.com/en-us/2021/07/28/10-tips-and-tricks-to-help-you-hit-the-ground-fighting-in-samurai-warriors-5/), [Koei Wiki](https://koei.fandom.com/wiki/Lu_Meng/Movesets) |
| P23 | God of War (PS2) | O ataque inimigo precisa ser lido para ser evitado, com recuperação e aviso "na medida". A execução é mais longa para o inimigo raro e curta para o comum. Lançar é segurar o botão, escondido de propósito. O combate é raso, mas fluido graças à animação. | **A duração da execução é proporcional à raridade**, e a fluidez vem da animação. | Finalizações de criatura (S3, N16) | [Game Developer](https://www.gamedeveloper.com/design/the-secrets-of-brutality-i-god-of-war-i-s-combat-design), [PSU](https://www.psu.com/news/god-of-war-creator-admits-the-games-combat-is-shallow) |
| P24 | Ghost of Tsushima (PS4): contrato de letalidade e impasse | Há um teto de golpes até matar qualquer inimigo, e subir a vida é o último recurso. Aparo e defesa frequentes demais tornavam o inimigo impenetrável, e por isso o pesado ganhou medidor de cambaleio. A postura certa cambaleia 2× mais rápido. O impasse: segurar e soltar quando o inimigo vai golpear. | **Teto de golpes até matar; o pesado quebra a defesa; a postura certa dobra o efeito.** | E8; Guarda Alta e Baixa; Saque Contido (N2) | [PlayStation Blog](https://blog.playstation.com/?p=344024), [Twinfinite](https://twinfinite.net/guides/ghost-of-tsushima-challenge-enemies-to-standoffs-how-win/) |
| P25 | Kengo (PS2) | 4 posturas de 3 golpes cada e mais de 70 técnicas, com cadeias montáveis. A crítica: o controle pesado fazia os lutadores errarem de perto. | **Lição pelo avesso:** posturas sim, mas poucas e com troca de uma entrada só. | N11, N12 (3 posturas, R1 segurado) | [GameSpot](https://www.gamespot.com/reviews/kengo-master-of-bushido-review/1900-2671578/), [GamesFirst](https://www.gamesfirst.com/articles/2001/kengo-master-of-bushido-ps2) |
| P26 | Afro Samurai (PS3) | O foco desacelera o tempo para escolher onde cortar e enche ao acertar. A crítica: fora do foco, o inimigo aguenta dezenas de golpes. | **Lição pelo avesso:** câmera lenta só como recompensa curta (já temos, no aparo e na execução), e nunca o inimigo esponja. | E8 (teto de dano por cadeia) e o teto de golpes de P24 | [GamesRadar](https://gamesradar.com/afro-samurai-review), [PC Invasion](https://www.pcinvasion.com/?p=11591) |
| P27 | Nioh 2: aranha-chefe | A aranha sobe nas árvores e nas paredes para atacar de cima, avisa de longe o salto e é fraca ao fogo. | **Criatura do alto com aviso de longe e fraqueza ao fogo.** | Aranha da Névoa (§2.5.5) | [SegmentNext](https://segmentnext.com/nioh-2-tsuchigumo-boss), [Fextralife](https://nioh2.wiki.fextralife.com/Spider) |

**Pesquisado e sem fonte útil:**
- Sengoku Basara: a busca não trouxe nada sobre o sistema de combate.
- Onimusha 3: não pesquisado à parte; P16 cobre a série no PS2.
- A centopeia-chefe de Nioh 1: nenhuma página encontrada, e nada dela é usado.

### 2.2 Linguagem comum das fichas

**Altura e cor do golpe** (o rastro do golpe inimigo, R7, e o brilho na lâmina, P1 #4):

| Marca | Cor do aviso | O que o herói faz | Abaixar serve? |
|---|---|---|---|
| **A** (alto) | brilho branco 0,36 s antes; rastro branco | aparar, defender, esquivar ou **abaixar** | sim |
| **M** (médio) | brilho branco 0,36 s antes; rastro branco | aparar, defender ou esquivar | não |
| **B** (baixo) | brilho âmbar 0,36 s antes; rastro âmbar | **pular**, aparar ou esquivar | não (`low`) |
| **V-E** vermelho, estocada | lâmina vermelha desde o início do preparo, mais o som `perigo` | esquivar de lado (ou H1 depois de aprender) | — |
| **V-B** vermelho, baixo | vermelho + rastro âmbar | **pular** ou esquivar | não |
| **V-A** vermelho, alto ou pesado | vermelho | esquivar | não |
| **V-G** vermelho, agarrão | vermelho + mão aberta à frente | esquivar (para longe ou de lado) | não |
| **P** projétil | mira com brilho nos últimos 0,22–0,4 s; aviso na borda fora da tela (R1) | esquivar de lado, aparar (só dá foco) ou se abrigar | — |

- **Tempos** em segundos, no formato **preparo / ativo / recuperação**. O preparo é o tempo até o impacto
  (`hit`) e conta desde o fim do golpe anterior da cadeia. O ativo é a janela em que o golpe acerta.
  A recuperação vai até o personagem poder agir de novo.
- **Postura** = a postura que o golpe põe no herói se ele **defender** (defesa comum, `combate.md` F4: `dano ×
  0,85 × guardK`, arredondada). "QG" = quebra-guarda: a defesa comum não segura (vira `guardBroken`), e o
  aparo ainda vale.
- O herói tem **220** de vida e **100** de postura (`combate.md` §2.12).
- ★ = golpe-assinatura do personagem (P10).
- Os golpes que já existem em `m1_prova.json` (`luta.ataques`) mantêm o id. Os novos ganham id em
  camelCase para o JSON.

**Ficha padrão:** números base · movimento · cadeias · defesa · ritmo de duelo (R4) · fraqueza ·
assinatura visual do clã · clipes.

Nos clipes:
- **"exportar"** = o clipe existe em outro visual. O esqueleto de 58 ossos é o mesmo, então basta pôr o
  clipe na lista do visual (`tools/exportar-personagens.cjs`).
- **"descartado"** = está entre os 64 clipes descartados de `clipes.json`; reexportar com `--todos` ou
  pela lista de manter.
- **(clipe novo)** = precisa ser animado.

### 2.3 Os 10 rivais nomeados

Os números base vêm de `m1_prova.json` → `rivais[].luta` (v1; se a v2 reescrita mudar algum, vale a v2) e não mudam aqui. O ritmo de duelo usa
`prova.gd` → `TUNING.duelo.impasse`, com o valor de cada rival por cima (fórmula E3).

---

#### 2.3.1 Jun Shiose (`rv.jun`, `shinobi`, Shiose) — «Maré que Volta»

Duas lâminas curtas, rápido. Ouve os passos (Voz da Areia). Corre o labirinto e duela com quem cruza o
caminho dele. Rende-se.

**Base:** vida 180 · postura 120 · corrida 6,2 · guarda 0,15 · recuo 0,55 · riposta 0,4 · armadura 0.

**Movimento**
- Corre a 6,2 m/s e rodeia a **1,8 m/s**, em zigue-zague: troca de sentido a cada 0,6–1,0 s, mais
  rápido que o comum (1,2–3,2 s).
- **Aproxima-se em S:** nunca em linha reta. Entra pela diagonal, cruza para o outro lado do herói a 3 m e
  ataca do lado oposto ao último golpe do herói.
- **Distância:** anel de duelo 3,5 m, mais perto que o padrão de 4,5 m. Fica colado.
- **Flanqueio:** se Haruki está golpeando outro inimigo, Jun vai para as costas **desse inimigo**, nunca
  para as de Haruki (é aliado). No duelo, flanqueia 60° por troca.
- **Esquiva:** salto para trás de 2,2 m (`recuo`) e rolamento lateral de 2,5 m. Desce de galhos: espera
  em cruzamentos do labirinto, no alto, e cai na frente de quem passa.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| J1 «Maré Curta» | `laminaDupla` → `laminaDupla2` → `cruzado` | 9 · 9 · 11 | 8 · 8 · 9 | M · M · A | 0,40/0,08/0,16 · 0,24/0,08/0,16 · 0,30/0,10/0,42 | a cabeça inclina de lado (ouvindo) 0,2 s antes do 1.º; brilho branco |
| J2 «Duna que Corre» | `investidaBaixa` (novo) | 12 | 10 | B | avanço de 4 m em 0,30 s; 0,45/0,10/0,45 | o corpo desce rente ao chão; brilho âmbar |
| J3 «Concha Fechada» (resposta) | `laminaDupla` → `laminaDupla2` | 9 · 9 | 8 · 8 | M · M | 0,22/0,08/0,16 · 0,22/0,08/0,40 | sai só depois de uma esquiva dele que deu certo (riposta 0,4) |
| J4 «Areia nos Olhos» | `kunai` ×2 | 6 · 6 | — | P | mira 0,40 (brilho 0,22); a 4,5–14 m; recarga 2,2–3,6 | arremesso do quadril, braço cruzado |
| ★J5 «Salto da Gaivota» | `saltoGaivota` (novo) | 18 | — | V-A | salto de 4–6 m: 0,75/0,10/0,60 | as duas lâminas abertas como asas, lâminas vermelhas |

- Total máximo de uma cadeia: J1 = 29 de dano (13% da vida do herói).

**Defesa**
- Quase não defende (guarda 0,15) e nunca apara. Desvia (recuo 0,55).
- Tem pouca postura (120): três cortes leves e um forte o deixam perto de quebrar.

**Ritmo de duelo (R4):** golpes 3–4 · pausa **1,8–2,2 s** (a mais curta: impaciente) · rodeia a 1,4 m/s ·
anel 3,5 m · apara no impasse 0,3 (ele desvia, não apara).

**Fraqueza que o jogador aprende**
- O salto para trás dele tem **2,2 m**, e a investida correndo (`R`) do herói alcança. Quem persegue o
  recuo acerta.
- Depois do ★J5 ele fica 0,60 s agachado no ponto de pouso. Esquivar de lado e bater.
- O 3.º golpe da J1 tem 0,42 s de recuperação: é a janela do forte.

**Assinatura visual do clã (Shiose: areia e maré)**
- Joelhos dobrados e o peso sempre balançando, como quem pisa em areia fofa.
- As **duas lâminas em pegada invertida**, coladas aos antebraços.
- A cabeça inclinada para um lado (ouve) é o aviso do primeiro golpe.
- Pés descalços, que levantam areia e folhas a cada passo (R11).

**Clipes**
- Existentes (`shinobi`): `nvRun`, `nvDash`, `nvDashCut`, `nvSweepL`, `nvSweepR`, `nvRise`, `nvRetreat`,
  `swStrafeL`, `swStrafeR`, `klDodgeB`, `blKick`, `blStagger`, `blBreak`, `blBroken`, `blRecoil`, `blExecuted`,
  `swHit`, `swDeath`.
- Uso: J1 = `nvSweepR` → `nvSweepL` → `nvRise` com ritmo 1,3×; J2 = `nvDashCut`; J3 = `nvSweepL` → `nvSweepR`.
- Descartados: `swKneel`, `swKneelIdle` (rendição).
- Novos: `junReverseIdle` (clipe novo, guarda de pegada invertida), `junGullDive` (clipe novo, ★J5),
  `junKunaiThrow` (clipe novo, arremesso duplo), `junBranchDrop` (clipe novo, descer do galho).
- Arte: segunda lâmina presa em `grip_L` (anexo novo no `visual_rivais.json`).

---

#### 2.3.2 Akane Yamabe (`rv.akane`, `arqueiro`, Yamabe) — «Caçadora da Névoa»

Arco e faca, emboscada silenciosa. Testa a furtividade. Se Haruki a acha antes do tiro, vira duelo.

**Base:** vida 140 · postura 90 · corrida 4,4 · guarda 0 · recuo 0,45 · riposta 0 · cérebro `arqueiroJ`.

**Movimento**
- Na névoa, **anda agachada a 1,2 m/s**, escondida (`hidden`) além de 12 m.
- **Nunca atira duas vezes do mesmo lugar:** depois de cada flecha, corre 6–8 m para o lado (4,4 m/s) até
  outra árvore ou pedra.
- **Distância:** fica a 9–17 m (`tiro.dist`). Se Haruki chega a menos de 6 m, recua andando de costas e
  troca para a faca a menos de 2,6 m.
- **Flanqueio:** reposiciona-se sempre para o lado em que a câmera não olha. O aviso fora da tela (R1) é
  a defesa do jogador.
- **Esquiva:** rolamento para trás de 2,5 m. Não esquiva para a frente.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| A1 «Flecha de Rastro» | `flecha` | 15 | — | P | mira 0,95 (brilho nos últimos 0,4); 30 m/s; recarga 1,8–3,2 | estalo da corda; a ponta reflete a luz |
| ★A2 «Flecha que Espera» | `flechaCarregada` | 24 | — | P vermelho | mira 1,4 (vermelho nos últimos 0,8); não se apara | a corda range alto por 1 s; a ponta brilha vermelha |
| A3 «Faca e Folha» | `faca` → `faca` → `chute` | 10 · 10 · 7 | 9 · 9 · 30 | M · M · M | 0,38/0,08/0,18 · 0,24/0,08/0,20 · 0,34/0,10/0,40 | faca na mão esquerda; o chute empurra 1,5 m |
| A4 «Tiro de Fuga» | `tiroFuga` (novo) | 12 | — | P | salta 2 m para trás e atira no ar: mira 0,5 (brilho 0,22) | só depois da A3 ou quando Haruki chega a < 4 m |

**Defesa**
- Não defende nem apara. Desvia (recuo 0,45).
- Postura 90: dois cortes e um chute a quebram.

**Ritmo de duelo (R4), quando achada:** golpes 2–3 · pausa 2,4–3,0 s · **no impasse, recua para 6 m em vez
de rodear** e atira a A4 se Haruki não fechar. Anel de 6 m (o maior da missão) · não apara.

**Fraqueza**
- Na mira ela fica **parada** 0,95 s (1,4 s na A2). Correr em zigue-zague ou abrigar-se atrás de tronco
  gasta o tiro.
- Ela é achada pelo som: respiração e farfalhar do capim a menos de 8 m. Agachado no capim (§2.6 H8), o
  herói chega a 1,1 m pelas costas e assassina.
- De perto ela só tem a A3 e a fuga. A investida (`R`) fecha antes da A4.

**Assinatura visual do clã (Yamabe: caça e cedro)**
- O corpo baixo, o arco seguro **baixo**, com a flecha encaixada apontando para o chão.
- Metade do rosto pintada de barro verde. A capa de palha balança pouco: ela se move sem barulho.
- A faca fica em pegada normal na mão esquerda, e o arco continua na direita durante a A3.

**Clipes**
- Existentes (`arqueiro`): `arIdle`, `arReady`, `arShoot`, `arWalk`, `arJog`, `arRun`, `arHit`, `arDeath`,
  `klDodgeB`, `blKick`, `swAttackH` (faca, ritmo 1,4×), `blCutL3`, `blStagger`, `blBroken`, `blExecuted`.
- Descartado: `crouch` (pose agachada parada).
- Novos: `akCrouchWalk` (clipe novo, andar agachada com o arco baixo), `akHeavyDraw` (clipe novo,
  puxada longa da A2), `akBackShot` (clipe novo, A4), `akKnifeSlash` (clipe novo, corte curto de faca
  com o arco na outra mão).

---

#### 2.3.3 Daigo Somaya (`rv.daigo`, `brutamontes`, Somaya) — «Lenhador Honesto»

Machado pesado, quebra guarda. "Sem truque, sem fumaça." Rende-se.

**Base:** vida 300 · postura 200 · corrida 3,6 · guarda 0 · recuo 0 · riposta 0 · armadura 1.

**Movimento**
- **Anda reto até o herói** a 1,4 m/s. Não rodeia e não faz passo lateral: é honesto.
- Corre a 3,6 m/s só se Haruki está a mais de 10 m.
- **Distância:** anel de 3,0 m (o machado alcança 2,9 m).
- **Flanqueio:** nunca. **Gira devagar:** 2,5 rad/s (o comum gira a 5 × react).
- **Esquiva:** não esquiva. Aguenta: armadura 1, sem cambalear com golpe leve.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| D1 «Veia da Madeira» | `machadoVertical` | 28 | 24 | M (derruba) | 0,98/0,12/0,70 | ergue o machado acima da cabeça e mira o "veio"; brilho branco |
| D2 «Toco Rachado» | `machadoHorizontal` (novo) → `machadoVertical` | 18 · 28 | 15 · 24 | A · M | 0,60/0,12/0,30 · 0,55/0,12/0,80 | o 1.º passa na altura do peito: abaixar serve |
| D3 «Corte do Pé» | `varreduraVermelhaBaixa` | 32 | — | V-B (derruba) | 1,10/0,16/0,85 · 210° | o machado desce até o chão atrás dele; vermelho |
| D4 «Ombro de Tronco» | `ombrada` | 20 | QG | M | 0,50/0,12/0,50; avança 2 m | sai com peso ×2 se Haruki está defendendo há > 0,6 s |
| ★D5 «Lenha Dupla» (vida < 50%) | `machadoVertical` → `machadoDuplo` (novo) | 28 · 30 | 24 · 26 | M · M | 0,98/0,12/0,20 · **segura 0,30** + 0,40/0,12/0,95 | o **único golpe atrasado da missão**: no alto, ele puxa o ar com força (som) antes de descer |

- Total máximo de uma cadeia: D5 = 58 de dano (26% da vida do herói). Passa do teto de 50 (E8), mas é a
  cadeia de fase, de um rival que se rende, e tem um aviso de 1,3 s.

**Defesa**
- Guarda 0: **nunca defende**. A armadura 1 ignora o cambaleio dos golpes leves.
- A postura (200) só quebra com aparos, pesados e chutes.

**Ritmo de duelo (R4):** golpes 2–3 · pausa 2,4–3,0 s · **no impasse ele descansa** o machado no ombro e
respira, a 0,7 m/s, no anel de 3,0 m · apara 0. O impasse dele é a janela do herói.

**Fraqueza**
- **Gira devagar.** Depois da D1 e da D3, dar a volta pelas costas leva 0,6 s, e ali o Fim do Duelo sai
  `FC` (com a técnica) ou o herói bate três vezes livre.
- **Aparar a D1** dá +38 de postura (`combate.md` §2.5), um quinto da barra.
- **Pular a D3** e bater nos 0,85 s de recuperação.
- O descanso do impasse: um forte (△) acerta e enche postura ×1,25 (F2 de `combate.md`, porque ele está
  "atacando" ao erguer o machado de novo).

**Assinatura visual do clã (Somaya: lenhadores, dois machados)**
- Base larga, de frente e quadrado para o herói. O machado descansa no ombro direito.
- Antes da D1, ele firma os dois pés e gira o tronco (de lenhador), e não só os braços.
- Corda grossa no peito. Lascas de madeira saltam quando o machado bate no chão (VFX de folha/lasca).

**Clipes**
- Existentes (`brutamontes`): `swWalk`, `swRun`, `swAttackV` (D1, ritmo 0,9×), `swAttackH` (D2 1.º), `blHeavy`,
  `blSpin`, `blKick`, `blThrust`, `swHit`, `blStagger`, `blBreak`, `blBroken`, `blExecuted`, `swDeath`.
- Exportar: `nvSpinLow` (de `bandido`/`shinobi`; base da D3).
- Descartados: `chop` (base do preparo da D1, gesto de lenhador), `swKneel`, `swKneelIdle` (rendição).
- Novos: `dgAxeShoulderIdle` (clipe novo, machado no ombro e respiração), `dgLowSweep` (clipe novo, D3 com
  o machado rente ao chão), `dgShoulderCharge` (clipe novo, D4), `dgDoubleChop` (clipe novo, D5 com a
  pausa no alto).

---

#### 2.3.4 Reiko Himuro (`rv.reiko`, `samurai`, Himuro) — «Lago Gelado»

Katana fria, aparo perfeito, a favorita. Não persegue: duela com quem a alcança ou bloqueia a trilha dela. Rende-se.

**Base:** vida 320 · postura 220 · corrida 4,8 · guarda 0,6 · recuo 0,2 · riposta 0,6 · armadura 0,3 ·
cérebro `aparo`.

**Movimento**
- **Não corre no duelo.** Anda a 1,2 m/s e rodeia a 0,9 m/s.
- **Distância exata de 3,2 m:** fora do alcance do `L1` do herói, dentro do dela (2,5 m + avanço).
  Recompõe a distância com um passo de 0,8 m.
- **Espelha** o passo lateral do herói: anda para o mesmo lado, e a câmera de impasse (R5) fica estável.
- **Flanqueio:** nunca ataca pelas costas (regra de honra: espera o oponente virar de frente).
- **Esquiva:** só um passo curto para trás de 0,8 m. Nunca rola.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| R1 «Gelo Fino» | `corte` → `corte2` | 17 · 18 | 14 · 15 | A · M | 0,42/0,08/0,20 · 0,26/0,08/0,36 | vapor da respiração some (ela prende o ar); brilho branco |
| R2 «Pico Branco» | `corte` → `pesado` | 17 · 26 | 14 · 22 | M · M | 0,42/0,08/0,20 · 0,55/0,10/0,50 | no 2.º, a katana sobe a duas mãos |
| R3 «Estocada do Floco» | `estocadaVermelha` | 32 | — | V-E | 0,85/0,10/0,70 · 4,6 m | lâmina vermelha apontada aos olhos |
| R4 «Resposta Fria» | `riposta` (novo) | 16 | 14 | M | **0,18**/0,08/0,36 | sai depois de ela aparar o herói; é rápida, aprende-se a não martelar |
| ★R5 «Lago Parado» (vida < 50%) | `posturaLago` (novo) | 20 (contra) | 17 | M | segura 1,2–2,0 s; qualquer golpe de frente a < 2,6 m é aparado e respondido em 0,18 | ela fica imóvel, katana alta, e a respiração some |

- Total máximo de uma cadeia: R2 = 43 de dano (20% da vida do herói).

**Defesa**
- Guarda 0,6 e riposta 0,6: apara o golpe leve com `(0,45 + leitura × 0,1) × react` (a fórmula do
  General em `chefes.md` B1, com teto de leitura 2).
- **O chute passa** pela guarda dela, e os pesados com quebra-guarda (`HH`, se aprendido) também.
- Na R5, apara tudo de frente.

**Ritmo de duelo (R4):** golpes 2–3 · pausa **2,6–3,0 s** (a mais longa) · rodeia a 0,9 m/s · anel 4,5 m ·
apara no impasse **0,75** (a mais alta).
- No fim de cada rajada ela **sacode o sangue da lâmina** (gesto de limpar), e é isso que abre o impasse.

**Fraqueza**
- **Chute:** o `K` atravessa a guarda e a R5 e dá a ela 0,8 s de abertura.
- **Esperar:** na R5, se Haruki não ataca por 2 s, ela sai da postura com 0,5 s de recuperação.
- **O medo (dom "Sangue Frio"):** abaixo de 30% da vida, a ponta da katana **treme** (aditivo de 2 cm a
  8 Hz). A chance de aparo cai de 0,6 para 0,35, e a postura volta pela metade (a regra de < 30% de
  `adversarios.md` §2.5).
- Depois da R3, 0,70 s de recuperação: esquivar de lado e bater.

**Assinatura visual do clã (Himuro: gelo, montanha)**
- Postura **ereta**, com a ponta da katana na altura dos olhos do herói. Quase não se mexe parada.
- Vapor de respiração visível. Os passos são deslizados, sem balanço.
- Mecha branca no cabelo. A bainha branca fica na cintura.

**Clipes**
- Existentes (`samurai`): `klIdle`, `klWalkL`, `klWalkR`, `klWalkB`, `klAtk1` (R1 1.º), `klAtk2` (R1 2.º), `klAtk3`
  (R2 2.º), `klDashHit` (R4), `klBlock`, `klBlockIn`, `klBlockHit`, `klDodgeB`, `blThrust` (R3), `swStrafeL`,
  `swStrafeR`, `swGuard`, `blStagger`, `blBreak`, `blBroken`, `blExecuted`, `swDeath`.
- Exportar (de `general`): `gnStance` (R5), `gnDeflect` (aparo), `gnParried`, `gnZanshin`, `gnSheath`.
- Descartados: `swKneel`, `swKneelIdle`.
- Novos: `rkSeiganIdle` (clipe novo, guarda com a ponta nos olhos), `rkChiburi` (clipe novo, sacudir a
  lâmina e abrir o impasse), `rkTremble` (clipe novo, camada aditiva de tremor na mão), `rkBowKneel` (clipe
  novo, rendição com a katana deitada no degrau).

---

#### 2.3.5 Tetsu Kanaya (`rv.tetsu`, `lanceiro`, Kanaya) — «Trovão de Bronze»

Lança longa com um sininho perto da ponta. Arrogante e exibido: gosta de plateia. Pode morrer.

**Base:** vida 180 · postura 110 · corrida 4,6 · guarda 0,15 · recuo 0,45 · riposta 0,3.

**Movimento**
- Rodeia a 1,6 m/s em **arcos largos**.
- **Distância:** 3,8–4,5 m, a ponta da lança. Se Haruki fecha a menos de 2,5 m, **recua andando de costas**
  2 m (`spRetreat`) antes de atacar.
- **Flanqueio:** não. Gosta de lutar de frente, para ser visto.
- **Esquiva:** passo para trás de 1,5 m.
- **O sininho toca a cada passo:** o jogador ouve onde ele está na névoa ou atrás da câmera.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| T1 «Trovão Curto» | `estocada` → `estocada` | 15 · 15 | 13 · 13 | M · M | 0,45/0,10/0,20 · 0,28/0,10/0,35 · 3,4 m / 40° | puxa a lança para trás na altura do quadril; brilho branco |
| T2 «Varre-Campo» | `varredura` | 14 | 12 | **B** | 0,50/0,12/0,40 · 3,0 m / 140° | a lança desce; brilho âmbar; pular ou aparar |
| ★T3 «Raio do Sino» | `estocadaVermelha` | 26 | — | V-E | 0,90/0,10/0,75 · 4,2 m | **o sino toca uma vez, alto**, e a ponta fica vermelha |
| T4 «Cabo que Empurra» | `empurraoCabo` (novo) | 10 | 25 (empurra 2 m) | M | 0,35/0,10/0,30 | só a < 1,8 m; ele vira a lança e bate com o cabo |
| T5 «Zombaria» | `zombaria` (novo) | — | — | — | gira a lança sobre a cabeça por 1,0 s | só no impasse; é a abertura |

- Total máximo de uma cadeia: T1 = 30 de dano.

**Defesa**
- Guarda baixa (0,15). Não apara com a haste. Prefere recuar (0,45).

**Ritmo de duelo (R4):** golpes 2–3 · pausa 1,8–2,6 s · rodeia a 1,2 m/s · anel **5,0 m** · apara no impasse
0,2. Em 1 de cada 2 impasses ele faz a T5.

**Fraqueza**
- **Dentro de 1,8 m** ele só tem a T4. Quem fecha pela diagonal, depois da T1, fica no lugar certo.
- **A zombaria (T5)** dá 1,0 s livre: o forte (△) entra inteiro.
- Depois da ★T3, 0,75 s de recuperação com a lança esticada.
- Fim do Duelo de frente: sai `FN` (Quebra-Haste) com a técnica, ou `FF` sem ela.

**Assinatura visual do clã (Kanaya: bronze, sino e raio)**
- **Queixo erguido.** A lança segura alta no quadril, com a ponta baixa balançando, e o sininho tilinta.
- Passos teatrais, que pisam forte e de propósito.
- Amarelo-bronze no forro e no cordão.

**Clipes**
- Existentes (`lanceiro`): `spIdle`, `spCombat`, `spWalk`, `spRun`, `spStrafeL`, `spStrafeR`, `spRetreat`,
  `spThrust` (T1), `blThrust` (T3), `spBlock`, `spHit`, `spDeath`, `klDodgeB`, `blStagger`, `blBreak`, `blBroken`,
  `blExecuted`.
- Uso: T2 = `swAttackH` com a lança, rebaixado (provisório).
- Novos: `ttTaunt` (clipe novo, giro da lança sobre a cabeça), `ttLowSweep` (clipe novo, varredura baixa com
  a haste), `ttPoleShove` (clipe novo, empurrão com o cabo).
- Som: tilintar do sino ligado ao evento de passo do clipe.

---

#### 2.3.6 «Mizuchi» (`rv.mizuchi`, `shinobi` cinza, espião dos Corvos) — «Cinza na Manga»

Na Missão 1 **ele foge** (`regras.foge`). Se Haruki o ataca no rio, há uma escaramuça curta de no máximo
6 s ou 2 golpes recebidos, e depois a fumaça. A ficha também serve para a «Prova do Círculo».

**Base:** vida 200 · postura 130 · corrida 6,2 · guarda 0,15 · recuo 0,55 · riposta 0,4 · cérebro `shinobi`.

**Movimento**
- Corre a 6,2 m/s. Rodeia a 1,4 m/s, sempre **de lado**, com o ombro à frente (esconde a mão da lâmina).
- **Distância:** 3–4 m. Nunca entra na água: na margem, anda pelos troncos sem molhar o pé.
- **Flanqueio:** a fumaça. Some 0,75 s e reaparece **2 m atrás** do herói (cérebro `shinobi`).
- **Esquiva:** salto para trás de 2,2 m.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| Z1 «Manga Vazia» | `lamina` → `lamina2` → `golpeBaixo` | 11 · 11 · 14 | 9 · 9 · 12 | M · M · **B** | 0,40/0,08/0,18 · 0,26/0,08/0,18 · 0,34/0,12/0,45 | a lâmina sai da manga num clarão; o 3.º é baixo (âmbar) |
| ★Z2 «Cinza nas Costas» | fumaça + `lamina` | 11 | 9 | M | some 0,75; reaparece e golpeia com +0,12 de preparo (0,52) | som de sopro e cheiro de cinza (partícula cinza) no ponto onde vai surgir, 0,3 s antes |
| Z3 «Kunai Cinza» | `kunai` ×2 | 7 · 7 | — | P | mira 0,40 (brilho 0,22) | — |
| Z4 «Pó nos Olhos» | `cinzaOlhos` (novo) | 0 | — | V-A (cega) | 0,60/0,10/0,40 · 2,0 m | a mão esquerda vai à bolsa; acertado, a tela fica cinza por 1,2 s (vinheta, sem texto) |

**Defesa:** guarda baixa; desvia. Recarga da fumaça de 5–8 s (de `adversarios.md`).

**Ritmo de duelo:** não duela. Na escaramuça: golpes 2 · depois foge.

**Fraqueza**
- **Sobre a água a fumaça não se forma** (regra nova: ele evita a água). No raso do rio ele não some, e o herói o alcança.
- A recarga da fumaça é visível: as bolsas no cinto soltam um fio de fumaça quando estão prontas.

**Assinatura visual ("falso Hasunuma")**
- Simpático demais: as mãos abertas parado, de quem não quer briga.
- Ao atacar, o ombro vira e a lâmina sai **da manga**. As pontas dos dedos são cinzentas.
- O lótus pintado no peito escorre quando ele se molha (detalhe visual; a revelação fica para a Missão 2).

**Clipes**
- Existentes (`shinobi`): `nvSeal` (selo da fumaça), `nvDash`, `nvSweepL`, `nvSweepR`, `nvSpinLow` (Z1 3.º),
  `klDodgeB`, `swStrafeL`, `swStrafeR`, `nvRetreat`, `swHit`.
- Novos: `mzSleeveBlade` (clipe novo, corte saindo da manga), `mzAshThrow` (clipe novo, Z4), `mzIdleFriendly`
  (clipe novo, mãos abertas, peso para trás).

---

#### 2.3.7 Sango Hasunuma (`rv.sango`, `shinobi`, Hasunuma) — «Lodo e Corrente»

Foice curta presa ao pulso por uma corrente. Emboscada saindo da água, atrás do herói. Pode morrer.

**Base:** vida 150 · postura 100 · corrida 6,0 · guarda 0,15 · recuo 0,5 · riposta 0,4 · cérebro `agua`.

**Movimento**
- **Submersa no rio, anda a 3,0 m/s** e fica oculta. Só aparece a **marola** na superfície (o aviso).
- Na terra, corre a 6,0 m/s.
- **Distância:** 3,0–3,5 m, o alcance da corrente (3,2 m).
- **Flanqueio:** sai da água **atrás** do herói (o primeiro golpe da luta) e depois rodeia pela beira
  d'água.
- **Esquiva:** na água, mergulha (oculta e invulnerável por 0,4 s). Na terra, salta para trás.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| ★S1 «Ressaca» | `puxao` | 8 (derruba) | — | V-G | 0,80/0,12/0,90 · 3,2 m | marola que cresce e bolhas (som), 0,8 s; a corrente brilha vermelha |
| S2 «Foice de Lodo» | `foice` → `foice2` → `ganchoBaixo` | 10 · 10 · 13 | 9 · 9 · 11 | M · M · **B** | 0,40/0,08/0,18 · 0,26/0,08/0,20 · 0,36/0,12/0,45 | a foice gira na mão antes do 1.º; o 3.º é âmbar |
| S3 «Corrente que Gira» | `correnteGiro` (novo) | 10 | 9 | **A** (360°) | 0,50/0,30/0,40 · 3,0 m | a corrente zune acima da cabeça: abaixar |
| S4 «Anzol» | `anzol` (novo) | 9 | 8 | A | 0,45/0,10/0,50 · 3–6 m; puxa o herói 1,5 m | arremessa a foice; aparar rebate |

- Total máximo de uma cadeia: S2 = 33 de dano.

**Defesa:** guarda baixa; desvia (0,5). Não apara.

**Ritmo de duelo (R4):** golpes 2–3 · pausa 2,0–2,8 s · **no impasse, afunda** se estiver a < 4 m da água e
reaparece em outro ponto, com a marola (não rodeia). Anel 3,5 m · apara 0.

**Fraqueza**
- **Na terra seca ela perde a vantagem.** Levar a luta para longe da margem (> 4 m) tira a S1 e o
  mergulho.
- A **S3 se abaixa**, e ela fica 0,40 s girando a corrente de volta.
- A **S1 errada** a deixa 0,90 s na margem, com a corrente esticada: tempo de três cortes.

**Assinatura visual do clã (Hasunuma: lótus, brejo)**
- **Agachada, com o quadril baixo**, a corrente enrolada no antebraço e a foice em pegada invertida.
- Sempre molhada: pinga água, e a roupa brilha. Movimento ondulante, de cobra d'água.
- O lótus **bordado** (o de Mizuchi é pintado).

**Clipes**
- Existentes (`shinobi`): `nvSweepL`, `nvSweepR`, `nvSpinLow` (S2 3.º), `nvRise`, `nvRetreat`, `klDodgeB`,
  `blKick`, `swAttackH`, `blStagger`, `blBroken`, `blExecuted`.
- Novos: `sgEmerge` (clipe novo, subir da água atrás do herói), `sgSink` (clipe novo, afundar),
  `sgChainPull` (clipe novo, S1), `sgChainSpin` (clipe novo, S3), `sgSickleThrow` (clipe novo, S4).
- Arte e VFX: corrente procedural entre `grip_R` e a foice.

---

#### 2.3.8 Ren Tōmori (`rv.ren`, `sohei`, Tōmori) — «Lanterna dos Mortos»

Cajado com uma lanterna de papel na ponta. Luta na névoa venenosa do vale. Pode morrer.

**Base:** vida 220 · postura 150 · corrida 4,3 · guarda 0,4 · recuo 0,2 · riposta 0,45 · armadura 0,3 ·
cérebro `lanterna`.

**Movimento**
- **Lento e de procissão:** anda a 1,0 m/s e rodeia a 0,7 m/s, sem balançar o corpo.
- Na névoa (visão de 12 m), **apaga a lanterna** e anda de lado 4 m, sem ser visto. **Acende** a 3–4 m
  antes de atacar: a luz é o aviso.
- **Distância:** 2,8–3,6 m, o alcance do cajado.
- **Flanqueio:** pelo escuro, entra pelo lado da névoa.
- **Esquiva:** quase não esquiva (recuo 0,2). Gira o cajado para defender.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| N1 «Roda das Almas» | `giroCajado` → `giroCajado` → `estocadaCajado` | 16 · 16 · 14 | 14 · 14 · 12 | M · M · M | 0,50/0,14/0,20 · 0,30/0,14/0,20 · 0,40/0,10/0,50 · 250° | a lanterna acende de uma vez e desenha um círculo de luz |
| N2 «Ponta Fria» | `estocadaCajado` | 14 | 12 | A | 0,38/0,10/0,40 · 3,6 m | curta; a luz pisca uma vez |
| N3 «Varre-Lembrança» | `varreduraCajado` (novo) | 12 | 10 | **B** | 0,45/0,12/0,40 · 2,8 m / 160° | o cajado desce inclinado; âmbar |
| ★N4 «Lanterna que Cai» | `lanternaVermelha` | 22 (derruba) | — | V-A | 0,95/0,12/0,80 · 3,0 m / 120° | a lanterna fica **vermelha e cresce**; deixa óleo em chamas de 1,5 m por 1,5 s |
| N5 «Apagar» | — | — | — | — | apaga a luz e anda 4 m de lado em 1,6 s | é reposicionamento, não golpe |

- Total máximo de uma cadeia: N1 = 46 de dano. Cada golpe é avisado pela luz.

**Defesa**
- Guarda 0,4 (o cajado gira na frente) e riposta 0,45 (responde com o N2).
- Armadura 0,3: o golpe leve não o interrompe quando ele está no meio de um ataque.

**Ritmo de duelo (R4):** golpes 2–3 · pausa 2,2–3,0 s · rodeia a 0,7 m/s · anel 4,0 m · apara no impasse 0,5.
- No impasse, ergue a lanterna e murmura (som): a voz diz onde ele está na névoa.

**Fraqueza**
- **A luz denuncia o golpe:** lanterna acesa = ataque em ≤ 1 s. Apagada = ele está andando.
- **Depois da ★N4**, a lanterna fica no chão: ele leva **0,8 s para pegá-la** (abertura), e sem ela não faz
  a N1.
- O óleo em chamas da N4 também o queima se ele ficar no lugar.

**Assinatura visual do clã (Tōmori: lanterna, lua crescente)**
- **Curvado**, com o capuz baixo. O cajado fica **vertical**, com a lanterna no alto, como um estandarte de
  procissão.
- As luvas e as lanterninhas do cinto balançam.
- O giro do cajado é lento e largo, e a luz desenha um rastro amarelo.

**Clipes**
- Existentes (`sohei`): `spCombat`, `spWalk`, `spStrafeL`, `spStrafeR`, `spThrust` (N2), `blSpin` (base da N1),
  `swAttackV` (base da N4), `klBlock`, `klBlockHit`, `klDodgeB`, `spHit`, `blStagger`, `blBroken`, `blExecuted`,
  `spDeath`.
- Exportar: `nvSpinLow` (base da N3).
- Novos: `rnLanternIdle` (clipe novo, curvado, cajado vertical), `rnStaffSpinCombo` (clipe novo, N1 com dois
  giros e estocada), `rnLanternSlam` (clipe novo, ★N4), `rnPickLantern` (clipe novo, pegar a lanterna).

---

#### 2.3.9 Gorou Iwafune (`rv.gorou`, `samurai` + escudo, Iwafune) — «Âncora no Barranco»

Escudo grande e maça. "Quem finca, fica." É a muralha da missão: para quebrar, chute ou pesado. Pode morrer.

**Base:** vida 260 · postura 240 · corrida 4,0 · guarda 0,85 · recuo 0 · riposta 0,3 · armadura 0,5 ·
cérebro `escudo`.

**Movimento**
- **Avança, nunca recua** (recuo 0). Anda a 1,0 m/s atrás do escudo e **empurra o herói** para a beira do
  barranco, onde rolam as pedras.
- Gira a 3 rad/s.
- **Fincar:** a cada 6–9 s, crava a borda do escudo no chão por 1,5 s. Fincado, tem armadura 1, guarda 1
  de frente (150°) e **não gira**.
- **Flanqueio:** não. Ele é a parede.
- **Esquiva:** nunca esquiva.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| G1 «Maré Batendo» | `empurraoEscudo` → `maca` | 10 · 22 | 30 (empurra 1,5 m) · 19 | M · M | 0,45/0,12/0,20 · 0,40/0,12/0,45 | o ombro baixa atrás do escudo; brilho branco na maça |
| G2 «Remo de Ferro» | `macaHorizontal` (novo) | 18 | 15 | **A** | 0,35/0,10/0,40 · 2,6 m / 120° | só quando o herói passa para o lado da maça: a resposta dele ao flanco; abaixar |
| G3 «Muro que Anda» | `investidaEscudo` (novo) | 12 | QG | M | 0,60/0,30/0,60; corre 3 m | ele bate o pé duas vezes (poeira); aparar segura, defender não |
| ★G4 «Âncora» | `macaDeCimaVermelha` | 30 (derruba) | — | V-A | 0,95/0,12/0,85 · 2,8 m / 60° | a maça sobe por trás do escudo e fica vermelha; o escudo abre |

- Total máximo de uma cadeia: G1 = 32 de dano.

**Defesa**
- **Guarda 0,85 de frente**, num arco de 150°. Os golpes comuns no escudo dão só metade da postura.
- **O que quebra a guarda:**
  - o **chute** `K` dá postura ×2,5 (E5) e abre a guarda por 0,8 s;
  - o forte `H` e os pesados com quebra-guarda;
  - o aparo da G1 ou da G3.

**Ritmo de duelo (R4):** golpes 2–3 · pausa 2,0–3,0 s · **no impasse, avança** a 0,6 m/s em vez de rodear
(pressão contínua) · anel 3,0 m · apara (escudo) 0,85.

**Fraqueza**
- **Fincado, não gira:** dar a volta (1,5 s) e bater nas costas, que ficam sem escudo.
- **Chute → forte:** o chute abre, e o forte entra na guarda aberta. É a lição da missão: "bata onde dói".
- Depois da ★G4, o escudo abre por 0,85 s.
- Quebrado, o escudo racha (`grShieldCrack`). Com a técnica, sai `FE`.

**Assinatura visual do clã (Iwafune: âncora, mar e montanha)**
- **Base larga e baixa, de pés descalços** (Pé de Âncora), que levantam terra ao fincar.
- O escudo fica à frente, com a borda inferior quase no chão. A maça descansa na beira do escudo.
- A respiração é regular, de remador.

**Clipes**
- Existentes (`samurai`): `swBlock`, `klBlock`, `klBlockIn`, `klBlockHit`, `klBlockBreak`, `swWalk`, `swAttackV` (★G4
  provisório), `swAttackH` (G2 provisório), `blKick`, `blHeavy`, `swHit`, `blStagger`, `blBreak`, `blBroken`,
  `blExecuted`, `swDeath`.
- Descartados: `hammer` e `hammerLow` (base do golpe de maça, gesto de bater).
- Novos: `grPlant` (clipe novo, fincar o escudo), `grShieldBash` (clipe novo, G1 1.º), `grShieldCharge` (clipe
  novo, G3), `grMaceOverhead` (clipe novo, ★G4 por trás do escudo), `grShieldCrack` (clipe novo, escudo
  rachado e recuo).
- Arte: escudo grande em `grip_L`, como o do `soldado`.

---

#### 2.3.10 Hotaru Hibana (`rv.hotaru`, `arqueiro`, Hibana) — «Fagulha da Forja»

Bombas de fogo de barro e espada curta. Incendeia o capim seco. Pode morrer.

**Base:** vida 140 · postura 90 · corrida 4,6 · guarda 0,1 · recuo 0,45 · riposta 0,2 · cérebro `bomba`.

**Movimento**
- **Saltitante:** pulinhos curtos a 4,6 m/s. Rodeia a 1,3 m/s.
- **Distância:** 6–10 m para arremessar. Se Haruki fecha, espada curta e salto para trás.
- **Flanqueio:** circula a favor do vento, para o fogo correr na direção do herói.
- **Esquiva:** salto para trás de 2,5 m, que larga uma bomba no lugar onde ela estava (H4).
- **Bolsa de 8 bombas.** Recarrega em 1,2 s, agachada para acender o pavio.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| H1 «Fagulha» | `bombaFogo` | 14 · raio 2,2 | — | P (área) | 0,60 de preparo + 1,0 de voo em arco | **estala os dedos e o pavio acende** (Mão de Brasa); a bomba deixa um rastro de fagulha e uma sombra no chão |
| H2 «Três Fagulhas» (vida < 50%) | `bombaFogo` ×3 em leque | 14 · 14 · 14 | — | P (área) | 0,90 de preparo; 0,20 entre elas | três estalos seguidos |
| ★H3 «Martelo e Brasa» | `espadaCurta` → `espadaCurta2` → `bombaPerto` (novo) | 11 · 11 · 12 | 9 · 9 · — | M · M · V-A (raio 1,8) | 0,36/0,08/0,18 · 0,24/0,08/0,18 · 0,55/—/0,50 | no 3.º ela **salta para trás** e a bomba fica aos pés do herói, chiando |
| H4 «Fogo de Recuo» | `bombaRecuo` (novo) | 10 · raio 1,5 | — | P (área) | 0,30; a bomba fica no chão e estoura em 0,8 | ela some num salto para trás; o pavio chia no chão |

- Total máximo de uma cadeia: H3 = 34 de dano. No capim seco, a área queima depois (`perigos`).

**Defesa:** guarda 0,1; desvia (0,45). Postura 90.

**Ritmo de duelo (R4):** golpes 2–3 · pausa 1,8–2,4 s (impaciente) · rodeia a 1,3 m/s · anel **6,0 m** (mantém
longe) · apara 0,1. No impasse, ela saltita de um pé para o outro.

**Fraqueza**
- **A recarga:** a cada 8 bombas, ela se agacha 1,2 s. E antes de cada H1 há o estalo de 0,6 s. Correr para
  ela no estalo chega antes da bomba (a 6 m, a investida chega em ≈1 s).
- **De perto, a postura é 90:** dois cortes e um chute a quebram.
- **Terreno:** na terra molhada ou na clareira sem capim, o fogo não se espalha. O próprio fogo dela a
  queima se ela ficar na área.
- (Com H9 do herói) o aparo perfeito na bomba no ar a devolve.

**Assinatura visual do clã (Hibana: forja, martelo, fagulhas)**
- Pequena e elétrica, sempre em movimento. A espada curta é segura **como um martelo de forja**, e os
  golpes descem de cima.
- Sobrancelhas chamuscadas. Fagulhas saem dos dedos no estalo. O avental de couro balança.

**Clipes**
- Existentes (`arqueiro`): `swIdle`, `swAttackH` (H3 1.º, ritmo 1,4×), `swAttackV` (H3 2.º), `blCutL3`, `klDodgeB`,
  `blKick`, `swRun`, `swStrafeL`, `swStrafeR`, `swHit`, `blStagger`, `blBroken`, `blExecuted`, `swDeath`.
- Novos: `htLightFuse` (clipe novo, estalar os dedos e acender), `htThrowLob` (clipe novo, arremesso em arco),
  `htFanThrow` (clipe novo, H2), `htBackhopDrop` (clipe novo, H3 3.º e H4), `htReloadCrouch` (clipe novo,
  recarga agachada).

### 2.4 Candidatos genéricos: 4 arquétipos e a variação por clã

São de 20 a 28 candidatos, em duplas e trios por clã (`m1_prova.json` → `candidatos`, `grupos`).
- Usam a **IA comum** (`adversarios.md`): anel, vagas, reações.
- **Não usam o impasse R4**, que é só dos rivais nomeados. Assim os rivais se destacam.
- Os números base são os de `INIMIGOS`/`FOES_BASE` do modelo. Os golpes novos ficam nas faixas desses
  tipos.
- Cada arquétipo tem **3 cadeias**. O clã acrescenta **um tique visual e um ajuste de comportamento**
  (§2.4.5) dentro das faixas.

#### 2.4.1 C1 Espadachim de clã (`ronin`, `soldado`) — «Lâmina de Fila»

**Base:** a do Bandido ou do Soldado.
- vida 62–72 · postura 55–70 · corrida 4,3–4,6 · guarda 0,18–0,35 · riposta 0,15–0,25;
- com escudo (`soldado`): a guarda 0,35 vale de frente.

**Movimento**
- Anel de 4,4–5,8 m e passo de 2,6 m/s.
- Ataca quando ganha a vaga e depois volta ao anel.
- Em dupla, um espera a 3–4 m enquanto o outro ataca.

**Cadeias**

| Cadeia | Golpes | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| C1a «Dois Cortes» | `horizontal` → `vertical` | 13 · 14 | 11 · 12 | A · M | 0,42/0,08/0,22 · 0,30/0,08/0,40 | brilho branco |
| C1b «Chute e Corte» | `chute` → `vertical` | 6 · 14 | 30 · 12 | M · M | 0,36/0,10/0,20 · 0,32/0,08/0,40 | o chute abre a guarda; vale contra quem só defende (peso ×2) |
| C1c «Estocada de Fila» | `estocadaVermelha` (novo para este arquétipo) | 24 | — | V-E | 0,85/0,10/0,70 | só 1 em 4 candidatos C1 tem este golpe (o "veterano", com cordão vermelho, R12) |

**Defesa:** a guarda do tipo, e a riposta depois de 3 golpes na guarda.

**Fraqueza:** é o inimigo de ensino. Aparar o C1a dá a abertura, e o chute dele se pune com um corte
(0,20 s de recuperação curta, mas ele fica parado).

**Clipes**
- Existentes: `swAttackH`, `swAttackV`, `blKick`, `blThrust`, `swGuard`, `swStrafeL`, `swStrafeR`, `swRetreat`,
  `swBlock` (escudo) e as reações `bl*`.
- Novo: nenhum.

#### 2.4.2 C2 Haste (`lanceiro`, `lanceiroBandido`) — «Ponta de Fileira»

**Base:** vida 58–60 · postura 55–60 · corrida 4,4–4,5 · guarda 0,12–0,15 · recuo 0,40–0,42.

**Movimento**
- Mantém 3,3–3,8 m e recua se o herói fecha.
- Em dupla com um C1, fica **atrás** dele e estoca por cima do ombro (o vão entre os dois).

**Cadeias**

| Cadeia | Golpes | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| C2a «Estocada» | `estocada` | 14–15 | 12–13 | M | 0,66/0,10/0,40 · 3,3 m | brilho branco |
| C2b «Varredura de Haste» | `varreduraHaste` (novo) | 12 | 10 | **B** | 0,55/0,12/0,45 · 3,0 m / 140° | âmbar; pular |
| C2c «Estocada Longa» | `estocadaVermelha` | 24–26 | — | V-E | 0,90/0,10/0,75 · 3,8 m | vermelho |

**Fraqueza:** dentro de 1,8 m ele não tem golpe. O Fim do Duelo de frente sai `FN` (com a técnica).

**Clipes**
- Existentes: `spThrust`, `blThrust`, `spCombat`, `spRetreat`, `spStrafeL`, `spStrafeR`, `spBlock`.
- Novo: `ttLowSweep` (o mesmo clipe novo de Tetsu).

#### 2.4.3 C3 Pesado (`bruto`, `sohei`) — «Tronco de Clã»

**Base:**
- `bruto`: vida 240–260 · postura 170–180 · armadura 1 · sem guarda.
- `sohei` genérico: com o cajado, usa os números do Samurai reduzidos — vida 120, postura 110, guarda 0,4.

**Movimento:** anda reto a 1,4 m/s, sem passo lateral. Gira a 3 rad/s.

**Cadeias**

| Cadeia | Golpes | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| C3a «Golpe de Cima» | `vertical` | 30 (derruba) | 26 | M | 0,98/0,12/0,70 | ergue a arma; brilho branco |
| C3b «Varredura Baixa» | `vermelhaBaixa` | 32–34 (derruba) | — | V-B | 1,10/0,16/0,85 · 210–220° | vermelho; pular |
| C3c «Empurrão» | `empurrao` (novo) | 14 | QG | M | 0,50/0,12/0,50 | só se o herói defende há > 0,6 s |

**Fraqueza:** gira devagar (pelas costas), e a C3b se pula e pune.

**Clipes**
- Existentes: `swAttackV`, `blHeavy`, `blSpin`, `blKick`, `swWalk`.
- Exportar: `nvSpinLow` (C3b).
- Novo: `dgShoulderCharge` (o mesmo clipe novo de Daigo, para o C3c).

#### 2.4.4 C4 Emboscador (`arqueiro`, `shinobi`) — «Olho de Galho»

**Base:**
- `arqueiro`: vida 46 · postura 40 · flecha 15;
- `shinobi`: vida 52 · postura 45 · corrida 6,2 · kunai 7 ×2 · fumaça.

**Movimento**
- **Arqueiro:** 9–17 m, sem trocar de lugar (só Akane faz isso).
- **Shinobi:** no galho ou atrás de pedra; cai sobre quem passa e foge com a fumaça.

**Cadeias**

| Cadeia | Golpes | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| C4a «Tiro» | `flecha` / `kunai` ×2 | 15 / 7 · 7 | — | P | mira 0,95 / 0,40 | brilho na ponta; aviso na borda fora da tela (R1) |
| C4b «Queda do Galho» | `quedaGalho` (novo, só `shinobi`) | 14 | 12 | A | 0,55/0,10/0,60 | folhas caem e um galho range acima, 0,5 s antes |
| C4c «Faca de Perto» | `corte` → `chute` | 9–10 · 7 | 8 · 30 | M · M | 0,40/0,08/0,20 · 0,34/0,10/0,40 | — |

**Fraqueza:** frágeis de perto. O herói agachado no capim (H8) os assassina.

**Clipes**
- Existentes: `arShoot`, `arReady`, `arRun`, `nvSeal`, `nvDashCut`, `swAttackH`, `blKick`.
- Novo: `junBranchDrop` (o mesmo de Jun, para a C4b).

#### 2.4.5 Variação por clã (nunca Shirahane)

Cada candidato toma o arquétipo do seu modelo e soma a linha do seu clã. A cor do clã vai no cordão, no
forro e no brasão (`visual_rivais.json`, frente de arte).

| Clã | Tique visual (animação ou pose) | Ajuste de comportamento (dentro das faixas) |
|---|---|---|
| Shiose | joelhos dobrados, peso balançando | rodeia +0,3 m/s; recuo +0,1 |
| Yamabe | corpo baixo, arma apontada para o chão | prefere distância (+1 m no anel); arqueiro troca de lugar depois de 2 tiros |
| Somaya | arma no ombro, base larga | armadura +0,2 no bruto; não recua |
| Himuro | postura ereta, ponta na altura dos olhos | guarda +0,1; espera mais (recarga +0,3 s) |
| Kanaya | queixo erguido, um sininho na arma | anel +0,5 m; o sino denuncia o passo (som) |
| Hasunuma | agachado, sempre molhado | emboscada da água a < 4 m do rio (só os genéricos `shinobi`) |
| Tōmori | curvado, lanterna no cinto | à noite ou na névoa, aparece só a 8 m; guarda +0,1 |
| Iwafune | pés descalços, escudo baixo | o `soldado` tem escudo com guarda 0,5; não recua |
| Hibana | saltitante, fagulhas nos dedos | 1 bomba por candidato (14, raio 2,2), lançada no primeiro contato |
| Kuroha | encurvado, olhar para os lados | prefere atacar quem está caído ou preso na rede (peso ×2 no golpe se o herói está em `down` ou preso) |

Os tiques visuais são camadas de pose sobre o `swIdle`, o `spIdle` e o `arIdle` (ver a fila de animação,
`clanPose*`).

### 2.5 As 6 criaturas

Os números das quatro primeiras vêm de `cerebros_prova.gd` → `MONSTROS` e de `prova.gd` → `TUNING` (`lobo`,
`javali`, `urso`, `cobra`). A aranha e a centopeia são novas e têm números propostos aqui. Os clipes estão em
`assets/personagens/monstros/clipes.json`.
- **Os monstros não aparam nem defendem.**
- **Não usam R4.** O ritmo deles vem da regra de cada espécie.

#### 2.5.1 Lobo Cinzento (`mo.lobo`) — matilha de 3–5

**Base:** vida 48 · postura 40 · corrida 6,4 · andar 2,6 · recuo 0,35 · mordida 9 a 1,7 m, preparo 0,30 s.
TUNING: anel 3,6 m · gira 0,35 rad/s · intervalo 0,9–1,8 · recarga 1,6–3,0 · recuo 0,7 s a 0,8× a corrida.

**Movimento**
- **Um morde, os outros giram** (P14). Cada lobo tem uma vaga no anel de 3,6 m, e o anel gira devagar.
- **Aproximação:** pelo lado que a câmera não vê. O que vai morder sai do anel **pela diagonal das costas**
  e sempre aparece no quadro 0,3 s antes (P13: não atacar de fora da tela sem aviso; R1 cobre).
- **Esquiva:** salta para trás 1,5 m se o herói golpeia e ele está ocioso (recuo 0,35).

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| L1 «Mordida» | `mordida` | 9 | 8 | M | 0,30/0,08/0,24 + recuo de 0,7 s | rosnado curto; as orelhas deitam |
| L2 «Salto ao Pescoço» | `saltoLobo` (novo) | 12 (derruba) | 10 | A | 0,45/0,12/0,60 · de 3,5–5 m | **agacha e rosna** 0,45 s; abaixar faz o lobo passar por cima |
| L3 «Finta» | `fintaLobo` (novo) | — | — | — | avança 0,5 m e volta, 0,4 s | um lobo do anel finge enquanto outro morde; não acerta |
| ★L4 «Uivo do Alfa» (só o alfa, em matilha de 4–5) | `uivo` (novo) | — | — | — | 1,2 s parado | depois do uivo, por 4 s, o anel cai de 3,6 para 2,8 m e a recarga zera |

**Defesa:** nenhuma. **Aparar a mordida derruba o lobo** (`loFall`, 1,6 s), e ele vira alvo do `FD` ou de um
corte livre.

**Fraqueza**
- **Matar o alfa primeiro:** é maior e tem uma cicatriz. Sem ele, os outros fogem abaixo de 2 na
  matilha.
- **Fogo:** os lobos não entram a < 3 m de capim em chamas nem do óleo da lanterna de Ren.
- **Abaixar o salto (L2):** o lobo passa por cima e cai de costas para o herói por 0,6 s.

**Clipes**
- Existentes: `loIdle`, `loWalk`, `loRun`, `loStrafeL`, `loStrafeR`, `loBite` (L1), `loRetreat`, `loHit`, `loFall`,
  `loDeath`.
- Novos: `loCrouchGrowl` (clipe novo, preparo da L2), `loLeap` (clipe novo, L2), `loFeint` (clipe novo, L3),
  `loHowl` (clipe novo, ★L4).

#### 2.5.2 Javali de Musgo (`mo.javali`) — mini-chefe da investida

**Base:** vida 260 · postura 320 · corrida 5,0 · armadura 1 · chifrada 18 a 2,0 m (preparo 0,5).
TUNING: aviso 0,9 · trava a direção 0,25 s antes · 12 m/s · até 18 m · a 5–16 m · recarga 3,5–5,5 · dano
da investida 30 · atordoa 2,6 s ao bater · postura +35% ao bater.

**Movimento**
- Mantém **5–16 m** para investir e anda de lado a 2,0 m/s, raspando o chão.
- A menos de 2,4 m, usa a chifrada.
- **Não flanqueia:** sempre de frente, em linha.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| ★V1 «Investida de Musgo» | investida (cérebro) | 30 (derruba) | — | V-A | 0,90 de aviso (a direção trava aos 0,65) + corrida a 12 m/s | **raspa o chão duas vezes** e bufa; poeira; a cabeça baixa |
| V2 «Chifrada» | `chifrada` | 18 (derruba) | 15 | M | 0,50/0,10/0,40 · 2,0 m / 90° | sacode a cabeça para trás |
| V3 «Giro de Presa» | `giroPresa` (novo) | 14 | 12 | **B** | 0,45/0,15/0,50 · 360° · 2,2 m | só se o herói está atrás dele; âmbar |
| V4 «Derrapar e Voltar» | — | — | — | — | se erra a V1 sem bater em nada: derrapa 2 m e gira 180° em 0,8 s | é a abertura |

**Defesa:** armadura 1 e postura 320 (a mais alta da missão). Golpes leves quase não enchem a postura.

**Fraqueza**
- **Árvore:** esquivar a V1 **na frente de uma árvore ou pedra.** Ele bate, fica atordoado 2,6 s e ganha 35%
  da postura. É a lição do mini-chefe: usar o cenário.
- **A V4 derrapando:** 0,8 s pelas costas.
- **Esquivar tarde:** a direção trava 0,25 s antes da corrida, então esquivar de lado no último instante
  funciona. Esquivar cedo, ele corrige.

**Assinatura visual:** musgo e cascas no dorso, presas amareladas. Ao raspar o chão, a terra voa para trás.

**Clipes**
- Existentes: `jvIdle`, `jvWalk`, `jvChargePrep` (aviso da V1), `jvCharge`, `jvCrash`, `jvStun`, `jvHit`, `jvDeath`.
- Novos: `jvTusk` (clipe novo, V2; o golpe `chifrada` ainda não tem clipe), `jvTuskSpin` (clipe novo, V3),
  `jvSkidTurn` (clipe novo, V4).

#### 2.5.3 Urso de Cicatriz (`mo.urso`) — mini-chefe

**Base:** vida 380 · postura 260 · corrida 4,6 · andar 1,8 · armadura 1.
- pata 26 a 2,6 m, preparo 0,62, derruba;
- **pata dupla vermelha** 32 a 2,8 m, preparo 0,95, derruba.

TUNING do rugido: raio 4,5 m · impacto aos 0,7 s · dura 1,4 s · atordoa 1,2 s · recarga 6–9 s.

**Movimento**
- Anda a 1,8 m/s e corre a 4,6 m/s.
- **Gira devagar:** 1,6 rad/s, o mais lento da missão.
- Distância de 2,5–3 m. Se o herói fica longe (> 6 m), investe de quatro patas.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| U1 «Pata» | `pata` | 26 (derruba) | 22 | M | 0,62/0,12/0,41 · 2,6 m / 120° | o ombro recua; brilho branco nas garras |
| ★U2 «Duas Patas» | `pataDupla` | 32 (derruba) | — | V-A | 0,95/0,15/0,40 · 2,8 m / 150° | **fica em pé** e as garras ficam vermelhas |
| U3 «Rugido» | rugido (cérebro) | 0 · atordoa 1,2 s | — | área de 4,5 m | 0,70 de preparo | fica em pé e enche o peito; **pular no impacto evita** (`p.y < 0,5` no cérebro) |
| U4 «Avalanche» | `investidaUrso` (novo) | 22 (derruba) | — | M | 0,60 de preparo + corrida de 6–12 m a 8 m/s | baixa a cabeça e bufa; o chão treme (tremor leve) |
| U5 «Abraço» (vida < 50%) | `abracoUrso` (novo) | 30 | — | V-G | 0,80/0,20/0,90 · 1,6 m | abre os braços em pé; esquivar para longe |

- Nenhuma cadeia passa de 32 por golpe. U1 → U2 seguidas somam 58 (E8: é o mini-chefe, e o U2 é vermelho
  e avisado).

**Defesa:** armadura 1. Não interrompe com golpe leve.

**Fraqueza**
- **Barriga exposta:** depois de U2, U3 e U5 (em pé), ele desce em 1,0 s. Golpes na frente dele nesse
  tempo dão **postura ×1,5** (E5).
- **Gira devagar:** a 1,6 rad/s, a volta pelo lado leva ≈1 s, e ali a U1 não alcança.
- **Pular o rugido:** é o único inimigo em que o pulo é defesa, e se aprende aqui.
- Um `embate` do labirinto pode pôr o urso contra candidatos antes de Haruki chegar: o jogador vê a U1 de longe antes de lutar.

**Assinatura visual:** a cicatriz de garra no ombro e no olho esquerdos; o lado cego é o esquerdo (gira para
a direita mais rápido: +0,4 rad/s).

**Clipes**
- Existentes: `urIdle`, `urWalk`, `urRun`, `urSwipe` (U1), `urRoar` (U3), `urHit`, `urDeath`.
- Novos: `urRear` (clipe novo, ficar em pé e descer), `urDoubleSwipe` (clipe novo, ★U2; o golpe `pataDupla`
  ainda não tem clipe), `urCharge` (clipe novo, U4), `urGrab` (clipe novo, U5), `urStagger` (clipe novo,
  atordoado e quebrado).

#### 2.5.4 Víbora do Capim (`mo.cobra`) — escondida no capim alto

**Base:** vida 22 · postura 20 · recuo 0,5 · bote 6 a 1,5 m, preparo 0,22, **baixo**, veneno (6 s × 2,5/s =
15) · raio de encontro 4 m.

**Movimento**
- Dormente e oculta (`hidden`) no capim.
- Acordada, ataca sozinha e rasteja a 1,4 m/s de volta para o capim.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| ★B1 «Bote» | `bote` | 6 + veneno 15 | — | **B** | 0,22/0,06/0,30 | **o aviso vem antes do preparo:** ao acordar (herói a < 4 m), ela chocalha e sibila por 0,6 s e o capim mexe |
| B2 «Segundo Bote» | `bote` | 6 + veneno | — | B | 0,60 depois do primeiro, se ele errou | sibilo curto |
| B3 «Some no Capim» | — | — | — | — | rasteja 2 m e volta a ficar oculta por 3 s | — |

**Fraqueza**
- **Andar devagar** no capim (percepção pelas costas de 1,1 m, `adversarios.md` §2.6) não a acorda.
- **Qualquer golpe a mata.** Pular o bote e cortar.
- A água ou o remédio cortam o veneno (`prova.gd`).

**Clipes**
- Existentes: `cbHidden`, `cbStrike`, `cbSlither`, `cbDeath`.
- Novos: `cbRattle` (clipe novo, enrolar, erguer a cabeça e sibilar), `cbRecoil` (clipe novo, recuo depois do
  bote).

#### 2.5.5 Aranha da Névoa (`cr.aranha`, nova) — desce das copas

Criatura nova (BRIEF v2 §4). Fica em ninhos de 1–3 nas copas sobre trilhas estreitas e becos do labirinto.
Os números são propostos dentro das faixas dos comuns de `adversarios.md` (vida entre o Bandido e o Ashigaru).

**Base (proposta):** vida 70 · postura 50 · corrida 5,2 no chão · andar 2,0 · recuo 0,4 · armadura 0 ·
raio 0,6 · cérebro novo `aranha`.

**Movimento**
- **Desce pelo fio** das copas (6–10 m de altura) até 1,5 m do chão em 0,8 s e fica **pendurada**, girando
  devagar para mirar.
- **No chão:** corre a 5,2 m/s em arco, de lado. Mantém 4–7 m para atirar a teia.
- **Flanqueio:** desce **atrás** do herói ou na frente de quem está lutando com outro.
- **Esquiva:** salto lateral de 2 m. Abaixo de 40% da vida, **sobe pelo fio** (2 s) e desce de novo em outro
  ponto 4–8 s depois.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| ★A1 «Fio que Desce» | `queda` (novo) | 10 | 9 | A | aviso de 0,6 s + 0,8 de descida; golpe no fim da descida: 0,40/0,10/0,50 | folhas caem, o fio brilha contra a luz e um estalido seco se repete |
| A2 «Teia» | `teia` (novo) | 0 · **prende 1,5 s** | — | P | 0,70 de preparo (o abdômen ergue e pulsa) · 9 m/s · alcance 10 m | brilho branco-perolado na ponta do abdômen nos últimos 0,3 s |
| A3 «Patas Cruzadas» | `patas` → `patas` (novo) | 8 · 8 | 7 · 7 | M · M | 0,40/0,08/0,18 · 0,24/0,08/0,40 | as duas patas da frente sobem |
| A4 «Presa na Teia» | `mordidaAranha` (novo) | 12 + veneno (4 s × 2) | — | M | 0,45/0,10/0,45 | **só no herói preso na teia**: ela corre até ele |

**Defesa:** não defende. Desvia (0,4).

**Fraqueza**
- **Pendurada, não esquiva:** cortar o fio (qualquer golpe a ≤ 2,6 m, ou subir num tronco e pular) faz a
  aranha cair **de costas** por 1,6 s (`down`). É o alvo da finalização.
- **A teia se esquiva de lado** (a mira trava 0,2 s antes). Preso, o herói usa a H14 para se soltar mais
  cedo (−0,3 s por toque, no mínimo 0,8 s).
- **Fogo** (capim em chamas, bomba de Hotaru) queima a teia e o fio: a aranha cai.

**Assinatura visual:** corpo cinza-névoa com pelos claros, oito olhos vermelho-escuros, patas longas e finas.
Fica parada pendurada e se mexe aos trancos.

**Clipes** (esqueleto novo em `monstros.js`, prefixo `an`)
- Novos: `anIdle`, `anWalk`, `anRun` (clipes novos), `anDrop` (clipe novo, descer no fio), `anHang` (clipe novo, laço
  pendurada), `anClimbUp` (clipe novo, subir), `anWebShot` (clipe novo, A2), `anLegCombo` (clipe novo, A3), `anBite`
  (clipe novo, A4), `anHit`, `anFallBack` (clipe novo, cair de costas), `anExecuted`, `anDeath` (clipes novos).

**Fonte do conceito:** a aranha-chefe de Nioh 2 sobe nas árvores e nas paredes, salta de longe com aviso
legível e tem o fogo como fraqueza ([SegmentNext](https://segmentnext.com/nioh-2-tsuchigumo-boss),
[Fextralife: Spider](https://nioh2.wiki.fextralife.com/Spider)). Levamos o "ataca do alto, com aviso de
longe, fraca ao fogo". Nenhum golpe nem visual é copiado.

---

#### 2.5.6 Centopeia Gigante (`cr.centopeia`, nova) — chefe da missão, perto do Portão do Fim

Criatura nova (BRIEF v2 §4): guardiã da clareira do Portão do Fim, com segmentos e investida em curva. É o
**chefe da missão**. Os números ficam no teto dos mini-chefes de `chefes.md` (Comandante Kurogane: 620 de vida
e 280 de postura), porque Haruki só tem a espada.

**Base (proposta):** vida 600 · postura 300 · corrida 9 (investida) · andar 2,4 · armadura 1 · `poise` ·
`finisherDmg 0,15` · **12 segmentos** de 0,9 m (≈11 m de corpo) · arena de raio 16 m com ≥ 4 árvores grossas e
2 rochedos · cérebro novo `centopeia`.
- **Fase 2** a 50% da vida: as patas da frente caem, os golpes ficam ×0,9 e a K6 é liberada.

**Movimento**
- **O corpo segue a cabeça** (cada segmento segue o anterior a 0,9 m). O corpo **bloqueia a passagem** e
  empurra o herói, mas não dá dano.
- **Rodeia** a arena por fora, a 2,4 m/s, a 8–12 m do herói, com a cabeça sempre virada para ele.
- **Distância de ataque:** a cabeça entra a 3–4 m e volta.
- **Não esquiva.** Gira a cabeça rápido (4 rad/s), mas o corpo leva 1,2 s para mudar o sentido.

**Cadeias**

| Cadeia | Golpes (id) | Dano | Postura | Altura | Tempos | Aviso |
|---|---|---|---|---|---|---|
| K1 «Pinça» | `pinca` (novo) | 20 | 17 | M | 0,55/0,12/0,45 · 3,2 m / 70° | as mandíbulas abrem com um estalo |
| K2 «Pinça Dupla» | `pinca` → `pinca` | 20 · 22 | 17 · 19 | M · A | 0,55/0,12/0,20 · 0,35/0,12/0,60 | no 2.º a cabeça sobe: abaixar serve |
| ★K3 «Curva da Serpente» | `investidaCurva` (novo) | 30 (derruba) | — | V-A | 0,90 de aviso + corrida de 2,5 s a 9 m/s num **arco de raio 6–9 m** | ergue a cabeça, as patas batem em ritmo crescente e **a cabeça inclina para o lado da curva** |
| K4 «Cauda que Varre» | `chicoteCauda` (novo) | 18 | — | **B** | 0,50/0,15/0,50 · 4 m / 180° atrás da cauda | só se o herói está perto da cauda; o ferrão brilha âmbar |
| K5 «Torre que Cai» | `torre` (novo) | 32 (derruba; área de 3 m) | — | V-A | 1,00/0,12/**1,00** | ergue 5 segmentos no ar (sombra no chão); a cabeça fica vermelha |
| K6 «Abraço de Anéis» (fase 2) | `enrolar` (novo) | 26 | — | V-G | o corpo fecha um anel de 5 m em volta do herói em **1,6 s**, depois aperta: 0,30/0,20/0,80 | o anel começa a fechar com estalidos; sair pulando por cima de um segmento (1,0 m de altura) ou correndo pela abertura |
| K7 «Cuspe» | `cuspe` (novo) | 10 + veneno (6 s × 2,5) | — | P | 0,60 de mira · 12 m/s · 14 m | a cabeça recua e o pescoço incha |

- Nenhum golpe passa de 32. K2 completa = 42 de dano (E8).

**Defesa**
- Armadura 1 e `poise`: golpes leves não a interrompem.
- **A carapaça da cabeça** reduz a postura recebida a ×0,5 (como o escudo).
- **As juntas** entre segmentos (brilho amarelado leve) recebem postura ×1,0. Os golpes **na cabeça caída**
  recebem ×1,5.

**Fraqueza que o jogador aprende**
- **Árvore e rochedo:** esquivar a ★K3 perto de uma árvore grossa faz a cabeça bater: **atordoada 2,0 s**,
  +30% da postura (a lição do javali volta aqui). Ela segue a curva anunciada pela inclinação da cabeça, então o
  jogador escolhe a árvore.
- **Depois da K5, a cabeça fica no chão por 1,0 s:** bater na cabeça vale postura ×1,5.
- **Quebrada:** ela **vira de barriga para cima** por 2,0 s, e a finalização da criatura (§2.6.1 S3) tira 15% da
  vida (90). São necessárias ≈3 quebras, e o resto em cortes.
- **K6:** pular o segmento (pulo comum, 1,08 m) no último 0,5 s. Quem sai do anel fica com a cauda dela à
  frente e pode bater nas juntas por 1,2 s.

**Assinatura visual:** carapaça negra-esverdeada com musgo e raízes presas, patas cor de ferrugem e antenas
longas que **apontam para o herói** (aviso constante). O chão treme leve enquanto ela anda (tremor baixo de
câmera, como o gigante andando de `sensacao-combate.md` §2.1).

**Clipes** (esqueleto novo em cadeia de segmentos; o corpo segue a cabeça por procedimento; prefixo `cp`)
- Novos: `cpIdle`, `cpCrawl` (clipes novos), `cpRear` (clipe novo, erguer), `cpBite` (clipe novo, K1 e K2),
  `cpChargeCurve` (clipe novo, K3), `cpTailWhip` (clipe novo, K4), `cpSlam` (clipe novo, K5), `cpCoil` (clipe novo,
  K6), `cpSpit` (clipe novo, K7), `cpStunTree` (clipe novo, atordoada), `cpFlip` (clipe novo, de barriga para cima),
  `cpExecuted` (clipe novo, alvo da finalização), `cpDeath` (clipe novo).

**Fonte do conceito:** desenho próprio. Usa os princípios P2 (vermelho com tipo), P13 (chefe que exige
uma mecânica, aqui o cenário) e a lição do javali. Não achei fonte escrita sobre a centopeia-chefe de Nioh 1;
nada dela é usado.

### 2.6 Haruki: uma longa sequência de lutas, e o que mais falta

A Missão 1 tem **15–20 min de combate quase sem pausa**, num labirinto onde um encontro emenda no outro. O
que faz isso ser bom não é mais um golpe. É poder:
- **lidar com grupos;**
- **passar de um alvo a outro sem parar;**
- **fechar cada luta com uma finalização que também funcione nas criaturas.**

As referências fazem assim:
- a corrida e a câmera que trocam de alvo (vídeo `72dc0b03`, R8);
- o ritmo de abates em cadeia de Shinobi (P18);
- o medo que se espalha depois de uma execução;
- a finalização própria de cada tipo de inimigo (P1, P11, P23).

#### 2.6.1 O que deixa a sequência de lutas boa (prioridade máxima)

| # | Item | Por que (referência) | Proposta (números) | Clipes |
|---|---|---|---|---|
| **S1** | **Ímã direcional no grupo** | P13: grupo perto e grupo longe; no toque, mirar à mão é lento | O 1.º golpe de cada cadeia vai para o inimigo **na direção do analógico** (até 60° e 6,5 m). Sem analógico, vai para o mais perto que está atacando ou em preparo. A trava dura (R1) continua mandando. Fórmula E9 | nenhum |
| **S2** | **Corrente de abates** | R8; P18 (Shinobi: fechar distância rápido entre abates) | Depois de matar ou finalizar, □ ou △ em até **0,5 s** sai como investida até o próximo inimigo a **3–7 m** (fecha 4 m em 0,30 s). A recuperação da finalização é cancelada a partir de `kill + 0,25 s` se houver outro inimigo a < 7 m. Fórmula E10 | `nvDashCut` (exportar para o `heroi`) |
| **S3** | **Finalização própria para cada criatura** | P1, P11, P23 (God of War: execução mais longa para o inimigo mais raro); hoje o `FF` de espada num lobo não faz sentido | □ perto de uma criatura quebrada ou caída (`down`), com as mesmas regras do Fim do Duelo (invulnerável, +10% de vida, medo a 4,5 m). Duração **proporcional à raridade**: <br>• **lobo:** agarra pelo pescoço e crava no chão (0,7 s); <br>• **aranha de costas:** corte ao meio (0,6 s); <br>• **javali atordoado:** lâmina atrás da orelha (0,9 s); <br>• **urso quebrado em pé:** corte na garganta por baixo (1,1 s); <br>• **centopeia de barriga para cima:** corta duas juntas e tira 15% da vida (1,2 s); <br>• **víbora:** não precisa, um golpe mata | `hrFinWolf`, `hrFinSpider`, `hrFinBoar`, `hrFinBear`, `hrFinCentipede` (clipes novos) + o alvo: `loExecuted`, `anExecuted`, `jvExecuted`, `urExecuted`, `cpExecuted` (clipes novos) |
| **S4** | **Medo que abre o grupo** | Fim do Duelo hoje: medo a 4,5 m por 1,4–2,0 s (`combate.md` §2.7) | O medo muda por **tipo**: os candidatos recuam como hoje; a matilha **foge** se o alfa é finalizado; as aranhas sobem pelo fio. Os rivais nomeados não sentem medo | nenhum |
| **S5** | **Chute que separa** | R3: arremesso de 2,6 m e inimigo no chão | O chute (`K` ou `KG`, §2.7) num inimigo em `stagger` ou `parried` o arremessa 2,6 m. Num lobo, sempre. O alvo caído derruba quem estiver no caminho (raio 0,6 m) | `gnDown` (existe; exportar para os visuais comuns) |
| **S6** | **Abrir a luta com vantagem** | P1, P19 (Tenchu: a morte silenciosa muda com o ângulo) | Assassinato (já existe) com variante por ângulo (§2.7 N13) + **queda do alto**: pular de um barranco ou tronco sobre um inimigo desatento a ≤ 1,6 m = morte (comum) ou quebra (rival e mini-chefe). É a `FA` de `golpes-combos.md` §2.4, como movimento da Base | `blPlunge` + `hrPlungeStab` (clipe novo) |
| **S7** | **Transição sem "estalo" e lâmina na bainha** | §2.2 de `sensacao-combate.md`: a parada desliza; P20 (postura embainhada) | O fim da luta volta à corrida em ≤ 0,3 s, sem 1 s de pose de guarda. Sem inimigo a < 12 m por 3 s, Haruki **embainha** (`hrSheathRun`, sem parar de correr). O próximo encontro abre com o **Saque da Bainha** (§2.7 N1) | `hrSheathRun` (clipe novo), `swDraw` (descartado) |
| **S8** | **Ler o grupo sem olhar** | R1, R9 | O aviso fora da tela (R1) vale também para os mordedores da matilha e para a aranha descendo. Câmera alta com 3+ inimigos (R9) | nenhum (HUD e câmera) |

**Ritmo de um encontro típico** (alvo de desenho para a frente do labirinto e para a IA):
1. abertura com vantagem (S6 ou Saque da Bainha), ou o aviso do inimigo;
2. 20–40 s de luta;
3. a última finalização (S3), com a corrente de abates (S2) se ainda houver alguém;
4. 10–25 s de corrida pelo labirinto, com a lâmina embainhada (S7) e o HUD sumindo (R2);
5. o próximo encontro.

Nunca dois mini-chefes sem uma Pedra de Descanso entre eles.

#### 2.6.2 O que mais falta comparado às referências (em ordem de prioridade)

O que ele já tem (`combate.md`, `golpes-combos.md`):
- corte, forte, chute, investida, esquiva com i-frames, abaixar, aparo e defesa;
- pulo, escalada de borda, Queda do Falcão e Fim do Duelo.

O que falta é dito pelas fichas acima: as respostas que elas pedem e a travessia da floresta.

| # | Lacuna | Por que (referência) | Proposta (números) | Clipes |
|---|---|---|---|---|
| **H1** | **Resposta à estocada vermelha** (V-E): hoje o vermelho só se esquiva | P2, P4: cada tipo de perigo tem a sua resposta, e acertar a resposta vale postura | «Pisada na Haste» (`PH`): **esquiva para a frente** na direção do atacante, até 0,20 s antes do impacto de uma V-E. O herói pisa na arma: o atacante leva **+50 de postura** e fica `parried` 0,95 s. Errar o tempo = esquiva comum (não pune). Contra Reiko R3, Tetsu T3, C1c e C2c. Movimento da Base (Arsenal N8) | `hrHasteStomp` (clipe novo) |
| **H2** | **Resposta ao baixo** (B e V-B): o pulo existe, mas não dá nada | P2: pular a varredura e chutar do alto dá postura | «Pouso do Cabrito» (`PC`): pular por cima de um golpe B ou V-B (os pés acima de 0,5 m no impacto) e apertar □ no ar = chute para baixo: 8 de dano e **+40 de postura**. Contra Daigo D3, Tetsu T2, Sango S2, Ren N3, C2b, C3b, javali V3 e cobra | `hrJumpKick` (clipe novo) |
| **H3** | **Cancelar a recuperação em esquiva** | P8, P13: o herói das referências sai do golpe para a esquiva; sem isso, os vermelhos rápidos punem demais no toque | Depois do impacto (`hit + 0,10 s`), a esquiva cancela a recuperação de qualquer golpe leve. Nos pesados, só depois de `hit + 0,20`. Custa +4 de fôlego além da esquiva. Nunca antes do impacto. **Conferir na sim** se o `cancel` atual já cobre a esquiva (J, paridade) | nenhum (a esquiva já tem clipes) |
| **H4** | **Passo lateral de verdade com a trava** | `sensacao-combate.md` P3 #18: os pés deslizam a 3,6× | Exportar para o `heroi` `swStrafeL`, `swStrafeR` e `swGuard`. O teto de ritmo dos clipes de andar fica em 1,6× (E6) | exportar `swStrafeL`, `swStrafeR`, `swGuard` (de `bandido`) |
| **H5** | **Arranque, parada com o pé plantado e pivô de 180°** | §2.2 de `sensacao-combate.md`: 0→corrida em ≈0,29 s; giro de 180° em ≈0,21 s | Parada: clipe de 0,24 s. Pivô: clipe de 0,25 s quando o giro pedido passa de 2,4 rad com `speed > 3` | `hrStartRun`, `hrStopPlant`, `hrPivot180` (clipes novos) |
| **H6** | **Levantar rápido** do chão | Lobos, urso, Daigo e Gorou derrubam. Hoje `klDown` (1,9 s) + `klRise` (2,2 s) = **4,1 s** no chão, e a matilha pune | Esquiva tocada nos primeiros 0,6 s da queda = rolamento e de pé em **0,55 s**, com i-frames de 0,3 s. Sem tocar: levantar normal, encurtado para 1,4 s no total | `hrTechRoll` (clipe novo) |
| **H7** | **Esquiva para a frente que não pareça corrida** | P3 #20 de `sensacao-combate.md` | Usar `nvDash` (exportar) na esquiva para a frente, com pós-imagem. É também a base visual da H1 | exportar `nvDash` (de `bandido`) |
| **H8** | **Andar agachado no capim e na névoa** | Furtividade contra Akane, a cobra e os emboscadores (P1: assassinato) | Segurar a esquiva sem direção por 0,4 s fora da luta = agachar. Anda a 1,4 m/s e a percepção pelas costas fica em 1,1 m (a regra de "devagar"). Sai com qualquer golpe ou corrida | `crouch` (descartado) + `hrCrouchWalk` (clipe novo) |
| **H9** | **Rebater projétil** (bomba de Hotaru, kunai) | P6: o desvio devolve o projétil | Aparo perfeito numa bomba no ar: ela volta e explode a 3 m na direção de quem jogou. Numa flecha: ela parte (já dá foco, `adversarios.md` §2.6). Proposta P3 da missão | exportar `gnDeflect` (de `general`) |
| **H10** | **Travessia: troncos na água funda** | BRIEF §5 | Pular de tronco em tronco (pulo existente). No tronco que balança, o corpo inclina ±8° (aditivo) | `hrBalance` (clipe novo, camada de equilíbrio) |
| **H11** | **Travessia: barranco** (muro baixo) | BRIEF §3 | Bordas de 0,35–1,75 m usam `blVault` (já existe). De 1,75–2,6 m: escalada em 2 tempos | `klClimb` (descartado) |
| **H12** | **Travessia: descer o barranco escorregando** | Fluxo da floresta | Rampa de > 30°: escorrega a 4 m/s, e dá para golpear no fim (sai o `JF` se aprendido, ou `L1`) | `hrSlideSlope` (clipe novo) |
| **H13** | **Água rasa e lamaçal** | BRIEF §5 (lamaçal a 50%, sem esquiva) | Na água acima do joelho, anda a 70% com respingos. No lamaçal, 50%, e a esquiva vira um passo curto de 1,2 m | `hrWade` (clipe novo, andar com perna alta) |
| **H14** | **Preso na rede** | BRIEF §5 (rede) | Tocar □ ou a esquiva rápido corta a rede mais cedo: −0,3 s por toque, até 0,8 s no mínimo. Sem texto: a rede treme a cada toque | `hrNetStruggle` (clipe novo) |
| **H15** | **Pegando fogo** | Hotaru, o capim e a N4 de Ren | Em chamas: a esquiva vira rolamento no chão e apaga o fogo | `hrFireRoll` (clipe novo; provisório `klDodgeB`) |
| **H16** | **Atordoado** (rugido do urso, pó de Mizuchi) | U3, Z4 | Estado de 1,2 s com a cabeça balançando | `swStunned` ou `klStun` (descartados) |
| **H17** | **Reações direcionais** (golpe pela frente, pelas costas e pelos lados) | Leitura de quem bateu (P13) | 4 variantes de `klHit` escolhidas pelo ângulo do golpe | `hrHitB`, `hrHitL`, `hrHitR` (clipes novos) |

**Gate de técnica:** a v2 não tem NPC nem lição antes da missão, e Haruki entra sem técnicas. Por isso
S1–S8 e H1–H17 são **movimento da Base** (sem `sabe()`). O que entra e o que fica fora está no Arsenal (§2.7).

### 2.7 Arsenal de Haruki (proposta completa de golpes para a Missão 1)

**Para quem implementa (sim e IA):** esta é a lista fechada do que Haruki faz na Missão 1, com espada.
- **Entradas do toque** (`game/toque.gd`):
  - □ Ataque, △ Forte, ○ Defesa (aparo no tempo certo), ✕ Pulo;
  - L1 Esquiva, R1 Mira (trava);
  - mais o analógico.
- **Não há botão de chute no toque.** Por isso o chute avulso vira "○ segurado + □" (N3). Segurar um
  botão e apertar outro **não** é apertar dois no mesmo quadro: vale a regra do toque.
- **Notação:** "□□" = □ dentro da janela `cancel` do golpe anterior. "○+□" = □ com ○ já segurado.
  Tempos em s, no formato **preparo / ativo / recuperação** (`recuperação = dur − hit − ativo`, `combate.md`
  F5). O ativo da cena é de 3 q (0,05 s) quando não está dito.
- **Prioridade:** P1 = entra no primeiro corte jogável da M1; P2 = a seguir; P3 = acabamento.

**Gate (decisão a tomar pela sessão principal):** a BRIEF v2 diz "sem técnicas". Mas `L2`, `L3`, `L4`, `K1`,
`H2`, `R` e `C` estão atrás da técnica `basico` (`golpes-combos.md` §2.1). Sem ela, Haruki teria só □, △, o
chute e o Fim do Duelo durante 15–20 minutos, que é o erro de Trek to Yomi (P7).
- **Recomendação:** Haruki começa a M1 **já sabendo `basico`** (Fundamentos, aprendido antes do exame, sem
  cena).
- Ficam fora: `redemoinho` (carga de `HC`), `raiz` (`U`, `T`), `falcao` (golpes de salto), `clarao`, e as
  finalizações por direção (`FC`, `FL`, `FN`).
- Os golpes novos desta seção são **Base** (sem `sabe()`), exceto os marcados "(técnica)".

#### 2.7.1 O que já existe e entra na Base da M1

| Golpe | Entrada | Preparo / ativo / recuperação | Cancela | Dano | Postura | Alcance · arco | Clipe | Como se segura a espada | Prior. |
|---|---|---|---|---|---|---|---|---|---|
| `L1` Corte | □ | 0,15 / 0,05 / 0,22 | 0,25 | 12 | 9 | 2,35 m · 120° | `klAtk1` | uma mão, corte diagonal | P1 |
| `K1` Pisão | □□ | 0,18 / 0,05 / 0,27 | 0,30 | 6 | 30 (QG) | 2,1 · 100° | `blKick` | chute no meio da cadeia | P1 |
| `L3` Revés | □□□ (e △□) | 0,16 / 0,05 / 0,25 | 0,28 | 14 | 11 | 2,4 · 140° | `blCutL3` | revés de uma mão | P1 |
| `L4` Golpe Final | □□□□ | 0,32 / 0,07 / 0,41 | 0,56 | 26 | 24 | 2,7 · 170° | `klAtk3` | duas mãos, horizontal largo | P1 |
| `H` Forte | △ | 0,40 / 0,07 / 0,37 | 0,60 | 30 | 34 (QG) | 2,8 · 160° | `blHeavy` | **duas mãos**, de cima | P1 |
| `H2` Corte Duplo | □△ | 0,30 / 0,07 / 0,39 | 0,52 | 28 | 30 (QG) | 2,8 · 160° | `blHeavy` | duas mãos | P1 |
| `R` Investida | correndo + □ | 0,22 / 0,05 / 0,39 | 0,44 | 22 | 28 (QG) | 2,6 · 80° (avanço 2,6 m) | `klDashHit` | estocada em corrida | P1 |
| `C` Contra-Relâmpago | □ depois de aparo ou esquiva perfeita | 0,13 / 0,05 / 0,32 | 0,30 | 26 | 40 (QG) | 2,7 · 150° | `klDashHit` | contra-corte de guarda | P1 |
| `FF` Fim do Duelo | □ a ≤ 2,8 m de um quebrado | golpe mortal aos 0,48; dura 1,0 | — | mata | — | 1,15 m | `blFinisher` / `blExecuted` | duas mãos | P1 |
| assassinato | □ pelas costas num dormente | — | — | 9999 | — | — | `blPierce` | estocada | P1 |

#### 2.7.2 Golpes novos

Cada linha traz a fonte (jogo e link, ou a análise de §2.1) e **por que melhora o NOSSO jogo**. Os nomes
são todos próprios.

| # | Nome (id) | Entrada no toque | Preparo / ativo / recuperação | Cancela | Dano | Postura | Alcance · arco · efeito | Manejo da espada | Clipe | Prior. | Fonte → por que melhora o nosso jogo |
|---|---|---|---|---|---|---|---|---|---|---|---|
| N1 | **Saque da Bainha** (`SB`), iai de abertura | □ com a espada **embainhada** (S7: sem inimigo a < 12 m por 3 s) | **0,12** / 0,05 / 0,30 | 0,28 | 20 | 24 | 2,6 m · 150°; avanço 1,4 m | saque da bainha num corte horizontal só | `swDraw` (descartado, como base) + `hrIaiDraw` (clipe novo) | **P1** | Way of the Samurai 2 (postura embainhada; P20) e Onimusha 2 (contra-corte de saque; P16) → a M1 tem ≈40 encontros: **cada um abre com um golpe rápido e legível**, e a bainha entre as lutas vira ritmo (correr, embainhar, sacar), sem texto |
| N2 | **Saque Contido** (`SC`) | □ **segurado** ≥ 0,3 s com a espada embainhada (anda a 1,0 m/s, mão no cabo); soltar | ao soltar: 0,08 / 0,05 / 0,45 | — | comum ou criatura comum: **morre** · rival e mini-chefe: 24 | +60 em rival e mini-chefe | 2,8 m · 120°; vale só se, ao soltar, um inimigo em preparo tem o impacto a ≤ **0,20 s**; senão sai o `SB` comum; segura no máximo 3 s | mão no cabo, corpo baixo, polegar soltando a trava da bainha | `hrIaiHold` (clipe novo, laço) + `hrIaiRelease` (clipe novo) | P2 | Impasse de Ghost of Tsushima (esperar o golpe e soltar; P24) e Onimusha 2 (janela estrita, mantida de propósito no remaster; P16) → **o 1.º golpe de cada duelo com rival vira um momento de filme**, sem a técnica do Clarão; um botão só e segurar, então dá para jogar no toque |
| N3 | **Chute de Guarda** (`KG`) | ○ segurado + □ | 0,20 / 0,05 / 0,27 | 0,36 | 4 | 30 (QG) | 2,0 m · 90°; empurra 2,4 m; em `stagger` ou `parried`: **arremessa 2,6 m** e o alvo fica `down` 1,4 s (S5) | a espada fica em guarda, e o pé da frente empurra | `blKick` | **P1** | For Honor (quebra de guarda como pilar; P10), Onimusha (o chute abre a guarda, vídeo `deaa61b1`) → no toque **não existe botão de chute**; Gorou, Reiko, os escudos e o urso de pé pedem o chute (fraquezas das fichas) |
| N4 | **Pé e Lâmina** (`PL`) | □ até 0,35 s depois de um chute que acertou (`K1` ou `KG`) | **0,12** / 0,05 / 0,25 | 0,26 | 15 (12 × 1,25) | 14 | 2,4 m · 120° | corte rápido de uma mão com o corpo ainda girando do chute | `klAtk2` | P2 | Ninja Gaiden Black e Sifu (chutes misturados no combo; P11, P17) → o chute passa a **abrir e emendar**, e a cadeia "chute, corte, corte" fica mais rápida que "corte, corte, corte". Recompensa variar (lição de Trek to Yomi, P7) |
| N5 | **Resposta da Guarda** (`RG`) | □ até 0,30 s depois de **defender 2 golpes seguidos** (≤ 1,2 s entre eles) | **0,10** / 0,05 / 0,30 | 0,30 | 6 | 26 | 1,8 m · 90°; o alvo fica `parried` 0,6 s | golpe com o **punho da espada** (pomo) no peito, a lâmina para cima | `klBlockHit` + `hrHiltShove` (clipe novo) | P2 | Way of the Samurai (defender é tão rico quanto atacar; P20) e o contra depois da guarda de Devil May Cry 3 (P21) → contra Daigo, Gorou e o urso, **defender deixa de ser tempo morto** e vira a entrada do contra, sem precisar do aparo perfeito |
| N6 | **Corte de Passagem** (`CP`) | em **disparada** (> 5,5 m/s), □ com o analógico a mais de 45° do alvo | 0,14 / 0,06 / 0,20 | 0,22 | 16 | 14 | 2,3 m · 90° **para o lado**; continua correndo a 80% da velocidade | corte de uma mão para o lado, a lâmina sai baixa e sobe | `nvDashCut` (exportar) + `hrRunSlash` (clipe novo) | P2 | Shinobi PS2 (a investida curta é a ferramenta principal, e o ritmo vem do movimento; P18) e o "rapidez e precisão" de Ghost of Tsushima (P24) → no labirinto há **corridas longas**: cortar um lobo ou um arqueiro **sem parar** mantém o ritmo e ajuda a fugir dos grupos que brigam entre si |
| N7 | **Lâmina Invertida** (`LI`) | □ com o analógico **para trás** e um inimigo a ≤ 1,6 m **atrás** (±50°) | **0,14** / 0,05 / 0,30 | 0,30 | 18 | 20 | 1,6 m · 70° atrás; não vira o corpo | a mão gira a espada para a **pegada invertida** e estoca para trás, por baixo do braço | `hrReverseStab` (clipe novo) | **P1** | Ninja Gaiden (o inimigo vem de todo lado; P17) e o ângulo da morte de Tenchu (P19) → os lobos, Jun, Mizuchi e a aranha **atacam por trás**, e no toque a câmera não acompanha. A resposta sem virar resolve o problema de câmera e de grupo |
| N8 | **Pisada na Haste** (`PH`) | L1 (esquiva) **para a frente** até 0,20 s antes do impacto de uma estocada vermelha (V-E) | o herói pisa na arma: 0,06 / 0,10 / 0,30 | 0,30 | 0 | **+50**; o alvo fica `parried` 0,95 s | contra V-E apenas; fora da janela, é esquiva comum | a espada fica atrás, e o pé crava a haste no chão | `hrHasteStomp` (clipe novo) | **P1** | Sekiro (o perigo de estocada tem a sua resposta; P2) e Wo Long (responder ao vermelho vale mais; P4) → Reiko, Tetsu e os lanceiros ganham uma **resposta que dá postura**, não só a fuga |
| N9 | **Pouso do Cabrito** (`PC`) | ✕ por cima de um golpe baixo (B ou V-B), depois □ no ar | chute descendente: 0,10 / 0,08 / 0,30 (no pouso) | — | 8 | **+40** | só sobre um golpe baixo; sobre outro golpe: 8 de dano, sem postura | a espada fica atrás, e os dois pés descem no peito ou na arma | `hrJumpKick` (clipe novo) | **P1** | Sekiro (pular a varredura e chutar do alto; P2) → as varreduras baixas da missão (Daigo, Tetsu, Sango, Ren, javali, cauda da centopeia) passam a **premiar quem lê o âmbar** |
| N10 | **Erguer** (`EV`), lançador (técnica `raiz`, fora da M1) | ○ segurado + △ num alvo leve (lobo, aranha, candidato quebrado ou com vida ≤ 60) | 0,20 / 0,06 / 0,34 | 0,30 | 18 | 30 | o alvo sobe 1,4 m; ✕ em até 0,30 s sobe junto; no ar, □ sai a Queda do Falcão (`P`) | corte de baixo para cima, a duas mãos | `blRise` | P3 | Devil May Cry 3 (lançar e o ritmo do pulo no ar; P21), God of War PS2 (lançar segurando o botão, escondido de propósito; P23), Samurai Warriors (o forte que lança; P22) → **variedade vertical** contra as criaturas leves; fica P3 porque Haruki começa sem técnicas |
| N11 | **Guarda Alta** (postura) | **R1 segurado 0,4 s** alterna Alta → Média → Baixa (o toque curto continua sendo a trava) | troca: 0,25 s, sem i-frames | — | □: +3 · △: +4 | □: +6 · △: postura **×1,0 no escudo e na carapaça** (em vez de ×0,5) | □ vira corte **vertical**: arco 70°, preparo +0,04 s | **duas mãos, lâmina acima da cabeça** | `swAttackV`, `klAtk3` (golpes) + `hrHighGuardIdle` (clipe novo) | P2 | Ghost of Tsushima (a postura certa para o arquétipo derruba 2× mais rápido; P1, P24), Way of the Samurai (alta, média, baixa; P20), Kengo (4 posturas, mas o controle é pesado: levamos só 3 e uma troca de 1 entrada; P25) → **uma resposta clara para os pesados** (Gorou, Daigo, urso, cabeça da centopeia), lida pela posição da lâmina, sem ícone |
| N12 | **Guarda Baixa** (postura) | R1 segurado 0,4 s (mesmo ciclo) | troca: 0,25 s | — | □: −2 · △: varredura 22 | □: igual · △: 20 | □ vira corte **horizontal baixo**: arco 160°, avanço +0,3 m, **acerta alvos baixos** (lobo, víbora, aranha caída); △ vira varredura de 200° | corpo baixo, a lâmina perto do chão, ponta para a frente | `nvSweepL`, `nvSweepR` (exportar) + `hrLowGuardIdle` (clipe novo) | P2 | as mesmas fontes de N11 → **resposta clara para grupos e criaturas baixas** (matilha, víboras), que são a maior parte da M1 |
| N13 | **Morte Silenciosa por ângulo** | □ num dormente: pelas **costas** = estocada de pegada invertida; de **lado** = corte no pescoço; de **cima** (queda) = S6 | 0,25 até o golpe; dura 0,8 s | — | 9999 | — | regra de assassinato de `adversarios.md` §2.6, sem mudar o raio | invertida nas costas; normal no lado | `blPierce` (costas, provisório), `hrAssassinBack`, `hrAssassinSide` (clipes novos) | P2 | Tenchu (a morte silenciosa muda pelo ângulo de chegada; P19) → o labirinto tem muitos dormentes em becos e acampamentos: a **variedade visual** num gesto repetido 30 vezes |
| N14 | **Fio que Acorda** (ritmo de abates) | automático: abates com ≤ 3 s entre eles | — | — | +10% por abate seguido, até **+30%**; volta a 0 após 3 s sem abate | — | sem texto: a lâmina ganha brilho (emissão 0,2 → 0,6) e o som do corte fica mais agudo | — | nenhum (VFX e som) | P2 | Shinobi PS2 (a espada fica mais forte a cada abate seguido e obriga a ir de um a outro; P18) → **recompensa o ritmo** das lutas longas e a corrente de abates (S2), sem contador na tela |
| N15 | **Corrente de Abates** | □ ou △ até 0,5 s depois de um abate (S2) | investida de 4 m em 0,30 s + o golpe pedido | — | do golpe | do golpe | até o inimigo a 3–7 m (E10) | — | `nvDashCut` (exportar) | **P1** | Shinobi PS2 (P18) e o vídeo `72dc0b03` (R8) → **zero tempo morto** entre um alvo e outro |
| N16 | **Finalizações de criatura** | □ numa criatura quebrada ou `down` (S3) | tempos da tabela S3 | — | mata (centopeia: −15% da vida) | — | — | lobo e aranha: invertida para baixo; javali e urso: duas mãos | `hrFin*` + `*Executed` (clipes novos) | **P1** | God of War PS2 (execução mais longa para o inimigo mais raro; P23), Ninja Gaiden (arremesso e queda como finalização; P17) → hoje a finalização só serve para humanos, e **metade da M1 são criaturas** |
| N17 | **Cancelar na esquiva** (H3) | L1 depois do impacto | leve: a partir de `hit + 0,10`; pesado: `hit + 0,20` | — | — | — | +4 de fôlego | — | — | **P1** | Ninja Gaiden e Shinobi (sair do golpe para o movimento; P17, P18) → no toque, com 50–80 ms de latência, **os vermelhos não punem um golpe já começado** |
| N18 | **Levantar rolando** (H6) | L1 nos primeiros 0,6 s da queda | de pé em 0,55 s; i-frames 0,3 s | — | — | — | — | — | `hrTechRoll` (clipe novo) | **P1** | Ghost of Tsushima, "contrato de letalidade" (o combate rápido e decisivo; P24) → os lobos, o urso e a centopeia derrubam; hoje são **4,1 s no chão** |

**Cadeias que o jogador forma com a Base da M1** (sem técnicas além de `basico`):

| Cadeia | Entrada | Golpes | Dano total (sem bônus) | Para quê |
|---|---|---|---|---|
| Fila | □□□□ | L1 → K1 → L3 → L4 | 58 | o combo de sempre: um alvo, termina largo |
| Abre e corta | ○+□ → □ → □ | KG → PL → L3 | 33 | escudo, Reiko e pesados: chute, corte rápido e revés |
| Pesada | □△ → □ | H2 → L3 | 42 | quebra guarda e continua |
| Saque e fila | (embainhado) □ → □□ | SB → K1 → L3 | 40 | abrir o encontro |
| Volta para trás | □ (para trás) → □ | LI → L1 | 30 | o lobo ou o shinobi atrás |
| Corrida | disparada □ (de lado) → □ | CP → R | 38 | atravessar o grupo e voltar |
| Resposta | defender 2 → □ → □□ | RG → C → L2 | 45 | contra Daigo, Gorou e o urso |

Na Guarda Alta, a cadeia "Fila" vira quatro cortes verticais a duas mãos. Na Guarda Baixa, vira quatro
cortes baixos: o mesmo dedo, outra leitura.

### 2.8 Fila de animação (para quem faz as animações)

Uma linha por clipe. As prioridades são:
- **P1:** sem o clipe, a luta da missão não se lê ou não funciona (golpe-assinatura, golpe que hoje não
  tem clipe, resposta nova do herói);
- **P2:** identidade (postura do clã, cadeias secundárias);
- **P3:** acabamento.

O esqueleto é o mesmo de 58 ossos para todos os humanos. Os monstros têm esqueleto próprio
(`monstros.js`).

**A. Só exportar ou reexportar (sem animar)**

| Prior. | Clipe | De → para | Uso |
|---|---|---|---|
| P1 | `swStrafeL`, `swStrafeR`, `swGuard` | `bandido` → `heroi` | H4 |
| P1 | `nvDash` | `bandido` → `heroi` | H7, base da H1 |
| P1 | `swKneel`, `swKneelIdle` (descartados) | → `shinobi`, `samurai`, `brutamontes` | rendição de Jun, Reiko e Daigo |
| P1 | `nvSpinLow` | `bandido` → `brutamontes`, `bruto`, `sohei` | D3, C3b, N3 |
| P2 | `gnStance`, `gnDeflect`, `gnParried`, `gnZanshin`, `gnSheath` | `general` → `samurai` | Reiko R5 e aparo; `gnDeflect` → `heroi` (H9) |
| P2 | `crouch`, `klClimb` (descartados) | → `heroi` (`crouch` também → `arqueiro`) | H8, H11, Akane |
| P2 | `hammer`, `hammerLow`, `chop` (descartados) | → `samurai` (Gorou), `brutamontes` (Daigo) | base da maça e do machado |
| P3 | `swStunned`, `klStun` (descartados) | → `heroi` | H16 |
| P3 | `swKneelRise` (descartado) | → `shinobi`, `samurai`, `brutamontes` | levantar da rendição e sair da trilha |

**B. Clipes novos (animar)**

| Prior. | Clipe | Modelo | Personagem / uso | Duração alvo | Impacto (u) |
|---|---|---|---|---|---|
| P1 | `hrHasteStomp` | heroi | H1 Pisada na Haste | 0,55 s | 0,35 |
| P1 | `hrJumpKick` | heroi | H2 Pouso do Cabrito | 0,50 s | 0,45 |
| P1 | `hrTechRoll` | heroi | H6 levantar rápido | 0,55 s | — |
| P1 | `jvTusk` | javali | V2 chifrada (hoje sem clipe) | 1,0 s | 0,50 |
| P1 | `urDoubleSwipe` | urso | ★U2 pata dupla (hoje sem clipe) | 1,5 s | 0,63 |
| P1 | `urRear` | urso | ficar em pé e descer (U2, U3, U5) | 1,0 s | — |
| P1 | `grPlant` | samurai (Gorou) | fincar o escudo | 0,5 s + laço | — |
| P1 | `grShieldBash` | samurai (Gorou) | G1 empurrão | 0,65 s | 0,69 |
| P1 | `grMaceOverhead` | samurai (Gorou) | ★G4 | 1,9 s | 0,50 |
| P1 | `dgLowSweep` | brutamontes (Daigo) | D3 varredura baixa | 2,1 s | 0,52 |
| P1 | `junGullDive` | shinobi (Jun) | ★J5 | 1,45 s | 0,52 |
| P1 | `sgEmerge` | shinobi (Sango) | sair da água (início de S1) | 0,6 s | — |
| P1 | `sgChainPull` | shinobi (Sango) | ★S1 | 1,8 s | 0,44 |
| P1 | `rnLanternSlam` | sohei (Ren) | ★N4 | 1,9 s | 0,50 |
| P1 | `htLightFuse` | arqueiro (Hotaru) | aviso de todas as bombas | 0,6 s | — |
| P1 | `htThrowLob` | arqueiro (Hotaru) | H1 | 0,9 s | 0,66 |
| P1 | `akHeavyDraw` | arqueiro (Akane) | ★A2 | 2,0 s | 0,70 |
| P1 | `ttLowSweep` | lanceiro (Tetsu, C2b) | T2, C2b | 1,0 s | 0,50 |
| P1 | `loCrouchGrowl`, `loLeap` | lobo | L2 | 0,45 s · 0,75 s | — · 0,30 |
| P1 | `cbRattle` | cobra | aviso do bote | 0,6 s | — |
| P2 | `hrStartRun`, `hrStopPlant`, `hrPivot180` | heroi | H5 | 0,29 · 0,24 · 0,25 s | — |
| P2 | `hrCrouchWalk` | heroi | H8 | laço de 1,2 s (1,4 m/s) | — |
| P2 | `hrNetStruggle` | heroi | H14 | laço de 0,5 s | — |
| P2 | `hrWade` | heroi | H13 | laço de 1,0 s | — |
| P2 | `rkSeiganIdle`, `rkChiburi` | samurai (Reiko) | guarda e abertura do impasse | laço · 0,8 s | — |
| P2 | `rkBowKneel` | samurai (Reiko) | rendição com a katana no degrau | 2,0 s | — |
| P2 | `dgAxeShoulderIdle`, `dgShoulderCharge`, `dgDoubleChop` | brutamontes (Daigo; `dgShoulderCharge` também C3c) | impasse, D4, ★D5 | laço · 1,1 s · 2,3 s | — · 0,45 · 0,62 |
| P2 | `junReverseIdle`, `junKunaiThrow`, `junBranchDrop` | shinobi (Jun; `junBranchDrop` também C4b) | guarda, J4, descer do galho | laço · 0,7 s · 1,0 s | — · 0,57 · 0,55 |
| P2 | `ttTaunt`, `ttPoleShove` | lanceiro (Tetsu) | T5, T4 | 1,0 s · 0,75 s | — · 0,47 |
| P2 | `sgChainSpin`, `sgSickleThrow`, `sgSink` | shinobi (Sango) | S3, S4, afundar | 1,2 s · 1,05 s · 0,6 s | 0,42 · 0,43 · — |
| P2 | `rnLanternIdle`, `rnStaffSpinCombo`, `rnPickLantern` | sohei (Ren) | guarda, N1, pegar a lanterna | laço · 2,4 s · 0,8 s | três impactos |
| P2 | `grShieldCharge`, `grShieldCrack` | samurai (Gorou) | G3, escudo rachado | 1,5 s · 1,0 s | 0,40 · — |
| P2 | `htFanThrow`, `htBackhopDrop`, `htReloadCrouch` | arqueiro (Hotaru) | H2, H3 e H4, recarga | 1,3 s · 0,8 s · 1,2 s | — |
| P2 | `akCrouchWalk`, `akBackShot`, `akKnifeSlash` | arqueiro (Akane) | andar oculta, A4, A3 | laço · 1,0 s · 0,55 s | — · 0,50 · 0,69 |
| P2 | `mzSleeveBlade`, `mzAshThrow`, `mzIdleFriendly` | shinobi (Mizuchi) | Z1, Z4, pose | 0,6 s · 1,1 s · laço | 0,67 · 0,55 · — |
| P2 | `jvTuskSpin`, `jvSkidTurn` | javali | V3, V4 | 1,1 s · 0,8 s | 0,41 · — |
| P2 | `urCharge`, `urGrab`, `urStagger` | urso | U4, U5, quebrado | 0,6 s + laço · 1,9 s · 2,0 s | — · 0,42 · — |
| P2 | `loHowl`, `loFeint` | lobo | ★L4, L3 | 1,2 s · 0,4 s | — |
| P2 | `cbRecoil` | cobra | B3 | 0,4 s | — |
| P3 | `hrBalance` | heroi | H10 (camada aditiva) | laço | — |
| P3 | `hrSlideSlope` | heroi | H12 | laço | — |
| P3 | `hrFireRoll` | heroi | H15 | 0,8 s | — |
| P3 | `hrHitB`, `hrHitL`, `hrHitR` | heroi | H17 | 0,6 s cada | — |
| P3 | `rkTremble` | samurai (Reiko) | medo abaixo de 30% (camada aditiva) | laço | — |
| P3 | `clanPoseShiose` … `clanPoseKuroha` (10) | todos os humanos | tique de clã (§2.4.5), camada sobre o idle | laço | — |

**C. Clipes novos da v2** (Arsenal, sequência de lutas, finalizações de criatura, Aranha e Centopeia)

| Prior. | Clipe | Modelo | Personagem / uso | Duração alvo | Impacto (u) |
|---|---|---|---|---|---|
| P1 | `hrIaiDraw` | heroi | N1 Saque da Bainha | 0,47 s | 0,26 |
| P1 | `hrReverseStab` | heroi | N7 Lâmina Invertida | 0,49 s | 0,29 |
| P1 | `hrFinWolf`, `hrFinSpider`, `hrFinBoar`, `hrFinBear`, `hrFinCentipede` | heroi | S3 / N16 finalizações de criatura | 0,7 · 0,6 · 0,9 · 1,1 · 1,2 s | golpe mortal em 60% |
| P1 | `loExecuted`, `anExecuted`, `jvExecuted`, `urExecuted`, `cpExecuted` | lobo, aranha, javali, urso, centopeia | o alvo das finalizações | iguais às do herói | — |
| P1 | `hrSheathRun` | heroi | S7 embainhar correndo (camada de braço) | 0,6 s | — |
| P1 | `anIdle`, `anWalk`, `anRun`, `anDrop`, `anHang`, `anWebShot`, `anLegCombo`, `anHit`, `anFallBack`, `anDeath` | aranha (esqueleto novo) | §2.5.5 | laço · laço · laço · 0,8 · laço · 1,0 · 1,1 · 0,4 · 1,6 · 1,5 s | — · — · — · 0,5 · — · 0,70 · 0,36/0,58 · — · — · — |
| P1 | `cpIdle`, `cpCrawl`, `cpRear`, `cpBite`, `cpChargeCurve`, `cpSlam`, `cpFlip`, `cpStunTree`, `cpDeath` | centopeia (esqueleto novo, segmentos) | §2.5.6 | laço · laço · 0,9 · 1,1 · laço · 2,1 · 2,0 · 2,0 · 2,5 s | — · — · — · 0,50 · — · 0,48 · — · — · — |
| P2 | `anClimbUp`, `anBite` | aranha | subir pelo fio, A4 | 2,0 · 1,0 s | — · 0,45 |
| P2 | `cpTailWhip`, `cpCoil`, `cpSpit` | centopeia | K4, K6, K7 | 1,15 · 2,9 · 1,2 s | 0,43 · 0,62 · 0,50 |
| P2 | `hrIaiHold`, `hrIaiRelease` | heroi | N2 Saque Contido | laço · 0,58 s | — · 0,14 |
| P2 | `hrHiltShove` | heroi | N5 Resposta da Guarda | 0,45 s | 0,22 |
| P2 | `hrRunSlash` | heroi | N6 Corte de Passagem | 0,40 s | 0,35 |
| P2 | `hrHighGuardIdle`, `hrLowGuardIdle` | heroi | N11, N12 posturas | laço · laço | — |
| P2 | `hrAssassinBack`, `hrAssassinSide` | heroi | N13 por ângulo | 0,8 · 0,8 s | 0,31 |
| P2 | `hrPlungeStab` | heroi | S6 queda do alto | 0,9 s | no pouso |

Exportações a mais (sem animar):
- `swDraw` (descartado) → `heroi`: base do N1;
- `nvDashCut` → `heroi`: S2, N6 e N15;
- `nvSweepL` e `nvSweepR` → `heroi`: N12;
- `gnDown` → visuais comuns (`bandido`, `soldado`, `ronin`, `lanceiro`, `lanceiroBandido`, `arqueiro`,
  `shinobi`): S5.

Total (B + C, contado clipe a clipe): **126 clipes novos**:
- P1: 53;
- P2: 56;
- P3: 17 (contando as 10 poses de clã).

Mais as exportações das seções A e C, sem animar. Para o primeiro corte jogável, basta o P1: o herói
(Arsenal P1 e finalizações), os golpes-assinatura dos rivais, os golpes de criatura que hoje não têm
clipe, e a Aranha e a Centopeia completas.

### 2.9 Lote de referência do usuário (5 vídeos, 19/12/2026): herói E adversários

O usuário mandou 5 gravações curtas de jogos de samurai atuais (PS4/PS5) e pediu para copiar o
movimento **do nosso guerreiro e também o dos adversários**. Os quadros ficaram fora do repositório
(material de terceiros). Daqui só sai **mecânica, ritmo e leitura**: nenhum nome, modelo, interface ou
efeito igual. Os nomes abaixo são nossos.

**O que se vê nos vídeos (resumo por vídeo)**
- V1, pátio à noite: o herói luta com duas lâminas e uma investida de ombro que joga o inimigo longe
  (ele rola no chão). Um inimigo **se ajoelha e se rende** antes de morrer. Uma linha vermelha entra pela
  borda da tela: um arqueiro fora da visão vai atirar.
- V2, vila ao pôr do sol: o adversário **lança um guarda-chuva com lâminas** que fica girando no ar,
  preso a um fio brilhante, e continua cortando enquanto ele luta de perto. O herói esquiva deixando um
  rastro e corta o fio.
- V3, floresta vermelha: **choque de lâminas** com faíscas quando os dois golpeiam juntos; ataque
  inimigo que acende em vermelho e pede uma resposta própria; corte que abre o inimigo e o termina com
  uma estocada; **arco com tensão total** brilhando dourado (o tiro perfeito derruba).
- V4, aldeia: dois inimigos juntos. Um deles fica **rachado de vermelho** (fúria), mais rápido e sem
  recuar; o herói alterna chute e corte giratório entre os dois.
- V5, pátio cheio de corpos: o herói **ajoelha sobre o inimigo caído e crava a lâmina**; golpes
  carregados com brilho; inimigos que disparam projéteis vermelhos; esquiva curta com rastro.

#### 2.9.1 Herói (Haruki): o que entra

| # | Nome (id) | Entrada no toque | Tempos (preparo / ativo / recuperação) | Efeito | Clipe | Prioridade | Vídeo |
|---|---|---|---|---|---|---|---|
| N19 | **Cravar no Caído** (`CC`) | □ perto (≤ 1,6 m) de um inimigo `down` | 0,20 / 0,10 / 0,45; o herói ajoelha sobre ele | mata humanos `down` com vida ≤ 40%; senão 30 de dano. Câmera aproxima 0,4 s (R5) | `hrGroundStab` (novo) | **P1** | V5, V1 |
| N20 | **Investida de Ombro** (`IO`) | □ dentro de uma esquiva para a frente (ver §2.9.6) | 0,16 / 0,08 / 0,30; avança 2,5 m | 6 de dano, 35 de postura; **arremessa 3,5 m** (R3) e quem for atingido no caminho cai junto | `hrShoulderCharge` (novo) | **P1** | V1 |
| N21 | **Tensão Plena** (arco) | segurar o tiro; soltar na janela de **0,25 s** depois da tensão total (o arco brilha dourado) | — | tiro perfeito: ×1,8 de dano, derruba alvos leves, atravessa o escudo de palha | reaproveita `bowDraw` + brilho | P2 | V3 |
| N22 | **Choque de Lâminas** (`CL`) | automático: □ do herói e golpe vermelho/normal inimigo com o impacto a < 0,08 s um do outro | trava de 0,6 s; tocar □ 3× vence | quem vence empurra 2 m e quebra 40 de postura; quem perde fica `stagger` 0,5 s | `hrBladeLock` + `xxBladeLock` (genérico) | P2 | V3 |
| N23 | **Corte Giratório** (`CG`) | △ com 2+ inimigos a ≤ 2,4 m | 0,22 / 0,14 / 0,40; arco 300° | 14 de dano em cada; empurra 1 m | `hrSpinCut` (novo) | P2 | V4 |
| N24 | **Lâmina Curta Lançada** (`LL`) | ○ rápido com o alvo a 6–15 m | 0,10 / — / 0,25 | 8 de dano, interrompe arqueiro e quem foge | `hrThrowKnife` | P3 (precisa da kunai, que está fora da M1) | V1 |
| N25 | **Rastro da Esquiva** (só visual) | L1 | — | 3 imagens do herói esmaecendo atrás em 0,18 s | sem clipe novo | **P1** | V2, V5 |

A **rendição** (V1) já existe na sim (`rendeSe` de Jun, Reiko e Daigo). Agora vale também para os
candidatos (1 em 3, com vida ≤ 15%): o inimigo larga a arma e ajoelha (`xxKneelYield`). O jogador escolhe
**sem texto**: □ perto executa; afastar 6 m poupa (o rendido some na mata e não disputa vaga). Não
muda a contagem de abates de N14.

#### 2.9.2 Adversários: o que entra

| # | Comportamento | Quem usa | Regra | Leitura (sem texto) | Clipe | Prioridade | Vídeo |
|---|---|---|---|---|---|---|---|
| E1 | **Fúria Rachada** | rivais e veteranos (cordão vermelho) com vida ≤ 30%, uma vez por luta | 6 s: +25% velocidade, não recuam com golpe leve (só pesado, chute ou aparo), postura não sobe | rachaduras vermelhas acendem no corpo + rugido curto; o fim é um ofego visível | `xxEnrage` (0,8 s) | **P1** | V4, V5 |
| E2 | **Linha de Mira** | arqueiros, besteiros, criaturas que cospem (aranha) | 0,6 s antes do tiro, uma linha vermelha fina vai da arma ao herói; fora da tela, entra pela borda (soma com R1) | linha + estalo da corda | sem clipe | **P1** | V1, V5 |
| E3 | **Guarda-chuva de Lâminas** | novo estilo de candidato do **clã Kasaori** (os 30 visuais ganham 3 variantes) | lança o guarda-chuva (6–10 m), que fica girando 8 s preso a um fio e corta quem passa (8/0,5 s); o dono luta de perto com uma faca | o fio brilha; acertar o guarda-chuva 2× ou cortar o dono derruba o guarda-chuva | `kaThrow`, `kaRecall`, `kaKnife1-2` | P2 | V2 |
| E4 | **Golpe Vermelho com carga visível** | todos os V-E já previstos | o corpo acende 0,35 s **antes** do brilho da lâmina; a resposta (N8 ou esquiva) não muda | brilho começa no peito e corre até a arma | sem clipe novo | **P1** | V3 |
| E5 | **Arremessado de verdade** | todos os humanos | golpe pesado, chute e N20 tiram o inimigo do chão: voa 2–4 m, rola e levanta em 1,2 s; bate em outro e o derruba | poeira no pouso | `xxLaunchLand`, `xxGetUp` | **P1** (é o R3 de §9 de sensação-combate) | V1 |
| E6 | **Dupla que se reveza** | candidatos em grupos de 2–3 | um ataca de frente enquanto o outro anda em arco para as costas (o sistema de vez já existe); quem está atrás espera 0,8 s depois do golpe do primeiro | a cunha R1 mostra quem rodeia | sem clipe | **P1** | V4 |
| E7 | **Disparo de recuo** | Mizuchi e candidatos arqueiros que fogem | foge 2 s, vira e atira, volta a fugir | E2 antes de cada tiro | `arRetreatShot` | P2 | V5 |
| E8 | **Choque de Lâminas** do lado deles | espadachins (C1) e rivais de espada | igual a N22; a chance de o inimigo vencer sobe com a graduação (20/35/50%) | faíscas + som de aço preso | `xxBladeLock` | P2 | V3 |

#### 2.9.3 Para o animador (soma à fila de §2.8)

- **P1 novos (9):** `hrGroundStab`, `hrShoulderCharge`, `xxEnrage`, `xxLaunchLand`, `xxGetUp`,
  `xxKneelYield`, mais as variantes de `xxLaunchLand` para lobo, javali e urso (criaturas caem de lado).
- **P2 novos (8):** `hrBladeLock`, `xxBladeLock`, `hrSpinCut`, `kaThrow`, `kaRecall`, `kaKnife1`,
  `kaKnife2`, `arRetreatShot`.
- O prefixo `xx` é o clipe genérico do esqueleto de 58 ossos, usado por todos os humanos.

#### 2.9.4 Critérios de aceitação deste lote
- N19: com um inimigo `down` a 1,5 m, □ produz `hrGroundStab` e mata quem tem vida ≤ 40% (teste da sim).
- N20: o alvo voa ≥ 3 m e derruba outro inimigo atingido no caminho (teste da sim).
- E1: um rival a 30% de vida entra em fúria uma vez; um golpe leve não o faz recuar por 6 s (teste da sim).
- E2: todo tiro de arqueiro é precedido por um evento `mira` ≥ 0,55 s antes (teste da sim); a linha
  aparece numa captura de tela.
- Rendição: um candidato rendido e poupado sai da corrida sem contar abate (teste da sim).

#### 2.9.5 Segundo lote (mais 4 vídeos, 19/12/2026)

Os 4 vídeos mostram, em resumo:
- um gigante de armadura com um facão enorme;
- um chefe de duas espadas que lança meias-luas vermelhas;
- um demônio que corre envolto numa nuvem de folhas e névoa vermelha;
- um duelo noturno com aparo que estoura em luz branca.

| # | Quem | O que entra | Regra | Leitura | Prioridade |
|---|---|---|---|---|---|
| N26 | Haruki | **Aparo Relâmpago** (o aparo perfeito que já existe ganha peso) | aparo na janela perfeita: flash branco na lâmina, **0,12 s de câmera lenta** (30%) e postura ×1,5 no atacante; contra pesado, o inimigo recua 1,5 m | luz branca + estalo de aço, sem texto | **P1** (só efeito e tempo; a regra já existe) |
| N27 | Haruki | **Duas Lâminas** (katana + wakizashi), estilo desbloqueável **depois** da M1 | □ vira cadeia de 5 golpes rápidos (dano 7 cada), sem golpe pesado de quebra de escudo | silhueta com as duas mãos armadas | P3 (fora da M1) |
| E9 | candidato brutamontes e Gorou | **Gigante de Armadura** | golpe de cima com preparo de 0,9 s (o facão sobe acima da cabeça); se o golpe erra, a lâmina crava no chão e ele fica preso 1,2 s (janela de punição); o aparo perfeito (N26) o faz ajoelhar | o facão parado no alto é o aviso | **P1** (já existe o arquétipo; entram o preso no chão e o ajoelhar) |
| E10 | rival mestre de espada (Reiko) | **Meia-lua Vermelha** | 1 vez a cada 12 s, a 5–9 m: corte no ar que lança uma meia-lua (12 m/s, 10 de dano); dá para pular por cima ou esquivar de lado, não para defender | a lâmina acende vermelha 0,5 s antes (E4) | P2 |
| E11 | Mizuchi (a que sempre foge) e a Aranha da Névoa | **Redemoinho de Folhas** | some num redemoinho de folhas e reaparece a 6–10 m, de lado ou atrás, em 0,8 s; usado para fugir ou para atacar pelas costas | folhas giram 0,4 s antes de sumir; reaparece com um estalo | **P1** para a Mizuchi (é a fuga dela), P2 para a aranha |
| E12 | candidatos de 2 armas (clã Kasaori, junto do E3) | **Disco Lançado** | lança uma das lâminas girando, que vai e volta em arco (como bumerangue), 6 de dano na ida e na volta | o disco brilha vermelho; a volta passa pelas costas do herói | P2 |

**O que vale para todos os adversários dos dois lotes:**
- cada golpe perigoso tem **um aviso visual próprio** (lâmina no alto, corpo acendendo, folhas girando,
  linha de mira) **antes** do golpe;
- a **resposta certa é diferente para cada aviso**: aparar, pular, esquivar de lado ou punir quando ele
  erra;
- é o que transforma "muito combate do início ao fim" em lutas que não se repetem.

Clipes a mais:
- P1: `xxStuckBlade` (gigante preso, 1,2 s), `xxKneelParried`, `mzLeafVanish` (Mizuchi);
- P2: `rkCrescent`, `kaDiscThrow`, `kaDiscCatch`.

#### 2.9.6 Corte da Missão 1 (ordem da Direção, auditoria 1, itens 6–8)

> **Decisão do usuário (19/12/2026), substitui o teto de 15 clipes da Direção:**
> - Cada personagem tem o seu próprio conjunto de animações de combate: o herói não precisa ter todas.
> - O herói pode e deve ter **mais**: combos, formas de manusear a espada e tipos de ataque. Apertar □
>   **não pode repetir sempre o mesmo golpe**.
> - As **criaturas** precisam atacar e ser atacadas (reações). Os **guerreiros** do percurso também
>   reagem aos golpes.
> - Entram os **Mortos da Mata**, samurais mortos-vivos, como criatura e obstáculo, com combate próprio.
>
> **Ordem de trabalho do animador:**
> 1. Variedade do □ do herói: cada passo da cadeia ganha 3 variantes com os mesmos tempos da sim; a cena
>    sorteia sem repetir a anterior.
> 2. Reações de todos (§2.9.7).
> 3. Ataques das criaturas que faltam.
> 4. Mortos da Mata.
> 5. Combos novos.
>
> A lista «M2+» abaixo continua valendo para o que muda regra (arco, guarda-chuva, disco, meia-lua).

**Entra na M1** (no máximo 15 clipes novos no total):
- `hrShoulderCharge` (N20);
- `hrGroundStab` (N19);
- `xxLaunchLand` + `xxGetUp` (E5);
- `xxKneelYield` (rendição);
- `xxStuckBlade` (E9);
- `mzLeafVanish` (E11);
- `swStrafeL/R` + `swGuard`, reexportados;
- 1 a 3 golpes-assinatura só dos 4 rivais certos na rota principal;
- sem clipe novo (só efeito): N22 choque, N25 rastro, N26 aparo relâmpago, E1 fúria, E2 mira, E4 carga e E6 dupla.

**M2+ (fora da M1):**
- N21, porque o arco contradiz o BRIEF: Haruki entra só com a espada;
- N23, N24 e N27;
- E3 e E12 (clã Kasaori: guarda-chuva e disco);
- E7 e E8;
- E10 (meia-lua), que só entra como P2 se sobrar tempo.

**N20, entrada nova** (a antiga, «○ segurado + analógico», era igual a andar defendendo):
- tocar □ durante uma esquiva **para a frente** (L1), entre 0,05 s e 0,20 s depois do início dela, cancela a esquiva em Investida de Ombro;
- «○ segurado + analógico para a frente» **nunca** solta `IO`;
- teste: 2 s de guarda andando não produzem `IO`; L1 para a frente + □ a 0,1 s produz `IO` no mesmo quadro.

**Tabela única de avisos** (forma + cor + som + resposta; substitui as cores soltas de §2.9.2 e §2.9.5):

| Cor / forma | Significa | Resposta | Som | Quem usa |
|---|---|---|---|---|
| **branco** (brilho na lâmina) | dá para aparar | aparar (perfeito = N26) | `espada.brilho` | golpes normais |
| **vermelho saturado** (corpo acende no peito e corre até a arma) | não dá para aparar | esquivar de lado ou N8 | preparo grave | E4, E10 |
| **âmbar/dourado** (lâmina baixa brilha) | golpe baixo | pular | assobio curto | varreduras, B/V-B |
| **laranja-brasa + vapor** saindo do corpo | fúria (E1) | aparar ou chutar; golpe leve não faz recuar | rugido curto | E1 |
| **linha branca → vermelha nos últimos 0,2 s** | mira (E2) | sair da linha ou se cobrir atrás de árvore | estalo da corda | arqueiros, aranha |
| **facão parado no alto** (forma, sem cor) | golpe pesado de cima | esquivar e punir o facão preso | metal arrastando | E9 |
| **folhas girando** (forma) | vai sumir e reaparecer | virar a câmera; ouvir o estalo | farfalhar + estalo | E11 |

- O **cordão do elite** passa a **dourado** (não vermelho).
- O vermelho fica só para «não dá para aparar», dano (R6/R1) e sangue.
- Duração mínima de todo aviso: 0,35 s; o do arqueiro, 0,5 s.

#### 2.9.7 Variedade e reações (pedido do usuário, 19/12)

**Herói: o □ nunca repete.**
- A sim continua decidindo o golpe da cadeia e os tempos. A cena escolhe uma de **3 variantes visuais** por
  passo, com preparo, ativo e recuperação iguais: muda o ângulo do corte, a mão, a pegada e o passo.
- Regra de sorteio: nunca a mesma variante duas vezes seguidas no mesmo passo. A variante depende também
  da distância (perto = corte curto com o cabo; longe = corte com passo largo) e da direção do analógico.
- Formas de manuseio por situação, sem mudar a regra:
  - **pegada invertida** quando o inimigo está atrás (N7);
  - **duas mãos, de cima**, contra pesados;
  - **corte puxado** (retirando a lâmina) ao recuar;
  - **estocada** quando o alvo está a mais de 2 m.
- Combos novos (P2, pedem regra na sim): □□△ com giro, △△ com corte ascendente e descendente, □ + esquiva +
  □ (corte de passagem).

**Reações (todos os humanos `xx` e cada criatura):**
- acerto leve de frente, acerto leve de costas, acerto pesado (recua 1 m);
- postura quebrada (cambaleia, guarda aberta 1,2 s);
- arremesso (E5), caído (`down`) e levantar;
- morte: de frente, de costas e ajoelhando.
- Criaturas: as mesmas classes, adaptadas ao corpo.
  - Lobo: gane, encolhe e rola.
  - Javali: tropeça de lado.
  - Urso: se ergue nas patas de trás quando quebrado.
  - Aranha: recolhe as patas.
  - Centopeia: o segmento atingido se contorce.
  - Víbora: se enrola.

**Mortos da Mata (`cr.morto`)**, samurais tenebrosos da floresta. Revisão do usuário (19/12), que substitui
a versão anterior: **zumbi só na aparência**. Não saem do chão nem levantam de novo; lutam como samurais.

- **Corpo:** samurai de armadura podre, pele cinza-esverdeada, lâmina lascada, olhos apagados, postura torta.
  Usa o esqueleto de 58 ossos dos humanos. 2–3 variações: com elmo, sem elmo, com lança quebrada.
- **Papel:** guardiões da mata. O objetivo deles é **impedir que Haruki chegue ao fim**. Ficam **de pé em
  postos** no caminho: pontes, passagens estreitas, ruínas, o campo de batalha antigo e a entrada do bosque
  da névoa. Andam devagar em volta do posto ou ficam parados, imóveis como estátuas, até Haruki chegar perto.
- **Território (não perseguem sem parar):**
  - **atacam quando Haruki passa a ≤ 9 m** do posto;
  - perseguem no máximo até **20 m do posto**. Passou disso, voltam andando para o posto e recuperam a
    postura (a vida não);
  - se Haruki sai da área, desistem em 3 s;
  - não seguem Haruki por outras zonas.

  Dá para **contornar** um posto por outro caminho do labirinto, ou atravessar correndo e aceitar a luta.
- **Combate de samurai** (não de zumbi lento):
  - velocidade normal de espadachim (3,2 m/s em luta);
  - guarda de verdade: defendem, aparam às vezes (graduação: 15/25/35%);
  - cadeias de 2–3 cortes com ritmo «quebrado» (uma pausa estranha antes do último, para enganar o aparo);
  - **golpe vermelho** (não dá para aparar, E4) 1 vez a cada ~10 s;
  - **agarrão:** o aviso é de forma, os braços abertos 0,6 s. Esquivar; se pegar, 1,0 s preso e 12 de dano;
  - em grupos de 2–3, usam a dupla que se reveza (E6).
- **Golpe final:** ao morrer, a cabeça ou um braço cai, com pó escuro e fumaça cinza-esverdeada (sem sangue
  vermelho, para não brigar com o vermelho dos avisos). Ficam mortos.
- **Reações:** as genéricas `xx` (acerto leve e pesado, postura quebrada, arremesso, morte), com um tremor
  próprio.
- **Clipes próprios:**
  - `mtIdle` (parado, balançando de leve) e `mtWalk` (passo arrastado, só fora de luta);
  - `mtGuard`;
  - `mtCut1`, `mtCut2`, `mtCut3` (a cadeia quebrada);
  - `mtRed` (golpe vermelho) e `mtGrab` (braços abertos → bote → segura);
  - `mtReturn` (volta ao posto);
  - `mtDeath` (cabeça ou braço caindo).

## 3. Fórmulas (Formulas)

**E1. Leitura mínima do golpe** (vale para todas as cadeias deste documento)

```
preparo(1.º golpe da cadeia) ≥ 0,40 s
preparo(golpe seguinte)      ≥ 0,22 s
preparo(vermelho)            ≥ 0,70 s, com a arma vermelha desde o início do preparo
brilho comum                 aparece em hit − 0,36 s
```

| Símbolo | Valor | Por quê |
|---|---|---|
| reação visual | ≈0,20–0,25 s | tempo humano típico de reação simples |
| latência do toque | 0,05–0,08 s | `sensacao-combate.md` §2.4 |
| 0,40 s | ≈ reação + latência + decisão | o 1.º golpe se lê pela postura |
| 0,22 s | — | os seguintes se aprendem como ritmo (P3: "o ritmo é a identidade") |

- Exceções que **avisam antes do preparo**: o bote da cobra (0,22 s; aviso de 0,6 s ao acordar) e a
  investida do javali (0,9 s de aviso).
- **Exemplo:** Reiko R4 «Resposta Fria» tem 0,18 s e fica **abaixo** do mínimo de continuação. Está
  correto: não é para ler, é para punir quem ataca a guarda dela sem parar. O jogador aprende a não
  martelar, como na punição do Espadachim da Névoa (`chefes.md` §2.1).

**E2. Dano recebido pelo herói:** o de `combate.md` F3, `round(dano × diff.dmg × (1 − protecao))`. A
postura no herói ao defender é a de F4: `dano × 0,85 × guardK`.
- **Exemplo:** Daigo D1 (28) no normal, sem armadura: 28 de vida se acerta. Defendida, custa 3 de vida e
  24 de postura (de 100).

**E3. Ritmo de duelo por rival** (R4; `TUNING.duelo.impasse` sobreposto por `luta.impasse`)

```
golpesNaRajada = gMin + floor(rand × (gMax − gMin + 1))
pausa          = pMin + rand × (pMax − pMin)          (semente fixa por ator)
limites:  2 ≤ gMin ≤ gMax ≤ 4   e   1,8 ≤ pMin ≤ pMax ≤ 3,0
```

| Rival | g | pausa (s) | vel (m/s) | anel (m) | apara no impasse | O que faz no impasse |
|---|---|---|---|---|---|---|
| Jun | 3–4 | 1,8–2,2 | 1,4 | 3,5 | 0,3 | rodeia em zigue-zague |
| Akane | 2–3 | 2,4–3,0 | 1,0 | 6,0 | 0 | recua e atira (A4) |
| Daigo | 2–3 | 2,4–3,0 | 0,7 | 3,0 | 0 | descansa o machado (abertura) |
| Reiko | 2–3 | 2,6–3,0 | 0,9 | 4,5 | 0,75 | espelha e sacode a lâmina |
| Tetsu | 2–3 | 1,8–2,6 | 1,2 | 5,0 | 0,2 | zomba (T5) em 50% das pausas |
| Sango | 2–3 | 2,0–2,8 | 1,0 | 3,5 | 0 | afunda e reaparece |
| Ren | 2–3 | 2,2–3,0 | 0,7 | 4,0 | 0,5 | ergue a lanterna e murmura |
| Gorou | 2–3 | 2,0–3,0 | 0,6 | 3,0 | 0,85 | avança atrás do escudo |
| Hotaru | 2–3 | 1,8–2,4 | 1,3 | 6,0 | 0,1 | saltita e recarrega |
| Mizuchi | — | — | — | — | — | não duela (foge) |

- **Exemplo (Reiko, semente 1):** rand 0,3 dá `golpes = 2 + floor(0,3 × 2) = 2`; rand 0,5 dá `pausa = 2,6 +
  0,5 × 0,4 = 2,8 s`.

**E4. Escolha da cadeia**

```
peso(c) = base(c) × kDist(c) × kDefesa(c) × kFase(c)
kDist   = 1 se d ∈ [dMin(c), dMax(c)], senão 0
kDefesa = 2 se c é vermelha ou QG e o herói defende há > 0,6 s, senão 1   (regra de adversarios.md §2.4)
kFase   = 0 para cadeias "vida < 50%" enquanto vida ≥ 50%, senão 1
```

- **Exemplo (Daigo a 2,6 m, herói defendendo há 1 s, vida 80%):**
  - D1 base 1 → 1;
  - D2 base 1 → 1;
  - D3 base 0,4 × 2 = 0,8;
  - D4 base 0,6 × 2 = 1,2;
  - D5 → 0.
  - A D4 sai com 1,2 / 4,0 = **30%**.

**E5. Postura por resposta certa e por fraqueza**

`postura += post(golpe do herói) × kResposta × kFraqueza`

| Caso | kResposta / kFraqueza | Exemplo |
|---|---|---|
| H1 Pisada na Haste em V-E | +50 fixo | Tetsu T3 → +50 de 110 = 45% da barra |
| H2 Pouso do Cabrito em B/V-B | +40 fixo | Daigo D3 → +40 de 200 |
| Chute no escudo de Gorou | ×2,5 | `K` (postura base da tabela de `combate.md`) ×2,5 |
| Golpe na frente do urso que desce | ×1,5 | `H` no urso depois da U2 |
| Javali batendo na árvore | +35% da postura máxima | +112 de 320 |
| Golpe no escudo de frente (sem quebra-guarda) | ×0,5 | regra de guarda de `adversarios.md` §2.5 |

**E6. Ritmo do clipe de locomoção**

`ritmo = velocidadeNoJogo / clip.velocidade`, limitado a [0,7; 1,6].
- Acima de 1,6×, trocar para o clipe mais rápido (andar → `swStrafe*` → `run`).
- **Exemplo:** Jun rodeando a 1,8 m/s com `swStrafeL` (0,94 m/s) dá 1,91× → passa do teto. Usar `nvRun` de
  lado (3,3 m/s) a 0,55×, que fica abaixo do mínimo. Então a proposta é usar `swStrafeL` a 1,6× com a
  velocidade travada em **1,5 m/s**, ou o clipe novo de guarda de Jun com strafe próprio.

**E7. Tempo para dar a volta num lento**

`tVolta ≈ π / max(ωAlvo − ωHerói_ang, ε)`. Na prática, o herói precisa andar meio círculo no anel `r`:
`tVolta = π·r / vHerói`, e o alvo gira `ωAlvo · tVolta`.

- **Exemplo (Daigo, r = 3 m):** com strafe de 2,2 m/s, `tVolta = 9,42 / 2,2 = 4,3 s`, tempo em que ele gira
  2,5 × 4,3 = 10,7 rad. Ele acompanha, então **andar de lado não basta**.
- Funciona quando ele está preso na recuperação (0,70–0,85 s) e o herói **esquiva** para o lado (3,2 m em
  0,34 s). Ao fim da esquiva, o herói está a ≈90° do rosto dele, e com mais 0,4 s de corrida chega às
  costas.

**E8. Teto de pressão** (P9, P13)

- Uma cadeia completa no normal tira **≤ 50** de vida (23% de 220).
- Exceções, todas com vermelho avisado: a cadeia de fase de Daigo (D5 = 58) e U1 → U2 no urso (58).
- Nunca há **dois vermelhos** com impacto a menos de 0,6 s um do outro, mesmo de atores diferentes (P3 #22
  de `sensacao-combate.md`).

**E9. Ímã direcional** (S1)

```
candidatos = inimigos vivos a ≤ 6,5 m com |ângulo(analógico, inimigo)| ≤ 60°
alvo = argmin( d + Δângulo × 2,2 − 3 × [quebrado] − 1 × [em preparo] )
sem analógico (|stick| < 0,3): o pickTarget atual (combate.md §2.2), com −1 para quem está em preparo
```

- **Exemplo:** um lobo a 3 m e 10° do analógico, contra um candidato a 2 m e 70°: o candidato está fora dos
  60°, então o alvo é o lobo. Sem analógico, o candidato ganha (2 + 1,22 × 2,2 = 4,7 contra 3 + 0,17 × 2,2 =
  3,4: aqui é o lobo de novo). O ímã respeita o ângulo.

**E10. Corrente de abates** (S2, N15)

```
janela      = 0,5 s depois do evento kill/finisher
alvo        = E9 com alcance 3–7 m
avanço      = min(d − 1,2, 4,0) m em 0,30 s (velocidade ≤ 13,3 m/s)
cancelar a recuperação da finalização a partir de kill + 0,25 s, se houver alvo a < 7 m
```

- **Exemplo:** lobo morto, outro a 5,5 m: o herói avança 4,0 m em 0,30 s e solta o `L1` a 1,5 m (dentro de
  2,35 m).

**E11. Fio que Acorda** (N14)

```
n = abates com intervalo ≤ 3,0 s entre um e o seguinte (zera depois de 3,0 s sem abate)
danoK = 1 + 0,10 × min(n − 1, 3)        → 1,0 · 1,1 · 1,2 · 1,3
emissão da lâmina = 0,2 + 0,4 × min(n − 1, 3) / 3
```

- Não vale contra rival nomeado nem contra mini-chefe (não muda os duelos).
- **Exemplo:** o 4.º lobo morto em 9 s, com `L1` (12): `round(12 × 1,3) = 16`.

**E12. Posturas** (N11, N12)

| Postura | □ dano | □ postura | □ arco | □ preparo | △ no escudo ou carapaça | Alvo baixo (`low`) |
|---|---|---|---|---|---|---|
| Média (padrão) | base | base | base | base | ×0,5 | não |
| Alta | +3 | +6 | 70° | +0,04 s | **×1,0** | não |
| Baixa | −2 | base | 160° | base | ×0,5 | **sim** |

- **Exemplo:** na Alta, o `L1` dá 15 de dano e 15 de postura, num arco de 70°. Num lobo (raio 0,5 m,
  baixo), na Baixa, o `L1` acerta mesmo com o lobo agachado no L2.
- Faixa segura: os bônus da Alta entre +2 e +5 de dano. Acima de +5, a Alta domina tudo (testar no
  balanço).

## 4. Casos-limite (Edge Cases)

- **Dois rivais ao mesmo tempo** (`TUNING.duelo.maxJuntos 2`): só um entra em rajada por vez. O outro fica
  no impasse dele. Os impasses não se sincronizam: o segundo começa com uma pausa sorteada.
- **Vermelho sobreposto:** se um golpe vermelho vai ter impacto a < 0,6 s de outro vermelho (de qualquer
  ator), o segundo é **adiado** até cumprir os 0,6 s (E8). Nunca é cancelado sem animação.
- **Rival que se rende no meio da cadeia** (Jun, Reiko, Daigo): a cadeia corta no fim do ativo em curso, e
  entra o clipe de rendição (`swKneel` → `swKneelIdle`; Reiko: `rkBowKneel`). A rendição tem prioridade
  sobre a finalização: o Fim do Duelo sobre um rival que se rende vira `render` (`combate.md` C.1).
- **Mizuchi atacado na água:** sem a fumaça (regra Z), ele tenta sair da água para a margem a 6,2 m/s e foge
  pela terra. Se for encurralado a < 1,5 m por 1 s, a fumaça sai **na margem** mais próxima. Ele sempre
  foge na M1.
- **Sango puxada para a terra seca:** a mais de 4 m da água, a S1 e o mergulho ficam indisponíveis. O
  impasse vira rodear comum.
- **Ren sem a lanterna** (depois da N4): não faz a N1. Se Haruki fica em cima da lanterna, Ren luta só com a
  N2 e a N3 até pegá-la (raio de 0,8 m).
- **Gorou fincado na beira do barranco:** se o herói o leva a ser empurrado pelas pedras rolando
  (`perigos`), Gorou **não cai** (não recua), mas leva o dano das pedras. Haruki pode usar isso.
- **Hotaru sem bombas** (as 8 usadas, ou recarga interrompida por golpe): luta só com a espada curta até
  completar 1,2 s de recarga sem ser atingida.
- **Bomba que cai na água:** apaga (não explode). Na lama: explode sem fogo.
- **Lobo perto do fogo:** a vaga no anel que cai a < 3 m do fogo fica vazia. O lobo espera fora até a vaga
  girar para longe.
- **Javali sem árvore por perto:** a arena do mini-chefe (`arena r 14`) tem de ter ≥ 4 obstáculos sólidos.
  Se o desenho da missão mudar a arena, isto é um requisito para a frente de nível.
- **Rugido com o herói no ar:** pular no impacto evita o atordoamento (`p.y < 0,5` no cérebro). A Queda do
  Falcão também (`y` alto).
- **Cobra no caminho de uma luta:** o herói recuando de um duelo pode acordá-la. O bote dela não usa vaga
  (tem cérebro próprio), mas conta para a regra de vermelhos? Não: o bote é B, não vermelho.
- **H1 contra estocada não vermelha:** não sai a pisada. É esquiva comum para a frente (não pune nem
  recompensa).
- **H2 sobre golpe que não é baixo:** o chute aéreo sai, mas sem os +40 (só os 8 de dano).
- **Toque com latência alta:** a janela da H1 (0,20 s) usa a mesma flag `toque` do aparo
  (`parryWindowToque`), que dá +0,02 s.
- **Clã Shirahane:** nenhum oponente usa a pose ou as cores Shirahane (BRIEF §1). A tabela §2.4.5 não tem a
  linha, e o validador dos dados deve recusar `clan: "shirahane"` em candidatos.
- **Texto:** nenhuma regra deste documento cria texto. A zombaria de Tetsu e o murmúrio de Ren são som e
  gesto. A tela cinza do pó de Mizuchi é vinheta.

- **Saque da Bainha contra um dormente pelas costas:** o assassinato tem prioridade (morte imediata).
  Contra um dormente de frente, sai o `SB` com o dano ×1,5 de `adversarios.md` §2.6.
- **Saque Contido com dois inimigos em preparo:** vale o que tem o impacto mais próximo. Os outros seguem o
  golpe normalmente (o `SC` não é o Clarão e não faz cadeia).
- **Lâmina Invertida sem ninguém atrás:** com o analógico para trás e nenhum inimigo a ≤ 1,6 m atrás, sai o
  `L1` virado para trás (a regra antiga). A `LI` só existe com o alvo atrás.
- **Corrente de abates sem alvo a 3–7 m:** o □ sai o `L1` comum no lugar (sem investida).
- **Guarda Alta ou Baixa e o Fim do Duelo:** a postura não muda a finalização.
- **R1 segurado durante a trava:** a troca de postura não solta a trava. O toque curto (< 0,4 s) continua
  trocando ou soltando a trava, como hoje.
- **Fio que Acorda e a morte do herói:** zera.
- **Teia da aranha + candidatos Kuroha por perto:** o peso ×2 dos Kuroha contra o herói preso vale. Mas
  nunca mais de 1 atacante em preparo enquanto o herói está preso (a vaga do normal), para que a teia não
  vire morte certa.
- **Aranha pendurada sobre a água funda:** se o fio é cortado, ela cai na água e se afoga em 2 s (morte, sem
  finalização).
- **Centopeia e a trilha enfeitiçada:** a arena do chefe não pode ter entrada de névoa enfeitiçada (o
  desenho do labirinto deve garantir isso). Se o herói sair da arena por qualquer caminho, a centopeia volta
  ao centro e recupera 30% da vida por segundo (a regra de desistência de `adversarios.md` §2.6).
- **K6 com o herói dentro do anel e pulando tarde:** o aperto acerta (26). Pular no último 0,5 s sobre um
  segmento evita, e o herói cai do lado de fora.
- **Inimigos e a névoa enfeitiçada:** quem persegue o herói não atravessa a névoa enfeitiçada. Ele desiste
  (volta para casa), e o encontro não segue o herói até a outra clareira.
- **Criatura quebrada e criatura caída juntas:** a finalização escolhe a mais perto. A corrente de abates
  leva à outra.

## 5. Dependências (Dependencies)

- `design/missao1/BRIEF.md` v2 (contrato). `design/missao1/roteiro.md` ficou para a Missão 2 (só os perfis visuais valem aqui).
- `lamina-godot/data/missoes/m1_prova.json`:
  - `rivais[].luta` (base): as cadeias novas entram como `luta.cadeias`, e o ritmo como `luta.impasse`;
  - o dono é o desenho da missão.
- `lamina-godot/sim/jornada/prova.gd` (`TUNING.duelo.impasse`, `lobo`, `javali`, `urso`, `cobra`) e
  `cerebros_prova.gd` (`MONSTROS`, cérebros `aparo`, `escudo`, `lanterna`, `bomba`, `agua`): o dono é a IA. Cérebros novos da v2: `aranha` (fio, teia, queda) e `centopeia` (segmentos, fases, choque na árvore), com `MONSTROS.aranha` (70/50) e `MONSTROS.centopeia` (600/300, armor 1); estados de herói novos `preso` (teia) e `embainhado` (Saque da Bainha).
- `design/gdd/combate.md` (F3, F4, aparo, esquiva, Fim do Duelo, C.1 `render`).
- `design/gdd/golpes-combos.md` (gate `sabe()`; `FN`, `FE`, `FD`, `FC`).
- `design/gdd/sensacao-combate.md` §2.3 (P1 #4 brilho, P3 #18–#22) e §9 (R1, R3, R4, R5, R7, R11, R12).
- `design/gdd/adversarios.md` e `design/gdd/chefes.md` (faixas de números e regras de vaga, guarda e
  postura).
- Clipes: `lamina-godot/assets/personagens/clipes.json` (exportador `tools/exportar-personagens.cjs`) e
  `assets/personagens/monstros/clipes.json` (`coroas/src/lamina/exportar/monstros.js`).
- Arte: `lamina-godot/data/visual_rivais.json` (segunda lâmina de Jun, corrente de Sango, escudo de Gorou,
  lanterna de Ren, sino de Tetsu).
- Cena: `lamina-godot/game/**` (rastro por altura R7, brilho vermelho, vinheta cinza, vibração).
- **A criar:** regra de vermelhos sobrepostos (E8) e golpes `PH`/`PC` do herói na sim (J, paridade com o JS).

## 6. Critérios de aceitação (Acceptance Criteria)

**Dados e regras (teste de sim, semente fixa)**
- [ ] Todo golpe novo deste documento tem dano entre 6 e 34, e todo vermelho tem dano ≤ 34 (validador dos
      dados).
- [ ] Todo 1.º golpe de cadeia tem preparo ≥ 0,40 s, e todo vermelho tem ≥ 0,70 s. As exceções (Reiko R4,
      cobra) estão listadas no teste.
- [ ] A vida e a postura de cada rival continuam iguais às de `m1_prova.json` (o teste compara).
- [ ] Num duelo de 60 s com cada rival (semente 1), as rajadas e as pausas ficam dentro da sua linha da
      tabela E3. Nenhuma rajada passa de 4 golpes.
- [ ] Em 10 minutos de sim com 3 atacantes, nunca há dois impactos vermelhos a menos de 0,6 s (E8).
- [ ] No normal, nenhuma cadeia completa tira mais de 50 de vida, exceto D5 e U1 → U2.
- [ ] Gorou leva postura ×2,5 com o chute e ×0,5 com o corte no escudo de frente.
- [ ] O javali que bate numa árvore fica `stun` por 2,6 s e ganha 35% da postura.
- [ ] O herói no ar (`y ≥ 0,5`) no impacto do rugido não fica atordoado.
- [ ] H1: esquiva para a frente até 0,20 s antes de uma V-E dá +50 de postura no atacante. Fora da janela,
      é esquiva comum.
- [ ] H2: o chute aéreo sobre um golpe B dá +40 de postura. Sobre um golpe A ou M, dá só 8 de dano.
- [ ] H6: tocar a esquiva nos primeiros 0,6 s da queda deixa o herói de pé em 0,55 s.
- [ ] Nenhum candidato nem rival tem `clan: "shirahane"`.

**Arsenal e sequência de lutas (v2)**
- [ ] Embainhado (3 s sem inimigo a < 12 m), □ sai `SB` com preparo de 0,12 s e 20 de dano.
- [ ] `SC`: soltar o □ com um inimigo comum em preparo e o impacto dele a ≤ 0,20 s mata o inimigo. A 0,30 s,
      sai o `SB` comum.
- [ ] ○ segurado + □ sai `KG`. Num inimigo em `stagger`, ele vai a 2,6 ±0,1 m e fica `down` 1,4 s.
- [ ] □ com o analógico para trás e um lobo a 1,2 m atrás sai `LI` e acerta sem o herói virar (yaw
      inalterado ±0,05 rad).
- [ ] Depois de um abate, □ em até 0,5 s com um inimigo a 5,5 m faz o herói chegar a ≤ 1,6 m dele em 0,30 ±0,02 s.
- [ ] O 4.º abate seguido (≤ 3 s entre eles) dá dano ×1,3. Depois de 3 s sem abate, volta a ×1,0.
- [ ] R1 segurado 0,4 s cicla Média → Alta → Baixa. O toque curto só trava ou solta.
- [ ] Cada criatura quebrada ou caída tem a sua finalização (5 clipes); a da centopeia tira 90 de vida (15%).
- [ ] Aranha: cortar o fio a deixa `down` 1,6 s. A teia prende 1,5 s, e cada toque tira 0,3 s (mínimo 0,8 s).
- [ ] Centopeia: esquivar a K3 a ≤ 2 m de uma árvore grossa a deixa atordoada 2,0 s, com +90 de postura.
- [ ] Teste de jogo: em 15 min de M1, o tempo médio entre o último golpe de um encontro e o primeiro do
      seguinte fica entre 10 e 25 s (log do bot).

**Visual e sensação (captura retida em `production/qa/evidence/estilos/`)**
- [ ] Uma captura por rival mostrando a postura de guarda. A diferença de silhueta entre os 10 se vê
      parado, sem cor (teste em tons de cinza).
- [ ] Uma captura do aviso de cada golpe-assinatura ★, no quadro do preparo.
- [ ] O rastro do golpe inimigo aparece branco no A/M, âmbar no B e vermelho no V (uma captura de cada).
- [ ] Nenhum texto na tela em nenhuma captura de luta.
- [ ] Os clipes de locomoção dos rivais rodam entre 0,7× e 1,6× (log da vista), sem pé deslizando visível na
      captura de strafe.
- [ ] Teste de toque: um jogador novo vence Tetsu e Gorou em ≤ 3 tentativas usando a fraqueza (observação de
      teste de jogo, não automação).
