# PROGRESSO — Lâmina: Jornada Samurai

RPG de ação em terceira pessoa num Japão feudal fictício, construído sobre o combate do Lâmina
(movimentação, golpes, aparo, esquiva, postura, chefes). Navegador (Vite + three.js), joga no celular
na horizontal. Arquivo mantido a cada etapa: o que foi feito, o que falta e como rodar.

## Como rodar

```bash
cd coroas
npm install
npx vite                    # abre /lamina.html → «Jornada: Floresta dos Antigos»
npm test                    # testes da simulação (inclui test/duelo.js e test/jornada.js)
npx vite build -c vite.lamina.config.js   # gera dist-lamina/ (o artefato jogável)
```

## Método (dos dois pedidos juntos)

- Etapas pequenas; cada ferramenta de código aberto entra uma por vez e o jogo é rodado e testado
  depois de cada uma.
- Reaproveitar o que já funciona (combate, animações, chefes); nada funcional é trocado sem motivo.
- Módulos independentes: dados de armas/armaduras/técnicas, equipamento, regiões, kits visuais.
- Referências (Ghost of Tsushima, Sekiro, Onimusha, Dark Souls) só como conceito: nada de copiar
  personagens, mapas, interfaces ou modelos. Nomes e desenhos próprios.

## Ferramentas de código aberto

| Repositório | Uso aqui | Situação |
|---|---|---|
| [FastNoise Lite](https://github.com/Auburn/FastNoiseLite) (MIT, versão JS) | relevo, biomas, variação da vegetação | etapa 2 |
| [Recast Navigation](https://github.com/recastnavigation/recastnavigation) via [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) (MIT) | malha de navegação: inimigos andam pela floresta sem ficar presos | etapa 4 |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT, versão JS/WASM) | simplificação de malhas para níveis de detalhe (árvores, construções) | etapa 6 |
| [Jolt Physics](https://github.com/jrouwe/JoltPhysics) via [JoltPhysics.js](https://github.com/jrouwe/JoltPhysics.js) (MIT) | física complementar: objetos que caem e quebram | etapa 7 |
| [Effekseer](https://github.com/effekseer/Effekseer) | não usado: o runtime web precisa de efeitos feitos no editor (.efk); os efeitos são do `fx.js` | — |
| [Wicked Engine](https://github.com/turanszkij/WickedEngine), [ozz-animation](https://github.com/guillaumeblanc/ozz-animation) | não usados: são C++ (o jogo é web); a animação é o sistema próprio de poses e clipes | — |
| [Terrain3D](https://github.com/TokisanGames/Terrain3D), [Voxel Tools](https://github.com/Zylann/godot_voxel) | não usados: são do Godot; o terreno é próprio, com FastNoise Lite | — |
| [Material Maker](https://github.com/RodZill4/material-maker) | não usado: é um programa de desktop; os materiais vêm das texturas PBR do projeto e de texturas geradas em código | — |

## Etapas

1. **Base** — o projeto abre e roda; combate, chefes e testes funcionando. ✅
2. **Armas, fôlego e carga** — cada espada com dados próprios (peso, comprimento, equilíbrio, dano,
   postura, alcance, defesa, impacto, especial, raridade, valor); tempos de golpe saindo de curvas
   de inércia; fôlego para golpes, corrida, esquiva, pulo e guarda; carga total afetando a mobilidade
   em combate. *(em andamento)*
3. **Terreno da Floresta dos Antigos** (FastNoise Lite) — relevo com altitude real, rio, trilhas,
   platôs dos doze locais, barreiras naturais. *(em andamento)*
4. **Kits visuais** — arquitetura japonesa, vegetação, água; integração na região. *(em andamento)*
5. **Jornada** — encontros, mini-chefe da ponte, acampamento, chefe do dojo, recompensas no chão,
   inventário (examinar, comparar, equipar), santuários de descanso, derrota volta ao descanso,
   pergaminhos de técnicas.
6. **Navegação dos inimigos** (Recast) e **otimização** (meshoptimizer).
7. **Física complementar** (Jolt).
8. Próximas regiões (vale de arrozais, castelo nas montanhas, região nevada).

## Feito

- Combate base, arco, elementos, golpes com pulo, três chefes de desafio (Névoa, Dunas, General
  Silencioso).

## Falta / limitações conhecidas

- Não há modelo 3D de samurai: o herói usa o modelo atual (Kael) com katanas novas; um modelo próprio
  de samurai pode substituir depois sem mudar o código.
- Sons de combate seguem desligados (pedido anterior).
