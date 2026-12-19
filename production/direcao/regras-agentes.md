# Regras da equipe — Lâmina (rev. 2, renovação de 2026-12-19)

> Substitui a rev. 1, que tinha 5 agentes de longa duração. Motivo: os erros abaixo, vistos nesta
> sessão. A rev. 1 está no histórico do git.

## 0. Os erros que não podem se repetir

| Erro visto | Causa | Regra nova |
|---|---|---|
| Agente parou no limite de turnos sem relatório (Mestre ×3, Sono ×2) | Tarefa grande e aberta; agente "vivo" por horas | **Ficha curta** (§2), com orçamento e "entregue parcial se faltar tempo" |
| Agente só leu e mediu, não implementou (Sono) | O prompt mandava descobrir *e* fazer | O Diretor faz o reconhecimento e põe `arquivo:linha` na ficha; leitura ≤ 5 chamadas |
| ~570 arquivos sem commit, com o trabalho de 4 agentes misturado | Ninguém fechava o trabalho | **Commit ao fim de cada ficha**, pelo Diretor, antes de abrir outra na mesma área |
| Um agente quebrou o teste de outro (mapa × combate) | Todos na mesma pasta e nos mesmos arquivos | No máximo **2 fichas em paralelo**, com **arquivos donos disjuntos**. Se tocarem a mesma área: `isolation: worktree`, ou uma depois da outra |
| Jogo trava, inimigos amontoados, som ruim: só o usuário descobriu, no fim | Muitas tarefas antes de qualquer teste no celular | **Rodada curta**: 2–3 fichas → APK → usuário testa → próxima rodada |
| Testes e medições lentos (robô de 90 s, medição de 15 min) | Tudo era testado na missão inteira (135 atores) | **Bosque de Treino** (90 × 90 m, ≤ 10 atores) é o mapa padrão de trabalho |
| Agentes param em ~20 turnos sem relatório (mesmo sem mensagem do Diretor) | Cada execução de agente tem limite de ~20 turnos; retomar dá mais ~20 | Ficha dimensionada para **≤ 15 turnos**, com "no turno 14 pare e entregue", comandos agrupados num só Bash; tarefa maior = 2 fichas em série. O Diretor não manda mensagem a agente em andamento |
| Muitos documentos longos | Cada agente escrevia o seu | Só 3 documentos vivos: **plano**, **quadro** e **regras** (este) |

## 1. A equipe

- **Diretor** (sessão principal):
  - escreve cada ficha e escolhe o modelo;
  - revisa o resultado e roda os testes ele mesmo, sem confiar no "passou";
  - faz o commit e monta o APK da rodada;
  - traduz o retorno do usuário em fichas;
  - propõe pôr ou tirar agentes.

  Não implementa sistemas grandes; faz consertos de até ~20 linhas.
- **Engenheiro Visual**: arte, animação, cenário, efeitos e peso no celular (malhas, texturas, LOD).
  - Dono de: `assets/`, `coroas/src/lamina/exportar/`, `tools/animacao/`, `game/vista_ator.gd` e shaders.
- **Engenheiro de Jogo**: regras do combate, inimigos, mapa, encontros e missões.
  - Dono de: `sim/`, `data/missoes/`, `data/mata_*`, `tools/mata_sem_volta/` e `game/prova/dados_prova.gd`.
- **Verificador**: testes, fluidez, trancos, bugs, medição, APK, câmera, HUD e integração da cena.
  - Dono de: `game/` (menos os arquivos acima), `tests/`, `tools/qa/`, `project.godot` e `export_presets.cfg`.

Cada papel é um **agente novo por ficha**, não um agente que vive a sessão inteira. O papel é o
conjunto de arquivos e o tipo de critério, não uma conversa longa.

## 2. A ficha (o prompt que o Diretor escreve)

Toda ficha tem estas partes, nesta ordem, e cabe numa tela:

1. **Objetivo**: uma frase, do ponto de vista do jogador ("no máximo 2 inimigos atacam por vez").
2. **Contexto**: o que já existe, com `arquivo:linha`, e o que o usuário disse, com as palavras dele.
3. **Faça**: passos só quando o caminho importa; senão, o agente decide.
4. **Não toque**: arquivos de outros donos nesta rodada.
5. **Pronto quando**: critérios checáveis, como um teste com nome, um número medido ou uma captura.
6. **Como verificar**: os comandos exatos (testes rápidos com filtro, captura em xvfb).
7. **Orçamento**: "leitura ≤ 5 chamadas"; "se faltar tempo, entregue o que está pronto e diga o resto".
8. **Relatório**: curto. Tem o que mudou para o jogador, os números antes → depois, os arquivos
   exatos, os testes e as pendências. Sem commit: o Diretor faz.

Proibições que vão em toda ficha:
- `git checkout -- <arq>`, `git stash`, `git reset`, `git clean`, `rm -rf` e `sudo`;
- apagar arquivos;
- parar processos que não são do próprio agente.

## 3. Modelo por ficha

| Ficha | Modelo |
|---|---|
| Dados, geração de mapa, ajuste de números, captura, exportar APK, testes simples | **Sonnet** |
| Combate e IA, diagnóstico de tranco ou bug, desempenho, revisão crítica | **Opus** |
| Só depois de 2 tentativas falhas de Opus no mesmo problema | **Fable** |

## 4. A rodada (ciclo com o usuário)

1. O Diretor escolhe **2–3 fichas** a partir do retorno do usuário, sem nada além do que ele vai testar.
2. As fichas rodam: ≤ 2 em paralelo, com donos disjuntos.
3. O Diretor revisa, roda `tools/entrega.sh` (testes rápidos + medição + APK) e faz os commits.
4. O APK vai para o usuário com **"o que testar nesta versão"**: 3–5 perguntas.
5. O usuário testa e responde, e o Diretor transforma a resposta nas fichas da próxima rodada.
6. Ao fim da rodada, o Diretor informa o **custo** (via `get_session`) e o que entrou.

Ideias novas que não são desta rodada vão para a lista **Depois** em `tarefas.md` (o quadro) e
não viram ficha.

## 5. Testes

- **Rápidos** (padrão, < 1 min): `godot --headless --path lamina-godot -s tests/rodar.gd -- <arquivo> [<teste>]`.
- **Lentos** (só na entrega do marco): os robôs da missão inteira, que são `test_json_real_v2`,
  `test_robo_da_prova_chega_ao_fim`, `test_jornada_robo_*` e `test_largada_justa_missao_inteira`.
- Regra: commitar uma ficha exige 0 falhas. Um teste que já falhava antes é registrado no quadro
  com dono; não é ignorado.

## 6. Orçamento do celular (porta automática)

Valores para o Bosque de Treino e a fatia, no modo celular, em p95:
- ≤ 200 draw calls;
- ≤ 400 mil primitivas;
- ≤ 150 MB de memória de vídeo;
- quadro ≤ 33 ms;
- 0 quadros > 100 ms depois da abertura.

`tools/entrega.sh` avisa quando passa do orçamento; com `ORCAMENTO=duro`, reprova a entrega.
