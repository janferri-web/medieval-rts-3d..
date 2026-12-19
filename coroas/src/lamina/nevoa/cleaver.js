import * as T from "three";

/**
 * Cutelo gigante do Espadachim da Névoa (arma provisória, trocável por um modelo definitivo).
 * Lâmina larga e reta de cutelo com o dorso alinhado ao cabo, ponta cortada em diagonal, um furo
 * em gota perto da ponta, uma fenda junto ao calcanhar e dentes no dorso. Desenho próprio, no
 * espírito das espadas-cutelo gigantes, sem copiar uma arma específica.
 * Eixos: +Y = do cabo para a ponta (como as outras espadas do jogo), fio para +X, espessura em Z.
 * A origem é o ponto onde a mão direita segura.
 */
const LEN = 1.62, WIDTH = 0.36, HEEL = 0.07;

let cache = null;
function geometry() {
  if (cache) return cache;
  const s = new T.Shape();
  s.moveTo(0, HEEL);
  s.lineTo(WIDTH * 0.86, HEEL + 0.02);
  s.quadraticCurveTo(WIDTH, HEEL + 0.03, WIDTH, HEEL + 0.12);
  s.lineTo(WIDTH, LEN - 0.17);
  // ponta cortada em diagonal (fio mais curto que o dorso)
  s.lineTo(0.05, LEN);
  s.lineTo(0, LEN - 0.03);
  // dorso: três dentes largos no meio da lâmina
  const teeth = [0.98, 0.84, 0.7];
  for (const y of teeth) {
    s.lineTo(0, y + 0.045);
    s.lineTo(0.045, y + 0.02);
    s.lineTo(0.045, y - 0.02);
    s.lineTo(0, y - 0.045);
  }
  s.lineTo(0, HEEL);
  // furo em gota perto da ponta
  const h = new T.Path();
  const cx = WIDTH * 0.5, cy = LEN - 0.34;
  h.moveTo(cx, cy + 0.13);
  h.quadraticCurveTo(cx + 0.085, cy - 0.01, cx, cy - 0.07);
  h.quadraticCurveTo(cx - 0.085, cy - 0.01, cx, cy + 0.13);
  s.holes.push(h);
  // fenda junto ao calcanhar
  const f = new T.Path();
  f.moveTo(0.1, HEEL + 0.1);
  f.lineTo(0.24, HEEL + 0.1);
  f.lineTo(0.24, HEEL + 0.14);
  f.lineTo(0.1, HEEL + 0.14);
  f.lineTo(0.1, HEEL + 0.1);
  s.holes.push(f);
  const blade = new T.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1, curveSegments: 6 });
  blade.translate(0, 0, -0.008);
  // fio afiado: afina a espessura em direção ao +X (bisel)
  const p = blade.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const k = 1 - 0.8 * T.MathUtils.smoothstep(x, WIDTH * 0.55, WIDTH);
    p.setZ(i, p.getZ(i) * k);
  }
  blade.computeVertexNormals();
  const grip = new T.CylinderGeometry(0.021, 0.024, 0.42, 10).translate(0, -0.15, 0);
  const wraps = [];
  for (let i = 0; i < 6; i++) wraps.push(new T.TorusGeometry(0.025, 0.005, 5, 10).rotateX(Math.PI / 2).translate(0, -0.3 + i * 0.06, 0));
  const pommel = new T.TorusGeometry(0.03, 0.009, 6, 12).translate(0, -0.39, 0);
  const guard = new T.BoxGeometry(0.11, 0.035, 0.05).translate(0.02, 0.05, 0);
  cache = { blade, grip, wraps, pommel, guard };
  return cache;
}

export function createCleaver() {
  const g = geometry();
  const steel = new T.MeshStandardMaterial({ color: 0xbfc6cc, metalness: 0.75, roughness: 0.32 });
  const wrap = new T.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.9 });
  const iron = new T.MeshStandardMaterial({ color: 0x3d4146, metalness: 0.6, roughness: 0.5 });
  const root = new T.Group();
  const add = (geo, mat) => {
    const m = new T.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };
  add(g.blade, steel);
  add(g.grip, wrap);
  for (const w of g.wraps) add(w, iron);
  add(g.pommel, iron);
  add(g.guard, iron);
  root.userData.kind = "cutelo";
  return root;
}
