// 1.17 • Aparência das peças de equipamento (public/equipamentos/*.glb).
// Um único modelo detalhado por peça; a raridade muda só o acabamento:
// o metal (mapa de metalicidade) recebe o tom, o couro quase não muda.
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EQUIPAMENTOS } from "./config/melhorias.js";

// metal: multiplica as partes metálicas; base: tudo (couro, madeira, tecido).
export const TONS = {
  ferro: { metal: [1, 1, 1], base: [1, 1, 1] },
  couro: { metal: [1, 1, 1], base: [1, 1, 1] },
  real: { metal: [0.7, 0.86, 1.5], base: [0.5, 0.56, 0.86], brilho: 0.75 },
  sol: { metal: [1.9, 1.3, 0.42], base: [1.2, 0.98, 0.62], brilho: 0.6 },
  vento: { metal: [0.6, 1.4, 1.28], base: [0.56, 0.9, 0.84], brilho: 0.8 },
  // Couro tingido (botas): a peça é quase toda couro.
  couroReal: { metal: [0.7, 0.86, 1.5], base: [0.36, 0.4, 0.72], brilho: 0.8 },
  couroVento: { metal: [0.6, 1.4, 1.28], base: [0.52, 0.86, 0.74], brilho: 0.85 },
  // 1.20 • Amuleto dos Conquistadores: ouro vivo e pedra rubi.
  conquista: { metal: [1.75, 1.3, 0.5], base: [1.5, 0.62, 0.5], brilho: 0.55 },
};
const loader = new GLTFLoader();
let folder = "./equipamentos/";
// Ferramentas fora da raiz do jogo apontam a pasta dos modelos.
export const gearFolder = (f) => (folder = f);
// Reflexo de estúdio só nos materiais das peças (o resto da cena não muda):
// sem ele o metal PBR fica escuro. Gerado uma vez por renderizador.
let studio = null;
export function gearEnvironment(renderer) {
  if (studio) return studio;
  const pm = new T.PMREMGenerator(renderer);
  studio = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return studio;
}
const files = new Map();
const looks = new Map();
const file = (name) => {
  if (!files.has(name))
    files.set(
      name,
      loader.loadAsync(folder + name + ".glb").then((g) => g.scene),
    );
  return files.get(name);
};
function tinted(source, tom) {
  const t = TONS[tom] || TONS.ferro;
  const m = source.clone();
  if (studio) {
    m.envMap = studio;
    m.envMapIntensity = 0.85;
  }
  if (t === TONS.ferro || t === TONS.couro) return m;
  const metal = new T.Vector3(...t.metal),
    base = new T.Vector3(...t.base);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gearMetal = { value: metal };
    sh.uniforms.gearBase = { value: base };
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "void main() {",
        "uniform vec3 gearMetal;\nuniform vec3 gearBase;\nvoid main() {",
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        diffuseColor.rgb *= mix(gearBase, gearMetal, smoothstep(0.12, 0.6, metalnessFactor));`,
      );
  };
  m.customProgramCacheKey = () => "gear-" + tom;
  if (t.brilho && m.roughness != null) m.roughness *= t.brilho;
  return m;
}
// Materiais tingidos são compartilhados por (modelo, tom): um programa por tom.
async function look(name, tom) {
  const key = name + "/" + tom;
  if (!looks.has(key))
    looks.set(
      key,
      file(name).then((scene) => {
        const copy = scene.clone(true);
        const made = new Map();
        copy.traverse((o) => {
          if (!o.isMesh) return;
          const one = (m) => {
            if (!made.has(m)) made.set(m, tinted(m, tom));
            return made.get(m);
          };
          o.material = Array.isArray(o.material)
            ? o.material.map(one)
            : one(o.material);
          o.castShadow = true;
        });
        return copy;
      }),
    );
  return looks.get(key);
}
// Peça pronta para prender no herói (clone leve: geometria e materiais
// compartilhados). Devolve null se o id não existir.
export async function gearModel(id) {
  const it = EQUIPAMENTOS[id];
  if (!it) return null;
  return (await look(it.modelo, it.tom)).clone(true);
}
export const gearModelsReady = () =>
  Promise.all([...new Set(Object.values(EQUIPAMENTOS).map((i) => i.modelo))].map(file));
