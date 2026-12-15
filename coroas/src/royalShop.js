import { pic } from "./art.js";
import {
  level,
  stages,
  talents,
  catalog,
  resale,
  shopError,
  milestones,
  life,
} from "./legacy.js";
import { specs } from "./specialization.js";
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
export function shopSheet(f) {
  const bag = f.pack || [];
  const item = (i) => {
    const [name, price, icon, desc, needs] = catalog[i],
      error = shopError(f, i);
    const equipped = bag.includes(i);
    const recipe = needs
      ?.map(
        (j) =>
          `<span class="${bag.includes(j) ? "have" : ""}">${catalog[j][0].split(" ")[0]}</span>`,
      )
      .join(" + ");
    return `<div class="ware ${equipped ? "worn" : ""}"><div>${pic(icon)}<b>${name}</b></div>
 <small>${desc}</small>${needs ? `<small class="recipe">${recipe}</small>` : ""}
 <button data-act="${equipped ? "vend" : "buy"}-${i}" ${!equipped && error ? "disabled" : ""}>${equipped ? "Vender · " + resale(i) : error && error !== "Falta ouro" ? error : (needs ? "Forjar" : "Comprar") + " · " + price}</button></div>`;
  };
  return `<article class="heroSheet bazaar"><div class="headHero">${pic("gold")}<h1>Loja do herói</h1><b>${f.coins || 0} ouro · ${bag.length}/6</b><button data-act="resume" aria-label="Fechar">×</button></div>
 <p>Ganhe ouro caçando criaturas, derrotando guerreiros rivais e derrubando edifícios. A bolsa é pessoal.</p>
 <div class="roster">${catalog
   .slice(0, 6)
   .map((_, i) => item(i))
   .join("")}</div>
 <h4>Lendários · Combine duas peças e pague a diferença</h4>
 <div class="roster">${[6, 7, 8].map(item).join("")}</div>
 <footer><button data-act="skills">Habilidades</button><button data-act="resume" class="gold">Voltar ao jogo</button></footer></article>`;
}
