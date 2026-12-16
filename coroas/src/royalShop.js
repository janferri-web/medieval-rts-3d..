import { pic } from "./art.js";
import {
  level,
  stages,
  talents,
  resale,
  shopError,
  gearItem,
  compare,
  ATRIBUTOS,
  milestones,
  life,
} from "./legacy.js";
import { specs } from "./specialization.js";
import { EQUIPAMENTOS, ESPACOS, RARIDADES } from "./config/melhorias.js";
// Três cartões pequenos: ícone, vantagem e o que se perde. A escolha pode
// esperar (Depois) e fica marcada no herói.
function specCards(f) {
  return `<h4>Especialização · uma por partida</h4>
  <div class="specs">${specs[f.id]
    .map(
      ([name, icon, gain, loss], n) =>
        `<button data-act="perk-1-${n}">${pic(icon)}<b>${name}</b><small class="gain">${gain}</small><small class="loss">${loss}</small></button>`,
    )
    .join("")}</div>
  <button class="later" data-act="resume">Depois</button>`;
}
export function talentsUI(f) {
  const lvl = level(f);
  const i = stages.findIndex((n, j) => n <= lvl && f.perks?.[j] == null);
  const earned = talents(f)
    .map((pair, j) => pair[f.perks?.[j]]?.[0])
    .filter(Boolean);
  const next = milestones[lvl];
  const t = next ? f.heroXP || 0 : milestones[14];
  return `<div class="xpTrack"><span>Nv. ${lvl} · ${next ? t + " / " + next + " XP" : "Lendário"} · ${life(f)} PV</span>
  <span>${earned.join(" · ") || (lvl < 5 ? "Suprema no nível 5" : "")}</span></div>
  <div class="xpBar"><i style="width:${next ? (100 * (t - milestones[lvl - 1])) / (next - milestones[lvl - 1]) : 100}%"></i></div>
  ${
    i < 0
      ? ""
      : i === 1
        ? specCards(f)
        : `<h4>${["Passiva", "Especialização", "Talento"][i]} · Escolha uma por partida</h4>
  <div class="talents gifts">${talents(f)
    [i].map(
      ([name, desc], n) =>
        `<button data-act="perk-${i}-${n}">${pic(n ? "shield" : "crown")}<div><b>${name}</b><small>${desc}</small></div></button>`,
    )
    .join("")}</div>`
  }`;
}
// 1.17 • Loja em seis espaços: à esquerda o herói (prévia 3D) e os espaços;
// à direita as peças do espaço escolhido, com ilustração, raridade,
// atributos em símbolos e a diferença para o item equipado.
const STAT = {
  dano: ["battle", "Dano", "%"],
  defesa: ["shield", "Defesa", "%"],
  vel: ["boots", "Veloc.", "%"],
  vida: ["heal", "Vida", ""],
  tecnica: ["sun", "Técnica", "%"],
  escolta: ["flag", "Escolta", "%"],
  recarga: ["storm", "Recarga", "%"],
  alcance: ["aim", "Alcance", "%"],
  raio: ["rain", "Área", "%"],
  ouro: ["gold", "Ouro", "%"],
};
const statChip = (k, n, cls = "") => {
  const [icon, name, unit] = STAT[k];
  // Defesa e recarga reduzem (dano recebido e tempo): o número sai negativo.
  const shown = (k === "defesa" || k === "recarga" ? -n : n);
  return `<span class="st ${cls}" title="${name}">${pic(icon)}<b>${shown > 0 ? "+" : "−"}${Math.abs(shown)}${unit}</b><i>${name}</i></span>`;
};
const stats = (it) =>
  ATRIBUTOS.filter((k) => it[k]).map((k) => statChip(k, it[k])).join("");
// 1.20 • Mesmos símbolos nos cartões do presente do rei.
export const giftStats = stats;
const art = (id, it) =>
  `<img class="gearArt" src="./equipamentos/icones/${id}.webp" alt="" draggable="false" style="--rar:${RARIDADES[it.raridade].cor}">`;
let shopSlot = "arma";
export const setShopSlot = (k) => {
  if (ESPACOS.some((e) => e.id === k)) shopSlot = k;
};
export function shopSheet(f) {
  const gear = f.gear || {},
    owned = f.owned || [];
  const slots = ESPACOS.map((e) => {
    const id = gear[e.id],
      it = gearItem(id);
    return `<button data-act="slot-${e.id}" class="slot ${e.id === shopSlot ? "on" : ""}" aria-pressed="${e.id === shopSlot}" style="--rar:${it ? RARIDADES[it.raridade].cor : "#56636a"}">${it ? art(id, it) : pic(e.icone, "empty")}<small>${e.nome}</small></button>`;
  }).join("");
  const now = gearItem(gear[shopSlot]);
  const ware = ([id, it]) => {
    const worn = gear[shopSlot] === id,
      mine = owned.includes(id),
      why = shopError(f, id),
      diff = worn ? {} : compare(f, id),
      r = RARIDADES[it.raridade];
    // Comparação com o equipado: ▲ melhora, ▼ piora (em pontos).
    const delta = Object.entries(diff)
      .map(([k, n]) => {
        const [icon, name, unit] = STAT[k];
        return `<span class="st ${n > 0 ? "up" : "down"}" title="${name} em relação ao equipado">${pic(icon)}<b>${n > 0 ? "▲" : "▼"}${Math.abs(n)}${unit}</b><i>${name}</i></span>`;
      })
      .join("");
    const main = it.real
      ? worn
        ? `<span class="gift">${pic("crown")}Presente do rei</span>`
        : `<button data-act="buy-${id}">Equipar</button>`
      : worn
      ? `<button data-act="vend-${id}" class="sell">Vender · ${resale(id)}</button>`
      : mine
        ? `<button data-act="buy-${id}">Equipar</button><button data-act="vend-${id}" class="sell mini" aria-label="Vender por ${resale(id)}"><small>Vender</small>${resale(id)}</button>`
        : `<button data-act="buy-${id}" ${why ? "disabled" : ""}>${why === "Falta ouro" ? "Faltam " + (it.preco - (f.coins || 0)) : "Comprar e equipar"}<em>${pic("gold")}${it.preco}</em></button>`;
    return `<div class="ware gear ${worn ? "worn" : mine ? "kept" : ""}" style="--rar:${r.cor}">
 ${art(id, it)}<div class="gearInfo"><b>${it.nome}</b><span class="rar">${r.nome}${worn ? " · Equipado" : mine ? " · Guardado" : ""}</span>
 <div class="stats">${stats(it)}</div>${delta && now ? `<div class="stats cmp">${delta}</div>` : ""}</div>
 <div class="deal">${main}</div></div>`;
  };
  const list = Object.entries(EQUIPAMENTOS)
    .filter(([id, it]) => it.espaco === shopSlot && (!it.real || owned.includes(id)))
    .sort((a, b) => a[1].preco - b[1].preco)
    .map(ware)
    .join("");
  const e = ESPACOS.find((x) => x.id === shopSlot);
  return `<article class="heroSheet bazaar loja"><div class="headHero">${pic("gold")}<h1>Loja do herói</h1><b>${f.coins || 0} ouro</b><button data-act="resume" aria-label="Fechar">×</button></div>
 <div class="lojaCorpo"><div class="lojaLado"><div class="vitrine"><canvas id="vitrine" aria-label="Herói equipado"></canvas></div><div class="slots">${slots}</div></div>
 <div class="lojaLista"><h4>${e.nome} · ${e.papel}${now ? "" : " · vazio"}</h4><div class="wares">${list}</div></div></div>
 <footer><button data-act="skills">Habilidades</button><button data-act="resume" class="gold">Voltar ao jogo</button></footer></article>`;
}
