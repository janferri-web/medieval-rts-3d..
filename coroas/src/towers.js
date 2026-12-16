import { militaryActivity } from "./pirates.js";
// Torres de defesa (redesenho): o rei e o herói erguem torres pelo mapa.
// Uma torre pronta vê longe, atira sozinha e abriga até quatro soldados de
// infantaria ou arqueiros. Os abrigados quase não sofrem dano, se recuperam
// e, se forem arqueiros, atiram de longe. Valores em TORRES.
import { TORRES, GUERRA } from "./config/melhorias.js";
import { dist, edge } from "./world.js";
import { obstruction } from "./settlement.js";
import { cost, stats, command, has, owned } from "./game.js";
import { incoming } from "./heroes.js";

export const isTower = (b) => b?.type === "torre";
export const standing = (b) =>
  isTower(b) && (b.ready || b.started) && b.hp > 0;
export const towersOf = (s, f) =>
  s.sites.filter((b) => b.team === f.id && standing(b));
export const garrison = (s, b) =>
  s.units.filter((u) => u.tower === b.id && u.hp > 0);
const inbound = (s, b) =>
  s.units.filter((u) => u.toTower === b.id && u.hp > 0);
export const room = (s, b) =>
  TORRES.vagas - garrison(s, b).length - inbound(s, b).length;
export const canShelter = (u) =>
  TORRES.tipos.includes(u.kind) && !u.train && u.hp > 0 && u.tower == null;
const affordable = (f) => cost.torre.every((c, i) => c <= f.stock[i]);

// Lote de torre em campo, com a mesma medida e giro da torre da aldeia.
function lot(w, s, f, p) {
  const ref = w.sites.find((b) => b.team === f.id && b.type === "torre");
  return {
    team: f.id,
    type: "torre",
    id: s.sites.length,
    x: Math.round(p.x),
    z: Math.round(p.z),
    w: ref.w,
    d: ref.d,
    yaw: ref.yaw,
    s: Math.sin(ref.yaw),
    c: Math.cos(ref.yaw),
  };
}
export function towerError(s, f) {
  if (f.dead || s.winner != null) return "Batalha encerrada";
  if (towersOf(s, f).length >= TORRES.max) return "Limite de " + TORRES.max + " torres";
  if (!affordable(f)) return "Faltam recursos";
  return "";
}
// Procura o ponto livre mais próximo de `p` (anéis de 3 m até 15 m).
export function towerSpot(w, s, f, p) {
  for (let r = 0; r <= 15; r += 3)
    for (let a = 0; a < 2 * Math.PI; a += r ? 3 / r : 7) {
      const b = lot(w, s, f, {
        x: p.x + r * Math.cos(a),
        z: p.z + r * Math.sin(a),
      });
      if (!obstruction(w, s, b, TORRES.rival)) return b;
    }
  return null;
}
// Paga e abre a obra. Quem estiver por perto (herói ou soldados) constrói.
export function raiseTower(w, s, f, p) {
  if (towerError(s, f)) return null;
  const b = towerSpot(w, s, f, p);
  if (!b) return null;
  cost.torre.forEach((v, i) => (f.stock[i] -= v));
  Object.assign(b, {
    field: true,
    progress: 0,
    hp: 450,
    ready: false,
    started: true,
    destroyed: null,
    raisedAt: s.time,
  });
  s.sites.push(b);
  s.layout = (s.layout ?? 0) + 1;
  w.sync(s);
  w.access(b);
  f.towersRaised = (f.towersRaised || 0) + 1;
  return b;
}
// Envia soldados para a torre. Escoltados saem da escolta (o pedido encolhe,
// para o reino não pagar substitutos sem você pedir).
export function shelter(w, s, f, b, list) {
  if (!b?.ready || b.hp <= 0 || b.team !== f.id) return 0;
  let free = room(s, b),
    n = 0;
  const ordered = list
    .filter((u) => u.team === f.id && canShelter(u) && u.toTower == null)
    .sort(
      (a, c) =>
        Number(c.kind === "ar") - Number(a.kind === "ar") ||
        dist(a, b) - dist(c, b) ||
        a.id - c.id,
    );
  for (const u of ordered) {
    if (free <= 0) break;
    if (u.escort) {
      const i = f.squad?.indexOf(u.kind) ?? -1;
      if (i >= 0) f.squad.splice(i, 1);
      if (!f.squad?.length) f.escortRequested = false;
    }
    delete u.escort;
    delete u.rejoin;
    delete u.quiet;
    delete u.relief;
    u.march = null;
    command(w, [u], b.gate || b);
    u.withdraw = true;
    u.toTower = b.id;
    u.towerUntil = s.time + 45;
    free--;
    n++;
  }
  return n;
}
// Tira todos da torre, em volta da porta.
export function vacate(w, s, b) {
  const list = garrison(s, b);
  list.forEach((u, i) => {
    const p = w.near({
      x: (b.gate || b).x + ((i % 2) - 0.5) * 1.6,
      z: (b.gate || b).z + (i > 1 ? 1.4 : 0),
    });
    delete u.tower;
    Object.assign(u, p, { prevX: p.x, prevZ: p.z, dest: null, wp: null, mode: "idle" });
  });
  return list.length;
}
// Candidatos para o herói: primeiro a escolta, depois soldados livres perto.
export function recruitsFor(s, f, h, b) {
  return owned(s, f).filter(
    (u) =>
      canShelter(u) &&
      u.toTower == null &&
      !u.ambush &&
      (u.escort ||
        (dist(u, b) <= TORRES.chamado &&
          u.march == null &&
          u.expedition == null &&
          u.focus == null &&
          !u.relief)),
  );
}
// Ação do botão "Torre" do herói, conforme o lugar e o estado.
export function towerAction(w, s, f, h) {
  if (!h || h.hp <= 0) return { kind: "", label: "Torre", error: "Sem herói" };
  const near = towersOf(s, f)
    .filter((b) => edge(b, h) < 9)
    .sort((a, b) => dist(a, h) - dist(b, h))[0];
  if (near && !near.ready)
    return {
      kind: "",
      label: Math.floor(near.progress * 100) + "%",
      error: "Obra em andamento",
      site: near,
    };
  if (near) {
    const inside = garrison(s, near).length + inbound(s, near).length;
    const call = room(s, near) > 0 && recruitsFor(s, f, h, near).length > 0;
    if (call) return { kind: "shelter", label: "Abrigar", site: near, inside };
    if (inside) return { kind: "vacate", label: "Esvaziar", site: near, inside };
    return {
      kind: "",
      label: inside + "/" + TORRES.vagas,
      error: "Sem soldados livres por perto",
      site: near,
      inside,
    };
  }
  const error = towerError(s, f);
  return { kind: error ? "" : "raise", label: "Erguer", error };
}
export function useTower(w, s, f, h) {
  const a = towerAction(w, s, f, h);
  if (a.kind === "raise") {
    const ahead = {
      x: h.x + 6 * Math.sin(h.angle || 0),
      z: h.z + 6 * Math.cos(h.angle || 0),
    };
    const b = raiseTower(w, s, f, ahead);
    return b
      ? { ok: true, msg: "Torre em obra · fique perto", site: b }
      : { ok: false, msg: "Sem espaço para a torre aqui" };
  }
  if (a.kind === "shelter") {
    const n = shelter(w, s, f, a.site, recruitsFor(s, f, h, a.site));
    return { ok: n > 0, msg: n ? "Torre · " + n + " a caminho" : "Ninguém livre", site: a.site };
  }
  if (a.kind === "vacate") {
    const n = vacate(w, s, a.site);
    for (const u of inbound(s, a.site)) {
      delete u.toTower;
      u.withdraw = false;
    }
    return { ok: true, msg: "Torre esvaziada · " + n, site: a.site };
  }
  return { ok: false, msg: a.error || "" };
}

// Passo da simulação para as torres de um reino. `enemies` são os rivais
// visíveis (os abrigados já estão fora da lista).
export function towerStep(w, s, f, enemies, step, note) {
  for (const b of s.sites) {
    if (b.team !== f.id || !isTower(b)) continue;
    // Obra em campo: herói e soldados por perto constroem.
    if (b.field && b.started && !b.ready && b.hp > 0) {
      const crew = s.units.filter(
        (u) =>
          u.team === f.id &&
          u.hp > 0 &&
          u.kind !== "w" &&
          u.tower == null &&
          edge(b, u) < TORRES.raioObra,
      ).length;
      if (crew) {
        b.progress = Math.min(
          1,
          b.progress +
            (step / TORRES.obra) * (1 + TORRES.ajudante * Math.min(4, crew - 1)),
        );
        if (b.progress >= 1) {
          b.ready = true;
          b.started = false;
          note(s, f.id, "Obra concluída • Torre", b);
        }
      }
    }
    if (!b.ready || b.hp <= 0) {
      if (garrison(s, b).length) vacate(w, s, b);
      continue;
    }
    // A própria torre atira no rival mais próximo.
    if (Math.round(s.time * 4) % Math.round(TORRES.cadencia * 4) === 0) {
      // 2.0 • Torres da muralha imperial miram a tropa; o herói só sozinho.
      const wall = s.teams[f.id]?.imperial;
      let victim = null,
        best = Infinity;
      for (const e of enemies) {
        const d = dist(e, b);
        if (e.hp <= 0 || d >= TORRES.alcance) continue;
        const score = d + (wall && e.kind === "hero" ? TORRES.alcance : 0);
        if (score < best) {
          victim = e;
          best = score;
        }
      }
      if (victim) {
        victim.hurt = s.time;
        victim.block = victim.guard > s.time;
        if (victim.pirate) victim.hp -= TORRES.dano;
        else {
          militaryActivity(s, f);
          militaryActivity(s, s.teams[victim.team]);
          victim.hp -= incoming(s, victim, TORRES.dano * (wall && victim.kind === "hero" ? GUERRA.torreHeroi : 1));
        }
        b.shot = { at: s.time, x: victim.x, z: victim.z };
      }
    }
    // Abrigados: recuperação e tiro longo dos arqueiros.
    for (const u of garrison(s, b)) {
      u.hp = Math.min(stats[u.kind][0], u.hp + TORRES.cura * step);
      u.cd = Math.max(0, (u.cd || 0) - step);
      if (u.mode === "attack" && s.time - u.hit >= 0.75) u.mode = "idle";
      if (u.kind !== "ar" || u.cd > 0) continue;
      let t = null,
        near = TORRES.arqueiro.alcance;
      for (const e of enemies) {
        const d = dist(e, u);
        if (e.hp > 0 && d < near) {
          t = e;
          near = d;
        }
      }
      if (!t) continue;
      u.cd = TORRES.arqueiro.recarga;
      u.angle = Math.atan2(t.x - u.x, t.z - u.z);
      u.mode = "attack";
      u.hit = s.time;
      u.swing = (u.swing || 0) + 1;
      const travel = Math.max(0.25, Math.ceil(near / 7) * 0.25);
      s.strikes.push({
        at: s.time + 0.75 + travel,
        travel,
        from: u.id,
        team: f.id,
        target: t.id,
        hall: false,
        x: u.x,
        z: u.z,
        tx: t.x,
        tz: t.z,
        tower: true,
        d:
          stats.ar[1] *
          TORRES.arqueiro.dano *
          (has(s, f, "ferreiro") ? 1.2 : 1),
      });
    }
  }
  // Quem estava a caminho entra ao chegar à porta.
  for (const u of s.units) {
    if (u.team !== f.id || u.toTower == null || u.hp <= 0) continue;
    const b = s.sites[u.toTower];
    if (!b?.ready || b.hp <= 0 || s.time > u.towerUntil) {
      delete u.toTower;
      delete u.towerUntil;
      u.withdraw = false;
      continue;
    }
    if (edge(b, u) > TORRES.entrada || garrison(s, b).length >= TORRES.vagas)
      continue;
    const k = garrison(s, b).length,
      ox = (k % 2 ? 1 : -1) * 1.15,
      oz = (k > 1 ? 1 : -1) * 1.15;
    delete u.toTower;
    delete u.towerUntil;
    Object.assign(u, {
      tower: b.id,
      x: b.x + b.c * ox - b.s * oz,
      z: b.z + b.s * ox + b.c * oz,
      dest: null,
      wp: null,
      chase: null,
      focus: null,
      withdraw: false,
      mode: "idle",
    });
    delete u.mark;
  }
}

// Rei (IA): guarnece torres com arqueiros ociosos e ergue torres de campo
// entre a aldeia e o rival mais forte, mandando dois soldados para a obra.
export function kingTowers(w, s, f, army) {
  if (s.time % 5 !== 0 || f.dead) return;
  const idle = (u) =>
    canShelter(u) &&
    u.toTower == null &&
    !u.escort &&
    !u.relief &&
    !u.ambush &&
    u.march == null &&
    u.expedition == null &&
    u.focus == null &&
    u.mark == null;
  for (const b of towersOf(s, f)) {
    if (!b.ready) continue;
    const want = TORRES.ia.vagas - garrison(s, b).length - inbound(s, b).length;
    if (want <= 0) continue;
    const near = army
      .filter((u) => idle(u) && u.kind === "ar" && dist(u, b) < (b.field ? 110 : 70))
      .sort((a, c) => dist(a, b) - dist(c, b));
    if (near.length) shelter(w, s, f, b, near.slice(0, want));
  }
  const field = towersOf(s, f).filter((b) => b.field);
  // Obra parada: dois soldados livres vão construir.
  for (const b of field)
    if (!b.ready && !army.some((u) => edge(b, u) < TORRES.raioObra)) {
      const crew = army
        .filter((u) => idle(u) && !u.train)
        .sort((a, c) => dist(a, b) - dist(c, b))
        .slice(0, 2);
      if (crew.length) command(w, crew, b.gate || b);
    }
  if (
    s.time < TORRES.ia.inicio ||
    field.length >= TORRES.ia.campo ||
    field.some((b) => !b.ready) ||
    !has(s, f, "torre") ||
    f.stock.some((n, i) => n < cost.torre[i] + 40)
  )
    return;
  const home = w.towns[f.id],
    rivals = s.teams.filter((t) => t !== f && !t.dead);
  if (!rivals.length) return;
  const target = rivals
    .map((t) => w.towns[t.id])
    .sort((a, b) => dist(a, home) - dist(b, home))[field.length % rivals.length];
  const k = TORRES.ia.distancia + field.length * 22,
    len = dist(target, home) || 1;
  const p = {
    x: home.x + ((target.x - home.x) * k) / len,
    z: home.z + ((target.z - home.z) * k) / len,
  };
  const b = raiseTower(w, s, f, p);
  if (b) {
    const crew = army
      .filter((u) => idle(u) && !u.train)
      .sort((a, c) => dist(a, b) - dist(c, b))
      .slice(0, 2);
    if (crew.length) command(w, crew, b.gate || b);
  }
}
