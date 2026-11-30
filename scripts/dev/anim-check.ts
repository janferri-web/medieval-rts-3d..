import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { RigInfo } from '../../src/anim/Rig';
import { CLIPS } from '../../src/anim/ClipLibrary';
import { solvePose } from '../../src/anim/Pose';
(async () => {
  const doc = await new NodeIO().read('/home/user/medieval-rts-3d../public/characters/worker_m_a.glb');
  const root = new THREE.Group();
  const map = new Map();
  const build = (n: any, parent: THREE.Object3D) => {
    const isJoint = n.getName() && !n.getName().startsWith('LOD') && n.getName() !== 'worker_m_a';
    const o = isJoint ? new THREE.Bone() : new THREE.Group();
    o.name = n.getName(); o.position.fromArray(n.getTranslation());
    parent.add(o); for (const c of n.listChildren()) build(c, o);
  };
  for (const n of doc.getRoot().listScenes()[0].listChildren()) build(n, root);
  const rig = new RigInfo(root);
  console.log('height', rig.height.toFixed(2), 'bones', rig.order.length);
  for (const [name, def] of Object.entries(CLIPS)) {
    const t0 = performance.now();
    let bad = 0;
    for (let i = 0; i <= 30; i++) {
      const sp = solvePose(rig, def.pose(i / 30), rig.height / 1.9);
      for (const q of sp.local.values()) if (!isFinite(q.x + q.y + q.z + q.w)) bad++;
      if (!isFinite(sp.hipsPos.y)) bad++;
    }
    console.log(name, (performance.now() - t0).toFixed(1) + 'ms', bad ? 'NaN:' + bad : '');
  }
})();
