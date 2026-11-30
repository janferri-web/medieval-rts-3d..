import * as THREE from 'three';
import { patchMaterial } from '../render/Materials';

/** Tipos de partícula sincronizados com os impactos das ferramentas. */
export type ParticleKind = 'woodChip' | 'bark' | 'rock' | 'goldGlint' | 'clay' | 'dust' | 'leaf';

const COLORS: Record<ParticleKind, [number, number, number][]> = {
  woodChip: [[0.86, 0.74, 0.52], [0.78, 0.64, 0.42], [0.92, 0.82, 0.6]],
  bark: [[0.35, 0.28, 0.22], [0.45, 0.36, 0.28]],
  rock: [[0.5, 0.49, 0.46], [0.42, 0.4, 0.38], [0.6, 0.58, 0.54]],
  goldGlint: [[0.95, 0.78, 0.32]],
  clay: [[0.5, 0.31, 0.2], [0.44, 0.27, 0.18]],
  dust: [[0.62, 0.58, 0.5]],
  leaf: [[0.36, 0.5, 0.24], [0.3, 0.42, 0.22]],
};

interface P {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  size: number;
  life: number;
  maxLife: number;
  kind: ParticleKind;
  ground: number;
}

/**
 * Partículas com pool fixo: fragmentos sólidos (InstancedMesh) e poeira (Points).
 * Custo constante e sem alocações por frame.
 */
export class Particles {
  readonly group = new THREE.Group();
  private chips: THREE.InstancedMesh;
  private dust: THREE.Points;
  private pool: P[] = [];
  private dustPool: P[] = [];
  private readonly maxChips = 500;
  private readonly maxDust = 160;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor(private groundAt: (x: number, z: number) => number) {
    const geo = new THREE.BoxGeometry(1, 0.35, 0.7);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
    patchMaterial(mat, {});
    this.chips = new THREE.InstancedMesh(geo, mat, this.maxChips);
    this.chips.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.maxChips * 3), 3);
    this.chips.count = 0;
    this.chips.frustumCulled = false;
    this.chips.castShadow = false;
    this.group.add(this.chips);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.maxDust * 3), 3));
    dg.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(this.maxDust), 1));
    dg.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(this.maxDust), 1));
    const dm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color(0.66, 0.62, 0.54) }, uScale: { value: 400 } },
      vertexShader: `attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale;
        void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; varying float vA;
        void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(d)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
        }`,
    });
    this.dust = new THREE.Points(dg, dm);
    this.dust.frustumCulled = false;
    this.group.add(this.dust);
  }

  /** Emite `n` partículas a partir de `origin`, espalhando em torno da direção `dir`. */
  burst(kind: ParticleKind, origin: THREE.Vector3, dir: THREE.Vector3, n: number, speed = 3, spread = 0.8) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(dir.x + (Math.random() - 0.5) * spread * 2, dir.y + Math.random() * spread, dir.z + (Math.random() - 0.5) * spread * 2).normalize().multiplyScalar(speed * (0.5 + Math.random() * 0.7));
      const p: P = {
        pos: origin.clone(),
        vel: v,
        rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        spin: new THREE.Vector3((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20),
        size: kind === 'woodChip' ? 0.035 + Math.random() * 0.03 : kind === 'rock' ? 0.025 + Math.random() * 0.035 : kind === 'clay' ? 0.04 + Math.random() * 0.03 : kind === 'leaf' ? 0.05 : kind === 'goldGlint' ? 0.015 : kind === 'dust' ? 0.5 + Math.random() * 0.6 : 0.03,
        life: 0,
        maxLife: kind === 'dust' ? 1.6 + Math.random() : 2.2 + Math.random() * 1.2,
        kind,
        ground: this.groundAt(origin.x, origin.z),
      };
      if (kind === 'dust') {
        p.vel.multiplyScalar(0.25);
        if (this.dustPool.length < this.maxDust) this.dustPool.push(p);
      } else if (this.pool.length < this.maxChips) this.pool.push(p);
    }
  }

  update(dt: number) {
    const g = 9.8;
    let n = 0;
    for (let i = this.pool.length - 1; i >= 0; i--) {
      const p = this.pool[i];
      p.life += dt;
      if (p.life > p.maxLife) {
        this.pool.splice(i, 1);
        continue;
      }
      const onGround = p.pos.y <= p.ground + p.size * 0.3;
      if (!onGround) {
        p.vel.y -= g * dt * (p.kind === 'leaf' ? 0.15 : 1);
        if (p.kind === 'leaf') p.vel.multiplyScalar(1 - dt * 2);
        p.pos.addScaledVector(p.vel, dt);
        p.rot.x += p.spin.x * dt;
        p.rot.y += p.spin.y * dt;
        p.rot.z += p.spin.z * dt;
        if (p.pos.y < p.ground + p.size * 0.3) {
          p.pos.y = p.ground + p.size * 0.3;
          p.vel.set(0, 0, 0);
        }
      }
    }
    for (const p of this.pool) {
      if (n >= this.maxChips) break;
      const fade = Math.min(1, (p.maxLife - p.life) / 0.6);
      this.q.setFromEuler(p.rot);
      this.s.setScalar(p.size * fade);
      this.m.compose(p.pos, this.q, this.s);
      this.chips.setMatrixAt(n, this.m);
      const cols = COLORS[p.kind];
      const col = cols[(Math.floor(p.maxLife * 1000) + n) % cols.length];
      this.c.setRGB(col[0], col[1], col[2]);
      if (p.kind === 'goldGlint') this.c.multiplyScalar(2.5);
      this.chips.setColorAt(n, this.c);
      n++;
    }
    this.chips.count = n;
    this.chips.instanceMatrix.needsUpdate = true;
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
    // poeira
    const pos = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    const size = this.dust.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const alpha = this.dust.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    let d = 0;
    for (let i = this.dustPool.length - 1; i >= 0; i--) {
      const p = this.dustPool[i];
      p.life += dt;
      if (p.life > p.maxLife) {
        this.dustPool.splice(i, 1);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - dt * 1.5);
      p.vel.y += dt * 0.15;
    }
    for (const p of this.dustPool) {
      const t = p.life / p.maxLife;
      pos.setXYZ(d, p.pos.x, p.pos.y, p.pos.z);
      size.setX(d, p.size * (0.6 + t * 1.6));
      alpha.setX(d, (1 - t) * 0.45 * Math.min(1, p.life * 6));
      d++;
    }
    this.dust.geometry.setDrawRange(0, d);
    pos.needsUpdate = size.needsUpdate = alpha.needsUpdate = true;
  }

  setViewportHeight(h: number) {
    (this.dust.material as THREE.ShaderMaterial).uniforms.uScale.value = h * 0.9;
  }
}
