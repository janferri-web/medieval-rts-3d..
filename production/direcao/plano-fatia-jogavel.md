# Plano — Fatia Jogável da Missão 1 (celular)

Aprovado pelo usuário em 19/12/2026. Substitui as prioridades anteriores do quadro (`tarefas.md`) até a fatia ficar pronta.
As regras de cada agente estão em `production/direcao/regras-agentes.md`.

## 1. Decisões

1. **Escopo da Missão 1 congelado.** O BRIEF (`design/missao1/BRIEF.md`) não recebe conteúdo novo até a fatia rodar no celular do usuário.
   - Não entram: zonas novas além das 2 da fatia, ciclo do dia, mais criaturas e golpes fora da lista abaixo.
   - O que já foi pedido fica guardado para depois da fatia. Nada é descartado.
2. **Meta curta: a Fatia Jogável.** É um APK que o usuário instala e joga. A opinião dele é o critério final de pronto, junto com os testes.
3. **Ordem de prioridade:** desempenho, depois funcionar, depois combate legível e só então beleza.

## 2. O que entra na fatia

| Item | Conteúdo |
|---|---|
| Mapa | A Mata Sem Volta abrindo na cena, com 2 zonas completas: **orla de bambu** (início) e **mata velha** (labirinto), da largada até 2 Pedras de Descanso. A Torre Final pode ficar provisória no fim do trecho. |
| Inimigos | Lobos (matilha), 1 javali, guerreiros de outros clãs (2 tipos) e **2 postos de Mortos da Mata**. |
| Herói | O combo do □ com variações que não se repetem, a esquiva, o aparo e os golpes N19 / N20 / N22. |
| Inimigos (golpes) | E1, E2 (mira), E4, E5 e E6, todos com aviso legível (tabela única do §2.9.6). |
| Reações | Golpe de frente e de costas, golpe pesado, guarda quebrada, queda e morte, para todos. |
| Câmera | Sem entrar em troncos e raízes, com o alvo sempre visível. |
| Som mínimo | Golpes, aparo, passos, dor e morte, mais um ambiente da mata. Usa o que já existe em `audio/`, sem retrabalho. |
| Céu | Um horário fixo (manhã). O ciclo do dia fica para depois. |
| Desempenho | 30 fps estáveis, ≤ 200 draw calls, ≤ 400 mil polígonos, ≤ 150 MB de memória de vídeo, ≤ 1 GB de RAM e APK ≤ 150 MB. Preset de qualidade baixa/média/alta e painel de medição escondido. |

## 3. Etapas e donos

### Etapa A — Base sólida (agora)
| # | Tarefa | Dono | Pronto quando |
|---|---|---|---|
| A1 | Plano do celular (diagnóstico medido e ordem de cortes) | Testador | `production/qa/plano-celular.md` entregue e revisado pelo Diretor |
| A2 | A cena abre a Mata Sem Volta e os bugs B1/B3 estão corrigidos | Mapa | Testes passando; o robô chega ao fim; capturas |
| A3 | Golpes da fatia na sim, com aviso e teste | Mestre de Combate | Testes passando; nomes dos campos e tempos entregues ao Animador |
| A4 | Modelo e animações dos Mortos da Mata e das reações | Animador | Tiras de quadros; importação sem erro |
| A5 | Limpar o trabalho parado de Som e Cena: o que fica é salvo, o que sai vai como lista para o usuário aprovar | Testador | Árvore do projeto sem mudanças órfãs |

### Etapa B — Leve no celular
| # | Tarefa | Dono | Pronto quando |
|---|---|---|---|
| B1 | Cortes do plano: vegetação em blocos, árvores distantes como imagem, capim só perto, luzes e sombras, LOD dos personagens, texturas comprimidas | Testador (motor) + Mapa (cenário) + Animador (LOD) | Métricas dentro do orçamento nas 2 zonas, com capturas de antes e depois |
| B2 | Preset de qualidade, limite de 30 fps e painel de medição | Testador | Funciona no APK |
| B3 | Paredes do labirinto baratas (MAP-06) | Mapa | Dentro do orçamento |

### Etapa C — Combate junto na tela
| # | Tarefa | Dono | Pronto quando |
|---|---|---|---|
| C1 | Ligar variação/situação → clipe e reações → clipe na cena | Testador (integração) | Vídeo de 1 min de luta |
| C2 | Golpe e animação batendo no mesmo tempo, com os avisos visíveis | Animador + Mestre de Combate | O Diretor aprova o vídeo |
| C3 | Câmera no combate | Testador | Sem atravessar troncos e raízes no trecho da fatia |
| C4 | Som mínimo ligado (usando o que existe) | Testador | Golpes, aparo, passos e ambiente tocando |

### Etapa D — Fatia na mão do usuário
| # | Tarefa | Dono | Pronto quando |
|---|---|---|---|
| D1 | APK da fatia, vídeo da jogada e auditoria 2 do Diretor | Testador + Diretor | APTO do Diretor |
| D2 | **O usuário instala e joga no celular dele** | Usuário | O feedback dele vira a lista da próxima rodada |
| D3 | Depois da fatia: descongelar o escopo em ordem (zonas restantes → ciclo do dia → mais criaturas → resto do conteúdo) | Diretor + sessão principal | Decisão do usuário |

## 4. Como acompanhar
- Cada entrega passa por: testes passando → conferência da sessão principal → APTO/NÃO APTO do Diretor → commit.
- O usuário recebe um resumo curto quando cada etapa fecha.
- **Custo:** agentes que só rodam testes ou exportam podem usar o Sonnet 5.5, se o usuário pedir. Nenhum agente novo é criado sem necessidade.

## 5. Pendências do usuário
- Modelo do celular dele, para servir de aparelho-alvo. Até lá, a referência é um Android intermediário (GPU Adreno 610 / Mali-G57, 4 GB).
- Aprovar a lista do que sai do trabalho parado de Som e Cena (Etapa A5).
