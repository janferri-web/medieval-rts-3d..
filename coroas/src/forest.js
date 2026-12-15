import { brush, saplings } from "./groves.js";
import * as T from "three";
import { CELL } from "./vegetation/GeometryBuilder";
import { SPECIES, generateBroadleaf } from "./vegetation/TreeGenerator";
import { crossTuft, shrubDome } from "./vegetation/PlantGeometry";
import { RNG } from "./utils/random";
import { cell, edge } from "./world";
import { seeThrough } from "./render/occlusion.js";
export function plant(scene, w, bark, atlas) {
  const rng = new RNG(5239);
  const mat = new T.MeshStandardMaterial({
    map: atlas,
    alphaTest: 0.36,
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.9,
    emissive: 0x313721,
    emissiveMap: atlas,
  });
  const cover = new T.MeshBasicMaterial({
    map: atlas,
    color: 0xb1bc7f,
    side: T.DoubleSide,
    alphaTest: 0.38,
  });
  const wood = new T.MeshStandardMaterial({ map: bark, vertexColors: true });
  // Copas e troncos na frente do herói ganham recorte localizado.
  [mat, cover, wood].forEach(seeThrough);
  const pine = SPECIES[0].build(87, 1),
    leaf = SPECIES[3].build(155, 1);
  const terrain = [
    crossTuft(4, 0.65, 0.46, 3, 42),
    crossTuft(7, 0.77, 0.32, 3, 90),
    shrubDome(96, 0.63, 8),
  ];
  const blocks = new Map(),
    targets = [];
  function add(type, x, z, k, width = k) {
    if (type >= 3)
      targets.push({
        type,
        x,
        z,
        k,
        grove:
          type < 5 &&
          w.sites.some(
            (b) => b.type === "madeira" && Math.hypot(x - b.x, z - b.z) < 5,
          ),
      });
    const id = Math.floor(x / 44) + "/" + Math.floor(z / 44) + "/" + type;
    if (!blocks.has(id)) blocks.set(id, { type, list: [] });
    const o = new T.Object3D();
    o.position.set(x, w.h(x, z) - 0.025, z);
    o.scale.set(width, k, width);
    o.rotation.y = rng.range(0, 6.28);
    o.updateMatrix();
    blocks.get(id).list.push(o.matrix);
  }
  for (const t of w.trees) {
    const near = brush.some(
      (b) => (t.x - b.x) ** 2 + (t.z - b.z) ** 2 < 12.5 ** 2,
    );
    const k = rng.range(0.48, 0.82);
    add(
      t.type === "pinheiro" ? 3 : 4,
      t.x,
      t.z,
      near ? k * 0.49 : k,
      near ? k * 0.78 : k,
    );
  }
  for (let b of w.sites)
    if (b.type === "madeira") {
      for (let i = 0; i < 7; i++)
        add(
          i % 2 ? 3 : 4,
          b.x + 3.7 * Math.sin(i * 0.9),
          b.z + 3.7 * Math.cos(i * 0.9),
          rng.range(0.49, 0.76),
        );
    }
  for (let i = 0; i < 12500; i++) {
    const t = w.towns[i % 3],
      x = t.x + rng.range(-118, 118),
      z = t.z + rng.range(-104, 104);
    if (
      w.h(x, z) < 2 ||
      w.road[cell(x, z)] > 60 ||
      w.sites.some((b) => edge(b, { x, z }) < 1)
    )
      continue;
    const kind = rng.next() < 0.1 ? 2 : rng.next() < 0.13 ? 1 : 0;
    for (let j = 0; j < (kind === 2 ? 1 : 4); j++)
      add(
        kind,
        x + rng.range(-1, 1),
        z + rng.range(-1, 1),
        rng.range(0.56, 1.52),
      );
  }
  // Troncos mais curtos e copas ramificadas até perto da base.
  const smallOak = (seed) =>
    generateBroadleaf(
      {
        height: 12,
        stems: [3, 3],
        trunkRadius: 0.23,
        crownStart: 0.24,
        crownRadius: 0.26,
        cells: [CELL.aspen, CELL.birch, CELL.birchB],
        barkTint: [0.72, 0.56, 0.4],
        limbAngle: [0.52, 1.12],
      },
      seed,
      0,
    );
  const crowns = [smallOak(216), smallOak(47), SPECIES[2].build(91, 1)];
  const young = mat.clone();
  young.color.set(0xe3edab);
  young.emissive.set(0x788047);
  young.alphaTest = 0.25;
  for (const p of saplings) {
    const back = p.z < brush[p.field].z;
    const kind = (p.field + p.variant) % 4 === 3 ? 2 : p.variant;
    const k =
      (back ? rng.range(4.6, 5.7) : rng.range(3.45, 4.35)) /
      (kind === 2 ? 3.2 : 12);
    add(5 + kind, p.x, p.z, k, k * (kind === 2 ? 1.2 : rng.range(1.34, 1.52)));
  }
  for (const { type, list } of blocks.values()) {
    const tree = type >= 5 ? crowns[type - 5] : type === 3 ? pine : leaf;
    for (const [g, m] of type < 3
      ? [[terrain[type], cover]]
      : [
          [tree.bark, wood],
          [tree.foliage, type >= 5 ? young : mat],
        ]) {
      const chunks = new T.InstancedMesh(g, m, list.length);
      list.forEach((o, i) => chunks.setMatrixAt(i, o));
      chunks.castShadow = type >= 3;
      chunks.receiveShadow = true;
      scene.add(chunks);
    }
  }
  const sizes = [pine, leaf, ...crowns].map((t) => {
    t.foliage.computeBoundingBox();
    return t.foliage.boundingBox.max.y;
  });
  return targets.map((t) => ({ ...t, height: sizes[t.type - 3] * t.k }));
}
