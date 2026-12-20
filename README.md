# Samurai Sombrio

Jogo de ação samurai para Android, feito no **Godot 4.7** (renderizador Mobile).
A prioridade atual é **movimento e combate**: o primeiro passo é o
**visualizador de animações**, com o samurai e as 85 animações dele num dojo.

## Baixar e instalar (celular)

1. Abra pelo navegador do celular:
   **https://github.com/janferri-web/medieval-rts-3d../releases/tag/latest-apk**
2. Baixe o `SamuraiSombrio.apk` e instale. Se pedir, permita "instalar apps desta fonte".
3. A cada envio de código, o GitHub gera um APK novo nessa mesma página.
   Ele instala por cima do anterior.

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
- `tests/screenshots.gd` tira fotos do visualizador (precisa de tela/Vulkan).
- `tests/make_icon.gd` gera o retrato usado no ícone.

## Créditos e licenças

- Animações: Quaternius, *Universal Animation Library* — CC0.
- Samurai, katana e bainha: gerados pelo autor do projeto no Meshy.
- Motor: Godot Engine (MIT).

O jogo anterior (*Dragon Souls*) continua no histórico do git.
