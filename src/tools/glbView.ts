/**
 * Página de desenvolvimento: inspeciona um modelo externo (.glb) antes da importação —
 * vistas de frente/lado/costas, recorte em uma região (mãos, rosto) e argila sem textura.
 * Uso: /tools/glb.html?src=/assets-src/characters/x.glb&yaw=0&clay=0&tx=&ty=&tz=&dist=
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(new URLSearchParams(location.search).get('bg') ? '#' + new URLSearchParams(location.search).get('bg') : '#8c9ea8');
scene.add(new THREE.HemisphereLight(0xdde6ee, 0x55503f, 1.4));
const sun = new THREE.DirectionalLight(0xfff4e6, 2.6);
sun.position.set(2, 4, 3);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.01, 100);
const info = document.getElementById('info') as HTMLElement;

new GLTFLoader().load(q.get('src') ?? '', (g) => {
  const root = g.scene;
  let tris = 0;
  const names: string[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    names.push(m.name);
    tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    if (q.get('clay') === '1') m.material = new THREE.MeshStandardMaterial({ color: 0xc8b8a0, roughness: 0.7 });
  });
  // normaliza: pés no chão, centro no eixo, altura em metros conforme a caixa
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const k = +(q.get('h') ?? 1.8) / size.y;
  root.scale.setScalar(k);
  root.position.set(-(box.min.x + size.x / 2) * k, -box.min.y * k, -(box.min.z + size.z / 2) * k);
  root.rotation.y = 0;
  const pivot = new THREE.Group();
  pivot.add(root);
  pivot.rotation.y = (+(q.get('yaw') ?? 0) * Math.PI) / 180;
  scene.add(pivot);
  const t = new THREE.Vector3(+(q.get('tx') ?? 0), +(q.get('ty') ?? 0.95), +(q.get('tz') ?? 0));
  const dist = +(q.get('dist') ?? 4.2);
  camera.position.set(t.x, t.y + +(q.get('up') ?? 0), t.z + dist);
  camera.lookAt(t);
  renderer.render(scene, camera);
  info.textContent = `${tris.toFixed(0)} tri · caixa ${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} · ${names.join(', ')}`;
  (window as unknown as { __ready: boolean }).__ready = true;
});
