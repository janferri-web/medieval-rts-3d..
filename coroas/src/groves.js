// Cada margem é uma elipse. A normal (nx,nz) aponta para a estrada.
// As duas últimas colunas mantêm os troncos em coordenadas fixas do mapa.
const fields = [
  [-11, 43, 0, [-13, 33], [-9, 54]],
  [-37, -7.5, -60, [-47, -9], [-27, -5]],
  [39.25, -8.6, -120, [48, -13], [38, 3]],
  [34, -115, 90, [25, -117], [43, -116]],
  [-32.5, -115, 90, [-41, -118], [-21, -116]],
  [84, 86, -150, [88, 76], [78, 95]],
  [96, 18, 30, [93, 29], [97, 8]],
  [-93, 23, 150, [-99, 14], [-86, 32]],
  [-84, 86, -30, [-86, 96], [-94, 82]],
  // Margens alternativas das seis rotas laterais.
  [62, -91.5, -90],
  [-64.5, -91.5, -90],
  [46.22, 103.44, 30],
  [135.28, -2.04, -150],
  [-132.78, 2.09, -30],
  [-44.22, 106.91, 150],
  // Três posições candidatas em cada acesso das capitais ao centro.
  [11.5, 74, 180],
  [-11.5, 97, 0],
  [11.5, 119, 180],
  [-63.97, -50.78, 120],
  [-91.56, -39, -60],
  [-97.75, -70.28, 120],
  [58.18, -47.82, 60],
  [89.48, -37.6, -120],
  [94.55, -68.82, 60],
];
export const halfLength = 7.4,
  halfWidth = 3.25;
const toBrush = ([x, z, degrees], id) => {
  const angle = (degrees * Math.PI) / 180;
  return { id, x, z, nx: Math.cos(angle), nz: Math.sin(angle) };
};
export const brush = fields.map(toBrush);
// A partida guarda só os IDs. O catálogo e os troncos nunca mudam.
export function drawFields(pick) {
  const ids = [0, 1, 2];
  for (let i = 0; i < 6; i++) ids.push(3 + i + 6 * pick(100 + i, 2));
  for (let i = 0; i < 3; i++) ids.push(15 + i * 3 + pick(106 + i, 3));
  return ids;
}
let layouts = new WeakMap();
export function fieldsFor(s) {
  const ids = s.fieldIds;
  let active = layouts.get(ids);
  if (!active) {
    active = ids.map((id) => brush[id]);
    layouts.set(ids, active);
  }
  return active;
}
const toSaplings = (list) =>
  list.flatMap(([x, z, degrees, ...points], field) =>
    points.map(([x, z], variant) => ({ x, z, field, variant })),
  );
export const saplings = toSaplings(fields);
// 2.0 • Cada capítulo tem as próprias faixas de capim (mapa.json: capim). As
// listas exportadas são trocadas no lugar, para todos os módulos verem o mesmo.
const island = fields.slice();
export function setFields(list = island) {
  if (!list || list.length !== island.length) list = island;
  fields.splice(0, fields.length, ...list);
  brush.splice(0, brush.length, ...fields.map(toBrush));
  saplings.splice(0, saplings.length, ...toSaplings(fields));
  layouts = new WeakMap();
}
export function fieldPoint(b, across, along) {
  return {
    x: b.x + across * b.nx - along * b.nz,
    z: b.z + across * b.nz + along * b.nx,
  };
}
export function contains(b, p) {
  const x = p.x - b.x,
    z = p.z - b.z;
  if (Math.abs(x) > halfLength || Math.abs(z) > halfLength) return false;
  const a = (x * b.nx + z * b.nz) / halfWidth,
    l = (z * b.nx - x * b.nz) / halfLength;
  return a * a + l * l <= 1;
}
