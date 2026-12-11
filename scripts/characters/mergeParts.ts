/**
 * Junta um personagem estático de várias malhas/materiais (corpo em A-pose + manto, gola, fechos…)
 * numa malha e num material só, antes do `importMesh.ts` (que lê uma primitiva e um atlas).
 *
 * Atlas de saída 2048²: o atlas do corpo (1024²) ocupa a faixa de cima (2048 × 1536, sem perder
 * resolução); a faixa de baixo (2048 × 512) recebe as texturas das peças extras em quadros de
 * 512 px (com margem estendida) e as cores lisas em quadradinhos. ORM e normal seguem o mesmo
 * layout (peças extras: normal plana, ORM com rugosidade/metal dos fatores do material).
 * O arquivo original não é alterado.
 *
 * uso: [SKIP=Nó1,Nó2] npx tsx scripts/characters/mergeParts.ts <entrada.glb> <saida.glb>
 * SKIP: nós deixados de fora (peça mal posicionada no modelo de origem, p. ex. o lenço da piloto sobre a boca)
 */
import { Document, NodeIO, Primitive, Material, Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';

const W = 2048, BODY_H = 1536, SLOT = 512, PAD = 16;

interface Part {
  prim: Primitive;
  mat: Material;
  world: number[];
}

async function rgba(img: Uint8Array, w: number, h: number) {
  return sharp(Buffer.from(img)).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
}

async function main() {
  const [inp, out] = process.argv.slice(2);
  if (!inp || !out) throw new Error('uso: mergeParts.ts <entrada.glb> <saida.glb>');
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const src = await io.read(inp);
  const parts: Part[] = [];
  const skip = new Set((process.env.SKIP ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  for (const n of src.getRoot().listNodes()) {
    const m = n.getMesh();
    if (!m) continue;
    if (skip.has(n.getName()) || skip.has(m.getName())) {
      console.log('fora:', n.getName());
      continue;
    }
    for (const p of m.listPrimitives()) parts.push({ prim: p, mat: p.getMaterial()!, world: n.getWorldMatrix() as number[] });
  }
  // corpo = material com mapa de normais (atlas PBR completo)
  const body = parts.find((p) => p.mat.getNormalTexture())!;
  if (!body) throw new Error('corpo (material com normal map) não encontrado');
  // materiais extras: texturizados ganham quadro próprio; cores lisas, um quadradinho
  const extraMats = [...new Set(parts.filter((p) => p.mat !== body.mat).map((p) => p.mat))];
  const texMats = extraMats.filter((m) => m.getBaseColorTexture());
  const flatMats = extraMats.filter((m) => !m.getBaseColorTexture());
  const slots = W / SLOT; // 4 quadros
  if (texMats.length > slots) throw new Error(`peças texturizadas demais: ${texMats.length}`);
  // 4 quadros texturizados + cores lisas: o último quadro encolhe e as cores ficam numa coluna de 128 px
  const squeeze = texMats.length === slots && flatMats.length > 0;
  // retângulo útil (px) de cada material extra no atlas (+ largura do quadro com margem)
  const rect = new Map<Material, [number, number, number, number]>();
  const slotW = new Map<Material, number>();
  texMats.forEach((m, i) => {
    const sw = squeeze && i === slots - 1 ? SLOT - 128 : SLOT;
    slotW.set(m, sw);
    rect.set(m, [i * SLOT + PAD, BODY_H + PAD, sw - 2 * PAD, SLOT - 2 * PAD]);
  });
  // lado dos quadradinhos de cor lisa
  const FS = squeeze ? 32 : SLOT / 4;
  flatMats.forEach((m, i) => {
    const s = FS, x0 = squeeze ? W - 128 : texMats.length * SLOT, per = squeeze ? 4 : 4;
    rect.set(m, [x0 + (i % per) * s + s / 2, BODY_H + Math.floor(i / per) * s + s / 2, 0, 0]);
  });

  const alb = Buffer.alloc(W * W * 4), orm = Buffer.alloc(W * W * 4), nor = Buffer.alloc(W * W * 4);
  for (let i = 0; i < W * W; i++) {
    alb.set([128, 128, 128, 255], i * 4);
    orm.set([255, 230, 0, 255], i * 4);
    nor.set([128, 128, 255, 255], i * 4);
  }
  const blit = (dst: Buffer, srcBuf: Buffer, sw: number, sh: number, x: number, y: number) => {
    for (let r = 0; r < sh; r++) srcBuf.copy(dst, ((y + r) * W + x) * 4, r * sw * 4, (r + 1) * sw * 4);
  };
  const fill = (dst: Buffer, x: number, y: number, w: number, h: number, c: number[]) => {
    for (let r = y; r < y + h; r++) for (let q = x; q < x + w; q++) dst.set(c, (r * W + q) * 4);
  };
  const img = (t: Texture | null) => t?.getImage() ?? null;
  // corpo
  const bm = body.mat;
  blit(alb, await rgba(img(bm.getBaseColorTexture())!, W, BODY_H), W, BODY_H, 0, 0);
  if (bm.getMetallicRoughnessTexture()) blit(orm, await rgba(img(bm.getMetallicRoughnessTexture())!, W, BODY_H), W, BODY_H, 0, 0);
  blit(nor, await rgba(img(bm.getNormalTexture())!, W, BODY_H), W, BODY_H, 0, 0);
  // extras texturizados: quadro com borda estendida (o mipmap não puxa cor vizinha)
  for (const m of texMats) {
    const [x, y, w, h] = rect.get(m)!;
    const f = m.getBaseColorFactor();
    const raw = await rgba(img(m.getBaseColorTexture())!, w, h);
    for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) raw[i * 4 + k] = Math.round(raw[i * 4 + k] * f[k]);
    const big = await sharp(raw, { raw: { width: w, height: h, channels: 4 } })
      .extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' })
      .raw()
      .toBuffer();
    const sw = slotW.get(m)!;
    blit(alb, big, sw, SLOT, x - PAD, y - PAD);
    fill(orm, x - PAD, y - PAD, sw, SLOT, [255, Math.round(m.getRoughnessFactor() * 255), Math.round(m.getMetallicFactor() * 255), 255]);
  }
  // cores lisas (fatores sRGB → bytes)
  for (const m of flatMats) {
    const [cx, cy] = rect.get(m)!;
    const f = m.getBaseColorFactor();
    const s = FS;
    const lin2s = (v: number) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
    fill(alb, cx - s / 2, cy - s / 2, s, s, [lin2s(f[0]), lin2s(f[1]), lin2s(f[2]), 255]);
    fill(orm, cx - s / 2, cy - s / 2, s, s, [255, Math.round(m.getRoughnessFactor() * 255), Math.round(m.getMetallicFactor() * 255), 255]);
  }

  // geometria unida (mundo), UVs remapeadas para o atlas
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const p of parts) {
    const P = p.prim.getAttribute('POSITION')!, N = p.prim.getAttribute('NORMAL'), T = p.prim.getAttribute('TEXCOORD_0');
    const m = p.world, base = pos.length / 3;
    const r = p.mat === body.mat ? null : rect.get(p.mat)!;
    for (let i = 0; i < P.getCount(); i++) {
      const v = P.getElement(i, []);
      pos.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
      const n = N ? N.getElement(i, []) : [0, 1, 0];
      const nx = m[0] * n[0] + m[4] * n[1] + m[8] * n[2], ny = m[1] * n[0] + m[5] * n[1] + m[9] * n[2], nz = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
      const l = Math.hypot(nx, ny, nz) || 1;
      nrm.push(nx / l, ny / l, nz / l);
      const t = T ? T.getElement(i, []) : [0.5, 0.5];
      if (!r) uv.push(t[0], (t[1] * BODY_H) / W);
      else if (r[2] === 0) uv.push(r[0] / W, r[1] / W);
      else {
        // texturas de tecido repetidas: só a fração (as peças não cruzam a borda do ladrilho)
        const fu = t[0] - Math.floor(t[0]), fv = t[1] - Math.floor(t[1]);
        const u = t[0] === 1 ? 1 : fu, w = t[1] === 1 ? 1 : fv;
        uv.push((r[0] + u * r[2]) / W, (r[1] + w * r[3]) / W);
      }
    }
    const I = p.prim.getIndices();
    if (I) for (const k of I.getArray()!) idx.push(base + k);
    else for (let k = 0; k < P.getCount(); k++) idx.push(base + k);
  }

  const doc = new Document();
  const buf = doc.createBuffer();
  const png = async (b: Buffer) => new Uint8Array(await sharp(b, { raw: { width: W, height: W, channels: 4 } }).png().toBuffer());
  const mat = doc
    .createMaterial('atlas')
    .setDoubleSided(true)
    .setMetallicFactor(1)
    .setRoughnessFactor(1)
    .setBaseColorTexture(doc.createTexture('albedo').setMimeType('image/png').setImage(await png(alb)))
    .setMetallicRoughnessTexture(doc.createTexture('orm').setMimeType('image/png').setImage(await png(orm)))
    .setNormalTexture(doc.createTexture('normal').setMimeType('image/png').setImage(await png(nor)));
  const prim = doc
    .createPrimitive()
    .setMaterial(mat)
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nrm)).setBuffer(buf))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx)).setBuffer(buf));
  const node = doc.createNode('Corpo').setMesh(doc.createMesh('Corpo').addPrimitive(prim));
  doc.createScene().addChild(node);
  await io.write(out, doc);
  console.log(`${parts.length} peças → ${pos.length / 3} vértices, ${idx.length / 3} triângulos; ${texMats.length} texturas extras, ${flatMats.length} cores lisas → ${out}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
