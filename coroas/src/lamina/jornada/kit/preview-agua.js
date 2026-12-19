// Prévia do kit de água: vale com riacho de montanha, corredeiras com pedras, cachoeira de 14 m
// num anfiteatro de pedra caindo num poço, rio fundo sob uma ponte de madeira e um lago.
//
// Parâmetros: ?view=bank|above|fall|shallow|bridge|lake|cave|rapids|wade
//             ?cam=x,y,z&look=x,y,z  ?fov=55  ?t=12 (tempo inicial)  ?still=1 (só desenha em __setTime)
//             ?low=1 (qualidade de celular)  ?w=1280&h=720
import * as T from "three";
import { WATER_STYLE, applyWaterStyle, loadWater, createRiver, createLake, createWaterfall, createSplashes, setWaterSun } from "./agua.js";

const Q = new URLSearchParams(location.search);
if (Q.get("low")) WATER_STYLE.lowQuality = true;
// ?style=alphaShallow:0.1,deep:%23103030 — ajuste fino ao vivo
for (const kv of (Q.get("style") || "").split(",").filter(Boolean)) {
  const [k, v] = kv.split(":");
  WATER_STYLE[k] = isNaN(+v) ? v : +v;
}
const BASE = import.meta.env.BASE_URL;
const asset = (p) => window.assetPath?.(p) ?? p;

const canvas = document.getElementById("c");
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new T.Scene();
scene.fog = new T.Fog(0xaec4c8, 35, 260);
const camera = new T.PerspectiveCamera(+(Q.get("fov") || 55), 16 / 9, 0.1, 900);

// ------------------------------------------------------------------ ruído simples
function hash(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vn(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1, y * 2.1) * 0.27 + vn(x * 4.3, y * 4.3) * 0.15 + vn(x * 8.7, y * 8.7) * 0.08;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ------------------------------------------------------------------ desenho do vale
const UPPER = [
  { x: -7, z: -92, w: 3.6, y: 14.55, depth: 0.45, flow: 0.9 },
  { x: -3, z: -76, w: 4.0, y: 14.4, depth: 0.5, flow: 1.0 },
  { x: 1.5, z: -62, w: 4.4, y: 14.25, depth: 0.55, flow: 1.0, rapids: 0.2 },
  { x: 0.5, z: -50, w: 4.8, y: 14.1, depth: 0.5, flow: 1.4, rapids: 0.15 },
  { x: 0, z: -43, w: 5.0, y: 14.02, depth: 0.45, flow: 2.0, rapids: 0.25 },
  { x: 0, z: -40.3, w: 5.0, y: 14.0, depth: 0.4, flow: 2.4, rapids: 0.3 },
];
const LOWER = [
  { x: 0.5, z: -28.5, w: 5.0, y: 0, depth: 0.9, flow: 0.5 },
  { x: 3, z: -18, w: 6.0, y: -0.08, depth: 0.55, flow: 0.8 },
  { x: -1.5, z: -6, w: 5.5, y: -0.25, depth: 0.45, flow: 1.0, rapids: 0.1 },
  { x: -5, z: 4, w: 5.0, y: -0.6, depth: 0.4, flow: 1.4, rapids: 0.35 },
  { x: -3.5, z: 13, w: 4.6, y: -1.5, depth: 0.38, flow: 2.4, rapids: 0.9 },
  { x: 0.5, z: 21, w: 4.8, y: -2.5, depth: 0.42, flow: 2.6, rapids: 1.0 },
  { x: 3.5, z: 29, w: 6.5, y: -3.1, depth: 0.9, flow: 1.3, rapids: 0.35 },
  { x: 4, z: 40, w: 8.5, y: -3.3, depth: 2.2, flow: 0.6 },
  { x: 0.5, z: 52, w: 9.0, y: -3.4, depth: 2.0, flow: 0.5 },
  { x: -4, z: 62, w: 11, y: -3.5, depth: 1.6, flow: 0.35 },
  { x: -6.5, z: 69, w: 13, y: -3.55, depth: 1.4, flow: 0.25 },
];
const POOL = { x: 0, z: -34.5, r: 7.6, y: 0, depth: 3.2 };
const LAKE = { x: -9, z: 87, r: 18, y: -3.6, depth: 4.5 };
const STREAM_ROCKS = [
  { x: -4.6, z: 9.5, r: 0.55 }, { x: -2.6, z: 12.0, r: 0.7 }, { x: -4.4, z: 15.5, r: 0.45 }, { x: -1.6, z: 17.4, r: 0.6 },
  { x: 0.9, z: 19.6, r: 0.5 }, { x: -0.6, z: 22.4, r: 0.8 }, { x: 1.9, z: 24.6, r: 0.45 }, { x: 2.6, z: 27.5, r: 0.6 },
  { x: 2.2, z: -15.5, r: 0.45 }, { x: -0.2, z: -5.0, r: 0.5 }, { x: -6.0, z: 4.2, r: 0.4 }, { x: 5.0, z: 31.5, r: 0.55 },
];
const UPPER_ROCKS = [{ x: 1.4, z: -46.5, r: 0.45 }, { x: -1.3, z: -44.2, r: 0.35 }, { x: 2.0, z: -60.5, r: 0.5 }];
const cliffZ = (x) => -40.3 + 0.0095 * x * x + (Math.abs(x) > 4 ? (vn(x * 0.25, 3.3) - 0.5) * 2.2 * Math.min(1, (Math.abs(x) - 4) / 4) : 0);

// centrais reamostradas (só geometria; os rios finais usam heightAt)
const upperRows = createRiver({ points: UPPER }).rows;
const lowerRows = createRiver({ points: LOWER }).rows;

function nearest(rows, x, z) {
  let best = 1e9, bi = 0, bf = 0;
  for (let r = 0; r < rows.length - 1; r++) {
    const a = rows[r], b = rows[r + 1];
    const ex = b.x - a.x, ez = b.z - a.z, el = ex * ex + ez * ez || 1;
    const f = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / el));
    const d = (x - a.x - ex * f) ** 2 + (z - a.z - ez * f) ** 2;
    if (d < best) { best = d; bi = r; bf = f; }
  }
  const a = rows[bi], b = rows[bi + 1];
  return { d: Math.sqrt(best), w: a.w + (b.w - a.w) * bf, y: a.y + (b.y - a.y) * bf, depth: a.depth + (b.depth - a.depth) * bf };
}
const bank = (e, x, z) => 1.7 * (1 - Math.exp(-e / 2.4)) + 0.05 * Math.pow(e, 1.4) + (fbm(x * 0.09, z * 0.09) - 0.5) * Math.min(1, e / 4) * 3.5;
function channel(rows, x, z) {
  const n = nearest(rows, x, z);
  const hw = n.w * 0.5 * 0.96;
  if (n.d < hw) return n.y - n.depth * Math.pow(1 - (n.d / hw) ** 2, 0.8) - 0.03 + (fbm(x * 0.7, z * 0.7) - 0.5) * 0.12;
  return n.y + bank(n.d - hw, x, z) * 0.9 + 0.02;
}
function basin(B, x, z) {
  const d = Math.hypot(x - B.x, z - B.z);
  const r = B.r * (1 + (vn(Math.atan2(z - B.z, x - B.x) * 2 + 9, 1.7) - 0.5) * 0.18);
  if (d < r) return B.y - B.depth * Math.pow(1 - (d / r) ** 2, 0.7) - 0.03;
  return B.y + bank(d - r, x, z);
}
function rawHeight(x, z) {
  const low = Math.min(channel(lowerRows, x, z), basin(POOL, x, z), basin(LAKE, x, z));
  const plateau = Math.max(channel(upperRows, x, z), 14.0 - 4) ;
  const cz = cliffZ(x);
  const m = 1 - T.MathUtils.smoothstep(z, cz, cz + 0.9);
  const top = Math.max(plateau, low);
  // degraus e saliências na face do penhasco
  const ledge = m > 0.02 && m < 0.98 ? (vn(x * 0.6, z * 0.6) - 0.5) * 0.8 : 0;
  return low + (top - low) * m + ledge;
}

// grade do terreno; heightAt amostra a MESMA grade da malha
const X0 = -70, X1 = 70, Z0 = -112, Z1 = 118, STEP = 0.5;
const NX = Math.round((X1 - X0) / STEP) + 1, NZ = Math.round((Z1 - Z0) / STEP) + 1;
const HG = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) HG[j * NX + i] = rawHeight(X0 + i * STEP, Z0 + j * STEP);
function heightAt(x, z) {
  const fx = Math.min(NX - 1.001, Math.max(0, (x - X0) / STEP)), fz = Math.min(NZ - 1.001, Math.max(0, (z - Z0) / STEP));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const a = HG[j * NX + i], b = HG[j * NX + i + 1], c = HG[(j + 1) * NX + i], d = HG[(j + 1) * NX + i + 1];
  // mesma triangulação da PlaneGeometry (diagonal a-d? não: a–c–b / c–d–b)
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

// ------------------------------------------------------------------ texturas e materiais
const tl = new T.TextureLoader();
const tex = async (name, srgb = true) => {
  const t = await tl.loadAsync(asset(`${BASE}textures/${name}.webp`));
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  return t;
};

async function build() {
  const [grass, forest, rock, path, wood, bark] = await Promise.all([
    tex("terrain_grass_albedo"), tex("terrain_forest_albedo"), tex("terrain_rock_albedo"), tex("terrain_path_albedo"),
    tex("castle_wood_albedo"), tex("bark_albedo"), loadWater(),
  ]);

  // ---- céu
  const sunDir = new T.Vector3(0.42, 0.72, 0.55).normalize();
  const sky = new T.Mesh(
    new T.SphereGeometry(800, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: sunDir }, zen: { value: new T.Color(WATER_STYLE.skyZenith) }, hor: { value: new T.Color(WATER_STYLE.skyHorizon) } },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 vD; uniform vec3 sun, zen, hor;
        void main(){ float h = max(vD.y, 0.); vec3 c = mix(hor, zen, pow(h, .5));
          float s = max(dot(vD, sun), 0.); c += vec3(1.,.9,.7) * (pow(s, 12.) * .25 + pow(s, 800.) * 6.);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  scene.add(sky);

  const sun = new T.DirectionalLight(0xfff1dc, 2.6);
  sun.position.copy(sunDir).multiplyScalar(80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  scene.add(new T.HemisphereLight(0xc4dcf0, 0x4a5638, 1.0));
  applyWaterStyle();
  setWaterSun(sun);

  // ---- terreno
  const g = new T.PlaneGeometry(X1 - X0, Z1 - Z0, NX - 1, NZ - 1);
  g.rotateX(-Math.PI / 2);
  g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const P = g.attributes.position;
  for (let k = 0; k < P.count; k++) {
    const i = Math.round((P.getX(k) - X0) / STEP), j = Math.round((P.getZ(k) - Z0) / STEP);
    P.setY(k, HG[j * NX + i]);
  }
  g.computeVertexNormals();
  const W = new Float32Array(P.count * 4);
  const waterLevelNear = (x, z) => {
    const a = nearest(lowerRows, x, z), b = nearest(upperRows, x, z);
    const dp = Math.hypot(x - POOL.x, z - POOL.z) - POOL.r, dl = Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.r;
    let best = { d: a.d - a.w / 2, y: a.y };
    if (b.d - b.w / 2 < best.d) best = { d: b.d - b.w / 2, y: b.y };
    if (dp < best.d) best = { d: dp, y: POOL.y };
    if (dl < best.d) best = { d: dl, y: LAKE.y };
    return best;
  };
  for (let k = 0; k < P.count; k++) {
    const x = P.getX(k), y = P.getY(k), z = P.getZ(k), ny = g.attributes.normal.getY(k);
    const wl = waterLevelNear(x, z);
    const above = y - wl.y;
    let bed = 1 - T.MathUtils.smoothstep(above, -0.05, 0.35);
    bed = Math.max(bed, (1 - T.MathUtils.smoothstep(wl.d, 0.5, 2.2)) * 0.8);
    const rk = T.MathUtils.smoothstep(1 - ny, 0.22, 0.42) * (1 - bed * 0.5);
    const f = T.MathUtils.smoothstep(fbm(x * 0.05 + 3, z * 0.05), 0.4, 0.62);
    const rest = Math.max(0, 1 - bed - rk);
    W.set([rest * (1 - f), rest * f, rk, bed], k * 4);
  }
  g.setAttribute("aW", new T.BufferAttribute(W, 4));
  const tmat = new T.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  tmat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tGrass: { value: grass }, tForest: { value: forest }, tRock: { value: rock }, tPath: { value: path } });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aW; varying vec4 vW; varying vec3 vWP; varying vec3 vWN;")
      .replace("#include <fog_vertex>", "#include <fog_vertex>\n vW = aW; vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D tGrass, tForest, tRock, tPath; varying vec4 vW; varying vec3 vWP; varying vec3 vWN;")
      .replace(
        "#include <map_fragment>",
        `vec3 tg = texture2D(tGrass, vWP.xz * .22).rgb * vec3(.85, .95, .8);
         vec3 tf = texture2D(tForest, vWP.xz * .16).rgb;
         vec3 an = abs(normalize(vWN)); an = pow(an, vec3(3.)); an /= (an.x + an.y + an.z);
         vec3 tr = texture2D(tRock, vWP.zy * .09).rgb * an.x + texture2D(tRock, vWP.xz * .09).rgb * an.y + texture2D(tRock, vWP.xy * .09).rgb * an.z;
         // leito molhado: seixos mais escuros e saturados
         float peb = texture2D(tForest, vWP.xz * .5).g;
         vec3 tb = mix(texture2D(tPath, vWP.xz * .35).rgb * vec3(.7, .66, .58), texture2D(tRock, vWP.xz * .45 + .3).rgb * vec3(.55, .58, .52), smoothstep(.2, .6, peb));
         vec4 w = vW / max(dot(vW, vec4(1.)), 1e-3);
         diffuseColor.rgb *= tg * w.x + tf * w.y + tr * w.z * vec3(.8, .82, .8) + tb * w.w;`,
      );
  };
  const terrain = new T.Mesh(g, tmat);
  terrain.receiveShadow = true;
  terrain.castShadow = true;
  scene.add(terrain);

  // ---- pedras
  const rockMat = new T.MeshStandardMaterial({ map: rock, color: 0x9a9f96, roughness: 0.9 });
  const boulderGeo = (s) => {
    const bg = new T.IcosahedronGeometry(1, 3);
    const p = bg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new T.Vector3().fromBufferAttribute(p, i);
      const k = 1 + (vn(v.x * 1.7 + s, v.z * 1.7 + v.y * 1.3) - 0.5) * 0.55 + (vn(v.x * 4 + s, v.y * 4) - 0.5) * 0.12;
      v.multiplyScalar(k);
      v.y *= v.y < 0 ? 0.55 : 0.8;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    bg.computeVertexNormals();
    return bg;
  };
  const geos = [0, 1, 2, 3].map((s) => boulderGeo(s * 7.1));
  const addRock = (x, z, r, yOff = 0, sy = 1) => {
    const m = new T.Mesh(geos[Math.floor(rnd() * 4)], rockMat);
    m.position.set(x, heightAt(x, z) + r * 0.25 + yOff, z);
    m.scale.set(r * (0.9 + rnd() * 0.3), r * sy * (0.75 + rnd() * 0.3), r * (0.9 + rnd() * 0.3));
    m.rotation.y = rnd() * 6.28;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  // pedras no leito: o raio `r` passado ao rio é o raio na linha d'água
  const rockInWater = (river, r) => {
    const m = addRock(r.x, r.z, r.r * 1.1);
    m.scale.set(r.r * 1.1, r.r * 0.95, r.r * 1.1);
    m.position.y = river.waterAt(r.x, r.z)?.y ?? m.position.y;
  };
  // formações de pedra que emolduram a cachoeira
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const x = s * (4.4 + rnd() * 2.6 + k * 0.25), z = cliffZ(x) + 0.6 + rnd() * 1.4;
      const m = addRock(x, z, 2.2 + rnd() * 1.2, k * 1.9 - heightAt(x, z) + POOL.y - 0.8, 1.3);
      m.position.y = POOL.y - 1 + k * 2.05;
    }
    addRock(s * 7.5, -33 - s * 2, 1.4);
  }
  // pedras na margem do poço e espalhadas nas margens
  for (let i = 0; i < 60; i++) {
    const row = lowerRows[Math.floor(rnd() * lowerRows.length)];
    const side = rnd() < 0.5 ? -1 : 1, off = row.w * 0.5 + 0.3 + rnd() * 2.5;
    addRock(row.x - row.tz * side * off, row.z + row.tx * side * off, 0.25 + rnd() * 0.7);
  }

  // entrada de caverna escondida atrás da cortina (teste de transparência)
  const cave = new T.Mesh(new T.CircleGeometry(1.7, 24, 0, Math.PI), new T.MeshBasicMaterial({ color: 0x050605 }));
  cave.scale.set(1, 1.5, 1);
  cave.position.set(0, POOL.y - 0.1, cliffZ(0) + 0.75);
  scene.add(cave);

  // ---- ponte de madeira velha sobre a parte funda
  const bridge = new T.Group();
  const wmat = new T.MeshStandardMaterial({ map: wood, color: 0x8a7a68, roughness: 0.9 });
  const by = -1.15;
  const deck = new T.Mesh(new T.BoxGeometry(16, 0.18, 2.4), wmat);
  deck.position.set(4, by, 40);
  bridge.add(deck);
  for (const z of [38.9, 41.1]) {
    const rail = new T.Mesh(new T.BoxGeometry(16, 0.12, 0.12), wmat);
    rail.position.set(4, by + 0.95, z);
    bridge.add(rail);
    for (let x = -3.5; x <= 11.6; x += 2.5) {
      const post = new T.Mesh(new T.BoxGeometry(0.16, 1.0, 0.16), wmat);
      post.position.set(x, by + 0.5, z);
      bridge.add(post);
      if (x > -0.5 && x < 9) {
        const pile = new T.Mesh(new T.CylinderGeometry(0.16, 0.18, 4.2, 8), wmat);
        pile.position.set(x, by - 2.1, z);
        bridge.add(pile);
      }
    }
  }
  bridge.traverse((m) => m.isMesh && (m.castShadow = m.receiveShadow = true));
  scene.add(bridge);

  // ---- água
  const upper = createRiver({ points: UPPER, heightAt, opts: { rocks: UPPER_ROCKS } });
  const lower = createRiver({ points: LOWER, heightAt, opts: { rocks: STREAM_ROCKS } });
  for (const r of STREAM_ROCKS) rockInWater(lower, r);
  for (const r of UPPER_ROCKS) rockInWater(upper, r);
  const pool = createLake({ center: { x: POOL.x, z: POOL.z }, radius: POOL.r * 1.1, y: POOL.y, depth: POOL.depth, heightAt, opts: { shoreNoise: 0.6 } });
  const lake = createLake({ center: { x: LAKE.x, z: LAKE.z }, radius: LAKE.r * 1.12, y: LAKE.y, depth: LAKE.depth, heightAt, opts: { seed: 4 } });
  const fall = createWaterfall({ top: { x: 0, y: 14.0, z: -40.3 }, bottom: { x: 0, y: POOL.y, z: -38.2 }, width: 4.6 });
  const splashes = createSplashes();
  const waters = [upper, lower, pool, lake, fall];
  for (const w of waters) scene.add(w.object);
  scene.add(splashes.object);

  // ---- árvores (pinheiros e cedros simples)
  const trunkGeo = new T.CylinderGeometry(0.12, 0.28, 1, 7);
  trunkGeo.translate(0, 0.5, 0);
  const crownGeo = new T.ConeGeometry(1, 1, 9, 3);
  crownGeo.translate(0, 0.5, 0);
  const N = 520;
  const trunks = new T.InstancedMesh(trunkGeo, new T.MeshStandardMaterial({ map: bark, color: 0x6a5444, roughness: 1 }), N);
  const crowns = new T.InstancedMesh(crownGeo, new T.MeshStandardMaterial({ color: 0x2c4a2a, roughness: 1, flatShading: true }), N * 3);
  let nt = 0, nc = 0;
  const m4 = new T.Matrix4(), q = new T.Quaternion(), col = new T.Color();
  const waterFns = [upper, lower, pool, lake];
  for (let tries = 0; tries < 9000 && nt < N; tries++) {
    const x = X0 + 3 + rnd() * (X1 - X0 - 6), z = Z0 + 3 + rnd() * (Z1 - Z0 - 6);
    const h = heightAt(x, z);
    const wl = waterLevelNear(x, z);
    if (wl.d < 3.5 + rnd() * 3) continue;
    if (Math.abs(x) < 9 && z > -60 && z < -26 && h < 12) continue; // vista da cachoeira livre
    const slope = Math.abs(heightAt(x + 1, z) - heightAt(x - 1, z)) + Math.abs(heightAt(x, z + 1) - heightAt(x, z - 1));
    if (slope > 1.4) continue;
    if (waterFns.some((w) => w.waterAt(x, z))) continue;
    const H = 7 + rnd() * 11;
    m4.compose(new T.Vector3(x, h - 0.2, z), q.identity(), new T.Vector3(1, H * 0.55, 1));
    trunks.setMatrixAt(nt++, m4);
    const tiers = 3;
    for (let k = 0; k < tiers; k++) {
      const r = (H * 0.14) * (1 - k * 0.24), hh = H * (0.45 - k * 0.06);
      m4.compose(new T.Vector3(x, h + H * 0.28 + k * H * 0.2, z), q.setFromAxisAngle(new T.Vector3(0, 1, 0), rnd() * 6), new T.Vector3(r, hh, r));
      crowns.setMatrixAt(nc, m4);
      crowns.setColorAt(nc++, col.setHSL(0.3 + rnd() * 0.06, 0.32 + rnd() * 0.15, 0.32 + rnd() * 0.1));
    }
  }
  trunks.count = nt;
  crowns.count = nc;
  for (const m of [trunks, crowns]) { m.castShadow = m.receiveShadow = true; scene.add(m); }

  // ---- cápsula de referência (1,8 m)
  const cap = new T.Mesh(new T.CapsuleGeometry(0.3, 1.2, 6, 14), new T.MeshStandardMaterial({ color: 0xa4382c, roughness: 0.7 }));
  cap.castShadow = true;
  scene.add(cap);
  const placeCap = (x, z) => {
    const w = lower.waterAt(x, z);
    const ground = heightAt(x, z);
    cap.position.set(x, ground + 0.9, z);
    return w;
  };

  // ---- vistas
  const VIEWS = {
    bank: { cam: [-9.2, 0.0 + 1.65, 9], look: [1, -1.5, 22], cap: [-7.4, 11] },
    rapids: { cam: [6.5, 1.2, 9.5], look: [-2, -1.8, 18], cap: [5.6, 14.5] },
    above: { cam: [26, 30, 26], look: [0, -1, 8], cap: [-7.4, 11] },
    fall: { cam: [7.5, 2.4, -22.5], look: [0, 6.5, -38.5], cap: [9.5, -29.5] },
    cave: { cam: [4.6, 1.5, -31.5], look: [0, 2.6, -39.5], cap: [9.5, -29.5] },
    shallow: { cam: [-4.8, 1.8, -10.2], look: [0.3, -0.6, -6.6], cap: [-5.6, -8.5] },
    bridge: { cam: [5, by + 1.7, 40], look: [1, -3.3, 56], cap: [6.5, 40] },
    lake: { cam: [-24, -1.6, 72], look: [-6, -3.6, 92], cap: [-22, 73] },
    wade: { cam: [0.2, 1.3, -14.0], look: [3.4, -0.1, -17.6], cap: [3.4, -17.6] },
    top: { cam: [-6, 16.2, -52], look: [0, 13.6, -40], cap: [-12, -60] },
  };
  const view = VIEWS[Q.get("view") || "bank"] || VIEWS.bank;
  const parse = (s) => s.split(",").map(Number);
  const camPos = Q.get("cam") ? parse(Q.get("cam")) : view.cam;
  const look = Q.get("look") ? parse(Q.get("look")) : view.look;
  // a vista "bank" fica em pé na margem: corrige a altura pelo terreno
  if (!Q.get("cam")) camPos[1] = Math.max(camPos[1], heightAt(camPos[0], camPos[2]) + 1.65);
  camera.position.set(...camPos);
  camera.lookAt(...look);
  const capW = placeCap(...view.cap);
  sun.target.position.set(look[0], 0, look[2]);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 90);

  // ---- laço
  const wadeMode = Q.get("view") === "wade";
  let t0 = +(Q.get("t") || 12), last = performance.now(), simT = t0, stepT = 0;
  const info = document.getElementById("info");
  function frame(t, dt) {
    for (const w of waters) w.update(t, camera, sun);
    if (wadeMode) {
      // a cápsula caminha pela água rasa espirrando
      const x = 3.4 + Math.sin(t * 0.5) * 1.6, z = -17.6 + Math.cos(t * 0.5) * 0.6;
      const w = placeCap(x, z);
      stepT -= dt;
      if (w && w.depth > 0.02 && stepT <= 0) { splashes.emit(x + 0.15, w.y, z, 10); stepT = 0.3; }
    }
    splashes.update(dt);
    renderer.render(scene, camera);
  }
  function resize() {
    const w = +(Q.get("w") || innerWidth), h = +(Q.get("h") || innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();
  window.__setTime = (t) => { const dt = Math.max(0, t - simT) || 1 / 60; simT = t; frame(t, Math.min(dt, 0.1)); return renderer.info.render; };
  window.__h = heightAt;
  window.__waterAt = (x, z) => [upper, lower, pool, lake].map((w) => w.waterAt(x, z)).find(Boolean) ?? null;
  window.__stats = () => {
    let tris = 0;
    for (const w of waters) w.object.traverse((m) => m.isMesh && m.geometry.index && (tris += (m.geometry.index.count / 3) * (m.geometry.instanceCount ?? 1)));
    const calls = [];
    for (const w of waters) w.object.traverse((m) => m.isMesh && calls.push(m.name));
    return { waterTris: tris, waterMeshes: calls.length, names: calls, render: { ...renderer.info.render }, capWater: capW };
  };
  if (!Q.get("still")) {
    renderer.setAnimationLoop(() => {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      simT += dt;
      frame(simT, dt);
      info.textContent = `tris ${renderer.info.render.triangles}  calls ${renderer.info.render.calls}`;
    });
  } else frame(simT, 1 / 60);
  window.__ready = true;
}
build().catch((e) => { console.error(e); window.__error = String(e?.stack || e); });
