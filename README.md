# Dragon Souls

RPG de ação **souls-like** em 3D para Android, feito com a engine open source **[Godot 4](https://godotengine.org)**.
Você controla um cavaleiro com espada e escudo que atravessa uma fortaleza em ruínas, enfrenta
esqueletos, magos, guerreiros renegados e, no topo, **Valdrak, o Rei Dragão de Ossos**.

Inspirado nas mecânicas do projeto open source [DragonSouls-Unity3D](https://github.com/btuhany/DragonSouls-Unity3D)
(MIT), reconstruído do zero no Godot para rodar no celular. Modelos 3D: [KayKit](https://kaylousberg.com) (CC0).
Sons e músicas: gerados por código (`tools/gen_audio.py`).

## Instalar no celular (Xiaomi / Android)

1. No celular, abra a página **Releases** deste repositório no GitHub e entre em
   **"Dragon Souls - APK mais recente"** (link direto: `https://github.com/janferri-web/medieval-rts-3d../releases/tag/latest-apk`).
2. Toque em **DragonSouls.apk** para baixar.
3. Abra o arquivo baixado. Na primeira vez o Android/HyperOS pede permissão para
   *instalar apps desconhecidos* do navegador: permita e toque em **Instalar**.
   - No Xiaomi, se aparecer o aviso de segurança do HyperOS, toque em **Instalar mesmo assim**.
4. O APK é recompilado automaticamente (GitHub Actions) a cada alteração no código.
   Atualizações instalam por cima da versão anterior.

Requisitos: Android 7+ com Vulkan, processador 64 bits (qualquer celular recente; no Xiaomi 17 Ultra roda com folga).

## Controles

| Ação | Celular (toque) | Teclado / mouse | Controle |
|---|---|---|---|
| Mover | joystick à esquerda | WASD | analógico esquerdo |
| Câmera | arrastar no lado direito | mouse | analógico direito |
| Ataque leve (combo de 3) | ATACAR | botão esquerdo / J | RB / X |
| Ataque forte (estocada) | FORTE | K | Y / RT |
| Defesa / **parry** | DEFESA (segurar) | botão direito / L | LB |
| Esquiva (rolar) | ESQUIVA (toque) | Shift (toque) | B |
| Correr | ESQUIVA (segurar) | Shift (segurar) | B (segurar) |
| Pular | PULAR | Espaço | A |
| Travar no alvo | ALVO | Q / botão do meio | R3 |
| Skill: Giro de lâmina | GIRO | 1 | D-pad ← |
| Skill: Impacto sísmico | IMPACTO | 2 | D-pad → |
| Ferramenta: faca de arremesso | FACA | 3 | D-pad ↑ |
| Ferramenta: bomba de fogo | BOMBA | 4 | L3 |
| Beber Estus (cura) | ESTUS | R / H | D-pad ↓ |
| Interagir (fogueira, baú) | botão que aparece no centro | E | Select |

## Mecânicas

- **Estamina**: atacar, esquivar, pular, correr e bloquear golpes gastam estamina (barra verde).
- **Esquiva com invencibilidade**: role no tempo certo e o golpe atravessa você.
- **Combo de espada** de 3 golpes, **ataque forte** com investida, **ataque aéreo** (atacar durante o pulo).
- **Defesa com escudo** e **parry**: aperte DEFESA no último instante antes do golpe para aparar —
  o inimigo fica atordoado e o próximo golpe causa **dano crítico (2x)**.
- **Skills** gastam FP (barra azul), que se recupera ao acertar inimigos:
  - **Giro**: ataque giratório em área, sem ser interrompido.
  - **Impacto**: golpe no chão com onda de choque.
- **Ferramentas**: facas de arremesso (miram no alvo) e bombas de fogo (explosão em área).
- **Frascos de Estus**: curam; recarregam na fogueira.
- **Almas**: inimigos derrotados dão almas. Ao morrer você as perde no local — volte lá para recuperá-las.
- **Fogueiras**: descansar recupera tudo, mas faz os inimigos renascerem. Nelas você **sobe de nível**
  (Vigor, Resistência, Força) e **viaja** entre fogueiras acesas.
- **Postura (poise)**: inimigos grandes não recuam com golpes leves; acumule dano para desequilibrá-los.
- **Armadilhas** de espinhos, **barreiras** para pular por cima, barris e caixas quebráveis (com almas).

## Inimigos

| Inimigo | Comportamento |
|---|---|
| Esqueleto | Fraco, em grupos; alguns ficam deitados e **despertam** quando você se aproxima. |
| Guerreiro Esqueleto | Escudo: **bloqueia** golpes de frente; salta com golpe de pulo. Ataques fortes quebram a guarda. |
| Mago Esqueleto | Mantém distância e lança **bolas de fogo teleguiadas**; foge se você chegar perto. |
| Ladino Renegado | Rápido, duas adagas, **esquiva** dos seus ataques e rodeia você. |
| Bárbaro Saqueador | Machado de duas mãos, golpes pesados e giratórios, não recua com golpes leves. |
| **Valdrak** (chefe) | Gigante. Golpes amplos, giro, **salto com onda de choque** (pule para escapar!). Com metade da vida entra em **fúria**: fica mais rápido, ganha novos golpes e **invoca esqueletos**. |

## Mapa

Fortaleza de tamanho médio: pátio inicial com fogueira → pátio dos ossos → quartel dos bandidos (oeste)
e cripta dos magos (leste), com baús → grande salão → antecâmara com a segunda fogueira →
portão de névoa → arena do chefe.

## Estrutura do projeto

```
project.godot            configuração (renderizador Mobile, tela horizontal)
export_presets.cfg       exportação Android (arm64, APK)
scenes/main.tscn         cena principal
scripts/
  game.gd                estado global (atributos, almas, controles, sons) - autoload "Game"
  main.gd                fluxo do jogo: ambiente, fogueiras, morte, chefe, vitória
  level.gd               constrói o mapa a partir de uma grade de texto (fácil de editar)
  player.gd              o guerreiro (movimento, combate, skills, ferramentas)
  enemy.gd               IA e configuração dos 6 tipos de inimigo
  char_model.gd          modelos/animações KayKit
  camera_rig.gd          câmera em terceira pessoa + travar no alvo
  hud.gd                 interface, menu da fogueira e título
  touch_controls.gd      joystick e botões de toque
  projectile.gd, fx.gd, breakable.gd
assets/                  modelos 3D KayKit (CC0)
audio/                   efeitos e músicas (gerados por tools/gen_audio.py)
tests/smoke_test.gd      teste automático que joga o jogo e verifica as mecânicas
.github/workflows/android.yml   compila o APK e publica na página de Releases
```

### Editar o mapa

O mapa fica em `scripts/level.gd` (constante `MAP`). Cada caractere é uma célula de 4 m:
`.` piso, `#` parede, `m` esqueleto, `w` guerreiro, `g` mago, `r` ladino, `b` bárbaro, `K` chefe,
`B` fogueira, `c` baú, `^` espinhos, `=` barreira, `x` barril, `t` braseiro, `o` coluna, `D` portão do chefe.

### Rodar no PC

Instale o [Godot 4.7](https://godotengine.org/download), abra a pasta do projeto e aperte F5.
Teste automático: `godot --headless -s res://tests/smoke_test.gd`.

### Assinatura do APK

O workflow gera uma chave de assinatura na primeira compilação e a guarda no cache do GitHub Actions,
então as atualizações instalam por cima. O cache expira após 7 dias sem compilações; se isso acontecer,
desinstale o jogo antes de instalar o novo APK. Para uma chave permanente, cadastre em
*Settings → Secrets and variables → Actions* os secrets `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD` e `ANDROID_KEY_ALIAS` (keystore PKCS12 em base64).

## Licenças

- Modelos 3D: KayKit por Kay Lousberg, CC0 (veja `assets/LICENSES.md`).
- Sons e músicas: gerados proceduralmente por `tools/gen_audio.py` (domínio público).
