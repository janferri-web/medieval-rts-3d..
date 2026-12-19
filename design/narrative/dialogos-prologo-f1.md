---
status: draft
date: 2026-12-19
author: writer / narrative-director (Claude), Frente 2
approved-by: pendente
canon: Provisório
dados: lamina-godot/data/dialogos/f1.json (falas, fonte única); lamina-godot/data/missoes/f1.json (missões)
fontes: design/narrative/roteiro.md §5, §6, §7; design/gdd/fases.md §2.2, §2.6; design/gdd/planos-missoes.md; design/gdd/habilidades.md §2.6, §2.6b, §2.9, §2.10; design/gdd/graduacao-companheiros.md §2.1–2.3
---

# Diálogos jogáveis — Prólogo e Fase 1 (Floresta dos Antigos)

Roteiro jogável do Prólogo (pátio do clã, em Hinokura) e da Fase 1. As fichas de voz estão em
`personagens.md`; a história, em `roteiro.md`.

**Fonte única das falas:** `lamina-godot/data/dialogos/f1.json`. As tabelas de §3 são geradas a partir
dele. Se mudar uma fala, mude no JSON e gere as tabelas de novo. Nunca edite só aqui.

## 1. Regras desta fase

- **Celular:** balões de até 120 caracteres e 2 linhas (a maior fala aqui tem 85). Cenas de 10 a 75 s,
  todas puláveis, menos os treinos e o Despertar.
- **Nada de texto em combate.** As falas tocam antes da luta, depois dela, no santuário ou ao tocar
  no NPC. A única exceção é o **Despertar** (F10), já no canon: o tempo está parado a 20% e o HUD some.
  Por isso o «O vento se calou. Por enquanto.» de `roteiro.md` §6 passou para **depois** da luta (F11).
- **Só a espada no começo.** O Prólogo ensina só espada e corpo (12 lições). O arco chega na Ponte
  (F04–F05), a Essência na Gruta (F10) e o primeiro Caminho na Cachoeira (F13).
- **A Essência cansa; a espada não.** O Prólogo planta a ideia (P03), e Rokan a explica na cerimônia
  da Pena (F12), seguindo `habilidades.md` §2.6b: técnicas gastam Essência e geram Desgaste; espada,
  corpo e arco nunca.
- **Graduação:** a pena branca (grau Pena) vem no Despertar (F12) e a cinza (Asa) numa cerimônia
  própria (F19), que só começa quando o jogador toca no ícone da pena, com nível 4 e mérito 8.
- **Chaves de tradução:** o `id` de cada fala é a chave. Os textos não têm variáveis nesta fase.
- **Inspiração:** o arco «excluído → reconhecido», os graus e as missões por selo vêm do gênero, mas
  com execução própria (`roteiro.md` §9.4). Nenhuma cena, nome ou fala copia obra de referência.

## 2. Mapa das cenas

| Nº | Cena | Onde | Gatilho (resumo) | Grava |
|---|---|---|---|---|
| P01 | O pátio do clã | Prólogo, pátio | novo jogo | — |
| P02 | O treino só com a espada (12 lições) | Prólogo, pátio | cada lição | `prologo.licao` |
| P03 | A pena que não subiu | Prólogo, santuário do pátio | lição 12 vencida | — |
| P04 | A noite da traição | Prólogo, portão dos fundos | fim de P03 | `historia.prologo` |
| F01 | A margem | Caminho dos Cedros (0, −190) | entrar na F1 | `historia.f1.margem` |
| F02 | Os que viram as costas | santuário da Entrada (5, −186) | chegar | `historia.f1.rokan`; oferece «A Ponte Comprada» |
| F03 | O Ronin se rende | Ponte do Ronin (0, −62) | Ronin vencido | `historia.f1.ronin`; **Senha da Ponte** |
| F04 | A flecha da outra margem | Ponte do Ronin | fim de F03 | `historia.f1.suzu`; Arco do Grou |
| F05 | A Lição do Arco | santuário da Ponte (11, −38) | treino `arco.base` | `historia.arco` |
| F06 | Suzu, no santuário da Ponte | santuário da Ponte | tocar na Suzu (opcional) | oferece 2 missões |
| F07 | O guerreiro ferido | santuário da Ponte | tocar no Hayato (opcional) | oferece 1 missão |
| F08 | O eco na gruta | santuário da Ponte | fim da Lição do Arco | `historia.f1.rumoGruta` |
| F09 | O Mestre Ancestral | Gruta dos Ancestrais (−148, 30) | chegar | — |
| F10 | O Despertar | Gruta (dentro da luta) | vida ≤ 30% ou Mestre ≤ 50% | `historia.despertar` |
| F11 | Agora você ouve | Gruta | Mestre vencido | `historia.f1.gruta` |
| F12 | A pena branca e o poço | Cachoeira Sagrada (−110, 38) | chegar, desperto | `grau.pena` |
| F13 | Treino: Caminho da Ventania | Cachoeira Sagrada | treino da Foice | `historia.elemento_vento` |
| F14 | Conversa na Clareira | santuário da Clareira (−14, −6) | descansar (opcional) | — |
| F15 | O torii do vento | santuário da Escadaria (16, 68) | chegar, desperto | `historia.f1.escadaria` |
| F16 | O General no dojo | Dojo (22, 188) | chegar | — |
| F17 | O inimigo trágico (**chefe da F1**) | Dojo | General vencido | `historia.f1.chefe`; Lâmina do Silêncio |
| F18 | A carta na carroça | santuário do Dojo (26,5, 164) | tocar no Gonbei | `historia.f1.cartaUme`; **Carta de Ume nº 1** |
| F19 | Cerimônia: a pena cinza | santuário do Dojo / esconderijo | tocar no ícone da pena | `grau.asa` |
| F20 | A Velha da Caça | santuário da Aldeia (90, 20) | tocar na Tsuta (opcional) | oferece 2 missões |
| F21 | O menino da aldeia | santuário da Aldeia | tocar no Nao (opcional) | oferece 1 missão |
| F22 | Comandante Kurogane | Acampamento (98, 100) | chegar (desvio) | — |
| F23 | As notas do freguês | santuário da Aldeia | tocar no Gonbei (opcional) | oferece 1 missão |
| F24 | Gonbei, ao abrir a loja | qualquer Mascate | abrir a loja | — |
| F25 | O Monge Guardião | Templo (64, −22) | chegar (desvio) | `historia.f1.monge` |

**Trilha principal:** P01 → P04 → F01 → F02 → F03 → F04 → F05 → F08 → F09 → F10 → F11 → F12 → F13 →
F15 → F16 → F17 → F18 → F19. O resto é opcional ou de desvio.

**Os quatro momentos pedidos:**
- treino inicial com Rokan, só com a espada: **P01–P03**;
- o encontro com a Suzu, que leva ao arco: **F04–F05**;
- o Despertar da Essência: **F09–F12**;
- o chefe da F1: **F16–F17** (e as consequências em F18–F19).

## 3. As cenas

Legenda: *itálico* = indicação de cena (não aparece no jogo). `momento` diz quando a fala toca
dentro de uma cena opcional ou de treino.

### P01 · O pátio do clã — `pr.abertura`

- **Onde:** prologo · `patio`
- **Gatilho:** evento `novoJogo`
- **Tipo:** cena · 40 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Guerreiro Shirahane | «Lá vai o Pena Parada.» | *Festival da Primavera. Haruki cruza o pátio; os guerreiros riem no telhado.* |
| 2 | Sōta | «Ignora. Hoje o mestre vai treinar você.» | *Sōta joga uma espada de madeira para ele.* |
| 3 | Mestre Rokan | «Seu nome é primavera. Primavera não tem pressa.» |  |
| 4 | Haruki | «Eu só quero que parem de rir.» |  |
| 5 | Mestre Rokan | «Então aprenda a não ouvir.» |  |
| 6 | Mestre Rokan | «Hoje, só a espada. O resto vem quando a vida pedir.» |  |

### P02 · O treino só com a espada (12 lições) — `pr.licao`

- **Onde:** prologo · `patio`
- **Gatilho:** evento `prologo.licao`
- **Grava:** `prologo.licao`
- **Tipo:** treino · 360 s · não pulável
- **Nota:** Cada lição mostra 1 fala ao começar e 1 dica a cada falha (habilidades.md §2.9). Sem texto durante o golpe: a fala some quando o jogador age.

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mestre Rokan | «Venha. Devagar se aprende o chão.» | licao: 1 |
| 2 | Mestre Rokan | «Sem pressa. Um passo depois do outro.» | licao: 1 · dica |
| 3 | Mestre Rokan | «Olhe em volta antes de olhar para frente.» | licao: 2 |
| 4 | Mestre Rokan | «Lá em cima. No telhado.» | licao: 2 · dica |
| 5 | Mestre Rokan | «Correr gasta. Veja o verde.» | licao: 3 |
| 6 | Mestre Rokan | «Corra quando precisa. Ande quando pode.» | licao: 3 · dica |
| 7 | Mestre Rokan | «O muro não é parede. É degrau.» | licao: 4 |
| 8 | Mestre Rokan | «Pule perto da borda e segure.» | licao: 4 · dica |
| 9 | Mestre Rokan | «Leve. Rápido. Volte à guarda.» | licao: 5 |
| 10 | Mestre Rokan | «Corte e volte. Não fique parado no fim do golpe.» | licao: 5 · dica |
| 11 | Mestre Rokan | «O que o leve não abre, o pesado abre.» | licao: 6 |
| 12 | Mestre Rokan | «A tábua aguenta o leve. Use o peso.» | licao: 6 · dica |
| 13 | Mestre Rokan | «Às vezes o pé fala mais que a lâmina.» | licao: 7 |
| 14 | Mestre Rokan | «Ele gira o escudo. Chute antes de cortar.» | licao: 7 · dica |
| 15 | Mestre Rokan | «Guarda gasta postura. Postura acaba.» | licao: 8 |
| 16 | Mestre Rokan | «Segure só o que precisa. Depois respire.» | licao: 8 · dica |
| 17 | Mestre Rokan | «Encontre o golpe. Não espere por ele.» | licao: 9 |
| 18 | Mestre Rokan | «Quando brilhar branco, vá ao encontro.» | licao: 9 · dica |
| 19 | Mestre Rokan | «Vermelho não se segura. Entre duas lâminas sempre há vento.» | licao: 10 |
| 20 | Mestre Rokan | «Vermelho é para o corpo, não para a espada.» | licao: 10 · dica |
| 21 | Mestre Rokan | «Quebrou? Termine. Sem pena e sem pressa.» | licao: 11 |
| 22 | Mestre Rokan | «Postura quebrada dura pouco. Termine logo.» | licao: 11 · dica |
| 23 | Mestre Rokan | «Aqui a terra respira. Volte sempre que cair.» | licao: 12 |

### P03 · A pena que não subiu — `pr.fimTreino`

- **Onde:** prologo · `santuarioPatio`
- **Gatilho:** evento `prologo.licao`; licao: `12`
- **Tipo:** cena · 25 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mestre Rokan | «A espada cansa o braço, não o que mora dentro. Lembre disso um dia.» |  |
| 2 | Sōta | «Ainda guarda aquela pena?» |  |
| 3 | Haruki | «Guardo. Ela nunca subiu.» | *Haruki mostra a pena branca, presa por dentro da gola.* |
| 4 | Sōta | «Vai subir. Hoje tem festival. Fique no portão dos fundos e eu levo doce de arroz.» |  |
| 5 | Guerreiro Shirahane | «O portão dos fundos é dele. É o único que não pede Essência.» |  |

### P04 · A noite da traição — `pr.traicao`

- **Onde:** prologo · `portaoFundos`
- **Gatilho:** evento `fimCena`; cena: `pr.fimTreino`
- **Grava:** `historia.prologo`
- **Tipo:** cena · 75 s · 10 s de controle · pulável
- **Nota:** Os 10 s de controle (atacar o General, todo golpe aparado) não têm fala. O iai fecha a cena em tinta preto e branco.

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mensageiro | «Mensagem para o salão. A senha das Duas Asas.» | *Noite, lanternas e música ao longe. O mensageiro sussurra a senha; ela não aparece na tela.* |
| 2 | Haruki | «Pode passar.» | *Haruki abre. Soldados de cinza entram; o General passa sem olhar para ele.* |
| 3 | Sae | «Haruki! Pelo rio!» | *Gritos e fogo. Sae cai na rua.* |
| 4 | Mestre Rokan | «Corra!» | *Rokan, com o braço sangrando. Depois: 10 s de controle, o iai, a queda da ponte no rio.* |

### F01 · A margem — `f1.margem`

- **Onde:** floresta · `cedros` (x 0, z -190)
- **Gatilho:** evento `entrarRegiao`; requer: `historia.prologo`; naoTem: `historia.f1.margem`
- **Grava:** `historia.f1.margem`
- **Tipo:** cena · 30 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Gonbei | «Vivo! Ótimo. Defunto não compra nada.» | *Manhã no Caminho dos Cedros. Haruki tosse água na margem.* |
| 2 | Haruki | «Hinokura… Onde fica Hinokura?» |  |
| 3 | Gonbei | «Rio acima, queimando. Rio abaixo, você. Gonbei acha que você teve sorte.» |  |
| 4 | Gonbei | «Vi gente do grou subindo a margem. E um velho de braço enfaixado.» |  |
| 5 | Gonbei | «Tem um santuário logo ali. Gonbei vende remédio barato para quem ainda respira.» |  |

### F02 · Os que viram as costas — `f1.entrada`

- **Onde:** floresta · `santuarioEntrada` (x 5, z -186)
- **Gatilho:** evento `chegar`; alvo: `santuarioEntrada`; r: `6`; requer: `historia.f1.margem`; naoTem: `historia.f1.rokan`
- **Grava:** `historia.f1.rokan`
- **Oferece:** `ms.ponteComprada`
- **Tipo:** cena · 45 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Guerreiro Shirahane | «O filho da ama. Foi ele quem abriu.» | *Rokan e quatro guerreiros feridos. Eles viram as costas para Haruki.* |
| 2 | Mestre Rokan | «Você está vivo. Então ainda serve.» |  |
| 3 | Haruki | «Mestre, eu abri o portão. A senha estava certa.» |  |
| 4 | Mestre Rokan | «Eu sei. Agora feche a boca e escute.» |  |
| 5 | Mestre Rokan | «Kurogane comprou a ponte ao norte. Sem ela, não chegamos ao meu antigo dojo.» |  |
| 6 | Mestre Rokan | «Quem guarda a ponte luta por moeda. Quem luta por moeda sabe quando parar.» |  |
| 7 | Mestre Rokan | «Quem dorme não vê quem chega por trás, devagar.» | *Dica do assassinato: o primeiro grupo dorme na trilha.* |

### F03 · O Ronin se rende — `f1.ponte.rendicao`

- **Onde:** floresta · `ponte` (x 0, z -62)
- **Gatilho:** evento `chefeVencido`; encontro: `ronin`
- **Grava:** `historia.f1.ronin`
- **Dá:** informacao `in.senhaPonte`
- **Tipo:** cena · 20 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Ronin da Ponte | «Chega. Kurogane me pagou para segurar a ponte, não para morrer nela.» | *O Ronin finca a espada no chão e senta.* |
| 2 | Ronin da Ponte | «Leve o recibo. Tem a senha das carroças do imposto. Kurogane nunca troca.» |  |
| 3 | Haruki | «Por que me dar isso?» |  |
| 4 | Ronin da Ponte | «Porque ele me deve três meses. Boa sorte, garoto do grou.» |  |

### F04 · A flecha da outra margem — `f1.ponte.suzu`

- **Onde:** floresta · `ponte` (x 0, z -62)
- **Gatilho:** evento `fimCena`; cena: `f1.ponte.rendicao`
- **Grava:** `historia.f1.suzu`
- **Dá:** item `arcoDoGrou`
- **Tipo:** cena · 30 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Suzu | «Então você é o do portão.» | *Uma flecha crava aos pés de Haruki. Suzu, na outra margem.* |
| 2 | Haruki | «E você, quem é?» |  |
| 3 | Suzu | «Quem caça deste lado. Kurogane põe arqueiros na margem. Sua espada não atravessa rio.» |  |
| 4 | Suzu | «Era do mestre. Ele mandou um grou de papel. Não me agradeça.» | *Ela joga o Arco do Grou por cima da água.* |
| 5 | Suzu | «Santuário da ponte. Agora, antes que eu mude de ideia.» |  |

### F05 · A Lição do Arco — `f1.licaoArco`

- **Onde:** floresta · `santuarioPonte` (x 11, z -38)
- **Gatilho:** evento `treino`; treino: `arco.base`; requer: `historia.f1.suzu`
- **Grava:** `historia.arco`
- **Tipo:** treino · 60 s · não pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Suzu | «Quem caça não se mostra. Respire, solte, e só depois olhe.» | momento: ditado |
| 2 | Suzu | «Cada tiro cansa. Escolha o alvo antes de puxar a corda.» | momento: dica |
| 3 | Suzu | «Acertou. Não fique contente: alvo de palha não corre.» | momento: fim |

### F06 · Suzu, no santuário da Ponte — `f1.suzu.extra`

- **Onde:** floresta · `santuarioPonte` (x 11, z -38)
- **Gatilho:** evento `tocarNpc`; npc: `suzu`; requer: `historia.arco`; naoTem: `historia.despertar`
- **Oferece:** `ms.olhosCinza`, `ms.roloShinobi`
- **Tipo:** opcional · pulável
- **Nota:** Uma fala por toque, em ordem. As de oferta só aparecem com a missão no estado «nova»; as de conclusão, ao entregar.

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Suzu | «A Velha da Caça mandou eu ver se você presta. Ainda não sei.» |  |
| 2 | Suzu | «Tem ninhos de cinza nos galhos. Os corvos não piscam. Derrube os ninhos.» | momento: oferta · missao: ms.olhosCinza |
| 3 | Suzu | «Os shinobi deles andam no bambu como se fosse deles. Não é.» | momento: oferta · missao: ms.roloShinobi |
| 4 | Suzu | «Os ninhos olhavam para a trilha. Alguém quer saber por onde você anda.» | momento: concluida · missao: ms.olhosCinza |
| 5 | Suzu | «Fique com o rolo. Eu já sei fazer o que tem nele.» | momento: concluida · missao: ms.roloShinobi |

### F07 · O guerreiro ferido — `f1.hayato`

- **Onde:** floresta · `santuarioPonte` (x 11, z -38)
- **Gatilho:** evento `tocarNpc`; npc: `hayato`; requer: `historia.f1.rokan`
- **Oferece:** `ms.ervasFerido`
- **Tipo:** opcional · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Hayato | «Não chegue perto… Não. Espere. Você tem remédio?» | momento: oferta · missao: ms.ervasFerido |
| 2 | Hayato | «O corte não fecha. Os outros guardam o remédio para quem segura espada.» | momento: oferta · missao: ms.ervasFerido |
| 3 | Hayato | «Obrigado. Eu estava na muralha naquela noite. Também não fiz nada.» | momento: concluida · missao: ms.ervasFerido |
| 4 | Hayato | «Fique com o soldo. Não tenho mais onde gastar.» | momento: concluida · missao: ms.ervasFerido |

### F08 · O eco na gruta — `f1.rumoGruta`

- **Onde:** floresta · `santuarioPonte` (x 11, z -38)
- **Gatilho:** evento `fimTreino`; treino: `arco.base`
- **Grava:** `historia.f1.rumoGruta`
- **Tipo:** cena · 20 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mestre Rokan | «A oeste, depois do riacho, há uma gruta. Lá dentro mora um eco antigo.» |  |
| 2 | Mestre Rokan | «Ele ataca quem entra. Não lute com raiva. Raiva é o que ele come.» |  |
| 3 | Haruki | «E se eu não conseguir?» |  |
| 4 | Mestre Rokan | «Então escute. Você passou a vida inteira do lado de fora, ouvindo. Use isso.» |  |

### F09 · O Mestre Ancestral — `f1.gruta.entrada`

- **Onde:** floresta · `gruta` (x -148, z 30)
- **Gatilho:** evento `chegar`; alvo: `gruta`; r: `10`; naoTem: `historia.despertar`
- **Tipo:** cena · 10 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mestre Ancestral | «Mais um que entra com a espada na frente. Todos entram assim.» | *O eco se ergue do altar, sem rosto. Corte para a luta.* |

### F10 · O Despertar — `f1.despertar`

- **Onde:** floresta · `gruta` (x -148, z 30)
- **Gatilho:** evento `despertar`; quando: vida do herói ≤ 30% ou vida do Mestre ≤ 50% (roteiro.md §6)
- **Grava:** `historia.despertar`
- **Tipo:** cenaEmLuta · 11 s · não pulável
- **Nota:** Única exceção à regra de nada de texto em combate, já no canon (roteiro.md §6): o tempo está parado a 20% e o HUD some. São só 3 falas curtas.

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | (memoria) | «Pena Parada.» | *Tempo a 20%, tinta cinza, coração e vento. Risadas do pátio ao fundo.* |
| 2 | Mestre Rokan | «Entre duas lâminas sempre há vento.» | *Voz da lembrança. O vão entre as lâminas brilha.* |
| 3 | Mestre Rokan | «Não. Espere.» | momento: seAtacar · *Só se o jogador tentar atacar em vez de esquivar.* |

### F11 · Agora você ouve — `f1.gruta.fim`

- **Onde:** floresta · `gruta` (x -148, z 30)
- **Gatilho:** evento `chefeVencido`; encontro: `gruta`
- **Grava:** `historia.f1.gruta`
- **Tipo:** cena · 15 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mestre Ancestral | «Agora você ouve. Vá até a água que cai.» | *O Mestre faz uma reverência e se desfaz em folhas.* |
| 2 | (aviso) | «O vento se calou. Por enquanto.» | *Texto de tela depois da luta: o T1 do Sopro do Despertar apaga.* |

### F12 · A pena branca e o poço — `f1.pena`

- **Onde:** floresta · `cachoeira` (x -110, z 38)
- **Gatilho:** evento `chegar`; alvo: `cachoeira`; r: `20`; requer: `historia.despertar`; naoTem: `grau.pena`
- **Grava:** `grau.pena`
- **Tipo:** cena · 40 s · pulável
- **Nota:** Cerimônia do grau Pena (graduacao-companheiros.md §2.3), que serve também de aula sobre a Essência e o Desgaste (habilidades.md §2.6b).

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mestre Rokan | «Você despertou sem raiva. Nenhum dos meus alunos fez isso.» | *Os guerreiros em volta ficam em silêncio pela primeira vez.* |
| 2 | Mestre Rokan | «A vida fez a prova. Eu só amarro a pena.» | *Rokan amarra a pena branca no cordão da bainha.* |
| 3 | Mestre Rokan | «A Essência é um poço, não um rio. Tire demais e o corpo paga.» |  |
| 4 | Mestre Rokan | «A espada e as pernas não bebem desse poço. Quando ele secar, lute com elas.» |  |
| 5 | Haruki | «E como o poço enche de novo?» |  |
| 6 | Mestre Rokan | «Com calma. Com aparo limpo. Com descanso no santuário. Nunca com raiva.» |  |

### F13 · Treino: Caminho da Ventania — `f1.treinoVentania`

- **Onde:** floresta · `cachoeira` (x -110, z 38)
- **Gatilho:** evento `treino`; treino: `el.vento.foice`; requer: `grau.pena`
- **Grava:** `historia.elemento_vento`
- **Tipo:** treino · 75 s · não pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mestre Rokan | «O vento não empurra. Ele passa.» | momento: ditado |
| 2 | Mestre Rokan | «Corte largo. Deixe a meia-lua ir sozinha.» | momento: ditado |
| 3 | Mestre Rokan | «Você empurrou. Solte antes do fim do corte.» | momento: dica |
| 4 | Mestre Rokan | «Isso. Agora o vento sabe o seu nome.» | momento: fim |

### F14 · Conversa na Clareira — `f1.clareira`

- **Onde:** floresta · `santuarioClareira` (x -14, z -6)
- **Gatilho:** evento `descansar`; santuario: `santuarioClareira`; requer: `historia.despertar`
- **Tipo:** opcional · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Guerreiro Shirahane | «Dizem que a pena dele subiu na gruta.» |  |
| 2 | Guerreiro Shirahane | «Subiram folhas. A pena, ninguém viu. Vamos ver no dojo.» |  |

### F15 · O torii do vento — `f1.escadaria`

- **Onde:** floresta · `santuarioEscadaria` (x 16, z 68)
- **Gatilho:** evento `chegar`; alvo: `santuarioEscadaria`; r: `8`; requer: `historia.despertar`; naoTem: `historia.f1.escadaria`
- **Grava:** `historia.f1.escadaria`
- **Tipo:** cena · 30 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mestre Rokan | «O torii só abre para quem ouve o vento. Agora você passa.» |  |
| 2 | Mestre Rokan | «No dojo está o general dos Kuroha. Desde aquela noite, ele não diz uma palavra.» |  |
| 3 | Haruki | «Foi ele quem me derrubou da ponte.» |  |
| 4 | Mestre Rokan | «Então você já perdeu para ele uma vez. Ótimo. Já viu como ele corta.» |  |

### F16 · O General no dojo — `f1.general.intro`

- **Onde:** floresta · `dojo` (x 22, z 188)
- **Gatilho:** evento `chegar`; alvo: `dojo`; r: `20`; naoTem: `historia.f1.chefe`
- **Tipo:** cena · 10 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Haruki | «Desta vez eu não caio no rio.» | *Folhas vermelhas. O General, de pé, mão na bainha. Ele não responde. Corte para a luta.* |

### F17 · O inimigo trágico — `f1.general.fim`

- **Onde:** floresta · `dojo` (x 22, z 188)
- **Gatilho:** evento `chefeVencido`; encontro: `dojo`
- **Grava:** `historia.f1.chefe`, `historia.fim_floresta`
- **Dá:** item `laminaDoSilencio`
- **Tipo:** cena · 60 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | General Silencioso | «Naquela noite, eu te joguei no rio para você viver.» | *O General ajoelha. Haruki corta a Marca de Cinza na nuca dele.* |
| 2 | General Silencioso | «O herdeiro vive. Sob o salão.» | *Ele entrega a Lâmina do Silêncio e morre em paz.* |
| 3 | Mestre Rokan | «Ele não era o nosso inimigo. Era o nosso aviso.» |  |
| 4 | Suzu | «Haruki.» | *Pela primeira vez, ela diz o nome dele.* |
| 5 | Suzu | «Você podia ter matado ele de pé. Não matou.» |  |
| 6 | Mestre Rokan | «Este dojo foi meu. Agora é de quem não tem para onde ir.» | *Rokan mostra a pena cinza e a guarda de novo: a cerimônia vem depois (F19).* |

### F18 · A carta na carroça — `f1.carta`

- **Onde:** floresta · `santuarioDojo` (x 26.5, z 164)
- **Gatilho:** evento `tocarNpc`; npc: `gonbei`; santuario: `santuarioDojo`; requer: `historia.f1.chefe`; naoTem: `historia.f1.cartaUme`
- **Grava:** `historia.f1.cartaUme`
- **Dá:** informacao `in.cartaUme1`
- **Tipo:** cena · 35 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Gonbei | «Chegou carta. Não pergunte de quem. Gonbei não lê o que carrega.» |  |
| 2 | Gonbei | «…Está bem, li o selo. É Kuroha. Mas é dos honestos.» |  |
| 3 | Mestre Rokan | «Ume, a tia do Corvo. Ela escreve que Sōta vive.» | *Rokan lê com a mão boa.* |
| 4 | Haruki | «Então eu vou buscar ele.» |  |
| 5 | Mestre Rokan | «Vai. Mas não hoje. Hoje você aprende a voltar vivo.» |  |
| 6 | Gonbei | «E Gonbei agora tem boatos. De graça, para o lado certo.» |  |

### F19 · Cerimônia: a pena cinza — `f1.asa`

- **Onde:** floresta · `santuarioDojo` (x 26.5, z 164)
- **Gatilho:** evento `tocarPena`; requer: `historia.f1.chefe`; grau: `asa`; nota: nível 4 + mérito 8 (graduacao-companheiros.md §2.1)
- **Grava:** `grau.asa`
- **Tipo:** cena · 25 s · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Mestre Rokan | «Asa. Pena cinza. Quer dizer que você luta sem que eu esteja olhando.» |  |
| 2 | Mestre Rokan | «Não quer dizer que eu parei de olhar.» |  |

### F20 · A Velha da Caça — `f1.tsuta`

- **Onde:** floresta · `santuarioAldeia` (x 90, z 20)
- **Gatilho:** evento `tocarNpc`; npc: `tsuta`; requer: `historia.f1.rokan`
- **Oferece:** `ms.pocoAldeia`, `ms.seteSacas`
- **Tipo:** opcional · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Tsuta Yamabe | «Rapaz de Hinokura. Faz anos que Hinokura não sobe este rio para ajudar ninguém.» |  |
| 2 | Tsuta Yamabe | «O bairro queimado era dos Somaya. O poço guarda as tabuletas dos mortos. Traga.» | momento: oferta · missao: ms.pocoAldeia |
| 3 | Tsuta Yamabe | «Kurogane diz que leva sete sacas de cada dez. Quero ver isso escrito.» | momento: oferta · missao: ms.seteSacas |
| 4 | Tsuta Yamabe | «Não abriu nenhuma. Já é mais respeito do que os mercenários tiveram.» | momento: concluida · missao: ms.pocoAldeia |
| 5 | Tsuta Yamabe | «Sete de dez, na letra deles. Sugiwara não esquece uma conta.» | momento: concluida · missao: ms.seteSacas |
| 6 | Tsuta Yamabe | «A Suzu fica de olho em você. Fui eu que mandei. Não reclame.» |  |

### F21 · O menino da aldeia — `f1.nao`

- **Onde:** floresta · `santuarioAldeia` (x 90, z 20)
- **Gatilho:** evento `tocarNpc`; npc: `nao`; requer: `historia.f1.rokan`
- **Oferece:** `ms.lenhadores`
- **Tipo:** opcional · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Nao | «Você é guerreiro? Meu pai está numa gaiola no acampamento. Daigo. Ele é grande.» | momento: oferta · missao: ms.lenhadores |
| 2 | Nao | «Os mercenários fazem ele cortar cedro de graça. São três gaiolas.» | momento: oferta · missao: ms.lenhadores |
| 3 | Daigo Somaya | «O Nao mandou você? Aquele menino… Sugiwara fica te devendo uma.» | momento: concluida · missao: ms.lenhadores · *No acampamento, ao abrir a 3ª gaiola.* |
| 4 | Daigo Somaya | «Vamos para o dojo. Quem corta cedro sabe segurar porta.» | momento: concluida · missao: ms.lenhadores |

### F22 · Comandante Kurogane — `f1.kurogane`

- **Onde:** floresta · `acampamento` (x 98, z 100)
- **Gatilho:** evento `chegar`; alvo: `acampamento`; r: `24`; naoTem: `historia.f1.kurogane`
- **Tipo:** cena · 10 s · pulável
- **Nota:** A fala de fuga só toca depois da luta, na cena da fuga (fases.md §4).

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Comandante Kurogane | «Ouro não tem clã, garoto. Mas tem dono. E o dono sou eu.» | momento: antes |
| 2 | Comandante Kurogane | «Isso vai custar caro. Para você.» | momento: fuga · *Ferido, ele foge pela brecha da paliçada. A caixa do imposto fica.* |

### F23 · As notas do freguês — `f1.gonbei.notas`

- **Onde:** floresta · `santuarioAldeia` (x 90, z 20)
- **Gatilho:** evento `tocarNpc`; npc: `gonbei`; santuario: `santuarioAldeia`; requer: `historia.f1.rokan`
- **Oferece:** `ms.notasArtilheiro`
- **Tipo:** opcional · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Gonbei | «Um velho freguês perdeu umas notas. Mercenário roubou. Estão na torre de vigia.» | momento: oferta · missao: ms.notasArtilheiro |
| 2 | Gonbei | «Ele pagou adiantado. Gonbei não devolve adiantado. Então você vai buscar.» | momento: oferta · missao: ms.notasArtilheiro |
| 3 | Gonbei | «Guarde com você. O dono está longe, na costa. Um dia você entrega em mãos.» | momento: concluida · missao: ms.notasArtilheiro |

### F24 · Gonbei, ao abrir a loja — `f1.gonbei.loja`

- **Onde:** floresta · `mascate`
- **Gatilho:** evento `abrirLoja`; sorteio: uma fala por descanso, sem repetir seguidas
- **Tipo:** opcional · pulável

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Gonbei | «Freguês vivo é freguês que volta. Gonbei gosta de você vivo.» |  |
| 2 | Gonbei | «Remédio, flecha, corda. Coragem não vendo: essa é por sua conta.» |  |
| 3 | Gonbei | «Antes do dojo, Gonbei recomenda dois remédios. Ou três. Gonbei não julga.» |  |

### F25 · O Monge Guardião — `f1.monge`

- **Onde:** floresta · `templo` (x 64, z -22)
- **Gatilho:** evento `chegar`; alvo: `templo`; r: `18`; naoTem: `historia.f1.monge`
- **Grava:** `historia.f1.monge`
- **Tipo:** cena · 15 s · pulável
- **Nota:** Desvio opcional. A 2ª fala toca depois da vitória e abre o treino do Golpe do Clarão.

| # | Falante | Fala | Indicação |
|---|---|---|---|
| 1 | Monge Guardião | «Este templo não é de clã nenhum. Se veio roubar, saia.» | momento: antes |
| 2 | Monge Guardião | «Você cortou sem ódio. Então posso ensinar o Clarão.» | momento: depois |

## 4. Missões da F1

Dados: `lamina-godot/data/missoes/f1.json` (esquema em `lamina-godot/data/missoes/LEIAME.md`). Todas
cabem no grau Sem Grau (aceita até Bambu). Coordenadas da região `data/floresta/regiao.json`.

| id | Missão | Selo | Trilha? | Quem dá (onde) | Objetivo verificável | Recompensa | Grava |
|---|---|---|---|---|---|---|---|
| `ms.ponteComprada` | A Ponte Comprada | Bambu | **sim, obrigatória** | Rokan (santuário da Entrada) | vencer o grupo `ronin` (0, −80) | **Senha da Ponte** (informação principal) | `historia.f1.ronin` |
| `ms.cartaCarroca` | A Carta na Carroça | Palha | **sim, obrigatória** | Gonbei (santuário do Dojo) | chegar ao santuário do Dojo (26,5, 164) depois do General e tocar na carroça | **Carta de Ume nº 1** (informação principal) | `historia.f1.cartaUme` |
| `ms.lenhadores` | Os Lenhadores do Acampamento | Bambu | não | Nao (santuário da Aldeia) | vencer o grupo `acampamento` (98, 100) e abrir 3 gaiolas | 30 moedas, 2 mérito, **+2 voluntários** | `historia.f1.daigo` |
| `ms.seteSacas` | As Sete Sacas | Bambu | não | Tsuta (santuário da Aldeia) | abrir a caixa do imposto (100, 104) e voltar a Tsuta com a Lista | 40 moedas, 2 mérito | `historia.f1.tsuta` |
| `ms.ervasFerido` | O Corte que Não Fecha | Palha | não | Hayato (santuário da Ponte) | entregar 1 Remédio de Cura | 20 moedas, 1 mérito | `historia.f1.hayato` |
| `ms.olhosCinza` | Olhos de Cinza | Bambu | não | Suzu (santuário da Ponte) | derrubar com flecha 3 ninhos de cinza (−52, −48), (10, 16), (−40, 60) | 30 moedas, 2 mérito | `historia.f1.olhos` |
| `ms.notasArtilheiro` | As Notas do Freguês | Bambu | não | Gonbei (santuário da Aldeia) | vencer `acampamentoFora` (96, 80) e revistar a torre de vigia (84, 88) | 30 moedas, 2 mérito, Nota do Artilheiro | `historia.f1.notaGenta` |
| `ms.roloShinobi` | O Rolo no Bambu | Bambu | não | Suzu (santuário da Ponte) | vencer o grupo `bambu` (−46, 50) e pegar o rolo (−50, 47) | 30 moedas, 2 mérito, Rolo do Shinobi | `historia.f1.rolo` |
| `ms.pocoAldeia` | As Tabuletas do Poço | Palha | não | Tsuta (santuário da Aldeia) | vencer `aldeia` (102, 30), revistar o poço (101, 29) e entregar as tabuletas | 20 moedas, 1 mérito | `historia.f1.tabuletas` |

**Informações para a invasão.**
- **Na trilha (obrigatórias, sem mini-chefe opcional):** `in.senhaPonte` (Ronin da Ponte, mini-chefe
  obrigatório) e `in.cartaUme1` (depois do General).
- **No desvio:** `in.listaImposto` continua na caixa do Acampamento, depois de Kurogane
  (`planos-missoes.md` §2.1). A missão «As Sete Sacas» dá um motivo de história para buscá-la.

**Mérito.** As 2 missões da trilha dão 0 de mérito próprio (o mérito vem do chefe, dos 2 mini-chefes
e das 2 informações): 3 + 1 + 1 + 2 + 2 = **9 ≥ 8** para a Asa. As 7 opcionais somam até 12.

**Moedas.** As opcionais somam 200, cerca de 25% a mais que a renda da F1 (~800,
`inventario-criacao.md` I6). Ajustável por missão.

## 5. Ganchos para fases seguintes

| Flag da F1 | Onde pesa depois | Se faltar |
|---|---|---|
| `historia.senhaPonte` | F5, etapa 2: Haruki diz «cedro sem nó» na comporta dos canais (eco do Prólogo: entrou uma senha, sai uma senha) | sempre existe (trilha) |
| `historia.f1.tsuta` | Aliança: a objeção de Sugiwara vira uma fala de Tsuta sobre o arco | a objeção padrão de `roteiro.md` §4.7 |
| `historia.f1.daigo` | F2: Iwao tem uma fala a mais («Você soltou o Daigo.») | Iwao sem a fala |
| `historia.f1.notaGenta` | F3: Haruki devolve as notas a Genta (`roteiro.md` §4.3) | **precisa de outro caminho na F3** (proposta: Genta reconhece a receita da Bomba de Fogo se Haruki a usar diante dele) |
| `historia.f1.hayato` | esconderijo: Hayato é o primeiro guerreiro a treinar ao lado de Haruki | Hayato fica de costas, como os outros |
| `historia.f1.olhos` | F4, morte de Rokan: Suzu lembra dos ninhos | — |

## 6. Mudanças e pendências

- `roteiro.md` §6: «O vento se calou. Por enquanto.» saiu do meio da luta e foi para depois dela (F11).
- `roteiro.md` §4.2: no fim da F1, Rokan **mostra** a pena cinza; a cerimônia é F19, quando o jogador
  cumprir os requisitos de `graduacao-companheiros.md` §2.1.
- `planos-missoes.md` §2.1 ganha uma informação principal da F1, `in.senhaPonte` (passam a ser 10
  principais). O efeito de jogo proposto (−1 grupo na etapa 2) depende do game-designer.
- As flags `historia.f1.chefe` (graduação) e `historia.fim_floresta` (planos) são a mesma coisa: F17
  grava as duas até os GDDs escolherem uma.
- Objetivo novo `acertar` (alvo parado acertado com flecha), para os ninhos de cinza.
