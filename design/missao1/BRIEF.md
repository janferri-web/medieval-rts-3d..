# Missão 1 — «A Mata Sem Volta» (brief canônico, v2)

> **CONGELADO (2026-12-19, decisão do usuário):** nada de conteúdo novo neste brief até a Fatia Jogável
> rodar no celular do usuário. O que entra agora está em `production/direcao/plano-fatia-jogavel.md` §2;
> o resto deste brief continua valendo como alvo da missão completa, para depois da fatia.

> **v2 — decisão do usuário (2026-12-19, substitui a v1):** a Missão 1 é só **sobreviver e chegar ao fim**
> de uma floresta mortal. **Sem conversas, sem NPCs para interagir, sem cenas de diálogo.** O que acontece
> depois fica para a Missão 2. Muito combate do início ao fim (criaturas e guerreiros de outros clãs).
> A floresta é um **labirinto**: vários caminhos, vertentes para explorar, becos sem saída e trilhas que
> **dão a volta e trazem o jogador ao mesmo lugar**. No fim, **só 6 guerreiros chegam** ao destino.
> Inspiração estrutural (floresta mortal de um exame entre ninjas) **adaptada**: nome, mapa e personagens
> próprios. Este arquivo é o contrato entre as frentes; mudanças passam pela sessão principal.
>
> Guardados para a Missão 2 (não usar na M1): `design/missao1/roteiro.md`, `data/dialogos/m1.json`,
> marcos em ordem, a revelação do espião, as falas dos rivais.

## 1. Contexto (sem falas no jogo)
- Haruki, o excluído «Pena Parada», entra num exame entre clãs para ganhar grau. A missão abre com **um cartão
  de título** («A Mata Sem Volta» + 1 linha: «Chegue vivo à torre.») e fecha com um **cartão de
  resultado** (chegou vivo; a ordem de chegada aparece só como registro). Nada mais de texto.
- Haruki entra **só com a espada** (sem arco, sem técnicas).
- Dezenas de guerreiros de **outros clãs** (nunca Shirahane) entram por portões diferentes. **Vale morte.**

## 2. Regras
> **Decisão do usuário (19/12/2026), substitui a corrida contra o relógio:** na M1 **não importa quanto
> tempo** Haruki leva. O que importa é **chegar vivo** e sobreviver aos perigos da mata. Chegou à
> **Torre Final** → venceu a missão. Depois vem a Missão 2. Na sim: `"semPressa": true` no JSON.

- **Objetivo:** chegar à **Torre Final** (torre de vigia de madeira na clareira central-norte do labirinto,
  antes chamada Portão do Fim; o id `fim` não muda) e tocá-la (Usar). A torre é alta e aparece por cima das
  árvores: é o marco que guia o jogador.
- **Sem pressa:** não há relógio nem derrota por tempo. Os **rivais continuam correndo** pelo labirinto (com
  caminho e ritmo próprios, erram, entram em becos) e chegam à torre antes ou depois de Haruki; isso só
  dá vida à mata e aparece como registro no cartão final. As 6 penas do HUD saem (não há vaga a perder).
- **Única derrota: morrer.** Morte → volta à última **Pedra de Descanso** tocada, com a vida cheia.
  O que já foi morto continua morto; criaturas da área voltam aos poucos (para a mata seguir perigosa).
- **Pedras de Descanso:** 4–6 pedras com musgo e uma fita em clareiras; tocar acende e vira ponto de retorno
  (e enche a vida, os inimigos próximos não voltam). Não precisam de ordem.
- Ajuste: o jogador médio chega à torre em **20–30 min**, morrendo 2–4 vezes; a dificuldade vem da mata
  (criaturas, rivais no caminho, perigos), não do relógio.

## 3. O labirinto
- Rede de **trilhas** separadas por paredes que não se atravessam: troncos muito juntos, espinheiros, raízes
  gigantes, rochedos, barrancos e água funda. Sem paredes «de caixa»: tudo tem que parecer floresta.
- **Vertentes:** 3+ rotas principais até o fim, com cruzamentos; várias trilhas secundárias com recompensa
  (ervas, remédios, moedas) ou perigo.
- **Becos sem saída:** 6+, alguns com recompensa, alguns com emboscada.
- **Voltas:** (a) **laços** geométricos — trilhas que serpenteiam e voltam a um cruzamento já visto;
  (b) **trilhas enfeitiçadas** — passagens de névoa densa: quem entra sai em outra clareira já visitada
  (fade de névoa, sem texto). O jogador aprende a reconhecer a névoa «errada» (mais branca, sem som de pássaro).
- **Orientação sem minimapa:** marcos altos visíveis por cima das copas (uma árvore morta gigante, um torii
  vermelho torto, uma cachoeira, a Torre Final, alta sobre as copas) + troncos marcados com fita por candidatos.
  A bússola do HUD aponta só a **direção geral** da Torre Final, não o caminho.
- Tamanho: cabe na área da Floresta dos Antigos (mesmo terreno), com paredes novas e cenário próprio.

## 3b. Ambientação: uma aventura pela mata (pedido do usuário, 19/12/2026)

A travessia tem que parecer uma **aventura de verdade** até a parte final da floresta: a mata muda de cara
pelo caminho. Cada zona tem **relevo, vegetação, cor, luz, névoa e som próprios**. A posição no mapa diz a
zona, e o jogador reconhece onde está sem texto.

| Zona | Onde | Cara | Jogo |
|---|---|---|---|
| **Orla de bambu** | largada (sul) | bambu alto e claro, chão de folhas secas, luz filtrada | entrada calma, primeiros lobos |
| **Mata velha** | centro-sul | troncos enormes, raízes, musgo, copa fechada, escura | labirinto apertado, aranhas e víboras |
| **Campina aberta** | oeste | capim alto dourado, poucas árvores, céu à vista | arqueiros e lobos te veem de longe; fogo no capim |
| **Rio e riachos** | atravessa o mapa | rio largo com 2–3 pontes (pedra, corda, tronco), riachos rasos, cachoeira | víboras, travessias, javali na lama |
| **Pedreiras** | leste | rocha nua, pedras soltas, pinheiros tortos, pouco verde | pedras rolando, urso, ecos |
| **Penhasco** | norte-leste | trilha na beira de um paredão, vista longa da mata e da Torre Final | estreito, sem fuga; quedas matam |
| **Campo de batalha antigo** | centro-norte | estandartes rasgados, lâminas enferrujadas, terra cinza | Mortos da Mata |
| **Bosque da névoa** | perto da torre | árvores pálidas e retorcidas, névoa baixa, flores vermelhas | trilhas enfeitiçadas, centopeia |

**Ciclo do dia** (como em outros jogos de mundo aberto):
- O céu, o sol, a lua, a luz, a névoa e o som mudam com a hora.
- **Um dia inteiro dura ~20 min reais.** A missão (20–30 min) começa no **amanhecer**, passa pelo dia e
  pela **tarde** e pode entrar na **noite**.
- Etapas, com transições suaves (sem cortes):
  - **amanhecer:** rosa-alaranjado, névoa baixa e densa, pássaros acordando;
  - **dia:** luz branca e alta, sombras curtas;
  - **tarde:** sol baixo e dourado, sombras longas;
  - **anoitecer:** céu laranja → roxo, primeiras estrelas, insetos;
  - **noite:** lua azulada, estrelas, névoa clara sob a lua.
- **Noite jogável:**
  - o herói e os avisos continuam legíveis (teste de cinza do art bible §6);
  - a lua ilumina;
  - fogueiras de candidatos e lanternas de pedra (marcos) brilham;
  - os olhos das criaturas refletem.
- **Regra:** a hora **não muda a sim** (combate e IA iguais), só o visual e o som. Exceção futura: M2+.
- A tabela de dados por hora (cores, intensidades) vai em `data/mata_sem_volta/ambiente.json` (`ciclo`).

**Celular:**
- o ciclo não pode custar desempenho: uma luz direcional + ambiente, céu por shader, sem sombras extras;
- orçamento do modo celular: ≤ 200 chamadas de desenho e ≤ 400 mil primitivas.

## 4. Inimigos (muito combate, ritmo do início ao fim)
**Guerreiros de outros clãs** (sem falas; estilo de luta próprio por clã/arquétipo — `design/gdd/estilos-luta.md`):
| id | Quem | Estilo (modelo base) |
|---|---|---|
| `rv.jun` | Shiose | duas lâminas curtas, rápido (`shinobi`) — se rende |
| `rv.akane` | Yamabe | arco + faca, emboscada do alto (`arqueiro`) |
| `rv.daigo` | Somaya | machado pesado, quebra guarda (`brutamontes`) — se rende |
| `rv.reiko` | Himuro | katana, aparo perfeito (`samurai`) — se rende |
| `rv.tetsu` | Kanaya | lança, alcance (`lanceiro`) |
| `rv.mizuchi` | espião (cinza) | fumaça, golpe baixo (`shinobi`) — foge, nunca morre na M1 |
| `rv.sango` | Hasunuma | sai da água, foice curta (`shinobi`) |
| `rv.ren` | Tōmori | cajado e lanterna, luta na névoa (`sohei`) |
| `rv.gorou` | Iwafune | escudo grande e maça (`samurai` + escudo) |
| `rv.hotaru` | Hibana | bombas de fogo e espada curta (`arqueiro`) |
| `cd.*` | candidatos de 10 clãs | `ronin`, `soldado`, `lanceiro`, `lanceiroBandido`, `sohei`, `arqueiro`, `shinobi`, `bruto` com cores do clã; **20–28**, em duplas/trios, brigam entre si |

**Criaturas:** Lobo Cinzento (matilhas de 3–5), Víbora do Capim (escondida, envenena), Javali de Musgo
(investida; mini-chefe), Urso de Cicatriz (mini-chefe), **Aranha da Névoa** (desce das copas, teia prende 1,5 s;
nova), **Centopeia Gigante** (guardiã perto do Torre Final, segmentos, investida em curva; chefe da missão; nova).

## 5. Perigos
Fosso de estacas · rede · tora balançando (vermelho) · pedras rolando (vermelho) · lamaçal · vespeiro ·
névoa venenosa · capim em chamas · água funda com troncos · fio com sininhos (acorda grupos).

## 6. Equipe e arquivos
| Frente | Função | Arquivos |
|---|---|---|
| Labirinto | level designer + ferramenta | `lamina-godot/tools/mata_sem_volta/**`, `lamina-godot/data/mata_sem_volta/**` (região completa: cópia do terreno da floresta + `bloqueio.u8`, `cenario.json`, `regiao.json`, `ambiente.json` novos), `lamina-godot/data/missoes/m1_prova.json` (reescrito no formato v2), `design/missao1/missao.md`, `design/missao1/mapa-labirinto.png` |
| Simulação e IA | ai-programmer | `sim/jornada/prova.gd`, `sim/jornada/cerebros_prova.gd`, `sim/jornada/terreno.gd`, `sim/regiao.gd`, ganchos mínimos em `sim/sim.gd`, `tests/test_prova.gd`, `tests/dados/` |
| Criaturas e guerreiros (arte) | technical-artist | `coroas/src/lamina/exportar/monstros.js`, `assets/personagens/monstros/**`, `data/visual_rivais.json`, `tools/visual_rivais/**` |
| Cena e HUD | gameplay + UI | `lamina-godot/game/**`, `project.godot` |
| Estilos de luta | pesquisa de mecânicas | `design/gdd/estilos-luta.md` |
| Testes e ajuste | QA (depois) | relatório + vídeo com o bot |

## 7. Contrato de dados v2 — `data/missoes/m1_prova.json`
```json
{
  "id": "m1.prova", "versao": 2, "regiao": "mata_sem_volta", "vagas": 6, "semPressa": true,
  "inicio": {"x": 0, "z": -190, "yaw": 0},
  "fim": {"x": 0, "z": 160, "r": 4},
  "pedras": [{"id": "pd1", "x": 0, "z": 0, "r": 3}],
  "grafo": {"nos": [{"id": "n1", "x": 0, "z": 0}], "arestas": [["n1", "n2"]]},
  "enfeiticadas": [{"id": "ef1", "entrada": {"x": 0, "z": 0, "r": 4}, "saida": {"x": 0, "z": 0, "yaw": 0}}],
  "marcosAltos": [{"tipo": "arvoreMorta", "x": 0, "z": 0}],
  "rivais": [{"id": "rv.jun", "modelo": "shinobi", "clan": "shiose", "rota": ["n1", "n5"], "ritmo": 1.0,
              "largada": 0, "luta": {"vida": 300, "postura": 150}, "rendeSe": true}],
  "candidatos": [{"id": "cd.1", "modelo": "ronin", "clan": "yamabe", "rota": ["n2", "n7"], "ritmo": 0.9}],
  "criaturas": [{"id": "cr.lobos1", "tipo": "lobo", "n": 3, "x": 0, "z": 0, "r": 18}],
  "perigos": [{"tipo": "fosso", "x": 0, "z": 0, "rot": 0}],
  "embates": [{"t": 360, "no": "n9", "a": "rv.daigo", "b": ["cd.4", "cd.5"], "vence": "a"}]
}
```
- As rotas dos guerreiros são listas de **nós do grafo** (a sim acha o caminho entre nós vizinhos).
- Coordenadas no espaço do terreno da Floresta (x leste, z norte).

## 8. Regras do projeto
Português do Brasil · **nenhum texto em jogo além dos dois cartões** · Android horizontal com toque ·
valores em dados · nenhum agente faz commit (a sessão principal faz) · não editar arquivos de outra frente.
