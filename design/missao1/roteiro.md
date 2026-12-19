---
status: draft
date: 2026-12-19
author: writer (Claude), frente Narrativa da Missão 1
approved-by: pendente
canon: Provisório (tudo; vira Estabelecido com a aprovação do usuário)
contrato: design/missao1/BRIEF.md (manda sobre este arquivo)
dados: lamina-godot/data/dialogos/m1.json (17 cenas, 87 falas; as falas abaixo são as mesmas)
---

# Missão 1 — «A Prova da Floresta» (roteiro jogável)

Haruki entra no Exame das Asas só com a espada, sem dom e sem Essência desperta. O tema é o do jogo:
**ele vence por ter aprendido, não por ter nascido com algo**. Cada rival tem um dom de sangue
(`roteiro.md` §2.5) e cai, ou ajuda, diante de algo que Haruki treinou.

**Regras de texto.**
- Até 120 caracteres por fala; a maior tem 93.
- Nenhuma fala durante a luta. Os momentos possíveis são `antes`, `depois`, `rende` (Jun, Reiko e
  Daigo) e `ultima` (última fala de quem pode morrer, dita **antes** da luta ou **depois** da derrota).
- Placeholders com nome: `{posicao}`, `{nome}`, `{cla}`.
- **Vale morte** (BRIEF §2): candidatos, monstros e infiltrados morrem. Jun, Reiko e Daigo se rendem.
  Os outros rivais nomeados podem morrer.
- **Nenhum Shirahane** entre os oponentes.

**«Trecho».** Um encontro no trecho marcoN acontece no caminho *até* o marcoN. O id do trecho é o valor
de `encontraHaruki` em `m1_prova.json`.

---

## 1. Fluxo da missão

| # | Cena (`m1.json`) | Onde | Perigo próximo (BRIEF §4) | Luta | Pode morrer? |
|---|---|---|---|---|---|
| 1 | `m1.abertura` | portão do exame, Tsujimachi | — | — | — |
| 2 | `m1.rival.tetsu` | trecho marco1, diante do torii | fio com sininhos | duelo | sim |
| 3 | `m1.rival.gorou` | trecho marco1, no barranco | pedras rolando | duelo (escudo) | sim |
| 4 | `m1.marco1` | marco1 | — | — | — |
| 5 | `m1.rival.mizuchi` | trecho marco2, no rio com troncos | margem leste: lobos | não (foge) | — |
| 6 | `m1.rival.sango` | trecho marco2, no rio | troncos à deriva | emboscada | sim |
| 7 | `m1.rival.daigo` | trecho marco2, na paliçada caída | fosso com estacas | duelo | **rende** |
| 8 | `m1.marco2` | marco2 | — | — | — |
| 9 | `m1.rival.hotaru` | trecho marco3, no capim seco | capim em chamas, víbora | duelo | sim |
| 10 | `m1.rival.ren` | trecho marco3, no vale baixo | névoa venenosa | duelo | sim |
| 11 | `m1.rival.akane` | trecho marco3, na névoa | rede, tora balançando | emboscada (duelo se achada) | sim |
| 12 | `m1.rival.jun` | marco3 | infiltrados; urso por perto | ao lado de Jun | **rende** (se atacado) |
| 13 | `m1.marco3` | marco3 | — | — | — |
| 14 | `m1.rival.reiko` | trecho sino, na escadaria | vespeiro nos cedros baixos | duelo se Haruki passar à frente | **rende** |
| 15 | `m1.mizuchi.revela` | Sino do Topo | — | — | — |
| 16 | `m1.fim` | sino e pé da escadaria | — | — | — |
| — | `m1.falha` | último marco aceso | — | — | — |

Os perigos são do desenho (`missao.md`). A coluna só diz ao lado de qual cena eles ficam bem.

---

## 2. Abertura (`m1.abertura`, cerca de 60 s, pulável)

*Portão Norte de Tsujimachi, manhã de névoa. Dezenas de candidatos de vários clãs em fila. Rokan põe a mão no ombro de Haruki.*

- **EXAMINADORA:** Nome e clã.
- **ROKAN:** Haruki. Clã Shirahane.
- **TETSU** *(risos na fila)*: Shirahane? Esse é o Pena Parada. O garoto do portão aberto.
- **TETSU:** Cuidado, examinadora. Ele abre o portão para qualquer um.
- **ROKAN** *(baixo)*: Deixe que falem. A floresta não ouve ninguém.
- **EXAMINADORA:** Mizuchi, clã Hasunuma. O lótus do seu peito ainda está com a tinta molhada. *(pista 1)*
- **MIZUCHI:** Choveu no caminho, senhora.
- **EXAMINADORA** *(num caixote)*: Três marcos, em ordem. Toquem a lanterna de cada um. Depois, o morro e o Sino do Topo.
- **EXAMINADORA:** Seis vagas. Os seis primeiros a tocar o sino passam. Os outros voltam para casa, se voltarem.
- **EXAMINADORA:** Ninguém aqui protege ninguém. A floresta não pergunta de quem você é filho.
- **CANDIDATO** *(um Somaya, ao vizinho)*: Dizem que tem urso perto do terceiro marco. E vespeiro nos cedros baixos.
- **CANDIDATA** *(uma Iwafune)*: Olhe onde pisa. Candidato também cava fosso e arma corda.
- **ROKAN:** Na névoa do vale baixo, não respire fundo. E fuja do capim seco: os Hibana gostam de fogo.
- **ROKAN:** Você não tem dom. Tem o que aprendeu. Use tudo.
- **EXAMINADORA:** Abram os portões. *(controle; o HUD mostra as 6 penas)*

Três avisos de perigo: urso e vespeiro, armadilhas, névoa e fogo. A regra da morte está na fala 10.

---

## 3. Encontros com os rivais

### 3.1 Tetsu Kanaya: trecho marco1, duelo, pode morrer
- **TETSU** *(lança atravessada no torii)*: Pena Parada! Este marco é meu até eu dizer. Volte para o seu portão.
- **HARUKI:** Saia da frente.
- **TETSU:** Um Kanaya ouve o trovão antes de ele cair. E eu já ouço você perder.
- *(duelo)*
- **TETSU** *(caído; é a última fala se ele morrer)*: Isso não vale. Você nem tem dom.
- **HARUKI:** Não tenho. Eu treinei.

### 3.2 Gorou Iwafune: trecho marco1, no barranco, duelo, pode morrer
- **GOROU** *(escudo fincado no alto do muro baixo; pedras rolam atrás dele)*: Quem finca, fica. Eu fico aqui. Você volta pelo barranco.
- **GOROU** *(última fala, antes da luta)*: Meu pai caiu de pé no convés. Eu também caio de pé.
- *(duelo; para quebrar o escudo, chute ou golpe pesado)*
- **GOROU** *(se viver)*: Escudo rachado... Você bate onde dói, Shirahane.

### 3.3 Mizuchi: trecho marco2, no rio com troncos, sem duelo
- **MIZUCHI:** Shirahane! Pela margem leste é mais curto. Eu vi o caminho.
- **HARUKI:** Você é Hasunuma. Não vai pela água?
- **MIZUCHI:** Hoje não. A água está fria demais. *(pista 4: ele pula os troncos sem molhar o pé)*
- *Se Haruki atacar:* **MIZUCHI:** Calma. Ninguém aqui quer briga. *(fumaça cinza; ele some)*
- *Armadilha:* a margem leste leva aos lobos.

### 3.4 Sango Hasunuma: trecho marco2, no rio, emboscada, pode morrer
- **SANGO** *(sobe da água atrás de Haruki)*: A água esconde quem a respeita. Você entrou nela como quem chuta uma porta.
- **SANGO** *(se Haruki já encontrou Mizuchi)*: E aquele do lótus pintado? Não tem outro Hasunuma nesta prova. Só eu. *(pista 4b)*
- *(luta)*
- **SANGO** *(última fala; se viver, ela some na água)*: O rio me trouxe. O rio me leva.

### 3.5 Daigo Somaya: trecho marco2, na paliçada caída, duelo, **se rende**
- **DAIGO** *(racha a paliçada no ponto certo: Veia da Madeira)*: Garoto do portão? Não me importa de onde você vem. Aqui passa um de cada vez.
- **DAIGO:** Machado contra espada. Sem truque, sem fumaça.
- *(duelo)*
- **DAIGO** *(rende-se, de joelhos)*: Chega! Eu me rendo. Diga à examinadora que o Daigo caiu de pé.
- **DAIGO** *(se Haruki já encontrou Mizuchi)*: E cuidado com o do lótus. Quem foge de briga honesta guarda briga feia.

### 3.6 Hotaru Hibana: trecho marco3, no capim seco, duelo, pode morrer
- **HOTARU** *(acende o pavio com os dedos: Mão de Brasa)*: Capim seco e vento a favor. O ferro aprende com o fogo, e você também vai aprender.
- *(duelo; as bombas incendeiam o capim)*
- **HOTARU** *(última fala)*: Diga ao meu mestre que a forja dele ainda estava quente.
- **HOTARU** *(se viver)*: Tudo bem, tudo bem! Apague isso antes que pegue em nós dois.

### 3.7 Ren Tōmori: trecho marco3, no vale da névoa venenosa, duelo, pode morrer
- **REN** *(de capuz, com a lanterna na ponta do cajado)*: Já guardei onze lembranças nesta floresta. Todos os que caíram hoje.
- **REN** *(última fala, antes da luta)*: Se eu cair, ninguém guarda a minha. Tudo bem. Eu já guardei a dos outros.
- *(duelo)*
- **REN** *(se viver)*: Vá. A sua lembrança eu não quero guardar hoje.

### 3.8 Akane Yamabe: trecho marco3, na névoa, emboscada, pode morrer
- *Se Haruki a vê antes do tiro (vira duelo):*
  - **AKANE:** Você me achou? Ninguém acha um Yamabe na névoa.
  - **AKANE** *(última fala)*: Se eu cair aqui, diga à Velha da Caça que eu achei o rastro.
- *Se não a vê:* uma flecha crava aos pés dele. **AKANE:** Se fosse guerra, você estava morto. Mas é prova. Corra.
- *Se ela está viva:*
  - **AKANE:** Escute, Shirahane. Tem pegada de sandália de soldado perto do terceiro marco. *(pista 5)*
  - **AKANE:** Candidato não usa sandália de soldado. E nenhum soldado devia estar aqui.
- *Se ela morreu:* a pista 5 fica num bilhete na aljava (`m1.bilheteAkane`).

### 3.9 Jun Shiose: no marco3, lado a lado contra os infiltrados, **se rende** se atacado
- **JUN** *(desce de um galho, com as duas lâminas)*: O Shirahane sem dom. Ouço seus passos desde o rio. Você pisa pesado.
- **JUN:** Do marco até o sino, só um de nós chega na frente.
- *(os infiltrados `in.cinza*` saem da névoa com fumaça cinza; os dois lutam juntos, sem fala)*
- **JUN:** Soldados com corvo cinza no peito. Numa prova de candidatos?
- **JUN:** Essa fumaça eu já vi hoje. No candidato do lótus. *(pista 6)*
- **HARUKI:** Mizuchi.
- **JUN** *(se o jogador o atacar e quebrar a postura dele)*: Chega! Eu me rendo. Guarde essa lâmina para os corvos.
- **JUN:** Corremos juntos até o sino. Depois a gente briga.
- Jun acompanha Haruki e toca o sino logo depois dele. Se Haruki for o 6º, Jun é o 5º.

### 3.10 Reiko Himuro: trecho sino, na escadaria, duelo só se Haruki passar à frente, **se rende**
- **REIKO** *(se Tetsu foi vencido)*: Você derrubou o Kanaya? Então sabe correr.
- **REIKO** *(se não foi)*: O Shirahane do portão. Chegou mais longe do que diziam.
- **REIKO:** Eu não luto com quem vem atrás de mim. Se me passar, aí eu luto.
- *(duelo)*
- **REIKO** *(rende-se, com a katana no degrau)*: Eu me rendo. Meu primeiro chão em três anos. Lembre do nome: Reiko Himuro.
- **REIKO:** Pena Parada... Esse apelido não serve mais em você.

---

## 4. Mizuchi, o infiltrado

### 4.1 As pistas
| # | Onde | Pista |
|---|---|---|
| 1 | abertura | a tinta do lótus ainda está molhada |
| 2 | marco1 | um corvo cinza num galho, olhando para a trilha (olhos de cinza, `roteiro.md` §2.3) |
| 3 | marco2 | fumaça cinza subindo perto do marco3 |
| 4 | rio | um Hasunuma que não entra na água |
| 4b | Sango | o único Hasunuma de verdade da prova não o conhece |
| 5 | Akane | sandálias de soldado perto do marco3 |
| 6 | Jun | a fumaça dos infiltrados é a mesma de Mizuchi |

### 4.2 A revelação (`m1.mizuchi.revela`: no sino, antes de `m1.fim`, em qualquer posição)
- **JUN** *(apontando)*: Examinadora! Os soldados do terceiro marco usavam a fumaça dele!
- **EXAMINADORA:** Mizuchi. Molhe o brasão. Um lótus de verdade não sai com água. *(a tinta escorre e, por baixo, aparece um corvo cinza)*
- **MIZUCHI:** Pena. Eu queria a vaga. *(fumaça; ele salta em Jun pelas costas; Haruki apara, só na cena; Jun é ferido no braço)*
- **MIZUCHI** *(do telhado, com o corvo cinza no ombro)*: Lembranças do Senhor do Corvo de Cinzas. Ele vê todos vocês.
- **HARUKI** *(pega a pena que caiu)*: Uma pena cinza. Corvo sem pincel. *(item `m1.penaCinza`)*
- **JUN:** Você parou a lâmina dele. Por mim.
- **EXAMINADORA:** Ninguém viu esse homem entrar. Agora é assunto do grêmio.

Mizuchi não ocupa vaga. O gancho é este: os Corvos de Cinza já estão dentro do exame dos clãs.

---

## 5. Fim com sucesso (`m1.fim`)

- **EXAMINADORA:** O sino tocou seis vezes. A Prova da Floresta terminou.
- *Lista (fala modelo, uma por candidato que passou, na ordem):* Vaga `{posicao}`: `{nome}`, clã `{cla}`.
- **Se Haruki chegar em 1º:**
  - **EXAMINADORA:** Primeiro ao sino: Haruki, clã Shirahane.
  - **REIKO** *(se passou)*: Atrás do Pena Parada. Isso eu não vou esquecer.
- **Se chegar do 2º ao 5º:**
  - **EXAMINADORA:** Vaga `{posicao}`: Haruki, clã Shirahane.
  - **JUN:** Vaga `{posicao}`. Nada mal para quem pisa pesado.
- **Se chegar em 6º:**
  - **EXAMINADORA:** Sexta vaga, a última: Haruki, clã Shirahane.
  - **JUN:** Por um passo. Mas um passo conta.
- **EXAMINADORA:** Em sete dias, a Prova do Círculo, em Tsujimachi. Duelos, um contra um, diante dos clãs.
- **EXAMINADORA:** Quem viu o falso Hasunuma fala comigo antes de descer. Os outros, descansem.
- **JUN** *(braço enfaixado, estende a mão)*: Na próxima prova, quero você do outro lado do círculo. Até lá, conte comigo.
- *(ao pé da escadaria, entardecer)*
  - **ROKAN:** A pena não subiu. Mas você subiu o morro.
  - **HARUKI:** Mestre. Um espião dos Corvos estava na prova. Ele deixou isto.
  - **ROKAN:** Guarde. Uma pena dessas diz quem está perto demais.

O jogo preenche a lista com quem tocou o sino: rivais ou candidatos `cd.*`. Mortos e rendidos não entram.

## 6. Falha (`m1.falha`, voz de Rokan como lembrança, sem balão)
- *Queda:* Levante. Ainda há vaga.
- *As 6 vagas acabaram:* O sino ainda não tocou para você. Levante e corra de novo.
- *Ao voltar ao marco:* O caminho é o mesmo. Você não.

---

## 7. Fichas (aparência para o modelador · voz · segredo)

As cores do clã vão em cordão, forro e brasão, nunca na roupa inteira. São propostas para
`data/visual_rivais.json`, que é da frente de arte.

### 7.1 Jun Shiose (`rv.jun`, `shinobi`)
- **Aparência:**
  - 18 anos, 1,70 m, pele morena de sol;
  - roupa cor de areia com forro azul-maré;
  - **duas lâminas curtas** nas costas;
  - brasão de três dunas e uma maré;
  - *marca:* concha furada na orelha esquerda.
- **Voz:** rápido, provocador sem maldade; fala do que ouve (Voz da Areia). «Você pisa pesado.» · «Corremos juntos até o sino. Depois a gente briga.» · «Até lá, conte comigo.»
- **Segredo:** o tio, Ryūsa, o Guardião das Dunas, apoia Haizumi (`roteiro.md` §3.4). Jun se inscreveu
  escondido, para ter um grau só dele. Agora um Corvo tentou matá-lo.

### 7.2 Akane Yamabe (`rv.akane`, `arqueiro`)
- **Aparência:**
  - 20 anos, 1,63 m;
  - verde-musgo e marrom, capa curta de palha;
  - arco curto e faca na coxa;
  - brasão da flecha com a folha de cedro;
  - *marca:* metade do rosto pintada de barro verde.
- **Voz:** baixa e econômica; fala de rastro. «Ninguém acha um Yamabe na névoa.» · «Se fosse guerra, você estava morto.» · «Candidato não usa sandália de soldado.»
- **Segredo:** é prima de Suzu. Tsuta a mandou descobrir o recrutador dos Corvos que anda por Sugiwara
  (`personagens.md` §2).

### 7.3 Daigo Somaya (`rv.daigo`, `brutamontes`)
- **Aparência:**
  - 30 anos, 1,88 m, barba curta;
  - cor de terra, sem mangas, cicatrizes de farpa;
  - machado de cabo longo com o brasão dos dois machados entalhado;
  - *marca:* corda grossa no peito, como a de Iwao.
- **Voz:** grave e honesta, frases de trabalho. «Aqui passa um de cada vez.» · «Sem truque, sem fumaça.» · «O Daigo caiu de pé.»
- **Segredo:** não sabe ler e decorou a regra na fila. Quer o grau para comandar os lenhadores contra o
  imposto.

### 7.4 Reiko Himuro (`rv.reiko`, `samurai`)
- **Aparência:**
  - 19 anos, 1,70 m;
  - kimono branco-gelo com forro azul-acinzentado;
  - katana de bainha branca;
  - brasão do floco de gelo num pico;
  - *marca:* mecha branca no cabelo preto.
- **Voz:** calma e formal, de orgulho educado (Sangue Frio). «Eu não luto com quem vem atrás de mim.» · «Meu primeiro chão em três anos.» · «Esse apelido não serve mais em você.»
- **Segredo:** a calma é o dom, não o temperamento: ela morre de medo de perder. Quer o grau para pedir
  ajuda para libertar o mosteiro de Shimotsuki.

### 7.5 Tetsu Kanaya (`rv.tetsu`, `lanceiro`)
- **Aparência:**
  - 18 anos, 1,76 m;
  - amarelo-bronze com forro escuro;
  - lança longa com um sininho de bronze perto da ponta;
  - brasão do sino com raio;
  - *marca:* queixo sempre erguido.
- **Voz:** alto e zombeteiro, gosta de plateia. «Esse é o Pena Parada.» · «Eu já ouço você perder.» · «Isso não vale. Você nem tem dom.»
- **Segredo:** o dom dele acordou fraco, e em casa o chamam de «sino rachado». Ele zomba de Haruki porque
  Haruki é o espelho do que ele teme ser.

### 7.6 «Mizuchi» (`rv.mizuchi`, `shinobi` cinza)
- **Aparência:**
  - 1,68 m, magro;
  - verde-água desbotado com o lótus **pintado** no peito, que escorre e mostra o corvo sem pincel cinza;
  - lâmina na manga e bolsas de fumaça;
  - *marca:* pontas dos dedos acinzentadas e um corvo cinza que o segue.
- **Voz:** simpático demais, sempre oferece ajuda e nunca responde direto; depois de descoberto, fica frio.
  «Pela margem leste é mais curto.» · «Calma. Ninguém aqui quer briga.» · «Ele vê todos vocês.»
- **Segredo:** a verdade está em §8.

### 7.7 Sango Hasunuma (`rv.sango`, `shinobi`)
- **Aparência:**
  - 22 anos, 1,65 m;
  - roupa justa verde-lodo com forro rosa-lótus desbotado, sempre molhada;
  - foice curta presa por corrente ao pulso;
  - lótus sobre onda **bordado**, não pintado;
  - *marca:* cabelo raspado de um lado.
- **Voz:** fria e paciente, fala da água. «A água esconde quem a respeita.» · «Não tem outro Hasunuma nesta prova. Só eu.» · «O rio me trouxe. O rio me leva.»
- **Segredo:** Akarigawa é chantageada pelos Corvos (`roteiro.md` §2.6). Sango veio ganhar um grau para
  pedir aos clãs que tirem as lanternas dos mortos das mãos dos Corvos.

### 7.8 Ren Tōmori (`rv.ren`, `sohei`)
- **Aparência:**
  - 26 anos, 1,74 m, pálido e magro;
  - capuz e manto cinza-azulado com o forro de lua amarela;
  - cajado com uma lanterna de papel na ponta;
  - brasão da lanterna com lua crescente;
  - *marca:* mãos frias, sempre em luvas, e várias lanterninhas pequenas presas ao cinto.
- **Voz:** baixa e lenta, fala de lembranças e de quem morreu, sem ameaça. «Já guardei onze lembranças nesta floresta.» · «Eu já guardei a dos outros.» · «A sua lembrança eu não quero guardar hoje.»
- **Segredo:** guarda lembranças demais e está ficando frio (Luz dos Mortos). Quer o grau para ser
  dispensado de guardar os mortos da guerra.

### 7.9 Gorou Iwafune (`rv.gorou`, `samurai` com escudo)
- **Aparência:**
  - 28 anos, 1,82 m, atarracado;
  - armadura de couro azul-escuro com forro cor de ferrugem;
  - escudo grande de madeira e ferro e maça curta;
  - brasão da âncora numa montanha pintado no escudo;
  - *marca:* pés descalços e calejados (Pé de Âncora).
- **Voz:** firme, de capitão, frases de mar e de pé fincado. «Quem finca, fica.» · «Eu também caio de pé.» · «Você bate onde dói, Shirahane.»
- **Segredo:** o pai morreu num convés afundado pelos navios mercenários dos Corvos (F3). Gorou não sabe de
  quem eram os navios.

### 7.10 Hotaru Hibana (`rv.hotaru`, `arqueiro`)
- **Aparência:**
  - 17 anos, 1,58 m;
  - avental de forja de couro sobre roupa vermelho-tijolo;
  - espada curta e uma bolsa de bombas de barro;
  - brasão do martelo com três fagulhas;
  - *marca:* sobrancelhas chamuscadas e dedos sem queimadura.
- **Voz:** animada, rápida e destemida, fala de ferro e de fogo. «O ferro aprende com o fogo.» · «A forja dele ainda estava quente.» · «Apague isso antes que pegue em nós dois.»
- **Segredo:** é aprendiz da forja escondida dos Hibana que resiste em Narugaura (`roteiro.md` §2.6) e
  conhece Genta de nome.

### 7.11 Examinadora Kaya Tsumugi (novo NPC, falante `examinadora`)
- **Aparência:**
  - 45 anos, da casa mercante Tsumugi;
  - haori cor de vinho, ábaco no cinto e caderno amarrado ao pulso.
- **Voz:** seca e exata, como quem lê um contrato. «Ninguém aqui protege ninguém.» · «A floresta não pergunta de quem você é filho.» · «Agora é assunto do grêmio.»

---

## 8. Verdades escondidas (só para a equipe)

- **Mizuchi:** é um órfão Kuroha criado pelos Corvos; «Mizuchi» é nome de missão. Ele leva um corvo de
  cinza que vê por Haizumi.
  - **A ordem:** ganhar um grau e entrar nas reuniões dos clãs em Tsujimachi.
  - **Se fosse descoberto:** ferir quem o denunciasse e fugir.
  - **Por que escolheu ser Hasunuma:** achou que ninguém conferiria um clã do brejo. Não contava com Sango.
- **Os infiltrados do marco3** eram a escolta dele.
- **Gonbei** chefia o grêmio que organiza o exame (`roteiro.md` §2.6). Ele não aparece aqui, mas o
  «assunto do grêmio» chega a ele.

## 9. Inspiração e adaptação

| Estrutura inspirada | Como fica no Lâmina |
|---|---|
| exame de vários clãs numa floresta perigosa | Exame das Asas do grêmio de Tsujimachi; cada rival tem um dom de sangue |
| levar objetos para passar | nenhum objeto: três marcos-lanterna e o **sino**; só passam os 6 primeiros |
| espião no exame | um falso Hasunuma, de brasão pintado, descoberto com água e desmentido pela Hasunuma verdadeira |
| o excluído que surpreende | Haruki, sem dom, vence cada dom com algo treinado |

Nenhum nome, objeto, personagem ou cena da obra de referência foi usado.
