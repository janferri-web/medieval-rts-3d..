import { Simplex2 } from '../utils/noise';
import { smoothstep, lerp, saturate } from '../utils/math';
import { AREIAS, MAP } from './MapConfig';
import { RNG } from '../utils/random';

/**
 * Areias do Norte — relevo e máscaras (funções puras de (x, z), usadas pelo gerador do mapa e pela
 * malha do horizonte, que assim se encontram sem emenda).
 *
 * Composição: planície de areia que desce suavemente para o rio (a cota de cada ponto segue o nível
 * do rio mais próximo), lomba da entrada, três cordões de dunas (face suave a oeste, face de
 * deslizamento a leste, que fica na sombra com o sol de oés-noroeste), serra de arenito de topo
 * quase plano com patamar do mirante, rampa e saliência, rio sinuoso com praia na parte interna da
 * curva e corredeira, córrego que nasce numa vereda a oeste e corre ao pé da serra até o rio, veredas.
 */

/** Polilinha com projeção (distância com sinal, comprimento acumulado). */
export class Polyline {
  readonly len: number[] = [0];
  constructor(readonly pts: [number, number][]) {
    for (let i = 1; i < pts.length; i++) this.len.push(this.len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  get length() {
    return this.len[this.len.length - 1];
  }
  /**
   * Projeta (x, z): `d` = distância (sempre ≥ 0), `side` = sinal do produto vetorial (direção × ponto)
   * — positivo à "esquerda" no sentido x→leste/z→sul (ex.: leste para uma linha que vai para o norte),
   * `s` = posição ao longo da linha (m), `i`/`t` = segmento e fração.
   */
  project(x: number, z: number, out: Proj = { d: 0, side: 0, s: 0, i: 0, t: 0 }): Proj {
    let best = 1e18;
    const P = this.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1];
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t - x, pz = az + dz * t - z;
      const d2 = px * px + pz * pz;
      if (d2 < best) {
        best = d2;
        out.i = i;
        out.t = t;
        out.side = dx * (z - az) - dz * (x - ax) > 0 ? 1 : -1;
      }
    }
    out.d = Math.sqrt(best);
    out.s = this.len[out.i] + (this.len[out.i + 1] - this.len[out.i]) * out.t;
    return out;
  }
  /** Ponto e tangente na posição s (m). */
  at(s: number): { x: number; z: number; tx: number; tz: number } {
    const L = this.len;
    let i = 0;
    while (i < L.length - 2 && L[i + 1] < s) i++;
    const t = saturate((s - L[i]) / (L[i + 1] - L[i] || 1));
    const a = this.pts[i], b = this.pts[i + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l };
  }
}
export interface Proj {
  d: number;
  side: number;
  s: number;
  i: number;
  t: number;
}

/** Degrau do leito (cachoeirinha): posição ao longo do rio (m, meio da queda) e altura da queda (m). */
export interface RiverDrop {
  s: number;
  h: number;
  len: number;
}

/**
 * Eixo do rio e consultas (nível, meia-largura, distância). Inspirado nos rios de lajedo do cerrado
 * (Rio dos Couros): o nível não desce em rampa contínua — poços quase planos separados por degraus
 * de rocha (cachoeirinhas), poço mais largo e fundo ao pé de cada queda, garganta estreita na
 * soleira; cada margem tem largura própria (assimétrica, variando ao longo do rio).
 */
export class River {
  readonly line: Polyline;
  private lvl: number[];
  private hw: number[];
  readonly rapidsS: [number, number];
  /** perfil escalonado do nível e multiplicadores de largura (esquerda/direita), a cada RES m */
  private prof: Float32Array;
  private wmL: Float32Array;
  private wmR: Float32Array;
  readonly drops: RiverDrop[] = [];
  static readonly RES = 0.5;
  private nJ = new Simplex2(MAP.seed + 991);
  constructor() {
    this.line = new Polyline(AREIAS.river.map((r) => [r.p[0], r.p[1]]));
    this.lvl = AREIAS.river.map((r) => r.lvl);
    this.hw = AREIAS.river.map((r) => r.w);
    this.rapidsS = [this.line.len[AREIAS.rapids[0]], this.line.len[AREIAS.rapids[1]]];
    const L = this.line.length;
    const N = Math.ceil(L / River.RES) + 2;
    this.prof = new Float32Array(N);
    this.wmL = new Float32Array(N);
    this.wmR = new Float32Array(N);
    const rng = new RNG(MAP.seed + 990);
    const nW = new Simplex2(MAP.seed + 992);
    const lin = (s: number) => this.linear(s).lvl;
    // nós dos degraus: espaçamento irregular; três degraus na corredeira; nenhum junto à praia
    const [r0, r1] = this.rapidsS;
    const knots: { s: number; len: number }[] = [{ s: 0, len: 0 }];
    const bx = AREIAS.beach.at[0], bz = AREIAS.beach.at[1], br = AREIAS.beach.r;
    let s = 14 + rng.next() * 20;
    while (s < L) {
      if (s > r0 - 12 && s < r1 + 6) {
        for (const u of [0.22, 0.55, 0.9]) knots.push({ s: r0 + (r1 - r0) * u, len: 1.4 });
        s = r1 + 18 + rng.next() * 14;
        continue;
      }
      const p = this.line.at(s);
      const len = 1.8 + rng.next() * 1.6;
      const gap = 24 + rng.next() * 30;
      // junto à praia: sem degrau (declive suave), mas o nó limita a queda acumulada do trecho seguinte
      knots.push({ s, len: Math.hypot(p.x - bx, p.z - bz) > br * 1.5 ? len : 0 });
      s += gap;
    }
    knots.push({ s: L + 1, len: 0 });
    for (let k = 0; k < knots.length - 1; k++) {
      const a = knots[k].s, b = knots[k + 1].s, dl = knots[k + 1].len;
      const la = lin(a), lb = lin(Math.min(L, b));
      const drop = la - lb;
      // fração da queda concentrada no degrau (o resto é a leve declividade do poço)
      const fall = dl > 0 ? 0.86 : 0;
      const del = dl > 0 ? Math.min(0.5, dl / (b - a)) : 0;
      if (dl > 0 && drop * fall > 0.08) this.drops.push({ s: b - dl * 0.5, h: drop * fall, len: dl });
      const i0 = Math.max(0, Math.floor(a / River.RES)), i1 = Math.min(N - 1, Math.ceil(b / River.RES));
      for (let i = i0; i <= i1; i++) {
        const si = i * River.RES;
        if (si < a || si > b) continue;
        const u = (si - a) / (b - a || 1);
        const f = (1 - fall) * u + fall * (del > 0 ? smoothstep(1 - del, 1, u) : u);
        this.prof[i] = la - drop * f;
      }
    }
    // largura: ruído por margem (assimétrico), poço largo e arredondado ao pé de cada queda,
    // garganta na soleira
    for (let i = 0; i < N; i++) {
      const si = i * River.RES;
      let pool = 0, lip = 0;
      for (const d of this.drops) {
        const k = Math.min(1, d.h / 0.35);
        const a = (si - (d.s + 7)) / 7.5;
        pool = Math.max(pool, Math.exp(-a * a) * k);
        const b2 = (si - (d.s - 2.2)) / 3.2;
        lip = Math.max(lip, Math.exp(-b2 * b2) * k);
      }
      for (const side of [-1, 1]) {
        const m = 1 + 0.3 * nW.fbm(si / 36 + side * 17.3, side * 3.1, 3) + 0.12 * nW.fbm(si / 11 + side * 5.7, 9.4, 2) + pool * (0.42 + 0.18 * side * nW.fbm(si / 20, 4.4, 2)) - lip * 0.2;
        (side < 0 ? this.wmL : this.wmR)[i] = Math.max(0.62, m);
      }
    }
  }
  private interp(arr: number[], i: number, t: number) {
    return arr[i] + (arr[i + 1] - arr[i]) * t;
  }
  private linear(s: number) {
    const L = this.line.len;
    let i = 0;
    while (i < L.length - 2 && L[i + 1] < s) i++;
    const t = saturate((s - L[i]) / (L[i + 1] - L[i] || 1));
    return { lvl: this.interp(this.lvl, i, t), w: this.interp(this.hw, i, t) };
  }
  private sample(arr: Float32Array, s: number) {
    const f = Math.max(0, Math.min(arr.length - 1.001, s / River.RES));
    const k = Math.floor(f);
    return arr[k] + (arr[k + 1] - arr[k]) * (f - k);
  }
  /** nível (escalonado) e meia-largura nominal na posição s (m) */
  levelAtS(s: number) {
    return { lvl: this.sample(this.prof, s), w: this.linear(s).w };
  }
  /** meia-largura real de uma margem (side −1/+1, mesmo sinal de `query().side`) */
  widthAtS(s: number, side: number) {
    return this.linear(s).w * this.sample(side < 0 ? this.wmL : this.wmR, s);
  }
  /** degrau mais próximo: distância com sinal (s − degrau; > 0 rio abaixo) e altura */
  dropNear(s: number): { ds: number; h: number; len: number } {
    let best = { ds: 1e9, h: 0, len: 0 };
    for (const d of this.drops) if (Math.abs(s - d.s) < Math.abs(best.ds)) best = { ds: s - d.s, h: d.h, len: d.len };
    return best;
  }
  /** Projeção no rio com nível/largura interpolados. */
  query(x: number, z: number, out: RiverQ = { d: 0, s: 0, side: 0, lvl: 0, w: 0, lvlW: 0, wc: 0 }): RiverQ {
    const p = this.line.project(x, z, _proj);
    out.d = p.d;
    out.s = p.s;
    out.side = p.side;
    out.lvl = this.sample(this.prof, p.s);
    out.wc = this.interp(this.hw, p.i, p.t);
    // margem irregular: a borda avança e recua alguns decímetros (sem linha regular)
    const m = this.sample(p.side < 0 ? this.wmL : this.wmR, p.s);
    out.w = out.wc * m + this.nJ.fbm(x / 6, z / 6, 2) * 0.65 * smoothstep(0, out.wc * 0.6, p.d);
    // nível "regional" ponderado (sem vincos onde duas voltas do rio ficam à mesma distância)
    let sw = 0, sl = 0;
    const P = this.line.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1];
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = saturate(((x - ax) * dx + (z - az) * dz) / l2);
      const qx = ax + dx * t - x, qz = az + dz * t - z;
      const wgt = 1 / (qx * qx + qz * qz + 900);
      sw += wgt;
      sl += wgt * (this.lvl[i] + (this.lvl[i + 1] - this.lvl[i]) * t);
    }
    out.lvlW = sl / sw;
    return out;
  }
}
export interface RiverQ {
  d: number;
  s: number;
  side: number;
  lvl: number;
  /** meia-largura efetiva da margem do ponto (assimétrica, borda irregular) */
  w: number;
  /** nível ponderado da região (base da planície) */
  lvlW: number;
  /** meia-largura nominal (configuração) */
  wc?: number;
}
const _proj: Proj = { d: 0, side: 0, s: 0, i: 0, t: 0 };

/**
 * Máscara do módulo (0 = Chapada/horizonte, 1 = Areias). Nula ao sul da borda antiga (z ≥ -736):
 * o terreno aprovado não muda. Ao norte o platô continua; a leste o vale do rio continua pelo horizonte.
 */
export function makeAreiasMask() {
  const nM = new Simplex2(MAP.seed + 901);
  const river = new River();
  const q: RiverQ = { d: 0, s: 0, side: 0, lvl: 0, w: 0, lvlW: 0 };
  return (x: number, z: number) => {
    const A = AREIAS;
    const dn = A.z1 - z; // > 0 ao norte da borda antiga
    if (dn <= 0) return 0;
    const wob = nM.fbm(x / 90, z / 90, 3) * 16 + nM.fbm(x / 23, z / 23, 2) * 4;
    const south = smoothstep(0, A.blend, dn + wob * Math.min(1, dn / 14));
    const west = smoothstep(A.x0 - A.blend, A.x0, x + wob);
    const east = smoothstep(A.x1 + 170, A.x1 + 10, x + wob);
    let m = south * west * east;
    // vale do rio continuando para leste além da borda dos dados
    if (x > A.x1 - 60 && m < 1) {
      river.query(x, z, q);
      const mr = (1 - smoothstep(q.w + 24, q.w + 80, q.d)) * smoothstep(0, 22, dn);
      m = Math.max(m, mr);
    }
    return m;
  };
}

/** Termos auxiliares do último ponto avaliado por `H` (para pesos de textura e vegetação). */
export interface AreiasTerms {
  /** altura das dunas acima da base (m) */
  dune: number;
  /** 0..1: paredão/encosta da serra (arenito exposto) */
  cliff: number;
  /** 0..1: topo do platô */
  plateau: number;
  /** 0..1: patamar do mirante, rampa e saliência */
  bench: number;
  /** distância à margem do rio (m; negativa dentro do leito) */
  bank: number;
  /** 0..1: praia clara */
  beach: number;
  /** 0..1: baixada úmida (vereda) */
  wet: number;
  /** 0..1: corredeira (lajes no leito) */
  rapids: number;
  /** 0..1: lajedo (rocha exposta nas margens, soleiras dos degraus, lajes no leito) */
  rock: number;
  /** distância à margem do córrego (m; negativa dentro do leito) */
  stream: number;
  /** nível d'água local (rio ou córrego) ou -1e4 */
  water: number;
}

export function makeAreiasHeight() {
  const A = AREIAS;
  const n = new Simplex2(MAP.seed + 910);
  const n2 = new Simplex2(MAP.seed + 911);
  const nD = new Simplex2(MAP.seed + 912);
  const nS = new Simplex2(MAP.seed + 913);
  const nR = new Simplex2(MAP.seed + 914);
  const river = new River();
  const rq: RiverQ = { d: 0, s: 0, side: 0, lvl: 0, w: 0, lvlW: 0, wc: 0 };
  const scarp = new Polyline(A.scarp.foot);
  const dunes = A.dunes.map((d) => ({ h: d.h, line: new Polyline(d.pts) }));
  const ramp = new Polyline([A.scarp.ramp.a, A.scarp.ramp.b]);
  const ledge = new Polyline([A.scarp.ledge.a, A.scarp.ledge.mid, A.scarp.ledge.b]);
  const benchS = [scarp.project(A.scarp.bench.a[0], A.scarp.bench.a[1]).s, scarp.project(A.scarp.bench.b[0], A.scarp.bench.b[1]).s];
  const pr: Proj = { d: 0, side: 0, s: 0, i: 0, t: 0 };
  const terms: AreiasTerms = { dune: 0, cliff: 0, plateau: 0, bench: 0, bank: 1e3, beach: 0, wet: 0, rapids: 0, rock: 0, stream: 1e3, water: -1e4 };

  /** planície: cota do rio da região + subida suave para longe dele */
  const base = (x: number, z: number) => {
    river.query(x, z, rq);
    const away = Math.max(0, rq.d - rq.w);
    return (
      rq.lvlW +
      1.25 +
      6.4 * (1 - Math.exp(-away / 115)) +
      n.fbm(x / 210, z / 210, 3) * 1.6 +
      n.fbm(x / 60 + 3, z / 60, 3) * 0.5 +
      n2.fbm(x / 13, z / 13, 2) * 0.12
    );
  };

  const lombaBase = base(A.lomba.at[0], A.lomba.at[1]);
  const streams = A.streams.map((c) => new Stream(c, base, river));
  const sq: StreamQ = { d: 0, s: 0, lvl: 0, w: 0 };
  const H = (x: number, z: number): number => {
    const t = terms;
    t.dune = t.cliff = t.plateau = t.bench = t.beach = t.wet = t.rapids = t.rock = 0;
    t.water = -1e4;
    let h = base(x, z);
    const rd = rq.d, rw = rq.w, rl = rq.lvl, rs = rq.s, rside = rq.side;

    // ---- lomba de areia firme logo após a entrada
    {
      const L = A.lomba;
      const kx = (x - L.at[0]) / L.rx, kz = (z - L.at[1]) / L.rz;
      const k = Math.sqrt(kx * kx + kz * kz);
      if (k < 1) h += (0.5 + 0.5 * Math.cos(Math.PI * k)) * (L.top - lombaBase);
    }

    // ---- dunas (cordões irregulares; face suave a oeste, face de deslizamento a leste)
    let hd = 0;
    for (const D of dunes) {
      D.line.project(x, z, pr);
      const len = D.line.length;
      // pontas afinam (chifres)
      const sx = pr.s;
      const taper = smoothstep(-4, len * 0.24, sx) * smoothstep(len + 4, len * 0.74, sx);
      if (taper <= 0) continue;
      const Hs = D.h * taper * (0.85 + 0.3 * (nD.fbm(sx / 40 + D.h, 1.3, 2) * 0.5 + 0.5));
      const lee = pr.side > 0;
      // só a componente perpendicular conta além das pontas
      const d = pr.d;
      let v = 0;
      const Ls = 4.6 * Hs, Ll = 1.45 * Hs;
      if (!lee) v = d < Ls ? Hs * Math.pow(1 - d / Ls, 1.55) : 0;
      else {
        // borda arredondada no alto, face de deslizamento reta
        const c = 2.2;
        v = d < c ? Hs * (1 - 0.12 * (d / c) ** 2) : d < Ll + c ? Hs * 0.88 * (1 - (d - c) / Ll) : 0;
      }
      hd = Math.max(hd, v);
    }
    if (hd > 0) {
      hd += nD.fbm(x / 9, z / 9, 2) * 0.12 * smoothstep(0.5, 3, hd);
      h += hd;
    }
    t.dune = hd;

    // ---- serra de arenito (paredão, patamar, platô)
    scarp.project(x, z, pr);
    const inside = -pr.side * pr.d; // > 0 ao norte do pé do paredão
    const sS = pr.s;
    if (inside > -40) {
      // topo: patamares em degraus largos (camadas do arenito) e trechos rebaixados
      const topN = nS.fbm(x / 160, z / 160, 3) * 6 + nS.fbm(x / 45, z / 45, 2) * 1.6;
      const top = A.scarp.top + topN - 9 * smoothstep(0.15, 0.5, nS.fbm(sS / 120 + 5, 1.9, 2));
      // ravinas: sulcos estreitos que entram na face (o pé recua e o topo baixa), espaçamento irregular
      const gul = Math.pow(saturate(1 - Math.abs(nS.fbm(sS / 22 + 11, 4.2, 2)) * 5), 2.2) * (0.6 + 0.4 * nS.fbm(sS / 70, 6.3, 2));
      // face irregular: contrafortes e reentrâncias
      const dj = inside + nS.fbm(sS / 46, 2.7, 3) * 7 + nS.fbm(sS / 13, 8.1, 2) * 2.2 - gul * 9 * (1 - smoothstep(benchS[0] - 40, benchS[0] - 10, sS) * smoothstep(benchS[1] + 40, benchS[1] + 10, sS));
      const foot = h;
      const benchK = smoothstep(benchS[0] - 6, benchS[0] + 8, sS) * smoothstep(benchS[1] + 6, benchS[1] - 8, sS);
      const prof = (d: number) => (d < 0 ? 0.07 * Math.exp(d / 9) : d < 6 ? 0.07 + 0.25 * (d / 6) : d < 13 ? 0.32 + 0.68 * smoothstep(0, 1, (d - 6) / 7) : 1);
      let hs = foot + (top - foot) * prof(dj);
      if (benchK > 0) {
        const bh = A.scarp.bench.h;
        const dep = A.scarp.bench.depth;
        let hb: number;
        if (dj < 0) hb = foot + (bh - foot) * 0.1 * Math.exp(dj / 9);
        else if (dj < 4) hb = lerp(foot + (bh - foot) * 0.1, bh, smoothstep(0, 1, dj / 4));
        else if (dj < 4 + dep) hb = bh + 0.35 * (dj - 4) / dep + n2.fbm(x / 6, z / 6, 2) * 0.12;
        else hb = bh + 0.35 + (top - bh) * prof(dj - 4 - dep);
        hs = lerp(hs, hb, benchK);
        t.bench = Math.max(t.bench, benchK * smoothstep(3, 6, dj) * (1 - smoothstep(4 + dep - 2, 4 + dep + 1, dj)));
      }
      if (hs > h) {
        t.cliff = smoothstep(2, 7, dj) * (1 - smoothstep(12, 16, dj)) * (1 - t.bench);
        if (benchK > 0) t.cliff = Math.max(t.cliff, benchK * (smoothstep(0.5, 2, dj) * (1 - smoothstep(3.5, 5, dj)) + smoothstep(4 + A.scarp.bench.depth + 0.5, 4 + A.scarp.bench.depth + 2, dj) * (1 - smoothstep(4 + A.scarp.bench.depth + 10, 4 + A.scarp.bench.depth + 14, dj))));
        t.plateau = smoothstep(13, 18, dj) * (1 - benchK * (1 - smoothstep(4 + A.scarp.bench.depth + 12, 4 + A.scarp.bench.depth + 18, dj)));
        h = hs;
      }
      // rampa natural pela face (do oeste até o patamar) e saliência que desce para leste
      const corridor = (line: Polyline, h0: number, h1: number, hw: number) => {
        line.project(x, z, pr);
        if (pr.d > hw + 4) return;
        const u = pr.s / line.length;
        const target = lerp(h0, h1, smoothstep(0, 1, u)) + n2.fbm(x / 5, z / 5, 2) * 0.06;
        const k = 1 - smoothstep(hw, hw + 4, pr.d);
        h = lerp(h, target, k);
        t.cliff *= 1 - k;
        t.plateau *= 1 - k;
        t.bench = Math.max(t.bench, k * 0.85);
      };
      corridor(ramp, 33.2, A.scarp.bench.h, 3.8);
      corridor(ledge, A.scarp.bench.h, 31.4, 3.4);
    }

    // ---- veredas (baixadas úmidas) e faixa úmida ao longo das margens
    {
      let wl = 0;
      for (const W of A.wetlands) {
        const dw = Math.hypot(x - W.at[0], z - W.at[1]) + n.fbm(x / 14 + W.r, z / 14, 2) * 7;
        wl = Math.max(wl, 1 - smoothstep(W.r * 0.55, W.r * 1.1, dw));
      }
      // faixa de buritis acompanhando a água (não na praia nem na corredeira)
      const beachD = Math.hypot(x - A.beach.at[0], z - A.beach.at[1]);
      const strip = (1 - smoothstep(rw + 10, rw + 26 + n.fbm(x / 20, z / 20, 2) * 8, rd)) * smoothstep(rw + 0.5, rw + 4, rd) * smoothstep(A.beach.r * 0.8, A.beach.r * 1.6, beachD) * (1 - smoothstep(river.rapidsS[0] - 30, river.rapidsS[0] - 5, rs));
      t.wet = Math.max(wl, strip * (0.55 + 0.45 * smoothstep(-0.2, 0.3, n.fbm(x / 35, z / 35, 2))));
      if (wl > 0) h = lerp(h, base(x, z) - 0.45 + n2.fbm(x / 8, z / 8, 2) * 0.12, wl * 0.92);
    }

    // ---- córregos: leito raso, barrancos baixos, faixa úmida intermitente
    t.stream = 1e3;
    for (const S of streams) {
      if (!S.query(x, z, sq)) continue;
      const db = sq.d - sq.w;
      if (db < t.stream) t.stream = db;
      const bankW = 3.2 + sq.w * 0.6;
      if (db < bankW + 1) {
        let bed: number;
        if (db < 0) {
          const u = sq.d / sq.w;
          bed = sq.lvl - (0.32 + sq.w * 0.12) * (1 - u * u) - 0.06;
        } else bed = sq.lvl - 0.06 + lerp(0.14, Math.max(0.14, h - sq.lvl + 0.06), Math.pow(smoothstep(0, bankW, db), 0.85));
        h = Math.min(h, bed);
      }
      if (db < 0.35) t.water = Math.max(t.water, sq.lvl);
      // brejo e buritis ao longo do córrego (intermitente)
      const ws = (1 - smoothstep(4, 14 + n.fbm(x / 18, z / 18, 2) * 6, db)) * (0.45 + 0.55 * smoothstep(-0.25, 0.25, n.fbm(x / 30 + 7, z / 30, 2)));
      t.wet = Math.max(t.wet, ws * 0.55 * smoothstep(-0.5, 1.5, db));
    }

    // ---- rio de lajedo: poços e degraus (soleira de rocha à flor d'água, lâmina descendo a face,
    // poço fundo e largo ao pé), lajes de rocha nas margens em patamares, lajes e blocos aflorando
    // no leito; praia na parte interna da curva; corredeira
    {
      const beachK = (1 - smoothstep(A.beach.r * 0.75, A.beach.r * 1.25, Math.hypot(x - A.beach.at[0], z - A.beach.at[1]))) * (rside > 0 ? 1 : 0.15);
      const rap = smoothstep(river.rapidsS[0] - 8, river.rapidsS[0], rs) * smoothstep(river.rapidsS[1] + 8, river.rapidsS[1], rs);
      t.rapids = rap * (1 - smoothstep(rw, rw + 6, rd));
      t.bank = rd - rw;
      const bankW = lerp(lerp(5.5, 3.2, rside < 0 ? 1 : 0), 24, beachK);
      if (rd < rw + bankW + 8) {
        const dn = river.dropNear(rs);
        const dk = Math.min(1, dn.h / 0.35);
        const hl = dn.len * 0.5;
        // poço ao pé da queda; soleira do alto da queda até o pé da face
        const poolK = dn.ds > hl ? Math.exp(-(((dn.ds - hl - 5) / 6.5) ** 2)) * dk : 0;
        const lipK = dk * smoothstep(-(hl + 4.5), -(hl + 2), dn.ds) * (1 - smoothstep(hl - 0.2, hl + 0.6, dn.ds));
        const noBeach = 1 - smoothstep(0.05, 0.3, beachK);
        // lajedo: manchas de rocha ao longo das margens, mais extensas perto das quedas e na corredeira
        const rk = smoothstep(0.16, 0.42, nR.fbm(x / 17, z / 17, 3) + 0.42 * Math.exp(-((dn.ds / 16) ** 2)) * dk + rap * 0.5) * noBeach;
        const terr = (v: number, q: number) => {
          const f = v / q;
          const k = Math.floor(f);
          return q * (k + smoothstep(0.72, 1, f - k));
        };
        const wc = rq.wc || rw;
        const depth = lerp(1.15 + wc * 0.07, 0.5, rap) * (1 + poolK * 0.85) * (1 - lipK * 0.5);
        let bed: number;
        if (rd < rw) {
          const u = rd / rw;
          // fundo assimétrico: raso do lado da praia, mais fundo junto ao barranco externo
          const skew = beachK > 0.1 ? lerp(1, 0.45, beachK) : 1;
          bed = rl - depth * (1 - Math.pow(u, 2.2)) * skew - 0.12;
          if (rap > 0) bed += rap * (nS.ridged(x / 3, z / 3, 2) * 0.26 - 0.04);
          // soleira: laje rente à água com fendas por onde a água despeja
          if (lipK > 0) {
            const notch = nR.ridged(x / 2.4, z / 2.4, 2);
            const lip = rl - 0.07 + (notch - 0.5) * 0.28 + (1 - smoothstep(0.55, 1, u)) * 0;
            bed = lerp(bed, Math.max(bed, lip), lipK);
          }
          // lajes junto às margens e blocos aflorando no leito (rocha à flor d'água)
          const edgeSlab = rk * smoothstep(0.5, 0.92, u + (rk - 0.5) * 0.35) * (1 - poolK * 0.6);
          const out = smoothstep(0.6, 0.78, nR.fbm(x / 6 + 40, z / 6, 2) + rk * 0.12) * (1 - poolK) * noBeach * (0.4 + rk * 0.6);
          const k = Math.max(edgeSlab, out);
          if (k > 0) {
            const top = rl - 0.2 + terr(0.15 + rk * 0.35 + nR.fbm(x / 3.5, z / 3.5, 2) * 0.15, 0.16);
            bed = lerp(bed, Math.max(bed, top), k);
          }
          // fundo: lajes escuras alternando com bancos de areia (sem praia)
          // corredeira: a rocha fica claramente acima ou abaixo da água (sem lâminas de 1–5 cm que
          // viram placas claras de reflexo)
          if (rap > 0) {
            const v = bed - rl;
            bed = rl + lerp(v, v + 0.14 * Math.tanh(v / 0.04), rap);
          }
          t.rock = Math.max(lipK, k, rk * 0.6, smoothstep(-0.05, 0.3, nR.fbm(x / 9 + 17, z / 9, 2)) * 0.8 * noBeach);
        } else {
          const k = smoothstep(0, bankW, rd - rw);
          bed = rl - 0.12 + lerp(0.18, h - rl + 0.12, Math.pow(k, beachK > 0.3 ? 1.6 : 0.8));
          if (beachK > 0) bed = lerp(bed, rl + 0.1 + (rd - rw) * 0.035 + n2.fbm(x / 7, z / 7, 2) * 0.05, beachK * (1 - smoothstep(bankW * 0.8, bankW, rd - rw)));
          // lajedo da margem: plataforma de rocha em patamares que sobe devagar até a planície
          if (rk > 0) {
            const kk = smoothstep(0, bankW + 4, rd - rw);
            const v = 0.08 + (h - rl - 0.08) * Math.pow(kk, 1.35) + nR.fbm(x / 4, z / 4, 2) * 0.1;
            const slab = rl + terr(Math.max(0, v), 0.34);
            const w = rk * (1 - smoothstep(bankW * 0.6 + 1, bankW + 4, rd - rw));
            bed = lerp(bed, Math.min(h, slab), w);
            t.rock = w * smoothstep(-0.25, 0.3, slab - (rl + 0.05) + nR.fbm(x / 5 + 3, z / 5, 2) * 0.3) + lipK * (1 - smoothstep(0, 2, rd - rw));
          }
        }
        h = Math.min(h, bed);
        // lajedo nu: sem brejo/buritis por cima
        t.wet *= 1 - t.rock;
        t.beach = beachK * (1 - smoothstep(bankW * 0.85, bankW + 3, rd - rw));
      }
      if (rd < rw + 0.5) t.water = rl;
    }

    return h;
  };

  return { H, terms, river, streams };
}

/** Configuração de um córrego (`AREIAS.streams`). */
export interface StreamConf {
  name: string;
  w0: number;
  w1: number;
  pts: [number, number][];
}
export interface StreamQ {
  d: number;
  s: number;
  lvl: number;
  w: number;
}

/**
 * Córrego: eixo, nível d'água amostrado a cada 2 m (base da planície menos 1,3 m, sempre descendo,
 * terminando no nível do rio na foz) e meia-largura crescente da nascente à foz. Determinístico:
 * relevo e água usam a mesma instância calculada da mesma função `base`.
 */
export class Stream {
  readonly line: Polyline;
  private lv: Float32Array;
  readonly box: { x0: number; x1: number; z0: number; z1: number };
  static readonly STEP = 2;
  constructor(readonly conf: StreamConf, base: (x: number, z: number) => number, river: River) {
    this.line = new Polyline(conf.pts);
    const L = this.line.length;
    const n = Math.ceil(L / Stream.STEP) + 1;
    this.lv = new Float32Array(n);
    const end = conf.pts[conf.pts.length - 1];
    const mouth = river.query(end[0], end[1]).lvl + 0.02;
    // perfil suavizado da base (média em janela) e descida monotônica
    const raw = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const p = this.line.at(Math.min(L, k * Stream.STEP));
      raw[k] = base(p.x, p.z) - 1.3;
    }
    let prev = 1e9;
    for (let k = 0; k < n; k++) {
      let s = 0, c = 0;
      for (let o = -4; o <= 4; o++) {
        const q = k + o;
        if (q >= 0 && q < n) {
          s += raw[q];
          c++;
        }
      }
      const v = Math.min(prev - 0.004, s / c);
      this.lv[k] = v;
      prev = v;
    }
    // aproxima do nível do rio nos últimos 60 m sem subir
    for (let k = 0; k < n; k++) {
      const s = Math.min(L, k * Stream.STEP);
      const kk = smoothstep(L - 60, L, s);
      this.lv[k] = Math.max(mouth, lerp(this.lv[k], mouth, kk));
    }
    for (let k = 1; k < n; k++) this.lv[k] = Math.min(this.lv[k], this.lv[k - 1]);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of conf.pts) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    const m = 30;
    this.box = { x0: x0 - m, x1: x1 + m, z0: z0 - m, z1: z1 + m };
  }
  get length() {
    return this.line.length;
  }
  levelAtS(s: number) {
    const f = Math.max(0, Math.min(this.lv.length - 1.001, s / Stream.STEP));
    const k = Math.floor(f);
    return this.lv[k] + (this.lv[k + 1] - this.lv[k]) * (f - k);
  }
  widthAtS(s: number) {
    const u = saturate(s / this.line.length);
    // nascente estreita: só alarga nos primeiros 40 m
    return lerp(this.conf.w0, this.conf.w1, Math.pow(u, 0.8)) * smoothstep(-25, 40, s);
  }
  /** Projeção (false fora da caixa). Nascente: a água começa alguns metros depois do início. */
  query(x: number, z: number, out: StreamQ): boolean {
    const b = this.box;
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false;
    const p = this.line.project(x, z, _proj2);
    if (p.d > 30) return false;
    out.d = p.d;
    out.s = p.s;
    out.lvl = this.levelAtS(p.s);
    out.w = Math.max(0.05, this.widthAtS(p.s));
    return true;
  }
}
const _proj2: Proj = { d: 0, side: 0, s: 0, i: 0, t: 0 };
