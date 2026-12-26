"""Jau e tucunare do rio (r6_*): peixes de pesca com malha e pintura proprias.
So precisa de numpy e Pillow. Uso: python3 tools/river/peixes_grandes.py assets/river
Sai GLB (sem material) + _cor.jpg + _relevo.jpg por peixe. Comprimento total 1,
cabeca para +Z, altura em Y. A boca e aberta de verdade: a borda da frente do
corpo sao os labios e uma segunda pele escura entra por ela."""
import json, math, os, struct, sys
import numpy as np
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else "assets/river"
PI, TAU = math.pi, math.tau
W, H = 1024, 512
BODY_V = 0.75  # o corpo ocupa os 3/4 de cima da textura; embaixo, nadadeiras e olho
# faixas de u das nadadeiras na tira de baixo
SLOT = {"dorsal": (0.0, 0.28), "caudal": (0.29, 0.49), "anal": (0.50, 0.60), "peitoral": (0.61, 0.73),
        "ventral": (0.74, 0.83), "olho": (0.845, 0.965), "liso": (0.975, 0.985), "boca": (0.99, 0.998)}


# ------------------------------------------------------------------ contas

def curve(keys, x):
    """Interpolacao suave sem barrigas (Fritsch-Carlson). keys: linhas [x, a, b, ...]."""
    k = np.array(keys, float)
    x = np.clip(np.asarray(x, float), k[0, 0], k[-1, 0])
    h = np.diff(k[:, 0])
    out = []
    for c in range(1, k.shape[1]):
        y = k[:, c]
        d = np.diff(y) / h
        m = np.zeros(len(y))
        m[0], m[-1] = d[0], d[-1]
        for i in range(1, len(y) - 1):
            if d[i - 1] * d[i] > 0:
                w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
                m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
        i = np.clip(np.searchsorted(k[:, 0], x, "right") - 1, 0, len(h) - 1)
        t = (x - k[i, 0]) / h[i]
        out.append((2 * t**3 - 3 * t**2 + 1) * y[i] + (t**3 - 2 * t**2 + t) * h[i] * m[i]
                   + (-2 * t**3 + 3 * t**2) * y[i + 1] + (t**3 - t**2) * h[i] * m[i + 1])
    return out


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, c, r):
    return np.exp(-((x - c) / r) ** 2)


def noise(cell, seed, w=W, h=H):
    r = np.random.default_rng(seed)
    gw, gh = int(w / cell) + 2, int(h / cell) + 2
    g = r.random((gh, gw))
    x, y = np.arange(w) / cell, np.arange(h) / cell
    xi, yi = x.astype(int), y.astype(int)
    xf, yf = x - xi, y - yi
    xf, yf = xf * xf * (3 - 2 * xf), yf * yf * (3 - 2 * yf)
    a = g[yi][:, xi] * (1 - xf) + g[yi][:, xi + 1] * xf
    b = g[yi + 1][:, xi] * (1 - xf) + g[yi + 1][:, xi + 1] * xf
    return a * (1 - yf[:, None]) + b * yf[:, None]


def cloud(cell, seed):
    return noise(cell, seed) * 0.55 + noise(cell / 2.1, seed + 1) * 0.3 + noise(cell / 4.3, seed + 2) * 0.15


def rgb(c):
    return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)]) / 255.0


def over(img, mask, c):
    m = np.clip(mask, 0, 1)[..., None]
    img[:] = img * (1 - m) + (rgb(c) if isinstance(c, str) else c) * m


# ------------------------------------------------------------------ malha

class Mesh:
    def __init__(self):
        self.p, self.n, self.uv, self.ix = [], [], [], []
        self.count = 0

    def grid(self, pts, uv, flip=False, normals=None):
        """pts: (linhas, colunas, 3). Normais lisas tiradas da propria grade."""
        pts, uv = np.asarray(pts, float), np.asarray(uv, float)
        r, c = pts.shape[:2]
        if normals is None:
            du, dv = np.gradient(pts, axis=0), np.gradient(pts, axis=1)
            normals = np.cross(du, dv)
        normals = normals / np.maximum(np.linalg.norm(normals, axis=2, keepdims=True), 1e-9)
        if flip:
            normals = -normals
        i, j = np.meshgrid(np.arange(r - 1), np.arange(c - 1), indexing="ij")
        a = (i * c + j).ravel()
        quad = [a, a + c, a + 1, a + 1, a + c, a + c + 1]
        if not flip:
            quad = [a, a + c, a + 1, a + 1, a + c, a + c + 1]
        else:
            quad = [a, a + 1, a + c, a + 1, a + c + 1, a + c]
        tri = np.stack(quad, 1).reshape(-1, 3)
        # triangulos sem area (bordas que se fecham num ponto) ficam de fora
        flat = pts.reshape(-1, 3)
        area = np.linalg.norm(np.cross(flat[tri[:, 1]] - flat[tri[:, 0]], flat[tri[:, 2]] - flat[tri[:, 0]]), axis=1)
        tri = tri[area > 1e-9]
        self.p.append(flat)
        self.n.append(normals.reshape(-1, 3))
        self.uv.append(uv.reshape(-1, 2))
        self.ix.append(tri + self.count)
        self.count += r * c

    def save(self, name):
        p = np.concatenate(self.p).astype("<f4")
        n = np.concatenate(self.n).astype("<f4")
        uv = np.concatenate(self.uv).astype("<f4")
        ix = np.concatenate(self.ix).astype("<u2").ravel()
        assert len(p) < 65536 and np.isfinite(p).all() and np.isfinite(n).all()
        blobs, views, off = [], [], 0
        for data, target in ((p, 34962), (n, 34962), (uv, 34962), (ix, 34963)):
            b = data.tobytes()
            b += b"\0" * (-len(b) % 4)
            views.append({"buffer": 0, "byteOffset": off, "byteLength": data.nbytes, "target": target})
            blobs.append(b)
            off += len(b)
        doc = {"asset": {"version": "2.0", "generator": "peixes_grandes.py"}, "scene": 0, "scenes": [{"nodes": [0]}],
               "nodes": [{"mesh": 0, "name": name}],
               "meshes": [{"name": name, "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "indices": 3}]}],
               "buffers": [{"byteLength": off}], "bufferViews": views,
               "accessors": [
                   {"bufferView": 0, "componentType": 5126, "count": len(p), "type": "VEC3", "min": p.min(0).tolist(), "max": p.max(0).tolist()},
                   {"bufferView": 1, "componentType": 5126, "count": len(n), "type": "VEC3"},
                   {"bufferView": 2, "componentType": 5126, "count": len(uv), "type": "VEC2"},
                   {"bufferView": 3, "componentType": 5123, "count": len(ix), "type": "SCALAR"}]}
        js = json.dumps(doc, separators=(",", ":")).encode()
        js += b" " * (-len(js) % 4)
        body = b"".join(blobs)
        with open(os.path.join(OUT, name + ".glb"), "wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(body)))
            f.write(struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(body), b"BIN\0") + body)
        print(name, len(ix) // 3, "triangulos,", len(p), "vertices")


# ------------------------------------------------------------------ o peixe

class Fish:
    """Corpo como superficie (s, a): s = do focinho (0) ao pe da cauda; a = das
    costas (0) a barriga (pi)."""

    def __init__(self, o):
        self.o = o
        self.end = o["prof"][-1][0]
        self.m = Mesh()

    def skin(self, s, a, side=1.0, lift=0.0):
        o = self.o
        top, bot, wide, mid, sq = curve(o["prof"], s)
        e = 2.0 / sq
        ca, sa = np.cos(a), np.sin(a)
        k = 1.0 + o["relief"](s, a / PI) + lift
        x = wide * np.abs(sa) ** e * k
        y = np.where(ca >= 0, top, bot) * np.sign(ca) * np.abs(ca) ** e * k + mid
        # a frente nao e reta: o canto da boca recua e o queixo avanca
        near = np.clip(1.0 - s / o["mouth"][1], 0, 1) ** 2
        z = 0.5 - s - near * o["mouth"][0] * np.abs(sa) ** 1.5 + near * o["chin"] * np.clip(-ca, -1, 1)
        return np.stack(np.broadcast_arrays(side * x, y, z), -1)

    def body(self, stations, around):
        s = np.asarray(stations)[:, None]
        a = np.linspace(0, PI, around + 1)[None, :]
        uv = np.stack(np.broadcast_arrays(s / self.end, a / PI * BODY_V), -1)
        for side in (1.0, -1.0):
            pts = self.skin(s, a, side)
            pts[:, 0, 0] = pts[:, -1, 0] = 0.0
            du = self.skin(s + 1e-3, a, side) - self.skin(np.maximum(s - 1e-3, 0), a, side)
            dv = self.skin(s, np.minimum(a + 1e-3, PI), side) - self.skin(s, np.maximum(a - 1e-3, 0), side)
            n = np.cross(du, dv) * side
            n[:, 0, 0] = n[:, -1, 0] = 0.0
            out = pts - np.array([0, 0, 0]) - np.stack(np.broadcast_arrays(0 * s, curve(self.o["prof"], s)[3], 0.5 - s), -1)
            flip = np.sign((n * out).sum(2).mean())
            n = n * flip
            self.m.grid(pts, uv, flip=side > 0, normals=-n if side > 0 else n)
            # labio de dentro e ceu da boca
            rim = pts[0]
            mid = rim.mean(0) * np.array([0, 1, 1])
            rows = [rim]
            for k, back in ((0.93, 0.004), (0.8, 0.02), (0.55, 0.055), (0.05, 0.085)):
                r = (rim - mid) * k + mid
                r[:, 2] -= back
                r[:, 0] = np.where(np.isin(np.arange(len(rim)), (0, len(rim) - 1)), 0.0, r[:, 0])
                rows.append(r)
            u0 = sum(SLOT["boca"]) / 2
            lip = np.stack([np.zeros(around + 1) + 0.004, a[0] / PI * BODY_V], -1)
            muv = np.stack([lip, lip] + [np.tile([u0, 0.9], (around + 1, 1))] * 3)
            self.m.grid(np.stack(rows), muv, flip=side < 0)

    def edge(self, s, top=True, sink=0.012):
        t, b, _, mid, _ = curve(self.o["prof"], s)
        y = mid + (t - sink if top else -(b - sink))
        return np.stack([np.zeros_like(y), y, 0.5 - np.asarray(s)], -1)

    def fin(self, slot, base, tip, rows=4, bulge=None, both=False):
        """Pano entre a base e a ponta (n pontos cada)."""
        base, tip = np.asarray(base, float), np.asarray(tip, float)
        n = len(base)
        t = np.linspace(0, 1, rows + 1)[:, None, None]
        pts = base[None] * (1 - t) + tip[None] * t
        if bulge is not None:
            pts = pts + np.sin(t * PI) * np.asarray(bulge)[None]
        u0, u1 = SLOT[slot]
        u = np.linspace(u0 + 0.004, u1 - 0.004, n)[None, :].repeat(rows + 1, 0)
        v = 1.0 - 0.006 - (1 - BODY_V - 0.018) * t[..., 0].repeat(n, 1)
        self.m.grid(pts, np.stack([u, v], -1))

    def median(self, slot, s0, s1, shape, top=True, n=18, rows=4):
        """Dorsal, adiposa ou anal. shape: [[u, altura, para tras], ...]."""
        u = np.linspace(0, 1, n)
        base = self.edge(s0 + (s1 - s0) * u, top)
        h, lean = curve(shape, u)
        tip = base + np.stack([np.zeros(n), h * (1 if top else -1), -lean], -1)
        self.fin(slot, base, tip, rows)

    def caudal(self, half, long, fork, round_, n=21, rows=5):
        t = np.linspace(-1, 1, n)
        top, bot, _, mid, _ = curve(self.o["prof"], np.full(n, self.end))
        base = np.stack([np.zeros(n), mid + np.where(t > 0, top, bot) * t * 0.92, np.full(n, 0.5 - self.end + 0.008)], -1)
        reach = long * (1 - fork * (1 - np.abs(t) ** 1.5)) * (1 - round_ * np.abs(t) ** 6)
        tip = np.stack([np.zeros(n), mid + np.sign(t) * np.abs(t) ** 0.9 * half, 0.5 - self.end - reach], -1)
        belly = np.stack([np.zeros(n), np.sign(t) * np.abs(t) * half * 0.12, np.zeros(n)], -1)  # abre em curva
        self.fin("caudal", base, tip, rows, belly)

    def paired(self, slot, s, a, length, spread, down, wide, n=9, rows=4):
        """Peitorais e ventrais: abanos curvos presos no flanco."""
        for side in (1.0, -1.0):
            root = self.skin(np.array([s]), np.array([a]), side, -0.12)[0]
            axis = np.array([side * spread, -down, -1.0])
            axis /= np.linalg.norm(axis)
            along = np.array([0.0, 0.25, 1.0])
            along -= axis * along.dot(axis)
            along /= np.linalg.norm(along)
            u = np.linspace(-1, 1, n)
            base = root + along[None] * (-u * wide * 0.32)[:, None]
            reach = length * curve([[-1, 1.0], [-0.55, 0.98], [0, 0.84], [0.5, 0.62], [1, 0.4]], u)[0]
            tip = base + axis[None] * reach[:, None] + along[None] * (-u * wide * 0.75)[:, None]
            nrm = np.cross(axis, along) * side
            self.fin(slot, base, tip, rows, nrm[None] * (0.012 + 0.012 * (1 - u**2))[:, None] * -1.0)

    def spine(self, s, a, length, spread, down, thick):
        """Ferrao grosso na frente da peitoral."""
        for side in (1.0, -1.0):
            root = self.skin(np.array([s]), np.array([a]), side, -0.15)[0]
            d = np.array([side * spread, -down, -1.0])
            d /= np.linalg.norm(d)
            self.tube([root, root + d * length * 0.5 + [side * 0.006, 0, 0.004], root + d * length], [thick, thick * 0.75, thick * 0.15], 6)

    def tube(self, path, radii, sides=6, steps=8):
        """Tubo liso: barbilhao ou ferrao."""
        k = np.column_stack([np.linspace(0, 1, len(path)), np.asarray(path, float), np.asarray(radii, float)])
        t = np.linspace(0, 1, steps + 1)
        x, y, z, r = curve(k, t)
        c = np.stack([x, y, z], -1)
        d = np.gradient(c, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        up = np.cross(d, np.array([0.3, 1.0, 0.2]))
        up /= np.linalg.norm(up, axis=1, keepdims=True)
        side = np.cross(d, up)
        a = np.linspace(0, TAU, sides + 1)
        n = up[:, None] * np.cos(a)[None, :, None] + side[:, None] * np.sin(a)[None, :, None]
        pts = c[:, None] + n * r[:, None, None]
        u0, u1 = SLOT["liso"]
        uv = np.stack(np.broadcast_arrays((u0 + u1) / 2, 0.985 - 0.2 * t[:, None], ) , -1)
        uv = np.broadcast_to(uv, (steps + 1, sides + 1, 2))
        self.m.grid(pts, uv, normals=n)

    def eye(self, s, a, r, out=0.35, sides=14):
        """Olho saltado: calota com iris e pupila pintadas de frente."""
        u0, u1 = SLOT["olho"]
        cu, cv = (u0 + u1) / 2, 1 - (1 - BODY_V) / 2
        ru, rv = (u1 - u0) / 2 * 0.97, (1 - BODY_V) / 2 * 0.95
        for side in (1.0, -1.0):
            p = self.skin(np.array([s]), np.array([a]), side)[0]
            q = self.skin(np.array([s + 0.004]), np.array([a]), side)[0] - p
            w = self.skin(np.array([s]), np.array([a + 0.02]), side)[0] - p
            n = np.cross(q, w)
            n /= np.linalg.norm(n)
            if n[0] * side < 0:
                n = -n
            e1 = np.array([0, 0, 1.0]) - n * n[2]
            e1 /= np.linalg.norm(e1)
            e2 = np.cross(n, e1)
            b = np.linspace(0, PI * 0.5, 6)[:, None]
            t = np.linspace(0, TAU, sides + 1)[None, :]
            nn = n * np.cos(b)[..., None] + (e1 * np.cos(t)[..., None] + e2 * np.sin(t)[..., None]) * np.sin(b)[..., None]
            c = p - n * r * (1 - out)
            uv = np.stack([cu + np.sin(b) * np.cos(t) * ru, cv - np.sin(b) * np.sin(t) * rv * side], -1)
            self.m.grid(c + nn * r, uv, normals=nn, flip=False)


def tex_axes():
    """(s 0..1 no corpo, t 0..1 costas-barriga, dentro do corpo?, x e y em pixels)."""
    x = np.arange(W)[None, :].repeat(H, 0) + 0.5
    y = np.arange(H)[:, None].repeat(W, 1) + 0.5
    v = y / H
    return x / W, np.clip(v / BODY_V, 0, 1), v < BODY_V, x, y


def slot_axes(name, x, y):
    """(mascara, u 0..1, da raiz 0 a ponta 1) da nadadeira na tira de baixo."""
    u0, u1 = SLOT[name]
    u = (x / W - u0) / (u1 - u0)
    g = 1 - (y / H - BODY_V) / (1 - BODY_V)
    return (u > -0.04) & (u < 1.04) & (y / H >= BODY_V), np.clip(u, 0, 1), np.clip(g, 0, 1)


def paint_eye(img, x, y, iris, ring, pupil=0.4, squash=1.0):
    u0, u1 = SLOT["olho"]
    m, _, _ = slot_axes("olho", x, y)
    r = np.hypot((x / W - (u0 + u1) / 2) / ((u1 - u0) / 2), (y / H - 1 + (1 - BODY_V) / 2) / ((1 - BODY_V) / 2) * squash)
    a = np.arctan2(y / H - 1 + (1 - BODY_V) / 2, (x / W - (u0 + u1) / 2) * 2)
    e = np.zeros_like(img) + rgb(iris) * (0.72 + 0.35 * np.abs(np.sin(a * 17 + 3 * np.sin(a * 5))))[..., None]
    over(e, step(0.62, 0.9, r), ring)
    over(e, 1 - step(pupil, pupil + 0.07, r), "050506")
    over(e, bump(r, pupil + 0.09, 0.05) * 0.7, ring if pupil < 0.3 else "F2D27A")
    img[m] = e[m]


def save_maps(name, img, height, k):
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, name + "_cor.jpg"), quality=92)
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * k
    dy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) * k
    n = np.dstack([-dx, -dy, np.ones_like(height)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(os.path.join(OUT, name + "_relevo.jpg"), quality=92)


def stations(end, marks, n):
    """Mais aneis onde ha detalhe (boca e guelra)."""
    x = np.linspace(0, end, 600)
    dens = 1.0 + sum(k * bump(x, c, r) for c, r, k in marks)
    c = np.concatenate([[0], np.cumsum((dens[1:] + dens[:-1]) / 2)])
    return np.interp(np.linspace(0, c[-1], n), c, x)


# ------------------------------------------------------------------ jau

def jau():
    """Zungaro: cabeca larga e chata, boca enorme, seis barbilhoes, corpo grosso."""
    GILL = 0.285

    def relief(s, t):
        g = GILL + 0.03 * np.sin(t * PI) - 0.05 * step(0.6, 1.0, t)  # borda da guelra
        k = 0.05 * bump(s, 0.012, 0.012)  # labio grosso
        k = k + 0.035 * bump(s, g - 0.016, 0.02) * step(0.2, 0.4, t) - 0.055 * bump(s, g + 0.008, 0.01) * step(0.2, 0.4, t)
        k = k + 0.05 * bump(s, 0.11, 0.03) * bump(t, 0.24, 0.07)  # orbita
        k = k - 0.035 * bump(t, 0.0, 0.06) * bump(s, 0.17, 0.07)  # sulco no alto da cabeca
        k = k + 0.03 * bump(s, 0.2, 0.05) * bump(t, 0.5, 0.14)  # bochecha
        return k

    f = Fish({"mouth": (0.040, 0.16), "chin": -0.004, "relief": relief, "prof": [
        # s, costas, barriga, meia largura, eixo, quadratura
        [0.0, 0.021, 0.018, 0.080, -0.013, 2.5], [0.008, 0.032, 0.028, 0.092, -0.013, 2.5], [0.025, 0.041, 0.036, 0.100, -0.012, 2.5], [0.06, 0.054, 0.047, 0.110, -0.009, 2.5],
        [0.12, 0.068, 0.058, 0.116, -0.006, 2.5], [0.20, 0.090, 0.068, 0.118, -0.002, 2.35], [0.28, 0.108, 0.075, 0.110, 0.0, 2.2],
        [0.36, 0.111, 0.078, 0.097, 0.0, 2.1], [0.46, 0.098, 0.074, 0.079, 0.0, 2.05], [0.56, 0.078, 0.060, 0.059, 0.002, 2.0],
        [0.66, 0.057, 0.044, 0.039, 0.004, 2.0], [0.75, 0.043, 0.034, 0.024, 0.006, 2.0], [0.81, 0.041, 0.034, 0.015, 0.006, 2.0], [0.845, 0.045, 0.038, 0.007, 0.006, 2.0]]})
    f.body(stations(f.end, [(0.0, 0.03, 4), (0.11, 0.03, 1.2), (GILL + 0.01, 0.035, 2.5)], 40), 20)
    # dorsal com ferrao, adiposa comprida e baixa, anal
    f.median("dorsal", 0.375, 0.475, [[0, 0.076, 0.03], [0.14, 0.094, 0.05], [0.5, 0.078, 0.062], [1, 0.035, 0.05]], n=13)
    f.median("liso", 0.545, 0.755, [[0, 0.0, 0.0], [0.35, 0.03, 0.012], [0.75, 0.038, 0.03], [1, 0.02, 0.04]], n=11, rows=2)
    f.median("anal", 0.615, 0.715, [[0, 0.03, 0.015], [0.35, 0.082, 0.05], [0.7, 0.066, 0.055], [1, 0.03, 0.045]], top=False, n=11)
    f.caudal(0.122, 0.158, 0.36, 0.2)
    f.paired("peitoral", 0.268, 0.70 * PI, 0.142, 1.15, 0.30, 0.105)
    f.spine(0.255, 0.69 * PI, 0.118, 1.2, 0.27, 0.0085)
    f.paired("ventral", 0.50, 0.84 * PI, 0.09, 0.75, 0.42, 0.07)
    f.eye(0.112, 0.235 * PI, 0.0115, 0.5)
    for side in (1.0, -1.0):
        # maxilar comprido (passa da peitoral) e dois pares no queixo
        a = f.skin(np.array([0.03]), np.array([0.44 * PI]), side, -0.08)[0]
        f.tube([a, a + [side * 0.045, 0.010, -0.018], a + [side * 0.085, -0.008, -0.085], a + [side * 0.112, -0.045, -0.19], a + [side * 0.10, -0.055, -0.29]], [0.0072, 0.006, 0.0046, 0.003, 0.0008], 6, 12)
        b = f.skin(np.array([0.055]), np.array([0.74 * PI]), side, -0.08)[0]
        f.tube([b, b + [side * 0.022, -0.035, -0.02], b + [side * 0.040, -0.062, -0.08], b + [side * 0.045, -0.064, -0.15]], [0.0052, 0.0042, 0.003, 0.0007], 5, 8)
        c = f.skin(np.array([0.05]), np.array([0.87 * PI]), side, -0.08)[0]
        f.tube([c, c + [side * 0.008, -0.03, -0.012], c + [side * 0.014, -0.05, -0.05], c + [side * 0.013, -0.052, -0.095]], [0.0046, 0.0038, 0.0026, 0.0007], 5, 7)
    f.m.save("r6_jau")

    s, t, body, x, y = tex_axes()
    sl = s * f.end
    img = np.zeros((H, W, 3)) + rgb("4A4426")
    big, small = cloud(90, 3), cloud(26, 9)
    over(img, step(0.0, 0.3, 0.32 - t + (big - 0.5) * 0.35), "2C2A17")  # lombo
    over(img, step(0.28, 0.6, t + (big - 0.5) * 0.3), "76683A")
    over(img, step(0.60, 0.82, t + (small - 0.5) * 0.18), "CFC3A0")  # barriga
    over(img, step(0.80, 0.96, t) * 0.7, "E6DDC4")
    over(img, step(0.5, 0.72, small) * step(0.72, 0.45, t) * 0.55, "2A2716")  # nuvens escuras
    over(img, step(0.42, 0.25, small) * step(0.72, 0.4, t) * 0.4, "8C7C46")
    r = np.random.default_rng(12)  # pintas miudas e irregulares
    for _ in range(620):
        cx, cy = r.uniform(0.02, 0.99), r.uniform(0.0, 0.66) ** 1.05
        rad = r.uniform(0.0022, 0.0062) * (0.75 if cx < 0.3 else 1.1)
        x0, x1 = int(max((cx - 0.02) * W, 0)), int((cx + 0.02) * W)
        y0, y1 = int(max((cy - 0.04) * H * BODY_V, 0)), int((cy + 0.04) * H * BODY_V)
        d = np.hypot((s[y0:y1, x0:x1] - cx) / rad, (t[y0:y1, x0:x1] - cy) / (rad * 3.0) + 0.3 * np.sin(s[y0:y1, x0:x1] * 400))
        part = img[y0:y1, x0:x1]
        over(part, step(1.25, 0.7, d) * r.uniform(0.5, 0.9), "14130B")
    g = GILL + 0.03 * np.sin(t * PI) - 0.05 * step(0.6, 1.0, t)
    over(img, bump(sl, g + 0.007, 0.006) * step(0.2, 0.4, t) * 0.8, "14120A")  # fresta da guelra
    over(img, bump(sl, g + 0.03, 0.02) * step(0.2, 0.4, t) * 0.35, "1A180E")
    over(img, step(0.02, 0.006, sl) * 0.6, "8A6E52")  # labio
    over(img, bump(sl, 0.026, 0.006) * 0.45, "1C1810")
    over(img, bump(np.hypot((sl - 0.112) / 0.017, (t - 0.235) / 0.075), 1.0, 0.35) * 0.55, "17150C")  # em volta do olho
    over(img, bump(np.hypot((sl - 0.04) / 0.006, (t - 0.2) / 0.03), 0.0, 0.9) * 0.9, "0C0B07")  # narina
    line = 0.42 + 0.05 * step(0.7, 0.3, s)
    over(img, bump(t, line, 0.007) * step(0.32, 0.4, sl) * 0.4, "A89A66")  # linha lateral
    img *= (0.86 + 0.28 * noise(3, 5))[..., None]

    for name, rays, a, b in (("dorsal", 7, "3A3520", "6E6238"), ("caudal", 17, "35301C", "7A6A3C"), ("anal", 9, "4A4226", "8E7C4A"), ("peitoral", 10, "35301C", "7C6C3E"), ("ventral", 7, "564C2C", "A08E5C")):
        m, u, k = slot_axes(name, x, y)
        ray = np.abs(np.sin(u * rays * PI)) ** 0.5
        c = rgb(a) * (1 - ray[..., None]) + rgb(b) * ray[..., None]
        over(c, step(0.52, 0.66, cloud(15, 31)) * 0.75, "17150C")
        over(c, step(0.72, 1.0, k) * 0.45, "1C190F")
        c *= (0.85 + 0.25 * noise(4, 8))[..., None]
        img[m] = c[m]
    m = (x / W > SLOT["liso"][0] - 0.004) & (x / W < SLOT["liso"][1] + 0.002) & ~body
    img[m] = (rgb("4C432A") * (0.9 + 0.2 * noise(5, 4))[..., None])[m]
    img[(x / W >= SLOT["boca"][0] - 0.002) & ~body] = rgb("2A1512") * 0.6
    paint_eye(img, x, y, "9A7A36", "2A2412", 0.42)

    h = 0.35 * noise(5, 21) + 0.3 * cloud(16, 23) + 0.25 * noise(2.5, 25)  # couro, sem escama
    h += 0.5 * np.abs(cloud(34, 27) - 0.5) * step(0.3, 0.2, sl)  # ossos da cabeca
    h -= 1.6 * bump(sl, g + 0.007, 0.006) * step(0.2, 0.4, t)
    h += 0.6 * bump(t, line, 0.006) * step(0.32, 0.4, sl)
    fins = np.zeros((H, W))
    for name, rays in (("dorsal", 7), ("caudal", 17), ("anal", 9), ("peitoral", 10), ("ventral", 7)):
        m, u, k = slot_axes(name, x, y)
        fins[m] = (np.abs(np.sin(u * rays * PI)) * 1.4)[m]
    save_maps("r6_jau", img, np.where(body, h, fins), 1.5)


# ------------------------------------------------------------------ tucunare

def tucunare():
    """Cichla: dourado, tres faixas escuras, ocelo no rabo, olho vermelho e queixo para a frente."""
    GILL = 0.262

    def relief(s, t):
        g = GILL + 0.028 * np.sin(np.clip(t * 1.1, 0, 1) * PI) - 0.05 * step(0.7, 1.0, t)
        k = 0.09 * bump(s, 0.010, 0.010)  # labio
        k = k + 0.06 * bump(s, g - 0.016, 0.018) * step(0.16, 0.3, t) - 0.07 * bump(s, g + 0.007, 0.008) * step(0.16, 0.3, t)
        k = k + 0.055 * bump(s, 0.2, 0.012) * bump(t, 0.58, 0.16)  # dobra da bochecha
        k = k + 0.05 * bump(s, 0.118, 0.022) * bump(t, 0.33, 0.08)  # orbita
        return k

    f = Fish({"mouth": (0.046, 0.15), "chin": 0.009, "relief": relief, "prof": [
        [0.0, 0.016, 0.017, 0.031, 0.0, 2.2], [0.008, 0.029, 0.030, 0.038, 0.0, 2.2], [0.025, 0.043, 0.043, 0.044, 0.0, 2.2], [0.055, 0.061, 0.056, 0.050, 0.0, 2.2], [0.09, 0.078, 0.068, 0.055, 0.0, 2.2],
        [0.15, 0.103, 0.085, 0.062, 0.0, 2.15], [0.22, 0.128, 0.101, 0.068, 0.0, 2.1], [0.30, 0.145, 0.112, 0.070, 0.0, 2.05], [0.38, 0.148, 0.115, 0.069, 0.0, 2.0],
        [0.50, 0.132, 0.108, 0.060, 0.0, 2.0], [0.62, 0.102, 0.086, 0.045, 0.0, 2.0], [0.72, 0.071, 0.062, 0.030, 0.0, 2.0], [0.79, 0.056, 0.051, 0.018, 0.0, 2.0], [0.825, 0.056, 0.052, 0.008, 0.0, 2.0]]})
    f.body(stations(f.end, [(0.0, 0.03, 4), (0.118, 0.03, 1), (GILL + 0.005, 0.03, 3)], 38), 18)
    # dorsal: espinhos na frente com a pele recortada, um vao e os raios moles
    n = 41
    u = np.linspace(0, 1, n)
    h, lean = curve([[0, 0.028, 0.004], [0.1, 0.072, 0.016], [0.25, 0.092, 0.026], [0.45, 0.066, 0.03], [0.6, 0.043, 0.03], [0.66, 0.068, 0.034], [0.78, 0.098, 0.05], [0.9, 0.084, 0.066], [1, 0.03, 0.06]], u)
    saw = np.abs(np.sin(u * 20 * PI / 2 * 1.0))  # recorte entre os espinhos
    h = h * np.where(u < 0.6, 0.84 + 0.16 * saw, 1.0)
    base = f.edge(0.285 + 0.435 * u, True)
    f.fin("dorsal", base, base + np.stack([0 * u, h, -lean], -1), 3)
    f.median("anal", 0.575, 0.70, [[0, 0.025, 0.012], [0.2, 0.062, 0.03], [0.6, 0.082, 0.062], [1, 0.03, 0.06]], top=False, n=13)
    f.caudal(0.122, 0.175, 0.07, 0.24)
    f.paired("peitoral", 0.292, 0.60 * PI, 0.135, 0.62, 0.22, 0.08)
    f.paired("ventral", 0.335, 0.90 * PI, 0.125, 0.34, 0.42, 0.06)
    f.eye(0.118, 0.33 * PI, 0.0185, 0.42)
    f.m.save("r6_tucunare")

    s, t, body, x, y = tex_axes()
    sl = s * f.end
    big, small = cloud(80, 40), cloud(22, 43)
    img = np.zeros((H, W, 3)) + rgb("B0913A")
    over(img, step(0.42, 0.05, t + (big - 0.5) * 0.12), "545229")  # lombo oliva
    over(img, step(0.14, 0.0, t), "33341C")
    over(img, step(0.42, 0.66, t + (big - 0.5) * 0.1), "D0A544")  # flanco dourado
    over(img, step(0.70, 0.9, t), "F0DDA0")
    over(img, step(0.66, 0.84, t) * step(0.36, 0.2, sl) * 0.75, "E8842A")  # peito alaranjado
    over(img, step(0.5, 0.75, t) * step(0.2, 0.05, sl) * 0.4, "D9A03C")
    for c, w_, long in ((0.365, 0.024, 0.60), (0.505, 0.023, 0.56), (0.645, 0.020, 0.56)):  # as tres faixas
        wob = 0.010 * np.sin(t * 13 + c * 40) + (small - 0.5) * 0.02
        k = step(1.25, 0.75, np.abs(sl - c + wob) / (w_ * (1.15 - 0.75 * t))) * step(long + 0.14, long - 0.08, t)
        over(img, k * 0.93, "15190D")
    r = np.random.default_rng(7)
    for _ in range(26):  # borroes atras da cabeca
        cx, cy = r.uniform(0.29, 0.56) / f.end, r.uniform(0.5, 0.68)
        d = np.hypot((s - cx) / r.uniform(0.006, 0.013), (t - cy) / r.uniform(0.016, 0.035))
        over(img, step(1.3, 0.6, d) * 0.75, "1D200F")
    for _ in range(90):  # pingos claros
        cx, cy = r.uniform(0.3, 0.98), r.uniform(0.08, 0.5)
        d = np.hypot((s - cx) / 0.0035, (t - cy) / 0.011)
        over(img, step(1.3, 0.5, d) * 0.5, "E6D67A")
    # escamas: telhas em fileiras alternadas
    px, py = 11.0, 12.0
    row = np.floor(x / px)
    sx, sy = (x / px) % 1.0, (y / py + (row % 2) * 0.5) % 1.0
    arc = np.hypot((sx - 0.0) * 0.95, (sy - 0.5) * 1.25)
    on = step(GILL + 0.012, GILL + 0.04, sl) + 0.6 * step(0.15, 0.19, sl) * step(0.26, 0.24, sl) * step(0.3, 0.45, t)
    rim = bump(arc, 0.74, 0.13) * np.clip(on, 0, 1)
    img *= (1.0 - 0.36 * rim)[..., None]
    img += (bump(arc, 0.42, 0.2) * np.clip(on, 0, 1) * 0.07)[..., None] * rgb("FFE9A0")
    g = GILL + 0.028 * np.sin(np.clip(t * 1.1, 0, 1) * PI) - 0.05 * step(0.7, 1.0, t)
    over(img, bump(sl, g + 0.006, 0.005) * step(0.16, 0.3, t) * 0.85, "1A170A")
    over(img, bump(sl, 0.213, 0.004) * bump(t, 0.58, 0.18) * 0.55, "3A3414")
    over(img, step(0.09, 0.06, np.hypot(sl - 0.235, (t - 0.36) * 0.35)) * 0.0, "000000")
    over(img, step(1.2, 0.6, np.hypot((sl - 0.232) / 0.02, (t - 0.35) / 0.06)) * 0.75, "161A0C")  # mancha do operculo
    over(img, step(0.017, 0.005, sl) * 0.55, "7A6A2E")  # labio
    over(img, bump(sl, 0.022, 0.005) * 0.55, "1E1C0C")
    over(img, bump(np.hypot((sl - 0.118) / 0.024, (t - 0.33) / 0.085), 1.0, 0.25) * 0.6, "201E0E")
    over(img, bump(np.hypot((sl - 0.062) / 0.005, (t - 0.17) / 0.03), 0, 0.9) * 0.9, "0E0D06")  # narina
    lat = np.where(sl < 0.56, 0.33, 0.47)
    over(img, bump(t, lat, 0.008) * step(0.28, 0.31, sl) * (bump(sx, 0.4, 0.3)) * 0.55, "2A2A12")
    img *= (0.92 + 0.16 * noise(3, 61))[..., None]

    def fin(name, rays, cols, blots=0.0, seed=3, gap="101008"):
        m, u, k = slot_axes(name, x, y)
        ray = np.abs(np.sin(u * rays * PI)) ** 0.6
        c = rgb(cols[0]) * (1 - ray[..., None]) + rgb(cols[1]) * ray[..., None]
        if len(cols) > 2:
            over(c, step(0.55, 1.0, k) * 0.8, cols[2])
        if blots > 0:
            q = np.random.default_rng(seed)
            for _ in range(int(blots)):
                cu, ck = q.uniform(0, 1), q.uniform(0.15, 0.95)
                d = np.hypot((u - cu) / 0.022 * (0.28 / 0.2 if name == "dorsal" else 1.0), (k - ck) / 0.055)
                over(c, step(1.3, 0.6, d) * 0.7, "D8E0C8")
        c *= (0.88 + 0.2 * noise(4, 66))[..., None]
        img[m] = c[m]
        return m, u, k, c

    fin("dorsal", 20, ("2E3428", "5F6646"), 60)
    fin("anal", 9, ("8E3A1C", "D9642A", "C23A1E"))
    fin("peitoral", 11, ("A88A3A", "E0C468"))
    fin("ventral", 6, ("A8401E", "EC7A2E", "D0401E"))
    # cauda: em cima escura e pintada, embaixo vermelha; o ocelo fica no pe
    m, u, k, c = fin("caudal", 18, ("2E3428", "606647"), 40, 9)
    low = step(0.52, 0.40, u)
    red = rgb("A83C1C") * (1 - np.abs(np.sin(u * 18 * PI)) ** 0.6)[..., None] + rgb("E86A2C") * (np.abs(np.sin(u * 18 * PI)) ** 0.6)[..., None]
    over(c, low, red)
    img[m] = c[m]
    # ocelo: metade no corpo, metade na cauda
    d = np.hypot((sl - 0.79) / 0.030, (t - 0.36) / 0.21)
    over(img, step(1.5, 1.3, d) * body, "F2C83A")
    over(img, step(1.05, 0.9, d) * body, "0A0B08")
    m = (x / W > SLOT["liso"][0] - 0.004) & (x / W < SLOT["liso"][1] + 0.002) & ~body
    img[m] = rgb("8A7A34")
    img[(x / W >= SLOT["boca"][0] - 0.002) & ~body] = rgb("4A1E18") * 0.6
    paint_eye(img, x, y, "D8341A", "3A120A", 0.4)

    h = np.clip(1.0 - arc * 1.05, 0, 1) * np.clip(on, 0, 1) * 1.5 + 0.25 * noise(4, 71)
    h -= 1.8 * bump(sl, g + 0.006, 0.005) * step(0.16, 0.3, t)
    h -= 0.8 * bump(sl, 0.213, 0.004) * bump(t, 0.58, 0.18)
    fins = np.zeros((H, W))
    for name, rays in (("dorsal", 20), ("caudal", 18), ("anal", 9), ("peitoral", 11), ("ventral", 6)):
        m, u, k = slot_axes(name, x, y)
        fins[m] = (np.abs(np.sin(u * rays * PI)) * 1.4)[m]
    save_maps("r6_tucunare", img, np.where(body, h, fins), 1.1)


jau()
tucunare()
