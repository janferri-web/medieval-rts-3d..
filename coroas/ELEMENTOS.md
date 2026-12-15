# Três Coroas 1.10.1 • Elementos

## Mira

No Modo Herói, toque na habilidade e depois no terreno. Se o destino exceder o alcance, escolha outro ponto. A recarga só começa quando o lançamento é aceito. Toque no mesmo botão para cancelar. Duplo da maré e Manto de areia saem com um toque. Os ataques básicos, a guarda, a esquiva e a troca de armas continuam independentes. A mira de área anterior permanece apenas no modo Clássico.

## Golpes

| Herói | Técnica | Alcance | Área e efeito | Recarga inicial |
|---|---|---|---|---|
| Aurel | Salto da maré | 16 m | A água atinge um raio de 4 m na chegada. O salto procura um ponto desocupado. | 8 s |
| Aurel | Duplo da maré | Ao lado do herói | Uma cópia persegue soldados visíveis próximos por 9 s. Troca de alvo e desaparece se o herói cair. | 42 s |
| Nadir | Manto de areia | Próprio | Absorve 65 de dano por até 4 s no primeiro grau. | 12 s |
| Nadir | Sepulcro das dunas | 23 m | Depois de 1 s, a areia comprime quem ainda estiver num raio de 6 m. Soldados atingidos ficam imóveis por 0,75 s. | 38 s |
| Elara | Flecha venenosa | 24 m | O impacto envenena os rivais num raio de 4 m. São quatro pulsos de 35% do dano inicial antes da mitigação. | 10 s |
| Elara | Espada da tormenta | 18 m | Uma descarga da espada atinge a região escolhida num raio de 6 m. | 40 s |

A segunda habilidade de cada herói abre no nível 5 (50 XP). No nível 10, a suprema ganha 30% de dano. O Duplo passa a durar 11 s e o Sepulcro alcança 7,5 m de raio. O nível 15 reduz as recargas em 10%. As duas técnicas continuam com cinco graus cada.

## Animação

O movimento do quadril antecipa o das mãos. A interpolação das poses conserva a velocidade nas transições e limita excessos nas articulações. O efeito elétrico segue a transformação da espada no esqueleto. A areia, os respingos e o veneno usam textura de turbulência animada, camadas transparentes e partículas com profundidade. A direção da câmera continua livre.

## Verificação

Instale com `npm ci` e execute `npm test`. O teste `node test/selos.js` cobre os três reinos, dano por área, proteção, interrupção, veneno após carregar uma partida e as matrizes dos efeitos em 3D. Para os testes por toque e de equipamento, inicie `npm run dev -- --port 5198 --strictPort` e rode `python test/selosUI.py` e `python test/selosFX.py` com Chromium e Playwright.

A série de 36 partidas com a nova lógica usou `node test/selosPartidas.js verificacao/selos/partidas.json --siege --cross`. Os 12 cenários de cada reino terminaram sem unidades registradas como travadas ou em terreno bloqueado. O piloto automático venceu 6 com Aurora, 6 com Areia e 5 com Falcão. A série antecede o refinamento visual, que manteve a lógica de dano. As simulações não medem o desempenho em aparelhos Android.

O APK usa a pasta android-elementos e assinatura de teste. A assinatura privada não está no pacote de fontes.
