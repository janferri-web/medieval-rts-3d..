// Evolução restrita à partida. Nenhuma transação aqui acessa o estoque da aldeia.
// Regras de combate do Modo Herói (técnicas, progressão, talentos, itens e
// ouro pessoal). Valem para o herói do jogador e, na mesma partida, para os
// heróis rivais comandados pela IA: a origem do comando fica em `heroMode`.
import { specs, migrateSpec } from "./specialization.js";
import { PROGRESSAO, gloryLevel, EQUIPAMENTOS, ESPACOS, LOJA } from "./config/melhorias.js";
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
  // Nível 7: especialização exclusiva entre três (ver specialization.js).
  specs[f.id].map(([name, , gain, loss]) => [name, gain, loss]),
  [
    ["Muralha", "−10% de dano recebido"],
    ["Fúria", "+15% nos ataques básicos"],
  ],
];
// Equipamento em seis espaços (config/melhorias.js). f.gear: espaço → item
// ativo; f.owned: itens comprados (os guardados não dão bônus).
export const gearItem = (id) => (Object.hasOwn(EQUIPAMENTOS, id) ? EQUIPAMENTOS[id] : null);
export const equippedIds = (f) =>
  heroRules(f) && f.gear ? ESPACOS.map((e) => f.gear[e.id]).filter(gearItem) : [];
export const gearStat = (f, key) =>
  equippedIds(f).reduce((n, id) => n + (EQUIPAMENTOS[id][key] || 0), 0);
// Assinatura curta para caches que dependem do equipamento.
export const gearStamp = (f) => equippedIds(f).join(",");
export const hasItem = (f, id) => equippedIds(f).includes(id);
export const chosen = (f, i, choice) =>
  heroRules(f) && level(f) >= stages[i] && f.perks?.[i] === choice;
export const life = (f) =>
  320 +
  (heroRules(f)
    ? 9 * (level(f) - 1) +
      gloryLevel(f) * PROGRESSAO.gloria.vida +
      (chosen(f, 0, 1) ? 45 : 0) +
      gearStat(f, "vida")
    : 0);
export const speedBoost = (f) =>
  (chosen(f, 0, 0) ? 1.06 : 1) *
  (1 + gearStat(f, "vel") / 100);
export const healthCap = (s, u, base) =>
  u.kind === "hero" ? life(s.teams[u.team]) : base;
export function armor(f) {
  return (
    (1 - 0.006 * (level(f) - 1)) *
    (chosen(f, 2, 0) ? 0.9 : 1) *
    (1 - gearStat(f, "defesa") / 100)
  );
}
export function strength(f, attack, t) {
  const lvl = level(f);
  let k = (1 + 0.025 * (lvl - 1)) * (1 + gloryLevel(f) * PROGRESSAO.gloria.dano);
  if (attack)
    k *=
      (chosen(f, 2, 1) ? 1.15 : 1) *
      (1 + gearStat(f, "dano") / 100);
  return k;
}
export const groupPower = (f) => 1 + gearStat(f, "escolta") / 100;
export const techniqueGear = (f) => 1 + gearStat(f, "tecnica") / 100;
export const recharge = (f) =>
  (1 - gearStat(f, "recarga") / 100) *
  (heroRules(f) && level(f) === 15 ? 0.9 : 1);
export function purse(f, n, s, h) {
  if (!heroRules(f) || n <= 0) return;
  // 1.20 • Amuleto dos Conquistadores: ouro pessoal a mais (arredondado para baixo).
  n = Math.floor(n * (1 + gearStat(f, "ouro") / 100));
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
  migrateGear(f);
  f.perks ??= [];
  migrateSpec(f);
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
    !(i === 1 ? [0, 1, 2] : [0, 1]).includes(n) ||
    f.perks?.[i] != null
  )
    return false;
  const max = life(f);
  f.specVersion = 1;
  (f.perks ??= [])[i] = n;
  h.hp += life(f) - max;
  return true;
}
// Mochila antiga (índices 0–8) → espaços. Nada é perdido nem duplicado:
// cada item antigo vira o equivalente; se o espaço já estiver ocupado, fica guardado.
export function migrateGear(f) {
  if (!f) return;
  f.gear ??= {};
  f.owned ??= [];
  if (!Array.isArray(f.pack)) return;
  for (const i of f.pack)
    for (const id of LOJA.antigos[i] || []) {
      if (!f.owned.includes(id)) f.owned.push(id);
      const slot = EQUIPAMENTOS[id].espaco;
      f.gear[slot] ??= id;
    }
  delete f.pack;
}
export const resale = (id) => Math.floor(LOJA.revenda * (gearItem(id)?.preco || 0));
// Diferença de um atributo entre o item e o que está no mesmo espaço.
export function compare(f, id) {
  const item = gearItem(id),
    now = gearItem(f.gear?.[item?.espaco]);
  const out = {};
  if (!item) return out;
  for (const k of ATRIBUTOS) {
    const d = (item[k] || 0) - (now?.[k] || 0);
    if (d) out[k] = d;
  }
  return out;
}
export const ATRIBUTOS = ["dano", "defesa", "vel", "vida", "tecnica", "escolta", "recarga", "alcance", "raio", "ouro"];
export function shopError(f, id) {
  const item = gearItem(id);
  if (!item || !heroRules(f)) return "Indisponível";
  if (f.gear?.[item.espaco] === id) return "Equipado";
  if (f.owned?.includes(id)) return "";
  if (item.real) return "Presente do rei";
  return (f.coins || 0) < item.preco ? "Falta ouro" : "";
}
// Itens que melhoram um espaço (vazio ou de preço menor) e cabem no ouro.
export const upgradesFor = (f) =>
  heroRules(f)
    ? Object.keys(EQUIPAMENTOS).filter((id) => {
        const it = EQUIPAMENTOS[id],
          now = gearItem(f.gear?.[it.espaco]);
        return !it.real && !f.owned?.includes(id) && (!now || now.preco < it.preco) && (f.coins || 0) >= it.preco;
      })
    : [];
// Compra e equipa (ou só equipa, se já é seu). sell=true vende o item.
export function trade(s, h, id, sell = false) {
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
    !gearItem(id)
  )
    return false;
  migrateGear(f);
  const item = EQUIPAMENTOS[id],
    cap = life(f);
  if (sell) {
    const k = f.owned.indexOf(id);
    if (k < 0 || item.real) return false;
    f.owned.splice(k, 1);
    if (f.gear[item.espaco] === id) delete f.gear[item.espaco];
    f.coins = (f.coins || 0) + resale(id);
  } else {
    if (shopError(f, id)) return false;
    if (!f.owned.includes(id)) {
      f.coins -= item.preco;
      f.owned.push(id);
    }
    f.gear[item.espaco] = id;
  }
  // Trocar ou vender não cura: a vida acompanha a proporção.
  h.hp = Math.max(1, Math.min(life(f), (h.hp * life(f)) / cap));
  return true;
}

// 1.20 • Presente do rei (recompensa da campanha) no início de uma partida do
// Modo Herói: entra uma vez na mochila e vai para o espaço, se estiver vazio.
// Não se compra, não se vende e nunca é dado aos rivais.
export function grantGift(s, f, id) {
  const item = gearItem(id);
  if (!f || f.id !== s?.player || !f.heroMode || !item?.real) return false;
  migrateGear(f);
  if (f.owned.includes(id)) return false;
  f.owned.push(id);
  f.gear[item.espaco] ??= id;
  f.gift = id;
  return true;
}
