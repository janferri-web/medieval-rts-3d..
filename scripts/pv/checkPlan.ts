/** Confere a disposição do País do Vento: sobreposição de colisores e edifícios sobre estradas/jazidas. */
import { windPlan, worldRects } from '../../src/wind/WindPlan';
import { WIND_ROADS, WIND_DEPOSITS } from '../../src/world/WindLayout';

type R = { cx: number; cz: number; hw: number; hd: number; yaw: number; tag: string; id: string };
const plan = windPlan();
const rects: R[] = [];
plan.placements.forEach((p, i) => worldRects(p).forEach((r) => rects.push({ ...r, tag: `${p.town}:${p.id}#${i}@${p.x.toFixed(1)},${p.z.toFixed(1)}`, id: p.id })));
const axes = (r: R) => [
  [Math.cos(r.yaw), -Math.sin(r.yaw)],
  [Math.sin(r.yaw), Math.cos(r.yaw)],
];
const proj = (r: R, a: number[]) => {
  const [u, v] = axes(r);
  const c = r.cx * a[0] + r.cz * a[1];
  const e = r.hw * Math.abs(u[0] * a[0] + u[1] * a[1]) + r.hd * Math.abs(v[0] * a[0] + v[1] * a[1]);
  return [c - e, c + e];
};
const overlap = (a: R, b: R, m = 0) => [...axes(a), ...axes(b)].every((ax) => {
  const [a0, a1] = proj(a, ax), [b0, b1] = proj(b, ax);
  return a1 + m > b0 && b1 + m > a0;
});
const wall = (id: string) => /muralha|torre|portao/.test(id);
let n = 0;
for (let i = 0; i < rects.length; i++)
  for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    if (a.tag.split('#')[1] === b.tag.split('#')[1]) continue;
    if (wall(a.id) && wall(b.id)) continue;
    if ((a.id === 'muralha_escada' && wall(b.id)) || (b.id === 'muralha_escada' && wall(a.id))) continue;
    // edifícios precisam de 1,2 m de folga (passagem) — exceto peças pequenas
    const m = wall(a.id) || wall(b.id) || a.id === 'muralha_escada' || b.id === 'muralha_escada' ? 0.3 : a.id.startsWith('proc') || b.id.startsWith('proc') || a.id === 'estandarte' || b.id === 'estandarte' ? 0.3 : 1.2;
    if (overlap(a, b, m)) {
      console.log('SOBREPOSIÇÃO', a.tag, '×', b.tag);
      n++;
    }
  }
// estradas
const inside = (r: R, x: number, z: number, m: number) => {
  const dx = x - r.cx, dz = z - r.cz, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) < r.hw + m && Math.abs(lz) < r.hd + m;
};
for (const road of WIND_ROADS) {
  for (let k = 0; k < road.pts.length - 1; k++) {
    const [ax, az] = road.pts[k], [bx, bz] = road.pts[k + 1];
    for (let t = 0; t <= 1; t += 0.05) {
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      for (const r of rects) if (!wall(r.id) && inside(r, x, z, road.w / 2)) {
        console.log('ESTRADA', road.id, x.toFixed(1), z.toFixed(1), r.tag);
        n++;
        break;
      }
    }
  }
}
for (const d of WIND_DEPOSITS) for (const r of rects) if (inside(r, d.x, d.z, 2.5)) (console.log('JAZIDA', d.id, r.tag), n++);
console.log('colocações', plan.placements.length, 'problemas', n);
