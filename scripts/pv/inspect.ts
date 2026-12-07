// Inspeção dos GLB do País do Vento: nós, malhas, materiais, texturas, cenas e encaixes.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const r = doc.getRoot();
  console.log('==', f.split('/').pop(), 'scenes', r.listScenes().map((s) => s.getName()).join(','), 'ext', r.listExtensionsUsed().map((e) => e.extensionName).join(','));
  let tris = 0;
  for (const m of r.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION')!.getCount()) / 3;
  console.log(' meshes', r.listMeshes().length, 'prims', r.listMeshes().reduce((a, m) => a + m.listPrimitives().length, 0), 'tris', tris, 'mats', r.listMaterials().length, 'nodes', r.listNodes().length);
  for (const t of r.listTextures()) {
    const img = t.getImage();
    const meta = img ? await sharp(Buffer.from(img)).metadata() : null;
    console.log('  tex', t.getName(), t.getMimeType(), meta?.width + 'x' + meta?.height, img?.byteLength);
  }
  const want = process.env.NODES;
  for (const n of r.listNodes()) {
    const nm = n.getName();
    if (want ? new RegExp(want, 'i').test(nm) : !n.getMesh()) console.log('  node', nm, n.getTranslation().map((v) => v.toFixed(3)).join(','), 'r', n.getRotation().map((v) => v.toFixed(3)).join(','), n.getMesh() ? 'mesh' : '', 'par', n.getParentNode()?.getName() ?? '');
  }
}
