"""Pecas de C9 (santuario): estandarte vinho com o simbolo de oito pontas e
braseiro de bronze. Qualidade boa, sem pesar o jogo (textura de 512).
Uso: blender -b -t 4 -P c9.py -- <saida> estandarte|braseiro
O estandarte tem a origem no meio da vara; o braseiro, no piso."""
import math, os, random, sys
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "k1"))
import kit

OUT, WHAT = sys.argv[sys.argv.index("--") + 1:][:2]
rnd = random.Random(99)
V = Vector
TAU = math.tau


def symbol_png(path):
    """Pano bordo gasto com o simbolo de oito pontas (lembra a Aranha)."""
    from PIL import Image, ImageDraw, ImageFilter
    W, H = 384, 640
    im = Image.new("RGB", (W, H), (82, 18, 26))
    n = Image.effect_noise((W // 2, H // 2), 46).resize((W, H)).filter(ImageFilter.GaussianBlur(1))
    im = Image.blend(im, Image.merge("RGB", [n] * 3), 0.1)
    d = ImageDraw.Draw(im, "RGBA")
    gold = (178, 142, 80, 255)
    d.rectangle([20, 20, W - 20, H - 40], outline=gold, width=6)
    cx, cy = W / 2, H * 0.42
    for i in range(8):  # oito patas em cotovelo
        a = TAU * (i + 0.5) / 8
        knee = (cx + 92 * math.cos(a - 0.2), cy + 108 * math.sin(a - 0.2))
        tip = (cx + 150 * math.cos(a + 0.12), cy + 190 * math.sin(a + 0.12))
        d.line([(cx + 26 * math.cos(a), cy + 30 * math.sin(a)), knee], fill=gold, width=15)
        d.line([knee, tip], fill=gold, width=9)
    d.polygon([(cx, cy - 66), (cx + 40, cy), (cx, cy + 66), (cx - 40, cy)], fill=gold)
    d.polygon([(cx, cy - 36), (cx + 20, cy), (cx, cy + 36), (cx - 20, cy)], fill=(96, 40, 110, 255))
    for _ in range(46):  # desgaste
        x, y, r = rnd.uniform(0, W), rnd.uniform(0, H), rnd.uniform(3, 26)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(40, 16, 14, rnd.randint(20, 70)))
    im.save(path)


def mats(banner):
    kit.material("ferro", kit.iron("#36373A", "#8D9095", "#5E3721", rough=0.55, rusty=0.55), dust=0.25)
    kit.material("bronze", kit.bronze, dust=0.35)
    kit.material("vara", kit.wood("#23160F", "#4A3120", rough=0.6, wear="#8A6844", gap=0.002), dust=0.3)
    if banner:
        kit.material("pano", kit.picture(banner, rough=0.95), dust=0.2)

    def brasa(g):
        n = g.noise(14.0, 4.0, 0.6)
        c = g.mix(g.step(n, 0.42, 0.6), kit.hexc("#171310"), kit.hexc("#4A2A1A"))
        return c, 0.9, 0.0, n * 0.01
    kit.material("carvao", brasa, dust=0.1)


def estandarte(p):
    W, H = 1.55, 2.6
    edge = [rnd.uniform(0.0, 0.05) for _ in range(13)]
    edge[9] = 0.42  # um rasgo grande: quebra a simetria
    edge[10] = 0.2

    def fn(u, v):
        i = int(round(u * 12))
        low = H - 0.12 - abs(u - 0.5) * -0.5 - 0.25 - edge[i]
        z = -0.04 - v * low
        x = (u - 0.5) * W * (1.0 - 0.05 * v)
        y = 0.075 * math.sin(u * 9.0 + 1.0) * v + 0.02 * math.sin(v * 7.0)
        return V((x, y, z))
    p.sheet(fn, 12, 14, "pano", img=True, thick=0.012)
    p.tube([(-0.86, 0, 0), (0.86, 0, 0)], 0.035, "vara", sides=8)
    for x in (-0.87, 0.87):
        p.lathe([(0.0, -0.06), (0.055, -0.02), (0.05, 0.03), (0.0, 0.06)], (x, 0, 0), "bronze", sides=8)
    for x in (-0.68, 0.68):  # suportes presos na pedra (em +y)
        p.tube([(x, 0.1, 0.02), (x, 0.0, 0.05), (x, -0.045, 0.0), (x, 0.0, -0.045)], 0.014, "ferro", sides=5)
        p.box((0.09, 0.025, 0.14), (x, 0.1, 0.02), "ferro", bevel=0.005)


def braseiro(p):
    for k in range(3):
        a = TAU * k / 3 + 0.3
        c, s = math.cos(a), math.sin(a)
        p.tube([(c * 0.45, s * 0.45, 0.02), (c * 0.3, s * 0.3, 0.14), (c * 0.14, s * 0.14, 0.5), (c * 0.2, s * 0.2, 0.86), (c * 0.33, s * 0.33, 1.08)],
               [0.045, 0.034, 0.028, 0.03, 0.036], "ferro", sides=6)
        p.lathe([(0.075, 0.0), (0.05, 0.035), (0.0, 0.045)], (c * 0.45, s * 0.45, 0.0), "bronze", sides=6)
    for z, r in ((0.5, 0.16), (0.86, 0.22)):
        p.tube([(math.cos(TAU * i / 14) * r, math.sin(TAU * i / 14) * r, z) for i in range(14)], 0.022, "ferro", sides=5, closed=True)
    p.lathe([(0.0, 0.93), (0.2, 0.97), (0.36, 1.06), (0.47, 1.2), (0.5, 1.33), (0.47, 1.35), (0.42, 1.25), (0.3, 1.14), (0.0, 1.11)], (0, 0, 0), "bronze", sides=16)
    for i in range(10):
        a = TAU * i / 10
        p.lathe([(0.024, 0.0), (0.0, 0.028)], (math.cos(a) * 0.485, math.sin(a) * 0.485, 1.265), "ferro", sides=5, res=0.5)
    for _ in range(22):  # o carvao
        a, r = rnd.uniform(0, TAU), rnd.uniform(0, 0.33)
        s = rnd.uniform(0.06, 0.13)
        p.box((s, s * 0.8, s * 0.7), (math.cos(a) * r, math.sin(a) * r, 1.17 + rnd.uniform(0, 0.1) * (1 - r)), "carvao",
              rot=(rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3)), bevel=0.012)


banner = None
if WHAT == "estandarte":
    banner = os.path.join(OUT, "c9_simbolo.png")
    symbol_png(banner)
kit.begin()
mats(banner)
piece = kit.Piece("c9_" + WHAT)
{"estandarte": estandarte, "braseiro": braseiro}[WHAT](piece)
print("OK", WHAT, piece.tris(), "tris")
piece.bake(OUT, 512, samples=6)
