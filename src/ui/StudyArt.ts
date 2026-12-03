/**
 * Ilustrações próprias (SVG vetorial pintado à mão em código) das pesquisas da Universidade e das
 * melhorias do Ferreiro. Cada cena tem céu/fundo em degradê, plano médio e o objeto principal em
 * primeiro plano, em tons naturais (pergaminho, terra, ferro, latão). Nenhum asset externo.
 */

const W = 160, H = 110;
let uid = 0;

/** moldura comum: fundo em degradê, vinheta e borda de pergaminho */
function frame(id: string, sky: [string, string], body: string) {
  const g = `g${id}${uid++}`;
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" class="art">
  <defs>
    <linearGradient id="${g}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
    <radialGradient id="${g}v" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>
    <linearGradient id="${g}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8e4dc"/><stop offset="0.5" stop-color="#9a9a9c"/><stop offset="1" stop-color="#5a5a5e"/></linearGradient>
    <linearGradient id="${g}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0d080"/><stop offset="1" stop-color="#9a6a24"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#${g}s)"/>
  ${body.replace(/#M#/g, `url(#${g}m)`).replace(/#B#/g, `url(#${g}b)`)}
  <rect width="${W}" height="${H}" fill="url(#${g}v)"/>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="6" fill="none" stroke="#c9a96a" stroke-opacity="0.55" stroke-width="2"/>
</svg>`;
}

const hills = (c1: string, c2: string) =>
  `<path d="M0 70 Q30 52 62 64 T120 58 T160 62 V110 H0Z" fill="${c1}"/><path d="M0 82 Q40 70 80 80 T160 76 V110 H0Z" fill="${c2}"/>`;

/** ovelha em perfil (escala s, lã l = 0..1 de volume, cor da face) */
const sheepSvg = (x: number, y: number, s: number, wool = 1, face = '#3a3430', flip = false) =>
  `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})"><ellipse cx="0" cy="0" rx="${12 + 4 * wool}" ry="${7 + 3 * wool}" fill="#efe9dc"/>${wool > 0.4 ? `<circle cx="-9" cy="-5" r="${4 + 2 * wool}" fill="#efe9dc"/><circle cx="1" cy="-7" r="${5 + 2 * wool}" fill="#f4efe4"/><circle cx="9" cy="-4" r="${4 + 2 * wool}" fill="#efe9dc"/>` : ''}<ellipse cx="${14 + 3 * wool}" cy="-4" rx="5" ry="4" fill="${face}"/><path d="M-9 ${6 + 2 * wool} v8 M-3 ${7 + 2 * wool} v8 M6 ${7 + 2 * wool} v8 M11 ${6 + 2 * wool} v8" stroke="${face}" stroke-width="2.5"/></g>`;

/** ilustração do rebanho (cabeçalho do menu de rebanhos) */
export function herdArt(n = 3): string {
  const pos: [number, number, number, boolean][] = [[44, 80, 1.1, false], [96, 86, 1.25, true], [128, 74, 0.85, false], [70, 70, 0.8, true], [24, 92, 0.55, false]];
  return frame('hd', ['#a8c8de', '#e6dcb8'], `${hills('#8aa860', '#6a8a42')}${pos.slice(0, Math.max(1, Math.min(5, n))).map(([x, y, s, f]) => sheepSvg(x, y, s, 1, '#3a3430', f)).join('')}
    <g transform="translate(146 46)"><path d="M0 0 V44" stroke="#6a4a2a" stroke-width="2.5"/><path d="M0 0 q-6 -2 -6 -8 q0 -5 5 -4" fill="none" stroke="#6a4a2a" stroke-width="2.5"/></g>`);
}

const ART: Record<string, () => string> = {
  // ------------------------------------------------------------------ Universidade
  agronomy: () =>
    frame('agr', ['#9cc3dd', '#e8dcb8'], `
    <circle cx="128" cy="24" r="11" fill="#f6e3a0"/>
    ${hills('#7d9a5a', '#5f7d3a')}
    ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${-10 + i * 30} 110 L${58 + i * 8} 72" stroke="#4a3a22" stroke-width="5" opacity=".55"/>`).join('')}
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<g transform="translate(${18 + i * 17} ${96 - (i % 2) * 3})"><path d="M0 0 C-4 -10 -2 -18 0 -24 C2 -18 4 -10 0 0" fill="#c9a43a"/><path d="M0 -6 l-6 -6 M0 -10 l6 -6" stroke="#6a8a32" stroke-width="2"/></g>`).join('')}
    <g transform="translate(34 64) rotate(-8)"><rect x="0" y="0" width="42" height="5" rx="2" fill="#6a4a2a"/><path d="M38 3 L50 18 L44 20 Z" fill="#8a8a8c"/><rect x="-4" y="-12" width="4" height="16" fill="#6a4a2a"/></g>
    <path d="M96 52 h22 v-8 l6 -6 l6 6 v8 h4" fill="none" stroke="#3a2a1c" stroke-width="2"/>`),
  mining: () =>
    frame('min', ['#4a4038', '#2a241e'], `
    <path d="M0 110 L0 40 Q30 18 70 26 Q120 12 160 34 V110Z" fill="#6a5a4a"/>
    <path d="M44 110 V62 Q70 34 98 62 V110Z" fill="#14100c"/>
    <path d="M40 110 V60 M102 110 V60 M36 58 H106" stroke="#7a5a32" stroke-width="7"/>
    <circle cx="71" cy="70" r="4" fill="#f0b040"/><circle cx="71" cy="70" r="12" fill="#f0b040" opacity=".18"/>
    <g fill="#d9b44a" stroke="#7a5a1a"><path d="M18 92 l8 -6 l9 4 l-2 10 l-12 2Z"/><path d="M118 96 l7 -8 l10 2 l1 10 l-12 3Z"/></g>
    <g fill="#6a6e78" stroke="#3a3c42"><path d="M8 104 l6 -9 l10 2 l2 9Z"/><path d="M136 82 l6 -6 l8 4 l-2 8 l-9 1Z"/></g>
    <g transform="translate(112 46) rotate(35)"><rect x="-2" y="0" width="4" height="40" fill="#8a6038"/><path d="M-18 2 Q0 -8 18 2 L16 5 Q0 -2 -16 5Z" fill="#M#" stroke="#3a3a3e"/></g>
    <rect x="58" y="96" width="30" height="10" rx="2" fill="#6a4a2a"/><circle cx="62" cy="107" r="3" fill="#2a2a2a"/><circle cx="84" cy="107" r="3" fill="#2a2a2a"/>
    <path d="M60 96 l6 -6 l8 2 l6 -4 l6 6Z" fill="#9a8a6a"/>`),
  logistics: () =>
    frame('log', ['#a9c6dc', '#e2d6b6'], `
    <path d="M0 70 H160 V110 H0Z" fill="#4f7a8a"/><path d="M0 74 Q20 71 40 74 T80 74 T120 74 T160 74" stroke="#cfe2ea" stroke-opacity=".5" fill="none"/>
    <g transform="translate(92 34)"><path d="M-30 34 Q0 44 34 34 L30 26 H-26Z" fill="#6a4a2a"/><path d="M0 26 V-14" stroke="#4a3a22" stroke-width="2.5"/><path d="M2 -12 Q22 0 2 22Z" fill="#efe6d0" stroke="#bfb29a"/><path d="M-2 -8 Q-20 2 -2 18Z" fill="#e4d8c0"/><path d="M0 -14 l8 3 l-8 3" fill="#9a2a26"/></g>
    <path d="M0 96 Q60 86 160 100 V110 H0Z" fill="#8a7a5a"/>
    <g transform="translate(14 76)"><rect x="0" y="8" width="44" height="12" rx="2" fill="#7a5432"/><rect x="4" y="-4" width="12" height="12" fill="#a07a48" stroke="#5a3a22"/><rect x="18" y="-2" width="12" height="10" fill="#a07a48" stroke="#5a3a22"/><ellipse cx="38" cy="2" rx="6" ry="7" fill="#8a5a32"/><circle cx="10" cy="22" r="7" fill="none" stroke="#3a2a1c" stroke-width="3"/><circle cx="36" cy="22" r="7" fill="none" stroke="#3a2a1c" stroke-width="3"/><path d="M44 14 H60" stroke="#5a3a22" stroke-width="3"/></g>
    <path d="M66 92 h18 l-4 -4 M84 92 l-4 4" stroke="#f0d080" stroke-width="2.5" fill="none"/>`),
  economics: () =>
    frame('eco', ['#5a3a2a', '#2a1c14'], `
    <rect x="0" y="76" width="160" height="34" fill="#6a4a2a"/><rect x="0" y="74" width="160" height="4" fill="#8a6038"/>
    <g transform="translate(80 18)"><path d="M0 0 V54" stroke="#B#" stroke-width="3"/><path d="M-40 8 H40" stroke="#B#" stroke-width="3"/><circle cx="0" cy="-2" r="4" fill="#B#"/>
      <path d="M-40 8 L-52 34 H-28Z M40 8 L28 30 H52Z" fill="none" stroke="#c9a96a"/><path d="M-54 34 Q-40 42 -26 34Z" fill="#B#"/><path d="M26 30 Q40 38 54 30Z" fill="#B#"/>
      <rect x="-12" y="54" width="24" height="4" fill="#B#"/>
      <g fill="#e8c060" stroke="#8a6020"><ellipse cx="-42" cy="30" rx="6" ry="2"/><ellipse cx="-40" cy="27" rx="6" ry="2"/><ellipse cx="-41" cy="24" rx="6" ry="2"/></g></g>
    <g fill="#e8c060" stroke="#8a6020">${[0, 1, 2, 3, 4].map((i) => `<ellipse cx="${20 + (i % 3) * 7}" cy="${92 - i * 3}" rx="9" ry="3"/>`).join('')}<ellipse cx="136" cy="94" rx="9" ry="3"/><ellipse cx="140" cy="90" rx="9" ry="3"/></g>
    <g transform="translate(104 82) rotate(-6)"><rect width="36" height="22" fill="#e8dcbc"/><path d="M4 6 H30 M4 11 H26 M4 16 H30" stroke="#6a5a3a"/><circle cx="30" cy="18" r="4" fill="#9a2a26"/></g>`),
  husbandry: () =>
    frame('hus', ['#a8c8de', '#e6dcb8'], `
    ${hills('#8aa860', '#6a8a42')}
    <path d="M0 88 H160" stroke="#6a4a2a" stroke-width="2"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<rect x="${i * 20}" y="80" width="3" height="14" fill="#6a4a2a"/>`).join('')}
    ${[[40, 78, 1], [86, 84, 1.25], [124, 76, 0.9]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="16" ry="10" fill="#efe9dc"/><circle cx="-10" cy="-6" r="6" fill="#efe9dc"/><circle cx="2" cy="-8" r="7" fill="#f4efe4"/><circle cx="10" cy="-5" r="6" fill="#efe9dc"/><ellipse cx="18" cy="-4" rx="5" ry="4" fill="#3a3430"/><path d="M-9 8 v8 M-3 9 v8 M6 9 v8 M11 8 v8" stroke="#3a3430" stroke-width="2.5"/></g>`).join('')}
    <g transform="translate(18 50)"><path d="M0 0 V40" stroke="#6a4a2a" stroke-width="2.5"/><path d="M0 0 q-6 -2 -6 -8 q0 -5 5 -4" fill="none" stroke="#6a4a2a" stroke-width="2.5"/></g>`),
  breeding: () =>
    frame('brd', ['#b8d0e0', '#eadfbc'], `
    ${hills('#8aa860', '#6a8a42')}
    <g transform="translate(46 74)">${sheepSvg(0, 0, 1.35)}<path d="M18 -10 q8 -8 4 -14 q-6 -2 -8 6" fill="none" stroke="#b8a888" stroke-width="3"/></g>
    ${sheepSvg(104, 78, 1.1, 1, '#3a3430', true)}${sheepSvg(122, 92, 0.6, 0.6, '#d9c9b0')}${sheepSvg(84, 96, 0.55, 0.5, '#d9c9b0', true)}
    <g transform="translate(78 30)"><path d="M0 8 C-10 -4 -18 4 -10 12 L0 20 L10 12 C18 4 10 -4 0 8Z" fill="#c0503a" stroke="#6a2a1a"/></g>`),
  grazing: () =>
    frame('grz', ['#9cc3dd', '#e8dcb8'], `
    <circle cx="132" cy="22" r="10" fill="#f6e3a0"/>
    ${hills('#7aa04a', '#5f8a36')}
    <path d="M0 74 Q80 66 160 74" stroke="#9a7a4a" stroke-width="2" stroke-dasharray="4 4" fill="none"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<path d="M${8 + i * 16} 108 c0 -8 3 -12 6 -16 M${12 + i * 16} 108 c1 -6 5 -9 8 -10" stroke="#9ac25a" stroke-width="2" fill="none"/>`).join('')}
    ${sheepSvg(52, 84, 0.9)}${sheepSvg(84, 80, 0.8, 1, '#3a3430', true)}${sheepSvg(112, 88, 0.95)}
    <g transform="translate(24 46)"><path d="M0 0 V44" stroke="#6a4a2a" stroke-width="2.5"/><path d="M0 0 q-6 -2 -6 -8 q0 -5 5 -4" fill="none" stroke="#6a4a2a" stroke-width="2.5"/><circle cx="6" cy="10" r="5" fill="#d9b48a"/><path d="M0 20 h12 v24 h-12z" fill="#7a6a4a"/></g>`),
  sanitary: () =>
    frame('san', ['#cfe0d8', '#ece2c4'], `
    ${hills('#8aa860', '#6a8a42')}
    ${sheepSvg(70, 82, 1.4)}
    <g transform="translate(122 54)"><rect x="-14" y="-6" width="28" height="30" rx="3" fill="#8a6038" stroke="#4a3018"/><rect x="-10" y="-14" width="20" height="10" rx="2" fill="#efe6d0" stroke="#4a3018"/><path d="M0 2 v16 M-8 10 h16" stroke="#c0503a" stroke-width="4"/></g>
    <g transform="translate(26 58)"><ellipse cx="0" cy="10" rx="6" ry="10" fill="#6a9a3c"/><path d="M0 0 V24" stroke="#3a5a22"/><ellipse cx="9" cy="16" rx="5" ry="8" fill="#7aaa4a"/></g>
    <g transform="translate(100 36)"><path d="M0 8 C-10 -4 -18 4 -10 12 L0 20 L10 12 C18 4 10 -4 0 8Z" fill="#c0503a" opacity=".8"/></g>`),
  shearing: () =>
    frame('shr', ['#c8d4dc', '#e8dcc0'], `
    <rect x="0" y="80" width="160" height="30" fill="#8a7a52"/>
    ${sheepSvg(64, 80, 1.5, 0.15, '#3a3430')}
    <g transform="translate(118 84)" fill="#efe9dc" stroke="#cfc6b4">${[0, 1, 2, 3, 4].map((i) => `<circle cx="${(i % 3) * 9 - 9}" cy="${-Math.floor(i / 3) * 8}" r="7"/>`).join('')}</g>
    <g transform="translate(104 30) rotate(30)"><path d="M-3 0 L0 -26 L3 0 Z" fill="#M#" stroke="#2a2a2e"/><path d="M5 2 L12 -22 L13 2 Z" fill="#M#" stroke="#2a2a2e"/><path d="M-4 0 q8 14 18 2" fill="none" stroke="#6a4a2a" stroke-width="4"/></g>`),
  administration: () =>
    frame('adm', ['#3a2c24', '#1e1712'], `
    <rect x="0" y="70" width="160" height="40" fill="#5a3a24"/><rect x="0" y="68" width="160" height="4" fill="#7a5432"/>
    <g transform="translate(18 44) rotate(-4)"><rect width="78" height="40" fill="#e9ddbc"/><rect x="-4" y="-3" width="6" height="46" rx="3" fill="#cfbf98"/><rect x="76" y="-3" width="6" height="46" rx="3" fill="#cfbf98"/>
      <path d="M8 8 H60 M8 14 H66 M8 20 H56 M8 26 H64" stroke="#5a4a30"/><circle cx="62" cy="32" r="6" fill="#9a2a26"/><path d="M60 37 l-2 8 M64 37 l2 8" stroke="#9a2a26" stroke-width="2"/></g>
    <g transform="translate(118 38)"><path d="M-18 22 L-20 0 L-10 10 L0 -4 L10 10 L20 0 L18 22Z" fill="#B#" stroke="#7a5a1a"/><rect x="-19" y="20" width="38" height="7" fill="#B#" stroke="#7a5a1a"/><circle cx="0" cy="-5" r="3" fill="#c03a2a"/><circle cx="-10" cy="23" r="2" fill="#2a5a9a"/><circle cx="10" cy="23" r="2" fill="#2a8a4a"/></g>
    <path d="M110 92 L150 62" stroke="#efe6d0" stroke-width="2"/><path d="M150 62 q6 -10 2 -18 q-6 6 -8 16Z" fill="#efe6d0"/>
    <ellipse cx="104" cy="96" rx="8" ry="3" fill="#2a2a2e"/>`),
  // ------------------------------------------------------------------ Ferreiro
  swords: () =>
    frame('swd', ['#4a2c1c', '#1c120c'], `
    <circle cx="80" cy="96" r="40" fill="#f08a30" opacity=".18"/>
    ${[[-30, 66], [30, 94]].map(([r, x]) => `<g transform="translate(${x} 58) rotate(${r})"><path d="M-3 -46 L0 -54 L3 -46 V14 H-3Z" fill="#M#" stroke="#3a3a3e" stroke-width=".8"/><path d="M0 -44 V12" stroke="#fff" stroke-opacity=".5"/><rect x="-14" y="14" width="28" height="4" rx="1.5" fill="#B#"/><rect x="-2.5" y="18" width="5" height="16" fill="#5a3a22"/><circle cx="0" cy="36" r="4" fill="#B#"/></g>`).join('')}
    <path d="M40 104 H120 L112 96 H48Z" fill="#3a3a3e"/>${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${50 + i * 12}" cy="${30 + (i % 3) * 10}" r="1.2" fill="#ffc060"/>`).join('')}`),
  armor: () =>
    frame('arm', ['#3e3a36', '#1c1a18'], `
    <g transform="translate(80 54)"><path d="M-26 -30 Q0 -40 26 -30 L30 10 Q24 34 0 40 Q-24 34 -30 10Z" fill="#M#" stroke="#2a2a2e"/>
      <path d="M0 -36 V38" stroke="#fff" stroke-opacity=".35"/><path d="M-24 -4 Q0 4 24 -4 M-26 12 Q0 20 26 12" stroke="#3a3a3e" fill="none"/>
      <path d="M-26 -30 Q-40 -30 -44 -18 Q-36 -10 -28 -14Z M26 -30 Q40 -30 44 -18 Q36 -10 28 -14Z" fill="#M#" stroke="#2a2a2e"/>
      ${[-18, -8, 8, 18].map((x) => `<circle cx="${x}" cy="-26" r="1.6" fill="#B#"/>`).join('')}<path d="M-12 -38 Q0 -30 12 -38" fill="none" stroke="#B#" stroke-width="2"/></g>
    <g transform="translate(28 70)"><path d="M0 -26 H22 V6 Q11 20 0 6Z" fill="#9a2a26" stroke="#B#" stroke-width="2"/><path d="M11 -26 V16 M0 -8 H22" stroke="#B#" stroke-width="2"/></g>
    <g transform="translate(132 72)"><path d="M-12 -20 Q0 -30 12 -20 V6 H-12Z" fill="#M#" stroke="#2a2a2e"/><path d="M-12 -8 H12" stroke="#1a1a1e" stroke-width="2.5"/></g>`),
  arrows: () =>
    frame('arw', ['#b9cfdc', '#e4d8bc'], `
    ${hills('#7d9a5a', '#5f7d3a')}
    <g transform="translate(122 70)"><circle r="22" fill="#efe6d0"/><circle r="16" fill="#9a2a26"/><circle r="10" fill="#efe6d0"/><circle r="5" fill="#9a2a26"/><path d="M-6 22 L-12 40 M6 22 L12 40" stroke="#6a4a2a" stroke-width="3"/></g>
    ${[[-2, 0], [3, -5], [-4, 6]].map(([dy, a]) => `<g transform="translate(${118 + a} ${68 + dy}) rotate(${190 + a * 2})"><path d="M0 0 H62" stroke="#8a6a3a" stroke-width="2"/><path d="M-2 0 L8 -4 L6 0 L8 4Z" fill="#M#" stroke="#2a2a2e" stroke-width=".6"/><path d="M54 0 l8 -5 h5 l-7 5 l7 5 h-5Z" fill="#efe6d0"/></g>`).join('')}
    <g transform="translate(24 48)"><path d="M0 -30 Q20 0 0 30" stroke="#6a4a2a" stroke-width="4" fill="none"/><path d="M0 -30 V30" stroke="#d8ccb0"/></g>
    <g transform="translate(40 92)">${[0, 1, 2].map((i) => `<path d="M${i * 10} 0 l4 -9 l4 9 l-4 -2Z" fill="#M#" stroke="#2a2a2e" stroke-width=".6"/>`).join('')}</g>`),
  tools: () =>
    frame('tls', ['#5a4434', '#2a2018'], `
    <rect x="0" y="80" width="160" height="30" fill="#6a4a2a"/><rect x="0" y="78" width="160" height="4" fill="#8a6038"/>
    <g transform="translate(40 58) rotate(-30)"><rect x="-2" y="-30" width="4" height="56" fill="#8a6038"/><path d="M-4 -30 L-18 -36 Q-20 -24 -4 -18Z" fill="#M#" stroke="#2a2a2e"/></g>
    <g transform="translate(82 54) rotate(10)"><rect x="-2" y="-26" width="4" height="54" fill="#8a6038"/><path d="M-20 -24 Q0 -34 20 -24 L18 -21 Q0 -28 -18 -21Z" fill="#M#" stroke="#2a2a2e"/></g>
    <g transform="translate(122 56) rotate(24)"><rect x="-2" y="-30" width="4" height="50" fill="#8a6038"/><path d="M-8 20 H8 L6 38 Q0 44 -6 38Z" fill="#M#" stroke="#2a2a2e"/></g>
    <g transform="translate(26 94)"><rect width="22" height="6" fill="#4a4a4e"/><rect x="18" y="-3" width="10" height="12" fill="#M#"/></g>
    ${[0, 1, 2, 3].map((i) => `<path d="M${60 + i * 6} 100 l4 -10" stroke="#ffd070" stroke-opacity=".7"/>`).join('')}`),
  artillery: () =>
    frame('art', ['#8a9aa6', '#cfc4aa'], `
    <path d="M0 72 H160 V110 H0Z" fill="#7a6a4a"/>
    <g transform="translate(64 72)"><path d="M-30 -4 L44 -18 L46 -10 L-28 6Z" fill="#3a3a3e" stroke="#1a1a1e"/><circle cx="46" cy="-14" r="5" fill="#2a2a2e"/>${[-10, 10, 28].map((x) => `<path d="M${x} ${-6 - x * 0.18} v10" stroke="#5a5a60" stroke-width="3"/>`).join('')}
      <path d="M-34 4 L14 -2 L18 8 L-30 14Z" fill="#6a4a2a"/><circle cx="-14" cy="14" r="13" fill="none" stroke="#4a3a22" stroke-width="4"/><path d="M-14 1 V27 M-27 14 H-1" stroke="#4a3a22" stroke-width="2"/></g>
    <g fill="#dcdcd8" opacity=".75"><circle cx="122" cy="46" r="10"/><circle cx="134" cy="38" r="12"/><circle cx="148" cy="44" r="9"/></g>
    <g fill="#2a2a2e">${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${18 + (i % 3) * 9}" cy="${100 - Math.floor(i / 3) * 8}" r="4.5"/>`).join('')}</g>`),

  // ------------------------------------------------------------------ Arco 1: Os Senhores da Tempestade
  stormSecret: () =>
    frame('sts', ['#2a2c3a', '#14141c'], `
    <rect x="0" y="78" width="160" height="32" fill="#3a2a1c"/><rect x="0" y="76" width="160" height="3" fill="#5a4028"/>
    <g transform="translate(80 70)"><path d="M-52 4 Q-26 -6 0 4 Q26 -6 52 4 L50 12 Q26 2 0 12 Q-26 2 -50 12Z" fill="#d9c9a0" stroke="#7a6038"/>
      <path d="M-44 0 H-10 M-44 5 H-12 M10 0 H44 M12 5 H40" stroke="#6a5030" stroke-width=".8"/>
      <path d="M-30 -4 l6 -10 l-4 0 l6 -10" stroke="#8ab8ff" stroke-width="1.6" fill="none"/><path d="M26 -2 l-4 -8 l4 0 l-5 -9" stroke="#8ab8ff" stroke-width="1.2" fill="none"/></g>
    <g transform="translate(130 40)"><rect x="-4" y="0" width="8" height="34" fill="#e8dcc0"/><path d="M0 -4 q4 -6 0 -12 q-4 6 0 12Z" fill="#ffc860"/><circle r="16" cy="-8" fill="#ffc860" opacity=".12"/></g>
    <g transform="translate(30 38) rotate(-18)"><path d="M0 -24 V30" stroke="#5a3a22" stroke-width="3"/><path d="M0 -24 l-3 6 l3 -2 l3 2Z" fill="#M#"/></g>
    <path d="M60 18 l8 12 l-5 1 l9 14" stroke="#cfe2ff" stroke-width="2" fill="none" opacity=".85"/><path d="M60 18 l8 12 l-5 1 l9 14" stroke="#6aa0ff" stroke-width="5" fill="none" opacity=".25"/>`),
  windMetallurgy: () =>
    frame('wmt', ['#2a3a3a', '#141c1c'], `
    <circle cx="80" cy="96" r="44" fill="#f08a30" opacity=".16"/>
    <path d="M36 104 H124 L114 92 H46Z" fill="#3a3a3e"/><rect x="56" y="84" width="48" height="8" fill="#4a4a50"/>
    <g transform="translate(80 58)">${[[-14, 0, 12], [6, -6, 15], [18, 4, 10]].map(([x, y, h]) => `<path d="M${x} ${y + 14} L${x - 5} ${y} L${x} ${y - h} L${x + 5} ${y}Z" fill="#5fd0b0" stroke="#2a8a74" stroke-width=".8"/><path d="M${x} ${y - h} L${x + 2} ${y + 2}" stroke="#d8fff4" stroke-opacity=".8"/>`).join('')}</g>
    ${[0, 1, 2].map((i) => `<path d="M${18 + i * 6} ${30 + i * 14} q24 -10 44 0 t44 0" stroke="#d8f0ec" stroke-opacity="${0.5 - i * 0.12}" stroke-width="2" fill="none"/>`).join('')}
    <g transform="translate(128 74) rotate(-40)"><rect x="-2" y="-30" width="4" height="34" fill="#M#"/><rect x="-8" y="4" width="16" height="3" fill="#cfd6da"/><circle cx="0" cy="-12" r="2" fill="#5fd0b0"/></g>`),
  stormScroll: () =>
    frame('ssc', ['#1c1e2c', '#0c0c14'], `
    <g transform="translate(58 62)"><rect x="-30" y="-24" width="60" height="44" fill="#d9c9a0" stroke="#7a6038"/><rect x="-34" y="-28" width="68" height="6" rx="3" fill="#8a6038"/><rect x="-34" y="18" width="68" height="6" rx="3" fill="#8a6038"/>
      <path d="M-20 -12 H20 M-20 -4 H14 M-20 4 H18 M-20 12 H10" stroke="#6a5030"/><path d="M4 -16 l-6 12 l5 0 l-7 14" stroke="#3a6ad8" stroke-width="1.6" fill="none"/></g>
    <g transform="translate(118 58)"><circle r="18" fill="#6aa0ff" opacity=".16"/><path d="M0 -14 L10 -2 L6 14 L-6 14 L-10 -2Z" fill="#3a4a8a" stroke="#9ab8ff"/><path d="M0 -14 L2 14" stroke="#cfe2ff" stroke-opacity=".7"/>
      <path d="M-14 -18 l6 8 l-4 0 l6 8 M16 -16 l-5 7 l4 0 l-6 9" stroke="#cfe2ff" stroke-width="1.2" fill="none"/></g>
    <g transform="translate(118 92)"><ellipse rx="9" ry="6" fill="#d88a2a" stroke="#8a4a10"/><ellipse rx="4" ry="2.5" cx="-2" cy="-1" fill="#ffd08a" opacity=".7"/></g>`),
  windSword: () =>
    frame('wsw', ['#2c3a40', '#121a1e'], `
    <g transform="translate(80 56) rotate(-35)"><path d="M-3.5 -50 L0 -58 L3.5 -50 V16 H-3.5Z" fill="#M#" stroke="#3a3a3e" stroke-width=".8"/><path d="M0 -46 V12" stroke="#cfe6f0" stroke-dasharray="3 4"/>
      <path d="M-16 16 Q0 22 16 16 V20 Q0 26 -16 20Z" fill="#dfe6ea" stroke="#6a7a80"/><circle cy="18" r="3" fill="#5fd0b0"/><rect x="-2.5" y="22" width="5" height="16" fill="#3a2a1e"/><circle cy="40" r="4" fill="#5fd0b0" stroke="#dfe6ea"/></g>
    ${[0, 1].map((i) => `<path d="M${20 + i * 10} ${86 - i * 8} q30 -12 60 -4 t60 -10" stroke="#d8f0ec" stroke-opacity=".35" stroke-width="2" fill="none"/>`).join('')}`),
  windShield: () =>
    frame('wsh', ['#2c3a40', '#121a1e'], `
    <g transform="translate(80 54)"><path d="M-30 -34 H30 V0 Q30 30 0 44 Q-30 30 -30 0Z" fill="#4a5a64" stroke="#dfe6ea" stroke-width="3"/><path d="M0 -34 V44 M-30 -6 H30" stroke="#dfe6ea" stroke-width="2"/><circle r="7" cy="-6" fill="#5fd0b0" stroke="#dfe6ea" stroke-width="2"/></g>
    <path d="M18 30 l8 10 l-4 1 l7 11" stroke="#8ab8ff" stroke-width="1.4" fill="none" opacity=".6"/><path d="M16 52 h10" stroke="#8ab8ff" stroke-opacity=".3"/>`),
  windArmor: () =>
    frame('wam', ['#2c3a40', '#121a1e'], `
    <g transform="translate(80 54)"><path d="M-26 -30 Q0 -40 26 -30 L30 10 Q24 34 0 40 Q-24 34 -30 10Z" fill="#M#" stroke="#2a2a2e"/>
      <path d="M-24 -4 Q0 4 24 -4 M-26 12 Q0 20 26 12" stroke="#5fd0b0" stroke-width="1.6" fill="none"/><path d="M-12 -38 Q0 -30 12 -38" fill="none" stroke="#dfe6ea" stroke-width="2"/>
      <path d="M-26 -30 Q-40 -30 -44 -18 Q-36 -10 -28 -14Z M26 -30 Q40 -30 44 -18 Q36 -10 28 -14Z" fill="#M#" stroke="#2a2a2e"/>${[-18, -8, 8, 18].map((x) => `<circle cx="${x}" cy="-26" r="1.6" fill="#5fd0b0"/>`).join('')}</g>`),
  stormTraining: () =>
    frame('stt', ['#2a2c3a', '#14141c'], `
    <rect x="0" y="82" width="160" height="28" fill="#5a4a30"/>
    <g transform="translate(70 60)"><path d="M-6 -30 Q0 -36 6 -30 L8 0 L4 22 H-4 L-8 0Z" fill="#4a5a8a"/><circle cy="-38" r="6" fill="#c8a080"/><path d="M6 -24 L30 -46" stroke="#cfd6da" stroke-width="3"/>
      <path d="M8 -26 l6 -10 l-4 1 l8 -12 M18 -34 l6 -8 l-4 0 l6 -8" stroke="#cfe2ff" stroke-width="1.4" fill="none"/><path d="M6 -24 L30 -46" stroke="#6aa0ff" stroke-width="8" opacity=".25"/></g>
    <g transform="translate(122 68)"><rect x="-2" y="-10" width="4" height="26" fill="#6a4a2a"/><ellipse cy="-16" rx="8" ry="11" fill="#b8a070"/><path d="M-12 -12 H12" stroke="#6a4a2a" stroke-width="3"/></g>`),
};

/** SVG da pesquisa/melhoria (ou vazio se não houver ilustração) */
export function studyArt(id: string): string {
  return ART[id]?.() ?? '';
}
