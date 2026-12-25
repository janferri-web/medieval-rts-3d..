"""Transforma cena.png no retrato pintado: python3 pintura.py <pasta>"""
import sys
import numpy as np
from PIL import Image, ImageFilter
D = sys.argv[1]
im = Image.open(D + "/cena.png").convert("RGB").filter(ImageFilter.MedianFilter(5))
W, H = im.size
B = 24
a = np.pad(np.asarray(im).astype(float) / 255, ((B, B), (B, B), (0, 0)), "edge")
rng = np.random.default_rng(5)


def blur(x, r):
    """Media numa janela de 2r+1, por soma acumulada."""
    k = 2 * r + 1
    q = np.pad(x, ((r + 1, r), (r + 1, r), (0, 0)), "edge").cumsum(0).cumsum(1)
    return (q[k:, k:] - q[:-k, k:] - q[k:, :-k] + q[:-k, :-k]) / k ** 2


# pinceladas: quadrante mais calmo de cada vizinhanca
def strokes(a, r):
    m, s = blur(a, r), blur(a * a, r)
    var = (s - m * m).sum(2)
    best, low = None, None
    for dy in (-r, r):
        for dx in (-r, r):
            mm, vv = np.roll(m, (dy, dx), (0, 1)), np.roll(var, (dy, dx), (0, 1))
            if best is None:
                best, low = mm.copy(), vv.copy()
            else:
                k = vv < low
                best[k], low[k] = mm[k], vv[k]
    return best


p = strokes(strokes(a, 4), 2)[B:-B, B:-B]
g = p @ np.array([0.3, 0.59, 0.11])
lo, hi = np.percentile(g, 1), np.percentile(g, 99.3)
t = ((g - lo) / (hi - lo)).clip(0, 1)[..., None]
ramp = np.array([[34, 25, 20], [92, 66, 44], [158, 124, 82], [214, 190, 148]]) / 255
x = t[..., 0] * 3
i = np.minimum(x.astype(int), 2)
f = (x - i)[..., None]
sep = ramp[i] * (1 - f) + ramp[i + 1] * f
sat = p.max(2) - p.min(2)
blue = np.clip((p[..., 2] - p[..., 0]) * 7, 0, 1)[..., None]
wine = np.clip((p[..., 0] - p[..., 1] * 1.75 - 0.05) * 6, 0, 1)[..., None]
skin = np.clip((p[..., 0] - p[..., 2] - 0.3) * 5, 0, 1)[..., None] * np.clip((t - 0.55) * 4, 0, 1)
out = sep * 0.8 + p * 0.2
out = out * (1 - 0.1 * skin)
out = out * (1 - blue * 0.9) + (np.array([52, 78, 138]) / 255 * (0.55 + 0.9 * t)) * blue * 0.9
out = out * (1 - wine * 0.65) + (np.array([122, 44, 50]) / 255 * (0.5 + 0.9 * t)) * wine * 0.65
# cerdas do pincel e tela
n = Image.fromarray((rng.random((H, W // 14 + 1)) * 255).astype("uint8")).resize((W, H), 3)
out *= 0.95 + 0.1 * (np.asarray(n) / 255)[..., None]
yy, xx = np.mgrid[0:H, 0:W]
out *= (1 + 0.03 * np.sin(yy * 1.6) * np.sin(xx * 1.6))[..., None]
e = np.hypot((xx - W / 2) / (W * 0.62), (yy - H / 2) / (H * 0.66))
out *= (1 - 0.4 * np.clip(e - 0.55, 0, 1))[..., None]
Image.fromarray((out * 255).clip(0, 255).astype("uint8")).save(D + "/retrato.jpg", quality=93)
