// Serializa uma região da jornada para o jogo em Godot (lamina-godot/).
//
// Tudo o que a simulação precisa sai daqui, numa forma sem funções:
//  - relevo: grade de 1 m (Float32 LE), na ordem H[j * nx + i] = altura em (x0 + i, z0 + j);
//  - bloqueio: grade de 0,5 m (Uint8), B[j * bx + i] (0 anda, 1 declive/fora, 2 água funda);
//  - superfícies construídas (escadas e pisos) pelos parâmetros, para recalcular `alturaEm`;
//  - obstáculos (círculos) e paredes (segmentos com raio);
//  - layout: locais, encontros, itens, santuários, início, construções, rio, trilhas etc.
// O formato está descrito em lamina-godot/docs/FORMATO-DADOS.md.

const SUP_ESCADA = ['ax', 'az', 'bx', 'bz', 'y0', 'y1', 'hw', 'patamar', 'patamarFim', 'n', 'run', 'rise', 'len', 'ux', 'uz', 'caixa'];
const SUP_PISO = ['x', 'z', 'w', 'd', 'rot', 'h', 'arco', 'eixo', 'caixa'];

const pick = (o, ks) => Object.fromEntries(ks.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

/** objeto simples (sem funções, Sets, Maps nem arrays tipados), arredondando números */
function limpo(v, casas = 4) {
  if (v === null || v === undefined) return v ?? null;
  if (typeof v === 'number') return Number.isFinite(v) ? +v.toFixed(casas) : null;
  if (typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'function') return undefined;
  if (ArrayBuffer.isView(v) || v instanceof Map || v instanceof Set) return undefined;
  if (Array.isArray(v)) return v.map((x) => limpo(x, casas)).filter((x) => x !== undefined);
  const o = {};
  for (const [k, x] of Object.entries(v)) {
    const y = limpo(x, casas);
    if (y !== undefined) o[k] = y;
  }
  return o;
}

/**
 * Devolve { json, altura: Float32Array, bloqueio: Uint8Array }.
 * `extra` entra no json como está (ex.: posições da vegetação exportadas pelo navegador).
 */
export function serializarRegiao(R, extra = {}) {
  const T = R.terreno;
  const G = T.bloqueioGrade;
  const superficies = T.superficies.map((s) => (s.tipo === 'escada' ? { tipo: 'escada', ...pick(s, SUP_ESCADA) } : { tipo: 'piso', ...pick(s, SUP_PISO) }));
  const obstaculos = T.obstaculos.map((o) => limpo(o));
  const paredes = T.paredes.map((p) => limpo(p));
  const json = {
    formato: 1,
    nome: R.nome,
    terreno: {
      x0: T.x0, z0: T.z0, x1: T.x1, z1: T.z1, nx: T.nx, nz: T.nz,
      altura: 'altura.f32',
      bloqueio: { arquivo: 'bloqueio.u8', bx: G.bx, bz: G.bz, cell: G.cell },
      superficies: limpo(superficies, 10),
      obstaculos,
      paredes,
    },
    locais: limpo(R.locais),
    encontros: limpo(R.encontros),
    itens: limpo(R.itens),
    santuarios: limpo(R.santuarios),
    inicio: limpo(R.inicio),
    construcoes: limpo(R.construcoes),
    rio: limpo(R.rio),
    riachoAlto: limpo(R.riachoAlto),
    cachoeira: limpo(R.cachoeira),
    pedrasRio: limpo(R.pedrasRio),
    trilhas: limpo(R.trilhas),
    escadaria: limpo(R.escadaria),
    ...extra,
  };
  return { json, altura: T.H, bloqueio: G.B };
}
