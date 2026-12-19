# Lâmina — jogo de ação com espada

Jogo separado do RTS, com o herói Kael (mesmo modelo 3D) num pátio de ruínas ao entardecer.
O jogador enfrenta ondas de soldados, lanceiros, um bruto, o Capitão Vermelho e, por último, o Espadachim da Névoa (também jogável direto pelo botão «Desafio: Espadachim da Névoa»). O Guardião das Dunas é um confronto à parte, pelo botão «Desafio: Guardião das Dunas».
As mecânicas foram calibradas a partir dos vídeos de referência dos jogos de samurai e de ação:
- cortes rápidos com pausa no impacto;
- aparo no instante certo;
- esquiva com invulnerabilidade;
- postura que quebra e abre a execução;
- adversários que se defendem e medem a distância;
- pulo e escalada com a mão na borda;
- câmera de três quartos no duelo.

## Jornada: A Floresta dos Antigos

Botão «Jornada: A Floresta dos Antigos» no menu. Mundo semiaberto de 400 × 450 m com relevo, rio,
cachoeira e doze locais ligados por trilhas: Caminho dos Cedros, Riacho das Pedras, Ponte do Ronin,
Templo Budista Abandonado, Clareira dos Guerreiros, Bosque de Bambu, Cachoeira Sagrada, Gruta dos
Ancestrais, Aldeia Abandonada, Acampamento dos Mercenários, Escadaria dos Espíritos e Dojo das Folhas
Vermelhas.

- **Encontros**: os inimigos esperam em casa. Veem de longe à frente e mal percebem quem chega por
  trás andando devagar; o golpe pelas costas em quem não viu é um **assassinato**. Acordados, lutam
  em grupo; se você fugir para longe, desistem e voltam curados.
- **Tipos**: bandido (chuta), lanceiro bandido e ashigaru (lança), arqueiro (mira com brilho e
  atira; a guarda defende a flecha), shinobi (kunai, fumaça e reaparece pelas costas), brutamontes
  (kanabō), samurai (guarda e contra-ataque). Cada um com traje e arma japoneses próprios.
- **Mini-chefes**: Ronin da Ponte, Monge Guardião (naginata), Mestre Ancestral (fantasma com lâmina
  de energia vermelha: esquive), Comandante Kurogane (golpe no chão em área e reforços).
  **Chefe da região**: General Silencioso, no dojo.
- **Recompensas**: caem no chão onde o chefe caiu e são pegas à mão (`G`). Armas e vestes vão para a
  bolsa; pergaminhos ensinam técnicas (Clarão, Redemoinho, Saltos do Falcão, Corte da Raiz).
- **Bolsa** (`I`/`B`/`M`): examinar, comparar com a arma equipada (▲ melhor, ▼ pior), empunhar ou
  levar na cintura, vestir; carga total com o efeito na esquiva e no fôlego; aba Mapa.
- **Fôlego** (barra verde): golpes, corrida, esquiva, pulo e guarda gastam; zerado, o herói fica
  exausto por um instante. Armas pesadas golpeiam mais devagar e cansam mais; carga alta encurta a
  esquiva.
- **Santuários** (`G`): curam, guardam o ponto de retorno e devolvem ao posto, inteiros, os grupos
  ainda não vencidos (grupo vencido fica vencido). Na morte, o herói volta ao último santuário.

## Como rodar

```bash
cd coroas
npm install
npm run lamina          # servidor de desenvolvimento; abre /lamina.html
npm run build:lamina    # versão final em dist-lamina/
node test/duelo.js      # testes da simulação (também rodam no npm test)
```

## Controles

No celular (modo horizontal) e no controle, os botões seguem o estilo do PS2.

| Ação | Teclado e mouse | Controle | Toque |
|---|---|---|---|
| Mover / correr | WASD / Shift | analógico (empurrar até o fim + L3 corre) | direcional à esquerda (até a borda corre) |
| □ Ataque | clique ou J | □ / X | □ |
| △ Forte (segurar = giro) | botão direito ou K | △ / Y | △ |
| ○ Defesa (no instante = aparo) | Q ou Ctrl | ○ / B | ○ |
| ✕ Pulo / subir na borda | F | ✕ / A | ✕ |
| Esquiva (com direção) / abaixar (parado) | Espaço ou L | L1 | L1 |
| Mira (sem alvo: centraliza a câmera) | Tab ou botão do meio | R1 / R3 | R1 |
| Chute | E | L2 | (nas combinações) |
| Cura (gasta 1 de foco) | R | R2 ou cima no direcional | Cura |
| Trocar espada / arco | C ou X | baixo no direcional ou Select | Arco / Espada |

## Combinações e golpes especiais

O jogo avisa «Novo golpe aprendido» na primeira vez que cada um sai.

| Golpe | Botões | Dano / postura |
|---|---|---|
| Corte e Pisão | □ □ | 12 + 6 / 9 + 30, o chute abre a guarda |
| Golpe Final | □ □ □ □ | 26 / 24 no quarto golpe |
| Corte Duplo | □ △ | 28 / 30, passa pela guarda |
| Redemoinho | □ □ △ ou segurar △ | 56 / 70, 360°, não se defende |
| Forte e revés | △ □ | 30 + 14 |
| Contra-Relâmpago | ○ na hora certa (ou esquiva perfeita) e □ | 26 / 40 |
| Investida da Lâmina | correndo + □ | 22 / 28, passa pela guarda |
| Queda do Falcão | ✕ e no ar □ | 34 / 40 em área no pouso |
| Salto Fendente | correndo + △ (ou △ com o alvo travado a 3–8 m, empurrando para ele) | 36 / 48, passa pela guarda: agacha, salta para a frente com a espada erguida a duas mãos sobre a cabeça (0,95 m de altura, pousa a ~1 m do alvo, até 5 m) e o corte desce em diagonal no pouso (0,44 s) |
| Salto Ascendente | ✕ logo depois de acertar um corte | 22 / 34: corte de baixo para cima que leva o corpo a 1,3 m; no alto ele continua no ar (□ = Queda do Falcão, △ = Giro Aéreo) |
| Giro Aéreo | ✕ e no ar △ (uma vez por pulo) | 18 / 20 em volta durante a volta no ar + 24 / 32 no corte horizontal ao pousar |
| Fim do Duelo | □ em quem perdeu a postura (o círculo pulsando avisa; sem a palavra «executar») | mata, +10% vida, +1 foco; dura 1,0 s com um leve retardo (80% da velocidade por 0,45 s) |
| Golpe do Clarão | □ no instante em que a lâmina inimiga vai acertar (últimos 0,16 s) | soldado e lanceiro morrem na hora; bruto perde 70 e a postura; chefe perde 60 e a postura; encadeia em até mais 3 que estejam atacando a até 7 m; +0,5 de foco por corte |
| Corte Ascendente | L1 parado (abaixar) e □ | 24 / 40, sobe de baixo para cima, passa pela guarda |
| Estocada Perfurante | L1 parado (abaixar) e △ (ou △ depois da esquiva perfeita) | 34 / 50, atravessa todos na mesma linha, não se defende |

## Arco

Inspirado no arqueiro dos vídeos de referência: o ciclo de mão na aljava, encaixe, puxada até a âncora e soltura; as flechas rápidas e quase retas; as habilidades carregadas com brilho dourado; os números de dano e o crítico no ponto fraco.
Com o arco, a espada fica guardada e o arco vem das costas para a mão esquerda (a troca leva 0,34 s).
Não há defesa com o arco: ○ vira a flecha explosiva e a esquiva (L1) continua igual.
A mira segue a câmera (ou o alvo travado com R1), e a câmera vai para perto do ombro direito enquanto o arco está tenso.

| Habilidade | Botões | Efeito |
|---|---|---|
| Tiro rápido | □ | ciclo de 0,5 s (soltura em 0,34 s), 8 de dano, flecha a 44 m/s; dá para andar a 2,4 m/s |
| Tiro Tenso | segurar △ e soltar | 15 a 42 de dano conforme a carga (cheia em 1,05 s, com brilho dourado); com mais de 60% atravessa todos em fila; mira na cabeça |
| Rajada Dourada | segurar □ (gasta 1 de foco) | carrega até 1,25 s e solta de 3 a 10 flechas seguidas, uma a cada 0,075 s |
| Tiro Triplo | □ □ △ | três flechas de uma vez, cada uma num inimigo diferente à frente (ou em leque) |
| Flecha Explosiva | ○ | estouro de 2,7 m de raio: 28 de dano e derruba quem não tem armadura; 6 flechas, +3 a cada onda |
| Tiro Aéreo | ✕ e no ar □ | cada disparo segura a queda (até 3 por pulo) |
| Chuva de Flechas | ✕ e no ar △ (gasta 1 de foco) | uma flecha sobe e 18 caem em volta do alvo durante 1 s, acompanhando-o |
| Flecha do Trovão | segurar ○ e soltar (gasta 1 de foco) | carrega até 0,9 s; o raio cai no primeiro atingido (20 a 40 de dano) e salta para até mais 3 inimigos a 5,5 m (65% do dano); todos ficam paralisados por 1,2 s; ignora escudo |
| Flecha de Veneno | □ △ | 6 de dano e envenena: 3,5 de dano por segundo durante 7 s, até 3 doses; o envenenado fica 25% mais lento, não recupera a postura e pode morrer do veneno |
| Flecha de Gelo | □ ○ (gasta 1 de foco) | atravessa a fila: congela todos a até 0,9 m do caminho e quem estiver a 2,2 m de onde ela cai; 14 de dano e 3 s congelado (bruto 2,2 s, chefe 1,4 s) |

**Dano e reações**
- Na cabeça: ×1,7 (crítico, número amarelo). Pelas costas: ×1,25.
- Flechas leves fazem tremer, mas não interrompem um ataque já começado.
- O tiro tenso faz cambalear; o bruto só cede ao tiro com a carga cheia.
- As flechas cravam no chão, nos caixotes e nos inimigos (ficam presas no corpo).

**Estados elementais**
- Paralisado (trovão): treme no lugar e não ataca nem defende.
- Envenenado: bolhas verdes e números verdes a cada 0,5 s; o veneno renova o tempo a cada dose.
- Congelado: fica preso num bloco de gelo sem se mexer e toma ×1,3 de dano; um golpe forte, chute, quebra-guarda ou flecha forte estilhaça o gelo (+14 de dano).

**Defesa dos rivais contra o arco**
- O soldado ergue o escudo ao ver o arco tenso apontado para ele e avança devagar atrás do escudo; de frente, o escudo para a flecha.
- O capitão apara as flechas com a espada.
- O lanceiro dá um passo de lado quando vê a flecha sair.
- A chuva de flechas, a explosiva, o trovão e o gelo não se defendem; o escudo de frente segura o veneno.

## Números principais (`src/lamina/sim.js`, `TUNING`)

**Corte leve**
- Impacto 0,15 s depois do aperto.
- Os 4 cortes saem em 1,0 s.
- Avanço de até 1,1 m, que nunca atravessa o alvo.

**Golpe forte**
- Impacto em 0,4 s.
- Empurra 2,6 m.

**Golpe do Clarão e abaixar** (inspirados nos vídeos de samurai)
- Clarão: apertar □ bem quando o golpe inimigo vai chegar (o brilho na arma avisa 0,36 s antes; a janela é o fim desse aviso). O tempo quase para, traços brancos cruzam a tela, Kael saca num relance e uma meia-lua dourada fecha o corte. Quem mais estiver atacando por perto leva o corte em seguida, um a um.
- Abaixar: L1 sem direção afunda o corpo e escorrega um pouco para a frente; fica 0,32 s invulnerável (não escapa das rasteiras). No começo do abaixar (0,2 s) conta como esquiva perfeita.
- Logo depois de abaixar: □ = Corte Ascendente, △ = Estocada Perfurante.

**Esquiva**
- 4 m em 0,38 s.
- Invulnerável nos primeiros 0,24 s.
- É perfeita se o golpe chega nos primeiros 0,16 s; aí vem câmera lenta e abre o contragolpe.

**Defesa**
- Aparo: apertar a defesa até 0,16 s antes do impacto.
- Defesa comum: passa 12% do dano e enche a postura do jogador.
- Golpes com brilho vermelho não se defendem.

**Golpes com pulo**
- O salto e o corte são um movimento só: a altura segue um arco roteirizado (agacha, sobe, topo, desce) e o impacto bate no instante do pouso, com rastro branco largo em meia-lua, poeira e tremor.
- Referência: os vídeos enviados (samurai correndo na água que pula e desce o corte; o giro no ar com pouso em base baixa do jogo de PS2; o passo saltado com corte baixo e depois de cima).
- Cadeia: □ → ✕ (Salto Ascendente) → △ (Giro Aéreo) ou □ (Queda do Falcão).

**Pulo e escalada**
- Pulo: v0 7,2 m/s e gravidade 24 m/s², o que dá ~1,05 m de altura e 0,6 s no ar.
- Escalada: bordas de 0,35 a 1,75 m acima dos pés, em 0,46 s do chão ou 0,34 s agarrando no ar.

**Plataformas**
- Pedra: 0,85 m.
- Caixotes: 1,0 m.
- Estrado de pedra: 1,15 m.
- Os inimigos não sobem.
- A varredura vermelha baixa do bruto pode ser pulada.

**Almas**
- Cada inimigo morto solta almas: vermelhas dão +2% de vida, azuis dão +0,1 de foco.
- As execuções soltam mais azuis.
- As almas flutuam 0,9 s e voam até o herói.

## Adversários

Cada adversário mede a distância com passos curtos (para dentro, para trás e de lado), sempre de frente.
Só 1 a 3 atacam ao mesmo tempo, conforme a dificuldade.

Quando veem o corte saindo:
- levantam a guarda (cortes leves) ou dão um passo para trás de 2,2 m;
- quem tem riposta devolve o golpe na hora;
- golpes fortes, chute e investida passam pela guarda;
- pelas costas não há defesa.

| Adversário | Vida | Postura | Guarda | Passo atrás | Riposta | Especial |
|---|---|---|---|---|---|---|
| Soldado (escudo) | 70 | 70 | 35% | 18% | 25% | — |
| Lanceiro | 60 | 60 | 15% | 40% | 20% | estocada vermelha de 3,8 m |
| Bruto | 260 | 180 | — | — | — | armadura, golpes que derrubam |
| Capitão Vermelho | 560 | 240 | 50% | 25% | 50% | investida vermelha de 5 m; abaixo de 50% fica 18% mais rápido |

## Chefe: Espadachim da Névoa

Guerreiro de roupas escuras com um cutelo gigante. Inspirado nas mecânicas de um espadachim da névoa de um jogo de luta de PS3 (vídeo de referência).
Tudo o que se ajusta (vida, dano, alcance, velocidade, duração da névoa, recargas) fica em `src/lamina/nevoa/config.js`.

| Habilidade | Como funciona | Como reagir |
|---|---|---|
| Combo de espada | corte ascendente → horizontal → revés → golpe pesado de cima (derruba, onda de choque) | esquivar ou aparar os três primeiros; o pesado deixa ~1 s de abertura |
| Avanço + corte amplo | prepara 0,5 s, avança até 13 m (rumo quase travado, para em colunas), corte vermelho de 220° | esquivar no corte; usado contra quem fica longe com o arco |
| Névoa | 8,5 s de neblina; ele some, contorna até o lado (ou as costas) e ataca | passos e preparação audíveis, marcas de passo e brilho do cutelo na tela; ~0,9 s entre o aviso e o golpe |
| Reflexo do Lago | 1 (2 na fase 2); ataque simples com preparação longa; some em 11 s | qualquer golpe ou flecha estoura o clone (sem almas) |
| Água à distância | Corrente Veloz (rápida, estreita) ou, na fase 2, onda (larga, baixa); caminho marcado no chão antes de sair | esquivar de lado; pular a onda; colunas bloqueiam a Corrente Veloz |

- **Fase 2 (abaixo de 50%):** ruge, traz névoa e clone juntos, golpes 10% mais rápidos e rasteira giratória no combo (pular ou esquivar; abaixar não serve).
- **Defesa dele:** cortes leves não o fazem recuar; pesados, chute e tiro tenso sim. O cutelo bloqueia flechas de frente às vezes. Quem só martela leva um revés rápido depois de 4 golpes seguidos.
- **Fim do Duelo nele:** tira 15% da vida em vez de matar. O Golpe do Clarão faz cambalear, com 10 s de intervalo.
- **Derrota:** recompensa única por confronto (vida e foco cheios e uma chuva de almas). Clones estouram e a névoa se desfaz.
- **Sons:** com o som de combate desligado, só os passos e a preparação dele na névoa continuam tocando.

Arquivos separados para trocar depois por um modelo definitivo:
- `src/lamina/nevoa/config.js`: números;
- `src/lamina/nevoa/brain.js`: lógica e estados;
- `src/anim/NevoaClips.ts`: animações;
- `src/lamina/nevoa/cleaver.js`: a arma;
- `src/lamina/nevoa/view.js`: névoa, água e avisos.

## Chefe: Guardião das Dunas

Confronto independente (botão «Desafio: Guardião das Dunas» na tela inicial). Inspirado em mecânicas de controle de areia. O corpo faz gestos calmos e contidos (braços cruzados, mão erguida, punho fechando); quem faz a ação é a areia.
Números em `src/lamina/dunas/config.js`.

| Habilidade | Como funciona | Como reagir |
|---|---|---|
| Areia protetora (sempre ativa) | fitas de areia giram em volta dele o tempo todo; quando um golpe ou flecha vai acertar, de qualquer lado, a areia sobe do chão naquele ponto e barra (sem dano). Cada bloqueio gasta a reserva (corte 25, forte 48, chute 40, flecha 11, flecha forte 28); ela volta sozinha 1,6 s depois do último bloqueio | insistir: com a reserva zerada, a areia cai («A areia caiu!»), ele cambaleia e fica 4 s aberto; depois a areia volta em 70%. Também fica aberto enquanto se recupera de uma habilidade |
| Onda de areia (ataque normal) | rápida: a mão desce ao lado e varre para a frente (0,28 s); uma onda baixa corre rente ao chão (12,5 m/s) até o jogador e sobe sobre ele (7 de dano, só empurra, não derruba); recarga de 1 s; de longe corrige a rota, a menos de 5 m segue reta | esquivar rolando através dela ou de lado; depois de cada onda ele fica 0,55 s aberto |
| Escudo de Areia (reação rara) | a areia corre para a frente e sobe numa parede curva (0,4 s), segura 0,8 s e cai de cima para baixo; barra golpes e flechas só no setor da frente (130°), com amassado e grãos onde bate | dar a volta (as costas ficam abertas) ou esperar cair: depois dele, 1 s exposto |
| Rajada de Areia | mão erguida; 6 esferas sobem pelos ombros e ficam em arco atrás dele; saem em 3 pares (0,9 s de preparação, 0,25 s entre pares), cada par mirando onde o jogador está naquele instante, em linha reta | correr de lado entre os pares; cada esfera acerta uma vez e desmancha ao bater |
| Abraço das Dunas + Aperto Final | braço estendido; dois braços de areia correm pelo chão até mãos com dedos, que vêm dos lados e fecham (perseguem devagar); se pegar, casulo sobe, pausa, ele fecha o punho: dano definido (40), sem matar | sair de lado antes de fechar; preso, os controles voltam quando o casulo racha |
| Maré de Areia | pés plantados, mãos juntas, o chão treme e marca a faixa (1,8 s); a direção trava na metade; a onda larga com crista enrolada avança desabando e espalha | correr para fora da faixa (9 m de largura): a saída lateral dá tempo |
| Duplo de Areia | um monte vira corpo em ~1 s, um por vez; avança enquanto o verdadeiro desliza para o lado; golpe de braço com preparação visível; tom de areia mais claro | uma flecha ou um corte desfaz (sem almas): o ponto atingido rompe, o resto desmorona e a areia fica no chão |

- **Ritmo:** de perto (menos de 6,5 m) ele luta no básico: onda rápida, decidindo a cada 0,2–0,45 s, e a areia protetora; quase não recua. As técnicas (rajada a partir de 6 m, abraço a partir de 5,5 m, tsunami a partir de 6,5 m, clone) ficam para quando há distância. O Escudo de Areia (parede) virou reação rara (recarga 12 s). Cada habilidade termina a recuperação antes da próxima (escudo também). Longe: rajada, caixão, tsunami e clone. Perto: onda e defesa.
- **Defesa:** além da areia protetora, conjurando, golpes não o interrompem (só a quebra de postura). Fim do Duelo tira 15%. Abaixo de 50% de vida as recargas ficam 25% mais curtas.
- **Na captura:** nada mais ataca; o jogador sai sem poder ser atingido por um instante. Se o chefe for interrompido ou morrer, o casulo solta na hora.
- **Derrota:** recompensa única; esferas, ondas, mãos, casulo e clones somem.

Arquivos (trocáveis por um modelo definitivo):
- `src/lamina/dunas/config.js`: números;
- `src/lamina/dunas/brain.js`: estados e colisões (a parede, as esferas, as mãos e a onda acertam onde aparecem);
- `src/anim/DunasClips.ts`: animações provisórias (prefixo `du`);
- `src/lamina/dunas/view.js`: a areia no estilo do anime. Um material de cel shading com faixas claras e escuras que correm no sentido do fluxo, grão fino e bordas que esfarelam (nada de superfícies lisas), aplicado a fitas e massas que se deformam a cada quadro: fitas girando em volta dele, a areia subindo onde o golpe bate, parede, esferas, braços com dedos, casulo, ondas e monte do clone. Mais grãos soltos e nuvens de poeira macias nos impactos. A própria superfície ondula em calombos que escorrem (relevo no material), e os contornos (topo da parede, crista das ondas, a areia que sobe na defesa) se abrem em línguas irregulares. Referência: cenas do anime (areia que escorre, fitas em volta do corpo, defesa que sobe sozinha no ponto do golpe, poeira em “couve-flor”).
- Teste direto: botão na tela inicial ou, no console, `__lamina.start("dunas")` e `__lamina.forceDunas(world, chefe, "surge" | "shield" | "blast" | "coffin" | "tsunami" | "clone")`.

## Chefe: General Silencioso

Confronto independente (botão «Desafio: General Silencioso» na tela inicial). Inspirado no estilo de um samurai veterano de anime e jogos de luta: velho general de poucas palavras, que luta com a katana na bainha e saca só no instante do corte (iaijutsu). Não fala nem provoca. Quando o corte acerta, a tela fica em tinta preto e branco até o clique da lâmina voltando à bainha.
Números em `src/lamina/general/config.js`. Vida 1350, postura 700.

| Técnica | Como funciona | Como reagir |
|---|---|---|
| Postura de saque | agacha, pé direito à frente, mão no cabo; a zona (2,6 m) aparece no chão. Quem entra de frente leva o contra-saque (20 de dano) antes de terminar o golpe. Na postura ele apara qualquer golpe de frente e devolve na hora | não entrar de frente: esperar ou dar a volta (ele gira devagar). Pelas costas o golpe entra e ele salta para longe. Flecha também serve, mas ele corta as que vêm de frente |
| Combos rápidos | saque horizontal, revés, corte subindo, corte descendo (pesado) e estocada (vermelha, impossível de aparar, derruba). Entre os golpes devolve a lâmina à bainha com um clique | aparar os brancos no tempo; na estocada vermelha, esquivar de lado |
| Aparo com a lâmina | parado ou circulando, apara parte dos cortes leves (45%) e menos os pesados (25%); cada choque o faz «ler» o seu ritmo (aparar sobe até +36%; volta a cair com o tempo ou quando um golpe forte o surpreende). Às vezes devolve logo (riposta) | variar: o **chute abre a guarda** (ele cambaleia); golpes fortes e o Golpe do Clarão quebram a leitura |
| Corte de flechas | de frente corta parte das flechas no ar (intervalo de 0,45 s; na postura, todas) | atirar pelas costas ou logo depois de um corte |
| Iai — travessia | pose baixa com brilho no cabo (0,6 s, preparação vermelha); atravessa o campo a 32 m/s e para do outro lado de costas. Quem estava no caminho fica **marcado** e o dano (30, derruba) só vem no clique da bainha | esquivar rolando de lado bem na saída (o rolamento passa por dentro dele sem dano); pular também passa por cima |
| Corte à distância | saca de longe e lança um arco de ar baixo e largo (15 de dano); na fase 2 são três em leque | bloquear ou sair da linha |
| Salto | salta até 2,5 m e corta no pouso (área, 22 de dano). Depois de ser atingido salta para trás e retoma a postura de longe | sair da área ou bloquear; o recuo dele abre espaço para iai e corte à distância |
| Fase 2 e Corte Final | com metade da vida faz uma pausa, mais rápido (14%) e com recargas menores. Corte Final: três travessias seguidas, as marcas somam e explodem juntas no clique (3 × 14) | as mesmas esquivas, três vezes |

- **Ritmo:** de perto luta no básico (combos curtos, aparo e riposta, clique da bainha). A postura de saque, o iai, o corte à distância e o salto ficam para quando há distância, quase sempre depois de saltar para trás.
- **Ao receber dano:** golpes leves não o derrubam (armadura pesada e postura firme); durante iai, Corte Final e salto não é interrompido. Pesados, chute e postura quebrada o fazem cambalear; o Fim do Duelo tira 12% e ele se levanta. O Golpe do Clarão o abala uma vez a cada 16 s.
- **Derrota:** ajoelha apoiado na espada; recompensa única; arcos em voo somem.

Arquivos (trocáveis por um modelo definitivo):
- `src/lamina/general/config.js`: números;
- `src/lamina/general/brain.js`: estados, aparo, corte de flechas, travessia com marca, arcos, salto e fase 2;
- `src/lamina/general/katana.js`: katana curva (hamon, tsuba, cabo trançado) e bainha;
- `src/anim/GeneralClips.ts`: animações (prefixo `gn`): postura de saque, saques, volta à bainha, travessia, salto, aparo, dano, quebra e morte;
- `src/lamina/general/view.js`: espada que alterna entre a mão e a bainha (desliza pelo eixo da bainha no saque e na volta), a mão presa ao cabo, zona da postura, rastro da travessia, marca do corte, tinta preto e branco, arcos e faíscas.
- Teste direto: botão na tela inicial ou, no console, `__lamina.start("general")` e `__lamina.forceGeneral(world, chefe, "combo" | "stance" | "iai" | "final" | "flash" | "leap" | "backleap" | "phase2")`.

## Câmera

- **Padrão:** um pouco alta e afastada, quase centrada no herói (estilo PS2).
- **Corrida:** vem devagar para trás do herói. Se ele corre de frente para a câmera, ela não gira.
- **Direcional:** enquanto está apertado, o rumo não muda quando a câmera gira sozinha.
- **Duelo** (um adversário perto): vira para três quartos de lado com uma zona morta larga, para não perseguir cada passo do adversário.
- **R1 / Mira sem alvo:** volta para trás do herói.
- **Execução:** plano lateral com tarjas de cinema, rápida (1,0 s).
- No pulo e na escalada, acompanha a altura.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `src/lamina/sim.js` | simulação determinística (sem renderização; testável em Node) |
| `src/lamina/main.js` | renderização, câmera, HUD, falas e placas dos adversários |
| `src/lamina/arena.js` | o mapa |
| `src/lamina/fx.js` | rastro da lâmina, sangue em névoa no corte (estilo PS2), brilho em estrela, poças debaixo dos corpos, faíscas, almas e sons (os de combate estão desligados por enquanto: `Sound.muted`) |
| `src/lamina/input.js` | teclado, mouse, controle e toque |
| `src/lamina/bot.js` | robô que joga as partidas dos testes |
| `src/anim/BladeClips.ts` | animações novas (corte 3, forte, giro, chute, aparo, execução, corrida, escalada, golpe aéreo, as do arco e as dos inimigos) |
