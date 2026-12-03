import * as THREE from 'three';
import type { StormFX } from '../storm/StormFX';
import type { Sfx } from '../fx/Sfx';
import type { SpriteFX } from '../fx/SpriteFX';
import type { WaterDecals } from '../fx/WaterDecals';
import type { Lighting } from '../render/Lighting';
import { skyMood } from '../render/Sky';
import { damp } from '../utils/math';

const RING_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = /* glsl */ `
uniform float uK; uniform float uAlpha; uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float r = length(c);
  // frente da onda: anel fino e brilhante, com "rastro" interno e franjas elétricas
  float front = exp(-pow((r - uK) * 22.0, 2.0));
  float wake = smoothstep(uK, uK - 0.35, r) * smoothstep(0.0, uK, r) * 0.25;
  float ang = atan(c.y, c.x);
  float jag = 0.6 + 0.4 * sin(ang * 23.0 + uTime * 40.0) * sin(ang * 7.0 - uTime * 17.0);
  float a = (front * jag + wake) * uAlpha * step(r, 1.0);
  vec3 col = mix(vec3(0.35, 0.55, 1.0), vec3(1.0), front * 0.7);
  gl_FragColor = vec4(col * a, a);
}`;

/** indicador de mira da suprema: disco com borda e raios, sobre o relevo */
const AIM_FRAG = /* glsl */ `
uniform float uTime; uniform float uOk;
varying vec2 vUv;
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float r = length(c);
  if (r > 1.0) discard;
  float edge = smoothstep(0.93, 0.985, r) * (1.0 - smoothstep(0.985, 1.0, r));
  float fill = 0.12 + 0.06 * sin(r * 26.0 - uTime * 6.0);
  float ang = atan(c.y, c.x);
  float spokes = smoothstep(0.96, 1.0, abs(sin(ang * 6.0 + uTime * 0.8))) * smoothstep(0.2, 0.9, r) * 0.35;
  vec3 col = mix(vec3(1.0, 0.35, 0.25), vec3(0.45, 0.7, 1.0), uOk);
  float a = edge * 0.95 + fill * 0.6 + spokes;
  gl_FragColor = vec4(col * a, a * 0.85);
}`;

interface Wave {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  r: number;
}

/**
 * Efeitos das habilidades dos heróis que vão além da lâmina: ondas de energia no chão, dragão de
 * raios, clima (céu escurecendo, relâmpagos nas nuvens, clarões na luz do sol), poeira e crateras.
 * Malhas e materiais pré-criados e reaproveitados (nada é alocado durante a habilidade).
 */
export class HeroFX {
  readonly group = new THREE.Group();
  private waves: Wave[] = [];
  private pool: THREE.Mesh[] = [];
  readonly aim: THREE.Mesh;
  private aimMat: THREE.ShaderMaterial;
  /** clima alvo (0..1) e atual */
  storm = 0;
  private stormGoal = 0;
  private flashK = 0;
  private cloudT = 0;
  /** centro da tempestade (relâmpagos entre as nuvens) */
  readonly center = new THREE.Vector3();
  private dragons: { pts: THREE.Vector3[]; t: number; dur: number }[] = [];
  private base: { sun: number; hemi: number; fog: THREE.Color; env: number } | null = null;

  constructor(
    private storm3: StormFX,
    private sprites: SpriteFX,
    private decals: WaterDecals,
    private sfx: Sfx,
  ) {
    this.group.name = 'herois.fx';
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
          vertexShader: RING_VERT,
          fragmentShader: RING_FRAG,
          uniforms: { uK: { value: 0 }, uAlpha: { value: 0 }, uTime: { value: 0 } },
          transparent: true,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
        }),
      );
      m.visible = false;
      m.renderOrder = 7;
      m.frustumCulled = false;
      this.pool.push(m);
      this.group.add(m);
    }
    this.aimMat = new THREE.ShaderMaterial({
      vertexShader: RING_VERT,
      fragmentShader: AIM_FRAG,
      uniforms: { uTime: { value: 0 }, uOk: { value: 1 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    // grade fina que acompanha o relevo (vértices ajustados a cada quadro)
    this.aim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 16, 16).rotateX(-Math.PI / 2), this.aimMat);
    this.aim.visible = false;
    this.aim.renderOrder = 9;
    this.aim.frustumCulled = false;
    this.group.add(this.aim);
  }

  /** posiciona o indicador de mira (raio r) sobre o relevo; ok = dentro do alcance */
  showAim(x: number, z: number, r: number, ok: boolean, heightAt: (x: number, z: number) => number) {
    const g = this.aim.geometry as THREE.BufferGeometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = (uv.getX(i) * 2 - 1) * r, pz = -(uv.getY(i) * 2 - 1) * r;
      pos.setXYZ(i, px, heightAt(x + px, z + pz) + 0.25, pz);
    }
    pos.needsUpdate = true;
    this.aim.position.set(x, 0, z);
    this.aimMat.uniforms.uOk.value = ok ? 1 : 0;
    this.aim.visible = true;
  }
  hideAim() {
    this.aim.visible = false;
  }

  /** onda de energia rasante que se expande do ponto */
  wave(p: THREE.Vector3, r: number, dur = 0.9, delay = 0) {
    const m = this.pool.find((x) => !x.visible) ?? this.pool[0];
    this.waves = this.waves.filter((w) => w.mesh !== m);
    m.position.copy(p).setY(p.y + 0.3);
    m.scale.setScalar(r);
    m.visible = true;
    this.waves.push({ mesh: m, t: -delay, dur, r });
  }

  /** céu: escurece até `k` (0..1); 0 = volta ao normal gradualmente */
  setStorm(k: number, at?: THREE.Vector3) {
    this.stormGoal = k;
    if (at) this.center.copy(at);
  }
  /** clarão no céu e na luz do sol (relâmpago) */
  skyFlash(k = 1) {
    this.flashK = Math.max(this.flashK, k);
  }

  /**
   * Silhueta de dragão feita de raios, breve, serpenteando sobre o alvo e mergulhando nele:
   * corpo sinuoso (arcos encadeados), cabeça com mandíbulas e chifres, patas e garras.
   */
  dragon(target: THREE.Vector3, from: THREE.Vector3, dur = 0.9) {
    const pts: THREE.Vector3[] = [];
    const dir = new THREE.Vector3(target.x - from.x, 0, target.z - from.z).normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const N = 34;
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1);
      // da cauda (alto, atrás do herói) à cabeça (descendo sobre o alvo)
      const along = -22 + s * 26;
      const lat = Math.sin(s * Math.PI * 2.4) * (7 - s * 4);
      const y = 52 - s * s * 30 + Math.sin(s * Math.PI * 3) * 3;
      pts.push(new THREE.Vector3(target.x + dir.x * along + side.x * lat, target.y + y, target.z + dir.z * along + side.z * lat));
    }
    this.dragons.push({ pts, t: 0, dur });
  }

  /** impacto da suprema: poeira, cratera, ondas e luz */
  groundBlast(p: THREE.Vector3, r: number) {
    const s = this.sprites;
    s.emit('dust', p.x, p.y + 0.3, p.z, 14, { spread: r * 0.55, speed: 5, size: 2.8, vy: 1.1 });
    s.emit('dirt', p.x, p.y + 0.3, p.z, 18, { spread: 1.2, speed: 9, size: 1, vy: 6 });
    s.emit('smoke', p.x, p.y + 1, p.z, 6, { spread: r * 0.3, speed: 1.5, size: 4.2, vy: 2, tint: [0.55, 0.58, 0.65] });
    this.decals.crater(p.x, p.y + 0.05, p.z, Math.min(3.2, r * 0.45));
    this.wave(p, r * 1.35, 0.8);
    this.wave(p, r * 1.9, 1.3, 0.12);
    this.wave(p, r * 1.1, 0.7, 0.35);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
      const l = r * (0.5 + Math.random() * 0.6);
      this.storm3.arc(p.clone().setY(p.y + 0.3), new THREE.Vector3(p.x + Math.cos(a) * l, p.y + 0.15, p.z + Math.sin(a) * l), l * 0.18, 11, 0.25 + Math.random() * 0.25, 0.07, true);
    }
    this.storm3.sparksAt(p.clone().setY(p.y + 0.5), 70, 9);
  }

  /** aplica o clima à iluminação e à névoa (por quadro, depois da iluminação do jogo) */
  apply(dt: number, lighting: Lighting, fog: THREE.Fog, scene: THREE.Scene, camPos: THREE.Vector3) {
    if (!this.base) this.base = { sun: lighting.sun.intensity, hemi: lighting.hemi.intensity, fog: fog.color.clone(), env: scene.environmentIntensity };
    const B = this.base;
    this.storm = damp(this.storm, this.stormGoal, this.stormGoal > this.storm ? 1.6 : 0.55, dt);
    if (this.storm < 0.002 && this.stormGoal === 0) this.storm = 0;
    // relâmpagos dentro das nuvens enquanto a tempestade está forte
    if (this.storm > 0.45) {
      this.cloudT -= dt;
      if (this.cloudT <= 0) {
        this.cloudT = 0.25 + Math.random() * 0.9;
        this.skyFlash(0.35 + Math.random() * 0.5);
        if (Math.random() < 0.55) {
          // raio entre nuvens (horizontal, alto) — visível na câmera de terceira pessoa
          const a = Math.random() * Math.PI * 2, r = 25 + Math.random() * 40;
          const p0 = new THREE.Vector3(this.center.x + Math.cos(a) * r, this.center.y + 62 + Math.random() * 15, this.center.z + Math.sin(a) * r);
          const p1 = p0.clone().add(new THREE.Vector3((Math.random() - 0.5) * 45, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 45));
          this.storm3.arc(p0, p1, 9, 21, 0.18, 0.28, true);
          if (Math.random() < 0.5) this.sfx.thunder(p0.x, p0.z, 0.35);
        }
      }
    }
    this.flashK = Math.max(0, this.flashK - dt * 5.5);
    skyMood.storm.value = this.storm;
    skyMood.flash.value = this.flashK;
    const dark = 1 - 0.68 * this.storm;
    lighting.sun.intensity = B.sun * dark + this.flashK * 4.5;
    lighting.hemi.intensity = B.hemi * (1 - 0.35 * this.storm) + this.flashK * 1.6;
    lighting.hemi.color.setRGB(0.8 + this.flashK * 0.2, 0.84 + this.flashK * 0.16, 0.88 + this.flashK * 0.3);
    scene.environmentIntensity = B.env * (1 - 0.45 * this.storm) + this.flashK * 0.4;
    fog.color.copy(B.fog).lerp(_stormFog, this.storm * 0.75);
    // ondas
    for (const w of [...this.waves]) {
      w.t += dt;
      const mat = w.mesh.material as THREE.ShaderMaterial;
      if (w.t < 0) {
        mat.uniforms.uAlpha.value = 0;
        continue;
      }
      const u = w.t / w.dur;
      mat.uniforms.uK.value = 0.08 + u * 0.92;
      mat.uniforms.uAlpha.value = (1 - u) * 1.4;
      mat.uniforms.uTime.value += dt;
      if (u >= 1) {
        w.mesh.visible = false;
        this.waves.splice(this.waves.indexOf(w), 1);
      }
    }
    this.aimMat.uniforms.uTime.value += dt;
    // dragões: o corpo se revela da cauda à cabeça e cintila; some deixando arcos residuais
    for (const d of [...this.dragons]) {
      d.t += dt;
      const u = d.t / d.dur;
      const head = Math.min(d.pts.length - 1, Math.floor(u * 1.4 * d.pts.length));
      const tail = Math.max(0, Math.floor((u - 0.55) * 2.2 * d.pts.length));
      const near = d.pts[0].distanceTo(camPos) < 260;
      if (near)
        for (let i = Math.max(1, tail); i <= head; i++) {
          const w = 0.32 * Math.sin((i / d.pts.length) * Math.PI) + 0.08;
          this.storm3.arc(d.pts[i - 1], d.pts[i], 0.9, 6, 0.05, w, true);
          // escamas: arcos curtos laterais
          if (i % 3 === 0 && Math.random() < 0.7) {
            const o = new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3);
            this.storm3.arc(d.pts[i], d.pts[i].clone().add(o), 0.5, 5, 0.05, 0.06, true);
          }
          // patas com garras em dois pontos do corpo
          if (i === 10 || i === 20) {
            const down = d.pts[i].clone().add(new THREE.Vector3(0, -4.5, 0));
            this.storm3.arc(d.pts[i], down, 1, 7, 0.05, 0.1, true);
            for (let k = -1; k <= 1; k++) this.storm3.arc(down, down.clone().add(new THREE.Vector3(k * 0.9, -1.2, 0.6)), 0.25, 4, 0.05, 0.05, true);
          }
        }
      // cabeça: mandíbulas abertas e chifres
      if (near && head > 2 && u < 1) {
        const h = d.pts[head], prev = d.pts[head - 2];
        const f = h.clone().sub(prev).normalize();
        const up = new THREE.Vector3(0, 1, 0);
        const sd = new THREE.Vector3().crossVectors(f, up).normalize();
        const jawU = h.clone().addScaledVector(f, 3.2).addScaledVector(up, 1.1);
        const jawD = h.clone().addScaledVector(f, 3).addScaledVector(up, -1.2);
        this.storm3.arc(h, jawU, 0.5, 6, 0.05, 0.22, true);
        this.storm3.arc(h, jawD, 0.5, 6, 0.05, 0.2, true);
        for (const s of [-1, 1]) this.storm3.arc(h.clone().addScaledVector(up, 0.6), h.clone().addScaledVector(f, -2.4).addScaledVector(up, 2.2).addScaledVector(sd, s * 1.2), 0.4, 6, 0.05, 0.1, true);
      }
      if (u >= 1.25) this.dragons.splice(this.dragons.indexOf(d), 1);
    }
  }

  get busy() {
    return this.storm > 0.01 || this.waves.length > 0 || this.dragons.length > 0;
  }
}

const _stormFog = new THREE.Color(0.26, 0.29, 0.34);
