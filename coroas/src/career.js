// Melhoria 10 — carreira permanente (local, versionada, separada do save da
// partida). Títulos e conquistas são só reconhecimento: nenhum valor de
// combate sai daqui. Cada partida entra uma única vez (id da partida
// guardado em `processadas`), então recarregar um save terminado não conta
// de novo. Perfis antigos, incompletos ou corrompidos são lidos com valores
// padrão; o texto corrompido é guardado à parte antes de ser substituído.
import { CARREIRA as C, CAMPANHA, EQUIPAMENTOS } from "./config/melhorias.js";

const KEYS = ["varkor", "roubos", "emboscadas", "defesas", "invicto", "edificios", "imperio"];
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
    campanha: blankCampaign(),
  };
}
// 1.20 • Campanha: regiões abertas, reinos com que venceu o Capítulo 1, o
// presente do rei (um só) e se a escolha ainda está pendente.
export function blankCampaign() {
  return { regioes: ["coroas"], vencidos: [], recompensa: null, pendente: false, revelada: false, historico: [], territorio: null, lua: false, imperio: false };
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
  p.campanha = normalizeCampaign(raw.campanha, p);
  p.cosmetico =
    typeof raw.cosmetico === "string" && unlocked(p).includes(raw.cosmetico)
      ? raw.cosmetico
      : null;
  return p;
}

const REGIOES = CAMPANHA.regioes.map((r) => r.id);
function normalizeCampaign(raw, p) {
  const c = blankCampaign();
  if (!raw || typeof raw !== "object") {
    // Perfis de antes da 1.20: quem já venceu não precisa vencer de novo.
    if (p.vitorias > 0) {
      c.regioes.push("valdoria");
      c.pendente = true;
    }
    return c;
  }
  if (Array.isArray(raw.regioes))
    for (const r of raw.regioes) if (REGIOES.includes(r) && !c.regioes.includes(r)) c.regioes.push(r);
  if (Array.isArray(raw.vencidos))
    c.vencidos = [...new Set(raw.vencidos.filter((i) => [0, 1, 2].includes(i)))];
  c.recompensa = CAMPANHA.recompensas.includes(raw.recompensa) ? raw.recompensa : null;
  c.pendente = !c.recompensa && c.regioes.includes("valdoria") && raw.pendente !== false;
  c.revelada = !!raw.revelada;
  // 2.0 • Valdória vencida: a técnica Corte da Lua Cheia fica liberada.
  c.imperio = !!raw.imperio;
  c.lua = !!raw.lua || c.imperio;
  c.territorio = territory(raw.territorio);
  c.historico = Array.isArray(raw.historico)
    ? raw.historico.filter((h) => h && typeof h === "object").slice(-CAMPANHA.historico)
    : [];
  return c;
}
// Ilha ocupada (1.20): bases, minas, trabalhadores e tributo por minuto para o Capítulo 2.
function territory(t) {
  if (!t || typeof t !== "object") return null;
  const n = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return {
    bases: n(t.bases),
    minas: n(t.minas),
    campos: n(t.campos),
    trabalhadores: n(t.trabalhadores),
    tributo: [0, 1, 2, 3].map((i) => n(t.tributo?.[i])),
  };
}
export const regionOpen = (p, id) => p.campanha.regioes.includes(id);
// Escolha do presente do rei: só uma vez e só depois da primeira conquista.
export function chooseReward(p, id) {
  const c = p.campanha;
  if (!c.pendente || c.recompensa || !CAMPANHA.recompensas.includes(id) || !EQUIPAMENTOS[id]?.real)
    return false;
  c.recompensa = id;
  c.pendente = false;
  return true;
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
    imperio: win && f.heroMode && s.chapter === 2 ? 1 : 0,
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
    imperio: win && f.heroMode && s.chapter === 2 ? CAMPANHA.vitoriaImperial : 0,
    tempo: minutes * P.minutoAtivo,
  };
  return {
    id: matchKey(s),
    capitulo: s.chapter || 1,
    heroi: !!f.heroMode,
    territorio: win ? s.occupation || null : null,
    reino: f.id,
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
  const campanha = applyCampaign(p, sum);
  p.ultima = { id: sum.id, pontos: sum.pontos, resultado: sum.resultado, ganhos, subiu };
  return { perfil: p, novo: true, ganhos, subiu, campanha };
}

// Vencer o Capítulo 1 com o herói abre Valdória (uma vez) e a escolha do
// presente. Cada reino vencido fica marcado no mapa. Derrota não tira nada.
function applyCampaign(p, sum) {
  const c = p.campanha,
    out = { primeira: false, novoReino: false };
  c.historico.push({ id: sum.id, capitulo: sum.capitulo || 1, reino: sum.reino ?? null, resultado: sum.resultado, pontos: sum.pontos });
  c.historico = c.historico.slice(-CAMPANHA.historico);
  if (sum.resultado === "vitoria" && sum.heroi && sum.capitulo === 2) {
    // 2.0 • Queda de Valdória: libera a técnica uma vez; derrota não tira nada.
    out.imperio = true;
    if (!c.lua) out.lua = true;
    c.lua = true;
    c.imperio = true;
    return out;
  }
  if (sum.resultado !== "vitoria" || !sum.heroi || (sum.capitulo || 1) !== 1) return out;
  if (Number.isInteger(sum.reino) && !c.vencidos.includes(sum.reino)) {
    c.vencidos.push(sum.reino);
    out.novoReino = true;
  }
  // A ocupação mais recente vale (é a ilha que segue para a guerra).
  if (sum.territorio) c.territorio = territory(sum.territorio);
  if (!c.regioes.includes("valdoria")) {
    c.regioes.push("valdoria");
    if (!c.recompensa) c.pendente = true;
    out.primeira = true;
  }
  return out;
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
