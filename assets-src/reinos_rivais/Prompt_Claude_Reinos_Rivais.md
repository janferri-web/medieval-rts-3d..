# Prompt — Reinos Rivais (modo Rei)

> Para colar numa sessão do Claude Code neste repositório. Siga o `CLAUDE.md`. Este pedido **autoriza explicitamente** o que o `CLAUDE.md` hoje proíbe — IA inimiga, invasões automáticas e novos edifícios (Forte, Muralha, Torre, Oficina de Catapultas) —, e só isso. Atualize as regras de escopo do `CLAUDE.md` na primeira etapa.

## Objetivo

O modo Rei vira uma partida contra **dois reinos rivais controlados pelo computador**. Os três reinos começam do zero e crescem com **os mesmos sistemas do jogador**. Eles atacam uns aos outros e atacam o jogador. Também ficam no pedido:
- tropas mais rápidas;
- vantagens e desvantagens claras entre as unidades;
- edifícios que são destruídos e cujo terreno pode ser ocupado;
- Forte e muralhas com design caprichado;
- Oficina de Catapultas, cujas catapultas atravessam o lago no cargueiro.

## Regras gerais

- **Missões pausadas.** A campanha (Coroa da Serra, Coroa Cativa, Mar do Falcão, Ilha do Falcão), o modo Guerreiro (Arven) e a região do falcão (`?regiao=falcao`) ficam congelados:
  - nada é apagado;
  - o código continua compilando;
  - os salvamentos antigos ainda carregam;
  - a tela inicial esconde essas entradas atrás de uma opção de testes.
  - O modo Rei passa a abrir na nova partida de **Reinos Rivais**.
- **Nada de atalhos.** Rivais e jogador obedecem às mesmas regras:
  - os recursos só contam depois de entregues fisicamente;
  - os edifícios são construídos por construtores;
  - as tropas saem do Quartel e do Estábulo;
  - os barcos saem do estaleiro;
  - nada aparece do nada e nada é teletransportado.
- **Uma etapa por vez.** Ao fim de cada etapa:
  - `npm run build` sem erros;
  - console limpo;
  - capturas nos 3 níveis de zoom;
  - os testes da etapa (abaixo), executados **duas vezes**: o teste e o reteste depois das correções;
  - commit, relatório curto ao usuário com números e imagens, e espera da aprovação antes da etapa seguinte.
- **APK** só quando o usuário pedir.
- **Desempenho.**
  - 60 FPS em aparelhos bons e ≥ 30 FPS em intermediários.
  - A lógica dos três reinos juntos cabe no orçamento atual da multidão: `stress.cjs`, 400+ unidades, passo p95 < 8 ms.
  - A IA dos rivais decide em fatias (por exemplo, um reino por quadro, alguns segundos entre decisões), nunca tudo num quadro.
- Valores de balanceamento ficam em `src/config/balance.ts` ou num `src/config/rivals.ts` próprio. Textos e comentários em português.

## Decisão a confirmar antes de começar

O reino do falcão hoje só existe na região separada. **Proposta:** no mapa do reino ele chega pelo mar aberto a leste e funda uma colônia fortificada na margem leste. Essa colônia cresce com o mesmo sistema dos outros reinos e é abastecida por mar.

A Aldeia da Areia usa a cidade do País do Vento já existente (Portão do Sol) como núcleo e cresce a partir dela.

Confirme com o usuário onde ficam as três capitais iniciais (o jogador continua no Porto atual) e mostre um mapa com as posições antes de implementar a etapa 6.

---

## Etapa 1 — Tropas mais rápidas, sem perder fluidez

- Aumentar a velocidade de marcha e de carga de **todas as tropas** (infantaria, arqueiros, cavalaria, catapulta rebocada) em cerca de **30 a 40 %**. A meta é atravessar a aldeia de ponta a ponta claramente mais rápido. Os trabalhadores ficam como estão, salvo pedido.
- Pontos onde mexer: `Unit.moveSpeed`, as velocidades de `Soldier`/`Cavalry`, `MOUNTED` e as marchas do cavalo (`Horse.gait`/`cycleHz`).
- A cadência dos passos acompanha sempre a velocidade real (`clip.userData.speed`, `BALANCE.charScale`). Se a velocidade passar do que o clipe de andar suporta sem parecer patinação, usar o clipe de correr. Nunca acelerar o clipe além do natural.
- Coerência do movimento:
  - aceleração e frenagem proporcionais;
  - giro limitado pela velocidade;
  - sem atravessar quem está ao lado na separação (`UnitManager`);
  - chegada sem ultrapassar o destino;
  - formação mantida em marcha: os de trás não ficam para trás, a coluna não se desfaz em curvas e pontes;
  - a cavalaria segue `accel`/`brake`.
- **Testes:**
  1. Medir o deslizamento dos pés (velocidade do pé apoiado ≈ 0) em andar e correr de cada classe, antes e depois.
  2. Pelotão de 20 em formação atravessando a aldeia e uma ponte: tempo, espalhamento máximo e ninguém na água.
  3. Combate 10×10: os golpes ainda acertam no evento `impact` e ninguém "desliza" para o alvo.
  4. `stress.cjs` sem piora.

## Etapa 2 — Vantagens e desvantagens entre unidades

- Criar uma tabela única de classes e multiplicadores (`config/counters.ts`) usada por todo dano:
  - classes: infantaria leve, infantaria pesada, lanceiro, arqueiro, cavalaria leve, cavalaria pesada, arqueiro a cavalo, artilharia/cerco, navio, edifício;
  - tipo de dano: corte, perfuração, esmagamento ou cerco;
  - armadura: contra corpo a corpo, contra projétil e contra cerco.
- Relações, como ponto de partida a ajustar pelos testes:

  | Unidade | Forte contra | Fraca contra |
  |---|---|---|
  | Lanceiro | Cavalaria (×2,5–3); firma a lança e pune a carga (sem atropelo e com dano de volta) | Espadachim, arqueiro |
  | Espadachim | Infantaria | Cavalaria pesada |
  | Arqueiro | Infantaria a distância | Cavalaria leve; fraco no corpo a corpo |
  | Cavalaria leve | Arqueiros, artilharia, unidades isoladas | Lanceiros |
  | Cavalaria pesada | Choque contra infantaria leve e arqueiros | Lanceiros firmes |
  | Arqueiro a cavalo | Infantaria lenta, atirando e recuando | Cavalaria leve, arqueiros a pé |
  | Catapulta | Edifícios, muralhas, formações cerradas (dano em área); muito lenta | Cavalaria em contato |

- Tudo isso usa a IA existente (`Engagement`, `CombatSystem`). As unidades **preferem** alvos que derrotam e evitam os que as derrotam, quando houver escolha.
- **Interface:**
  - o painel de recrutamento e o de unidade mostram "Forte contra / Fraco contra" com ícones SVG (sem emojis) e os números de ataque e armadura;
  - a barra de seleção por classe já existe e ganha o mesmo indicador.
- **Testes:**
  - simulação automática de cada par de classes, 10×10, cinco vezes cada, com a tabela de vitórias e a vida restante;
  - cada vantagem desenhada tem de vencer em pelo menos 75 % das vezes, sem nenhum caso de 100 % com perda zero;
  - ajustar e rodar de novo até bater;
  - capturas de uma carga de cavalaria contra lanceiros firmes.

## Etapa 3 — Destruir edifícios e construir no lugar

- Todo edifício (do jogador e dos rivais) tem vida e armadura de edifício.
- Quem causa dano:
  - **muito:** catapulta, canhão de navio e bombarda;
  - **pouco:** infantaria com tochas, golpes lentos e visíveis com fogo;
  - **quase nada:** arqueiros, a não ser com flechas incendiárias.
- Estados do edifício: intacto → danificado (rachaduras, fumaça) → em chamas → **desmorona em pedaços** (partes caem com física simples, poeira, fumaça, sem explosão moderna) → **ruína** com entulho.
- O entulho pode ser **limpo por trabalhadores** (rende um pouco de pedra/madeira). Depois disso o terreno fica livre para qualquer reino construir o que quiser, inclusive Quartel, Estábulo, Torre, Forte e Armazém dentro do território conquistado. Os rivais podem fazer o mesmo com o jogador.
- **Território:** Salão Real, Forte e Torre projetam área de influência, e só se constrói dentro da própria área ou de uma área conquistada, sem edifícios inimigos de pé por perto. O território aparece no minimapa e numa sombra suave no chão ao escolher onde construir.
- A colisão (`NavGrid`) libera as células do edifício destruído. O salvamento grava ruínas, entulho e edifícios capturados.
- **Testes:**
  - catapulta contra cada tipo de edifício (tempo até cair);
  - infantaria sem cerco contra uma casa;
  - desabamento sem nada flutuando nem atravessando o terreno;
  - limpar, construir um Quartel no lugar e salvar/carregar no meio de cada estado.

## Etapa 4 — Forte, Torre e Muralhas (design caprichado)

- **Forte:**
  - procedural, no padrão dos edifícios do jogo (térreo de cantaria com cunhais, alambor inclinado);
  - quatro baluartes ou torres de canto com ameias e seteiras;
  - portão com arco, ponte levadiça e grade;
  - pátio interno com quartel, poço e estandartes;
  - caminho de ronda com parapeito e guaritas.
  - Referência: fortes portugueses e espanhóis do séc. XVI–XVII (forte de São Julião da Barra, Castelo de São Jorge), coerentes com a ilha do falcão.
  - Mesmo pipeline dos outros edifícios: poucas malhas por textura, LOD, sombra respeitando o corte, construção de baixo para cima com andaimes.
  - Atira flechas (e mais tarde canhão, por pesquisa), abriga tropas que atiram de dentro, projeta território e treina algumas tropas.
- **Torre de vigia/defesa:** menor, com ameias, atira flechas e abriga 5 tropas.
- **Muralhas:**
  - o jogador arrasta no chão de um ponto a outro;
  - o traçado segue o relevo em trechos de ~6 m, com a base sempre enterrada e sem flutuar;
  - cantos e pontas recebem torreões automáticos;
  - pode-se trocar qualquer trecho por um **portão**, que abre para os aliados e fecha para os inimigos;
  - ameias e caminho de ronda por cima, com os arqueiros da guarnição atirando do alto;
  - custo por trecho e construída por trabalhadores trecho a trecho;
  - cada trecho é destrutível separadamente, abrindo uma brecha;
  - a colisão é pela forma real (`NavGrid.orect` por trecho), nunca uma caixa única.
- **Testes:**
  - capturas de perto e de longe do Forte, Torre e Muralha (com portão aberto e fechado);
  - muralha em encosta e em curva;
  - unidades contornando a muralha e passando pelo portão;
  - inimigos atacando a brecha;
  - draw calls com 40 trechos de muralha visíveis.

## Etapa 5 — Oficina de Catapultas e transporte no cargueiro

- **Oficina de Catapultas:**
  - edifício novo da aldeia (galpão de carpintaria de cerco com portão largo, guindaste, troncos, cordas e uma catapulta em montagem no pátio);
  - recruta catapultas com madeira, ferro e moedas.
- **Catapulta (mangonela ou trabuco leve):**
  - procedural, com rodas, braço e contrapeso ou torção;
  - **tripulação de 3 a 4 pessoas** que empurra e opera, com animação de carregar, armar e disparar;
  - a pedra é visível, em balística, com dano em área e impacto de poeira e lascas;
  - montagem e desmontagem demoradas para disparar;
  - frágil de perto.
- **Travessia:** a catapulta (com a tripulação) **embarca no cargueiro** pelo píer:
  - sobe a rampa empurrada;
  - ocupa um posto de carga no convés que não fecha as rotas (`cargoPosts`);
  - atravessa o lago;
  - desembarca pela prancha ou na rampa do cais do outro lado.
  - Embarque e desembarque físicos, sem teletransporte.
  - A frota (`CampaignFleet`/`FleetBar`) aceita "Embarcar catapulta" e "Desembarcar".
- **Testes:**
  - recrutar 2 catapultas, embarcar no cargueiro, atravessar, desembarcar, montar e derrubar uma torre rival;
  - repetir com o lago em outro ponto da margem;
  - salvar e carregar com a catapulta a bordo.

## Etapa 6 — Reinos rivais: economia e crescimento

- Três reinos com facções, cores e estandartes próprios:
  - o **Reino** do jogador;
  - a **Aldeia da Areia**;
  - o **Reino do Falcão**.
- Cada rival tem um **administrador automático** (generalizar o `VillageAI` do modo Guerreiro, que já funda e toca uma aldeia) que usa as mesmas peças do jogador:
  - trabalhadores, lenhadores, mineiros, lavouras, rebanho;
  - construção física, estradas e armazém com carroça;
  - porto, exportação e mercado;
  - estaleiro e barcos;
  - Quartel, Estábulo, Oficina, Torres, Forte e muralhas.
- **Estilo próprio de cada reino:**
  - a **Areia** é mais terrestre, com mais cavalaria e arqueiros a cavalo;
  - o **Falcão** é mais naval, com navios de guerra, desembarques e infantaria com escudo.
- **Níveis de dificuldade:** Fácil, Normal e Difícil. Mudam o ritmo das decisões e a eficiência da economia, **nunca** dão recursos de graça.
- O estoque de cada reino é separado (`Economy` por facção). A neblina de guerra continua valendo para o jogador: os rivais só aparecem quando vistos.
- **Testes:**
  - acelerar 30 min de jogo sem o jogador agir;
  - os dois rivais precisam ter construído o Salão, casas, Quartel, estradas e pelo menos um barco, com população crescendo, sem trabalhador parado mais de 1 min e sem edifício em cima de estrada ou água;
  - gravar a curva de recursos e população de cada reino;
  - `stress.cjs` com os três reinos;
  - salvar e carregar no meio.

## Etapa 7 — Exércitos, ataques e invasões entre os reinos

- Cada rival forma exército conforme a ameaça, usando as vantagens da etapa 2 contra o que vê do inimigo:
  - explora com batedores;
  - defende o próprio território;
  - ataca em levas com objetivo (edifício econômico, Forte, porto);
  - recua quando perde;
  - usa barcos para desembarcar do outro lado do lago;
  - usa catapultas contra muralhas.
- Os rivais **também lutam entre si**, não só contra o jogador. A relação entre os reinos é guerra por padrão, com tréguas curtas possíveis.
- O primeiro ataque ao jogador só vem depois de um tempo de graça ajustável (por exemplo, 15 min no Normal), com aviso dos conselheiros ("batedores da Areia avistados a leste") e um toque que leva a câmera até o lugar.
- **Vitória:** derrubar o Salão Real (ou a capital) dos dois rivais, ou eles se renderem. **Derrota:** perder o próprio Salão sem outro edifício de comando.
- **Testes:**
  - partida acelerada de 60 min com o jogador parado: os rivais se atacam e algum ataca o jogador;
  - partida com o jogador defendendo com torres e muralhas;
  - partida com o jogador atacando por barco com catapultas;
  - cada uma rodada duas vezes com sementes diferentes, registrando eventos, perdas e quem venceu;
  - nenhuma unidade presa ou andando na água, nenhum erro no console.

## Etapa 8 — Integração, balanceamento e documentação

- Revisar tempos e custos com as partidas da etapa 7 até nenhum reino vencer sempre nem perder sempre.
- Salvar e carregar em qualquer momento, com os três reinos, ruínas, muralhas e catapultas a bordo.
- Atualizar o `CLAUDE.md` com as novas diretrizes permanentes: velocidade, tabela de vantagens, destruição/território, Forte/Muralha, Oficina/Catapulta, reinos rivais.
- Relatório final ao usuário: o que mudou, os números dos testes e as capturas.
