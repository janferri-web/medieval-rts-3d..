"""Desenhos originais da K1 (PIL): python3 arte.py <pasta>"""
import math, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1]
R = random.Random(11)
N = np.random.default_rng(11)


def cloud(w, h, cell, seed=0):
    """Manchas suaves 0..1"""
    g = np.random.default_rng(seed)
    a = np.zeros((h, w))
    k = 1.0
    for i in range(4):
        c = max(2, cell >> i)
        t = Image.fromarray((g.random((h // c + 2, w // c + 2)) * 255).astype("uint8")).resize((w, h), 3)
        a += np.asarray(t) / 255 * k
        k *= 0.55
    return (a - a.min()) / (a.max() - a.min())


def paper(w, h, base=(206, 191, 157), seed=1):
    a = np.array(base, float)[None, None] * (0.86 + 0.2 * cloud(w, h, 160, seed))[..., None]
    y, x = np.mgrid[0:h, 0:w]
    e = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / min(w, h)
    a *= (0.8 + 0.2 * np.clip(e / 0.12, 0, 1))[..., None]
    a += N.normal(0, 3, (h, w, 1))
    return Image.fromarray(a.clip(0, 255).astype("uint8"))


def stroke(d, pts, w, col, shake=1.0, taper=True):
    """Pincelada: grossa no meio, tremida."""
    out = []
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        n = max(2, int(math.dist(a, b) / 3))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n)]
    ph = R.uniform(0, 6)
    for i, (x, y) in enumerate(out):
        t = i / max(1, len(out) - 1)
        r = w / 2 * ((0.45 + 0.55 * math.sin(math.pi * min(1, t * 1.1 + 0.05))) if taper else 1) * (1 + 0.15 * math.sin(i * 0.21 + ph))
        x += shake * math.sin(i * 0.09 + ph)
        y += shake * math.cos(i * 0.07 + ph)
        d.ellipse((x - r, y - r, x + r, y + r), fill=col)


def curve(f, n=40, a=0.0, b=1.0):
    return [f(a + (b - a) * i / n) for i in range(n + 1)]


def scribbles(d, x0, x1, y0, rows, gap, col):
    """Linhas de escrita ilegivel."""
    for r in range(rows):
        x, y = x0, y0 + r * gap
        end = x1 - R.uniform(0, (x1 - x0) * 0.25)
        while x < end:
            for k in range(R.randint(2, 4)):
                stroke(d, [(x, y + R.uniform(-gap * .28, gap * .1)), (x + R.uniform(3, 11), y + R.uniform(-gap * .1, gap * .28))], 3, col, 0.3)
                x += R.uniform(5, 10)
            x += 9


INK = (43, 36, 31)


def notebook():
    W, H = 720, 1024
    im = paper(W, H, seed=3)
    d = ImageDraw.Draw(im)
    for k, a in ((0, 1.0), (1, 0.72), (2, 0.45)):  # onda que se enrola
        cx, cy = 330 + k * 30, 330 + k * 26
        stroke(d, curve(lambda t: (cx + math.cos(t) * (150 * a) * (1 - t / 9), cy + math.sin(t) * 130 * a * (1 - t / 9)), 60, 2.6, 7.2), 12 - 2 * k, INK, 1.5)
    for k in range(3):
        stroke(d, curve(lambda t: (90 + t * 540, 480 + k * 34 + 14 * math.sin(t * 13 + k)), 50), 7, INK)
    scribbles(d, 90, 630, 640, 7, 46, (70, 58, 48))
    im.save(OUT + "/caderno_e.png")
    im = paper(W, H, seed=4)
    d = ImageDraw.Draw(im)
    # terra rachada
    stroke(d, [(90, 170), (640, 150)], 8, INK)
    for x in (170, 290, 390, 520):
        q = [(x, 160)]
        for k in range(5):
            q.append((q[-1][0] + R.uniform(-34, 34), q[-1][1] + R.uniform(28, 52)))
        stroke(d, q, 9, INK, 0.8)
        p = q[2]
        stroke(d, [p, (p[0] + R.choice((-1, 1)) * 60, p[1] + 34)], 6, INK, 0.8)
    # galho por terminar: as folhas param no meio
    br = curve(lambda t: (110 + 480 * t, 760 - 190 * t + 40 * math.sin(t * 5)), 40)
    stroke(d, br, 10, INK)
    for i in range(3, 22, 3):
        x, y = br[i]
        for s in (-1, 1):
            stroke(d, curve(lambda t: (x + 52 * t + 8, y + s * 44 * math.sin(t * 1.5)), 10), 11, INK, 0.5)
    for i in range(24, 38, 5):  # so o risco leve do que faltou
        x, y = br[i]
        stroke(d, [(x, y), (x + 40, y - 34)], 2, (120, 104, 84), 0.4)
    scribbles(d, 90, 620, 880, 2, 46, (70, 58, 48))
    im.save(OUT + "/caderno_d.png")


def child():
    W, H = 1024, 716
    im = paper(W, H, (212, 200, 170), 6)
    d = ImageDraw.Draw(im)
    red, blue, ink = (118, 46, 48), (58, 80, 122), (60, 46, 36)
    stroke(d, [(80, 610), (940, 590)], 8, ink, 3, False)
    def kid(x, y, s, sash, side):
        stroke(d, curve(lambda t: (x + 46 * s * math.cos(t), y + 46 * s * math.sin(t)), 40, 0, 6.6), 9, ink, 2, False)
        stroke(d, [(x, y - 48 * s), (x + 4, y - 84 * s)], 11, ink, 1, False)
        for q in (-15, 15):
            d.ellipse((x + q * s - 5, y - 8, x + q * s + 5, y + 4), fill=ink)
        stroke(d, curve(lambda t: (x + 20 * s * math.cos(t), y + 14 * s + 10 * s * math.sin(t)), 14, 0.3, 2.8), 6, ink, 1, False)
        w = 60 * s
        stroke(d, [(x - 22 * s, y + 50 * s), (x - w, y + 210 * s), (x + w, y + 210 * s), (x + 22 * s, y + 50 * s)], 9, ink, 3, False)
        stroke(d, [(x - w * .75, y + 140 * s), (x + w * .75, y + 138 * s)], 22, sash, 2, False)
        for q in (-26, 26):
            stroke(d, [(x + q * s, y + 212 * s), (x + q * s * 1.2, 600)], 9, ink, 2, False)
        hx, hy = x + side * 120 * s, y + 110 * s
        stroke(d, [(x + side * 34 * s, y + 84 * s), (hx, hy)], 9, ink, 2, False)
        stroke(d, [(hx - side * 10, hy + 30), (hx + side * 60 * s, hy - 170 * s)], 13, (134, 98, 60), 2, False)
        stroke(d, [(hx - side * 6, hy + 18), (hx + side * 8, hy - 20)], 20, sash, 1, False)
    kid(360, 200, 1.12, red, -1)
    kid(660, 330, 0.78, blue, 1)
    stroke(d, [(400, 330), (510, 400), (620, 410)], 9, ink, 2, False)  # maos dadas
    stroke(d, curve(lambda t: (850 + 48 * math.cos(t), 120 + 48 * math.sin(t)), 40, 0, 6.5), 9, red, 2, False)
    for k in range(8):
        a = k * math.pi / 4
        stroke(d, [(850 + 66 * math.cos(a), 120 + 66 * math.sin(a)), (850 + 94 * math.cos(a), 120 + 94 * math.sin(a))], 8, red, 1, False)
    a = np.asarray(im).astype(float)  # vincos da dobra
    for x in (W // 2,):
        a[:, x - 2:x + 1] *= 0.82
        a[:, x + 1:x + 4] *= 1.08
    a[H // 2 - 2:H // 2 + 1] *= 0.85
    Image.fromarray(a.clip(0, 255).astype("uint8")).save(OUT + "/infancia.png")


def rug():
    W, H = 1408, 1152
    wine, dark, indigo, sand = (104, 47, 50), (44, 36, 38), (54, 70, 98), (158, 138, 104)
    im = Image.new("RGB", (W, H), wine)
    d = ImageDraw.Draw(im)
    def frame(m, col):
        d.rectangle((m, m, W - m, H - m), fill=col)
    frame(0, dark); frame(34, sand); frame(44, indigo); frame(132, sand); frame(142, dark); frame(158, wine)
    s = 44  # losangos na barra
    for i in range(33):
        for y in (88, H - 88):
            x = (i + 0.5) * W / 32
            if 70 < x < W - 70:
                d.polygon([(x - 20, y), (x, y - 26), (x + 20, y), (x, y + 26)], fill=sand if i % 2 else wine)
    for i in range(27):
        for x in (88, W - 88):
            y = (i + 0.5) * H / 26
            if 120 < y < H - 120:
                d.polygon([(x, y - 20), (x - 26, y), (x, y + 20), (x + 26, y)], fill=sand if i % 2 else wine)
    cx, cy = W // 2, H // 2
    for k, col in ((1.0, dark), (0.93, indigo), (0.72, sand), (0.68, wine), (0.38, dark), (0.33, indigo), (0.13, sand)):
        q = []
        for i in range(48):  # losango em degraus, como tecido
            t = i / 12
            a, f = int(t), t - int(t)
            c = [(1, 0), (0, 1), (-1, 0), (0, -1)]
            p, r = c[a], c[(a + 1) % 4]
            n = round(f * 6) / 6
            q.append((cx + 440 * k * (p[0] * (1 - n) + r[0] * n), cy + 330 * k * (p[1] * (1 - n) + r[1] * n)))
            m = min(1.0, round(f * 6 + 1) / 6)
        d.polygon(q, fill=col)
    a = np.asarray(im).astype(float)
    y, x = np.mgrid[0:H, 0:W]
    a *= (0.88 + 0.12 * np.sin(y * 1.05) * np.sin(x * 0.52))[..., None]
    a *= (0.82 + 0.3 * cloud(W, H, 90, 8))[..., None]
    a *= (0.94 + 0.12 * N.random((H, 1, 1)))
    worn = np.exp(-(((x - W * .5) / 420) ** 2 + ((y - H * .5) / 190) ** 2)) * cloud(W, H, 60, 9)
    k = np.clip(worn * 1.0, 0, 0.55)[..., None]  # gasto onde os pes ficavam
    a = a * (1 - k) + np.array([140, 122, 96]) * k * (0.9 + 0.2 * N.random((H, W, 1)))
    Image.fromarray(a.clip(0, 255).astype("uint8")).resize((1024, 838)).save(OUT + "/tapete.png")


def grid():
    W = 1024
    y, x = np.mgrid[0:W, 0:W]
    v = 0.5 + 0.5 * np.sin(x * 0.06 + 3 * cloud(W, W, 300, 12) * 6)
    n = np.asarray(Image.fromarray((N.random((W // 60 + 2, W)) * 255).astype("uint8")).resize((W, W), 2)) / 255
    a = np.array([188, 148, 96.0])[None, None] * (0.84 + 0.1 * v + 0.12 * n)[..., None]
    im = Image.fromarray(a.clip(0, 255).astype("uint8"))
    d = ImageDraw.Draw(im)
    k = W / 0.454  # px por metro
    m = (0.454 / 2 - 0.2) * k
    st = 0.05 * k
    for i in range(9):
        p = m + i * st
        d.line((p, m, p, W - m), fill=(38, 29, 24), width=5)
        d.line((m, p, W - m, p), fill=(38, 29, 24), width=5)
    for i in (2, 4, 6):
        for j in (2, 4, 6):
            px, py = m + i * st, m + j * st
            d.ellipse((px - 10, py - 10, px + 10, py + 10), fill=(38, 29, 24))
    im.save(OUT + "/grade.png")


def spines():
    for name, base in (("espada", (38, 40, 44)), ("onda", (46, 59, 84)), ("pedra", (84, 56, 42))):
        a = np.array(base, float)[None, None] * (0.8 + 0.4 * cloud(256, 256, 40, len(name)))[..., None]
        im = Image.fromarray(a.clip(0, 255).astype("uint8"))
        d = ImageDraw.Draw(im)
        g = (196, 160, 98)
        stroke(d, curve(lambda t: (128 + 112 * math.cos(t), 128 + 112 * math.sin(t)), 80, 0, 6.3), 9, g, 0, False)
        if name == "espada":
            stroke(d, [(76, 186), (184, 66)], 15, g, 0, False)
            stroke(d, [(84, 142), (122, 180)], 12, g, 0, False)
        elif name == "onda":
            for k in range(3):
                stroke(d, curve(lambda t: (52 + 152 * t, 96 + k * 34 + 15 * math.sin(t * 12.5)), 40), 12, g, 0, False)
        else:
            stroke(d, [(62, 172), (92, 92), (142, 72), (194, 118), (190, 174), (62, 172)], 12, g, 0, False)
            stroke(d, [(142, 74), (124, 122), (146, 172)], 8, g, 0, False)
        im.save(OUT + "/lombada_%s.png" % name)


notebook(); child(); rug(); grid(); spines()
