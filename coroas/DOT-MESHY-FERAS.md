# Três Coroas · encomenda de criaturas para o Dot

Antes de gastar créditos, confira as pastas existentes e as gerações concluídas no Meshy para evitar duplicatas. Não compre créditos nem altere o plano.

Dot, gere no Meshy três modelos 3D originais para o jogo mobile Três Coroas, um por tarefa. A ordem de prioridade é javali, urso e golem. O lobo é opcional, pois já temos um lobo articulado. Preserve o Varkor atual. Não substitua os arquivos existentes. Guarde cada versão em uma pasta própria em Império Medieval/04_Criaturas_e_reliquias/Meshy, com o nome da criatura. Envie o link de cada pasta.

## Direção visual comum

Fantasia medieval com anatomia convincente e materiais naturais. A câmera de jogo olha de cima em diagonal. Teste a leitura de cada silhueta a 70 pixels de largura, no gramado e no chão de terra. Dê atenção ao dorso, à nuca, aos ombros e à forma da cabeça. Cada criatura deve ser reconhecível pela silhueta, mesmo sem textura. Evite proporções infantis, formas cúbicas, pedestais, cenário, letras, partículas, sombras pintadas e iluminação gravada na textura.

Acrescente este bloco ao final de CADA descrição abaixo no Meshy.

Single full-body game character, semi-realistic medieval fantasy, believable anatomy, strong readable silhouette from a high three-quarter mobile strategy game camera. Detailed back and shoulders. Neutral symmetrical rigging stance, balanced weight, all feet planted at the same height. Clear space between limbs, jaw and chest. Complete geometry from all sides. Clean deformation loops at joints. Organic surfaces and natural PBR textures. No base, scenery, text, rider, equipment, smoke or attack effects. No voxel shapes, toy proportions, faceted primitive limbs or stray geometry.

## 1 · Javali de ferro · boar

A powerful adult wild boar with a steep muscular shoulder hump, wedge-shaped head, long dark snout, heavy neck and narrower hindquarters. Two thick ivory lower tusks curve outward then upward, clearly visible from above and clear of the cheeks. Small alert ears, amber eyes, cloven hooves, short free tail. Dark umber bristles with a charcoal ridge of coarse iron-grey hair running from the crown over the shoulders and tapering toward the rump. Subtle dried mud on the flanks. The iron impression comes from bristle color and strength. Natural animal skin, no metal plates. Neutral four-legged stance. Keep the neck free to lower the head and thrust upward with the tusks.

A testa precisa baixar antes da arrancada. As presas acompanham o maxilar. O herói tem 0,75 s para sair da trajetória. Na curta distância, o javali também morde.

## 2 · Urso ancestral · bear

An enormous mature brown bear, unmistakably a real bear. Massive shoulder hump with a high broad back, deep ribcage, wide powerful forearms, large plantigrade paws, five short curved dark claws per paw, small round ears, heavy broad muzzle and black nose. Espresso-brown fur with honey-bronze highlights across the shoulders and a pale crescent on the upper chest. A narrow healed scar crosses the left shoulder. Fur flows in broad natural clumps, with fine detail in the normal map. Calm and dangerous. Neutral quadruped stance. Keep both forelegs away from the ribcage so either paw can lift, reach forward and sweep across the body. Short tail, no clothing or ornaments.

O urso apoia o peso atrás, ergue uma pata e varre a frente. A garra atinge vários alvos no instante 0,75 s. A pata e o antebraço precisam se destacar do peito.

## 3 · Golem de âmbar · golem

An ancient living guardian formed from weathered dark basalt and rough granite. Broad hunched torso, small recessed head with two narrow amber eyes, massive rounded shoulders, extra-long heavy forearms and closed stone fists, short thick legs and wide grounded feet. Naturally eroded asymmetric boulders interlock like human muscle groups. Moss and lichen grow on the upper back. A honey-colored amber core sits deep in the sternum. Three uneven amber crystal outcrops rise from the upper back, visible from above, clear of the shoulders. Subtle amber seams, no painted glow halo. Neutral relaxed A-pose, arms angled slightly away from the body. Clear articulated shoulders, elbows, wrists, hips and knees. Arms must lift overhead and slam down together. No cubic blocks, floating rocks, robot parts, armor or loose debris.

Os punhos sobem juntos e atingem o chão no instante 1,0 s. Deixe os ombros livres para que os braços não atravessem os cristais. O jogo gera a poeira e o impacto.

## 4 · Lobo cinzento · wolf · somente se quisermos substituir o atual

A lean adult grey timber wolf with long athletic legs, deep narrow chest, tucked waist, straight back, long tapered muzzle, triangular upright ears and natural amber eyes. Silver-grey coat with a dark charcoal saddle along the spine, lighter cheek ruff and cream throat. Bushy tail carried low, clear of the hind legs. Four paws individually planted, natural digitigrade anatomy, closed relaxed jaw with a visible mouth seam. Keep the neck flexible for a forward lunge. Wild, alert, fast. No dog collar, exaggerated fangs, spikes or supernatural glow.

A mandíbula deve poder abrir e fechar. O impacto da mordida acontece em 0,50 s a partir do início do aviso.

## Entrega e conferência

- Exporte cada criatura separadamente em GLB glTF 2.0 com texturas embutidas, Y para cima, frente +Z, origem no chão entre os pés e escala uniforme. Guarde também o arquivo de maior resolução para futuros ajustes.
- Para Android, procure ficar entre 8 e 15 mil triângulos por animal e até 20 mil no golem. Prefira um material PBR por criatura, texturas de 1024 px na versão leve, oclusão, rugosidade e metalicidade combinadas quando possível. Use um canal emissivo sutil apenas no âmbar. Use volume e textura para os pelos.
- Envie uma imagem lateral e outra de cima em diagonal de cada modelo. Confira a contagem de patas, presas, garras e orelhas e se há partes fundidas ou soltas. Verifique que o modelo abre com as texturas em um visualizador glTF.
- Sempre entregue uma versão em pose neutra. Se a ferramenta aceitar a anatomia, entregue também o modelo com esqueleto e pesos de deformação. Nunca force um esqueleto humano em um quadrúpede. Se o rig não for suportado, sinalize a pendência e preserve a malha neutra para adaptação.
- Se houver suporte a animações, inclua repouso com respiração, caminhada, corrida, reação curta ao dano, ataque específico e queda. Caminhada e corrida em ciclo, sem deslocamento da raiz. Prepare ataques sem deslocamento no mundo, com o contato no instante indicado. O jogo controla o avanço e o dano.
- Para quem integrar no código, o javali e o urso atuais usam body, neck, head, jaw, tail, quatro cadeias fL, fR, hL, hR com sufixos K e P para segunda articulação e extremidade. No golem, fL e fR são os braços, hL e hR são as pernas. O lobo tem rig próprio. É preciso conferir pose de repouso, eixos, escala e pesos e adaptar o rig antes de trocar o GLB no jogo. Mudar só o nome dos arquivos não garante compatibilidade.
