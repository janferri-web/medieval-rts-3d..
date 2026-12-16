// Melhoria 10 — ilustrações das conquistas da carreira (medalhões 64 × 64).
// Bloqueadas aparecem em tons de pedra (CSS), sem texto dentro do desenho.
const ring = (a, b) =>
  `<circle cx="32" cy="32" r="30" fill="${a}" stroke="#2a1b12" stroke-width="2"/>` +
  `<circle cx="32" cy="32" r="25.5" fill="none" stroke="${b}" stroke-width="1.6" stroke-dasharray="3 2.4"/>`;
const scenes = {
  // 2.0 • Águia imperial dourada sobre as muralhas de Valdória.
  valdoria:
    ring("#5a1020", "#e8b84a") +
    '<path d="M10 52V40H16V36H20V40H28V36H36V40H44V36H48V40H54V52Z" fill="#a8503a" stroke="#2a1b12" stroke-width="1.2"/>' +
    '<path d="M32 14L36 20L50 16L46 24L52 26L42 31L44 36L35 33L32 44L29 33L20 36L22 31L12 26L18 24L14 16L28 20Z" fill="#e8b84a" stroke="#5a3410" stroke-width="1.2"/>' +
    '<circle cx="32" cy="16" r="3.4" fill="#e8b84a" stroke="#5a3410" stroke-width="1"/>',
  // Cabeça de dragão rugindo sobre brasas.
  dragao:
    ring("#5a1d12", "#ffb35a") +
    '<path d="M12 44Q20 36 30 38L42 30L50 18L47 31L54 33L44 38Q38 47 26 49Q16 50 12 44Z" fill="#2b1714" stroke="#ff8a3a" stroke-width="1.4"/>' +
    '<path d="M42 30L36 22L40 21L46 26Z" fill="#3a201b" stroke="#ff8a3a" stroke-width="1"/>' +
    '<circle cx="41" cy="33" r="1.8" fill="#ffe27a"/>' +
    '<path d="M50 36Q58 38 60 44Q54 41 51 42Z" fill="#ffcf5a"/><path d="M51 38Q57 41 57 46" fill="none" stroke="#ff6a24" stroke-width="1.6"/>' +
    '<path d="M14 54Q18 50 22 54Q26 50 30 54Q34 50 38 54Q42 50 46 54" fill="none" stroke="#ff7a2a" stroke-width="2"/>',
  // Coroa com um punhal atravessado.
  coroa:
    ring("#3c2a12", "#ffd86a") +
    '<path d="M14 40L18 22L26 32L32 16L38 32L46 22L50 40Z" fill="#f4c24a" stroke="#6b4210" stroke-width="1.6"/>' +
    '<path d="M14 40H50V46H14Z" fill="#c98a28" stroke="#6b4210" stroke-width="1.4"/>' +
    '<circle cx="32" cy="36" r="3" fill="#d43a2a"/>' +
    '<path d="M10 52L46 18L50 20L48 24L14 56Z" fill="#dfe7ee" stroke="#3a4a58" stroke-width="1.2"/>' +
    '<path d="M8 50L14 56L12 58L6 52Z" fill="#7a4a22"/>',
  // Olhos na escuridão entre as folhas do capim.
  sombra:
    ring("#16241c", "#9be07a") +
    '<path d="M8 50Q14 26 20 50M16 52Q24 20 30 52M28 52Q34 22 40 52M38 52Q46 24 50 50M46 50Q52 30 56 48" fill="#2f6b3a" stroke="#183a20" stroke-width="1.2"/>' +
    '<path d="M22 38Q26 34 30 38Q26 41 22 38ZM34 38Q38 34 42 38Q38 41 34 38Z" fill="#e9ff9a"/>' +
    '<circle cx="26" cy="38" r="1.2" fill="#16241c"/><circle cx="38" cy="38" r="1.2" fill="#16241c"/>',
  // Escudo diante de uma muralha.
  muralha:
    ring("#1d2c3a", "#9fd0ff") +
    '<path d="M8 46V30H14V26H20V30H26V26H32V30H38V26H44V30H50V26H56V46Z" fill="#7f8a94" stroke="#2c343c" stroke-width="1.2"/>' +
    '<path d="M8 38H56M20 30V46M32 30V46M44 30V46" stroke="#5b646d" stroke-width="1"/>' +
    '<path d="M32 18L44 23Q43 40 32 48Q21 40 20 23Z" fill="#3d7bc4" stroke="#ffdc8d" stroke-width="1.8"/>' +
    '<path d="M32 22V44M24 28H40" stroke="#ffdc8d" stroke-width="1.4"/>',
  // Louros em volta de uma estrela intacta.
  invicto:
    ring("#2c2a1c", "#fff2b0") +
    '<path d="M20 50Q8 38 14 20M44 50Q56 38 50 20" fill="none" stroke="#8fbf4a" stroke-width="2.4"/>' +
    '<path d="M14 26l-4-2M13 32l-5 0M15 38l-4 3M18 44l-3 4M50 26l4-2M51 32l5 0M49 38l4 3M46 44l3 4" stroke="#8fbf4a" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M32 14L37 27L50 27L39 35L43 48L32 40L21 48L25 35L14 27L27 27Z" fill="#fff4c0" stroke="#c99a2a" stroke-width="1.6"/>',
  // Torre em ruínas com o estandarte fincado.
  conquista:
    ring("#3a1616", "#ff9a7a") +
    '<path d="M18 52V28L22 24V20H26V24H30V20H34V24H38V20H42V26L44 30V52Z" fill="#8a7a6a" stroke="#3a2c22" stroke-width="1.4"/>' +
    '<path d="M38 20L44 30L40 34L42 40L36 44" fill="#3a1616" stroke="none"/>' +
    '<path d="M24 34H30V42H24Z" fill="#2a1e18"/>' +
    '<path d="M46 52V10" stroke="#5a3a1a" stroke-width="2"/>' +
    '<path d="M46 12Q54 10 58 14Q54 18 46 20Z" fill="#d43a2a" stroke="#6b1a10" stroke-width="1"/>' +
    '<path d="M12 52H52" stroke="#5a4636" stroke-width="2"/>',
};
export function feat(id, cls = "") {
  return `<svg class="feat ${cls}" viewBox="0 0 64 64" aria-hidden="true">${scenes[id] || ring("#333", "#999")}</svg>`;
}
// Emblema do título (coroa simples com o número de degraus).
export function rank(i) {
  const bars = Array.from({ length: 7 }, (_, k) =>
    `<rect x="${10 + k * 6.5}" y="46" width="5" height="6" rx="1" fill="${k <= i ? "#ffd86a" : "#4a3a2a"}"/>`,
  ).join("");
  return `<svg class="rank" viewBox="0 0 64 64" aria-hidden="true">${ring("#24303a", "#d9b77c")}<path d="M16 38L19 20L26 30L32 14L38 30L45 20L48 38Z" fill="#f4c24a" stroke="#6b4210" stroke-width="1.6"/>${bars}</svg>`;
}
