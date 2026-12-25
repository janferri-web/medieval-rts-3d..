"""Bichos e pecas do resto do rio (R5), leves: malha por aneis e pintura feita
por contas. Uso: blender -b --python-exit-code 1 -P tools/river/bichos.py -- assets/river
Sai um GLB (sem material) + _cor.jpg + _relevo.jpg por peca. No jogo a cabeca
olha para +Z (aqui -Y) e o Z daqui e a altura."""
import bpy, math, os, random, sys
import numpy as np
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1]
rnd = random.Random(31)
TAU = math.tau
V = Vector


class Mesh:
    def __init__(self):
        self.v, self.f, self.uv = [], [], []

    def quad(self, pts, uvs):
        n = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f.append(list(range(n, n + len(pts))))
        self.uv.append(list(uvs))

    def loft(self, rings, uvs):
        """rings: listas de pontos com o mesmo tamanho; uvs: igual. Vertices
        compartilhados para sombrear liso."""
        n0, k = len(self.v), len(rings[0])
        for r in rings:
            self.v += [tuple(p) for p in r]
        for i in range(len(rings) - 1):
            for j in range(k - 1):
                a = n0 + i * k + j
                self.f.append([a, a + 1, a + k + 1, a + k])
                self.uv.append([uvs[i][j], uvs[i][j + 1], uvs[i + 1][j + 1], uvs[i + 1][j]])

    def tube(self, path, radii, sides=8, uvf=lambda s, a: (s, a), squash=(1.0, 1.0)):
        path = [V(p) for p in path]
        rings, uvs = [], []
        side = None
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            ref = V((1, 0, 0)) if abs(d.x) < 0.9 else V((0, 1, 0))
            if side is None:
                side = d.cross(ref).normalized()
            else:
                side = (side - d * side.dot(d)).normalized()
            up = d.cross(side)
            rings.append([p + (side * math.cos(TAU * j / sides) * squash[0] + up * math.sin(TAU * j / sides) * squash[1]) * radii[i] for j in range(sides + 1)])
            uvs.append([uvf(i / (len(path) - 1), j / sides) for j in range(sides + 1)])
        self.loft(rings, uvs)
        for e, ring, u in ((0, rings[0], uvs[0]), (1, rings[-1], uvs[-1])):
            if radii[-e] > 0.002:
                self.quad(ring[:-1] if e else ring[:-1][::-1], u[:-1] if e else u[:-1][::-1])

    def ball(self, c, r, uv, sides=8, scale=(1, 1, 1)):
        c = V(c)
        rings = []
        for i in range(5):
            a = -math.pi / 2 + math.pi * i / 4
            rings.append([c + V((math.cos(a) * math.cos(TAU * j / sides) * r * scale[0], math.cos(a) * math.sin(TAU * j / sides) * r * scale[1], math.sin(a) * r * scale[2])) for j in range(sides + 1)])
        self.loft(rings, [[uv] * (sides + 1)] * 5)

    def save(self, name):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.update()
        layer = me.uv_layers.new()
        for poly, uvs in zip(me.polygons, self.uv):
            poly.use_smooth = True
            for li, uv in zip(poly.loop_indices, uvs):
                layer.data[li].uv = uv
        o = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(o)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB", export_materials="NONE", export_apply=True)
        print(name, sum(len(f) - 2 for f in self.f), "triangulos")


def jpg(name, rgb):
    """rgb: (alt, larg, 3) de 0 a 1, linha 0 = topo da imagem (v = 1 no Blender)."""
    h, w = rgb.shape[:2]
    img = bpy.data.images.new("i", w, h, alpha=True)
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb[::-1], 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join(OUT, name + ".jpg")
    img.file_format = "JPEG"
    bpy.context.scene.render.image_settings.quality = 90
    img.save()
    bpy.data.images.remove(img)


def noise(w, h, cell, seed):
    r = np.random.default_rng(seed)
    gw, gh = w // cell + 2, h // cell + 2
    g = r.random((gh, gw))
    x, y = np.arange(w) / cell, np.arange(h) / cell
    xi, yi = x.astype(int), y.astype(int)
    xf, yf = x - xi, y - yi
    xf, yf = xf * xf * (3 - 2 * xf), yf * yf * (3 - 2 * yf)
    a = g[yi][:, xi] * (1 - xf) + g[yi][:, xi + 1] * xf
    b = g[yi + 1][:, xi] * (1 - xf) + g[yi + 1][:, xi + 1] * xf
    return a * (1 - yf[:, None]) + b * yf[:, None]


def normal_from(height, k):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * k
    dy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) * k
    n = np.dstack([-dx, -dy, np.ones_like(height)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def col(c):
    return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)]) / 255.0


def over(img, mask, c):
    m = np.clip(mask, 0, 1)[..., None]
    img[:] = img * (1 - m) + col(c) * m


# ------------------------------------------------------------------ peixes
# Textura 512 x 256. Corpo: u = do focinho (0) ao rabo (1), v = 1 nas costas ate
# v = 0,25 na barriga. Nadadeiras: faixa v 0..0,22.
FW, FH = 512, 256
BODY0, FIN = 0.25, 0.22


def fish(name, o):
    L = o["len"]
    m = Mesh()
    prof = o["prof"]  # [s, meia altura, meia largura, sobe] em fracao do comprimento
    body_len = o.get("body", 0.84)

    def at(s):
        for i in range(len(prof) - 1):
            a, b = prof[i], prof[i + 1]
            if a[0] <= s <= b[0]:
                k = (s - a[0]) / (b[0] - a[0])
                return [a[j] + (b[j] - a[j]) * k for j in range(1, 4)]
        return list(prof[-1][1:])

    def y_of(s):
        return (s * body_len - 0.5) * L

    stations = sorted({p[0] for p in prof} | {i / 16 for i in range(17)})
    N = 7
    for side in (-1.0, 1.0):
        rings, uvs = [], []
        for s in stations:
            hh, ww, up = at(s)
            ring, uv = [], []
            for j in range(N + 1):
                a = math.pi * j / N
                ring.append(V((side * math.sin(a) * ww * L, y_of(s), (up + math.cos(a) * hh) * L)))
                uv.append((s, 1.0 - (1.0 - BODY0) * j / N))
            rings.append(ring if side > 0 else ring[::-1])
            uvs.append(uv if side > 0 else uv[::-1])
        m.loft(rings, uvs)

    def fin(pts, fold=0.0):
        """Leque: o primeiro ponto e a raiz. Textura: x ao longo, y da raiz a ponta."""
        root = V(pts[0])
        for i in range(1, len(pts) - 1):
            k0, k1 = (i - 1) / (len(pts) - 2), i / (len(pts) - 2)
            m.quad([root, V(pts[i]), V(pts[i + 1])], [(0.5 * (k0 + k1), 0.0), (k0, FIN), (k1, FIN)])

    def top(s):
        hh, _, up = at(s)
        return V((0, y_of(s), (up + hh) * L))

    def bot(s):
        hh, _, up = at(s)
        return V((0, y_of(s), (up - hh) * L))

    for key, edge, sign in (("dorsal", top, 1), ("dorsal2", top, 1), ("anal", bot, -1)):
        for s0, s1, h, lean in o.get(key, []):
            base = [edge(s0 + (s1 - s0) * i / 4) - V((0, 0, sign * 0.01 * L)) for i in range(5)]
            tip = [p + V((0, lean * L * (0.4 + 0.6 * i / 4), sign * h * L * math.sin(math.pi * (0.22 + 0.7 * (1 - i / 4) if i else 0.2)))) for i, p in enumerate(base)]
            for i in range(4):
                m.quad([base[i], tip[i], tip[i + 1], base[i + 1]], [(i / 4, 0), (i / 4, FIN), ((i + 1) / 4, FIN), ((i + 1) / 4, 0)])
    th, tl, fork = o["tail"]  # meia altura, comprimento, fundura da forquilha
    hh, _, up = at(1.0)
    y0, z0 = y_of(1.0), up * L
    root = V((0, y0 - 0.02 * L, z0))
    outline = []
    for i in range(9):
        t = i / 8 * 2 - 1  # -1 em baixo, 1 em cima
        end = tl * (1.0 - fork * (1.0 - abs(t) ** 1.3))
        outline.append(V((0, y0 + end * L, z0 + t * th * L)))
    outline = [V((0, y0, z0 - hh * L))] + outline + [V((0, y0, z0 + hh * L))]
    fin([root] + outline)
    for s, size, drop, spread in o.get("pair", []):  # peitorais e ventrais
        hh, ww, up = at(s)
        for side in (-1, 1):
            r = V((side * ww * L * 0.85, y_of(s), (up - hh * drop) * L))
            fin([r, r + V((side * size * L * spread, size * L * 0.45, -size * L * 0.25)),
                 r + V((side * size * L * spread * 0.8, size * L * 0.95, -size * L * 0.42)),
                 r + V((side * size * L * 0.12, size * L * 0.8, -size * L * 0.15))])
    for s, drop in o.get("eye", []):
        hh, ww, up = at(s)
        r = o.get("eye_r", 0.016) * L
        for side in (-1, 1):
            c = (side * ww * L * 0.9, y_of(s), (up + hh * drop) * L)
            m.ball(c, r, (0.02, 0.11), 6)
            m.ball((c[0] + side * r * 0.62, c[1] - r * 0.15, c[2]), r * 0.55, (0.97, 0.11), 6)
    for s, drop, dy, dz, thick in o.get("barbels", []):
        hh, ww, up = at(s)
        for side in (-1, 1):
            a = V((side * ww * L * 0.8, y_of(s), (up - hh * drop) * L))
            tip = a + V((side * dy * 0.5 * L, dy * L, -dz * L))
            mid = a.lerp(tip, 0.5) + V((side * dy * 0.35 * L, -dy * 0.25 * L, -dz * 0.1 * L))
            m.tube([a, mid, tip], [thick * L, thick * 0.6 * L, 0.0006], 4, lambda s2, a2: (0.5, 0.97))
    m.save(name)

    w, h = FW, FH
    u = np.linspace(0, 1, w)[None, :].repeat(h, 0)
    v = np.linspace(1, 0, h)[:, None].repeat(w, 1)
    t = np.clip((1.0 - v) / (1.0 - BODY0), 0, 1)  # 0 costas .. 1 barriga
    img = np.zeros((h, w, 3))
    back, side, belly = o["colors"]
    img[:] = col(back)
    over(img, np.clip((t - 0.18) / 0.22, 0, 1), side)
    over(img, np.clip((t - 0.66) / 0.2, 0, 1), belly)
    img *= (0.86 + 0.28 * noise(w, h, 5, 1))[..., None]
    o["paint"](img, u, t)
    body = v >= BODY0
    scale = o.get("scales", 9)
    sx = u * w / scale
    sy = t * (h * (1 - BODY0)) / scale + (np.floor(sx) % 2) * 0.5
    d = np.hypot((sx % 1) - 0.25, (sy % 1) - 0.5)
    rim = np.clip(1 - np.abs(d - 0.55) / 0.16, 0, 1) * np.clip((u - 0.2) * 12, 0, 1) * o.get("shine", 1.0)
    img *= (1.0 - 0.2 * rim)[..., None]
    gill = np.clip(1 - np.abs(u - 0.2 - 0.035 * np.sin(t * math.pi)) / 0.006, 0, 1) * (t > 0.15)
    img *= (1.0 - 0.45 * gill)[..., None]
    mouth = np.clip(1 - np.abs(t - o.get("mouth", 0.62)) / 0.022, 0, 1) * (u < o.get("mouth_len", 0.07))
    img *= (1.0 - 0.6 * mouth)[..., None]
    # nadadeiras: raios do pe a ponta
    fv = np.clip(v / FIN, 0, 1)
    fins = np.ones((h, w, 3)) * col(o["fin"])
    fins *= (0.72 + 0.34 * np.abs(np.sin(u * o.get("rays", 14) * math.pi)) + 0.12 * fv)[..., None]
    fins *= (0.85 + 0.3 * noise(w, h, 6, 4))[..., None]
    if "fin_paint" in o:
        o["fin_paint"](fins, u, fv)
    img[~body] = fins[~body]
    eye = (v < 0.2) & (u < 0.05)
    img[eye] = col(o.get("iris", "C9A23C"))
    img[(v < 0.2) & (u > 0.94)] = col("08080A")
    img[v > 0.99] = col(back) * 0.8 if o.get("barbels") else img[v > 0.99]
    jpg(name + "_cor", img)
    height = np.where(body, np.clip(1 - d * 1.5, 0, 1) * 0.6 * o.get("shine", 1.0), np.abs(np.sin(u * o.get("rays", 14) * math.pi)) * 0.5)
    jpg(name + "_relevo", normal_from(height, 1.6))


def spots(img, u, t, n, ru, rt, c, u0=0.2, u1=0.97, t0=0.05, t1=0.6, halo=None, seed=2):
    r = random.Random(seed)
    for _ in range(n):
        x, y = r.uniform(u0, u1), r.uniform(t0, t1)
        k = r.uniform(0.7, 1.3)
        d = np.hypot((u - x) / (ru * k), (t - y) / (rt * k))
        if halo:
            over(img, np.clip((1.8 - d) * 3, 0, 1) * 0.7, halo)
        over(img, np.clip((1.0 - d) * 4, 0, 1), c)


def p_truta(img, u, t):
    spots(img, u, t, 90, 0.008, 0.022, "24180E", t1=0.55)
    spots(img, u, t, 26, 0.008, 0.022, "B23A1E", t0=0.35, t1=0.62, halo="E8D9A8", seed=5)


def p_perca(img, u, t):
    for i, x in enumerate((0.27, 0.38, 0.49, 0.6, 0.7, 0.8)):
        wob = 0.012 * np.sin(t * 9 + i)
        over(img, np.clip(1 - np.abs(u - x + wob) / (0.028 - 0.002 * i), 0, 1) * np.clip((0.78 - t) * 5, 0, 1) * 1.3, "1C2414")


def p_lucio(img, u, t):
    r = random.Random(3)
    for i in range(70):
        x, y = r.uniform(0.2, 0.95), r.uniform(0.15, 0.7)
        d = np.hypot((u - x) / 0.022, (t - y - (u - x) * 1.5) / 0.028)
        over(img, np.clip((1 - d) * 3, 0, 1) * 0.85, "C9C27E")
    over(img, np.clip(1 - np.abs(t - 0.42 - (u - 0.1) * 0.6) / 0.05, 0, 1) * (u < 0.19), "1D2412")


def p_barbo(img, u, t):
    over(img, np.clip(1 - np.abs(t - 0.45) / 0.02, 0, 1) * (u > 0.22) * 0.5, "3A2E18")


def p_siluro(img, u, t):
    m = noise(FW, FH, 24, 8) * 0.65 + noise(FW, FH, 9, 9) * 0.35
    over(img, np.clip((m - 0.52) * 7, 0, 1) * np.clip((0.75 - t) * 4, 0, 1), "14170F")
    over(img, np.clip((0.42 - m) * 7, 0, 1) * np.clip((0.75 - t) * 4, 0, 1) * 0.5, "7A7450")


def p_enguia(img, u, t):
    over(img, np.clip(1 - np.abs(t - 0.52) / 0.04, 0, 1) * 0.5, "8C7A2C")


def f_truta(f, u, fv):
    over(f, (fv > 0.8) * 0.35, "D8C088")


def f_perca(f, u, fv):
    over(f, (fv > 0.55) * 0.4, "E8602A")


FISH = {
    "r5_truta": dict(len=0.42, colors=("39401F", "9A8A44", "E6DCC0"), fin="8A7434", paint=p_truta, fin_paint=f_truta, scales=6, shine=0.5,
        prof=[[0, 0.008, 0.006, 0], [0.08, 0.055, 0.034, 0], [0.2, 0.092, 0.05, 0], [0.4, 0.11, 0.056, 0], [0.65, 0.085, 0.042, 0], [0.88, 0.042, 0.018, 0], [1, 0.036, 0.008, 0]],
        tail=(0.1, 0.17, 0.28), dorsal=[(0.42, 0.58, 0.075, 0.08)], dorsal2=[(0.8, 0.86, 0.03, 0.04)], anal=[(0.68, 0.8, 0.065, 0.07)],
        pair=[(0.23, 0.11, 0.7, 0.55), (0.55, 0.09, 0.85, 0.35)], eye=[(0.085, 0.25)]),
    "r5_perca": dict(len=0.32, colors=("2E3A1C", "7C8A3E", "DED8B0"), fin="6E6A34", paint=p_perca, fin_paint=f_perca, scales=7, iris="E0A020",
        prof=[[0, 0.012, 0.008, 0], [0.1, 0.085, 0.042, 0.005], [0.28, 0.16, 0.062, 0.015], [0.45, 0.17, 0.062, 0.01], [0.68, 0.11, 0.042, 0], [0.88, 0.048, 0.018, 0], [1, 0.045, 0.01, 0]],
        tail=(0.12, 0.17, 0.3), dorsal=[(0.26, 0.54, 0.13, 0.06)], dorsal2=[(0.57, 0.72, 0.085, 0.07)], anal=[(0.66, 0.8, 0.09, 0.07)],
        pair=[(0.26, 0.13, 0.55, 0.5), (0.3, 0.14, 0.92, 0.2)], eye=[(0.1, 0.3)], eye_r=0.024),
    "r5_lucio": dict(len=1.05, colors=("252D14", "5E6A2A", "D6D2A2"), fin="6C5E26", paint=p_lucio, scales=5, shine=0.45, mouth=0.56, mouth_len=0.15,
        prof=[[0, 0.008, 0.018, -0.008], [0.09, 0.024, 0.032, -0.006], [0.17, 0.052, 0.04, 0], [0.3, 0.072, 0.046, 0], [0.55, 0.08, 0.048, 0], [0.76, 0.066, 0.036, 0], [0.9, 0.034, 0.016, 0], [1, 0.032, 0.008, 0]],
        tail=(0.09, 0.14, 0.34), dorsal=[(0.74, 0.88, 0.075, 0.08)], anal=[(0.76, 0.9, 0.065, 0.07)],
        pair=[(0.24, 0.07, 0.8, 0.5), (0.55, 0.06, 0.9, 0.3)], eye=[(0.13, 0.55)], eye_r=0.014, rays=10,
        fin_paint=lambda f, u, fv: spots(f, u, fv, 30, 0.02, 0.09, "22280F", 0.02, 0.98, 0.1, 0.95)),
    "r5_barbo": dict(len=0.55, colors=("4A3E1E", "A8863E", "E4D6AC"), fin="A0703A", paint=p_barbo, scales=10, mouth=0.82, mouth_len=0.06,
        prof=[[0, 0.008, 0.01, -0.035], [0.09, 0.045, 0.036, -0.018], [0.22, 0.09, 0.052, 0], [0.4, 0.11, 0.058, 0.006], [0.65, 0.082, 0.042, 0], [0.88, 0.04, 0.018, 0], [1, 0.036, 0.008, 0]],
        tail=(0.12, 0.2, 0.55), dorsal=[(0.4, 0.55, 0.12, 0.09)], anal=[(0.72, 0.82, 0.08, 0.07)],
        pair=[(0.23, 0.13, 0.85, 0.6), (0.52, 0.1, 0.9, 0.35)], eye=[(0.11, 0.45)],
        barbels=[(0.035, 0.6, 0.06, 0.035, 0.006), (0.085, 0.75, 0.07, 0.06, 0.006)]),
    "r5_siluro": dict(len=1.75, colors=("1E2016", "4A4A30", "C8BE98"), fin="3A3822", paint=p_siluro, scales=9, shine=0.0, mouth=0.55, mouth_len=0.1, rays=28,
        prof=[[0, 0.012, 0.05, -0.01], [0.06, 0.042, 0.085, -0.008], [0.16, 0.078, 0.095, 0], [0.3, 0.095, 0.07, 0], [0.5, 0.078, 0.042, 0], [0.75, 0.056, 0.022, 0], [0.92, 0.04, 0.012, 0], [1, 0.03, 0.007, 0]],
        tail=(0.06, 0.13, 0.0), dorsal=[(0.3, 0.37, 0.06, 0.05)], anal=[(0.46, 0.98, 0.05, 0.04)],
        pair=[(0.21, 0.11, 0.8, 0.8), (0.42, 0.06, 0.95, 0.4)], eye=[(0.06, 0.6)], eye_r=0.007,
        barbels=[(0.03, 0.2, 0.19, 0.03, 0.006), (0.06, 0.95, 0.07, 0.05, 0.0035), (0.09, 0.95, 0.055, 0.05, 0.003)]),
    "r5_enguia": dict(len=0.8, colors=("1C1E10", "4A4420", "C8B458"), fin="35311A", paint=p_enguia, scales=4, shine=0.0, body=0.92, mouth=0.65, rays=40,
        prof=[[0, 0.006, 0.006, 0], [0.05, 0.02, 0.018, 0], [0.14, 0.03, 0.024, 0], [0.5, 0.03, 0.022, 0], [0.8, 0.022, 0.014, 0], [1, 0.012, 0.005, 0]],
        tail=(0.022, 0.07, 0.0), dorsal=[(0.35, 0.99, 0.02, 0.02)], anal=[(0.5, 0.99, 0.018, 0.02)], pair=[(0.16, 0.035, 0.3, 0.8)], eye=[(0.045, 0.45)], eye_r=0.008),
}

# ------------------------------------------------------------------ aves e sapo
# Uma paleta so: cada parte aponta para um quadrado de cor.
PAL = ["8A94A0", "D9DCDE", "23262C", "D8A636", "8C7A52", "1E5E46", "E9E6DC", "5A3A26", "9A9C9A", "6E5238",
       "4F7A2C", "33511C", "C9D070", "B06A2A", "0B0B0B", "55606C"]


def pal(name):
    i = ["cinza", "branco", "preto", "amarelo", "perna", "verde", "creme", "peito", "prata", "pardo", "sapo", "mancha", "ventre", "laranja", "olho", "asa"].index(name)
    return ((i % 4) / 4 + 0.125, 1 - (i // 4) / 4 - 0.125)


def palette():
    img = np.zeros((64, 64, 3))
    for i, c in enumerate(PAL):
        img[(i // 4) * 16:(i // 4) * 16 + 16, (i % 4) * 16:(i % 4) * 16 + 16] = col(c)
    jpg("r5_paleta_cor", img * (0.93 + 0.14 * noise(64, 64, 3, 6))[..., None])
    flat = np.zeros((16, 16, 3))
    flat[:] = (0.5, 0.5, 1.0)
    jpg("r5_paleta_relevo", flat)


def tube_c(m, path, radii, color, sides=8, squash=(1.0, 1.0)):
    c = pal(color)
    m.tube(path, radii, sides, lambda s, a: c, squash)


def ball_c(m, p, r, color, scale=(1, 1, 1), sides=8):
    m.ball(p, r, pal(color), sides, scale)


def blade_c(m, pts, color):
    """Pena chata: leque a partir do primeiro ponto."""
    for i in range(1, len(pts) - 1):
        m.quad([pts[0], pts[i], pts[i + 1]], [pal(color)] * 3)


def garca_corpo():
    m = Mesh()  # origem no pe
    for side in (-1, 1):
        x = side * 0.06
        fy = side * 0.07
        hip, knee, foot = (x, 0.06, 0.56), (x, 0.1 + fy * 0.5, 0.32), (x, fy, 0.012)
        tube_c(m, [hip, knee, foot], [0.022, 0.012, 0.011], "perna", 6)
        for a in (-0.55, 0.0, 0.55, math.pi):
            tube_c(m, [foot, (x + math.sin(a) * 0.08, fy - math.cos(a) * 0.08, 0.006)], [0.009, 0.004], "perna", 4)
    tube_c(m, [(0, -0.2, 0.76), (0, -0.12, 0.74), (0, 0.04, 0.69), (0, 0.18, 0.64), (0, 0.3, 0.58)], [0.035, 0.105, 0.125, 0.082, 0.02], "cinza", 10, (0.82, 1.0))
    for side in (-1, 1):  # asa fechada e penas do rabo
        x = side * 0.1
        blade_c(m, [V((x * 0.8, -0.14, 0.79)), V((x * 1.1, -0.04, 0.69)), V((x, 0.14, 0.62)), V((x * 0.5, 0.38, 0.52)), V((x * 0.45, 0.2, 0.69)), V((x * 0.8, 0.0, 0.79))], "asa")
        for k in range(3):
            blade_c(m, [V((x * 0.45, 0.16 + k * 0.04, 0.66 - k * 0.02)), V((x * 0.35, 0.36 + k * 0.03, 0.53 - k * 0.025)), V((x * 0.3, 0.42 + k * 0.02, 0.5 - k * 0.04))], "preto")
    m.save("r5_garca_corpo")


def garca_pescoco():
    m = Mesh()  # origem na base do pescoco
    path = [(0, 0.02, -0.02), (0, -0.07, 0.07), (0, -0.05, 0.17), (0, -0.01, 0.26), (0, -0.04, 0.34), (0, -0.1, 0.36)]
    tube_c(m, path, [0.05, 0.034, 0.025, 0.023, 0.026, 0.03], "branco", 8)
    tube_c(m, [(0, -0.102, 0.05), (0, -0.085, 0.17), (0, -0.045, 0.26), (0, -0.075, 0.325)], [0.004, 0.005, 0.005, 0.003], "preto", 4)
    ball_c(m, (0, -0.13, 0.362), 0.04, "branco", (0.82, 1.2, 0.85))
    for side in (-1, 1):
        tube_c(m, [(side * 0.028, -0.13, 0.382), (side * 0.02, -0.08, 0.388), (0, 0.03, 0.375)], [0.01, 0.007, 0.001], "preto", 4)
        ball_c(m, (side * 0.031, -0.15, 0.37), 0.008, "amarelo", sides=6)
        ball_c(m, (side * 0.037, -0.153, 0.37), 0.004, "olho", sides=4)
    tube_c(m, [(0, -0.165, 0.357), (0, -0.23, 0.345), (0, -0.31, 0.33)], [0.017, 0.01, 0.0015], "amarelo", 6, (0.7, 1.0))
    for i in range(5):  # penas soltas do peito
        x = (i - 2) * 0.015
        blade_c(m, [V((x, -0.09, 0.05)), V((x * 1.4 - 0.008, -0.11, -0.04)), V((x * 1.8, -0.085, -0.09))], "branco")
    m.save("r5_garca_pescoco")


def pato(name, male):
    m = Mesh()  # origem na linha d'agua
    body = "prata" if male else "pardo"
    tube_c(m, [(0, -0.19, 0.04), (0, -0.14, 0.05), (0, 0.0, 0.045), (0, 0.13, 0.055), (0, 0.22, 0.1)], [0.035, 0.1, 0.12, 0.085, 0.008], body, 10, (1.0, 0.72))
    ball_c(m, (0, -0.13, 0.055), 0.085, "peito" if male else "pardo", (1.05, 1.0, 0.85), 10)
    head = "verde" if male else "pardo"
    tube_c(m, [(0, -0.14, 0.09), (0, -0.175, 0.15), (0, -0.18, 0.19)], [0.048, 0.033, 0.034], head, 8)
    if male:
        tube_c(m, [(0, -0.158, 0.118), (0, -0.165, 0.132)], [0.0435, 0.041], "branco", 8)
    ball_c(m, (0, -0.19, 0.2), 0.05, head, (0.9, 1.1, 0.9))
    for side in (-1, 1):
        ball_c(m, (side * 0.038, -0.215, 0.213), 0.008, "olho", sides=4)
        x = side * 0.1
        blade_c(m, [V((x, -0.08, 0.1)), V((x * 1.12, 0.0, 0.05)), V((x * 0.8, 0.14, 0.07)), V((x * 0.2, 0.23, 0.11)), V((x * 0.7, 0.06, 0.125))], "cinza" if male else "perna")
        blade_c(m, [V((x * 1.14, 0.02, 0.075)), V((x * 0.95, 0.1, 0.07)), V((x * 0.9, 0.04, 0.095))], "cinza")
    tube_c(m, [(0, -0.225, 0.195), (0, -0.265, 0.18), (0, -0.295, 0.175)], [0.024, 0.02, 0.012], "amarelo" if male else "laranja", 6, (1.0, 0.45))
    tube_c(m, [(0, 0.17, 0.09), (0, 0.23, 0.125), (0, 0.225, 0.155)], [0.03, 0.012, 0.002], "preto" if male else "pardo", 6)
    m.save(name)


def ra():
    m = Mesh()  # origem no apoio
    tube_c(m, [(0, -0.05, 0.028), (0, -0.025, 0.032), (0, 0.02, 0.028), (0, 0.048, 0.014)], [0.008, 0.028, 0.026, 0.004], "sapo", 10, (1.15, 0.75))
    ball_c(m, (0, -0.022, 0.017), 0.022, "ventre", (1.15, 1.3, 0.7))
    for side in (-1, 1):
        ball_c(m, (side * 0.018, -0.034, 0.047), 0.0095, "sapo")
        ball_c(m, (side * 0.022, -0.04, 0.05), 0.0055, "amarelo", sides=6)
        ball_c(m, (side * 0.025, -0.044, 0.051), 0.0028, "olho", sides=4)
        hip, knee, ankle = (side * 0.022, 0.03, 0.022), (side * 0.064, -0.002, 0.018), (side * 0.04, 0.05, 0.008)
        tube_c(m, [hip, knee], [0.015, 0.008], "sapo", 6)
        tube_c(m, [knee, ankle], [0.008, 0.005], "mancha", 6)
        tube_c(m, [(side * 0.026, -0.028, 0.022), (side * 0.04, -0.034, 0.002)], [0.0065, 0.004], "sapo", 5)
        for base, fwd in ((ankle, -1), ((side * 0.04, -0.034, 0.002), -1)):
            for a in (-0.5, 0.2, 0.9):
                tube_c(m, [base, (base[0] + side * math.sin(a) * 0.028, base[1] + fwd * math.cos(a) * 0.028, 0.002)], [0.003, 0.0016], "perna", 4)
    for i in range(9):
        ball_c(m, (rnd.uniform(-0.02, 0.02), rnd.uniform(-0.03, 0.03), 0.046), 0.0055, "mancha", (1, 1.3, 0.35), 5)
    m.save("r5_ra")


# ------------------------------------------------------------------ moluscos e madeira

def mexilhao():
    m = Mesh()  # concha meio enterrada, de pe inclinada
    for side in (-1, 1):
        rings, uvs = [], []
        for i in range(5):
            k = i / 4
            ring = []
            for j in range(9):
                a = -0.5 + (math.pi + 1.0) * j / 8
                r = (1 - k * 0.92)
                ring.append(V((side * (0.022 * math.sin(k * math.pi / 2) + 0.0015), math.cos(a) * 0.06 * r + 0.018 * k, max(math.sin(a), -0.2) * 0.038 * r + 0.012 * k)))
            rings.append(ring if side > 0 else ring[::-1])
            uvs.append([(j / 8, k) for j in range(9)])
        m.loft(rings, uvs)
    m.save("r5_mexilhao")
    w = h = 128
    u = np.linspace(0, 1, w)[None, :].repeat(h, 0)
    v = np.linspace(1, 0, h)[:, None].repeat(w, 1)
    img = np.zeros((h, w, 3))
    img[:] = col("2A2418")
    over(img, np.clip((v - 0.55) * 2.2, 0, 1), "8A7C5C")
    rings = np.abs(np.sin((v + 0.03 * noise(w, h, 12, 3)) * 46))
    img *= (0.75 + 0.4 * rings + 0.2 * noise(w, h, 4, 5))[..., None] * 0.95
    jpg("r5_mexilhao_cor", img)
    jpg("r5_mexilhao_relevo", normal_from(rings * 0.5, 1.5))


def caramujo():
    m = Mesh()
    path, radii = [], []
    for i in range(24):  # espiral que engrossa: a concha
        k = i / 23
        a = k * TAU * 2.6
        r = 0.004 + 0.016 * k
        path.append((r * math.cos(a) * 0.95, r * math.sin(a) * 0.95, 0.042 - 0.028 * k))
        radii.append(0.0025 + 0.0135 * k ** 1.3)
    m.tube(path, radii, 8, lambda s, a: (s, a))
    end = V(path[-1])
    d = (end - V(path[-2])).normalized()
    m.tube([end - d * 0.004, end + d * 0.014 + V((0, 0, -0.008)), end + d * 0.032 + V((0, 0, -0.01))], [0.009, 0.007, 0.003], 6, lambda s, a: (0.02, 0.02))
    for side in (-1, 1):
        tip = end + d * 0.032 + V((0, 0, -0.01))
        m.tube([tip, tip + d * 0.012 + V((side * 0.008 * d.y, -side * 0.008 * d.x, 0.008))], [0.0013, 0.0008], 4, lambda s, a: (0.02, 0.02))
    m.save("r5_caramujo")
    w, h = 128, 64
    u = np.linspace(0, 1, w)[None, :].repeat(h, 0)
    img = np.zeros((h, w, 3))
    img[:] = col("7A5A30")
    over(img, np.clip(np.sin(u * 110 + 3 * noise(w, h, 8, 2)) * 2 - 0.6, 0, 1) * 0.8, "2E2012")
    over(img, (u < 0.06) * 1.0, "4A4436")
    img *= (0.85 + 0.3 * noise(w, h, 4, 3))[..., None]
    jpg("r5_caramujo_cor", img)
    jpg("r5_caramujo_relevo", normal_from(np.abs(np.sin(u * 180)) * 0.4, 1.5))


def arvore():
    """Arvore afogada: tronco torto de 1 m de raio na base... 4,5 m de altura,
    com galhos quebrados. A casca usa a textura r1_madeira no jogo."""
    m = Mesh()
    r = random.Random(12)

    def limb(p, d, length, rad, depth):
        pts, radii = [V(p)], [rad]
        d = V(d).normalized()
        n = 5 if depth == 0 else 4
        for i in range(n):
            d = (d + V((r.uniform(-0.28, 0.28), r.uniform(-0.28, 0.28), r.uniform(-0.1, 0.22)))).normalized()
            pts.append(pts[-1] + d * length / n)
            radii.append(rad * (1 - 0.55 * (i + 1) / n))
        lr = length
        m.tube(pts, radii, 9 if depth == 0 else 6, lambda s, a: (a * (2 if depth == 0 else 1), s * lr * 0.8))
        if depth < 2:
            for k in range(3 if depth == 0 else 2):
                i = r.randint(2, n - 1)
                a = r.uniform(0, TAU)
                nd = V((math.cos(a), math.sin(a), r.uniform(0.15, 0.9)))
                limb(pts[i], nd, length * r.uniform(0.42, 0.62), radii[i] * 0.6, depth + 1)

    limb((0, 0, -0.3), (0.06, 0.02, 1), 4.6, 0.34, 0)
    for k in range(5):  # raizes
        a = TAU * k / 5 + r.uniform(-0.3, 0.3)
        c, s = math.cos(a), math.sin(a)
        m.tube([(c * 0.16, s * 0.16, 0.45), (c * 0.55, s * 0.55, 0.08), (c * r.uniform(1.0, 1.5), s * r.uniform(1.0, 1.5), -0.12)], [0.16, 0.1, 0.02], 6, lambda s2, a2: (a2, s2 * 1.2))
    m.save("r5_arvore_afogada")


os.makedirs(OUT, exist_ok=True)
for name, o in FISH.items():
    fish(name, o)
palette()
garca_corpo()
garca_pescoco()
pato("r5_pato", True)
pato("r5_pata", False)
ra()
mexilhao()
caramujo()
arvore()
