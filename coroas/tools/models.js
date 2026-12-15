import { NodeIO } from "@gltf-transform/core";
import { simplify, weld, textureCompress } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import fs from "node:fs";
const io = new NodeIO();
await MeshoptSimplifier.ready;
const src = process.argv[2] || "../scratch/assets";
for (const f of fs.readdirSync(src).filter((f) => f.endsWith(".glb"))) {
  const dir =
    "public/" +
    ({ aur: "01_Aurora", are: "02_Areia", fal: "03_Falcao" }[f.split("_")[0]] ||
      "05_Mundo");
  fs.mkdirSync(dir, { recursive: true });
  const doc = await io.read(src + "/" + f),
    tree = f === "pinheiro.glb",
    size = f.includes("salao") ? 1536 : tree ? 512 : 1024;
  await doc.transform(
    weld(),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: tree ? 0.045 : 0.52,
      error: tree ? 0.1 : 0.007,
    }),
    textureCompress({
      encoder: sharp,
      targetFormat: "jpeg",
      quality: 90,
      resize: [size, size],
    }),
  );
  await io.write(dir + "/" + f, doc);
  console.log(
    f,
    doc.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getCount() /
      3,
  );
}
