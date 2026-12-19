# Bíblia de Arte — Lâmina: Jornada Samurai

> Documento curto e prático para quem cria ou ajusta cenário, luz e efeitos. Alvo: **Android,
> Godot 4.8, renderizador Compatibility (GLES3)**, tela na horizontal, em celular intermediário.
> As referências (Ghost of Tsushima, Sekiro, Onimusha) entram só como conceito. Não copiamos
> paletas exatas, composições, mapas nem modelos.
>
> Os valores de cor abaixo são **pontos de partida técnicos** para o `ambiente.json` de cada fase.
> A palavra final sobre a estética é do art-director.

## 1. Princípios

1. **Primeiro a leitura, depois o detalhe.** No celular, a tela tem 6" e o polegar cobre parte dela.
   O herói, os inimigos e os golpes precisam ser lidos em menos de 0,2 s.
2. **Três planos de valor.** O chão e o primeiro plano ficam em médio-escuro. O herói e os inimigos
   ficam no plano de maior contraste. O fundo fica claro e dessaturado, por causa da névoa.
3. **Uma cor de destaque por fase.** Cada fase tem uma cor que só aparece em pontos de interesse
   (santuário, caminho, objetivo). O vermelho fica reservado para dano e perigo.
4. **Luz quente e sombra fria.** O sol é sempre mais quente que a luz ambiente. Isso dá volume sem
   gastar luzes extras.

## 2. Paleta por fase

| Fase | Clima | Base (chão/massa) | Meio (vegetação) | Fundo/névoa | Destaque | Sol |
|---|---|---|---|---|---|---|
| **F1 Floresta dos Antigos** | fim de tarde, úmida | terra `#5a4630`, musgo `#4f5e2e` | cedro `#2f4a2a`, bordo `#a8402a` | névoa verde-acinzentada `#b4bcae` | laranja do torii `#d8622a` | `#ffc98a` baixo (≈18–20°) |
| **F2 Pântano** | manhã encoberta | lama `#3e3a2a`, água `#2c3c34` | junco `#6e7a44` | névoa densa `#9aa89c`, perto da câmera | lanterna `#ffb45a` | `#e8e2c8` difuso, alto |
| **F3 Dunas** | meio-dia seco | areia `#c8a676` | capim seco `#a08a52` | céu leitoso `#e6dcc4`, pouca névoa | estandarte azul `#3a5a8a` | `#fff0d0` forte, sombra curta |
| **F4 Picos gelados** | amanhecer frio | neve `#dfe6ee`, rocha `#4a4e58` | pinho escuro `#24332e` | névoa azulada `#c4d2e2` | fogueira `#ff8a3a` | `#ffd8b0` rasante, contra o céu frio |
| **F5 Vila ocupada** | noite com fogo | madeira `#3a2a22`, telha `#2a2a30` | pouca vegetação | fumaça `#4a3e3e` | fogo `#ff6a20` e lanternas | lua `#8aa0c8` fraca + fogo pontual |

Regra: a saturação do fundo fica sempre **abaixo** da saturação do herói. A névoa cuida disso.

## 3. Luz e hora do dia

- **Uma** `DirectionalLight3D` por fase, com sombra. No celular, use 1 cascata ortogonal até 32 m.
  No PC, 2 cascatas até 45 m.
- Elevação do sol: F1 ≈ 19° (fim de tarde), F4 ≈ 10° (amanhecer), F3 ≈ 60° (meio-dia).
  Sol baixo gera sombras longas, que dão leitura de relevo. Sol alto achata o terreno, então use-o
  só nas dunas, por narrativa.
- Luz ambiente: cor única (céu misturado com chão) e energia entre 0,35 e 0,45. Ela deve ficar
  **mais fria** que o sol.
- Luzes pontuais: no máximo 2 no celular e 4 no PC, com tremor de fogo. Ficam só em lanternas e
  fogueiras perto do herói.
- Tonemap ACES, exposição entre 1,0 e 1,1. Não usar glow nem SSAO no celular, porque o
  Compatibility não tem SSAO e o glow custa um passe de tela cheia.

## 4. Névoa

- Use névoa de **profundidade** (`FOG_MODE_DEPTH`), com início em 0 e curva entre 0,7 e 0,8.
  A exponencial do Godot fica densa demais perto da câmera.
- Fim da névoa: 190 m no PC e 150 m no celular, sempre **antes** do fim da vegetação. A
  vegetação some dentro da névoa, sem "pop".
- A cor da névoa fica entre a cor do céu no horizonte e a cor da massa de árvores. Uma névoa
  quente ao sol e fria na sombra fica para um shader futuro.
- A névoa **não** afeta o céu (`fog_sky_affect = 0`), porque o shader de céu já desenha o horizonte.

## 5. Densidade de vegetação

| Camada | PC | Celular | Sombra |
|---|---|---|---|
| Árvores grandes (cedro, pinho, bordo) | até 230 m, troca de LOD entre 40 e 60 m | ×0,75 | só LOD 0 |
| Sub-bosque (samambaia, capim alto, flores, arbusto) | até 48–90 m | só o marcado `baixa` | não |
| Capim de chão perto da câmera | raio de 24 m, 3,5/m² | raio de 16 m, ×0,45 | não |
| Folhas caindo e pólen | 120–260 por área | 60–120 | não |

- O capim **some aos poucos** (fade por distância no shader ou por `visibility_range` com
  `fade_mode`). Não pode haver corte seco.
- Não plantar sub-bosque na trilha, a menos de 1,6 m dela, nem na arena de luta. O chão da luta
  precisa ficar livre e legível.

## 6. Leitura do personagem sobre o fundo

- O herói tem armadura escura e chapéu claro. O fundo atrás dele (tronco, névoa) deve estar pelo
  menos **2 degraus de valor** acima ou abaixo dele. A névoa clareia o fundo. O chão da arena fica
  em médio-escuro (luminância entre 0,25 e 0,4).
- Os inimigos usam contorno ou brilho vermelho (`_brilho_vermelho`). Nenhum elemento do cenário
  usa vermelho saturado perto do chão da luta. Folhas de bordo só aparecem acima de 3 m ou caindo.
- A trilha é o guia do olhar. Ela é mais clara e quente que o capim.
- Teste rápido: rode a captura com a imagem em tons de cinza
  (`ffmpeg -i x.png -vf hue=s=0 y.png`). O herói precisa continuar destacado.

## 7. Orçamento para Android (celular intermediário, 30 fps estáveis)

| Item | Orçamento | Observação |
|---|---|---|
| Draw calls por quadro | **≤ 200** (meta 150) | vegetação em MultiMesh por célula; medido hoje no PC ≈ 160 |
| Triângulos visíveis | **≤ 400 mil** (meta 300 mil) | árvore LOD 0 ≤ 3,5 mil tri; LOD ≤ 600 |
| Texturas | **≤ 1024²** na maioria; 2048² só no mapa de cor/controle do terreno | ETC2/ASTC no APK, sempre com mipmaps |
| Memória de textura | ≤ 150 MB | |
| Partículas na tela | ≤ 300 (CPU/GPUParticles somados) | quads pequenos e sem transparência sobreposta |
| Overdraw | ≤ 3 camadas de alfa na área do herói | folhagem com *alpha scissor*, não *blend* |
| Shaders de cenário | vértice: vento com 1 `sin` por eixo; fragmento: 1 amostra de textura + ruído barato | sem `light()` customizado |
| Luzes dinâmicas | 1 direcional + ≤ 2 pontuais | |

Quando passar do orçamento, corte nesta ordem: o raio do capim, a distância do sub-bosque, a
distância de troca de LOD, o tamanho da sombra e, por último, as texturas.

## 8. Padrões técnicos de asset

- Nomes: `especie_N.glb` e `especie_N_lod.glb` em `assets/cenario/vegetacao/`. Os materiais se
  chamam `veg_*` e `kit_*`.
- Folhagem: material `veg_foliage` ou `veg_ground`, com *alpha scissor* 0,5, sem cull e com cor de
  vértice ligada. O vento usa a altura local (Y) do vértice.
- As texturas do terreno repetem sem emenda e não podem ter padrões concêntricos ou listrados.
  Esses padrões geram moiré a distância.
