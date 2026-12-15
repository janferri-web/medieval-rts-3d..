import * as T from "three";
export function debris(scene, stone) {
  const blocks = new Map(),
    pose = new T.Object3D();
  const brick = new T.BoxGeometry(),
    mat = new T.MeshStandardMaterial({ map: stone, color: 0xd2c9b7 });
  function draw(b, age) {
    let rubble = blocks.get(b.id);
    if (!rubble) {
      const n = Math.min(160, Math.floor(b.w * b.d * 0.38 + 24));
      rubble = new T.InstancedMesh(brick, mat, n);
      rubble.frustumCulled = false;
      rubble.castShadow = rubble.receiveShadow = true;
      scene.add(rubble);
      blocks.set(b.id, rubble);
    }
    rubble.visible = true;
    if (rubble.userData.done && age > 3) return;
    rubble.userData.done = age > 3;
    for (let i = 0; i < rubble.count; i++) {
      const theta = i * 2.4 + b.id + 0.5 * Math.sin(i * 78.291),
        t = Math.max(0, age - (i % 13) * 0.042);
      const dx = Math.cos(theta),
        dz = Math.sin(theta);
      const k = 0.54 + 0.38 * Math.sin(i * 734.181);
      const size = 0.48 + (0.57 * (i % 5)) / 5;
      const step = Math.min(1, t / 1.26);
      const x = dx * (b.w * 0.45 * k + step),
        z = dz * (b.d * 0.44 * k + step);
      const base = 0.14 + 0.28 * (1 - k) + 0.09 * Math.sin(i * 39);
      const y = Math.max(
        base,
        1.5 + (i % 6) * 0.87 + (i % 5) * 0.7 * t - 5.4 * t * t,
      );
      pose.position.set(x, y, z);
      pose.rotation.set(step * 4 * dz, theta, step * dx * 3);
      pose.scale.set(
        (1.1 + 0.37 * Math.sin(i * 432.2)) * size,
        0.6 * size,
        0.75 * size,
      );
      pose.updateMatrix();
      rubble.setMatrixAt(i, pose.matrix);
    }
    rubble.instanceMatrix.needsUpdate = true;
  }
  return {
    begin() {
      for (const m of blocks.values()) m.visible = false;
    },
    show(b, age, y) {
      draw(b, age);
      const m = blocks.get(b.id);
      m.position.set(b.x, y, b.z);
      m.rotation.y = -b.yaw;
    },
  };
}
