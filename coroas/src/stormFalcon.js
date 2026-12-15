import * as T from "three";
// Silhueta volumétrica de energia. Ombros articulados, penas em leque e mergulho.
export function stormFalcon(scene, w) {
  const root = new T.Group(),
    body = new T.Group(),
    wings = [];
  scene.add(root);
  root.add(body);
  root.visible = false;
  const blue = 0x1766df,
    cyan = 0x49dbff,
    ice = 0xd5ffff;
  const mats = [blue, cyan, ice, 0x15399e, 0xffcb67].map(
    (color) =>
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
  );
  const gem = new T.OctahedronGeometry(1);
  function piece(parent, xyz, sc, material, angle = 0) {
    const obj = new T.Mesh(gem, mats[material]);
    obj.position.set(...xyz);
    obj.scale.set(...sc);
    obj.rotation.y = angle;
    parent.add(obj);
    return obj;
  }
  piece(body, [0, 0, 0], [1.26, 0.96, 2.9], 0);
  piece(body, [0, 0.58, 0.9], [0.84, 0.72, 2.06], 1);
  piece(body, [0, 0.58, 2.57], [0.94, 0.92, 1.15], 2);
  const beak = piece(body, [0, 0.28, 3.39], [0.48, 0.44, 0.93], 4);
  beak.rotation.x = 0.27;
  for (const sign of [-1, 1]) {
    piece(body, [sign * 0.51, 0.81, 3.03], [0.32, 0.12, 0.35], 3, sign * 0.35);
    piece(body, [sign * 0.7, 0.88, 2.23], [0.24, 0.23, 1.45], 1, -sign * 0.42);
    const shoulder = new T.Group();
    shoulder.position.set(sign * 0.8, 0.21, 0.22);
    body.add(shoulder);
    wings.push({ sign, shoulder });
    piece(shoulder, [sign * 2, 0, 0.52], [2.7, 0.38, 1.61], 1, -sign * 0.19);
    piece(
      shoulder,
      [sign * 2.48, 0.25, 1.2],
      [2.9, 0.19, 0.5],
      2,
      -sign * 0.16,
    );
    for (let j = 0; j < 7; j++) {
      const seg = piece(
        shoulder,
        [sign * (5.75 - j * 0.59), 0.05 * j, 0.74 - j * 0.44],
        [3.65 - 0.26 * j, 0.24, 0.53],
        j % 3 === 0 ? 2 : j % 2 ? 0 : 1,
        sign * (0.18 + j * 0.155),
      );
      seg.rotation.z = sign * (0.12 - j * 0.026);
    }
    for (let j = 0; j < 3; j++)
      piece(
        body,
        [sign * (0.2 + j * 0.42), 0, -2.78],
        [0.32, 0.2, 2.1 - j * 0.3],
        j % 2 ? 1 : 0,
        -sign * j * 0.2,
      );
  }
  return (s, t, vision) => {
    const fx = s.magic?.find(
      (e) => e.sealMode && e.key === "rain" && t >= e.born && t < e.at + 0.12,
    );
    root.visible = !!fx && (fx.team === s.player || vision.visible(fx.end));
    if (!root.visible) return;
    const k = Math.min(1, (t - fx.born) / fx.delay),
      dive = k ** 3;
    const z = fx.dz || (!fx.dx ? 1 : 0);
    const d = (1 - dive) * 4.4;
    root.position.set(
      fx.end.x - fx.dx * d,
      w.h(fx.end.x, fx.end.z) + 1.3 + 6 * (1 - dive),
      fx.end.z - z * d,
    );
    root.rotation.y = Math.atan2(fx.dx, z);
    body.rotation.x = 0.16 + 0.78 * dive;
    for (const { sign, shoulder } of wings) {
      shoulder.rotation.z =
        sign * (0.11 + Math.sin(2 * Math.PI * k) * 0.48 + 0.64 * dive);
      shoulder.rotation.y = sign * 0.7 * dive;
    }
    root.scale.setScalar(
      (fx.evolved ? 0.82 : 0.69) * (0.3 + Math.min(0.7, k * 2.5) - 0.35 * dive),
    );
    for (const m of mats)
      m.opacity =
        Math.min(1, k * 7) *
        Math.max(0, Math.min(0.74, (fx.at + 0.12 - t) * 5));
  };
}
