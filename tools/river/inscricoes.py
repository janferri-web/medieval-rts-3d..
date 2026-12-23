"""Inscricoes gastas do templo (R3): onda, crescente aberto e tres incisoes em leque.
python3 tools/river/inscricoes.py -> assets/river/r3_inscricoes.png
R = fundura do corte, G = onde sobrou ouro. 4 x 2 quadros; cada um cobre 0,5 x 1,0 m."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H, K = 256, 512, 3
r = np.random.default_rng(4)


def noise(size, cells):
    a = Image.fromarray((r.random((cells * 2, cells)) * 255).astype(np.uint8)).resize(size, Image.BICUBIC)
    return np.asarray(a, np.float32) / 255


def line(d, pts, w):
    pts = [(x * K, y * K) for x, y in pts]
    for i in range(len(pts) - 1):
        k = w * K * (0.55 + 0.45 * np.sin(np.pi * (i + 0.7) / len(pts)))
        d.line([pts[i], pts[i + 1]], fill=255, width=max(2, int(k)))
        x, y = pts[i]
        d.ellipse([x - k / 2, y - k / 2, x + k / 2, y + k / 2], fill=255)


def wave(d, x, y, w, amp=0.13, n=1.5, a=0.0, b=1.0):
    t = np.linspace(a, b, 40)
    line(d, [(x + w * (u - 0.5), y + np.sin(u * n * 2 * np.pi) * w * amp) for u in t], w * 0.05 + 2)


def moon(d, x, y, s, turn=0.0):
    t = np.linspace(np.radians(25), np.radians(250), 40) + turn
    p = [(x + s * np.cos(u), y + s * np.sin(u)) for u in t]
    line(d, p, s * 0.2 + 2)
    return p[-1]


def fan(d, x, y, s, turn=0.0, n=3):
    for i in range(n):
        a = np.radians(-88 + 34 * i) + turn
        t = np.linspace(0.3, 1, 14)  # nao se tocam: nada de parecer seta
        line(d, [(x + s * u * np.cos(a + 0.35 * u), y + s * u * np.sin(a + 0.35 * u)) for u in t], s * 0.05 + 2)


def motif(d, x, y, s, wv=1.0, moon_on=True, fan_on=True):
    wave(d, x, y + s * 0.95, s * 2.0, a=0.0, b=0.42 * wv)
    wave(d, x, y + s * 0.95, s * 2.0, a=0.58, b=0.58 + 0.42 * wv)
    if moon_on:
        q = moon(d, x, y, s * 0.55)
        if fan_on:
            fan(d, q[0] + s * 0.1, q[1] - s * 0.08, s * 0.95)


def cell(draw, wear, gold=0.0, gaps=()):
    im = Image.new("L", (W * K, H * K))
    draw(ImageDraw.Draw(im))
    im = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.6))
    a = np.asarray(im, np.float32) / 255
    n = noise((W, H), 6) * 0.6 + noise((W, H), 24) * 0.4
    a = a * np.clip((n - wear) / 0.16, 0, 1)
    yy = np.arange(H)[:, None] / H
    for y, w in gaps:  # falhas inteiras da pedra
        a = a * np.clip((np.abs(yy + (n - 0.5) * 0.12 - y) - w) / 0.03, 0, 1)
    e = np.minimum(np.minimum(np.arange(W), W - 1 - np.arange(W))[None, :], np.minimum(np.arange(H), H - 1 - np.arange(H))[:, None])
    a = a * np.clip(e / 10, 0, 1)
    g = np.clip((noise((W, H), 9) - 1 + gold) / 0.12, 0, 1) if gold else a * 0
    return np.dstack([a, a * g, a * 0])


def band(d):
    y = 34
    for i in range(9):
        x = 128 + [-6, 8, 0][i % 3]
        [lambda: wave(d, x, y, 92), lambda: moon(d, x, y, 19, i * 1.1), lambda: fan(d, x - 12, y + 18, 40), lambda: wave(d, x, y, 60, 0.2, 1.0)][i % 4]()
        y += 52


def lines(d):
    for x, y0, y1 in [(82, 70, 440), (176, 130, 330)]:
        y = y0
        i = 0
        while y < y1:
            [lambda: moon(d, x, y, 13, 2.0), lambda: wave(d, x, y, 46), lambda: fan(d, x - 8, y + 12, 26, 0, 2)][i % 3]()
            y += 38
            i += 1


cells = [
    cell(band, 0.42, 0, [(0.84, 0.05)]),
    cell(lines, 0.36),
    cell(lambda d: motif(d, 128, 250, 100, fan_on=False), 0.2, 0.62),
    cell(lambda d: motif(d, 112, 270, 105), 0.1, 0.5),
    cell(lambda d: (wave(d, 128, 180, 210), wave(d, 128, 235, 210, b=0.6)), 0.3),
    cell(lambda d: motif(d, 128, 250, 105, 0.7), 0.4),
    cell(lambda d: (wave(d, 128, 256, 230), moon(d, 128, 180, 40, 0.6)), 0.38),
    cell(lambda d: None, 0.5),
]
out = np.vstack([np.hstack(cells[:4]), np.hstack(cells[4:])])
Image.fromarray((out.clip(0, 1) * 255).astype(np.uint8)).save("assets/river/r3_inscricoes.png")
