# Varkor, o Dragão da Caldeira

O anúncio dá tempo de preparar uma expedição. Uma estratégia é deslocar cavalaria cedo, deixar uma vigia na rota de chegada do adversário e segurar a infantaria para a disputa do Coração. Outro reino pode investir no centro durante a caçada.

## Onde e quando procurar

Uma clareira de fronteira é escolhida pela semente da partida. Sudeste fica em (90, 52), Sudoeste em (−90, 52) e Norte em (0, −104), em metros nos eixos X e Z. A Fortaleza Imperial permanece no centro. A localização fica oculta até o aviso público, 35 s antes do despertar. O losango vermelho no minimapa marca a clareira. Os seis outros encontros continuam ativos e variam de posição entre partidas.

| Dificuldade | Fim da trégua | Anúncio | Despertar |
|---|---:|---:|---:|
| Fácil | 4:30 | 4:50 | 5:25 |
| Normal | 3:00 | 3:20 | 3:55 |
| Difícil | 2:00 | 2:20 | 2:55 |

Abra **Conselho → Expedições → Varkor**. Depois do anúncio use **Ver local** ou envie a seleção militar. Sem seleção, o botão de envio mobiliza até seis tropas próximas ao destino. Uma ordem pessoal de expedição mantém o controle do exército com o jogador.

## Encontro e disputa

- **840 PV.** Varkor reaparece sete minutos após a captura do Coração, com novo aviso 35 s antes. Varkor permanece na clareira. O corpo reserva 4 m de raio durante a luta.
- **Mordida.** O alvo mais próximo a menos de 7 m recebe 17 de dano após meio segundo se permanecer ao alcance. Intervalo mínimo de 2 s.
- **Sopro.** O dragão marca a posição da tropa mais distante num raio de 23 m. O círculo de 5,5 m de raio explode após 2 s. Use **Esquivar agora** ou mande a tropa sair do círculo. A esquiva depende da distância, do caminho e do tempo restante.
- **Fúria.** A partir de 336 PV, o próximo sopro é antecipado. A cada 5 s pode marcar um novo ataque de 52 de dano. Na primeira fase o intervalo é 8 s e o dano é 38. Escudos e enfraquecimento reduzem o dano.
- **Retirada.** Após 14 s sem tropas a até 23 m, o dragão ferido recupera a vida e apaga as contribuições da tentativa. Trabalhadores ficam fora da luta e da captura.
- **Ouro.** A queda paga 150 no total. São 120 proporcionais ao dano efetivo da tentativa e 30 pelo golpe final. Um impacto acima da vida restante só conta até esse limite. Se Aurora tirar 630 PV e Areia tirar os 210 finais, recebem 90 e 60 de ouro. Os lobos usam a mesma divisão sobre 35 de ouro.
- **Heróis.** Cada reino que causou dano concede 60 XP ao seu herói vivo a menos de 28 m na queda, ou 25 XP por lobo. Cada 50 XP dão +8% de dano, até três graus. O progresso sobrevive ao novo recrutamento na mesma partida.
- **Coração.** Após a queda, qualquer reino pode manter tropas a menos de 8 m por 6 s seguidos sem adversários. A ausência de tropas ou uma disputa reinicia a captura. Até um terceiro reino pode tomar o prêmio. A conquista **Coroa roubada** reconhece quem toma o Coração após o golpe final de um rival.
- **Poder por 90 s.** Na captura, os militares vivos do reino recuperam até 40 PV cada. O reino vencedor recebe +35% de dano contra unidades e criaturas, +60% contra construções e +25% nas novas cargas de recursos, arredondadas para inteiros. Os dois bônus de dano são alternativos conforme o alvo. O bônus de coleta é aplicado ao formar a carga. Tributos e ouro de expedições ficam de fora.

## Conselho Real

Aos 30 s o Conselho abre sua primeira sessão. Uma recomendação acompanha a pauta e o jogador pode escolher qualquer das três opções. As duas pautas se alternam a cada 120 s. Um decreto entra em vigor ao ser escolhido, termina na troca da pauta e fica registrado nas atas. Uma decisão tardia dura só o restante da sessão. **Aldeia** permite escolher os decretos manualmente. **Tudo** também delega o voto.

| Pauta | Decreto | Benefício | Custo |
|---|---|---|---|
| 1 | Celeiros da Coroa | +40% na lavoura | −20% nos impostos arrecadados |
| 1 | Convocação | −20% no ouro do recrutamento | +25% de consumo de alimentos |
| 1 | Rede de vigias | +25% no alcance da visão e vigias gratuitas | −20% na velocidade das obras |
| 2 | Feira franca | +35% de ouro nas minas | −8 pontos na satisfação desejada |
| 2 | Carta das guildas | +40% na velocidade das obras | +15% no ouro do recrutamento |
| 2 | Estradas reais | +15% na velocidade das tropas e dos civis carregados | −25% nos impostos arrecadados |

## Reconhecimento

Um herói ou cavaleiro leve pode instalar uma vigia no local onde está por 15 de madeira. Ela revela 55 m por 90 s. Intervalo de 35 s, distância mínima de 15 m entre vigias próprias e limite de duas por reino. A terceira substitui a mais antiga. Para derrubar uma vigia rival, permaneça a até 6 m por 4 s sem defensores. Veja os tempos e mova a câmera pelo painel **Conselho → Visão do reino**.

O preto cobre territórios desconhecidos. O cinza guarda a memória do terreno. Círculos vazios no minimapa indicam a última posição conhecida de tropas inimigas por até 12 s. O reconhecimento usa raios de alcance, sem bloqueio ótico por árvores e construções. Os nove campos de capim alto dão cobertura imediata às tropas. Para ver quem está lá, entre no mesmo campo, coloque uma vigia dentro dele ou use Olhos do falcão. Veja [Emboscadas](README.md#emboscadas-no-capim-alto). O dragão tem anúncios públicos, mas sua vida e os danos em tempo real exigem visão. A IA usa observações locais, placares públicos e a geografia das praças.

## Arte e integração do Dot

O arquivo do Drive está em `src/encounters/varkor.glb`. A malha tem 30.206 triângulos e veio sem esqueleto ou animações. O jogo cria uma estrutura de ossos em `src/varkor.js`, calcula os pesos dos vértices e anima a respiração, as asas, a cauda, a mordida, o sopro e a queda. A origem das chamas acompanha a boca. Os prazos de dano vêm da simulação. O encaixe dos ossos foi feito para esta malha específica. Revalide os pontos de apoio se trocar a arte.

Com visão da arena, clique no modelo para abrir a expedição. Com um grupo militar selecionado, clique para mandar o grupo atacar. Durante a marcação do sopro, pressione **X** ou toque em **Esquivar agora**. O aviso dura dois segundos de simulação. Para aprender o tempo da esquiva, use 1×.

O jogo não depende do Drive durante a partida. Execute `npm run offline` para incorporar a malha no HTML. Consulte [TESTES.md](TESTES.md) para repetir as verificações. O arquivo DOT-DRAGAO.txt é o pedido original de arte.
