# Três Coroas — Direção visual e interface do Modo Herói (sobre a base 1.10.1)

Registro da entrega dos três prompts: *Direção visual e interface do Modo Herói*,
o mesmo em PDF e *Refinamento visual e interface*. Só mudam visual, interface e
leitura. Dano, custos, recargas, alcances, tempos de impacto, colisões, névoa,
visibilidade, seleção e salvamentos ficaram como estavam (verificação na seção 4).
O modo clássico continua jogável. As habilidades antigas do SELOS.md não voltaram.

Todas as capturas citadas estão em `verificacao/`.

## 1. O que mudou, por bloco

### Bloco A — câmera, enquadramento e leitura dos personagens
| Arquivo | Mudança |
|---|---|
| `src/camera/RTSCamera.ts` | Perfil `hero` próprio: 66 m · 52° · fov 31,5° (era 62 m · 51° · 38°). O herói fica 12% maior e o alcance de 24 m cabe em cima, à esquerda e à direita. Comparação com duas variações: `verificacao/direcao/tres-cameras-cenaA.png`. |
| `src/main.js` (compartilhado) | `cameraLead`: a câmera abre alguns metros à frente ao correr e desliza para o ponto de mira. Amortecimento exponencial, independente do FPS. O perfil da câmera troca entre Herói e clássico. |
| `src/units/CharacterAssets.ts` | Contorno de luz no herói e nas ameaças, com a cor do elemento durante a carga da técnica. |
| `src/render/occlusion.js` (novo) | Recorte pontilhado em copas, telhados e torres que ficam entre a câmera e o herói. Só existe no Modo Herói. Unidades escondidas pela névoa nem são desenhadas, então o recorte não revela inimigos. `verificacao/direcao/recorte-oclusao-antes-depois.png` |
| `src/forest.js`, `src/fortView.js`, `src/imperial.js` | Materiais registrados no recorte. Torres do Salão Real variadas por reino e por canto: Aurora em ardósia azul com ouro; Areia em pirâmide escalonada e cúpula com bronze patinado; Falcão em vinho sobre madeira escura com prata. Bandeiras só na diagonal. |
| `src/view.js` (compartilhado) | Sombra de contato e halo do herói; barras de vida só em combate; penachos por reino nos capacetes; construções recuam em brilho no Modo Herói (o Salão mais); nomes de heróis rivais fora da área do duelo; `pick` por marcha no raio (toque preciso em encostas); cores das técnicas no contorno. |
| `src/heroFX.js` | Curvas de tempo do corpo (carga, golpe, assentamento) sem mexer no instante do contato. |

### Bloco B — corpo e as seis técnicas (inspiração ninja-anime, formas originais)
| Arquivo | Mudança |
|---|---|
| `src/elementFX.js` | Reescrito. Cada técnica tem início, clímax e dissipação, e a área verdadeira aparece como matéria (água, areia, névoa, faíscas), sem anéis nem setas no chão. **Salto**: espiral de carga, aviso no ponto de chegada, coroa de água na borda do alcance. **Duplo**: água que se junta nas mãos, coluna e casca que se abre. **Manto**: três órbitas inclinadas com falhas proporcionais à proteção restante. **Sepulcro**: filamentos, massas laterais e colapso. **Veneno**: carga verde no arco, rastro saindo do arco real, névoa e pulsos. **Tormenta**: arcos na lâmina, carga no céu, raio com núcleo branco curto. Bloqueio normal solta faíscas laranja; bloqueio perfeito, estrela fria e clarão. Varkor: brasas crescendo na área do sopro, chão queimado e mordida legível. |
| `src/units/Equipment.ts` | Arco: puxada, soltura e corda vibrando por 0,3 s. |
| `src/motion.js` | Curvas `strikeCurve`/`settleCurve`. |
| `src/lair.js` | Sopro com borda tracejada e contagem, sem anel encolhendo. Disputa do Coração: as gemas do anel de 8 m acendem na cor de quem domina; com rivais visíveis, alternam as cores e a placa diz "DISPUTA · A × B". `verificacao/direcao/coracao-disputa.png` |
| `src/view.js` (compartilhado) | `corpo()` entrega mãos, peito, ponta da flecha e escudo ao `elementFX`; a visibilidade dos efeitos passa pela névoa (`vision.visible`). |

Grades de quadros das técnicas: `verificacao/direcao/salto-coroa-agua.png`. Vídeo: `verificacao/video/herois-seis-tecnicas.mp4`.

### Bloco C — interface, HUD e menus
| Arquivo | Mudança |
|---|---|
| `src/heroHUD.css` (novo) | Superfícies em petróleo escuro, texto marfim, metal envelhecido; ouro só em foco e recompensa. Objetivo no topo mais leve; base do joystick translúcida em repouso. Estados dos botões: pronto, pressionado, mirando, bloqueado por nível (com o nível), indisponível, recarga. Escolta compacta. Alvos de 44 px. Selo "Pausado". No menu, ouro só em "Voltar ao jogo"; "Carregar" some quando não há salvamento. |
| `src/art.js` | Seis ícones originais: Salto, Duplo, Manto, Sepulcro, Veneno, Tormenta. |
| `src/pilotUI.js` | Classes de estado; folha de técnicas mostrando a equipada, o ganho do próximo grau, os pontos livres e o próximo desbloqueio, com "Voltar" discreto e sempre visível. |
| `src/notices.js`, `src/main.js` (compartilhado) | Avisos do rei: brasão + ícone + frase curta ("Reforços a caminho", "Sem reservas. Recue!", "Varkor despertou"); o texto completo fica no histórico. Vitória/Derrota com faixa de brasão e retrato. |
| `src/royalShop.js` | Texto de suprema bloqueada. |

Capturas: `verificacao/direcao/hudC/` (estados, folha, loja, escolta, reinos, menu, pausa, vitória e derrota a 844×390 e 1366×768, e telas pequenas).

### Bloco D — mapa, desempenho e validação
| Arquivo | Mudança |
|---|---|
| `src/view.js` (compartilhado) | Marcas de roda: distância euclidiana exata até a borda do leito da estrada, calculada uma vez, e dois pares de sulcos ondulados com falhas. Só são desenhadas quando o pixel cobre menos de 0,35 m. `verificacao/mapa/estrada-moita-antes-depois.png` |
| `src/meadow.js` | Moita de emboscada com chão escuro e pisado por baixo e tom oliva, separada do capim e das moitas decorativas. |
| `src/render/occlusion.js` | Recorte compilado só no Modo Herói. O `discard` impedia o teste de profundidade antecipado no clássico. |

## 2. Mudanças compartilhadas
- **`src/main.js`**: import de `heroHUD.css` e de `level`; `cameraLead`; troca de perfil da câmera; brasão do rei nos avisos; faixa de fim de partida no Modo Herói; classe `halted` para o selo de pausa. Os trechos que `android-elementos/app/adapt.py` altera ainda aparecem uma única vez: o script aplica numa cópia e o build passa.
- **`src/view.js`**: listado nos blocos acima. A simulação não lê nada dele.

## 3. Medidas (mesma cena, mesmo navegador)
Renderização por software (SwiftShader, sem GPU). Os números servem só para comparar antes e depois; num celular os tempos são outros.

| Cena | Base 1.10.1 (mediana / p95 / chamadas) | Atual |
|---|---|---|
| Estrada, Modo Herói 844×390 | 319 ms / 331–336 ms / 299 | 311 ms / 324–335 ms / 255 |
| Cerco ao Salão de Areia | 360 ms / 376–437 ms / 236 | 338 ms / 353–355 ms / 218 |
| Abertura 1152×648 | 850–898 ms | 865–902 ms |

Outras medidas:
- **Tremor da câmera** (relógio virtual de 60 Hz, joystick 3 s): resíduo de alta frequência de no máximo 0,1 px. Com quadros alternando 11 e 25 ms, no máximo 0,18 px.
- **Toque em encosta**: erro de reprojeção de 0 px. A base errava até 300 px em encostas fortes.
- **Joystick com a câmera girada** (0°, 63°, −126°, 172°): desvio de no máximo 0,2°.

Scripts e dados em `verificacao/direcao/medidas/`.

## 4. Simulação idêntica
`simhash.py`: sementes 11, 20261215 e 777 × clássico/Herói × reinos Aurora/Falcão, 120 s com os reinos no automático, hash do estado inteiro. **12 de 12 iguais à base.**

Atenção: a semente da partida é sorteada com `Math.random` na hora de iniciar, e a renderização (cavalos, lobos) consome esse gerador antes. Para comparar versões, a semente precisa ser fixada, como faz o script.

## 5. Testes
- `npm test`: passa.
- `npm run offline`: o build passa; `conquestOffline`, `masteryOffline` e `settlementOffline` passam com o arquivo final.
- Bateria de interface em Python (22 testes, duas rodadas completas mais repetições):
  - Passam: `conquestUI`, `coroaUI`, `heroUI`, `impulsoUI`, `interface`, `jornadaUI`, `masteryUI`, `royal`, `selosFX`, `selosUI`, `settlementUI`, `varkor` e os três offline.
  - Falham igualmente na base 1.10.1, na mesma linha: `ambushUI`, `coroaTouch`, `gingaUI`, `marchaUI`, `vinculoUI` e `visual` (este pede um argumento "animations ou panels").
  - `touch` oscila: falhou na base e na primeira rodada, passou na segunda.
  - `heroUI` chegou a falhar por estourar os 16 s no toque em "Iniciar" (base com 15,2 s). Depois da otimização dos sulcos e do recorte passou 3 de 3, igual à base.
  - `animations.py`, `panels.py` e `duelo.py` não são testes autônomos.

## 6. Onde foi testado
- **Navegador com toque simulado**: todas as capturas, medidas e testes acima, em Chromium sem tela, com `has_touch`/`is_mobile` e eventos de toque via CDP, renderizando por software.
- **Emulador Android**: não usado.
- **Celular físico**: não usado.
- Nenhum APK foi gerado (o prompt de refinamento pede para não gerar). Desempenho, temperatura, toque real e entalhe de tela precisam de um aparelho.

## 7. Limitações visíveis
- Os tempos de quadro vêm de renderização por software; faltam medidas em GPU de celular (Adreno/Mali).
- A luz global (sol e céu) não mudou. A separação de cor veio de contornos, recuo das construções e paletas.
- No fim do Salto, as cristas ainda são traços finos.
- Em 568×320 o selo "Pausado" fica perto da barra do herói.
- O minimapa não foi redesenhado.
- A revisão da locomoção básica (andar e correr) não passou por ajuste fino.

## 8. O que dá para melhorar (análise depois dos testes)
1. **Medir num celular real** (Android médio, de preferência com GPU Mali): tempo de quadro no cerco, no sopro do Varkor e na Tormenta, além de temperatura após 10 min. É o maior ponto cego desta entrega.
2. **Consertar os 6 testes de interface que já falhavam na base.** Eles quebram a confiança na bateria e escondem regressões novas.
3. **Semente explícita na partida de teste**: um parâmetro de URL ou do `inspectGame` dispensaria fixar `Math.random`.
4. **Fim do Salto**: trocar os traços finos por gotas que caem.
5. **Luz por reino**: uma leve gradação de cor e névoa por região reforçaria as identidades que hoje vêm de telhados, penachos e brasões.
6. **Moita de emboscada**: um farfalhar curto quando uma unidade entra ou sai deixaria a moita ainda mais clara, sem revelar quem está dentro para o rival.
7. **Ícones**: gerar em SVG para ficarem nítidos em telas de alta densidade.
8. **Arquivo offline** (~99 MB): comprimir texturas (KTX2/Basis) para carregar mais rápido e caber melhor no APK.
9. **Locomoção**: trocar a passada por uma mistura de andar e correr conforme a velocidade do joystick.
