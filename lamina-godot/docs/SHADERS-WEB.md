# Shaders do jogo web (three.js) — referência para o porte em Godot

Descreve todos os shaders e materiais especiais da jornada no navegador (`coroas/src/lamina/jornada/`),
com entradas, fórmulas, uniforms e valores, para reescrever em Godot 4.8 **Compatibility (GLES3)**.
Os valores numéricos de cada instância (cores, pedras do rio, partículas da cachoeira, etc.) estão em
`data/floresta/ambiente.json` e `data/floresta/cenario.json`; aqui fica a matemática.

Fontes: `cena.js` (terreno, céu, raios, luzes, neblina), `kit/vegetacao.js` (vento, musgo, folhagem,
folhas caindo, capim), `kit/agua.js` (rio, cachoeira, partículas, respingos), `kit/arquitetura.js`
(saturação do kit, fogo, fumaça, halo, estandarte, sino).

## 0. Convenções e conversões (vale para tudo)

| three.js | Godot |
|---|---|
| Cores `#hex` / `Color.set()` são sRGB e viram **lineares** no uniform (ColorManagement). | `Color("#hex")` em GDScript também é sRGB; passe `.srgb_to_linear()` para uniforms `vec3`, ou declare `uniform vec3 c : source_color`. |
| `DirectionalLight.intensity` I | `light_energy = I/π` (o Godot multiplica a energia por π e divide no Lambert). Sol: 2,4 → **0,764**. |
| `HemisphereLight` (céu, chão, I) | irradiância = `mix(chão, céu, 0,5 + 0,5·N.y)·I`; o Godot não tem: use luz ambiente em cor (`céu.lerp(chão, 0,35)`, energia I/π = **0,382**) ou faça o `mix` no shader (`AMBIENT`/`EMISSION`). |
| `FogExp2(cor, d)`: f = 1 − exp(−(d·dist)²) | A neblina exponencial do Godot é 1 − exp(−k·dist), densa demais perto. Use `FOG_MODE_DEPTH`: `fog_density 1`, `fog_depth_begin 0`, `fog_depth_end 225` (175 no celular, d = 0,011), `fog_depth_curve 0,8` — ajuste por mínimos quadrados, erro máx. ≈ 0,04 de 0 a 400 m. Validado no Compatibility. |
| Tone mapping `ACESFilmic`, exposição 1,05, saída sRGB | `TONE_MAPPER_ACES`, `tonemap_exposure 1.05`. |
| Shaders com `#include <tonemapping_fragment>` + `<colorspace_fragment>` escrevem cor **linear** antes do tonemap. | Shader espacial `unshaded`: `ALBEDO = cor`, `ALPHA = a` (o Godot aplica tonemap, sRGB e neblina). |
| Shaders **sem** esses includes (o céu) escrevem o valor sRGB direto na tela, sem tonemap. | O céu do Godot sempre passa pelo tonemap: ver §3. |
| Texturas de imagem carregadas por `TextureLoader` têm `flipY = true`: `texture2D(t, uv)` com v = 0 lê a **última** linha do arquivo. | No Godot v = 0 é a primeira linha. Para usar as mesmas UVs dos shaders (terreno, água): `texture(t, vec2(uv.x, 1.0 - uv.y))`. As `DataTexture` (atlas de folhagem, ruído da água) têm `flipY = false`: amostre direto. As texturas **dentro dos GLB** já foram corrigidas pelo GLTFExporter. |
| `time` | Use um uniform global de tempo em segundos (`TIME` serve, mas a água precisa dos valores embrulhados da §6.1). |

Avisos para o Compatibility/GLES3 em celular:
- Use `highp` nos hashes `fract(sin(x)·43758,5)` (terreno, céu); em `mediump` eles viram ruído quebrado. Para ficar
  idêntico ao navegador, prefira as texturas que o exportador já calculou (`pesos.png`) e um hash inteiro.
- `inverse(mat3)` existe no GLSL ES 3.0 e na linguagem de shader do Godot, mas é caro por vértice: para
  instâncias só com yaw e escala uniforme, `inverse(M) * v = transpose(M) * v / s²`.
- `dFdx/dFdy` funcionam no Compatibility (o recorte de bordas da folhagem usa).
- Arrays de uniforms (`uRocks[6]`) e laços com limite constante funcionam; use `#define` ou constante.
- Não há `polygonOffset` em material do Godot: o decalque `veg_decal` precisa de um pequeno
  deslocamento em direção à câmera no vértice (`POSITION.z -= 0.0005 * POSITION.w` aproximadamente).

## 1. Materiais do kit (construções) — `std({sat, bright})`

`MeshStandardMaterial` com `vertexColors`. `bright` multiplica a cor; `sat ≠ 1` injeta logo depois do
`map_fragment` (antes da cor de vértice):

```glsl
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, sat);
// diffuseColor = color × texel (linear); depois: × cor de vértice
```

**No porte isso já está assado**: a textura `<material>_cor.png` contém `desat(cor × texel, sat)` em linear
(gravada em sRGB) e a cor do material é branca; `extras.assado = {sat, cor_lin}` guarda os parâmetros
originais. A cor de vértice (sujeira, musgo, tons por peça) continua em `COLOR_0` → no Godot
`vertex_color_use_as_albedo = true` (linear). Nada a fazer em shader.

Efeitos do kit (`fx()`): `MeshBasicMaterial` sem luz, `transparent`, `depthWrite false`, `DoubleSide`,
**mistura aditiva** (`extras.mistura = "aditiva"` no GLB → no Godot `blend_mode = BLEND_MODE_ADD`,
`shading_mode = UNSHADED`, `cull_disabled`, sem escrita de profundidade). Cor = `color × texel × corVértice`.

| material | textura | cor | opacidade |
|---|---|---|---|
| `kit_fire` (chamas) | `kit_fire_cor.png` | #d88a48 | 1 |
| `kit_halo` (círculo no chão dos santuários) | `kit_halo_cor.png` (mancha suave) | #ffb060 × cor de vértice 0,45 | 0,55 → animada |
| `smokeAdd` (fumaça de incenso, não exportada) | a mesma mancha do halo | #c8c2b8 | 1 |

Exceção de lado: `kit_shoji` é `DoubleSide` no navegador, mas a geometria é sempre caixa fechada; foi
exportado com um lado (`extras.ladoNoNavegador`). Com dupla face o Compatibility deixava o papel aceso
sob a sombra do beiral.

### 1.1 Animações do kit (nós `anim_*` / `fx_*` dentro dos GLB; lista por peça em `cenario.json → animadas`)

O navegador só anima peças a menos de **70 m** do herói (`ambiente.json → vegetacao.animadasPerto`).

- **Chama** (`fx_fogo`, `fx_fogo_2`…): cartões cruzados. Cada vértice tem pivô e fase em
  `UV2 = (px, pz)` e `CUSTOM0.xy = (py, fase)` (coordenadas locais do nó). Shader de vértice:
  ```glsl
  float ph = fase;
  float f = 0.84 + 0.16 * sin(t*(9.0 + mod(ph,7.0)*2.3) + ph) * sin(t*(5.1 + mod(ph,5.0)) + ph*2.0);
  float dy = VERTEX.y - py;
  float sway = sin(t*2.3 + ph) * 0.12 * dy;
  VERTEX.x = px + (VERTEX.x - px) * (1.0 + 0.06*sin(t*7.0 + ph)) + sway;
  VERTEX.y = py + dy * f;
  VERTEX.z = VERTEX.z + sway * 0.5;
  ```
  (No kit a fase é `fonte·7 + cartão` e o pivô é o centro da fonte; aqui a fase é o índice do cartão e o pivô
  o meio da aresta de baixo — diferença invisível.) Luz pontual da fogueira: ver §8.
- **Halo**: `opacidade = 0,5 + 0,06·sin(1,7·t)`.
- **Fumaça de incenso** (`fx_fumaca`, só listada; refeita na CPU a cada quadro no navegador): 7 partículas,
  cada uma 2 quadrados cruzados (XY e ZY) com UV 0..1. Origem local `(0, iy + 0,45, 0,55)` do santuário
  (`iy` = altura do incensário; ≈ o nó `fx_halo` + 0,5 m). Para i = 0..6:
  `ph = fract(0,22·t + i/7)`, `y = oy + 1,5·ph`, meia-largura `s = 0,06 + 0,32·ph`,
  `x = ox + sin(0,7t + 1,7i + 4ph)·0,12·ph`, `z = oz + cos(0,5t + i)·0,08·ph`,
  cor de vértice `c·(1, 0,95, 0,9)` com `c = sin(π·ph)·0,28`. Sugestão Godot: `GPUParticles3D`/`CPUParticles3D`
  com 7 partículas, vida 4,55 s (1/0,22), material aditivo.
- **Estandarte** (`anim_estandarte`): plano 0,58 × min(3, altura − 1) com 5 × 12 segmentos, preso no mastro pela
  borda x = 0,04. Para cada vértice de repouso (x, y) (x de 0,04 a 0,62; y de −alt a 0):
  `f = x/0,58`, `z = sin(2,2t + ph − 1,4y + 2x)·0,09·f + sin(3,7t + 2,5y + ph)·0,03·f`, normais recalculadas
  (no shader: derive a normal por diferenças finitas ou use `NORMAL` fixa + `cull_disabled`).
  `ph` é aleatório por estandarte (0..6); qualquer valor serve.
- **Sino** (`anim_sino`, pivô no nó): `rot.x = sin(0,9t)·0,012`, `rot.z = sin(0,7t + 1)·0,008`.
  **Badalo** (`anim_badalo`, tora pendurada): `rot.x = sin(1,3t)·0,05`. Ordem de Euler XYZ.

## 2. Terreno — `materialTerreno` (cena.js)

`MeshStandardMaterial` (rugosidade 0,95, metal 0) com atributo por vértice `peso = (floresta, trilha, rocha,
margem)` em [0,1] (grade de 1,5 m no navegador; no porte, `terreno/pesos.png`, 1 texel por metro, ver
FORMATO-DADOS.md). Texturas: capim, floresta, trilha, rocha (`assets/cenario/terreno/*.png`, sRGB, repetição).

```glsl
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x), mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x), f.y); }
vec3 duas(sampler2D t, vec2 uv){ return mix(texture(t,uv).rgb, texture(t,uv*0.27+0.31).rgb, 0.35); } // anti-repetição

vec2 uv = Wp.xz * 0.24;                      // Wp = posição no mundo
float n = vn(Wp.xz*0.08), n2 = vn(Wp.xz*0.55);
vec3 g  = duas(tGrass, uv)     * mix(vec3(.82,.92,.72), vec3(1.05,1.0,.86), n);
vec3 f  = duas(tForest, uv*1.1) * vec3(.85,.8,.72);
vec3 pa = duas(tPath, uv*0.9);
vec3 an = abs(normalize(Wn)); an /= (an.x+an.y+an.z);   // rocha triplanar (pesos lineares, não ^4)
vec3 r  = texture(tRock, Wp.zy*0.18).rgb*an.x + texture(tRock, Wp.xz*0.18).rgb*an.y + texture(tRock, Wp.xy*0.18).rgb*an.z;
float wf = smoothstep(.2,.8,  peso.r + (n2-.5)*.5);
float wp = smoothstep(.25,.75, peso.g + (n2-.5)*.35);
float wr = smoothstep(.3,.7,  peso.b + (n-.5)*.3);
vec3 c = mix(g, f, wf);
c = mix(c, pa, wp);
c = mix(c, r*vec3(.92,.95,.9), wr);
c = mix(c, pa*vec3(.45,.42,.38), peso.a*.75);  // margem: terra molhada
c *= .86 + .28*vn(Wp.xz*0.021);                 // variação ampla
ALBEDO = c;                                      // (diffuseColor branco × c)
ROUGHNESS = mix(0.95, 0.55, peso.a*0.8);
```

Lembre do `flipY` (§0) se quiser os mesmos texels: `texture(t, vec2(uv.x, 1.0-uv.y))`. O terreno recebe sombra.

**Versão Terrain3D** (o que `t3d_controle.u32` e `t3d_cor.png` reproduzem por metro, com os mesmos ruídos
calculados na CPU em precisão dupla): as 5 camadas efetivas são
`W_capim = (1−wf)(1−wp)(1−wr)(1−m)`, `W_floresta = wf(1−wp)(1−wr)(1−m)`, `W_trilha = wp(1−wr)(1−m)`,
`W_rocha = wr(1−m)`, `W_margem = m`, com `m = 0,75·peso.a` — a mistura acima reescrita como soma.
O mapa de controle guarda as duas maiores; o de cor guarda o tom do capim e a variação ampla. Tabela de
camadas, escalas de UV e cores por camada: FORMATO-DADOS.md § Terreno.

## 3. Céu — `criarCeu` (cena.js)

Esfera de raio 500 presa à câmera, `BackSide`, sem neblina, `gl_Position.z = w` (sempre no fundo). Entrada:
`vD = normalize(posição local)`, `sun = normalize(0.45, 0.5, −0.74)`, `t` (s).

```glsl
float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5); }
float vn(vec2 p){ /* igual ao do terreno, com h1 */ }
float h = clamp(vD.y, -0.2, 1.);
vec3 c = mix(vec3(.74,.79,.76), vec3(.60,.70,.78), smoothstep(0., .25, h));
c = mix(c, vec3(.36,.50,.68), smoothstep(.2, .8, h));
float s = max(dot(vD, sun), 0.);
c += vec3(1.,.88,.66)*pow(s,12.)*.35 + vec3(1.,.95,.85)*pow(s,600.)*3.;
vec2 q = vD.xz/(vD.y+.25)*1.4 + vec2(t*.004, 0.);
float cl = vn(q*2.)*.6 + vn(q*5.)*.3 + vn(q*11.)*.1;
c = mix(c, vec3(.92,.93,.92), smoothstep(.48,.8,cl)*smoothstep(.02,.25,h)*.7);
gl_FragColor = vec4(c, 1.);   // SEM tonemap e SEM conversão: c é o valor sRGB final na tela
```

No Godot (`shader_type sky`, `EYEDIR` = vD): o tonemap ACES é aplicado ao céu. Para chegar perto, escreva
`COLOR = pow(c, vec3(2.2)) / 1.05` (sRGB→linear e desfaz a exposição) e aceite a curva do ACES, ou inverta o ACES
numericamente (tabela 1D). O fundo da cena no navegador é #aab8b4 (cor da neblina) — só aparece onde o céu
não cobre. A maior parte do céu fica atrás das copas e da neblina.

## 4. Raios de luz entre as árvores — `criarRaios` (cena.js)

8 planos (4 no celular) de largura 2,2–4,7 m e altura 26 m, `DoubleSide`, **aditivos**, sem escrita de
profundidade, sem neblina explícita (o three aplica, mas a cor é aditiva). A cada quadro, para o deslocamento
fixo `(ox, oz)` de cada raio (aleatório em ±25 m): posição `(foco.x+ox, chão(x,z) + 11, foco.z+oz)`,
rotação Euler XYZ `(0,38, atan2(cam.x − x, cam.z − z), 0,18)` (encara a câmera em y, inclinado).

```glsl
float a = 1. - abs(vU.x - .5)*2.; a = a*a;
a *= smoothstep(0., .35, vU.y) * smoothstep(1., .6, vU.y);
gl_FragColor = vec4(vec3(1., .93, .74), a * .075 * (0.8 + 0.2*sin(t*.6 + vU.y*3.)));
```
(vU = UV do PlaneGeometry: v = 0 embaixo.) Sem tonemap/colorspace: valor sRGB somado direto. No Godot:
`blend_add`, `unshaded`, `ALBEDO = pow(vec3(1,.93,.74), vec3(2.2)) * a·0,075·(...)` (pequeno o bastante para o
tonemap não importar). Parâmetros em `ambiente.json → raiosDeLuz`.

## 5. Vegetação — `patch()` (kit/vegetacao.js)

Todos os materiais são `MeshStandardMaterial` com `vertexColors` (cor de vértice da geometria) × cor por
instância (`instanceColor`, o tom por parte em `cenario.json`). Flags por material em
`cenario.json → materiais.<nome>.veg`:

| material | textura (assets/cenario/texturas) | rug. | vento | musgo `v = (lim0, lim1, alturaBase, forçaBase)` | outros |
|---|---|---|---|---|---|
| `veg_foliage` | `veg_foliage_cor.png` (atlas 2048, alphaTest 0,5, DoubleSide) | 0,82 | sim | — | translucidez 0,4 |
| `veg_ground` | atlas | 0,82 | sim | — | translucidez 0,12 |
| `veg_atlas` | `veg_atlas_cor.png` (alphaTest 0,45, DoubleSide) | 0,85 | sim | — | translucidez 0,2 |
| `veg_barkSugi` | `veg_barkSugi_cor/normal` (normalScale 1,2) | 0,95 | sim | (0,5, 0,85, 2,2, 0,85), tinta (0,95, 1, 0,9) | |
| `veg_barkPine` | `veg_barkPine_cor/normal` (1,3) | 0,95 | sim | (0,75, 1, 0,8, 0,4) | |
| `veg_barkMaple` | `veg_barkMaple_cor/normal` | 0,85 | sim | (0,7, 1, 0,9, 0,5) | |
| `veg_bamboo` | `veg_bamboo_cor.png` | 0,55 | sim | — | |
| `veg_rock` | `../terreno/rocha.png` | 0,92 | não | (0,35, 0,72, 0,35, 0,5) | triplanar 0,42 |
| `veg_wood` | a casca do sugi | 0,95 | não | (0,15, 0,6, 0,25, 0,7) | |
| `veg_mossMound` | `veg_mossMound_cor.png` | 1 | não | (−3, −2, 0,1, 0) | triplanar 0,5 |
| `veg_decal` | atlas (alphaTest 0,5) | 1 | não | — | polygonOffset (−2, −2) |

A textura do musgo (`uMossMap`) é sempre `veg_mossMound_cor.png` (sRGB, repetição).

Todos os materiais com `patch` também reduzem o brilho rasante:
`material.specularF90 = 0.3; material.specularColorBlended *= 0.6;` → no Godot o mais próximo é
`SPECULAR ≈ 0,3` (F0 menor); não há controle de F90.

### 5.1 Vento (`WIND_VERT`, substitui `begin_vertex`; também no material de sombra)

Entradas: `aWind = UV2` no GLB (x = flexão do tronco/galho, y = tremor da folha), uniform
`uWind = (dir.x, dir.z, força)` com dir normalizado = (0,8, 0,6), força 1; `uTime` (s); matriz da instância
`M` (rotação·escala) e posição `P`.

```glsl
vec3 transformed = position;                       // VERTEX (espaço da malha)
float ph   = dot(P.xz, vec2(0.173, 0.291));
vec2  D    = uWind.xy;  float S = uWind.z;
float gust = 0.62 + 0.38 * sin(uTime*0.61 - dot(P.xz, D)*0.08) * sin(uTime*0.23 + ph);
float sw   = sin(uTime*1.17 + ph)*0.5 + sin(uTime*1.93 + ph*1.7)*0.22;
float B    = aWind.x * S;
vec3 O = vec3(D.x,0.,D.y) * B * (gust*0.85 + sw*0.5)
       + vec3(-D.y,0.,D.x) * B * 0.22 * sin(uTime*0.91 + ph*2.7);
float fp = dot(position, vec3(2.3,1.7,2.9)) + ph*3.0;
O += aWind.y * S * (0.45 + gust*0.55) * 0.05 *
     vec3(sin(uTime*5.3 + fp), 0.6*sin(uTime*6.7 + fp*1.3), cos(uTime*4.9 + fp*0.7));
float sc = length(M[1]);                           // escala da instância
transformed += inverse(M) * (O * sc);              // deslocamento em metros de mundo × escala
```
No Godot: em MultiMesh, `MODEL_MATRIX` já inclui a instância — `P = MODEL_MATRIX[3].xyz`,
`M = mat3(MODEL_MATRIX)`; `VERTEX += inverse(M) * (O*sc)`. Para a sombra balançar junto, o mesmo código roda
no passe de sombra (no Godot é automático: o `vertex()` vale para a sombra).
Com `VEG_FADE` (só o capim que segue o herói): `transformed *= smoothstep(R, 0.7R, distance(P.xz, centro.xz))`.

### 5.2 Musgo (`MOSS_VERT` / `MOSS_FRAG`, substitui `map_fragment`)

Vértice: `vVegPos` = posição no mundo; `vVegN` = normal no mundo (normalizada); `vVegH` = altura do vértice
acima da origem da instância (`mundo.y − P.y`, antes da matriz do modelo do grupo, que é identidade).

```glsl
vec3 N = normalize(vVegN);
#ifdef VEG_TRI                                       // rocha, monte de musgo
  vec3 bw = pow(abs(N), vec3(4.)); bw /= (bw.x+bw.y+bw.z);
  vec3 p = vVegPos * uTriScale;                     // 0,42 rocha, 0,5 musgo
  vec4 base = texture(map, p.zy)*bw.x + texture(map, p.xz)*bw.y + texture(map, p.xy)*bw.z;
#else
  vec4 base = texture(map, UV);
#endif
vec3 mt = texture(uMossMap, vVegPos.xz*0.55).rgb;
vec3 ms = texture(uMossMap, vec2(vVegPos.x + vVegPos.z, vVegPos.y)*0.55).rgb;
vec3 moss = mix(ms, mt, smoothstep(0.2, 0.7, abs(N.y)));
float nz = dot(texture(uMossMap, vVegPos.xz*0.06 + vVegPos.y*0.05).rgb, vec3(1.3)) - 0.45;
float vegMoss = smoothstep(uMoss.x, uMoss.y, N.y + nz*0.6);                         // topo
vegMoss = max(vegMoss, smoothstep(uMoss.z, uMoss.z*0.2, vVegH - nz*uMoss.z*0.8) * uMoss.w); // faixa da base
diffuse *= mix(base.rgb, moss*uMossTint, vegMoss);  // diffuse = cor do material (branco) × cor de vértice × instância
roughness = mix(roughness, 1.0, vegMoss);
```

### 5.3 Folhagem (`foliage`: cartões com alpha)

1. A linha `normal *= faceDirection;` é **removida**: as duas faces usam a mesma normal (não inverte atrás). No
   Godot, com `cull_disabled`, desfaça a inversão automática: `if (!FRONT_FACING) NORMAL = -NORMAL;`.
2. Recorte de perfil (antes do alpha test):
   ```glsl
   vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
   float ed = abs(dot(fn, normalize(vViewPosition)));
   alpha *= mix(0.35, 1.0, smoothstep(0.06, 0.32, ed));   // depois: alphaTest 0,5 (0,45 no atlas)
   ```
   (`vViewPosition` = −posição em espaço de visão; no Godot `-VERTEX` no fragment.)
3. Translucidez (somada à luz difusa direta, **sem sombra**, só o sol):
   ```glsl
   vec3 L = direção para o sol (espaço de visão);  vec3 V = normalize(vViewPosition);  // do ponto para a câmera
   float T = pow(max(dot(-V, L), 0.), 4.)*0.7 + 0.15*max(-dot(normal, L), 0.);
   directDiffuse += diffuseColor.rgb * sunColorLinear * 2.4 * T * uTranslucency;
   ```
   No Godot, o jeito barato e fiel (sem sombra, como no navegador) é `EMISSION += ALBEDO * sol_lin * 2.4 * T * trans`
   no `fragment()`, com a direção do sol num uniform convertida para espaço de visão (`VIEW_MATRIX`).
   `sol_lin` = #ffe2b8 em linear.
4. Sombra: os cartões projetam sombra recortada pelo alpha e balançando com o vento.

### 5.4 LOD, células e distância de corte

- LOD por **instância**: perto da câmera (distância xz < `lodDist`) usa `<especie>_<v>.glb`, senão `<especie>_<v>_lod.glb`
  (cedro 55, cedro jovem 40, bordo 50, pinheiro 60, bambu 30 m). Recalculado quando a câmera anda > 3 m.
  No Godot: duas MultiMesh por célula com `visibility_range_end = lodDist` (perto) e
  `visibility_range_begin = lodDist` (longe), com `visibility_range_*_margin` ≈ 2–3 m e fade opcional.
- Corte por **célula** (64 m para cedro/cedro jovem/pinheiro, 40 m nos outros): a célula some quando
  `distância(câmera, centro) − raio > longe` (`ambiente.json → vegetacao.longe`). As construções somem a 230 m
  do herói.
- Celular: `baixa = 0` nas espécies de sub-bosque (samambaia, capim alto, flores, arbusto, junco) são
  descartadas (o navegador fica com metade).

### 5.5 Folhas caindo — `createFallingLeaves`

Instâncias de um quadrado `size × size` (0,11 m) com material padrão (atlas, alphaTest 0,5, DoubleSide, rug. 0,8,
recebe sombra, não projeta). 3 nuvens (ver `ambiente.json → folhasCaindo`; `count` 260/180/120, celular 120/80/60).
Sementes por instância: `mulberry32(4242 + count)` gera, por folha, `aSeed = (R(),R(),R(),R())` e um quadrante
`q` do atlas escolhido em `{red:[0,0,1]}` (0 vermelho, 1 laranja, 2 amarelo, 3 verde) → `aQuad = (q%2, floor(q/2))`.
`uCell = (3/4, 1 − 3/4, 1/8, 1/8)` (célula "leaves" = [3, 2] na grade 4 × 4 do atlas, cada folha 1/8).

```glsl
float lfH(float n){ return fract(sin(n)*43758.5453); }
// UV:
vMapUv = uCell.xy + (vec2(aQuad.x, 1.0 - aQuad.y) + uv) * uCell.zw;
// rotação:
float sp = 0.55 + aSeed.z*0.5;
float tt = uLT*sp/uBox.y + aSeed.y;  float cy = floor(tt), F = fract(tt);
vec3 ax = normalize(vec3(lfH(aSeed.x*91.)-.5, lfH(aSeed.w*37.)-.5+.3, lfH(aSeed.z*53.)-.5));
mat3 Rm = rotação(ax, uLT*(1.5 + aSeed.w*3.) + aSeed.x*6.28);   // fórmula de Rodrigues
normal = Rm * normal;
// posição:
float A = lfH(aSeed.x*17. + cy*1.7)*6.2832, rr = sqrt(lfH(aSeed.y*29. + cy*3.1))*uBox.x;
vec3 base = uCenter + vec3(cos(A)*rr, uBox.y*(1.-F), sin(A)*rr);
base.xz += uLWind.xy * (F*uBox.y*0.35*uLWind.z)
         + vec2(sin(uLT*1.3 + aSeed.w*20.), cos(uLT*1.1 + aSeed.x*20.))*0.5;
float k = smoothstep(0., .04, F)*smoothstep(1., .96, F);           // nasce/some sem estalo
transformed = Rm*position*k + base;
```
`uBox = (raio, altura)`, `uLWind = (0,8, 0,6, 1)`. A UV de `PlaneGeometry` tem v = 0 embaixo; o atlas é DataTexture
(sem flip): a mesma conta vale no Godot.

### 5.6 Capim que segue o herói — `createGroundCover`

Não é exportado como instâncias (é procedural e acompanha o herói). Parâmetros em `ambiente.json → capim`;
malhas em `vegetacao/grass_*.glb`, `flowers_*.glb`, `fern_*.glb`. Cada espécie/variante tem uma grade toroidal
fixa no mundo de passo `d = 1/sqrt(dens/nVar)` (densidade por m²: capim 3,5, flores 0,25, samambaia 0,12; ×0,45 no
celular), `N = min(160, ceil(2·raio/d) + 1)` (raio 24, celular 16). Célula (i, j), com `hi(i, j, salt)` = hash
determinístico de `vegetacao.js` e `salt = seed·131 + ki·17 + vi·7` (seed 7):

- `x = (i + hi(i,j,salt+1))·d`, `z = (j + hi(i,j,salt+2))·d`; existe se `hi(i,j,salt) < 0,92` e
  `hi(i,j,salt+3) < máscara(x,z)` (0 na água, no bloqueado e a < 1,6 m das trilhas; senão 1);
- escala `lerp(0,7, 1,3, hi(salt+4))`, `y = chão(x,z) − 0,02`, yaw `hi(i,j,salt)·2π·7`;
- tom da parte k: `tint(hi(salt+5))` da espécie;
- material com `VEG_FADE`: `transformed *= smoothstep(raio, 0,7·raio, dist(instância, herói))`;
  sem sombra própria, recebe sombra.

## 6. Água — `kit/agua.js`

### 6.1 Uniforms partilhados e relógio

`WATER_STYLE` inteiro está em `ambiente.json → agua.estilo`; as cores viram lineares. Na cena, `setWaterSun(sol)`
**substitui** o sol do estilo: `uSunDir = normalize(0,45, 0,5, −0,74)`, `uSunColor = lin(#ffe2b8) × 2,4`.
Texturas: `uNormal = assets/cenario/agua/normal.png` (linear, repetição) e `uNoise = assets/cenario/agua/ruido.png`
(256², linear, RGBA: R = fbm(4, 5 oitavas), G = Voronoi F2−F1 (9 células), B = fbm(16, 3), A = 1 − F1 Voronoi (22)).
`normal.png` vem de `water_normal.webp` (flipY: use `vec2(u, 1−v)` se quiser os mesmos texels); `ruido.png` é
DataTexture (sem flip).

Relógio (CPU, para nunca passar números grandes à GPU):
```
uTimeV = t mod 3600;   uT4 = t mod 4;           // cachoeira: múltiplos de 1/4 s → período 4 s
ph0 = fract(t / uCycle);  uPhase = (ph0, fract(ph0 + 0.5), |1 − 2·ph0|);   uCycle = flowCycle = 1,6
uCaus = (fract(0,021t), fract(0,013t), fract(−0,017t), fract(0,024t))
```
`uDrift = 0` nos rios (só lagos o animam). `uOpacity = 1`.

### 6.2 Rio e riacho (`agua.glb`: nós `rio_k`, `riacho_k`; material `agua_rio`)

Atributos (nomes do navegador → GLB → Godot):

| navegador | significado | glTF | Godot |
|---|---|---|---|
| `aCoord` (vec2) | (u em metros através, v em metros ao longo da corrente) | TEXCOORD_0 | `UV` |
| `aInfo2` (vec2) | (lâmina d'água sobre o terreno `wet`, u 0..1) | TEXCOORD_1 | `UV2` |
| `aInfo` (vec4) | (profundidade, corredeira, velocidade, distância à margem) | TEXCOORD_2 + TEXCOORD_3 | `CUSTOM0` (xyzw) |
| `aTan` (vec3) | direção da corrente (mundo) | TANGENT (w = 1) | `TANGENT` |

Por pedaço (`ambiente.json → agua.pedacos[]`, na ordem dos nós): `pedras` = `uRocks[i] = (u, v, raio, força)` em
coordenadas `aCoord`, `shoreFoam`, `rapidsFoam`, `wake` (define `WAKE`); `ROCKS` = número de pedras.

Material: `transparent`, `depthWrite false`, `DoubleSide`, neblina sim, render order 0. No Godot:
`render_mode unshaded, cull_disabled, depth_draw_never, blend_mix` (a cor final é dividida pelo alfa — ver fim).

Vértice:
```glsl
float r = aInfo.y;  float inner = smoothstep(0.15, 1.2, aInfo.w);
float w1 = sin(aCoord.y*2.3 + aCoord.x*1.1) * cos(uTimeV*2.1 + aCoord.x*0.7);
float w2 = sin(aCoord.y*4.1 - aCoord.x*2.6 - uTimeV*3.3);
p.y += uChop * r * inner * (w1*0.65 + w2*0.35);           // uChop = 0,07: ondas paradas das corredeiras
```
Fragmento (c = aCoord, depth = max(aInfo.x,0), rapids = clamp(aInfo.y), speed = aInfo.z, wet = aInfo2.x):
```glsl
vec2 nrm(vec2 uv){ return texture(uNormal, uv).xy*2.-1.; }
float jit = texture(uNoise, c*0.021).r;                   // (sem isso em LOWQ)
float ph0 = fract(uPhase.x + jit), ph1 = fract(ph0 + .5), bl = abs(1. - 2.*ph0);
float o0 = speed*ph0*uCycle, o1 = speed*ph1*uCycle;      // flow map em duas fases
vec2 uvA = c/uTile + uDrift.xy;                          // uTile = 3,4 m
vec2 nA = mix(nrm(uvA - vec2(0., o0/uTile)), nrm(uvA - vec2(0., o1/uTile)), bl);
float tB = uTile*0.23;  vec2 uvB = c/tB + uDrift.zw + vec2(.13,.29);
vec2 nB = mix(nrm(uvB - vec2(0., o0/tB)), nrm(uvB - vec2(0., o1/tB)), bl);
vec2 nxy = (nA*0.7 + nB*0.5) * uNStrength * (1. + rapids*1.8 + min(speed,3.)*0.12);  // LOWQ: só nA
vec3 N = normalize(vN), Tn = normalize(vT - N*dot(vT,N)), Bn = cross(Tn, N);
vec3 n = normalize(N + Bn*nxy.x + Tn*nxy.y);
vec3 V = normalize(cameraPosition - vWorld);
float F = min(0.02 + 0.98*pow(1. - max(dot(n,V),0.), 5.), uFresMax);              // 0,8
vec3 R = reflect(-V, n);  float ry = max(R.y, 0.);
vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(ry, 0.55));
float az = atan(R.z, R.x)*0.6366;
float tlh = uTreeLineH*(0.45 + 0.75*texture(uNoise, vec2(az*2., 0.37)).b);      // LOWQ: uTreeLineH
sky = mix(sky, uTreeLine, uTreeLineAmt*(1. - smoothstep(tlh*0.55, tlh, ry)));     // mata refletida
vec3 L = normalize(uSunDir);  float sunUp = clamp(L.y*4., 0., 1.);  float rl = max(dot(R,L), 0.);
vec3 spec = uSunColor*(pow(rl, uSpecPower)*uSpecAmt + pow(rl, 18.)*0.035)*sunUp;  // 420, 2,2
float gN = max(dot(N,V), 0.12);
float path = depth*(0.55 + 0.45/gN);
float absorb = 1. - exp(-path*uAbsorb);                                           // 0,85
vec3 light = uAmbient + uSunColor*max(L.y,0.)*0.32;
vec3 body = mix(uShallow, uDeep, 1. - exp(-depth*uAbsorbColor)) * light;
float aBody = mix(uAlphaShallow, uAlphaDeep, absorb);                             // 0,05 → 0,96
body = mix(body, uShallow*light*1.25, rapids*0.35);
aBody = max(aBody, rapids*0.45*smoothstep(0.05, 0.3, depth));
vec3 col = F*sky + (1. - F)*aBody*body;                                           // pré-multiplicado
float alpha = 1. - (1. - F)*(1. - aBody);
// cáusticas (não em LOWQ)
vec2 bed = vWorld.xz - V.xz/max(V.y, 0.25)*depth*0.75;
vec2 wob = (texture(uNoise, bed*0.08 + uCaus.yx).rb - 0.5)*0.5;
float c1 = 1. - smoothstep(0., 0.1, texture(uNoise, bed*0.43 + wob + uCaus.xy).g);
float c2 = 1. - smoothstep(0., 0.1, texture(uNoise, bed*0.37 - wob + uCaus.zw).g);
float caus = c1*c2*1.6 + (c1 + c2)*0.22;
float causK = caus*uCaustics*(1. - absorb)*sunUp*smoothstep(0.03, 0.25, depth)*(1. - F);
col += uSunColor*causK*0.07;  alpha = min(1., alpha + causK*0.03);
// espuma
vec2 fc = vec2(c.x*0.55, c.y*0.17);  float fs = 0.17;
vec4 fn = mix(texture(uNoise, fc - vec2(0., o0*fs)), texture(uNoise, fc - vec2(0., o1*fs) + vec2(.5,.25)), bl);
float fnoise = fn.r*0.55 + fn.b*0.45;
float shore = (1. - smoothstep(0., 0.07 + rapids*0.1, wet))*uShoreFoam;
float rap = rapids*uRapidsFoam*(0.42 + 0.22*smoothstep(0.5, 3., speed));
float rock = 0.;
for (int i = 0; i < ROCKS; i++) {
  vec4 rk = uRocks[i];  vec2 d = c - rk.xy;  float rr = rk.z;
  float dist = length(d) + (fn.r - .5)*rr*0.9 + (fn.b - .5)*0.25;
  float up = 1. + 0.6*smoothstep(0., -rr, d.y);                                  // almofada a montante
  float ring = mix(0.5, 1., smoothstep(rr*0.3, rr*0.9, dist))
             * (1. - smoothstep(rr*0.9, rr + (0.14 + 0.22*rk.w)*up, dist))*0.85;
  #ifdef WAKE
  float down = max(d.y, 0.);  float fall = step(0., d.y)*exp(-down/(rr*5. + 2.5));
  float hw = rr*(0.8 + 0.1*down);
  float core = 1. - smoothstep(hw*0.35, hw, abs(d.x));
  float vline = 1. - smoothstep(0., 0.16 + 0.03*down, abs(abs(d.x) - (rr*0.85 + 0.3*down)));
  ring = max(ring, fall*max(core*0.55, vline*0.5));
  #endif
  rock = max(rock, ring*min(rk.w, 1.));
}
float mask = clamp(max(max(shore, rap), rock), 0., 1.25);
float foam = smoothstep(1. - mask, 1. - mask + 0.3, fnoise + fn.a*0.18*mask);
foam *= 0.62 + 0.38*smoothstep(0.15, 0.55, fn.a);
vec3 fcol = uFoamColor*(uAmbient*1.1 + uSunColor*max(L.y,0.)*0.55)*(0.82 + 0.18*fn.b);
col = col*(1. - foam) + fcol*foam;  alpha = alpha*(1. - foam) + foam*0.96;  spec *= 1. - foam;
col += spec;  alpha = min(1., alpha + dot(spec, vec3(0.3))*0.5);
float edge = smoothstep(-0.005, 0.035, wet);                                      // funde na margem
col *= edge;  alpha *= edge*uOpacity;  col *= uOpacity;
gl_FragColor = vec4(col/max(alpha, 0.001), alpha);   // depois: tonemap, sRGB, neblina
```
No Godot: `ALBEDO = col / max(alpha, 0.001); ALPHA = alpha;` (unshaded). `cameraPosition` = `CAMERA_POSITION_WORLD`,
`vWorld` = `(INV_VIEW_MATRIX * vec4(VERTEX,1)).xyz`. A água não recebe a sombra das árvores no navegador
(no Godot, `unshaded` também não recebe — mantém igual).

### 6.3 Cachoeira (`agua.glb`: `cachoeira_cortina`, `cachoeira_espuma`; uniforms em `ambiente.json → agua.cachoeira`)

**Cortina** (`agua_cachoeira`; render order 3; transparente, sem escrita de profundidade, DoubleSide).
`aFall = (u 0..1, k = tempo normalizado de queda (<0 no lábio), x em metros, k·Tqueda)` → `UV = aFall.xy`,
`UV2 = aFall.zw`. `uLipK = 0,5`.
```glsl
// vértice
float k = max(aFall.y, 0.);
p += normal * sin(aFall.z*2.1 + uTimeV*3.1 + k*7.)*0.06*k;
// fragmento
float a = vF.x, k = vF.y, xm = vF.z, rel = vF.w - uT4;
float side = 1. - smoothstep(0., 0.14, min(a, 1. - a));  float kk = clamp(k, 0., 1.);
float s1 = texture(uNoise, vec2(xm*0.45, rel*0.25)).r;
float s2 = texture(uNoise, vec2(xm*1.7 + .31, rel*0.75)).b;
float s3 = texture(uNoise, vec2(xm*4.1 + .67, rel*1.25)).r;
float n = s1*0.45 + s2*0.35 + s3*0.2;
float thr = mix(0.16, 0.6, pow(kk, 1.25)) + side*0.32;
float cov = smoothstep(thr - 0.1, thr + 0.12, n + 0.12*(1. - kk));
float aer = smoothstep(0.02, 0.3, kk)*(0.6 + 0.4*s3);
float lipBand = (1. - smoothstep(0., 0.07, abs(k - 0.015)))*(0.5 + 0.5*s2);
aer = max(aer, lipBand*0.85);  float alphaK = 1.;
if (k < 0.) {
  float lip = smoothstep(-uLipK, 0., k);
  float fn = texture(uNoise, vec2(xm*0.9, rel*0.5)).a*0.5 + s2*0.5;
  float foam = smoothstep(1. - lip*0.9, 1.15 - lip*0.9, fn + 0.2);
  cov = max(foam, 0.35*lip);  aer = foam;  alphaK = smoothstep(-uLipK, -uLipK*0.5, k);
}
vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);  if (dot(N,V) < 0.) N = -N;
vec3 L = normalize(uSunDir);
float diff = max(dot(N,L), 0.)*0.55 + 0.45;
float back = pow(max(dot(-V,L), 0.), 5.)*0.7;
vec3 light = uAmbient*1.05 + uSunColor*(diff*0.42 + back*(1. - aer*0.5));
vec3 col = mix(uFallTint, uFallColor, aer)*light;                       // #86b9b0 → #eef4f3
vec3 R = reflect(-V, N);  col += uSunColor*pow(max(dot(R,L), 0.), 50.)*(1. - aer)*0.5;
float alpha = cov*mix(0.42, 0.9, aer)*(1. - side*0.45);
alpha *= mix(1., 0.62, smoothstep(0.45, 1., kk));
alpha *= 1. - smoothstep(0.9, 1., kk)*0.7;
alpha *= alphaK*uOpacity;
```
**Espuma da base** (`agua_espuma`; render order 2). `UV = vL` = coordenadas locais em metros; `uHalfW`, `uRad`.
```glsl
// vértice
float dd = length(vec2(max(abs(uv.x) - uHalfW, 0.), uv.y));
p.y += sin(uv.x*3.1 + uTimeV*5.)*cos(uv.y*2.7 - uTimeV*4.)*0.07*exp(-dd/(uRad*0.3));
// fragmento
float inten = exp(-dd/(uRad*0.42)), edge = 1. - smoothstep(uRad*0.6, uRad, dd);
float n1 = texture(uNoise, vec2(vL.x*0.3, (dd - uT4)*0.5)).r;
float n2 = texture(uNoise, vL*0.27 + vec2(uT4*0.25, -uT4*0.5)).a;
float n3 = texture(uNoise, vL*0.61 + vec2(-uT4*0.5, uT4*0.25)).b;
float n = n1*0.5 + n2*0.3 + n3*0.2;  float m = inten*1.05;
float foam = smoothstep(1. - m, 1. - m + 0.3, n)*edge;
foam *= 0.5 + 0.5*smoothstep(0.25, 0.7, n2 + n3*0.3);
vec3 col = uFoamColor*(uAmbient*1.1 + uSunColor*max(L.y,0.)*0.5)*(0.85 + 0.15*n3);
gl_FragColor = vec4(col, foam*0.92*uOpacity);
```
**Partículas** (`cachoeira-respingos` 220, `cachoeira-borrifo` 36 com `WISPY`, `cachoeira-nevoa` 22 com `WISPY`;
render order 4/4/5; não exportadas como malha — billboard instanciado, animado só na GPU). Cada instância tem
`aSeed[i] = (hash(4i, seed, 99), hash(4i+1, …), hash(4i+2, …), hash(4i+3, …))` com seed 3 (respingos), 5 (borrifo),
4 (névoa) e `hash` inteiro de `agua.js`:
`h = imul(ix,374761393) ^ imul(iy,668265263) ^ imul(seed,1442695041); h = imul(h ^ (h>>>13), 1274126177); h ^= h>>>16; h/2³²`.
Quad de −0,5..0,5 (`position.xy`).
```glsl
// vértice
float life = mix(uLife.x, uLife.y, aSeed.z);
float ph = fract(uTimeV/life + aSeed.w), tau = ph*life;
float ang = aSeed.y*6.2831853;  vec2 dir = vec2(cos(ang), sin(ang));  dir.y = mix(dir.y, abs(dir.y), uFwdBias);
float up = mix(uVel.x, uVel.y, fract(aSeed.z*7.13 + aSeed.x*3.7));
float outv = mix(uVel.z, uVel.w, fract(aSeed.x*5.31 + aSeed.w*2.1));
vec3 o = uOrigin + uRight*((aSeed.x*2. - 1.)*uHalfW) + uFwd*((fract(aSeed.y*9.7) - 0.5)*uSpreadZ);
vec3 vel = (uRight*dir.x + uFwd*dir.y)*outv + vec3(0., up, 0.);
float tt = uDrag > 0. ? (1. - exp(-tau*uDrag))/uDrag : tau;
vec3 p = o + vel*tt + vec3(0., uRise*tau - 0.5*uGrav*tau*tau, 0.);
float size = mix(uSize.x, uSize.y, sqrt(ph))*(0.7 + 0.6*fract(aSeed.w*13.1));
vA = smoothstep(0., 0.12, ph)*(1. - smoothstep(0.55, 1., ph));
vA *= smoothstep(uFloorY - 0.05, uFloorY + 0.15, p.y);
vec4 mv = viewMatrix*vec4(p, 1.);
vA *= smoothstep(0.6, 3. + size, -mv.z);
float rot = aSeed.y*6.28 + tau*0.3;
mv.xy += mat2(cos(rot), -sin(rot), sin(rot), cos(rot))*position.xy*size;   // billboard em espaço de visão
vUv = position.xy + 0.5;  vSeed = aSeed.xy;
// fragmento
float r = length(vUv - .5)*2.;  float a = 1. - smoothstep(1. - uSoft, 1., r);
#ifdef WISPY
a *= smoothstep(0.25, 0.8, texture(uNoise, vUv*0.45 + vSeed).r + (1. - r)*0.35);
#endif
a *= vA*uOpacity;  if (a < 0.003) discard;
vec3 col = uFoamColor*(uAmbient*1.15 + uSunColor*max(L.y,0.)*0.45);
```
No Godot: `MultiMesh` de quads com `INSTANCE_CUSTOM = aSeed` (ou um `ArrayMesh` com os 4 vértices × N e a
semente em `CUSTOM0`), `render_mode unshaded, depth_draw_never, cull_disabled`; o billboard é feito em
`MODELVIEW`/`POSITION` à mão como acima. `MultiMesh.custom_aabb` grande (`frustumCulled = false` no navegador).

### 6.4 Respingos dos passos (`createSplashes`, máx. 96)

Pool na CPU: `emit(x, y, z, n = 6, {speed 1,1, up 2, size 0,15})` com LCG `rnd = rnd·16807 mod (2³¹−1)` (semente 12345):
ângulo `a = rnd·2π`, `s = speed·(0,4 + 0,8·rnd)`, posição `(x + cos a·0,08, y + 0,02, z + sin a·0,08)`,
velocidade `(cos a·s, up·(0,5 + 0,7·rnd), sin a·s)`, vida `0,35 + 0,4·rnd`, tamanho `size·(0,6 + 0,9·rnd)`.
`update(dt)`: `vy −= 9,81·dt`, integra, morre ao voltar abaixo do chão com `vy < 0`; alfa `(1 − f²)·0,85`, tamanho
`size·(1 + 0,8f)` com `f = idade/vida`. Shader: billboard em espaço de visão, `a = (1 − smoothstep(0,35, 1, r))·alfa`,
cor = a das partículas. Disparado por `pisarAgua(x, z)` quando o herói anda na água (nível em `agua.f32`).

## 7. Neblina, sombra e luz do sol

- Neblina: ver §0 (cor #aab8b4; `fog_sky_affect = 0` porque o céu do navegador não leva neblina).
- Sol: cor #ffe2b8, intensidade 2,4 (energia Godot 0,764), direção **para** o sol `normalize(0,45, 0,5, −0,74)`;
  a luz aponta para `−dir`. Sombra: mapa 2048 (1024 no celular), caixa ortográfica ±34 m, perto 1, longe 160,
  bias −0,0005, normalBias 0,04; o sol fica a 80 m do herói e a sombra o acompanha. No Godot:
  `directional_shadow_max_distance 80`, e **`shadow_bias 0,03`, `shadow_normal_bias 0,3`** (com os padrões 0,1/2,0
  painéis finos atravessavam a sombra do beiral — validado no dojo).
- Hemisfério: #b8c8d8 / #7a7658, 1,2.

## 8. Luzes pontuais

Pool de 4 `PointLight` (2 no celular), alcance 14 m, decaimento 1,8, cor padrão #ffa860. A cada 0,4 s escolhe as
luzes de `cenario.json → luzes` mais próximas do herói (até 45 m). Intensidade three =
`min(8, intensidade·1,6)`, e se `tremula`: `× (0,8 + 0,2·sin(13t + x)·sin(5,3t + z))`. No Godot: `OmniLight3D`
com `omni_range 14`, `omni_attenuation` ≈ 1,8, energia ≈ intensidade_three/π (mesma regra do sol); sem sombra.
