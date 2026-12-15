// No Modo Herói, os índices 2 e 3 mantêm a compatibilidade das miras e das partidas.
// Nome, descrição, recarga, efeito, duração, alcance, raio, preparo, valor e rótulo.
export const techniques = [
  [
    [
      "Salto da maré",
      "Salta até 16 m. A água atinge inimigos a 4 m da chegada.",
      8,
      "salto",
      0,
      16,
      4,
      0.5,
      38,
      "Salto",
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
      "Manto de areia",
      "Um toque ergue a proteção por até 4 s.",
      12,
      "manto",
      4,
      0,
      0,
      0.25,
      65,
      "Manto",
    ],
    [
      "Sepulcro das dunas",
      "A areia se fecha após 1 s e prende por 0,75 s. Alcance 23 m. Raio 6 m.",
      38,
      "sepulcro",
      0.75,
      23,
      6,
      1,
      86,
      "Dunas",
    ],
  ],
  [
    [
      "Flecha venenosa",
      "Alcance 24 m. Envenena num raio de 4 m. Quatro pulsos de 35% de dano.",
      10,
      "veneno",
      4,
      24,
      4,
      0.5,
      22,
      "Veneno",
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
export const selfCast = (f, i) => technique(f, i)?.[5] === 0;
export const technique = (f, i) => techniques[f.id]?.[i - 2];
export const techniquePower = (f, i) =>
  technique(f, i)[8] *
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
