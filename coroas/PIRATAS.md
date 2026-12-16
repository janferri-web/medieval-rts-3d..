# Três Coroas · Companhia Negra

## Jogar

Extraia todo o ZIP em uma pasta. Abra **Tres-Coroas.html** para jogar normalmente. Use um navegador com WebGL 2 e aceleração gráfica.

Para praticar, abra **Treino-Piratas.html** com os dois arquivos na mesma pasta. O atalho abre o jogo com Aurel perto da mina de ouro e três piratas a caminho. A simulação avança até a chegada deles. Os reis ficam parados nesse exercício. A carreira e a partida principal ficam separadas do treino. Recarregue a página do treino para repetir.

Se o navegador bloquear arquivos locais, inicie um servidor na pasta extraída com `python -m http.server 8080 --bind 127.0.0.1` e abra [o treino](http://127.0.0.1:8080/Treino-Piratas.html) ou [a partida](http://127.0.0.1:8080/Tres-Coroas.html).

## Defender a aldeia

O aviso de piratas indica o posto escolhido. Toque na mensagem para localizar a ameaça. A caveira com borda vermelha marca os saqueadores visíveis. A pequena faixa amarela mostra o progresso do saque. Quando a borda fica dourada, aquele pirata leva parte da carga. Use o ataque normal ou uma técnica e dê prioridade aos portadores. Cada carga interceptada volta à aldeia de origem. Os guardas e as torres também podem defender o posto.

## Quando acontece

- O reino precisa passar pelo menos cinco minutos sem combates, marchas do rei, expedições em campo, tropas distantes nem incursões inimigas na aldeia. A contagem considera o reino inteiro, inclusive no Modo Herói.
- São necessárias 600 unidades entregues por trabalhadores durante o período, oito trabalhadores disponíveis, Salão com pelo menos 85% de vida e 350 unidades de madeira, alimento ou ouro em um mesmo estoque. O recurso elegível mais abundante determina o posto. A mesma regra vale para os três reinos.
- O aviso chega 25 segundos antes da aproximação. Se o reino perder as condições durante o aviso, a ameaça é cancelada. Uma batalha entre reinos durante a incursão leva os piratas a recuar. Cada reino tem oito minutos de proteção após o evento e precisa voltar a produzir. Só ocorre uma incursão por vez no mapa. A Guerra Total encerra a janela de saques.
- Cada um dos três piratas tem 82 PV e precisa ficar quatro segundos no posto. O teto conjunto é de 9% de um único recurso, até 90 unidades, respeitando uma reserva de 120. Cada integrante tem uma cota fixa e os demais não herdam a parte de quem cai. Quem cai antes de fugir devolve sua cota. O ouro pessoal do herói fica intacto.
- Os trabalhadores próximos que atuam no posto param por cinco segundos e retomam a tarefa. Cada pirata pode revidar uma vez contra um combatente, com até seis pontos de dano e sem golpe fatal. Nenhum prédio sofre dano dos piratas. Abates de piratas não contam para a vitória nem geram ouro, Glória ou XP.

## Desenvolvimento

Os parâmetros ficam em `src/config/melhorias.js`, no bloco `PIRATAS`. A lógica fica em `src/pirates.js`. O uniforme usa o espadachim, o esqueleto e os clipes já existentes. A tintura de tecido e a estampa ficam em `src/units/CharacterAssets.ts` e `src/pirateLivery.js`.

Na pasta coroas, use Node.js 24 e execute `npm ci`, `npm test` e `npm run offline`. Para verificar apenas esta mecânica, execute `node test/piratas.js`. Para simular três reinos, três dificuldades e dois modos por dez minutos de jogo, execute `node test/simularPiratas.js`. Com `npm run dev`, abra a página inicial com o sufixo `#treino-piratas` para praticar.
