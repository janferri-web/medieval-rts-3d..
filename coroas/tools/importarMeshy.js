// node tools/importarMeshy.js /pasta/dos/glb
import { NodeIO } from "@gltf-transform/core";
import sharp from "sharp";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";

const input = process.argv[2],
  io = new NodeIO();
if (!input) throw Error("Informe a pasta que contém os três GLB do Meshy.");
const models = {
  boar: "javali_ferro",
  bear: "urso_ancestral",
  golem: "golem_ambar",
};
const out = new URL("../public/feras/", import.meta.url);
await mkdir(out, { recursive: true });
for (const [type, name] of Object.entries(models)) {
  const doc = await io.read(join(input, name + ".glb"));
  const root = doc.getRoot();
  const skin = root.listSkins()[0];
  const names = new Set(skin?.listJoints().map((j) => j.getName()));
  for (const bone of [
    "body",
    "neck",
    "head",
    ...["fL", "fR", "hL", "hR"].flatMap((l) => [l, l + "K", l + "P"]),
  ]) {
    if (!names.has(bone)) throw Error(name + " sem articulação " + bone);
  }
  skinMesh(doc, type);
  const mat = root.listMaterials()[0];
  if (
    !mat?.getBaseColorTexture() ||
    !mat.getNormalTexture() ||
    !mat.getMetallicRoughnessTexture()
  )
    throw Error(name + " sem mapas PBR");
  // Após corrigir o esqueleto, preservar os UV e a geometria ao reduzir os mapas.
  for (const tex of root.listTextures()) {
    const normal = tex === mat.getNormalTexture();
    const orm = tex === mat.getMetallicRoughnessTexture();
    const image = sharp(tex.getImage())
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .removeAlpha();
    const bytes = orm
      ? await image.png({ compressionLevel: 9 }).toBuffer()
      : await image
          .jpeg({ quality: normal ? 96 : 92, chromaSubsampling: "4:4:4" })
          .toBuffer();
    tex.setImage(bytes).setMimeType(orm ? "image/png" : "image/jpeg");
  }
  const dest = new URL(type + ".glb", out);
  await io.write(dest.pathname, doc);
  console.log(
    name,
    skin.listJoints().length,
    "ossos",
    root.listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3,
    "triângulos",
  );
}
// Os GLB recebidos usam cortes retos nas axilas e no pescoço, que incluem
// pontas de patas e punhos. Misture influências respeitando a silhueta.
function skinMesh(doc, type) {
  const root = doc.getRoot(),
    skin = root.listSkins()[0],
    bones = skin.listJoints();
  const id = Object.fromEntries(bones.map((b, i) => [b.getName(), i]));
  const prim = root.listMeshes()[0].listPrimitives()[0];
  const positions = prim.getAttribute("POSITION"),
    weights = prim.getAttribute("WEIGHTS_0"),
    joints = prim.getAttribute("JOINTS_0");
  const stone = type === "golem",
    bear = type === "bear";
  const ramp = (lo, hi, x) => {
    const u = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
    return u * u * (3 - 2 * u);
  };
  // Os pivôs devem passar pelo centro das juntas, em especial no ombro do urso.
  const setPivot = (key, x, y, z) => {
    const b = bones[id[key]],
      parent = b.getParentNode()?.getWorldTranslation() ?? [0, 0, 0];
    b.setTranslation([x - parent[0], y - parent[1], z - parent[2]]);
  };
  for (const s of [-1, 1]) {
    const suffix = s < 0 ? "L" : "R";
    const chain = (key, points) =>
      points.forEach(([x, y, z], i) =>
        setPivot(key + suffix + ["", "K", "P"][i], s * x, y, z),
      );
    if (stone)
      chain("f", [
        [0.89, 2.59, 0],
        [1.26, 2.16, 0.025],
        [1.62, 1.68, 0.16],
      ]);
    else if (bear) {
      chain("f", [
        [0.36, 1.14, 0.7],
        [0.36, 0.54, 0.575],
        [0.36, 0.155, 0.705],
      ]);
      chain("h", [
        [0.4, 1.12, -0.94],
        [0.41, 0.53, -0.78],
        [0.41, 0.16, -0.9],
      ]);
    }
  }
  if (bear) setPivot("jaw", 0, 1.32, 1.595);
  const bind = skin.getInverseBindMatrices();
  bones.forEach((b, i) => {
    const [x, y, z] = b.getWorldTranslation();
    bind.setElement(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1]);
  });
  for (let i = 0; i < positions.getCount(); i++) {
    const [x, y, z] = positions.getElement(i, []),
      u = Math.abs(x),
      side = x < 0 ? "L" : "R";
    const value = [];
    const add = (name, w) => {
      if (w > 0) value.push([id[name], w]);
    };
    function limb(key, total, elbow, wrist) {
      const leg = key + side;
      add(leg, total * (1 - elbow));
      add(leg + "K", total * elbow * (1 - wrist));
      add(leg + "P", total * elbow * wrist);
    }
    if (stone) {
      const arm =
        ramp(0.5, 1.11, u - 0.39 * Math.max(0, 2.35 - y)) * ramp(1.06, 1.23, y);
      const leg = (1 - arm) * ramp(1.63, 1.08, y) * ramp(0.06, 0.37, u);
      const trunk = 1 - arm - leg,
        chest = ramp(1.54, 2.33, y);
      const head =
        ramp(2.59, 2.94, y) * ramp(0.04, 0.35, z) * ramp(0.51, 0.26, u);
      add("body", trunk * (1 - chest));
      add("neck", trunk * chest * (1 - head));
      add("head", trunk * chest * head);
      const down = 2.16 - y + 0.64 * (u - 1.26);
      limb("f", arm, ramp(-0.22, 0.21, down), ramp(0.48, 0.86, down));
      limb("h", leg, ramp(1.11, 0.62, y), ramp(0.53, 0.19, y));
    } else {
      const fore = z > 0;
      const mid = fore ? (bear ? 0.69 : 0.64) : bear ? -0.93 : -0.74;
      const width = bear ? 0.28 : 0.195;
      const center = ramp(width + 0.29, width - 0.02, Math.abs(z - mid));
      const low = ramp(bear ? 1.31 : 1.1, bear ? 0.51 : 0.41, y);
      const outer = ramp(0.035, bear ? 0.33 : 0.21, u);
      const planted = ramp(bear ? 0.75 : 0.57, bear ? 0.41 : 0.35, y);
      const leg = center * low * (outer + planted * (1 - outer));
      const throat =
        (1 - leg) *
        ramp(bear ? 0.54 : 0.37, bear ? 1.36 : 1.03, z) *
        ramp(0.46, bear ? 1.14 : 0.8, y);
      const face = ramp(bear ? 1.12 : 0.87, bear ? 1.55 : 1.24, z);
      const jaw = bear
        ? ramp(1.35, 1.24, y) * ramp(1.62, 1.87, z) * 0.58
        : ramp(0.8, 0.64, y) * ramp(1.13, 1.51, z) * 0.62;
      add("body", 1 - leg - throat);
      add("neck", throat * (1 - face));
      add("head", throat * face * (1 - jaw));
      add("jaw", throat * face * jaw);
      limb(
        fore ? "f" : "h",
        leg,
        ramp(bear ? 0.78 : 0.61, bear ? 0.35 : 0.29, y),
        ramp(bear ? 0.27 : 0.22, bear ? 0.12 : 0.08, y),
      );
    }
    value.sort((a, b) => b[1] - a[1]);
    while (value.length < 4) value.push([0, 0]);
    const top = value.slice(0, 4),
      sum = top.reduce((a, v) => a + v[1], 0);
    joints.setElement(
      i,
      top.map((v) => v[0]),
    );
    weights.setElement(
      i,
      top.map((v) => v[1] / sum),
    );
  }
}
