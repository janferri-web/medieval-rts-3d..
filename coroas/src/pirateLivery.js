// Estampa do tabardo e do escudo existente. Também identifica o portador da
// carga sobre a barra de vida, sem acrescentar objetos ao esqueleto 3D.
export function blackFlag() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d");
  c.fillStyle = "#131620";
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = "#a6222b";
  c.fillRect(0, 0, 128, 11);
  c.fillRect(0, 117, 128, 11);
  function dot(x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  const bone = "#fff1d3";
  c.strokeStyle = bone;
  c.lineWidth = 8;
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(64 - 40 * side, 73);
    c.lineTo(64 + 40 * side, 103);
    c.stroke();
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        dot(64 + 40 * x, 88 + 15 * x * side + y * 4, 5, bone);
  }
  dot(64, 43, 27, bone);
  for (const i of [-1, 0, 1]) c.fillRect(61 + 8 * i, 62, 6, 12);
  for (const i of [-1, 1]) dot(64 + i * 11, 45, 8, "#171720");
  dot(64, 56, 4, "#171720");
  return canvas;
}
