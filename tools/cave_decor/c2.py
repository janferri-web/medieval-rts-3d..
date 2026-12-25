"""Pecas de C2 (gruta solar): a raiz grossa que enquadra a margem da lagoa.
Uso: blender -b -t 4 -P c2.py -- <saida> raiz"""
import math, os, random, sys
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "k1"))
import kit

OUT, WHAT = sys.argv[sys.argv.index("--") + 1:][:2]
rnd = random.Random(19)


def mats():
    wood = kit.wood("#34261A", "#54412D", rough=0.88, wear="#9B8766", gap=0.008)

    def casca(g):
        c, r, m, h = wood(g)
        moss = g.step(g.up(), 0.3, 0.92) * g.step(g.noise(5.0, 5.0), 0.42, 0.66)
        c = g.mix(moss, c, kit.hexc("#4A5F26"))
        return c, r, m, h + moss * 0.006 + g.noise((2.5, 30.0, 30.0), 3.0) * 0.012
    kit.material("casca", casca, dust=0.0, ao=0.2)


def curve(pts, rad, cuts):
    """Catmull-Rom: passa pelos pontos, sem cotovelo."""
    P = [Vector(p) for p in pts]
    out, rr = [], []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(cuts):
            t = k / cuts
            q = 0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            out.append(q)
            rr.append((rad[i] + (rad[i + 1] - rad[i]) * t) * rnd.uniform(0.9, 1.1))
    out.append(P[-1])
    rr.append(rad[-1])
    return out, rr


def limb(p, pts, rad, sides, cuts=3):
    line, rr = curve(pts, rad, cuts)
    p.tube(line, rr, "casca", sides=sides, oval=0.82)


def raiz(p):
    limb(p, [(0, 0, -0.35), (0.6, 0.08, 0.45), (1.7, 0.36, 1.15), (3.1, 0.12, 1.55), (4.4, -0.32, 1.28), (5.6, -0.14, 0.72), (6.4, 0.16, 0.18), (7.0, 0.3, -0.3)],
         [0.46, 0.38, 0.31, 0.28, 0.24, 0.2, 0.15, 0.09], 10, 4)
    # um segundo cordao que se enrosca no primeiro
    limb(p, [(0.1, -0.38, -0.3), (0.9, -0.14, 0.62), (2.0, 0.55, 1.05), (3.0, 0.36, 1.72), (3.9, -0.3, 1.52), (4.8, -0.56, 0.6), (5.1, -0.75, -0.25)],
         [0.2, 0.17, 0.15, 0.13, 0.11, 0.08, 0.05], 7)
    limb(p, [(1.7, 0.36, 1.1), (2.1, 0.95, 0.55), (2.35, 1.35, -0.2)], [0.14, 0.09, 0.04], 6)
    limb(p, [(5.6, -0.14, 0.7), (6.0, 0.5, 0.35), (6.2, 1.0, -0.15)], [0.1, 0.07, 0.03], 5)
    limb(p, [(0.7, 0.1, 0.45), (0.5, 0.8, 0.2), (0.2, 1.25, -0.2)], [0.17, 0.1, 0.04], 6)
    for x, y, z, n in ((2.6, 0.25, 1.3, 0.7), (3.5, 0.0, 1.35, 0.95), (4.1, -0.2, 1.22, 0.55), (4.9, -0.25, 0.9, 0.45), (3.2, 0.45, 1.5, 0.6)):
        q = Vector((x, y, z))
        limb(p, [q, q + Vector((rnd.uniform(-0.15, 0.15), rnd.uniform(-0.12, 0.12), -n * 0.55)), q + Vector((rnd.uniform(-0.25, 0.25), rnd.uniform(-0.2, 0.2), -n))], [0.035, 0.022, 0.006], 4, 2)


kit.begin()
mats()
piece = kit.Piece("c2_" + WHAT)
{"raiz": raiz}[WHAT](piece)
print("OK", WHAT, piece.tris(), "tris")
piece.bake(OUT, 512, samples=6)
