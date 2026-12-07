import type { BuildingId } from '../buildings/BuildingTypes';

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
