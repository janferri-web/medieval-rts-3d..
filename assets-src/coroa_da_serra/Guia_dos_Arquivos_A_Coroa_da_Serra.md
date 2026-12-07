# A Coroa da Serra · arquivos para Claude Code

Abra `Prompt_Claude_A_Coroa_da_Serra.txt` para a história e a lógica. Este guia mapeia os assets reais do lote. Os nomes `rp_*` são novos; os arquivos `pv_*` da Aldeia da Areia permanecem intactos. São GLBs estáticos com texturas embutidas. Não vêm com colisões, navmesh, animações ou lógica de jogo. Personagens exigem rig, pesos e animações; o cavalo/animal da carroça deve vir do projeto existente. Modelos, artes e testes locais não provam a integração no jogo.

| Arquivo | Usar para |
|---|---|
| rp_barco_batedor.glb | Reconhecimento fluvial, barco leve com quatro posições de unidade. |
| rp_barco_colonos.glb | Transporte inicial de trabalhadores e escoltas, oito posições. |
| rp_barco_arqueiros.glb | Escolta do jogador: oito posições de convés, podendo limitar quantos atiram ao mesmo tempo por balanceamento. |
| rp_barco_carga.glb | Comércio e exportação: use cinco encaixes físicos de carga; se o jogo usa 6 lotes contábeis, represente-os nos cinco encaixes, sem inventar um sexto socket. |
| rp_armazem.glb | Receber produção a pé e transferi-la à carroça na zona coberta. Entra e sai pela frente; manobra do lado de fora. |
| rp_quartel.glb | Recrutamento de tropas no assentamento avançado. |
| rp_estabulo.glb | Montaria em terra; reaproveitar os cavalos existentes, com baias que permitam o acesso. |
| rp_base_militar.glb | Comando, ponto de reunião e presença territorial. |
| rp_forte.glb | Fortificação de postos, paredes e entrada utilizável com colisão correta. |
| rp_oficina_cerco.glb | Oficina terrestre da tecnologia fictícia de cerco; trave até o encontro com Branor e termine a pesquisa antes de disponibilizar a unidade. |
| rp_plantacao.glb | Módulo visual de cultivo da expansão; não substitui fertilidade nem crescimento do jogo. |
| rp_rei_branor.glb | Rei dado como morto, sem coroa. Colocar no refúgio e associar ao retrato `rp_m00_retrato_branor.png`. |
| rp_leal_vardano_a.glb / rp_leal_vardano_b.glb | Duas aparências dos soldados que protegeram Branor; reaproveitar equipamento e animações compatíveis. |
| rp_acampamento_branor.glb | Refúgio secreto pequeno. Coloque na serra, com trilha navegável e área separada para a base aliada. |
| rp_horta_refugio.glb | Pequenas hortas do refúgio. Posicione em patamares do terreno; não confunda com a plantação da expansão. |
| rp_carroca_carga.glb | Carroça que liga armazém e porto. Alinhar condutor, montaria, pivôs de rodas e carga; retirar props no retorno vazio. |
| rp_carga_caixotes.glb / rp_carga_sacos.glb | Cargas removíveis. Podem ocupar partes complementares da carroça e servir de visual para transferência. |
| rp_carga_minerio.glb | Visual alternativo de carga mineral. Ao usar no barco, ajustar a escala ao espaço e à amurada. |
| rp_no_argila.glb | Depósito visual de argila para a margem e terras baixas. |
| rp_no_ferro.glb | Afloramento visual de ferro para encostas disputadas. |
| rp_no_ouro.glb | Afloramento de ouro, menor oferta e próximo de um posto valioso. |
| rp_no_enxofre.glb | Afloramento de enxofre usado como recurso fictício da árvore de cerco. Não marcá-lo no mapa nem permitir coleta antes da aliança. |

## Telas de missão

| Arquivo | Tela |
|---|---|
| rp_m00_retrato_branor.png | Carta inicial, retrato no diálogo e diário. |
| rp_m01_a_outra_margem.png | Travessia e primeiros guardas na praia. |
| rp_m02_bandeiras_fronteira.png | Conquista de postos e primeiras bases. |
| rp_m03_o_rei_perdido.png | Descoberta do refúgio e encontro. |
| rp_m04_a_estrada_enxofre.png | Logística da serra: estrada, carroça e porto. |
| rp_m05_a_oficina_cerco.png | Oficina pronta e reunião da aliança. |
| rp_m06_a_queda_ravian.png | Vista da capital no início do assalto; reutilizável no epílogo com texto de vitória. |

As ilustrações de missão são arte conceitual de interface, não prints do jogo, coordenadas do mapa ou referência exata de uniformes. Para os emblemas durante a partida, siga a facção e seus assets originais. Pranchas `*_previa.png` mostram modelos para inspeção e não são carregadas no jogo.

## Pontos de integração

- `rp_manifesto.json`: tamanho exato em bytes, SHA-256, triângulos, texturas, animações/rigs e nomes de nós relevantes dos GLBs. Use o hash quando houver dúvida se o arquivo baixado é o mesmo.
- Guia de frota: origem na linha d'água, +Y alto e +Z proa; use `GANGWAY_*_PIVOT`, `EMBARK_*_SOCKET`, `DECK_ACCESS_*`, `NAV_DECK_*`, `UNIT_*`. Consulte as posições reais e não conte os slots de arqueiros como capacidade somada aos genéricos.
- Guia de bases: o armazém tem acesso dianteiro, parada da carroça e áreas de carregamento; não faça condução atravessando a parede do fundo.
- Guia de logística: `SOCKET_HITCH`, `SOCKET_DRIVER_SEAT`, `SOCKET_CARGO_FULL` e quatro `PIVOT_WHEEL_*`; o raio visual de roda é de 0,536 m, verificador de animação do veículo, não de navegação.
- Recursos: `RESOURCE_ROOT` e `WORK_01`–`WORK_03` marcam terreno local. Validar ocupação e altura no mapa. O visual não define saldo, regeneração ou direito de exploração.
- Não há GLB de canhão funcional neste lote. A Oficina de Cerco é um prédio completo; a unidade de cerco fica como elemento fictício do jogo e pode reutilizar visual existente como peça terrestre. Não reutilize um navio com canhão nem exponha a frota antiga de novo.
- Entrega esperada do Claude: implementação na branch atual, teste de passagem no porto e nas estruturas, fluxo econômico completo e relatório de arquivos de fato importados; não APK.
