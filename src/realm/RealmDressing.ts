import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { REALM } from '../world/FalconRealm';
import { FACTIONS, SHIP_SPECS } from '../naval/ShipTypes';
import { buildShip } from '../naval/ShipBuilder';
import { patchMaterial } from '../render/Materials';
import type { Game } from '../core/Game';
import type { WorldMap } from '../world/WorldMap';

/**
 * Cenografia do Reino do Falcão (peças únicas, fora das camadas instanciadas):
 * - lanterna do farol (vidro aceso + halo que pulsa de leve, visível de longe);
 * - nau em construção no carreiro dos estaleiros reais: casco no berço inclinado para a água, só os
 *   mastros reais (sem velas nem cordame), andaimes dos dois lados e um guindaste de madeira.
 */
export class RealmDressing {
  readonly group = new THREE.Group();
  private halo!: THREE.Sprite;
  private t = 0;
  /** carreiro: posição da quilha (meio do casco) e rumo da proa (terra adentro) */
  slip = { x: 0, z: 0, h: 0, y: 0 };

  constructor(private g: Game) {
    this.group.name = 'realm.cenografia';
  }

  build(lamp: THREE.Vector3) {
    this.lantern(lamp);
    this.slipway();
    this.g.scene.add(this.group);
  }

  // ------------------------------------------------------------------ farol
  private lantern(p: THREE.Vector3) {
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 2.2, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.8), toneMapped: false }),
    );
    glass.position.copy(p).setY(p.y + 0.4);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.8, 10), patchMaterial(new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.6 }), {}));
    cap.position.copy(p).setY(p.y + 2.4);
    // halo: gradiente radial em textura de canvas (mistura aditiva, sem névoa: lê de longe)
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,226,170,1)');
    gr.addColorStop(0.25, 'rgba(255,190,110,0.55)');
    gr.addColorStop(1, 'rgba(255,170,90,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    this.halo.position.copy(glass.position);
    this.halo.scale.setScalar(16);
    this.group.add(glass, cap, this.halo);
  }

  // ------------------------------------------------------------------ carreiro com a nau em obras
  /** carreiro reservado na montagem do mapa (`reserveSlip`) */
  findSlip(): { x: number; z: number; h: number; r: number } | null {
    return SLIP;
  }

  private slipway() {
    const g = this.g, w = g.world;
    const best = this.findSlip();
    if (!best) return;
    const sp = SHIP_SPECS.nau;
    const a = best.h, x = best.x, z = best.z;
    const ground = Math.max(w.heightAt(x, z), 0.4);
    const model = buildShip(sp, FACTIONS.kingdom, g.naval.mats);
    model.sails.visible = false;
    model.detail.visible = false;
    for (const o of model.group.children) if ((o as THREE.Mesh).isMesh && /bandeira|flag/i.test(o.name)) o.visible = false;
    const root = new THREE.Group();
    root.position.set(x, ground + sp.draft + 1.3, z);
    root.rotation.order = 'YXZ';
    root.rotation.y = a; // proa (+z local) para terra adentro
    root.rotation.x = -0.06; // berço inclinado: a popa desce para a água
    root.add(model.group);
    this.group.add(root);
    this.slip = { x, z, h: a, y: root.position.y };
    // berço, escoras, andaimes e guindaste (madeira bruta), numa malha só
    const parts: THREE.BufferGeometry[] = [];
    const beam = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, t = 0.22) => {
      const A = new THREE.Vector3(ax, ay, az), B = new THREE.Vector3(bx, by, bz);
      const L = A.distanceTo(B);
      const geo = new THREE.BoxGeometry(t, t, L);
      geo.lookAt(B.clone().sub(A));
      geo.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
      parts.push(geo);
    };
    const L = sp.length, hb = sp.beam / 2 + 1.6, top = sp.draft + 1.3 + 5.5;
    // trilhos do carreiro até a água
    for (const s of [-1.6, 1.6]) beam(s, -sp.draft - 0.9, -L * 0.75, s, -sp.draft - 0.9, L * 0.55, 0.45);
    for (let k = -L * 0.45; k <= L * 0.45; k += L / 6) {
      // escoras do berço
      for (const s of [-1, 1]) beam(s * 0.6, -sp.draft - 0.9, k, s * (sp.beam * 0.42), -sp.draft * 0.25, k, 0.26);
      // postes do andaime
      for (const s of [-1, 1]) beam(s * hb, -sp.draft - 1.2, k, s * hb, top - sp.draft, k, 0.24);
    }
    for (const s of [-1, 1])
      for (let lv = 0; lv < 3; lv++) {
        const y = -sp.draft + 0.6 + lv * 2.2;
        beam(s * hb, y, -L * 0.45, s * hb, y, L * 0.45, 0.2); // travessas
        beam(s * (hb - 0.6), y - 0.12, -L * 0.45, s * (hb - 0.6), y - 0.12, L * 0.45, 0.14); // tábuas
      }
    // guindaste (mastro e lança) do lado de terra
    beam(hb + 5, -sp.draft - 1.2, L * 0.1, hb + 5, top + 8, L * 0.1, 0.45);
    beam(hb + 5, top + 6, L * 0.1, 0.8, top + 9, L * 0.1, 0.32);
    beam(hb + 5, top + 8, L * 0.1, 0.8, top + 9, L * 0.1, 0.12);
    const geo = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    const wood = new THREE.Mesh(geo, patchMaterial(new THREE.MeshStandardMaterial({ color: 0x7a6248, roughness: 0.92 }), {}));
    wood.castShadow = true;
    root.add(wood);
    // ninguém atravessa o casco nem o andaime
    g.nav.orect(x, z, hb + 1, L * 0.5 + 1, a, 1);
  }

  update(dt: number) {
    this.t += dt;
    const k = 1 + Math.sin(this.t * 2.1) * 0.06 + Math.sin(this.t * 7.3) * 0.03;
    this.halo.scale.setScalar(16 * k);
  }
}



/** carreiro escolhido na montagem do mapa (antes da vegetação, que o deixa livre) */
let SLIP: { x: number; z: number; h: number; r: number } | null = null;

/**
 * Escolhe o carreiro da nau e o reserva no mapa (sem árvores, folhiço nem casas). Chamado antes da
 * vegetação; determinístico (só o relevo).
 */
export function reserveSlip(w: WorldMap) {
  SLIP = pickSlip(w);
  if (!SLIP) return;
  const R = w.reserved, S = SLIP;
  for (let j = 0; j < R.sizeZ; j++) {
    const z = R.coordZ(j);
    if (Math.abs(z - S.z) > S.r + 4) continue;
    for (let i = 0; i < R.sizeX; i++) {
      const x = R.coordX(i);
      const d = Math.hypot(x - S.x, z - S.z);
      if (d < S.r + 4) R.data[R.index(i, j)] = Math.max(R.data[R.index(i, j)], 1 - Math.max(0, (d - S.r) / 4));
    }
  }
}

/**
 * Margem da enseada dos estaleiros voltada para a baía (à direita de quem chega), com a metade de terra
 * do casco toda em chão firme e pouco inclinado e a popa sobre água funda — nunca sobre canal ou estrada.
 */
function pickSlip(w: WorldMap): { x: number; z: number; h: number; r: number } | null {
  {
    const C = REALM.cove, sp = SHIP_SPECS.nau, L = sp.length, hb = sp.beam / 2 + 3;
    const aim = Math.atan2(0 - C.x, 120 - C.z);
    let best: { x: number; z: number; h: number; r: number; score: number } | null = null;
    for (let da = -1.4; da <= 1.4; da += 0.07) {
      const a = aim + da, sx = Math.sin(a), sz = Math.cos(a), px = sz, pz = -sx;
      // linha da margem: primeiro ponto de terra firme saindo do centro da enseada
      let r0 = -1;
      for (let r = C.r * 0.5; r < C.r + 40; r += 1)
        if (w.heightAt(C.x + sx * r, C.z + sz * r) > 0.6) {
          r0 = r;
          break;
        }
      if (r0 < 0) continue;
      let ok = true, slope = 0;
      for (let t = 2; t <= L * 0.8 && ok; t += 2)
        for (const o of [-hb, 0, hb]) {
          const x = C.x + sx * (r0 + t) + px * o, z = C.z + sz * (r0 + t) + pz * o;
          if (w.heightAt(x, z) < 0.6 || w.path.sample(x, z) > 0.3 || w.bridgeAt(x, z) !== null) ok = false;
          slope = Math.max(slope, w.slopeAt(x, z));
        }
      for (let t = 6; t <= L * 0.3 && ok; t += 2) if (w.waterDepth(C.x + sx * (r0 - t), C.z + sz * (r0 - t)) < 1.5) ok = false;
      if (!ok || slope > 0.4) continue;
      const score = Math.cos(da) * 2 - slope * 3;
      if (!best || score > best.score) {
        const mr = r0 + L * 0.22;
        best = { x: C.x + sx * mr, z: C.z + sz * mr, h: a, r: L * 0.62 + hb, score };
      }
    }
    return best;
  }
}