# Claude Code | País do Vento: A Coroa da Serra

Implemente esta campanha no **modo Rei** da branch atual. A orientação abaixo substitui qualquer versão anterior da história que dê parentesco a Ravian ou coloque a tribo da floresta como inimigo inicial. Trabalhe no jogo existente, não num projeto novo. Preserve a identidade e os modelos já entregues da Aldeia da Areia, o terreno, os controles e o outro modo de jogo. Primeiro verifique o commit, a estrutura, os assets disponíveis e as regras de saves; não dê um GLB por disponível só porque consta no guia. Priorize a versão web em Android horizontal; não gere APK ainda.

## 1. História oficial

O País do Vento já tinha rei antes de existir a Aldeia da Areia. Os Vardanos plantavam nas terras baixas, cuidavam das matas e das nascentes e exploravam as minas da serra sob regras dos povoados. De longe vieram navios pedindo um cais para comerciar. O entreposto virou a Aldeia da Areia. Anos depois, outra frota, comandada por Ravian, tomou o porto, venceu Branor e ocupou as minas. Ravian não tem parentesco com o rei do jogador. Ele usou os recursos da serra para fortificar a capital, impôs tributos e tornou obrigatório o culto da sua corte. Parte dos Vardanos ainda vive dentro da capital ocupada. Nem todo morador da Aldeia da Areia apoia Ravian.

Branor foi dado como morto. Na verdade, escapou e se escondeu nas montanhas com alguns soldados leais. Vive num acampamento pequeno, com hortas em terraços e uma trilha que não se vê da margem. Seu objetivo não é só retomar a coroa: quer libertar os povoados e as famílias que ficaram na capital. Inicialmente, o jogador recebe um pergaminho, mas não a localização exata do refúgio. Batedores podem seguir relatos, marcas e pistas em zonas descobertas. Ao chegar ao refúgio, Branor apresenta o plano e libera uma área próxima para um acampamento aliado. Não coloque marcador visível no ponto exato dentro da neblina desde o começo.

### Pergaminho inicial (texto para usar no jogo)

> Ao rei do outro lado do rio,
>
> Os homens de Ravian contaram que eu morri. Por enquanto, é melhor que continuem acreditando nisso.
>
> Restaram-me o punhado de soldados que dorme comigo na serra e a terra suficiente para plantar nosso pão. Já na capital, ainda há famílias minhas trabalhando para os homens que lhes tomaram as minas.
>
> Se decidir nos ajudar, reúna um exército forte. Não o desperdice nas muralhas no primeiro dia. Cruze o rio, firme uma base e tome de volta, uma por uma, as terras que alimentam a guarnição. Os povoados poderão abastecê-lo onde hoje abastecem Ravian.
>
> Guardo um segundo pergaminho. Nele está o segredo das Flechas da Rã da Serra. Não lhe entregarei esse saber por uma promessa. Ajude-nos a libertar a capital, e ele será seu.
>
> **Branor, rei dos Vardanos**

São dois pergaminhos independentes: a **carta inicial** abre a campanha; o **pergaminho das flechas** é recompensa completa somente após a libertação. Modele o veneno como um efeito fictício de jogo (ícone, duração, balanceamento), sem espécie real, coleta, manipulação ou receita. Ao encontrar Branor, desbloqueie **Enxofre**, **Pesquisa de Pólvora** e **Oficina de Cerco** como tecnologia e itens abstratos da árvore do jogo; sem fórmulas, componentes funcionais ou instruções reais. O equipamento de cerco é uma unidade terrestre fictícia, não um canhão naval. Mostrar apenas custo de jogo, tempo de pesquisa, VFX, recarga/alcance de balanceamento e estados da unidade.

## 2. Campanha e gatilhos

| Etapa | Fluxo e objetivos | Quadro ilustrado |
|---|---|---|
| 0 · Fundação | Novo jogo: deixe o porto inicial e trabalhadores já existentes, dê estoque inicial de comida/madeira/pedra/ouro suficiente para sair do chão, sem enxofre ou cerco. Libere a carta uma única vez quando concluírem as construções básicas da fase de fundação. Use uma lista explícita e visível, mapeada aos IDs reais (ex.: centro da aldeia, casa, armazém, quartel, estábulo e plantação; porto inicial conta como concluído). Não exija todos os opcionais, fortificações avançadas ou prédios ainda bloqueados. | Retrato de Branor no pergaminho. |
| 1 · A Outra Margem | Cruze com batedores e uma escolta. Patrulhas de Ravian na praia reagem ao desembarque; após repelir a guarnição, marque a área como segura e libere o primeiro assentamento. É possível retirar-se e tentar de novo, sem travar a campanha por perder os primeiros batedores. | Barcos chegando à margem e patrulha na praia. |
| 2 · Bandeiras na Fronteira | Explore, leve colonos e escolha onde instalar armazém, quartel, estábulo, plantação, base ou forte. Há vários postos conquistáveis, com contra-ataques locais. Após vitória, permita remover as estruturas inimigas abandonadas, hastear a bandeira e construir ou minerar. Não exija tomar todos os postos; deixe claros o valor, o risco e as rotas abertas por cada posto. | Posto da fronteira com estandarte em disputa. |
| 3 · O Rei Perdido | Siga pistas até o refúgio. Branor aparece com o retrato e os guardas leais; a descoberta libera terreno aliado, minas de enxofre e o plano de cerco. Coloque o refúgio em um recuo da serra, protegido da linha de visão da margem e acessível por trilha existente ou criada sem passagem pelo portão da capital. | Refúgio no desfiladeiro com hortas em terraços. |
| 4 · A Estrada do Enxofre | Conecte a mina a um armazém. Designar trabalhadores para coleta e pôr em funcionamento ao menos um trajeto de carroça até o porto. Enxofre reservado à pesquisa ou à oficina não deve ser vendido automaticamente. Rotas alternativas devem manter a campanha recuperável após ataque ou perda de um veículo. | Carroça carregada descendo a estrada da serra. |
| 5 · A Oficina de Cerco | Pesquise a tecnologia fictícia e termine a oficina; só então produza a primeira unidade de cerco terrestre. Após a primeira ficar pronta, disponíveis os aliados de Branor em ponto de reunião; não basta iniciar a fila. Se a unidade for perdida, o jogador pode recriar sem disparar de novo a cena ou ganhar aliados extras. | Frente da oficina com tropa aliada pronta. |
| 6 · A Queda de Ravian | Antes da prontidão, entrar na zona de defesa sinalizada gera aviso, resposta militar forte e retirada possível, sem cadeia ilimitada de patrulhas. Com cerco e aliança, libere o assalto final. Objetivos: romper a defesa da entrada, derrotar Ravian e restaurar Branor sem arrasar as residências. Ao concluir, cessar reforços hostis, entregar o segundo pergaminho e abrir comércio com a capital libertada. | Muralhas da Aldeia da Areia e a restauração de Branor. |

No mapa, remova o assentamento hostil da floresta perto da aldeia inicial e seus spawns/eventos/gatilhos automáticos; preserve floresta, fauna e outras missões não relacionadas. Verifique referências órfãs e saves iniciados; não delete assets usados em outro mapa. Não inicie invasão naval automática antiga. Carta, descoberta, aliança e vitória só disparam uma vez; campanha salvável após cada avanço, perda e recarga. Mantenha objetivos, pré-requisitos e condições de recuo visíveis.

## 3. Frota do jogador, embarque e colisões

- Troque toda a **frota da nossa aldeia**, não as embarcações do País do Vento. Remova da seleção, estaleiro, presets e recrutamento os navios antigos com canhões nesta campanha. Não apague modelos ou sistemas de outros cenários, nem mude a galé ou o mercante de Ravian. No começo não há canhão naval. Nenhuma tecnologia de cerco desta campanha instala canhões em barcos.
- Classes de referência: batedor (exploração, até 4 unidades), colonos (até 8 trabalhadores e/ou escoltas), arqueiros (até 8 soldados, 4 posições visuais de tiro), carga (tripulação e 6 volumes por viagem). Valores iniciais ajustáveis à escala do mapa, mas nenhum barco tem transporte infinito. Reserve espaço e capacidade antes de remover as unidades de terra. Batedores, escoltas, trabalhadores e arqueiros viajam visíveis quando a câmera permite.
- Tiro naval: arqueiros embarcados usam flechas de fogo como habilidade de fantasia, contra terra e outros barcos quando houver alcance e linha de visão. Sem disparar através do casco, companheiros ou construções. Reaproveite animações, som e efeitos existentes; não adicione instruções reais de fabricação.
- Estado do embarque: aproximar → reservar ponto → atravessar prancha/linha de embarque → fixar ao ponto do convés; desembarcar só com travessia e destino navegável válidos. Durante a viagem, o personagem acompanha a transformação do barco. Preserve colisão no convés, bordas e rampas e bloqueie a passagem pelas paredes, costado e cargas. Separe colisor de simplificação e malha visual. Trate o resgate de unidades se embarcação for destruída sem deixá-las presas, duplicá-las ou expô-las em terreno inválido.
- Nas construções e no refúgio: chão sólido, portões e baias transitáveis só onde há abertura; volumes simples, sem bloquear a passagem do modelo quando aberto. Use o pivô visual e estado físico sincronizados. Câmera de terceira pessoa também deve respeitar obstáculos.

## 4. Economia, estradas e conquista

- Distribua recursos em bolsões úteis, sem concentrar tudo na praia: madeira/argila e terra cultivável perto da primeira base, ferro em encostas disputadas, ouro próximo de um posto estratégico, enxofre no setor aliado da montanha somente após Branor. Preserve minas e estradas antes da implantação se o mapa já as tiver; não bloqueie nascentes, desfiladeiros nem passagens com adereços.
- Faça uma malha rodoviária legível: praia → posto da fronteira → entroncamento → distrito das minas/serra → porto; tenha ramais úteis e pelo menos uma alternativa a gargalos importantes. Variar a superfície (terra compactada e cascalho nas subidas), com transição natural e acostamento onde cruzam carroças. Evite curvas fechadas, degraus, exagero na inclinação e trechos decorativos sem tráfego. Teste ida e volta com carga em todo o percurso, incluindo manobra no armazém e no porto. Permita construir armazéns perto de nós rodoviários com acesso válido.
- Fluxo visível e contábil: **trabalhador coleta → entrega no armazém → carregador põe o lote na carroça → condutor leva ao porto → estivador descarrega no estoque do porto → estivador carrega o navio → navio exporta**. Separar estoque do armazém, reserva, carga em trânsito, estoque do porto e carga no navio. Creditar a venda só ao concluir a etapa comercial definida pelo sistema atual. Permitir expedir recursos para a própria aldeia ou vender/exportar; nunca contar a mesma carga nas duas operações.
- As carroças são mais rápidas que levar lotes a pé em trajetos longos. Usar veículo e carga separados, condutor sentado visível e animal já existente (se compatível). Rodas giram conforme deslocamento; reduzir velocidade em curva/subida; ajuste o veículo ao terreno para não flutuar nem atravessar o chão. Saída carregada, chegada, descarga e retorno visivelmente vazio. Sem estoque: aguarda. Porto lotado ou rota bloqueada: aguarda ou busca trajeto válido sem perder/duplicar carga. No pós-ataque, permitir reatribuir trabalhadores e rotas. Persistir localização, reserva e conteúdo em save.
- Conquista de territórios em etapas: ocupada → disputada → segura/bandeira → ocupação do jogador/aliados. Empregar o sistema existente de propriedade; não autorizar construção imediata dentro da zona hostil só por desembarcar. Cada base defendida dá apoio regional, acesso a um recurso ou caminho alternativo. Com a restauração de Branor, as terras vardanas libertadas não passam automaticamente a ser anexadas; o ganho do jogador é acesso comercial e a aliança.

## 5. Neblina negra e desempenho

Somente a região inicial autorizada deve estar conhecida num novo jogo. Além do rio, o que ainda não foi descoberto é **preto opaco**, inclusive no minimapa e no mapa ampliado, sem contorno do território, marca de recursos, bases, prédios ou bordas entregando o tamanho do mundo. Ao explorar, grave a área descoberta: **nunca volta a ficar preta** no mesmo save. Não confundir exploração permanente com visão em tempo real: se houver visão dinâmica, unidades hostis atuais só aparecem sob visão, mantendo terreno conhecido visível. Mantenha o refúgio oculto até as pistas se completarem ou até o jogador de fato enxergá-lo. Persistir a máscara após sair/recarregar. Streaming de terreno e descarregamento de chunks são independentes da neblina, para não simular/modelar tudo na tela.

## 6. Ilustrações e interface de missão

- Toda missão tem cartão ilustrado, não somente texto. No Android horizontal, use imagem panorâmica, objetivo em linguagem curta, um botão continuar e a opção de rever no diário. Não use a imagem para esconder a ação: pausar na primeira abertura se o modo permite e reduzir as mensagens de atualização a uma faixa compacta com miniatura.
- O pergaminho de Branor tem **seu retrato próprio**; mantenha o mesmo retrato no encontro e em cartas posteriores. O retrato deve ser reconhecível em relação ao 3D, com manto cinza-oliva e sem coroa. O encerramento usa arte da capital e destaca a libertação dos moradores. Não sobreponha rótulos às imagens na geração; textos são da interface. Não use o retrato de Ravian nem dos conselheiros existentes para Branor.
- Para cada arte, carregue por ID de etapa e use recorte respeitando a composição e acessibilidade. Não declare arte individual pronta se ela ainda não estiver na pasta; mantenha fallback de interface enquanto a entrega faltar e informe no relatório. Faça pré-carregamento do próximo quadro, não de todas as artes em resolução máxima.

## 7. Handoff, implementação e aceitação

Use o inventário do lote junto deste prompt para mapear os GLBs e PNGs aos IDs. Unidades, pivôs e sockets reais vêm dos arquivos validados; não suponha nomes além dos registrados. GLBs estáticos precisam de rig, animações, física e navegação no jogo. Não modifique os originais, use versões de trabalho. Se o Claude não vê os arquivos no checkout, confirme um GLB real (caminho, bytes, import no preview) antes de trabalhar com o lote; não substitua por uma caixa e declare entrega visual.

Ordem sugerida:
1. Fundação → carta → neblina persistente → barco e desembarque testados em um trecho.
2. Primeiro posto → primeira base → armazém, carroça e porto → exportação integral.
3. Demais postos → contra-ataques → refúgio e mineração → oficina e aliados → capital e epílogo.

Relate commit/branch, modelos efetivamente carregados, telas ilustradas reais, testes e pendências. Faça uma partida de exemplo no navegador Android horizontal: completar fundação sem estrutura bloqueada, descarregar colonos, repelir defesa da praia, fundar base, concluir uma entrega vazia/carregada/retorno, salvar, explorar, restaurar save, confirmar a neblina, descobrir Branor, creditar enxofre, liberar oficina, manter aliados e concluir a capital uma única vez. Testar também aproximação prematura, ausência de barcos com canhões, colisões no píer/convés/forte, múltiplos colonos e carroças, e preservação da frota da Aldeia da Areia. Medir desempenho na mesma câmera em vez de assumir que o GLB otimizado resolve travamento. Não gere APK nesta entrega.
