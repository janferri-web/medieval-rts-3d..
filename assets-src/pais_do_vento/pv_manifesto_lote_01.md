# País do Vento · entrega para o Claude

## Convenções

- GLB/glTF 2.0 em metros, sistema destro, +Y para cima. Frente dos edifícios e personagens em +Z; proa dos navios em +Z. Nas peças de arquitetura, o pivô de posicionamento está no solo, salvo os módulos de porto conforme instruções próprias. O navio usa a linha d’água como origem.
- Os GLBs carregam os mapas usados. `pv_brasao.png` é o emblema independente com transparência; `pv_bandeira.png` é a textura horizontal. As pranchas foram renderizadas dos modelos exportados; não são capturas do jogo.
- As malhas não incluem colisores, navegação ou lógica de jogo. Pivô separado não significa animação incluída. Nenhum resultado abaixo foi testado em Android físico. Para construções repetidas, medir o custo com várias instâncias; casa-torre e portão são modelos de destaque com geometria de perto.
- Ao aplicar o esqueleto existente aos personagens estáticos em A-pose, testar pesos nos ombros, cotovelos, mãos, quadris e joelhos, e depois verificar túnicas, mantos, ferramentas e armas nas animações em uso. As armas e ferramentas não vêm fundidas ao corpo. Não foi gerado cavalo novo.

## Lote 01 · integração

| Arquivo | Notas |
|---|---|
| `arquitetura/pv_casa_torre_a.glb` | Casa-torre de três pavimentos com terraço, feita para visualização externa. A porta da casa não articula e não há interior navegável. |
| `arquitetura/pv_portao_principal.glb` | O vão é real: 4,04 m livres de largura e 4,98 m no ápice do arco. Duas folhas iniciam abertas para dentro (+90°/−90°); em Y local = 0° ficam fechadas. Controlar os colisores filhos com os pivôs e bloquear o caminho ao fechar. Pontos de muralha em X ±6,10 m; espessura de 2,40 m, altura de caminhada +Y 5,69 m. Sobrepor a alvenaria cerca de 0,6 m dentro das torres arredondadas para fechar a junta. |
| `personagens/pv_espadachim.glb` | A-pose, 1,78 m. Malha estática adaptada de um personagem já criado para o projeto; novo traje, manto e armadura. Manto separado para atribuição de pesos. Sem rig nem clipes. |
| `personagens/pv_espada.glb` | Acessório separado. Origem no cabo; lâmina aponta para +Y local. Ajustar o alinhamento na mão do esqueleto em jogo. |
| `personagens/pv_escudo.glb` | Acessório separado. Origem na empunhadura posterior. A face tem o brasão comum da facção. |
| `navios/pv_navio_mercante.glb` | Casco de 17,46 m de comprimento e 4,98 m de boca; a largura total com a verga é 8,74 m. Convés a aproximadamente +Y 1,39 m. +X é bombordo olhando para a proa. Usar `SOCKET_BOARD_PORT`, `SOCKET_BOARD_STARBOARD`, `SOCKET_CARGO_CENTER` e `SOCKET_DECK_FORWARD`. Casco e convés precisam de colisores simples; áreas de carga e circulação estão livres. Vela, tecido da bandeira e leme lateral têm pivôs independentes. |
| `identidade/pv_estandarte.glb` | `Haste` e `Tecido` são nós separados. O tecido tem pivô no topo, junto à travessa, para animação própria. |

## Medidas e orçamento do arquivo

Envelope em **X × Y × Z** (largura × altura × profundidade/comprimento). Materiais PBR podem usar valores físicos constantes, mapas embutidos ou ambos.

| GLB | X × Y × Z (m) | Triângulos | Materiais | Mapas | Rig / clipes | MB |
|---|---:|---:|---:|---:|---:|---:|
| `pv_casa_torre_a.glb` | 5,97 × 9,78 × 5,75 | 53,930 | 13 | 13 | 0 / 0 | 4.47 |
| `pv_portao_principal.glb` | 12,69 × 9,38 × 5,39 | 40,700 | 11 | 11 | 0 / 0 | 3.45 |
| `pv_estandarte.glb` | 0,97 × 2,85 × 0,16 | 1,164 | 3 | 3 | 0 / 0 | 0.13 |
| `pv_navio_mercante.glb` | 8,74 × 10,75 × 17,54 | 26,186 | 12 | 8 | 0 / 0 | 3.46 |
| `pv_escudo.glb` | 0,59 × 0,70 × 0,21 | 2,148 | 4 | 2 | 0 / 0 | 0.14 |
| `pv_espada.glb` | 0,15 × 1,01 × 0,04 | 696 | 4 | 0 | 0 / 0 | 0.03 |
| `pv_espadachim.glb` | 1,01 × 1,78 × 0,38 | 11,628 | 5 | 6 | 0 / 0 | 2.93 |

## Arquivos

- `arquitetura/pv_casa_torre_a.glb`
- `arquitetura/pv_casa_torre_a_4vistas.png`
- `arquitetura/pv_portao_principal.glb`
- `arquitetura/pv_portao_principal_4vistas.png`
- `identidade/pv_bandeira.png`
- `identidade/pv_brasao.png`
- `identidade/pv_estandarte.glb`
- `identidade/pv_estandarte_4vistas.png`
- `navios/pv_navio_mercante.glb`
- `navios/pv_navio_mercante_vistas.png`
- `personagens/pv_escudo.glb`
- `personagens/pv_escudo_4vistas.png`
- `personagens/pv_espada.glb`
- `personagens/pv_espada_4vistas.png`
- `personagens/pv_espadachim.glb`
- `personagens/pv_espadachim_4vistas.png`
