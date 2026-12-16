// Símbolos vetoriais compartilhados pelo cabeçalho, pelos custos e pelas ordens.
export const resources = ["wood", "food", "gold", "iron", "people", "mood"];
export const labels = [
  "Madeira",
  "Alimento",
  "Ouro",
  "Ferro",
  "Moradores",
  "Satisfação",
];
const palette = {
  bronze: ["fff4bd", "efb65d", "955423"],
  coin: ["fffec4", "ffc737", "b86112"],
  timber: ["e9a263", "ae5d31", "60341e"],
  silver: ["fffdf0", "a8bdcf", "4d667f"],
  blue: ["91e2f1", "4584b6", "20365c"],
  red: ["ffaf6b", "d44228", "811d1e"],
  leaf: ["dbf594", "7cb453", "28544b"],
  cream: ["fff5cc", "f4cc88", "ad7342"],
  water: ["d4fcff", "3fb4e6", "114878"],
  sand: ["ffe9b4", "d99c52", "7e4320"],
  venom: ["efffa6", "8bd63c", "2c5913"],
  violet: ["eeeaff", "8f82ff", "33298a"],
};
const stops = Object.entries(palette)
  .map(
    ([k, p]) =>
      `<linearGradient id="paint-${k}" x1="0" y1="0" x2=".24" y2="1">${p.map((v, i) => `<stop offset="${[0, 0.48, 1][i]}" stop-color="#${v}"/>`).join("")}</linearGradient>`,
  )
  .join("");
const g = (c, d, stroke = "#271e1a", w = 1.5) =>
  `<path d="${d}" fill="${palette[c] ? "url(#paint-" + c + ")" : c}" stroke="${stroke}" stroke-width="${w}"/>`;
const pen = (d, c = "#fff0be", w = 1.4) => g("none", d, c, w);
const group = (t, d) => `<g transform="${t}">${d}</g>`;
const round = (x, y, r, c, border = "#39271b", width = 1.5) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${palette[c] ? "url(#paint-" + c + ")" : c}" stroke="${border}" stroke-width="${width}"/>`;
const log = (x, y) =>
  group(
    `translate(${x} ${y})`,
    g("timber", "M2 1L18 -9Q26 -11 26 1L8 12Z") +
      pen("M7 3L21 -5M12 6L23 0", "#e6ab62", 1.4) +
      round(5, 7, 6.5, "cream") +
      round(5, 7, 3.2, "none", "#b06b36", 1.3) +
      pen("M5 7L3 1", "#9d592f", 1.1),
  );
const coin = (x, y) =>
  group(
    `translate(${x} ${y})`,
    g("coin", "M0 0Q11 -8 22 0V5Q13 12 0 5Z") +
      g("coin", "M0 0Q9 -8 22 0Q15 7 0 0Z", "#844813", 1) +
      pen("M3 4V6M7 5V7M12 6V8"),
  );
const bust = (c, hair) =>
  g(c, "M1 28Q2 16 11 16L14 14L19 17Q27 18 27 28Q14 34 1 28Z") +
  g("cream", "M8 7Q14 1 20 7L20 13L14 21L8 14Z") +
  g(hair, "M7 11Q4 0 15 1Q23 1 21 12L16 6L7 11Z") +
  pen("M8 18L14 23L20 18", "#ffda85");
const shine = g("#fffbd6", "M0 -6L1 -1L5 0L1 1L0 6L-1 1L-5 0L-1 -1Z", "none");
const blade =
  g("silver", "M20 30V10L24 1L28 10V30Z") +
  pen("M24 6V28", "#fff9d8", 1) +
  g("timber", "M22 32H26V45H22Z") +
  g("bronze", "M13 28H35V34L25 32L13 34Z") +
  round(24, 44, 3, "coin");
const eye =
  g("cream", "M2 24Q24 -4 46 24Q24 50 2 24Z") +
  round(24, 24, 10, "blue") +
  round(24, 24, 5, "#0b2635") +
  round(21, 21, 2, "white", "none");
const art = {
  // Retornar: Salão com a porta acesa e a seta de volta.
  home:
    g("timber", "M10 22L24 11L38 22V42H10Z") +
    g("red", "M5 24L24 7L43 24L39 27L24 14L9 27Z") +
    g("coin", "M19 42V32Q24 26 29 32V42Z", "#7a3d12", 1.3) +
    g("blue", "M24 7V1L32 3.5L24 6Z", "#20365c", 1) +
    pen("M44 36Q44 46 34 46M34 46L37 42M34 46L38 48", "#fff0be", 2.4),
  // 1.19 Acampamento: tenda de lona com estacas, fogueira e estandarte.
  tent:
    g("timber", "M4 44L24 9L44 44Z") +
    g("red", "M7 43L24 13L41 43H29L24 28L19 43Z", "#5e1a16", 1.3) +
    g("#17232a", "M19 43L24 28L29 43Z") +
    pen("M24 9V4M4 44L1 47M44 44L47 47", "#3a2a1c", 1.6) +
    g("blue", "M24 4V0.8L31 2.4L24 4Z", "#20365c", 1) +
    g("coin", "M33 46Q35 39 38 42Q40 38 41 46Z", "#7a3d12", 1),
  // Torre de defesa: fuste de pedra, ameias, seteira e bandeira.
  tower:
    g("silver", "M13 18H35L33 45H15Z") +
    g("silver", "M10 9H16V13H20V9H28V13H32V9H38V19H10Z") +
    g("#17232a", "M21 45V36Q24 32 27 36V45Z") +
    g("#17232a", "M23 22H25V29H23Z") +
    pen("M15 26H33M16 34H32", "#8fa3ad", 1.2) +
    g("bronze", "M23 9V1H25V9Z") +
    g("red", "M25 1.5L33 4L25 6.5Z", "#7a1f1a", 1) +
    pen("M14 19V42", "#fffbe0", 1.6),
  wood: log(6, 23) + log(18, 27) + log(10, 13),
  food:
    group(
      "rotate(-28 24 26)",
      g("bronze", "M4 26C3 13 12 10 25 11S45 14 44 25Q42 34 23 34Q6 34 4 26Z") +
        pen("M15 13L11 20M24 12L19 21M33 14L28 21", "#8c471e", 3) +
        pen("M16 13L12 20M25 12L20 21M34 14L29 21", "#fff0ac", 1.6),
    ) +
    g("red", "M31 26C18 20 18 39 28 43L32 42Q40 46 44 33Q44 22 33 26Z") +
    g("leaf", "M32 25Q33 15 44 18Q41 26 32 25Z") +
    pen("M32 26L29 19", "#72391c", 2.8) +
    pen("M24 33L26 29", "#ffda99", 2),
  gold:
    coin(3, 31) +
    coin(3, 25) +
    coin(3, 19) +
    coin(3, 13) +
    round(32, 29, 12.8, "coin") +
    round(32, 29, 9, "none", "#b96b1b", 1.5) +
    g("#fff0a2", "M32 22L36 29L32 36L28 29Z", "#b67320", 1) +
    group("translate(32 9)", shine),
  iron: [
    [1, 26],
    [17, 31],
    [8, 17],
  ]
    .map(([x, y]) =>
      group(
        `translate(${x} ${y})`,
        g("silver", "M0 7L3 -1L19 -10L28 -8L30 0L13 10Z") +
          g("#516982", "M13 10L11 1L28 -8L30 0Z", "#2c3c4d", 1) +
          g("#e3f1fb", "M3 -1L19 -10L28 -8L11 1Z", "#617f90", 0.9) +
          pen("M6 0L11 1L12 6", "#faf8f1"),
      ),
    )
    .join(""),
  people:
    group("translate(1 10)scale(.87)", bust("red", "timber")) +
    group("translate(24 9)scale(.86)", bust("leaf", "bronze")) +
    group("translate(8 9) scale(1.14)", bust("blue", "timber")),
  mood:
    round(24, 24, 18, "leaf", "#e2c278", 1.8) +
    round(24, 24, 15.4, "none", "#366349", 1.1) +
    pen(
      "M15 21Q18 15 20 21M28 21Q31 15 34 21M15 27Q24 38 33 27",
      "#183d33",
      2.8,
    ) +
    pen("M13 17Q17 10 25 10", "#ffffcf", 1.7),
  crown:
    g("coin", "M5 13L16 23L24 6L32 23L43 13L38 36L10 36Z") +
    g("bronze", "M9 33H39V40H9Z") +
    [5, 24, 43].map((x) => round(x, x === 24 ? 6 : 13, 3, "cream")).join("") +
    g("red", "M24 18L29 25L24 31L19 25Z") +
    pen("M13 36H35"),
  battle: group("rotate(43 24 24)", blade) + group("rotate(-43 24 24)", blade),
  scroll: group(
    "rotate(12 24 24)",
    g("cream", "M8 4H39Q45 5 43 13H36V37Q36 43 31 43H5Q1 39 5 34H9Z") +
      pen(
        "M10 34H28Q26 39 31 43M36 13Q35 6 39 5M15 13H30M15 19H29M15 25H24",
        "#874c21",
        2,
      ) +
      g("red", "M30 33L28 45L34 42L40 45L37 33Z") +
      round(34, 32, 6.4, "red") +
      round(34, 32, 3, "none", "#ffca72", 1),
  ),
  eye,
  scout: eye,
  brush:
    g(
      "leaf",
      "M21 41Q18 25 4 16Q17 17 22 26Q19 12 27 4Q31 20 28 27Q34 17 45 15Q34 26 30 41Z",
    ) + pen("M24 38L26 16M30 35L37 23", "#fff4bd", 1.7),
  hammer: group(
    "rotate(39 24 24)",
    g("timber", "M21 16H27L28 44H20Z") +
      g("silver", "M4 7H30Q39 8 44 18L31 15H4Z") +
      g("bronze", "M18 5H29V18H18Z") +
      pen("M6 9H16M32 10L36 12", "#fffbd3", 2),
  ),
  flag:
    g("blue", "M11 8Q20 3 26 8Q36 14 44 9L41 30Q34 35 25 30Q17 26 11 31Z") +
    g("bronze", "M7 4H12V45H7Z") +
    round(9.5, 5, 3, "coin") +
    group("translate(26 19)scale(1.25)", shine),
  compass:
    round(24, 24, 20, "bronze") +
    round(24, 24, 16, "#193640") +
    pen("M24 10V13M24 35V38M10 24H13M35 24H38") +
    g("red", "M36 10L27 27L20 21Z", "#f7d6a1", 1) +
    g("silver", "M20 21L27 27L12 38Z") +
    round(24, 24, 3, "coin"),
  medal:
    g("red", "M6 3H18L25 20L31 3H43L31 26H17Z") +
    round(24, 30, 15, "coin") +
    round(24, 30, 11, "none", "#a06020", 1.4) +
    g(
      "#fff2a2",
      "M24 21L27 27L34 28L29 33L30 39L24 35L18 39L19 33L14 28L21 27Z",
      "#995716",
      1,
    ),
  shield:
    g("blue", "M24 3L44 10Q43 36 24 46Q5 36 4 10Z", "#ffdc8d", 2) +
    g("silver", "M24 7L39 13Q37 32 24 41Z") +
    pen("M9 13L24 7V41Q11 33 9 13", "#efc370"),
  horse:
    g(
      "cream",
      "M6 24L18 11L18 3L25 8L30 4L31 11Q45 19 42 43H14L25 24L10 32L5 29Z",
    ) +
    g("timber", "M30 10Q44 14 45 40L36 40Q40 24 30 10Z") +
    round(21, 16, 2, "#180e0a") +
    pen("M12 21L16 28L30 18M8 26H10", "#5a2c1b", 2.4),
  helmet:
    g("silver", "M6 23Q8 6 23 6Q41 6 42 23L39 39L29 44L31 30H17L19 44L9 39Z") +
    g("#17232a", "M9 22L40 22L34 29H14Z") +
    g("bronze", "M20 6L24 2L28 6L26 36L23 40L21 36Z") +
    pen("M12 17L17 11", "#ffffe2", 2),
  bow:
    pen("M3 9L39 10L39 45", "#eee2b6") +
    pen("M4 8Q35 14 40 44", "#4d281b", 6) +
    pen("M4 8Q35 14 40 44", "#eeba63", 3) +
    pen("M6 42L37 12", "#f8d78c", 3) +
    g("silver", "M30 9L44 4L39 19Z"),
  heal:
    g("leaf", "M17 5H31V17H43V31H31V43H17V31H5V17H17Z", "#efdaa2", 2) +
    group("translate(27 16)", shine),
  aim:
    round(24, 24, 15, "none", "#f5c775", 3) +
    round(24, 24, 6, "red") +
    pen("M3 24H14M34 24H45M24 3V14M24 34V45", "#fff2c1", 3),
};
art.sp = group(
  "rotate(40 24 24)",
  g("timber", "M22 13H26V47H22Z") +
    g("silver", "M24 1L31 14L24 20L17 14Z") +
    g("red", "M26 18L39 22L36 28L26 24Z"),
);
art.sw = group("rotate(36 24 24)", blade);
art.hc = art.horse + group("translate(22 21)scale(.54)", art.shield);
art.ha = art.horse + group("translate(21 20)scale(.58)", art.bow);
art.obsidian =
  g("bronze", "M24 2L43 10L40 28Q36 40 24 46Q10 39 7 28L5 10Z") +
  g("#30234d", "M24 6L39 13L36 29L24 41L11 28L9 13Z") +
  g("#8766bd", "M24 7V40L12 27L10 14Z") +
  pen("M11 14L24 25L37 14M14 28L24 25L34 29", "#d4b6ff") +
  g("bronze", "M24 10L33 23L24 36L15 23Z") +
  g("#ebdcff", "M24 14L29 23L24 31L19 23Z");
art.eclipse =
  round(27, 19, 14, "red") +
  round(30, 16, 11, "#3d1e39") +
  g("silver", "M11 31L34 6L45 3L41 14L17 36Z") +
  pen("M14 34L41 7", "#fff", 2) +
  g("bronze", "M4 22L12 24L24 36L26 44L19 41L13 34L6 44L3 41L11 32L5 28Z") +
  round(14, 33, 3, "red");
art.boots = group(
  "rotate(12 24 24)",
  g("timber", "M14 7L36 5L30 26Q30 33 41 34L44 41L12 41L13 30L19 26Z") +
    g(
      "bronze",
      "M12 5L38 3L36 11L14 14ZM12 38L44 37L44 43L12 44ZM15 24L31 21L32 26L15 29Z",
    ) +
    g("leaf", "M20 21L1 12L6 22L16 28L6 27L13 33L22 29Z") +
    pen("M5 17L17 24M23 14L28 19M26 13L31 18"),
);
art.eternal =
  round(24, 27, 16, "bronze") +
  round(24, 27, 10, "#17374e") +
  pen("M10 30Q12 40 24 41M34 20L37 29", "#fff6c2", 2) +
  g("silver", "M9 12L16 4H32L39 12L24 26Z") +
  g("blue", "M12 12L18 6H30L36 12L24 23Z") +
  pen("M12 12H36M18 6L24 22L30 6M40 4V13M36 8H45");
art.amulet =
  pen("M5 2L24 23L43 2", "#bd7842", 4) +
  pen("M5 2L24 23L43 2", "#ffdf84") +
  g("bronze", "M8 11L18 18L24 12L30 18L40 11L36 28L24 46L12 28Z") +
  g("red", "M24 16L33 27L24 41L15 27Z") +
  g("#ffeb90", "M24 19L28 27L24 36L20 27Z") +
  pen("M10 25L3 17M38 25L45 17", "#ff9e56", 2);
art.sun =
  Array.from({ length: 8 }, (_, i) =>
    group("rotate(" + 45 * i + " 24 24)", g("bronze", "M20 14L24 1L28 14Z")),
  ).join("") +
  round(24, 24, 12, "coin") +
  round(24, 24, 7, "cream");
art.storm =
  pen(
    "M5 11Q33 0 44 13Q48 19 22 21Q-1 22 9 16Q20 9 34 13M10 29Q47 14 38 26Q35 32 18 33Q6 34 17 28M26 36L18 44L34 34",
    "#ffc577",
    4,
  ) + pen("M5 10Q32 0 43 12M9 28L30 21M16 31L33 28", "#fff8c0");
const arrowArt =
  g("silver", "M12 33L34 11L29 9L45 2L39 18L36 14L14 36L12 43L3 46L7 36Z") +
  pen("M14 33L39 8", "#ffed95");
art.arrow = arrowArt + pen("M4 32L25 11M15 44L36 23", "#79e7ff", 2);
art.rain = [-12, 0, 12]
  .map((x) =>
    group("translate(" + (x + 42) + " 42) rotate(180)scale(.72)", arrowArt),
  )
  .join("");
art.rush = art.shield + group("translate(8 -4)scale(.92)", arrowArt);
art.blade =
  art.eclipse + pen("M4 14Q2 44 40 39M7 19Q12 35 36 34", "#ffdd80", 2);

art.thunder =
  round(24, 24, 18, "#122753") +
  pen("M9 29A16 16 0 0 1 32 10M39 18A16 16 0 0 1 16 38", "#69ecff", 3) +
  g("silver", "M29 2L9 28H21L17 46L40 18H27Z", "#132037", 2) +
  pen("M28 7L15 24H27L21 39", "#94fafa", 2);
art.twin =
  group("translate(-3 -1)scale(.85)", arrowArt) +
  group("translate(8 9)scale(.82)", arrowArt) +
  pen("M6 26Q14 12 25 6M22 43Q36 37 42 24", "#ffc773", 3);
art.waterTwin =
  round(24, 24, 20, "#0d3d62") +
  round(17, 17, 7, "silver") +
  round(31, 17, 7, "blue") +
  g("blue", "M5 36Q15 12 27 35Q34 20 43 30L39 39H9Z") +
  pen("M4 34Q12 29 21 35T44 31M10 40Q20 37 25 41T39 37", "#93faff", 2.5);
// Bloco C: seis técnicas com desenho próprio, mesma luz (alto à esquerda),
// contorno escuro de 1,5 e um único tom de destaque por elemento.
const orbita = (rot, rx, ry, w = 3.2) =>
  `<ellipse cx="24" cy="25" rx="${rx}" ry="${ry}" transform="rotate(${rot} 24 25)" fill="none" stroke="#3a2212" stroke-width="${w + 2}"/>` +
  `<ellipse cx="24" cy="25" rx="${rx}" ry="${ry}" transform="rotate(${rot} 24 25)" fill="none" stroke="url(#paint-sand)" stroke-width="${w}"/>`;
const gota = (x, y, r, c) =>
  g(c, `M${x} ${y - r * 1.7}Q${x - r} ${y - r * 0.2} ${x} ${y + r}Q${x + r} ${y - r * 0.2} ${x} ${y - r * 1.7}Z`, "#16222c", 1.2);
// Salto da Maré: crista que se enrola e gotas em arco para o destino.
art.salto =
  pen("M10 22Q22 3 43 9", "#bff8ff", 1.6) +
  gota(30, 9, 2.6, "water") +
  gota(37, 8, 2.1, "water") +
  gota(42.5, 11.5, 1.6, "water") +
  g("water", "M3 40Q4 22 19 18Q31 15 36 25Q30 21 25 25Q21 30 28 34Q35 37 43 31Q39 43 24 44Q9 45 3 40Z") +
  pen("M7 37Q12 29 21 29M27 37Q33 38 39 35", "#e9ffff", 2);
// Clone d'água: o corpo e o duplo translúcido que nasce da poça.
art.duplo =
  round(31, 13, 5.6, "water", "#16222c") +
  g("water", "M20 41Q20 24 31 22Q42 24 43 41Z", "#16222c") +
  pen("M24 33Q31 28 39 33", "#d4fcff", 1.6) +
  round(18, 16, 5.8, "silver") +
  g("silver", "M6 42Q7 26 18 25Q29 26 30 42Z") +
  pen("M3 44Q11 40 19 44T35 44T46 42", "#93faff", 2.4);
// Manto de Areia: três faixas em órbitas cruzadas e grãos soltos.
art.manto =
  g("cream", "M24 15Q28 15 28 20Q28 24 24 24Q20 24 20 20Q20 15 24 15ZM16 37Q17 27 24 26Q31 27 32 37Z") +
  orbita(-20, 20, 6.5) +
  orbita(24, 19, 5.5, 2.8) +
  orbita(0, 15, 4, 2.4) +
  round(8, 12, 1.6, "sand", "#3a2212", 1) +
  round(41, 38, 1.8, "sand", "#3a2212", 1) +
  round(40, 10, 1.3, "sand", "#3a2212", 1);
// Sepulcro de Areia: duas massas se erguem nos lados e fecham sobre o alvo.
art.sepulcro =
  g("sand", "M3 43Q1 22 12 11Q18 6 22 9Q15 13 14 23Q13 34 21 42Z") +
  g("sand", "M45 43Q47 22 36 11Q30 6 26 9Q33 13 34 23Q35 34 27 42Z") +
  g("red", "M24 27L28 32L24 37L20 32Z") +
  pen("M2 44H46", "#ffdd85", 2.4) +
  pen("M7 33Q8 22 14 15M41 33Q40 22 34 15", "#fff0c4", 1.6) +
  round(24, 17, 1.4, "sand", "#3a2212", 1) +
  round(20, 21, 1.1, "sand", "#3a2212", 1) +
  round(28, 21, 1.2, "sand", "#3a2212", 1);
// Flecha Venenosa: ponta gotejando e névoa baixa onde cai.
art.veneno =
  round(13, 40, 6.5, "#8fd64fc8", "#2c5913", 1) +
  round(23, 42, 5, "#b7ec6ab0", "#2c5913", 1) +
  pen("M7 41L33 15", "#4a2a18", 4.4) +
  pen("M7 41L33 15", "#c98a52", 2.2) +
  g("cream", "M9 35L3 37L6 43L12 40Z") +
  g("venom", "M42 6L37 21L32 16L27 11Z") +
  gota(37, 30, 2.6, "venom") +
  gota(31, 37, 1.8, "venom");
// Descarga da Tempestade: espada erguida recebendo o raio do céu.
art.raio =
  group("translate(-9 -1)scale(1.3)", g("violet", "M33 1L25 10L29 11L22 19L36 8L31 7L37 1Z", "#1d1740", 1.2)) +
  g("silver", "M21.5 37V17L24 10L26.5 17V37Z") +
  g("bronze", "M14 36H34V40H14Z") +
  g("timber", "M22 40H26V46H22Z") +
  pen("M18 32L14 28L18 25L14 21M30 32L34 28L30 25L34 21", "#b9b0ff", 1.8);
// Dragão d'água: corpo em S que sai da poça, mandíbula aberta e bigodes.
art.dragao =
  g("water", "M4 43Q5 31 15 31Q25 31 23 22Q21 12 32 9L41 4L39 10L46 12L38 16Q33 18 32 23Q31 34 20 38Q12 41 11 45Z", "#16222c") +
  pen("M33 9Q38 2 45 3", "#d8fdff", 1.5) +
  pen("M38 16Q43 21 47 19", "#d8fdff", 1.3) +
  pen("M9 40Q12 34 18 34M22 30Q27 25 25 18", "#e9ffff", 2) +
  pen("M26 14L23 10M29 21L26 19M27 29L24 28", "#86fff5", 1.4) +
  round(35.5, 10.5, 1.6, "#e8ffff", "#16222c", 0.9) +
  gota(43, 27, 2, "water") +
  gota(38.5, 34, 1.5, "water") +
  pen("M2 45Q10 42 18 45T34 45", "#93faff", 2.2);
// Mão do deserto: mão gigante de areia que brota do chão e agarra o alvo.
art.mao =
  g("red", "M24 27L27.5 31.5L24 36L20.5 31.5Z") +
  g("sand", "M11 44L12 31Q10 23 13 17Q15 14 17.5 17L18.5 25L19.5 12Q21.5 8 24.5 11L24.5 24L26.5 10Q29.5 7 31.5 11L30.5 25L33.5 14Q36.5 12 37.5 16L35 31Q34 39 31 44Z", "#3a2212") +
  g("sand", "M12 31Q6 28 5 23Q6 19.5 9.5 21.5L14.5 27Z", "#3a2212") +
  pen("M19 27Q22 29 25 27M26 28Q29 30 31 28", "#3a2212", 1.2) +
  pen("M14 21Q14.5 17 16.5 16.5M21 14Q22 11 24 11.5", "#fff0c4", 1.4) +
  pen("M2 45H46", "#ffdd85", 2.4) +
  round(6, 40, 1.4, "sand", "#3a2212", 1) +
  round(41, 39, 1.6, "sand", "#3a2212", 1) +
  round(42, 8, 1.2, "sand", "#3a2212", 1);
// Investida relâmpago: lâmina carregada avançando com rastro e raio.
art.investida =
  pen("M2 30H15M4 36H17M7 42H19", "#b9b0ff", 2.2) +
  group(
    "rotate(-50 26 26)",
    g("silver", "M24.5 42V13L27 5L29.5 13V42Z") +
      g("bronze", "M19.5 41H34.5V44H19.5Z") +
      g("timber", "M25 44H29V48H25Z"),
  ) +
  g("violet", "M37 3L29 16L34 16L27 28L44 11L38 11L43 3Z", "#1d1740", 1.2) +
  pen("M20 34L24 31L22 29L27 25", "#d3fbff", 1.5);
// 2.0 • Guerra de Valdória: águia imperial, catapulta, joia, garra, trompa
// e portão, no mesmo traço dos demais ícones.
art.eagle =
  g("red", "M24 10L30 16L44 12L40 20L46 22L36 28L38 34L28 30L24 44L20 30L10 34L12 28L2 22L8 20L4 12L18 16Z", "#4a0c16", 1.4) +
  g("coin", "M20 8Q24 2 28 8L27 14H21Z", "#6b4414", 1.2) +
  g("coin", "M27 9L33 10L27 12Z", "#6b4414", 1) +
  pen("M24 18V30M19 22L24 26L29 22", "#ffe3a1", 1.4);
art.catapult =
  g("timber", "M6 38H42L40 34H8Z") +
  g("timber", "M14 34L24 18L34 34", "#3a2a1c", 2.2) +
  g("timber", "M23 25L40 7", "#3a2a1c", 3) +
  g("silver", "M37 4Q44 3 43 10Q38 12 36 7Z") +
  g("iron", "M9 44A4 4 0 1 1 17 44A4 4 0 1 1 9 44ZM31 44A4 4 0 1 1 39 44A4 4 0 1 1 31 44Z") +
  g("silver", "M4 10A4 4 0 1 1 12 10A4 4 0 1 1 4 10Z");
art.gem =
  g("violet", "M12 18L18 8H30L36 18L24 42Z", "#2a1650", 1.4) +
  pen("M12 18H36M18 8L24 18L30 8M24 18V42", "#e2d6ff", 1.1) +
  pen("M38 6L40 2M42 10L46 9M8 8L5 5", "#fff0be", 1.6);
art.claw =
  g("silver", "M10 40Q8 22 20 8Q16 24 18 40Z") +
  g("silver", "M20 42Q20 22 32 8Q27 26 28 42Z") +
  g("silver", "M30 42Q32 26 42 14Q38 30 38 42Z") +
  pen("M8 44H40", "#8a3a2a", 2.4);
art.horn =
  g("cream", "M6 34Q8 20 26 14L40 6L44 16L30 20Q18 24 16 38Z") +
  g("coin", "M38 5L45 17", "#6b4414", 3) +
  g("bronze", "M5 33L16 39L14 43L3 37Z") +
  pen("M22 30Q26 36 32 34M24 40Q30 44 36 40", "#fff0be", 1.4);
art.gate =
  g("red", "M4 44V14H12V8H16V14H32V8H36V14H44V44Z", "#4a1a12", 1.4) +
  g("#17232a", "M16 44V28Q24 18 32 28V44Z") +
  pen("M18 30V44M22 25V44M26 25V44M30 30V44M16 34H32M16 39H32", "#9aa3ad", 1.3) +
  g("coin", "M20 6H28V2H20Z", "#6b4414", 1);
// 2.0 • Corte da Lua Cheia: lua crescente de água e o cutelo gigante.
art.lua =
  g("water", "M40 8A20 20 0 1 0 40 40A15 15 0 1 1 40 8Z", "#0d3a52", 1.4) +
  group(
    "rotate(-35 24 24)",
    g("silver", "M21 4H31V30Q31 34 26 34H21Z") +
      g("#17232a", "M25 9A2.6 2.6 0 1 1 25 14.2A2.6 2.6 0 1 1 25 9Z") +
      g("silver", "M28 30A3 3 0 0 0 31 27V30Z") +
      g("timber", "M23 34H29V45H23Z") +
      g("bronze", "M20 33H32V36H20Z"),
  ) +
  pen("M6 30Q12 40 24 42M9 21Q11 30 18 35", "#bff4ff", 1.6);
export function installArt() {
  const sprite = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  sprite.setAttribute("class", "atlas");
  sprite.setAttribute("aria-hidden", "true");
  sprite.innerHTML =
    "<defs>" +
    stops +
    Object.entries(art)
      .map(
        ([k, d]) => `<symbol id="art-${k}" viewBox="0 0 48 48">${d}</symbol>`,
      )
      .join("") +
    "</defs>";
  document.body.prepend(sprite);
}
export function pic(k, cls = "") {
  return `<svg class="art ${cls}" aria-hidden="true" viewBox="0 0 48 48"><use href="#art-${k}"/></svg>`;
}

const pictograms = {
  "open-laws": "scroll",
  "open-intel": "eye",
  "open-hunt": "compass",
  "open-king": "crown",
  "open-army": "helmet",
  "open-build": "hammer",
  "decree-harvest": "food",
  "decree-levy": "helmet",
  "decree-eyes": "eye",
  "decree-trade": "gold",
  "decree-guild": "hammer",
  "decree-march": "horse",
  "train-lc": "horse",
  "train-hc": "hc",
  "train-ha": "ha",
  "train-ar": "bow",
  "train-sp": "sp",
  "train-sw": "sw",
  "train-hero": "crown",
  "plan-0": "gold",
  "plan-1": "flag",
  "plan-2": "battle",
  findHero: "crown",
  allArmy: "flag",
  ambush: "brush",
  ambushArmy: "brush",
  waiting: "brush",
  release: "battle",
  retreat: "shield",
  center: "flag",
  ward: "eye",
  grassWard: "eye",
  signal: "battle",
  switchMode: "brush",
  recall: "flag",
  "task-madeira": "wood",
  "task-lavoura": "food",
  "task-ouro": "gold",
  "task-ferro": "iron",
  save: "scroll",
  load: "compass",
  goals: "medal",
  help: "eye",
  alerts: "flag",
  new: "crown",
};
export const skillArt = {
  rush: "rush",
  sun: "sun",
  storm: "storm",
  blade: "blade",
  rain: "rain",
  arrow: "arrow",
  heal: "heal",
  guard: "shield",
  haste: "horse",
  weaken: "eye",
  power: "battle",
  scout: "scout",
};
export function illustrate(id, text) {
  const key = pictograms[id];
  return key
    ? `<span class="artTitle">${pic(key)}<span>${text}</span></span>`
    : text;
}
export function costs(values, stock) {
  return (
    '<span class="costs">' +
    values
      .map((v, i) => {
        if (!v) return "";
        const shortage = Math.ceil(v - stock[i]);
        const label =
          v +
          " " +
          labels[i].toLowerCase() +
          (shortage > 0 ? " · faltam " + shortage : "");
        return `<span title="${label}" class="price${shortage > 0 ? " short" : ""}">${pic(resources[i])}<span class="sr">${labels[i]} </span>${v}</span>`;
      })
      .join("") +
    "</span>"
  );
}
export function counters(f, q) {
  const values = [
    ...f.stock.map(Math.floor),
    q.total + "/" + q.cap,
    Math.round(f.mood) + "%",
  ];
  const warnings = [
    false,
    f.stock[1] < q.total * 2,
    false,
    false,
    q.total >= q.cap,
    f.mood < 40,
  ];
  return labels
    .map(
      (name, i) =>
        `<button class="counter${warnings[i] ? " warning" : ""}" data-act="${i < 4 ? "open-stock" : "open-king"}" title="${name} · ${i < 4 ? "Ver recursos e entregas" : "Abrir o Conselho"}">${pic(resources[i])}<span><b>${values[i]}</b><small>${name}</small></span></button>`,
    )
    .join("");
}
export function ledger(f, q, workers, sites, tasks) {
  const lines = resources
    .slice(0, 4)
    .map((k, i) => {
      const assigned = workers.filter(
        (u) => sites[u.job]?.type === tasks[i],
      ).length;
      const transit = workers
        .concat(f.freight || [])
        .reduce((n, u) => n + (u.bag?.[0] === i ? u.bag[1] : 0), 0);
      return `<tr><th>${pic(k)}${labels[i]}</th><td>${Math.floor(f.stock[i])}</td><td>${assigned}</td><td>${transit}</td><td>${f.delivered[i]}</td></tr>`;
    })
    .join("");
  return (
    '<table class="ledger"><thead><tr><th>Recurso</th><th>Estoque</th><th>Equipe</th><th>A caminho</th><th>Entregue</th></tr></thead><tbody>' +
    lines +
    '</tbody></table><p>Os recursos entram no estoque quando os trabalhadores chegam ao Salão. O total entregue inclui apenas a coleta desta partida.</p><div class="flows">' +
    pic("gold") +
    " Impostos +" +
    q.income.toFixed(1).replace(".", ",") +
    "/min " +
    pic("food") +
    " Consumo −" +
    q.food.toFixed(1).replace(".", ",") +
    "/min</div>"
  );
}
