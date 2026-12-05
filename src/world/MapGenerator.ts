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
} from './MapConfig';
import { TerrainType, WorldMap } from './WorldMap';
import { ScalarGrid } from './Grid';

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
 * Gera relevo, máscaras de bioma, águas da puna, caminhos e pesos de textura.
 * Tudo é determinístico a partir de MAP.seed. A região original (aldeia, lago, floresta)
 * usa as mesmas funções aprovadas; a puna e a cordilheira entram a oeste com
 * transição gradual.
 */
export function generateWorld(): WorldMap {
  const world = new WorldMap();
  const n = new Simplex2(MAP.seed);
  const n2 = new Simplex2(MAP.seed + 101);
  const n3 = new Simplex2(MAP.seed + 202);
  const nA = new Simplex2(MAP.seed + 303);
  const punaHeight = makePunaHeight();
  const chap = makeChapadaHeight();
  const nCh = new Simplex2(MAP.seed + 720);

  const warp = (x: number, z: number, scale: number, amp: number): [number, number] => [
    x + n2.fbm(x / scale, z / scale, 3) * amp,
    z + n3.fbm(x / scale + 7.3, z / scale - 3.1, 3) * amp,
  ];

  const lakeSdf = (x: number, z: number) => {
    if (x < -150 || z < -330) return 200; // o lago fica a leste: evita custo no oeste e na Chapada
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
  world.meadow.fill((x, z) => (x < -200 ? 0 : 1 - smoothstep(-22, 14, meadowSdf(x, z))));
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
    if (z > CHAPADA.south + 40) return 0;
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

  // ---------- relevo ----------
  world.height.fill((x, z) => {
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
    return h;
  });

  // afloramentos de quartzito (mesmos termos do relevo da Chapada)
  world.rupestre.fill((x, z) => {
    const C = world.chapada.sample(x, z);
    if (C < 0.05) return 0;
    chap.H(x, z);
    return C * Math.max(chap.terms.rup, chap.terms.cliff);
  });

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

  // ---------- caminhos de terra ----------
  const P = world.path;
  // trilha do dorso do Morro da Baleia: segue o eixo (o topo é largo), da cauda até perto da cabeça
  const whaleTrail: [number, number][] = [];
  for (let u = -0.12; u <= 0.74; u += 0.06) whaleTrail.push([WHALE.ax + (WHALE.bx - WHALE.ax) * u, WHALE.az + (WHALE.bz - WHALE.az) * u]);
  const allPaths: { pts: [number, number][]; w: number; main?: boolean }[] = [...PATHS, ...CHAPADA_PATHS, { w: 1.9, pts: whaleTrail }];
  // máscara de caminhos anterior à Chapada (só para reproduzir a floresta aprovada; descartada após a vegetação)
  let legacyPath: Float32Array | null = null;
  for (const path of allPaths) {
    if (path === allPaths[PATHS.length]) legacyPath = P.data.slice();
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
  // leve depressão do caminho (terra compactada), sem achatar o relevo
  for (let i = 0; i < P.data.length; i++) {
    const v = P.data[i];
    if (v > 0 && W.data[i] < -100) g.data[i] -= v * 0.07;
  }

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
  world.terrainType = new Uint8Array(SX * SZ);
  world.walkable = new Uint8Array(SX * SZ);
  for (let iz = 0; iz < SZ; iz++) {
    const z = g.coordZ(iz);
    for (let ix = 0; ix < SX; ix++) {
      const x = g.coordX(ix);
      const i = iz * SX + ix;
      const h = g.data[i];
      const hx = g.getCell(ix + 1, iz) - g.getCell(ix - 1, iz);
      const hz = g.getCell(ix, iz + 1) - g.getCell(ix, iz - 1);
      const slope = Math.hypot(hx, hz) * 0.5 * g.resolution;
      const d = Math.min(world.lakeDistance.data[i], world.lake2Distance.data[i]);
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
      const snowW = smoothstep(150 + nb2 * 22, 175 + nb2 * 22, h) * (1 - smoothstep(0.9, 1.4, slope));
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

      // normaliza os 12 pesos (grama = restante)
      const total = forestW + rockW + sandW + mudW + punaW + bofW + pathW + snowW + cgW + latW + qzW + snW;
      const s = total > 1 ? 1 / total : 1;
      world.splat[i * 4] = Math.round(forestW * s * 255);
      world.splat[i * 4 + 1] = Math.round(rockW * s * 255);
      world.splat[i * 4 + 2] = Math.round(sandW * s * 255);
      world.splat[i * 4 + 3] = Math.round(mudW * s * 255);
      world.splatB[i * 4] = Math.round(punaW * s * 255);
      world.splatB[i * 4 + 1] = Math.round(bofW * s * 255);
      world.splatB[i * 4 + 2] = Math.round(pathW * s * 255);
      world.splatB[i * 4 + 3] = Math.round(snowW * s * 255);
      world.splatC[i * 4] = Math.round(cgW * s * 255);
      world.splatC[i * 4 + 1] = Math.round(latW * s * 255);
      world.splatC[i * 4 + 2] = Math.round(qzW * s * 255);
      world.splatC[i * 4 + 3] = Math.round(snW * s * 255);

      let t = TerrainType.Grass;
      const water = h < 0 || (wl > -100 && h < wl - 0.05);
      const depth = water ? (h < 0 ? -h : wl - h) : 0;
      if (water && depth > 1.5) t = TerrainType.DeepWater;
      else if (water) t = TerrainType.ShallowWater;
      else if (d < 3) t = TerrainType.Shore;
      else if (pw > 0.5) t = TerrainType.Path;
      else if (bofW > 0.4 || wt > 0.7 || (C > 0.3 && world.vereda.data[i] > 0.75)) t = TerrainType.Wetland;
      else if (qzW > 0.5) t = TerrainType.Rock;
      else if (A > 0.2 && h > 30 && slope > 0.35) t = TerrainType.Mountain;
      else if (rockW > 0.6) t = TerrainType.Rock;
      else if (f > 0.45) t = TerrainType.Forest;
      else if (A > 0.55) t = TerrainType.Puna;
      world.terrainType[i] = t;
      // água rasa da puna (até ~0,6 m) é atravessável a pé
      world.walkable[i] = h >= 0 && (!water || h < 0 || depth < 0.6) && slope < 0.8 && !(h < 0) ? 1 : 0;
    }
  }
  return world;
}
