import * as T from "three";

/**
 * Espada do General Silencioso: lâmina longa, estreita e curva (fio no lado convexo), guarda oval
 * pequena e cabo longo para as duas mãos; bainha laqueada na cintura. Desenho próprio.
 *
 * Duas peças (trocáveis por modelos definitivos):
 *  - `sword`: a espada na mão. Eixos como as outras espadas do jogo: +Y = do cabo para a ponta, fio
 *    para +X, origem onde a mão direita segura (logo abaixo da guarda);
 *  - `scabbard`: a bainha com a empunhadura de fora (espada guardada). Origem na boca da bainha;
 *    +Y = para dentro da bainha (rumo à ponteira); o cabo sai para −Y. `userData.mouth` marca a boca.
 * A vista alterna as duas: guardada = cabo na bainha; sacada = espada na mão (e a bainha vazia).
 */
const L = 0.94, W = 0.034, SORI = 0.03, Y0 = 0.065;
const GRIP = 0.27;

let cache = null;
function geometry() {
  if (cache) return cache;
  // lâmina: dorso curvado (para −X conforme sobe) e fio no lado convexo (+X); ponta (kissaki) inclinada
  const s = new T.Shape();
  const N = 18;
  const off = (t) => -SORI * t * t;
  const tipT = 1 - 0.075 / L;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * tipT;
    const wd = W * (1 - 0.28 * t);
    pts.push([off(t) + wd, Y0 + t * L]);
  }
  // ponta: o fio sobe curvando até o dorso
  const tw = W * 0.72;
  const tb = off(tipT);
  pts.push([tb + tw * 0.75, Y0 + L - 0.035]);
  pts.push([tb + tw * 0.35, Y0 + L - 0.012]);
  pts.push([off(1) + 0.002, Y0 + L]);
  s.moveTo(0, Y0);
  for (const [x, y] of pts) s.lineTo(x, y);
  for (let i = N; i >= 0; i--) {
    const t = (i / N) * tipT;
    s.lineTo(off(t), Y0 + t * L);
  }
  const blade = new T.ExtrudeGeometry(s, { depth: 0.0068, bevelEnabled: true, bevelThickness: 0.0016, bevelSize: 0.0016, bevelSegments: 1, curveSegments: 4 });
  blade.translate(0, 0, -0.0034);
  // fio: afina a espessura em direção ao lado do fio
  const p = blade.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const t = Math.min(1, Math.max(0, (y - Y0) / L));
    const xr = (p.getX(i) - off(t)) / (W * (1 - 0.28 * t));
    const k = 1 - 0.85 * T.MathUtils.smoothstep(xr, 0.35, 1);
    p.setZ(i, p.getZ(i) * k);
  }
  blade.computeVertexNormals();
  // linha de têmpera (faixa clara ondulada perto do fio)
  const hs = new T.Shape();
  const M = 24;
  for (let i = 0; i <= M; i++) {
    const t = (i / M) * tipT;
    const wd = W * (1 - 0.28 * t);
    const x = off(t) + wd * (0.55 + 0.06 * Math.sin(i * 1.9));
    i === 0 ? hs.moveTo(x, Y0 + 0.01) : hs.lineTo(x, Y0 + t * L);
  }
  for (let i = M; i >= 0; i--) {
    const t = (i / M) * tipT;
    hs.lineTo(off(t) + W * (1 - 0.28 * t) * 0.93, Y0 + t * L);
  }
  const hamon = new T.ShapeGeometry(hs, 2);
  hamon.translate(0, 0, 0.0036);
  // guarda oval, colar e cabo trançado
  const tsuba = new T.CylinderGeometry(0.042, 0.042, 0.009, 18).scale(1, 1, 0.78).translate(0, 0.045, 0);
  const habaki = new T.BoxGeometry(W + 0.006, 0.03, 0.011).translate(W / 2 - 0.002, Y0 + 0.008, 0);
  const tsuka = new T.CylinderGeometry(0.0155, 0.0165, GRIP, 8).scale(1.15, 1, 0.85).translate(0, 0.04 - GRIP / 2, 0);
  const wraps = [];
  for (let i = 0; i < 9; i++) {
    const y = 0.025 - (i + 0.5) * (GRIP - 0.03) / 9;
    wraps.push(new T.BoxGeometry(0.036, 0.009, 0.03).rotateY(i % 2 ? 0.6 : -0.6).translate(0, y, 0));
  }
  const kashira = new T.CylinderGeometry(0.0175, 0.016, 0.02, 10).scale(1.15, 1, 0.85).translate(0, 0.04 - GRIP - 0.005, 0);
  // bainha: tubo achatado que segue a curva, boca reforçada e ponteira
  const SL = L + 0.035;
  const sp = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    sp.push(new T.Vector3(W / 2 + off(t), t * SL, 0)); // segue a curva da lâmina guardada
  }
  const curve = new T.CatmullRomCurve3(sp);
  const saya = new T.TubeGeometry(curve, 20, 0.024, 8, false);
  saya.scale(1, 1, 0.72);
  const koi = new T.CylinderGeometry(0.029, 0.029, 0.026, 12).scale(1, 1, 0.75).translate(W / 2, 0.012, 0);
  const kojiri = new T.SphereGeometry(0.026, 10, 6).scale(1, 1.4, 0.74).translate(W / 2 - SORI, SL, 0);
  const sageo = new T.TorusGeometry(0.03, 0.006, 5, 10).rotateY(Math.PI / 2).translate(W / 2 - 0.02, 0.12, 0);
  cache = { blade, hamon, tsuba, habaki, tsuka, wraps, kashira, saya, koi, kojiri, sageo };
  return cache;
}

function mats() {
  return {
    steel: new T.MeshStandardMaterial({ color: 0xd6dde3, metalness: 0.85, roughness: 0.18 }),
    temper: new T.MeshStandardMaterial({ color: 0xf4f7fa, metalness: 0.4, roughness: 0.35, transparent: true, opacity: 0.55, depthWrite: false }),
    iron: new T.MeshStandardMaterial({ color: 0x2c2a28, metalness: 0.65, roughness: 0.45 }),
    gold: new T.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.8, roughness: 0.35 }),
    wrap: new T.MeshStandardMaterial({ color: 0x1c2733, roughness: 0.85 }),
    ray: new T.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.7 }),
    lacquer: new T.MeshStandardMaterial({ color: 0x1a0f0e, metalness: 0.2, roughness: 0.22 }),
    cord: new T.MeshStandardMaterial({ color: 0x7a1c1c, roughness: 0.8 }),
  };
}

function hilt(g, m, root) {
  const add = (geo, mat) => {
    const o = new T.Mesh(geo, mat);
    o.castShadow = true;
    root.add(o);
    return o;
  };
  add(g.tsuba, m.iron);
  add(g.habaki, m.gold);
  add(g.tsuka, m.ray);
  for (const w of g.wraps) add(w, m.wrap);
  add(g.kashira, m.iron);
  return add;
}

/** Espada na mão (+Y = ponta). `userData.blade` = grupo da lâmina (a vista pode esticá-lo/encolhê-lo). */
export function createKatana() {
  const g = geometry(), m = mats();
  const root = new T.Group();
  const add = hilt(g, m, root);
  const blade = new T.Group();
  root.add(blade);
  const b = new T.Mesh(g.blade, m.steel);
  b.castShadow = true;
  blade.add(b);
  blade.add(new T.Mesh(g.hamon, m.temper));
  void add;
  root.userData.kind = "katana";
  root.userData.blade = blade;
  root.userData.len = Y0 + L;
  return root;
}

/**
 * Bainha com a espada guardada. Origem na boca; +Y local = para dentro (rumo à ponteira).
 * `userData.hilt` = o cabo de fora (some quando a espada está na mão).
 */
export function createScabbard() {
  const g = geometry(), m = mats();
  const root = new T.Group();
  const add = (geo, mat, parent = root) => {
    const o = new T.Mesh(geo, mat);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  add(g.saya, m.lacquer);
  add(g.koi, m.iron);
  add(g.kojiri, m.iron);
  add(g.sageo, m.cord);
  // cabo de fora: o mesmo cabo da espada; a guarda encosta na boca e o cabo sai para −Y
  const h = new T.Group();
  h.position.y = -0.05;
  hilt(g, m, h);
  root.add(h);
  root.userData.kind = "saya";
  root.userData.hilt = h;
  root.userData.len = L + 0.035;
  return root;
}

export const KATANA = { len: Y0 + L, grip: GRIP };
