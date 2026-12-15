import * as THREE from 'three';
import { patchMaterial } from '../render/Materials';
import { BALANCE } from '../config/balance';
import { buildHorseGeometry, hairTexture, patchCoatShader, type Coat } from './HorseAnatomy';
import { loadEmbeddedGltf } from '../units/EmbeddedGltf';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Cavalo procedural com esqueleto, skinning e animação esquelética (etapa 5).
 * Malha lofted contínua (barril, peito, pescoço, cabeça, patas com articulações reais, crina e cauda),
 * proporções reais (≈ 1,55 m na cernelha, 2,4 m de comprimento). As patas usam IK no plano sagital
 * com os cascos plantados no chão durante o apoio (sem deslizar) e marchas que casam a cadência com
 * a velocidade: passo (4 tempos), trote (diagonal) e galope.
 */

// ------------------------------------------------------------------ esqueleto
// articulações nas posições anatômicas da malha implícita (HorseAnatomy): ombro, cotovelo, joelho;
// quadril, soldra, jarrete; base do pescoço, meio do pescoço, nuca
export const BONE_DEF: [string, string | null, [number, number, number]][] = [
  ['root', null, [0, 0, 0]],
  ['body', 'root', [0, 1.18, 0]],
  ['chest', 'body', [0, 0.25, 0.45]],
  ['neck1', 'chest', [0, -0.07, 0.19]],
  ['neck2', 'neck1', [0, 0.24, 0.22]],
  ['head', 'neck2', [0, 0.3, 0.22]],
  ['earL', 'head', [0.06, 0.1, 0.02]],
  ['earR', 'head', [-0.06, 0.1, 0.02]],
  ['flU', 'chest', [0.16, -0.31, 0.19]],
  ['flM', 'flU', [0, -0.22, -0.1]],
  ['flL', 'flM', [0, -0.44, 0.045]],
  ['frU', 'chest', [-0.16, -0.31, 0.19]],
  ['frM', 'frU', [0, -0.22, -0.1]],
  ['frL', 'frM', [0, -0.44, 0.045]],
  ['hips', 'body', [0, 0.22, -0.6]],
  ['tail1', 'hips', [0, -0.02, -0.34]],
  ['tail2', 'tail1', [0, -0.28, -0.12]],
  ['hlU', 'hips', [0.17, -0.25, -0.02]],
  ['hlM', 'hlU', [0, -0.23, 0.16]],
  ['hlL', 'hlM', [0, -0.39, -0.305]],
  ['hrU', 'hips', [-0.17, -0.25, -0.02]],
  ['hrM', 'hrU', [0, -0.23, 0.16]],
  ['hrL', 'hrM', [0, -0.39, -0.305]],
];
const BI = new Map(BONE_DEF.map((b, i) => [b[0], i]));
const HORSE_REST_GET = (n: string) => ABS.get(n)!.clone();
const ABS = new Map<string, THREE.Vector3>();
for (const [n, p, o] of BONE_DEF) ABS.set(n, (p ? ABS.get(p)!.clone() : new THREE.Vector3()).add(new THREE.Vector3(...o)));
/** ponto do casco (base) de cada pata no repouso */
const HOOF: Record<string, THREE.Vector3> = {
  fl: new THREE.Vector3(0.16, 0, 0.64), fr: new THREE.Vector3(-0.16, 0, 0.64),
  hl: new THREE.Vector3(0.16, 0, -0.665), hr: new THREE.Vector3(-0.16, 0, -0.665),
};

export type { Coat };
export const COATS: Coat[] = [
  { body: [0.4, 0.22, 0.12], dark: [0.07, 0.055, 0.045], socks: 0, blaze: true }, // baio
  { body: [0.55, 0.3, 0.14], dark: [0.45, 0.24, 0.11], socks: 0.6, blaze: false }, // alazão
  { body: [0.1, 0.085, 0.08], dark: [0.04, 0.035, 0.03], socks: 0, blaze: false }, // preto
  { body: [0.6, 0.59, 0.56], dark: [0.28, 0.27, 0.26], socks: 0, blaze: false, dapple: true }, // tordilho rodado
  { body: [0.62, 0.5, 0.32], dark: [0.1, 0.08, 0.06], socks: 0.3, blaze: true }, // baio claro (lobuno)
  { body: [0.3, 0.17, 0.1], dark: [0.06, 0.045, 0.04], socks: 0.5, blaze: true }, // castanho escuro
];

// ------------------------------------------------------------------ arreios
export interface TackOpts {
  blanket: THREE.Color;
  barding?: THREE.Color; // cavalaria pesada: caparazão
  pack?: boolean; // cangalhas
  /** cavalo de guerra pesado (mais largo, com pelos longos nas canelas) */
  heavy?: boolean;
}

/**
 * Pano que cobre o dorso e cai pelos flancos (manta, sela, caparazão): arco elíptico sobre o dorso
 * (±90°) e depois queda vertical de `drop` metros em cada lado, com leve abertura. UV: u ao longo do
 * pano (0 = barra esquerda, 1 = barra direita), v ao longo do comprimento.
 */
function drape(rx: number, ry: number, zLen: number, drop: number, flare = 0.04, nZ = 8, curveZ = 0) {
  const nA = 12, nD = drop > 0 ? 5 : 0;
  const cols: [number, number, number][] = []; // (x, y, comprimento acumulado) da seção
  for (let i = -nD; i <= 0; i++) cols.push([-(rx + flare * (-i / Math.max(1, nD))), -ry * 0.02 + (drop * i) / Math.max(1, nD), 0]);
  for (let i = 1; i < nA; i++) {
    const a = -Math.PI / 2 + (i / nA) * Math.PI;
    cols.push([Math.sin(a) * rx, Math.cos(a) * ry, 0]);
  }
  for (let i = 0; i <= nD; i++) cols.push([rx + flare * (i / Math.max(1, nD)), -ry * 0.02 - (drop * i) / Math.max(1, nD), 0]);
  let acc = 0;
  for (let i = 1; i < cols.length; i++) {
    acc += Math.hypot(cols[i][0] - cols[i - 1][0], cols[i][1] - cols[i - 1][1]);
    cols[i][2] = acc;
  }
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let iz = 0; iz <= nZ; iz++) {
    const v = iz / nZ;
    const z = -zLen / 2 + v * zLen;
    const taper = 1 - 0.1 * Math.pow(2 * v - 1, 2);
    for (const [x, y, l] of cols) {
      pos.push(x * (y > 0 ? taper : 1), y * (y > 0 ? taper : 1) + (y < 0 ? 0 : 0), z + (y < 0 ? curveZ * Math.pow(-y / Math.max(0.01, drop), 2) * Math.sign(z) : 0));
      uv.push(l / acc, v);
    }
  }
  const C = cols.length;
  for (let iz = 0; iz < nZ; iz++)
    for (let i = 0; i < C - 1; i++) {
      const p = iz * C + i;
      idx.push(p, p + C, p + 1, p + 1, p + C, p + C + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** canvas → textura (cores em sRGB) */
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
const css = (c: THREE.Color) => `#${c.getHexString(THREE.SRGBColorSpace)}`;

/** flor-de-lis estilizada (desenho próprio) */
function fleur(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.beginPath();
  c.moveTo(0, -10);
  c.bezierCurveTo(5, -5, 4, 2, 0, 6);
  c.bezierCurveTo(-4, 2, -5, -5, 0, -10);
  c.moveTo(1, 2);
  c.bezierCurveTo(8, -4, 12, 2, 8, 6);
  c.bezierCurveTo(6, 3, 4, 4, 2, 6);
  c.moveTo(-1, 2);
  c.bezierCurveTo(-8, -4, -12, 2, -8, 6);
  c.bezierCurveTo(-6, 3, -4, 4, -2, 6);
  c.rect(-7, 5, 14, 2.5);
  c.moveTo(-2, 7.5);
  c.lineTo(0, 13);
  c.lineTo(2, 7.5);
  c.fill();
  c.restore();
}
/** leão rampante estilizado (silhueta simples, desenho próprio) */
function lion(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.beginPath();
  c.moveTo(-4, 12);
  c.lineTo(-2, 4);
  c.lineTo(-6, -2);
  c.lineTo(-3, -8);
  c.lineTo(0, -12);
  c.lineTo(4, -11);
  c.lineTo(3, -8);
  c.lineTo(7, -6);
  c.lineTo(3, -4);
  c.lineTo(5, 0);
  c.lineTo(9, -2);
  c.lineTo(6, 3);
  c.lineTo(3, 3);
  c.lineTo(5, 8);
  c.lineTo(9, 12);
  c.lineTo(2, 10);
  c.lineTo(0, 12);
  c.closePath();
  c.moveTo(-6, 2);
  c.quadraticCurveTo(-13, 0, -11, -9);
  c.lineTo(-9, -8);
  c.quadraticCurveTo(-10, -1, -5, 0);
  c.fill();
  c.restore();
}

const texCache = new Map<string, THREE.Texture>();
/** manta da sela: campo na cor do reino, faixas e barra com motivo geométrico (losangos e dentes) */
function blanketTex(col: THREE.Color) {
  const key = 'b' + col.getHexString();
  let t = texCache.get(key);
  if (t) return t;
  t = canvasTex(256, 128, (c) => {
    c.fillStyle = css(col);
    c.fillRect(0, 0, 256, 128);
    // barras laterais (u perto de 0 e 1 = bordas que caem pelos flancos)
    for (const side of [0, 1]) {
      const x0 = side ? 256 - 44 : 0;
      c.fillStyle = '#7a1c1a';
      c.fillRect(x0, 0, 44, 128);
      c.fillStyle = '#d8b458';
      c.fillRect(side ? x0 : x0 + 38, 0, 6, 128);
      c.fillRect(side ? x0 + 30 : x0 + 8, 0, 4, 128);
      // losangos
      for (let y = 6; y < 128; y += 16) {
        c.beginPath();
        const cx = x0 + 22;
        c.moveTo(cx, y);
        c.lineTo(cx + 8, y + 8);
        c.lineTo(cx, y + 16);
        c.lineTo(cx - 8, y + 8);
        c.closePath();
        c.fillStyle = (y / 16) % 2 < 1 ? '#e6cf8a' : '#1f3a6a';
        c.fill();
      }
      // franja
      c.fillStyle = '#e6cf8a';
      for (let y = 0; y < 128; y += 4) c.fillRect(side ? 252 : 0, y, 4, 2);
    }
    // faixa central fina
    c.fillStyle = 'rgba(230,207,138,0.85)';
    c.fillRect(124, 0, 8, 128);
  });
  texCache.set(key, t);
  return t;
}
/** caparazão: campo carmesim com flores-de-lis e leões dourados alternados, barra dourada */
function bardingTex(col: THREE.Color) {
  const key = 'c' + col.getHexString();
  let t = texCache.get(key);
  if (t) return t;
  t = canvasTex(512, 256, (c) => {
    c.fillStyle = '#8e1f1c';
    c.fillRect(0, 0, 512, 256);
    // sombra de dobras
    for (let x = 0; x < 512; x += 32) {
      const g = c.createLinearGradient(x, 0, x + 32, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.12)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.05)');
      g.addColorStop(1, 'rgba(0,0,0,0.12)');
      c.fillStyle = g;
      c.fillRect(x, 0, 32, 256);
    }
    c.fillStyle = '#d9b24e';
    let i = 0;
    for (let y = 28; y < 256; y += 56)
      for (let x = 24 + ((y / 56) % 2) * 28; x < 512; x += 56, i++) {
        if (x < 60 || x > 452) continue;
        // o "alto" do motivo aponta para o dorso (u = 0,5) em cada flanco
        c.save();
        c.translate(x, y);
        c.rotate(x < 256 ? Math.PI / 2 : -Math.PI / 2);
        if (i % 2) fleur(c, 0, 0, 1.6);
        else lion(c, 0, 0, 1.5);
        c.restore();
      }
    // barra dourada com faixa na cor do reino
    for (const side of [0, 1]) {
      const x0 = side ? 512 - 46 : 0;
      c.fillStyle = '#d9b24e';
      c.fillRect(x0, 0, 46, 256);
      c.fillStyle = css(col);
      c.fillRect(x0 + 12, 0, 22, 256);
      c.fillStyle = '#d9b24e';
      for (let y = 4; y < 256; y += 18) {
        c.beginPath();
        c.arc(x0 + 23, y + 5, 5, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
  texCache.set(key, t);
  return t;
}

/** assento da sela: lâmina sobre o dorso com subida suave à frente (arção) e atrás (patilha) */
function saddleGeo(rx: number, ry: number) {
  const nA = 14, nZ = 12, zLen = 0.56;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const ssf = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let iz = 0; iz <= nZ; iz++) {
    const z = -zLen / 2 + (iz / nZ) * zLen;
    const lift = 0.11 * ssf(0.12, 0.27, z) + 0.15 * ssf(-0.12, -0.27, z);
    for (let ia = 0; ia <= nA; ia++) {
      const a = -1.25 + (ia / nA) * 2.5;
      const c = Math.cos(a);
      pos.push(Math.sin(a) * rx * (1 + 0.02), c * ry * 1.02 + lift * Math.max(0, c) ** 1.5, z);
      uv.push(ia / nA, iz / nZ);
    }
  }
  for (let iz = 0; iz < nZ; iz++)
    for (let ia = 0; ia < nA; ia++) {
      const p = iz * (nA + 1) + ia;
      idx.push(p, p + nA + 1, p + 1, p + 1, p + nA + 1, p + nA + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** borla (pingente de fios) */
function tassel(color: THREE.Color, mats: HorseMats) {
  const g = new THREE.ConeGeometry(0.022, 0.09, 6).translate(0, -0.045, 0);
  const m = mats.cloth.clone();
  m.color.copy(color);
  return new THREE.Mesh(g, m);
}

/**
 * Arreios presos aos ossos: manta decorada com borlas, sela de arção alto, cilha, loros e estribos,
 * peitoral, rabicho; cabeçada com testeira e focinheira, freio. Cavalaria pesada: caparazão
 * heráldico até os joelhos, testeira de aço (chanfron) com crista e crineira de lâminas.
 */
function tack(bones: Map<string, THREE.Bone>, o: TackOpts, mats: HorseMats) {
  const chest = bones.get('chest')!, head = bones.get('head')!, hips = bones.get('hips')!, neck1 = bones.get('neck1')!, neck2 = bones.get('neck2')!;
  // centro do barril no referencial do osso do peito (peito em y 1,43 / z 0,45 abs)
  const BX = (y: number, z: number) => new THREE.Vector3(0, y - 1.43, z - 0.45);
  const W = o.heavy ? 1.14 : 1;
  const gold = new THREE.Color('#d9b24e');
  const add = (parent: THREE.Object3D, m: THREE.Mesh, shadow = true) => {
    m.castShadow = shadow;
    parent.add(m);
    return m;
  };
  if (o.barding) {
    const bm = mats.cloth.clone();
    bm.map = bardingTex(o.barding);
    bm.color.set(0xffffff);
    bm.side = THREE.DoubleSide;
    // caparazão: cobre do peito à garupa e cai até perto dos joelhos
    const cap = add(chest, new THREE.Mesh(drape(0.35 * W, 0.4, 1.62, 0.62, 0.08, 10, 0.06), bm));
    cap.position.copy(BX(1.24, -0.12));
    const crup = add(hips, new THREE.Mesh(drape(0.33 * W, 0.33, 0.5, 0.66, 0.08, 6), bm));
    crup.position.set(0, -0.12, -0.18);
    crup.rotation.x = 0.25;
    // peitoral do caparazão: cortina que envolve a frente do peito
    const fg = new THREE.CylinderGeometry(0.34 * W, 0.38 * W, 0.62, 18, 1, true, -1.25, 2.5);
    const fu = fg.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < fu.count; i++) fu.setXY(i, 0.12 + fu.getX(i) * 0.76, 1 - fu.getY(i) * 0.25);
    const front = add(chest, new THREE.Mesh(fg, bm));
    front.position.copy(BX(1.02, 0.48));
    // crineira: lâminas de aço sobre a crista do pescoço (arco dorsal ao redor do eixo do pescoço)
    const nA = new THREE.Vector3(0, 1.3, 0.6), nB = new THREE.Vector3(0, 1.86, 1.04);
    const axis = nB.clone().sub(nA).normalize();
    const qx = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    for (let i = 0; i < 8; i++) {
      const t = 0.1 + (i / 7) * 0.82;
      const r = (0.3 + (0.12 - 0.3) * t) * 1.12 + 0.03;
      const g = new THREE.CylinderGeometry(r, r * 1.05, 0.14, 14, 1, true, Math.PI - 1.15, 2.3).scale(0.66, 1, 1);
      const plate = add(t < 0.5 ? neck1 : neck2, new THREE.Mesh(g, mats.steel));
      const abs = nA.clone().lerp(nB, t);
      plate.position.copy(abs.sub(HORSE_REST_GET(t < 0.5 ? 'neck1' : 'neck2')));
      plate.quaternion.copy(qx);
    }
    // chanfron: placa de aço sobre o chanfro (da testa às narinas) com debrum dourado e plumas
    const ch = new THREE.CylinderGeometry(0.1, 0.085, 0.42, 14, 1, true, -1.15, 2.3);
    const chan = add(head, new THREE.Mesh(ch, mats.steel));
    chan.position.set(0, -0.15, 0.21);
    chan.rotation.x = -0.715;
    const rim = add(head, new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 4, 14, 2.3), mats.gold), false);
    rim.position.set(0, -0.15 + 0.21 * 0.754, 0.21 - 0.21 * 0.656);
    rim.rotation.set(-0.715 - Math.PI / 2, 0, Math.PI / 2 - 1.15);
    const plume = add(head, new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6).scale(0.55, 1.7, 0.9), mats.plume));
    plume.position.set(0, 0.12, 0.02);
    plume.rotation.x = -0.35;
  } else {
    // manta decorada sob a sela
    const bm = mats.cloth.clone();
    bm.map = blanketTex(o.blanket);
    bm.color.set(0xffffff);
    bm.side = THREE.DoubleSide;
    const blanket = add(chest, new THREE.Mesh(drape(0.325, 0.385, o.pack ? 0.9 : 0.78, o.pack ? 0.3 : 0.34, 0.04, 6), bm));
    blanket.position.copy(BX(1.235, 0.02));
    if (!o.pack)
      for (const s of [1, -1])
        for (const z of [-0.36, -0.12, 0.12, 0.36]) {
          const ts = add(chest, tassel(gold, mats), false);
          ts.position.copy(BX(1.235 - 0.385 * 0.02 - 0.34, 0.02 + z)).add(new THREE.Vector3(s * 0.37, 0, 0));
        }
  }
  if (!o.pack) {
    // sela: assento moldado com arção (frente) e patilha (trás) que sobem do próprio couro,
    // rebordos enrolados, abas laterais
    const seat = add(chest, new THREE.Mesh(saddleGeo(0.305 * W, 0.4), mats.leather));
    seat.position.copy(BX(1.235, 0.04));
    for (const [z, lift, rx] of [[0.27, 0.11, 0.25], [-0.27, 0.15, -0.3]] as [number, number, number][]) {
      const roll = add(chest, new THREE.Mesh(new THREE.TorusGeometry(0.15 * W, 0.028, 6, 14, Math.PI), mats.leather));
      roll.position.copy(BX(1.235 + 0.4 * 0.86 + lift - 0.035, 0.04 + z));
      roll.scale.set(1, 0.55, 1);
      roll.rotation.x = rx;
    }
    for (const s of [1, -1]) {
      const strap = add(chest, new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.44, 0.03), mats.leather), false);
      strap.position.copy(BX(1.24, 0.1)).add(new THREE.Vector3(s * 0.345 * W, 0, 0));
      strap.rotation.z = s * 0.05;
      const stir = add(chest, new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.009, 4, 12), mats.iron), false);
      stir.position.copy(BX(1.0, 0.1)).add(new THREE.Vector3(s * 0.36 * W, 0, 0));
      stir.rotation.y = Math.PI / 2;
      const tread = add(chest, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.035), mats.iron), false);
      tread.position.copy(BX(0.95, 0.1)).add(new THREE.Vector3(s * 0.36 * W, 0, 0));
      tread.rotation.y = Math.PI / 2;
    }
  }
  // cilha
  const girth = add(chest, new THREE.Mesh(new THREE.TorusGeometry(0.36 * W, 0.018, 4, 24), mats.leather), false);
  girth.position.copy(BX(1.2, 0.26));
  girth.scale.set(1, 1.08, 1);
  girth.rotation.y = Math.PI / 2;
  girth.rotation.set(0, Math.PI / 2, 0);
  girth.rotation.set(0, 0, 0);
  girth.rotateY(Math.PI / 2);
  girth.rotation.set(0, Math.PI / 2, 0);
  // peitoral: correia em arco à frente do peito, com medalhão
  const breast = add(chest, new THREE.Mesh(new THREE.TorusGeometry(0.3 * W, 0.014, 4, 20, Math.PI), mats.leather), false);
  breast.position.copy(BX(1.3, 0.48));
  breast.rotation.set(0.35, 0, Math.PI);
  const medal = add(chest, new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.01, 12).rotateX(Math.PI / 2), mats.gold), false);
  medal.position.copy(BX(1.05, 0.8));
  // rabicho
  const crupper = add(hips, new THREE.Mesh(new THREE.TorusGeometry(0.26 * W, 0.012, 4, 18, Math.PI), mats.leather), false);
  crupper.position.set(0, -0.1, -0.12);
  crupper.rotation.set(0, Math.PI / 2, 0);
  // cabeçada: testeira, focinheira, faceiras e freio
  const strapR = (r: number, y: number, z: number, rx: number, sx = 1) => {
    const m = add(head, new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 4, 18), mats.leather), false);
    m.position.set(0, y, z);
    m.rotation.x = rx;
    m.scale.set(sx, 1, 1);
    return m;
  };
  strapR(0.1, 0.03, 0.09, Math.PI / 2 - 0.5, 1.05); // testeira
  strapR(0.09, -0.16, 0.25, Math.PI / 2 - 0.62, 0.95); // focinheira
  strapR(0.1, -0.02, 0.0, 0.5, 1.0); // nuca/garganta
  for (const s of [1, -1]) {
    const cheek = add(head, new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.3, 0.014), mats.leather), false);
    cheek.position.set(s * 0.085, -0.12, 0.14);
    cheek.rotation.x = -0.62;
    const ring = add(head, new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 4, 10), mats.iron), false);
    ring.position.set(s * 0.065, -0.28, 0.27);
    ring.rotation.y = Math.PI / 2;
  }
  if (o.pack) {
    for (const s of [1, -1]) {
      const pan = add(chest, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.42, 12), mats.wicker));
      pan.position.copy(BX(1.15, -0.05)).add(new THREE.Vector3(s * 0.5, 0, 0));
      const bundle = add(chest, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8).rotateX(Math.PI / 2), mats.wicker));
      bundle.position.copy(BX(1.72, -0.05));
    }
  }
  void neck2;
}

export interface HorseMats {
  coat: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  plume: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  cloth: THREE.MeshStandardMaterial;
  wicker: THREE.MeshStandardMaterial;
}
let MATS: HorseMats | null = null;
export function horseMats(): HorseMats {
  if (MATS) return MATS;
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  patchMaterial(coat, {}, patchCoatShader, 'coat-v1');
  const hair = new THREE.MeshStandardMaterial({ vertexColors: true, map: hairTexture(), alphaTest: 0.38, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.6 });
  patchMaterial(hair, { alphaMipFix: true });
  MATS = {
    coat,
    hair,
    steel: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.32, metalness: 0.9 }), {}) as THREE.MeshStandardMaterial,
    gold: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xd9b24e, roughness: 0.35, metalness: 0.9 }), {}) as THREE.MeshStandardMaterial,
    plume: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xa01c18, roughness: 0.9 }), {}) as THREE.MeshStandardMaterial,
    leather: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x4a2e1a, roughness: 0.62, side: THREE.DoubleSide }), {}) as THREE.MeshStandardMaterial,
    iron: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x8a8e92, roughness: 0.4, metalness: 0.8 }), {}) as THREE.MeshStandardMaterial,
    cloth: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), {}) as THREE.MeshStandardMaterial,
    wicker: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x9a7a4a, roughness: 1 }), {}) as THREE.MeshStandardMaterial,
  };
  return MATS;
}
const geoCache = new Map<string, THREE.BufferGeometry>();
const boneIndex = (n: string) => BI.get(n) ?? 0;

const smooth = (x: number) => x * x * (3 - 2 * x);

// ------------------------------------------------------------------ marchas
type Gait = { duty: number; stride: number; offs: [number, number, number, number]; lift: number; bob: number; pitch: number; nod: number };
// ordem das patas: fl, fr, hl, hr — fase de pouso de cada uma no ciclo
const WALK: Gait = { duty: 0.62, stride: 1.65, offs: [0.25, 0.75, 0.0, 0.5], lift: 0.14, bob: 0.018, pitch: 1.2, nod: 5 };
const TROT: Gait = { duty: 0.44, stride: 2.7, offs: [0.0, 0.5, 0.5, 0.0], lift: 0.22, bob: 0.05, pitch: 1.0, nod: 1.5 };
const GALLOP: Gait = { duty: 0.34, stride: 5.4, offs: [0.6, 0.5, 0.1, 0.0], lift: 0.3, bob: 0.07, pitch: 5.5, nod: 9 };
const lerpG = (a: Gait, b: Gait, k: number): Gait => ({
  duty: a.duty + (b.duty - a.duty) * k,
  stride: a.stride + (b.stride - a.stride) * k,
  offs: a.offs.map((o, i) => {
    let d = b.offs[i] - o;
    d -= Math.round(d);
    return o + d * k;
  }) as Gait['offs'],
  lift: a.lift + (b.lift - a.lift) * k,
  bob: a.bob + (b.bob - a.bob) * k,
  pitch: a.pitch + (b.pitch - a.pitch) * k,
  nod: a.nod + (b.nod - a.nod) * k,
});

// ------------------------------------------------------------------ cavalos importados
/**
 * Cavalos de malhas externas (scripts/characters/importHorse.ts): mesma hierarquia de ossos do cavalo
 * procedural, ligados na postura do modelo (matrizes inversas de ligação do arquivo), com a postura
 * neutra do pescoço/cabeça/cauda do modelo (`restQ`) e comprimentos próprios de pescoço/cabeça.
 */
export type HorseModelId = 'horse_lc' | 'horse_hc' | 'horse_ha' | 'horse_ha_bare' | 'horse_draft';
/**
 * Ponto da sela (articulação do quadril do cavaleiro) no referencial do osso do peito, medido na malha
 * montada original: assento do cavaleiro sobre a sela modelada + altura do quadril acima do assento
 * (saída de importMesh no modo montado).
 */
const MODEL_SADDLE: Record<HorseModelId, [number, number, number]> = {
  horse_lc: [0, 1.685 - 1.43, -0.167 - 0.45],
  horse_hc: [0, 1.571 + 0.085 - 1.43, -0.067 - 0.129 - 0.45],
  horse_ha: [0, 1.674 + 0.086 - 1.43, -0.229 - 0.073 - 0.45],
  horse_ha_bare: [0, 1.674 + 0.086 - 1.43, -0.229 - 0.073 - 0.45],
  horse_draft: [0, 1.674 + 0.086 - 1.43, -0.229 - 0.073 - 0.45],
};
interface HorseModelData {
  lods: THREE.BufferGeometry[];
  ibm: THREE.Matrix4[];
  offsets: Map<string, THREE.Vector3>;
  restQ: Map<string, THREE.Quaternion>;
  mats: THREE.Material[];
}
const MODELS = new Map<HorseModelId, HorseModelData>();
/** referencial do arquivo de origem de cada modelo (novo = (antigo − off) × scale): peças do mesmo conjunto */
const srcFrames = new Map<HorseModelId, { scale: number; off: THREE.Vector3 }>();
export function horseSourceFrame(id: HorseModelId) {
  return srcFrames.get(id) ?? null;
}
/** atributos em arrays simples e do mesmo tipo (a quantização usa inteiros normalizados e buffers intercalados) */
function toPlain(src: THREE.BufferGeometry) {
  const c = new THREE.BufferGeometry();
  c.setIndex(src.index!.clone());
  for (const k of Object.keys(src.attributes)) {
    const a = src.attributes[k] as THREE.BufferAttribute;
    const f = k === 'skinIndex' ? new Uint16Array(a.count * a.itemSize) : new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j);
    c.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
  }
  const n = c.attributes.position.count;
  if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!c.attributes.color) c.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4));
  return c;
}
let bareFrom = '';
let bareParts: THREE.BufferGeometry[][] | null = null;
/** remove os triângulos do tronco cujo centro ou ao menos dois vértices caem na máscara do arreio */
function stripMasked(src: THREE.BufferGeometry, inMask: (u: number, v: number) => boolean) {
  const g = src.clone();
  const idx = g.index!, uv = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const dom = (v: number) => {
    let best = 0, w = -1;
    for (let j = 0; j < 4; j++) if (sw.getComponent(v, j) > w) (w = sw.getComponent(v, j)), (best = si.getComponent(v, j));
    return best;
  };
  const keep: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    if (TRUNK.has(dom(a)) && TRUNK.has(dom(b)) && TRUNK.has(dom(c))) {
      const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3;
      let n = 0;
      for (const k of [a, b, c]) if (inMask(uv.getX(k), uv.getY(k))) n++;
      if (inMask(u, v) || n >= 2) continue;
    }
    keep.push(a, b, c);
  }
  g.setIndex(keep);
  return g;
}
/** ossos do tronco e da parte alta das patas (onde ficam sela, manta e cilha) */
const TRUNK = new Set(['body', 'chest', 'hips', 'flU', 'frU', 'hlU', 'hrU'].map((n) => BI.get(n)!));
/** pixel de pelagem alazã? (limiares medidos na textura: matiz 15–34°, saturação ≥ 0,45, valor ≥ 0,38 —
 *  couro escuro da sela, manta vermelho-escura, dourados e metal ficam de fora) */
function coatPx(r: number, g: number, b: number) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  // valor 0,36–0,62 (dourado e bege da manta são mais claros; couro e vermelho, mais escuros/vermelhos)
  if (mx !== r || mx < 92 || mx > 158 || (mx - mn) / mx < 0.55) return false;
  const hue = ((g - b) / Math.max(1, mx - mn)) * 60;
  return hue > 15 && hue < 32;
}
/**
 * Texturas "em pelo" (cavalo de carga/tiro): na área da textura usada pelo tronco e pela parte alta
 * das patas (onde ficam sela, manta e cilha), o que não é pelagem é repintado com a pelagem vizinha
 * (média por blocos, preenchida para fora a partir do pelo) e o relevo dali fica liso.
 */
function bareTextures(geos: THREE.BufferGeometry[], alb: THREE.Texture, nrm: THREE.Texture, orm: THREE.Texture) {
  const N = 1024;
  const read = (t: THREE.Texture) => {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(t.image as CanvasImageSource, 0, 0, N, N);
    return { c, x, d: x.getImageData(0, 0, N, N) };
  };
  // máscara: triângulos do tronco desenhados no espaço UV
  const mc = document.createElement('canvas');
  mc.width = mc.height = N;
  const mx = mc.getContext('2d', { willReadFrequently: true })!;
  mx.fillStyle = '#fff';
  mx.strokeStyle = '#fff';
  mx.lineWidth = 2;
  for (const g of geos) {
    const idx = g.index!, uv = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const dom = (v: number) => {
      let best = 0, w = -1;
      for (let j = 0; j < 4; j++) if (sw.getComponent(v, j) > w) (w = sw.getComponent(v, j)), (best = si.getComponent(v, j));
      return best;
    };
    mx.beginPath();
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
      if (!TRUNK.has(dom(a)) || !TRUNK.has(dom(b)) || !TRUNK.has(dom(c))) continue;
      mx.moveTo(uv.getX(a) * N, uv.getY(a) * N);
      mx.lineTo(uv.getX(b) * N, uv.getY(b) * N);
      mx.lineTo(uv.getX(c) * N, uv.getY(c) * N);
      mx.closePath();
    }
    mx.fill();
    mx.stroke();
  }
  const mask = mx.getImageData(0, 0, N, N).data;
  const A = read(alb), Nm = read(nrm), O = read(orm);
  const ad = A.d.data, nd = Nm.d.data, od = O.d.data;
  // cor da pelagem: mediana dos pixels de pelo do próprio tronco
  const tack = new Uint8Array(N * N);
  const rs: number[] = [], gs: number[] = [], bs: number[] = [], ro: number[] = [];
  for (let p = 0; p < N * N; p++) {
    const i = p * 4;
    if (mask[i] < 128) continue;
    if (coatPx(ad[i], ad[i + 1], ad[i + 2])) {
      if ((p & 7) === 0) rs.push(ad[i]), gs.push(ad[i + 1]), bs.push(ad[i + 2]), ro.push(od[i + 1]);
    } else tack[p] = 1;
  }
  const med = (a: number[]) => (a.sort((x, y) => x - y), a[a.length >> 1] ?? 0);
  const coat = [med(rs), med(gs), med(bs)], rough = med(ro);
  // fechamento: onde a vizinhança (9×9) é em boa parte arreio, o pixel também é (bordados e frisos somem)
  const sat = new Uint32Array((N + 1) * (N + 1));
  for (let y = 0; y < N; y++) {
    let row = 0;
    for (let x = 0; x < N; x++) {
      row += tack[y * N + x];
      sat[(y + 1) * (N + 1) + x + 1] = sat[y * (N + 1) + x + 1] + row;
    }
  }
  const box = (x0: number, y0: number, x1: number, y1: number) => sat[y1 * (N + 1) + x1] - sat[y0 * (N + 1) + x1] - sat[y1 * (N + 1) + x0] + sat[y0 * (N + 1) + x0];
  const r4 = 4;
  const final = new Uint8Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const p = y * N + x, i = p * 4;
      if (mask[i] < 128) continue;
      const x0 = Math.max(0, x - r4), y0 = Math.max(0, y - r4), x1 = Math.min(N, x + r4 + 1), y1 = Math.min(N, y + r4 + 1);
      const f = box(x0, y0, x1, y1) / ((x1 - x0) * (y1 - y0));
      if (!tack[p] && f < 0.35) continue;
      final[p] = 1;
      // repinta com a pelagem e um grão leve do pelo
      const grain = 1 + 0.07 * Math.sin(x * 0.9 + y * 0.31) * Math.sin(y * 0.7 - x * 0.2);
      for (let c = 0; c < 3; c++) ad[i + c] = coat[c] * grain;
      od[i + 1] = rough;
      od[i + 2] = 0; // sem metal
      nd[i] = 128;
      nd[i + 1] = 128;
      nd[i + 2] = 255;
    }
  const out = (o: { c: HTMLCanvasElement; x: CanvasRenderingContext2D; d: ImageData }, src: THREE.Texture) => {
    o.x.putImageData(o.d, 0, 0);
    const t = new THREE.CanvasTexture(o.c);
    t.flipY = false;
    t.anisotropy = src.anisotropy;
    t.colorSpace = src.colorSpace;
    return t;
  };
  return { mask: final, N, alb: out(A, alb), nrm: out(Nm, nrm), orm: out(O, orm), coat: new THREE.Color(coat[0] / 255, coat[1] / 255, coat[2] / 255).convertSRGBToLinear() };
}
export async function loadHorseModels(ids: HorseModelId[], anisotropy: number) {
  const gl = new GLTFLoader();
  const tl = new THREE.TextureLoader();
  const base = import.meta.env.BASE_URL;
  await Promise.all(
    ids.map(async (id) => {
      const [gltf, alb, orm, nrm] = await Promise.all([
        loadEmbeddedGltf(gl, `${base}horses/${id}.gltf.json`),
        tl.loadAsync(`${base}horses/${id}_albedo.webp`),
        tl.loadAsync(`${base}horses/${id}_orm.webp`),
        tl.loadAsync(`${base}horses/${id}_normal.webp`),
      ]);
      for (const t of [alb, orm, nrm]) {
        t.flipY = false;
        t.anisotropy = anisotropy;
      }
      alb.colorSpace = THREE.SRGBColorSpace;
      // cavalo de tração: pelagem por cor de vértice × micropelagem repetida (UV fora de 0..1)
      let vcol = false;
      gltf.scene.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.attributes.color && (vcol = true));
      if (vcol) for (const t of [alb, orm, nrm]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      const skin = patchMaterial(
        new THREE.MeshStandardMaterial({ vertexColors: vcol, map: alb, normalMap: nrm, normalScale: new THREE.Vector2(1, -1), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, side: THREE.DoubleSide }),
        {},
      ) as THREE.MeshStandardMaterial;
      // base interna (vãos sob o cavaleiro): cor por vértice
      const under = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), {}) as THREE.MeshStandardMaterial;
      const offsets = new Map<string, THREE.Vector3>();
      let restQ = new Map<string, THREE.Quaternion>();
      const parts: THREE.BufferGeometry[][] = [];
      let baseGeo: THREE.BufferGeometry | null = null;
      let ibm: THREE.Matrix4[] = [];
      gltf.scene.traverse((o) => {
        if ((o as THREE.Bone).isBone) offsets.set(o.name, o.position.clone());
        if (o.userData?.srcScale) srcFrames.set(id, { scale: o.userData.srcScale as number, off: new THREE.Vector3().fromArray(o.userData.srcOff as number[]) });
        if (o.userData?.restQ) restQ = new Map(Object.entries(o.userData.restQ as Record<string, number[]>).map(([k, q]) => [k, new THREE.Quaternion().fromArray(q)]));
      });
      // a quantização das posições é desfeita pelas matrizes inversas de ligação de cada malha:
      // leva cada malha ao espaço da primeira (D = IBMref⁻¹ · IBMmalha, igual para todos os ossos)
      const meshes: THREE.SkinnedMesh[] = [];
      gltf.scene.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && meshes.push(o as THREE.SkinnedMesh));
      const order = (m: THREE.SkinnedMesh) => BONE_DEF.map(([n]) => m.skeleton.boneInverses[m.skeleton.bones.findIndex((b) => b.name === n)]);
      const ref = meshes.find((m) => /LOD0/.test(m.name || m.parent?.name || '')) ?? meshes[0];
      ibm = order(ref).map((m) => m.clone());
      for (const m of meshes) {
        const nm = m.name || m.parent?.name || '';
        const g = toPlain(m.geometry);
        g.applyMatrix4(ibm[0].clone().invert().multiply(order(m)[0]));
        if (/BASE/.test(nm)) baseGeo = g;
        else (parts[+(/LOD(\d)/.exec(nm)?.[1] ?? 0)] ??= []).push(g);
      }
      // cavalo em pelo (cavalo de carga e de tiro): o mesmo modelo, com sela/manta repintadas de pelagem
      if (id === 'horse_ha' && baseGeo) {
        const t = bareTextures(parts[0], alb, nrm, orm);
        // triângulos do arreio saem (a base interna, na cor do pelo, fica no lugar); o resto é repintado
        const inMask = (u: number, v: number) => t.mask[Math.min(t.N - 1, Math.max(0, Math.floor(v * t.N))) * t.N + Math.min(t.N - 1, Math.max(0, Math.floor(u * t.N)))] === 1;
        bareParts = parts.map((list) => [...list.map((g) => stripMasked(g, inMask)), baseGeo!]);
        const bareSkin = patchMaterial(
          new THREE.MeshStandardMaterial({ map: t.alb, normalMap: t.nrm, normalScale: new THREE.Vector2(1, -1), roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, side: THREE.DoubleSide }),
          {},
        ) as THREE.MeshStandardMaterial;
        // base interna (sob o antigo assento) na cor do pelo
        const bareUnder = patchMaterial(new THREE.MeshStandardMaterial({ color: t.coat, roughness: 0.85 }), {}) as THREE.MeshStandardMaterial;
        MODELS.set('horse_ha_bare', { lods: [], ibm, offsets, restQ, mats: [bareSkin, bareUnder] });
        bareFrom = 'horse_ha';
      }
      // a base interna entra nos dois LODs próximos
      if (baseGeo) for (let l = 0; l < Math.min(2, parts.length); l++) parts[l].push(baseGeo);
      // cada LOD: superfície texturizada (grupo 0) + base interna (grupo 1, LODs próximos)
      const merged = parts.map((list) => mergeGeometries(list, true)!);
      MODELS.set(id, { lods: merged, ibm, offsets, restQ, mats: [skin, under] });
      if (bareFrom === id && bareParts) MODELS.get('horse_ha_bare')!.lods.push(...bareParts.map((list) => mergeGeometries(list, true)!));
    }),
  );
}

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();

/**
 * Cavalo animado: SkinnedMesh + esqueleto; `update(dt, speed, yawRate, ground)` escolhe e mistura as
 * marchas pela velocidade real, planta os cascos no chão (IK) e move dorso, pescoço, cabeça e cauda.
 */
export class Horse {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly bones = new Map<string, THREE.Bone>();
  private phase = 0;
  private gaitK = 0; // 0 = passo, 1 = trote, 2 = galope (contínuo)
  /** passadas por segundo (o cavaleiro sobe e desce no mesmo compasso) */
  cycleHz = 0;
  /** marcha contínua: 0 = passo, 1 = trote, 2 = galope */
  get gait() {
    return this.gaitK;
  }
  private t = Math.random() * 10;
  private lean = 0;
  dead = false;
  deathT = 0;
  /** reação em curso: recuo ao ser atingido ou empinar (combate, choque da carga) */
  private reactKind: 'flinch' | 'rear' | null = null;
  private reactT = 0;
  private bodyZ0 = NaN;
  /** dispara uma reação; empinar não é interrompido por um recuo */
  react(kind: 'flinch' | 'rear') {
    if (this.dead) return;
    if (this.reactKind === 'rear' && this.reactT < 1.9 && kind === 'flinch') return;
    this.reactKind = kind;
    this.reactT = 0;
  }
  get rearing() {
    return this.reactKind === 'rear';
  }
  /** ponto da sela no espaço do osso do peito (cavaleiro) */
  readonly saddleLocal = new THREE.Vector3(0, 0.2, -0.42);
  private restQ = new Map<string, THREE.Quaternion>();
  private graze = 0;
  private grazeT = 4 + Math.random() * 6;
  private tailSwish = 0;

  private coatIdx: number;
  private heavy: boolean;
  private lod = 0;

  /** modelo importado (sem arreios procedurais: sela, manta e cabeçada vêm da malha) */
  readonly model: HorseModelData | null;

  constructor(coatIdx: number, opts: TackOpts & { model?: HorseModelId }) {
    this.coatIdx = coatIdx % COATS.length;
    this.heavy = !!opts.heavy;
    const model = (this.model = (opts.model && MODELS.get(opts.model)) || null);
    if (model && opts.model) this.saddleLocal.set(...MODEL_SADDLE[opts.model]);
    const mats = horseMats();
    const list: THREE.Bone[] = [];
    for (const [n, p, o] of BONE_DEF) {
      const b = new THREE.Bone();
      b.name = n;
      b.position.set(...o);
      if (model) {
        b.position.copy(model.offsets.get(n) ?? b.position);
        const q = model.restQ.get(n);
        if (q) b.quaternion.copy(q);
      }
      if (p) this.bones.get(p)!.add(b);
      this.bones.set(n, b);
      list.push(b);
    }
    if (model) {
      this.mesh = new THREE.SkinnedMesh(model.lods[0], model.mats);
      this.mesh.add(list[0]);
      this.mesh.bind(new THREE.Skeleton(list, model.ibm.map((m) => m.clone())), new THREE.Matrix4());
    } else {
      this.mesh = new THREE.SkinnedMesh(Horse.geometry(this.coatIdx, this.heavy, 0), [mats.coat, mats.hair]);
      this.mesh.add(list[0]);
      this.mesh.bind(new THREE.Skeleton(list));
    }
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    this.root.scale.setScalar(BALANCE.charScale);
    for (const [n, b] of this.bones) this.restQ.set(n, b.quaternion.clone());
    if (!model) tack(this.bones, opts, mats);
  }

  /** geometria compartilhada por pelagem/porte/LOD */
  static geometry(coat: number, heavy: boolean, lod: number) {
    const key = `${coat}:${heavy ? 1 : 0}:${lod}`;
    let g = geoCache.get(key);
    if (!g) {
      g = buildHorseGeometry(COATS[coat], { heavy }, lod, boneIndex);
      geoCache.set(key, g);
    }
    return g;
  }

  /** nível de detalhe pela distância da câmera (malha mais leve e sem arreios pequenos ao longe) */
  setLod(dist: number) {
    const lod = dist < 45 ? 0 : dist < 110 ? 1 : 2;
    if (lod === this.lod) return;
    this.lod = lod;
    this.mesh.geometry = this.model ? this.model.lods[lod] : Horse.geometry(this.coatIdx, this.heavy, lod);
    this.mesh.castShadow = lod < 2;
    for (const b of this.bones.values())
      for (const c of b.children)
        if ((c as THREE.Mesh).isMesh) {
          const m = c as THREE.Mesh;
          if (m.userData.small === undefined) m.userData.small = !m.castShadow;
          m.visible = lod === 0 || !m.userData.small;
          m.castShadow = lod === 0 && !m.userData.small;
        }
  }

  /** posição de mundo da sela e orientação do peito (para o cavaleiro) */
  saddle(outP: THREE.Vector3, outQ: THREE.Quaternion) {
    const c = this.bones.get('chest')!;
    c.updateWorldMatrix(true, false);
    outP.copy(this.saddleLocal).applyMatrix4(c.matrixWorld);
    c.getWorldQuaternion(outQ);
    return outP;
  }
  /** ponto do freio (rédeas) */
  bit(out: THREE.Vector3) {
    const h = this.bones.get('head')!;
    h.updateWorldMatrix(true, false);
    return out.set(0, -0.29, 0.28).applyMatrix4(h.matrixWorld);
  }

  /** ponto sobre a crista do pescoço, à frente da cernelha (apoio das rédeas) */
  neckTop(out: THREE.Vector3) {
    const b = this.bones.get('neck1')!;
    b.updateWorldMatrix(true, false);
    return out.set(0, 1.66, 0.78).sub(HORSE_REST_GET('neck1')).applyMatrix4(b.matrixWorld);
  }

  private setRot(n: string, x: number, y = 0, z = 0) {
    const b = this.bones.get(n)!;
    _q.setFromEuler(new THREE.Euler(x, y, z, 'XYZ'));
    b.quaternion.copy(this.restQ.get(n)!).multiply(_q);
  }

  /**
   * IK de uma pata no plano sagital: o casco vai ao alvo (coordenadas do root) e a pata dobra no
   * sentido anatômico (cotovelo/joelho para trás nas dianteiras; jarrete para trás nas traseiras).
   */
  private leg(pre: string, foot: THREE.Vector3, flex: number) {
    const U = this.bones.get(pre + 'U')!, M = this.bones.get(pre + 'M')!, L = this.bones.get(pre + 'L')!;
    const front = pre[0] === 'f';
    // comprimentos (repouso)
    const lU = M.position.length(), lM = L.position.length();
    const lowRest = HOOF[pre].clone().sub(ABS.get(pre + 'L')!);
    const lL = lowRest.length();
    // osso L: em apoio quase vertical; no balanço dobra (dianteira: casco para trás; traseira: para trás também, pelo jarrete)
    const lowAng = Math.atan2(lowRest.z, -lowRest.y) + (front ? 1 : 0.6) * flex;
    // posição do joelho/jarrete (root) a partir do casco
    const knee = new THREE.Vector3(foot.x, foot.y + Math.cos(lowAng) * lL, foot.z - Math.sin(lowAng) * lL);
    // ombro/quadril em coordenadas do root (o tronco já foi posicionado)
    U.parent!.updateWorldMatrix(true, false);
    this.root.updateWorldMatrix(true, false);
    _m.copy(this.root.matrixWorld).invert().multiply(U.parent!.matrixWorld);
    const top = U.position.clone().applyMatrix4(_m);
    // IK de 2 ossos (top → meio → joelho)
    const d = knee.clone().sub(top);
    const dist = Math.min(d.length(), (lU + lM) * 0.999);
    const dyz = Math.hypot(d.y, d.z);
    const base = Math.atan2(d.z, -d.y); // ângulo a partir da vertical para baixo (positivo = para frente)
    const cosA = (lU * lU + dist * dist - lM * lM) / (2 * lU * dist);
    const A = Math.acos(Math.max(-1, Math.min(1, cosA)));
    // dianteira: o cotovelo dobra para trás (meio atrás da reta); traseira: soldra para frente
    const aU = base + (front ? -A : A);
    const mid = top.clone().add(new THREE.Vector3(0, -Math.cos(aU) * lU, Math.sin(aU) * lU));
    void dyz;
    // ângulos desejados (root) de cada segmento; converte para rotações locais em x
    const angOf = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.z - from.z, -(to.y - from.y));
    const restU = Math.atan2(M.position.z, -M.position.y);
    const restM = Math.atan2(L.position.z, -L.position.y);
    const parentPitch = this.pitchOf(U.parent as THREE.Bone);
    const wantU = angOf(top, mid), wantM = angOf(mid, knee), wantL = lowAng;
    // rotação em x: ângulo positivo leva o osso para frente (+z) → rotação negativa em x
    const rU = wantU - restU - parentPitch;
    this.setRot(pre + 'U', -rU);
    const rM = wantM - restM - (wantU - restU);
    this.setRot(pre + 'M', -rM);
    const restL = Math.atan2(lowRest.z, -lowRest.y);
    const rL = wantL - restL - (wantM - restM);
    this.setRot(pre + 'L', -rL);
  }
  /** inclinação acumulada (rad, + = frente desce) de um osso do tronco em relação ao root */
  private pitchOf(b: THREE.Bone) {
    let p = 0;
    let o: THREE.Object3D | null = b;
    while (o && o !== this.mesh) {
      const e = new THREE.Euler().setFromQuaternion((o as THREE.Bone).quaternion, 'XYZ');
      p += -e.x;
      o = o.parent;
    }
    return p;
  }

  /**
   * @param speed velocidade real (m/s)  @param yawRate rad/s (curvas)  @param ground altura do terreno
   * em coordenadas de mundo (para plantar os cascos em declives)
   */
  update(dt: number, speedW: number, yawRate: number, groundW: (x: number, z: number) => number, mode: 'normal' | 'rear' = 'normal') {
    this.t += dt;
    // o cavalo é ampliado junto com as pessoas: velocidade e alturas no referencial do modelo
    const S = this.root.scale.x || 1;
    const speed = speedW / S;
    const ground = (x: number, z: number) => groundW(x, z) / S;
    if (this.dead) return this.updateDeath(dt);
    // marcha contínua pela velocidade (passo < 2,2 m/s < trote < 4,8 m/s < galope)
    const wantK = speed < 2.2 ? 0 : speed < 4.8 ? 1 : 2;
    this.gaitK += (wantK - this.gaitK) * Math.min(1, dt * 2.5);
    const g = this.gaitK < 1 ? lerpG(WALK, TROT, this.gaitK) : lerpG(TROT, GALLOP, this.gaitK - 1);
    const moving = speed > 0.08;
    const f = moving ? speed / g.stride : 0;
    this.cycleHz = f;
    this.phase = (this.phase + f * dt) % 1;
    const ph = this.phase;
    const move = Math.min(1, speed / 0.6);
    // ---- reações: empinar (≈ 2 s: sobe sobre os posteriores, patas da frente dobradas, escarvando)
    // e recuo (0,6 s: encolhe, joga a cabeça para cima e para o lado)
    let rear = 0, flinch = 0;
    if (this.reactKind) {
      this.reactT += dt;
      if (this.reactKind === 'rear') {
        const t = this.reactT;
        rear = t < 0.55 ? smooth(t / 0.55) : t < 1.35 ? 1 : t < 2.0 ? 1 - smooth((t - 1.35) / 0.65) : 0;
        if (t >= 2.0) this.reactKind = null;
      } else {
        flinch = Math.sin(Math.min(1, this.reactT / 0.6) * Math.PI);
        if (this.reactT >= 0.6) this.reactKind = null;
      }
    }
    // ---- tronco: balanço vertical, arfagem e inclinação nas curvas
    const body = this.bones.get('body')!;
    if (Number.isNaN(this.bodyZ0)) this.bodyZ0 = body.position.z;
    const cyc = Math.PI * 2 * ph;
    const beats = this.gaitK < 0.5 ? 2 : this.gaitK < 1.5 ? 2 : 1;
    const bob = -g.bob * move * Math.cos(cyc * beats) - (this.gaitK > 1.5 ? 0.04 * move : 0);
    const breath = Math.sin(this.t * 1.6) * 0.004;
    body.position.y = 1.18 + bob + breath + 0.16 * rear - 0.03 * flinch;
    body.position.z = this.bodyZ0 - 0.3 * rear;
    const pitch = (g.pitch * move * Math.sin(cyc) * Math.PI) / 180;
    this.lean += (THREE.MathUtils.clamp(-yawRate * speed * 0.05, -0.18, 0.18) - this.lean) * Math.min(1, dt * 4);
    // declive: o tronco acompanha a inclinação do terreno entre patas dianteiras e traseiras
    this.root.updateWorldMatrix(true, false);
    const fw = _v.set(0, 0, 0.66).applyMatrix4(this.root.matrixWorld), bw = _v2.set(0, 0, -0.68).applyMatrix4(this.root.matrixWorld);
    const slope = Math.atan2(ground(fw.x, fw.z) - ground(bw.x, bw.z), 1.34);
    this.setRot('body', -slope + pitch - 0.68 * rear, 0, this.lean + 0.07 * flinch);
    // ---- patas
    const pres = ['fl', 'fr', 'hl', 'hr'] as const;
    pres.forEach((pre, i) => {
      const hoof = HOOF[pre];
      const target = hoof.clone();
      let flex = 0;
      if (moving) {
        let lp = (ph - g.offs[i] + 1) % 1; // 0 = pousa
        const S = (speed * g.duty) / Math.max(1e-3, f); // deslocamento do corpo durante o apoio
        if (lp < g.duty) {
          // apoio: o casco fica parado no chão enquanto o corpo avança
          target.z += S * (0.5 - lp / g.duty);
        } else {
          const s = (lp - g.duty) / (1 - g.duty);
          target.z += S * (-0.5 + s);
          target.y += g.lift * Math.sin(Math.PI * s) * (0.6 + 0.4 * move);
          flex = (pre[0] === 'f' ? 1.25 : 0.9) * Math.sin(Math.PI * Math.min(1, s * 1.25)) * Math.min(1, 0.4 + this.gaitK * 0.4);
        }
        lp = 0;
        void lp;
      } else if (mode === 'rear') {
        flex = 0;
      }
      if (rear > 0) {
        if (pre[0] === 'f') {
          // patas da frente no ar, dobradas, escarvando alternadamente
          const paw = Math.sin(this.reactT * 9 + (pre === 'fl' ? 0 : Math.PI)) * 0.5 + 0.5;
          target.y += rear * (0.62 + 0.12 * paw);
          target.z += rear * (0.02 + 0.1 * paw);
          flex = Math.max(flex, rear * (1.0 + 0.4 * paw));
        } else target.z += 0.12 * rear; // posteriores entram sob o corpo
      }
      // altura do chão sob o casco (declives)
      const wp = target.clone().applyMatrix4(this.root.matrixWorld);
      target.y += ground(wp.x, wp.z) - this.root.position.y / S;
      this.leg(pre, target, flex);
    });
    // ---- pescoço e cabeça: aceno no passo/galope, firme no trote; pastar quando parado
    if (!moving) {
      this.grazeT -= dt;
      if (this.grazeT <= 0) {
        this.graze = this.graze > 0.5 ? 0 : 1;
        this.grazeT = this.graze ? 3 + Math.random() * 4 : 5 + Math.random() * 8;
      }
    } else this.graze = 0;
    const gz = (this._gz += (this.graze - this._gz) * Math.min(1, dt * 1.2));
    const nod = (g.nod * move * Math.sin(cyc * (this.gaitK > 1.5 ? 1 : 2) + 0.6) * Math.PI) / 180;
    const toss = Math.sin(this.reactT * 7) * 0.12 * rear;
    this.setRot('neck1', nod * 0.5 + gz * 1.45 + (this.gaitK > 1.5 ? -0.12 * move : 0) + 0.25 * rear - 0.3 * flinch, Math.sin(this.t * 0.3) * 0.04 * (1 - move) + 0.3 * flinch + toss);
    this.setRot('neck2', nod * 0.6 + gz * 0.2 + 0.15 * rear - 0.2 * flinch);
    this.setRot('head', -nod * 0.4 + gz * -0.05 + Math.sin(this.t * 2.3) * 0.02 - 0.35 * rear - 0.3 * flinch);
    // orelhas para trás quando assustado
    const pin = Math.max(rear, flinch);
    this.setRot('earL', Math.sin(this.t * 0.9) * 0.15 * (1 - pin) - 0.9 * pin, 0, 0.1 + Math.sin(this.t * 0.37) * 0.15);
    this.setRot('earR', Math.sin(this.t * 1.1 + 1) * 0.15 * (1 - pin) - 0.9 * pin, 0, -0.1 - Math.sin(this.t * 0.41) * 0.15);
    // ---- cauda: espanta moscas parado, ergue-se no galope
    this.tailSwish += dt * (moving ? 2 : 1.3);
    const sw = moving ? 0.1 : 0.32 * Math.max(0, Math.sin(this.tailSwish * 0.7)) ;
    this.setRot('tail1', -0.25 * Math.max(0, this.gaitK - 1) * move + 0.5 * rear, Math.sin(this.tailSwish * 2.6) * sw);
    this.setRot('tail2', 0.15 * move, Math.sin(this.tailSwish * 2.6 - 0.8) * sw * 1.4);
    this.setRot('chest', 0);
    this.setRot('hips', 0);
  }
  private _gz = 0;

  /** queda: o cavalo tomba de lado e assenta no chão */
  private updateDeath(dt: number) {
    this.deathT += dt;
    const k = Math.min(1, this.deathT / 1.6);
    const e = k * k * (3 - 2 * k);
    const body = this.bones.get('body')!;
    body.position.y = 1.18 - e * 0.82;
    this.setRot('body', 0.05 * e, 0, e * 1.35);
    for (const pre of ['fl', 'fr', 'hl', 'hr']) {
      this.setRot(pre + 'U', (pre[0] === 'f' ? -0.6 : 0.5) * e);
      this.setRot(pre + 'M', 0.4 * e);
    }
    this.setRot('neck1', 0.3 * e, 0, 0.3 * e);
    this.setRot('head', -0.2 * e);
  }
}

export { BI as HORSE_BONES, ABS as HORSE_REST };
