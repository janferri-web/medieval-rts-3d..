# TRÊS COROAS
Direção visual e interface do Modo Herói
Prompt de implementação para Claude   /   Base 1.10.1   /   WebGL e Android horizontal

## 01   Missão e escopo
Claude, abra o projeto Império Medieval — Três Coroas e trabalhe diretamente no jogo. Atue como diretor de arte, animador técnico, programador de Three.js e designer de interface para celular. Quero uma melhoria visual que eu consiga perceber em dez segundos de partida, com a câmera inicial e o jogo em movimento. Implemente, rode, grave, compare e refine. Entregue o código funcional junto com as evidências.

O jogo já funciona e gosto da sua direção. No Modo Herói, a IA administra o reino. Eu controlo um herói, peço uma escolta, ajudo tropas, enfrento criaturas e participo de cercos. Preciso reconhecer meu personagem, perceber a preparação de um golpe e conseguir agir no meio de uma batalha. Minha maior reclamação é que as animações ainda parecem fracas e às vezes lembram peças rígidas de brinquedo.

Use League of Legends como referência de leitura da luta por cima, hierarquia de contraste, silhuetas, enquadramento e distinção de ameaças. Para o toque, observe a economia de espaço dos MOBAs móveis. Nos jogos de Naruto para PlayStation 2, observe a preparação corporal, a aceleração, a pose de impacto, o comportamento dos elementos e a recuperação. Traduza esses princípios para personagens e efeitos originais do universo medieval de Três Coroas. Preserve os reinos, os desenhos próprios, os modelos autorizados e o mapa do projeto.

A direção de arte combina fantasia medieval estilizada, com anatomia humana crível, materiais ricos e luz pintada. Prefiro movimento expressivo, rostos e armas reconhecíveis e elementos naturais com peso. Evite aparência de Lego, juntas duras, mãos em bloco, pedaços de pedra iguais, tubos retos, sucessões de esferas, planos visíveis, polígonos aparentes, círculos de mira e setas desenhadas no terreno. A geometria interna da renderização pode ser simples desde que o jogador enxergue água, areia, fumaça, metal e luz.

## 02   Como começar e dividir o trabalho
Use Tres-Coroas-Elementos-1.10.1-Fontes.zip ou o checkout equivalente. O projeto é Vite, JavaScript, TypeScript, Three.js e WebGL 2. A pasta coroas contém o jogo. A pasta android-elementos contém o empacotamento Android. Leia ELEMENTOS.md, README.md, package.json e o código em execução. Há documentos históricos de outras versões, incluindo PENDENCIAS_PARA_CLAUDE.md. Use a árvore atual para conferir qualquer divergência. Não reintroduza as habilidades antigas descritas em SELOS.md nem recrie o jogo do zero.

Primeiro execute uma partida de referência. Registre a revisão e o estado dos arquivos. Identifique três problemas concretos nas imagens de jogo e explique o que vai medir. Depois implemente, sem aguardar nova aprovação para cada ajuste. Se faltar acesso ao ZIP ou a algum modelo essencial, diga exatamente o que falta e avance nas partes independentes. Nunca afirme que viu uma cena que não conseguiu renderizar.

Organize a entrega em quatro blocos com alterações separáveis. A é câmera, enquadramento e leitura dos personagens. B é animação corporal e efeitos das seis habilidades. C é interface, HUD e menus. D é luz, mapa, desempenho e validação. Se eu indicar um bloco específico, implemente só esse bloco e as dependências indispensáveis. Sem indicação, faça A, B, C e D. Preserve as mudanças de quem estiver trabalhando nas outras áreas. Registre as alterações compartilhadas, especialmente em src/main.js e src/view.js.

Fora deste trabalho ficam a economia, a IA do reino, o equilíbrio entre facções, a experiência, as recompensas e as condições de vitória. Mantenha os danos, custos, recargas, alcances, momentos de impacto, colisões, névoa, visibilidade, seleção e salvamentos. O modo Clássico precisa continuar jogável. Uma melhoria visual que exija alterar uma regra deve ser apresentada separadamente antes de mexer na regra.

### Referência visual da versão atual
Se estiver disponível, veja Tres-Coroas-Elementos-1.10.1-Combate.mp4. São cenas controladas do motor a 24 quadros por segundo, com a câmera aproximada e girada, sem os controles sobrepostos. O vídeo mostra o ponto de partida. Use também uma partida normal com o HUD inteiro.
- De 0 a 2,75 s, observe a regularidade das faixas de areia do Nadir. Perto de 2,25 s, confira se dá para entender que as duas massas apertaram os arqueiros. Trabalhe na diferença entre a areia protetora e a que comprime.
- De 2,75 a 5,5 s, observe o disparo e a troca de arma da Elara. Perto de 4,83 s, o núcleo branco da descarga compete com os adversários e os números. Preserve o impacto sem apagar a silhueta.
- De 5,5 a 8,75 s, observe Aurel no grupo. Perto de 8 s, o corpo original, o clone e as barras se sobrepõem. Separe a leitura do original e da cópia pela pose, contraste e posição dos indicadores, preservando as posições físicas.

## 03   Bloco A   |   Câmera e leitura de combate
Examine src/camera/RTSCamera.ts, src/input/InputController.ts, src/main.js, src/view.js, src/config/balance.ts e src/motion.js. Na base 1.10.1, a câmera usa perspectiva, campo de visão de 38°, distâncias 32, 62 e 125 e inclinações de 44°, 51° e 58° acima do horizonte. O início em src/main.js redefine o zoom para 0,5. A escala global dos personagens é 1,98. Confira o valor efetivo depois de iniciar a partida e ao carregar um salvamento.

Compare o enquadramento atual com dois protótipos no Modo Herói. Como pontos de partida, teste distância de 48 a 54, inclinação de 51° a 56° e campo de visão de 35° a 39°. Faça uma segunda tentativa com perspectiva mais comprimida, aumentando a distância ao reduzir o campo de visão. Mantenha tamanho aparente semelhante para avaliar o efeito da perspectiva. Esses números são hipóteses de teste. Escolha pelo resultado em jogo.

Em 844 × 390, procure uma silhueta do herói cerca de 10 a 15% mais legível em altura do que a atual, sem incluir a barra de vida na medição. Tente primeiro a câmera e o contraste. Evite aumentar todos os modelos e alterar a relação com cavalos, portas, muralhas e árvores. Verifique quanto do alcance de 24 m da flecha cabe na área útil nas quatro direções. Se faltar espaço para mirar, permita antecipação suave da câmera ou deslocamento manual durante a mira. Nunca deixe o botão de ataque esconder o alvo.

No acompanhamento, mantenha o herói próximo do centro útil da tela. Experimente um deslocamento discreto na direção do movimento quando ele corre, com amortecimento independente do FPS. Não fique perseguindo pequenas oscilações do analógico. Respeite o arrasto de câmera, o minimapa, a rotação manual, o zoom por pinça, o toque no retrato para recentralizar e o comportamento após morte, retorno e teleporte. Evite mudanças de distância, giro automático ou cortes a cada ataque.

Confirme que o toque continua correspondendo ao terreno em ladeiras e nas bordas do mapa. Verifique a projeção das barras, a seleção, o minimapa e o sentido do joystick após girar a câmera. Trate copas e telhados que ocultam o herói com transparência localizada ou recorte suave. O tratamento de oclusão nunca deve revelar rivais no capim, através da névoa ou fora da visão permitida.

## 04   Bloco A   |   Personagens e reinos
Inspecione Avatar.ts, CharacterAssets.ts, Equipment.ts e RiderGear.ts dentro de src/units, além de src/heraldry.js, src/portraits.js, public/characters, public/horses e as pastas 01_Aurora, 02_Areia e 03_Falcao em public. Identifique o modelo que realmente aparece no jogo, os encaixes, as texturas e os níveis de detalhe. Preserve modelos originais e animações válidas. Antes de trocar um modelo, explique o defeito observado e confira compatibilidade com o esqueleto.

Diferencie Aurel por armadura e postura firme, Nadir pela silhueta de tecidos e gestos das mãos, Elara pelo arco, aljava, bainha e postura ágil. Preserve a heráldica. Aurora usa azul e dourado, Areia usa terracota e marfim, Falcão usa vinho e prata. As cores temporárias das habilidades não devem confundir o reino do personagem. Use formas e emblemas junto com cores para distinguir aliados e inimigos.

Aumente a leitura da cabeça, do peito, das mãos e da arma pela iluminação e pelo contraste local. Teste luz de recorte suave, sombra de contato curta, variações de rugosidade e detalhes grandes nos tecidos. Controle o brilho do metal. Confira membros, escudos, capas, rédeas, montarias e bainhas durante corrida e mudança de direção. O herói deve continuar identificável no meio de seis aliados e dez inimigos, mesmo com os nomes temporariamente ocultos.

## 05   Bloco B   |   Movimento e combate
Examine SealClips.ts, MilitaryClips.ts, HeroClips.ts, MountedClips.ts, Pose.ts, Rig.ts e ClipBuilder.ts dentro de src/anim. Confira também src/units/Avatar.ts, src/motion.js, src/view.js e src/heroFX.js. Descubra quais clipes o personagem usa em cada estado. Verifique os ossos, a mistura de poses e os pontos reais de contato. A base já contém interpolação de poses e separação parcial entre quadril, tronco e mãos. Avalie o resultado antes de substituir controles que funcionam.

Trabalhe de dentro para fora. Comece pela postura e pelo apoio dos pés. O quadril inicia o movimento, o peito acompanha, o ombro acelera e a mão conclui. O pé de apoio deve permanecer estável no solo. Ajuste a passada à velocidade real, inclinação nas curvas e transições entre repouso, corrida, freada, giro de 180°, ataque e defesa. Evite deslizamento, cotovelos invertidos, punhos torcidos, torso congelado e pernas marchando quando o personagem está parado.

Na espada, faça o peso ir do pé traseiro ao dianteiro. Varie os arcos dos ataques que já existem e recupere a guarda. No arco, alinhe o olhar, a mão de apoio, a corda, o cotovelo e a saída da flecha. Ao defender, o braço recebe o impacto, o tronco cede e o corpo recupera o equilíbrio. Na esquiva, abaixe o centro de gravidade. Nos trabalhadores e na cavalaria, confira contato das ferramentas, ritmo de corrida, sela, cascos e retorno ao repouso.

Cada técnica precisa de uma preparação que revele a intenção, aceleração, contato legível e recuperação breve. Use a janela existente entre início, soltura e impacto. A simulação usa passos de 0,25 s e há interpolação visual entre eles. Use o relógio da partida e os tempos reais de cada ação. A flecha pode continuar no ar quando Elara já voltou a se mover. A animação não pode atrasar o comando, aplicar dano duplicado, tocar enquanto o jogo está pausado ou congelar outras unidades. Teste primeiro a pose sem efeitos e depois a composição completa.

## 06   Bloco B   |   Direção das seis habilidades
A referência funcional está em src/seals.js, src/heroes.js, src/tide.js e src/game.js. A apresentação passa por src/elementFX.js, src/heroFX.js, src/view.js e src/anim/SealClips.ts. O Modo Herói tem duas habilidades especiais por personagem. A segunda abre no nível 5, com 50 XP. No nível 10, com 185 XP, a suprema ganha força. No nível 15 há redução adicional de recarga. Mantenha o ataque, a defesa e a esquiva como comandos básicos separados.

A base 1.10.1 já usa partículas, texturas de turbulência e materiais transparentes. Observe a cena em movimento e em câmera lenta. Procure bordas retas no contato da poeira com o solo, repetições, emissões soltas da mão, flashes brancos e elementos atravessando personagens. Use movimentos coerentes em escala grande, detalhes finos e dissipação gradual. Reserve a área mais luminosa para o instante de impacto. Dê ao adversário uma pista da região afetada pelo comportamento do elemento, sem desenhar o perímetro.

### Aurel   /   Salto da maré
Alcance de 16 m. Dano num raio de 4 m na chegada. Recarga inicial de 8 s. Aurel flexiona os joelhos e carrega o peso na perna de trás. A água sobe pelos pés, o corpo some num deslocamento curto e reaparece terminando o corte. Uma crista se rompe no destino e gotas seguem trajetórias diferentes. Faça a origem e a chegada serem legíveis no mesmo olhar. O trajeto não causa dano. Se o jogo corrigir o destino por causa de um obstáculo, use a posição em que ele realmente aterrissou.

### Aurel   /   Duplo da maré
Um toque invoca a cópia junto ao herói. Ela luta por 9 s, ou 11 s no nível 10. Recarga inicial de 42 s. Aurel aproxima as mãos, abre os braços e uma massa de água ganha a silhueta humana da cópia. O jogador deve ver outro personagem articulado, com rosto, armas, passada e ataques próprios. Diferencie a cópia por reflexos frios e bordas de espuma, mantendo o original fácil de localizar. A cópia persegue inimigos visíveis, muda de alvo e se desfaz em água ao expirar ou quando o dono cai. Confira o caso em que o alvo morre durante a preparação do golpe.

### Nadir   /   Manto de areia
Um toque, 65 de absorção no primeiro grau, até 4 s de duração e 12 s de recarga inicial. A areia se desprende do chão em fios, acompanha a elevação das mãos e forma uma proteção móvel de grãos em circulação. A altura varia, a borda se desfaz e cada impacto abre uma ondulação local. Mostre a perda de proteção pela redução da densidade. A defesa cobre o personagem conforme a regra atual, inclusive pelas costas. Uma parede frontal rígida sugeriria ao jogador uma limitação que não existe.

### Nadir   /   Sepulcro das dunas
Alcance de 23 m, raio de 6 m e 7,5 m no nível 10. A compressão ocorre em 1 s e prende os inimigos atingidos por 0,75 s. Recarga inicial de 38 s. Nadir afasta as mãos. Filetes correm pelo terreno e duas massas irregulares de areia sobem nas laterais. Ao fechar o punho, elas se curvam sobre os adversários, convergem e desabam. Mostre a reação do inimigo no instante do dano. Evite que a poeira esconda toda a luta. Teste um grupo parado, um alvo saindo antes do fechamento e outro entrando no último instante. O golpe vale para a área escolhida e não segue quem escapou.

### Elara   /   Flecha venenosa
Alcance de 24 m. Raio de 4 m no impacto, seguido de quatro pulsos, um por segundo. Recarga inicial de 10 s. Elara guarda a espada, leva o arco à frente, ancora a corda junto ao rosto e solta. A flecha parte do encaixe real do arco. O rastro verde é breve e fino. Ao tocar o solo, uma névoa baixa e irregular se abre entre os pés dos adversários. Os pulsos acompanham apenas os atingidos, mesmo que se afastem. A nuvem desaparece logo, para não sugerir uma área persistente de dano. Preserve a postura de arma escolhida pelo jogador após a técnica.

### Elara   /   Espada da tormenta
Alcance de 18 m, raio de 6 m e recarga inicial de 40 s. Elara leva o arco às costas, saca a espada e ergue a lâmina. Pequenos arcos elétricos percorrem o metal. O tronco gira, o braço corta para baixo e uma descarga assimétrica atinge a região escolhida. Use um núcleo claro breve, ramificações azul-violeta, reflexo local no solo e dissipação nas extremidades. Confira se a energia continua presa à lâmina ao girar a câmera. A espada na mão e a cópia na bainha nunca podem aparecer ao mesmo tempo.

## 07   Bloco C   |   Interface e experiência de uso
Revise index.html, src/main.js, src/pilotUI.js, src/skillPad.js, src/heroUI.js, src/royalUI.js, src/royalShop.js, src/art.js, src/notices.js, src/relief.js e as folhas de estilo em src. Identifique qual regra CSS vence em cada resolução. Evite empilhar correções de posicionamento que só funcionam na tela do desenvolvedor.

Proponha uma linguagem única de fantasia medieval. Use fundos escuros discretos, metal fosco, detalhes dourados para disponibilidade e progressão, cantos e contornos consistentes, tipografia clara e ícones originais com silhueta reconhecível. Escolha um conjunto pequeno de cores, espaçamentos e tamanhos e aplique variáveis CSS. Reserve a ornamentação mais rica para retratos, brasões e menus. Durante a luta, a imagem do mundo é prioritária.

### HUD da partida
- No alto à esquerda, agrupe retrato, nível, vida, experiência, ouro pessoal e indicação de ponto disponível. A vida deve ser reconhecível de relance. Um toque no retrato recentraliza a câmera. Preserve o acesso à loja e à evolução.
- Mantenha o minimapa legível, com direção e posição da câmera, herói destacado, aliados, objetivos e ameaças conhecidas. Teste o toque com uma mão e preserve a névoa. Não revele posições escondidas.
- No alto ao centro, use um objetivo curto e avisos temporários. No canto oposto, agrupe pausa e menu. Retire informações redundantes que disputem espaço com o campo de batalha.
- No canto inferior esquerdo, reserve espaço para o analógico e a borda segura do aparelho. Mostre o limite do curso e a direção do polegar com contraste discreto. O joystick não deve capturar o segundo dedo.
- À direita, faça Atacar ser o comando mais fácil de acertar. Defesa e Esquiva ficam próximos, com formas claramente distintas. As duas habilidades ficam no arco natural do polegar. Trocar aparece apenas para Elara, com indicação inequívoca de qual arma está ativa e qual será sacada.
- No centro inferior, deixe Escolta, quantidade disponível, reforços em trânsito e Parar ou Cancelar. Escolta permanente e reforços temporários do rei têm significados diferentes. Apresente a distinção com um emblema e uma contagem compacta.

### Estados e interação
Ao tocar em uma técnica de área, realce o botão selecionado e indique o alcance de forma breve. O segundo toque determina a região. Um toque fora do alcance mantém a escolha e não consome a recarga. Tocar no mesmo botão cancela. Preserve a opção de arrastar e soltar e o cancelamento ao retornar ao centro. Duplo e Manto devem funcionar diretamente. Não transforme o toque destinado à habilidade em uma ordem de movimento. Cancelar, levantar o dedo fora da tela, abrir um menu e perder o foco não podem deixar defesa ou movimento presos.

Diferencie pronto, pressionado, selecionado, bloqueado, em recarga, indisponível e evoluível. Use ícone, luminosidade, texto curto e forma em conjunto. O botão bloqueado indica “Nv. 5”. A recarga mostra tempo restante. O bloqueio perfeito destaca “Revidar” durante a janela real. Evite animação constante em botões disponíveis. A informação de erro deve sumir sozinha.

### Menus e comunicação
Na seleção de reino, apresente o herói real, brasão, nome, função e dois ícones de habilidade. Dê a Aurel, Nadir e Elara o mesmo espaço. Na evolução, mostre grau atual, valor seguinte, custo, requisito e efeito principal, distinguindo dano, proteção e dano por golpe do clone. Na loja, destaque custo, ouro, itens equipados e motivo de compra indisponível. Na escolta, use pequenas ilustrações por classe, vagas preenchidas, tropas disponíveis e pedidos pendentes. Dê retorno claro ao adicionar, remover e confirmar.

No Modo Herói, a IA cuida da economia. Mantenha fora da tela principal os recursos e os menus de administração dos edifícios. No Clássico, verifique se esses menus e os controles de construção continuam completos. Nos avisos do rei, preserve uma fala por vez e os intervalos existentes. Confirme reforços somente quando foram enviados. Use frases como “Enviei três soldados” e “Poucos recursos. Recue!”. Nenhum aviso pode bloquear o analógico, a mira ou o botão de ataque.

## 08   Bloco D   |   Mapa, iluminação e desempenho
Preserve o terreno, a navegação e as posições dos objetivos. Ajuste luz, sombra, cor e textura para separar o primeiro plano do cenário. Estradas devem conduzir o olhar. Reduza o ruído atrás das silhuetas. Dê profundidade aos castelos com portões, faixas de tecido, materiais distintos e bandeiras legíveis. O capim de emboscada precisa parecer natural na beira da estrada. Use o mesmo sistema de visibilidade para personagens, barras, partículas, sombras e minimapa.

Confira src/render, src/fortView.js, src/forest.js, src/meadow.js, src/fog.js, src/vision.js e src/sight.js. A base usa ACES, sombras e resolução adaptativa. Preserve o funcionamento offline. Verifique também android-elementos/app/adapt.py, que ajusta o projeto para WebView e pode depender de trechos exatos do código. Se mudar esses trechos, mantenha a montagem Android funcionando.

Meça tempo de quadro mediano e percentil 95, chamadas de desenho, memória de texturas e quantidade de objetos antes e depois na mesma cena. Como metas de trabalho, busque 60 FPS em aparelho capaz e 30 FPS estáveis em aparelho modesto. Informe hardware e condições. Em baixa qualidade, reduza primeiro grãos distantes, transparências sobrepostas e sombras secundárias. Preserve a silhueta, a preparação do ataque, o contato e a indicação de perigo. Reaproveite materiais, descarte efeitos encerrados e teste várias partidas sem reiniciar o aplicativo.

## 09   Validação e entrega
Na pasta coroas, instale as dependências com npm ci. Execute npm test e npm run offline. Para testar no navegador, use npm run dev -- --port 5198 --strictPort. Com Python, Chromium e Playwright disponíveis, rode python test/selosUI.py, python test/selosFX.py e python test/elementosVideo.py. O último captura quadros em verificacao/selos/frames. Confira a versão das ferramentas antes de adaptar os scripts.

Registre antes e depois com a mesma posição, semente, câmera, resolução e nível. Acrescente a câmera padrão da partida, porque os testes aproximados não representam toda a experiência do jogador. Grave sequências contínuas em velocidade real. A câmera lenta serve para investigar defeitos. Uma imagem isolada ou um teste de matriz não comprova fluidez.

### Cenas obrigatórias
1. Os três heróis andando, correndo, virando, defendendo, atacando e voltando ao repouso. Repita perto de árvores, muralhas, escadas e desníveis.
2. As seis habilidades, com e sem inimigos, em alcance máximo, com tentativa inválida e com cancelamento quando aplicável. Compare o nível 5 e o nível 10. Confira interrupção, morte, retorno, troca de arma e salvamento durante o veneno.
3. Herói, seis escoltas e tropas rivais em luta perto de um edifício. Confirme se dá para localizar o herói, ver a vida e distinguir aliados, rivais e cópia em menos de um segundo de observação.
4. Emboscada no capim, combate contra Varkor, ataque ao edifício, chegada de reforços e aviso do rei. Observe vazamentos de informação e excesso de texto.
5. Em 568 × 320, 640 × 360, 844 × 390, 1024 × 600 e uma tela alongada com recorte, teste os dois polegares ao mesmo tempo. Busque áreas de toque de 44 a 48 pixels CSS onde couber, medindo o alvo interativo, não apenas o desenho. Verifique sobreposição, legibilidade, bordas seguras, menus, pausa, Voltar e retomada.
6. Compare o desempenho em repouso e em combate pesado por alguns minutos. Repita as habilidades e confira se nenhum emissor, personagem ou acessório fica duplicado ou abandonado.

Entregue o projeto atualizado, a relação dos arquivos modificados por bloco, comparações visuais e um vídeo curto com os três heróis. Liste os testes executados, os problemas corrigidos e as limitações que ainda estiverem visíveis. Diferencie navegador com toque simulado, emulador e celular físico. Se houver pedido de APK, gere uma nova versão de teste sem sobrescrever a base. Preserve a identidade do pacote. Se a chave original não estiver disponível, informe a limitação de atualização. Nunca inclua chaves privadas no ZIP.

Como verificação final, abra uma luta no celular com a câmera inicial. O jogador precisa saber imediatamente onde está, quem ameaça seu herói, qual golpe está sendo preparado e onde tocar. Se qualquer uma dessas respostas depender de uma explicação longa, volte à cena e refine.
