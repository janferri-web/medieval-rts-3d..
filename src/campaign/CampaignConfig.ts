import type { BuildingId } from '../buildings/BuildingTypes';
import type { SoldierKind } from '../units/Soldier';

/** Campanha "A Coroa da Serra" — todo o balanceamento e os textos fixos da campanha. */
export const CAMPAIGN = {
  /** estoque inicial (sem enxofre nem cerco): o bastante para sair do chão */
  start: { wood: 420, clay: 300, iron: 110, gold: 40, potato: 70, quinoa: 30, barley: 30, fava: 30, coins: 260 } as Record<string, number>,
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
