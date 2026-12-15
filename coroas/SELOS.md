# Três Coroas • Selos 1.9.1

## Comandos do Modo Herói

Os personagens e as montarias estão 10% maiores. O enquadramento inicial, os obstáculos e o alcance de cada arma foram mantidos. A escolha de reino continua no início da partida. O modo Clássico mantém os poderes da versão anterior.

- **Mover** com o analógico esquerdo ou WASD. Esquiva segue a direção do analógico e recua quando ele está em repouso.
- **Atacar** com espada para Aurel e Nadir e alternar entre arco e espada com Elara. Toque no alvo, segure o botão ou arraste para mirar. Toque no edifício rival para iniciar o cerco. Os guardas próximos acompanham a ordem. O rótulo do ataque muda para Cerco. Mova o herói ou use Parar para interromper.
- **Trocar** com Elara pelo botão de arma ou pela tecla E. A troca dura 0,38 s e preserva a recarga do ataque. O arco vai às costas no combate corpo a corpo. Ao voltar ao arco, a espada fica na bainha. A técnica elétrica saca a espada sozinha e devolve a arma anterior após a animação.
- **Defender** com o escudo de qualquer herói. Mantenha o botão ou G pressionado para permanecer em guarda. Um toque cobre 0,45 s. É um comando básico sem pontos ou tempo de recarga. O herói fica parado e recebe 55% menos dano. Um golpe que já começou completa o contato antes de entrar em guarda.
- **Revidar** após defender no momento exato. Durante os primeiros 0,30 s, o primeiro impacto recebe 85% de redução e habilita +40% no próximo ataque básico por 3 s. A janela perfeita pode abrir a cada 2 s. O botão de ataque acende quando há revide.
- **Técnicas** acessíveis nos dois botões superiores ou nas teclas 1 e 2. Arraste e solte para mirar. Volte ao centro para cancelar. Também é possível tocar no botão e depois no terreno.

## Identidade dos heróis

| Reino | Técnica inicial | Suprema no nível 5 |
|---|---|---|
| Aurora · Aurel | Passo da maré. Teleporte de até 16 m com corte de água no trajeto. Recarga inicial de 8 s | Clone das águas. A onda cura 30 PV e protege os aliados. O clone luta sozinho por 9 s e muda de alvo se o inimigo cair |
| Areia · Nadir | Grilhões de areia. Uma barreira absorve dano. O segundo golpe prende o alvo e causa 60% do primeiro | Vórtice de areia. Puxa os adversários para o centro e reduz velocidade e visão por 6 s |
| Falcão · Elara | Lâmina elétrica. Avança com a espada e marca os atingidos por 6 s | Falcão da tempestade. O primeiro ataque básico ou raio sobre cada alvo marcado consome a marca e causa +50% de dano |

### Progressão

Toque na coroa para gastar os oito pontos obtidos nos níveis 2, 4, 6, 8, 9, 11, 13 e 14. O primeiro grau de cada técnica é gratuito. Cada ponto soma 12% do dano base e reduz 6% da recarga base. A técnica inicial pode subir de grau nos níveis 2, 4, 6 e 9. A suprema é liberada no nível 5 (50 XP) e pode subir de grau nos níveis 6, 8, 11 e 14. Pontos dos dois poderes removidos voltam ao saldo na migração da versão 1.8.

No nível 10 (185 XP), a suprema ganha 30% de dano. O clone de Aurel passa a durar 11 s, o vórtice de Nadir ganha 1,5 m de raio e o raio de Elara recebe +75% contra alvos marcados. No nível 15 (405 XP), a recarga das duas técnicas diminui 10%.

### Avisos do rei

O rei fala por texto com o símbolo da coroa durante 3,5 s. Os avisos compartilham o espaço das notificações e aparecem um por vez. Se o herói estiver em perigo e o reino conseguir despachar tropas, o rei confirma quantos soldados enviou. Se a batalha estiver distante, informa apenas que enviou reforços à frente. Quando faltar apoio ao herói, ele distingue falta de recursos e falta de soldados disponíveis. A aproximação de rivais da praça gera uma chamada de defesa.

O intervalo normal é de 18 s entre falas. O mesmo aviso de recuo ou defesa espera 60 s e o de reforço espera 32 s. Uma confirmação após um pedido de recuo ou uma chamada de defesa pode chegar após 5 s. Se o rei estiver em silêncio, o alerta comum sobre invasão continua disponível. As marchas de rotina não geram falas.

## Testes

Após instalar as dependências com `npm ci`, execute `npm test` e `npm run offline`. Para conferir a interface, execute `npm run dev -- --port 5198 --strictPort` e os scripts `python test/selosUI.py` e `python test/selosFX.py` com Playwright e Chromium. Os scripts criam cenários controlados com tempo, adversários e XP predefinidos. A compilação Android está na pasta android-selos.

As 36 simulações podem ser repetidas com `node test/selosPartidas.js verificacao/selos/partidas.json --siege --cross`. Cada reino jogou os mesmos 12 cenários com primeiro alvo alternado. O herói automatizado recebe novas ordens a cada 5 segundos. As 36 partidas terminaram em vitória ou eliminação, sem registros de posição bloqueada ou unidade travada. Aurora venceu 6, Areia 6 e Falcão 5 dos respectivos 12 cenários. Isso não estima a taxa de vitória de jogadores humanos. O teste do APK verifica os arquivos empacotados no Chromium com toque simulado. Desempenho e instalação em aparelhos Android físicos ainda precisam de validação.
