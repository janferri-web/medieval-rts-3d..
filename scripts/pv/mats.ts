import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { createHash } from 'crypto';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const texHash = new Map<string, Set<string>>();
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const r = doc.getRoot();
  console.log('==', f.split('/').pop());
  for (const m of r.listMaterials()) {
    const bc = m.getBaseColorTexture();
    console.log(`  ${m.getName()} base=${bc?.getName() ?? '-'} f=${m.getBaseColorFactor().map((v) => v.toFixed(2))} n=${m.getNormalTexture()?.getName() ?? '-'} mr=${m.getMetallicRoughnessTexture()?.getName() ?? '-'} r=${m.getRoughnessFactor().toFixed(2)} m=${m.getMetallicFactor().toFixed(2)} a=${m.getAlphaMode()} ds=${m.getDoubleSided()} e=${m.getEmissiveFactor()} occ=${m.getOcclusionTexture()?.getName() ?? '-'}`);
  }
  for (const t of r.listTextures()) {
    const h = createHash('md5').update(t.getImage()!).digest('hex').slice(0, 8);
    if (!texHash.has(t.getName())) texHash.set(t.getName(), new Set());
    texHash.get(t.getName())!.add(h);
  }
}
for (const [k, v] of texHash) console.log('tex', k, [...v].join(','));
