"""Cena do retrato: os dois irmaos de costas, em tres quartos; o mais velho corrige o cotovelo do mais novo.
blender -b -P cena_retrato.py -- <pasta>  (gera cena.png; pintura.py faz a pintura)"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
OUT = sys.argv[sys.argv.index("--") + 1]
begin()
sc = bpy.context.scene
OBJ = []


def mat(name, c, rough=0.9):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexc(c)
    b.inputs["Roughness"].default_value = rough
    return m


M = {k: mat(k, c) for k, c in dict(older="#4A2B2C", younger="#6F6A5C", skirt="#2C2A2C", skirt2="#4B4438", skin="#A57C5C", hair="#17130F", wine="#8A2A32", indigo="#3659A6", wood="#8C6236", grip="#5E4026", floor="#6A543A", wall="#8E7B5A", sash="#1E1C1E", sash2="#364963").items()}


def out(p, name, m, sub=1):
    q = p.parts[-1]
    me = bpy.data.meshes.new(name)
    me.from_pydata([v[:] for v in q.vs], [], q.fs)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.materials.append(M[m])
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    if sub:
        o.modifiers.new("s", "SUBSURF").render_levels = sub
    return o


p = Piece("x")
V = Vector


def tube(pts, r, m, sides=12, oval=1.0, up=None, sub=1):
    p.tube(pts, r, "x", sides, oval=oval, up=up)
    return out(p, m, m, sub)


def ball(c, r, m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, location=c)
    o = bpy.context.object
    o.scale = r
    o.data.materials.append(M[m])
    bpy.ops.object.shade_smooth()
    return o


def person(at, s, robe, skirt, sash, turn, look, arms, bald=0):
    """Frente do corpo em +Y (de costas para a camera). arms: [(cotovelo, punho)...] no mundo."""
    rot = Matrix.Rotation(turn, 3, "Z")
    w = lambda x, y, z: V(at) + rot @ (V((x, y, z)) * s)
    # saia larga de pregas
    n = 44
    vs, fs = [], []
    lev = [(0.95, 0.165, 0.125, 0.0), (0.8, 0.21, 0.165, 0.012), (0.5, 0.27, 0.23, 0.026), (0.15, 0.33, 0.29, 0.036), (0.02, 0.34, 0.3, 0.036)]
    for z, a, b, f in lev:
        for i in range(n):
            t = TAU * i / n
            k = 1 + (f / a) * (1 if i % 4 < 2 else -1)
            vs.append(w(math.cos(t) * a * k, math.sin(t) * b * k, z))
    for j in range(len(lev) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            fs.append([a, a + n, b + n, b])
    p.add(vs, fs, "x")
    out(p, "saia", skirt, 1)
    ring = lambda z, a, b, y=0.0: [w(math.cos(TAU * i / 20) * a, math.sin(TAU * i / 20) * b + y, z) for i in range(20)]
    def loft(rows, m):
        vs = [q for r in rows for q in r]
        fs = [[j * 20 + i, j * 20 + (i + 1) % 20, (j + 1) * 20 + (i + 1) % 20, (j + 1) * 20 + i] for j in range(len(rows) - 1) for i in range(20)]
        p.add(vs, fs, "x")
        out(p, "t", m)
    loft([ring(0.88, 0.175, 0.13), ring(0.95, 0.17, 0.125), ring(1.05, 0.172, 0.12), ring(1.2, 0.195, 0.125, -0.008), ring(1.33, 0.205, 0.115, -0.012), ring(1.41, 0.165, 0.095, -0.012), ring(1.455, 0.085, 0.075, -0.005), ring(1.47, 0.066, 0.064, 0.0)], robe)
    loft([ring(0.9, 0.183, 0.138), ring(0.93, 0.187, 0.142), ring(0.99, 0.183, 0.138), ring(1.01, 0.178, 0.13)], sash)
    for a in (-0.03, 0.035):  # no da faixa nas costas
        tube([w(0, -0.14, 0.96), w(a, -0.165, 0.93), w(a * 2.2, -0.17, 0.82)], [0.02 * s, 0.03 * s, 0.024 * s], sash, 8, 0.3)
    ball(w(0, -0.148, 0.96), (0.035 * s, 0.022 * s, 0.03 * s), sash)
    # gola
    tube([w(-0.1, 0.05, 1.45), w(-0.07, -0.045, 1.478), w(0, -0.07, 1.487), w(0.07, -0.045, 1.478), w(0.1, 0.05, 1.45)], 0.017 * s, "wall", 8)
    tube([w(0, 0, 1.42), w(0, 0.005, 1.54)], [0.056 * s, 0.05 * s], "skin", 14)
    # cabeca, um pouco virada: aparece a orelha e a macã do rosto
    hd = rot @ Matrix.Rotation(look, 3, "Z")
    c = w(0, 0.018, 1.605)
    h = lambda x, y, z: c + hd @ (V((x, y, z)) * s)
    e = Matrix.LocRotScale(c, hd, V((0.076, 0.094, 0.115)) * s)
    o = ball((0, 0, 0), (1, 1, 1), "skin"); o.matrix_world = e
    o = ball((0, 0, 0), (1, 1, 1), "skin"); o.matrix_world = Matrix.LocRotScale(h(0, 0.035, -0.055), hd, V((0.055, 0.062, 0.062)) * s)
    o = ball((0, 0, 0), (1, 1, 1), "skin"); o.matrix_world = Matrix.LocRotScale(h(0, 0.105, -0.012), hd, V((0.012, 0.018, 0.02)) * s)
    for k in (-1, 1):
        o = ball((0, 0, 0), (1, 1, 1), "skin"); o.matrix_world = Matrix.LocRotScale(h(k * 0.08, 0.0, -0.015), hd, V((0.012, 0.022, 0.032)) * s)
    o = ball((0, 0, 0), (1, 1, 1), "hair"); o.matrix_world = Matrix.LocRotScale(h(0, -0.02, 0.022), hd, V((0.083, 0.09, 0.106)) * s)
    tube([h(0, -0.06, 0.11), h(0, -0.085, 0.145), h(0, -0.075, 0.175)], [0.02 * s, 0.03 * s, 0.018 * s], "hair", 10)
    if not bald:
        tube([h(0, -0.08, 0.16), h(0.01, -0.13, 0.12), h(0.015, -0.14, 0.04)], [0.022 * s, 0.02 * s, 0.006 * s], "hair", 8)
    # bracos
    for k, (el, wr) in zip((-1, 1), arms):
        sh = w(k * 0.165, -0.008, 1.375)
        el, wr = V(el), V(wr)
        d = (wr - el).normalized()
        top, cuff = w(k * 0.085, -0.005, 1.405), el.lerp(wr, 0.7)
        line, rad = [], []
        for i in range(15):  # manga inteirica, que cai e abre no punho
            t = i / 14
            q = top.lerp(sh, t / 0.2) if t < 0.2 else (sh.lerp(el, (t - 0.2) / 0.42) if t < 0.62 else el.lerp(cuff, (t - 0.62) / 0.38))
            line.append(q - V((0, 0, 0.03 * s * smooth(0.55, 1.0, t))))
            rad.append(s * (0.058 + 0.012 * smooth(0, 0.25, t) - 0.006 * smooth(0.3, 0.6, t) + 0.036 * smooth(0.6, 1.0, t)))
        line = [line[0]] + [(line[i - 1] + line[i] * 2 + line[i + 1]) / 4 for i in range(1, 14)] + [line[-1]]
        tube(line, rad, robe, 16)
        tube([el.lerp(wr, 0.4), wr], [0.036 * s, 0.027 * s], "skin", 12)
        ball(wr + d * 0.02 * s, (0.047 * s,) * 3, "skin")
    return w


def sword(a, b, r, band, turns, lo, hi):
    """a: base do punho, b: ponta."""
    a, b = V(a), V(b)
    side = (b - a).cross(V((0, 1, 0))).normalized()
    pt = lambda t: a.lerp(b, t) + side * 0.02 * (1 - (2 * t - 1) ** 2)
    tube([pt(i / 8 * 0.29) for i in range(9)], r, "grip", 12, sub=0)
    tube([pt(0.29 + i / 12 * 0.71) for i in range(13)], [r * (1 - 0.02 * i) for i in range(13)], "wood", 12, 0.75, sub=0)
    for i in range(turns):
        t0, t1 = lo + (hi - lo) * i / turns, lo + (hi - lo) * (i + 0.93) / turns
        tube([pt(t0), pt((t0 + t1) / 2), pt(t1)], [r * 1.16, r * 1.32, r * 1.16], band, 14, sub=0)
    return pt


# mais novo, a direita, meio de perfil; mais velho atras do ombro dele, a esquerda
S2 = 0.8
hand = V((0.02, -0.18, 0.94))
yb, yt = V((0.03, -0.31, 0.84)), V((0.42, 0.32, 1.52))
pt = sword(yb, yt, 0.026, "indigo", 3, 0.12, 0.27)
gr = lambda t: pt(t)
person((0.34, 0.0, 0), S2, "younger", "skirt2", "sash2", 0.75, -0.1, [((0.02, 0.02, 0.98), gr(0.05)), ((0.46, -0.22, 1.0), gr(0.34))])
oa, ob = V((-0.60, -0.40, 0.80)), V((-0.93, 0.25, 1.62))
pt2 = sword(oa, ob, 0.029, "wine", 3, 0.2, 0.31)
person((-0.28, 0.06, 0), 1.02, "older", "skirt", "sash", -0.42, -0.55, [((-0.62, -0.02, 1.16), pt2(0.12)), ((0.0, -0.17, 1.14), (0.35, -0.235, 1.02))])
bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0)); bpy.context.object.data.materials.append(M["floor"])
bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 2.4, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(M["wall"])
for x in (-2.0, 1.55):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 2.3, 1.5)); o = bpy.context.object; o.scale = (0.14, 0.14, 3); o.data.materials.append(M["grip"])
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.7, 0.6, 0.45, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.45
l = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA")); l.data.energy = 190; l.data.size = 0.8; l.data.color = (1, 0.86, 0.66)
l.location = (-2.4, -1.9, 2.9); l.rotation_euler = (V((0.1, 0, 1.0)) - l.location).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(l)
c = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(c); sc.camera = c
c.data.lens = 50; c.location = (0.0, -2.75, 1.32)
c.rotation_euler = (V((-0.03, 0, 1.14)) - c.location).to_track_quat("-Z", "Y").to_euler()
sc.render.engine = "CYCLES"; sc.cycles.samples = 64; sc.cycles.use_denoising = False
sc.view_settings.view_transform = "Standard"
sc.render.resolution_x, sc.render.resolution_y = 1024, 716
sc.render.filepath = OUT + "/cena.png"
bpy.ops.render.render(write_still=True)
