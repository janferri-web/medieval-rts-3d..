export const cloth = ["#243896", "#b04e1a", "#8b1439"],
  trim = ["#ffd56d", "#fff4d1", "#ebf3ff"];
export function banner(i) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 336;
  const g = c.getContext("2d");
  g.scale(2, 2);
  const path = [
    "M1 1H127V133L64 167L1 133Z",
    "M1 1H127V149H1Z",
    "M1 1H127V167L64 129L1 167Z",
  ][i];
  const outline = new Path2D(path);
  g.clip(outline);
  const fill = g.createLinearGradient(0, 0, 128, 0);
  [0, 0.23, 0.45, 0.79, 1].forEach((x, j) =>
    fill.addColorStop(
      x,
      j % 2 ? cloth[i] : ["#121747", "#812906", "#500520"][i],
    ),
  );
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 168);
  g.strokeStyle = g.fillStyle = trim[i];
  g.lineWidth = 7;
  g.stroke(outline);
  g.lineWidth = 1;
  g.save();
  g.translate(7, 6);
  g.scale(0.89, 0.91);
  g.stroke(outline);
  g.restore();
  g.translate(64, 73);
  if (!i) {
    for (let n = 0; n < 8; n++) {
      g.fill(new Path2D("M0 -49L8 -22L0 -17L-8 -22Z"));
      g.rotate(Math.PI / 4);
    }
    g.beginPath();
    g.arc(0, 0, 15, 0, Math.PI * 2);
    g.fill();
  } else if (i === 1) {
    for (const s of [-1, 1]) {
      g.save();
      g.scale(s, 1);
      g.fill(new Path2D("M4 -50L43 0L4 50V28L24 0L4 -28Z M4 -15L14 0L4 15Z"));
      g.restore();
    }
    g.fillRect(-55, 46, 110, 4);
  } else {
    for (const s of [-1, 1]) {
      g.save();
      g.scale(s, 1);
      g.fill(
        new Path2D(
          "M4 33L4 -9L51 -39Q51 -18 15 -7L48 -17Q44 -2 16 4L40 0Q37 12 15 15L29 14L6 34Z",
        ),
      );
      g.restore();
    }
  }
  return c;
}
export const flags = [0, 1, 2].map(banner);
export const crests = flags.map(
  (c) => '<img class="insignia" alt="" src="' + c.toDataURL() + '">',
);
