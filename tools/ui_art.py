"""Fundo e lua pintada do inventario (desenho proprio, gerado aqui). Precisa de numpy e pillow.
Uso: python3 tools/ui_art.py"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

OUT = Path(__file__).resolve().parents[1] / "assets/ui"
R = np.random.default_rng(11)


def noise(h, w, cell):
    a = R.random((h // cell + 3, w // cell + 3)) * 255
    im = Image.fromarray(a.astype(np.uint8)).resize((w + cell * 2, h + cell * 2), Image.BICUBIC)
    return np.asarray(im)[:h, :w] / 255.0


# laca escura com nuvens de tinta e ondas (seigaiha) quase apagadas
W, H = 1600, 720
y, x = np.mgrid[0:H, 0:W].astype(float)
ink = noise(H, W, 260) * .5 + noise(H, W, 90) * .3 + noise(H, W, 24) * .2
base = 0.045 + 0.05 * ink
rgb = np.stack([base * .55, base * .85, base * 1.6], 2)
wave = np.zeros((H, W))
r = 46.0
for row in range(int(H / (r / 2)) + 3):  # cada fila cobre a de cima
    cx = np.round((x - (row % 2) * r) / (2 * r)) * 2 * r + (row % 2) * r
    cy = row * r / 2
    d = np.hypot(x - cx, y - cy)
    inside = (d < r) & (y <= cy)
    ring = np.clip(1.6 - np.abs((d % (r / 3.2)) - 1.5), 0, 1)
    wave = np.where(inside, ring, wave)
k = np.clip((y / H - .35) / .65, 0, 1) ** 1.5
rgb += (wave * k * .06)[..., None] * np.array([.5, .85, 1.7])
v = np.clip(1.12 - (((x / W - .5) * 1.5) ** 2 + ((y / H - .5) * 1.5) ** 2) * .85, .25, 1)
rgb = rgb * v[..., None] + (R.random((H, W, 1)) - .5) * .012
Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(OUT / "fundo.jpg", quality=90)

# lua azul a pincel seco
N = 640
y, x = np.mgrid[0:N, 0:N].astype(float) - N / 2
d, a = np.hypot(x, y), np.arctan2(y, x)
edge = 268 + 9 * np.sin(a * 3 + 1) + (noise(N, N, 34) - .5) * 16 + (noise(N, N, 7) - .5) * 7
body = np.clip((edge - d) / 5, 0, 1)
streak = np.asarray(Image.fromarray((R.random((N, N)) * 255).astype(np.uint8)).resize((N * 9, N), Image.BICUBIC).crop((0, 0, N, N)).rotate(-14, Image.BICUBIC, fillcolor=128)) / 255.0
dry = np.clip((streak - .3) * 3.2 + (1 - d / 268) * 1.1, 0, 1)
alpha = body * (.35 + .65 * dry) * (.72 + .28 * noise(N, N, 60))
tone = .75 + .25 * noise(N, N, 80)
im = np.dstack([.05 * tone, .13 * tone, .38 * tone, alpha * .9])
Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8), "RGBA").save(OUT / "lua.png", optimize=True)
