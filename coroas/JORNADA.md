# Três Coroas 1.4 • Jornada

Escolha seu reino e toque em **Modo Herói**. Em uma partida já iniciada, abra ☰ para mudar de modo. A opção **Clássico** mantém os controles anteriores. Ao sair do Modo Herói, a administração volta ao controle manual.

## Controles

- **Analógico** ou WASD para mover. Toque no chão para caminhar por uma rota. Use o minimapa para percorrer distâncias maiores. Arraste o cenário para observar. Toque no retrato ou volte a usar o analógico para seguir o herói.
- **Atacar** ou F para escolher um alvo próximo à vista após a trégua. Toque diretamente no alvo para indicar outro inimigo, criatura ou edifício. **Parar** cancela a ordem ou a mira. Uma ordem de movimento manual tem prioridade sobre a perseguição.
- **Defesa** ou G interrompe a marcha e reduz em 35% o dano sujeito à proteção por três segundos. Reutilização após nove segundos.
- **I e II** são habilidades imediatas. **III e IV** pedem um toque no cenário. No teclado use 1 a 4. A suprema requer 50 XP. Habilidades ofensivas respeitam a trégua.
- **Coroa** ou I abre as habilidades. Cada 50 XP concede um ponto, até oito por partida. São dois avanços por habilidade, cada um reduzindo a recarga em 10% do tempo base, com arredondamento de 0,25 s. As melhorias próprias do modo só se aplicam nele.
- Nos modos Herói e Clássico, cada herói tem uma só vida. A queda do seu herói encerra a partida com derrota, mesmo com o Salão intacto. Um rival que perde o herói continua produzindo, recrutando e lutando com tropas comuns. Destrua os dois Salões rivais para vencer.

## Escolta

Use **Pedir escolta** ou R. Combine até três soldados de seis classes. Por exemplo, um lanceiro e dois arqueiros. Confirme e volte ao jogo. O número no botão mostra quantos já estão perto do herói. Toque nele de novo para alterar a composição ou dispensar a escolta.

O Conselho usa tropas existentes, evita convocar soldados em combate recente e constrói o Quartel ou o Estábulo se necessário. O recrutamento usa civis e recursos do reino. Os soldados chegam caminhando, reagem a ameaças, acompanham ataques e retomam a formação. O Conselho repõe baixas enquanto o pedido estiver ativo. A queda do herói dispensa a escolta. Após retornar, peça outra formação.

A IA administra coleta, obras, impostos, decretos, recrutamento e o restante do exército. O modo oculta recursos, gestão de edifícios e Arsenal. O objetivo continua sendo derrubar os Salões rivais.

## Verificação

- `npm ci`, `npm test` e `npm run offline`. Use Node compatível com Vite 8.
- `node test/jornadaPartidas.js` simula doze partidas com um roteiro simples de disputa do centro. O roteiro usa ataques, proteção e habilidades imediatas, sem mirar os poderes III e IV. A escolta se completou em todas, sem bloqueios de rota registrados. O roteiro venceu uma vez. Essa amostra não mede o desempenho de jogadores humanos. Dados em verificacao/jornada/partidas.json.
- `npm run dev -- --port 5194` e `python test/jornadaUI.py` em outro terminal verificam o jogo no Chromium com Playwright. O teste usa XP simulado para testar a tela de habilidades.
- Consulte android-jornada/README.md para o pacote de teste e o script de verificação. Testes de toque no Chromium não substituem a validação em Android físico.
