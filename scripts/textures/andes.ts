/** Atlas de vegetação andina e cultivos (4x4, base embaixo, ponta em cima). Referência: fotos do altiplano. */
import { RNG, StrokeCanvas, RGB, hex, mix3, mul3, lerp } from './lib';

type Painter = (sc: StrokeCanvas, rng: RNG) => void;
const P = (n: number, S: number) => (n * S) / 512;

function curve(x0: number, y0: number, ang: number, len: number, bend: number, segs: number): [number, number][] {
  const pts: [number, number][] = [[x0, y0]];
  for (let k = 1; k <= segs; k++) {
    const a = ang + (bend * k) / segs;
    const [px, py] = pts[k - 1];
    pts.push([px + Math.cos(a) * (len / segs), py + Math.sin(a) * (len / segs)]);
  }
  return pts;
}

function leafShape(sc: StrokeCanvas, x: number, y: number, ang: number, len: number, wid: number, col: RGB, point: number, veins = true) {
  sc.ellipse(
    x + Math.cos(ang) * len,
    y + Math.sin(ang) * len,
    len,
    wid,
    ang,
    (lx, ly) => {
      const fold = ly > 0 ? 1.06 : 0.86;
      const rib = Math.abs(ly) < 0.06 ? 0.8 : 1;
      const vein = veins && Math.abs(Math.sin((lx - Math.abs(ly) * 0.8) * 10)) < 0.12 ? 0.9 : 1;
      return mul3(col, fold * rib * vein * (0.9 + 0.12 * (1 - Math.abs(lx))));
    },
    () => 0.6,
    1,
    point,
    'over',
  );
}

/** Ichu (Jarava ichu): touceira densa de lâminas finas e eretas, base verde, pontas palha. */
function ichu(opts: { n: number; base: RGB[]; tip: RGB[]; spread: number; plumes: number; lenR: [number, number] }): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const blades: { pts: [number, number][]; c: RGB; t: RGB; w: number; z: number }[] = [];
    for (let i = 0; i < opts.n; i++) {
      const x0 = S * 0.5 + rng.gauss() * S * 0.07;
      const lean = rng.gauss() * opts.spread;
      const len = S * rng.range(opts.lenR[0], opts.lenR[1]);
      blades.push({ pts: curve(x0, S * 0.997, -Math.PI / 2 + lean, len, lean * rng.range(0.4, 1.4) + rng.gauss() * 0.12, 9), c: rng.pick(opts.base), t: rng.pick(opts.tip), w: P(rng.range(2.4, 4.2), S), z: rng.next() });
    }
    blades.sort((a, b) => a.z - b.z);
    for (const b of blades) {
      const k = lerp(0.6, 1.1, b.z);
      sc.polyline(b.pts, b.w, P(0.7, S), (t, a) => mul3(mix3(b.c, b.t, Math.pow(t, 0.8)), k * (0.5 + 0.6 * t) * (1 - 0.16 * Math.max(0, a))), (t) => t);
    }
    // panículas plumosas prateadas (ichu em semente)
    for (let i = 0; i < opts.plumes; i++) {
      const x0 = S * 0.5 + rng.gauss() * S * 0.05;
      const pts = curve(x0, S * 0.997, -Math.PI / 2 + rng.gauss() * opts.spread * 0.7, S * rng.range(0.85, 0.98), rng.gauss() * 0.25, 9);
      sc.polyline(pts, P(1.6, S), P(1, S), () => hex('#b9a678'), () => 0.85);
      const n = pts.length;
      for (let q = 0; q < 26; q++) {
        const t = rng.range(0.55, 1);
        const kk = Math.min(n - 2, Math.floor(t * (n - 1)));
        const [x, y] = pts[kk];
        const a = -Math.PI / 2 + rng.gauss() * 0.5;
        const l = P(rng.range(6, 16), S);
        sc.segment(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, P(2, S), P(0.6, S), mul3(hex('#dcd2b4'), rng.range(0.85, 1.1)), 0.9);
      }
    }
  };
}

/** Tola (Parastrephia): arbusto resinoso de galhos finos e folhas minúsculas verde-acinzentadas. */
const tola: Painter = (sc, rng) => {
  const S = sc.w;
  const twigs: [number, number][][] = [];
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI / 2 + (rng.next() * 2 - 1) * 1.05;
    twigs.push(curve(S * 0.5 + rng.gauss() * P(14, S), S * 0.995, a, S * rng.range(0.45, 0.85), rng.gauss() * 0.5, 9));
  }
  for (const t of twigs) sc.polyline(t, P(5, S), P(1.2, S), (_t, a) => mul3(hex('#5a4a3a'), 1 - 0.3 * a * a), () => 0.3);
  const cols = [hex('#5b6a44'), hex('#66744c'), hex('#4f5d3c'), hex('#74805a'), hex('#6e7a4e')];
  // folhagem em tufos compactos ao longo dos galhos (aspecto de almofada resinosa)
  for (let i = 0; i < 5200; i++) {
    const tw = rng.pick(twigs);
    const t = rng.range(0.25, 1);
    const k = Math.min(tw.length - 1, Math.floor(t * (tw.length - 1)));
    const [x, y] = tw[k];
    const a = rng.next() * Math.PI * 2;
    const off = P(rng.range(0, 22), S) * t;
    const cx = x + Math.cos(a) * off, cy = y + Math.sin(a) * off;
    const r = P(rng.range(4, 11), S);
    const aa = rng.next() * Math.PI * 2;
    const c = mul3(rng.pick(cols), rng.range(0.65, 1.15) * (0.8 + 0.3 * (1 - t)));
    sc.segment(cx, cy, cx + Math.cos(aa) * r, cy + Math.sin(aa) * r, P(3.2, S), P(1.2, S), c, 0.6);
  }
  // florzinhas amarelas
  for (let i = 0; i < 26; i++) {
    const tw = rng.pick(twigs);
    const [x, y] = tw[tw.length - 1];
    sc.ellipse(x + rng.gauss() * P(6, S), y + rng.gauss() * P(6, S), P(4, S), P(4, S), 0, hex('#c9a83c'), () => 0.8);
  }
};

/** Capim baixo da puna (verde-amarelado, denso). */
const punaGrass: Painter = (sc, rng) => {
  const S = sc.w;
  for (let i = 0; i < 160; i++) {
    const x0 = S * 0.5 + rng.gauss() * S * 0.16;
    const lean = rng.gauss() * 0.45;
    const pts = curve(x0, S * 0.997, -Math.PI / 2 + lean, S * rng.range(0.25, 0.7), lean * 0.8, 7);
    const c = mul3(rng.pick([hex('#8a8a48'), hex('#9a9450'), hex('#75803e'), hex('#a8995a'), hex('#6d7a3a')]), rng.range(0.8, 1.12));
    sc.polyline(pts, P(4, S), P(0.8, S), (t, a) => mul3(c, (0.55 + 0.55 * t) * (1 - 0.15 * Math.max(0, a))), (t) => t);
  }
};

/** Juncos e ciperáceas dos bofedales (verde escuro, pontas marrons). */
const sedge: Painter = (sc, rng) => {
  const S = sc.w;
  for (let i = 0; i < 70; i++) {
    const x0 = S * 0.5 + rng.gauss() * S * 0.1;
    const pts = curve(x0, S * 0.997, -Math.PI / 2 + rng.gauss() * 0.14, S * rng.range(0.45, 0.97), rng.gauss() * 0.3, 8);
    const c = mul3(rng.pick([hex('#3f5a2c'), hex('#4a6632'), hex('#365026'), hex('#56703a')]), rng.range(0.85, 1.15));
    sc.polyline(pts, P(5, S), P(1, S), (t, a) => mix3(mul3(c, 0.6 + 0.5 * t), hex('#7a6a44'), Math.max(0, t - 0.82) * 4).map((v) => v * (1 - 0.15 * a * a)) as RGB, (t) => t);
  }
};

/** Flores da puna: rosetas com flores brancas, amarelas e lilases (gencianas, wernerias). */
const punaFlowers: Painter = (sc, rng) => {
  const S = sc.w;
  for (let i = 0; i < 50; i++) {
    const x0 = S * 0.5 + rng.gauss() * S * 0.15;
    const pts = curve(x0, S * 0.997, -Math.PI / 2 + rng.gauss() * 0.3, S * rng.range(0.2, 0.55), rng.gauss() * 0.3, 5);
    sc.polyline(pts, P(4, S), P(1.5, S), (t) => mul3(hex('#5d7034'), 0.6 + 0.5 * t), (t) => t);
  }
  const cols = [hex('#e8e4d6'), hex('#d8b640'), hex('#9b7cc4'), hex('#e2d6e8')];
  for (let i = 0; i < 22; i++) {
    const x = S * 0.5 + rng.gauss() * S * 0.17, y = S * rng.range(0.42, 0.8);
    const c = rng.pick(cols);
    for (let q = 0; q < 6; q++) {
      const a = (q / 6) * Math.PI * 2;
      sc.ellipse(x + Math.cos(a) * P(6, S), y + Math.sin(a) * P(6, S), P(7, S), P(3.5, S), a, mul3(c, rng.range(0.85, 1.05)), () => 0.8, 1, 0.4);
    }
    sc.ellipse(x, y, P(3, S), P(3, S), 0, hex('#c89a30'), () => 0.85);
  }
};

/** Batata: folhas compostas rugosas verde-escuras em ramos arqueados. */
const potatoLeaves: Painter = (sc, rng) => {
  const S = sc.w;
  const stems: [number, number][][] = [];
  for (let i = 0; i < 7; i++) stems.push(curve(S * 0.5 + rng.gauss() * P(18, S), S * 0.997, -Math.PI / 2 + (rng.next() * 2 - 1) * 0.9, S * rng.range(0.55, 0.9), rng.gauss() * 0.6, 8));
  for (const s of stems) sc.polyline(s, P(6, S), P(2.5, S), () => hex('#4a5e2c'), () => 0.4);
  const cols = [hex('#35522a'), hex('#3f5e2e'), hex('#4a6a34'), hex('#2f4a26')];
  for (const s of stems)
    for (let k = 2; k < s.length; k++) {
      const [x, y] = s[k];
      const dir = Math.atan2(s[Math.min(s.length - 1, k + 1)][1] - y, s[Math.min(s.length - 1, k + 1)][0] - x);
      for (const side of [-1, 1]) {
        const a = dir + side * rng.range(0.9, 1.4);
        const L = P(rng.range(22, 34), S);
        leafShape(sc, x, y, a, L * 0.5, L * 0.3, mul3(rng.pick(cols), rng.range(0.85, 1.15)), 0.35);
      }
      if (k === s.length - 1) leafShape(sc, x, y, dir, P(18, S), P(10, S), rng.pick(cols), 0.4);
    }
};

/** Flor da batata (lilás/branca, centro amarelo). */
const potatoFlower: Painter = (sc, rng) => {
  const S = sc.w;
  for (let i = 0; i < 9; i++) {
    const pts = curve(S * 0.5 + rng.gauss() * P(40, S), S * 0.997, -Math.PI / 2 + rng.gauss() * 0.3, S * rng.range(0.4, 0.75), rng.gauss() * 0.4, 6);
    sc.polyline(pts, P(4, S), P(2, S), () => hex('#4a5e2c'), () => 0.5);
    const [x, y] = pts[pts.length - 1];
    const c = rng.next() < 0.5 ? hex('#b49ad8') : hex('#ece6f0');
    for (let f = 0; f < 3; f++) {
      const fx = x + rng.gauss() * P(14, S), fy = y + rng.gauss() * P(10, S);
      for (let q = 0; q < 5; q++) {
        const a = (q / 5) * Math.PI * 2 + rng.next();
        sc.ellipse(fx + Math.cos(a) * P(7, S), fy + Math.sin(a) * P(7, S), P(8, S), P(5, S), a, mul3(c, rng.range(0.85, 1.05)), () => 0.8, 1, 0.5);
      }
      sc.ellipse(fx, fy, P(3.5, S), P(3.5, S), 0, hex('#e0b828'), () => 0.9);
    }
  }
};

/** Quinoa: haste com folhas triangulares (pata-de-ganso) com pruína esbranquiçada. */
const quinoaLeaves: Painter = (sc, rng) => {
  const S = sc.w;
  const stem = curve(S * 0.5, S * 0.997, -Math.PI / 2, S * 0.95, rng.gauss() * 0.1, 10);
  sc.polyline(stem, P(9, S), P(4, S), (t) => mix3(hex('#6a7a3a'), hex('#8a5a5a'), t * 0.4), () => 0.4);
  const cols = [hex('#6f8a3e'), hex('#7c9846'), hex('#64803a'), hex('#88a050')];
  for (let k = 1; k < stem.length - 1; k++) {
    const [x, y] = stem[k];
    for (const side of [-1, 1]) {
      const a = -Math.PI / 2 + side * rng.range(0.7, 1.3);
      const L = P(rng.range(46, 70), S) * (1 - (k / stem.length) * 0.45);
      const px = x + Math.cos(a) * L * 0.25, py = y + Math.sin(a) * L * 0.25;
      sc.segment(x, y, px, py, P(2.5, S), P(1.8, S), hex('#6a7a3a'), 0.5);
      const c = mix3(mul3(rng.pick(cols), rng.range(0.85, 1.1)), hex('#c8ccb0'), 0.18);
      // folha rômbica/triangular com bordas denteadas
      sc.ellipse(px + Math.cos(a) * L * 0.45, py + Math.sin(a) * L * 0.45, L * 0.5, L * 0.38, a, (lx, ly) => mul3(c, (Math.abs(ly) < 0.06 ? 0.85 : 1) * (0.88 + 0.15 * (1 - Math.abs(lx))) * (Math.sin(Math.atan2(ly, lx) * 9) > 0.7 ? 0.9 : 1)), () => 0.6, 1, 0.55, 'over');
    }
  }
};

/** Panícula da quinoa: grãos densos em glomérulos (pintada clara para tingir: vermelho, laranja, roxo, amarelo). */
const quinoaPanicle: Painter = (sc, rng) => {
  const S = sc.w;
  const axis = curve(S * 0.5, S * 0.997, -Math.PI / 2, S * 0.96, rng.gauss() * 0.12, 10);
  sc.polyline(axis, P(8, S), P(3, S), () => hex('#a08c6c'), () => 0.4);
  for (let i = 0; i < 6500; i++) {
    const t = Math.pow(rng.next(), 0.75);
    const tt = t * (axis.length - 1);
    const k = Math.min(axis.length - 2, Math.floor(tt));
    const f = tt - k;
    const x = lerp(axis[k][0], axis[k + 1][0], f), y = lerp(axis[k][1], axis[k + 1][1], f);
    const wid = P(95, S) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 1.05)), 0.7) * (0.7 + 0.3 * rng.next());
    const gx = x + rng.gauss() * wid * 0.45, gy = y + rng.gauss() * P(6, S);
    const r = P(rng.range(2.5, 4.5), S);
    const c = mul3(hex('#e6dccb'), rng.range(0.68, 1.08));
    sc.ellipse(gx, gy, r, r * 0.9, 0, (lx, ly) => mul3(c, 0.72 + 0.35 * (1 - (lx * 0.5 + ly * 0.8 + 1) * 0.5)), () => 0.8);
  }
};

/** Cevada: hastes com espigas e aristas longas. `ripe` = dourada, curvada pelo peso. */
function barley(ripe: boolean): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const stalkC = ripe ? [hex('#c8a85c'), hex('#b8984e'), hex('#d4b46a')] : [hex('#6f8a3c'), hex('#7a9644'), hex('#668236')];
    const earC = ripe ? [hex('#d9bc72'), hex('#cdb06a'), hex('#e2c886')] : [hex('#88a050'), hex('#94aa5a'), hex('#7e9848')];
    for (let i = 0; i < 26; i++) {
      const x0 = S * 0.5 + rng.gauss() * S * 0.12;
      const lean = rng.gauss() * 0.12;
      const len = S * rng.range(0.62, 0.8);
      const pts = curve(x0, S * 0.997, -Math.PI / 2 + lean, len, (ripe ? 0.55 : 0.12) * (rng.next() < 0.5 ? -1 : 1) * rng.range(0.4, 1), 9);
      const c = rng.pick(stalkC);
      sc.polyline(pts, P(3.4, S), P(2.4, S), (t) => mul3(c, 0.65 + 0.45 * t), () => 0.5);
      // folha
      const lk = 2 + Math.floor(rng.next() * 3);
      const [lx, ly] = pts[lk];
      sc.polyline(curve(lx, ly, -Math.PI / 2 + (rng.next() < 0.5 ? -1 : 1) * 0.6, P(70, S), rng.gauss() * 0.6, 5), P(6, S), P(1, S), (t) => mul3(c, 0.7 + 0.3 * t), () => 0.55);
      // espiga
      const top = pts[pts.length - 1], pre = pts[pts.length - 2];
      const dir = Math.atan2(top[1] - pre[1], top[0] - pre[0]);
      const eL = P(46, S);
      for (let g = 0; g < 9; g++) {
        const t = g / 8;
        const gx = top[0] + Math.cos(dir) * eL * t, gy = top[1] + Math.sin(dir) * eL * t;
        for (const side of [-1, 1]) {
          const ec = mul3(rng.pick(earC), rng.range(0.85, 1.08));
          sc.ellipse(gx + Math.cos(dir + side * 1.2) * P(3, S), gy + Math.sin(dir + side * 1.2) * P(3, S), P(5.5, S), P(3, S), dir + side * 0.35, (lxx) => mul3(ec, 0.8 + 0.25 * (1 - Math.abs(lxx))), () => 0.8);
          // arista longa
          const aa = dir + side * 0.28;
          sc.segment(gx, gy, gx + Math.cos(aa) * P(48, S), gy + Math.sin(aa) * P(48, S), P(1.3, S), P(0.6, S), mul3(ec, 1.05), 0.85);
        }
      }
    }
  };
}

/** Fava: hastes quadrangulares eretas com folíolos ovais verde-azulados em pares. */
const favaLeaves: Painter = (sc, rng) => {
  const S = sc.w;
  for (let s = 0; s < 4; s++) {
    const stem = curve(S * 0.5 + (s - 1.5) * P(26, S) + rng.gauss() * P(6, S), S * 0.997, -Math.PI / 2 + rng.gauss() * 0.08, S * rng.range(0.82, 0.96), rng.gauss() * 0.08, 10);
    sc.polyline(stem, P(7, S), P(4, S), () => hex('#5e7a44'), () => 0.4);
    const cols = [hex('#5f7f58'), hex('#6a8a62'), hex('#58755a'), hex('#739068')];
    for (let k = 1; k < stem.length; k++) {
      const [x, y] = stem[k];
      for (const side of [-1, 1]) {
        if (rng.next() < 0.2) continue;
        const a = -Math.PI / 2 + side * rng.range(0.5, 1.0);
        const L = P(rng.range(18, 26), S);
        leafShape(sc, x, y, a, L, L * 0.55, mul3(rng.pick(cols), rng.range(0.85, 1.12)), 0.15, false);
      }
    }
  }
};

/** Fava em flor e com vagens: flores brancas com mancha escura, vagens verdes pendentes. */
const favaPods: Painter = (sc, rng) => {
  const S = sc.w;
  for (let s = 0; s < 3; s++) {
    const stem = curve(S * 0.5 + (s - 1) * P(36, S), S * 0.997, -Math.PI / 2 + rng.gauss() * 0.08, S * rng.range(0.85, 0.96), rng.gauss() * 0.08, 10);
    sc.polyline(stem, P(7, S), P(4, S), () => hex('#5e7a44'), () => 0.4);
    for (let k = 2; k < stem.length - 1; k++) {
      const [x, y] = stem[k];
      const side = k % 2 ? 1 : -1;
      leafShape(sc, x, y, -Math.PI / 2 + side * 0.8, P(17, S), P(9, S), mul3(hex('#62825c'), rng.range(0.85, 1.1)), 0.15, false);
      if (k > 3 && rng.next() < 0.75) {
        // vagem pendente
        const a = Math.PI / 2 + side * rng.range(0.3, 0.7);
        const pts = curve(x, y, a, P(rng.range(44, 62), S), side * 0.35, 6);
        sc.polyline(pts, P(15, S), P(9, S), (t, ac) => mul3(hex('#6e9446'), (0.72 + 0.4 * (1 - Math.abs(ac + 0.3))) * (0.93 + 0.07 * Math.sin(t * 20))), () => 0.7);
      } else if (rng.next() < 0.8) {
        // cacho de flores brancas com estandarte levemente arroxeado
        for (let f = 0; f < 3; f++) {
          const fx = x + side * P(8 + f * 6, S), fy = y + P(f * 5 - 4, S);
          sc.ellipse(fx, fy, P(8, S), P(5, S), -Math.PI / 2 + side * 0.5, (lx) => mix3(hex('#efece4'), hex('#b8a6c8'), Math.max(0, -lx) * 0.6), () => 0.85, 1, 0.35);
        }
      }
    }
  }
};

/** Mudas recém-brotadas (cotilédones) para os primeiros estágios. */
const sprouts: Painter = (sc, rng) => {
  const S = sc.w;
  for (let i = 0; i < 8; i++) {
    const x0 = S * 0.5 + rng.gauss() * S * 0.18;
    const pts = curve(x0, S * 0.997, -Math.PI / 2 + rng.gauss() * 0.15, S * rng.range(0.3, 0.5), rng.gauss() * 0.2, 5);
    sc.polyline(pts, P(5, S), P(3.5, S), () => hex('#7a9a48'), () => 0.5);
    const [x, y] = pts[pts.length - 1];
    for (const side of [-1, 1]) leafShape(sc, x, y, -Math.PI / 2 + side * 1.0, P(rng.range(22, 34), S), P(12, S), mul3(hex('#86a84e'), rng.range(0.85, 1.12)), 0.3, false);
  }
};

/** Copa de touceira vista de cima: lâminas irradiando do centro (domo), pontas claras. */
function ichuTop(base: RGB[], tip: RGB[], plumes: number): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const cx = S / 2, cy = S / 2;
    const blades: { pts: [number, number][]; c: RGB; t: RGB; w: number; z: number }[] = [];
    for (let i = 0; i < 520; i++) {
      const a = rng.next() * Math.PI * 2;
      const r0 = Math.abs(rng.gauss()) * S * 0.05;
      const len = S * rng.range(0.16, 0.47);
      blades.push({ pts: curve(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, a, len, rng.gauss() * 0.35, 6), c: rng.pick(base), t: rng.pick(tip), w: P(rng.range(2.4, 4), S), z: rng.next() });
    }
    // lâminas longas por baixo, curtas e claras por cima (sensação de volume)
    blades.sort((a, b) => a.z - b.z);
    for (const b of blades) {
      const k = lerp(0.55, 1.12, b.z);
      sc.polyline(b.pts, b.w, P(0.7, S), (t, a) => mul3(mix3(b.c, b.t, Math.pow(t, 0.7)), k * (0.55 + 0.55 * t) * (1 - 0.15 * Math.max(0, a))), (t) => 0.4 + t * 0.4);
    }
    for (let i = 0; i < plumes; i++) {
      const a = rng.next() * Math.PI * 2, r = S * rng.range(0.1, 0.4);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      for (let q = 0; q < 18; q++) {
        const aa = a + rng.gauss() * 0.5, l = P(rng.range(6, 14), S);
        sc.segment(x, y, x + Math.cos(aa) * l, y + Math.sin(aa) * l, P(2, S), P(0.6, S), mul3(hex('#dcd2b4'), rng.range(0.85, 1.1)), 0.9);
      }
    }
  };
}

export const ANDES_CELLS: { name: string; painter: Painter }[] = [
  { name: 'ichuGold', painter: ichu({ n: 210, base: [hex('#6e7a3c'), hex('#7d8240'), hex('#8a8648')], tip: [hex('#d6bb72'), hex('#cfb066'), hex('#e0c886'), hex('#c4a45e')], spread: 0.32, plumes: 0, lenR: [0.55, 0.98] }) },
  { name: 'ichuGreen', painter: ichu({ n: 200, base: [hex('#5c7034'), hex('#68783a'), hex('#728240')], tip: [hex('#a8a25a'), hex('#b8a862'), hex('#9a9a52')], spread: 0.3, plumes: 0, lenR: [0.5, 0.95] }) },
  { name: 'ichuDry', painter: ichu({ n: 180, base: [hex('#8a7e58'), hex('#958a60')], tip: [hex('#d8cca6'), hex('#cfc29a'), hex('#e2d8b8')], spread: 0.38, plumes: 7, lenR: [0.5, 0.9] }) },
  { name: 'tola', painter: tola },
  { name: 'punaGrass', painter: punaGrass },
  { name: 'sedge', painter: sedge },
  { name: 'punaFlowers', painter: punaFlowers },
  { name: 'potatoLeaves', painter: potatoLeaves },
  { name: 'potatoFlower', painter: potatoFlower },
  { name: 'quinoaLeaves', painter: quinoaLeaves },
  { name: 'quinoaPanicle', painter: quinoaPanicle },
  { name: 'barleyGreen', painter: barley(false) },
  { name: 'barleyRipe', painter: barley(true) },
  { name: 'favaLeaves', painter: favaLeaves },
  { name: 'favaPods', painter: favaPods },
  { name: 'sprouts', painter: sprouts },
  { name: 'ichuTopGold', painter: ichuTop([hex('#6e7a3c'), hex('#7d8240'), hex('#8a8648')], [hex('#d6bb72'), hex('#cfb066'), hex('#e0c886'), hex('#c4a45e')], 0) },
  { name: 'ichuTopGreen', painter: ichuTop([hex('#5c7034'), hex('#68783a'), hex('#728240')], [hex('#a8a25a'), hex('#b8a862'), hex('#9a9a52')], 0) },
  { name: 'ichuTopDry', painter: ichuTop([hex('#8a7e58'), hex('#958a60')], [hex('#d8cca6'), hex('#cfc29a'), hex('#e2d8b8')], 10) },
  { name: 'stubble', painter: (sc, rng) => {
    const S = sc.w;
    for (let i = 0; i < 120; i++) {
      const x0 = S * 0.5 + rng.gauss() * S * 0.2;
      const pts = curve(x0, S * 0.997, -Math.PI / 2 + rng.gauss() * 0.25, S * rng.range(0.08, 0.22), rng.gauss() * 0.3, 3);
      sc.polyline(pts, P(4, S), P(3, S), (t) => mul3(hex('#c2a868'), 0.7 + 0.4 * t), () => 0.6);
    }
  } },
];
