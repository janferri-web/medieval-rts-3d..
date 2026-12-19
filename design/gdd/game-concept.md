---
status: draft
date: 2026-12-19
author: game-designer (Claude)
approved-by: pendente
---

# Conceito do jogo — Lâmina: Jornada Samurai

## Em uma frase

Haruki, o filho da ama que todos chamam de «Pena Parada», abriu sem saber o portão por onde os
traidores tomaram a vila de Hinokura. Agora, só com uma espada, ele atravessa quatro regiões de um
Japão feudal inventado para vencer os aliados dos traidores, despertar a **Essência** (a energia que
todos têm e poucos sabem usar), aprender o **arco** e o **machado**, juntar informações e recrutar os
guerreiros espalhados do clã. No fim, lidera a invasão que retoma Hinokura, salva o irmão Sōta e
restaura o pacto dos dois clãs, e o excluído vira o **general dos Shirahane**. O combate de espada é
exigente, e o estilo de cada jogador se forma entre a lâmina, o arco, o machado e os Caminhos
elementais. Tudo no celular, na horizontal, em partidas de 15 a 30 minutos.

**A história em quatro linhas** (`design/narrative/roteiro.md`)
- Hinokura era governada por dois clãs, os Shirahane (guerreiros) e os Kuroha (escribas), pelo Pacto
  das Duas Asas. Os Corvos de Cinza, traidores Kuroha liderados por Haizumi, mataram os guerreiros
  Shirahane e prenderam o herdeiro Sōta. Os trabalhadores pagam sete sacas de cada dez.
- O Mestre Rokan fugiu com poucos sobreviventes e escolhe treinar Haruki, que ninguém quer.
- Em cada fase, um guerreiro que duvidava de Haruki passa a segui-lo; Rokan morre na Fase 4 e deixa o
  Último Pergaminho.
- Final único: Haruki corta a Marca de Haizumi, Sōta e a honesta Ume Kuroha voltam ao Assento das Duas
  Asas, e os guerreiros escolhem Haruki como general. Ele funda a Escola da Primavera, aberta a todos.

## Para quem e por quê

- **Para quem:** quem gosta de ação com espada e de ler o inimigo (aparo no instante, esquiva
  perfeita, postura), mas joga no celular, no ônibus ou antes de dormir.
- **O que falta no celular:** os jogos de ação no toque costumam ser automáticos ou rasos. Aqui o
  combate é de verdade: o herói vence porque o jogador leu o golpe, não porque apertou mais rápido.
- **Base pronta:** o combate, os 4 mini-chefes, os 3 chefes e a primeira região já existem no jogo web
  (`coroas/lamina.html`). O porte para Godot (`lamina-godot/`) mantém o mesmo comportamento.

## Pilares

| Pilar | Significa | Por isso, fazemos | Por isso, não fazemos |
|---|---|---|---|
| **1. O corte tem peso** | cada golpe tem tempo, alcance e resposta; ler o inimigo vale mais que reflexo puro | aparo, Clarão, postura, golpes vermelhos, pausa no impacto; todo tiro de arco cansa | combate de apertar sem parar; números que crescem até o inimigo não importar |
| **2. Caminho próprio** | o jogador escolhe quem o herói é: lâmina, arco, elementos ou a mistura | pergaminhos que liberam técnicas e treinos curtos com o mestre que as ensinam; pontos que **não** bastam para tudo (24 de 102); 3 espaços de técnica | árvore em que todo mundo termina igual |
| **3. A terra dá as armas** | o que se colhe e o que os inimigos deixam vira flecha, bomba e remédio | munição criada para as flechas especiais; mercador no santuário; perigos de cada fase que conversam com os elementos | forja, armadilhas, peso no inventário, criação sem fim |
| **4. Cabe no bolso** | sessões curtas, toque claro, nada de menus no meio da luta | santuário a cada ~6 min; salvar automático; cinto de um botão; seletor de flecha | botões demais na tela; perder 20 minutos ao morrer |

As referências (jogos de samurai, poderes elementais de anime) servem **só como conceito**. Não
usamos nomes, termos, gestos de mão, mapas, interfaces nem ícones delas.

## Ciclo principal

```
 Prólogo (pátio do clã, Hinokura): Rokan ensina o básico; a noite da traição ──► Fase 1
        │
        ▼
 Esconderijo (dojo) ◄──► Mapa do Mundo ──► entra na fase pelo santuário
 (recrutas, Planos, treino)    │
        ▲                     │
        │                     ▼
 fase seguinte         explora a região semiaberta (trilha, desvios, coleta)
 liberada                     │
        │                     ▼
        │              luta com os grupos (furtivo pelas costas ou de frente)
        │                     │
        │                     ▼
        │              pega materiais, moedas, pergaminhos, XP ──► sobe de nível (pontos)
        │              pega informações, liberta prisioneiros, ganha recrutas ──► Planos
        │              provas e chefes ──► sobe de posto (graduação, time de companheiros)
        │                     │
        │                     ▼
        │              no santuário: medita (enche a Essência), cria flechas/bombas/remédios,
        │              compra e vende com o Mascate, faz o TREINO com o Mestre Rokan
        │              (ou a Suzu, no arco) para aprender e melhorar técnicas
        │                     │
        │                     ▼
        └──── vence ◄── chefe da fase (e mini-chefes nos desvios)

 Fases 1–4 ──► conselho de guerra no esconderijo ──► Fase 5: a invasão de Hinokura (7 etapas),
               montada com os Planos e os recrutas ──► Haizumi ──► Haruki, general dos Shirahane
```

- **Minuto a minuto:** chegar perto de um grupo e escolher a abordagem: assassinato pelas costas,
  bomba de fumaça, flecha de gelo no grupo ou técnica de área. Depois, lutar e colher.
- **Sessão (15–30 min):** uma fase inteira, ou um trecho entre santuários (~6 min) quando o tempo é curto.
- **Longo prazo:** 5 fases. O herói começa com a espada e as ações de base. O arco chega na Fase 1,
  pela Suzu; o machado na Fase 2, por Iwao. A Essência desperta na Fase 1, na luta com o Mestre
  Ancestral. Depois vêm 20 técnicas elementais (4 por Caminho: básica, controle, suprema e
  canalização), 8 de arco, 8 de espada e 1 de machado, com ranks 1–3 e nível até 20. Em paralelo, os
  **postos** da hierarquia Shirahane liberam itens e o **time** de companheiros
  (`graduacao-companheiros.md`). Tudo converge na invasão da Fase 5, que fica mais fácil para quem
  juntou mais informações e recrutas (`planos-missoes.md`).

## Sistemas e documentos

| Sistema | Documento |
|---|---|
| Combate com espada e movimento | `design/gdd/combate.md` |
| Arco e estados elementais | `design/gdd/arco.md` |
| Adversários e chefes | `design/gdd/adversarios.md`, `design/gdd/chefes.md` |
| Equipamento e fôlego | `design/gdd/equipamento-folego.md` |
| Habilidades, níveis, Essência, treinos e Caminhos elementais | `design/gdd/habilidades.md` |
| Roteiro (como o herói aprende) | `design/narrative/roteiro.md` |
| Inventário, materiais, criação e mercador | `design/gdd/inventario-criacao.md` |
| Fases, Prólogo, esconderijo, Mapa do Mundo e a invasão | `design/gdd/fases.md` |
| Planos: informações, recrutas e missões | `design/gdd/planos-missoes.md` |
| Graduação (postos) e time de companheiros | `design/gdd/graduacao-companheiros.md` |
| Índice | `design/gdd/systems-index.md` |

## Plataforma

- **Android**, APK arm64, tela **horizontal**. O toque é o controle principal; o controle de console
  é opcional (botões no estilo do PS2). O teclado fica para os testes.
- **Motor:** Godot 4.8, renderizador Compatibility (GLES3), para rodar em celulares médios.
- **Meta técnica:** 30 quadros/s estáveis num celular intermediário; uma fase carrega em menos de 15 s.
- **Idioma:** português do Brasil.

## Tamanho do jogo

| Item | Quantidade |
|---|---|
| Fases | 5 (a 1ª já existe) |
| Tempo da campanha | ~3 h na primeira vez (Prólogo 6 min + F1 ~42 min + 4 × ~31 min); ~4,5 h para fazer tudo |
| Chefes de fase | 4 prontos ou promovidos, mais 3 novos na F5: Tadamasa, Sōta e Haizumi (este pode virar a Vigília das Três Lâminas) |
| Técnicas | 8 de espada + 8 de arco + 1 de machado + 20 de elementos = 37 (mais a Base) |
| Armas de classe | espada, arco e machado (troca pelo anel de armas) |
| Criação | 10 receitas e 12 materiais, mais o mercador |

## Riscos principais

1. **As regiões novas são caras.** Cada fase é uma região inteira. Para reduzir o risco, fazer primeiro
   a Fase 2, provando o caminho região → exportar → Godot.
2. **Toque e técnicas.** Três botões a mais na tela podem atrapalhar. Para reduzir o risco, testar em
   dois tamanhos de tela antes de fechar o layout.
3. **As técnicas podem apagar a espada.** Para evitar isso: `kChefe 0,7`, recargas e uma renda de
   Essência ligada aos cortes e aparos (`habilidades.md` H5).
