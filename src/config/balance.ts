/**
 * Valores de balanceamento da economia e do trabalho.
 * Ajuste aqui (sem mexer na lógica) para calibrar a jogabilidade.
 */
export const BALANCE = {
  /** obras: multiplicador do ritmo do martelo e golpes de enxada por etapa do nivelamento */
  build: { speed: 1.8, prepStrikes: 2 },
  /** capacidade de transporte por viagem */
  carry: { wood: 20, gold: 8, iron: 8, clay: 10, aeralite: 20, sulfur: 8 },
  /** quantidade inicial em cada depósito */
  deposit: { gold: 1200, iron: 1500, clay: 2000, aeralite: 400, sulfur: 600 },
  /** madeira por árvore (multiplicada pela escala da árvore) */
  woodPerTree: 120,
  /** golpes de machado para derrubar uma árvore */
  chopsToFell: 7,
  /** golpes para cortar um trecho do tronco caído */
  chopsPerCut: 3,
  /** golpes de picareta por carga */
  minePerLoad: 4,
  /** pazadas por carga de argila */
  digPerLoad: 3,
  /** multiplicador global de velocidade de extração (animações) */
  workSpeed: 1.0,
  /** velocidades de deslocamento (m/s) */
  walkSpeed: 1.7,
  carrySpeed: 1.4,
  runSpeed: 3.6,
  /** tropas a pé (Reinos Rivais: +35 % na marcha, +33 % na corrida): marcha acelerada com clipe próprio (`swJog`) */
  troopWalk: 2.3,
  troopRun: 4.8,
  /** raio de colisão dos personagens */
  unitRadius: 0.38,
  /** agricultura (etapa 4) */
  farm: {
    /** multiplicador do tempo de crescimento (menor = mais rápido; testes acelerados) */
    growthScale: 0.05,
    /** alimento carregado por viagem: alto — a colheita inteira vai numa viagem só, no fim (ciclo curto) */
    carry: 2000,
    /** golpes de enxada por ponto da fileira */
    hoeStrikes: 1,
    /** plantio de covas (batata, fava, sorgo): cada gesto planta também as vizinhas da fileira até esta distância (m) */
    plantReach: 7.5,
    /** colheita: cada gesto também colhe as vizinhas da fileira até esta distância (m) */
    harvestReach: 7.5,
    /** preparo: quanto a enxada avança (e lavra) pela fileira a cada golpe (m) */
    tillStride: 6,
    /** pausa (s) entre a colheita e o novo preparo do solo */
    fallowTime: 3,
    /** largura (m) da faixa de fileiras que cada passada de enxada/plantio cobre (ciclo de ~1,5 min) */
    band: 6,
    /** largura (m) da faixa plantada por gesto (covas) */
    plantBand: 12,
    /** largura (m) da faixa colhida por gesto */
    harvestBand: 12,
    /** semeadura a lanço: largura (m) da faixa e velocidade da passada */
    sowBand: 12,
    sowSpeed: 1.3,
    /** agricultores andam com passo apressado (ciclo curto) */
    walkMul: 1.4,
    /**
     * níveis da lavoura: meia-largura (R, ao longo das curvas de nível) e meia-profundidade (r) do lote,
     * capacidade de trabalhadores e custo da expansão para chegar a este nível
     */
    levels: [
      { R: 14, r: 9, workers: 3, cost: {} },
      { R: 19.5, r: 12.5, workers: 6, cost: { coins: 60, wood: 20 } },
      { R: 24, r: 15.5, workers: 9, cost: { coins: 120, wood: 40 } },
    ] as { R: number; r: number; workers: number; cost: Record<string, number> }[],
    /** trabalho (s de um trabalhador) por planta e por ciclo: preparo + plantio + colheita + transporte (estimativa da produtividade) */
    laborPerPlant: 7,
    /** adubação orgânica com esterco das ovelhas */
    manure: {
      /** esterco por aplicação */
      cost: 10,
      /** ganho de fertilidade por aplicação (pontos percentuais / 100) e teto do bônus acumulado */
      boost: 0.15,
      maxBoost: 0.15,
      /** perda do bônus a cada ciclo agrícola completo (novo preparo do solo) */
      decayPerCycle: 0.05,
      /** pontos do campo onde o esterco é espalhado (por nível) */
      spots: [8, 12, 16],
    },
  },
  /** pastoreio (etapa 4; ampliado na pecuária v2) */
  sheep: {
    /** níveis do rebanho: ovelhas máximas, pastores, raio da pastagem (m) e custo para chegar ao nível */
    levels: [
      { sheep: 10, shepherds: 2, radius: 22, cost: {} },
      { sheep: 20, shepherds: 4, radius: 30, cost: { coins: 90, wood: 30 } },
      { sheep: 30, shepherds: 6, radius: 38, cost: { coins: 180, wood: 60 } },
    ] as { sheep: number; shepherds: number; radius: number; cost: Record<string, number> }[],
    /** melhoria da pastagem (semeadura de trevo e capins): níveis, ganho de qualidade e custo por nível */
    improve: { levels: 3, gain: 0.1, cost: [{ coins: 50 }, { coins: 90 }, { coins: 140 }] as Record<string, number>[] },
    /** compra de ovelhas (chegam caminhando pela trilha da serra) */
    buy: { count: 3, price: 22 },
    /** novo rebanho posicionado pelo jogador: ovelhas que chegam pela trilha, custo (o primeiro é gratuito), limite e folga entre pastagens (m) */
    found: { count: 8, cost: { coins: 120, wood: 20 } as Record<string, number>, firstFree: true, maxHerds: 3, gap: 10 },
    /** ovelhas por pastor para o rendimento pleno (abaixo disso a produção cai) */
    sheepPerShepherd: 5,
    /** leite acumulado por ovelha adulta por segundo e leite por ordenha completa */
    milkRate: 0.005,
    milkPerMilking: 1.4,
    /** esterco por ovelha adulta por segundo de jogo; cada monte no pasto guarda até `pileSize` */
    manureRate: 0.012,
    pileSize: 3,
    maxPiles: 40,
    /** cargas por viagem (lã, leite, esterco) */
    carry: { wool: 6, milk: 8, manure: 10 },
    /** saúde: alvo base e pesos; velocidade de ajuste (fração por hora) */
    health: { base: 0.42, quality: 0.38, care: 0.12, crowd: 0.25, research: 0.12, rate: 0.35 },
    /** área de pasto (m²) por ovelha antes do sobrepastoreio */
    areaPerSheep: 90,
    /** lã acumulada por ovelha por segundo de jogo (kg) */
    woolRate: 0.004,
    /** lã por tosquia (por ovelha) */
    woolPerShear: 1.2,
    /** intervalo médio (s) para um nascimento por rebanho com pasto suficiente */
    birthInterval: 140,
    /** tamanho máximo do rebanho */
    maxHerd: 36,
    /** idade (s) para um cordeiro virar adulto */
    growUp: 220,
  },
  /** escala visual de pessoas e cavalos (maiores para a vida da aldeia ser legível de cima) */
  charScale: 1.22,
  /** reino (etapa 5) */
  kingdom: {
    /** duração de uma "hora" de jogo em segundos reais (arrecadação e consumo são por hora) */
    hourSeconds: 60,
    /** recursos iniciais (suficientes para o Salão Real e o início da economia) */
    start: { wood: 260, clay: 180, iron: 70, gold: 0, potato: 40, quinoa: 20, barley: 20, fava: 20, wool: 0, milk: 0, manure: 0, aeralite: 0, coins: 160 },
    /** imposto inicial (0..0,5) */
    tax: 0.15,
    /** ouro por trabalhador por hora com imposto de 100% (escala linear com a taxa) */
    goldPerWorkerHour: 30,
    /** alimento consumido por morador por hora */
    foodPerPersonHour: 1.2,
    /** capacidade de moradia: acampamento junto ao Porto, Salão Real e cada casa */
    camp: 10,
    hallCapacity: 10,
    houseCapacity: 5,
    /** satisfação: base e pesos */
    satisfactionBase: 62,
    taxPenalty: 110, // pontos perdidos por imposto de 100% (linear)
    hungerPenalty: 35,
    crowdPenalty: 20,
    /** intervalo base (s) entre chegadas de moradores no cargueiro e moradores por viagem */
    immigrantsPerTrip: 4,
    /** cunhagem do ouro bruto interno (unidades por segundo e moedas por unidade) */
    mintPerSecond: 0.4,
    mintRate: 1,
    /**
     * diversidade alimentar: bônus de satisfação por número de alimentos disponíveis no estoque interno
     * (índice = quantidade de alimentos); um alimento conta quando há ao menos `minPerPerson` por morador
     */
    diversity: { bonus: [0, 0, 5, 10, 15, 20], minPerPerson: 0.5 },
  },
  /** porto e comércio (etapa 5) */
  port: {
    /** capacidade de carga do cargueiro (unidades) */
    shipCapacity: 120,
    /** carga por viagem do estivador */
    loaderCarry: 10,
    /** tempo atracado (s) e duração da viagem comercial (s) */
    dockTime: 70,
    voyageTime: 75,
    /** carga por viagem dos carregadores entre o Salão Real e o Porto */
    porterCarry: 12,
  },
  /** lobos soltos na floresta (alcateias errantes; caça de Kael) */
  forestWolves: {
    /** alcateias e lobos por alcateia */
    packs: 6,
    size: [3, 4] as [number, number],
    /** raio da área de cada alcateia (clareiras dentro dela) */
    range: 48,
    /** distância em que um campeão é notado / atacado */
    notice: 16,
    aggro: 11,
    /** desiste da caça além desta distância da área */
    leash: 30,
    hp: 125,
    dmg: 12,
    cd: 1.4,
    reach: 1.5,
    run: 7.4,
    trot: 3.2,
    walk: 1.3,
    /** couro por lobo abatido */
    leather: 1,
    /** corpo some após (s); um lobo novo volta à alcateia após (s), longe dos campeões */
    corpse: 75,
    respawn: 240,
  },
};
