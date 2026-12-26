# Estabilidade e memória no Android

Ponto de volta: commit `52cd9056` (build 42), antes de tudo o que está aqui.

## O que se sabe do fechamento

**Causa ainda não confirmada.** Não há aparelho Android ligado a este ambiente, então não
existe `logcat` nem `dumpsys` da falha. O que foi verificado:

- O pacote do APK abre e joga até o fim no executável oficial de exportação (Linux, release): não falta arquivo.
- O validador do Vulkan acusa um único aviso (`externalFormatResolve-09338`), criado dentro do motor.
- Os "4 a 6 GB" medidos antes eram do vídeo simulado por software (llvmpipe), que descomprime
  as texturas e monta os shaders na memória comum. **Não representam o celular.**

Hipóteses em aberto, da mais para a menos provável: pico de memória em aparelho com pouca RAM livre;
falha do driver de vídeo ao montar shaders; prazo do sistema estourado por quadro longo demais.
A versão de diagnóstico foi feita para separar as três.

## Quatro medidas diferentes

| Medida | O que conta | Onde ver |
|---|---|---|
| processo | tudo o que o sistema cobra do aplicativo (RSS/PSS) | relatório |
| motor | o que o Godot pediu (só em versão de depuração) | relatório, no computador |
| vídeo | texturas + malhas contadas pelo Godot | relatório |
| livre | o que sobra no aparelho inteiro, já com o gasto do driver | relatório |

## Ferramentas (só nas versões de diagnóstico)

- `scripts/perfil.gd`: uma linha por etapa e a cada 5 s, gravada na hora. O botão **Ver relatório**
  aparece na tela inicial só depois de um fechamento inesperado. No computador: `godot -- --perfil [--passeio=4 --sair]`.
- `scripts/diary.gd`: última etapa e motivo do fechamento segundo o Android.
- O recurso de exportação `diagnostico` liga tudo. O GitHub Actions o ativa fora da `main` e publica em
  `diagnostico-apk`, sem tocar em `latest-apk`.

## Arquitetura

- `scripts/setores.gd`: lugares que só existem com o herói perto. Regista-se com
  `Setores.add(mapa, nome, ponto, alcance, pai, arquivos, montar, soltar)`. Carrega em segundo plano, no máximo dois por
  vez, primeiro o mais perto e o que está à frente; monta um por vez; solta com folga. **Lugar novo e pesado entra por aqui.**
- `scripts/bairros.gd`: o mesmo para a geometria dos prédios.
- `scripts/faxina.gd`: na troca de mapa, esvazia os caches. **Cache novo (`static var`) com malha, textura ou material entra aqui.**
- `scripts/loading.gd`: tela de carregar com progresso real; a montagem é dividida em etapas entre quadros.
- As telas das lojas nascem ao abrir e são soltas 25 s depois de fechar.
- `tools/leve/texturas.py`: limites de textura. Os originais não mudam.

Regra do setor: colisão, portas, achados e estado ficam fora dele; dentro, só o que pode ser refeito igual.

## Lugares fora do menu

Dojo, Val Cinerea e vale antigo saíram do menu. O código segue no projeto (os testes usam) e a Aranha Ametista
e o Conselheiro continuam completos no APK. Jogo salvo nesses lugares acorda na vila, com todos os itens.

## Medições (computador, sem placa de vídeo; servem para comparar, não valem como Android)

| | build 42 | build 43 |
|---|---|---|
| Vídeo na chegada à vila (texturas + malhas, 640x360) | 301 + 89 MB | 215 + 70 MB |
| Pacote de recursos exportado | 466 MB | 368 MB |
| Recursos vivos com nenhum mapa aberto, depois do passeio | 1217 | 868 |
| Motor (só depuração): abertura / vila / entre mapas | sem medida | 162 / 515 / 214 MB |
| Ir e voltar vila-caverna: memória entre mapas | sem medida | 214, 214, 214, 209 MB (não cresce) |

Mais pesados na vila, medidos antes da mudança (nós: memória do motor sem vídeo, com texturas incluídas; arquivos: tamanho em memória):
interface com as duas lojas 61 MB; protagonista 32; colisão do terreno 29; alfaiataria 26; decoração da vila 17; bairros 15;
ferraria 11; colisão dos prédios 11; decoração do rio 8; moradores 8; grupos de inimigos 7; som 7. Arquivos: `map_color` 16;
`map_normal` 16; catálogo de roupas 29 (conjunto); rio 22 (conjunto); casa K1 13,5 (conjunto); ícones 13 (conjunto);
trajes 12 (conjunto); cavalos 5 (conjunto). O código do jogo ocupa cerca de 130 MB na versão de editor.

## Falta fazer

1. Ler o relatório do aparelho e confirmar a causa.
2. Primeira imagem da vila: todos os shaders são montados juntos (cerca de 330 combinações). Reduzir e dividir.
3. Passar para setores: ferraria, decoração da vila e do rio, gente.
4. Níveis de atividade por distância para inimigos; perfis Baixo/Médio/Alto; comparar Mobile e Compatibility.
5. Validar FPS, 30 minutos de jogo e suspensão/retomada no celular.
