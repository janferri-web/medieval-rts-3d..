# Análise de estágio do projeto

**Data**: 2026-12-19
**Estágio**: Concept (configurado) — Production (observado)
**Confiança do estágio**: CONCERNS — o estágio configurado e o observado divergem
**Escopo da análise**: Projeto inteiro (Lâmina — Jornada Samurai, porte para Godot em `lamina-godot/`)

## Visão geral de completude
- **Design: ~10%.** Há 0 GDDs em `design/gdd/`. O design existe, mas fora do formato do estúdio: `coroas/LAMINA-JOGO.md`, `coroas/JORNADA.md` e `coroas/PROGRESSO.md`, além do código do jogo web, descrevem o combate, a jornada, os chefes e a região.
- **Código: ~15% do porte.**
  - Há 16 arquivos de código próprios em `lamina-godot/` (12 `.gd`, ~1500 linhas, mais as ferramentas `.mjs`, `.cjs` e `.sh`).
  - Já portados para GDScript: os dados da simulação (`sim/`), a entrada (`game/entrada.gd`) e o terreno Terrain3D (`game/terreno.gd`).
  - O núcleo da simulação, a cena, a câmera, o HUD e a navegação estão em andamento.
  - O jogo de referência em `coroas/` está completo e jogável no navegador.
- **Arquitetura: ~5%.** Há 0 ADRs. As decisões estão em `lamina-godot/docs/ARQUITETURA.md` e `FORMATO-DADOS.md`, mas não como ADRs: Godot 4.8, renderizador Compatibility, Terrain3D, Voxel Tools, Jolt e dados exportados do JS.
- **Produção: 0%.** Não há sprints, marcos nem histórias. O acompanhamento é feito em `coroas/PROGRESSO.md`.
- **Testes: 0%.** Não há testes em `lamina-godot/tests/` e o runner (GdUnit4) não está configurado. Os testes de paridade com o JS estão planejados.

## Justificativa da classificação
**Estágio configurado**: `Concept` (`project.stage` em `project.yaml` e `production/stage.txt`, gravado pelo `/start`).

**Estágio observado**: `Production`.
- O motor está configurado: Godot 4.8 está fixado e o export Android foi testado (APK gerado).
- A raiz de código `lamina-godot/` tem 10 ou mais arquivos-fonte, em desenvolvimento ativo.

**Por que divergem**: o projeto nasceu no jogo web (`coroas/`), então design e protótipo estão fora do fluxo do estúdio. O estágio configurado reflete os documentos do estúdio (nenhum ainda); o observado reflete o código. Não é preciso avançar o estágio à força: os gates (`/gate-check`) vão exigir os documentos que faltam.

## Lacunas identificadas
1. **Não há GDDs para sistemas já construídos** (combate, postura, chefes, jornada, inventário). O design está nos `.md` do `coroas/` e no código JS.
   - Decisão tomada: reconstruir a partir do código, com `/reverse-document`.
2. **Não há conceito nem índice de sistemas** (`design/gdd/game-concept.md`, `systems-index.md`).
   - Pergunta: o conceito do `LAMINA-JOGO.md` continua valendo como está?
3. **Não há ADRs** para as decisões de fundação: motor, renderizador Compatibility (o Terrain3D cai no Vulkan do contêiner), formato dos dados da região e paridade da simulação com o JS.
4. **Não há framework de testes.** A paridade com o JS é o contrato principal do porte e ainda não tem teste automatizado.
5. **Não há planejamento de produção.**
   - Pergunta: seguir com `coroas/PROGRESSO.md` ou migrar para sprints do estúdio?

## Próximos passos recomendados
1. `/reverse-document design lamina-godot/sim`: GDDs do combate e da jornada a partir do código.
2. `/map-systems`: índice de sistemas e ordem de dependências.
3. `/architecture-decision retrofit`: ADRs de motor, renderizador, terreno, voxel, física e pipeline de dados.
4. `/test-setup`: GdUnit4 e CI, com os testes de paridade com o JS.
5. Depois, `/gate-check` para alinhar o estágio configurado com o real.

## Skills de acompanhamento
- `/reverse-document design lamina-godot/sim` e `/reverse-document design lamina-godot/game`
- `/map-systems`
- `/architecture-decision retrofit`
- `/test-setup`
- `/sprint-plan` (quando houver épicos e histórias)

## Apêndice: contagem de arquivos

```
design/
  gdd/           0 arquivos
  narrative/     0 arquivos
  levels/        0 arquivos

lamina-godot/    (raiz de código, Godot)
  game/          3 arquivos (entrada.gd, terreno.gd, main.tscn)
  sim/           9 arquivos (dados da simulação, util)
  tools/         4 arquivos (preparar.sh, exportadores, trace)
  docs/          2 arquivos (ARQUITETURA.md, FORMATO-DADOS.md)
  data/          1 região (floresta-node)

docs/
  architecture/  0 ADRs

production/
  sprints/       0 planos
  milestones/    0 definições

lamina-godot/tests/  0 arquivos de teste
prototypes/          0 pastas (o protótipo de referência é coroas/lamina.html)
```

*Gerado por `/project-stage-detect`*
