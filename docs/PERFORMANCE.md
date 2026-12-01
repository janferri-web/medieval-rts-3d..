# Desempenho e testes — Etapa 4

> **Importante:** todos os números abaixo foram medidos em **navegador emulado** (Chromium headless com
> renderização por software SwiftShader, 1280×720, perfil **Média**), dentro do contêiner de desenvolvimento.
> O FPS mostrado nas capturas (~28–30) é limitado pela emulação por CPU e **não representa** um aparelho real.
> **Nenhum teste foi feito ainda em dispositivo Android real** — draw calls e triângulos são os indicadores
> confiáveis aqui; FPS, aquecimento e memória precisam ser validados no celular.

## Carregamento e memória (emulado)

| Métrica | Etapa 3 | Etapa 4 |
|---|---|---|
| Tempo até o jogo pronto | ~11 s | ~12,5–16 s |
| Heap JS após a demonstração agrícola | ~167 MB | ~212 MB |
| Geração do mundo (Node, 1024×577 m) | ~1,1 s | ~2,0–2,3 s |

O terreno em chunks constrói só o LOD grosso na carga; os LODs finos são construídos progressivamente (2 por frame) conforme a câmera.

## Draw calls e triângulos por região (perfil Média)

| Vista | Perto | Médio | Longe |
|---|---|---|---|
| Aldeia ampliada | 124 / 387k | 160 / 382k | 161 / 282k |
| Caminho na floresta | 130 / 691k | 138 / 975k | 112 / 657k |
| Transição de biomas | 120 / 551k | 146 / 744k | 118 / 804k |
| Pastizal (puna) | 56 / 546k | 60 / 597k | 40 / 428k |
| Cordilheira | 58 / 889k | 59 / 915k | 62 / 886k |
| Bofedal | 51 / 248k | 61 / 414k | 47 / 473k |
| Lagoa e riacho | 66 / 533k | 79 / 707k | 105 / 635k |
| Campo de batata | 78 / 737k | 79 / 651k | 54 / 551k |
| Campo de quinoa | 77 / 668k | 78 / 625k | 62 / 551k |
| Campo de cevada | 103 / 584k | 165 / 764k | 132 / 684k |
| Campo de fava | 166 / 765k | 197 / 852k | 129 / 722k |
| Agricultores trabalhando | 62 / 568k | 69 / 670k | 46 / 495k |
| Rebanho de ovelhas | 57 / 507k | 57 / 574k | 47 / 514k |

Os picos (fava/cevada, aldeia ao longe) ocorrem quando a floresta aprovada da etapa 1 entra no quadro junto
com campos e personagens. A região andina fica bem abaixo da meta de 150.

## Batalha naval (etapa 3, após os refinamentos)

| Vista | Antes | Depois |
|---|---|---|
| Perto | 220 | 171 |
| Médio | 267 | 201 |
| Longe | 381 | 236 |

Meta de < 150 **não atingida** durante a batalha: o restante vem de navios (~63 chamadas), soldados (~55),
floresta aprovada (~74) e passes de sombra. Feito: peças fixas dos navios fundidas, esteiras num único buffer,
bote com bancos fundidos, sombras dos navios desligadas além de 170 m, LOD dos equipamentos dos personagens.

## Simulações da invasão com sementes diferentes

8 execuções (`Math.random` semeado, mesmo cenário):

| Semente | Duração (s) | Resultado | Castelo | Tiros navais (acertos) |
|---|---|---|---|---|
| 1 | 352 | Reino vence | 63% | 186 (94) |
| 2 | 277 | Reino vence | 65% | 192 (90) |
| 3 | 695 | Invasores vencem | 0% | 180 (90) |
| 4 | 362 | Invasores vencem | 0% | 159 (74) |
| 5 | 237 | Reino vence | 56% | 150 (79) |
| 6 | 352 | Invasores vencem | 0% | 143 (84) |
| 7 | 705 | Invasores vencem | 0% | 141 (82) |
| 8 | 292 | Reino vence | 55% | 194 (98) |

Equilíbrio 4 × 4. A precisão dos canhões caiu de ~100% para ~50% (dispersão gaussiana, balanço do navio,
erro vertical; tiros altos acertam o cordame em vez do casco).

## Limitações conhecidas

- Draw calls em batalha acima de 150 (ver acima).
- Validação real em Android pendente (FPS, temperatura, memória de GPU, gestos do painel agrícola).

## Ajustes visuais da região andina (lago, páramo verde, lavouras retangulares)

Mesmas condições (navegador emulado, SwiftShader, perfil Média). Comparativos antes/depois em `docs/screenshots/etapa4b/`.

| Vista | Perto | Médio | Longe |
|---|---|---|---|
| Pastizal (páramo verde) | 42 / 680k | 47 / 704k | 35 / 451k |
| Lago andino | 37 / 273k | 44 / 461k | 47 / 576k |
| Lavouras (4 culturas) | 47–65 | 58–94 | 40–101 |
| Aldeia (ao longe) | — | — | 141 (antes 151) |

Otimizações: as 3 variedades de ichu numa única malha por forma/LOD (variante escolhida no sombreador),
sombras só no LOD0 para pedras e troncos, remoção da malha de águas rasas (riachos/bofedais),
cobertura das lavouras à distância desenhada pelo próprio terreno (sem instâncias extras).


## Etapa 5 — reino em funcionamento

Navegador emulado (SwiftShader, 1280×720, perfil Média). **Sem teste em Android real.**

| Vista | Draw calls | Triângulos |
|---|---|---|
| Início (Porto + cargueiro) | 143 | 567k |
| Vila com 9 edifícios, 12 moradores e 7 soldados (3 a cavalo) — perto | 202 | 546k |
| idem — médio | 201 | 516k |
| idem — longe | 245 | 475k |

Otimizações: materiais dos edifícios agrupados por textura (tom por vértice), ~6 malhas por edifício
(antes ~12: 271–349 chamadas na mesma cena); sombras dos edifícios respeitam o corte da obra;
miniaturas dos menus renderizadas uma vez e guardadas em cache.
Limitação: com muitos edifícios e tropas a meta de 150 chamadas é ultrapassada; próximo passo seria
instanciar edifícios repetidos (casas) e reduzir as sombras distantes.
