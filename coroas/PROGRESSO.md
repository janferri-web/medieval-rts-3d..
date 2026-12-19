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

Do método dos "10 repositórios grátis": uma ferramenta por vez, testada antes da próxima, e só o que
roda no navegador. O que não serve para um jogo web está registrado com o motivo.

| Repositório | Uso aqui | Situação |
|---|---|---|
| [FastNoise Lite](https://github.com/Auburn/FastNoiseLite) (MIT, versão JS) | relevo, biomas, variação da vegetação e das margens | ✅ usado (`jornada/terreno.js`, `regioes/floresta.js`) |
| [Recast Navigation](https://github.com/recastnavigation/recastnavigation) / [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) (MIT) | malha de navegação | não usado: a região é um campo de alturas; uma grade de 0,5 m com A* em 8 direções e corte de cantos (`jornada/navegacao.js`) resolve contornar troncos, casas e paliçada, roda nos testes do Node sem WASM e não pesa na carga |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT) | simplificação para LOD | não usado ainda: a vegetação já tem LOD próprio e corte por distância; fica para quando houver modelos importados pesados |
| [Jolt Physics](https://github.com/jrouwe/JoltPhysics) / [JoltPhysics.js](https://github.com/jrouwe/JoltPhysics.js) (MIT) | física complementar | não usado: a simulação é determinística e testada no Node; física de corpos rígidos entraria só como efeito visual (objetos quebrando) |
| [Effekseer](https://github.com/effekseer/Effekseer) | não usado: o runtime web precisa de efeitos feitos no editor (.efk); os efeitos são do `fx.js` | — |
| [Wicked Engine](https://github.com/turanszkij/WickedEngine), [ozz-animation](https://github.com/guillaumeblanc/ozz-animation) | não usados: são C++ (o jogo é web); a animação é o sistema próprio de poses e clipes | — |
| [Terrain3D](https://github.com/TokisanGames/Terrain3D), [Voxel Tools](https://github.com/Zylann/godot_voxel) | não usados: são do Godot; o terreno é próprio, com FastNoise Lite | — |
| [Material Maker](https://github.com/RodZill4/material-maker) | não usado: é um programa de desktop; os materiais vêm das texturas PBR do projeto e de texturas geradas em código | — |

## Etapas

1. **Base** — o projeto abre e roda; combate, chefes e testes funcionando. ✅
2. **Armas, fôlego e carga** — cada espada com dados próprios (peso, comprimento, equilíbrio, dano,
   postura, alcance, defesa, impacto, especial, raridade, valor); tempos de golpe saindo de curvas
   de inércia; fôlego para golpes, corrida, esquiva, pulo e guarda; carga total mudando a esquiva,
   a corrida e a recuperação do fôlego. ✅
3. **Terreno da Floresta dos Antigos** (FastNoise Lite) — relevo, rio, riacho, cachoeira, trilhas,
   os doze locais, penhascos e barreiras naturais. ✅
4. **Kits visuais** — arquitetura japonesa (templo, torii, ponte arqueada, casas, paliçada, dojo,
   santuários, lanternas), vegetação instanciada com vento (cedros, pinheiros, bordos vermelhos,
   bambu, samambaias, capim), água (rio, riacho, cachoeira, respingos), trajes japoneses para cada
   tipo de inimigo e para o herói. ✅
5. **Jornada** — encontros com inimigos dormentes (cone de visão, assassinato pelas costas),
   mini-chefes com recompensa no chão, inventário (examinar, comparar, equipar), santuários de
   descanso (cura, ponto de retorno, grupos não vencidos voltam inteiros ao posto), morte volta ao último santuário, pergaminhos
   de técnicas que liberam golpes. ✅
6. **No navegador** — câmera com colisão no relevo e nas paredes, efeitos na altura do chão, HUD de
   fôlego, aviso de interação, nome do lugar, minimapa, bolsa e mapa, botões de toque. ✅
7. Próximas regiões (vale de arrozais, castelo nas montanhas, região nevada).

## Feito

- Combate base, arco, elementos, golpes com pulo, três chefes de desafio (Névoa, Dunas, General
  Silencioso).
- **A Floresta dos Antigos**, 12 locais: Caminho dos Cedros, Riacho das Pedras, Ponte do Ronin,
  Templo Budista Abandonado, Clareira dos Guerreiros, Bosque de Bambu, Cachoeira Sagrada, Gruta dos
  Ancestrais, Aldeia Abandonada, Acampamento dos Mercenários, Escadaria dos Espíritos, Dojo das Folhas
  Vermelhas.
- **Inimigos com visual e jeito de lutar próprios**: bandido (chuta), lanceiro bandido e ashigaru
  (lança, estocada vermelha), arqueiro (mantém distância, mira com brilho e atira; flecha se defende
  com a guarda), shinobi (kunai, some na fumaça e reaparece pelas costas), brutamontes (kanabō,
  armadura), samurai (guarda e contra-ataque).
- **Mini-chefes e chefe**: Ronin da Ponte, Monge Guardião (naginata, giro baixo vermelho), Mestre
  Ancestral (fantasma; lâmina de energia vermelha que atravessa troncos, fumaça), Comandante Kurogane
  (golpe no chão em área, chama reforços), General Silencioso no dojo (chefe da região).
- **Recompensas**: Katana do Salgueiro, Golpe do Clarão, Garras Gêmeas, Quebra-Elmos, Lâmina do
  Silêncio; itens espalhados (wakizashi, vestes, pergaminhos, ervas, moedas).
- Robô de testes atravessa a região inteira (todos os encontros, todos os locais, itens e técnicas)
  nos testes do Node e no navegador.

## Controles da jornada

- `G` (ou direcional para a esquerda / botão **Usar**): pegar item, ler pergaminho, descansar no santuário.
- `I`, `B` ou `M` (direcional para a direita / botão **Bolsa**): bolsa e mapa. Na bolsa: setas
  escolhem, `Enter` equipa, `Q`/`E` trocam de aba, `Esc` fecha.
- Segurar `Q` (defesa) e apertar △: golpe especial da arma (gasta foco).

## Falta / limitações conhecidas

- Não há modelo 3D de samurai: os personagens são os modelos europeus do projeto vestidos com peças
  japonesas procedurais (chapéus, armaduras, armas); alguns detalhes europeus ainda aparecem por baixo.
- O pedido original chegou cortado em "As armas deverão possuir pontos de…"; o sistema de armas foi
  feito com os atributos completos listados acima.
- Duas espadas: o segundo sabre ainda não aparece na mão esquerda (os golpes têm ritmo próprio).
- Sons de combate seguem desligados (pedido anterior).
