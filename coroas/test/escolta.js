// Melhoria 2 — escolta tática: ordens, formação por função, passagens
// estreitas, curvas fechadas, morte do líder, perda de alvo, escassez,
// recrutas, ordens simultâneas, emboscada e herói escondido.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, champion, owned, tick, stats } from "../src/game.js";
import { setPilot, guards, requestEscort } from "../src/pilot.js";
import { setOrder, escortOrder, formationSlots } from "../src/escort.js";
import { ESCOLTA } from "../src/config/melhorias.js";
import { fieldsFor, contains } from "../src/groves.js";
import { inSight, sources } from "../src/sight.js";
import { dist } from "../src/world.js";

const wait = (s, t) => {
  for (let i = 0; i < t * 4; i++) tick(w, s);
};
const kinds = ["sp", "sw", "ar", "ar", "lc", "hc"];
function start(i, n = 6, seed = 700) {
  const s = create(w, i, 1, seed + i);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  const f = s.teams[i],
    h = champion(s, f);
  const soldiers = owned(s, f)
    .filter((u) => u.kind === "w")
    .slice(0, n);
  soldiers.forEach((u, j) =>
    Object.assign(u, { kind: kinds[j], hp: stats[kinds[j]][0], job: null, mode: "idle" }),
  );
  return { s, f, h, soldiers };
}
const rival = (s, f, p, kind = "sw") => {
  const u = s.units.find((u) => u.team === (f.id + 1) % 3 && u.kind === "w");
  Object.assign(u, { kind, hp: 900, stun: 9999, x: p.x, z: p.z, job: null, mode: "idle", dest: null });
  return u;
};
const lines = [];
for (let i = 0; i < 3; i++) {
  // Formação por função em campo aberto.
  {
    const { s, f, h } = start(i);
    const at = w.near({ x: 0, z: 40 });
    Object.assign(h, at, { angle: 0 });
    assert(requestEscort(w, s, kinds));
    wait(s, 1);
    assert.equal(guards(s, f).length, 6);
    for (const u of guards(s, f)) Object.assign(u, w.near({ x: h.x + 2, z: h.z - 3 }));
    wait(s, 10);
    const rel = (u) => ({ ahead: u.z - h.z, side: Math.abs(u.x - h.x) });
    const g = guards(s, f);
    const narrow = f.escortNarrow;
    if (!narrow) {
      for (const u of g.filter((u) => u.kind === "sp" || u.kind === "sw")) assert(rel(u).ahead > 1.2, "infantaria à frente");
      for (const u of g.filter((u) => u.kind === "ar")) assert(rel(u).ahead < -1, "arqueiros atrás");
      for (const u of g.filter((u) => u.kind === "lc" || u.kind === "hc")) assert(rel(u).side > 2.5, "cavalaria nos flancos");
    }
    // Curva fechada: o rumo da formação gira no máximo `giro` por tique.
    let last = f.escortHeading;
    for (let k = 0; k < 12; k++) {
      const q = w.near({ x: h.x, z: h.z + (k < 4 ? 1 : -1) });
      Object.assign(h, q);
      tick(w, s);
      const d = Math.abs(Math.atan2(Math.sin(f.escortHeading - last), Math.cos(f.escortHeading - last)));
      assert(d <= ESCOLTA.giro + 1e-9, "giro limitado " + d);
      last = f.escortHeading;
    }
    // Ordens simultâneas no mesmo tique: vale a última; ninguém em duas funções.
    assert(setOrder(w, s, "manter").ok);
    assert(setOrder(w, s, "recuar").ok);
    assert.equal(escortOrder(f), "recuar");
    const total = s.units.length;
    wait(s, 1);
    assert.equal(s.units.length, total, "sem tropas novas");
    assert(owned(s, f).every((u) => !(u.escort && (u.march != null || u.relief))));
    // Recuar até posição aliada segura e virar Manter ao chegar.
    let t = 0;
    while (escortOrder(f) === "recuar" && t++ < 240) tick(w, s);
    assert.equal(escortOrder(f), "manter", "recuo concluído");
    const point = f.escortOrder.point;
    assert(guards(s, f).every((u) => dist(u, point) < ESCOLTA.manter + 5));
    // Manter: quem se afasta da área é chamado de volta.
    const stray = guards(s, f)[0];
    Object.assign(stray, w.near({ x: point.x + 22, z: point.z }));
    stray.dest = null;
    tick(w, s);
    assert(dist(stray, point) > ESCOLTA.manter + 5, "longe da área: " + dist(stray, point));
    assert(stray.withdraw && stray.dest && dist(stray.dest, point) < ESCOLTA.manter + 3, JSON.stringify([stray.withdraw, stray.dest, point]));
    // Proteger de volta e Focar num alvo visível; perda de visão volta a Proteger.
    assert(setOrder(w, s, "proteger").ok);
    Object.assign(h, at);
    for (const u of guards(s, f)) Object.assign(u, w.near({ x: h.x, z: h.z - 3 }), { dest: null, withdraw: false });
    const foe = rival(s, f, w.near({ x: h.x + 6, z: h.z + 9 }));
    const r = setOrder(w, s, "focar");
    assert(r.ok && /Focar/.test(r.msg), r.msg);
    tick(w, s);
    assert(guards(s, f).every((u) => u.mark === foe.id));
    Object.assign(foe, w.towns[foe.team]);
    tick(w, s);
    assert.equal(escortOrder(f), "proteger");
    assert(s.log.some((e) => /Alvo perdido/.test(e.msg)));
    // Alvo abatido.
    Object.assign(foe, w.near({ x: h.x + 5, z: h.z + 8 }));
    assert(setOrder(w, s, "focar").ok);
    foe.hp = 0;
    tick(w, s);
    assert.equal(escortOrder(f), "proteger");
    // Morte do líder: reservas liberadas e partida encerrada.
    h.hp = 0;
    tick(w, s);
    assert(!f.escortRequested && !owned(s, f).some((u) => u.escort));
    assert(f.dead && !f.lastSquad && !f.squad.length);
    assert(!setOrder(w, s, "proteger").ok);
    lines.push("formação, curva, simultâneas, recuo, manter, foco e morte");
  }
  // Emboscada e herói escondido no capim.
  {
    const { s, f, h } = start(i, 6, 900);
    const fields = fieldsFor(s);
    const b = fields
      .map((c) => ({ c, d: dist(c, w.towns[f.id]) }))
      .sort((a, c) => a.d - c.d)
      .map((x) => x.c)
      .find((c) => w.free(c.x + 8, c.z) || w.free(c.x, c.z + 8));
    const near = w.near(w.free(b.x + 8, b.z) ? { x: b.x + 8, z: b.z } : { x: b.x, z: b.z + 8 });
    Object.assign(h, near);
    assert(requestEscort(w, s, kinds));
    wait(s, 1);
    for (const u of guards(s, f)) Object.assign(u, w.near({ x: h.x + 1, z: h.z + 1 }), { dest: null });
    const r = setOrder(w, s, "emboscar");
    assert(r.ok, r.msg);
    wait(s, 12);
    const hidden = guards(s, f).filter((u) => u.ambush?.ready);
    assert(hidden.length >= 1, "escolta no capim");
    // Um rival a 20 m não vê quem está no capim.
    const watcher = rival(s, f, w.near({ x: b.x + 20, z: b.z }));
    const lights = sources(s, watcher.team);
    assert(hidden.every((u) => !inSight(lights, u)), "emboscada oculta");
    // Escolher Emboscar de novo dispara manualmente.
    const fire = setOrder(w, s, "emboscar");
    assert(fire.ok && /iniciada/.test(fire.msg), fire.msg);
    assert(guards(s, f).every((u) => !u.ambush));
    assert.equal(escortOrder(f), "proteger");
    // Herói escondido: a escolta entra no mesmo capim e fica quieta.
    Object.assign(watcher, w.towns[watcher.team]);
    Object.assign(h, w.near(b));
    for (const u of guards(s, f)) delete u.intercept;
    wait(s, 14);
    const cover = fields.find((c) => contains(c, h));
    assert(cover, "herói no capim");
    const g = guards(s, f);
    assert(g.every((u) => u.quiet), "escolta quieta");
    const inside = g.filter((u) => contains(cover, u)).length;
    assert(inside >= 4, "escolta dentro do capim: " + inside);
    const spy = rival(s, f, w.near({ x: b.x + 19, z: b.z + 2 }));
    const eyes = sources(s, spy.team);
    assert(!inSight(eyes, h), "herói não revelado");
    assert(g.filter((u) => contains(cover, u)).every((u) => !inSight(eyes, u)));
    lines.push("emboscada armada, disparo manual e herói escondido");
  }
  // Escassez, recrutas e dispensa parcial.
  {
    const { s, f, h, soldiers } = start(i, 2, 1100);
    Object.assign(h, w.near({ x: 0, z: 40 }));
    assert(requestEscort(w, s, kinds));
    wait(s, 1);
    assert.equal(guards(s, f).length, 2, "só os disponíveis");
    const recruit = owned(s, f).find((u) => u.kind === "w" && !soldiers.includes(u));
    Object.assign(recruit, { kind: "ar", hp: stats.ar[0], job: null });
    wait(s, 1.25);
    assert.equal(guards(s, f).length, 3, "recruta entra na escolta");
    assert(setOrder(w, s, "manter").ok);
    assert(requestEscort(w, s, ["sp"]));
    const left = guards(s, f);
    assert.equal(left.length, 1);
    assert(owned(s, f).filter((u) => !u.escort).every((u) => !u.quiet && !u.ambush));
    lines.push("escassez, recruta e dispensa parcial");
  }
}
// Passagem estreita (ponte, mata): com uma posição bloqueada a escolta
// anda em coluna atrás do herói.
{
  const c = w.near({ x: 0, z: 40 });
  const lane = { ...w, free: (x, z) => Math.abs(x - c.x) < 1.2 && w.free(x, z), clearLine: (a, b) => Math.abs(b.x - c.x) < 1.2 };
  const group = kinds.map((k, j) => ({ id: j + 1, kind: k }));
  const at = formationSlots(lane, c, 0, group);
  assert(at.narrow);
  const zs = group.map((u) => at.get(u)).filter(Boolean);
  assert(zs.every((q) => Math.abs(q.x - c.x) < 1.5 && q.z < c.z), "coluna atrás do herói");
  const open = formationSlots(w, c, 0, group);
  assert(!open.narrow, "campo aberto mantém a formação");
}
console.log("Escolta tática OK • " + [...new Set(lines)].join(" · ") + " · coluna em passagem estreita");
