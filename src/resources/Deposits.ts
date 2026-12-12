import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldMap } from '../world/WorldMap';
import type { GameTextures } from '../core/Assets';
import { DEPOSITS, DepositKind } from '../world/MapConfig';
import { BALANCE } from '../config/balance';
import { createRockMaterial, patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';
import { rockGeometry } from '../vegetation/PlantGeometry';
import { RNG } from '../utils/random';

/** Posição de trabalho ao redor de um recurso (evita que dois trabalhadores ocupem o mesmo lugar). */
export interface WorkSlot {
  pos: THREE.Vector3;
  facing: number; // yaw olhando para o recurso
  /** ponto de impacto da ferramenta (para partículas) */
  hit: THREE.Vector3;
  occupant: number | null;
}

export type DepositOwner = 'kingdom' | 'tribe' | 'wind' | 'areia' | 'falcao';

export class Deposit {
  readonly group = new THREE.Group();
  amount: number;
  readonly max: number;
  readonly slots: WorkSlot[] = [];
  /** retângulos/círculos bloqueados para navegação */
  readonly blockers: { x: number; z: number; r: number }[] = [];
  private pieces: THREE.Mesh[] = [];
  private baseScales: THREE.Vector3[] = [];

  /** dono do depósito: 'tribe' = território bárbaro (o reino só o explora após a conquista); 'wind' = País do Vento */
  owner: DepositOwner = 'kingdom';
  /** posto oculto (descoberta pendente, ex.: Aeralita antes da pesquisa) */
  hidden = false;
  constructor(
    readonly id: number,
    readonly kind: DepositKind,
    readonly center: THREE.Vector3,
  ) {
    this.max = this.amount = BALANCE.deposit[kind];
  }

  get depleted() {
    return this.amount <= 0;
  }

  freeSlot(): WorkSlot | null {
    return this.slots.find((s) => s.occupant === null) ?? null;
  }

  take(n: number): number {
    const t = Math.min(n, this.amount);
    this.amount -= t;
    // rochas diminuem levemente conforme o esgotamento
    const k = 0.72 + 0.28 * (this.amount / this.max);
    this.pieces.forEach((p, i) => p.scale.copy(this.baseScales[i]).multiplyScalar(k));
    if (this.depleted) this.group.visible = this.kind === 'clay';
    return t;
  }

  addPiece(m: THREE.Mesh) {
    this.pieces.push(m);
    this.baseScales.push(m.scale.clone());
    this.group.add(m);
  }
}

function clayTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const x = c.getContext('2d')!;
  let seed = 99;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const g = x.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s * 0.5);
  g.addColorStop(0, '#6a4a36');
  g.addColorStop(0.55, '#634634');
  g.addColorStop(0.8, 'rgba(84,64,46,0.75)');
  g.addColorStop(1, 'rgba(72,58,42,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);
  for (let i = 0; i < 2500; i++) {
    const rr = Math.sqrt(r()) * s * 0.42;
    const a = r() * Math.PI * 2;
    x.fillStyle = `rgba(${120 + r() * 40},${78 + r() * 30},${55 + r() * 20},${r() * 0.16})`;
    x.beginPath();
    x.arc(s / 2 + Math.cos(a) * rr, s / 2 + Math.sin(a) * rr, 2 + r() * 10, 0, 7);
    x.fill();
  }
  // rachaduras de secagem nas bordas, poças úmidas no centro
  x.strokeStyle = 'rgba(50,28,18,0.55)';
  for (let i = 0; i < 160; i++) {
    let px = s / 2 + (r() - 0.5) * s * 0.8, py = s / 2 + (r() - 0.5) * s * 0.8;
    x.lineWidth = 0.6 + r() * 1.2;
    x.beginPath();
    x.moveTo(px, py);
    for (let k = 0; k < 4; k++) {
      px += (r() - 0.5) * 30;
      py += (r() - 0.5) * 30;
      x.lineTo(px, py);
    }
    x.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const rr = Math.sqrt(r()) * s * 0.25;
    const a = r() * Math.PI * 2;
    x.fillStyle = 'rgba(60,34,22,0.35)';
    x.beginPath();
    x.ellipse(s / 2 + Math.cos(a) * rr, s / 2 + Math.sin(a) * rr, 10 + r() * 30, 6 + r() * 18, r() * 3, 0, 7);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Depósitos de ouro, ferro e argila integrados ao terreno. */
export class DepositSystem {
  readonly group = new THREE.Group();
  readonly deposits: Deposit[] = [];

  constructor(world: WorldMap, private tex: GameTextures, home = true) {
    this.group.name = 'depositos';
    const goldMat = (this.goldMat = createRockMaterial(tex, 0.15, 'gold'));
    const ironMat = (this.ironMat = createRockMaterial(tex, 0.1, 'iron'));
    const aerMat = (this.aerMat = createRockMaterial(tex, 0.04, 'aeralite'));
    const crystalMat = (this.crystalMat = aeraliteCrystalMaterial());
    const clayTex = clayTexture();
    const clayMat = (this.clayMat = new THREE.MeshStandardMaterial({ map: clayTex, transparent: true, roughness: 0.55, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2 }));
    patchMaterial(clayMat, {}, (shader) => {
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = mix(0.3, 0.85, smoothstep(0.2, 0.75, texture2D(uNoise, vWorldPosCS.xz * 0.2).g));`,
      );
    }, 'clay');
    void goldMat;
    void ironMat;
    void aerMat;
    void crystalMat;
    // jazidas do reino (o Reino do Falcão não tem jazidas nesta etapa)
    if (home) for (const d of DEPOSITS) this.add(world, d);
  }

  private goldMat!: THREE.Material;
  private ironMat!: THREE.Material;
  private aerMat!: THREE.Material;
  private sulfurMat: THREE.Material | null = null;
  private crystalMat!: THREE.Material;
  private clayMat!: THREE.Material;
  private nextId = 1;

  /** Cria uma jazida (afloramento ou manta de argila com postos de trabalho) e o recurso no mapa. */
  add(world: WorldMap, d: { kind: DepositKind; x: number; z: number; seed: number; owner?: DepositOwner }): Deposit {
    const { goldMat, ironMat, aerMat, crystalMat, clayMat } = this;
    const id = this.nextId;
    const rng = new RNG(d.seed * 131);
    const y = world.heightAt(d.x, d.z);
    const dep = new Deposit(id, d.kind, new THREE.Vector3(d.x, y, d.z));
    if (d.owner) dep.owner = d.owner;
    if (d.kind === 'clay') {
      // manta de argila acompanhando o relevo
      const R = 4.4;
      const geo = new THREE.CircleGeometry(R, 40, 0, Math.PI * 2).rotateX(-Math.PI / 2);
      const sub = new THREE.PlaneGeometry(R * 2, R * 2, 28, 28).rotateX(-Math.PI / 2);
      const p = sub.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        const r = Math.hypot(x, z) / R;
        const bump = 0.12 * Math.max(0, 1 - r * r) + (rng.next() - 0.5) * 0.03;
        p.setY(i, world.heightAt(d.x + x, d.z + z) - y + 0.03 + bump);
      }
      sub.computeVertexNormals();
      void geo;
      const m = new THREE.Mesh(sub, clayMat);
      m.position.copy(dep.center);
      m.receiveShadow = true;
      dep.addPiece(m);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        const sp = new THREE.Vector3(d.x + Math.cos(a) * 2.2, 0, d.z + Math.sin(a) * 2.2);
        sp.y = world.heightAt(sp.x, sp.z);
        const hit = new THREE.Vector3(d.x + Math.cos(a) * 1.4, 0, d.z + Math.sin(a) * 1.4);
        hit.y = world.heightAt(hit.x, hit.z);
        dep.slots.push({ pos: sp, facing: Math.atan2(d.x - sp.x, d.z - sp.z), hit, occupant: null });
      }
    } else {
      const mat = d.kind === 'gold' ? goldMat : d.kind === 'aeralite' ? aerMat : d.kind === 'sulfur' ? (this.sulfurMat ??= createRockMaterial(this.tex, 0.02, 'sulfur')) : ironMat;
      // afloramento: bloco principal + secundários + pedregulhos
      const parts: [number, number, number, number][] = [
        [0, 0, 2.5, 1.35],
        [1.7, 0.9, 1.5, 1.1],
        [-1.4, 1.2, 1.3, 1.0],
        [0.6, -1.8, 1.0, 0.8],
        [-1.9, -0.9, 0.7, 0.7],
        [2.4, -1.0, 0.55, 0.6],
      ];
      const geos: THREE.BufferGeometry[] = [];
      parts.forEach(([ox, oz, size, hk], k) => {
        const g = rockGeometry(d.seed * 10 + k, size > 1 ? 4 : 3);
        const px = d.x + ox, pz = d.z + oz;
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(ox, world.heightAt(px, pz) + size * 0.22 - y, oz),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.gauss() * 0.08, rng.next() * 6.28, rng.gauss() * 0.08)),
          new THREE.Vector3(size, size * hk, size * rng.range(0.85, 1.1)),
        );
        geos.push(g.applyMatrix4(m));
        dep.blockers.push({ x: px, z: pz, r: size * 0.95 });
      });
      if (d.kind === 'aeralite') {
        // afloramento maior encaixado na encosta: lajes inclinadas e blocos caídos
        const extra: [number, number, number, number][] = [[-3.2, 0.4, 2.1, 1.25], [3.0, 2.2, 1.8, 0.9], [-0.6, 3.1, 1.6, 1.1], [1.2, -3.4, 1.2, 0.7], [-3.6, -2.6, 0.9, 0.6]];
        extra.forEach(([ox, oz, size, hk], k) => {
          const g = rockGeometry(d.seed * 10 + 20 + k, size > 1 ? 4 : 3);
          const px = d.x + ox, pz = d.z + oz;
          const m = new THREE.Matrix4().compose(
            new THREE.Vector3(ox, world.heightAt(px, pz) + size * 0.18 - y, oz),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.gauss() * 0.15, rng.next() * 6.28, rng.gauss() * 0.15)),
            new THREE.Vector3(size, size * hk, size * rng.range(0.85, 1.1)),
          );
          geos.push(g.applyMatrix4(m));
          dep.blockers.push({ x: px, z: pz, r: size * 0.95 });
        });
      }
      const rocks = new THREE.Mesh(mergeGeometries(geos)!, mat);
      rocks.position.copy(dep.center);
      rocks.castShadow = rocks.receiveShadow = true;
      dep.addPiece(rocks);
      if (d.kind === 'aeralite') {
        // drusas de cristais prateados nas fendas (prismas com terminação piramidal)
        const cg: THREE.BufferGeometry[] = [];
        const spots: [number, number, number][] = [[0.6, 0.9, 1.0], [-1.2, 1.0, 0.8], [1.6, 0.5, 0.7], [-0.3, 1.7, 0.6], [2.2, -0.4, 0.55], [-2.6, 0.2, 0.6], [0.4, -1.5, 0.5], [-1.0, 2.6, 0.5]];
        spots.forEach(([ox, oz, sc], k) => {
          const hx = d.x + ox, hz = d.z + oz;
          let top = world.heightAt(hx, hz) - y;
          // assenta sobre a rocha: sobe até a superfície aproximada dos blocos
          for (const p of parts) if (Math.hypot(ox - p[0], oz - p[1]) < p[2]) top = Math.max(top, world.heightAt(d.x + p[0], d.z + p[1]) - y + p[2] * p[3] * 0.55);
          cg.push(crystalCluster(d.seed * 31 + k, sc, new THREE.Vector3(ox, top, oz)));
        });
        const cm = new THREE.Mesh(mergeGeometries(cg)!, crystalMat);
        cm.position.copy(dep.center);
        cm.castShadow = true;
        cm.receiveShadow = true;
        dep.addPiece(cm);
      }
      // locais de trabalho ao redor do bloco principal
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 2.2;
        const r = 2.4 * 1.0 + 0.95;
        const sp = new THREE.Vector3(d.x + Math.cos(a) * r, 0, d.z + Math.sin(a) * r);
        sp.y = world.heightAt(sp.x, sp.z);
        const hit = new THREE.Vector3(d.x + Math.cos(a) * 2.0, sp.y + 0.45, d.z + Math.sin(a) * 2.0);
        dep.slots.push({ pos: sp, facing: Math.atan2(d.x - sp.x, d.z - sp.z), hit, occupant: null });
      }
    }
    this.deposits.push(dep);
    this.group.add(dep.group);
    world.addResource({ kind: d.kind, variant: d.kind, x: d.x, y, z: d.z, radius: d.kind === 'clay' ? 5 : d.kind === 'aeralite' ? 5 : 3, amount: dep.amount });
    this.nextId++;
    return dep;

  }
}

/** Material dos cristais de Aeralita: prata fosca com reflexo esverdeado discreto (sem brilho mágico). */
function aeraliteCrystalMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xc4d2c8, roughness: 0.22, metalness: 0.78, vertexColors: true, envMapIntensity: 1.2 });
  patchMaterial(m, {});
  return m;
}

/**
 * Drusa de cristais: prismas hexagonais irregulares com terminação piramidal, inclinados a partir de
 * uma base comum (como quartzo em fenda), com tom por vértice (base mais escura e esverdeada).
 */
export function crystalCluster(seed: number, scale: number, at: THREE.Vector3): THREE.BufferGeometry {
  const rng = new RNG(seed);
  const parts: THREE.BufferGeometry[] = [];
  const n = 4 + Math.floor(rng.next() * 5);
  for (let i = 0; i < n; i++) {
    const len = scale * rng.range(0.35, 1.0) * (i === 0 ? 1.3 : 1);
    const r = len * rng.range(0.12, 0.2);
    const g = new THREE.CylinderGeometry(r * 0.95, r, len, 6, 1, false);
    // terminação piramidal
    const tip = new THREE.ConeGeometry(r * 0.95, r * 2.2, 6, 1, false).translate(0, len / 2 + r * 1.1, 0);
    let one = mergeGeometries([g.toNonIndexed(), tip.toNonIndexed()])!;
    one.translate(0, len / 2, 0);
    // irregularidade das faces
    const pa = one.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < pa.count; v++) pa.setX(v, pa.getX(v) * (1 + (rng.next() - 0.5) * 0.12));
    const tilt = new THREE.Euler(rng.gauss() * 0.45, rng.next() * 6.28, rng.gauss() * 0.45);
    one.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(tilt));
    one.translate(at.x + rng.gauss() * scale * 0.12, at.y - 0.06, at.z + rng.gauss() * scale * 0.12);
    // cor por vértice: base escura esverdeada, ponta prateada clara
    const col = new Float32Array(pa.count * 3);
    for (let v = 0; v < pa.count; v++) {
      const t = Math.min(1, Math.max(0, (pa.getY(v) - at.y) / (len + r * 2)));
      const c = new THREE.Color().setRGB(0.55 + 0.4 * t, 0.66 + 0.3 * t, 0.58 + 0.34 * t);
      col.set([c.r, c.g, c.b], v * 3);
    }
    one.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (one.index) one = one.toNonIndexed();
    one.computeVertexNormals();
    parts.push(one);
  }
  return mergeGeometries(parts)!;
}
