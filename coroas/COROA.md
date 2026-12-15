# Três Coroas • Coroa 1.8

No Modo Herói, escolha Aurora, Areia ou Falcão. A vitória exige eliminar os salões rivais e preservar o seu. A IA administra a aldeia, a defesa e as expedições. O Clássico continua disponível.

## Combate e apoio

- Toque em Atacar para buscar um alvo. Segure para manter a pressão ou arraste na direção do alvo e solte. Volte ao centro depois de arrastar para cancelar a mira. Toque no adversário no mapa para selecionar um alvo específico. Os dois poderes superiores também aceitam mira.
- Aurel e Nadir ganham 25% no terceiro ataque se mantiverem a sequência com intervalos inferiores a 2,1 s. Elara dispara a 14 m e cada terceira flecha tem bônus de 50%. As flechas viajam até o impacto. Edifícios resistem ao dano à distância.
- Esquiva anda até 5 m em 0,32 s, conforme o analógico. Sem direção, o herói recua. O percurso respeita os obstáculos. Use contra golpes, flechas e ataques de criaturas. A recarga padrão é de 5 s.
- A escolta aceita seis guardas escolhidos pelo jogador. Uma vez por segundo o rei verifica lutas com inimigos visíveis, inferioridade ou pressão numérica e aliados feridos recentemente com menos de 73% de vida. Pode enviar de um a cinco soldados extras. Uma nova leva de socorro espera ao menos 24 s. O grupo temporário não ocupa vagas de escolta. Se o reino estiver em risco, os destacamentos retornam para defender a praça.
- O rei conserva uma reserva, respeita os pedidos de escolta e pode recrutar um militar extra por envio se o quartel, o estoque e a população civil permitirem. A cada 45 s ele também avalia enviar de dois a seis soldados disponíveis contra salões rivais. A IA dos adversários mantém seu próprio plano de ataque.

## Evolução durante a partida

A coroa no painel abre as habilidades. Cada nível concede 9 PV, 2,5 pontos percentuais de bônus de dano e 0,6 ponto percentual de redução de dano. Níveis 2, 4, 6, 8, 9, 11, 13 e 14 dão pontos para reduzir recargas. Nível 5 libera a suprema com 50 XP. No nível 10 ela passa a causar 30% mais dano. O nível 15 chega com 405 XP e reduz as recargas em mais 10%.

No nível 3 escolha velocidade ou vida. No 7 especialize Aurel em cura ou cerco, Nadir em frequência de ataques ou esquiva, Elara em alcance ou caça. No 12 escolha proteção ou dano básico. Cada escolha vale até o fim da partida. O retorno do herói preserva nível, escolhas, ouro e equipamentos.

Toque nas moedas para abrir a loja pessoal. Você recebe ouro de abates militares, assistências próximas, criaturas, relíquias, fortaleza e edifícios. Trabalhadores não rendem recompensa individual. Seis espaços. A forja consome as duas peças e o valor adicional. A revenda devolve 70% do preço total, arredondado para baixo.

| Lendário | Componentes | Forja | Efeito |
|---|---|---:|---|
| Sol imperial | Espada e Amuleto | 50 | +28% de ataque básico e +130 PV |
| Égide da alvorada | Escudo e Anel | 45 | −21% de dano recebido e −20% de recarga |
| Estandarte real | Botas e Coroa | 40 | +20% de velocidade do herói e +20% de dano da escolta |

## Objetivos 3D

Há dois tipos de oponente neutro. Os três lobos usam o mesmo modelo animado, com recompensas diferentes. Varkor usa o modelo 3D da pasta de criaturas do Drive, já presente no projeto. Ovelhas são ambientação. Frasco, ampulheta e luneta são relíquias com geometria própria, sem luta.

| Objetivo | Efeito para o reino |
|---|---|
| Frasco | +80 PV aos militares e 55 alimentos |
| Ampulheta | Restaura os quatro poderes e dá 40 de ouro |
| Luneta | Visão ampliada por 90 s e 45 de ferro |
| Basalto | −35% de dano recebido por 60 s e 70 de madeira |
| Poente | +45% de marcha por 75 s e 50 de ouro |
| Crista | +45% nos ataques por 60 s e 35 de ferro |
| Varkor | +40 PV e 90 s com +35% nos ataques a unidades e bônus de cerco de 60% |

A queda de um lobo distribui 35 de ouro aos reinos. Varkor distribui 150. A participação no dano decide 80% e o golpe final dá 20%. Heróis próximos do reino participante ganham também ouro pessoal e XP. Para tomar o benefício, mantenha presença militar a menos de 8 m por 6 s sem outro reino. A disputa reinicia a contagem. Lobos retornam após 120 s da captura e Varkor após 420 s. As três relíquias iniciais são únicas.

## Verificação

Use `npm ci`, depois `npm test` e `npm run offline`. O arquivo HTML funciona localmente com WebGL 2. Para os testes de toque execute `npm run dev -- --port 5198 --strictPort` e depois `python test/coroaUI.py` e `python test/coroaTouch.py` com Playwright e Chromium. Os cenários de interface usam XP e ouro controlados para validar os menus. O teste Android lê os arquivos diretamente do APK e os executa no Chromium com toque simulado. Não mede desempenho nem testa a instalação em aparelho físico.

Simulações reproduzíveis na pasta coroas

```
node test/coroaPartidas.js verificacao/coroa/partidas.json --six
node test/coroaPartidas.js verificacao/coroa/trio.json --siege
node test/coroaPartidas.js verificacao/coroa/rotacao.json --siege --cross
```

Os 60 roteiros terminaram em vitória ou eliminação, com 218 envios de socorro e 52 marchas. Nenhum registro de unidade em posição bloqueada ou travamento detectado. O roteiro de centro com seis guardas perdeu as 12 partidas. No primeiro cerco com três guardas o primeiro rival era escolhido por índice, favorecendo comparações enviesadas. Para comparar os heróis, use o terceiro arquivo com 12 cenários iguais por reino, três dificuldades, quatro grupos e primeiro alvo alternado. Areia ganhou 9 vezes, Aurora 7 e Falcão 4. O roteiro toma decisões a cada 5 s e usa a mesma lógica de aproximação para todos. Não explora bem o recuo da arqueira. Esses números são sinais para testar com jogadores, sem estimar a taxa de vitória humana.
