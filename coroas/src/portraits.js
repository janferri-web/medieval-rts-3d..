// Miniaturas dos soberanos. A mesma gravura acompanha o jogador até a crônica final.
const regalia = [
  [
    "#193676",
    "#87d5ff",
    "#ffda7c",
    "#eab483",
    "#ab6846",
    "#472522",
    '<path fill="#462622" d="M27 47Q37 67 47 55L53 55Q64 66 73 47L69 67L51 83L34 71Z"/><path fill="#af6741" d="M35 60L47 70L45 65L58 63L51 76Z"/><path fill="#f7cd68" stroke="#7b4823" d="M24 34L18 11L34 21L37 10L45 18L50 4L56 18L65 10L66 21L82 11L76 34Q50 27 24 34Z"/><path fill="#98511d" d="M24 26Q50 20 76 26V30Q50 25 24 30Z"/><path fill="#2462a2" stroke="#fff3bb" d="M50 13L56 22L50 31L44 22Z"/>',
  ],
  [
    "#8e3521",
    "#ff9041",
    "#ffe596",
    "#c78151",
    "#804136",
    "#261e2d",
    '<path fill="#fff0c8" d="M21 43Q11 10 43 9Q82 5 79 42Q60 25 27 35L23 65L15 83Z"/><path fill="#c98848" d="M19 22Q51 34 76 20L78 30Q50 36 19 27Z"/><path fill="#65281d" d="M17 32Q45 32 73 16L77 22Q46 39 19 37Z"/><path fill="#62241b" d="M26 45L50 53L75 43L71 66L51 84L30 71Z"/><path fill="#be522b" d="M28 49L71 60L47 59L67 65L33 62L54 75L30 67Z"/><path fill="#3cbfb5" stroke="#ffedb3" stroke-width="3" d="M55 19L63 27L55 35L47 27Z"/>',
  ],
  [
    "#701533",
    "#b596da",
    "#d6f6ff",
    "#ffc499",
    "#b76c53",
    "#4a2033",
    '<path fill="#81233f" d="M10 83L17 30Q26 7 50 4Q77 5 84 31L93 88L73 71L69 31Q48 18 32 37L27 70Z"/><path fill="#401933" d="M19 68L22 35L32 29L21 84M81 64L79 32L65 29L81 84"/><path fill="#8d392b" d="M41 60Q50 56 58 60Q49 66 41 60"/><path fill="#dff4ff" d="M18 19L45 27L50 15L55 27L82 19L68 31L54 31L50 39L45 31L31 31Z"/><path fill="#2aaace" d="M50 22L54 29L50 35L46 29Z"/>',
  ],
];
const portraits = regalia.map(
  ([cloth, light, gold, skin, shadow, hair, crown]) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="sky"><stop stop-color="${light}"/><stop offset="1" stop-color="#14232d"/></radialGradient><linearGradient id="metal" x2="0.7" y2="1"><stop stop-color="#fffad4"/><stop offset=".54" stop-color="${gold}"/><stop offset="1" stop-color="#976836"/></linearGradient></defs>
<path fill="url(#sky)" d="M0 0H100V100H0Z"/><circle cx="50" cy="45" r="40" fill="none" stroke="${gold}" opacity=".55"/>
<path fill="${hair}" d="M18 74L24 27Q49 0 75 24L81 74Z"/>
<path fill="${cloth}" d="M-5 100Q-2 69 35 67H65Q104 69 105 100Z"/>
<path fill="${shadow}" d="M34 60V72L50 84L65 70L63 59Z"/>
<path fill="${skin}" d="M27 31L46 18L71 28L69 52L63 64L51 71L42 69L30 56Z"/>
<path fill="${shadow}" d="M31 32L66 26L70 54L63 64L51 71L53 60L63 51L54 46L55 34L39 33Z"/>
<path fill="#fff2dc" d="M32 41L45 43L40 46Z M56 43L68 40L62 46Z"/>
<path fill="${hair}" d="M30 36L45 39L46 43L33 40Z M54 40L68 35L66 39L54 43Z M38 41H43V45H38Z M58 41H63V45H58Z"/>
<path fill="${shadow}" d="M50 41L45 54L53 53Z"/>${crown}
<path fill="url(#metal)" d="M1 92L8 78L23 72L36 88L14 84L22 96Z M99 92L92 78L77 72L64 88L86 84L78 96Z M21 68L50 86L80 68L51 95Z"/>
<path fill="${light}" stroke="${gold}" stroke-width="3" d="M50 80L58 88L50 98L42 88Z"/></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  },
);
export const portrait = (f) =>
  `<img class="effigy" src="${portraits[f.id]}" alt="" draggable="false">`;
