# CLAUDE.md — Diretrizes permanentes do projeto

Jogo de estratégia medieval em tempo real, 3D, inspirado visualmente em *Age of Empires III: Definitive Edition*.
Plataforma principal: **Android (landscape)** via Capacitor. Durante o desenvolvimento: versão web (Vite).

## Regras de escopo
- O desenvolvimento é **progressivo e aprovado por etapas**.
  - Etapa 1 (aprovada): mapa, ambiente, câmera e desempenho.
  - Etapa 2 (aprovada): personagens, animações, extração/transporte de madeira, ouro, ferro e argila, Castelo Real, guerreiros. Preservar tudo o que foi aprovado.
  - Etapa 3 (aprovada): navegação, navios de guerra (caravela, nau, galeão), combate naval, bombardeio, arqueiros embarcados, transporte/embarque/desembarque de tropas e simulação de invasão naval (painel de testes temporário).
  - Etapa 4 (aprovada): expansão do mapa a oeste (aldeia ampliada, floresta com caminhos, pastizal andino, áreas úmidas, cordilheira), agricultura (batata, quinoa, cevada, fava), ovelhas/pastoreio, comida e lã, refinamentos da etapa 3.
  - Etapa 5 (atual, aguardando aprovação): início oficial (Porto + 8 trabalhadores + cargueiro), construção física de edifícios, economia/impostos/satisfação/imigração/exportação/mercado, fertilidade, recrutamento (Quartel, Estábulo com cavalaria), formações, construção naval, Universidade, Ferreiro, salvamento.
- **Não** criar missões obrigatórias, campanhas, IA inimiga ou invasões automáticas; não adicionar edifícios, culturas, animais ou regiões além dos listados sem aprovação explícita. A invasão naval da etapa 3 fica disponível só para testes (`__game.scenario`).
- Preservar a qualidade do mapa aprovado (vegetação, terreno, lago, iluminação, câmera) — não reconstruí-lo.
- Não gerar APK sem pedido explícito. Não executar `npx cap add android` sem pedido.
- Não reutilizar assets proprietários (Age of Empires ou outros). Somente assets próprios/procedurais ou com licença compatível (CC0 etc.), registrando a origem em `docs/ASSETS.md`.

## Direção de arte
- Realismo natural com proporções reais (abeto-branco 10–20 m, humano ~1,8 m). Nada de estética de maquete, LEGO, cartoon ou low-poly evidente.
- Árvores nunca como cones simples: usar cards de folhagem com textura alfa, normais volumétricas, AO por vértice, variação por instância.
- Terreno contínuo e ondulado, misturas graduais por altura (height blending), normal maps, sem repetição visível.
- Cores naturais, sem saturação exagerada; sem filtros cinematográficos que prejudiquem a leitura do jogo.
- Não "resolver" nitidez com sharpening: corrigir na fonte (mipmaps, anisotropia, resolução, alpha coverage).

## Personagens (diretrizes permanentes)
- Humanos são malhas integradas com rig e skinning, derivadas da malha base **MakeHuman hm08 (CC0)** via `scripts/characters/` — nunca bonecos geométricos, LEGO, manequins ou robôs. Exceção aprovada pelo usuário: personagens com modelo externo realista (Meshy etc., licença registrada em `docs/ASSETS.md`) importados por `scripts/characters/importMesh.ts` para o mesmo esqueleto de jogo — um personagem por vez, aguardando aprovação (Kael; exército do reino: `lanceiro`, `espadachim` — só facção `kingdom`, os invasores mantêm a variante MakeHuman tingida). Mãos das malhas importadas são substituídas pelas do MakeHuman (dedos reais); a Armadura dos Ventos não desenha carapaça sobre modelos importados.
- Roupas = deslocamento da própria malha + geometria extra (saias/barra) com pesos coerentes; textura pintada no layout UV do MakeHuman (rosto, lábios, sobrancelhas, olhos, barba, tecidos, couro, malha metálica).
- Variação individual por tintura de classes (pele, cabelo, roupa primária/secundária) no material — não duplicar texturas.
- Esqueleto de jogo com 52 ossos + pontos de fixação (`grip_L/R`, `carryShoulder`, `back`, `hipLeft`). Nomes com `_L/_R` (o GLTFLoader remove pontos).
- Animações são **autorais e procedurais** (`src/anim/`): poses de alto nível com IK de pernas (pés plantados, sem deslizar) e de braços; clipes amostrados por esqueleto e compartilhados por todas as instâncias da variante.
- A cadência dos passos sempre casa com a velocidade real (`clip.userData.speed`); nunca mover um personagem sem animação de locomoção correspondente.
- Ferramentas de duas mãos são posicionadas a cada frame pela reta entre `grip_R` e `grip_L` (contato exato com as mãos). Cada atividade tem clipe e ferramenta próprios (machado, picareta, pá) — não reutilizar o golpe de machado para mineração/escavação.
- Eventos de clipe (`impact`, `grab`, `release`, `toss`...) sincronizam partículas, extração e entrega.

## Economia e trabalho
- Recursos só contam após **entrega física** na área de recebimento do castelo (pilhas visíveis crescem).
- Valores de balanceamento ficam em `src/config/balance.ts` (capacidade, quantidades, golpes por carga, velocidades).
- Trabalhadores: máquina de estados em `src/units/Worker.ts`; navegação A* em `src/game/NavGrid.ts` (grade de 1 m sobre `WorldMap`); reservas de árvores/vagas de trabalho evitam sobreposição.
- Nada pode "teleportar": madeira e minério são visíveis do corte/extração até o depósito.

## Guerra naval (diretrizes permanentes, etapa 3)
- Três classes distintas (`src/naval/ShipTypes.ts`): caravela (pequena, ágil, velas latinas), nau (média, castelos altos, redondas + latina), galeão (grande, duas cobertas de canhões, lento). Nunca um navio escalado — cada classe tem casco, mastreação e atributos próprios.
- Navios são procedurais (`ShipBuilder`): casco lofted com tábuas, cordame, velas de lona (atributo `aSail`, rasgos/queimado por uniform), bandeiras (`aFlag`), canhões instanciados. Proporções reais (humano 1,8 m).
- Física (`Ship`): aceleração/desaceleração progressivas, inércia de giro por porte, raio de giro, adernamento, balanço nas ondas, recuo dos canhões. A proa "sente" o fundo: nunca atravessar terreno.
- Navegação naval: `NavalNav` (grade de 2 m, profundidade + clearance por transformada de distância, A* considerando calado e boca). `landingSite()` acha ancoradouro + praia.
- IA (`NavalAI`): ordens `move/engage/bombard/land/retreat`; posicionamento de costado; fogo sempre oportunista dentro do arco de ±38° da perpendicular; retirada abaixo de 25% de resistência; fogo naval em terra evita as próprias tropas.
- Projéteis são objetos visíveis com balística (pooling em `NavalWorld`); impactos diferenciados por superfície (navio, edifício, água, solo). Explosões modernas são proibidas — fumaça de pólvora, lascas, poeira, colunas d'água.
- Estados de dano: intacto → danificado → crítico (fumaça, fogo, velas rasgadas, mais lento) → destruído (perde governo, aderna e afunda gradualmente, destroços). Navio nunca "some" sem animação.
- Tropas a bordo ficam em postos (`DeckSlot` troop/archer) e seguem o movimento do convés via `Unit.carrier`; deslocamentos scriptados (prancha, escada, bote) via `Unit.transfer`. Nada de spawn instantâneo em terra.
- Desembarque (`Transport.LandingOp`): aproximação → estabilização com âncora → prancha (caravelas, perto da margem) ou bote a remo (naus/galeão, que não encalham) → saída individual → formação → marcha. Embarque inverso: `embarkViaPlank`.
- Cenário reproduzível em `naval/Invasion.ts` (fases: aproximação, batalha naval, bombardeio, desembarque, invasão terrestre). O painel `ui/NavalPanel.ts` é temporário (testes).
- Limites de fumaça/fogo/partículas (`SpriteFX` cap) vêm do perfil de qualidade; detalhes dos navios (cordame, miudezas) somem acima de ~140 m.

## Expansão, Andes e agricultura (diretrizes permanentes, etapa 4)
- Mundo retangular `MAP.bounds` (x −736…288, z −288…288, 1 m); áreas jogáveis em `PLAY_AREAS` (aldeia + região andina). `WorldMap.isPlayable` e a câmera respeitam a união. Novos sistemas usam `ScalarGrid` retangular (`world/Grid.ts`).
- Regiões definidas em `MapConfig` (`VILLAGE`, `ANDES`, `CORDILLERA`, `PATHS`, `ANDES_LAKE`). Transições sempre por máscaras contínuas (`andes`, `wet`, `path`, `village`) — nunca linhas retas visíveis.
- Terreno em chunks de 128 m (`render/Terrain.ts`) com 4 LODs, saias e construção progressiva; material com 10 camadas (2 texture arrays) + `splatB` + textura dinâmica de campos (leiras procedurais retas, orientadas pelo campo) + textura de cobertura das lavouras vista de longe (`canopyTex`).
- Caminhos: spline com largura variável, leve rebaixo, `pathClear` exclui árvores; `NavGrid` dá desconto de custo nos caminhos. Água rasa custa mais; profundidade > 0,55 m bloqueia.
- Água da região andina: **um único lago** (`ANDES_LAKE`, `WorldMap.lake2Distance/lake2Level`) renderizado com a mesma classe `Water` do lago principal (sem reflexo planar extra). Riachos e bofedais foram removidos a pedido do usuário.
- Pastizal = páramo verde (referência: foto do usuário): solo coberto de capim/musgo verde, solo de puna só em encostas e pequenas clareiras, touceiras volumosas de ichu misturando verde e dourado (variedade escolhida por instância via `atlasVariantU`, uma chamada por forma/LOD), capim baixo entre as touceiras, pontilhado de ichu no sombreador do terreno à distância.
- Cordilheira próxima é terreno real; a distante é `FarMountains` (malha de baixa resolução com o mesmo relevo, `makePunaHeight`). Neve só nos picos mais altos. Nada de cones/pirâmides/paredes.
- Vegetação andina (`AndesVegetation`): ichu com cards laterais + cúpula vista de cima, tola, gramíneas, ciperáceas, flores, rochas — 3 LODs, sombra só no LOD0. Árvores na puna só isoladas.
- Agricultura (`src/farm/`): só batata, quinoa, cevada e fava (`CropTypes`), cada uma com modelos próprios por estágio (`CropModels`). Campos (`Field`) são lotes retangulares de aspecto natural (referência: Tropico 5 — cantos suaves, lados levemente irregulares, fileiras retas ao longo das curvas de nível, plantas em grade), sem bases elevadas: a terra lavrada é pintada na textura e cada planta fica na altura real do solo. Validação: declividade, obstáculos, área, água (fava).
- Agricultores (`Farmer`) e pastor (`Shepherd`) são papéis do `Worker` — mesmas malhas humanas, clipes em `anim/FarmClips.ts`, ferramentas acompanhando as mãos, produção visível até a entrega no castelo (comida e lã).
- Ovelhas (`src/animals/`): malha procedural com animação assada em textura (VAT) e `InstancedMesh` com 2 LODs; `Herd` simula comportamento coletivo (pastar, andar, correr, descansar, beber, alerta, seguir o pastor) e continua simplificado fora da vista. Nunca primitivas.
- Balanceamento de crescimento, colheita, lã e reprodução em `BALANCE.farm` / `BALANCE.sheep`.

## Reino, economia e interface (diretrizes permanentes, etapa 5)
- Início: só o Porto (`Port`, posição escolhida na margem do lago com profundidade para o cargueiro), 8 trabalhadores, o estivador fixo e o cargueiro. O castelo aprovado é o modelo do **Salão Real** (construído pelo jogador). Antes dele, o Porto é o armazém e ponto de reunião (`StoreRef`).
- `game/KingdomController` orquestra jogo e interface; `game/Economy` (estoque interno, fila de exportação no Salão, armazém do Porto, carga embarcada, em trânsito, caixa `coins` separado do ouro bruto), `game/Kingdom` (população, satisfação, impostos, consumo, imigração, pesquisas e melhorias como multiplicadores), `game/Market` (preços que oscilam suavemente com oferta/demanda), `game/Trade` (cargueiro, estivador, carregadores), `game/Recruit` (Quartel, Estábulo, formações, estaleiro), `game/Save` (localStorage).
- Nenhum recurso existe em dois lugares: cada transferência tira de um estoque e põe no outro; a venda só é contabilizada na partida do navio, ao preço vigente.
- Edifícios (`buildings/BuildingTypes`, `BuildingModels`, `Building`, `BuildingSystem`): modelos procedurais inspirados no Age of Empires III medieval (térreo de pedra com cunhais, enxaimel projetado, telhados íngremes de telha/ardósia/colmo, lucarnas, chaminés, venezianas, floreiras, estandartes, objetos de cena). Materiais agrupados por textura com tom por vértice (≈ 6 malhas por edifício). Construção revela de baixo para cima (`uCut`, sombra respeita o corte) com andaimes que sobem com a obra; o construtor (`units/Builder`) leva material, nivela o terreno com a enxada e martela.
- Trabalhadores: `available` (sem função, indo/estando no ponto de reunião), lenhador por toque = 3 árvores próximas e volta, minas contínuas, `recall()` entrega a carga e volta. Recrutas entram fisicamente no edifício e saem equipados; a população total não muda na conversão.
- Cavalaria (`units/Cavalry`, `animals/HorseModel`): cavalo procedural com esqueleto/skinning, IK das patas (cascos plantados), passo/trote/galope pela velocidade real; cavaleiro = avatar MakeHuman com clipes montados (`anim/MountedClips`, mesmos nomes dos clipes a pé para reaproveitar a IA de combate). Combate montado com clipes próprios: corte lateral inclinando-se para fora da sela e corte por cima de pé nos estribos, lança em pé no repouso e em riste sob o braço na carga (cruza sobre o pescoço), estocada com choque, reação ao golpe com tranco; arqueiro montado atira à frente, aos lados e para trás (`arShootL/R/B`, escolhidos pelo lado do alvo). Cavalo reage (`Horse.react`: recuo ou empinar com patas escarvando e orelhas para trás); carga a galope atropela (dano pesado, sem defesa). Capa usa o encaixe `cloak` (segue o rumo do tronco e só parte da inclinação).
- Cavalaria importada (Meshy, uma classe por vez, `IMPORTED_CAV` em `units/Cavalry`): o modelo vem como cavaleiro+cavalo numa peça; `scripts/characters/segmentMounted.ts` separa por sementes (`assets-src/characters/seg/<id>.json`). Cavalo: `scripts/characters/importHorse.ts <glb> <id> <seg.json>` — ajusta o esqueleto procedural do jogo à pose (descida por coordenadas, chamfer), liga na pose ajustada (repouso neutro das pernas = procedural; pescoço/cabeça/cauda = `extras.restQ`), pesos dos k vizinhos posados + suavização, base interna (tronco do LOD1 sob a superfície) que tampa os buracos deixados pelo cavaleiro; saída `public/horses/<id>.*`, carregada por `loadHorseModels` (dequantização por malha via IBM). Cavaleiro: `MOUNTED_SEG=<seg.json> importMesh.ts <glb> <variante>` — escala pela altura sentado, articulações medidas (cotovelo pelo eixo da manga, punho/dedos seguindo o tubo do antebraço), repouso em pé desrotacionado para os clipes montados reproduzirem a malha sentada, posse dos membros pela distância à superfície dos ossos (raios do MakeHuman) com normal voltada para fora, pontes braço–coxa removidas, mãos MakeHuman com a cor da luva (`GLOVED`); penachos não contam na altura (`PLUMED`); quando punhos/antebraços estão fundidos ao cinto, cotovelo e pontas dos dedos são marcados à mão (`ELBOW`, `HAND_TIP`, verificados com `DEBUG_W` + `MARK`). Sela: `MODEL_SADDLE`. Importadas: leve (`cav_leve`/`horse_lc`), pesada (`cav_pesada`/`horse_hc`, lança do jogo). Verificação no visualizador `tools/horse.html?model=<id>&rider=<variante>&clip=…`; `DEBUG_W=<glb>` (cores por cadeia, `DEBUG_BONES=1` por osso do braço) no importador.
- Revisão da etapa 5: Igreja (+8) e Taverna (+6) aumentam a satisfação (`SATISFACTION_BONUS`); a Universidade é um colégio em quadra com claustro e observatório (não pode lembrar igreja). Personagens e cavalos usam `BALANCE.charScale` (1,22) para leitura de cima — velocidades de clipe compensadas.
- Cavalos (`animals/HorseAnatomy`): superfície implícita (elipsoides + cones arredondados com união suave) → Surface Nets com vértices projetados e normais do gradiente; 3 LODs (≈ 20k / 7k / 2,6k triângulos, `Horse.setLod`); crina em lâminas contínuas + mechas soltas, cauda e feathers em cartões de pelos alfa (alpha-to-coverage). Musculatura por primitivas com união suave pequena + sulcos por subtração suave + oclusão por vértice amostrando o campo; pelo curto no sombreador (`patchCoatShader`: fios orientados pelo fluxo natural do pelo em coordenadas de repouso, some abaixo do pixel). Nunca voltar a tubos/blocos nem a superfícies lisas "infladas". Equipamento dos cavaleiros em `units/RiderGear` (capa de lã com pregas, forro e ondulação; elmo fechado de aço polido; lança com flâmula). Armadura de placas da cavalaria pesada = `units/PlateShell`: carapaça derivada da malha MakeHuman (empurrada pela normal, mesmos pesos de skinning) com lâminas/frinchas/debrum desenhados no sombreador (`aBand`/`aKind`). Rédeas são correias de couro com volume (`Reins` em `Cavalry`), do freio pelo pescoço às mãos.
- Porto: entrada/saída do píer só pela rampa (`Port.pierFoot`/`rampTransfer`), área sob a rampa bloqueada na navegação.
- Câmera: painel no canto (`Hud` campad) com inclinar, girar e aproximar/afastar (segurar repete).
- Pesquisas/melhorias têm ilustração SVG própria (`ui/StudyArt`) e descrição (`desc`).
- Agricultura e pecuária v2: tocar numa lavoura/rebanho abre o `MiniPanel` (`ui/KingdomUI`: `chip`, `stepper`, `actBtn` — ícones, números, pouco texto). Lavouras têm 3 níveis (`BALANCE.farm.levels`: 3/6/9 trabalhadores, área física maior; `FarmSystem.previewExpand/expandField`, grade fixa por chave de planta preserva o estado; plantas novas `fresh` são lavradas/plantadas fora do ciclo). Produtividade = fertilidade × área × trabalhadores (`FarmSystem.productivity`). Adubação (`farm/Fertilizer`): 10 de esterco, trabalhador recolhe, carrega e espalha (`scoopManure`/`spreadManure`), +15 p.p. temporários (`fertBoost`, decai por ciclo, teto 100%). Rebanho (`animals/Herd`): níveis 10/20/30 ovelhas e 2/4/6 pastores (`BALANCE.sheep.levels`, raio físico do pasto), qualidade do pasto (melhoria semeada pelo pastor), saúde, reprodução por espaço/comida/saúde, leite, esterco em montes visíveis, compra de ovelhas que chegam a pé. O jogo começa sem rebanho: o jogador o posiciona (Cultivos → Rebanho, `KingdomController.beginHerd`, prévia com `Herd.surveyAt`; `BALANCE.sheep.found`: 8 ovelhas que chegam pela trilha, o primeiro gratuito, até 3 rebanhos). Pastores (`animals/Shepherd`): conduzir, tosquiar, ordenhar (balde), recolher esterco (cesto), entregar no Salão/Porto. Leite = comida e exportação; esterco só uso interno. Diversidade alimentar (`Kingdom.diversityBonus`: 2→+5 … 5→+20, só alimentos em quantidade suficiente no estoque interno). Pesquisas: Seleção de reprodutores, Técnicas de pastoreio, Manejo sanitário, Técnicas de tosquia.
- Seleção militar (`game/ArmySelect`): botão compacto (canto inferior esquerdo, só aparece com tropas) liga o modo circular — um dedo pressiona e arrasta para abrir o círculo (disco translúcido sobre o relevo); ao soltar, as tropas do reino dentro dele são selecionadas e o modo termina (toque sem arrasto segue como toque normal). `InputController.circle` desvia o arrasto de um dedo da câmera; um segundo dedo cancela o círculo e vira pinça/giro. Anéis verdes (`InstancedMesh`) sob os selecionados; barra inferior com retratos por classe (`classOf`: tipo ou montaria) + Todos + Defender/Recuar/Desmarcar. Três esquadrões: toque seleciona, toque duplo centraliza a câmera, toque longo abre Salvar/Somar/Limpar. Toque duplo num soldado seleciona os próximos (28 m) da mesma classe; com tropas selecionadas, toque no terreno = mover em formação (marca de destino), toque num inimigo = `Recruit.orderAttackTarget`. Trabalhadores, animais e edifícios nunca entram na seleção.
- Modo de teste (`?teste`): aldeia de demonstração completa (`KingdomController.showcase`): todos os edifícios, moradores trabalhando, lavouras, tropas, cavalaria e frota.
- Interface: barra superior compacta com ícones SVG próprios (`ui/Icons`, nunca emojis), bolhas de ação contextuais, painéis com abas (`ui/KingdomUI`), miniaturas renderizadas dos próprios modelos 3D (`ui/Thumbs`); menus só aparecem ao selecionar algo.

## Arco 1 — Os Senhores da Tempestade (diretrizes permanentes)
- Código em `src/storm/`: `StormArc` (controlador da narrativa, falas exatas em `L`, marcadores, rastreador, incursões, recompensas, forja dos Ventos, treino do raio, atalhos `skip()`), `Tribe`/`TribeVillage`/`BarbarianModels` (aldeia de Tharok, 15 trabalhadores, 14 guerreiros, economia e comportamento territorial), `StormBlade` + `StormFX` (Lâmina da Tempestade: arcos elétricos no referencial da lâmina, rastro, impacto, atordoamento; largura mínima em pixels para leitura de longe), `Wolves`/`WolfModel` (alcateia que guarda a mina de Aeralita), `StormConfig` (todo o balanceamento do arco).
- Diplomacia (`Diplomacy.tribe`: neutral/war/allied; facção `wild` hostil a todos). A guerra começa quando tropas do reino entram no núcleo da aldeia ou atacam a tribo. Sem equipamento dos Ventos, o aço comum faz 50% contra lâminas acesas e as tropas debandam após perder 40%.
- Conselheiros (`ui/Advisors`): avisos com retrato que não bloqueiam (8–12 s, fila, fechar), histórico na aba Conselho do Salão Real, conselhos espontâneos baseados em dados com intervalo mínimo. `Tracker` mostra o objetivo atual.
- Pesquisas do arco (`stormSecret`, `windMetallurgy`, `stormScroll`) só aparecem quando desbloqueadas. Equipamentos dos Ventos no Ferreiro (aba Ventos), Lâmina e guerreiros bárbaros no Quartel (aba Tempestade); botão do raio na barra das tropas.
- Nada de missões obrigatórias: o arco avança por descoberta. Modo `?teste`: painel "Arco 1" com câmera nos locais e atalhos de etapa; `__game.storm`.

## Heróis — Kael, Mestre da Tempestade (diretrizes permanentes)
- Rendição de Tharok (fala exata em `StormArc.L.surrender`): aliança permanente, minas e recursos da tribo liberados, tribo continua economicamente ativa e repõe guerreiros; reforços automáticos (`Tribe.updateAid`, `HERO.allies`): um esquadrão sai fisicamente da aldeia quando há inimigos perto de um local do reino, acompanha a ameaça, luta e os sobreviventes voltam. Kael é entregue como prova de lealdade (`HeroSystem.unlock`) — só existe após a rendição.
- O raio é exclusivo de personagens especiais: o Quartel não recruta tropas elementais nem treina a Lâmina (removido); a pesquisa `stormScroll` passa a acelerar a energia de Kael (`Champion.energyMul`).
- Arquitetura modular (`src/heroes/`): `ChampionDef` (registro `Champions`, interface `ChampionKit` de habilidades), `Champion` (estende `Soldier`: atributos Vitalidade/Energia/Fôlego com regeneração, combo de 3 golpes com contato real, guarda que gasta fôlego, esquivas físicas, reações, atordoamento, incapacitação → recuperação no Salão Real, sem morte permanente; IA estratégica com ordens defender/patrulhar/seguir esquadrão/atacar/manter posição/voltar ao Salão), `KaelKit` (Lâmina da Tempestade, Investida Relâmpago, Fúria Celestial), `HeroSystem` (orquestração, modos, painel de ordens, salvamento, arena), `HeroCamera`, `HeroHud`, `HeroFX` (céu escurecendo, relâmpagos nas nuvens, silhueta de dragão, ondas, poeira, cratera). Novo campeão = nova `ChampionDef` + kit + clipes, sem mexer no resto.
- Todo valor (atributos, custos, durações, recargas, câmera, IA, reforços) fica em `heroes/HeroConfig.ts` (`HERO`).
- Modelo: malha realista importada (Meshy, fonte em `assets-src/characters/kael_meshy.glb`) convertida por `scripts/characters/importMesh.ts <glb> kael` — normaliza, ajusta o esqueleto de jogo por ICP articulado do corpo MakeHuman de referência (`kael_mh` em `build.ts`), solda ilhas UV e junções em T, transfere pesos (posse por membro, tabardo misturado quadril/coxas, dedos indicador/anelar/mínimo seguindo o médio), preenche frestas das texturas, LODs ≈ 38k/11k; `GRIP_FIX` corrige a empunhadura. Material com verso (`IMPORTED` em `CharacterAssets`). Espada `kaelSword` própria (`createKaelSword`: lâmina facetada com sulco e raio gravado em textura, guarda curva, empunhadura em espiral, pomo em roda) fora do atlas. Estúdio de personagens: `/tools/studio.html?v=kael`; clipes próprios em `anim/HeroClips.ts` (prefixo `kl`, só carregados para a variante `kael`): parado, andar/correr direcionais com cadência pela velocidade real, combos, guarda, esquivas, reações, atordoamento, canalização, incapacitação/levantar, investida e suprema.
- Dois modos de câmera: estratégica (inalterada, congelada enquanto o modo guerreiro está ativo e restaurada exatamente na volta) e guerreiro (terceira pessoa com órbita, colisão com o relevo, transição suave). A simulação nunca pausa. Botão com o retrato de Kael alterna os modos.
- Controles do modo guerreiro (paisagem): joystick 360° flutuante à esquerda (andar/correr pela intensidade), botões à direita (atacar, defender, esquivar, Lâmina, Investida, Fúria) com anéis de recarga, custo e disponibilidade; arrastar em área livre gira a câmera, pinça aproxima; assistência de mira discreta. A Fúria mira segurando e arrastando a área no chão (X cancela). Teclado no PC: WASD (Shift anda), J ataca, K defende, Espaço esquiva, 1/2/3 habilidades, Esc/Tab volta. Pedidos de habilidade durante um golpe entram numa fila curta.
- Fúria Celestial: 3 s de preparação, dano com queda pela distância e limite de alvos — nunca destrói um exército sozinha; no modo estratégico só é usada com autorização do jogador (painel de Kael).
- Testes (`?teste`): Kael já liberado numa arena de treino em campo aberto (`HeroSystem.startArena`, local escolhido longe de edifícios e tropas); ao assumir o controle chegam ondas contínuas de inimigos (4 espadachins → 6 lanceiros → 8 mistos com arqueiros), que só lutam contra Kael e se reagrupam na arena se ele cair. Painel "Heróis" (liberar Kael, modo guerreiro, arenas de 4/6/8/22 inimigos de classes diferentes, repor guerreiros da tribo, energia cheia); console `__game.heroes`.

## Stack e comandos
- Three.js (WebGL2) + TypeScript (strict) + Vite. Capacitor configurado em `capacitor.config.ts` (webDir `dist`).
- `npm run dev` — servidor de desenvolvimento (acessível na rede local, `--host`).
- `npm run build` — typecheck + build de produção em `dist/` (base relativa `./`).
- `npm run textures` — regenera todas as texturas procedurais em `public/textures/` (determinístico).
  Parcial: `npx tsx scripts/textures/generate.ts terrain rock` / `foliage` / `bark` / `water` / `noise`.
- `npm run screenshots -- <url> <pasta> <low|medium|high>` — capturas nos 3 níveis de zoom + log do console (Playwright). `SIM=<s>` avança a simulação antes das capturas.
- `npx tsx scripts/characters/fetch.ts` — baixa os assets CC0 do MakeHuman para `.cache/` (não versionado).
- Teste da agricultura/rebanho (dev): `window.__game.farmDemo()`.
- Reino (dev): `__game.kc` (ex.: `kc.recruit.recruitKind('lightCav')`, `kc.economy`, `kc.buildings`), salvar/carregar: `__game.saves.save()/load()`.
- Teste da invasão (dev): `window.__game.scenario.start()` e `window.__game.simulate(segundos)` no console/Playwright.
- `npx tsx scripts/characters/build.ts [variante]` — gera `public/characters/*.gltf.json` (glTF com buffers embutidos e quantização KHR_mesh_quantization — servível em qualquer hospedagem; o carregador decodifica o base64 em JS, sem URLs data: nem WebAssembly) e texturas.
- `npm run artifact` — build + página de publicação web (`dist/artifact.html`).
- Visualizador de personagens/animações (dev): `/tools/viewer.html?v=worker_m_a&anim=chop&t=0.5&tool=axe`.

## Arquitetura (src/)
- `core/` — `Game` (loop e orquestração), `Quality` (perfis baixa/média/alta — **todo orçamento gráfico vem daqui**), `Assets` (carregamento; texture arrays decodificadas sem pré-multiplicação).
- `world/` — dados lógicos, independentes da renderização: `MapConfig` (layout do mapa), `MapGenerator` (relevo, máscaras, splat), `WorldMap` (altura, tipos de terreno, caminhabilidade, **recursos**), `Grid`.
- `render/` — terreno, água, céu, iluminação, materiais (`patchMaterial`: vento, fade, sombras de nuvens), `InstancedLayer` + `ChunkGrid` (culling por chunk, LOD, buffers incrementais).
- `vegetation/` — geradores procedurais (árvores com 3 LODs, plantas, rochas, troncos) e distribuição (`VegetationSystem`).
- `camera/`, `input/` — câmera RTS (3 níveis de zoom, pinça ancorada, limites) e entrada unificada toque/mouse/teclado.
- `ui/` — HUD mínimo, barra de recursos, painel da unidade, tela de carregamento.
- `anim/` — `Rig` (referenciais de repouso), `Pose` (solver de pose com IK), `ClipLibrary` (trabalho/locomoção), `MilitaryClips`, `ClipBuilder`.
- `units/` — `CharacterAssets`, `Avatar` (malha+mixer+equipamentos+eventos), `Unit`, `Worker`, `Soldier`, `UnitManager`, `WorkContext`, `Equipment`.
- `buildings/` — `Castle` (Castelo Real + área de recebimento) e `GeoKit` (geometria arquitetônica com UV métrica).
- `resources/` — `Deposits` (ouro, ferro, argila), `FallingTree` (derrubada e divisão do tronco).
- `farm/` — `CropTypes`, `CropModels`, `Field`, `FarmSystem`, `Farmer`. `animals/` — `SheepModel`, `SheepRenderer`, `Herd`, `Shepherd`.
- `game/` — `Economy`, `NavGrid`. `fx/` — `Particles`, `SpriteFX` (fumaça/fogo/água em Points), `WaterDecals` (anéis/espuma/crateras), `Sfx` (sons sintetizados WebAudio). `config/` — `balance`.
- `naval/` — `ShipTypes`, `ShipBuilder`, `Ship`, `NavalWorld` (projéteis, flechas, esteiras, impactos, colisões), `NavalNav`, `NavalAI`, `Transport` (bote, prancha, desembarque/embarque), `Invasion` (cenário).
- `combat/` — `Targets` (interface comum: unidades, navios, edifícios), `CombatSystem` (aquisição de alvos, fuga dos trabalhadores).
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
- Orçamento de referência: < 150 draw calls no perfil médio; triângulos dependem do zoom (ver HUD → toque no FPS).
- Personagens: LOD por distância (12,8k / 4k / 1,4k triângulos), animação a 30/15 Hz para distantes, equipamentos sem sombra fora do LOD0.
- Vegetação rasteira não projeta sombra (exceto samambaias/arbustos). Sombras ajustadas à área visível.
- Não sacrificar a qualidade dos objetos próximos da câmera; reduzir primeiro o que está distante.

## Validação obrigatória a cada alteração visual
1. `npm run build` sem erros de tipo.
2. Rodar o jogo e verificar console sem erros.
3. Capturar screenshots nos três níveis de zoom e avaliar texturas, árvores, transições e água.
