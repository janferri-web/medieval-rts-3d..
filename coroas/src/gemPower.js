// A carga acompanha o portador. Só as entregas ao Salão sobrevivem à morte.
// Percentuais em pontos inteiros, convertidos uma vez na aplicação do efeito.
export const gemLimit = 3;
export const gemRank = (f, i) => Math.min(gemLimit, f.gemDeliveries?.[i] || 0);
export const gemBonus = (f, i, area = false) => {
  const rank = gemRank(f, i);
  const carried = !!(f.gemMask & (1 << i));
  if (i === 0) return rank * 2 + (carried ? 10 : 0);
  if (i === 1) return rank * 3 + (carried ? 12 : 0);
  return area ? rank * 4 + (carried ? 15 : 0) : rank * 2 + (carried ? 10 : 0);
};
export const gemLabel = (f, i) => {
  const n = gemBonus(f, i);
  if (i === 0) return "−" + n + "% dano recebido";
  if (i === 1) return "+" + n + "% dano de técnica";
  return "+" + n + "% alcance · +" + gemBonus(f, i, true) + "% raio";
};
