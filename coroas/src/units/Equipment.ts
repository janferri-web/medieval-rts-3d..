import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchMaterial } from '../render/Materials';

/**
 * Ferramentas, armas, elmos e cargas — geometria procedural com materiais compartilhados.
 * Convenção: o cabo/empunhadura fica ao longo de +Y, com a origem na posição da mão principal.
 */
export type ToolKind =
  | 'axe' | 'pickaxe' | 'shovel' | 'sword' | 'spear' | 'shield' | 'helmetNasal' | 'helmetKettle' | 'basket' | 'bucket' | 'logs' | 'scabbard' | 'quiver' | 'hoe' | 'sickle' | 'staff' | 'shears' | 'hammer'
  // arco 1: armas da tribo, espada ancestral de Tharok e equipamentos dos Ventos (aço, prata e Aeralita)
  | 'barbSword' | 'tharokSword' | 'roundShield' | 'helmetSpangen' | 'windSword' | 'windShield'
  // heróis: espada ancestral de Kael (Herdeiro do Trovão)
  | 'kaelSword'
  // modo Guerreiro (Arven): espadas e escudos do armeiro — madeira, couro, ferro e aço, sem pintura
  | 'shortSword' | 'guardSword' | 'longSword' | 'woodShield' | 'oakShield' | 'ironShield'
  // A Coroa Cativa: escudo do falcão (malha do kit cc, registrada quando o kit carrega)
  | 'falconShield';

function canvasTex(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Materiais compartilhados (criados uma vez). */
export class EquipmentMaterials {
  readonly wood: THREE.MeshStandardMaterial;
  readonly darkWood: THREE.MeshStandardMaterial;
  readonly iron: THREE.MeshStandardMaterial;
  readonly steel: THREE.MeshStandardMaterial;
  readonly leather: THREE.MeshStandardMaterial;
  readonly wicker: THREE.MeshStandardMaterial;
  readonly shieldPaint: THREE.MeshStandardMaterial;
  readonly bark: THREE.MeshStandardMaterial;
  readonly silver: THREE.MeshStandardMaterial;
  readonly aeralite: THREE.MeshStandardMaterial;
  readonly fur: THREE.MeshStandardMaterial;
  readonly tribePaint: THREE.MeshStandardMaterial;

  constructor(barkMap: THREE.Texture, barkNormal: THREE.Texture, _kingdom: THREE.Color) {
    const woodTex = canvasTex(256, (ctx, s) => {
      ctx.fillStyle = '#8a6a48';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 90; i++) {
        const x = rnd() * s;
        ctx.strokeStyle = `rgba(${60 + rnd() * 40},${40 + rnd() * 25},${20 + rnd() * 15},${0.25 + rnd() * 0.35})`;
        ctx.lineWidth = 0.6 + rnd() * 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + rnd() * 8 - 4, s * 0.33, x + rnd() * 8 - 4, s * 0.66, x, s);
        ctx.stroke();
      }
    });
    const metalTex = canvasTex(128, (ctx, s) => {
      ctx.fillStyle = '#7d7d7f';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = `rgba(${rnd() < 0.15 ? '110,70,40' : '40,40,42'},${rnd() * 0.25})`;
        ctx.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 6, 1 + rnd() * 2);
      }
    });
    const wickerTex = canvasTex(256, (ctx, s) => {
      ctx.fillStyle = '#6e5634';
      ctx.fillRect(0, 0, s, s);
      const rows = 16;
      for (let r = 0; r < rows; r++)
        for (let k = 0; k < 16; k++) {
          const x = (k + (r % 2) * 0.5) * (s / 16);
          const y = r * (s / rows);
          const g = ctx.createLinearGradient(x, y, x, y + s / rows);
          g.addColorStop(0, '#5a4325');
          g.addColorStop(0.5, '#b08f5c');
          g.addColorStop(1, '#5a4325');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(x + s / 32, y + s / rows / 2, s / 34, s / rows / 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
    });
    // escudo coberto de couro (sem cores fortes): couro marrom manchado, borda escurecida e
    // costurada, pinheiro do reino só gravado a fogo (um tom mais escuro, discreto)
    const shieldTex = canvasTex(256, (ctx, s) => {
      ctx.fillStyle = '#6e4d32';
      ctx.fillRect(0, 0, s, s);
      // manchas e granulado do couro
      for (let i = 0; i < 260; i++) {
        const x = rnd() * s, y = rnd() * s, r = 4 + rnd() * 22;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        const d = rnd() < 0.55;
        g.addColorStop(0, d ? `rgba(45,28,16,${0.12 + rnd() * 0.12})` : `rgba(150,112,74,${0.08 + rnd() * 0.1})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 1400; i++) {
        ctx.fillStyle = `rgba(${rnd() < 0.5 ? '35,22,12' : '160,125,90'},${rnd() * 0.12})`;
        ctx.fillRect(rnd() * s, rnd() * s, 1, 1);
      }
      // borda gasta mais escura
      const v = ctx.createRadialGradient(s / 2, s / 2, s * 0.28, s / 2, s / 2, s * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(30,18,10,0.45)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, s, s);
      // costura ao longo da borda
      ctx.fillStyle = 'rgba(40,26,15,0.7)';
      for (let t = 0; t < s; t += 7) {
        for (const [x, y] of [[t, s * 0.05], [t, s * 0.95], [s * 0.05, t], [s * 0.95, t]]) ctx.fillRect(x, y, 3, 2);
      }
      // pinheiro gravado a fogo
      ctx.fillStyle = 'rgba(48,30,17,0.5)';
      const cx = s / 2;
      for (let t = 0; t < 4; t++) {
        const top = s * (0.2 + t * 0.13);
        const w = s * (0.1 + t * 0.05);
        ctx.beginPath();
        ctx.moveTo(cx, top);
        ctx.lineTo(cx - w, top + s * 0.17);
        ctx.lineTo(cx + w, top + s * 0.17);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillRect(cx - s * 0.025, s * 0.72, s * 0.05, s * 0.09);
      // arranhões
      ctx.strokeStyle = 'rgba(175,140,100,0.25)';
      for (let i = 0; i < 18; i++) {
        const x = rnd() * s, y = rnd() * s;
        ctx.lineWidth = 0.6 + rnd();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 40);
        ctx.stroke();
      }
    });
    // pelagem (tufos escuros e pontas claras) e tábuas pintadas dos escudos redondos da tribo
    const furTex = canvasTex(128, (ctx, s) => {
      ctx.fillStyle = '#5b4836';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 700; i++) {
        const x = rnd() * s, y = rnd() * s, l = 3 + rnd() * 9;
        ctx.strokeStyle = rnd() < 0.5 ? `rgba(30,22,16,${0.3 + rnd() * 0.4})` : `rgba(170,150,120,${0.2 + rnd() * 0.3})`;
        ctx.lineWidth = 0.6 + rnd();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rnd() - 0.5) * 3, y + l);
        ctx.stroke();
      }
    });
    const tribeTex = canvasTex(256, (ctx, s) => {
      ctx.fillStyle = '#9a7754';
      ctx.fillRect(0, 0, s, s);
      // tábuas
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = `rgba(40,28,18,${0.25 + rnd() * 0.2})`;
        ctx.fillRect((i * s) / 6, 0, 2, s);
      }
      // quartos pintados (ocre-vermelho e anil) e espiral central
      ctx.fillStyle = 'rgba(126,47,34,0.85)';
      ctx.beginPath();
      ctx.moveTo(s / 2, s / 2);
      ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI / 2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(s / 2, s / 2);
      ctx.arc(s / 2, s / 2, s / 2, Math.PI, Math.PI * 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(45,74,102,0.9)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 5; a += 0.1) {
        const r = 8 + a * 7;
        ctx.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
      }
      ctx.stroke();
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = `rgba(30,25,20,${rnd() * 0.25})`;
        ctx.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 5, 1 + rnd() * 3);
      }
    });
    const mk = (o: THREE.MeshStandardMaterialParameters) => patchMaterial(new THREE.MeshStandardMaterial(o), {}) as THREE.MeshStandardMaterial;
    this.silver = mk({ map: metalTex, roughness: 0.22, metalness: 0.9, color: 0xf2f4f8 });
    this.aeralite = mk({ roughness: 0.18, metalness: 0.55, color: 0x9cc8b0 });
    this.fur = mk({ map: furTex, roughness: 0.96 });
    this.tribePaint = mk({ map: tribeTex, roughness: 0.75 });
    this.wood = mk({ map: woodTex, roughness: 0.75, color: 0xffffff });
    this.darkWood = mk({ map: woodTex, roughness: 0.8, color: 0x8a7a6a });
    this.iron = mk({ map: metalTex, roughness: 0.55, metalness: 0.6, color: 0xb4b4b6 });
    this.steel = mk({ map: metalTex, roughness: 0.35, metalness: 0.75, color: 0xdadade });
    this.leather = mk({ color: 0x4a3324, roughness: 0.65 });
    this.wicker = mk({ map: wickerTex, roughness: 0.9 });
    this.shieldPaint = mk({ map: shieldTex, roughness: 0.7 });
    this.bark = mk({ map: barkMap, normalMap: barkNormal, roughness: 0.92 });
    this.bark.map = barkMap.clone();
    this.bark.map.repeat.set(0.5, 1);
    this.bark.map.needsUpdate = true;
    // atlas único: [cor] e [rugosidade(G)/metal(B)] por região
    const A = 1024;
    const regions: [THREE.MeshStandardMaterial, [number, number, number, number], number, number][] = [
      [this.wood, [0, 0, 0.5, 0.375], 0.75, 0],
      [this.silver, [0, 0.375, 0.125, 0.5], 0.22, 0.9],
      [this.aeralite, [0.125, 0.375, 0.25, 0.5], 0.18, 0.55],
      [this.fur, [0.25, 0.375, 0.375, 0.5], 0.96, 0],
      [this.tribePaint, [0.375, 0.375, 0.5, 0.5], 0.75, 0],
      [this.darkWood, [0, 0.5, 0.25, 0.75], 0.8, 0],
      [this.iron, [0.5, 0, 1, 0.25], 0.52, 0.65],
      [this.steel, [0.5, 0.25, 1, 0.5], 0.36, 0.8],
      [this.leather, [0.25, 0.5, 0.5, 0.75], 0.65, 0],
      [this.wicker, [0, 0.75, 0.25, 1], 0.9, 0],
      [this.shieldPaint, [0.5, 0.5, 1, 1], 0.7, 0],
      [this.bark, [0.25, 0.75, 0.5, 1], 0.92, 0],
    ];
    const col = document.createElement('canvas');
    col.width = col.height = A;
    const cx = col.getContext('2d')!;
    const orm = document.createElement('canvas');
    orm.width = orm.height = A;
    const ox = orm.getContext('2d')!;
    for (const [mat, r, rough, metal] of regions) {
      const x = r[0] * A, y = (1 - r[3]) * A, w = (r[2] - r[0]) * A, h = (r[3] - r[1]) * A;
      const img = mat.map?.image as CanvasImageSource | undefined;
      const tint = mat.color;
      const iw = (img as HTMLImageElement | undefined)?.width ?? 0;
      if (img && iw && mat === this.bark) cx.drawImage(img, 0, 0, iw / 2, (img as HTMLImageElement).height, x, y, w, h);
      else if (img && iw) cx.drawImage(img, x, y, w, h);
      else {
        cx.fillStyle = '#ffffff';
        cx.fillRect(x, y, w, h);
      }
      cx.globalCompositeOperation = 'multiply';
      cx.fillStyle = '#' + tint.getHexString();
      cx.fillRect(x, y, w, h);
      // metais: o albedo é a cor de reflexão (F0) — precisa ser claro para ler como aço/ferro
      const lift = mat === this.steel ? 0.5 : mat === this.iron ? 0.3 : mat === this.silver ? 0.35 : 0;
      if (lift > 0) {
        cx.globalCompositeOperation = 'screen';
        const l = Math.round(lift * 255);
        cx.fillStyle = `rgb(${l},${l},${l + 4})`;
        cx.fillRect(x, y, w, h);
      }
      cx.globalCompositeOperation = 'source-over';
      ox.fillStyle = `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;
      ox.fillRect(x, y, w, h);
      this.regions.set(mat, r);
    }
    const ct = new THREE.CanvasTexture(col);
    ct.colorSpace = THREE.SRGBColorSpace;
    ct.anisotropy = 4;
    const ot = new THREE.CanvasTexture(orm);
    this.atlas = mk({ map: ct, roughnessMap: ot, metalnessMap: ot, roughness: 1, metalness: 1 });
    this.atlas.side = THREE.DoubleSide;
  }
  readonly atlas: THREE.MeshStandardMaterial;
  private regions = new Map<THREE.Material, [number, number, number, number]>();
  regionOf(mat: THREE.Material): [number, number, number, number] {
    return this.regions.get(mat) ?? [0.5, 0, 1, 0.25];
  }
}

/** Grupo com várias malhas (um material por parte) — consolidado depois em uma malha só. */
function group(parts: [THREE.BufferGeometry, THREE.Material][]): THREE.Group {
  const g = new THREE.Group();
  for (const [geo, mat] of parts) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/**
 * Consolida as partes de um equipamento em UMA malha com o material de atlas compartilhado
 * (1 draw call por ferramenta). Cada parte tem suas UVs remapeadas para a região do seu material.
 */
function consolidate(g: THREE.Group, m: EquipmentMaterials): THREE.Group {
  const geos: THREE.BufferGeometry[] = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const region = m.regionOf(mesh.material as THREE.Material);
    const n = geo.getAttribute('position').count;
    const src = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
    let u0 = 0, u1 = 1, v0 = 0, v1 = 1;
    if (src) {
      u0 = v0 = 1e9;
      u1 = v1 = -1e9;
      for (let i = 0; i < n; i++) {
        u0 = Math.min(u0, src.getX(i));
        u1 = Math.max(u1, src.getX(i));
        v0 = Math.min(v0, src.getY(i));
        v1 = Math.max(v1, src.getY(i));
      }
    }
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const su = src ? (src.getX(i) - u0) / Math.max(1e-6, u1 - u0) : 0.5;
      const sv = src ? (src.getY(i) - v0) / Math.max(1e-6, v1 - v0) : 0.5;
      uv[i * 2] = region[0] + (region[2] - region[0]) * (0.02 + su * 0.96);
      uv[i * 2 + 1] = region[1] + (region[3] - region[1]) * (0.02 + sv * 0.96);
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geos.push(geo);
  });
  const merged = mergeGeometries(geos)!;
  const out = new THREE.Group();
  const mesh = new THREE.Mesh(merged, m.atlas);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  out.add(mesh);
  return out;
}

const cyl = (r0: number, r1: number, h: number, seg = 8, y = h / 2) => new THREE.CylinderGeometry(r1, r0, h, seg).translate(0, y, 0);

/** lâmina de espada: seção lenticular com bisel e sulco central (até ~2/3), estreitando até a ponta */
function swordBlade(y0: number, len: number, w: number, t: number): THREE.BufferGeometry {
  const R = 40;
  // seção (meia-largura 1, meia-espessura 1): fio, bisel, borda do sulco, fundo do sulco
  const sec = (fuller: number): [number, number][] => {
    const half: [number, number][] = [[1, 0], [0.72, 0.62], [0.3, 0.95], [0, 0.95 - 0.45 * fuller]];
    const top = [...half, ...half.slice(0, 3).reverse().map(([x, z]) => [-x, z] as [number, number])];
    return [...top, ...top.slice(1, -1).reverse().map(([x, z]) => [x, -z] as [number, number])];
  };
  const ring = (i: number): THREE.Vector3[] => {
    const u = i / R;
    const ww = w * (u < 0.82 ? 1 - 0.38 * u : (1 - 0.38 * 0.82) * Math.max(0.02, Math.cos(((u - 0.82) / 0.18) * Math.PI * 0.5)));
    const tt = t * (1 - 0.45 * u);
    const fuller = u < 0.62 ? 1 : Math.max(0, 1 - (u - 0.62) / 0.1);
    return sec(fuller).map(([x, z]) => new THREE.Vector3(x * ww, y0 + len * u, z * tt));
  };
  const pts: number[] = [];
  const push = (...v: THREE.Vector3[]) => v.forEach((p) => pts.push(p.x, p.y, p.z));
  let n = 0;
  for (let i = 0; i < R; i++) {
    const a = ring(i), b = ring(i + 1);
    n = a.length;
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      push(a[k], b[k], b[k2], a[k], b[k2], a[k2]);
    }
  }
  const tip = new THREE.Vector3(0, y0 + len + 0.006, 0), last = ring(R);
  for (let k = 0; k < n; k++) push(last[k], tip, last[(k + 1) % n]);
  // base fechada junto à guarda
  const first = ring(0), c0 = new THREE.Vector3(0, y0, 0);
  for (let k = 0; k < n; k++) push(first[(k + 1) % n], c0, first[k]);
  return facetGeometry(pts, y0, len, w);
}

/** triângulos soltos → geometria com normais por face voltadas para fora do eixo Y e UV métrica */
function facetGeometry(pts: number[], y0: number, len: number, w: number): THREE.BufferGeometry {
  for (let i = 0; i < pts.length; i += 9) {
    const ax = pts[i], ay = pts[i + 1], az = pts[i + 2];
    const e1 = [pts[i + 3] - ax, pts[i + 4] - ay, pts[i + 5] - az], e2 = [pts[i + 6] - ax, pts[i + 7] - ay, pts[i + 8] - az];
    const nx = e1[1] * e2[2] - e1[2] * e2[1], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const cx = (ax + pts[i + 3] + pts[i + 6]) / 3, cz = (az + pts[i + 5] + pts[i + 8]) / 3;
    if (nx * cx + nz * cz < 0) for (let c = 0; c < 3; c++) [pts[i + 3 + c], pts[i + 6 + c]] = [pts[i + 6 + c], pts[i + 3 + c]];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const uvs: number[] = [];
  for (let i = 0; i < pts.length; i += 3) uvs.push(0.5 + (pts[i] / (2 * w)) * 0.4 + pts[i + 2] * 4, (pts[i + 1] - y0) / len);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** lâmina de lança em folha: seção losangular (fios + nervura central), facetas nítidas */
function leafBlade(y0: number, len: number, w: number, t: number): THREE.BufferGeometry {
  const R = 28;
  const ring = (i: number): THREE.Vector3[] => {
    const u = i / R;
    // largura: sai do alvado, alarga até ~35% e afina em curva até a ponta
    const wu = u < 0.35 ? 0.45 + 0.55 * Math.sin((u / 0.35) * Math.PI * 0.5) : Math.pow(Math.cos(((u - 0.35) / 0.65) * Math.PI * 0.5), 0.85);
    const ww = Math.max(0.0008, w * wu * (u < 0.02 ? 0.4 : 1));
    const tt = Math.max(0.0006, t * (0.35 + 0.65 * (1 - u)) * (u < 0.35 ? 1 : 0.6 + 0.4 * wu));
    const y = y0 + len * u;
    return [new THREE.Vector3(ww, y, 0), new THREE.Vector3(0, y, tt), new THREE.Vector3(-ww, y, 0), new THREE.Vector3(0, y, -tt)];
  };
  const pts: number[] = [];
  const push = (...v: THREE.Vector3[]) => v.forEach((p) => pts.push(p.x, p.y, p.z));
  for (let i = 0; i < R; i++) {
    const a = ring(i), b = ring(i + 1);
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      push(a[k], b[k], b[k2], a[k], b[k2], a[k2]);
    }
  }
  const top = new THREE.Vector3(0, y0 + len + 0.004, 0);
  const last = ring(R);
  for (let k = 0; k < 4; k++) push(last[k], top, last[(k + 1) % 4]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  // UV métrica (como nas outras peças de aço): u na largura, v no comprimento
  const uvs: number[] = [];
  for (let i = 0; i < pts.length; i += 3) uvs.push(0.5 + pts[i] / (2 * w) * 0.4 + pts[i + 2] * 4, (pts[i + 1] - y0) / len);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  // garante normais para fora (a ordem dos vértices pode inverter conforme o lado)
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
  const idxFlip: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    if (n.getX(i) * cx + n.getZ(i) * cz < 0) idxFlip.push(i);
  }
  for (const i of idxFlip) {
    for (const a of [p, g.getAttribute('uv') as THREE.BufferAttribute]) {
      const sz = a.itemSize;
      for (let c = 0; c < sz; c++) {
        const t1 = a.array[(i + 1) * sz + c];
        (a.array as Float32Array)[(i + 1) * sz + c] = a.array[(i + 2) * sz + c];
        (a.array as Float32Array)[(i + 2) * sz + c] = t1;
      }
    }
  }
  g.computeVertexNormals();
  return g;
}

function axeHead(): THREE.BufferGeometry {
  // lâmina em forma de cunha com fio curvo
  const sh = new THREE.Shape();
  sh.moveTo(-0.025, 0.035);
  sh.lineTo(0.05, 0.03);
  sh.quadraticCurveTo(0.13, 0.075, 0.15, 0.08);
  sh.quadraticCurveTo(0.165, 0, 0.15, -0.085);
  sh.quadraticCurveTo(0.12, -0.06, 0.05, -0.03);
  sh.lineTo(-0.025, -0.035);
  sh.lineTo(-0.045, 0);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 1 });
  g.translate(0, 0, -0.011);
  // afina o fio
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const k = THREE.MathUtils.clamp((x - 0.02) / 0.13, 0, 1);
    p.setZ(i, p.getZ(i) * (1 - 0.85 * k));
  }
  g.computeVertexNormals();
  return g;
}

/** Cria a malha de um equipamento. Cabos ao longo de +Y, origem na mão principal. */
const EXTERNAL_TOOLS = new Map<ToolKind, () => THREE.Group>();
/** Equipamento vindo de um kit importado (ex.: escudo do falcão): fábrica de malhas por instância. */
export function registerTool(kind: ToolKind, make: () => THREE.Group) {
  EXTERNAL_TOOLS.set(kind, make);
}

export function createTool(kind: ToolKind, m: EquipmentMaterials): THREE.Group {
  const ext = EXTERNAL_TOOLS.get(kind);
  if (ext) return ext();
  // escudo do falcão sem o kit carregado: escudo de ferro como substituto
  if (kind === 'falconShield') kind = 'ironShield';
  // a espada de Kael (herói, vista de perto) tem materiais e texturas próprios, fora do atlas
  if (kind === 'kaelSword') return createKaelSword(m);
  return consolidate(createToolParts(kind, m), m);
}

// ---------------------------------------------------------------- Espada Ancestral de Kael
let kaelMats: { blade: THREE.MeshStandardMaterial; hilt: THREE.MeshStandardMaterial; grip: THREE.MeshStandardMaterial } | null = null;
let kaelGeo: { blade: THREE.BufferGeometry; hilt: THREE.BufferGeometry; grip: THREE.BufferGeometry } | null = null;

/** Texturas pintadas da espada: aço polido com fio afiado, sulco central e o raio gravado/incrustado em prata. */
function kaelSwordMaterials() {
  if (kaelMats) return kaelMats;
  const W = 128, H = 1024;
  let sd = 4242;
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  // u = através da lâmina (0..1, fio a fio), v = ao longo (0 = guarda, 1 = ponta; canvas invertido)
  const mkCanvas = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const cc = mkCanvas(), oc = mkCanvas();
  const cx = cc.getContext('2d')!, ox = oc.getContext('2d')!;
  // base: aço claro levemente azulado, mais claro no bisel do fio
  const g = cx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#d9dde2');
  g.addColorStop(0.14, '#c3c7cc');
  g.addColorStop(0.42, '#a9adb3');
  g.addColorStop(0.5, '#8d9198');
  g.addColorStop(0.58, '#a9adb3');
  g.addColorStop(0.86, '#c3c7cc');
  g.addColorStop(1, '#d9dde2');
  cx.fillStyle = g;
  cx.fillRect(0, 0, W, H);
  ox.fillStyle = 'rgb(255,82,235)';
  ox.fillRect(0, 0, W, H);
  ox.fillStyle = 'rgb(255,52,245)'; // fio polido
  ox.fillRect(0, 0, W * 0.13, H);
  ox.fillRect(W * 0.87, 0, W * 0.13, H);
  // escovado longitudinal e pequenas marcas de uso
  for (let i = 0; i < 520; i++) {
    const x = r() * W, y = r() * H, l = 20 + r() * 160;
    cx.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '40,44,50'},${0.04 + r() * 0.06})`;
    cx.lineWidth = 0.6;
    cx.beginPath();
    cx.moveTo(x, y);
    cx.lineTo(x + (r() - 0.5) * 2, y + l);
    cx.stroke();
  }
  // gravura: raio em zigue-zague ao longo do sulco (sulco escuro + incrustação de prata)
  const vy = (v: number) => (1 - v) * H;
  const pts: [number, number][] = [];
  let v = 0.05;
  let side = 1;
  while (v < 0.7) {
    pts.push([W * (0.5 + side * 0.045), vy(v)]);
    v += 0.028 + r() * 0.022;
    side = -side;
  }
  const stroke = (w: number, c: string) => {
    cx.strokeStyle = c;
    cx.lineWidth = w;
    cx.lineJoin = 'miter';
    cx.beginPath();
    pts.forEach(([x, y], i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y)));
    cx.stroke();
  };
  stroke(7, '#2a2e35');
  stroke(3.2, '#eef3f8');
  ox.strokeStyle = 'rgb(255,40,250)';
  ox.lineWidth = 3.2;
  ox.beginPath();
  pts.forEach(([x, y], i) => (i ? ox.lineTo(x, y) : ox.moveTo(x, y)));
  ox.stroke();
  // runas junto à guarda (losangos e traços de prata)
  for (let k = 0; k < 3; k++) {
    const y = vy(0.73 + k * 0.035);
    cx.fillStyle = '#2a2e35';
    cx.beginPath();
    cx.moveTo(W / 2, y - 12);
    cx.lineTo(W / 2 + 8, y);
    cx.lineTo(W / 2, y + 12);
    cx.lineTo(W / 2 - 8, y);
    cx.closePath();
    cx.fill();
    cx.fillStyle = '#e6ecf2';
    cx.beginPath();
    cx.moveTo(W / 2, y - 7);
    cx.lineTo(W / 2 + 4, y);
    cx.lineTo(W / 2, y + 7);
    cx.lineTo(W / 2 - 4, y);
    cx.closePath();
    cx.fill();
  }
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const mk = (o: THREE.MeshStandardMaterialParameters) => patchMaterial(new THREE.MeshStandardMaterial(o), {}) as THREE.MeshStandardMaterial;
  const bc = tex(cc, true), bo = tex(oc, false);
  const blade = mk({ map: bc, roughnessMap: bo, metalnessMap: bo, roughness: 1, metalness: 1 });
  // empunhadura: tiras de couro escuro em espiral com fio de prata entre elas
  const gc = document.createElement('canvas');
  gc.width = gc.height = 256;
  const gx = gc.getContext('2d')!;
  gx.fillStyle = '#3b281b';
  gx.fillRect(0, 0, 256, 256);
  for (let i = -8; i < 16; i++) {
    const y0 = i * 32;
    const lg = gx.createLinearGradient(0, y0, 0, y0 + 30);
    lg.addColorStop(0, '#24170f');
    lg.addColorStop(0.5, '#5a3c27');
    lg.addColorStop(1, '#24170f');
    gx.fillStyle = lg;
    gx.beginPath();
    gx.moveTo(0, y0);
    gx.lineTo(256, y0 + 128);
    gx.lineTo(256, y0 + 156);
    gx.lineTo(0, y0 + 28);
    gx.closePath();
    gx.fill();
    gx.strokeStyle = '#c9ced6';
    gx.lineWidth = 2.5;
    gx.beginPath();
    gx.moveTo(0, y0 + 29.5);
    gx.lineTo(256, y0 + 157.5);
    gx.stroke();
  }
  const gt = tex(gc, true);
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
  const grip = mk({ map: gt, roughness: 0.62, metalness: 0.05 });
  // guarda e pomo: aço escurecido com detalhes de prata (cor por vértice)
  const hilt = mk({ color: 0xffffff, vertexColors: true, roughness: 0.34, metalness: 0.88, map: m_metalNoise() });
  kaelMats = { blade, hilt, grip };
  return kaelMats;
}

/** ruído leve de metal (reaproveitado na guarda/pomo) */
function m_metalNoise() {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = '#bfbfbf';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '30,30,30'},${rnd() * 0.12})`;
      ctx.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 3, 1 + rnd() * 2);
    }
  });
}

function kaelSwordGeometry() {
  if (kaelGeo) return kaelGeo;
  // lâmina: seção em losango com bisel e sulco em V, afinando até a ponta (facetas nítidas)
  const y0 = 0.085, y1 = 1.0, RINGS = 64;
  const ring = (v: number): [number, number][] => {
    const tip = THREE.MathUtils.smoothstep(v, 0.78, 1);
    const w = (0.0275 - 0.006 * Math.min(1, v / 0.8)) * Math.sqrt(Math.max(0, 1 - tip * tip * 0.995)) * (1 - 0.02 * tip);
    const t = 0.0046 * (1 - 0.35 * v) * (1 - 0.85 * tip);
    const fd = 0.0021 * (1 - THREE.MathUtils.smoothstep(v, 0.58, 0.8));
    const fw = w * 0.24;
    return [[w, 0], [w * 0.62, t], [fw, t], [0, t - fd], [-fw, t], [-w * 0.62, t], [-w, 0], [-w * 0.62, -t], [-fw, -t], [0, -t + fd], [fw, -t], [w * 0.62, -t]];
  };
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const rings = Array.from({ length: RINGS + 1 }, (_, i) => ring(i / RINGS));
  for (let k = 0; k < 12; k++) {
    const k2 = (k + 1) % 12;
    const base = pos.length / 3;
    for (let i = 0; i <= RINGS; i++) {
      const v = i / RINGS, y = y0 + (y1 - y0) * v;
      const w = Math.max(1e-5, Math.abs(rings[i][0][0]));
      for (const kk of [k, k2]) {
        const [x, z] = rings[i][kk];
        pos.push(x, y, z);
        uv.push(THREE.MathUtils.clamp(0.5 - x / (2 * w), 0, 1), v);
      }
    }
    for (let i = 0; i < RINGS; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  blade.setIndex(idx);
  blade.computeVertexNormals();
  // a ordem dos pontos dá normais para dentro em metade das faixas: corrige pelo sinal radial
  {
    const n = blade.getAttribute('normal') as THREE.BufferAttribute;
    const p = blade.getAttribute('position') as THREE.BufferAttribute;
    let flip = 0;
    for (let i = 0; i < n.count; i++) flip += n.getX(i) * p.getX(i) + n.getZ(i) * p.getZ(i);
    if (flip < 0) {
      for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      blade.setIndex(idx);
      blade.computeVertexNormals();
    }
  }
  // guarda: barra curva de seção oitavada com as pontas voltadas à lâmina, terminais e
  // escudete central em losango; pomo em roda com anel de prata e botão
  const dark = new THREE.Color(0x5d6068), silver = new THREE.Color(0xe4e8ee);
  const paint = (geo: THREE.BufferGeometry, c: THREE.Color) => {
    const n = geo.getAttribute('position').count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
    return geo.index ? geo.toNonIndexed() : geo;
  };
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.118, 0.092, 0),
    new THREE.Vector3(-0.08, 0.072, 0),
    new THREE.Vector3(0, 0.064, 0),
    new THREE.Vector3(0.08, 0.072, 0),
    new THREE.Vector3(0.118, 0.092, 0),
  ]);
  const bar = new THREE.TubeGeometry(curve, 40, 0.0095, 8, false);
  // achata a barra na direção da lâmina (seção retangular arredondada)
  {
    const p = bar.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * 1.35);
    bar.computeVertexNormals();
  }
  const ends = [1, -1].map((sx) => new THREE.SphereGeometry(0.0135, 12, 8).scale(1, 1.25, 1.1).translate(sx * 0.12, 0.095, 0));
  const shield = new THREE.OctahedronGeometry(1, 1).scale(0.03, 0.04, 0.017).translate(0, 0.07, 0);
  const shieldInlay = [1, -1].map((sz) => new THREE.OctahedronGeometry(1, 0).scale(0.012, 0.022, 0.004).translate(0, 0.07, sz * 0.015));
  const langet = new THREE.BoxGeometry(0.03, 0.026, 0.014).translate(0, 0.094, 0);
  const pommel = new THREE.LatheGeometry(
    [[0.001, -0.013], [0.024, -0.013], [0.032, -0.008], [0.034, 0], [0.032, 0.008], [0.024, 0.013], [0.001, 0.013]].map(([x, y]) => new THREE.Vector2(x, y)),
    24,
  ).rotateX(Math.PI / 2).translate(0, -0.098, 0);
  const pommelRing = [1, -1].map((sz) => new THREE.TorusGeometry(0.02, 0.0028, 6, 24).translate(0, -0.098, sz * 0.0128));
  const pommelGem = [1, -1].map((sz) => new THREE.SphereGeometry(0.0085, 10, 6).scale(1, 1, 0.5).translate(0, -0.098, sz * 0.012));
  const ferrule = new THREE.CylinderGeometry(0.018, 0.0165, 0.012, 14).translate(0, -0.08, 0);
  const collar = new THREE.CylinderGeometry(0.0175, 0.019, 0.01, 14).translate(0, 0.057, 0);
  const button = new THREE.ConeGeometry(0.008, 0.014, 10).rotateX(Math.PI).translate(0, -0.118, 0);
  const hilt = mergeGeometries([
    paint(bar, dark),
    ...ends.map((e) => paint(e, silver)),
    paint(shield, dark),
    ...shieldInlay.map((e) => paint(e, silver)),
    paint(langet, dark),
    paint(pommel, dark),
    ...pommelRing.map((e) => paint(e, silver)),
    ...pommelGem.map((e) => paint(e, silver)),
    paint(ferrule, silver),
    paint(collar, silver),
    paint(button, dark),
  ])!;
  // empunhadura: leve abaulado no meio
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    prof.push(new THREE.Vector2(0.0148 + 0.0022 * Math.sin(t * Math.PI), -0.075 + t * 0.128));
  }
  const grip = new THREE.LatheGeometry(prof, 16);
  const guv = grip.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i), guv.getY(i) * 2.2);
  kaelGeo = { blade, hilt, grip };
  return kaelGeo;
}

function createKaelSword(_m: EquipmentMaterials): THREE.Group {
  const mats = kaelSwordMaterials();
  const geo = kaelSwordGeometry();
  const g = new THREE.Group();
  for (const [ge, ma] of [
    [geo.blade, mats.blade],
    [geo.hilt, mats.hilt],
    [geo.grip, mats.grip],
  ] as [THREE.BufferGeometry, THREE.Material][]) {
    const mesh = new THREE.Mesh(ge, ma);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

function createToolParts(kind: ToolKind, m: EquipmentMaterials): THREE.Group {
  switch (kind) {
    case 'axe': {
      const handle = cyl(0.016, 0.013, 0.82, 8, 0.82 / 2 - 0.12);
      const head = axeHead().translate(0, 0.66, 0);
      return group([[handle, m.wood], [head, m.iron]]);
    }
    case 'pickaxe': {
      const handle = cyl(0.018, 0.015, 0.9, 8, 0.9 / 2 - 0.14);
      // cabeça curva: duas pontas
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.27, 0.68, 0), new THREE.Vector3(0, 0.79, 0), new THREE.Vector3(0.27, 0.68, 0));
      const head = new THREE.TubeGeometry(curve, 12, 0.017, 6);
      const p = head.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const k = 1 - Math.min(1, Math.abs(x) / 0.27) * 0.85;
        p.setY(i, 0.74 + (p.getY(i) - 0.74) * 1);
        p.setZ(i, p.getZ(i) * k);
      }
      head.computeVertexNormals();
      const eye = new THREE.BoxGeometry(0.05, 0.06, 0.045).translate(0, 0.76, 0);
      return group([[handle, m.wood], [mergeGeometries([head, eye.toNonIndexed().deleteAttribute('uv') as THREE.BufferGeometry].map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { g.deleteAttribute('uv'); return g; }))!, m.iron]]);
    }
    case 'shovel': {
      const handle = cyl(0.016, 0.015, 1.05, 8, 0.4);
      const grip = new THREE.BoxGeometry(0.12, 0.025, 0.025).translate(0, 0.93, 0);
      // lâmina côncava de madeira com borda de ferro
      const blade = new THREE.PlaneGeometry(0.2, 0.26, 4, 4);
      const p = blade.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        p.setZ(i, x * x * 1.4 + (y < -0.1 ? 0.0 : 0));
        if (y < -0.12) p.setX(i, x * 0.85);
      }
      blade.computeVertexNormals();
      blade.translate(0, -0.25, 0.01);
      const edge = cyl(0.006, 0.006, 0.18, 6, 0).rotateZ(Math.PI / 2).translate(0, -0.38, 0.02);
      const bladeMesh = new THREE.Mesh(blade, m.iron);
      const g = group([[handle, m.wood], [grip, m.wood], [edge, m.iron]]);
      bladeMesh.material = m.iron;
      (bladeMesh.material as THREE.Material).side = THREE.DoubleSide;
      bladeMesh.castShadow = true;
      g.add(bladeMesh);
      return g;
    }
    case 'sword': {
      // espada de armas: lâmina lenticular com sulco (fuller) até 2/3, ponta afilada; guarda arqueada
      // de ponta afinada, empunhadura de couro com cordões, pomo em roda com botão
      const blade = swordBlade(0.075, 0.82, 0.026, 0.0055);
      const guard = new THREE.BoxGeometry(0.2, 0.02, 0.024, 16, 1, 1);
      {
        const p = guard.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), a = Math.abs(x) / 0.1;
          const k = 1 - 0.38 * a * a;
          p.setXYZ(i, x, p.getY(i) * k + 0.014 * a * a, p.getZ(i) * k);
        }
        guard.computeVertexNormals();
        guard.translate(0, 0.064, 0);
      }
      const block = new THREE.BoxGeometry(0.036, 0.03, 0.03).translate(0, 0.062, 0);
      const grip = new THREE.LatheGeometry(
        [0, 0.12, 0.24, 0.36, 0.5, 0.64, 0.76, 0.88, 1].map((t) => new THREE.Vector2(0.0125 + 0.0025 * Math.sin(t * Math.PI), -0.07 + t * 0.12)),
        12,
      );
      const cords = mergeGeometries([0.2, 0.5, 0.8].map((t) => new THREE.TorusGeometry(0.0145 + 0.002 * Math.sin(t * Math.PI), 0.0022, 5, 14).rotateX(Math.PI / 2).translate(0, -0.07 + t * 0.12, 0)))!;
      const ferrule = mergeGeometries([cyl(0.0165, 0.0165, 0.012, 14, 0.044), cyl(0.0155, 0.0155, 0.01, 14, -0.073)])!;
      const pommel = mergeGeometries([
        new THREE.CylinderGeometry(0.03, 0.03, 0.018, 20).rotateX(Math.PI / 2).translate(0, -0.1, 0),
        new THREE.CylinderGeometry(0.024, 0.024, 0.026, 20).rotateX(Math.PI / 2).translate(0, -0.1, 0),
        new THREE.SphereGeometry(0.009, 10, 6).scale(1, 1, 0.8).translate(0, -0.1, 0.012),
        new THREE.SphereGeometry(0.009, 10, 6).scale(1, 1, 0.8).translate(0, -0.1, -0.012),
        cyl(0.007, 0.009, 0.012, 10, -0.133),
      ])!;
      return group([[blade, m.steel], [guard, m.iron], [block, m.iron], [grip, m.leather], [cords, m.darkWood], [ferrule, m.iron], [pommel, m.iron]]);
    }
    case 'spear': {
      // haste de freixo levemente cônica, ponta em folha com nervura, alvado com anéis e cravos, conteira
      const shaft = cyl(0.0175, 0.015, 2.6, 16, 0.9);
      const socket = mergeGeometries([
        cyl(0.0195, 0.0165, 0.13, 16, 2.165),
        cyl(0.0215, 0.0215, 0.012, 16, 2.108),
        cyl(0.0185, 0.0185, 0.01, 16, 2.225),
        new THREE.SphereGeometry(0.0045, 6, 4).translate(0.019, 2.14, 0),
        new THREE.SphereGeometry(0.0045, 6, 4).translate(-0.019, 2.14, 0),
      ])!;
      const butt = mergeGeometries([cyl(0.0185, 0.0175, 0.06, 16, -0.37), new THREE.ConeGeometry(0.0175, 0.035, 16).rotateX(Math.PI).translate(0, -0.4175, 0)])!;
      return group([[shaft, m.wood], [leafBlade(2.23, 0.26, 0.024, 0.0065), m.steel], [socket, m.iron], [butt, m.iron]]);
    }
    case 'shield': {
      // escudo heráldico (heater) levemente curvo; frente em +Z
      const sh = new THREE.Shape();
      sh.moveTo(-0.27, 0.3);
      sh.lineTo(0.27, 0.3);
      sh.lineTo(0.27, 0.05);
      sh.quadraticCurveTo(0.25, -0.28, 0, -0.42);
      sh.quadraticCurveTo(-0.25, -0.28, -0.27, 0.05);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 1, curveSegments: 10 });
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        p.setZ(i, p.getZ(i) - x * x * 0.6);
        uv.setXY(i, (x + 0.27) / 0.54, (p.getY(i) + 0.42) / 0.72);
      }
      g.computeVertexNormals();
      const rim = new THREE.TorusGeometry(0.01, 0.006, 4, 4).scale(0, 0, 0);
      return group([[g, m.shieldPaint], [rim, m.iron]]);
    }
    case 'helmetNasal': {
      const dome = new THREE.SphereGeometry(0.118, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 1.08, 1.12);
      const p = dome.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.08) p.setY(i, p.getY(i) + (p.getY(i) - 0.08) * 0.5);
      dome.computeVertexNormals();
      const band = cyl(0.122, 0.12, 0.03, 18, 0.005).scale(1, 1, 1.12);
      const nasal = new THREE.BoxGeometry(0.02, 0.085, 0.01).translate(0, -0.03, 0.134);
      return group([[dome, m.steel], [band, m.iron], [nasal, m.iron]]);
    }
    case 'helmetKettle': {
      const dome = new THREE.SphereGeometry(0.118, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 1.0, 1.1);
      const brim = new THREE.CylinderGeometry(0.2, 0.235, 0.035, 22, 1, true).translate(0, -0.005, 0).scale(1, 1, 1.05);
      (brim as THREE.BufferGeometry).computeVertexNormals();
      const band = cyl(0.12, 0.12, 0.025, 18, 0.0).scale(1, 1, 1.1);
      const ridge = new THREE.BoxGeometry(0.012, 0.05, 0.24).translate(0, 0.11, 0);
      const g = group([[dome, m.iron], [brim, m.iron], [band, m.iron], [ridge, m.iron]]);
      (g.children[1] as THREE.Mesh).material = m.iron;
      return g;
    }
    case 'basket': {
      // cesto de vime com duas alças laterais; origem no centro da boca
      const body = new THREE.CylinderGeometry(0.2, 0.15, 0.24, 18, 1, true).translate(0, -0.12, 0);
      const bottom = new THREE.CircleGeometry(0.15, 18).rotateX(Math.PI / 2).translate(0, -0.24, 0);
      const rim = new THREE.TorusGeometry(0.2, 0.012, 6, 24).rotateX(Math.PI / 2);
      const g = group([[body, m.wicker], [bottom, m.wicker], [rim, m.darkWood]]);
      (g.children[0] as THREE.Mesh).material = m.wicker;
      ((g.children[0] as THREE.Mesh).material as THREE.Material).side = THREE.DoubleSide;
      return g;
    }
    case 'bucket': {
      const body = new THREE.CylinderGeometry(0.15, 0.125, 0.26, 14, 1, true).translate(0, -0.13, 0);
      const bottom = new THREE.CircleGeometry(0.125, 14).rotateX(Math.PI / 2).translate(0, -0.26, 0);
      const hoops = [0.03, 0.2].map((y) => new THREE.TorusGeometry(0.145 - y * 0.08, 0.006, 4, 20).rotateX(Math.PI / 2).translate(0, -y, 0));
      const g = group([[body, m.wood], [bottom, m.wood], ...hoops.map((h) => [h, m.iron] as [THREE.BufferGeometry, THREE.Material])]);
      ((g.children[0] as THREE.Mesh).material as THREE.Material).side = THREE.DoubleSide;
      return g;
    }
    case 'logs': {
      // feixe de 3 toras curtas (carga do ombro), ao longo de X
      const g = new THREE.Group();
      const offs: [number, number, number, number][] = [
        [0, 0, 0, 0.075],
        [0.02, 0.075, 0.06, 0.065],
        [-0.03, 0.07, -0.07, 0.06],
      ];
      for (const [x, y, z, r] of offs) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, 1.25, 9).rotateZ(Math.PI / 2).translate(x, y, z), m.bark);
        l.castShadow = true;
        g.add(l);
      }
      return g;
    }
    case 'quiver': {
      // aljava de couro com penas das flechas à mostra (eixo +Y)
      const body = cyl(0.07, 0.085, 0.62, 10, 0).scale(1, 1, 0.75);
      const parts: [THREE.BufferGeometry, THREE.Material][] = [[body, m.leather]];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        parts.push([new THREE.BoxGeometry(0.004, 0.13, 0.04).translate(Math.cos(a) * 0.04, 0.36, Math.sin(a) * 0.03), m.shieldPaint]);
        parts.push([cyl(0.006, 0.006, 0.12, 4, 0.28).translate(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.03), m.wood]);
      }
      const gq = group(parts);
      gq.children.forEach((c) => (c as THREE.Mesh).geometry.rotateZ(-Math.PI / 2).rotateX(0.25));
      return gq;
    }
    case 'hoe': {
      // enxada andina: cabo longo; lâmina larga de ferro perpendicular ao cabo, voltada para o corpo
      const handle = cyl(0.017, 0.015, 1.32, 8, 1.32 / 2 - 0.5);
      const blade = new THREE.BoxGeometry(0.16, 0.2, 0.012, 2, 3, 1);
      const bp = blade.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < bp.count; i++) {
        const y = bp.getY(i);
        // lâmina afinando para o fio e levemente curva
        bp.setX(i, bp.getX(i) * (1 - (y + 0.1) * 0.6));
        bp.setZ(i, bp.getZ(i) + (y + 0.1) * (y + 0.1) * 0.25);
      }
      blade.computeVertexNormals();
      blade.rotateX(-Math.PI / 2).translate(0, 0.8, -0.1);
      const socket = cyl(0.026, 0.024, 0.06, 8, 0.79);
      return group([[handle, m.wood], [blade, m.iron], [socket, m.iron]]);
    }
    case 'sickle': {
      // foice: cabo curto e lâmina em crescente (eixo do punho +Y)
      const handle = cyl(0.017, 0.015, 0.14, 8, 0.02);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.09, 0), new THREE.Vector3(0.02, 0.34, 0), new THREE.Vector3(-0.2, 0.3, 0));
      const pts = curve.getPoints(14);
      const shape = new THREE.BufferGeometry();
      const pos: number[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const w0 = 0.028 * (1 - i / pts.length), w1 = 0.028 * (1 - (i + 1) / pts.length);
        const na = new THREE.Vector3(-(b.y - a.y), b.x - a.x, 0).normalize();
        const a2 = a.clone().addScaledVector(na, w0), b2 = b.clone().addScaledVector(na, w1);
        pos.push(a.x, a.y, 0, b.x, b.y, 0, a2.x, a2.y, 0, b.x, b.y, 0, b2.x, b2.y, 0, a2.x, a2.y, 0);
      }
      shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      shape.computeVertexNormals();
      return group([[handle, m.wood], [shape, m.steel]]);
    }
    case 'staff': {
      // cajado do pastor (alto, com curva no topo)
      const handle = cyl(0.016, 0.02, 1.55, 7, 1.55 / 2 - 1.05);
      const hook = new THREE.TorusGeometry(0.06, 0.014, 5, 10, Math.PI * 1.2).rotateZ(Math.PI * 0.05).translate(-0.06, 0.52, 0);
      return group([[handle, m.darkWood], [hook, m.darkWood]]);
    }
    case 'shears': {
      const blades = new THREE.BoxGeometry(0.02, 0.16, 0.006).translate(0, 0.12, 0);
      const blade2 = new THREE.BoxGeometry(0.02, 0.16, 0.006).translate(0.012, 0.12, 0.008);
      const spring = new THREE.TorusGeometry(0.025, 0.004, 4, 10).translate(0, -0.01, 0);
      return group([[blades, m.steel], [blade2, m.steel], [spring, m.iron]]);
    }
    case 'hammer': {
      // martelo de carpinteiro/ferreiro: cabo de madeira, cabeça de ferro com face e orelha
      const handle = cyl(0.014, 0.017, 0.4, 8, 0.12);
      const head = new THREE.BoxGeometry(0.045, 0.05, 0.15).translate(0, 0.33, 0.015);
      const face = cyl(0.026, 0.026, 0.03, 8, 0).rotateX(Math.PI / 2).translate(0, 0.33, 0.1);
      return group([[handle, m.wood], [head, m.iron], [face, m.steel]]);
    }
    case 'barbSword': {
      // lâmina larga de ferro forjado com sulco escuro, guarda curta e pomo lobado
      const blade = new THREE.BoxGeometry(0.06, 0.76, 0.009, 1, 8, 1);
      const p = blade.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const k = THREE.MathUtils.smoothstep(y, 0.26, 0.38);
        p.setX(i, p.getX(i) * (1 - k * 0.8));
      }
      blade.computeVertexNormals();
      blade.translate(0, 0.07 + 0.38, 0);
      const fuller = new THREE.BoxGeometry(0.014, 0.55, 0.011).translate(0, 0.38, 0);
      const guard = new THREE.BoxGeometry(0.15, 0.03, 0.035).translate(0, 0.06, 0);
      const grip = cyl(0.016, 0.016, 0.11, 8, 0);
      const pommel = new THREE.SphereGeometry(0.03, 8, 6).scale(1.3, 0.8, 0.8).translate(0, -0.07, 0);
      return group([[blade, m.iron], [fuller, m.darkWood], [guard, m.iron], [grip, m.leather], [pommel, m.iron]]);
    }
    case 'tharokSword': {
      // espada ancestral: longa, sulco profundo com fio de prata gasto, guarda curva e pomo de roda
      const blade = new THREE.BoxGeometry(0.062, 0.98, 0.009, 1, 10, 1);
      const p = blade.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const k = THREE.MathUtils.smoothstep(y, 0.3, 0.49);
        p.setX(i, p.getX(i) * (1 - k * 0.92) * (1 - 0.12 * (y + 0.49)));
      }
      blade.computeVertexNormals();
      blade.translate(0, 0.08 + 0.49, 0);
      const fuller = new THREE.BoxGeometry(0.012, 0.72, 0.0105).translate(0, 0.46, 0);
      const guard = new THREE.TorusGeometry(0.15, 0.014, 5, 12, Math.PI * 0.55).rotateZ(Math.PI * 0.225 + Math.PI).translate(0, 0.21, 0);
      const guardBar = new THREE.BoxGeometry(0.2, 0.026, 0.034).translate(0, 0.065, 0);
      const grip = cyl(0.016, 0.016, 0.19, 8, -0.04);
      const pommel = new THREE.CylinderGeometry(0.038, 0.038, 0.022, 12).rotateX(Math.PI / 2).translate(0, -0.15, 0);
      return group([[blade, m.steel], [fuller, m.silver], [guard, m.iron], [guardBar, m.iron], [grip, m.leather], [pommel, m.iron]]);
    }
    case 'falconShield':
      return createToolParts('ironShield', m);
    case 'roundShield': {
      // escudo redondo de tábuas pintadas, umbo de ferro e borda de couro (frente em +Z)
      const disc = new THREE.CylinderGeometry(0.36, 0.36, 0.02, 20, 1).rotateX(Math.PI / 2).translate(0, -0.05, 0);
      const boss = new THREE.SphereGeometry(0.075, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(0, -0.05, 0.01);
      const rim = new THREE.TorusGeometry(0.36, 0.014, 5, 24).translate(0, -0.05, 0);
      return group([[disc, m.tribePaint], [boss, m.iron], [rim, m.leather]]);
    }
    case 'helmetSpangen': {
      // elmo de faixas rebitadas com protetor nasal, guardas de face e orla de pele
      const dome = new THREE.SphereGeometry(0.12, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1, 1.15, 1.1);
      const ribs = [0, 1, 2, 3].map((i) => new THREE.TorusGeometry(0.125, 0.007, 3, 10, Math.PI).rotateY((i * Math.PI) / 4).scale(1, 1.12, 1.08));
      const band = cyl(0.124, 0.123, 0.028, 16, 0.005).scale(1, 1, 1.1);
      const nasal = new THREE.BoxGeometry(0.022, 0.08, 0.01).translate(0, -0.03, 0.136);
      const cheeks = [1, -1].map((sx) => new THREE.BoxGeometry(0.012, 0.09, 0.07).translate(sx * 0.118, -0.05, 0.05));
      const furTrim = new THREE.TorusGeometry(0.128, 0.022, 5, 16).rotateX(Math.PI / 2).scale(1, 1, 1.1).translate(0, -0.012, 0);
      return group([[dome, m.iron], ...ribs.map((r) => [r, m.iron] as [THREE.BufferGeometry, THREE.Material]), [band, m.iron], [nasal, m.iron], ...cheeks.map((c) => [c, m.iron] as [THREE.BufferGeometry, THREE.Material]), [furTrim, m.fur]]);
    }
    case 'windSword': {
      // Espada dos Ventos: aço claro, fio de prata incrustado (inscrição) e Aeralita no pomo e na guarda
      const blade = new THREE.BoxGeometry(0.046, 0.84, 0.008, 1, 8, 1);
      const p = blade.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const k = THREE.MathUtils.smoothstep(y, 0.26, 0.42);
        p.setX(i, p.getX(i) * (1 - k * 0.95));
      }
      blade.computeVertexNormals();
      blade.translate(0, 0.08 + 0.42, 0);
      // inscrição: traço ondulado de prata ao longo do sulco (dos dois lados)
      const ins: [THREE.BufferGeometry, THREE.Material][] = [];
      for (let i = 0; i < 9; i++) {
        const y = 0.16 + i * 0.055;
        for (const z of [0.0047, -0.0047]) ins.push([new THREE.BoxGeometry(0.006, 0.034, 0.001).rotateZ((i % 2 ? 1 : -1) * 0.5).translate(0, y, z), m.silver]);
      }
      const guard = new THREE.BoxGeometry(0.22, 0.024, 0.03).translate(0, 0.065, 0);
      const guardEnds = [1, -1].map((sx) => new THREE.SphereGeometry(0.018, 8, 6).translate(sx * 0.11, 0.065, 0));
      const gem = new THREE.OctahedronGeometry(0.018, 0).scale(1, 1.4, 0.6).translate(0, 0.065, 0.016);
      const gem2 = new THREE.OctahedronGeometry(0.018, 0).scale(1, 1.4, 0.6).translate(0, 0.065, -0.016);
      const grip = cyl(0.014, 0.014, 0.12, 8, 0);
      const pommel = new THREE.SphereGeometry(0.028, 10, 8).translate(0, -0.075, 0);
      const pgem = new THREE.OctahedronGeometry(0.016, 0).translate(0, -0.075, 0.022);
      return group([[blade, m.steel], ...ins, [guard, m.silver], ...guardEnds.map((g) => [g, m.silver] as [THREE.BufferGeometry, THREE.Material]), [gem, m.aeralite], [gem2, m.aeralite], [grip, m.leather], [pommel, m.silver], [pgem, m.aeralite]]);
    }
    case 'windShield': {
      // Escudo dos Ventos: heráldica do reino, orla e faixas de prata, umbo com cristal de Aeralita
      const sh = new THREE.Shape();
      sh.moveTo(-0.27, 0.3);
      sh.lineTo(0.27, 0.3);
      sh.lineTo(0.27, 0.05);
      sh.quadraticCurveTo(0.25, -0.28, 0, -0.42);
      sh.quadraticCurveTo(-0.25, -0.28, -0.27, 0.05);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 1, curveSegments: 10 });
      const bend = (geo: THREE.BufferGeometry, dz = 0) => {
        const pp = geo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pp.count; i++) pp.setZ(i, pp.getZ(i) - pp.getX(i) * pp.getX(i) * 0.6 + dz);
        geo.computeVertexNormals();
        return geo;
      };
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      const pg = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pg.count; i++) uv.setXY(i, (pg.getX(i) + 0.27) / 0.54, (pg.getY(i) + 0.42) / 0.72);
      bend(g);
      const outline = sh.getPoints(14).map((v) => new THREE.Vector3(v.x * 1.01, v.y * 1.01, 0.034));
      const rim = bend(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true), 64, 0.011, 5, true));
      const bandH = bend(new THREE.BoxGeometry(0.5, 0.022, 0.008, 10, 1, 1).translate(0, 0.08, 0.036));
      const bandV = bend(new THREE.BoxGeometry(0.022, 0.62, 0.008, 1, 1, 1).translate(0, -0.06, 0.036));
      const boss = new THREE.SphereGeometry(0.06, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0.08, 0.035);
      const crystal = new THREE.OctahedronGeometry(0.032, 0).scale(1, 1.3, 0.7).translate(0, 0.08, 0.085);
      return group([[g, m.shieldPaint], [rim, m.silver], [bandH, m.silver], [bandV, m.silver], [boss, m.silver], [crystal, m.aeralite]]);
    }
    case 'scabbard': {
      // bainha de couro achatada com bocal e ponteira de ferro
      const s = cyl(0.022, 0.015, 0.82, 16, -0.41).scale(1, 1, 0.45);
      const locket = cyl(0.0235, 0.0235, 0.05, 16, -0.03).scale(1, 1, 0.5);
      const chape = mergeGeometries([cyl(0.0165, 0.012, 0.06, 16, -0.79), new THREE.SphereGeometry(0.012, 10, 6).translate(0, -0.82, 0)])!.scale(1, 1, 0.5);
      return group([[s, m.leather], [locket, m.iron], [chape, m.iron]]);
    }
    case 'kaelSword':
      return createKaelSword(m);
    case 'shortSword':
      return armingSword(m, 0.64, 0.029, 0.16, 0.1, m.iron);
    case 'guardSword':
      return armingSword(m, 0.86, 0.027, 0.23, 0.12, m.silver);
    case 'longSword':
      return armingSword(m, 0.98, 0.028, 0.25, 0.17, m.iron);
    case 'woodShield':
    case 'oakShield':
    case 'ironShield':
      return plainShield(kind, m);
  }
}

/** Espada de armas parametrizada (comprimento/largura da lâmina, guarda, empunhadura, metal do pomo). */
function armingSword(m: EquipmentMaterials, len: number, w: number, guardW: number, gripLen: number, pommelMat: THREE.Material): THREE.Group {
  const blade = swordBlade(0.075, len, w, 0.0055);
  const guard = new THREE.BoxGeometry(guardW, 0.02, 0.024, 16, 1, 1);
  {
    const p = guard.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), a = Math.abs(x) / (guardW / 2);
      const k = 1 - 0.38 * a * a;
      p.setXYZ(i, x, p.getY(i) * k + 0.012 * a * a, p.getZ(i) * k);
    }
    guard.computeVertexNormals();
    guard.translate(0, 0.064, 0);
  }
  const block = new THREE.BoxGeometry(0.036, 0.03, 0.03).translate(0, 0.062, 0);
  const y0 = 0.05 - gripLen;
  const grip = new THREE.LatheGeometry([0, 0.12, 0.24, 0.36, 0.5, 0.64, 0.76, 0.88, 1].map((t) => new THREE.Vector2(0.0125 + 0.0025 * Math.sin(t * Math.PI), y0 + t * gripLen)), 12);
  const cords = mergeGeometries([0.2, 0.5, 0.8].map((t) => new THREE.TorusGeometry(0.0145 + 0.002 * Math.sin(t * Math.PI), 0.0022, 5, 14).rotateX(Math.PI / 2).translate(0, y0 + t * gripLen, 0)))!;
  const ferrule = mergeGeometries([cyl(0.0165, 0.0165, 0.012, 14, 0.044), cyl(0.0155, 0.0155, 0.01, 14, y0 - 0.003)])!;
  const py = y0 - 0.03;
  const pommel = mergeGeometries([
    new THREE.CylinderGeometry(0.029, 0.029, 0.018, 20).rotateX(Math.PI / 2).translate(0, py, 0),
    new THREE.CylinderGeometry(0.023, 0.023, 0.026, 20).rotateX(Math.PI / 2).translate(0, py, 0),
    cyl(0.007, 0.009, 0.012, 10, py - 0.033),
  ])!;
  return group([[blade, m.steel], [guard, m.iron], [block, m.iron], [grip, m.leather], [cords, m.darkWood], [ferrule, m.iron], [pommel, pommelMat]]);
}

/** Escudos redondos sem pintura (frente em +Z): tábuas de pinho, carvalho ferrado ou chapa de ferro. */
function plainShield(kind: 'woodShield' | 'oakShield' | 'ironShield', m: EquipmentMaterials): THREE.Group {
  const R = kind === 'woodShield' ? 0.33 : 0.35;
  const cy = -0.05;
  // disco levemente abaulado (lente), UV ao longo das tábuas
  const disc = new THREE.CylinderGeometry(R, R, 0.022, 28, 1).rotateX(Math.PI / 2);
  {
    const p = disc.getAttribute('position') as THREE.BufferAttribute;
    const uv = disc.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      p.setZ(i, p.getZ(i) - (x * x + y * y) * 0.32);
      uv.setXY(i, (x / R) * 0.5 + 0.5, (y / R) * 0.5 + 0.5);
    }
    disc.computeVertexNormals();
    disc.translate(0, cy, 0);
  }
  const boss = new THREE.SphereGeometry(0.07, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(0, cy, 0.008);
  const bossRing = new THREE.TorusGeometry(0.078, 0.008, 5, 20).translate(0, cy, 0.01);
  const rimZ = -R * R * 0.32;
  const rim = new THREE.TorusGeometry(R, 0.013, 6, 30).translate(0, cy, rimZ);
  const parts: [THREE.BufferGeometry, THREE.Material][] = [];
  if (kind === 'woodShield') parts.push([disc, m.wood], [boss, m.iron], [bossRing, m.iron], [rim, m.leather]);
  else if (kind === 'oakShield') {
    // travessas de ferro em cruz e cravos
    const straps = mergeGeometries(
      [0, Math.PI / 2].map((a) => {
        const g = new THREE.BoxGeometry(R * 1.9, 0.034, 0.006, 12, 1, 1);
        const p = g.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.014 - p.getX(i) * p.getX(i) * 0.32);
        g.computeVertexNormals();
        return g.rotateZ(a).translate(0, cy, 0);
      }),
    )!;
    const studs = mergeGeometries(
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8, r = R * 0.72;
        return new THREE.SphereGeometry(0.011, 6, 4).translate(Math.cos(a) * r, cy + Math.sin(a) * r, 0.012 - r * r * 0.32);
      }),
    )!;
    parts.push([disc, m.darkWood], [straps, m.iron], [studs, m.iron], [boss, m.iron], [bossRing, m.iron], [rim, m.iron]);
  } else {
    const ring2 = new THREE.TorusGeometry(R * 0.62, 0.007, 5, 26).translate(0, cy, 0.012 - R * R * 0.62 * 0.62 * 0.32);
    const studs = mergeGeometries(
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2, r = R * 0.86;
        return new THREE.SphereGeometry(0.009, 6, 4).translate(Math.cos(a) * r, cy + Math.sin(a) * r, 0.012 - r * r * 0.32);
      }),
    )!;
    parts.push([disc, m.iron], [ring2, m.steel], [studs, m.steel], [boss, m.steel], [bossRing, m.steel], [rim, m.steel]);
  }
  return group(parts);
}

/** Pedaços de minério / argila para o cesto e para efeitos (instanciados). */
export function lumpGeometry(seedN: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.045, 1);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  let s = seedN * 9973 + 1;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < p.count; i++) {
    const k = 0.7 + r() * 0.5;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** meia-altura do arco e recuo das pontas onde a corda se prende (espaço do personagem, humano 1,8 m) */
const BOW_TIP_Y = 0.6, BOW_TIP_Z = -0.1;
/**
 * Arco de caça (≈ 1,24 m, proporcional a um homem de 1,8 m): lâminas achatadas e afiladas com leve
 * recurvo nas pontas, empunhadura de couro, pontas de chifre e corda com volume (dois segmentos que
 * seguem o ponto de encaixe). Posicionado a cada frame entre as mãos (empunhadura na mão esquerda,
 * corda puxada pela direita); corda e flecha encaixada acompanham a tensão.
 */
export class BowRig {
  readonly obj = new THREE.Group();
  private limbs: THREE.Mesh;
  private grip: THREE.Mesh;
  private strA: THREE.Mesh;
  private strB: THREE.Mesh;
  readonly arrow: THREE.Mesh;
  readonly flame: THREE.Mesh;
  /** 0 perto (arco, corda, flecha); 1 médio (sem corda); 2 longe (oculto) */
  lod = 0;
  private wasDrawing = false;
  private lastTension = 0;
  private releasedAt = -10;
  /** tom da madeira (arcos de Arven: cada arco tem o seu) */
  setTone(hex: number) {
    const m = (this.limbs.material as THREE.MeshStandardMaterial).clone();
    m.color.setHex(hex);
    this.limbs.material = m;
  }
  /** corda: dois segmentos das pontas até o ponto de encaixe (z) */
  private setString(tipY: number, tipZ: number, nockZ: number) {
    const seg = (m: THREE.Mesh, y0: number) => {
      _sa.set(0, y0, tipZ);
      _sb.set(0, 0, nockZ);
      const d = _sb.clone().sub(_sa);
      m.position.copy(_sa).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(_up, d.clone().normalize());
      m.scale.set(1, d.length(), 1);
    };
    seg(this.strA, tipY);
    seg(this.strB, -tipY);
  }
  /** arco guardado (costas): sem tensão, corda reta, sem flecha */
  rest() {
    this.limbs.scale.set(1, 1, 1);
    this.setString(BOW_TIP_Y, BOW_TIP_Z, BOW_TIP_Z);
    this.arrow.visible = false;
    this.strA.visible = this.strB.visible = this.lod === 0;
    this.obj.visible = this.lod < 2;
  }
  constructor(m: EquipmentMaterials) {
    // eixo das lâminas: reto na empunhadura, curvando para trás e com recurvo curto nas pontas
    const Y = BOW_TIP_Y;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -Y - 0.025, -0.078),
      new THREE.Vector3(0, -Y, BOW_TIP_Z),
      new THREE.Vector3(0, -0.5, -0.095),
      new THREE.Vector3(0, -0.3, -0.042),
      new THREE.Vector3(0, -0.1, 0.004),
      new THREE.Vector3(0, 0, 0.012),
      new THREE.Vector3(0, 0.1, 0.004),
      new THREE.Vector3(0, 0.3, -0.042),
      new THREE.Vector3(0, 0.5, -0.095),
      new THREE.Vector3(0, Y, BOW_TIP_Z),
      new THREE.Vector3(0, Y + 0.025, -0.078),
    ]);
    const tube = new THREE.TubeGeometry(curve, 48, 1, 8);
    // seção elíptica: lâmina larga (x) e fina (z), afilando até as pontas; empunhadura mais grossa
    const p = tube.getAttribute('position') as THREE.BufferAttribute;
    const c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const ring = Math.floor(i / 9);
      const u = ring / 48;
      curve.getPointAt(u, c);
      const y = Math.abs(c.y);
      const k = Math.min(1, y / Y);
      const w = y < 0.075 ? 0.017 : 0.019 * (1 - k * 0.62);
      const t = y < 0.075 ? 0.016 : 0.012 * (1 - k * 0.45);
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * w, c.y + (p.getY(i) - c.y) * t, c.z + (p.getZ(i) - c.z) * t);
    }
    tube.computeVertexNormals();
    this.limbs = new THREE.Mesh(tube, m.darkWood);
    this.limbs.castShadow = true;
    // empunhadura de couro enrolado e pontas de chifre
    const gripG = new THREE.CylinderGeometry(0.0195, 0.0195, 0.13, 10, 6);
    const gp = gripG.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) {
      const yy = gp.getY(i), wrap = 1 + 0.06 * Math.abs(Math.sin(yy * 150));
      gp.setX(i, gp.getX(i) * wrap);
      gp.setZ(i, gp.getZ(i) * wrap * 0.92 + 0.012);
    }
    gripG.computeVertexNormals();
    const caps = mergeGeometries([1, -1].map((s) => new THREE.ConeGeometry(0.008, 0.045, 6).rotateX(s > 0 ? 0 : Math.PI).translate(0, s * (Y + 0.03), -0.074)))!;
    this.grip = new THREE.Mesh(mergeGeometries([gripG, caps])!, m.leather);
    // corda de linho encerado com volume
    const strG = new THREE.CylinderGeometry(0.0024, 0.0024, 1, 4, 1, true).translate(0, 0, 0);
    const strM = new THREE.MeshStandardMaterial({ color: 0xcfc6ae, roughness: 0.75 });
    this.strA = new THREE.Mesh(strG, strM);
    this.strB = new THREE.Mesh(strG, strM);
    const shaft = new THREE.CylinderGeometry(0.0045, 0.0045, 0.72, 5).rotateX(Math.PI / 2).translate(0, 0, 0.36);
    this.arrow = new THREE.Mesh(shaft, m.wood);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
    fl.position.set(0, 0, 0.72);
    this.flame = fl;
    this.arrow.add(fl);
    this.obj.add(this.limbs, this.grip, this.strA, this.strB, this.arrow);
    this.rest();
  }

  /** gripL/gripR: posições (espaço da raiz do personagem); fwd: frente do personagem. */
  update(gripL: THREE.Vector3, gripR: THREE.Vector3, fwd: THREE.Vector3, nocked: boolean, fire: boolean) {
    const d = gripL.clone().sub(gripR);
    const pull = d.length();
    const drawing = pull < 0.85 && pull > 0.25 && d.dot(fwd) > 0.1;
    const z = drawing ? d.normalize() : fwd.clone();
    const up = new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(up, z).normalize();
    const y = new THREE.Vector3().crossVectors(z, x).normalize();
    this.obj.position.copy(gripL);
    this.obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const tension = drawing ? Math.min(1, (0.72 - pull) / 0.45 + 0.4) : 0;
    // Bloco B: ao soltar, a corda passa do ponto de descanso e volta em
    // oscilação curta e amortecida (~0,25 s), e as lâminas acompanham.
    const now = (globalThis.performance?.now() ?? 0) / 1000;
    if (this.wasDrawing && !drawing && this.lastTension > 0.35) this.releasedAt = now;
    this.wasDrawing = drawing;
    this.lastTension = tension;
    const since = now - this.releasedAt;
    const ring = !drawing && since < 0.3 ? Math.exp(-since * 14) * Math.cos(since * 62) : 0;
    // as lâminas dobram para trás com a tensão (pontas recuam e se aproximam)
    this.limbs.scale.set(1, 1 - tension * 0.07, 1 + tension * 1.1 + ring * 0.35);
    const nockZ = drawing ? -pull : BOW_TIP_Z + ring * 0.09;
    this.setString(BOW_TIP_Y * (1 - tension * 0.07), BOW_TIP_Z * (1 + tension * 1.1), nockZ);
    this.arrow.visible = nocked && (this.lod === 0 || (fire && this.lod === 1));
    this.arrow.position.set(0, 0, nockZ);
    this.flame.visible = nocked && fire;
    this.strA.visible = this.strB.visible = this.lod === 0;
    this.grip.visible = this.lod < 2;
    this.obj.visible = this.lod < 2;
    this.limbs.castShadow = this.lod === 0;
  }
}

const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
