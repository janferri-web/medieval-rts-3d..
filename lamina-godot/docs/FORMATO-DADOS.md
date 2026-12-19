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

`cenario.json` — peças e instâncias:

```jsonc
{
  "pecas": { "<nome>": "res://assets/cenario/<arquivo>.glb", ... },
  "instancias": { "<nome>": [[x, y, z, yaw, escala], ...] },  // vegetação e repetidos (MultiMesh)
  "unicas": [ { "peca": "<nome>", "x":.., "y":.., "z":.., "yaw":.., "escala":.. } ]  // construções
}
```
