import * as T from "three";
import { towers } from "./world.js";
import { flags, cloth } from "./heraldry.js";
import { captureTime } from "./conquest.js";
import { seeThrough } from "./render/occlusion.js";
// As torres ocupam os mesmos discos bloqueados pela malha de caminhos.
// A praça entre as torres é totalmente transitável.
export function fortress(scene, w, stone, ring) {
  const root = new T.Group();
  scene.add(root);
  const gold = new T.MeshStandardMaterial({
    color: 0xd7ae56,
    metalness: 0.48,
    roughness: 0.46,
  });
  const rim = new T.MeshStandardMaterial({ color: 0x9d9980 });
  const shade = new T.MeshStandardMaterial({ color: 0x24252a });
  const blocks = new T.MeshStandardMaterial({ map: stone, color: 0xd0c7ae });
  const roof = new T.MeshStandardMaterial({ color: 0x315364 });
  [gold, rim, shade, blocks, roof].forEach(seeThrough);
  const cube = new T.BoxGeometry(1, 1, 1);
  function obj(parent, geo, mat, x, y, z) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const sheets = flags.map((canvas) => {
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  });
  const banner = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    alphaTest: 0.4,
  });
  const pennants = [];
  for (const p of towers) {
    const a = new T.Group();
    root.add(a);
    a.position.set(p.x, w.h(p.x, p.z) - 0.2, p.z);
    function cylinder(r, b, h, y, m) {
      return obj(
        a,
        new T.CylinderGeometry(r, b, h, y > 8 ? 10 : 16),
        m,
        0,
        y,
        0,
      );
    }
    cylinder(2.65, 2.85, 1, 0.5, rim);
    cylinder(2.25, 2.6, 5.3, 3.6, blocks);
    cylinder(2.67, 2.26, 0.66, 6.35, rim);
    cylinder(2.68, 2.68, 0.25, 6.75, shade);
    cylinder(2.7, 2.65, 0.14, 6.96, gold);
    cylinder(1.68, 1.68, 1.6, 7.6, blocks);
    cylinder(0.15, 2.1, 2.6, 9.58, roof);
    cylinder(0.07, 0.09, 3.15, 11.95, gold);
    obj(a, new T.SphereGeometry(0.19, 8, 6), gold, 0, 13.54, 0);
    for (let j = 0; j < 10; j++) {
      const r = (j * Math.PI) / 5;
      const part = (m, d, y, x, h, z) => {
        const u = obj(a, cube, m, Math.sin(r) * d, y, Math.cos(r) * d);
        u.rotation.y = r;
        u.scale.set(x, h, z);
      };
      part(rim, 2.32, 7.34, 0.9, 0.7, 0.64);
      if (j % 2 === 0) part(shade, 2.39, 4.4, 0.35, 1.43, 0.17);
    }
    const clothGeo = new T.PlaneGeometry(3.4, 2.12, 10, 2);
    const flag = obj(a, clothGeo, banner, 0, 12.25, 0);
    clothGeo.translate(1.7, 0, 0);
    pennants.push(flag);
  }
  const plate = new T.MeshBasicMaterial({
    color: 0xf8ce72,
    transparent: true,
    opacity: 0.75,
  });
  const progress = obj(
    root,
    new T.RingGeometry(12.7, 13.34, 100).rotateX(-Math.PI / 2),
    plate,
    0,
    w.h(0, 0) + 0.24,
    0,
  );
  progress.castShadow = false;
  const tickMat = new T.MeshBasicMaterial({ color: 0xe3c173 });
  for (let i = 0; i < 24; i++) {
    let a = (i * Math.PI) / 12;
    const x = 13.6 * Math.sin(a),
      z = 13.6 * Math.cos(a);
    const tick = obj(root, cube, tickMat, x, w.h(x, z) + 0.16, z);
    tick.scale.set(0.2, 0.08, i % 6 === 0 ? 1.55 : 0.64);
    tick.rotation.y = a;
    tick.castShadow = false;
  }
  let owner = -2;
  return (s, t) => {
    const f = s.fort;
    if (f.owner !== owner) {
      owner = f.owner;
      banner.map = sheets[owner] || null;
      banner.color.set(owner < 0 ? 0xe5c781 : 0xffffff);
      banner.needsUpdate = true;
      roof.color.set(cloth[owner] || 0x315364);
      ring.material.color.set(
        owner < 0 ? 0xffdf8f : ["#59ceff", "#ff8f43", "#fc548d"][owner],
      );
    }
    progress.visible = f.progress > 0;
    progress.geometry.setDrawRange(
      0,
      6 * Math.floor((100 * f.progress) / captureTime),
    );
    plate.color.set(
      f.contested
        ? "#ffe6b7"
        : ["#59ceff", "#ff8f43", "#fc548d"][f.challenger] || "#ffdf8f",
    );
    for (const flag of pennants) {
      const a = flag.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i);
        a.setZ(i, 0.085 * x * Math.sin(3 * x - 3.8 * t));
      }
      a.needsUpdate = true;
    }
  };
}
