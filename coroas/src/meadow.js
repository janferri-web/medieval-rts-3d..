import * as T from "three";
import { RNG } from "./utils/random";
import { crossTuft, shrubDome } from "./vegetation/PlantGeometry";
import { CELL } from "./vegetation/GeometryBuilder";
import { cell } from "./world.js";
import {
  brush,
  halfLength,
  halfWidth,
  fieldPoint,
  saplings,
} from "./groves.js";

// Uma touceira compartilhada por instâncias. A largura, a curvatura e a cor
// variam da raiz à ponta, inclusive quando vista de cima.
function grassClump() {
  const rng = new RNG(7802),
    pos = [],
    colors = [],
    indices = [];
  for (let blade = 0; blade < 17; blade++) {
    const a = blade * 2.4,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const spread = rng.range(0.04, 0.31),
      bend = rng.range(0.14, 0.72);
    const h = rng.range(1.38, 2.28) - 0.44 * bend;
    const width = rng.range(0.026, 0.066),
      twist = rng.range(-1.2, 1.2);
    const tone = rng.range(0.72, 1.19);
    for (let k = 0; k <= 3; k++) {
      const f = k / 3,
        angle = a + twist * f;
      const side = width * (1 - f * f),
        d = spread + bend * f * f;
      const y = f * h - Math.max(0, f - 0.6) ** 2 * bend * 1.9;
      const color = new T.Color(0x253116)
        .lerp(new T.Color(0x97b54a), f * f)
        .multiplyScalar(tone);
      const start = pos.length / 3;
      for (const sign of [-1, 1]) {
        pos.push(
          dx * d + sign * side * Math.sin(angle),
          y,
          dz * d - sign * side * Math.cos(angle),
        );
        colors.push(color.r, color.g, color.b);
      }
      if (k) {
        indices.push(start - 2, start - 1, start);
        if (k < 3) indices.push(start, start - 1, start + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return g;
}

function sway(mat, clock) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.meadowTime = clock;
    shader.vertexShader =
      "uniform float meadowTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      vec3 base=instanceMatrix[3].xyz;
      float ripple=sin(dot(base.xz,vec2(.81,.45))-2.3*meadowTime)
          +.38*sin(dot(base.xz,vec2(1.8,-.91))-3.8*meadowTime);
      float lean=max(0.,position.y);
      transformed.xz+=vec2(.032,.017)*lean*lean*ripple*mat2(instanceMatrix);`,
      );
  };
  mat.customProgramCacheKey = () => "meadow-sway";
  return mat;
}
// Guarda uma folga para a largura das folhas e a inclinação ao vento.
// A máscara original da estrada continua intacta.
function clearOfRoad(w, x, z) {
  for (let i = Math.floor(x - 2); i <= x + 2; i++)
    for (let j = Math.floor(z - 2); j <= z + 2; j++)
      if ((i - x) ** 2 + (j - z) ** 2 <= 4 && w.road[cell(i, j)] > 0)
        return false;
  return true;
}
export function plantBrush(scene, w, atlas) {
  const rng = new RNG(7352),
    clock = { value: 0 };
  const blades = sway(
    new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }),
    clock,
  );
  const stalks = sway(
    new T.MeshBasicMaterial({
      map: atlas,
      side: T.DoubleSide,
      vertexColors: true,
      alphaTest: 0.32,
    }),
    clock,
  );
  const grass = grassClump();
  const layers = [
    [grass, blades, 405],
    [crossTuft(CELL.grassTall, 1.85, 2.36, 3, 332), stalks, 224],
    [crossTuft(CELL.grassSeed, 1.63, 2.65, 3, 158), stalks, 156],
    [crossTuft(CELL.wildflowers, 1.1, 0.92, 3, 177), stalks, 45],
    [crossTuft(CELL.fern, 1.9, 1.21, 3, 29), stalks, 47],
    [shrubDome(245, 1, 15), stalks, 12],
    [crossTuft(CELL.grassSeed, 1.13, 0.89, 3, 57), stalks, 132],
    [crossTuft(CELL.fireweed, 0.85, 1.2, 3, 86), stalks, 23],
  ];
  const o = new T.Object3D(),
    patches = [];
  // Chão da moita de emboscada: terra pisada e sombra densa sob o capim alto,
  // para que ela se distinga do capim decorativo mesmo de longe.
  const bed = document.createElement("canvas");
  bed.width = bed.height = 128;
  const bctx = bed.getContext("2d"),
    grad = bctx.createRadialGradient(64, 64, 10, 64, 64, 64);
  grad.addColorStop(0, "rgba(38,46,22,0.72)");
  grad.addColorStop(0.72, "rgba(52,56,26,0.6)");
  grad.addColorStop(0.9, "rgba(70,60,30,0.32)");
  grad.addColorStop(1, "rgba(70,60,30,0)");
  bctx.fillStyle = grad;
  bctx.fillRect(0, 0, 128, 128);
  const bedMat = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(bed),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  bedMat.map.colorSpace = T.SRGBColorSpace;
  const tint = new T.Color(0.86, 0.9, 0.78);
  for (const b of brush) {
    const group = new T.Group();
    group.visible = false;
    patches.push(group);
    scene.add(group);
    const ring = new T.RingGeometry(0.0001, 1, 40, 5);
    const pos = ring.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const u = pos.getX(j) * 1.12,
        v = pos.getY(j) * 1.12;
      const q = fieldPoint(b, halfWidth * u, halfLength * v);
      pos.setXYZ(j, q.x, w.h(q.x, q.z) + 0.05, q.z);
    }
    ring.computeBoundingSphere();
    const floor = new T.Mesh(ring, bedMat);
    floor.renderOrder = -1;
    group.add(floor);
    const trunks = saplings.filter((p) => p.field === b.id);
    for (const [layer, [g, mat, fullCount]] of layers.entries()) {
      if (layer === 5 && !trunks.length) continue;
      const count = layer === 5 ? fullCount : Math.ceil(fullCount * 0.51);
      const mesh = new T.InstancedMesh(g, mat, count);
      let placed = 0;
      for (let i = 0; i < count; i++) {
        const a =
          layer === 7
            ? b.id + Math.floor(i / 5) * 2.4 + rng.range(-0.1, 0.1)
            : rng.next() * Math.PI * 2;
        const fringe = layer >= 3;
        const edge =
          1 + 0.046 * Math.sin(5 * a + b.id) + 0.032 * Math.sin(9 * a);
        const r = fringe
          ? edge + rng.range(-0.15, layer === 6 ? 0.26 : 0.12)
          : edge * Math.sqrt(rng.next());
        const offset = rng.range(0.52, 1.81);
        const { x, z } =
          layer === 5
            ? {
                x: trunks[i % 2].x + offset * Math.cos(a),
                z: trunks[i % 2].z + offset * Math.sin(a),
              }
            : fieldPoint(
                b,
                halfWidth * r * Math.cos(a),
                halfLength * r * Math.sin(a),
              );
        if (!clearOfRoad(w, x, z)) continue;
        const patch =
          0.5 +
          0.25 * Math.sin(0.88 * x + z * 0.34) +
          0.25 * Math.sin(z * 1.6 - x * 0.46);
        const spread = rng.range(0.8, 1.16);
        // Uma faixa mais baixa na área das formações deixa os rostos à vista.
        const height = fringe
          ? spread
          : (0.72 + T.MathUtils.smoothstep(r, 0.43, 0.8) * 0.34) *
            (1 - 0.31 * T.MathUtils.smoothstep(r, 0.86, 1.06)) *
            (0.83 + 0.31 * patch) *
            rng.range(0.87, 1.14);
        o.position.set(x, w.h(x, z) - 0.065, z);
        o.rotation.y = rng.next() * 6.28;
        o.scale.set(spread, height, spread);
        o.updateMatrix();
        mesh.setMatrixAt(placed, o.matrix);
        const color =
          layer === 0
            ? new T.Color(0xbfd890).lerp(new T.Color(0xffda82), patch)
            : new T.Color(0xdcf6ae).lerp(new T.Color(0xffedb6), patch);
        mesh.setColorAt(
          placed++,
          color.multiplyScalar(rng.range(0.93, 1.44)).multiply(tint),
        );
      }
      mesh.count = placed;
      group.add(mesh);
    }
  }
  let current;
  return (t, s) => {
    if (current !== s.fieldIds) {
      current = s.fieldIds;
      patches.forEach((group, id) => (group.visible = current.includes(id)));
    }
    clock.value = t;
  };
}
