---
status: draft
date: 2026-12-19
author: game-designer (Claude)
approved-by: pendente
system: habilidades
data: lamina-godot/data/balanco/habilidades.json
---

# Habilidades, níveis e técnicas elementais — Lâmina: Jornada Samurai

## 1. Visão geral (Overview)

O herói começa **só com a espada e sem nenhuma técnica**: anda, corre, pula, dá o corte leve e o
forte, defende (com aparo no tempo certo), esquiva e executa quem perdeu a postura. **Todo o resto se
aprende.** As fontes são duas:
- os **pergaminhos**, achados no mapa ou deixados por chefes, que dão o **direito** de aprender;
- a **experiência** (XP), que dá **níveis**. Cada nível dá **pontos** para **melhorar** as técnicas
  (ranks 1 → 2 → 3).

Quem ensina de fato é o **Mestre Rokan**, um velho espadachim que aparece em alguns santuários, até
morrer na Fase 4. Cada técnica nova e cada rank passa por um **treino curto**: um desafio de 20 a 60 s
com bonecos ou um parceiro de treino, dentro da própria simulação. Depois da morte de Rokan, o treino
vem das páginas do **Último Pergaminho**, com os recrutas como parceiros (§2.9).

As técnicas ficam em quatro ramos:
- **Espada:** os golpes que já existem.
- **Arco:** as flechas que já existem. O **arco só chega na Fase 1**, pelas mãos da Suzu.
- **Machado** (novo): os golpes do Racha-Cedro, que Iwao entrega e ensina na Fase 2 (§2.3b).
- **Elementos:** cinco Caminhos novos. Gastam a **Essência**, uma energia interior que todos têm mas
  poucos sabem usar. A barra da Essência fica **selada** até o herói despertá-la num momento da história
  (`historia.despertar`). Cada Caminho tem também uma técnica de **Canalização**, que põe o elemento
  na arma da mão (§2.4b).

No toque, o HUD cresce com o herói: o seletor de flecha surge com o arco, e os 3 espaços de técnica,
com o despertar. O portão técnico é a função `sabe(w, key)` de `lamina-godot/sim/sim.gd`.

As referências de conceito (poderes elementais de anime, jogos de samurai) servem só para a sensação.
Nenhum nome, termo, gesto de mão ou ícone vem delas. A conjuração é sempre um **kata com a lâmina ou
com o arco** (o herói traça o golpe no ar), nunca um gesto de mão.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 Aprender, melhorar e pontos

Uma técnica passa por três estados: **desconhecida** → **disponível** (pergaminho lido ou lição
liberada) → **aprendida no rank 1, 2 ou 3** (treino vencido, ou «Aprender só lendo»).

| Regra | Valor |
|---|---|
| Ficar disponível | ler o pergaminho, ou chegar ao nível pedido de uma **lição do mestre** (§2.2). Aviso: o ícone de pincel pisca no canto da tela por 2 s (sem texto na luta); a bolsa mostra «Técnica disponível» |
| Aprender (rank 1) | passar no treino do mestre (§2.9). Não custa ponto. Depois de 2 falhas, pode **Aprender só lendo** (§2.9) |
| Rank 2 | 1 ponto + treino de rank |
| Rank 3 | 2 pontos + treino de rank, com o herói no nível ≥ 8 |
| Quando o ponto é gasto | só quando o treino é vencido |
| Pontos | +1 por nível; +1 extra por chefe de fase vencido pela primeira vez |
| Onde | até a morte de Rokan (F4): com ele, nos santuários marcados (`fases.md` §2.6). Depois: opção «Último Pergaminho» em qualquer santuário e no esconderijo (§2.9). Sempre fora de combate |
| Redistribuir pontos | com o mestre (depois, no Último Pergaminho): a 1ª vez é grátis, depois `100 × n` moedas (n = vezes já feitas). Os ranks voltam a 1 sem treino novo |
| Nível máximo | 20 |
| Morte | não perde XP, pontos, pergaminhos nem técnicas (volta ao último santuário, como hoje) |

### 2.2 Ramo Espada

O ramo usa as chaves de `TUNING.moves`. Em `TECNICAS`
(`coroas/src/lamina/jornada/dados/equipamentos.js`), a técnica `basico` de hoje (10 golpes, `inicial:
true`) se divide em **Base** e quatro **lições do mestre**. As técnicas de pergaminho não mudam.

| Técnica | Golpes (chaves) | Como fica disponível | Rank 2 | Rank 3 |
|---|---|---|---|---|
| **Base** | `L1`, `H`, `K` (chute solto, que abre a guarda); mover, correr, pular, escalar; defesa e aparo; esquiva e abaixar; Fim do Duelo | Prólogo (`fases.md` §2.6) | — | — |
| Corrente de Cortes | `K1 L2 L3 L4` (□□ Corte e Pisão, □□□□ Golpe Final, △□ Forte e Revés) | lição, nível 2 | dano dos cortes leves ×1,1 | fôlego dos cortes −15% |
| Corte Duplo | `H2` (□△, passa pela guarda) | lição, nível 3 | — | — |
| Investida da Lâmina | `R` (correndo + □) | lição, nível 3 | — | — |
| Contra-Relâmpago | `C` (□ depois do aparo ou da esquiva perfeita) | lição, nível 4 | — | — |
| Golpe do Clarão | `issen` | pergaminho, F1, Monge Guardião | janela 0,16 → 0,19 s | até 4 cortes encadeados; +0,7 foco/corte |
| Redemoinho | `HC` | pergaminho, F1, altar do bambu | dano 56 → 66 | carga mínima 0,42 → 0,32 s |
| Saltos do Falcão | `JF JA JG P` | pergaminho, F1, crista da paliçada | Salto Fendente até 6,5 m | Queda do Falcão: raio 2,6 → 3,4 m |
| Corte da Raiz | `U T` | pergaminho, F1, templo | invulnerável no abaixar 0,32 → 0,38 s | Estocada Perfurante 34 → 44 |

As lições não têm rank (só a Corrente tem); cada uma é um treino só.

**Decisões**
- **O Fim do Duelo é Base**, ensinado como a última lição do Prólogo. Ele é a recompensa do sistema de
  postura (pilar «O corte tem peso»): sem ele, quebrar a postura seria só um atordoamento, e o
  jogador não entenderia para que serve a postura na Fase 1.
- **O chute solto é Base** porque o Prólogo o ensina (o boneco que gira o escudo, `roteiro.md` §5).
  O Corte e Pisão (□□), que o encadeia num corte, fica na Corrente.
- **No Prólogo, «golpe leve em sequência»** são cortes `L1` repetidos: sem a Corrente, cada □ recomeça
  em `L1`.
- **O aparo é Base. O Contra-Relâmpago se aprende.** Aparar salva a vida desde o primeiro minuto; o
  contragolpe é o prêmio de quem já domina o aparo.
- **Toda a espada fica disponível na Fase 1**: as lições pelos níveis 2–4, os pergaminhos pelo mapa. A
  espada é o centro do combate, e o kit completo precisa estar na mão antes dos chefes mais duros.
  Daí em diante, a espada cresce só por ranks.

**Bloqueio total até aprender.** Hoje, no código, o Redemoinho e a Estocada Perfurante já saem por
combinação, sem o pergaminho (`combate.md` §4). Na jornada, **toda** entrada de um golpe avançado
passa por `sabe()`. Sem a técnica, sai o golpe básico da tabela, e o jogo não avisa «Novo golpe»:

| Golpe travado | Entradas que precisam checar `sabe()` | Sem a técnica sai |
|---|---|---|
| Redemoinho `HC` | segurar △ (já checa); □□△ e □□□△ (`K1.nextH`, `L3.nextH = HC`) | `H` (forte) |
| Estocada Perfurante `T` | abaixar + △; △ depois da esquiva perfeita (`counterT`); `U.nextH = T` | `H` |
| Corte Ascendente `U` | abaixar + □ (já checa) | `L1` |
| Salto Fendente `JF` | correndo + △; △ com alvo travado a 3–8 m (já checa) | `H` |
| Salto Ascendente `JA` | ✕ depois de acertar um corte (já checa) | pulo comum |
| Giro Aéreo `JG` / Queda do Falcão `P` | no ar, △ / □ (já checam) | nada (o comando é ignorado) |
| Golpe do Clarão `issen` | □ na janela (já checa) | `L1` |
| Corrente de Cortes `K1 L2 L3 L4` | □ depois de um corte (`L1.next`, `K1.next`, `L3.next`); □ depois do forte (`H.next`) | a sequência recomeça em `L1` |
| Corte Duplo `H2` | □△ (`L1.nextH`) | `H` |
| Investida `R` | correndo + □ | `L1` |
| Contra-Relâmpago `C` | □ com `counterT > 0` | `L1` |

Fora da jornada (Desafios), `sabe()` devolve true e tudo fica como no JS.

### 2.3 Ramo Arco

**O herói começa sem arco.** Antes de obtê-lo:
- o botão Arco/Espada não aparece;
- todo o ramo Arco fica indisponível;
- `sabe(w, "arco.*")` devolve false;
- pergaminhos e flechas de arco achados ficam guardados, com o aviso «Você ainda não tem um arco».

**Como o arco chega** (cena em `design/narrative/roteiro.md` §5):
1. Na **Fase 1**, logo depois de vencer o **Ronin da Ponte** (na trilha principal, `fases.md` §2.2),
   **Suzu**, a caçadora, aluna de arco do mestre, atira uma flecha da outra margem.
2. Ela entrega o **Arco do Grou**, que era do Mestre Rokan (`unica: true`, não se vende).
3. No santuário mais perto, ela faz a **Lição do Arco** (§2.9). Vencida a lição (ou lida, §2.9), o
   herói ganha `arco.base` (tiro rápido, tenso e aéreo) e grava `historia.arco`.

Isso põe o arco a ~5–8 min do começo da Fase 1, depois de o jogador ter usado a espada sozinha nos
primeiros grupos, e antes dos Arqueiros do Kurogane nas encostas. **Suzu ensina as técnicas do arco**
onde está (F1, F2, F4, F5). Na F3, o Mestre Rokan faz esses treinos (`fases.md` §2.6).

Hoje todas as flechas existem desde o início (`arco.md` §1, lacuna). Na jornada (`w.rules.tecnicas`),
cada uma passa a ter chave própria, pergaminho e treino.

| Técnica | Chave | Começa? | Onde se acha | Gasta | Rank 2 | Rank 3 |
|---|---|---|---|---|---|---|
| Fundamentos do Arco (rápido, tenso, aéreo) | arco.base | não | F1, Ponte do Ronin: Lição do Arco com a Suzu | — | tenso: dano máx. 42 → 48 | tenso: dano máx. 54; atravessa a partir de 50% |
| Flecha de Veneno | arco.veneno | não | F1, Aldeia Abandonada | 1 flecha de veneno | até 4 doses | 4,5 de dano/s por dose |
| Tiro Triplo | arco.triplo | não | F1, Acampamento dos Mercenários | — | 14 de dano | 5 flechas |
| Flecha de Gelo | arco.gelo | não | F2, palafita do pântano (ofício da Suzu, «gelo das grutas frias») | 1 flecha de gelo | estouro 2,2 → 2,8 m | 3,8 s congelado (chefe 1,8) |
| Rajada Dourada | arco.rajada | não | F2, Capitão Vermelho | 1 foco | até 13 flechas | carga cheia 1,25 → 0,95 s |
| Flecha Explosiva | arco.explosiva | não | F3, farol em ruínas | 1 flecha explosiva | raio 2,7 → 3,2 m | dano 28 → 38 e deixa **Queimado** |
| Chuva de Flechas | arco.chuva | não | F3, Monge do Sal | 1 foco | 24 flechas | raio 2,6 → 3,4 m |
| Flecha do Trovão | arco.trovao | não | F4, mosteiro | 1 foco | salta para até 4 | paralisa 1,2 → 1,6 s |

- **A Flecha de Gelo é do arco, não do Caminho da Maré.** É um ofício da Suzu: a flecha é criada com
  Cristal de Geada e não usa Essência. Por isso ela pode vir (F2, palafita) antes do Caminho da Maré
  (F2, chefe), e não exige `historia.despertar`.
- **Munição:** veneno, gelo e explosiva gastam as **flechas especiais criadas** (`inventario-criacao.md`).
  A flecha de gelo, na jornada, deixa de gastar foco: o custo dela passa a ser a munição. Ao ler o
  pergaminho, o herói ganha 5 flechas daquele tipo.
- **Foco** continua pagando Rajada, Chuva, Trovão e a Cura.
- **Fôlego: todo tiro cansa** (decisão do usuário). Hoje `FOLEGO.arco 6` existe e não é cobrado
  (`arco.md` §2.1). Na jornada, com `w.rules.folego`, cada tiro gasta fôlego na **soltura**:

| Tiro | Fôlego | Tiro | Fôlego |
|---|---|---|---|
| Rápido | 6 | Flecha de Veneno | 10 |
| Aéreo (cada) | 6 | Flecha de Gelo | 12 |
| Tenso | 8 + 6 × carga (8–14) | Flecha Explosiva | 14 |
| Tiro Triplo | 12 | Flecha do Trovão | 16 |
| Rajada Dourada | 6 + 2 por flecha (12–26) | Chuva de Flechas | 18 |

  Sem fôlego, o tiro não sai (`semFolego`), como acontece com os golpes. Puxar e segurar a corda não
  gasta nada; só a soltura gasta.
- **Seletor de flecha:** com o arco, ○ dispara a **flecha especial selecionada** (veneno, gelo ou
  explosiva). Segurar ○ continua sendo o Trovão (decisão aos 0,28 s). Na jornada, os atalhos □△
  (veneno) e □○ (gelo) ficam desligados, para não gastar munição sem querer; □△ sai Tiro Tenso. Nos
  Desafios (fora da jornada) tudo fica como no JS, por causa da paridade.

### 2.3b Ramo Arma: Machado (novo, a implementar)

Só o que a história pede (`roteiro.md` §4.5, §7.2): Iwao entrega o machado e ensina o básico. A arma,
os golpes e os números estão em `equipamento-folego.md`, seção «Machado».

**Como o machado chega**
1. Na **Fase 2**, depois do primeiro grupo de trabalhadores libertos nas palafitas, Iwao entrega o
   **Racha-Cedro**: «Espada corta gente. Isto corta o que prende gente.» Grava `historia.machado`.
2. No santuário das palafitas, Iwao faz a **Lição do Machado** (o mesmo modelo de treino de §2.9).
3. Antes de `historia.machado`: o machado não aparece no anel de armas e `sabe(w, "machado.*")` é false.

| Técnica | Chave | Golpes | Como fica disponível | Treino (Iwao) | Rank 2 | Rank 3 |
|---|---|---|---|---|---|---|
| Fundamentos do Machado | `machado.base` | `XL1 XL2 XL3 XH` (a Fenda do Cedro `XS` é o especial da arma e sai sempre, como os outros especiais) | `historia.machado` (F2) | «Não brigue com a madeira. Ache a veia dela.» Quebrar 3 paliçadas com golpes fortes e tirar o escudo de 2 bonecos (45 s) | fôlego dos golpes do machado −10% | a Fenda do Cedro vale 4 pontos de obstáculo (quebra uma barricada sozinha) e derruba quem não tem armadura |

- **Sem `machado.base`** (treino pulado e ainda não lido): com o machado na mão, só sai `XL1` e `XS`
  (□ repete `XL1`, △ sai `XL1`). O «Rachar» de contexto funciona, para a exploração não travar.
- **Depois da F2**, os ranks do machado se treinam com Iwao no esconderijo, ou com o Último Pergaminho
  com Iwao de parceiro (§2.9).
- **Não há mais técnicas de machado** por enquanto. Um ramo maior fica para quando o usuário pedir.

### 2.4 Ramo Elementos: os cinco Caminhos (15 técnicas)

Cada elemento tem **o seu próprio conjunto de 3 técnicas**, sempre com os mesmos três papéis:
- **(a) básica:** um ataque, a primeira a ser aprendida (vem com o pergaminho do Caminho);
- **(b) controle, defesa ou utilidade;**
- **(c) suprema:** custo alto, recarga longa e um instante de cinema;
- **(d) canalização** (nova): o elemento entra na arma da mão por alguns segundos (§2.4b).

As técnicas (b) e (c) têm pergaminhos próprios, achados em fases seguintes (`fases.md` §2.3). Toda
técnica se aprende com um treino: com o Mestre Rokan até a F4, depois com o Último Pergaminho (§2.9).

| Caminho | Elemento | Cores | Pictograma (pincel, original) | (a) básica | (b) controle / defesa | (c) suprema |
|---|---|---|---|---|---|---|
| Caminho da Ventania | Vento | verde-pálido, branco | três traços curvos | Foice do Vendaval | Olho do Tufão | Dança dos Mil Ventos |
| Caminho da Maré | Água / Gelo | turquesa, branco-gelo | onda com ponta cristalina | Lança de Maré | Jardim de Geada | Inverno da Grande Onda |
| Caminho da Brasa | Fogo | laranja, vermelho, fagulhas amarelas | chama de duas línguas | Leque de Brasas | Serpente Rubra | Sol Caído |
| Caminho da Rocha | Terra | ocre, cinza, rachaduras âmbar | montanha de três picos | Punho da Montanha | Muralha de Xisto | Coração da Montanha |
| Caminho do Trovão | Raio | roxo-azulado, branco elétrico | ziguezague dentro de um círculo | Garra Relampejante | Teia Relampejante | Céu Partido |

**Como ler as tabelas abaixo.**
- Os valores são do rank 1, antes dos multiplicadores de §3 H4. O rankK (×1,0 / 1,2 / 1,4) vale
  sempre nas técnicas que causam dano; a coluna «Rank 2 / Rank 3» lista o **extra**, que soma por cima.
- «Essência · recarga · conjura» é o custo, o tempo até poder usar de novo e o tempo até a soltura.
- A coluna «Visual» é a direção para a animação e os efeitos. O kata é **sempre com a espada**, nunca
  com gestos de mão.

#### Caminho da Ventania (Vento)

| Técnica | Visual | Forma · dano/postura · estado | Essência · recarga · conjura | Treino | Rank 2 / Rank 3 |
|---|---|---|---|---|---|
| **(a) Foice do Vendaval** | corte horizontal largo; a lâmina solta uma meia-lua de ar verde-pálido com folhas presas | projétil de 14 m a 24 m/s, 2 m de largura, atravessa · 18 / 14 · — · corta flechas e kunais inimigas no caminho; sai no ar | 20 · 5 s · 0,3 s | Cachoeira Sagrada: destruir 3 kunais rombudas lançadas pelo mestre a 12 m e derrubar os 3 bonecos atrás delas (45 s) | alcance 18 m / duas foices em V |
| **(b) Olho do Tufão** | lâmina girada acima da cabeça e cravada no chão; um redemoinho cinza-esverdeado de 3 m suga folhas e poeira | ponto a até 8 m, raio 3 m, 2 s · 6 a cada 0,5 s / 4 · puxa para o centro; quem está lá dentro não ataca. Armadura e chefe não são puxados: só freiam 40% | 45 · 20 s · 0,5 s | puxar 3 parceiros espalhados e acertar os 3 com um só golpe (40 s) | raio 3,5 m / dura 3 s |
| **(c) Dança dos Mil Ventos** | Haruki embainha, some num rastro de vento branco e reaparece de inimigo em inimigo; 6 cortes verdes cruzam o ar; termina embainhando com um estalo | até 6 inimigos a até 12 m, um a cada 0,12 s, herói invulnerável · 40 / 40 em cada · — · cinema 1,0 s | 90 · 50 s · 0,4 s | com 6 parceiros atacando ao mesmo tempo, sair pela Dança sem ser tocado e acertar os 6 (45 s) | 8 alvos / se matar 3 ou mais, devolve 20 de Essência |

#### Caminho da Maré (Água / Gelo)

| Técnica | Visual | Forma · dano/postura · estado | Essência · recarga · conjura | Treino | Rank 2 / Rank 3 |
|---|---|---|---|---|---|
| **(a) Lança de Maré** | estocada a fundo; um jato d'água turquesa em espiral sai da ponta da espada | linha de 9 m × 0,6 m · 16 / 30 · empurra 3 m; interrompe o ataque; **estilhaça** o congelado | 25 · 6 s · 0,35 s | palafitas (F2): empurrar 3 bonecos da beira para a água (45 s) | atravessa a fila toda / o primeiro atingido fica **Congelado** 0,8 s |
| **(b) Jardim de Geada** | espada cravada de ponta no chão; flores de gelo branco-azuladas brotam num círculo e se fecham num bloco | círculo de 3,5 m num ponto a até 10 m; aviso de 0,6 s no chão · 12 / 12 · **Congelado** 3 s (armadura 2,2; chefe 1,4), como a flecha de gelo | 50 · 18 s · 0,5 s | congelar 3 parceiros de uma só vez (40 s) | raio 4,2 m / congelado +0,8 s |
| **(c) Inverno da Grande Onda** | Haruki ergue a espada com as duas mãos; atrás dele sobe uma onda de 6 m, verde-escura de crista branca, que desaba à frente e vira gelo no instante em que toca os inimigos | faixa frontal de 10 × 8 m · 45 / 60 · empurra 4 m, derruba (menos chefe) e **Congelado** 2,5 s (chefe 1,2) · cinema 0,8 s | 90 · 55 s · 0,9 s | 5 parceiros avançam numa fila larga: congelar todos antes que cheguem (45 s) | faixa de 12 m / estilhaçar quem ela congelou dá +50% de estilhaço |

#### Caminho da Brasa (Fogo)

| Técnica | Visual | Forma · dano/postura · estado | Essência · recarga · conjura | Treino | Rank 2 / Rank 3 |
|---|---|---|---|---|---|
| **(a) Leque de Brasas** | corte em leque da esquerda para a direita; a lâmina deixa um véu de fagulhas laranja que se abre em cone | cone de 6 m e 70° · 24 / 20 · **Queimado** 4 s | 30 · 8 s · 0,45 s | santuário enterrado (F3): acender 5 lanternas de pedra espalhadas com só 2 Leques (40 s) | Queimado 5 s / cone de 7,5 m |
| **(b) Serpente Rubra** | a ponta da espada risca o chão; uma linha de fogo vermelho corre em zigue-zague como uma cobra e deixa um muro baixo de chamas | linha de 12 m × 1,2 m a 16 m/s · 30 / 25 · ignora escudo; **Queimado**; o rastro fica 3 s (6 de dano/s) e os inimigos **não o atravessam** (contornam) | 40 · 14 s · 0,4 s | impedir por 10 s que 4 parceiros cheguem até o mestre (45 s) | rastro de 5 s / largura 1,8 m |
| **(c) Sol Caído** | espada erguida ao céu; um globo de fogo branco-alaranjado se forma acima e desce sobre Haruki, explodindo num anel | círculo de 4,5 m em volta do herói, depois de 0,9 s de carga (vulnerável) · 60 / 60 · derruba; **Queimado** 6 s · cinema 0,6 s na explosão | 80 · 45 s · 0,9 s | aguentar a carga com 3 parceiros atacando (aparar ou esquivar antes de carregar) e pegar os 3 (45 s) | raio de 5,5 m / carga de 0,6 s |

#### Caminho da Rocha (Terra)

| Técnica | Visual | Forma · dano/postura · estado | Essência · recarga · conjura | Treino | Rank 2 / Rank 3 |
|---|---|---|---|---|---|
| **(a) Punho da Montanha** | golpe de cima para baixo, com o pomo da espada contra o chão; 4 pilares de pedra ocre irrompem em linha | 4 pilares em linha até 8 m (um a cada 2 m, 0,08 s entre eles) · 26 / 45 · derruba quem não tem armadura; passa pela guarda; **estilhaça** o congelado | 35 · 10 s · 0,4 s | duna do farol (F3): derrubar 4 bonecos com escudo, numa fila torta, com 1 Punho, depois de se alinhar (40 s) | 5 pilares até 10 m / derruba também com armadura (menos chefe) |
| **(b) Muralha de Xisto** | mão livre espalmada no chão e lâmina de lado; uma parede de lajes cinza sobe, rachando a terra | parede de 5 × 2 m a 2 m à frente, 6 s, 120 de vida · — · bloqueia a passagem e os projéteis (flechas, dragão d'água, onda e rajada de areia, corte à distância do General) | 40 · 22 s · 0,45 s | atrás da muralha, não levar nenhuma das 10 flechas de 3 arqueiros de treino (30 s) | 180 de vida / dura 9 s e, ao cair, empurra 2 m quem está à frente |
| **(c) Coração da Montanha** | Haruki crava a espada até o cabo; o chão racha numa teia âmbar e três anéis de espinhos de pedra brotam para fora, um depois do outro | 3 anéis (3, 5,5 e 8 m), um a cada 0,25 s; cada inimigo leva só o primeiro anel que o toca · 50 / 70 · derruba todos, inclusive com armadura (o chefe só cambaleia); **estilhaça** o congelado · cinema 0,8 s | 100 · 60 s · 0,7 s | derrubar de uma vez 8 bonecos espalhados (30 s) | 4º anel, a 10 m / os espinhos ficam 4 s e servem de cobertura contra flechas |

#### Caminho do Trovão (Raio)

| Técnica | Visual | Forma · dano/postura · estado | Essência · recarga · conjura | Treino | Rank 2 / Rank 3 |
|---|---|---|---|---|---|
| **(a) Garra Relampejante** | postura baixa de saque; Haruki vira um risco roxo-branco e reaparece do outro lado, com faíscas correndo na lâmina | avanço de 7 m em 0,18 s, invulnerável no trajeto; acerta todos na linha · 28 / 30 · **Paralisado** 0,8 s (chefe 0,4) | 35 · 9 s · 0,15 s | mosteiro (F4): atravessar com a Garra o golpe vermelho da vara do mestre e tocar os 3 sinos na linha (40 s) | alcance 9 m / paralisa 1,2 s |
| **(b) Teia Relampejante** | quatro cortes no ar desenham um quadrado; nos cantos caem estacas de luz roxa, unidas por fios elétricos | campo de 4 × 4 m num ponto a até 8 m, 5 s · quem cruza um fio: 10 / 10 e **Paralisado** 1,0 s (chefe 0,5), no máximo 1 vez a cada 2 s por inimigo | 45 · 20 s · 0,5 s | paralisar 4 parceiros que correm até o herói (40 s) | campo de 5 × 5 m por 6 s / quem está paralisado leva +20% de dano de tudo |
| **(c) Céu Partido** | espada apontada para o alto; o céu escurece por um instante e 7 raios brancos caem em sequência, cada um com um estrondo | os 7 inimigos mais perto a até 12 m, com 0,5 s de aviso · 40 / 40 em cada · **Paralisado** 1,5 s (chefe 0,6); ignora escudo · cinema 1,0 s | 90 · 50 s · 0,5 s | acertar 7 bonecos espalhados, alguns atrás de escudos (30 s) | 9 raios / alcance 14 m e paralisa 2 s |

**Regras das supremas**
- **Só uma suprema equipada por vez** nos 3 espaços. Isso mantém a decisão («qual é a minha carta
  grande?») e evita uma tela cheia de cinema.
- **Cinema:** a câmera corta para um plano curto (0,6–1,0 s), como na execução. A simulação **não
  para**: o herói fica invulnerável, e os inimigos atingidos ficam presos no estado de golpe até o fim
  do plano. Mesma semente, mesmo resultado.
- **No chefe:** o dano leva `kChefe`. O chefe não é derrubado nem preso; só cambaleia, uma vez a cada
  20 s, como a regra do Clarão nos chefes (`chefes.md`).

### 2.4b Canalização: o elemento na arma (novo, a implementar)

**A ideia.** Quem domina um elemento pode pôr esse elemento na ferramenta de luta. A técnica de
canalização imbui o que estiver na mão: a espada, o arco, o machado, a kunai e a shuriken. Não é uma
mistura de elementos: cada canalização é de um Caminho só.

**Regras comuns**

| Regra | Valor |
|---|---|
| Quantas | 1 por Caminho, a 4ª técnica de cada um (papel `canalizacao`) |
| Fica disponível | ao aprender a (a) básica do mesmo Caminho **e** com o grau **Asa** (fim da F1, `graduacao-companheiros.md`). Sem pergaminho. A primeira, na prática, é a do Vento, no começo da F2 |
| Equipar | num dos 3 espaços de técnica (T1–T3), como as outras |
| Ativar | tocar o espaço. Kata de 0,4 s: o herói gira a arma uma vez diante do corpo (nunca gesto de mão). Interrompido antes de 0,3 s: não ativa e a Essência volta (regra de §2.6) |
| Custo | 20 de Essência ao ativar + 2 por acerto que aplica o elemento |
| Duração | 15 s (rank 1). Acaba antes se a Essência zera ou se o jogador toca o espaço de novo (sem devolução) |
| Recarga | 20 s, contada do fim |
| Uma por vez | ativar outra canalização encerra a atual (sem devolução). As técnicas (a), (b) e (c) continuam saindo durante a canalização |
| Troca de arma | a canalização passa para a arma nova; o tempo continua |
| Flechas | as flechas **comuns** (rápido, tenso, aéreo, Tiro Triplo) ganham o elemento. As **especiais criadas** (veneno, gelo, explosiva) e as de foco (Rajada, Chuva, Trovão) mantêm só o efeito próprio |
| Arremessos | kunai e shuriken lançadas durante a canalização levam o elemento até tocarem algo |
| Bombas | não recebem o elemento |
| Fora da jornada | não existe (como o resto dos elementos) |

**Acúmulo de estado** (novo; vale só para as canalizações)
- Cada inimigo tem um medidor de acúmulo por estado (`acumulo.<estado>`, 0–100), escondido.
- Cada acerto canalizado soma o valor da tabela. Em 100, o estado do Caminho é aplicado com as regras de
  sempre (§2.5) e o medidor volta a 0.
- Depois de aplicado, o mesmo estado fica **travado** naquele inimigo por 6 s (chefe: 10 s): o acúmulo não
  sobe. Assim o estado não vira uma prisão sem fim.
- O medidor cai 10 por segundo depois de 2 s sem acerto.
- Chefes e mini-chefes acumulam a metade (`acumuloChefe 0,5`).
- O acúmulo **não** troca de elemento: Brasa não soma no gelo, Maré não soma no Queimado.

**As cinco canalizações**

| Caminho | Técnica (d) | Espada | Arco (flechas comuns) | Machado (mais pesado) | Kunai / shuriken |
|---|---|---|---|---|---|
| Vento | **Fio do Vendaval** | cada corte solta uma onda fina que estende o alcance em +1,5 m e dá 40% do dano do corte em quem estiver na faixa | a flecha voa 30% mais rápido e atravessa 1 inimigo | `XH`, `XL3` e `XS` soltam uma rajada de 4 m que empurra 3 m e derruba quem não tem armadura | atravessam 1 inimigo |
| Maré | **Gume de Maré** | acúmulo de **Congelado**: leve +20, pesado +35 | +25 por flecha (tenso cheio +40) | pesado +50; em quem está congelado, o golpe estilhaça como as técnicas `estilhaca` | +25 |
| Brasa | **Lâmina Rubra** | acúmulo de **Queimado**: leve +25, pesado +40 | +35 por flecha | pesado +60; um golpe com `obstaculo` numa **paliçada ou barricada** a incendeia: ela queima em 3 s e cai sem mais golpes | +35 |
| Rocha | **Peso da Montanha** | dano de postura +40%; o golpe forte (`H`) vira quebra-guarda | tiro tenso: postura +50%; carga cheia derruba quem não tem armadura | postura +60%; o machado quebra **rocha solta** (obstáculo de pedra, `fases.md` §2.2), que nada mais quebra | postura ×2 |
| Trovão | **Fio do Trovão** | acúmulo de **Paralisado**: leve +20, pesado +35. Ao paralisar, a faísca salta para 1 inimigo a até 4 m e soma +50 nele | +25 por flecha, com o mesmo salto | pesado +50; o salto vai a 2 inimigos | +25, sem salto |

**Números, ranks e treinos**

| Técnica | Essência · duração · recarga · conjura | Rank 2 / Rank 3 | Treino (45 s, no máximo) |
|---|---|---|---|
| **Fio do Vendaval** | 20 (+2 por acerto) · 15 s · 20 s · 0,4 s | dura 20 s / a onda atravessa todos na faixa e vai a +2,5 m | derrubar 5 bonecos postos a 3–4 m sem sair de um círculo de 2 m: só as ondas alcançam |
| **Gume de Maré** | 20 (+2) · 15 s · 20 s · 0,4 s | acúmulo +25% / Congelado +0,5 s | congelar 2 parceiros só com cortes e flechas comuns |
| **Lâmina Rubra** | 20 (+2) · 15 s · 20 s · 0,4 s | dura 20 s / o Queimado da canalização dura 6 s | deixar 3 parceiros Queimados ao mesmo tempo |
| **Peso da Montanha** | 20 (+2) · 15 s · 20 s · 0,4 s | postura +60% (espada) / o golpe forte derruba quem não tem armadura | quebrar a guarda de 3 parceiros com escudo usando só □ e △ |
| **Fio do Trovão** | 20 (+2) · 15 s · 20 s · 0,4 s | o salto vai a 2 inimigos / Paralisado 1,2 s | paralisar 3 parceiros, 1 deles só pelo salto da faísca |

- Treinos de canalização: Rokan até a F4; depois, o Último Pergaminho, com parceiros recrutas (§2.9).
  O de machado (Brasa e Rocha) pode ser feito com o machado ou a espada; a meta é a mesma.
- Os ranks usam os pontos de sempre (§2.1). O rankK não vale aqui: a canalização não tem dano próprio,
  só soma efeitos ao golpe.

**HUD, toque e visual**
- **Ativar:** tocar o espaço T1–T3 onde a canalização está. O ícone tem o pictograma do Caminho dentro de
  um contorno de lâmina, para distinguir das outras técnicas.
- **Enquanto dura:** o espaço mostra um anel que esvazia com o tempo. Tocar de novo encerra. Nos últimos
  3 s, o anel e o brilho piscam mais rápido.
- **Na arma:** brilho de contorno (*rim-glow*) na cor do Caminho, pelo parâmetro de rim-glow que os
  modelos exportados já aceitam no shader. Cores: Vento verde-pálido `#cfe8c8`, Maré turquesa `#5fd0d0`,
  Brasa laranja `#ff8a3a`, Rocha ocre-âmbar `#d9a040`, Trovão roxo-azulado `#9a7cff`. Kunai e
  shuriken deixam um rastro curto da mesma cor.
- **No inimigo:** o acúmulo não tem barra. Perto de 100, o inimigo solta faíscas, gelo, fumaça ou poeira
  na cor do Caminho. Nenhum texto aparece na luta.
- **Controle e teclado:** iguais às outras técnicas (R2+□/△/○; 1/2/3).

### 2.5 Estados das técnicas

Cada técnica tem o seu próprio efeito. A **única** interação é com os estados que já existem no
inimigo (`arco.md` §2.4). **Não há combinação entre elementos** (§4).

| Estado | Quem aplica | Regra |
|---|---|---|
| **Queimado** (novo; efeito próprio da Brasa) | Leque, Serpente, Sol Caído; a Flecha Explosiva no rank 3; a Bomba de Fogo; a Lâmina Rubra por acúmulo (§2.4b) | 4 de dano/s; +15% de dano de postura recebido; renova o tempo, não acumula |
| **Congelado** (existe) | Jardim de Geada, Inverno da Grande Onda, Lança de Maré no rank 3; o Gume de Maré por acúmulo (§2.4b) | igual à flecha de gelo: preso, toma ×1,3 de dano (`frozenK`) |
| **Estilhaçar** (existe) | técnicas marcadas `estilhaca`: Lança de Maré, Punho da Montanha, Coração da Montanha | em quem está congelado, contam como golpe forte: +14 (`ice.shatter`) e o gelo se quebra |
| **Paralisado** (existe) | Garra, Teia, Céu Partido; o Fio do Trovão por acúmulo (§2.4b) | igual ao trovão: treme no lugar, não ataca nem defende |
| **Envenenado** (existe) | nenhuma técnica | as técnicas não mexem no veneno; ele segue as regras do arco |
| **Postura quebrada** (existe) | qualquer | o dano de técnica leva ×1,5, como as flechas |

### 2.6 Essência (a energia interior)

**A Essência** é a energia que mora no centro de toda pessoa. Todos têm, quase ninguém sabe usá-la. É o
recurso das técnicas elementais.

**Decisão: uma barra nova (0–100), e não o foco.** Motivos:
1. O foco (máx. 3) já paga a **Cura**, a Rajada, a Chuva e o Trovão. Se as técnicas também gastassem
   foco, o jogador teria que escolher o tempo todo entre curar e usar elementos. Na prática, ou nunca
   usaria as técnicas, ou nunca curaria.
2. O foco sobe devagar (0,07 por acerto, ~14 cortes por ponto). Com só 3 cargas, não dá para ter
   técnicas de 20 a 100 de custo com escala fina.
3. Uma barra contínua com 3 marcas (25/50/75) se lê de relance no celular, abaixo do fôlego.
4. A história pede uma barra que **existe e está selada** até o herói aprender a usá-la.

**Selado → desperto**
- **Antes de `historia.despertar`:**
  - no lugar da barra, o HUD mostra um traço apagado com um nó de corda;
  - a Essência não sobe;
  - o ramo Elementos aparece como «???»;
  - os 3 espaços de técnica não aparecem;
  - os pergaminhos de Caminho achados ficam guardados, com a folha em branco («A tinta não aparece. Ainda.», `roteiro.md` §2.2).
- **No despertar** (§2.10): o nó se desfaz, a barra acende cheia (100) e surge o **1º espaço** de
  técnica (grau Pena). O 2º vem com o grau Asa (fim da F1) e o 3º com o grau Voo (fim da F2)
  (`graduacao-companheiros.md`). As supremas só se equipam com o grau Céu.
- **Depois:** cada Caminho ainda pede o seu pergaminho **e** o treino com o mestre (`historia.elemento_*`).

| Ganho de Essência | Valor |
|---|---|
| Corte de espada que acerta (leve / pesado) | +4 / +7 |
| Flecha que acerta | +2 |
| Aparo | +12 |
| Esquiva perfeita | +10 |
| Golpe do Clarão (por corte) | +15 |
| Fim do Duelo | +25 |
| Alma azul | +5 (além do foco) |
| Calma: 4 s sem inimigo acordado a 25 m | +3/s até 50 |
| **Meditar** no santuário (o descanso) | enche (100) |

- A barra começa cada fase em 50.
- As técnicas elementais não gastam fôlego, mas não saem com o herói exausto.
- Usar técnica demais gera **Desgaste** e, no limite, **Esgotamento** (§2.6b).
- Entre duas técnicas, a espera global é de 0,5 s.
- **Interrompido** antes do instante de soltura: a técnica não sai, a Essência volta inteira e a recarga
  fica em 2 s.

### 2.6b Desgaste e Esgotamento: o corpo paga a Essência (novo, a implementar)

Decisão do usuário (2026-12-19): como no anime de referência, **usar técnica demais cansa**. O herói fica
mais fraco e, no limite, não consegue mais soltar técnicas. A espada e o corpo **nunca** gastam Essência.

**O que gasta e o que não gasta**

| Tipo | Exemplos | Essência | Desgaste |
|---|---|---|---|
| Técnicas de espada (o «kenjutsu») | combos, Golpe do Clarão, Fim do Duelo, técnicas do ramo Espada | não | não |
| Corpo (o «taijutsu») | chute, esquiva, pulo, aparo, corrida, golpes do machado | não | não |
| Arco | tiros e flechas especiais (gastam fôlego e munição, `arco.md`) | não | não |
| Técnicas elementais | as 15 técnicas dos Caminhos | sim | sim |
| Canalização | o elemento na arma (§2.4b) | sim | sim |

Espada, corpo e arco gastam só **fôlego**, que volta em segundos. Por isso eles são sempre a resposta
quando a Essência acaba.

**Desgaste (D)**
- Cada técnica elemental soma ao Desgaste **¼ do seu custo** de Essência no grau Pena (fórmula H10).
- O Desgaste **encolhe o teto** da barra: a Essência não passa de `teto = máx − D`. No HUD, a parte
  desgastada aparece no fim da barra como um trecho escuro, rachado. Nenhum texto.
- O teto nunca cai abaixo de 40% do máximo (`D` para em 60% do máximo).
- O Desgaste só baixa em **calma** (4 s sem inimigo acordado a 25 m): −1 por segundo. **Meditar** no
  santuário zera o Desgaste. Ao começar cada fase, D = 0.

**Fraqueza** (o corpo mostra o cansaço)

| Desgaste | Efeito no herói |
|---|---|
| D < 25% do máx | nenhum |
| 25% ≤ D < 45% | **Cansado:** o fôlego volta 20% mais devagar; respiração audível nas pausas |
| D ≥ 45% | **Exaurido:** o fôlego volta 35% mais devagar, dano de todas as armas −10%, corrida −10%; ombros caídos no parado |

**Esgotamento** (quando a Essência acaba de vez)
- Se uma técnica ou a canalização deixa a Essência em **0**, o herói entra em **Esgotamento** por 6 s:
  - ajoelha por 0,8 s (pode ser punido; é o preço);
  - não solta técnica nem canalização; os espaços T1–T3 ficam apagados;
  - a Essência não sobe com nada, nem com aparo;
  - anda 15% mais devagar, e o fôlego volta 50% mais devagar.
- Depois dos 6 s, a Essência volta a subir normalmente, mas o Desgaste continua.
- Visual: a cor do herói perde um pouco de saturação e o rim-glow apaga. Som de respiração forte. Nada
  escrito na tela.

**Graduação: grau maior, técnica mais perigosa**
- O grau libera o **nível** da técnica, não só o espaço: básicas (a) a partir de Pena, de controle (b) a
  partir de Asa, supremas (c) só em Céu (`graduacao-companheiros.md`).
- O grau também aumenta o **máximo** da Essência e o quanto o corpo aguenta:

| Grau | Essência máx | Desgaste por técnica (× custo) |
|---|---|---|
| Pena | 100 | 0,25 |
| Asa | 110 | 0,23 |
| Voo | 120 | 0,21 |
| Céu | 140 | 0,18 |
| General (final) | 150 | 0,15 |

- **Inimigos também seguem a regra do grau:** quanto maior o grau do inimigo, mais perigosa a técnica
  que ele usa (§2.11).

### 2.7 Equipar e usar (toque, controle, teclado)

```
 tela horizontal (direita)                     [L1]   [R1]
                               (T1)(T2)(T3)         △
                                               □         ○  ← com o arco: ícone da flecha + qtd
                                                    ✕       [▸] troca a flecha
 (esquerda)  [Cinto ▸]  [Cura]                  [Arco/Espada]
             (direcional)
```

- **3 espaços de técnica (T1–T3)**, botões de 60 dp em arco acima e à esquerda do losango □△○✕
  (os de ação têm 88 dp). Cada um mostra o pictograma do Caminho, a recarga como um setor que esvazia,
  e fica cinza sem Essência. Os espaços só aparecem depois de `historia.despertar`, um por grau (Pena,
  Asa, Voo); os ainda fechados não aparecem.
- **Tocar** um espaço: técnicas de alvo automático (Foice, Garra, Leque, Lança, buffs) saem na direção
  do alvo travado (R1) ou da câmera. **Segurar e arrastar**: as de ponto (Olho do Tufão e Jardim de
  Geada) mostram o círculo no chão, e soltar conjura. Céu Partido escolhe os alvos sozinho. Arrastar de volta ao
  botão cancela, sem gasto.
- Técnicas de espada e de arco **não ocupam espaço**: saem pelos comandos de sempre.
- Equipar as técnicas nos espaços: bolsa → aba Técnicas, tocar a técnica e depois o espaço. Só fora
  de combate (nenhum inimigo acordado a 25 m).
- **Controle:** segurar R2 abre a camada de técnicas: R2+□ / R2+△ / R2+○ = T1 / T2 / T3. R2 tocado
  e solto sem botão (< 0,2 s) = Cura, como hoje. Com o arco, L2 troca a flecha especial.
- **Teclado:** 1 / 2 / 3 = técnicas; V = troca a flecha especial.
- O cinto de uso rápido está em `inventario-criacao.md` §2.5.

### 2.8 XP e níveis

| Inimigo | XP | Inimigo | XP |
|---|---|---|---|
| Bandido, Lanceiro Bandido | 10 | Brutamontes | 40 |
| Arqueiro | 12 | Samurai | 30 |
| Ashigaru | 14 | Mini-chefe | 150 |
| Shinobi | 16 | Chefe de fase | 400 |

- XP vezes `xpK` da fase (`fases.md`). Grupo vencido fica vencido (`mundo.js`, `E.vencido`); só ao **rejogar** uma fase já vencida, pelo Mapa do Mundo, os grupos voltam e dão 25% do XP.
- Subir de nível enche a vida e a Essência. Na luta, só um brilho curto em volta do herói e o número
  do nível no canto da barra de vida; o «+1 ponto» aparece no menu do santuário, fora da luta.

### 2.9 Treinamento: o Mestre Rokan e o Último Pergaminho

**Quem é.** O Mestre Rokan, mestre de armas dos Shirahane. Na noite da traição, em Hinokura, o General
Silencioso cortou o braço da espada dele: ele treina com a mão boa e uma vara (`roteiro.md` §3.3). Ele
abre o Prólogo no pátio do clã e depois aparece nos santuários marcados com o ícone de pincel
(`fases.md` §2.6), da F1 até a F4.

**Quem ensina o quê**

| Ramo | F1–F4 | Depois da morte de Rokan (F4, `historia.rokan`) |
|---|---|---|
| Espada, elementos e canalização | Rokan | páginas do **Último Pergaminho**; parceiros: Suzu, Iwao, Masato ou voluntários (presos libertos) |
| Arco | Suzu (F1, F2, F4); Rokan na F3 | Suzu, pelo Último Pergaminho ou no esconderijo |
| Machado | Iwao (F2 em diante, e no esconderijo) | Iwao |
| Golpe do Clarão | o Monge Guardião (F1), `roteiro.md` §7.1 | Último Pergaminho |

**A morte de Rokan** (cena de `roteiro.md` §4.4) grava `historia.rokan`. Daí em diante:
- nenhum santuário tem o ícone de pincel;
- **todo santuário** e o esconderijo ganham a opção **«Último Pergaminho»**, que abre o mesmo menu
  Treinar. Vale também ao rejogar as fases 1–4;
- o treino segue o modelo de `roteiro.md` §7.3: o **ditado** é a página com o provérbio na letra de
  Rokan; a **demonstração** são 3 quadros em tinta que se animam por até 6 s; o **desafio** usa os
  recrutas como parceiros (`brain: "parceiro"`, armas rombudas, `dmgK 0`); no fim, Haruki dobra a
  página;
- um treino que pede mais parceiros do que os recrutas que Haruki tem usa voluntários (presos libertos),
  que estão sempre lá depois da F4;
- técnicas disponíveis e ranks pendentes de antes continuam: nada se perde com a morte do mestre.

O menu **Treinar** (com Rokan ou com o Último Pergaminho) mostra:
- as técnicas disponíveis que ainda faltam aprender;
- os ranks que dá para comprar com os pontos;
- a redistribuição de pontos.

**Como é um treino**
1. **Demonstração (3–5 s):** o mestre faz o golpe uma vez, com o nome e os botões na tela. Tocar
   «Pular» corta a demonstração.
2. **Desafio:** num círculo de treino de 10 m ao lado do santuário, com bonecos de palha ou um
   **parceiro de treino**. A meta fica no alto da tela, por exemplo «Aparos seguidos: 2/3».
3. **Resultado:**
   - Vencer: «Técnica aprendida» (ou «Rank 2»). O ponto é gasto e o herói volta ao santuário.
   - Perder: «Mais uma vez?», com os botões Repetir e Sair.

**Na simulação.** O treino é um mundo pequeno da própria `sim`, com `w.rules.treino = <id>`.
- **Boneco** (`brain: "boneco"`): ator inimigo parado ou que gira devagar.
  - Vida infinita, ou 1 nos alvos de palha que quebram.
  - Pode erguer a guarda de tempos em tempos, para ensinar o chute e o golpe forte.
- **Parceiro** (`brain: "parceiro"`): inimigo comum (por exemplo `bandido`) com `dmgK 0`.
  - Ataca no ritmo do treino.
  - O golpe que acerta o herói **não tira vida**: conta como erro.
- **Meta:** lê os eventos da sim (`w.events`): `parried`, `hit` com `move`, `issen`, `finisher`,
  `freeze`, `shatter`, `tecnica`. Por isso o treino é **determinístico e testável** sem tela: mesma
  semente e mesmas entradas dão o mesmo resultado.
- **Sem morte:** vida, fôlego e Essência não se gastam. O treino tem barras próprias, cheias.

**Regras de repetição**

| Regra | Valor |
|---|---|
| Tentativas | ilimitadas e grátis; «Repetir» recomeça na hora, sem tela de carga |
| Ajuda | a cada falha, uma dica falada de 1 linha |
| **Aprender só lendo** | depois de **2 falhas** no mesmo treino, aparece o botão «Aprender só lendo». A técnica (ou o rank) é aprendida na hora, mas fica **Sem prática** |
| Sem prática | técnica de espada ou de arco: dano −15%. Técnica elemental: custa +25% de Essência. Some ao vencer o treino depois (a qualquer hora, com o mestre) ou ao acertar a técnica **15 vezes** em luta de verdade; aí aparece «Praticada» |
| Sair no meio | não perde nada; a técnica continua disponível |
| Tempo | limite de 20–60 s por treino; estourar o tempo conta como falha |
| Ponto | gasto só ao vencer o treino de rank |

**No toque.** O botão que o treino pede **pulsa** no HUD (□, △, ○, L1 ou o espaço de técnica certo).
Uma seta no chão mostra para onde empurrar o direcional. A meta tem no máximo 6 palavras.

**Treinos da espada e do arco** (os dos elementos estão na coluna «Treino» de §2.4; a lista completa
fica no JSON, um por técnica e por rank)

| Treino | Técnica | Ator | Meta | Limite |
|---|---|---|---|---|
| Prólogo 1–5 | Base | bonecos, depois parceiro | ver `fases.md` §2.6 | — |
| Lição: Corrente de Cortes | `K1 L2 L3 L4` | boneco | 3 Golpes Finais (`L4`) | 40 s |
| Lição: Corte Duplo | `H2` | boneco que ergue a guarda | passar a guarda 3 vezes com □△ | 40 s |
| Lição: Investida da Lâmina | `R` | 3 bonecos espalhados | acertar os 3 com a Investida | 40 s |
| Lição: Contra-Relâmpago | `C` | parceiro | 3 aparos seguidos, cada um com o contragolpe | 60 s |
| Golpe do Clarão | `issen` | 2 parceiros | 2 Clarões | 60 s |
| Redemoinho | `HC` | 4 bonecos em volta | acertar os 4 com um só giro | 30 s |
| Saltos do Falcão | `JF JA JG P` | boneco em cima de um estrado | Salto Fendente, depois Queda do Falcão | 45 s |
| Corte da Raiz | `U T` | parceiro com corte alto | abaixar sob o golpe e responder 3 vezes | 45 s |
| Lição do Arco (Suzu) | `arco.base` | 3 alvos: um parado, um para tiro tenso na cabeça, um que se move | quebrar os 3; mostra que todo tiro cansa | 45 s |
| Tiro Triplo | `arco.triplo` | 5 alvos em leque | acertar os 5 com Tiros Triplos | 40 s |
| Flecha de Gelo | `arco.gelo` | 3 bonecos em fila | congelar os 3 com uma flecha | 30 s |
| Lição do Machado (Iwao) | `machado.base` | 3 paliçadas de treino e 2 bonecos com tábua de escudo | quebrar as 3 com golpes fortes e tirar os 2 escudos | 45 s |
| Canalizações | `el.*.canal` | ver §2.4b | ver §2.4b | 45 s |
| Supremas da F5 | `el.*` (c) | recrutas como parceiros | `roteiro.md` §7.3 | 45 s |
| Despertar | `historia.despertar` | não é treino: cena dentro da luta com o Mestre Ancestral (§2.10) | esquivar para dentro do vão entre as 3 lâminas | — |
| Rank 2 / Rank 3 | qualquer | o mesmo do rank 1 | a mesma meta, mais apertada (+1 na contagem ou −25% no tempo) | — |

### 2.10 Ganchos de história e ordem dos elementos

A história (`design/narrative/roteiro.md`) conta **como** o herói aprende. Este documento define os
**ganchos**: flags gravadas no save que liberam as regras. As ids abaixo são estáveis.

| Flag | Quando é gravada (padrão) | Libera |
|---|---|---|
| `historia.prologo` | fim do Prólogo no pátio do clã, em Hinokura (a noite da traição) | Mapa do Mundo, Fase 1 |
| `historia.machado` | Iwao entrega o Racha-Cedro (F2, palafitas) | o machado no anel de armas, o encaixe `machado`, `machado.*` (§2.3b) |
| `historia.rokan` | cena da morte de Rokan (F4, `roteiro.md` §4.4) | troca o treino com Rokan pelo «Último Pergaminho» (§2.9) |
| `historia.arco` | Lição do Arco com a Suzu, depois do Ronin da Ponte (F1) | `arco.base`, o botão Arco/Espada, o seletor de flecha |
| `historia.despertar` | na luta com o Mestre Ancestral (Gruta dos Ancestrais, F1): esquiva perfeita no vão das 3 lâminas (`roteiro.md` §6) | a barra da Essência (cheia, 100), os 3 espaços, o ramo Elementos; uso único do **Sopro do Despertar** |
| `historia.elemento_vento` | pergaminho do Caminho da Ventania (F1, Cachoeira) + treino | Caminho da Ventania |
| `historia.elemento_agua` | pergaminho do Caminho da Maré (F2, Espadachim da Névoa) + treino | Caminho da Maré |
| `historia.elemento_fogo` | pergaminho do Caminho da Brasa (F3, santuário enterrado) + treino | Caminho da Brasa |
| `historia.elemento_terra` | pergaminho do Caminho da Rocha (F3, Guardião das Dunas) + treino | Caminho da Rocha |
| `historia.elemento_raio` | pergaminho do Caminho do Trovão (F4, Mestre Desperto) + treino | Caminho do Trovão |

- **Sopro do Despertar:** uma Foice do Vendaval sem custo, de uso único, posta no T1 durante a cena do
  Despertar (`tecnicas.el.despertar.sopro`, `temporaria: true`). Depois da luta ela some, e a Foice de
  verdade se aprende no treino da Ventania, na Cachoeira Sagrada.
- **Ordem dos elementos:** Vento → Água/Gelo → Fogo → Terra → Raio. Toda flag `historia.elemento_*`
  exige `historia.despertar`.
- **Por que essa ordem:**
  - O Vento não depende de estado nenhum e espalha o veneno que o herói já usa na F1.
  - A Água traz o congelamento sem gastar flecha, logo quando a Flecha de Gelo aparece (F2).
  - O Fogo e a Terra chegam juntos na F3, quando os grupos ficam maiores e pedem área (Leque) e
    quebra de guarda (Punho).
  - O Raio vem por último porque é o mais forte em controle (paralisa vários de uma vez), e as supremas
    ficam para a F5.
- **Mexendo na história:** o roteiro pode mudar **quando** cada flag é gravada (a cena, o lugar) sem
  mexer neste GDD. Mudar a **ordem** ou os nomes pede revisão aqui e em `fases.md` §2.3.
- **No código:** `sabe(w, "el.<caminho>.*")` exige a flag do elemento **e** a técnica aprendida.

### 2.11 Técnicas usadas por inimigos (novo, a implementar)

`roteiro.md` §8.2 e §8.3 pedem chefes que usam as técnicas do herói: **Sōta** (Foice do Vendaval e Garra
Relampejante) e **Haizumi** (técnicas dos cinco Caminhos, na fase 2). A regra é a mesma para os dois.

| Regra | Valor |
|---|---|
| Dados | a mesma entrada de `tecnicas.*` do herói (forma, dano, postura, estado); o chefe a cita por id em `chefes.md` |
| Custo | o inimigo não tem Essência: usa só a **recarga** da técnica × `recargaK` do chefe |
| Aviso | 0,5 s antes da soltura, a arma do chefe acende com o rim-glow da cor do Caminho (§2.4b) e soa o kata. Nenhum texto |
| Defesa do herói | projéteis (Foice) se aparam ou se esquivam; o aparo segura, sem postura (regra dos projéteis aparados, `combate.md`). Avanços (Garra) são **vermelhos**: só esquiva ou pulo |
| Dano no herói | o `dano` da técnica × `fase.inimigoK.dano`, menos a proteção da veste |
| Estados no herói | **nenhum** por enquanto: Paralisado, Congelado e Queimado não existem no herói (só o Envenenado, `inventario-criacao.md`). A técnica do inimigo causa só dano e empurrão. Estados no herói ficam para o desenho de Haizumi |
| Postura | a técnica do inimigo enche a postura do herói como um golpe pesado da mesma `postura` |
| Contra-técnicas | a Foice de Haruki corta a Foice de Sōta no ar (as duas somem). A Muralha de Xisto bloqueia projéteis do inimigo (regra que já existe) |
| `kChefe` | não se aplica (é o multiplicador do dano do herói em chefes) |

- **Pressão de Essência** (Sōta, `chefes.md`): perto do chefe, a Essência de Haruki **cai** em vez de
  subir com a calma. Os ganhos por aparo e esquiva perfeita continuam.
- **Grau do inimigo e cansaço** (decisão 2026-12-19): todo inimigo que usa técnica tem um grau, que
  limita o nível da técnica e quantas ele solta antes de cansar:

| Grau do inimigo | Quem | Técnicas | Antes de cansar |
|---|---|---|---|
| sem grau | ashigaru, bandidos | nenhuma (só espada, lança, arco) | — |
| Pena / Asa | elites dos Corvos de Cinza, ninjas de aldeia | básicas (a) | 2 |
| Voo | mini-chefes | básicas e de controle (b) | 3 |
| Céu | chefes (Sōta, Tadamasa) | todas, inclusive supremas (c), 1 suprema por luta | 4 |
| acima de Céu | Haizumi | todas | 5 por fase da luta |

  - Depois de soltar esse número de técnicas, o inimigo fica **ofegante** por 3 s: para, apoia a arma
    no chão, e a postura dele não se recupera. É a brecha que o jogador aprende a esperar. Depois o
    contador volta a zero.
  - O aviso é só visual (a arma apaga o rim-glow, ombros sobem e descem). Nenhum texto.
- **Fora da jornada:** não existe.

## 3. Fórmulas (Formulas)

**H1. XP para passar do nível n ao n+1:** `xpProx(n) = round(xpBase × n^xpExp)`, com xpBase 100 e xpExp 1,0.
- XP acumulado para chegar ao nível L: `T(L) = 50 × L × (L − 1)` (com os valores padrão).
- Exemplo: T(5) = 1000; T(20) = 19 000.

**H2. XP de um inimigo:** `xp = xpTipo × fase.xpK × (1 na primeira vitória do grupo, 0,25 ao rejogar a fase)`.
- A Fase 1 completa dá 1378 de XP (8 grupos + 4 mini-chefes + General): 20+30+48+48+72+38+212+60+3×150+400.
- Com `xpK` 1,0 / 1,4 / 1,9 / 2,5 / 3,2 e ~1400 de base por fase: acumulado ≈ 1400 / 3360 / 6020 / 9520 / 14 000.
- Nível ao fim de cada fase (sem repetir grupos): **5 / 8 / 11 / 14 / 17**. O nível 20 vem ao
  rejogar fases e com os pergaminhos opcionais. É de propósito: o teto não é obrigatório.

**H3. Pontos:** `pontos(L) = (L − 1) × pontosPorNivel + chefesVencidos × pontoPorChefe`.
- Máximo: 19 + 5 = **24 pontos**. Maximizar uma técnica custa 1 + 2 = 3.
- Técnicas que aceitam rank: 5 (espada: Corrente e as 4 de pergaminho) + 8 (arco) + 1 (machado) +
  15 (elementos) + 5 (canalizações) = 34, ou seja, 102 pontos para maximizar tudo. Com 24, o jogador
  maximiza ~8. **A escolha importa** (pilar «Caminho próprio»).

**H4. Dano de técnica:** `dano = round(base × rankK × kChefe × kQuebrado × kCongelado) (+ shatter 14 se estilhaça)`

| Símbolo | Valores | Descrição |
|---|---|---|
| base | 6–60 | tabelas de §2.4 |
| rankK | 1,0 / 1,2 / 1,4, sempre, nas técnicas que causam dano | rank da técnica; a coluna «Extra» de §2.4 soma por cima |
| kChefe | 0,7 em chefes e mini-chefes, senão 1 | técnicas não devem derreter chefes |
| kQuebrado | 1,5 se `broken` | igual às flechas (`arco.md` A1) |
| kCongelado | 1,3 se congelado (`frozenK`) | igual às flechas |

- Exemplo: Sol Caído rank 3 num Ashigaru (72 de vida): 60 × 1,4 = 84, que mata. No General (1350):
  60 × 1,2 × 0,7 = 50 (3,7% da vida).
- Leque de Brasas rank 3 num Bandido (62): 24 × 1,4 = 34, mais 16 de Queimado = 50. Não mata sozinho,
  mas fecha com um corte. Bom: a técnica abre, a espada termina.

**H5. Ritmo de Essência em luta.** Com ~1 corte por segundo (+4), um aparo a cada 8 s (+1,5/s) e uma
execução por grupo, a renda fica em ~5,5/s. Uma técnica de 35 sai a cada ~6–9 s, limitada pela recarga.
- Leque em 3 inimigos: (24 + 16) × 3 = 120 de dano a cada 8 s, ou seja, 15/s em área. O combo leve
  dá ~31/s no papel (65 em 2,1 s) e ~12/s na prática, contra um só.
- Conclusão: as técnicas somam 50–90% de dano em grupos e ~25% contra um chefe (por kChefe e pelas
  recargas). A espada continua sendo o centro.

**H6. Orçamento das supremas.** Custo 80–100 e recarga 45–60 s.
- Com a renda de ~5,5/s (H5), encher de 50 até 90 leva ~7 s de luta; de 0 até 100, ~18 s. Na prática,
  é **uma suprema por grupo grande**, e nunca duas seguidas (recarga).
- Exemplo, Coração da Montanha rank 1 em 6 Ashigaru (72 de vida): 50 em cada, ou seja, 300 de dano
  em área, mais a derrubada de todos. Não mata ninguém sozinho (50 < 72), mas deixa 6 no chão para a
  espada fechar.
- No General (1350): 50 × 0,7 = 35 (2,6%). A suprema é carta de grupo, não de chefe.
- Dança dos Mil Ventos rank 3 em 6 Bandidos (62): 40 × 1,4 = 56 em cada. Não mata, a menos que o
  alvo já esteja ferido. A devolução de 20 de Essência (3 ou mais mortes) premia usá-la para **terminar**
  um grupo, não para abrir.

**H7. Estilhaço por técnica:** `dano = round(base × rankK × 1,3) + 14`.
- Exemplo: Punho da Montanha rank 1 num Bandido congelado: round(26 × 1,3) + 14 = 34 + 14 = **48**,
  e o gelo se quebra.

**H8. Fôlego do arco em tiro contínuo.** O fôlego só volta depois de `FOLEGO.espera 0,55` s sem gastar.
O ciclo do tiro rápido é 0,5 s, menor que a espera, então atirando sem parar ele **nunca** volta.
- Gasto: 6 / 0,5 s = 12/s. Com 100 de fôlego: 100 / 12 ≈ 8,3 s, ou seja, **17 tiros rápidos**: depois de 16, sobram 4, e o 17º ainda sai, porque `temFolego` só pede fôlego > 0. Esse tiro zera a barra, e o herói fica exausto (1,1 s).
- Comparação: o combo leve da espada (9+9+10+15 = 43 em 2,1 s) gasta ~20/s. O arco cansa menos que a
  espada, mas não é de graça. Quem só atira de longe tem que parar para respirar, e os inimigos se aproximam.
- Uma Rajada cheia (10 flechas) custa 26, ou seja, 1/4 da barra, mais 1 de foco.

**H9. Canalização: custo e acúmulo.**
- Custo: `custo = 20 + 2 × acertos`. Com ~1 corte por segundo por 15 s: 20 + 30 = **50** de Essência.
  A renda dos cortes no mesmo tempo (+4 por corte leve, H5) é 60: a canalização quase se paga com os
  cortes, mas não sobra Essência para as outras técnicas. É a escolha: elemento na arma **ou** técnicas.
- Acúmulo até o estado: `golpes = ceil(100 / (ganho × kRank × kChefe))`.
  - Gume de Maré, cortes leves num Bandido: ceil(100 / 20) = **5 cortes** → Congelado. Com o rank 2
    (×1,25): ceil(100 / 25) = 4.
  - No General (`acumuloChefe 0,5`), golpes fortes: ceil(100 / (35 × 0,5)) = **6**, e depois 10 s
    travado. No máximo ~3 congelamentos por minuto num chefe.
  - Lâmina Rubra com o machado (`XH`, +60): ceil(100 / 60) = **2** golpes fortes.
- Queda: −10/s depois de 2 s sem acerto. Quem para de bater por 12 s perde o acúmulo todo.
- Fio do Vendaval: a onda dá 40% do corte. Corte leve da katana (12) → onda de **5** (round(4,8)).

**H10. Desgaste e Esgotamento** (§2.6b).
- `D += custo × kDesgaste(grau)`; `teto = máx(grau) − D`; `D ≤ 0,6 × máx`; em calma `D −= 1/s`.
- Variáveis: `custo` 20–100 (tabelas §2.4), `kDesgaste` 0,25 (Pena) a 0,15 (General), `máx` 100–150.
- Exemplo, grau Asa (máx 110, k 0,23), começando a luta cheio:
  - Foice do Vendaval (25) três vezes: D = 3 × 5,75 = 17,25 → teto 92,75 (ainda sem fraqueza: 25% de 110 = 27,5).
  - Mais um Jardim de Geada (60): D = 17,25 + 13,8 = 31,05 → **Cansado**; teto 78,95.
  - Para chegar a **Exaurido** (D ≥ 49,5), são mais ~80 de custo. Ou seja, cerca de 8 técnicas básicas numa
    luta sem pausa já cobram o corpo.
- Recuperação: de Exaurido (D 50) para sem fraqueza (D < 27,5) são 23 s de calma. Meditar zera.
- Esgotamento: 6 s sem técnica. Com a renda normal (H5, ~5/s lutando de espada), quando ele acaba a barra
  já tem só o que a espada ganhou depois, nada antes. A volta é pela espada e pelo corpo.

**Ajustes (Tuning)**

| Chave em `habilidades.json` | Padrão | Faixa segura | Afeta |
|---|---|---|---|
| `recurso.max` | 100 | 80–150 | quantas técnicas seguidas |
| `recurso.ganho.corteLeve` | 4 | 2–6 | ritmo das técnicas |
| `recurso.calma.ate` | 50 | 30–70 | abrir lutas com técnica |
| `progressao.xpBase` / `xpExp` | 100 / 1,0 | 80–140 / 1,0–1,3 | curva de nível |
| `progressao.nivelMinRank3` | 8 | 5–12 | quando aparece o rank 3 |
| `kChefe` | 0,7 | 0,5–0,9 | peso das técnicas contra chefes |
| `progressao.xpRepeticao` | 0,25 | 0–0,5 | valor de rejogar fases |
| `tecnicas.*.custo` / `recarga` | tabelas §2.4 | ±30% | uso de cada técnica |
| `supremas.maxEquipadas` / `cinema` | 1 / 0,6–1,0 s | 1–2 / 0,4–1,2 s | peso e ritmo das supremas |
| `arcoFolego.rapido` / `.porFlechaRajada` | 6 / 2 | 3–10 / 1–3 | quanto o arco cansa (H8) |
| `canal.custo` / `.porAcerto` | 20 / 2 | 10–35 / 0–4 | canalização × técnicas (H9) |
| `canal.duracao` / `.recarga` | 15 / 20 s | 10–25 / 10–40 s | tempo com o elemento na arma |
| `acumulo.trava` / `.travaChefe` | 6 / 10 s | 4–10 / 6–16 s | quantas vezes um estado volta |
| `acumulo.queda` / `.esperaQueda` | 10/s / 2 s | 5–20 / 1–4 s | pressão para continuar batendo |
| `acumuloChefe` | 0,5 | 0,3–0,8 | estados da canalização em chefes |
| `desgaste.k` (por grau) | 0,25 → 0,15 | 0,10–0,35 | quantas técnicas antes de cansar (H10) |
| `desgaste.tetoMin` | 0,4 do máx | 0,3–0,6 | o quanto a barra pode encolher |
| `desgaste.cansado` / `.exaurido` | 25% / 45% do máx | 15–35% / 35–55% | quando a fraqueza começa |
| `desgaste.recuperaCalma` | 1/s | 0,5–3/s | pausa necessária entre lutas |
| `esgotamento.duracao` | 6 s | 3–10 s | punição por zerar a Essência |
| `inimigo.tecnicasAntesDeCansar` | 2 / 3 / 4 / 5 | 1–6 | brecha nos inimigos com técnica |
| `inimigo.ofegante` | 3 s | 2–5 s | tempo da brecha |

### 3.1 Esquema de `lamina-godot/data/balanco/habilidades.json`

```json
{
  "versao": 1,
  "recurso": { "nome": "Essência", "seladoAte": "historia.despertar", "aoDespertar": 100, "max": 100, "inicio": 50, "esperaGlobal": 0.5,
    "ganho": { "corteLeve": 4, "cortePesado": 7, "flecha": 2, "aparo": 12, "esquivaPerfeita": 10,
               "clarao": 15, "execucao": 25, "almaAzul": 5 },
    "calma": { "apos": 4.0, "porSeg": 3.0, "ate": 50, "raioCombate": 25 } },
  "progressao": { "nivelMax": 20, "xpBase": 100, "xpExp": 1.0, "pontosPorNivel": 1, "pontoPorChefe": 1,
    "custoRank": [0, 1, 2], "rankK": [1.0, 1.2, 1.4], "nivelMinRank3": 8, "xpRepeticao": 0.25,
    "respec": { "primeiraGratis": true, "moedasPorVez": 100 },
    "xp": { "bandido": 10, "lanceiroBandido": 10, "arqueiro": 12, "ashigaru": 14, "shinobi": 16,
            "samurai": 30, "brutamontes": 40, "mini": 150, "chefe": 400 } },
  "kChefe": 0.7,
  "arcoFolego": { "rapido": 6, "aereo": 6, "tenso": [8, 14], "triplo": 12, "veneno": 10, "gelo": 12,
                  "explosiva": 14, "trovao": 16, "chuva": 18, "rajadaBase": 6, "porFlechaRajada": 2 },
  "slots": { "n": 3, "trocaSoForaDeCombate": true },
  "ramos": { "espada": { "nome": "Espada" }, "arco": { "nome": "Arco" },
    "elementos": { "nome": "Elementos", "caminhos": { "ventania": { "nome": "Caminho da Ventania", "icone": "vento" } } } },
  "tecnicas": {
    "el.brasa.leque": {
      "ramo": "elementos", "caminho": "brasa", "papel": "basica", "nome": "Leque de Brasas",
      "visual": "corte em leque; véu de fagulhas laranja em cone", "pergaminho": "pg.brasa",
      "requer": ["historia.despertar", "historia.elemento_fogo"], "treino": "tr.brasa.leque",
      "golpes": [], "custo": 30, "recarga": 8.0, "conjura": 0.45, "soltura": 0.3,
      "noAr": false, "mira": "auto", "estilhaca": false, "cinema": 0,
      "forma": { "tipo": "cone", "alcance": 6.0, "angulo": 70 },
      "dano": 24, "postura": 20, "status": [{ "id": "queimado", "t": 4.0 }],
      "ranks": [ {}, { "status.queimado.t": 5.0 }, { "alcance": 7.5 } ]
    },
    "redemoinho": { "ramo": "espada", "golpes": ["HC"], "pergaminho": "redemoinho", "treino": "tr.redemoinho",
      "ranks": [ {}, { "mov.HC.dmg": 66 }, { "chargeMin": 0.32 } ] },
    "corrente": { "ramo": "espada", "golpes": ["K1", "L2", "L3", "L4"], "licao": { "nivel": 2 }, "treino": "tr.corrente" },
    "machado.base": { "ramo": "machado", "golpes": ["XL1", "XL2", "XL3", "XH"], "requer": ["historia.machado"],
      "treino": "tr.machado", "ranks": [ {}, { "folegoK": 0.9 }, { "mov.XS.obstaculo": 4, "mov.XS.derruba": true } ] },
    "el.mare.canal": {
      "ramo": "elementos", "caminho": "mare", "papel": "canalizacao", "nome": "Gume de Maré",
      "requer": ["historia.despertar", "historia.elemento_agua", "el.mare.lanca", "graduacao.2"],
      "treino": "tr.mare.canal", "custo": 20, "porAcerto": 2, "duracao": 15.0, "recarga": 20.0, "conjura": 0.4,
      "rim": "#5fd0d0", "estado": "congelado",
      "acumulo": { "espada": { "leve": 20, "pesado": 35 }, "arco": { "comum": 25, "tensoCheio": 40 },
                   "machado": { "pesado": 50, "estilhaca": true }, "arremesso": 25 },
      "ranks": [ {}, { "acumuloK": 1.25 }, { "estado.t": 0.5 } ]
    }
  },
  "canal": { "maxAtivas": 1, "flechasQueRecebem": ["rapido", "tenso", "aereo", "triplo"], "arremessos": true, "bombas": false },
  "acumulo": { "trava": 6.0, "travaChefe": 10.0, "queda": 10.0, "esperaQueda": 2.0, "chefeK": 0.5 },
  "base": { "golpes": ["L1", "H"], "acoes": ["mover", "correr", "pular", "escalar", "defesa", "aparo", "esquiva", "abaixar", "execucao"] },
  "supremas": { "maxEquipadas": 1, "chefeCambaleiaACada": 20 },
  "soLendo": { "aposFalhas": 2, "semPratica": { "danoK": 0.85, "custoK": 1.25 }, "praticaAcertos": 15 },
  "treinos": {
    "tr.corrente": { "tecnica": "corrente", "rank": 1, "arena": { "raio": 10 },
      "atores": [ { "brain": "boneco", "pos": [0, 3], "hp": "inf" } ],
      "meta": { "evento": "hit", "filtro": { "move": "L4" }, "qtd": 3, "seguidos": false },
      "limite": 40, "falha": { "tempo": true, "golpeRecebido": false },
      "dica": "dica.corrente", "demo": 4.0 },
    "tr.contra": { "tecnica": "contra", "rank": 1, "arena": { "raio": 10 },
      "atores": [ { "brain": "parceiro", "base": "bandido", "dmgK": 0, "ritmo": 1.6 } ],
      "meta": { "evento": "counterHit", "qtd": 3, "seguidos": true },
      "limite": 60, "falha": { "tempo": true, "golpeRecebido": "zeraSequencia" } }
  },
  "historia": { "flags": ["historia.prologo", "historia.arco", "historia.machado", "historia.rokan", "historia.despertar", "historia.elemento_vento",
                "historia.elemento_agua", "historia.elemento_fogo", "historia.elemento_terra", "historia.elemento_raio"] },
  "estados": { "queimado": { "dps": 4, "postK": 1.15, "tick": 0.5 } }
}
```

- `forma.tipo`: `cone | linha | circulo | aneis | ponto | projetil | avanco | campo | parede | multialvo`. `mira`: `auto | ponto`.
- `papel`: `basica | controle | suprema | canalizacao`. `graduacao.N`: posto mínimo de `graduacao-companheiros.md`. `requer`: flags de `historia.*` (§2.10) que precisam estar gravadas.
- `treinos.*.meta.evento`: o nome de um evento de `w.events`; `filtro`: os campos que o evento precisa ter.
  `falha.golpeRecebido`: `false` (ignora), `"zeraSequencia"` ou `"falha"`.
- `rankK` fica em `progressao.rankK: [1.0, 1.2, 1.4]`. `ranks[i]`: o extra do rank i+1 (acumula com os anteriores). Chaves com ponto (`mov.HC.dmg`) mexem numa cópia de `TUNING`.

## 4. Casos-limite (Edge Cases)

- **Pergaminho repetido** (fase rejogada): não libera nada; vira 50 moedas e avisa «Já conhecida».
- **Nível máximo:** o XP excedente é descartado; a barra mostra «Máx.».
- **Fora da jornada** (Desafios e arena): `w.rules.elementos = false`. Não há espaços de técnica nem
  Essência, e as flechas funcionam como no JS. Isso protege os testes de paridade.
- **Técnica com Essência insuficiente:** não sai; o botão pisca, vibra 20 ms e mostra «Essência».
- **Conjurar no ar:** só técnicas com `noAr: true` (Foice do Vendaval). As outras ficam no buffer até
  o pouso, por no máximo 0,3 s, depois são descartadas.
- **Conjurar com o arco tenso:** a carga do arco é cancelada; a técnica sai e o arco continua na mão.
- **Sem alvo travado:** a técnica de alvo automático sai na direção da câmera; uma de ponto, sem
  arrastar, cai a 6 m à frente.
- **Olho do Tufão em chefe ou armadura:** não puxa; só freia 40%.
- **Garra Relampejante contra parede ou borda:** o avanço para 0,4 m antes do obstáculo (mesma
  colisão do avanço do Espadachim, `nevoa`); não cai de penhasco.
- **Duas supremas:** a segunda não entra no espaço; aparece «Só uma suprema por vez».
- **Suprema com inimigo entrando no meio do cinema:** quem não foi atingido continua normal, mas não
  pode acertar o herói (invulnerável) até o fim do plano.
- **Dança dos Mil Ventos sem alvo a 12 m:** a técnica não sai e a Essência não é gasta («Sem alvos»).
- **Serpente Rubra cortando o caminho de um inimigo encurralado:** se não há como contornar, ele
  atravessa o fogo e fica Queimado. A IA nunca fica presa.
- **Muralha de Xisto em rampa:** a base segue o relevo (`groundAt`) ponto a ponto; se a inclinação
  passar de 35°, a parede encolhe para 3 m.
- **Guardião das Dunas (areia protetora):** cada técnica gasta a reserva como `postura da técnica × 1`.
- **General Silencioso (corte de flechas):** Foice do Vendaval de frente conta como «flecha forte» e
  pode ser cortada. As outras técnicas não são cortadas.
- **Redistribuir pontos:** devolve todos os pontos; os ranks voltam a 1. Os pergaminhos continuam lidos.
- **Técnica equipada que foi redistribuída:** continua no espaço, no rank 1.
- **Combinações entre elementos: fora do escopo por enquanto** (decisão do usuário). Fogo não derrete
  gelo, vento não espalha fogo nem veneno, água não conduz raio. Cada técnica só tem o próprio efeito
  e a interação com os estados que já existem (§2.5). O esquema de dados não tem campo de combinação;
  se ela voltar, entra como lista nova, sem mexer nas técnicas.
- **Técnica de Brasa num congelado:** só o ×1,3 de `frozenK`; o gelo **não** derrete.
- **Treino aberto e um inimigo de verdade acorda perto:** o treino é cancelado sem perda e o herói
  volta ao santuário. O círculo de treino fica longe da trilha (≥ 30 m dos grupos).
- **Pergaminho de elemento antes do despertar:** fica guardado; a técnica aparece como «???» até
  `historia.despertar`.
- **Pergaminho de arco antes do arco:** fica guardado; o treino só abre depois de `historia.arco`.
- **Treino pendente quando Rokan morre:** continua disponível no «Último Pergaminho» de qualquer
  santuário. Nenhuma técnica nem rank se perde.
- **Rejogar as fases 1–4 depois da F4:** o ícone de pincel não volta; o treino é pelo Último Pergaminho.
- **Canalização e troca para o arco:** o elemento passa para o arco; as flechas especiais selecionadas
  continuam só com o próprio efeito.
- **Canalização ativa e a Essência zera** (custo por acerto): a canalização acaba na hora; o golpe que
  zerou ainda leva o elemento.
- **Segunda canalização ativada:** a primeira acaba sem devolução; a recarga da primeira começa.
- **Acúmulo em quem já está no estado:** não soma enquanto o estado dura e depois fica travado (6 s ou
  10 s em chefe). Assim, Congelado + Gume de Maré não prende o inimigo para sempre.
- **Lâmina Rubra num congelado:** soma acúmulo de Queimado; o gelo **não** derrete (sem combinações).
- **Fio do Trovão com o salto e só um inimigo:** a faísca não salta; nada se perde.
- **Canalização e aliados:** o elemento não toca aliados nem companheiros (sem fogo amigo).
- **Técnica de inimigo (§2.11) cortada pela Foice do herói:** as duas somem; nenhuma dá dano.
- **Técnica que custa mais que o teto** (Desgaste alto): não sai, como Essência insuficiente. O teto
  aparece rachado para o jogador ver antes.
- **Esgotamento no meio da canalização:** a canalização acaba na hora; o golpe que zerou a Essência
  ainda leva o elemento.
- **Interrompido antes da soltura:** a Essência volta e o Desgaste também (nada é cobrado).
- **Esgotamento perto de um chefe:** o ajoelhar de 0,8 s pode ser punido. Não há proteção: é a regra.
- **Meditar com inimigo acordado a 25 m:** não é possível (regra do santuário), então o Desgaste fica.
- **Subir de grau no meio da fase:** o máximo novo vale na hora; o Desgaste já acumulado continua igual.

## 5. Dependências (Dependencies)

| Sistema | Relação |
|---|---|
| `combate.md` | foco, Fim do Duelo, aparo e esquiva perfeita dão Essência; Base × lições; gate de todos os combos (§2.2) |
| `arco.md` | chaves das flechas, seletor de flecha, estados congelado/envenenado/paralisado, fórmulas A1–A6 |
| `adversarios.md` | reação dos inimigos às técnicas (escudo segura Lança de Maré de frente; escudo não segura Brasa) |
| `chefes.md` | `kChefe`, imunidades (puxão), areia protetora, corte de flechas |
| `equipamento-folego.md` | `sabe()`, `inv.tecnicas`; técnica bloqueada quando exausto |
| `inventario-criacao.md` | munição das flechas especiais; aba Técnicas da bolsa; cinto; o arco do mestre é `unica` |
| `design/narrative/roteiro.md` | conta as cenas que gravam as flags `historia.*` (§2.10): Prólogo, arco da Suzu, Despertar, treinos; os nomes Essência, Rokan, Suzu e Arco do Grou batem com ele |
| `fases.md` | onde ficam os pergaminhos; `xpK` por fase; ponto por chefe; Prólogo; onde o mestre aparece |
| `equipamento-folego.md` (seção Machado) | golpes `XL1`–`XS`, troca pelo anel de armas, obstáculos |
| `planos-missoes.md` | recrutas como parceiros de treino depois de `historia.rokan` |
| `graduacao-companheiros.md` | os graus liberam os espaços de técnica (Pena, Asa, Voo), as canalizações (Asa) e as supremas (Céu); companheiros com técnicas próprias |
| `chefes.md` (seção Novo) | Sōta e Haizumi usam técnicas do herói (§2.11) |
| Código | `sim.gd sabe(w, key)` vira `nivel(w, key) -> int` (0 = não sabe) e `sabe = nivel > 0`; `startBow/runBow/airBow` passam a chamar `sabe("arco.*")` |

Este documento pede que `arco.md` e `equipamento-folego.md` citem `habilidades.md` nas suas dependências.

## 6. Critérios de aceitação (Acceptance Criteria)

- [ ] Depois do Prólogo, o herói só tem a Base: □□ sai `L1` duas vezes (não `K1`), □△ sai `H`, correndo + □ sai `L1`, o chute solto funciona, não há botão de arco e a barra da Essência está selada.
- [ ] No nível 2, a Corrente de Cortes fica «disponível»; com o mestre, 3 Golpes Finais em 40 s a ensinam, e □□□□ passa a sair `L1 K1 L3 L4`.
- [ ] Antes de `historia.arco`, `sabe(w, "arco.base")` é false; depois da Lição do Arco com a Suzu (logo após o Ronin da Ponte), o botão Arco/Espada aparece.
- [ ] Antes de `historia.despertar`, a barra da Essência aparece selada e não sobe com acertos; no Despertar, acende cheia (100).
- [ ] Treino: com a mesma semente e as mesmas entradas, o resultado (vence/perde) é sempre o mesmo. Depois de 2 falhas aparece «Aprender só lendo»; a técnica aprendida assim dá −15% de dano até 15 acertos em luta.
- [ ] Ler o pergaminho Redemoinho só deixa a técnica disponível; `sabe(w, "HC")` só fica true depois do treino (4 bonecos com um giro).
- [ ] Sem Corte da Raiz: △ depois da esquiva perfeita sai `H`, não `T`; abaixar + △ também sai `H`.
- [ ] Com o arco, a partir de 100 de fôlego, o 17º tiro rápido seguido zera a barra e deixa o herói exausto; o 18º não sai durante a exaustão.
- [ ] O Tiro Tenso com carga cheia gasta 14 de fôlego; uma Rajada de 10 flechas gasta 26.
- [ ] Com o arco e sem Flecha de Veneno aprendida, ○ não dispara veneno; □△ na jornada sai Tiro Tenso.
- [ ] A flecha de gelo na jornada gasta 1 flecha de gelo e 0 de foco; sem munição, cancela com `noAmmo`.
- [ ] XP: vencer a Fase 1 inteira (sem repetir grupos) deixa o herói no nível 5, com 1378 de XP e 5 pontos (4 + 1 do General).
- [ ] Rank 3 recusado no nível 7 («Nível 8 necessário»); aceito no nível 8 com 2 pontos.
- [ ] Essência: um Fim do Duelo dá +25; 4 s sem inimigo acordado a 25 m começa +3/s, parando em 50.
- [ ] Leque de Brasas (rank 1) num Bandido de vida cheia: 24 de dano e Queimado 4 s (16 no total).
- [ ] Punho da Montanha num Bandido congelado causa 48 e quebra o gelo; Leque de Brasas num congelado causa round(24 × 1,3) = 31 e **não** quebra o gelo.
- [ ] Coração da Montanha (100 de Essência) derruba 6 Ashigaru de uma vez, e cada um leva 50; com uma suprema equipada, a segunda não entra no espaço.
- [ ] Garra Relampejante paralisa um Bandido por 0,8 s; no rank 3, por 1,2 s.
- [ ] Interrompido antes da soltura: a Essência volta e a recarga fica em 2 s.
- [ ] Desafio do General: nenhum botão de técnica aparece e o registro de eventos bate com o JS.
- [ ] Toque: os 3 espaços e o seletor de flecha aparecem sem cobrir o losango □△○✕ em 19,5:9 e 16:9 (captura em `production/qa/evidence/`).
- [ ] Antes de `historia.machado`, o anel de armas não tem o machado; depois da Lição do Machado, □□□ sai `XL1 XL2 XL3`.
- [ ] Depois de `historia.rokan`, nenhum santuário tem o ícone de pincel, e «Último Pergaminho» abre o menu Treinar com Suzu, Iwao ou Masato de parceiros.
- [ ] Gume de Maré ativo: 5 cortes leves num Bandido o congelam; o 6º corte nos 6 s seguintes não soma acúmulo.
- [ ] Canalização: ativar gasta 20 de Essência e cada acerto canalizado mais 2; com outra canalização ativada, a primeira acaba.
- [ ] Lâmina Rubra com o machado: um `XH` numa paliçada a incendeia e ela cai em 3 s sem outro golpe.
- [ ] Com Fio do Trovão, uma Flecha de Veneno não leva o trovão; um tiro rápido leva.
- [ ] A espada canalizada mostra o rim-glow na cor do Caminho; nenhum texto aparece na luta (captura em `production/qa/evidence/`).
- [ ] Sōta lança a Foice do Vendaval com a arma acesa 0,5 s antes; o aparo de Haruki a segura sem perder postura.
- [ ] Desgaste (grau Pena): três Foices do Vendaval (25) deixam o teto em 81,25 e a barra não passa disso; 4 s de calma depois, o teto sobe 1 por segundo.
- [ ] Uma técnica que zera a Essência põe o herói em Esgotamento: ajoelha 0,8 s e, por 6 s, T1–T3 ficam apagados e um aparo não dá Essência.
- [ ] Espada, chute, esquiva e arco nunca mudam a Essência nem o Desgaste, nem com a barra em Esgotamento.
- [ ] Com Desgaste ≥ 45% do máximo, o combo leve da espada dá 10% a menos de dano (9 → 8 no 1º corte).
- [ ] Uma elite de grau Pena solta 2 técnicas e fica ofegante 3 s, e a postura dela não se recupera nesse tempo.
- [ ] Nenhum texto de cansaço aparece na luta: só a barra rachada, a respiração e a postura do corpo (captura em `production/qa/evidence/`).
