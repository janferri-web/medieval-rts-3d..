# Três Coroas • Vínculo 1.7

O combate está liberado desde o início nas três dificuldades e nos dois modos. O alvo precisa estar visível. Você pode tocar no rival que quer enfrentar ou usar Atacar para procurar um alvo próximo. A Fortaleza Imperial já pode ser capturada. O horário de Varkor e as regras de recursos da aldeia foram preservados.

## Modo Herói

- Peça até seis soldados, combinando classes. O Conselho envia os livres. Os demais pedidos ficam pendentes até haver tropas ou condições para recrutá-las. Uma invasão suspende novos envios. O reino mantém os guardas que já estão com você. A IA agora exige seis combatentes para iniciar uma marcha antecipada motivada pelo controle da Fortaleza.
- A lista mostra quantos soldados já integram sua escolta, quantos estão livres e quantos faltam. Na partida, o contador acompanha os que estão a até 12 metros do herói.
- Use os dois primeiros poderes com um toque. Nos outros dois, arraste o botão para mirar e solte para lançar. Para desistir, volte o dedo ao ponto inicial antes de soltar. Também é possível tocar no botão e depois no mapa. A suprema é liberada com 50 XP.
- Os dados locais continuam no aparelho. Salve antes de atualizar. A desinstalação apaga os dados.

## Verificação

Execute `npm test`. As partidas em `verificacao/vinculo` foram executadas com os comandos abaixo.

```
node test/jornadaPartidas.js verificacao/vinculo/trio.json
node test/jornadaPartidas.js verificacao/vinculo/partidas.json --six
```

A rotina examina a escolta a cada cinco segundos com o herói vivo. O tempo de formação é a primeira observação da equipe completa, inclusive soldados a caminho. O grupo de três foi atendido em 12 de 12 simulações, mediana de 70 segundos. Para seis foram 11 de 12, mediana de 175 segundos entre os grupos completados. Nenhuma ocorrência de unidade presa ou em terreno bloqueado. O roteiro básico envia o herói ao centro, usa poderes simples e venceu uma vez em cada série. Essa estratégia não mede o equilíbrio competitivo.

Para verificar multitoque e layout, rode `npm run dev -- --port 5197 --strictPort` e em outro terminal `python test/vinculoUI.py` com Chromium e Playwright. O teste em android-vinculo/teste.py usa os bytes do APK e simulação de toque no Chromium. Não mede o desempenho de um celular físico.
