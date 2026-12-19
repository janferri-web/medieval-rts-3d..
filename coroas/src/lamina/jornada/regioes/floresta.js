// Região 1 — A Floresta dos Antigos.
//
// Do sul (entrada, cedros gigantes) ao norte (dojo no alto da montanha): o caminho desce até o rio,
// cruza a ponte, passa pela clareira e sobe a Escadaria dos Espíritos até o Dojo das Folhas
// Vermelhas. Rotas secundárias: margem do riacho até a cachoeira e a gruta escondida atrás dela,
// bosque de bambu, templo abandonado, aldeia abandonada e o acampamento dos mercenários (com uma
// trilha pela crista e um atalho até a escadaria). Montanhas altas, penhascos e água funda fecham a
// região sem paredes invisíveis.
//
// Coordenadas: x = leste, z = norte, metros. Alturas absolutas do relevo (o desenho soma a altura do
// chão à posição de cada personagem).
import { criarTerreno, ruido, smooth, lerp, maisProximo, aoLongo, superficieEscada, superficieRet, segDist } from '../terreno.js';

const SEED = 7;
export const LIMITES = { x0: -200, z0: -215, x1: 200, z1: 235 };

// ------------------------------------------------------------------------------- locais
export const LOCAIS = [
  { id: 'cedros', n: 1, nome: 'Caminho dos Cedros', x: 0, z: -150, r: 30 },
  { id: 'riacho', n: 2, nome: 'Riacho das Pedras', x: -48, z: -42, r: 26 },
  { id: 'ponte', n: 3, nome: 'Ponte do Ronin', x: 0, z: -62, r: 16 },
  { id: 'templo', n: 4, nome: 'Templo Budista Abandonado', x: 64, z: -22, r: 22 },
  { id: 'clareira', n: 5, nome: 'Clareira dos Guerreiros', x: 2, z: 4, r: 24 },
  { id: 'bambu', n: 6, nome: 'Bosque de Bambu', x: -48, z: 52, r: 30 },
  { id: 'cachoeira', n: 7, nome: 'Cachoeira Sagrada', x: -110, z: 38, r: 20 },
  { id: 'gruta', n: 8, nome: 'Gruta dos Ancestrais', x: -148, z: 30, r: 12 },
  { id: 'aldeia', n: 9, nome: 'Aldeia Abandonada', x: 102, z: 32, r: 26 },
  { id: 'acampamento', n: 10, nome: 'Acampamento dos Mercenários', x: 98, z: 102, r: 26 },
  { id: 'escadaria', n: 11, nome: 'Escadaria dos Espíritos', x: 14, z: 112, r: 30 },
  { id: 'dojo', n: 12, nome: 'Dojo das Folhas Vermelhas', x: 22, z: 188, r: 30 },
];

// ------------------------------------------------------------------------------- água
// rio principal (da cachoeira para sudeste): y = superfície, fundo = profundidade no centro, w = largura
export const RIO = [
  { x: -111, z: 38, y: 6.0, fundo: 2.6, w: 14, flow: 0.4, rapids: 0.1 },
  { x: -104, z: 24, y: 5.7, fundo: 0.5, w: 8, flow: 1.6, rapids: 0.8 },
  { x: -88, z: 4, y: 5.1, fundo: 0.45, w: 9, flow: 1.5, rapids: 0.6 },
  { x: -68, z: -18, y: 4.5, fundo: 0.5, w: 10, flow: 1.4, rapids: 0.5 },
  { x: -48, z: -40, y: 4.0, fundo: 0.55, w: 11, flow: 1.3, rapids: 0.45 },
  { x: -26, z: -55, y: 3.6, fundo: 1.5, w: 13, flow: 1.0, rapids: 0.15 },
  { x: 0, z: -62, y: 3.35, fundo: 2.5, w: 15, flow: 0.8, rapids: 0 },
  { x: 26, z: -67, y: 3.15, fundo: 2.5, w: 16, flow: 0.8, rapids: 0 },
  { x: 62, z: -60, y: 2.85, fundo: 2.3, w: 16, flow: 0.8, rapids: 0.05 },
  { x: 100, z: -73, y: 2.55, fundo: 2.3, w: 17, flow: 0.8, rapids: 0 },
  { x: 150, z: -82, y: 2.25, fundo: 2.1, w: 18, flow: 0.8, rapids: 0.05 },
  { x: 215, z: -88, y: 2.0, fundo: 2.0, w: 18, flow: 0.8, rapids: 0 },
];
// riacho no alto do penhasco, que alimenta a cachoeira
export const RIACHO_ALTO = [
  { x: -178, z: 96, y: 28.6, fundo: 0.5, w: 4.5, flow: 1.2, rapids: 0.5 },
  { x: -158, z: 74, y: 28.1, fundo: 0.5, w: 5, flow: 1.3, rapids: 0.5 },
  { x: -138, z: 52, y: 27.6, fundo: 0.6, w: 5.5, flow: 1.6, rapids: 0.6 },
  { x: -121, z: 39, y: 27.3, fundo: 0.6, w: 6, flow: 2.2, rapids: 0.8 },
];
export const CACHOEIRA = { topo: { x: -120.2, y: 27.2, z: 38.5 }, base: { x: -117.4, y: 6.0, z: 38.5 }, largura: 6.5 };
// pedras no leito (geram espuma e dão para pisar nas rasas)
export const PEDRAS_RIO = [
  [-100, 19, 0.9], [-95, 12, 0.7], [-90, 6, 1.1], [-84, -1, 0.8], [-78, -7, 1.0], [-72, -14, 0.7],
  [-64, -22, 1.2], [-57, -30, 0.8], [-50, -36, 0.9], [-45, -44, 0.7], [-40, -47, 1.0], [-34, -51, 0.8],
  [42, -66, 1.2], [80, -66, 1.4], [125, -78, 1.1],
];

// ------------------------------------------------------------------------------- trilhas
// y opcional (altura desenhada); w = meia-largura; sem y, a trilha segue o relevo suavizado
export const TRILHAS = {
  principal: [
    { x: 0, z: -192, y: 14 }, { x: 4, z: -170 }, { x: -4, z: -146 }, { x: -8, z: -124 }, { x: -3, z: -100 },
    { x: 0, z: -84, y: 5.4 }, { x: 0, z: -72, y: 5.0, ponte: true }, { x: 0, z: -52, y: 5.2, ponte: true }, { x: 2, z: -42, y: 6.2 },
    { x: 7, z: -30, y: 7 }, { x: 3, z: -14 }, { x: 2, z: 4, y: 9 }, { x: 8, z: 28 }, { x: 10, z: 50 }, { x: 12, z: 66, y: 14 },
  ],
  margem: [
    { x: -3, z: -100 }, { x: -22, z: -84, y: 5.4 }, { x: -38, z: -64, y: 4.9 }, { x: -48, z: -44, y: 4.25 }, { x: -58, z: -26 }, { x: -76, z: -6 },
    { x: -92, z: 14 }, { x: -102, z: 20 }, { x: -110, z: 23, y: 6.4 }, { x: -114, z: 26, y: 6.5 },
  ],
  bambu: [{ x: 2, z: 4 }, { x: -18, z: 18 }, { x: -40, z: 44 }, { x: -62, z: 56 }, { x: -86, z: 54 }, { x: -102, z: 48, y: 6.7 }],
  // ledge atrás da cortina d'água até a boca da gruta
  atras: [{ x: -114, z: 26, y: 6.5 }, { x: -119, z: 29.5, y: 6.5 }, { x: -121.5, z: 33.5, y: 6.55 }, { x: -121.7, z: 37.5, y: 6.6 }],
  gruta: [{ x: -121.7, z: 37.5, y: 6.6 }, { x: -127, z: 34, y: 6.7 }, { x: -137, z: 32, y: 6.9 }, { x: -148, z: 30, y: 7.0 }],
  templo: [{ x: 7, z: -30 }, { x: 26, z: -32 }, { x: 44, z: -30, y: 6.4 }],
  aldeia: [{ x: 2, z: 4 }, { x: 28, z: 12 }, { x: 58, z: 22 }, { x: 84, z: 28, y: 10.5 }, { x: 102, z: 32, y: 10.5 }],
  templo_aldeia: [{ x: 70, z: -14, y: 12 }, { x: 84, z: 2 }, { x: 96, z: 18 }, { x: 100, z: 26, y: 10.5 }],
  acampamento: [{ x: 102, z: 40, y: 10.5 }, { x: 100, z: 58 }, { x: 96, z: 76, y: 22 }, { x: 96, z: 86, y: 24 }],
  crista: [{ x: 116, z: 40, y: 10.8 }, { x: 134, z: 60 }, { x: 138, z: 84 }, { x: 128, z: 110, y: 24.5 }, { x: 116, z: 112, y: 24 }],
  atalho: [{ x: 78, z: 106, y: 24 }, { x: 56, z: 112, y: 26 }, { x: 36, z: 114, y: 28 }, { x: 22, z: 112, y: 29.5 }],
};

// Escadaria dos Espíritos: lances em ziguezague (patamar de 3 m no começo de cada lance, com torii)
export const ESCADARIA = [
  { x: 12, z: 66, y: 14 }, { x: 6, z: 80, y: 18.6 }, { x: 22, z: 96, y: 25 }, { x: 22, z: 112, y: 29.5 },
  { x: 10, z: 124, y: 34.5 }, { x: 26, z: 138, y: 41.5 }, { x: 16, z: 152, y: 47.5 }, { x: 22, z: 164, y: 53 },
];

// platôs: x, z, r (raio plano), cai (largura da borda), y
const PLATOS = [
  { x: 0, z: -192, r: 10, cai: 14, y: 14 },
  { x: 8, z: -38, r: 7, cai: 8, y: 6.2 }, // santuário depois da ponte
  { x: 64, z: -22, r: 18, cai: 6, y: 12 }, // terraço do templo (sobe por escada)
  { x: 2, z: 4, r: 24, cai: 16, y: 9 }, // clareira
  { x: -48, z: 52, r: 16, cai: 20, y: 11 },
  { x: 102, z: 32, r: 22, cai: 16, y: 10.5 },
  { x: 98, z: 100, r: 24, cai: 10, y: 24 },
  { x: 12, z: 66, r: 7, cai: 10, y: 14 },
  { x: 22, z: 112, r: 6, cai: 6, y: 29.5 }, // patamar do atalho
  { x: 22, z: 190, r: 30, cai: 10, y: 55 }, // dojo
  { x: 22, z: 166, r: 5, cai: 5, y: 53 },
  { x: -148, z: 30, r: 9, cai: 1.2, y: 7.0 }, // câmara da gruta
];
// penhasco da cachoeira: platô alto a oeste
const ALTO_OESTE = { x: -178, z: 52, r: 54, cai: 3.2, y: 28 };

// escada de pedra do templo (do caminho até o terraço)
export const ESCADA_TEMPLO = { ax: 44, az: -30, bx: 52, bz: -26.5, y0: 6.4, y1: 12, hw: 1.6 };

// ------------------------------------------------------------------------------- relevo
const fbm = ruido(SEED, { freq: 0.0085, oitavas: 5 });
const det = ruido(SEED + 1, { freq: 0.09, oitavas: 2 });
const crista = ruido(SEED + 2, { freq: 0.02, oitavas: 4, fractal: 'Ridged' });
const largo = ruido(SEED + 3, { freq: 0.003, oitavas: 2 });

function macro(x, z) {
  // sobe do sul ao norte: entrada alta, vale do rio, clareira, montanha do dojo
  let y = lerp(15, 9, smooth(-200, -120, z));
  y = lerp(y, 5.5, smooth(-120, -82, z));
  y = lerp(y, 7, smooth(-45, -10, z));
  y = lerp(y, 11, smooth(-10, 50, z));
  y = lerp(y, 52, smooth(60, 175, z));
  y = lerp(y, 70, smooth(195, 235, z));
  // leste mais alto (acampamento na encosta)
  y += 14 * smooth(70, 150, x) * smooth(40, 110, z);
  return y;
}

function bordas(x, z) {
  // montanhas que fecham a região
  const L = LIMITES;
  const dx = Math.min(x - L.x0, L.x1 - x), dz = Math.min(z - L.z0, L.z1 - z);
  const e = Math.min(dx, dz);
  return (1 - smooth(4, 42, e)) * (34 + 22 * crista(x, z));
}

function trilhaEfeito(nos, x, z, y, hw, cai, perfil) {
  const hit = maisProximo(nos, x, z, hw + cai);
  if (!hit || hit.d > hw + cai) return y;
  if (aoLongo(hit, 'ponte', 0) > 0.5 && hit.a.ponte && hit.b.ponte) return y;
  const alvo = perfil(hit);
  const k = 1 - smooth(hw, hw + cai, hit.d);
  return lerp(y, alvo + det(x, z) * 0.05, k);
}

// perfis das trilhas sem y: usa o relevo base amostrado e suavizado ao longo dos nós
function prepararPerfis(base) {
  for (const nos of Object.values(TRILHAS)) for (const n of nos) if (n.y === undefined) n.y = base(n.x, n.z);
}

function carveRio(nos, x, z, y, banco = 10) {
  const hit = maisProximo(nos, x, z, 30);
  if (!hit) return y;
  const w = aoLongo(hit, 'w') / 2, wy = aoLongo(hit, 'y'), fundo = aoLongo(hit, 'fundo');
  const d = hit.d;
  if (d > w + banco) return y;
  // corte bem abaixo da água (túnel da gruta sob o riacho do alto): não mexe
  if (d > w && y < wy - 1.5) return y;
  if (d <= w) {
    const u = d / w;
    const bed = wy - fundo * Math.pow(1 - u * u, 0.6) - 0.08;
    return Math.min(y, bed);
  }
  // margem: sobe suave da água até o relevo (o chão ao lado do rio nunca fica abaixo da água)
  const k = smooth(0, banco, d - w);
  const margem = wy + 0.12 + (d - w) * 0.3;
  return lerp(margem, Math.max(y, wy + 0.15), k);
}

function relevoBase(x, z) {
  let y = macro(x, z) + fbm(x, z) * 7.5 + det(x, z) * 0.35 + largo(x, z) * 4 + bordas(x, z);
  return y;
}

function relevo(x, z) {
  let y = relevoBase(x, z);
  // penhasco alto a oeste (cachoeira)
  {
    const p = ALTO_OESTE;
    const d = Math.hypot(x - p.x, z - p.z) + crista(x * 2, z * 2) * 2.5;
    const k = 1 - smooth(p.r, p.r + p.cai, d);
    y = lerp(y, Math.max(y, p.y + fbm(x * 2, z * 2) * 1.5), k);
  }
  for (const p of PLATOS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d > p.r + p.cai) continue;
    y = lerp(y, p.y + det(x, z) * 0.08, 1 - smooth(p.r, p.r + p.cai, d));
  }
  const perfil = (hit) => aoLongo(hit, 'y');
  y = trilhaEfeito(TRILHAS.principal, x, z, y, 2.4, 6, perfil);
  y = trilhaEfeito(TRILHAS.margem, x, z, y, 1.8, 4, perfil);
  y = trilhaEfeito(TRILHAS.bambu, x, z, y, 1.6, 5, perfil);
  y = trilhaEfeito(TRILHAS.templo, x, z, y, 1.8, 4, perfil);
  y = trilhaEfeito(TRILHAS.aldeia, x, z, y, 1.9, 5, perfil);
  y = trilhaEfeito(TRILHAS.templo_aldeia, x, z, y, 1.4, 4, perfil);
  y = trilhaEfeito(TRILHAS.acampamento, x, z, y, 2.0, 5, perfil);
  y = trilhaEfeito(TRILHAS.crista, x, z, y, 1.2, 3, perfil);
  y = trilhaEfeito(TRILHAS.atalho, x, z, y, 1.6, 4, perfil);
  // escadaria: rampa sob os degraus, encosta íngreme dos lados
  y = trilhaEfeito(ESCADARIA, x, z, y, 2.2, 5, perfil);
  // borda atrás da cachoeira e túnel da gruta: corte de paredes retas
  y = trilhaEfeito(TRILHAS.atras, x, z, y, 1.3, 0.6, perfil);
  y = trilhaEfeito(TRILHAS.gruta, x, z, y, 1.5, 0.5, perfil);
  y = carveRio(RIO, x, z, y);
  y = carveRio(RIACHO_ALTO, x, z, y, 5);
  return y;
}

export function aguaEm(x, z) {
  for (const rio of [RIO, RIACHO_ALTO]) {
    const hit = maisProximo(rio, x, z, 12);
    if (!hit) continue;
    const w = aoLongo(hit, 'w') / 2;
    if (hit.d <= w) {
      const fx = hit.b.x - hit.a.x, fz = hit.b.z - hit.a.z, l = Math.hypot(fx, fz) || 1;
      const f = aoLongo(hit, 'flow');
      return { y: aoLongo(hit, 'y'), fundo: aoLongo(hit, 'fundo'), flow: [(fx / l) * f, (fz / l) * f], rapids: aoLongo(hit, 'rapids') };
    }
  }
  return null;
}

// ------------------------------------------------------------------------------- dados aleatórios
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------------------- construções
// tipo = construtor do kit de arquitetura; os colisores aproximados servem quando o kit não está
// carregado (testes); no navegador valem os do próprio modelo.
export const CONSTRUCOES = [
  // 01 entrada
  { tipo: 'restShrine', id: 'santuarioEntrada', x: 5, z: -186, rot: Math.PI * 0.85 },
  { tipo: 'stoneLantern', x: -3, z: -178, rot: 0, p: { kind: 'small' } },
  { tipo: 'jizo', x: 3.4, z: -165, rot: Math.PI, p: { kind: 'jizo' } },
  // 03 ponte
  { tipo: 'archedBridge', id: 'ponte', x: 0, z: -62, rot: 0, p: { span: 22, width: 3.0, rise: 1.2 } },
  { tipo: 'stoneLantern', x: -3.2, z: -76, rot: 0, p: { kind: 'kasuga' } },
  { tipo: 'stoneLantern', x: 3.2, z: -76, rot: 0, p: { kind: 'kasuga' } },
  // santuário depois da ponte
  { tipo: 'restShrine', id: 'santuarioPonte', x: 11, z: -38, rot: -Math.PI / 2 },
  { tipo: 'toriiGate', x: 2, z: -46, rot: 0, p: { height: 5.2, width: 4.8, color: 'vermilion', weathered: 0.6 } },
  // 04 templo
  { tipo: 'stoneStairs', id: 'escadaTemplo', x: 44, z: -30, rot: 0, escada: ESCADA_TEMPLO },
  { tipo: 'templeHall', id: 'templo', x: 66, z: -16, rot: Math.PI + 0.25, p: { w: 13, d: 10, ruined: 0.65 } },
  { tipo: 'bellTower', x: 54, z: -12, rot: Math.PI * 0.6 },
  { tipo: 'buddhaStatue', x: 74, z: -30, rot: -0.6, p: { kind: 'seated', height: 3.2 } },
  { tipo: 'stoneLantern', x: 56, z: -26, rot: 0.2, p: { kind: 'kasuga', moss: 0.9 } },
  { tipo: 'stoneLantern', x: 60, z: -31, rot: 0.2, p: { kind: 'yukimi', moss: 0.9 } },
  { tipo: 'jizo', x: 49, z: -33, rot: Math.PI * 0.9, p: { kind: 'jizo' } },
  // 05 clareira
  { tipo: 'restShrine', id: 'santuarioClareira', x: -14, z: -6, rot: 0.9 },
  // 07–08 cachoeira e gruta
  { tipo: 'smallShrine', x: -98, z: 30, rot: -2.2 },
  { tipo: 'caveAltar', id: 'altarGruta', x: -153, z: 31, rot: Math.PI / 2 },
  { tipo: 'buddhaStatue', x: -152, z: 25.5, rot: Math.PI / 2 + 0.4, p: { kind: 'seated', height: 1.8 } },
  { tipo: 'buddhaStatue', x: -152, z: 36, rot: Math.PI / 2 - 0.4, p: { kind: 'seated', height: 1.8 } },
  // 09 aldeia
  { tipo: 'minkaHouse', id: 'casa1', x: 94, z: 40, rot: Math.PI + 0.1, p: { w: 9, d: 7, ruined: 0.3 } },
  { tipo: 'minkaHouse', id: 'casa2', x: 113, z: 37, rot: Math.PI - 0.3, p: { w: 8, d: 6.5, ruined: 0.85 } },
  { tipo: 'minkaHouse', id: 'casa3', x: 108, z: 18, rot: -0.2, p: { w: 9, d: 7, ruined: 0.5 } },
  { tipo: 'well', x: 101, z: 29, rot: 0 },
  { tipo: 'ricePaddyAbandoned', x: 82, z: 46, rot: 0.15, p: { w: 14, d: 9 } },
  { tipo: 'ricePaddyAbandoned', x: 124, z: 22, rot: -0.3, p: { w: 12, d: 8 } },
  { tipo: 'woodenFence', x: 88, z: 30, rot: 1.4, p: { length: 7, broken: 0.5 } },
  { tipo: 'woodenFence', x: 116, z: 28, rot: 0.3, p: { length: 6, broken: 0.6 } },
  { tipo: 'woodenCart', x: 97, z: 22, rot: 0.8 },
  { tipo: 'restShrine', id: 'santuarioAldeia', x: 90, z: 20, rot: 0.8 },
  // 10 acampamento: paliçada em anel com portão a sudoeste e uma brecha a nordeste
  { tipo: 'palisadeRing', id: 'palicada', x: 98, z: 100, r: 21, portao: Math.PI * 1.15, brecha: Math.PI * 0.18 },
  { tipo: 'tent', x: 92, z: 108, rot: 0.4, p: { kind: 'jinmaku' } },
  { tipo: 'tent', x: 106, z: 108, rot: -0.5, p: { kind: 'lean' } },
  { tipo: 'tent', x: 108, z: 94, rot: -1.6, p: { kind: 'lean' } },
  { tipo: 'campfire', x: 98, z: 100, rot: 0 },
  { tipo: 'campfire', x: 88, z: 94, rot: 0 },
  { tipo: 'weaponRack', x: 101, z: 112, rot: Math.PI },
  { tipo: 'crateStack', x: 112, z: 102, rot: 0.3 },
  { tipo: 'crateStack', x: 86, z: 104, rot: -0.4 },
  { tipo: 'watchTower', x: 84, z: 88, rot: 0.6, p: { h: 6 } },
  { tipo: 'bannerPole', x: 93, z: 84, rot: 0 },
  { tipo: 'bannerPole', x: 101, z: 83, rot: 0 },
  // portão do atalho (abre por dentro do acampamento)
  { tipo: 'dojoGate', id: 'portaoAtalho', x: 70, z: 108, rot: Math.PI / 2 },
  // 11 escadaria: torii em cada patamar, lanternas, santuários
  ...ESCADARIA.slice(0, -1).map((n, i) => {
    const b = ESCADARIA[i + 1];
    return { tipo: 'toriiGate', x: n.x + (b.x - n.x) * 0.06, z: n.z + (b.z - n.z) * 0.06, rot: Math.atan2(b.x - n.x, b.z - n.z), p: { height: 5.6 - i * 0.1, width: 4.6, color: i % 3 === 2 ? 'stone' : 'vermilion', weathered: 0.5 + i * 0.05 } };
  }),
  ...ESCADARIA.slice(1, -1).map((n, i) => ({ tipo: 'stoneLantern', x: n.x + 2.8, z: n.z + 1, rot: 0, p: { kind: i % 2 ? 'kasuga' : 'yukimi', lit: i === 3 } })),
  { tipo: 'smallShrine', x: 27, z: 99, rot: -1.2 },
  { tipo: 'smallShrine', x: 5, z: 127, rot: 1.0 },
  { tipo: 'restShrine', id: 'santuarioEscadaria', x: 16, z: 68, rot: -0.6 },
  { tipo: 'restShrine', id: 'santuarioDojo', x: 26.5, z: 164, rot: -1.8 },
  // 12 dojo
  { tipo: 'dojoGate', id: 'portaoDojo', x: 22, z: 168, rot: 0 },
  { tipo: 'stoneWall', x: 22, z: 162, rot: 0, p: { length: 26, height: 2.6 } },
  { tipo: 'dojo', id: 'dojo', x: 22, z: 204, rot: Math.PI, p: { w: 18, d: 12 } },
  { tipo: 'stoneLantern', x: 12, z: 176, rot: 0, p: { kind: 'kasuga', lit: true } },
  { tipo: 'stoneLantern', x: 32, z: 176, rot: 0, p: { kind: 'kasuga', lit: true } },
];

// ------------------------------------------------------------------------------- vegetação
// biomas por ponto (0..1): cedro, bambu, bordo (vermelho), pinheiro (altitude), campo
function bioma(x, z, y) {
  const bam = 1 - smooth(18, 34, Math.hypot(x + 48, z - 52));
  const alt = smooth(30, 48, y);
  const dojo = 1 - smooth(20, 44, Math.hypot(x - 22, z - 186));
  const escad = 1 - smooth(10, 26, Math.hypot(x - 16, z - 120));
  return { bam, alt, dojo, escad };
}

// ------------------------------------------------------------------------------- encontros
// Cada encontro nasce quando o herói chega perto e volta ao estado inicial depois de um descanso
// (os chefes e mini-chefes, uma vez derrotados, ficam derrotados).
export const ENCONTROS = [
  { id: 'lobosCedros', x: -6, z: -128, r: 22, inimigos: [['bandido', 0, 0], ['bandido', 3, 2]], nome: 'Saqueadores do caminho' },
  { id: 'ronin', x: 0, z: -80, r: 16, inimigos: [['ronin', 0, 4, Math.PI]], chefe: 'mini', recompensa: 'salgueiro', nome: 'Ronin da Ponte' },
  { id: 'riacho', x: -56, z: -30, r: 20, inimigos: [['bandido', 0, 0], ['lanceiroBandido', 3, -2], ['bandido', -3, 3]] },
  { id: 'templo', x: 64, z: -20, r: 18, inimigos: [['sohei', 0, 3, Math.PI]], chefe: 'mini', recompensa: 'clarao', nome: 'Monge Guardião' },
  { id: 'clareira', x: 2, z: 8, r: 22, inimigos: [['ashigaru', -4, 4], ['ashigaru', 4, 5], ['lanceiroBandido', 0, 9], ['bandido', -7, 10]], nome: 'Clareira dos Guerreiros' },
  { id: 'bambu', x: -46, z: 50, r: 22, inimigos: [['shinobi', -2, 4], ['shinobi', 4, -3], ['shinobi', -6, -6]], nome: 'Emboscada no bambu' },
  { id: 'gruta', x: -146, z: 30, r: 10, inimigos: [['mestre', -3, 0, Math.PI / 2]], chefe: 'mini', recompensa: 'garras', nome: 'Mestre Ancestral' },
  { id: 'aldeia', x: 102, z: 30, r: 22, inimigos: [['bandido', -4, 4], ['bandido', 5, 2], ['arqueiro', 8, 10], ['brutamontes', 0, -4]] },
  { id: 'acampamentoFora', x: 96, z: 80, r: 18, inimigos: [['arqueiro', -5, 6], ['ashigaru', 3, 4], ['arqueiro', 6, 10]] },
  { id: 'acampamento', x: 98, z: 100, r: 24, inimigos: [['ashigaru', -6, 4], ['ashigaru', 6, 4], ['lanceiroBandido', -3, -6], ['arqueiro', 9, 8], ['arqueiro', -9, 9], ['comandante', 0, 6, Math.PI]], chefe: 'mini', recompensa: 'quebraElmos', nome: 'Comandante Kurogane' },
  { id: 'escadaria', x: 14, z: 104, r: 22, inimigos: [['samurai', 0, 2], ['samurai', 4, -6]], nome: 'Guardas da Escadaria' },
  { id: 'dojo', x: 22, z: 190, r: 26, inimigos: [['general', 0, 6, Math.PI]], chefe: 'regiao', recompensa: 'silencio', nome: 'General Silencioso' },
];

// itens no chão (interação manual)
export const ITENS = [
  { id: 'ervasEntrada', item: 'ervas', x: -8, z: -160 },
  { id: 'wakizashiAldeia', item: 'wakizashi', x: 94.5, z: 41.5, dentro: 'casa1' },
  { id: 'acolchoado', item: 'acolchoado', x: 109, z: 18.8, dentro: 'casa3' },
  { id: 'falcao', item: 'falcao', x: 128, z: 108, nota: 'pergaminho na crista, junto à brecha da paliçada' },
  { id: 'redemoinho', item: 'redemoinho', x: -66, z: 60, nota: 'pergaminho num altar no bosque de bambu' },
  { id: 'raiz', item: 'raiz', x: 66, z: -14.5, dentro: 'templo' },
  { id: 'tempestade', item: 'tempestade', x: -128, z: 86, nota: 'no alto do penhasco, junto ao riacho' },
  { id: 'manto', item: 'manto', x: -112, z: 24.5 },
  { id: 'ervasPonte', item: 'ervas', x: 14, z: -40 },
  { id: 'ervasBambu', item: 'ervas', x: -30, z: 34 },
  { id: 'ervasEscadaria', item: 'ervas', x: 26, z: 138 },
  { id: 'couro', item: 'couro', x: 90, z: 110 },
  { id: 'placas', item: 'placas', x: 22, z: 210, nota: 'dentro do dojo' },
  { id: 'moedas1', item: 'moedas', qtd: 40, x: 101, z: 31 },
  { id: 'moedas2', item: 'moedas', qtd: 60, x: 107, z: 112 },
];

export const SANTUARIOS = CONSTRUCOES.filter((c) => c.tipo === 'restShrine').map((c) => ({ id: c.id, x: c.x, z: c.z, rot: c.rot }));
export const INICIO = { x: 0, z: -190, yaw: 0, santuario: 'santuarioEntrada' };

// ------------------------------------------------------------------------------- montagem
/** Monta a região (terreno, superfícies, obstáculos, vegetação). Determinístico. */
export function criarFloresta({ comVegetacao = true } = {}) {
  prepararPerfis(relevoBase);
  const L = LIMITES;
  const T = criarTerreno({
    ...L,
    relevo,
    agua: aguaEm,
    declive: 0.44,
    aguaFunda: 0.9,
    dentro: (x, z) => x > L.x0 + 6 && x < L.x1 - 6 && z > L.z0 + 6 && z < L.z1 - 6,
  });
  // superfícies: ponte, escadas, pisos das construções principais
  const PO = CONSTRUCOES.find((c) => c.id === 'ponte');
  T.addSuperficie(superficieRet({ x: PO.x, z: PO.z, w: PO.p.width, d: PO.p.span, rot: 0, h: 5.05, arco: PO.p.rise, eixo: 'z' }));
  T.addSuperficie(superficieEscada(ESCADA_TEMPLO));
  for (let i = 0; i < ESCADARIA.length - 1; i++) {
    const a = ESCADARIA[i], b = ESCADARIA[i + 1];
    T.addSuperficie(superficieEscada({ ax: a.x, az: a.z, bx: b.x, bz: b.z, y0: a.y, y1: b.y, hw: 1.9, patamar: 2, patamarFim: 2 }));
    // patamar de pedra na virada (une o fim de um lance ao começo do outro)
    T.addSuperficie(superficieRet({ x: a.x, z: a.z, w: 4.2, d: 4.2, rot: Math.atan2(b.x - a.x, b.z - a.z), h: a.y }));
  }
  const fim = ESCADARIA[ESCADARIA.length - 1];
  T.addSuperficie(superficieRet({ x: fim.x, z: fim.z, w: 4.6, d: 4.6, h: fim.y }));
  // paredes da ponte (corrimãos)
  const hs = PO.p.span / 2, hw = PO.p.width / 2 + 0.05;
  T.paredes.push({ x1: PO.x - hw, z1: PO.z - hs + 0.8, x2: PO.x - hw, z2: PO.z + hs - 0.8, r: 0.12 });
  T.paredes.push({ x1: PO.x + hw, z1: PO.z - hs + 0.8, x2: PO.x + hw, z2: PO.z + hs - 0.8, r: 0.12 });
  // pegadas aproximadas das construções (substituídas pelos colisores do kit no navegador)
  for (const c of CONSTRUCOES) pegadaAproximada(T, c);

  const veg = comVegetacao ? espalharVegetacao(T) : null;
  if (veg) for (const o of veg.colisores) T.obstaculos.push(o);
  // pedras do rio (dá para pisar nas rasas — degrau baixo)
  for (const [x, z, r] of PEDRAS_RIO) T.obstaculos.push({ x, z, r: r * 0.8, h: 0.5, kind: 'pedraRio' });
  T.calcularBloqueio();
  T.indexar();
  return {
    nome: 'A Floresta dos Antigos',
    terreno: T,
    locais: LOCAIS,
    rio: RIO,
    riachoAlto: RIACHO_ALTO,
    cachoeira: CACHOEIRA,
    pedrasRio: PEDRAS_RIO,
    trilhas: TRILHAS,
    escadaria: ESCADARIA,
    construcoes: CONSTRUCOES,
    vegetacao: veg,
    encontros: ENCONTROS,
    itens: ITENS,
    santuarios: SANTUARIOS,
    inicio: INICIO,
    aguaEm,
    bioma,
  };
}

/** colisores aproximados por tipo de construção (testes e antes do kit carregar) */
export function pegadaAproximada(T, c) {
  const P = (x, z, r, h) => T.obstaculos.push({ x: c.x + x, z: c.z + z, r, ...(h !== undefined ? { h } : {}), kind: c.tipo, dono: c.id ?? c.tipo });
  const rot = c.rot ?? 0, co = Math.cos(rot), si = Math.sin(rot);
  const W = (x1, z1, x2, z2, r = 0.2) => {
    const a = [c.x + x1 * co + z1 * si, c.z - x1 * si + z1 * co], b = [c.x + x2 * co + z2 * si, c.z - x2 * si + z2 * co];
    T.paredes.push({ x1: a[0], z1: a[1], x2: b[0], z2: b[1], r, dono: c.id ?? c.tipo, aprox: true });
  };
  switch (c.tipo) {
    case 'stoneLantern': P(0, 0, 0.45); break;
    case 'jizo': case 'buddhaStatue': P(0, 0, c.p?.height > 2 ? 1.6 : 0.5); break;
    case 'restShrine': P(0, 0, 0.8); break;
    case 'smallShrine': P(0, 0, 0.9); break;
    case 'well': P(0, 0, 0.9); break;
    case 'bellTower': P(0, 0, 2.2); break;
    case 'toriiGate': {
      const hw = (c.p?.width ?? 5) / 2;
      W(-hw, 0, -hw, 0.01, 0.3);
      W(hw, 0, hw, 0.01, 0.3);
      break;
    }
    case 'campfire': P(0, 0, 0.7); break;
    case 'tent': P(0, 0, 2.0); break;
    case 'crateStack': P(0, 0, 1.0, 1.1); break;
    case 'weaponRack': W(-1, 0, 1, 0, 0.25); break;
    case 'watchTower': P(0, 0, 1.6); break;
    case 'bannerPole': P(0, 0, 0.2); break;
    case 'woodenCart': P(0, 0, 1.1); break;
    case 'woodenFence': W(-(c.p?.length ?? 6) / 2, 0, (c.p?.length ?? 6) / 2, 0, 0.12); break;
    case 'stoneWall': {
      const L = (c.p?.length ?? 20) / 2;
      // muro com abertura no meio (portão)
      W(-L, 0, -2.6, 0, 0.5);
      W(2.6, 0, L, 0, 0.5);
      break;
    }
    case 'dojoGate': W(-2.2, 0, -2.2, 0.01, 0.35); W(2.2, 0, 2.2, 0.01, 0.35); break;
    case 'templeHall': case 'minkaHouse': case 'dojo': {
      const w = (c.p?.w ?? 10) / 2, d = (c.p?.d ?? 8) / 2;
      // paredes com a porta na frente (+Z local); por dentro é piso (superfície do kit no navegador)
      W(-w, -d, w, -d);
      W(-w, -d, -w, d);
      W(w, -d, w, d);
      W(-w, d, -1.6, d);
      W(1.6, d, w, d);
      break;
    }
    case 'palisadeRing': {
      const n = 28;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
        const gap = (g) => Math.abs(Math.atan2(Math.sin(am - g), Math.cos(am - g))) < 0.2;
        if (gap(c.portao) || gap(c.brecha)) continue;
        T.paredes.push({ x1: c.x + Math.sin(a0) * c.r, z1: c.z + Math.cos(a0) * c.r, x2: c.x + Math.sin(a1) * c.r, z2: c.z + Math.cos(a1) * c.r, r: 0.3, dono: c.id });
      }
      break;
    }
    default:
      break;
  }
}

/** espalha a vegetação por bioma, longe das trilhas, da água e das construções */
function espalharVegetacao(T) {
  const R = rng(SEED * 31 + 5);
  const L = LIMITES;
  const out = { cedar: [], cedarYoung: [], bamboo: [], maple: [], pine: [], fern: [], grassTall: [], shrub: [], mossRock: [], log: [], stump: [], reeds: [], flowers: [], colisores: [] };
  const livre = (x, z, folga, platos = true) => {
    for (const nos of [...Object.values(TRILHAS), ESCADARIA]) {
      const h = maisProximo(nos, x, z, folga + 3);
      if (h && h.d < folga + 2.4) return false;
    }
    if (platos) for (const p of PLATOS) if (Math.hypot(x - p.x, z - p.z) < p.r + folga * 0.5) return false;
    for (const c of CONSTRUCOES) {
      const r = c.tipo === 'palisadeRing' ? c.r + 2 : c.p?.w ? Math.max(c.p.w, c.p.d ?? 0) * 0.75 : c.p?.span ? c.p.span * 0.6 : 3;
      if (Math.hypot(x - c.x, z - c.z) < r + folga) return false;
    }
    const w = aguaEm(x, z);
    if (w) return false;
    return true;
  };
  const tenta = (n, fn) => {
    for (let i = 0; i < n; i++) fn(L.x0 + 8 + R() * (L.x1 - L.x0 - 16), L.z0 + 8 + R() * (L.z1 - L.z0 - 16));
  };
  const minD = (lst, x, z, d) => lst.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > d * d);
  // cedros (gigantes no sul e ao longo do caminho dos cedros; menos acima de 30 m)
  tenta(5200, (x, z) => {
    const y = T.chao(x, z);
    const b = bioma(x, z, y);
    if (b.bam > 0.3 || b.dojo > 0.3) return;
    const dens = (1 - b.alt * 0.8) * (z < -95 ? 1 : 0.55) * (Math.hypot(x - 2, z - 4) < 36 ? 0.1 : 1);
    if (R() > dens * 0.5) return;
    if (!livre(x, z, 2.2)) return;
    const gigante = z < -100 && R() < 0.35;
    const s = gigante ? 1.25 + R() * 0.45 : 0.7 + R() * 0.5;
    if (!minD(out.cedar, x, z, 5.5 * s)) return;
    out.cedar.push({ x, y, z, s, r: R() * 6.283, v: R() });
    out.colisores.push({ x, z, r: 0.75 * s, kind: 'tronco' });
  });
  tenta(2600, (x, z) => {
    const y = T.chao(x, z);
    const b = bioma(x, z, y);
    if (b.bam > 0.3 || !livre(x, z, 1.4)) return;
    if (R() > 0.45) return;
    if (!minD(out.cedarYoung, x, z, 3.2)) return;
    out.cedarYoung.push({ x, y, z, s: 0.6 + R() * 0.6, r: R() * 6.283, v: R() });
    out.colisores.push({ x, z, r: 0.3, kind: 'tronco' });
  });
  // bambu: denso no bosque, corredor pela trilha
  for (let i = 0; i < 14000; i++) {
    const a = R() * 6.283, rr = Math.sqrt(R()) * 36;
    const x = -48 + Math.sin(a) * rr, z = 52 + Math.cos(a) * rr;
    const y = T.chao(x, z);
    const b = bioma(x, z, y);
    if (b.bam < 0.12 || R() > b.bam * 0.9) continue;
    if (!livre(x, z, 0.3, false)) continue;
    out.bamboo.push({ x, y, z, s: 0.75 + R() * 0.45, r: R() * 6.283, v: R() });
    if (R() < 0.25) out.colisores.push({ x, z, r: 0.12, kind: 'bambu' });
  }
  // bordos vermelhos: dojo e escadaria; alguns no templo
  tenta(3000, (x, z) => {
    const y = T.chao(x, z);
    const b = bioma(x, z, y);
    const t = Math.hypot(x - 64, z + 22) < 40 ? 0.25 : 0;
    const p = Math.max(b.dojo, b.escad * 0.7, t);
    if (R() > p || !livre(x, z, 1.6)) return;
    if (!minD(out.maple, x, z, 5)) return;
    out.maple.push({ x, y, z, s: 0.7 + R() * 0.5, r: R() * 6.283, v: R() });
    out.colisores.push({ x, z, r: 0.35, kind: 'tronco' });
  });
  // pinheiros na altitude e nas cristas
  tenta(3000, (x, z) => {
    const y = T.chao(x, z);
    const b = bioma(x, z, y);
    if (R() > b.alt * 0.7 || b.dojo > 0.5 || !livre(x, z, 1.8)) return;
    if (!minD(out.pine, x, z, 5)) return;
    out.pine.push({ x, y, z, s: 0.7 + R() * 0.6, r: R() * 6.283, v: R() });
    out.colisores.push({ x, z, r: 0.4, kind: 'tronco' });
  });
  // sub-bosque e chão
  tenta(9000, (x, z) => {
    const y = T.chao(x, z);
    const b = bioma(x, z, y);
    if (!livre(x, z, 0.2)) return;
    const k = R();
    if (b.bam > 0.4) return;
    if (k < 0.32 && b.alt < 0.6) out.fern.push({ x, y, z, s: 0.7 + R() * 0.7, r: R() * 6.283, v: R() });
    else if (k < 0.45) out.shrub.push({ x, y, z, s: 0.7 + R() * 0.7, r: R() * 6.283, v: R() });
    else if (k < 0.52 && Math.hypot(x - 2, z - 4) < 40) out.flowers.push({ x, y, z, s: 0.8 + R() * 0.5, r: R() * 6.283, v: R() });
    else if (k < 0.62 && Math.hypot(x - 2, z - 4) < 44) out.grassTall.push({ x, y, z, s: 0.8 + R() * 0.6, r: R() * 6.283, v: R() });
  });
  tenta(1400, (x, z) => {
    const y = T.chao(x, z);
    if (!livre(x, z, 1.5) || R() > 0.5) return;
    const s = 0.5 + R() * 1.6;
    if (!minD(out.mossRock, x, z, 3 * s)) return;
    out.mossRock.push({ x, y, z, s, r: R() * 6.283, v: R() });
    if (s > 0.9) out.colisores.push({ x, z, r: 0.85 * s, h: s > 1.6 ? undefined : 0.75 * s, kind: 'pedra' });
  });
  tenta(500, (x, z) => {
    const y = T.chao(x, z);
    if (z > 60 || !livre(x, z, 3) || R() > 0.5) return;
    const r = R() * 6.283;
    out.log.push({ x, y, z, s: 0.8 + R() * 0.5, r, v: R() });
    for (let k = -2; k <= 2; k++) out.colisores.push({ x: x + Math.sin(r) * k * 1.1, z: z + Math.cos(r) * k * 1.1, r: 0.45, h: 0.6, kind: 'tronco caído' });
  });
  tenta(600, (x, z) => {
    if (!livre(x, z, 1) || R() > 0.6) return;
    out.stump.push({ x, y: T.chao(x, z), z, s: 0.7 + R() * 0.6, r: R() * 6.283, v: R() });
  });
  // juncos nas margens
  for (let i = 0; i < RIO.length - 1; i++) {
    const a = RIO[i], b = RIO[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    for (let k = 0; k < len * 2.2; k++) {
      const t = R(), lado = R() < 0.5 ? -1 : 1;
      const w = lerp(a.w, b.w, t) / 2 + 0.3 + R() * 2.2;
      const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
      const x = lerp(a.x, b.x, t) + nx * w * lado, z = lerp(a.z, b.z, t) + nz * w * lado;
      if (aguaEm(x, z) || !livre(x, z, -1.2, false)) continue;
      out.reeds.push({ x, y: T.chao(x, z), z, s: 0.7 + R() * 0.6, r: R() * 6.283, v: R() });
    }
  }
  // clareira: capim alto e flores
  for (let i = 0; i < 2600; i++) {
    const a = R() * 6.283, rr = 6 + Math.sqrt(R()) * 38;
    const x = 2 + Math.sin(a) * rr, z = 4 + Math.cos(a) * rr;
    if (!livre(x, z, -1.4, false)) continue;
    const y = T.chao(x, z);
    if (R() < 0.6) out.grassTall.push({ x, y, z, s: 0.7 + R() * 0.7, r: R() * 6.283, v: R() });
    else out.flowers.push({ x, y, z, s: 0.8 + R() * 0.5, r: R() * 6.283, v: R() });
  }
  return out;
}

export { segDist };
