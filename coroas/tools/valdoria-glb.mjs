// 2.0 • Prepara os modelos de Valdória (jogo da aldeia, assets-src/aldeia) para
// o Capítulo 2: solda, simplifica, junta materiais iguais e reduz texturas.
// Gera duas versões por peça: a principal e a "_longe" (LOD para distância).
// Uso: node tools/valdoria-glb.mjs
import { NodeIO } from "@gltf-transform/core";
import { simplify, weld, dedup, prune, textureCompress, flatten, join, meshopt } from "@gltf-transform/functions";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptSimplifier, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import fs from "node:fs";

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const src = "assets-src/aldeia/";
const out = "public/08_Valdoria/";
fs.mkdirSync(out, { recursive: true });
// [arquivo de origem, nome no jogo, proporção perto, proporção longe]
const LIST = [
  ["valdoria/pv_portao_principal.glb", "portao", 0.7, 0.18],
  ["valdoria/pv_palacio_central.glb", "palacio", 0.75, 0.2],
  ["valdoria/pv_casa_menor.glb", "casa_menor", 0.4, 0.1],
  ["valdoria/pv_casa_torre_a.glb", "casa_torre", 0.35, 0.08],
  ["valdoria/pv_estabulo.glb", "estabulo", 0.5, 0.12],
  ["valdoria/pv_oficina_base.glb", "oficina", 0.5, 0.12],
  ["valdoria/pv_muralha_reta.glb", "muralha", 0.5, 0.15],
  ["cerco/rp_quartel.glb", "quartel", 0.45, 0.12],
  ["cerco/rp_carroca_carga.glb", "carroca", 0.35, 0.1],
  ["cerco/rp_armazem.glb", "armazem", 0.45, 0.12],
];
const tris = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3, 0);
for (const [file, name, near, far] of LIST) {
  for (const [suffix, ratio, size] of [
    ["", near, 512],
    ["_longe", far, 128],
  ]) {
    const doc = await io.read(src + file);
    // A oficina tem quatro cenas; o jogo usa a "Oficina".
    if (name === "oficina") {
      const root = doc.getRoot();
      const keep = root.listScenes().find((s) => s.getName() === "Oficina") || root.listScenes()[0];
      for (const s of root.listScenes()) if (s !== keep) s.dispose();
      root.setDefaultScene(keep);
    }
    const before = tris(doc);
    // Longe: sem normais (recalculadas) e sem UV — as costuras deixam de
    // travar a simplificação; a cor vem da média da textura de cada material.
    if (suffix) {
      for (const m of doc.getRoot().listMaterials()) {
        const tex = m.getBaseColorTexture();
        if (tex) {
          const { data } = await sharp(Buffer.from(tex.getImage())).resize(1, 1).raw().toBuffer({ resolveWithObject: true });
          const f = m.getBaseColorFactor();
          m.setBaseColorFactor([((data[0] / 255) ** 2.2) * f[0], ((data[1] / 255) ** 2.2) * f[1], ((data[2] / 255) ** 2.2) * f[2], f[3]]);
          m.setBaseColorTexture(null);
        }
        m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null);
      }
      for (const mesh of doc.getRoot().listMeshes())
        for (const p of mesh.listPrimitives())
          for (const a of ["NORMAL", "TEXCOORD_0", "TEXCOORD_1", "TANGENT", "COLOR_0"]) p.setAttribute(a, null);
    }
    await doc.transform(
      dedup(),
      flatten(),
      join(),
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio, error: suffix ? 0.03 : 0.004 }),
      prune(),
      textureCompress({ encoder: sharp, targetFormat: "jpeg", quality: 84, resize: [size, size] }),
      meshopt({ encoder: MeshoptEncoder, level: "medium" }),
    );
    await io.write(out + name + suffix + ".glb", doc);
    console.log(
      name + suffix,
      Math.round(before),
      "→",
      Math.round(tris(doc)),
      "tri,",
      (fs.statSync(out + name + suffix + ".glb").size / 1024).toFixed(0) + " KB",
    );
  }
}
