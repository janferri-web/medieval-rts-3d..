/** Página de desenvolvimento: lobos (pelagens, poses, marchas) vistos de perto. */
import * as THREE from 'three';
import { createEnvironment, createSkyDome, SUN_DIRECTION } from '../render/Sky';
import { globalUniforms } from '../render/GlobalUniforms';
import { Wolf3D, WolfPose, loadWolfModel } from '../storm/WolfModel';

const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0.66, 0.76, 0.86);
scene.environment = createEnvironment(renderer);
scene.environmentIntensity = 0.55;
scene.add(createSkyDome());
const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.95, 0.87), 3.3);
sun.position.copy(SUN_DIRECTION).multiplyScalar(10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(new THREE.HemisphereLight(new THREE.Color(0.8, 0.84, 0.88), new THREE.Color(0.34, 0.33, 0.22), 0.5));
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x55663a, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);
globalUniforms.uNoise.value = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/noise.png`);
globalUniforms.uCloudParams.value.w = 0;

// ?model=lobo: lobo importado (Meshy) no esqueleto do jogo
if (params.get('model')) await loadWolfModel(params.get('model')!, 8);
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 200);
const speed = +(params.get('speed') ?? 0);
const lod = +(params.get('lod') ?? 0);
const poses = (params.get('pose') ?? 'stand,alert,growl,lie').split(',') as WolfPose[];
const t0 = performance.now();
const wolves = poses.map((_, i) => new Wolf3D(i % 3));
(document.getElementById('info') as HTMLElement).textContent = `geração: ${(performance.now() - t0).toFixed(0)} ms · ${poses.join(' · ')}`;
wolves.forEach((w, i) => {
  w.root.position.set((i - (wolves.length - 1) / 2) * 1.6, 0, 0);
  w.root.rotation.y = Math.PI / 2;
  w.pose = poses[i];
  if (lod) w.setLod(lod === 1 ? 50 : 200);
  scene.add(w.root);
});
if (params.has('bite')) wolves.forEach((w) => w.bite());
if (params.has('die')) wolves.forEach((w) => w.die());
const frames = +(params.get('frames') ?? 60);
const bf = +(params.get('bf') ?? 0);
for (let f = 0; f < frames; f++) {
  if (bf && f === frames - bf) wolves.forEach((w) => w.bite());
  for (const w of wolves) w.update(1 / 30, speed, 0, () => 0);
}
const yaw = +(params.get('yaw') ?? 0.5), pitch = +(params.get('pitch') ?? 0.15), dist = +(params.get('dist') ?? 7);
const ty = +(params.get('ty') ?? 0.5), tx = +(params.get('tx') ?? 0), tz = +(params.get('tz') ?? 0);
camera.position.set(tx + Math.sin(yaw) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * dist);
camera.lookAt(tx, ty, tz);
renderer.render(scene, camera);
(window as unknown as { __ready: boolean }).__ready = true;
renderer.setAnimationLoop(() => {
  if (params.has('anim')) for (const w of wolves) w.update(1 / 60, speed, 0, () => 0);
  renderer.render(scene, camera);
});
