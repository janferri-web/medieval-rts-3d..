// node tools/companhia.js /pasta/Companhia_Negra
// Conserva a malha e os materiais do proprietário. Posiciona o esqueleto
// do jogo na pose A de cada personagem e cria três níveis de detalhe.
import { NodeIO } from "@gltf-transform/core";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
const dir = process.argv[2],
  out = "public/characters";
if (!dir) throw Error("Indique a pasta dos três GLB originais");
const base = JSON.parse(
  await readFile(join(out, "espadachim.gltf.json"), "utf8"),
);
const io = new NodeIO();
const blend = (lo, hi, v) => {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};
await MeshoptSimplifier.ready;
for (const [role, shoulder, elbow, wrist, boot] of [
  ["capitao", 0.209, 0.335, 0.467, 0.176],
  ["saqueador", 0.21, 0.35, 0.469, 0.175],
  ["veterano", 0.22, 0.37, 0.501, 0.209],
]) {
  const name = "pirata_" + role;
  const doc = await io.read(join(dir, name + ".glb")),
    root = doc.getRoot(),
    buf = root.listBuffers()[0];
  const mesh = root.listMeshes()[0],
    prim = mesh.listPrimitives()[0],
    node = root.listNodes()[0];
  const mat = prim.getMaterial();
  for (const [key, tex] of [
    ["albedo", mat.getBaseColorTexture()],
    ["normal", mat.getNormalTexture()],
    ["orm", mat.getMetallicRoughnessTexture()],
  ]) {
    const file = join(out, name + "_" + key + ".webp");
    await sharp(tex.getImage())
      .resize(1024, 1024)
      .removeAlpha()
      .webp({ quality: key === "normal" ? 92 : 87 })
      .toFile(file);
  }
  prim.setMaterial(null);
  mat.dispose();
  for (const t of root.listTextures()) t.dispose();
  const pos = prim.getAttribute("POSITION");
  const n = pos.getCount(),
    scale = 1.9 / (pos.getMax([])[1] - pos.getMin([])[1]),
    bottom = pos.getMin([])[1];
  node.setScale([1, 1, 1]).setTranslation([0, 0, 0]).setName("LOD0");
  const skin = doc.createSkin("skin");
  const boneNames = base.skins[0].joints.map((j) => base.nodes[j].name);
  const bones = boneNames.map((name) => doc.createNode(name));
  const bind = [];
  for (const [i, b] of bones.entries()) {
    const ref = base.nodes[i];
    b.setTranslation(ref.translation || [0, 0, 0]);
    for (const j of ref.children || []) b.addChild(bones[j]);
    skin.addJoint(b);
  }
  const pivot = (key, target) => {
    const b = bones[boneNames.indexOf(key)],
      p = b.getParentNode().getWorldTranslation();
    b.setTranslation(target.map((k, i) => k - p[i]));
  };
  for (const side of [-1, 1]) {
    const s = side === 1 ? "_L" : "_R";
    pivot("upperarm" + s, [side * shoulder, 1.448, -0.015]);
    pivot("forearm" + s, [side * elbow, 1.235, -0.004]);
    pivot("hand" + s, [
      side * wrist,
      1.049,
      role === "saqueador" ? 0.099 : 0.068,
    ]);
    pivot("shin" + s, [side * boot * 0.9, 0.52, 0.009]);
    pivot("foot" + s, [side * boot, 0.085, -0.018]);
  }
  for (const b of bones) {
    const [x, y, z] = b.getWorldTranslation();
    bind.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1);
  }
  const attr = (type, data) =>
    doc.createAccessor().setType(type).setArray(data).setBuffer(buf);
  skin
    .setSkeleton(bones[0])
    .setInverseBindMatrices(attr("MAT4", new Float32Array(bind)));
  root.listScenes()[0].addChild(bones[0]).setName(name);
  const joints = new Uint8Array(4 * n),
    weights = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) {
    let [x, y, z] = pos.getElement(i, []);
    x *= scale;
    z *= scale;
    y = (y - bottom) * scale;
    pos.setElement(i, [x, y, z]);
    const u = Math.abs(x),
      s = x > 0 ? "_L" : "_R",
      v = [];
    const add = (key, w) => {
      if (w > 0) v.push([boneNames.indexOf(key), w]);
    };
    const arm =
      blend(0.172, 0.286, u - 0.36 * Math.max(0, 1.33 - y)) *
      blend(0.79, 0.93, y) *
      blend(1.64, 1.46, y);
    const fore = blend(1.32, 1.15, y - 0.35 * (u - elbow));
    const palm = blend(1.098, 1.012, y - 0.24 * (u - wrist));
    add("upperarm" + s, arm * (1 - fore));
    add("forearm" + s, arm * fore * (1 - palm));
    add("hand" + s, arm * fore * palm);
    // Misture as abas compridas do casaco com ambas as coxas.
    const legs = (1 - arm) * blend(1.06, 0.78, y);
    const shin = blend(0.64, 0.405, y),
      foot = blend(0.2, 0.075, y);
    const skirt = role === "capitao" ? 0.55 : 0.68;
    const split =
      blend(0.0, 0.115, u) +
      (1 - blend(0.0, 0.115, u)) * blend(skirt + 0.09, skirt - 0.04, y);
    for (const [suffix, ratio] of [
      [s, 0.5 + 0.5 * split],
      [x > 0 ? "_R" : "_L", 0.5 - 0.5 * split],
    ]) {
      add("thigh" + suffix, legs * ratio * (1 - shin));
      add("shin" + suffix, legs * ratio * shin * (1 - foot));
      add("foot" + suffix, legs * ratio * shin * foot);
    }
    const torso = 1 - legs - arm;
    const chain = [
      ["hips", 0.975],
      ["spineLow", 1.06],
      ["spineMid", 1.23],
      ["chest", 1.486],
      ["neck", 1.57],
      ["head", 1.69],
    ];
    let rest = torso;
    for (let j = 0; j < chain.length - 1; j++) {
      const f = blend(chain[j][1], chain[j + 1][1], y);
      add(chain[j][0], rest * (1 - f));
      rest *= f;
    }
    add("head", rest);
    const top = v.sort((a, b) => b[1] - a[1]).slice(0, 4),
      sum = top.reduce((a, b) => a + b[1], 0);
    if (!(sum > 0) || top.some((t) => t[0] < 0))
      throw Error(name + " sem vínculo no vértice " + i);
    top.forEach(([j, w], b) => {
      joints[4 * i + b] = j;
      weights[4 * i + b] = w / sum;
    });
  }
  prim
    .setAttribute("JOINTS_0", attr("VEC4", joints))
    .setAttribute("WEIGHTS_0", attr("VEC4", weights));
  node.setSkin(skin);
  mesh.setName("LOD0");
  const indices = prim.getIndices().getArray();
  for (const [lod, ratio] of [
    [1, 0.5],
    [2, 0.21],
  ]) {
    const [ids] = MeshoptSimplifier.simplify(
      indices,
      pos.getArray(),
      3,
      3 * Math.floor((indices.length * ratio) / 3),
      0.015,
    );
    const p = doc.createPrimitive().setIndices(attr("SCALAR", ids));
    for (const name of prim.listSemantics())
      p.setAttribute(name, prim.getAttribute(name));
    const level = doc
      .createNode("LOD" + lod)
      .setSkin(skin)
      .setMesh(doc.createMesh("LOD" + lod).addPrimitive(p));
    root.listScenes()[0].addChild(level);
  }
  const jsonDoc = await io.writeJSON(doc);
  const json = jsonDoc.json;
  const buffer = json.buffers[0];
  buffer.uri =
    "data:application/octet-stream;base64," +
    Buffer.from(jsonDoc.resources[buffer.uri]).toString("base64");
  await writeFile(join(out, name + ".gltf.json"), JSON.stringify(json));
  console.log(
    name,
    bones.length,
    root
      .listMeshes()
      .map((m) => m.listPrimitives()[0].getIndices().getCount() / 3),
  );
}
