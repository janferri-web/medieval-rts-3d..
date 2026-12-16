import { VARKOR } from "./config/melhorias.js";
import { pic } from "./art.js";
import { activeLaw, agenda, councilEnd, edicts } from "./court.js";
import { wardCost } from "./sight.js";
import { announced, dragonHP, roosts } from "./dragon.js";
import { names, colors, varkorWarning } from "./game.js";
import { dist } from "./world.js";

export const sigil =
  "M20 3L24 13L34 4L31 17L38 14L31 26L26 27L23 36H17L14 27L9 26L2 14L9 17L6 4L16 13ZM11 19L17 22L16 19ZM29 19L23 22L24 19ZM18 31L19 32M22 31L21 32";
export function royalUI(s, f, vision, btn, time, seal) {
  const law = activeLaw(s, f),
    remaining = time(Math.ceil(councilEnd(s) - s.time));
  const e = s.events[6],
    g = e.guard,
    fire = varkorWarning(s);
  const open = announced(s, e),
    sight = vision.visible(e);
  const danger =
    fire &&
    sight &&
    s.units.some(
      (u) =>
        u.team === f.id &&
        u.hp > 0 &&
        u.kind !== "w" &&
        dist(u, fire) <= fire.r,
    );
  const label = !open
    ? "Caldeira oculta"
    : e.owner >= 0
      ? names[e.owner] +
        (s.teams[e.owner].heart > s.time
          ? " · " + Math.ceil(s.teams[e.owner].heart - s.time) + " s"
          : " · retorna em " + time(Math.max(0, e.returnAt - s.time)))
      : !g
        ? "Desperta em " + Math.ceil(e.spawn - s.time) + " s"
        : g.hp <= 0
          ? "Capturar"
          : !sight
            ? roosts[e.region] + " · sem visão"
            : Math.ceil(g.hp) + " / " + dragonHP + " PV";
  const own = s.wards.filter((p) => p.team === f.id);
  const next = Math.ceil((f.nextWard || 0) - s.time);
  return {
    status:
      (s.time >= 30 && !law
        ? btn("open-laws", "Decreto", remaining, "council")
        : "") +
      (open && (e.owner === -1 || s.teams[e.owner].heart > s.time)
        ? btn(
            "open-dragon",
            seal(6) + (e.owner >= 0 ? "Coração" : "Varkor"),
            label,
            "ember",
          )
        : "") +
      (danger ? btn("dodge", "Esquivar", fire.wing ? "Asas de Varkor" : "Sopro de fogo", "danger") : ""),
    council: btn(
      "open-laws",
      "Conselho Real",
      law
        ? edicts[law][0] + " · " + remaining
        : s.time < 30
          ? "Abre em " + remaining
          : "Escolha até " + time(councilEnd(s)),
      "council",
    ),
    laws() {
      const advice =
        f.stock[1] < 75
          ? [
              "harvest",
              "As reservas de alimento estão baixas. Reforce a lavoura.",
            ]
          : open && e.owner < 0
            ? ["eyes", "Varkor está em disputa. Cubra os acessos à Caldeira."]
            : f.plan === 1
              ? ["eyes", "Use vigias no centro para antecipar invasões."]
              : f.plan === 0
                ? ["harvest", "Amplie a colheita para sustentar o crescimento."]
                : ["levy", "Poupe ouro ao recrutar. Acompanhe o consumo."];
      const [pick, reason] = agenda(s).includes("trade")
        ? s.sites.some((b) => b.team === f.id && b.started)
          ? ["guild", "Há uma obra em curso. Antecipe a entrega."]
          : f.mood >= 78 && f.plan === 0
            ? ["trade", "A satisfação permite aumentar a renda das minas."]
            : ["march", "Acelere a marcha e o transporte de recursos."]
        : advice;
      const cards = agenda(s)
        .map((k) => {
          const [title, role, buff, cost] = edicts[k];
          return btn(
            "decree-" + k,
            "<small>" +
              (!law && pick === k ? "♛ " : "") +
              role +
              "</small><b>" +
              title +
              "</b>",
            "<span>" +
              buff +
              "</span><em>" +
              cost +
              "</em>" +
              (law === k ? "Em vigor" : !law ? "Promulgar" : ""),
            law === k ? "council" : "",
            !!law,
          );
        })
        .join("");
      return (
        "<p>" +
        (s.time < 30
          ? "Primeira sessão em " + remaining + "."
          : law
            ? "Em vigor por mais " + remaining + " · " + edicts[law][0]
            : "Escolha 1 decreto · " + remaining) +
        '</p><div class="edicts">' +
        cards +
        "</div>" +
        (!law && s.time >= 30 ? '<p class="advice">♛ ' + reason + "</p>" : "") +
        (f.history?.length
          ? "<details><summary>Atas reais</summary><p>Sessões de 2 min. Em Tudo, a escolha é automática.</p><p>" +
            f.history
              .slice(-3)
              .map((h) => time(h.at) + " " + edicts[h.law][0])
              .join(" · ") +
            "</p></details>"
          : "") +
        btn("king", "Voltar ao Conselho")
      );
    },
    dragon(n, count) {
      return (
        '<div class="dragonTitle">' +
        '<img alt="Varkor" src="' +
        (window.assetPath?.("./05_Mundo/varkor-card.webp") ??
          "./05_Mundo/varkor-card.webp") +
        '">' +
        "<div>Caldeira " +
        (open ? roosts[e.region] : "oculta") +
        "<small>" +
        (open ? label : "Local revelado aos " + time(e.spawn - 35)) +
        "</small></div></div>" +
        (open
          ? '<div class="tiles">' +
            btn("look", "Ver local") +
            (e.owner < 0
              ? btn(
                  "quest-6",
                  n
                    ? "Enviar seleção (" + n + ")"
                    : "Enviar " + Math.min(6, count) + " tropas",
                  n ? "Marchar até a Caldeira" : "As mais próximas",
                  "ember",
                  !count,
                )
              : "") +
            "</div>"
          : "") +
        (g?.contrib && sight && g.hp > 0
          ? "<p>Dano efetivo · " +
            names
              .map((name, i) => name + " " + Math.round(g.contrib[i]))
              .join(" · ") +
            "</p>"
          : "") +
        (e.gold
          ? "<p>Ouro · " +
            names.map((name, i) => name + " +" + e.gold[i]).join(" · ") +
            ". Golpe final de " +
            names[g.lastTeam] +
            ".</p>"
          : "") +
        "<p>" +
        pic("flag") +
        ' Após a queda, segure a área por 6 s sem rivais (8 m).</p><b>Coração do Dragão · 90 s</b><div class="boons">' +
        [
          ["battle", "+35%", "Combate"],
          ["hammer", "+60%", "Edifícios"],
          ["food", "+25%", "Coleta"],
          ["heal", "+40 PV", "Na captura"],
        ]
          .map(
            ([key, n, label]) =>
              "<div>" +
              pic(key) +
              "<b>" +
              n +
              "</b><small>" +
              label +
              "</small></div>",
          )
          .join("") +
        "</div><details><summary>Combate e recompensas</summary><p>Rivais na área zeram a captura. Cada militar recupera até 40 PV. Varkor volta em 7 min.</p>" +
        "<p><b>Varkor · " +
        dragonHP +
        " PV</b><br>Mordida de 17. Saia do círculo de fogo em 2 s. Aos 40% de vida, o sopro passa de 38 para 52 de dano e se repete a cada 5 s. Após 14 s sem tropas num raio de 23 m, a luta reinicia.</p>" +
        "<p>150 de ouro · 80% pelo dano e 20% pelo último golpe. Cada reino que causar dano concede " + VARKOR.xp + " XP e " + VARKOR.ouro + " ouro ao seu herói a menos de 28 m da queda. Cada 50 XP dão +8% de dano, até +24%.</p></details>" +
        btn("open-hunt", "Ver expedições")
      );
    },
    watch: btn(
      "ward",
      "Erguer vigia",
      next > 0
        ? "Disponível em " + next + " s"
        : wardCost(s, f) + " madeira · 90 s",
      "",
      next > 0 || f.stock[0] < wardCost(s, f),
    ),
    intel: btn("open-intel", "Visão do reino", own.length + "/2 vigias"),
    intelPanel() {
      return (
        "<p>Heróis e cavaleiros leves erguem vigias no local onde estão. Cada uma revela 55 m por 90 s. A terceira substitui a mais antiga. Intervalo de 35 s e distância mínima de 15 m entre vigias suas. Custo atual de " +
        wardCost(s, f) +
        " madeira.</p>" +
        '<div class="tiles">' +
        own
          .map((p, i) =>
            btn(
              "beacon-" + i,
              "Vigia " + (i + 1) + " · " + Math.ceil(p.until - s.time) + " s",
              p.loss ? "Em disputa" : "Ver no mapa",
            ),
          )
          .join("") +
        "</div>" +
        "<p>Tropas ganham cobertura ao entrar no capim alto. Entre no mesmo campo, instale uma vigia dentro dele ou use Olhos do falcão para descobrir rivais. Um herói ou cavaleiro leve a até 22 m do centro pode usar Vigia no capim. Apenas quem ataca, usa uma habilidade ou instala uma vigia se expõe por 3 s.</p>" +
        "<p>Para derrubar uma vigia inimiga, mantenha uma tropa a até 6 m dela por 4 s sem defensores. No minimapa, círculos coloridos vazios indicam a última posição conhecida de adversários por até 12 s. A área cinza guarda o terreno explorado.</p>" +
        btn("king", "Voltar ao Conselho")
      );
    },
  };
}
export function mapIntel(mc, s, f, vision) {
  mc.save();
  for (const p of Object.values(f.intel || {}))
    if (p.until > s.time && !vision.visible(p)) {
      mc.globalAlpha = Math.min(1, (p.until - s.time) / 12);
      mc.strokeStyle = colors[p.team];
      mc.lineWidth = 2;
      mc.beginPath();
      mc.arc(160 + p.x / 2, 160 + p.z / 2, 5, 0, 2 * Math.PI);
      mc.stroke();
    }
  mc.globalAlpha = 1;
  for (const p of s.wards)
    if (vision.visible(p)) {
      let x = 160 + p.x / 2,
        z = 160 + p.z / 2;
      mc.strokeStyle = colors[p.team];
      mc.lineWidth = 2;
      mc.beginPath();
      mc.arc(x, z, 5, 0, 2 * Math.PI);
      mc.stroke();
      mc.fillStyle = "#fff3b5";
      mc.fillRect(x - 2, z - 3, 4, 6);
      if (p.team === f.id) {
        mc.globalAlpha = 0.6;
        mc.beginPath();
        mc.arc(
          x,
          z,
          27.5 * (activeLaw(s, f) === "eyes" ? 1.25 : 1),
          0,
          2 * Math.PI,
        );
        mc.stroke();
        mc.globalAlpha = 1;
      }
    }
  mc.restore();
}
