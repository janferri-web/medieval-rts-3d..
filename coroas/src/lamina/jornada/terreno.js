// Terreno das regiões da jornada (sem renderização; roda também nos testes em Node).
//
// O relevo é uma função analítica (ruído FastNoise Lite + platôs, trilhas, rios e penhascos
// desenhados) assada numa grade de 1 m; a altura em qualquer ponto é a interpolação da grade, a não
// ser que uma superfície construída (escada, ponte, piso de construção) cubra o ponto. Por cima disso:
//  - `bloqueado`: grade de 0,5 m marcando onde não se anda (declive forte, água funda, fora do mapa);
//  - índice espacial dos obstáculos (troncos, pedras, paredes) para a colisão.
//
// A simulação do combate usa `y` relativo ao chão local (o Lâmina nasceu numa arena plana): o terreno
// só desloca o desenho e marca onde dá para andar. Assim, tudo o que já existia continua valendo.
import FastNoiseLite from 'fastnoise-lite';

export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a, b, k) => a + (b - a) * k;

/** distância de um ponto a um segmento; t = posição ao longo (0..1) */
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-9;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + dx * t - px, qz = az + dz * t - pz;
  return { d: Math.sqrt(qx * qx + qz * qz), t };
}

/**
 * Ponto mais próximo numa polilinha de nós { x, z, ... }. Devolve a distância, o segmento, o t local
 * e o comprimento acumulado até o ponto (s, em metros).
 */
export function maisProximo(nos, px, pz, maxD = Infinity) {
  let best = null;
  let acc = 0;
  for (let i = 0; i < nos.length - 1; i++) {
    const a = nos[i], b = nos[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    // corte rápido pela caixa do segmento
    if (px < Math.min(a.x, b.x) - maxD || px > Math.max(a.x, b.x) + maxD || pz < Math.min(a.z, b.z) - maxD || pz > Math.max(a.z, b.z) + maxD) {
      acc += len;
      continue;
    }
    const r = segDist(px, pz, a.x, a.z, b.x, b.z);
    if (!best || r.d < best.d) best = { d: r.d, i, t: r.t, s: acc + r.t * len, a, b };
    acc += len;
  }
  return best;
}

/** valor de um campo `k` interpolado ao longo da polilinha no ponto encontrado */
export const aoLongo = (hit, k, def = 0) => lerp(hit.a[k] ?? def, hit.b[k] ?? def, hit.t);

export function ruido(seed, { freq = 0.01, oitavas = 4, tipo = 'OpenSimplex2', fractal = 'FBm', ganho = 0.5, lac = 2.0 } = {}) {
  const n = new FastNoiseLite(seed);
  n.SetNoiseType(FastNoiseLite.NoiseType[tipo]);
  n.SetFrequency(freq);
  if (fractal) {
    n.SetFractalType(FastNoiseLite.FractalType[fractal]);
    n.SetFractalOctaves(oitavas);
    n.SetFractalGain(ganho);
    n.SetFractalLacunarity(lac);
  }
  return (x, z) => n.GetNoise(x, z);
}

/**
 * Assa o relevo. `def` = { x0, z0, x1, z1, relevo(x, z), superficies, agua(x, z) -> { y, fundo } | null,
 * dentro(x, z) -> bool, declive (diferença máx. de altura por 0,5 m para andar), aguaFunda (m) }.
 */
export function criarTerreno(def) {
  const { x0, z0, x1, z1 } = def;
  const nx = Math.ceil(x1 - x0) + 1, nz = Math.ceil(z1 - z0) + 1;
  const H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) H[j * nx + i] = def.relevo(x0 + i, z0 + j);

  const chao = (x, z) => {
    let fx = x - x0, fz = z - z0;
    fx = fx < 0 ? 0 : fx > nx - 1.001 ? nx - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > nz - 1.001 ? nz - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    const k = j * nx + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + nx] * (1 - u) + H[k + nx + 1] * u) * v;
  };

  // superfícies construídas, indexadas numa grade de 16 m
  const SC = 16;
  const sGrid = new Map();
  const T = {
    x0, z0, x1, z1, nx, nz, H, chao,
    superficies: [],
    /** altura onde se pisa: superfície construída, se houver, senão o chão */
    alturaEm(x, z) {
      const lst = sGrid.get(((Math.floor((x - x0) / SC)) << 16) | Math.floor((z - z0) / SC));
      if (lst) {
        let best = null;
        for (const s of lst) {
          const h = s.alturaEm(x, z);
          if (h !== null && h !== undefined && (best === null || h > best)) best = h;
        }
        if (best !== null) return best;
      }
      return chao(x, z);
    },
    /** acrescenta uma superfície { caixa: [xa, za, xb, zb], alturaEm(x, z) -> número | null } */
    addSuperficie(s) {
      T.superficies.push(s);
      const [xa, za, xb, zb] = s.caixa;
      for (let gx = Math.floor((xa - x0) / SC); gx <= Math.floor((xb - x0) / SC); gx++)
        for (let gz = Math.floor((za - z0) / SC); gz <= Math.floor((zb - z0) / SC); gz++) {
          const k = (gx << 16) | gz;
          if (!sGrid.has(k)) sGrid.set(k, []);
          sGrid.get(k).push(s);
        }
    },
  };

  // ---------------------------------------------------------------- onde não se anda (0,5 m)
  const BC = 0.5;
  const bx = Math.ceil((x1 - x0) / BC), bz = Math.ceil((z1 - z0) / BC);
  const B = new Uint8Array(bx * bz);
  T.bloqueioGrade = { B, bx, bz, cell: BC };
  T.calcularBloqueio = () => {
    const lim = def.declive ?? 0.42;
    const funda = def.aguaFunda ?? 0.85;
    const A = new Float32Array((bx + 1) * (bz + 1));
    for (let j = 0; j <= bz; j++) for (let i = 0; i <= bx; i++) A[j * (bx + 1) + i] = T.alturaEm(x0 + i * BC, z0 + j * BC);
    for (let j = 0; j < bz; j++)
      for (let i = 0; i < bx; i++) {
        const a = A[j * (bx + 1) + i], b = A[j * (bx + 1) + i + 1], c = A[(j + 1) * (bx + 1) + i], d = A[(j + 1) * (bx + 1) + i + 1];
        const dh = Math.max(Math.abs(a - b), Math.abs(a - c), Math.abs(b - d), Math.abs(c - d), Math.abs(a - d) / 1.414, Math.abs(b - c) / 1.414);
        let v = dh > lim ? 1 : 0;
        const cx = x0 + (i + 0.5) * BC, cz = z0 + (j + 0.5) * BC;
        if (!v && def.dentro && !def.dentro(cx, cz)) v = 1;
        if (!v && def.agua) {
          const w = def.agua(cx, cz);
          // água funda: só passa onde há uma superfície por cima (a ponte)
          if (w) {
            const prof = w.y - T.alturaEm(cx, cz);
            if (prof > funda && prof < (w.fundo ?? 3) + 1.5) v = 2;
          }
        }
        B[j * bx + i] = v;
      }
  };
  T.bloqueado = (x, z) => {
    const i = Math.floor((x - x0) / BC), j = Math.floor((z - z0) / BC);
    if (i < 0 || j < 0 || i >= bx || j >= bz) return true;
    return B[j * bx + i] !== 0;
  };

  // ---------------------------------------------------------------- índice dos obstáculos (8 m)
  const OC = 8;
  const oGrid = new Map();
  T.obstaculos = [];
  T.paredes = [];
  T.indexar = () => {
    oGrid.clear();
    const put = (o, xa, za, xb, zb) => {
      for (let gx = Math.floor((xa - x0) / OC); gx <= Math.floor((xb - x0) / OC); gx++)
        for (let gz = Math.floor((za - z0) / OC); gz <= Math.floor((zb - z0) / OC); gz++) {
          const k = (gx << 16) | gz;
          let c = oGrid.get(k);
          if (!c) oGrid.set(k, (c = { o: [], s: [] }));
          o.x1 !== undefined ? c.s.push(o) : c.o.push(o);
        }
    };
    for (const o of T.obstaculos) put(o, o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r);
    for (const s of T.paredes) put(s, Math.min(s.x1, s.x2) - s.r, Math.min(s.z1, s.z2) - s.r, Math.max(s.x1, s.x2) + s.r, Math.max(s.z1, s.z2) + s.r);
  };
  const vazio = { o: [], s: [] };
  /** obstáculos e paredes perto de (x, z) — a célula e as vizinhas */
  T.perto = (x, z, out = { o: [], s: [] }) => {
    out.o.length = 0;
    out.s.length = 0;
    const gx = Math.floor((x - x0) / OC), gz = Math.floor((z - z0) / OC);
    const seen = out.seen ?? (out.seen = new Set());
    seen.clear();
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const c = oGrid.get(((gx + a) << 16) | (gz + b)) ?? vazio;
        for (const o of c.o) if (!seen.has(o)) (seen.add(o), out.o.push(o));
        for (const s of c.s) if (!seen.has(s)) (seen.add(s), out.s.push(s));
      }
    return out;
  };
  return T;
}

/** Superfície de escada reta: degraus de `degrau` m ao longo de a→b, de y0 a y1, meia-largura hw. */
export function superficieEscada({ ax, az, bx, bz, y0, y1, hw = 1.6, patamar = 0, patamarFim = 0 }) {
  const len = Math.hypot(bx - ax, bz - az);
  const ux = (bx - ax) / len, uz = (bz - az) / len;
  const corrida = len - patamar - patamarFim;
  const n = Math.max(1, Math.round((y1 - y0) / 0.18));
  const run = corrida / n, rise = (y1 - y0) / n;
  return {
    tipo: 'escada', ax, az, bx, bz, y0, y1, hw, patamar, patamarFim, n, run, rise, len, ux, uz,
    caixa: [Math.min(ax, bx) - hw - 1, Math.min(az, bz) - hw - 1, Math.max(ax, bx) + hw + 1, Math.max(az, bz) + hw + 1],
    alturaEm(x, z) {
      const rx = x - ax, rz = z - az;
      const s = rx * ux + rz * uz, l = -rx * uz + rz * ux;
      if (s < 0 || s > len || Math.abs(l) > hw) return null;
      if (s < patamar) return y0;
      if (s > len - patamarFim) return y1;
      const k = Math.min(n, Math.floor((s - patamar) / run) + 1);
      return y0 + k * rise;
    },
  };
}

/** Piso retangular girado (assoalho de construção, deque da ponte com arco). */
export function superficieRet({ x, z, w, d, rot = 0, h, arco = 0, eixo = 'z' }) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const R = Math.hypot(w, d) / 2 + 1;
  return {
    tipo: 'piso', x, z, w, d, rot, h, arco, eixo,
    caixa: [x - R, z - R, x + R, z + R],
    alturaEm(px, pz) {
      const dx = px - x, dz = pz - z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) > w / 2 || Math.abs(lz) > d / 2) return null;
      if (!arco) return h;
      const u = eixo === 'z' ? lz / (d / 2) : lx / (w / 2);
      return h + arco * (1 - u * u);
    },
  };
}
