import * as THREE from 'three';
import { Kit, makeBuildingMaterials } from './BuildingModels';
import { tube } from './GeoKit';
import type { CastleTextures } from './Castle';
import { bridgeCamber, type WorldMap } from '../world/WorldMap';
import { hash2 } from '../utils/random';

/**
 * Pontes de madeira das trilhas (`WorldMap.bridges`, detectadas onde a trilha cruza a água):
 * cabeceiras de troncos meio enterrados no aterro, cavaletes de estacas fincadas no leito com
 * travessa e mão-francesa, três longarinas, tabuado transversal com tábuas de comprimento e
 * folga irregulares, guarda-corpo de pau roliço. Mesmos materiais dos edifícios (textura de
 * madeira com UV métrica), ≈ 2 malhas por ponte. O tabuleiro coincide com `WorldMap.bridgeAt`.
 */
export function createBridges(world: WorldMap, tex: CastleTextures): THREE.Group {
  const root = new THREE.Group();
  root.name = 'pontes';
  world.bridges.forEach((b, bi) => {
    const dx = b.bx - b.ax, dz = b.bz - b.az;
    const L = Math.hypot(dx, dz);
    const ry = Math.atan2(dx, dz);
    // eixo local: z ao longo do vão (0 → L), x atravessado
    const ux = Math.cos(ry), uz = -Math.sin(ry);
    const fx = dx / L, fz = dz / L;
    const worldOf = (x: number, z: number) => [b.ax + ux * x + fx * z, b.az + uz * x + fz * z] as const;
    const groundAt = (x: number, z: number) => {
      const [wx, wz] = worldOf(x, z);
      return world.heightAt(wx, wz);
    };
    const deckY = (z: number) => {
      const t = Math.max(0, Math.min(1, z / L));
      return b.ha + (b.hb - b.ha) * t + bridgeCamber(b, t);
    };
    const slope = (z: number) => (deckY(z + 0.25) - deckY(z - 0.25)) / 0.5;
    const k = new Kit();
    const hw = b.hw + 0.12;
    const rnd = (i: number, j: number) => hash2(i + bi * 131, j + 17);
    const plankT = 0.07;
    // tabuleiro: o topo das tábuas fica no nível de `bridgeAt` (+1 cm)
    const top = (z: number) => deckY(z) + 0.01;

    // ---- longarinas (troncos falquejados), em lanços de ~2 m acompanhando o arqueamento
    const beamH = 0.24;
    for (const x of [-hw + 0.28, 0, hw - 0.28]) {
      const n = Math.max(2, Math.ceil((L + 1.2) / 2));
      for (let i = 0; i < n; i++) {
        const z0 = -0.6 + ((L + 1.2) * i) / n, z1 = -0.6 + ((L + 1.2) * (i + 1)) / n;
        const zc = (z0 + z1) / 2;
        const len = Math.hypot(z1 - z0, deckY(z1) - deckY(z0)) + 0.08;
        k.box('timber', 0.22, beamH, len, x, top(zc) - plankT - beamH / 2, zc, 0, -Math.atan(slope(zc)));
      }
    }
    // ---- tábuas transversais: largura, comprimento, folga e leve desalinhamento irregulares
    for (let z = -0.55, i = 0; z < L + 0.55; i++) {
      const w = 0.24 + rnd(i, 1) * 0.08;
      const zc = z + w / 2;
      const len = hw * 2 + 0.1 + rnd(i, 2) * 0.22;
      const off = (rnd(i, 3) - 0.5) * 0.14;
      k.box('wood', len, plankT, w, off, top(zc) - plankT / 2 - rnd(i, 4) * 0.012, zc, (rnd(i, 5) - 0.5) * 0.025, -Math.atan(slope(zc)));
      z += w + 0.012 + rnd(i, 6) * 0.02;
    }
    // ---- cabeceiras: troncos atravessados meio enterrados no aterro
    for (const z of [-0.45, L + 0.45]) {
      const y = top(Math.max(0, Math.min(L, z))) - plankT - beamH - 0.05;
      k.add('timber', tube(0.17, 0.19, hw * 2 + 0.8, 8, 1, false), mat(0, y, z, 0, 0, Math.PI / 2));
      k.add('timber', tube(0.15, 0.17, hw * 2 + 0.6, 8, 1, false), mat(0, y - 0.22, z + (z < 1 ? -0.3 : 0.3), 0, 0, Math.PI / 2));
    }
    // ---- cavaletes: estacas no leito a cada ~4 m (vãos curtos: um no meio)
    const nb = Math.max(1, Math.round(L / 4.2) - 1);
    for (let i = 1; i <= nb; i++) {
      const z = (L * i) / (nb + 1);
      const capY = top(z) - plankT - beamH - 0.1;
      k.box('timber', hw * 2 + 0.55, 0.2, 0.24, 0, capY, z);
      let lowest = capY;
      for (const s of [-1, 1]) {
        const x = s * (hw - 0.05);
        const g = groundAt(x, z);
        const bot = Math.min(g - 0.5, capY - 0.8);
        lowest = Math.min(lowest, bot);
        const hgt = capY - bot;
        k.add('timber', tube(0.12, 0.14, hgt, 8, 1), mat(x, bot + hgt / 2, z));
      }
      // mão-francesa em X (só se houver altura)
      const span = capY - Math.max(lowest + 0.5, Math.min(groundAt(0, z), capY - 0.6));
      if (span > 0.45) {
        const yc = capY - 0.1 - span / 2;
        const d = Math.hypot(hw * 2 - 0.2, span);
        const a = Math.atan2(span, hw * 2 - 0.2);
        k.box('timber', d, 0.1, 0.08, 0, yc, z + 0.17, 0, 0, a);
        k.box('timber', d, 0.1, 0.08, 0, yc, z - 0.17, 0, 0, -a);
      }
    }
    // ---- guarda-corpo: postes a cada ~2 m, corrimão e travessa intermediária
    const np = Math.max(2, Math.round(L / 2));
    for (const s of [-1, 1]) {
      const x = s * (hw + 0.04);
      for (let i = 0; i <= np; i++) {
        const z = (L * i) / np;
        const y0 = top(z) - plankT - beamH;
        const ph = 1.18 + beamH + plankT;
        k.add('timber', tube(0.065, 0.075, ph, 7, 1, false), mat(x, y0 + ph / 2, z));
      }
      for (let i = 0; i < np; i++) {
        const z0 = (L * i) / np, z1 = (L * (i + 1)) / np, zc = (z0 + z1) / 2;
        const len = Math.hypot(z1 - z0, deckY(z1) - deckY(z0)) + 0.14;
        const rx = Math.PI / 2 - Math.atan(slope(zc));
        k.add('timber', tube(0.05, 0.05, len, 6, 1), mat(x, top(zc) + 1.05, zc, 0, rx));
        k.add('timber', tube(0.035, 0.04, len, 6, 1), mat(x, top(zc) + 0.55, zc, 0, rx));
      }
    }
    const mats = makeBuildingMaterials(tex, { value: 1e4 }, b.wl - 0.6);
    const g = k.build(mats, true);
    g.position.set(b.ax, 0, b.az);
    g.rotation.y = ry;
    g.name = 'ponte';
    root.add(g);
  });
  return root;
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
/** posição + giro (x, y, z) */
function mat(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
}
