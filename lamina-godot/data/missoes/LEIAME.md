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

`m1_prova.json` é a Missão 1, «A Prova da Floresta» (corrida pelo Sino do Topo). Contrato: `design/missao1/BRIEF.md`
§6; regras e números: `design/missao1/missao.md`; mapa: `design/missao1/mapa-rota.png`. Canon **Provisório**.
Coordenadas em metros no espaço de `data/floresta/regiao.json` (x leste, z norte). Tempos em segundos desde a
largada. Os pontos de rota foram conferidos no `bloqueio.u8` (célula 0) e nos troncos de `terreno.obstaculos`; as
exceções estão em «Pontos fora da grade» abaixo. O arquivo é gerado por script: mudanças manuais grandes devem
manter as regras desta seção.

### Raiz

| Campo | Tipo | O que é |
|---|---|---|
| `id`, `regiao`, `vagas`, `inicio`, `marcos`, `sino`, `rivais`, `candidatos`, `monstros`, `obstaculos`, `infiltrados`, `cenas` | — | os do BRIEF §6 (detalhes abaixo) |
| `versao` | int | formato deste arquivo (1) |
| `canon` | string | `Provisório` |
| `velBase` | float | m/s do «passo de prova» abstrato dos corredores (1,0). Fórmula F1 do GDD |
| `paradaMarco` | float | segundos que todo corredor para em cada marco (10) |
| `portoes` | objeto | `sul`, `oeste`, `leste`: `[x, z]` de onde os candidatos largam |
| `respiros` | lista | santuários que servem de pausa (`santuario` = id do `regiao.json`, `x`, `z`) |
| `rotasHaruki` | objeto | polilinhas `[[x, z], …]` de referência para o bot e os testes: `principal`, `a1Troncos`, `seguroVau`, `a2Capinzal`, `a3Vale`. Não aparecem na tela |
| `grupos` | lista | duplas e trios de candidatos genéricos (abaixo) |
| `zonas` | lista | áreas com regra própria (névoa, névoa venenosa, capim seco, lamaçal) |
| `embates` | lista | lutas roteirizadas entre rivais, monstros e infiltrados (abaixo) |
| `regras` | objeto | parâmetros da prova (abaixo) |

### `marcos[]`
`id`, `x`, `z`, `r` (raio para tocar com Usar) e **novo** `santuario` (id do santuário vizinho, ou `null`).

### `rivais[]` (nomeados)

| Campo | O que é |
|---|---|
| `id`, `modelo`, `clan`, `rota`, `ritmo`, `largada`, `luta`, `encontraHaruki` | os do BRIEF. `rota` passa pelos 3 marcos em ordem e termina no sino (Jun termina no posto do marco 2) |
| `nome` | nome de exibição (a narrativa pode trocar; o id não muda) |
| `cor` | cor do clã (`#rrggbb`), para a variante de cor e o mapa |
| `portao` | `sul`, `oeste` ou `leste` |
| `postos[]` | `{x, z, ate}`: ponto da `rota` onde o rival espera até o segundo `ate` (`null` = espera Haruki sem limite) |
| `luta` | `vida`, `postura`, `corrida`, `guarda`, `recuo`, `riposta`, `armadura` (mesmas chaves de `INIMIGOS`), `cerebro` e `ataques[]` = `[nome, dano, alcance (m), arco (°), flags…]`. Flags: `encadeia`, `vermelho`, `derruba`, `baixo`, `quebraGuarda`, `projetil`, `x2` (dois projéteis), `postura30` (só postura), `raio2.2`, `fogo` |
| `aoPerder` | `rende` (ajoelha e sai da prova, vivo), `morre` ou `foge` (fumaça; continua correndo) |
| `embate` | id do embate de que participa (opcional) |
| `chegadaSemHaruki` | segundos em que tocaria o sino se Haruki não interferir (informativo, recalculado pelo script; `null` para Jun) |
| `solta` | item que cai ao vencê-lo (`erva`, `raiz`, `antidoto`; `null` = nada) |
| `nota` | comentário para a equipe |

### `candidatos[]` (genéricos)
`id` (`cd.01`…`cd.26`), `modelo`, `clan`, `cor`, `grupo`, `x`, `z`, `yaw` (posto inicial), `rota`, `ritmo`
(0 = não corre: fica no posto), `postos[]` (opcional, como nos rivais), `chegadaSemHaruki` (`null` = não corre).
Os números de luta vêm do modelo (`GEN` no GDD §2.6). Nenhum é do clã Shirahane.

### `grupos[]`
`id`, `clan`, `papel` (`emboscada`, `briga`, `acampamento`, `embate`, `corredor`), `membros[]`, `x`, `z`, `nota`.
O grupo acorda junto (regra de `adversarios.md` §2.6). Um `fioSino`/`rede` com `acorda` igual ao id acorda o grupo.

### `monstros[]`
`id`, `tipo` (`lobo`, `javali`, `urso`, `cobra`), `n`, e `x`, `z`, `r` (casa e raio do encontro) **ou** `pontos[]`
(um bicho por ponto, víboras). Novos: `chefe: "mini"`, `arena {x, z, r}` (onde a luta acontece) e `desperta`
(`duelo.jun` = entra no duelo de Jun; `marco3` = sai quando Haruki toca o marco 3).

### `infiltrados[]`
`id`, `modelo`, `n`, `x`, `z`. Corvos de Cinza: morrem normalmente.

### `obstaculos[]`

| `tipo` | Campos | Regra (GDD §2.8) |
|---|---|---|
| `troncos` | `pontos[]`, `amp` (m), `periodo` (s), `arrasta` (m), `dano`, `saida [x,z]` | troncos à deriva que oscilam no eixo x; cair na água arrasta e solta na `saida` |
| `ponteCorda` | `x`, `z`, `rot`, `comp`, `quebrada` | ponte de corda partida: não passa; desvio pelo `vau` |
| `vau` | `x`, `z`, `r`, `veloc` | água rasa: velocidade × `veloc` |
| `palicada` | `x`, `z`, `rot`, `comp`, `h` | paliçada caída: parede a contornar |
| `barranco` | `x`, `z`, `rot`, `comp`, `h` | muro baixo de `h` m: só passa escalando (borda) |
| `fioSino` | `x`, `z`, `rot`, `comp`, `acorda` | tocar (sem pular) acorda o grupo `acorda` |
| `estacas` | `x`, `z`, `r`, `dano` | fosso coberto: dano e derruba |
| `rede` | `x`, `z`, `r`, `prende` (s), `acorda` | prende Haruki e acorda o grupo |
| `tora` | `x`, `z`, `rot`, `gatilho [x,z]`, `dano`, `periodo`, `ciclos` | tora em pêndulo; golpe vermelho |
| `pedras` | `de`, `ate`, `largura`, `intervalo [min,max]`, `aviso`, `veloc`, `dano` | pedras rolando numa faixa; vermelho |
| `vespeiro` | `x`, `z`, `r`, `enxame {dps, dur, raio}` | tocar/acertar solta o enxame |

`rot` em radianos (0 = a peça corre no eixo x). `comp` em metros.

### `zonas[]`
`id`, `tipo`, `x`, `z`, `r` e: `nevoa` → `visao` (m); `nevoaVenenosa` → `dosePor` (s), `dosesMax`, `visao`;
`capimSeco` → `fogo {espalha (m/s), raioMax (m), queima (s), dps}`; `lamacal` → `veloc` (multiplicador).

### `embates[]`
`id`, `t` (segundo da prova), `x`, `z`, `lados` (dois grupos de ids: rivais, grupos `g.*`, monstros `mo.*` ou
infiltrados `in.*`), `morrem[]` (resultado se Haruki não estiver perto), `custo` opcional (`{id: {vida: −0,3}}`),
`nota`. Se Haruki está a ≤ `regras.vivoSeAproxima` m na hora, a luta é simulada de verdade; se um dos lados já
saiu da prova, o embate não acontece.

### `regras`

| Campo | O que é |
|---|---|
| `vivoSeAproxima` | distância (m) que torna um embate «vivo» |
| `jun.reservaVaga` | evento que reserva a vaga de Jun (`mo.javali.morto`) |
| `jun.segue`, `jun.tocaDepois` | distância (m) em que Jun acompanha Haruki; segundos depois de Haruki em que ele toca o sino |
| `falha.volta`, `falha.folgaPorFalha`, `falha.folgaMax` | ao falhar, volta ao último marco; cada falha atrasa os corredores vivos em `folgaPorFalha` s, até `folgaMax` |
| `morteHaruki.volta`, `morteHaruki.relogioContinua` | ao morrer, Haruki volta ao último marco e o relógio da prova não para |
| `rende[]`, `foge[]` | ids que se rendem ou fogem em vez de morrer |

### `cenas`
`abertura`, `marco1`, `fim`, `falha` (BRIEF) e as propostas `marco2`, `marco3`, `reiko`, `jun`, `javali`, `urso`,
`mizuchi`. Ids em `data/dialogos/m1.json` (narrativa); uma cena que não existir lá é ignorada.

### Pontos fora da grade (conhecidos)
- Ponte do Ronin `(0, −72) → (0, −52)`: é superfície (ponte); o chão por baixo é água.
- Troncos e Sango: `(18, −75,5) → (18, −56)` e `(20, −80) → (20, −66)` cruzam água funda de propósito.
- Fim da escadaria `(16, 152) → (22, 164)`: a grade marca a faixa z ≈ 159 como declive embaixo dos degraus
  (superfície `escada`). O caminho existe no jogo web; a cena deve conferir o colisor.

### Validação
```sh
python3 -m json.tool lamina-godot/data/missoes/m1_prova.json > /dev/null
```
