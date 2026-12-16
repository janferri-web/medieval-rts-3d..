import * as T from "three";
import { flags, cloth, trim } from "./heraldry";
import { seeThrough } from "./render/occlusion.js";
// Coberturas das quatro torres do Salão Real por reino. build() devolve a
// altura do topo, onde fica a bandeira ou o remate.
const ROOFS = [
  {
    tones: [0x2b4784, 0x253d72, 0x33528e, 0x223a68],
    metal: 0xd6ae56,
    rough: 0.55,
    build(tier, cap, metal, wood, stone, c) {
      if (c === 0 || c === 3) {
        tier(9.05, 3.5, 2.3, 0.12, cap, 12);
        tier(7.45, 0.18, 2.32, 2.32, metal, 12);
        return 10.7;
      }
      tier(8.1, 1.5, 2.32, 0.95, cap, 12);
      tier(9.25, 0.9, 0.72, 0.72, stone, 8);
      tier(10.45, 1.6, 0.85, 0.06, cap, 8);
      tier(9.72, 0.1, 0.8, 0.8, metal, 8);
      return 11.1;
    },
  },
  {
    tones: [0x9a5638, 0xa86241, 0x8c4c33, 0xb06c49],
    metal: 0x5f8b78,
    patina: true,
    rough: 0.82,
    build(tier, cap, metal, wood, stone, c) {
      const q = Math.PI / 4;
      if (c === 0 || c === 3) {
        // Pirâmide escalonada: motivo angular do deserto.
        tier(7.75, 0.9, 2.95, 2.3, cap, 4, q);
        tier(8.55, 0.7, 2.1, 1.5, stone, 4, q);
        tier(9.6, 1.5, 1.6, 0.08, cap, 4, q);
        return 10.2;
      }
      const dome = new T.Mesh(
        new T.SphereGeometry(1.95, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        cap,
      );
      dome.scale.y = 0.95;
      dome.position.y = 7.36;
      dome.castShadow = dome.receiveShadow = true;
      tier(7.4, 0.16, 2.08, 2.08, metal, 16).parent.add(dome);
      tier(9.45, 0.5, 0.12, 0.3, metal, 8);
      return 9.6;
    },
  },
  {
    tones: [0x5e1c2b, 0x6b2232, 0x531827, 0x732739],
    metal: 0xc7ccd4,
    rough: 0.66,
    build(tier, cap, metal, wood, stone, c) {
      tier(7.7, 0.7, 2.18, 2.18, wood, 10);
      if (c === 0 || c === 3) {
        // Cobertura de aba larga e agulha íngreme.
        tier(8.4, 0.75, 2.5, 1.55, cap, 10);
        tier(10.35, 3.2, 1.55, 0.06, cap, 10);
        return 11.9;
      }
      tier(9.2, 2.4, 2.35, 0.1, cap, 6);
      tier(8.05, 0.12, 2.37, 2.37, metal, 6);
      return 10.4;
    },
  },
];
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
  // Mosaico da praça do Salão. `o` é o dono (1.20: a praça ocupada ganha
  // a cor e o brasão de quem venceu).
  const floors = [];
  function paint(i, o) {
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
            ? cloth[o]
            : ["#988978", "#b7a892", "#baaf9d", "#a79b85"][(j * 3 + l * 7) % 4];
        ctx.fill();
        ctx.strokeStyle = "#594d41";
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.8;
    ctx.drawImage(flags[o], -114, -139, 228, 298);
    ctx.fillStyle = trim[o];
    for (let l = 0; l < 16; l++) {
      ctx.rotate(Math.PI / 8);
      ctx.fillRect(-7, 402, 14, 14);
    }
    ctx.restore();
  }
  for (const [i, t] of w.towns.entries()) {
    // 2.0 • Em Valdória só o acampamento aliado tem praça de mosaico.
    if (w.map?.roles && i !== w.map.roles.player) continue;
    paint(i, i);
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
    floors[i] = { map, owner: i };
  }
  // Repinta a praça da aldeia i com as cores do dono.
  function claim(i, o) {
    const f = floors[i];
    if (!f || f.owner === o) return;
    paint(i, o);
    const g = f.map.image.getContext("2d");
    g.clearRect(0, 0, 1024, 1024);
    g.drawImage(deck, 0, 0);
    f.map.needsUpdate = true;
    f.owner = o;
  }
  function fortify(group, b, top = 0) {
    const i = b.team,
      hall = b.type === "salao";
    // Torre de defesa: estandarte num canto da plataforma.
    if (b.type === "torre" && top) {
      post(group, i, 1.75, -1.75, 0.58, top);
      return;
    }
    if (!hall) {
      post(group, i, b.w * 0.37, b.d * 0.42, b.type === "casa" ? 0.78 : 1);
      return;
    }
    // Telhados por reino, variados por torre: Aurora em ardósia azul com
    // ouro, Areia em terracota angular com bronze patinado e Falcão em vinho
    // sobre madeira escura com prata. Cada canto tem forma e tom próprios.
    const style = ROOFS[i] || ROOFS[0];
    const finial = seeThrough(
      new T.MeshStandardMaterial({
        color: style.metal,
        metalness: 0.55,
        roughness: style.patina ? 0.62 : 0.38,
      }),
    );
    const wood = seeThrough(
      new T.MeshStandardMaterial({ color: 0x3a2a21, roughness: 0.92 }),
    );
    finial.userData.towerOwned = wood.userData.towerOwned = true;
    let corner = 0;
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const c = corner++;
        const g = new T.Group();
        group.add(g);
        g.position.set(side * (b.w / 2 - 2), 0, end * (b.d / 2 - 2));
        function tier(y, h, r, top, mat, seg = 8, turn = 0) {
          const o = new T.Mesh(new T.CylinderGeometry(top, r, h, seg), mat);
          o.castShadow = o.receiveShadow = true;
          o.position.y = y;
          o.rotation.y = turn;
          g.add(o);
          return o;
        }
        tier(0.5, 1.25, 2.15, 1.84, marble);
        tier(3.6, 5.3, 1.78, 1.64, marble);
        tier(6.2, 0.66, 1.7, 2.1, marble);
        tier(6.6, 0.19, 2.16, 2.16, bronze);
        tier(7, 0.74, 2, 2, marble);
        const cap = seeThrough(
          new T.MeshStandardMaterial({
            color: style.tones[c],
            roughness: style.rough,
          }),
        );
        cap.userData.towerOwned = true;
        const top = style.build(tier, cap, finial, wood, marble, c);
        // Bandeiras só nas torres da diagonal: menos repetição no castelo.
        if (c === 0 || c === 3) post(g, i, 0, 0, 0.96, top);
        else {
          const o = new T.Mesh(new T.OctahedronGeometry(0.26), finial);
          o.scale.y = 1.8;
          o.position.y = top + 0.4;
          g.add(o);
        }
      }
      post(group, i, side * (b.w / 2 - 0.48), 5, 1.2).rotation.y =
        (side * Math.PI) / 2;
      post(group, i, side * (b.w / 2 - 0.48), -5, 1.2).rotation.y =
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
      o.traverse((t) => {
        t.geometry?.dispose();
        if (t.material?.userData.towerOwned) t.material.dispose();
      });
    }
  }
  return { fortify, update, release, claim };
}
