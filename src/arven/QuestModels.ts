import * as THREE from 'three';
import { Kit, makeBuildingMaterials, BUILD_DEPTH, addColored } from '../buildings/BuildingModels';
import { box, tube } from '../buildings/GeoKit';
import type { NavGrid } from '../game/NavGrid';

/**
 * Cenário das missões de Arven e da Colônia da Enseada — tudo procedural, com o mesmo `Kit` e os
 * mesmos materiais dos edifícios do reino (madeira, colmo, pedra, lona crua), sem cores fortes.
 * Cada peça é um `Prop`: grupo na cena com corte de obra (`reveal`: sobe de baixo para cima como
 * as construções) e bloqueio opcional na navegação.
 */
type Tex = Parameters<typeof makeBuildingMaterials>[0];
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

const CANVAS = new THREE.Color(0xb8a98a);
const HIDE = new THREE.Color(0x6e5a44);
const ROYAL = new THREE.Color(0x34466a);
const WOOL = new THREE.Color(0xd9d2c2);

export class Prop {
  readonly group = new THREE.Group();
  private cut = { value: 1e4 };
  private blocked: [number, number, number, number, number][] = [];
  constructor(
    tex: Tex,
    kit: Kit,
    readonly x: number,
    readonly y: number,
    readonly z: number,
    readonly yaw: number,
    readonly height: number,
    private nav?: NavGrid,
  ) {
    const mats = makeBuildingMaterials(tex, this.cut, y);
    const g = kit.build(mats, true, BUILD_DEPTH.get(this.cut));
    this.group.add(g);
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
    for (const c of g.children) c.updateMatrix();
    if (nav)
      // a forma real ocupada (retângulo girado com o objeto), nunca atravessável
      for (const [cx, cz, hw, hd, ry = 0] of kit.blocks) {
        const p = this.world(cx, 0, cz);
        nav.orect(p.x, p.z, hw, hd, yaw + ry, 1);
        this.blocked.push([p.x, p.z, hw, hd, yaw + ry]);
      }
  }
  /** ponto local → mundo */
  world(lx: number, ly: number, lz: number, out = new THREE.Vector3()) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return out.set(this.x + lx * c + lz * s, this.y + ly, this.z - lx * s + lz * c);
  }
  /** fração erguida (0..1): a peça aparece de baixo para cima, como uma obra */
  reveal(k: number) {
    this.cut.value = k >= 1 ? 1e4 : this.y - 0.6 + (this.height + 0.8) * Math.max(0, k);
    this.group.visible = k > 0;
  }
  dispose() {
    this.group.removeFromParent();
    for (const [x, z, hw, hd, ry] of this.blocked) this.nav?.orect(x, z, hw, hd, ry, -1);
    this.blocked.length = 0;
  }
}

/** tenda em A: lona crua (reino) ou couro (bárbaros), mastros e espeques */
export function tentKit(hide = false, s = 1): Kit {
  const k = new Kit();
  const w = 2.6 * s, d = 3.2 * s, h = 2.0 * s;
  const col = hide ? HIDE : CANVAS;
  const slope = Math.atan2(h, w / 2), L = Math.hypot(h, w / 2);
  for (const sx of [1, -1]) {
    const g = new THREE.PlaneGeometry(L, d, 4, 3);
    // leve barriga da lona entre os mastros
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, -0.07 * Math.sin((p.getX(i) / L + 0.5) * Math.PI) * Math.sin((p.getY(i) / d + 0.5) * Math.PI));
    g.computeVertexNormals();
    g.rotateX(-Math.PI / 2);
    addColored(k, g, M((sx * w) / 4, h / 2, 0, 0, 0, sx * -slope), (v) => col.clone().multiplyScalar(0.86 + 0.14 * Math.sin(v.z * 5.1 + v.x * 3.3)));
  }
  // fundo fechado e abas da frente
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, 0, h, 0], 3));
  tri.computeVertexNormals();
  addColored(k, tri.clone(), M(0, 0, -d / 2 + 0.02), col.clone().multiplyScalar(0.8));
  for (const sx of [1, -1]) {
    const flap = new THREE.BufferGeometry();
    flap.setAttribute('position', new THREE.Float32BufferAttribute([sx * w * 0.5, 0, 0, sx * w * 0.18, 0, 0.25, 0, h, 0], 3));
    flap.computeVertexNormals();
    addColored(k, flap, M(0, 0, d / 2 - 0.02), col.clone().multiplyScalar(0.9));
  }
  for (const z of [-d / 2, d / 2]) k.add('timber', tube(0.045, 0.045, h + 0.25, 6, 1), M(0, (h + 0.25) / 2, z));
  k.add('timber', tube(0.04, 0.04, d + 0.3, 6, 1), M(0, h + 0.02, 0, 0, Math.PI / 2));
  for (const sx of [1, -1]) for (const z of [-d / 2 + 0.2, 0, d / 2 - 0.2]) k.box('timber', 0.05, 0.3, 0.05, sx * (w / 2 + 0.12), 0.1, z, 0, 0, sx * 0.4);
  k.blocks.push([0, 0, w / 2 + 0.15, d / 2 + 0.05]);
  return k;
}

/** fogueira com pedras, lenha e brasas */
export function campfireKit(): Kit {
  const k = new Kit();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    k.add('stone', new THREE.IcosahedronGeometry(0.16 + (i % 3) * 0.03, 0), M(Math.cos(a) * 0.62, 0.08, Math.sin(a) * 0.62, a));
  }
  for (let i = 0; i < 4; i++) k.add('timber', tube(0.06, 0.05, 0.9, 6, 1), M(0, 0.2, 0, (i / 4) * Math.PI, Math.PI / 2 - 0.35));
  k.add('glow', new THREE.IcosahedronGeometry(0.2, 0), M(0, 0.12, 0));
  k.points.fire = new THREE.Vector3(0, 0.3, 0);
  k.blocks.push([0, 0, 0.75, 0.75]);
  return k;
}

/** paliçada curta de troncos apontados (acampamento bárbaro) */
export function palisadeKit(len = 6): Kit {
  const k = new Kit();
  const n = Math.round(len / 0.34);
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * (len / n);
    const h = 2.1 + ((i * 7) % 5) * 0.09;
    k.add('timber', tube(0.15, 0.16, h, 6, 1), M(x, h / 2 - 0.15, ((i * 13) % 3) * 0.02));
    k.add('timber', new THREE.ConeGeometry(0.15, 0.36, 6), M(x, h + 0.02, ((i * 13) % 3) * 0.02));
  }
  k.box('wood', len, 0.12, 0.08, 0, 1.3, 0.17);
  k.blocks.push([0, 0, len / 2, 0.4]);
  return k;
}

/** baú de espólio (ferragens de ferro) */
export function chestKit(): Kit {
  const k = new Kit();
  k.box('wood', 0.9, 0.5, 0.55, 0, 0.27, 0);
  k.add('wood', tube(0.275, 0.275, 0.9, 10, 1, false), M(0, 0.52, 0, 0, 0, Math.PI / 2));
  for (const x of [-0.32, 0.32]) k.box('iron', 0.07, 0.56, 0.59, x, 0.29, 0);
  k.box('iron', 0.12, 0.14, 0.04, 0, 0.42, 0.29);
  k.blocks.push([0, 0, 0.45, 0.3]);
  return k;
}

/** mastro com o estandarte do reino (o pano é uma malha à parte, içada pela missão) */
export function poleKit(h = 6.2): Kit {
  const k = new Kit();
  k.add('timber', tube(0.07, 0.09, h, 8, 1), M(0, h / 2, 0));
  k.add('iron', new THREE.SphereGeometry(0.11, 8, 6), M(0, h + 0.05, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.add('stone', new THREE.IcosahedronGeometry(0.2, 0), M(Math.cos(a) * 0.28, 0.08, Math.sin(a) * 0.28, a));
  }
  k.points.top = new THREE.Vector3(0, h - 0.25, 0);
  k.blocks.push([0, 0, 0.4, 0.4]);
  return k;
}
/** pano do estandarte (azul do reino, dessaturado, com faixa clara): ondula no vento pelo `update` */
export class BannerCloth {
  readonly mesh: THREE.Mesh;
  private base: Float32Array;
  constructor(w = 1.5, h = 2.2) {
    const g = new THREE.PlaneGeometry(w, h, 8, 6);
    g.translate(w / 2 + 0.08, -h / 2, 0);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const v = -p.getY(i) / h, u = (p.getX(i) - 0.08) / w;
      const band = Math.abs(u - 0.5) < 0.09 || v > 0.9 ? 1 : 0;
      const col = band ? new THREE.Color(0xc9bd9c) : ROYAL;
      c.set([col.r, col.g, col.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.base = (p.array as Float32Array).slice();
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
    this.mesh.castShadow = true;
  }
  update(t: number) {
    const p = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = this.base[i * 3], y = this.base[i * 3 + 1];
      p.setZ(i, Math.sin(x * 3.2 - t * 3.4 + y * 0.8) * 0.11 * Math.min(1, x / 0.6));
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/** pilha de suprimentos (caixas, barris, sacos); `n` peças visíveis de 0 a 10 */
export function suppliesKit(n = 10): Kit {
  const k = new Kit();
  // cada peça com o retângulo que ocupa no chão (as empilhadas não acrescentam área)
  const items: [() => void, [number, number, number, number, number?] | null][] = [
    [() => k.crate(-0.9, -0.4, 0.75), [-0.9, -0.4, 0.4, 0.4]],
    [() => k.barrel(0.6, -0.6), [0.6, -0.6, 0.36, 0.36]],
    [() => k.crate(-0.1, -0.5, 0.7, 0, 0.3), [-0.1, -0.5, 0.4, 0.4, 0.3]],
    [() => k.sack(0.9, 0.5), [0.9, 0.5, 0.34, 0.3]],
    [() => k.crate(-0.8, 0.5, 0.65, 0, -0.2), [-0.8, 0.5, 0.35, 0.35, -0.2]],
    [() => k.barrel(1.5, -0.2, 0, 0.9), [1.5, -0.2, 0.33, 0.33]],
    [() => k.sack(0.1, 0.5, 0, 0.6), [0.1, 0.5, 0.34, 0.3, 0.6]],
    [() => k.crate(-0.5, -0.45, 0.6, 0.75, 0.15), null],
    [() => k.sack(0.5, 0.45, 0.42, 1.1), null],
    [() => k.crate(-1.7, 0, 0.7, 0, 0.5), [-1.7, 0, 0.4, 0.4, 0.5]],
  ];
  for (let i = 0; i < Math.min(n, items.length); i++) {
    items[i][0]();
    const b = items[i][1];
    if (b) k.blocks.push(b);
  }
  return k;
}

/** depósito da colônia: galpão de troncos sobre base de pedra, telhado de colmo, porta larga */
export function depotKit(): Kit {
  const k = new Kit();
  k.timberBlock({ x: 0, z: 0, w: 6.4, d: 4.6, wallH: 2.5, roofH: 2.1, roof: 'thatch', windows: 0, over: 0.5 });
  k.door(0, 2.36, 0, 1.9, 2.1);
  k.crate(2.2, 3.2, 0.7);
  k.barrel(-2.4, 3.1);
  k.blocks.push([0, 0, 3.4, 2.5], [2.2, 3.2, 0.4, 0.4], [-2.4, 3.1, 0.36, 0.36]);
  k.points.door = new THREE.Vector3(0, 0, 3.6);
  return k;
}

/** abrigo dos colonos: casa pequena de enxaimel com colmo e chaminé */
export function shelterKit(): Kit {
  const k = new Kit();
  k.timberBlock({ x: 0, z: 0, w: 4.6, d: 3.8, wallH: 2.3, roofH: 2.0, roof: 'thatch', windows: 1, chimney: 1, over: 0.45 });
  k.door(0.6, 1.96, 0, 1.0, 1.95);
  k.blocks.push([0, 0, 2.5, 2.1]);
  k.points.door = new THREE.Vector3(0.6, 0, 3.1);
  return k;
}

/**
 * Doca da enseada: tabuleiro de pranchas sobre estacas, avançando sobre a água (eixo +Z);
 * `deckY` = altura do tabuleiro acima da origem, `depth` = comprimento das estacas.
 */
/** comprimento horizontal da rampa de acesso da doca */
export const DOCK_RAMP = 1.9;
export function dockKit(len = 13, deckY = 0.7, depth = 3): Kit {
  const k = new Kit();
  const w = 2.6;
  const n = Math.round(len / 0.32);
  for (let i = 0; i < n; i++) k.add('wood', box(w + ((i * 7) % 3) * 0.04, 0.07, 0.29, 2), M(0, deckY, 0.16 + i * (len / n), ((i * 5) % 3) * 0.01 - 0.01));
  for (const sx of [1, -1]) {
    k.add('timber', box(0.16, 0.2, len, 2), M(sx * (w / 2 - 0.18), deckY - 0.14, len / 2));
    for (let z = 0.6; z <= len; z += 3.1) {
      const top = z > len - 3.4 || z < 1 ? 1.0 : 0.12;
      k.add('timber', tube(0.13, 0.15, depth + deckY + top, 7, 1), M(sx * (w / 2 + 0.05), (deckY + top - depth) / 2, z));
    }
  }
  // cabeços de amarração e um par de caixas
  k.barrel(0.7, len - 1.4, deckY + 0.04, 0.8);
  k.crate(-0.7, 2.2, 0.6, deckY + 0.04);
  // rampa de acesso: da margem (origem = nível da água) até a borda do tabuleiro, sem degrau
  const rl = Math.hypot(DOCK_RAMP, deckY), ra = Math.atan2(deckY, DOCK_RAMP);
  for (let i = 0; i < 6; i++) k.add('wood', box(1.5, 0.06, rl / 6 - 0.02, 2), M(0, deckY * ((i + 0.5) / 6) - 0.02, -DOCK_RAMP + DOCK_RAMP * ((i + 0.5) / 6), ((i * 5) % 3) * 0.01 - 0.01, -ra));
  for (const sx of [1, -1]) k.add('timber', box(0.1, 0.14, rl, 2), M(sx * 0.7, deckY / 2 - 0.09, -DOCK_RAMP / 2, 0, -ra));
  k.points.end = new THREE.Vector3(0, deckY, len - 0.8);
  k.points.foot = new THREE.Vector3(0, 0, -DOCK_RAMP - 0.6);
  // obstáculos sobre o tabuleiro (barril e caixa): círculos locais [x, z, r]
  k.points.hole0 = new THREE.Vector3(0.7, 0.55, len - 1.4);
  k.points.hole1 = new THREE.Vector3(-0.7, 0.6, 2.2);
  return k;
}

/**
 * Curral dos pastores: cerca de varas em anel com porteira; `broken` abre um vão arrombado no
 * lado oeste (varas caídas e lã presa na madeira).
 */
export function penKit(r = 6.5, broken = true): Kit {
  const k = new Kit();
  const N = 14;
  const pts: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    pts.push([Math.cos(a) * r * (1 + 0.05 * Math.sin(i * 2.3)), Math.sin(a) * r * (1 + 0.05 * Math.cos(i * 1.7))]);
  }
  // vão arrombado: segmento voltado para −X (oeste, local); porteira: segmento voltado para +X
  const gap = Math.round(N / 2);
  for (let i = 0; i < N; i++) {
    if (broken && i === gap) continue;
    if (i === 0) continue;
    k.fence([pts[i], pts[i + 1]], 1.15);
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    k.blocks.push([(ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) / 2, 0.4, Math.atan2(az - bz, bx - ax)]);
  }
  // porteira (aberta para fora quando o curral reabre — peça separada na missão; aqui só os mourões)
  k.box('timber', 0.18, 1.5, 0.18, pts[0][0], 0.65, pts[0][1]);
  k.box('timber', 0.18, 1.5, 0.18, pts[1][0], 0.65, pts[1][1]);
  if (broken) {
    const [ax, az] = pts[gap], [bx, bz] = pts[gap + 1];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    // varas partidas no chão, um mourão tombado
    k.add('wood', box(1.7, 0.1, 0.05, 2), M(mx - 0.7, 0.07, mz + 0.3, 0.5, 0, 0.05));
    k.add('wood', box(1.3, 0.1, 0.05, 2), M(mx - 0.3, 0.2, mz - 0.5, -0.9, 0, 0.3));
    k.add('timber', box(0.14, 1.3, 0.14, 2), M(mx - 0.5, 0.2, mz - 0.1, 0.3, 0, 1.25));
    k.box('timber', 0.14, 1.35, 0.14, ax, 0.57, az);
    k.box('timber', 0.14, 1.0, 0.14, bx, 0.4, bz, 0, 0.18);
    // tufos de lã presos na madeira lascada
    for (const [x, y, z, s] of [[ax + 0.05, 0.75, az + 0.1, 0.13], [bx - 0.02, 0.6, bz - 0.08, 0.1], [mx - 0.45, 0.25, mz - 0.4, 0.12], [ax - 0.1, 1.0, az + 0.02, 0.08]] as number[][]) {
      const g = new THREE.IcosahedronGeometry(s, 1);
      g.scale(1.3, 0.8, 1);
      addColored(k, g, M(x, y, z), WOOL);
    }
    k.points.gap = new THREE.Vector3(mx - 1.6, 0, mz);
  }
  // cocho de água e feno
  k.box('wood', 1.6, 0.35, 0.5, 0, 0.2, -r * 0.55);
  k.hay(1.6, r * 0.5, 0, 0.4);
  k.hay(2.3, r * 0.42, 0, 1.1);
  k.blocks.push([0, -r * 0.55, 0.8, 0.25], [1.6, r * 0.5, 0.55, 0.28, 0.4], [2.3, r * 0.42, 0.55, 0.28, 1.1]);
  k.points.gate = new THREE.Vector3((pts[0][0] + pts[1][0]) / 2 + 1.6, 0, (pts[0][1] + pts[1][1]) / 2);
  k.points.center = new THREE.Vector3(0, 0, 0);
  return k;
}

/** pegadas de lobo: placas escuras rentes ao chão, em trilha (posições locais x,z + rumo) */
export function tracksKit(steps: [number, number, number][]): Kit {
  const k = new Kit();
  const dark = new THREE.Color(0x2e261c);
  for (const [x, z, a] of steps) {
    const pad = new THREE.CircleGeometry(0.075, 8).rotateX(-Math.PI / 2);
    addColored(k, pad, M(x, 0.035, z, a), dark);
    for (const [tx, tz] of [[-0.07, 0.1], [-0.025, 0.14], [0.025, 0.14], [0.07, 0.1]]) addColored(k, new THREE.CircleGeometry(0.03, 6).rotateX(-Math.PI / 2), M(x + tx * Math.cos(a) + tz * Math.sin(a), 0.035, z - tx * Math.sin(a) + tz * Math.cos(a), a), dark);
  }
  return k;
}

/**
 * Banca do armeiro: balcão de tábuas sob um alpendre de madeira e lona crua, cavalete com
 * espadas e escudos, arcos pendurados, barril de flechas. O balcão fica voltado para +Z.
 */
export function stallKit(): Kit {
  const k = new Kit();
  // balcão
  k.box('wood', 3.4, 0.08, 0.8, 0, 0.98, 0.9);
  k.box('timber', 3.3, 0.9, 0.08, 0, 0.5, 1.22);
  for (const x of [-1.6, 1.6]) k.box('timber', 0.12, 1.0, 0.7, x, 0.5, 0.9);
  // alpendre: quatro esteios, travessas e lona
  for (const x of [-1.9, 1.9]) {
    k.box('timber', 0.14, 2.7, 0.14, x, 1.35, 1.35);
    k.box('timber', 0.14, 3.1, 0.14, x, 1.55, -1.1);
    k.add('timber', box(0.1, 0.1, 2.6, 2), M(x, 2.92, 0.12, 0, 0.16));
  }
  k.box('timber', 3.95, 0.12, 0.12, 0, 2.7, 1.35);
  k.box('timber', 3.95, 0.12, 0.12, 0, 3.1, -1.1);
  k.clothQuad(4.1, 2.9, CANVAS.clone().multiplyScalar(0.95), M(0, 3.02, 0.12, 0, 0.16), 0.1);
  // parede de fundo com prateleira
  k.box('wood', 3.8, 2.2, 0.06, 0, 1.1, -1.1);
  k.box('timber', 3.4, 0.06, 0.3, 0, 1.6, -0.94);
  // armas à mostra: lâminas no cavalete, escudos na parede, arcos pendurados
  for (let i = 0; i < 3; i++) {
    const x = -1.2 + i * 0.5;
    k.add('iron', box(0.05, 0.85, 0.012, 1), M(x, 1.5, -1.02, 0, 0, 0.04 * (i - 1)));
    k.add('timber', box(0.16, 0.03, 0.03, 1), M(x, 1.1, -1.02));
    k.add('dark', box(0.03, 0.14, 0.03, 1), M(x, 1.02, -1.02));
  }
  for (const [x, y, r] of [[0.75, 1.25, 0.34], [1.45, 1.2, 0.3]] as number[][]) {
    k.add('wood', tube(r, r, 0.04, 16, 1, false), M(x, y, -1.0, 0, Math.PI / 2));
    k.add('iron', new THREE.SphereGeometry(0.07, 8, 5), M(x, y, -0.97));
  }
  for (const x of [0.4, 0.62]) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.7, -0.12), new THREE.Vector3(0, -0.35, 0), new THREE.Vector3(0, 0, 0.03), new THREE.Vector3(0, 0.35, 0), new THREE.Vector3(0, 0.7, -0.12)]);
    k.add('timber', new THREE.TubeGeometry(c, 12, 0.014, 5), M(x, 1.85, -0.9, Math.PI / 2));
  }
  // sobre o balcão: elmo, malha dobrada, feixe de flechas
  k.add('iron', new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M(-1.1, 1.02, 0.9));
  k.box('iron', 0.42, 0.06, 0.3, 0.2, 1.05, 0.85, 0.3);
  k.add('timber', tube(0.05, 0.05, 0.7, 6, 1), M(1.1, 1.07, 0.9, 0.4, Math.PI / 2));
  k.barrel(2.4, 0.9, 0, 0.8);
  k.crate(-2.5, 0.5, 0.6);
  k.blocks.push([0, 0.9, 1.9, 0.5], [0, -1.1, 2, 0.3]);
  k.points.counter = new THREE.Vector3(0, 0, 2.3);
  k.points.keeper = new THREE.Vector3(0, 0, 0.05);
  return k;
}

// ====================================================================== Loja do Armeiro
/** medidas da sala (interior): largura (x), fundo (z), pé-direito e linha do balcão */
export const ARMORY = { w: 8, d: 6, h: 3.05, counterZ: -1.25, extW: 9.2, extD: 7.2 };
const LEATHER = new THREE.Color(0x5b4632);
const MAIL = new THREE.Color(0x74777a);
const LINEN = new THREE.Color(0x9a8f78);

/** fachada da loja: casa de enxaimel com porta na frente (+Z), tabuleta e janela */
export function armoryKit(): Kit {
  const k = new Kit();
  const A = ARMORY;
  k.timberBlock({ x: 0, z: 0, w: A.extW, d: A.extD, wallH: 3.0, roofH: 2.6, roof: 'roof', windows: 1, chimney: 1, over: 0.55 });
  k.door(0, A.extD / 2 + 0.05, 0, 1.3, 2.2);
  // tabuleta pendurada: tábua com espada e escudo recortados em ferro
  k.box('iron', 0.05, 0.05, 1.1, 1.5, 2.95, A.extD / 2 + 0.55);
  k.box('wood', 0.06, 0.62, 0.8, 1.5, 2.56, A.extD / 2 + 0.72);
  for (const s of [1, -1]) {
    k.add('iron', box(0.012, 0.44, 0.05, 1), M(1.5 + s * 0.04, 2.56, A.extD / 2 + 0.62, 0, 0.5 * s));
    k.add('iron', tube(0.13, 0.13, 0.012, 12, 1, false), M(1.5 + s * 0.04, 2.5, A.extD / 2 + 0.88, 0, 0, Math.PI / 2));
  }
  k.barrel(-1.7, A.extD / 2 + 0.7, 0, 0.85);
  k.crate(-2.6, A.extD / 2 + 0.7, 0.65);
  k.blocks.push([-2.6, 0, 3.7, 3.7], [2.6, 0, 3.7, 3.7], [-1.7, A.extD / 2 + 0.7, 0.32, 0.32], [-2.6, A.extD / 2 + 0.7, 0.35, 0.35]);
  k.points.door = new THREE.Vector3(0, 0, A.extD / 2 + 1.5);
  return k;
}

/** cabide de armadura: poste com travessa e um torso (gibão de couro ou cota de malha) */
function armorStand(k: Kit, x: number, z: number, ry: number, tone: THREE.Color, long: boolean) {
  const m = (lx: number, ly: number, lz: number, rz = 0, rx = 0) => M(lx, ly, lz, 0, rx, rz).premultiply(M(x, 0, z, ry));
  k.add('timber', tube(0.035, 0.045, 1.55, 7, 1), m(0, 0.78, 0));
  k.add('timber', box(0.62, 0.05, 0.05, 1), m(0, 1.42, 0));
  for (const a of [0, 1, 2]) k.add('timber', box(0.05, 0.05, 0.55, 1), M(0, 0.03, 0, a * (Math.PI / 3)).premultiply(M(x, 0, z, ry)));
  // torso: perfil torneado achatado (ombros largos, cintura, saiote)
  const pr = (long ? [[0.2, -0.62], [0.2, -0.3], [0.17, -0.08], [0.19, 0.18], [0.2, 0.3], [0.1, 0.36]] : [[0.19, -0.3], [0.17, -0.08], [0.19, 0.18], [0.2, 0.3], [0.1, 0.36]]).map(([r, y]) => new THREE.Vector2(r, y));
  const torso = new THREE.LatheGeometry(pr, 14);
  torso.scale(1, 1, 0.62);
  addColored(k, torso, m(0, 1.12, 0), (p) => tone.clone().multiplyScalar(0.86 + 0.14 * Math.sin(p.y * 60) * (long ? 1 : 0.3)));
  // ombreiras/mangas curtas
  for (const s of [1, -1]) {
    const sl = new THREE.CylinderGeometry(0.075, 0.085, long ? 0.34 : 0.2, 9, 1, true);
    addColored(k, sl, m(s * 0.27, 1.36, 0, s * 1.15), tone.clone().multiplyScalar(0.92));
  }
  if (!long) addColored(k, box(0.36, 0.05, 0.25, 1), m(0, 0.84, 0), LEATHER.clone().multiplyScalar(0.7));
}

/**
 * Interior da Loja do Armeiro: sala de tábuas e reboco com vigas aparentes, balcão ao fundo,
 * prateleiras e suportes nas paredes (as armas expostas são os modelos do jogo, postos pela loja),
 * cabides de armadura, lanternas. A porta fica na parede da frente (+Z).
 */
export function armoryInteriorKit(): Kit {
  const k = new Kit();
  const { w, d, h, counterZ } = ARMORY;
  // assoalho e forro
  k.box('wood', w + 0.4, 0.08, d + 0.4, 0, 0.02, 0);
  for (let i = 0; i < 9; i++) k.box('timber', 0.02, 0.012, d, -w / 2 + (i + 0.5) * (w / 9), 0.062, 0);
  k.box('wood', w + 0.4, 0.1, d + 0.4, 0, h + 0.05, 0);
  for (let i = 0; i < 4; i++) k.box('timber', w, 0.2, 0.18, 0, h - 0.1, -d / 2 + 0.75 + i * ((d - 1.5) / 3));
  // paredes rebocadas com lambri e esteios
  const wall = (x: number, z: number, len: number, ry: number) => {
    k.box('plaster', len, h, 0.2, x, h / 2, z, ry);
    const ox = x ? -Math.sign(x) * 0.115 : 0, oz = x ? 0 : -Math.sign(z) * 0.115;
    k.box('wood', len, 0.95, 0.03, x + ox, 0.5, z + oz, ry);
    k.box('timber', len, 0.08, 0.05, x + ox, 1.0, z + oz, ry);
    k.box('timber', len, 0.14, 0.05, x + ox, h - 0.28, z + oz, ry);
    const n = Math.round(len / 2);
    for (let i = 0; i <= n; i++) {
      const t = -len / 2 + (i / n) * len;
      k.box('timber', 0.16, h, 0.06, x + ox + (x ? 0 : t), h / 2, z + oz + (x ? t : 0), ry);
    }
  };
  wall(0, -d / 2 - 0.1, w + 0.4, 0);
  wall(0, d / 2 + 0.1, w + 0.4, 0);
  wall(-w / 2 - 0.1, 0, d, Math.PI / 2);
  wall(w / 2 + 0.1, 0, d, Math.PI / 2);
  // porta (lado de dentro) e capacho
  k.door(0, d / 2 - 0.03, Math.PI, 1.3, 2.2);
  addColored(k, box(1.2, 0.02, 0.7, 1), M(0, 0.075, d / 2 - 0.75), LINEN.clone().multiplyScalar(0.7));
  // balcão ao fundo, de parede a quase parede, com tampo grosso
  const cw = 5.4;
  k.box('wood', cw + 0.2, 0.09, 0.78, 0, 1.0, counterZ);
  k.box('timber', cw, 0.94, 0.08, 0, 0.48, counterZ + 0.3);
  for (const x of [-cw / 2, 0, cw / 2]) k.box('timber', 0.12, 0.96, 0.66, x, 0.48, counterZ);
  for (let i = 0; i < 5; i++) k.box('wood', cw / 5 - 0.12, 0.6, 0.03, -cw / 2 + (i + 0.5) * (cw / 5), 0.5, counterZ + 0.35);
  // fecha as pontas do balcão: barril de flechas e caixas
  k.barrel(-w / 2 + 0.6, counterZ, 0.06, 0.95);
  for (let i = 0; i < 7; i++) k.add('timber', tube(0.008, 0.008, 0.8, 4, 1), M(-w / 2 + 0.6 + Math.cos(i * 0.9) * 0.12, 1.2, counterZ + Math.sin(i * 0.9) * 0.12, 0, 0.12 * Math.cos(i), 0.12 * Math.sin(i)));
  k.crate(w / 2 - 0.62, counterZ + 0.05, 0.85, 0.06, 0.1);
  k.crate(w / 2 - 0.6, counterZ, 0.6, 0.92, 0.5);
  // sobre o balcão: elmo, malha dobrada, pedra de amolar, balança de moedas
  k.add('iron', new THREE.SphereGeometry(0.12, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), M(-1.9, 1.05, counterZ));
  addColored(k, box(0.42, 0.07, 0.3, 2), M(1.7, 1.08, counterZ - 0.05, 0.3), MAIL);
  k.box('stone', 0.24, 0.06, 0.1, -0.9, 1.08, counterZ + 0.12, 0.4);
  k.box('iron', 0.3, 0.02, 0.2, 0.75, 1.06, counterZ + 0.1, -0.2);
  // parede do fundo: prateleira comprida e régua de suportes
  k.box('timber', 5.6, 0.06, 0.26, 0, 2.5, -d / 2 + 0.17);
  k.box('timber', 5.6, 0.07, 0.05, 0, 1.25, -d / 2 + 0.05);
  k.box('timber', 5.6, 0.07, 0.05, 0, 2.1, -d / 2 + 0.05);
  for (let i = 0; i < 4; i++) addColored(k, box(0.3, 0.16, 0.2, 1), M(-2.2 + i * 1.45, 2.61, -d / 2 + 0.17, 0.2 * i), i % 2 ? LINEN : LEATHER);
  // réguas nas paredes laterais (escudos à esquerda, arcos à direita)
  for (const s of [1, -1]) {
    k.box('timber', 0.05, 0.07, 4.2, s * (w / 2 - 0.05), 2.25, 0.2);
    k.box('timber', 0.05, 0.07, 4.2, s * (w / 2 - 0.05), 1.2, 0.2);
  }
  // cabides de armadura atrás do balcão, nos cantos
  armorStand(k, -w / 2 + 0.75, -d / 2 + 0.6, 0.35, LEATHER, false);
  armorStand(k, w / 2 - 0.75, -d / 2 + 0.6, -0.35, MAIL, true);
  // lanternas nas vigas
  for (const [x, z] of [[-2.2, 0.6], [2.2, 0.6], [0, -1.8]]) {
    k.add('iron', tube(0.006, 0.006, 0.35, 4, 1), M(x, h - 0.37, z));
    k.box('iron', 0.16, 0.03, 0.16, x, h - 0.55, z);
    k.box('glow', 0.1, 0.16, 0.1, x, h - 0.65, z);
    k.box('iron', 0.16, 0.03, 0.16, x, h - 0.75, z);
  }
  k.points.counter = new THREE.Vector3(0, 0, counterZ + 1.15);
  k.points.keeper = new THREE.Vector3(0, 0, counterZ - 0.95);
  k.points.door = new THREE.Vector3(0, 0, d / 2 - 1.0);
  return k;
}

/** avental de couro do armeiro (referencial do osso do peito: +Z à frente, +Y para cima) */
export function leatherApron(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x4f3d2b, roughness: 0.82, side: THREE.DoubleSide });
  const part = (r: number, h: number, arc: number, y: number, sx: number, sz: number, tone = 1) => {
    const c = new THREE.CylinderGeometry(r, r * 1.04, h, 12, 3, true, -arc / 2, arc);
    c.scale(sx, 1, sz);
    const m = new THREE.Mesh(c, tone === 1 ? mat : Object.assign(mat.clone(), { color: mat.color.clone().multiplyScalar(tone) }));
    m.position.y = y;
    m.castShadow = true;
    g.add(m);
    return m;
  };
  // peitilho, saia até acima dos joelhos, cinto e alça do pescoço (à frente da túnica: o osso do peito fica
  // perto das costas, então o couro é deslocado para a frente e alargado para não sumir dentro do tronco)
  part(0.2, 0.3, 1.25, -0.02, 0.9, 0.95).position.z = 0.05;
  part(0.215, 0.62, 2.3, -0.47, 0.95, 1.0).position.z = 0.05;
  part(0.218, 0.05, Math.PI * 2, -0.18, 0.95, 1.0, 0.7).position.z = 0.04;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 5, 14, Math.PI), mat);
  strap.position.set(0, 0.12, 0.06);
  strap.rotation.x = -0.5;
  g.add(strap);
  return g;
}
