import { escalation, warTime, reserve } from "./conquest.js";
import { names, opening } from "./game.js";
import { pic } from "./art.js";
import { isWar, warProgress, missionInfo } from "./valdoria.js";
import { GUERRA } from "./config/melhorias.js";
// 2.0 • Valdória: um cartão ilustrado pequeno com a fase da guerra (ícone,
// cinco marcos e uma barra fina) e, abaixo, a missão ativa com um símbolo.
const PHASE_ICON = ["tent", "flag", "catapult", "gate", "eagle"];
export function warCard(s) {
  const war = s.war,
    n = war.phase,
    pct = Math.round(warProgress(s) * 100);
  const pips = GUERRA.fases
    .map((_, i) => `<i class="${i < n - 1 ? "done" : i === n - 1 ? "now" : ""}"></i>`)
    .join("");
  let html =
    `<button data-act="goals" class="warCard" aria-label="Guerra de Valdória, fase ${n}: ${GUERRA.fases[n - 1]}">` +
    pic(PHASE_ICON[n - 1]) +
    `<span><b>${GUERRA.fases[n - 1]}</b><span class="pips">${pips}</span><span class="warBar"><em style="width:${pct}%"></em></span></span></button>`;
  const m = missionInfo(war.mission);
  if (m && !m.done && !m.failed) {
    const left = Math.max(0, Math.ceil(m.until - s.time));
    html +=
      `<button data-act="mission" class="missionChip${left < 20 ? " late" : ""}">` +
      pic(m.icone) +
      `<span>${m.curto}<small>${left}s</small></span></button>`;
  }
  return html;
}
export function status(s, btn, time) {
  if (isWar(s)) return warCard(s);
  const f = s.teams[s.player],
    mode = f.auto ? (f.civilOnly ? "IA civil · " : "IA · ") : "";
  const alive = s.teams.filter((f) => !f.dead).length;
  return btn(
    "goals",
    s.time >= warTime
      ? "Guerra Total · " + escalation(s)
      : alive + " reinos • Conquista",
    mode + "Derrube os Salões rivais",
    s.time >= warTime ? "warActive" : "",
  );
}
export function warning(w, s, f, count) {
  const min = reserve(w, s, f, opening[s.difficulty]);
  return (
    '<div class="reserveNote">' +
    pic("people") +
    "<div><b>" +
    count +
    " civis · reserva sugerida " +
    min +
    "</b><small>" +
    (count <= 3
      ? "Mantenha ao menos 3 civis."
      : count <= min
        ? "Recrutar reduz a reserva."
        : "1 civil por reforço.") +
    " Reforços prontos na praça.</small></div></div>"
  );
}
export function warGuide(s, btn, crests, time) {
  const tier = escalation(s),
    wave = tier ? "Cerco +" + tier * 35 + "%" : "Início aos 25 min";
  return `<div class="warGuide"><p>Proteja seu herói e seu Salão. Se um deles cair, você perde. Um rival só sai da guerra quando perde o Salão. Caçe criaturas, liberte zonas ricas e derrote guerreiros rivais para fortalecer o herói. A partida segue enquanto houver rivais.</p>
 <div class="crowns">${s.teams.map((f) => `<div class="${f.dead ? "fallen" : ""}">${crests[f.id]}<b>${names[f.id]}</b><small>${f.dead ? "Eliminado" : f.heroFallen ? "Sem herói" : f.id === s.player ? "Seu reino" : "Em jogo"}</small></div>`).join("")}</div>
 <div class="warCard"><h4>${pic("battle")}Guerra Total</h4><strong>${wave}</strong>
 <p>Aos 25 min e a cada 2 min, todos ganham 60 alimentos, 50 de ouro e +35 pontos percentuais de dano contra edifícios, até +175%. Com menos de 5 militares e uma vaga livre, chega um espadachim.</p></div>
 <p>Varkor retorna 7 minutos após cada captura, em outra caldeira e com asas: saia do anel dourado e golpeie enquanto estiver exposto. O Coração dá +60% contra edifícios por 90 s e se soma à Guerra Total.</p></div>`;
}
