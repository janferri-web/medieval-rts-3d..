# Missões por fase (`data/missoes/<fase>.json`)

Canon: **Provisório**. Fonte do conteúdo: `design/narrative/dialogos-prologo-f1.md` §4. Regras do sistema:
`design/gdd/planos-missoes.md` §2.3 (missões), §2.1 (informações) e §3.1 (o `planos.json` de balanço);
selos e mérito: `design/gdd/graduacao-companheiros.md` §2.1–2.2.

Um arquivo por fase: `f1.json` (Floresta dos Antigos), depois `f2.json`… Os ids `ms.*` e `in.*` são
os mesmos do `planos.json`. Quando o game-designer migrar uma missão para o `planos.json`, o id não muda.
Os textos das falas ficam em `data/dialogos/<fase>.json` (ver abaixo).

## Raiz

| Campo | Tipo | O que é |
|---|---|---|
| `versao` | int | formato deste arquivo (1) |
| `fase` | string | id da fase (`floresta`, `pantano`, `dunas`, `picos`, `hinokura`) |
| `regiao` | string | o `regiao.json` de onde vêm os ids de local, grupo e santuário e as coordenadas |
| `canon` | string | `Estabelecido`, `Provisório` ou `Em revisão` |
| `dialogos` | string | o arquivo de falas desta fase |
| `selos` | objeto | selos usados na fase: `ordem` (Palha 0, Bambu 1, Cedro 2, Ferro 3, Jade 4) e `merito` |
| `informacoesNovas` | objeto | informações criadas aqui que **ainda não estão** no `planos.json` (mesmo esquema de lá) |
| `missoes` | objeto | as missões, por id |
| `resumo` | objeto | contagens para revisão (não é lido pelo jogo) |

## Missão (`missoes.<id>`)

| Campo | Tipo | Obrigatório | O que é |
|---|---|---|---|
| `titulo` | string | sim | nome na aba Planos (≤ 40 caracteres) |
| `resumo` | string | sim | 1 linha na aba Planos (≤ 120 caracteres) |
| `selo` | `palha`… `jade` | sim | dificuldade; só se aceita até **um selo acima** do grau |
| `trilha` | bool | sim | `true` = está no caminho principal |
| `obrigatoria` | bool | sim | `true` = o jogo não avança sem ela (nunca depende de mini-chefe opcional) |
| `da` | objeto | sim | quem dá: `npc` (id de falante), `local` (id do santuário ou local), `x`, `z`, `cena` (id em `dialogos`) |
| `boato` | objeto | não | o Mascate que conta o boato (`mascate`) e o que ele exige (`requer`) |
| `requer` | objeto | sim | `flags[]`: todas precisam estar gravadas para a missão aparecer |
| `objetivo` | lista | sim | passos **em ordem**; a missão acaba quando o último passo fecha |
| `recompensa` | objeto | sim | `moedas`, `merito`, e opcionais `informacao`, `voluntarios`, `item` |
| `grava` | lista | sim | flags gravadas ao concluir |
| `cenaConcluida` | string | sim | id da cena (ou da fala de conclusão) em `dialogos` |
| `nota` | string | não | comentário para a equipe; não aparece no jogo |

**Mérito.** Se `recompensa.merito` está presente, ele manda. Na trilha, as missões têm `merito: 0`: o
mérito do caminho principal já vem do chefe, dos mini-chefes e das informações (fórmula F1 de
`graduacao-companheiros.md`). Nas opcionais, o mérito é o do selo (Palha 1, Bambu 2).

### Tipos de objetivo

| `tipo` | Campos | Fecha quando |
|---|---|---|
| `vencerGrupo` | `grupo` (id de `encontros` no `regiao.json`), `x`, `z`, `r` | o grupo é vencido (vale grupo já vencido antes) |
| `interagir` | `alvo`, `n`, `t` (segundos segurando G), `x`/`z` **ou** `pontos[]` | `n` interações feitas |
| `entregar` | `item`, `n`, `npc` | o item sai da bolsa para o NPC (sem o item, nada é gasto) |
| `chegar` | `alvo`, `x`, `z`, `r`; opcional `comInformacao` | o herói entra no raio (com a informação na bolsa, se pedida) |
| `quebrar` | `alvo`, `n`, `x`/`z` ou `pontos[]` | os obstáculos de `fases.md` §2.2 (paliçada, corrente) caem |
| `acertar` **(novo)** | `alvo`, `arma`, `n`, `pontos[]` com `y` | `n` alvos parados acertados com a arma pedida |

- **Coordenadas:** metros no sistema da região (`x`, `z`; `y` só para alvos no alto). São aproximadas:
  o level-designer pode mover até 5 m sem avisar; mais que isso, atualize este arquivo.
- **Não há escolta nem falha** (`planos-missoes.md` §2.3): mensageiros e presos esperam o jogador, e
  concluir os manda para o esconderijo.
- **Uma vez só:** rejogar a fase não repete a missão nem a recompensa.

### Estados no save

`missoes.<id>.estado` = `nova` (ainda não ofertada) → `ativa` (aceita, aparece na aba Planos) →
`feita`. Uma missão com `obrigatoria: true` passa a `ativa` sozinha quando a cena de `da.cena` toca.

## Informação nova (`informacoesNovas.<id>`)

O mesmo esquema de `planos.json → informacoes` (`planos-missoes.md` §3.1): `nome`, `fase`, `tipo`
(`principal` ou `opcional`), `fonte`, `texto` (chave em `dialogos.<fase>.json → documentos`),
`efeitos[]`. Campo extra:

- `efeitosPropostos[]`: efeitos de jogo que a narrativa sugere mas que mudam o balanço; só valem depois
  que o game-designer os passar para `efeitos[]` no `planos.json`.

## Falas (`data/dialogos/<fase>.json`)

| Campo | O que é |
|---|---|
| `falantes.<id>` | `nome` na tela (vazio = sem nome) e onde está o perfil de voz |
| `cenas[]` | `id`, `n` (número no roteiro), `titulo`, `tipo` (`cena`, `cenaEmLuta`, `treino`, `opcional`), `local` (`regiao`, `ref`, `x`, `z`), `gatilho`, `grava[]`, `duracaoS`, `pulavel`, `oferece`, `da`, `falas[]` |
| `gatilho` | `evento` (`novoJogo`, `entrarRegiao`, `chegar`, `chefeVencido`, `fimCena`, `treino`, `fimTreino`, `tocarNpc`, `descansar`, `abrirLoja`, `tocarPena`, `despertar`, `prologo.licao`), mais `requer[]` e `naoTem[]` (flags) e os campos do evento |
| `falas[]` | `id` (também é a **chave de tradução**), `falante`, `texto` (pt-BR, ≤ 120 caracteres), e opcionais `direcao` (indicação de cena, não aparece), `momento` (`oferta`, `concluida`, `ditado`, `dica`, `fim`, `antes`, `depois`, `fuga`, `seAtacar`), `missao`, `licao` |
| `documentos` | textos das informações (`planos.txt.*`): até 6 linhas de até 120 caracteres |

Regras: nenhuma fala toca durante o combate (a única exceção é a cena do Despertar, com o tempo
parado); variáveis vão como `{nome}` com nome, nunca por concatenação.

## Validação

```sh
python3 -m json.tool lamina-godot/data/missoes/f1.json > /dev/null
python3 -m json.tool lamina-godot/data/dialogos/f1.json > /dev/null
```

## m1_prova

`m1_prova.json` é a Missão 1, «A Mata Sem Volta» (formato **v2**, BRIEF §7): chegar **vivo** à Torre Final
atravessando o labirinto. Contrato: `design/missao1/BRIEF.md`; regras e números: `design/missao1/missao.md`; mapa:
`design/missao1/mapa-labirinto.png`. Canon **Provisório**. Coordenadas em metros no espaço de
`data/mata_sem_volta/regiao.json` (x leste, z norte); tempos em segundos desde a largada.

**O arquivo é gerado** por `tools/mata_sem_volta/gerar.py` (semente fixa), junto com a região
`data/mata_sem_volta/` e o mapa. Não edite à mão: mude `tools/mata_sem_volta/planta.py` (nós, trilhas, rotas,
névoa) ou `missao.py` (rivais, criaturas, perigos, embates, recompensas, ritmo) e rode o gerador de novo. O
`--so-validar` confere o labirinto sem escrever nada.

### Raiz

| Campo | Tipo | O que é |
|---|---|---|
| `id`, `versao`, `canon`, `nome` | — | `m1.prova`, `2`, `Provisório`, «A Mata Sem Volta» |
| `regiao` | string | `mata_sem_volta` (a pasta em `data/`) |
| `vagas` | int | 6: quantos guerreiros a torre recebe (registro; não decide vitória) |
| `semPressa` | bool | `true`: o tempo não conta; vence quem chega vivo à torre |
| `cartoes` | objeto | `titulo`, `linha` («Chegue vivo à torre.»), `resultado` (`chegouVivo`), `registro` (`ordemDeChegada`: a ordem só aparece como registro) |
| `velBase` | float | m/s do passo abstrato dos corredores (1,0). Fórmula F1 do GDD |
| `inicio` | objeto | `x`, `z`, `yaw` da largada de Haruki |
| `fim` | objeto | `id: "fim"`, `nome` «Torre Final», `x`, `z`, `r` (tocar = chegar), `no` (`G`). Fica diante da torre |
| `pedras[]` | lista | Pedras de Descanso: `id`, `no`, `x`, `z`, `r`. Curam e são o ponto de volta ao morrer |
| `grafo` | objeto | o labirinto (abaixo) |
| `enfeiticadas[]` | lista | trilhas que devolvem a um ponto já visto (abaixo) |
| `marcosAltos[]` | lista | o que se vê acima das copas: `tipo` (`arvoreMorta`, `toriiTorto`, `cachoeira`, `torreFinal`), `x`, `z`, `altura`; o torii tem `inclina` (rad); a torre tem `id: "fim"` |
| `rivais[]`, `candidatos[]`, `grupos[]` | listas | os guerreiros de outros clãs (abaixo) |
| `criaturas[]`, `perigos[]`, `zonas[]`, `embates[]`, `recompensas[]` | listas | abaixo |
| `regras` | objeto | abaixo |
| `ritmoMissao` | objeto | as constantes e o resultado do modelo de tempo até a torre (informativo, recalculado pelo gerador) |

### `grafo`
`nos[]`: `{id, x, z, r, papel}`; `papel` ∈ `inicio`, `cruz` (cruzamento), `arena`, `pedra`, `marco`, `beco` (sem
saída), `nevoa` (ponta de trilha enfeitiçada), `fim`. `arestas[]`: pares `[a, b]` (trilha aberta entre dois nós).
`comprimento` e `largura`: por aresta `"a-b"`, em metros (largura de projeto, 4,8–7,5; a mínima medida é ≥ 4 m).
`rotas`: `oeste`, `centro`, `leste` como listas de nós de `S` a `G`. Nomes dos nós: `S` largada; `w*`/`c*`/`e*`
rotas; `d1`–`d8`, `tp`, `rC` becos; `ef1`–`ef4` névoa; `T` Árvore Morta; `TO` Torii Torto; `F` arena da
Centopeia; `G` diante da torre.

### `enfeiticadas[]`
`id`, `entrada {x, z, r}` (entrar no círculo dispara), `saida {x, z, yaw}`, `saidaNo` (nó onde sai), `pai` (nó de
onde a trilha sai), `nevoa {r, cor, semPassaros}`. Haruki some na névoa e reaparece na saída (fade de
`regras.enfeiticada.fade` s, **sem texto**). Cada uma tem a zona `nevoa` correspondente em `zonas[]`.

### `rivais[]` (nomeados, 10)

| Campo | O que é |
|---|---|
| `id`, `nome`, `modelo`, `clan`, `cor` | identidade (ids `rv.*` estáveis; nomes podem mudar) |
| `rota` | lista de nós; a sim acha o caminho entre vizinhos. Alguns entram num beco e voltam (erro de caminho) |
| `ritmo`, `largada` | multiplicador de `velBase` (achado pelo gerador para a chegada-alvo) e segundo da largada |
| `postos[]` | `{no, x, z, ate}`: espera no nó até o segundo `ate` |
| `luta` | `vida`, `postura`, `corrida`, `guarda`, `recuo`, `riposta`, `armadura`, `cerebro`, `ataques[]` (= v1) |
| `rendeSe`, `aoPerder` | `rende` (ajoelha, sai vivo), `morre` ou `foge` |
| `solta`, `bombas` | item ao vencer; bombas de fumaça (Mizuchi) |
| `comprimento`, `chegadaSemHaruki` | metros da rota e segundo em que chegaria à torre sem Haruki (registro) |

### `candidatos[]` e `grupos[]`
Candidato: `id` (`cd.01`…), `modelo`, `clan`, `cor`, `grupo`, `x`, `z`, `yaw`, `rota` (`[no]` e `ritmo: 0` =
fica no posto; os corredores têm rota e `chegadaSemHaruki`). Grupo: `id`, `clan`, `papel` (`emboscada`, `briga`,
`acampamento`, `corredor`), `membros[]`, `x`, `z`, `onde`. O grupo acorda junto; um `fioSino`/`rede` com
`acorda` igual ao id também o acorda. Ninguém é do clã de Haruki.

### `criaturas[]` (40 grupos, 99 inimigos; 9 postos de Mortos da Mata)
`id` (`cr.*`), `tipo` (`lobo`, `cobra`, `javali`, `urso`, `aranha`, `centopeia`, `morto`), `n`, `x`, `z`, `r` (raio do
encontro) **ou** `pontos[]` (víboras: uma por ponto). Opcionais:

| Campo | O que é |
|---|---|
| `chefe` | `mini` (regras de chefe da jornada) ou `missao` (a Centopeia); com `arena {x, z, r}` |
| `nome` | nome do mini-chefe no mapa (ex. «Urso da Cachoeira»); nunca aparece como texto no jogo |
| `guarda` | `fim`: a Centopeia guarda a torre |
| `descem` | aranhas que caem das copas; `nevoa` = id da trilha enfeitiçada em que moram |
| `agua` | víboras de margem (rio, riacho) |
| `emboscada`, `guardam` | dormem escondidas no beco; `guardam: "recompensa"` = ficam sobre o item |
| `laco` | moram na clareira de um laço (quem volta ao cruzamento as encontra de novo) |
| `posto {x, z, yaw}`, `raioCaca` | **Mortos da Mata** (`tipo: "morto"`): guardam um posto num gargalo da trilha (a trilha passa a ≤ 9 m). Atacam quem entra em `r` (9 m), caçam até `raioCaca` (20 m) do posto e voltam a ele olhando para `yaw` (o nó de onde se chega) |
| `lugar`, `desvio` | posto: texto do lugar (só documentação) e se a rota tem desvio que evita o posto |
| `patrulha`, `patrulhaNos`, `patrulhaVeloc` | matilha que **ronda**: vai e volta pelos pontos `[[x, z], …]` (nós vizinhos do grafo, em `patrulhaNos`) a `patrulhaVeloc` m/s; acorda como as outras. **A sim ainda não lê** (fica parada em `x, z`) |

`onde` = `no:<id>` ou `ar:<a>:<b>:<fração>` (só documentação). Os limites de quantas ficam ativas e de como
voltam estão em `regras.desempenho` e `regras.morteHaruki.criaturasVoltam`.

### `perigos[]`

| `tipo` | Campos | Regra |
|---|---|---|
| `fosso` | `x`, `z`, `rot`, `r`, `dano` | fosso de estacas coberto (a sim lê como `estacas`) |
| `rede` | `x`, `z`, `rot`, `r`, `prende`, `acorda` | prende e acorda o grupo |
| `tora` | `x`, `z`, `rot`, `gatilho [x,z]`, `dano`, `periodo`, `ciclos` | tora em pêndulo |
| `pedras` | `de`, `ate`, `largura`, `intervalo`, `aviso`, `veloc`, `dano` | pedras rolando numa faixa |
| `fioSino` | `x`, `z`, `rot`, `comp`, `acorda` | tocar sem pular acorda `acorda` |
| `vespeiro` | `x`, `z`, `rot`, `r` (`enxame` opcional; sem ele, o padrão da sim) | solta o enxame |
| `lamacal` | `x`, `z`, `r`, `veloc` | velocidade × `veloc` |
| `nevoaVenenosa`, `capimSeco` | `x`, `z`, `r` e os campos de `zonas` (v1) | |
| `aguaTroncos` | `x`, `z`, `rot`, `r`, `arrasta` (m), `dano`, `saida [x,z]` | troncos descendo o rio sob a ponte de tronco do leste (e5–e6): cair na água arrasta e solta na `saida`. **A sim ainda não lê** (volta `null`) |

### Zonas da região (não é campo da missão)
As 8 zonas do BRIEF §3b ficam em `data/mata_sem_volta/zonas.u8` (u8, células de 2 m, origem x −200 / z −215, 201 × 226, linhas em z): `ids[Z[floor((z+215)/2)][floor((x+200)/2)]]`, com `ids`, nomes, cores e áreas em `regiao.json → zonas`. `ambiente_ciclo.json → zonas.mapa` aponta para o mesmo arquivo (`tools/mata_sem_volta/alinhar_ciclo.py` refaz as áreas de lá).

### Fatia Jogável: `m1_fatia.json`
É o mesmo formato, gerado por `tools/mata_sem_volta/gerar.py --fatia` sobre a região `data/mata_fatia`. A chave
`fatia {ate: "pd2", zonas, de}` marca o recorte. A cena lê esse arquivo com `-- fatia=1` ou com a configuração
`lamina/fatia` (`game/prova/dados_prova.gd`). Os testes ficam em `tests/test_mata.gd`.

### Campos novos dos guerreiros
- `veterano: true`: só ele usa a fúria (golpe E1). É o líder de cada grupo de posto.
- `x, z` num rival ou num candidato com `largada` > 0: o lugar onde nasce, longe do portão (B7). É o primeiro nó
  da rota a mais de 24 m do início, e a `rota` começa nesse nó.

### `zonas[]`
`id`, `tipo`, `x`, `z`, `r` e campos do tipo (v1). As zonas `nevoa` com `enfeiticada: true` cobrem as entradas.

### `embates[]`
`{id, t, no, a, b, vence, custo?, ouHarukiA?, nota}`: em `t` s, no nó `no`, o lado `a` luta com o lado `b`
(ids ou listas de rivais, grupos `g.*`, criaturas `cr.*`); `vence` (`a`|`b`) decide quem morre se Haruki não
estiver a ≤ `regras.vivoSeAproxima` m. Se um lado já saiu, não acontece. `ouHarukiA` (m, embates criatura ×
guerreiro E6 e E7): o embate começa **antes** de `t` se Haruki chegar a essa distância do nó, para ele pegar a
briga no meio. **A sim ainda não lê** `ouHarukiA` (usa só `t`).

### `recompensas[]`
`{id, item, qtd, x, z, no}`; `item` ∈ `erva`, `remedio`, `antidoto`, `moedas`. Ficam nos becos e fins de ramo: o
beco sem saída paga a volta.

### `regras`

| Campo | O que é |
|---|---|
| `vivoSeAproxima` | m que tornam um embate «vivo» |
| `semPressa` | repete a raiz |
| `morteHaruki` | `volta: "ultimaPedra"`, `vidaCheia`, `mortosFicam` (quem ele venceu não volta), `criaturasVoltam {intervalo, longeDeHaruki, porVez}`: depois de cada morte, a cada `intervalo` s (150) volta `porVez` (1) grupo de criaturas comuns morto, a mais de `longeDeHaruki` m (40) dele; chefes e guerreiros não voltam |
| `desempenho` | `criaturasAtivasMax` (12): no máximo 12 criaturas acordadas (IA e animação) perto de Haruki ao mesmo tempo; `acordaA` (40 m) e `dormeA` (70 m): distância em que um grupo acorda e volta a dormir; `prioridade: "maisPerto"`: passou do limite, as mais longe dormem primeiro. Para a cena e o QA |
| `rende[]`, `foge[]` | ids que se rendem ou fogem em vez de morrer |
| `pedra` | `cura`, `naoRepoeInimigosPerto` (m) |
| `enfeiticada` | `fade` (s), `semTexto` |

### Validação
```sh
python3 -m json.tool lamina-godot/data/missoes/m1_prova.json > /dev/null
python3 lamina-godot/tools/mata_sem_volta/gerar.py --so-validar
godot --headless --path lamina-godot -s res://tools/mata_sem_volta/teste_regiao.gd
```
