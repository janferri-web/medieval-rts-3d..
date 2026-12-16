// 1.19 • Prepara os modelos do acampamento a partir do jogo da aldeia
// (assets-src/aldeia/acampamento) para public/07_Acampamento.
// A fogueira e os bancos saem do conjunto rp_acampamento_branor.
import { NodeIO } from "@gltf-transform/core";
import { prune, dedup } from "@gltf-transform/functions";
import { copyFileSync } from "node:fs";
const src = "assets-src/aldeia/acampamento/",
  out = "public/07_Acampamento/";
const io = new NodeIO();
for (const [a, b] of [
  ["cc_tenda_comando", "tenda"],
  ["cc_abrigo_refugio", "abrigo"],
  ["pv_abrigo_acampamento", "toldo"],
  ["cc_palicada_reta", "palicada"],
  ["cc_provisoes", "provisoes"],
  ["cc_estandarte_falcao", "estandarte"],
  ["pv_torre_vigilancia", "vigia"],
])
  copyFileSync(src + a + ".glb", out + b + ".glb");
const doc = await io.read(src + "rp_acampamento_branor.glb");
const keep = /^(Fogueira_|Bancos_madeira)/;
for (const n of doc.getRoot().listNodes())
  if (n.getMesh() && !keep.test(n.getName())) n.dispose();
await doc.transform(prune(), dedup());
await io.write(out + "fogueira.glb", doc);
console.log("ok");
