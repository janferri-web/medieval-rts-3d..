# Plano do celular — Lâmina, fatia jogável da Missão 1

**Testador e Desempenho · 19/12/2026 · item A1 de `production/direcao/plano-fatia-jogavel.md`**

> **Resumo em 5 linhas**
> 1. O que pesa **não é a floresta**: são os **personagens** e a **sombra do sol**. Na largada, os atores
>    custam **691 de 874** chamadas de desenho (79 %), e a sombra do sol custa **377**.
> 2. Cada guerreiro humano é desenhado em **17 a 37 pedaços** (superfícies) e tem **18 a 48 mil
>    triângulos**. Uma luta com 12 deles já passa sozinha do orçamento inteiro.
> 3. A largada tem **16 inimigos a menos de 15 m** do herói (bug B7): o pior quadro do jogo é também um
>    bug de jogo.
> 4. A floresta já está em blocos (MultiMesh). Ela custa só **46–58 chamadas**, mas pesa em
>    **triângulos** (134–456 mil), junto com o chão (150–210 mil).
> 5. Risco escondido: a **CPU**. A simulação custa **~7 ms por passo** com 127 atores, mesmo com os
>    distantes parados. Num celular intermediário isso pode virar 20–40 ms por quadro.

---

## 1. Diagnóstico (medido)

### 1.1 Como foi medido

- **Ferramenta nova:** `lamina-godot/tools/qa/medir_trechos.gd`. Ela leva o herói a cada trecho e mede
  20 quadros. Depois **congela a cena** e esconde um ramo por vez (cenário, chão, capim, atores,
  objetos da prova, HUD...) e também a sombra do sol. O custo de cada categoria é a queda exata de
  chamadas e triângulos. Também gera um ranking por peça.
- **Ambiente:** xvfb + llvmpipe, 1280×720, modo celular (`celular = true`), região `mata_sem_volta`,
  semente 1.
- **O que vale e o que não vale:** chamadas de desenho, triângulos e memória **valem** para o celular.
  O tempo de quadro **não vale**: o llvmpipe é renderização por software. Onde aparece «ms no
  celular», é **estimativa** (marcada com ≈).
- **Trechos da fatia:**

  | Trecho | Ponto (x, z) | Zona |
  |---|---|---|
  | `largada` | 0, −178 | orla de bambu |
  | `orla` | 2, −158 | orla de bambu, nó a1 |
  | `matavelha` | −8, −131 | mata velha, arena c1 |
  | `passo` | 44, −116 | mata velha, passagem estreita x2 |
  | `pedra2` | 78, −102 | mata velha, Pedra de Descanso e4/pd2 |

- **Arquivos brutos:** `production/qa/metricas/desempenho-antes/` (logs JSON e capturas).

### 1.2 Total por trecho (modo celular, hoje)

| Trecho | Draw calls p95 | Primitivas p95 | Vistas de ator | Omni acesas |
|---|---|---|---|---|
| largada | **879** | **1,23 mi** | 17 | 4 |
| orla | **526** | **0,79 mi** | 19 | 4 |
| matavelha | **622** | **0,81 mi** | 21 | 4 |
| passo | 310 | **0,84 mi** | 11 | 4 |
| pedra2 | 218 | **0,62 mi** | 4 | 4 |
| **Orçamento (piso)** | **≤ 200** | **≤ 400 mil** | ≤ 12 | ≤ 2 |

Nenhum trecho passa no orçamento. Mesmo no mais vazio (pedra2, 4 atores), os triângulos ficam 1,5× acima.

### 1.3 Por categoria (draw calls / triângulos, cena congelada)

| Categoria | largada | orla | matavelha | passo | pedra2 |
|---|---|---|---|---|---|
| **Atores** (personagens + sombra deles) | **691** / 853 mil | **366** / 426 mil | **363** / 405 mil | 132 / 224 mil | 37 / 177 mil |
| **Sombra do sol** (tudo que projeta sombra)¹ | **377** / 523 mil | **377** / 443 mil | **328** / 320 mil | 49 / 315 mil | 53 / 211 mil |
| Chão (Terrain3D) | 64 / 209 mil | 48 / 162 mil | 58 / 177 mil | 59 / 151 mil | 56 / 157 mil |
| Cenário (árvores, arbustos, pedras, construções) | 50 / 143 mil | 49 / 206 mil | 46 / 134 mil | 58 / **456 mil** | 58 / 274 mil |
| HUD + botões de toque | 48 / 1 mil | 46 / 1 mil | 45 / 1 mil | 45 / 1 mil | 37 / 1 mil |
| Objetos da prova (`ObjetosMata`: pedras, corda, chamas) | 16 | 15 | 17 | 12 | 26 |
| Capim perto | 3 / 4 mil | 3 | 3 | 3 | 3 / 5 mil |
| Efeitos, marcas, folhas, céu | ≈ 0–2 | ≈ 0–2 | ≈ 0–2 | ≈ 0–2 | ≈ 0–2 |

¹ A sombra **não soma** às linhas de cima: ela já está dentro de cada uma. A linha diz quanto cai se a
sombra do sol for desligada. Na largada, quase toda a sombra é dos atores: 17 vistas × ~19 superfícies.

**Leitura:**
- Na luta, **atores + sombra = 70–80 %** do quadro.
- Longe da luta, sobram **chão, cenário e HUD**, ≈ 150–160 chamadas. Isso cabe no orçamento, mas não
  sobra espaço para a luta.
- A floresta já é barata em chamadas. O custo dela está nos **triângulos** dos troncos (cedro com
  3,2 mil triângulos, `veg_barkSugi`).

### 1.4 Os 10 maiores culpados (por peça)

Ranking da ferramenta: chamadas de desenho, contando a passada de sombra. Largada e mata velha somadas.

| # | Peça | Draw calls | Por quê |
|---|---|---|---|
| 1 | `shinobi.glb` (4–5 na cena) | 152 | 17 superfícies × (cor + sombra) |
| 2 | `samurai.glb` | 150 | **34 superfícies** cada |
| 3 | `arqueiro.glb` | 121 | 25 superfícies |
| 4 | `ronin.glb` | 112 | 25 superfícies |
| 5 | `lanceiro.glb` | 55 | 2 superfícies, mas 33 mil triângulos |
| 6 | `lanceiroBandido.glb` | 40 | 15 superfícies |
| 7 | `sohei.glb` | 40 | 16 superfícies |
| 8 | `heroi.glb` | 36 | 27 superfícies, 49 mil triângulos, 19 materiais |
| 9 | `brutamontes.glb` | 24 | 10 superfícies |
| 10 | `Cenario/veg_foliage` + `veg_barkSugi` | 15 + 12 | copa e tronco dos cedros, 4 a 6 blocos de 64 m à vista |

**Auditoria dos GLB humanos** (22 modelos):

| Medida | Valor | Meta |
|---|---|---|
| Superfícies | 1–37 (mediana ~15) | ≤ 3 |
| Triângulos | 17–49 mil | — |
| Materiais | até 19 | — |
| Ossos | 58 | — |
| Clipes | 43–166 | — |

As criaturas estão bem: 1 superfície e 378–1.918 triângulos.

### 1.5 Luzes e sombras

| O quê | Hoje | Meta |
|---|---|---|
| Omni acesas | **4** em todos os trechos (2 das lanternas + chamas das pedras/torre) | ≤ 2 (DES-04) |
| Sol | 1 cascata ortogonal até 32 m | 1 cascata |

- **Sol.** A cascata já é única e curta. O problema é **o que projeta sombra**: todo pedaço de todo
  ator, o chão (`cast_shadows = 1` no Terrain3D) e as árvores perto.
- **Luz do herói.** A luz de preenchimento do herói (camada 2, 3 m) só afeta o herói. É barata e fica.

### 1.6 Céu, neblina e pós

- **Céu:** shader de céu com radiância de 32 px em `PROCESS_MODE_QUALITY`. Não aparece no draw call.
  Custo de GPU ≈ 1 passada de tela cheia.
- **Neblina:** por profundidade, sem custo extra relevante.
- **Pós:** não há glow, SSAO nem SSR (o Compatibility não tem).
- **Ajuste possível:** fixar o céu em uma hora (decisão da fatia) e baixar `radiance_size`. Ganho
  pequeno.

### 1.7 Texturas e memória de vídeo

| Medida | Valor | Orçamento |
|---|---|---|
| Vídeo total | **157 MB** | ≤ 150 MB |
| ↳ texturas | 109 MB | — |
| ↳ buffers | 48 MB | — |

Hoje está **estourado por pouco**. Com mais modelos na cena (Mortos da Mata, criaturas), passa.

- **61 texturas do cenário** (`assets/cenario/texturas`) e as 6 do chão estão **sem compressão e sem
  mipmap**:
  - em RGBA8 dão ≈ 53 MB;
  - comprimidas (ETC2/ASTC) e com mipmap, ficariam em ≈ 13–18 MB;
  - os 2 atlas de 2048² (`veg_atlas_cor`, `veg_foliage_cor`) sozinhos dão 32 MB.
- **Texturas dos personagens:** já comprimidas, mas são 53 arquivos.
- **Chão:** o Terrain3D refaz as texturas em RGBA8 512² com mipmap, ≈ 7 MB.

### 1.8 RAM

- **Estática:** 260 MB (Godot, `MEMORY_STATIC`).
- **Processo no PC:** 1,5 GB. Isso inclui o llvmpipe e o driver, então não vale para o celular.
- **Estimativa no celular:** ≈ 450–600 MB. Cabe em 4 GB.
- **Atenção:** a região carrega o JSON de cenário (1 MB) e a missão (3.600 linhas) inteiros. Não é
  problema hoje.

### 1.9 CPU

| Medida (desktop carregado) | Valor |
|---|---|
| **Simulação**, 127 atores | **7,1 ms/passo** (p95 13,4, máx 39) |
| ↳ só com os atores a < 60 m (110) | 4,3 ms |
| ↳ só o herói | 0,2 ms |
| Robô da jornada | < 0,2 ms (p95) |
| Física (Jolt) | ≈ 0,3 ms |

- **Atores distantes custam:** ~0,05 ms por ator por passo, mesmo parados longe.
- **No celular:** a sim roda a 60 passos/s, então a 30 q/s são **2 passos por quadro**:
  - desktop: ≈ 14 ms;
  - celular intermediário (núcleo ~3× mais lento): **≈ 40 ms por quadro só de simulação**. Isso
    **impede 30 q/s**.
- **Script da cena** (vistas + AnimationTree de cada ator + HUD): no xvfb, 31–50 ms por quadro *com
  6 passos de sim*, porque o xvfb roda a 10 q/s. É grosseiro, mas confirma: **CPU é o 2º gargalo**.

### 1.10 APK e carga

**APK de depuração:** 113 MB (164 MB descomprimido).

| Peça | Tamanho |
|---|---|
| `libgodot_android.so` (molde de **depuração**) | 66,7 MB |
| `libvoxel.android.editor.arm64.so` (**Voxel Tools, não usado por nenhum script**) | 8,6 MB |
| `libterrain.android.debug` | 3,3 MB |
| Dados das 3 regiões | 9,8 MB (`mata_sem_volta` 4,1 + `floresta` 3,4 + `floresta-node` 2,3) |
| GLB de personagens importados | 1,1–2,1 MB cada (22 humanos) |

**Carga** (do `_ready` à cena pronta, no PC): 1,2–1,5 s. No celular intermediário ≈ 5–10 s (estimativa,
contando a abertura do motor). Fica dentro dos 15 s.

---

## 2. Perfis de aparelho

| | **Piso** (perfil `baixo`/`medio`) | **Aparelho do usuário** (perfil `alto`) |
|---|---|---|
| Classe | Adreno 610 / Mali-G57, 4 GB (Snapdragon 662/680, Dimensity 700) | Xiaomi 17 Ultra (Snapdragon 8 Elite Gen 5) |
| Q/s | **30 estáveis** (p95 ≤ 36 ms) | **60** (com opção de 30 contra aquecimento) |
| Draw calls p95 | **≤ 200** | ≤ 600 |
| Primitivas p95 | **≤ 400 mil** | ≤ 1,5 mi |
| Memória de vídeo | **≤ 150 MB** | ≤ 400 MB |
| RAM | ≤ 1 GB | ≤ 2 GB |
| APK | ≤ 150 MB | igual |
| Carga | ≤ 15 s | ≤ 8 s |
| Resolução 3D | 0,7–0,85 da tela | 1,0 |

- **O piso é o orçamento duro da fatia.** O perfil `alto` só entra **por cima** de um jogo que já passa
  no piso.
- **Aquecimento:** uma missão de 20–30 min num topo de linha esquenta. O painel grava a temperatura
  (se o Android deixar ler) e o q/s a cada 30 s, para vermos a queda. O `alto` terá a opção «limitar
  a 30 q/s».

---

## 3. Plano de adaptação (ordem: ganho ÷ esforço)

Ganhos estimados para o **pior trecho (largada, 879 draw calls / 1,23 mi)**.

| # | O que muda | Ganho esperado | Custo visual | Risco | Dono |
|---|---|---|---|---|---|
| **1** | **Sombra só do herói e de quem está a < 10–14 m** (`OrcamentoCena`). Mancha de sombra barata (1 MultiMesh de discos) sob os outros | **−300 a −550 dc**, −300 mil tri | Inimigos longe sem sombra recortada (fica a mancha) | Baixo | Testador |
| **2** | **Largada justa (B7):** os 10 rivais e 6 candidatos com `largada` 45–90 s nascem no portão S, a 4 m do herói, e lutam com ele parado. Quem ainda não largou não deve duelar (ou deve esperar fora da vista) | **−300 a −400 dc** na largada e **−2 a −4 ms de CPU** | Nenhum (é correção) | Baixo | Sim (`sim/jornada/cerebros_prova.gd`) + Mapa (`m1_prova.json`) |
| **3** | **Atores com orçamento:**<br>• ≤ 8 vistas animando a toda taxa, o resto a ½ ou ¼;<br>• vista escondida > 40–45 m;<br>• no máximo 12 acordadas (a regra `criaturasAtivasMax` já está no JSON) | −50 a −150 dc; CPU −30 a −50 % no script de vistas | Animação a 15/7 q/s ao longe (pouco visível) | Baixo | Testador |
| **4** | **Humanos com ≤ 3 superfícies:** atlas único de cor/ORM/normal por modelo, armas à parte. **LOD de corpo:** ≤ 12 mil triângulos a > 12 m, ≤ 4 mil a > 25 m | 12 atores: de ~230 para ~36 dc (sem sombra). Triângulos −60 % | Nenhum perto, se o atlas for bem feito | Médio (exportador) | **Animador** (`coroas/src/lamina/exportar/personagens.js`) |
| **5** | **Chão (Terrain3D) no celular:**<br>• `cast_shadows = 0`;<br>• `mesh_lods` 7 → 5;<br>• `mesh_size` 48 → 32 | −20 a −30 dc, −80 a −120 mil tri | Sem sombra própria de morro (quase não se vê sob as copas) | Baixo | Testador |
| **6** | **Árvores:**<br>• troca para o LOD a 26–32 m (hoje 35);<br>• **impostores** (cartão com a imagem da árvore) a > 60 m, num MultiMesh por bloco;<br>• sombra só das árvores a < 20 m | −150 a −300 mil tri, −10 a −20 dc | Árvore longe vira cartão (a névoa esconde) | Médio | Testador (motor) + Mapa (dados) |
| **7** | **Luzes:**<br>• ≤ 2 omni no celular (hoje 4), cortadas por distância sem mexer no `visible` de quem cria;<br>• chamas das pedras sem luz própria no `baixo` | −1 passada de luz por objeto perto | Menos brilho em volta das pedras apagadas | Baixo | Testador |
| **8** | **`ObjetosMata`:**<br>• faixa de visibilidade de 60–70 m nas peças pequenas;<br>• corda, fita e anéis das 6 pedras num MultiMesh | −10 a −20 dc | Nenhum | Baixo | Testador |
| **9** | **Texturas:**<br>• 61 do cenário em ETC2/ASTC com mipmap;<br>• limite de 1024² no celular para os atlas de 2048² | **−35 a −40 MB de vídeo**, −8 MB de APK | Nenhum visível na tela do celular | Baixo (reimportar tudo) | Testador |
| **10** | **CPU da simulação:** ator a > 70 m dorme (não roda IA nem física); acorda a 40 m (`regras.desempenho` já define `acordaA 40 / dormeA 70`) | **−50 a −70 % da sim** (7 → ~2–3 ms/passo) | Nenhum | Médio (comportamento da sim) | **Sim** (sessão principal) |
| **11** | **Perfil de qualidade** baixo/médio/alto (`data/desempenho/qualidade.json`):<br>• limite de 30 q/s;<br>• escala 3D de 0,7/0,85/1,0;<br>• opção no menu de pausa | Garante o piso; o `alto` libera o 17 Ultra | Escala 0,85 fica um pouco mais macia | Baixo | Testador |
| **12** | **HUD:** juntar barras e botões em menos nós de desenho (hoje 37–48 chamadas) | −20 a −30 dc | Nenhum | Baixo | Testador |
| **13** | **Exportação** (pede o OK do usuário antes de apagar qualquer coisa):<br>• tirar o Voxel Tools do APK;<br>• tirar `floresta-node` e os GLB fora da fatia;<br>• molde **release** | APK **113 → ≈ 75–85 MB** | Nenhum | Baixo | Testador (OK do usuário) |

**Soma esperada na largada (piso):**

| Medida | Hoje | Passos 1–3 + 5 + 7 + 8 (motor) | + passo 4 (Animador) | + passo 6 |
|---|---|---|---|---|
| Draw calls | 879 | ≈ 250–300 | **≈ 150–190** | — |
| Primitivas | 1,23 mi | ≈ 600 mil | ≈ 350 mil | **≈ 300 mil** |

**Ordem de execução:**
1. 1 + 3 + 5 + 7 + 8 + 11 (motor, sem tocar em dado de ninguém);
2. 9 (reimportação);
3. pedir 2 e 10 à Sim e 4 ao Animador, com a especificação abaixo;
4. 6 (impostores);
5. 13 (com OK).

**Captura de antes e depois:** cada passo visível entra com captura **no mesmo ponto e na mesma câmera**
em `production/qa/evidence/desempenho-<trecho>-antes.png` / `-depois.png`.

### 3.1 Especificação para o Animador (passo 4, ANI-06)

- **Superfícies:** cada humano com **≤ 3 superfícies**:
  - corpo + roupa + armadura num **atlas único** (albedo, ORM, normal; 1024² no celular);
  - arma à parte (`slot_main`);
  - chapéu/elmo à parte só se precisar de transparência.
- **Materiais com cor chapada:** os `mat_cor_*` viram pixels no atlas (hoje cada cor é um material e
  uma chamada).
- **Malhas de sombra:** `meshes/create_shadow_meshes` pode ficar.
- **LOD de corpo:**
  - LOD1 ≤ 12 mil triângulos (> 12 m);
  - LOD2 ≤ 4 mil (> 25 m);
  - o `generate_lods` do Godot já ajuda, mas não junta superfícies.
- **Mortos da Mata** (`morto*.glb`): já nascer com 1–2 superfícies.

### 3.2 Pedido para a Simulação (passos 2 e 10)

- **B7:**
  - em `cerebros_prova.gd`, quem tem `C.largada > 0` não entra em duelo (`_duelar`) nem acorda pelo
    herói;
  - **ou** os corredores com `largada` nascem atrás do portão, fora do alcance.
  - **Prova:** com o herói parado no início por 45 s (semente 1), hoje há 16 inimigos a < 15 m e o herói
    morre aos 15 s, 33 s, ... (laço de morte na Pedra 1). A regra é ≤ 2.
- **Sono dos atores:** aplicar `regras.desempenho` (`acordaA 40`, `dormeA 70`, `criaturasAtivasMax 12`) a
  **todos** os atores (rivais, candidatos, criaturas, Mortos): quem dorme não roda IA nem física. Meta:
  ≤ 2,5 ms/passo no desktop com 127 atores no mundo.

---

## 4. Como vamos medir no celular

1. **APK da fatia** com o **painel de medição** (`game/desempenho/painel_desempenho.gd`):
   - **5 toques seguidos** no canto de cima à direita abrem e fecham o painel (no PC: F3);
   - mostra q/s, ms médio e p95, draw calls, primitivas, vídeo, RAM estática, nós, perfil e
     temperatura (se o Android liberar).
2. **Registro automático:** a cada 30 s, uma linha em `user://desempenho.csv`. No Android, o arquivo
   fica em `Android/data/<pacote>/files/desempenho.csv`. O usuário manda o arquivo, e nós lemos
   q/s, p95 e temperatura ao longo da missão.
3. **Roteiro no aparelho**, no perfil `alto` e depois no `medio`:
   - largada (2 min);
   - luta na mata velha (3 min);
   - jogar até a Pedra 2;
   - **missão inteira** (20–30 min) para ver o aquecimento.
4. **No PC, a cada entrega:**
   - `xvfb-run ... res://tools/qa/medir_trechos.tscn -- modo=prova celular=1 trechos=...` nos 5 trechos
     acima;
   - os números de antes e depois ficam em `production/qa/desempenho-celular.md`.
5. **Aprovado no piso** quando, nos 5 trechos, no modo celular:
   - draw calls p95 ≤ 200;
   - primitivas p95 ≤ 400 mil;
   - vídeo ≤ 150 MB.

   No 17 Ultra, `alto` a 60 q/s com p95 ≤ 20 ms na luta.

## 5. Riscos que ficam

- **Sem aparelho de piso** para medir: o piso é validado por contagem no PC. O usuário só tem o 17
  Ultra. Recomendo um teste num aparelho barato emprestado antes da loja.
- **CPU da simulação** (passo 10) não depende de mim. Sem ele, o piso não chega a 30 q/s **mesmo com
  o desenho no orçamento**.
- **Atlas dos humanos** (passo 4) é o maior trabalho de arte. Sem ele, a luta de 12 atores fica em
  ≈ 250–300 chamadas no piso.
