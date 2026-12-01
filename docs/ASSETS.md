# Origem dos assets

Todos os assets visuais desta etapa são **gerados proceduralmente** pelo próprio projeto — nenhum arquivo de terceiros.

| Asset | Origem |
|---|---|
| `public/textures/terrain_*` (grama, solo de floresta, granito, areia/cascalho, lama) | `scripts/textures/terrain.ts` |
| `public/textures/foliage_atlas.webp` (espruces, bétula, álamo, gramíneas, epilóbio, flores, samambaia, arbustos, juncos, galhos secos, tremoço, corniso) | `scripts/textures/foliage.ts` |
| `public/textures/bark_*` (casca de espruce e de bétula) | `scripts/textures/misc.ts` |
| `public/textures/water_normal.webp`, `noise.png` | `scripts/textures/misc.ts` |
| Geometria de árvores, plantas, rochas e troncos | `src/vegetation/*` (gerada em tempo de execução) |

## Assets de terceiros

| Asset | Origem | Licença |
|---|---|---|
| Malha base humana hm08, esqueleto padrão, pesos de skinning e targets de forma (gênero, etnia, musculatura, peso, altura, proporções) | MakeHuman — https://github.com/makehumancommunity/makehuman (`makehuman/data`) | **CC0** (liberado em set/2020; ver LICENSE.md do repositório) |

Sobre essa base, o projeto gera (`scripts/characters/`): roupas, texturas de pele/rosto/cabelo/tecidos, olhos, coque/lenço, saias, rig de jogo, LODs e todas as animações. Nenhum asset de Age of Empires foi utilizado.

Gerados pelo projeto na etapa 2: `public/characters/*` (personagens), `public/textures/castle_*` (cantaria, ardósia, tábuas, reboco), equipamentos e depósitos (geometria e texturas procedurais em tempo de execução).

Gerados pelo projeto na etapa 3 (tudo procedural, em tempo de execução): navios (`src/naval/ShipBuilder.ts` — cascos lofted com tábuas, castelos, mastros, cordame, velas de lona com emblemas pintados em canvas, canhões, âncoras, lemes, botes), bandeiras das facções, efeitos de fumaça/fogo/poeira/água (`src/fx/SpriteFX.ts`, `src/fx/WaterDecals.ts`) e **sons sintetizados** via WebAudio (`src/fx/Sfx.ts`: canhão, impacto na madeira, pedra, água, flecha, choque de armas). Nenhuma amostra de áudio externa. O arqueiro (`public/characters/archer.*`) segue o mesmo pipeline MakeHuman CC0.

Caso no futuro sejam usadas bibliotecas externas (ex.: Poly Haven, ambientCG — CC0), registrar aqui nome, URL e licença.
