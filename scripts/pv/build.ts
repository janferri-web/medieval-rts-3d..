/**
 * País do Vento — conversão offline dos GLB entregues (dot) para o formato do jogo.
 *
 *   npx tsx scripts/pv/build.ts
 *
 * Entrada: assets-src/pais_do_vento/{arquitetura,identidade,navios}/*.glb (malhas estáticas,
 * metros, +Y para cima, frente/proa em +Z).
 * Saída:  public/pv/kit.json + public/pv/<modelo>.bin + public/pv/tex_<kit>.jpg
 *
 * - Texturas: as bibliotecas de material (arquitetura: 13 mapas 512² idênticos em todos os
 *   arquivos; naval: mapas próprios) viram um texture array por kit (faixa vertical em JPEG):
 *   cada modelo inteiro (todas as primitivas) é UMA geometria com a camada da textura, a cor
 *   base, rugosidade e metalicidade por vértice → uma chamada de desenho por modelo/LOD.
 * - LODs: LOD0 original; LOD1/LOD2 simplificados com meshoptimizer (costuras de UV
 *   preservadas), mesmos vértices (só índices novos). Casa-torre e portão usam o LOD1
 *   entregue como LOD1.
 * - Peças móveis (folhas do portão, vela, leme) ficam em partes separadas com o pivô.
 * - Tecidos (bandeiras, estandartes, velas) levam peso de balanço por vértice (alfa da cor);
 *   remos da galé levam o índice do remo (aMat.w) e o pivô no kit (animados no sombreador).
 * - Encaixes (nós sem malha: SOCKET_*, socket_*, dobradiças) com posição e rotação.
 */
import { NodeIO, Node, Primitive, Document } from '@gltf-transform/core';
import { Matrix4 } from 'three';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { createHash } from 'crypto';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
// `npx tsx scripts/pv/build.ts rp` converte o lote da campanha A Coroa da Serra (kit 'rp');
// `… cc` o da campanha A Coroa Cativa (kit 'cc': frota do falcão, cela, abrigo, paliçada, tenda…)
const CC = process.argv[2] === 'cc';
const RP = process.argv[2] === 'rp' || CC;
const SRC = join(ROOT, CC ? 'assets-src/coroa_cativa' : RP ? 'assets-src/coroa_da_serra' : 'assets-src/pais_do_vento');
const OUT = join(ROOT, CC ? 'public/cc' : RP ? 'public/rp' : 'public/pv');
type Kit = 'arch' | 'naval' | 'rp' | 'cc';
const KIT_RES: Record<Kit, number> = { arch: 512, naval: 256, rp: 256, cc: 512 };

interface ModelDef {
  id: string;
  file: string;
  kit: Kit;
  scene?: string;
  /** nós que viram partes móveis (pivô = o próprio nó) */
  parts?: string[];
  /** GLB entregue para o LOD1 */
  lod1File?: string;
  /** fração de triângulos dos LODs gerados (0 = sem LOD) */
  lods?: [number, number];
}
const A = 'arquitetura/', N = 'navios/', I = 'identidade/';
const MODELS: ModelDef[] = [
  { id: 'abrigo', file: A + 'pv_abrigo_acampamento.glb', kit: 'arch', lods: [0.45, 0.15] },
  { id: 'casa_menor', file: A + 'pv_casa_menor.glb', kit: 'arch', lods: [0.3, 0.08] },
  { id: 'casa_torre', file: A + 'pv_casa_torre_a.glb', kit: 'arch', lod1File: A + 'pv_casa_torre_a_lod1.glb', lods: [0.4, 0.06] },
  { id: 'estabulo', file: A + 'pv_estabulo.glb', kit: 'arch', lods: [0.3, 0.08] },
  { id: 'muralha_canto', file: A + 'pv_muralha_canto.glb', kit: 'arch', lods: [0.35, 0.1] },
  { id: 'muralha_escada', file: A + 'pv_muralha_escada.glb', kit: 'arch', lods: [0.35, 0.1] },
  { id: 'muralha_reta', file: A + 'pv_muralha_reta.glb', kit: 'arch', lods: [0.35, 0.12] },
  { id: 'oficina', file: A + 'pv_oficina_base.glb', kit: 'arch', scene: 'Base', lods: [0.3, 0.08] },
  { id: 'ferreiro', file: A + 'pv_oficina_base.glb', kit: 'arch', scene: 'Ferreiro', lods: [0.3, 0.08] },
  { id: 'deposito', file: A + 'pv_oficina_base.glb', kit: 'arch', scene: 'Deposito', lods: [0.3, 0.08] },
  { id: 'oficina_util', file: A + 'pv_oficina_base.glb', kit: 'arch', scene: 'Oficina', lods: [0.3, 0.08] },
  { id: 'palacio', file: A + 'pv_palacio_central.glb', kit: 'arch', lods: [0.3, 0.07] },
  { id: 'portao', file: A + 'pv_portao_principal.glb', kit: 'arch', parts: ['dobradica_porta_esq', 'dobradica_porta_dir'], lod1File: A + 'pv_portao_principal_lod1.glb', lods: [0.4, 0.07] },
  { id: 'torre', file: A + 'pv_torre_vigilancia.glb', kit: 'arch', lods: [0.3, 0.08] },
  { id: 'estandarte', file: I + 'pv_estandarte.glb', kit: 'arch', lods: [0.5, 0.2] },
  { id: 'cais', file: A + 'pv_cais.glb', kit: 'naval', lods: [0.35, 0.1] },
  { id: 'rampa', file: A + 'pv_rampa.glb', kit: 'naval', lods: [0.4, 0.12] },
  { id: 'mercante', file: N + 'pv_navio_mercante.glb', kit: 'naval', parts: ['Vela_principal', 'Leme_lateral'], lods: [0.35, 0.1] },
  { id: 'gale', file: N + 'pv_gale_patrulha.glb', kit: 'naval', parts: ['Vela_principal', 'Leme_bombordo', 'Leme_estibordo'], lods: [0.35, 0.1] },
];

const F = '01 Frota do jogador/', B = '02 Bases e construções/', R = '03 Branor e o refúgio/', L = '04 Carroças e cargas/', S = '05 Recursos/';
const BOAT = ['SAIL_01_PIVOT', 'SAIL_02_PIVOT', 'RUDDER_PIVOT', 'FLAG_PIVOT', 'GANGWAY_PORT_PIVOT', 'GANGWAY_STARBOARD_PIVOT', 'OAR_01_PIVOT', 'OAR_02_PIVOT'];
const RP_MODELS: ModelDef[] = [
  { id: 'barco_batedor', file: F + 'rp_barco_batedor.glb', kit: 'rp', parts: BOAT, lods: [0.4, 0.12] },
  { id: 'barco_colonos', file: F + 'rp_barco_colonos.glb', kit: 'rp', parts: BOAT, lods: [0.4, 0.12] },
  { id: 'barco_arqueiros', file: F + 'rp_barco_arqueiros.glb', kit: 'rp', parts: BOAT, lods: [0.4, 0.12] },
  { id: 'barco_carga', file: F + 'rp_barco_carga.glb', kit: 'rp', parts: BOAT, lods: [0.4, 0.12] },
  { id: 'armazem', file: B + 'rp_armazem.glb', kit: 'rp', lods: [0.3, 0.08] },
  { id: 'quartel', file: B + 'rp_quartel.glb', kit: 'rp', lods: [0.3, 0.08] },
  { id: 'estabulo', file: B + 'rp_estabulo.glb', kit: 'rp', lods: [0.3, 0.08] },
  { id: 'base_militar', file: B + 'rp_base_militar.glb', kit: 'rp', lods: [0.3, 0.08] },
  { id: 'forte', file: B + 'rp_forte.glb', kit: 'rp', lods: [0.3, 0.08] },
  { id: 'oficina_cerco', file: B + 'rp_oficina_cerco.glb', kit: 'rp', lods: [0.3, 0.08] },
  { id: 'plantacao', file: B + 'rp_plantacao.glb', kit: 'rp', lods: [0.4, 0.12] },
  { id: 'acampamento_branor', file: R + 'rp_acampamento_branor.glb', kit: 'rp', lods: [0.35, 0.1] },
  { id: 'horta_refugio', file: R + 'rp_horta_refugio.glb', kit: 'rp', lods: [0.5, 0.2] },
  { id: 'carroca', file: L + 'rp_carroca_carga.glb', kit: 'rp', parts: ['PIVOT_WHEEL_FRONT_L', 'PIVOT_WHEEL_FRONT_R', 'PIVOT_WHEEL_REAR_L', 'PIVOT_WHEEL_REAR_R'], lods: [0.35, 0.1] },
  { id: 'carga_caixotes', file: L + 'rp_carga_caixotes.glb', kit: 'rp', lods: [0.4, 0.12] },
  { id: 'carga_sacos', file: L + 'rp_carga_sacos.glb', kit: 'rp', lods: [0.4, 0.12] },
  { id: 'carga_minerio', file: L + 'rp_carga_minerio.glb', kit: 'rp', lods: [0.4, 0.12] },
  { id: 'no_argila', file: S + 'rp_no_argila.glb', kit: 'rp', lods: [0.5, 0.2] },
  { id: 'no_ferro', file: S + 'rp_no_ferro.glb', kit: 'rp', lods: [0.5, 0.2] },
  { id: 'no_ouro', file: S + 'rp_no_ouro.glb', kit: 'rp', lods: [0.5, 0.2] },
  { id: 'no_enxofre', file: S + 'rp_no_enxofre.glb', kit: 'rp', lods: [0.5, 0.2] },
];

// A Coroa Cativa: navios do reino do falcão (rampas articuladas, três velas, leme, bandeira) e adereços
const CCSHIP = ['SAIL_01_PIVOT', 'SAIL_02_PIVOT', 'SAIL_03_PIVOT', 'RUDDER_PIVOT', 'FLAG_PIVOT', 'GANGWAY_PORT_PIVOT', 'GANGWAY_STARBOARD_PIVOT'];
const CC_MODELS: ModelDef[] = [
  { id: 'nau_capitania', file: 'cc_nau_capitania.glb', kit: 'cc', parts: CCSHIP, lods: [0.4, 0.12] },
  { id: 'navio_desembarque', file: 'cc_navio_desembarque.glb', kit: 'cc', parts: CCSHIP, lods: [0.4, 0.12] },
  { id: 'navio_escolta', file: 'cc_navio_escolta.glb', kit: 'cc', parts: CCSHIP, lods: [0.4, 0.12] },
  { id: 'cela', file: 'cc_cela_de_ravian.glb', kit: 'cc', parts: ['PORTA_PIVOT'], lods: [0.4, 0.12] },
  { id: 'abrigo', file: 'cc_abrigo_refugio.glb', kit: 'cc', lods: [0.4, 0.12] },
  { id: 'tenda', file: 'cc_tenda_comando.glb', kit: 'cc', lods: [0.4, 0.12] },
  { id: 'palicada', file: 'cc_palicada_reta.glb', kit: 'cc', lods: [0.5, 0.2] },
  { id: 'estandarte', file: 'cc_estandarte_falcao.glb', kit: 'cc', parts: ['PIVOT_BANDEIRA'], lods: [0.5, 0.2] },
  { id: 'provisoes', file: 'cc_provisoes.glb', kit: 'cc', lods: [0.5, 0.2] },
  { id: 'carta', file: 'cc_carta_de_bordo.glb', kit: 'cc', lods: [0.4, 0.15] },
  { id: 'pergaminho', file: 'cc_pergaminho_ultimato.glb', kit: 'cc', lods: [0.4, 0.15] },
  { id: 'escudo', file: 'cc_escudo_falcao.glb', kit: 'cc', lods: [0.4, 0.15] },
];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const layers: Record<Kit, { hash: string; name: string; img: Uint8Array }[]> = { arch: [], naval: [], rp: [], cc: [] };
function layerOf(kit: Kit, name: string, img: Uint8Array | null): number {
  if (!img) return 0; // camada 0 = branco (materiais só de cor)
  const hash = createHash('md5').update(img).digest('hex');
  const L = layers[kit];
  let k = L.findIndex((l) => l.hash === hash);
  if (k < 0) {
    L.push({ hash, name, img });
    k = L.length - 1;
  }
  return k + 1;
}

const CLOTH = /tecido|bandeira|vela|estandarte|flag|sail|pano/i;

interface Acc {
  pos: number[];
  nrm: number[];
  uv: number[];
  mat: number[];
  col: number[];
  idx: number[];
}
const newAcc = (): Acc => ({ pos: [], nrm: [], uv: [], mat: [], col: [], idx: [] });

function worldMatrix(n: Node): number[] {
  return n.getWorldMatrix() as unknown as number[];
}
function mul(a: number[], b: number[]): number[] {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function invert(m: number[]): number[] {
  return new Matrix4().fromArray(m).invert().toArray();
}
function xf(m: number[], x: number, y: number, z: number, w: number): [number, number, number] {
  return [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w];
}

/** coleta as malhas de uma cena em partes (static + pivôs pedidos) */
async function collect(doc: Document, def: ModelDef, sceneName?: string) {
  const root = doc.getRoot();
  const scene = sceneName ? root.listScenes().find((s) => s.getName() === sceneName)! : root.getDefaultScene() ?? root.listScenes()[0];
  if (!scene) throw new Error('cena não encontrada ' + def.id + ' ' + sceneName);
  const parts = new Map<string, { acc: Acc; pivot: number[] }>();
  parts.set('static', { acc: newAcc(), pivot: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] });
  const sockets: { name: string; p: number[]; q: number[] }[] = [];
  const oars: { name: string; p: number[] }[] = [];
  const nodes: Node[] = [];
  scene.traverse((n) => void nodes.push(n));
  const partOf = (n: Node): Node | null => {
    for (let c: Node | null = n; c; c = c.getParentNode()) if (def.parts?.includes(c.getName())) return c;
    return null;
  };
  const oarOf = (n: Node): Node | null => {
    for (let c: Node | null = n; c; c = c.getParentNode()) if (/^OAR_(PORT|STARBOARD)_\d+$/.test(c.getName())) return c;
    return null;
  };
  for (const n of nodes) {
    const wm = worldMatrix(n);
    if (!n.getMesh()) {
      const nm = n.getName();
      if (/^(socket|SOCKET|dobradica|OAR_|Acesso)/.test(nm) || (RP && /^(UNIT_|EMBARK_|DECK_ACCESS|NAV_|CARGO_|STEER_|LOOKOUT_|WORK_|PIVOT_|SAIL_|FLAG_|RUDDER_|GANGWAY_|TROPA_|CAVALO_|PROVISOES_|SNAP_|PORTA_)/.test(nm))) {
        const t = [wm[12], wm[13], wm[14]];
        // rotação do nó (só giro em Y é usado pelos encaixes)
        const q = n.getWorldRotation() as unknown as number[];
        if (nm.startsWith('OAR_') && !RP) oars.push({ name: nm, p: t });
        else sockets.push({ name: nm, p: t.map((v) => +v.toFixed(4)), q: [...q].map((v) => +v.toFixed(4)) });
      }
      continue;
    }
    const pn = partOf(n);
    const key = pn ? pn.getName() : 'static';
    if (!parts.has(key)) parts.set(key, { acc: newAcc(), pivot: worldMatrix(pn!) });
    const part = parts.get(key)!;
    const local = mul(invert(part.pivot), wm);
    const oar = oarOf(n);
    const oarIdx = oar ? (oar.getName().includes('PORT') ? 10 : 20) + (parseInt(oar.getName().slice(-2)) - 1) : 0;
    const cloth = CLOTH.test(n.getName()) || CLOTH.test(n.getParentNode()?.getName() ?? '');
    for (const prim of n.getMesh()!.listPrimitives()) await addPrim(part.acc, prim, local, def.kit, cloth, oarIdx);
  }
  return { parts, sockets, oars };
}

async function addPrim(acc: Acc, prim: Primitive, m: number[], kit: Kit, clothNode: boolean, oar: number) {
  const P = prim.getAttribute('POSITION')!, Nn = prim.getAttribute('NORMAL'), T = prim.getAttribute('TEXCOORD_0'), C = prim.getAttribute('COLOR_0');
  const mat = prim.getMaterial();
  const tex = mat?.getBaseColorTexture() ?? null;
  const layer = layerOf(kit, tex?.getName() ?? '', tex?.getImage() ?? null);
  const bc = mat?.getBaseColorFactor() ?? [1, 1, 1, 1];
  const rough = mat?.getRoughnessFactor() ?? 0.8, metal = mat?.getMetallicFactor() ?? 0;
  const cloth = clothNode || /bandeira|linho|lona|tecido/i.test(tex?.getName() ?? '') || /bandeira|tecido|linho|lona/i.test(mat?.getName() ?? '');
  // matriz das normais: inversa transposta (escala não uniforme)
  const inv = invert(m);
  const nm = (x: number, y: number, z: number) => {
    const v = [inv[0] * x + inv[1] * y + inv[2] * z, inv[4] * x + inv[5] * y + inv[6] * z, inv[8] * x + inv[9] * y + inv[10] * z];
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return v.map((c) => c / l);
  };
  const base = acc.pos.length / 3;
  const n = P.getCount();
  const e: number[] = [];
  let y0 = 1e9, y1 = -1e9;
  const pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    P.getElement(i, e);
    const p = xf(m, e[0], e[1], e[2], 1);
    pts.push(p);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
  }
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    acc.pos.push(p[0], p[1], p[2]);
    if (Nn) {
      Nn.getElement(i, e);
      const v = nm(e[0], e[1], e[2]);
      acc.nrm.push(Math.round(v[0] * 127), Math.round(v[1] * 127), Math.round(v[2] * 127), 0);
    } else acc.nrm.push(0, 127, 0, 0);
    if (T) {
      T.getElement(i, e);
      acc.uv.push(e[0], e[1]);
    } else acc.uv.push(0, 0);
    let r = bc[0], g = bc[1], b = bc[2];
    if (C) {
      C.getElement(i, e);
      r *= e[0];
      g *= e[1];
      b *= e[2];
    }
    // peso de balanço dos tecidos: zero na borda presa (topo), 1 na ponta livre
    const sway = cloth ? (y1 - p[1]) / Math.max(0.05, y1 - y0) : 0;
    acc.col.push(Math.round(Math.pow(r, 1 / 2.2) * 255), Math.round(Math.pow(g, 1 / 2.2) * 255), Math.round(Math.pow(b, 1 / 2.2) * 255), Math.round(sway * 255));
    acc.mat.push(layer, Math.round(rough * 255), Math.round(metal * 255), oar ? oar : cloth ? 1 : 0);
  }
  const ind = prim.getIndices();
  if (ind) {
    const a = ind.getArray()!;
    // determinante negativo inverte o sentido
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
    for (let i = 0; i < a.length; i += 3) {
      if (det < 0) acc.idx.push(base + a[i], base + a[i + 2], base + a[i + 1]);
      else acc.idx.push(base + a[i], base + a[i + 1], base + a[i + 2]);
    }
  } else for (let i = 0; i < n; i++) acc.idx.push(base + i);
}

/** buffer binário + descritores */
class Bin {
  chunks: Buffer[] = [];
  off = 0;
  add(a: ArrayBufferView): { o: number; n: number } {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    const o = this.off;
    this.chunks.push(b);
    this.off += b.length;
    const pad = (4 - (this.off % 4)) % 4;
    if (pad) {
      this.chunks.push(Buffer.alloc(pad));
      this.off += pad;
    }
    return { o, n: a.byteLength };
  }
}

function packAcc(bin: Bin, acc: Acc) {
  const vc = acc.pos.length / 3;
  return {
    vc,
    pos: bin.add(new Float32Array(acc.pos)),
    nrm: bin.add(new Int8Array(acc.nrm)),
    uv: bin.add(new Float32Array(acc.uv)),
    mat: bin.add(new Uint8Array(acc.mat)),
    col: bin.add(new Uint8Array(acc.col)),
  };
}
function packIdx(bin: Bin, idx: ArrayLike<number>, vc: number) {
  const a = vc < 65536 ? new Uint16Array(idx) : new Uint32Array(idx);
  return { ...bin.add(a), w: vc < 65536 ? 2 : 4, c: a.length };
}

async function main() {
  await MeshoptSimplifier.ready;
  mkdirSync(OUT, { recursive: true });
  const kitOut: Record<string, unknown> = {};
  const report: string[] = [];
  for (const def of CC ? CC_MODELS : RP ? RP_MODELS : MODELS) {
    const doc = await io.read(join(SRC, def.file));
    const { parts, sockets, oars } = await collect(doc, def, def.scene);
    const bin = new Bin();
    const outParts: unknown[] = [];
    let bbMin = [1e9, 1e9, 1e9], bbMax = [-1e9, -1e9, -1e9];
    for (const [name, { acc, pivot }] of parts) {
      if (!acc.idx.length) continue;
      for (let i = 0; i < acc.pos.length; i += 3) {
        const p = name === 'static' ? [acc.pos[i], acc.pos[i + 1], acc.pos[i + 2]] : xf(pivot, acc.pos[i], acc.pos[i + 1], acc.pos[i + 2], 1);
        for (let k = 0; k < 3; k++) {
          bbMin[k] = Math.min(bbMin[k], p[k]);
          bbMax[k] = Math.max(bbMax[k], p[k]);
        }
      }
      const lodsOut: unknown[] = [];
      if (name === 'static' && def.lod1File) {
        // LOD1 entregue: geometria própria
        const d1 = await io.read(join(SRC, def.lod1File));
        const c1 = await collect(d1, { ...def, parts: [] });
        const a1 = c1.parts.get('static')!.acc;
        const v = packAcc(bin, acc);
        lodsOut.push({ v, i: packIdx(bin, acc.idx, v.vc) });
        const v1 = packAcc(bin, a1);
        lodsOut.push({ v: v1, i: packIdx(bin, a1.idx, v1.vc) });
        const pos1 = new Float32Array(a1.pos);
        const [s2] = MeshoptSimplifier.simplify(new Uint32Array(a1.idx), pos1, 3, Math.floor((acc.idx.length * def.lods![1]) / 3) * 3, 0.05, ['Prune']);
        lodsOut.push({ v: 1, i: packIdx(bin, s2, v1.vc) });
      } else {
        const v = packAcc(bin, acc);
        lodsOut.push({ v, i: packIdx(bin, acc.idx, v.vc) });
        if (name === 'static' && def.lods) {
          const pos = new Float32Array(acc.pos);
          const src = new Uint32Array(acc.idx);
          for (const [frac, err] of [[def.lods[0], 0.012], [def.lods[1], 0.04]] as const) {
            const target = Math.floor((src.length * frac) / 3) * 3;
            // peças pequenas soltas (ameias, pedras, cravos) somem com Prune; aceita mais erro se preciso
            let [s] = MeshoptSimplifier.simplify(src, pos, 3, target, err, ['Prune']);
            if (s.length > target * 1.6) [s] = MeshoptSimplifier.simplify(src, pos, 3, target, err * 2.5, ['Prune']);
            lodsOut.push({ v: 0, i: packIdx(bin, s, v.vc) });
          }
        }
      }
      const tris = (lodsOut as { i: { c: number } }[]).map((l) => l.i.c / 3);
      outParts.push({ name, pivot: name === 'static' ? null : pivot.map((v) => +v.toFixed(5)), lods: lodsOut });
      let umax = 0;
      for (const u of acc.uv) umax = Math.max(umax, Math.abs(u));
      report.push(`${def.id}.${name}: ${tris.join(' / ')} tri, ${acc.pos.length / 3} vért, |uv|max ${umax.toFixed(1)}`);
    }
    const file = def.id + '.bin';
    writeFileSync(join(OUT, file), Buffer.concat(bin.chunks));
    kitOut[def.id] = {
      file,
      kit: def.kit,
      bounds: [bbMin.map((v) => +v.toFixed(3)), bbMax.map((v) => +v.toFixed(3))],
      parts: outParts,
      sockets,
      oars: oars.sort((a, b) => a.name.localeCompare(b.name)).map((o) => ({ name: o.name, p: o.p.map((v) => +v.toFixed(4)) })),
    };
    report.push(`${def.id}: ${(bin.off / 1024).toFixed(0)} KB, encaixes ${sockets.length}`);
  }
  // A Coroa Cativa: versões capturadas da vela e da bandeira da capitânia (camadas extras usadas só
  // pela instância capturada). Arquivos entregues (`cc_vela_capitania_capturada.png`,
  // `cc_bandeira_capitania_capturada.png`) têm prioridade; sem eles, uma versão provisória gerada
  // aqui: o bordô do falcão vira o azul do reino e o emblema dourado esmaece para linho.
  const alt: Record<string, number> = {};
  if (CC) {
    for (const [name, file] of [['vela_capitania', 'cc_vela_capitania_capturada.png'], ['banner', 'cc_bandeira_capitania_capturada.png']] as const) {
      const k = layers.cc.findIndex((l) => l.name === name);
      if (k < 0) throw new Error('camada não encontrada ' + name);
      let img: Uint8Array;
      if (existsSync(join(SRC, file))) img = new Uint8Array(readFileSync(join(SRC, file)));
      else {
        const { data, info } = await sharp(Buffer.from(layers.cc[k].img)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const kb = [0x2f, 0x4f, 0x9a];
        const sail = name === 'vela_capitania';
        const isRed = (r: number, g: number, b: number) => r > g * 1.35 && r > b * 1.2 && (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, r) > 0.3;
        const isGold = (r: number, g: number, b: number) => r > b * 1.4 && g > b * 1.15 && (r - b) / Math.max(1, r) > 0.35 && 0.3 * r + 0.59 * g + 0.11 * b > 90;
        // cor média do pano liso (vela: linho; bandeira: campo bordô já convertido)
        let ar = 0, ag = 0, ab = 0, an = 0;
        for (let i = 0; i < data.length; i += 3) {
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (sail ? !isRed(r, g, b) : isRed(r, g, b)) {
            ar += r; ag += g; ab += b; an++;
          }
        }
        ar /= an; ag /= an; ab /= an;
        let cr = 0, cg = 0, cb = 0, cn = 1;
        const gold: number[] = [];
        for (let i = 0; i < data.length; i += 3) {
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const lum = 0.3 * r + 0.59 * g + 0.11 * b;
          if (sail) {
            // vela: o falcão bordô some (linho no lugar); o debrum bordô vira azul do reino
            if (!isRed(r, g, b)) continue;
            const edge = (i / 3) % info.width; // faixas de debrum ficam junto às bordas de cima/baixo
            const row = Math.floor(i / 3 / info.width);
            if (row < info.height * 0.06 || row > info.height * 0.94) {
              data[i] = kb[0] * 1.2; data[i + 1] = kb[1] * 1.2; data[i + 2] = kb[2] * 1.2;
            } else {
              data[i] = ar; data[i + 1] = ag; data[i + 2] = ab;
            }
            void edge;
          } else if (isRed(r, g, b)) {
            // bandeira: campo bordô → azul do reino (mantém a trama do tecido)
            const t = Math.min(1.5, lum / (0.3 * ar + 0.59 * ag + 0.11 * ab));
            data[i] = Math.min(255, kb[0] * t); data[i + 1] = Math.min(255, kb[1] * t); data[i + 2] = Math.min(255, kb[2] * t);
            cr += data[i]; cg += data[i + 1]; cb += data[i + 2]; cn++;
          } else if (isGold(r, g, b)) gold.push(i);
        }
        // emblema dourado e frisos → a cor média do campo azul (o falcão sai do pano capturado)
        // máscara dilatada 3 px (as bordas suavizadas do emblema não deixam contorno)
        const W0 = info.width, H0 = info.height;
        let mask = new Uint8Array(W0 * H0);
        for (const i of gold) mask[i / 3] = 1;
        for (let it = 0; it < 3; it++) {
          const m2 = mask.slice();
          for (let y = 1; y < H0 - 1; y++) for (let x = 1; x < W0 - 1; x++) if (mask[y * W0 + x - 1] || mask[y * W0 + x + 1] || mask[(y - 1) * W0 + x] || mask[(y + 1) * W0 + x]) m2[y * W0 + x] = 1;
          mask = m2;
        }
        for (let q = 0; q < W0 * H0; q++) {
          if (!mask[q]) continue;
          const y = Math.floor(q / W0), x = q % W0;
          // as faixas da borda da bandeira ficam (só o emblema central sai)
          if (x < W0 * 0.12 || x > W0 * 0.88 || y < H0 * 0.12 || y > H0 * 0.88) continue;
          // copia a trama do campo ao lado (mesma linha, fora do emblema)
          const i = q * 3;
          for (const dx of [-0.3, 0.3, -0.36, 0.36]) {
            const x2 = Math.round(x + dx * W0);
            if (x2 < W0 * 0.12 || x2 > W0 * 0.88 || mask[y * W0 + x2]) continue;
            const j = (y * W0 + x2) * 3;
            data[i] = data[j]; data[i + 1] = data[j + 1]; data[i + 2] = data[j + 2];
            break;
          }
        }
        img = new Uint8Array(await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer());
      }
      layers.cc.push({ hash: 'alt_' + name, name: name + '_capturada', img });
      alt[name] = layers.cc.length; // índice da camada no array (0 = branco)
      alt[name + '_src'] = k + 1;
    }
  }
  // texture arrays: faixa vertical (camada 0 = branco)
  const texOut: Record<string, unknown> = {};
  for (const kit of (CC ? ['cc'] : RP ? ['rp'] : ['arch', 'naval']) as Kit[]) {
    const R = KIT_RES[kit];
    const L = layers[kit];
    const tiles = [await sharp({ create: { width: R, height: R, channels: 3, background: '#ffffff' } }).png().toBuffer()];
    for (const l of L) tiles.push(await sharp(Buffer.from(l.img)).resize(R, R, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha().png().toBuffer());
    const strip = sharp({ create: { width: R, height: R * tiles.length, channels: 3, background: '#000' } }).composite(tiles.map((t, i) => ({ input: t, left: 0, top: i * R })));
    await strip.jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toFile(join(OUT, `tex_${kit}.jpg`));
    texOut[kit] = { file: `tex_${kit}.jpg`, res: R, layers: tiles.length, names: ['branco', ...L.map((l) => l.name)], ...(kit === 'cc' ? { alt } : {}) };
    report.push(`tex ${kit}: ${tiles.length} camadas ${R}²`);
  }
  writeFileSync(join(OUT, 'kit.json'), JSON.stringify({ textures: texOut, models: kitOut }));
  console.log(report.join('\n'));
}
if (!existsSync(SRC)) throw new Error('faltam os GLB em ' + SRC);
main();
