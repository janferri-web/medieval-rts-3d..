// 1.20 • A ilha passa a ser do vencedor. Ao derrotar os dois reinos, o Salão e
// o quartel de cada um viram bases militares nossas (o conjunto do acampamento,
// já pronto, nas nossas cores), o restante da aldeia é reerguido como nosso e
// nossos trabalhadores vão para as minas e campos de lá. Acontece uma vez, no
// passo em que a vitória é decidida; nenhuma unidade é criada.
import { ACAMPAMENTO as A, OCUPACAO as O } from "./config/melhorias.js";
import { campParts } from "./camps.js";
import { tasks } from "./game.js";

const work = (b) => tasks.includes(b.type);

export function occupy(w, s) {
  if (s.occupation || s.winner !== s.player) return s.occupation || null;
  const f = s.teams[s.player],
    home = w.towns[f.id];
  const out = { bases: 0, minas: 0, campos: 0, edificios: 0, trabalhadores: 0, tributo: [0, 0, 0, 0], de: [] };
  const fields = [];
  for (const b of s.sites) {
    if (b.team == null || b.team === f.id || b.field) continue;
    if (!out.de.includes(b.team)) out.de.push(b.team);
    const from = b.team;
    if (O.bases.includes(b.type)) {
      // Base militar no lugar do edifício, de frente para a nossa aldeia.
      const len = Math.hypot(home.x - b.x, home.z - b.z) || 1;
      Object.assign(b, {
        type: "acampamento",
        team: f.id,
        w: 4.6,
        d: 4.6,
        yaw: Math.atan2((home.x - b.x) / len, -(home.z - b.z) / len),
        hp: A.vida,
        ready: true,
        started: false,
        progress: 1,
        destroyed: null,
        base: true,
        ocupadoDe: from,
      });
      b.parts = campParts(b);
      out.bases++;
      continue;
    }
    Object.assign(b, { team: f.id, hp: 450, destroyed: null, ready: true, started: false, progress: 1, ocupadoDe: from });
    if (work(b)) fields.push(b);
    else out.edificios++;
  }
  // Os exércitos dos reinos derrotados se rendem e deixam a ilha.
  const beaten = s.teams.filter((t) => t.id !== f.id).map((t) => t.id);
  for (const id of beaten) if (!out.de.includes(id)) out.de.push(id);
  out.rendidos = s.units.filter((u) => beaten.includes(u.team)).length;
  s.units = s.units.filter((u) => !beaten.includes(u.team));
  s.layout = (s.layout ?? 0) + 1;
  w.sync(s);
  for (const b of s.sites) if (b.ocupadoDe != null) w.access(b);
  // Nossos trabalhadores livres (os que não estão na obra de outro local) vão
  // para as minas primeiro, depois para a madeira e a lavoura de lá.
  const crew = s.units.filter((u) => u.team === f.id && u.kind === "w" && u.hp > 0);
  crew.sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z));
  const order = [...fields.filter((b) => b.type === "ouro" || b.type === "ferro"), ...fields.filter((b) => b.type !== "ouro" && b.type !== "ferro")];
  let k = 0;
  for (const b of order) {
    let n = 0;
    for (; n < O.porMina && k < crew.length; n++, k++) {
      const u = crew[k],
        spot = b.slots?.[n] || b.gate || b;
      Object.assign(u, { x: spot.x, z: spot.z, mode: b.type, job: b.id, slot: n, dest: null, wp: null, bag: null, treeSpot: null });
      u.angle = Math.atan2(b.x - u.x, b.z - u.z);
    }
    if (b.type === "ouro" || b.type === "ferro") out.minas++;
    else out.campos++;
    out.trabalhadores += n;
    if (n) O.tributo[b.type]?.forEach((v, i) => (out.tributo[i] += v));
  }
  s.occupation = out;
  return out;
}
