"""Pecas de C3 (mina abandonada). A vagoneta.
Uso: blender -b -t 4 -P c3.py -- <saida> vagoneta"""
import bmesh, math, os, random, sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "k1"))
import kit

OUT, WHAT = sys.argv[sys.argv.index("--") + 1:][:2]
rnd = random.Random(53)
V = Vector


def mats():
    kit.material("tabua", kit.wood("#3A2A1D", "#7A5C3E", rough=0.8, wear="#B39A74", gap=0.004), dust=0.4)
    kit.material("viga", kit.wood("#2A1F17", "#54402C", rough=0.84, wear="#8A765C", gap=0.004), dust=0.4)
    kit.material("ferro", kit.iron("#46474A", "#9A9DA1", "#7A4326", rough=0.55, rusty=0.65), dust=0.2)
    kit.material("roda", kit.iron("#33292420"[:7], "#9A948C", "#7A4526", rough=0.55, rusty=0.85), dust=0.15)

    def pedra(g):
        n = g.noise(14.0, 6.0, 0.65)
        c = g.mix(g.step(n, 0.3, 0.75), kit.hexc("#2F3033"), kit.hexc("#6E6B66"))
        c = g.mix(g.edge(0.006) * 0.5, c, kit.hexc("#9C978E"))
        return c, n * 0.15 + 0.8, 0.0, n * 0.006
    kit.material("pedra", pedra, dust=0.5)

    def veio(g):
        n = g.noise(22.0, 3.0)
        c = g.mix(g.step(n, 0.35, 0.7), kit.hexc("#4A2468"), kit.hexc("#A66BD6"))
        return c, n * 0.2 + 0.12, 0.1, n * 0.001
    kit.material("ametista", veio, dust=0.05)


def hexa(p, c, mat, bevel=0.006, long=None):
    """Bloco de 8 cantos: c = 4 da face de baixo e os 4 de cima, na mesma ordem."""
    b = bmesh.new()
    vs = [b.verts.new(V(q)) for q in c]
    for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        b.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    if bevel:
        bmesh.ops.bevel(b, geom=list(b.edges), offset=bevel, segments=1, affect="EDGES", profile=0.5)
    b.verts.index_update()
    pts = [v.co.copy() for v in b.verts]
    mid = sum(pts, V()) / len(pts)
    a = long if long is not None else (V(c[1]) - V(c[0]))
    a = a.normalized()
    s = a.orthogonal().normalized()
    t = a.cross(s)
    grain = [V(((q - mid).dot(a), (q - mid).dot(s), (q - mid).dot(t))) for q in pts]
    p.add([q for q in pts], [[v.index for v in f.verts] for f in b.faces], mat, grain, smooth=False)
    b.free()


# a caixa: mais estreita embaixo
Z0, Z1 = 0.37, 1.04
W0, W1 = 0.305, 0.455   # meia largura
L0, L1 = 0.50, 0.66     # meio comprimento


def wx(z): return W0 + (W1 - W0) * (z - Z0) / (Z1 - Z0)
def ly(z): return L0 + (L1 - L0) * (z - Z0) / (Z1 - Z0)


def rivet(p, at, n, r=0.011):
    n = V(n).normalized()
    old = p.xf
    p.xf = Matrix.Translation(V(at)) @ n.to_track_quat("Z", "Y").to_matrix().to_4x4()
    p.lathe([(r, -0.002), (r * 0.6, r * 0.75), (0.0, r * 0.95)], (0, 0, 0), "ferro", sides=5, res=0.6)
    p.xf = old


def tub(p):
    T = 0.028  # grossura da tabua
    rows = 4
    for side in (-1, 1):  # laterais (compridas, em y)
        for i in range(rows):
            za, zb = Z0 + (Z1 - Z0) * i / rows + 0.005, Z0 + (Z1 - Z0) * (i + 1) / rows - 0.003
            j = rnd.uniform(-0.004, 0.004)
            c = []
            for z in (za, zb):
                x = side * (wx(z) + j)
                c += [(x, -ly(z), z), (x, ly(z), z), (x - side * T, ly(z) - T, z), (x - side * T, -ly(z) + T, z)]
            hexa(p, c, "tabua")
    for end in (-1, 1):  # testeiras
        for i in range(rows):
            za, zb = Z0 + (Z1 - Z0) * i / rows + 0.005, Z0 + (Z1 - Z0) * (i + 1) / rows - 0.003
            c = []
            for z in (za, zb):
                y = end * ly(z)
                c += [(-wx(z) + T, y, z), (wx(z) - T, y, z), (wx(z) - T, y - end * T, z), (-wx(z) + T, y - end * T, z)]
            hexa(p, c, "tabua")
    # fundo
    for i in range(5):
        xa, xb = -W0 + i * 2 * W0 / 5 + 0.004, -W0 + (i + 1) * 2 * W0 / 5 - 0.004
        hexa(p, [(xa, -L0, Z0 - 0.03), (xb, -L0, Z0 - 0.03), (xb, L0, Z0 - 0.03), (xa, L0, Z0 - 0.03),
                 (xa, -L0, Z0), (xb, -L0, Z0), (xb, L0, Z0), (xa, L0, Z0)], "tabua", long=V((0, 1, 0)))

    def strap(a, b, n, wide=0.052, thick=0.012, riv=3):
        a, b, n = V(a), V(b), V(n).normalized()
        d = (b - a).normalized()
        s = n.cross(d).normalized() * wide / 2
        o = n * thick
        hexa(p, [a - s - n * 0.004, a + s - n * 0.004, b + s - n * 0.004, b - s - n * 0.004,
                 a - s + o, a + s + o, b + s + o, b - s + o], "ferro", bevel=0, long=d)
        for k in range(riv):
            t = (k + 0.5) / riv
            rivet(p, a.lerp(b, t) + o, n)

    ny = V((0, -1, 0))
    for side in (-1, 1):
        nx = V((side, 0, -(W1 - W0) / (Z1 - Z0))).normalized()
        for y in (-0.21, 0.21):  # duas cintas em cada lateral
            strap((side * wx(Z0), y, Z0), (side * wx(Z1), y, Z1), nx)
        for end in (-1, 1):  # cantoneiras
            a = V((side * wx(Z0), end * (ly(Z0) - 0.035), Z0))
            b = V((side * wx(Z1), end * (ly(Z1) - 0.035), Z1))
            strap(a, b, nx, wide=0.07, riv=4)
            ne = V((0, end, -(L1 - L0) / (Z1 - Z0))).normalized()
            a = V((side * (wx(Z0) - 0.035), end * ly(Z0), Z0))
            b = V((side * (wx(Z1) - 0.035), end * ly(Z1), Z1))
            strap(a, b, ne, wide=0.07, riv=4)
    for end in (-1, 1):
        ne = V((0, end, -(L1 - L0) / (Z1 - Z0))).normalized()
        z = Z0 + 0.34
        strap((-wx(z) + 0.02, end * ly(z), z), (wx(z) - 0.02, end * ly(z), z), ne, wide=0.045, riv=4)
    # aro de cima
    z = Z1
    for side in (-1, 1):
        hexa(p, [(side * (wx(z) - 0.04), -ly(z) - 0.012, z - 0.012), (side * (wx(z) + 0.018), -ly(z) - 0.012, z - 0.012),
                 (side * (wx(z) + 0.018), ly(z) + 0.012, z - 0.012), (side * (wx(z) - 0.04), ly(z) + 0.012, z - 0.012),
                 (side * (wx(z) - 0.04), -ly(z) - 0.012, z + 0.028), (side * (wx(z) + 0.018), -ly(z) - 0.012, z + 0.028),
                 (side * (wx(z) + 0.018), ly(z) + 0.012, z + 0.028), (side * (wx(z) - 0.04), ly(z) + 0.012, z + 0.028)], "ferro", long=V((0, 1, 0)))
        for k in range(4):
            rivet(p, (side * (wx(z) - 0.01), -ly(z) + 0.08 + k * (2 * ly(z) - 0.16) / 3, z + 0.028), (0, 0, 1))
    for end in (-1, 1):
        y = end * ly(z)
        hexa(p, [(-wx(z) + 0.04, y - end * 0.04, z - 0.012), (wx(z) - 0.04, y - end * 0.04, z - 0.012),
                 (wx(z) - 0.04, y + end * 0.016, z - 0.012), (-wx(z) + 0.04, y + end * 0.016, z - 0.012),
                 (-wx(z) + 0.04, y - end * 0.04, z + 0.026), (wx(z) - 0.04, y - end * 0.04, z + 0.026),
                 (wx(z) - 0.04, y + end * 0.016, z + 0.026), (-wx(z) + 0.04, y + end * 0.016, z + 0.026)], "ferro")


def chassis(p):
    for x in (-0.25, 0.25):
        p.box((0.085, 1.30, 0.085), (x, 0, 0.29), "viga", bevel=0.012)
        for y in (-0.645, 0.645):
            p.box((0.10, 0.03, 0.10), (x, y, 0.29), "ferro", bevel=0.006)
            rivet(p, (x, y + math.copysign(0.016, y), 0.29), (0, y, 0), 0.016)
    for y in (-0.42, 0.0, 0.42):
        p.box((0.56, 0.085, 0.045), (0, y, 0.318), "viga", bevel=0.008)
    for y in (-0.43, 0.43):
        p.tube([(-0.47, y, 0.19), (0.47, y, 0.19)], 0.027, "ferro", sides=8)
        for x in (-0.25, 0.25):
            p.box((0.11, 0.09, 0.075), (x, y, 0.215), "ferro", bevel=0.01)


def wheel(p, x, y):
    s = 1.0 if x > 0 else -1.0
    old = p.xf
    p.xf = Matrix.Translation(V((x, y, 0.19))) @ Matrix.Rotation(s * math.pi / 2, 4, "Y")
    # aro com friso por dentro (o +z local aponta para fora)
    p.lathe([(0.125, -0.028), (0.19, -0.028), (0.192, -0.016), (0.17, -0.012), (0.168, 0.028), (0.16, 0.034),
             (0.13, 0.034), (0.125, 0.026), (0.125, -0.028)], (0, 0, 0), "roda", sides=18)
    for k in range(6):
        a = math.tau * k / 6 + 0.3
        p.box((0.085, 0.032, 0.026), (math.cos(a) * 0.088, math.sin(a) * 0.088, 0.006), "roda", rot=(0, 0, a), bevel=0.008)
    p.lathe([(0.0, -0.04), (0.056, -0.04), (0.058, 0.03), (0.04, 0.046), (0.025, 0.05), (0.022, 0.066), (0.0, 0.07)], (0, 0, 0), "roda", sides=10)
    p.box((0.014, 0.075, 0.008), (0, 0, 0.066), "ferro", bevel=0.002)
    p.xf = old


def handle(p):
    y = -ly(0.9) - 0.012
    for x in (-0.28, 0.28):
        p.tube([(x, y + 0.03, 0.86), (x, y - 0.06, 0.93), (x, y - 0.085, 0.97)], 0.014, "ferro", sides=8)
        p.box((0.07, 0.014, 0.10), (x, y + 0.012, 0.86), "ferro", bevel=0.003)
    p.tube([(-0.33, y - 0.085, 0.97), (0.33, y - 0.085, 0.97)], 0.019, "viga", sides=10)
    # engate na outra ponta
    y = 0.66
    p.tube([(0, y, 0.29), (0, y + 0.06, 0.29)], 0.018, "ferro", sides=8)
    ring = [(math.cos(t) * 0.04, y + 0.095 + math.sin(t) * 0.04, 0.29) for t in [math.tau * i / 10 for i in range(10)]]
    p.tube(ring, 0.011, "ferro", sides=6, closed=True)


def chunk(p, at, r, mat, flat=0.7, sharp=False):
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=1, radius=r)
    for v in b.verts:
        v.co *= 1.0 + rnd.uniform(-0.35, 0.3)
        v.co.z *= flat
    b.verts.index_update()
    m = Matrix.Translation(V(at)) @ Matrix.Rotation(rnd.uniform(0, 6.3), 4, "Z")
    p.add([m @ v.co for v in b.verts], [[v.index for v in f.verts] for f in b.faces], mat, smooth=False)
    b.free()


def load(p):
    # quase vazia: entulho no fundo e um pedaco com o veio violeta
    for _ in range(30):
        r = rnd.uniform(0.035, 0.085)
        chunk(p, (rnd.uniform(-0.2, 0.2), rnd.uniform(-0.1, 0.42), Z0 + r * 0.4 + rnd.uniform(0.0, 0.09)), r, "pedra")
    chunk(p, (0.03, 0.2, 0.56), 0.13, "pedra")
    for a, b, rad in (((0.02, 0.18, 0.62), (-0.03, 0.14, 0.84), 0.042), ((0.07, 0.22, 0.60), (0.15, 0.22, 0.75), 0.030), ((-0.03, 0.23, 0.59), (-0.12, 0.28, 0.71), 0.024)):
        a, b = V(a), V(b)
        p.tube([a, a.lerp(b, 0.72), b], [rad, rad * 0.95, 0.002], "ametista", sides=6)


def vagoneta(p):
    tub(p)
    chassis(p)
    for x in (-0.445, 0.445):
        for y in (-0.43, 0.43):
            wheel(p, x, y)
    handle(p)
    load(p)


kit.begin()
mats()
piece = kit.Piece("c3_" + WHAT)
{"vagoneta": vagoneta}[WHAT](piece)
print("OK", WHAT, piece.tris(), "tris")
piece.bake(OUT, 1024, samples=6)
