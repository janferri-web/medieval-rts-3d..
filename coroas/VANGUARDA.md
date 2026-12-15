# Três Coroas 1.3 • Vanguarda

## Jogar

1. Construa o Quartel para liberar infantaria ou o Estábulo para liberar cavalaria. A partida começa com o herói e doze trabalhadores.
2. Entre em **Exército** e toque no tipo desejado. O reforço aparece na praça, selecionado. Cada toque em **+** acrescenta um soldado ao grupo. O painel **Ordens** mostra as demais ações.
3. Toque no terreno ou no minimapa para mover o grupo. Quem já estava em campo conserva as ordens anteriores. Ao recrutar manualmente com o Conselho no comando, você assume o controle das tropas e mantém a economia delegada.

![Dois reforços na praça](verificacao/vanguarda/prontos.png)

Cada reforço consome os recursos indicados e converte um civil. O reino preserva três civis e protege as obras em andamento. Uma carga já coletada continua até o Salão e entra no estoque uma vez. Em partidas antigas, o jogo conclui o treino já pago ao carregar e preserva a proporção de vida dos heróis.

- A escala passa de 1,70 para 1,80. É um aumento de 5,9% sobre a versão 1.2 e de 25% sobre a escala original de 1,44. O ajuste visual é comum aos personagens, montarias e lobos. O zoom, ângulo e alcance dos ataques foram mantidos.
- Aurel, Nadir e Elara passam de 290 a 320 PV e de 28 a 31 de dano básico. Continuam ganhando XP, graus, especializações e equipamentos. O retorno após uma queda exige 45 segundos de espera e recursos.
- O recrutamento dispensa a fila e o percurso até o edifício. Convocação reduz em 20% o ouro do recrutamento com consumo de alimentos 25% maior. Carta das guildas acelera as obras em 40% e eleva o custo em ouro do recrutamento em 15%.

![Três montarias selecionadas](verificacao/vanguarda/cavalaria.png)

## Comparação e reprodução

Use Node.js compatível com Vite 8, execute `npm ci` e depois `npm test`. Gere a versão independente com `npm run offline`. Para Android, siga as instruções da pasta android-vanguarda. As chaves privadas ficam fora da distribuição.

Com dois agricultores, cinco mineradores de ouro, dois de ferro, dois lenhadores e um construtor, a mediana do terceiro soldado caiu de 60,25 para 30,25 segundos desde o início. Aos cinco minutos, ambos os grupos tinham mediana de 11 soldados. Com um agricultor, o estoque ficou abaixo de 20 alimentos nos nove testes. Com dois, em nenhum. São 27 aberturas por versão, nove por estratégia. Use `node test/abertura.js`. Dados da [1.2](verificacao/marcha/depois.jsonl) e da [1.3](verificacao/vanguarda/abertura.jsonl).

Nas 81 partidas automáticas, todas encerradas por conquista, Aurora e Areia venceram 30 vezes cada, e Falcão, 21. A simulação não detectou estoques inválidos, trajetos bloqueados, cruzamentos de células proibidas ou paradas de 30 segundos em movimento. Isso não mede sobreposição visual dos modelos. A duração média cresceu de 15min10s para 20min58s. Cerca de 75% do acréscimo ocorreu após a queda do primeiro Salão.

- `node test/matches.js 81 verificacao/vanguarda/fases13.json 8102 --aldeia` mede os mesmos cenários da versão anterior com três dificuldades, três planos por reino e até duas lavouras adicionais. Veja [versão 1.2](verificacao/vanguarda/fases12.json) e [versão 1.3](verificacao/vanguarda/fases13.json). O teste alterna o reino do jogador automaticamente e utiliza o Conselho para todos. Resultados de IA não estimam taxas de vitória humanas.
- `npm run dev -- --port 5194` e `python test/marchaUI.py` testam a interface por toque com Playwright. O teste Android usa o conteúdo do APK no Chromium. A instalação no aparelho físico ainda precisa ser validada.
- `python test/duelo.py` simula duas alternativas em cópias temporárias, sem alterar o jogo. Elas antecipam a escalada de dano contra edifícios para três minutos após a primeira queda, respeitando o limite de 25 minutos. A segunda antecipa também o comportamento de Guerra Total da IA. Os dois testes usam o mesmo lote de 81 cenários.

## Próximo ajuste em avaliação

Nas simulações com [escalada de cerco antecipada](verificacao/vanguarda/cerco.json), a média caiu para 19min27s. Em 53 dos 81 cenários, o jogo acabou antes. Quatro mudaram de vencedor. [Antecipar também as decisões da IA](verificacao/vanguarda/guerra.json) reduziu a média para 19min03s com 18 mudanças de vencedor. A primeira opção preservou mais resultados. A versão 1.3 distribuída mantém a Guerra Total aos 25 minutos.
