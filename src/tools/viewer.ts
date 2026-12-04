/** Página de desenvolvimento para inspecionar personagens, animações e equipamentos de perto. */
import * as THREE from 'three';
import { CharacterAssets, CharacterVariant, ALL_VARIANTS } from '../units/CharacterAssets';
import { createEnvironment, createSkyDome, SUN_DIRECTION } from '../render/Sky';
import { globalUniforms } from '../render/GlobalUniforms';
import { RigInfo } from '../anim/Rig';
import { clipsFor } from '../anim/ClipBuilder';
import { CLIPS } from '../anim/ClipLibrary';
import { MILITARY_CLIPS } from '../anim/MilitaryClips';
import { Avatar } from '../units/Avatar';
import { EquipmentMaterials, ToolKind } from '../units/Equipment';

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
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(new THREE.HemisphereLight(new THREE.Color(0.8, 0.84, 0.88), new THREE.Color(0.34, 0.33, 0.22), 0.5));
const ground = new THREE.Mesh(new THREE.CircleGeometry(20, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x55663a, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);
const tl = new THREE.TextureLoader();
globalUniforms.uNoise.value = tl.load(`${import.meta.env.BASE_URL}textures/noise.png`);
globalUniforms.uCloudParams.value.w = 0;

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 200);
const view = params.get('view') ?? 'full';
const list = (params.get('v')?.split(',') ?? ALL_VARIANTS) as CharacterVariant[];
const assets = new CharacterAssets();
const lod = +(params.get('lod') ?? 0);
(async () => {
  await assets.load(list, 8);
  const mixers: THREE.AnimationMixer[] = [];
  const eq = new EquipmentMaterials(tl.load(`${import.meta.env.BASE_URL}textures/bark_albedo.webp`), tl.load(`${import.meta.env.BASE_URL}textures/bark_normal.webp`), new THREE.Color('#2f4f9a'));
  const avatars: Avatar[] = [];
  list.forEach((v, i) => {
    const av = new Avatar(assets, v, {
      skin: new THREE.Color(1, 1, 1),
      hair: new THREE.Color(1, 1, 1),
      primary: new THREE.Color(params.get('p') ?? (v.startsWith('worker') ? '#b9a98a' : '#3a5aa8')),
      secondary: new THREE.Color(params.get('s') ?? '#8a7a66'),
    }, eq);
    av.root.position.x = (i - (list.length - 1) / 2) * 0.9;
    scene.add(av.root);
    avatars.push(av);
    const tool = params.get('tool') as ToolKind | null;
    const grip = (params.get('grip') ?? 'twoHandHeadR') as Parameters<Avatar['equip']>[2];
    if (tool) av.equip('main', tool, grip);
    const backTool = params.get('back') as ToolKind | null;
    if (backTool) av.equip('back', backTool, 'back');
    const shield = params.get('shield') as ToolKind | null;
    if (shield) av.equip('shield', shield, 'leftArm');
    if (v === 'swordsman') {
      av.equip('main', 'sword', 'rightFist');
      av.equip('shield', 'shield', 'leftArm');
    }
    if (v === 'spearman') av.equip('main', 'spear', 'twoHandLtoR');
    if (v === 'archer' || v === 'arqueiro') {
      av.equipBow();
      av.equip('quiver', 'quiver', 'back');
      av.nocked = true;
      av.fireArrow = params.has('fire');
    }
    // wdbg: cores pela cadeia dos pesos (braço R vermelho, L azul, pernas verde/amarelo) — verificação de skinning posado
    if (params.has('wdbg'))
      av.root.traverse((o) => {
        const sm = o as THREE.SkinnedMesh;
        if (!sm.isSkinnedMesh || !sm.geometry.attributes.skinIndex) return;
        const g = sm.geometry.clone(), si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
        const bones = sm.skeleton.bones.map((b) => b.name);
        const byBone = params.get('wdbg') === '2';
        const chain = (n: string) => byBone ? (n.startsWith('upperarm') ? [1, 0.1, 0.1] : n.startsWith('forearm') ? [0.1, 0.9, 0.1] : n.startsWith('clavicle') ? [0.1, 0.3, 1] : /^(hand|finger|thumb|index|middle|ring|pinky)/.test(n) ? [1, 0.9, 0.1] : [0.7, 0.7, 0.7]) : /^(clavicle|upperarm|forearm|hand|finger|thumb|grip)/.test(n) && !n.startsWith('clavicle') ? (n.endsWith('_R') ? [1, 0.1, 0.1] : [0.1, 0.3, 1]) : /^(thigh|shin|foot|toes)/.test(n) ? (n.endsWith('_R') ? [0.1, 0.9, 0.1] : [1, 0.9, 0.1]) : [0.7, 0.7, 0.7];
        const c = new Float32Array(si.count * 3);
        for (let i = 0; i < si.count; i++)
          for (let k = 0; k < 4; k++) {
            const w = sw.getComponent(i, k), cc = chain(bones[si.getComponent(i, k)] ?? '');
            for (let q = 0; q < 3; q++) c[i * 3 + q] += cc[q] * w;
          }
        g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        sm.geometry = g;
        sm.material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      });
    const anim = params.get('anim');
    if (anim) {
      av.play(anim, { fade: 0 });
      const t = params.get('t');
      const clip = av.clip(anim)!;
      av.mixer.update(t !== null ? +t * clip.duration : 0);
      av.update(0, 1);
      if (t !== null) av.mixer.timeScale = 0;
    }
  });
  void clipsFor; void RigInfo; void MILITARY_CLIPS; void CLIPS; 
  mixers.push({ update: (dt: number) => avatars.forEach((a) => a.update(dt, [5, 50, 100][lod] ?? 5)) } as unknown as THREE.AnimationMixer);
  const H = +(params.get('fh') ?? 1.75);
  if (view === 'portrait') {
    // busto para retratos (conselheiros): H = altura dos olhos
    camera.position.set(0.42, H + 0.02, 1.55);
    camera.lookAt(0, H - 0.12, 0);
    camera.fov = 20;
  } else if (view === 'face') {
    camera.position.set(0.35, H - 0.1, 0.9);
    camera.lookAt(0, H - 0.12, 0);
    camera.fov = 22;
  } else if (view === 'hands') {
    // mãos de perto (dedos, empunhadura)
    camera.position.set(0, 1.3, 2.4);
    camera.lookAt(0, 1.2, 0);
    camera.fov = 24;
  } else if (view === 'draw') {
    // arco tensionado: mão do arco à esquerda/frente, mão da corda junto ao rosto
    camera.position.set(0, 1.5, 2.2);
    camera.lookAt(0, 1.45, 0);
    camera.fov = 28;
  } else if (view === 'bust') {
    // tronco e braços (verificação de pesos dos ombros/manto)
    camera.position.set(0, 1.5, 2.6);
    camera.lookAt(0, 1.3, 0);
    camera.fov = 40;
  } else {
    const span = list.length * 0.9 + 1;
    camera.position.set(0, 1.2, span * 1.9 + 1.5);
    camera.lookAt(0, 0.95, 0);
  }
  camera.updateProjectionMatrix();
  const yaw = +(params.get('yaw') ?? 0);
  scene.traverse((o) => {
    if (o.parent === scene && o.type !== 'Mesh' && !(o as THREE.Light).isLight) o.rotation.y = (yaw * Math.PI) / 180;
  });
  const clock = new THREE.Timer();
  renderer.setAnimationLoop(() => {
    clock.update();
    const dt = clock.getDelta();
    globalUniforms.uTime.value += dt;
    mixers.forEach((m) => m.update(dt));
    renderer.render(scene, camera);
  });
  (window as unknown as { __pose: unknown }).__pose = (anim: string, t: number, tool: string | null, grip: string, yaw: number, extra?: string) => {
    for (const av of avatars) {
      if (tool !== undefined && !av.variant.startsWith('sw') && !av.variant.startsWith('sp') && av.variant !== 'archer') av.equip('main', (tool || null) as ToolKind | null, grip as Parameters<Avatar['equip']>[2]);
      if (extra) av.equip('carry', extra as ToolKind, extra === 'logs' ? 'back' : 'twoHandHeadR');
      av.mixer.timeScale = 1;
      av.play(anim, { fade: 0, restart: true });
      av.mixer.update(t * av.clip(anim)!.duration);
      av.update(0, 1);
      av.mixer.timeScale = 0;
      av.root.rotation.y = (yaw * Math.PI) / 180;
    }
    renderer.render(scene, camera);
  };
  (window as unknown as { __ready: boolean }).__ready = true;
  document.getElementById('info')!.textContent = list.join(' · ');
})();
