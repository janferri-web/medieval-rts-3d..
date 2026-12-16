import assert from "node:assert/strict";
import { NodeIO } from "@gltf-transform/core";
import sharp from "sharp";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BeastRig } from "../src/animals/BeastRig.js";
const loader = new GLTFLoader(),
  io = new NodeIO();
for (const [kind, action, delay] of [
  ["boar", "charge", 0.75],
  ["bear", "swipe", 0.75],
  ["golem", "slam", 1],
]) {
  const doc = await io.read(
    new URL("../public/feras/" + kind + ".glb", import.meta.url).pathname,
  );
  const root = doc.getRoot();
  const material = root.listMaterials()[0];
  for (const tex of [
    material.getBaseColorTexture(),
    material.getNormalTexture(),
    material.getMetallicRoughnessTexture(),
  ]) {
    const image = sharp(tex.getImage());
    const size = await image.metadata();
    assert.equal(size.width, 1024);
    assert.equal(size.height, 1024);
    assert((await image.stats()).channels.some((c) => c.max > c.min));
  }
  // Node não tem decodificador de imagens de navegador. Valide os mapas acima
  // e exercite a geometria e o esqueleto reais via GLTFLoader abaixo.
  for (const tex of root.listTextures()) tex.dispose();
  const data = await io.writeBinary(doc);
  const base = (
    await loader.parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      "",
    )
  ).scene;
  const a = new BeastRig(base, kind);
  const second = new BeastRig(base, kind);
  assert.notEqual(a.mesh.skeleton, second.mesh.skeleton);
  assert.equal(a.mesh.skeleton.bones.length, kind === "golem" ? 15 : 17);
  const weights = a.mesh.geometry.getAttribute("skinWeight");
  for (let i = 0; i < weights.count; i++) {
    const sum =
      weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
    assert(Math.abs(sum - 1) < 0.001);
  }
  const states = [];
  for (const [age, speed] of [
    [-1, 0],
    [delay * 0.69, 0],
    [delay, 0],
    [2, 3],
  ]) {
    const t = age + 2;
    for (let j = 0; j < 12; j++)
      a.update({ id: 1, hp: 50, bite: 2, action }, t, 1 / 60, speed, 0, {
        h: () => 0,
      });
    const mesh = a.mesh;
    a.root.updateMatrixWorld(true);
    mesh.skeleton.update();
    const v = [];
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const p = mesh.getVertexPosition(i, new T.Vector3());
      if (!isFinite(p.x + p.y + p.z)) throw Error("malha inválida");
      v.push(p.toArray());
    }
    // Detecta tiras de malha puxadas por uma articulação distante.
    const faces = mesh.geometry.index.array;
    const pos = mesh.geometry.attributes.position;
    let worst = 0;
    for (let i = 0; i < faces.length; i++) {
      const a = faces[i],
        b = faces[i % 3 === 2 ? i - 2 : i + 1];
      const rest = Math.hypot(
        pos.getX(a) - pos.getX(b),
        pos.getY(a) - pos.getY(b),
        pos.getZ(a) - pos.getZ(b),
      );
      const now = Math.hypot(...v[a].map((x, j) => x - v[b][j]));
      worst = Math.max(worst, now - rest);
    }
    const limit = { bear: 0.2, boar: 0.11, golem: 0.35 }[kind];
    assert(worst < limit, kind + " • deformação excessiva em " + age + " s");
    states.push(v);
  }
  if (a.mesh.skeleton.bones.length < 12) throw Error("rig incompleto");
  for (let j = 1; j < states.length; j++)
    if (
      !states[j].some((p, i) =>
        p.some((v, k) => Math.abs(v - states[0][i][k]) > 0.05),
      )
    )
      throw Error("pose imóvel " + kind);
}
console.log("Esqueletos, vértices e poses OK");
