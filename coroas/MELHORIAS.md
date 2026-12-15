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
| 5 | Visão e reconhecimento | implementado · verificado | `test/visao.js`, `test/visaoUI.py` (capturas em `verificacao/visao`) |
| 6 | Recompensa pela cabeça do herói | implementado · verificado | `test/recompensa.js`, `test/recompensaUI.py` (capturas em `verificacao/recompensa`) |
| 7 | Varkor e a disputa pelo Coração | implementado · verificado | `test/varkor.js`, `test/crown.js`, `test/varkorUI.py` (capturas em `verificacao/varkor7`) |
| 8 | Retorno voluntário à base | implementado · verificado | `test/retorno.js`, `test/retornoUI.py` (capturas em `verificacao/retorno`) |
| 9 | Renascimento por nível | implementado · verificado | `test/renascimento.js`, `test/renascimentoUI.py` (capturas em `verificacao/renascimento`) |
| 10 | Carreira permanente e conquistas | implementado · verificado | `test/carreira.js`, `test/carreiraUI.py` (capturas em `verificacao/carreira`) |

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
