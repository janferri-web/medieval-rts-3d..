import fs from "node:fs";
import { world } from "../src/world.js";
const read = (n) =>
  fs.readFileSync(new URL("../public/06_Mapa_e_dados/" + n, import.meta.url));
export const w = world(
  JSON.parse(read("mapa.json")),
  new Float32Array(read("alturas.f32.bin").buffer),
  new Uint8Array(read("estradas.u8.bin")),
);
