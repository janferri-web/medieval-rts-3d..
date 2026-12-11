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
  /** derrota: sem soldados do reino a este raio do Salão por este tempo, com invasores em terra */
  lossR: 140,
  lossT: 25,
  /** recuo ao Jalapão: abrigo a esta distância do Portão do Sol (para fora), paliçada à frente */
  refugeOff: 24,
  palisadeOff: 36,
  /** acampamento inimigo do cerco: distância do portão (para fora) */
  campOff: 100,
  /** cerco: duração (s) antes do ataque por terra; ondas do ataque */
  siegeTime: 75,
  siegeWaves: [
    ['swordsman', 'swordsman', 'spearman', 'spearman', 'archer', 'swordsman'],
    ['swordsman', 'spearman', 'swordsman', 'spearman', 'archer', 'archer', 'swordsman', 'spearman'],
  ] as SoldierKind[][],
  waveGap: 40,
  /** leais de Branor que defendem a paliçada */
  allies: ['swordsman', 'spearman', 'swordsman', 'spearman', 'archer', 'archer'] as SoldierKind[],
  /** contra-ataque: destacamento de leais que Branor envia para retomar a aldeia */
  counterAllies: ['swordsman', 'swordsman', 'spearman', 'spearman', 'swordsman', 'archer', 'archer', 'spearman'] as SoldierKind[],
  /** guarnição que ocupa a aldeia na rota da derrota */
  garrison: ['swordsman', 'swordsman', 'spearman', 'spearman', 'archer', 'swordsman', 'spearman', 'archer', 'swordsman', 'swordsman'] as SoldierKind[],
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
  repel: { title: 'A Frota do Falcão', goal: 'Repila o desembarque e mantenha o porto.' },
  retreat: { title: 'O Recuo', goal: 'Os sobreviventes recuam para o Jalapão.' },
  siege: { title: 'O Cerco do Jalapão', goal: 'Defenda o refúgio com Branor.' },
  counter: { title: 'O Contra-ataque', goal: 'Retome a aldeia ocupada.' },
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
  defeat: ['A aldeia caiu. Os sobreviventes cruzaram o lago nos barcos de pesca e marcharam para o Jalapão.', 'Branor abriu o Portão do Sol aos refugiados — e recusou entregar Ravian ao falcão.'],
  branorRefuge: [
    'Ninguém que lutou por nós dorme ao relento. Ergam a paliçada diante do abrigo; meus leais ficam ao lado de vocês.',
    'O falcão quer Ravian? Que venha buscá-lo atrás destas estacas. Eu não entrego um prisioneiro a quem ameaça o meu povo.',
  ],
  siegeBroken: 'O ataque se desfez diante da paliçada. Branor oferece os leais para retomar a sua aldeia.',
  counterGo: 'Os leais de Branor marcham ao seu lado. A guarnição do falcão ocupa a aldeia.',
  retaken: 'A aldeia é sua de novo. O almirante se rendeu na tenda de comando; a capitânia continua no píer.',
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
