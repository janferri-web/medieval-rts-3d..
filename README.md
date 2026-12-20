# Samurai Sombrio

Jogo de ação samurai para Android, feito no **Godot 4.7** (renderizador Mobile).
A prioridade atual é **movimento e combate**: o samurai treina num dojo com
bonecos de palha, com controles de toque no estilo do controle do PS2.
O **visualizador de animações** (85 animações) continua no botão `Animações`.

## Baixar e instalar (celular)

1. Abra pelo navegador do celular:
   **https://github.com/janferri-web/medieval-rts-3d../releases/tag/latest-apk**
2. Baixe o `SamuraiSombrio.apk` e instale. Se pedir, permita "instalar apps desta fonte".
3. A cada envio de código, o GitHub gera um APK novo nessa mesma página.
   Ele instala por cima do anterior.

## Controles do jogo

| Controle | O que faz |
|---|---|
| Joystick (lado esquerdo) | Mover. Pouco = andar, até o fim = correr, segurar no máximo = disparar |
| □ Quadrado | Ataque leve. Aperte de novo no ritmo para o combo de 3 golpes |
| △ Triângulo | Ataque forte |
| ✕ Xis | Pular |
| ○ Bola | Esquiva (rolamento). Também cancela o fim de um ataque |
| Arrastar no resto da tela | Gira a câmera |

Golpes especiais (sem R1/L1: o botão muda conforme a situação):

| Comando | Golpe |
|---|---|
| △ △ △ no ritmo (ou □ △) | Combo pesado, terminando no golpe esmagador |
| □ □ △ | Finalizador com o ombro |
| Segurar △ e soltar | Concentra energia na mão e lança o corte de energia (mais tempo = maior) |
| Correndo + □ | Investida com corte |
| Disparando + ○ | Deslize |
| Disparando + ✕ | Pulo acrobático |

O botão `Golpes` mostra essa lista no jogo.

O joystick aparece onde o polegar encosta no lado esquerdo. Os golpes viram
sozinhos para o boneco mais próximo à frente. No PC: WASD, J/I/K/L e botão
direito do mouse para a câmera.

## Visualizador de animações

| Controle | O que faz |
|---|---|
| Arrastar na tela | Gira a câmera em volta do samurai |
| Pinça (dois dedos) | Zoom |
| `< Anterior` / `Próxima >` | Troca de animação |
| `Pausar` / `Tocar` | Congela a animação; arraste a barra de tempo para ver quadro a quadro |
| `Vel` | Velocidade 1x, 0.5x, 0.25x |
| `Espada` | Auto (katana na mão só nos golpes), sempre na mão, ou sempre na bainha |
| `Girar` | Câmera gira sozinha |
| `Lista` | Todas as 85 animações por categoria |

## Como foi feito

- **Samurai, katana e bainha**: gerados no Meshy (`assets/characters`, `assets/weapons`).
  O esqueleto do samurai é o auto-rig humanoide do Meshy (padrão Mixamo).
- **Animações**: as 85 da *Universal Animation Library 1 e 2* da Quaternius (CC0),
  convertidas para o esqueleto do samurai por `tools/anim_baker`:
  - gira a fonte (o manequim olha para -Z, o samurai para +Z);
  - corrige a diferença de pose A (samurai) e T (manequim), osso por osso;
  - escala o movimento do quadril pela altura do samurai;
  - corrige o pé atravessando o chão (as pernas têm proporção diferente).
  O resultado fica em `assets/animations/samurai_ual.res`.
- **Katana na mão direita** e **bainha no lado esquerdo do quadril**: `scripts/samurai.gd`.

Para refazer a conversão (por exemplo, com outro personagem):

```
tools/anim_baker/bake.sh /caminho/do/godot
```

## Testes

- `tests/anim_check.gd` roda no CI e confere as 85 animações: valores inválidos,
  pé afundando no chão, salto brusco de osso e katana atravessando o corpo.
- `tests/game_test.gd` roda no CI e joga sozinho: andar/correr/disparar, combo
  de 3 golpes acertando o boneco, ataque forte, mira automática, esquiva, pulo,
  todos os golpes especiais (combo pesado, finalizador, corte de energia,
  investida, deslize, pulo acrobático) e toques reais no joystick e nos 4 botões ao mesmo tempo.
- `tests/viewer_test.gd` roda no CI e aperta todos os botões do visualizador.
- `tests/game_shots.gd` tira fotos do jogo; `tests/screenshots.gd` tira fotos do visualizador (precisa de tela/Vulkan).
- `tests/make_icon.gd` gera o retrato usado no ícone.

## Créditos e licenças

- Animações: Quaternius, *Universal Animation Library* — CC0.
- Samurai, katana e bainha: gerados pelo autor do projeto no Meshy.
- Motor: Godot Engine (MIT).

O jogo anterior (*Dragon Souls*) continua no histórico do git.
