"""Armadura negra no suporte: blender -b --python-exit-code 1 -P tools/k1/armadura.py -- <pasta de saida>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
OUT = sys.argv[sys.argv.index("--") + 1]
begin()


def lacquer(g):
    n = g.noise(5.0, 3.0)
    f = g.noise(70.0, 4.0)
    c = g.mix(g.step(n, 0.3, 0.75), hexc("#17191D"), hexc("#2A2D33"))
    e = g.edge(0.005) * g.step(g.noise(22.0), 0.3, 0.6)
    scr = g.step(g.noise((8.0, 160.0, 160.0), 2.0), 0.7, 0.76) * 0.5
    bare = g.math("MINIMUM", e * 0.85 + scr * 0.4, 1.0)
    c = g.mix(bare, c, hexc("#8A8F94"))
    return c, n * 0.18 + f * 0.08 + 0.22, bare * 0.9, f * 0.0004 + n * 0.0014


def lace(base, dark):
    """Cordao trancado: tramas em diagonal."""
    def f(g):
        x, y, z = g.axes()
        w = g.math("SINE", x * 520.0 + g.math("ABSOLUTE", y) * 620.0)
        c = g.mix(g.step(w, -0.5, 0.8), hexc(dark), hexc(base))
        c = g.mix(g.noise(8.0) * 0.4, c, hexc(dark))
        return c, 0.85, 0.0, w * 0.0006
    return f


material("laca", lacquer, dust=0.3, ao=0.09, bevel=0.0025)
material("aco", iron("#4A4E54", "#A5ABB0", "#5B3A26", 0.36, 0.12), dust=0.2)
material("cordao", lace("#6E2930", "#33151A"), dust=0.08, ao=0.03)
material("cordao_novo", lace("#A63B42", "#5C2026"), dust=0.0, ao=0.03)
material("couro", cloth("#2B211C", pitch=0.0, rough=0.7, fade=0.05), dust=0.15)
material("forro", cloth("#2C2F38", pitch=300.0, fade=0.12), dust=0.05)
material("madeira", wood("#38241B", "#6A4A34", 0.5, "#9A7650"), dust=0.15)
p = Piece("k1_armadura")

# ---------------------------------------------------------------- suporte
p.box((0.62, 0.56, 0.05), (0, 0, 0.055), "madeira", bevel=0.01)
for s in (-1, 1):
    p.box((0.09, 0.6, 0.03), (s * 0.24, 0, 0.015), "madeira", bevel=0.006)
p.box((0.2, 0.2, 0.05), (0, 0, 0.105), "madeira", bevel=0.012)
p.box((0.075, 0.075, 1.38), (0, 0, 0.77), "madeira", bevel=0.01)
for a in range(4):
    q = Matrix.Rotation(a * math.pi / 2, 4, "Z")
    k = p.xf
    p.xf = q
    p.box((0.03, 0.13, 0.03), (0, -0.085, 0.17), "madeira", rot=(0.8, 0, 0), bevel=0.004)
    p.xf = k
p.box((0.56, 0.06, 0.055), (0, 0, 1.325), "madeira", rot=(0, 0, 0), bevel=0.012)
p.lathe([(0.085, 0.0), (0.095, 0.01), (0.09, 0.03), (0.06, 0.07), (0.0, 0.09)], (0, 0, 1.44), "madeira", 14)


def plate(cx, a0, a1, rx0, ry0, z0, rx1, ry1, z1, mat="laca", n=10, lip=0.006, thick=0.005, cy=0.0, row=(0, 0.1, 0.85, 1.0), turn=0.0, res=1.0):
    """Lamina curva: do alto (0) para a barra (1), com a borda virada para fora."""
    c, s_ = math.cos(turn), math.sin(turn)
    def f(u, v):
        a = lerp(a0, a1, u)
        k = lip * smooth(0.85, 1.0, v) + lip * 0.35 * smooth(0.12, 0.0, v)
        rx, ry = lerp(rx0, rx1, v) + k, lerp(ry0, ry1, v) + k
        x, y = math.sin(a) * rx, -math.cos(a) * ry
        return (cx + x * c - y * s_, cy + x * s_ + y * c, lerp(z0, z1, v))
    # frente para fora: du x dv aponta para fora quando v desce... (invertido abaixo)
    q = p.sheet(lambda u, v: f(1 - u, v), n, len(row) - 1, mat, thick=thick, cheap=True, vs_=list(row), grain=lambda u, v: (u * abs(a1 - a0) * rx1, v * abs(z1 - z0), 0), res=res)
    return f


def ties(f0, f1, us, mat="cordao", w=0.011, v0=0.6, v1=0.3, new=None):
    """Cordoes que ligam a barra de uma lamina ao meio da de baixo."""
    for i, u in enumerate(us):
        a, b = Vector(f0(u, v0)), Vector(f0(u, 1.0))
        c, d = Vector(f1(u, v1)), Vector(f1(u, v1 + 0.18))
        e = 0.02
        du = (Vector(f0(min(1, u + e), 0.8)) - Vector(f0(max(0, u - e), 0.8)))
        n = Vector((0, 0, 1)).cross(du).normalized()
        if n.dot(Vector((a.x, a.y, 0)) - Vector(f0.c if hasattr(f0, "c") else (0, 0, 0))) < 0:
            n = -n
        ribbon(p, [a + n * 0.0015, b + n * 0.004, c + n * 0.003, d + n * 0.0015], w, new if new and i in new[1] else mat, normal=[n] * 4, thick=0.003, res=1.3, lace=True) if not new else ribbon(p, [a + n * 0.0015, b + n * 0.004, c + n * 0.003, d + n * 0.0015], w, new[0] if i in new[1] else mat, normal=[n] * 4, thick=0.003, res=1.3, lace=True)


# ---------------------------------------------------------------- torso
rows = 7
prof = lambda t: (lerp(0.178, 0.208, smooth(0, 0.75, t)) - 0.006 * smooth(0.8, 1, t), lerp(0.13, 0.152, smooth(0, 0.7, t)))
last = None
for i in range(rows):  # de baixo para cima, cada uma por cima da anterior
    t = i / (rows - 1)
    z = 0.955 + i * 0.047
    rx, ry = prof(t)
    f = plate(0, -math.pi, math.pi, rx - 0.004, ry - 0.004, z + 0.066, rx + 0.004, ry + 0.004, z, n=20, row=(0, 0.82, 1.0))
    if last:
        ties(f, last, [k / 22 + 0.023 for k in range(22) if k % 11 not in (5,)] if i in (2, 4) else [k / 11 + 0.045 for k in range(11)], v0=0.55, v1=0.35)
    last = f
# peito alto e costas
for back in (0, 1):
    turn = math.pi * back
    def chest(u, v, turn=turn, back=back):
        a = lerp(0.82, -0.82, u)
        top = 1.415 - 0.075 * math.cos(a * 1.9) * (1 if not back else 0.3)
        z = lerp(top, 1.29, v)
        k = 0.007 * smooth(0.12, 0.0, v) + 0.005 * smooth(0.9, 1, v)
        ry = lerp(0.118, 0.155, smooth(0, 1, v)) + k
        rx = lerp(0.165, 0.209, v) + k
        x, y = math.sin(a) * rx, -math.cos(a) * ry
        return (x * math.cos(turn) - y * math.sin(turn), x * math.sin(turn) + y * math.cos(turn), z)
    p.sheet(chest, 14, 5, "laca", thick=0.006, vs_=[0, 0.08, 0.3, 0.6, 0.9, 1], grain=lambda u, v: (u * 0.35, v * 0.13, 0), res=1.3)
    rim = [Vector(chest(i / 14, 0.0)) + Vector((0, 0, 0.001)) for i in range(15)]
    p.tube(rim, 0.0055, "aco", 5)
# rebites e um emblema simples, sem brasao
for s in (-1, 1):
    for z in (1.31, 1.35):
        p.lathe([(0.0, 0.006), (0.006, 0.0045), (0.009, 0.0)][::-1], (0, 0, 0), "aco", 7)
        q = p.parts[-1]
        q.vs = [Vector((s * 0.115 + v.x, -0.1335 - v.z - (0.012 if z < 1.33 else 0.004), z + v.y)) for v in q.vs]
# alcas dos ombros, assentadas na travessa
for s in (-1, 1):
    line = [(s * 0.115, -0.118, 1.385), (s * 0.13, -0.085, 1.412), (s * 0.14, 0.0, 1.42 - 0.003), (s * 0.13, 0.085, 1.412), (s * 0.115, 0.118, 1.39)]
    ribbon(p, line, 0.07, "couro", normal=[(0, -0.8, 0.6), (0, -0.4, 0.9), (0, 0, 1), (0, 0.4, 0.9), (0, 0.8, 0.6)], thick=0.012)
    p.tube([(s * 0.1, -0.13, 1.372), (s * 0.115, -0.142, 1.36), (s * 0.13, -0.13, 1.372)], 0.006, "aco", 6)
    p.tube([(s * 0.12, -0.137, 1.362), (s * 0.128, -0.166, 1.31), (s * 0.122, -0.171, 1.265)], 0.0045, "cordao", 5)
    p.lathe([(0.0, 0.012), (0.009, 0.006), (0.007, -0.012), (0.011, -0.045), (0.0, -0.046)][::-1], (s * 0.122, -0.172, 1.26), "cordao", 7)
# faixa de cintura
p.tube([(math.sin(TAU * i / 28) * 0.19, -math.cos(TAU * i / 28) * 0.143, 0.965) for i in range(28)], 0.012, "cordao", 6, closed=True)
for s in (-1, 1):
    ribbon(p, [(s * 0.004, -0.155, 0.968), (s * 0.03, -0.168, 0.945), (s * 0.035, -0.19, 0.88), (s * 0.046, -0.2, 0.83)], 0.017, "cordao", normal=(0, -1, 0.2), thick=0.004)
ball = p.lathe([(0.0, -0.017), (0.018, -0.008), (0.018, 0.008), (0.0, 0.017)], (0, -0.162, 0.966), "cordao", 9)

# ---------------------------------------------------------------- seis abas de cintura
for k in range(6):
    a = TAU * k / 6
    d = Vector((math.sin(a), -math.cos(a), 0))
    keep = p.xf
    ry = 0.146 + 0.044 * abs(math.sin(a))
    p.xf = Matrix.Translation((d.x * ry, d.y * ry, 0)) @ Matrix.Rotation(a, 4, "Z")
    last = None
    for r in range(4):
        w0, w1 = 0.078 + 0.008 * r, 0.086 + 0.008 * r
        y0, z0 = -0.012 - 0.024 * r, 0.915 - 0.062 * r
        def f(u, v, w0=w0, w1=w1, y0=y0, z0=z0, r=r):
            x = lerp(-1, 1, u)
            w = lerp(w0, w1, v)
            lip = 0.006 * smooth(0.85, 1, v)
            corner = 0.012 * abs(x) ** 6 * smooth(0.5, 1, v) if r == 3 else 0
            return (x * w, y0 - 0.028 * v - lip + 0.022 * x * x, z0 - 0.078 * v + corner)
        p.sheet(lambda u, v, f=f: f(1 - u, v), 6, 3, "laca", thick=0.005, cheap=True, vs_=[0, 0.12, 0.84, 1], grain=lambda u, v: (u * 0.17, v * 0.08, 0))
        if last:
            for u in (0.1, 0.24, 0.42, 0.58, 0.76, 0.9):
                q = [Vector(last(u, 0.6)), Vector(last(u, 1.0)), Vector(f(u, 0.42)), Vector(f(u, 0.6))]
                o = Vector((0, -1, 0.25))
                ribbon(p, [q[0] + o * 0.0015, q[1] + o * 0.004, q[2] + o * 0.002, q[3] + o * 0.001], 0.011, "cordao", normal=(0, -1, 0.25), thick=0.003, res=1.3, lace=True)
        else:  # tiras que penduram a aba na cintura
            for u in (0.2, 0.5, 0.8):
                q = Vector(f(u, 0.45))
                ribbon(p, [(q.x * 0.9, 0.0, 0.975), (q.x, y0 + 0.004, 0.925), (q.x, q.y - 0.004, q.z)], 0.014, "cordao", normal=(0, -1, 0.2), thick=0.0035, res=1.3)
        last = f
    p.xf = keep

# ---------------------------------------------------------------- ombreiras e mangas
for s in (-1, 1):
    keep = p.xf
    # linha dos ombros um pouco caida
    p.xf = Matrix.Translation((s * 0.205, 0, 1.4)) @ Matrix.Rotation(s * 0.16, 4, "Y")
    last = None
    for r in range(6):
        x0 = 0.055 + 0.1 * math.sin(min(1.0, r / 3.5) * 1.35)
        z0 = 0.012 - 0.052 * r - (0.0 if r else -0.004)
        L = 0.135 + 0.006 * r
        out_ = [0.62, 0.42, 0.26, 0.16, 0.1, 0.06][r]
        h = 0.07
        def f(u, v, x0=x0, z0=z0, L=L, out_=out_, r=r):
            y = lerp(-1, 1, u)
            lip = 0.006 * smooth(0.85, 1, v)
            return (s * (x0 + h * v * out_ + lip - 0.026 * y * y), y * (L + 0.006 * v), z0 - h * v * math.sqrt(1 - out_ ** 2) - 0.012 * y * y * (1 if r == 0 else 0.4))
        p.sheet((lambda u, v, f=f: f(u, v)) if s < 0 else (lambda u, v, f=f: f(1 - u, v)), 6, 3, "laca", thick=0.0055, cheap=True, vs_=[0, 0.12, 0.84, 1], grain=lambda u, v: (u * 0.28, v * 0.07, 0))
        q = p.parts[-1]
        if s < 0:
            q.fs = [g[::-1] for g in q.fs]
        else:
            q.fs = [g[::-1] for g in q.fs]
        if last:
            for i in range(9):
                u = 0.06 + 0.11 * i
                a = [Vector(last(u, 0.6)), Vector(last(u, 1.0)), Vector(f(u, 0.42)), Vector(f(u, 0.6))]
                o = Vector((s, 0, 0.4))
                # o cordao mais novo: um so, na ombreira esquerda
                m = "cordao_novo" if s < 0 and i == 3 else "cordao"
                ribbon(p, [a[0] + o * 0.0015, a[1] + o * 0.004, a[2] + o * 0.002, a[3] + o * 0.001], 0.0125, m, normal=(s, 0, 0.4), thick=0.003, res=1.4, lace=True)
        else:
            e = [Vector(f(i / 8, 0.0)) + Vector((0, 0, 0.002)) for i in range(9)]
            p.tube(e, 0.005, "aco", 5)
        last = f
    # tampa do ombro
    def cap(u, v):
        x, y = lerp(-0.115, 0.062, u), lerp(-1, 1, v)
        return (s * x, y * (0.075 + 0.05 * u), 0.03 - 0.05 * y * y * (1 - 0.5 * u) - 0.02 * u * u)
    p.sheet(cap, 4, 8, "laca", thick=0.006, grain=lambda u, v: (v * 0.2, u * 0.14, 0))
    q = p.parts[-1]
    if s < 0:
        q.fs = [g[::-1] for g in q.fs]
    p.xf = keep
    # manga de tecido com protecao do antebraco, pendurada
    line = [(s * 0.235, 0.0, 1.345), (s * 0.29, -0.004, 1.24), (s * 0.312, -0.01, 1.12), (s * 0.318, -0.02, 1.02), (s * 0.322, -0.034, 0.92), (s * 0.324, -0.045, 0.835)]
    p.tube(line, [0.058, 0.06, 0.056, 0.05, 0.046, 0.04], "forro", 10, res=0.8)
    for i in range(5):  # talas de aco laqueado
        t0 = -0.95 + 0.38 * i
        def tala(u, v, t0=t0):
            a = t0 + (u - 0.5) * 0.3
            z = lerp(1.03, 0.85, v)
            r = lerp(0.06, 0.05, v) + 0.004 * math.sin(u * math.pi)
            b = a + (0.55 if s > 0 else -0.55)
            return (s * lerp(0.317, 0.3235, v) + math.sin(b) * r, lerp(-0.019, -0.043, v) - math.cos(b) * r, z)
        p.sheet(lambda u, v, t=tala: t(1 - u, v), 2, 2, "laca", thick=0.004, grain=lambda u, v: (v * 0.18, u * 0.02, 0))
    for z, r in ((1.0, 0.0585), (0.88, 0.0525)):
        t = (1.03 - z) / 0.18
        c = Vector((s * lerp(0.317, 0.3235, t), lerp(-0.019, -0.043, t), z))
        p.tube([c + Vector((math.sin(TAU * i / 14) * (r + 0.005), -math.cos(TAU * i / 14) * (r + 0.005), 0)) for i in range(14)], 0.0045, "cordao", 5, closed=True)
    # placa do cotovelo e guarda da mao
    for (c, rx, rz, tilt) in (((s * 0.372, -0.012, 1.085), 0.034, 0.042, 0.0), ((s * 0.338, -0.094, 0.8), 0.036, 0.05, 1.0)):
        dirv = Vector((s, -0.25, 0.05)).normalized() if tilt == 0.0 else Vector((s * 0.35, -1, 0.05)).normalized()
        side = Vector((0, 0, 1)).cross(dirv).normalized()
        up = dirv.cross(side)
        vs, fs, n = [], [], 12
        for j, (r, d) in enumerate(((1.0, 0.0), (0.96, 0.007), (0.6, 0.017), (0.0, 0.021))):
            for i in range(n if r else 1):
                a = TAU * i / n
                vs.append(Vector(c) + side * math.cos(a) * r * rx + up * math.sin(a) * r * rz + dirv * d)
        for j in range(2):
            for i in range(n):
                a, b = j * n + i, j * n + (i + 1) % n
                fs.append([a, b, b + n, a + n])
        for i in range(n):
            fs.append([2 * n + i, 2 * n + (i + 1) % n, 3 * n])
        fs.append(list(range(n))[::-1])
        p.add(vs, fs, "laca")

# ---------------------------------------------------------------- elmo baixo de abas laterais
HZ = 1.538
def bowl(a, t):
    """a: volta, t: 0 na barra, 1 no topo"""
    r = math.cos(t * math.pi / 2) ** 0.72
    rib = 1 + 0.018 * (1 if t > 0.03 and t < 0.93 else 0) * max(0.0, math.cos(a * 10)) ** 2
    return Vector((math.sin(a) * 0.118 * r * rib, -math.cos(a) * 0.138 * r * rib, HZ + 0.145 * math.sin(t * math.pi / 2)))
ts = [0, 0.12, 0.3, 0.5, 0.7, 0.86, 0.97]
n = 40
vs, gr, fs = [], [], []
for t in ts:
    for i in range(n):
        a = TAU * i / n
        vs.append(bowl(a, t)); gr.append(Vector((a * 0.12, t * 0.2, 0)))
for j in range(len(ts) - 1):
    for i in range(n):
        a, b = j * n + i, j * n + (i + 1) % n
        fs.append([a, b, b + n, a + n])
p.add(vs, fs, "laca", gr, 1.3)
m = len(vs)
p.add([Vector((v.x * 0.95, v.y * 0.95, v.z - 0.004)) for v in vs[:n * 4]], [f[::-1] for f in fs if max(f) < n * 4], "couro", gr[:n * 4], 0.3)
p.lathe([(0.03, 0.0), (0.027, 0.007), (0.018, 0.006), (0.018, 0.013), (0.012, 0.017), (0.0, 0.0185)], (0, 0, HZ + 0.144), "aco", 14)
p.tube([bowl(TAU * i / 32, 0.0) + Vector((0, 0, 0.004)) for i in range(32)], 0.0065, "aco", 6, closed=True)
# aba da testa
def visor(u, v):
    a = lerp(1.05, -1.05, u)
    k = v * 0.058 * math.cos(a * 1.25) ** 0.7 if abs(a) < 1.2 else 0
    return (math.sin(a) * (0.12 + k * 0.6), -math.cos(a) * (0.14 + k), HZ + 0.006 - 0.02 * v + 0.004 * smooth(0.8, 1, v))
p.sheet(visor, 14, 3, "laca", thick=0.0045, vs_=[0, 0.4, 0.86, 1], grain=lambda u, v: (u * 0.26, v * 0.06, 0), res=1.3)
p.tube([Vector(visor(i / 14, 1.0)) for i in range(15)], 0.0035, "aco", 5)
# protecao do pescoco em laminas, com as pontas viradas (as abas laterais)
last = None
for r in range(4):
    a0 = 1.02
    def nape(u, v, r=r):
        a = lerp(a0, TAU - a0, u)
        R0, R1 = 0.124 + 0.021 * r, 0.152 + 0.021 * r
        k = lerp(R0, R1, v) + 0.005 * smooth(0.85, 1, v)
        e = min(u, 1 - u)
        x, y, z = math.sin(a) * k, -math.cos(a) * k * 1.06, HZ + 0.004 - 0.03 * r - 0.043 * v
        if r == 0:  # a primeira dobra para tras, dos dois lados da testa
            q = smooth(0.13, 0.0, e)
            x += math.copysign(0.036 * q, x)
            y += 0.012 * q
            z += 0.034 * q * v
        return (x, y, z)
    # a cresce no sentido contrario ao das outras folhas
    p.sheet(lambda u, v, f=nape: f(1 - u, v), 26, 3, "laca", thick=0.0045, cheap=True, vs_=[0, 0.12, 0.84, 1], us=[0, 0.03, 0.07, 0.12] + [0.12 + 0.76 * i / 13 for i in range(1, 13)] + [0.88, 0.93, 0.97, 1], grain=lambda u, v: (u * 0.6, v * 0.045, 0))
    if last:
        for i in range(15):
            u = 0.05 + 0.9 * i / 14
            q = [Vector(last(u, 0.55)), Vector(last(u, 1.0)), Vector(nape(u, 0.45)), Vector(nape(u, 0.66))]
            o = Vector((q[1].x, q[1].y, 0.05)).normalized()
            ribbon(p, [q[0] + o * 0.0015, q[1] + o * 0.004, q[2] + o * 0.002, q[3] + o * 0.001], 0.0095, "cordao", normal=[o] * 4, thick=0.0028, res=1.3, lace=True)
    last = nape
# cordao do queixo, solto no vao do pescoco
for s in (-1, 1):
    p.tube([(s * 0.09, -0.06, HZ - 0.012), (s * 0.07, -0.1, HZ - 0.075), (s * 0.02, -0.112, HZ - 0.115)], 0.0045, "cordao", 5)
p.lathe([(0.0, -0.011), (0.011, -0.004), (0.011, 0.004), (0.0, 0.011)], (0, -0.113, HZ - 0.117), "cordao", 8)
for s in (-1, 1):
    p.tube([(s * 0.004, -0.113, HZ - 0.125), (s * 0.012, -0.118, HZ - 0.175)], [0.0045, 0.006], "cordao", 5)
if "--sem" in sys.argv:
    print("tris", p.tris())
p.bake(OUT, 2048, samples=5, texel_margin=0.002)
