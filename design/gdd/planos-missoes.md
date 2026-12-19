---
status: draft
date: 2026-12-19
author: game-designer (Claude)
approved-by: pendente
system: planos-missoes
data: lamina-godot/data/balanco/planos.json
fontes: design/narrative/roteiro.md §4.3, §4.6, §8.1, §9.3 (linhas 2, 3 e 5)
---

# Planos: informações, recrutas e missões — Lâmina: Jornada Samurai

## 1. Visão geral (Overview)

Ao longo das fases 1 a 4, Haruki prepara a invasão de Hinokura (Fase 5). O sistema **Planos** guarda
três coisas:
- **informações** (intel): itens únicos achados no mapa, deixados por chefes ou trazidos por cartas;
- **recrutas**: os guerreiros que passam a seguir Haruki e ficam no **esconderijo** (o Dojo das Folhas
  Vermelhas, depois da F1);
- **missões secundárias**: achar os mensageiros de Ume e libertar prisioneiros, apontadas pelos boatos do
  Mascate Gonbei.

Tudo aparece numa aba nova da bolsa, **Planos** (`inventario-criacao.md` §2.1). As **informações
principais** vêm da história e montam as 7 etapas da invasão: sem elas, a Fase 5 não abre. As
**opcionais** e os **voluntários** das missões mudam a invasão: tiram grupos de inimigos, abrem atalhos e
põem mais aliados no levante. Quem preparou melhor chega ao Salão das Duas Asas com menos lutas e mais
gente ao lado. Ninguém fica preso por não ter feito as opcionais.

Os recrutas que lutam **junto** com Haruki durante as fases (o time) são de
`graduacao-companheiros.md`. Este documento cuida dos aliados da invasão e dos papéis de roteiro.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 Informações por fase

As principais vêm de `roteiro.md` §4.6. Todas são `unica: true`, pesam 0, não se vendem e não se
perdem na morte.

| id | Informação | Fase | Tipo | Como se consegue | Efeito na invasão (F5) |
|---|---|---|---|---|---|
| `in.listaImposto` | Lista do Imposto | 1 | principal | caixa do Acampamento, depois do Comandante Kurogane (desvio) | etapa 3: os trabalhadores acreditam e se levantam |
| `in.cartaUme1` | Carta de Ume nº 1 | 1 | principal | Mascate, depois do General | Ume vira informante; liberta os **Boatos** do Mascate (§2.3) |
| `in.livroBarcacas` | Livro das Barcaças | 2 | principal | Capitão Vermelho | etapa 5: Kurogane chama 1 grupo de reforço, não 2 (P4) |
| `in.mapaCanais` | Mapa dos Canais | 2 | principal | o Espadachim liberto (cena de fim da F2) | etapa 2: a rota pelos canais existe |
| `in.gravuraPacto` | Gravura do Pacto | 3 | principal | santuário enterrado (com o Caminho da Brasa) | etapa 6: história (por que Sōta está vivo) |
| `in.rotaNavios` | Rota dos Navios | 3 | principal | Comandante Akagane | etapa 1: história (o prazo da lua nova) |
| `in.rodizioGuarda` | Rodízio da Guarda | 4 | principal | Masato, ao ser poupado | etapa 2: as rondas aparecem no mapa; etapa 5: o portão interno tem 2 guardas, não 5 |
| `in.sinalSino` | Sinal do Sino | 4 | principal | os presos libertos | etapa 3: o sino velho dos Shirahane pode ser tocado |
| `in.cartaTadamasa` | Carta de Tadamasa | 4 | principal | o corvo caído, na cena da morte de Rokan | etapa 1: desmascara Tadamasa |
| `in.cartaUme2` | Carta de Ume nº 2 | 2 | opcional | missão «A Carroça Afundada» | etapa 2: tira 1 grupo da infiltração |
| `in.cartaUme3` | Carta de Ume nº 3 | 3 | opcional | missão «O Mensageiro dos Naufrágios» | etapa 3: abre o portão da forja, atalho para o pátio do clã (pula 1 grupo) |
| `in.cartaUme4` | Carta de Ume nº 4 | 4 | opcional | missão «O Mensageiro da Neve» | etapa 5: tira 1 grupo do pátio do portão |
| `in.decretoSota` | Decreto com o selo de Sōta | 4 | opcional | missão «O Decreto do Herdeiro» | etapa 5 → 6: abre a passagem dos escribas até a cela (pula 1 grupo) |

- **Ler:** tocar a informação abre a carta ou o documento (texto de `roteiro.md`, até 6 linhas, com
  rolagem). A primeira leitura grava `planos.<id>.lida`. Ler não é obrigatório para o efeito.
- **Principais e a F5.** O nó de Hinokura no Mapa do Mundo só abre com o chefe da F4 vencido **e** as 9
  principais na bolsa. Sem alguma delas, o nó mostra «Faltam planos» e a lista do que falta, com o
  lugar. Isso só pesa para as que vêm de mini-chefes de desvio (Kurogane, Capitão Vermelho, Akagane): o
  jogador pode adiá-los, mas precisa deles antes da invasão.
- **Efeitos:** cada informação tem uma lista de efeitos de dados (§3.1). Os de **história** só mudam
  falas e cenas. Os de **jogo** mudam a região da F5 quando a invasão começa (§2.7).

### 2.2 Recrutas por fase

| id | Recruta | Entra no esconderijo | Na F1–F4 | Parceiro de treino (depois da morte de Rokan) | Na invasão |
|---|---|---|---|---|---|
| `rc.suzu` | Suzu, batedora e arqueira | fim da F1 (vence o General e o liberta) | ensina o arco (F1, F2, F4) | sim (arco e espada rombuda) | etapa 5: **limpa a muralha** (os arqueiros da muralha caem, 1 a cada 4 s) |
| `rc.iwao` | Iwao, lenhador e mestre do machado | fim da F2 (salva os trabalhadores do pântano) | dá o **Racha-Cedro** e ensina o machado (F2) | sim (machado rombudo) | etapa 3: **aliado** no levante; quebra 2 barricadas da vila e abre 2 atalhos |
| `rc.genta` | Genta, velho artilheiro | fim da F3 (vence o Guardião e devolve as notas) | — | não (artilheiro) | etapa 5: arma a carga na barricada do portão; Haruki o protege por 15 s |
| `rc.masato` | Masato Kuroha, guarda honesto | F4 (poupado no mosteiro) | dá o Rodízio da Guarda | sim (lança rombuda) | etapa 5: abre o portão interno quando Kurogane chega a 50% |
| `rc.presos` | presos libertos (grupo) | fim da F4 | dão o Sinal do Sino | sim, como «voluntários» | etapa 3: **aliados** no levante (base 4) |
| `rc.voluntarios` | voluntários das missões | ao concluir a missão | — | sim | etapa 3: somam-se aos aliados (§3, P1) |

- **No esconderijo,** cada recruta fica num ponto fixo do dojo e tem 1 fala nova por fase (tocar de
  novo). Os voluntários aparecem como figurantes, até 6.
- **Recruta não morre.** Na invasão, um recruta ou aliado com a vida a zero fica **caído** (§2.5).
  Nas cenas, todos estão vivos.

### 2.3 Missões secundárias por fase

As missões são opcionais e ficam nos desvios. A partir da Carta de Ume nº 1, o Mascate tem a opção
**Boatos**: cada boato marca uma missão da fase atual no mapa da fase (ícone de pena). A missão da F1
se acha explorando, e o Mascate da Aldeia conta o boato dela.

| id | Missão | Fase | Tipo | O que fazer | Recompensa |
|---|---|---|---|---|---|
| `ms.lenhadores` | Os Lenhadores do Acampamento | 1 | prisioneiros | vencer o grupo do Acampamento e abrir 3 gaiolas (G, 1 s cada) | +2 voluntários |
| `ms.carroca` | A Carroça Afundada | 2 | mensageiro | achar o mensageiro de Ume numa palafita cercada de gás do brejo e entregar 1 Antídoto | Carta de Ume nº 2 |
| `ms.barcaca` | A Barcaça Esquecida | 2 | prisioneiros | quebrar a paliçada com o machado e vencer os guardas da barcaça | +2 voluntários |
| `ms.naufragio` | O Mensageiro dos Naufrágios | 3 | mensageiro | vencer os Saqueadores das Dunas num navio encalhado | Carta de Ume nº 3 |
| `ms.remadores` | Os Remadores Acorrentados | 3 | prisioneiros | quebrar as 3 correntes (golpe pesado do machado ou Bomba de Fogo) num navio de mercenários | +2 voluntários |
| `ms.neve` | O Mensageiro da Neve | 4 | mensageiro | achar o mensageiro perdido nas pontes de corda, na área do Monge da Avalanche | Carta de Ume nº 4 |
| `ms.decreto` | O Decreto do Herdeiro | 4 | documento | entrar no escritório do mosteiro, guardado por Arqueiros da Neve | Decreto com o selo de Sōta |

- **Sem falha.** Mensageiros e prisioneiros não morrem e não fogem. A missão espera o jogador.
- **Sem escolta.** Ninguém segue Haruki pelo mapa: concluir a missão manda o mensageiro ou os
  prisioneiros para o esconderijo (tela de tinta de 1 s). Escolta no toque é frustrante e cara de IA.
- **Uma vez só.** Rejogar a fase não repete a missão nem a recompensa.

### 2.4 O esconderijo (hub)

O esconderijo é o **Dojo das Folhas Vermelhas** depois da vitória sobre o General (fim da F1). O
lugar está descrito em `fases.md` §2.4. Para este sistema, ele tem:
- a **Mesa dos Planos**: abre a aba Planos no mapa grande de Hinokura (§2.6);
- os recrutas e voluntários (§2.2);
- o círculo de treino, onde os recrutas são parceiros depois da morte de Rokan (`habilidades.md` §2.9);
- na F5 liberada, a opção **«Reunir o conselho»**, que começa a invasão (§2.7).

### 2.5 Aliados na invasão

Os aliados lutam na etapa 3 (levante); alguns recrutas agem por roteiro nas etapas 5 e 6. Usam os
mesmos atores aliados da sim que o time de `graduacao-companheiros.md`, com um cérebro mais simples.

| Regra | Valor |
|---|---|
| Cérebro | `brain: "aliado"`: escolhe o inimigo acordado mais perto de Haruki, a até 15 m; sem inimigo, segue Haruki a 3–6 m |
| Corpo | trabalhadores e presos: arquétipo `bandido` com traje Shirahane (foices e martelos); Iwao: arquétipo `brutamontes` com o modelo do Racha-Cedro |
| Força | vida × 1,5 e dano × 0,5 do arquétipo (P3). O aliado ajuda, mas não vence o grupo sozinho |
| Ativos | no máximo 4 aliados do levante ao mesmo tempo; com o time de Haruki em campo, 4 − tamanho do time (teto de atores no celular) |
| Caído | com a vida a zero, ajoelha e sai da luta (não morre). Se houver reserva, outro entra em 3 s, vindo da rua mais perto |
| Fogo amigo | nenhum: golpes, flechas, técnicas e bombas de Haruki atravessam os aliados (`combate.md`, seção nova) |
| Alvo dos inimigos | um inimigo escolhe o aliado em vez de Haruki se o aliado está mais perto e o sorteio passa (P3) |
| Assassinato | aliados não fazem assassinatos e não acordam grupos dormentes (na etapa 2, Haruki vai sozinho) |
| Fim da etapa | os aliados caídos se levantam; todos ficam na vila como figurantes |

### 2.6 A aba Planos na bolsa

```
 ┌ Planos ──────────────────────────────────────────────────────────────────┐
 │ [Informações] [Recrutas] [Missões]                                       │
 │ ┌ lista ───────────────┐  ┌ Hinokura (mapa em tinta) ───────────────────┐ │
 │ │ ✓ Lista do Imposto   │  │  canais ─ ─ ▸ armazéns    ✕ grupo riscado    │ │
 │ │ ✓ Mapa dos Canais    │  │  sino ◉        pátio  ⇢ atalho               │ │
 │ │ ? ??? (F3)           │  │  portão ▣ (2 guardas)   salão ▲              │ │
 │ │ ○ Carta nº 2  (opc.) │  │                                             │ │
 │ └──────────────────────┘  └─────────────────────────────────────────────┘ │
 └──────────────────────────────────────────────────────────────────────────┘
```

- **Informações:** lista à esquerda, com principais em cima e opcionais embaixo. ✓ = na bolsa;
  ? «???» = ainda não achada, com a fase; ○ = opcional não achada (só aparece depois que o boato foi
  ouvido). Tocar mostra a carta (§2.1) e acende no mapa o lugar que ela muda.
- **Mapa de Hinokura:** em tinta, com as 7 etapas numeradas. Cada efeito vira um ícone: rota (traço),
  grupo removido (✕), atalho (seta tracejada), guarda reduzida (número). As partes sem informação ficam
  em névoa.
- **Recrutas:** retratos, com a fase em que entram e o papel na invasão. Os que faltam aparecem como
  silhueta. Mostra «Aliados no levante: N» (P1).
- **Missões:** ativas (com a fase e «onde»), concluídas e a recompensa. Tocar numa missão ativa da fase
  atual marca o lugar no mapa da fase.
- **Toque:** linhas de 56 dp; a aba abre em qualquer lugar e, em combate, só para olhar, como o resto da
  bolsa.
- **Aviso no campo:** pegar uma informação mostra só o ícone de pergaminho no canto superior por 2 s,
  fora da área do combate, e vibra 20 ms. Sem texto por cima da luta.

### 2.7 Como os Planos mudam a invasão

1. **Conselho de guerra** (etapa 1, `roteiro.md` §8.1). No esconderijo, «Reunir o conselho» mostra o
   resumo: informações, aliados e o que ainda falta de opcional. Aviso: «A invasão é esta noite. O que
   ficou para trás fica para depois.» Confirmar começa a cena.
2. **Foto dos Planos.** Ao confirmar, o jogo grava `planos.foto`: a lista das informações e o número de
   aliados. A região da F5 se monta a partir dela: grupos removidos não nascem, atalhos ficam abertos,
   o número de reforços e de guardas é ajustado.
3. **Compromisso.** Do conselho até a vitória sobre Haizumi, o Mapa do Mundo só mostra Hinokura. Os
   santuários da F5 funcionam (descanso, criar, Viajar dentro da F5). As missões opcionais que faltaram
   ficam fechadas até os créditos.
4. **Depois dos créditos,** todas as fases voltam ao Mapa do Mundo. As missões que faltaram podem ser
   feitas (dão XP e itens; as informações vão para a bolsa como lembrança). Rejogar a F5 usa a foto nova.

| Etapa (`fases.md` §2.7) | Informações que a montam | Opcionais que a mudam | Recrutas |
|---|---|---|---|
| 1. Conselho de guerra | Carta de Tadamasa, Rota dos Navios | — | todos presentes na cena |
| 2. Infiltração | Mapa dos Canais, Rodízio da Guarda | Carta nº 2 (−1 grupo) | — (Haruki sozinho) |
| 3. Levante | Sinal do Sino, Lista do Imposto | Carta nº 3 (atalho da forja) | Iwao + presos + voluntários (aliados) |
| 4. Tadamasa | — | — | — (duelo) |
| 5. Portão | Livro das Barcaças, Rodízio da Guarda | Carta nº 4 (−1 grupo), Decreto (atalho da cela) | Suzu, Genta, Masato (roteiro) |
| 6. O irmão | Gravura do Pacto | — | — (duelo) |
| 7. Haizumi | — | — | — (duelo) |

## 3. Fórmulas (Formulas)

**P1. Aliados no levante**
`total = presosBase + Σ voluntários`; `ativos = min(total, aliadosAtivosMax − timeEmCampo)`; `reserva = total − ativos`.

| Símbolo | Padrão | Faixa | Descrição |
|---|---|---|---|
| presosBase | 4 | 2–6 | presos libertos da F4 (sempre presentes) |
| voluntários | 2 por missão de prisioneiros | 0–6 | 3 missões: lenhadores, barcaça, remadores |
| aliadosAtivosMax | 4 | 2–6 | quantos aliados do levante lutam ao mesmo tempo |
| timeEmCampo | 0–3 | — | companheiros do time de Haruki (`graduacao-companheiros.md`); Iwao no levante conta aqui |

- Sem missões e só Iwao: 4 aliados, 3 ativos (4 − 1) e 1 de reserva.
- Com as 3 missões: 4 + 6 = 10 aliados: 3 ativos e 7 de reserva. O levante fica com gente nova entrando
  até o fim.

**P2. Grupos de inimigos da F5**
`grupos = Σ gruposBase(etapa) + avisoTadamasa − removidos − pulados`

| Etapa | gruposBase | Ajuste |
|---|---|---|
| 2. Infiltração | 3 | +1 (`avisoTadamasa`, história) · −1 com a Carta nº 2 |
| 3. Levante | 3 | −1 pulado com a Carta nº 3 (atalho da forja) |
| 5. Portão | 2 | −1 com a Carta nº 4 · −1 pulado com o Decreto (atalho da cela) |

- Sem opcionais: 3 + 1 + 3 + 2 = **9 grupos**. Com as 4 opcionais: 9 − 4 = **5 grupos**.
- A 75 s por grupo (`fases.md` P1), as opcionais poupam ~300 s, um trecho entre santuários.
- Um grupo **pulado** continua lá: quem não usa o atalho luta com ele.

**P3. Força e alvo dos aliados**
- `vidaAliado = hpArquetipo × aliadoK.hp`; `danoAliado = round(dmgArquetipo × aliadoK.dano × fase.inimigoK.dano)`.
- Exemplo, trabalhador (`bandido`: 62 de vida, 13 de dano) na F5 (`inimigoK.dano` 1,4): vida
  62 × 1,5 = 93; dano round(13 × 0,5 × 1,4) = **9**. Um Bandido da F5 tem 62 × 1,7 = 105 de vida: o
  aliado precisa de 12 golpes para derrubá-lo sozinho e cai com ~5 golpes de 18 (13 × 1,4). Ele segura
  um inimigo ocupado; não vence a luta.
- Alvo: um inimigo que vai atacar escolhe o aliado se `dAliado < dHaruki` e `rng() < aliadoAlvo`
  (0,35; gerador da sim, `w.rng`). Haruki continua sendo o alvo principal.

**P4. Reforços e guarda**
- Reforços de Kurogane na F5: `grupos = reforcosBase × (Livro das Barcaças ? 0,5 : 1)` = 2 × 0,5 =
  **1 grupo de 2 Ashigaru**.
- Guardas do portão interno: `guardas = Rodízio ? 2 : 5`.
- As duas informações são principais, então os valores com elas são os que valem no jogo. Os valores
  sem elas existem para teste e revisão de equilíbrio.

**P5. Tempo da F5 (primeira vez)**, com `fases.md` P1:
`t = L / (v × κ) + G × 75 + mini + chefes + cenas + treinos`
= 700 / (5,2 × 0,6) + 9 × 75 + 240 + (180 + 150 + 300) + 330 + 5 × 60
= 224 + 675 + 240 + 630 + 330 + 300 = **2399 s ≈ 40 min** sem opcionais; **~35 min** com elas.
- Passa da meta de 30 min, como a F1. Os 6 santuários da F5 dividem a invasão em trechos de até 6 min
  (`fases.md` P2), e a foto dos Planos é salva: a invasão pode ser jogada em várias sessões.

**Ajustes (Tuning)**

| Chave em `planos.json` | Padrão | Faixa segura | Afeta |
|---|---|---|---|
| `aliados.presosBase` | 4 | 2–6 | tamanho mínimo do levante |
| `aliados.ativosMax` | 4 | 2–6 | desempenho e caos na tela |
| `aliados.k.hp` / `.dano` | 1,5 / 0,5 | 1–2 / 0,3–0,8 | quanto os aliados ajudam |
| `aliados.alvo` | 0,35 | 0,1–0,5 | quanto os aliados tiram a pressão de Haruki |
| `aliados.reposicao` | 3 s | 1–6 s | ritmo da reserva |
| `missoes.*.recompensa.voluntarios` | 2 | 1–3 | valor das missões de prisioneiros |
| `invasao.etapas.*.gruposBase` | tabela P2 | ±1 | duração da F5 |
| `invasao.suzu.intervalo` | 4 s | 2–6 s | quanto dura a muralha com arqueiros |
| `invasao.genta.carga` | 15 s | 8–25 s | duração da defesa no portão |

### 3.1 Esquema de `lamina-godot/data/balanco/planos.json`

```json
{
  "versao": 1,
  "informacoes": {
    "in.listaImposto": { "nome": "Lista do Imposto", "fase": "floresta", "tipo": "principal",
      "fonte": { "local": "acampamento", "apos": "comandante" }, "texto": "planos.txt.listaImposto",
      "efeitos": [ { "tipo": "liberaEtapa", "etapa": 3 } ] },
    "in.livroBarcacas": { "nome": "Livro das Barcaças", "fase": "pantano", "tipo": "principal",
      "fonte": { "apos": "capitao" }, "texto": "planos.txt.livroBarcacas",
      "efeitos": [ { "tipo": "reforcos", "chefe": "kuroganeF5", "k": 0.5 } ] },
    "in.rodizioGuarda": { "nome": "Rodízio da Guarda", "fase": "picos", "tipo": "principal",
      "fonte": { "recruta": "rc.masato" }, "texto": "planos.txt.rodizioGuarda",
      "efeitos": [ { "tipo": "mostraRondas", "etapa": 2 }, { "tipo": "guarda", "local": "portaoInterno", "n": 2 } ] },
    "in.gravuraPacto": { "nome": "Gravura do Pacto", "fase": "dunas", "tipo": "principal",
      "fonte": { "local": "santuarioEnterrado" }, "texto": "planos.txt.gravuraPacto",
      "efeitos": [ { "tipo": "historia", "flag": "historia.gravura" } ] },
    "in.cartaUme2": { "nome": "Carta de Ume nº 2", "fase": "pantano", "tipo": "opcional",
      "fonte": { "missao": "ms.carroca" }, "texto": "planos.txt.cartaUme2",
      "efeitos": [ { "tipo": "removeGrupo", "etapa": 2, "grupo": "rondaArmazem" } ] },
    "in.cartaUme3": { "nome": "Carta de Ume nº 3", "fase": "dunas", "tipo": "opcional",
      "fonte": { "missao": "ms.naufragio" }, "texto": "planos.txt.cartaUme3",
      "efeitos": [ { "tipo": "abreAtalho", "etapa": 3, "atalho": "portaoForja" } ] }
  },
  "recrutas": {
    "rc.suzu": { "nome": "Suzu", "entra": "historia.fim_floresta", "esconderijo": "varanda",
      "parceiro": { "base": "bandido", "arma": "arcoRombudo" }, "invasao": { "etapa": 5, "papel": "muralha" } },
    "rc.iwao": { "nome": "Iwao", "entra": "historia.fim_pantano", "esconderijo": "lenha",
      "parceiro": { "base": "brutamontes", "arma": "machadoRombudo" },
      "invasao": { "etapa": 3, "papel": "aliado", "base": "brutamontes", "quebra": ["barricadaRua1", "barricadaRua2"] } },
    "rc.presos": { "nome": "Presos libertos", "entra": "historia.fim_picos", "grupo": true,
      "invasao": { "etapa": 3, "papel": "aliado", "base": "bandido", "traje": "trabalhadorShirahane" } }
  },
  "missoes": {
    "ms.lenhadores": { "nome": "Os Lenhadores do Acampamento", "fase": "floresta", "tipo": "prisioneiros",
      "local": "acampamento", "boato": { "mascate": "santuarioAldeia", "requer": null },
      "objetivo": [ { "tipo": "vencerGrupo", "grupo": "acampamento" }, { "tipo": "interagir", "alvo": "gaiola", "n": 3, "t": 1.0 } ],
      "recompensa": { "voluntarios": 2 } },
    "ms.carroca": { "nome": "A Carroça Afundada", "fase": "pantano", "tipo": "mensageiro",
      "local": "palafitaGas", "boato": { "requer": "in.cartaUme1" },
      "objetivo": [ { "tipo": "entregar", "item": "antidoto", "n": 1 } ],
      "recompensa": { "informacao": "in.cartaUme2" } }
  },
  "aliados": { "presosBase": 4, "ativosMax": 4, "k": { "hp": 1.5, "dano": 0.5 }, "alvo": 0.35,
               "reposicao": 3.0, "seguir": [3, 6], "raioAlvo": 15, "foraDaLuta": "caido" },
  "invasao": {
    "requerPrincipais": true, "requerChefe": "mestreDesperto", "compromisso": true,
    "etapas": [
      { "n": 1, "id": "conselho", "cena": "planos.cena.conselho" },
      { "n": 2, "id": "infiltracao", "gruposBase": 3, "avisoTadamasa": 1, "furtivo": true },
      { "n": 3, "id": "levante", "gruposBase": 3, "aliados": true },
      { "n": 4, "id": "tadamasa", "chefe": "tadamasa" },
      { "n": 5, "id": "portao", "gruposBase": 2, "chefe": "kuroganeF5" },
      { "n": 6, "id": "irmao", "mini": "guardaGemea", "chefe": "sota" },
      { "n": 7, "id": "haizumi", "chefe": "haizumi" }
    ],
    "suzu": { "intervalo": 4.0 }, "genta": { "carga": 15.0, "pausaAoSerAtingido": true },
    "masato": { "abreEm": 0.5 }
  }
}
```

- `efeitos[].tipo`: `liberaEtapa | removeGrupo | abreAtalho | reforcos | guarda | mostraRondas | historia`.
  Os grupos, atalhos e locais têm ids no `regiao.json` de Hinokura (`lamina-godot/docs/FORMATO-DADOS.md`).
- `objetivo[].tipo`: `vencerGrupo | interagir | entregar | quebrar | chegar`. `quebrar` usa os obstáculos
  de `fases.md` §2.2 (paliçada, corrente).
- Os textos ficam fora do JSON de balanço, em chaves de tradução (`planos.txt.*`).
- No save: `planos.tem[]`, `planos.lidas[]`, `missoes.<id>.estado` (`nova | ativa | feita`),
  `recrutas[]`, `voluntarios`, `planos.foto` (gravada no conselho).

## 4. Casos-limite (Edge Cases)

- **Chefe da F4 vencido, mas falta uma principal** (por exemplo, Kurogane da F1 nunca enfrentado): o nó
  de Hinokura mostra «Faltam planos: Lista do Imposto — Floresta, Acampamento». O jogador volta à F1
  pelo Mapa do Mundo. Não há outro jeito de ganhar a informação.
- **Kurogane da F1 foge** (`roteiro.md` §3.4): a Lista do Imposto cai da caixa do Acampamento quando ele
  foge (`fases.md` §4).
- **Opcional depois do conselho:** impossível; as missões ficam fechadas até os créditos (§2.7). Depois
  dos créditos, a informação vai para a bolsa e só vale numa F5 rejogada.
- **App fechado no meio da invasão:** volta ao último santuário da F5, com a mesma `planos.foto`. A foto
  nunca é refeita no meio da invasão.
- **Morrer no levante:** Haruki volta ao santuário antes da etapa 3; os aliados voltam inteiros, a
  reserva volta ao início e os grupos vencidos ficam vencidos.
- **Todos os aliados caídos e sem reserva:** a luta segue só com Haruki e o time. Não há derrota por
  perder aliados.
- **Aliado preso no relevo ou a mais de 40 m de Haruki:** reaparece no ponto de reposição mais perto de
  Haruki, fora da vista da câmera.
- **Técnica de área com aliados dentro:** sem efeito neles. O Olho do Tufão não puxa aliados e a Muralha
  de Xisto não os empurra.
- **Genta atingido durante a carga:** o tempo de 15 s para enquanto ele cambaleia (1 s) e continua
  depois. Genta não cai.
- **Masato e o portão:** se Kurogane passa de mais de 50% para morto com um golpe só, o portão abre na
  cena de vitória.
- **Mensageiro da Carroça sem Antídoto:** o mensageiro pede um. A receita é inicial
  (`inventario-criacao.md` §2.3) e se cria no campo com 2 raiz + 1 erva.
- **Correntes dos remadores:** cada uma quebra com 1 golpe pesado do machado ou 1 Bomba de Fogo. A
  espada e as flechas não quebram (ícone de machado sobre a corrente, sem texto).
- **Rejogar uma fase:** informações, missões e voluntários não se repetem nem somam de novo.
- **Ler a carta em combate:** pode; a bolsa abre e o jogo **não** pausa, como hoje.
- **Desafios do menu inicial:** não há Planos nem aliados.

## 5. Dependências (Dependencies)

| Sistema | Relação |
|---|---|
| `design/narrative/roteiro.md` | fonte das informações (§4.6), recrutas (§4.3), etapas (§8.1) e textos |
| `fases.md` | F5 em 7 etapas (§2.7), esconderijo (§2.4), nó de Hinokura, obstáculos, missões nos desvios |
| `inventario-criacao.md` | aba Planos da bolsa; Antídoto e Bomba de Fogo usados em missões; Mascate (Boatos) |
| `habilidades.md` | recrutas como parceiros de treino depois da morte de Rokan (§2.9) |
| `graduacao-companheiros.md` | o time de Haruki ocupa vagas de ator (P1); os mesmos atores aliados da sim |
| `chefes.md` | Kurogane da F5 (reforços), Guarda Gêmea, Tadamasa, Sōta e Haizumi nas etapas |
| `adversarios.md` | cérebro `aliado` novo; inimigos que escolhem o aliado como alvo; grupos com id por etapa |
| `combate.md` | sem fogo amigo; aliado caído |
| `equipamento-folego.md` | o machado quebra a paliçada de `ms.barcaca` e as correntes de `ms.remadores` |
| HUD e controles de toque | ícone de informação nova; aba da bolsa (sistema 10 de `systems-index.md`) |
| Código | `inv.planos{}`, `w.aliados[]`, `brain: "aliado"`, montagem da região da F5 a partir de `planos.foto` |

Pede-se que `adversarios.md` cite este documento nas suas dependências.

## 6. Critérios de aceitação (Acceptance Criteria)

- [ ] Vencido o Mestre Desperto sem a Lista do Imposto, o nó de Hinokura mostra «Faltam planos» e o lugar dela; com as 9 principais, o nó abre.
- [ ] Pegar o Mapa dos Canais grava `in.mapaCanais` em `planos.tem`, mostra o ícone por 2 s e a informação aparece com ✓ na aba Planos.
- [ ] Antes da Carta de Ume nº 1, o Mascate não tem «Boatos»; depois dela, o boato da F2 marca «A Carroça Afundada» no mapa da fase.
- [ ] Entregar 1 Antídoto ao mensageiro da Carroça dá a Carta de Ume nº 2 e gasta o Antídoto; sem Antídoto, nada é gasto.
- [ ] Com as 3 missões de prisioneiros feitas, a aba Recrutas mostra «Aliados no levante: 10».
- [ ] Na etapa 3, com Iwao e sem outro companheiro, lutam 3 aliados de cada vez; um aliado derrubado ajoelha e, 3 s depois, outro entra se houver reserva.
- [ ] Uma Bomba de Fogo de Haruki no meio de 3 aliados e 2 inimigos fere só os inimigos.
- [ ] Sem opcionais, a F5 tem 9 grupos; com as 4 opcionais (usando os 2 atalhos), Haruki enfrenta 5.
- [ ] Kurogane da F5 chama 1 grupo de 2 Ashigaru, uma vez.
- [ ] Depois do conselho, o Mapa do Mundo só mostra Hinokura até a vitória sobre Haizumi.
- [ ] Fechar o app na etapa 5 e voltar mantém a mesma `planos.foto`.
- [ ] Com a mesma semente, o sorteio de alvo entre aliado e Haruki dá o mesmo resultado (P3).
- [ ] A aba Planos tem captura de tela das três subabas em 19,5:9 e 16:9 em `production/qa/evidence/`.
