// Robô que joga Lâmina: usado nos testes (partidas completas) e na demonstração do navegador.
// Apara golpes comuns no instante certo, esquiva os vermelhos, executa quem tem a postura
// quebrada, cura quando está mal e usa chute/forte contra quem tem armadura.
import { emptyInput } from "./sim.js";

export function bot(w, lista = null) {
  const p = w.player;
  const inp = emptyInput();
  const foes = (Array.isArray(lista) ? lista : w.actors).filter((a) => a.team === "enemy" && a.alive && a.state !== "enter");
  if (!foes.length || !p.alive) return inp;
  const near = foes.reduce((b, e) => (Math.hypot(e.x - p.x, e.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? e : b));
  const dN = Math.hypot(near.x - p.x, near.z - p.z);
  // ameaça iminente
  for (const e of foes) {
    if (e.state !== "attack" || e.hitDone.has(-1)) continue;
    const tti = (e.move.hit - e.moveT) / (w.slow.t > 0 ? w.slow.scale : 1);
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    if (d > e.move.range + 1.6) continue;
    if (e.move.red) {
      if (tti < 0.2 && p.state !== "dodge") {
        const ax = p.x - e.x, az = p.z - e.z, l = Math.hypot(ax, az) || 1;
        return { ...inp, dodge: true, mx: -az / l, mz: ax / l };
      }
    } else if (tti < 0.13) {
      bot.blocking = bot.blocking ?? false;
      const first = !bot.blocking;
      bot.blocking = true;
      return { ...inp, block: true, blockPressed: first };
    }
  }
  // onda de areia rente ao chão vindo na direção dele: rola de lado (erra uma em cada três, como gente)
  for (const s of w.sand?.waves ?? []) {
    if (s.kind !== "surge" || s.id % 3 === 0 || p.state === "dodge") continue;
    const dx = p.x - s.x, dz = p.z - s.z, l = Math.hypot(dx, dz) || 1;
    if (l < 2.2 && (dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / l > 0.5) return { ...inp, dodge: true, mx: -Math.cos(s.yaw), mz: Math.sin(s.yaw) };
  }
  // general: o saque que atravessa → esquiva de lado na hora da passagem (erra um em cada quatro);
  // o salto com corte → defende no pouso
  for (const e of foes) {
    const k = e.iai;
    if (k && p.state !== "dodge") {
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      const soon = (k.phase === "wind" && k.windT - e.st < 0.12 && k.i === 0) || (k.phase === "turn" && k.turnT - e.st < 0.1) || (k.phase === "dash" && !k.checked && d < 4);
      if (soon && (e.id + k.i + Math.floor(w.t)) % 4 !== 0) {
        const ax = p.x - e.x, az = p.z - e.z, l = Math.hypot(ax, az) || 1;
        return { ...inp, dodge: true, mx: -az / l, mz: ax / l };
      }
    }
    if (e.leap && !e.leap.back && e.leap.phase === "air" && e.leap.air - e.st < 0.14 && Math.hypot(e.x - p.x, e.z - p.z) < 4) {
      const first = !bot.blocking;
      bot.blocking = true;
      return { ...inp, block: true, blockPressed: first };
    }
  }
  // arco de ar vindo: defende (não é vermelho)
  for (const s of w.gnWaves ?? []) {
    const dx = p.x - s.x, dz = p.z - s.z, l = Math.hypot(dx, dz) || 1;
    if (l < 3.2 && (dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / l > 0.4) {
      const first = !bot.blocking;
      bot.blocking = true;
      return { ...inp, block: true, blockPressed: first };
    }
  }
  bot.blocking = false;
  const broken = foes.find((e) => e.state === "broken");
  if (broken && Math.hypot(broken.x - p.x, broken.z - p.z) < 2.6) return { ...inp, light: true };
  if (p.hp < p.maxHp * 0.45 && p.focus >= 1 && dN > 3) return { ...inp, heal: true };
  const tgt = broken ?? near;
  const d = Math.hypot(tgt.x - p.x, tgt.z - p.z);
  if (d > 2.4) {
    const l = d || 1;
    return { ...inp, mx: (tgt.x - p.x) / l, mz: (tgt.z - p.z) / l, sprint: d > 7 };
  }
  bot.n = (bot.n ?? 0) + 1;
  if (bot.n % 7) return inp;
  if (tgt.F.armor >= 1) return { ...inp, [bot.n % 21 === 0 ? "kick" : "heavy"]: true };
  return { ...inp, [bot.n % 35 === 0 ? "kick" : "light"]: true };
}

