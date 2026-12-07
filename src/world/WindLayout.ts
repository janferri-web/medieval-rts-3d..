/**
 * País do Vento — organização territorial (posições escolhidas sobre o relevo real: mapas de
 * declividade/água/trilhas em `scripts/pv` e amostragens de altura no jogo).
 *
 *  - Capital (Aldeia da Areia): planície de areia firme das Areias entre o cordão de dunas, o
 *    Córrego das Dunas (água a norte) e a estrada da sela; muralha retangular no patamar 28,6 m.
 *  - Porto: margem nordeste do lago (Chapada), água funda a 15 m da margem, ligado ao ramal leste.
 *  - Minas no sopé do Morro da Baleia (ouro/ferro ao pé dos paredões, argila nas bordas secas das
 *    veredas), povoado mineiro ao sul do morro, povoado agrícola junto ao córrego, acampamento
 *    militar no campo aberto entre o porto e o morro, torres nos cruzamentos e trechos expostos.
 *
 * O relevo só muda nos patamares e estradas listados aqui (depois dos instantâneos usados pela
 * vegetação aprovada): fora deles a paisagem continua a mesma.
 */

export type V2 = [number, number];

/** Patamar nivelado: círculo (r) ou retângulo (hx/hz), altura fixa ou média do terreno, borda suave. */
export interface WindPad {
  id: string;
  x: number;
  z: number;
  r?: number;
  hx?: number;
  hz?: number;
  /** altura alvo (m); ausente = média do relevo sob o patamar (+ dh) */
  h?: number;
  dh?: number;
  /** largura (m) da transição até o relevo original */
  blend: number;
}

/** Muralha da capital (retângulo; frente +Z exterior no trecho sul). Medidas em múltiplos dos módulos. */
export const WIND_CAPITAL = {
  name: 'Aldeia da Areia',
  x0: 8,
  x1: 105.4,
  z0: -922,
  z1: -855.6,
  h: 28.6,
  get cx() {
    return (this.x0 + this.x1) / 2;
  },
  get cz() {
    return (this.z0 + this.z1) / 2;
  },
};

export const WIND_PADS: WindPad[] = [
  // capital: patamar interno + 6 m fora da muralha (rua de ronda), transição longa no relevo
  { id: 'capital', x: (8 + 105.4) / 2, z: (-922 - 855.6) / 2, hx: (105.4 - 8) / 2 + 6, hz: (922 - 855.6) / 2 + 6, h: 28.6, blend: 22 },
  { id: 'agri', x: -22, z: -1000, r: 20, blend: 14 },
  { id: 'minVillage', x: 130, z: -434, r: 17, blend: 12 },
  { id: 'goldA', x: 100, z: -456, r: 6.5, blend: 6 },
  { id: 'ironA', x: 150, z: -461, r: 6.5, blend: 6 },
  { id: 'goldB', x: 221, z: -499, r: 6, blend: 5 },
  { id: 'ironB', x: 140, z: -588, r: 6.5, blend: 6 },
  { id: 'clayA', x: 219, z: -427, r: 6, dh: -0.25, blend: 5 },
  { id: 'clayB', x: 165, z: -628, r: 6, dh: -0.25, blend: 5 },
  // porto: terraço do armazém (alto da margem) e cais/rampa cortados no barranco
  { id: 'port', x: 204, z: -292, hx: 15, hz: 8, blend: 9 },
  { id: 'quay', x: 212, z: -271.5, hx: 7, hz: 3.2, h: 1.55, blend: 4 },
  { id: 'camp', x: 140, z: -316, r: 16, blend: 12 },
  // torres de vigia
  { id: 'towerCross', x: 70, z: -826, r: 4, blend: 5 },
  { id: 'towerPort', x: 190, z: -312, r: 4, blend: 5 },
  { id: 'towerMorro', x: 242, z: -472, r: 4, blend: 5 },
  { id: 'towerAgri', x: 22, z: -962, r: 4, blend: 5 },
];

/** Estradas do País do Vento (mesmo sistema das trilhas: perfil com rampa máxima, carimbo pelo eixo). */
export const WIND_ROADS: { id: string; pts: V2[]; w: number; grade?: number; /** rua sobre patamar: sem perfil nem rebaixo */ flat?: boolean }[] = [
  // ruas da capital (terra batida sobre o patamar de areia firme)
  { id: 'ruaPrincipal', w: 5.2, flat: true, pts: [[56.7, -857], [56.7, -880], [56.7, -900], [56.7, -921]] },
  { id: 'ruaTransversal', w: 4.4, flat: true, pts: [[11, -890.5], [35, -890.5], [56.7, -890.5], [78, -890.5], [94, -890.5]] },
  { id: 'travessaFerreiro', w: 3.6, flat: true, pts: [[72.6, -858.5], [72.6, -875], [72.6, -890]] },
  { id: 'travessaEstabulo', w: 3.2, flat: true, pts: [[72.6, -871.4], [80, -871.4], [92, -871.4]] },
  { id: 'largoMercado', w: 5.5, flat: true, pts: [[18, -870], [34, -870], [50, -870], [54, -870]] },
  { id: 'patioPalacio', w: 5.0, flat: true, pts: [[32, -896], [32, -890.5]] },
  { id: 'patioTreino', w: 12, flat: true, pts: [[78, -903], [90, -903]] },
  { id: 'ruaOeste', w: 3.2, flat: true, pts: [[17.5, -878.5], [17.5, -890.5], [17.5, -905]] },
  // portão sul da capital → entroncamento da sela (trilha existente até o Morro e o porto)
  { id: 'capSul', w: 3.6, grade: 0.12, pts: [[56.7, -850], [56.6, -840], [56.2, -828], [56, -815]] },
  // portão norte → povoado agrícola (pela margem sul do córrego)
  { id: 'agri', w: 3.0, grade: 0.14, pts: [[56.7, -928], [50, -940], [36, -952], [18, -966], [0, -980], [-14, -992], [-20, -998]] },
  // ramal leste da Chapada → porto (terraço) → rampa até o cais
  { id: 'porto', w: 3.4, grade: 0.14, pts: [[208, -322], [207, -312], [205, -303], [204, -296]] },
  { id: 'cais', w: 3.0, grade: 0.24, pts: [[198, -288], [204, -283], [210, -279], [213, -275], [213, -272]] },
  // trilha do Morro → povoado mineiro → ouro (sul) e ferro (sul)
  { id: 'minas', w: 3.0, grade: 0.2, pts: [[213, -432], [196, -436], [176, -436], [150, -436], [136, -436]] },
  { id: 'ouroA', w: 2.6, grade: 0.24, pts: [[124, -440], [114, -446], [104, -452]] },
  { id: 'ferroA', w: 2.6, grade: 0.24, pts: [[150, -440], [150, -448], [150, -456], [150, -461]] },
  { id: 'ouroB', w: 2.6, grade: 0.24, pts: [[230, -497], [225, -498]] },
  // ferro norte: da trilha do contorno da cabeça do Morro
  { id: 'ferroB', w: 2.6, grade: 0.24, pts: [[176, -634], [166, -622], [154, -606], [144, -594]] },
  // acampamento militar (ramal leste da Chapada)
  { id: 'acamp', w: 3.0, grade: 0.16, pts: [[150, -292], [146, -300], [142, -308]] },
];

/** Jazidas (posição do bloco de minério ao pé do paredão; a área de trabalho é o patamar). */
export const WIND_DEPOSITS: { id: string; kind: 'gold' | 'iron' | 'clay'; x: number; z: number; seed: number }[] = [
  { id: 'goldA', kind: 'gold', x: 100, z: -462.5, seed: 61 },
  { id: 'ironA', kind: 'iron', x: 150, z: -467.5, seed: 62 },
  { id: 'goldB', kind: 'gold', x: 214.5, z: -500, seed: 63 },
  { id: 'ironB', kind: 'iron', x: 140, z: -581.5, seed: 64 },
  { id: 'clayA', kind: 'clay', x: 219, z: -427, seed: 65 },
  { id: 'clayB', kind: 'clay', x: 165, z: -628, seed: 66 },
];
