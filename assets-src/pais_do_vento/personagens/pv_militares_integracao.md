# País do Vento — integração de militares

Modelos e acessórios separados. Use metros e o padrão glTF de eixo vertical +Y. Os três personagens estão voltados para +Z, com a origem no chão e malhas estáticas em A-pose. Os objetos de roupa e armadura normais estão separados quando isso ajuda a atribuir pesos. Não há esqueletos, pesos, animações, LODs ou colisores. A densidade de triângulos, por si só, não comprova desempenho em Android.

- **Lanceiro**: elmo aberto, sobreveste com o brasão oficial, pernas livres. Afixe `pv_lanca.glb` por `SOCKET_GRIP` à mão compatível do seu rig e, se for o caso, use o escudo do lote 1 como objeto separado na outra mão.
- **Arqueiro**: capuz de tecido, faixa marfim, distintivo da facção e cinto azul-petróleo. Afixe o arco via `SOCKET_GRIP`; `SOCKET_NOCK` é a referência da posição inicial no meio da corda. A corda é um objeto separado. `SOCKET_STRING_TOP` e `SOCKET_STRING_BOTTOM` marcam as duas extremidades. Afixe a aljava via `SOCKET_BACK`; `SOCKET_DRAW` é referência de saque. As setas da aljava são decorativas; não use suas malhas como projétil nem trate a malha como inventário.
- **Cavaleiro**: modelo do cavaleiro desmontado, sem cavalo. Reaproveite a montaria existente, ajuste a postura sentada à sela e confirme folga do casaco, posição de pés e conexão das mãos com as rédeas depois de rigar. Não há compatibilidade já testada com a montaria.

As prévias são renderizações dos GLBs exportados, não imagens conceituais. Os modelos foram adaptados de bases humanas do próprio projeto, com nova roupa, atributos visuais e texturas para a facção.
