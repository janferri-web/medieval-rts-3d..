# Refúgio do Rei Branor | Guia dos GLBs

Arquivos 3D estáticos com materiais e texturas embutidos. Unidade em metros, GLB +Y cima/+Z frente; origem no solo. Reimportados para inspeção e prévias. Não há animação, rig, peso, colisão, navegação, fogo/som nem teste em Android incluídos. As imagens de prévia não são usadas no runtime.

| Arquivo | Uso | L × A × P (m) | Triângulos | Bytes |
|---|---|---|---:|---:|
| `rp_rei_branor.glb` | NPC de diálogo, capa e fecho separados em nós, sem coroa. | 0,97 × 1,76 × 0,43 | 16750 | 4214748 |
| `rp_leal_vardano_a.glb` | Soldado do refúgio com capuz, cinta e braceletes, mãos vazias. | 0,87 × 1,73 × 0,34 | 11940 | 4480632 |
| `rp_leal_vardano_b.glb` | Soldada do refúgio, colete, faixa de cabeça e lenço, mãos vazias. | 0,94 × 1,7 × 0,36 | 13256 | 4786464 |
| `rp_acampamento_branor.glb` | Duas tendas, muretas segmentadas com vãos, fogueira apagada, bancos e caixotes. Não inclui piso ou NPCs. | 11,17 × 2,41 × 7,55 | 12688 | 857892 |
| `rp_horta_refugio.glb` | Duas leiras decorativas com corredor central, separadas do acampamento. Não criam produção por si. | 2,95 × 0,38 × 3,49 | 944 | 143136 |

## Aplicação no jogo

1. Posicionar o acampamento em clareira pequena e razoavelmente nivelada entre rochas, fora da via principal e distante da capital. Ajustar a posição/rotação ao terreno e preservar entrada e vãos. O modelo não inclui piso: usar o terreno existente. A linha de fundo é negativa em +Z. Não revelar no minimapa antes da exploração.
2. Usar os empties GLB de diálogo e postos dos guardas como primeira colocação. O ponto do rei fica à frente da tenda; não movê-lo para dentro sem verificar altura e raio da cápsula. Equipamentos devem ser anexados ao rig do jogo, não fundidos ao corpo. Reaproveitar rig/locomoção humana e ajustar pesos de manto, gola/fecho, colete e acessórios conforme contato. Os três corpos são adaptações de bases já do projeto com novas cores, roupa e acessórios.
3. Criar colisores simples para muretas segmentadas (por peça/segmento), caixotes, bancos, fogueira, fundo e lona baixa das tendas. Não usar um collider de caixa ou convex hull que vede todo o refúgio. Manter a clareira, a trilha e os vãos transitáveis; para entrar nas tendas, checar a largura na altura dos ombros e o teto inclinado com a cápsula real. Entrada alternativa só se a topografia permitir. Fogo/partículas opcionais, sem grandes efeitos para não denunciar local no modo estratégia.
4. Instanciar a horta ao lado em terreno plantável; se quiser agricultura funcional, ligar ao sistema existente de plantio e ao inventário da resistência. Usar os três encaixes de cultivo no corredor (não dentro dos canteiros). Testar em terceira pessoa, com NPCs e ao salvar/recarregar.

## Encaixes

**Humanoides (os três)** (X, Y, Z em metros):

- `SOCKET_RAIZ`: (0, 0, 0)
- `SOCKET_ALVO_DIALOGO`: (0, 1.6, 0.1)

**rp_acampamento_branor** (X, Y, Z em metros):

- `SOCKET_TENDA_BRANOR_ENTRADA`: (-3.223, 0, -0.383)
- `SOCKET_TENDA_LEAIS_ENTRADA`: (2.867, 0, -0.348)
- `SOCKET_ACESSO_TRILHA`: (0, 0, 3.3)
- `SOCKET_ACESSO_FUNDOS`: (-0.25, 0, -4.43)
- `SOCKET_BRANOR_DIALOGO`: (-2.1, 0, -0.02)
- `SOCKET_LEAL_A`: (-2.6, 0, 2.34)
- `SOCKET_LEAL_B`: (2.7, 0, 2.4)
- `SOCKET_HORTA_REFERENCIA`: (7.65, 0, 0)
- `SOCKET_FOGUEIRA`: (0, 0.12, 0.15)

**rp_horta_refugio** (X, Y, Z em metros):

- `SOCKET_CULTIVO_01`: (0, 0, 1.28)
- `SOCKET_CULTIVO_02`: (0, 0, 0)
- `SOCKET_CULTIVO_03`: (0, 0, -1.28)
- `SOCKET_HORTA_ENTRADA`: (0, 0, 1.9)

