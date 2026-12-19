// Lâmina — Mortos da Mata (estilos-luta §2.9.7): samurais sombrios da floresta, com aparência de mortos
// (armadura laqueada podre, pano rasgado, pele cinza-esverdeada, lâmina lascada, corpo curvado) que guardam
// postos e lutam como samurais de verdade. Este arquivo só é lido pelo exportador (personagens.js).
//
// O corpo é o humano de 58 ossos (variante `branor`, a do samurai), para valerem as reações genéricas `xx*`
// e os clipes `mt*` de animacoes.js. Três visuais:
//  - morto: kabuto e menpo (máscara), dō e sode, katana lascada;
//  - mortoSemElmo: capuz e manto rasgados, rosto de morto à mostra, katana lascada;
//  - mortoLanca: kabuto sem máscara, armadura leve, meia lança quebrada numa mão.
// Saem como os outros humanos: lamina-godot/assets/personagens/<id>.glb e clipes.json (mesmo script de
// importação dos humanos, porque usam o mesmo esqueleto e as mesmas reações).
import * as T from "three";
import { INIMIGOS } from "../jornada/dados/inimigos.js";
import { criarYari } from "../jornada/kit/trajes.js";
import { MORTO_DESMEMBRA } from "./animacoes.js";

/** katana lascada e enferrujada (dentes fundos no fio) */
const KATANA_LASCADA = { lamina: 0.72, curva: 0.02, largura: 0.032, cabo: 0.25, tsuba: "quadrada", fio: "#6e675c", tsukaCor: "#24201b", gasta: 2.6, tsubaMat: "ferroGasto" };
const TINTA = { primary: "#24221d", secondary: "#3b2a22", skin: "#7c8872", hair: "#141612" };
const S = INIMIGOS.samurai;

const morto = (id, nome, traje, extra = {}) => ({
  id,
  variant: "branor",
  type: id,
  nota: `Morto da Mata: ${nome} (coroas/src/lamina/exportar/mortos.js)`,
  foe: { ...S, name: nome, traje, tint: TINTA, scale: 1.0 },
  albedo: podridao,
  antes: (L) => preparar(L, extra),
});

export const LOOKS_MORTOS = [
  morto("morto", "Morto da Mata", { cabeca: "kabuto", rosto: "menpo", peito: "do", ombros: "sode", cintura: "kusazuri", arma: KATANA_LASCADA, arma2: "saya" }),
  morto("mortoSemElmo", "Morto da Mata (sem elmo)", { cabeca: "capuzRasgado", peito: "do", cintura: "kusazuri", arma: KATANA_LASCADA }),
  morto("mortoLanca", "Morto da Mata (lança quebrada)", { cabeca: "kabuto", peito: "okegawa", ombros: "sodeLeve", cintura: "kusazuriLeve", avental: "panoCinza:#34352c", arma: null }, { lancaQuebrada: true }),
];

// ---------------------------------------------------------------------------------------- textura
const fr = (x) => x - Math.floor(x);
const h2 = (x, y) => fr(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
function ruido(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => 0.55 * ruido(x, y) + 0.3 * ruido(x * 2.1, y * 2.1) + 0.15 * ruido(x * 4.3, y * 4.3);

/**
 * Podridão assada no albedo do corpo (chamado por bakedAlbedo depois da tinta): manchas escuras e
 * esverdeadas na pele (canal de classe 0 do ORM) e sujeira/mofo no pano e no couro; sem vermelho.
 */
function podridao(D, w, h, O) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const n = fbm((x / w) * 14, (y / h) * 14);
      const veia = Math.max(0, 1 - Math.abs(ruido((x / w) * 40, (y / h) * 40) - 0.5) * 18) * 0.35;
      // pele e couro (tons quentes) viram cinza-esverdeado de morto
      const quente = D[i] > D[i + 2] * 1.12 && D[i] >= D[i + 1];
      const pele = Math.min(4, Math.floor((O[i] / 255) * 4 + 0.5)) === 0 || quente;
      const escuro = pele ? 0.62 + 0.38 * n - veia * 0.5 : 0.55 + 0.45 * n;
      const mofo = Math.max(0, n - 0.55) * (pele ? 0.9 : 0.6);
      let r = D[i] * escuro, g = D[i + 1] * escuro, b = D[i + 2] * escuro;
      // mofo cinza-esverdeado
      r = r * (1 - mofo) + 70 * mofo;
      g = g * (1 - mofo) + 84 * mofo;
      b = b * (1 - mofo) + 64 * mofo;
      if (quente) {
        const l = 0.3 * r + 0.59 * g + 0.11 * b;
        r = l * 0.86;
        g = l * 1.0;
        b = l * 0.8;
      }
      // tira o vermelho (sangue e laca vermelha ficam marrom-escuro)
      const m = (r + g + b) / 3;
      if (r > g * 1.15) r = m + (r - m) * 0.35;
      D[i] = r;
      D[i + 1] = g;
      D[i + 2] = b;
    }
}

// ---------------------------------------------------------------------------------------- montagem
const LACA_PODRE = new T.Color("#3a3f33");
/**
 * Chamado logo depois de montar o visual (antes da amostragem dos clipes):
 *  - peças do traje e arma: material clonado, cor puxada para o cinza-esverdeado, mais áspero, menos metal;
 *  - mortoLanca: meia yari quebrada presa na mão direita;
 *  - mtDeath / mtDeathArm: trilha de escala que some com a cabeça / o braço direito no evento.
 */
function preparar(L, extra) {
  const a = L.a;
  if (extra.lancaQuebrada) {
    const y = criarYari({ comp: 1.25, atras: 0.32, haste: "madeiraLaca" });
    // a ponta da haste quebrada: lascas finas
    const lascas = new T.Group();
    for (let k = 0; k < 5; k++) {
      const c = new T.Mesh(new T.ConeGeometry(0.006, 0.05 + 0.03 * h2(k, 3), 3), new T.MeshStandardMaterial({ color: "#3a2a1e", roughness: 1 }));
      c.position.set(0.008 * Math.cos(k * 1.3), -0.32 - 0.02, 0.008 * Math.sin(k * 1.3));
      c.rotation.set(Math.PI + 0.3 * (h2(k, 1) - 0.5), 0, 0.3 * (h2(k, 2) - 0.5));
      lascas.add(c);
    }
    y.add(lascas);
    a.attachObject("main", y, "rightFist");
    L.weapon = y;
  }
  const corpo = a.inst?.lods?.[0];
  a.root.traverse((o) => {
    if (!o.isMesh || o === corpo || a.inst?.lods?.includes(o)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const novos = mats.map((m) => {
      if (!m || !m.color) return m;
      const c = m.clone();
      c.color = m.color.clone().lerp(LACA_PODRE, 0.68).multiplyScalar(0.72);
      if ("roughness" in c) c.roughness = Math.min(1, (m.roughness ?? 0.5) + 0.28);
      if ("metalness" in c && c.metalness > 0.4) c.metalness *= 0.55;
      return c;
    });
    o.material = Array.isArray(o.material) ? novos : novos[0];
  });
  // osso (ou nó de anexo, como a arma `slot_main`) que some no evento: escala ~0 a partir de u
  for (const [nome, lista] of Object.entries(MORTO_DESMEMBRA)) {
    const clip = a.clips.get(nome);
    if (!clip) continue;
    for (const [no, u] of lista) {
      if (clip.tracks.some((t) => t.name === no + ".scale")) continue;
      const t = u * clip.duration, e = 1 / 60, z = 0.001;
      clip.tracks.push(new T.VectorKeyframeTrack(`${no}.scale`, [0, t - e, t, clip.duration], [1, 1, 1, 1, 1, 1, z, z, z, z, z, z]));
    }
  }
}
