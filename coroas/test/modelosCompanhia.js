import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { NodeIO } from "@gltf-transform/core";
import sharp from "sharp";
import { pirateModels } from "../src/pirates.js";

const folder = new URL("../public/characters/", import.meta.url);
const io = new NodeIO();
const read = async (name) =>
  (await io.read(new URL(name + ".gltf.json", folder).pathname)).getRoot();
const names = (skin) => skin.listJoints().map((j) => j.getName());
const base = JSON.parse(await readFile(new URL("espadachim.gltf.json",folder), "utf8"));
const reference = base.skins[0].joints.map((i) => base.nodes[i].name);
for (const name of pirateModels) {
  const root = await read(name);
  const [skin] = root.listSkins();
  assert.deepEqual(names(skin), reference);
  assert.equal(skin.getInverseBindMatrices().getCount(), reference.length);
  const levels = root.listNodes().filter((node) => node.getMesh());
  assert.deepEqual(
    levels.map((node) => node.getName()),
    ["LOD0", "LOD1", "LOD2"],
  );
  let previous = Infinity;
  for (const node of levels) {
    assert.equal(node.getSkin(), skin);
    const [surface] = node.getMesh().listPrimitives();
    const count = surface.getIndices().getCount();
    assert(count > 0 && count < previous);
    previous = count;
    const positions = surface.getAttribute("POSITION");
    const weights = surface.getAttribute("WEIGHTS_0");
    const joints = surface.getAttribute("JOINTS_0");
    assert.equal(positions.getCount(), weights.getCount());
    assert.equal(joints.getCount(), weights.getCount());
    for (let i = 0; i < weights.getCount(); i++) {
      const v = weights.getElement(i, []);
      assert(v.every((x) => x >= 0 && x <= 1));
      assert(Math.abs(v.reduce((a, b) => a + b) - 1) < 1e-5);
      assert(joints.getElement(i, []).every((x) => x < reference.length));
    }
  }
  for (const map of ["albedo", "normal", "orm"]) {
    const file = new URL(name + "_" + map + ".webp", folder);
    const { width, height, format } = await sharp(file.pathname).metadata();
    assert.deepEqual([width, height, format], [1024, 1024, "webp"]);
  }
  console.log(
    name,
    reference.length,
    "articulações, 3 níveis de detalhe e 3 texturas OK",
  );
}
