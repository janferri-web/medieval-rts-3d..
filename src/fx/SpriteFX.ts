import * as THREE from 'three';

/**
 * Partículas em sprite (pool fixo): fumaça, poeira, borrifos d'água (mistura alfa)
 * e fogo, clarão de disparo, faíscas (aditivas). Sem alocação por frame.
 */
export type SpriteKind = 'smoke' | 'darkSmoke' | 'dust' | 'dirt' | 'splash' | 'spray' | 'fire' | 'flash' | 'spark' | 'steam';

interface SP {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  size: number; grow: number;
  life: number; max: number;
  r: number; g: number; b: number; a: number;
  drag: number; grav: number; buoy: number;
  add: boolean;
  seed: number;
}

const DEF: Record<SpriteKind, { col: [number, number, number]; a: number; life: [number, number]; size: [number, number]; grow: number; drag: number; grav: number; buoy: number; add: boolean }> = {
  smoke: { col: [0.74, 0.73, 0.7], a: 0.34, life: [3, 5.5], size: [1.1, 2.0], grow: 1.9, drag: 1.2, grav: 0, buoy: 0.5, add: false },
  darkSmoke: { col: [0.2, 0.19, 0.18], a: 0.6, life: [3, 6], size: [1.4, 2.6], grow: 1.2, drag: 0.9, grav: 0, buoy: 1.1, add: false },
  dust: { col: [0.6, 0.55, 0.45], a: 0.5, life: [1.6, 3], size: [1.0, 2.0], grow: 1.3, drag: 1.6, grav: 0, buoy: 0.15, add: false },
  dirt: { col: [0.36, 0.29, 0.21], a: 0.85, life: [0.8, 1.4], size: [0.18, 0.35], grow: 0, drag: 0.2, grav: 9.8, buoy: 0, add: false },
  splash: { col: [0.86, 0.92, 0.95], a: 0.85, life: [0.9, 1.6], size: [0.35, 0.8], grow: 0.6, drag: 0.4, grav: 9.8, buoy: 0, add: false },
  spray: { col: [0.92, 0.96, 0.98], a: 0.55, life: [0.5, 1.0], size: [0.25, 0.5], grow: 0.8, drag: 0.8, grav: 6, buoy: 0, add: false },
  steam: { col: [0.9, 0.92, 0.94], a: 0.35, life: [1.5, 2.5], size: [1.0, 1.8], grow: 1.4, drag: 1.4, grav: 0, buoy: 0.6, add: false },
  fire: { col: [1.0, 0.55, 0.18], a: 0.9, life: [0.6, 1.1], size: [0.5, 0.9], grow: -0.3, drag: 1.0, grav: 0, buoy: 2.2, add: true },
  flash: { col: [1.0, 0.82, 0.5], a: 1.0, life: [0.08, 0.14], size: [1.8, 2.6], grow: 4, drag: 0, grav: 0, buoy: 0, add: true },
  spark: { col: [1.0, 0.7, 0.3], a: 1.0, life: [0.3, 0.6], size: [0.08, 0.14], grow: 0, drag: 0.5, grav: 4, buoy: 0, add: true },
};

function makePoints(cap: number, additive: boolean) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(cap), 1));
  g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(cap * 4), 4));
  g.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(cap * 2), 2));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 500 }, uNoise: { value: null as THREE.Texture | null } },
    vertexShader: `attribute float aSize; attribute vec4 aCol; attribute vec2 aAge; varying vec4 vC; varying vec2 vAge; uniform float uScale;
      void main(){ vC = aCol; vAge = aAge; vec4 mv = modelViewMatrix * vec4(position,1.0);
      gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec4 vC; varying vec2 vAge; uniform sampler2D uNoise;
      void main(){
        // rotação por partícula (semente) e leve rotação com a idade
        float a0 = vAge.y * 6.2831 + vAge.x * 0.6;
        mat2 R = mat2(cos(a0), -sin(a0), sin(a0), cos(a0));
        vec2 uv = R * (gl_PointCoord - 0.5);
        float r = length(uv) * 2.0;
        ${additive ? `
        float n = texture2D(uNoise, uv * 0.6 + vAge.y).r;
        float a = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.5) * vC.a;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vC.rgb * (0.8 + 0.5 * n), a);` : `
        // fumaça/poeira: volumes com fbm, bordas erodidas com a idade e sombreamento pelo sol (oeste-noroeste, de cima)
        float n1 = texture2D(uNoise, uv * 1.4 + vAge.y * 3.7).r;
        float n2 = texture2D(uNoise, uv * 3.2 + vAge.y * 5.1 + vAge.x * 0.08).g;
        float n = n1 * 0.65 + n2 * 0.35;
        float body = 1.0 - r * r;
        float dens = body * 0.9 + (n - 0.5) * 1.5 - vAge.x * 0.4;
        float a = smoothstep(0.0, 0.75, dens) * smoothstep(1.0, 0.55, r) * vC.a;
        if (a < 0.01) discard;
        float lit = 0.72 + 0.38 * clamp(-uv.y * 1.4 - uv.x * 0.5 + (n - 0.5) * 0.8, -0.6, 1.0);
        gl_FragColor = vec4(vC.rgb * lit, a);`}
        #include <colorspace_fragment>
      }`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 20;
  return p;
}

export class SpriteFX {
  readonly group = new THREE.Group();
  private alpha: THREE.Points;
  private add: THREE.Points;
  private parts: SP[] = [];
  /** limite configurável (qualidade) */
  constructor(private cap: number, noise: THREE.Texture) {
    this.alpha = makePoints(cap, false);
    this.add = makePoints(Math.floor(cap / 2), true);
    for (const p of [this.alpha, this.add]) (p.material as THREE.ShaderMaterial).uniforms.uNoise.value = noise;
    this.group.add(this.alpha, this.add);
  }

  setViewportHeight(h: number) {
    for (const p of [this.alpha, this.add]) (p.material as THREE.ShaderMaterial).uniforms.uScale.value = h * 0.9;
  }

  get count() {
    return this.parts.length;
  }

  emit(kind: SpriteKind, x: number, y: number, z: number, n: number, opts: { vx?: number; vy?: number; vz?: number; spread?: number; speed?: number; size?: number; tint?: [number, number, number] } = {}) {
    const d = DEF[kind];
    // respeita o orçamento: partículas excedentes são descartadas (mais antigas primeiro)
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= this.cap * 1.4) this.parts.shift();
      const sp = opts.spread ?? 1;
      const spd = opts.speed ?? 1;
      const c = opts.tint ?? d.col;
      const k = 0.85 + Math.random() * 0.3;
      this.parts.push({
        x, y, z,
        vx: (opts.vx ?? 0) + (Math.random() - 0.5) * 2 * sp * spd,
        vy: (opts.vy ?? 0) + (Math.random() - 0.3) * sp * spd,
        vz: (opts.vz ?? 0) + (Math.random() - 0.5) * 2 * sp * spd,
        size: (d.size[0] + Math.random() * (d.size[1] - d.size[0])) * (opts.size ?? 1),
        grow: d.grow * (opts.size ?? 1),
        life: 0,
        max: d.life[0] + Math.random() * (d.life[1] - d.life[0]),
        r: c[0] * k, g: c[1] * k, b: c[2] * k, a: d.a,
        drag: d.drag, grav: d.grav, buoy: d.buoy, add: d.add,
        seed: Math.random(),
      });
    }
  }

  update(dt: number, windX = 0.6, windZ = 0.4) {
    const ps = this.parts;
    let w = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      const dr = Math.exp(-p.drag * dt);
      p.vx = p.vx * dr + windX * p.buoy * 0.3 * dt;
      p.vz = p.vz * dr + windZ * p.buoy * 0.3 * dt;
      p.vy = p.vy * dr + (p.buoy - p.grav) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.grav > 0 && p.y < -0.2) p.life = p.max;
      p.size = Math.max(0.02, p.size + p.grow * dt);
      ps[w++] = p;
    }
    ps.length = w;
    this.flush(this.alpha, false);
    this.flush(this.add, true);
  }

  private flush(pts: THREE.Points, additive: boolean) {
    const pos = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const size = pts.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const col = pts.geometry.getAttribute('aCol') as THREE.BufferAttribute;
    const age = pts.geometry.getAttribute('aAge') as THREE.BufferAttribute;
    const cap = pos.count;
    let n = 0;
    for (const p of this.parts) {
      if (p.add !== additive || n >= cap) continue;
      const t = p.life / p.max;
      const fade = additive ? 1 - t : Math.min(1, p.life * 8) * (1 - t) * (1 - t * 0.3);
      pos.setXYZ(n, p.x, p.y, p.z);
      size.setX(n, p.size);
      col.setXYZW(n, p.r, p.g, p.b, p.a * fade);
      age.setXY(n, t, p.seed);
      n++;
    }
    pts.geometry.setDrawRange(0, n);
    pos.needsUpdate = size.needsUpdate = col.needsUpdate = age.needsUpdate = true;
  }
}
