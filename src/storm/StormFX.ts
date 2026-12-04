import * as THREE from 'three';

/**
 * Efeitos da Lâmina da Tempestade — eletricidade "realista" (sem brilho genérico):
 *  - arcos irregulares que rastejam pela lâmina e saltam para o ar, gerados por deslocamento de
 *    ponto médio e guardados no referencial da lâmina (acompanham posição e rotação da espada em
 *    todas as animações, sem atraso);
 *  - rastro elétrico nos golpes (fita entre as últimas posições da lâmina) com microarcos;
 *  - descargas de impacto que se espalham pelo corpo do alvo, faíscas e clarão;
 *  - descargas residuais no corpo de quem está atordoado;
 *  - ativação (a energia sobe da empunhadura à ponta) e dissipação gradual.
 * Tudo numa malha de fitas voltadas para a câmera (uma chamada), pontos de brilho/faíscas (outra)
 * e no máximo duas luzes pontuais compartilhadas. Orçamento de arcos pelo perfil de qualidade.
 */

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _n1 = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _s = new THREE.Vector3();
const _cam = new THREE.Vector3();

/** arco no referencial local (u ao longo da lâmina; ox/oz nos eixos laterais da lâmina, em metros) */
interface LocalArc {
  pts: Float32Array; // [u, ox, oz] * n
  n: number;
  life: number;
  max: number;
  width: number;
}
interface BladeState {
  id: number;
  seg: (a: THREE.Vector3, b: THREE.Vector3, side: THREE.Vector3) => boolean;
  power: number; // 1 normal; >1 Tharok
  charge: number; // 0..1 (ativação); 1 = pronta
  fading: number; // >0: dissipando (s restantes)
  arcs: LocalArc[];
  trail: { a: THREE.Vector3; b: THREE.Vector3; age: number }[];
  dist: number;
  mid: THREE.Vector3;
  sparkT: number;
}
/** arco em coordenadas de mundo (impactos e corpo atordoado), relativo a um centro móvel */
interface WorldArc {
  pts: Float32Array; // [x, y, z] relativos ao centro
  n: number;
  life: number;
  max: number;
  width: number;
  center: () => THREE.Vector3 | null;
}
interface Crawl {
  id: number;
  center: () => THREE.Vector3 | null;
  t: number;
  dur: number;
  h: number;
  next: number;
}
interface Spark {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: number;
}

const VERT = /* glsl */ `
attribute float aAlpha;
attribute float aAcross;
varying float vAlpha;
varying float vAcross;
void main() {
  vAlpha = aAlpha;
  vAcross = aAcross;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
varying float vAlpha;
varying float vAcross;
void main() {
  // núcleo branco quase puro e franja azulada que se apaga nas bordas
  float x = abs(vAcross);
  float core = exp(-x * x * 18.0);
  float halo = exp(-x * x * 3.2);
  vec3 col = mix(vec3(0.32, 0.55, 1.0) * 0.9, vec3(0.95, 0.98, 1.0), core);
  float a = (core * 0.95 + halo * 0.45) * vAlpha;
  gl_FragColor = vec4(col * a, a);
}`;
const PVERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
varying float vAlpha;
void main() {
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float px = aSize * 420.0 / max(1.0, -mv.z);
  // tamanho mínimo: brilho legível de longe, com alfa reduzido na mesma proporção
  vAlpha *= mix(0.6, 1.0, clamp(px / 6.0, 0.0, 1.0));
  gl_PointSize = max(px, 6.0);
  gl_Position = projectionMatrix * mv;
}`;
const PFRAG = /* glsl */ `
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  float a = exp(-d * d * 4.0) * vAlpha;
  vec3 col = mix(vec3(0.45, 0.65, 1.0), vec3(1.0), exp(-d * d * 14.0));
  gl_FragColor = vec4(col * a, a);
}`;

export class StormFX {
  readonly group = new THREE.Group();
  private blades = new Map<number, BladeState>();
  private worldArcs: WorldArc[] = [];
  private crawls = new Map<number, Crawl>();
  private sparks: Spark[] = [];
  private ribbon: THREE.Mesh;
  private rPos: Float32Array;
  private rAlpha: Float32Array;
  private rAcross: Float32Array;
  private rCount = 0;
  private maxQuads: number;
  private points: THREE.Points;
  private pPos: Float32Array;
  private pSize: Float32Array;
  private pAlpha: Float32Array;
  private pCount = 0;
  private maxPoints = 900;
  private lights: THREE.PointLight[] = [];
  private flashes: { p: THREE.Vector3; t: number; k: number; range?: number; dur?: number }[] = [];
  /** limite de arcos simultâneos (perfil de qualidade) */
  readonly arcBudget: number;
  onCrackle?: (x: number, z: number, k: number) => void;

  constructor(level: 'low' | 'medium' | 'high') {
    this.arcBudget = level === 'low' ? 70 : level === 'medium' ? 140 : 220;
    this.maxQuads = this.arcBudget * 12 + 600;
    const n = this.maxQuads * 6;
    this.rPos = new Float32Array(n * 3);
    this.rAlpha = new Float32Array(n);
    this.rAcross = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.rPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.rAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAcross', new THREE.BufferAttribute(this.rAcross, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      side: THREE.DoubleSide,
    });
    this.ribbon = new THREE.Mesh(g, mat);
    this.ribbon.frustumCulled = false;
    this.ribbon.renderOrder = 8;
    this.ribbon.name = 'tempestade.arcos';
    this.group.add(this.ribbon);
    this.pPos = new Float32Array(this.maxPoints * 3);
    this.pSize = new Float32Array(this.maxPoints);
    this.pAlpha = new Float32Array(this.maxPoints);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aAlpha', new THREE.BufferAttribute(this.pAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    pg.setDrawRange(0, 0);
    this.points = new THREE.Points(
      pg,
      new THREE.ShaderMaterial({ vertexShader: PVERT, fragmentShader: PFRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    this.group.add(this.points);
    for (let i = 0; i < (level === 'low' ? 1 : 2); i++) {
      const l = new THREE.PointLight(0x9cc4ff, 0, 7, 1.6);
      l.castShadow = false;
      this.lights.push(l);
      this.group.add(l);
    }
  }

  // ------------------------------------------------------------------ API
  /**
   * Acende a lâmina de uma unidade. `seg` devolve base e ponta da lâmina (mundo) e um eixo lateral
   * (largura da lâmina). `charge`: começa a ativação (energia sobe da empunhadura à ponta).
   */
  attach(id: number, seg: BladeState['seg'], power = 1, charge = true) {
    const b = this.blades.get(id);
    if (b) {
      b.fading = 0;
      b.power = power;
      b.seg = seg;
      return;
    }
    this.blades.set(id, { id, seg, power, charge: charge ? 0 : 1, fading: 0, arcs: [], trail: [], dist: 0, mid: new THREE.Vector3(), sparkT: 0 });
  }
  /** apaga a lâmina com dissipação gradual */
  detach(id: number, fade = 1.4) {
    const b = this.blades.get(id);
    if (b && !b.fading) b.fading = fade;
  }
  has(id: number) {
    const b = this.blades.get(id);
    return !!b && !b.fading;
  }
  /** progresso da ativação (0..1) */
  chargeOf(id: number) {
    return this.blades.get(id)?.charge ?? 0;
  }

  /** descarga de impacto: arcos do ponto de contato pelo corpo do alvo, faíscas e clarão */
  impact(point: THREE.Vector3, center: () => THREE.Vector3 | null, height: number, power = 1) {
    const c = center();
    if (!c) return;
    const n = Math.round(5 + power * 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const to = _q.set(Math.cos(a) * 0.32, 0.15 + Math.random() * height, Math.sin(a) * 0.32);
      const from = _p.copy(point).sub(c);
      this.pushWorldArc(from, to, 0.16, 7, 0.18 + Math.random() * 0.2, 0.05 * power, center);
    }
    // um ou dois arcos que descem até o chão
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      this.pushWorldArc(_p.copy(point).sub(c), _q.set(Math.cos(a) * 1.1, 0.02, Math.sin(a) * 1.1), 0.25, 8, 0.22, 0.04, center);
    }
    for (let i = 0; i < 18 * power; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(2 + Math.random() * 4);
      this.sparks.push({ p: point.clone(), v, life: 0, max: 0.25 + Math.random() * 0.4, size: 0.035 + Math.random() * 0.04 });
    }
    this.flashes.push({ p: point.clone(), t: 0.18, k: 7 * power });
    this.onCrackle?.(point.x, point.z, 1.2 * power);
  }

  /** descargas residuais no corpo durante o atordoamento */
  stun(id: number, center: () => THREE.Vector3 | null, dur: number, height = 2.1) {
    const c = this.crawls.get(id);
    if (c) {
      c.dur = Math.max(c.dur - c.t, dur);
      c.t = 0;
      return;
    }
    this.crawls.set(id, { id, center, t: 0, dur, h: height, next: 0 });
  }

  /** clarão de ativação (todas as luzes da lâmina de uma vez); `range` amplia o alcance da luz */
  flash(p: THREE.Vector3, k = 6, range = 7, dur = 0.22) {
    this.flashes.push({ p: p.clone(), t: dur, k, range, dur });
  }

  /**
   * Arco livre entre dois pontos do mundo (habilidades dos heróis). `force` ignora o orçamento
   * (raios principais nunca somem por falta de verba; os detalhes, sim).
   */
  arc(from: THREE.Vector3, to: THREE.Vector3, amp: number, n: number, life: number, width: number, force = false) {
    if (!force && this.worldArcs.length > this.arcBudget * 0.8) return;
    const pts = new Float32Array(n * 3);
    this.jag(n, amp, pts, [from.x, from.y, from.z], [to.x, to.y, to.z]);
    this.worldArcs.push({ pts, n, life, max: life, width, center: () => _zero });
  }

  /** raio do céu ao chão: tronco irregular + ramificações + clarão de longo alcance */
  bolt(from: THREE.Vector3, to: THREE.Vector3, width = 0.32, life = 0.32, branches = 5) {
    const len = from.distanceTo(to);
    const n = 41;
    const pts = new Float32Array(n * 3);
    this.jag(n, len * 0.16, pts, [from.x, from.y, from.z], [to.x, to.y, to.z]);
    this.worldArcs.push({ pts, n, life, max: life, width, center: () => _zero });
    // halo largo e fraco em volta do tronco
    this.worldArcs.push({ pts: pts.slice(), n, life: life * 0.7, max: life * 0.7, width: width * 4, center: () => _zero });
    for (let i = 0; i < branches; i++) {
      const k = 2 + Math.floor(Math.random() * (n - 12));
      const a = new THREE.Vector3(pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]);
      const l = len * (0.08 + Math.random() * 0.18);
      const ang = Math.random() * Math.PI * 2;
      const b = a.clone().add(new THREE.Vector3(Math.cos(ang) * l * 0.7, -l * (0.4 + Math.random() * 0.5), Math.sin(ang) * l * 0.7));
      this.arc(a, b, l * 0.2, 13, life * (0.6 + Math.random() * 0.4), width * 0.4, true);
    }
    this.flashes.push({ p: to.clone().setY(to.y + 2), t: 0.3, k: 26, range: 45, dur: 0.3 });
    this.onCrackle?.(to.x, to.z, 3);
  }

  /** faíscas soltas num ponto (rastro, impacto no chão) */
  sparksAt(p: THREE.Vector3, n: number, speed = 3) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random()));
      this.sparks.push({ p: p.clone(), v, life: 0, max: 0.25 + Math.random() * 0.45, size: 0.03 + Math.random() * 0.04 });
    }
  }

  // ------------------------------------------------------------------ geração
  private jag(n: number, amp: number, out: Float32Array, a: number[], b: number[]) {
    // deslocamento do ponto médio (fractal), extremos fixos
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      out[i * 3] = a[0] + (b[0] - a[0]) * t;
      out[i * 3 + 1] = a[1] + (b[1] - a[1]) * t;
      out[i * 3 + 2] = a[2] + (b[2] - a[2]) * t;
    }
    let step = n - 1;
    let k = amp;
    while (step > 1) {
      const h = step >> 1;
      for (let i = h; i < n - 1; i += step) {
        out[i * 3] += (Math.random() - 0.5) * k;
        out[i * 3 + 1] += (Math.random() - 0.5) * k;
        out[i * 3 + 2] += (Math.random() - 0.5) * k;
      }
      step = h;
      k *= 0.55;
    }
    // ruído fino em todos os vértices internos
    for (let i = 1; i < n - 1; i++) for (let j = 0; j < 3; j++) out[i * 3 + j] += (Math.random() - 0.5) * amp * 0.25;
  }

  private pushWorldArc(from: THREE.Vector3, to: THREE.Vector3, amp: number, n: number, life: number, width: number, center: () => THREE.Vector3 | null) {
    if (this.worldArcs.length > this.arcBudget * 0.6) return;
    const pts = new Float32Array(n * 3);
    this.jag(n, amp, pts, [from.x, from.y, from.z], [to.x, to.y, to.z]);
    this.worldArcs.push({ pts, n, life, max: life, width, center });
  }

  /** novo arco na lâmina (coordenadas locais) */
  private bladeArc(b: BladeState, len: number, reachU: number, detail: number) {
    const long = Math.random() < 0.14 * b.power;
    const u0 = Math.random() * reachU;
    const span = long ? 0.15 + Math.random() * 0.3 : 0.08 + Math.random() * 0.22;
    const u1 = Math.min(reachU, u0 + span * (Math.random() < 0.5 ? 1 : -1) * 1) ;
    const side = (Math.random() < 0.5 ? -1 : 1) * 0.022;
    const out = long ? 0.18 + Math.random() * 0.35 : 0.02 + Math.random() * 0.06;
    const ang = Math.random() * Math.PI * 2;
    const n = long ? 10 : Math.max(4, Math.round(6 * detail));
    const pts = new Float32Array(n * 3);
    // salto para fora: o meio do arco se afasta da lâmina (para o ar), extremos colados nela
    const a = [u0, side, 0], c = [Math.max(0, u1), -side * 0.5, 0];
    this.jag(n, (long ? 0.12 : 0.035) / len, pts, a, c);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const bulge = Math.sin(Math.PI * t) * out;
      pts[i * 3 + 1] += Math.cos(ang) * bulge + pts[i * 3 + 1] * 0;
      pts[i * 3 + 2] += Math.sin(ang) * bulge;
      // u é adimensional; o deslocamento do jag em u foi feito em metros/len
    }
    b.arcs.push({ pts, n, life: long ? 0.09 + Math.random() * 0.08 : 0.05 + Math.random() * 0.09, max: 0.12, width: long ? 0.026 : 0.018 + Math.random() * 0.01 });
  }

  // ------------------------------------------------------------------ fitas
  private quad(p0: THREE.Vector3, p1: THREE.Vector3, w0: number, w1: number, a0: number, a1: number) {
    if (this.rCount >= this.maxQuads) return;
    _d.subVectors(p1, p0);
    _s.subVectors(_cam, p0);
    _n1.crossVectors(_d, _s);
    const l = _n1.length();
    if (l < 1e-8) return;
    _n1.multiplyScalar(1 / l);
    // largura mínima em pixels: de longe (zoom de RTS) o arco continua legível (~2,5 px), sem
    // engrossar de perto; o brilho é compensado para não virar uma faixa chapada
    const floor = Math.sqrt(_s.lengthSq()) * 0.0024;
    if (w0 < floor) {
      const g = w0 / floor;
      a0 *= 0.55 + 0.45 * g;
      a1 *= 0.55 + 0.45 * g;
      w1 = Math.max(w1, floor * 0.85);
      w0 = floor;
    }
    const o = this.rCount * 6;
    const P = this.rPos, A = this.rAlpha, C = this.rAcross;
    const v = (i: number, base: THREE.Vector3, w: number, sgn: number, al: number) => {
      P[(o + i) * 3] = base.x + _n1.x * w * sgn;
      P[(o + i) * 3 + 1] = base.y + _n1.y * w * sgn;
      P[(o + i) * 3 + 2] = base.z + _n1.z * w * sgn;
      A[o + i] = al;
      C[o + i] = sgn;
    };
    v(0, p0, w0, -1, a0);
    v(1, p0, w0, 1, a0);
    v(2, p1, w1, 1, a1);
    v(3, p0, w0, -1, a0);
    v(4, p1, w1, 1, a1);
    v(5, p1, w1, -1, a1);
    this.rCount++;
  }

  private point(p: THREE.Vector3, size: number, alpha: number) {
    if (this.pCount >= this.maxPoints) return;
    const i = this.pCount++;
    this.pPos[i * 3] = p.x;
    this.pPos[i * 3 + 1] = p.y;
    this.pPos[i * 3 + 2] = p.z;
    this.pSize[i] = size;
    this.pAlpha[i] = alpha;
  }

  // ------------------------------------------------------------------ quadro
  update(dt: number, camera: THREE.Camera) {
    _cam.setFromMatrixPosition(camera.matrixWorld);
    this.rCount = 0;
    this.pCount = 0;
    let arcsLeft = this.arcBudget;
    const lightCands: { p: THREE.Vector3; k: number; d: number; r?: number }[] = [];

    for (const b of [...this.blades.values()]) {
      const side = _s;
      if (!b.seg(_a, _b, side)) {
        this.blades.delete(b.id);
        continue;
      }
      // referencial da lâmina
      _d.subVectors(_b, _a);
      const len = _d.length();
      if (len < 1e-4) continue;
      const dir = _d.clone().multiplyScalar(1 / len);
      const n1 = side.clone().addScaledVector(dir, -side.dot(dir)).normalize();
      const n2 = new THREE.Vector3().crossVectors(dir, n1);
      b.mid.copy(_a).addScaledVector(dir, len * 0.5);
      b.dist = b.mid.distanceTo(_cam);
      // ativação e dissipação
      if (b.charge < 1) b.charge = Math.min(1, b.charge + dt / 1.25);
      let k = 1;
      if (b.fading > 0) {
        b.fading -= dt;
        k = Math.max(0, b.fading / 1.4);
        if (b.fading <= 0) {
          this.blades.delete(b.id);
          continue;
        }
      }
      const reach = b.charge;
      const lod = b.dist < 45 ? 1 : b.dist < 100 ? 0.45 : b.dist < 180 ? 0.12 : 0;
      if (lod <= 0) {
        b.arcs.length = 0;
        b.trail.length = 0;
        continue;
      }
      // brilho ao longo da lâmina (energia rastejando: intensidade ondula de baixo para cima)
      const tt = performance.now() * 0.001;
      const gl = Math.max(2, Math.round(7 * Math.min(1, lod * 1.5)));
      for (let i = 0; i < gl; i++) {
        const u = (i + 0.5) / gl;
        if (u > reach) break;
        const pulse = 0.55 + 0.45 * Math.sin(tt * 23 - u * 9 + b.id) * Math.sin(tt * 7.3 + u * 4);
        _p.copy(_a).addScaledVector(dir, len * u);
        this.point(_p, (0.09 + 0.05 * b.power) * (0.7 + 0.5 * pulse), 0.5 * k * (0.5 + 0.5 * pulse));
      }
      // arcos: renovação contínua (vida curta = cintilação), número pelo LOD e pela potência
      const want = Math.round((5 + 3 * b.power) * lod * k);
      for (const a of b.arcs) a.life -= dt;
      b.arcs = b.arcs.filter((a) => a.life > 0);
      while (b.arcs.length < want && arcsLeft > 0) {
        this.bladeArc(b, len, reach, lod);
        arcsLeft--;
      }
      arcsLeft -= b.arcs.length;
      for (const arc of b.arcs) {
        const al = Math.min(1, arc.life / 0.04) * k * (0.75 + 0.25 * b.power);
        let prev: THREE.Vector3 | null = null;
        for (let i = 0; i < arc.n; i++) {
          const u = arc.pts[i * 3], ox = arc.pts[i * 3 + 1], oz = arc.pts[i * 3 + 2];
          _q.copy(_a).addScaledVector(dir, len * u).addScaledVector(n1, ox).addScaledVector(n2, oz);
          if (prev) this.quad(prev, _q, arc.width, arc.width * 0.85, al, al);
          prev = (prev ?? new THREE.Vector3()).copy(_q);
        }
      }
      // rastro nos golpes: guarda as posições recentes e desenha a fita quando a ponta corre
      b.trail.unshift({ a: _a.clone(), b: _b.clone(), age: 0 });
      for (const t of b.trail) t.age += dt;
      while (b.trail.length > 2 && b.trail[b.trail.length - 1].age > 0.24) b.trail.pop();
      if (b.trail.length > 2 && lod > 0.3) {
        const sp = b.trail[0].b.distanceTo(b.trail[1].b) / Math.max(1e-3, dt);
        if (sp > 3.2) {
          const vis = Math.min(1, (sp - 3.2) / 5) * k;
          for (let i = 0; i < b.trail.length - 1; i++) {
            const t0 = b.trail[i], t1 = b.trail[i + 1];
            const f0 = 1 - t0.age / 0.24, f1 = 1 - t1.age / 0.24;
            // fita fina na ponta (onde o golpe corta o ar) e fraca perto da empunhadura
            _p.lerpVectors(t0.a, t0.b, 0.55);
            _q.lerpVectors(t1.a, t1.b, 0.55);
            const w0 = t0.a.distanceTo(t0.b) * 0.22, w1 = t1.a.distanceTo(t1.b) * 0.22;
            this.quad(_p, _q, w0 * f0, w1 * f1, 0.22 * vis * f0, 0.22 * vis * f1);
            // microarcos dentro do rastro
            if (Math.random() < 0.35 * vis && arcsLeft > 0) {
              const pa = new THREE.Vector3().lerpVectors(t0.a, t0.b, 0.5 + Math.random() * 0.5);
              const pb = new THREE.Vector3().lerpVectors(t1.a, t1.b, 0.5 + Math.random() * 0.5);
              const pts = new Float32Array(15);
              this.jag(5, 0.12, pts, [pa.x, pa.y, pa.z], [pb.x, pb.y, pb.z]);
              this.worldArcs.push({ pts, n: 5, life: 0.07, max: 0.07, width: 0.014, center: () => _zero });
              arcsLeft--;
            }
          }
        }
      }
      // faíscas ocasionais caindo da lâmina
      b.sparkT -= dt;
      if (b.sparkT <= 0 && lod > 0.4) {
        b.sparkT = 0.12 + Math.random() * 0.25;
        const u = Math.random() * reach;
        const p = _a.clone().addScaledVector(dir, len * u);
        this.sparks.push({ p, v: new THREE.Vector3((Math.random() - 0.5) * 1.5, Math.random() * 1.2, (Math.random() - 0.5) * 1.5), life: 0, max: 0.3 + Math.random() * 0.3, size: 0.03 });
        if (Math.random() < 0.35) this.onCrackle?.(p.x, p.z, 0.35 * k);
      }
      if (b.dist < 70) lightCands.push({ p: b.mid.clone(), k: (1.2 + b.power) * k * (0.75 + 0.5 * Math.random()), d: b.dist });
    }

    // descargas no corpo (atordoamento)
    for (const c of [...this.crawls.values()]) {
      c.t += dt;
      const ctr = c.center();
      if (!ctr || c.t > c.dur) {
        this.crawls.delete(c.id);
        continue;
      }
      if (ctr.distanceTo(_cam) > 120) continue;
      c.next -= dt;
      const fade = 1 - c.t / c.dur;
      if (c.next <= 0) {
        c.next = 0.05 + Math.random() * 0.06;
        const n = 1 + Math.round(2 * fade);
        for (let i = 0; i < n; i++) {
          const a0 = Math.random() * Math.PI * 2, a1 = a0 + (Math.random() - 0.5) * 2.2;
          const y0 = 0.2 + Math.random() * c.h, y1 = Math.max(0.05, y0 + (Math.random() - 0.5) * 0.8);
          const r = 0.3 + Math.random() * 0.08;
          this.pushWorldArc(_p.set(Math.cos(a0) * r, y0, Math.sin(a0) * r), _q.set(Math.cos(a1) * r, y1, Math.sin(a1) * r), 0.14, 6, 0.06 + Math.random() * 0.05, 0.016 + 0.01 * fade, c.center);
        }
        if (Math.random() < 0.25) this.onCrackle?.(ctr.x, ctr.z, 0.3 * fade);
      }
      if (ctr.distanceTo(_cam) < 60) lightCands.push({ p: ctr.clone().setY(ctr.y + 1.1), k: 0.8 * fade, d: ctr.distanceTo(_cam) + 10 });
    }

    // arcos de mundo (impactos, rastro, corpo)
    for (const w of this.worldArcs) w.life -= dt;
    this.worldArcs = this.worldArcs.filter((w) => w.life > 0);
    for (const w of this.worldArcs) {
      const ctr = w.center();
      if (!ctr) continue;
      const al = Math.min(1, (w.life / w.max) * 1.6);
      let prev: THREE.Vector3 | null = null;
      for (let i = 0; i < w.n; i++) {
        _q.set(ctr.x + w.pts[i * 3], ctr.y + w.pts[i * 3 + 1], ctr.z + w.pts[i * 3 + 2]);
        if (prev) this.quad(prev, _q, w.width, w.width * 0.8, al, al);
        prev = (prev ?? new THREE.Vector3()).copy(_q);
      }
    }

    // faíscas
    for (const s of this.sparks) {
      s.life += dt;
      s.v.y -= 9.8 * dt;
      s.p.addScaledVector(s.v, dt);
    }
    this.sparks = this.sparks.filter((s) => s.life < s.max);
    if (this.sparks.length > 400) this.sparks.splice(0, this.sparks.length - 400);
    for (const s of this.sparks) this.point(s.p, s.size, 1 - s.life / s.max);

    // clarões e luzes (no máximo duas, para as fontes mais fortes perto da câmera)
    for (const f of this.flashes) f.t -= dt;
    this.flashes = this.flashes.filter((f) => f.t > 0);
    for (const f of this.flashes) {
      const ff = f.t / (f.dur ?? 0.2);
      lightCands.push({ p: f.p, k: f.k * ff, d: f.p.distanceTo(_cam) - 30, r: f.range });
      this.point(f.p, 0.6 * ff * Math.min(3, (f.range ?? 7) / 7), 0.8);
    }
    lightCands.sort((a, b) => b.k / (1 + a.d * 0.02) - a.k / (1 + b.d * 0.02));
    this.lights.forEach((l, i) => {
      const c = lightCands[i];
      // a luz nunca some (visible): mudar o número de luzes ativas recompila todos os materiais
      // iluminados da cena (travadas de centenas de ms no celular) — apagada = intensidade zero
      if (!c) {
        l.intensity = 0;
        return;
      }
      l.position.copy(c.p);
      l.intensity = c.k * 2.2;
      l.distance = c.r ?? 7;
    });

    const g = this.ribbon.geometry;
    g.setDrawRange(0, this.rCount * 6);
    for (const k of ['position', 'aAlpha', 'aAcross']) {
      const at = g.getAttribute(k) as THREE.BufferAttribute;
      at.clearUpdateRanges();
      at.addUpdateRange(0, this.rCount * 6 * at.itemSize);
      at.needsUpdate = true;
    }
    this.ribbon.visible = this.rCount > 0;
    const pg = this.points.geometry;
    pg.setDrawRange(0, this.pCount);
    for (const k of ['position', 'aSize', 'aAlpha']) {
      const at = pg.getAttribute(k) as THREE.BufferAttribute;
      at.clearUpdateRanges();
      at.addUpdateRange(0, this.pCount * at.itemSize);
      at.needsUpdate = true;
    }
    this.points.visible = this.pCount > 0;
  }

  /** número de lâminas ativas (HUD de desempenho) */
  get active() {
    return this.blades.size;
  }
}

const _zero = new THREE.Vector3();
