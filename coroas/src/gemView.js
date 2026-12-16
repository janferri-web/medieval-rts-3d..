import * as T from "three";
import { GEMAS as G } from "./config/melhorias.js";
import { onGround } from "./gems.js";

// Coroa, cintura e pavilhão com faces de luz alternadas. Mesma malha
// durante a partida inteira, inclusive quando o portador deixa a pedra cair.
function jewel(i) {
  const cuts = [8, 6, 10][i],
    color = new T.Color(G.tipos[i].cor);
  const vertices = [],
    colors = [];
  function facet(a, b, c, light) {
    const shade = color.clone().multiplyScalar(light);
    if (light > 1) shade.lerp(new T.Color(0xffffff), 0.36);
    vertices.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) colors.push(...shade.toArray());
  }
  const ring = (n, r, y) => {
    const a = ((n + 0.5) * Math.PI * 2) / cuts;
    const shape = (x) =>
      i === 0 ? Math.sign(x) * Math.pow(Math.abs(x), 0.48) : x;
    return [
      shape(Math.sin(a)) * r * (i === 0 ? 0.73 : 1),
      y,
      shape(Math.cos(a)) * r,
    ];
  };
  for (let n = 0; n < cuts; n++) {
    const a = ring(n, 0.58, 0.68),
      b = ring(n + 1, 0.58, 0.68),
      c = ring(n, 1, 0.15),
      d = ring(n + 1, 1, 0.15);
    facet([0, 0.68, 0], a, b, 1.2);
    facet(a, c, d, n % 2 ? 0.34 : 0.93);
    facet(a, d, b, n % 3 ? 0.75 : 1.35);
    facet(c, [0, -1, 0], d, n % 2 ? 0.62 : 0.18);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.18,
      metalness: 0.23,
      emissive: color,
      emissiveIntensity: 0.13,
      side: T.DoubleSide,
    }),
  );
  mesh.scale.setScalar(1.48);
  mesh.visible = false;
  return mesh;
}
export function gemView(w, scene, vision, project, ctx) {
  const models = G.tipos.map((_, i) => jewel(i));
  scene.add(...models);
  return (s, t, intro) => {
    for (const g of s.gems || []) {
      const o = models[g.i];
      o.visible = !intro && onGround(g) && vision.visible(g);
      if (!o.visible) continue;
      const lift = 2.15 + 0.18 * Math.sin(2 * t + g.i);
      o.position.set(g.x, w.h(g.x, g.z) + lift, g.z);
      o.rotation.set(0.21, t * 0.56 + g.i, 0.16);
      const p = project(g, lift + 1.13);
      if (!p.visible) continue;
      ctx.save();
      ctx.translate(p.x + 2, p.z);
      const size = 2.8 + 2 * Math.sin(t * 3 + g.i);
      ctx.fillStyle = "#fffff5";
      ctx.shadowColor = G.tipos[g.i].cor;
      ctx.shadowBlur = 7;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4,
          r = k % 2 ? size * 0.24 : size;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.4);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  };
}
