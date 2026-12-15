import { pic } from "./art.js";

// O histórico guarda o aviso completo. No campo aparece só um sinal por vez.
export function notice(msg, seal) {
  const icon = (key) => (key === "dragon" ? seal(6) : pic(key));
  const item = (key, text, priority = 1) => ({
    icon: icon(key),
    text,
    priority,
  });
  if (msg.startsWith("Rei · "))
    return {
      ...item("crown", msg, msg.startsWith("Rei · Proteja") ? 3 : 2),
      royal: true,
    };
  if (msg === "Trabalhadores sob ataque") return item("people", msg, 3);
  if (msg === "Novo trabalhador") return item("people", msg);
  if (/sob ataque|perto da praça|em ruínas|perdeu o Salão/.test(msg))
    return item(
      "shield",
      msg.replace("Tropas rivais perto da praça!", "Invasão na praça"),
      3,
    );
  if (/capim|[Ee]mboscada/.test(msg))
    return item("brush", msg.split(" • ")[0], msg.includes("pronta") ? 1 : 2);
  if (msg.startsWith("Conquista •")) return item("medal", msg.slice(12));
  if (msg.startsWith("Obra concluída"))
    return item("hammer", msg.split(" • ")[1] + " ✓");
  if (msg.startsWith("Conselho Real")) return item("scroll", "Novo decreto", 0);
  if (msg.includes("pronto para marchar"))
    return item("helmet", msg.split(" pronto")[0] + " ✓");
  if (msg.includes("conquistou a Fortaleza"))
    return item("flag", "Fortaleza · " + msg.split(" ")[0], 2);
  if (msg.startsWith("Fortaleza •")) return item("flag", "Suprimentos", 0);
  if (msg.includes("tomou o Coração"))
    return item("dragon", "Coração · " + msg.split(" ")[0], 2);
  if (msg.startsWith("Varkor caiu"))
    return item("dragon", "Capture o Coração", 2);
  if (/Varkor|Caldeira/.test(msg))
    return item(
      "dragon",
      msg.startsWith("Varkor •") ? "Varkor em breve" : msg.split(" • ")[0],
      2,
    );
  if (msg.includes("Guardião derrotado"))
    return item("gold", msg.split(" • ")[1]);
  if (msg.includes("Guerra Total"))
    return item("battle", msg.replace(" contra edifícios", ""), 2);
  if (msg.includes("Grau"))
    return item("crown", msg.replace("Grau 1 • ", ""), 2);
  if (/alvo|Sinal dado/.test(msg))
    return item("battle", msg.split(" • ")[0], 0);
  return item("compass", msg.split(" • ")[0]);
}
