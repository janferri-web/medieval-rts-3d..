# Lâmina — jogo de ação com espada

Jogo separado do RTS, com o herói Kael (mesmo modelo 3D) num pátio de ruínas ao entardecer.
O jogador enfrenta ondas de soldados, lanceiros, um bruto e o Capitão Vermelho.
As mecânicas foram calibradas a partir dos vídeos de referência dos jogos de samurai e de ação:
- cortes rápidos com pausa no impacto;
- aparo no instante certo;
- esquiva com invulnerabilidade;
- postura que quebra e abre a execução;
- adversários que se defendem e medem a distância;
- pulo e escalada com a mão na borda;
- câmera de três quartos no duelo.

## Como rodar

```bash
cd coroas
npm install
npm run lamina          # servidor de desenvolvimento; abre /lamina.html
npm run build:lamina    # versão final em dist-lamina/
node test/duelo.js      # testes da simulação (também rodam no npm test)
```

## Controles

| Ação | Teclado e mouse | Controle | Toque |
|---|---|---|---|
| Mover / correr | WASD / Shift | analógico (empurrar até o fim + L3 corre) | direcional à esquerda (até a borda corre) |
| Corte (até 4 seguidos) | clique ou J | X / RT | Corte |
| Golpe forte (segurar = giro) | botão direito ou K | Y / RB | Forte |
| Esquiva | Espaço ou L | B | Esquiva |
| Pulo / subir na borda | F | A | Pulo |
| Defesa (no instante = aparo) | Q ou Ctrl | LB | Defesa |
| Chute (quebra a guarda) | E | LT | Chute |
| Cura (gasta 1 de foco) | R | cima no direcional | Cura |
| Travar alvo | Tab ou botão do meio | R3 | Mira |

## Golpes especiais

O jogo avisa «Novo golpe aprendido» na primeira vez que cada um sai.

| Golpe | Como | Dano / postura |
|---|---|---|
| Quarto Corte | 4 cortes seguidos | 26 / 24 |
| Roda de Aço | segurar o forte e soltar | 56 / 70, 360°, não se defende |
| Contra-Relâmpago | corte logo depois de esquiva perfeita ou aparo | 26 / 40 |
| Investida da Lâmina | correndo + corte | 22 / 28, passa pela guarda |
| Queda do Falcão | no ar + corte | 34 / 40 em área no pouso |
| Pisão | chute | 4 / 30, abre a guarda |
| Fim do Duelo | corte em quem perdeu a postura | mata, +10% vida, +1 foco |

## Números principais (`src/lamina/sim.js`, `TUNING`)

**Corte leve**
- Impacto 0,15 s depois do aperto.
- Os 4 cortes saem em 1,0 s.
- Avanço de até 1,1 m, que nunca atravessa o alvo.

**Golpe forte**
- Impacto em 0,4 s.
- Empurra 2,6 m.

**Esquiva**
- 4 m em 0,38 s.
- Invulnerável nos primeiros 0,24 s.
- É perfeita se o golpe chega nos primeiros 0,16 s; aí vem câmera lenta e abre o contragolpe.

**Defesa**
- Aparo: apertar a defesa até 0,16 s antes do impacto.
- Defesa comum: passa 12% do dano e enche a postura do jogador.
- Golpes com brilho vermelho não se defendem.

**Pulo e escalada**
- Pulo: v0 7,2 m/s e gravidade 24 m/s², o que dá ~1,05 m de altura e 0,6 s no ar.
- Escalada: bordas de 0,35 a 1,75 m acima dos pés, em 0,46 s do chão ou 0,34 s agarrando no ar.

**Plataformas**
- Pedra: 0,85 m.
- Caixotes: 1,0 m.
- Estrado de pedra: 1,15 m.
- Os inimigos não sobem.
- A varredura vermelha baixa do bruto pode ser pulada.

**Almas**
- Cada inimigo morto solta almas: vermelhas dão +2% de vida, azuis dão +0,1 de foco.
- As execuções soltam mais azuis.
- As almas flutuam 0,9 s e voam até o herói.

## Adversários

Cada adversário mede a distância com passos curtos (para dentro, para trás e de lado), sempre de frente.
Só 1 a 3 atacam ao mesmo tempo, conforme a dificuldade.

Quando veem o corte saindo:
- levantam a guarda (cortes leves) ou dão um passo para trás de 2,2 m;
- quem tem riposta devolve o golpe na hora;
- golpes fortes, chute e investida passam pela guarda;
- pelas costas não há defesa.

| Adversário | Vida | Postura | Guarda | Passo atrás | Riposta | Especial |
|---|---|---|---|---|---|---|
| Soldado (escudo) | 70 | 70 | 35% | 18% | 25% | — |
| Lanceiro | 60 | 60 | 15% | 40% | 20% | estocada vermelha de 3,8 m |
| Bruto | 260 | 180 | — | — | — | armadura, golpes que derrubam |
| Capitão Vermelho | 560 | 240 | 50% | 25% | 50% | investida vermelha de 5 m; abaixo de 50% fica 18% mais rápido |

## Câmera

- **Exploração:** perto e baixa, por cima do ombro.
- **Duelo** (um adversário a menos de 6,5 m): sai para três quartos de lado e enquadra os dois.
- **Vários inimigos:** abre conforme o número deles.
- **Execução:** plano lateral com tarjas de cinema.
- No pulo e na escalada, acompanha a altura.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `src/lamina/sim.js` | simulação determinística (sem renderização; testável em Node) |
| `src/lamina/main.js` | renderização, câmera, HUD, falas e placas dos adversários |
| `src/lamina/arena.js` | o mapa |
| `src/lamina/fx.js` | rastro da lâmina, sangue, faíscas, almas e sons |
| `src/lamina/input.js` | teclado, mouse, controle e toque |
| `src/lamina/bot.js` | robô que joga as partidas dos testes |
| `src/anim/BladeClips.ts` | animações novas (corte 3, forte, giro, chute, aparo, execução, corrida, escalada, golpe aéreo e as dos inimigos) |
