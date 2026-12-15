# Origem dos assets

Todos os assets visuais desta etapa são **gerados proceduralmente** pelo próprio projeto — nenhum arquivo de terceiros.

| Asset | Origem |
|---|---|
| `public/textures/terrain_*` (grama, solo de floresta, granito, areia/cascalho, lama) | `scripts/textures/terrain.ts` |
| `public/textures/foliage_atlas.webp` (espruces, bétula, álamo, gramíneas, epilóbio, flores, samambaia, arbustos, juncos, galhos secos, tremoço, corniso) | `scripts/textures/foliage.ts` |
| `public/textures/bark_*` (casca de espruce e de bétula) | `scripts/textures/misc.ts` |
| `public/textures/water_normal.webp`, `noise.png` | `scripts/textures/misc.ts` |
| Geometria de árvores, plantas, rochas e troncos | `src/vegetation/*` (gerada em tempo de execução) |

## Assets de terceiros

| Asset | Origem | Licença |
|---|---|---|
| Captura de movimento de locomoção de Kael (`src/anim/mocap/kaelLoco.ts`: caminhada `35_01` quadros 123–258, corrida `09_01` quadros 1–82) | CMU Graphics Lab Motion Capture Database — http://mocap.cs.cmu.edu (conversão BVH de cgspeed, espelho https://github.com/una-dinosauria/cmu-mocap). Convertida e reajustada ao esqueleto de jogo por `scripts/anim/mocapToPose.ts` (BVH não versionado) | Uso livre, inclusive em produtos comerciais; proibido revender os dados brutos. Agradecimento pedido: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." |
| Malha base humana hm08, esqueleto padrão, pesos de skinning e targets de forma (gênero, etnia, musculatura, peso, altura, proporções) | MakeHuman — https://github.com/makehumancommunity/makehuman (`makehuman/data`) | **CC0** (liberado em set/2020; ver LICENSE.md do repositório) |

Sobre essa base, o projeto gera (`scripts/characters/`): roupas, texturas de pele/rosto/cabelo/tecidos, olhos, coque/lenço, saias, rig de jogo, LODs e todas as animações. Nenhum asset de Age of Empires foi utilizado.

Gerados pelo projeto na etapa 2: `public/characters/*` (personagens), `public/textures/castle_*` (cantaria, ardósia, tábuas, reboco), equipamentos e depósitos (geometria e texturas procedurais em tempo de execução).

Gerados pelo projeto na etapa 3 (tudo procedural, em tempo de execução): navios (`src/naval/ShipBuilder.ts` — cascos lofted com tábuas, castelos, mastros, cordame, velas de lona com emblemas pintados em canvas, canhões, âncoras, lemes, botes), bandeiras das facções, efeitos de fumaça/fogo/poeira/água (`src/fx/SpriteFX.ts`, `src/fx/WaterDecals.ts`) e **sons sintetizados** via WebAudio (`src/fx/Sfx.ts`: canhão, impacto na madeira, pedra, água, flecha, choque de armas). Nenhuma amostra de áudio externa. O arqueiro (`public/characters/archer.*`) segue o mesmo pipeline MakeHuman CC0.

Gerados pelo projeto na etapa 4 (tudo procedural; as fotos de referência enviadas pelo usuário serviram só como referência visual de cor/forma e **não** foram incorporadas ao jogo):

| Asset | Origem |
|---|---|
| `public/textures/terrain_{puna,bofedal,path,snow,tilled}_*` (solo de puna, turfa de bofedal, terra batida de caminho, neve/rocha alta, terra lavrada escura e úmida, refeita com referência visual das lavouras do Tropico 5 — apenas referência, nenhum asset do jogo foi usado) | `scripts/textures/terrain2.ts` |
| `public/textures/andes_atlas.webp` (ichu lateral e visto de cima, tola, gramíneas de puna, ciperáceas, flores, folhas e partes das culturas) | `scripts/textures/andes.ts` |
| Culturas (batata, quinoa, cevada, fava — 7 estágios cada) | `src/farm/CropModels.ts` (geometria em tempo de execução) |
| Ovelhas (malha lofted com lã deslocada por ruído, 16 ossos, animações assadas em texturas — VAT) | `src/animals/SheepModel.ts` |
| Cordilheira distante, lago andino, caminhos | `src/render/FarMountains.ts`, `src/render/Water.ts`, `src/world/MapGenerator.ts` |
| Ferramentas agrícolas (enxada, foice, cajado, tesoura de tosquia), cestos, sacos, fardos de lã | `src/units/Equipment.ts`, `src/farm/Farmer.ts`, `src/buildings/Castle.ts` |

Gerados pelo projeto na etapa 5 (tudo procedural, em tempo de execução; nenhum asset do Age of Empires III foi usado — apenas inspiração de estilo):

| Asset | Origem |
|---|---|
| Edifícios (casa, quartel, estábulo, mercado, universidade, ferreiro, porto) e objetos de cena (carroças, alvos, bonecos de treino, cavaletes, bancas, estandartes) | `src/buildings/BuildingModels.ts` (texturas de cantaria/reboco/madeira/ardósia já existentes, tons por vértice) |
| Cavalos (malha, esqueleto, pelagens, arreios, caparazão) e animações de marcha | `src/animals/HorseModel.ts` |
| Animações de construção, ferreiro, estivador e do cavaleiro | `src/anim/BuildClips.ts`, `src/anim/MountedClips.ts` |
| Nau mercante (cargueiro) | `src/naval/ShipTypes.ts` (classe `cargo`) com o `ShipBuilder` existente |
| Ícones da interface (SVG desenhados à mão) e miniaturas dos menus (renderizadas dos próprios modelos) | `src/ui/Icons.ts`, `src/ui/Thumbs.ts` |
| **Revisão:** Igreja, Taverna e nova Universidade (colégio com claustro e observatório) | `src/buildings/BuildingModels.ts` |
| **Revisão:** cavalo anatômico (campo de distância + Surface Nets, pelagens, crina/cauda/feathers em cartões com textura de pelos gerada em canvas), manta e caparazão com padrões heráldicos próprios (flores-de-lis e leões desenhados em código), sela moldada, crineira e chanfron | `src/animals/HorseAnatomy.ts`, `src/animals/HorseModel.ts` |
| **Revisão 2:** musculatura e sulcos do cavalo, oclusão por vértice, pelo curto procedural no sombreador, textura de crina/cauda com fios individuais (canvas), armadura de placas gerada da malha MakeHuman CC0 com lâminas no sombreador, capa de lã com sarja e forro, rédeas de couro | `src/animals/HorseAnatomy.ts`, `src/units/PlateShell.ts`, `src/units/RiderGear.ts`, `src/units/Cavalry.ts` |
| **Revisão:** capa bordada, elmo fechado com penacho, peitoral/espaldares, lança com flâmula | `src/units/RiderGear.ts` |
| **Revisão:** ilustrações das pesquisas e melhorias (SVG vetorial desenhado em código) | `src/ui/StudyArt.ts` |

| **Agricultura/pecuária v2:** montes de esterco, balde de leite, cesto de esterco, prévias de expansão, ícones e ilustrações das novas pesquisas (procedurais/SVG em código) | `src/farm/FarmSystem.ts`, `src/animals/Herd.ts`, `src/animals/Shepherd.ts`, `src/ui/Icons.ts`, `src/ui/StudyArt.ts` |

| **Arco 1 — Os Senhores da Tempestade:** bárbaros, Tharok, Aldren e Valerius (variantes da malha MakeHuman hm08 CC0 com roupas, peles, pinturas e barbas pintadas em código), aldeia bárbara (cabanas, salão, paliçada, fogueiras, totens), espadas bárbara e dos Ventos, escudo e armadura dos Ventos, minério de Aeralita | `scripts/characters/`, `src/storm/BarbarianModels.ts`, `src/storm/TribeVillage.ts`, `src/units/Equipment.ts`, `src/units/PlateShell.ts`, `src/resources/Deposits.ts` |
| **Arco 1:** lobos (campo de distância + Surface Nets, 3 pelagens, pelo em cartões alfa gerados em canvas, esqueleto e animações procedurais com IK das patas) | `src/storm/WolfModel.ts` |
| **Arco 1:** eletricidade da Lâmina da Tempestade (arcos por deslocamento de ponto médio, faíscas, clarões), sons sintetizados (trovão, estalos, uivo) | `src/storm/StormFX.ts`, `src/fx/Sfx.ts` |
| **Arco 1:** retratos de Aldren (conselheiro), Valerius (general) e Tharok — imagens fornecidas pelo usuário para uso no jogo, recortadas e reduzidas para 256 px | `public/ui/portraits/*.webp` |
| **Heróis:** modelo de Kael gerado pelo usuário no **Meshy** (meshy.ai) a partir da folha de referência própria (`docs/reference/kael_sheet.png`), malha e texturas PBR 2048 (fonte: `assets-src/characters/kael_meshy.glb`). Licença conforme o plano Meshy do usuário (plano gratuito: CC BY 4.0, atribuição "Meshy"; planos pagos: uso privado/comercial do usuário). Esqueleto, pesos, LODs e correção de texturas feitos por `scripts/characters/importMesh.ts` (referência de pesos: MakeHuman hm08 CC0). Espada ancestral procedural (`Equipment.ts` `createKaelSword`). Retrato renderizado do próprio modelo (`view=portrait`) | `public/characters/kael.*`, `public/ui/portraits/kael.webp` |
| **Exército do reino:** lanceiro gerado pelo usuário no **Meshy** (fonte: `assets-src/characters/lanceiro_meshy.glb`, texturas 1024), mesma licença do plano Meshy do usuário. Importado por `importMesh.ts lanceiro` (esqueleto medido, pesos do MakeHuman hm08 CC0, mãos MakeHuman transplantadas com a pele do rosto). Lança procedural (`Equipment.ts`: haste de 16 lados, ponta em folha `leafBlade`, alvado com anéis e cravos, conteira) | `public/characters/lanceiro.*` |
| **Exército do reino:** espadachim gerado pelo usuário no **Meshy** (fonte: `assets-src/characters/espadachim_meshy.glb`), mesma licença e mesmo processo (`importMesh.ts espadachim`). Espada de armas procedural (`swordBlade`: seção lenticular com sulco, guarda arqueada, cordões na empunhadura, pomo em roda) e bainha com bocal/ponteira | `public/characters/espadachim.*` |
| **Exército (todas as facções):** arqueiro gerado pelo usuário no **Meshy** (fonte: `assets-src/characters/arqueiro_meshy.glb`), mesma licença e mesmo processo (`importMesh.ts arqueiro`). Arco, flechas e aljava procedurais (`Equipment.ts`) | `public/characters/arqueiro.*` |
| **Cavalaria leve:** cavaleiro e cavalo gerados pelo usuário no **Meshy** como uma peça só (fonte: `assets-src/characters/cav_leve_meshy.glb`, sementes de separação em `assets-src/characters/seg/cav_leve.json`), mesma licença do plano Meshy do usuário. Separados por `segmentMounted.ts`; o cavaleiro é importado em modo montado (`MOUNTED_SEG=… importMesh.ts <glb> cav_leve`: articulações medidas sentado, posse dos membros pela superfície dos ossos, pontes braço–coxa cortadas, mãos MakeHuman com a cor da luva) e o cavalo por `importHorse.ts` (esqueleto procedural do jogo ajustado à pose, pesos transferidos, base interna nos buracos sob o cavaleiro) | `public/characters/cav_leve.*`, `public/horses/horse_lc.*` |
| **Guerreiros de Tharok:** guerreiro bárbaro gerado pelo usuário no **Meshy** (fonte: `assets-src/characters/barb_guerreiro_meshy.glb`), mesma licença do plano Meshy do usuário. Importado por `importMesh.ts … barb_guerreiro` (posse dos braços pela superfície dos ossos — mangas fundidas ao casaco —, manto de pele preso à clavícula/peito, úmero do MakeHuman hm08 CC0 inserido sob o manto com a cor da manga, mãos MakeHuman). Espada e escudo redondo procedurais do jogo | `public/characters/barb_guerreiro.*` |
| **Cavalaria pesada:** cavaleiro de armadura e cavalo com barda gerados pelo usuário no **Meshy** (fonte: `assets-src/characters/cav_pesada_meshy.glb`, sementes em `assets-src/characters/seg/cav_pesada.json`), mesma licença e mesmo processo da cavalaria leve (`importMesh.ts … cav_pesada` com topo do elmo sem o penacho e cotovelo/punhos marcados em `ELBOW`/`HAND_TIP`; `importHorse.ts … horse_hc`, caparazão e testeira seguem o tronco). Lança procedural do jogo (`RiderGear.lance`) | `public/characters/cav_pesada.*`, `public/horses/horse_hc.*` |
| **Arqueiro a cavalo:** arqueiro de casaco vermelho e cavalo com manta gerados pelo usuário no **Meshy** (fonte: `assets-src/characters/cav_arqueiro_meshy.glb`, sementes/rédeas/regras de cor em `assets-src/characters/seg/cav_arqueiro.json`), mesma licença e mesmo processo da cavalaria leve (`importMesh.ts … cav_arqueiro` com cotovelos/pontas das mãos em `ELBOW`/`HAND_TIP`, mangas `SLEEVE`, mãos nuas `BARE_HAND`; `importHorse.ts … horse_ha`). Arco procedural do jogo | `public/characters/cav_arqueiro.*`, `public/horses/horse_ha.*` |
| **Carroça e cavalo de tração:** conjunto cavalo alazão + carroça de duas rodas fornecido pelo usuário (gerado por ele num gerador 3D e exportado pelo Blender glTF I/O; fonte: `assets-src/characters/cavalo_tracao_carroca.glb`), licença conforme o serviço/plano usado pelo usuário. Peças separadas: a carroça (caixa e banco, rodas raiadas com pivôs, varais e tirantes, encaixes `SOCKET_*`) vai por `scripts/characters/exportCart.ts` (texturas em WebP); o cavalo com cabeçada e coleira é juntado por `prepDraftHorse.ts` (pelagem por cor de vértice × micropelagem repetida) e importado por `importHorse.ts … horse_draft -` (esqueleto procedural do jogo ajustado à pose, pesos transferidos, sem cavaleiro) | `public/carts/carroca_tracao.glb`, `public/horses/horse_draft.*` |
| **Lobos:** lobo cinzento gerado pelo usuário no **Meshy** (fonte: `assets-src/characters/lobo_meshy.glb`, malha 10k triângulos e texturas PBR), mesma licença do plano Meshy do usuário. Importado por `scripts/characters/importWolf.ts` para o esqueleto procedural dos lobos (`storm/WolfModel` `BONE_DEF`): modelo endireitado, pose do esqueleto ajustada por grupos (cauda separada das patas), pesos da superfície procedural + posse das patas pela altura das articulações, mandíbula pela linha da boca da textura, LODs 10k/4,7k/1,1k. Animação procedural do jogo (marchas, poses, mordida, morte). Usado pelos lobos da floresta e pela alcateia da mina de Aeralita | `public/wolves/lobo.*` |
| **Arco 1:** ilustrações das pesquisas do arco (SVG em código) | `src/ui/StudyArt.ts` |

As imagens de referência enviadas pelo usuário (cavaleiros, cavalaria pesada, arqueiro montado) serviram apenas como referência visual de proporções, cores e equipamento; nenhuma foi incorporada ao jogo.

Caso no futuro sejam usadas bibliotecas externas (ex.: Poly Haven, ambientCG — CC0), registrar aqui nome, URL e licença.

Gerados pelo projeto na expansão da Chapada (cerrado de altitude inspirado no Jardim de Maytrea e no Morro da Baleia, Chapada dos Veadeiros — referência apenas geográfica/botânica, nenhuma foto ou asset externo incorporado; tudo procedural):

| Asset | Origem |
|---|---|
| `public/textures/terrain_{cerrado,laterite,quartzite,qsand}_*` (capim do cerrado verde-dourado, solo laterítico avermelhado, quartzito estratificado com liquens escuros, areia quartzosa) | `scripts/textures/terrain3.ts` |
| `public/textures/cerrado_atlas.webp` (capins dourado/verde/com sementes e vistos de cima, folha de buriti verde e seca, canela-de-ema, chuveirinho, folhagem de árvores do cerrado, quaresmeira roxa, pau-santo, arbustos, floradas, ciperáceas da vereda, bromélia) | `scripts/textures/cerrado.ts` |
| Buriti, árvores tortuosas (3 tipos), canela-de-ema, arbustos nativos, touceiras, quartzito | `src/vegetation/CerradoModels.ts`, `src/vegetation/CerradoVegetation.ts` (geometria em tempo de execução) |
| Relevo da Chapada, Morro da Baleia, veredas e horizonte de chapadões | `src/world/MapGenerator.ts` (`makeChapadaHeight`), `src/render/FarMountains.ts` (`createChapadaHorizon`) |

Gerados pelo projeto na expansão das Areias do Norte (inspirada no Jalapão — referência apenas geográfica/botânica; nenhuma foto, som ou asset externo incorporado; tudo procedural):

| Asset | Origem |
|---|---|
| `public/textures/terrain_{dune,beach,peat,sandstone}_*` (areia laranja das dunas com marcas onduladas do vento, areia clara de praia de rio, turfa escura e úmida de vereda, arenito ocre em estratos horizontais) — camadas 4–7 da terceira texture array | `scripts/textures/terrain4.ts` |
| Relevo do módulo (lomba, cordões de dunas, serra de arenito com ravinas e patamar do mirante, rio com praia e corredeira, córrego com nível calculado do relevo, veredas) e continuação no horizonte | `src/world/Areias.ts`, `src/world/MapGenerator.ts`, `src/render/FarMountains.ts` |
| Rio e córrego com corrente (mapa de fluxo) e corredeira — mesmo material de água do lago | `src/render/AreiasWater.ts`, `src/render/Water.ts` |
| Pontes de madeira (cavaletes, longarinas, tabuado, guarda-corpo) onde as trilhas cruzam a água — texturas de madeira dos edifícios | `src/buildings/Bridges.ts` |
| Vegetação do módulo (cerradão, campo cerrado, campos de capim dourado, ipês amarelo/roxo/branco — copa florida tingida no material —, buritis, arbustos, blocos de arenito, ciperáceas) — reutiliza os modelos do cerrado; formações em `src/world/AreiasZones.ts` | `src/vegetation/CerradoVegetation.ts` |
| Sons de ambiente (rio, corredeira, vento nas folhas, passos em areia/cascalho/terra úmida/tábuas) sintetizados em WebAudio | `src/fx/Ambience.ts` |
| Minimapa e mapa grande (gerados do `WorldMap` em tempo de execução) | `src/ui/Minimap.ts` |

## A Coroa da Serra (lote `rp_*`, fornecido pelo usuário)
- Origem: pasta do Drive do usuário "Campanha — A Coroa da Serra" (GLBs estáticos com texturas embutidas, gerados para o projeto; hashes conferidos com `rp_manifesto.json`). Cópia de trabalho em `assets-src/coroa_da_serra/` (originais não alterados; prévias `*_previa.png` fora do versionamento).
- `rp_rei_branor.glb` → `scripts/characters/mergeParts.ts` (une corpo + manto, debrum, gola e fecho num atlas 2048²) → `assets-src/characters/branor_merged.glb` → `importMesh.ts … branor` → `public/characters/branor.*`.
- `rp_leal_vardano_a.glb` → `mergeParts.ts` → `assets-src/characters/leal_a_merged.glb` → `importMesh.ts … leal_a` → `public/characters/leal_a.*`.
- `rp_leal_vardano_b.glb` → `mergeParts.ts` → `assets-src/characters/leal_b_merged.glb` → `importMesh.ts … leal_b` → `public/characters/leal_b.*` (tom das mãos tirado do antebraço).
- Kit `rp` (`public/rp/`, gerado por `scripts/pv/build.ts` com o mesmo pipeline do País do Vento: texture array, LODs, encaixes `SOCKET_*`): barcos (`barco_batedor`, `barco_colonos`, `barco_arqueiros`, `barco_carga`, de `01 Frota do jogador`), edifícios da fronteira (`armazem`, `base_militar`, `forte`, `oficina_cerco`, `estabulo`, de `02 Bases e construções`), `carroca` e cargas (`carga_minerio`, `carga_sacos`, `carga_caixotes`, de `04 Carroças e cargas`), refúgio (`acampamento_branor`, `horta_refugio`, de `03 Branor e o refúgio`) e nós de recurso (`no_argila`, `no_ferro`, `no_ouro`, `no_enxofre`, de `05 Recursos`). Colisão derivada da própria malha (`kitShape` em `buildings/Building.ts`).
- Ilustrações das missões (`06 Ilustrações das missões`, `rp_m00…m06`) → `public/campaign/*.jpg` (reduzidas, sem rótulos).
- Bombarda de campanha (unidade de cerco) e balas de pedra: geometria procedural própria (`campaign/Siege.ts`) com os materiais dos edifícios.

## A Coroa Cativa (lote `cc_*`, fornecido pelo usuário)
- Origem: 16 GLBs estáticos e `cc_guia_para_claude.txt` enviados pelo usuário na conversa (o pacote do Drive não estava público; manifesto, retratos prontos, textura quadrada da carta e capturas PNG do pacote não foram recebidos). Cópia de trabalho em `assets-src/coroa_cativa/` (originais não alterados).
- Kit `cc` (`public/cc/`, `scripts/pv/build.ts cc`): navios `nau_capitania`, `navio_desembarque`, `navio_escolta` (rampas `GANGWAY_*_PIVOT`, postos `TROPA_*`/`CAVALO_*`/`PROVISOES_*`), `cela`, `abrigo`, `tenda`, `palicada`, `estandarte`, `provisoes`, `carta`, `pergaminho`, `escudo` (escudo do falcão da infantaria). Vela e bandeira da capitânia capturada: camadas alternativas (troca por instância, material compartilhado intacto). Os PNGs `cc_vela_capitania_capturada.png`/`cc_bandeira_capitania_capturada.png` do pacote não foram recebidos: o build gera uma versão provisória (bordô → azul do reino, emblema esmaecido) e usa os arquivos entregues se forem colocados em `assets-src/coroa_cativa/`.
- Personagens: `cc_infantaria_desembarque.glb`, `cc_marinheira.glb`, `cc_almirante.glb`, `cc_piloto.glb` → `mergeParts.ts` → `assets-src/characters/cc_*_merged.glb` → `importMesh.ts` → `public/characters/cc_infantaria|cc_marinheira|cc_almirante|cc_piloto.*`. Na piloto, a peça `Lenço_da_piloto` vem deslocada sobre a boca no GLB de origem (parecia uma mordaça, com nariz e dentes atravessando): fica de fora na junção (`SKIP=Lenço_da_piloto mergeParts.ts`), no personagem e no retrato.
- Ilustrações (`public/campaign/cc_*.jpg`): retratos do almirante e da piloto e o pergaminho renderizados dos próprios GLBs (`tools/glb.html`); a carta de bordo é a textura embutida em `cc_carta_de_bordo.glb`; a arte da frota é uma captura do próprio jogo (frota cc chegando ao lago).

## Trilha sonora (fornecida pelo usuário)
- 11 faixas instrumentais fornecidas pelo usuário, geradas por ele no Suno (metadado "made with suno" em cada arquivo): Dawn on the Lake, Village Pulse, The Rope Bridge Grin, The Pass Awaits, Golden Dunes to Spring, Night Forest, The Dawn's Defiance, The Fox's Path Above Clouds, Kael's Ascent, The Lantern's Answer, Rooftop Dash. O direito de uso comercial segue o plano da conta Suno do usuário (planos pagos concedem uso comercial).
- Arquivos: `public/music/musica_01…11.mp3` (MP3 original, sem reconversão) + `index.json` (títulos e durações).
