// 1.20 • Campanha imperial: cerimônia "O chamado do rei", escolha do presente
// (uma única vez) e o mapa-múndi ilustrado. Só desenho: as regras ficam em
// career.js (desbloqueio e escolha) e legacy.js (presente no início da partida).
import { CAMPANHA, EQUIPAMENTOS, RARIDADES } from "./config/melhorias.js";
import { names, heroes } from "./game.js";
import { crests, cloth, trim } from "./heraldry.js";
import { kingImage } from "./portraits.js";
import { giftStats } from "./royalShop.js";
import { pic } from "./art.js";

const gift = (id) => `<img class="giftArt" src="./equipamentos/icones/${id}.webp" alt="" draggable="false">`;

// Cerimônia depois da vitória do Capítulo 1 (texto curto, como pede a campanha).
const RES = ["madeira", "alimento", "ouro", "ferro"];
// "+12 ouro · +12 ferro /min"
export const tribute = (terr) =>
  terr.tributo
    .map((n, i) => (n ? "+" + n + " " + RES[i] : ""))
    .filter(Boolean)
    .join(" · ") + " /min";

export function ceremonySheet({ realm, hero, level, earned, points, feats, career, terr }) {
  const c = career.campanha,
    chosen = c.recompensa ? EQUIPAMENTOS[c.recompensa] : null;
  const united = [0, 1, 2].map((i) => `<span class="united team${i}">${crests[i]}</span>`).join("");
  const prize = [
    `<span class="prize">${pic("medal")}<b>+${points}</b><small>pontos</small></span>`,
    `<span class="prize">${pic("crown")}<b>Nível ${level}</b><small>${hero}</small></span>`,
    `<span class="prize">${pic("gold")}<b>${earned}</b><small>ouro ganho</small></span>`,
    feats ? `<span class="prize">${pic("flag")}<b>${feats}</b><small>conquista${feats > 1 ? "s" : ""}</small></span>` : "",
    terr ? `<span class="prize land">${pic("tent")}<b>${terr.bases} bases · ${terr.minas} minas</b><small>ilha ocupada · ${tribute(terr)}</small></span>` : "",
    chosen ? `<span class="prize royal">${gift(c.recompensa)}<b>${chosen.nome}</b><small>presente do rei</small></span>` : "",
  ].join("");
  return `<article class="ceremony team${realm}"><small>CAPÍTULO 1 · AS TRÊS COROAS</small><h1>O chamado do rei</h1>
<div class="ceremonyBody">
 <figure class="king"><img src="${kingImage(realm)}" alt="Rei de ${names[realm]}" draggable="false"><figcaption>Rei de ${names[realm]}</figcaption></figure>
 <div class="speech">
  <p>Graças à sua coragem, as três coroas foram reunidas sob uma única bandeira.</p>
  <p>Mas além das montanhas existe um império que ameaça nossas terras.</p>
  <p>Preciso novamente de sua experiência. Nossos exércitos marcharão ao amanhecer.</p>
  <div class="unitedRow">${united}</div>
 </div>
 <div class="heroStage"><canvas id="vitrine" aria-label="${hero} equipado"></canvas></div>
</div>
<div class="prizes">${prize}</div>
<footer>${c.pendente ? '<button data-act="rewards" class="gold">Escolher recompensa</button>' : '<button data-act="worldmap" class="gold">Mapa da campanha</button>'}${terr ? '<button data-act="tour">Ver a ilha</button>' : ""}<button data-act="summary">Resumo</button></footer></article>`;
}

// 2.0 • Cerimônia da queda de Valdória: o rei agradece, a técnica nova e a moldura.
export function imperialSheet({ realm, hero, level, points, career, fresh }) {
  const prize = [
    `<span class="prize">${pic("medal")}<b>+${points}</b><small>pontos</small></span>`,
    `<span class="prize">${pic("crown")}<b>Nível ${level}</b><small>${hero}</small></span>`,
    `<span class="prize royal moon">${pic("lua")}<b>Corte da Lua Cheia</b><small>${fresh ? "nova técnica liberada" : "técnica de ataque"}</small></span>`,
    `<span class="prize">${pic("eagle")}<b>Moldura da águia</b><small>carreira</small></span>`,
  ].join("");
  return `<article class="ceremony imperial team${realm}"><small>CAPÍTULO 2 · VALDÓRIA</small><h1>O império caiu</h1>
<div class="ceremonyBody">
 <figure class="king"><img src="${kingImage(realm)}" alt="Rei de ${names[realm]}" draggable="false"><figcaption>Rei de ${names[realm]}</figcaption></figure>
 <div class="speech">
  <p>As muralhas de Valdória caíram e o palácio é nosso.</p>
  <p>Leve esta lâmina de água: corta como a lua cheia.</p>
 </div>
 <div class="heroStage"><canvas id="vitrine" aria-label="${hero} equipado"></canvas></div>
</div>
<div class="prizes">${prize}</div>
<footer><button data-act="skills" class="gold">Ver a técnica</button><button data-act="worldmap">Mapa da campanha</button><button data-act="summary">Resumo</button></footer></article>`;
}

// Três presentes; escolher é definitivo.
export function rewardSheet(career) {
  const c = career.campanha;
  const cards = CAMPANHA.recompensas
    .map((id) => {
      const it = EQUIPAMENTOS[id],
        mine = c.recompensa === id;
      return `<div class="giftCard ${mine ? "mine" : ""}" style="--rar:${RARIDADES.real.cor}">
 ${gift(id)}<b>${it.nome}</b><span class="rar">${mine ? "Seu presente" : CAMPANHA.lema[id]}</span>
 <div class="stats">${giftStats(it)}</div>
 ${c.pendente ? `<button data-act="gift-${id}" class="gold">Escolher</button>` : ""}</div>`;
    })
    .join("");
  return `<article class="rewardSheet"><small>PRESENTE DO REI</small><h1>${c.pendente ? "Escolha uma recompensa" : "Recompensas do rei"}</h1>
<p>${c.pendente ? "Uma só, para sempre. Vem equipada no início de cada partida com o herói." : "Equipada no início de cada partida com o herói."}</p>
<div class="giftCards">${cards}</div>
<footer><button data-act="worldmap">Mapa da campanha</button></footer></article>`;
}

// ——— Mapa-múndi ———
// Pergaminho 800 × 450: a ilha das Três Coroas a oeste, o mar estreito, as
// Montanhas de Ferro e Valdória a leste; além, terras desconhecidas na névoa.
const tree = (x, y, k = 1) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 -14L7 -2H3L9 7H-9L-3 -2H-7Z" fill="#4f6b34" stroke="#2d3c1c" stroke-width="1"/><path d="M0 7V11" stroke="#4a3220" stroke-width="2"/></g>`;
const mount = (x, y, k = 1) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-18 10L-4 -16L4 -4L9 -10L20 10Z" fill="#a8916c" stroke="#5a4630" stroke-width="1.4"/><path d="M-4 -16L-1 -2L4 -4M9 -10L11 0" fill="none" stroke="#5a4630" stroke-width="1"/><path d="M-4 -16L-8 -8L-4 -9L-1 -6Z" fill="#f4ecd8"/></g>`;
const forest = (pts) => pts.map(([x, y, k]) => tree(x, y, k)).join("");
const range = (pts) => pts.map(([x, y, k]) => mount(x, y, k)).join("");
function castle(x, y, color) {
  return `<g transform="translate(${x} ${y})"><path d="M-26 8V-10H-20V-6H-14V-10H-8V-6H-2V-18H-6V-24H6V-18H2V-6H8V-10H14V-6H20V-10H26V8Z" fill="#cdbb98" stroke="#4a3a28" stroke-width="1.6"/>
<path d="M-4 8V0Q0 -5 4 0V8Z" fill="#3a2c20"/><path d="M0 -24V-36" stroke="#4a3a28" stroke-width="1.4"/><path d="M0 -36H12L9 -32L12 -28H0Z" fill="${color}" stroke="#2a1a10" stroke-width="0.8"/>
<path d="M-34 14Q0 22 34 14" fill="none" stroke="#6a5a40" stroke-width="2.4" stroke-dasharray="2 2"/></g>`;
}
// Brasão imperial de Valdória: águia negra de duas cabeças sobre ouro.
const eagle = (x, y, k = 1) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-20 -24H20V6Q20 22 0 30Q-20 22 -20 6Z" fill="#d9a634" stroke="#3a2410" stroke-width="2"/>
<path d="M0 -14Q-4 -20 -9 -18Q-6 -14 -8 -10Q-16 -14 -18 -6Q-12 -6 -10 -2Q-16 0 -14 6Q-8 2 -4 4L-6 16H6L4 4Q8 2 14 6Q16 0 10 -2Q12 -6 18 -6Q16 -14 8 -10Q6 -14 9 -18Q4 -20 0 -14Z" fill="#1d1a22"/>
<circle cx="-9" cy="-17" r="1" fill="#d9a634"/><circle cx="9" cy="-17" r="1" fill="#d9a634"/></g>`;

export function worldMapSheet(career, realm, opts = {}) {
  const c = career.campanha,
    won = c.regioes.includes("valdoria"),
    // A névoa sobe com animação só na primeira vez que o mapa é aberto depois da vitória.
    lift = won && !c.revelada,
    owner = won ? realm : null;
  const isle = [
    // Aurora (norte), Falcão (sudoeste), Areia (sudeste): fronteiras pontilhadas.
    { i: 0, d: "M118 104Q150 78 214 84Q268 88 290 118Q300 150 262 172L206 178Q160 176 128 164Q96 140 118 104Z", c: [205, 126] },
    { i: 2, d: "M128 164Q160 176 206 178L214 236Q206 296 168 318Q120 326 96 290Q78 240 98 200Q108 176 128 164Z", c: [150, 246] },
    { i: 1, d: "M206 178L262 172Q300 150 312 196Q326 246 300 290Q268 330 214 326Q180 322 168 318Q206 296 214 236Z", c: [262, 250] },
  ];
  const tint = (i) => (owner != null ? cloth[owner] : cloth[i]);
  const lands = isle
    .map(
      (t) => `<path class="land" d="${t.d}" fill="${tint(t.i)}" fill-opacity="${owner != null ? 0.55 : 0.26}" stroke="#5a4428" stroke-width="1.4" stroke-dasharray="${owner != null ? "0" : "5 3"}"/>`,
    )
    .join("");
  const flagsOn = isle
    .map((t) => {
      const who = owner ?? t.i;
      return `<g class="pin" transform="translate(${t.c[0]} ${t.c[1]})"><path d="M0 14V-20" stroke="#3a2a18" stroke-width="2"/><path d="M0 -20H20L16 -14L20 -8H0Z" fill="${cloth[who]}" stroke="${trim[who]}" stroke-width="1"/>
<text y="30" text-anchor="middle" class="mlbl">${names[t.i]}</text></g>`;
    })
    .join("");
  // Ilha ocupada: base militar (tenda) na antiga capital de cada reino derrotado
  // e uma picareta em cada mina, com a nossa cor.
  const terr = won ? c.territorio : null;
  const camp = (x, y) =>
    `<g transform="translate(${x} ${y})"><path d="M-9 6L0 -8L9 6Z" fill="${cloth[realm]}" stroke="#2a1a10" stroke-width="1.1"/><path d="M0 -8V6" stroke="${trim[realm]}" stroke-width="1"/><path d="M-12 7H12" stroke="#5a4428" stroke-width="1.6"/></g>`;
  const pick = (x, y) =>
    `<g transform="translate(${x} ${y})"><circle r="7" fill="#efe0b8" stroke="${cloth[realm]}" stroke-width="1.6"/><path d="M-4 4L4 -4M-1 -5Q4 -6 5 -1" fill="none" stroke="#3a2a18" stroke-width="1.5"/></g>`;
  const occupied = terr
    ? isle
        .filter((t) => t.i !== realm)
        .map((t) => camp(t.c[0] + 24, t.c[1] - 2) + pick(t.c[0] - 16, t.c[1] - 12) + pick(t.c[0] - 16, t.c[1] + 4))
        .join("")
    : "";
  const region = (x, y, title, state, cls) =>
    `<g class="mtag ${cls}" transform="translate(${x} ${y})"><rect x="-74" y="-15" width="148" height="34" rx="6"/><text y="0" text-anchor="middle" class="mttl">${title}</text><text y="13" text-anchor="middle" class="mst">${state}</text></g>`;
  const svg = `<svg class="worldMap ${lift ? "lift" : ""} ${won ? "won" : ""}" viewBox="0 0 800 450" role="img" aria-label="Mapa da campanha">
<defs>
 <radialGradient id="perg" cx="50%" cy="46%" r="70%"><stop offset="0" stop-color="#f1e0b4"/><stop offset=".7" stop-color="#ddc08a"/><stop offset="1" stop-color="#b48c55"/></radialGradient>
 <pattern id="ondas" width="40" height="18" patternUnits="userSpaceOnUse"><path d="M2 12Q8 6 14 12T26 12" fill="none" stroke="#6f8f8c" stroke-width="1.1" opacity=".55"/></pattern>
 <pattern id="hach" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V8" stroke="#8a7a62" stroke-width="1.2" opacity=".5"/></pattern>
 <filter id="nevoa" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
</defs>
<rect width="800" height="450" fill="url(#perg)"/>
<path d="M0 0H800V450H0Z M14 14V436H786V14Z" fill="#6a4a26" opacity=".55" fill-rule="evenodd"/>
<rect x="14" y="14" width="772" height="422" fill="none" stroke="#5a3a1a" stroke-width="2"/>
<!-- mar -->
<path d="M14 14H392Q360 90 372 170Q386 250 350 330Q330 400 362 436H14Z" fill="#9fb9b2" opacity=".75"/>
<path d="M14 14H392Q360 90 372 170Q386 250 350 330Q330 400 362 436H14Z" fill="url(#ondas)"/>
<!-- continente leste -->
<path d="M392 14H786V436H362Q330 400 350 330Q386 250 372 170Q360 90 392 14Z" fill="#e6d2a0" opacity=".55"/>
<!-- ilha -->
<path d="M118 104Q150 78 214 84Q268 88 290 118Q300 150 312 196Q326 246 300 290Q268 330 214 326Q180 322 168 318Q120 326 96 290Q78 240 98 200Q96 140 118 104Z" fill="#d9c08a" stroke="#5a4428" stroke-width="2.2"/>
${lands}
${forest([[140, 130, 0.8], [154, 122, 0.7], [250, 112, 0.8], [118, 262, 0.8], [132, 284, 0.7], [282, 236, 0.75], [244, 300, 0.7]])}
<path d="M205 140Q190 180 160 230M205 140Q230 190 262 236M160 230Q200 236 262 236" fill="none" stroke="#7a5a32" stroke-width="1.6" stroke-dasharray="4 3"/>
${flagsOn}
${occupied}
${region(205, 60, "Ilha das Três Coroas", owner != null ? (terr ? "Território nosso" : "Capítulo 1 · Conquistada") : "Capítulo 1 · Em guerra", owner != null ? "done" : "open")}
<!-- rota pelo mar -->
<path class="route" d="M300 214Q350 196 404 204" fill="none" stroke="#5a3a1a" stroke-width="2" stroke-dasharray="6 5"/>
<g transform="translate(346 188) scale(.8)"><path d="M-14 4H14L8 12H-8Z" fill="#6a4a2a"/><path d="M0 4V-16L12 0Z" fill="#efe3c4" stroke="#6a4a2a"/></g>
<!-- Montanhas de Ferro -->
${range([[428, 70, 1.1], [448, 110, 1.3], [430, 150, 1.0], [452, 196, 1.2], [436, 240, 1.1], [458, 286, 1.3], [440, 330, 1.0], [462, 372, 1.15]])}
<text x="414" y="420" class="mlbl small" transform="rotate(-82 414 420)">Montanhas de Ferro</text>
<!-- Valdória -->
<g class="valdoria">
 ${forest([[520, 120, 0.9], [536, 110, 0.8], [552, 124, 0.9], [528, 340, 0.85], [548, 352, 0.9], [690, 330, 0.85], [708, 342, 0.8]])}
 <path d="M478 210Q540 214 600 226Q650 236 700 226" fill="none" stroke="#7a5a32" stroke-width="2" stroke-dasharray="5 4"/>
 <path d="M600 226Q610 290 640 340M600 226Q590 160 640 110" fill="none" stroke="#7a5a32" stroke-width="1.6" stroke-dasharray="4 4"/>
 ${castle(610, 214, "#1d1a22")}
 ${castle(650, 116, "#1d1a22").replace("translate(650 116)", "translate(650 116) scale(.55)")}
 ${castle(646, 338, "#1d1a22").replace("translate(646 338)", "translate(646 338) scale(.55)")}
 ${eagle(700, 170, 1)}
</g>
<!-- névoa: cobre Valdória até a primeira vitória; a leste continua sempre -->
<g class="fogValdoria" filter="url(#nevoa)"><path d="M470 30H760V430H470Q440 300 470 30Z" fill="#cfc4ae"/><path d="M470 30H760V430H470Q440 300 470 30Z" fill="url(#hach)"/></g>
<g class="fogFar"><path d="M736 14H786V436H730Q716 300 736 14Z" fill="#c9bca2" opacity=".9" filter="url(#nevoa)"/></g>
${region(606, 270, won ? "Império de Valdória" : "Além das montanhas", c.imperio ? "Capítulo 2 · Conquistado" : won ? "Capítulo 2 · Revelado" : "Desconhecido", c.imperio ? "done" : won ? "next" : "unknown")}
<text x="760" y="226" text-anchor="middle" class="mlbl unknown" transform="rotate(90 760 226)">Terras desconhecidas</text>
<!-- rosa dos ventos e cartela -->
<g transform="translate(70 380)"><circle r="26" fill="#efe0b8" stroke="#5a3a1a" stroke-width="1.4"/><path d="M0 -24L5 0L0 24L-5 0Z" fill="#6a2a1a"/><path d="M-24 0L0 -5L24 0L0 5Z" fill="#3a2a1a"/><text y="-30" text-anchor="middle" class="mlbl small">N</text></g>
<g transform="translate(560 40)"><rect x="-90" y="-18" width="180" height="30" rx="4" fill="#efe0b8" stroke="#5a3a1a" stroke-width="1.4"/><text y="3" text-anchor="middle" class="mttl">Campanha Imperial</text></g>
</svg>`;
  const canMarch = true; // 2.0: o Capítulo 2 está jogável
  const legend = `<div class="mapLegend">${terr ? `<span class="trib">${pic("gold")}Tributo da ilha para a guerra: ${tribute(terr)}</span>` : ""}<span class="l done">Conquistado</span><span class="l next">Revelado</span><span class="l unknown">Desconhecido</span></div>`;
  const foot =
    `<button data-act="march" class="gold" ${won && canMarch ? "" : "disabled"} title="${won ? "Capítulo 2 · Guerra imperial" : "Vença o Capítulo 1 com o herói"}">${won ? (canMarch ? "Marchar para Valdória" : "Valdória · na 2.0") : "Valdória · bloqueada"}<small>${won ? "Capítulo 2 · Guerra imperial" : "Vença o Capítulo 1"}</small></button>` +
    `<button data-act="startHero">Capítulo 1<small>${heroes[realm]} · ${names[realm]}</small></button>` +
    (c.pendente ? '<button data-act="rewards">Recompensa<small>Escolha pendente</small></button>' : "") +
    `<button data-act="${opts.back || "mapBack"}">${opts.backLabel || "Voltar"}</button>`;
  return `<article class="worldSheet"><small>MAPA DA CAMPANHA</small>${svg}${legend}<footer>${foot}</footer></article>`;
}
