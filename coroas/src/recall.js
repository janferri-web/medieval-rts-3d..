// Melhoria 8 — Retorno voluntário à praça.
// O herói canaliza parado por RETORNO.canal segundos (relógio da simulação:
// a pausa congela o canal e o save guarda o progresso). Dano, movimento,
// ataque, técnica, esquiva, morte, o botão de novo ou Parar interrompem.
// No fim, o herói chega a um ponto livre junto ao Salão vivo; a escolta
// não é teleportada: continua andando até ele. Nada é duplicado.
import { RETORNO } from "./config/melhorias.js";
import { dist } from "./world.js";
import { leaveBrush } from "./ambush.js";

export const hallOf = (s, f) =>
  s.sites.find((b) => b.team === f.id && b.type === "salao" && b.hp > 0);

export function recallError(s, f, h, now = s.time) {
  if (!f?.heroMode || !h || h.hp <= 0 || f.dead || s.winner != null)
    return "Indisponível";
  if (f.recall) return "Retorno em curso";
  const hall = hallOf(s, f);
  if (!hall) return "Salão perdido";
  if (dist(h, hall.gate || hall) < RETORNO.curaRaio) return "Já na praça";
  if (
    h.stun > now ||
    h.casting > now ||
    h.roll ||
    h.bracing ||
    h.contact > now
  )
    return "Ocupado";
  return null;
}

export function startRecall(s, f, h, now = s.time) {
  const error = recallError(s, f, h, now);
  if (error) return error;
  f.recall = {
    id: h.id,
    at: s.time,
    until: s.time + RETORNO.canal,
    x: h.x,
    z: h.z,
    hp: h.hp,
  };
  // Para no lugar: sem ordens pendentes que o fariam andar ou atacar.
  h.dest = h.wp = h.chase = null;
  h.mark = h.focus = h.expedition = null;
  h.mode = "idle";
  return null;
}

export function cancelRecall(s, f, note, why) {
  if (!f.recall) return false;
  delete f.recall;
  if (why && note) note(s, f.id, "Retorno interrompido • " + why);
  return true;
}

// Motivo de interrupção, ou null se o canal segue.
function broken(s, f, h, r) {
  if (!h || h.hp <= 0) return "queda";
  if (f.dead || s.winner != null) return "fim";
  if (!hallOf(s, f)) return "Salão caiu";
  if (h.hp < r.hp - 1e-6) return "dano";
  if (Math.hypot(h.x - r.x, h.z - r.z) > 0.35) return "movimento";
  if (h.roll) return "esquiva";
  if (h.casting > r.at) return "técnica";
  if (h.hit > r.at || h.contact > r.at || h.mark != null || h.focus != null)
    return "ataque";
  if (h.stun > s.time) return "atordoado";
  return null;
}

// Ponto livre mais próximo da porta do Salão, sem sobrepor ninguém.
function arrivalSpot(w, s, hall, h) {
  const c = hall.gate || hall;
  for (let r = 2; r <= 9; r += 0.5) {
    const n = Math.ceil(r * 6.3);
    for (let j = 0; j < n; j++) {
      const a = (2 * Math.PI * j) / n;
      const p = { x: c.x + r * Math.sin(a), z: c.z - r * Math.cos(a) };
      if (
        w.free(p.x, p.z) &&
        s.units.every((u) => u === h || u.hp <= 0 || Math.hypot(u.x - p.x, u.z - p.z) >= 1.7)
      )
        return p;
    }
  }
  return w.near(c);
}
// Roda a cada passo, depois dos impactos do passo: um golpe no último
// instante ainda interrompe.
export function recallStep(w, s, note) {
  for (const f of s.teams) {
    const r = f.recall;
    if (!r) continue;
    const h = s.units.find((u) => u.id === r.id && u.team === f.id);
    const why = broken(s, f, h, r);
    if (why) {
      cancelRecall(s, f, note, why === "fim" ? null : why);
      continue;
    }
    r.hp = Math.max(r.hp, h.hp);
    if (s.time < r.until) continue;
    const hall = hallOf(s, f);
    const p = arrivalSpot(w, s, hall, h);
    delete f.recall;
    leaveBrush(h);
    Object.assign(h, { x: p.x, z: p.z, prevX: p.x, prevZ: p.z });
    h.dest = h.wp = h.chase = null;
    h.mark = h.focus = h.expedition = null;
    h.recalled = s.time;
    f.recalls = (f.recalls || 0) + 1;
    // A escolta reorganiza-se a partir de onde está e volta andando.
    let walking = 0;
    for (const u of s.units)
      if (u.team === f.id && u.escort && u.hp > 0) {
        u.wp = u.chase = u.focus = null;
        u.mark = null;
        u.rejoin = true;
        if (dist(u, h) > 12) walking++;
      }
    note(
      s,
      f.id,
      "De volta à praça" + (walking ? " • escolta a caminho" : ""),
      h,
    );
  }
}
