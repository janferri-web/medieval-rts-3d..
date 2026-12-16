// 2.0 • Corte da Lua Cheia (simulação). Inspirada no espadachim da névoa:
// o corpo se desfaz em água, atravessa a formação e o cutelo gigante fecha
// numa meia-lua. Valores em config/melhorias.js (LUA).
import { LUA } from "./config/melhorias.js";
import { dist } from "./world.js";
import { bonus } from "./heroes.js";
import { combatUnits } from "./pirates.js";
import { level, life, heroRules } from "./legacy.js";

const INDEX = 4; // grau guardado em f.runes[4], ao lado das outras técnicas
export const luaOpen = (f) => !!f?.lua && heroRules(f);
export const luaGrade = (f) => Math.min(4, Math.max(0, f?.runes?.[INDEX] || 0));
export const luaCooldown = (f) => LUA.recarga[luaGrade(f)];
export function luaStats(f) {
  const g = luaGrade(f);
  return {
    grau: g + 1,
    alcance: LUA.alcance[g],
    raio: LUA.raio[g],
    dano: LUA.dano[g],
    travessia: LUA.travessia[g],
    cura: LUA.cura[g],
    recarga: LUA.recarga[g],
  };
}
// Próximo grau: exige o nível da tabela (o grau 1 vem com a liberação).
export const luaNextLevel = (f) => LUA.niveis[luaGrade(f) + 1] ?? Infinity;
export const luaCanLearn = (f) => luaOpen(f) && luaGrade(f) < 4 && level(f) >= luaNextLevel(f);

const foes = (s, h) =>
  [...combatUnits(s), ...(s.events || []).map((e) => e.guard)].filter(
    (t) => t && t.hp > 0 && t.team !== h.team && t.kind !== "w",
  );

// Para onde vai o avanço: direção do analógico; senão o alvo marcado ou o
// inimigo visível mais próximo ao alcance; senão em frente.
export function luaAim(s, h, stick = null, visible = () => true) {
  const f = s.teams[h.team],
    st = luaStats(f),
    reach = st.alcance + st.raio * 0.6;
  if (stick && Math.hypot(stick.x, stick.z) > 0.2) {
    const n = Math.hypot(stick.x, stick.z);
    return { x: h.x + (stick.x / n) * st.alcance, z: h.z + (stick.z / n) * st.alcance };
  }
  const list = foes(s, h).filter((t) => visible(t) && dist(h, t) <= reach);
  const marked = list.find((t) => t.id === h.mark);
  const t = marked || list.sort((a, b) => dist(h, a) - dist(h, b))[0];
  if (t) return { x: t.x, z: t.z, target: t.id };
  const a = h.angle || 0;
  return { x: h.x + Math.sin(a) * st.alcance, z: h.z + Math.cos(a) * st.alcance };
}

export function castLua(w, s, h, p, note) {
  const f = s.teams[h?.team];
  if (!h || h.hp <= 0 || !luaOpen(f) || !p) return false;
  if (h.luaCool > s.time || h.casting > s.time || h.stun > s.time) return false;
  const st = luaStats(f);
  const len = Math.hypot(p.x - h.x, p.z - h.z);
  let dx = Math.sin(h.angle || 0),
    dz = Math.cos(h.angle || 0);
  if (len > 0.3) (dx = (p.x - h.x) / len), (dz = (p.z - h.z) / len);
  // Para 1,2 m antes de um alvo (o cutelo alcança), ou no alcance máximo.
  const want = Math.min(st.alcance, p.target != null ? Math.max(0, len - 1.2) : len || st.alcance);
  const start = { x: h.x, z: h.z };
  let landing = start;
  for (let m = 0.25; m <= want + 1e-6; m += 0.25) {
    const q = { x: h.x + m * dx, z: h.z + m * dz };
    if (Math.max(Math.abs(q.x), Math.abs(q.z)) > 318 || !w.free(q.x, q.z)) break;
    landing = q;
  }
  const distance = dist(start, landing);
  const travel = distance / LUA.velocidade;
  const release = Math.round((s.time + LUA.preparo + travel) * 4) / 4;
  const fx = {
    key: "lua",
    name: LUA.nome,
    id: h.id,
    team: h.team,
    born: s.time,
    dash: s.time + LUA.preparo,
    release,
    at: release + LUA.corte,
    start,
    landing,
    end: landing,
    dx,
    dz,
    distance,
    r: st.raio,
    damage: st.dano,
    cross: st.travessia,
    heal: st.cura,
    grade: st.grau,
    elemental: true,
    sealMode: true,
    crossed: [],
    hits: 0,
  };
  h.dest = h.wp = h.focus = h.expedition = null;
  h.withdraw = false;
  h.angle = Math.atan2(dx, dz);
  h.casting = fx.at;
  h.motion = "tideCut";
  h.motionAt = s.time;
  h.luaBody = release; // corpo de água: sem dano até o fim do avanço
  h.luaCool = s.time + st.recarga;
  delete h.swapUntil;
  (s.magic ??= []).push(fx);
  if (note) note(s, h.team, LUA.nome, h);
  return true;
}

const might = (s, h, t) =>
  bonus(s, h, t, false) * (h.power > s.time ? 1.45 : 1) * (h.weaken > s.time ? 0.5 : 1);
function soak(s, t) {
  t.soaked = Math.max(t.soaked || 0, s.time + LUA.encharcado);
}
function mend(s, h, fx) {
  if (fx.hits >= LUA.curaMax) return;
  fx.hits++;
  const max = life(s.teams[h.team]);
  h.hp = Math.min(Math.max(max, h.hp), h.hp + fx.heal);
  h.heal = s.time + 1;
}
// Um passo de 0,25 s: avança, atravessa, e no fim corta. Devolve se o efeito
// continua na lista.
export function luaStep(w, s, h, fx, impact) {
  if (s.time < fx.dash) return true;
  const k = Math.min(1, (s.time - fx.dash) / Math.max(0.01, fx.release - fx.dash));
  const prev = { x: h.x, z: h.z };
  const q = {
    x: fx.start.x + (fx.landing.x - fx.start.x) * k,
    z: fx.start.z + (fx.landing.z - fx.start.z) * k,
  };
  if (w.free(q.x, q.z)) Object.assign(h, q);
  h.prevX = prev.x;
  h.prevZ = prev.z;
  // Atravessa: quem está perto do trecho percorrido neste passo.
  const sx = h.x - prev.x,
    sz = h.z - prev.z,
    seg = Math.hypot(sx, sz);
  if (seg > 0.01)
    for (const t of foes(s, h)) {
      if (fx.crossed.includes(t.id)) continue;
      const along = ((t.x - prev.x) * sx + (t.z - prev.z) * sz) / seg;
      if (along < -0.5 || along > seg + 0.5) continue;
      const side = Math.abs((t.x - prev.x) * sz - (t.z - prev.z) * sx) / seg;
      if (side > LUA.largura) continue;
      fx.crossed.push(t.id);
      if (t.roll?.until >= s.time) {
        t.avoided = s.time;
        continue;
      }
      impact(t, { d: fx.cross * might(s, h, t), from: h.id, team: h.team, target: t.id, magic: true });
      if (t.hp > 0) soak(s, t);
      mend(s, h, fx);
    }
  if (s.time < fx.at) return true;
  // O cutelo: meia-lua à frente, empurra para fora do centro.
  fx.done = true;
  fx.slash = s.time;
  const half = ((LUA.arco / 2) * Math.PI) / 180;
  fx.struck = [];
  for (const t of foes(s, h)) {
    const ox = t.x - h.x,
      oz = t.z - h.z,
      d = Math.hypot(ox, oz);
    if (d > fx.r) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, (ox * fx.dx + oz * fx.dz) / (d || 1))));
    if (d > 1.4 && ang > half) continue;
    if (t.roll?.until >= s.time) {
      t.avoided = s.time;
      continue;
    }
    const wet = t.soaked > s.time;
    impact(t, {
      d: fx.damage * might(s, h, t) * (wet ? LUA.fragil : 1),
      from: h.id,
      team: h.team,
      target: t.id,
      magic: true,
    });
    fx.struck.push(t.id);
    mend(s, h, fx);
    if (t.hp <= 0 || t.team < 0 || t.kind === "dragon") continue;
    soak(s, t);
    const nx = d > 0.1 ? ox / d : fx.dx,
      nz = d > 0.1 ? oz / d : fx.dz;
    const to = { x: t.x + nx * LUA.empurrao, z: t.z + nz * LUA.empurrao };
    if (w.free(to.x, to.z)) {
      Object.assign(t, to);
      t.wp = null;
    }
    t.stun = Math.max(t.stun || 0, s.time + LUA.atordoa);
  }
  return true;
}

// Grau seguinte: 1 ponto do herói e o ouro da tabela das técnicas.
export function learnLua(f, price, points) {
  if (!luaCanLearn(f) || points < 1 || (f.coins || 0) < price) return false;
  f.coins -= price;
  (f.runes ??= [0, 0, 0, 0])[INDEX] = luaGrade(f) + 1;
  return true;
}
