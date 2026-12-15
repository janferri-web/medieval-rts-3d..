import * as T from "three";
// As três relíquias iniciais têm silhuetas distintas e um pedestal comum.
export function relics(scene, w) {
  const metal = new T.MeshStandardMaterial({
    color: 0xffce70,
    roughness: 0.36,
    metalness: 0.55,
  });
  const stone = new T.MeshStandardMaterial({
    color: 0x555249,
    roughness: 0.85,
  });
  const colors = [0x38e6a0, 0xffaa36, 0x5dd8ff, 0xb6a3ff, 0x78ebea, 0xff7048];
  const all = colors.map((color, i) => {
    const root = new T.Group(),
      charm = new T.Group();
    scene.add(root);
    root.add(charm);
    const jewel = new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.48,
      metalness: 0.23,
      roughness: 0.18,
    });
    function part(obj, g, m, y) {
      const o = new T.Mesh(g, m);
      o.position.y = y;
      o.castShadow = true;
      obj.add(o);
      return o;
    }
    for (let j = 0; j < 3; j++)
      part(
        root,
        new T.CylinderGeometry(1.65 - j * 0.22, 1.8 - j * 0.2, 0.32, 8),
        j === 1 ? metal : stone,
        0.18 + j * 0.32,
      );
    const rim = (r, y, m = metal) =>
      part(charm, new T.TorusGeometry(r, 0.09, 6, 24), m, y);
    if (i === 0) {
      part(charm, new T.SphereGeometry(0.72, 16, 12), jewel, -0.25);
      part(charm, new T.CylinderGeometry(0.24, 0.29, 0.52, 10), jewel, 0.42);
      part(charm, new T.CylinderGeometry(0.36, 0.36, 0.19, 10), metal, 0.79);
      rim(0.67, -0.46).rotation.x = Math.PI / 2;
    } else if (i === 1) {
      for (const dir of [-1, 1]) {
        const cone = part(
          charm,
          new T.CylinderGeometry(0.6, 0.07, 0.84, 8),
          jewel,
          0.42 * dir,
        );
        if (dir === -1) cone.rotation.z = Math.PI;
        part(
          charm,
          new T.CylinderGeometry(0.78, 0.78, 0.18, 10),
          metal,
          0.91 * dir,
        );
        part(
          charm,
          new T.CylinderGeometry(0.06, 0.06, 1.8, 6),
          metal,
          0,
        ).position.x = dir * 0.66;
      }
    } else {
      part(charm, new T.OctahedronGeometry(0.7), jewel, 0);
      rim(1, 0);
      rim(1.06, 0, i === 2 ? jewel : metal).rotation.y = Math.PI / 2;
    }
    return { root, charm };
  });
  return (s, t, intro, vision) => {
    all.forEach(({ root, charm }, i) => {
      const e = s.events?.[i];
      root.visible =
        !!e && !intro && e.owner < 0 && !(e.guard?.hp > 0) && vision.visible(e);
      if (!root.visible) return;
      root.position.set(e.x, w.h(e.x, e.z), e.z);
      charm.position.y = 2.4 + 0.15 * Math.sin(t * 2.6 + i);
      charm.rotation.y = t * 1.5 + i;
    });
  };
}
