// Prévia do kit de arquitetura (kit-arq.html).
// Parâmetros: ?only=a,b  ?az=35&el=18&dist=12  ?tx=&ty=&tz= (alvo)  ?fov=40  ?debug=1  ?night=1  ?label=0
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import * as K from "./arquitetura.js";

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? parseFloat(Q.get(k)) : d);
window.__errors = [];
addEventListener("error", (e) => window.__errors.push(String(e.message)));

const PIECES = [
  ["torii", () => K.toriiGate()],
  ["toriiStone", () => K.toriiGate({ color: "stone", height: 4.5, width: 3.6, weathered: 0.8 })],
  ["toriiWood", () => K.toriiGate({ color: "wood", height: 5, width: 4.4 })],
  ["lanternKasuga", () => K.stoneLantern({ kind: "kasuga" })],
  ["lanternLit", () => K.stoneLantern({ kind: "kasuga", lit: true, moss: 0.3 })],
  ["lanternYukimi", () => K.stoneLantern({ kind: "yukimi" })],
  ["lanternSmall", () => K.stoneLantern({ kind: "small", lit: true })],
  ["buddha", () => K.buddhaStatue()],
  ["jizo", () => K.buddhaStatue({ kind: "jizo" })],
  ["temple", () => K.templeHall?.()],
  ["templeRuined", () => K.templeHall?.({ ruined: 0.9, seed: 4 })],
  ["templeIntact", () => K.templeHall?.({ ruined: 0 })],
  ["bellTower", () => K.bellTower?.()],
  ["smallShrine", () => K.smallShrine?.()],
  ["stairs", () => K.stoneStairs({ steps: 12 })],
  ["minka", () => K.minkaHouse?.()],
  ["minkaRuined", () => K.minkaHouse?.({ ruined: 0.8 })],
  ["well", () => K.well?.()],
  ["fence", () => K.woodenFence?.()],
  ["fenceBroken", () => K.woodenFence?.({ broken: 0.7 })],
  ["paddy", () => K.ricePaddyAbandoned?.()],
  ["cart", () => K.woodenCart?.()],
  ["clutter", () => K.clutter?.({ kind: "mixed" })],
  ["pots", () => K.clutter?.({ kind: "pots" })],
  ["straw", () => K.clutter?.({ kind: "straw" })],
  ["dojo", () => K.dojo?.()],
  ["dojoGate", () => K.dojoGate?.()],
  ["stoneWall", () => K.stoneWall?.({ length: 10, height: 3 })],
  ["bridge", () => K.archedBridge?.()],
  ["tent", () => K.tent?.()],
  ["lean", () => K.tent?.({ kind: "lean" })],
  ["palisade", () => K.palisade?.({ gate: true })],
  ["campfire", () => K.campfire?.()],
  ["weaponRack", () => K.weaponRack?.()],
  ["crateStack", () => K.crateStack?.()],
  ["watchTower", () => K.watchTower?.()],
  ["banner", () => K.bannerPole?.()],
  ["caveAltar", () => K.caveAltar?.()],
  ["scroll", () => K.scrollPedestal?.()],
  ["restShrine", () => K.restShrine?.()],
];

const night = Q.get("night") === "1";
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = night ? 1.1 : 1.0;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const skyC = night ? 0x1a2230 : 0xbfcbd0;
scene.background = new THREE.Color(skyC);
scene.fog = new THREE.Fog(skyC, 70, 300);
const hemi = new THREE.HemisphereLight(night ? 0x3a4a66 : 0xcfdceb, night ? 0x1a1610 : 0x5e5444, night ? 0.35 : 1.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(night ? 0x8ea4d0 : 0xfff0da, night ? 0.25 : 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const tl = new THREE.TextureLoader();
const grass = tl.load(`${import.meta.env.BASE_URL}textures/terrain_grass_albedo.webp`);
grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
grass.repeat.set(120, 120);
grass.colorSpace = THREE.SRGBColorSpace;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ map: grass, color: 0xc8c6a8, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const only = Q.get("only")?.split(",");
const list = PIECES.filter(([n]) => !only || only.includes(n));
const built = [];
for (const [name, fn] of list) {
  try {
    const g = fn();
    if (!g) continue;
    built.push({ name, g });
  } catch (e) {
    console.error(name, e);
    window.__errors.push(name + ": " + e.message);
  }
}
// grade
const cols = Math.ceil(Math.sqrt(built.length * 1.4));
let x = 0, z = 0, rowD = 0, col = 0;
const capMat = new THREE.MeshStandardMaterial({ color: 0xb04030, roughness: 0.6 });
const all = new THREE.Box3();
for (const b of built) {
  const bb = new THREE.Box3().setFromObject(b.g);
  const w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z;
  if (col >= cols) { col = 0; x = 0; z += rowD + 4; rowD = 0; }
  if (built.length > 1) b.g.position.set(x - bb.min.x, 0, z - bb.min.z);
  scene.add(b.g);
  // cápsula de referência de 1,8 m
  const cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.3, 4, 10), capMat);
  cap.position.set(b.g.position.x + bb.max.x + 0.6, 0.9, b.g.position.z + bb.max.z + 0.2);
  cap.castShadow = true;
  scene.add(cap);
  b.box = new THREE.Box3().setFromObject(b.g);
  all.union(b.box);
  x += w + 5;
  rowD = Math.max(rowD, d);
  col++;
  for (const L of (b.g.userData.lights || []).slice(0, 4)) {
    const pl = new THREE.PointLight(L.color, L.intensity * (night ? 3 : 1.5), 9, 2);
    pl.position.set(L.x, L.y, L.z).add(b.g.position);
    pl.userData.L = L;
    scene.add(pl);
    b.pls = (b.pls || []).concat(pl);
  }
  if (Q.get("debug") === "1") drawDebug(b.g);
}

function drawDebug(g) {
  const ud = g.userData;
  const pts = [];
  const Y = 0.06;
  for (const c of ud.colliders || []) {
    if (c.type === "circle") {
      for (let i = 0; i < 24; i++) {
        const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2;
        pts.push(c.x + Math.cos(a0) * c.r, Y, c.z + Math.sin(a0) * c.r, c.x + Math.cos(a1) * c.r, Y, c.z + Math.sin(a1) * c.r);
      }
    } else {
      const dx = c.x2 - c.x1, dz = c.z2 - c.z1, l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * c.r, nz = (dx / l) * c.r;
      pts.push(c.x1 + nx, Y, c.z1 + nz, c.x2 + nx, Y, c.z2 + nz, c.x1 - nx, Y, c.z1 - nz, c.x2 - nx, Y, c.z2 - nz);
      pts.push(c.x1, Y + 1.2, c.z1, c.x2, Y + 1.2, c.z2);
    }
  }
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0xff2020, depthTest: false }));
  lines.renderOrder = 10;
  g.add(lines);
  const fp = [];
  for (const f of ud.floors || []) {
    const c = Math.cos(f.rot || 0), s = Math.sin(f.rot || 0);
    const P = (lx, lz) => [f.x + lx * c + lz * s, f.h + 0.03, f.z - lx * s + lz * c];
    const q = [P(-f.w / 2, -f.d / 2), P(f.w / 2, -f.d / 2), P(f.w / 2, f.d / 2), P(-f.w / 2, f.d / 2)];
    for (let i = 0; i < 4; i++) fp.push(...q[i], ...q[(i + 1) % 4]);
  }
  const fl = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(fp.length ? fp : [0, 0, 0, 0, 0, 0], 3)), new THREE.LineBasicMaterial({ color: 0x20e0ff, depthTest: false }));
  fl.renderOrder = 10;
  g.add(fl);
  if (ud.heightAt) {
    const bb = new THREE.Box3().setFromObject(g);
    const hp = [];
    for (let xx = bb.min.x; xx <= bb.max.x; xx += 0.3)
      for (let zz = bb.min.z; zz <= bb.max.z; zz += 0.3) {
        const h = ud.heightAt(xx - g.position.x, zz - g.position.z);
        if (h != null) hp.push(xx - g.position.x, h + 0.03, zz - g.position.z);
      }
    const pm = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(hp, 3)), new THREE.PointsMaterial({ color: 0xffe020, size: 3, sizeAttenuation: false, depthTest: true }));
    g.add(pm);
  }
  if (ud.rewardPoint) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.05), new THREE.MeshBasicMaterial({ color: 0x00ff00, depthTest: false }));
    m.position.set(ud.rewardPoint.x, ud.rewardPoint.y, ud.rewardPoint.z);
    m.renderOrder = 11;
    g.add(m);
  }
}

// câmera
const camera = new THREE.PerspectiveCamera(num("fov", 40), innerWidth / innerHeight, 0.1, 800);
const focus = only && built.length === 1 ? built[0].box : all;
const ctr = focus.getCenter(new THREE.Vector3());
const sz = focus.getSize(new THREE.Vector3());
const target = new THREE.Vector3(num("tx", ctr.x), num("ty", Math.min(ctr.y, sz.y * 0.45)), num("tz", ctr.z));
const az = (num("az", 35) * Math.PI) / 180, el = (num("el", 18) * Math.PI) / 180;
const rad = Math.max(sz.x, sz.y * 1.3, sz.z) * 0.5 + 0.5;
const dist = num("dist", (rad / Math.tan((camera.fov * Math.PI) / 360)) * 1.25);
camera.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(target);
controls.update();
// sombra ajustada ao foco
const sr = Math.max(sz.x, sz.z, sz.y) * 0.75 + 4;
sun.position.copy(ctr).add(new THREE.Vector3(-0.55, 0.75, 0.45).normalize().multiplyScalar(sr * 2.5));
sun.target.position.copy(ctr);
Object.assign(sun.shadow.camera, { left: -sr, right: sr, top: sr, bottom: -sr, near: 0.5, far: sr * 6 });
sun.shadow.camera.updateProjectionMatrix();

// verificação: pisos e heightAt devem coincidir com a geometria visível (raio de cima para baixo)
if (Q.get("check") === "1") {
  const rc = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  window.__check = built.map((b) => {
    b.g.updateMatrixWorld(true);
    const solid = [];
    b.g.traverse((o) => o.isMesh && o.material?.name?.startsWith("kit:") && !/fire|smoke|halo|vine|grass|glow|paper|water|cloth|scroll|smokeAdd/.test(o.material.name) && solid.push(o));
    const hit = (x, z, maxY) => {
      rc.set(new THREE.Vector3(x + b.g.position.x, maxY, z + b.g.position.z), down);
      rc.far = 50;
      const hs = rc.intersectObjects(solid, false);
      return hs.length ? hs[0].point.y : null;
    };
    const out = { name: b.name, floors: [], heightAt: { n: 0, bad: 0, worst: 0, floating: [] } };
    for (const f of b.g.userData.floors || []) {
      const y = hit(f.x, f.z, f.h + 0.5);
      out.floors.push({ h: f.h, hit: y == null ? null : +y.toFixed(3), ok: y != null && Math.abs(y - f.h) < 0.12 });
    }
    const ha = b.g.userData.heightAt;
    if (ha) {
      const bb = new THREE.Box3().setFromObject(b.g);
      for (let x = bb.min.x; x <= bb.max.x; x += 0.37)
        for (let z = bb.min.z; z <= bb.max.z; z += 0.37) {
          const lx = x - b.g.position.x, lz = z - b.g.position.z;
          const h = ha(lx, lz);
          if (h == null) continue;
          const y = hit(lx, lz, h + 0.45);
          out.heightAt.n++;
          // só conta como erro quando a superfície caminhável fica ACIMA da geometria (flutuando);
          // acertos mais altos são adereços sobre o piso
          const err = y == null ? 9 : h - y;
          if (err > 0.2) { out.heightAt.bad++; if (out.heightAt.floating.length < 6) out.heightAt.floating.push([+lx.toFixed(2), +lz.toFixed(2), +h.toFixed(2), y == null ? null : +y.toFixed(2)]); }
          out.heightAt.worst = Math.max(out.heightAt.worst, +err.toFixed(3));
        }
    }
    return out;
  });
}
window.__stats = built.map((b) => ({ name: b.name, ...b.g.userData.stats, colliders: b.g.userData.colliders?.length ?? 0, floors: b.g.userData.floors?.length ?? 0, lights: b.g.userData.lights?.length ?? 0 }));
document.getElementById("info").textContent = Q.get("label") === "0" ? "" : built.map((b) => `${b.name}: ${b.g.userData.stats.tris} tris, ${b.g.userData.stats.drawCalls} dc`).join("\n");

let loaded = false;
THREE.DefaultLoadingManager.onLoad = () => (loaded = true);
let frames = 0;
const t0 = performance.now();
function loop() {
  const t = (performance.now() - t0) / 1000;
  for (const b of built) {
    b.g.userData.update?.(t);
    for (const pl of b.pls || []) if (pl.userData.L.flicker) pl.intensity = pl.userData.L.intensity * (night ? 3 : 1.5) * (0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 7.3));
  }
  controls.update();
  renderer.render(scene, camera);
  frames++;
  if (loaded && frames > 20) window.__ready = true;
  requestAnimationFrame(loop);
}
loop();
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
