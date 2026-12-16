// 1.17 • Recuperação espontânea das tropas, para os dois lados.
// Detecta qualquer perda de vida (golpes, flechas, poderes, veneno, feras,
// torres, Varkor...) comparando a vida atual com a do passo anterior: assim
// nenhuma fonte nova de dano escapa da regra "dano interrompe a recuperação".
import { RECUPERACAO, ACAMPAMENTO } from "./config/melhorias.js";

const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= r * r;

// Locais que aceleram a recuperação (o Salão e os acampamentos prontos).
export function restSpots(s, f) {
  const out = [];
  const hall = s.sites?.find((b) => b.team === f.id && b.type === "salao" && b.hp > 0);
  if (hall) out.push({ x: (hall.gate || hall).x, z: (hall.gate || hall).z, r: RECUPERACAO.salao.raio, k: RECUPERACAO.salao.fator });
  for (const c of s.sites || [])
    if (c.type === "acampamento" && c.team === f.id && c.ready && c.hp > 0)
      out.push({ x: c.x, z: c.z, r: ACAMPAMENTO.raio, k: ACAMPAMENTO.curaTropas });
  return out;
}

export function recoverTroops(s, maxLife, step) {
  const spots = new Map();
  for (const u of s.units) {
    const rule = RECUPERACAO[u.kind];
    if (!rule || u.pirate || u.team == null || u.team < 0) continue;
    if (!(u.hp > 0)) {
      u.mending = false;
      continue;
    }
    const cap = maxLife(u);
    // Perda de vida desde o último passo (qualquer fonte) reinicia a espera.
    if (u.calmHp == null) {
      u.calmHp = u.hp;
      // Primeira vez vista (ou salvamento antigo): a espera começa agora.
      u.calmSince = s.time;
    } else if (u.hp < u.calmHp - 1e-6) u.calmSince = s.time;
    if (u.hurt > (u.calmSince ?? -1e9)) u.calmSince = u.hurt;
    u.mending = false;
    // Abrigados na torre já se curam pela torre (towers.js).
    if (u.hp < cap && u.tower == null && s.time - u.calmSince >= rule.espera) {
      const f = s.teams[u.team];
      if (f && !f.dead) {
        if (!spots.has(f.id)) spots.set(f.id, restSpots(s, f));
        let k = 1;
        for (const p of spots.get(f.id)) if (near(u, p, p.r)) k = Math.max(k, p.k);
        u.hp = Math.min(cap, u.hp + cap * rule.taxa * k * step);
        u.mending = u.hp < cap;
      }
    }
    u.calmHp = u.hp;
  }
}
