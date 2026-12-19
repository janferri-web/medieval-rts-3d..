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
