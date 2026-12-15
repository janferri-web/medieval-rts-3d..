// Evolução restrita à partida. Nenhuma transação aqui acessa o estoque da aldeia.
// Regras de combate do Modo Herói (técnicas, progressão, talentos, itens e
// ouro pessoal). Valem para o herói do jogador e, na mesma partida, para os
// heróis rivais comandados pela IA: a origem do comando fica em `heroMode`.
export const heroRules = (f) => !!(f?.heroMode || f?.sealed);
export const milestones = [
  0, 10, 20, 35, 50, 70, 95, 120, 150, 185, 225, 265, 310, 355, 405,
];
export const level = (f) =>
  milestones.filter((x) => x <= (f.heroXP || 0)).length;
export const availablePoints = (f) =>
  [2, 4, 6, 8, 9, 11, 13, 14].filter((n) => n <= level(f)).length;
// O primeiro grau é gratuito. Os demais exigem experiência e um ponto disponível.
export const unlocks = { 2: [1, 2, 4, 6, 9], 3: [5, 6, 8, 11, 14] };
export const nextUnlock = (f, i) =>
  unlocks[i]?.[(f.runes?.[i] || 0) + 1] ?? Infinity;
export const stages = [3, 7, 12];
export const talents = (f) => [
  [
    ["Passo leve", "+6% de velocidade"],
    ["Vigor", "+45 PV"],
  ],
  [
    [
      ["Paladino", "Duplo cura 20 PV ao surgir"],
      ["Conquistador", "+25% contra edifícios"],
    ],
    [
      ["Duelista", "Ataques 15% mais rápidos"],
      ["Miragem", "Esquiva a cada 3 s"],
    ],
    [
      ["Atiradora", "+4 m de alcance"],
      ["Caçadora", "+40% contra criaturas"],
    ],
  ][f.id],
  [
    ["Muralha", "−10% de dano recebido"],
    ["Fúria", "+15% nos ataques básicos"],
  ],
];
export const catalog = [
  ["Botas imperiais", 45, "boots", "+15% de velocidade"],
  ["Espada real", 70, "battle", "+20% nos ataques básicos"],
  ["Escudo ancestral", 65, "shield", "−15% de dano recebido"],
  ["Anel de energia", 60, "storm", "−15% de recarga"],
  ["Amuleto vital", 70, "heal", "+100 PV"],
  ["Coroa da conquista", 80, "crown", "+15% de dano da escolta"],
  ["Sol imperial", 50, "sun", "+28% nos ataques e +130 PV", [1, 4]],
  ["Égide da alvorada", 45, "shield", "−21% de dano e −20% de recarga", [2, 3]],
  [
    "Estandarte real",
    40,
    "flag",
    "+20% de velocidade e de dano da escolta",
    [0, 5],
  ],
];
export const hasItem = (f, i) => !!heroRules(f) && !!f.pack?.includes(i);
export const chosen = (f, i, choice) =>
  heroRules(f) && level(f) >= stages[i] && f.perks?.[i] === choice;
export const life = (f) =>
  320 +
  (heroRules(f)
    ? 9 * (level(f) - 1) +
      (chosen(f, 0, 1) ? 45 : 0) +
      (hasItem(f, 6) ? 130 : hasItem(f, 4) ? 100 : 0)
    : 0);
export const speedBoost = (f) =>
  (chosen(f, 0, 0) ? 1.06 : 1) *
  (hasItem(f, 8) ? 1.2 : hasItem(f, 0) ? 1.15 : 1);
export const healthCap = (s, u, base) =>
  u.kind === "hero" ? life(s.teams[u.team]) : base;
export function armor(f) {
  return (
    (1 - 0.006 * (level(f) - 1)) *
    (chosen(f, 2, 0) ? 0.9 : 1) *
    (hasItem(f, 7) ? 0.79 : hasItem(f, 2) ? 0.85 : 1)
  );
}
export function strength(f, attack, t) {
  const lvl = level(f);
  let k = 1 + 0.025 * (lvl - 1);
  if (attack)
    k *=
      (chosen(f, 2, 1) ? 1.15 : 1) *
      (hasItem(f, 6) ? 1.28 : hasItem(f, 1) ? 1.2 : 1);
  if (f.id === 0 && chosen(f, 1, 1) && t.type) k *= 1.25;
  if (f.id === 2 && chosen(f, 1, 1) && t.team === -1) k *= 1.4;
  return k;
}
export const groupPower = (f) =>
  hasItem(f, 8) ? 1.2 : hasItem(f, 5) ? 1.15 : 1;
export const recharge = (f) =>
  (hasItem(f, 7) ? 0.8 : hasItem(f, 3) ? 0.85 : 1) *
  (heroRules(f) && level(f) === 15 ? 0.9 : 1);
export function purse(f, n, s, h) {
  if (!heroRules(f) || n <= 0) return;
  f.coins = (f.coins || 0) + n;
  f.earned = (f.earned || 0) + n;
  if (h) {
    h.rewardAt = s.time;
    h.reward = n;
  }
}
export function initHero(f, h) {
  if (!f.sealVersion) {
    // Restitua os pontos usados nos dois poderes antigos. Os outros mantêm a posição.
    f.runes = [0, 0, f.runes?.[2] || 0, f.runes?.[3] || 0];
    f.sealVersion = 1;
  }
  f.pack ??= [];
  f.perks ??= [];
  f.coins ??= 0;
  if (h) {
    if (f.id === 2) h.blade = !!f.blade;
    h.level = level(f);
    h.hp = Math.min(life(f), h.hp);
  }
}
export function selectTalent(f, h, i, n) {
  if (
    !heroRules(f) ||
    !h ||
    h.hp <= 0 ||
    h.team !== f.id ||
    !Number.isInteger(i) ||
    !stages[i] ||
    level(f) < stages[i] ||
    ![0, 1].includes(n) ||
    f.perks?.[i] != null
  )
    return false;
  const max = life(f);
  (f.perks ??= [])[i] = n;
  h.hp += life(f) - max;
  return true;
}
export const resale = (i) =>
  Math.floor(
    0.7 *
      (catalog[i][1] +
        (catalog[i][4] || []).reduce((v, j) => v + catalog[j][1], 0)),
  );
export function shopError(f, i) {
  const item = catalog[i],
    bag = f.pack || [];
  if (!item || !Number.isInteger(i) || !heroRules(f)) return "Indisponível";
  if (bag.includes(i) || bag.some((j) => catalog[j][4]?.includes(i)))
    return "Equipado";
  if (item[4]?.some((j) => !bag.includes(j))) return "Faltam peças";
  if (!item[4] && bag.length >= 6) return "Inventário cheio";
  return (f.coins || 0) < item[1] ? "Falta ouro" : "";
}
export function trade(s, h, i, sell = false) {
  const f = s.teams[h?.team];
  if (
    !heroRules(f) ||
    !h ||
    !s.units.includes(h) ||
    h.team !== f.id ||
    h.kind !== "hero" ||
    h.hp <= 0 ||
    s.winner != null ||
    f.dead ||
    !Number.isInteger(i) ||
    !catalog[i]
  )
    return false;
  const cap = life(f);
  if (sell) {
    if (!f.pack?.includes(i)) return false;
    f.coins += resale(i);
    f.pack.splice(f.pack.indexOf(i), 1);
  } else {
    if (shopError(f, i)) return false;
    f.coins -= catalog[i][1];
    f.pack = (f.pack || []).filter((j) => !catalog[i][4]?.includes(j));
    f.pack.push(i);
  }
  // A venda não pode permitir cura por recompra.
  h.hp = Math.max(1, Math.min(life(f), (h.hp * life(f)) / cap));
  return true;
}
