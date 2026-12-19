# Arquitetura — Lâmina em Godot (Android)

O jogo nasceu no navegador (`coroas/`, Vite + three.js) e está sendo levado para o **Godot 4.8**
(caminho Godot do método dos "10 repositórios grátis"), com APK para Android como alvo.
O navegador continua sendo a fonte das partes que já existem: o combate, a jornada e os dados são
**portados** para GDScript; os modelos, animações e cenários são **exportados** do navegador para glTF.

## Pastas

| Pasta | O que tem |
|---|---|
| `addons/` | Terrain3D 1.1 e Voxel Tools (GDExtension). Binários baixados por `tools/preparar.sh`. |
| `sim/` | Porte em GDScript da simulação determinística (`coroas/src/lamina/sim.js` e afins). Sem nós, sem renderização: `RefCounted`/`Dictionary`, roda em `--headless`. |
| `game/` | Cenas e scripts do jogo: mundo, herói, câmera, toque, HUD, efeitos. Lê o estado da `sim/`. |
| `assets/personagens/` | GLB por personagem (malha + esqueleto + todos os clipes assados) e `clipes.json` (duração, eventos, velocidade natural). |
| `assets/cenario/` | GLB das peças do cenário (construções, vegetação, água) e texturas do terreno. |
| `data/<regiao>/` | Dados da região: `regiao.json`, `altura.f32`, `bloqueio.u8`, `agua.f32`, posições do cenário. Formato em `docs/FORMATO-DADOS.md`. |
| `tests/` | Testes `godot --headless -s tests/<x>.gd` (paridade com o JS, robô que atravessa a região). |
| `tools/` | Exportadores (Node e navegador) e `preparar.sh`. |

## Princípios

- **A simulação manda; a cena desenha.** Como no navegador: `sim` avança em passos fixos de 1/60 s
  com a entrada lida, gera eventos (`w.events`), e a cena (`game/`) desenha o estado e reage aos
  eventos. Nada de física da cena decidir golpe ou dano.
- **Paridade com o JS.** Os testes rodam a mesma luta (mesma semente, mesmas entradas) no Node e no
  Godot e comparam o registro de eventos e o estado final.
- Referência das APIs novas do Godot (4.4–4.7): `docs/engine-reference/godot/` na raiz (do Claude Code Game Studios).
- **Ferramentas do caminho Godot**, uma por vez:
  - FastNoise Lite (embutido no Godot) — relevo e variação da vegetação (o relevo vem assado do JS, que usa a mesma biblioteca);
  - Terrain3D — o chão da região, a partir de `altura.f32` e das texturas;
  - Jolt Physics (motor de física do projeto) — colisão da câmera, objetos que quebram e caem;
  - Navegação do Godot (Recast por dentro) — NPCs que andam pelo mapa sozinhos;
  - Voxel Tools — rocha destrutível (passagem na gruta);
  - Material Maker — texturas de materiais.
- **Coordenadas**: as mesmas do JS (x, z em metros; y para cima; yaw = atan2(dx, dz)). O three.js e o
  Godot são ambos destros com Y para cima, então não há troca de eixos.
