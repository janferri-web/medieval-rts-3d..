/** Página de desenvolvimento: cavalos (pelagens, portes, arreios, marchas) vistos de perto. */
import * as THREE from 'three';
import { createEnvironment, createSkyDome, SUN_DIRECTION } from '../render/Sky';
import { globalUniforms } from '../render/GlobalUniforms';
import { Horse, loadHorseModels, type HorseModelId } from '../animals/HorseModel';
import { CharacterAssets, type CharacterVariant } from '../units/CharacterAssets';
import { Avatar } from '../units/Avatar';
import { EquipmentMaterials } from '../units/Equipment';
import { Reins } from '../units/Cavalry';
import { lance } from '../units/RiderGear';
import { BALANCE } from '../config/balance';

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
if (params.has('nohorse')) for (const h of horses) h.mesh.visible = false;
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
// cavaleiro montado (variante importada) na sela do primeiro cavalo, como em Rider.syncAvatar
const focus = new THREE.Vector3();
const riderV = params.get('rider') as CharacterVariant | null;
if (riderV) {
  const assets = new CharacterAssets();
  await assets.load([riderV], 8);
  const tl = new THREE.TextureLoader();
  const eq = new EquipmentMaterials(tl.load(`${import.meta.env.BASE_URL}textures/bark_albedo.webp`), tl.load(`${import.meta.env.BASE_URL}textures/bark_normal.webp`), kingdom);
  const av = new Avatar(assets, riderV, { skin: new THREE.Color(1, 1, 1), hair: new THREE.Color(1, 1, 1), primary: new THREE.Color('#3a5aa8'), secondary: new THREE.Color('#8a7a66') }, eq, true);
  if (params.get('weapon') === 'lance') av.attachObject('main', lance(eq), 'lance');
  else if (params.get('weapon') === 'bow') (av.equipBow(), params.has('quiver') && av.equip('quiver', 'quiver', params.get('quiver') === 'hip' ? 'hip' : 'back'));
  else if (params.get('weapon') !== '0') av.equip('main', 'sword', 'rightFist');
  const h = horses[0];
  scene.add(av.root);
  av.play(params.get('clip') ?? 'swIdle', { fade: 0 });
  av.update(+(params.get('t') ?? 0.3), 5);
  const reins = new Reins();
  h.root.add(reins.mesh);
  if (params.has('nohorse')) reins.mesh.visible = false;
  const p = new THREE.Vector3(), q = new THREE.Quaternion();
  h.saddle(p, q);
  const hipY = (av.rig.rest.get('hips')?.y ?? 0.95) * 0.98 * BALANCE.charScale;
  av.root.quaternion.copy(q);
  av.root.position.copy(p).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q), -hipY);
  av.root.updateMatrixWorld(true);
  h.root.updateWorldMatrix(true, false);
  const inv = h.root.matrixWorld.clone().invert();
  const bit = h.bit(new THREE.Vector3()).applyMatrix4(inv);
  const lh = av.inst.bones.get('grip_L')!.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  reins.update(bit, lh, lh, h.neckTop(new THREE.Vector3()).applyMatrix4(inv));
  (window as unknown as { __rider: Avatar }).__rider = av;
  if (params.get('fbone')) av.inst.bones.get(params.get('fbone')!)!.getWorldPosition(focus);
  else if (params.has('focus')) focus.copy(av.root.position).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q), hipY);
}
const yaw = +(params.get('yaw') ?? 0.5), pitch = +(params.get('pitch') ?? 0.15), dist = +(params.get('dist') ?? (only !== null ? 5 : 11));
const ty = +(params.get('ty') ?? 1.0) + focus.y, tx = +(params.get('tx') ?? 0) + focus.x, tz = +(params.get('tz') ?? 0) + focus.z;
camera.position.set(tx + Math.sin(yaw) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * dist);
camera.lookAt(tx, ty, tz);
renderer.render(scene, camera);
(window as unknown as { __ready: boolean }).__ready = true;
renderer.setAnimationLoop(() => {
  if (params.has('anim')) for (const h of horses) h.update(1 / 60, speed, 0, () => 0);
  renderer.render(scene, camera);
});
