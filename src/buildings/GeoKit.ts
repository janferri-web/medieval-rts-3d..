import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Kit de geometria arquitetônica com UVs métricas (1 unidade de UV = `tile` metros),
 * para que as texturas de cantaria/telhado/madeira mantenham escala real em qualquer peça.
 */
export class GeoBucket {
  private parts: THREE.BufferGeometry[] = [];
  constructor(readonly tile: number) {}
  add(g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    const gg = g.index ? g.toNonIndexed() : g;
    if (m) gg.applyMatrix4(m);
    if (!gg.getAttribute('uv')) gg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(gg.getAttribute('position').count * 2), 2));
    for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k);
    this.parts.push(gg);
  }
  build(): THREE.BufferGeometry | null {
    if (!this.parts.length) return null;
    const g = mergeGeometries(this.parts)!;
    g.computeBoundingSphere();
    return g;
  }
}

/** Caixa com UV em metros por face. */
export function box(w: number, h: number, d: number, tile = 1): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // ordem das faces do BoxGeometry: +x, -x, +y, -y, +z, -z (4 vértices cada)
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
    }
  return g;
}

/** Cilindro (torre) com UV métrica. */
export function tube(r0: number, r1: number, h: number, seg: number, tile: number, open = true): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, Math.max(1, Math.round(h / 1.5)), open);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const circ = Math.PI * 2 * Math.max(r0, r1);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * circ) / tile, (uv.getY(i) * h) / tile);
  return g;
}

/** Telhado cônico com leve curvatura (sino) e beiral. */
export function coneRoof(r: number, h: number, seg: number, tile: number, flare = 0.25): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const rr = r * (1 - t) * (1 + flare * (1 - t) * t * 0.0) + r * flare * Math.pow(1 - t, 4) * 0.25;
    pts.push(new THREE.Vector2(Math.max(0.001, rr * (1 - 0.18 * Math.sin(Math.PI * t))), t * h));
  }
  const g = new THREE.LatheGeometry(pts, seg);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const slant = Math.hypot(r, h);
  for (let i = 0; i < uv.count; i++) {
    const y = p.getY(i);
    const ang = Math.atan2(p.getX(i), p.getZ(i));
    uv.setXY(i, (ang * r * 0.5) / tile, ((h - y) / h) * (slant / tile));
  }
  return g;
}

/** Telhado de duas águas (cumeeira ao longo de X), com beiral e espessura. */
export function gableRoof(w: number, d: number, h: number, over: number, tile: number): THREE.BufferGeometry {
  const hw = w / 2 + over;
  const hd = d / 2 + over;
  const sl = Math.hypot(hd, h);
  const t = 0.18;
  const pos: number[] = [];
  const uv: number[] = [];
  const quad = (a: number[], b: number[], c: number[], dd: number[], ua: number[], ub: number[], uc: number[], ud: number[]) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...dd);
    uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
  };
  const eaveY = -over * (h / (d / 2));
  // águas
  for (const s of [1, -1]) {
    const a = [-hw, eaveY, s * hd], b = [hw, eaveY, s * hd], c = [hw, h, 0], dd = [-hw, h, 0];
    if (s > 0) quad(a, b, c, dd, [0, 0], [(2 * hw) / tile, 0], [(2 * hw) / tile, sl / tile], [0, sl / tile]);
    else quad(b, a, dd, c, [0, 0], [(2 * hw) / tile, 0], [(2 * hw) / tile, sl / tile], [0, sl / tile]);
    // espessura (beiral) e face inferior
    const a2 = [-hw, eaveY - t, s * hd], b2 = [hw, eaveY - t, s * hd];
    if (s > 0) quad(a2, b2, b, a, [0, 0], [(2 * hw) / tile, 0], [(2 * hw) / tile, t / tile], [0, t / tile]);
    else quad(b2, a2, a, b, [0, 0], [(2 * hw) / tile, 0], [(2 * hw) / tile, t / tile], [0, t / tile]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Empena triangular (parede sob o telhado de duas águas), no plano XY, frente +Z. */
export function gableWall(d: number, h: number, thick: number, tile: number): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(-d / 2, 0);
  sh.lineTo(d / 2, 0);
  sh.lineTo(0, h);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2);
  scaleUV(g, 1 / tile);
  return g;
}

export function scaleUV(g: THREE.BufferGeometry, k: number) {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
  return g;
}

/** Parede com abertura em arco (portão): plano XY, espessura em Z. */
export function archedWall(w: number, h: number, thick: number, gateW: number, gateH: number, tile: number): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, 0);
  sh.lineTo(-gateW / 2, 0);
  const springY = gateH - gateW / 2;
  sh.lineTo(-gateW / 2, springY);
  sh.absarc(0, springY, gateW / 2, Math.PI, 0, true);
  sh.lineTo(gateW / 2, 0);
  sh.lineTo(w / 2, 0);
  sh.lineTo(w / 2, h);
  sh.lineTo(-w / 2, h);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 14 });
  g.translate(0, 0, -thick / 2);
  scaleUV(g, 1 / tile);
  return g;
}

/** Arco de pedra (aduelas) em volta de uma abertura. */
export function archRing(gateW: number, gateH: number, depth: number, width: number, tile: number): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  const springY = gateH - gateW / 2;
  const R = gateW / 2 + width;
  sh.moveTo(-R, 0);
  sh.lineTo(-R, springY);
  sh.absarc(0, springY, R, Math.PI, 0, true);
  sh.lineTo(R, 0);
  sh.lineTo(gateW / 2, 0);
  sh.lineTo(gateW / 2, springY);
  sh.absarc(0, springY, gateW / 2, 0, Math.PI, false);
  sh.lineTo(-gateW / 2, 0);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 14 });
  scaleUV(g, 1 / tile);
  return g;
}
