# As 10 melhorias — lista de entregas

Atualizada ao fim de cada etapa. Os valores de equilíbrio estão em
`src/config/melhorias.js`. Estados: **implementado** (código pronto),
**verificado** (testes executados e aprovados), **pendente**.

| # | Melhoria | Estado | Testes |
|---|----------|--------|--------|
| — | Técnicas novas: Dragão d'água, Mão do deserto e Investida relâmpago (substituem Salto, Escudo de areia e Flecha venenosa) | implementado · verificado | `test/selos.js`, `test/impulso.js`, `test/vinculo.js`, `test/selosFX.py`, `test/selosUI.py`, `test/tecnicasNovas.py` (capturas em `verificacao/tecnicas`) |
| 1 | Marchas militares do rei | implementado · verificado | `test/melhorias.js`, `test/coroa.js`, `test/bateria.js` |
| 2 | Escolta tática e formações | implementado · verificado | `test/escolta.js`, `test/escoltaUI.py` (capturas em `verificacao/escolta`) |
| 3 | IA dos heróis adversários | implementado · verificado | `test/rivais.js`, `test/rivaisFX.py` (capturas em `verificacao/rivais`) |
| 4 | Especializações no nível 7 | implementado · verificado | `test/especializacoes.js`, `test/especializacoesUI.py` (capturas em `verificacao/especializacoes`) |
| 5 | Visão e reconhecimento (batedor e torres de observação removidos no redesenho; fica a memória de 12 s) | implementado · verificado | `test/visao.js` |
| 6 | Recompensa pela cabeça do herói | implementado · verificado | `test/recompensa.js`, `test/recompensaUI.py` (capturas em `verificacao/recompensa`) |
| 7 | Varkor e a disputa pelo Coração | implementado · verificado | `test/varkor.js`, `test/crown.js`, `test/varkorUI.py` (capturas em `verificacao/varkor7`) |
| 8 | Retorno voluntário à base | implementado · verificado | `test/retorno.js`, `test/retornoUI.py` (capturas em `verificacao/retorno`) |
| 9 | Renascimento por nível | implementado · verificado | `test/renascimento.js`, `test/renascimentoUI.py` (capturas em `verificacao/renascimento`) |
| 10 | Carreira permanente e conquistas | implementado · verificado | `test/carreira.js`, `test/carreiraUI.py` (capturas em `verificacao/carreira`) |
| R | Redesenho do Modo Herói: sem Fortaleza, batedor e torres de observação; criaturas e zonas ricas; torres de defesa; progressão por ouro e Glória; conselhos do rei | implementado · verificado | `test/criaturas.js`, `test/torres.js`, `test/torresUI.py`, `test/progressao.js`, `test/conselhos.js`, `test/conquest.js`, `test/visao.js` (capturas em `verificacao/torres`) |

## 1. Marchas do rei

- Estrada, objetivo e tropas reais; guarnição mínima mantida; o socorro de
  emergência é separado das ofensivas; um soldado nunca está em duas funções.
- Preparação (20 s), partida, cancelamento e desvio para a praça quando há
  invasão. Bandeira no minimapa com destino, número e contagem; aviso curto
  "Norte • 8 soldados • 20 s". Tocar a bandeira acompanha a coluna; o
  analógico cancela o acompanhamento.
- A ficha da escolta mostra a reserva real e o efeito do pedido.

## 2. Escolta tática

- Toque curto em **Escolta** continua abrindo a ficha (até seis por tipo).
- **Segurar** abre o menu radial (semicírculo acima do botão); arrastar até a
  ordem e soltar confirma; voltar ao centro cancela. Mouse: mesmo gesto.
  Teclado: Z Proteger · X Focar · C Emboscar · V Recuar · B Manter.
- **Proteger**: formação em volta do herói, intercepta quem chega a 10 m dele
  e não persegue além de 14 m.
- **Focar**: um alvo visível (marcado pelo herói ou o mais próximo à frente):
  unidade, criatura anunciada ou edifício. Alvo abatido ou perdido na névoa →
  volta a Proteger com aviso curto.
- **Emboscar**: entra no capim mais próximo (até 34 m) sem rival visível
  perto; dispara sozinha quando um rival entra a 13 m. Escolher Emboscar de
  novo dispara na hora; escolher outra ordem desfaz.
- **Recuar**: rompe o contato e anda até o edifício aliado mais próximo sem
  rival visível a 18 m; ao chegar vira Manter.
- **Manter posição**: segura uma área de 9 m; quem se afasta é chamado de volta.
- Formação: infantaria à frente, arqueiros atrás, cavalaria nos flancos. Se
  alguma posição cair em parede, água ou atrás de obstáculo (ponte, mata,
  desfiladeiro), a escolta anda em coluna. O rumo gira no máximo 0,6 rad por
  tique em curvas fechadas.
- Herói escondido no capim: a escolta entra no mesmo capim e fica quieta (só
  reage se atingida), sem denunciar a posição.
- Morte do líder: as reservas são liberadas e o último pedido fica guardado.
- Dispensa parcial pela ficha (−); recrutas entram nas vagas abertas.
- A ordem ativa aparece no botão (ícone e nome).

## 3. Heróis rivais

- Regras separadas da origem do comando: `heroRules(f)` (técnicas, alcance,
  recarga, progressão, talentos, itens e ouro pessoal) vale para os três
  reinos na partida do Modo Herói; `heroMode` continua indicando só o
  controle humano. A economia, as construções e o exército dos rivais seguem
  com a IA do reino.
- Os rivais usam o kit atual (Dragão/Duplo, Mão/Sepulcro, Investida/
  Tormenta); os poderes antigos são recusados para todos; a suprema só a
  partir do nível 5. Gastam pontos de técnica, escolhem talentos (a
  especialização do nível 7 espera o fim do combate) e compram itens com o
  ouro pessoal perto do próprio Salão.
- Percepção só com a visão do próprio reino, com atraso humano: 1,25 s
  (fácil), 0,75 s (normal) e 0,5 s (difícil), variando ±20% por semente.
- Avaliam vida, aliados, recargas, visão, ameaça à praça e objetivo; recuam
  com pouca vida, reagrupam com o exército, defendem a praça, esquivam de
  áreas anunciadas (mesma recarga de 5 s do jogador) e trocam de objetivo.
- Personalidades: **Aurel** flanqueia e invade, usa o Duplo para fugir;
  **Nadir** segura o território entre a praça e o exército, puxa o herói ou
  o arqueiro com a Mão e lança o Sepulcro onde o grupo vai estar; **Elara**
  caça criaturas e heróis, mantém distância de arco, troca para a espada de
  perto e usa a Investida para atravessar filas ou fugir.
- Herói rival caído (anunciado a todos): os outros pressionam aquele reino.
- Regra comum nova: cura rápida (12 PV/s) perto do próprio Salão após 4 s
  sem dano, para o jogador e para os rivais.

## 4. Especializações no nível 7

- Uma escolha exclusiva entre três, guardada no herói (`f.perks[1]`). Os
  talentos dos níveis 3 e 12 continuam. Os talentos antigos do nível 7
  (Paladino, Conquistador, Duelista, Miragem, Atiradora, Caçadora) saíram;
  efeitos úteis foram absorvidos sem duplicar (a cura do Duplo foi para o
  Mestre dos Clones e o bônus contra criaturas, para a Caçadora Venenosa).
- Ficha do herói: três cartões pequenos com ícone, vantagem (+) e perda (−).
  **Depois** fecha sem escolher; o aviso "Nível 7 · Especialização" e o
  botão do retrato lembram a escolha pendente. A escolha vale até o fim da
  partida, sobrevive à morte e ao save. Saves antigos voltam a ter a
  escolha livre (os talentos antigos tinham outro sentido).
- Mesmo número de botões. Valores em `ESPECIALIZACAO`.

| Herói | Especialização | Vantagem | Perda | Contra-jogo |
|-------|----------------|----------|-------|-------------|
| Aurel | Assassino das Marés | Dragão recarrega 30% mais rápido (6,5 s); +40% no alvo sem aliados a 5 m | Sem respingo nem empurrão | Andar em grupo |
| Aurel | Mestre dos Clones | Duplo +3 s, +25% de dano, cura 20 PV ao surgir | Dragão recarrega 20% mais devagar | Afastar-se de Aurel (o Duplo só luta a 16 m dele) |
| Aurel | Guardião das Águas | Aliados a 10 m recebem −12% de dano | −15% nos ataques básicos | Separar Aurel do exército |
| Nadir | Imperador do Deserto | Sepulcro +1,5 m de raio e +0,3 s de prisão | Mão recarrega +3 s | Espalhar-se durante o aviso de 1 s |
| Nadir | Muralha de Areia | Mão que agarra dá barreira: 45 PV em Nadir, 25 PV em até 6 soldados da escolta a 8 m, por 4 s | −10% nos ataques básicos | Rolar na Mão (sem agarrão, sem barreira) |
| Nadir | Carrasco das Dunas | +30% contra imobilizados; Mão prende +0,4 s | Sepulcro sem esmagamento | Rolar ao ser preso / não ficar parado |
| Elara | Senhora da Tempestade | Raio e Investida saltam para até 3 inimigos a 7 m (45%) | Investida sem choque | Manter distância entre as tropas |
| Elara | Caçadora Venenosa | Flechas envenenam (5/s por 4 s, renova sem acumular); ao morrer o envenenado, o veneno salta até 2 vezes, sem voltar a quem já teve; dobro em criaturas | Arco com 12 m (era 14 m) | Espaçar a tropa a mais de 5 m |
| Elara | Espadachim Elétrica | 4 espadadas carregam a lâmina; a 5ª descarrega 40 em 4 m e atordoa 0,4 s | −20% nas flechas | Fugir quando a lâmina brilha (carga cheia) |

- IA rival: escolhe pela personalidade em metade das partidas e sorteia pela
  semente na outra metade; adia a escolha durante combate.
- Efeitos: raio secundário azul entre alvos, gota verde que salta, faíscas
  na lâmina por carga (brilho forte na carga cheia) e descarga em área;
  barreira de areia aparece também nos soldados.

## 5. Visão e reconhecimento

- **Névoa em três estados**: desconhecido (preto), explorado (escurecido,
  guardado no save) e visível. A última posição de um rival visto fica no
  minimapa por 12 s (`RECONHECIMENTO.memoria`) e some antes se o ponto
  voltar à visão vazio.
- **Batedor** (toque longo de 0,5 s no minimapa ou clique direito): menu
  com custo (12 alimento, 8 ouro), duração (45 s) e recarga (60 s); um ativo
  por reino. O cavaleiro sai do portão do Salão e **anda** até o ponto (sem
  teleporte), observa até o fim do tempo e volta; ao chegar deixa o campo
  sem baixa. Pode ser abatido; o custo não volta e a recarga continua. Não
  entra em exército, marcha, escolta nem conta como morador. Revela
  escondidos no capim **só no raio de 30 m** e só enquanto vive. O toque
  curto continua movendo; arrastar o dedo cancela o toque longo; "Mover
  aqui" no menu dá a ordem normal.
- **Torres de observação** neutras em (−45, 36), (45, 36) e (−18, −57), em
  chão livre longe das arenas de Varkor e dos acampamentos. Quem fica
  sozinho a 7 m por 6 s toma a torre (anel no chão e no minimapa mostra o
  progresso; dois reinos juntos congelam a disputa). A torre dá 40 m de
  visão comum e **não revela o capim**. Aviso curto de captura e de perda.
  Fora da visão, o minimapa e a bandeira mostram o último dono visto.
- IA: os heróis rivais ocupam torres próximas em parte do tempo; a IA não
  usa o batedor.
- Contra-jogo: matar o batedor; espalhar a emboscada fora dos 30 m dele;
  disputar a torre com qualquer soldado.

## 6. Recompensa pela cabeça

- Só abates de **heróis** contam para a sequência (trabalhadores, soldados,
  Duplo e criaturas não). Abater o mesmo herói de novo em menos de 90 s não
  conta (sem fazenda de mortes). A morte zera a sequência.
- Faixas: 3 → 50, 5 → 100, 7 → 150 de ouro pessoal; paga só a mais alta.
- Na queda, a cabeça é paga **uma vez** (marca no corpo): 60% ao reino do
  último golpe (a escolta conta) e 40% pela parte do dano dos últimos 12 s;
  a soma é exata. Morte fora de golpe (fogo de Varkor, torre): paga quem
  mais causou dano; sem dano recente, ninguém recebe. Mortes simultâneas
  pagam cada cabeça separadamente.
- Interface discreta: o valor da própria cabeça aparece num selo no retrato;
  o dos rivais, numa moeda pequena ao lado da barra. Aviso curto quando uma
  cabeça passa a valer mais ("Cabeça a prêmio · 100") e ao receber
  ("Recompensa · +60").
- A IA não persegue cabeças (nenhuma regra de perseguição foi criada).
- Medição: em 3 partidas de IA (900 s cada) houve 2 quedas de herói e
  nenhuma sequência chegou a 3; a recompensa aparece sobretudo nas lutas do
  jogador.

## 7. Varkor e o Coração

Mantidos: modelo 3D, 840 PV, aviso de 35 s, as três caldeiras, a bolsa de
150 moedas do reino e o bônus de 90 s com +60% de cerco (valores em
`VARKOR`, `src/config/melhorias.js`).

- **Créditos**: 80% da bolsa pelo dano causado e 20% para o último golpe;
  a soma é exata. A **queda** é creditada uma vez por despertar
  (`e.slain`, `varkorKills` do reino), separada da **captura** do Coração.
- **Coração**: anel de 8 m; 6 s sem rivais dentro. Dois reinos no anel
  zeram a contagem; o rótulo mostra "DISPUTA · A × B" e as gemas alternam
  as cores. O progresso aparece no anel, no rótulo e no minimapa.
- **Bônus**: 90 s, +60% contra edifícios, **não soma** com a Fortaleza
  (vale o maior). O dono recebe "Coração de Varkor · +60% cerco por 90 s".
- **Rivais**: aviso curto do rei ao jogador quando outro reino começa a
  tomar o Coração ("Coração em risco · entre no anel" se o herói está a
  24 m; senão "conteste ou pressione o Salão"), no máximo a cada 15 s. Na
  captura por outro reino: "X tomou o Coração · recue ou pressione o
  Salão". A IA com tropas a até 24 m entra no anel para contestar. As
  demais saídas (visão por torre/batedor, emboscada, recuo, pressão num
  Salão distante) continuam livres.
- **Sinais e esquiva**: o sopro marca o chão 2 s antes; a **mordida** agora
  marca o chão sob a presa e fecha em 0,75 s (rolar no fechamento ou sair
  de 7,5 m evita); a fúria (40%) ruge e muda o rótulo para "FÚRIA".
- **Segundo despertar**: Varkor volta 7 min após a captura, sempre em
  **outra caldeira** (anúncio "Varkor retorna · Caldeira X · asas"). As asas
  varrem 9 m (26 de dano) depois de um anel dourado de 1,25 s ("ASAS!");
  as escamas reduzem o dano recebido a 85%, mas depois da varredura ele
  fica **exposto** 2,5 s (+25%, rótulo "EXPOSTO"). A esquiva da IA e o
  botão "Esquivar" do rei tratam as asas como o sopro.
- **Arena**: o centro continua alcançável em linha reta por todos os lados;
  o rótulo do Coração não cobre mais o minimapa.
- **Testes** (`test/varkor.js`): créditos 80/20, queda única, anel de 8 m,
  contestação, bônus/expiração/Fortaleza, aviso do rei, IA contestando,
  janela da mordida, segundo despertar (3 regiões, asas, escamas,
  abertura), três disputas com save/reload sem pagamento duplicado, e 3
  partidas completas de IA (até 3 despertares por partida, quedas ≤
  despertares, capturas ≤ quedas). Capturas renderizadas em toque (844 ×
  390) e desktop (1280 × 720), um reino por passada.

## 8. Retorno voluntário

- Botão **Retornar** (ícone do Salão) ao lado de Parar; tecla **T** no
  desktop. O herói canaliza **6 s parado** (`RETORNO.canal`): o contorno do
  botão enche como um relógio e mostra os segundos; um anel de luz enche no
  chão sob o herói (desenhado só para o dono, para não revelar herói
  escondido no capim).
- Usa o relógio da simulação: a pausa congela o canal e o save guarda o
  progresso. Uma segunda ativação durante o canal cancela (não há canais
  sobrepostos).
- Interrompem: dano (inclusive no último passo), movimento, ataque,
  técnica, esquiva, atordoamento, morte, tocar de novo, Parar e a queda do
  Salão durante o canal. Aviso curto "Retorno interrompido · motivo".
- Chegada num ponto livre a 2–9 m da porta do Salão vivo, sem sobrepor
  ninguém. Na praça, sem dano por 4 s, cura 12 PV/s (já existente).
- A escolta **não** é teleportada: reorganiza-se e volta andando
  (velocidade de reagrupamento). Nenhuma unidade é criada.
- Indisponível fora do Modo Herói, atordoado, já na praça ou sem Salão.

## 9. Renascimento por nível

- Tempo de volta pelo nível do herói no momento da queda (`RENASCIMENTO`):
  1–3 → 15 s, 4–6 → 20 s, 7–9 → 25 s, 10–12 → 35 s, 13–15 → 45 s.
  Substitui os 45 s fixos (morte em combate e entrada no Modo Herói sem
  herói). A IA segue a mesma regra; no modo clássico, o mesmo tempo vale
  para recrutar de novo no Quartel.
- Na queda, as reservas de escolta são liberadas e o último pedido fica
  guardado. Na espera, um painel discreto mostra "Renasce em N s" com
  barra, ◀ ▶ para observar os aliados (a névoa continua a do reino) e o
  botão **Escolta ×N**: um toque marca o pedido para ser repetido ao
  renascer, conforme as tropas livres (nada é reservado antes). O retrato
  mostra os segundos restantes.
- Na volta: XP, itens, especialização e ouro pessoal mantidos; PV cheios;
  câmera e controles restaurados no herói.
- Cancelado se o reino cai durante a espera; com a partida encerrada o
  herói não volta. Save/reload na espera mantém o tempo; saves antigos
  mantêm os 45 s já gravados.

## 10. Carreira permanente

- Perfil local versionado (`tres-coroas-carreira`, `CARREIRA.versao`),
  separado do save da partida. Acesso pela tela inicial ("Carreira ·
  título") e pelo menu; resumo da carreira no fim de cada partida
  ("+N pontos", novo título, conquistas ganhas).
- Títulos por pontos: Escudeiro 0, Cavaleiro 300, Capitão 900, General
  2000, Marechal 3800, Senhor da Guerra 6500, Lenda Imperial 10500. Pontos
  por abates, heróis derrubados, apoio, edifícios, relíquias, Varkor,
  Coração, defesa (a cada 5 baixas junto ao Salão), resultado e minutos em
  campo (até 30) — valores em `CARREIRA.pontos`.
- Seis conquistas com contadores reais da partida, ilustração própria e
  moldura de retrato equipável (só visual): Matador de Dragões (10 golpes
  finais em Varkor), Ladrão de Coroas (5 Corações roubados), Senhor das
  Sombras (20 emboscadas: começa no disparo e conta na primeira baixa
  inimiga em até 12 s; depois disso fecha sem contar), Protetor do Reino
  (40 baixas inimigas a até 30 m do Salão), Invencível (3 vitórias no Modo
  Herói sem queda do herói) e Conquistador (50 edifícios derrubados).
- Nenhum valor de combate: a simulação não lê a carreira (teste confere
  os imports). Cada partida tem um id gravado no save; o perfil guarda os
  ids já registrados, então recarregar um save terminado não conta de novo.
- Robustez: perfil antigo ou incompleto recebe valores padrão; números
  inválidos viram 0; moldura não desbloqueada é descartada; JSON quebrado é
  guardado em `tres-coroas-carreira.corrompido` antes de recomeçar; sem
  armazenamento (modo privado/offline) o jogo segue sem erro.
- Testes: os de Node usam armazenamento falso; o teste renderizado grava
  um perfil "real" antes, confere que nada se perde, equipa a moldura,
  vence uma partida com a rede desligada, fecha/reabre e recarrega o save
  sem contar a partida duas vezes.

## Validação final (15/12/2026)

### Correções feitas durante a validação

- **Queda da IA rival** (`src/rivalHero.js`): quando os dois outros Salões
  caíam no mesmo tique, antes de a vitória ser registrada, o herói rival de
  Aurora lia um rival inexistente e o jogo parava com erro. A primeira
  bateria nova registrou 7 erros em 648 partidas, todos neste ponto. Teste
  de regressão em `test/rivais.js` (falha sem a correção, passa com ela).
- **Marchas do rei desviadas por um batedor** (`src/march.js`,
  `MARCHA.desvio = 3`): qualquer rival visto perto da praça fazia a marcha
  voltar. A IA rival manda soldados isolados com frequência, então nenhuma
  marcha chegava ao Salão inimigo e as partidas paravam até o limite de
  60 min (77/648). Agora só três rivais vistos na praça, ou o herói rival,
  desviam uma marcha em curso. Os soldados isolados ficam com a guarnição e
  as torres. Teste em `test/melhorias.js`: 1 intruso não desvia, 3 desviam.
- Testado e **descartado**: obrigar a IA rival a reunir 6 soldados antes de
  atacar. Uma variável, 216 partidas: quase nenhum efeito (vitórias do
  jogador passivo 42 → 38/72; Caça inicial 65 → 63; Defender 55 → 55). O
  código foi revertido e os dados ficaram em
  `verificacao/bateria/ablacao/reunir-rivais.json`.

### Bateria base 1.10.1 × nova (mesmo roteiro, mesma semente)

`node test/bateria.js [--src base/src] --plans … --out … --csv …`
(24 sementes × 3 reinos × 9 planos = 648 partidas) e `--novel --seeds 6`
(162 cenários inéditos). Limite de 3600 s. Base e nova rodaram com o mesmo
`test/bateria.js`; a base usa `--src` apontando para a pasta da 1.10.1.
Os arquivos completos estão em `verificacao/bateria/` (`base/`, `nova/`,
`comparativo.csv`, `comparativo.json`, `resumo.txt`).

| Plano (n = 72 cada) | Vitórias base → nova | Tempo limite | Erros | Duração mediana (s) | Mortes do herói (mediana) |
|---|---|---|---|---|---|
| Caça seguida de Varkor | 58 → 59 | 0 → 2 | 0 → 0 | 470 → 640 | 2 → 3 |
| Priorizar Varkor | 49 → 64 | 0 → 1 | 0 → 0 | 647 → 1012 | 1 → 2 |
| Caça inicial | 44 → 65 | 0 → 2 | 0 → 0 | 520 → 645 | 0 → 1 |
| Escolta de seis | 36 → 55 | 0 → 0 | 0 → 0 | 441 → 583 | 1 → 1 |
| Fortaleza | 22 → 56 | 0 → 3 | 0 → 0 | 1405 → 1836 | 1 → 1 |
| Defender e avançar | 45 → 55 | 0 → 1 | 0 → 0 | 589 → 694 | 1 → 2 |
| Sem escolta | 38 → 69 | 0 → 3 | 0 → 0 | 597 → 1174 | 2 → 5,5 |
| Invasão imediata | 44 → 55 | 0 → 0 | 0 → 0 | 421 → 567 | 2 → 4 |
| Sem comandos | 1 → 42 | 0 → 14 | 0 → 0 | 724 → 2274 | 0 → 0 |
| **Total (648)** | **337 → 520** | **0 → 26** | **0 → 0** | 564 → 865 | 1 → 2 |
| Inéditos (162) | 88 → 119 | 0 → 6 | 0 → 0 | 544 → 978 | 1 → 2 |

- Os 26 + 6 casos de tempo limite terminaram com **dois** reinos de pé.
  Nenhum terminou com os três reinos de pé. A coluna de vida dos Salões
  desta rodada foi removida porque estava errada (o roteiro dividia a vida
  pela própria vida). O roteiro já está corrigido para as próximas rodadas.
- Nível 10 alcançado: 510 → 621/648. Primeira compra (mediana): 190 → 199 s.
- Recompensa pela cabeça paga em 30/648 partidas (1848 de ouro no total).
  Na base não existe; o campo vale 0.
- Coração com o jogador (ao menos uma captura): 181 → 144/648. A base só
  guarda o fim do último bônus, então ali o campo significa "ao menos uma
  captura". A nova conta cada captura. As duas colunas são comparáveis
  nesse sentido.
- Por dificuldade, vitórias do jogador: fácil 104 → 177, normal 109 → 175,
  difícil 124 → 168 (n = 216 cada).

### Atribuição: ablação sem marchas do rei

`MARCHA.inicio = 1e9` numa cópia isolada do código (planos 2, 5 e 8,
216 partidas, em `verificacao/bateria/ablacao/sem-marchas.json`):

| Plano | Base | Nova sem marchas | Nova |
|---|---|---|---|
| Caça inicial | 44 | 58 | 65 |
| Defender e avançar | 45 | 53 | 55 |
| Sem comandos | 1 (0 limite) | 2 (47 limite) | 42 (14 limite) |

As marchas do rei explicam quase todas as vitórias do jogador passivo. Sem
elas, o jogador passivo também já não perde: no Modo Herói o exército fica
em casa como guarnição, e a IA rival perde os soldados um a um na praça do
jogador. Numa partida analisada, Falcão recrutou 76 soldados e perdeu 68 na
praça rival.

### Desempenho (exército grande + Varkor)

Ambiente: contêiner de nuvem Linux, 4 núcleos Xeon 2,3 GHz, Chromium 158
headless, WebGL2 por SwiftShader (renderização por software, **sem GPU**).
Cena: Varkor desperto, 159 unidades em combate real, 60 quadros. Detalhes e
roteiro em `verificacao/desempenho/`.

| Versão | Chamadas de desenho (844×390) | Quadro mediano 844×390 | Quadro mediano 1280×720 | Simulação por passo |
|---|---|---|---|---|
| Base 1.10.1 | 762 | 1033 ms | 1351 ms | 2,5 ms |
| Antes das 10 (com a direção visual) | 838 | 1048 ms | 1468 ms | 2,3 ms |
| Nova | 948 | 1173 ms | 1685 ms | 2,5 ms |

Repetição curta (30 quadros, 844×390): antes das 10 → nova, 240 → 263
chamadas com 39 unidades e 1074 → 1132 com 159 unidades. O custo extra é
pequeno por unidade (cerca de 0,3 chamada) mais cerca de 23 fixas. Os tempos
em SwiftShader medem a CPU rasterizando e variam ±10% entre execuções. Eles
não preveem o desempenho de um celular com GPU.

### Testes finais

- `npm test`: EXIT 0 (cadeia completa, 30 arquivos).
- `npm run build` e `npm run offline`: EXIT 0 (`Tres-Coroas.html`, 99 MB).
- `python test/melhoriasOffline.py`: o arquivo único foi carregado com a
  rede desligada e o servidor parado. Carreira com 6 conquistas, Modo Herói
  com Areia, Retornar recusado na praça ("Já na praça") e salvamento local.
  Sem pedidos de rede e sem erros. Capturas em `verificacao/offline/`.
- Telas por reino, toque e desktop: os testes renderizados de cada melhoria
  (itens 2 a 10) rodaram nos três reinos durante as etapas.

### Pendências e o que pode melhorar

1. **Equilíbrio, pendente de decisão.** A versão nova ficou bem mais fácil
   para o jogador (52% → 80% de vitórias no roteiro), e a dificuldade quase
   não separa os resultados. O jogador passivo vence 42/72, porque o rei
   conquista sozinho. Opções, cada uma para testar isoladamente:
   (a) marcha máxima menor ou mais lenta no fácil/normal;
   (b) IA rival com ataques maiores, usando os recursos parados (ela chega a
   ter mais de 2000 de ouro sem recrutar, presa à reserva de civis);
   (c) guarnição do Modo Herói menor quando o herói está longe.
   Nenhuma foi aplicada sem pedido.
2. Partidas mais longas (mediana 564 → 865 s), com 26/648 no limite. Todas
   terminaram com dois reinos de pé (o duelo final empaca). Em 28 dos 32
   casos (648 + 162), o reino que caiu foi Aurora. Numa partida analisada
   (semente 31119), o rival ficou com 3 a 5 soldados, porque perdia cada
   reforço na praça do jogador.
3. Cerca de 110 chamadas de desenho a mais na cena cheia; vale juntar
   efeitos por unidade (anéis e marcas) num desenho instanciado.
4. Falta medir em celular Android físico e com jogadores humanos.

## Redesenho do Modo Herói (dezembro de 2026)

Pedido: o jogador faz parte de um reino, mas controla o herói, que anda livre
pelo mapa; o objetivo é derrubar os Salões Reais rivais. Valores em
`src/config/melhorias.js` (`CRIATURAS`, `PROGRESSAO`, `TORRES`, `CONSELHOS`).

### Removido
- **Fortaleza Imperial** do centro (captura, visão, renda e bônus de cerco).
- **Batedor** e **torres de observação** neutras. As torres de defesa dos
  reinos ficaram e foram ampliadas (abaixo).
- **Relíquias**. Saves antigos migram: Fortaleza, batedores, torres de
  observação e relíquias somem; Varkor e o resto da partida são mantidos.

### Criaturas e zonas ricas (`CRIATURAS`)
- 3 zonas ricas com Guardião (320 PV): derrubar e ocupar 6 s; o reino recebe
  70, 35 ou 45 recursos por minuto durante 5 min (5 entregas); depois o
  Guardião volta. Reino eliminado perde a zona na hora.
- 7 tocas de lobos: jovem (+12 ouro/+15 XP), cinzento (+24/+25), alfa
  (+40/+45); Guardião paga +45/+50. Só o herói recebe; o tesouro do reino não
  muda. A criatura volta em 90 s. Golpes tardios no mesmo passo não pagam
  de novo.
- A IA dos reinos manda 3 soldados à zona livre mais próxima.

### Torres de defesa (`TORRES`)
- O herói ergue (botão **Torre** / Y) à frente, pagando 75 madeira, 50 ouro
  e 20 ferro do reino; ele e soldados próximos constroem em 18 s. O rei
  ergue até duas torres de campo rumo ao rival e guarnece com arqueiros.
  Até 4 torres por reino.
- Torre pronta: visão de 72 m, tiro próprio de 25 a cada 2 s até 30 m, abriga
  até 4 soldados de infantaria ou arqueiros (sem cavalaria). Abrigados
  sofrem 25% do dano, recuperam 3 PV/s e os arqueiros atiram a 34 m (19 m no
  chão). Escolta abrigada sai do pedido, para o reino não pagar substitutos
  sem você pedir. Torre destruída devolve os abrigados ao chão.
- Visual: torre octogonal de pedra sem telhado, com plataforma de tábuas,
  ameias, seteiras, porta e estandarte do reino; os abrigados ficam de pé no
  alto, à vista da câmera (`verificacao/torres/topo.png`, `tres.png`,
  `retratos.png`).

### Progressão (`PROGRESSAO`)
- XP dá nível e pontos; cada grau de técnica custa 1 ponto + ouro pessoal
  (30/55/85/120). A loja usa o mesmo ouro para equipamento.
- Abates: soldado +16 ouro/+15 XP (ajuda +9), herói rival +50/+30.
- Glória: a cada 6 guerreiros rivais derrubados pelo próprio herói, +3% de
  dano e +10 PV, até 8 níveis (+24%, +80 PV). Heróis rivais da IA seguem as
  mesmas regras e pagam ouro pelos graus.

### Conselhos do rei (`CONSELHOS`, `src/advice.js`)
Uma fala por vez (18 s entre falas, espera própria por assunto; socorro na
praça pode interromper após 5 s). Ícone + até 34 letras na tela; frase
completa no histórico:
recuar ferido · escolta sem recursos (recue enquanto o reino junta mais) ·
Varkor desperto · Salão rival fraco · zona rica livre · ouro e ponto para
técnica · caça no começo · torre na fronteira · loja · aldeia atacada
("Proteja a praça! A aldeia pede socorro.").

### Interface: ajustes do relatório de teste
- **Botões sobrepostos (🔴):** a fileira Escolta · Parar · Torre · Retornar
  agora ocupa só o vão entre o direcional e os botões de combate. Em vão
  estreito mostra só ícones; se ainda faltar espaço, sobe para uma segunda
  linha (o canto inferior fica livre). `test/sobreposicaoUI.py` mede as caixas
  renderizadas: **21/21** combinações (3 heróis × 568×320, 640×360, 667×375,
  740×360, 844×390, 915×412, 1280×720) sem sobreposição, com escolta pedida e
  todos os botões visíveis (`verificacao/sobreposicao/`).
- **Descrições cortadas:** em telas baixas a descrição da técnica era limitada
  a 2 linhas com reticências. Agora aparece inteira (a janela rola).
  `test/cortesUI.py`: 0 textos cortados nas fichas de técnicas e na loja, 3
  heróis × 4 tamanhos (`verificacao/cortes/`).
- **Minimapa e ameaças (`src/miniThreats.js`):** pontos maiores com contorno;
  herói próprio em anel branco; heróis rivais em losango com contorno vermelho;
  rival perto da praça (58 m) ou do herói (26 m) ganha contorno vermelho; a
  praça atacada pulsa em vermelho e a borda do minimapa acende; torres rivais
  mostram o alcance tracejado. Só usa o que o reino enxerga.
  `test/minimapaUI.py` (`verificacao/minimapa/`).
- **Nitidez de heróis e trabalhadores:** a câmera do Modo Herói fica a 40–66 m,
  mas a malha completa (LOD0) só era usada até 38 m — heróis e trabalhadores
  apareciam sempre na versão simplificada (¼ dos triângulos). Agora heróis,
  trabalhadores e escolta mantêm o LOD0 até ~76 m. Filtragem anisotrópica das
  roupas 2× → 8× e resolução 3D até 2× (antes 1,6×) em telas densas; o ajuste
  adaptativo continua baixando até 1× se o aparelho ficar lento
  (`verificacao/redesenho/nitidez-*.png`). Para um salto maior de qualidade,
  prompts de modelos novos em `MESHY-HEROIS.md`.
- **Não validado aqui:** toque curto e longo em celular físico (o ambiente só
  tem navegador emulado); desempenho real com LOD0 mais longe e resolução 2×
  num aparelho intermediário.

### Bateria do redesenho (8 sementes × 3 dificuldades × 9 planos = 216 partidas)
`node test/bateria.js --seeds 8` · **159/216 vitórias, 0 erros**
(fácil 61/72, normal 49/72, difícil 49/72). Mediana por partida: 1 zona, 2
criaturas, Glória 17 abates, 3 torres erguidas (186 partidas com torre).
Dados: `verificacao/redesenho/bateria-216.json`.

| Plano | Vitórias | No limite |
| --- | --- | --- |
| Caça seguida de Varkor | 22/24 | 0 |
| Caça inicial | 20/24 | 0 |
| Defender e avançar | 19/24 | 1 |
| Invasão imediata | 19/24 | 3 |
| Priorizar Varkor | 18/24 | 3 |
| Sem escolta | 18/24 | 2 |
| Escolta de seis | 17/24 | 3 |
| Zonas e torre | 16/24 | 4 |
| Sem comandos (controle) | 10/24 | 4 |
