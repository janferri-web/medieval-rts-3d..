import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  console.log('==', f.split('/').pop());
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getMesh();
    if (!m) { console.log('  node', n.getName(), n.getTranslation().map((v) => v.toFixed(3)).join(',')); continue; }
    for (const p of m.listPrimitives()) {
      const U = p.getAttribute('TEXCOORD_0'); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      if (U) for (let i = 0; i < U.getCount(); i++) { const e = U.getElement(i, []); u0 = Math.min(u0, e[0]); u1 = Math.max(u1, e[0]); v0 = Math.min(v0, e[1]); v1 = Math.max(v1, e[1]); }
      const mat = p.getMaterial(); const t = mat?.getBaseColorTexture();
      const meta = t?.getImage() ? await sharp(Buffer.from(t.getImage()!)).metadata() : null;
      console.log(`  ${n.getName()} v=${p.getAttribute('POSITION')!.getCount()} tri=${(p.getIndices()?.getCount() ?? 0) / 3} mat=${mat?.getName()} tex=${t?.getName()} ${meta?.width}x${meta?.height} n=${mat?.getNormalTexture()?.getName() ?? '-'} uv=[${u0.toFixed(2)},${u1.toFixed(2)}]x[${v0.toFixed(2)},${v1.toFixed(2)}] f=${mat?.getBaseColorFactor().map((v) => v.toFixed(2))} skin=${!!n.getSkin()}`);
    }
  }
}
