# Três Coroas • Conquista militar

[Guia com imagens do jogo](Guia-Conquista.html) · [Como jogar e gerar o HTML](README.md)

Para vencer, mantenha seu Salão Real de pé até a queda dos outros dois. Basta ser o último sobrevivente, mesmo que um rival tenha eliminado o outro. A partida termina empatada se todos os Salões restantes caírem no mesmo passo da simulação. Ouro, território e tempo deixaram de encerrar partidas. A queda do seu Salão já mostra a derrota na tela.

## Três decisões para a primeira partida

1. **Equipar ou recrutar.** Cada reino tem um Salão de 1.750 PV, um herói, 12 trabalhadores e espaço para 15 moradores. A Coroa custa 105 dos 120 de ouro iniciais. Experimente priorizar a primeira leva de soldados e comprar a Coroa com o rendimento da aldeia.
2. **Disputar o centro ou preparar a caçada.** Toque no indicador de trégua e em **Ver Fortaleza no mapa**. A captura só começa após a trégua. Deixe pelo menos três militares, incluindo o herói se quiser, a até 14 m do centro por 25 s. Um militar rival já basta para fazer a barra recuar. O herói presente ganha 20 XP.
3. **Atacar ou defender a bandeira.** Você conserva a Fortaleza mesmo ao sair. O dono recebe visão em 68 m, +25% contra edifícios e uma entrega de 25 alimentos e 20 de ouro por minuto. Uma disputa ou tentativa de captura adia a entrega. A queda do reino libera o centro. Um rival que tomar a praça herda os benefícios.

## Varkor e a Guerra Total

O ouro da caçada continua dividido por dano e golpe final. A captura do Coração exige segurar a área por seis segundos. Qualquer reino pode pegá-lo. Cada militar vivo do vencedor recupera até 40 PV. Durante 90 s o reino ganha +35% contra tropas e criaturas, +25% nas novas cargas e +60% contra construções. Varkor volta sete minutos após a captura. [Detalhes da disputa](VARKOR.md).

Aos 24 minutos surge um aviso. Aos 25 e a cada dois minutos, cada sobrevivente ganha 60 alimentos e 50 de ouro. Com menos de cinco militares e espaço, chega também um espadachim. O dano contra edifícios cresce 35 pontos percentuais por onda até +175%. O jogo soma esse aumento ao maior bônus entre Fortaleza e Coração. Por exemplo, na primeira onda, quem tem os dois ganha 95% de dano extra contra edifícios. A partida continua até a queda dos Salões.

## Economia e IA

O treino transforma um trabalhador em soldado. O painel Exército recomenda uma reserva civil. Com comida suficiente, o plano ofensivo mantém 9 civis na trégua e 8 depois. O plano de centro passa de 10 para 9 quando faltam 45 s de trégua. O plano econômico ou menos de 65 alimentos elevam a reserva a 11. Durante a Guerra Total, a reserva é 9. Uma ameaça próxima detectada reduz a reserva a 7. O comando manual pode ultrapassar a recomendação até o mínimo de três. A IA reserva 100 de ouro ao comprar equipamento.

Os planos de economia, centro e ofensiva mudam a produção, a hora de mobilizar o exército e as escolhas do herói. Os rivais reagem a ameaças conhecidas e tentam aproveitar o Coração ou a Fortaleza para atacar. A escolha inicial do sentido dos ataques varia por partida para distribuir a pressão entre os três reinos.

## Partidas salvas

Para experimentar a nova abertura, comece uma partida. Ao carregar uma partida anterior disponível no mesmo navegador e origem, a migração preserva os moradores, equipamentos e a vida existente dos Salões. Ela cria a Fortaleza neutra e ajusta posições bloqueadas pelas torres. Um arquivo aberto em outro endereço pode usar um armazenamento separado.

## Resultados da versão entregue

| Dificuldade | Partidas | Aurora | Areia | Falcão | Mediana | Guerra Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fácil | 90 | 37 | 26 | 27 | 15:00 | 6 |
| Normal | 90 | 37 | 33 | 20 | 16:07 | 5 |
| Difícil | 90 | 38 | 27 | 25 | 13:39 | 6 |
| Total | 270 | 112 | 86 | 72 | 15:06 | 17 |

Todos os 270 jogos entre IAs terminaram por conquista. A mediana ficou perto de 15 minutos, mas só 119 ficaram entre 15 e 25 minutos. O mais curto durou 4 min 49 s e o mais longo 44 min 37 s. Esses tempos são do relógio do jogo. O limite de 45 minutos pertence apenas ao teste.

O plano econômico venceu 107 vezes, a ofensiva 90 e o centro 73. O plano econômico ainda é viável porque financia exércitos. A Fortaleza mudou de mãos ou saiu da neutralidade em 256 partidas. Falcão garantiu o primeiro Coração em 108 partidas, mais que Aurora (84) ou Areia (78), mas teve menos vitórias. Vale investigar a conversão dessa vantagem em pressão sobre os Salões, principalmente na dificuldade normal.

Foram verificados 165.206.064 pontos dos trajetos dos moradores e militares na grade de navegação, quatro por passo de 0,25 s. A série registrou zero posições bloqueadas, ordens marcadas como travadas ou estoques negativos ou não finitos. A grade não mede sobreposição visual de armas, roupas ou membros em cada quadro. Os resultados descrevem IAs e cenários controlados. A experiência de jogadores humanos e o desempenho em celulares físicos ainda precisam de avaliação.

[Resultados por partida](verificacao/conquista/resultados.csv) · [Como reproduzir](TESTES.md)

## Ensaio de equilíbrio de Aurel

Repeti as mesmas 270 combinações mudando apenas a redução de dano da passiva Presença real de 8% para 4%. Aos 45 minutos de cada partida, Aurora somava 106 vitórias, Areia 85 e Falcão 78. O teste da semente 96257 precisou de tempo adicional. Quando estendi a simulação, Falcão venceu aos 45 min 13,5 s. Na versão entregue essa partida terminou aos 15 min 56 s com vitória de Areia.

A diferença de Aurora foi de seis vitórias em 270. No primeiro lote, o total ficou em 55 nas duas condições. No segundo passou de 57 para 51. Mantive a proteção em 8% porque o efeito foi pequeno e variou entre os lotes. A pasta `verificacao/conquista/alternativa` contém os registros da variante até o corte de 45 minutos.
