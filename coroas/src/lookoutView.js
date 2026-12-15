import * as T from "three";
import { lookouts } from "./world.js";
import { flags, cloth } from "./heraldry.js";
import { seeThrough } from "./render/occlusion.js";
import { RECONHECIMENTO as R } from "./config/melhorias.js";
// Torres de observação (melhoria 5): pedra escura, telhado na cor do dono e
// bandeira. O anel no chão mostra a área e o progresso da captura. Fora da
// visão do jogador fica o último dono visto (sem vazar informação).
const tint = ["#59ceff", "#ff8f43", "#fc548d"];
export function lookoutTowers(scene, w, stone) {
  const root = new T.Group();
  scene.add(root);
  const blocks = new T.MeshStandardMaterial({ map: stone, color: 0xb3a88f });
  const rim = new T.MeshStandardMaterial({ color: 0x8a8573 });
  const wood = new T.MeshStandardMaterial({ color: 0x5b3a22 });
  const shade = new T.MeshStandardMaterial({ color: 0x23231f });
  [blocks, rim, wood, shade].forEach(seeThrough);
  const sheets = flags.map((canvas) => {
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  });
  const cube = new T.BoxGeometry(1, 1, 1);
  const towers = lookouts.map((p) => {
    const g = new T.Group();
    root.add(g);
    g.position.set(p.x, w.h(p.x, p.z) - 0.15, p.z);
    const add = (geo, mat, x, y, z) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const cyl = (r, b, h, y, mat, n = 12) =>
      add(new T.CylinderGeometry(r, b, h, n), mat, 0, y, 0);
    cyl(2.2, 2.45, 0.8, 0.4, rim);
    cyl(1.55, 1.9, 6.4, 4.0, blocks);
    cyl(2.15, 1.6, 0.5, 7.45, rim);
    cyl(2.2, 2.2, 0.18, 7.78, shade);
    // Ameias e janelas estreitas.
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      const m = add(cube, rim, Math.sin(a) * 1.95, 8.2, Math.cos(a) * 1.95);
      m.rotation.y = a;
      m.scale.set(0.7, 0.7, 0.45);
      if (j % 2 === 0) {
        const win = add(cube, shade, Math.sin(a) * 1.72, 5.2, Math.cos(a) * 1.72);
        win.rotation.y = a;
        win.scale.set(0.28, 1.0, 0.12);
      }
    }
    // Telhado de madeira sobre quatro esteios.
    for (let j = 0; j < 4; j++) {
      const a = Math.PI / 4 + (j * Math.PI) / 2;
      const post = add(cube, wood, Math.sin(a) * 1.4, 9.0, Math.cos(a) * 1.4);
      post.scale.set(0.18, 1.8, 0.18);
    }
    const roofMat = new T.MeshStandardMaterial({ color: 0x6d6350 });
    seeThrough(roofMat);
    add(new T.ConeGeometry(2.3, 1.9, 8), roofMat, 0, 10.85, 0);
    add(new T.CylinderGeometry(0.05, 0.06, 2.4, 6), wood, 0, 12.6, 0);
    const banner = new T.MeshStandardMaterial({
      side: T.DoubleSide,
      alphaTest: 0.4,
    });
    const clothGeo = new T.PlaneGeometry(2.2, 1.4, 8, 2);
    clothGeo.translate(1.1, 0, 0);
    const flag = add(clothGeo, banner, 0, 13.1, 0);
    flag.castShadow = false;
    // Área de captura: borda discreta no chão e progresso por cima.
    const plate = new T.MeshBasicMaterial({
      color: 0xffdf8f,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const ringGeo = new T.RingGeometry(R.torreArea - 0.3, R.torreArea, 72).rotateX(-Math.PI / 2);
    const edge = new T.Mesh(
      ringGeo,
      new T.MeshBasicMaterial({ color: 0xe8d6a0, transparent: true, opacity: 0.16, depthWrite: false }),
    );
    edge.position.y = 0.32;
    g.add(edge);
    const progress = new T.Mesh(
      new T.RingGeometry(R.torreArea - 0.55, R.torreArea + 0.1, 72).rotateX(-Math.PI / 2),
      plate,
    );
    progress.position.y = 0.36;
    g.add(progress);
    return { g, flag, banner, roofMat, plate, progress, shown: -2 };
  });
  return (s, t, seen) => {
    (s.lookouts || []).forEach((l, i) => {
      const v = towers[i];
      if (!v) return;
      if (seen(l)) v.known = l.owner;
      const owner = v.known ?? -1;
      if (owner !== v.shown) {
        v.shown = owner;
        v.banner.map = sheets[owner] || null;
        v.banner.color.set(owner < 0 ? 0xd9cfae : 0xffffff);
        v.banner.needsUpdate = true;
        v.roofMat.color.set(owner < 0 ? 0x6d6350 : cloth[owner] || 0x6d6350);
      }
      const live = seen(l) && l.claim > 0;
      v.progress.visible = live || (seen(l) && l.contested);
      v.progress.geometry.setDrawRange(
        0,
        6 * Math.max(1, Math.floor((72 * (l.contested ? 1 : l.claim / R.torreCaptura)))),
      );
      v.plate.color.set(l.contested ? "#ffe6b7" : tint[l.claimer] || "#ffdf8f");
      v.plate.opacity = l.contested ? 0.35 + 0.2 * Math.sin(t * 8) : 0.6;
      const a = v.flag.geometry.attributes.position;
      for (let k = 0; k < a.count; k++) {
        const x = a.getX(k);
        a.setZ(k, 0.08 * x * Math.sin(3 * x - 3.6 * t + i));
      }
      a.needsUpdate = true;
    });
  };
}
