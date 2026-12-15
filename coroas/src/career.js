// Melhoria 10 — carreira permanente (local, versionada, separada do save da
// partida). Títulos e conquistas são só reconhecimento: nenhum valor de
// combate sai daqui. Cada partida entra uma única vez (id da partida
// guardado em `processadas`), então recarregar um save terminado não conta
// de novo. Perfis antigos, incompletos ou corrompidos são lidos com valores
// padrão; o texto corrompido é guardado à parte antes de ser substituído.
import { CARREIRA as C } from "./config/melhorias.js";

const KEYS = ["varkor", "roubos", "emboscadas", "defesas", "invicto", "edificios"];
const HISTORICO = 200;

export function blankCareer() {
  return {
    versao: C.versao,
    pontos: 0,
    partidas: 0,
    vitorias: 0,
    derrotas: 0,
    empates: 0,
    abates: 0,
    contadores: Object.fromEntries(KEYS.map((k) => [k, 0])),
    cosmetico: null,
    processadas: [],
    ultima: null,
  };
}
const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function normalizeCareer(raw) {
  const p = blankCareer();
  if (!raw || typeof raw !== "object") return p;
  for (const k of ["pontos", "partidas", "vitorias", "derrotas", "empates", "abates"])
    p[k] = count(raw[k]);
  for (const k of KEYS) p.contadores[k] = count(raw.contadores?.[k]);
  p.processadas = Array.isArray(raw.processadas)
    ? raw.processadas.filter((x) => typeof x === "string").slice(-HISTORICO)
    : [];
  p.ultima = raw.ultima && typeof raw.ultima === "object" ? raw.ultima : null;
  p.cosmetico =
    typeof raw.cosmetico === "string" && unlocked(p).includes(raw.cosmetico)
      ? raw.cosmetico
      : null;
  return p;
}

export function loadCareer(store) {
  let text = null;
  try {
    text = store?.getItem(C.chave) ?? null;
  } catch {
    return blankCareer();
  }
  if (!text) return blankCareer();
  try {
    return normalizeCareer(JSON.parse(text));
  } catch {
    try {
      store.setItem(C.chave + ".corrompido", text);
    } catch {}
    return blankCareer();
  }
}
export function saveCareer(store, p) {
  try {
    store.setItem(C.chave, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function careerTitle(points) {
  let i = 0;
  C.titulos.forEach(([, min], k) => {
    if (points >= min) i = k;
  });
  const next = C.titulos[i + 1];
  return {
    i,
    nome: C.titulos[i][0],
    min: C.titulos[i][1],
    proximo: next ? next[0] : null,
    falta: next ? next[1] - points : 0,
    k: next ? (points - C.titulos[i][1]) / (next[1] - C.titulos[i][1]) : 1,
  };
}
export const unlocked = (p) =>
  C.conquistas.filter((c) => p.contadores[c.conta] >= c.meta).map((c) => c.id);

// Identificador estável da partida (gravado no save quando a partida começa).
export const matchKey = (s) =>
  s.matchId || "antiga-" + s.seed + "-" + s.player + "-" + s.difficulty;

// Resumo da partida para o reino do jogador.
export function matchSummary(s, f) {
  const win = s.winner === f.id,
    draw = s.winner === -1;
  // Minutos em campo do herói (crônica); no clássico, a duração da partida.
  const field = f.chronicle?.active ?? s.time;
  const minutes = Math.min(C.minutosMax, Math.floor(field / 60));
  const falls = f.chronicle?.losses || 0;
  const c = {
    varkor: f.varkorKills || 0,
    roubos: f.stolenHearts || 0,
    emboscadas: f.ambushWins || 0,
    defesas: f.defenseKills || 0,
    invicto: win && f.heroMode && falls === 0 ? 1 : 0,
    edificios: f.razed || 0,
  };
  const P = C.pontos;
  const parts = {
    abates: (f.kills || 0) * P.abate,
    herois: (f.heroKills || 0) * P.heroi,
    apoio: (f.chronicle?.assists || 0) * P.assistencia,
    edificios: c.edificios * P.edificio,
    criaturas: (f.creatureKills || 0) * P.criatura,
    zonas: (f.zones || 0) * P.zona,
    varkor: c.varkor * P.varkor,
    coracao: (f.hearts || 0) * P.coracao,
    defesa: Math.floor(c.defesas / 5) * P.defesa,
    resultado: win ? P.vitoria : P.derrota,
    tempo: minutes * P.minutoAtivo,
  };
  return {
    id: matchKey(s),
    resultado: win ? "vitoria" : draw ? "empate" : "derrota",
    pontos: Object.values(parts).reduce((a, b) => a + b, 0),
    partes: parts,
    contadores: c,
    abates: f.kills || 0,
    minutos: minutes,
  };
}

// Aplica uma partida ao perfil (uma vez por id).
export function applyMatch(p, sum) {
  if (!sum?.id || p.processadas.includes(sum.id))
    return { perfil: p, novo: false, ganhos: [], subiu: false };
  const before = unlocked(p),
    was = careerTitle(p.pontos).i;
  p.pontos += sum.pontos;
  p.partidas++;
  p[{ vitoria: "vitorias", derrota: "derrotas", empate: "empates" }[sum.resultado]]++;
  p.abates += sum.abates;
  for (const k of KEYS) p.contadores[k] += sum.contadores[k] || 0;
  p.processadas.push(sum.id);
  p.processadas = p.processadas.slice(-HISTORICO);
  const ganhos = unlocked(p).filter((id) => !before.includes(id));
  const subiu = careerTitle(p.pontos).i > was;
  p.ultima = { id: sum.id, pontos: sum.pontos, resultado: sum.resultado, ganhos, subiu };
  return { perfil: p, novo: true, ganhos, subiu };
}

export function equip(p, id) {
  if (id == null) {
    p.cosmetico = null;
    return true;
  }
  if (!unlocked(p).includes(id)) return false;
  p.cosmetico = id;
  return true;
}
