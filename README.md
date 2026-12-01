# Medieval RTS 3D — Etapa 3: Guerra naval e invasão

Jogo de estratégia medieval em tempo real, 3D, para Android (landscape), com versão web durante o desenvolvimento.
Stack: **Three.js + TypeScript + Vite**, preparado para **Capacitor**.

- **Etapa 1 (aprovada):** mapa natural do Alasca no verão, câmera RTS, desempenho.
- **Etapa 2 (aprovada):** personagens humanos (trabalhadores, trabalhadoras, espadachins, lanceiros) com rig e animações, ciclo completo de extração e transporte de madeira, ouro, ferro e argila, Castelo Real com área de recebimento, economia e demonstração das animações militares.

- **Etapa 3 (atual):** navegação, três classes de navios de guerra (caravela, nau, galeão), canhões e projéteis visíveis, impactos por superfície, incêndio e afundamento, arqueiros embarcados com flechas incendiárias, transporte de tropas, embarque/desembarque (prancha e bote a remo) e uma simulação completa de invasão naval.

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

- **Mapa procedural determinístico** (576 × 576 m, área jogável 320 × 320 m): floresta boreal, campo aberto amplo para a futura aldeia, lago irregular com ilha, colinas florestadas na borda.
- **Terreno PBR**: 5 materiais (grama, solo de floresta, granito, cascalho/areia, lama) em *texture arrays*, mistura por altura, normal maps, rugosidade e AO por camada, anti-repetição por amostragem rotacionada, variação macro, margem molhada.
- **Árvores procedurais** (espruce-branco, espruce-negro, mudas, bétula-de-papel, álamo-tremedor) com 3 LODs, cards de folhagem com normais volumétricas, AO por vértice, translucidez, vento, variação por instância (escala, inclinação, tonalidade).
- **Vegetação rasteira**: gramíneas, epilóbio (fireweed), tremoço, flores silvestres, samambaias, corniso-anão, arbustos, juncos — com fade por distância.
- **Rochas** irregulares (facetadas, triplanar, musgo), **troncos caídos**.
- **Água**: cor por profundidade, transparência no raso, ondulações animadas, reflexo do céu (IBL) e reflexo planar (perfil Alto), espuma suave.
- **Iluminação**: sol + IBL do céu procedural, sombras ajustadas à área visível, sombras de nuvens em movimento, neblina atmosférica leve.
- **Desempenho**: instancing por chunk com culling e LOD, atualização incremental dos buffers, 3 perfis de qualidade (resolução, MSAA, sombras, densidade, distâncias de LOD, reflexo, texturas).
- **Preparação para o futuro**: `WorldMap` com tipos de terreno, máscara de caminhabilidade e registro de recursos (madeira, pedra).

Veja `CLAUDE.md` (diretrizes) e `docs/ASSETS.md` (origem dos assets). Screenshots em `docs/screenshots/`.
