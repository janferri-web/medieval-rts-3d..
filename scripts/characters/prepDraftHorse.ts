/**
 * Prepara o cavalo de tração do modelo "cavalo + carroça de duas rodas" (Blender, peças separadas)
 * para o `importHorse.ts`:
 *
 *  - junta o cavalo (corpo, cascos, crina, cauda, olhos…) e a cabeçada/coleira numa primitiva só, no
 *    referencial do conjunto;
 *  - o corpo tem pelagem por cor de vértice × textura de micropelagem repetida (UV fora de 0..1): a
 *    cor de vértice vira COLOR_0 e a textura de pelo é a textura do material (sem atlas);
 *  - as demais peças (cascos, crina, couro, ferro) recebem a cor do próprio material dividida pelo
 *    texel de pelo onde a UV foi posta (o produto no jogo reproduz a cor original);
 *  - textura ORM gerada da rugosidade da pelagem.
 *
 *   npx tsx scripts/characters/prepDraftHorse.ts <conjunto.glb> <saida.glb>
 */
import { Document, NodeIO, type Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import * as THREE from 'three';

const HORSE_NODES = ['Cavalo — corpo, cascos, crina e cauda', 'Coleira e cabeçada'];

async function main() {
  const [inp, out] = process.argv.slice(2);
  if (!inp || !out) throw new Error('uso: prepDraftHorse.ts <conjunto.glb> <saida.glb>');
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const src = await io.read(inp);
  const body = src.getRoot().listMaterials().find((m) => /pelagem/i.test(m.getName()) && m.getBaseColorTexture())!;
  const furImg = body.getBaseColorTexture()!.getImage()!;
  const fur = await sharp(Buffer.from(furImg)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const FW = fur.info.width, FH = fur.info.height;
  const furAt = (u: number, v: number): number[] => {
    const x = ((Math.floor((u - Math.floor(u)) * FW) % FW) + FW) % FW, y = ((Math.floor((v - Math.floor(v)) * FH) % FH) + FH) % FH;
    const k = (y * FW + x) * 3;
    return [0, 1, 2].map((c) => Math.pow(fur.data[k + c] / 255, 2.2));
  };
  // texel de referência para as peças lisas: o mais próximo da média do pelo
  let avg = [0, 0, 0];
  for (let i = 0; i < FW * FH; i++) for (let c = 0; c < 3; c++) avg[c] += Math.pow(fur.data[i * 3 + c] / 255, 2.2) / (FW * FH);
  let refUV = [0.5, 0.5], best = 1e9;
  for (let y = 0; y < FH; y += 2)
    for (let x = 0; x < FW; x += 2) {
      const t = furAt((x + 0.5) / FW, (y + 0.5) / FH);
      const d = Math.abs(t[0] - avg[0]) + Math.abs(t[1] - avg[1]) + Math.abs(t[2] - avg[2]);
      if (d < best) (best = d), (refUV = [(x + 0.5) / FW, (y + 0.5) / FH]);
    }
  const ref = furAt(refUV[0], refUV[1]);
  console.log('pelo: média linear', avg.map((x) => x.toFixed(3)).join(' '), 'texel de referência', refUV.map((x) => x.toFixed(3)).join(' '));

  // cor média (linear) da textura de um material
  const texAvg = new Map<string, number[]>();
  const matColor = async (p: Primitive) => {
    const m = p.getMaterial()!;
    const f = m.getBaseColorFactor();
    const t = m.getBaseColorTexture();
    if (!t || m === body) return [f[0], f[1], f[2]];
    let a = texAvg.get(m.getName());
    if (!a) {
      const r = await sharp(Buffer.from(t.getImage()!)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      a = [0, 0, 0];
      const n = r.info.width * r.info.height;
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) a[c] += Math.pow(r.data[i * 3 + c] / 255, 2.2) / n;
      texAvg.set(m.getName(), a);
    }
    return [a[0] * f[0], a[1] * f[1], a[2] * f[2]];
  };

  const P: number[] = [], N: number[] = [], UV: number[] = [], C: number[] = [], I: number[] = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  const roots = src.getRoot().listNodes().filter((n) => HORSE_NODES.includes(n.getName()));
  if (roots.length !== HORSE_NODES.length) throw new Error('nós do cavalo não encontrados: ' + roots.map((n) => n.getName()));
  for (const node of roots) {
    const M = new THREE.Matrix4().fromArray(node.getWorldMatrix() as number[]);
    nm.getNormalMatrix(M);
    for (const p of node.getMesh()!.listPrimitives()) {
      const isBody = p.getMaterial() === body;
      const pa = p.getAttribute('POSITION')!, na = p.getAttribute('NORMAL')!, ua = p.getAttribute('TEXCOORD_0')!, ca = p.getAttribute('COLOR_0');
      const mc = await matColor(p);
      const f = body.getBaseColorFactor();
      const o = P.length / 3;
      const e: number[] = [];
      for (let i = 0; i < pa.getCount(); i++) {
        v.fromArray(pa.getElement(i, e)).applyMatrix4(M);
        P.push(v.x, v.y, v.z);
        v.fromArray(na.getElement(i, e)).applyMatrix3(nm).normalize();
        N.push(v.x, v.y, v.z);
        if (isBody) {
          const uv = ua.getElement(i, e);
          UV.push(uv[0], uv[1]);
          const c = ca ? ca.getElement(i, []) : [1, 1, 1, 1];
          C.push(c[0] * f[0], c[1] * f[1], c[2] * f[2], 1);
        } else {
          UV.push(refUV[0], refUV[1]);
          C.push(...[0, 1, 2].map((k) => Math.min(1, mc[k] / Math.max(0.02, ref[k]))), 1);
        }
      }
      const ix = p.getIndices()!.getArray()!;
      for (let i = 0; i < ix.length; i++) I.push(ix[i] + o);
    }
  }
  // centrado nos cascos (o importador separa dianteiros/traseiros e esquerdo/direito pelo sinal)
  let lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for (let i = 0; i < P.length; i += 3)
    if (P[i + 1] < 0.03) (lo = [Math.min(lo[0], P[i]), Math.min(lo[1], P[i + 2])]), (hi = [Math.max(hi[0], P[i]), Math.max(hi[1], P[i + 2])]);
  const shift = [-(lo[0] + hi[0]) / 2, 0, -(lo[1] + hi[1]) / 2];
  for (let i = 0; i < P.length; i += 3) (P[i] += shift[0]), (P[i + 2] += shift[2]);
  console.log(`cavalo de tração: ${P.length / 3} vértices, ${I.length / 3} triângulos, deslocamento`, shift.map((x) => x.toFixed(3)).join(' '));

  const doc = new Document();
  const buf = doc.createBuffer();
  const acc = (a: ArrayLike<number>, type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR', Ctor: typeof Float32Array | typeof Uint32Array) =>
    doc.createAccessor().setType(type).setArray(new Ctor(a as number[]) as Float32Array).setBuffer(buf);
  // ORM: oclusão 1, rugosidade da pelagem, sem metal
  const rough = Math.round(body.getRoughnessFactor() * 255);
  const orm = await sharp({ create: { width: FW, height: FH, channels: 3, background: { r: 255, g: rough, b: 0 } } }).png().toBuffer();
  const mat = doc
    .createMaterial('pelagem')
    .setBaseColorTexture(doc.createTexture('albedo').setImage(new Uint8Array(await sharp(Buffer.from(furImg)).png().toBuffer())).setMimeType('image/png'))
    .setMetallicRoughnessTexture(doc.createTexture('orm').setImage(new Uint8Array(orm)).setMimeType('image/png'))
    .setNormalTexture(doc.createTexture('normal').setImage(body.getNormalTexture()!.getImage()!).setMimeType('image/png'));
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', acc(P, 'VEC3', Float32Array))
    .setAttribute('NORMAL', acc(N, 'VEC3', Float32Array))
    .setAttribute('TEXCOORD_0', acc(UV, 'VEC2', Float32Array))
    .setAttribute('COLOR_0', acc(C, 'VEC4', Float32Array))
    .setIndices(acc(I, 'SCALAR', Uint32Array))
    .setMaterial(mat);
  doc.createScene().addChild(doc.createNode('cavalo_tracao').setExtras({ shift }).setMesh(doc.createMesh('cavalo_tracao').addPrimitive(prim)));
  await new NodeIO().write(out, doc);
}
main();
