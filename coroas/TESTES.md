# Conquista militar • 14 de dezembro de 2026

Leia [os resultados e limites dos ensaios](CONQUISTA.md). Os relatórios abaixo da linha horizontal pertencem às edições anteriores.

- Execute `npm ci` e `npm test`. A suíte inclui abertura, reserva civil, disputa, retomada e perda da Fortaleza, visão, persistência, retorno do dragão, Guerra Total, queda dos Salões e empate.
- Para reproduzir os testes visuais, instale Playwright para Python e Chromium em `/usr/bin/chromium`. Execute `npm run dev -- --port 5186 --strictPort` e, em outro terminal, `python test/conquestUI.py` e `TEST_URL=http://localhost:5186/ python test/touch.py`. Use `python tools/conquista.py` após os testes visuais e o teste portátil para recriar o guia.
- Gere a distribuição com `npm run offline`. O teste `python test/conquestOffline.py` permite o download de um único HTML via HTTP local. Bloqueia outros pedidos, desliga a rede do contexto e testa a abertura do jogo, a imagem do herói, os seis itens e a compra no Arsenal. A abertura direta por file:// depende do navegador e não foi verificada aqui.

Cada lote usa 135 sementes diferentes. Nas primeiras 54 partidas os três planos são distintos e se alternam entre reinos, dificuldades e o assento do jogador delegado. As outras 81 cobrem as 27 combinações possíveis por dificuldade. A IA do assento delegado decide a cada cinco segundos. As outras decidem a cada dez, cinco ou três segundos conforme a dificuldade. Cada reino recebe o mesmo número de partidas por plano. As contagens de vitória são descritivas.

```bash
for i in 0 1 2 3
do
  node test/conquestSeries.js final "$i" 135 27810
  node test/conquestSeries.js controle "$i" 135 96203
done
python tools/resultados.py
```

---

# Integração de Varkor e análise de partidas • 13 de dezembro de 2026

- `npm test` passou nos cenários dos três reinos e nas validações do dragão. O teste da malha percorreu 23.648 vértices e confirmou 438 pontos de apoio estáveis nas poses amostradas.
- Com Chromium em /usr/bin/chromium, Playwright para Python e o servidor de desenvolvimento na porta 5173, execute `python test/varkor.py`. Cenário 1152 × 648 controlado com um herói e cinco arqueiros. Clique na malha, ordem militar, mordida, evasão com X, sopro, queda, 150 de ouro, 60 XP e captura do Coração. Evidências em `verificacao/varkor`.
- `npm run offline` gerou o pacote de produção e o HTML independente. No Chromium em 844 × 390, o HTML servido localmente carregou uma partida salva e exibiu a arena sem erros no console. Foi uma emulação de tela com WebGL por software. Ainda falta medir desempenho e toque em aparelhos físicos.
- A análise interativa apresenta 81 partidas de IA com as regras vigentes e duas séries experimentais de 81 cada. Cada série repete as sementes 8701–8781. O motor lógico roda sem renderizar. Em `verificacao/analise`, os comandos abaixo repetem as séries, substituindo os JSON correspondentes. A amostragem dos heróis é por segundo, com no máximo uma contagem por reino em cada partida. Os ensaios não alteram a versão jogável.

```sh
for offset in 0 27 54; do node campanha.mjs "$offset"; done
python result.py
node prototype.mjs xp
node prototype.mjs retorno
```

## Histórico de testes anteriores

# Três Coroas • Interface e equilíbrio de Aurora

## Resultado da correção

O primeiro destino de expedição escolhido pela IA concentrava o conflito entre Areia e Falcão. Mantive as habilidades dos heróis, o mapa, as distâncias, a produção e os bônus de combate. A IA agora trata como equivalentes os locais disponíveis que ficam até 2 m além do mais próximo. A semente da partida e a identidade do reino desempatam. Assim, a escolha não oscila a cada atualização das ordens. O comando manual continua livre.

A comparação final usou **324 cenários inéditos**. Cada um rodou com a regra anterior e com a atual, em condições iguais, totalizando 648 simulações de validação. Nenhum desses cenários foi usado na seleção das alternativas.

| Reino | Vitórias antes | Vitórias depois | Corações antes | Corações depois |
|---|---:|---:|---:|---:|
| Aurora | 135 (41,7%) | 116 (35,8%) | 154 | 112 |
| Areia | 109 (33,6%) | 111 (34,3%) | 82 | 103 |
| Falcão | 80 (24,7%) | 97 (29,9%) | 88 | 109 |

A diferença entre o maior e o menor número de vitórias caiu de 55 para 19 partidas, ou de 17,0 para 5,9 pontos percentuais. Em 285 partidas da versão nova pelo menos dois reinos causaram dano ao dragão, ante 282 com a regra anterior. Houve 144.716.696 amostras de movimento na nova versão de validação, sem entradas na grade de obstáculos, rotas falhas, marchas sem progresso por 30 s ou estoques inválidos detectados.

| Dificuldade | Aurora | Areia | Falcão |
|---|---:|---:|---:|
| Fácil | 40 | 42 | 26 |
| Normal | 30 | 42 | 36 |
| Difícil | 46 | 27 | 35 |

O resultado geral melhorou, com diferenças entre dificuldades. Aurora liderou no difícil e Falcão ficou atrás no fácil. Cada linha representa 108 partidas de IA. Ainda vale acompanhar os tempos de chegada ao centro e as escolhas de jogadores reais antes de mudar a força de um herói. Os resultados não asseguram paridade em todas as partidas.

## Como a vantagem foi investigada

1. **Troca das habilidades.** Em 162 sementes com três rotações dos poderes e da forma de usá-los, cada conjunto passou pelas três posições. Nas 486 partidas a praça de Aurora venceu 213 vezes (43,8%), a de Areia 135 e a de Falcão 138. Por conjunto de habilidades, Aurel obteve 154 vitórias (31,7%), Nadir 163 e Elara 169. A vantagem acompanhou principalmente a posição e as decisões tomadas a partir dela. A troca manteve as condições econômicas e o plano de cada praça.
2. **Rotas.** A distância de navegação do Quartel ao centro foi de 222,86 m, 232,21 m e 229,59 m, respectivamente. A economia já corrige parte das diferenças entre portões. A primeira unidade militar de Aurora surgiu aos 75,3 s em média, ante 71,6 s em Areia e 75,4 s em Falcão.
3. **Preferência da IA.** A distância em linha reta entre cada uma das duas praças do norte e a relíquia norte era 183,39 m. A alternativa lateral ficava a 183,98 m. A diferença de aproximadamente 60 cm, na grade de 1 m, fazia ambas preferirem o norte. Em 162 estados iniciais, a regra anterior deu o mesmo primeiro alvo para Areia e Falcão em todos. Aurora sempre tinha um alvo exclusivo. Com a correção, o número de preferências coincidentes com algum rival ficou em 75, 85 e 70. O teste compara as primeiras opções com todos os locais livres. O envio efetivo depende das tropas, da estratégia e das ameaças.
4. **Alternativas.** A tabela compara as mesmas 162 sementes de desenvolvimento em cada condição. Adotei a segunda linha para manter a possibilidade de disputa sem alterar a navegação.

| Regra de desenvolvimento | Aurora | Areia | Falcão |
|---|---:|---:|---:|
| Versão anterior | 69 | 43 | 50 |
| Desempate independente até 2 m | 52 | 58 | 52 |
| Simplificar rotas considerando até 40 pontos | 63 | 49 | 50 |
| Desempate e simplificação das rotas | 61 | 47 | 54 |
| Mesmo sentido de rotação nas três praças | 57 | 51 | 54 |

## Interface e verificação

- O painel mostra lenha, pão e maçã, moedas, lingotes, moradores e satisfação. Com menos espaço, os símbolos e os valores permanecem visíveis e os nomes continuam disponíveis para leitores de tela. O toque no estoque abre a equipe por recurso, as cargas em trânsito e a coleta entregue. A receita de impostos e o consumo são exibidos separadamente.
- Os botões de construção e recrutamento usam os mesmos símbolos para os custos. Os recursos insuficientes aparecem destacados e sublinhados. A renderização de miniaturas usa um alvo separado para preservar o cenário durante a pausa.
- `npm test` cobre economia, movimento, combate, vigias, dragão e a nova distribuição de alvos. Com `npm run dev` na porta 5173, `python test/interface.py` verifica oito painéis e seis dimensões de tela em Chromium com Playwright. O cenário de transporte confirma que as primeiras 20 unidades de madeira ainda em trânsito não foram adicionadas ao estoque. `python test/touch.py` testa seleção circular e recolhimento.
- Capturas de [tarefas](verificacao/interface/tarefas.png), [construções](verificacao/interface/obras.png), [exército](verificacao/interface/exercito.png), [Conselho](verificacao/interface/conselho.png), [decretos](verificacao/interface/decretos.png) e [entregas](verificacao/interface/entregas.png). Os testes usam navegador com emulação por software. A fluidez em celulares físicos continua sem medição.

## Reprodução

Use Node.js 24. `npm run sim` grava [partidas.json](partidas.json) com as 162 sementes iniciais a partir de 703. O [registro anterior](verificacao/antes-interface.json) fica separado. A pasta [equilibrio](verificacao/equilibrio/) guarda as séries de desenvolvimento e validação. Os arquivos base0, base1 e base2 representam as rotações anteriores, tie a correção, line o ajuste de rotas, both a combinação e circle a rotação comum.

Para validar com os dois conjuntos independentes, execute `node test/matches.js 162 serie1.json 4001` e `node test/matches.js 162 serie2.json 6001`. As séries testtie registram a regra atual, e testold usam a anterior. Cada série contém as 27 combinações de três estratégias em três dificuldades, duas vezes por combinação e dificuldade. As simulações avançam em passos de 0,25 s sem renderização.

Para reproduzir a comparação anterior em uma cópia de teste, aplique `patch -p0 < verificacao/equilibrio/regra-anterior.patch` e repita as duas séries. Na mesma cópia, execute `node test/balance.js base0.json 0 703 162` e repita com os deslocamentos 1 e 2, mudando também o nome de saída. O comparativo não requer alterar os atributos das unidades.

## Histórico da primeira versão de emboscadas • 13 de dezembro de 2026

O teste `node test/ambush.js` faz parte de `npm test`. Verifica os nove campos, ocupação por grupo, ocultação, memória, trégua, vigias, cavalaria leve, Elara, retomada de partida e cancelamento. O teste `python test/ambushUI.py` usa Chromium com Playwright e o servidor de desenvolvimento em localhost na porta 5173. Confere seleção por toque em 844 × 390 e, em 1152 × 648, atalho B, clique no campo, visão de dois reinos, revelação por vigia e início de combate. Ele posiciona unidades, alterna o observador e insere uma vigia para comparar o mesmo encontro dos dois lados.

Em `verificacao/emboscadas`, ensaio-inicial.json documenta a primeira regra de IA, com 78 partidas com ordens e 37 com interceptações. As duas séries abaixo exercitam a política daquela versão. A coleta ocorreu antes dos últimos ajustes de aviso e desenho, que não alteram as decisões da simulação.

```sh
node test/matches.js 81 verificacao/emboscadas/partidas.json 8701
node test/matches.js 81 verificacao/emboscadas/novas.json 13901
```

Com IA nos três reinos, houve ordens em 91 das 162 partidas e ao menos uma ativação por proximidade em 50. A ativação mede o início, não uma vitória no encontro. Vitórias de Aurora, Areia e Falcão somaram respectivamente 53, 56 e 53. Os testes não registraram colisões nas amostras de deslocamento, falhas de rota, caminhada parada por 30 s ou estoques negativos ou não finitos. As simulações não medem a experiência de jogadores humanos.

## Cobertura natural e sinal manual • 13 de dezembro de 2026

A versão atual usa cobertura por área assim que a tropa entra no capim. A regra anterior exigia uma ordem e 2 s de espera. Os resultados em `verificacao/emboscadas` são históricos.

```sh
npm test
python test/ambushUI.py
node test/matches.js 81 verificacao/capim/serie1.json 8701
node test/matches.js 81 verificacao/capim/serie2.json 13901
```

O teste no Chromium usa o servidor de desenvolvimento na porta 5173. A API de teste posiciona unidades e troca a perspectiva. A ordem, o sinal por toque em 844 × 390, a tecla F e a instalação do posto em 1152 × 648 usam a interface do jogo. Os registros e as capturas estão em `verificacao/capim`. O teste por toque emula uma tela de celular.

| Série | Partidas com ordem | Partidas com ativação | Aurora | Areia | Falcão |
|---|---:|---:|---:|---:|---:|
| 8701–8781 | 45 | 36 | 33 | 27 | 21 |
| 13901–13981 | 48 | 31 | 23 | 30 | 28 |

Estas partidas de IA usam o modo automático. Com as mesmas sementes, a versão anterior registrou 50 partidas com pelo menos uma ativação. A versão atual registrou 67. Uma ativação representa o início do combate por proximidade. Várias regras mudaram juntas. A contagem não isola o efeito de uma mudança e não avalia diversão. Nenhuma das séries sinalizou falha de rota, colisão nas amostras, parada prolongada durante marcha ou estoque inválido.

## Capim alto e bosques nas margens

As imagens da versão atual ficam em `verificacao/bosques`. Os comandos para reproduzir as verificações são os seguintes.

```sh
npm test
python test/ambushUI.py
node test/matches.js 81 verificacao/bosques/serie1.json 8701
node test/matches.js 81 verificacao/bosques/serie2.json 13901
```

- `test/groves.js` verifica todos os troncos, testa os desvios em direção às nove áreas e recupera uma posição e uma ordem antigas que coincidiam com árvores novas.
- A interface foi verificada em Chromium com WebGL por software, em 844 × 390 com toque emulado e 1152 × 648 com teclado e mouse. A ordem manual, a revelação por vigia e a exposição ao atacar passaram. As vistas de 1240 × 720 documentam ângulos e ampliações adicionais. O teste não mede o desempenho em um celular físico.
- Nas 162 partidas automáticas, Aurora venceu 56 vezes, Areia 52 e Falcão 54. Foram observadas 68 partidas com ativação de emboscada. Nenhuma colisão amostrada, falha de rota, caminhada travada ou estoque inválido foi registrado. Nas simulações, apenas o motor de regras é executado.

## Capim na margem da estrada • 13/12/2026

Os resultados desta versão estão em `verificacao/margens`. Com o servidor de desenvolvimento na porta 5173, execute:

```sh
npm test
python test/ambushUI.py
node test/matches.js 81 verificacao/margens/serie1.json 8701
node test/matches.js 81 verificacao/margens/serie2.json 13901
```

- Nas nove áreas, o teste percorreu a cobertura em passos de 1 cm no plano do mapa. Todos os pontos amostrados estavam em terreno livre, com valor zero na máscara da estrada. As seis posições de espera cabem na faixa. Um adversário na estrada a 12 m do centro foi avistado e interceptado em cada área.
- O teste de retomada confirmou que o soldado de uma partida anterior vai até a nova posição e mantém o modo manual.
- Em 162 partidas automáticas do motor de regras, houve ordens de emboscada em 95 e ao menos uma interceptação em 71. Aurora ganhou 55 vezes, Areia 54 e Falcão 53. As duas séries não registraram colisões nas amostras, falhas de rota, travamentos de marcha ou estoques inválidos.
- O teste de interface usou Chromium com WebGL por software, toque emulado a 844 × 390 e teclado e mouse a 1152 × 648. As imagens mostram a visão de cada lado, a descoberta por vigia e a interceptação. Não foi medido o desempenho em um aparelho físico.

## Emboscadas automáticas e sorteio de margens • 14/12/2026

Resultados em `verificacao/automatico`. Use `npm test` e, com o Vite na porta 5173, `python test/ambushUI.py`. Para reproduzir as simulações, execute `node test/matches.js 81 verificacao/automatico/serie1.json 8701` e repita para as séries 2, 3 e 4 com as sementes iniciais 13901, 2051 e 4931.

- Em 300 sementes, houve 281 combinações diferentes de 12 margens. Todas as 24 posições possíveis apareceram. Cada novo jogo mantém três campos fixos e sorteia nove. Os testes verificam a consistência ao recarregar, os limites de cobertura, as posições inativas e a escolha de vigias.
- No primeiro teste de passagem, a navegação em grade desviou cavaleiros em 16 das 48 travessias. Depois de manter o trajeto reto entre pontos de estrada quando o segmento está desobstruído, os 48 testes passaram. Uma patrulha de três arqueiros reagiu à cavalaria leve em cada sentido nas 24 margens. Houve dano em todas as travessias. Também foram testados visibilidade no limite de 13 m, trégua, prioridade do herói diante de uma criatura próxima e cancelamento por nova ordem.
- Na interface, três arqueiros e dois lanceiros reagiram ao cavaleiro sem sinal. O modo manual, a descoberta por vigia e a exposição individual também passaram. Chromium com WebGL por software, teclado e mouse em 1152 × 648 e toque emulado em 844 × 390. Sem medição de desempenho em celular físico.
- Em 324 partidas automáticas do motor de regras houve ordens em 190 partidas e interceptações em 131. Nenhuma colisão amostrada, falha de rota, marcha travada ou estoque inválido. O Falcão venceu 63 das primeiras 162 e 39 das 162 seguintes. No total, Aurora venceu 121, Areia 101 e Falcão 102. A variação entre séries não permite concluir que algum reino tenha vantagem permanente.

## Heróis e Arsenal Real • 14/12/2026

Resultados em `verificacao/herois`. A suíte `npm test` inclui `test/heroes.js`. Com o Vite em 5173, use `python test/heroUI.py` para reproduzir as cenas e `python tools/heroesGuide.py` para gerar o guia. Para as partidas completas, execute `node test/matches.js 81 verificacao/herois/serie1.json 8701` e `node test/matches.js 81 verificacao/herois/serie2.json 13901`.

| Reino | Vitórias | Habilidades direcionais | Supremas | Grau 3 alcançado | Partidas com peças equipadas ao final |
| --- | ---: | ---: | ---: | ---: | ---: |
| Aurora | 54 | 351 | 96 | 36 | 29 |
| Areia | 57 | 520 | 134 | 54 | 42 |
| Falcão | 51 | 583 | 103 | 41 | 30 |

As 162 partidas executaram o motor de regras contra IA nos três níveis de dificuldade. Houve 71.684.348 amostras de movimento. Nenhuma acusou colisão. Não houve falha de rota, marcha travada ou estoque inválido. Os totais de lançamento incluem habilidades desviadas e interrompidas. O resultado não mede equilíbrio entre jogadores humanos.

- Os testes de regras cobrem direção, recarga, alvo fora de alcance, trégua, desvio antes do impacto, morte durante a preparação, bloqueio por árvore, salvamento durante a suprema e progressão até o grau 3.
- Foram testados os seis efeitos, limite de quatro espaços, repetição de itens, ouro insuficiente, revenda e manutenção das peças ao recrutar o herói novamente. A compra de anel por 90 e sua revenda por 63 têm verificação própria.
- No Chromium com WebGL por software foram utilizados teclado, ponteiro e toque emulado. As capturas de 1152 × 648 e 844 × 390 usam situações montadas na versão de desenvolvimento, com posição, XP, tempo e ouro definidos para o teste. Não foi medido o desempenho num celular físico.

## Edição Maestria
- `npm test` inclui o teste de especializações, combinações, dano efetivo, recargas, venda, retorno e migração do estado.
- `node test/matches.js 81 verificacao/maestria/serie1.json 8701` e a segunda série com arquivo serie2.json e semente 13901. Ao todo 162 partidas, sem colisão detectada na malha, caminho inválido, unidade travada ou estoque negativo. Aurora venceu 57, Areia 53 e Falcão 52. O plano econômico venceu 97, Centro 29 e Ofensiva 36. São resultados da IA. O equilíbrio das estratégias continua pendente.
- `python test/masteryUI.py` com o servidor de desenvolvimento em localhost na porta 5173. Chromium com simulação de toque, telas de 1152 × 648 e 844 × 390. As imagens em verificacao/maestria usam cenas controladas. `python tools/maestria.py` monta o guia.
- `npm run offline` produz Tres-Coroas.html. O teste `python test/masteryOffline.py` entrega apenas esse HTML, bloqueia as demais requisições HTTP e desliga a rede da página para a partida e o Arsenal. Os testes Python de interface requerem Playwright e Chromium em /usr/bin/chromium.
