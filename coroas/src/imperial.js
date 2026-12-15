import * as T from "three";
import { flags, cloth, trim } from "./heraldry";
import { seeThrough } from "./render/occlusion.js";
export function imperial(scene, w, stone) {
  const standards = flags.map((c) => {
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return new T.MeshStandardMaterial({
      map,
      side: T.DoubleSide,
      alphaTest: 0.45,
      roughness: 0.92,
    });
  });
  const bronze = new T.MeshStandardMaterial({
    color: 0xd6a24f,
    metalness: 0.44,
    roughness: 0.42,
  });
  const pole = new T.MeshStandardMaterial({ color: 0x664127 });
  const waves = [];
  function post(group, i, x, z, k = 1, base = 0) {
    const g = new T.Group();
    g.position.set(x, base, z);
    g.scale.setScalar(k);
    group.add(g);
    const rod = new T.Mesh(new T.CylinderGeometry(0.064, 0.1, 5.8, 8), pole);
    rod.position.y = 2.9;
    const bar = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 2.5, 8), bronze);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 5.45;
    const jewel = new T.Mesh(new T.OctahedronGeometry(0.23), bronze);
    jewel.scale.y = 1.7;
    jewel.position.y = 5.92;
    const flag = new T.Mesh(
      new T.PlaneGeometry(2.12, 2.82, 8, 10),
      standards[i],
    );
    flag.castShadow = true;
    flag.position.set(0, 4.07, 0.13);
    waves.push([flag, x + z]);
    g.add(rod, bar, jewel, flag);
    return g;
  }
  const marble = new T.MeshStandardMaterial({ map: stone, color: 0xc0b89f });
  [bronze, pole, marble].forEach(seeThrough);
  const deck = document.createElement("canvas");
  deck.width = deck.height = 1024;
  const ctx = deck.getContext("2d");
  for (const [i, t] of w.towns.entries()) {
    ctx.clearRect(0, 0, 1024, 1024);
    ctx.save();
    ctx.translate(512, 512);
    for (let j = 0; j < 13; j++) {
      const n = 8 + j * 5;
      for (let l = 0; l < n; l++) {
        let a = (2 * Math.PI * l) / n,
          b = (2 * Math.PI * (l + 1)) / n;
        ctx.beginPath();
        ctx.arc(0, 0, j * 39 + 39, a, b);
        ctx.arc(0, 0, j * 39, b, a, true);
        ctx.closePath();
        ctx.fillStyle = [11, 4].includes(j)
          ? "#b69756"
          : j === 10
            ? cloth[i]
            : ["#988978", "#b7a892", "#baaf9d", "#a79b85"][(j * 3 + l * 7) % 4];
        ctx.fill();
        ctx.strokeStyle = "#594d41";
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.8;
    ctx.drawImage(flags[i], -114, -139, 228, 298);
    ctx.fillStyle = trim[i];
    for (let l = 0; l < 16; l++) {
      ctx.rotate(Math.PI / 8);
      ctx.fillRect(-7, 402, 14, 14);
    }
    ctx.restore();
    const map = new T.CanvasTexture(
      Object.assign(document.createElement("canvas"), {
        width: 1024,
        height: 1024,
      }),
    );
    map.image.getContext("2d").drawImage(deck, 0, 0);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const geo = new T.PlaneGeometry(19, 19, 36, 36).rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let j = 0; j < p.count; j++)
      p.setY(j, w.h(t.x + p.getX(j), t.z + p.getZ(j)) + 0.055);
    const floor = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ map, alphaTest: 0.45, roughness: 1 }),
    );
    floor.position.set(t.x, 0, t.z);
    floor.receiveShadow = true;
    scene.add(floor);
  }
  function fortify(group, b) {
    const i = b.team,
      hall = b.type === "salao";
    if (!hall) {
      post(group, i, b.w * 0.37, b.d * 0.42, b.type === "casa" ? 0.78 : 1);
      return;
    }
    const cap = seeThrough(
      new T.MeshStandardMaterial({ color: cloth[i], roughness: 0.6 }),
    );
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const g = new T.Group();
        group.add(g);
        g.position.set(side * (b.w / 2 - 2), 0, end * (b.d / 2 - 2));
        function tier(y, h, r, top, mat) {
          const o = new T.Mesh(new T.CylinderGeometry(top, r, h, 8), mat);
          o.castShadow = o.receiveShadow = true;
          o.position.y = y;
          g.add(o);
        }
        tier(0.5, 1.25, 2.15, 1.84, marble);
        tier(3.6, 5.3, 1.78, 1.64, marble);
        tier(6.2, 0.66, 1.7, 2.1, marble);
        tier(6.6, 0.19, 2.16, 2.16, bronze);
        tier(7, 0.74, 2, 2, marble);
        tier(8.64, 2.7, 2.35, 0.17, cap);
        tier(10, 0.46, 0.25, 0.08, bronze);
        post(g, i, 0, 0, 0.96, 9.8);
      }
      post(group, i, side * (b.w / 2 - 0.48), 5, 1.39).rotation.y =
        (side * Math.PI) / 2;
      post(group, i, side * (b.w / 2 - 0.48), -5, 1.39).rotation.y =
        (side * Math.PI) / 2;
    }
  }
  let wind = 0;
  function update(dt) {
    wind += dt * 3.2;
    for (const [o, offset] of waves) {
      if (!o.parent.parent.visible) continue;
      const p = o.geometry.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const v = (1.41 - p.getY(j)) / 2.82;
        p.setZ(
          j,
          v * (0.29 + 0.18 * Math.sin(p.getX(j) * 4 + wind + offset + v * 3)),
        );
      }
      p.needsUpdate = true;
    }
  }
  function release(group) {
    const owned = new Set();
    group.traverse((o) => owned.add(o));
    for (let i = waves.length - 1; i >= 0; i--)
      if (owned.has(waves[i][0])) waves.splice(i, 1);
    for (const o of group.children.slice(1)) {
      if (o.isMesh) o.material.dispose();
      o.traverse((t) => t.geometry?.dispose());
    }
  }
  return { fortify, update, release };
}
