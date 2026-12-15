# Três Coroas • Guia da aldeia

## Comande a coleta

Toque em uma pessoa ou ative **Círculo** e arraste do centro do grupo para fora. Confira o número de selecionados na barra. Toque na árvore, mina de ouro, mina de ferro ou lavoura. Só a equipe marcada muda de tarefa. **Recolher** chama o grupo de volta ao Salão.

![Grupo de doze em frente ao bosque](verificacao/aldeia/bosque.png)

Quem já tem uma carga faz a entrega antes de seguir ao novo destino. Os recursos continuam renováveis. A coleta em uma árvore procura espaço livre próximo ao tronco. Em bosque denso, os trabalhadores se distribuem pela borda acessível.

## Escolha o lugar da obra

Abra **Construir** e escolha uma miniatura. Se quiser designar uma equipe, selecione os trabalhadores antes de abrir o menu. Sem seleção, o jogo escolhe um construtor disponível, dando preferência a quem está livre.

![Menu de construções e custos](verificacao/aldeia/construir.png)

Toque no mapa para mover a prévia. **Girar** muda a orientação em 90°. Quando o contorno estiver verde, pressione **Confirmar**. O custo é descontado só nesse momento.

![Lavoura com área livre e confirmação](verificacao/aldeia/previa.png)

Se aparecer vermelho, consulte o motivo ao lado de **Girar**. Mantenha o centro da obra até 112 m da praça. Evite estradas principais, terrenos inclinados, árvores, áreas de eventos, unidades e acessos a outros edifícios. Se os construtores mudarem de tarefa, toque na obra com outro grupo selecionado para retomá-la.

![Sobreposição bloqueada](verificacao/aldeia/bloqueio.png)

## Abra outra plantação

Escolha **Construir → Plantação**. Cada plantação custa **40 de madeira e 20 de ouro**. É possível cultivar vários terrenos ao mesmo tempo. A equipe que termina a obra já começa a colher ali. O rendimento básico é de 22 alimentos por carga entregue ao Salão. Para escolher entre várias lavouras, toque diretamente no campo desejado.

![Plantação com canteiros de trigo](verificacao/aldeia/plantacao.png)

## Acompanhe a partida

O aviso no mapa usa um símbolo e uma frase curta. Toque no aviso com a mira para ver o local. Abra **Menu → Avisos** para ver os últimos 12 registros. Na ficha do dragão, abra **Combate e recompensas** para ler as regras completas.

![Alerta de ataque com atalho para o local](verificacao/aldeia/aviso.png)

O comando **Salvar** guarda a partida no navegador. Para continuar, use o mesmo navegador, perfil e endereço. Ao baixar o HTML, guarde-o em um local estável.

## Verificação desta versão

- Execute `npm ci` e `npm test`. Os cenários de aldeia testam os três reinos, sete obras por reino, mais de uma lavoura, ordens de coleta, entregas, interrupção, falta de recursos, rotação, recarga e caminhos.
- Execute `node test/matches.js 81 verificacao/aldeia/partidas.json 8102 --aldeia`. Em 81 partidas automáticas com três dificuldades e aberturas de zero, uma ou duas lavouras adicionais, houve 81 vitórias por conquista. Nenhuma colisão com a grade, falha de rota, parada prolongada em movimento ou estoque inválido foi registrada. [Dados completos](verificacao/aldeia/partidas.json).
- Rode `npm run dev -- --port 5187` e, em outro terminal, `python test/settlementUI.py` para testar a interface com toque em 844 × 390.
- Rode `npm run offline` e `python test/settlementOffline.py` para validar o HTML portátil. O teste permite carregar apenas o HTML pelo servidor local e desliga a rede. Os testes de navegador requerem Playwright para Python e Chromium em /usr/bin/chromium. Não medem o desempenho de um aparelho Android físico.
