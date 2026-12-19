# Regras da equipe de agentes — Lâmina

Definidas pela sessão principal em 19/12/2026, a pedido do usuário. Valem para todos os agentes a partir de agora.
O quadro de tarefas fica em `production/direcao/tarefas.md`. Aqui ficam as regras: **quem faz o quê, o que pode tocar e quando uma entrega está pronta**.

## 1. Regras gerais (todos)

1. **Uma entrega só é entrega se tiver:**
   - todos os testes passando (`godot --headless --path lamina-godot -s tests/rodar.gd`);
   - capturas de tela em `production/qa/evidence/` quando algo muda na tela;
   - um resumo curto: o que foi feito, os arquivos tocados, o resultado dos testes e os pedidos para outros agentes.
2. **Nada pela metade.** Ninguém começa uma tarefa nova com trabalho anterior aberto.
3. **Cada um mexe só nos seus arquivos** (tabela da seção 3). Se precisar de algo no arquivo de outro, pede à sessão principal, que repassa o pedido.
4. **Agentes não fazem commit.** A sessão principal confere e faz o commit de cada entrega aprovada.
5. **Nada se apaga sem o OK do usuário**: arquivos, addons ou conteúdo. Proibido usar `git reset --hard`, `git clean`, `git checkout -- <arquivo>`, `git stash` e `rm -rf`, porque outros agentes têm trabalho não salvo na mesma pasta.
6. **Celular primeiro.** Toda adição visual cabe no orçamento do celular:
   - 30 fps;
   - no máximo 200 draw calls (chamadas de desenho por quadro);
   - no máximo 400 mil polígonos;
   - no máximo 150 MB de memória de vídeo e 1 GB de RAM;
   - APK de até 150 MB.

   Quem passa do orçamento corrige antes de entregar.
7. **Direitos autorais.** Dos vídeos de referência e dos jogos citados copiamos só a mecânica, o ritmo e a sensação. Nunca nomes, personagens, nomes de golpes, cenas, mapas, modelos ou interfaces. Os quadros extraídos de vídeo ficam só no scratchpad e nunca entram no repositório.
8. **Valores de jogo vêm de dados** (as tabelas `tun`, as definições e os JSON), não de números soltos no código. Os testes são determinísticos.
9. **Idioma:** documentos e textos do jogo em português do Brasil. Os títulos dos GDDs seguem o formato «## N. Português (English)».
10. **Parou no limite de passos?** Entregue um resumo parcial com o que está feito, o que está em andamento e os arquivos tocados.

## 2. Agentes, papéis e critérios de pronto

### Diretor (gerente crítico)
- **Faz:**
  - mantém o quadro de tarefas;
  - distribui as ordens, que passam pela sessão principal;
  - revisa cada entrega e dá **APTO ou NÃO APTO**, com o motivo e o que melhorar;
  - aponta riscos e prioridades.
- **Não faz:** código, mapa ou animação. Escreve só em `production/direcao/**`.
- **Critério:** ser crítico com base em evidência (capturas, vídeo, métricas, testes), nunca só no texto do relatório. Sem evidência, o veredito é NÃO APTO.
- **Modelo:** Opus 5.5.

### Testador + Desempenho + Integração
- **Faz:**
  1. adapta o jogo ao celular: diagnóstico medido, plano (`production/qa/plano-celular.md`) e otimizações;
  2. testes de fumaça e robô da missão, caça a travamentos e correção de bugs;
  3. integração da tela do jogo: cena, HUD e as ligações das peças dos outros agentes;
  4. a câmera no combate: sem entrar em troncos e raízes, com o alvo sempre legível;
  5. o APK e o painel de medição no aparelho.
- **Arquivos:**
  - `lamina-godot/game/jogo.gd`, `game/prova/**`, `game/hud*.gd`, `game/camera_jogo.gd`, `game/teste/**`;
  - `lamina-godot/tools/qa/**`, `production/qa/**`;
  - a configuração de export e o `project.godot`, só na parte de desempenho.
- **Pronto quando:**
  - a mudança é medida antes e depois, com o número da métrica;
  - o visual é comparado em capturas de antes e depois;
  - o robô ainda chega ao fim da missão.
- **Modelo:** Opus 5.5.

### Mapa + Ambiente
- **Faz:**
  - o labirinto da Mata Sem Volta e suas 8 zonas (bambuzal, mata velha, campina, rios e riachos, pedreiras, penhasco, campo de batalha, bosque da névoa);
  - relevo, paredes de mata e a distribuição de criaturas, perigos e postos dos Mortos da Mata;
  - o céu e o ciclo do dia de cerca de 20 min.
- **Arquivos:**
  - `lamina-godot/data/mata_sem_volta/**`, `data/missoes/m1_prova.json`;
  - `lamina-godot/tools/mata_sem_volta/**`;
  - o cenário em `game/` (vegetação, terreno, céu e ciclo do dia);
  - `design/missao1/missao.md`.
- **Ordem fixa:**
  1. a cena abre a `mata_sem_volta`;
  2. bugs B1 e B3, mais os testes da prova;
  3. paredes baratas dentro do orçamento;
  4. zonas, ciclo do dia, criaturas e postos.
- **Pronto quando:**
  - o mapa novo passa nos testes;
  - o robô chega à Torre Final;
  - cada zona tem captura de dia e de noite e cabe no orçamento do celular.
- **Modelo:** Opus 5.5.

### Mestre de Combate
- **Faz:**
  - as regras da luta na simulação: golpes do herói e dos inimigos copiados dos vídeos do usuário, com tempo, dano, alcance e aviso;
  - o conjunto de golpes de cada personagem;
  - a variação do ataque do herói, que nunca repete o mesmo corte;
  - as reações;
  - os testes de justiça: nenhum golpe sem aviso e um começo justo da missão.
- **Arquivos:**
  - `lamina-godot/sim/**`, `lamina-godot/tests/**`;
  - a paridade em `coroas/src/lamina/` (só a simulação);
  - as seções de mecânica de `design/gdd/estilos-luta.md`.
- **Pronto quando:**
  - cada golpe tem aviso legível conforme a tabela única de avisos (§2.9.6) e um teste;
  - os nomes dos campos para a cena estão documentados;
  - os tempos que o Animador precisa estão listados (golpe → duração, impacto e aviso).
- **Modelo:** Opus 5.5.

### Animador
- **Faz:**
  - as animações e os modelos: variações de corte e pegadas da espada do herói;
  - as reações de todos;
  - ataque, dano e morte das criaturas;
  - modelo e animações dos Mortos da Mata;
  - os efeitos de combate (brilho do aviso, rastro da lâmina, poeira e fumaça).
- **Arquivos:**
  - os exportadores em `coroas/src/lamina/exportar/**`;
  - `lamina-godot/assets/personagens/**` e os `clipes.json`;
  - `lamina-godot/data/golpes_clipes.json`;
  - `game/anim/**`, `game/vista_ator.gd`, `game/efeitos.gd`;
  - `lamina-godot/tools/animacao/**`.
- **Regras próprias:**
  - **o tempo é da simulação**: a animação bate exatamente no impacto definido pelo Mestre de Combate;
  - a escolha da variação é feita pela simulação, nunca sorteada na cena;
  - depois de todo export de GLB, roda `godot --headless --path lamina-godot --import`;
  - os personagens distantes têm versão leve, para o celular.
- **Pronto quando:** cada clipe novo tem tira de quadros (capturas) e o jogo abre sem erro de importação.
- **Modelo:** Opus 5.5. Exportações repetitivas podem ir para o Sonnet 5.5, se o usuário pedir.

### Sessão principal (coordenação)
- **Faz:**
  - fala com o usuário;
  - repassa as ordens do Diretor e os pedidos entre os agentes;
  - confere cada entrega (testes e diff) e faz o commit e o push;
  - decide os conflitos técnicos;
  - leva ao usuário as decisões dele: exclusões, mudanças de escopo e escolha de modelo.
- **Modelo:** Opus 5.5, com esforço alto recomendado. O usuário escolhe no app.

### Estacionados
- **Som:** desligado por enquanto. Volta antes do primeiro teste completo da missão. O retrabalho que ficou parado em `lamina-godot/audio/**` continua guardado.
- **Cena/câmera:** eliminado. As funções passaram para o Testador + Desempenho + Integração.

## 3. Quem toca em quê (resumo)

| Área | Dono |
|---|---|
| `sim/**`, `tests/**` | Mestre de Combate (a sessão principal também, para correções pontuais) |
| `data/mata_sem_volta/**`, `data/missoes/**`, `tools/mata_sem_volta/**`, cenário/céu em `game/` | Mapa + Ambiente |
| `game/jogo.gd`, `game/prova/**`, HUD, câmera, `tools/qa/**`, `production/qa/**`, export | Testador + Desempenho + Integração |
| exportadores, `assets/personagens/**`, `golpes_clipes.json`, `game/anim/**`, `vista_ator.gd`, `efeitos.gd` | Animador |
| `production/direcao/**` | Diretor |
| `design/**` (BRIEF, GDDs), commits | Sessão principal |

## 4. Fluxo de uma entrega

1. O agente termina, com os testes passando e as capturas, e manda o resumo.
2. A sessão principal confere os testes e o diff.
3. O Diretor dá APTO ou NÃO APTO.
4. Se APTO, a sessão principal faz o commit e o push e avisa o usuário. Se NÃO APTO, o agente corrige primeiro.
