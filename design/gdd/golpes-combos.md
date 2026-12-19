---
status: draft
autor: gameplay-programmer (Frente 1)
date: 2026-12-19
fontes: design/gdd/combate.md, design/gdd/sensacao-combate.md, design/gdd/habilidades.md §2.2
implementa: coroas/src/lamina/sim.js → lamina-godot/sim/sim.gd (paridade), lamina-godot/data/golpes_clipes.json
---

# Golpes, combos e finalizações — Lâmina: Jornada Samurai

## 1. Visão geral (Overview)

O herói já tem uma cadeia de cortes (□□□□), um forte com carga, golpes com salto e uma única
finalização, o **Fim do Duelo** (câmera lenta, golpe de frente). Este documento acrescenta:

- **8 cadeias novas** por sequência de botões (□□□□△, □△△, △△, chute+△, corrida+□△, esquiva+□,
  esquiva+△, aparo+△). Cada uma tem animação própria.
- **9 finalizações**, escolhidas pela **direção** de onde o herói chega ao inimigo quebrado (frente,
  costas, lado) e pela **situação**: contra lança, do alto, inimigo no chão, contra escudo, dois
  quebrados juntos e chefe.
- **3 golpes aéreos novos** com efeito de impacto, além dos 4 que já existem.

Já estão na simulação, com paridade JS × GDScript, as 3 cadeias mais fortes (`HH` △△, `RH`
corrida+□△, `DL` esquiva+□) e 3 finalizações novas (`FC` costas, `FL` lado, `FN` contra lança). O
resto é design para as próximas ondas.

Regras que valem para tudo:
- **O herói começa só com a Base** (`habilidades.md` §2.2). Cadeias e finalizações avançadas se
  aprendem com pergaminho ou treino. Sem a técnica, sai o golpe que sairia antes, sem aviso.
- **Nenhum texto aparece na tela durante a luta.** Não há nome de golpe, contador de combo nem "!".
  A leitura vem da animação, do rastro, do som e da vibração.
- **Controle por toque na horizontal (Android).** As cadeias usam só □ △ ○ ✕ e a esquiva (L1 ou
  deslizar). Nenhuma pede dois botões no mesmo quadro.
- Referências (ação samurai em geral, vídeos em `sensacao-combate.md` §2.1) só como conceito. Todos os
  nomes são próprios.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 Inventário do que existe (2026-12-19)

Chaves de `TUNING.moves` (`sim.js`) e o clipe que a cena toca (campo `clip`):

| Chave | Nome | Entrada | Clipe | Técnica (jornada) |
|---|---|---|---|---|
| `L1` | Corte | □ | `klAtk1` | Base |
| `K1` | Pisão | □□ | `blKick` | Fundamentos (`basico`) |
| `L2` | Corte 2 | □ depois de `R`/`C`/`U` | `klAtk2` | `basico` |
| `L3` | Revés | □□□, △□ | `blCutL3` | `basico` |
| `L4` | Golpe Final | □□□□ | `klAtk3` | `basico` |
| `H` | Forte | △ (toque) | `blHeavy` | Base |
| `H2` | Corte Duplo | □△ | `blHeavy` | `basico` |
| `HC` | Redemoinho | segurar △; □□△; □□□△ | `blSpin` | `redemoinho` (só a carga checa) |
| `K` | Chute | ○/chute | `blKick` | Base |
| `R` | Investida da Lâmina | correndo + □ | `klDashHit` | `basico` |
| `C` | Contra-Relâmpago | □ depois de aparo ou esquiva perfeita | `klDashHit` | `basico` |
| `U` / `T` | Corte Ascendente / Estocada Perfurante | abaixar + □ / △ | `blRise` / `blPierce` | `raiz` |
| `JF` | Salto Fendente | correndo + △ | `blLeapCleave` | `falcao` |
| `JA` | Salto Ascendente | ✕ depois de acertar | `blRiseJump` | `falcao` |
| `JG` | Giro Aéreo | no ar, △ | `blAirSpin` | `falcao` |
| `P` | Queda do Falcão | no ar, □ ou △ | `blPlunge` | `falcao` |
| `issen` | Golpe do Clarão | □ na janela do golpe inimigo | `blIssen` | `clarao` |
| Fim do Duelo | (agora `FF`) | □ perto de um quebrado | `blFinisher` (o alvo: `blExecuted`) | Base |

Clipes do herói (`heroi`/`kael` em `assets/personagens/clipes.json`): os 96 acima e os de locomoção.
O mesmo esqueleto de 58 ossos serve a todos, e por isso a cena pode tocar no herói clipes que já estão
no GLB dele, como `swAttackH`, `swAttackV` e `spThrust`. Clipes de outros visuais (`nvDashCut`,
`nvSpinLow`, `nvSweepL/R`, `gnIaiDash`, `gnFlash`, `blThrust`) precisam ser exportados para o herói
(`tools/exportar-personagens.cjs`, `Avatar.extraClips` da variante `kael`).

### 2.2 Árvore de combos

Leitura: □ = corte, △ = forte, ✕ = pulo, Esq = esquiva com direção, ○ = chute (botão de chute ou
defesa com o arco). **Negrito** = novo. ★ = já implementado na simulação.

```
□ L1 ─┬─ □ K1 ─┬─ □ L3 ─┬─ □ L4 ─── △ **L5 Cauda do Dragão**
      │        │        └─ △ HC
      │        └─ △ HC (Redemoinho)
      └─ △ H2 ───── △ **H3 Dupla Montanha**
△ H ──┬─ □ L3
      └─ △ ★**HH Lua Partida**
○ K ───── △ **KH Martelo do Rio**
correndo □ R ─┬─ □ L2
              └─ △ ★**RH Presa do Tigre**
Esq ─┬─ □ ★**DL Vento Cruzado** ── △ HH
     └─ △ **DH Garça Girando**
aparo ── △ **AP Resposta de Ferro**   (a esquiva perfeita + △ continua sendo T)
```

Tempos em quadros a 60 q/s. **Início** = quadros até o impacto (`hit`). **Ativo** = quadros em que o
rastro corta (a simulação resolve o dano no instante `hit`; o ativo é o que a cena desenha).
**Recuperação** = o resto até `dur`. **Cancela** = quadro em que a próxima entrada já sai (`cancel`).
Valores base (Katana do Andarilho, inércia 1), antes de `golpeComArma`.

| Chave | Nome | Entrada | Dano | Postura | Início | Ativo | Recup. | Cancela | Alcance / arco | Flags | Clipe |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ★`HH` | Lua Partida | △△ | 34 | 42 | 22 | 3 | 29 | 37 | 2,9 m / 120° | pesado, quebra guarda | `swAttackV` |
| ★`RH` | Presa do Tigre | correndo □, △ | 30 | 46 | 16 | 3 | 28 | 32 | 2,8 m / 200° | pesado, quebra guarda | `swAttackH` (ideal: clipe novo `blTigerTurn`, clipe novo necessário) |
| ★`DL` | Vento Cruzado | Esq, □ (até 0,25 s depois) | 18 | 22 | 8 | 3 | 19 | 19 | 2,5 m / 140° | avanço 1,6 m | `klDashHit` (ideal: `nvDashCut`, exportar) |
| `L5` | Cauda do Dragão | □□□□△ | 16 + 30 | 18 + 36 | 18 / 33 | 4 + 4 | 23 | 42 | 2,7 m / 360° e 3,0 m / 160° | 2 impactos, pesado | `nvSpinLow` (exportar) |
| `H3` | Dupla Montanha | □△△ | 38 | 50 | 25 | 3 | 29 | 42 | 3,0 m / 90° | pesado, imbloqueável | clipe novo necessário (`blMountain`); provisório `blHeavy` |
| `KH` | Martelo do Rio | ○△ | 28 | 36 | 18 | 3 | 27 | 33 | 2,6 m / 140° | pesado, quebra guarda | clipe novo necessário (`blHammer`); provisório `blHeavy` |
| `DH` | Garça Girando | Esq, △ | 26 | 34 | 19 | 4 | 28 | 36 | 2,7 m / 360° | pesado, quebra guarda | `nvSweepR` (exportar) |
| `AP` | Resposta de Ferro | aparo, △ (em `counterT`) | 30 | 55 | 7 | 2 | 27 | 22 | 2,6 m / 120° | pesado, quebra guarda | `gnFlash` (exportar) |

Notas de sensação, tiradas dos vídeos (`sensacao-combate.md` §2.1):
- `HH`: o segundo forte cai de cima, a duas mãos, como a "meia-lua" que fecha as rajadas. É o
  golpe de 4 q de preparo das referências, alongado: dá tempo de ler e pune quem ficou atordoado
  pelo primeiro `H`.
- `RH`: a investida (≈4 m em 3 q) vira um corte largo de 200° ao parar, para grupos.
- `DL`: a pós-imagem da esquiva (`sensacao` #20) emenda num corte que fecha 1,6 m, o "passo e
  corte" curto dos duelos.
- `L5`: giro baixo depois do Golpe Final. Varre quem cercou o herói.
- `AP`: o contragolpe de ≈0,9 s depois do aparo (vídeo `742d028b`). Rápido (7 q) e de muita postura.

### 2.3 Regras de entrada das cadeias novas

1. As cadeias usam `next` (□) e `nextH` (△) da tabela, como as atuais. `HH` = `H.nextH`;
   `RH` = `R.nextH`; `DL.nextH` = `HH`.
2. **Esquiva + □ (`DL`):** □ durante a esquiva com direção (depois do cancelamento, 0,24 s) ou até
   `TUNING.dodgeFollow` = **0,25 s** depois dela terminar. O abaixar (esquiva sem direção) continua
   dando `U`. Esquiva perfeita continua dando `C`.
3. **Ordem do □** (a primeira que vale): Clarão → finalização → `U` (abaixar) → `C` (`counterT`) →
   **`DL`** (esquiva) → `R` (correndo) → `next` → `L1`.
4. **Gate de técnica:** toda chave nova passa por `sabe(chave)`. Sem a técnica:
   - `HH` → `H` entra em carga (como hoje);
   - `RH` → `R` não tem △ seguinte (o △ entra em carga);
   - `DL` → segue a ordem (`R`, `next`, `L1`).
   Fora da jornada (Desafios), `sabe()` devolve true.
5. Técnicas propostas para `TECNICAS` (dados de `jornada/dados/equipamentos.js`, dono: sistemas):

| Técnica | Golpes | Como fica disponível |
|---|---|---|
| Lição da Montanha | `HH`, `H3` | lição do mestre, nível 5 |
| Passo do Vento | `DL`, `DH` | pergaminho, F1 (ponte do rio) |
| Garras do Tigre | `RH`, `KH` | pergaminho, F1 (acampamento dos saqueadores) |
| Cauda do Dragão | `L5` | pergaminho, F2 |
| Resposta de Ferro | `AP` | treino com Rokan, depois do Contra-Relâmpago |
| Caminho do Fim | `FC`, `FL`, `FN` | lição do mestre, nível 3 (o Fim do Duelo de frente continua Base) |

Enquanto essas entradas não existirem em `TECNICAS`, nenhuma chave nova sai na jornada: o
comportamento da jornada fica igual ao de hoje.

### 2.4 Finalizações por direção e situação

A finalização sai com □ a ≤ 2,8 m de um inimigo `broken` (como hoje). A **escolha** usa o ângulo
relativo `rel = |wrap(yawTo(alvo, herói) − alvo.yaw)|`: 0 = o herói está na frente do alvo,
π = atrás. O alvo quebrado não gira (fica de frente para quem o quebrou), então o herói escolhe a
finalização andando em volta dele nos 2,6 s de quebra.

| Id | Nome | Quando (prioridade de cima para baixo) | Início do golpe mortal | Dura | Distância | Efeito próprio | Clipe herói / alvo |
|---|---|---|---|---|---|---|---|
| ★`FC` | Sombra Atrás | `rel ≥ 2,0 rad` (pelas costas) | 0,34 s (20 q) | 0,80 s | 0,9 m | o alvo não vira; mais rápida | `blPierce` / `blExecuted` (ideal: clipe novo `blExecutedBack`) |
| ★`FL` | Corte do Vau | `0,9 ≤ rel < 2,0` (pelo lado) | 0,40 s (24 q) | 0,90 s | 1,0 m | o alvo fica de lado; medo a 6,0 m | `swAttackH` (ideal: `gnIaiDash`, exportar) / `blExecuted` |
| ★`FN` | Quebra-Haste | de frente, alvo com `longe` (lanceiro) | 0,52 s (31 q) | 1,05 s | 1,6 m | fica fora do alcance da haste | `blRise` / `blExecuted` |
| `FF` | Fim do Duelo | de frente (padrão) | 0,48 s (29 q) | 1,00 s | 1,15 m + raio/2 | o de hoje | `blFinisher` / `blExecuted` |
| `FA` | Garra do Céu | Queda do Falcão (`P`) pousando a ≤ 1,6 m de um quebrado | no pouso | 0,9 s | 0,6 m | anel de poeira, tremor pesado | `blPlunge` + clipe novo necessário (`blPlungeStab`) |
| `FD` | Prego da Terra | alvo derrubado no chão (estado `down` de inimigo, a criar) | 0,30 s | 0,8 s | 0,8 m | estocada para baixo | clipe novo necessário (`blGroundStab`); alvo `gnDown` |
| `FE` | Escudo Partido | alvo com escudo (`shield`) de frente | 0,55 s | 1,1 s | 1,2 m | chute no escudo + corte | clipe novo necessário (`blShieldKick`) |
| `F2` | Duas Luas | dois quebrados a ≤ 2,8 m | 0,40 s e 0,70 s | 1,2 s | — | mata os dois, um de cada lado | `blSpin` (meio giro) |
| `FB` | Selo do Duelo | chefe com `finisherDmg` | 0,60 s | 1,3 s | 1,3 m | câmera mais perto; o chefe sobrevive e cambaleia | `blFinisher` + clipe novo necessário (`blFinisherBoss`) |

Regras comuns (iguais ao Fim do Duelo de hoje, `combate.md` §2.7): o herói fica invulnerável por
`dur + 0,3 s`; câmera lenta de 0,45 s a 80%; +10% de vida, +1 de foco, +3 no combo; quem sobrevive
(`finisherDmg`) fica com 30% da postura. Os modos especiais de chefe (`combate.md` C.1:
`baixar`, `cortarMarca`, `render`, `foge`) passam na frente de qualquer finalização desta tabela.

**Gate:** `FC`, `FL` e `FN` passam por `sabe()`. Sem a técnica sai `FF`.

### 2.5 Golpes aéreos

Existem: `JF` Salto Fendente, `JA` Salto Ascendente, `JG` Giro Aéreo e `P` Queda do Falcão
(`combate.md` §2.9). Novos (design, não implementados):

| Chave | Nome | Entrada | Dano / postura | Tempo | Efeito de impacto | Clipe |
|---|---|---|---|---|---|---|
| `JQ` | Pouso do Trovão | Queda do Falcão começada a ≥ 1,6 m do chão (de uma borda, ou depois de `JA`) | 44 / 60 em raio 3,4 m | igual a `P` | onda de choque: anel de poeira de 3,4 m, folhas e pedrinhas levantadas, tremor pesado; inimigos comuns no raio cambaleiam (`stagger`) | `blPlunge` (o efeito é da cena) |
| `JX` | Asa Cortante | no ar, □ duas vezes (antes da Queda) | 14 + 18 / 12 + 20 | fica parado no ar 0,25 s, cortes aos 0,08 e 0,22 s | meia-lua branca no ar e faíscas no corpo do alvo; depois cai normalmente (o 3.º □ sai a Queda) | clipe novo necessário (`blAirSlash`); provisório `blAirSpin` |
| `JD` | Garra Descendente | depois de `JA`, △ no alto | 32 / 44 | mergulho em diagonal até o alvo em 0,2 s | rachadura no chão e jato de terra na direção do mergulho | clipe novo necessário (`blDiveThrust`); provisório `blLeapCleave` |

Todos gastam fôlego como golpe (`FOLEGO.golpes`, padrão 10 se a chave não estiver lá) e saem só com
a espada.

### 2.6 Estado exposto para a cena

- `p.golpe`: id do golpe do herói em curso (`L1`…`HH`, `RH`, `DL`, `P`, `issen`, `FF`/`FC`/`FL`/`FN`).
  Volta a `null` quando o herói sai de `attack`, `charge`, `plunge`, `issen` e `finisher`.
- Eventos `finisherStart` e `finisher` ganham `kind` (o id da finalização).
- `lamina-godot/data/golpes_clipes.json`: id → `{clipe, ideal, alvo, origem}`. `clipe` está no GLB
  do herói hoje; `ideal` é o melhor clipe, que pode precisar de exportação.

## 3. Fórmulas (Formulas)

**F1. Escolha da finalização** (`finisherKind`)

```
rel = |wrap(yawTo(alvo, herói) − alvo.yaw)|        // 0..π
kind = FC  se sabe(FC) e rel ≥ costas (2,0)
       FL  se sabe(FL) e rel ≥ lado (0,9)
       FN  se sabe(FN) e alvo.F.longe
       FF  senão
```

| Símbolo | Valor | Onde |
|---|---|---|
| `costas` | 2,0 rad (≈115°) | `TUNING.finishers.costas` |
| `lado` | 0,9 rad (≈52°) | `TUNING.finishers.lado` |
| `kill`, `dur`, `want`, `fear` | por id (tabela §2.4) | `TUNING.finishers.FF/FC/FL/FN` |

Exemplo: o herói a 2 m, a 90° do rosto do alvo: rel = 1,57 → `FL`.

**F2. Posição do herói na finalização:** `to = alvo − dir(yaw) × (want + raioAlvo × 0,5)`, com
`yaw = yawTo(herói, alvo)`. Se já está mais perto que isso, ele não se move. O alvo vira para
`yaw + π` (`FF`, `FN`), mantém o yaw (`FC`) ou fica de lado (`FL`).

**F3. Janela da esquiva + □:** `DL` sai se `estado = dodge` (com `st ≥ dodge.cancel`) ou se
`t − fimDaEsquiva < dodgeFollow (0,25 s)`.

**F4. Dano e postura das cadeias novas:** as mesmas de `combate.md` F1 e F2. Exemplo: `HH` (34) num
inimigo quebrado: `round(34 × 1,5) = 51`.

**F5. Quadros:** `início = round(hit × 60)`, `cancela = round(cancel × 60)`,
`recuperação = round(dur × 60) − início − ativo`.

## 4. Casos-limite (Edge Cases)

- **Alvo morre ou some durante a finalização:** o herói termina a animação sem dano a ninguém (como
  hoje).
- **Dois quebrados ao alcance:** vale o primeiro da lista de atores (como hoje). `F2` resolve isso
  quando for feito.
- **Lanceiro pelas costas ou de lado:** a direção ganha da situação (`FC`/`FL` antes de `FN`).
- **Chefe com `finisherDmg`:** qualquer finalização tira o mesmo pedaço de vida; a direção só muda a
  animação e o tempo.
- **Esquiva perfeita e depois □:** sai `C` (o `counterT` vem antes de `DL`).
- **Esquiva com o arco:** não há `DL` (o arco tem o próprio ramo de entrada).
- **Esquiva para trás e □ sem inimigo perto:** `DL` sai no vazio (avanço de `lunge × 0,6`), como
  qualquer golpe sem alvo.
- **△△ sem a técnica:** o segundo △ entra em carga do forte, exatamente como hoje.
- **Mesma entrada no quadro em que a cadeia acaba:** o `buffer` de 0,35 s guarda o aperto; se a
  janela `cancel` passar e o golpe acabar, sai o golpe de partida (`L1` ou carga).
- **Fôlego zerado:** nenhum golpe novo sai (`temFolego`), como os atuais.
- **Arma de duas lâminas ou machado:** as chaves novas não estão em `GOLPES_DUAS`, então usam a
  tabela da katana escalada pela arma.
- **Texto na tela:** nenhuma regra deste documento cria texto. A escolha da finalização se lê
  pela posição do herói, não por ícone de direção.

## 5. Dependências (Dependencies)

- `combate.md` (golpes, postura, Fim do Duelo), `habilidades.md` §2.2 (técnicas e `sabe()`),
  `sensacao-combate.md` (tempos e efeitos das referências).
- `coroas/src/lamina/jornada/dados/equipamentos.js` `TECNICAS`: entradas novas da §2.3 (dono:
  sistemas/narrativa). `jornada/equipamento.js` `FOLEGO.golpes`: custos das chaves novas (sugestão:
  `HH` 20, `RH` 17, `DL` 9, `L5` 22, `H3` 22, `KH` 15, `DH` 18, `AP` 12).
- Cena (`lamina-godot/game/`, dono: Frente 0): tocar o clipe por `p.golpe` usando
  `data/golpes_clipes.json`; o alvo de `FC`/`FL` fica de costas/de lado.
- Exportador (`tools/exportar-personagens.cjs`): clipes `ideal` de outros visuais para o herói.
- IA: o estado `down` de inimigo (para `FD`) e o escudo (para `FE`) ainda não existem.

## 6. Critérios de aceitação (Acceptance Criteria)

- [x] △△ (segundo △ na janela do `H`) sai `HH`; dano 34 base num alvo sem guarda.
- [x] Correndo, □ e depois △ sai `R` e depois `RH`.
- [x] Esquiva com direção e □ até 0,25 s depois sai `DL`; abaixar + □ continua sendo `U`.
- [x] Herói atrás de um quebrado: □ sai `FC` e o golpe mortal chega antes de 0,4 s; de lado sai `FL`;
      de frente contra lanceiro sai `FN`; de frente contra soldado sai `FF`.
- [x] `p.golpe` traz o id durante o golpe e `null` depois.
- [x] Na jornada sem as técnicas novas, nenhuma chave nova sai (`sabe()`).
- [x] Paridade: `esperado_js.json` regerado e `tests/rodar.gd` com 0 falhas; `coroas` `node test/duelo.js` passa.
- [ ] Cena toca o clipe da tabela `golpes_clipes.json` (Frente 0).
- [ ] Captura de tela de cada finalização em `production/qa/evidence/` (Frente 0, depois do vínculo).
- [ ] `L5`, `H3`, `KH`, `DH`, `AP`, `FA`, `FD`, `FE`, `F2`, `FB`, `JQ`, `JX`, `JD` implementados (próximas ondas).
