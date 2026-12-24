"""Desenhos do laboratorio (C10): a planta da vila, tirada das ruas e predios
reais de scripts/abrigo.gd, com oito linhas saindo das profundezas, e o
desenho circular que fica sobre a mesa. Sem nenhum texto.
Uso: python3 mapa.py <raiz do projeto> <saida>"""
import math, os, random, re, sys
from PIL import Image, ImageDraw, ImageFilter

ROOT, OUT = sys.argv[1], sys.argv[2]
rnd = random.Random(10)
src = open(os.path.join(ROOT, "scripts", "abrigo.gd")).read()


def block(name):
    a = src.index("const %s := [" % name)
    return src[a:src.index("\n]", a)]


blocks = [(n, float(x), float(d), float(w), float(l), float(t)) for n, x, d, w, l, t in
          re.findall(r'\["(\w+)", ([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+),', block("BLOCKS"))]
streets = []
for wide, pts in re.findall(r'\[([\d.]+), \[(\[.*?\])\]\]', block("STREETS")):
    streets.append((float(wide), [(float(x), float(d)) for x, d in re.findall(r'\[([-\d.]+), ([-\d.]+)\]', pts)]))


def paper(w, h, base=(196, 170, 122)):
    im = Image.new("RGB", (w, h), base)
    noise = Image.effect_noise((w // 4, h // 4), 40).resize((w, h)).filter(ImageFilter.GaussianBlur(3))
    im = Image.blend(im, Image.merge("RGB", [noise] * 3), 0.13)
    d = ImageDraw.Draw(im, "RGBA")
    for _ in range(26):  # manchas
        x, y, r = rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(8, w * 0.08)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(120, 84, 40, rnd.randint(8, 24)))
    for k in range(18):  # bordas queimadas
        d.rectangle([k, k, w - 1 - k, h - 1 - k], outline=(70, 46, 22, max(0, 130 - k * 8)))
    return im


INK = (52, 34, 20)
W, H = 1024, 768
im = paper(W, H)
d = ImageDraw.Draw(im, "RGBA")


def P(x, far):  # x para a direita, d para cima; o rio fica embaixo
    return (W * 0.5 + (x - 18.0) * 4.6, H - 150 - far * 4.6)


# o rio: duas margens e agua riscada
for far in (0.0, -27.0):
    d.line([P(x, far + 1.6 * math.sin(x * 0.07 + far)) for x in range(-100, 141, 4)], fill=INK + (255,), width=4)
for i in range(150):
    x, far = rnd.uniform(-90, 128), rnd.uniform(-24, -4)
    d.line([P(x, far), P(x + 4, far + 0.7), P(x + 8, far)], fill=(60, 80, 90, 190), width=2)
for wide, pts in streets:
    if max(p[1] for p in pts) < -30:
        continue
    d.line([P(*p) for p in pts], fill=INK + (120,), width=max(2, int(wide * 1.3)), joint="curve")
for n, x, far, w, l, turn in blocks:
    c, s = math.cos(turn), math.sin(turn)
    q = [P(x + u * w / 2 * c - v * l / 2 * s, far + u * w / 2 * s + v * l / 2 * c) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    d.polygon(q, fill=(128, 98, 64, 150), outline=INK + (255,))
    d.line(q + [q[0]], fill=INK + (255,), width=3)
    for k in range(1, int(w // 3)):  # telhado riscado
        a = (q[0][0] + (q[1][0] - q[0][0]) * k / (w // 3), q[0][1] + (q[1][1] - q[0][1]) * k / (w // 3))
        b = (q[3][0] + (q[2][0] - q[3][0]) * k / (w // 3), q[3][1] + (q[2][1] - q[3][1]) * k / (w // 3))
        d.line([a, b], fill=INK + (90,), width=1)
abbey = P(58, 88)
d.line([(abbey[0], abbey[1] - 26), (abbey[0], abbey[1] + 26)], fill=INK + (255,), width=7)
d.line([(abbey[0] - 17, abbey[1] - 9), (abbey[0] + 17, abbey[1] - 9)], fill=INK + (255,), width=7)
square = P(0, 36)
for r in (44, 13):  # a praca e a fonte
    d.ellipse([square[0] - r, square[1] - r, square[0] + r, square[1] + r], outline=INK + (255,), width=3)
# as oito linhas: das profundezas (a boca da caverna) ate onde o povo mora
deep = P(45, 120)
ends = [(0, 36), (58, 88), (-20, 13), (29.5, 12.5), (40, 33), (-46.5, 11), (-60, 62), (62, 13)]
for i, (x, far) in enumerate(ends):
    a, b = (deep[0] + (i - 3.5) * 7, deep[1] - 12), P(x, far)
    mid = ((a[0] + b[0]) / 2 + rnd.uniform(-46, 46), (a[1] + b[1]) / 2 + rnd.uniform(-30, 30))
    pts = [tuple((1 - t) ** 2 * a[k] + 2 * (1 - t) * t * mid[k] + t * t * b[k] for k in (0, 1)) for t in [j / 30 for j in range(31)]]
    d.line(pts, fill=(96, 30, 92, 235), width=3)
    d.ellipse([b[0] - 7, b[1] - 7, b[0] + 7, b[1] + 7], outline=(96, 30, 92, 255), width=3)
for r in (30, 20, 8):
    d.ellipse([deep[0] - r, deep[1] - r - 12, deep[0] + r, deep[1] + r - 12], outline=(96, 30, 92, 255), width=3)
im.save(os.path.join(OUT, "c10_mapa.png"))

# o desenho circular dos estudos
S = 512
im = paper(S, S, (204, 184, 140))
d = ImageDraw.Draw(im, "RGBA")
c = S / 2
ring = lambda r, wide=3: d.ellipse([c - r, c - r, c + r, c + r], outline=INK + (255,), width=wide)
for r, wide in ((214, 5), (200, 2), (150, 3), (92, 2), (30, 5)):
    ring(r, wide)
pts = [(c + 150 * math.cos(math.tau * i / 8), c + 150 * math.sin(math.tau * i / 8)) for i in range(8)]
for i in range(8):
    d.line([pts[i], pts[(i + 3) % 8]], fill=INK + (190,), width=2)
    d.line([(c, c), pts[i]], fill=(96, 30, 92, 220), width=3)
    d.ellipse([pts[i][0] - 13, pts[i][1] - 13, pts[i][0] + 13, pts[i][1] + 13], fill=(204, 184, 140, 255), outline=INK + (255,), width=3)
for i in range(64):  # marcas pequenas no anel de fora (nao sao letras)
    a = math.tau * i / 64
    r0, r1 = 202, 212 - (i % 3) * 3
    d.line([(c + r0 * math.cos(a), c + r0 * math.sin(a)), (c + r1 * math.cos(a + 0.03), c + r1 * math.sin(a + 0.03))], fill=INK + (255,), width=3)
im.save(os.path.join(OUT, "c10_circulo.png"))
print("OK", len(blocks), "predios,", len(streets), "ruas")
