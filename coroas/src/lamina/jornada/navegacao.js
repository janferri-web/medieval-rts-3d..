// Navegação na região: grade de 0,5 m (a mesma do bloqueio do terreno) com troncos, pedras e paredes
// carimbados (inflados pelo raio de quem anda), A* em 8 direções sem cortar quina e o caminho
// "puxado" por linha de visada (fica com poucos pontos). Usada pelos inimigos que perseguem atrás
// de árvores e casas, por quem volta para casa e pelo robô de testes.
//
// Nota: a etapa com Recast Navigation (recast-navigation-js) fica para quando houver malhas de
// navegação de vários andares (interiores); no mapa de superfície única esta grade basta e roda
// igual no Node e no navegador.

export function criarNavegacao(T, { raio = 0.42 } = {}) {
  const { B, bx, bz, cell } = T.bloqueioGrade;
  const { x0, z0 } = T;
  const N = new Uint8Array(B.length);
  for (let i = 0; i < B.length; i++) N[i] = B[i] ? 1 : 0;
  const marca = (xa, za, xb, zb, dentro) => {
    const ia = Math.max(0, Math.floor((xa - x0) / cell)), ib = Math.min(bx - 1, Math.floor((xb - x0) / cell));
    const ja = Math.max(0, Math.floor((za - z0) / cell)), jb = Math.min(bz - 1, Math.floor((zb - z0) / cell));
    for (let j = ja; j <= jb; j++)
      for (let i = ia; i <= ib; i++) if (dentro(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell)) N[j * bx + i] = 1;
  };
  const carimbar = () => {
    for (const o of T.obstaculos) {
      if (o.h !== undefined && o.h < 0.6) continue;
      const r = o.r + raio;
      marca(o.x - r, o.z - r, o.x + r, o.z + r, (x, z) => (x - o.x) ** 2 + (z - o.z) ** 2 < r * r);
    }
    for (const s of T.paredes) {
      const r = s.r + raio;
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, l2 = dx * dx + dz * dz || 1e-6;
      marca(Math.min(s.x1, s.x2) - r, Math.min(s.z1, s.z2) - r, Math.max(s.x1, s.x2) + r, Math.max(s.z1, s.z2) + r, (x, z) => {
        const u = Math.max(0, Math.min(1, ((x - s.x1) * dx + (z - s.z1) * dz) / l2));
        return (x - s.x1 - dx * u) ** 2 + (z - s.z1 - dz * u) ** 2 < r * r;
      });
    }
  };
  carimbar();

  const idx = (x, z) => {
    const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell);
    return i < 0 || j < 0 || i >= bx || j >= bz ? -1 : j * bx + i;
  };
  const livreI = (k) => k >= 0 && N[k] === 0;
  /** a célula livre mais perto de (x, z) (até ~4 m) */
  function soltar(x, z) {
    let k = idx(x, z);
    if (livreI(k)) return k;
    const i0 = Math.floor((x - x0) / cell), j0 = Math.floor((z - z0) / cell);
    for (let r = 1; r < 9; r++)
      for (let a = -r; a <= r; a++)
        for (const [i, j] of [[i0 + a, j0 - r], [i0 + a, j0 + r], [i0 - r, j0 + a], [i0 + r, j0 + a]]) {
          if (i < 0 || j < 0 || i >= bx || j >= bz) continue;
          k = j * bx + i;
          if (N[k] === 0) return k;
        }
    return -1;
  }
  /** linha reta livre entre dois pontos (amostrada a cada meia célula) */
  function linha(ax, az, bx_, bz_) {
    const d = Math.hypot(bx_ - ax, bz_ - az), n = Math.ceil(d / (cell * 0.5));
    for (let s = 1; s <= n; s++) {
      const u = s / n;
      if (!livreI(idx(ax + (bx_ - ax) * u, az + (bz_ - az) * u))) return false;
    }
    return true;
  }

  // A* (estruturas reaproveitadas entre buscas)
  const G = new Float64Array(N.length);
  const P = new Int32Array(N.length);
  const V = new Uint32Array(N.length); // carimbo da busca
  let busca = 0;
  let heap = new Int32Array(1 << 16), hf = new Float32Array(1 << 16), hn = 0;
  const push = (k, f) => {
    if (hn >= heap.length) {
      const h2 = new Int32Array(heap.length * 2), f2 = new Float32Array(heap.length * 2);
      h2.set(heap);
      f2.set(hf);
      heap = h2;
      hf = f2;
    }
    let i = hn++;
    while (i > 0) {
      const pa = (i - 1) >> 1;
      if (hf[pa] <= f) break;
      heap[i] = heap[pa];
      hf[i] = hf[pa];
      i = pa;
    }
    heap[i] = k;
    hf[i] = f;
  };
  const pop = () => {
    const top = heap[0];
    const k = heap[--hn], f = hf[hn];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= hn) break;
      if (c + 1 < hn && hf[c + 1] < hf[c]) c++;
      if (hf[c] >= f) break;
      heap[i] = heap[c];
      hf[i] = hf[c];
      i = c;
    }
    heap[i] = k;
    hf[i] = f;
    return top;
  };
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

  /** Caminho de (ax, az) a (bx, bz): lista de pontos [x, z] (sem o de partida), ou null. */
  function caminho(ax, az, tx, tz, maxNos = 900000) {
    const s = soltar(ax, az), g = soltar(tx, tz);
    if (s < 0 || g < 0) return null;
    if (linha(ax, az, tx, tz)) return [[tx, tz]];
    busca++;
    if (busca >= 0xffffffff) {
      V.fill(0);
      busca = 1;
    }
    hn = 0;
    const gi = g % bx, gj = (g / bx) | 0;
    const h = (k) => {
      const di = Math.abs((k % bx) - gi), dj = Math.abs(((k / bx) | 0) - gj);
      return (di + dj + (1.4142 - 2) * Math.min(di, dj)) * 1.15;
    };
    G[s] = 0;
    P[s] = -1;
    V[s] = busca;
    push(s, h(s));
    let nos = 0, achou = false;
    while (hn) {
      const k = pop();
      if (k === g) {
        achou = true;
        break;
      }
      if (++nos > maxNos) break;
      const i = k % bx, j = (k / bx) | 0, gk = G[k];
      for (const [di, dj, c] of DIRS) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= bx || nj >= bz) continue;
        const nk = nj * bx + ni;
        if (N[nk]) continue;
        // sem cortar quina
        if (di && dj && (N[j * bx + ni] || N[nj * bx + i])) continue;
        const ng = gk + c;
        if (V[nk] === busca && G[nk] <= ng + 1e-6) continue;
        V[nk] = busca;
        G[nk] = ng;
        P[nk] = k;
        push(nk, ng + h(nk));
      }
    }
    if (!achou) return null;
    const cel = [];
    for (let k = g; k !== -1; k = P[k]) cel.push(k);
    cel.reverse();
    const pt = (k) => [x0 + ((k % bx) + 0.5) * cell, z0 + (((k / bx) | 0) + 0.5) * cell];
    // puxa o fio: do ponto atual, o mais longe que se enxerga
    const out = [];
    let cx = ax, cz = az, i = 0;
    while (i < cel.length - 1) {
      let j = Math.min(cel.length - 1, i + 160);
      while (j > i + 1) {
        const [x, z] = pt(cel[j]);
        if (linha(cx, cz, x, z)) break;
        j--;
      }
      const [x, z] = pt(cel[j]);
      out.push([x, z]);
      cx = x;
      cz = z;
      i = j;
    }
    out.push([tx, tz]);
    return out;
  }

  return { N, bx, bz, cell, caminho, linha, livre: (x, z) => livreI(idx(x, z)), recarimbar: () => (N.set(B.map((v) => (v ? 1 : 0))), carimbar()) };
}
