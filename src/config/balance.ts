/**
 * Valores de balanceamento da economia e do trabalho.
 * Ajuste aqui (sem mexer na lógica) para calibrar a jogabilidade.
 */
export const BALANCE = {
  /** capacidade de transporte por viagem */
  carry: { wood: 10, gold: 8, iron: 8, clay: 10 },
  /** quantidade inicial em cada depósito */
  deposit: { gold: 1200, iron: 1500, clay: 2000 },
  /** madeira por árvore (multiplicada pela escala da árvore) */
  woodPerTree: 60,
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
  walkSpeed: 1.35,
  carrySpeed: 1.1,
  runSpeed: 3.6,
  /** raio de colisão dos personagens */
  unitRadius: 0.38,
  /** agricultura (etapa 4) */
  farm: {
    /** multiplicador do tempo de crescimento (menor = mais rápido; testes acelerados) */
    growthScale: 1,
    /** alimento carregado por viagem */
    carry: 10,
    /** golpes de enxada por ponto da fileira */
    hoeStrikes: 1,
    /** pausa (s) entre a colheita e o novo preparo do solo */
    fallowTime: 18,
  },
  /** pastoreio (etapa 4) */
  sheep: {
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
    start: { wood: 260, clay: 180, iron: 70, gold: 0, potato: 40, quinoa: 20, barley: 20, fava: 20, wool: 0, coins: 160 },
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
};
