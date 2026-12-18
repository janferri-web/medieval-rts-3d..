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

## 2.0 — Etapas 7–13: Capítulo 2, a Guerra Imperial de Valdória (`GUERRA`, `LUA`)

### Mapa e cidade (Etapa 7)
- Mapa novo de 641 × 641 m (`public/08_Valdoria/`): floresta com clareiras, estradas,
  dois povoados, planície e fosso. Gerado por `tools/valdoria-mapa.mjs`.
- Cidade murada (`src/valdoriaView.js`), inspirada no Castillo de la Mota, Javier,
  Bodiam e Santa Sofia: muralha de tijolo com talude de pedra, torres redondas com
  bandeiras da águia, três portões monumentais com grade, menagem, catedral com rosácea,
  basílica com cúpula e minaretes, mercado, fonte, jardins e casario.
- LOD: casas de enfeite detalhadas só a até 48 m do ponto olhado (máx. 14 por tipo).

### Guerra automática em 5 fases (Etapa 8)
Chegada → Campos exteriores → Avanço imperial → Entrada na cidade → Conquista imperial.
- **Muitos soldados e atividade constante:** o rei chega com 30 soldados, mantém 45 em
  campanha e recebe 8 a cada 70 s (10 no cerco). O império tem guarnição de 24 (até 28)
  que faz rondas pelo palácio, portões e quartel, 6 guardas que rondam cada povoado e
  legiões de 6–7 que saem pelos portões (até 16–22 fora).
- O exército do rei marcha em formação (fileiras de 8) para os campos, escolta as
  catapultas (só da IA), junta diante da brecha e entra em **onda**
  ("Todos juntos: ao palácio!"). Com a cidade aberta, as legiões recuam para o palácio.
- Torres da muralha miram a tropa; no herói, metade do dano. O herói recebe −20% de dano
  na guerra; o rei avisa "Recue! As torres te alcançam." e "Recue e se cure!".
- O jogador controla só o herói. A queda do palácio (6000 PV) vence; a morte do herói
  perde a batalha, sem apagar nada da campanha.

### Missões, progresso e vitória (Etapas 9–11)
- Uma missão por vez (socorro, acampamento, reforços, povoado, fera, joia, frente,
  catapultas), com ícone e texto curto; o cartão da guerra mostra fase, 5 marcas e barra.
- O herói começa o Capítulo 2 em nível intermediário; o Capítulo 1 nunca precisa ser
  refeito.
- Vitória com o herói: cerimônia "O império caiu" (+200 pontos, nível, Corte da Lua
  Cheia e a Moldura da águia), uma vez só por partida.

### Corte da Lua Cheia
Avanço como corpo de água (imune), dano em quem é atravessado, corte em meia-lua de 120°
com o cutelo de água, empurrão, atordoamento, *Encharcado* (−30% de velocidade, +15% de
dano do próximo corte) e cura por inimigo atingido (até 6). Recarga 14 s → 10,8 s em
5 graus. Botão próprio no modo herói e cartão nas habilidades.

### Correções importantes desta etapa
- Soldados presos diante da brecha (laço de ordens): causava as guerras travadas na fase 5.
- Joia de reparo que derrubava o palácio imperial para 1750 PV.
- APK: a política de segurança bloqueava WebAssembly (decodificador dos modelos de
  Valdória); liberado `'wasm-unsafe-eval'`.

## Testes executados (2.0)

| Teste | Resultado |
|---|---|
| `npm test` (inclui `test/lua.js`) | passou |
| Bateria do Capítulo 2, `node test/guerra.js --seeds 7` (105 partidas) | 99 vitórias, 5 derrotas (3 no plano imprudente de cercar o portão sozinho), 1 no limite, 0 erros, 0 invasões antes da brecha |
| Bateria do Capítulo 1, `node test/bateria.js --seeds 8` (216 partidas) | idêntica à versão anterior, partida a partida |
| `test/valdoriaUI.py` (844×390 e 568×320) | passou; catapultas em posição e brecha renderizadas |
| `test/luaUI.py` | passou; botão sem sobreposição, corte, Encharcado, cartão e cerimônia |
| `test/desempenhoValdoria.py`, `test/batalhaValdoria.py` | ver `verificacao/desempenho/valdoria.json` e `verificacao/guerra/` |
| `android-elementos/teste.py` no APK 2.0.0 | Capítulo 1 passou; o passo do Capítulo 2 falhou por erro do próprio teste (ver 2.0.1) |

Medição de desempenho no SwiftShader (CPU): serve para comparar cenas, não é o FPS do
celular. Diante do palácio: 4,2 mi → 1,4 mi triângulos. Batalha com ~60 soldados na tela:
2 mi → 1,0–1,2 mi triângulos e 930 → ~400 chamadas de desenho.

## Problemas que restam (2.0)
- FPS real no celular não medido (sem aparelho aqui).
- O exército sozinho vence a guerra em ~14 min; com o herói, em 8–10 min. Se quiser mais
  desafio, dá para endurecer o império por dificuldade.
- A catedral, o mercado e as casas da cidade são procedurais ou do pacote da aldeia.

## 2.0.1 — Apoio na guerra: catapultas na escolta e acampamentos de guerra (`GUERRA.apoio`, `GUERRA.acampamento`)

### Catapultas de apoio (pedidas na Escolta)
- Só na Guerra Imperial a janela da Escolta mostra uma faixa "Catapultas de apoio" acima
  dos soldados (− / + até 2). Dá para confirmar só catapultas, só soldados ou os dois.
- O rei manda as catapultas do acampamento (ou da base avançada, se houver). Elas
  seguem 9 m atrás do herói, lado a lado.
- Alvo: o grupo imperial mais cheio perto do herói (até 26 m); sem soldados, o
  edifício ao alcance (torre → portão → quartel → … → palácio).
- A pedra voa 1,6 s e cai em área (raio 3,6 m): 60 de dano por soldado (menos se ele
  estiver defendendo); 110 por edifício (metade no palácio).
- Dispensar tira as catapultas do campo na hora. Perdida em combate, a nova só vem
  depois de 90 s. Nunca há mais do que o pedido (máx. 2), e elas não contam como a
  coluna de cerco do rei (missão "Proteger as catapultas" continua só com a coluna).

### Acampamentos de guerra
- O botão Acampar funciona na guerra com regras próprias: até 300 m da aldeia (em vez
  de 175), nunca a menos de 45 m da muralha (fora do alcance das torres), custo de
  guerra 70 madeira + 40 alimento, e o destacamento sai dos soldados mais perto da obra
  (largando as ordens da frente; a escolta da coluna e a onda do assalto ficam).
- Se o destacamento morre antes do fim da obra, o rei manda outro em 15 s.
- Pronto, vira **base avançada**: os comboios de reforço e as catapultas de apoio se
  reúnem lá, e o herói se cura mais rápido perto (regra do acampamento).
- A missão "Erguer acampamento" agora aponta para um lugar possível: 165 m antes do
  portão mais perto, 16 m ao lado da estrada. Antes ela apontava para clareiras fora do
  alcance do acampamento e **nunca era concluída** (0 de 105 partidas).

### Testes executados (2.0.1)

| Teste | Resultado |
|---|---|
| `npm test` (inclui o novo `test/guerraApoio.js`) | passou |
| `test/guerraApoio.js` | 2 catapultas seguem a 14 m; as duas atiram juntas e as 2 pedras acertam os 3 do grupo (2 × 60 = 120 de dano cada) e não o que está fora do raio; torre −110; nunca mais que o pedido; dispensa some na hora; perdida volta só após 90 s; acampamento de guerra pronto em 38 s; reforços e apoio saem da base avançada; missão do acampamento paga uma vez |
| `test/guerraApoioUI.py` (844×390 e 568×320) | passou, 0 erros; faixa da catapulta dentro da tela, limite 2, confirmar só catapultas, catapultas seguindo, pedra e poeira, Acampar pelo toque, base pronta, apoio saindo dela. Imagens em `verificacao/apoio/` |
| Bateria do Capítulo 2, 105 partidas (Proteger a coluna e Cerco ao portão pedem 2 catapultas) | 102 vitórias, 2 derrotas, 1 no limite, 0 erros, 0 invasões antes da brecha; 612 pedras de apoio; 7 acampamentos de guerra, missão concluída em 6 partidas |
| Bateria do Capítulo 1, `node test/bateria.js --seeds 8 --out` (216 partidas) | idêntica à versão anterior, partida a partida (JSON comparado) |
| `android-elementos/teste.py` no APK 2.0.1 (versionCode 28) | passou: Capítulo 1 inteiro e Capítulo 2 (Valdória abre, modelos carregados, faixa das catapultas na escolta, pedido guardado: "1 em campo"), 0 erros. O passo do Capítulo 2 usava `inspectGame`, que só existe no modo de desenvolvimento; agora usa só a página |

## 2.1 — Combate de Lâmina (`LAMINA`, `src/laminaFX.js`)

Inspirado no ritmo dos jogos de ação em terceira pessoa que o jogador enviou em vídeo:
só as **mecânicas** (velocidade, cadeia, recuo, esquiva, aparar). Nenhum nome,
personagem ou arte desses jogos. Vale para o herói de espada controlado pelo jogador
(Aurel e Kaelen, e Elara quando está com a espada). Heróis rivais e soldados seguem
as regras antigas.

### Regras (simulação)
- **Cadeia de 3 cortes**: 0,55 s / 0,55 s / 0,85 s entre eles (antes 1–1,25 s).
  O dano por corte cai (50% / 50% / 85%), e o dano por segundo fica ~27% maior.
  O contato cai sempre num passo da simulação, então o dano coincide com a animação.
- **Investida**: com o alvo a menos de 6 m, o herói avança 2,2× mais rápido até ele.
- **Recuo**: cada corte empurra o alvo (0,45 m / 0,45 m / 2 m; metade em heróis),
  em passos de 25 cm. Nunca atravessa obstáculo, árvore ou muralha.
- **Desequilíbrio**: o 3º corte e o contra-golpe deixam o alvo parado 0,6 s (0,3 s em herói).
- **Série**: acertos seguidos (até 2,6 s entre eles) somam "N golpes", com títulos
  em 10 (Feroz!), 20 (Implacável!) e 35 (Lendário!).
- **Esquiva**: 2 cargas (cada uma recarrega em 2,6 s), 5,5 m em 0,26 s.
  - Esquiva perfeita: se um golpe ia acertar nos próximos 0,35 s, ele passa em
    branco e o próximo corte vira contra-golpe (desequilibra e empurra mais).
- **Aparar**: guarda erguida no instante do golpe desequilibra o atacante por 1 s
  e o empurra 1,6 m. A guarda comum só o afasta 0,6 m.

### Na tela (não mudam regras)
- Arco crescente em cada corte: claro nos dois primeiros; vermelho e largo no 3º e
  no contra-golpe.
- Clarão, faíscas, gotas de sangue e o risco do corte sobre o alvo.
- Estrelas sobre quem ficou desequilibrado.
- **Pausa de impacto**: 0,05 s em cada acerto e 0,1 s no corte final e no aparar.
- **Câmera lenta** de 0,45 s (35%) na esquiva perfeita e no aparar.
- Tremor curto de câmera no corte final.
- Rastro de imagens-fantasma e poeira na esquiva.
- Contador "N golpes · título" à direita, abaixo do relógio.
- Dois pontos no botão Esquiva mostram as cargas prontas.

### Testes executados (2.1)

| Teste | Resultado |
|---|---|
| `npm test` (inclui o novo `test/lamina.js`; `impulso`, `coroa` e `selos` ajustados às regras novas) | passou |
| `test/lamina.js` | 16 cortes em 10 s (antes 8), dano 127% do antigo, recuo 12,8 m sem atravessar obstáculo em 15 s; rival com 8 golpes, sem lâmina nem recuo; 2 cargas de esquiva (a 3ª só após 2,03 s); esquiva perfeita anula 300 de dano e dá contra-golpe com desequilíbrio; aparar: atacante parado 1 s e empurrado 1,5 m, guarda comum 0,5 m |
| `test/laminaUI.py` (844×390 e 568×320, navegador real) | passou, 0 erros. Arcos dos 3 cortes (o 3º vermelho), sangue, pausa de impacto nos acertos, "10 golpes · Feroz!" sem cobrir minimapa nem botões, rastro da esquiva, carga gasta no botão, esquiva perfeita em câmera lenta sem dano, aparar com choque. Imagens em `verificacao/lamina/` |
| Bateria do Capítulo 2, 105 partidas | 99 vitórias, 5 derrotas, 1 no limite, 0 erros, 0 invasões (2.0.1: 102 / 2 / 1). As derrotas a mais são do plano "Cerco ao portão" (4) |
| Bateria do Capítulo 1, 216 partidas | 0 erros nas duas versões; 29 vitórias contra 27 na 2.0.1. As partidas mudam onde o robô pilota o herói (era esperado); o plano "Sem comandos" ficou igual |
| `android-elementos/teste.py` no APK 2.1.0 (versionCode 29) | passou, 0 erros; inclui esquiva no APK com 1 carga restante |

### Problemas que restam (2.1)
- Os arcos e o rastro são desenhados na camada 2D. Golpes com animação própria
  (captura de movimento) ficariam melhores; ver Meshy abaixo.
- Desempenho (FPS) no aparelho não foi medido; o teste roda em GPU simulada.
- No "Cerco ao portão" a bateria teve 4 derrotas em 21 (antes 1–2). O recuo afasta os
  defensores do herói-robô, que corre mais atrás deles.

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
- **Para a 2.1 (combate):** animações novas do herói de espada (cortes rápidos 1-2-3,
  corte giratório final, esquiva lateral/rolamento curto, aparar com faísca, reação de
  desequilíbrio dos soldados). Hoje o combate reaproveita os clipes `crownCut1–3`.
