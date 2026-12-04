/** Página de desenvolvimento: cavalos (pelagens, portes, arreios, marchas) vistos de perto. */
import * as THREE from 'three';
import { createEnvironment, createSkyDome, SUN_DIRECTION } from '../render/Sky';
import { globalUniforms } from '../render/GlobalUniforms';
import { Horse, loadHorseModels, type HorseModelId } from '../animals/HorseModel';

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

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 200);
const speed = +(params.get('speed') ?? 0);
const lod = +(params.get('lod') ?? 0);
const kingdom = new THREE.Color('#2f4f9a');
const t0 = performance.now();
const model = params.get('model') as HorseModelId | null;
if (model) await loadHorseModels([model], 8);
const horses = model ? [new Horse(0, { blanket: kingdom.clone(), model }), new Horse(0, { blanket: kingdom.clone() })] : [
  new Horse(0, { blanket: kingdom.clone() }),
  new Horse(2, { blanket: kingdom.clone(), barding: kingdom.clone(), heavy: true }),
  new Horse(1, { blanket: kingdom.clone() }),
  new Horse(3, { blanket: new THREE.Color('#7a6a52'), pack: true }),
];
(document.getElementById('info') as HTMLElement).textContent = `geração: ${(performance.now() - t0).toFixed(0)} ms`;
const only = params.get('only');
if (params.has('nobase')) for (const h of horses) if (Array.isArray(h.mesh.material)) h.mesh.material = [h.mesh.material[0], new THREE.MeshBasicMaterial({ visible: false })];
horses.forEach((h, i) => {
  if (only !== null && +only !== i) return;
  h.root.position.set(only !== null ? 0 : (i - 1.5) * 2.6, 0, 0);
  h.root.rotation.y = Math.PI / 2;
  if (lod) h.setLod(lod === 1 ? 60 : 200);
  scene.add(h.root);
});
const frames = +(params.get('frames') ?? 30);
for (const h of horses) {
  if (params.get('react')) h.react(params.get('react') as 'rear' | 'flinch');
  if (params.has('dead')) h.dead = true;
  if (params.has('graze')) Object.assign(h, { graze: 1, _gz: 1, grazeT: 99 });
}
for (let f = 0; f < frames; f++) for (const h of horses) h.update(1 / 30, speed, 0, () => 0);
const yaw = +(params.get('yaw') ?? 0.5), pitch = +(params.get('pitch') ?? 0.15), dist = +(params.get('dist') ?? (only !== null ? 5 : 11));
const ty = +(params.get('ty') ?? 1.0), tx = +(params.get('tx') ?? 0), tz = +(params.get('tz') ?? 0);
camera.position.set(tx + Math.sin(yaw) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * dist);
camera.lookAt(tx, ty, tz);
renderer.render(scene, camera);
(window as unknown as { __ready: boolean }).__ready = true;
renderer.setAnimationLoop(() => {
  if (params.has('anim')) for (const h of horses) h.update(1 / 60, speed, 0, () => 0);
  renderer.render(scene, camera);
});
