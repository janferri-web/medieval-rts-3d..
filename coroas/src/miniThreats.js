import { combatUnits } from "./pirates.js";
// Minimapa: camada de ameaças. Só usa o que o reino enxerga.
// - Pontos maiores com contorno escuro (legíveis num minimapa de 80–150 px).
// - Herói próprio: anel branco; heróis rivais: losango com contorno vermelho.
// - Rival perto da praça ou do herói: contorno vermelho e a praça pulsa em vermelho.
// - Torres rivais: anel tracejado do alcance de tiro.
import { TORRES } from "./config/melhorias.js";

export const AMEACA = { praca: 58, heroi: 26 };

const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;
const px = (v) => 160 + v / 2;

// Quem ameaça o reino agora: rivais armados visíveis perto da praça ou do herói.
export function threatsFor(s, f, town, visible) {
  const hero = s.units.find((u) => u.team === f.id && u.kind === "hero" && u.hp > 0);
  const out = { home: [], hero: [], heroUnit: hero || null };
  for (const u of combatUnits(s)) {
    if (u.team === f.id || u.hp <= 0 || u.kind === "w" || u.tower != null) continue;
    if (!visible(u)) continue;
    if (town && near(u, town, AMEACA.praca)) out.home.push(u);
    else if (hero && near(u, hero, AMEACA.heroi)) out.hero.push(u);
  }
  return out;
}

export function threatLayer(mc, s, f, town, colors, visible, now = performance.now()) {
  const t = threatsFor(s, f, town, visible),
    danger = new Set([...t.home, ...t.hero]),
    pulse = 0.5 + 0.5 * Math.sin(now / 160);
  mc.save();
  // Torres rivais: alcance tracejado.
  for (const b of s.sites)
    if (b.type === "torre" && b.team !== f.id && b.ready && b.hp > 0 && visible(b)) {
      mc.strokeStyle = "rgba(255,90,70,.7)";
      mc.lineWidth = 2;
      mc.setLineDash([4, 4]);
      mc.beginPath();
      mc.arc(px(b.x), px(b.z), TORRES.alcance / 2, 0, Math.PI * 2);
      mc.stroke();
      mc.setLineDash([]);
    }
  // Unidades: aliadas pequenas, rivais maiores; ameaças com contorno vermelho.
  for (const u of combatUnits(s)) {
    if (u.hp <= 0 || u.kind === "hero" || !visible(u)) continue;
    const mine = u.team === f.id,
      size = mine ? 5 : 7,
      x = px(u.x) - size / 2,
      z = px(u.z) - size / 2;
    mc.fillStyle = mine || u.team == null ? "#10161a" : danger.has(u) ? "#ff3b2e" : "#10161a";
    mc.fillRect(x - 1.5, z - 1.5, size + 3, size + 3);
    mc.fillStyle = u.pirate ? (u.loot ? "#ffc94d" : "#f7ede1") : colors[u.team] || "#d9d0b8";
    mc.fillRect(x, z, size, size);
  }
  // Heróis: rivais em losango, o nosso com anel branco.
  for (const u of combatUnits(s)) {
    if (u.kind !== "hero" || u.hp <= 0 || !visible(u)) continue;
    const x = px(u.x),
      z = px(u.z);
    if (u.team === f.id) {
      mc.fillStyle = colors[u.team];
      mc.strokeStyle = "#ffffff";
      mc.lineWidth = 3;
      mc.beginPath();
      mc.arc(x, z, 7, 0, Math.PI * 2);
      mc.fill();
      mc.stroke();
    } else {
      mc.save();
      mc.translate(x, z);
      mc.rotate(Math.PI / 4);
      mc.fillStyle = colors[u.team];
      mc.strokeStyle = "#ff3b2e";
      mc.lineWidth = 3;
      mc.fillRect(-6, -6, 12, 12);
      mc.strokeRect(-6, -6, 12, 12);
      mc.restore();
    }
  }
  // Praça atacada: anel vermelho pulsante do raio de alarme.
  if (town && t.home.length) {
    mc.strokeStyle = `rgba(255,59,46,${0.55 + 0.45 * pulse})`;
    mc.lineWidth = 4 + 3 * pulse;
    mc.beginPath();
    mc.arc(px(town.x), px(town.z), AMEACA.praca / 2, 0, Math.PI * 2);
    mc.stroke();
  }
  // Herói cercado: anel vermelho curto em volta dele.
  if (t.heroUnit && t.hero.length) {
    mc.strokeStyle = `rgba(255,120,60,${0.5 + 0.5 * pulse})`;
    mc.lineWidth = 3;
    mc.beginPath();
    mc.arc(px(t.heroUnit.x), px(t.heroUnit.z), AMEACA.heroi / 2, 0, Math.PI * 2);
    mc.stroke();
  }
  mc.restore();
  return t;
}
