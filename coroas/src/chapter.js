// 2.0 • Capítulos da campanha. Cada capítulo tem o próprio mapa e é carregado
// sozinho (a página recarrega ao marchar): os dois mapas nunca ficam juntos na
// memória.
//
// Capítulo 1: a Ilha das Três Coroas (06_Mapa_e_dados).
// Capítulo 2: o Império de Valdória (08_Valdoria). O mapa traz papéis — aliado,
// império, ausente — que viram os reinos J/A/F conforme o reino do jogador:
//   • o jogador continua com o próprio reino (cores, herói, construções);
//   • o império ocupa outro índice, com nome, cores e brasão imperiais;
//   • o terceiro índice fica ausente (sem construções nem tropas).
export const CAPITULO_CHAVE = "tres-coroas-capitulo";
export const FOLDERS = { 1: "06_Mapa_e_dados/", 2: "08_Valdoria/" };

// Índice do império e do reino ausente para cada jogador. Valdória fica no
// índice de Falcão (carmim) sempre que possível.
export function roles(player) {
  const empire = player === 2 ? 1 : 2;
  const absent = [0, 1, 2].find((i) => i !== player && i !== empire);
  return { player, empire, absent };
}

// Capítulo pedido nesta página: ?capitulo=2 ou a marcha gravada.
export function requestedChapter() {
  try {
    const q = new URLSearchParams(globalThis.location?.search || "").get("capitulo");
    if (q === "1" || q === "2") return +q;
    const raw = globalThis.localStorage?.getItem(CAPITULO_CHAVE);
    if (!raw) return 1;
    const v = JSON.parse(raw);
    return v?.capitulo === 2 ? 2 : 1;
  } catch {
    return 1;
  }
}
export function requestedKingdom() {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(CAPITULO_CHAVE) || "null");
    return [0, 1, 2].includes(v?.reino) ? v.reino : null;
  } catch {
    return null;
  }
}
// Grava a marcha (ou a volta à ilha). A página recarrega em seguida.
export function setChapterRequest(capitulo, reino) {
  try {
    if (capitulo === 2) globalThis.localStorage?.setItem(CAPITULO_CHAVE, JSON.stringify({ capitulo: 2, reino }));
    else globalThis.localStorage?.removeItem(CAPITULO_CHAVE);
  } catch {}
}

// Converte o mapa de Valdória (papéis) no formato da ilha (J/A/F) para o
// jogador indicado. Não altera o objeto lido do arquivo.
export function valdoriaMap(raw, player = 0) {
  if (raw?.capitulo !== 2) return raw;
  const r = roles(player),
    keys = ["J", "A", "F"],
    role = (id) => (id === r.player ? "a" : id === r.empire ? "e" : "x"),
    paper = { a: "aliado", e: "imperio", x: "ausente" };
  const map = { ...raw, reinos: {}, lotes: {}, pontos_xz: { ...raw.pontos_xz }, roles: r };
  keys.forEach((k, id) => {
    const p = role(id),
      info = raw.papeis[paper[p]];
    map.reinos[k] = {
      faccao: paper[p],
      nome: paper[p],
      rotacao_graus: 0,
      papel: paper[p],
      recursos: info.recursos !== false,
      ausente: !!info.ausente,
    };
    map.lotes[k] = info.lotes;
    map.pontos_xz[k] = raw.pontos_xz[p];
    for (const t of ["i", "g", "f", "w"]) map.pontos_xz[t + k] = raw.pontos_xz[t + p];
  });
  // Capim de acesso (15 + reino × 3): o arquivo traz aliado, império, ausente.
  if (raw.capim?.length === 24) {
    const group = { a: 15, e: 18, x: 21 };
    map.capim = raw.capim.slice(0, 15);
    for (const id of [0, 1, 2]) map.capim.push(...raw.capim.slice(group[role(id)], group[role(id)] + 3));
  }
  return map;
}

// Identidade imperial (nome, cores e herói do império no índice emprestado).
export const IMPERIO = {
  nome: "Valdória",
  cor: "#e0503c",
  pano: "#6e1020",
  orla: "#e8b84a",
  heroi: "Corvin",
};
