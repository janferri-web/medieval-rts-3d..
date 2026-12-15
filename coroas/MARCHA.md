# Três Coroas 1.2 • Marcha

## Abertura militar

Construa o Quartel e ponha dois trabalhadores na lavoura. Para experimentar a abertura testada, envie cinco ao ouro, dois ao ferro e dois à madeira. Isso deixa uma pessoa na obra. Ao abrir vagas, mantenha a coleta de alimentos. O jogo dá preferência a recrutar trabalhadores livres e evita retirar o último trabalhador de uma tarefa. Se indicar um trabalhador para o treino, essa escolha tem prioridade. Quem já transporta uma carga termina a entrega primeiro.

| Regra | 1.1 | 1.2 |
|---|---:|---:|
| Alimento por carga | 17 | 22 |
| Consumo básico por morador por minuto | 1,2 | 1 |
| Alimento por imigrante | 9 | 7 |
| Construção do Quartel, 1 pessoa | 26 s | 20 s |
| Treino no Quartel | 10 s | 8 s |
| Treino no Estábulo | 14 s | 12 s |
| Alimento para lanceiro, arqueiro e espadachim | 12, 15, 16 | 8, 10, 11 |
| Alimento para cavalaria leve, arqueiro montado e cavalaria pesada | 25, 25, 32 | 18, 18, 24 |
| Alimento para recuperar o herói | 30 | 22 |

Os tempos acima são os de trabalho na construção ou de treino no edifício. Deslocamento, entregas e decretos também afetam o tempo até a unidade ficar pronta. Em **Exército**, as barras sob os ícones acompanham até três recrutas.

![Fila de treino](verificacao/marcha/treino.png)

## Trabalhadores em risco

Após a trégua, tropas em campo podem atacar trabalhadores inimigos visíveis a menos de 12 m. Soldados rivais, criaturas próximas, missões e ordens de cerco têm prioridade. Emboscadas preparadas continuam aguardando militares. Para concentrar os ataques em um trabalhador, selecione tropas e toque no alvo. A marca some ao perder a visão ou ao mudar a ordem. A mesma regra vale para os três reinos.

![Alvo na mina](verificacao/marcha/alvo.png)

A carga de quem cai é perdida e o adversário não recebe ouro, XP ou crédito de abate militar. Se um grupo seu for atingido, toque no aviso para ir ao local. Use **Círculo → Recolher** para chamar sobreviventes. Se o reino ficar sem trabalhadores disponíveis e a imigração não repuser ninguém, o Salão Real pode receber um trabalhador de emergência após 45 s, desde que exista vaga.

## Testes

Foram comparados 27 começos em cada versão com a mesma sequência de ordens, três reinos, três dificuldades e três estratégias de abertura. Cada cenário durou cinco minutos. Os tempos e efetivos são medianas, sem contar o herói.

| Estratégia | Primeiro soldado | Soldados aos 5 min | Casos abaixo de 20 alimentos |
|---|---:|---:|---:|
| Um agricultor | 42,75 → 34,75 s | 7 → 9 | 9 → 9 de 9 |
| Dois agricultores | 42,75 → 34,75 s | 10 → 11 | 9 → 0 de 9 |
| Gestão de aldeia com plano ofensivo | 50,25 → 42 s | 8 → 11 | 0 → 0 de 9 |

O cenário com um agricultor continua vulnerável à falta de alimento. Os resultados dependem de distância, ordens e perdas. Dados em [antes](verificacao/marcha/antes.jsonl) e [depois](verificacao/marcha/depois.jsonl), gerados com `node test/abertura.js` em cada versão.

Nas [81 simulações completas](verificacao/marcha/partidas.json), Aurora venceu 30, Areia 26 e Falcão 25. Todas terminaram por conquista. O teste não registrou colisões com a grade, falhas de caminho, travamentos prolongados em marcha ou estoque inválido.

- Testes de regras e combate com `npm test`.
- Partidas com `node test/matches.js 81 verificacao/marcha/partidas.json 8102 --aldeia`.
- Interface com `npm run dev -- --port 5194` e `python test/marchaUI.py` em outro terminal.
- A versão Android mantém o identificador do aplicativo. O arquivo é assinado para testes. Não desinstale a versão anterior se quiser preservar a partida local. Os testes do pacote reproduzem o conteúdo no Chromium com toque simulado. A instalação em Android físico ainda precisa de validação.
