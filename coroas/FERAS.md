# Três Coroas 1.15.1 · caça e Companhia Negra

Abra **Menu → Criaturas** durante a partida. Toque em uma espécie disponível para mandar o herói à toca ativa mais próxima. A distância é em linha reta. Os símbolos no minimapa marcam os locais de encontro. A posição da criatura em movimento só aparece dentro da visão. Varkor continua seguindo seu próprio ciclo de avisos e troca de caldeira.

| Espécie | Locais | PV | Alerta / limite | Ataque base | XP / ouro pessoal |
|---|---|---:|---:|---|---:|
| Lobo cinzento | 3 tocas, uma por reino | 105 | 10 / 16 m | Mordida de 12 | 25 / 18 |
| Javali de ferro | Basalto, Poente e Crista | 165 | 14 / 21 m | Mordida de 18 ou investida de 27 | 35 / 32 |
| Urso ancestral | Covil do Centro | 280 | 18 / 25 m | Garra frontal de 34 | 65 / 60 |
| Golem de âmbar | Vale Fértil, Mina Velha e Veio de Ferro | 320 | 20 / 26 m | Impacto de 44 num raio de 5,4 m | 85 / 80 |
| Varkor | Caldeira anunciada | 840 | 23 m | Mordida de 17 e fogo de 38 ou 52 | 95 / 105 |

O alerta parte do centro da toca, mesmo durante a patrulha. Na borda o lobo observa por 1,25 s e o javali por 0,5 s. Sair interrompe a contagem de cada invasor. A 6 m do lobo ou a 9 m do javali, medidos a partir da toca, a perseguição começa sem aviso. O urso e o golem reagem assim que avistam alguém no raio de alerta.

A criatura patrulha, detecta alvos expostos e persegue dentro do território. Quem disparou contra ela pode atrair uma reação além do raio normal de alerta. Depois de seis segundos longe da luta, ela recupera vida perto da toca. A recuperação completa zera a contribuição daquele combate. Proteção, esquiva, equipamento e Miragem podem mudar o dano recebido.

Saia da linha quando o javali baixar a cabeça. Flanqueie o urso quando levantar a pata. Afaste-se do golem quando os punhos subirem. Evite agrupar a escolta nesses dois últimos encontros.

Cada herói vivo a menos de 28 m da criatura na hora da morte recebe a recompensa se seu reino tiver causado dano. O golpe final sozinho não retira a recompensa dos demais participantes. As tocas comuns repõem a criatura após 90 segundos. A morte de um golem libera a zona para captura por seis segundos de ocupação sem disputa. A posse dura cinco minutos e rende recursos ao reino. Além do prêmio pessoal de Varkor, os reinos dividem 150 de ouro. O dano causado define a distribuição de 80% e o último golpe rende 20%. O Coração ainda precisa ser conquistado.

Saves anteriores com lobos nas tocas intermediárias, centrais e ricas conservam a proporção de vida restante e os prazos de retorno.

## Modelos do Meshy

O jogo inclui os arquivos de javali, urso e golem da pasta 04_Criaturas_e_reliquias do proprietário, com cópias preparadas para Android. O lobo e Varkor continuam com seus modelos anteriores.

| Arquivo original | Cópia em public/feras | Triângulos | Articulações |
|---|---|---:|---:|
| javali_ferro.glb | boar.glb | 15.769 | 17 |
| urso_ancestral.glb | bear.glb | 20.850 | 17 |
| golem_ambar.glb | golem.glb | 10.524 | 15 |

Os arquivos do Meshy têm esqueletos e três mapas PBR por modelo. Os movimentos são calculados em tempo real por `src/animals/BeastRig.js`. Para regenerar os GLB do jogo a partir dos três originais, execute `node tools/importarMeshy.js /pasta/dos/originais` na pasta coroas. O importador reduz os mapas para 1024 px, ajusta os pivôs e os pesos das articulações e grava os resultados em public/feras. Foi ajustado para estes três modelos específicos. Os GLB já processados estão incluídos no código-fonte, prontos para compilar. O gerador de protótipos da versão 1.14.0 fica em tools/feras.py e grava em build/feras-prototipo.

Para testar, execute `node test/feras.js`, `node test/modelosFeras.js` e `node test/criaturas.js` dentro da pasta coroas com as dependências instaladas. O primeiro teste cobre 40 encontros em quatro sementes e cenários controlados. O segundo verifica as deformações das malhas. O terceiro cobre zonas, recompensas e retorno.

## Companhia Negra

No Android, toque em **Treino pirata** na tela dos reinos. A partida de treino usa um salvamento separado. Uma incursão traz o capitão de casaco longo, o saqueador de capuz e o veterano de mangas curtas. Eles continuam seguindo as regras de saque de aldeias passivas e têm o mesmo poder de combate. O modelo de cada personagem acompanha o saqueador durante o combate e a retirada, mesmo que outro integrante seja derrotado.

Os arquivos já otimizados ficam em `public/characters/pirata_*`. Para refazê-los, execute `node tools/companhia.js /pasta/Companhia_Negra` com os originais pirata_capitao.glb, pirata_saqueador.glb e pirata_veterano.glb. O importador ajusta a posição das 58 articulações do esqueleto do jogo e gera três níveis de detalhe e as texturas WebP. Execute `node test/piratas.js` para verificar as rotas, a persistência e a identidade de cada integrante. O comando `node test/modelosCompanhia.js` verifica as malhas, as articulações e as texturas.
