# Desempenho no celular — antes e depois da 1ª rodada de cortes

**Testador e Desempenho · 19/12/2026**
Plano: `production/qa/plano-celular.md` (passos 1, 3, 5, 7, 8, 9 e 11, mais o painel de medição).

## Como foi medido

- **Ferramenta:** `lamina-godot/tools/qa/medir_trechos.tscn`. Ela leva o herói a cada trecho, mede
  12 quadros e depois congela a cena para a conta por categoria.
- **Ambiente:** xvfb + llvmpipe, 1280×720, modo celular (perfil `medio`), semente 1.
- **O que vale:** draw calls, primitivas e memória de vídeo valem. O tempo de quadro do llvmpipe
  **não** vale.
- **Ressalva:** entre o «antes» e o «depois», o Mapa também mudou os dados da `mata_sem_volta` (A2:
  zonas, Mortos da Mata, rota). O «depois» tem **mais** atores com vista (21–26 contra 11–21) e a
  largada sem a turba do B7. A comparação por categoria abaixo separa o que é corte de motor.
- **Arquivos brutos:**
  - `production/qa/metricas/desempenho-antes/`;
  - logs em `/tmp/claude-0/s/871126873025/scratchpad/desempenho/{antes,r1,r2}/`.

## Mata Sem Volta (modo prova, celular)

| Trecho | Draw calls p95 antes → depois | Primitivas p95 antes → depois | Vistas | Omni acesas |
|---|---|---|---|---|
| largada | 879 → **258** | 1,23 mi → **463 mil** | 17 → 21 | 4 → **1** |
| orla | 526 → **375** (264 congelado) | 792 mil → **762 mil** | 19 → 23 | 4 → 1 |
| matavelha | 622 → **217** | 812 mil → **519 mil** | 21 → 26 | 4 → 1 |
| passo | 310 → **147** | 837 mil → **595 mil** | 11 → 21 | 4 → 1 |
| pedra2 | 218 → **154** | 616 mil → **546 mil** | 4 → 6 | 4 → 1 |
| **Orçamento (piso)** | ≤ 200 | ≤ 400 mil | | ≤ 2 |

| Memória | Antes | Depois |
|---|---|---|
| Vídeo | 157 MB | **97 MB** (só texturas: r1) / **120 MB** (com os modelos novos do A2: r2) |
| ↳ texturas | 109 MB | **64–69 MB** |
| Estática | 260 MB | 240–264 MB |

**Por categoria** (draw calls, cena congelada; antes → depois):

| Categoria | largada | matavelha | O que mudou |
|---|---|---|---|
| Atores | 691 → **94** | 363 → **54** | sombra só do herói (`sombraAtoresMax 0` no médio) + mancha; vistas > 45 m escondidas |
| Sombra do sol (total) | 377 → **12** | 328 → **13** | idem, e o chão sem sombra |
| Chão (Terrain3D) | 64 → **31** | 58 → **37** | `cast_shadows 0`, `mesh_lods 6`, `mesh_size 32`; triângulos 209 mil → 50 mil |
| Cenário | 50 → 57 | 46 → 47 | sem mudança: o Mapa já estava no teto |
| HUD | 48 → 33 | 45 → 45 | (passo 12 não feito) |
| ObjetosMata | 16 → 32 | 17 → 12 | o A2 pôs mais peças; faixa de 70 m nas pequenas |

**Leitura:**
- **matavelha** fica no limite (217 / 200).
- **orla** passa (375) quando a câmera pega 23 vistas humanas. Cada humano ainda é 10–34 superfícies,
  e o que falta para o orçamento é o **atlas dos humanos (passo 4, Animador)**.
- **Primitivas:** 460–760 mil, ainda acima de 400 mil. O que falta aqui é o **LOD dos humanos (passo 4)** e
  os **impostores de árvore (passo 6)**.

## Floresta (modo jornada, celular)

| Trecho | Draw calls antes → depois | Primitivas antes → depois | Omni |
|---|---|---|---|
| início | 214 → **185** | 317 mil → 324 mil | 2 → 2 |
| cedros | 214 → **198** | 328 mil → 362 mil | 2 → 2 |

**Vídeo depois:** 186 MB, por causa dos buffers da Floresta (112 MB, 3.487 nós de cenário). A Floresta
não é a região da fatia.

## Capturas (mesmo ponto, mesma câmera)

- `production/qa/evidence/desempenho-<trecho>-antes.png` e `-depois.png` (largada, orla, matavelha,
  passo, pedra2).
- **Diferenças visíveis:**
  - inimigos sem sombra recortada (ficam com a mancha no chão);
  - a luz mudou entre as capturas por causa do A2 (céu/luz do Mapa), não dos cortes;
  - a mata continua densa: a vegetação não foi cortada.

## O que mudou (arquivos)

**Novos:**

| Arquivo | O que faz |
|---|---|
| `game/desempenho/perfil_qualidade.gd` | perfis baixo/médio/alto e escolha salva |
| `game/desempenho/orcamento_cena.gd` | orçamento de atores, sombra, mancha, ≤ N omni, faixa nas peças pequenas |
| `game/desempenho/painel_desempenho.gd` | painel, CSV e troca de perfil |
| `game/desempenho/aquecer_shaders.gd` | desenha 1 modelo de cada visual sob o cartão |
| `data/desempenho/qualidade.json` | valores dos perfis |
| `tools/qa/medir_trechos.gd` / `.tscn` | medição por trecho e por categoria |

**Editados:**

| Arquivo | Mudança |
|---|---|
| `game/jogo.gd` | perfil, orçamento, painel, aquecimento e tempos da sim/vistas em `stats` |
| `game/vista_ator.gd` | `anim_div`: animação a ½, ¼ ou pausada |
| `game/cenario_floresta.gd` | perfil no chão, na sombra, na neblina e na vegetação (o perfil só aperta, salvo o `alto`); nomes nas MultiMesh |
| `game/mundo/capim_perto.gd` | raio e densidade pelo perfil |
| `assets/cenario/vegetacao/veg_vento.gdshader` | folha a < 1,5 m da câmera some (overdraw/legibilidade) |
| `assets/cenario/texturas/*.png.import` (61) | VRAM ETC2/ASTC + mipmap; normal maps marcadas |
| `project.godot` | sombra 2048 e filtro 0 no `.mobile` |
| `export_presets.cfg` | `addons/zylann.voxel/*` fora do APK |

## APK de prévia

**Arquivo:** `lamina-godot/build/lamina-previa.apk`.

| | Antes (depuração) | Prévia |
|---|---|---|
| Tamanho | 113 MB | **121 MB** |
| Voxel Tools | dentro | **fora** (−8,6 MB) |
| Molde | depuração | **release** |

- **Por que cresceu:**
  - as texturas ETC2 não comprimem no zip: +~15 MB de APK para −45 MB de vídeo;
  - entraram os modelos dos Mortos e os sons novos.
- **Assinatura:** com a chave de depuração (é para instalar à mão, não para a loja).
