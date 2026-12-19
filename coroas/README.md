# Império Medieval • Três Coroas

Versão jogável em 3D, em português, para navegador com WebGL 2 e orientação horizontal. A partida é local contra duas IAs. Este projeto é independente do Reino do Lago.

## Vida única • 1.16.0

Nos modos Herói e Clássico, cada herói tem uma só vida. A queda do seu herói encerra a partida com derrota, mesmo com o Salão intacto. Um rival que perde o herói continua produzindo, recrutando e lutando com tropas comuns. Destrua os dois Salões rivais para vencer.

O Retorno leva um herói vivo à praça. Se um salvamento antigo estiver à espera de renascimento, o herói continua caído. Iniciar uma nova partida restaura os três heróis.

## Sistemas do jogo

Marchas do rei, escolta tática, heróis rivais, especializações no nível 7, visão e reconhecimento, recompensa pela cabeça, Varkor e o Coração, retorno à praça, vida única e carreira permanente. Estado de cada item, valores de equilíbrio (`src/config/melhorias.js`), bateria base × nova, desempenho e pendências em [MELHORIAS.md](MELHORIAS.md).

Para rodar: `npm ci`, depois `npm run dev` (navegador) ou `npm run offline` (gera `Tres-Coroas.html`, que abre sem rede). Testes: `npm test`, `npm run build`, `python test/melhoriasOffline.py` e os testes renderizados listados em MELHORIAS.md.

## Elementos • versão 1.10.1

[Habilidades, alcances, animações e verificações](ELEMENTOS.md).

## Selos • versão 1.9.1

[Avisos do rei, armas da Elara, defesa, cerco, técnicas e testes](SELOS.md).

## Coroa • versão 1.8

[Reforços reais, combate, talentos, loja, criaturas e resultados dos testes](COROA.md).

## Vínculo • versão 1.7

[Combate imediato, escolta, mira e testes](VINCULO.md).

## Ginga • versão 1.6

[Corrida, curvas, trégua e testes](GINGA.md).

## Impulso • versão 1.5

[Movimento do herói, combate e testes](IMPULSO.md).

## Jornada • versão 1.4

[Modo Herói, comandos, habilidades e escolta](JORNADA.md). Escolha o Modo Herói para delegar a administração e controlar apenas o seu personagem ou o Clássico para gerir a aldeia.

## Vanguarda • versão 1.3

[Como jogar e resultados das simulações](VANGUARDA.md). Abra **Exército**, toque no tipo de tropa e indique o destino no terreno ou no minimapa. Os reforços já aparecem selecionados na praça. Os guias anteriores descrevem as regras de cada versão.

## Marcha • histórico da versão 1.2

[Economia, treino, ataques a trabalhadores e testes](MARCHA.md). Selecione uma tropa e toque no rival visível para concentrar o ataque após a trégua.

## Aldeia e plantações

[Guia rápido com imagens da partida](ALDEIA.md)

Toque em um trabalhador ou selecione vários com **Círculo**. Depois toque diretamente na árvore, na mina do seu reino ou na lavoura. Em **Construir**, escolha a obra, toque no terreno, gire e confirme. Os detalhes dos eventos ficam em **Menu → Avisos**.

## Conquista militar

O último reino com o Salão Real de pé vence. [Abra o guia ilustrado](Guia-Conquista.html) ou consulte as [regras e o relatório das partidas](CONQUISTA.md). Para testar a nova abertura, inicie uma partida. Se estiver usando o código-fonte, gere o arquivo jogável com `npm run offline`.

Consulte [Varkor, Conselho Real e reconhecimento](VARKOR.md) para os horários da Caldeira, as recompensas, os seis decretos e o uso de vigias. O modelo do Drive já está integrado. Clique no dragão com tropas selecionadas para atacar e pressione **X** durante o aviso do sopro para tentar esquivar. Abra [a análise interativa da edição anterior](Analise-Tres-Coroas.html) para consultar os ensaios de equilíbrio.


## Maestria • edição de 14 de dezembro
Confira o [guia ilustrado](Guia-Maestria.html) e as [regras da atualização](MAESTRIA.md). Com 50 XP, escolha uma das duas especializações do seu herói. Experimente os três pares no Arsenal e consulte o desempenho no fim da partida. Os guias de Maestria e de Heróis mostram a abertura antiga. Nesta edição, o herói e 12 civis já estão na praça. O arquivo Tres-Coroas.html da distribuição pode ser aberto offline em um navegador com WebGL 2.

## Heróis e equipamentos

Veja o [guia ilustrado](Guia-Herois.html) ou leia as [regras de heróis e do Arsenal Real](HEROIS.md). Use **H** para selecionar, **1 a 4** para as habilidades e **I** para a loja. A suprema exige 50 XP. O modo de mira aceita um toque no cenário e pode ser cancelado com **Esc**.

## Emboscadas no capim alto

[Compare o cenário anterior com o novo](Antes-e-depois.html). As hastes de capim reagem ao vento e as copas baixas emolduram as áreas de emboscada. As doze faixas de capim medem 14,8 × 6,5 m e acompanham a margem. A estrada fica livre e não concede cobertura. As flores e o capim ralo são decorativos. Os 18 troncos ficam fora das faixas e desviam a marcha.

Abra **Exército → Emboscar** ou selecione tropas e pressione **B**. Toque no capim ou em um círculo verde do minimapa ampliado. Cada nova partida usa 12 das 24 posições possíveis. Três ficam sempre perto do centro. O jogo sorteia outras seis nas estradas laterais e uma em cada caminho entre as capitais e o centro. As posições permanecem até o fim da partida, inclusive após salvar e carregar. Salvamentos da versão anterior conservam os nove campos originais. A localização dos campos é pública. A ocupação depende da visão de cada reino.

- **Cobertura natural.** Toda tropa, inclusive o herói, ganha cobertura ao entrar no capim, mesmo em movimento. Sair do campo restaura a visão normal. O capim não interrompe uma flecha já lançada. Cada ataque, uso de habilidade ou instalação de vigia expõe quem realizou a ação por 3 s dentro da visão normal do adversário. Uma nova ação reinicia o prazo.
- **Emboscar.** A ordem reserva posições em duas fileiras paralelas à estrada para até seis soldados do reino. Os mais próximos da seleção têm prioridade. Os demais mantêm as ordens anteriores. A ordem pessoal deixa o controle militar com você. Durante uma marcha comum as tropas continuam reagindo a inimigos.
- **Automático (padrão).** O contorno verde delimita a cobertura. Após a trégua, basta um soldado ou herói inimigo visível chegar a até 13 m do centro da faixa, dentro do círculo tracejado. Os soldados em posição entram em combate sem precisar de outro toque. Se vários inimigos entrarem ao mesmo tempo, o grupo prioriza o mais próximo do centro. A prioridade dura até 3 s e exige que o alvo continue à vista e dentro do alcance de perseguição. Trabalhadores e criaturas não ativam o grupo. O dano não muda.
- **Ao meu sinal.** O grupo aguarda até você tocar em **Atacar** ou pressionar **F** com um rival visível a menos de 21 m de pelo menos um soldado pronto. Se houver mais de um campo à espera, use **Emboscada** para escolher o grupo. Se uma tropa em posição sofrer dano, o grupo reage. Toque em **Emboscada** para alternar grupos, mudar o modo ou encerrar a ordem.
- **Reconhecimento.** Uma unidade ou vigia dentro do mesmo campo revela os ocupantes ao seu reino. Uma vigia externa mostra o entorno. Heróis e cavaleiros leves a até 22 m do centro podem usar **Vigia no capim** para instalar o posto na borda interna. Olhos do falcão revela dentro do alcance da habilidade. Um contorno laranja indica rivais descobertos ou a duração da exposição das suas tropas.
- A IA pode reservar até duas tropas na estrada de um rival depois da captura do Coração, se tiver força disponível e indícios de presença no centro. A IA pode alternar entre os dois campos desse acesso. Ela espera cerca de 26 s no campo. A ordem do jogador permanece até ser ativada ou interrompida, inclusive no modo Automático.

[Comparar a visão de Aurora e Areia](Guia-Emboscadas.html) no mesmo encontro.

## Primeira partida

1. Escolha Aurora, Areia ou Falcão e uma dificuldade. A aldeia da abertura é uma prévia. Cada reino começa com Salão Real, um herói, doze trabalhadores e acesso aos quatro recursos.
2. Pressione **Círculo** e arraste do centro do grupo até englobar os trabalhadores. Solte e toque na tarefa. Também funciona com trabalhadores ocupados. **Recolher** traz o grupo de volta ao Salão com a carga que já tiver recolhido. **Livres** seleciona os ociosos.
3. Uma abertura possível é enviar três pessoas para madeira, quatro para a lavoura, três para ouro e duas para ferro. Use Construir para escolher uma casa e o Quartel. Toque no local desejado e confirme quando a prévia estiver verde. Você também pode abrir mais plantações. Sem seleção, um civil disponível assume a obra. Uma obra interrompida pode ser retomada selecionando trabalhadores e tocando no canteiro.
4. Use **Conselho** para ajustar impostos, acompanhar consumo, escolher a prioridade e delegar só a aldeia ou tudo. Uma ordem de coleta manual ou alteração de imposto devolve a administração ao jogador. No modo Aldeia o conselho também recruta, mas o jogador movimenta as tropas.
5. Use **Exército** para recrutar e selecionar soldados. Envie ao centro ou a um Salão rival. Toque no minimapa com tropas selecionadas para marchar. Sem tropas selecionadas, o minimapa move a câmera. Arraste o cenário para navegar e use pinça, roda ou + e − para mudar o zoom.
6. O relógio alterna 1×, 2× e 4×. O menu salva e recupera uma partida no navegador e na origem em uso. Salvar substitui o registro anterior. A abertura do HTML em outro endereço, aparelho ou navegador tem armazenamento separado.

## Comandos do reino
 
- Toque em um recurso na barra superior para abrir **Recursos e entregas**. Veja quantos trabalhadores estão em cada tarefa e a quantidade em trânsito. Os ícones nas construções e tropas mostram o custo. Um valor sublinhado indica falta daquele recurso. Toque nos moradores ou na satisfação para abrir o Conselho.
- A IA dos reinos manda tropas à zona rica livre mais próxima. Os detalhes da análise de Aurora estão em [TESTES.md](TESTES.md).

- Toque nas construções para ver seus modelos, vida e ações. O menu **Avisos** registra os últimos eventos. O símbolo de alvo leva a câmera até a ocorrência.
- Use WASD ou as setas para deslocar, Q e E para girar, arraste o botão direito para girar e inclinar ou use dois dedos na tela. O zoom se ajusta a três distâncias.
- O Quartel libera a infantaria. O Estábulo libera as cavalarias leve, pesada e arqueira. Selecione o herói pelo menu **Exército** ou por H. Os botões de habilidade e as teclas 1 a 4 usam o herói selecionado.
- No **Conselho** ou no painel das tropas abra **Caça e zonas**. Há três **zonas ricas** (Vale Fértil, Mina Velha, Veio de Ferro) guardadas por um Guardião: derrube-o e ocupe a zona por 6 s para o reino receber recursos a cada minuto, por 5 minutos. Sete **tocas** de lobos (jovem, cinzento, alfa) dão ouro pessoal e XP ao herói e voltam 90 s depois. Os marcadores do minimapa indicam os locais abertos (verde: zona rica).
- Aurel cura e reduz o dano recebido. Nadir acelera a marcha e enfraquece inimigos. Elara amplia a visão e aumenta o dano. Os nomes e os parâmetros são propostas desta versão.

## Economia e vitória

Uma pessoa só credita o lote ao retornar ao Salão. A lavoura rende 22 alimentos, a madeira rende 20, o ouro 16 e o ferro 14 por viagem. Os recursos são renováveis nesta versão. Cada morador consome 1 alimento por minuto. A imigração depende de vagas, comida e satisfação. O recrutamento imediato converte um civil em soldado e preserva ao menos três trabalhadores. Uma carga em trânsito continua a caminho do Salão mesmo quando o trabalhador é recrutado.

Selecione soldados e toque em uma construção rival para concentrar o ataque. Um lote destruído pode ser reconstruído. Perder o Salão elimina o reino. A Torre de defesa vê longe, atira sozinha e abriga até quatro soldados de infantaria ou arqueiros no alto (veja abaixo). O Estábulo acelera o transporte e o Ferreiro melhora as tropas. A trégua inicial dura 270, 180 ou 120 segundos. Áreas desconhecidas ficam pretas e o terreno já explorado permanece escurecido. Inimigos saem de vista ao abandonar o campo de visão.

- Conquista é a única vitória. Se todos os Salões restantes caírem no mesmo passo da simulação, a partida termina empatada.
- O objetivo é derrubar os Salões Reais rivais. O Coração de Varkor dá +60% de dano contra edifícios por 90 s.
- Aos 25 minutos começa a Guerra Total. Os reinos sobreviventes recebem suprimentos e bônus progressivo contra construções. Proteja o herói durante o cerco.

## Modo Herói (redesenho)

Você faz parte de um reino, mas controla o herói, que anda livre pelo mapa.

- **Escolta**: peça até seis soldados; o reino forma a escolta conforme os recursos que tem.
- **Evolução**: criaturas, zonas ricas e guerreiros rivais dão XP e ouro pessoal. O nível dá pontos; cada grau de técnica custa 1 ponto + ouro (30/55/85/120). A loja (L) vende equipamento com o mesmo ouro. A cada 6 guerreiros rivais derrubados pelo herói, **Glória** +1: +3% de dano e +10 PV (até 8).
- **Torre (Y)**: ergue uma torre de pedra à frente, paga pelo reino; o herói e os soldados por perto constroem em 18 s. Perto de uma torre pronta, o mesmo botão **abriga** a escolta e soldados livres (até 4, sem cavalaria) ou **esvazia**. Abrigados sofrem só 25% do dano, recuperam vida e, se arqueiros, atiram a 34 m. A torre vê 72 m. O rei também ergue e guarnece torres.
- **Conselhos do rei**: avisos curtos ao longo da partida — recuar quando a escolta não tem recursos ou o herói está ferido, derrotar Varkor, libertar uma zona rica, atacar um Salão fraco, fortalecer uma técnica, erguer torre e socorrer a praça quando a aldeia é atacada.

O painel de objetivos registra oito conquistas locais. O jogador eliminado vê o resultado de imediato.

## Desenvolvimento

Use Node.js 24 e npm. Execute `npm ci`, depois `npm run dev`. Para distribuir a pasta dist execute `npm run build`. O comando `npm run offline` também gera Tres-Coroas.html com todos os recursos incorporados. O arquivo individual é grande e requer um navegador moderno com armazenamento local. O modo servido em HTTP é preferível no celular.

- `npm test` verifica caminhos, retorno de grupo, serialização de cargas, reatribuição, construção, treino, crise e deslocamento entre praças.
- `npm run sim` reproduz 162 partidas e grava partidas.json. O processo retorna erro se encontrar estoque inválido, falha de rota, movimento prolongado sem avanço ou colisão na grade.
- `node test/routes.js` compara distâncias de rota nos três reinos.
- `python test/touch.py` usa Playwright para Python, Chromium em /usr/bin/chromium e o servidor de desenvolvimento na porta 5173. O teste executa gestos de toque em 844 × 390. O acesso interno de teste só existe no modo dev.
- `node tools/models.js DIRETORIO` recria os derivados de um diretório contendo apenas os 24 GLBs selecionados para este teste. As matrizes originais ficam preservadas no Drive.

## Origem e escopo

O cenário usa mapa.json, alturas.f32.bin e estradas.u8.bin da pasta 06_Mapa_e_dados. Os derivados de edifícios, lavouras e depósitos são do Drive Império Medieval. As animações, os personagens articulados, o rebanho, os lobos, os cavalos, a câmera, as texturas de solo e as árvores procedurais vêm do projeto do autor Reino do Lago, revisão 77ac8c1. O histórico original de créditos encontra-se em ORIGENS-REINO-DO-LAGO.md. Os materiais, a navegação, a simulação e a interface foram adaptados ou desenvolvidos para esta partida.

O pinheiro do Drive foi processado, mas a copa não ficou satisfatória. No cenário as árvores usam o gerador anterior, inclusive como vegetação provisória nas posições de tamareiras e carvalhos. Os novos personagens estáticos aguardam esqueleto. As figuras articuladas dos soberanos são adaptações temporárias do projeto anterior. A caravana continua pendente. Os seis encontros de relíquias têm símbolos, recompensas e regras. As doze malhas próprias do catálogo aguardam o Dot. As fichas estão em DOT-MESHY.md. Para carregar os originais aprovados, coloque os GLBs com os nomes do catálogo em src/encounters e refaça o build. O carregador prepara uma exibição estática para inspeção. A animação definitiva depende da verificação das malhas e dos esqueletos recebidos.

## Lâmina: Jornada Samurai (lamina.html)

RPG de ação em terceira pessoa num Japão feudal fictício, com a primeira região, **A Floresta dos
Antigos** (12 locais). Guia em `LAMINA-JOGO.md`; andamento e decisões em `PROGRESSO.md`.

Ferramenta de código aberto usada:

- [FastNoise Lite](https://github.com/Auburn/FastNoiseLite) (Jordan Peck, licença MIT), pacote npm
  `fastnoise-lite`: relevo, biomas e variação da vegetação da região.

Avaliadas e não usadas (motivos em `PROGRESSO.md`): Recast Navigation, meshoptimizer, Jolt Physics,
Effekseer, Wicked Engine, ozz-animation, Terrain3D, Voxel Tools, Material Maker.
