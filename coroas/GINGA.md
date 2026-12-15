# Três Coroas • Ginga 1.6

## Como se movimentar

No Modo Herói, empurre um pouco o analógico para dar passos curtos. Perto da borda, o herói corre a 7,8 m/s antes de bônus. Na versão 1.5, corria a 6,3 m/s. Toque no mapa se preferir indicar o destino. A escolta acelera para voltar à formação quando fica para trás.

O movimento responde imediatamente ao comando. O corpo acompanha a curva, inclina-se na arrancada e recupera a postura ao parar. As pernas seguem os ciclos de captura de movimento já incluídos no projeto, com transição contínua entre caminhada e corrida. O movimento dos braços foi adaptado ao equipamento. A câmera, o intervalo de ataques e a velocidade básica do herói no Clássico foram mantidos.

## Por que aparece “Trégua”?

É o período de preparação no início da partida. A trégua vale para os três reinos e segue o relógio do jogo.

| Dificuldade | Duração |
| --- | --- |
| Fácil | 4 min 30 s |
| Normal | 3 min |
| Difícil | 2 min |

Nesse período, explore, peça escolta e escolha a posição inicial da sua equipe. O Conselho cuida do reino no Modo Herói. Os ataques, as habilidades ofensivas e a captura da Fortaleza Imperial são liberados quando o contador chega a zero. O painel superior indica o bloqueio. Toque nele para consultar a regra.

## Verificação

- Execute `npm test`. O conjunto inclui as nove combinações de herói e dificuldade antes e depois da trégua, movimento após o golpe, retorno à postura neutra, colisões e deslocamento com tempos variáveis entre quadros.
- Em 45 comandos simulados de 100 ms com intensidade máxima a 60 Hz, cada comando percorreu 0,78 m em terreno livre. Consulte `verificacao/ginga/toques.json`.
- Execute `node test/jornadaPartidas.js verificacao/ginga/partidas.json` para testar os três reinos e quatro formações em 12 partidas. O roteiro envia o herói ao centro. Registrou uma vitória e 11 derrotas, sem unidade presa ou em terreno bloqueado. O roteiro avalia estabilidade e navegação. As vitórias dependem da estratégia programada.
- Execute `npm run dev -- --port 5196 --strictPort` e depois `python test/gingaUI.py` em outro terminal, com Playwright e Chromium, para verificar as poses, o giro, a pausa e a posição renderizada.
- A pasta android-ginga contém o processo de compilação e teste. O ensaio no Chromium usa o conteúdo do APK e toque simulado. A fluidez no aparelho depende da GPU e do Android System WebView. Salve a partida antes de atualizar o aplicativo. Desinstalar apaga o progresso local.
