# País do Vento: guia de integração

## Objetivo para o Claude
Integre os ativos do País do Vento à versão atual do jogo. A capital, Aldeia da Areia, fica na parte mais arenosa do Jalapão. Use o Morro da Baleia para a zona de mineração e a margem do rio próxima ao morro para o porto da facção. Preserve o mapa e as áreas existentes. Use os sistemas já implementados para construções, tropas, mineração, transporte e comércio em vez de criar versões paralelas. Se a posição exata depender do mapa, determine-a inspecionando o cenário atual.

## Como preparar os arquivos
- Use os GLBs necessários à integração. O pacote tem **31 modelos 3D texturizados**, incluindo dois LODs opcionais. As texturas necessárias já estão embutidas. As imagens de prévia servem para conferência visual, não para importar como modelos ou materiais.
- As unidades são metros. No GLB, +Y é para cima e +Z indica a fachada, a frente do personagem ou a proa. Respeite os pivôs e os nós nomeados. Use a origem no solo para edifícios e personagens e a origem na linha d’água para os dois navios.
- Não há personagens rigados, pesos de deformação, clipes de animação, colisores, navegação nem lógica de jogo dentro dos arquivos. Partes com pivôs separados ainda precisam de controle no motor. Os GLBs foram conferidos por reimportação e por renderização, não em um Android físico.
- Se esta conversa só recebeu o guia, peça os GLBs faltantes ou o acesso à pasta privada antes de integrar. O guia e as imagens não substituem os modelos.

## 1. Identidade da facção
| Arquivo | Função |
|---|---|
| `identidade/pv_brasao.png` | Emblema transparente: três curvas marfim atravessam um disco bronze. Use em interface, distintivos ou decalques. |
| `identidade/pv_bandeira.png` | Textura horizontal completa: fundo azul-petróleo, borda ocre e emblema central. Use em bandeiras novas da facção. |
| `identidade/pv_estandarte.glb` | Estandarte 3D de praça ou posto. Os nós Haste e Tecido são separados; o tecido tem pivô junto à travessa para receber animação. |

## 2. Arquitetura e porto
Os edifícios compartilham pedra, terra em tons de areia e terracota, e ornamentos brancos inspirados em Saná. Preserve as fachadas e use as peças modulares para montar a capital, não como substituição de todo o mapa.

| Arquivo em `arquitetura/` | Função |
|---|---|
| `pv_casa_torre_a.glb` | Casa-torre residencial de três pavimentos, com terraço. Exterior decorado; a porta não abre e não há interior jogável. |
| `pv_casa_torre_a_lod1.glb` | Versão de menor detalhe da mesma casa, para exibição à distância. Está no mesmo lugar e não deve renderizar junto da principal. |
| `pv_casa_menor.glb` | Residência menor de dois pavimentos. Exterior repetível para ruas e povoados; porta fixa e sem interior modelado. |
| `pv_palacio_central.glb` | Fortaleza e sede da capital. Pátio e arco de acesso à sala de audiência abertos, com entradas marcadas; alas laterais fechadas. |
| `pv_portao_principal.glb` | Entrada fortificada. O vão é real, com 4,04 m livres de largura e 4,98 m no ápice. As duas folhas têm dobradiças separadas. |
| `pv_portao_principal_lod1.glb` | Versão de menor detalhe do portão, para uso à distância. A troca visual deve preservar o estado aberto ou fechado e a colisão. |
| `pv_muralha_reta.glb` | Trecho repetível de 4,00 m entre encaixes. Forma o perímetro da capital. |
| `pv_muralha_canto.glb` | Trecho em L de 90° para virar a muralha. Use os encaixes nomeados para alinhar os trechos. |
| `pv_muralha_escada.glb` | Escada externa de acesso à passarela, com chegada a +Y 5,69 m. Alinhe pelo encaixe superior, não pelo centro da peça. |
| `pv_torre_vigilancia.glb` | Posto coberto com passagem entre os lados da muralha, no eixo X. O nível térreo não é um interior jogável. |
| `pv_oficina_base.glb` | Edifício multiuso. Contém quatro cenas alternativas no mesmo GLB: Base (padrão), Ferreiro, Deposito e Oficina. Instancie só uma cena por construção. |
| `pv_estabulo.glb` | Estábulo com três baias abertas e pontos de acesso e de parada para montarias. Reutilize os cavalos existentes. |
| `pv_abrigo_acampamento.glb` | Abrigo de tecido aberto, para postos externos e acampamentos; não é um edifício fechado. |
| `pv_cais.glb` | Plataforma modular de madeira para o porto. Nível nominal do piso +Y 1,40 m acima da água, próximo ao convés do mercante. |
| `pv_rampa.glb` | Passarela independente de embarque. Origem na dobradiça; extremidade útil a 3,20 m em +Z, largura livre 1,24 m. |

**Montagem das defesas.** A passarela tem altura de +Y 5,69 m e o corpo da muralha usa 2,40 m de espessura nominal. Os pontos do portão ficam em X ±6,10 m; no encontro com as torres arredondadas, sobreponha cerca de 0,60 m de alvenaria para esconder a junta. As folhas do portão começam abertas para dentro; Y local = 0° é a posição fechada. Controle a colisão junto às folhas e bloqueie a travessia enquanto o portão estiver fechado.

## 3. Personagens e equipamentos
Os corpos são malhas estáticas em A-pose, com mãos vazias. Reaproveite o rig, as animações e as funções existentes quando forem compatíveis; aplique pesos e teste articulações e roupas. Mantenha as armas e ferramentas como objetos separados para poder trocá-las.

| Arquivo em `personagens/` | Função |
|---|---|
| `pv_espadachim.glb` | Infantaria de espada e escudo. Usa os dois acessórios independentes abaixo; o manto é uma peça à parte. |
| `pv_lanceiro.glb` | Infantaria de lança. Conecte a lança à mão e use o escudo separado quando a classe existente requerer. |
| `pv_arqueiro.glb` | Unidade de arco e aljava. Use o arco na mão e a aljava nas costas. |
| `pv_cavaleiro.glb` | Só o cavaleiro humano. Não contém cavalo nem pose montada. Reaproveite a montaria e ajuste corpo, pés e rédeas às animações existentes. |
| `pv_trabalhador.glb` | Trabalhador da facção para mineração, coleta e transporte, conforme as funções atuais do jogo. A picareta não faz parte do corpo. |
| `pv_mercadora.glb` | NPC civil de mercado, comércio ou área portuária. Não vem com carga nem inventário. |
| `pv_civil.glb` | NPC civil viajante, para povoar ruas e áreas de circulação. É diferente da mercadora e do trabalhador. |
| `pv_espada.glb` | Acessório do espadachim. Origem no cabo; lâmina em +Y local. |
| `pv_escudo.glb` | Escudo da facção com o brasão na frente. Origem na empunhadura de trás. |
| `pv_lanca.glb` | Acessório independente do lanceiro. Use o nó SOCKET_GRIP para alinhamento na mão. |
| `pv_arco.glb` | Acessório de arco com corda separada. Use SOCKET_GRIP e SOCKET_NOCK para mão e posição inicial do disparo; mantenha tamanho proporcional. |
| `pv_aljava.glb` | Acessório de costas, com SOCKET_BACK e referência de saque SOCKET_DRAW. As flechas incorporadas são decorativas, não projéteis. |
| `pv_picareta.glb` | Ferramenta de mineração separada. Use SOCKET_EMPUNHADURA para fixar a ferramenta à mão do trabalhador. |

## 4. Navios
| Arquivo em `navios/` | Função |
|---|---|
| `pv_navio_mercante.glb` | Navio de carga da facção. Casco com 17,46 m de comprimento, convés a cerca de +Y 1,39 m e área livre para carga e personagens. Vela, bandeira e leme têm pivôs separados. Use as referências SOCKET_BOARD_PORT, SOCKET_BOARD_STARBOARD e SOCKET_CARGO_CENTER. |
| `pv_gale_patrulha.glb` | Galé de patrulha com convés livre, casco mais longo e estreito e 20 remos pivotados. Os nós OAR_PORT_01 a OAR_PORT_10 e OAR_STARBOARD_01 a OAR_STARBOARD_10 são independentes. Vela, bandeira, lemes e acesso também são separados; não há tripulação nem animações incluídas. |

**Embarque.** Alinhe o piso do porto, a rampa e os pontos de embarque do navio. Use colisores simples separados para píer, rampa e convés; preserve o apoio de jogadores e NPCs durante o movimento do barco. Teste embarque e desembarque pelos dois lados quando a rota permitir, com navio parado e em movimento.

## 5. Prévias e arquivos de referência
| Arquivo ou padrão | Função |
|---|---|
| `pv_…_4vistas.png` | Em cada pasta, a prancha com o mesmo nome-base do GLB mostra frente, perfil, costas e perspectiva. Vale para estandarte, edifícios, LODs, peças de porto, personagens, acessórios e galé. Não é textura. |
| `navios/pv_navio_mercante_vistas.png` | Prancha de quatro ângulos do mercante. O nome termina em _vistas, sem o número 4. |
| `arquitetura/pv_oficina_base_variantes.png` | Mostra as variantes da oficina e os acessórios separados. Use para reconhecer as cenas quando for selecioná-las. |
| `personagens/pv_lote03_militares_4vistas.png` | Prancha conjunta do lanceiro, arqueiro e cavaleiro. |
| `personagens/pv_lote03_acessorios_4vistas.png` | Prancha conjunta da lança, arco e aljava. A picareta tem sua própria prancha. |
| `arquitetura/pv_arquitetura_ficha.txt` | Medidas, vãos, pontos de encaixe, baias e nomes das cenas das cinco construções do lote 2. |
| `arquitetura/pv_modulos_defensivos.txt` | Coordenadas e regras de união de muralha, canto, escada e torre. |
| `personagens/pv_militares_integracao.md` | Orientação das unidades e pontos de fixação de arma, corda, aljava e montaria. |
| `personagens/pv_civis_notas.md` | Medidas, contagens, condições de rig e encaixe de ferramenta dos civis. |
| `pv_manifesto.md` e `pv_manifesto.json` | Inventário técnico completo em texto e dados estruturados, com medidas e contagens de geometria. Use para checar os ativos antes de integrá-los. |
| `pv_manifesto_lote_01.md` e `pv_manifesto_lote_01.json` | Versões históricas restritas ao primeiro lote. Para o conjunto atual, use os manifestos completos. |

## Ordem de integração e teste
1. Importe os GLBs sem alterar escala, eixos, nomes de nós ou materiais. Confira a planta atual antes de posicionar a capital, as minas e o porto.
2. Monte uma seção piloto com portão, muralha reta, canto, escada, torre, uma oficina e um estábulo. Teste encaixes, acionamento do portão e circulação com as cápsulas e a navegação do jogo.
3. Monte um trecho de cais com rampa e mercante. Teste jogador e NPC embarcando, andando no convés e desembarcando sem atravessar a geometria. Depois ligue comércio, transporte e patrulha aos sistemas atuais.
4. Teste um trabalhador e um personagem militar com o rig existente antes de replicar a configuração. Confira ferramentas, armas, aljava e a postura do cavaleiro no cavalo atual.
5. Confira no navegador em Android horizontal, em terceira pessoa e na câmera de estratégia. Use os LODs opcionais à distância se a troca não alterar a silhueta ou a colisão. Não gere APK nesta etapa. No retorno, indique o que já funciona e o que ainda precisa de ajuste.
