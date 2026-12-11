/**
 * Estúdio de personagens (temporário, para avaliação): um personagem de perto num gramado com
 * grade de 1 m, câmera orbital (arrastar gira, pinça/roda aproxima), lista de todas as animações,
 * velocidade, pausa e quadro a quadro, deslocamento real pela velocidade do clipe (para julgar se os
 * pés deslizam), níveis de detalhe, esqueleto e registro dos eventos do clipe (impacto, etc.).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CharacterAssets, CharacterVariant } from '../units/CharacterAssets';
import { createEnvironment, createSkyDome } from '../render/Sky';
import { globalUniforms } from '../render/GlobalUniforms';
import { Avatar } from '../units/Avatar';
import { EquipmentMaterials } from '../units/Equipment';
import { HERO_CLIPS } from '../anim/HeroClips';
import { MILITARY_CLIPS } from '../anim/MilitaryClips';
import { CLIPS } from '../anim/ClipLibrary';
import { STORM_CLIPS } from '../anim/StormClips';
import { BALANCE } from '../config/balance';

const BASE = import.meta.env.BASE_URL;
// luz do estúdio vinda da frente-esquerda do personagem (no jogo o sol vem de oés-noroeste)
const STUDIO_SUN = new THREE.Vector3(-0.55, 0.75, 0.6).normalize();
const VARIANTS: { v: CharacterVariant; name: string }[] = [
  { v: 'kael', name: 'Kael' },
  { v: 'branor', name: 'Rei Branor' },
  { v: 'leal_a', name: 'Leal vardano A' },
  { v: 'leal_b', name: 'Leal vardana B' },
  { v: 'cc_infantaria', name: 'Infantaria do falcão' },
  { v: 'cc_marinheira', name: 'Marinheira do falcão' },
  { v: 'cc_almirante', name: 'Almirante' },
  { v: 'cc_piloto', name: 'Piloto' },
  { v: 'espadachim', name: 'Espadachim do reino' },
  { v: 'swordsman', name: 'Espadachim (antigo)' },
  { v: 'lanceiro', name: 'Lanceiro do reino' },
  { v: 'spearman', name: 'Lanceiro (antigo)' },
  { v: 'arqueiro', name: 'Arqueiro do reino' },
  { v: 'archer', name: 'Arqueiro (antigo)' },
  { v: 'barb_guerreiro', name: 'Guerreiro bárbaro' },
  { v: 'barb_warrior_a', name: 'Guerreiro bárbaro (antigo)' },
  { v: 'tharok', name: 'Tharok' },
  { v: 'worker_m_a', name: 'Trabalhador' },
];

/** nomes legíveis das animações de Kael */
const KAEL_LABELS: Record<string, string> = {
  klIdle: 'Repouso', klWalk: 'Caminhada', klWalkB: 'Caminhada para trás', klWalkL: 'Lateral esquerda', klWalkR: 'Lateral direita', klRun: 'Corrida',
  klAtk1: 'Golpe 1', klAtk2: 'Golpe 2', klAtk3: 'Golpe 3 (final)', klBlockIn: 'Guarda (entrada)', klBlock: 'Guarda', klBlockHit: 'Guarda: golpe aparado', klBlockBreak: 'Guarda quebrada',
  klDodgeL: 'Esquiva esquerda', klDodgeR: 'Esquiva direita', klDodgeB: 'Esquiva para trás', klJumpUp: 'Pulo — impulso', klClimb: 'Subir escada', klJumpAir: 'Pulo — no ar', klJumpLand: 'Pulo — aterrissagem', klHit: 'Reação ao impacto', klStun: 'Atordoado', klDown: 'Queda', klDownIdle: 'Caído', klRise: 'Levantar',
  klChannel: 'Lâmina da Tempestade (ativação)', klDashPrep: 'Investida (preparo)', klDashRun: 'Investida (avanço)', klDashHit: 'Investida (golpe)', klUltCharge: 'Fúria Celestial (preparo)', klUltStrike: 'Fúria Celestial (descarga)',
};
const GROUPS: { title: string; test: (n: string) => boolean }[] = [
  { title: 'Locomoção', test: (n) => /Idle$|Walk|Run$|idle|walk|run/.test(n) && !/Dash|Down/.test(n) },
  { title: 'Ataques', test: (n) => /Atk|attack|Attack|slash|stab|thrust|shoot|Shoot/.test(n) },
  { title: 'Defesa e esquiva', test: (n) => /Block|block|Dodge|dodge|guard|Guard/.test(n) },
  { title: 'Reações', test: (n) => /Hit|hit|Stun|stun|Down|Rise|death|Death|die/.test(n) },
  { title: 'Habilidades', test: (n) => /Channel|Dash|Ult|Storm|storm/.test(n) },
];

// ------------------------------------------------------------------ cena
const app = document.getElementById('app')!;
const css = document.createElement('style');
css.textContent = `
html,body{margin:0;height:100%;overflow:hidden;background:#1b2421;font:13px/1.3 system-ui,sans-serif;color:#eee;touch-action:none}
canvas{display:block}
.sp{position:fixed;top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));bottom:8px;width:min(270px,42vw);overflow:auto;background:#141a18e6;border:1px solid #b8924a66;border-radius:10px;padding:8px;box-sizing:border-box}
.sp h3{margin:10px 0 4px;font-size:12px;color:#d9b770;text-transform:uppercase;letter-spacing:.04em}
.sp select{width:100%;padding:6px;background:#222b28;color:#eee;border:1px solid #555;border-radius:6px}
.row{display:flex;flex-wrap:wrap;gap:4px}
.sp button{background:#2a3430;color:#eee;border:1px solid #4a5a52;border-radius:6px;padding:6px 8px;cursor:pointer;font:inherit}
.sp button.on{background:#3d5a7a;border-color:#8fb3e0}
.clips button{display:block;width:100%;text-align:left;margin:2px 0}
.hud{position:fixed;left:max(8px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));background:#141a18cc;border-radius:8px;padding:6px 10px;max-width:50vw}
.hud b{color:#d9b770}
.ev{position:fixed;left:50%;top:18%;transform:translateX(-50%);font-size:22px;font-weight:700;color:#fff;text-shadow:0 0 8px #6aa0ff;pointer-events:none;opacity:0;transition:opacity .5s}
.scrub{width:100%}
`;
document.head.appendChild(css);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0.66, 0.76, 0.86);
scene.environment = createEnvironment(renderer);
scene.environmentIntensity = 0.55;
scene.add(createSkyDome());
const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.95, 0.87), 3.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 40 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(new THREE.Color(0.8, 0.84, 0.88), new THREE.Color(0.34, 0.33, 0.22), 0.5));
const tl = new THREE.TextureLoader();
const grass = tl.load(`${BASE}textures/terrain_grass_albedo.webp`);
grass.colorSpace = THREE.SRGBColorSpace;
grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
grass.repeat.set(16, 16);
grass.anisotropy = 8;
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);
// grade de 1 m: referência para julgar se os pés deslizam
const grid = new THREE.GridHelper(40, 40, 0xffffff, 0xffffff);
(grid.material as THREE.Material).transparent = true;
(grid.material as THREE.Material).opacity = 0.18;
grid.position.y = 0.004;
scene.add(grid);
globalUniforms.uNoise.value = tl.load(`${BASE}textures/noise.png`);
globalUniforms.uCloudParams.value.w = 0;

const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.05, 300);
camera.position.set(2.6, 2.1, 4.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 0.6;
controls.maxDistance = 25;
controls.maxPolarAngle = Math.PI * 0.495;
controls.target.set(0, 1.2, 0);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ------------------------------------------------------------------ estado
const assets = new CharacterAssets();
const eq = new EquipmentMaterials(tl.load(`${BASE}textures/bark_albedo.webp`), tl.load(`${BASE}textures/bark_normal.webp`), new THREE.Color('#2f4f9a'));
let av: Avatar | null = null;
let skel: THREE.SkeletonHelper | null = null;
const st = { clip: '', speed: 1, paused: false, move: false, lod: -1 as number, bones: false, x: 0 };

const panel = document.createElement('div');
panel.className = 'sp';
const hud = document.createElement('div');
hud.className = 'hud';
const evEl = document.createElement('div');
evEl.className = 'ev';
document.body.append(panel, hud, evEl);
let evT: number | undefined;
function flashEvent(name: string) {
  evEl.textContent = name;
  evEl.style.transition = 'none';
  evEl.style.opacity = '1';
  clearTimeout(evT);
  evT = window.setTimeout(() => {
    evEl.style.transition = 'opacity .5s';
    evEl.style.opacity = '0';
  }, 250);
}

function equip(a: Avatar) {
  switch (a.variant) {
    case 'kael':
      a.equip('main', 'kaelSword', 'rightFist');
      break;
    case 'swordsman':
    case 'espadachim':
      a.equip('main', 'sword', 'rightFist');
      a.equip('shield', 'shield', 'leftArm');
      break;
    case 'spearman':
    case 'lanceiro':
      a.equip('main', 'spear', 'twoHandLtoR');
      break;
    case 'archer':
    case 'arqueiro':
      a.equipBow();
      a.equip('quiver', 'quiver', 'back');
      a.nocked = true;
      break;
    case 'barb_warrior_a':
    case 'barb_guerreiro':
      a.equip('main', 'barbSword', 'rightFist');
      a.equip('shield', 'roundShield', 'leftArm');
      break;
    case 'tharok':
      a.equip('main', 'tharokSword', 'rightFist');
      break;
    case 'branor':
    case 'cc_almirante':
    case 'cc_piloto':
      break;
    case 'cc_infantaria':
      a.equip('main', 'sword', 'rightFist');
      a.equip('shield', 'roundShield', 'leftArm');
      break;
    case 'cc_marinheira':
      a.equip('main', 'sword', 'rightFist');
      break;
    case 'leal_a':
    case 'leal_b':
      a.equip('main', 'sword', 'rightFist');
      break;
    default:
      a.equip('main', 'axe', 'twoHandHeadR');
  }
}

function clipNames(a: Avatar): string[] {
  const src = a.variant === 'kael' ? Object.keys(HERO_CLIPS) : [...Object.keys(MILITARY_CLIPS), ...Object.keys(STORM_CLIPS), ...Object.keys(CLIPS)];
  return src.filter((n) => a.clip(n));
}

async function load(v: CharacterVariant) {
  hud.innerHTML = 'Carregando…';
  await assets.load([v], 4);
  if (av) {
    scene.remove(av.root);
    av = null;
  }
  if (skel) {
    scene.remove(skel);
    skel = null;
  }
  const a = new Avatar(assets, v, { skin: new THREE.Color(1, 1, 1), hair: new THREE.Color(1, 1, 1), primary: new THREE.Color('#3a5aa8'), secondary: new THREE.Color('#8a7a66') }, eq);
  a.root.scale.setScalar(BALANCE.charScale);
  equip(a);
  a.onEvent = (name) => flashEvent(name);
  scene.add(a.root);
  av = a;
  st.x = 0;
  buildPanel();
  const names = clipNames(a);
  play(names.find((n) => /Idle$|idle/.test(n)) ?? names[0]);
}

function play(name: string) {
  if (!av) return;
  st.clip = name;
  av.play(name, { fade: 0.25, restart: true, timeScale: st.speed });
  av.mixer.timeScale = st.paused ? 0 : 1;
  panel.querySelectorAll<HTMLButtonElement>('.clips button').forEach((b) => b.classList.toggle('on', b.dataset.n === name));
}

function buildPanel() {
  if (!av) return;
  panel.innerHTML = '';
  const h = (t: string) => {
    const e = document.createElement('h3');
    e.textContent = t;
    panel.appendChild(e);
  };
  const btn = (parent: HTMLElement, label: string, fn: () => void, on = false) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (on) b.classList.add('on');
    b.onclick = fn;
    parent.appendChild(b);
    return b;
  };
  h('Personagem');
  const sel = document.createElement('select');
  for (const o of VARIANTS) sel.add(new Option(o.name, o.v, false, o.v === av.variant));
  sel.onchange = () => load(sel.value as CharacterVariant);
  panel.appendChild(sel);

  h('Reprodução');
  const r1 = document.createElement('div');
  r1.className = 'row';
  panel.appendChild(r1);
  for (const s of [0.25, 0.5, 1]) {
    btn(r1, `${s}×`, () => {
      st.speed = s;
      if (av) av.play(st.clip, { timeScale: s });
      buildPanel();
    }, st.speed === s);
  }
  btn(r1, st.paused ? '▶' : '❚❚', () => {
    st.paused = !st.paused;
    if (av) av.mixer.timeScale = st.paused ? 0 : 1;
    buildPanel();
  });
  btn(r1, '+1 quadro', () => {
    if (!av) return;
    st.paused = true;
    av.mixer.timeScale = 1;
    av.mixer.update(1 / 30);
    av.mixer.timeScale = 0;
    buildPanel();
  });
  const r2 = document.createElement('div');
  r2.className = 'row';
  r2.style.marginTop = '4px';
  panel.appendChild(r2);
  btn(r2, 'Deslocar', () => {
    st.move = !st.move;
    st.x = 0;
    buildPanel();
  }, st.move);
  btn(r2, 'Esqueleto', () => {
    st.bones = !st.bones;
    toggleBones();
    buildPanel();
  }, st.bones);
  h('Detalhe (LOD)');
  const r3 = document.createElement('div');
  r3.className = 'row';
  panel.appendChild(r3);
  for (const [l, n] of [[-1, 'Auto'], [0, 'Alto'], [1, 'Médio'], [2, 'Baixo']] as const) {
    btn(r3, n, () => {
      st.lod = l;
      buildPanel();
    }, st.lod === l);
  }
  // animações agrupadas
  const names = clipNames(av);
  const used = new Set<string>();
  for (const g of GROUPS) {
    const list = names.filter((n) => !used.has(n) && g.test(n));
    if (!list.length) continue;
    h(g.title);
    const box = document.createElement('div');
    box.className = 'clips';
    panel.appendChild(box);
    for (const n of list) {
      used.add(n);
      const b = btn(box, KAEL_LABELS[n] ?? n, () => play(n), n === st.clip);
      b.dataset.n = n;
    }
  }
  const rest = names.filter((n) => !used.has(n));
  if (rest.length) {
    h('Outras');
    const box = document.createElement('div');
    box.className = 'clips';
    panel.appendChild(box);
    for (const n of rest) {
      const b = btn(box, KAEL_LABELS[n] ?? n, () => play(n), n === st.clip);
      b.dataset.n = n;
    }
  }
}

function toggleBones() {
  if (skel) {
    scene.remove(skel);
    skel = null;
  }
  if (st.bones && av) {
    skel = new THREE.SkeletonHelper(av.root);
    scene.add(skel);
  }
}

function triangles(): number {
  let n = 0;
  av?.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    const g = m.geometry;
    n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return Math.round(n);
}

// ------------------------------------------------------------------ quadro
const timer = new THREE.Timer();
const prevRoot = new THREE.Vector3();
let hudT = 0;
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  globalUniforms.uTime.value += dt;
  if (av) {
    // deslocamento real: a velocidade do clipe move o personagem; a câmera acompanha
    const clip = av.clip(st.clip);
    const v = st.move && clip && !st.paused ? av.clipSpeed(st.clip) * st.speed : 0; // já inclui a escala do personagem
    prevRoot.copy(av.root.position);
    st.x += v * dt;
    if (Math.abs(st.x) > 12) st.x = 0;
    av.root.position.z = st.x;
    controls.target.add(av.root.position.clone().sub(prevRoot));
    camera.position.add(av.root.position.clone().sub(prevRoot));
    const dist = st.lod === -1 ? camera.position.distanceTo(av.root.position) : [1, 50, 100][st.lod];
    av.update(dt, dist);
    sun.position.copy(av.root.position).addScaledVector(STUDIO_SUN, 12);
    sun.target.position.copy(av.root.position);
    hudT -= dt;
    if (hudT <= 0) {
      hudT = 0.25;
      const a = av.mixer.existingAction(clip!);
      hud.innerHTML = `<b>${KAEL_LABELS[st.clip] ?? st.clip}</b><br>${a ? (a.time).toFixed(2) : 0} / ${clip?.duration.toFixed(2)} s · ${triangles().toLocaleString('pt-BR')} triângulos<br><small>Arraste para girar · pinça/roda para aproximar</small>`;
    }
  }
  if (skel) skel.updateMatrixWorld();
  controls.update();
  renderer.render(scene, camera);
});

const start = new URLSearchParams(location.search).get('v') as CharacterVariant | null;
load(start ?? 'kael').then(() => Object.assign(window as unknown as Record<string, unknown>, { __ready: true, __studio: { camera, controls, get av() { return av; } } }));
