# Três Coroas • Prompts Meshy: heróis e trabalhadores (dezembro de 2026)

Objetivo: modelos novos e mais nítidos para os três heróis e os dois trabalhadores.
Gere uma ficha por vez no Meshy, com textura PBR. Envie de volta o **GLB** de cada
ficha. Os arquivos atuais ficam guardados: nada é sobrescrito até a troca ser aprovada.

## Antes de gerar: o que o jogo precisa

| Item | Pedido |
| --- | --- |
| Pose | **A-pose** (braços a ~45°), simétrica, pés paralelos, mãos abertas e dedos separados |
| Armas e escudo | **Fora do modelo.** O jogo coloca espada, arco e escudo como equipamento próprio |
| Malha | Um único corpo fechado, sem base, sem cenário. 30 a 45 mil triângulos se o Meshy permitir escolher |
| Textura | PBR com albedo, normal e metal/rugosidade, **2048 × 2048** |
| Altura | ~1,80 m (heróis) e ~1,70 m (trabalhadores) |
| Rig | Se a sua conta tiver o *auto-rig* humanoide, envie a versão com rig também. Sem rig também serve |
| Formato | GLB |

Como os modelos entram no jogo (feito por mim depois que você enviar):
1. Transfiro o modelo para o esqueleto do jogo (mesmos nomes de ossos), para manter
   **todas as animações** atuais.
2. Gero os três níveis de detalhe (LOD0/1/2) e as texturas em WebP.
3. Crio a máscara de cores do reino (pele, cabelo, roupa principal e secundária),
   para os soldados e trabalhadores continuarem tingidos pela cor de cada reino.
4. Comparo antes/depois em captura e só troco se ficar melhor.

Limitação honesta: a transferência para o esqueleto depende da pose e das proporções
do que o Meshy gerar. Se algum modelo deformar nas animações, aviso e peço uma nova geração.

---

## H1 • Aurel, campeão de Aurora (time azul)
public/characters/kael (substitui) • Escala ~1,82 m

MODELO
Create one realistic 3D game character. A young adult male knight champion, athletic heroic build, short wavy blond hair, short trimmed beard, determined face with clear readable features. Polished steel half-plate armor over a deep royal-blue gambeson: rounded pauldrons, articulated gauntlets, steel greaves over brown leather boots. A short sky-blue tabard on the chest with a small embroidered golden eight-point sun. Thin gold trim on armor edges. A light half-cape hanging from the left shoulder. No helmet, no weapon, no shield, empty open hands. Standing in symmetric A-pose, feet parallel. Isolated, complete on all sides. No plinth, scene, writing, toy proportions or visible polygon facets.

TEXTURA
Brushed steel with fine scratches and slight edge wear, matte royal-blue wool, gold-thread embroidery, oiled brown leather straps with stitched seams, natural skin with subtle pores, blond hair strands. Natural PBR response with albedo, normal and metallic-roughness. No painted highlights, baked light, outlines, text or watermark.

## H2 • Nadir, lâmina de Areia (time âmbar)
public/characters/branor (substitui) • Escala ~1,80 m

MODELO
Create one realistic 3D game character. An adult male desert warrior, lean agile build, warm brown skin, short black beard, sharp dark eyes, calm focused expression. Layered sand-colored linen robes belted at the waist with a wide amber sash, a light lamellar vest of bronze scales over the chest, wrapped forearm guards, loose trousers tucked into soft leather boots. A loose desert scarf around the neck that can cover the lower face, pulled down. Small bronze sun-disc clasp on the belt. No helmet, no weapon, no shield, empty open hands. Standing in symmetric A-pose, feet parallel. Isolated, complete on all sides. No plinth, scene, writing, toy proportions or visible polygon facets.

TEXTURA
Sun-bleached linen with visible weave and dust at the hem, amber dyed silk sash, patinated bronze scales with green-brown oxidation in the crevices, worn tan leather, natural skin with subtle pores. Natural PBR response with albedo, normal and metallic-roughness. No painted highlights, baked light, outlines, text or watermark.

## H3 • Elara, arqueira-espada do Falcão (time vermelho)
public/characters/cc_marinheira (substitui) • Escala ~1,74 m

MODELO
Create one realistic 3D game character. An adult female ranger-knight, slim athletic build, long dark-auburn hair tied in a high braid, clear readable face with confident expression. Fitted wine-red leather brigandine with small silver rivets over a dark charcoal tunic, silver shoulder guard only on the left shoulder, silver vambraces, a falcon feather motif engraved on the chest plate, fitted trousers and tall dark leather boots. Short hooded half-cape in wine red. A small silver circlet on the forehead. No helmet, no bow, no sword, no quiver, no shield, empty open hands. Standing in symmetric A-pose, feet parallel. Isolated, complete on all sides. No plinth, scene, writing, toy proportions or visible polygon facets.

TEXTURA
Deep wine-red leather with fine grain and creases, polished silver with soft scratches, charcoal wool tunic, dark brown boots with scuffed toes, natural skin with subtle pores, auburn hair strands. Natural PBR response with albedo, normal and metallic-roughness. No painted highlights, baked light, outlines, text or watermark.

## T1 • Trabalhador (masculino)
public/characters/worker_m_a (substitui) • Escala ~1,72 m

MODELO
Create one realistic 3D game character. An adult male medieval village laborer, sturdy build, short brown hair, light stubble, friendly tired face. Undyed off-white linen shirt with rolled sleeves, a solid single-color sleeveless wool tunic over it, wide leather belt with a small pouch, simple brown trousers, wrapped lower legs and plain leather shoes. Clothing areas cleanly separated so the tunic can be recolored. No hat, no tools, no backpack, empty open hands. Standing in symmetric A-pose, feet parallel. Isolated, complete on all sides. No plinth, scene, writing, toy proportions or visible polygon facets.

TEXTURA
The tunic is a flat mid-grey wool (it will be tinted in game), off-white coarse linen with visible weave, worn brown leather, dust on shoes and trouser hems, natural sun-tanned skin with subtle pores. Natural PBR response with albedo, normal and metallic-roughness. No painted highlights, baked light, outlines, text or watermark.

## T2 • Trabalhadora (feminina)
public/characters/worker_f_a (substitui) • Escala ~1,66 m

MODELO
Create one realistic 3D game character. An adult female medieval village worker, practical build, hair tied in a low bun under a simple linen kerchief, warm determined face. Long-sleeved off-white linen chemise, a solid single-color wool overdress ending at mid-calf, a brown work apron tied at the waist, leather belt with a small pouch, plain leather shoes. Clothing areas cleanly separated so the overdress can be recolored. No basket, no tools, empty open hands. Standing in symmetric A-pose, feet parallel. Isolated, complete on all sides. No plinth, scene, writing, toy proportions or visible polygon facets.

TEXTURA
The overdress is a flat mid-grey wool (it will be tinted in game), off-white linen with visible weave, stained brown canvas apron, worn leather, natural skin with subtle pores. Natural PBR response with albedo, normal and metallic-roughness. No painted highlights, baked light, outlines, text or watermark.

---

## Opcional • materiais das construções (retextura no Meshy)

Se quiser testar materiais mais ricos nas construções, use a função de **retexturizar**
do Meshy sobre os GLB atuais (`public/01_Aurora/aur_salao.glb` e equivalentes de Areia
e Falcão). Comece só pelo Salão Real de Aurora, para compararmos antes de fazer o resto.

TEXTURA • Aurora
Medieval royal hall. Pale limestone ashlar walls with varied block sizes and soft weathering streaks under the eaves, blue slate roof tiles with individual chipped edges and moss in the joints, dark oak beams with visible grain, gilded trim on finials only. Natural PBR response with albedo, normal and metallic-roughness. No painted highlights, baked light, text or watermark.

TEXTURA • Areia
Desert palace. Warm sandstone blocks with wind erosion and fine layered strata, plastered domes in sun-faded ochre with hairline cracks, patinated bronze fittings, cedar lintels. Natural PBR response with albedo, normal and metallic-roughness. No painted highlights, baked light, text or watermark.

TEXTURA • Falcão
Northern keep. Dark grey granite with lichen patches, wine-red painted timber with worn edges showing bare wood, dark wooden shingles, polished silver fittings. Natural PBR response with albedo, normal and metallic-roughness. No painted highlights, baked light, text or watermark.
