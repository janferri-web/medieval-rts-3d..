import { gemBonus } from "./gemPower.js";
import { level, gearStat, gearStamp, techniqueGear } from "./legacy.js";
import { is as specIs } from "./specialization.js";
import { ESPECIALIZACAO as ESP } from "./config/melhorias.js";
// No Modo Herói, os índices 2 e 3 mantêm a compatibilidade das miras e das partidas.
// Nome, descrição, recarga, efeito, duração, alcance, raio, preparo, valor e rótulo.
export const techniques = [
  [
    [
      "Dragão d'água",
      "Um dragão de água persegue o inimigo escolhido, causa dano, respinga a 3 m e empurra. Alcance 20 m.",
      9,
      "dragao",
      0,
      20,
      3,
      0.55,
      44,
      "Dragão",
    ],
    [
      "Duplo da maré",
      "Um toque cria uma cópia que luta sozinha por 9 s.",
      42,
      "duplo",
      9,
      0,
      0,
      0.5,
      15,
      "Duplo",
    ],
  ],
  [
    [
      "Mão do deserto",
      "Uma mão gigante de areia agarra o inimigo escolhido e o puxa até Nadir. Alcance 18 m.",
      11,
      "mao",
      0.9,
      18,
      2.5,
      0.6,
      30,
      "Mão",
    ],
    [
      "Sepulcro das dunas",
      "A areia se fecha após 1 s, prende por 1,2 s e esmaga quem continuar preso. Alcance 23 m. Raio 6 m.",
      36,
      "sepulcro",
      1.2,
      23,
      6,
      1,
      86,
      "Dunas",
    ],
  ],
  [
    [
      "Investida relâmpago",
      "Carrega a espada de eletricidade e avança até 12 m, atravessando a formação. Choque de 0,4 s.",
      10,
      "investida",
      0.4,
      12,
      1.8,
      0.45,
      42,
      "Investida",
    ],
    [
      "Espada da tormenta",
      "A espada invoca raios num raio de 6 m. Alcance 18 m.",
      40,
      "raio",
      0,
      18,
      6,
      0.75,
      94,
      "Raio",
    ],
  ],
];
// Técnicas que exigem um inimigo escolhido (a mira trava no alvo visível).
export const lockOn = (key) => key === "dragao" || key === "mao";
// Fração do dano do Sepulcro no esmagamento final, só em quem segue preso.
export const crush = 0.35;
// Antecipação antes da corrida da Investida: o resto do preparo é o avanço.
export const dashCharge = 0.25;
export const selfCast = (f, i) => techniques[f.id]?.[i - 2]?.[5] === 0;
// A simulação, a mira, a IA e o painel consultam a mesma geometria.
export const meters = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
const cache = new WeakMap();
export function technique(f, i) {
  const base = techniques[f.id]?.[i - 2];
  if (!base || !base[5]) return base;
  const lvl = level(f);
  const stamp = [
    f.id,
    lvl,
    f.perks?.[1],
    f.sealed,
    f.heroMode,
    gemBonus(f, 2),
    gemBonus(f, 2, true),
    gearStamp(f),
  ].join("/");
  let memo = cache.get(f);
  if (memo?.stamp !== stamp) {
    memo = { stamp };
    cache.set(f, memo);
  }
  if (memo[i]) return memo[i];
  const spell = base.slice(),
    key = base[3];
  const growth = Math.floor(lvl / 4);
  spell[5] =
    Math.round(base[5] * (100 + 3 * growth + gemBonus(f, 2) + gearStat(f, "alcance"))) / 100;
  const radius =
    key === "sepulcro"
      ? base[6] + (lvl >= 10 ? 1.5 : 0)
      : base[6] * (1 + 0.05 * growth);
  spell[6] = Math.round(radius * (100 + gemBonus(f, 2, true) + gearStat(f, "raio"))) / 100;
  if (key === "sepulcro" && specIs(f, 1, 0)) spell[6] += ESP.imperadorRaio;
  if (key === "dragao" && specIs(f, 0, 0)) spell[6] = 0;
  const detail = {
    dragao: spell[6]
      ? "Persegue o alvo, empurra e causa metade do dano ao redor."
      : "Persegue um único alvo. Mais dano se estiver isolado.",
    mao: "Puxa o alvo. A areia atinge os vizinhos com 45% do dano.",
    sepulcro: specIs(f, 1, 2)
      ? "Prende os inimigos após 1 s. Sem esmagamento final."
      : "Prende os inimigos após 1 s e esmaga quem continuar preso.",
    investida: "Atravessa inimigos em linha reta.",
    raio: "Atinge todos os inimigos na área.",
  }[key];
  spell[1] =
    detail +
    " Alcance " +
    meters(spell[5]) +
    " m" +
    (spell[6]
      ? " · " +
        (key === "investida" ? "largura " : "raio ") +
        meters(spell[6] * (key === "investida" ? 2 : 1)) +
        " m"
      : "") +
    ".";
  return (memo[i] = spell);
}
export const techniquePower = (f, i) =>
  techniques[f.id][i - 2][8] *
  (1 + gemBonus(f, 1) / 100) *
  techniqueGear(f) *
  (1 + 0.12 * (f.runes?.[i] || 0)) *
  (i === 3 && f.heroXP >= 185 ? 1.3 : 1);
export const braced = (h, t) =>
  !!h &&
  (h.bracing || h.braceUntil > t) &&
  !(h.braceStart > t) &&
  h.hp > 0 &&
  !(h.stun > t);
export function lower(h) {
  if (!h) return;
  delete h.bracing;
  delete h.braceStart;
  delete h.braceUntil;
  delete h.parryUntil;
}
export function guardFactor(h, time) {
  if (!braced(h, time)) return h.guard > time ? 0.65 : 1;
  h.block = true;
  if (h.parryUntil >= time) {
    delete h.parryUntil;
    h.counterUntil = time + 3;
    h.parried = time;
    return 0.15;
  }
  return 0.45;
}
