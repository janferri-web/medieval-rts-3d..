---
status: draft
date: 2026-12-19
author: game-designer (Claude)
approved-by: pendente
system: inventario-criacao
data: lamina-godot/data/balanco/inventario.json, lamina-godot/data/balanco/receitas.json
---

# Inventário, materiais e criação — Lâmina: Jornada Samurai

## 1. Visão geral (Overview)

A bolsa já guarda armas e vestes, com carga, comparação e equipar (`coroas/LAMINA-JOGO.md`
§Jornada; `coroas/src/lamina/jornada/equipamento.js`). Este sistema acrescenta **materiais**
(caídos dos inimigos e colhidos no mapa), **receitas** e três famílias de itens criados:
- **flechas especiais** (gelo, explosiva e veneno), que são a munição das técnicas do arco;
- **bombas e arremessos** (fumaça, fogo, kunai, shuriken);
- **remédios** (cura, antídoto, tônico de fôlego).

A criação acontece no **santuário**. Os remédios também podem ser feitos no campo, fora de combate.
Não há forja nem armadilhas. No toque, um **cinto de uso rápido** de 4 espaços cabe num único botão.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 Bolsa: abas

| Aba | Conteúdo | O que muda |
|---|---|---|
| Armas | como hoje, mais o **Machado «Racha-Cedro»** no encaixe novo `machado` (`equipamento-folego.md`, seção Machado) | novo: encaixe do machado |
| Vestes | como hoje | — |
| Técnicas | pergaminhos lidos, ranks, pontos e os 3 espaços (`habilidades.md` §2.7) | novo: ranks e espaços |
| **Itens** | consumíveis criados e flechas especiais; montar o cinto | antes: só ervas e moedas |
| **Materiais** | materiais, quantidade e «onde achar» | aba nova |
| **Planos** | informações (intel), recrutas e missões, com o mapa de Hinokura (`planos-missoes.md` §2.6) | aba nova |
| Mapa | mapa da fase atual | — |

- **Planos:** as informações são itens `unica: true`, pesam 0, não se vendem e não aparecem na aba Itens.
  Ler uma carta não gasta nada. A aba abre em combate só para olhar, como as outras.
- **Machado:** `unica: true` (não se vende, não se larga). No encaixe `machado`, o peso conta inteiro
  na carga. Ao contrário da 2ª espada, troca em combate pelo anel de armas.

- **Peso:** materiais, consumíveis e flechas pesam 0. A carga (`BALANCO.capacidade 24`) continua
  sendo só de armas e vestes. No celular, controlar o peso de uns 30 tipos de coisa dá trabalho e não
  rende nenhuma escolha interessante. A escolha de peso fica na arma e na veste, onde já existe.
- **Moedas** continuam na aba Itens (máx. 9999). Pagam o Mascate (§2.6) e a redistribuição de
  pontos (`habilidades.md` §2.1).
- **Espada secundária (na cintura): só reserva** (decisão do usuário). Não há troca de espada no meio
  da luta. Para trocar, abrir a bolsa e empunhar a outra, só fora de combate (nenhum inimigo acordado
  a 25 m). Em combate, a bolsa abre só para olhar. O botão Arco/Espada continua alternando entre o
  arco (depois de obtido, `habilidades.md` §2.3) e a espada empunhada.

### 2.2 Materiais

| id | Material | Inimigo (chance × qtd) | Coleta no mapa (rende por nó) | Usado em |
|---|---|---|---|---|
| `bambu` | Varas de Bambu | — | touceiras de bambu (3) | todas as flechas |
| `penas` | Penas de Corvo | Arqueiro 60% × 2 | ninhos nos telhados e penhascos (2) | todas as flechas |
| `cogumelo` | Cogumelo-Sombra | Shinobi 30% × 1 | gruta, pântano, sombra dos cedros (2) | Flecha de Veneno |
| `cristal` | Cristal de Geada | — | Cachoeira Sagrada (F1, raro); grutas frias do pântano (F2); picos (F4) (2) | Flecha de Gelo |
| `polvora` | Pólvora Negra | Brutamontes 70% × 2; Ashigaru 20% × 1 | barris do acampamento e do forte (2) | Flecha Explosiva, Bomba de Fogo |
| `oleo` | Óleo de Lamparina | Bandido 20% × 1 | lanternas de pedra e lamparinas (1) | Bomba de Fogo |
| `trapos` | Trapos | Bandido 60% × 1; Lanceiro Bandido 50% × 1 | varais da aldeia (2) | explosiva, bombas |
| `cinzas` | Cinza de Carvão | — | fogueiras apagadas (3) | Bomba de Fumaça |
| `ferro` | Ferro Velho | Ashigaru 40% × 1; Samurai 60% × 2 | baús e armeiros (2) | Kunai, Shuriken |
| `erva` | Ervas Medicinais | — | moitas floridas (2); os itens `ervas` da Floresta dão 2 | remédios |
| `raiz` | Raiz Amarga | — | margem de rio e brejo (2) | Antídoto |
| `mel` | Mel Silvestre | — | colmeias nas árvores (1) | Tônico de Fôlego |

- **Mini-chefe:** 3 a 5 de um material raro da fase (`fases.md`). **Chefe de fase:** 6 do raro e 3 de pólvora.
- **Coleta:** chegar perto e tocar «Colher» (o mesmo botão `G` de pegar itens no chão). Leva 0,6 s,
  parado. O nó colhido volta depois do próximo descanso no santuário (os grupos vencidos, não: esses ficam vencidos).
- **Queda:** o material cai no chão onde o inimigo caiu, como as recompensas de hoje, e vem
  **sozinho** até o herói a até 3 m (como as almas). No celular, catar um por um irrita.
- **Pilha de cada material: 99.** O que passar disso se perde, com o aviso «Bolsa cheia: bambu».

### 2.3 Receitas

| Produto | Receita | Rende | Pilha | Onde | Como se aprende |
|---|---|---|---|---|---|
| Flecha de Veneno | 2 bambu + 1 penas + 1 cogumelo | 3 | 20 | santuário | com a técnica `arco.veneno` |
| Flecha de Gelo | 2 bambu + 1 penas + 1 cristal | 3 | 15 | santuário | com `arco.gelo`, ofício que a Suzu ensina na F2; **não usa Essência** e não depende do Caminho da Maré |
| Flecha Explosiva | 2 bambu + 1 penas + 1 pólvora + 1 trapos | 2 | 12 | santuário | com `arco.explosiva` |
| Bomba de Fumaça | 2 cinzas + 1 trapos | 2 | 5 | santuário | desde o início |
| Bomba de Fogo | 1 pólvora + 1 óleo + 1 trapos | 1 | 5 | santuário | «Nota do Artilheiro», Acampamento dos Mercenários (F1) |
| Kunai | 1 ferro | 2 | 12 | santuário | desde o início |
| Shuriken | 1 ferro | 4 | 20 | santuário | «Rolo do Shinobi», Bosque de Bambu (F1) |
| Remédio de Cura | 3 erva | 1 | 5 | santuário ou **campo** | desde o início |
| Antídoto | 2 raiz + 1 erva | 1 | 5 | santuário ou **campo** | desde o início |
| Tônico de Fôlego | 1 mel + 1 erva | 1 | 5 | santuário ou **campo** | desde o início |

**Onde se cria**
- **Santuário:** `G` no santuário abre o menu Descansar · **Criar** · Técnicas · Mapa do Mundo.
  - Lá se cria tudo, escolhendo ×1, ×5 ou «Máx.».
  - A criação é instantânea.
- **Campo:** bolsa → Itens → «Criar remédio».
  - Só as receitas com `campo: true`.
  - Só fora de combate: nenhum inimigo acordado a 25 m. É o mesmo teste da troca de técnicas.
- Não há forja nem armadilhas. Armas e vestes continuam vindo só das recompensas e do mapa.

### 2.4 Consumíveis: efeitos

| Item | Uso | Efeito |
|---|---|---|
| Remédio de Cura | bebe em 0,8 s, andando a 40% | cura 25% da vida (55 de 220) em 2 s; não gasta foco |
| Antídoto | 0,6 s | tira o Envenenado do herói e dá 30 s de imunidade ao veneno |
| Tônico de Fôlego | 0,6 s | por 20 s, o fôlego volta ×1,5 e a exaustão cai de 1,1 para 0,6 s |
| Kunai | arremesso de 0,3 s, **sem trocar de arma** | 24 m/s, 18 de dano / 10 de postura; ×1,7 na cabeça; interrompe o arqueiro mirando e o shinobi lançando |
| Shuriken | 0,35 s, 3 em leque de 20° | 30 m/s, 7 / 4 cada; interrompe; boa contra o Shinobi que reaparece |
| Bomba de Fumaça | 0,4 s; alvo a até 8 m, ou aos pés sem alvo | nuvem de 4 m por 6 s. Quem está dentro, ou olha através dela, perde o herói e volta a procurar. O golpe pelas costas em quem perdeu o alvo é **assassinato**. No chefe, só 2 s de confusão |
| Bomba de Fogo | 0,45 s; arco de até 10 m | estouro de 3 m: 24 / 30, **Queimado** 4 s e chão em chamas por 3 s (6 de dano/s). Em quem está congelado, só o ×1,3; não quebra o gelo (`habilidades.md` §2.5) |

- **Mira dos arremessos:** o alvo travado (R1). Sem alvo, o inimigo mais perto num cone de 40° à
  frente, a até 15 m (`pickTarget` com `maxD 15`). Sem ninguém, reto para a frente.
- **Kunai que erra** fica cravada no chão e pode ser recolhida (`G`) por 20 s.
- **Envenenado no herói** é novo. Vem da kunai do Shinobi do Pântano e do gás do brejo (`fases.md`):
  3 de dano/s por 6 s, e o fôlego não volta.

### 2.5 Cinto de uso rápido

| Regra | Valor |
|---|---|
| Espaços | 4 no máximo: **2** no começo, o 3º e o 4º liberados pelos postos de graduação (`graduacao-companheiros.md`). Os que faltam aparecem como pontinhos apagados |
| O que vai no cinto | remédios, bombas e arremessos. As flechas não: elas ficam no seletor de flecha |
| Montar | bolsa → Itens: tocar o item e depois o espaço, ou arrastar |
| Usar (toque) | botão **Cinto** (64 dp), à esquerda, acima do botão Cura; mostra o ícone e a quantidade |
| Trocar o espaço | deslizar o dedo para o lado sobre o botão; 4 pontinhos mostram o ativo |
| Ver os 4 | segurar 0,35 s abre um anel com os 4; arrastar até um e soltar escolhe (o jogo **não** pausa) |
| Controle | direcional ↑ = usar; ← / → = espaço anterior / seguinte (a Cura fica só no R2 tocado) |
| Teclado | 4 = usar; 5 = próximo espaço |
| Espera entre usos | 0,6 s; entre dois remédios, 1,5 s |
| Espaço vazio ou item zerado | ícone cinza com «0»; tocar avisa «Sem kunai» e não faz nada |

**Seletor de flecha** (com o arco na mão):
- O botão ○ mostra a flecha especial ativa e a quantidade.
- Uma aba pequena (28 dp) ao lado de ○ troca o tipo: veneno → gelo → explosiva. Os tipos ainda não
  aprendidos são pulados.
- No controle é L2; no teclado, V (`habilidades.md` §2.3).

### 2.6 Mascate (mercador) e moedas

O **Mascate** é um vendedor ambulante de chapéu de palha que fica ao lado de alguns santuários
(`fases.md` §2.2: 3 por fase, na entrada, no meio e antes do chefe). Tocar nele abre Comprar / Vender,
só fora de combate.

**De onde vêm as moedas**

| Fonte | Moedas (Fase 1) |
|---|---|
| Bandido, Lanceiro Bandido, Arqueiro | 3–6 |
| Ashigaru | 4–8 |
| Shinobi | 5–10 |
| Samurai | 8–14 |
| Brutamontes | 10–18 |
| Mini-chefe | 60–100 |
| Chefe de fase | 200 |
| Pilhas no mapa (na Floresta, `moedas1` 40 e `moedas2` 60) | fixo |
| Vender ao Mascate | ver «Vender» abaixo |

- As moedas caem junto com os materiais e vêm sozinhas até o herói (ímã de 3 m).
- Nas fases seguintes, × `fase.moedasK` (`fases.md` P3).

**Comprar** (preços da Fase 1; nas outras fases, × `fase.precoK`)

| Item | Preço | Estoque por descanso | Custo para criar |
|---|---|---|---|
| Bambu, Trapos, Cinzas | 2 | 20 | — |
| Penas, Erva, Óleo | 4 | 15 | — |
| Ferro, Raiz | 6 | 10 | — |
| Mel | 8 | 5 | — |
| Pólvora | 10 | 5 | — |
| Cogumelo / Cristal (o raro da fase) | 12 / 15 | 3 | o raro continua vindo mais da coleta |
| Flecha de Veneno | 15 | 6 | ~6,7 por flecha |
| Flecha de Gelo | 18 | 6 | ~7,7 |
| Flecha Explosiva | 25 | 4 | ~9 |
| Remédio de Cura | 30 | 3 | 12 |
| Antídoto / Tônico de Fôlego | 24 | 3 | 16 / 12 |
| Kunai / Shuriken | 6 / 3 | 12 / 20 | 3 / 1,5 |
| Bomba de Fumaça / Bomba de Fogo | 15 / 30 | 3 / 2 | 5 / 16 |

- O Mascate só vende flechas cujas técnicas já foram aprendidas, e itens cujas receitas o herói já
  conhece. Pergaminhos, armas, vestes e o arco não se compram.
- Nome do Mascate na história: **Gonbei** (`design/narrative/roteiro.md` §3.5), o «nome de quem não
  tem nome». Ele leva as cartas de Ume (`planos-missoes.md`).
- **Boatos** (depois da Carta de Ume nº 1): opção nova no menu do Mascate. Cada boato marca uma missão
  secundária da fase no mapa (`planos-missoes.md` §2.3). Não custa moedas.
- O estoque volta a cada descanso no santuário.

**Vender**
- Materiais, consumíveis e flechas: 40% do preço de compra, arredondado para baixo, no mínimo 1.
- Armas e vestes: 50% do `valor` (`armas.gd`, `equipamentos.js`).
- **Não se vende:**
  - o que está equipado (1ª, 2ª ou veste);
  - as recompensas marcadas `unica: true` (Lâmina do Silêncio, Arco do Grou);
  - pergaminhos.
- Vender a última unidade ou um item raro pede confirmação.

## 3. Fórmulas (Formulas)

**I1. Queda de material de um inimigo:** `qtd = qtdBase` se `rng() < chance`, senão 0.
O sorteio usa o gerador da simulação (`w.rng`). Com a mesma semente, dá sempre o mesmo resultado.

**I2. Oferta de um material numa passada pela fase:**
`oferta = Σ(nós × rendeNó) + Σ(inimigos do tipo × chance × qtd) + recompensas fixas`.

**I3. Demanda de flechas especiais por fase:** `demanda ≈ grupos × 1 + chefes × 4`.
- Fase 1: 8 grupos e 5 chefes (4 mini-chefes + General) dão ≈ 8 + 20 = **28 flechas**.
- **Oferta de Flecha de Veneno na Fase 1:** quem limita é o cogumelo.
  - 4 nós × 2 + 3 Shinobi × 0,3 ≈ 9 cogumelos, ou seja, **27 flechas**.
  - O pergaminho dá mais 5.
- As penas não limitam: 5 Arqueiros × 0,6 × 2 = 6, mais 4 ninhos × 2 = 8. São 14 penas, ou 42 flechas.
- Conclusão:
  - Numa passada, a munição basta para quem a usa **nos momentos certos**, não para atirar à toa.
  - Quem gasta mais pode descansar e colher de novo: os nós voltam a cada descanso.

**I4. Remédios na Fase 1:** ervas = 4 itens × 2 + 8 moitas × 2 = 24, ou seja, **8 remédios** (a pilha é 5).
- Um remédio cura 55; a Cura de foco cura 70. O remédio vale ~0,8 Cura e não gasta foco.
- Com a pilha em 5, o máximo no bolso é 275 de vida, 1,25 vez a vida inteira. Isso dá segurança sem
  deixar o herói imortal contra um chefe.

**I5. Kunai × flecha rápida:**
- A kunai dá 18 de dano em 0,3 s, sem trocar de arma.
- O tiro rápido dá 8 e exige a troca (0,34 s) mais a soltura (0,34 s).
- A kunai serve para **interromper sem largar a espada**. A pilha de 12 limita o abuso.
- Dano por ferro: 2 × 18 = 36.

**I6. Moedas por fase e onde se gastam.**
- **Renda da Fase 1** (primeira passada): ≈ **800**, fora o que se vende (uma arma comum rende 50% de ~60 a 120).
  - inimigos comuns: 26 × ~5,5 + 1 Brutamontes × 14 + 2 Samurais × 11 ≈ 180;
  - mini-chefes: 4 × 80 = 320;
  - General: 200;
  - pilhas no mapa: 100.
- **Vontade de gastar:**
  - por descanso: 6 flechas de veneno (90) + 3 remédios (90) = 180;
  - em ~6 descansos: 1080;
  - mais a redistribuição de pontos (100).
- **A renda (~800) fica abaixo da vontade (~1180).** O jogador escolhe entre comprar pronto e colher
  para criar. Criar sai 2 a 3 vezes mais barato, então a coleta continua valendo, e o Mascate resolve o
  aperto antes de um chefe.
- **A venda não vira fonte de moedas:**
  - comprar e vender de volta perde 60%;
  - os materiais colhidos valem pouco (bambu: 40% de 2 = 0,8, que vira o mínimo, 1);
  - 99 bambus rendem 99 moedas, menos que um mini-chefe.
- **Nas outras fases:** `moedasK` segue o `xpK` (1,0 → 3,2), e `precoK` sobe mais devagar
  (1,0 / 1,3 / 1,7 / 2,2 / 2,8). Assim o herói fica um pouco mais folgado no fim, quando precisa de
  mais tipos de flecha.

**Ajustes (Tuning)**

| Chave | Padrão | Faixa segura | Afeta |
|---|---|---|---|
| `materiais.*.pilha` | 99 | 50–999 | atrito da bolsa |
| `quedas.<inimigo>[].chance` | tabela §2.2 | 0,1–1,0 | ritmo da munição |
| `receitas.*.rende` | tabela §2.3 | 1–5 | custo de cada flecha |
| `consumiveis.*.pilha` | 5–20 | 3–30 | poder levado para o chefe |
| `consumiveis.remedioCura.cura` | 0,25 | 0,15–0,35 | peso do remédio contra a Cura de foco |
| `cinto.espacos` | 4 | 3–6 | escolhas no meio da luta |
| `cinto.espera` / `esperaRemedio` | 0,6 / 1,5 s | 0,3–1 / 1–3 s | repetição de itens |
| `coleta.tempo` | 0,6 s | 0,3–1,2 s | ritmo da exploração |
| `campo.raioCombate` | 25 m | 15–40 m | onde dá para criar remédio |
| `mercador.venda` / `vendaEquip` | 0,4 / 0,5 | 0,2–0,6 / 0,3–0,7 | quanto rende vender o excedente |
| `mercador.itens.*.preco` / `.estoque` | tabela §2.6 | ±30% / 1–20 | comprar pronto × criar |
| `moedas.<inimigo>` | tabela §2.6 | ±50% | renda por luta |

### 3.1 Esquema de `lamina-godot/data/balanco/inventario.json`

```json
{
  "versao": 1,
  "pesoZero": ["material", "consumivel", "flecha"],
  "moedasMax": 9999,
  "coleta": { "tempo": 0.6, "renasceNoDescanso": true, "ima": 3.0 },
  "materiais": {
    "bambu": { "nome": "Varas de Bambu", "pilha": 99, "icone": "bambu", "onde": "touceiras de bambu" }
  },
  "quedas": {
    "arqueiro": [ { "mat": "penas", "chance": 0.6, "qtd": 2 } ],
    "mini": { "raroDaFase": [3, 5] },
    "chefe": { "raroDaFase": 6, "extra": [ { "mat": "polvora", "qtd": 3 } ] }
  },
  "consumiveis": {
    "remedioCura": { "nome": "Remédio de Cura", "tipo": "remedio", "pilha": 5, "uso": 0.8, "anda": 0.4,
                     "cura": 0.25, "duracao": 2.0, "cancelaAntes": 0.4 },
    "kunai": { "nome": "Kunai", "tipo": "arremesso", "pilha": 12, "uso": 0.3, "vel": 24, "dano": 18,
               "postura": 10, "interrompe": true, "recolhe": 20 },
    "bombaFogo": { "nome": "Bomba de Fogo", "tipo": "bomba", "pilha": 5, "uso": 0.45, "alcance": 10, "r": 3.0,
                   "dano": 24, "postura": 30, "status": [ { "id": "queimado", "t": 4 } ],
                   "chao": { "t": 3, "dps": 6 }, "elemento": "brasa" }
  },
  "flechas": {
    "veneno": { "pilha": 20, "tecnica": "arco.veneno", "aoAprender": 5 },
    "gelo": { "pilha": 15, "tecnica": "arco.gelo", "aoAprender": 5 },
    "explosiva": { "pilha": 12, "tecnica": "arco.explosiva", "aoAprender": 5 }
  },
  "cinto": { "espacos": 4, "espera": 0.6, "esperaRemedio": 1.5, "seguraAnel": 0.35,
             "aceita": ["remedio", "bomba", "arremesso"] },
  "campo": { "raioCombate": 25 },
  "envenenadoHeroi": { "dps": 3, "t": 6, "semFolego": true },
  "moedas": { "bandido": [3, 6], "arqueiro": [3, 6], "ashigaru": [4, 8], "shinobi": [5, 10],
              "samurai": [8, 14], "brutamontes": [10, 18], "mini": [60, 100], "chefe": 200 },
  "mercador": {
    "nome": "Mascate", "venda": 0.4, "vendaEquip": 0.5, "vendaMin": 1, "estoqueVoltaNoDescanso": true,
    "naoVende": ["equipado", "unica", "pergaminho"],
    "itens": {
      "bambu": { "preco": 2, "estoque": 20 },
      "raroDaFase": { "preco": [12, 15], "estoque": 3 },
      "flecha.gelo": { "preco": 18, "estoque": 6, "requer": { "tecnica": "arco.gelo" } },
      "remedioCura": { "preco": 30, "estoque": 3 }
    }
  }
}
```

### 3.2 Esquema de `lamina-godot/data/balanco/receitas.json`

```json
{
  "versao": 1,
  "receitas": {
    "flechaGelo": { "produto": "flecha.gelo", "rende": 3,
                    "ingredientes": { "bambu": 2, "penas": 1, "cristal": 1 },
                    "onde": ["santuario"], "aprende": { "tecnica": "arco.gelo" } },
    "remedioCura": { "produto": "remedioCura", "rende": 1, "ingredientes": { "erva": 3 },
                     "onde": ["santuario", "campo"], "aprende": { "inicial": true } },
    "bombaFogo": { "produto": "bombaFogo", "rende": 1,
                   "ingredientes": { "polvora": 1, "oleo": 1, "trapos": 1 },
                   "onde": ["santuario"], "aprende": { "item": "notaArtilheiro" } }
  },
  "quantidades": [1, 5, "max"]
}
```

## 4. Casos-limite (Edge Cases)

- **Criar acima da pilha:** «Máx.» cria só até encher a pilha. Com a pilha cheia, o botão fica cinza
  («Pilha cheia»). Nenhum material é gasto à toa.
- **Material insuficiente:** a receita aparece com o que falta em vermelho e com «onde achar».
- **Criar no campo com um inimigo acordado a 25 m:** o botão some e aparece «Inimigos por perto».
- **Usar o cinto durante um golpe ou esquiva:** os arremessos entram no buffer e saem na janela de
  cancelamento (`cancel`) do golpe. Os remédios não entram no buffer: só saem com o herói parado ou andando.
- **Atingido bebendo o remédio:** antes de 0,4 s, o gole é cancelado e o item **não** se gasta.
  Depois disso, a cura já começou e continua.
- **Remédio com a vida cheia:** recusado («Vida cheia»), sem gasto.
- **Cura (foco) e ervas:** hoje a Cura gasta 1 erva quando falta foco (`combate.md` §2.10).
  - Na jornada com `w.rules.criacao`, a Cura gasta **só foco**, e as ervas viram material.
  - Fora da jornada, tudo fica como no JS, por causa da paridade.
- **Item do cinto zerado:** o espaço continua apontando para o tipo e se acende quando o item volta.
- **Bomba de Fumaça em chefe:** só 2 s de confusão. Na fase 2, o Espadachim da Névoa e o General
  ignoram a fumaça. Chefe nunca é assassinado.
- **Kunai em quem defende:** a guarda de frente segura, como nas flechas leves. O escudo do Soldado também.
- **Bomba de Fogo perto do herói:** o fogo do próprio herói não o fere, nem as chamas no chão.
- **Flecha especial sem a técnica:** se o herói ganhou a munição antes (como recompensa), ela fica
  guardada, e o seletor a esconde até a técnica ser aprendida.
- **Morte:** nada da bolsa se perde. O que foi gasto continua gasto.
- **Bolsa antiga** (ervas como consumível): ao carregar, `ervas` vira o material `erva` na mesma quantidade.
- **Comprar sem espaço:** a compra para quando a pilha enche, e o Mascate só cobra o que entregou.
- **Comprar sem moedas:** o item aparece em cinza, com o preço em vermelho.
- **Vender a espada da cintura:** primeiro é preciso tirá-la da cintura; depois ela pode ser vendida.
- **Moedas acima de 9999:** o excedente se perde, com o aviso «Bolsa de moedas cheia».
- **Trocar de espada em combate:** a bolsa abre, mas «Empunhar» fica cinza com «Inimigos por perto».
  Não existe troca rápida de espada.

## 5. Dependências (Dependencies)

| Sistema | Relação |
|---|---|
| `habilidades.md` | as receitas de flecha nascem com as técnicas `arco.*`; aba Técnicas; o estado Queimado da Bomba de Fogo |
| `arco.md` | munição de veneno, gelo e explosiva (substitui `blastAmmo` na jornada); `noAmmo` |
| `combate.md` | Cura só com foco na jornada; buffer e janela de cancelamento dos arremessos |
| `equipamento-folego.md` | bolsa e carga (materiais pesam 0); o Tônico mexe em `FOLEGO.regen` e `exausto` |
| `adversarios.md` | quedas por tipo; reação à fumaça (perder o alvo); Shinobi do Pântano com veneno |
| `fases.md` | nós de coleta, material raro de cada fase, volta no descanso, menu do santuário |
| `planos-missoes.md` | aba Planos; Boatos do Mascate; missões que pedem Antídoto ou Bomba de Fogo |
| `graduacao-companheiros.md` | espaços do cinto e níveis de receita liberados pelos postos |
| Código | `inv` ganha `materiais{}`, `consumiveis{}`, `flechas{}` e `cinto[4]`; eventos `coletou`, `criou`, `usou` |

Pede-se que `arco.md` e `equipamento-folego.md` citem este documento nas suas dependências.

## 6. Critérios de aceitação (Acceptance Criteria)

- [ ] Com a semente de teste fixa, matar um Arqueiro dá sempre a mesma queda de penas.
- [ ] No santuário, 2 bambu + 1 penas + 1 cristal criam 3 Flechas de Gelo, só se `arco.gelo` foi aprendida.
- [ ] Com 7 erva e 4 Remédios no bolso, «Máx.» cria só 1 (pilha 5) e gasta 3 erva.
- [ ] Criar remédio no campo é recusado com um inimigo acordado a 20 m e aceito sem ninguém a 25 m.
- [ ] O Remédio de Cura cura 55 em 2 s sem gastar foco. Atingido aos 0,3 s, o remédio não se gasta.
- [ ] A Kunai sai com a espada na mão em 0,3 s e interrompe um Arqueiro mirando.
- [ ] Bomba de Fumaça: um Bandido dentro da nuvem perde o herói, e o golpe pelas costas nele é assassinato.
- [ ] A Bomba de Fogo aplica Queimado 4 s (16 de dano ao todo) em quem estiver a até 3 m.
- [ ] O cinto troca de espaço ao deslizar e abre o anel ao segurar 0,35 s, sem pausar a simulação.
- [ ] Os materiais não mudam a carga mostrada na bolsa.
- [ ] O Mascate vende 6 Flechas de Gelo por descanso, só com `arco.gelo` aprendida. A 7ª aparece como «Esgotado» até o próximo descanso.
- [ ] Vender 5 Remédios de Cura (preço 30) rende 5 × 12 = 60 moedas. A Lâmina do Silêncio não aparece na lista de venda.
- [ ] Com um inimigo acordado a 20 m, empunhar a espada da cintura pela bolsa é recusado.
- [ ] Toque: o botão Cinto, o seletor de flecha e a Cura aparecem sem cobrir o direcional (captura em `production/qa/evidence/`).
- [ ] A bolsa tem a aba Planos; o Racha-Cedro aparece na aba Armas no encaixe `machado` e não aparece na lista de venda.
- [ ] Depois da Carta de Ume nº 1, o menu do Mascate Gonbei tem «Boatos».
