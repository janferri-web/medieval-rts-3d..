"""Pecas de C7 (ninho): postura de tres ovos, casulo pendurado, cascas vazias
e cesto de mineiro. Qualidade boa, sem pesar o jogo (textura de 512).
Uso: blender -b -t 4 -P c7.py -- <saida> postura|casulo|casca|cesto
A origem fica no piso (postura, casca, cesto) ou no topo (casulo)."""
import math, os, random, sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "k1"))
import kit

OUT, WHAT = sys.argv[sys.argv.index("--") + 1:][:2]
rnd = random.Random(77)
V = Vector
TAU = math.tau


def mats():
    def casca(g):
        n = g.noise(7.0, 6.0, 0.62)
        c = g.mix(g.step(n, 0.3, 0.72), kit.hexc("#6E6A62"), kit.hexc("#C9C2B2"))
        veias = g.step(g.noise(13.0, 2.0), 0.47, 0.5) * g.step(g.noise(13.0, 2.0), 0.53, 0.5)
        c = g.mix(veias * 0.75, c, kit.hexc("#5B4466"))
        return c, n * 0.2 + 0.34, 0.0, n * 0.003
    kit.material("casca", casca, dust=0.15)

    def seda(g):
        n = g.noise(40.0, 3.0)
        c = g.mix(g.step(n, 0.3, 0.7), kit.hexc("#8C877C"), kit.hexc("#D0CABB"))
        c = g.mix(g.step(g.noise(6.0, 5.0), 0.5, 0.72) * 0.5, c, kit.hexc("#6F675A"))
        return c, n * 0.15 + 0.7, 0.0, n * 0.002
    kit.material("seda", seda, dust=0.3)

    def dentro(g):
        n = g.noise(18.0)
        c = g.mix(g.step(n, 0.3, 0.7), kit.hexc("#2A2420"), kit.hexc("#4B3F36"))
        return c, 0.55, 0.0, n * 0.002
    kit.material("dentro", dentro, dust=0.3)
    kit.material("vime", kit.wood("#3D2914", "#8E6B3B", rough=0.85, wear="#B99865", gap=0.003), dust=0.45)


def egg(p, at, high, wide, tilt, turn, mat="casca"):
    old = p.xf
    p.xf = Matrix.Translation(V(at)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(tilt, 4, "X")
    prof = []
    for i in range(10):
        t = i / 9
        r = math.sin(math.pi * t) ** 0.8 * (1.0 - 0.22 * t) * wide
        prof.append((r, high * (0.5 - 0.5 * math.cos(math.pi * t))))
    k = rnd.uniform(0, 6)
    p.lathe(prof, (0, 0, 0), mat, sides=14, wob=lambda a, z: 1.0 + 0.05 * math.sin(a * 3 + z * 11 + k))
    p.xf = old


def fio(p, pts, thick=0.007, mat="seda"):
    p.tube(pts, thick, mat, sides=4)


def postura(p):
    ovos = [((-0.28, -0.1, -0.02), 0.98, 0.32, 0.16, 0.3), ((0.3, -0.05, -0.02), 0.84, 0.29, -0.2, 2.2), ((0.02, 0.33, -0.02), 0.72, 0.26, 0.28, 4.4)]
    for at, h, w, tilt, turn in ovos:
        egg(p, at, h, w, tilt, turn)
    # a seda que prende os ovos no chao
    p.lathe([(0.0, 0.07), (0.3, 0.085), (0.52, 0.04), (0.66, 0.0)], (0.02, 0.05, 0), "seda", sides=18,
            wob=lambda a, z: 1.0 + 0.16 * math.sin(a * 5) + 0.09 * math.sin(a * 11))
    for at, h, w, tilt, turn in ovos:
        for i in range(9):
            a = TAU * i / 9 + rnd.uniform(-0.3, 0.3)
            top = rnd.uniform(0.25, 0.7) * h
            r = w * math.sin(math.pi * top / h) * 0.96
            up = V((at[0] + math.cos(a) * r, at[1] + math.sin(a) * r, at[2] + top))
            foot = V((at[0] + math.cos(a + 0.3) * (w + rnd.uniform(0.12, 0.34)), at[1] + math.sin(a + 0.3) * (w + rnd.uniform(0.12, 0.34)), 0.0))
            fio(p, [up, up.lerp(foot, 0.55) - V((0, 0, 0.05)), foot], rnd.uniform(0.006, 0.012))


def casulo(p):
    # pendurado: a origem e o ponto de sustentacao, no topo estreito
    prof = [(0.0, -1.36), (0.08, -1.31), (0.17, -1.18), (0.235, -0.98), (0.255, -0.76), (0.215, -0.56),
            (0.235, -0.44), (0.17, -0.3), (0.075, -0.18), (0.035, -0.07), (0.02, 0.0)]
    p.lathe(prof, (0, 0, 0), "seda", sides=13, wob=lambda a, z: 1.0 + 0.07 * math.sin(a * 4 + z * 9) + 0.04 * math.sin(a * 9 - z * 23))

    def raio(z):
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            if z0 <= z <= z1:
                return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        return 0.05
    for k in range(5):  # voltas de fio por cima
        z, a, tilt = rnd.uniform(-1.2, -0.45), rnd.uniform(0, 6), rnd.uniform(-0.16, 0.16)
        pts = []
        for i in range(15):
            t = i / 14
            zz = z + tilt * math.sin(t * TAU) + t * 0.12
            ang = a + t * TAU * 0.9
            r = raio(zz) * 1.07 + 0.008
            pts.append((math.cos(ang) * r, math.sin(ang) * r, zz))
        fio(p, pts, 0.008)


def casca(p):
    # duas metades abertas e cacos
    for at, r, h, turn, tilt in (((0, 0, 0), 0.29, 0.42, 0.0, 0.15), ((0.52, 0.18, 0.02), 0.22, 0.27, 1.9, 1.2)):
        old = p.xf
        p.xf = Matrix.Translation(V(at)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(tilt, 4, "Y")
        jag = [rnd.uniform(0.55, 1.15) for _ in range(16)]
        for scale, mat, flip in ((1.0, "casca", False), (0.93, "dentro", True)):
            def fn(u, v, scale=scale, flip=flip):
                i = int(round(u * 16)) % 16
                uu = -u if flip else u
                a = TAU * uu
                if flip:
                    i = int(round((1.0 - u) * 16)) % 16
                    i = int(round(u * 16)) % 16
                    i = (16 - i) % 16
                t = v * jag[i]
                rr = r * math.sin(min(t, 1.0) * math.pi * 0.52 + 0.05) * scale
                return V((math.cos(a) * rr, math.sin(a) * rr, h * t * t * scale + 0.01))
            p.sheet(fn, 16, 6, mat)
        p.xf = old
    for _ in range(11):
        a, far = rnd.uniform(0, TAU), rnd.uniform(0.3, 0.75)
        old = p.xf
        p.xf = Matrix.Translation(V((math.cos(a) * far, math.sin(a) * far, 0.015))) @ Matrix.Rotation(rnd.uniform(0, 6), 4, "Z") @ Matrix.Rotation(rnd.uniform(-0.5, 0.5), 4, "X")
        s = rnd.uniform(0.04, 0.11)
        p.box((s, s * 0.7, 0.012), (0, 0, 0), "casca", bevel=0.003)
        p.xf = old


def cesto(p):
    p.lathe([(0.0, 0.02), (0.22, 0.0), (0.27, 0.16), (0.31, 0.34), (0.345, 0.46), (0.31, 0.47), (0.28, 0.34), (0.2, 0.06), (0.0, 0.07)], (0, 0, 0), "vime", sides=20)
    for z, r in ((0.03, 0.232), (0.12, 0.263), (0.21, 0.285), (0.3, 0.303), (0.39, 0.327), (0.465, 0.35)):
        p.tube([(math.cos(TAU * i / 20) * r, math.sin(TAU * i / 20) * r, z) for i in range(20)], 0.016 if z < 0.45 else 0.028, "vime", sides=5, closed=True)
    for i in range(14):  # as varetas em pe
        a = TAU * i / 14
        p.tube([(math.cos(a) * 0.228, math.sin(a) * 0.228, 0.01), (math.cos(a) * 0.29, math.sin(a) * 0.29, 0.23), (math.cos(a) * 0.352, math.sin(a) * 0.352, 0.46)], 0.012, "vime", sides=4)
    p.tube([(-0.33, 0, 0.46), (-0.29, 0, 0.66), (0, 0, 0.74), (0.29, 0, 0.66), (0.33, 0, 0.46)], 0.022, "vime", sides=6)
    for _ in range(16):  # fios por cima, de um lado so
        a, b = rnd.uniform(-0.3, 1.9), rnd.uniform(-0.3, 1.9)
        top = (math.cos(a) * 0.34, math.sin(a) * 0.34, rnd.uniform(0.3, 0.5))
        end = (math.cos(b) * rnd.uniform(0.5, 0.72), math.sin(b) * rnd.uniform(0.5, 0.72), 0.0)
        mid = V(top).lerp(V(end), 0.5) - V((0, 0, rnd.uniform(0.03, 0.1)))
        fio(p, [top, mid, end], rnd.uniform(0.004, 0.009))
    p.tube([(0.28, 0.18, 0.47), (0.02, 0.02, 0.72), (-0.1, 0.33, 0.46)], 0.008, "seda", sides=4)


kit.begin()
mats()
piece = kit.Piece("c7_" + WHAT)
{"postura": postura, "casulo": casulo, "casca": casca, "cesto": cesto}[WHAT](piece)
print("OK", WHAT, piece.tris(), "tris")
piece.bake(OUT, 512, samples=6)
