// Lâmina — orçamento do celular (plano da fatia B1; production/qa/plano-celular.md §3.1): funde cada humano
// em poucas superfícies com UM material (atlas) e gera os níveis de detalhe.
//
// Antes: cada peça do traje (elmo, dō, sode, kusazuri, bainha...) saía como um nó preso ao osso com uma
// malha por material — 17 a 37 superfícies e 11 a 15 materiais por ator. Depois:
//  - `corpo`: corpo + roupa + armadura numa malha com pele (SkinnedMesh no esqueleto do corpo). As peças
//    paradas em relação ao osso levam peso 1 nesse osso; os sode (pivô que segue o balanço do braço) levam
//    peso repartido entre o peito e o braço (o topo preso ao ombro, a barra seguindo o braço);
//  - UM material por ator, `atlas_<id>`: o albedo, o mapa normal e o ORM do corpo ocupam os 15/16 de cima
//    das texturas; a faixa de baixo (1/16) é a paleta das peças (cada material liso `mat_cor_*`, couro,
//    laca, ferro... vira uma célula de cor + aspereza + metal; normal plano);
//  - a arma (`slot_main`), o chapéu (`slot_trajeChapeu`, a cena o esconde de perto), o escudo, a aljava e a
//    bainha do general continuam nós próprios (a cena os usa), com UMA malha cada e o mesmo material;
//  - níveis de detalhe explícitos: `corpo_lod1` e `corpo_lod2`, a mesma malha simplificada (meshoptimizer)
//    para os orçamentos do plano (≤ 12 mil triângulos no ator inteiro além de 12 m, ≤ 4 mil além de 25 m).
//    O Godot troca por distância (visibility_range, importar_personagem.gd); distâncias em clipes.json
//    (`lod.distancias` de cada visual).
// Ficam como estavam: arcos (corda e lâminas animadas por clipe) e o visual fantasma (material próprio).
// Perde: o desenho em textura do odoshi (fica a cor média) e os mapas normais das peças (não havia).
import * as T from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshoptSimplifier } from "meshoptimizer/simplifier";

/** a paleta: COLS colunas × LINHAS linhas de células quadradas na faixa de baixo do atlas */
const COLS = 64;
const LINHAS = 4;
/** fração de cima (v de 0 a CORPO_V, v = 0 no topo da imagem: flipY = false) que guarda as texturas do corpo */
const CORPO_V = (COLS - LINHAS) / COLS;
const MANTER = new Set(["main", "shield", "trajeChapeu", "quiver", "arco", "arco_mao", "arco_costas"]);
/** distâncias de troca de nível (m) e orçamentos (triângulos do ator inteiro) — plano-celular.md §3.1 */
export const LOD = { distancias: [12, 25], orcamento: [12000, 4000] };

/** cor média de uma textura (desenhada em 1×1), em linear; null se não der para ler */
function corMedia(tex) {
  const img = tex?.image;
  if (!img || !img.width) return null;
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const g = c.getContext("2d");
  try {
    g.drawImage(img, 0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return new T.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, T.SRGBColorSpace);
  } catch {
    return null;
  }
}

const hex = (p) => "#" + p.cor.getHexString(T.SRGBColorSpace);
const ormDe = (p) => `rgb(255,${Math.round(p.r * 255)},${Math.round(p.me * 255)})`;

class Atlas {
  constructor() {
    this.cel = new Map(); // chave → índice
    this.lista = [];
  }
  /** índice da célula para um material (mesma cor/aspereza/metal = mesma célula) */
  de(m) {
    const cor = (m.color ?? new T.Color(1, 1, 1)).clone();
    const media = m.map ? corMedia(m.map) : null;
    if (media) cor.multiply(media);
    const r = m.roughness ?? 0.8, me = m.metalness ?? 0;
    const k = `${cor.getHexString()}|${r.toFixed(2)}|${me.toFixed(2)}`;
    let i = this.cel.get(k);
    if (i === undefined) {
      i = this.lista.length;
      if (i >= COLS * LINHAS) i = COLS * LINHAS - 1; // cheio: reaproveita a última
      else {
        this.cel.set(k, i);
        this.lista.push({ cor, r, me });
      }
    }
    return i;
  }
  /** centro da célula i (UV do glTF: v = 0 no topo) */
  uv(i) {
    return [((i % COLS) + 0.5) / COLS, CORPO_V + (Math.floor(i / COLS) + 0.5) / COLS];
  }
  /**
   * O material do ator: as três texturas do corpo (se houver) reduzidas para os 15/16 de cima, a paleta
   * embaixo. Tamanhos: os do corpo (albedo 512 ou 1024; normal e ORM 512); sem corpo, 256.
   */
  material(nome, corpoMat, comCor) {
    const ultima = this.lista[this.lista.length - 1];
    const fazer = (fonte, fundo, celula) => {
      const n = fonte?.width ?? 256;
      const c = document.createElement("canvas");
      c.width = c.height = n;
      const g = c.getContext("2d");
      // células vazias e o resto da faixa: a última cor (sem borda escura nos mipmaps)
      g.fillStyle = ultima ? celula(ultima) : fundo;
      g.fillRect(0, 0, n, n);
      g.imageSmoothingQuality = "high";
      const h = Math.round(n * CORPO_V);
      if (fonte) g.drawImage(fonte, 0, 0, n, h);
      const s = n / COLS;
      this.lista.forEach((p, i) => {
        g.fillStyle = celula(p);
        g.fillRect((i % COLS) * s, h + Math.floor(i / COLS) * s, s, s);
      });
      return c;
    };
    const tex = (canvas, srgb, sufixo) => {
      const t = new T.CanvasTexture(canvas);
      t.flipY = false;
      t.name = `${nome}_${sufixo}`;
      if (srgb) t.colorSpace = T.SRGBColorSpace;
      return t;
    };
    const alb = tex(fazer(corpoMat?.map?.image, "#808080", hex), true, "albedo");
    const orm = tex(fazer(corpoMat?.roughnessMap?.image, "rgb(255,204,0)", ormDe), false, "orm");
    const params = { name: nome, map: alb, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, vertexColors: comCor, side: corpoMat?.side ?? T.FrontSide };
    if (corpoMat?.normalMap) {
      params.normalMap = tex(fazer(corpoMat.normalMap.image, "rgb(128,128,255)", () => "rgb(128,128,255)"), false, "normal");
      params.normalScale = corpoMat.normalScale?.clone() ?? new T.Vector2(1, 1);
    }
    return new T.MeshStandardMaterial(params);
  }
}

/**
 * Geometria de uma malha no espaço `alvoInv × matrixWorld`, só com os atributos fundíveis, UV na célula.
 * pele: índice do osso (peso 1) ou função (posição no mundo) → [[osso, peso], ...] (até 4). Sai indexada
 * (índices em sequência) para fundir com o corpo.
 */
function preparar(mesh, alvoInv, atlas, pele) {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const n = g.getAttribute("position").count;
  const mundo = pele instanceof Function ? g.getAttribute("position").clone().applyMatrix4(mesh.matrixWorld) : null;
  g.applyMatrix4(new T.Matrix4().multiplyMatrices(alvoInv, mesh.matrixWorld));
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  const uv = new Float32Array(n * 2);
  const cor = new Float32Array(n * 3).fill(1);
  const vc = g.getAttribute("color");
  // grupos (multimaterial): célula por grupo
  const grupos = g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
  for (const gr of grupos) {
    const m = mats[gr.materialIndex ?? 0] ?? mats[0];
    const [u, v] = atlas.uv(atlas.de(m));
    for (let k = gr.start; k < gr.start + gr.count && k < n; k++) {
      uv[k * 2] = u;
      uv[k * 2 + 1] = v;
      if (vc && m.vertexColors) {
        cor[k * 3] = vc.getX(k);
        cor[k * 3 + 1] = vc.getY(k);
        cor[k * 3 + 2] = vc.getZ(k);
      }
    }
  }
  const out = new T.BufferGeometry();
  out.setAttribute("position", g.getAttribute("position"));
  out.setAttribute("normal", g.getAttribute("normal"));
  out.setAttribute("uv", new T.BufferAttribute(uv, 2));
  out.setAttribute("color", new T.BufferAttribute(cor, 3));
  if (pele !== undefined) {
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const v = new T.Vector3();
    for (let k = 0; k < n; k++) {
      const L = mundo ? pele(v.fromBufferAttribute(mundo, k)) : [[pele, 1]];
      L.slice(0, 4).forEach(([o, w], j) => {
        si[k * 4 + j] = o;
        sw[k * 4 + j] = w;
      });
    }
    out.setAttribute("skinIndex", new T.Uint16BufferAttribute(si, 4));
    out.setAttribute("skinWeight", new T.BufferAttribute(sw, 4));
  }
  out.setIndex(Array.from({ length: n }, (_, i) => i));
  return out;
}

/** geometria do corpo no formato fundível: UV do corpo levado para os 15/16 de cima do atlas; pele em Uint16/Float32 */
function geoCorpo(body) {
  const g = body.geometry;
  const pos = g.getAttribute("position"), nor = g.getAttribute("normal"), uv0 = g.getAttribute("uv");
  const si0 = g.getAttribute("skinIndex"), sw0 = g.getAttribute("skinWeight");
  const n = pos.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3).fill(1);
  const SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4);
  let fora = 0;
  for (let i = 0; i < n; i++) {
    P.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
    N.set([nor.getX(i), nor.getY(i), nor.getZ(i)], i * 3);
    const u = uv0 ? uv0.getX(i) : 0, v = uv0 ? uv0.getY(i) : 0;
    if (u < -1e-4 || u > 1.0001 || v < -1e-4 || v > 1.0001) fora++;
    U[i * 2] = Math.min(1, Math.max(0, u));
    U[i * 2 + 1] = Math.min(1, Math.max(0, v)) * CORPO_V;
    let s = 0;
    for (let j = 0; j < 4; j++) {
      SI[i * 4 + j] = si0.getComponent(i, j);
      s += SW[i * 4 + j] = sw0.getComponent(i, j);
    }
    if (s > 0) for (let j = 0; j < 4; j++) SW[i * 4 + j] /= s;
  }
  const out = new T.BufferGeometry();
  out.setAttribute("position", new T.BufferAttribute(P, 3));
  out.setAttribute("normal", new T.BufferAttribute(N, 3));
  out.setAttribute("uv", new T.BufferAttribute(U, 2));
  out.setAttribute("color", new T.BufferAttribute(C, 3));
  out.setAttribute("skinIndex", new T.Uint16BufferAttribute(SI, 4));
  out.setAttribute("skinWeight", new T.BufferAttribute(SW, 4));
  out.setIndex(g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i));
  return { geo: out, uvFora: fora };
}

const malhasDe = (obj, pular) => {
  const L = [];
  obj.traverse((o) => {
    if (o.isMesh && !o.isSkinnedMesh && o.visible !== false && !pular.has(o)) L.push(o);
  });
  return L;
};

const triangulos = (g) => (g.index ? g.index.count : g.getAttribute("position").count) / 3;

/** volta a indexar (vértices iguais em posição, normal, UV, cor e pele viram um) e tira a cor se for toda branca */
function soldar(g) {
  const c = g.getAttribute("color");
  if (c && c.array.every((x) => x === 1)) g.deleteAttribute("color");
  return mergeVertices(g, 1e-5);
}

/** só os vértices usados pelos índices (na ordem em que aparecem) */
function compactar(g, idx) {
  const mapa = new Int32Array(g.getAttribute("position").count).fill(-1);
  const ordem = [];
  const novo = new Uint32Array(idx.length);
  for (let k = 0; k < idx.length; k++) {
    let m = mapa[idx[k]];
    if (m < 0) {
      m = mapa[idx[k]] = ordem.length;
      ordem.push(idx[k]);
    }
    novo[k] = m;
  }
  const out = new T.BufferGeometry();
  for (const [nome, at] of Object.entries(g.attributes)) {
    const s = at.itemSize;
    const arr = new at.array.constructor(ordem.length * s);
    ordem.forEach((o, i) => {
      for (let j = 0; j < s; j++) arr[i * s + j] = at.array[o * s + j];
    });
    out.setAttribute(nome, new T.BufferAttribute(arr, s, at.normalized));
  }
  out.setIndex(new T.BufferAttribute(novo, 1));
  return out;
}

/**
 * Simplifica para ~alvo triângulos (meshoptimizer; costuras de UV/normal guardadas, normais pesam no erro).
 * Sobe o erro aceito aos poucos; se as costuras travarem, corta peças pequenas (Prune) e solta as costuras
 * (Permissive).
 */
function simplificar(g, alvo) {
  const idx = Uint32Array.from(g.index.array);
  const pos = Float32Array.from(g.getAttribute("position").array);
  const nor = Float32Array.from(g.getAttribute("normal").array);
  let melhor = idx, errFinal = 0, passo = "";
  const tentativas = [
    [0.01, []], [0.03, []], [0.06, ["Prune"]], [0.1, ["Prune"]], [0.1, ["Prune", "Permissive"]], [0.2, ["Prune", "Permissive"]], [0.5, ["Prune", "Permissive"]],
  ];
  for (const [erro, flags] of tentativas) {
    const [out, e] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nor, 3, [0.25, 0.25, 0.25], null, alvo * 3, erro, flags);
    melhor = out;
    errFinal = e;
    passo = `${erro}${flags.length ? " " + flags.join("+") : ""}`;
    if (out.length / 3 <= alvo * 1.04) break;
  }
  return { geo: compactar(g, melhor), erro: errFinal, passo };
}

/**
 * Funde o ator (chamado por exportLook depois de reparentar as peças sob os ossos, com os ossos em repouso e
 * as matrizes atualizadas, e com o material do corpo já montado). `atts[i].fundido = true` nas peças que
 * sumiram; nós internos fundidos ficam com userData.fundido. Devolve as contagens para as notas e o `lod`
 * do clipes.json.
 */
export async function fundirEquipamento({ body, atts, varies, variesInner, root, manterSaya = false, id = "ator" }) {
  await MeshoptSimplifier.ready;
  const contar = () => {
    const ms = [];
    root.traverse((o) => o.isMesh && ms.push(o));
    const mats = new Set();
    for (const m of ms) for (const x of [].concat(m.material)) mats.add(x);
    return { malhas: ms.length, materiais: mats.size };
  };
  const antes = contar();
  const atlas = new Atlas();
  const skel = body.skeleton;
  const idx = new Map(skel.bones.map((b, i) => [b.name, i]));
  body.updateMatrixWorld(true);
  const corpoInv = body.matrixWorld.clone().invert();
  const posOsso = (n) => new T.Vector3().setFromMatrixPosition(skel.bones[idx.get(n)].matrixWorld);
  // ------------------------------------------------------------ peças → geometrias com pele
  const geos = [];
  const sumir = [];
  /** sode: do topo (preso ao peito) para a barra (segue o braço); profundidade ao longo do braço em repouso */
  const peleSode = (lado, oPeito) => {
    const oBraco = idx.get("upperarm_" + lado);
    if (oBraco === undefined || !idx.has("forearm_" + lado)) return null;
    const ua = posOsso("upperarm_" + lado);
    const dir = posOsso("forearm_" + lado).sub(ua).normalize();
    const d = new T.Vector3();
    return (p) => {
      const t = Math.min(1, Math.max(0, (d.copy(p).sub(ua).dot(dir) + 0.03) / 0.22));
      const w = 0.3 + 0.6 * t * t * (3 - 2 * t);
      return [[oBraco, w], [oPeito, 1 - w]];
    };
  };
  atts.forEach((at, i) => {
    if (MANTER.has(at.slot) || (manterSaya && at.slot === "saya") || varies[i]) return;
    const o = idx.get(at.bone);
    if (o === undefined) return;
    // pivôs animados: os sode entram com peso repartido; outro pivô animado fica como nó próprio
    const pular = new Set();
    const pivos = [];
    at.inner.forEach((q, j) => {
      if (!variesInner[i][j]) return;
      const lado = /sodePivo([LR])$/.exec(q.name)?.[1];
      const pele = lado && peleSode(lado, o);
      if (pele) pivos.push([q, pele]);
      else q.traverse((x) => pular.add(x));
    });
    const dosPivos = new Set();
    for (const [q, pele] of pivos) {
      q.updateMatrixWorld(true);
      for (const m of malhasDe(q, pular)) {
        geos.push(preparar(m, corpoInv, atlas, pele));
        sumir.push(m);
        dosPivos.add(m);
      }
      q.traverse((x) => (x.userData.fundido = true));
    }
    for (const m of malhasDe(at.obj, pular)) {
      if (dosPivos.has(m)) continue;
      geos.push(preparar(m, corpoInv, atlas, o));
      sumir.push(m);
    }
    at.fundido = pular.size === 0;
  });
  for (const m of sumir) m.removeFromParent();
  atts.forEach((at) => at.fundido && at.obj.removeFromParent());
  // ------------------------------------------------------------ nós que ficam: uma malha cada, mesmo material
  // (a arma `slot_main`, o chapéu, o escudo, a aljava, a bainha do general e pivôs animados desconhecidos)
  const consolidar = (no, pular, nome) => {
    const ms = malhasDe(no, pular).filter((m) => m.parent === no || !pular.has(m.parent));
    if (!ms.length) return null;
    no.updateMatrixWorld(true);
    const inv = no.matrixWorld.clone().invert();
    const g = soldar(mergeGeometries(ms.map((m) => preparar(m, inv, atlas)), false));
    for (const m of ms) m.removeFromParent();
    const mesh = new T.Mesh(g, null);
    mesh.name = nome;
    no.add(mesh);
    return mesh;
  };
  const novas = [];
  atts.forEach((at, i) => {
    if (at.fundido) return;
    // arco com corda e lâminas animadas por clipe: fica como está (o arco parado, às costas, vira uma malha)
    if (at.slot.startsWith("arco") && at.inner.some((_, j) => variesInner[i][j])) return;
    const animados = at.inner.filter((q, j) => variesInner[i][j] && !q.userData.fundido);
    for (const piv of animados) {
      const outros = new Set();
      for (const q of animados) if (q !== piv) q.traverse((x) => outros.add(x));
      const m = consolidar(piv, outros, piv.name + "_malha");
      if (m) novas.push(m);
    }
    const pular = new Set();
    for (const q of animados) q.traverse((x) => pular.add(x));
    const m = consolidar(at.obj, pular, at.name + "_malha");
    if (m) novas.push(m);
  });
  // ------------------------------------------------------------ corpo + peças numa malha
  const corpoMat = body.material;
  const { geo: gc, uvFora } = geoCorpo(body);
  let g = mergeVertices(geos.length ? mergeGeometries([gc, ...geos], false) : gc, 1e-5);
  const comCor = !g.getAttribute("color").array.every((x) => x === 1);
  if (!comCor) g.deleteAttribute("color");
  const mat = atlas.material("atlas_" + id, corpoMat, comCor);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  body.geometry = g;
  body.material = mat;
  for (const m of novas) m.material = mat;
  // ------------------------------------------------------------ níveis de detalhe
  const extras = novas.reduce((s, m) => s + triangulos(m.geometry), 0);
  const n0 = triangulos(g);
  const niveis = [];
  LOD.orcamento.forEach((orc, k) => {
    const alvo = Math.max(1200, Math.min(Math.round(n0 * (k ? 0.18 : 0.5)), orc - extras - 200));
    const { geo, erro, passo } = simplificar(g, alvo);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const m = new T.SkinnedMesh(geo, mat);
    m.name = `corpo_lod${k + 1}`;
    body.parent.add(m);
    m.position.copy(body.position);
    m.quaternion.copy(body.quaternion);
    m.scale.copy(body.scale);
    m.updateMatrixWorld(true);
    m.bind(skel, body.bindMatrix.clone());
    m.castShadow = true;
    niveis.push({ no: m.name, triangulos: triangulos(geo), alvo, erro: +erro.toFixed(4), passo });
  });
  root.updateMatrixWorld(true);
  const depois = contar();
  return {
    antes, depois, celulas: atlas.lista.length, uvFora,
    lod: {
      distancias: LOD.distancias,
      orcamento: LOD.orcamento,
      niveis: [{ no: "corpo", triangulos: n0 }, ...niveis],
      separadas: Object.fromEntries(novas.map((m) => [m.name, triangulos(m.geometry)])),
      nota: "corpo (perto) → corpo_lod1 (além de distancias[0] m) → corpo_lod2 (além de distancias[1] m): visibility_range no importar_personagem.gd. As malhas separadas (arma, chapéu...) ficam sempre e usam o LOD automático do Godot.",
    },
  };
}
