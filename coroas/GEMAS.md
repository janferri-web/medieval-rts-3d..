# Três Coroas 1.13.0 • Gemas do reino

## Disputa nas fronteiras

Cada par de aldeias divide uma fronteira com uma joia. Cada reino tem duas rotas curtas. O terceiro reino pode disputar a mesma joia por uma rota mais longa. As cores mudam de posição entre partidas. Em campo livre, sem bônus de marcha, as seis rotas iniciais das aldeias vizinhas até a coleta levam 25 segundos no piloto automático da ordem de movimento.

Toque no ícone de joia junto ao retrato e escolha uma para ir buscá-la. O herói a recolhe a até 2,7 m, sem obstáculo. Soldados, trabalhadores e clones não coletam. É possível carregar as três ao mesmo tempo.

| Joia | Enquanto estiver na bolsa | A cada uma das primeiras 3 entregas | Recursos por entrega |
| --- | --- | --- | --- |
| Esmeralda | −10% de dano recebido | −2% de dano recebido | 140 de alimento e 80 de madeira |
| Rubi | +12% de dano das habilidades | +3% de dano das habilidades | 90 de ferro e 80 de ouro |
| Diamante | +10% de alcance e +15% de raio | +2% de alcance e +4% de raio | 180 de ouro e até 250 PV de reparo do Salão |

O bônus da bolsa vale imediatamente. Se o portador morrer, as pedras caem e esse bônus passa para quem as recolher. Após 1 segundo, o herói mais próximo no raio de coleta pode pegá-las. A neblina esconde as pedras caídas fora da visão.

Para garantir parte do poder, toque na pedra da bolsa para voltar a pé ou use Retorno. Todas as pedras são entregues a até 7 m do portão do próprio Salão. O bônus da bolsa termina e o de entrega dura até o final da partida, inclusive após renascer. Cada cor tem seu próprio limite de três melhorias. Por exemplo, com duas entregas de rubi e outro rubi na bolsa, o herói recebe 18% de dano adicional nas habilidades. Ao morrer, conserva 6%. Os recursos sempre vão para o reino. Cada gema reaparece 4 minutos após a entrega.

## Alcance e área no Modo Herói

Alcance é a distância até o ponto de lançamento. Raio é a distância do impacto até cada inimigo afetado. Na Investida, o painel mostra a largura total do trajeto. Nos níveis 4, 8 e 12, as técnicas com mira ganham 3% do alcance inicial por etapa. O raio ou a largura das técnicas de área aumenta em 5% da medida inicial por etapa. O Sepulcro segue sua própria evolução de 6 m para 7,5 m de raio no nível 10. O Diamante amplia também essas áreas.

- Aurel causa metade do dano ao redor do alvo do Dragão d'água. A especialização Assassino conserva o ataque concentrado em um só alvo.
- Nadir puxa o alvo da Mão do Deserto e atinge inimigos próximos com 45% do dano, sem puxá-los. O Sepulcro prende em área.
- Elara atravessa uma fileira com a Investida e atinge grupos com a Espada da Tormenta.

A mira e o painel de poderes usam o alcance atual. O dano e a área são registrados no início da técnica.

## Formação e vida

Na ordem Proteger, a infantaria ocupa a frente, os arqueiros ficam atrás e a cavalaria cobre as laterais. Em passagens estreitas a escolta forma uma coluna. A pé, o limite normal é 91% da velocidade do herói. A cavalo é 95%. Acima de 9 m a escolta pode chegar a 98,5% para reduzir o atraso. Pare um instante após uma corrida longa para reagrupar.

Veja a vida no retrato. No campo, após 7 segundos sem atacar nem receber golpes, o herói recupera 1,25% da vida máxima por segundo. Até 16 m do próprio Salão a recuperação é de 12 PV por segundo após 4 segundos de segurança. As taxas não se somam.

## Verificação

Com as dependências instaladas em coroas, execute `node test/gemas.js` para verificar o ciclo das gemas, o salvamento, a disputa entre heróis, a IA rival, a cura e as formações. Execute `node test/joias.js` para validar as 18 corridas, as melhorias e os impactos em grupo. Use `npm test` para a bateria completa. As instruções de compilação e de teste do APK estão em android-elementos/README.md.
