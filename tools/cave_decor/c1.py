"""Pecas de C1 (tunel de entrada da caverna): duas escoras, cunha e lanterna.
Uso: blender -b -t 2 -P c1.py -- <saida> <peca>"""
import math, os, random, sys
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "k1"))
import kit

OUT, WHAT = sys.argv[sys.argv.index("--") + 1:][:2]
rnd = random.Random(31)


def mats():
    kit.material("viga", kit.wood("#40342A", "#57483A", rough=0.85, wear="#86745C", gap=0.003), dust=0.55)
    kit.material("calco", kit.wood("#33281E", "#66523A", rough=0.85, wear="#8A765C", gap=0.003), dust=0.6)
    kit.material("ferro", kit.iron(rusty=0.55), dust=0.2)
    kit.material("ferrugem", kit.iron("#3A2A22", "#7C6A5C", "#6E3F24", rough=0.62, rusty=1.0), dust=0.25)
    kit.material("corda", kit.cloth("#6E5A3A", pitch=260.0, depth=0.0015), dust=0.4)


def trunk(p, pts, r0, r1, sides=7):
    """Tora lavrada a machado: meio torta, com a bitola mudando."""
    a, b = Vector(pts[0]), Vector(pts[1])
    n = 11
    line, rad = [], []
    for i in range(n + 1):
        t = i / n
        bow = math.sin(t * math.pi) * 0.035
        line.append(a.lerp(b, t) + Vector((bow + rnd.uniform(-0.012, 0.012), rnd.uniform(-0.012, 0.012), 0)))
        rad.append(r0 + (r1 - r0) * t + rnd.uniform(-0.012, 0.012) - (0.02 if i == 4 else 0.0))
    p.tube(line, rad, "viga", sides=sides, oval=0.88, res=1.3)


def escora_a(p):
    trunk(p, [(0, 0, 0.07), (0.03, 0.02, 3.16)], 0.165, 0.135)
    p.box((0.44, 0.40, 0.14), (0, 0, 0.06), "calco", rot=(0, 0.04, 0.35), bevel=0.02)
    p.box((0.52, 0.34, 0.11), (0.04, 0.02, 3.2), "calco", rot=(0.05, -0.03, -0.2), bevel=0.015)
    p.box((0.30, 0.20, 0.06), (-0.04, 0.03, 3.28), "calco", rot=(0.0, 0.13, 0.5), bevel=0.008)
    # grampo de ferro que prende a cabeca
    for s in (-1.0, 1.0):
        x = s * 0.15
        p.tube([(x, -0.11, 2.92), (x, -0.165, 2.95), (x, -0.17, 3.17), (x, -0.13, 3.2)], 0.012, "ferro", sides=6)


def escora_b(p):
    trunk(p, [(0, 0, 0.09), (-0.05, 0.0, 3.14)], 0.14, 0.12, 6)
    p.box((0.5, 0.34, 0.1), (0.03, 0, 0.05), "calco", rot=(0.02, -0.03, -0.3), bevel=0.014)
    p.box((0.30, 0.30, 0.08), (0.0, 0.0, 0.12), "calco", rot=(-0.04, 0.05, 0.4), bevel=0.01)
    p.box((0.40, 0.30, 0.15), (-0.05, 0, 3.2), "calco", rot=(-0.04, 0.06, 0.25), bevel=0.02)
    # mao-francesa curta, rachada e amarrada com corda
    p.tube([(0.07, -0.03, 2.25), (0.30, -0.02, 2.7), (0.50, 0.0, 3.14)], [0.075, 0.068, 0.062], "viga", sides=6)
    p.box((0.34, 0.24, 0.09), (0.52, 0.0, 3.19), "calco", rot=(0, -0.1, 0.1), bevel=0.012)
    for k in range(7):
        z = 2.2 + k * 0.027
        r = 0.133 + rnd.uniform(-0.004, 0.006)
        ring = [(-0.032 + math.cos(t) * r, math.sin(t) * r, z + math.sin(t + k) * 0.008) for t in [math.tau * i / 12 for i in range(12)]]
        p.tube(ring, 0.014, "corda", sides=5, closed=True)
    p.tube([(-0.02, -0.14, 2.2), (-0.03, -0.17, 1.95), (0.01, -0.16, 1.78)], [0.013, 0.012, 0.009], "corda", sides=5)


def cunha(p):
    # corpo deitado em x: cabeca batida (larga) e gume fino
    side = [(-0.17, -0.042), (-0.17, 0.042), (-0.09, 0.040), (0.19, 0.007), (0.20, 0.0), (0.19, -0.007), (-0.09, -0.040)]
    kit.extrude(p, side, 0.085, (0, 0, 0.044), "ferrugem", res=2.0)
    p.box((0.05, 0.112, 0.112), (-0.185, 0, 0.056), "ferrugem", bevel=0.022, res=2.0)
    p.box((0.014, 0.085, 0.085), (-0.215, 0.004, 0.058), "ferro", rot=(0, 0, 0.06), bevel=0.006, res=2.0)
    p.box((0.05, 0.093, 0.008), (-0.10, 0, 0.085), "ferro", bevel=0.003, res=2.0)


def lanterna(p):
    # prego na parede (y = 0); a lanterna pende para -y
    p.box((0.10, 0.03, 0.16), (0, -0.012, 0.27), "ferrugem", bevel=0.008)
    p.tube([(0, 0.02, 0.30), (0, -0.14, 0.33), (0, -0.23, 0.325), (0, -0.25, 0.29)], [0.017, 0.014, 0.012, 0.009], "ferrugem", sides=7)
    c = (0, -0.235, 0)
    ring = [(0 + math.cos(t) * 0.035, c[1], 0.245 + math.sin(t) * 0.035) for t in [math.tau * i / 12 for i in range(12)]]
    p.tube(ring, 0.007, "ferro", sides=5, closed=True)
    p.lathe([(0.0, -0.20), (0.05, -0.195), (0.10, -0.165), (0.105, -0.14), (0.085, -0.132), (0.0, -0.132)], c, "ferro", sides=8)
    p.lathe([(0.0, 0.095), (0.108, 0.10), (0.112, 0.115), (0.07, 0.15), (0.035, 0.185), (0.028, 0.215), (0.0, 0.22)], c, "ferro", sides=8)
    for i in range(4):
        t = math.tau * (i + 0.5) / 4
        x, y = math.cos(t) * 0.083, c[1] + math.sin(t) * 0.083
        p.tube([(x, y, -0.14), (x, y, 0.105)], 0.009, "ferro", sides=6)
    for z in (-0.075, 0.045):
        hoop = [(math.cos(t) * 0.083, c[1] + math.sin(t) * 0.083, z) for t in [math.tau * (i + 0.5) / 4 for i in range(4)]]
        p.tube(hoop, 0.0055, "ferro", sides=4, closed=True)


kit.begin()
mats()
piece = kit.Piece("c1_" + WHAT)
{"escora_a": escora_a, "escora_b": escora_b, "cunha": cunha, "lanterna": lanterna}[WHAT](piece)
print("OK", WHAT, piece.tris(), "tris")
piece.bake(OUT, 512, samples=6)
