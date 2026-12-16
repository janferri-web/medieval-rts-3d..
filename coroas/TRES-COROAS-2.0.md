# Três Coroas 2.0 — trilha de versões

Base: **1.16.0 Vida Única** (importada no commit `6ace17f`). Cada versão é
estável e salva no GitHub antes da próxima.

| Versão | Conteúdo | Situação |
|---|---|---|
| 1.17 | Regeneração das tropas; loja e equipamentos em seis espaços | pronta |
| 1.18 | Retratos do rei, avisos e habilidades em área | a fazer |
| 1.19 | Acampamentos militares | a fazer |
| 1.20 | Campanha, recompensas e mapa-múndi | a fazer |
| 2.0 | Império de Valdória e grande guerra | a fazer |

## 1.17 — Etapa 1: recuperação das tropas (`RECUPERACAO`)

`src/recovery.js`, chamado a cada passo da simulação para os dois lados.

| Tropa | Espera sem dano | Recupera por segundo |
|---|---|---|
| Infantaria (`sw`) | 12 s | 0,8% |
| Lanceiro (`sp`) | 12 s | 0,8% |
| Arqueiro (`ar`) | 12 s | 0,7% |
| Cavalaria leve (`lc`) | 15 s | 0,7% |
| Cavalaria arqueira (`ha`) | 15 s | 0,7% |
| Cavalaria pesada (`hc`) | 15 s | 0,6% |

- Qualquer perda de vida (golpe, flecha, fera, pirata, técnica) reinicia a espera.
- Mortos não voltam; nunca passa da vida máxima.
- Perto do próprio Salão (30 m do portão): o dobro. Os acampamentos da 1.19 entram pela mesma função (`restSpots`).
- Abrigados na torre já curam pela torre: não somam.
- Visual discreto: um brilho claro percorre a barra de vida enquanto recupera, sem números e sem partículas.
- Salvamentos antigos: a espera começa ao carregar (ninguém cura na hora).

## 1.17 — Etapa 2: loja e equipamentos (`EQUIPAMENTOS`, `ESPACOS`, `RARIDADES`, `LOJA`)

### Auditoria do sistema anterior

| Item antigo | Efeito anunciado | Aplicado de fato? |
|---|---|---|
| Botas imperiais (+15% velocidade) | sim, só no herói do jogador | **não nos rivais (IA)**: a velocidade do rival ignorava o bônus |
| Estandarte real (+20% velocidade e escolta) | escolta sim; velocidade só no jogador | mesma falha nos rivais |
| Demais (dano, defesa, vida, recarga, escolta) | conferem com os multiplicadores | sim |

Corrigido: botas (e o talento Passo leve) agora valem para os heróis rivais.

### Seis espaços (um item ativo por espaço)

| Espaço | Papel | Itens (raridade · preço) |
|---|---|---|
| Arma | dano do ataque básico | Espada da guarda (comum · 40) · Espada real (raro · 75) · Sol imperial (lendário · 160) |
| Armadura | dano recebido | Armadura de ferro (comum · 50) · Couraça ancestral (raro · 85) · Égide da alvorada (lendário · 155) |
| Botas | velocidade | Botas de marcha (comum · 35) · Botas imperiais (raro · 60) · Botas do vento (épico · 105) |
| Elmo | vida | Bacinete aberto (comum · 40) · Elmo real (raro · 75) |
| Amuleto | técnicas (e escolta) | Amuleto vital (comum · 45) · Amuleto do elemento (raro · 70) · Insígnia da conquista (raro · 80) · Medalhão do estandarte (lendário · 145) |
| Anel | recarga, alcance e área | Anel de sinete (comum · 40) · Anel de energia (raro · 65) · Anel do horizonte (épico · 110) |

- Comprar já equipa; o item anterior fica **guardado** (reequipar é grátis; guardado não dá bônus).
- Vender devolve 70% (uma vez só). Trocar ou vender não cura: a vida acompanha a proporção.
- Ouro pessoal do herói, separado do reino. A loja abre em qualquer lugar e pausa o jogo.
- Os rivais compram pelo próprio plano fora de combate (não precisam mais voltar ao Salão) e vendem a peça trocada.
- Salvamentos antigos: a mochila de seis itens vira os espaços equivalentes (Sol imperial → Sol + Elmo real; Égide → Égide + Anel de energia; Estandarte → Botas imperiais + Medalhão).

### Interface

- À esquerda: o **herói em 3D** com as peças (gira devagar; arrastar gira) e os seis espaços com a moldura da raridade.
- À direita: as peças do espaço escolhido — ilustração gerada do próprio modelo 3D, nome, raridade, atributos em símbolos e a diferença para o equipado (▲ melhor, ▼ pior), estado (Equipado, Guardado) e botões Comprar e equipar / Equipar / Vender.
- Capturas: `verificacao/loja/`.

### Peças no corpo do herói

- Modelos detalhados do pacote 2.0 (`public/equipamentos/*.glb`, texturas WebP): espada, armadura, botas (uma por pé), elmo e amuleto.
- A raridade muda o acabamento sem trocar o modelo: o metal ganha o tom (azul real, ouro, verde-água) pelo mapa de metalicidade; o couro quase não muda.
- Encaixe calibrado (`Avatar.attachBound`): cada peça é medida contra os vértices do próprio personagem em repouso (cabeça, peito, pés) e depois segue o osso em todas as animações. Funciona para os três heróis e para os rivais.
- A espada detalhada substitui a simples na mão e, na Elara, na bainha; a troca arco/espada continua igual.
- O anel é pequeno demais para aparecer no corpo (2,8 cm): aparece na loja.

## Testes executados (1.17)

| Teste | Resultado |
|---|---|
| `npm test` (suíte completa, inclui `recuperacao.js` e `equipamentos.js`) | aprovado (55 blocos) |
| `test/equipamentos.js`: cada atributo muda o jogo (arma, armadura, botas no jogador e no rival, elmo, amuleto, anel), sem duplicar ouro/itens, migração, IA comprando | aprovado |
| `test/equipamentoVisual.py`: 3 heróis × 15 animações × 3 instantes = 135 renders 3D; cada peça junto do seu osso; despir restaura; troca da Elara no jogo | aprovado |
| `test/cortesUI.py` (textos cortados, loja incluída) | 0 cortes |
| `test/sobreposicaoUI.py` | 21/21 sem sobreposição |
| `test/coroaUI.py` (compra pela interface) | aprovado |
| `vite build` | aprovado |
| Bateria 108 partidas: base 1.16 × regeneração | 14 × 16 vitórias; limite de tempo 5 × 3; 0 erros |
| Bateria 108 partidas: regeneração × equipamentos | 16 × 15 vitórias; limite 3 × 3; 0 erros |

## Problemas que restam (1.17)

- Botas: o cano é rígido e acompanha o pé; em passadas longas o cano pode encostar na canela.
- O forro claro da armadura aparece nas cavas dos braços (é da textura do modelo).
- O Nadir tem manto: nas costas ele cobre a armadura (escolha intencional).
- A raridade das botas é discreta (o modelo é quase só couro): a moldura colorida na loja ajuda.
- Rivais compraram pouco nas partidas de teste (ouro de rival é escasso); vale revisar na 1.20.

## Modelos Meshy que faltam

- ~~Retratos e modelo 3D do rei~~ — vêm do jogo da aldeia (Aldren, Valerius, Tharok, almirante), adaptados; ver `REAPROVEITAMENTO-ALDEIA.md`.
- Catapulta, tendas, paliçadas, estandartes, muralhas, portões e palácio também vêm da aldeia.
- Podem faltar para Valdória (2.0): catedral e mercado.
- **Variantes próprias por raridade** (opcional): espada real, armadura lendária, elmo real com crista, botas do vento — hoje são o mesmo modelo com outro acabamento.
- **Catapulta/aríete** e unidades de cerco (2.0).
- Mais **edifícios de Valdória** além dos seis do pacote (casas, mercado, quartel).
- Reservados para as recompensas da 1.20: armadura da guarda imperial e coroa do comandante (o amuleto dos conquistadores já é a base dos amuletos da loja).
