# Três Coroas 2.0 — trilha de versões

Base: **1.16.0 Vida Única** (importada no commit `6ace17f`). Cada versão é
estável e salva no GitHub antes da próxima.

| Versão | Conteúdo | Situação |
|---|---|---|
| 1.17 | Regeneração das tropas; loja e equipamentos em seis espaços | pronta |
| 1.18 | Retratos do rei, avisos e habilidades em área | pronta |
| 1.19 | Acampamentos militares | pronta |
| 1.20 | Campanha, recompensas, ilha ocupada e mapa-múndi | pronta |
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

## 1.18 — Etapa 3: retratos e avisos do rei

- Retratos pintados dos três reis (`public/reis/*.webp`, 320 px), feitos a partir dos
  retratos do jogo da aldeia (Aldren → Aurora, Tharok → Areia, Valerius → Falcão), com cor,
  luz de contorno e moldura de cada reino. **Sem coroa**, a pedido.
  Ferramenta: `tools/reis.html`; geração: `test/retratosReis.py`.
- Rostos dos heróis (`public/herois/*.webp`) renderizados do próprio modelo 3D
  (`test/retratosHerois.py`), usados no painel do herói, na maestria e no fim da partida.
- Aviso do rei no campo: retrato, título "Rei de …" e frase curta (≤ 34 caracteres),
  entrada e saída animadas (respeita "reduzir movimento"); no histórico, miniatura do rei.
  Tocar num aviso com ponto leva a câmera até lá.

## 1.18 — Etapa 4: habilidades por grau e lançamento livre (`GRAUS`)

- Alcance, raio e dano das seis técnicas vêm de uma tabela por grau (1–5) em
  `src/config/melhorias.js` (`GRAUS`). O grau 1 tem exatamente os valores da 1.17.
  A descrição da técnica mostra "Grau N".
- Dragão d'água e Mão do deserto:
  - tocar **sobre um inimigo** (até 22 px na tela, ou 0,6 m no chão) trava nele e o persegue;
  - tocar **no chão** lança exatamente ali, sem pular para o inimigo mais próximo;
  - no chão, o Dragão atinge todos na área (85% do dano); a Mão fere todos na área (80%)
    e agarra o mais próximo do centro.
- Mira: no chão, a área aparece com o elemento (ondas de água, grãos de areia,
  faíscas de raio) e um rastro de pontos; sobre o inimigo, o marcador de alvo.
  No mouse, a mira também "gruda" no corpo do inimigo.

## Testes executados (1.18)

| Teste | Resultado |
|---|---|
| `npm test` (suíte completa, inclui o novo `habilidades.js`) | aprovado |
| `test/habilidades.js`: graus crescentes; Dragão no chão entre dois inimigos atinge os dois e não o de fora; trava e persegue alvo que se move; Mão no chão fere a área e puxa só o do centro; fora de alcance recusado | aprovado |
| `test/selos.js` atualizado para a tabela de graus e o lançamento no chão | aprovado |
| `test/selosUI.py` (aviso de reforços com retrato do rei) | aprovado (a falha antiga era do teste: 4 soldados, todos reservados pela escolta de 6) |
| `test/coroaUI.py`, `test/cortesUI.py` (0 cortes), `test/sobreposicaoUI.py` (21/21) | aprovados |
| `test/conselhos.js` (frases ≤ 34 caracteres) | aprovado |
| Render real da mira no chão e no alvo, 3 heróis (`verificacao/mira/`) | conferido |
| Render real do aviso do rei, 844×390 e 568×320 (`verificacao/rei/`) | conferido |
| Bateria 108 partidas 1.17 × 1.18 (`verificacao/bateria/v118/`) | 16 × 13 vitórias; limite 3 × 2; 0 erros |
| `test/heroUI.py` | não executado (aponta para a porta antiga 5173) |

## Problemas que restam (1.18)

- Os retratos da aldeia têm só 256 px; com originais maiores a pintura fica mais nítida.
- A areia da Mão no chão ainda é discreta sobre a estrada de terra (ganhou contorno escuro).
- Os rivais usam a mesma regra de lançamento; a bateria não mostrou desequilíbrio, mas
  vale olhar de novo com a campanha (1.20).

## 1.19 — Etapa 5: acampamentos militares (`ACAMPAMENTO`)

- Botão ilustrado **Acampar** (tenda) na barra do esquadrão, tecla **U**. Tocar no botão e depois
  no local; tocar de novo (ou "Cancelar") desiste.
- O rei avalia o pedido e recusa com uma frase curta quando:
  a aldeia está sob ataque · já há 2 acampamentos · faltam recursos · o local está perto
  demais da aldeia (< 40 m) ou longe demais (> 175 m) · perto demais do rival (< 75 m) ·
  há outro acampamento a menos de 45 m · o terreno é inclinado ou ocupado · não há
  soldados livres (mínimo 3).
- Aprovado: paga **uma vez** 90 madeira, 40 pedra, 40 comida, 10 ouro do reino e manda um
  destacamento de até 4 soldados. Eles **caminham** até o local e **constroem** (gesto de
  martelar); a obra só avança com soldados parados a até 6 m. Nada aparece pronto.
- Composição (modelos do jogo da aldeia, tingidos com o pano, a bandeira e o metal de cada
  reino): tenda de comando, abrigo, toldo de descanso, fogueira com bancos (chama animada),
  duas pilhas de provisões, três paliçadas, dois estandartes e torre de vigia.
  A obra sobe por partes: paliçadas e provisões primeiro, tendas erguidas, torre por último.
- Pronto: tropas a até 15 m recuperam **×2**, o herói **×1,5**; 2 arqueiros vigiam do alto
  da torre (alcance **+35%**), a visão da torre é **+40%** (100,8 m); guarnição de até 6,
  que defende 16 m em volta e volta aos postos. O rei completa a guarnição com soldados
  ociosos, sempre deixando 4 em casa.
- Ponto de reunião: os reforços do rei também saem da guarnição dos acampamentos.
- Pode ser destruído (650 de vida). A ruína fica no mapa e pode ser **reerguida pela metade
  do custo**. Os rivais seguem as mesmas regras: constroem (depois de 5 min, com estoque e
  ≥ 6 soldados livres) e sitiam acampamentos inimigos visíveis.
- Os acampamentos entram no salvamento (obra, vida, guarnição, ruínas).

## Testes executados (1.19)

| Teste | Resultado |
|---|---|
| `npm test` (suíte completa, inclui o novo `acampamentos.js`) | aprovado |
| `test/acampamentos.js`: 9 recusas; paga uma vez; caminha (> 8 s) e constrói (~12 s); gesto de obra; nenhum soldado criado; 2 vigias na torre; colisão das peças e portão livre; visão 100,8 m; arqueiro acerta a 42 m; rei automático não desvia o destacamento nem põe aldeões na obra; cura ×2 e ×1,5; guarnição 6; reforço saindo do acampamento; salvar/carregar no meio da obra; cerco destrói, vira ruína, reergue pela metade; rival constrói o seu; limite 2; frases do rei ≤ 34 caracteres | aprovado |
| `test/acampamentoUI.py` (navegador real, 844×390 e 568×320): botão com ícone sem sobreposição; recusa "Perto demais" e aprovação com retrato do rei; custo exato descontado uma vez; "Acampar 1/2" ao terminar | aprovado |
| `test/sobreposicaoUI.py` (21/21), `test/cortesUI.py` (0 cortes), `test/coroaUI.py`, `test/selosUI.py` | aprovados |
| Render real nos 3 reinos: obra 40%, 75%, pronto e com guarda (`verificacao/acampamento/`) | conferido |
| Bateria 108 partidas 1.18 × 1.19 (`verificacao/bateria/v119/`) | 13 × 13 vitórias; limite 2 × 3; 0 erros; rivais ergueram 7 acampamentos nas partidas longas |
| `test/heroUI.py` | não executado (aponta para a porta antiga 5173) |

## Problemas que restam (1.19)

- Em 568×320 a barra do esquadrão quebra em duas linhas (sem sobrepor nada).
- Durante a pausa, o rótulo "PAUSADO" cobre o título do aviso do rei.
- Os soldados martelam com a própria arma (não há modelo de martelo para eles).
- Nas partidas da bateria nenhum acampamento rival foi destruído (o cerco só foi testado no cenário dirigido).
- Quando a escolta do herói reserva soldados, o destacamento pode sair com 3.

## 1.20 — Etapa 6: campanha imperial (`CAMPANHA`, `OCUPACAO`)

### Capítulo 1 — As Três Coroas
- O mapa atual continua igual. Vencer os dois reinos rivais **com o herói** encerra o
  Capítulo 1.
- **A ilha passa a ser nossa** (pedido do jogador): no passo em que a vitória é decidida,
  - o Salão e o quartel de cada reino derrotado viram **bases militares** nossas (o
    conjunto do acampamento, pronto, nas nossas cores);
  - casas, oficinas, torres, campos e minas de lá passam a ser nossos;
  - as praças das antigas capitais ganham o nosso brasão;
  - os exércitos derrotados se rendem e saem da ilha;
  - **nossos trabalhadores** vão para as minas de ouro e ferro (2 por mina) e depois para
    a madeira e a lavoura;
  - nenhuma unidade é criada.
- O botão **"Ver a ilha"** (na cerimônia e no resumo) passeia pela ilha: em cada reino, a
  base militar e as minas com os nossos trabalhadores.
- O **tributo da ilha** é guardado na carreira para a guerra do Capítulo 2. Ele vale por
  minuto, por local com trabalhadores: mina de ouro +6 ouro, mina de ferro +6 ferro,
  madeira +8, lavoura +8 alimento.

### Cerimônia "O chamado do rei"
- Retrato do rei, brasões dos três reinos unidos e o herói em 3D com o que está equipado.
- Três frases curtas do rei.
- Recompensas conquistadas: pontos, nível, ouro ganho, conquistas, ilha ocupada e o
  presente do rei.

### Recompensas da primeira conquista (uma, para sempre)
| Presente | Espaço | Efeito | Modelo |
|---|---|---|---|
| Armadura da Guarda Imperial | armadura | −6% de dano recebido, +20 PV, +5% escolta | `armadura_guarda_imperial.glb` (louros, frisos dourados) |
| Amuleto dos Conquistadores | amuleto | +8% técnicas, +15% de ouro pessoal | `amuleto_conquistadores.glb` em ouro vivo |
| Coroa do Comandante | elmo | +40 PV, +8% escolta | `coroa_comandante.glb` (aro com rubis) |

- Vem equipado no início de cada partida do Modo Herói.
- Não se compra, não se vende e nunca vai para os rivais.
- Na loja aparece como "Presente do rei".
- Escolher é definitivo: uma segunda escolha é recusada.

### Mapa da campanha
- Mapa-múndi ilustrado (pergaminho):
  - a ilha com os três reinos, fronteiras, florestas, estradas, rosa dos ventos e a rota
    pelo mar;
  - as Montanhas de Ferro e Valdória, com a cidade murada e a águia imperial;
  - terras desconhecidas na névoa.
- Antes da vitória, Valdória fica coberta pela névoa. Na primeira vez depois da vitória,
  a névoa sobe numa animação.
- **"Valdória · na 2.0"** fica desativado até a 2.0. "Capítulo 1" joga de novo; "Voltar"
  volta para onde estava.
- O mapa abre pelo primeiro menu ("Campanha imperial"), pelo menu do jogo e pelo resumo
  da partida.

### Carreira
- Regiões abertas, reinos com que venceu, presente, ilha ocupada e histórico (30 partidas).
- Cada partida conta uma vez só. Modo clássico, empate e derrota não abrem nada.
- **Derrota não apaga** o que já foi aberto.
- Perfis de antes da 1.20 com alguma vitória já abrem Valdória e a escolha do presente.

## Testes executados (1.20)

| Teste | Resultado |
|---|---|
| `npm test` (suíte completa, inclui o novo `campanha.js`) | aprovado |
| `test/campanha.js`: vitória com Aurora, Areia e Falcão; desbloqueio uma vez; a mesma partida não conta 2 vezes; clássico, derrota e empate não abrem; derrota depois não apaga; escolha única; persistência; perfil antigo e dados inválidos; presente uma vez, equipado, não se compra nem se vende, rival e clássico sem presente; efeito de cada presente; 10 min de partida sem duplicar; **ocupação real com os 3 reinos** (4 bases, tudo nosso, trabalhadores nas minas, nenhum soldado criado, rivais rendidos, tributo salvo, uma vez só; derrota não ocupa) | aprovado |
| `test/campanhaUI.py` (navegador, 844×390 e 568×320): mapa antes (névoa, marcha bloqueada); vitória real → cerimônia com retrato e herói 3D; passeio pela ilha (base e mina); escolha do presente; névoa subindo; nova partida com a coroa equipada (uma só, nenhum rival com ela); loja sem venda; recarregar a página (persistência, névoa sobe só uma vez); derrota sem cerimônia; perfil antigo | aprovado |
| `test/equipamentos.js` (presentes com preço 0 no catálogo) | aprovado |
| `sobreposicaoUI` (21/21), `cortesUI` (0 cortes), `coroaUI`, `selosUI`, `acampamentoUI` | aprovados |
| Render real: presentes nos 3 heróis (`verificacao/campanha/presentes_nos_herois.png`); cerimônia, presentes, mapa antes/depois, loja, ilha ocupada | conferido |
| Bateria 108 partidas sem presente (`verificacao/bateria/v120/`) | 13 vitórias (= 1.19), 3 no limite, 0 erros |
| Bateria com cada presente (3 × 108) | armadura 23, amuleto 14, coroa 22 vitórias; 0 erros |
| APK 1.20 (`teste.py`: abertura, Modo Herói, loja 3D, toque, salvamento, escolta, clássico) | aprovado (o roteiro do APK não passa pela campanha; ela foi testada no navegador) |

## Problemas que restam (1.20)

- A armadura e a coroa quase dobram as vitórias do robô da bateria (13 → 23 e 22). Ele
  morre cedo, e vida/defesa desde o início pesam muito. Os valores já foram baixados uma vez.
- "Valdória · na 2.0" fica desativado até o Capítulo 2 existir.
- O tributo da ilha só é usado na 2.0.
- O passeio pela ilha teleporta os trabalhadores (a partida já acabou). Eles aparecem
  minerando, sem a caminhada.
- A cerimônia aparece só no Modo Herói. No clássico continua o resumo de sempre.

## Plano da 2.0 com os pedidos novos do jogador

- **Capítulo 2 em mapa novo**:
  - um império já estabelecido, com muralhas, portões monumentais, torres com bandeiras,
    castelo central e edifícios imperiais, de escala realmente monumental;
  - do lado de fora, **floresta com clareiras e estradas**;
  - o tributo da ilha ocupada abastece o nosso exército.
- **Vitória no Capítulo 2**: novos presentes do rei e uma **técnica de ataque nova**,
  inspirada no Suigetsu e no Mangetsu. Proposta criativa:
  - nome provisório: **"Corte da Lua Cheia"**;
  - **Corpo d'água**: o herói se desfaz em água por um instante (não recebe dano e
    atravessa inimigos) e desliza até o ponto escolhido;
  - ressurge brandindo uma **lâmina-cutelo gigante feita de água** e corta em
    **meia-lua** (arco de 120°): empurra os atingidos e os deixa *Encharcados* (lentos);
  - cada inimigo atingido "alimenta" a lâmina: um pouco de vida volta ao herói;
  - graus 1–5 como as outras técnicas, liberada para sempre ao vencer o Capítulo 2.

## Modelos Meshy que faltam

- ~~Retratos e modelo 3D do rei~~ — vêm do jogo da aldeia (Aldren, Valerius, Tharok, almirante), adaptados; ver `REAPROVEITAMENTO-ALDEIA.md`.
- Catapulta, tendas, paliçadas, estandartes, muralhas, portões e palácio também vêm da aldeia.
- Podem faltar para Valdória (2.0): catedral e mercado.
- **Variantes próprias por raridade** (opcional): espada real, armadura lendária, elmo real com crista, botas do vento — hoje são o mesmo modelo com outro acabamento.
- **Catapulta/aríete** e unidades de cerco (2.0).
- Mais **edifícios de Valdória** além dos seis do pacote (casas, mercado, quartel).
- ~~Armadura da guarda imperial e coroa do comandante~~ — já estavam no pacote e viraram os presentes da 1.20.
- **Para a 2.0 (pedidos novos):**
  - lâmina-cutelo gigante para o Corte da Lua Cheia (larga, com ponta em meia-lua);
  - portão monumental e trecho de muralha imperial;
  - catedral, mercado e palácio imperial (se o pacote da aldeia não bastar);
  - um conjunto de clareira (tocos, troncos caídos, pedras com musgo).
