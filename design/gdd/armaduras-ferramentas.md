---
status: draft
date: 2026-12-19
author: game-designer (Claude), Frente 4
approved-by: pendente
system: armaduras-ferramentas
data: lamina-godot/data/balanco/equipamento_armaduras.json, lamina-godot/data/balanco/equipamento_ferramentas.json
code: lamina-godot/sim/jornada/equipamento.gd (seção «armaduras por peças»)
tests: lamina-godot/tests/test_equipamento.gd
---

# Armaduras e ferramentas — Lâmina: Jornada Samurai

## 1. Visão geral (Overview)

**Armaduras por peças.**
- Hoje a veste é uma peça só (`ARMADURAS`: viagem, acolchoado, manto, couro, placas; `equipamento-folego.md` §2.5).
- Na jornada nova, a veste se divide em **4 partes**: **cabeça** (chapéu ou elmo), **peito**, **braços** (braçadeiras) e **pernas** (grevas).
- Cada peça tem **proteção**, **peso**, firmeza, fôlego, um **bônus temático** e uma **origem** (loja, missão, chefe, mestre ou mapa).
- Há **6 conjuntos**, pelo menos um por fase. Com as 4 peças de um conjunto vestidas, vale o **bônus de conjunto**.
- O peso entra na **carga** que já existe. Mais peso deixa a corrida, a esquiva e a volta do fôlego mais lentas, pelas curvas de `BALANCO.carga`. Não há fórmula nova de peso.
- Embaixo de tudo, o herói sempre veste a **roupa de baixo** (2,1 kg, proteção 0), que é o visual atual do herói.

**Ferramentas de combate.**
- Kunai, shuriken, bombas de fumaça, fogo e gelo, corda com gancho, sino de distração e remédios.
- Cada uma tem uso, custo, receita (a mesma de `inventario-criacao.md`), espaço no cinto e o **grau** que a libera (`graduacao-companheiros.md`).
- Itens novos neste documento: **Bomba de Gelo**, **Sino de Distração**, **Corda com Gancho** e, como proposta, o **Chá da Calma**.

**Melhoria (reforço).**
- Não há forja (regra de `inventario-criacao.md`).
- **Proposta, a confirmar com o usuário:** reforço simples de 2 níveis por peça, feito com materiais e moedas no esconderijo ou com o Mestre Rokan (§2.5).

**Regras do projeto que valem aqui:**
- Nenhum texto aparece durante a luta. Peças, bônus e falta de item se leem por ícone, cor e som (§2.7).
- Todos os números estão nos dois JSON. O código não guarda valores de balanço.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 Partes, encaixes e troca

| Parte | Id | Peça típica | Peso típico | Proteção típica |
|---|---|---|---|---|
| Cabeça | `cabeca` | chapéu de palha, jingasa, kabuto, capuz | 0,1–2,0 kg | 0,01–0,06 |
| Peito | `peito` | quimono, dō (couraça), manto | 1,0–6,0 kg | 0,02–0,14 |
| Braços | `bracos` | faixas, kote (braçadeiras) | 0,2–1,5 kg | 0,01–0,05 |
| Pernas | `pernas` | perneiras, suneate, haidate (grevas) | 0,5–3,0 kg | 0,02–0,07 |

**Começo do jogo**
- O herói tem a roupa de baixo e o **Chapéu de Palha do Andarilho** (`inicial`).
- A carga inicial é 2,1 + 0,4 = 2,5 kg, igual à das Roupas de Viagem. Assim, o começo da F1 não muda.

**Vestir e tirar**
- Pela bolsa, na aba Vestes, que passa a mostrar as 4 partes.
- **Só fora de combate**: nenhum inimigo acordado a 25 m (`troca.raioCombate`). É o mesmo teste da troca de espada e da criação no campo.
- Vestir uma peça troca a que estava na mesma parte. Tirar deixa a parte vazia, só com a roupa de baixo.

**Peso do que não está vestido**
- As peças guardadas pesam **0** (`troca.guardadasPesam`).
- Motivo: são 24 peças. Se pesassem 35%, como as armas guardadas, colecionar viraria castigo.
- *Decisão a confirmar com o usuário.*

**Armaduras antigas (legado)**
- As vestes que já existem no mapa da Floresta viram peças (`legado`):
  - `acolchoado` → Quimono de Viagem Remendado;
  - `manto` → Perneiras de Palha;
  - `couro` → Suneate de Couro;
  - `placas` → Dō de Couro das Folhas Vermelhas.
- A conversão acontece ao ligar o sistema numa bolsa antiga. As novas também podem ser postas direto no lugar delas no `regiao.json`.

**Arena e paridade com o JS**
- Sem `inv.pecas`, tudo continua como no JS: a armadura única, `mobilidade` sem chaves novas e os testes de paridade intactos.
- O sistema de peças só liga na jornada, com `iniciarPecas(inv)`.

### 2.2 Os conjuntos

| Conjunto (id) | Fase / lugar | Tema | Proteção total | Peso total (+2,1 da base) | Firmeza | Fôlego × | Bônus de conjunto |
|---|---|---|---|---|---|---|---|
| **Traje do Andarilho** (`palha`) | F1, Floresta (início, Aldeia, Gruta) | leveza e furtividade | 0,06 | 2,1 (4,2) | 1,00 | 1,02 | furtivo +0,10; esquiva +0,03 |
| **Vestes do Dojo das Folhas Vermelhas** (`folhaVermelha`) | F1, Escadaria, Acampamento, Dojo | guarda e aparo | 0,14 | 5,1 (7,2) | 0,87 | 0,98 | aparo +0,01 s; postura +5% |
| **Couraça das Mil Lanternas** (`lanterna`) | F2, Pântano | veneno e água rasa | 0,15 | 4,9 (7,0) | 0,91 | 1,03 | resVeneno +0,25; água +0,25 |
| **Armadura do Sal** (`sal`) | F3, Costa das Dunas | areia funda e fogo | 0,21 | 7,8 (9,9) | 0,82 | 0,97 | areia +0,40; resFogo +0,20 |
| **Manto do Mosteiro da Geada** (`geada`) | F4, Picos | frio e calma interior | 0,17 | 5,4 (7,5) | 0,88 | 1,00 | Desgaste −10%; resFrio +0,30 |
| **Ō-yoroi das Asas Brancas** (`shirahane`) | F5, Hinokura | proteção máxima do clã | 0,32 | 12,5 (14,6) | 0,70 | 0,85 | postura +10%; resFogo +0,20 |

- A Ō-yoroi completa protege e firma a guarda quase como as Placas antigas (0,30 / 0,70) e pesa um pouco mais (14,6 contra 13,5 kg).
- O Andarilho é o oposto: quase não protege, mas esquiva mais longe e some melhor no mato.
- Os conjuntos do meio trocam proteção por **resistência ao perigo do lugar** (`fases.md` §2.1): gás do brejo, areia funda, neve e casas em chamas.
- Vestir o conjunto da fase é uma boa escolha, mas nunca é obrigatório.

### 2.3 As peças

Na tabela, P é a proteção e kg é o peso. Os valores de firmeza e fôlego estão no JSON.

| Peça (id) | Nome | P | kg | Bônus da peça | Origem |
|---|---|---|---|---|---|
| `palha.cabeca` | Chapéu de Palha do Andarilho | 0,01 | 0,4 | furtivo +0,05 | inicial |
| `palha.peito` | Quimono de Viagem Remendado | 0,02 | 1,0 | esquiva +0,02 | mapa: Aldeia, casa3 (antigo `acolchoado`) |
| `palha.bracos` | Faixas de Pano do Andarilho | 0,01 | 0,2 | furtivo +0,03 | loja F1 (Aldeia), 20 |
| `palha.pernas` | Perneiras de Palha | 0,02 | 0,5 | esquiva +0,02 | mapa: perto da Gruta (antigo `manto`) |
| `folhaVermelha.cabeca` | Hachimaki do Dojo | 0,01 | 0,1 | Essência +3% | mestre: Rokan, lição do nível 3 |
| `folhaVermelha.peito` | Dō de Couro das Folhas Vermelhas | 0,07 | 3,2 | aparo +0,005 s | mapa: fundo do Dojo (antigo `placas`) |
| `folhaVermelha.bracos` | Kote de Couro Laqueado | 0,03 | 0,8 | aparo +0,01 s | loja F1 (Escadaria), 60 |
| `folhaVermelha.pernas` | Suneate de Couro | 0,03 | 1,0 | postura +3% | mapa: perto do Acampamento (antigo `couro`) |
| `lanterna.cabeca` | Jingasa Laqueado das Palafitas | 0,02 | 0,6 | resVeneno +0,10 | loja F2, 60 |
| `lanterna.peito` | Couraça de Juncos Trançados | 0,07 | 2,6 | resVeneno +0,15; água +0,10 | missão F2 (palafitas) |
| `lanterna.bracos` | Braçadeiras de Escama de Carpa | 0,03 | 0,7 | resVeneno +0,10 | chefe: Ronin das Lanternas |
| `lanterna.pernas` | Grevas de Junco | 0,03 | 1,0 | água +0,25 | loja F2, 70 |
| `sal.cabeca` | Kabuto de Ferro Salgado | 0,04 | 1,4 | resFogo +0,10 | chefe: Comandante Akagane |
| `sal.peito` | Dō de Placas Laqueadas do Porto | 0,10 | 4,0 | postura +5% | loja F3, 220 |
| `sal.bracos` | Kote de Cota Fina | 0,03 | 0,9 | resFogo +0,10 | missão F3 (remadores) |
| `sal.pernas` | Haidate de Couro de Tubarão | 0,04 | 1,5 | areia +0,30 | chefe: Monge do Sal |
| `geada.cabeca` | Capuz de Lã do Mosteiro | 0,02 | 0,5 | resFrio +0,15; Desgaste −5% | mestre: Abade do Sino (Tsujimachi) |
| `geada.peito` | Manto Acolchoado da Geada | 0,08 | 3,0 | resFrio +0,20; Desgaste −5% | loja F4, 260 |
| `geada.bracos` | Luvas de Pele de Serau | 0,03 | 0,6 | resFrio +0,10 | missão F4 (pontes de corda) |
| `geada.pernas` | Grevas Forradas de Lã | 0,04 | 1,3 | resFrio +0,15 | chefe: Monge da Avalanche |
| `shirahane.cabeca` | Kabuto da Pena Branca | 0,06 | 2,0 | postura +5% | missão F5 (arsenal do clã) |
| `shirahane.peito` | Dō das Asas Brancas | 0,14 | 6,0 | postura +5%; resFogo +0,10 | chefe: Tadamasa |
| `shirahane.bracos` | Kote do Clã | 0,05 | 1,5 | aparo +0,005 s | loja F5, 300 |
| `shirahane.pernas` | Haidate e Suneate do Clã | 0,07 | 3,0 | — | chefe: Comandante Kurogane (F5) |

**Preços e lojas**
- Os preços de loja são da tabela da fase e já incluem o `precoK` dela. O Gonbei só vende as peças da fase em que está.
- Vender uma peça rende 50% do preço (`mercador.vendaEquip`). Peças de chefe, mestre e missão não têm preço e não se vendem (`unica`).

**A confirmar com `planos-missoes.md` e `roteiro.md`:** as missões e as recompensas de chefe citadas acima, que ainda não constam nesses documentos.

### 2.4 Bônus temáticos

| Chave | O que faz | Teto |
|---|---|---|
| `aparoJanela` | soma segundos à janela do aparo perfeito (`TUNING.parryWindow` 0,16 / toque 0,18) | +0,03 s |
| `desgaste` | reduz o Desgaste gerado por técnica elemental (`habilidades.md` §2.6b, H10) | −25% |
| `resVeneno` | reduz o dano por segundo do Envenenado no herói (kunai do Shinobi do Pântano, gás do brejo) | 0,60 |
| `resFrio` | reduz o custo extra de fôlego na neve funda e a duração de Lento e Congelado no herói | 0,60 |
| `resFogo` | reduz o dano do Queimado e das zonas em chamas (F5) | 0,60 |
| `areia` | reduz a perda de velocidade e de esquiva na areia funda (F3) | 0,60 |
| `agua` | reduz a perda de velocidade na água rasa (F2, F5) | 0,60 |
| `furtivo` | encurta o raio em que inimigos **dormindo** veem o herói chegando | 0,30 |
| `esquiva` | multiplica a distância da esquiva | +0,08 |
| `postura` | aumenta a postura máxima do herói | +25% |
| `essenciaGanho` | aumenta toda a Essência ganha | +15% |

**Como somam**
- Os bônus das peças e do conjunto somam por chave e param no teto (`limites.bonus`).
- A **proteção** soma e para em **0,40** (`limites.protecao`).
- A **firmeza** e o **fôlego** multiplicam e ficam nas faixas de `limites`.

**Regra de desenho**
- Nenhum bônus mexe no kenjutsu ou no taijutsu de graça: dano de arma e fôlego por golpe não entram.
- Armadura protege, firma e resiste. Ela não substitui a arma.

### 2.5 Reforço com materiais — **proposta, confirmar com o usuário**

- **Onde:** no esconderijo (Dojo das Folhas Vermelhas, depois da F1) e nos santuários com o Mestre Rokan. Só fora de combate.
- **Quem faz:** Rokan, na F1. A partir da F2, uma costureira entre os recrutas do esconderijo, se o roteiro quiser. O nome fica com `roteiro.md`.
- Não é forja: é costura, cordão e lâminas de ferro presas por cima.
- **Níveis:** 2 por peça.
  - Cada nível dá **+10% da proteção da peça** e **+5% do peso** (`reforco.protecaoPorNivel` e `pesoPorNivel`).
  - O teto de 0,40 continua valendo.
- **Custo:**
  - nível 1: 3 trapos + 2 ferro + 20 moedas;
  - nível 2: 4 trapos + 3 ferro + 2 do **material raro da fase da peça** + 60 moedas.
  - As moedas são multiplicadas pelo `precoK` da fase em que o herói está.
  - Raro por fase: F1 cogumelo, F2 cristal, F3 pólvora, F4 cristal, F5 ferro. Precisa bater com `fases.md` §2.1.
- **Recusa:** sem material ou sem moedas, nada é gasto. Na bolsa, o que falta aparece em vermelho com «onde achar» (fora de combate, então texto é permitido).
- **Motivo:** dá um uso ao ferro e aos trapos que sobram e deixa o conjunto preferido acompanhar o jogo sem virar ferreiro.
  - Exemplo: o Andarilho reforçado chega a 0,072, o que ainda é pouco. O reforço não transforma veste leve em pesada.

### 2.6 Ferramentas de combate

Os efeitos de kunai, shuriken, bombas de fumaça e de fogo e remédios são os de `inventario-criacao.md` §2.4. Esta tabela acrescenta grau, cinto e os itens novos.

| Ferramenta | Uso | Custo (Gonbei, F1) | Receita | Cinto | Pilha | Grau / como se aprende |
|---|---|---|---|---|---|---|
| Kunai | arremesso sem trocar de arma, interrompe | 6 | 1 ferro → 2 | 1 | 12 | Sem Grau, desde o início |
| Shuriken | 3 em leque, interrompe | 3 | 1 ferro → 4 | 1 | 20 | Sem Grau + «Rolo do Shinobi» (F1) |
| Bomba de Fumaça | nuvem de 4 m por 6 s, perde o herói, abre assassinato | 15 | 2 cinzas + 1 trapos → 2 | 1 | 5 | Sem Grau, desde o início |
| Bomba de Fogo | estouro de 3 m, Queimado 4 s, chão em chamas | 30 | 1 pólvora + 1 óleo + 1 trapos → 1 | 1 | 5 | **Pena** + «Nota do Artilheiro» (F1) |
| **Bomba de Gelo** (nova) | estouro de 3 m: 10 de dano e 20 de postura, **Lento** 3 s (velocidade × 0,6); apaga o Queimado e o chão em chamas na área; não é elemento, não gasta Essência e não congela | 28 | 1 cristal + 1 pólvora + 1 trapos → 1 | 1 | 5 | **Voo** (receitas Ferro) + «Carta da Suzu» (F2) |
| **Sino de Distração** (novo) | lançado a até 10 m, toca por 6 s; inimigos **dormindo ou procurando** a até 12 m viram e vão até o som (dá para passar ou assassinar); acordados em luta, mini-chefes e chefes ignoram; recolhe-se em até 20 s | 8 | 1 ferro + 1 trapos → 2 (santuário ou campo) | 1 | 5 | **Pena**, desde então |
| **Corda com Gancho** (nova) | ferramenta permanente de **travessia**: nos pontos de gancho (galho grosso, beiral, argola na rocha, marcados com corda branca), o botão Interagir mostra o ícone do gancho; 1,2 s para subir ou atravessar até 9 m; gasta 15 de fôlego; **sem** invulnerabilidade | — (não se compra) | 4 trapos + 2 ferro + 2 bambu, uma vez só | 0 (usa Interagir) | 1 | **Asa** + «Rolo do Gancho» (F2, palafitas) |
| Remédio de Cura | cura 25% em 2 s | 30 | 3 erva → 1 | 1 | 5 | Sem Grau |
| Antídoto | tira o Envenenado e dá 30 s de imunidade | 24 | 2 raiz + 1 erva → 1 | 1 | 5 | Sem Grau |
| Tônico de Fôlego | fôlego ×1,5 por 20 s | 24 | 1 mel + 1 erva → 1 | 1 | 5 | Sem Grau |
| **Chá da Calma** (*proposta*) | 1,2 s, **só fora de combate**: −20 de Desgaste | 20 | 2 erva + 1 mel → 1 (santuário ou campo) | 0 (só pela bolsa) | 3 | Pena (o Desgaste só existe depois do Despertar) |

**Cinto (`graduacao-companheiros.md` §2.1)**
- Espaços por grau: 2 (Sem Grau e Pena), 3 (Asa), 4 (Voo em diante). Toda ferramenta do cinto ocupa 1 espaço.
- As flechas ficam no seletor de flecha. A Corda e o Chá não vão no cinto.

**Graduação**
- O grau libera o **nível da receita**: Sem Grau = receitas Palha; Pena; Asa; Voo = receitas Ferro.
- A nota ou o rolo libera **qual** receita.
- Quem acha a Nota do Artilheiro antes do Despertar guarda a nota. A receita aparece em cinza com a pena do grau Pena até o grau chegar.

**Receitas novas:** `bombaGelo`, `sino`, `corda` e `chaCalma` estão em `equipamento_ferramentas.json → receitaNova`. O dono de `receitas.json` deve copiá-las para lá; até então, a fonte é este JSON.

**Outros sistemas que o uso exige**
- **Corda:** pontos de gancho nas fases (`fases.md`): 2 a 4 por fase da F2 em diante, nunca na trilha principal da F1.
- **Sino:** o estado «investigar» nos inimigos (`adversarios.md`).

### 2.7 Visual (o que troca no modelo)

As peças mostram e escondem variantes dentro dos encaixes do GLB do herói. Cada encaixe `slot_<nome>` tem filhos `slot_<nome>_<variante>`. A cena acende o filho da `visual.variante` da peça e apaga os outros.

| Parte | Encaixe no GLB | Existe no `heroi.glb`? | Variantes já exportadas | Falta |
|---|---|---|---|---|
| Cabeça (chapéu) | `slot_trajeChapeu` | sim | `chapeu_palha`, `chapeu_bambu`, `chapeu_couroEscuro` | `hachimaki`, `capuzLa` |
| Cabeça (elmo) | `slot_gearHelm` | **não** (existe em samurai, ashigaru e comandante) | `gearHelm_ferro`, `_ouro`, `_odoshi`, `_couroEscuro` | levar o encaixe ao herói; o elmo esconde o `slot_trajeChapeu` |
| Peito | `slot_gearArmor` | sim | `gearArmor_indigo_*` (base), `_panoBranco`; nos outros modelos: `_laca`, `_couroEscuro`, `_odoshi`, `_palhaVelha`, com as ombreiras `sodeL/R` | trazer as variantes e as ombreiras ao herói; `gearArmor_mantoGeada` |
| Braços | `slot_trajeBracoL` e `R` (**novos**) | não | — | criar encaixes presos aos antebraços e as variantes `faixaPano`, `koteCouro`, `escamaCarpa`, `cotaFina`, `pele`, `koteFerro` |
| Pernas (coxa) | `slot_trajeCoxaL` e `R` | **não** (existe em samurai e ashigaru) | — | haidate: `couroTubarao`, `odoshi` |
| Pernas (canela) | `slot_trajeCanelaL` e `R` (**novos**) | não | — | suneate e perneiras: `palha`, `couro`, `junco`, `la` |

- Sem peça na parte, aparece a base: `gearArmor_indigo` no peito, e nada na cabeça, nos braços e nas canelas.
- A cor (`cor`) das peças fica para o pipeline de arte. Os nomes das variantes no JSON são o contrato.
- Os encaixes novos e as variantes são pedidos para a frente de arte e exportação (`coroas/src/lamina/exportar/personagens.js` e `kit/trajes.js`). Isso fica fora desta frente.
- **Durante a luta:**
  - Nenhum texto.
  - Conjunto completo: um brilho curto no cordão da saya ao vestir, só fora de combate.
  - Resistência ativa: o ícone do perigo no HUD (gota roxa, floco, chama) fica com borda clara em vez de pulsar vermelho.
  - Item zerado no cinto: o ícone treme e dá um som seco. Isso **substitui** o aviso «Sem kunai» de `inventario-criacao.md` §2.5, que é texto em combate (ajuste pedido àquele documento).

## 3. Fórmulas (Formulas)

**A1. Proteção.**
`P = min(Pmax, Σ pᵢ × (1 + rP × nᵢ))`
- `pᵢ` = proteção da peça (0,01–0,14).
- `nᵢ` = nível de reforço (0–2).
- `rP` = 0,10; `Pmax` = 0,40.
- Dano recebido: `dano = round(golpe × dificuldade × (1 − P))`. É a fórmula que o `sim.gd` já usa, lendo `mob.protecao`.
- Exemplo: Ō-yoroi completa, P = 0,32. Um golpe de 20 vira 14 (teste `test_protecao_reduz_dano_no_mundo`).

**A2. Peso e carga.**
`W = base + Σ wᵢ × (1 + rW × nᵢ)`, com base 2,1 e rW 0,05.
- `fração = (arma + secundária + W + bolsa) / 24`. As curvas são as de `equipamento-folego.md` §2.4.
- Exemplo com a andarilho (1,15 kg):
  - Ō-yoroi: W = 14,6, f = 0,656.
    - Fôlego: curva 0,915 × 0,854 = 0,781, ou seja, 29,7/s.
    - Esquiva: 4,0 × 0,949 = 3,80 m.
  - Andarilho completo: W = 4,2, f = 0,223.
    - Esquiva: 4,0 × 1,018 × 1,07 = 4,36 m.

**A3. Firmeza e fôlego.**
- `F = clamp(Π fᵢ, 0,60, 1,05)`; `R = clamp(Π rᵢ, 0,80, 1,20)`.
- A firmeza entra no `guardK` (equipamento-folego Q6). Exemplo: Ō-yoroi F = 0,70, igual às Placas.

**A4. Bônus.**
`B_k = min(teto_k, Σ bᵢₖ + Σ conjunto_k)`. O bônus de conjunto conta só com as 4 partes do mesmo conjunto vestidas.
- Exemplo: Geada completa, Desgaste = 0,05 + 0,05 + 0,10 = 0,20 (teto 0,25).

**A5. Efeitos dos bônus.** Estes **ainda não estão ligados** no `sim.gd` (ver §5).

| Efeito | Fórmula |
|---|---|
| Desgaste | `ΔD = custo × kDesgaste(grau) × (1 − B_desgaste)`. Ex.: Foice do Vendaval (25) em Pena com a Geada: 25 × 0,25 × 0,8 = 5,0 (em vez de 6,25) |
| Aparo | `janela = parryWindow (+ toque) + B_aparoJanela`. Ex.: Folhas Vermelhas completa, 0,16 + 0,025 = 0,185 s |
| Veneno | `dps = 3 × (1 − B_resVeneno)`. Ex.: Lanternas completa, 3 × 0,4 = 1,2/s |
| Neve funda | custo extra da corrida `0,20 × (1 − B_resFrio)`. Ex.: Geada completa (0,60), +8% |
| Fogo | dano do Queimado e das zonas `× (1 − B_resFogo)` |
| Areia | perda de velocidade `0,20 × (1 − B_areia)` e de esquiva `0,15 × (1 − B_areia)` |
| Água rasa | perda de velocidade `0,15 × (1 − B_agua)` |
| Furtivo | raio de visão de quem dorme `× (1 − B_furtivo)` |
| Postura | `maxPosture × (1 + B_postura)` |
| Essência | ganho `× (1 + B_essenciaGanho)` |
| Esquiva | `mob.esquiva × (1 + B_esquiva)` (**já ligado**, pela `mobilidade`) |

**A6. Custo do reforço.**
`moedas = ceil(base × precoK)`; materiais fixos; `raro` = material raro da fase da peça.
- Exemplo: o Dō do Porto (F3) no nível 2, comprado na F4 (precoK 2,2), custa 4 trapos + 3 ferro + 2 pólvora + 132 moedas.

### Ajustes (Tuning)

| Chave | Padrão | Faixa segura | Afeta |
|---|---|---|---|
| `limites.protecao` | 0,40 | 0,30–0,50 | o teto de quanto a veste salva; acima de 0,5 a defesa perde valor |
| `pecas.*.protecao` | tabela §2.3 | ±30% | peso de cada parte na proteção |
| `pecas.*.peso` | tabela §2.3 | ±25% | custo em mobilidade |
| `base.peso` | 2,1 | 1,5–2,5 | carga sem nada; com 2,1 + 0,4, a carga inicial = 2,5 do JS |
| `limites.firmeza` | 0,60–1,05 | 0,55–1,10 | guarda mais firme possível |
| `limites.folego` | 0,80–1,20 | 0,75–1,25 | regeneração do fôlego pela veste |
| `limites.bonus.aparoJanela` | 0,03 s | 0,01–0,04 | facilidade do aparo; acima de 0,04 o aparo perde o desafio |
| `limites.bonus.desgaste` | 0,25 | 0,10–0,35 | técnicas a mais antes do cansaço |
| `limites.bonus.res*`, `areia`, `agua` | 0,60 | 0,40–0,80 | quanto a veste anula o perigo do lugar; 1,0 tira o perigo |
| `limites.bonus.furtivo` | 0,30 | 0,15–0,40 | o assassinato fica fácil demais acima de 0,4 |
| `limites.bonus.esquiva` | 0,08 | 0,04–0,12 | distância da esquiva leve |
| `limites.bonus.postura` | 0,25 | 0,10–0,30 | aguante da guarda |
| `conjuntos.*.bonus` | tabela §2.2 | ±50% | vontade de completar o conjunto |
| `reforco.protecaoPorNivel` / `pesoPorNivel` | 0,10 / 0,05 | 0,05–0,20 / 0–0,10 | valor do reforço |
| `reforco.custo[*]` | §2.5 | ±50% | escoamento de ferro, trapos e moedas |
| `troca.raioCombate` | 25 m | 15–40 m | onde dá para trocar de veste |
| `troca.guardadasPesam` | 0 | 0–0,35 | atrito de colecionar peças |
| `cinto.porGrau` | 2/2/3/4 | 2–4, sem cair entre graus | escolhas no meio da luta |
| `ferramentas.bombaGelo.efeito.status[lento].vel` / `t` | 0,6 / 3 s | 0,5–0,8 / 2–4 s | controle sem Essência; não pode igualar o Congelado |
| `ferramentas.sino.efeito.raioOuvir` / `toca` | 12 m / 6 s | 8–16 m / 4–8 s | força da distração |
| `ferramentas.corda.efeito.alcance` / `folego` | 9 m / 15 | 6–12 m / 0–25 | quanto a corda abre do mapa |
| `ferramentas.*.pilha`, `preco` | §2.6 | como `inventario-criacao.md` | economia |

## 4. Casos-limite (Edge Cases)

**Troca e posse**
- **Vestir com inimigo acordado a 25 m:** recusado. A bolsa abre só para olhar e «Vestir» fica cinza.
- **Peça que ele não tem:** `equiparPeca` devolve false e nada muda.
- **Ganhar a mesma peça duas vezes** (recompensa repetida ao rejogar a fase): a segunda não entra. Ela vira o valor de venda em moedas (50% do preço, ou 40 × fase se não tiver preço).
- **Tirar todas as peças:** fica a roupa de baixo, com proteção 0 e 2,1 kg. É permitido: é a «corrida nua» de quem quer esquiva máxima.

**Conjunto e tetos**
- **Conjunto misto:** 3 peças de um conjunto e 1 de outro não dão bônus de conjunto. Os bônus das peças continuam somando.
- **Teto de bônus estourado:** o valor para no teto. O excesso não vira outra coisa. Exemplo: o Andarilho com chapéu e faixas chega a 0,18 de furtivo, abaixo do teto. Se uma peça futura passar dele, o teto segura.
- **Proteção acima de 0,40 com reforço:** para em 0,40. A Ō-yoroi reforçada 2× daria 0,384, ainda abaixo.

**Reforço**
- **Reforço com material faltando:** recusado, nada é gasto.
- **Reforçar no nível máximo:** recusado; o botão some.
- **Vender peça reforçada:** rende o mesmo que sem reforço. O reforço não volta. Pede confirmação.

**Legado e arena**
- **Bolsa antiga:** ao ligar as peças, `acolchoado`, `manto`, `couro` e `placas` guardadas viram peças e saem da bolsa.
  - A veste antiga **equipada** fica no encaixe velho, mas não conta mais na carga nem na proteção.
  - O jogo deve vestir as peças convertidas na mesma hora, se a parte estiver vazia (ver o `sim.gd` em §5).
- **Arena e testes de paridade:** sem `inv.pecas`, `carga` e `mobilidade` são idênticas às do JS.

**Morte e ferramentas**
- **Morte:** nenhuma peça se perde. O reforço continua.
- **Nota achada antes do grau:** a receita fica em cinza com o ícone do grau que falta. Ela não some.
- **Corda em combate:** permitida, mas sem invulnerabilidade. Um golpe durante a subida derruba o herói, ele cai, e a corda não se gasta.
- **Ponto de gancho sem corda:** o ícone aparece apagado, para lembrar que ali tem algo.
- **Sino em chefe ou inimigo em luta:** ignorado. O sino toca, mas ninguém se vira.
- **Bomba de Gelo no herói Queimado** (dentro do próprio raio): apaga o Queimado do herói. O Lento não pega no herói (sem fogo amigo).
- **Chá da Calma em combate:** o item fica apagado no menu. Ele não vai no cinto, então não há como usá-lo na luta.

## 5. Dependências (Dependencies)

| Sistema | Relação |
|---|---|
| `equipamento-folego.md` | carga, curvas de mobilidade, firmeza (`guardK`), as armaduras antigas que viram legado |
| `inventario-criacao.md` | receitas, materiais, cinto, Mascate Gonbei, venda; pede-se: o aviso «Sem kunai» vira ícone e som; copiar `receitaNova` para `receitas.json` |
| `habilidades.md` §2.6b | o bônus `desgaste` entra em H10 |
| `graduacao-companheiros.md` | os graus liberam as receitas e os espaços do cinto (2/2/3/4) |
| `fases.md` | conjunto por fase, material raro do reforço, perigos (gás, areia, neve, fogo), pontos de gancho (novo) |
| `adversarios.md` | estado «investigar» para o sino; visão de quem dorme (furtivo); Lento da Bomba de Gelo |
| `planos-missoes.md`, `roteiro.md` | as missões e os chefes que dão peças (§2.3); a costureira do esconderijo (proposta) |
| Arte e exportação | encaixes novos `slot_trajeBracoL/R`, `slot_trajeCanelaL/R`, `slot_gearHelm` e `slot_trajeCoxaL/R` no herói, e as variantes da §2.7 |
| Código | `sim/jornada/equipamento.gd`: `iniciarPecas`, `ganharPeca`, `equiparPeca`, `desequiparPeca`, `somaPecas`, `bonusPecas`, `conjuntosCompletos`, `converterLegado`, `custoReforco`, `reforcarPeca`, `podeTrocarPecas`, `ferramentaLiberada`, `espacosCinto`, `vaiNoCinto` |

**Já funciona sem mexer no `sim.gd`**
- Com `inv.pecas`, `mobilidade()` devolve proteção, firmeza e fôlego das peças, e a esquiva com bônus.
- `aplicarEquipamento` já copia isso para `p.mob`, e `enemyHitsPlayer` já usa `mob.protecao` e `mob.firmeza`.

**Falta ligar no `sim.gd`** (pedido à sessão principal; outro agente edita o arquivo):
1. Ligar as peças na jornada atrás de uma regra nova, para não quebrar a paridade da jornada com o JS: em `createWorld`, logo antes de `aplicarEquipamento(w)` (linha ~165), `if _rules(w, "pecas"): Equip.iniciarPecas(w.player.inv); Equip.converterLegado(w.player.inv)`, com `w.rules.pecas` ligado por opção (`opts.pecas`). Quando o herói pega `acolchoado`, `manto`, `couro` ou `placas` no mapa com a regra ligada, chamar `converterLegado` de novo.
2. Janela de aparo (linha ~1433):
   `if sincePress <= (TUNING.parryWindowToque if p.get("toque", false) else TUNING.parryWindow) + _bonus(p, "aparoJanela"):`
   com o auxiliar `func _bonus(p, k): var M = p.get("mob"); return 0.0 if M == null else float(M.get("bonus", {}).get(k, 0.0))`.
3. Postura máxima: em `aplicarEquipamento`, depois de `p.mob = ...`: `p.maxPosture = TUNING.player.posture * (1.0 + _bonus(p, "postura"))`.
4. Desgaste, veneno, frio, fogo, areia, água, furtivo e Essência entram quando esses sistemas forem portados, multiplicando como em A5.

## 6. Critérios de aceitação (Acceptance Criteria)

Os itens marcados [x] são verificados por `lamina-godot/tests/test_equipamento.gd`.

- [x] Sem `inv.pecas`, `mobilidade` não tem chaves novas e a carga da armadura é a do encaixe antigo (paridade com o JS).
- [x] Ligar as peças com a tabela do jogo mantém a carga inicial em 2,5 kg (igual às Roupas de Viagem).
- [x] Vestir uma peça que não possui é recusado; vestir outra da mesma parte troca a anterior; tirar de uma parte vazia devolve false.
- [x] Proteção e bônus somam e param nos tetos; firmeza e fôlego multiplicam e ficam nas faixas.
- [x] Com as 4 peças do conjunto vale o bônus de conjunto; tirar uma desfaz o conjunto e deixa só os bônus das peças.
- [x] Ō-yoroi completa: proteção 0,32, 14,6 kg vestidos, firmeza ≈ 0,70; esquiva, corrida e fôlego caem em relação ao início.
- [x] Traje do Andarilho completo: esquiva × 1,07 sobre a curva de carga.
- [x] No mundo, com a Ō-yoroi, um golpe de 20 tira 14 (32% a menos).
- [x] Reforço: custo × precoK; gasta materiais e moedas; o nível 2 pede o raro da fase; recusado não gasta nada; nível máximo recusa.
- [x] Placas antigas guardadas viram o Dō das Folhas Vermelhas e saem da bolsa; converter de novo não faz nada.
- [x] A Bomba de Fogo exige o grau Pena **e** a Nota do Artilheiro; o cinto tem 2 → 3 → 4 espaços; a corda não vai no cinto.
- [x] Os JSON do jogo são válidos: 6 conjuntos de 4 partes, ao menos um por fase 1–5, todo bônus com teto, legado aponta para peças que existem, todas as ferramentas pedidas existem.
- [ ] (`sim.gd`) Com as Folhas Vermelhas completas, apertar a defesa 0,18 s antes do golpe ainda é aparo perfeito; sem elas, não.
- [ ] (`sim.gd`) Com a Geada completa, a Foice do Vendaval em Pena soma 5,0 de Desgaste.
- [ ] (cena) Vestir o Kabuto de Ferro Salgado esconde o chapéu e mostra o elmo; tirar volta ao chapéu (captura em `production/qa/evidence/`).
- [ ] (cena) Durante a luta nenhuma peça, bônus ou item zerado mostra texto: só ícone, cor e som.
- [ ] (cena) A corda com gancho atravessa um vão de 9 m num ponto marcado em 1,2 s e gasta 15 de fôlego.
