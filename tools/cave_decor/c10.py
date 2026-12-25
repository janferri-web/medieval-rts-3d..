"""Pecas de C10 (camara atras da cachoeira): mesa de estudos e armario de
documentos. Qualidade boa, sem pesar o jogo (textura de 512).
Uso: blender -b -t 4 -P c10.py -- <saida> mesa|armario
A mesa tem o fundo em +y (encosta na parede)."""
import math, os, random, sys
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "k1"))
import kit

OUT, WHAT = sys.argv[sys.argv.index("--") + 1:][:2]
rnd = random.Random(101)
V = Vector


def mats():
    kit.material("madeira", kit.wood("#231710", "#4F3522", rough=0.55, wear="#8C6A45", gap=0.002), dust=0.3)
    kit.material("tampo", kit.wood("#2E1D12", "#62432B", rough=0.45, wear="#96714A", gap=0.003), dust=0.25)
    kit.material("ferro", kit.iron("#2D2D30", "#7D8085", "#5B3A26", rough=0.5, rusty=0.4), dust=0.2)
    kit.material("bronze", kit.bronze, dust=0.3)
    kit.material("desenho", kit.picture(os.path.abspath(os.path.join(HERE, "..", "..", "assets", "cave", "c10_circulo.png")), rough=0.9), dust=0.1)

    def liso(cor, rough=0.85, grao=18.0):
        def f(g):
            n = g.noise(grao, 5.0, 0.6)
            c = g.mix(g.step(n, 0.3, 0.75), kit.hexc(cor, 0.7), kit.hexc(cor, 1.15))
            c = g.mix(g.edge(0.004) * 0.55, c, kit.hexc("#A58E6C"))
            return c, rough, 0.0, n * 0.0015
        return f
    for nome, cor in (("bordo", "#4A1218"), ("verde", "#1F2E22"), ("couro", "#3A2414"), ("azul", "#1B2433")):
        kit.material(nome, liso(cor, 0.6), dust=0.25)
    kit.material("papel", liso("#B9A57E", 0.95, 30.0), dust=0.2)
    kit.material("barro", liso("#5C3420", 0.6, 25.0), dust=0.3)


def livro(p, at, size, mat, turn=0.0, tilt=0.0):
    w, d, h = size
    old = p.xf
    p.xf = Matrix.Translation(V(at)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(tilt, 4, "Y")
    p.box((w, d, h * 0.14), (0, 0, h * 0.07), mat, bevel=0.003)
    p.box((w, d, h * 0.14), (0, 0, h * 0.93), mat, bevel=0.003)
    p.box((w - 0.012, d - 0.012, h * 0.72), (0.006, 0, h * 0.5), "papel", bevel=0)
    p.box((0.014, d, h), (-w / 2 + 0.007, 0, h / 2), mat, bevel=0.004)
    for y in (-d * 0.28, d * 0.28):  # nervuras gastas da lombada
        p.box((0.006, 0.014, h * 0.98), (-w / 2 - 0.001, y, h / 2), "couro", bevel=0.001)
    p.xf = old


def rolo(p, at, long, r, turn, mat="papel"):
    old = p.xf
    p.xf = Matrix.Translation(V(at)) @ Matrix.Rotation(turn, 4, "Z")
    p.tube([(-long / 2, 0, r), (long / 2, 0, r)], r, mat, sides=7)
    p.tube([(-0.012, 0, r), (0.012, 0, r)], r * 1.12, "bordo", sides=7, caps=False)
    p.xf = old


def mesa(p):
    W, D, H = 1.84, 0.957, 0.86
    for i in range(4):
        y = -D / 2 + D * (i + 0.5) / 4
        p.box((W, D / 4 - 0.006, 0.055), (rnd.uniform(-0.008, 0.008), y, H - 0.028), "tampo", bevel=0.005)
    for x in (-W / 2 + 0.1, W / 2 - 0.1):
        for y in (-D / 2 + 0.09, D / 2 - 0.09):
            p.lathe([(0.0, 0.0), (0.038, 0.0), (0.052, 0.06), (0.032, 0.11), (0.046, 0.3), (0.033, 0.55), (0.055, 0.68), (0.055, 0.81)], (x, y, 0), "madeira", sides=8)
        p.box((0.05, D - 0.22, 0.06), (x, 0, 0.17), "madeira", bevel=0.005)
    p.box((W - 0.22, 0.05, 0.06), (0, 0, 0.17), "madeira", bevel=0.005)
    for y in (-D / 2 + 0.07, D / 2 - 0.07):
        p.box((W - 0.2, 0.028, 0.11), (0, y, H - 0.11), "madeira", bevel=0.004)
    for x in (-0.42, 0.42):  # gavetas
        p.box((0.5, 0.02, 0.085), (x, -D / 2 + 0.052, H - 0.11), "tampo", bevel=0.006)
        p.lathe([(0.02, 0.0), (0.012, 0.012), (0.0, 0.016)], (x, -D / 2 + 0.04, H - 0.115), "bronze", sides=6)
    # o desenho circular, aberto no meio
    p.sheet(lambda u, v: V((-0.27 + 0.54 * u + 0.012 * math.sin(v * 3), -0.36 + 0.54 * v, H + 0.004 + 0.005 * abs(u - 0.5) * abs(v - 0.3))), 6, 6, "desenho", img=True)
    for at, turn in (((0.36, 0.05), 0.5), ((-0.48, -0.22), -0.3), ((-0.4, -0.18), 0.15)):  # folhas soltas
        p.box((0.22, 0.3, 0.002), (at[0], at[1], H + 0.002 + rnd.uniform(0, 0.003)), "papel", rot=(0, 0, turn), bevel=0)
    z = H
    for size, mat in (((0.27, 0.2, 0.065), "bordo"), ((0.25, 0.19, 0.05), "verde"), ((0.22, 0.17, 0.055), "couro")):
        livro(p, (-0.66, 0.22, z), size, mat, rnd.uniform(-0.25, 0.25))
        z += size[2]
    for i, (mat, h) in enumerate((("azul", 0.27), ("bordo", 0.24), ("couro", 0.29), ("verde", 0.22))):  # em pe, encostados
        livro(p, (0.42 + i * 0.068, 0.33, H + 0.085), (0.17, h, 0.058), mat, math.pi / 2, -math.pi / 2 + (0.16 if i == 3 else 0.0))
    p.lathe([(0.0, 0.0), (0.045, 0.0), (0.052, 0.045), (0.022, 0.07), (0.028, 0.085), (0.0, 0.082)], (0.56, -0.16, H), "barro", sides=8)
    p.tube([(0.55, -0.16, H + 0.06), (0.62, -0.2, H + 0.17), (0.72, -0.23, H + 0.22)], [0.004, 0.006, 0.001], "papel", sides=4)
    rolo(p, (0.3, -0.3, H), 0.36, 0.024, 0.9)
    rolo(p, (0.7, 0.12, H), 0.3, 0.03, -0.4)


def armario(p):
    W, D, H, T = 0.96, 0.42, 1.55, 0.034
    for x in (-W / 2, W / 2):
        p.box((T, D, H), (x, 0, H / 2 + 0.06), "madeira", bevel=0.005)
    p.box((W, 0.02, H), (0, D / 2 - 0.01, H / 2 + 0.06), "madeira", bevel=0)
    for z in (0.09, 0.55, 1.05, H + 0.05):
        p.box((W - T, D - 0.02, T), (0, -0.01, z), "tampo", bevel=0.003)
    p.box((W + 0.09, D + 0.05, 0.05), (0, -0.005, H + 0.1), "madeira", bevel=0.012)
    for x in (-W / 2 + 0.03, W / 2 - 0.03):
        for y in (-D / 2 + 0.04, D / 2 - 0.04):
            p.box((0.07, 0.07, 0.07), (x, y, 0.035), "madeira", bevel=0.008)
    # as portas de baixo, uma entreaberta
    for side, open_ in ((-1, 0.0), (1, 0.9)):
        old = p.xf
        p.xf = Matrix.Translation(V((side * W / 2, -D / 2, 0.32))) @ Matrix.Rotation(side * open_, 4, "Z")
        p.box((W / 2 - 0.02, 0.025, 0.44), (-side * W / 4, 0, 0), "tampo", bevel=0.006)
        p.box((W / 2 - 0.14, 0.012, 0.3), (-side * W / 4, -0.015, 0), "madeira", bevel=0.008)
        p.lathe([(0.018, 0.0), (0.0, 0.022)], (-side * (W / 2 - 0.07), -0.022, 0), "bronze", sides=6)
        for z in (-0.14, 0.14):
            p.box((0.09, 0.008, 0.028), (-side * 0.06, -0.017, z), "ferro", bevel=0.002)
        p.xf = old
    # prateleira de cima: rolos; do meio: livros e frascos
    for i in range(9):
        x = -0.32 + (i % 5) * 0.14 + rnd.uniform(-0.02, 0.02)
        rolo(p, (x, -0.02 + rnd.uniform(-0.03, 0.03), 1.067 + (i // 5) * 0.064), 0.3, 0.031, math.pi / 2 + rnd.uniform(-0.12, 0.12))
    x = -0.39
    for i, mat in enumerate(("bordo", "couro", "couro", "verde", "azul", "bordo", "couro")):
        h = rnd.uniform(0.27, 0.36)
        th = rnd.uniform(0.045, 0.07)
        livro(p, (x + th / 2, 0.03, 0.567 + 0.11), (0.22, h, th), mat, math.pi / 2, -math.pi / 2 + (0.2 if i == 6 else 0.0))
        x += th + 0.006
    for x, h in ((0.2, 0.2), (0.31, 0.14), (0.39, 0.17)):
        p.lathe([(0.0, 0.0), (0.042, 0.0), (0.05, h * 0.6), (0.018, h * 0.8), (0.022, h), (0.0, h)], (x, -0.02, 0.567), "barro", sides=8)


kit.begin()
mats()
piece = kit.Piece("c10_" + WHAT)
{"mesa": mesa, "armario": armario}[WHAT](piece)
print("OK", WHAT, piece.tris(), "tris")
piece.bake(OUT, 512, samples=6, art=None)
