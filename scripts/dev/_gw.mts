import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  console.log('==', f.split('/').pop());
  doc.getRoot().getDefaultScene()!.traverse((n) => {
    const nm = n.getName();
    if (!/GANGWAY|EMBARK|DECK_ACCESS|Tablado|STEER|CAVALO|NAV_STERN|SOCKET_COMANDO|RUDDER/.test(nm)) return;
    const t = n.getWorldTranslation().map((v) => v.toFixed(2)).join(',');
    const q = n.getWorldRotation().map((v) => v.toFixed(3)).join(',');
    let bb = '';
    const m = n.getMesh();
    if (m) {
      const W = n.getWorldMatrix();
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (const p of m.listPrimitives()) { const P = p.getAttribute('POSITION')!; const e: number[] = [];
        for (let i = 0; i < P.getCount(); i++) { P.getElement(i, e); const w = [0,1,2].map(k => W[k]*e[0]+W[4+k]*e[1]+W[8+k]*e[2]+W[12+k]); for (let k=0;k<3;k++){mn[k]=Math.min(mn[k],w[k]);mx[k]=Math.max(mx[k],w[k]);} } }
      bb = ' bb ' + mn.map((v) => v.toFixed(2)).join(',') + ' .. ' + mx.map((v) => v.toFixed(2)).join(',');
    }
    console.log(' ', nm, 'parent', n.getParentNode()?.getName(), 'T', t, 'Q', q, bb);
  });
}
