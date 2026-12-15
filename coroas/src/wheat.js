import * as T from "three";

// Uma única malha compartilhada por todas as lavouras e miniaturas.
export function wheat() {
  let seed = 72;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const points = [],
    colors = [],
    color = new T.Color();
  function triangle(a, b, c) {
    points.push(...a, ...b, ...c);
    for (let j = 0; j < 3; j++) colors.push(color.r, color.g, color.b);
  }
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const ripe = random() > 0.25;
      for (let u = -3; u <= 3; u++)
        for (let v = -3; v <= 3; v++) {
          const x = i * 2.92 + u * 0.345 + random() * 0.12,
            z = j * 2.92 + v * 0.345 + random() * 0.12;
          const h = 0.83 + random() * 0.32 + (ripe ? 0.23 : 0),
            bend = random() * 0.19;
          const tip = [x + bend, h, z],
            top = [x + bend + 0.1, h + 0.34, z + 0.08];
          color.setHex(ripe ? 0x989431 : 0x639044);
          triangle([x - 0.17, 0.12, z], [x + 0.17, 0.12, z], tip);
          triangle([x, 0.12, z - 0.15], [x, 0.12, z + 0.15], [x - bend, h, z]);
          color.setHex(
            ripe ? (random() > 0.5 ? 0xfac659 : 0xe7a731) : 0xbfd151,
          );
          triangle(
            [x + bend - 0.12, h - 0.1, z],
            [x + bend + 0.12, h - 0.1, z],
            top,
          );
          triangle(
            [x + bend, h - 0.1, z - 0.11],
            [x + bend, h - 0.1, z + 0.11],
            top,
          );
        }
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mat = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  });
  return () => new T.Mesh(geometry, mat);
}
