import { gemRank, gemLabel, gemBonus, gemLimit } from "./gemPower.js";
import { GEMAS as G } from "./config/melhorias.js";
import { cargo, onGround } from "./gems.js";
import { hallOf } from "./recall.js";
import { dist } from "./world.js";

const outline = [
  [
    [-6, -10],
    [6, -10],
    [9, -6],
    [9, 6],
    [6, 10],
    [-6, 10],
    [-9, 6],
    [-9, -6],
  ],
  [
    [0, -11],
    [9, -4],
    [9, 4],
    [0, 11],
    [-9, 4],
    [-9, -4],
  ],
  [
    [-6, -8],
    [6, -8],
    [11, -2],
    [0, 11],
    [-11, -2],
  ],
];
// Uma lapidação e uma cor por tipo, também no inventário e minimapa.
export function gemIcon(i) {
  const pts = outline[i];
  const facets = pts
    .map(([x, y], k) => {
      const [a, b] = pts[(k + 1) % pts.length];
      return (
        '<path d="M-2 0L' +
        x +
        " " +
        y +
        "L" +
        a +
        " " +
        b +
        'Z" fill="' +
        (k < 2 || k === pts.length - 1 ? "#fff" : "#051336") +
        '" opacity="' +
        (0.08 + 0.14 * (k % 3)) +
        '"/>'
      );
    })
    .join("");
  return (
    '<svg class="art" aria-hidden="true" viewBox="-13 -13 26 26"><polygon points="' +
    pts.join(" ") +
    '" fill="' +
    G.tipos[i].cor +
    '" stroke="#fbf5db" stroke-width="1.2"/>' +
    facets +
    '<path d="M-5 -4L-2 -6H3" fill="none" stroke="white" stroke-width="1.7"/></svg>'
  );
}
export function bagButton(s, h) {
  const items = cargo(s, h);
  return (
    '<button class="gemSatchel' +
    (items.length ? " loaded" : "") +
    '" data-act="gemBag" aria-label="Inventário de gemas, ' +
    items.length +
    '">' +
    gemIcon(items[0]?.i ?? 2) +
    "<b>" +
    items.length +
    "</b></button>"
  );
}
export function bagSheet(s, f, h, visible) {
  const held = cargo(s, h);
  const hall = hallOf(s, f);
  const cards = s.gems
    .map((g) => {
      const type = G.tipos[g.i],
        mine = held.includes(g);
      const available = onGround(g) && (!g.dropped || visible(g));
      const state = mine
        ? "Na bolsa"
        : g.returnAt != null
          ? "Retorna em<br>" + Math.ceil(g.returnAt - s.time) + " s"
          : available
            ? g.dropped
              ? "Caiu no campo"
              : "No mapa"
            : "Fora de vista";
      const dest = mine ? hall?.gate : available ? g : null;
      const label = dest && h ? "<br>" + Math.ceil(dist(h, dest)) + " m" : "";
      const rank = gemRank(f, g.i);
      const carry = gemLabel({ gemMask: 1 << g.i }, g.i);
      const gain = ["−2% dano recebido", "+3% dano", "+2% alcance · +4% raio"][
        g.i
      ];
      const title = type.nome + " <i>" + rank + "/" + gemLimit + "</i>";
      return `<button class="gemTile ${mine ? "carried" : ""}" ${dest ? 'data-act="gemPoint-' + g.i + '"' : "disabled"}>
        ${gemIcon(g.i)}
        <span><b>${title}</b> <em>${carry}</em>
        <small>${rank < gemLimit ? "Salão " + gain : "Grau máximo"} · ${type.bonus}</small></span>
        <strong>${state}${label}</strong></button>`;
    })
    .join("");
  const active = ["defesa", "dano", "alcance", "raio"]
    .map((label, i) => {
      const n = gemBonus(f, Math.min(i, 2), i === 3);
      return n ? label + " +" + n + "%" : "";
    })
    .filter(Boolean)
    .join(" · ");
  return (
    '<section class="gemSheet"><p>Na bolsa, a joia dá poder e cai se você morrer. No Salão, o bônus menor dura até o fim da partida.</p>' +
    cards +
    "<p>" +
    (active
      ? "Ativo · " + active
      : "Toque para buscar ou entregar. Até 3 melhorias por joia.") +
    "</p></section>"
  );
}
export function gemMarker(ctx, g, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 11, r / 11);
  ctx.beginPath();
  for (const p of outline[g.i]) ctx.lineTo(...p);
  ctx.closePath();
  ctx.strokeStyle = "#071724";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = G.tipos[g.i].cor;
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.restore();
}
export function gemMap(ctx, s, f, h, vision) {
  for (const g of s.gems)
    if (onGround(g) && (!g.dropped || vision.visible(g)))
      gemMarker(ctx, g, 160 + g.x / 2, 160 + g.z / 2, 9);
  const held = cargo(s, h),
    gate = hallOf(s, f)?.gate;
  if (gate && held.length) {
    ctx.save();
    ctx.strokeStyle = "#ffdf89";
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(160 + h.x / 2, 160 + h.z / 2);
    ctx.lineTo(160 + gate.x / 2, 160 + gate.z / 2);
    ctx.stroke();
    ctx.restore();
    gemMarker(ctx, held[0], 160 + gate.x / 2, 160 + gate.z / 2, 10);
  }
}
