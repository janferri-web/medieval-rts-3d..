# As 10 melhorias — lista de entregas

Atualizada ao fim de cada etapa. Os valores de equilíbrio estão em
`src/config/melhorias.js`. Estados: **implementado** (código pronto),
**verificado** (testes executados e aprovados), **pendente**.

| # | Melhoria | Estado | Testes |
|---|----------|--------|--------|
| — | Técnicas novas: Dragão d'água, Mão do deserto e Investida relâmpago (substituem Salto, Escudo de areia e Flecha venenosa) | implementado · verificado | `test/selos.js`, `test/impulso.js`, `test/vinculo.js`, `test/selosFX.py`, `test/selosUI.py`, `test/tecnicasNovas.py` (capturas em `verificacao/tecnicas`) |
| 1 | Marchas militares do rei | implementado · verificado | `test/melhorias.js`, `test/coroa.js`, `test/bateria.js` |
| 2 | Escolta tática e formações | implementado · verificado | `test/escolta.js`, `test/escoltaUI.py` (capturas em `verificacao/escolta`) |
| 3 | IA dos heróis adversários | pendente | |
| 4 | Especializações no nível 7 | pendente | |
| 5 | Visão e reconhecimento | pendente | |
| 6 | Recompensa pela cabeça do herói | pendente | |
| 7 | Varkor e a disputa pelo Coração | pendente | |
| 8 | Retorno voluntário à base | pendente | |
| 9 | Renascimento por nível | pendente | |
| 10 | Carreira permanente e conquistas | pendente | |

## 1. Marchas do rei

- Estrada, objetivo e tropas reais; guarnição mínima mantida; o socorro de
  emergência é separado das ofensivas; um soldado nunca está em duas funções.
- Preparação (20 s), partida, cancelamento e desvio para a praça quando há
  invasão. Bandeira no minimapa com destino, número e contagem; aviso curto
  "Norte • 8 soldados • 20 s". Tocar a bandeira acompanha a coluna; o
  analógico cancela o acompanhamento.
- A ficha da escolta mostra a reserva real e o efeito do pedido.

## 2. Escolta tática

- Toque curto em **Escolta** continua abrindo a ficha (até seis por tipo).
- **Segurar** abre o menu radial (semicírculo acima do botão); arrastar até a
  ordem e soltar confirma; voltar ao centro cancela. Mouse: mesmo gesto.
  Teclado: Z Proteger · X Focar · C Emboscar · V Recuar · B Manter.
- **Proteger**: formação em volta do herói, intercepta quem chega a 10 m dele
  e não persegue além de 14 m.
- **Focar**: um alvo visível (marcado pelo herói ou o mais próximo à frente):
  unidade, criatura anunciada ou edifício. Alvo abatido ou perdido na névoa →
  volta a Proteger com aviso curto.
- **Emboscar**: entra no capim mais próximo (até 34 m) sem rival visível
  perto; dispara sozinha quando um rival entra a 13 m. Escolher Emboscar de
  novo dispara na hora; escolher outra ordem desfaz.
- **Recuar**: rompe o contato e anda até o edifício aliado mais próximo sem
  rival visível a 18 m; ao chegar vira Manter.
- **Manter posição**: segura uma área de 9 m; quem se afasta é chamado de volta.
- Formação: infantaria à frente, arqueiros atrás, cavalaria nos flancos. Se
  alguma posição cair em parede, água ou atrás de obstáculo (ponte, mata,
  desfiladeiro), a escolta anda em coluna. O rumo gira no máximo 0,6 rad por
  tique em curvas fechadas.
- Herói escondido no capim: a escolta entra no mesmo capim e fica quieta (só
  reage se atingida), sem denunciar a posição.
- Morte do líder: as reservas são liberadas e o último pedido fica guardado.
- Dispensa parcial pela ficha (−); recrutas entram nas vagas abertas.
- A ordem ativa aparece no botão (ícone e nome).
