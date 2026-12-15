import { captureTime, escalation, warTime, reserve } from "./conquest.js";
import { names, opening } from "./game.js";
import { pic } from "./art.js";
export function fortLabel(s) {
  const b = s.fort;
  if (b.contested) return "Centro disputado";
  if (b.challenger >= 0)
    return (
      names[b.challenger] + " · " + Math.ceil(captureTime - b.progress) + " s"
    );
  return b.owner < 0 ? "Fortaleza livre" : "Fortaleza · " + names[b.owner];
}
export function status(s, btn, time) {
  const f = s.teams[s.player],
    mode = f.auto ? (f.civilOnly ? "IA civil · " : "IA · ") : "";
  const alive = s.teams.filter((f) => !f.dead).length;
  return btn(
    "goals",
    s.time >= warTime
      ? "Guerra Total · " + escalation(s)
      : alive + " reinos • Conquista",
    mode + fortLabel(s),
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
  const b = s.fort,
    tier = escalation(s),
    wave = tier ? "Cerco +" + tier * 35 + "%" : "Início aos 25 min";
  return `<div class="warGuide"><p>O último reino com o Salão Real de pé vence. Ouro e controle territorial ajudam na conquista. A partida segue enquanto houver rivais.</p>
 <div class="crowns">${s.teams.map((f) => `<div class="${f.dead ? "fallen" : ""}">${crests[f.id]}<b>${names[f.id]}</b><small>${f.dead ? "Eliminado" : f.id === s.player ? "Seu reino" : "Em jogo"}</small></div>`).join("")}</div>
 <div class="warCard"><h4>${pic("flag")}Fortaleza Imperial</h4>
 <strong>${fortLabel(s)}</strong>
 <div class="gauge"><i style="width:${(100 * b.progress) / captureTime}%"></i></div>
 <p>Mantenha 3 militares no círculo por ${captureTime} s. O herói conta. A presença de um rival ou a falta de tropas faz o progresso recuar.</p>
 <p>Enquanto sua bandeira estiver hasteada, você ganha visão de 68 m e +25% contra edifícios. A cada minuto, receba 25 alimentos e 20 de ouro. A entrega aguarda o fim de disputas. Herói presente na captura ganha 20 XP.</p>
 ${btn("visitFort", "Ver Fortaleza no mapa", "", "gold")}</div>
 <div class="warCard"><h4>${pic("battle")}Guerra Total</h4><strong>${wave}</strong>
 <p>Aos 25 min e a cada 2 min, todos ganham 60 alimentos, 50 de ouro e +35 pontos percentuais de dano contra edifícios, até +175%. Com menos de 5 militares e uma vaga livre, chega um espadachim.</p></div>
 <p>Varkor retorna 7 minutos após cada captura, em outra caldeira e com asas: saia do anel dourado e golpeie enquanto estiver exposto. O Coração substitui o bônus de cerco da Fortaleza enquanto estiver ativo. A Guerra Total se soma ao maior bônus.</p></div>`;
}
