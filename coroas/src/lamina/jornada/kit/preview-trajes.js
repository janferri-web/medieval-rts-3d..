// Prévia do kit de trajes (kit-trajes.html): cada traje no seu modelo base, lado a lado.
// Parâmetros: ?only=samurai,ashigaru  ?az=0&el=8  ?clip=swAttackH&u=0.45  ?dist=  ?hat=0  ?icons=1
//             ?probe=1 (medidas dos esqueletos)  ?models=a,b (força o modelo)  ?anim=1 (clipe tocando)
import * as T from "three";
import { CharacterAssets } from "../../../units/CharacterAssets";
import { Avatar } from "../../../units/Avatar";
import { EquipmentMaterials } from "../../../units/Equipment";
import { BLADE_FOE_CLIPS, BLADE_KAEL_CLIPS } from "../../../anim/BladeClips";
import * as K from "./trajes.js";

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? parseFloat(Q.get(k)) : d);
window.__errors = [];
addEventListener("error", (e) => window.__errors.push(String(e.message)));
addEventListener("unhandledrejection", (e) => window.__errors.push(String(e.reason?.stack || e.reason)));

const LINEUP = [
  ["heroi", "espadachim"],
  ["bandido", "espadachim"],
  ["lanceiroBandido", "lanceiro"],
  ["ashigaru", "lanceiro"],
  ["arqueiro", "arqueiro"],
  ["shinobi", "espadachim"],
  ["samurai", "cav_leve"],
  ["ronin", "espadachim"],
  ["sohei", "worker_m_a"],
  ["mestre", "espadachim"],
  ["brutamontes", "pirata_veterano"],
  ["comandante", "cav_pesada"],
];

const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.outputColorSpace = T.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const scene = new T.Scene();
scene.background = new T.Color(Q.get("bg") || "#8e979a");
scene.add(new T.HemisphereLight(0xd6e0ea, 0x4a4238, 1.3));
const sun = new T.DirectionalLight(0xfff0dc, 2.6);
sun.position.set(-4, 9, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 6, bottom: -2, near: 0.5, far: 40 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
const ground = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshStandardMaterial({ color: 0x6a6658, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

Avatar.extraClips = { kael: BLADE_KAEL_CLIPS, espadachim: BLADE_FOE_CLIPS, lanceiro: BLADE_FOE_CLIPS, pirata_veterano: BLADE_FOE_CLIPS, cav_pesada: BLADE_FOE_CLIPS };

const tl = new T.TextureLoader();
const tex = async (n, srgb = true) => {
  const t = await tl.loadAsync(`${import.meta.env.BASE_URL}textures/${n}.webp`);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  return t;
};

const camera = new T.PerspectiveCamera(num("fov", 30), innerWidth / innerHeight, 0.1, 200);
const items = [];

async function main() {
  const [bark, bn] = await Promise.all([tex("bark_albedo"), tex("bark_normal", false)]);
  const eq = new EquipmentMaterials(bark, bn, new T.Color("#7a1a1a"));
  const assets = new CharacterAssets();
  const only = Q.get("only")?.split(",");
  let list = LINEUP.map(([p, m]) => [p, K.BASES?.[p] ?? m]).filter(([p]) => !only || only.includes(p));
  if (Q.get("models")) {
    const ms = Q.get("models").split(",");
    list = list.flatMap(([p]) => ms.map((m) => [p, m]));
  }
  // pares explícitos: pairs=samurai:branor,comandante:cav_pesada
  if (Q.get("pairs")) list = Q.get("pairs").split(",").map((x) => x.split(":"));
  await assets.load([...new Set(list.map((l) => l[1]))], 1);
  const makeAvatar = (variant, t) => {
    const a = new Avatar(assets, variant, {
      primary: new T.Color(t.primary), secondary: new T.Color(t.secondary),
      skin: new T.Color(t.skin ?? "#d9a57c"), hair: new T.Color(t.hair ?? "#2a2018"),
    }, eq);
    a.root.scale.setScalar(1.82 / a.rig.height);
    return a;
  };
  const gap = num("gap", 1.25);
  if (Q.get("probe")) {
    const out = {};
    for (const m of new Set(list.map((l) => l[1]))) {
      const a = makeAvatar(m, {});
      const P = (n) => a.rig.rest.get(n)?.toArray().map((x) => +x.toFixed(3));
      const B = (bs) => { const b = a.restBox(bs); return [b.min.toArray().map((x) => +x.toFixed(3)), b.max.toArray().map((x) => +x.toFixed(3))]; };
      const pts = K.pontosRepouso(a, ["head", "headTop"]);
      const prof = [];
      const pct = (arr, q) => { if (!arr.length) return null; arr.sort((x, y) => x - y); return +arr[Math.min(arr.length - 1, Math.floor(q * arr.length))].toFixed(3); };
      for (let y = 1.5; y < 1.96; y += 0.03) {
        const xs = [], zs = [];
        for (let i = 0; i < pts.length; i += 3) if (pts[i + 1] >= y && pts[i + 1] < y + 0.03) { xs.push(pts[i]); zs.push(pts[i + 2]); }
        if (xs.length) prof.push(`${y.toFixed(2)} n${xs.length} x[${pct(xs, 0.02)},${pct(xs, 0.98)}] z[${pct(zs, 0.02)},${pct(zs, 0.98)}]`);
      }
      const tp = K.pontosRepouso(a, ["chest", "spineMid", "spineLow", "hips", "clavicle_L", "clavicle_R"]);
      const tprof = [];
      for (let y = 0.7; y < 1.6; y += 0.05) {
        const xs = [], zs = [];
        for (let i = 0; i < tp.length; i += 3) if (tp[i + 1] >= y && tp[i + 1] < y + 0.05) { xs.push(Math.abs(tp[i])); zs.push(tp[i + 2]); }
        if (xs.length) tprof.push(`${y.toFixed(2)} n${xs.length} hw ${pct(xs, 0.9)}/${pct(xs, 0.98)} z[${pct(zs, 0.03)},${pct(zs, 0.1)} | ${pct(zs, 0.9)},${pct(zs, 0.97)}]`);
      }
      if (Q.get("probe") === "4") {
        const hb = a.rig.rest.get("head");
        const rows = [];
        for (let y = hb.y - 0.12; y < hb.y + 0.26; y += 0.02) {
          const zs = [], xs = [];
          for (let i = 0; i < pts.length; i += 3) if (pts[i + 1] >= y && pts[i + 1] < y + 0.02) { if (Math.abs(pts[i]) < 0.015) zs.push(pts[i + 2]); xs.push(Math.abs(pts[i])); }
          rows.push(`${(y - hb.y).toFixed(2)} zc[${pct(zs, 0.02)},${pct(zs, 0.98)}] hw ${pct(xs, 0.95)}`);
        }
        out[m] = rows;
        continue;
      }
      out[m] = Q.get("probe") === "2" ? { tprof, spineLow: P("spineLow"), spineMid: P("spineMid"), hips: P("hips") } : { prof, headTopP: P("headTop") };
      if (Q.get("probe") !== "3") continue;
      out[m] = { h: +a.rig.height.toFixed(3), sc: +a.root.scale.x.toFixed(3), head: B(["head"]), chest: B(["chest"]), torso: B(["chest", "spineMid", "spineLow"]), hips: B(["hips"]), restHead: P("head"), neck: P("neck"), chestP: P("chest"), clav: P("clavicle_L"), ua: P("upperarm_L"), uaDir: a.rig.dir.get("upperarm_L").toArray().map((x) => +x.toFixed(2)), fa: P("forearm_L"), hand: P("hand_L"), hipsP: P("hips"), thigh: P("thigh_L"), shin: P("shin_L"), bones: [...a.inst.bones.keys()].join(",") };
    }
    window.__probe = out;
  }
  const hat = Q.get("hat") !== "0";
  list.forEach(([preset, model], i) => {
    const tint = K.TINTAS[preset] ?? {};
    const a = makeAvatar(model, tint);
    let traje = null;
    try {
      traje = Q.get("nu") === "1" ? null : K.equiparTraje(a, preset, { chapeu: hat });
    } catch (e) {
      console.error(preset, e);
      window.__errors.push(preset + ": " + (e.stack || e.message));
    }
    a.root.position.set((i - (list.length - 1) / 2) * gap, 0, 0);
    a.root.rotation.y = (num("rot", 0) * Math.PI) / 180;
    scene.add(a.root);
    const clip = Q.get("clip") || traje?.clipe || "idle";
    try {
      a.play(a.clip(clip) ? clip : "idle", { fade: 0 });
    } catch (e) {
      window.__errors.push(String(e.message));
    }
    a.update(0.016, 5, true);
    if (Q.has("u")) a.sample(num("u", 0.5));
    items.push({ a, traje, preset, model });
  });
  const span = (list.length - 1) * gap + 1.2;
  const az = (num("az", 0) * Math.PI) / 180, el = (num("el", 6) * Math.PI) / 180;
  const ty = num("ty", 1.0);
  const dist = num("dist", Math.max(4.2, (span * 0.55) / Math.tan((camera.fov * Math.PI) / 360) / camera.aspect + 1.5));
  const tx = num("tx", 0);
  camera.position.set(tx + Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(tx, ty, 0);
  document.getElementById("info").textContent = Q.get("label") === "0" ? "" : items.map((it) => `${it.preset}/${it.model}`).join("  ");
  if (Q.get("icons") === "1") {
    const box = document.getElementById("icons");
    for (const m of K.MODELOS_ARMAS ?? []) {
      const img = new Image();
      img.src = K.criarIconeArma(m);
      box.appendChild(img);
    }
  }
  window.__items = items;
  window.__K = K;
  window.__ready = true;
}

let last = performance.now();
const anim = Q.get("anim") === "1";
function loop() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const it of items) {
    if (anim || !Q.has("u")) it.a.update(anim ? dt : 0, 5, true);
    else {
      it.a.sample(num("u", 0.5));
      it.a.update(0.0001, 5, true);
    }
    it.traje?.update?.(dt, { speed: 0, t: now / 1000 });
  }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
main().catch((e) => window.__errors.push(String(e.stack || e)));
loop();
