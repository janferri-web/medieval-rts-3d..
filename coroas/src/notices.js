import { gemIcon } from "./gemUI.js";
import { GEMAS } from "./config/melhorias.js";
import { pic } from "./art.js";

// O histórico guarda o aviso completo. No campo aparece só um sinal por vez.
// Conselhos do rei (advice.js): ícone + frase de poucas palavras.
function advice(body) {
  const pick = [
    ["Sem recursos para a escolta", "gold", "Escolta sem recursos. Recue!"],
    ["Varkor despertou", "dragon", "Derrote Varkor!"],
    ["O Salão de ", "battle", body.split(" está")[0].replace("O ", "") + " fraco!"],
    ["Liberte ", "flag", body.split(":")[0]],
    ["Ouro e ponto", "crown", "Fortaleça uma técnica (I)"],
    ["Cace as feras", "bow", "Cace feras: ouro e XP"],
    ["Erga uma torre", "tower", "Erga uma torre (Y)"],
    ["Recue! Volte", "home", "Recue e cure-se (T)"],
    ["Ouro de sobra", "gold", "Equipamento na loja (L)"],
    // 1.19 • respostas do rei ao pedido de acampamento
    ["Destacamento a caminho", "tent", body],
    ["Acampamento pronto", "tent", body],
    ["Perto demais", "tent", body],
    ["Longe demais", "tent", body],
    ["Já há um acampamento", "tent", body],
    ["Já temos", "tent", body],
    ["Terreno ruim", "tent", body],
    ["Faltam recursos", "gold", body],
    ["Não temos soldados", "helmet", body],
    ["A aldeia está sob ataque", "shield", body],
  ].find(([start]) => body.startsWith(start));
  return pick ? [pick[1], pick[2]] : ["crown", body];
}
export function notice(msg, seal) {
  const icon = (key) => (key === "dragon" ? seal(6) : pic(key));
  const item = (key, text, priority = 1) => ({
    icon: icon(key),
    text,
    priority,
  });
  // Bloco C: aviso do rei = brasão + ícone do assunto + frase curta.
  // O texto completo continua no histórico.
  // Marcha do rei: "Norte • 8 soldados • 20 s", depois partida, cancelamento ou desvio.
  const gem=GEMAS.tipos.findIndex(g=>msg.startsWith(g.nome+" "));
  if (gem>=0) return {icon:gemIcon(gem),text:msg,priority:3};
  if (msg.startsWith("Piratas · ")) return item(msg.includes("carga") || msg.includes("Carga") ? "gold" : "battle", msg, 3);
  if (msg.startsWith("Rei · Marcha · ")) {
    const body = msg.slice(15);
    const plain = body.includes(" soldados") || body.includes(" soldado ");
    const turned = body.startsWith("Redirecionada");
    // 1.18: o rei fala da marcha em primeira pessoa (frase curta).
    const [road, men, when] = body.split(" • ");
    const said = plain
      ? when === "partiu"
        ? "Marcha em curso · " + road + " · ×" + parseInt(men)
        : "Marcha pronta · " + road + " · ×" + parseInt(men)
      : turned
        ? "Marcha desviada: defendam a praça!"
        : "Marcha " + body.charAt(0).toLowerCase() + body.slice(1);
    return {
      ...item(turned ? "shield" : "flag", said, turned ? 3 : 2),
      royal: true,
      march: true,
      full: msg,
    };
  }
  if (msg.startsWith("Rei · ")) {
    const body = msg.slice(6);
    const soldiers = body.match(/Enviei (\d+|um) soldado/);
    const [key, text] = soldiers
      ? ["helmet", "Estou enviando reforços · ×" + (soldiers[1] === "um" ? 1 : soldiers[1])]
      : body.startsWith("Enviei reforços")
        ? ["flag", "Reforços à sua frente!"]
        : body.startsWith("Sem reservas")
          ? ["shield", "Não temos soldados disponíveis."]
          : body.startsWith("Poucos recursos")
            ? ["gold", "Poucos recursos. Recue!"]
            : body.startsWith("Proteja")
              ? ["shield", "A aldeia está sob ataque!"]
              : advice(body);
    return {
      ...item(key, text, body.startsWith("Proteja") ? 3 : 2),
      royal: true,
      full: msg,
    };
  }
  if (msg.startsWith("Varkor despertou"))
    return { ...item("dragon", "Varkor despertou", 2), royal: true, full: msg };
  if (msg.endsWith(" segue sem herói")) return item("helmet", msg, 3);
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
  // Zonas ricas: a renda periódica fica só no histórico (prioridade 0).
  if (/^(Vale Fértil|Mina Velha|Veio de Ferro) • \+/.test(msg))
    return item("gold", msg, 0);
  if (msg.includes(" libertada • "))
    return item("flag", msg.split(" • ")[0], 2);
  if (msg.includes(" libertou ")) return item("flag", msg, 1);
  if (msg.includes("o guardião voltou"))
    return item("shield", msg.replace(" • o guardião voltou", " perdida"), 1);
  if (msg.startsWith("Guardião caiu"))
    return item("flag", "Ocupe a zona · 6 s", 1);
  if (msg.includes("Guardião derrotado"))
    return item("gold", msg.split(" • ")[1]);
  if (msg.includes("Guerra Total"))
    return item("battle", msg.replace(" contra edifícios", ""), 2);
  if (msg.startsWith("Glória ")) return item("battle", msg.split(" • ")[0] + " · mais forte", 2);
  if (msg.includes("Grau"))
    return item("crown", msg.replace("Grau 1 • ", ""), 2);
  if (/alvo|Sinal dado/.test(msg))
    return item("battle", msg.split(" • ")[0], 0);
  return item("compass", msg.split(" • ")[0]);
}
