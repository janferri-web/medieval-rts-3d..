---
status: draft
date: 2026-12-19
author: game-designer (Claude)
approved-by: pendente
system: fases
data: lamina-godot/data/balanco/fases.json
---

# Fases e Mapa do Mundo — Lâmina: Jornada Samurai

## 1. Visão geral (Overview)

A jornada é uma sequência de **5 fases**, escolhidas numa tela de **Mapa do Mundo**. Cada fase é uma
**região semiaberta** com:
- vários grupos de inimigos;
- santuários (ponto de retorno, criação; em alguns, o Mestre Rokan e o Mascate);
- material raro para coletar;
- pergaminhos escondidos;
- mini-chefes;
- um **chefe no fim**.

Antes da Fase 1 há um **Prólogo**: uma cena pequena e separada, o **pátio do clã Shirahane em
Hinokura** no dia do Festival da Primavera, onde o Mestre Rokan ensina as ações de base, seguido da
noite da traição (§2.6). Depois da F1, o Dojo das Folhas Vermelhas vira o **esconderijo**, o hub onde
ficam Rokan e os recrutas (§2.4). A Fase 5 é a **invasão de Hinokura**, em 7 etapas (§2.7), montada com
as informações e os recrutas juntados nas fases 1–4 (`planos-missoes.md`).

Vencer o chefe libera a fase seguinte. A região que já existe, **A Floresta dos Antigos**
(400 × 450 m, 12 locais, 4 mini-chefes e o General Silencioso no dojo; `coroas/LAMINA-JOGO.md`
§Jornada), é a **Fase 1**. As fases seguintes reaproveitam os chefes prontos (Espadachim da Névoa,
Guardião das Dunas) e os arquétipos dos mini-chefes. No celular, uma fase leva de **15 a 30 minutos**,
com santuários a no máximo ~6 minutos de jogo um do outro.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 As cinco fases

| # | Fase | Tema | Chefe | Mini-chefes | Nível sugerido | Material raro |
|---|---|---|---|---|---|---|
| 1 | **A Floresta dos Antigos** (existe) | cedros, rio, cachoeira, templo, dojo | General Silencioso | Ronin da Ponte, Monge Guardião, Mestre Ancestral, Comandante Kurogane | 1–5 | Cogumelo-Sombra |
| 2 | **O Pântano das Mil Lanternas** | brejo de juncos, palafitas, névoa, lanternas que flutuam na água | Espadachim da Névoa | Ronin das Lanternas (arquétipo `ronin`), Capitão Vermelho (`capitao`) | 5–8 | Cristal de Geada (grutas frias sob o brejo) |
| 3 | **A Costa das Dunas Cantantes** | dunas à beira-mar, navios encalhados, farol em ruínas, santuário enterrado | Guardião das Dunas | Monge do Sal (`sohei`), Comandante Akagane (`comandante`) | 8–11 | Pólvora Negra (naufrágios) |
| 4 | **Os Picos da Geada Eterna** | montanha nevada, pontes de corda, mosteiro no penhasco | Mestre Ancestral Desperto (o mini-chefe da F1 promovido) | Ronin do Desfiladeiro (`ronin`), Monge da Avalanche (`sohei`) | 11–14 | Cristal de Geada |
| 5 | **Hinokura, a Vila Ocupada** (antes «A Fortaleza do Corvo de Cinzas») | vila de arrozais e forjas num vale; canais velhos, armazéns de arroz, muralha de madeira, pátio do clã, Salão das Duas Asas no alto; casas em chamas depois do levante | **novos** (a desenhar em `chefes.md`): **Haizumi**, o Senhor do Corvo de Cinzas (ou a Vigília das Três Lâminas, §4); **Tadamasa** e **Sōta** no meio da invasão | Comandante Kurogane (volta, `comandante`), Guarda Gêmea (2 Cinzentos de elite) | 14–17 | Pólvora Negra e Ferro Velho |

**Mistura de inimigos por fase** (tipos de `lamina-godot/sim/jornada/dados/inimigos.gd`; as variantes
mudam só o traje e alguns números, em `fases.json → variantes`)

| Fase | Comuns | Variantes novas | Perigo do lugar |
|---|---|---|---|
| 1 | Bandido, Lanceiro Bandido, Ashigaru, Arqueiro, Shinobi, Brutamontes, Samurai | — | — |
| 2 | Bandido, Arqueiro (nas palafitas), Lanceiro Bandido, **muitos** Shinobi | Shinobi do Pântano (kunai com veneno) | **gás do brejo** (envenena; vento dispersa por 10 s); água rasa (−15% de velocidade) |
| 3 | Ashigaru, Arqueiro, Brutamontes, Bandido | Saqueador das Dunas (Bandido com cimitarra curta) | areia funda (−20% de velocidade, esquiva −15%); rajada de vento que desvia as flechas (±0,04 rad) |
| 4 | Samurai, Shinobi, Arqueiro, Ashigaru | Ashigaru de Inverno (mais postura), Arqueiro da Neve (camuflado até 12 m) | neve funda (a corrida gasta +20% de fôlego); gelo fino na ponte (o golpe pesado racha e derruba) |
| 5 | todos | **Cinzento** (Samurai de elite dos Corvos de Cinza, pele seca: guarda 50%, riposta 40%); Soldado do Corvo com escudo (o machado o tira) | casas em chamas depois do levante (zonas que **queimam**); arqueiros na muralha (até Suzu limpá-la); canais rasos (água rasa da F2) |

**Por que cada chefe está ali** (`roteiro.md` §3.4; os nomes e os números não mudam)

| Fase | Chefe ou mini-chefe | Razão na história |
|---|---|---|
| 1 | Ronin da Ponte | mercenário pago por Kurogane com o imposto, para segurar a ponte («não para morrer nela»): rende-se |
| 1 | Monge Guardião | guarda o próprio templo; não serve aos Corvos. Ensina o Golpe do Clarão |
| 1 | Mestre Ancestral (eco) | mestre de Rokan e de Haizumi, bebido por Haizumi; o eco ataca qualquer um. Na luta vem o Despertar |
| 1 | Comandante Kurogane | mercenário que comanda as tropas e cobra os impostos; luta por ouro. **Foge ferido** (§4) |
| 1 | General Silencioso | general Kuroha honrado, preso pela Marca de Cinza; guarda o dojo da floresta. Liberto, entrega a Lâmina do Silêncio |
| 2 | Ronin das Lanternas | mercenário pago com o imposto |
| 2 | Capitão Vermelho | mercenário das barcaças; guarda o Livro das Barcaças |
| 2 | Espadachim da Névoa | senhor do pântano, chantageado: as lanternas dos mortos do povo dele estão reféns |
| 3 | Monge do Sal | guardião do próprio lugar |
| 3 | Comandante Akagane | Kuroha traidor, primo de Haizumi; guarda o porto dos navios de mercenários |
| 3 | Guardião das Dunas | aliado por convicção («um só senhor acaba com as guerras»); o único que conversa |
| 4 | Ronin do Desfiladeiro | mercenário pago com o imposto |
| 4 | Monge da Avalanche | guardião do próprio lugar |
| 4 | Mestre Ancestral Desperto | o espírito no mosteiro-prisão ataca guardas e presos; perdoa Rokan antes de se desfazer |
| 5 | Tadamasa, o Ancião de Cinza | o ancião Shirahane que vendeu a senha; desmascarado no conselho, foge e espera no pátio do clã |
| 5 | Comandante Kurogane | defende o portão com reforços |
| 5 | Guarda Gêmea | dois Cinzentos de elite, guardas da cela de Sōta |
| 5 | Sōta, o Herdeiro Tentado | o irmão, que aceitou a oferta de Haizumi; a prova pedida é matar Haruki |
| 5 | Haizumi, o Senhor do Corvo de Cinzas | chefe dos Corvos de Cinza, sobre o Santuário-Raiz |

**Chefes novos da Fase 5** (conceito; o desenho completo fica em `chefes.md`, seção «Novo»)

| Chefe | Etapa | Conceito de habilidade |
|---|---|---|
| **Tadamasa, o Ancião de Cinza** | 4, pátio do clã (o mesmo do Prólogo) | Fase 1: o estilo puro da guarda Shirahane, muito aparo e riposta, **sem golpe vermelho**; o chute e o golpe forte (e o machado) abrem a guarda. Fase 2: **rajadas vermelhas** de Essência emprestada, cada uma seguida de uma pausa em que ele tosse cinza (janela aberta); cada rajada o desgasta mais. Não morre: ajoelha |
| **Sōta, o Herdeiro Tentado** | 6, cela aberta sob o salão | espelho de Haruki: os golpes do tutorial, mais rápidos, a **Foice do Vendaval** e a **Garra Relampejante**; **pressão de Essência** em volta dele (a Essência de Haruki cai). Na fase 2, o Fim do Duelo vira **«Baixar a espada»**: sem golpe final, só a cena da pena branca. Luta curta, 2–3 min |
| **Haizumi, o Senhor do Corvo de Cinzas** | 7, Salão das Duas Asas | fase 1: o estilo Kuroha e os corvos de cinza (olhos e projéteis); fase 2: **técnicas roubadas dos cinco Caminhos**, o espelho de tudo o que Haruki aprendeu. O Fim do Duelo final é **«Cortar a Marca»** (final único) |

### 2.2 Estrutura de uma fase

| Elemento | Regra | Fase 1 (existe) | Fases 2–5 (alvo) |
|---|---|---|---|
| Tamanho | semiaberta, trilhas e atalhos | 400 × 450 m | 300–450 m de lado |
| Locais nomeados | cada um com um marco visual | 12 | 8–12 |
| Grupos comuns | 2 a 6 inimigos; dormem no posto (`ENCONTROS`) | 8 | 8–9 |
| Mini-chefes | arena própria; deixam recompensa e 3–5 do raro | 4 | 2 |
| Chefe | no fim da trilha principal, atrás de um santuário | General | 1 |
| Santuários | descanso (meditar enche a Essência), retorno, Criar, Mapa do Mundo, Viajar | 6 | 5–6 |
| Mestre Rokan (treinos) | em santuários marcados com o ícone de pincel (§2.6) | 3 + Cachoeira | 2–3 |
| Mascate Gonbei (loja e boatos) | ao lado de santuários (`inventario-criacao.md` §2.6) | 3 | 3 |
| Obstáculos (machado) | paliçadas, barricadas, correntes e rocha solta que fecham atalhos e desvios (abaixo) | 0 | 2–4 |
| Missões secundárias | mensageiros e prisioneiros nos desvios (`planos-missoes.md` §2.3) | 1 | 2 |
| Pergaminhos | no mapa e com os chefes (`habilidades.md` §2.2–2.4) | 7 + 2 receitas | 4–5 |
| Nós de coleta | voltam a cada descanso | ~30 | 25–35 |

- **Encontros** funcionam como hoje (`coroas/src/lamina/jornada/mundo.js`):
  - Os inimigos dormem no posto e veem mal quem chega por trás devagar.
  - Acordados, desistem se o herói foge para longe.
  - **Grupo vencido fica vencido.** No descanso, só os grupos não vencidos voltam inteiros ao posto.
- **Chefes:** uma vez vencidos, ficam vencidos.
- **Fim do Duelo em mini-chefe** (decisão do usuário): não mata na hora, como nos chefes grandes.
  - Quebrar a postura e executar tira **25% da vida máxima**, com a cena de execução curta.
  - Se a vida já está em 25% ou menos, a execução mata.
  - Os chefes de fase mantêm as regras próprias: General 12%, Névoa e Dunas 15% (`chefes.md`).
- **Trilha principal × desvios:**
  - A trilha liga a entrada ao chefe e passa por 3 ou 4 santuários.
  - Os desvios guardam os mini-chefes **opcionais**, os pergaminhos opcionais e mais coleta.
  - Mini-chefes que a história pede ficam **na trilha** (abaixo).
  - Dá para chegar ao chefe pulando metade dos grupos. Quem fizer isso chega mais fraco, e o jogo deixa.

**Trilha principal da Fase 1** (decisão do orquestrador, `design/narrative/roteiro.md` §9)

| Ordem | Local | O que acontece | Obrigatório? |
|---|---|---|---|
| 1 | Caminho dos Cedros (santuário da Entrada, Mascate) | Haruki acorda na margem; primeiro grupo e dica do assassinato | sim |
| 2 | **Ponte do Ronin** (santuário da Ponte, Mestre Rokan) | mini-chefe **Ronin da Ponte**; depois, a Suzu entrega o **Arco do Grou** e faz a Lição do Arco | **sim** |
| 3 | Riacho das Pedras | grupo | sim |
| 4 | **Gruta dos Ancestrais** | mini-chefe **Mestre Ancestral**; dentro da luta, o **Despertar** (`habilidades.md` §2.10) | **sim** |
| 5 | Cachoeira Sagrada (círculo de treino) | pergaminho e treino do Caminho da Ventania | sim (é o 1º elemento) |
| 6 | Clareira dos Guerreiros (santuário, Mestre Rokan) | grupo grande | sim |
| 7 | Escadaria dos Espíritos (santuário, Rokan e Mascate) | Guardas da Escadaria | sim |
| 8 | Dojo das Folhas Vermelhas (santuário do Dojo) | **General Silencioso** | sim |
| — | desvios: Templo (Monge Guardião), Bosque de Bambu, Aldeia (Mascate), Acampamento (Kurogane) | mini-chefes e pergaminhos opcionais | não |

- **Portão do vento:** o torii no pé da Escadaria só abre com `historia.despertar`. Assim, ninguém
  chega ao General sem ter passado pela Gruta.
- **Nota de nível:** a Gruta fica a oeste (x −146 em `regioes/floresta.js`). A trilha principal
  precisa de um caminho da Ponte/Riacho até a Gruta e da Gruta até a Cachoeira e a Clareira. Isso
  exige um ajuste de traçado na região exportada (`level-designer`).

**Obstáculos de madeira e pedra (machado, F2 em diante)** (`equipamento-folego.md`, seção Machado)

| Obstáculo | Resistência (pontos) | Quebra com | Onde |
|---|---|---|---|
| Paliçada | 2 | golpes pesados do machado (`XL3`, `XH` = 1; `XS` = 2); a Lâmina Rubra no machado a incendeia | F2–F5: fecha desvios (baú, pergaminho opcional, missão) e atalhos entre santuários |
| Barricada | 4 | o mesmo; Iwao quebra 2 no levante (F5) | F5: ruas da vila |
| Corrente | 1 | golpe pesado do machado ou Bomba de Fogo | F3: missão dos remadores |
| Rocha solta | 4 | só o machado com o Peso da Montanha (`habilidades.md` §2.4b) | F3–F5: 1–2 por fase, segredos de volta |
| Portão reforçado | — | só por roteiro (a carga de Genta na F5) | F5: portão da vila |

- **Nunca na trilha principal antes da F2:** a F1 não tem obstáculos (o machado chega na F2). Rejogar a
  F1 com o machado não muda nada (pergunta aberta: pôr 1–2 segredos de volta na F1?).
- **Obstáculo quebrado fica quebrado** (vai no save, como os grupos vencidos). Rejogar a fase o devolve.
- **Leitura:** a paliçada tem cordas brancas nos nós e lascas claras; a rocha solta tem rachaduras ocre.
  Perto dela, o botão de interagir mostra o ícone do machado (o «Rachar»).

### 2.3 Pergaminhos por fase

Os pergaminhos seguem `habilidades.md`. Esta tabela é a fonte da posição de cada um.

| Fase | Espada | Arco (com a Suzu) | Elementos | Receitas |
|---|---|---|---|---|
| 1 | lições do mestre nos níveis 2–4 (Corrente, Corte Duplo, Investida, Contra-Relâmpago); pergaminhos: Clarão (Monge Guardião), Redemoinho (bambu), Saltos do Falcão (crista), Corte da Raiz (templo) | **Arco do Grou** + `arco.base` (Ponte do Ronin); Veneno (Aldeia), Triplo (Acampamento) | **Despertar** (Gruta); **Caminho da Ventania** + Foice do Vendaval (Cachoeira Sagrada) | Nota do Artilheiro, Rolo do Shinobi |
| 2 | **Racha-Cedro** + `machado.base` (palafitas, com Iwao) | Gelo (palafita: ofício da Suzu, sem Essência), Rajada Dourada (Capitão Vermelho) | Olho do Tufão (mapa); **Caminho da Maré** + Lança de Maré (Espadachim da Névoa) | — |
| 3 | — | Explosiva (farol), Chuva (Monge do Sal) | **Caminho da Brasa** + Leque de Brasas (santuário enterrado); Jardim de Geada (Akagane); **Caminho da Rocha** + Punho da Montanha (Guardião das Dunas) | — |
| 4 | — | Trovão (mosteiro) | Serpente Rubra (mapa), Muralha de Xisto (Monge da Avalanche), Inverno da Grande Onda (Ronin do Desfiladeiro); **Caminho do Trovão** + Garra Relampejante (Mestre Desperto) | — |
| 5 | — | — | Dança dos Mil Ventos, Sol Caído, Coração da Montanha (mapa); Teia Relampejante (Guarda Gêmea); Céu Partido (Kurogane) | — |

- As 5 técnicas básicas (a) chegam até o fim da F4, uma por Caminho. As supremas (c) ficam quase todas
  para a F5; a do Caminho da Maré chega na F4.
- A Flecha de Gelo (F2, palafita) vem **antes** do Caminho da Maré (chefe da F2), porque é ofício do
  arco (`habilidades.md` §2.3).

### 2.4 Mapa do Mundo

- **Tela:** um rolo de pintura horizontal, em tinta, que se arrasta com o dedo. Nele ficam os 5 nós
  ligados por uma estrada.
- **Nó bloqueado:** silhueta em tinta, com o nome em «???» e o aviso «Vença o chefe de [fase anterior]».
- **Nó liberado** (tocar mostra o painel):
  - nome, nível sugerido e tempo de jogo;
  - grupos vencidos x/y, pergaminhos x/y, mini-chefes x/y;
  - estado do chefe.
- **Partir:** escolhe o santuário de chegada entre os já ativados na fase. Na primeira vez, é a entrada.
- **Como se abre:** pelo santuário (opção Mapa do Mundo) ou pelo menu inicial, botão «Jornada» →
  Mapa do Mundo.
- **Vencer o chefe:**
  - aparece a tela «Fase concluída» (tempo, XP, pergaminhos x/y);
  - +1 ponto de técnica (`habilidades.md` §2.1);
  - a fase seguinte é liberada no mapa, com uma animação de tinta.
  - O herói **continua na fase** e pode explorar o que faltou. Volta ao mapa por qualquer santuário.
- **Viajar:** no menu do santuário, ir para outro santuário já ativado da **mesma** fase.
  Leva 1,5 s de tela de tinta.
- **Nó de Hinokura (F5):** abre com o Mestre Desperto vencido **e** as 9 informações principais
  (`planos-missoes.md` §2.1). Sem elas, o painel mostra «Faltam planos» e onde achar cada uma.
- **Compromisso da invasão:** do conselho de guerra até a vitória sobre Haizumi, o mapa só mostra
  Hinokura (`planos-missoes.md` §2.7).

**O esconderijo: o Dojo das Folhas Vermelhas** (`roteiro.md` §4.2, §9.3 linha 5)
- **Quando:** depois do General Silencioso (fim da F1), o santuário do Dojo ganha a opção «Entrar no
  esconderijo», e o Mapa do Mundo ganha um nó pequeno, **Esconderijo**, entre a F1 e a F2 no rolo.
- **O que é:** uma **cena pequena e separada** (`res://data/esconderijo/`), como o Prólogo: o pátio do
  dojo, a varanda, a pilha de lenha, a Mesa dos Planos e um círculo de treino. Carrega rápido; não tem
  encontros nem coleta.
- **Quem está lá:** Rokan (até a F4, com o ícone de pincel), o Mascate Gonbei (sempre), e os recrutas
  conforme entram (Suzu depois da F1, Iwao depois da F2, Genta depois da F3, Masato e os presos
  libertos depois da F4), mais os voluntários das missões.
- **Menu:** é um santuário completo (Descansar, Criar, Técnicas, Mapa do Mundo), mais a Mesa dos Planos
  e, com a F5 liberada, «Reunir o conselho» (etapa 1 da invasão).
- **Depois da F4:** o lugar de Rokan fica com o Último Pergaminho sobre a esteira; tocar abre o treino
  (`habilidades.md` §2.9).

### 2.5 Rejogar, revanche e salvar

| Ação | O que volta | Recompensa |
|---|---|---|
| **Rejogar** fase vencida (Mapa do Mundo → «Rejogar») | todos os grupos comuns e todos os nós | 25% do XP (`habilidades.md` H2); materiais normais; pergaminhos e itens únicos não voltam |
| **Revanche** com chefe ou mini-chefe (no santuário mais perto da arena) | só aquele chefe | 25% do XP e o material raro (6); sem pergaminho nem ponto |
| **Salvar** | automático: descanso, vitória sobre grupo ou chefe, item pego, troca de fase, app em segundo plano (`NOTIFICATION_APPLICATION_PAUSED`) | — |
| **Voltar ao jogo** | sempre no último santuário, com a bolsa, os grupos vencidos e os itens pegos como estavam | — |

### 2.6 Prólogo, Mestre Rokan e Suzu

**Prólogo: o pátio do clã Shirahane, em Hinokura** (`roteiro.md` §5 e §9.2)
- **O que é:** uma **cena pequena e separada** (`res://data/prologo/`), e não um estado de uma região.
  Tem o pátio do clã no dia do Festival da Primavera, o santuário do pátio, o lago com pedras, o muro
  baixo, o telhado dos guerreiros e o portão dos fundos, montados com as **peças da vila de Hinokura**.
  - As mesmas peças servem à F5: o pátio do Prólogo é a arena de Tadamasa (etapa 4). Fazer o pátio uma
    vez paga as duas cenas.
  - Carrega rápido e não tem encontros, coleta nem Mapa do Mundo.
  - Usa os mesmos atores da sim: bonecos e o mestre como parceiro, com `dmgK 0`.
- **Duração:** ~6 min, em 12 lições curtas (os beats de `design/narrative/roteiro.md` §5): mover,
  câmera, correr e fôlego, pular e agarrar a borda, corte leve, golpe forte contra escudo, chute,
  guarda e postura, aparo, esquiva do vermelho, quebrar a postura e o Fim do Duelo, santuário.
  - Cada lição usa a regra de treino de `habilidades.md` §2.9: o botão pulsa, a repetição é na hora e
    não há morte.
- **Fim:** a noite da traição (Haruki abre o portão dos fundos; o General entra; 10 s de controle; o
  iai; a queda da ponte no rio) grava `historia.prologo` e carrega a Fase 1 no Caminho dos Cedros.
- **Salvar:** se o app fechar no meio, volta para a última lição vencida.
- **Rever:** «Treinar o básico» no menu do Mestre Rokan repete qualquer lição, sem recompensa.

**Onde o Mestre Rokan aparece** (ícone de pincel no santuário e no mapa)

| Fase | Santuários com o mestre | Treinos que costumam cair ali |
|---|---|---|
| 1 | Ponte, Clareira, Escadaria; círculo de treino da Cachoeira Sagrada | lições da espada, Clarão, Redemoinho, Falcão, Raiz, Ventania |
| 2 | entrada, palafitas | Olho do Tufão, Lança de Maré, ranks |
| 3 | santuário enterrado, duna do farol | Leque de Brasas, Punho da Montanha, Jardim de Geada |
| 4 | entrada, mosteiro (até a cena da morte dele, `roteiro.md` §4.4) | Garra Relampejante, Serpente, Muralha, Inverno da Grande Onda |
| 5 | — (Rokan morreu na F4): «Último Pergaminho» em todos os santuários e no esconderijo, com os recrutas de parceiros | supremas e ranks finais |

- **Suzu** faz os treinos do arco onde está: Ponte do Ronin (F1), palafitas (F2), F4 e F5. Na F3, o
  Mestre Rokan faz o treino do arco com a mão boa.
- **Iwao** dá o machado e faz a Lição do Machado nas palafitas (F2); depois, no esconderijo.
- **Depois de `historia.rokan`**, rejogar as fases 1–4 não traz Rokan de volta: os santuários marcados
  usam o Último Pergaminho (`habilidades.md` §2.9).

### 2.7 Fase 5: a invasão de Hinokura (7 etapas)

Fonte: `roteiro.md` §8.1 e §8.3. A F5 é uma região semiaberta como as outras, com santuários entre as
etapas e sem cronômetro. A região se monta com a foto dos Planos (`planos-missoes.md` §2.7).

| # | Etapa | Local | Como se joga | Santuário antes | Planos que usa | Chefe |
|---|---|---|---|---|---|---|
| 1 | Conselho de guerra | esconderijo (cena separada) | cena de 90 s; Tadamasa foge num voo de corvos | — | Carta de Tadamasa, Rota dos Navios | — |
| 2 | Infiltração | canais velhos → armazéns de arroz | **trecho furtivo**, de noite: assassinato pelas costas, sem alarme. 3 grupos + 1 (aviso de Tadamasa) | Boca dos Canais | Mapa dos Canais, Rodízio da Guarda (rondas no mapa); Carta nº 2 (−1 grupo) | — |
| 3 | Levante dos trabalhadores | praça do sino, ruas da vila | Haruki toca o sino (G); cena de 45 s; depois **combate com aliados**, 3 grupos, casas em chamas | Armazém | Sinal do Sino, Lista do Imposto; Carta nº 3 (atalho da forja) | — |
| 4 | Tadamasa | pátio do clã (o do Prólogo) | duelo | Praça do Sino | — | **Tadamasa** |
| 5 | Batalha do portão | portão interno e muralha | defender Genta 15 s enquanto ele arma a carga; Suzu limpa a muralha; 2 grupos; Masato abre o portão quando Kurogane chega a 50% | Pátio do Clã | Livro das Barcaças (reforços), Rodízio (2 guardas); Carta nº 4, Decreto | **Kurogane** (mini, `hpK 1,6`) |
| 6 | O irmão | cela sob o Salão das Duas Asas | mini-chefe Guarda Gêmea; depois o duelo com Sōta; cena de 40 s | Portão Interno | Gravura do Pacto | Guarda Gêmea (mini), **Sōta** |
| 7 | Haizumi | Salão das Duas Asas, sobre o Santuário-Raiz | duelo final; Sōta fica ao lado na cena, não na luta | Escadaria do Salão | — | **Haizumi** |

**Regras da invasão**
- **Alarme na infiltração** (etapa 2): um guarda que vê Haruki grita depois de 1,5 s. Se não for
  calado antes, o grupo mais perto acorda e vem; o trecho **não** recomeça. No celular, falhar o furtivo
  não pode custar a sessão.
- **Levante** (etapa 3): aliados de `planos-missoes.md` §2.5. A etapa acaba quando os 3 grupos caem.
- **Pergaminhos da F5:** os de §2.3 (Dança, Sol Caído e Coração no mapa; Teia com a Guarda Gêmea; Céu
  Partido com Kurogane). Os treinos são pelo Último Pergaminho.
- **Santuários:** 6 (Boca dos Canais, Armazém, Praça do Sino, Pátio do Clã, Portão Interno, Escadaria do
  Salão), a no máximo ~6 min um do outro (P2).
- **Tempo:** ~40 min sem as opcionais e ~35 min com elas (`planos-missoes.md` P5). Passa da meta,
  como a F1.
- O mestre e a Suzu nunca ficam num santuário sem saída para o Mapa do Mundo. Quem tem um treino
  pendente sempre chega a eles com «Viajar» (§2.4).

## 3. Fórmulas (Formulas)

**P1. Tempo de uma fase (primeira vez):**
`t = L / (v × κ) + G × tG + M × tM + tC + tExp + T × tT`

| Símbolo | Valor F1 | Descrição |
|---|---|---|
| L | ~900 m | trilha principal + desvios feitos |
| v | 5,2 m/s | `player.run` |
| κ | 0,6 | trilha sinuosa, aproximação devagar por trás, paradas |
| G × tG | 8 × 75 s | grupos comuns |
| M × tM | 4 × 120 s | mini-chefes (com uma morte, em média) |
| tC | 240 s | chefe (com 1–2 tentativas) |
| tExp | ~180 s | coleta (30 nós × 0,6 s), bolsa, criação, leitura |
| T × tT | 12 × 60 s | treinos com o mestre e a Suzu (ditado + demonstração + desafio, `roteiro.md` §7.1) |

- F1 sem os treinos: 288 + 600 + 480 + 240 + 180 = 1788 s ≈ 30 min.
- F1 com os 12 treinos (4 lições, 4 pergaminhos de espada, 3 do arco, 1 da Ventania): 1788 + 720 =
  **2508 s ≈ 42 min**. **Passa da meta de 30.**
  - A Floresta é a fase-escola: concentra quase todos os treinos do jogo.
  - Os santuários dividem a fase em ~7 trechos de no máximo 6 min (P2). Assim, cada sessão curta
    continua possível, mas a fase inteira não cabe numa sessão só.
  - Proposta (pergunta aberta): mostrar a Floresta no Mapa do Mundo em dois trechos. O 1-A vai da
    entrada ao Despertar; o 1-B, da Cachoeira ao General. Cada um fica com ~20 min.
- F2–F5: 8 grupos, 2 mini-chefes e ~5 treinos: 288 + 600 + 240 + 240 + 180 + 300 = **1848 s ≈ 31 min**.
- Rejogar uma fase vencida (sem treinos nem leitura) leva ~15–18 min.

**P2. Distância entre santuários:** `tEntre = trecho / (v × κ) + grupos no trecho × tG ≤ 360 s`.
- Na prática, no máximo 2 grupos (ou 1 mini-chefe) e ~250 m de trilha entre santuários.
- Isso limita o que se perde ao morrer a ~6 min, um tamanho que cabe numa partida no celular.

**P3. Escala dos inimigos comuns:**
- `vida = hpBase × inimigoK.hp`
- `dano = dmgBase × inimigoK.dano × DIFFICULTY.dmg` (o dano depois da proteção da veste)

| Fase | xpK | inimigoK.hp | inimigoK.dano |
|---|---|---|---|
| 1 | 1,0 | 1,0 | 1,0 |
| 2 | 1,4 | 1,15 | 1,1 |
| 3 | 1,9 | 1,3 | 1,2 |
| 4 | 2,5 | 1,5 | 1,3 |
| 5 | 3,2 | 1,7 | 1,4 |

- **Quantos golpes o herói aguenta** (220 de vida, ataque de 13 de um Bandido):
  - F1 de Roupas de Viagem: 220 / 13 = **17**.
  - F5 com Placas (proteção 0,3): 220 / (13 × 1,4 × 0,7) = 220 / 12,7 = **17**.
  - A veste melhor compensa a escala. Quem não troca de veste sente a fase.
- **Quantos golpes o inimigo aguenta:**
  - A vida do inimigo cresce ×1,7.
  - O dano do herói cresce com a arma (comum → rara, ~×1,3) e com os ranks (×1,2 em média): ×1,56.
  - A luta fica ~1,7 / 1,56 = **9% mais longa** na F5. A dificuldade vem da mistura de inimigos e dos
    perigos, não de inimigos-esponja.
- **Chefes** usam a própria configuração (`nevoa_config`, `dunas_config`, `general_config`) com K = 1:
  eles já foram calibrados como confronto completo. O Mestre Desperto usa `hpK 2,5` e `posturaK 1,8`
  sobre o `mestre` (420 → 1050 de vida). O Kurogane da F5 usa `hpK 1,6`.

**P3b. Fim do Duelo em mini-chefe:** `dano = round(vidaMax × 0,25)`. Mata se `vida ≤ dano`.
- Ronin da Ponte (380 de vida): 95 por execução. Com duas quebras de postura, 190 vêm das execuções
  e 190 da luta.
- Comandante Kurogane (620): 155 por execução. Ele pede 3 quebras, ou uma luta mais longa: é o mais
  duro da F1, e é opcional.

**P4. XP base por fase:** `Σ xpTipo` de todos os inimigos ≈ 1400 (a F1 dá 1378). O XP real é
`base × xpK` (`habilidades.md` H2), o que dá o nível 5 / 8 / 11 / 14 / 17 ao fim de cada fase,
batendo com o «nível sugerido» da tabela §2.1.

**Ajustes (Tuning)**

| Chave em `fases.json` | Padrão | Faixa segura | Afeta |
|---|---|---|---|
| `fases.*.xpK` | 1,0–3,2 | ±20% | ritmo dos níveis |
| `fases.*.inimigoK.hp` / `.dano` | tabela P3 | 1,0–2,0 | dificuldade por fase |
| `fases.*.tempoAlvo` | [15, 30] min | — | referência para o desenho da região (P1) |
| `santuarioMaxSeg` | 360 | 240–480 | o que se perde ao morrer |
| `rejogar.xpK` | 0,25 | 0–0,5 | farmar |
| `perigos.gas.dps` / `.dispersa` | 3 / 10 s | 1–6 / 5–20 s | pântano |
| `perigos.areiaFunda.lento` | 0,8 | 0,7–0,9 | dunas |

### 3.1 Esquema de `lamina-godot/data/balanco/fases.json`

```json
{
  "versao": 1,
  "ordem": ["floresta", "pantano", "dunas", "picos", "hinokura"],
  "esconderijo": { "cena": "res://data/esconderijo/", "abreCom": "historia.fim_floresta", "noMapa": true },
  "obstaculos": { "palicada": 2, "barricada": 4, "corrente": 1, "rochaSolta": { "pontos": 4, "requer": "el.rocha.canal" } },
  "santuarioMaxSeg": 360,
  "rejogar": { "xpK": 0.25, "voltam": ["grupos", "nos"] },
  "prologo": { "cena": "res://data/prologo/", "licoes": 12, "grava": "historia.prologo", "depois": "floresta" },
  "miniFimDoDuelo": { "danoK": 0.25, "mataAbaixo": 0.25 },
  "revanche": { "xpK": 0.25, "raro": 6 },
  "fases": {
    "floresta": {
      "nome": "A Floresta dos Antigos", "regiao": "res://data/floresta/", "libera": "pantano",
      "requer": null, "nivelSugerido": [1, 5], "tempoAlvo": [15, 30],
      "xpK": 1.0, "inimigoK": { "hp": 1.0, "dano": 1.0 }, "raro": "cogumelo",
      "chefe": "dojo", "entrada": "santuarioEntrada",
      "trilha": ["santuarioEntrada", "ronin", "riacho", "gruta", "cachoeira", "clareira", "escadaria", "dojo"],
      "portoes": [ { "id": "toriiEscadaria", "abreCom": "historia.despertar" } ],
      "mestre": ["santuarioPonte", "santuarioClareira", "santuarioEscadaria", "treinoCachoeira"],
      "mascate": ["santuarioEntrada", "santuarioAldeia", "santuarioEscadaria"],
      "pergaminhos": [ { "item": "pg.ventania", "local": "cachoeira" } ],
      "perigos": []
    },
    "pantano": {
      "nome": "O Pântano das Mil Lanternas", "regiao": "res://data/pantano/", "requer": "floresta",
      "xpK": 1.4, "inimigoK": { "hp": 1.15, "dano": 1.1 }, "raro": "cristal",
      "perigos": [ { "tipo": "gas", "dps": 3, "t": 6, "dispersaVento": 10 },
                   { "tipo": "aguaRasa", "lento": 0.85 } ]
    },
    "hinokura": {
      "nome": "Hinokura, a Vila Ocupada", "regiao": "res://data/hinokura/", "requer": "picos",
      "requerPlanos": "principais", "compromisso": true, "planos": "res://data/balanco/planos.json",
      "xpK": 3.2, "inimigoK": { "hp": 1.7, "dano": 1.4 }, "raro": ["polvora", "ferro"],
      "etapas": ["conselho", "infiltracao", "levante", "tadamasa", "portao", "irmao", "haizumi"],
      "chefe": "haizumi", "chefesNovos": ["tadamasa", "sota", "haizumi"]
    }
  },
  "variantes": {
    "shinobiPantano": { "base": "shinobi", "nome": "Shinobi do Pântano", "tint": { "primary": "#3b4a3a" },
                        "mod": { "kunaiVeneno": true } }
  },
  "chefesPromovidos": {
    "mestreDesperto": { "base": "mestre", "nome": "Mestre Ancestral Desperto", "hpK": 2.5, "posturaK": 1.8 }
  }
}
```

- `regiao` aponta para os dados da região no formato de `lamina-godot/docs/FORMATO-DADOS.md`. Os
  encontros, santuários e itens de cada região continuam no `regiao.json` dela. `fases.json` só junta
  as regiões, a ordem e a escala.

## 4. Casos-limite (Edge Cases)

- **Morrer no chefe:**
  - O herói volta ao santuário antes da arena (a no máximo 1 trecho, P2).
  - O chefe volta inteiro. Os grupos já vencidos continuam vencidos.
- **Chefe vencido e o app fecha antes da tela «Fase concluída»:** a vitória já foi salva no evento
  de morte do chefe. Ao voltar, a fase seguinte está liberada e a tela aparece uma vez.
- **Chegar ao chefe abaixo do nível sugerido:** o jogo deixa lutar. O painel do santuário mostra
  «Nível sugerido: 8» em amarelo. Não há bloqueio por nível.
- **Pergaminho único não pego e fase vencida:** continua no mapa. Rejogar não o duplica; quem o pega
  depois o recebe normalmente.
- **Rejogar com um item único já pego:** o item não reaparece. O nó de coleta, sim.
- **Revanche com o chefe da F5:** liberada só depois dos créditos.
- **Gás do brejo com o Antídoto ativo:** a imunidade de 30 s vale (`inventario-criacao.md` §2.4).
- **Água rasa:** só deixa mais lento (−15%), o herói e os inimigos. Não aplica estado nenhum.
- **Fechar o app no meio do Despertar:** a cena recomeça do início da luta com o Mestre Ancestral, no
  santuário da Ponte. O Despertar nunca fica pela metade.
- **Pular a Suzu:** não dá. A Lição do Arco abre sozinha depois do Ronin da Ponte; sair do treino
  deixa o arco **disponível** no santuário mais perto.
- **Gelo fino e golpe pesado do inimigo:** o inimigo também racha o gelo e cai na água.
- **Viajar com inimigos acordados:** o menu do santuário só abre fora de combate (25 m).
- **Fase 5 sem Haizumi pronto:** entra a **Vigília das Três Lâminas** no lugar da etapa 7.
  - Haizumi ergue ecos de cinza das Três Lâminas (`roteiro.md` §8.1): três arenas seguidas, com um
    santuário entre elas: Espadachim da Névoa → Guardião das Dunas → General Silencioso, com `hpK 1,2`.
  - O final é o mesmo. Tadamasa e Sōta não têm substituto: sem eles, as etapas 4 e 6 viram só cena.
- **Kurogane na F1 foge** (`roteiro.md` §3.4): quando o Fim do Duelo o levaria a 0, ele joga uma bomba
  de fumaça e foge (cena de 3 s). Conta como vencido: dá o XP, a recompensa e a Lista do Imposto. Não
  há revanche dele na F1; ele volta na F5.
- **Tadamasa e Sōta não morrem:** ao zerar (ou no Fim do Duelo especial), ajoelham e a cena começa.
- **Revanche com Tadamasa, Sōta ou Haizumi:** só depois dos créditos. A revanche com Sōta é um «treino
  com o irmão»: sem a cena da pena, o Fim do Duelo dele tira 12% como num chefe comum.
- **Rejogar a F5:** só depois dos créditos; usa uma foto nova dos Planos.
- **Morrer no trecho furtivo:** volta à Boca dos Canais; os guardas calados continuam calados.
- **Obstáculo sem a ferramenta certa** (paliçada antes de `historia.machado`, rocha solta sem o Peso
  da Montanha): o ícone do machado aparece em cinza e nada quebra.
- **Desafios do menu inicial** (Névoa, Dunas, General): continuam fora da jornada, sem XP nem itens, e
  não liberam fases.

## 5. Dependências (Dependencies)

| Sistema | Relação |
|---|---|
| `habilidades.md` | `xpK` por fase; +1 ponto por chefe de fase; onde cai cada pergaminho (§2.3 aqui é a fonte); treinos e flags `historia.*` |
| `design/narrative/roteiro.md` | Prólogo (beats), cena do arco na Ponte, Despertar na Gruta, a invasão (§8), nomes (Rokan, Suzu, Gonbei, Haizumi, Haruki) |
| `planos-missoes.md` | informações que abrem a F5 e mudam as etapas; recrutas; missões nos desvios; esconderijo |
| `equipamento-folego.md` (Machado) | obstáculos e o «Rachar» |
| `graduacao-companheiros.md` | o time de Haruki nas fases; cerimônias de posto no esconderijo |
| `inventario-criacao.md` | material raro, nós de coleta, menu do santuário (Criar), quedas de mini-chefe e chefe |
| `adversarios.md` | tipos e variantes de cada fase; reação aos perigos (gás, água, areia) |
| `chefes.md` | Névoa, Dunas e General no contexto da fase; Mestre Desperto e o chefe novo da F5 (a desenhar) |
| `combate.md` | morte e renascer no santuário; perigos que mexem em velocidade e esquiva |
| `equipamento-folego.md` | neve funda (fôlego da corrida); a veste como resposta à escala de dano (P3) |
| Dados | `lamina-godot/docs/FORMATO-DADOS.md`; cada região nova precisa ser montada no jogo web e exportada por `coroas/src/lamina/jornada/exportar.js` |
| Código | `mundo.js / iniciarJornada` recebe a fase e a escala; tela nova do Mapa do Mundo em `game/` |

**Risco de produção:** cada fase nova é uma região inteira (relevo, cenário, encontros). A Fase 1 já
existe. As fases 2–5 são o maior custo do projeto. Sugere-se fazer a Fase 2 primeiro, como prova do
caminho (região → exportar → Godot), antes de prometer as outras.

## 6. Critérios de aceitação (Acceptance Criteria)

- [ ] Jogo novo: abre o Prólogo (cena separada, o pátio do clã em Hinokura). Vencidas as 12 lições e a noite da traição, a Fase 1 carrega no Caminho dos Cedros.
- [ ] Vencido o General, o santuário do Dojo tem «Entrar no esconderijo» e o Mapa do Mundo mostra o nó Esconderijo.
- [ ] Na F2, uma paliçada cai com 2 golpes `XH`; antes de `historia.machado`, o ícone do machado aparece em cinza.
- [ ] Kurogane da F1 com o Fim do Duelo letal foge na fumaça e a Lista do Imposto cai.
- [ ] A F5 se chama «Hinokura, a Vila Ocupada» e tem as 7 etapas na ordem; no alarme da infiltração, o trecho não recomeça.
- [ ] Depois do Prólogo, o Mapa do Mundo mostra a Fase 1 liberada e as fases 2–5 como «???».
- [ ] Na Fase 1, o torii da Escadaria não abre antes de `historia.despertar` e abre depois.
- [ ] Vencido o Ronin da Ponte, a cena da Suzu começa e a Lição do Arco fica disponível no santuário da Ponte.
- [ ] Fim do Duelo no Ronin da Ponte com vida cheia tira 95 (25% de 380) e não o mata; com 90 de vida, mata.
- [ ] O Mestre Rokan aparece nos santuários Ponte, Clareira e Escadaria; o Mascate, em Entrada, Aldeia e Escadaria.
- [ ] Vencer o General Silencioso mostra «Fase concluída», dá +1 ponto e libera O Pântano das Mil Lanternas.
- [ ] Depois de vencer o chefe, o herói continua na Floresta e pode voltar ao mapa por qualquer santuário.
- [ ] Viajar entre dois santuários ativados da mesma fase funciona; com inimigo acordado a 20 m, o menu não abre.
- [ ] No descanso, só os grupos não vencidos voltam; um grupo vencido continua vencido.
- [ ] Rejogar a Floresta faz os 8 grupos voltarem e dá 25% do XP; o pergaminho já pego não reaparece.
- [ ] Na Fase 2, um Bandido com 62 de vida base aparece com 71 (62 × 1,15) e ataca 13 → 14 (13 × 1,1).
- [ ] Na Fase 2, o gás do brejo envenena o herói (3/s por 6 s), e a Foice do Vendaval dispersa o gás por 10 s.
- [ ] Fechar o app no meio da fase e abrir de novo põe o herói no último santuário com a bolsa intacta.
- [ ] Teste de jogo: a Fase 1, jogada pela primeira vez por alguém de fora, dura de 20 a 35 min (registro em `production/qa/`).
- [ ] O Mapa do Mundo tem captura de tela em 19,5:9 e 16:9 em `production/qa/evidence/`.
