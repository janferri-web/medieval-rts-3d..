# Samurai Sombrio

Jogo de ação samurai para Android, feito no **Godot 4.7** (renderizador Mobile).
O jogo abre direto em **Val Cinerea**, um vale alpino tomado por mortos, numa noite de
lua cheia iluminada por tochas. Controles de toque no estilo do controle do PS2.
Durante a luta não há textos nem anéis na tela: só golpes, sangue, poeira e som.
O **visualizador de animações** (97 animações) continua no botão `Animações`.

## Baixar e instalar (celular)

1. Abra pelo navegador do celular:
   **https://github.com/janferri-web/medieval-rts-3d../releases/tag/latest-apk**
2. Baixe o `SamuraiSombrio.apk` e instale. Se pedir, permita "instalar apps desta fonte".
3. A cada envio de código, o GitHub gera um APK novo nessa mesma página.
   Ele instala por cima do anterior.

## Controles do jogo

| Controle | O que faz |
|---|---|
| Joystick (lado esquerdo) | Mover. Pouco = andar, até o fim = correr, segurar no máximo = disparar |
| □ Quadrado | Ataque leve. Aperte de novo no ritmo para o combo de 3 golpes |
| △ Triângulo | Ataque forte |
| ✕ Xis | Pular |
| ○ Bola | Parado: defesa com a espada (segure). Andando: esquiva (rolamento), também cancela o fim de um ataque |
| Arrastar no resto da tela | Gira a câmera |

Golpes especiais (sem R1/L1: o botão muda conforme a situação):

| Comando | Golpe |
|---|---|
| △ △ △ no ritmo (ou □ △) | Combo pesado, terminando no golpe esmagador |
| □ □ △ | Finalizador com o ombro |
| Segurar △ e soltar | Concentra energia na mão e lança o corte de energia (mais tempo = maior) |
| Correndo + □ | Investida com corte |
| Disparando + ○ | Deslize |
| Disparando + ✕ | Pulo acrobático |
| ✕ e no ar □ | Queda do Oni: desce com a espada e levanta poeira e derruba quem está perto |
| ○ bem na hora do golpe inimigo | Parry: o inimigo fica tonto; o próximo □ é um contra-ataque com dano em dobro |
| ○ bem na hora de um golpe pelas costas | Contragolpe Giratório: o samurai gira, apara o golpe e o inimigo fica tonto; o próximo □ é contra-ataque |
| Entrar no lago (mapa sombrio) | Nadar. Segure **○** para mergulhar e **✕** para subir. Fôlego de 1 minuto embaixo d'água; sem fôlego, perde vida |
| **Mão** ao lado de um cavalo | Montar (pelos dois lados); montado, a mesma mão desce. Joystick: passo, trote e, no máximo por 1,3 s, galope curto; segurar **✕**: galope (o cavalo cansa em 14 s; o amaldiçoado não cansa, mas cobra 1 de vida por segundo). 15 tipos em `scripts/horse_kinds.gd`; andar em `horse_rig.gd`, comando em `horse.gd`, subir e descer em `riding.gd`. Para testar: Modo Teste > Testes > Cavalos. Modelos preparados por `tools/cavalos/preparar.py`. Teste: `tests/cavalo_test.gd` |
| Montado: **△** (setas) | Trocar espada, lança e arco; **✕** galopa e o galope segue 1,6 s depois de soltar (e enquanto se ataca), para o dedo poder ir ao **□** |
| Montado: **□** | Espada: corta do lado do inimigo. Lança: toque = estocada, segurar = carga (dano cresce com a velocidade). Arco: segurar puxa, soltar atira, com mira ajudada. O galope atropela. O cavalo tem vida própria e pode morrer. Código: `mounted_fight.gd` e `mounted_arms.gd`. Teste: `tests/luta_cavalo_test.gd` |
| **Mão** perto do ferreiro | Abre a loja da forja (o jogo para): melhorias da katana, arremesso e ervas, armas do cavalo, venda de armas e ferro velho. Na vila (Rocca Bellavalle) a forja fica na rua do cais. Inimigos e baús dão moedas (`purse.gd`, `coin_drop.gd`). Prédio em `smithy.gd` e `smithy_props.gd`, ferreiro em `smith.gd`, tela em `shop_menu.gd`. Para pôr em um mapa: `game.add_smithy(transform)`. Para testar: Modo Teste > Testes > Forja. Teste: `tests/forja_test.gd` |
| **Mão** perto da alfaiate | Abre o provador da alfaiataria, no sobrado com varanda de Rocca Bellavalle: trajes inteiros, peças soltas que se combinam (tronco, calça, cintura, braços e pés), elmos, máscaras, capas e amuletos, provados na hora. Peso, defesa e bônus mudam corrida, esquiva, nado, furtividade e moedas (`wardrobe.gd`). Peças em `garments.gd`, tela em `tailor_menu.gd`, prédio em `tailor_shop.gd`. As pranchas ficam em `docs/catalogo` e o passo a passo dos corpos em `docs/PROMPTS_MESHY_TRAJES.txt`; `tools/trajes/vestir.py` põe um corpo do Meshy no esqueleto do samurai. As 54 peças soltas saem direto das pranchas: `recorta.py` recorta a figura, `pecas_medidas.py` guarda as medidas e `pecas.py` monta a malha com a foto como textura. Testes: `tests/roupas_test.gd` e `tests/trajes_test.gd` (cada traje em cada animação, procurando malha esticada; `-- soltas` faz o mesmo com as peças soltas) |
| **Mão** na banca do meio do mercado (vila) | Fala com o mercador (`merchant.gd`): vende peixes, armas deixadas pelos inimigos, ferro velho achado nas ruas e munição que sobra; compra ervas, kunais e shurikens. Lista e preços em `goods.gd` e `purse.gd`. Teste: `tests/loja_vila_test.gd` |
| **□** mergulhado (piscina do dojo ou rio da vila) | Pesca com lança: segure para mirar no peixe e nadar devagar, solte para a estocada. Chegue devagar: o peixe desconfia aos poucos, e assustado não aceita a mira. Carpa (20 de vida), ayu (10), carpa dourada (100) e o bagre namazu (50), que briga: toque **□** várias vezes. Suba com o peixe para ganhar vida; sem fôlego ele escapa. Código em `scripts/spear_fishing.gd`, `fishing_spear.gd` e `fish_school.gd`. Teste: `tests/pesca_test.gd` |
| ✕ duas vezes rápidas | Pulo mais alto (o 2º toque já no ar) |
| Segurar ✕ e soltar | Agacha e dá o pulo mais alto |
| Queda de mais de 3,5 m | Tira vida. **○** logo antes do chão: rola e perde bem menos |
| Correndo contra um muro baixo | Salta por cima |
| Pular de frente para uma beirada | Agarra. Se for alta, fica pendurado: joystick para os lados anda, para a frente ou **✕** sobe, para trás ou **○** solta |
| Segurar □ | Corte Circular: depois do 1º corte, gira 360° e acerta todos em volta (não dá para fazer sem parar) |
| ✦ (botão de arremesso) | Arremessa a kunai/shuriken equipada. Só aparece com uma arma equipada no **Inventário** |
| Botão de vento (azul, acima do ○) | **Kamaitachi**: corte horizontal que solta uma lâmina de vento à distância |
| Botão do tornado (verde, entre □ e ✕) | **Estilo Vento — Ciclone da Garça**: ciclone que puxa, levanta e arremessa (40% de Essência, recarga 12 s) |

### Estilo Vento — Ciclone da Garça

O samurai **concentra o vento na katana** (tronco torcido para trás, pontos de ar
espiralando para a lâmina e um brilho verde nela), depois **gira o corpo num corte
horizontal** (`Sword_Heavy_Combo`, 1,45–2,25 s). Quando a lâmina passa na frente
(1,79 s) nasce um **ciclone vertical**: 4 m de altura, 2,5 m de diâmetro no topo e base
estreita, que se forma de baixo para cima e **anda 8 m em 2 s**.

- **Visual:** correntes de vento em espiral branco-esverdeadas e translúcidas, com falhas
  e filetes (shader próprio, sem cone sólido), girando mais rápido embaixo e com o eixo
  balançando; folhas, lascas e poeira girando (MultiMesh, leve no celular); poeira na base;
  no fim se abre e some.
- **Som:** ventania gerada por código (rugido grave, uivo que muda de tom e rajadas),
  sem arquivo de áudio; acompanha o ciclone em 3D.
- **Inimigos comuns:** puxados, levantados (~1,7 m) girando, arrastados com dano contínuo
  e **arremessados** no fim, caindo derrubados.
- **Chefes:** recebem dano e **perdem postura** (podem ficar tontos), sem sair do chão.
- **Projéteis inimigos** (grupo `projetil_inimigo`) são desviados.
- **Essência:** barra branco-esverdeada embaixo da vida (marca nos 40%); recupera 3,5%/s.
  O ciclone custa 40% e tem **recarga de 12 s** (o botão mostra a fatia e os segundos).
  Levar golpe durante a concentração cancela sem gastar nada.

### Kamaitachi (estilo do vento) — fase visual

Corte horizontal (`Sword_Regular_B`) que, no meio do golpe, solta uma **lâmina de vento**
em meia-lua: branca e translúcida, com linhas de ar tremulando, poeira levantando do chão
pelo caminho e folhas girando. O rastro da espada fica azulado. Voa uns 9 m na altura do
peito e atravessa até 3 inimigos; em cada um aparece um **corte em X**, sangue, folhas,
número de dano e um congelamento curto do mundo (peso no impacto). Contra a parede ou no
fim do alcance ela se abre e some em poeira. Inimigo defendendo quebra a lâmina.
Ainda **sem custo nem recarga**: a barra de Vento e as regras vêm na próxima etapa.

### Inventário e armas de arremesso

A tela (`scripts/inventory.gd`) é uma noite de lua sobre água parada: o item escolhido flutua em 3D
(`scripts/weapon_view.gd`: um dedo gira, dois aproximam) e se reflete na água; os itens ficam numa fileira
embaixo. "Ver samurai" mostra o personagem com a arma na mão. Abas: Itens, Golpes e Ajustes. O mapa não é
desenhado enquanto ela está aberta. Cenário: `tools/ui_art.py` (pintura) mais um shader (água, névoa, reflexo).
Ícones: `tools/ui_icons.gd`. Fontes: Marcellus e Alegreya Sans (licença OFL, em `assets/ui/`), só com as letras usadas.
Fotos: `tests/inventory_shots.gd`.

O botão **Inventário** (no alto) pausa o jogo e mostra as armas e as ervas. Tocar
equipa: a **katana vai para a bainha** e a arma fica na **mão direita**. Tocar de novo
guarda (a katana volta). Com uma arma equipada, □, △, a defesa e a Queda do Oni
sacam a katana na hora; o ✦ guarda a katana e pega a arma de novo. A munição é limitada e volta cheia a cada onda (no Treino, 2,5 s depois de acabar).

| Arma | Quantidade | Arremesso | Efeito |
|---|---|---|---|
| Kunai Pequena (16 cm) | 12 | rápido | dano baixo |
| Kunai Clássica (27 cm) | 8 | por cima do ombro | dano médio |
| Shuriken 4 Pontas (10 cm) | 15 | rápido | dano baixo, gira no ar |
| Shuriken 8 Pontas (9 cm) | 18 | rápido, leque de 3 | 3 estrelas de uma vez |
| Shuriken Gigante (60 cm) | 3 | por cima do ombro | atravessa vários inimigos e derruba |

A arma acerta o inimigo com sangue e fica **cravada no corpo**
(acompanha a animação). Inimigo defendendo **rebate** com faísca. Na parede ou no chão
ela fica presa só com uma faísca cinza, sem dano. O arremesso usa a animação
`OverhandThrow` (mais rápida para as shurikens).

## Inimigos

Ficam em grupos pelo mapa, e a Dama no castelo é o único chefe por enquanto. O General Oni,
o Monge Guerreiro e o Espadachim Bêbado estão prontos, mas fora do mapa.

Os inimigos, cada um com o próprio modelo (Meshy, auto-rig) e as animações
convertidas para o esqueleto dele (`tools/anim_baker/bake_enemies.sh`):

| Estilo | Como luta |
|---|---|
| Ashigaru | Fraco e lento |
| Ronin Amaldiçoado | Combo de 2 cortes, defende bastante |
| Samurai Blindado | Lento e resistente: golpes leves não interrompem o ataque dele |
| Shinobi | Rápido, rola para desviar e faz investida |
| General Oni | Chefe: maior, espada longa, combo pesado que derruba |
| Monge Guerreiro | Chefe gigante com kanabō: poucos golpes, lentos e violentos (esmagar com onda de choque, varrida, combo). A onda de choque não dá para defender: pule ou role. Golpe leve não interrompe o ataque dele; só o contra-ataque derruba. Com metade da vida fica furioso e mais rápido |
| Dama da Lâmina Fantasma | Chefe rápido com katana espectral: combo de vários cortes (cada um acerta), cortes rápidos e investida longa. Defende e desvia. Se levar 2 golpes seguidos, some e reaparece atrás do jogador atacando; longe, se teleporta para perto. Com metade da vida fica mais rápida |
| Espadachim Bêbado | Chefe imprevisível com katana gasta: cambaleia, finge o golpe (congela antes do corte para enganar o Parry), tropeço que vira investida, combo de ritmo quebrado e empurrão de ombro. Desvia muito. Longe e machucado, bebe saquê para recuperar vida (bata nele para interromper). Depois de 2 goles fica mais rápido |
| Conselheiro | Chefe de mãos vazias (capoeira), só no dojo por enquanto. Ginga em volta, socos em sequência, chapa giratória, furacão no ar e rasteira (passa pela defesa: pule). Escolhe o golpe conforme a luta, esquiva por baixo da espada e contra-ataca. Teste: `tests/conselheiro_test.gd` |
| Aranha Ametista | Chefe caçadora, só no dojo por enquanto. Patas calculadas na hora (`scripts/spider_rig.gd`, sem animação pronta), golpes e cérebro em `scripts/spider.gd`, poderes em `scripts/spider_powers.gd`. Patadas, mordida com veneno, bote, giro, teia (aperte os botões, ou corte com a espada) e poça de veneno; com metade da vida acende o cristal e usa cristais e filhotes. A cabeça é o ponto fraco; defender na hora certa a deixa tonta (dano em dobro). Teste: `tests/aranha_test.gd` |

**Pranteadora:** chora ajoelhada, de cara para a parede, numa casa escura da aldeia. Só reage a menos
de 1,8 m (ou se for ferida): o choro corta, ela gira 180° em 0,23 s e o rosto toma a tela por 0,9 s
(o jogador não leva golpe nesse instante). Depois ataca com as unhas e persegue a 5,6 m/s, sem desistir,
até morrer; só disparando (6,6 m/s) dá para abrir distância. Com `Sustos reduzidos` a câmera não vai ao rosto.
Animações próprias em `tools/anim_baker/poses.gd`. Teste: `tests/weeper_test.gd`.

Os inimigos levantam a espada para defender (golpe forte quebra a defesa),
fazem animação de dano, caem com golpes fortes e levantam, e avisam com um
brilho vermelho antes de atacar. No máximo 2 atacam ao mesmo tempo.

A aba `Golpes` do Inventário mostra essa lista no jogo.

O joystick aparece onde o polegar encosta no lado esquerdo. Os golpes viram
sozinhos para o inimigo (ou boneco) mais próximo à frente. No PC: WASD, J/I/K/L e botão
direito do mouse para a câmera.

## História: Arco 01, A Caçada ao Traidor

**Missão 1, A Segunda Noite** (Rocca Bellavalle). Para ir direto: tela inicial, "Testar: A Segunda Noite".

- **Quando:** na segunda noite da partida, com o samurai a pé na praça. Longe dela, o sino toca; se amanhecer, o ataque espera a noite seguinte. A cama no andar de cima da casa do irmão passa o tempo.
- **Passos:** emboscada na praça, caçada ao fugitivo (telhados, beco, cais, mercado), o capitão e o interrogatório. Cair recomeça só o trecho em que se estava.
- **O capitão** (`"spare"` em `enemy.gd`) nunca morre: com 15% da vida se rende. A rendição vai para o jogo salvo.
- **Prêmios:** Katana da Serpente (`"counter"` em `arms.gd`), máscara, moedas e a encomenda "Guarda da Praça" no ferreiro.
- **Onde fica:** `story.gd` (ponto da história e textos no alto da aba Missões), `night_hunt.gd` (a missão), `fugitive.gd`, `talk.gd` (conversas), `spoils.gd` (tela de prêmios). Roupas em `assets/missoes`, feitas por `tools/missoes/pintar.py`.
- **Vozes:** ponha `assets/audio/falas/m1_01.ogg` a `m1_06.ogg`, na ordem das falas; tocam sozinhas com a legenda.
- **Personagens novos:** `docs/PROMPTS_MESHY_ARCO1.txt`. Quem é quem na história: `docs/QUEM_E_QUEM.txt`.
- **Testes:** `tests/segunda_noite_test.gd`, fotos em `tests/segunda_noite_shots.gd`.

## Fauna e caça

Animais selvagens no **Pasto no alto** (A21) e na **mata da outra margem** (A22) de Rocca Bellavalle. Um só encontro por
território em cada período (amanhecer, dia, entardecer, noite); muitas vezes, nenhum.

- **Achar:** marcas no chão, perto da trilha. Chegue junto e toque na **mão** (Examinar): o texto diz o bicho e o rumo.
- **Chegar:** toque na **pegada**, ao lado do direcional, para o passo leve. Pelas costas, na relva ou no capim alto, dá para
  chegar perto. Cada espécie vê e ouve de um jeito.
- **Atirar:** segure o quadrado com o arco. Não há mira automática em bicho manso: aparece um ponto no meio da tela e o
  próprio dedo do quadrado gira a câmera. Uma flecha no tronco antes da fuga rende uma carne a mais.
- **Recolher e vender:** a mão perto do corpo (fica no lugar por mais de um dia). O mercador tem a aba **Caça**.
- O nome do bicho não aparece na tela quando ele surge: a legenda diz só o som ("Rosnado à direita").
- **Caderno de caça:** no fim da aba Missões. Olhar o bicho com calma já anota.
- Javali, lobo, ursa, lince e víbora avisam antes de atacar; recuar três segundos acalma.
- **Modo Teste > Testes > Animais** mostra os nove, mais o corço branco. Javali e ursa só existem ali por enquanto: os
  territórios deles (F2 e M1) ainda não têm mapa e estão desligados em `FaunaData.LANDS` (`ready`).

| Onde mexer | O quê |
|---|---|
| `scripts/fauna/fauna_data.gd` | todos os números: chances, sentidos, vida, dano, distâncias, territórios, limites por qualidade |
| `scripts/goods.gd` | nome, preço e texto do que a caça rende |
| `scripts/fauna/fauna_log.gd` | sorteio, pausas, corpos, caderno e o que vai para o jogo salvo |
| `scripts/fauna/fauna.gd` | quem entra em cena, pistas, ruídos, mira livre |
| `scripts/fauna/beast.gd`, `beast_rig.gd` | comportamento e movimento |
| `tools/fauna/converter.py` | traz os modelos do Tripo para o esqueleto do jogo: tamanho, juntas, pesos, texturas e corço branco |
| `tools/fauna/texturas.py` | pegadas e peles |
| `tools/fauna/esculpir.py` | os primeiros modelos, feitos por código; o conversor usa o gravador de GLB dele |

Testes: `godot --headless --fixed-fps 60 -s res://tests/fauna_test.gd -- <parte>` (dojo, contas, ariscos, bravos, fera,
colheita, mundo, salvar) e fotos com `tests/fauna_shots.gd`.

## Moradores de Rocca Bellavalle

Vinte moradores com nome, casa, oficio e rotina propria, e vinte e quatro figurantes:

| Quem | O que faz |
| --- | --- |
| Tome, pescador | pesca sentado no cais |
| Beatriz e Marta | banca do mercado e padaria |
| Duarte, cavaleiro | escova o cavalo e passeia montado entre o cais e a mata |
| Simao, cacador | espreita na mata, do outro lado da ponte |
| Ines e Joana | a menina brinca, ouve historias e luta de espada de pau; a mae planta e rega |
| Lucio, musico | toca alaude na praca de dia e no cais a noite, com gente dancando |
| Bartolomeu | conta historias para as criancas |
| Rui, ambulante | empurra o carrinho de frutas pelo cais |
| Elias e Gaspar | martelam no estaleiro, racham lenha |
| Rosa e Teresa | lavam roupa, regam as flores |
| Nuno, aprendiz de guarda | treina nos bonecos da arena |
| Aldo, Catarina, Berto, Frei Anselmo, Dona Olivia | moinho, cestos, taverna, igreja, bancos |

- De dia as ruas tem gente; de noite quase todos estao em casa, a taverna fica
  aberta ate tarde e dois guardas fazem a ronda de lanterna.
- Botao da mao perto de um dos vinte: ele conta de si e pede um favor (um peixe,
  uma pele, umas moedas). Quem foi ajudado lembra e passa a fazer reverencia;
  isso fica no jogo salvo. Depois da defesa da vila, todos cumprimentam.
- Quem esta no caminho do samurai da um passo para o lado; ninguem para no vao do portao.
- Golpe nao acerta morador. Na emboscada todos correm para casa.

Para nao pesar no celular (`scripts/vila/`):

- longe da camera o morador e so uma conta (onde esta, para onde vai); o corpo
  existe so perto, com limite por qualidade grafica (6 a 14 corpos);
- as contas sao divididas entre os quadros, uma rota por quadro, rotas guardadas;
- corpos leves da plateia do torneio (900 triangulos, um material para todos),
  com a cor da roupa trocada por uma mascara (`tools/vila/pano.py`);
- a animacao roda menos vezes por segundo longe e para fora da tela;
- os gestos novos (`tools/vila/gestos.gd`) ja vem prontos, sem conta de maos no celular;
- o gesto mora no lugar (`town_places.gd`), a rotina e uma lista [hora, lugar]
  (`neighbors.gd`): para mudar a vida de alguem basta trocar essa lista.

## Prêmios do Torneio dos Três Sinos

Uma edição a cada 3 dias, inscrição até as 17h. Cada colocação paga moedas, armas de
arremesso (o tipo muda com a modalidade) e prestígio. O campeão leva ainda uma arma ninja
nova (Ninjatô, Kama, Sai, Tantô da Lua Nova, nessa ordem; quem já tem todas ganha mais
moedas) e, na primeira vitória de cada modalidade, um prêmio inédito.

- O prestígio nunca se gasta: são cinco patamares, e cada um aumenta a bolsa em 10%.
- O que não couber na bolsa de arremesso fica com o escrivão, para retirar quando quiser.
- Valores em `assets/torneio/regras.tres` (grupo Prêmios); tela em `scripts/torneio/tourney_awards.gd`.

## Peso no celular

- `bairros.gd`: a vila é dividida em pedaços; de longe fica a versão simples, e a completa
  é aberta perto do herói. A parte alta só entra quando ele sobe.
- `sombras.gd`: personagens e animais têm só uma mancha no chão; prédios e árvores mantêm sombra.
- `luz_pintada.gd`: o clarão de lampiões, tochas e janelas fica pintado num mapa visto de cima.
- `tools/leve/corpos.py`: malhas mais leves para inimigos e cavalos (o protagonista não muda).

## Livro dos Procurados

Seis pessoas procuradas pela guarda de Rocca Bellavalle, do grau D ao S. O quadro fica
ao lado da guarda; na primeira visita o herói ganha uma cópia de bolso (Inventário, missões).

- **Ficha**: só os crimes, os atributos (Força, Velocidade, Técnica, Astúcia) e a recompensa.
  O livro nunca diz onde alguém está ou esteve.
- **Onde estão**: ninguém tem lugar fixo. O jogo sorteia pessoa e canto do mapa, evita os
  últimos lugares usados e troca depois de um tempo. Parecem moradores até o herói
  olhar bem o rosto.
- **Prender**: com 25% da vida a pessoa fica quase vencida e aparece o botão "Prender". A missão
  se completa ali: 150% das moedas, o prêmio e o livro atualizado. Quem continua batendo
  mata e recebe só o valor-base.
- **Os perigosos** (Vera, Ren e o Copista) atacam primeiro. Se escapam ou derrubam o
  herói, passam a caçá-lo e voltam de surpresa: pelas costas, do telhado, de tocaia ou com
  uma flecha de longe. Param quando são vencidos.

| Grau | Nome | Vida | Morto | Preso | Prêmio |
|---|---|---|---|---|---|
| D | Dário, O Anzol | 90 | 20 | 30 | Nó do Cais |
| C | Lena, Fita Rubra | 120 | 36 | 54 | Fita Rubra |
| C | Brás, O Cobrador | 160 | 36 | 54 | Meia-capa do Portão |
| B | Vera, A Coruja | 190 | 64 | 96 | Arco da Coruja |
| A | Ren, O Canhoto | 300 | 100 | 150 | Katana Contratempo |
| S | O Copista | 400 | 160 | 240 | Máscara do Copista |

Para testar: menu inicial, **Testar: Livro dos Procurados** (arquivo separado). Cada ficha
ganha os botões "Testar" e, nos perigosos, "Emboscada". Código em `scripts/procurados/`;
testes em `tests/procurados_test.gd` e `tests/procurados_luta_test.gd`.

## Duelos apostados

Gente espalhada pelo mundo que aceita lutar por moedas ou por um item. Cada duelista tem
lugar, nível (1 a 5), jeito de lutar, técnicas e prêmio próprios.

- **A aposta** sai só no fim. Venceu: fica com ela e ganha mais (`Duels.prize`, cresce com o nível).
  Perdeu: vai de verdade. Item perdido fica com o duelista e volta na próxima vitória apostada.
- Dá para apostar achados da bolsa e armas guardadas, nunca a que está em uso. Sem nada, luta-se por treino.
- Sair da roda de pedras avisa e dá 4 segundos para voltar; depois conta como derrota.
- A cada vitória o duelista volta com mais vida e força.

| Quem | Nível | Onde | Primeira vitória apostada |
|---|---|---|---|
| Goro, o Barqueiro da Bruma | 3 | outra margem do rio, à esquerda da ponte (também em Missões > Mostrar caminho) | Leme-Mudo |

**Goro** luta como quem rema. Cada técnica avisa antes e tem saída; um golpe firme interrompe o gesto. O Leme-Mudo pesa: ele ergue devagar (0,6 a 1,2 s de aviso), corta forte (20 a 40 de dano) e fica mais de 1 s aberto ao recolher.

| Técnica | O que faz | Como escapar |
|---|---|---|
| Bruma do Cais | some na névoa e ataca de dentro dela | siga a luz da lanterna: acertá-lo ali desfaz a bruma e o deixa tonto |
| Reflexo da Poça | um Goro de água sobe do seu lado e dá uma remada (dois, na fúria) | um golpe o desfaz |
| Enguia da Maré | onda que corre pelo chão e derruba | saia para o lado, pule ou role |
| Sino d'Água | círculo que se fecha e prende | saia do círculo; preso, aperte os botões |

Código em `scripts/duelos/`: `duels.gd` (elenco, apostas e o que vai para o jogo salvo), `goro.gd` (golpes e
decisões), `water_arts.gd` (técnicas), `goro_look.gd` (roupa) e `ferry_landing.gd` (lugar). A luta corre em
`training.gd`. Duelista novo: uma linha em `Duels.ROSTER`, uma em `Enemy.STYLES` e uma em `Villager.CAST`.
Testes: `tests/duelos/duelos_test.gd -- apostas` e `-- tecnicas`; fotos: `golpes_shots.gd` (rápidas, sem mapa),
`arma_shots.gd` e `duelos_shots.gd` (na vila, demoradas sem placa de vídeo).

## Mapa: Val Cinerea (fase 1)

Botão `Mapa` no topo da tela. Vale semi-aberto inspirado nas Dolomitas, no fim de tarde,
com construções medievais dos Alpes, inimigos em grupos e um chefe no castelo.

- **Caminho principal (~350 m):** estrada, Aldeia de Cinerea (abandonada, com casas em
  ruínas), bosque, ponte coberta sobre a garganta, subida e o pátio da Rocca Cinerea
  (castelo em ruínas, arena do chefe).
- **Desvios opcionais:** Pasto Alto (celeiro aberto), Lago Smeraldo (píer) e Capela do Bosque.
- Barrancos naturais seguram o jogador; cair na água devolve para a margem.
- `scripts/valley.gd` gera tudo por código; `scripts/mesh_kit.gd` monta as formas (cor por
  vértice, um material só). Até ~150 desenhos e ~230 mil triângulos por quadro.

Inimigos (`scripts/encounters.gd`: basta editar a tabela `GROUPS` para mudar os postos):

- 24 guerreiros em 16 grupos, a Pranteadora numa casa da aldeia e a Dama no pátio, com o portão fechado durante a luta.
- Ninguém fica exposto: esperam atrás de pilhas de lenha, dentro das casas ou deitados como mais um
  morto (opções `ambush`, `corpse` e `room` da tabela). Quem percebe o jogador
  chama o grupo. Desviam de casas e árvores (`scripts/valley_nav.gd`), desistem se o jogador
  foge e voltam ao posto. Além de 27 m animam em ritmo reduzido e sem
  sombra; além de 60 m dormem (não gastam processamento).
- Pontos de retorno: começo, entrada da aldeia, ponte e portão do castelo. Ao alcançar um pela
  primeira vez, vida e arremessáveis voltam. Vencer um grupo devolve 20 de vida.
- Quando o jogador morre, todos voltam, menos a Dama já derrotada.

Construções por dentro (`scripts/interiors.gd`): 6 casas, 2 celeiros, igreja, capela e a torre do
castelo (só abre depois da Dama). Baús e potes (`scripts/loot.gd`) dão kunais, shurikens e remédio
de ervas (+45 de vida, até 5); o botão da mão aparece quando há um por perto. O jogador começa com
meia carga de arremessáveis. Ao ar livre há 12 ervas medicinais (crescem de novo quando o samurai cai)
e 4 armas no chão (`HERBS` e `DROPPED` em `scripts/game.gd`). Todo achado ganha um contorno fino a menos de 13 m, mais forte quando já dá para pegar (`scripts/highlight.gd`).
Fotos: `tests/loot_shots.gd`. O botão da mão faz o samurai se abaixar e pegar;
levar um golpe antes de encostar interrompe sem perder o achado. Teste: `tests/house_test.gd`.

Texturas (`scripts/map_materials.gd`): todas em duas coleções de 8 camadas, com só 3
materiais no mapa inteiro. O chão mistura grama, terra, cascalho e rocha e só lê o que
aparece no pixel; longe, as árvores viram versões simples. `tools/textures/pack.py` monta
as coleções e `tools/textures/foliage.py` desenha a folhagem.

Etapas da arte: **1 formas, 2 cor base e 3 texturas (feitas)**, 4 brilho dos materiais,
5 luz, 6 névoa, 7 clima, 8 pós-processamento.

## Mapa: Vale das Pedras Altas (em construcao)

Segundo mapa, separado de Val Cinerea. Abre em Inventario > Ajustes >
"Visitar o mapa novo". Regioes: Mar de Pedras e gruta, vilarejo, rio com o
naufragio, pastagens e penhascos (platos, pontes de corda, mirante e tres
cabanas). Por enquanto sem inimigos, sem escalada e sem nado.

O mapa e feito em 8 etapas, aprovadas uma por vez (`STAGE` em
`scripts/pedras_altas.gd`):

1. [x] Modelo: so as formas, tudo cinza
2. [x] Cor base: uma cor lisa em cada coisa
3. [x] Textura: rachadura, veio, telha, calcamento, seixo e musgo (`scripts/vale_shaders.gd`)
4. [x] Brilho: beira do rio molhada, gruta umida, pocas, ferro, louca e vidro; `_cover()` tira o ceu dos reflexos debaixo de teto
   Cidade velha (pedido no meio da etapa 4): 3 niveis, casas coladas, becos, arcos e telhados que se percorrem (`scripts/old_town.gd`), castelo inteiro no alto de um paredao (`scripts/castle.gd`), terraco com a igreja grande e escadaria na rocha (`scripts/sanctuary.gd`), montanha encostada atras e ponte com torre-portao.
5. [ ] Luz (por do sol e tochas)
6. [ ] Nevoa
7. [ ] Agua, respingos e particulas
8. [ ] Pos-processamento

Teste: `godot --headless --fixed-fps 60 -s res://tests/pedras_test.gd` anda por
todas as trilhas, casas, poroes, passagens e pontes. Fotos:
`tests/pedras_shots.gd -- <pasta> vpcisw`.

## Visualizador de animações

| Controle | O que faz |
|---|---|
| Arrastar na tela | Gira a câmera em volta do samurai |
| Pinça (dois dedos) | Zoom |
| `< Anterior` / `Próxima >` | Troca de animação |
| `Pausar` / `Tocar` | Congela a animação; arraste a barra de tempo para ver quadro a quadro |
| `Vel` | Velocidade 1x, 0.5x, 0.25x |
| `Espada` | Auto (katana na mão só nos golpes), sempre na mão, ou sempre na bainha |
| `Girar` | Câmera gira sozinha |
| `Lista` | Todas as 97 animações por categoria |

## Como foi feito

- **Protagonista**: `assets/characters/protagonista`, modelo do autor do projeto. `tools/protagonista/converter.py`
  o põe nos eixos do esqueleto do samurai sem mudar as proporções, e `tools/trajes/cabeca.py` leva a cabeça e o
  tom de pele dele para os trajes da loja.
- **Protagonista antigo** (samurai de laca e máscara): guardado inteiro em `assets/characters/samurai` para virar
  vilão. `Samurai.OLD` tem o caminho e todas as animações do jogo servem nele.
- **Samurai, katana e bainha**: gerados no Meshy (`assets/characters`, `assets/weapons`).
  O esqueleto do samurai é o auto-rig humanoide do Meshy (padrão Mixamo).
- **Animações**: as 85 da *Universal Animation Library 1 e 2* da Quaternius (CC0),
  convertidas para o esqueleto do samurai por `tools/anim_baker`:
  - gira a fonte (o manequim olha para -Z, o samurai para +Z);
  - corrige a diferença de pose A (samurai) e T (manequim), osso por osso;
  - escala o movimento do quadril pela altura do samurai;
  - corrige o pé atravessando o chão (as pernas têm proporção diferente).
  O resultado fica em `assets/animations/samurai_ual.res`.
- **Katana na mão direita** e **bainha no lado esquerdo do quadril**: `scripts/samurai.gd`.

Para refazer a conversão (por exemplo, com outro personagem):

```
tools/anim_baker/bake.sh /caminho/do/godot
```

## Testes

- `tests/anim_check.gd` roda no CI e confere as 97 animações: valores inválidos,
  pé afundando no chão, salto brusco de osso e katana atravessando o corpo.
- `tests/game_test.gd` roda no CI e joga sozinho: andar/correr/disparar, combo
  de 3 golpes acertando o boneco, ataque forte, mira automática, esquiva, pulo,
  todos os golpes especiais (combo pesado, finalizador, corte de energia,
  investida, deslize, pulo acrobático) e toques reais no joystick e nos 4 botões ao mesmo tempo.
- `tests/enemy_test.gd` roda no CI e luta com os inimigos: os 5 modelos, dano e
  morte, ataque do inimigo, defesa, parry e contra-ataque, esquiva, inimigo
  defendendo e guarda quebrada, derrubar e levantar, Queda do Oni em 3 inimigos,
  ondas, morte e volta do jogador.
- `tests/throw_test.gd` roda no CI e testa as armas de arremesso: equipar na mão,
  kunai cravando no inimigo, shuriken, leque de 3, ricochete na defesa, parede,
  shuriken gigante atravessando 2 inimigos, munição acabando e o inventário.
- `tests/wind_test.gd` roda no CI e testa a Kamaitachi: botão, lâmina saindo no meio do
  corte, acerto a 5 m, atravessando 3 inimigos em fila, parede e a lâmina sumindo.
- `tests/cyclone_test.gd` roda no CI e testa o Ciclone da Garça: concentração, ciclone
  sincronizado com a lâmina, 8 m em 2 s, inimigos puxados/levantados/arremessados, chefe
  só perdendo postura, shuriken inimiga desviada, Essência, recarga e cancelamento.
- `tests/map_test.gd` roda no CI e percorre o mapa inteiro: caminho principal, desvios,
  barrancos, volta da água e técnicas na ladeira (`tests/map_shots.gd` tira as fotos).
- `tests/viewer_test.gd` roda no CI e aperta todos os botões do visualizador.
- `tests/game_shots.gd`, `tests/combat_shots.gd`, `tests/spin_shots.gd`, `tests/throw_shots.gd`, `tests/wind_shots.gd` e `tests/cyclone_shots.gd` tiram fotos do jogo; `tests/screenshots.gd` tira fotos do visualizador (precisa de tela/Vulkan).
- `tests/make_icon.gd` gera o retrato usado no ícone.

## Noite e tochas

`scripts/valley.gd` (`_environment`, `_torches`) monta o céu com lua, a névoa e as tochas.
`scripts/torches.gd` desenha todas as chamas de uma vez e acende luz de verdade só nas 6 mais perto.
A luz da câmera ilumina apenas os personagens. O dojo antigo é a arena dos testes automáticos
(`scripts/arena/arena.gd`) e a base do Modo Teste.

## Modo Teste

O jogo abre na tela inicial (`scenes/inicio.tscn`): **Jogar** ou **Modo Teste**. O Modo Teste
(`scenes/dojo.tscn`, `scripts/arena/test_mode.gd`) é um dojo grande com área de luta, pista de
parkour e piscina. O botão **Testes** escolhe o adversário (todos os de `Enemy.STYLES`), se ele ataca, vida
infinita e o lugar. Teste: `tests/modo_teste_test.gd`.

## Sons

`scripts/sound_director.gd` escolhe o que se ouve; `scripts/sfx.gd` toca os efeitos (várias gravações
por som, sem repetir a mesma em seguida). Eles só escutam o jogo, não mudam nada no combate.

- **Fundo:** vento, pinheiros, água e bichos conforme o lugar, com música de fundo baixa (três faixas: estrada e aldeia; lago e bosque; casas e castelo). Cada lugar tem o seu eco.
- **Emboscada:** no bosque os bichos se calam antes; os escondidos gemem de vez em quando.
- **Luta:** o assobio da lâmina é marcado pela animação; cada inimigo tem o seu banco de vozes.
- **Avisos:** parry, chegada da Dama e bote do Shinobi têm tocadores reservados e abaixam o ambiente por um instante.
- **Dama:** canto da subida ao portão, portão em três partes, sons próprios para sumir, chegar, fúria e morte.
- **Terror:** `scripts/sound_fear.gd` limita sustos e detalhes (um susto e até três detalhes por sessão,
  nunca em luta). O gongo perto do pedestal da capela é só som, não há mecânica nele.
- **Passos:** tocam quando o pé encosta no chão: terra, grama, madeira, pedra ou água.
- **Inventário → Ajustes:** volumes de música, ambiente, efeitos e vozes, e a opção "Sustos reduzidos".

Arquivos: `tools/audio/pack.py` e depois `tools/audio/cinerea.py`. Teste: `tests/sound_test.gd`.
Gravar e medir o som do jogo: `tests/sound_record.gd`.

## Créditos e licenças

- Nado, mergulho e parkour: animações do Mixamo (Adobe), só convertidas para o samurai (`tools/anim_baker/mixamo.sh`).
- Animações: Quaternius, *Universal Animation Library* — CC0.
- Samurai, katana e bainha: gerados pelo autor do projeto no Meshy.
- Texturas do mapa: Poly Haven (CC0): leafy_grass, rocky_trail_02, marble_cliff_01,
  dry_river_pebbles, white_rough_plaster, castle_wall_varriation, weathered_brown_planks, roof_slates_02,
  clay_roof_tiles, rock_face_03, cobblestone_05, ganges_river_pebbles.
- Sons e músicas: OpenGameArt e Freesound (CC0) e síntese própria. Lista completa em `assets/audio/CREDITOS.md`.
- Motor: Godot Engine (MIT).

O jogo anterior (*Dragon Souls*) continua no histórico do git.
