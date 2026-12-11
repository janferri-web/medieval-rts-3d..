import type { SoldierKind } from '../units/Soldier';

/**
 * Campanha "A Coroa Cativa" (modo Rei, depois de "A Coroa da Serra") — números e textos fixos.
 * Os invasores vêm do reino do irmão de Ravian, do outro lado do mar: bordô, ferro escurecido e o
 * falcão sobre ondas. Termina com a partida da capitânia capturada ("Do Outro Lado do Mar").
 */
export const CAPTIVE = {
  /** espera (s de jogo ativo) entre o fim da Coroa da Serra e o ultimato: ~20 min (Ravian já está sob guarda) */
  ultimatumDelay: 1200,
  /** prazo normal do ultimato (s de jogo ativo): ~30 minutos. Só os testes mudam (`?prazo=`). */
  deadline: 1800,
  /** avisos do conselho antes da frota (s restantes) */
  warnAt: [900, 300, 60],
  /** texto exato do pergaminho */
  ultimatum: 'Meu irmão está sob sua guarda. Liberte Ravian e entregue sua coroa. Se não o fizer, minha frota irá buscá-lo.',
  /** frota: posição de chegada (mar aberto a nordeste da baía, a mesma entrada da invasão da etapa 3) */
  fleetStart: { x: 226, z: -214 },
  /** tropas de desembarque por navio de desembarque, combatentes do convés por navio */
  landingTroops: ['swordsman', 'swordsman', 'spearman', 'swordsman', 'spearman', 'swordsman', 'spearman', 'archer', 'archer', 'swordsman'] as SoldierKind[],
  escortTroops: ['swordsman', 'swordsman', 'archer', 'swordsman', 'archer', 'swordsman'] as SoldierKind[],
  flagshipCrew: 8,
  /** força dos invasores (multiplicadores sobre a tabela do tipo) */
  invHp: 1.1,
  invDmg: 1.05,
  /** ocupação: sem soldados do reino a este raio do Salão por este tempo, com invasores em terra */
  lossR: 140,
  lossT: 25,
  /** ocupação → mensagem do almirante oferecendo a rendição (s de jogo ativo) */
  offerDelay: 240,
  /** rendição aceita: o jogo volta ao salvamento de antes da invasão com este prazo (s) */
  retryLeft: 300,
  /** recusa → embarque para o norte (s); tempo máximo do embarque no píer */
  migrateDelay: 90,
  boardTimeout: 150,
  /** guarnição que fica na aldeia ocupada; força mínima do ataque à Aldeia da Areia (completa com quem ficou a bordo) */
  garrisonKeep: 10,
  areiaForce: 16,
  /** praia norte do desembarque (a mais perto do Portão do Sol por água) */
  northLanding: { x: 62, z: -136 },
  /** a Aldeia da Areia cai: atacantes junto ao portão sem defensores por perto por este tempo (s) */
  areiaFallT: 15,
  /** recuo à serra: tempo até os leais da serra se juntarem a Branor (s) */
  serraTime: 120,
  /** leais de Branor que defendem a Aldeia da Areia */
  allies: ['swordsman', 'spearman', 'swordsman', 'spearman', 'archer', 'archer'] as SoldierKind[],
  /** contra-ataque: destacamento de leais que Branor envia para retomar as aldeias */
  counterAllies: ['swordsman', 'swordsman', 'spearman', 'spearman', 'swordsman', 'archer', 'archer', 'spearman'] as SoldierKind[],
  /** captura: tropas do reino a este raio do píer sem invasores por perto */
  captureR: 45,
  /** capitânia: resistência mínima (iça a bandeira branca em vez de afundar — continua recuperável) */
  flagshipMinHp: 0.18,
  /** provisões a embarcar (caixas) */
  provisions: 4,
  art: {
    fleet: 'campaign/cc_frota.jpg',
    admiral: 'campaign/cc_retrato_almirante.jpg',
    pilot: 'campaign/cc_retrato_piloto.jpg',
    chart: 'campaign/cc_carta_de_bordo.jpg',
    scroll: 'campaign/cc_pergaminho.jpg',
  },
};

/** Etapas da Coroa Cativa: título e objetivo curto (sempre visíveis no rastreador). */
export const CC_STAGES = {
  prepare: { title: 'O Ultimato', goal: 'Prepare o porto: tropas na aldeia antes da frota.' },
  repel: { title: 'A Frota do Falcão', goal: 'Repila o desembarque — ou leve as tropas de barco para o outro lado do lago.' },
  occupied: { title: 'A Aldeia Ocupada', goal: 'O falcão ocupa a aldeia. Reúna forças do outro lado do lago.' },
  migrate: { title: 'A Recusa', goal: 'O falcão embarca para atacar a Aldeia da Areia.' },
  areia: { title: 'O Ataque à Aldeia da Areia', goal: 'Defenda a Aldeia da Areia ao lado de Branor.' },
  serra: { title: 'O Recuo à Serra', goal: 'Branor reúne os leais no refúgio da serra.' },
  counter: { title: 'O Contra-ataque', goal: 'Retome as aldeias ocupadas pelo falcão.' },
  prisoners: { title: 'Os Prisioneiros', goal: 'Fale com o almirante e a piloto.' },
  crossing: { title: 'Do Outro Lado do Mar', goal: 'Embarque tropas, cavalos e provisões e ordene a partida.' },
} as const;
export type CcStage = keyof typeof CC_STAGES;

/** textos da história (cartões, diálogos) */
export const CC_TEXT = {
  custody: 'Ravian, vencido no Portão do Sol, foi trazido preso para a cela junto ao Salão Real.',
  scrollTitle: 'Um pergaminho com o selo do falcão',
  scrollFrom: 'Lacrado em cera bordô, chegou num barco de pesca vindo do mar.',
  arrival: 'Velas bordô no horizonte: a frota do falcão chegou à baía.',
  victory: ['O último invasor largou as armas no cais. A capitânia arriou o falcão e está presa ao píer.', 'O almirante e a piloto da frota foram rendidos a bordo.'],
  occupied: [
    'A aldeia caiu sem que uma casa ardesse: o falcão só queria os seus soldados. Quem cruzou o lago está a salvo — ninguém foi atrás.',
    'Os trabalhadores voltaram às lavouras e às minas, mas o que entregam agora enche os porões do falcão.',
  ],
  ravianMoved: 'Os carcereiros levaram Ravian num barco de pesca para a Aldeia da Areia, sob a guarda de Branor.',
  offerTitle: 'Um arauto do falcão sob bandeira branca',
  offer: [
    '“A sua aldeia é nossa, e nenhuma casa ardeu. Entregue Ravian e a sua coroa, e o seu povo volta a trabalhar em paz.”',
    '“Recuse, e a minha frota leva a guerra à Aldeia da Areia.”',
  ],
  yieldBtn: 'Render-se',
  refuseBtn: 'Recusar',
  yielded: ['Você entregou Ravian e a coroa ao falcão.', 'O capítulo termina em derrota: o jogo volta ao salvamento de antes da invasão, com alguns minutos para se preparar.'],
  refused: 'O arauto voltou ao cais com a recusa. O falcão apronta a capitânia para o norte.',
  migrate: 'Parte da guarnição embarca na capitânia pelo píer: a frota vai atacar a Aldeia da Areia.',
  areiaGo: ['A frota do falcão cruza o lago rumo à praia norte. Os leais de Branor guardam o Portão do Sol.', 'Ataque os navios no caminho ou leve tropas para defender a Aldeia da Areia.'],
  areiaFell: ['A Aldeia da Areia caiu. Branor recuou com os sobreviventes — e com Ravian — para o refúgio da serra.', 'Dali, com os leais da serra, ele promete retomar as duas aldeias ao seu lado.'],
  serraReady: 'Os leais da serra se juntaram a Branor no refúgio. Retome a Aldeia da Areia e a sua aldeia.',
  areiaHeld: ['A Aldeia da Areia resistiu ao falcão.', 'Branor envia os leais para retomar a sua aldeia: eles esperam na praia norte — leve-os de barco.'],
  villageBack: 'A sua aldeia é sua de novo: as entregas voltam ao estoque do reino.',
  areiaBack: 'A Aldeia da Areia está livre do falcão.',
  retaken: 'O falcão não tem mais ninguém em terra. O almirante se rendeu na capitânia, que continua no píer.',
  admiral: [
    'Cumpri ordens do meu rei. Não espere de mim nem mapas nem desculpas.',
    'Ravian é irmão dele. Enquanto estiver preso aqui, outras frotas virão.',
  ],
  pilot: [
    'Meus marinheiros feridos estão no porão. Devolva-os à praia com água e um barco de pesca, e eu lhe mostro a carta de bordo.',
    'A rota não está nas estrelas — está nas marcas da costa. Sem mim, a capitânia não acha o porto.',
  ],
  pilotDeal: 'Devolver os feridos',
  route: [
    'A piloto abre a carta sobre a mesa da tenda: as marcas da costa levam a um único porto do outro lado do mar — o Porto do Falcão, de onde a frota partiu.',
    'Com a capitânia e a piloto a bordo, a travessia está aberta.',
  ],
  captured: 'A capitânia é sua: o falcão foi arriado e as velas trocadas pelas cores do reino.',
  depart: 'A capitânia levanta âncora rumo ao Porto do Falcão.',
  end: ['A capitânia some no horizonte com as cores do reino.', 'Continua em “Do Outro Lado do Mar”.'],
};
