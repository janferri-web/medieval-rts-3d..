// Uma pauta por reino a cada dois minutos. O calendário independe da velocidade do relógio.
export const edicts = {
  harvest: [
    "Celeiros da Coroa",
    "Colheitas",
    "Lavoura rende +40%",
    "Impostos rendem −20%",
  ],
  levy: [
    "Convocação",
    "Guarda real",
    "Recrutamento −20% de ouro",
    "Consumo de alimento +25%",
  ],
  eyes: [
    "Rede de vigias",
    "Batedores",
    "Visão +25% e vigias gratuitas",
    "Obras 20% mais lentas",
  ],
  trade: [
    "Feira franca",
    "Mercadores",
    "Ouro das minas +35%",
    "Satisfação-alvo −8 pontos",
  ],
  guild: [
    "Carta das guildas",
    "Construtores",
    "Obras 40% mais rápidas",
    "Recrutamento +15% de ouro",
  ],
  march: [
    "Estradas reais",
    "Mensageiros",
    "Tropas e entregas 15% mais rápidas",
    "Impostos rendem −25%",
  ],
};
export const sessionAt = (t) => Math.floor((t - 30) / 120);
export const councilEnd = (s) => 30 + 120 * (sessionAt(s.time) + 1);
export const agenda = (s) =>
  sessionAt(s.time) < 0
    ? []
    : sessionAt(s.time) % 2 === 0
      ? ["harvest", "levy", "eyes"]
      : ["trade", "guild", "march"];
export function activeLaw(s, f) {
  return f.court?.session === sessionAt(s.time) ? f.court.law : null;
}
export function enact(s, f, key) {
  if (f.dead || s.winner != null || activeLaw(s, f) || !agenda(s).includes(key))
    return false;
  f.court = { session: sessionAt(s.time), law: key, at: s.time };
  (f.history ??= []).push(f.court);
  return true;
}
export function govern(s, f) {
  if (activeLaw(s, f) || s.time < 30) return;
  const key =
    agenda(s)[
      sessionAt(s.time) % 2 === 0
        ? f.stock[1] < 75 || f.plan === 0
          ? 0
          : f.plan === 1
            ? 2
            : 1
        : f.plan === 0 && f.mood > 77
          ? 0
          : f.plan === 2
            ? 2
            : 1
    ];
  enact(s, f, key);
}
export function yieldAmount(s, f, i, n) {
  const key = activeLaw(s, f);
  const k =
    key === "harvest" && i === 1 ? 1.4 : key === "trade" && i === 2 ? 1.35 : 1;
  return Math.round(n * k * (f.heart > s.time ? 1.25 : 1));
}
