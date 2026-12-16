// Regressões de vida única nos dois modos, inclusive partidas de versões anteriores.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, tick, champion, migrate, site, recruit, HERO_DEFEAT, advanceFrame } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { matchSummary } from "../src/career.js";
import { milestones } from "../src/legacy.js";

function scene(player, pilot) {
  const s = create(w, player, 1, 901 + player);
  openTown(w, s);
  setPilot(s, pilot);
  for (const t of s.teams) t.auto = false;
  return s;
}
const restore = s => migrate(w, JSON.parse(JSON.stringify(s)));
const strike = (s, h, target) => s.strikes.push({
  at: s.time + 0.25, travel: 0.25, from: h.id, team: h.team, target: target.id, d: 9999,
});
for (const pilot of [true, false]) for (let id = 0; id < 3; id++) {
  const rival = (id + 1) % 3;
  for (const lvl of [1, 7, 15]) {
    const s = scene(id, pilot), f = s.teams[id], h = champion(s,f);
    h.xp = f.heroXP = milestones[lvl - 1];
    strike(s, champion(s, s.teams[rival]), h);
    tick(w, s);
    assert.equal(s.winner, HERO_DEFEAT);
    assert.equal(s.reason, "Queda do herói");
    assert(f.dead && f.heroFallen && !champion(s,f) && !f.revive);
    assert(site(s,f,"salao").hp > 0);
    assert.equal(matchSummary(s,f).resultado,"derrota");
    assert.equal(f.chronicle.losses,1);
    const saved = restore(s);
    tick(w,saved);
    advanceFrame(w,saved,0,2);
    assert.equal(saved.time,s.time);
    assert.equal(saved.winner,HERO_DEFEAT);
    assert(!recruit(saved,saved.teams[id],"hero"));
  }
  {
    const s=scene(id,pilot);
    const f=s.teams[id], r=s.teams[rival], third=s.teams[3-id-rival];
    const h=champion(s,f), target=champion(s,r);
    strike(s,h,target);
    tick(w,s);
    assert(!r.dead && r.heroFallen && !champion(s,r));
    assert.equal(s.winner,null);
    assert(s.log.some(e=>e.msg.includes(r.name+" segue sem herói")));
    site(s,r,"quartel").ready=true;
    r.stock.fill(999);
    const before=r.stock.slice();
    assert(!recruit(s,r,"hero"));
    assert.deepEqual(before,r.stock);
    assert(recruit(s,r,"sw"));
    // A IA continua administrando o reino mesmo depois do antigo prazo de 45 s.
    r.auto=true;
    for(let i=0;i<240;i++)tick(w,s);
    assert.equal(s.time,60.25);
    assert(r.delivered.some(n=>n>0));
    assert(!r.dead && !champion(s,r));
    const saved=restore(s);
    setPilot(saved,!pilot);
    tick(w,saved);
    assert(!champion(saved,saved.teams[rival]));
    champion(s,third).hp=0;
    tick(w,s);
    assert.equal(s.winner,null);
    assert(!r.dead && !third.dead);
    site(s,r,"salao").hp=0;
    site(s,third,"salao").hp=0;
    tick(w,s);
    assert.equal(s.winner,id);
    assert.equal(matchSummary(s,f).resultado,"vitoria");
  }
  {
    const s=scene(id,pilot);
    for (const f of s.teams) if(f.id!==id) site(s,f,"salao").hp=0;
    champion(s,s.teams[id]).hp=0;
    tick(w,s);
    assert.equal(s.winner,HERO_DEFEAT);
    assert(!s.awards.includes("Conquista"));
  }
}
// Saves com contagem ou novo treino pendente não podem produzir outro herói.
for(const id of [0,1]){
  const s=scene(0,true);
  delete s.singleLife;
  s.units=s.units.filter(u=>u.team!==id || u.kind!=="hero");
  s.units.find(u=>u.team===id).train="hero";
  Object.assign(s.teams[id], {revive:45,reviveTotal:45,reEscort:true});
  const copy=restore(s), f=copy.teams[id];
  assert(f.heroFallen && !champion(copy,f) && !f.revive && !f.reEscort);
  assert.equal(copy.winner,id===0?HERO_DEFEAT:null);
  const again=restore(copy);
  assert.equal(again.log.length,copy.log.length);
}
console.log("Vida única OK • três reinos, dois modos, IA, cerco, derrota simultânea e saves antigos");
