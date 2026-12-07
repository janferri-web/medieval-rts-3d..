# Frota da aldeia do jogador · O Rei Perdido

**Atenção:** substituir somente a frota que pertence ao jogador. Esses modelos de madeira com acabamento índigo não substituem os GLBs `pv_*` da Aldeia da Areia. Nenhum possui canhão integrado.

| Arquivo | Finalidade e formato |
| --- | --- |
| `rp_barco_batedor.glb` | Reconhecimento. Casco baixo e estreito, uma vela latina, remo lateral de cada lado, quatro sockets genéricos. Convés compacto; apoio visual para uma tripulação pequena. |
| `rp_barco_colonos.glb` | Transporte de trabalhadores e escolta. Casco largo, vela quadrada, cobertura de lona e oito sockets genéricos. |
| `rp_barco_arqueiros.glb` | Escolta; dois mastros com velas latinas, oito estações de arqueiros nas laterais do convés. Flechas são efeitos/projéteis do jogo, não fazem parte da embarcação. |
| `rp_barco_carga.glb` | Recolhimento e exportação de recursos. Casco largo e profundo, dois mastros com velas quadradas; convés central para carga e nível de popa com degraus. |
| `rp_frota_previa.png` | Referência visual de revisão, não entra no runtime. |
| `rp_frota_auditoria.json` | Nomes dos nós, textura e contagens após reimportação no Blender. `dimXYZ` é o envelope visual completo: inclui velas, mastros e remos, não é um collider. |

## Escala e nós

- Eixos do GLB: +Y para cima, +Z proa, origem na linha d'água. PORT usa +X na convenção desse lote e STARBOARD usa −X. Usar os nós pelo nome, sem supor que toda embarcação é igual.
- Em terra e na água, vincule unidades por transformação local do barco. Não use o AABB visual do GLB no pathfinding. Crie colisores distintos de convés, bordo e casco; reserve a passagem nos recortes das amuradas. Para desembarque junto à praia, valide profundidade e inclinação, conecte por rampa temporária. Sem ponto firme, recuse a ação e recompute uma opção.
- `GANGWAY_PORT_PIVOT` e `GANGWAY_STARBOARD_PIVOT`: passarela visual guardada para dentro do barco; defina o estado de jogo para abrir para fora (meia-volta local em torno de +Y a partir da pose de exportação, ajuste inclinação à doca depois). Os `EMBARK_*_SOCKET` correspondem ao lado de fora em uso; são filhos do pivô, e devem acompanhar a abertura. `DECK_ACCESS_*` permanece no lado de dentro. Confirme o world transform de ambos depois de ajustar e conecte só quando a passarela for segura.
- `NAV_DECK_01`–`07`: marcos longitudinais, não um navmesh; gere corredores locais laterais e evite mastro, cordas, lonas, bordos e acessórios. O cargueiro inclui `NAV_STERN_STAIR` e `NAV_STERN_UPPER`. O batedor tem bancos de apoio: reserve caminho curto ou faça embarque diretamente via slot.
- `UNIT_PORT_*` e `UNIT_STARBOARD_*` são posições indicativas. No arqueiros, `UNIT_ARCHER_*` ocupa os mesmos oito espaços: **não** some os dois grupos na capacidade. Rotação/linha de visão/alcance são do jogo. `LOOKOUT_SOCKET*` e `STEER_SOCKET` servem para ocupação visual.
- `CARGO_01`–`05` em colonos, arqueiros e carga: anexar caixas, fardos ou sacos conforme inventário. Não instanciar por cima de unidade ou corredor ativo; priorizar slots do barco de carga.
- `SAIL_01_PIVOT` e, quando presente, `SAIL_02_PIVOT`: velas separadas para orientação. `FLAG_CLOTH` (filho de `FLAG_PIVOT`) e `RUDDER_PIVOT`: tecido e leme separados. Batedor tem `OAR_01_PIVOT` e `OAR_02_PIVOT`.
- Os materiais/texturas estão embutidos. Os GLBs são estáticos, sem tripulação, partículas, canhões, navmesh, colisão, animações ou lógica de transporte. Validado por reimportação e renderização no Blender, não no jogo.
