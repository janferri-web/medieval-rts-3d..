import { VARKOR } from "./config/melhorias.js";
import { dist } from "./world.js";
import { announced, roosts } from "./dragon.js";
import { encounters, creatureType, openSite } from "./game.js";

// Os símbolos marcam a toca. A posição atual da criatura depende da visão.
const species = {
  wolf: [
    "#9fd9ed",
    "M2 2L9 6H15L22 2L20 12L12 22L4 12ZM5 9L10 11L9 13ZM19 9L14 11L15 13ZM9 16H15L12 19Z",
    "Mordida",
  ],
  boar: [
    "#f4bc74",
    "M1 9Q0 22 10 21L7 15Q3 15 1 9ZM23 9Q24 22 14 21L17 15Q21 15 23 9ZM2 3L8 5L12 1L16 5L22 3L17 12H7ZM8 14H16L13 20H11Z",
    "Investida",
  ],
  bear: [
    "#ff926d",
    "M1 8L3 4L6 8L5 12H2ZM7 6L9 1L11 6V10H8ZM13 6L15 1L17 6L16 10H13ZM18 8L21 4L23 8L22 12H19ZM4 18Q12 4 20 18Q22 24 12 21Q2 24 4 18Z",
    "Garra em arco",
  ],
  golem: [
    "#9ee1ab",
    "M3 6L12 1L21 6V16L16 22H8L3 16ZM5 9L11 11V14L6 13ZM19 9L13 11V14L18 13ZM8 18H16V16H8Z",
    "Golpe no chão",
  ],
  dragon: [
    "#ff8355",
    "M12 2L16 10L23 4L21 18L16 14L12 22L8 14L3 18L1 4L8 10Z",
    "Fogo",
  ],
};
const paths = new Map();
export function denPin(ctx, e) {
  const model = creatureType(e)?.modelo || "dragon",
    [color, path] = species[model];
  if (!paths.has(model)) paths.set(model, new Path2D(path));
  ctx.save();
  ctx.translate(160 + e.x / 2, 160 + e.z / 2);
  ctx.scale(...(model === "dragon" ? [1, 1] : [0.75, 0.75]));
  ctx.fillStyle = "#0a191feb";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.translate(-12, -12);
  ctx.fillStyle = color;
  ctx.fill(paths.get(model), "evenodd");
  ctx.restore();
}
export function bestiary(s, h, origin) {
  if (h?.kind !== "hero") h = null;
  const from = h || origin;
  const html = Object.entries(species)
    .map(([model, [color, path, move]]) => {
      const dragon = model === "dragon";
      const all = s.events.filter((e) =>
        dragon ? e.index === 6 : creatureType(e)?.modelo === model,
      );
      const e = all
        .filter(
          (e) => openSite(e) && announced(s, e) && (dragon || e.guard?.hp > 0),
        )
        .sort((a, b) => dist(from, a) - dist(from, b))[0];
      const k = dragon ? VARKOR : creatureType(all[0]),
        name = dragon ? "Varkor" : k.nome;
      const where = e
        ? (dragon ? "Caldeira " + roosts[e.region] : encounters[e.index][0]) +
          " · " +
          Math.round(dist(from, e)) +
          " m"
        : dragon
          ? "Aguarde o aviso"
          : "Sem feras vivas";
      return `<button data-act="hunt-${e?.index ?? "x"}" ${!e || !h ? "disabled" : ""} style="--ink:${color}">
 <svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${path}"/></svg>
 <span><b>${name} <i>${k.alerta} m</i></b><small>${move} · ${k.xp} XP · ${k.ouro} ouro</small><em>${where}</em></span></button>`;
    })
    .join("");
  return (
    '<div class="huntGrid">' +
    html +
    "</div><p>" +
    (h
      ? "Toque para caçar. O raio indica onde a fera percebe você."
      : "Herói indisponível.") +
    "</p>"
  );
}
