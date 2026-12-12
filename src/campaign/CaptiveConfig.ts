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
  /** alarme: soldados do reino parados na aldeia saem ao encontro de invasores a até esta distância (m) */
  alarmR: 45,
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
  /** escolta (navio do rei): resistência mínima — abaixo dela foge com o rei para o mar aberto (nunca afunda) */
  escortMinHp: 0.4,
  /** recompensa da missão: o cofre de guerra do rei, achado no porão da capitânia (moedas de ouro, uma única vez) */
  reward: 5000,
  /** prisioneiros ajoelhados diante da tenda (no máximo; os outros ficam presos no porão) */
  maxKneel: 6,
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
  areia: { title: 'O Ataque à Aldeia da Areia', goal: 'Defenda o Portão do Sol ao lado dos leais de Branor.' },
  serra: { title: 'O Recuo à Serra', goal: 'Branor reúne os leais no refúgio da serra.' },
  counter: { title: 'O Contra-ataque', goal: 'Retome as aldeias ocupadas pelo falcão.' },
  prisoners: { title: 'Os Prisioneiros', goal: 'Interrogue os prisioneiros na tenda do almirante.' },
  crossing: { title: 'O Mar do Falcão', goal: 'Monte uma marinha de guerra para o contra-ataque à Ilha do Falcão.' },
} as const;
export type CcStage = keyof typeof CC_STAGES;

/** textos da história (cartões, diálogos) */
export const CC_TEXT = {
  custody: 'Ravian, vencido no Portão do Sol, foi trazido preso para a cela junto ao Salão Real.',
  scrollTitle: 'Um pergaminho com o selo do falcão',
  scrollFrom: 'Lacrado em cera bordô, chegou num barco de pesca vindo do mar.',
  arrival: 'Velas bordô no horizonte: a frota do falcão chegou à baía.',
  victory: ['O último invasor largou as armas no cais. A capitânia arriou o falcão e está presa ao píer.', 'O almirante, a piloto e os sobreviventes da frota foram feitos prisioneiros.'],
  /** o rei escapa (na escolta, ou num escaler se a escolta já não existe) */
  kingFled: 'Na confusão, o rei do falcão — o irmão de Ravian — escapou na escolta, que ganhou o mar aberto antes que alguém a alcançasse.',
  kingFledBoat: 'Na confusão, o rei do falcão — o irmão de Ravian — escapou num escaler para o mar aberto.',
  kingFlees: 'A escolta do falcão foge para o mar aberto com o rei a bordo',
  rewardTitle: 'O Cofre de Guerra',
  reward: ['No porão da capitânia estava o cofre de guerra do rei: o soldo da frota inteira, em moedas de ouro cunhadas com o falcão.', 'O rei fugiu, mas o ouro ficou.'],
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
  retaken: 'O falcão não tem mais ninguém em terra. O almirante e a tripulação se renderam na capitânia, que é levada ao píer do Porto.',
  admiral: [
    'Cumpri ordens do meu rei. Não espere de mim nem mapas nem desculpas.',
    'Ravian é irmão dele. Enquanto estiver preso aqui, outras frotas virão.',
  ],
  pilot: [
    'Meus marinheiros feridos estão no porão. Devolva-os à praia com água e um barco de pesca, e eu lhe mostro a carta de bordo.',
    'A rota não está nas estrelas — está nas marcas da costa. Sem mim, a capitânia não acha o porto.',
  ],
  pilotDeal: 'Devolver os feridos',
  /** interrogatório dos prisioneiros (uma vez cada; fica no diário como relatório) */
  intel: {
    strong: {
      title: 'Pontos fortes do falcão', who: 'O almirante', art: 'admiral' as const, needDeal: false,
      lines: [
        '“O que vocês venceram era a frota de desembarque. A marinha de guerra do meu rei ficou em casa: naus e galeões com duas cobertas de canhões, e tripulações que nasceram no convés.”',
        '“Nos canais da ilha patrulham as caravelas ligeiras do falcão, e as torres dos canais têm canhões. Quem entra num canal sem conhecê-lo não sai.”',
        '“A infantaria usa placas e o escudo do falcão. Luta em fileira cerrada e não recua sem ordem.”',
        '“O Porto do Falcão tem muralha de pedra, e à noite uma corrente de ferro fecha a entrada do canal grande entre as duas torres.”',
      ],
    },
    geo: {
      title: 'Geografia do reino do falcão', who: 'A piloto', art: 'pilot' as const, needDeal: true,
      lines: [
        '“O reino do falcão é uma ilha, do outro lado do mar. Por dentro ela é cortada por canais fundos, de costa a costa — por eles os navios vão de uma cidade à outra sem sair ao mar aberto.”',
        '“O canal grande leva ao Porto do Falcão, no meio da ilha, ao pé da fortaleza do rei. Os canais menores se ramificam entre as colinas e as aldeias.”',
        '“Ao norte há bancos de areia que só os pilotos da terra conhecem; ao sul, uma enseada rasa onde os pescadores puxam os barcos à praia — dá para desembarcar ali.”',
        '“Ninguém toma a ilha por terra: primeiro é preciso vencer no mar, e depois nos canais.”',
      ],
    },
    weak: {
      title: 'Pontos fracos do falcão', who: 'Os marinheiros feridos', art: 'fleet' as const, needDeal: true,
      lines: [
        '“Os navios de desembarque não levam canhões. Os de guerra levam — mas a pólvora vem de fora: a ilha não tem enxofre. Cada barril é contado.”',
        '“Quase não há cavalos no reino — as colinas não deixam. Uma carga de cavalaria em campo aberto desfaz a nossa fileira.”',
        '“Temos poucos arqueiros. E o trigo vem pelo mar: com a baía fechada, a cidade passa fome em poucas semanas.”',
        '“Desde que Ravian foi preso, os senhores das colinas murmuram contra o rei. Nem todos lutariam por ele.”',
      ],
    },
  },
  reportTitle: 'Relatório dos prisioneiros',
  route: [
    'A piloto abre a carta sobre a mesa da tenda: as marcas da costa levam a uma ilha do outro lado do mar, cortada por canais — e ao Porto do Falcão, no fundo do canal grande.',
    'A rota está aberta. Mas a capitânia sozinha não vence a marinha do falcão: o reino precisa de navios de guerra.',
  ],
  captured: 'A capitânia é sua: o falcão foi arriado e as velas trocadas pelas cores do reino.',
  depart: 'A frota do reino levanta âncora e sai pelo estreito rumo ao mar aberto.',
  end: ['A capitânia e os navios de guerra passam o estreito com as cores do reino e deixam a costa para trás. São dias de mar aberto até o Reino do Falcão.', 'Seguir viagem leva a frota ao outro lado do mar: a capitânia chega à ilha do irmão de Ravian com quem está a bordo. O reino fica guardado como está.'],
};
