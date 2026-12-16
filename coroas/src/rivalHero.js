import { warTime } from "./conquest.js";
import { sources } from "./sight.js";
import { gemGoal, cargo } from "./gems.js";
// Melhoria 3 — heróis rivais. As regras de combate são as mesmas do herói do
// jogador (técnicas, alcance, recarga, progressão, talentos e itens); aqui
// só muda a origem dos comandos. A IA enxerga apenas o que o próprio reino
// vê, reage com atraso humano conforme a dificuldade e tem personalidade:
// Aurel flanqueia, invade e foge com o Duplo; Nadir segura território,
// protege o exército e antecipa grupos; Elara caça, mantém distância, troca
// de arma e aproveita oportunidades.
import { HEROI_IA, VARKOR } from "./config/melhorias.js";
import { dist } from "./world.js";
import { cast, command, owned, site } from "./game.js";
import { skillPlan } from "./heroes.js";
import { upgrade, skillPoints, homeThreat } from "./pilot.js";
import { level, life, stages, selectTalent, trade, gearItem } from "./legacy.js";
import { technique } from "./seals.js";
import { announced } from "./dragon.js";

const hash = (a, b) => {
  let v = (a + Math.imul(0x9e3779b9, b)) >>> 0;
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
};
// Talentos (níveis 3, 7 e 12) e itens por personalidade; a semente da
// partida troca uma escolha de vez em quando, para os rivais não repetirem.
// No nível 7 a especialização preferida (Assassino, Imperador, Venenosa)
// vale em metade das partidas; na outra metade a semente sorteia entre as três.
const TALENTOS = [
  [0, 0, 1],
  [1, 0, 0],
  [0, 1, 1],
];
// Ordem de compras por herói (ids de config/melhorias.js EQUIPAMENTOS).
const COMPRAS = [
  ["botas_marcha", "anel_sinete", "espada_guarda", "armadura_ferro", "espada_real", "anel_energia", "couraca_ancestral", "botas_imperiais", "insignia_conquista", "bacinete", "egide_alvorada", "elmo_real", "sol_imperial", "medalhao_estandarte", "anel_horizonte"],
  ["armadura_ferro", "bacinete", "anel_sinete", "couraca_ancestral", "elmo_real", "espada_guarda", "anel_energia", "egide_alvorada", "espada_real", "amuleto_elemento", "botas_marcha", "sol_imperial", "botas_imperiais", "medalhao_estandarte", "anel_horizonte"],
  ["espada_guarda", "botas_marcha", "espada_real", "bacinete", "amuleto_vital", "elmo_real", "sol_imperial", "anel_sinete", "armadura_ferro", "amuleto_elemento", "couraca_ancestral", "botas_imperiais", "anel_horizonte", "medalhao_estandarte", "egide_alvorada"],
];
// Próximo item do plano que ainda melhora o seu espaço.
const nextBuy = (f) =>
  COMPRAS[f.id]?.find((id) => {
    const it = gearItem(id),
      now = gearItem(f.gear?.[it.espaco]);
    return !f.owned?.includes(id) && (!now || now.preco < it.preco);
  });
// A IA não guarda peças: ao trocar, vende a anterior (70%).
function shop(s, f, h) {
  const id = nextBuy(f);
  if (!id || (f.coins || 0) < gearItem(id).preco) return;
  const old = f.gear?.[gearItem(id).espaco];
  if (trade(s, h, id) && old) trade(s, h, old, true);
}
export const PERSONALIDADE = ["flanco", "território", "caça"];

const reaction = (s) => HEROI_IA.reacao[s.difficulty] ?? HEROI_IA.reacao[1];
// Percepção: um inimigo visível só conta depois do tempo de reação.
function perceive(s, h, visible) {
  const b = h.brain;
  const seen = (b.seen ??= {});
  const now = new Set();
  for (const e of visible) {
    now.add(String(e.id));
    seen[e.id] ??= s.time;
  }
  for (const id of Object.keys(seen)) if (!now.has(id)) delete seen[id];
  const delay = reaction(s);
  return visible.filter(
    (e) => s.time - seen[e.id] >= delay * (0.8 + 0.4 * hash(s.seed, e.id)),
  );
}
function grow(s, f, h) {
  // Pontos de técnica: a suprema primeiro quando possível.
  for (let k = 0; k < 4 && skillPoints(f) > 0; k++)
    if (!upgrade(f, 3) && !upgrade(f, 2)) break;
  stages.forEach((n, i) => {
    if (level(f) < n || f.perks?.[i] != null) return;
    let c = TALENTOS[f.id][i];
    const roll = hash(s.seed, f.id * 11 + i);
    if (i === 1) {
      if (roll >= 0.5) c = Math.floor((roll - 0.5) * 6) % 3;
    } else if (roll < 0.25) c = 1 - c;
    // A especialização do nível 7 pode esperar o fim de um combate.
    if (i === 1 && h.brain.fighting) return;
    selectTalent(f, h, i, c);
  });
  // Compras com o ouro pessoal, em qualquer lugar fora de combate (como o jogador).
  if (!h.brain.fighting) shop(s, f, h);
}
const near = (list, p, r) => list.filter((e) => dist(e, p) <= r);
function cluster(list, r) {
  let best = null,
    n = 0;
  for (const c of list) {
    const k = near(list, c, r).length;
    if (k > n) {
      n = k;
      best = c;
    }
  }
  return { at: best, n };
}
// Ponto de antecipação: onde o grupo estará quando a técnica cair.
function lead(t, seconds) {
  if (!t.dest || t.hp <= 0) return { x: t.x, z: t.z };
  const d = dist(t, t.dest) || 1,
    step = Math.min(d, 4.2 * seconds);
  return { x: t.x + ((t.dest.x - t.x) * step) / d, z: t.z + ((t.dest.z - t.z) * step) / d };
}
function tryCast(w, s, h, i, p) {
  if (!skillPlan(w, s, h, i, p) || skillPlan(w, s, h, i, p).error) return false;
  return cast(s, h, i, p, w);
}
// Esquiva de golpes anunciados (área rival prestes a cair), com o mesmo
// tempo de reação e a mesma recarga do jogador.
function dodge(w, s, f, h) {
  if (h.rollReady > s.time || h.roll || h.casting > s.time || h.stun > s.time) return false;
  const delay = reaction(s) * 0.6;
  let danger = null;
  for (const m of s.magic || []) {
    if (m.team === f.id || m.done || !m.end || m.line) continue;
    const left = (m.at ?? m.release) - s.time;
    if (left <= 0.1 || left > 1.2 || s.time - m.born < delay) continue;
    if (dist(h, m.end) <= (m.r || 3) + 0.6) danger = m.end;
  }
  const fire = s.events?.[6]?.guard?.cast;
  if (!danger && fire && fire.at - s.time < 1 && fire.at - s.time > 0.1 && dist(h, fire) <= fire.r + 0.5)
    danger = fire;
  // Asas e mordida de Varkor: mesmo aviso que o jogador vê.
  const g = s.events?.[6]?.guard;
  if (!danger && g?.hp > 0) {
    const wing = g.wing && g.wing.at - s.time,
      bite = g.prey === h.id && g.bite + VARKOR.mordida - s.time;
    if (wing > 0.1 && wing < 1 && dist(h, g) <= g.wing.r + 0.5) danger = g;
    else if (bite > 0.1 && bite <= 0.5 && s.time - g.bite >= delay) danger = g;
  }
  if (!danger) return false;
  const d = dist(h, danger) || 1;
  const dir = { x: (h.x - danger.x) / d || 1, z: (h.z - danger.z) / d };
  let end = null;
  for (let r = 0.25; r <= 5; r += 0.25) {
    const q = { x: h.x + dir.x * r, z: h.z + dir.z * r };
    if (!w.free(q.x, q.z) || !w.clearLine(h, q)) break;
    end = q;
  }
  if (!end || dist(end, h) < 0.7) return false;
  h.dest = h.wp = h.chase = null;
  h.roll = { x: h.x, z: h.z, end, at: s.time, until: s.time + 0.32 };
  h.rollReady = s.time + 5;
  h.angle = Math.atan2(-dir.x, -dir.z);
  (f.aiStats ??= {}).dodges = (f.aiStats.dodges || 0) + 1;
  return true;
}
function go(w, h, p, withdraw = false) {
  if (!p) return;
  if (!h.dest || dist(h.dest, p) > 3 || h.withdraw !== withdraw) {
    command(w, [h], p);
    h.withdraw = withdraw;
  }
}
// Técnicas conforme a personalidade.
function techniques(w, s, f, h, foes) {
  const lvl = level(f);
  const heroes = foes.filter((e) => e.kind === "hero");
  const inRange = (r) => foes.filter((e) => dist(h, e) <= r);
  const basic = technique(f, 2), ultimate = technique(f, 3), r2 = basic[5];
  if (f.id === 0) {
    // Aurel: dragão no herói rival ou no alvo mais ferido ao alcance.
    const t = heroes.find((e) => dist(h, e) <= r2) ||
      inRange(r2).sort((a, b) => a.hp - b.hp)[0];
    if (t && tryCast(w, s, h, 2, t)) return true;
    if (lvl >= 5 && (inRange(10).length >= 2 || heroes.some((e) => dist(h, e) < 9)))
      return tryCast(w, s, h, 3, h);
    return false;
  }
  if (f.id === 1) {
    // Nadir: sepulcro onde o grupo vai estar; mão puxa o herói ou o arqueiro.
    if (lvl >= 5) {
      const g = cluster(inRange(ultimate[5]), ultimate[6]);
      if (g.n >= 2 || (g.at?.kind === "hero" && g.n >= 1))
        if (tryCast(w, s, h, 3, lead(g.at, 1))) return true;
    }
    const pull =
      heroes.find((e) => dist(h, e) <= r2 && dist(h, e) > 5) ||
      inRange(r2).find((e) => (e.kind === "ar" || e.kind === "ha") && dist(h, e) > 6) ||
      inRange(r2).find((e) => dist(h, e) > 7);
    return !!(pull && tryCast(w, s, h, 2, pull));
  }
  // Elara: investida atravessa a fila; tormenta em grupos ou no herói.
  if (lvl >= 5) {
    const g = cluster(inRange(ultimate[5]), ultimate[6]);
    if (g.n >= 2 || heroes.some((e) => dist(h, e) <= 16))
      if (tryCast(w, s, h, 3, g.n >= 2 ? g.at : heroes[0])) return true;
  }
  const lane = inRange(r2).sort((a, b) => dist(h, a) - dist(h, b));
  for (const t of lane) {
    const dx = (t.x - h.x) / (dist(h, t) || 1),
      dz = (t.z - h.z) / (dist(h, t) || 1);
    const crossed = foes.filter((e) => {
      const x = e.x - h.x,
        z = e.z - h.z,
        along = x * dx + z * dz;
      return along > 0 && along < r2 && Math.abs(x * dz - z * dx) <= basic[6];
    }).length;
    const finish = t.kind === "hero" && t.hp < 0.35 * 400;
    if ((crossed >= 2 || finish) && tryCast(w, s, h, 2, t)) return true;
  }
  // Sem fila nem herói ferido: abre o combate no mais próximo.
  return !!(lane[0] && dist(h, lane[0]) > 4 && tryCast(w, s, h, 2, lane[0]));
}
function weapon(s, f, h, foes) {
  if (f.id !== 2 || h.swapUntil > s.time || h.casting > s.time) return;
  const close = foes.some((e) => dist(h, e) < 4.5 && e.kind !== "ar");
  if (close !== !!h.blade) {
    h.blade = close;
    f.blade = close;
    h.swapAt = s.time;
    h.swapUntil = s.time + 0.38;
    h.cd = Math.max(h.cd || 0, 0.38);
  }
}
// Objetivo quando não há combate: cada personalidade escolhe o seu.
function objective(w, s, f, h, army) {
  const b = h.brain;
  const center = army.length
    ? { x: army.reduce((a, u) => a + u.x, 0) / army.length, z: army.reduce((a, u) => a + u.z, 0) / army.length }
    : w.towns[f.id];
  const rivals = s.teams.filter((t) => t !== f && !t.dead);
  // Ausência do herói rival (caído e anunciado): pressiona aquele reino,
  // salvo se o terceiro reino estiver ameaçando a própria praça.
  const absent = rivals.find((t) => t.heroFallen && s.time - t.fellAt < 30);
  if (absent && s.time > 200) {
    b.goal = "pressão";
    return f.known?.[absent.id] || w.towns[absent.id];
  }
  // Caça contestada: criaturas anunciadas ainda sem dono, perto o bastante.
  if (f.id === 2 || hash(s.seed, f.id * 5 + Math.floor(s.time / 120)) < 0.35) {
    const hunt = (s.events || [])
      .filter((e) => e.owner < 0 && e.guard?.hp > 0 && announced(s, e) && e.index !== 6)
      .sort((a, c) => dist(h, a) - dist(h, c))[0];
    if (hunt && dist(h, hunt) < (f.id === 2 ? 170 : 110)) {
      b.goal = "caça";
      return hunt;
    }
  }
  // Sem rival vivo (os outros Salões caíram neste mesmo tique): segura o exército.
  if (f.id === 0 && s.time > 240 && rivals.length) {
    // Flanco: aproxima-se do Salão rival pelo lado, longe da estrada.
    const t = rivals[Math.floor(hash(s.seed, Math.floor(s.time / 150)) * rivals.length)];
    const goal = f.known?.[t.id] || w.towns[t.id];
    const d = dist(h, goal) || 1;
    if (d > 40) {
      const side = hash(s.seed, t.id) < 0.5 ? 1 : -1;
      b.goal = "flanco";
      return w.near({
        x: goal.x + ((h.z - goal.z) / d) * 30 * side + ((h.x - goal.x) / d) * 25,
        z: goal.z - ((h.x - goal.x) / d) * 30 * side + ((h.z - goal.z) / d) * 25,
      });
    }
    b.goal = "invasão";
    return goal;
  }
  if (f.id === 1) {
    // Território: entre a praça e o exército, sem passar do meio do mapa.
    b.goal = "território";
    const home = w.towns[f.id];
    const k = Math.min(1, 90 / (dist(home, center) || 1));
    return w.near({ x: home.x + (center.x - home.x) * k, z: home.z + (center.z - home.z) * k });
  }
  b.goal = "exército";
  return center;
}
// Um passo da IA do herói rival (chamado a cada tique pela simulação).
export function rivalHero(w, s, f, h, visible) {
  const b = (h.brain ??= {});
  if (h.roll) return;
  const foes = perceive(s, h, visible);
  b.fighting = foes.some((e) => dist(h, e) < 22);
  if (dodge(w, s, f, h)) return;
  if (s.time % 0.5 !== 0) return;
  grow(s, f, h);
  const cap = life(f),
    share = h.hp / cap;
  const army = owned(s, f).filter((u) => u.kind !== "w" && u.kind !== "hero");
  const allies = army.filter((u) => dist(u, h) < 15).length;
  const reach = Math.max(20, technique(f, 2)[5], level(f) >= 5 ? technique(f, 3)[5] : 0);
  const close = foes.filter((e) => dist(h, e) <= reach);
  const threat = homeThreat(w, s, f);
  const home = site(s, f, "salao")?.gate || w.towns[f.id];
  // Recuo por vida e reagrupamento quando está sozinho contra muitos.
  if (b.mode === "recuo") {
    if (share >= HEROI_IA.reagrupar || (!close.length && dist(h, home) < 10 && share > 0.6)) b.mode = "";
  } else if (
    (share < HEROI_IA.recuoVida[s.difficulty ?? 1] && close.length) ||
    (close.length >= 4 + allies && share < 0.7)
  ) {
    b.mode = "recuo";
    (f.aiStats ??= {}).retreats = (f.aiStats.retreats || 0) + 1;
    // Fuga: Aurel deixa o Duplo para trás, Elara avança para longe.
    if (f.id === 0 && level(f) >= 5) tryCast(w, s, h, 3, h);
    if (f.id === 2 && close[0]) {
      const d = dist(h, close[0]) || 1;
      tryCast(w, s, h, 2, { x: h.x + ((h.x - close[0].x) / d) * 10, z: h.z + ((h.z - close[0].z) / d) * 10 });
    }
  }
  if (b.mode === "recuo") {
    const regroup = allies < 2 && army.length >= 3 && close.length < 3;
    const centerArmy = army.length
      ? { x: army.reduce((a, u) => a + u.x, 0) / army.length, z: army.reduce((a, u) => a + u.z, 0) / army.length }
      : home;
    b.goal = regroup ? "reagrupar" : "recuar";
    go(w, h, w.near(regroup && share > 0.3 ? centerArmy : home), true);
    return;
  }
  weapon(s, f, h, foes);
  if (close.length) {
    b.goal = "combate";
    if (techniques(w, s, f, h, close)) return;
    // Elara de arco mantém distância de quem chega perto.
    if (f.id === 2 && !h.blade) {
      const m = close.find((e) => dist(h, e) < 6 && e.kind !== "ar" && e.kind !== "ha");
      if (m && !(b.kite > s.time)) {
        const d = dist(h, m) || 1;
        go(w, h, w.near({ x: h.x + ((h.x - m.x) / d) * 6, z: h.z + ((h.z - m.z) / d) * 6 }), true);
        b.kite = s.time + 1.5;
      }
    }
    return;
  }
  if (threat) {
    b.goal = "defesa";
    go(w, h, w.near(threat));
    return;
  }
  const gem = gemGoal(s,f,h,sources(s,f.id));
  if (gem && (s.time < warTime || cargo(s,h).length)) {
    const returning = !!cargo(s,h).length;
    b.goal = returning ? "entrega" : "gema";
    go(w,h,gem,returning);
    return;
  }
  go(w, h, objective(w, s, f, h, army));
}
export const brainGoal = (h) => h?.brain?.goal || "";
// Para os testes: quanto o herói rival enxerga de verdade.
