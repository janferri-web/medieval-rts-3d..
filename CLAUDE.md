# CLAUDE.md — Diretrizes permanentes do projeto

Jogo de estratégia medieval em tempo real, 3D, inspirado visualmente em *Age of Empires III: Definitive Edition*.
Plataforma principal: **Android (landscape)** via Capacitor. Durante o desenvolvimento: versão web (Vite).

## Regras de escopo
- O desenvolvimento é **progressivo e aprovado por etapas**. Etapa atual: **1 — mapa, ambiente, câmera e desempenho**.
- **Não** implementar personagens, construções, coleta, combate, IA ou pathfinding antes da aprovação explícita do mapa.
- Não gerar APK sem pedido explícito. Não executar `npx cap add android` sem pedido.
- Não reutilizar assets proprietários (Age of Empires ou outros). Somente assets próprios/procedurais ou com licença compatível (CC0 etc.), registrando a origem em `docs/ASSETS.md`.

## Direção de arte
- Realismo natural com proporções reais (abeto-branco 10–20 m, humano ~1,8 m). Nada de estética de maquete, LEGO, cartoon ou low-poly evidente.
- Árvores nunca como cones simples: usar cards de folhagem com textura alfa, normais volumétricas, AO por vértice, variação por instância.
- Terreno contínuo e ondulado, misturas graduais por altura (height blending), normal maps, sem repetição visível.
- Cores naturais, sem saturação exagerada; sem filtros cinematográficos que prejudiquem a leitura do jogo.
- Não "resolver" nitidez com sharpening: corrigir na fonte (mipmaps, anisotropia, resolução, alpha coverage).

## Stack e comandos
- Three.js (WebGL2) + TypeScript (strict) + Vite. Capacitor configurado em `capacitor.config.ts` (webDir `dist`).
- `npm run dev` — servidor de desenvolvimento (acessível na rede local, `--host`).
- `npm run build` — typecheck + build de produção em `dist/` (base relativa `./`).
- `npm run textures` — regenera todas as texturas procedurais em `public/textures/` (determinístico).
  Parcial: `npx tsx scripts/textures/generate.ts terrain rock` / `foliage` / `bark` / `water` / `noise`.
- `npm run screenshots -- <url> <pasta> <low|medium|high>` — capturas nos 3 níveis de zoom + log do console (Playwright).

## Arquitetura (src/)
- `core/` — `Game` (loop e orquestração), `Quality` (perfis baixa/média/alta — **todo orçamento gráfico vem daqui**), `Assets` (carregamento; texture arrays decodificadas sem pré-multiplicação).
- `world/` — dados lógicos, independentes da renderização: `MapConfig` (layout do mapa), `MapGenerator` (relevo, máscaras, splat), `WorldMap` (altura, tipos de terreno, caminhabilidade, **recursos**), `Grid`.
- `render/` — terreno, água, céu, iluminação, materiais (`patchMaterial`: vento, fade, sombras de nuvens), `InstancedLayer` + `ChunkGrid` (culling por chunk, LOD, buffers incrementais).
- `vegetation/` — geradores procedurais (árvores com 3 LODs, plantas, rochas, troncos) e distribuição (`VegetationSystem`).
- `camera/`, `input/` — câmera RTS (3 níveis de zoom, pinça ancorada, limites) e entrada unificada toque/mouse/teclado.
- `ui/` — HUD mínimo, tela de carregamento.
- `scripts/textures/` — geração offline (Node + sharp) das texturas.

## Convenções
- Unidades em metros; Y para cima; **-Z = norte** (topo da tela). Sol vindo de oeste-noroeste.
- Tudo determinístico a partir de sementes (`MAP.seed`, `RNG`). Nunca usar `Math.random()` na geração do mapa.
- Patches de shader via `replaceChunk` (falha explicitamente se o chunk do three mudar). Ao atualizar o three, rodar o jogo e verificar o console.
- Uniforms globais (tempo, vento, nuvens) em `render/GlobalUniforms.ts`, compartilhados por referência.
- Novos objetos em grande quantidade **devem** usar `InstancedLayer` (com LODs) — nunca `Mesh` individual por objeto.
- Sistemas futuros (unidades, construções, IA, pathfinding) devem ler/escrever `WorldMap` (tipos de terreno, `walkable`, `resources`) e não a cena.
- Comentários e textos de interface em português.

## Desempenho (metas)
- 60 FPS em aparelhos potentes; ≥ 30 FPS estáveis em intermediários (validar em hardware real).
- Orçamento de referência: < 150 draw calls; triângulos dependem do zoom (ver HUD → toque no FPS).
- Vegetação rasteira não projeta sombra (exceto samambaias/arbustos). Sombras ajustadas à área visível.
- Não sacrificar a qualidade dos objetos próximos da câmera; reduzir primeiro o que está distante.

## Validação obrigatória a cada alteração visual
1. `npm run build` sem erros de tipo.
2. Rodar o jogo e verificar console sem erros.
3. Capturar screenshots nos três níveis de zoom e avaliar texturas, árvores, transições e água.
