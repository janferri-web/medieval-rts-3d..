# Formato dos dados de região (`data/<regiao>/`)

Gerados por `coroas/src/lamina/jornada/exportar.js` (`serializarRegiao`):

- `tools/exportar-regiao-node.mjs` → `data/floresta-node/` (Node, colisores APROXIMADOS das
  construções; usado nos testes de paridade com o JS);
- exportador do navegador → `data/floresta/` (com os colisores do kit visual e as posições do
  cenário; usado pelo jogo).

## `regiao.json`

```jsonc
{
  "formato": 1,
  "nome": "A Floresta dos Antigos",
  "terreno": {
    "x0": -200, "z0": -215, "x1": 200, "z1": 235,   // limites (m)
    "nx": 401, "nz": 451,                            // grade de 1 m
    "altura": "altura.f32",                          // Float32 LE, H[j*nx+i] = altura em (x0+i, z0+j)
    "agua": "agua.f32",                              // Float32 LE, mesma grade; NaN = seco; senão, nível da água
    "bloqueio": { "arquivo": "bloqueio.u8", "bx": 800, "bz": 900, "cell": 0.5 },
                                                     // Uint8, B[j*bx+i]; 0 anda, 1 declive/fora, 2 água funda
    "superficies": [                                 // pisos construídos: alturaEm = maior superfície que cobre o ponto, senão o chão
      { "tipo": "escada", "ax":..,"az":..,"bx":..,"bz":..,"y0":..,"y1":..,"hw":..,"patamar":..,"patamarFim":..,"n":..,"run":..,"rise":..,"len":..,"ux":..,"uz":..,"caixa":[xa,za,xb,zb] },
      { "tipo": "piso", "x":..,"z":..,"w":..,"d":..,"rot":..,"h":..,"arco":..,"eixo"?:"z"|"x","caixa":[..] }
    ],
    "obstaculos": [ { "x":..,"z":..,"r":..,"h"?:..,"kind":"..","dono"?:".." } ],   // círculos
    "paredes":    [ { "x1":..,"z1":..,"x2":..,"z2":..,"r":..,"dono"?:".." } ]        // segmentos com raio
  },
  "locais": [...], "encontros": [...], "itens": [...], "santuarios": [...], "inicio": {...},
  "construcoes": [...], "rio": [...], "riachoAlto": [...], "cachoeira": {...}, "pedrasRio": [...],
  "trilhas": {...}, "escadaria": [...]
}
```

As fórmulas de `alturaEm` (chão bilinear + superfícies) e de `bloqueado` estão em
`coroas/src/lamina/jornada/terreno.js` e são portadas como estão. Atenção: no `superficieRet`, o eixo
do arco é `eixo` (padrão `'z'`).

## Cenário (só em `data/floresta/`, exportado do navegador)

Gerado por `lamina-godot/tools/exportar-cenario.cjs` (Playwright) com a página
`coroas/exportar-cenario.html` + `coroas/src/lamina/exportar/cenario.js`, a partir da cena VIVA do navegador
(`criarCena`), depois de instalar os colisores do kit. Uso:

```sh
cd coroas && npx vite --host 127.0.0.1 --port 5182 --strictPort &     # servidor próprio
node lamina-godot/tools/exportar-cenario.cjs --trabalho /tmp/cenario   # [--url …] [--sem-capturas] [--so-instalar]
```

Os shaders e materiais especiais do navegador estão descritos em `docs/SHADERS-WEB.md`.

### Extensões de `regiao.json` no export do navegador

- `terreno.agua: "agua.f32"` e `terreno.bloqueioRecalculado: true`: o bloqueio é **recalculado** depois de
  registrar os pisos e paredes do kit (o `cena.js` do navegador não recalcula). O exportador só aceita a grade nova
  se nenhum item, encontro ou santuário alcançável a partir do `inicio` se perder; a grade antiga do navegador fica
  na pasta de trabalho (`extra/bloqueio-navegador.u8`).
- Os pisos do kit (closures `heightAt` no navegador) viram superfícies serializáveis:
  - `{"tipo":"piso", …, "arco":0, "eixo":"z"}` — um por `floors[]` da peça, já no mundo;
  - **novo** `{"tipo":"grade", "x","z","rot","y0","lx0","lz0","cell","nx","nz","h":[…],"caixa":[…]}` — o resto do
    `heightAt` da peça (degraus, rampas, tablados) amostrado a cada `cell` = 0,1 m onde ele fica acima dos pisos.
    `h[j*nx+i]` = altura relativa a `y0` (null = sem superfície). Regra:
    ```
    dx = px − x;  dz = pz − z;  c = cos(rot);  s = sin(rot)
    lx = dx·c − dz·s;  lz = dx·s + dz·c            // mesma rotação do "piso"
    i = floor((lx − lx0)/cell);  j = floor((lz − lz0)/cell)
    fora da grade ou h null → sem superfície;  senão  y0 + h[j*nx+i]
    ```
  `alturaEm` continua = maior superfície que cobre o ponto (pisos, escadas e grades), senão o chão. Erro máximo da
  conversão contra os closures do navegador: 0,04 m (bordas de célula).

### `cenario.json`

```jsonc
{
  "formato": 1,
  "regiao": "A Floresta dos Antigos",
  "pecas": { "<nome>": "res://assets/cenario/<pasta>/<nome>.glb", … },
  "unicas": [   // construções e a água: uma cena GLB por entrada
    { "peca": "templo", "x": 66, "y": 11.9557, "z": -16, "yaw": 3.3916, "escala": 1, "tipo": "templeHall", "id"?: "templo" }
  ],
  "instancias": {   // vegetação: um grupo por espécie e variante
    "cedar_0": {
      "especie": "cedar", "variante": 0,
      "partes": ["veg_barkSugi", "veg_foliage"],   // superfícies da malha, na ordem
      "lod": "cedar_0_lod" | null, "lodDist": 55 | null,   // malha de longe e distância da troca (por instância)
      "longe": 230,                                // corte por célula: dist(câmera, célula) − raio > longe
      "celula": 64,                                // tamanho sugerido das células (m)
      "campos": ["x","y","z","yaw","s","r0","g0","b0","r1","g1","b1"],
      "n": 265,
      "dados": [[x, y, z, yaw, s, r0, g0, b0, r1, g1, b1], …]
    }
  },
  "luzes": [ { "x","y","z", "cor": "#ffb25e", "intensidade": 1.4, "tremula": true, "dono": "santuarioEntrada" } ],
  "animadas": { "<peça>": ["fx_halo", "fx_fumaca", "anim_sino", "anim_badalo", "fx_fogo", "anim_estandarte"] },
  "materiais": { "<material>": { "origem": "kit:wood", "assado"?: {"sat", "cor_lin"}, "mistura"?: "aditiva",
                                 "veg"?: {"wind", "moss": {"v", "tint"?, "tri"?}, "foliage": {"trans"}},
                                 "polygonOffset"?: [f, u], "shader"?: "agua_rio", "ladoNoNavegador"?: "…" } }
}
```

- **Transformação de uma instância** (three `compose(p, q, s)`; os eixos são os mesmos do Godot):
  `Transform3D(Basis(Vector3.UP, yaw) * Basis.from_scale(Vector3(s, s, s)), Vector3(x, y, z))`. `y` já inclui o
  afundamento da espécie (`sink·s`). `mossRock` tem escala não uniforme: campos `sx, sy, sz` no lugar de `s`.
  Nenhuma instância é inclinada (só yaw).
- **Tons** `r<k>, g<k>, b<k>`: cor por instância da parte `k` (linear, multiplica textura × cor de vértice). Como cada
  parte tem o seu tom, use **uma MultiMesh por superfície** (`use_colors = true`, cor = tom da parte); a malha de LOD
  usa os mesmos tons por parte.
- `baixa` (só sub-bosque: samambaia, capim alto, flores, arbusto, junco): 1 = fica no modo celular (o navegador
  descarta metade quando `quality` é baixo).
- **Escolha de LOD** no navegador: por instância, distância xz até a câmera < `lodDist` → malha perto, senão `lod`.
- `luzes`: posição no mundo; `intensidade` na escala do three (`PointLight`, ver SHADERS-WEB.md § 8).
- `unicas[].tipo` = construtor do kit; `palicada` (anel de 28 trechos com vãos) e `escadaria` (lances + lajes) são
  peças fundidas ancoradas no centro do anel / em `ESCADARIA[0]`, com `yaw` 0.

### GLB (`assets/cenario/`)

| pasta | conteúdo |
|---|---|
| `construcoes/<nome>.glb` | nó `estatico` (todas as malhas estáticas fundidas: uma primitiva por material) + nós dinâmicos `anim_*`/`fx_*` com o pivô no lugar |
| `vegetacao/<especie>_<v>.glb`, `…_lod.glb` | uma malha por variante (uma superfície por parte); origem = pé da árvore |
| `agua/agua.glb` | `rio_0…`, `riacho_0…`, `cachoeira_cortina`, `cachoeira_espuma` (coordenadas de mundo) |
| `agua/normal.png`, `agua/ruido.png` | texturas da água (lineares) |
| `texturas/*.png` | todas as texturas, **externas** aos GLB (`../texturas/<nome>.png`), sem duplicatas |
| `terreno/*` | ver abaixo |

Convenções dos atributos:
- `COLOR_0` = cor de vértice (linear; o importador liga `vertex_color_use_as_albedo`).
- Vegetação: `TEXCOORD_1` → `UV2` = `aWind` (x = flexão de tronco/galho, y = tremor da folha).
- Água do rio: `UV` = `aCoord`, `UV2` = `aInfo2`, `TEXCOORD_2/3` → `CUSTOM0` = `aInfo`, `TANGENT` = `aTan` (w = 1).
  Cortina: `UV` = `aFall.xy`, `UV2` = `aFall.zw`. Espuma: `UV` = coordenadas locais em metros.
- Chamas (`fx_fogo*`): `UV2 = (px, pz)`, `CUSTOM0.xy = (py, fase)` — pivô e fase da animação.
- Materiais com `extras.mistura = "aditiva"` precisam de `blend_mode = ADD`, `unshaded`, sem escrita de profundidade
  (o glTF não tem mistura aditiva). Materiais `veg_*` e `agua_*` precisam dos shaders de SHADERS-WEB.md; os
  materiais `agua_*` do GLB são só substitutos (cor lisa).
- Limites de textura: kit 512 (miúdos — laca, bronze, ferro, aço, cerâmica, barro, cinza, brasa, cumeeira — 256),
  vegetação 1024, atlas de folhagem 2048; a rocha da vegetação usa `../terreno/rocha.png`.

### Terreno (`assets/cenario/terreno/`)

| arquivo | formato | significado |
|---|---|---|
| `capim.png`, `floresta.png`, `trilha.png`, `rocha.png` | RGB sRGB, 1024² | albedos do shader do navegador (`terrain_*_albedo.webp`) |
| `pesos.png` | RGBA8, 401 × 451 | grade de 1 m da região: texel (i, j) = mundo (x0 + i, z0 + j) = (−200 + i, −215 + j), linha 0 = z0. RGBA = (floresta, trilha, rocha, margem) × 255 — exatamente o atributo `peso` do shader do navegador. Amostrar em `uv = ((x − x0) + 0,5)/401, ((z − z0) + 0,5)/451`, filtro linear, sem repetição. |
| `t3d_controle.u32` | uint32 LE, 512 × 512 | mapa de controle do Terrain3D alinhado às regiões de 256 m: origem (−256, −256), 1 m por texel, linha j = z = −256 + j; fora da região exportada as bordas são estendidas. Bits: `base << 27` (5 bits), `over << 22` (5), `blend << 14` (8 bits, 0–255 = peso de `over`), buraco/nav/autoshader = 0. Carregar como `Image.FORMAT_RF` com os bits reinterpretados (é o formato do Terrain3D). |
| `t3d_cor.png` | RGBA8 linear (não sRGB), 512 × 512, mesma grade | RGB = multiplicador de cor / 1,25 (tom do capim pelo ruído `n` × variação ampla `0,86 + 0,28·vn(xz·0,021)`); A = 0,5 + (rugosidade − 0,95), com rugosidade = 0,95 − 0,32·margem (modificador de rugosidade do Terrain3D: 0,5 = neutro; na margem molhada A desce até ≈ 0,18). |

Camadas do controle (ids) e como configurar os `Terrain3DTextureAsset`:

| id | camada | textura | escala de UV (repetições por metro) | `albedo_color` (linear) |
|---|---|---|---|---|
| 0 | capim | `capim.png` | 0,24 | 1,25 × (1, 1, 1) (o tom do capim está no mapa de cor) |
| 1 | floresta | `floresta.png` | 0,264 | 1,25 × (0,85, 0,80, 0,72) |
| 2 | trilha | `trilha.png` | 0,216 | 1,25 × (1, 1, 1) |
| 3 | rocha | `rocha.png` (triplanar no navegador, 0,18) | 0,18 | 1,25 × (0,92, 0,95, 0,90) |
| 4 | margem (terra molhada) | `trilha.png` | 0,216 | 1,25 × (0,45, 0,42, 0,38) |

O fator 1,25 desfaz a divisão do mapa de cor. Pesos efetivos por metro (a mistura do navegador reescrita como
soma, com `n`, `n2` os ruídos de valor do shader): `wf, wp, wr` como em SHADERS-WEB.md § 2, `m = 0,75·margem`,
`W = (capim (1−wf)(1−wp)(1−wr)(1−m), floresta wf(1−wp)(1−wr)(1−m), trilha wp(1−wr)(1−m), rocha wr(1−m),
margem m)`; `base`/`over` = as duas maiores, `blend = W_over/(W_base + W_over)`. O Terrain3D só mistura duas
camadas por vértice e usa a própria anti-repetição: para a fidelidade máxima use `pesos.png` com o shader de
SHADERS-WEB.md § 2 numa malha própria.

### `ambiente.json`

Sol, hemisfério, neblina (com o ajuste `neblina.godot` para `FOG_MODE_DEPTH`), céu, raios de luz, luzes pontuais,
vento, vegetação (`longe`, `lodDist`, células, sub-bosque do celular, corte das construções a 230 m, animações a
70 m), folhas caindo, capim que segue o herói, e água (`texturas`, `estilo` = `WATER_STYLE`, `pedacos[]` com as pedras
de cada malha do rio, uniforms das 5 camadas da cachoeira, respingos). `sol.sombra.godot` traz o bias validado no
Compatibility. As intensidades three e as energias Godot (`energiaGodot = I/π`) vêm lado a lado.
