# Reaproveitamento do jogo da aldeia

Fonte: branch `claude/medieval-3d-strategy-map-6356fs` deste repositório (o jogo da aldeia,
Reinos Rivais / Coroa da Serra / Coroa Cativa / País do Vento). As cópias ficam em
`assets-src/aldeia/` — fora de `public/`, então nada entra no APK até ser adaptado e usado.

Origem e licença (conforme `docs/ASSETS.md` da aldeia): personagens e construções gerados pelo
usuário no Meshy (licença do plano Meshy do usuário); retratos de Aldren, Valerius e Tharok são
imagens fornecidas pelo usuário; catapulta procedural (código próprio).

Regra: nada entra como veio. Cada peça é adaptada ao visual do Três Coroas — cores e brasões de
Aurora (azul `#243896` e ouro, sol), Areia (laranja `#b04e1a` e creme, losangos) e Falcão
(carmim `#8b1439` e prata, asas) de `src/heraldry.js`, a mesma luz e os mesmos materiais, e às
regras de jogo daqui (tick determinista, simulação separada da vista).

| Pasta | Recurso | Uso no Três Coroas | Versão | Adaptação |
|---|---|---|---|---|
| `retratos/` | Aldren, Valerius, Tharok (pintados) | Retratos dos reis nos avisos | 1.18 | Aldren → Aurora; Valerius → Falcão (verde do manto e da bandeira levado ao carmim); Tharok → Areia (tons de areia e laranja); moldura do reino com o brasão (sem coroa por cima, a pedido) |
| `reis/` | `rp_rei_branor.glb` | Referência; o rosto é o de Branor/Nadir, então não serve de rei (o rei precisa ser outro rosto) | — | — |
| `personagens/` | `cc_almirante` (carmim, brasão de falcão) | Nobre de Falcão (tela de recompensas, Valdória) | 1.20/2.0 | Tintura do reino |
| `personagens/` | `cc_infantaria`, `leal_a`, `leal_b`, `barb_guerreiro` | Guardas do acampamento, soldados de Valdória e variedade das tropas | 1.19/2.0 | Mesmo formato dos nossos (`.gltf.json` + albedo/normal/orm) e mesmo esqueleto; tintura de roupa pela cor do reino |
| `acampamento/` | tenda de comando, paliçada, estandarte, provisões, abrigo, fogueira (`rp_acampamento_branor`), base militar, torre de vigia | Acampamentos militares | 1.19 | Lona e estandarte com o pano e o brasão do reino; montagem por etapas (os soldados constroem) |
| `cerco/` | `Catapult.ts` (mangonela procedural com braço animado e tripulação) | Colunas de cerco da grande guerra (IA) | 2.0 | Portada para JS; madeira e ferro com os materiais das nossas torres, almofada e estandarte nas cores do reino |
| `cerco/` | oficina de cerco, forte, quartel, estábulo, armazém, carroça e cargas | Acampamento principal e logística da guerra | 2.0 | Acabamento por reino |
| `valdoria/` | palácio central, portão principal (com LOD), muralhas (reta, canto, escada), casa-torre (com LOD), estábulo, oficina, cais, torre de vigia, rampa, abrigo | Cidade do Império de Valdória | 2.0 | Paleta imperial própria (Valdória não é nenhum dos três reinos) e variação para não repetir |
| `ilustracoes/` | ilustrações das missões (oficina de cerco, bandeiras na fronteira, queda de Ravian…) | Cartões da campanha e do mapa-múndi | 1.20 | Recorte, gradação de cor e moldura do jogo |

Com isso, dos modelos que eu pediria no Meshy, deixam de faltar: retratos dos reis, catapulta,
tendas/paliçadas/estandartes, muralhas, portões e palácio. Ainda podem faltar uma catedral e um
mercado para Valdória (avaliar na 2.0).

## Usado na 1.19

- `public/07_Acampamento/`: tenda, abrigo, toldo, paliçada, provisões, estandarte e vigia
  copiados da aldeia; a fogueira com bancos foi extraída de `rp_acampamento_branor`
  (`tools/acampamento-glb.mjs`). Lona, bandeira e metal tingidos por reino em `src/campModel.js`.
