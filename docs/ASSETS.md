# Origem dos assets

Todos os assets visuais desta etapa são **gerados proceduralmente** pelo próprio projeto — nenhum arquivo de terceiros.

| Asset | Origem |
|---|---|
| `public/textures/terrain_*` (grama, solo de floresta, granito, areia/cascalho, lama) | `scripts/textures/terrain.ts` |
| `public/textures/foliage_atlas.webp` (espruces, bétula, álamo, gramíneas, epilóbio, flores, samambaia, arbustos, juncos, galhos secos, tremoço, corniso) | `scripts/textures/foliage.ts` |
| `public/textures/bark_*` (casca de espruce e de bétula) | `scripts/textures/misc.ts` |
| `public/textures/water_normal.webp`, `noise.png` | `scripts/textures/misc.ts` |
| Geometria de árvores, plantas, rochas e troncos | `src/vegetation/*` (gerada em tempo de execução) |

Caso no futuro sejam usadas bibliotecas externas (ex.: Poly Haven, ambientCG — CC0), registrar aqui nome, URL e licença.
