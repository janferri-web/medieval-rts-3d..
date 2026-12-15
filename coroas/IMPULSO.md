# Três Coroas • Impulso 1.5

## No Modo Herói

Mova o analógico um pouco para andar e leve-o perto da borda para correr. A velocidade básica em corrida passou de 4,2 para 6,3 m/s. A escolta acelera quando precisa voltar à formação. O controle por toque no terreno também usa a nova velocidade. A câmera mantém o enquadramento e acompanha o deslocamento mostrado na tela.

Toque em **Atacar** perto de um alvo visível depois da trégua. O herói alterna três golpes. O intervalo entre ataques básicos passou de 1,50 para 1,25 s no controle direto. O dano de cada acerto foi mantido. A sequência representa o ciclo de animações. O bônus já existente no terceiro golpe de Elara continua exclusivo dela. Depois do impacto, mova o analógico para sair da luta. Toque em **Defesa** para erguer a guarda. Se receber um golpe protegido e estiver parado, o herói reage com o escudo.

A velocidade básica do herói no modo Clássico continua em 4,2 m/s. O jogo mantém a resolução dos menus. No Modo Herói, a resolução 3D pode diminuir em aparelhos com quadros lentos por vários segundos e volta aos poucos quando o desempenho melhora.

## Validação

- `npm test` inclui o teste de movimento e combate em `test/impulso.js`. Simula os três heróis a 20, 30, 60, 90, 120 e 144 atualizações por segundo e em intervalos variáveis. Verifica velocidade, soltura, inversão, colisões, deslocamento de habilidades, golpes e ajuste da resolução.
- `verificacao/impulso/toques.json` compara as versões com comandos de 100 ms a 60 Hz. Para cada herói foram testados 15 instantes de início, um quadro de diferença entre eles. Em 45 comandos, a 1.4 deixou de mover o herói 30 vezes. Na 1.5 os 45 comandos resultaram em 0,63 m de movimento em terreno livre.
- `node test/jornadaPartidas.js verificacao/impulso/partidas.json` executa 12 partidas com quatro escoltas e três reinos. Não houve registro de unidade presa ou em terreno bloqueado. A rotina de teste envia o herói ao centro e perdeu as 12 partidas. Esse roteiro serve para testar navegação, economia e estabilidade. Ele não mede as chances de vitória de um jogador.
- Para conferir os modelos, execute `npm run dev -- --port 5195 --strictPort` e, em outro terminal, `python test/impulsoUI.py` com Chromium e Playwright. O teste verifica a posição do herói, os três ataques, a guarda, a reação e os ossos dos três personagens.
- As taxas usadas na simulação não medem o desempenho do aparelho. Consulte a pasta android-impulso para compilar e conferir o pacote. Use o menu Salvar antes de instalar a atualização por cima da anterior. Desinstalar apaga os dados locais.
