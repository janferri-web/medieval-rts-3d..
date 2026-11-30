# Medieval RTS 3D — Etapa 1: Mapa "Alasca · Verão"

Jogo de estratégia medieval em tempo real, 3D, para Android (landscape), com versão web durante o desenvolvimento.
Stack: **Three.js + TypeScript + Vite**, preparado para **Capacitor**.

Esta etapa contém **somente** o cenário natural, a câmera RTS e o sistema de desempenho — sem unidades, construções ou mecânicas.

## Executar

```bash
npm install
npm run dev          # http://localhost:5173 (e IP da rede local, para testar no celular)
npm run build        # gera dist/ (estático, base relativa)
npm run preview      # serve o build em http://localhost:4173
```

**Testar no celular (rede local):** rode `npm run dev`, veja a linha `Network: http://192.168.x.x:5173/` e abra esse endereço no navegador do Android (mesma rede Wi-Fi). Gire para horizontal; o botão ⛶ ativa a tela cheia.

Qualidade gráfica: botões **Baixa / Média / Alta** no canto superior direito (salvo no aparelho) ou `?q=low|medium|high` na URL. Toque no contador de FPS para ver draw calls e triângulos.

## Controles

| Ação | Toque | PC |
|---|---|---|
| Mover o mapa | arrastar com 1 dedo (com inércia) | arrastar com o mouse / WASD / setas |
| Zoom | pinça (encaixa no nível mais próximo ao soltar) | roda do mouse (3 níveis) / `+` `-` |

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
