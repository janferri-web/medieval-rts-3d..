/** Células do atlas da vegetação cultivada do País do Vento (`wind_atlas.webp`, 4×2). */
export const WCELL = {
  dateFrond: 0,
  dateFrondDry: 1,
  dateFruit: 2,
  milletLeaves: 3,
  milletHead: 4,
  sorghumLeaves: 5,
  sorghumHead: 6,
  strawLeaves: 7,
} as const;

/** UV de uma célula (textura com flipY). [u0, vBase, u1, vTopo] */
export function windRect(cell: number): [number, number, number, number] {
  const col = cell % 4, row = Math.floor(cell / 4);
  const pu = 7 / 2048, pv = 7 / 1024;
  const u0 = col / 4 + pu, u1 = (col + 1) / 4 - pu;
  const vTop = 1 - row / 2 - pv, vBot = 1 - (row + 1) / 2 + pv;
  return [u0, vBot, u1, vTop];
}
