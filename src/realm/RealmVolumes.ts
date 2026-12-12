import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { InstancedLayer } from '../render/InstancedLayer';
import type { ChunkGrid } from '../render/InstancedLayer';
import { patchMaterial } from '../render/Materials';
import { MAP } from '../world/MapConfig';
import { REALM, polyProj } from '../world/FalconRealm';
import type { WorldMap } from '../world/WorldMap';
import type { NavGrid } from '../game/NavGrid';
import type { NavalNav } from '../naval/NavalNav';
import { RNG } from '../utils/random';

/**
 * Reino do Falcão — primeira passada: volumes simples (caixas e prismas) para validar o relevo, as
 * rotas a pé e de barco antes do acabamento. Cada volume ocupa a grade de navegação pela sua
 * planta real (nunca atravessável); pontes têm tabuleiro para quem anda e vão livre para quem navega.
 */

/** tipo de volume: cor-base e proporções */
type Kind = 'casa' | 'sobrado' | 'palafita' | 'armazem' | 'alfandega' | 'torre' | 'muralha' | 'palacio' | 'farol' | 'campanario' | 'galpao' | 'cais';

interface Box {
  kind: Kind;
  x: number;
  z: number;
  y: number;
  yaw: number;
  w: number;
  d: number;
  h: number;
  /** telhado (altura da cumeeira acima das paredes); 0 = terraço/ameias */
  roof: number;
}

const COLORS: Record<Kind, [number, number]> = {
  // [paredes, telhado] — pedra cinza, reboco, madeira escura, ardósia
  casa: [0xd8d0c0, 0x4a4f56],
  sobrado: [0xcfc6b2, 0x40454c],
  palafita: [0x6a5440, 0x5c5a4a],
  armazem: [0x8d8a84, 0x43474d],
  alfandega: [0x9d9a92, 0x3c4148],
  torre: [0x7e7c78, 0x3a3e44],
  muralha: [0x77756f, 0x77756f],
  palacio: [0x8f8d87, 0x353a41],
  farol: [0xc9c3b6, 0x2f3338],
  campanario: [0x8a8780, 0x6b5a3a],
  galpao: [0x5c4a3a, 0x4d4a42],
  cais: [0x6f6d68, 0x6f6d68],
};

export class RealmVolumes {
  readonly group = new THREE.Group();
  readonly layers: InstancedLayer[] = [];
  readonly boxes: Box[] = [];
  /** retângulos ocupados (colisão dos edifícios, para o toque e as tropas) */
  readonly rects: { cx: number; cz: number; hw: number; hd: number; yaw: number }[] = [];
  /** postos do campanário e do farol (luz, sino) */
  bell = new THREE.Vector3();
  lamp = new THREE.Vector3();

  constructor(
    private world: WorldMap,
    private grid: ChunkGrid,
    private nav: NavGrid,
    private naval: NavalNav,
  ) {
    this.group.name = 'reino-do-falcao';
  }

  build() {
    const rng = new RNG(MAP.seed + 3300);
    this.landmarks();
    this.town(rng);
    this.layer();
    this.bridges();
    // colisão: planta de cada volume (pontes ficam livres por cima)
    for (const b of this.boxes) {
      if (b.kind === 'cais') continue;
      this.nav.orect(b.x, b.z, b.w / 2 + 0.3, b.d / 2 + 0.3, b.yaw, 1);
      this.rects.push({ cx: b.x, cz: b.z, hw: b.w / 2, hd: b.d / 2, yaw: b.yaw });
    }
  }

  private add(kind: Kind, x: number, z: number, yaw: number, w: number, d: number, h: number, roof = 0, y?: number) {
    this.boxes.push({ kind, x, z, yaw, w, d, h, roof, y: y ?? this.minGround(x, z, yaw, w, d) });
  }
  /** chão mais baixo sob a planta (a base nunca flutua) */
  private minGround(x: number, z: number, yaw: number, w: number, d: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let m = 1e9;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
      const lx = (a * w) / 2, lz = (b * d) / 2;
      m = Math.min(m, this.world.heightAt(x + lx * c + lz * s, z - lx * s + lz * c));
    }
    return m;
  }

  // ------------------------------------------------------------------ marcos (cidadela, farol, campanário, porto)
  private landmarks() {
    const R = REALM, C = R.citadel, G = C.gate;
    // muralha da cidadela em degraus: anel de lanços na borda do topo + patamar do portão
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const r = C.r * 0.86;
      const x0 = C.x + Math.sin(a0) * r, z0 = C.z + Math.cos(a0) * r / 0.92;
      const x1 = C.x + Math.sin(a1) * r, z1 = C.z + Math.cos(a1) * r / 0.92;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      // o lanço do sul vira a casa do portão
      if (Math.abs(Math.atan2(mx - C.x, mz - C.z)) < 0.2) continue;
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.6;
      this.add('muralha', mx, mz, Math.atan2(x1 - x0, z1 - z0), 2.4, len, 7.5);
      if (i % 3 === 0) this.add('torre', x0, z0, a0, 6, 6, 11, 3.5);
    }
    // portão e torres do portão (sobre o patamar do sul)
    this.add('torre', G.x - 8, G.z - 7, 0, 7, 7, 13, 4);
    this.add('torre', G.x + 8, G.z - 7, 0, 7, 7, 13, 4);
    this.add('muralha', G.x, G.z - 9, Math.PI / 2, 2.6, 9, 9.5);
    // muralha em degraus que sobe do patamar do portão ao topo
    for (let k = 0; k < 4; k++) {
      const t = (k + 1) / 5;
      const z = lerp(G.z - 12, C.z + C.r * 0.8, t);
      this.add('muralha', G.x - 14 - k * 2, z, 0.25, 2.4, 10, 7);
      this.add('muralha', G.x + 14 + k * 2, z, -0.25, 2.4, 10, 7);
    }
    // palácio de ardósia e torre quadrada de menagem
    this.add('palacio', C.x - 6, C.z + 4, 0, 30, 16, 14, 8);
    this.add('palacio', C.x + 14, C.z - 12, Math.PI / 2, 22, 12, 12, 7);
    this.add('torre', C.x + 18, C.z + 14, 0, 11, 11, 30, 7);
    // farol no promontório leste
    const L = R.lighthouse;
    this.add('farol', L.x, L.z, 0, 6, 6, 22, 3);
    this.lamp.set(L.x, this.world.heightAt(L.x, L.z) + 23, L.z);
    // campanário na praça
    const B = R.square.bell;
    this.add('campanario', B.x, B.z, 0.2, 7, 7, 26, 6);
    this.bell.set(B.x, R.square.h + 20, B.z);
    // porto externo: alfândega e armazéns de frente para o cais
    const Q = R.quay;
    this.add('alfandega', -64, Q.z - 30, 0, 18, 12, 11, 6);
    for (let i = 0; i < 4; i++) this.add('armazem', 28 + i * 0 + (i % 2) * 22, Q.z - 22 - Math.floor(i / 2) * 18, 0, 18, 12, 9, 5);
    // estaleiros reais: galpões e carreiras junto à enseada
    const Y = R.cove;
    for (let i = 0; i < 3; i++) this.add('galpao', Y.x - 24 + i * 22, Y.z - Y.r - 16, 0, 16, 26, 8, 5);
    this.add('galpao', Y.x + Y.r + 10, Y.z - 30, Math.PI / 2, 14, 22, 7, 4);
    this.add('torre', Y.x + 40, Y.z + 36, 0.4, 4, 4, 14, 1.5);
  }

  // ------------------------------------------------------------------ casario (cidade, porto, estaleiro, palafitas)
  private town(rng: RNG) {
    const W = this.world, R = REALM;
    const taken: { x: number; z: number; r: number }[] = this.boxes.map((b) => ({ x: b.x, z: b.z, r: Math.max(b.w, b.d) * 0.6 }));
    const free = (x: number, z: number, r: number) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
    const nearRoad = (x: number, z: number) => {
      let best = { d: 1e9, yaw: 0 };
      for (const r of R.roads) {
        const p = polyProj(r.pts, x, z);
        if (p.d < best.d) {
          // fachada de frente para a rua: rumo do trecho mais próximo
          let a = 0;
          for (let i = 0, acc = 0; i < r.pts.length - 1; i++) {
            const L = Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]);
            if (p.s <= acc + L) {
              a = Math.atan2(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]);
              break;
            }
            acc += L;
          }
          best = { d: p.d - r.w / 2, yaw: a };
        }
      }
      return best;
    };
    const step = 9;
    for (let z = -330; z < 60; z += step)
      for (let x = -280; x < 280; x += step) {
        const px = x + (rng.next() - 0.5) * 5, pz = z + (rng.next() - 0.5) * 5;
        const urb = W.village.sample(px, pz);
        const roll = rng.next(), wv = 6 + rng.next() * 5, dv = 6 + rng.next() * 4, hv = rng.next();
        if (urb < 0.55) continue;
        const ld = W.lakeDistance.sample(px, pz);
        const vill = Math.hypot(px - R.village.x, pz - R.village.z) < R.village.r * 1.2;
        const yard = Math.hypot(px - R.yard.x, pz - R.yard.z) < R.yard.r;
        if (W.path.sample(px, pz) > 0.2 || W.bridgeAt(px, pz) !== null) continue;
        if (Math.hypot(px - R.square.x, pz - R.square.z) < R.square.r + 4) continue;
        if (Math.hypot(px - R.landing.x, pz - R.landing.z) < R.landing.r + 6) continue;
        if (Math.hypot(px - R.citadel.x, (pz - R.citadel.z) * 0.92) < R.citadel.r + 14) continue;
        if (yard && roll < 0.55) continue;
        const road = nearRoad(px, pz);
        if (vill) {
          // palafitas: casas leves sobre estacas, na beira d'água e no lodo
          if (ld < -6 || ld > 14 || roll < 0.25) continue;
          const w = 5 + hv * 2, d = 4.5 + rng.next() * 1.5;
          if (!free(px, pz, 4)) continue;
          const y = Math.max(W.heightAt(px, pz), 0) + 1.6;
          this.add('palafita', px, pz, road.yaw + (rng.next() - 0.5) * 0.4, w, d, 3.2, 2.2, y);
          taken.push({ x: px, z: pz, r: 4 });
          continue;
        }
        if (ld < 4 || W.slopeAt(px, pz) > 0.3 || roll < 0.18) continue;
        const r = Math.max(wv, dv) * 0.55;
        if (!free(px, pz, r)) continue;
        // fachada recuada da rua; casas altas e estreitas no centro, baixas no porto
        const tall = pz < -80 && !yard;
        const kind: Kind = yard ? 'galpao' : tall && hv > 0.4 ? 'sobrado' : 'casa';
        const h = kind === 'sobrado' ? 9 + rng.next() * 4 : kind === 'galpao' ? 6 : 5.5 + rng.next() * 2.5;
        this.add(kind, px, pz, road.d < 12 ? road.yaw : rng.next() * Math.PI, wv, dv, h, 3 + rng.next() * 2);
        taken.push({ x: px, z: pz, r });
      }
  }

  // ------------------------------------------------------------------ malhas instanciadas
  private layer() {
    const body = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    // telhado: prisma de duas águas (cumeeira ao longo de z), base em y = 0
    const roofG = new THREE.BufferGeometry();
    {
      const v = [-0.55, 0, -0.55, 0.55, 0, -0.55, 0, 1, -0.55, -0.55, 0, 0.55, 0, 1, 0.55, 0.55, 0, 0.55];
      const idx = [0, 2, 1, 3, 5, 4, 0, 3, 4, 0, 4, 2, 1, 2, 4, 1, 4, 5, 0, 1, 5, 0, 5, 3];
      roofG.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      roofG.setIndex(idx);
      roofG.computeVertexNormals();
    }
    const wallMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), {});
    const roofMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }), {});
    const walls = new InstancedLayer('rf.paredes', [{ parts: [{ geometry: body, material: wallMat }], maxDistance: 2400 }], this.grid, { castShadow: true, receiveShadow: true, useColor: true });
    const roofs = new InstancedLayer('rf.telhados', [{ parts: [{ geometry: roofG, material: roofMat }], maxDistance: 2400 }], this.grid, { castShadow: true, receiveShadow: true, useColor: true });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const col = new THREE.Color();
    for (const b of this.boxes) {
      q.setFromAxisAngle(_Y, b.yaw);
      // palafita: estacas até o fundo (a caixa desce até o chão)
      const base = b.kind === 'palafita' ? Math.min(b.y - 1.6, this.world.heightAt(b.x, b.z)) : b.y - 0.6;
      const top = b.y + b.h;
      const [cw, cr] = COLORS[b.kind];
      p.set(b.x, base, b.z);
      s.set(b.w, top - base, b.d);
      walls.add(m.compose(p, q, s), col.setHex(cw).offsetHSL(0, 0, (hash(b.x, b.z) - 0.5) * 0.08));
      if (b.roof > 0) {
        p.set(b.x, top, b.z);
        s.set(b.w, b.roof, b.d);
        roofs.add(m.compose(p, q, s), col.setHex(cr).offsetHSL(0, 0, (hash(b.z, b.x) - 0.5) * 0.06));
      }
    }
    for (const l of [walls, roofs]) {
      l.finalize();
      this.layers.push(l);
      this.group.add(l.group);
    }
  }

  // ------------------------------------------------------------------ pontes
  private bridges() {
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x8a867e, roughness: 0.9 }), {});
    const wood = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.9 }), {});
    const geos: THREE.BufferGeometry[] = [], woods: THREE.BufferGeometry[] = [];
    for (const b of REALM.bridges) {
      const [ax, az] = b.a, [bx, bz] = b.b;
      const L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
      const N = Math.max(2, Math.round(L / 2));
      // tabuleiro em segmentos (arco suave entre as cabeceiras), parapeitos
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N, tm = (t0 + t1) / 2;
        const hy = lerp(b.ha, b.hb, tm) + Math.sin(tm * Math.PI) * (b.kind === 'madeira' ? 0.1 : 0.35);
        const g = new THREE.BoxGeometry(b.hw * 2 + 0.6, 0.5, L / N + 0.02).translate(0, hy - 0.25, 0);
        g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw)).translate(lerp(ax, bx, tm), 0, lerp(az, bz, tm));
        (b.kind === 'madeira' ? woods : geos).push(g.toNonIndexed());
        for (const side of [-1, 1]) {
          const r = new THREE.BoxGeometry(0.35, b.kind === 'madeira' ? 0.9 : 1.0, L / N + 0.02).translate(side * (b.hw + 0.15), hy + 0.45, 0);
          r.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw)).translate(lerp(ax, bx, tm), 0, lerp(az, bz, tm));
          (b.kind === 'madeira' ? woods : geos).push(r.toNonIndexed());
        }
      }
      // pilares nos terços (arcos baixos: vão livre de ~2 m sobre a maré média)
      for (const t of b.kind === 'monumental' ? [0.2, 0.4, 0.6, 0.8] : [0.5]) {
        if (b.kind !== 'monumental' && L < 14) continue;
        const x = lerp(ax, bx, t), z = lerp(az, bz, t), h = lerp(b.ha, b.hb, t);
        const ground = Math.min(-0.5, this.world.heightAt(x, z));
        const g = new THREE.BoxGeometry(b.hw * 2 + 0.8, h - ground - 0.4, 1.6).translate(0, (h - 0.4 + ground) / 2, 0);
        g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw)).translate(x, 0, z);
        (b.kind === 'madeira' ? woods : geos).push(g.toNonIndexed());
      }
      // vão livre para os barcos: face de baixo do tabuleiro (absoluta; a maré é descontada na navegação)
      this.naval.bridgeCeil(ax, az, bx, bz, b.hw + 1, Math.min(b.ha, b.hb) - 0.55);
    }
    for (const [list, m] of [[geos, mat], [woods, wood]] as const) {
      if (!list.length) continue;
      const g = mergeGeometries(list as THREE.BufferGeometry[])!;
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }
}

const _Y = new THREE.Vector3(0, 1, 0);
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
function hash(x: number, z: number) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
