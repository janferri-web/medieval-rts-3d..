import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { patchMaterial } from '../render/Materials';
import { horseSourceFrame } from '../animals/HorseModel';
import { BALANCE } from '../config/balance';

/**
 * Carroça de duas rodas do conjunto "cavalo de tração + carroça" (`scripts/characters/exportCart.ts`):
 * caixa de carvalho com banco, rodas raiadas em pivôs próprios, varais e tirantes. O cavalo do mesmo
 * conjunto (`horse_draft`) foi normalizado pelo importador; o referencial de origem
 * (`horseSourceFrame`) dá a escala comum e o lugar do cavalo entre os varais.
 */
export interface DraftCart {
  /** caixa, rodas e varais (escala já aplicada) */
  obj: THREE.Group;
  /** pivôs das rodas (giram em X) */
  wheels: THREE.Object3D[];
  /** encaixes no referencial da carroça (escala aplicada) */
  sockets: Map<string, THREE.Vector3>;
  /** raio das rodas (m) */
  wheelR: number;
  /** onde fica a raiz do cavalo (local, escala aplicada) */
  horseAt: THREE.Vector3;
}

let tpl: THREE.Group | null = null;

export async function loadDraftCart(anisotropy: number) {
  const g = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}carts/carroca_tracao.glb`);
  const mats = new Map<THREE.Material, THREE.Material>();
  g.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    const src = m.material as THREE.MeshStandardMaterial;
    let mm = mats.get(src);
    if (!mm) {
      for (const t of [src.map, src.normalMap, src.roughnessMap]) if (t) t.anisotropy = anisotropy;
      mm = patchMaterial(src, {});
      mats.set(src, mm);
    }
    m.material = mm;
  });
  tpl = g.scene;
}

/** uma carroça nova (null enquanto o modelo não carregou) */
export function draftCart(): DraftCart | null {
  const fr = horseSourceFrame('horse_draft');
  if (!tpl || !fr) return null;
  // mesma escala do cavalo: normalização do importador × escala dos personagens
  const k = fr.scale * BALANCE.charScale;
  const obj = new THREE.Group();
  const inner = tpl.clone(true);
  inner.scale.setScalar(k);
  obj.add(inner);
  obj.name = 'carroca_tracao';
  obj.updateMatrixWorld(true);
  const wheels: THREE.Object3D[] = [];
  const sockets = new Map<string, THREE.Vector3>();
  inner.traverse((o) => {
    if (o.name.startsWith('PIVOT_RODA')) wheels.push(o);
    if (o.name.startsWith('SOCKET_')) sockets.set(o.name, o.getWorldPosition(new THREE.Vector3()));
  });
  const seat = sockets.get('SOCKET_BANCO')!, cargo = sockets.get('SOCKET_CARGA')!;
  const w0 = wheels[0].getWorldPosition(new THREE.Vector3());
  const halfW = Math.abs(w0.x) + 0.35;
  // nomes usados pela logística (mesmos do kit antigo)
  sockets.set('SOCKET_DRIVER_SEAT', seat.clone());
  // carga no meio do leito (o encaixe original fica junto do banco e as pilhas do kit invadiriam o assento)
  sockets.set('SOCKET_CARGO_FULL', cargo.clone().add(new THREE.Vector3(0, 0, -0.32 * k)));
  sockets.set('SOCKET_BOARD_DRIVER', new THREE.Vector3(-halfW, 0, seat.z));
  sockets.set('SOCKET_LOAD_LEFT', new THREE.Vector3(-halfW, 0, cargo.z));
  sockets.set('SOCKET_LOAD_RIGHT', new THREE.Vector3(halfW, 0, cargo.z));
  const horseAt = fr.off.clone().multiplyScalar(k);
  horseAt.y = 0;
  sockets.set('SOCKET_HITCH', horseAt.clone());
  return { obj, wheels, sockets, wheelR: w0.y, horseAt };
}
