import { Simplex2 } from '../utils/noise';
import { saturate, smoothstep, lerp } from '../utils/math';
import {
  ANDES,
  BUILDING_PADS,
  CASTLE_SITE,
  CORDILLERA,
  DEPOSITS,
  LAKE_BLOBS,
  LAKE_ISLANDS,
  MAP,
  MEADOW_BLOBS,
  OUTCROPS,
  PATHS,
  ANDES_LAKE,
  VILLAGE,
  TRIBE,
  TRIBE_LAYOUT,
  CHAPADA,
  WHALE,
  VEREDAS,
  CHAPADA_PATHS,
  AREIAS,
  AREIAS_PATHS,
} from './MapConfig';
import { WIND_PADS, WIND_ROADS, WIND_CAPITAL } from './WindLayout';
import { makeAreiasHeight, makeAreiasMask } from './Areias';
import { makeAreiasZones } from './AreiasZones';
import { TerrainType, WorldMap } from './WorldMap';
import { ScalarGrid } from './Grid';
import { applyFalconSea } from './FalconIsle';
import { generateFalconRealm } from './FalconRealm';
import { IN_FALCON } from './Region';

/** União suave (smooth-min) de distâncias. */
function smin(a: number, b: number, k: number) {
  const h = saturate(0.5 + (0.5 * (b - a)) / k);
  return lerp(b, a, h) - k * h * (1 - h);
}

/** Curva Catmull-Rom amostrada a cada `step` metros. */
export function sampleSpline(pts: [number, number][], step = 1): { x: number; z: number; tx: number; tz: number }[] {
  const out: { x: number; z: number; tx: number; tz: number }[] = [];
  const P = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const dcr = (a: number, b: number, c: number, d: number) => 0.5 * (-a + c + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (-a + 3 * b - 3 * c + d) * t2);
      const tx = dcr(p0[0], p1[0], p2[0], p3[0]), tz = dcr(p0[1], p1[1], p2[1], p3[1]);
      const l = Math.hypot(tx, tz) || 1;
      out.push({ x: cr(p0[0], p1[0], p2[0], p3[0]), z: cr(p0[1], p1[1], p2[1], p3[1]), tx: tx / l, tz: tz / l });
    }
  }
  const last = pts[pts.length - 1];
  const prev = out[out.length - 1];
  out.push({ x: last[0], z: last[1], tx: prev?.tx ?? 1, tz: prev?.tz ?? 0 });
  return out;
}

/** Percorre as células da grade dentro de um raio em volta de (x,z). */
function stamp(g: ScalarGrid, x: number, z: number, r: number, fn: (i: number, cx: number, cz: number, d: number) => void) {
  const i0 = Math.max(0, Math.floor((x - r - g.x0) * g.resolution)), i1 = Math.min(g.sizeX - 1, Math.ceil((x + r - g.x0) * g.resolution));
  const j0 = Math.max(0, Math.floor((z - r - g.z0) * g.resolution)), j1 = Math.min(g.sizeZ - 1, Math.ceil((z + r - g.z0) * g.resolution));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const cx = g.coordX(i), cz = g.coordZ(j);
      const d = Math.hypot(cx - x, cz - z);
      if (d <= r) fn(j * g.sizeX + i, cx, cz, d);
    }
}

/**
 * Relevo do território andino (planalto, contrafortes e cordilheira). Também usado pela
 * malha distante das montanhas, garantindo continuidade na borda dos dados.
 * `grand` (0..1) acrescenta os maciços mais altos que só existem ao longe.
 */
export function makePunaHeight() {
  const n = new Simplex2(MAP.seed);
  const n2 = new Simplex2(MAP.seed + 101);
  const nA = new Simplex2(MAP.seed + 303);
  const nM = new Simplex2(MAP.seed + 404);
  return (x: number, z: number, grand = 0) => {
    // planalto da puna: mais alto, colinas suaves e amplas, microrrelevo de tufos
    const rise = smoothstep(ANDES.west, CORDILLERA.foot, x);
    let hp = 11 + rise * 6 + nA.fbm(x / 170, z / 170, 4) * 5.5 + nA.fbm(x / 55 + 3, z / 55, 3) * 1.7 + n.fbm(x / 16, z / 16, 3) * 0.35;
    hp += n2.fbm(x / 4.5, z / 4.5, 2) * 0.09;
    // contrafortes ao norte e ao sul do território andino
    const side = smoothstep(190, 282, Math.abs(z) + nM.fbm(x / 70, z / 70, 3) * 28);
    if (side > 0) hp += side * (10 + 62 * Math.pow(nM.ridged(x / 120 + 11, z / 120, 5), 1.4) + n.fbm(x / 30, z / 30, 3) * 5);
    // cordilheira: cristas e vales por ruído ridged com deformação de domínio
    if (x < CORDILLERA.foot + 80) {
      const wx = x + nM.fbm(x / 130, z / 130, 3) * 55, wz = z + nM.fbm(x / 130 + 9, z / 130, 3) * 55;
      const M = smoothstep(CORDILLERA.foot, CORDILLERA.full, wx);
      if (M > 0) {
        const ridge = Math.pow(nM.ridged(wx / 150, wz / 175, 6), 1.55);
        const mass = 0.55 + 0.45 * nM.fbm(wx / 320 + 4, wz / 320, 3);
        // sopés graduais (sem paredões): a altura cresce devagar e acelera para dentro do maciço
        hp += Math.pow(M, 1.9) * (34 + 250 * ridge * mass) + M * n.fbm(x / 26, z / 26, 4) * 7;
      }
      if (grand > 0) {
        // maciços distantes: picos maiores e mais espaçados (vulcões erodidos, sem cones regulares)
        const r2 = Math.pow(nM.ridged(wx / 420 + 3, wz / 460, 5), 1.8);
        hp += grand * (120 + 520 * r2 * (0.6 + 0.4 * nM.fbm(wx / 700, wz / 700, 2)));
      }
    }
    return hp;
  };
}

/** Maciços maiores à medida que se afasta da área jogável (oeste, norte e sul) — mesma regra da malha distante. */
export function grandAt(x: number, z: number) {
  return Math.max(smoothstep(-760, -1150, x), smoothstep(320, 700, Math.abs(z)) * smoothstep(-560, -700, x));
}

/**
 * Relevo da Chapada (cerrado de altitude ao norte do lago): planície ondulada que sobe suavemente
 * para o norte, colinas baixas arredondadas, o Morro da Baleia (elevação isolada e alongada com
 * topo de quartzito e faixa de paredão) e serras nas bordas norte e leste. Também usado pela malha
 * do horizonte (mesas distantes), garantindo continuidade. `terms.rup` = afloramento de quartzito,
 * `terms.cliff` = paredão, `terms.whale` = influência do morro.
 */
export function makeChapadaHeight() {
  const n = new Simplex2(MAP.seed);
  const n2 = new Simplex2(MAP.seed + 101);
  const c1 = new Simplex2(MAP.seed + 707);
  const c2 = new Simplex2(MAP.seed + 708);
  const c3 = new Simplex2(MAP.seed + 709);
  const cW = new Simplex2(MAP.seed + 710);
  const cR = new Simplex2(MAP.seed + 711);
  const W = WHALE;
  const L = Math.hypot(W.bx - W.ax, W.bz - W.az);
  const dx = (W.bx - W.ax) / L, dz = (W.bz - W.az) / L;
  const terms = { rup: 0, cliff: 0, whale: 0, hill: 0 };
  /** perfil do Morro da Baleia (m acima da planície) */
  const whale = (x: number, z: number) => {
    const lx = x - W.ax, lz = z - W.az;
    let u = (lx * dx + lz * dz) / L;
    let v = -lx * dz + lz * dx;
    if (u < -0.6 || u > 1.35 || Math.abs(v) > 160) return 0;
    u += cW.fbm(x / 70, z / 70, 3) * 0.035;
    v += cW.fbm(x / 38 + 5, z / 38, 3) * 6.5 + cW.fbm(x / 11, z / 11, 2) * 1.2;
    const t = Math.min(1, Math.max(0, u));
    // dorso: cauda baixa a oeste, subida longa e suave (trilha), sela, cabeça mais alta a leste
    let Ht = W.height * (0.14 + 0.86 * smoothstep(-0.02, 0.5, t));
    Ht *= 1 + 0.16 * Math.exp(-(((t - 0.8) / 0.1) ** 2)) - 0.07 * Math.exp(-(((t - 0.6) / 0.07) ** 2));
    const Wt = W.width * (0.5 + 0.5 * smoothstep(0, 0.35, t)) * (1 - 0.22 * smoothstep(0.86, 1, t)) * (0.9 + 0.2 * cW.fbm(u * 6, 3.1, 2));
    // pontas arredondadas: a cauda se alonga devagar até a planície, a cabeça cai mais curta
    const e = u < 0 ? -u * L * 0.42 : u > 1 ? (u - 1) * L * 1.1 : 0;
    const sd = Math.hypot(Math.abs(v), e);
    const c = 5 + 3 * (cW.fbm(u * 9 + 2, v > 0 ? 1 : 7, 2) * 0.5 + 0.5);
    let p: number;
    let cliff = 0;
    if (sd < Wt) p = 1 - 0.06 * (sd / Wt) ** 2;
    else if (sd < Wt + c) {
      const k = (sd - Wt) / c;
      p = 0.94 - 0.34 * k * k * (3 - 2 * k);
      cliff = 1;
    } else {
      const d = sd - Wt - c;
      p = 0.6 * Math.exp(-d / (24 + 8 * cW.fbm(u * 4, v / 50, 2)));
      // ravinas do tálus, perpendiculares ao dorso
      const g = Math.pow(cR.ridged(u * L / 16, sd / 70, 3), 3);
      p -= g * 0.05 * smoothstep(0, 10, d) * (1 - smoothstep(40, 90, d));
      cliff = 1 - smoothstep(0, 5, d);
    }
    // a faixa de paredão some na cauda baixa
    const tall = smoothstep(0.08, 0.3, t) * (u > -0.05 ? 1 : 0);
    terms.cliff = Math.max(terms.cliff, cliff * tall);
    terms.whale = Math.max(terms.whale, 1 - smoothstep(Wt + c, Wt + c + 45, sd));
    // topo: lajedo de quartzito em manchas; tálus alto com blocos
    const top = sd < Wt + c ? 1 : 1 - smoothstep(0, 18, sd - Wt - c);
    terms.rup = Math.max(terms.rup, top * (0.45 + 0.55 * smoothstep(-0.2, 0.4, cR.fbm(x / 14, z / 14, 3))) * smoothstep(0.02, 0.2, t + 0.1));
    return Ht * Math.max(0, p);
  };
  const H = (x: number, z: number) => {
    terms.rup = terms.cliff = terms.whale = terms.hill = 0;
    let h = 4.4 + c1.fbm(x / 260, z / 260, 4) * 4.5 + c2.fbm(x / 95 + 3, z / 95, 4) * 2.2 + n.fbm(x / 24, z / 24, 3) * 0.35 + n2.fbm(x / 6, z / 6, 2) * 0.1;
    // a planície sobe suavemente para o norte
    h += smoothstep(-170, -700, z) * 9;
    // piso suave: a planície nunca desce ao nível do lago (as veredas ficam em depressões rasas, secas)
    h = 3.2 + 1.4 * Math.log1p(Math.exp((h - 3.2) / 1.4));
    // colinas baixas e arredondadas (campo rupestre nos topos)
    const hill = c3.fbm(x / 150 + 7, z / 150, 3);
    const hk = Math.max(0, hill - 0.14);
    h += hk * hk * 62 + hk * c2.fbm(x / 30, z / 30, 2) * 3;
    terms.hill = smoothstep(0.26, 0.46, hill);
    if (terms.hill > 0) terms.rup = terms.hill * smoothstep(0.15, 0.5, cR.fbm(x / 22 + 4, z / 22, 3) + terms.hill * 0.2);
    // serras nas bordas norte e leste (escarpas de chapada, sem paredões regulares)
    const wob = c1.fbm(x / 80 + 2, z / 80, 3) * 26;
    const north = smoothstep(-640, -728, z + wob);
    const east = smoothstep(222, 284, x + wob * 0.7) * smoothstep(-250, -320, z);
    const edge = Math.max(north, east);
    if (edge > 0) {
      const r = cR.ridged(x / 110 + 3, z / 110, 4);
      h += edge * (16 + 46 * Math.pow(r, 1.3)) * (0.75 + 0.25 * c2.fbm(x / 60, z / 60, 2));
      terms.rup = Math.max(terms.rup, edge * smoothstep(0.35, 0.7, r));
    }
    h += whale(x, z);
    return h;
  };
  return { H, terms };
}

/**
 * Relevo ao norte da borda antiga (fora das Areias): o mesmo da malha do horizonte — Chapada
 * continuada, chapadões tabulares ao longe e, a oeste, o relevo andino distante. As fileiras novas
 * dos dados usam esta função, então dados e horizonte se encontram sem degrau.
 */
export function makeNorthBase() {
  const chap = makeChapadaHeight();
  const puna = makePunaHeight();
  const nM = new Simplex2(MAP.seed + 516);
  const far = (x: number, z: number) => {
    const out = Math.max(smoothstep(-760, -1000, z), smoothstep(300, 560, x));
    if (out <= 0) return 0;
    const e = nM.fbm(x / 420, z / 420, 4) + 0.35 * nM.fbm(x / 120 + 7, z / 120, 3);
    // além das Areias: chapadões largos de topo plano (mesas), sem picos serrilhados
    const kN = smoothstep(MAP.legacyZ0 - 40, MAP.legacyZ0 - 220, z);
    const eN = nM.fbm(x / 760 + 3, z / 760, 3) + 0.15 * nM.fbm(x / 210 + 7, z / 210, 2);
    const plateau = lerp(smoothstep(-0.05, 0.08, e), smoothstep(0.02, 0.1, eN), kN);
    const level = 60 + 70 * smoothstep(-900, -1900, z) + 40 * smoothstep(500, 1300, x);
    return out * (plateau * level * lerp(1, 0.75, kN) + nM.ridged(x / 160, z / 160, 3) * 10 * out * (1 - kN * 0.8));
  };
  return (x: number, z: number) => {
    const hc = chap.H(x, z) + far(x, z);
    const w = smoothstep(-380, -560, x);
    return w > 0 ? hc + (puna(x, z, grandAt(x, z)) - hc) * w : hc;
  };
}

/**
 * Gera relevo, máscaras de bioma, águas da puna, caminhos e pesos de textura.
 * Tudo é determinístico a partir de MAP.seed. A região original (aldeia, lago, floresta)
 * usa as mesmas funções aprovadas; a puna e a cordilheira entram a oeste com
 * transição gradual.
 */
export function generateWorld(): WorldMap {
  // Reino do Falcão: mapa próprio (nada do reino é gerado)
  if (IN_FALCON) return generateFalconRealm();
  const world = new WorldMap();
  const n = new Simplex2(MAP.seed);
  const n2 = new Simplex2(MAP.seed + 101);
  const n3 = new Simplex2(MAP.seed + 202);
  const nA = new Simplex2(MAP.seed + 303);
  const punaHeight = makePunaHeight();
  const chap = makeChapadaHeight();
  const nCh = new Simplex2(MAP.seed + 720);
  const northBase = makeNorthBase();
  const areias = makeAreiasHeight();
  const areiasMask = makeAreiasMask();
  const LZ0 = MAP.legacyZ0;
  /** borda leste antiga: a faixa além dela (mar do falcão) é feita por `applyFalconSea` */
  const LX1 = MAP.legacyX1;

  const warp = (x: number, z: number, scale: number, amp: number): [number, number] => [
    x + n2.fbm(x / scale, z / scale, 3) * amp,
    z + n3.fbm(x / scale + 7.3, z / scale - 3.1, 3) * amp,
  ];

  const lakeSdf = (x: number, z: number) => {
    if (x < -150 || z < -330 || x > LX1) return 200; // o lago fica a leste: evita custo no oeste e na Chapada
    const [wx, wz] = warp(x, z, 45, 11);
    let d = 1e9;
    for (const b of LAKE_BLOBS) d = smin(d, Math.hypot(wx - b.x, wz - b.z) - b.r, 16);
    d += n.fbm(x / 9, z / 9, 3) * 2.2;
    for (const i of LAKE_ISLANDS) {
      const di = Math.hypot(x - i.x, z - i.z) - i.r + n.fbm(x / 4, z / 4, 2) * 1.8;
      d = Math.max(d, -di);
    }
    return d;
  };

  const meadowSdf = (x: number, z: number) => {
    const [wx, wz] = warp(x + 31, z - 17, 60, 18);
    let d = 1e9;
    for (const b of MEADOW_BLOBS) d = smin(d, Math.hypot(wx - 31 - b.x, wz + 17 - b.z) - b.r, 30);
    return d + n.fbm(x / 20 + 4, z / 20, 3) * 6;
  };

  const boxDist = (x: number, z: number) => {
    const p = 6;
    return Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(z), p), 1 / p);
  };

  /** 0 = Alasca, 1 = puna (transição deformada por ruído, sem linha visível). */
  const andesMask = (x: number, z: number) => {
    if (x > ANDES.east + 70) return 0;
    const wob = nA.fbm(x / 140, z / 140, 3) * 30 + nA.fbm(x / 35, z / 35, 2) * 6;
    return smoothstep(ANDES.east, ANDES.west, x + wob);
  };

  // ---------- máscaras ----------
  world.lakeDistance.fill(lakeSdf);
  world.andes.fill(andesMask);
  world.meadow.fill((x, z) => (x < -200 || x > LX1 ? 0 : 1 - smoothstep(-22, 14, meadowSdf(x, z))));
  world.rock.fill((x, z) => {
    let r = 0;
    for (const o of OUTCROPS) {
      if (Math.abs(x - o.x) > o.r * 1.6 || Math.abs(z - o.z) > o.r * 1.6) continue;
      const [wx, wz] = warp(x, z, 20, 6);
      r = Math.max(r, 1 - smoothstep(o.r * 0.4, o.r, Math.hypot(wx - o.x, wz - o.z)));
    }
    return r;
  });
  world.village.fill((x, z) => {
    if (Math.abs(x - VILLAGE.x) > VILLAGE.rx * 1.3 || Math.abs(z - VILLAGE.z) > VILLAGE.rz * 1.3) return 0;
    const dx = (x - VILLAGE.x) / VILLAGE.rx, dz = (z - VILLAGE.z) / VILLAGE.rz;
    return 1 - smoothstep(0.7, 1.05, Math.hypot(dx, dz) + n3.fbm(x / 40, z / 40, 2) * 0.12);
  });

  // clareira da aldeia bárbara: contorno orgânico, borda larga (árvores rareando aos poucos)
  world.tribe.fill((x, z) => {
    const dx = x - TRIBE.x, dz = z - TRIBE.z;
    if (Math.abs(dx) > TRIBE.r * 1.6 || Math.abs(dz) > TRIBE.r * 1.6) return 0;
    const d = Math.hypot(dx, dz) / TRIBE.r + n3.fbm(x / 22, z / 22, 3) * 0.22 + n2.fbm(x / 7, z / 7, 2) * 0.05;
    return 1 - smoothstep(0.62, 1.12, d);
  });

  // ---------- Chapada (ao norte do lago) ----------
  world.chapada.fill((x, z) => {
    if (z > CHAPADA.south + 40 || x > LX1) return 0;
    const wob = nCh.fbm(x / 90, z / 90, 3) * 22 + nCh.fbm(x / 25, z / 25, 2) * 5;
    return smoothstep(CHAPADA.south, CHAPADA.full, z + wob) * smoothstep(CHAPADA.west, CHAPADA.westFull, x + wob * 1.2);
  });
  // veredas: faixas úmidas de largura variável ao longo das depressões
  for (const v of VEREDAS) {
    const pts = sampleSpline(v.pts, 1.5);
    pts.forEach((p, k) => {
      const w = v.w * (0.7 + 0.6 * (nCh.fbm(k / 30 + v.w, 1.7, 2) * 0.5 + 0.5));
      stamp(world.vereda, p.x, p.z, w * 1.9, (i, cx, cz, d) => {
        const e = w + nCh.fbm(cx / 9, cz / 9, 2) * w * 0.35;
        const val = 1 - smoothstep(e * 0.35, e * 1.25, d);
        if (val > world.vereda.data[i]) world.vereda.data[i] = val;
      });
    });
  }

  // ---------- Areias do Norte (além da serra norte da Chapada) ----------
  world.areias.fill((x, z) => (x > LX1 ? 0 : areiasMask(x, z)));
  // termos do relevo das Areias por célula (pesos de textura, águas, vereda); descartados ao fim
  const NC = world.sizeX * world.sizeZ;
  const aq = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const AT = { dune: new Uint8Array(NC), cliff: new Uint8Array(NC), plateau: new Uint8Array(NC), bench: new Uint8Array(NC), beach: new Uint8Array(NC), wet: new Uint8Array(NC), rapids: new Uint8Array(NC), rock: new Uint8Array(NC), bank: new Float32Array(NC).fill(1e3), water: new Float32Array(NC).fill(-1e4), stream: new Float32Array(NC).fill(1e3) };
  const gx0 = world.height.x0, gz0 = world.height.z0, gsx = world.sizeX, gres = world.height.resolution;

  // ---------- relevo ----------
  world.height.fill((x, z) => {
    if (x > LX1) return 0;
    const A = world.andes.sample(x, z);
    const V = world.village.sample(x, z);
    let h = 0;
    if (A < 0.999) {
      // relevo original (Alasca); a aldeia ampliada tem colinas médias atenuadas
      h = 3.2 + n.fbm(x / 230, z / 230, 4) * 5.5 + n.fbm(x / 75 + 10, z / 75, 4) * 2.4 * (1 - V * 0.55) + n.fbm(x / 22, z / 22, 3) * 0.45;
      h += n2.fbm(x / 6, z / 6, 2) * 0.12;
      // colinas da borda: a oeste a borda se abre para a floresta de transição
      const eOrig = smoothstep(150, 285, boxDist(x, z));
      const west = smoothstep(-130, -205, x);
      const e = eOrig * (1 - west);
      if (e > 0) h += e * (9 + 26 * n.ridged(x / 140 + 3, z / 140, 4) + n.fbm(x / 40, z / 40, 3) * 4);
      const m = world.meadow.sample(x, z);
      if (m > 0) {
        const meadowH = 3.4 + n.fbm(x / 60, z / 60, 3) * 2.4 + n.fbm(x / 22 + 2, z / 22, 3) * 0.55 + n2.fbm(x / 7, z / 7, 2) * 0.08;
        h = lerp(h, meadowH, m * 0.82);
      }
      const r = world.rock.sample(x, z);
      if (r > 0) h += r * (3 + n.ridged(x / 14, z / 14, 3) * 5);
      // clareira bárbara: relevo suavizado (sem as ondulações menores), preserva a topografia geral
      const T = world.tribe.sample(x, z);
      if (T > 0) h -= T * 0.7 * (n.fbm(x / 75 + 10, z / 75, 4) * 2.4 * (1 - V * 0.55) + n.fbm(x / 22, z / 22, 3) * 0.45);
    }
    if (A > 0.001) {
      const hp = punaHeight(x, z, grandAt(x, z));
      h = lerp(h, hp, A);
    }
    // Chapada: cerrado de altitude (planície, colinas, Morro da Baleia, veredas em depressão)
    const C = world.chapada.sample(x, z);
    if (C > 0.001) {
      const hc = chap.H(x, z) - world.vereda.sample(x, z) * 1.5;
      h = lerp(h, hc, C);
    }
    // bacia do lago
    const d = world.lakeDistance.sample(x, z);
    if (d < 26) {
      if (d > 0) {
        const shoreH = 0.25 + d * 0.09 + n.fbm(x / 7, z / 7, 2) * 0.12;
        h = lerp(shoreH, h, smoothstep(0, 26, d));
      } else {
        const depth = 6.8 * (1 - Math.exp(d / 16)) + 0.35 + n.fbm(x / 25, z / 25, 3) * 0.8 * smoothstep(0, -10, d);
        h = MAP.waterLevel - depth;
      }
    }
    // fileiras ao norte da borda antiga: o relevo do horizonte (dados e horizonte coincidem)
    if (z < LZ0) h = lerp(h, northBase(x, z), smoothstep(0, 64, LZ0 - z));
    // Areias do Norte
    const M = world.areias.sample(x, z);
    if (M > 0.001) {
      const ha = areias.H(x, z);
      h = lerp(h, ha, M);
      const t = areias.terms;
      const i = Math.round((z - gz0) * gres) * gsx + Math.round((x - gx0) * gres);
      AT.dune[i] = aq(t.dune / 25);
      AT.cliff[i] = aq(t.cliff);
      AT.plateau[i] = aq(t.plateau);
      AT.bench[i] = aq(t.bench);
      AT.beach[i] = aq(t.beach);
      AT.wet[i] = aq(t.wet);
      AT.rapids[i] = aq(t.rapids);
      AT.rock[i] = aq(t.rock);
      AT.bank[i] = t.bank;
      AT.stream[i] = t.stream;
      if (M > 0.5) AT.water[i] = t.water;
    }
    return h;
  });

  // afloramentos de quartzito (mesmos termos do relevo da Chapada)
  world.rupestre.fill((x, z) => {
    const C = world.chapada.sample(x, z);
    if (C < 0.05) return 0;
    chap.H(x, z);
    return C * Math.max(chap.terms.rup, chap.terms.cliff) * (1 - world.areias.sample(x, z));
  });
  // baixada úmida das Areias entra na máscara de veredas (buritis, ciperáceas)
  for (let i = 0; i < NC; i++) if (AT.wet[i] > 0) world.vereda.data[i] = Math.max(world.vereda.data[i], (AT.wet[i] / 255) * world.areias.data[i]);

  // ---------- plataformas niveladas (edificações) ----------
  const padDist = (x: number, z: number, p: (typeof BUILDING_PADS)[number]) => {
    const dx = Math.max(p.x0 - x, 0, x - p.x1);
    const dz = Math.max(p.z0 - z, 0, z - p.z1);
    return Math.hypot(dx, dz);
  };
  const g = world.height;
  for (const p of BUILDING_PADS) {
    let sum = 0, cnt = 0;
    for (let z = p.z0; z <= p.z1; z += 2)
      for (let x = p.x0; x <= p.x1; x += 2) {
        sum += g.sample(x, z);
        cnt++;
      }
    const ph = sum / cnt;
    world.padHeights.push(ph);
    stamp(g, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, Math.hypot(p.x1 - p.x0, p.z1 - p.z0) / 2 + p.falloff, (i, cx, cz) => {
      const d = padDist(cx, cz, p);
      if (d > p.falloff) return;
      g.data[i] = lerp(g.data[i], ph, 1 - smoothstep(0, p.falloff, d));
    });
  }
  world.reserved.fill((x, z) => {
    let r = 0;
    for (const p of BUILDING_PADS) r = Math.max(r, 1 - smoothstep(0, 3, padDist(x, z, p)));
    return r;
  });
  // edificações da tribo: plataformas giradas (média da altura sob a planta + transição suave)
  for (const b of TRIBE_LAYOUT) {
    const cx = TRIBE.x + b.dx, cz = TRIBE.z + b.dz;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const hw = b.w / 2, hd = b.d / 2;
    const flat = b.id !== 'tribeField';
    const fall = b.id === 'tribeTower' || b.id === 'tribeFire' ? 3 : 5;
    const rect = (x: number, z: number) => {
      const lx = (x - cx) * c - (z - cz) * s, lz = (x - cx) * s + (z - cz) * c;
      return Math.hypot(Math.max(Math.abs(lx) - hw, 0), Math.max(Math.abs(lz) - hd, 0));
    };
    let sum = 0, cnt = 0;
    stamp(g, cx, cz, Math.hypot(hw, hd), (i, x, z) => {
      if (rect(x, z) > 0) return;
      sum += g.data[i];
      cnt++;
    });
    const ph = cnt ? sum / cnt : g.sample(cx, cz);
    stamp(g, cx, cz, Math.hypot(hw, hd) + fall + 1, (i, x, z) => {
      const d = rect(x, z);
      if (flat && d <= fall) g.data[i] = lerp(g.data[i], ph, 1 - smoothstep(0, fall, d));
      const rv = 1 - smoothstep(0, flat ? 3 : 1.5, d);
      if (rv > world.reserved.data[i]) world.reserved.data[i] = rv;
    });
  }

  // ---------- águas da puna ----------
  const W = world.waterLevel;
  W.data.fill(-1e4);
  const wet = world.wet;
  // lago andino: contorno orgânico (lóbulos + distorção), nível pela borda mais baixa da bacia,
  // fundo como o do lago principal (raso translúcido nas margens, escuro no centro)
  {
    const L = ANDES_LAKE;
    const sdf = (x: number, z: number) => {
      const [wx, wz] = warp(x, z, 38, 8);
      let d = 1e9;
      for (const b of L.blobs) d = smin(d, Math.hypot(wx - L.x - b.x, wz - L.z - b.z) - b.r, 12);
      return d + n.fbm(x / 8, z / 8, 3) * 1.8;
    };
    const R = Math.max(...L.blobs.map((b) => Math.hypot(b.x, b.z) + b.r)) + 40;
    const SD = world.lake2Distance;
    SD.data.fill(200);
    stamp(SD, L.x, L.z, R, (i, cx, cz) => {
      SD.data[i] = sdf(cx, cz);
    });
    // nível: mínimo do terreno numa faixa logo fora da margem
    let lvl = 1e9;
    stamp(g, L.x, L.z, R, (i) => {
      const d = SD.data[i];
      if (d > 4 && d < 7) lvl = Math.min(lvl, g.data[i]);
    });
    lvl -= 0.3;
    world.lake2Level = lvl;
    stamp(g, L.x, L.z, R, (i, cx, cz) => {
      const d = SD.data[i];
      const h = g.data[i];
      if (d < 0) {
        const depth = L.depth * (1 - Math.exp(d / 13)) + 0.3 + n.fbm(cx / 20, cz / 20, 3) * 0.6 * smoothstep(0, -8, d);
        g.data[i] = Math.min(h, lvl - depth);
      } else if (d < 24) {
        // praia suave que encontra o relevo original
        const shoreH = lvl + 0.22 + d * 0.085 + n.fbm(cx / 6, cz / 6, 2) * 0.1;
        g.data[i] = Math.min(h, lerp(shoreH, h, smoothstep(0, 24, d)));
      }
      if (d < 3) W.data[i] = Math.max(W.data[i], lvl);
      // faixa úmida estreita (vegetação de margem)
      wet.data[i] = Math.max(wet.data[i], 1 - smoothstep(1, 9 + n3.fbm(cx / 9, cz / 9, 2) * 3, d));
    });
  }

  // águas das Areias: rio e córregos (nível inclinado)
  for (let i = 0; i < NC; i++) if (AT.water[i] > -100) W.data[i] = Math.max(W.data[i], AT.water[i]);
  // faixa molhada estreita junto às águas das Areias
  for (let i = 0; i < NC; i++) {
    const b = Math.min(AT.bank[i], AT.stream[i]);
    if (b < 8 && world.areias.data[i] > 0.3) wet.data[i] = Math.max(wet.data[i], (1 - smoothstep(0.5, 6, b)) * 0.35);
  }

  // ---------- caminhos de terra ----------
  const P = world.path;
  // trilha do dorso do Morro da Baleia: segue o eixo (o topo é largo), da cauda até perto da cabeça
  const whaleTrail: [number, number][] = [];
  for (let u = -0.12; u <= 0.74; u += 0.06) whaleTrail.push([WHALE.ax + (WHALE.bx - WHALE.ax) * u, WHALE.az + (WHALE.bz - WHALE.az) * u]);
  const allPaths: { pts: [number, number][]; w: number; main?: boolean; grade?: number }[] = [...PATHS, ...CHAPADA_PATHS, { w: 1.9, pts: whaleTrail }, ...AREIAS_PATHS];
  // máscara de caminhos anterior à Chapada (só para reproduzir a floresta aprovada; descartada após a vegetação)
  let legacyPath: Float32Array | null = null;
  for (const path of allPaths) {
    if (path === allPaths[PATHS.length]) legacyPath = P.data.slice();
    // estado anterior às trilhas das Areias (a vegetação da Chapada repete os mesmos sorteios)
    if (path === AREIAS_PATHS[0]) {
      world.prePath = new ScalarGrid(world.bounds, world.resolution);
      world.prePath.data.set(P.data);
      world.prePathClear = new ScalarGrid(world.bounds, world.resolution);
      world.prePathClear.data.set(world.pathClear.data);
    }
    const pts = sampleSpline(path.pts, 0.7);
    pts.forEach((p, k) => {
      const w = path.w * (0.78 + 0.44 * (n2.fbm(k / 40 + path.w, 3.3, 2) * 0.5 + 0.5));
      // ramais se estreitam no fim
      const taper = path.main ? 1 : Math.min(1, (pts.length - k) / 14 + 0.45);
      const ww = w * taper;
      stamp(P, p.x, p.z, ww, (i, cx, cz, d) => {
        const edge = ww * 0.5 + n.fbm(cx / 2.2, cz / 2.2, 2) * 0.45 + n3.fbm(cx / 7, cz / 7, 2) * 0.35;
        const v = 1 - smoothstep(edge - 0.9, edge + 0.35, d);
        if (v > P.data[i]) P.data[i] = v;
      });
      // faixa sem árvores: a pista + raio típico de copa (variável, deixa a borda orgânica)
      const clear = ww * 0.5 + 3.2 + n3.fbm(k / 18, 1.7, 2) * 1.5;
      stamp(world.pathClear, p.x, p.z, clear + 1, (i, _cx, _cz, d) => {
        const v = 1 - smoothstep(clear - 1, clear + 1, d);
        if (v > world.pathClear.data[i]) world.pathClear.data[i] = v;
      });
    });
  }
  // relevo como seria sem as trilhas das Areias (inclinações vistas pelos sorteios da Chapada)
  const legacyH = new ScalarGrid(world.bounds, world.resolution);
  legacyH.data.set(g.data);
  // trilhas das Areias: perfil suavizado (rampa máxima), corte na sela da serra norte e pontes
  // onde cruzam a água (cabeceiras de terra na altura do tabuleiro)
  for (const path of AREIAS_PATHS) gradeTrail(world, path, path === AREIAS_PATHS[0] ? { x: AREIAS.pass[0], z: AREIAS.pass[1], h: 29.2 } : null);
  // leve depressão do caminho (terra compactada), sem achatar o relevo; a trilha não é pintada na água
  const pre = world.prePath!.data, LH = legacyH.data;
  for (let i = 0; i < P.data.length; i++) {
    const v = P.data[i];
    if (W.data[i] > -100 && g.data[i] < W.data[i] + 0.25) P.data[i] = 0;
    else if (v > 0 && W.data[i] < -100) g.data[i] -= v * 0.07;
    if (pre[i] > 0 && W.data[i] < -100) LH[i] -= pre[i] * 0.07;
  }
  world.legacyHeight = legacyH;

  // ---------- País do Vento: patamares (cidades, minas, porto) e estradas ----------
  // instantâneo anterior: a vegetação das Areias repete os mesmos sorteios sobre ele
  applyWind(world, n, n3);
  // ---------- O Mar do Falcão: estreito, mar aberto e a Ilha do Falcão (faixa leste nova) ----------
  const seaFix = applyFalconSea(world);

  // ---------- floresta ----------
  const forestAt = (x: number, z: number, legacy: boolean) => {
    const m = world.meadow.sample(x, z);
    const d = world.lakeDistance.sample(x, z);
    const A = world.andes.sample(x, z);
    let f = 1 - m;
    f *= 0.55 + 0.45 * smoothstep(-0.45, 0.2, n3.fbm(x / 55, z / 55, 3));
    f *= smoothstep(2, 10, d);
    f *= 1 - world.rock.sample(x, z) * 0.6;
    // transição: floresta densa → rala → árvores isoladas → campo aberto
    // densa → rala → bosques isolados: a densidade cai devagar e em manchas
    if (A > 0) f *= 1 - smoothstep(0.02, 0.85, A + n2.fbm(x / 45, z / 45, 3) * 0.22);
    f *= 1 - world.village.sample(x, z) * 0.85;
    // clareira parcialmente arborizada: algumas árvores grandes continuam de pé entre as casas
    f *= 1 - world.tribe.sample(x, z) * 0.86;
    f *= 1 - (legacy ? legacyPathG.sample(x, z) : world.path.sample(x, z));
    f *= 1 - world.wet.sample(x, z);
    // Chapada: a floresta boreal se abre em cerrado (sem faixa reta — a máscara já é ondulada)
    const C = legacy ? 0 : world.chapada.sample(x, z);
    if (C > 0) f *= 1 - smoothstep(0.08, 0.55, C);
    if (z < LZ0) f *= 1 - smoothstep(0, 54, LZ0 - z);
    // Ilha do Falcão: cidade e topo da fortaleza sem chão de mata (as árvores já são suprimidas ali)
    if (x > LX1) f *= 1 - world.reserved.sample(x, z);
    return saturate(f);
  };
  const legacyPathG = new ScalarGrid(world.bounds, world.resolution);
  legacyPathG.data.set(legacyPath ?? P.data);
  world.forest.fill((x, z) => forestAt(x, z, false));
  // floresta como era antes da expansão norte (só onde a Chapada ou suas trilhas mudaram algo):
  // os sorteios de pedras e troncos percorrem o mapa inteiro e precisam da mesma sequência aleatória
  {
    const F = world.forest;
    const L = new ScalarGrid(world.bounds, world.resolution);
    L.data.set(F.data);
    for (let iz = 0; iz < F.sizeZ; iz++) {
      const z = F.coordZ(iz);
      if (z > CHAPADA.south + 48) break;
      for (let ix = 0; ix < F.sizeX; ix++) {
        const i = iz * F.sizeX + ix;
        if (world.chapada.data[i] > 0 || legacyPathG.data[i] !== P.data[i]) L.data[i] = forestAt(F.coordX(ix), z, true);
      }
    }
    world.legacyForest = L;
  }

  // ---------- pesos de textura e tipo de terreno ----------
  const SX = world.sizeX, SZ = world.sizeZ;
  world.splat = new Uint8Array(SX * SZ * 4);
  world.splatB = new Uint8Array(SX * SZ * 4);
  world.splatC = new Uint8Array(SX * SZ * 4);
  world.splatD = new Uint8Array(SX * SZ * 4);
  const nAr = new Simplex2(MAP.seed + 920);
  const zonesA = makeAreiasZones();
  world.terrainType = new Uint8Array(SX * SZ);
  world.walkable = new Uint8Array(SX * SZ);
  type SplatOut = { splat: Uint8Array; splatB: Uint8Array; splatC: Uint8Array; splatD: Uint8Array; terrainType: Uint8Array; walkable: Uint8Array };
  const splatPass = (g: ScalarGrid, P: ScalarGrid, S: SplatOut, only: Uint8Array | null, fix: typeof seaFix | null) => {
    for (let iz = 0; iz < SZ; iz++) {
      const z = g.coordZ(iz);
      for (let ix = 0; ix < SX; ix++) {
        const x = g.coordX(ix);
        const i = iz * SX + ix;
        if (only && !only[i]) continue;
        const h = g.data[i];
        // (na borda leste antiga a inclinação é a de antes: a vizinha era a própria célula)
        const hx = (x === MAP.legacyX1 ? g.getCell(ix, iz) : g.getCell(ix + 1, iz)) - g.getCell(ix - 1, iz);
        const hz = g.getCell(ix, iz + 1) - g.getCell(ix, iz - 1);
        const slope = Math.hypot(hx, hz) * 0.5 * g.resolution;
        let d = Math.min(world.lakeDistance.data[i], world.lake2Distance.data[i]);
        if (fix && x >= fix.x0 && x < fix.x0 + fix.w && z >= fix.z0 && z < fix.z0 + fix.h) d = Math.min(d, fix.d[Math.round(z - fix.z0) * fix.w + Math.round(x - fix.x0)]);
        const f = world.forest.data[i];
        const A = world.andes.data[i];
        const wt = wet.data[i];
        const pw = P.data[i];
        const wl = W.data[i];
        const nb = n.fbm(x / 7, z / 7, 3);
        const nb2 = n2.fbm(x / 13 + 5, z / 13, 3);

        let forestW = smoothstep(0.15, 0.7, f + nb * 0.12);
        let rockW = Math.max(smoothstep(0.55, 0.95, slope + nb * 0.15), smoothstep(0.35, 0.7, world.rock.data[i] + nb2 * 0.25));
        const shore = 1 - smoothstep(1.2, 4.5 + nb2 * 2.5, d);
        let sandW = shore * smoothstep(-0.35, 0.25, nb2 + 0.1);
        let mudW = shore * (1 - sandW) * 0.9;
        if (d < 0) {
          const deep = smoothstep(-2, -14, d);
          sandW = Math.max(sandW, (1 - deep) * 0.8);
          mudW = Math.max(mudW, deep);
          forestW = 0;
        }
        rockW = Math.max(rockW, shore * smoothstep(0.35, 0.6, nb) * 0.9);
        // pátio do castelo e acesso ao portão
        const cx = x - CASTLE_SITE.x, cz = z - CASTLE_SITE.z;
        const yard = (cx > 11 && cx < 26 && cz > -9 && cz < 9 ? 1 : 0) * smoothstep(0, 2.5, Math.min(cx - 11, 26 - cx, cz + 9, 9 - cz));
        const gatePath = (1 - smoothstep(1.2, 2.6 + nb * 0.8, Math.abs(cx - 0 + Math.sin(cz * 0.08) * 2))) * (cz > 8 && cz < 40 ? 1 : 0);
        // etapa 5: o castelo não existe mais no início — sem pátio nem acesso pintados no terreno
        const ground = 0 * Math.max(yard, gatePath);
        mudW = Math.max(mudW, ground * 0.75);
        sandW = Math.max(sandW, ground * 0.35 * smoothstep(-0.2, 0.3, nb2));
        forestW *= 1 - ground;
        // chão pisoteado da aldeia bárbara: terra batida em manchas (mais no centro, entre as fogueiras)
        const T = world.tribe.data[i];
        if (T > 0.05) {
          const trod = T * smoothstep(-0.3, 0.45, nb2 + T * 0.55 - 0.35) * (1 - smoothstep(18, 34, Math.hypot(x - TRIBE.x, z - TRIBE.z) + nb * 6));
          mudW = Math.max(mudW, trod * 0.55);
          forestW *= 1 - T * 0.6;
        }
        for (const dp of DEPOSITS) {
          const dd = Math.hypot(x - dp.x, z - dp.z);
          if (dd > 9) continue;
          const k = 1 - smoothstep(dp.kind === 'clay' ? 4 : 2.5, dp.kind === 'clay' ? 8 : dp.kind === 'aeralite' ? 8.5 : 5.5, dd + nb * 1.8);
          if (dp.kind === 'clay') mudW = Math.max(mudW, k * 0.9);
          else {
            rockW = Math.max(rockW, k * 0.55);
            sandW = Math.max(sandW, k * 0.25);
          }
          forestW *= 1 - k;
        }

        // ---- puna, bofedal, caminho e neve
        // páramo verde: o solo de puna só aparece em encostas, cascalheiras e pequenas clareiras
        const exposed = 0.1 + 0.75 * smoothstep(0.3, 0.75, slope + nb * 0.2) + 0.4 * smoothstep(0.4, 0.75, nb2);
        let punaW = smoothstep(0.22, 1.0, A + nb2 * 0.18) * (1 - forestW * 0.6) * Math.min(1, exposed);
        // encostas da cordilheira: rocha e cascalho
        const mountain = smoothstep(26, 60, h + nb * 6) * A;
        rockW = Math.max(rockW, mountain * smoothstep(0.25, 0.6, slope + nb2 * 0.25), A * smoothstep(0.65, 1.0, slope + nb * 0.2));
        let bofW = wt * smoothstep(0.15, 0.6, A + 0.3) * smoothstep(-0.25, 0.35, nb + wt * 0.6);
        if (wl > -100) mudW = Math.max(mudW, smoothstep(0.05, -0.4, h - wl) * 0.85);
        let pathW = pw * (0.85 + 0.15 * nb);
        // neve: só nos picos mais altos, poupando paredões muito íngremes
        let snowW = smoothstep(150 + nb2 * 22, 175 + nb2 * 22, h) * (1 - smoothstep(0.9, 1.4, slope));
        if (snowW > 0) rockW *= 1 - snowW * 0.7;
        punaW *= 1 - Math.max(bofW, pathW, mountain * 0.75, snowW);
        forestW *= 1 - pathW;
        sandW *= 1 - pathW;
        pathW *= 1 - snowW;

        // ---- Chapada: capim do cerrado, solo laterítico, quartzito, areia quartzosa, veredas
        const C = world.chapada.data[i];
        let cgW = 0, latW = 0, qzW = 0, snW = 0;
        if (C > 0.01) {
          const ver = world.vereda.data[i];
          const rup = world.rupestre.data[i];
          const nb3 = nCh.fbm(x / 23, z / 23, 3), nb4 = nCh.fbm(x / 61 + 9, z / 61, 3);
          qzW = C * Math.max(smoothstep(0.38, 0.78, rup + nb * 0.25), smoothstep(0.8, 1.25, slope + nb * 0.15) * smoothstep(0.1, 0.4, rup + 0.25));
          snW = C * (smoothstep(0.08, 0.42, rup + nb2 * 0.2) * (1 - qzW) * 0.45 + smoothstep(0.25, 0.6, ver) * (1 - smoothstep(0.7, 0.92, ver)) * 0.3 * smoothstep(-0.1, 0.3, nb2));
          latW = C * (smoothstep(0.45, 0.8, nb3 * 0.7 + nb4 * 0.5) * 0.6 + smoothstep(0.5, 0.9, slope + nb * 0.2) * 0.45 * (1 - qzW)) * (1 - ver);
          cgW = C * (1 - smoothstep(0.3, 0.78, ver + nb * 0.1));
          // vereda: brejo verde (gramíneas e ciperáceas encharcadas); lama só em poças no eixo
          bofW = Math.max(bofW, C * smoothstep(0.35, 0.8, ver + nb * 0.12) * 0.9);
          mudW = Math.max(mudW, C * smoothstep(0.86, 1.0, ver + nb * 0.2) * smoothstep(0.1, 0.5, nb2) * 0.35);
          rockW *= 1 - C;
          punaW *= 1 - C;
          cgW *= 1 - pathW;
          latW *= 1 - pathW * 0.5;
        }

        // ---- Areias do Norte: areia alaranjada (dunas), areia clara (praia/leito), terra úmida escura, arenito
        const M = world.areias.data[i];
        let dnW = 0, bcW = 0, ptW = 0, sdW = 0;
        if (M > 0.004) {
          const k = 1 - M;
          forestW *= k; rockW *= k; sandW *= k; mudW *= k; punaW *= k; bofW *= k; snowW *= k; cgW *= k; latW *= k; qzW *= k; snW *= k;
          const dune = (AT.dune[i] / 255) * 25, cliff = AT.cliff[i] / 255, plat = AT.plateau[i] / 255, bench = AT.bench[i] / 255;
          const beach = AT.beach[i] / 255, wetA = AT.wet[i] / 255, rap = AT.rapids[i] / 255, bank = AT.bank[i], rockA = AT.rock[i] / 255;
          const na = nAr.fbm(x / 17, z / 17, 3), na2 = nAr.fbm(x / 47 + 5, z / 47, 3);
          const under = wl > -100 && h < wl - 0.02 ? 1 : 0;
          // arenito: paredão, lajes do topo, bordas do patamar, corredeira
          sdW = M * Math.max(cliff, smoothstep(0.55, 0.95, slope + nb * 0.15) * (1 - smoothstep(0.5, 3, dune)) * (1 - rockA), rap * 0.3, plat * smoothstep(0.25, 0.6, na + 0.15) * 0.8, bench * smoothstep(0.1, 0.5, na) * 0.55);
          // areia clara: praia, leitos do rio e do córrego, barrancos baixos
          const streamK = (1 - smoothstep(-0.2, 1.4 + na * 0.8, AT.stream[i])) * 0.9;
          bcW = M * Math.max(beach, under * (1 - rap * 0.7), streamK, (1 - smoothstep(0, 2.6 + na * 1.2, bank)) * 0.7 * (1 - wetA * 0.5)) * (1 - sdW * 0.8) * (1 - rockA * 0.92);
          // lajedo do rio: quartzito cinza (escurece na linha d'água pela umidade do terreno)
          // (quartzito + um pouco de arenito e de terra escura: cinza-pardo, não concreto claro)
          rockW += M * rockA * 0.55;
          qzW += M * rockA * 0.32;
          sdW = Math.max(sdW, M * rockA * 0.12);
          ptW = Math.max(ptW, M * rockA * 0.22);
          // terra úmida escura da vereda (com manchas de brejo verde)
          ptW = Math.max(ptW, M * wetA * smoothstep(-0.35, 0.25, na2 + wetA * 0.4) * (1 - bcW) * 0.72);
          // areia molhada na linha d'água do rio (faixa irregular, mais larga na praia de pouco declive)
          const wetBank = (1 - under) * (1 - smoothstep(0.1, 0.9 + na * 0.6 + beach * 1.8, bank)) * smoothstep(-0.8, -0.1, bank);
          ptW = Math.max(ptW, M * wetBank * 0.4 * (1 - sdW) * (1 - rockA));
          bofW = Math.max(bofW, M * wetA * (1 - bcW) * 0.42);
          // areia alaranjada: dunas e manchas de areia solta no campo seco
          const campo = 1 - Math.min(1, sdW + bcW + ptW + wetA * 0.6 + rockA);
          dnW = M * Math.max(smoothstep(0.25, 2.2, dune + na * 0.6), campo * (0.3 + 0.34 * smoothstep(-0.2, 0.5, na + nb2 * 0.3))) * (1 - sdW) * (1 - bcW);
          // campo de areia: parte da areia é clara (lavada), não só laranja
          const pale = dnW * (1 - smoothstep(0.5, 2.2, dune)) * 0.45;
          dnW -= pale;
          bcW = Math.max(bcW, pale);
          const rest = Math.max(0, campo - dnW - pale);
          // campo seco: capim do cerrado sobre areia, laterita em manchas, topo do platô com capim
          // cerradão: chão de folhiço (camada da floresta) sob as copas
          const Z = zonesA(x, z);
          const litter = rest * smoothstep(0.35, 0.8, Z.cerradao) * (0.55 + 0.25 * smoothstep(-0.3, 0.3, na));
          forestW += M * litter;
          cgW += M * (rest - litter) * (0.72 + plat * 0.2);
          latW += M * rest * smoothstep(0.3, 0.7, na2) * 0.25;
          cgW *= 1 - pathW;
          dnW *= 1 - pathW * 0.6;
          ptW *= 1 - pathW * 0.6;
        }

        // normaliza os 16 pesos (grama = restante)
        const total = forestW + rockW + sandW + mudW + punaW + bofW + pathW + snowW + cgW + latW + qzW + snW + dnW + bcW + ptW + sdW;
        const s = total > 1 ? 1 / total : 1;
        S.splat[i * 4] = Math.round(forestW * s * 255);
        S.splat[i * 4 + 1] = Math.round(rockW * s * 255);
        S.splat[i * 4 + 2] = Math.round(sandW * s * 255);
        S.splat[i * 4 + 3] = Math.round(mudW * s * 255);
        S.splatB[i * 4] = Math.round(punaW * s * 255);
        S.splatB[i * 4 + 1] = Math.round(bofW * s * 255);
        S.splatB[i * 4 + 2] = Math.round(pathW * s * 255);
        S.splatB[i * 4 + 3] = Math.round(snowW * s * 255);
        S.splatC[i * 4] = Math.round(cgW * s * 255);
        S.splatC[i * 4 + 1] = Math.round(latW * s * 255);
        S.splatC[i * 4 + 2] = Math.round(qzW * s * 255);
        S.splatC[i * 4 + 3] = Math.round(snW * s * 255);
        S.splatD[i * 4] = Math.round(dnW * s * 255);
        S.splatD[i * 4 + 1] = Math.round(bcW * s * 255);
        S.splatD[i * 4 + 2] = Math.round(ptW * s * 255);
        S.splatD[i * 4 + 3] = Math.round(sdW * s * 255);

        let t = TerrainType.Grass;
        const water = h < 0 || (wl > -100 && h < wl - 0.05);
        const depth = water ? (h < 0 ? -h : wl - h) : 0;
        if (water && depth > 1.5) t = TerrainType.DeepWater;
        else if (water) t = TerrainType.ShallowWater;
        else if (d < 3) t = TerrainType.Shore;
        else if (pw > 0.5) t = TerrainType.Path;
        else if (bofW > 0.4 || wt > 0.7 || (C > 0.3 && world.vereda.data[i] > 0.75)) t = TerrainType.Wetland;
        else if (qzW > 0.5 || sdW > 0.5) t = TerrainType.Rock;
        else if (ptW > 0.35) t = TerrainType.Wetland;
        else if (dnW + bcW > 0.5) t = TerrainType.Sand;
        else if (A > 0.2 && h > 30 && slope > 0.35) t = TerrainType.Mountain;
        else if (rockW > 0.6) t = TerrainType.Rock;
        else if (f > 0.45) t = TerrainType.Forest;
        else if (A > 0.55) t = TerrainType.Puna;
        S.terrainType[i] = t;
        // água rasa da puna (até ~0,6 m) é atravessável a pé
        S.walkable[i] = h >= 0 && (!water || h < 0 || depth < 0.6) && slope < 0.8 && !(h < 0) ? 1 : 0;
      }
    }
  };
  splatPass(g, P, world as unknown as SplatOut, null, seaFix);
  // País do Vento: pesos como eram antes dos patamares/estradas, só nas células tocadas (os
  // sorteios da vegetação das Areias leem splatC/splatD e precisam do mesmo mapa anterior)
  if (world.preWind) {
    const pw = world.preWind;
    const only = new Uint8Array(g.data.length);
    for (let i = 0; i < only.length; i++) if (pw.height.data[i] !== g.data[i] || pw.path.data[i] !== P.data[i]) only[i] = 1;
    // estreito do mar do falcão: as vizinhas das células rebaixadas também (a inclinação mudou)
    for (let j = 1; j < g.sizeZ - 1; j++) {
      const z = g.coordZ(j);
      if (z < seaFix.z0 || z >= seaFix.z0 + seaFix.h) continue;
      for (let ix = 1; ix < g.sizeX - 1; ix++) {
        const x = g.coordX(ix);
        if (x < seaFix.x0 || x > MAP.legacyX1) continue;
        const i = j * g.sizeX + ix;
        for (const k of [i - 1, i + 1, i - g.sizeX, i + g.sizeX]) if (pw.height.data[k] !== g.data[k]) only[i] = 1;
      }
    }
    const S: SplatOut = { splat: world.splat.slice(), splatB: world.splatB.slice(), splatC: world.splatC.slice(), splatD: world.splatD.slice(), terrainType: world.terrainType.slice(), walkable: world.walkable.slice() };
    splatPass(pw.height, pw.path, S, only, null);
    pw.splatC = S.splatC;
    pw.splatD = S.splatD;
  }
  return world;
}

/**
 * Trilha das Areias: o chão acompanha um perfil suavizado ao longo do eixo (sem degraus nem
 * rampas acima de `path.grade`), com caimento lateral largo onde o corte/aterro é maior (barrancos
 * naturais, nunca paredes). `notch` = ponto da sela onde a trilha corta a serra norte da Chapada.
 */
/**
 * País do Vento: guarda o relevo/trilhas atuais (`world.preWind`), nivela os patamares (altura
 * fixa ou média do relevo, transição suave) e abre as estradas (mesmo perfil das trilhas), com a
 * máscara de ocupação `windMask` (patamares + faixa das estradas).
 */
function applyWind(world: WorldMap, n: Simplex2, n3: Simplex2) {
  const g = world.height, P = world.path, W = world.waterLevel;
  const snap = (s: ScalarGrid) => {
    const c = new ScalarGrid(world.bounds, world.resolution);
    c.data.set(s.data);
    return c;
  };
  world.preWind = { height: snap(g), path: snap(P), pathClear: snap(world.pathClear) };
  const M = world.windMask;
  // patamares
  for (const pad of WIND_PADS) {
    const rect = pad.hx !== undefined;
    const R = rect ? Math.hypot(pad.hx!, pad.hz!) : pad.r!;
    const dist = (x: number, z: number) => {
      if (!rect) return Math.hypot(x - pad.x, z - pad.z) - pad.r!;
      const dx = Math.abs(x - pad.x) - pad.hx!, dz = Math.abs(z - pad.z) - pad.hz!;
      return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
    };
    let h = pad.h;
    if (h === undefined) {
      let a = 0, c = 0;
      stamp(g, pad.x, pad.z, R, (i, cx, cz) => {
        if (dist(cx, cz) <= 0) (a += g.data[i]), c++;
      });
      h = a / Math.max(1, c) + (pad.dh ?? 0);
    }
    pad.h = h;
    const edge = 2.2;
    stamp(g, pad.x, pad.z, R + pad.blend + 2, (i, cx, cz) => {
      const d = dist(cx, cz) + n.fbm(cx / 7, cz / 7, 2) * 1.1;
      const t = smoothstep(0, pad.blend, d);
      if (t < 1) g.data[i] = lerp(h!, g.data[i], t);
      const m = 1 - smoothstep(-0.5, edge, d);
      if (m > M.data[i]) M.data[i] = m;
      // chão batido nos patamares (borda irregular)
      const pv = (1 - smoothstep(-2, 1.5, d)) * (pad.id === 'capital' ? 0.3 : pad.id.startsWith('tower') ? 0.5 : 0.55);
      if (pv > P.data[i] && W.data[i] < -100) P.data[i] = pv;
    });
  }
  // estradas: máscara de caminho e faixa sem árvores (como as trilhas), depois o perfil
  const before = P.data.slice();
  const padM = M.data.slice();
  for (const road of WIND_ROADS) {
    const pts = sampleSpline(road.pts, 0.7);
    pts.forEach((p, k) => {
      const ww = road.w * (0.86 + 0.28 * (n3.fbm(k / 30 + road.w, 5.1, 2) * 0.5 + 0.5));
      stamp(P, p.x, p.z, ww, (i, cx, cz, d) => {
        const e = ww * 0.5 + n.fbm(cx / 2.2, cz / 2.2, 2) * 0.35;
        const v = 1 - smoothstep(e - 0.8, e + 0.35, d);
        if (v > P.data[i]) P.data[i] = v;
      });
      const clear = ww * 0.5 + 2.6;
      stamp(world.pathClear, p.x, p.z, clear + 1, (i, _cx, _cz, d) => {
        const v = 1 - smoothstep(clear - 1, clear + 1, d);
        if (v > world.pathClear.data[i]) world.pathClear.data[i] = v;
        if (v > M.data[i]) M.data[i] = v;
      });
    });
    if (!road.flat) gradeTrail(world, { pts: road.pts, w: road.w, grade: road.grade }, null);
  }
  // terra compactada das estradas novas (leve rebaixo, como as trilhas; não nas ruas da capital)
  for (let i = 0; i < P.data.length; i++) {
    const dv = P.data[i] - before[i];
    if (dv > 0 && W.data[i] < -100 && padM[i] < 0.99) g.data[i] -= dv * 0.06;
  }
  void WIND_CAPITAL;
}

function gradeTrail(world: WorldMap, path: { pts: [number, number][]; w: number; grade?: number }, notch: { x: number; z: number; h: number } | null) {
  const g = world.height;
  const W = world.waterLevel;
  const pts = sampleSpline(path.pts, 1);
  const n = pts.length;
  const h0 = pts.map((p) => g.sample(p.x, p.z));
  // travessias de água no eixo (rio, córrego): vão da ponte com folga para os barrancos
  const wetAt = (k: number) => {
    const wl = W.sample(pts[k].x, pts[k].z);
    return wl > -100 && h0[k] < wl + 0.1;
  };
  const spans: { a: number; b: number; wl: number }[] = [];
  for (let k = 0; k < n; k++) {
    if (!wetAt(k)) continue;
    let e = k;
    while (e + 1 < n && (wetAt(e + 1) || (e + 4 < n && (wetAt(e + 2) || wetAt(e + 3) || wetAt(e + 4))))) e++;
    let wl = -1e4;
    for (let q = k; q <= e; q++) wl = Math.max(wl, W.sample(pts[q].x, pts[q].z));
    const pad = 3;
    spans.push({ a: Math.max(0, k - pad), b: Math.min(n - 1, e + pad), wl });
    k = e + pad;
  }
  // sob o vão o perfil é a reta entre as margens (o leito não puxa a média)
  for (const sp of spans) for (let k = sp.a + 1; k < sp.b; k++) h0[k] = lerp(h0[sp.a], h0[sp.b], (k - sp.a) / (sp.b - sp.a));
  // suavização ao longo do eixo (duas passadas de média móvel)
  let hs = h0.slice();
  for (const win of [10, 6]) {
    const out = hs.slice();
    for (let k = 0; k < n; k++) {
      let a = 0, c = 0;
      for (let j = Math.max(0, k - win); j <= Math.min(n - 1, k + win); j++) {
        a += hs[j];
        c++;
      }
      out[k] = a / c;
    }
    hs = out;
  }
  // corte da sela (a trilha atravessa a serra num desfiladeiro raso que se abre logo)
  if (notch) {
    for (let k = 0; k < n; k++) {
      const d = Math.hypot(pts[k].x - notch.x, pts[k].z - notch.z);
      hs[k] = Math.min(hs[k], notch.h + d * 0.22);
    }
  }
  // rampa máxima: passadas para frente e para trás
  const gmax = path.grade ?? 0.22;
  for (let k = 1; k < n; k++) hs[k] = Math.min(hs[k], hs[k - 1] + gmax);
  for (let k = n - 2; k >= 0; k--) hs[k] = Math.min(hs[k], hs[k + 1] + gmax);
  // cabeceiras: o tabuleiro fica acima da água; aterro em rampa até ele dos dois lados
  for (const sp of spans) {
    const deck = sp.wl + 0.75 + Math.min(0.6, (sp.b - sp.a) * 0.02);
    const ha = Math.max(hs[sp.a], deck), hb = Math.max(hs[sp.b], deck);
    for (let k = 0; k < n; k++) {
      if (k <= sp.a) hs[k] = Math.max(hs[k], ha - gmax * 0.8 * (sp.a - k));
      else if (k >= sp.b) hs[k] = Math.max(hs[k], hb - gmax * 0.8 * (k - sp.b));
      else hs[k] = lerp(ha, hb, (k - sp.a) / (sp.b - sp.a));
    }
    const A = pts[sp.a], B = pts[sp.b];
    world.bridges.push({ ax: A.x, az: A.z, bx: B.x, bz: B.z, ha, hb, hw: path.w * 0.5 + 0.45, wl: sp.wl });
  }
  const inSpan = (k: number) => spans.some((sp) => k > sp.a && k < sp.b);
  // carimbo: cada célula segue o ponto do eixo mais próximo. Leito plano na largura da
  // trilha; fora dele o talude limita a diferença (k·distância) e some suavemente,
  // preservando a encosta natural (sem cortes largos nos morros). Água e vãos de ponte ficam.
  const tgt = new Map<number, { d: number; h: number; R: number; span: boolean }>();
  const half = path.w * 0.5 + 1.1;
  for (let k = 0; k < n; k++) {
    const p = pts[k];
    const R = half + 2 + 6 + Math.min(8, Math.abs(h0[k] - hs[k]));
    const span = inSpan(k);
    stamp(g, p.x, p.z, R, (i, _cx, _cz, d) => {
      const cur = tgt.get(i);
      if (!cur || d < cur.d) tgt.set(i, { d, h: hs[k], R, span });
    });
  }
  const K = 1.4;
  for (const [i, v] of tgt) {
    if (v.span || W.data[i] > -100) continue;
    const o = g.data[i];
    const band = K * Math.max(0, v.d - half);
    const c = Math.min(v.h + band, Math.max(v.h - band, o));
    const w = 1 - smoothstep(half + 2, v.R, v.d);
    g.data[i] = lerp(o, c, w);
  }
}
