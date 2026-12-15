import { pic, skillArt } from "./art.js";
import { portrait } from "./portraits.js";
import { heroes } from "./game.js";
import { paths, pairs, paired } from "./mastery.js";
import { heroHealth, gear, refund } from "./heroes.js";

export function heroDock(s, f, h) {
  const up = h?.kind === "hero",
    xp = h?.xp ?? f.heroXP ?? 0;
  const wait = Math.ceil(f.revive - s.time),
    pick = up && xp >= 50 && f.path == null;
  const text = up
    ? Math.ceil(h.hp) + " PV"
    : h
      ? "Em treino"
      : wait > 0
        ? "Retorno · " + wait + "s"
        : "Recrutar";
  const tip = up ? "Selecionar " + heroes[f.id] + " (H)" : "Abrir Exército";
  return `<button class="face" data-act="${up ? "findHero" : "army"}" title="${tip}" aria-label="${tip}">${portrait(f)}<i>${Math.min(3, Math.floor(xp / 50))}</i></button>
 <button class="vitals" data-act="${up ? "journal" : "army"}" title="${f.path != null ? paths[f.id][f.path][0] : heroes[f.id]}" aria-label="Consultar herói"><b>${heroes[f.id]} <span>${text}</span></b>
 <i><u style="width:${up ? Math.max(0, (100 * h.hp) / heroHealth) : 0}%"></u></i>
 <small>${xp} XP ${
   pick
     ? " • Escolher"
     : f.path != null
       ? " • " +
         [
           ["Cura", "Égide"],
           ["Marcha", "Miragem"],
           ["Visão", "Precisão"],
         ][f.id][f.path]
       : ""
 }</small>
 ${
   up
     ? `<div class="times">${[0, 1, 2, 3]
         .map((i) => {
           const t = Math.ceil((h.cool?.[i] || 0) - s.time);
           return `<span class="${(i === 3 && xp < 50) || t > 0 ? "cool" : ""}">${i === 3 && xp < 50 ? "◆" : t > 0 ? t : i + 1}</span>`;
         })
         .join("")}</div>`
     : ""
 }</button>
 <button class="openBag ${pick ? "choose" : ""}" data-act="${pick ? "journal" : "arsenal"}" aria-label="${pick ? "Escolher especialização" : "Abrir Arsenal"}">${pic(pick ? "crown" : "eclipse")}<small>${pick ? "Grau" : (f.items?.length || 0) + "/4"}</small></button>`;
}
export function pairPreview(f, id, can) {
  const index = pairs.findIndex((p) => p[0].includes(id));
  const [ids, name, effect] = pairs[index],
    other = ids.find((k) => k !== id),
    owned = f.items?.includes(id);
  const active = paired(f, index),
    ready = !owned && f.items?.includes(other);
  const after = Math.floor(f.stock[2]) + (owned ? refund(id) : -gear[id][1]);
  const warning = !owned && after < 65 && f.stock[2] >= 65;
  return `<div class="pair ${active || ready ? "lit" : ""}"><b>${name} · ${active ? "ativo" : ready ? "completa o par" : "par"}</b><button data-act="item-${other}">${pic(gear[other][4])} ${gear[other][0]} ›</button><span>${effect}</span></div>
 ${can ? `<div class="forecast ${warning ? "warn" : ""}">Saldo após ${owned ? "venda" : "compra"} · ${after} ouro${warning ? " · Faltará ouro para recrutar o herói de novo" : ""}</div>` : ""}`;
}
export function branches(f, h) {
  const locked = !(h.xp >= 50);
  return `<div class="branchTitle"><b>Especialização</b><span>${f.path != null ? "Escolha da partida" : locked ? "Disponível com 50 XP" : "Escolha uma para esta partida"}</span></div>
 <div class="branches">${paths[f.id].map(([name, desc, key], i) => `<button class="branch ${f.path === i ? "chosen" : ""}" data-act="path-${i}" ${locked || f.path != null ? "disabled" : ""}>${pic(skillArt[key])}<div><b>${f.path === i ? "✓ " : ""}${name}</b><span>${desc}</span></div></button>`).join("")}</div>`;
}
export function chronicle(f, clock) {
  const r = f.chronicle;
  if (!r || (!r.active && !r.events.length)) return "";
  const entries = [
    ["Abates", r.kills],
    ["Apoio", r.assists],
    ["Quedas", r.losses],
    ["Dano", Math.round(r.damage)],
    ["Caças", r.hunts],
    ["Supremas", r.casts[3]],
  ];
  return `<section class="chronicle"><div class="champion">${portrait(f)}<div><b>${heroes[f.id]} · ${f.heroXP || 0} XP</b><small>${paths[f.id][f.path]?.[0] || "Sem especialização"} · ${clock(r.active)} em campo</small></div></div>
 <div class="scoreHero">${entries.map(([k, v]) => `<div><b>${v}</b><small>${k}</small></div>`).join("")}</div>
 <details><summary>Histórico do herói</summary>
 <p>Apoio conta abates aliados próximos. Dano inclui tropas e criaturas. Caças contam as criaturas que renderam XP.</p>
 <p>Habilidades 1 a 4 · ${r.casts.join(" / ")}</p>
 ${r.events.map(([t, l]) => `<div><time>${clock(t)}</time> ${l}</div>`).join("")}
 </details></section>`;
}
