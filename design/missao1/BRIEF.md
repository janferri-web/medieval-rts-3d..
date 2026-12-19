# Missão 1 — «A Prova da Floresta» (brief canônico)

> Decisão do usuário (2026-12-19): em vez de detalhar o roteiro inteiro, fazer **só a primeira missão**
> e colocá-la em prática. Inspiração estrutural: o exame na floresta de um anime de ninjas
> (candidatos de vários clãs, floresta perigosa, chegar a um ponto final, vagas limitadas).
> **Adaptado, não copiado:** nada de pergaminhos-par, nomes, personagens ou cenas da obra.
> Este arquivo é o contrato entre as frentes. Mudanças nele passam pela sessão principal.

## 1. Lugar na história (canon Provisório)
- Premissa mantida: Hinokura caiu nas mãos dos Corvos de Cinza; Haruki, o excluído «Pena Parada», quer
  recuperar a vila e libertar o irmão Sōta, guiado pelo Mestre Rokan.
- Para ter **grau** (e com ele comandar guerreiros e ser ouvido pelos outros clãs), Rokan inscreve Haruki no
  **Exame das Asas**, organizado pela vila neutra **Tsujimachi** e aberto a candidatos de vários clãs.
- A 1ª prova é a **Prova da Floresta**, na Floresta dos Antigos: dezenas de candidatos entram por portões
  diferentes; **só os 6 primeiros a tocar o Sino do Topo passam** para a próxima prova.
- Haruki entra **só com a espada**, sem técnicas e sem Essência desperta (sem arco).
- Gancho: um dos candidatos é espião dos Corvos de Cinza (revelado no fim da missão).

## 2. Regras da prova (o que o jogador entende)
- Objetivo: chegar ao **Sino do Topo** (o santuário/dojo no extremo norte da Floresta).
- Três **Marcos** (torii com lanterna) no caminho precisam ser tocados em ordem — botão Usar. Cada marco
  aceso é também **ponto de retorno** se Haruki cair.
- **Vagas:** 6. O HUD mostra 6 penas no topo; cada candidato que toca o sino apaga uma pena. Nenhum texto.
- **Rivais correm de verdade:** cada rival tem um ritmo e um caminho. Vencer um rival (postura quebrada +
  finalização, ou vida a zero) o **elimina da prova** (ele fica sentado, vivo): uma vaga a menos disputada.
- Se as 6 vagas acabam antes de Haruki chegar: a prova falha → volta ao último marco, rivais reposicionados
  (sem perder itens). Ajustado para que o jogador médio chegue entre o 3º e o 6º lugar.
- **Vale morte** (decisão do usuário, 2026-12-19): o exame não protege ninguém. Candidatos genéricos,
  monstros e infiltrados morrem normalmente. Os **rivais nomeados** que a história precisa depois (Jun, Reiko,
  Daigo) **se rendem** ao perder (ajoelham e saem da prova); os outros nomeados podem morrer.
- **Ninguém do clã Shirahane** entre os oponentes: todos os candidatos que Haruki enfrenta são de outros clãs.

## 3. Elenco (ids fixos — a narrativa dá falas e detalhes)
| id | Nome | Clã | Estilo de luta (modelo base) | Papel |
|---|---|---|---|---|
| `rv.jun` | Jun Shiose | Shiose | duas lâminas curtas, rápido (`shinobi`) | rival → amigo; chega junto com Haruki |
| `rv.akane` | Akane Yamabe | Yamabe | arco + faca, emboscada silenciosa (`arqueiro`) | testa a furtividade |
| `rv.daigo` | Daigo Somaya | Somaya | machado pesado, quebra guarda (`brutamontes`) | primo de Iwao; força bruta honesta |
| `rv.reiko` | Reiko Himuro | Himuro | katana fria, aparo perfeito (`samurai`) | a favorita do exame |
| `rv.tetsu` | Tetsu Kanaya | Kanaya | lança, alcance (`lanceiro`) | arrogante, zomba do Pena Parada |
| `rv.mizuchi` | «Mizuchi» (diz ser Hasunuma) | espião dos Corvos | ninja, fumaça, golpe baixo (`shinobi`, cor cinza) | o infiltrado |
| `rv.sango` | Sango Hasunuma | Hasunuma | emboscada saindo da água, foice curta (`shinobi`) | ataca no rio |
| `rv.ren` | Ren Tōmori | Tōmori | lanterna e cajado, luta na névoa (`sohei`) | sombrio, guarda lembranças |
| `rv.gorou` | Gorou Iwafune | Iwafune | escudo grande e maça, não cai (`samurai` + escudo) | muralha; quebrar com chute/pesado |
| `rv.hotaru` | Hotaru Hibana | Hibana | bombas de fogo e espada curta (`arqueiro`) | incendeia capim |
| `cd.*` | candidatos genéricos | Yamabe, Somaya, Hasunuma, Tōmori, Hibana, Iwafune, Shiose, Kanaya, Himuro, Kuroha (nunca Shirahane) | `ronin`, `soldado`, `lanceiro`, `lanceiroBandido`, `sohei`, `arqueiro`, `shinobi`, `bruto` com cores do clã | **20–28**, em duplas e trios por clã, alguns emboscam, alguns brigam entre si |

Monstros (modelos novos): `mo.lobo` Lobo Cinzento (matilha de 3–5, cerca e morde), `mo.javali` Javali de Musgo
(investida em linha, mini-chefe), `mo.urso` Urso de Cicatriz (grande, golpe de pata que derruba, em pé
ruge e atordoa; 2º mini-chefe, perto do 3º marco), `mo.cobra` Víbora do Capim (pequena, escondida no capim
alto, mordida envenena). Infiltrados: `ashigaru` dos Corvos escondidos perto do 3º marco.

## 4. Perigos e obstáculos
- Travessia: rio com troncos à deriva (pular), ponte de corda quebrada (desvio pelo riacho), barranco (muro baixo).
- Armadilhas deixadas por candidatos: fio com sininhos (acorda o grupo próximo), **estacas no fosso** coberto
  de folhas (dano e derruba), **rede** que prende 2 s (inimigos próximos atacam), **tora presa por corda** que
  balança na trilha (vermelho: esquivar).
- Natureza: **pedras rolando** no barranco (aviso de poeira e som, vermelho), **lamaçal** (anda a 50%, sem
  esquiva), **vespeiro** (tocar ou acertar solta um enxame: dano por segundo até sair da área ou entrar na água),
  **névoa venenosa** num vale baixo (envenena devagar; respirar fora ou remédio), **capim em chamas** quando
  Hotaru ou uma bomba acerta capim seco (fogo se espalha devagar).
- Névoa do vale (visão curta: inimigos só aparecem a 12 m).

## 5. Arquivos e donos
| Frente | Dono | Arquivos |
|---|---|---|
| Narrativa | writer | `design/missao1/roteiro.md`, `lamina-godot/data/dialogos/m1.json` |
| Desenho da missão | level/systems | `design/missao1/missao.md` (GDD), `lamina-godot/data/missoes/m1_prova.json` |
| Simulação e IA | ai-programmer | `lamina-godot/sim/jornada/prova.gd`, `lamina-godot/sim/jornada/cerebros_prova.gd`, `tests/test_prova.gd` |
| Monstros e rivais (arte) | technical-artist | `coroas/src/lamina/exportar/monstros.js`, `lamina-godot/assets/personagens/monstros/`, variantes de cor em `lamina-godot/data/visual_rivais.json` |
| Cena e HUD | gameplay | `lamina-godot/game/**` |
| Visual do mapa | technical-artist (já rodando) | `assets/cenario/**`, `data/floresta/ambiente.json` |

## 6. Contrato de dados `data/missoes/m1_prova.json` (o desenho preenche; a sim e a cena leem)
```json
{
  "id": "m1.prova",
  "regiao": "floresta",
  "vagas": 6,
  "inicio": {"x": 0, "z": -190, "yaw": 0},
  "marcos": [{"id": "marco1", "x": 0, "z": 0, "r": 3}],
  "sino": {"x": 22, "z": 188, "r": 4},
  "rivais": [{"id": "rv.jun", "modelo": "shinobi", "clan": "shiose", "rota": [[0,0]], "ritmo": 1.0,
              "largada": 0, "luta": {"vida": 300, "postura": 150}, "encontraHaruki": "marco2"}],
  "candidatos": [{"id": "cd.1", "modelo": "ronin", "clan": "yamabe", "x": 0, "z": 0, "rota": [[0,0]], "ritmo": 0.9}],
  "monstros": [{"id": "mo.lobos1", "tipo": "lobo", "n": 3, "x": 0, "z": 0, "r": 18}],
  "obstaculos": [{"tipo": "fioSino", "x": 0, "z": 0, "rot": 0, "acorda": "grupoX"}],
  "infiltrados": [{"id": "in.cinza1", "modelo": "ashigaru", "n": 3, "x": 0, "z": 0}],
  "cenas": {"abertura": "m1.abertura", "marco1": "m1.marco1", "fim": "m1.fim", "falha": "m1.falha"}
}
```
- Tempo de chegada de um rival sem interferência: `t = comprimento(rota) / (velBase × ritmo)` + paradas.
- Coordenadas no espaço de `data/floresta/regiao.json` (x leste, z norte; início no sul, z ≈ −190; sino ≈ dojo).

## 7. Regras do projeto que valem para todos
Português do Brasil · nenhum texto durante o combate · falas ≤ 120 caracteres · Android horizontal com toque ·
valores em dados · nenhum agente faz commit (a sessão principal faz) · não editar arquivos de outra frente.

## 8. Conflitos com o cânone antigo (decididos pela sessão principal, 2026-12-19)
A Missão 1 é o começo jogável e **prevalece** sobre `roteiro.md`/`personagens.md` onde conflitam:
- Existe exame de promoção (Exame das Asas, do grêmio de Tsujimachi). Rokan **indica** o aluno; o grêmio aplica
  a prova e concede o grau Pena. O «Canto da Areia» da F3 deixa de ser a cena que une Haruki e Jun.
- Tsujimachi aparece já no começo (portão do exame); continua sendo o hub neutro.
- Jun luta com **duas lâminas curtas** (vale o BRIEF).
- **Daigo Somaya** é o rival do exame. O lenhador preso da F1 antiga (pai de Nao) passa a se chamar **Tobei Somaya**.
- Gatilhos de cena da M1: `inicioMissao`, `tocarMarco`, `encontroRival`, `tocarSino`, `falhaProva`; ids de trecho
  (`trechoMarcoN`) = campo `encontraHaruki` de `m1_prova.json`.
- Examinadora: Kaya Tsumugi. Próxima prova: «Prova do Círculo». Mizuchi ataca Jun no sino. (Provisório.)
