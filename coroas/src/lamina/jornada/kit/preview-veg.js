// Prévia do kit de vegetação: /kit-veg.html?scene=forest|kit|cedar|bamboo|maple|stress
//   &cam=x,y,z (y relativo ao chão) &look=x,y,z &fov=55 &t=segundos &wind=1 &shadow=2048 &q=1 (sem HUD)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadVegetation, createFlora, createFallingLeaves, createGroundCover, floraTriangles, FLORA_KINDS, WIND } from './vegetacao.js';

const Q = new URLSearchParams(location.search);
const SCENE = Q.get('scene') ?? 'forest';
const num3 = (k) => Q.get(k)?.split(',').map(Number);
const BASE = import.meta.env.BASE_URL;
const hud = document.getElementById('hud');
if (Q.get('q')) hud.style.display = 'none';

// ------------------------------------------------------------------ renderer, luz, céu
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(Q.get('exp') ?? 1.05);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const fogCol = new THREE.Color(0xaebcbc);
scene.fog = new THREE.FogExp2(fogCol, Number(Q.get('fog') ?? 0.012));
scene.background = fogCol;
const camera = new THREE.PerspectiveCamera(Number(Q.get('fov') ?? 55), innerWidth / innerHeight, 0.1, 900);

const sunDir = new THREE.Vector3(-0.45, 0.62, -0.5).normalize();
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(600, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: sunDir }, fogc: { value: fogCol } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 sun; uniform vec3 fogc;
      void main(){ float h = clamp(vD.y, -0.1, 1.);
        vec3 top = vec3(.30,.45,.68), hor = fogc * 1.02;
        vec3 c = mix(hor, top, smoothstep(0.0, 0.55, h));
        float s = max(dot(vD, sun), 0.);
        c += vec3(1.,.93,.8) * (pow(s, 12.) * .25 + pow(s, 600.) * 3.);
        gl_FragColor = vec4(c, 1.); }`,
  }),
);
sky.renderOrder = -1;
scene.add(sky);
const hemi = new THREE.HemisphereLight(0xc4d6e6, 0x4f5636, Number(Q.get('hemi') ?? 1.35));
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.0);
sun.castShadow = true;
const SM = Number(Q.get('shadow') ?? 2048);
sun.shadow.mapSize.set(SM, SM);
const sc = sun.shadow.camera;
sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 1; sc.far = 220;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// ------------------------------------------------------------------ terreno
const terrainAmp = SCENE.startsWith('kit') ? 0 : 1;
function heightAt(x, z) {
  return terrainAmp * (1.4 * Math.sin(x * 0.045 + 0.6) * Math.cos(z * 0.038) + 0.55 * Math.sin(x * 0.12 + z * 0.07) + 0.25 * Math.cos(x * 0.21 - z * 0.17) + (SCENE === 'forest' ? 3 * Math.max(0, (-x + z - 60) / 40) : 0));
}
// trilha: curva que atravessa a cena
const pathPts = [[6, 40], [4, 20], [-2, 4], [-6, -12], [-4, -30], [4, -50]];
function pathDist(x, z) {
  let d = 1e9;
  for (let i = 0; i < pathPts.length - 1; i++) {
    const [ax, az] = pathPts[i], [bx, bz] = pathPts[i + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    d = Math.min(d, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return d;
}
const zones = {
  cedar: { x: -24, z: -18, r: 30 },
  bamboo: { x: 32, z: -22, r: 17 },
  maple: { x: 12, z: 20, r: 12 },
};
const inZone = (z, x, y, k = 1) => Math.hypot(x - z.x, y - z.z) < z.r * k;
function forestFloor(x, z) {
  // 1 = chão de floresta (serrapilheira), 0 = clareira de capim
  const a = Math.max(0, 1 - Math.hypot(x - zones.cedar.x, z - zones.cedar.z) / (zones.cedar.r + 4));
  const b = Math.max(0, 1 - Math.hypot(x - zones.bamboo.x, z - zones.bamboo.z) / (zones.bamboo.r + 3));
  return Math.min(1, Math.max(a, b) * 2.2);
}
async function buildTerrain() {
  const tl = new THREE.TextureLoader();
  const tex = async (n) => { const t = await tl.loadAsync(`${BASE}textures/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const [forest, grass, path] = await Promise.all([tex('terrain_forest_albedo'), tex('terrain_grass_albedo'), tex('terrain_path_albedo')]);
  const size = SCENE === 'stress' ? 260 : 180, seg = SCENE === 'stress' ? 200 : 180;
  const g = new THREE.PlaneGeometry(size, size, seg, seg);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const mix = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, heightAt(x, z));
    mix[i * 2] = SCENE.startsWith('kit') ? 0.35 : 1 - forestFloor(x, z);
    mix[i * 2 + 1] = SCENE === 'forest' ? Math.max(0, 1 - pathDist(x, z) / 1.6) : 0;
  }
  g.setAttribute('aMix', new THREE.BufferAttribute(mix, 2));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: forest, roughness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tGrass = { value: grass };
    sh.uniforms.tPath = { value: path };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMix; varying vec2 vMix; varying vec2 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix; vW = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGrass, tPath; varying vec2 vMix; varying vec2 vW;')
      .replace('#include <map_fragment>', `
        vec3 cF = mix(texture2D(map, vW * 0.13).rgb, texture2D(map, vW * 0.41 + 0.37).rgb, 0.5) * 0.85;
        vec3 cG = texture2D(tGrass, vW * 0.18).rgb * vec3(0.85, 0.9, 0.75);
        vec3 cP = texture2D(tPath, vW * 0.25).rgb;
        float n = 0.5 + 0.22 * (sin(vW.x * 0.071) * sin(vW.y * 0.093) + 0.6 * sin(vW.x * 0.23 + vW.y * 0.17) + 0.3 * sin(vW.x * 0.61 - vW.y * 0.53));
        float g = smoothstep(0.25, 0.75, vMix.x + (n - 0.5) * 0.8);
        vec3 c = mix(cF, cG, g);
        c = mix(c, cP, smoothstep(0.1, 0.6, vMix.y));
        diffuseColor.rgb *= c;`);
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// ------------------------------------------------------------------ distribuição
function rng(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }
/** amostragem com distância mínima (rejeição + grade) */
function scatter({ n, inside, minD, R, tries = 30 }) {
  const out = [];
  const cell = minD, grid = new Map();
  const key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  for (let k = 0; k < n * tries && out.length < n; k++) {
    const [x, z] = inside(R);
    if (x === undefined) continue;
    let ok = true;
    const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    for (let i = -1; i <= 1 && ok; i++) for (let j = -1; j <= 1 && ok; j++) for (const q of grid.get(`${gx + i},${gz + j}`) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < minD) { ok = false; break; }
    if (!ok) continue;
    out.push([x, z]);
    const kk = key(x, z);
    if (!grid.has(kk)) grid.set(kk, []);
    grid.get(kk).push([x, z]);
  }
  return out;
}
const disc = (c, r) => (R) => { const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r; return [c.x + Math.cos(a) * d, c.z + Math.sin(a) * d]; };
const inst = (pts, R, sMin, sMax, v) => pts.map(([x, z]) => ({ x, z, y: heightAt(x, z), s: sMin + (sMax - sMin) * R(), r: R() * Math.PI * 2, v: v ? v(R, x, z) : R() }));
const notPath = (f, w = 2.5) => (R) => { const p = f(R); return pathDist(p[0], p[1]) < w ? [] : p; };

const handles = [];
const add = (h) => { handles.push(h); scene.add(h.object); return h; };
let leaves = null, cover = null;
const allColliders = [];

async function buildForest() {
  const R = rng(1234);
  // bosque de sugi: alguns anciões gigantes
  const cz = zones.cedar;
  const cedarPts = scatter({ n: 34, inside: notPath(disc(cz, cz.r), 3.5), minD: 7, R });
  const cedars = inst(cedarPts, R, 0.8, 1.2);
  cedars.forEach((c, i) => { if (i % 6 === 0) { c.s = 1.35 + R() * 0.25; c.v = 0.45; } });
  add(createFlora('cedar', cedars));
  const young = inst(scatter({ n: 22, inside: notPath(disc(cz, cz.r + 4), 3), minD: 5, R }), R, 0.6, 1.1, (R) => R() * 0.66);
  add(createFlora('cedarYoung', young));
  const nearCedar = (R, rad = 4) => { const c = cedars[Math.floor(R() * cedars.length)]; const a = R() * 6.28, d = 1 + R() * rad * c.s; return [c.x + Math.cos(a) * d, c.z + Math.sin(a) * d]; };
  add(createFlora('mossRock', inst(scatter({ n: 40, inside: notPath((R) => (R() < 0.5 ? nearCedar(R, 5) : disc(cz, cz.r)(R)), 2.5), minD: 2.2, R }), R, 0.35, 1.6)));
  add(createFlora('moss', inst(scatter({ n: 160, inside: notPath((R) => (R() < 0.6 ? nearCedar(R, 3.5) : disc(cz, cz.r)(R)), 1.5), minD: 0.9, R }), R, 0.6, 1.6)));
  add(createFlora('fern', inst(scatter({ n: 650, inside: notPath(disc(cz, cz.r + 3), 1.6), minD: 0.9, R }), R, 0.7, 1.3)));
  add(createFlora('log', inst(scatter({ n: 5, inside: notPath(disc(cz, cz.r - 4), 5), minD: 8, R }), R, 0.8, 1.1)));
  add(createFlora('stump', inst(scatter({ n: 4, inside: notPath(disc(cz, cz.r - 3), 3), minD: 8, R }), R, 0.8, 1.1)));
  add(createFlora('shrub', inst(scatter({ n: 18, inside: notPath(disc(cz, cz.r + 6), 2), minD: 3, R }), R, 0.7, 1.2, (R) => R() * 0.66)));
  // bambuzal: colmos em touceiras
  const bz = zones.bamboo;
  const bam = scatter({ n: 650, inside: notPath(disc(bz, bz.r), 2), minD: 0.62, R });
  // bambuzal mais alto no meio, colmos mais baixos e finos na borda
  add(createFlora('bamboo', inst(bam, R, 0.75, 1.2).map((b) => ({ ...b, s: b.s * (1 - 0.35 * (Math.hypot(b.x - bz.x, b.z - bz.z) / bz.r) ** 2) }))));
  // bordos de outono junto à trilha
  const mz = zones.maple;
  add(createFlora('maple', inst(scatter({ n: 9, inside: notPath(disc(mz, mz.r), 3.5), minD: 6, R }), R, 1.0, 1.5), { season: 'autumn' }));
  add(createFlora('maple', inst(scatter({ n: 3, inside: notPath(disc({ x: -8, z: 22 }, 8), 3), minD: 6, R }), R, 0.9, 1.3), { season: 'green' }));
  add(createFlora('shrub', inst(scatter({ n: 14, inside: notPath(disc(mz, mz.r + 4), 2.2), minD: 2.5, R }), R, 0.7, 1.2)));
  // pinheiros no alto da encosta
  add(createFlora('pine', inst(scatter({ n: 9, inside: notPath(disc({ x: -45, z: 45 }, 22), 2), minD: 9, R }), R, 0.9, 1.2)));
  add(createFlora('grassTall', inst(scatter({ n: 60, inside: notPath(disc({ x: 18, z: 4 }, 16), 2), minD: 1.2, R }), R, 0.8, 1.2).filter((p) => forestFloor(p.x, p.z) < 0.3)));
  add(createFlora('stump', [{ x: 1.5, z: 0.5, y: heightAt(1.5, 0.5), s: 1, r: 0.3, v: 0.9 }]));
  leaves = createFallingLeaves({ center: { x: mz.x, y: heightAt(mz.x, mz.z), z: mz.z }, radius: 13, height: 10, count: 220, color: 'red' });
  scene.add(leaves.object);
  cover = createGroundCover({
    heightAt, radius: 26,
    maskAt: (x, z) => { const p = pathDist(x, z); if (p < 1.1) return 0; const f = forestFloor(x, z); return Math.min(1, (p - 1.1) / 1.5) * (1 - f * 0.92); },
    kinds: [{ kind: 'grass', density: 3.2 }, { kind: 'flowers', density: 0.2 }, { kind: 'fern', density: 0.03 }],
  });
  scene.add(cover.object);
}

async function buildKit(small) {
  // fileira com as variantes de cada espécie, da esquerda para a direita
  const rows = small
    ? [['mossRock', 3.2, 1, 4], ['log', 4, 1, 3], ['stump', 3.2, 1, 3], ['shrub', 2.2, 1, 3], ['fern', 1.6, 1, 3], ['grassTall', 1.6, 1, 2],
       ['grass', 0.9, 1, 2], ['flowers', 0.8, 1.3, 4], ['moss', 1.8, 1, 3], ['riceTuft', 0.8, 1, 2], ['reeds', 1.4, 1, 2]]
    : [['cedar', 11, 1, 3], ['cedarYoung', 6, 1, 3], ['maple', 9, 1, 3], ['pine', 9, 1, 3], ['bamboo', 1.4, 1, 3]];
  let x = 0;
  const totalW = rows.reduce((a, r) => a + r[1] * r[3] + (small ? 1 : 4), 0);
  x = -totalW / 2;
  for (const [kind, gap, s, n] of rows) {
    const list = [];
    for (let i = 0; i < n; i++) {
      x += gap / 2;
      const z = kind === 'log' ? 0 : 0;
      list.push({ x, z, y: heightAt(x, z), s, r: kind === 'log' ? Math.PI / 2 : 0.4, v: (i + 0.5) / n });
      x += gap / 2;
    }
    x += small ? 1 : 4;
    add(createFlora(kind, list, kind === 'maple' ? { season: Q.get('season') ?? 'autumn' } : {}));
  }
}

async function buildStress() {
  const R = rng(99);
  const cedars = inst(scatter({ n: 300, inside: disc({ x: 0, z: 0 }, 115), minD: 6, R }).filter(([x, z]) => Math.hypot(x - 40, z + 30) > 30), R, 0.8, 1.4);
  add(createFlora('cedar', cedars));
  const bam = scatter({ n: 1500, inside: disc({ x: 40, z: -30 }, 27), minD: 0.6, R });
  add(createFlora('bamboo', inst(bam, R, 0.75, 1.2)));
  cover = createGroundCover({ heightAt, radius: 26, kinds: [{ kind: 'grass', density: 3.2 }, { kind: 'flowers', density: 0.2 }, { kind: 'fern', density: 0.08 }] });
  scene.add(cover.object);
}

// ------------------------------------------------------------------ boneco de referência (1,8 m)
function capsule(x, z) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.24, 6, 12), new THREE.MeshStandardMaterial({ color: 0x8a2a22, roughness: 0.6 }));
  m.position.set(x, heightAt(x, z) + 0.9, z);
  m.castShadow = true;
  scene.add(m);
}

// ------------------------------------------------------------------ main
const t0 = performance.now();
const lib = await loadVegetation({ anisotropy: 4 });
if (SCENE === 'atlas') {
  window.__lib = lib;
  // folha de contato das texturas geradas
  document.body.innerHTML = '';
  document.body.style.cssText = 'background:#c0c0c0;overflow:auto;margin:0';
  for (const k of ['sugi', 'sugiN', 'pine', 'maple', 'bamboo', 'moss']) {
    const img = lib.T[k].image;
    img.style.cssText = `height:${k === 'foliage' ? 1024 : 512}px;margin:2px;vertical-align:top;background:${k === 'foliage' ? '#888' : 'none'}`;
    document.body.appendChild(img);
  }
  window.__ready = true;
  throw new Error('atlas only');
}
const tLoad = performance.now() - t0;
await buildTerrain();
if (SCENE === 'kit' || SCENE === 'kit2') await buildKit(SCENE === 'kit2');
else if (SCENE === 'stress') await buildStress();
else await buildForest();
const tBuild = performance.now() - t0 - tLoad;
capsule(...(num3('capsule') ?? (SCENE.startsWith('kit') ? [0, 3] : [2, 7])));

const defaults = {
  forest: [[7, 1.7, 15], [-14, 6, -14]],
  cedar: [[-6, 1.7, -8], [-20, 7, -18]],
  bamboo: [[22, 1.7, -14], [34, 5, -24]],
  maple: [[2, 1.7, 8], [12, 4, 20]],
  kit: [[0, 10, 62], [0, 11, 0]],
  kit2: [[0, 3.2, 13], [0, 0.6, 0]],
  stress: [[0, 1.8, 0], [-30, 6, -30]],
}[SCENE] ?? [[7, 1.7, 15], [-14, 6, -14]];
const cp = num3('cam') ?? defaults[0], lk = num3('look') ?? defaults[1];
camera.position.set(cp[0], heightAt(cp[0], cp[2]) + cp[1], cp[2]);
const target = new THREE.Vector3(lk[0], heightAt(lk[0], lk[2]) + lk[1], lk[2]);
camera.lookAt(target);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(target);
controls.update();

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const wind = { dir: WIND.dir, strength: Number(Q.get('wind') ?? 1) };
const tFix = Q.get('t') ? Number(Q.get('t')) : null;
let frames = 0, acc = 0, last = performance.now();
const stats = { load: Math.round(tLoad), build: Math.round(tBuild) };
window.__stats = stats;
function frame() {
  const now = performance.now();
  const t = tFix ?? now / 1000;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const c0 = performance.now();
  for (const h of handles) h.update(t, wind, Q.get('lod') === '0' ? undefined : camera.position);
  leaves?.update(t, dt, wind);
  cover?.update(t, wind, camera.position.x, camera.position.z);
  const cpu = performance.now() - c0;
  // sombra acompanha a câmera
  const f = target.clone().lerp(camera.position, 0.5);
  sun.target.position.copy(f);
  sun.position.copy(f).addScaledVector(sunDir, 120);
  renderer.render(scene, camera);
  frames++;
  acc += performance.now() - now;
  const info = renderer.info.render;
  Object.assign(stats, { calls: info.calls, triangles: info.triangles, frameMs: +(acc / frames).toFixed(1), updateMs: +cpu.toFixed(2) });
  if (frames > 3) window.__ready = true;
  if (frames % 15 === 1) hud.textContent = `${SCENE}  ${stats.calls} draw calls  ${(stats.triangles / 1e3).toFixed(0)}k tris  ${stats.frameMs} ms/frame (CPU)\ncarga ${stats.load} ms  montagem ${stats.build} ms`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// orçamento por espécie (console + window)
const per = {};
for (const k of FLORA_KINDS) per[k] = floraTriangles(k, k === 'maple' ? { season: 'autumn' } : {});
for (const k of ['cedar', 'cedarYoung', 'maple', 'pine', 'bamboo']) per[k + 'Lod'] = floraTriangles(k, { season: 'autumn', low: true });
stats.perKind = per;
setTimeout(() => { stats.handles = handles.map((h) => ({ name: h.object.name, ...h.stats, colliders: h.colliders.length })); }, 500);
if (cover) stats.cover = cover.stats;
console.log('[veg] triângulos por instância', JSON.stringify(per));
