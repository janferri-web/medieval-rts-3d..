"""Cenario do inventario (desenho proprio, gerado aqui): lua, nevoa e montanhas,
do alto da tela ate a linha da agua. O reflexo e feito no shader.
Uso: python3 tools/ui_art.py   (numpy e pillow)"""
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "assets/ui"
R = np.random.default_rng(5)
P = 860  # pixels por altura de tela
X0, X1, WATER = -1.62, 1.08, 0.74  # iguais aos do shader em scripts/inventory.gd
W, H = int((X1 - X0) * P), int(WATER * P)


def noise(h, w, cy, cx):
    a = (R.random((h // cy + 4, w // cx + 4)) * 255).astype(np.uint8)
    im = Image.fromarray(a).resize(((w // cx + 4) * cx, (h // cy + 4) * cy), Image.BICUBIC)
    return np.asarray(im)[:h, :w] / 255.0


def fbm(h, w, cy, cx, n=4):
    out, amp, tot = 0, 1.0, 0
    for _ in range(n):
        out = out + noise(h, w, max(cy, 2), max(cx, 2)) * amp
        tot += amp
        amp *= .5
        cy, cx = cy // 2, cx // 2
    return out / tot


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


py, px = np.mgrid[0:H, 0:W].astype(float)
x, y = px / P + X0, py / P
d = np.hypot(x, y - .37)
sky = np.array([.008, .013, .03]) + step(.0, WATER, y)[..., None] * np.array([.016, .036, .085])
sky += np.exp(-(d / .55) ** 2)[..., None] * np.array([.035, .075, .165])
stars = (R.random((H, W)) > .9996) * R.random((H, W)) * step(.75, .3, y) * step(.4, .7, d)
sky += stars[..., None] * np.array([.5, .6, .8])

# lua grande, baixa e gasta
RAD = .255
disc = step(RAD + .0015, RAD - .0015, d)
sea = step(.42, .66, fbm(H, W, 150, 150, 5))
limb = np.sqrt(np.clip(1 - (d / RAD) ** 2, 0, 1))
lit = (.62 - .27 * sea + .07 * fbm(H, W, 20, 20)) * (.55 + .45 * limb) * (.72 + .28 * step(-.3, .3, .37 - y - x * .6))
sky = sky * (1 - disc[..., None]) + disc[..., None] * lit[..., None] * np.array([.56, .7, .98]) * 1.2
sky += (np.exp(-np.clip(d - RAD, 0, 9) / .05) * (1 - disc))[..., None] * np.array([.04, .075, .15])

# nuvens finas atravessando a lua
cl = step(.5, .8, fbm(H, W, 46, 620, 5)) * step(.08, .3, y) * .5
cc = np.array([.012, .02, .045]) + np.exp(-(d / .34) ** 2)[..., None] * np.array([.07, .11, .2])
sky = sky * (1 - cl[..., None]) + cc * cl[..., None]

# montanhas em camadas, com nevoa entre elas
def ridge(base, amp, cell, seed):
    r = np.random.default_rng(seed)
    out, a, c = np.zeros(W), amp, cell
    for _ in range(7):
        k = r.random(int(W / c) + 4)
        t = np.arange(W) / c
        i = t.astype(int)
        f = t - i
        out += (k[i] * (1 - f) + k[i + 1] * f - .5) * a
        a *= .5
        c = max(c / 2, 2)
    return base - out


for base, amp, cell, seed, col, mist in [(.585, .2, 330, 3, (.022, .042, .09), .9), (.645, .13, 210, 8, (.012, .024, .054), .8), (.7, .055, 160, 21, (.004, .008, .018), .35)]:
    top = ridge(base, amp, cell, seed)
    if seed == 21:  # pinheiros na margem
        r = np.random.default_rng(4)
        for _ in range(260):
            c, h = int(r.integers(0, W)), r.uniform(.02, .075) * P
            w = h * .24
            i = np.arange(max(0, int(c - w)), min(W, int(c + w)))
            f = 1 - np.abs(i - c) / w
            saw = f + .16 * ((f * 7) % 1 - .5)
            top[i] = np.minimum(top[i], base + .012 - np.clip(saw, 0, 1) * h / P)
    m = step(-.0012, .0012, y - top[None, :])
    depth = np.clip((y - top[None, :]) / .12, 0, 1)
    c = np.array(col) + (depth * mist * (.6 + .6 * fbm(H, W, 60, 400)))[..., None] * np.array([.03, .058, .115]) * (.45 + np.exp(-(x / .6) ** 2))[..., None]
    sky = sky * (1 - m[..., None]) + c * m[..., None]
low = np.exp(-((WATER - y) / .035) ** 2) * (.5 + .7 * fbm(H, W, 40, 300)) * np.exp(-(x / .75) ** 2)
sky += low[..., None] * np.array([.04, .075, .14])
sky += (R.random((H, W, 1)) - .5) * .008
Image.fromarray((np.clip(sky, 0, 1) * 255).astype(np.uint8)).save(OUT / "noite.jpg", quality=93)

# ruido que se repete: ondas e nevoa
N = 256
f = np.fft.fftfreq(N) * N
k = np.hypot(*np.meshgrid(f, f))
k[0, 0] = 1
spec = np.fft.fft2(R.standard_normal((N, N))) * (k > 1) / k ** 1.5
n = np.real(np.fft.ifft2(spec))
n = (n - n.min()) / (n.max() - n.min())
Image.fromarray((n * 255).astype(np.uint8)).save(OUT / "ruido.png")
