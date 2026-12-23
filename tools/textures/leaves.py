"""Folhagem do Vale das Pedras Altas: copa de carvalho, urze florida, juncos e
hera: assets/textures/map/leaves.png (2 x 2 quadros de 512). Uso: leaves.py <saida>"""
import math, random, sys, os
sys.argv, out = ["foliage.py", os.devnull + ".png"], sys.argv[1]
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "foliage.py")).read().split("\nfir = bough")[0]
exec(src)
random.seed(9)

def leaf(d, x, y, a, L, w, c):
    p = []
    for k in range(9):
        t = k / 8; r = w * math.sin(math.pi * t) ** 0.7 * (1 + 0.25 * math.sin(t * 18))
        p.append((t * L, r))
    p += [(q, -r) for q, r in reversed(p)]
    ca, sa = math.cos(a), math.sin(a)
    d.polygon([(x + q * ca - r * sa, y + q * sa + r * ca) for q, r in p], fill=c)
    d.line([(x, y), (x + L * 0.9 * ca, y + L * 0.9 * sa)], fill=tuple(int(v * 1.2) if v * 1.2 < 255 else 255 for v in c[:3]) + (255,), width=3)

def crown(cols):
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(16):
        a = random.uniform(0, math.tau); r = S * random.uniform(0.2, 0.42)
        d.line([(S / 2, S / 2), (S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r)], fill=(58, 44, 30, 255), width=8)
    N = 620
    for i in range(N):
        a = random.uniform(0, math.tau); edge = 0.36 + 0.09 * math.sin(a * 5 + 1) + 0.04 * math.sin(a * 11)
        r = S * edge * math.sqrt(random.random())
        x, y = S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r
        k = (0.5 + 0.6 * i / N) * random.uniform(0.8, 1.2)
        leaf(d, x, y, a + random.uniform(-1.1, 1.1), random.uniform(52, 82), random.uniform(13, 20), shade(random.choice(cols), k))
    return im

def heather():
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(64):
        x0 = S * (0.5 + random.gauss(0, 0.13)); h = S * random.uniform(0.4, 0.9); lean = (x0 / S - 0.5) * S * 1.1 + random.uniform(-90, 90)
        k0 = 0.55 + 0.55 * i / 64; pts = [(x0 + lean * (t / 14) ** 1.6, S - h * t / 14) for t in range(15)]
        d.line(pts, fill=shade((70, 84, 46), k0), width=8)
        for t in range(3, 15):
            x, y = pts[t]
            for s in range(5):
                if t < 7:
                    leaf(d, x, y, -math.pi / 2 + random.uniform(-1.3, 1.3), 34, 5, shade((82, 100, 52), k0))
                else:
                    q = random.uniform(9, 17); u, w = x + random.uniform(-22, 22), y + random.uniform(-18, 18)
                    d.ellipse([u - q, w - q, u + q, w + q], fill=shade(random.choice([(142, 92, 168), (168, 116, 190), (120, 74, 150), (190, 146, 204)]), k0 * random.uniform(0.85, 1.2)))
    return im

def reeds():
    im = grass([(96, 112, 56), (120, 128, 66), (78, 96, 48), (142, 134, 78)], 30); d = ImageDraw.Draw(im)
    for i in range(6):
        x = S * (0.24 + i * 0.105); y = S * random.uniform(0.04, 0.3)
        d.line([(S * 0.5 + (x - S / 2) * 0.4, S), (x, y)], fill=(104, 108, 60, 255), width=8)
        d.rounded_rectangle([x - 13, y, x + 13, y + 130], 13, fill=(88, 58, 34, 255))
    return im

def ivy():
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(9):
        x = S * (0.08 + i * 0.105); L = S * random.uniform(0.6, 0.98); y = 0
        ph = random.uniform(0, 6)
        while y < L:
            u = x + math.sin(y / 90 + ph) * 26
            for s in range(3):
                leaf(d, u, y, random.uniform(0, math.tau), random.uniform(48, 74), random.uniform(17, 25), shade(random.choice([(58, 84, 40), (74, 100, 46), (46, 70, 38), (94, 112, 56)]), random.uniform(0.6, 1.2)))
            y += 24
    return im

at = Image.new("RGBA", (S, S))
oak = crown([(86, 106, 44), (104, 122, 50), (70, 90, 40), (128, 132, 58), (146, 128, 56)])
for i, im in enumerate((oak, heather(), reeds(), ivy())):
    at.paste(bleed(im.resize((S // 2, S // 2), Image.LANCZOS)), (i % 2 * S // 2, i // 2 * S // 2))
at.save(out)
