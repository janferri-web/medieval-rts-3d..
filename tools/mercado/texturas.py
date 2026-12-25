"""Padroes marroquinos da banca do mercador e gravuras dos itens, desenhados por contas.
Uso: python3 tools/mercado/texturas.py   -> assets/market/*.jpg|png"""
import math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = "assets/market/"
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(8)
SS = 2  # desenha maior e reduz


def smooth(n, cells, seed=0):
    r = np.random.default_rng(seed)
    im = Image.fromarray((r.random((cells, cells)) * 255).astype("uint8"))
    im = Image.fromarray(np.tile(np.asarray(im), (3, 3))).resize((n * 3, n * 3), Image.BICUBIC).crop((n, n, 2 * n, 2 * n))
    return np.asarray(im).astype(float) / 255


def normal(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    z = np.ones_like(h)
    l = np.sqrt(dx * dx + dy * dy + 1)
    return Image.fromarray((np.stack([-dx / l, dy / l, z / l], -1) * 127.5 + 127.5).astype("uint8"))


def save(a, name, q=90):
    im = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
    im.save(OUT + name, **({"quality": q} if name.endswith("jpg") else {}))


def star(cx, cy, r, n=8, inner=.765, rot=0.0):
    return [(cx + (r if i % 2 == 0 else r * inner) * math.cos(rot + math.pi * i / n), cy + (r if i % 2 == 0 else r * inner) * math.sin(rot + math.pi * i / n)) for i in range(2 * n)]


# ------------------------------------------------------------------ azulejo zellige
def zellige():
    n = 512 * SS
    c = n // 2  # 2 x 2 estrelas
    col = Image.new("RGB", (n, n), (222, 211, 186))
    gap = Image.new("L", (n, n), 255)
    d, g = ImageDraw.Draw(col), ImageDraw.Draw(gap)
    line = 7 * SS // 2

    def piece(pts, base, jit=16):
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                q = [(x + ox, y + oy) for x, y in pts]
                if max(x for x, _ in q) < 0 or min(x for x, _ in q) > n or max(y for _, y in q) < 0 or min(y for _, y in q) > n:
                    continue
                r = np.random.default_rng(int(abs(sum(x * 3 + y * 7 for x, y in pts))) % 9999)
                v = r.integers(-jit, jit)
                d.polygon(q, fill=tuple(int(np.clip(b + v, 0, 255)) for b in base))
                g.line(q + q[:2], fill=0, width=line)
    blue, teal, saf, white, rust = (24, 66, 128), (22, 112, 112), (206, 142, 36), (232, 224, 204), (150, 56, 34)
    for i in range(2):
        for j in range(2):
            cx, cy = c * (i + .5), c * (j + .5)
            R = c * .5
            tone = blue if (i + j) % 2 == 0 else teal
            # oito petalas compridas em volta da estrela
            for k in range(8):
                a = math.pi / 4 * k
                p = [(cx + R * u * math.cos(a + w), cy + R * u * math.sin(a + w)) for u, w in ((.56, 0), (.74, -.2), (.98, 0), (.74, .2))]
                piece(p, saf if k % 2 else white)
            piece(star(cx, cy, R * .56, 8, .72), tone)
            piece(star(cx, cy, R * .27, 8, .72), white)
            piece(star(cx, cy, R * .13, 8, .72), rust)
    for i in range(2):
        for j in range(2):  # estrelinhas nos cantos
            piece(star(c * i, c * j, c * .235, 8, .72), rust)
            piece(star(c * i, c * j, c * .12, 8, .72), saf)
            for ax, ay in ((.5, 0), (0, .5)):
                piece(star(c * (i + ax), c * (j + ay), c * .1, 4, .5), blue)
    m = 512
    col = np.asarray(col.resize((m, m), Image.LANCZOS)).astype(float)
    gr = np.asarray(gap.filter(ImageFilter.GaussianBlur(1.5 * SS)).resize((m, m), Image.LANCZOS)).astype(float) / 255
    col *= (.82 + .3 * smooth(m, 24, 2))[..., None]
    col = col * gr[..., None] + np.array([92, 80, 66]) * (1 - gr[..., None])
    save(col, "zellige_cor.jpg")
    save(normal(gr * 2.2 + smooth(m, 20, 5) * .8, 1.6), "zellige_relevo.jpg", 92)


# ------------------------------------------------------------------ tapetes kilim
def kilim(name, pal, seed):
    w, h = 64, 128  # um ponto = um no do tapete
    a = np.zeros((h, w, 3))
    P = [np.array(p, float) for p in pal]
    field, dark, light, gold, alt = P
    X, Y = np.meshgrid(np.arange(w), np.arange(h))
    a[:] = field
    r = np.random.default_rng(seed)
    sx = np.abs(X - (w - 1) / 2)

    def zig(y0, hgt, per, c0, c1, c2):
        m = (Y >= y0) & (Y < y0 + hgt)
        t = np.abs((X + per // 2) % per - per / 2)
        a[m] = c0
        a[m & ((Y - y0) > hgt - 2 - t * (hgt - 3) / (per / 2))] = c1
        a[m & (np.abs((Y - y0) - (hgt - 2 - t * (hgt - 3) / (per / 2))) < 1)] = c2
        a[(Y == y0) | (Y == y0 + hgt - 1)] = dark

    def diamonds(y0, hgt, per, c0, tones):
        m = (Y >= y0) & (Y < y0 + hgt)
        a[m] = c0
        cx = (X % per) - (per - 1) / 2
        cy = (Y - y0) - (hgt - 1) / 2
        k = np.abs(cx) / (per / 2) + np.abs(cy) / (hgt / 2)
        for lim, t in zip((.95, .74, .5, .26), tones):
            a[m & (np.floor(k * hgt / 2) / (hgt / 2) < lim)] = t
        hook = m & (np.abs(cy) < 1) & (np.abs(cx) > per * .3)
        a[hook] = light
    zig(4, 9, 8, dark, gold, light)
    diamonds(14, 22, 16, field, (light, dark, alt, gold))
    zig(37, 8, 6, light, alt, dark)
    diamonds(46, 36, 32, field, (gold, dark, light, field))
    # estrela berbere no miolo dos losangos grandes
    for cx in (15.5, 47.5):
        for cy in (63.5,):
            m = (np.abs(X - cx) + np.abs(Y - cy) < 6) & ((np.abs(X - cx) < 1.2) | (np.abs(Y - cy) < 1.2) | (np.abs(np.abs(X - cx) - np.abs(Y - cy)) < .6))
            a[m] = gold
    zig(83, 8, 6, light, alt, dark)
    diamonds(92, 22, 16, field, (light, dark, alt, gold))
    zig(115, 9, 8, dark, gold, light)
    e = sx > w / 2 - 4
    a[e] = np.where(((Y // 3 + X) % 2 == 0)[e][:, None], dark, gold)
    a *= (1 + r.uniform(-.09, .09, (h, 1, 1)))  # cada fio tingido um pouco diferente
    a *= (1 + r.uniform(-.06, .06, (h, w, 1)))
    n = 8
    big = np.repeat(np.repeat(a, n, 0), n, 1)
    yy, xx = np.mgrid[0:h * n, 0:w * n]
    weave = .5 + .5 * np.sin(yy * 2 * np.pi / n + np.pi * (xx // n % 2)) * (.7 + .3 * np.cos(xx * 2 * np.pi / n))
    big *= (.74 + .34 * weave)[..., None]
    save(Image.fromarray(np.clip(big, 0, 255).astype("uint8")).resize((512, 1024), Image.LANCZOS), name + "_cor.jpg", 88)


def stripes():
    """Pano listrado do teto e das cortinas."""
    n = 256
    a = np.zeros((n, n, 3))
    red, cream, gold, teal, dark = [np.array(c, float) for c in ((138, 28, 26), (228, 208, 166), (214, 150, 50), (22, 84, 94), (52, 16, 24))]
    x = 0
    for w, c in ((56, red), (6, gold), (26, cream), (4, dark), (34, teal), (4, dark), (26, cream), (6, gold), (56, red), (10, dark), (8, gold), (10, dark), (10, red)):
        a[:, x:x + w] = c
        x += w
    yy, xx = np.mgrid[0:n, 0:n]
    a *= (.84 + .1 * np.sin(yy * np.pi / 2) + .08 * np.sin(xx * np.pi) + .16 * smooth(n, 16, 4))[..., None]
    save(a, "listras_cor.jpg", 88)


# ------------------------------------------------------------------ latao vazado das lanternas
def lantern():
    n = 512 * SS
    hole = Image.new("L", (n, n), 0)
    d = ImageDraw.Draw(hole)
    c = n // 4
    for i in range(-1, 5):
        for j in range(-1, 5):
            cx, cy = c * (i + .5), c * (j + .5)
            d.polygon(star(cx, cy, c * .3, 8, .55), fill=255)
            d.polygon(star(cx, cy, c * .13, 8, .6), fill=0)
            for k in range(8):
                a = math.pi / 4 * k + math.pi / 8
                x, y = cx + c * .41 * math.cos(a), cy + c * .41 * math.sin(a)
                r = c * .035
                d.ellipse((x - r, y - r, x + r, y + r), fill=255)
            d.polygon(star(c * i, c * j, c * .15, 4, .42), fill=255)
    m = 512
    h = np.asarray(hole.filter(ImageFilter.GaussianBlur(SS)).resize((m, m), Image.LANCZOS)).astype(float) / 255
    metal = np.array([188, 134, 62]) * (.72 + .5 * smooth(m, 60, 3))[..., None] * (.85 + .3 * smooth(m, 9, 4))[..., None]
    save(metal * (1 - h[..., None]) + np.array([60, 30, 8]) * h[..., None], "lanterna_cor.jpg")
    save(np.stack([h * 255] * 3, -1), "lanterna_luz.jpg")
    save(normal((1 - h) * 2 + smooth(m, 90, 6) * .5, 1.8), "lanterna_relevo.jpg", 92)


# ------------------------------------------------------------------ gravuras: moedas e amuleto
def coin(name, base, worn):
    m = 256
    n = m * 4
    im = Image.new("L", (n, n), 70)
    d = ImageDraw.Draw(im)
    c = n / 2
    d.ellipse((8, 8, n - 8, n - 8), fill=235)
    d.ellipse((70, 70, n - 70, n - 70), fill=80)
    for i in range(44):
        a = math.tau * i / 44
        x, y = c + c * .8 * math.cos(a), c + c * .8 * math.sin(a)
        d.ellipse((x - 15, y - 15, x + 15, y + 15), fill=200)
    if name == "moeda":  # coroa
        p = [(-.42, .24), (-.5, -.28), (-.24, .0), (0, -.44), (.24, .0), (.5, -.28), (.42, .24)]
        d.polygon([(c + x * c, c + y * c) for x, y in p], fill=215)
        d.rectangle((c - .42 * c, c + .3 * c, c + .42 * c, c + .4 * c), fill=215)
        for x, y in ((-.5, -.34), (0, -.5), (.5, -.34)):
            d.ellipse((c + x * c - 34, c + y * c - 34, c + x * c + 34, c + y * c + 34), fill=230)
    else:  # estrela em volta do furo quadrado
        d.polygon(star(c, c, c * .66, 8, .6, math.pi / 8), fill=205)
        d.ellipse((c - .33 * c, c - .33 * c, c + .33 * c, c + .33 * c), fill=95)
        d.rectangle((c - .2 * c, c - .2 * c, c + .2 * c, c + .2 * c), fill=220)
        d.rectangle((c - .14 * c, c - .14 * c, c + .14 * c, c + .14 * c), fill=0)
    h = np.asarray(im.filter(ImageFilter.GaussianBlur(7)).resize((m, m), Image.LANCZOS)).astype(float) / 255
    h = h + smooth(m, 40, 9) * worn * .35
    dirt = np.clip(1.15 - h * 1.1, 0, 1)[..., None] * worn
    tone = np.array(base) * (.75 + .4 * h)[..., None] * (.85 + .3 * smooth(m, 12, 1))[..., None]
    tone = tone * (1 - dirt * .8) + np.array([62, 92, 76] if worn > .6 else [70, 40, 12]) * dirt * .8
    save(tone, name + "_cor.jpg")
    save(normal(h, 5.5), name + "_relevo.jpg", 92)


def amulet():
    w, h = 256, 512
    base = np.array([214, 188, 134]) * (.78 + .36 * smooth(512, 14, 11)[:h, :w])[..., None]
    base *= (.95 + .1 * np.random.default_rng(2).random((h, w)))[..., None]
    n = 3
    ink = Image.new("L", (w * n, h * n), 0)
    seal = Image.new("L", (w * n, h * n), 0)
    d, s = ImageDraw.Draw(ink), ImageDraw.Draw(seal)

    def stroke(pts, r0, r1):  # pincelada que afina
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            for t in np.linspace(0, 1, 40):
                r = (r0 + (r1 - r0) * t) * n
                x, y = (x0 + (x1 - x0) * t) * n, (y0 + (y1 - y0) * t) * n
                d.ellipse((x - r, y - r * .8, x + r, y + r * .8), fill=255)
    s.rectangle((14 * n, 14 * n, 242 * n, 498 * n), outline=255, width=5 * n)
    s.rectangle((24 * n, 24 * n, 232 * n, 488 * n), outline=255, width=2 * n)
    # sinais inventados, sem escrita de verdade
    stroke([(70, 110), (186, 98)], 9, 4); stroke([(128, 66), (122, 168)], 10, 5); stroke([(118, 118), (70, 168)], 7, 2); stroke([(134, 118), (190, 166)], 7, 2)
    stroke([(76, 208), (182, 200)], 8, 4); stroke([(96, 236), (92, 292)], 8, 4); stroke([(164, 230), (166, 296)], 8, 3); stroke([(92, 262), (166, 258)], 6, 3)
    stroke([(128, 318), (84, 398)], 9, 3); stroke([(128, 330), (182, 396)], 8, 2); stroke([(98, 362), (164, 356)], 6, 3)
    for k in range(8):
        a = math.tau * k / 8
        s.line((128 * n, 440 * n, (128 + 32 * math.cos(a)) * n, (440 + 32 * math.sin(a)) * n), fill=255, width=5 * n)
    s.ellipse((92 * n, 404 * n, 164 * n, 476 * n), outline=255, width=6 * n)
    i = np.asarray(ink.resize((w, h), Image.LANCZOS)).astype(float)[..., None] / 255 * (.78 + .3 * smooth(512, 70, 7)[:h, :w])[..., None]
    r = np.asarray(seal.resize((w, h), Image.LANCZOS)).astype(float)[..., None] / 255 * (.55 + .6 * smooth(512, 50, 8)[:h, :w])[..., None]
    i, r = np.clip(i, 0, 1), np.clip(r, 0, 1)
    a = base * (1 - r) + np.array([158, 28, 20]) * r
    a = a * (1 - i) + np.array([22, 16, 16]) * i
    edge = np.minimum.reduce([np.arange(w)[None, :].repeat(h, 0), np.arange(w)[None, ::-1].repeat(h, 0), np.arange(h)[:, None].repeat(w, 1), np.arange(h)[::-1][:, None].repeat(w, 1)])
    a *= np.clip(.45 + (edge + 10 * smooth(512, 30, 3)[:h, :w]) / 26, 0, 1)[..., None]
    save(a, "amuleto_cor.jpg")


def grain():
    """Rugosidade miuda, para nada parecer plastico."""
    m = 256
    save(normal(smooth(m, 90, 1) + smooth(m, 40, 2) * .8 + smooth(m, 128, 3) * .6, 1.5), "grao_relevo.jpg", 90)


zellige()
kilim("kilim_vermelho", [(142, 32, 26), (38, 20, 24), (226, 206, 164), (212, 146, 44), (28, 78, 96)], 3)
kilim("kilim_indigo", [(28, 46, 92), (20, 18, 30), (228, 212, 176), (214, 150, 52), (158, 46, 34)], 5)
stripes()
lantern()
coin("moeda", (255, 184, 58), .25)
coin("moeda_velha", (168, 116, 54), .9)
amulet()
grain()
