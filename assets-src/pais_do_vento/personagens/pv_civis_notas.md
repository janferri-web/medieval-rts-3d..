# País do Vento | Lote 03 | Civis

GLB 2.0 estático em metros; +Y cima, +Z frente, origem no solo para os corpos. Texturas internas; não copiar os arquivos fonte de textura. Cada corpo em A-pose, com roupas adicionais em nós separados quando pertinente. Nenhum esqueleto, peso ou animação. Os GLBs foram reimportados para renderizar as pranchas. Ainda não medidos no Android.

| Arquivo | L × P × A (m) | Triângulos | Materiais | Texturas internas | Preparo |
|---|---:|---:|---:|---:|---|
| pv_trabalhador.glb | 0,95 × 0,36 × 1,74 | 11.470 | 4 | 6 | Avental, alças, touca e faixa; mãos vazias. |
| pv_mercadora.glb | 0,85 × 0,40 × 1,64 | 11.078 | 3 | 5 | Lenço e estola azul-petróleo; saia e avental de mercado; sem carga. |
| pv_civil.glb | 0,94 × 0,35 × 1,70 | 11.448 | 3 | 5 | Viajante com faixa de linho, túnica terracota e lenço lateral. |
| pv_picareta.glb | 0,51 × 0,07 × 0,98 | 772 | 4 | 2 | Ferramenta separada. SOCKET_EMPUNHADURA = (0,004, 0,157, 0) no GLB. |

Os mapas dos corpos usam 1K e tecidos novos usam 256 px. Os corpos são adaptações das bases da campanha do projeto, com retopologia por simplificação, repintura dos atlas, alterações de rosto, novos acessórios e vestimentas. Aplique pesos aos acessórios conforme suas regiões de contato; use a geometria estática como referência para ajustar o rig comum no Claude. A picareta deve ser anexada pelo encaixe de empunhadura, sem selar a mão do trabalhador ao modelo; mineração, transporte, ferramentas e trajes trocáveis são tarefas da integração.
