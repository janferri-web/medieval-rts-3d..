"""Pecas de C5 (prisao): argola chumbada e coletor de bronze. Qualidade boa,
sem pesar o jogo (poucos triangulos, textura de 512). As mesmas pecas voltam
em C9. Uso: blender -b -t 4 -P c5.py -- <saida> argola|coletor"""
import math, os, random, sys
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "k1"))
import kit

OUT, WHAT = sys.argv[sys.argv.index("--") + 1:][:2]
rnd = random.Random(55)
V = Vector


def mats():
    kit.material("ferro", kit.iron("#38393C", "#8D9095", "#6E3F24", rough=0.55, rusty=0.7), dust=0.25)
    kit.material("bronze", kit.bronze, dust=0.3)

    def pedra(g):
        n = g.noise(12.0, 6.0, 0.65)
        c = g.mix(g.step(n, 0.3, 0.75), kit.hexc("#35322E"), kit.hexc("#767067"))
        c = g.mix(g.edge(0.008) * 0.5, c, kit.hexc("#9C968C"))
        return c, n * 0.15 + 0.8, 0.0, n * 0.008
    kit.material("pedra", pedra, dust=0.45)

    def cristal(g):
        n = g.noise(9.0, 3.0)
        c = g.mix(g.step(n, 0.35, 0.7), kit.hexc("#4B2477"), kit.hexc("#B383E6"))
        c = g.mix(g.edge(0.006) * 0.7, c, kit.hexc("#E2CCFF"))
        return c, 0.1, 0.1, n * 0.0008
    kit.material("ametista", cristal, dust=0.03)


def ring(p, center, r, thick, mat, normal="y", n=14):
    pts = []
    for i in range(n):
        t = math.tau * i / n
        a, b = math.cos(t) * r, math.sin(t) * r
        d = (a, 0, b) if normal == "y" else ((a, b, 0) if normal == "z" else (0, a, b))
        pts.append(V(center) + V(d))
    p.tube(pts, thick, mat, sides=6, closed=True)


def argola(p):
    # verso em y = +0.1 (encosta na parede), frente para -y
    p.box((0.34, 0.1, 0.354), (0, 0.055, 0), "pedra", bevel=0.022, taper=None)
    p.box((0.19, 0.022, 0.2), (0, -0.004, 0.02), "ferro", bevel=0.006)
    for x in (-0.068, 0.068):
        for z in (-0.052, 0.092):
            p.lathe([(0.017, 0.0), (0.012, 0.008), (0.0, 0.01)], (x, -0.017, z), "ferro", sides=6, res=0.7)
    ring(p, (0, -0.045, 0.06), 0.034, 0.012, "ferro", "x", 10)  # o olhal
    ring(p, (0, -0.072, -0.03), 0.075, 0.015, "ferro", "y", 14)  # a argola solta


def coletor(p):
    p.lathe([(0.0, 0.0), (0.465, 0.0), (0.465, 0.09), (0.4, 0.16), (0.34, 0.17), (0.3, 0.26), (0.0, 0.27)], (0, 0, 0), "pedra", sides=8)
    # o corpo de bronze: pe, bojo, colo e a taca
    p.lathe([(0.235, 0.25), (0.25, 0.31), (0.17, 0.37), (0.13, 0.52), (0.22, 0.66), (0.285, 0.82), (0.27, 0.96),
             (0.17, 1.08), (0.105, 1.16), (0.11, 1.24), (0.23, 1.33), (0.285, 1.39), (0.27, 1.41), (0.2, 1.36), (0.0, 1.34)],
            (0, 0, 0), "bronze", sides=14)
    for z, r in ((0.335, 0.235), (0.83, 0.29), (1.17, 0.11), (1.385, 0.29)):
        ring(p, (0, 0, z), r, 0.022, "ferro", "z", 16)
    for i in range(12):
        t = math.tau * i / 12
        p.lathe([(0.018, 0.0), (0.0, 0.02)], (math.cos(t) * 0.308, math.sin(t) * 0.308, 0.822), "bronze", sides=5, res=0.5)
    for i in range(4):  # garras segurando o cristal
        t = math.tau * i / 4 + 0.4
        c, s = math.cos(t), math.sin(t)
        p.tube([(c * 0.25, s * 0.25, 1.38), (c * 0.29, s * 0.29, 1.52), (c * 0.2, s * 0.2, 1.67), (c * 0.11, s * 0.11, 1.70)],
               [0.028, 0.024, 0.018, 0.008], "bronze", sides=6)
    # o cristal: seis faces, ponta em cima e embaixo
    p.lathe([(0.0, 1.35), (0.085, 1.45), (0.125, 1.66), (0.0, 1.835)], (0, 0, 0), "ametista", sides=6)
    # canos: saem do bojo e descem para o chao, um deles vai para a parede (+y)
    for t, far in ((1.5708, 0.45), (-0.6, 0.34), (3.6, 0.36)):
        c, s = math.cos(t), math.sin(t)
        p.tube([(c * 0.25, s * 0.25, 0.9), (c * 0.38, s * 0.38, 0.86), (c * far, s * far, 0.6), (c * far, s * far, 0.12)],
               0.03, "bronze", sides=6)
        ring(p, (c * far, s * far, 0.15), 0.036, 0.012, "ferro", "z", 10)


kit.begin()
mats()
piece = kit.Piece("c5_" + WHAT)
{"argola": argola, "coletor": coletor}[WHAT](piece)
print("OK", WHAT, piece.tris(), "tris")
piece.bake(OUT, 512, samples=6)
