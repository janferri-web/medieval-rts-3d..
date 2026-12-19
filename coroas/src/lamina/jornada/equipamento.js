// Equipamento da jornada: como peso, comprimento e equilíbrio de cada arma viram tempos de golpe,
// fôlego, impacto e mobilidade (curvas configuráveis em BALANCO), como a carga total afeta o corpo,
// e o inventário (guardar, examinar, comparar e equipar). Sem dependência de renderização.
import { ARMAS, ESPECIAIS, GOLPES_DUAS } from './dados/armas.js';
import { ARMADURAS, TECNICAS, OUTROS } from './dados/equipamentos.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** curva linear por partes: pts = [[x, y], ...] em ordem crescente de x */
export function curva(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    if (x <= x1) {
      const [x0, y0] = pts[i - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return pts[pts.length - 1][1];
}

/**
 * Curvas de balanceamento. `inercia` = peso × (comprimento × (0,5 + equilíbrio))², relativa à katana do
 * andarilho: é o que o braço sente para acelerar e frear a lâmina. Cada efeito é uma curva sobre ela.
 */
export const BALANCO = {
  referencia: { peso: 1.15, comprimento: 1.0, equilibrio: 0.38 },
  // fator de tempo da preparação (até o impacto) e da recuperação (depois do impacto)
  preparo: [[0.3, 0.8], [0.6, 0.88], [1, 1], [1.6, 1.14], [2.4, 1.28], [4.5, 1.5], [7, 1.66]],
  recuperacao: [[0.3, 0.74], [0.6, 0.85], [1, 1], [1.6, 1.2], [2.4, 1.38], [4.5, 1.62], [7, 1.85]],
  // fôlego por golpe (multiplica o custo base do golpe)
  folego: [[0.3, 0.58], [0.6, 0.76], [1, 1], [1.6, 1.3], [2.4, 1.55], [4.5, 1.7], [7, 1.85]],
  // quanto o corpo avança no golpe (lâminas pesadas prendem os pés)
  avanco: [[0.3, 1.12], [1, 1], [2.4, 0.86], [7, 0.7]],
  // capacidade de interromper o adversário (multiplica o empurrão e o abalo)
  interrompe: [[0.3, 0.7], [1, 1], [2.4, 1.3], [7, 1.6]],
  // carga: fração da capacidade → multiplicadores
  capacidade: 24, // kg confortáveis (armas equipadas + armadura + o que carrega)
  carga: {
    corrida: [[0, 1], [0.4, 1], [0.7, 0.97], [1, 0.93], [1.3, 0.85]],
    aceleracao: [[0, 1.05], [0.4, 1], [0.7, 0.92], [1, 0.82], [1.3, 0.7]],
    esquiva: [[0, 1.04], [0.4, 1], [0.7, 0.94], [1, 0.86], [1.3, 0.74]], // distância da esquiva
    esquivaTempo: [[0, 0.96], [0.4, 1], [0.7, 1.05], [1, 1.12], [1.3, 1.22]],
    folego: [[0, 1.1], [0.4, 1], [0.7, 0.9], [1, 0.78], [1.3, 0.62]], // recuperação do fôlego
    giro: [[0, 1.05], [0.5, 1], [1, 0.85], [1.3, 0.75]],
  },
  // peso da arma ativa sobre o passo em combate (andar travado, girar)
  armaPasso: [[0.5, 1.03], [1.2, 1], [2, 0.95], [3, 0.88]],
};

/** Fôlego: custos base por golpe e por ação. */
export const FOLEGO = {
  max: 100,
  regen: 38, // por segundo
  espera: 0.55, // depois de gastar, espera antes de voltar
  regenGuarda: 0.45, // segurando a defesa, recupera mais devagar
  exausto: 1.1, // zerou: tempo sem poder agir com força
  golpes: { L1: 9, L2: 9, L3: 10, L4: 15, K1: 7, K: 8, H: 18, H2: 17, HC: 28, R: 14, C: 10, U: 12, T: 18, JF: 20, JA: 14, JG: 16, P: 14, especial: 30 },
  esquiva: 16,
  abaixar: 10,
  pulo: 8,
  corrida: 9, // por segundo
  guardaPorDano: 0.8, // por ponto de dano defendido
  aparoPerfeito: -6, // o aparo perfeito devolve um pouco
  arco: 6,
};

/** Estatísticas derivadas de uma arma (com as curvas). */
export function derivar(arma) {
  const R = BALANCO.referencia;
  const momento = (a) => a.peso * (a.comprimento * (0.5 + a.equilibrio)) ** 2;
  const inercia = momento(arma) / momento(R);
  const preparo = curva(BALANCO.preparo, inercia);
  const recuperacao = curva(BALANCO.recuperacao, inercia);
  const folego = curva(BALANCO.folego, inercia);
  return {
    arma,
    inercia,
    preparo,
    recuperacao,
    folego,
    avanco: curva(BALANCO.avanco, inercia),
    interrompe: curva(BALANCO.interrompe, inercia) * arma.impacto,
    dano: arma.dano / 12,
    postura: arma.postura / 9,
    alcance: arma.alcance / 2.35,
    arco: arma.arco / 120,
    // velocidade de ataque exibida: golpes por segundo no combo □ (relativo à referência)
    velocidade: 1 / (0.45 * preparo + 0.55 * recuperacao),
    passo: curva(BALANCO.armaPasso, arma.peso),
  };
}

const deriveCache = new Map();
export function armaDerivada(id) {
  let d = deriveCache.get(id);
  if (!d) deriveCache.set(id, (d = derivar(ARMAS[id])));
  return d;
}

/** Um golpe base adaptado à arma: tempos, dano, postura, alcance, arco, impacto, fôlego. */
export function golpeComArma(d, key, base) {
  const A = d.arma;
  let src = base;
  if (A.golpes === 'duas' && GOLPES_DUAS[key]) src = GOLPES_DUAS[key];
  const prep = d.preparo, rec = d.recuperacao;
  const hit = src.hit * prep;
  const m = {
    ...src,
    hit,
    dur: hit + (src.dur - src.hit) * rec,
    cancel: hit + (src.cancel - src.hit) * rec,
    dmg: src.dmg * (A.golpes === 'duas' && GOLPES_DUAS[key] ? A.dano / 8 : d.dano),
    post: src.post * (A.golpes === 'duas' && GOLPES_DUAS[key] ? A.postura / 7 : d.postura),
    range: src.range * (A.golpes === 'duas' && GOLPES_DUAS[key] ? A.alcance / 2.15 : d.alcance),
    arc: Math.min(360, src.arc * (src.arc >= 360 ? 1 : d.arco)),
    push: src.push * d.interrompe,
    lunge: src.lunge * d.avanco,
    lungeT: [src.lungeT[0] * prep, src.lungeT[1] * prep],
    stop: src.stop * (0.7 + 0.3 * d.interrompe),
    folego: (FOLEGO.golpes[key] ?? 10) * d.folego,
    arma: A.id,
  };
  if (src.hits) m.hits = src.hits.map((h) => ({ ...h, t: h.t * prep, dmg: h.dmg * (m.dmg / src.dmg), post: h.post * (m.post / src.post), ...(h.range ? { range: h.range * (m.range / src.range) } : {}) }));
  if (src.leap) m.leap = { ...src.leap, t0: src.leap.t0 * prep, t1: src.leap.t1 * prep };
  if (src.trail) m.trail = [src.trail[0] * prep, src.trail[1] * prep];
  // pesadas: o impacto do golpe forte segura mais o adversário
  if (A.tipo === 'odachi' || A.tipo === 'katanaPesada') m.heavyArmor = true;
  return m;
}

/** Golpe especial da arma (segurar defesa + △). */
export function especialDaArma(d) {
  const e = d.arma.especial && ESPECIAIS[d.arma.especial.id];
  if (!e) return null;
  const m = golpeComArma({ ...d, arma: { ...d.arma, golpes: 'katana' } }, 'especial', e);
  m.folego = e.fol * Math.sqrt(d.folego);
  m.especial = d.arma.especial.id;
  return m;
}

// ------------------------------------------------------------------------------- inventário
export function itemDef(id) {
  return ARMAS[id] ? { kind: 'arma', ...ARMAS[id] } : ARMADURAS[id] ? { kind: 'armadura', ...ARMADURAS[id] } : TECNICAS[id] ? { kind: 'tecnica', ...TECNICAS[id] } : OUTROS[id] ? { kind: 'outro', ...OUTROS[id] } : null;
}

export function novoInventario() {
  return {
    itens: [{ uid: 1, id: 'andarilho' }, { uid: 2, id: 'viagem' }],
    proximo: 3,
    equip: { arma: 'andarilho', secundaria: null, armadura: 'viagem' },
    tecnicas: new Set(Object.values(TECNICAS).filter((t) => t.inicial).map((t) => t.id)),
    moedas: 0,
    ervas: 0,
    novos: [],
  };
}

/** Guarda um item encontrado. Técnicas viram aprendizado; moedas e ervas somam. */
export function guardar(inv, id, qtd = 1) {
  const def = itemDef(id);
  if (!def) return null;
  if (def.kind === 'tecnica') {
    inv.tecnicas.add(id);
    return def;
  }
  if (def.moeda) {
    inv.moedas += qtd;
    return def;
  }
  if (id === 'ervas') {
    inv.ervas += qtd;
    return def;
  }
  inv.itens.push({ uid: inv.proximo++, id });
  inv.novos.push(id);
  return def;
}

export const tem = (inv, id) => inv.itens.some((i) => i.id === id);

/** Equipa: arma principal, secundária (a outra lâmina levada na cintura) ou armadura. */
export function equipar(inv, id, slot) {
  const def = itemDef(id);
  if (!def || !tem(inv, id)) return false;
  if (def.kind === 'armadura') inv.equip.armadura = id;
  else if (def.kind === 'arma') {
    if (slot === 'secundaria') {
      if (inv.equip.arma === id) inv.equip.arma = inv.equip.secundaria ?? inv.equip.arma;
      inv.equip.secundaria = id === inv.equip.arma ? null : id;
    } else {
      if (inv.equip.secundaria === id) inv.equip.secundaria = inv.equip.arma;
      inv.equip.arma = id;
    }
  } else return false;
  return true;
}

/** Carga: arma ativa, secundária, armadura e o que leva na bolsa (as outras armas guardadas pesam 35%). */
export function carga(inv) {
  const A = ARMAS[inv.equip.arma], S = inv.equip.secundaria ? ARMAS[inv.equip.secundaria] : null;
  const R = ARMADURAS[inv.equip.armadura];
  const bolsa = inv.itens.filter((i) => i.id !== inv.equip.arma && i.id !== inv.equip.secundaria && i.id !== inv.equip.armadura)
    .reduce((s, i) => s + ((ARMAS[i.id]?.peso ?? ARMADURAS[i.id]?.peso ?? 0) * 0.35), 0);
  const ativa = A?.peso ?? 0, secundaria = S?.peso ?? 0, armadura = R?.peso ?? 0;
  const total = ativa + secundaria + armadura + bolsa;
  return { ativa, secundaria, armadura, bolsa, total, fracao: total / BALANCO.capacidade };
}

/** Efeitos da carga e da arma ativa no corpo (multiplicadores). */
export function mobilidade(inv) {
  const c = carga(inv);
  const C = BALANCO.carga;
  const d = armaDerivada(inv.equip.arma);
  const R = ARMADURAS[inv.equip.armadura];
  return {
    carga: c,
    corrida: curva(C.corrida, c.fracao),
    aceleracao: curva(C.aceleracao, c.fracao),
    esquiva: curva(C.esquiva, c.fracao),
    esquivaTempo: curva(C.esquivaTempo, c.fracao),
    folego: curva(C.folego, c.fracao) * (R?.folego ?? 1),
    giro: curva(C.giro, c.fracao),
    passoCombate: d.passo,
    protecao: R?.protecao ?? 0,
    firmeza: R?.firmeza ?? 1,
    defesa: d.arma.defesa,
  };
}

/** Linhas para comparar duas armas no inventário (valor maior é melhor, exceto quando `menor`). */
export function comparar(idA, idB) {
  const a = armaDerivada(idA), b = idB ? armaDerivada(idB) : null;
  const L = (nome, fa, menor = false, fmt = (x) => x.toFixed(0)) => ({ nome, a: fa(a), b: b ? fa(b) : null, menor, fmt });
  return [
    L('Dano', (d) => d.arma.dano),
    L('Postura', (d) => d.arma.postura),
    L('Alcance (m)', (d) => d.arma.alcance, false, (x) => x.toFixed(2)),
    L('Velocidade', (d) => d.velocidade * 100),
    L('Preparo (s)', (d) => 0.15 * d.preparo, true, (x) => x.toFixed(2)),
    L('Recuperação (s)', (d) => 0.27 * d.recuperacao, true, (x) => x.toFixed(2)),
    L('Fôlego por golpe', (d) => FOLEGO.golpes.L1 * d.folego, true),
    L('Defesa', (d) => d.arma.defesa * 100),
    L('Impacto', (d) => d.interrompe * 100),
    L('Peso (kg)', (d) => d.arma.peso, true, (x) => x.toFixed(2)),
    L('Comprimento (m)', (d) => d.arma.comprimento, false, (x) => x.toFixed(2)),
  ];
}

export const clampFrac = (x) => clamp(x, 0, 1);
