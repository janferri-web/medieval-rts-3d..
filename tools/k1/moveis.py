"""Moveis e pertences da K1: blender -b --python-exit-code 1 -P tools/k1/moveis.py -- <pasta de saida> <pasta da arte> [nomes]"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

OUT, ART = sys.argv[sys.argv.index("--") + 1:][:2]
ONLY = sys.argv[sys.argv.index("--") + 3:]


def woods():
    material("carvalho", wood("#4A3423", "#7A5A3C", 0.62), dust=0.1)
    material("nogueira", wood("#38241B", "#5F4230", 0.46, "#8C6A4C"), dust=0.12)


def mesa():
    def wax(g, r):  # onde os antebracos encostavam a cera esta lisa
        x, y, z = g.pos()
        lean = g.step(g.math("ABSOLUTE", y), 0.2, 0.36) * g.step(g.math("ABSOLUTE", x), 0.5, 0.2)
        return r - lean * 0.3
    material("tampo", wood("#4A3423", "#7A5A3C", 0.6, wax=wax), dust=0.07)
    woods()
    p = Piece("k1_mesa")
    for i in range(3):
        p.box((1.34, 0.284, 0.05), (0, (i - 1) * 0.287, 0.705), "tampo", bevel=0.006, res=1.3)
    for s in (-1, 1):
        p.box((0.082, 0.86, 0.05), (s * 0.709, 0, 0.705), "tampo", bevel=0.009, res=1.3)
        for i in range(3):  # espigas a vista na ponta
            p.box((0.014, 0.07, 0.022), (s * 0.744, (i - 1) * 0.287, 0.705), "nogueira", bevel=0)
        x = s * 0.5
        p.box((0.075, 0.66, 0.06), (x, 0, 0.65), "carvalho", bevel=0.008)
        p.box((0.08, 0.7, 0.07), (x, 0, 0.035), "carvalho", bevel=0.012)
        for t in (-1, 1):
            p.box((0.06, 0.085, 0.57), (x, t * 0.2, 0.345), "carvalho", rot=(t * 0.1, 0, 0), bevel=0.008)
        p.box((0.05, 0.4, 0.07), (x, 0, 0.3), "carvalho", bevel=0.006)
        p.box((0.018, 0.034, 0.1), (s * 0.55, 0, 0.17), "nogueira", bevel=0.003)
    p.box((1.16, 0.045, 0.085), (0, 0, 0.17), "carvalho", bevel=0.007)
    p.box((0.05, 0.1, 0.11), (-0.5, 0, 0.17), "carvalho", bevel=0.006)
    p.box((0.05, 0.1, 0.11), (0.5, 0, 0.17), "carvalho", bevel=0.006)
    for s in (-1, 1):
        for t in (-1, 1):
            p.box((0.05, 0.1, 0.16), (s * 0.5, t * 0.09, 0.17 - 0.03), "carvalho", bevel=0.006)
    p.bake(OUT, 1024)


def banco():
    woods()
    p = Piece("k1_banco")
    p.box((0.72, 0.32, 0.05), (0, 0, 0.415), "carvalho", bevel=0.012, res=1.3)
    foot = [(-0.14, 0), (-0.075, 0), (-0.05, 0.07), (0.05, 0.07), (0.075, 0), (0.14, 0), (0.115, 0.395), (-0.115, 0.395)]
    for s in (-1, 1):
        extrude(p, foot, 0.042, (s * 0.3, 0, 0), "carvalho", axis="x", shear=s * 0.12, long=1)
        for t in (-1, 1):  # espigas no assento
            p.box((0.036, 0.05, 0.004), (s * 0.25, t * 0.06, 0.44 - 0.0021), "nogueira", bevel=0)
        p.box((0.012, 0.024, 0.075), (s * 0.312, 0, 0.19), "nogueira", bevel=0.002, rot=(0, 0, 0))
    p.box((0.68, 0.032, 0.06), (0, 0, 0.19), "carvalho", bevel=0.006)
    p.bake(OUT, 512, samples=8)


def tabuleiro():
    material("grade", picture(ART + "/grade.png", 0.5))
    material("lado", wood("#8A683F", "#B8935F", 0.5, "#D8BC8E"))
    def stone(c, k, r):
        return lambda g: (g.mix(g.step(g.noise(40.0), 0.3, 0.8), hexc(c), hexc(c, k)), g.noise(60.0) * 0.15 + r, 0.0, None)
    material("escura", stone("#1C1E22", 1.8, 0.3), dust=0.1)
    material("marfim", stone("#D9CCAE", 0.8, 0.33), dust=0.1)
    p = Piece("k1_tabuleiro")
    h, t = 0.23, 0.046
    p.box((0.46, 0.46, t - 0.002), (0, 0, (t - 0.002) / 2 - 0.0), "lado", bevel=0.004)
    p.sheet(lambda u, v: (lerp(-h + 0.003, h - 0.003, u), lerp(-h + 0.003, h - 0.003, v), t - 0.0016), 1, 1, "grade", img=True, res=1.8)
    dark = [(1, 5), (2, 5), (2, 6), (3, 6), (3, 4), (1, 3), (4, 7), (2, 3)]
    pale = [(5, 5), (5, 6), (6, 4), (5, 3), (6, 6), (4, 2), (7, 5)]
    for list_, m in ((dark, "escura"), (pale, "marfim")):
        for i, j in list_:
            at = (-0.2 + i * 0.05 + rnd.uniform(-0.002, 0.002), -0.2 + j * 0.05 + rnd.uniform(-0.002, 0.002), t - 0.0016)
            p.lathe([(0.012, 0.0), (0.0195, 0.0045), (0.0195, 0.0065), (0.012, 0.0112), (0.0, 0.0128)], at, m, 14, res=1.4)
    p.bake(OUT, 1024, samples=8)


def espadas():
    woods()
    material("treino", wood("#6B4A2E", "#A27C50", 0.5, "#C9A878"))
    material("punho", wood("#4E3524", "#7E5C3C", 0.35, "#A07C54"))
    material("couro", cloth("#2E2620", pitch=0.0, rough=0.8, fade=0.1))
    material("indigo", cloth("#3A5590", pitch=520.0, fade=0.12, depth=0.0004), dust=0.05, ao=0.03)
    material("vinho", cloth("#7E2C33", pitch=520.0, fade=0.3, depth=0.0004), dust=0.08, ao=0.03)
    p = Piece("k1_espadas_treino")
    # parede em y = 0
    p.box((1.22, 0.022, 0.075), (0, -0.011, 0.2325), "nogueira", bevel=0.006)
    p.box((1.22, 0.022, 0.075), (0, -0.011, -0.2325), "nogueira", bevel=0.006)
    HX = 0.27
    for s in (-1, 1):
        p.box((0.075, 0.026, 0.54), (s * HX, -0.024, 0), "nogueira", bevel=0.006, long=2)
        for z in (0.215, -0.215):
            p.box((0.016, 0.006, 0.016), (s * HX, -0.038, z), "nogueira", rot=(0, 0.785, 0), bevel=0)
    def bow(x, L, sag):
        return -sag * (1 - (2 * x / L) ** 2)
    def sword(L, r, z0, sag, cx, grip):
        n = 20
        pts, rad = [], []
        ends = [0, 0.006, 0.02] + [0.06 + 0.88 * i / 14 for i in range(15)] + [0.985, 0.996, 1.0]
        for t in ends:
            x = (t - 0.5) * L
            pts.append((cx + x, -0.092, z0 + bow(x, L, sag)))
            k = 1.0 - 0.22 * smooth(grip, 1.0, t)
            e = min(t, 1 - t) * L
            k *= math.sqrt(max(0.0, 1 - (1 - min(1.0, e / (r * 0.9))) ** 2)) * 0.97 + 0.03
            rad.append(r * k)
        # lamina e punho separados por material: a emenda fica sob a faixa
        cut = next(i for i, t in enumerate(ends) if t >= grip)
        p.tube(pts[:cut + 1], rad[:cut + 1], "punho", 10, oval=0.78, up=(0, 0, 1), res=1.3)
        p.tube(pts[cut:], rad[cut:], "treino", 10, oval=0.7, up=(0, 0, 1), res=1.2)
        def at(t):
            x = (t - 0.5) * L
            return Vector((cx + x, -0.092, z0 + bow(x, L, sag)))
        return at
    big = sword(1.04, 0.0195, 0.135, 0.024, 0.0, 0.29)
    small = sword(0.76, 0.0175, -0.12, 0.017, 0.0, 0.29)
    def wrap(at, t0, t1, r, m, turns, slack, L):
        """Faixa larga enrolada: cada volta um anel levemente torto."""
        for i in range(turns):
            t = lerp(t0, t1, (i + 0.5) / turns)
            w = (t1 - t0) * L / turns * 1.08
            c = at(t)
            pr = []
            for q, d in ((-0.5, 0.0), (-0.42, 0.0022), (0.0, 0.0034), (0.42, 0.0022), (0.5, 0.0)):
                pr.append((q * w, r + d + slack * (i % 2)))
            n = 14
            vs, gr, fs = [], [], []
            tilt = 0.12 * (1 if i % 2 else -1)
            for a, (x, rr) in enumerate(pr):
                for s in range(n):
                    k = TAU * s / n
                    y, z = math.sin(k) * rr * 0.8, math.cos(k) * rr
                    vs.append(c + Vector((x + z * tilt, y, z)))
                    gr.append(Vector((k * rr, x, 0)))
            for a in range(len(pr) - 1):
                for s in range(n):
                    b, e = a * n + s, a * n + (s + 1) % n
                    fs.append([b, b + n, e + n, e])
            p.add(vs, fs, m, gr, 2.0)
    wrap(big, 0.235, 0.31, 0.0195, "vinho", 3, 0.0006, 1.04)
    wrap(small, 0.2, 0.33, 0.0185, "indigo", 3, 0.0012, 0.76)
    k = small(0.265) + Vector((0, -0.0195, 0.004))
    p.lathe([(0.0, -0.009), (0.009, -0.006), (0.0115, 0.0), (0.009, 0.006), (0.0, 0.009)], k, "indigo", 9, sx=1.15, sy=0.8, res=2.0)
    ribbon(p, [k + Vector((0.004, -0.003, -0.003)), k + Vector((0.016, -0.009, -0.016)), k + Vector((0.021, -0.006, -0.036)), k + Vector((0.03, -0.004, -0.052))], 0.014, "indigo", res=2.0)
    ribbon(p, [k + Vector((-0.004, -0.003, -0.003)), k + Vector((-0.013, -0.008, -0.013)), k + Vector((-0.017, -0.004, -0.032))], 0.013, "indigo", res=2.0)
    # ganchos: o fundo de cada um encosta embaixo da espada
    for s in (-1, 1):
        for at, L, r, sag, z0 in ((big, 1.04, 0.0195, 0.024, 0.135), (small, 0.76, 0.0175, 0.017, -0.12)):
            z = z0 + bow(s * HX, L, sag) - r * 0.97 - 0.0135
            x = s * HX
            line = [(x, -0.036, z + 0.004), (x, -0.068, z - 0.001), (x, -0.092, z), (x, -0.119, z + 0.007), (x, -0.133, z + 0.026), (x, -0.137, z + 0.048)]
            p.tube(line, [0.013, 0.0125, 0.0125, 0.012, 0.011, 0.0095], "nogueira", 8)
            p.tube([(x, -0.07, z - 0.0008), (x, -0.092, z + 0.0005), (x, -0.116, z + 0.0065)], [0.0142, 0.0148, 0.0138], "couro", 8)
    p.bake(OUT, 1024, samples=8)


def tapete():
    material("la", picture(ART + "/tapete.png", 0.97, paper=0.0012), dust=0.12)
    material("franja", cloth("#7A6A50", pitch=300.0))
    p = Piece("k1_tapete")
    def f(u, v):
        x, y = lerp(-1.06, 1.06, u), lerp(-0.9, 0.9, v)
        x += 0.012 * math.sin(v * 7.0 + 1) * abs(2 * u - 1)
        y -= 0.012 * (1 - math.sin(u * 9.0)) * abs(2 * v - 1) * (1 if v > 0.5 else -1)
        return (x, y, 0.008)
    p.sheet(f, 8, 6, "la", thick=0.0078, img=True, res=1.0)
    for s in (0, 1):
        for i in range(24):
            v = (i + 0.5) / 24
            a = Vector(f(s, v)) - Vector((0, 0, 0.004))
            d = 1 if s else -1
            w, l, k = 0.022, rnd.uniform(0.03, 0.045), rnd.uniform(-0.012, 0.012)
            vs = [a + Vector((0, -w, 0)), a + Vector((0, w, 0)), Vector((min(1.1, abs(a.x) + l) * d, a.y + k, 0.0015))]
            p.add(vs, [[0, 2, 1] if s else [0, 1, 2]], "franja", res=0.7)
    p.bake(OUT, 1024, samples=4)


def bonsai():
    material("pote", lambda g: (g.mix(g.step(g.noise(14.0), 0.3, 0.75), hexc("#5B6A5A"), hexc("#7E8B76")), g.noise(30.0) * 0.3 + 0.18, 0.0, g.noise(18.0) * 0.0015))
    woods()
    material("casca", wood("#33261D", "#5E4836", 0.9, "#7D6650", gap=0.004), ao=0.06)
    material("seco", wood("#6B6156", "#8F8576", 0.9, "#A59C8C"), ao=0.04)
    material("rocha", lambda g: (g.mix(g.step(g.noise(22.0), 0.3, 0.7), hexc("#4B4C49"), hexc("#7C7D77")), 0.9, 0.0, g.noise(26.0, 6.0) * 0.006))
    material("terra", lambda g: (g.mix(g.step(g.noise(60.0), 0.4, 0.65), hexc("#2B211A"), hexc("#5A4A34")), 0.95, 0.0, g.noise(80.0) * 0.004), dust=0.0)
    def green(a, b):
        def f(g):
            x, y, z = g.pos()
            t = g.noise(26.0) * 0.6 + g.step(z, 0.7, 1.15) * 0.4
            c = g.mix(g.step(t, 0.25, 0.75), hexc(a), hexc(b))
            return g.mix(g.step(g.noise(9.0), 0.58, 0.72) * 0.5, c, hexc("#6E6238")), 0.92, 0.0, g.noise((60.0, 60.0, 14.0)) * 0.006
        return f
    material("agulha", green("#33402A", "#586539"), dust=0.2, ao=0.05)
    material("miolo", green("#1C2519", "#36422A"), dust=0.0, ao=0.07)
    p = Piece("k1_bonsai")
    # pedestal de tres pes
    p.lathe([(0.0, 0.5), (0.19, 0.5), (0.2, 0.507), (0.2, 0.523), (0.192, 0.53), (0.0, 0.53)], (0, 0, 0), "nogueira", 24)
    p.lathe([(0.165, 0.46), (0.165, 0.5)], (0, 0, 0), "nogueira", 20)
    for i in range(3):
        a = TAU * i / 3 + 0.5
        d = Vector((math.cos(a), math.sin(a), 0))
        line = [d * 0.13 + Vector((0, 0, 0.49)), d * 0.165 + Vector((0, 0, 0.42)), d * 0.15 + Vector((0, 0, 0.28)), d * 0.145 + Vector((0, 0, 0.14)), d * 0.175 + Vector((0, 0, 0.045)), d * 0.205 + Vector((0, 0, 0.0125))]
        p.tube(line, [0.024, 0.026, 0.02, 0.017, 0.018, 0.0125], "nogueira", 8)
        b = TAU * (i + 1) / 3 + 0.5
        e = Vector((math.cos(b), math.sin(b), 0))
        p.tube([d * 0.146 + Vector((0, 0, 0.17)), e * 0.146 + Vector((0, 0, 0.17))], 0.011, "nogueira", 6)
    # vaso oval
    p.lathe([(0.0, 0.545), (0.12, 0.545), (0.135, 0.532), (0.15, 0.545), (0.172, 0.6), (0.185, 0.625), (0.19, 0.633), (0.184, 0.638), (0.172, 0.63), (0.168, 0.615)], (0, 0, 0), "pote", 26, sx=1.18, sy=0.82)
    p.lathe([(0.176, 0.622), (0.12, 0.634), (0.05, 0.645), (0.0, 0.648)], (0, 0, 0), "terra", 18, sx=1.12, sy=0.78)
    # pedra abracada pelas raizes
    p.lathe([(0.0, 0.62), (0.05, 0.63), (0.058, 0.66), (0.045, 0.695), (0.02, 0.71), (0.0, 0.713)], (-0.01, 0, 0), "rocha", 11, sx=1.2, sy=0.9, wob=lambda t, z: 1 + 0.14 * math.sin(3 * t + z * 40) + 0.08 * math.sin(5 * t))
    for i, (a, l) in enumerate(((0.3, 0.125), (1.5, 0.09), (2.5, 0.13), (3.6, 0.12), (4.6, 0.085), (5.5, 0.11))):
        d = Vector((math.cos(a) * 1.15, math.sin(a) * 0.8, 0))
        p.tube([(-0.01, 0, 0.735), Vector((-0.01, 0, 0.71)) + d * 0.035, Vector((-0.01, 0, 0.672)) + d * 0.064, Vector((0, 0, 0.638)) + d * 0.088, Vector((0, 0, 0.628)) + d * l], [0.02, 0.016, 0.013, 0.0095, 0.004], "casca", 6)
    trunk = [(-0.01, 0, 0.71), (-0.035, 0.005, 0.77), (-0.09, 0.015, 0.83), (-0.125, 0.01, 0.885), (-0.1, -0.005, 0.935), (-0.03, -0.01, 0.97), (0.05, -0.005, 1.0), (0.1, 0.0, 1.04), (0.11, 0.0, 1.075)]
    p.tube(trunk, [0.036, 0.031, 0.029, 0.025, 0.022, 0.018, 0.014, 0.01, 0.006], "casca", 9, res=1.3)
    arms = [
        ([(-0.12, 0.01, 0.88), (-0.17, -0.03, 0.9), (-0.23, -0.05, 0.895), (-0.27, -0.04, 0.91)], 0.013),
        ([(-0.03, -0.01, 0.97), (0.0, -0.07, 0.965), (0.03, -0.12, 0.985)], 0.01),
        ([(0.03, -0.008, 0.99), (0.11, 0.05, 0.945), (0.2, 0.06, 0.93), (0.26, 0.04, 0.945)], 0.012),
        ([(-0.1, 0, 0.935), (-0.06, 0.07, 0.975), (-0.03, 0.12, 1.0)], 0.009),
    ]
    for pts, r in arms:
        p.tube(pts, [r * (1 - 0.6 * i / (len(pts) - 1)) for i in range(len(pts))], "casca", 6)
    # galho seco, do lado da sombra
    p.tube([(-0.085, 0.015, 0.825), (-0.14, 0.05, 0.815), (-0.185, 0.06, 0.79), (-0.235, 0.085, 0.795)], [0.009, 0.007, 0.0045, 0.0015], "seco", 5)
    p.tube([(-0.16, 0.055, 0.805), (-0.19, 0.03, 0.825), (-0.215, 0.025, 0.85)], [0.0045, 0.003, 0.001], "seco", 4)
    # copa: almofadas baixas e desiguais, com vazios, cobertas de tufos
    pads = [
        (-0.265, -0.04, 0.925, 0.085, 0.07, 0.035, 9), (-0.2, -0.075, 0.915, 0.06, 0.05, 0.028, 6), (-0.215, 0.0, 0.93, 0.05, 0.05, 0.026, 5),
        (0.25, 0.04, 0.96, 0.095, 0.08, 0.036, 10), (0.18, 0.09, 0.95, 0.06, 0.055, 0.028, 6), (0.31, -0.01, 0.955, 0.05, 0.05, 0.024, 5),
        (0.1, 0.0, 1.09, 0.1, 0.085, 0.045, 12), (0.03, -0.1, 1.0, 0.06, 0.05, 0.028, 6), (0.16, -0.05, 1.065, 0.05, 0.05, 0.026, 5), (-0.02, 0.1, 1.02, 0.055, 0.05, 0.027, 6),
    ]
    for cx, cy, cz, rx, ry, rz, n in pads:
        ph = rnd.uniform(0, 6)
        p.lathe([(0.25, -0.55), (0.85, -0.45), (1.0, 0.0), (0.72, 0.6), (0.32, 0.92), (0.0, 1.0)], (0, 0, 0), "miolo", 9, res=0.6)
        q = p.parts[-1]
        for i, v in enumerate(q.vs):
            t = math.atan2(v.y, v.x)
            k = 1 + 0.22 * math.sin(3 * t + ph) + 0.12 * math.sin(5 * t + ph * 2)
            q.vs[i] = Vector((cx + v.x * rx * k, cy + v.y * ry * k, cz + v.z * rz))
            q.grain[i] = q.vs[i] * 1.0
        for i in range(n * 3):
            t, r = rnd.uniform(0, TAU), math.sqrt(rnd.random()) * 1.05
            h = math.sqrt(max(0.0, 1 - min(1, r) ** 2))
            c = Vector((cx + math.cos(t) * rx * r, cy + math.sin(t) * ry * r, cz + rz * h * 0.8 - 0.004))
            out = Vector((math.cos(t) * r * 0.9, math.sin(t) * r * 0.9, 0.75)).normalized()
            side = out.orthogonal().normalized()
            for b in range(6):  # tufo: folhas curtas em leque
                a = TAU * b / 6 + ph
                sd = (Matrix.Rotation(a, 3, out) @ side)
                l = rnd.uniform(0.022, 0.034)
                tip = c + out * l * 0.8 + sd * l * 0.75
                w = out.cross(sd) * 0.0042
                vs = [c - w, c + w, tip]
                p.add(vs, [[0, 1, 2]], "agulha", [Vector((0, 0, 0)), Vector((0, 0.01, 0)), Vector((0.03, 0, 0))], res=0.5)
    for i in range(16):  # agulhas caidas
        t, r = rnd.uniform(0, TAU), rnd.uniform(0.07, 0.16)
        c = Vector((math.cos(t) * r * 1.1, math.sin(t) * r * 0.75, 0.6445 - max(0, r - 0.1) * 0.22))
        a = rnd.uniform(0, TAU)
        d, e = Vector((math.cos(a), math.sin(a), 0)) * 0.012, Vector((-math.sin(a), math.cos(a), 0)) * 0.0015
        p.add([c - e, c + e, c + d], [[0, 2, 1]], "seco", res=0.5)
    p.bake(OUT, 1024, samples=5)


def cama():
    woods()
    material("linho", cloth("#C2B08E", pitch=380.0, fade=0.2, depth=0.0006), dust=0.1)
    material("manta", cloth("#4B4A45", pitch=230.0, fade=0.08, depth=0.0012), dust=0.05)
    material("barra", cloth("#5E5B52", pitch=230.0, fade=0.2, depth=0.0012))
    material("tunica", cloth("#6F7276", pitch=460.0, fade=0.3), ao=0.06)
    material("debrum", cloth("#7E2C33", pitch=460.0, fade=0.2), ao=0.05, dust=0.05)
    p = Piece("k1_cama")
    W, L = 1.2, 2.12
    # cabeceira em +Y (parede), pes em -Y
    for s in (-1, 1):
        p.box((0.08, 0.08, 0.9), (s * 0.56, 1.02, 0.45), "nogueira", bevel=0.008)
        p.box((0.095, 0.095, 0.04), (s * 0.5525, 1.0125, 0.92), "nogueira", bevel=0.01)
        p.box((0.08, 0.08, 0.5), (s * 0.56, -1.02, 0.25), "nogueira", bevel=0.01)
        p.box((0.04, 1.97, 0.15), (s * 0.54, 0, 0.3), "nogueira", bevel=0.006)
        for y in (-1.02, 1.02):  # cunhas dos encaixes
            p.box((0.012, 0.03, 0.06), (s * 0.5985 - s * 0.004, y, 0.3), "carvalho", bevel=0)
    for i, z in enumerate((0.5, 0.645, 0.79)):
        p.box((1.05, 0.03, 0.135), (0, 1.02, z), "nogueira", bevel=0.005)
    p.box((1.08, 0.05, 0.05), (0, 1.02, 0.885), "nogueira", bevel=0.01)
    p.box((1.05, 0.035, 0.16), (0, -1.02, 0.34), "nogueira", bevel=0.006)
    p.box((1.06, 1.98, 0.02), (0, 0, 0.29), "carvalho", bevel=0)
    # colchao com a marca do corpo
    def bed_top(x, y):
        ex, ey = smooth(0.545, 0.44, abs(x)), smooth(0.985, 0.88, abs(y))
        dip = 0.028 * math.exp(-(x / 0.24) ** 2 - ((y + 0.05) / 0.62) ** 2)
        return 0.40 + 0.085 * math.sqrt(max(0.0, ex * ey)) - dip
    p.sheet(lambda u, v: (lerp(-0.545, 0.545, u), lerp(-0.985, 0.985, v), bed_top(lerp(-0.545, 0.545, u), lerp(-0.985, 0.985, v))), 12, 14, "linho",
        us=[0, 0.03, 0.09, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.91, 0.97, 1], grain=lambda u, v: (u * 1.1, v * 2.0, 0))
    ring = [(-0.545, -0.985), (0.545, -0.985), (0.545, 0.985), (-0.545, 0.985)]
    for i in range(4):
        a, b = ring[i], ring[(i + 1) % 4]
        p.sheet(lambda u, v: (lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(0.3, 0.40, v)), 4, 1, "linho", grain=lambda u, v: (u * 1.5, v * 0.1, 0))
    # travesseiro
    def pill(sgn):
        def f(u, v):
            a, b = 2 * u - 1, 2 * v - 1
            h = (max(0.0, 1 - abs(a) ** 3.2) * max(0.0, 1 - abs(b) ** 2.6)) ** 0.55
            pin = 1 - 0.07 * (abs(a * b)) ** 2 + 0.03
            dent = 0.03 * math.exp(-((a - 0.1) / 0.45) ** 2 - ((b + 0.1) / 0.6) ** 2)
            x, y = 0.27 * a * 1.15 * pin, 0.17 * b * pin
            base = bed_top(x * 0.8, 0.75) + 0.052
            z = base + (0.068 * h - dent if sgn > 0 else -0.045 * h)
            return (x, 0.755 + y, z + 0.018 * b)
        return f
    p.sheet(pill(1), 12, 9, "linho", grain=lambda u, v: (u * 0.6, v * 0.36, 0), res=1.2)
    lo = pill(-1)
    p.sheet(lambda u, v: lo(1 - u, v), 8, 6, "linho", grain=lambda u, v: (u * 0.6, v * 0.36, 0), res=0.5)
    # manta: cobre os pes e cai pelo lado -X, com dobras de peso
    Y0, Y1 = -0.93, 0.36
    def drape(s, y, lift=0.0):
        """s: metros de pano a partir da beira de dentro (x = .47), andando para -X."""
        wav = math.sin(y * 9.5 + 0.6 * math.sin(y * 4)) * 0.6 + math.sin(y * 17 + 1.3) * 0.25
        x = 0.5 - s
        edge = 0.562
        if x > -edge:
            top = bed_top(max(-0.5, min(0.5, x)), max(-0.93, min(0.93, y)))
            rise = 0.012 + 0.006 * wav * smooth(0.0, 0.8, s) + 0.012 * math.sin(s * 9 + y * 3) * smooth(0.1, 0.4, s) * 0.6
            z = max(top + rise, 0.47 if x < -0.44 else 0)
            rnd_ = smooth(-0.47, -edge, x)
            return Vector((x - 0.016 * rnd_, y, z - 0.045 * rnd_ ** 2 + lift))
        d = -edge - x
        k = smooth(0.0, 0.3, d)
        out = 0.018 + 0.026 * k * (wav + 0.75)
        return Vector((-edge - 0.016 - max(0.0, out * 0.9 - 0.006) * 0.62, y + 0.02 * k * math.cos(y * 9.5), 0.426 - d + lift * 0.0))
    SL = 1.37
    ss = [0, 0.04, 0.16, 0.3, 0.44, 0.58, 0.72, 0.86, 0.95, 1.01, 1.05, 1.09, 1.15, 1.23, 1.31, SL]
    lim = lambda s, y: SL - 0.02 - 0.05 * (0.5 + 0.5 * math.sin(y * 3.1 + 1))
    nv = 26
    p.sheet(lambda u, v: drape(u * lim(0, lerp(Y0, Y1, v)), lerp(Y0, Y1, v)), 1, nv, "manta", thick=-0.0,
        us=[s / SL for s in ss], grain=lambda u, v: (u * SL, v * 1.3, 0))
    q = p.parts[-1]
    q.fs = [f[::-1] for f in q.fs]
    # avesso do pano que cai (visto de baixo e pela beira)
    p.sheet(lambda u, v: drape((0.95 + u * (lim(0, lerp(Y0, Y1, v)) - 0.95)), lerp(Y0, Y1, v)) + Vector((0.006, 0, 0)), 3, 14, "manta", grain=lambda u, v: (u, v * 1.3, 0), res=0.4)
    # borda dobrada para tras, grossa
    def fold(u, v):
        s = lerp(0.0, 0.985, u) * lim(0, Y1)
        a = v * math.pi * 1.0
        y = Y1 - 0.17 + 0.17 * v if v < 0.6 else Y1 - 0.17 + 0.17 * v
        lift = 0.02 * math.sin(min(1.0, v * 1.15) * math.pi * 0.5 + 0.35) + 0.004
        w = drape(s, y)
        n = Vector((0, 0, 1)) if s < 1.0 else Vector((-1, 0, 0))
        hem = 0.018 * math.sin(math.pi * min(1, v)) + 0.008
        if v >= 1.0:
            hem = 0.0
        if v <= 0.0:
            hem = 0.003
        return w + n * hem
    p.sheet(fold, 14, 5, "barra", grain=lambda u, v: (u * SL, v * 0.17, 0))
    q = p.parts[-1]
    q.fs = [f[::-1] for f in q.fs]
    # tunica dobrada ao pe da cama, com a manga escapando
    c = Vector((0.12, -0.7, 0))
    base = drape(0.38, -0.7).z + 0.004
    rot = Matrix.Rotation(0.1, 4, "Z")
    keep = p.xf
    p.xf = Matrix.Translation(Vector((c.x, c.y, base))) @ rot
    for i, (w, l, m) in enumerate(((0.40, 0.29, "tunica"), (0.385, 0.28, "tunica"), (0.37, 0.265, "tunica"))):
        z = i * 0.021
        def lay(u, v, w=w, l=l, z=z, i=i):
            a, b = 2 * u - 1, 2 * v - 1
            r = (max(0, 1 - abs(a) ** 8) * max(0, 1 - abs(b) ** 7)) ** 0.5
            return (a * w / 2, b * l / 2 + 0.006 * (i - 1), z + 0.022 * r + 0.003 * math.sin(a * 4 + i) * r)
        p.sheet(lay, 8, 6, m, us=[0, 0.03, 0.12, 0.35, 0.65, 0.88, 0.97, 1], vs_=[0, 0.04, 0.2, 0.5, 0.8, 0.96, 1], grain=lambda u, v: (u * 0.4, v * 0.3, 0), res=1.3)
        p.box((w * 0.985, l * 0.985, 0.012), (0, 0.006 * (i - 1), z + 0.004), m, bevel=0.004)
    # gola cruzada com debrum vinho
    ribbon(p, [(-0.09, 0.13, 0.0665), (-0.045, 0.05, 0.0685), (0.0, -0.04, 0.0685), (0.03, -0.125, 0.0655)], 0.03, "debrum", normal=(0, 0, 1), thick=0.004, res=1.6)
    ribbon(p, [(0.09, 0.13, 0.0665), (0.05, 0.06, 0.0685), (0.012, -0.012, 0.0692)], 0.03, "debrum", normal=(0, 0, 1), thick=0.004, res=1.6)
    # manga
    ribbon(p, [(-0.12, -0.02, 0.046), (-0.2, -0.035, 0.044), (-0.245, -0.05, 0.026), (-0.29, -0.065, 0.012), (-0.33, -0.075, 0.009)], 0.12, "tunica", normal=(0, 0, 1), thick=0.011, res=1.3)
    ribbon(p, [(-0.325, -0.0735, 0.008), (-0.352, -0.08, 0.0075)], 0.124, "debrum", normal=(0, 0, 1), thick=0.0135, res=1.6)
    p.xf = keep
    p.bake(OUT, 1024, samples=6)


def escrivaninha():
    woods()
    material("tampo2", wood("#38241B", "#654532", 0.42, "#8C6A4C"), dust=0.08)
    material("bronze", bronze, dust=0.05)
    material("pagina_e", picture(ART + "/caderno_e.png", 0.9), dust=0.0, ao=0.03)
    material("pagina_d", picture(ART + "/caderno_d.png", 0.9), dust=0.0, ao=0.03)
    material("bloco", lambda g: (g.mix(g.step(g.math("SINE", g.axes()[2] * 5200.0), -0.5, 0.8), hexc("#8C7B5D"), hexc("#CDBE9C")), 0.95, 0.0, None), dust=0.0)
    material("couro", cloth("#4A3224", pitch=0.0, rough=0.6, fade=0.1), ao=0.05)
    material("infancia", picture(ART + "/infancia.png", 0.92), dust=0.0, ao=0.02)
    material("pedra_tinta", lambda g: (g.mix(g.noise(30.0), hexc("#1A1B1D"), hexc("#33353A")), 0.45, 0.0, None), dust=0.2)
    material("cerda", lambda g: (hexc("#1D1713"), 0.8, 0.0, None), dust=0.0)
    p = Piece("k1_escrivaninha")
    p.box((1.5, 0.68, 0.035), (0, 0, 0.7425), "tampo2", bevel=0.007, res=1.35)
    for s in (-1, 1):
        for t in (-1, 1):
            p.box((0.06, 0.06, 0.725), (s * 0.68, t * 0.28, 0.3625), "nogueira", bevel=0.006)
        p.box((0.028, 0.5, 0.14), (s * 0.68, 0, 0.645), "nogueira", bevel=0.004)
        p.box((0.035, 0.5, 0.05), (s * 0.68, 0, 0.14), "nogueira", bevel=0.006)
    p.box((1.3, 0.026, 0.14), (0, 0.28, 0.645), "nogueira", bevel=0.004)
    p.box((1.3, 0.035, 0.05), (0, 0.28, 0.14), "nogueira", bevel=0.006)
    # frente: um painel de cada lado da gaveta
    DW, DZ, DH = 0.56, 0.655, 0.105
    for s in (-1, 1):
        p.box((0.65 - DW / 2 - 0.004, 0.026, 0.13), (s * (0.65 + DW / 2 + 0.004) / 2, -0.29, 0.65), "nogueira", bevel=0.004)
        p.box((0.022, 0.54, 0.02), (s * (DW / 2 + 0.013), 0, 0.592), "nogueira", bevel=0)
    p.box((DW + 0.05, 0.026, 0.014), (0, -0.29, 0.592), "nogueira", bevel=0)
    p.group = "gaveta"
    p.box((DW - 0.004, 0.024, DH), (0, -0.292, DZ), "nogueira", bevel=0.004, res=1.2)
    for s in (-1, 1):
        p.box((0.012, 0.44, 0.08), (s * (DW / 2 - 0.012), -0.06, DZ), "carvalho", bevel=0, res=0.6)
    p.box((DW - 0.036, 0.012, 0.08), (0, 0.154, DZ), "carvalho", bevel=0, res=0.6)
    p.box((DW - 0.014, 0.44, 0.008), (0, -0.06, DZ - 0.042), "carvalho", bevel=0, res=0.8)
    p.box((0.05, 0.005, 0.062), (0, -0.306, DZ + 0.004), "bronze", bevel=0.002, res=2.0)
    p.lathe([(0.0055, 0.0), (0.0055, 0.0035), (0.0, 0.0035)], (0, 0, 0), "cerda", 8, res=0.6)
    q = p.parts[-1]
    q.vs = [Vector((v.x, -0.3085 - v.z * 0.4, DZ + 0.012 + v.y)) for v in q.vs]
    p.box((0.0045, 0.002, 0.016), (0, -0.3092, DZ + 0.001), "cerda", bevel=0, res=0.5)
    for s in (-1, 1):  # argolas
        c = Vector((s * 0.17, -0.31, DZ + 0.012))
        p.lathe([(0.0, 0.0), (0.011, 0.002), (0.013, 0.006)], (0, 0, 0), "bronze", 10)
        q = p.parts[-1]
        q.vs = [Vector((c.x + v.x, c.y + v.z, c.z + v.y)) for v in q.vs]
        p.tube([c + Vector((math.sin(TAU * i / 12) * 0.02, -0.004 - 0.003 * (1 + math.cos(TAU * i / 12)), -0.02 + math.cos(TAU * i / 12) * 0.02)) for i in range(12)], 0.0028, "bronze", 5, closed=True)
    p.group = "desenho"
    p.sheet(lambda u, v: (lerp(-0.15, 0.15, u), lerp(-0.2, 0.01, v), DZ - 0.0365 + 0.0025 * math.sin(u * 5) * v), 4, 2, "infancia", img=True, res=1.6)
    p.group = ""
    # caderno aberto
    keep = p.xf
    p.xf = Matrix.Translation((-0.1, -0.08, 0.76)) @ Matrix.Rotation(-0.09, 4, "Z")
    H = 0.27
    def page(s):
        def f(u, v):
            x = u * 0.19
            z = 0.008 + 0.026 * math.sin(min(1.0, u / 0.3) * math.pi / 2) * (1 - 0.55 * u)
            return (s * x, lerp(-H / 2, H / 2, v), z)
        return f
    for s, m in ((-1, "pagina_e"), (1, "pagina_d")):
        f = page(s)
        g_ = (lambda u, v, f=f: f(1 - u, v)) if s < 0 else f
        us = [0, 0.08, 0.17, 0.3, 0.55, 0.8, 1]
        if s < 0:
            us = [1 - u for u in us][::-1]
        p.sheet(g_, 6, 1, m, us=us, img=True, res=2.0)
        for y, flip in ((-H / 2, 0), (H / 2, 1)):
            b = [(f(u, 0)[0], f(u, 0)[2]) for u in ([0, 0.08, 0.17, 0.3, 0.55, 0.8, 1])]
            vs = [Vector((x, y, z)) for x, z in b] + [Vector((x, y, 0.003)) for x, z in b]
            fs = [[i, i + 1, 7 + i + 1, 7 + i] for i in range(6)]
            if (s > 0) == (flip == 0):
                fs = [q[::-1] for q in fs]
            p.add(vs, fs, "bloco", smooth=False)
        x, z = f(1, 0)[0], f(1, 0)[2]
        vs = [Vector((x, -H / 2, 0.003)), Vector((x, H / 2, 0.003)), Vector((x, H / 2, z)), Vector((x, -H / 2, z))]
        p.add(vs, [[0, 1, 2, 3] if s > 0 else [3, 2, 1, 0]], "bloco", smooth=False)
        p.box((0.2, H + 0.014, 0.0035), (s * 0.103, 0, 0.0018), "couro", bevel=0.001)
    # folha solta de canto dobrado
    p.sheet(lambda u, v: Vector(page(1)(0.04 + 0.92 * u, 0.02 + 0.96 * v)) + Vector((0, 0, 0.0035 + 0.006 * u * u)), 5, 1, "pagina_d", img=True, res=1.6)
    q = Vector(page(1)(0.96, 0.98)) + Vector((0, 0, 0.01))
    p.add([q + Vector((-0.036, 0, 0.0012)), q + Vector((0, -0.036, 0.0012)), q + Vector((-0.03, -0.03, 0.007))], [[0, 2, 1], [0, 1, 2]], "bloco", smooth=False)
    p.xf = keep
    # pedra de tinta e pincel
    p.box((0.075, 0.12, 0.018), (0.32, -0.02, 0.769), "pedra_tinta", bevel=0.004, rot=(0, 0, 0.15))
    p.box((0.055, 0.035, 0.001), (0.326, 0.016, 0.7786), "cerda", bevel=0, rot=(0, 0, 0.15))
    b0, b1 = Vector((0.2, -0.2, 0.7655)), Vector((0.29, -0.02, 0.783))
    p.tube([b0, lerp(b0, b1, 0.8)], 0.0045, "carvalho", 7)
    p.tube([lerp(b0, b1, 0.8), lerp(b0, b1, 0.88), b1], [0.005, 0.0062, 0.0008], "cerda", 7)
    p.bake(OUT, 1024, samples=8, groups={"gaveta": ((0, -0.292, 0.655), ""), "desenho": ((0, -0.095, 0.6185), "gaveta")})


def estante():
    woods()
    material("ferro", iron(), dust=0.05)
    material("miolo", lambda g: (g.mix(g.step(g.math("SINE", g.axes()[2] * 4200.0), -0.5, 0.8), hexc("#7F7056"), hexc("#C4B592")), 0.95, 0.0, None), ao=0.05)
    def leather(c):
        def f(g):
            x, y, z = g.axes()
            n = g.noise(38.0, 5.0)
            col = g.mix(g.step(n, 0.3, 0.75), hexc(c, 0.65), hexc(c, 1.25))
            rib = g.step(g.math("ABSOLUTE", g.math("FRACT", z * 4.6 + 0.5) - 0.5), 0.09, 0.03)
            col = g.mix(rib * 0.45, col, hexc(c, 1.9))
            col = g.mix(g.edge(0.004) * 0.55, col, hexc("#A98A66"))
            return col, n * 0.3 + 0.42, 0.0, rib * 0.003 + n * 0.0012
        return f
    for n, c in (("c_marrom", "#54382A"), ("c_preto", "#26282C"), ("c_vinho", "#5E2C2F"), ("c_indigo", "#2E3B54")):
        material(n, leather(c), ao=0.05, dust=0.3)
    material("c_linho", cloth("#A6977A", pitch=420.0), ao=0.05)
    for n in ("espada", "onda", "pedra"):
        material("l_" + n, picture(ART + "/lombada_%s.png" % n, 0.55), ao=0.04, dust=0.1)
    p = Piece("k1_estante")
    # origem no meio do verso, parede em y = 0
    for z in (-0.3, 0.02):
        p.box((1.18, 0.24, 0.026), (0, -0.125, z), "nogueira", bevel=0.005)
    for s in (-1, 1):
        x = s * 0.5
        p.box((0.026, 0.006, 0.34), (x, -0.003, -0.15), "ferro", bevel=0.002)
        for z in (-0.3, 0.02):
            p.box((0.026, 0.225, 0.006), (x, -0.1155, z - 0.016), "ferro", bevel=0.002)
            p.tube([(x, -0.006, z - 0.105 if z > 0 else z - 0.019), (x, -0.09, z - 0.075 if z > 0 else z - 0.019), (x, -0.16, z - 0.019)], 0.0055, "ferro", 5) if z > 0 else None
    def book(x, z, w, h, d, m, lean=0.0, spine=None):
        """Lombada para a frente (-Y)."""
        keep = p.xf
        p.xf = Matrix.Translation((x, 0, z)) @ Matrix.Rotation(lean, 4, "Y")
        t = 0.0035
        f = -0.012 - d
        prof = [(-w / 2, -0.012), (-w / 2, f + 0.008), (-w / 2 + w * 0.12, f + 0.002), (0, f - 0.002), (w / 2 - w * 0.12, f + 0.002), (w / 2, f + 0.008), (w / 2, -0.012)]
        vs, gr, fs = [], [], []
        for zz in (0, h):
            run = 0
            for i, (a, b) in enumerate(prof):
                if i:
                    run += math.hypot(a - prof[i - 1][0], b - prof[i - 1][1])
                vs.append(Vector((a, b, zz)))
                gr.append(Vector((run, b, zz)))
        n = len(prof)
        for i in range(n - 1):
            fs.append([i, i + 1, n + i + 1, n + i])
        p.add(vs, fs, m, gr, own="exato", res=1.4)
        p.add([Vector(v) for v in vs[n:]] , [list(range(n))], m, None, res=0.8)
        p.add([Vector((-w / 2 + t, -0.013, h + 0.0004 - 0.004)), Vector((w / 2 - t, -0.013, h + 0.0004 - 0.004)), Vector((w / 2 - t, f + 0.012, h + 0.0006)), Vector((-w / 2 + t, f + 0.012, h + 0.0006))], [[0, 3, 2, 1]], "miolo", res=0.7)
        if spine:
            k = min(w * 0.36, 0.017)
            p.sheet(lambda u, v: (lerp(-k, k, u), f - 0.0024 - 0.0006, h * 0.56 + lerp(-k, k, v) * 1.0), 1, 1, spine, img=True, res=3.0)
        p.xf = keep
    def row(z, x, items):
        for it in items:
            if isinstance(it, (int, float)):
                x += it
                continue
            w, h, d, m = it[:4]
            lean = it[4] if len(it) > 4 else 0.0
            book(x + w / 2 + (h * abs(math.sin(lean)) if lean > 0 else 0) * 0.0, z, w, h, d, m, lean, it[5] if len(it) > 5 else None)
            x += w + 0.002 + h * abs(math.sin(lean))
    row(0.033, -0.57, [(0.04, 0.265, 0.18, "c_marrom"), (0.052, 0.285, 0.19, "c_preto", 0, "l_espada"), (0.034, 0.25, 0.17, "c_linho"), (0.045, 0.27, 0.185, "c_marrom"), (0.03, 0.23, 0.16, "c_vinho"),
        0.043, (0.036, 0.24, 0.17, "c_linho", -0.17), 0.0, (0.05, 0.275, 0.19, "c_indigo", 0, "l_onda"), (0.04, 0.26, 0.18, "c_marrom"), (0.028, 0.24, 0.17, "c_linho"), (0.044, 0.25, 0.18, "c_preto"),
        0.17, (0.05, 0.27, 0.19, "c_marrom", 0, "l_pedra"), (0.036, 0.255, 0.18, "c_vinho"), (0.042, 0.28, 0.19, "c_preto")])
    row(-0.287, -0.56, [(0.046, 0.25, 0.19, "c_preto"), (0.036, 0.265, 0.18, "c_indigo"), (0.03, 0.225, 0.16, "c_linho"), (0.03, 0.225, 0.16, "c_linho"), (0.05, 0.27, 0.19, "c_marrom")])
    row(-0.287, 0.24, [(0.04, 0.255, 0.18, "c_vinho", -0.1), (0.045, 0.265, 0.19, "c_marrom"), (0.034, 0.24, 0.17, "c_linho"), (0.05, 0.27, 0.19, "c_preto")])
    # cadernos deitados no meio da prateleira de baixo
    for i, (m, a) in enumerate((("c_linho", 0.05), ("c_marrom", -0.06), ("c_linho", 0.12))):
        z = -0.287 + i * 0.03
        p.box((0.235, 0.175, 0.004), (0.02, -0.115, z + 0.002), m, bevel=0, rot=(0, 0, a))
        p.box((0.225, 0.167, 0.021), (0.02, -0.114, z + 0.0145), "miolo", bevel=0, rot=(0, 0, a), long=0)
        p.box((0.235, 0.175, 0.004), (0.02, -0.115, z + 0.027), m, bevel=0, rot=(0, 0, a))
    p.bake(OUT, 1024, samples=8)


def retrato():
    woods()
    material("verso", wood("#4A3423", "#6E5238", 0.8))
    material("arte", lambda g: (hexc("#888888"), 0.8, 0.0, None))
    p = Piece("k1_retrato")
    W, H, F, D = 0.79, 0.58, 0.05, 0.045
    p.box((W - 0.03, 0.016, H - 0.03), (0, -0.01, 0), "verso", bevel=0)
    # moldura em meia-esquadria: perfil com um degrau por dentro
    prof = [(0.0, 0.0), (0.0, -D + 0.008), (0.008, -D), (0.03, -D + 0.004), (0.036, -D + 0.014), (F, -D + 0.017), (F, -0.018)]
    c = [(-W / 2, -H / 2), (W / 2, -H / 2), (W / 2, H / 2), (-W / 2, H / 2)]
    n_ = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    for k in range(4):
        a, b = k, (k + 1) % 4
        vs, gr = [], []
        for e in (a, b):
            for i, (t, y) in enumerate(prof):
                vs.append(Vector((c[e][0] + n_[e][0] * t, y, c[e][1] + n_[e][1] * t)))
                gr.append(Vector((0.79 if e == b else 0.0, t, y)))
        m = len(prof)
        fs = [[i, m + i, m + i + 1, i + 1] for i in range(m - 1)]
        p.add(vs, fs, "nogueira", gr, 1.2, smooth=False)
    p.box((0.05, 0.004, 0.03), (0, -0.002, H / 2 - 0.02), "verso", bevel=0)
    p.group = "pintura"
    w, h = W / 2 - F + 0.003, H / 2 - F + 0.003
    p.sheet(lambda u, v: (lerp(-w, w, u), -0.0205, lerp(-h, h, v)), 1, 1, "arte", img=True)
    p.bake(OUT, 512, samples=8, art={"pintura": ART + "/retrato.jpg"})


def mascara():
    def glaze(g):
        x, y, z = g.pos()
        n = g.noise(10.0, 4.0)
        c = g.mix(g.step(n, 0.35, 0.75), hexc("#B9AC90"), hexc("#D2C6AB"))
        ax = g.math("ABSOLUTE", x)
        # escamas junto as temporas
        zone = g.step(ax, 0.05, 0.082) * g.step(z, 0.0, 0.05) * g.step(z, 0.135, 0.09)
        row = z * 95.0
        shift = g.math("MULTIPLY", g.math("FLOOR", row), 0.5)
        sx = g.math("FRACT", x * 80.0 + y * 60.0 + shift) - 0.5
        sz = g.math("FRACT", row)
        d = g.math("SQRT", sx * sx * 1.2 + (sz - 1.0) * (sz - 1.0) * 0.55)
        scale = g.step(d, 0.66, 0.46) * zone
        line = g.step(g.math("ABSOLUTE", d - 0.6), 0.1, 0.02) * zone
        c = g.mix(line * 0.75, c, hexc("#665A46"))
        # cabeca de serpente: so a curva, numa das temporas
        # fissura antiga: entra pela lateral e para antes do olho
        path = z - 0.004 - g.math("SINE", x * 150.0) * 0.0035 - (x - 0.06) * 0.62 + (g.noise(48.0, 2.0) - 0.5) * 0.013
        crack = g.step(g.math("ABSOLUTE", path), 0.0016, 0.0004) * g.step(x, 0.0665, 0.0695)
        path2 = z - 0.016 + (x - 0.082) * 1.3 + (g.noise(60.0, 2.0) - 0.5) * 0.01
        crack2 = g.step(g.math("ABSOLUTE", path2), 0.0012, 0.0003) * g.step(x, 0.079, 0.081)
        ck = g.math("MAXIMUM", crack, crack2)
        c = g.mix(ck * 0.95, c, hexc("#2A211A"))
        # boca quase apagada
        mx = x * x * 9.0
        lip = g.step(g.math("ABSOLUTE", z + 0.071 - mx), 0.0022, 0.0004) * g.step(ax, 0.031, 0.02)
        c = g.mix(lip * 0.85, c, hexc("#5E2A2E"))
        # olhos: risco vinho antigo na beira e sombra funda na orbita
        ex, ez = ax - 0.0385, z - 0.018 - (ax - 0.0385) * 0.16
        eye = g.math("SQRT", ex * ex * (1 / 0.0205 ** 2) + ez * ez * (1 / 0.0052 ** 2))
        c = g.mix(g.step(eye, 3.4, 1.0) * 0.5, c, hexc("#6E5F4C"))
        c = g.mix(g.step(eye, 1.5, 1.2) * 0.85, c, hexc("#5E2A2E"))
        # vinco do nariz, do queixo e das faces encardido
        c = g.mix(g.step(ax, 0.055, 0.095) * 0.3, c, hexc("#8C7C62"))
        c = g.mix(g.step(z, -0.085, -0.13) * 0.3, c, hexc("#8C7C62"))
        c = g.mix(g.step(g.math("ABSOLUTE", ax - 0.0135), 0.007, 0.001) * g.step(z, -0.04, -0.03) * g.step(z, 0.015, -0.012) * 0.35, c, hexc("#6E5F4C"))
        return c, n * 0.2 + 0.2, 0.0, scale * 0.0012 - ck * 0.0014 - lip * 0.0009 + n * 0.0004
    material("porcelana", glaze, dust=0.22, ao=0.05, bevel=0.002)
    material("avesso", lambda g: (g.mix(g.noise(20.0), hexc("#2A2622"), hexc("#4B443B")), 0.85, 0.0, None), dust=0.0)
    material("fundo", lambda g: (hexc("#120F0D"), 0.95, 0.0, None), dust=0.0)
    material("cordao", cloth("#6B2A30", pitch=0.0), ao=0.03)
    material("ferro", iron(), dust=0.05)
    p = Piece("k1_mascara")
    def face(x, z):
        """x em -.1...1, z em -.14...14 -> saliencia para a frente"""
        a, b = x / 0.1, z / 0.14
        dome = 0.083 * math.sqrt(max(0.0, 1 - min(1.0, abs(a) ** 2.3 * 0.93)))
        dome *= 0.8 + 0.2 * math.sqrt(max(0.0, 1 - min(1, abs(b)) ** 2.4))
        g = lambda cx, cz, sx, sz: math.exp(-((x - cx) / sx) ** 2 - ((z - cz) / sz) ** 2)
        d = dome
        d += 0.02 * g(0, -0.012, 0.011, 0.02) + 0.009 * g(0, 0.018, 0.009, 0.03)
        for s in (-1, 1):
            d += 0.008 * g(s * 0.05, -0.02, 0.022, 0.024)
            d -= 0.0095 * g(s * 0.038, 0.022, 0.026, 0.013)
            d += 0.005 * g(s * 0.036, 0.052, 0.03, 0.01)
        d += 0.006 * g(0, -0.064, 0.024, 0.009) + 0.0045 * g(0, -0.081, 0.018, 0.008) - 0.003 * g(0, -0.073, 0.03, 0.004)
        d += 0.01 * g(0, -0.112, 0.026, 0.018)
        # curva da serpente na tempora direita de quem ve
        t = max(0.0, min(1.0, (z - 0.03) / 0.075))
        cx = 0.079 - 0.018 * math.sin(t * math.pi) - 0.02 * t
        if 0.0 < t < 1.0:
            w = 0.0045 + 0.0055 * smooth(0.7, 0.88, t) * smooth(1.0, 0.93, t)
            d += 0.0042 * math.exp(-((x - cx) / w) ** 2) * smooth(0, 0.1, t)
        return d
    def outline(b):
        """meia largura do rosto na altura b (-1..1)"""
        return 0.1 * (max(0.0, 1 - abs(b) ** (2.6 if b > 0 else 2.0)) ** 0.5) * (1.0 if b > 0 else 1 - 0.16 * abs(b)) 
    EX, EZ, EW, EH = 0.0385, 0.018, 0.0205, 0.0052
    nu, nv = 30, 34
    def grid(off, back):
        vs, uvs = [], []
        for i in range(nu + 1):
            for j in range(nv + 1):
                b = lerp(-0.985, 0.985, j / nv)
                a = 2 * i / nu - 1
                a = math.copysign(abs(a) ** 0.92, a)
                x, z = a * outline(b), b * 0.14
                vs.append([x, z])
        # olhos: puxa os vertices vizinhos para a beira da fenda
        hole = set()
        for s in (-1, 1):
            for i in range(nu):
                for j in range(nv):
                    q = [i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1]
                    cx, cz = sum(vs[k][0] for k in q) / 4, sum(vs[k][1] for k in q) / 4
                    ang = 0.16 * s
                    dx, dz = cx - s * EX, cz - EZ
                    rx, rz = dx * math.cos(ang) + dz * math.sin(ang), -dx * math.sin(ang) + dz * math.cos(ang)
                    if (rx / EW) ** 2 + (rz / (EH * 1.15)) ** 2 < 1.0:
                        hole.add((i, j))
        rim = {}
        for (i, j) in hole:
            for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
                rim.setdefault(((i + a) * (nv + 1) + j + b), 0)
        for k in rim:
            x, z = vs[k]
            s = 1 if x > 0 else -1
            ang = 0.16 * s
            dx, dz = x - s * EX, z - EZ
            rx, rz = dx * math.cos(ang) + dz * math.sin(ang), -dx * math.sin(ang) + dz * math.cos(ang)
            t = math.atan2(rz / EH, rx / EW)
            rx, rz = math.cos(t) * EW, math.sin(t) * EH
            vs[k] = [s * EX + rx * math.cos(ang) - rz * math.sin(ang), EZ + rx * math.sin(ang) + rz * math.cos(ang)]
        P = [Vector((x, -0.02 - face(x, z) + off, z)) for x, z in vs]
        fs = []
        for i in range(nu):
            for j in range(nv):
                if (i, j) in hole:
                    continue
                q = [i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1]
                fs.append(q[::-1] if back else q)
        return P, fs
    front, ff = grid(0.0, False)
    inner, fb = grid(0.0055, True)
    p.add(front, ff, "porcelana", res=1.3)
    # beiras com espessura (contorno e olhos)
    count = {}
    for f in ff:
        for k in range(4):
            e = (f[k], f[(k + 1) % 4])
            count[e] = 1
    rimf = []
    m = len(front)
    for a, b in count:
        if (b, a) not in count:
            rimf.append([b, a, m + a, m + b])
    p.add(front + inner, rimf, "porcelana")
    step = p.parts[-1]
    p.add(inner, fb, "avesso", res=0.4)
    for s in (-1, 1):  # escuro por tras dos olhos
        p.sheet(lambda u, v: (s * EX + lerp(-0.03, 0.03, u), -0.055 + 0.012 * (abs(s * EX + lerp(-0.03, 0.03, u)) / 0.07) ** 2 * 2, EZ + lerp(-0.016, 0.016, v)), 1, 1, "fundo", res=0.3)
    # gancho e cordao
    p.tube([(0, 0, 0.127), (0, -0.012, 0.128), (0, -0.02, 0.133), (0, -0.021, 0.14)], [0.003, 0.0028, 0.0026, 0.0022], "ferro", 6)
    for s in (-1, 1):
        p.tube([(0, -0.014, 0.1315), (s * 0.03, -0.012, 0.112), (s * 0.066, -0.014, 0.072), (s * 0.086, -0.022, 0.04)], 0.0022, "cordao", 5)
        p.lathe([(0, -0.004), (0.0045, 0), (0, 0.004)], (s * 0.0865, -0.026, 0.038), "cordao", 6)
    print("mascara", p.tris())
    p.bake(OUT, 1024, samples=10)


JOBS = dict(mesa=mesa, banco=banco, tabuleiro=tabuleiro, espadas=espadas, tapete=tapete, bonsai=bonsai, cama=cama, escrivaninha=escrivaninha, estante=estante, retrato=retrato, mascara=mascara)
for n in ONLY or JOBS:
    begin()
    JOBS[n]()
