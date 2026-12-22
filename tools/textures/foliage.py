"""Desenha a folhagem do mapa (galho de abeto, galho de larico, capim) com
transparencia: assets/textures/map/foliage.png (2 x 2 quadros de 512)."""
import math, random, sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
S = 1024  # desenha em dobro e reduz (bordas suaves)
random.seed(4)

def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c) + (255,)

def bough(cols, stem, length, density):
    """Cortina de galhos pendentes: cheia em cima, pontas soltas embaixo."""
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    tips = []
    for i in range(9):
        x0 = S * (0.5 + (i - 4) * 0.075); x1 = S * (0.06 + i * 0.11) + random.uniform(-22, 22)
        tips.append((x0, x1, S * random.uniform(0.8, 0.98)))
    random.shuffle(tips)
    for n, (x0, x1, y1) in enumerate(tips):
        base = 0.55 + 0.5 * n / 8  # os de tras mais escuros
        pts = []
        for k in range(41):
            t = k / 40
            pts.append((x0 + (x1 - x0) * (t ** 0.8), y1 * (t ** 1.1)))
        for k in range(40):
            d.line([pts[k], pts[k + 1]], fill=shade(stem, base), width=int(9 - 6 * k / 40))
        for k in range(1, 41):
            t = k / 40
            x, y = pts[k]
            dx = pts[k][0] - pts[k - 1][0]; dy = pts[k][1] - pts[k - 1][1]
            a = math.atan2(dy, dx)
            spread = length * (0.45 + 0.75 * math.sin(math.pi * min(t * 1.05, 1)))
            for s in (-1, 1):
                for r in range(density):
                    b = a + s * random.uniform(0.35, 1.15)
                    L = spread * random.uniform(0.6, 1.15)
                    c = random.choice(cols); k2 = base * random.uniform(0.75, 1.25) * (0.75 + 0.4 * t)
                    x2 = x + math.cos(b) * L; y2 = y + math.sin(b) * L
                    d.line([(x, y), (x2, y2)], fill=shade(c, k2), width=random.choice((4, 5, 6)))
    return im

def grass(cols, n):
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(n):
        x = S * (0.5 + random.gauss(0, 0.15)); h = S * random.uniform(0.35, 0.95) * (1 - abs(x / S - 0.5) * 0.9)
        lean = (x / S - 0.5) * S * 0.7 + random.uniform(-110, 110); w = random.uniform(9, 17)
        c = random.choice(cols); k0 = 0.5 + 0.6 * i / n
        L, R = [], []
        for k in range(13):
            t = k / 12
            cx = x + lean * t * t; cy = S - h * t; ww = w * (1 - t ** 1.6)
            L.append((cx - ww, cy)); R.append((cx + ww, cy))
        for k in range(12):
            d.polygon([L[k], L[k + 1], R[k + 1], R[k]], fill=shade(c, k0 * (0.55 + 0.6 * k / 12)))
    return im

def blur(a, r):
    for ax in (0, 1):
        p = np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)]).cumsum(ax, dtype=np.float64)
        n = a.shape[ax]
        a = (np.take(p, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(p, range(0, n), ax)) / (2 * r + 1)
    return a

def bleed(im):
    """Espalha a cor para fora do recorte (sem borda preta nos mipmaps)."""
    a = np.asarray(im).astype(np.float32); rgb = a[..., :3] * (a[..., 3:] / 255); w = a[..., 3] / 255
    out = a[..., :3].copy(); acc = rgb.copy(); ww = w.copy(); filled = w > 0.02
    for r in (2, 4, 8, 16, 32, 64):
        A = np.stack([blur(acc[..., i], r) for i in range(3)], -1)
        W = blur(ww, r)
        ok = (~filled) & (W > 1e-4); out[ok] = (A[ok] / W[ok][:, None]); filled |= ok
    out[~filled] = rgb.sum((0, 1)) / max(w.sum(), 1)
    return Image.fromarray(np.dstack([out, a[..., 3]]).clip(0, 255).astype(np.uint8), "RGBA")

fir = bough([(44, 66, 40), (56, 80, 44), (36, 56, 38), (70, 92, 50)], (62, 46, 32), 88, 4)
larch = bough([(150, 98, 34), (172, 120, 44), (128, 80, 30), (184, 138, 60)], (84, 60, 40), 66, 4)
g1 = grass([(84, 98, 46), (102, 112, 52), (70, 84, 40), (128, 122, 66)], 46)
g2 = grass([(150, 128, 76), (168, 146, 92), (122, 108, 62), (106, 108, 54)], 40)
at = Image.new("RGBA", (S, S))
for i, im in enumerate((fir, larch, g1, g2)):
    at.paste(bleed(im.resize((S // 2, S // 2), Image.LANCZOS)), (i % 2 * S // 2, i // 2 * S // 2))
at.save(sys.argv[1])
