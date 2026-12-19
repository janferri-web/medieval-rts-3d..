# Frentes de trabalho — Lâmina: Jornada Samurai

Atualizado em 2026-12-19. Cada frente tem **um dono** e **arquivos próprios**: dois agentes nunca editam
o mesmo arquivo ao mesmo tempo. Commits e push são feitos só pela sessão principal, depois de conferir
os testes (`godot --headless --path lamina-godot -s tests/rodar.gd` com 0 falhas).

| # | Frente | Agente | Arquivos que são dele | Entrega |
|---|---|---|---|---|
| 0 | Jogo no Godot (cena, câmera, toque, HUD, jornada na Floresta, APK) | gameplay (já rodando) | `lamina-godot/game/**`, `main.tscn`, `project.godot`, `export_presets.cfg` | modo jornada, capturas, 1º APK |
| 1 | Golpes, combos e finalizações | gameplay-programmer | `design/gdd/golpes-combos.md`, `coroas/src/lamina/sim.js`, `lamina-godot/sim/sim.gd`, `sim_dados.gd`, `tests/test_combate.gd`, `tests/esperado_js.json`, exportador de clipes | combos novos (□□△ etc.), finalizações em várias direções, golpe com pulo com efeito, lista de clipes |
| 2 | Roteiro, NPCs e missões | narrativa | `design/narrative/**`, `lamina-godot/data/missoes/**`, `lamina-godot/data/dialogos/**` | diálogos do Prólogo e da F1, fichas de NPC, missões da F1 em dados |
| 3 | Visual do mapa | technical-artist | `design/art-bible.md`, `lamina-godot/assets/cenario/**` (shaders, texturas), `lamina-godot/data/floresta/ambiente.json`, `lamina-godot/tools/visual/**` | guia de arte, céu/luz/névoa/vegetação melhores, antes/depois |
| 4 | Armaduras e ferramentas | sistemas | `design/gdd/armaduras-ferramentas.md`, `lamina-godot/data/balanco/equipamento*.json`, `lamina-godot/sim/jornada/equipamento.gd`, `tests/test_equipamento.gd` | conjuntos de armadura, ferramentas (kunai, bombas, gancho etc.), dados e regras testadas |

## Próximas ondas (quando a anterior fechar)
- Técnicas elementais (Essência, despertar, Vento) — depende da frente 1 liberar `sim.gd`.
- Ligar no Godot o que as frentes 1, 2 e 4 criarem (animações novas, NPCs, missões, armaduras visíveis) — depende da frente 0.
- Som (golpes, aparo, respiração, música) — os ganchos `_som()` já existem em `game/`.
- Companheiros e inimigos com grau/técnica (IA).
- Desempenho no Android e testes automáticos a cada push.

## Repositórios do PDF "10 repositórios grátis" — onde cada um entra
| Repositório | Situação | Frente |
|---|---|---|
| Terrain3D, Voxel Tools, Jolt, FastNoise Lite | já no projeto | 0 / 3 |
| Material Maker (texturas) | avaliar agora | 3 |
| meshoptimizer / gltfpack (modelos mais leves) | avaliar agora | 3, APK |
| Effekseer (efeitos; há plugin para Godot) | próxima onda: efeitos dos combos, finalizações e técnicas | efeitos |
| Recast Navigation | já usado por dentro do NavigationServer do Godot; útil para NPCs andando sozinhos | NPCs |
| ozz-animation, Wicked Engine | caminho C++; não servem no Godot (o AnimationTree faz o papel do ozz) | — |

## Equipe da Missão 1 «A Mata Sem Volta» (2026-12-19, atualizado)
| Agente | Função | Arquivos |
|---|---|---|
| Diretor | critica, testa, define «pronto», manda refazer | `production/direcao/**` |
| Mapa | o mapa inteiro: labirinto, rios, pontes, templos, morros, onde fica cada criatura/guerreiro/perigo | `tools/mata_sem_volta/**`, `data/mata_sem_volta/**`, `data/missoes/m1_prova.json`, `design/missao1/missao.md` |
| Combate | mecânicas a partir de jogos de PS2/PS3/PS4; arsenal do Haruki; estilos por personagem | `design/gdd/estilos-luta.md` |
| Simulação e IA | regras, IA, perigos, testes | `sim/**`, `tests/**` |
| Arte das criaturas | modelos e clipes das criaturas, cores dos clãs | `assets/personagens/monstros/**`, `data/visual_rivais.json` |
| Animador | clipes novos do Haruki e dos rivais | `coroas/src/lamina/exportar/animacoes.js`, `assets/personagens/*.glb`, `tools/animacao/**` |
| Som | efeitos, ambiente e música procedurais; autoload `Som` | `audio/**`, `design/audio/**` |
| Cena e HUD | tela, câmera, HUD, integração de tudo | `game/**`, `project.godot` |
| Testador / desempenho | smoke, métricas, APK, bugs | `tools/qa/**`, `production/qa/relatorio-qa-*`, `build/` |

Fluxo: cada agente entrega → a sessão principal confere e salva → o Diretor avalia (APTO / NÃO APTO) →
as ordens de retrabalho voltam ao dono.
