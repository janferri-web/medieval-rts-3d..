# Kit das bases de expedição | Rei Perdido

GLBs da **aldeia do jogador**, não são construções do País do Vento. Pedra de campo,
madeira e estandarte verde-azulado com a árvore do reino. Escala de 1 unidade = 1 m;
coordenadas glTF com +Y para cima, +Z para a frente e origem no piso. Todos os
GLBs têm malhas reais, mapas de materiais incorporados e pontos de encaixe.
Nenhum implementa animação, colisão, navegação, captura, construção ou produção
por si só. As imagens foram renderizadas dos GLBs reimportados, não são conceitos
gerados separadamente.

## Como integrar

- Calcule as colisões simplificadas por elemento: piso, paredes, pilares, coberturas,
  cochos, degraus e portões. Não use uma caixa única no armazém, estábulo, quartel,
  base militar, forte ou oficina, para não fechar entradas e pátios. Evite física por
  triângulo dos acabamentos. Corte as aberturas no NavMesh e teste unidades do maior porte.
- **Armazém:** o portão dá acesso a um vão livre aproximado de 4,5 m e a um pátio
  interno coberto; o fundo é fechado, não é uma passagem de mão única. Vincule
  a estrada ao ponto de chegada no exterior e reserve área de manobra fora do
  prédio. Alinhe a carroça pela frente na saída ou use o ponto interno como
  estacionamento em marcha a ré. Use os pontos laterais para animação de carga;
  fila de depósitos de trabalhadores é separada da vaga. Não deixar a carroça
  atravessar estoque, pilares ou fundo. Definir raio de virada a partir do veículo
  real, não da caixa externa do armazém.
- **Estábulo:** três baias visíveis e acessíveis a partir da fachada. Use pontos
  pareados de entrada e de espera; os cochos e divisórias bloqueiam passagem real.
- **Forte:** sem folhas de portão operáveis neste arquivo. As paliçadas e pilares
  são obstáculos; piso interno é acessível. A escada da torre esquerda tem abertura
  física no parapeito; usar volume de rampa/ligação de navegação para subir sem
  tropeçar nos degraus. A torre direita é cenário nesta versão.
- **Oficina de cerco:** visual de edifício e bancadas, sem arma ou mecanismo
  funcional. Usar modo de produção fictício de jogo somente na campanha.
- **Plantação:** folhagem, sulcos e base separados. Folhas não colidem por si;
  permitir variantes de cultivo, pousio e cultivo em crescimento no motor.
- Posições dos sockets abaixo são locais em metros na ordem X, Y, Z. Os pontos de
  chegada/saída da carroça coincidem por design; diferem pela orientação dos pivôs.
- As caixas, bancos e tonéis são roupa de cena, não inventário físico. Vincule
  os recursos interativos à simulação e aos sockets principais.

## Arquivos

### `rp_armazem.glb` | Armazém

Armazém de pátio coberto; vão de 4,5 m e fundo fechado. Entrada e saída pela fachada, não atravessar o fundo. Manobrar nas áreas externas. Área nominal: 9,7 × 8,8 m; pátio livre adicional ao sul (frente +Z). Caixa real (X × Y × Z): 9.95 × 5.58 × 10.15 m. 17,990 triângulos após reimportar; 14 mapas inclusos.

- `SOCKET_CARGA_CARROCA_DIR`: (2.12, 0.00, 2.48)
- `SOCKET_CARGA_CARROCA_ESQ`: (-2.12, 0.00, 2.48)
- `SOCKET_CARROCA_CHEGADA`: (0.00, 0.00, 7.35)
- `SOCKET_CARROCA_ESTACIONAR`: (0.00, 0.00, 2.55)
- `SOCKET_CARROCA_SAIDA`: (0.00, 0.00, 7.35)
- `SOCKET_DEPOSITO_INTERACAO`: (-3.36, 0.00, 2.33)
- `SOCKET_ENTRADA`: (0.00, 0.00, 4.30)
- `SOCKET_ENTRADA_INTERNA`: (0.00, 0.00, 3.50)
- `SOCKET_ENTREGA_RECURSO`: (3.50, 0.00, 2.37)

### `rp_quartel.glb` | Quartel

Quartel de madeira e taipa; alpendre habitável, entrada aberta, perfil largo e baixo. Sem armas embutidas. Área nominal: 8,2 × 7,0 m, mais espaço de reunião na frente. Caixa real (X × Y × Z): 8.21 × 4.61 × 8.55 m. 13,150 triângulos após reimportar; 14 mapas inclusos.

- `SOCKET_ENTRADA`: (0.00, 0.00, 3.96)
- `SOCKET_ENTRADA_INTERNA`: (0.00, 0.00, 2.06)
- `SOCKET_ESTANDARTE`: (3.30, 2.50, 3.10)
- `SOCKET_REUNIAO_TROPA`: (0.00, 0.00, 5.85)
- `SOCKET_SAIDA_TROPA`: (0.00, 0.00, 4.35)

### `rp_estabulo.glb` | Estábulo

Estábulo aberto de três baias com divisórias reais, cochos e vãos transitáveis; não é um modelo de cavalo. Área nominal: 10,5 × 7,4 m. Cada baia ~3,1 m de largura útil. Caixa real (X × Y × Z): 10.70 × 4.72 × 7.44 m. 10,894 triângulos após reimportar; 13 mapas inclusos.

- `SOCKET_BAIA_01`: (-3.33, 0.00, -1.27)
- `SOCKET_BAIA_02`: (0.00, 0.00, -1.27)
- `SOCKET_BAIA_03`: (3.33, 0.00, -1.27)
- `SOCKET_ENTRADA_BAIA_01`: (-3.33, 0.00, 2.75)
- `SOCKET_ENTRADA_BAIA_02`: (0.00, 0.00, 2.75)
- `SOCKET_ENTRADA_BAIA_03`: (3.33, 0.00, 2.75)
- `SOCKET_SAIDA_MONTARIA`: (0.00, 0.00, 4.75)

### `rp_base_militar.glb` | Posto de comando

Base militar de campanha: posto de comando, dois mastros e pátio acessível; sem quartel/estábulo fundidos. Área nominal: 9,2 × 8,0 m, mais área de reunião frontal. Caixa real (X × Y × Z): 9.20 × 4.89 × 8.78 m. 12,900 triângulos após reimportar; 17 mapas inclusos.

- `SOCKET_BANDEIRA`: (4.04, 4.45, 2.90)
- `SOCKET_COMANDO`: (0.83, 0.00, -0.16)
- `SOCKET_ENTRADA`: (0.00, 0.00, 3.55)
- `SOCKET_ENTRADA_INTERNA`: (0.00, 0.00, 0.75)
- `SOCKET_REUNIAO`: (0.00, 0.00, 5.00)

### `rp_forte.glb` | Forte de fronteira

Forte de fronteira de paliçada, base de pedra, dois postos elevados e entrada permanentemente aberta nesta versão. O posto esquerdo tem escada e vão físico; usar rampa de colisão para subida suave. Posto direito é visual. Área nominal: 16,9 × 14,4 m; entrada frontal com ~3,7 m úteis. Caixa real (X × Y × Z): 16.91 × 5.06 × 15.10 m. 26,416 triângulos após reimportar; 16 mapas inclusos.

- `SOCKET_BANDEIRA`: (2.20, 3.72, 6.49)
- `SOCKET_ENTRADA`: (0.00, 0.00, 7.00)
- `SOCKET_ENTRADA_INTERNA`: (0.00, 0.00, 5.70)
- `SOCKET_ESCADA_BASE`: (-6.40, 0.00, 0.28)
- `SOCKET_ESCADA_TOPO`: (-6.40, 3.21, -3.64)
- `SOCKET_REUNIAO`: (0.00, 0.00, 2.10)

### `rp_oficina_cerco.glb` | Oficina de cerco

Oficina de cerco: fachada e abrigo de trabalho. Sem arma, mecanismo, munição ou receita embutida; desbloqueio e produção são abstratos e pertencem ao jogo. Área nominal: 10 × 8,9 m. Caixa real (X × Y × Z): 10.01 × 5.71 × 10.18 m. 15,520 triângulos após reimportar; 18 mapas inclusos.

- `SOCKET_ENTRADA`: (0.00, 0.00, 4.55)
- `SOCKET_ENTRADA_INTERNA`: (0.00, 0.00, 1.44)
- `SOCKET_ESTOQUE`: (2.65, 0.00, 3.81)
- `SOCKET_PRODUCAO_INTERACAO`: (-2.56, 0.00, 3.79)
- `SOCKET_SAIDA_UNIDADE`: (0.00, 0.00, 4.95)

### `rp_plantacao.glb` | Parcela de cultivo

Parcela de cultivo modular; solo e folhagem separados, seis linhas. Adaptar espécie e estados de crescimento no runtime. Área nominal: 5,85 × 7,07 m; tile sem cerca alta. Caixa real (X × Y × Z): 6.00 × 0.47 × 7.14 m. 3,852 triângulos após reimportar; 5 mapas inclusos.

- `SOCKET_CENTRO`: (0.00, 0.00, -0.00)
- `SOCKET_ENTRADA`: (0.00, 0.00, 3.78)
- `SOCKET_TRABALHO_01`: (-1.27, 0.00, 1.40)
- `SOCKET_TRABALHO_02`: (1.32, 0.00, -0.00)
- `SOCKET_TRABALHO_03`: (-0.50, 0.00, -1.45)
