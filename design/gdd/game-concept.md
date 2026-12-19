---
status: draft
date: 2026-12-19
author: game-designer (Claude)
approved-by: pendente
---

# Conceito do jogo — Lâmina: Jornada Samurai

## Em uma frase

Um samurai que começa só com a espada e sem nenhuma técnica atravessa cinco regiões de um Japão
feudal inventado e vence grupos de inimigos e chefes num combate de espada exigente. Pelo caminho, ele
colhe materiais e pergaminhos, treina com o velho Mestre Rokan, ganha um arco e desperta a
**Essência**, a energia que todos têm e poucos sabem usar. Assim forma o próprio estilo entre a
**espada**, o **arco** e os **Caminhos elementais**. Tudo isso no celular, na
horizontal, em partidas de 15 a 30 minutos.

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
| **2. Caminho próprio** | o jogador escolhe quem o herói é: lâmina, arco, elementos ou a mistura | pergaminhos que liberam técnicas e treinos curtos com o mestre que as ensinam; pontos que **não** bastam para tudo (24 de 84); 3 espaços de técnica | árvore em que todo mundo termina igual |
| **3. A terra dá as armas** | o que se colhe e o que os inimigos deixam vira flecha, bomba e remédio | munição criada para as flechas especiais; mercador no santuário; perigos de cada fase que conversam com os elementos | forja, armadilhas, peso no inventário, criação sem fim |
| **4. Cabe no bolso** | sessões curtas, toque claro, nada de menus no meio da luta | santuário a cada ~6 min; salvar automático; cinto de um botão; seletor de flecha | botões demais na tela; perder 20 minutos ao morrer |

As referências (jogos de samurai, poderes elementais de anime) servem **só como conceito**. Não
usamos nomes, termos, gestos de mão, mapas, interfaces nem ícones delas.

## Ciclo principal

```
 Prólogo (pátio do dojo): o Mestre Rokan ensina o básico ──► Fase 1
        │
        ▼
 Mapa do Mundo ──► entra na fase pelo santuário
        ▲                     │
        │                     ▼
 fase seguinte         explora a região semiaberta (trilha, desvios, coleta)
 liberada                     │
        │                     ▼
        │              luta com os grupos (furtivo pelas costas ou de frente)
        │                     │
        │                     ▼
        │              pega materiais, moedas, pergaminhos, XP ──► sobe de nível (pontos)
        │                     │
        │                     ▼
        │              no santuário: medita (enche a Essência), cria flechas/bombas/remédios,
        │              compra e vende com o Mascate, faz o TREINO com o Mestre Rokan
        │              (ou a Suzu, no arco) para aprender e melhorar técnicas
        │                     │
        │                     ▼
        └──── vence ◄── chefe da fase (e mini-chefes nos desvios)
```

- **Minuto a minuto:** chegar perto de um grupo e escolher a abordagem: assassinato pelas costas,
  bomba de fumaça, flecha de gelo no grupo ou técnica de área. Depois, lutar e colher.
- **Sessão (15–30 min):** uma fase inteira, ou um trecho entre santuários (~6 min) quando o tempo é curto.
- **Longo prazo:** 5 fases. O herói começa com a espada e as ações de base. O arco chega na Fase 1,
  pela Suzu. A Essência desperta na Fase 1, na luta com o Mestre Ancestral. Depois vêm 15 técnicas
  elementais (3 por Caminho: básica, controle e suprema), 8 de arco e 8 de espada, com ranks 1–3 e
  nível até 20.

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
| Fases, Prólogo e Mapa do Mundo | `design/gdd/fases.md` |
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
| Chefes de fase | 4 prontos ou promovidos, mais 1 novo (ou a Vigília das Três Lâminas) |
| Técnicas | 8 de espada + 8 de arco + 15 de elementos = 31 (mais a Base) |
| Criação | 10 receitas e 12 materiais, mais o mercador |

## Riscos principais

1. **As regiões novas são caras.** Cada fase é uma região inteira. Para reduzir o risco, fazer primeiro
   a Fase 2, provando o caminho região → exportar → Godot.
2. **Toque e técnicas.** Três botões a mais na tela podem atrapalhar. Para reduzir o risco, testar em
   dois tamanhos de tela antes de fechar o layout.
3. **As técnicas podem apagar a espada.** Para evitar isso: `kChefe 0,7`, recargas e uma renda de
   Essência ligada aos cortes e aparos (`habilidades.md` H5).
