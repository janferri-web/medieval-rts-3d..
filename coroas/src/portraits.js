// 1.18 • Retratos. O rei de cada reino tem gravura própria (pintura com coroa e
// moldura do reino, montada por tools/reis.html) e aparece nos avisos, na escolha
// do reino e nas recompensas. O herói usa o próprio rosto (test/retratosHerois.py)
// nas telas do herói — o rei nunca se confunde com ele.
const IDS = ["aurora", "areia", "falcao"];
export const kingImage = (id) => "./reis/" + (IDS[id] ?? IDS[0]) + ".webp";
export const heroImage = (id) => "./herois/" + (IDS[id] ?? IDS[0]) + ".webp";
export const portrait = (f) =>
  `<img class="effigy king" src="${kingImage(f.id)}" alt="" draggable="false">`;
export const heroFace = (f) =>
  `<img class="effigy hero" src="${heroImage(f.id)}" alt="" draggable="false">`;
