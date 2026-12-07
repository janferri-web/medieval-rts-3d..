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

## Lote 02 · montagem modular

- Use os nós de encaixe em vez da caixa envolvente. A muralha reta tem passo de 4,00 m e passarela a +Y 5,69 m. A escada chega a esse mesmo nível. A torre de vigilância dá continuidade à passarela em X; o pavimento inferior não é um interior jogável.
- A topologia de montagem, as posições de encaixe do canto e as medidas da escada estão em `arquitetura/pv_modulos_defensivos.txt`.
- O GLB da oficina tem cenas alternativas: carregue **só uma** entre Base, Ferreiro, Depósito e Oficina. A base é a cena padrão. Não insira simultaneamente todas as entradas de `gltf.scenes`. A tabela soma os triângulos únicos do arquivo, inclusive ativos não usados na cena padrão.
- O cais é modular e tem superfície nominal a Y=1,40 m acima da linha d’água. A rampa é um arquivo separado, com a origem no encaixe de dobradiça e o ponto de desembarque a 3,20 m em +Z. A largura útil livre é 1,24 m; mantenha colisão independente e alinhe com o lado escolhido ao posicionar.
- Prepare piso e navegação conforme a abertura visível. Não confunda volumes de fachada, paredes ou tampas do telhado com espaço navegável. A cidade e sua lógica ficam no projeto do Claude.

## Lote 03 · unidades e acessórios

- Soldados e civis usam a mesma convenção de altura, frente e solo, com rostos, roupas e silhuetas diferentes. O cavaleiro é somente o humano, estático em A-pose. Para montagem, reaproveite o cavalo, o esqueleto e a animação sentada já existentes no jogo; alinhe à sela antes de testar. Não há compatibilidade de rig confirmada.
- Arco, lança e aljava são acessórios independentes, assim como espada e escudo do lote 01. Os objetos de mão usam ponto de empunhadura como referência quando indicado. A aljava é um acessório de costas; o arco não é parte da malha de arqueiro. Os arquivos não contêm estados de combate.
- A unidade comum foi reduzida para perto do orçamento de 6–12 mil triângulos; o modelo do cavaleiro não inclui a geometria do cavalo. Compare a aparência e os pesos na câmera do jogo após o retarget.

## Lote 04 · galé de patrulha

- Casco mais longo e estreito que o mercante; comprimento total 23,37 m e boca de casco aproximada de 3,65 m, sem contar verga e remos. Origem na linha d’água; +Z proa, +X bombordo. Piso disponível para tripulação em torno de Y=1,24–1,33 m.
- Remar pelos nós `OAR_PORT_01` a `10` e `OAR_STARBOARD_01` a `10`, preservando os pivôs. Os remos compartilham malhas por bordo; a contagem na tabela soma malhas únicas. Vela, bandeira, lemes laterais e acesso de embarque são partes separadas, sem clipes.
- Usar os nós de referência de tripulação na proa/centro/popa, acesso em ambos os bordos e carga no centro. Não há tripulantes incorporados. Crie os colisores de convés e a travessia cais/navio no jogo.

## LOD opcional

Os arquivos `pv_casa_torre_a_lod1.glb` e `pv_portao_principal_lod1.glb` são versões simplificadas para teste a distância. O jogo precisa fazer a troca; não carregue as duas geometrias desenhadas no mesmo local. Use as versões principais no enquadramento perto do personagem e confira a transição em Android.

## Medidas e orçamento do arquivo

Envelope em **X × Y × Z** (largura × altura × profundidade/comprimento). Materiais PBR podem usar valores físicos constantes, mapas embutidos ou ambos.

| GLB | X × Y × Z (m) | Triângulos | Materiais | Mapas | Rig / clipes | MB |
|---|---:|---:|---:|---:|---:|---:|
| `pv_abrigo_acampamento.glb` | 6,32 × 3,26 × 4,86 | 2,172 | 7 | 7 | 0 / 0 | 0.37 |
| `pv_cais.glb` | 3,43 × 3,48 × 6,00 | 6,552 | 8 | 5 | 0 / 0 | 1.94 |
| `pv_casa_menor.glb` | 4,75 × 5,86 × 4,55 | 14,500 | 12 | 12 | 0 / 0 | 1.45 |
| `pv_casa_torre_a.glb` | 5,97 × 9,78 × 5,74 | 53,930 | 13 | 13 | 0 / 0 | 4.47 |
| `pv_casa_torre_a_lod1.glb` | 5,97 × 9,79 × 5,74 | 21,733 | 13 | 13 | 0 / 0 | 2.02 |
| `pv_estabulo.glb` | 10,14 × 4,79 × 7,31 | 11,806 | 11 | 11 | 0 / 0 | 1.26 |
| `pv_muralha_canto.glb` | 4,53 × 6,66 × 4,53 | 5,296 | 5 | 5 | 0 / 0 | 0.60 |
| `pv_muralha_escada.glb` | 1,94 × 6,08 × 8,70 | 3,816 | 4 | 4 | 0 / 0 | 0.43 |
| `pv_muralha_reta.glb` | 4,00 × 6,66 × 2,61 | 2,988 | 5 | 5 | 0 / 0 | 0.43 |
| `pv_oficina_base.glb` | 8,21 × 4,08 × 7,21 | 12,900 | 12 | 12 | 0 / 0 | 1.38 |
| `pv_palacio_central.glb` | 20,48 × 12,87 × 16,10 | 38,920 | 12 | 12 | 0 / 0 | 3.21 |
| `pv_portao_principal.glb` | 12,49 × 9,38 × 4,49 | 40,700 | 11 | 11 | 0 / 0 | 3.45 |
| `pv_portao_principal_lod1.glb` | 12,49 × 9,38 × 4,49 | 16,698 | 11 | 11 | 0 / 0 | 1.61 |
| `pv_rampa.glb` | 1,64 × 0,34 × 3,27 | 2,180 | 6 | 4 | 0 / 0 | 1.47 |
| `pv_torre_vigilancia.glb` | 4,25 × 8,30 × 4,15 | 10,028 | 10 | 10 | 0 / 0 | 1.12 |
| `pv_estandarte.glb` | 0,97 × 2,85 × 0,16 | 1,164 | 3 | 3 | 0 / 0 | 0.13 |
| `pv_gale_patrulha.glb` | 7,60 × 9,80 × 23,37 | 23,084 | 13 | 10 | 0 / 0 | 3.97 |
| `pv_navio_mercante.glb` | 8,74 × 10,61 × 17,46 | 26,186 | 12 | 8 | 0 / 0 | 3.46 |
| `pv_aljava.glb` | 0,17 × 0,82 × 0,13 | 2,156 | 5 | 3 | 0 / 0 | 0.11 |
| `pv_arco.glb` | 0,05 × 1,16 × 0,21 | 1,020 | 4 | 3 | 0 / 0 | 0.08 |
| `pv_arqueiro.glb` | 0,87 × 1,73 × 0,33 | 10,346 | 4 | 5 | 0 / 0 | 3.01 |
| `pv_cavaleiro.glb` | 0,98 × 1,79 × 0,39 | 10,496 | 6 | 6 | 0 / 0 | 2.69 |
| `pv_civil.glb` | 0,94 × 1,70 × 0,35 | 11,448 | 3 | 5 | 0 / 0 | 3.20 |
| `pv_escudo.glb` | 0,59 × 0,70 × 0,21 | 2,148 | 4 | 2 | 0 / 0 | 0.14 |
| `pv_espada.glb` | 0,15 × 1,01 × 0,04 | 696 | 4 | 0 | 0 / 0 | 0.03 |
| `pv_espadachim.glb` | 1,01 × 1,78 × 0,38 | 11,628 | 5 | 6 | 0 / 0 | 2.93 |
| `pv_lanca.glb` | 0,10 × 2,28 × 0,05 | 1,092 | 5 | 4 | 0 / 0 | 0.09 |
| `pv_lanceiro.glb` | 0,95 × 1,85 × 0,37 | 9,656 | 5 | 6 | 0 / 0 | 3.44 |
| `pv_mercadora.glb` | 0,85 × 1,64 × 0,40 | 11,078 | 3 | 5 | 0 / 0 | 3.07 |
| `pv_picareta.glb` | 0,51 × 0,98 × 0,07 | 772 | 4 | 2 | 0 / 0 | 0.06 |
| `pv_trabalhador.glb` | 0,95 × 1,74 × 0,36 | 11,470 | 4 | 6 | 0 / 0 | 2.69 |

## Arquivos

- `arquitetura/pv_abrigo_acampamento.glb`
- `arquitetura/pv_abrigo_acampamento_4vistas.png`
- `arquitetura/pv_arquitetura_ficha.txt`
- `arquitetura/pv_cais.glb`
- `arquitetura/pv_cais_4vistas.png`
- `arquitetura/pv_casa_menor.glb`
- `arquitetura/pv_casa_menor_4vistas.png`
- `arquitetura/pv_casa_torre_a.glb`
- `arquitetura/pv_casa_torre_a_4vistas.png`
- `arquitetura/pv_casa_torre_a_lod1.glb`
- `arquitetura/pv_casa_torre_a_lod1_4vistas.png`
- `arquitetura/pv_estabulo.glb`
- `arquitetura/pv_estabulo_4vistas.png`
- `arquitetura/pv_modulos_defensivos.txt`
- `arquitetura/pv_muralha_canto.glb`
- `arquitetura/pv_muralha_canto_4vistas.png`
- `arquitetura/pv_muralha_escada.glb`
- `arquitetura/pv_muralha_escada_4vistas.png`
- `arquitetura/pv_muralha_reta.glb`
- `arquitetura/pv_muralha_reta_4vistas.png`
- `arquitetura/pv_oficina_base.glb`
- `arquitetura/pv_oficina_base_4vistas.png`
- `arquitetura/pv_oficina_base_variantes.png`
- `arquitetura/pv_palacio_central.glb`
- `arquitetura/pv_palacio_central_4vistas.png`
- `arquitetura/pv_portao_principal.glb`
- `arquitetura/pv_portao_principal_4vistas.png`
- `arquitetura/pv_portao_principal_lod1.glb`
- `arquitetura/pv_portao_principal_lod1_4vistas.png`
- `arquitetura/pv_rampa.glb`
- `arquitetura/pv_rampa_4vistas.png`
- `arquitetura/pv_torre_vigilancia.glb`
- `arquitetura/pv_torre_vigilancia_4vistas.png`
- `identidade/pv_bandeira.png`
- `identidade/pv_brasao.png`
- `identidade/pv_estandarte.glb`
- `identidade/pv_estandarte_4vistas.png`
- `navios/pv_gale_patrulha.glb`
- `navios/pv_gale_patrulha_4vistas.png`
- `navios/pv_navio_mercante.glb`
- `navios/pv_navio_mercante_vistas.png`
- `personagens/pv_aljava.glb`
- `personagens/pv_aljava_4vistas.png`
- `personagens/pv_arco.glb`
- `personagens/pv_arco_4vistas.png`
- `personagens/pv_arqueiro.glb`
- `personagens/pv_arqueiro_4vistas.png`
- `personagens/pv_cavaleiro.glb`
- `personagens/pv_cavaleiro_4vistas.png`
- `personagens/pv_civil.glb`
- `personagens/pv_civil_4vistas.png`
- `personagens/pv_civis_notas.md`
- `personagens/pv_escudo.glb`
- `personagens/pv_escudo_4vistas.png`
- `personagens/pv_espada.glb`
- `personagens/pv_espada_4vistas.png`
- `personagens/pv_espadachim.glb`
- `personagens/pv_espadachim_4vistas.png`
- `personagens/pv_lanca.glb`
- `personagens/pv_lanca_4vistas.png`
- `personagens/pv_lanceiro.glb`
- `personagens/pv_lanceiro_4vistas.png`
- `personagens/pv_lote03_acessorios_4vistas.png`
- `personagens/pv_lote03_militares_4vistas.png`
- `personagens/pv_mercadora.glb`
- `personagens/pv_mercadora_4vistas.png`
- `personagens/pv_militares_integracao.md`
- `personagens/pv_picareta.glb`
- `personagens/pv_picareta_4vistas.png`
- `personagens/pv_trabalhador.glb`
- `personagens/pv_trabalhador_4vistas.png`
