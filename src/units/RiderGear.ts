import * as THREE from 'three';
import { patchMaterial } from '../render/Materials';
import type { EquipmentMaterials } from './Equipment';

/**
 * Equipamento próprio dos cavaleiros (etapa 5, revisão): capa de lã com barra bordada, elmo de
 * torneio fechado com penacho (cavalaria pesada), peitoral e espaldares de aço com debrum dourado,
 * lança de cavalaria com flâmula. Tudo procedural, preso aos ossos do avatar (peito/cabeça/mãos).
 * Coordenadas no referencial do osso (pessoa em escala real, frente = +z).
 */

let MATS: { gold: THREE.MeshStandardMaterial; plume: THREE.MeshStandardMaterial; cloak: Map<string, THREE.MeshStandardMaterial>; pennon: THREE.MeshStandardMaterial } | null = null;
function mats() {
  if (MATS) return MATS;
  MATS = {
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
    c.fillStyle = '#8c1d1a';
    c.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 21) {
      const g = c.createLinearGradient(x, 0, x + 21, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.18)');
      g.addColorStop(0.55, 'rgba(255,220,200,0.07)');
      g.addColorStop(1, 'rgba(0,0,0,0.18)');
      c.fillStyle = g;
      c.fillRect(x, 0, 21, 256);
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

/**
 * Capa: cai dos ombros pelas costas e se abre sobre a garupa do cavalo (montado) — dobras
 * verticais suaves e barra levemente ondulada. Origem = osso do peito.
 */
export function cloak(kingdom: THREE.Color, patterned: boolean, mounted = true): THREE.Mesh {
  const M = mats();
  const key = `${kingdom.getHexString()}${patterned ? 'p' : ''}`;
  let mat = M.cloak.get(key);
  if (!mat) {
    mat = patchMaterial(new THREE.MeshStandardMaterial({ map: cloakTex(kingdom, patterned), side: THREE.DoubleSide, roughness: 0.92 }), {}) as THREE.MeshStandardMaterial;
    M.cloak.set(key, mat);
  }
  const nA = 16, nY = 12;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const L = mounted ? 0.82 : 1.05;
  for (let j = 0; j <= nY; j++) {
    const s = j / nY;
    const y = 0.2 - s * L;
    for (let i = 0; i <= nA; i++) {
      const u = i / nA;
      const a = (u - 0.5) * (2.7 - s * 0.5); // envolve os ombros no alto
      const fold = 0.018 * Math.sin(u * Math.PI * 7) * s;
      const r = 0.15 + s * (mounted ? 0.2 : 0.12) + fold;
      // montado: a capa se afasta para trás sobre a garupa
      const back = mounted ? 0.32 * s * s : 0.05 * s;
      const x = Math.sin(a) * r * (1.25 - 0.15 * s);
      const z = -Math.cos(a) * r - 0.04 - back;
      pos.push(x, y + (mounted ? -0.05 * Math.sin(u * Math.PI) * s : 0) + 0.01 * Math.sin(u * 13) * s, z);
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
  // gola enrolada com broche
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 16, Math.PI * 1.25), mat);
  collar.rotation.set(Math.PI / 2, 0, Math.PI * 1.125 - Math.PI / 2);
  collar.position.set(0, 0.2, -0.02);
  collar.scale.set(1.2, 1, 1);
  m.add(collar);
  for (const s of [1, -1]) {
    const brooch = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), M.gold);
    brooch.position.set(s * 0.15, 0.19, 0.06);
    m.add(brooch);
  }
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
  mk(shell, eq.steel, 0, -0.01, 0);
  mk(new THREE.SphereGeometry(0.13, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1.03), eq.steel, 0, 0.125, 0);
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

/** peitoral e espaldares de aço com debrum dourado; origem = osso do peito */
export function plateArmor(eq: EquipmentMaterials): THREE.Group {
  const M = mats();
  const g = new THREE.Group();
  const breast = new THREE.SphereGeometry(0.2, 18, 10, -Math.PI * 0.55, Math.PI * 1.1, Math.PI * 0.18, Math.PI * 0.6).scale(1.0, 1.35, 0.78);
  const b = new THREE.Mesh(breast, eq.steel);
  b.material = eq.steel;
  b.position.set(0, -0.04, 0.0);
  b.castShadow = true;
  g.add(b);
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 8, Math.PI * 0.45, Math.PI * 1.1, Math.PI * 0.2, Math.PI * 0.55).scale(1.0, 1.3, 0.72), eq.steel);
  back.position.set(0, -0.04, 0.0);
  g.add(back);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.009, 4, 20, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI), M.gold);
  rim.position.set(0, 0.15, 0.0);
  rim.scale.set(1.1, 1, 0.9);
  g.add(rim);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 4, 24).rotateX(Math.PI / 2), M.gold);
  belt.position.set(0, -0.28, 0.0);
  belt.scale.set(1, 1, 0.82);
  g.add(belt);
  // espaldares (ombros)
  for (const s of [1, -1]) {
    const pa = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1.05, 0.8, 1.15), eq.steel);
    pa.position.set(s * 0.2, 0.13, -0.01);
    pa.rotation.z = -s * 0.5;
    pa.castShadow = true;
    g.add(pa);
    const pr = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.007, 4, 18), M.gold);
    pr.position.copy(pa.position);
    pr.rotation.set(Math.PI / 2, -s * 0.5, 0);
    pr.rotation.set(Math.PI / 2 + 0, s * 0.5, 0);
    g.add(pr);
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
  mk(new THREE.ConeGeometry(0.07, 0.24, 12, 1, true).translate(0, -0.05, 0), eq.steel);
  mk(new THREE.ConeGeometry(0.022, 0.24, 4).translate(0, 2.67, 0), eq.steel);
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
