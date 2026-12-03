# Medieval RTS 3D — Etapa 5: Reino, construção, economia e exército

Jogo de estratégia medieval em tempo real, 3D, para Android (landscape), com versão web durante o desenvolvimento.
Stack: **Three.js + TypeScript + Vite**, preparado para **Capacitor**.

- **Etapa 1 (aprovada):** mapa natural do Alasca no verão, câmera RTS, desempenho.
- **Etapa 2 (aprovada):** personagens humanos (trabalhadores, trabalhadoras, espadachins, lanceiros) com rig e animações, ciclo completo de extração e transporte de madeira, ouro, ferro e argila, Castelo Real com área de recebimento, economia e demonstração das animações militares.

- **Etapa 3 (aprovada):** navegação, três classes de navios de guerra (caravela, nau, galeão), canhões e projéteis visíveis, impactos por superfície, incêndio e afundamento, arqueiros embarcados com flechas incendiárias, transporte de tropas, embarque/desembarque (prancha e bote a remo) e uma simulação completa de invasão naval.
- **Etapa 4 (aprovada):** mapa ampliado para oeste (aldeia maior junto ao lago, floresta de transição com caminhos de terra, pastizal andino verde com touceiras de ichu, tola e um lago natural, cordilheira ao fundo), agricultura de **batata, quinoa, cevada e fava** com estágios de crescimento e animações agrícolas, **ovelhas** com pastoreio, produção de **comida** e **lã**, e refinamentos da etapa 3.
- **Etapa 5 (atual, aguardando aprovação):** o jogo começa só com o Porto, oito trabalhadores e um cargueiro; o jogador constrói o Salão Real e o reino (casas, quartel, estábulo, mercado, universidade, ferreiro, igreja, taverna), administra impostos, satisfação, consumo, exportação e preços, recruta infantaria e cavalaria, constrói navios e pesquisa melhorias. Sem missões nem invasões automáticas.

## Como jogar (etapa 5)

- **Barra superior:** madeira, ferro, argila, ouro (caixa), alimentos, população/capacidade e satisfação; a engrenagem abre o menu (salvar, carregar, novo jogo, gráficos, FPS, tela cheia). No canto esquerdo, o número de trabalhadores disponíveis.
- **Árvore → Cortar madeira:** um trabalhador disponível corta três árvores próximas, entrega tudo e volta.
- **Mina/argila → Designar trabalhador:** cada toque designa mais um trabalhador (extração contínua).
- **Trabalhador ocupado → Recolher:** entrega o que carrega e volta disponível. **Trabalhador disponível → Construir:** escolhe o edifício, posiciona (girar, verde = válido, vermelho = inválido) e confirma; os recursos são reservados e a obra é física e progressiva.
- **Salão Real:** abas Início (população, trabalhadores, soldados, satisfação, arrecadação, impostos e consumo interno × exportação por recurso), Edifícios e Cultivos (camada de fertilidade por cultura durante o posicionamento).
- **Porto:** preços, armazém, carga, cargueiro (chegada → desembarque de moradores → carregamento → partida e venda) e estaleiro (caravela, nau, galeão).
- **Quartel/Estábulo:** recrutamento com fila, barra de progresso e cancelamento; **Mercado:** comprar/vender; **Universidade/Ferreiro:** pesquisas e melhorias permanentes.
- **Igreja/Taverna:** aumentam a satisfação do povo (+8 / +6).
- **Câmera:** painel no canto da tela — setas ▲▼ inclinam, ◀▶ giram, +/− aproximam/afastam (segure para repetir); a bússola volta ao norte.
- **Modo de teste (`?teste`):** aldeia completa com moradores trabalhando, lavouras, tropas, cavalaria, frota de guerra e recursos infinitos.
- **Tropas:** toque num soldado → Todos / Defender / Recuar / Dispensar; com tropas selecionadas, toque no mapa para marchar em formação (lanceiros na frente, espadachins no centro, arqueiros atrás, cavalaria nos flancos).

Screenshots da etapa 5 em `docs/screenshots/etapa5/`.

## Executar

```bash
npm install
npm run dev          # http://localhost:5173 (e IP da rede local, para testar no celular)
npm run build        # gera dist/ (estático, base relativa)
npm run preview      # serve o build em http://localhost:4173
```

**Testar no celular (rede local):** rode `npm run dev`, veja a linha `Network: http://192.168.x.x:5173/` e abra esse endereço no navegador do Android (mesma rede Wi-Fi). Gire para horizontal; o botão ⛶ ativa a tela cheia.

Qualidade gráfica: botões **Baixa / Média / Alta** no canto superior direito (salvo no aparelho) ou `?q=low|medium|high` na URL. Toque no contador de FPS para ver draw calls e triângulos.

## Jogabilidade (etapa 2)

- 8 trabalhadores iniciam sozinhos: 2 lenhadores, 2 no ouro, 2 no ferro, 2 na argila. A barra no topo mostra os recursos **entregues** no castelo.
- **Tocar em um personagem** seleciona (anel dourado + painel com estado). Tocar de novo desmarca.
- Trabalhador selecionado: tocar numa **árvore** ou **depósito** atribui a tarefa; tocar no chão move.
- Guerreiro selecionado: tocar no chão move (corre se for longe); o painel tem botões de demonstração (sacar, golpes, escudo/defesa, estocada, impacto, recuar, queda, levantar).

## Invasão naval (etapa 3)

Painel **⚓ Invasão naval** (canto superior esquerdo, recolhível):

- **Iniciar invasão naval / Reiniciar** — monta o cenário: frota invasora (3 caravelas, 2 naus, 1 galeão, bandeiras vermelhas com cruz) chega pelo nordeste da baía; a frota do Reino (1 nau, 2 caravelas, bandeiras azuis com pinheiro) e a guarnição em terra defendem a aldeia.
- Fases automáticas: **aproximação em formação → batalha naval → bombardeio → desembarque → invasão terrestre** (com apoio da artilharia naval). O resultado não é roteirizado: depende de alcance, recarga, manobra, incêndios e do combate corpo a corpo.
- **Pausar / 1× Normal / ¼× Câmera lenta** — escala de tempo da simulação.
- **Tocar em um navio** seleciona (anel dourado) e mostra a ficha: resistência, blindagem, tropas/arqueiros a bordo, canhões, alcance, recarga, velocidade, estado (intacto, danificado, crítico, destruído) e ordem atual.
- Screenshots da simulação em `docs/screenshots/etapa3/`.
- **Acompanhar navio** — a câmera segue o navio selecionado; **Câmera livre** devolve o controle. Todos os gestos de câmera continuam funcionando.

## Agricultura e pastoreio (etapa 4)

Painel **🌾 Campo e rebanho** (recolhível):

- **Batata / Quinoa / Cevada / Fava** — entra no modo de posicionamento: tocar no terreno mostra uma prévia discreta do campo (lote retangular de aspecto natural, com fileiras retas ao longo das curvas de nível). O jogo valida declividade, obstáculos (árvores, rochas, caminhos, água, edifícios), área mínima e, para a fava, proximidade de água. **✔ Confirmar** cria o campo; **✖ Cancelar** sai do modo.
- Com um **trabalhador selecionado**, tocar num campo o designa como agricultor: ele prepara a terra com enxada, planta/semeia, cuida, colhe com a ferramenta própria de cada cultura (sacho, foice, colheita manual) e leva cestos/sacos/feixes até o castelo. A comida só conta após a entrega.
- Estágios: preparo → plantio → mudas → intermediário → maduro → colheita → pousio → novo ciclo. **Velocidade 1× / 4× / 16×** acelera o crescimento (o fator base fica em `BALANCE.farm.growthScale`).
- **🐑 Área de pastoreio** — tocar numa área aberta define o pasto do rebanho; um trabalhador selecionado + toque no rebanho o torna **pastor** (guia, reúne, conduz entre áreas e tosquia; a lã é entregue no castelo).
- **▶ Demonstração** — cria os quatro campos em estágios diferentes, designa agricultores e um pastor.
- Console (dev): `window.__game.farmDemo()` e `window.__game.simulate(segundos)`.

### Lavouras e rebanhos (v2)

- **Tocar numa lavoura** abre um menu compacto: cultura, fertilidade, produção/hora, nível e área, trabalhadores (− / +), **Adubar** (10 de esterco, um trabalhador espalha; +15 p.p. temporários) e **Expandir** (níveis 1–3: 3 / 6 / 9 trabalhadores, prévia colorida pela fertilidade antes de confirmar).
- **Posicionar rebanho** (aba Cultivos → Rebanho): tocar no mapa mostra a pastagem colorida pela qualidade do capim; ao confirmar, 8 ovelhas chegam pela trilha. O primeiro rebanho é gratuito; até 3.
- **Tocar no rebanho**: ovelhas, qualidade do pasto, saúde, lã/leite/esterco por hora, pastores (− / +), **Expandir pastagem** (10 / 20 / 30 ovelhas; 2 / 4 / 6 pastores), **Melhorar pastagem** e **Comprar ovelhas**.
- Os pastores conduzem, tosquiam, ordenham e recolhem esterco, levando tudo ao Salão Real (ou ao Porto). Leite é comida e pode ser exportado; esterco serve para adubar.
- **Diversidade alimentar**: 2 / 3 / 4 / 5 alimentos (batata, quinoa, cevada, fava, leite) dão +5 / +10 / +15 / +20 de satisfação.
- Novas pesquisas na Universidade: Seleção de reprodutores, Técnicas de pastoreio, Manejo sanitário, Técnicas de tosquia.

Screenshots da etapa 4 (13 vistas × 3 zooms) em `docs/screenshots/etapa4/`; desempenho medido em `docs/PERFORMANCE.md`.

### Seleção militar (toque, paisagem)

- **Botão de seleção** (canto inferior esquerdo, aparece quando há tropas): ative, pressione o terreno e arraste para abrir um círculo; ao soltar, as tropas dentro dele são selecionadas e o modo se encerra. Dois dedos cancelam o círculo e voltam a controlar a câmera.
- **Barra inferior**: retratos das classes com quantidades — toque seleciona só a classe; o primeiro botão seleciona o grupo inteiro de novo. Também: Defender, Recuar e Desmarcar.
- **Esquadrões 1–3**: toque seleciona; toque duplo centraliza a câmera; toque longo salva/soma a seleção atual ou limpa.
- **Toque duplo num soldado**: seleciona os soldados próximos da mesma classe. Com tropas selecionadas, toque no terreno = mover; toque num inimigo = atacar.

## Arco 1 — Os Senhores da Tempestade
- Explore a floresta a oeste: Valerius avisa quando a aldeia bárbara de Tharok é descoberta. Entrar no território ou atacar a tribo declara guerra; as lâminas elétricas dos bárbaros atordoam e o aço comum quase não as fere.
- Após a derrota, pesquise **O Segredo da Tempestade** na Universidade, afaste os lobos que guardam a mina de Aeralita, extraia 20 de Aeralita e pesquise **Metalurgia dos Ventos**. No Ferreiro (aba Ventos): Espada (+25%), Escudo (−40% elemental) e Armadura (−50% atordoamento).
- Vença Tharok: ele se rende, a tribo vira aliada permanente (minas e recursos abertos, reforços automáticos quando o reino é atacado) e entrega **Kael, Mestre da Tempestade**. O raio é exclusivo dos heróis; o **Pergaminho do Raio** acelera a energia de Kael.

## Heróis — Kael
- Toque em Kael para dar ordens (defender, patrulhar, seguir esquadrão, atacar, manter posição, voltar ao Salão) ou autorizar a Fúria Celestial. O botão com o retrato alterna entre a câmera estratégica e o **modo guerreiro** (terceira pessoa); o jogo nunca pausa.
- Modo guerreiro: joystick à esquerda, botões à direita (Atacar — combo de 3 golpes, Defender — gasta fôlego, Esquivar, Lâmina da Tempestade, Investida Relâmpago, Fúria Celestial — segurar e arrastar para mirar). Arrastar numa área livre gira a câmera. PC: WASD, J, K, Espaço, 1/2/3, Esc.
- Derrotado, Kael fica incapacitado e se recupera no Salão Real. Valores em `src/heroes/HeroConfig.ts`.
- Teste: `?teste` começa com Kael pronto numa arena de treino; toque no retrato para lutar contra ondas de inimigos. O painel "Heróis" tem arenas com 4 a 22 inimigos.
- Ignorar a ameaça traz incursões cada vez maiores. Conselhos ficam na aba Conselho do Salão Real.
- Teste rápido: `?teste` abre uma vila desenvolvida com o painel "Arco 1" (atalhos de etapa).

## Controles

| Ação | Toque | PC |
|---|---|---|
| Mover o mapa | arrastar com 1 dedo (com inércia) | arrastar com o mouse / WASD / setas |
| Zoom | pinça (encaixa no nível mais próximo ao soltar) | roda do mouse (3 níveis) / `+` `-` |
| Girar a câmera | torcer com dois dedos, ou botões ⟲ ⟳ | botão direito arrastando na horizontal / `Q` `E` |
| Inclinar a câmera | deslizar dois dedos juntos para cima/baixo | botão direito arrastando na vertical |
| Voltar à vista padrão (norte) | botão da bússola (N) | botão da bússola (N) |

O zoom é centralizado no ponto do gesto/cursor; a câmera é limitada à área jogável e nunca atravessa o terreno nem as copas (dissolve suave de objetos muito próximos).

## O que foi implementado

- **Mapa procedural determinístico** (1024 × 576 m desde a etapa 4; área jogável = aldeia 320 × 320 m + região andina 410 × 464 m a oeste): floresta boreal, campo aberto amplo para a futura aldeia, lago irregular com ilha, colinas florestadas na borda.
- **Terreno PBR**: 5 materiais (grama, solo de floresta, granito, cascalho/areia, lama) em *texture arrays*, mistura por altura, normal maps, rugosidade e AO por camada, anti-repetição por amostragem rotacionada, variação macro, margem molhada.
- **Árvores procedurais** (espruce-branco, espruce-negro, mudas, bétula-de-papel, álamo-tremedor) com 3 LODs, cards de folhagem com normais volumétricas, AO por vértice, translucidez, vento, variação por instância (escala, inclinação, tonalidade).
- **Vegetação rasteira**: gramíneas, epilóbio (fireweed), tremoço, flores silvestres, samambaias, corniso-anão, arbustos, juncos — com fade por distância.
- **Rochas** irregulares (facetadas, triplanar, musgo), **troncos caídos**.
- **Água**: cor por profundidade, transparência no raso, ondulações animadas, reflexo do céu (IBL) e reflexo planar (perfil Alto), espuma suave.
- **Iluminação**: sol + IBL do céu procedural, sombras ajustadas à área visível, sombras de nuvens em movimento, neblina atmosférica leve.
- **Desempenho**: instancing por chunk com culling e LOD, atualização incremental dos buffers, 3 perfis de qualidade (resolução, MSAA, sombras, densidade, distâncias de LOD, reflexo, texturas).
- **Preparação para o futuro**: `WorldMap` com tipos de terreno, máscara de caminhabilidade e registro de recursos (madeira, pedra).

Veja `CLAUDE.md` (diretrizes) e `docs/ASSETS.md` (origem dos assets). Screenshots em `docs/screenshots/`.
