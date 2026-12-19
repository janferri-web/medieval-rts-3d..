---
status: draft
date: 2026-12-19
author: game-designer (Claude)
approved-by: pendente
system: graduacao-companheiros
data: lamina-godot/data/balanco/graduacao.json
fontes: design/narrative/roteiro.md §2.7 (graus e selos), §4.8 (Equipe do Portão), §9.3
---

# Graduação e companheiros — Lâmina: Jornada Samurai

## 1. Visão geral (Overview)

Haruki sobe nos **graus dos Shirahane** (o clã das Asas Brancas), do Sem Grau a General. Cada grau
exige **história + nível + mérito**, é dado numa cerimônia curta fora de combate e libera algo concreto:
um espaço de técnica, uma faixa de técnicas, um encaixe do cinto, um item e o tamanho do **time**. A
partir do grau Asa, Haruki leva **companheiros** (1 → 2 → 3) escolhidos entre os recrutas
(`planos-missoes.md` §2.2). Cada companheiro tem papel, 2 a 3 técnicas próprias, IA própria e nível que
cresce. O jogador dá ordens por um botão **Time** e tem duas ações em conjunto: o **golpe de apoio**
depois de um aparo e o finalizador duplo **Golpe do Portão**. Nada disso mistura elementos.

Graus e selos usam os nomes do roteiro (§2.7): nada de nomes de outras obras.

## 2. Regras detalhadas (Detailed Rules)

### 2.1 Os graus (tabela para repasse)

| # | Grau | Marca (no cordão da saya) | Quem concede / prova | Requisitos | Libera |
|---|---|---|---|---|---|
| 0 | **Sem Grau** | cordão liso | — (prólogo) | — | cinto com 2 encaixes; receitas Palha; missões selo Palha |
| 1 | **Pena** | pena branca | Mestre Rokan, no **Despertar** (`historia.despertar`) | história: Despertar | **1º espaço** de técnica; ramo Elementos; missões até Bambu |
| 2 | **Asa** | pena cinza | Rokan, depois do **General da F1** | nível 4 + mérito 8 + `historia.f1.chefe` | **2º espaço**; **Canalização** (`habilidades.md` §2.4b); **3º encaixe** do cinto; missões até Cedro; **time de 1** (Suzu, a partir da F2) |
| 3 | **Voo** | pena azul | Rokan, na **Prova da Equipe** (fim da F2) | nível 7 + mérito 15 + `historia.f2.chefe` | **3º espaço**; **4º encaixe** do cinto; **time de 2** (Equipe do Portão: Suzu + Iwao); missões até Ferro; receitas Ferro |
| 4 | **Céu** | pena preta | Conselho da Aliança (selo de Ume) e **Prova do Céu** com o Abade do Sino, em Tsujimachi (F4) | nível 13 + mérito 30 + `historia.f4.tsujimachi` | **supremas** podem ser equipadas; **time de 3**; **Estojo do Grou** (+50% no limite de flechas especiais); missões Jade |
| 5 | **General** | pena de grou inteira | os guerreiros escolhem; Sōta sela (epílogo) | fim da história (Haizumi vencido) | cosmético da pena de grou; **Escola da Primavera** no pós-jogo (respec grátis, revanches dos chefes) |

- O selo da missão vai até **um acima** do grau (roteiro §2.7): Sem Grau → Bambu, Pena → Cedro etc. A
  tabela acima mostra o selo mais alto liberado contando essa folga.
- O grau nunca desce. Mérito e nível excedentes ficam para o próximo.
- Com todos os requisitos cumpridos, o santuário ou o esconderijo mostra o ícone da pena (sem texto). A
  cerimônia só começa quando o jogador toca nele. Se o requisito de história chega antes de nível e
  mérito, o ícone fica cinza e mostra os três requisitos com marcas (✓ / vazio) na tela de Planos.

### 2.2 Mérito

| Fonte | Mérito |
|---|---|
| Chefe de fase | 3 |
| Minichefe | 1 |
| Informação principal (`planos-missoes.md`) | 2 |
| Informação opcional | 3 |
| Missão selo Palha / Bambu / Cedro / Ferro / Jade | 1 / 2 / 3 / 4 / 5 |

O caminho principal (chefes + informações principais + minichefes obrigatórios) dá mérito suficiente
para todos os graus (ver F1). As missões aceleram e dão voluntários, mas não são obrigatórias.

### 2.3 A cerimônia

- Cena de 20 a 30 s no santuário ou no esconderijo. Nunca em combate, nunca com inimigo em alerta.
- Quem concede fala 1 a 2 falas (≤ 120 caracteres cada). A pena nova aparece amarrada ao cordão da saya
  e fica visível no modelo dali em diante.
- Fim da cena: os ícones do que foi liberado aparecem em fila (espaço de técnica, encaixe, rosto do
  companheiro) por 3 s. Não há texto de combate nem número flutuante.
- Pular a cena (toque longo) aplica tudo do mesmo jeito.

### 2.4 Companheiros

**Quem entra no time.** Só recrutas com `rc.*` e `historia.*` em dia. Escolha no esconderijo (quadro do
time) ou num santuário. A Suzu entra sozinha ao virar Asa (F2). Iwao entra na Prova da Equipe. Genta,
Jun e Masato ficam disponíveis na F3–F4.

| Companheiro | Papel | Arma / Caminho | Técnicas (recarga) | IA |
|---|---|---|---|---|
| **Suzu** | atiradora | arco, Vento | **Flecha de Rajada**: empurra e interrompe (8 s). **Flecha de Geada**: congela 2 s (14 s). **Passo Calado**: fora de combate, marca um grupo dormindo para o furtivo (20 s) | fica a 8–14 m; mira em quem prepara ataque em Haruki ou em arqueiros |
| **Iwao** | escudo do time | machado, Terra | **Tronco Firme**: provoca por 4 s e tira 1 ficha de ataque de Haruki (16 s). **Racha-Escudo**: quebra guarda/escudo e paliçada (10 s). **Pé de Montanha** (nível 6): derruba num raio de 3 m (20 s) | fica a 2–4 m na frente de Haruki; procura escudeiros e o inimigo mais pesado |
| **Genta** | sabotador | bombas, sem Caminho | **Fumaça**: cega por 3 s numa área de 4 m (18 s). **Pote de Brasa**: área de fogo, Queimado (14 s). **Carga de Ruptura**: abre barricada, 4 s de preparo (fora do combate ou com o time defendendo) | fica a 10–15 m; nunca pega ficha de ataque; foge de quem chega perto |
| **Jun Shiose** | lança em dupla | lança curta, Fogo | **Investida de Brasa**: avança 6 m, Queimado (9 s). **Lança Giratória**: gira e afasta todos a 2.5 m (12 s). Nível 6: **Brasa Gêmea**, repete a próxima técnica de Haruki do Fogo com metade do efeito (24 s) | flanqueia o alvo de Haruki pelo lado oposto. O dom do clã Shiose não entra no jogo |
| **Masato** | guardião | espada + Lança de Maré, Água | **Lança de Maré**: empurra em linha e interrompe (10 s). **Guarda do Carcereiro**: apara o próximo golpe contra Haruki a até 2 m (15 s). Nível 6: **Corrente Funda**, prende 1 inimigo por 3 s (18 s) | fica a 2–3 m de Haruki; prioridade máxima: cortar ataque vermelho em Haruki |

- Técnicas dos companheiros não gastam a Essência de Haruki e não aplicam acúmulo de canalização.
  Status (Queimado, Congelado) usam as regras de `habilidades.md` §2.5 com duração ×0.5.
- Cada técnica avisa como as de inimigo: brilho na arma por 0.4 s, sem texto.

**Nível do companheiro.** Começa no nível de recrutamento (Suzu 3, Iwao 5, Genta 7, Jun 9, Masato 10) e
sobe com XP compartilhada: 100% da XP de Haruki quando está em campo, 50% fora. Teto 20. Cada nível: vida
+6%, dano +4%. No nível 6 libera a 3ª técnica.

### 2.5 Ordens por toque

- Botão **Time** (56 dp) no grupo da esquerda, acima do botão da bolsa. Só aparece com time ≥ 1.
- **Toque**: «Atacar meu alvo» (o alvo travado de Haruki ou o mais perto da câmera).
- **Segurar 0.35 s**: abre um anel de 4 setores (igual ao do cinto):
  1. **Atacar meu alvo**;
  2. **Proteger-me**: ficam a 3 m e só atacam quem ataca Haruki;
  3. **Segurar posição**: ficam no ponto e atacam o que entra a 6 m;
  4. **Técnica**: cada companheiro usa a técnica pronta mais útil agora (regra da IA), uma vez.
- Controle: d-pad ↓ (segurar abre o anel). Teclado: tecla 6.
- Retratos pequenos com barra de vida no canto superior esquerdo. A ordem atual aparece como ícone sobre
  o retrato. Nada de texto.
- Sem ordem nova, vale «Atacar meu alvo» em combate e «seguir» fora dele.

### 2.6 Ações em conjunto (sem mistura de elementos)

- **Golpe de apoio**: quando Haruki apara com perfeição, o companheiro mais perto (até 6 m) golpeia o
  mesmo inimigo na hora: 50% do dano normal dele e +10 de postura. No máximo uma vez a cada 6 s por
  companheiro.
- **Golpe do Portão** (finalizador duplo): com o inimigo de postura quebrada e um companheiro a até 5 m,
  **segurar □ por 0.4 s** troca o Fim do Duelo por uma execução em dupla.
  - Contra comuns: mesma execução, cena diferente.
  - Contra chefes: `finisherDmg ×1.5` (o golpe de Haruki; o companheiro só segura o alvo).
  - Recarga do time: 45 s. Não vale nos duelos (etapas 4, 6 e 7 da invasão; Sōta, Tadamasa, Haizumi)
    nem com modos de fim especiais (`combate.md` C.1: baixar, cortarMarca).
- Nenhuma ação combina o Caminho de Haruki com o do companheiro. Cada efeito é só do seu dono.

### 2.7 Regras de campo

- **Caído**: com vida 0, o companheiro fica caído por 30 s (ícone de pena caída sobre ele). Haruki
  levanta com **G segurado por 2 s** a até 1.5 m; volta com 40% da vida. Passados os 30 s, ele recua e
  volta no próximo santuário. Companheiro não morre.
- **Máximo na tela**: 3 companheiros. Com aliados da invasão (`planos-missoes.md` P1), os aliados são
  `4 − time em campo`.
- **Fichas de ataque**: cada aliado tem a sua fila, separada da de Haruki: no máximo 1 inimigo ataca um
  companheiro por vez. As fichas de Haruki não mudam (`adversarios.md`). «Tronco Firme» move 1 ficha de
  Haruki para Iwao enquanto dura.
- **Contra chefes**: dano ×0.6, postura ×0.5. Companheiro nunca executa (só Haruki faz o Fim do Duelo).
- **Sem fogo amigo**: golpes e áreas de aliados não ferem Haruki nem outros aliados, e vice-versa.
- **Dificuldade**: vida dos inimigos comuns × (1 + 0.15 × companheiros em campo); chefes +10% de vida por
  companheiro em campo. Em «Fácil», o multiplicador cai pela metade.
- **Fora dos duelos**: o time não entra nas etapas 4, 6 e 7 da invasão nem nas lutas com Sōta e
  Tadamasa. Espera na entrada da arena e volta depois.
- **Furtivo**: em modo furtivo, o time se agacha e não é visto, mas não ataca sem ordem. Um companheiro
  visto conta como Haruki visto.

### 2.8 Na invasão (F5)

- O time entra nas etapas 1, 2, 3 e 5 e conta no limite de aliados (P1 de `planos-missoes.md`).
- Os papéis de roteiro dos recrutas (Suzu limpa a muralha, Iwao quebra barricadas, Genta prepara a carga,
  Masato abre o portão interno) acontecem **mesmo que** o recruta não esteja no time. Se estiver, ele
  também luta ao lado de Haruki no resto da etapa.

### 2.9 O que a simulação precisa

1. Atores aliados com `time:"aliado"` e um cérebro `companheiro` (seguir, ordens, técnicas por regra).
2. Mira por lado: inimigos escolhem alvo entre Haruki e aliados (chance 0.35 de mirar aliado próximo,
   igual a P3 de `planos-missoes.md`).
3. Fichas por ator, não só por Haruki.
4. Sem fogo amigo nos testes de acerto.
5. Estado «caído» e a interação de levantar.
6. Save: grau, mérito, time escolhido, nível e XP de cada companheiro.

### 2.10 Esquema de dados (`graduacao.json`)

```json
{
  "graus": [
    { "id": "semGrau", "nivel": 0, "merito": 0, "historia": null,
      "libera": { "espacos": 0, "cinto": 2, "time": 0, "seloMax": "bambu" } },
    { "id": "pena", "nivel": 0, "merito": 0, "historia": "despertar",
      "libera": { "espacos": 1, "cinto": 2, "time": 0, "seloMax": "cedro", "ramos": ["elementos"] } },
    { "id": "asa", "nivel": 4, "merito": 8, "historia": "f1.chefe",
      "libera": { "espacos": 2, "cinto": 3, "time": 1, "seloMax": "ferro", "canalizacao": true } },
    { "id": "voo", "nivel": 7, "merito": 15, "historia": "f2.chefe",
      "libera": { "espacos": 3, "cinto": 4, "time": 2, "seloMax": "jade" } },
    { "id": "ceu", "nivel": 13, "merito": 30, "historia": "f4.tsujimachi",
      "libera": { "supremas": true, "time": 3, "item": "estojoDoGrou" } },
    { "id": "general", "historia": "fim", "libera": { "cosmetico": "penaDeGrou", "escolaPrimavera": true } }
  ],
  "merito": { "chefe": 3, "mini": 1, "inPrincipal": 2, "inOpcional": 3,
              "missao": { "palha": 1, "bambu": 2, "cedro": 3, "ferro": 4, "jade": 5 } },
  "companheiros": {
    "suzu": { "papel": "atiradora", "nivelInicial": 3, "dist": [8, 14],
              "tecnicas": [ { "id": "flechaRajada", "recarga": 8 }, { "id": "flechaGeada", "recarga": 14 },
                            { "id": "passoCalado", "recarga": 20, "nivel": 1, "foraDeCombate": true } ] }
  },
  "time": { "xpCampo": 1.0, "xpFora": 0.5, "vidaNivel": 0.06, "danoNivel": 0.04, "tecnica3Nivel": 6,
            "nivelMax": 20, "caidoS": 30, "levantarS": 2, "levantarDist": 1.5, "levantarVida": 0.4,
            "kChefeDano": 0.6, "kChefePostura": 0.5, "escalaComum": 0.15, "escalaChefe": 0.10,
            "apoioDist": 6, "apoioRecarga": 6, "apoioDano": 0.5, "apoioPostura": 10,
            "portaoDist": 5, "portaoSegurar": 0.4, "portaoMult": 1.5, "portaoRecarga": 45 }
}
```

## 3. Fórmulas (Formulas)

**F1 — mérito no caminho principal.** `M(fase) = 3·chefes + 1·minis + 2·infoPrincipais`.
- Até o fim da F1: 1 chefe (3) + 1 mini (1) + 3 informações (6) = **10** ≥ 8 (Asa).
- Até o fim da F2: +3 + 1 + 2 informações (4) = **18** ≥ 15 (Voo).
- Até Tsujimachi (meio da F4): + chefe da F3 (3) + 3 minis (3) + 4 informações (8) = **32** ≥ 30 (Céu).
  Os números de minis e informações por fase são estimativas a conferir com `planos-missoes.md` §2.1 e
  `fases.md` §2.1; se o caminho principal der menos de 30, baixar `graus[ceu].merito`.
- Folga pequena de propósito: quem pula tudo ainda chega, quem faz missões chega antes.

**F2 — nível requerido.** Asa 4, Voo 7, Céu 13 seguem a curva de XP de `habilidades.md` (H1) com o
caminho principal: nível esperado ≈ 5 no fim da F1, 8 no fim da F2, 14 em Tsujimachi. Folga de 1 nível.

**F3 — força do companheiro.** `dano(n) = dano₀ × (1 + 0.04 × (n − 1))`, `vida(n) = vida₀ × (1 + 0.06 ×
(n − 1))`. Ex.: Iwao, dano₀ 12, nível 10 → 12 × 1.36 = **16.3**. Contra chefe: × 0.6 = **9.8**.

**F4 — escala da dificuldade.** `vidaComum = vida × (1 + 0.15 × c)`, `vidaChefe = vida × (1 + 0.10 × c)`,
`c` = companheiros em campo (0–3). Ex.: Ronin 120 com 3 companheiros → 120 × 1.45 = **174**.
Justificativa: um companheiro faz ≈ 30–40% do dano de Haruki (F3 contra dano de Haruki ≈ 30–45 por
golpe), então +15% de vida por companheiro mantém o tempo de luta perto do original sem anular a ajuda.

**F5 — Golpe do Portão.** `dano = finisherDmg × 1.5` (só chefes). Ex.: finisherDmg 120 × 1.5 = **180**.
Recarga de 45 s ≈ uma vez por luta de chefe por fase de postura.

**F6 — limite de aliados.** `aliadosAtivos = min(totalLevante, 4 − c)` (igual a P1 de
`planos-missoes.md`). Ex.: levante 10, time 3 → 1 aliado do levante + 3 companheiros.

### Botões de ajuste (Tuning)

| Chave | Valor | Faixa segura | Afeta |
|---|---|---|---|
| `graus[].merito` | 8 / 15 / 30 | ±25% | ritmo da subida |
| `graus[].nivel` | 4 / 7 / 13 | ±1 | ritmo; não passar do nível esperado (F2) |
| `time.escalaComum` | 0.15 | 0.10–0.25 | quanto o time facilita lutas comuns |
| `time.escalaChefe` | 0.10 | 0.05–0.15 | idem chefes |
| `time.kChefeDano` | 0.6 | 0.4–0.8 | protagonismo de Haruki contra chefes |
| `time.caidoS` | 30 | 15–45 | punição por deixar companheiro cair |
| `time.portaoRecarga` | 45 | 30–90 | frequência do finalizador duplo |
| `time.apoioRecarga` | 6 | 4–10 | recompensa do aparo perfeito |
| `time.xpFora` | 0.5 | 0.25–1.0 | quanto o reserva fica para trás |

## 4. Casos-limite (Edge Cases)

- **Requisito de história cumprido, mérito faltando**: o grau espera. Ícone cinza na tela de Planos com
  os três requisitos. A história nunca trava por grau: o roteiro só pede grau para o Céu, e F1 garante
  o mérito.
- **Prova do Céu antes do nível 13**: a prova pode ser feita; o grau é dado quando o nível chega (a
  cerimônia fica pendente no santuário).
- **Companheiro caído quando a área termina ou entra cena**: ele volta de pé depois da cena com 40% da
  vida.
- **Todos os companheiros caídos**: o jogo continua; os 30 s correm para cada um.
- **Haruki morre com companheiro caído**: ao renascer no santuário, todos voltam cheios.
- **Golpe do Portão sem companheiro a 5 m**: segurar □ faz o Fim do Duelo normal (sem penalidade).
- **Companheiro troca no meio da fase**: só em santuário ou esconderijo; XP fica com cada um.
- **Recruta com papel de roteiro morto na história?** Nenhum morre (só Rokan, que nunca é companheiro).
- **Jun e o dom do clã Shiose**: o dom não entra no jogo; Jun só tem as técnicas da tabela.
- **Furtivo com Genta preparando carga**: a carga não alerta; a explosão alerta como uma bomba normal.
- **Time de 3 + 4 aliados da invasão**: nunca acontece; F6 corta os aliados.
- **Grau General no pós-jogo**: time de 3 continua; a Escola da Primavera não muda o grau.

## 5. Dependências (Dependencies)

| Sistema | Relação |
|---|---|
| `habilidades.md` | graus liberam espaços (Pena 1, Asa 2, Voo 3), canalização (Asa) e supremas (Céu); XP/nível (H1); grau aumenta a Essência máxima (100→150) e reduz o Desgaste por técnica (§2.6b); grau dos inimigos limita as técnicas deles (§2.11) |
| `planos-missoes.md` | recrutas (`rc.*`), selos das missões, mérito das informações; P1 do limite de aliados |
| `inventario-criacao.md` | encaixes do cinto (3º no Asa, 4º no Voo), aba Planos, Estojo do Grou |
| `combate.md` | Fim do Duelo e modos (C.1), atores aliados (C.3), aparo perfeito para o golpe de apoio |
| `adversarios.md` | fichas por ator, mira por lado, cérebro `companheiro` (ainda não descrito lá) |
| `chefes.md` | escala de vida por companheiro; time fora dos duelos de Sōta, Tadamasa e Haizumi |
| `fases.md` | santuários e esconderijo onde ocorrem cerimônias e troca de time; etapas da invasão |
| `roteiro.md` §2.7, §4.8 | nomes dos graus, selos, Equipe do Portão |

## 6. Critérios de aceitação (Acceptance Criteria)

1. Com `historia.f1.chefe`, nível 4 e mérito 8, o santuário mostra a pena; tocar roda a cerimônia e, ao
   fim, há 2 espaços de técnica, 3 encaixes no cinto e a Suzu no time.
2. Com mérito 7, a pena fica cinza e a tela de Planos mostra o requisito de mérito sem marca.
3. Pular a cerimônia aplica as mesmas liberações (teste de unidade sobre `graduacao.json`).
4. Nenhum texto aparece durante combate por grau, companheiro ou técnica de companheiro (captura de tela
   em `production/qa/evidence/`).
5. Toque no botão Time dá «Atacar meu alvo»; segurar 0.35 s abre o anel com 4 setores.
6. Companheiro com vida 0 fica caído; segurar G por 2 s a 1.5 m levanta com 40% da vida; sem ajuda, some
   em 30 s e volta no santuário.
7. Nunca há mais de 3 companheiros nem mais de 4 aliados somados (time + levante) em campo.
8. Golpes de Haruki não ferem companheiros, e vice-versa.
9. Com 2 companheiros em campo, um Ronin de vida 120 tem 156 de vida.
10. Golpe do Portão em chefe com companheiro a ≤ 5 m causa `finisherDmg × 1.5`; repete só após 45 s; não
    aparece contra Sōta, Tadamasa e Haizumi.
11. O time não entra nas arenas das etapas 4, 6 e 7 da F5.
12. Save e load mantêm grau, mérito, time e nível/XP de cada companheiro.
13. Pelo caminho principal sem missões, o jogador chega a Asa no fim da F1, a Voo no fim da F2 e a Céu em
    Tsujimachi (teste de simulação de mérito/XP com F1–F2).
