// Melhoria 5: minimapa (torres e batedor) e menu do toque longo.
import { pic, costs } from "./art.js";
import { RECONHECIMENTO as R } from "./config/melhorias.js";
import { scouts, scoutError } from "./recon.js";
const colors = ["#59ceff", "#ff8f43", "#fc548d"];
const known = new WeakMap();
// Torres: dono visto por último (fora da visão não atualiza). Batedor
// próprio: ponto e o raio que revela o capim.
export function drawRecon(mc, s, f, vision) {
  let seen = known.get(s);
  if (!seen) known.set(s, (seen = {}));
  for (const t of s.lookouts || []) {
    const visible = vision.visible({ ...t, team: -9 });
    if (visible) seen[t.id] = t.owner;
    const owner = seen[t.id] ?? -1;
    const x = 160 + t.x / 2,
      z = 160 + t.z / 2;
    mc.fillStyle = owner >= 0 ? colors[owner] : "#cfc4a3";
    mc.strokeStyle = "#20160b";
    mc.lineWidth = 2;
    mc.beginPath();
    mc.moveTo(x - 5, z + 6);
    mc.lineTo(x - 3.5, z - 5);
    mc.lineTo(x, z - 9);
    mc.lineTo(x + 3.5, z - 5);
    mc.lineTo(x + 5, z + 6);
    mc.closePath();
    mc.fill();
    mc.stroke();
    if (visible && (t.claim > 0 || t.contested)) {
      mc.strokeStyle = t.contested ? "#ffe6b7" : colors[t.claimer] || "#ffdf8f";
      mc.lineWidth = 3;
      mc.beginPath();
      mc.arc(x, z, 10, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (t.contested ? 1 : t.claim / R.torreCaptura));
      mc.stroke();
    }
  }
  for (const u of scouts(s, f)) {
    const x = 160 + u.x / 2,
      z = 160 + u.z / 2;
    mc.save();
    mc.setLineDash([4, 4]);
    mc.strokeStyle = "rgba(255,240,190,.8)";
    mc.lineWidth = 1.5;
    mc.beginPath();
    mc.arc(x, z, R.batedorRaio / 2, 0, 2 * Math.PI);
    mc.stroke();
    mc.restore();
    mc.fillStyle = "#fff3c8";
    mc.strokeStyle = colors[f.id];
    mc.lineWidth = 2;
    mc.beginPath();
    mc.ellipse(x, z, 6, 3.6, 0, 0, 2 * Math.PI);
    mc.fill();
    mc.stroke();
    mc.fillStyle = "#20160b";
    mc.beginPath();
    mc.arc(x, z, 1.8, 0, 2 * Math.PI);
    mc.fill();
  }
}
// Menu contextual do minimapa: o batedor com custo, duração e recarga.
export function scoutMenu(s, f) {
  const why = scoutError(s, f);
  return `<b>${pic("scout")}Batedor</b>
  <small>${costs(R.batedorCusto, f.stock)} · ${R.batedorDuracao} s · recarga ${R.batedorRecarga} s</small>
  <button data-mini="scout" ${why ? "disabled" : ""}>${why || "Enviar aqui"}</button>
  <button data-mini="move" class="plain">Mover aqui</button>`;
}
