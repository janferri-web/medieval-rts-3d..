import * as THREE from 'three';
import { patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';
import type { EquipmentMaterials } from './Equipment';

/**
 * Equipamento próprio dos cavaleiros (etapa 5, revisão): capa de lã com barra bordada, elmo de
 * torneio fechado de aço polido com penacho (cavalaria pesada; a armadura de placas está em
 * `PlateShell`), lança de cavalaria com flâmula. Tudo procedural, preso aos ossos do avatar (peito/cabeça/mãos).
 * Coordenadas no referencial do osso (pessoa em escala real, frente = +z).
 */

let MATS: { polished: THREE.MeshStandardMaterial; gold: THREE.MeshStandardMaterial; plume: THREE.MeshStandardMaterial; cloak: Map<string, THREE.MeshStandardMaterial>; pennon: THREE.MeshStandardMaterial } | null = null;
function mats() {
  if (MATS) return MATS;
  MATS = {
    polished: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xc4c9d0, roughness: 0.28, metalness: 1 }), {}) as THREE.MeshStandardMaterial,
    gold: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xd9b24e, roughness: 0.35, metalness: 0.9 }), {}) as THREE.MeshStandardMaterial,
    plume: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xa81c18, roughness: 0.95 }), {}) as THREE.MeshStandardMaterial,
    cloak: new Map(),
    pennon: patchMaterial(new THREE.MeshStandardMaterial({ map: pennonTex(), side: THREE.DoubleSide, roughness: 0.9 }), {}) as THREE.MeshStandardMaterial,
  };
  return MATS;
}

function tex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** lã carmesim com dobras e barra bordada (losangos dourados e faixa na cor do reino) */
function cloakTex(kingdom: THREE.Color, patterned: boolean) {
  const k = `#${kingdom.getHexString(THREE.SRGBColorSpace)}`;
  return tex(256, 256, (c) => {
    c.fillStyle = '#86201c';
    c.fillRect(0, 0, 256, 256);
    // lã: manchas suaves de tingimento e fibras
    let sd = 5;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) {
      const l = rnd() < 0.5 ? 0 : 255;
      c.fillStyle = `rgba(${l},${l * 0.8},${l * 0.7},${0.025 + rnd() * 0.03})`;
      c.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 5, 1 + rnd() * 2);
    }
    // barra (v alto = borda de baixo)
    const y0 = patterned ? 200 : 228;
    c.fillStyle = '#d9b24e';
    c.fillRect(0, y0, 256, 4);
    c.fillRect(0, 250, 256, 6);
    if (patterned) {
      c.fillStyle = k;
      c.fillRect(0, y0 + 6, 256, 40);
      for (let x = 8; x < 256; x += 24) {
        c.fillStyle = '#e6cf8a';
        c.beginPath();
        c.moveTo(x, y0 + 26);
        c.lineTo(x + 8, y0 + 12);
        c.lineTo(x + 16, y0 + 26);
        c.lineTo(x + 8, y0 + 40);
        c.closePath();
        c.fill();
        c.fillStyle = '#8c1d1a';
        c.fillRect(x + 6, y0 + 24, 4, 4);
      }
      // ramagens na parte de cima
      c.strokeStyle = 'rgba(217,178,78,0.55)';
      c.lineWidth = 2;
      for (let x = 0; x < 256; x += 48)
        for (let y = 24; y < y0 - 20; y += 52) {
          c.beginPath();
          c.arc(x + 24, y, 10, 0.3, Math.PI * 1.7);
          c.stroke();
          c.beginPath();
          c.arc(x + 24, y, 3, 0, Math.PI * 2);
          c.stroke();
        }
    } else {
      c.fillStyle = k;
      c.fillRect(0, y0 + 6, 256, 14);
    }
    // laterais
    c.fillStyle = '#d9b24e';
    c.fillRect(0, 0, 4, 256);
    c.fillRect(252, 0, 4, 256);
  });
}

/** flâmula: carmesim com cruz dourada, cauda de andorinha */
function pennonTex() {
  return tex(128, 64, (c) => {
    c.fillStyle = '#a01c18';
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#d9b24e';
    c.fillRect(22, 4, 8, 56);
    c.fillRect(8, 28, 36, 8);
    c.fillStyle = '#2f4f9a';
    c.fillRect(0, 0, 6, 64);
  });
}

let WEAVE: THREE.CanvasTexture | null = null;
/** relevo da sarja de lã (mapa de relevo repetido) */
function weaveTex() {
  if (WEAVE) return WEAVE;
  WEAVE = tex(64, 64, (c) => {
    c.fillStyle = '#808080';
    c.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 2)
      for (let x = 0; x < 64; x += 2) {
        const on = ((x >> 1) + (y >> 1)) % 4 < 2;
        c.fillStyle = on ? '#b4b4b4' : '#4a4a4a';
        c.fillRect(x, y, 2, 2);
      }
  });
  WEAVE.colorSpace = THREE.NoColorSpace;
  WEAVE.wrapS = WEAVE.wrapT = THREE.RepeatWrapping;
  WEAVE.repeat.set(18, 22);
  return WEAVE;
}

/**
 * Capa de lã: franzida na gola, abre-se sobre os ombros e cai pelas costas em pregas fundas e
 * irregulares (mais largas embaixo); montado, a parte de baixo assenta sobre a garupa do cavalo e
 * escorre pelos lados. Forro de outra cor (face de trás), barra com debrum, sarja em relevo e
 * leve ondulação ao vento (mais forte na barra). Origem = osso do peito.
 */
export function cloak(kingdom: THREE.Color, patterned: boolean, mounted = true): THREE.Mesh {
  const M = mats();
  const key = `${kingdom.getHexString()}${patterned ? 'p' : ''}`;
  let mat = M.cloak.get(key);
  if (!mat) {
    const lining = kingdom.clone().multiplyScalar(0.55);
    mat = new THREE.MeshStandardMaterial({ map: cloakTex(kingdom, patterned), bumpMap: weaveTex(), bumpScale: 1.2, side: THREE.DoubleSide, roughness: 0.95 });
    const lin = { value: lining };
    patchMaterial(
      mat,
      {},
      (shader) => {
        shader.uniforms.uLining = lin;
        shader.vertexShader = replaceChunk(
          shader.vertexShader,
          '#include <project_vertex>',
          `{
  // ondulação: cresce para a barra (uv.y) e corre ao longo da largura
  float sy = uv.y * uv.y;
  transformed.z -= sin(uTime * 2.3 + uv.x * 9.0 + uv.y * 3.0) * 0.018 * sy;
  transformed.x += sin(uTime * 1.7 + uv.x * 5.0) * 0.008 * sy;
}
#include <project_vertex>`,
        );
        shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\nuniform vec3 uLining;');
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <color_fragment>',
          `#include <color_fragment>
if (!gl_FrontFacing) diffuseColor.rgb = uLining * (0.85 + 0.3 * texture2D(map, vMapUv * 3.0).r);`,
        );
      },
      'cloak-v2',
    );
    M.cloak.set(key, mat);
  }
  const nA = 30, nY = 22;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const L = mounted ? 0.95 : 1.05;
  // fases das pregas (determinísticas, irregulares)
  const folds = [
    [5.0, 0.0, 1.0],
    [8.3, 1.3, 0.55],
    [13.1, 2.1, 0.3],
  ];
  for (let j = 0; j <= nY; j++) {
    const s = j / nY;
    for (let i = 0; i <= nA; i++) {
      const u = i / nA;
      // abertura em volta do corpo: envolve os ombros no alto, cai mais reta embaixo
      const a = (u - 0.5) * (2.9 - 0.9 * Math.min(1, s * 1.6));
      // raio: gola franzida → ombros → costas
      const sh = Math.min(1, s / 0.16);
      let r = 0.12 + 0.11 * sh * sh * (3 - 2 * sh) + 0.06 * s;
      // pregas: profundidade cresce do franzido para a barra
      const famp = 0.045 * Math.min(1, s / 0.55) + 0.01;
      let fold = 0;
      for (const [fr, ph, w] of folds) fold += Math.sin(u * fr * Math.PI + ph + s * 0.8) * w;
      r += fold * famp * 0.55;
      let x = Math.sin(a) * r * 1.25;
      let z = -Math.cos(a) * r - 0.03;
      let y = 0.22 - s * L * (mounted ? 0.62 : 1);
      if (mounted) {
        // dobra-se sobre a garupa: depois da cintura vai para trás e escorre pelos lados
        const k = Math.max(0, (s - 0.45) / 0.55);
        z -= 0.3 * k;
        y += 0.04 * k;
        const edge = Math.abs(u - 0.5) * 2;
        x *= 1 + 0.22 * k;
        y -= 0.22 * k * edge * edge;
        // costas do cavaleiro: a capa não passa por dentro do corpo
        z -= 0.05 * Math.min(1, s * 3);
      }
      // barra levemente irregular
      if (j === nY) y += 0.012 * Math.sin(u * 23);
      pos.push(x, y, z);
      uv.push(u, s);
    }
  }
  for (let j = 0; j < nY; j++)
    for (let i = 0; i < nA; i++) {
      const p = j * (nA + 1) + i;
      idx.push(p, p + 1, p + nA + 1, p + 1, p + nA + 2, p + nA + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  // gola enrolada com broches dourados e corrente
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.026, 8, 22, Math.PI * 1.3), mat);
  collar.rotation.set(Math.PI / 2, 0, Math.PI * 1.15 - Math.PI / 2);
  collar.position.set(0, 0.215, -0.02);
  collar.scale.set(1.25, 1, 1);
  m.add(collar);
  for (const sd of [1, -1]) {
    const brooch = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.01, 12).rotateX(Math.PI / 2), M.gold);
    brooch.position.set(sd * 0.15, 0.2, 0.065);
    m.add(brooch);
  }
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.004, 4, 16, Math.PI * 0.7), M.gold);
  chain.rotation.set(0, 0, Math.PI * 1.15);
  chain.position.set(0, 0.32, 0.066);
  m.add(chain);
  return m;
}

/** elmo fechado (grande elmo) com viseira em fenda, cruz dourada e penacho carmesim; origem = centro da cabeça */
export function greatHelm(eq: EquipmentMaterials): THREE.Group {
  const M = mats();
  const g = new THREE.Group();
  const shell = new THREE.CylinderGeometry(0.128, 0.135, 0.27, 20, 4, true);
  const p = shell.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    // frente em quilha (aresta vertical) e queixo afunilado
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    const front = Math.max(0, z / 0.13);
    p.setZ(i, z * (1 + 0.12 * front * front) - (y < -0.05 ? (-0.05 - y) * 0.25 * front : 0));
    p.setX(i, x * (1 - 0.1 * front * front));
  }
  shell.computeVertexNormals();
  const mk = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  mk(shell, M.polished, 0, -0.01, 0);
  mk(new THREE.SphereGeometry(0.13, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1.03), M.polished, 0, 0.125, 0);
  // rebites ao longo da junta do topo
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    mk(new THREE.SphereGeometry(0.006, 5, 4), M.gold, Math.sin(a) * 0.131, 0.118, Math.cos(a) * 0.135);
  }
  // fendas da viseira e respiros
  for (const s of [1, -1]) mk(new THREE.BoxGeometry(0.07, 0.014, 0.03), eq.iron, s * 0.045, 0.035, 0.137);
  for (let i = 0; i < 4; i++) mk(new THREE.BoxGeometry(0.008, 0.008, 0.03), eq.iron, 0.03 + (i % 2) * 0.02, -0.04 - Math.floor(i / 2) * 0.025, 0.13);
  // cruz dourada e debrum
  mk(new THREE.BoxGeometry(0.014, 0.2, 0.012), M.gold, 0, -0.01, 0.146);
  mk(new THREE.BoxGeometry(0.16, 0.014, 0.012), M.gold, 0, 0.075, 0.14);
  mk(new THREE.TorusGeometry(0.133, 0.006, 4, 24).rotateX(Math.PI / 2), M.gold, 0, -0.143, 0);
  // penacho: plumas que se curvam para trás
  for (let i = 0; i < 5; i++) {
    const f = mk(new THREE.SphereGeometry(0.045, 8, 6).scale(0.55, 0.5, 2.2), M.plume, (i - 2) * 0.016, 0.21 + Math.sin((i / 4) * Math.PI) * 0.02, -0.06 - i * 0.004);
    f.rotation.x = -0.5 + i * 0.05;
  }
  return g;
}

/** lança de cavalaria (3,6 m) com guarda cônica e flâmula; eixo +Y, origem na mão da frente */
export function lance(eq: EquipmentMaterials): THREE.Group {
  const M = mats();
  const g = new THREE.Group();
  const mk = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  mk(new THREE.CylinderGeometry(0.016, 0.03, 3.4, 8).translate(0, 0.85, 0), eq.wood);
  mk(new THREE.ConeGeometry(0.07, 0.24, 12, 1, true).translate(0, -0.05, 0), M.polished);
  mk(new THREE.ConeGeometry(0.022, 0.24, 4).translate(0, 2.67, 0), M.polished);
  // flâmula presa abaixo da ponta, tremulando
  const fg = new THREE.PlaneGeometry(0.55, 0.22, 8, 1).translate(0.28, 0, 0);
  const p = fg.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setZ(i, Math.sin(x * 9) * 0.03 * x * 2);
    // cauda de andorinha
    if (x > 0.5 && Math.abs(p.getY(i)) < 0.01) p.setX(i, x - 0.12);
    p.setY(i, p.getY(i) * (1 - x * 0.5));
  }
  fg.computeVertexNormals();
  const f = mk(fg, M.pennon);
  f.position.set(0, 2.38, 0);
  return g;
}
let RM: THREE.MeshStandardMaterial | null = null;
const reinMat = () => (RM ??= patchMaterial(new THREE.MeshStandardMaterial({ color: 0x3e2412, roughness: 0.55, side: THREE.DoubleSide }), {}) as THREE.MeshStandardMaterial);

/**
 * Rédeas: duas correias de couro chatas (2 cm × 4 mm) que saem das argolas do freio, passam junto
 * ao pescoço e chegam às mãos com uma leve barriga (catenária). Seção em losango achatado para ter
 * volume visível de qualquer ângulo. Atualizadas a cada quadro no referencial do cavalo.
 */
export class Reins {
  static readonly N = 14;
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private nrm: THREE.BufferAttribute;
  constructor() {
    const N = Reins.N;
    const g = new THREE.BufferGeometry();
    // 2 rédeas × N pontos × 4 vértices da seção
    this.pos = new THREE.BufferAttribute(new Float32Array(2 * N * 4 * 3), 3);
    this.nrm = new THREE.BufferAttribute(new Float32Array(2 * N * 4 * 3), 3);
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nrm);
    const idx: number[] = [];
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < N - 1; i++)
        for (let k = 0; k < 4; k++) {
          const a = (r * N + i) * 4 + k, b = (r * N + i) * 4 + ((k + 1) % 4);
          idx.push(a, a + 4, b, b, a + 4, b + 4);
        }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, reinMat());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  update(bit: THREE.Vector3, lh: THREE.Vector3, rh: THREE.Vector3, neck: THREE.Vector3) {
    const N = Reins.N;
    const p = new THREE.Vector3(), t = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(), prev = new THREE.Vector3();
    for (let r = 0; r < 2; r++) {
      const sd = r === 0 ? 1 : -1;
      const a = new THREE.Vector3(bit.x + sd * 0.075, bit.y, bit.z);
      const hand = r === 0 ? lh : rh;
      const e = hand.clone().add(new THREE.Vector3(sd * 0.02, 0, 0));
      // ponto de apoio ao lado do pescoço: a rédea acompanha a curva do pescoço
      const m = new THREE.Vector3(neck.x + sd * 0.11, neck.y + 0.02, neck.z);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        // Bézier quadrática freio → pescoço → mão, com barriga suave
        const q0 = a.clone().lerp(m, u), q1 = m.clone().lerp(e, u);
        const c = q0.lerp(q1, u);
        c.y -= 0.05 * Math.sin(u * Math.PI);
        pts.push(c);
      }
      for (let i = 0; i < N; i++) {
        p.copy(pts[i]);
        t.copy(pts[Math.min(N - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
        // largura na horizontal, perpendicular à correia
        w.set(-t.z, 0, t.x).normalize();
        if (w.lengthSq() < 1e-6) w.set(1, 0, 0);
        up.crossVectors(t, w).normalize();
        const hw = 0.011, ht = 0.0025;
        const sec = [w.clone().multiplyScalar(hw), up.clone().multiplyScalar(ht), w.clone().multiplyScalar(-hw), up.clone().multiplyScalar(-ht)];
        const nr = [w, up, w.clone().negate(), up.clone().negate()];
        for (let k = 0; k < 4; k++) {
          const vi = (r * N + i) * 4 + k;
          prev.copy(p).add(sec[k]);
          this.pos.setXYZ(vi, prev.x, prev.y, prev.z);
          const nn = nr[k].clone().add(nr[(k + 1) % 4].clone().multiplyScalar(0.3)).normalize();
          this.nrm.setXYZ(vi, nn.x, nn.y, nn.z);
        }
      }
    }
    this.pos.needsUpdate = true;
    this.nrm.needsUpdate = true;
  }
}
