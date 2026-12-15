// 6. Recompensa pela cabeça do herói. Só abates de heróis contam para a
// sequência (trabalhadores, soldados, Duplo e criaturas não). A cabeça vale a
// faixa mais alta atingida; é paga uma vez, na queda, ao ouro pessoal de quem
// participou: 60% ao último golpe e 40% pela parte do dano recente
// (escolta incluída). A sequência zera na morte.
import { RECOMPENSA as R } from "./config/melhorias.js";
import { heroRules, purse } from "./legacy.js";
import { dist } from "./world.js";

export const price = (n) => (R.faixas.find(([k]) => n >= k) || [0, 0])[1];
export const bounty = (f) => price(f?.streak || 0);

// Registro do dano recebido por um herói (para participação e assistência).
export function logHit(s, target, a, amount) {
  if (target.kind !== "hero" || !(target.team >= 0) || !(amount > 0)) return;
  const log = (target.hits ??= []).filter((h) => s.time - h.at <= R.janela);
  log.push({ team: a.team, from: a.from, d: amount, at: s.time });
  target.hits = log;
}
// Chamado uma vez quando um herói cai. Devolve o pagamento por reino.
export function heroDown(s, victim, a, note) {
  if (victim.bountyPaid) return {};
  victim.bountyPaid = true;
  const vf = s.teams[victim.team];
  const value = bounty(vf);
  const log = (victim.hits || []).filter(
    (h) => s.time - h.at <= R.janela && h.team !== victim.team && h.team >= 0,
  );
  const share = {};
  for (const h of log) share[h.team] = (share[h.team] || 0) + h.d;
  const total = Object.values(share).reduce((x, y) => x + y, 0);
  // Último golpe: o reino do atacante, se for um reino rival; senão (fogo de
  // Varkor, torre, veneno sem dono) fica com quem mais causou dano.
  let last =
    a && a.team >= 0 && a.team !== victim.team && s.teams[a.team]
      ? a.team
      : null;
  if (last == null && total > 0)
    last = +Object.entries(share).sort((x, y) => y[1] - x[1])[0][0];
  const pay = {};
  if (value > 0 && last != null) {
    let left = value;
    if (total > 0)
      for (const [team, d] of Object.entries(share)) {
        const n = Math.floor((value * (1 - R.ultimoGolpe) * d) / total);
        pay[team] = (pay[team] || 0) + n;
        left -= n;
      }
    pay[last] = (pay[last] || 0) + left;
    for (const [team, n] of Object.entries(pay)) {
      const f = s.teams[team];
      if (!n || !heroRules(f) || f.dead) {
        delete pay[team];
        continue;
      }
      const h = s.units.find((u) => u.team === f.id && u.kind === "hero" && u.hp > 0);
      purse(f, n, s, h);
      f.bounties = (f.bounties || 0) + n;
      note?.(s, f.id, "Recompensa · +" + n, h || victim);
    }
    note?.(s, victim.team, "Sua cabeça foi cobrada", victim);
  }
  // A sequência do matador: só heróis, e o mesmo herói não conta de novo
  // dentro de `repeticao` s (sem fazenda de mortes repetidas).
  if (last != null) {
    const kf = s.teams[last];
    const killer = s.units.find((u) => u.team === last && u.kind === "hero" && u.hp > 0);
    const took =
      killer &&
      (a?.from === killer.id ||
        log.some((h) => h.from === killer.id) ||
        dist(killer, victim) <= R.raioParticipacao);
    const recent = (kf.headLog ??= {})[victim.team];
    if (took && heroRules(kf) && !(recent != null && s.time - recent < R.repeticao)) {
      const before = bounty(kf);
      kf.streak = (kf.streak || 0) + 1;
      kf.bestStreak = Math.max(kf.bestStreak || 0, kf.streak);
      kf.headLog[victim.team] = s.time;
      const now = bounty(kf);
      if (now > before)
        for (const t of s.teams)
          if (t.id !== kf.id && !t.dead) note?.(s, t.id, "Cabeça a prêmio · " + now, killer);
    }
  }
  vf.streak = 0;
  delete victim.hits;
  return pay;
}
