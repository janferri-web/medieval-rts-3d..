import * as THREE from 'three';

/**
 * Anéis e manchas de espuma sobre a água (ondas circulares de impactos e da proa)
 * e marcas no solo (crateras), via quads instanciados com shader procedural.
 */
interface Ring {
  x: number; y: number; z: number;
  r0: number; r1: number;
  life: number; max: number;
  kind: number; // 0 anel, 1 espuma, 2 cratera
  a: number;
}

export class WaterDecals {
  readonly mesh: THREE.InstancedMesh;
  private items: Ring[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  private attr: THREE.InstancedBufferAttribute;

  constructor(private cap: number, noise: THREE.Texture) {
    const g = new THREE.PlaneGeometry(1, 1);
    this.attr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    g.setAttribute('aRing', this.attr);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      uniforms: { uNoise: { value: noise } },
      vertexShader: `attribute vec4 aRing; varying vec4 vR; varying vec2 vUv; varying vec3 vW;
        void main(){ vR = aRing; vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec4 vR; varying vec2 vUv; varying vec3 vW; uniform sampler2D uNoise;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float n = texture2D(uNoise, vW.xz * 0.35).g;
          float a;
          vec3 c = vec3(0.92, 0.95, 0.96);
          if (vR.y < 0.5) { a = smoothstep(0.1, 0.0, abs(r - 0.85 - (n - 0.5) * 0.1)) * vR.x; }
          else if (vR.y < 1.5) { a = smoothstep(1.0, 0.3, r) * smoothstep(0.35, 0.65, n + (1.0 - r) * 0.3) * vR.x; }
          else { c = vec3(0.12, 0.1, 0.08); a = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.4) * vR.x; }
          if (a < 0.01) discard;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, cap);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
  }

  ring(x: number, y: number, z: number, r0: number, r1: number, life = 2.5, a = 0.7) {
    this.push({ x, y, z, r0, r1, life: 0, max: life, kind: 0, a });
  }
  foam(x: number, y: number, z: number, r0: number, r1: number, life = 3, a = 0.6) {
    this.push({ x, y, z, r0, r1, life: 0, max: life, kind: 1, a });
  }
  crater(x: number, y: number, z: number, r: number) {
    this.push({ x, y, z, r0: r, r1: r, life: 0, max: 90, kind: 2, a: 0.75 });
  }
  private push(r: Ring) {
    if (this.items.length >= this.cap) {
      // descarta o mais antigo que não seja cratera
      const i = this.items.findIndex((it) => it.kind !== 2);
      this.items.splice(i >= 0 ? i : 0, 1);
    }
    this.items.push(r);
  }

  update(dt: number) {
    let n = 0;
    this.items = this.items.filter((it) => (it.life += dt) < it.max);
    for (const it of this.items) {
      const t = it.life / it.max;
      const r = it.r0 + (it.r1 - it.r0) * (1 - Math.pow(1 - t, 2));
      this.m.compose(new THREE.Vector3(it.x, it.y, it.z), this.q, new THREE.Vector3(r * 2, r * 2, 1));
      this.mesh.setMatrixAt(n, this.m);
      const a = it.kind === 2 ? it.a * Math.min(1, (it.max - it.life) / 10) : it.a * (1 - t);
      this.attr.setXYZW(n, a, it.kind, 0, 0);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.attr.needsUpdate = true;
  }
}
