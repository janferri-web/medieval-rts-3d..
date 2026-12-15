import assert from "node:assert/strict";
import * as T from "three";
import { NodeIO } from "@gltf-transform/core";
import { fileURLToPath } from "node:url";
import { rigVarkor } from "../src/varkor.js";

const doc = await new NodeIO().read(
  fileURLToPath(new URL("../src/encounters/varkor.glb", import.meta.url)),
);
const dragon = doc
  .getRoot()
  .listNodes()
  .find((n) => n.getName() === "Varkor");
const prim = dragon.getMesh().listPrimitives()[0];
const geo = new T.BufferGeometry();
geo.setAttribute(
  "position",
  new T.BufferAttribute(prim.getAttribute("POSITION").getArray(), 3),
);
const mesh = new T.Mesh(geo, new T.MeshStandardMaterial());
mesh.matrixWorld.fromArray(dragon.getWorldMatrix());
const { body, mouth, pose } = rigVarkor(mesh);
const { position, skinWeight, skinIndex } = body.geometry.attributes;
const feet = [];
const p = new T.Vector3();
let wing = 0;
for (let i = 0; i < position.count; i++) {
  let sum = 0;
  for (let j = 0; j < 4; j++) {
    const weight = skinWeight.getComponent(i, j);
    assert(
      weight >= 0 &&
        weight <= 1 &&
        skinIndex.getComponent(i, j) < body.skeleton.bones.length,
    );
    sum += weight;
  }
  assert(Math.abs(sum - 1) < 0.00001);
  if (position.getY(i) < 0.08) feet.push(i);
  if (position.getX(i) > position.getX(wing)) wing = i;
}
assert(feet.length > 0);
function at(g, t) {
  pose(g, t);
  body.updateMatrixWorld(true);
  for (const i of feet) {
    body.getVertexPosition(i, p);
    assert(
      p.distanceTo(new T.Vector3().fromBufferAttribute(position, i)) < 0.001,
    );
  }
  const point = mouth.getWorldPosition(new T.Vector3());
  assert(point.toArray().every(Number.isFinite));
  return { y: point.y, z: point.z, wing: body.getVertexPosition(wing, p).y };
}
const wait = at({ hp: 840 }, 0);
const bite = at({ hp: 750, bite: 1 }, 1.5);
const charge = at({ hp: 460, cast: { at: 6 } }, 5.5);
const fire = at({ hp: 370, blast: { at: 6 } }, 6);
assert(bite.y < wait.y - 1 && bite.z > wait.z);
assert(charge.y > fire.y + 1 && charge.wing > wait.wing);
for (let i = 0; i < 96; i++)
  at({ hp: 300, angry: true, roar: 0, blast: { at: 2 }, hurt: 1 }, i / 30);
pose({ hp: 0, since: 2 }, 4);
assert(body.position.y <= -6);
console.log(
  "Varkor",
  position.count,
  "vértices,",
  feet.length,
  "pontos de apoio estáveis. Mordida, sopro, asas e queda OK",
);
