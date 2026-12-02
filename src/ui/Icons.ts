/**
 * Ícones próprios da interface (SVG desenhado à mão, contorno escuro e tons terrosos de iluminura
 * medieval). Nenhum emoji é usado como interface definitiva.
 */
const S = (body: string, vb = '0 0 32 32') => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const O = 'stroke="#2a1c10" stroke-width="1.4"';

export const ICON = {
  wood: S(`<g ${O}><rect x="6" y="9" width="21" height="6.5" rx="3" fill="#8a5d34"/><rect x="4" y="17" width="21" height="6.5" rx="3" fill="#9c6a3c"/><ellipse cx="7" cy="20.2" rx="3" ry="3.2" fill="#d9b47a"/><ellipse cx="9" cy="12.2" rx="3" ry="3.2" fill="#d9b47a"/></g><path d="M7 19.2a1.2 1.2 0 1 0 .1 0M9 11.2a1.2 1.2 0 1 0 .1 0" stroke="#9a7444" fill="none" stroke-width=".9"/>`),
  iron: S(`<g ${O}><path d="M5 21l4-8h15l3 8z" fill="#6d7378"/><path d="M9 13l2-4h11l2 4z" fill="#9aa2a8"/></g><path d="M11 17h10" stroke="#c9d0d4" stroke-width="1.2"/>`),
  clay: S(`<g ${O}><path d="M4 16l6-3 15 2-6 3z" fill="#c07a4e"/><path d="M4 16v5l15 3v-5z" fill="#9c5a36"/><path d="M19 19l6-3v5l-6 3z" fill="#80462a"/><path d="M5 12l6-3 13 2-6 3z" fill="#c98656"/></g>`),
  coins: S(`<g ${O}><ellipse cx="13" cy="22" rx="8" ry="3" fill="#b9892a"/><path d="M5 18v4c0 1.7 3.6 3 8 3s8-1.3 8-3v-4" fill="#c99a30"/><ellipse cx="13" cy="18" rx="8" ry="3" fill="#e6c25a"/><ellipse cx="20" cy="12" rx="7" ry="2.7" fill="#e6c25a"/><path d="M13 12v-1" /></g><path d="M10 18h6M17.5 12h5" stroke="#9c7218" stroke-width="1"/>`),
  gold: S(`<g ${O}><path d="M4 23l5-9 6 2 5-7 8 14z" fill="#76706a"/></g><path d="M10 18l3 1M16 14l2 4M20 12l2 5" stroke="#f0c548" stroke-width="2"/>`),
  food: S(`<g ${O}><path d="M6 15c0-5 4.5-8 10-8s10 3 10 8l-2 9c-1 2-4 3-8 3s-7-1-8-3z" fill="#b0884c"/><path d="M8 14c3 2 13 2 16 0" fill="none"/></g><ellipse cx="12" cy="19" rx="2.6" ry="2" fill="#8a6a3a"/><ellipse cx="19" cy="20.5" rx="2.4" ry="1.8" fill="#9a7840"/><path d="M14 8c1-3 3-4 5-4" stroke="#4f7a32" stroke-width="1.6" fill="none"/>`),
  potato: S(`<g ${O}><ellipse cx="13" cy="18" rx="8" ry="6" fill="#b98c58" transform="rotate(-18 13 18)"/><ellipse cx="21" cy="14" rx="5" ry="4" fill="#c59a62"/></g><circle cx="11" cy="17" r=".9" fill="#7a5a34"/><circle cx="15" cy="20" r=".8" fill="#7a5a34"/><circle cx="21" cy="13" r=".7" fill="#7a5a34"/>`),
  quinoa: S(`<path d="M16 29V14" stroke="#5a6e30" stroke-width="1.6"/><g ${O} stroke-width="1"><ellipse cx="16" cy="10" rx="5" ry="7" fill="#b8452e"/><ellipse cx="12" cy="13" rx="3" ry="4" fill="#d06a3a"/><ellipse cx="20" cy="13" rx="3" ry="4" fill="#9c3a2a"/></g><path d="M16 22l-5-3M16 20l5-3" stroke="#6b8a3a" stroke-width="1.5"/>`),
  barley: S(`<path d="M16 29V8" stroke="#a88a3a" stroke-width="1.5"/><g fill="#e0bc5a" ${O} stroke-width=".9">${[0, 1, 2, 3, 4].map((i) => `<ellipse cx="13.5" cy="${9 + i * 3}" rx="2" ry="1.3" transform="rotate(-35 13.5 ${9 + i * 3})"/><ellipse cx="18.5" cy="${10 + i * 3}" rx="2" ry="1.3" transform="rotate(35 18.5 ${10 + i * 3})"/>`).join('')}</g><path d="M16 7l-2-5M16 7l2-5" stroke="#c9a54c" stroke-width=".8"/>`),
  fava: S(`<g ${O}><path d="M7 25c2-9 9-17 18-18-1 9-9 17-18 18z" fill="#6a8f3c"/></g><g fill="#a9c76a" stroke="#2a1c10" stroke-width=".8"><ellipse cx="12" cy="20" rx="2" ry="1.6"/><ellipse cx="16" cy="16" rx="2" ry="1.6"/><ellipse cx="20" cy="12" rx="2" ry="1.6"/></g>`),
  wool: S(`<g ${O} fill="#efe8da"><circle cx="11" cy="17" r="6"/><circle cx="19" cy="14" r="6.5"/><circle cx="21" cy="20" r="5"/><circle cx="14" cy="21" r="4.5"/></g><path d="M9 15c2-1 3 1 4 0M17 12c2-1 3 1 4 0" stroke="#bdb2a0" fill="none"/>`),
  people: S(`<g ${O}><circle cx="11" cy="10" r="4" fill="#d9b48a"/><path d="M4 26c0-6 3-9 7-9s7 3 7 9z" fill="#5b6f8a"/><circle cx="21" cy="11" r="3.5" fill="#c9a07a"/><path d="M15 26c.5-5 3-8 6-8s6 3 6 8z" fill="#8a5a3a"/></g>`),
  worker: S(`<g ${O}><circle cx="16" cy="9" r="4.5" fill="#d9b48a"/><path d="M8 27c0-7 3.5-11 8-11s8 4 8 11z" fill="#9a8a6a"/></g><path d="M23 6l4 12" stroke="#6a4a2a" stroke-width="2"/><path d="M21 6h6l-1 2h-4z" fill="#8a9096" stroke="#2a1c10" stroke-width="1"/>`),
  soldier: S(`<g ${O}><path d="M10 9a6 6 0 0 1 12 0v3H10z" fill="#9aa2a8"/><circle cx="16" cy="13" r="4" fill="#d9b48a"/><path d="M8 27c0-7 3.5-10 8-10s8 3 8 10z" fill="#2f4f9a"/><path d="M5 14l4 12h-3z" fill="#b8bec2"/></g>`),
  crown: S(`<g ${O}><path d="M5 23l-1-13 6 6 6-9 6 9 6-6-1 13z" fill="#e6c25a"/><rect x="5" y="23" width="22" height="4" rx="1" fill="#c99a30"/></g><circle cx="16" cy="17" r="1.6" fill="#b8452e"/><circle cx="10" cy="19" r="1.2" fill="#2f4f9a"/><circle cx="22" cy="19" r="1.2" fill="#2f4f9a"/>`),
  mood: (v: number) => {
    const c = v >= 65 ? '#6a9a3c' : v >= 40 ? '#d0a73a' : '#b8452e';
    const mouth = v >= 65 ? 'M10 19c2 3 10 3 12 0' : v >= 40 ? 'M10 20h12' : 'M10 22c2-3 10-3 12 0';
    return S(`<circle cx="16" cy="16" r="11" fill="${c}" ${O}/><circle cx="12" cy="13" r="1.4" fill="#2a1c10"/><circle cx="20" cy="13" r="1.4" fill="#2a1c10"/><path d="${mouth}" fill="none" stroke="#2a1c10" stroke-width="1.6"/>`);
  },
  house: S(`<g ${O}><path d="M5 15l11-9 11 9z" fill="#8a4a32"/><rect x="7" y="15" width="18" height="12" fill="#e6dcc4"/><rect x="14" y="19" width="4" height="8" fill="#6a4a2a"/></g><path d="M7 21h18M11 15v12M21 15v12" stroke="#5e4f40" stroke-width="1"/>`),
  axe: S(`<path d="M9 27L23 9" stroke="#6a4a2a" stroke-width="2.6"/><g ${O}><path d="M19 5c4 0 8 3 8 8-3-1-6-1-8 1l-3-3c2-2 3-4 3-6z" fill="#a8b0b6"/></g>`),
  pick: S(`<path d="M9 27L21 11" stroke="#6a4a2a" stroke-width="2.6"/><g ${O}><path d="M8 9c6-4 14-4 20 2-6-2-12-2-17 1z" fill="#a8b0b6"/></g>`),
  hammer: S(`<path d="M10 27l10-12" stroke="#6a4a2a" stroke-width="2.6"/><g ${O}><rect x="14" y="5" width="13" height="7" rx="1.2" fill="#8a9096" transform="rotate(40 20 8)"/></g>`),
  back: S(`<path d="M20 7l-9 9 9 9" fill="none" stroke="#efe2c2" stroke-width="3"/>`),
  close: S(`<path d="M9 9l14 14M23 9L9 23" stroke="#efe2c2" stroke-width="3"/>`),
  check: S(`<path d="M7 17l6 6 12-14" fill="none" stroke="#efe2c2" stroke-width="3.2"/>`),
  rotate: S(`<path d="M24 12a9 9 0 1 0 1 8" fill="none" stroke="#efe2c2" stroke-width="2.6"/><path d="M26 6v7h-7" fill="none" stroke="#efe2c2" stroke-width="2.6"/>`),
  menu: S(`<path d="M7 9h18M7 16h18M7 23h18" stroke="#efe2c2" stroke-width="3"/>`),
  clock: S(`<circle cx="16" cy="16" r="11" fill="#efe6cf" ${O}/><path d="M16 9v7l5 3" fill="none" stroke="#2a1c10" stroke-width="2"/>`),
  up: S(`<path d="M16 7l8 10h-5v8h-6v-8H8z" fill="#6a9a3c" stroke="#2a1c10" stroke-width="1.2"/>`),
  down: S(`<path d="M16 25l8-10h-5V7h-6v8H8z" fill="#b8452e" stroke="#2a1c10" stroke-width="1.2"/>`),
  flat: S(`<path d="M7 16h18" stroke="#7a6a52" stroke-width="3"/>`),
  ship: S(`<g ${O}><path d="M4 21h24l-4 6H8z" fill="#7a5232"/><path d="M15 4v17" fill="none"/><path d="M16 5c5 3 7 7 7 13H16z" fill="#efe6cf"/><path d="M15 7c-4 3-6 7-6 11h6z" fill="#e3d8bc"/></g><path d="M18 9l2 5" stroke="#b8452e" stroke-width="1.6"/>`),
  anchor: S(`<g fill="none" stroke="#2a1c10" stroke-width="2.4"><circle cx="16" cy="7" r="2.6"/><path d="M16 10v17M9 14h14M6 20c2 5 6 7 10 7s8-2 10-7"/></g>`),
  scroll: S(`<g ${O}><path d="M8 6h16v20H8z" fill="#efe6cf"/><path d="M8 6c-2 0-3 1-3 2s1 2 3 2M24 26c2 0 3-1 3-2s-1-2-3-2" fill="#d8cba8"/></g><path d="M11 12h10M11 16h10M11 20h7" stroke="#8a7a5a" stroke-width="1.2"/>`),
  anvil: S(`<g ${O}><path d="M5 11h17c0 3 3 4 6 4H22l-2 4h3v5H9v-5h3l-2-4c-3 0-5-2-5-4z" fill="#5e6266"/></g><path d="M12 6l3 3M18 5l-1 4M22 7l-2 2" stroke="#f0a038" stroke-width="1.4"/>`),
  sword: S(`<path d="M8 24L24 8" stroke="#c9d0d4" stroke-width="3"/><path d="M8 24L24 8" stroke="#2a1c10" stroke-width=".8"/><path d="M7 17l8 8" stroke="#6a4a2a" stroke-width="2.6"/><path d="M5 27l4-4" stroke="#6a4a2a" stroke-width="3"/>`),
  shield: S(`<g ${O}><path d="M16 4l10 4c0 10-4 16-10 20C10 24 6 18 6 8z" fill="#2f4f9a"/></g><path d="M16 8v16M10 13h12" stroke="#e6c25a" stroke-width="2"/>`),
  arrow: S(`<path d="M6 26L24 8" stroke="#6a4a2a" stroke-width="2"/><path d="M24 8l-6 1 5 5z" fill="#8a9096" stroke="#2a1c10"/><path d="M6 26l1-5M6 26l5-1" stroke="#b8452e" stroke-width="1.8"/>`),
  tools: S(`<path d="M8 25l11-11" stroke="#6a4a2a" stroke-width="2.6"/><g ${O}><path d="M17 6l6 0 3 3-6 6-3-3z" fill="#8a9096"/></g><path d="M23 25L13 15" stroke="#6a4a2a" stroke-width="2.4"/><g ${O}><path d="M9 7c3 0 5 2 5 5l-2 2-5-5z" fill="#a8b0b6"/></g>`),
  cannon: S(`<g ${O}><rect x="6" y="12" width="20" height="6" rx="3" fill="#4a4e52" transform="rotate(-12 16 15)"/><circle cx="11" cy="22" r="4" fill="#7a5232"/></g>`),
  horse: S(`<g ${O}><path d="M6 26l2-9c1-4 4-6 8-6h3l3-5 2 1-1 4 4 3-2 2-3-1-2 3v8h-2l-1-6h-6l-2 6z" fill="#7a5232"/></g><path d="M20 6c2 1 3 3 3 5" stroke="#3a2a1a" stroke-width="1.6" fill="none"/>`),
  plow: S(`<path d="M5 24c6 0 10-2 14-8" stroke="#6a4a2a" stroke-width="2.4" fill="none"/><g ${O}><path d="M19 16l7-4-2 8z" fill="#8a9096"/></g><path d="M4 27h24" stroke="#7a5232" stroke-width="2"/>`),
  books: S(`<g ${O}><rect x="6" y="8" width="5" height="18" fill="#8a2a2a"/><rect x="11" y="10" width="5" height="16" fill="#2f4f9a"/><rect x="16" y="7" width="5" height="19" fill="#4f6a32"/><rect x="21" y="11" width="5" height="15" fill="#b8892a" transform="rotate(10 23 18)"/></g>`),
  market: S(`<g ${O}><path d="M4 12l3-6h18l3 6z" fill="#b8452e"/><rect x="6" y="12" width="20" height="13" fill="#c9a86a"/></g><path d="M4 12h24M10 6v6M16 6v6M22 6v6" stroke="#efe6cf" stroke-width="1.6"/>`),
  save: S(`<g ${O}><path d="M6 5h17l4 4v18H6z" fill="#5b6f8a"/><rect x="10" y="5" width="11" height="7" fill="#efe6cf"/><rect x="9" y="17" width="14" height="10" fill="#d8cba8"/></g>`),
  load: S(`<g ${O}><path d="M4 11h9l2 3h13v12H4z" fill="#c9a86a"/></g><path d="M16 23v-7M12 19l4-4 4 4" fill="none" stroke="#2a1c10" stroke-width="2"/>`),
  gear: S(`<g ${O}><path d="M16 5l2 3 3-1 1 3 3 1-1 3 3 2-3 2 1 3-3 1-1 3-3-1-2 3-2-3-3 1-1-3-3-1 1-3-3-2 3-2-1-3 3-1 1-3 3 1z" fill="#8a9096"/><circle cx="16" cy="16" r="4" fill="#efe6cf"/></g>`),
  tax: S(`<g ${O}><path d="M9 12c0-4 3-6 7-6s7 2 7 6c4 2 5 6 5 9 0 4-5 6-12 6S4 25 4 21c0-3 1-7 5-9z" fill="#b0884c"/></g><path d="M16 14v9M13 16h5a2 2 0 0 1 0 4h-5" fill="none" stroke="#e6c25a" stroke-width="1.8"/>`),
  lasso: S(`<circle cx="16" cy="17" r="11" fill="#6ee06a33" stroke="#e2c27a" stroke-width="2" stroke-dasharray="4 2.6"/><g ${O} stroke-width="1"><circle cx="12" cy="15" r="2.2" fill="#d9b48a"/><path d="M8.5 22c0-3 1.6-4.6 3.5-4.6s3.5 1.6 3.5 4.6z" fill="#2f4f9a"/><circle cx="20" cy="16" r="2.2" fill="#d9b48a"/><path d="M16.5 23c0-3 1.6-4.6 3.5-4.6s3.5 1.6 3.5 4.6z" fill="#2f4f9a"/></g>`),
    formation: S(`<g fill="#2f4f9a" stroke="#2a1c10" stroke-width="1">${[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => `<rect x="${6 + c * 6}" y="${7 + r * 7}" width="4" height="4" rx="1"/>`).join('')).join('')}</g>`),
  attack: S(`<path d="M6 26L22 10M10 26l16-16" stroke="#2a1c10" stroke-width="2"/><path d="M22 10l4-4M26 10l-4-4" stroke="#b8452e" stroke-width="2.4"/>`),
  defend: S(`<g ${O}><path d="M16 4l10 4c0 10-4 16-10 20C10 24 6 18 6 8z" fill="#6a7a8a"/></g>`),
  retreat: S(`<path d="M26 16H8M14 9l-7 7 7 7" fill="none" stroke="#efe2c2" stroke-width="3"/>`),
  dismiss: S(`<g ${O}><circle cx="16" cy="10" r="4.5" fill="#d9b48a"/><path d="M8 27c0-7 3.5-11 8-11s8 4 8 11z" fill="#9a8a6a"/></g><path d="M22 20l6 6M28 20l-6 6" stroke="#b8452e" stroke-width="2.2"/>`),
  milk: S(`<g ${O}><path d="M11 5h10v4l3 5v12c0 1.5-1.5 2-3 2H11c-1.5 0-3-.5-3-2V14l3-5z" fill="#efeadc"/><path d="M8 17h16v9c0 1.5-1.5 2-3 2H11c-1.5 0-3-.5-3-2z" fill="#fbf8ef"/></g><path d="M11 9h10" stroke="#2a1c10" stroke-width="1.2"/><ellipse cx="16" cy="6" rx="4.5" ry="1.2" fill="#c9a86a" stroke="#2a1c10" stroke-width="1"/>`),
  manure: S(`<g ${O}><path d="M4 25c0-4 4-6 8-6 1-4 4-6 7-5 3 0 6 3 5 6 3 0 5 2 4 5z" fill="#5a4030"/></g><path d="M10 22c2-1 4-1 6 0M17 17c2-1 3 0 4 1" stroke="#7a5a42" stroke-width="1.2" fill="none"/><path d="M12 12c0-2 2-2 2-4M18 11c0-2 2-2 2-4" stroke="#8a9a6a" stroke-width="1.2" fill="none"/>`),
  expand: S(`<rect x="10" y="10" width="12" height="12" rx="1.5" fill="#6a8a3c" stroke="#2a1c10" stroke-width="1.4"/><path d="M4 9V4h5M28 9V4h-5M4 23v5h5M28 23v5h-5" fill="none" stroke="#efe2c2" stroke-width="2.4"/><path d="M5 5l4 4M27 5l-4 4M5 27l4-4M27 27l-4-4" stroke="#efe2c2" stroke-width="1.8"/>`),
  pasture: S(`<path d="M3 27c6-3 20-3 26 0" fill="#6a8a3c" stroke="#2a1c10" stroke-width="1.4"/>${[5, 9, 13, 17, 21, 25].map((x, i) => `<path d="M${x} 26c0-5 ${i % 2 ? 2 : -2}-9 ${i % 2 ? 3 : -1}-12M${x + 1} 26c1-4 3-6 5-7" stroke="${i % 2 ? '#9ab85a' : '#7ea04a'}" stroke-width="1.6" fill="none"/>`).join('')}<circle cx="23" cy="8" r="2" fill="#e8d36a" stroke="#2a1c10"/>`),
  health: S(`<g ${O}><path d="M16 27C8 21 4 17 4 12a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 5-4 9-12 15z" fill="#b8452e"/></g><path d="M16 12v8M12 16h8" stroke="#fbf3e0" stroke-width="2.4"/>`),
  plus: S(`<path d="M16 7v18M7 16h18" stroke="#efe2c2" stroke-width="3.4"/>`),
  minus: S(`<path d="M7 16h18" stroke="#efe2c2" stroke-width="3.4"/>`),
  lamb: S(`<g ${O} fill="#f4eee2"><circle cx="12" cy="17" r="4.5"/><circle cx="17" cy="15" r="4.5"/><circle cx="16" cy="20" r="4"/></g><ellipse cx="23" cy="13" rx="3" ry="2.4" fill="#d9c9b0" stroke="#2a1c10" stroke-width="1.2"/><path d="M11 22v5M18 23v4" stroke="#2a1c10" stroke-width="1.5"/>`),
  fertile: S(`<path d="M4 25c8-3 16-3 24 0" fill="#5a4030" stroke="#2a1c10" stroke-width="1.4"/><path d="M16 24V12" stroke="#4f7a32" stroke-width="2"/><g ${O}><path d="M16 15c-5 0-8-3-8-7 5 0 8 3 8 7zM16 13c0-5 3-8 8-8 0 5-3 8-8 8z" fill="#6a9a3c"/></g>`),
  star: S(`<path d="M16 4l3.5 7.5 8 1-6 5.5 1.6 8L16 22l-7.1 4 1.6-8-6-5.5 8-1z" fill="#e6c25a" stroke="#2a1c10" stroke-width="1.3"/>`),
  bucket: S(`<g ${O}><path d="M7 10h18l-2 16H9z" fill="#9a6a3c"/><ellipse cx="16" cy="10" rx="9" ry="2.5" fill="#efeadc"/></g><path d="M8 15h16M9 21h14" stroke="#5e6266" stroke-width="1.4"/><path d="M7 10c0-6 18-6 18 0" fill="none" stroke="#2a1c10" stroke-width="1.2"/>`),
  shears: S(`<path d="M8 26l12-16M14 26L22 8" stroke="#a8b0b6" stroke-width="2.4"/><path d="M8 26l12-16M14 26L22 8" stroke="#2a1c10" stroke-width=".7"/><path d="M6 24c-2 2 0 5 3 4l5-2-6-4z" fill="#6a4a2a" stroke="#2a1c10"/>`),
  herd: S(`<g ${O} fill="#efe8da"><ellipse cx="14" cy="17" rx="8" ry="5.5"/><ellipse cx="23" cy="14" rx="3.4" ry="2.6" fill="#3a3430"/></g><path d="M9 21v5M18 21v5" stroke="#2a1c10" stroke-width="1.6"/>`),
};

export type IconName = Exclude<keyof typeof ICON, 'mood'>;
export const icon = (n: IconName) => ICON[n] as string;
