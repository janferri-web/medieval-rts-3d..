# sim/ — simulação do Lâmina em GDScript

Porte determinístico de `coroas/src/lamina/` (sim.js, bot.js, chefes, jornada) para Godot 4.8.
Sem nós nem renderização: roda em `--headless`. Nomes de funções e chaves dos Dictionary são os
do JS, para a cena espelhar `main.js` 1:1. A cena (`game/`) só lê o estado e envia entradas.

## API

```gdscript
const Sim = preload("res://sim/sim.gd")
var sim = Sim.new()                    # a instância também é o `api` passado aos cérebros

# arena (ondas)
var w = sim.createWorld({"seed": 1, "difficulty": "normal"})   # opcional: "waves": sim.NEVOA_WAVES etc.
# jornada (região)
var R = preload("res://sim/regiao.gd").carregar("res://data/floresta-node")
var w2 = sim.createWorld({"seed": 1, "jornada": R})

# quadro (dt fixo de 1/60 recomendado)
var inp = Sim.entrada({"mx": 0.0, "mz": 1.0, "light": true})   # ou Sim.emptyInput()
sim.step(w, 1.0 / 60.0, inp)
for ev in w.events: ...                # eventos SÓ deste passo ({type, ...}); a lista é limpa a cada step
```

- **Entrada** (`emptyInput`): `mx, mz` (−1..1, no referencial da câmera, que já vem aplicado pela cena),
  `sprint, light, lightHeld, heavy, heavyHeld, dodge, block, blockPressed, kick, heal, lock, jump,
  swap, interact` (bool), `aimYaw` (float ou null; mira do arco), `toque` (bool: assistência de
  aparo, janela `TUNING.parryWindowToque` = 0,18 s; ligue quando o jogador usa a tela de toque).
- **Mundo**: `w.t, w.state ("play"|"win"|"lose"), w.player, w.actors, w.arrows, w.souls, w.lock,
  w.combo, w.stats, w.wave, w.map {radius, obstacles, gates, terreno}`, `w.jornada`.
- **Atores** (Dictionary): `id, team ("player"|"foe"), type, x, y, z, yaw, vx, vz, vy, state, st,
  move, hp, maxHp, posture, maxPosture, radius, weapon, stamina, maxStamina, ...` — iguais ao JS.
  `y` é RELATIVO ao chão local.
- **Altura do terreno (gancho da cena)**: `w.alturaEm = Callable(x: float, z: float) -> float`.
  Desenhe em `sim.alturaChao(w, a.x, a.z) + a.y`. `alturaChao` usa `w.alturaEm`; sem ele, o
  `w.map.terreno.alturaEm`; sem terreno, 0. `groundAt` continua relativo (topo de pedras/troncos).
- **Tempo de animação**: `Sim.actionPhase(t, dur, hit, clipImpact)` alinha o impacto do clipe ao dano.
- **Tabelas**: `sim.TUNING, sim.FOES, sim.FOLEGO, sim.WAVES, sim.NEVOA_WAVES, sim.DUNAS_WAVES,
  sim.GENERAL_WAVES, sim.DIFFICULTY`.
- **Chefes**: entram pelas ondas (`NEVOA_WAVES`, `DUNAS_WAVES`, `GENERAL_WAVES`) ou pelos encontros da
  jornada. Para testes: `sim.forceNevoa(w, e, kind)`, `forceDunas`, `forceGeneral`.

### Inventário e equipamento (`sim/jornada/equipamento.gd`, tudo estático)

`novoInventario()`, `guardar(inv, id, qtd)`, `tem(inv, id)`, `equipar(inv, id, slot)`, `carga(inv)`,
`mobilidade(inv)`, `itemDef(id)`, `armaDerivada(id)`, `comparar(idA, idB)` → `[{nome, a, b, menor, casas}]`.
No mundo: `w.player.inv`, e `sim.equiparItem(w, id, slot)` equipa e reaplica (peso, fôlego, golpes).
`inv.tecnicas` é um conjunto `{id: true}`.

### Jornada (`w.jornada`, `sim/jornada/mundo.gd`)

- `J.prompt = {tipo, texto, id, bloqueado}` ou null: o que dá para fazer perto (pegar item, santuário,
  ...). A cena mostra o texto; `input.interact = true` executa.
- Estado: `J.encontros [{def, vencido, acordado, ids}]`, `J.itens`, `J.santuarios`, `J.checkpoint`,
  `J.descobertos {nome: true}`, `J.local`, `J.projeteis`, `J.mortes`, `J.chefe`, `J.vencidos`.
- Eventos da jornada: `encontro, encontroVencido, desistem, assassinato, pegou, aprendeu, recompensa,
  descanso, morte, renascer, local, regiaoVencida, projetil, projetilAcerta, projetilBate, ...`
- `Mundo.teleportar(w, x, z, yaw)` move o herói (depuração/cena).

### Região (`sim/regiao.gd`)

`Regiao.carregar(dir, cache = true)` lê `regiao.json`, `altura.f32`, `agua.f32` e `bloqueio.u8`
(gerados por `coroas/src/lamina/jornada/exportar.js`; ver `docs/FORMATO-DADOS.md`). Devolve
`R = {nome, terreno, locais, encontros, itens, santuarios, inicio, nav, json}` (cerca de 23 ms).
`R.terreno` (`sim/jornada/terreno.gd`): `alturaEm(x,z)`, `aguaEm(x,z)` (NAN = seco), `bloqueado(x,z)`,
`topoObstaculo(x,z)`, `obstaculos`, `paredes`.

**Navegação**: `R.nav` é criado na primeira jornada com o motor `"gd"` (idêntico ao JS, mas ~4 µs por
nó: buscas longas levam 1-2 s). No jogo, prefira o motor do Godot:
`R.nav = preload("res://sim/jornada/navegacao.gd").new(R.terreno, {"motor": "astar"})`
(15-45 ms nas buscas longas, ~60 MB a mais; caminhos podem diferir um pouco dos do JS).

### Robôs

- `preload("res://sim/bot.gd").new().jogar(w)` → entrada do robô de combate (arena e chefes).
- `BotJornada.new(mundo, sim, rota = null).passo()` (`sim/jornada/bot_jornada.gd`): o 3º parâmetro é a
  **rota de objetivos** (não a região). Sem rota, usa `BotJornada.rotaFloresta()`: percorre a floresta e
  vence os 12 encontros. Na prova: `BotJornada.rotaProva(w.prova)` (marcos em ordem e o sino, lutando).

### Missão 1, «A Mata Sem Volta» (`sim/jornada/prova.gd`, `cerebros_prova.gd`)

```gdscript
const Prova = preload("res://sim/jornada/prova.gd")
var M = Prova.lerMissao("res://data/missoes/m1_prova.json")            # formato v2 (BRIEF §7)
var w = Prova.criarMundo(sim, null, M, {"seed": 1, "regiaoReserva": "floresta"})
sim.step(w, 1.0 / 60.0, input)                                          # botão Usar = input.usar (ou interact)
```

- `R = null` carrega `data/<M.regiao>` por `Regiao.porNome(nome, reserva)`; sem a pasta, usa a reserva
  (com um aviso). Os encontros da própria região ficam desligados (`opts.manterEncontros` os mantém);
  criaturas, monstros e infiltrados do JSON viram encontros.
- Estado em `w.prova` (só leitura): `estado` ("correndo" | "sucesso" | "falha"), `vagas`, `vagasRestantes`,
  `classificacao` [pid, "haruki"], `posicao`, `fim {x, z, r}`, `pedras [{id, x, z, r, acesa}]`,
  `ultimaPedra`, `eliminados`, `corredores {pid: actor id}`, `perto {tipo: "pedra"|"fim", id}`, `presoT`,
  `perigos`, `falhas`, `t`. Eventos: cabeçalho de `prova.gd`.
- Rotas dos guerreiros: listas de nós do `grafo`; cada trecho entre nós vizinhos é um caminho da navegação
  (`astar`). Longe de Haruki (`abstrato`, 40 m) o guerreiro é só um ponto na rota, movido pelo tempo.
- Participantes são atores `enemy` com `participante, pid, clan, nomeado, rendeSe, foge, duelista, corrida`.
  Estados novos: `corre`, `rixa`, `impasse`, `rendido`, `fugiu` (estes dois com `team = "neutro"`);
  criaturas (`lobo`, `javali`, `urso`, `cobra`, `aranha`, `centopeia`): `recua`, `aviso`, `investida`,
  `atordoado`, `rugido`, `desce`, `teia`.
- Valores: `Prova.TUNING`, sobreposto por `tuning` e por `velBase` do JSON.
- Ganchos em `sim.gd` (marcados «prova»): `filtrarEntrada` e `passo` em `step`, os cérebros em `_brain`,
  rendição/fuga em `kill`, aparo do impasse (`aparaChance`) em `hitEnemy`.
- Robô: `BotJornada.new(w, sim, BotJornada.rotaProva(w.prova))` acende as pedras e toca o Portão do Fim.

## Arquivos

| Arquivo | Porte de |
|---|---|
| `sim.gd` | `sim.js` (jogador, golpes, arco, inimigos, física, ondas) |
| `sim_dados.gd`, `*_dados.gd`, `jornada/dados/*.gd` | tabelas do JS, geradas por `tools/trace-gerar-dados.mjs` |
| `nevoa_brain.gd`, `nevoa_config.gd` | chefe Névoa |
| `dunas_brain.gd`, `dunas_config.gd` | chefe Dunas |
| `general_brain.gd`, `general_config.gd` | chefe General |
| `util.gd` | Rng xorshift32 e utilidades do JS (`clamp`, `wrap`, `sortear`, ...) |
| `bot.gd` | `bot.js` |
| `regiao.gd` | carregador dos dados exportados |
| `jornada/mundo.gd`, `cerebros.gd`, `equipamento.gd`, `terreno.gd`, `navegacao.gd`, `bot_jornada.gd` | `jornada/*.js` |

## Testes e paridade

```sh
godot --headless --path lamina-godot -s tests/rodar.gd [-- filtro]     # sai com 1 se algo falhar
node lamina-godot/tools/trace-js.mjs esperado                         # regera tests/esperado_js.json
node lamina-godot/tools/trace-js.mjs arena 1                           # um cenário no JS
```

`test_fumaca` (600 quadros com entrada roteirizada e o robô na arena), `test_combate` (combo,
aparo, esquiva perfeita, postura e execução, arco, inventário), `test_jornada` (região, caminhos
até os 12 encontros, acordar, desistir, assassinato, arqueiros, chefes da jornada, santuário, morte)
`test_partidas` (partidas do robô comparadas com o JS) e `test_prova` (Missão 1; sem paridade com o JS).

Paridade com o JS (mesmo robô, mesma semente): o resultado é **idêntico** em arena#1, arena#2,
Névoa, Dunas, General, jornada#2 e jornada#5. Com o motor `"astar"`, a jornada#2 também vence
12/12, com outro tempo.

Velocidade (desktop, headless): arena ~4500 passos/s; jornada ~1800 passos/s (JS ~5000/s).

## Diferenças conhecidas

- `Set` do JS vira Dictionary `{chave: true}` (`hitDone`, `tecnicas`, `descobertos`, ...).
- Números de `JSON.parse_string` são float; ids inteiros convertidos onde importa.
- `comparar` devolve `casas` (decimais) em vez de uma função de formatação.
- `w.events` é limpo no início de cada `step` (como no JS): leia depois de cada passo.
- O motor `"astar"` ignora `maxNos` (os inimigos sempre acham o contorno) e o peso da heurística.
- O Godot cria arquivos `.uid` ao lado dos scripts; mantenha-os no git.

## Progresso

- [x] Combate da arena, arco, ondas, robô, teste de 600 quadros
- [x] Chefes Névoa, Dunas e General
- [x] Jornada: terreno, região, navegação, encontros, inventário, santuários, robô da jornada
- [x] Paridade de resultado com o JS em todos os cenários
- [x] Missão 1 «A Mata Sem Volta»: corrida pelo grafo, vagas, pedras, portão, trilhas enfeitiçadas, criaturas, perigos, robô (`test_prova`)
- [ ] Busca de caminho incremental (espalhar o A* "gd" por vários quadros) se o motor "astar" pesar
      na memória do Android
