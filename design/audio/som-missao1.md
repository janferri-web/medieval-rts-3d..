# Som — Missão 1 «A Mata Sem Volta»

> Frente: sound designer / programação de áudio. Contrato da missão: `design/missao1/BRIEF.md`.
> Arquivos: `lamina-godot/audio/**` (sons, gerador, gerente `som.gd`, tabela `eventos.json`, teste),
> evidências em `production/qa/evidence/som-*`.

## 1. Licença: tudo é nosso

- Todo som foi **sintetizado** por `lamina-godot/audio/fonte/gerar.py`, a partir de ruído, senos,
  filtros e modelos simples. Não há sample de terceiros nem gravação baixada.
- Ferramentas usadas, só como meio (nenhuma licença passa para o som gerado):
  - numpy (BSD-3);
  - scipy (BSD-3);
  - ffmpeg com libvorbis (BSD) e libmp3lame (LGPL), só para converter.
- **Determinístico:** a semente de cada som é `crc32(nome) × 1000 + variação`. Rodar de novo dá o
  mesmo áudio amostra por amostra (testado decodificando o PCM). Os bytes do .ogg mudam porque o
  número de série do fluxo Ogg é sorteado.

```bash
python3 lamina-godot/audio/fonte/gerar.py               # gera audio/sfx e audio/amb (~50 s)
python3 lamina-godot/audio/fonte/gerar.py --evidencia   # + folha de escuta mp3 e espectrogramas
python3 lamina-godot/audio/fonte/gerar.py --so lobo     # só os sons cujo nome contém "lobo"
godot --headless --path lamina-godot --import           # reimporta (os .import guardam loop=true)
godot --headless --path lamina-godot -s res://audio/teste_som.gd
```

## 2. Paleta sonora (direção)

**Mata fechada, úmida e antiga. Aço seco e próximo; bichos grandes e roucos.**

- **Aço**:
  - um tinido curto e inarmônico (parciais de barra, em pares levemente desafinados que «batem»);
  - faíscas agudas por cima.
  - O **aparo perfeito** é o som mais brilhante e o único com cauda longa de reverberação: ele tem
    que se destacar no meio de tudo.
- **Corpo**:
  - golpes graves e curtos (seno que despenca de 110→45 Hz, mais ruído abafado);
  - roupa e mangas como ruído granular de banda média.
  - Nada de voz falada: o herói só grunhe.
- **Bichos**: fonte glotal (trem de pulsos) com aspereza, sub-harmônico e formantes.
  - O lobo é «puro» e distante.
  - O javali e o urso são roucos e saturados.
  - A víbora é só ar; a aranha e a centopeia são quitina (trens de cliques).
- **Mundo**:
  - vento em rajadas lentas, farfalhar nas rajadas, pássaros esparsos e um riacho ao longe;
  - a **névoa «errada»** cala os pássaros e põe um drone grave que bate (55 Hz contra 58,3 Hz),
    um fio de vidro agudo e sopros invertidos.
- **Música**: pouca e modesta, só no combate.
  - Tensão (colcheias graves) → drone em Ré (Ré-Lá) → taiko, a 100 BPM.
  - As três camadas têm exatamente 19,2 s (8 compassos) e tocam sempre em fase.
- **Interface**: sinos de templo graves (parciais de sino japonês, batimento lento). O cartão de
  título soa como sino + odaiko.

## 3. Barramentos e mixagem

| Bus | Volume padrão | O que vai nele |
|---|---|---|
| Master | 0 dB + **limitador** (teto −0,5 dB) | tudo |
| SFX | 0 dB | golpes, corpo, passos, bichos, perigos, interface |
| Ambiente | −4 dB | leito da floresta/névoa e a camada de tensão |
| Música | −6 dB | drone e taiko |

- **Abafamento (ducking):** os eventos com `abafa` abaixam Ambiente e Música por `dur` segundos.
  - Execução: −10 dB, 1,2 s.
  - Aparo perfeito: −6 dB, 0,5 s.
  - Esquiva perfeita: −8 dB.
  - Névoa enfeitiçada: −12 dB.
  - Morte: −14 dB, 2,5 s.
  - Cartões de fim: −10 dB, 3 s.
- **Vozes**:
  - 24 `AudioStreamPlayer3D`, para efeitos com posição;
  - 8 `AudioStreamPlayer`, para interface e sons do herói;
  - mais 2 tocadores de ambiente e 3 de música.
- **Como uma voz é escolhida**:
  - Cada evento tem `max` instâncias simultâneas. Acima disso, a instância mais velha do mesmo
    evento é reaproveitada.
  - Sem voz livre, rouba-se a de **menor prioridade** (≤ a do novo som; empate → a mais velha).
  - Laços ativos têm prioridade 100 e não são roubados.
- **Variação**: sorteia uma das variações, sem repetir a anterior. A altura varia ±`pitch`
  (padrão ±5 %).
- **Intervalo**: com `intervalo`, o mesmo evento não dispara de novo antes de passar esse tempo
  (evita passos dobrados e uivos empilhados).

## 4. Catálogo de eventos

- **Pri.** é a prioridade (0–100).
- **Var.** é o número de variações.
- **Vol.** é o volume do evento em dB, relativo ao bus (SFX, salvo indicação).
- **Máx.** é o limite de instâncias simultâneas.
- **2D** = sem posição.

A fonte de verdade dos números é `lamina-godot/audio/eventos.json`.

### 4.1 Espada

| Evento | Pri. | Var. | Vol. | Máx. | Som |
|---|---|---|---|---|---|
| `espada.corte_leve` | 50 | 4 | −5 | 4 | zunido de lâmina, banda que varre 0,8→3→1,4 kHz |
| `espada.corte_pesado` | 55 | 3 | −6 | 3 | zunido grave e longo + manga |
| `espada.acerto_carne` | 80 | 4 | −3 | 4 | baque grave + «chop» úmido + fio |
| `espada.acerto_armadura` | 80 | 3 | −4 | 3 | baque + metal curto + lamelas chacoalhando |
| `espada.acerto_madeira` | 70 | 3 | −5 | 3 | ressonâncias de madeira + lascas (escudo, tronco) |
| `espada.bloqueio` | 85 | 4 | −4 | 3 | aparo comum: tinido de aço + faíscas |
| `espada.desvio` | 70 | 4* | −7 | 2 | o inimigo desvia o golpe (*mesmos arquivos do bloqueio, tom 0,88) |
| `espada.aparo_perfeito` | 95 | 3 | −2 | 2 | mais brilhante, anel longo, «shing» + reverberação; abafa −6 dB |
| `espada.brilho` | 90 | 2 | −6 | 2 | aviso de aparo: «ting» agudo limpo (tem que furar o caos) |
| `espada.quebra_guarda` | 90 | 2 | −2 | 2 | tinido grave + estalo saturado + baque |
| `espada.postura_quebra` | 90 | 2 | −2 | 2 | estalo + gongo grave (abre a execução); abafa |
| `espada.execucao` | 100 | 2 | −2 | 1 | impacto profundo (85→30 Hz) + corte + cauda; abafa −10 dB |

### 4.2 Corpo e herói

| Evento | Pri. | Var. | Vol. | Máx. | Som |
|---|---|---|---|---|---|
| `corpo.chute` | 65 | 3 | −6 | 2 | baque + tapa de couro |
| `corpo.esquiva` | 45 | 3 | −7 | 2 | roupa + ar + raspão do pé |
| `corpo.esquiva_perfeita` | 90 | 1 | −5 | 1 | 2D: sopro invertido + vidro (tempo lento) |
| `corpo.pulo` | 40 | 2 | −12 | 2 | roupa + impulso |
| `corpo.aterrissar` | 45 | 3 | −9 | 3 | baque + terra espirrando |
| `corpo.aterrissar_forte` | 55 | 3* | −5 | 2 | o mesmo, tom 0,85 (queda dura, golpe de salto) |
| `corpo.queda` | 60 | 2 | −6 | 3 | corpo caindo (morte de guerreiro/bicho) |
| `heroi.dano` | 85 | 3 | −4 | 2 | 2D: baque + grunhido curto |
| `heroi.dano_forte` | 88 | 3* | −4 | 2 | o mesmo, tom 0,9 |
| `heroi.exausto` | 60 | 2 | −9 | 1 | 2D: 3 fôlegos pesados (Essência esgotada); intervalo 2 s |
| `heroi.morte` | 100 | 1 | −2 | 1 | 2D: grunhido, queda, expiração, sino grave; abafa −14 dB |

### 4.3 Passos (pri. 20, máx. 6, intervalo 0,06 s, ±7 %)

| Evento | Var. | Vol. | Som |
|---|---|---|---|
| `passo.terra` | 4 | −15 | calcanhar + ponta abafados, grão de terra |
| `passo.folhas` | 4 | −15 | baque leve + estalido granular de folhas secas |
| `passo.agua` | 4 | −13 | espirro + massa d'água + bolhas |
| `passo.pedra` | 4 | −15 | clique duro + ressonância curta de rocha |

### 4.4 Criaturas

| Evento | Pri. | Var. | Vol. | Máx. | Som |
|---|---|---|---|---|---|
| `lobo.uivo` | 60 | 2 | −6 | 2 | uivo de ~2,7 s, sobe uma quinta e cai, vibrato, eco da mata; alcance 120 m |
| `lobo.mordida` | 70 | 3 | −5 | 3 | rosnado áspero + estalo dos dentes |
| `lobo.ganido` | 55 | 2 | −6 | 2 | ganido agudo (lobo ferido/morrendo) |
| `javali.grunhido` | 55 | 3 | −6 | 2 | 2–3 grunhidos roucos |
| `javali.investida` | 80 | 2 | −3 | 1 | guincho + cascos em galope |
| `urso.rugido` | 85 | 2 | −2 | 1 | rugido saturado de ~1,7 s com peito grave; alcance 90 m |
| `urso.patada` | 75 | 2 | −5 | 2 | zunido pesado + impacto |
| `vibora.sibilo` | 65 | 2 | −5 | 2 | sibilo 4–9 kHz com tremor |
| `aranha.passos` | 50 | 3 | −1 | 2 | correria de quitina (cliques em rajadas de pernas) |
| `aranha.desce` | 75 | 3* | +1 | 1 | o mesmo, tom 0,8 (descendo das copas) |
| `aranha.cuspe` | 70 | 2 | −5 | 2 | «pt» + gosma viscosa + zunido do jato |
| `centopeia.chocalho` | 75 | 3 | 0 | 2 | chocalho denso de patas em ondas (5,5 Hz) |
| `centopeia.investida` | 85 | 3* | +2 | 1 | o mesmo, tom 0,85 |

### 4.5 Perigos

| Evento | Pri. | Var. | Vol. | Máx. | Som |
|---|---|---|---|---|---|
| `perigo.pedras` | 80 | 2 | −3 | 2 | ronco grave + pancadas de rocha (2,4 s) |
| `perigo.enxame` | 50 | 1 | −6 | 2 | **laço** 4 s: 28 zumbidos desafinados |
| `perigo.fogo` | 45 | 1 | −11 | 4 | **laço** 4 s: ronco + estalos + estouros |
| `perigo.fogo_acende` | 70 | 1 | −4 | 2 | «whump» do capim pegando fogo |
| `perigo.rede` | 85 | 2 | −4 | 1 | zunido + corda rangendo + baque |
| `perigo.estacas` | 90 | 2 | −2 | 1 | tampa de galhos cede + estacas |
| `perigo.tora` | 80 | 2 | −3 | 2 | tora balançando: zunido grave longo + rangido |
| `perigo.sininhos` | 60 | 2 | −7 | 1 | fio com sininhos (acorda grupos) |
| `perigo.veneno` | 60 | 1 | −8 | 1 | chiado de gás + borbulhas |

### 4.6 Interface e névoa (2D)

| Evento | Pri. | Vol. | Som |
|---|---|---|---|
| `ui.vaga` | 95 | −6 | sino grave curto: uma das 6 vagas foi ocupada (pena apagada) |
| `ui.pedra_acesa` | 95 | −4 | fogo pegando + sino + harmônicos (Pedra de Descanso acesa) |
| `ui.titulo` | 100 | −3 | cartão de título: odaiko + sino grande (7 s) |
| `ui.chegada` | 100 | −3 | cartão de resultado (chegou): taiko + dois sinos subindo |
| `ui.falha` | 100 | −3 | cartão de falha: dois sinos desafinados, sombrio |
| `ui.coleta` | 60 | −8 | pegou erva/remédio/moedas: dois tons curtos |
| `ui.cura` | 60 | −7 | acorde quente que sobe (remédio) |
| `nevoa.enfeiticada` | 90 | −4 | atravessar a névoa «errada»: sopro invertido + drone; abafa −12 dB |

### 4.7 Ambiente e música (estéreo, laço)

| Nome | Duração | Bus/Vol. | Conteúdo |
|---|---|---|---|
| `floresta` (`amb_floresta.ogg`) | 40 s | Ambiente −3 | vento em rajadas, folhas, pássaros esparsos, riacho distante (à direita) |
| `nevoa` (`amb_nevoa.ogg`) | 30 s | Ambiente −2 | sem pássaros, vento fraco, drone 55/58,3/82 Hz, vidro 1760 Hz, sussurros invertidos |
| camada `tensao` (`amb_tensao.ogg`) | 19,2 s | Ambiente −6 | pulso grave em colcheias (Ré) + agudos Ré–Mi♭ tensos |
| camada `drone` (`mus_drone.ogg`) | 19,2 s | Música −6 | Ré-Lá em serra filtrada, filtro que respira |
| camada `taiko` (`mus_taiko.ogg`) | 19,2 s | Música −3 | odaiko/don/ka, compassos 1–4 esparsos e 5–8 densos |

**Música de combate:** `Som.combate(i)`.

- A intensidade sobe em ~1,5 s e desce em ~5 s.
- Cada camada entra por `smoothstep(de, ate, i)`:
  - tensão: 0 → 0,3;
  - drone: 0,15 → 0,6;
  - taiko: 0,4 → 0,9.
- Com intensidade 0 por 6 s, as três param. Na volta, recomeçam juntas do início, em fase.

**Ambiente:** `Som.ambiente(nome)` troca com fade cruzado de 2,5 s e começa num ponto aleatório
do laço.

## 5. Integração na cena (frente Cena e HUD: `game/**`, `project.godot`)

### 5.1 Registrar o autoload

Em `project.godot`, seção `[autoload]`, logo depois de `Entrada`:

```
Som="*res://audio/som.gd"
```

Os buses são criados em tempo de execução se não existirem, então não é preciso
`default_bus_layout.tres`.

### 5.2 Os ganchos `_som()` que já existem (`game/jogo.gd`)

O jeito mínimo é trocar o corpo do gancho. Os nomes antigos já são **apelidos** na tabela:

```gdscript
func _som(nome: String, vol := 1.0, pos := Vector3.INF) -> void:
	Som.tocar(nome, pos, linear_to_db(maxf(vol, 0.01)))
```

O ideal é passar a posição e usar os nomes novos, mais precisos. Tabela evento da sim → chamada:

| Evento da sim (`w.events`) | Chamada |
|---|---|
| `swing` (herói) | `Som.tocar("espada.corte_pesado" if e.get("heavy") else "espada.corte_leve", pos_ator)` |
| `enemySwing` | pelo `actor.type`: `lobo`→`lobo.mordida`, `javali`→`javali.grunhido`, `urso`→`urso.patada`, `vibora`→`vibora.sibilo`, `aranha`→`aranha.cuspe`, `centopeia`→`centopeia.chocalho`; guerreiros → `espada.corte_leve` (ou `corte_pesado` se `red`) |
| `glint` | `Som.tocar("espada.brilho", v.ponto_lamina(0.7))` |
| `hit` | `Som.tocar(Som.evento_acerto(modelo_do_alvo, e.get("kick", false)), hp, 2.0 if pesado else 0.0)` |
| `block` | `Som.tocar("espada.bloqueio", pos)` |
| `parry` | `Som.tocar("espada.aparo_perfeito", hp)` |
| `deflect` | `Som.tocar("espada.desvio", pos)` |
| `guardBreak` | `Som.tocar("espada.quebra_guarda", pos_heroi)` |
| `postureBreak` | `Som.tocar("espada.postura_quebra", pos)` |
| `finisher` | `Som.tocar("espada.execucao", hp)` |
| `dodge` | `Som.tocar("corpo.esquiva", pos_ator)` |
| `perfectDodge` | `Som.tocar("corpo.esquiva_perfeita")` |
| `jump`, `vault` | `Som.tocar("corpo.pulo", pos)` |
| `land` | `Som.tocar("corpo.aterrissar_forte" if e.get("hard") else "corpo.aterrissar", pos)` |
| `leapLand`, `plunge` | `Som.tocar("corpo.aterrissar_forte", pos)` |
| `hurt` | `Som.tocar("heroi.dano_forte" if e.get("heavy") else "heroi.dano")` |
| `exausto`, `semFolego` | `Som.tocar("heroi.exausto")` |
| `death` | `Som.tocar("corpo.queda", pos)` + se `lobo`: `Som.tocar("lobo.ganido", pos)` |
| `morte` | `Som.tocar("heroi.morte")` |
| `rugido` | `urso`→`urso.rugido`; `centopeia`→`centopeia.investida` |
| `investidaAviso` | por `e.tipo`: `javali`→`javali.investida`, `centopeia`→`centopeia.investida`, `urso`→`urso.rugido` |
| `investidaBate` | `Som.tocar("espada.acerto_madeira", pos)` + `Som.tocar("corpo.aterrissar_forte", pos)` |
| `foeStep` | só `aranha`→`aranha.passos`, `centopeia`→`centopeia.chocalho` (o intervalo da tabela segura a frequência) |
| `aranhaDesce` | `Som.tocar("aranha.desce", pos)` |
| `preso` | `por` teia → `aranha.cuspe`; rede → `perigo.rede` |
| `poisoned` (herói), `perigoVeneno` | `Som.tocar("perigo.veneno", pos)` |
| `perigoAviso` | `Som.tocar("perigo.pedras", Vector3(e.x, h, e.z))` |
| `perigoTora` | `Som.tocar("perigo.tora", pos)` |
| `perigoRede` | `Som.tocar("perigo.rede", pos)` |
| `perigoEstacas` | `Som.tocar("perigo.estacas", pos)` |
| `perigoFio` | `Som.tocar("perigo.sininhos", pos)` |
| `perigoEnxame` | `ativo` → `Som.laco("enxame:"+id, "perigo.enxame", pos)`; senão `Som.parar_laco("enxame:"+id)` |
| `perigoFogo` | `Som.tocar("perigo.fogo_acende", pos)` + `Som.laco("fogo:%d" % n, "perigo.fogo", pos)`; `Som.parar_laco(...)` quando a célula apaga (`objetos_prova._fogo_em` já tem a `dura`) |
| `tocarPedra` (`nova`) | `Som.tocar("ui.pedra_acesa")` |
| `provaInicio` | `Som.tocar("ui.titulo")` + `Som.ambiente("floresta")` |
| `provaVaga` | `Som.tocar("ui.vaga")` |
| `provaFim` (sucesso) | `Som.tocar("ui.chegada")`; `Som.combate(0)` |
| `provaFalha` | `Som.tocar("ui.falha")` |
| `enfeiticada` | `Som.tocar("nevoa.enfeiticada")` |
| `heal` | `Som.tocar("ui.cura")` |
| `pegou` | `Som.tocar("ui.coleta")` |

**A cada quadro** (`prova_cena.atualizar` ou `jogo._process`):

- **Combate:** `Som.combate(1.0 - hud.calma)`.
  - `hud.calma` já sai de `em_combate()`.
  - Para graduar, use `0.4 + 0.2 × inimigos engajados`; a centopeia vale sempre 1.
- **Névoa:**
  - herói dentro do raio de uma `enfeiticada` (ou numa zona de névoa densa) → `Som.ambiente("nevoa")`;
  - fora dela → `Som.ambiente("floresta")`.
- **Passos:** `Som.andar("heroi", pos_heroi, superficie)`.
  - Superfície sugerida: `agua` em água rasa ou vau; `pedra` perto de rochedos ou no Portão;
    `folhas` fora da trilha; `terra` na trilha.
  - Para rivais a menos de 15 m, `Som.andar(id, pos, "terra", -4.0)` é opcional; chame
    `Som.parar_andar(id)` quando morrer ou sumir.
- **Uivos ao longe** (opcional, dá vida): fora de combate, a cada 40–90 s, toque
  `Som.tocar("lobo.uivo", heroi + direção_aleatória × 60 m)`.

**Ao sair da missão ou do menu:**

- `Som.parar_tudo()`;
- `Som.ambiente("")`;
- `Som.combate(0)`.

## 6. Verificação

- `godot --headless --path lamina-godot -s res://audio/teste_som.gd` → `teste_som: OK — 57 eventos, 21 apelidos`.
  O teste confere:
  - que os 132 arquivos de efeito carregam como Ogg Vorbis, com duração plausível e `loop` nos laços;
  - que todo evento e apelido toca com e sem posição;
  - o limite de instâncias (corte leve ×12 → 4);
  - o conjunto de vozes, o intervalo mínimo e os laços com chave;
  - a troca de ambiente, a música subindo (taiko audível) e os passos;
  - a tabela de acerto por modelo.
  - Sai sem vazamento.
- O gerador decodifica cada .ogg e acusa:
  - **corte** (pico ≥ 0,999): o teto é −2 dBFS antes do Vorbis e ele reencodifica mais baixo se o
    codec passar de 0,97;
  - **emenda** nos laços.
  - Medido no .ogg decodificado, o salto fim→início fica abaixo do percentil 99 da diferença entre
    amostras vizinhas do próprio arquivo, em todos os laços (sem clique).
- **Laços sem emenda**:
  - ruído (floresta, névoa, fogo, enxame): fade cruzado de potência igual da cauda sobre o início
    (3 s nos ambientes, 0,8 s nos perigos);
  - música: frequências ajustadas para ciclos inteiros em 19,2 s, filtros em regime (o gerador faz
    2 ciclos e guarda o segundo), e a reverberação do taiko volta circularmente para o início.
- **Evidências:**
  - `production/qa/evidence/som-amostras.mp3` (todos os sons em sequência, laços cortados em 8 s, ~4 min);
  - espectrogramas `som-espada.png`, `som-corpo.png`, `som-passos.png`, `som-criaturas.png`,
    `som-perigos.png`, `som-interface.png`, `som-ambiente.png` e `som-musica.png`.
- **Tamanho:** 132 .ogg somam **2,75 MB** (efeitos ~1,1 MB mono q2; ambiente e música ~1,6 MB
  estéreo q3), abaixo do teto de 6 MB.

## 7. Limites da síntese procedural (onde está fraco)

- **Vozes (grunhido do herói, javali, urso)**: fonte glotal + 3–4 formantes soa «sintético» de
  perto. O urso e o javali passam por estarem saturados e curtos. O grunhido do herói fica baixo,
  debaixo do baque, de propósito. É o primeiro candidato a troca por gravação própria (voz de
  ator, nossa).
- **Uivo do lobo**: bom à distância (com eco). De perto falta o ar irregular de um animal real.
- **Enxame**: o zumbido de 28 vozes vira quase uma banda de ruído; funciona como laço 3D, mas não
  tem «abelhas individuais» passando.
- **Fogo**: um pouco chiado no agudo (bom em fone, ok no alto-falante do celular).
- **Pássaros**: sintéticos e poucos tipos (3 cantos). Bastam como textura distante; de perto
  denunciam.
- **Sininhos**: os parciais mais altos chegam a ~19 kHz, inaudíveis no celular; o corpo do som
  está em 2,3–3,5 kHz.
- Nada foi ouvido em alto-falante de celular real: o balanço de volumes foi feito por RMS (janela
  de 50 ms) e pelos espectrogramas. **Pendente:** passada de ouvido no aparelho, ajustando só o
  `volume_db` em `eventos.json`.
