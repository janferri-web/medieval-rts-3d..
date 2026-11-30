/** Pinturas procedurais das "cards" de folhagem (atlas 4x4). Cada célula: base embaixo, ponta em cima. */
import { RNG, StrokeCanvas, RGB, hex, mix3, mul3, clamp, lerp } from './lib';

type Painter = (sc: StrokeCanvas, rng: RNG) => void;
const P = (n: number, S: number) => (n * S) / 512;

function curvePts(x0: number, y0: number, ang: number, len: number, bend: number, segs: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    const a = ang + bend * t;
    // integração simples
    if (k === 0) pts.push([x0, y0]);
    else {
      const [px, py] = pts[k - 1];
      pts.push([px + Math.cos(a) * (len / segs), py + Math.sin(a) * (len / segs)]);
    }
  }
  return pts;
}

/** Ramo de abeto/espruce com agulhas. */
function spruceFrond(opts: { maxTwig: number; density: number; dark: RGB; light: RGB; tip: RGB; twigBend: number; stem: RGB }): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const base: [number, number] = [S * 0.5, S * 0.985];
    const stemPts = curvePts(base[0], base[1], -Math.PI / 2 + rng.gauss() * 0.05, S * 0.95, rng.gauss() * 0.12, 12);
    const needle = (x: number, y: number, dir: number, nl: number, col: RGB) => {
      sc.segment(x, y, x + Math.cos(dir) * nl, y + Math.sin(dir) * nl, P(2.6, S), P(1.0, S), (t, a) => mul3(col, (0.8 + 0.3 * t) * (1 - 0.15 * a * a)), 0.5, 1);
    };
    const needleCol = (tip: number) => {
      const c = mix3(opts.dark, opts.light, rng.next() * 0.8);
      return mix3(mul3(c, rng.range(0.75, 1.12)), opts.tip, tip > 0.78 ? (tip - 0.78) * 2.4 * rng.next() : 0);
    };
    const twigs: { pts: [number, number][]; w: number }[] = [];
    // ramos laterais
    const nT = Math.round(28 * opts.density);
    for (let i = 0; i < nT; i++) {
      const t = 0.04 + (i / nT) * 0.9 + rng.gauss() * 0.01;
      const si = Math.min(11, Math.floor(t * 12));
      const p0 = stemPts[si];
      const p1 = stemPts[si + 1];
      const f = t * 12 - si;
      const x = lerp(p0[0], p1[0], f);
      const y = lerp(p0[1], p1[1], f);
      const stemAng = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
      const side = i % 2 === 0 ? 1 : -1;
      const prof = Math.pow(Math.sin(Math.PI * clamp(t * 0.95 + 0.08)), 0.7) * (1 - t * 0.35);
      const len = S * opts.maxTwig * prof * rng.range(0.75, 1.1);
      if (len < S * 0.03) continue;
      const ang = stemAng + side * rng.range(0.8, 1.1);
      const mainPts = curvePts(x, y, ang, len, -side * opts.twigBend * rng.range(0.3, 1), 6);
      twigs.push({ pts: mainPts, w: P(3, S) });
      // sub-ramos
      const nSub = Math.floor(len / (S * 0.06));
      for (let k = 1; k < nSub; k++) {
        const tt = k / nSub;
        const q = mainPts[Math.floor(tt * 6)];
        const sa = ang + (k % 2 ? 1 : -1) * rng.range(0.7, 1.0);
        twigs.push({ pts: curvePts(q[0], q[1], sa, len * 0.28 * (1 - tt * 0.6) * rng.range(0.7, 1.2), 0, 3), w: P(1.8, S) });
      }
    }
    // caules
    sc.polyline(stemPts, P(6, S), P(2, S), (_t, a) => mul3(opts.stem, 1 - 0.3 * a * a), () => 0.3);
    for (const tw of twigs) sc.polyline(tw.pts, tw.w, tw.w * 0.5, (_t, a) => mul3(opts.stem, 0.9 - 0.3 * a * a), () => 0.35);
    // agulhas ao longo de todos os ramos (incluindo o principal)
    const all = [{ pts: stemPts, w: 0 }, ...twigs];
    for (const tw of all) {
      const pts = tw.pts;
      let total = 0;
      for (let k = 1; k < pts.length; k++) total += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      const step = P(3.2, S) / opts.density;
      let acc = 0;
      for (let k = 1; k < pts.length; k++) {
        const [ax, ay] = pts[k - 1];
        const [bx, by] = pts[k];
        const sl = Math.hypot(bx - ax, by - ay);
        const dir = Math.atan2(by - ay, bx - ax);
        for (let d = 0; d < sl; d += step) {
          const tip = (acc + d) / total;
          const x = ax + Math.cos(dir) * d;
          const y = ay + Math.sin(dir) * d;
          const nl = P(rng.range(13, 19), S) * (1 - tip * 0.25);
          for (const side of [1, -1]) needle(x, y, dir + side * rng.range(0.6, 1.15), nl, needleCol(tip));
          if (rng.next() < 0.6) needle(x, y, dir + rng.gauss() * 0.5, nl * 0.7, mul3(needleCol(tip), 1.1));
        }
        acc += sl;
      }
    }
  };
}

function leaf(sc: StrokeCanvas, x: number, y: number, ang: number, len: number, wid: number, col: RGB, point: number) {
  const cx = x + Math.cos(ang) * len;
  const cy = y + Math.sin(ang) * len;
  sc.ellipse(
    cx,
    cy,
    len,
    wid,
    ang,
    (lx, ly) => {
      const fold = ly > 0 ? 1.05 : 0.86;
      const rib = Math.abs(ly) < 0.07 ? 0.78 : 1;
      const vein = Math.abs(Math.sin((lx - Math.abs(ly) * 0.8) * 9)) < 0.12 ? 0.92 : 1;
      return mul3(col, fold * rib * vein * (0.92 + 0.1 * (1 - Math.abs(lx))));
    },
    () => 0.6,
    1,
    point,
    'over',
  );
}

function leafCluster(opts: { leafLen: [number, number]; leafW: number; cols: RGB[]; point: number; twig: RGB; n: number; spread: number }): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const base: [number, number] = [S * 0.5, S * 0.99];
    const twigs: [number, number][][] = [];
    const nTw = rng.int(5, 7);
    for (let i = 0; i < nTw; i++) {
      const a = -Math.PI / 2 + ((i / (nTw - 1)) * 2 - 1) * opts.spread + rng.gauss() * 0.1;
      twigs.push(curvePts(base[0] + rng.gauss() * P(6, S), base[1], a, S * rng.range(0.55, 0.85), rng.gauss() * 0.4, 8));
    }
    for (const t of twigs) sc.polyline(t, P(4.5, S), P(1.2, S), (_t, a) => mul3(opts.twig, 1 - 0.35 * a * a), () => 0.3);
    // folhas: escuras (fundo) primeiro, claras depois
    const leaves: { x: number; y: number; a: number; l: number; c: RGB; z: number }[] = [];
    for (let i = 0; i < opts.n; i++) {
      const tw = rng.pick(twigs);
      const t = rng.range(0.25, 1);
      const k = Math.min(tw.length - 2, Math.floor(t * (tw.length - 1)));
      const [x, y] = tw[k];
      const dir = Math.atan2(tw[k + 1][1] - y, tw[k + 1][0] - x);
      const z = rng.next();
      const c = mul3(rng.pick(opts.cols), lerp(0.62, 1.12, z));
      leaves.push({ x, y, a: dir + rng.gauss() * 1.0, l: P(rng.range(opts.leafLen[0], opts.leafLen[1]), S), c, z });
    }
    leaves.sort((a, b) => a.z - b.z);
    for (const L of leaves) {
      // pecíolo
      const px = L.x + Math.cos(L.a) * L.l * 0.3;
      const py = L.y + Math.sin(L.a) * L.l * 0.3;
      sc.segment(L.x, L.y, px, py, P(1.6, S), P(1.2, S), mul3(opts.twig, 1.2), 0.4);
      leaf(sc, px, py, L.a, L.l, L.l * opts.leafW, L.c, opts.point);
    }
  };
}

function grassTuft(opts: { n: number; len: [number, number]; cols: RGB[]; dry: RGB[]; dryP: number; width: number; seedStalks: number; spread: number }): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const blades: { pts: [number, number][]; w: number; c: RGB; d: boolean }[] = [];
    for (let i = 0; i < opts.n; i++) {
      const x0 = S * 0.5 + rng.gauss() * S * 0.09;
      const lean = rng.gauss() * opts.spread;
      const len = S * rng.range(opts.len[0], opts.len[1]);
      const bend = lean * rng.range(0.6, 1.6) + rng.gauss() * 0.15;
      const d = rng.next() < opts.dryP;
      blades.push({ pts: curvePts(x0, S * 0.995, -Math.PI / 2 + lean, len, bend, 8), w: P(opts.width * rng.range(0.7, 1.3), S), c: d ? rng.pick(opts.dry) : rng.pick(opts.cols), d });
    }
    for (const b of blades) {
      const c = mul3(b.c, rng.range(0.8, 1.15));
      sc.polyline(b.pts, b.w, P(0.9, S), (t, a) => mul3(c, (0.45 + 0.65 * t) * (1 - 0.18 * Math.max(0, a))), (t) => t);
    }
    for (let i = 0; i < opts.seedStalks; i++) {
      const x0 = S * 0.5 + rng.gauss() * S * 0.06;
      const lean = rng.gauss() * 0.12;
      const len = S * rng.range(0.78, 0.97);
      const pts = curvePts(x0, S * 0.995, -Math.PI / 2 + lean, len, rng.gauss() * 0.15, 8);
      const stalkC = hex('#8a8a58');
      sc.polyline(pts, P(2.2, S), P(1.4, S), () => stalkC, () => 0.8);
      const top = pts[pts.length - 1];
      const prev = pts[pts.length - 3];
      const dir = Math.atan2(top[1] - prev[1], top[0] - prev[0]);
      const headLen = S * 0.17;
      for (let k = 0; k < 60; k++) {
        const t = rng.next();
        const x = top[0] - Math.cos(dir) * headLen * t;
        const y = top[1] - Math.sin(dir) * headLen * t;
        const a = dir + (rng.next() < 0.5 ? 1 : -1) * rng.range(0.15, 0.5);
        const l = P(rng.range(8, 18), S) * (1 - t * 0.3);
        sc.segment(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, P(2.4, S), P(1, S), mul3(hex('#8c7262'), rng.range(0.8, 1.2)), 0.9);
      }
    }
  };
}

const fireweed: Painter = (sc, rng) => {
  const S = sc.w;
  for (let s = 0; s < 3; s++) {
    const x0 = S * (0.5 + (s - 1) * 0.18 + rng.gauss() * 0.03);
    const len = S * rng.range(0.78, 0.97);
    const pts = curvePts(x0, S * 0.995, -Math.PI / 2 + rng.gauss() * 0.06, len, rng.gauss() * 0.1, 12);
    sc.polyline(pts, P(5, S), P(2.5, S), (t) => mix3(hex('#58502f'), hex('#7a3d4a'), t), () => 0.5);
    // folhas lanceoladas
    for (let k = 1; k < 8; k++) {
      const p = pts[k];
      const side = k % 2 ? 1 : -1;
      const a = -Math.PI / 2 + side * rng.range(0.7, 1.2);
      const l = P(rng.range(34, 46), S) * (1 - k * 0.06);
      leaf(sc, p[0], p[1], a, l, l * 0.17, mul3(hex('#4c6630'), rng.range(0.85, 1.15)), 0.7);
    }
    // racemo de flores
    for (let k = 7; k <= 12; k++) {
      const p0 = pts[k - 1];
      const p1 = pts[k];
      for (let f = 0; f < 4; f++) {
        const t = rng.next();
        const x = lerp(p0[0], p1[0], t);
        const y = lerp(p0[1], p1[1], t);
        const prog = (k - 7 + t) / 6;
        const side = rng.next() < 0.5 ? 1 : -1;
        const off = P(lerp(16, 4, prog), S);
        const fx = x + side * off;
        const fy = y + rng.gauss() * P(3, S);
        if (prog > 0.75) {
          sc.ellipse(fx, fy, P(4, S), P(6, S), 0.2 * side, mul3(hex('#7d2d55'), rng.range(0.8, 1.1)), () => 0.9);
          continue;
        }
        const r = P(lerp(10, 6, prog), S);
        const pc = mix3(hex('#c03c86'), hex('#de78b4'), rng.next());
        for (let pi = 0; pi < 4; pi++) {
          const pa = (pi / 4) * Math.PI * 2 + rng.next() * 0.4;
          sc.ellipse(fx + Math.cos(pa) * r * 0.6, fy + Math.sin(pa) * r * 0.6, r * 0.65, r * 0.5, pa, (lx) => mul3(pc, 0.85 + 0.2 * lx), () => 0.95, 1, 0, 'over');
        }
        sc.ellipse(fx, fy, P(2, S), P(2, S), 0, hex('#f2d8e8'), () => 1);
      }
    }
  }
};

const wildflowers: Painter = (sc, rng) => {
  const S = sc.w;
  grassTuft({ n: 30, len: [0.25, 0.5], cols: [hex('#4f6c2c'), hex('#5e7c34')], dry: [hex('#8a8550')], dryP: 0.1, width: 7, seedStalks: 0, spread: 0.5 })(sc, rng);
  for (let i = 0; i < 9; i++) {
    const x0 = S * 0.5 + rng.gauss() * S * 0.13;
    const len = S * rng.range(0.45, 0.9);
    const pts = curvePts(x0, S * 0.995, -Math.PI / 2 + rng.gauss() * 0.18, len, rng.gauss() * 0.2, 8);
    sc.polyline(pts, P(3, S), P(2, S), () => hex('#5b6e35'), () => 0.6);
    const top = pts[pts.length - 1];
    if (i % 3 === 0) {
      // milefólio (umbela branca)
      for (let k = 0; k < 40; k++) {
        const a = rng.next() * Math.PI * 2;
        const r = Math.sqrt(rng.next()) * P(26, S);
        sc.ellipse(top[0] + Math.cos(a) * r, top[1] + Math.sin(a) * r * 0.45, P(4, S), P(4, S), 0, mul3(hex('#e8e4d6'), rng.range(0.85, 1.05)), () => 1);
      }
    } else {
      // flores amarelas (arnica)
      const pc = i % 3 === 1 ? hex('#e3b52a') : hex('#d7c33a');
      for (let pi = 0; pi < 8; pi++) {
        const pa = (pi / 8) * Math.PI * 2;
        sc.ellipse(top[0] + Math.cos(pa) * P(11, S), top[1] + Math.sin(pa) * P(7, S), P(10, S), P(4, S), pa, mul3(pc, rng.range(0.9, 1.1)), () => 1, 1, 0, 'over');
      }
      sc.ellipse(top[0], top[1], P(6, S), P(5, S), 0, hex('#a7701e'), () => 1);
    }
  }
};

const fern: Painter = (sc, rng) => {
  const S = sc.w;
  const pts = curvePts(S * 0.5, S * 0.99, -Math.PI / 2, S * 0.96, rng.gauss() * 0.25, 20);
  const c0 = hex('#4d7a2c');
  const c1 = hex('#77a046');
  sc.polyline(pts, P(5, S), P(1.5, S), () => hex('#5e6e2e'), () => 0.4);
  for (let k = 2; k < 20; k++) {
    const p = pts[k];
    const q = pts[k + 1];
    const dir = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const t = k / 20;
    const plen = S * 0.24 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.7);
    for (const side of [1, -1]) {
      const a = dir + side * 1.15;
      const pp = curvePts(p[0], p[1], a, plen, -side * 0.25, 6);
      sc.polyline(pp, P(2.2, S), P(1, S), () => hex('#5e6e2e'), () => 0.45);
      const nP = Math.max(3, Math.round(plen / P(9, S)));
      for (let j = 0; j < nP; j++) {
        const tt = j / nP;
        const qq = pp[Math.min(5, Math.floor(tt * 6))];
        const ll = P(10, S) * (1 - tt * 0.6);
        const col = mul3(mix3(c0, c1, tt * 0.7 + rng.next() * 0.3), rng.range(0.85, 1.1));
        for (const s2 of [1, -1]) leaf(sc, qq[0], qq[1], a + s2 * 1.2 - side * 0.3, ll, ll * 0.45, col, 0.1);
      }
    }
  }
};

const reeds: Painter = (sc, rng) => {
  const S = sc.w;
  for (let i = 0; i < 46; i++) {
    const x0 = S * 0.5 + rng.gauss() * S * 0.12;
    const len = S * rng.range(0.5, 0.98);
    const pts = curvePts(x0, S * 0.995, -Math.PI / 2 + rng.gauss() * 0.1, len, rng.gauss() * 0.25, 8);
    const c = mul3(rng.pick([hex('#5a6f40'), hex('#64794a'), hex('#4e6438')]), rng.range(0.85, 1.15));
    const tipC = hex('#8f7f52');
    sc.polyline(pts, P(5.5, S), P(1, S), (t, a) => mix3(mul3(c, 0.6 + 0.5 * t), tipC, Math.max(0, t - 0.75) * 3) .map((v) => v * (1 - 0.15 * a * a)) as RGB, (t) => t);
  }
};

const deadTwig: Painter = (sc, rng) => {
  const S = sc.w;
  const bark = hex('#5f564c');
  const lichen = hex('#a7ad94');
  const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const pts = curvePts(x, y, a, len, rng.gauss() * 0.3, 5);
    sc.polyline(pts, w, w * 0.55, (_t, ac) => mul3(bark, 1.1 - 0.4 * ac * ac), () => 0.5);
    if (depth < 3) {
      const nb = rng.int(2, 4);
      for (let i = 0; i < nb; i++) {
        const p = pts[rng.int(1, 4)];
        branch(p[0], p[1], a + (rng.next() < 0.5 ? 1 : -1) * rng.range(0.4, 0.9), len * rng.range(0.35, 0.6), w * 0.6, depth + 1);
      }
    }
    if (depth >= 1 && rng.next() < 0.6) {
      const p = pts[rng.int(1, 5)];
      for (let k = 0; k < 14; k++) {
        const la = Math.PI / 2 + rng.gauss() * 0.5;
        const ll = P(rng.range(8, 26), S);
        sc.segment(p[0], p[1], p[0] + Math.cos(la) * ll, p[1] + Math.sin(la) * ll, P(1.8, S), P(1, S), mul3(lichen, rng.range(0.85, 1.1)), 0.7);
      }
    }
  };
  branch(S * 0.5, S * 0.99, -Math.PI / 2, S * 0.62, P(8, S), 0);
};

const lupine: Painter = (sc, rng) => {
  const S = sc.w;
  // folhas palmadas na base
  for (let k = 0; k < 4; k++) {
    const cx = S * (0.5 + rng.gauss() * 0.12);
    const cy = S * rng.range(0.72, 0.85);
    sc.segment(S * 0.5, S * 0.99, cx, cy, P(3, S), P(2, S), hex('#4f6631'), 0.4);
    for (let l = 0; l < 8; l++) {
      const a = (l / 8) * Math.PI * 2 + rng.next() * 0.2;
      leaf(sc, cx, cy, a, P(22, S), P(5, S), mul3(hex('#4c6b36'), rng.range(0.85, 1.12)), 0.3);
    }
  }
  for (let s = 0; s < 3; s++) {
    const x0 = S * (0.5 + (s - 1) * 0.16);
    const pts = curvePts(x0, S * 0.995, -Math.PI / 2 + rng.gauss() * 0.08, S * rng.range(0.7, 0.92), rng.gauss() * 0.1, 10);
    sc.polyline(pts, P(4, S), P(2, S), () => hex('#4f6631'), () => 0.5);
    for (let k = 5; k <= 10; k++) {
      const p = pts[k];
      const prog = (k - 5) / 5;
      for (const side of [1, -1, 0]) {
        const fx = p[0] + side * P(lerp(13, 5, prog), S);
        const c = prog > 0.8 ? hex('#5b4f8f') : mix3(hex('#5d5bb3'), hex('#8f86d0'), rng.next());
        sc.ellipse(fx, p[1], P(lerp(8, 5, prog), S), P(lerp(6, 4, prog), S), 0.3 * side, (lx) => mul3(c, 0.85 + 0.25 * lx), () => 0.9, 1, 0, 'over');
      }
    }
  }
};

const bunchberry: Painter = (sc, rng) => {
  const S = sc.w;
  for (let p = 0; p < 4; p++) {
    const cx = S * (0.5 + (p % 2 ? 0.2 : -0.2) + rng.gauss() * 0.04);
    const cy = S * (0.5 + (p < 2 ? 0.2 : -0.2) + rng.gauss() * 0.04);
    for (let l = 0; l < 6; l++) {
      const a = (l / 6) * Math.PI * 2 + rng.next() * 0.3;
      leaf(sc, cx, cy, a, P(36, S), P(19, S), mul3(hex('#3f6a2a'), rng.range(0.85, 1.12)), 0.35);
    }
    if (rng.next() < 0.7)
      for (let b = 0; b < 4; b++) {
        const a = (b / 4) * Math.PI * 2 + 0.4;
        leaf(sc, cx, cy, a, P(13, S), P(9, S), hex('#ebe8db'), 0.3);
      }
    sc.ellipse(cx, cy, P(4, S), P(4, S), 0, hex('#6c7a3a'), () => 1);
  }
};

export const FOLIAGE_CELLS: { name: string; painter: Painter }[] = [
  { name: 'spruceWhite', painter: spruceFrond({ maxTwig: 0.44, density: 1, dark: hex('#2f4733'), light: hex('#5c7d57'), tip: hex('#8aa463'), twigBend: 0.35, stem: hex('#5b4630') }) },
  { name: 'spruceBlack', painter: spruceFrond({ maxTwig: 0.3, density: 1.25, dark: hex('#27392b'), light: hex('#4a6449'), tip: hex('#6d8650'), twigBend: 0.6, stem: hex('#4a3a2a') }) },
  { name: 'birch', painter: leafCluster({ leafLen: [17, 24], leafW: 0.62, cols: [hex('#526b37'), hex('#5e773d'), hex('#6b8445'), hex('#4b6233')], point: 0.42, twig: hex('#4a3b30'), n: 150, spread: 1.0 }) },
  { name: 'aspen', painter: leafCluster({ leafLen: [15, 20], leafW: 0.88, cols: [hex('#5d7d3a'), hex('#6a8a42'), hex('#78944a'), hex('#57743a')], point: 0.2, twig: hex('#6a6450'), n: 170, spread: 1.1 }) },
  { name: 'grassTall', painter: grassTuft({ n: 75, len: [0.4, 0.97], cols: [hex('#4c6b2a'), hex('#587a30'), hex('#637f35'), hex('#4b6630')], dry: [hex('#99905a'), hex('#a39a64')], dryP: 0.12, width: 9, seedStalks: 0, spread: 0.28 }) },
  { name: 'grassSeed', painter: grassTuft({ n: 90, len: [0.25, 0.65], cols: [hex('#506f2d'), hex('#5d7c33'), hex('#6a873a')], dry: [hex('#9c9460'), hex('#8c8455')], dryP: 0.2, width: 8, seedStalks: 7, spread: 0.35 }) },
  { name: 'fireweed', painter: fireweed },
  { name: 'wildflowers', painter: wildflowers },
  { name: 'fern', painter: fern },
  { name: 'shrub', painter: leafCluster({ leafLen: [12, 17], leafW: 0.42, cols: [hex('#4c6a2e'), hex('#5a7834'), hex('#3f5c2a'), hex('#66813b')], point: 0.5, twig: hex('#5b3a2c'), n: 240, spread: 1.35 }) },
  { name: 'reeds', painter: reeds },
  { name: 'deadTwig', painter: deadTwig },
  { name: 'lupine', painter: lupine },
  { name: 'bunchberry', painter: bunchberry },
  { name: 'spruceYoung', painter: spruceFrond({ maxTwig: 0.38, density: 0.85, dark: hex('#34503a'), light: hex('#62875c'), tip: hex('#8fae66'), twigBend: 0.3, stem: hex('#6a5038') }) },
  { name: 'birchB', painter: leafCluster({ leafLen: [16, 23], leafW: 0.6, cols: [hex('#5a733a'), hex('#677f40'), hex('#768a46'), hex('#86904c')], point: 0.42, twig: hex('#4a3b30'), n: 140, spread: 1.0 }) },
];
