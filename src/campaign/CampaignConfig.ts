import type { BuildingId } from '../buildings/BuildingTypes';
import type { SoldierKind } from '../units/Soldier';

/** Campanha "A Coroa da Serra" — todo o balanceamento e os textos fixos da campanha. */
export const CAMPAIGN = {
  /** estoque inicial (sem enxofre nem cerco), a pedido do usuário: 500 de cada recurso e 500 moedas */
  start: { wood: 500, clay: 500, iron: 500, gold: 500, potato: 500, quinoa: 500, barley: 500, fava: 500, coins: 500 } as Record<string, number>,
  /** trabalhadores no início (o jogo livre começa com 8) */
  workers: 20,
  /** o acampamento do Porto abriga todos os moradores iniciais e o estivador (sem superlotação antes das casas) */
  campCapacity: 21,
  /** etapa 0 · Fundação: construções básicas (IDs reais). O Porto inicial já conta como concluído. */
  foundation: [
    { id: 'port', n: 1, label: 'Porto (inicial)' },
    { id: 'hall', n: 1, label: 'Salão Real (armazém)' },
    { id: 'house', n: 2, label: 'Casas' },
    { id: 'barracks', n: 1, label: 'Quartel' },
    { id: 'stable', n: 1, label: 'Estábulo' },
    { id: 'field', n: 1, label: 'Lavoura' },
  ] as { id: BuildingId | 'field'; n: number; label: string }[],
  /** atraso (s) entre concluir a fundação e chegar a carta */
  letterDelay: 4,
  art: {
    branor: 'campaign/rp_m00_retrato_branor.jpg',
    m1: 'campaign/rp_m01_a_outra_margem.jpg',
    m2: 'campaign/rp_m02_bandeiras_fronteira.jpg',
    m3: 'campaign/rp_m03_o_rei_perdido.jpg',
    m4: 'campaign/rp_m04_a_estrada_enxofre.jpg',
    m5: 'campaign/rp_m05_a_oficina_cerco.jpg',
    m6: 'campaign/rp_m06_a_queda_ravian.jpg',
  },
};

/** Pergaminho inicial de Branor (texto exato do roteiro). */
export const BRANOR_LETTER = {
  greeting: 'Ao rei do outro lado do rio,',
  body: [
    'Os homens de Ravian contaram que eu morri. Por enquanto, é melhor que continuem acreditando nisso.',
    'Restaram-me o punhado de soldados que dorme comigo na serra e a terra suficiente para plantar nosso pão. Já na capital, ainda há famílias minhas trabalhando para os homens que lhes tomaram as minas.',
    'Se decidir nos ajudar, reúna um exército forte. Não o desperdice nas muralhas no primeiro dia. Cruze o rio, firme uma base e tome de volta, uma por uma, as terras que alimentam a guarnição. Os povoados poderão abastecê-lo onde hoje abastecem Ravian.',
    'Guardo um segundo pergaminho. Nele está o segredo das Flechas da Rã da Serra. Não lhe entregarei esse saber por uma promessa. Ajude-nos a libertar a capital, e ele será seu.',
  ],
  sign: 'Branor, rei dos Vardanos',
};

/** Etapas da campanha (título, objetivo curto e arte). */
export const STAGES = [
  { title: 'Fundação', goal: 'Erga as construções básicas da aldeia.', art: null },
  { title: 'A Outra Margem', goal: 'Cruze o lago com batedores e uma escolta e firme pé na praia norte.', art: 'm1' },
  { title: 'Bandeiras na Fronteira', goal: 'Explore, leve colonos e tome postos da fronteira.', art: 'm2' },
  { title: 'O Rei Perdido', goal: 'Siga as pistas até o refúgio de Branor.', art: 'm3' },
  { title: 'A Estrada do Enxofre', goal: 'Entregue enxofre na base avançada.', art: 'm4' },
  { title: 'A Oficina de Cerco', goal: 'Pesquise o cerco, erga a oficina e produza a primeira unidade.', art: 'm5' },
  { title: 'A Queda de Ravian', goal: 'Rompa a defesa da capital e restaure Branor.', art: 'm6' },
] as const;

/** Posto da fronteira (forças de Ravian): posição, área, guarnição, contra-ataque e o que ele vale. */
export interface PostDef {
  id: string;
  name: string;
  /** etapa em que a guarnição aparece */
  stage: number;
  x: number;
  z: number;
  /** raio da área disputada (m) */
  r: number;
  /** raio em que o posto seguro libera construção (m) */
  buildR: number;
  garrison: SoldierKind[];
  /** contra-ataque local depois da bandeira (uma vez): atraso (s), tropas, origem relativa */
  counter: { delay: number; kinds: SoldierKind[]; from: [number, number] } | null;
  /** valor, risco e rotas — mostrados no painel do posto */
  value: string;
  risk: 'baixo' | 'médio' | 'alto';
  route: string;
  /** estruturas de Ravian (modelos do País do Vento) */
  props: { model: string; dx: number; dz: number; yaw: number }[];
}

/**
 * Postos sobre a malha de trilhas da Chapada: praia → entroncamento → (oeste: vereda / leste: encosta
 * do Morro) → passo da serra para as Areias e a capital. Nenhum exige os demais.
 */
export const POSTS: PostDef[] = [
  {
    id: 'praia', name: 'Praia Norte', stage: 1, x: 60, z: -158, r: 30, buildR: 85,
    garrison: ['swordsman', 'spearman', 'swordsman', 'spearman', 'archer'],
    counter: null,
    value: 'Primeiro assentamento: armazém, quartel e plantação na margem norte.',
    risk: 'baixo', route: 'Liga o desembarque à trilha do interior.',
    props: [{ model: 'torre', dx: 9, dz: -6, yaw: 0.4 }, { model: 'estandarte', dx: -3, dz: -2, yaw: 0.2 }],
  },
  {
    id: 'entroncamento', name: 'Entroncamento', stage: 2, x: 50, z: -236, r: 32, buildR: 90,
    garrison: ['swordsman', 'spearman', 'spearman', 'archer', 'archer'],
    counter: { delay: 75, kinds: ['swordsman', 'spearman', 'archer'], from: [-10, -95] },
    value: 'Madeira e argila do cerrado; nó das estradas para oeste e leste (base de carroças).',
    risk: 'médio', route: 'Abre as trilhas da Vereda Oeste e da Encosta do Morro.',
    props: [{ model: 'abrigo', dx: 10, dz: 4, yaw: -0.5 }, { model: 'torre', dx: -9, dz: -8, yaw: 0.3 }, { model: 'estandarte', dx: 0, dz: -3, yaw: 0 }],
  },
  {
    id: 'vereda', name: 'Vereda Oeste', stage: 2, x: -18, z: -392, r: 30, buildR: 80,
    garrison: ['swordsman', 'swordsman', 'spearman', 'archer'],
    counter: { delay: 90, kinds: ['swordsman', 'spearman', 'spearman'], from: [20, -90] },
    value: 'Água das veredas e terra fértil; caminho da serra a oeste, onde os pastores falam de leais escondidos.',
    risk: 'médio', route: 'Trilha oeste até o sopé da serra (fora da vista da capital).',
    props: [{ model: 'abrigo', dx: 8, dz: -6, yaw: 0.8 }, { model: 'estandarte', dx: -2, dz: 2, yaw: 0 }],
  },
  {
    id: 'encosta', name: 'Encosta do Morro', stage: 2, x: 178, z: -414, r: 34, buildR: 85,
    garrison: ['swordsman', 'spearman', 'spearman', 'swordsman', 'archer', 'archer'],
    counter: { delay: 90, kinds: ['swordsman', 'swordsman', 'spearman', 'archer'], from: [-60, -70] },
    value: 'Ferro e ouro ao pé do Morro da Baleia (veios livres junto ao posto).',
    risk: 'alto', route: 'Estrada das minas; carroças descem ao entroncamento.',
    props: [{ model: 'torre', dx: 10, dz: 8, yaw: 0 }, { model: 'abrigo', dx: -10, dz: -6, yaw: 1.2 }, { model: 'estandarte', dx: 0, dz: 0, yaw: 0 }],
  },
  {
    id: 'passo', name: 'Passo da Serra', stage: 2, x: 62, z: -690, r: 34, buildR: 70,
    garrison: ['swordsman', 'swordsman', 'spearman', 'spearman', 'archer', 'archer', 'archer'],
    counter: { delay: 100, kinds: ['swordsman', 'spearman', 'spearman', 'archer', 'archer'], from: [0, -110] },
    value: 'Mirante sobre as Areias: caminho para a base avançada diante da capital.',
    risk: 'alto', route: 'Única estrada da Chapada às Areias e à Aldeia da Areia.',
    props: [{ model: 'torre', dx: 11, dz: 2, yaw: 0 }, { model: 'torre', dx: -11, dz: 2, yaw: 0 }, { model: 'estandarte', dx: 0, dz: 5, yaw: 0 }],
  },
];

/**
 * Logística da fronteira (etapa 2+): armazém → carregador → carroça → cais da fronteira → estivador →
 * cargueiro → venda (ou a própria aldeia). Valores ajustáveis.
 */
export const LOGISTICS = {
  /** lote que o carregador põe na carroça (unidades) */
  lot: 10,
  /** lotes por carroça */
  cartLots: 3,
  /** custo de uma carroça (madeira, ferro, moedas) e limite por armazém */
  cartCost: { wood: 60, iron: 10, coins: 20 },
  maxCarts: 6,
  /** fora da fronteira: lenhadores e mineiros a até esta distância (m) entregam no armazém de carroças */
  reach: 140,
  /** velocidade da carroça (m/s) em reta plana; curva e subida reduzem */
  cartSpeed: 3.6,
  /** capacidade do estoque do cais da fronteira (unidades) */
  dockCap: 180,
  /** a carroça parte com carga parcial depois de esperar (s) sem estoque no armazém */
  partialWait: 12,
  /** onde procurar a margem do cais da fronteira (perto da praia de desembarque) */
  dockBox: { x0: 20, x1: 120, z0: -170, z1: -120 },
  dockTarget: { x: 62, z: -150 },
};

/** jazidas da margem norte (ids reais do sistema de jazidas; seed fixa) */
export const NORTH_DEPOSITS: { kind: 'clay' | 'iron' | 'gold'; x: number; z: number; seed: number; post: string }[] = [
  { kind: 'clay', x: 34, z: -186, seed: 701, post: 'praia' },
  { kind: 'clay', x: 72, z: -258, seed: 702, post: 'entroncamento' },
  { kind: 'iron', x: 162, z: -398, seed: 703, post: 'encosta' },
  { kind: 'gold', x: -4, z: -372, seed: 704, post: 'vereda' },
];

/**
 * Refúgio de Branor (etapa 3): recuo da serra a oeste, atrás da cauda do Morro da Baleia, fora da
 * vista da margem e longe do portão da capital (acesso pela trilha da vereda). Pistas em sequência
 * (marcas e rastros, fogueira apagada, rastros subindo o recuo); jazidas de enxofre no setor aliado.
 */
export const REFUGE = {
  camp: { x: -100, z: -505, yaw: 0.9 },
  /** raio do terreno aliado em volta do acampamento (construção e mineração livres) */
  alliedR: 70,
  clues: [
    { kind: 'tracks', x: -30, z: -412, yaw: -0.9, text: 'Rastros de botas saindo da trilha e marcas de lâmina num tronco de buriti, apontando para o oeste.', steps: null },
    { kind: 'fire', x: -62, z: -462, yaw: 0, text: 'Fogueira apagada com cinzas ainda mornas e restos de pão de quinoa — alguém acampou aqui há pouco.', steps: null },
    { kind: 'tracks', x: -86, z: -488, yaw: -0.7, text: 'Pegadas subindo entre as rochas do recuo da serra, longe da vista da margem.', steps: null },
  ] as { kind: 'tracks' | 'fire'; x: number; z: number; yaw: number; text: string; steps: [number, number, number][] | null }[],
  sulfur: [
    { x: -84, z: -540, seed: 801 },
    { x: -112, z: -470, seed: 802 },
  ],
};

/** fluxo do enxofre e do cerco (etapas 4–6), valores ajustáveis */
export const SIEGE = {
  /** meta da Estrada do Enxofre: unidades descarregadas na base avançada */
  sulfurGoal: 40,
  /** pesquisa fictícia de cerco (feita na base avançada) */
  research: { time: 60, cost: { coins: 120, wood: 40 } as Record<string, number> },
  /** unidade de cerco terrestre: custo (o enxofre sai do estoque do cerco), tempo de produção */
  unit: { time: 40, cost: { wood: 80, iron: 40, coins: 60 } as Record<string, number>, sulfur: 20 },
  /** aliados de Branor no ponto de reunião (uma única vez, quando a primeira unidade fica pronta) */
  allies: ['swordsman', 'swordsman', 'spearman', 'spearman', 'spearman', 'archer', 'archer'] as const,
};

/** frente da capital (Aldeia da Areia): zona de defesa, resposta limitada e assalto final */
export const CAPITAL = {
  /** centro da zona a esta distância do Portão do Sol, para fora (m), e raio */
  zoneOffset: 40,
  zoneR: 75,
  /** segundos de aviso antes da resposta */
  warnGrace: 8,
  /** no máximo `responses` respostas por janela (s): nunca uma cadeia sem fim */
  responses: 2,
  responseWindow: 300,
  /** margem além da zona até onde a resposta persegue (m) */
  chasePad: 12,
  response: ['swordsman', 'swordsman', 'spearman', 'spearman', 'spearman', 'archer', 'archer', 'archer'] as const,
  gateHp: 1400,
  front: ['spearman', 'spearman', 'swordsman', 'swordsman', 'spearman', 'archer', 'archer', 'archer', 'swordsman', 'spearman'] as const,
  guard: ['swordsman', 'swordsman', 'spearman', 'spearman', 'archer', 'archer'] as const,
  ravianHp: 900,
  /** reforços durante o assalto: a cada `waveEvery` s se restarem menos de `waveBelow`, até `maxWaves` */
  waveEvery: 80,
  waveBelow: 5,
  maxWaves: 3,
  wave: ['swordsman', 'spearman', 'spearman', 'archer'] as const,
};

/** encontro no refúgio: o plano de Branor (texto da interface, sobre o retrato dele) */
export const BRANOR_PLAN = {
  title: 'No refúgio da serra',
  body: [
    'Então foram vocês que seguiram as marcas. Poucos sabem ler o que deixamos nas pedras.',
    'Ravian guarda a Aldeia da Areia atrás do Portão do Sol. Espadas sozinhas não o abrem. Mas nesta serra há enxofre, e os mestres de cerco do meu pai sabiam o que fazer com ele.',
    'Levem o enxofre ao seu armazém e daí, em carroças, à sua base avançada. Nada disso vai para navios: é a reserva do cerco. Quando a primeira peça de cerco ficar pronta, meus leais se juntarão a vocês no ponto de reunião.',
    'O terreno em volta deste acampamento é nosso. Construam e minerem aqui sem medo.',
  ],
};

/** segundo pergaminho (recompensa da libertação) */
export const SECOND_SCROLL = {
  title: 'O Pergaminho das Flechas da Rã da Serra',
  body: [
    'O portão caiu, Ravian foi vencido e as famílias da Aldeia da Areia voltaram às ruas sem que uma casa fosse derrubada. Os Vardanos não esquecem quem lutou ao lado deles.',
    'Entrego-lhes o pergaminho que meus guardas da serra guardaram por gerações: as Flechas da Rã da Serra. Seus arqueiros aprenderão a preparar as pontas como faziam nossos caçadores — um ferimento que enfraquece o inimigo.',
    'As terras libertadas continuam livres, mas o cais da capital está aberto aos seus navios. Que o comércio entre nossos povos seja a nova muralha.',
  ],
};

/** epílogo (arte da capital) e efeitos da vitória */
export const EPILOGUE = {
  title: 'A Coroa da Serra',
  body: [
    'Branor volta ao salão da Aldeia da Areia sem coroa na cabeça, de manto cinza-oliva, entre os moradores que nunca deixaram de esperar por ele.',
    'Os reforços de Ravian não virão mais. Os comerciantes da capital agora compram as cargas do seu reino a preços melhores.',
  ],
  /** multiplicador dos preços de venda (comércio com a capital) */
  tradeBonus: 1.15,
  /** Flechas da Rã da Serra (efeito fictício): dano dos arqueiros do reino */
  frogArrows: 1.2,
  /** reconstrução da Aldeia da Areia depois da vitória (s de jogo ativo) */
  rebuildTime: 240,
};

/** Aldeia da Areia reconstruída: o novo rei aceita governar a região como parte do reino */
export const GOVERNOR = {
  title: 'A Aldeia da Areia reconstruída',
  body: [
    'O portão foi reerguido, as folhas cintadas de novo, e as ruas da Aldeia da Areia voltaram a ter mercado, forja e fogueiras acesas.',
    'Os anciãos me ofereceram a coroa. Aceitei outra coisa: governar estas terras em seu nome. A Aldeia da Areia e o sertão do rio passam a fazer parte do seu reino, e eu respondo ao seu Salão como governador desta região.',
    'Ravian segue sob a sua guarda, como combinamos. Que a nova paz seja longa.',
  ],
  sign: 'Branor, governador da Aldeia da Areia',
};
