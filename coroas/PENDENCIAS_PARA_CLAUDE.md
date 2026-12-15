# Império Medieval: continuidade para o Claude

Atualização de Varkor. As regras implementadas em VARKOR.md prevalecem sobre o inventário anterior nos pontos de confronto, distribuição das recompensas, nevoeiro, vigias e decisões do Conselho. O modelo está incorporado e usa animação procedural. Consulte TESTES.md e Analise-Tres-Coroas.html. Os ensaios de XP e da segunda aparição permanecem separados das regras de jogo.
 
## Orientações de desenvolvimento em 13 de dezembro de 2026

Crie Império Medieval como um jogo de estratégia em tempo real por partidas. O jogador governa Aurora, Areia ou Falcão. Os outros dois reinos usam as mesmas regras de população, custos, deslocamento e produção. Mantenha o foco na administração da aldeia e nas decisões militares do modo Rei. Separe a nova partida do projeto anterior, Reino do Lago.

### Mapa e aparência

Use a grade de 641 × 641 amostras de 06_Mapa_e_dados, a escala de um metro, a costa, as estradas, as praças, os lotes girados e os bosques de mapa.json. As praças formam um triângulo de 360 m de lado. Preserve as três clareiras de expansão e os caminhos ao centro. O estudo Projeto_Tres_Coroas.pdf é uma referência de geografia e de encontros. A lista de cortes deste inventário prevalece sobre as versões antigas do PDF e do catálogo.

Entregue em 3D horizontal com câmera elevada, zoom contínuo, minimapa e controles de toque. Use a iluminação natural, o relevo, os materiais de solo, as folhagens, os personagens articulados e os ciclos de movimento do projeto [Reino do Lago](https://github.com/janferri-web/medieval-rts-3d../tree/77ac8c1373e6377988852ed936c82b8ff7886a5e) como referência. Faça cópias leves dos GLBs fornecidos para cada facção, preservando os originais. Verifique escala e portas a curta distância, leitura das equipes a média distância e contraste dos caminhos no zoom aberto. Até a preparação dos esqueletos dos personagens novos, use os personagens animados do projeto anterior.

### Comando coletivo e economia

Ofereça um botão Círculo. Ao tocar e arrastar, desenhe o raio da seleção e destaque os trabalhadores próprios dentro dele, inclusive os ocupados. Exclua tropas, recrutas em treinamento e unidades rivais. Permita trocar a tarefa do grupo entre madeira, ouro, ferro, lavoura e construção. O comando Recolher deve interromper a tarefa, liberar a vaga e mandar todos ao Salão Real. Quem tem carga entrega uma única vez antes de parar ou iniciar a próxima ordem. Preserve os progressos da obra. Exiba a quantidade selecionada, os trabalhadores em cada tarefa e as cargas em trânsito.

Comece com dez trabalhadores, o Salão e acesso aos quatro recursos. As casas abrem vagas. A população consome comida. Impostos alimentam o caixa, mas reduzem a satisfação e podem frear a imigração. Indique o efeito de cada decisão no Conselho. Um recruta custa recursos e substitui um civil. Mantenha mão de obra suficiente para recuperar uma aldeia em crise. O jogador pode delegar a gestão ao Conselho e voltar ao comando manual. A contabilidade precisa sobreviver a salvar, sair e carregar durante coleta, transporte, treinamento e construção.

### Combate e animação

O Quartel treina lanceiros, espadachins e arqueiros. Diferencie custo, alcance, resistência, cadência e vantagens de classe. Mostre a vantagem no recrutamento. A Torre protege a praça, o Ferreiro melhora as tropas e o Estábulo acelera o transporte. Permita enviar grupos pelo minimapa, disputar o centro, recuar ou atacar o Salão rival. Dê aos dois rivais condições de enfrentar um ao outro. Respeite a trégua e anuncie a proximidade de hostis. Faça o dano coincidir com o impacto do clipe e, no disparo à distância, com a chegada do projétil. Verifique caminhada, corrida, carga, corte, mineração, colheita, marteladas, ataque e queda. Ajuste a passada à velocidade, o apoio ao terreno e os acessórios às mãos. Evite empilhar pessoas e impedir o acesso às portas. Teste obstáculos na diagonal, em curvas e com a câmera afastada.

### Refinamentos desta rodada

Mantenha a câmera do Reino do Lago com três distâncias, ancoragem sob o cursor, rotação, inclinação, inércia e gestos de dois dedos. Mostre os personagens 20% maiores que na primeira versão. Use a neblina negra no terreno e no minimapa. Preserve na partida salva a memória do que já se explorou. Oculte rivais, rótulos e projéteis fora da visão. Os objetivos públicos podem aparecer como pontos de interesse.

Identifique Aurora por índigo e sol dourado, Areia por ferrugem e losango marfim e Falcão por vinho e asas prateadas. Use a heráldica na seleção, nas praças, nos estandartes e nos combatentes. Preserve os materiais e as texturas das fachadas na ampliação. Inclua o retrato do modelo, estado, função e ações no menu de cada lote.

O Estábulo treina cavalaria leve, cavalaria pesada e arqueiros montados. Preserve o esqueleto, os movimentos dos cavalos, os encaixes dos cavaleiros e as rédeas do jogo anterior. As tropas comuns usam vantagens de classe. As habilidades acionáveis pertencem aos heróis. O Quartel permite um soberano por reino. Na versão de teste, Aurel cura e protege o grupo, Nadir acelera aliados e enfraquece inimigos e Elara amplia a visão e reforça o dano. Exiba raio, duração e recarga. A IA deve usar as mesmas habilidades. Confira o retorno ao recrutamento após a derrota do herói.

Ao selecionar tropas e tocar em um edifício rival, dê prioridade ao alvo indicado. Preserve a trégua, bloqueie fogo amigo e permita interromper a ordem por retirada. Sincronize a ação com o dano, varie os cortes, mostre a defesa, a reação ao impacto e a queda. Anime o colapso com poeira e entulho. Interrompa produção e bônus quando a estrutura cair. Mostre avisos com ilustração e permita localizar o incidente. Teste reconstrução e eliminação ao perder o Salão.

Mantenha as seis expedições e suas recompensas na partida. Aproxime tropas, resolva o confronto com os guardiões e exija seis segundos sem rivais no objetivo. Mostre os seis encontros com o Cervo de Âmbar, o Lince das Dunas, a Garça de Cobre, o Tatu de Basalto, o Condor do Poente e a Serpe da Crista. Use os modelos de ovelha e lobo do jogo anterior como fauna independente. O Dot deve conferir no Drive a pasta 04_Criaturas_e_reliquias antes de gerar no Meshy as fichas 004 e 092 a 102 do catálogo. Respeite a orientação de trabalhar uma ficha por vez, sem compras, duplicações ou alterações de plano. Valide os arquivos, materiais, proporções e a animação de cada modelo. Enquanto os arquivos não chegarem, os símbolos de encontro e de relíquia indicam os objetivos.

### Duração, estratégias e recompensas

Para esta primeira versão, use as seguintes hipóteses de balanceamento. Teste tréguas de 270, 180 e 120 segundos no Fácil, Normal e Difícil. Permita escolher a estratégia durante a partida.

- Prosperidade exige pelo menos 24 moradores, 460 de ouro, 140 de comida, 70% de satisfação e Ferreiro durante 45 segundos consecutivos.
- Domínio exige três soldados no círculo central de 14 m sem rivais dentro dele. Acumule 180 segundos após a trégua. Uma disputa pausa a contagem. Mostre o avanço dos três reinos.
- Conquista exige que apenas o próprio Salão continue de pé. Perder o Salão elimina o reino. Aos 25 minutos, encerre por pontuação com critérios públicos.
- Conceda insígnias por diversificar entregas, sustentar o povo, defender o reino, manter presença no centro e vencer por cada caminho. Persista as conquistas por dispositivo e apresente um resumo de partida. Em futuras rodadas, permita usar os títulos e brasões obtidos. Mantenha as regras iniciais iguais entre reinos.
- A disputa territorial serve de objetivo provisório enquanto a caravana estiver em espera. Guarde a escolta da caravana para validação separada. Preserve a lista de cortes do inventário, com a exceção dos encontros e relíquias pedidos nesta rodada.

### Verificação de cada versão

Use a mesma simulação do jogo para rodar partidas completas. Alterne posições, dificuldades, estratégias e sementes. Registre tempo, vencedor, motivo, entregas, estoques, unidades impedidas e colisões. Repita os cenários após correções. Teste a seleção circular por toque, a troca de tarefa com carga, o retorno em grupo e o salvamento no meio do transporte. Faça capturas do navegador em paisagem. Identifique separadamente as verificações em Android físico, as limitações visuais e as mecânicas ainda pendentes.

## Inventário original de produção

Os registros abaixo descrevem o estado dos modelos na entrega anterior. Conserve os links e a classificação de ativos, legados, rascunhos e itens em espera.

Inventário conferido no Drive no encerramento da rodada de 12/12/2026 às 23h58 (Rosário).

**49 GLBs entregues para o escopo ativo e 3 legados preservados.** Há também 1 rascunho não aprovado. Os 117 itens das fichas são o histórico do catálogo, não o total final do jogo.

Geração interrompida ao atingir o limite desta rodada: 1.287 créditos Meshy consumidos no projeto. O saldo da conta exibido ao fechar foi 1.030; nenhum crédito foi comprado e não houve mudança de plano.

## Fontes do projeto
- [Pasta Império Medieval](https://drive.google.com/drive/folders/1jGugk7mqqaW5AZFjrrLmZBVDpYUX9a9c)
- [Fichas completas de modelo e textura](https://drive.google.com/file/d/1F0zBYwAUYs1SWNpTGxidexuXmCOCntNY/view)
- [Catálogo visual](https://drive.google.com/file/d/11lA8yh8rT-lYNspWd1vhDVxo-NTvbDah/view)
- [Mapa e dados das Três Coroas](https://drive.google.com/drive/folders/1iIroc9dd0t-VT44685wqU-L8YYWvf5Gj): `mapa.json`, `alturas.f32.bin`, `estradas.u8.bin` e referências. Use esses dados como fonte do terreno jogável. `ilha.glb` e `mar.glb` são estudos opcionais, não substitutos do terreno.

## Entregues no escopo ativo (não gerar novamente)
- `033` Aurora · Salão Real → `01_Aurora/aur_salao.glb` · [GLB no Drive](https://drive.google.com/file/d/16kIclvnQSjBBYlVrMoxS1XPI0pfZSiQc/view)
- `035` Aurora · Casa → `01_Aurora/aur_casa.glb` · [GLB no Drive](https://drive.google.com/file/d/1aSg0Uqx_dOgwbHKG4JbHSVXOPL4N1RqU/view)
- `024` Aurora · Lenhador → `01_Aurora/aur_lenhador.glb` · [GLB no Drive](https://drive.google.com/file/d/1ssu2VsP9RcoaBvoPT8EbmhXwTWolIKCs/view)
- `038` Aurora · Quartel → `01_Aurora/aur_quartel.glb` · [GLB no Drive](https://drive.google.com/file/d/1wP5HgtGhAJVPbc2ZhgGtTp8bcCkxsfHK/view)
- `012` Aurora · Arqueiro → `01_Aurora/aur_arqueiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1PkE0sVNGBgUzc2fo9XKc8Cnp2PIpkV2-/view)
- `009` Aurora · Espadachim → `01_Aurora/aur_espadachim.glb` · [GLB no Drive](https://drive.google.com/file/d/1qoj8atYnE9XayTPIZjTVfB2Qq_RxyEQm/view)
- `027` Aurora · Agricultora → `01_Aurora/aur_agricultora.glb` · [GLB no Drive](https://drive.google.com/file/d/1-YaMPh0-V8bW1Szj3RfmLQkx6Uib7B-k/view)
- `080` Aurora · Lavoura → `01_Aurora/aur_lavoura.glb` · [GLB no Drive](https://drive.google.com/file/d/1NuqLIF6sKM-_1bFO8B7w-e8u9TrV0gS0/view)
- `021` Aurora · Soberano → `01_Aurora/aur_rei.glb` · [GLB no Drive](https://drive.google.com/file/d/1lZCnUtw3MWDRdR2HuiNOJiaE6sIaN9Qw/view)
- `030` Aurora · Mineiro → `01_Aurora/aur_mineiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1uAfJQAFHvakZHL8iIjlEqj5AC_6gARVR/view)
- `041` Aurora · Estábulo → `01_Aurora/aur_estabulo.glb` · [GLB no Drive](https://drive.google.com/file/d/1baK193u6QRsgWuhubNgvUN6vsVdtFLuR/view)
- `034` Falcão · Salão Real → `03_Falcao/fal_salao.glb` · [GLB no Drive](https://drive.google.com/file/d/1k0OepDvGessilybwJAN0KNj6qp3XVFud/view)
- `023` Falcão · Soberano → `03_Falcao/fal_rei.glb` · [GLB no Drive](https://drive.google.com/file/d/1THJrR5wjAIN_9u_2V-XOGuxbdG2lESMn/view)
- `022` Areia · Soberano → `02_Areia/are_rei.glb` · [GLB no Drive](https://drive.google.com/file/d/1SfviiG6EYVpllj6lZ7LY1BlLL2HFFcVS/view)
- `036` Areia · Casa → `02_Areia/are_casa.glb` · [GLB no Drive](https://drive.google.com/file/d/1v-pqSvVIC_SFHnGAIiqYxm4HXlYe9SNz/view)
- `037` Falcão · Casa → `03_Falcao/fal_casa.glb` · [GLB no Drive](https://drive.google.com/file/d/11pIlx0AVQizSh948M7mLFRhjmRu4V6ej/view)
- `039` Areia · Quartel → `02_Areia/are_quartel.glb` · [GLB no Drive](https://drive.google.com/file/d/1P98rKupnXhChOc-8u0aILuDBy9Whv2xN/view)
- `040` Falcão · Quartel → `03_Falcao/fal_quartel.glb` · [GLB no Drive](https://drive.google.com/file/d/1kgwS0l2VOdWMAUodAiufmIPjXKyDl5Um/view)
- `007` Areia · Lanceiro → `02_Areia/are_lanceiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1wHuDtRslnjvDaGaAh4J1-UG98ieaojrI/view)
- `008` Falcão · Lanceiro → `03_Falcao/fal_lanceiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1HoByRykbCweXEDeyUfLQ7ln-_Hsx0sC7/view)
- `010` Areia · Espadachim → `02_Areia/are_espadachim.glb` · [GLB no Drive](https://drive.google.com/file/d/1OgBYEdPkePyATz3RIknMunrri_0tHP_k/view)
- `011` Falcão · Espadachim → `03_Falcao/fal_espadachim.glb` · [GLB no Drive](https://drive.google.com/file/d/13aRM0nCHCdi2K12JXmCN0T-S2b2lKTwm/view)
- `013` Areia · Arqueiro → `02_Areia/are_arqueiro.glb` · [GLB no Drive](https://drive.google.com/file/d/15bl3jyjGEQawlFtue2U5ArKYaBkxwV9G/view)
- `014` Falcão · Arqueiro → `03_Falcao/fal_arqueiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1eDkMsg-zJC0l1HStx8LvYPAhLP9tneA-/view)
- `025` Areia · Lenhador → `02_Areia/are_lenhador.glb` · [GLB no Drive](https://drive.google.com/file/d/1tQY1wpX8NpGPegjlG8-5QShOaY7eNWr6/view)
- `026` Falcão · Lenhador → `03_Falcao/fal_lenhador.glb` · [GLB no Drive](https://drive.google.com/file/d/107xu7eVp3qnqVa6nQtzpa-HLwCzdhIp4/view)
- `081` Areia · Lavoura → `02_Areia/are_lavoura.glb` · [GLB no Drive](https://drive.google.com/file/d/1hjWiK59rpxb99qkuMU1thsZfuRseLsp6/view)
- `082` Falcão · Lavoura → `03_Falcao/fal_lavoura.glb` · [GLB no Drive](https://drive.google.com/file/d/1Q7RV6VQ3S3wlS0DNUsZEqVAexVE9aSK0/view)
- `065` Aurora · Torre → `01_Aurora/aur_torre.glb` · [GLB no Drive](https://drive.google.com/file/d/18UgarnsE5t_gr3HJZiH-YaCn3S0Z1Vt5/view)
- `066` Areia · Torre → `02_Areia/are_torre.glb` · [GLB no Drive](https://drive.google.com/file/d/1KXu_bcmr3U2iHax9IVCjJgIabuoaa7Gn/view)
- `067` Falcão · Torre → `03_Falcao/fal_torre.glb` · [GLB no Drive](https://drive.google.com/file/d/11Mxrqps2dLt1e1GMSEdRhAbPT8uMt_2x/view)
- `001` Falcão · Cavaleiro pesado → `03_Falcao/fal_cavaleiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1yWqepEzHKt85oH7uORwJ2lGzaoIZMGsK/view)
- `002` Aurora · Lanceiro → `01_Aurora/aur_lanceiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1DVi5WkUTMVcnteRr6PQl4bSPUGv-CoyC/view)
- `003` Areia · Salão Real → `02_Areia/are_salao.glb` · [GLB no Drive](https://drive.google.com/file/d/1dcLWqABcegMvOf8f05w3vWFjtmAWHXW_/view)

- `059` Aurora · Ferreiro → `01_Aurora/aur_ferreiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1KcUM3VkC2-f2D4ODsqQnJ9Izh9AgrPoy/view)
- `060` Areia · Ferreiro → `02_Areia/are_ferreiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1WWLsLKDEJOTviz2Ovk_T9SLWZsGH5Mj9/view)
- `061` Falcão · Ferreiro → `03_Falcao/fal_ferreiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1BQRTpLKGUtWcxv11bh00yTjJixxJ7fx_/view)
- `109` Ferro → `05_Mundo/ferro.glb` · [GLB no Drive](https://drive.google.com/file/d/1qP3oHNnWxeq5xx6BM5Szm1jutcfE_Noa/view)
- `110` Ouro → `05_Mundo/ouro.glb` · [GLB no Drive](https://drive.google.com/file/d/1u05ng9WH0cwZzWoPamACm5cBhlAhFNDL/view)
- `105` Pinheiro → `05_Mundo/pinheiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1JNjxJcOPOn4yThozuGMTIg1wQGcdBouw/view)
- `042` Areia · Estábulo → `02_Areia/are_estabulo.glb` · [GLB no Drive](https://drive.google.com/file/d/1_16XogXh2T0Yb5lylqHnIQhcYCu6MOdA/view)
- `043` Falcão · Estábulo → `03_Falcao/fal_estabulo.glb` · [GLB no Drive](https://drive.google.com/file/d/1nL47UVeJiVxAsegNvagYNOD4WfXu-OL2/view)
- `031` Areia · Mineiro → `02_Areia/are_mineiro.glb` · [GLB no Drive](https://drive.google.com/file/d/10HhWNbh5YVZ7z0daXz_kBOXRZeOhGx8Y/view)

- `032` Falcão · Mineiro → `03_Falcao/fal_mineiro.glb` · [GLB no Drive](https://drive.google.com/file/d/1PDHMcVIFXFl54JwUf1qYt8RSgc0oVrep/view)
- `028` Areia · Agricultora → `02_Areia/are_agricultora.glb` · [GLB no Drive](https://drive.google.com/file/d/1P1MYSOnWOKVOJszk6sxxsgrj2t6GQfuV/view)
- `029` Falcão · Agricultora → `03_Falcao/fal_agricultora.glb` · [GLB no Drive](https://drive.google.com/file/d/1KGiVnLEKIKVWNZ8oRQUysIgNhgPGUGhW/view)

- `015` Aurora · Cavaleiro leve → `01_Aurora/aur_batedor.glb` · [GLB no Drive](https://drive.google.com/file/d/1v4aiAR8f-8Xc8gL7kW3YIYl-a4N5Jrp5/view)
- `016` Areia · Cavaleiro leve → `02_Areia/are_batedor.glb` · [GLB no Drive](https://drive.google.com/file/d/1xmElQkF6zi_CiB5S8CXW74pGseWHG-zj/view)
- `017` Falcão · Cavaleiro leve → `03_Falcao/fal_batedor.glb` · [GLB no Drive](https://drive.google.com/file/d/1VVv3h-D6_FhUXH-p94KaHXSC5l3OZb2w/view)

## Legado (preservar no Drive, não integrar)
- `062` Aurora · Porto → `01_Aurora/aur_porto.glb` · [GLB no Drive](https://drive.google.com/file/d/1CsuZ2G3dns4NucPK3rGIEnr6GNw7IprK/view)
- `047` Aurora · Mercado → `01_Aurora/aur_mercado.glb` · [GLB no Drive](https://drive.google.com/file/d/1jWFKrV29xP3sNL8efc7BvufjhtpBaJ9l/view)
- `063` Areia · Porto → `02_Areia/are_porto.glb` · [GLB no Drive](https://drive.google.com/file/d/1qoVf5dupJivmjuNImU9HkAeSlf14t0lB/view)

## Rascunho (não integrar)
- Carvalho: [carvalho_rascunho.glb](https://drive.google.com/file/d/1IvrUSEpmEIfz3qBAjKXvcIeUD-W4uzxt/view), 6.490 triângulos, PBR interno. A copa não foi reconstruída corretamente e há base e fragmentos destacados. A ficha 106 continua pendente.

## Pendentes por prioridade (sujeitos a revisão e créditos)
- `106` Carvalho → `05_Mundo/carvalho.glb`
- `107` Tamareira → `05_Mundo/tamareira.glb`
- `071` Aurora · Muralha → `01_Aurora/aur_muralha.glb`
- `072` Areia · Muralha → `02_Areia/are_muralha.glb`
- `073` Falcão · Muralha → `03_Falcao/fal_muralha.glb`
- `074` Aurora · Portão → `01_Aurora/aur_portao.glb`
- `075` Areia · Portão → `02_Areia/are_portao.glb`
- `076` Falcão · Portão → `03_Falcao/fal_portao.glb`
- `068` Aurora · Forte → `01_Aurora/aur_forte.glb`
- `069` Areia · Forte → `02_Areia/are_forte.glb`
- `070` Falcão · Forte → `03_Falcao/fal_forte.glb`
- `005` Aurora · Cavaleiro pesado → `01_Aurora/aur_cavaleiro.glb`
- `006` Areia · Cavaleiro pesado → `02_Areia/are_cavaleiro.glb`
- `044` Aurora · Oficina → `01_Aurora/aur_oficina.glb`
- `045` Areia · Oficina → `02_Areia/are_oficina.glb`
- `046` Falcão · Oficina → `03_Falcao/fal_oficina.glb`
- `077` Aurora · Bandeira → `01_Aurora/aur_bandeira.glb`
- `078` Areia · Bandeira → `02_Areia/are_bandeira.glb`
- `079` Falcão · Bandeira → `03_Falcao/fal_bandeira.glb`
- `018` Aurora · Arqueiro montado → `01_Aurora/aur_arqueiro_montado.glb`
- `019` Areia · Arqueiro montado → `02_Areia/are_arqueiro_montado.glb`
- `020` Falcão · Arqueiro montado → `03_Falcao/fal_arqueiro_montado.glb`
- `004` Cervo de Âmbar → `04_Criaturas_e_reliquias/cervo.glb`
- `092` Lince das Dunas → `04_Criaturas_e_reliquias/lince.glb`
- `093` Garça de Cobre → `04_Criaturas_e_reliquias/garca.glb`
- `094` Tatu de Basalto → `04_Criaturas_e_reliquias/tatu.glb`
- `095` Condor do Poente → `04_Criaturas_e_reliquias/condor.glb`
- `096` Serpe da Crista → `04_Criaturas_e_reliquias/serpe.glb`
- `097` Frasco de âmbar → `04_Criaturas_e_reliquias/frasco.glb`
- `098` Ampulheta de areia → `04_Criaturas_e_reliquias/ampulheta.glb`
- `099` Luneta de cobre → `04_Criaturas_e_reliquias/luneta.glb`
- `100` Selo de basalto → `04_Criaturas_e_reliquias/selo.glb`
- `101` Bússola do poente → `04_Criaturas_e_reliquias/bussola.glb`
- `102` Berrante da crista → `04_Criaturas_e_reliquias/berrante.glb`
- `050` Aurora · Igreja → `01_Aurora/aur_igreja.glb`
- `051` Areia · Igreja → `02_Areia/are_igreja.glb`
- `052` Falcão · Igreja → `03_Falcao/fal_igreja.glb`
- `108` Arbusto → `05_Mundo/arbusto.glb`
- `112` Rocha de encosta → `05_Mundo/rocha.glb`
- `114` Marco da trilha → `05_Mundo/trilha.glb`
- `115` Marco do guardião → `05_Mundo/fronteira.glb`
- `116` Ilha das Três Coroas → `05_Mundo/ilha.glb`
- `117` Mar da ilha → `05_Mundo/mar.glb`

## Retirados pelo Eduardo (não gerar)
Portos, mercados, universidades, tavernas, argila e ovelhas foram retirados. O catálogo original não contém ficha de ovelha. Os itens que já existiam estão listados em Legado.

- `064` Falcão · Porto → `03_Falcao/fal_porto.glb`
- `048` Areia · Mercado → `02_Areia/are_mercado.glb`
- `049` Falcão · Mercado → `03_Falcao/fal_mercado.glb`
- `111` Argila → `05_Mundo/argila.glb`
- `056` Aurora · Universidade → `01_Aurora/aur_universidade.glb`
- `057` Areia · Universidade → `02_Areia/are_universidade.glb`
- `058` Falcão · Universidade → `03_Falcao/fal_universidade.glb`
- `053` Aurora · Taverna → `01_Aurora/aur_taverna.glb`
- `054` Areia · Taverna → `02_Areia/are_taverna.glb`
- `055` Falcão · Taverna → `03_Falcao/fal_taverna.glb`

## Em espera (não gerar sem nova definição)
Frota fica em espera por depender dos portos. Cavalo de tração, carroça e marco da caravana aguardam definição. Não gerar uma criatura substituta sem aprovação.

- `089` Aurora · Galera real → `01_Aurora/aur_galera.glb`
- `090` Areia · Galera real → `02_Areia/are_galera.glb`
- `091` Falcão · Galera real → `03_Falcao/fal_galera.glb`
- `086` Aurora · Navio mercante → `01_Aurora/aur_mercante.glb`
- `087` Areia · Navio mercante → `02_Areia/are_mercante.glb`
- `088` Falcão · Navio mercante → `03_Falcao/fal_mercante.glb`
- `104` Carroça da caravana → `05_Mundo/caravana.glb`
- `103` Cavalo de tração → `05_Mundo/cavalo.glb`
- `083` Aurora · Barco de pesca → `01_Aurora/aur_pesca.glb`
- `084` Areia · Barco de pesca → `02_Areia/are_pesca.glb`
- `085` Falcão · Barco de pesca → `03_Falcao/fal_pesca.glb`
- `113` Marco da caravana → `05_Mundo/praca.glb`

## Verificações antes da integração
- Salão Real de Aurora: 24.862 triângulos, 10,05 MB, texturas PBR internas. Conferir escala, implantação e colisores no jogo.
- Cavaleiro pesado do Falcão: matriz de 4.266.766 triângulos e 163,7 MB; precisa de uma versão leve e de rig antes de entrar no jogo no Android.
- Lanceiro de Aurora: 25.919 triângulos, PBR 2K, 1,80 m, base decorativa removida; estático.
- Salão Real de Areia: 24.233 triângulos, PBR 2K, escala uniforme de 26 m de largura (profundidade da peça ≈22,45 m); conferir a área ocupada e a entrada no jogo. Sem interiores ou colisores de gameplay verificados.
- Alguns modelos têm base visível: revisar lanceiro do Falcão, lenhador de Areia e fundações de edifícios antes de instanciar.
- Começar com salão real, casas, trabalhadores, lavouras, quartéis, torres, estábulos, ferreiros e coleta de madeira, ferro, ouro e comida. Validar escala, colisões, entradas, coleta e recrutamento no navegador Android horizontal.
- Conferir o telhado do estábulo de Falcão e a copa esparsa do pinheiro em jogo.
- Nos cavaleiros leves, conferir a separação entre cavalo e cavaleiro antes de criar rig e animações.
- Os GLBs são estáticos: rig, animações, colisores e testes dentro do jogo ainda não foram verificados. Usar o terreno oficial e preservar os nomes e caminhos. Não houve alteração de código nesta entrega.
