# Rei Perdido | Carroça e cargas (GLB)

Módulos 3D com materiais e mapas embutidos. Escala em metros, +Y para cima e +Z na direção da tração.

- **rp_carroca_carga.glb**: carroça de quatro rodas, de carvalho, ferro e couro, vazia por padrão. A origem fica ao chão, no centro do chassi. Rode as quatro rodas pelos nós `PIVOT_WHEEL_FRONT_L`, `PIVOT_WHEEL_FRONT_R`, `PIVOT_WHEEL_REAR_L` e `PIVOT_WHEEL_REAR_R`. Eixo de rotação local X; raio nominal 0,536 m; ajuste o sinal conforme a convenção do jogo. Não rotacione o chassi para animar as rodas. A malha inclui eixos estáticos e não tem junta de direção, rig, cavalo, animação ou colisão. Use curvas largas e oriente o corpo no sentido da estrada.
- **rp_carga_caixotes.glb**: três caixotes fechados, já empilhados, ocupam a metade dianteira da carroceria em relação ao centro.
- **rp_carga_sacos.glb**: quatro sacos de juta, na metade traseira em relação ao centro. Na carroça, o grupo de sacos pode coexistir com o grupo de caixotes.
- **rp_carga_minerio.glb**: três caixas abertas com minério; use no lugar das outras cargas ou solto como pilha no armazém.
- **rp_logistica_previa.png**: render das malhas exportadas. Carroça vazia e carregada lado a lado.
- **rp_logistica_manifesto.json**: tamanho em bytes, triângulos, limites medidos e posições glTF dos nós, todos a partir de reimportação dos GLBs no Blender.

Encaixes:
- `SOCKET_HITCH` (0, 0.78, +2.957): atrelagem visual ao cavalo/boi que já existe no projeto; mantenha a guia e distância em curvas por lógica do veículo.
- `SOCKET_DRIVER_SEAT` (0, 1.45, +1.16): encaixe da bacia de um trabalhador sentado, usando uma pose adequada do rig do jogo. `SOCKET_BOARD_DRIVER` marca aproximação a pé do lado esquerdo.
- `SOCKET_LOAD_LEFT`, `SOCKET_LOAD_RIGHT` e `SOCKET_LOAD_REAR`: pontos de parada do trabalhador no chão para transferir carga; use um ponto alcançável conforme o lado livre da doca.
- `SOCKET_CARGO_FULL` (0, 0.891, 0): anexe aqui qualquer grupo de carga fornecido, sem deslocamento adicional. `SOCKET_CARGO_FRONT` e `SOCKET_CARGO_REAR` servem para outras caixas individuais com origem central.
- O mapa deve reservar clearance lateral razoável (carroça aproximadamente 2,3 m de largura) e faixa mais larga junto ao armazém e porto. Ajuste raio de curva para acomodar a lança e o animal.

Estados recomendados: aguarda motorista → aproxima vaga de carregamento → carrega prop conforme o estoque realmente debitado → viaja carregada → espera vaga no porto → entrega ao estoque do cais e oculta os props → volta vazia. Sem retroceder ou pivotar no centro da própria carroça, teletransporte de trabalhadores ou mercadoria duplicada. Colisão do chassi e das rodas, pontos de parada, motorista sentado, rotação das rodas, movimento do animal e animações de embarque/manuseio ficam para o jogo. Teste bloqueio da estrada e troca dos estoques sob interrupção.

O chassi tem 13.152 triângulos em cinco meshes (um chassi e quatro rodas), 7 materiais, 30 primitivas glTF e 10 mapas de 256 px embutidos. Em Godot/Three/engine equivalente, para giro sem derrapar use rotação acumulada de cada roda proporcional à distância do seu eixo no caminho, isto é, `Δângulo = distância percorrida / 0,536`, em radianos. Para representar carga de maneira determinística, instancie somente o grupo correspondente ao manifesto do veículo. Use o mesmo estado persistente para a carga visível e para o saldo comercial.
