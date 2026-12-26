"""Esculpe e pinta os animais da caca (tudo aqui, sem servico externo).

Uso: python3 tools/fauna/esculpir.py assets/characters/animals [especie ...]
Precisa de: numpy, scipy, scikit-image, fast-simplification, xatlas, pillow

Corpo em volumes fundidos -> malha leve -> esqueleto e pesos -> textura de pelagem.
Frente em +Z, esquerda em +X, metros. Todo osso nasce sem giro (eixos do mundo):
assim scripts/fauna/beast_rig.gd so precisa de giros.
"""
import json, struct, sys
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates, distance_transform_edt
from skimage import measure
from PIL import Image
import fast_simplification, xatlas

V = lambda *a: np.array(a, float)
DARK = (.014, .011, .010)


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return np.array(a) * (1 - t[:, None]) + np.array(b) * t[:, None]


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


_R = np.random.RandomState(1).rand(48, 48, 48).astype("f4")


def noise(p, f):
    return map_coordinates(_R, (p * f).T % 48, order=1, mode="grid-wrap")


def blob(p, c, r):
    return np.exp(-(((p - np.array(c)) / np.array(r)) ** 2).sum(1))


def both(p):
    """Espelha para pintar os dois lados de uma vez."""
    q = p.copy(); q[:, 0] = np.abs(q[:, 0])
    return q


def cone(p, a, b, ra, rb, sq):
    """Distancia a um cone de pontas redondas; sq achata os eixos."""
    p, a, b = p / sq, a / sq, b / sq
    ab = b - a
    t = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    return (np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)) * sq.min()


class Body:
    def __init__(self):
        self.bones = []  # nome, pai, lugar
        self.groups = []  # (fusao, [(osso, a, b, ra, rb, achatado)])
        self.extra = []  # pontos, triangulos, osso, pintura (None = pelagem), escala na textura

    def bone(self, name, parent, at):
        self.bones.append((name, parent, np.array(at, float)))

    def at(self, name):
        return next(b[2] for b in self.bones if b[0] == name)

    def add(self, bone, a, b, ra, rb, sq=(1, 1, 1), k=.03):
        self.groups.append((k, [(bone, np.array(a, float), np.array(b, float), ra, rb, np.array(sq, float))]))

    def pair(self, bone, a, b, ra, rb, sq=(1, 1, 1), k=.03):
        for s, side in ((1, "L"), (-1, "R")):
            self.add(bone.replace("*", side), a * V(s, 1, 1), b * V(s, 1, 1), ra, rb, sq, k)

    def chain(self, pts, k, steps=5):
        """Volume continuo: [(lugar, raio, osso, largura)], sem gomos nas juntas."""
        P = np.array([q[0] for q in pts], float); R = np.array([q[1] for q in pts]); W = np.array([q[3] if len(q) > 3 else 1.0 for q in pts])
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        fp, fr, fw = PchipInterpolator(s, P), PchipInterpolator(s, R), PchipInterpolator(s, W)
        seg = []
        for i in range(len(pts) - 1):
            t = np.linspace(s[i], s[i + 1], steps + 1)
            for a, b in zip(t[:-1], t[1:]):
                seg.append((pts[i][2], fp(a), fp(b), float(fr(a)), float(fr(b)), V(float(fw((a + b) / 2)), 1, 1)))
        self.groups.append((k, seg))

    # ------------------------------------------------ pecas soltas
    def eye(self, c, r, iris, look, slit=False):
        n = 10; pts, tri = [], []
        for i in range(n // 2 + 1):
            for j in range(n):
                t, u = np.pi * i / (n // 2), 2 * np.pi * j / n
                pts.append(V(np.sin(t) * np.cos(u), np.cos(t), np.sin(t) * np.sin(u)) * r + c)
        for i in range(n // 2):
            for j in range(n):
                a, b = i * n + j, i * n + (j + 1) % n
                tri += [(a, b, a + n), (b, b + n, a + n)]
        look = unit(np.array(look, float))
        spot = unit(look + V(0, .55, .25))

        def paint(p):
            d = unit(p - c); q = d @ look
            col = mix(DARK, iris, smooth(.35, .55, q))
            pupil = smooth(.80, .86, q) if not slit else smooth(.30, .18, np.linalg.norm((d - look * q[:, None]) * V(1, .25, 1), axis=1)) * (q > 0)
            col = mix(col, DARK, pupil)
            return mix(col, (.95, .95, .92), smooth(.93, .96, d @ spot))
        self.extra.append((np.array(pts), np.array(tri), "Head", paint, 2.6))

    def ball(self, bone, c, r, col, sq=(1, 1, 1)):
        n = 8; pts, tri = [], []
        for i in range(n // 2 + 1):
            for j in range(n):
                t, u = np.pi * i / (n // 2), 2 * np.pi * j / n
                pts.append(V(np.sin(t) * np.cos(u), np.cos(t), np.sin(t) * np.sin(u)) * r * np.array(sq) + c)
        for i in range(n // 2):
            for j in range(n):
                a, b = i * n + j, i * n + (j + 1) % n
                tri += [(a, b, a + n), (b, b + n, a + n)]
        top = c[1] + r * sq[1]
        self.extra.append((np.array(pts), np.array(tri), bone, lambda p: mix(col, np.array(col) * 3.5 + .03, smooth(top - r * .5, top, p[:, 1])), 1.4))

    def tube(self, bone, pts, rs, col, n=6, flat=1.0, tip=None, scale=1.3):
        pts = [np.array(p, float) for p in pts]
        out, tri = [], []
        for i, p in enumerate(pts):
            d = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
            x = unit(np.cross(d, V(0, 0, 1) if abs(d[2]) < .9 else V(1, 0, 0))); y = np.cross(d, x)
            for j in range(n):
                u = 2 * np.pi * j / n
                out.append(p + (x * np.cos(u) + y * np.sin(u) * flat) * rs[i])
        for i in range(len(pts) - 1):
            for j in range(n):
                a, b = i * n + j, i * n + (j + 1) % n
                tri += [(a, a + n, b), (b, a + n, b + n)]
        a, b = pts[0], pts[-1]; ab = b - a

        def paint(p):
            t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
            c = mix(col, tip if tip is not None else col, t)
            return c * (.75 + .5 * noise(p * V(1, .3, 1), 260))[:, None]
        self.extra.append((np.array(out), np.array(tri), bone, paint, scale))

    def tuft(self, bone, root, tip, wide, normal):
        """Mecha de pelo deitada sobre o corpo: quebra a silhueta lisa."""
        root, tip = np.array(root, float), np.array(tip, float)
        d = unit(tip - root); side = unit(np.cross(d, normal))
        m = lerp(root, tip, .45) + np.array(normal) * wide * .55
        pts = np.array([root - side * wide, root + side * wide, m - side * wide * .7, m + side * wide * .7, tip])
        tri = np.array([(0, 1, 2), (1, 3, 2), (2, 3, 4)])
        self.extra.append((np.concatenate([pts, pts - np.array(normal) * .002]), np.concatenate([tri, tri[:, ::-1] + 5]), bone, None, 1.0))

    def fringe(self, spots, wide, long, lift=.35, seed=1, flow=None):
        """Espalha mechas na pele: spots = [(osso, a, b, n, para fora, fluxo)] entre dois pontos."""
        r = np.random.RandomState(seed)
        for bone, a, b, n, out, fl in spots:
            for i in range(n):
                p = lerp(np.array(a, float), np.array(b, float), (i + r.uniform(.2, .8)) / n)
                o = unit(np.array(out, float) + r.normal(size=3) * .12)
                for _ in range(14):  # encosta na pele
                    p = p - o * self.field(p[None])[0]
                if abs(self.field(p[None])[0]) > .004: continue  # nao achou a pele
                e = 1e-3; g = V(*[(self.field((p + d)[None]) - self.field((p - d)[None]))[0] for d in np.eye(3) * e])
                g = unit(g); f = unit(np.array(fl, float) - g * (np.array(fl, float) @ g))
                L = long * r.uniform(.75, 1.25); up = lift
                if g[1] < -.6 and p[2] < self.at("Neck")[2] * .6: L *= .65; up *= .3  # barriga
                self.tuft(bone, p - g * wide * .35, p + f * L + g * L * up, wide * r.uniform(.8, 1.2), g)

    def ear(self, bone, base, tip, wide, out, col, inner, round_=False, dark_tip=0.0, tuft=0.0):
        """Folha em concha: costas com pelo, dentro clara."""
        base, tip, out = (np.array(q, float) for q in (base, tip, out))
        ax = tip - base; long = np.linalg.norm(ax); ax /= long
        out = unit(out - ax * (out @ ax)); side = np.cross(ax, out)
        n = 8; pts = []
        prof = (lambda t: np.sqrt(max(1 - (t * 1.02 - .05) ** 4, 0.0))) if round_ else (lambda t: np.sin(np.pi * min(t * .78 + .22, 1.0)) ** .75)
        for face in (0, 1):
            for i in range(n):
                t = i / (n - 1); w = wide * max(prof(t), .03)
                for s in (-1, -.55, 0, .55, 1):
                    pts.append(base + ax * long * t + side * s * w + out * ((abs(s) ** 1.7) * w * .6 - face * (.12 * wide * (1 - abs(s) ** 3) + .002)))
        tri = []
        for face in (0, 1):
            for i in range(n - 1):
                for j in range(4):
                    a = face * n * 5 + i * 5 + j
                    q = [(a, a + 1, a + 5), (a + 1, a + 6, a + 5)]
                    tri += q if face == 0 else [t[::-1] for t in q]
        pts, tri = np.array(pts), np.array(tri)
        for face, c in ((0, inner), (1, col)):
            def paint(p, c=np.array(c, float), face=face):
                t = ((p - base) @ ax) / long; s = np.abs((p - base) @ side) / wide
                st = noise(p - ax * ((p @ ax) * .85)[:, None], 330)
                k = mix(c, c * V(.13, .09, .08), smooth(.72, .1, s) * smooth(.92, .25, t) * .95) if face == 0 else np.tile(c, (len(p), 1))
                k = mix(k, col, smooth(.72, .98, s) * (face == 0) * .8)
                k = mix(k, DARK, smooth(1 - dark_tip, 1 - dark_tip * .5, t)) if dark_tip else k
                return k * (.62 + .76 * st)[:, None]
            f = tri[: len(tri) // 2] if face == 0 else tri[len(tri) // 2:] - n * 5
            self.extra.append((pts[face * n * 5:(face + 1) * n * 5], f, bone, paint, 1.2))
        if tuft:
            self.tube(bone, [tip - ax * .03, tip + ax * tuft * .55, tip + ax * tuft], [.009, .006, .001], DARK, 4)

    # ------------------------------------------------ malha
    def field(self, p):
        d = None
        for k, seg in self.groups:
            e = np.min([cone(p, *q[1:]) for q in seg], 0)
            if d is None:
                d = e
                continue
            h = np.clip(.5 + .5 * (d - e) / k, 0, 1)
            d = d * (1 - h) + e * h - k * h * (1 - h)
        return d

    def weights(self, p, soft):
        names = [b[0] for b in self.bones]
        D = np.full((len(p), len(names)), 9.0)
        for _, seg in self.groups:
            for q in seg:
                i = names.index(q[0]); D[:, i] = np.minimum(D[:, i], cone(p, *q[1:]))
        for i, n in enumerate(names):  # perna de um lado nao puxa a do outro
            if n[:3] in ("FL_", "HL_", "FR_", "HR_"):
                D[:, i] += np.where(p[:, 0] * (1 if n[1] == "L" else -1) < 0, np.abs(p[:, 0]) * 6, 0)
        W = np.exp(-(D - D.min(1, keepdims=True)) / soft)
        order = np.argsort(-W, 1)[:, :4]
        w = np.take_along_axis(W, order, 1)
        w[w < .03] = 0
        return order, w / w.sum(1, keepdims=True)

    def normal(self, v, e):
        return unit(np.stack([self.field(v + d) - self.field(v - d) for d in np.eye(3) * e], 1))

    def build(self, vox, faces, soft, size, paint, fur, path):
        """fur = (largura da mecha, comprimento, contraste)."""
        segs = [q for _, s in self.groups for q in s]
        lo = np.min([np.minimum(q[1], q[2]) - max(q[3], q[4]) for q in segs], 0) - vox * 4
        hi = np.max([np.maximum(q[1], q[2]) + max(q[3], q[4]) for q in segs], 0) + vox * 4
        n = np.ceil((hi - lo) / vox).astype(int)
        big = 3 * vox; nb = np.ceil((hi - lo) / big).astype(int) + 2
        g = np.stack(np.meshgrid(*[lo[i] + np.arange(nb[i]) * big for i in range(3)], indexing="ij"), -1).reshape(-1, 3)
        rough = np.concatenate([self.field(q) for q in np.array_split(g, max(1, len(g) // 50000))]).reshape(nb)
        near = lambda p: map_coordinates(rough, ((p - lo) / big).T, order=1, mode="nearest")
        g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * vox for i in range(3)], indexing="ij"), -1).reshape(-1, 3)
        f = near(g); q = np.where(np.abs(f) < big * 1.3)[0]
        f[q] = np.concatenate([self.field(g[z]) for z in np.array_split(q, max(1, len(q) // 50000))])
        f = f.reshape(n)
        v, t, _, _ = measure.marching_cubes(f, 0.0)
        v = v * vox + lo
        v, t = fast_simplification.simplify(v.astype("f4"), t.astype("i4"), target_count=faces, agg=4)
        v = v.astype(float); nrm = self.normal(v, vox * .5)
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        if (fn * nrm[t[:, 0]]).sum() < 0:
            t = t[:, ::-1]
        names = [b[0] for b in self.bones]
        j, w = self.weights(v, soft)
        P, N, J, W, T, K, S = [v], [nrm], [j], [w], [t], [np.full(len(t), -1)], [v]
        base = len(v)
        for i, (pts, tri, bone, fn_, scale) in enumerate(self.extra):
            m = np.zeros_like(pts); fn = np.cross(pts[tri[:, 1]] - pts[tri[:, 0]], pts[tri[:, 2]] - pts[tri[:, 0]])
            for q in range(3):
                np.add.at(m, tri[:, q], fn)
            m = unit(m)
            if fn_ is None:  # mecha: luz igual a da pele em volta
                m = self.normal(pts, vox * .5)
                jj, ww = self.weights(pts, soft)
            else:
                jj = np.zeros((len(pts), 4), int); jj[:, 0] = names.index(bone); ww = np.zeros((len(pts), 4)); ww[:, 0] = 1
            P.append(pts); N.append(m); J.append(jj); W.append(ww); T.append(tri + base); K.append(np.full(len(tri), i)); S.append(pts * scale + 5.0 * (i + 1))
            base += len(pts)
        P, N, J, W, T, K, S = [np.concatenate(q) for q in (P, N, J, W, T, K, S)]
        G = np.zeros(len(P))
        for i, nm in enumerate(names):
            if nm[:3] in ("FL_", "FR_", "HL_", "HR_"):
                up, low = self.at(nm[:3] + "U")[1], self.at(nm[:3] + "L")[1]
                G += (W * (J == i)).sum(1) * smooth(up, low, P[:, 1])
        # ---- abre a pele num plano
        at = xatlas.Atlas(); at.add_mesh(S.astype("f4"), T.astype("u4"), N.astype("f4"))
        co = xatlas.ChartOptions(); co.max_iterations = 3; co.max_cost = 6.0
        po = xatlas.PackOptions(); po.resolution = size; po.padding = 3; po.bilinear = True
        at.generate(co, po)
        vm, T2, uv = at[0]
        P, N, J, W, G = P[vm], N[vm], J[vm], W[vm], G[vm]
        # ---- pinta ponto a ponto da textura
        px = uv * size - .5
        pos = np.zeros((size, size, 3)); nor = np.zeros((size, size, 3)); kind = np.full((size, size), -9); leg = np.zeros((size, size))
        for f_i, tr in enumerate(T2):
            q = px[tr]; x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, size)
            X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
            d = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
            if abs(d) < 1e-9: continue
            b = ((X - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (Y - q[0, 1])) / d
            c = ((q[1, 0] - q[0, 0]) * (Y - q[0, 1]) - (X - q[0, 0]) * (q[1, 1] - q[0, 1])) / d
            a = 1 - b - c; ok = (a > -.02) & (b > -.02) & (c > -.02)
            yy, xx = Y[ok], X[ok]; B = np.stack([a[ok], b[ok], c[ok]], 1)
            pos[yy, xx] = B @ P[tr]; nor[yy, xx] = B @ N[tr]; leg[yy, xx] = B @ G[tr]; kind[yy, xx] = K[f_i]
        img = np.zeros((size, size, 3))
        m = kind == -1
        for i, e in enumerate(self.extra):
            if e[3] is None: m |= kind == i
            else:
                q = kind == i
                if q.any(): img[q] = e[3](pos[q])
        p, nn = pos[m], unit(nor[m])
        lg = np.clip(leg[m], 0, 1)
        # fluxo do pelo: para tras no corpo, para baixo nas pernas
        fl = mix(V(0, -.38, -1), V(0, -1, -.25), lg) + (noise(p, 7)[:, None] - .5) * V(.5, .7, .2)
        fl = unit(fl - nn * (fl * nn).sum(1)[:, None])
        wide, long, contrast = fur
        st = np.zeros(len(p)); wd = np.zeros(len(p))
        for s in np.linspace(-1, 1, 11):
            st += noise(p + fl * s * long, 1 / wide); wd += noise(p + fl * s * long * 2.2 + 3.3, .36 / wide)
        st = (st / 11 - .5) * 3.2 + (wd / 11 - .5) * 2.6
        fine = (noise(p + fl * .01, 2.3 / wide) - .5) * .5
        # sombra de contato nas dobras
        ao = np.ones(len(p))
        for h in (.02, .05, .10):
            h *= max(1, vox / .01)
            ao -= np.clip(h - near(p + nn * h), 0, h) / h * .26
        out = []
        for pt in (paint if isinstance(paint, list) else [paint]):
            c = np.clip(pt(p, nn, lg, st), 0, 1)
            c = c * np.clip(1 + (st + fine) * contrast, .35, 1.75)[:, None] * np.clip(ao, .35, 1)[:, None]
            im = img.copy(); im[m] = c
            idx = distance_transform_edt(kind == -9, return_distances=False, return_indices=True)
            im = im[idx[0], idx[1]]
            s = np.where(im <= .0031308, im * 12.92, 1.055 * np.clip(im, 1e-6, None) ** (1 / 2.4) - .055)
            out.append(Image.fromarray((np.clip(s, 0, 1) * 255 + .5).astype("u1")))
        for i, im in enumerate(out):
            im.save(path + ("" if i == 0 else "_branco") + ".png", optimize=True)
        self.save(path + ".glb", P, N, uv, J, W, T2)

    def save(self, path, P, N, UV, J, W, T):
        names = [b[0] for b in self.bones]
        blob = bytearray(); views = []; acc = []

        def put(a, ct, ty, target=None, mm=False):
            while len(blob) % 4: blob.append(0)
            a = np.ascontiguousarray(a)
            views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": a.nbytes, **({"target": target} if target else {})})
            blob.extend(a.tobytes())
            acc.append({"bufferView": len(views) - 1, "componentType": ct, "count": len(a), "type": ty, **({"min": a.min(0).tolist(), "max": a.max(0).tolist()} if mm else {})})
            return len(acc) - 1
        at = {"POSITION": put(P.astype("f4"), 5126, "VEC3", 34962, True), "NORMAL": put(N.astype("f4"), 5126, "VEC3", 34962),
              "TEXCOORD_0": put(UV.astype("f4"), 5126, "VEC2", 34962),
              "JOINTS_0": put(J.astype("u2"), 5123, "VEC4", 34962), "WEIGHTS_0": put(W.astype("f4"), 5126, "VEC4", 34962)}
        idx = put(T.reshape(-1).astype("u4"), 5125, "SCALAR", 34963)
        inv = []; nodes = [{"name": "Corpo", "mesh": 0, "skin": 0}]
        for n, p, a in self.bones:
            nodes.append({"name": n, "translation": (a - (V(0, 0, 0) if p is None else self.at(p))).tolist()})
            m = np.eye(4); m[3, :3] = -a; inv.append(m)
        for i, (n, p, a) in enumerate(self.bones):
            if p is not None:
                nodes[names.index(p) + 1].setdefault("children", []).append(i + 1)
        ib = put(np.array(inv, "f4").reshape(-1, 16), 5126, "MAT4")
        g = {"asset": {"version": "2.0", "generator": "tools/fauna/esculpir.py"}, "scene": 0, "scenes": [{"nodes": [0, 1]}], "nodes": nodes,
             "meshes": [{"name": "Corpo", "primitives": [{"attributes": at, "indices": idx, "material": 0}]}], "materials": [{"name": "Pelo", "pbrMetallicRoughness": {"metallicFactor": 0}}],
             "skins": [{"joints": list(range(1, len(nodes))), "inverseBindMatrices": ib, "skeleton": 1}],
             "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
        js = json.dumps(g, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
        while len(blob) % 4: blob.append(0)
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))
        print("%-12s %5d pontos %5d triangulos %4d KB" % (path.split("/")[-1], len(P), len(T), (len(js) + len(blob)) // 1024))


# ------------------------------------------------------------------ quadrupedes

def quad(s):
    """Medidas da especie (y, z). trunk: do quadril ao cranio [(y, z, raio, osso, largura)]."""
    b = Body()
    hip, neck, head = (V(0, *s[k]) for k in ("hip", "neck", "head"))
    mid = V(0, *s["mid"])
    b.bone("Root", None, hip); b.bone("Chest", "Root", mid); b.bone("Neck", "Chest", neck); b.bone("Head", "Neck", head)
    t = s["tail"]
    b.bone("Tail1", "Root", (0, t[0][0], t[0][1])); b.bone("Tail2", "Tail1", (0, t[len(t) // 2][0], t[len(t) // 2][1]))
    ear = V(*s["ear"][0])
    b.bone("EarL", "Head", ear); b.bone("EarR", "Head", ear * V(-1, 1, 1))
    for key, n in (("fore", "F"), ("hind", "H")):
        for side, m in (("L", V(1, 1, 1)), ("R", V(-1, 1, 1))):
            q = [V(*c) * m for c in s[key]]
            b.bone(n + side + "_U", "Chest" if n == "F" else "Root", q[0]); b.bone(n + side + "_L", n + side + "_U", q[1]); b.bone(n + side + "_F", n + side + "_L", q[2])
    k = s["k"]
    b.chain([(V(0, y, z), r, o, w) for y, z, r, o, w in s["trunk"]], k)
    b.chain([(V(0, y, z), r, "Tail1" if i < len(t) // 2 else "Tail2") for i, (y, z, r) in enumerate(t)], k * .35, 4)
    for key, n in (("fore", "F*"), ("hind", "H*")):
        q = [V(*c) for c in s[key]]; r = s[key + "_r"]
        # musculo de cima: duas massas achatadas (escapula / coxa)
        for a, c, ra, rc in s[key + "_m"]:
            b.pair(n + "_U", V(*a), V(*c), ra, rc, (.55, 1, 1), k * .8)
        for sd, side in ((1, "L"), (-1, "R")):
            m = V(sd, 1, 1); nn = n.replace("*", side)
            b.chain([(q[1] * m, r[0], nn + "_L"), (lerp(q[1], q[2], .35) * m, r[1], nn + "_L"), (q[2] * m, r[2], nn + "_F"), (lerp(q[2], q[3], .5) * m, r[3], nn + "_F"), (q[3] * m, r[4], nn + "_F")], s["kl"], 3)
            toe = s.get("toe", 0)
            if toe:
                e = q[3] * m
                for dx in (-.55, .55) if not s.get("wide_paw") else (-.8, 0, .8):
                    b.add(nn + "_F", e + V(dx * r[4] * .8, 0, 0), e + V(dx * r[4] * 1.0, -r[4] * .15, toe), r[4] * .85, r[4] * .62, (1, .85, 1), s["kl"] * .35)
    for f in s["face"]:
        (b.add if f[0] == 0 else b.pair)("Head", V(*f[1]), V(*f[2]), f[3], f[4], f[5] if len(f) > 5 else (1, 1, 1), f[6] if len(f) > 6 else k * .35)
    x, y, z, r = s["eye"]; c = V(x, y, z); d = unit(V(1, .1, s.get("look", .55) * .8))
    for _ in range(30):
        c = c - d * (b.field(c[None])[0] + r * .38)
    s["eye"] = x, y, z, r = (*c, r)
    for m in (1, -1):
        b.eye(V(x * m, y, z), r, s["iris"], V(m, .12, s.get("look", .55)), s.get("slit", False))
        a = s["ear"]
        b.ear("Ear" + ("L" if m > 0 else "R"), ear * V(m, 1, 1), V(*a[1]) * V(m, 1, 1), a[2], V(a[3][0] * m, a[3][1], a[3][2]), *s["earc"], **s.get("eark", {}))
    c = s["nose"]
    b.ball("Head", V(0, c[0], c[1]), c[2], c[4] if len(c) > 4 else (.02, .017, .016), c[3])
    return b


def rim(c, p, s, dark, amount=.9, size=2.0):
    """Contorno escuro do olho."""
    x, y, z, r = s["eye"]
    c = mix(c, dark, blob(both(p), (x, y + r * .9, z), (r * 1.6, r * .7, r * 1.7)) * .7)
    return mix(c, dark, np.clip(blob(both(p), (x, y, z), (r * size, r * size * .85, r * size * 1.1)) * 1.6, 0, 1) * amount)


def mouth(c, p, a, b, dark=(.03, .022, .02), w=.0035):
    """Linha da boca, de lado, entre dois pontos (y, z)."""
    a, b = np.array(a), np.array(b); q = p[:, 1:]; ab = b - a
    t = np.clip(((q - a) @ ab) / (ab @ ab), 0, 1)
    return mix(c, dark, smooth(w * 1.5, w * .3, np.linalg.norm(q - a - t[:, None] * ab, axis=1)) * .8 * smooth(0, .15, t) )


def lebre():
    s = dict(hip=(.215, -.12), mid=(.20, -.01), neck=(.245, .135), head=(.305, .195), k=.032, kl=.012, toe=.026,
             trunk=[(.185, -.185, .070, "Root", .9), (.205, -.12, .098, "Root", .86), (.205, -.02, .088, "Chest", .82), (.195, .08, .076, "Chest", .8), (.235, .135, .058, "Neck", .82), (.300, .190, .043, "Neck", .86)],
             tail=[(.225, -.225, .026), (.25, -.25, .030), (.268, -.272, .014)],
             fore=[(.045, .18, .10), (.046, .115, .085), (.044, .045, .115), (.044, .013, .125)], fore_r=(.021, .017, .0115, .012, .0115), fore_m=[((.045, .19, .09), (.046, .115, .085), .045, .022)],
             hind=[(.055, .20, -.11), (.072, .105, -.02), (.068, .050, -.165), (.068, .013, -.075)], hind_r=(.036, .027, .014, .015, .0125), hind_m=[((.055, .20, -.12), (.07, .11, -.03), .085, .040), ((.055, .17, -.16), (.07, .10, -.06), .055, .035)],
             face=[(0, (0, .318, .205), (0, .315, .250), .040, .036, (.9, 1, 1)), (0, (0, .302, .252), (0, .288, .298), .031, .0215, (.95, 1, 1)), (1, (.016, .284, .285), (.013, .281, .302), .016, .013), (0, (0, .278, .255), (0, .270, .285), .02, .012)],
             nose=(.294, .318, .0085, (1.2, .75, .7), (.16, .07, .06)), eye=(.0305, .325, .250, .0100), iris=(.20, .085, .02), look=.25,
             ear=[(.016, .345, .19), (.040, .500, .115), .023, (.55, -.1, .8)], earc=((.34, .24, .15), (.60, .43, .34)), eark=dict(dark_tip=.16))
    b = quad(s)
    b.fringe([("Chest", (.02, .13, .13), (-.02, .13, .13), 5, (0, -.3, 1), (0, -1, 0)), ("Tail1", (0, .235, -.235), (0, .27, -.27), 5, (0, .4, -1), (0, 1, -.5))], .011, .032, .25)

    def paint(p, n, lg, st):
        c = mix((.36, .245, .145), (.17, .115, .07), smooth(-.1, .9, n[:, 1]) * .55 + smooth(-.1, .7, st) * .45)
        c = mix(c, (.80, .75, .66), smooth(-.2, -.75, n[:, 1]) * (1 - lg))
        c = mix(c, (.48, .31, .17), blob(p, (0, .25, .14), (.09, .05, .06)) * .7 + smooth(.12, .03, p[:, 1]) * .6)
        c = mix(c, (.86, .83, .77), smooth(-.232, -.255, p[:, 2]) * smooth(.5, -.2, n[:, 1]))
        c = mix(c, (.66, .55, .41), np.clip(blob(both(p), (.034, .324, .250), (.02, .02, .024)) * 1.3, 0, 1) * .8 + blob(p, (0, .275, .295), (.05, .014, .04)) * .7)
        return rim(c, p, s, (.03, .02, .015), .95, 1.45)
    return b, .0062, 3300, .010, 512, paint, (.0045, .012, .34)


def corco():
    s = dict(hip=(.675, -.32), mid=(.655, -.06), neck=(.745, .315), head=(1.02, .455), k=.055, kl=.016,
             trunk=[(.665, -.40, .098, "Root", .85), (.68, -.32, .132, "Root", .80), (.665, -.14, .137, "Root", .78), (.648, .05, .146, "Chest", .74), (.645, .20, .138, "Chest", .70), (.735, .325, .095, "Neck", .74), (.875, .40, .063, "Neck", .8), (1.005, .455, .050, "Neck", .9)],
             tail=[(.735, -.455, .024), (.715, -.485, .024), (.69, -.50, .010)],
             fore=[(.068, .60, .21), (.072, .455, .185), (.064, .245, .205), (.064, .022, .215)], fore_r=(.034, .024, .0175, .0130, .0185), fore_m=[((.06, .68, .16), (.072, .47, .185), .085, .036)],
             hind=[(.075, .66, -.31), (.090, .475, -.235), (.072, .285, -.405), (.072, .022, -.355)], hind_r=(.046, .034, .0195, .0140, .0185), hind_m=[((.07, .67, -.30), (.09, .485, -.235), .120, .052), ((.065, .62, -.37), (.085, .44, -.28), .080, .042)],
             face=[(0, (0, 1.035, .465), (0, 1.030, .515), .058, .050, (.9, 1, 1)), (0, (0, 1.020, .53), (0, .966, .640), .041, .0265, (.9, 1, 1)), (0, (0, .985, .52), (0, .945, .625), .030, .0175), (1, (.034, 1.063, .495), (.032, 1.058, .53), .015, .012)],
             nose=(.975, .662, .0165, (1.1, .8, .65)), eye=(.0425, 1.038, .521, .0165), iris=(.10, .05, .02), look=.3,
             ear=[(.034, 1.072, .445), (.135, 1.185, .405), .041, (.35, -.1, .9)], earc=((.33, .19, .10), (.70, .62, .52)), eark=dict(dark_tip=.07))
    b = quad(s)
    for m in (1, -1):  # galhada curta de tres pontas
        f = lambda *q: V(q[0] * m, q[1], q[2])
        horn, tip = (.13, .085, .05), (.62, .52, .38)
        b.tube("Head", [f(.022, 1.075, .47), f(.027, 1.090, .47), f(.036, 1.14, .47), f(.050, 1.205, .455), f(.050, 1.275, .435)], [.020, .014, .0125, .010, .002], horn, 6, tip=tip)
        b.tube("Head", [f(.040, 1.155, .465), f(.046, 1.195, .50), f(.044, 1.225, .515)], [.009, .0065, .0015], horn, 5, tip=tip)
        b.tube("Head", [f(.050, 1.205, .455), f(.058, 1.228, .42), f(.058, 1.25, .402)], [.0085, .006, .0015], horn, 5, tip=tip)
    b.fringe([("Root", (0, .70, -.45), (0, .60, -.44), 5, (0, 0, -1), (0, -1, -.2))], .02, .045, .2)

    def paint(p, n, lg, st):
        c = mix((.42, .205, .085), (.27, .13, .058), smooth(.25, .95, n[:, 1]) * .75 + smooth(.1, .8, st) * .3)
        c = mix(c, (.66, .47, .31), smooth(-.25, -.85, n[:, 1]) * (1 - lg) * (p[:, 1] < .9))
        c = mix(c, (.56, .37, .22), lg * smooth(.2, .8, np.abs(n[:, 0])) * (np.sign(n[:, 0]) != np.sign(p[:, 0])) * .8)
        c = mix(c, (.24, .135, .075), smooth(.42, .18, p[:, 1]) * .65)
        e = np.sqrt((p[:, 0] / .085) ** 2 + ((p[:, 1] - .655) / .095) ** 2)
        c = mix(c, (.94, .91, .85), smooth(1.05, .85, e) * smooth(-.36, -.40, p[:, 2]) * smooth(-.25, -.55, n[:, 2]))  # espelho branco
        c = mix(c, (.30, .20, .14), blob(p, (0, 1.01, .585), (.05, .03, .05)) * .75)
        c = mix(c, (.80, .72, .62), np.clip(blob(p, (0, .945, .63), (.05, .022, .035)) * 1.4, 0, 1) + 0)
        c = mix(c, (.76, .66, .54), blob(p, (0, .90, .475), (.045, .06, .035)) * .85)
        c = mix(c, (.045, .035, .03), blob(p, (0, .968, .655), (.03, .02, .02)))
        c = mouth(c, p, (.952, .650), (.965, .585), w=.0025)
        c = rim(rim(c, p, s, (.62, .47, .32), .55, 2.4), p, s, (.03, .02, .015), .95, 1.35)
        return mix(c, (.035, .028, .025), smooth(.050, .040, p[:, 1]))

    def white(p, n, lg, st):
        c = paint(p, n, lg, st); g = c.mean(1)
        k = mix((.60, .56, .50), (.88, .86, .81), smooth(.02, .40, g))
        return mix(k, c, np.maximum(smooth(.050, .040, p[:, 1]), smooth(.075, .04, g)))
    return b, .009, 5200, .020, 1024, [paint, white], (.0048, .016, .24)


def raposa():
    s = dict(hip=(.355, -.19), mid=(.345, -.02), neck=(.395, .185), head=(.470, .290), k=.036, kl=.012, toe=.020,
             trunk=[(.35, -.25, .058, "Root", .9), (.358, -.19, .078, "Root", .84), (.348, -.07, .074, "Root", .82), (.340, .06, .082, "Chest", .80), (.352, .14, .082, "Chest", .80), (.402, .205, .073, "Neck", .9), (.462, .285, .056, "Neck", 1.0)],
             tail=[(.375, -.285, .026), (.335, -.38, .046), (.275, -.50, .060), (.222, -.62, .054), (.195, -.72, .008)],
             fore=[(.045, .32, .15), (.049, .225, .13), (.044, .085, .148), (.044, .020, .156)], fore_r=(.026, .021, .0145, .0145, .0165), fore_m=[((.042, .355, .12), (.049, .23, .13), .055, .028)],
             hind=[(.05, .345, -.185), (.060, .235, -.125), (.050, .128, -.225), (.050, .020, -.198)], hind_r=(.032, .024, .0150, .0145, .0165), hind_m=[((.045, .35, -.18), (.06, .24, -.13), .070, .036), ((.045, .32, -.22), (.058, .215, -.16), .045, .028)],
             face=[(0, (0, .478, .300), (0, .474, .335), .055, .047, (1.05, .95, 1)), (0, (0, .462, .350), (0, .437, .448), .030, .0135, (.95, 1, 1)), (0, (0, .440, .345), (0, .424, .430), .022, .010), (1, (.032, .450, .315), (.040, .440, .295), .026, .020), (1, (.022, .497, .348), (.027, .497, .33), .011, .011)],
             nose=(.443, .459, .0095, (1.1, .85, .8)), eye=(.0300, .477, .3515, .0088), iris=(.50, .24, .035), look=.75, slit=True,
             ear=[(.034, .508, .285), (.058, .605, .270), .036, (.35, -.05, .9)], earc=((.035, .026, .023), (.60, .50, .40)))
    b = quad(s)
    b.fringe([("Head", (.05, .47, .29), (.05, .425, .295), 5, (1, 0, .2), (.35, -.8, -.6)), ("Head", (-.05, .47, .29), (-.05, .425, .295), 5, (-1, 0, .2), (-.35, -.8, -.6)),
              ("Neck", (.03, .36, .24), (-.03, .36, .24), 6, (0, -.4, 1), (0, -1, -.2)), ("Neck", (.025, .32, .21), (-.025, .32, .21), 5, (0, -.4, 1), (0, -1, -.2)),
              ("Tail2", (0, .30, -.50), (0, .19, -.68), 9, (0, -1, -.3), (0, -.45, -1)), ("Tail1", (0, .37, -.40), (0, .27, -.62), 8, (0, 1, 0), (0, -.3, -1)), ("Tail2", (.05, .28, -.48), (.03, .20, -.68), 6, (1, 0, 0), (.2, -.4, -1)), ("Tail2", (-.05, .28, -.48), (-.03, .20, -.68), 6, (-1, 0, 0), (-.2, -.4, -1)),
              ("Root", (.03, .28, -.12), (.03, .27, .08), 5, (.4, -1, 0), (0, -.5, -1)), ("Root", (-.03, .28, -.12), (-.03, .27, .08), 5, (-.4, -1, 0), (0, -.5, -1))], .013, .044, .22)

    def paint(p, n, lg, st):
        c = mix((.52, .165, .032), (.30, .085, .02), smooth(.4, 1, n[:, 1]) * .6 + smooth(.2, .9, st) * .35)
        c = mix(c, (.60, .25, .08), smooth(.4, -.4, n[:, 1]) * .5)
        body = (1 - lg) * (p[:, 2] > -.28)
        c = mix(c, (.78, .72, .64), smooth(-.25, -.75, n[:, 1] + st * .12) * body)
        bib = smooth(.19, .235, p[:, 2] + st * .01) * smooth(.445, .425, p[:, 1]) * smooth(.052, .036, np.abs(p[:, 0]) - (p[:, 2] - .25) * .15)
        c = mix(c, (.86, .82, .75), np.clip(bib, 0, 1))
        muzz = smooth(.335, .365, p[:, 2]) * smooth(.4495, .4425, p[:, 1] + (p[:, 2] - .43) * .10)
        c = mix(c, (.88, .84, .77), muzz)
        c = mix(c, (.86, .81, .73), np.clip(blob(both(p), (.046, .438, .315), (.02, .022, .035)) * 1.5, 0, 1))
        c = mix(c, (.10, .05, .035), blob(both(p), (.016, .458, .405), (.008, .010, .030)) * .75)
        c = mix(c, (.022, .017, .016), smooth(.185, .12, p[:, 1] + st * .012) * lg)
        c = mix(c, (.16, .07, .04), smooth(.35, .9, st) * smooth(-.3, -.4, p[:, 2]) * .6)
        c = mix(c, (.90, .87, .81), smooth(-.625, -.645, p[:, 2] + st * .014) * (1 - lg))
        c = mouth(c, p, (.4295, .455), (.4365, .385), w=.0018)
        return rim(c, p, s, (.02, .014, .012), .95, 1.5)
    return b, .0066, 4300, .013, 1024, paint, (.0045, .017, .30)


def javali():
    s = dict(hip=(.605, -.38), mid=(.61, -.05), neck=(.66, .40), head=(.585, .56), k=.075, kl=.026,
             trunk=[(.57, -.53, .135, "Root", .85), (.60, -.38, .205, "Root", .76), (.595, -.15, .228, "Root", .74), (.615, .08, .255, "Chest", .70), (.645, .26, .262, "Chest", .66), (.650, .42, .222, "Neck", .68), (.605, .56, .160, "Neck", .74)],
             tail=[(.60, -.64, .018), (.50, -.685, .012), (.41, -.69, .010), (.36, -.69, .016)],
             fore=[(.11, .55, .24), (.115, .37, .205), (.105, .165, .225), (.105, .036, .235)], fore_r=(.062, .046, .032, .029, .033), fore_m=[((.10, .60, .20), (.115, .39, .205), .150, .068)],
             hind=[(.11, .57, -.37), (.125, .37, -.28), (.110, .215, -.415), (.110, .036, -.375)], hind_r=(.072, .050, .033, .029, .033), hind_m=[((.10, .57, -.36), (.125, .39, -.28), .170, .082), ((.10, .52, -.44), (.12, .35, -.33), .110, .064)],
             face=[(0, (0, .585, .57), (0, .555, .69), .138, .102, (.82, 1, 1), .05), (0, (0, .515, .72), (0, .425, .915), .078, .050, (.88, 1, 1), .04), (0, (0, .44, .70), (0, .385, .86), .058, .030, (.9, 1, 1), .03), (1, (.075, .665, .66), (.062, .635, .73), .032, .018, (1, 1, 1), .03), (1, (.045, .425, .825), (.05, .43, .85), .022, .017, (1, 1, 1), .02)],
             nose=(.424, .955, .050, (1.0, .92, .32), (.13, .075, .065)), eye=(.0865, .613, .712, .0135), iris=(.24, .10, .03), look=.5,
             ear=[(.082, .705, .545), (.150, .865, .500), .056, (.45, -.1, .85)], earc=((.075, .055, .042), (.20, .14, .11)))
    b = quad(s)
    for m in (1, -1):
        b.ball("Head", V(.017 * m, .428, .970), .0095, DARK, (.8, 1.2, .5))  # ventas
        b.tube("Head", [V(.052 * m, .412, .850), V(.082 * m, .420, .872), V(.102 * m, .455, .868), V(.104 * m, .505, .845)], [.0155, .0145, .010, .0015], (.62, .54, .38), 7, tip=(.88, .84, .72))
        b.tube("Head", [V(.050 * m, .445, .815), V(.076 * m, .452, .828), V(.088 * m, .480, .824)], [.014, .011, .002], (.60, .52, .36), 6, tip=(.84, .79, .66))
    b.fringe([("Chest", (.0, .86, .42), (.0, .80, -.10), 17, (0, 1, 0), (0, .55, -1)), ("Chest", (.022, .85, .40), (.022, .80, -.08), 15, (.3, 1, 0), (.1, .5, -1)), ("Chest", (-.022, .85, .40), (-.022, .80, -.08), 15, (-.3, 1, 0), (-.1, .5, -1)), ("Neck", (0, .78, .55), (0, .85, .43), 5, (0, 1, .2), (0, .5, -1))], .026, .115, .62, 3)
    b.fringe([("Root", (0, .80, -.12), (0, .78, -.42), 8, (0, 1, 0), (0, .2, -1)), ("Head", (.11, .50, .60), (.09, .44, .68), 5, (1, -.4, 0), (.2, -1, -.5)), ("Head", (-.11, .50, .60), (-.09, .44, .68), 5, (-1, -.4, 0), (-.2, -1, -.5)),
              ("Chest", (.05, .38, .30), (.05, .37, -.20), 8, (.3, -1, 0), (0, -.7, -1)), ("Chest", (-.05, .38, .30), (-.05, .37, -.20), 8, (-.3, -1, 0), (0, -.7, -1)), ("Tail2", (.0, .37, -.69), (0, .35, -.69), 4, (0, 0, -1), (0, -1, -.1))], .022, .075, .3, 4)

    def paint(p, n, lg, st):
        c = mix((.115, .076, .050), (.050, .034, .025), smooth(-.1, .8, n[:, 1]) * .7 + smooth(-.6, .3, -st) * .3)
        c = mix(c, (.27, .195, .125), smooth(.35, 1.1, st) * .55 * (1 - lg))
        c = mix(c, (.21, .15, .10), smooth(.62, .80, p[:, 2]) * smooth(.60, .50, p[:, 1]) * .75)
        c = mix(c, (.022, .017, .015), smooth(.38, .22, p[:, 1]) * lg)
        c = mix(c, (.12, .07, .06), smooth(.895, .925, p[:, 2]))
        c = mouth(c, p, (.393, .885), (.428, .75), w=.005)
        return rim(c, p, s, (.012, .009, .008), .9, 1.8)
    return b, .0125, 5000, .034, 1024, paint, (.0085, .036, .42)


def lobo():
    s = dict(hip=(.700, -.36), mid=(.675, -.04), neck=(.765, .345), head=(.870, .515), k=.062, kl=.020, toe=.036,
             trunk=[(.69, -.46, .098, "Root", .9), (.70, -.36, .134, "Root", .82), (.675, -.15, .132, "Root", .78), (.658, .08, .158, "Chest", .76), (.675, .24, .164, "Chest", .76), (.765, .36, .140, "Neck", .84), (.852, .485, .100, "Neck", .95)],
             tail=[(.725, -.515, .038), (.635, -.60, .052), (.52, -.665, .064), (.41, -.705, .054), (.31, -.725, .008)],
             fore=[(.080, .62, .245), (.086, .425, .215), (.077, .165, .240), (.077, .034, .250)], fore_r=(.046, .036, .0255, .0250, .0290), fore_m=[((.075, .68, .19), (.086, .44, .215), .105, .050)],
             hind=[(.085, .675, -.345), (.100, .465, -.245), (.084, .262, -.425), (.084, .034, -.375)], hind_r=(.058, .042, .0265, .0250, .0290), hind_m=[((.08, .68, -.34), (.10, .48, -.25), .125, .064), ((.08, .62, -.41), (.096, .43, -.30), .080, .050)],
             face=[(0, (0, .885, .525), (0, .880, .585), .094, .080, (1.02, .92, 1)), (0, (0, .857, .615), (0, .808, .775), .050, .030, (.9, 1, 1)), (0, (0, .822, .60), (0, .782, .745), .038, .020, (.9, 1, 1)), (1, (.050, .840, .545), (.066, .815, .515), .050, .040), (1, (.036, .918, .605), (.046, .915, .58), .018, .017)],
             nose=(.8185, .800, .0185, (1.1, .85, .8)), eye=(.0465, .884, .6125, .0130), iris=(.55, .30, .05), look=.8,
             ear=[(.055, .940, .500), (.082, 1.062, .478), .046, (.32, -.05, .9)], earc=((.13, .10, .08), (.46, .40, .33)))
    b = quad(s)
    b.fringe([("Head", (.09, .87, .50), (.085, .76, .52), 7, (1, 0, .1), (.35, -.9, -.6)), ("Head", (-.09, .87, .50), (-.085, .76, .52), 7, (-1, 0, .1), (-.35, -.9, -.6)),
              ("Neck", (.07, .66, .40), (-.07, .66, .40), 8, (0, -.4, 1), (0, -1, -.2)), ("Neck", (.06, .58, .37), (-.06, .58, .37), 7, (0, -.5, 1), (0, -1, -.3)),
              ("Neck", (.10, .82, .36), (.11, .70, .30), 7, (1, .1, 0), (.1, -.8, -1)), ("Neck", (-.10, .82, .36), (-.11, .70, .30), 7, (-1, .1, 0), (-.1, -.8, -1)), ("Neck", (0, .90, .38), (0, .82, .10), 10, (0, 1, 0), (0, .1, -1))], .026, .085, .26, 5)
    b.fringe([("Tail1", (0, .60, -.68), (0, .36, -.76), 9, (0, .2, -1), (0, -1, -.3)), ("Tail2", (.05, .56, -.66), (.04, .35, -.71), 7, (1, 0, 0), (.2, -1, -.2)), ("Tail2", (-.05, .56, -.66), (-.04, .35, -.71), 7, (-1, 0, 0), (-.2, -1, -.2)),
              ("Root", (.05, .55, -.18), (.06, .51, .12), 8, (.4, -1, 0), (0, -.8, -1)), ("Root", (-.05, .55, -.18), (-.06, .51, .12), 8, (-.4, -1, 0), (0, -.8, -1)), ("HL_U", (.10, .62, -.46), (.10, .47, -.37), 5, (.4, 0, -1), (0, -1, -.6)), ("HR_U", (-.10, .62, -.46), (-.10, .47, -.37), 5, (-.4, 0, -1), (0, -1, -.6))], .022, .07, .22, 6)

    def paint(p, n, lg, st):
        back = smooth(-.05, .70, n[:, 1] + .22 * st)
        c = mix((.27, .215, .155), (.036, .032, .031), back * (1 - lg) * .92)
        c = mix(c, (.36, .31, .25), smooth(.55, 1.2, st) * .45 * (1 - lg))
        c = mix(c, (.55, .49, .40), smooth(-.25, -.8, n[:, 1]) * (1 - lg))
        c = mix(c, (.36, .265, .17), smooth(.60, .35, p[:, 1]) * lg * .85)
        c = mix(c, (.30, .19, .11), blob(both(p), (.03, .93, .50), (.05, .05, .05)) * .55)
        c = mix(c, (.70, .65, .56), smooth(.60, .64, p[:, 2]) * smooth(.836, .818, p[:, 1] + (p[:, 2] - .7) * .28))
        c = mix(c, (.68, .62, .53), np.clip(blob(both(p), (.075, .832, .575), (.035, .035, .05)) * 1.2, 0, 1) * .9 + blob(both(p), (.022, .925, .60), (.016, .014, .025)) * .7)
        c = mix(c, (.10, .085, .075), blob(p, (0, .868, .68), (.022, .035, .09)) * .7)
        c = mix(c, (.035, .03, .028), smooth(-.690, -.725, p[:, 2] - (p[:, 1] - .36) * .25) * (1 - lg))
        c = mouth(c, p, (.792, .785), (.808, .665), w=.0035)
        return rim(c, p, s, (.018, .014, .012), .95, 1.55)
    return b, .0112, 5000, .024, 1024, paint, (.0075, .030, .36)


def ursa():
    s = dict(hip=(.80, -.46), mid=(.79, -.02), neck=(.90, .50), head=(.965, .72), k=.10, kl=.04, toe=.075, wide_paw=True,
             trunk=[(.73, -.68, .20, "Root", .95), (.79, -.48, .300, "Root", .86), (.765, -.18, .325, "Root", .84), (.785, .12, .325, "Chest", .80), (.855, .36, .310, "Chest", .74), (.905, .54, .245, "Neck", .82), (.955, .70, .175, "Neck", .95)],
             tail=[(.78, -.86, .045), (.75, -.90, .045), (.71, -.92, .02)],
             fore=[(.17, .74, .34), (.185, .47, .29), (.170, .185, .315), (.170, .066, .325)], fore_r=(.110, .098, .078, .074, .074), fore_m=[((.15, .82, .28), (.185, .50, .29), .20, .120)],
             hind=[(.17, .74, -.43), (.195, .45, -.31), (.175, .195, -.475), (.175, .066, -.425)], hind_r=(.125, .098, .078, .074, .074), hind_m=[((.16, .74, -.41), (.195, .47, -.31), .24, .140), ((.16, .66, -.52), (.19, .40, -.38), .16, .11)],
             face=[(0, (0, .985, .735), (0, .985, .82), .172, .148, (1.02, .92, 1), .06), (0, (0, .935, .86), (0, .900, 1.030), .092, .066, (.95, .95, 1), .045), (0, (0, .885, .84), (0, .848, .985), .062, .036, (.95, 1, 1), .03), (1, (.09, .905, .765), (.10, .885, .735), .075, .065, (1, 1, 1), .05), (1, (.062, 1.045, .865), (.075, 1.045, .84), .033, .032, (1, 1, 1), .03)],
             nose=(.918, 1.083, .034, (1.15, .85, .7)), eye=(.0735, 1.000, .9005, .0165), iris=(.20, .09, .03), look=.9,
             ear=[(.112, 1.100, .725), (.158, 1.190, .705), .058, (.35, 0, .95)], earc=((.07, .038, .022), (.12, .07, .045)), eark=dict(round_=True))
    b = quad(s)
    for m in (1, -1):
        for key in ("fore", "hind"):
            q = V(*s[key][3]) * V(m, 1, 1)
            for i in range(5):
                x = q[0] + (i - 2) * .034
                b.tube(("F" if key == "fore" else "H") + ("L" if m > 0 else "R") + "_F", [V(x, .055, q[2] + .118 - abs(i - 2) * .008), V(x, .050, q[2] + .155 - abs(i - 2) * .01), V(x, .012, q[2] + .188 - abs(i - 2) * .012)], [.0125, .0105, .0015], (.05, .038, .03), 5, tip=(.34, .27, .19))
    b.fringe([("Head", (.16, .98, .74), (.15, .82, .76), 6, (1, 0, .1), (.3, -.9, -.6)), ("Head", (-.16, .98, .74), (-.15, .82, .76), 6, (-1, 0, .1), (-.3, -.9, -.6)),
              ("Neck", (.09, .70, .62), (-.09, .70, .62), 7, (0, -.5, 1), (0, -1, -.2)), ("Neck", (.10, .60, .52), (-.10, .60, .52), 7, (0, -.5, 1), (0, -1, -.2)), ("Neck", (0, 1.14, .56), (0, 1.12, .10), 11, (0, 1, 0), (0, .2, -1)),
              ("Chest", (.23, .95, .40), (.25, .62, .30), 8, (1, 0, 0), (.1, -1, -.6)), ("Chest", (-.23, .95, .40), (-.25, .62, .30), 8, (-1, 0, 0), (-.1, -1, -.6)),
              ("Root", (.10, .45, .18), (.12, .45, -.28), 10, (.4, -1, 0), (0, -1, -.6)), ("Root", (-.10, .45, .18), (-.12, .45, -.28), 10, (-.4, -1, 0), (0, -1, -.6)),
              ("Root", (.20, .85, -.62), (.24, .52, -.52), 7, (.7, 0, -1), (.1, -1, -.4)), ("Root", (-.20, .85, -.62), (-.24, .52, -.52), 7, (-.7, 0, -1), (-.1, -1, -.4)), ("Root", (.12, .70, -.86), (-.12, .70, -.86), 7, (0, 0, -1), (0, -1, -.3)),
              ("FL_L", (.27, .45, .28), (.24, .25, .28), 4, (1, 0, -.4), (0, -1, -.4)), ("FR_L", (-.27, .45, .28), (-.24, .25, .28), 4, (-1, 0, -.4), (0, -1, -.4))], .045, .115, .22, 8)

    def paint(p, n, lg, st):
        c = mix((.105, .055, .030), (.055, .029, .017), smooth(.5, -.6, n[:, 1]) * .5 + smooth(-.1, .9, -st) * .4)
        c = mix(c, (.24, .145, .08), smooth(.3, 1.1, st) * .5 * smooth(.45, .8, p[:, 1]))
        c = mix(c, (.026, .016, .012), smooth(.55, .22, p[:, 1]) * lg * .85)
        c = mix(c, (.20, .125, .07), blob(p, (0, 1.10, .36), (.28, .15, .24)) * .45)
        c = mix(c, (.27, .18, .11), np.clip(blob(p, (0, .90, 1.0), (.10, .085, .10)) * 1.4, 0, 1) * .85)
        c = mix(c, (.035, .025, .02), blob(p, (0, .915, 1.07), (.045, .035, .03)))
        c = mouth(c, p, (.866, 1.045), (.882, .90), w=.006)
        return rim(c, p, s, (.02, .013, .010), .95, 1.8)
    return b, .0175, 5200, .045, 1024, paint, (.0115, .050, .42)


def lince():
    s = dict(hip=(.575, -.27), mid=(.55, -.03), neck=(.605, .255), head=(.690, .375), k=.05, kl=.017, toe=.032,
             trunk=[(.565, -.355, .080, "Root", .9), (.575, -.27, .112, "Root", .84), (.55, -.10, .107, "Root", .80), (.535, .07, .117, "Chest", .78), (.545, .18, .116, "Chest", .76), (.605, .27, .096, "Neck", .85), (.675, .355, .078, "Neck", .95)],
             tail=[(.605, -.375, .030), (.555, -.425, .035), (.500, -.450, .036), (.455, -.458, .014)],
             fore=[(.068, .51, .18), (.073, .345, .155), (.066, .135, .180), (.066, .038, .188)], fore_r=(.040, .034, .027, .026, .034), fore_m=[((.065, .555, .14), (.073, .36, .155), .082, .044)],
             hind=[(.075, .555, -.26), (.090, .385, -.170), (.074, .220, -.330), (.074, .038, -.285)], hind_r=(.052, .038, .0265, .026, .034), hind_m=[((.07, .56, -.25), (.09, .40, -.175), .110, .058), ((.07, .51, -.31), (.086, .35, -.22), .070, .046)],
             face=[(0, (0, .700, .385), (0, .700, .430), .085, .074, (1.0, .94, 1)), (0, (0, .675, .455), (0, .664, .500), .046, .032, (1.1, .9, 1)), (1, (.018, .660, .495), (.016, .658, .512), .024, .019), (0, (0, .645, .45), (0, .640, .493), .032, .018), (1, (.052, .655, .395), (.062, .630, .370), .040, .032), (1, (.036, .738, .455), (.045, .737, .435), .015, .015)],
             nose=(.683, .524, .0105, (1.2, .8, .7), (.20, .085, .075)), eye=(.0400, .710, .4655, .0128), iris=(.50, .36, .08), look=1.0, slit=True,
             ear=[(.055, .752, .370), (.082, .855, .350), .043, (.32, -.05, .95)], earc=((.09, .07, .055), (.62, .54, .42)), eark=dict(dark_tip=.2, tuft=.06))
    b = quad(s)
    b.fringe([("Head", (.078, .69, .40), (.060, .60, .42), 8, (1, -.1, .2), (.5, -1, -.35)), ("Head", (-.078, .69, .40), (-.060, .60, .42), 8, (-1, -.1, .2), (-.5, -1, -.35)), ("Head", (.085, .66, .37), (.07, .59, .37), 6, (1, -.1, 0), (.5, -1, -.5)), ("Head", (-.085, .66, .37), (-.07, .59, .37), 6, (-1, -.1, 0), (-.5, -1, -.5))], .017, .052, .12, 9)
    b.fringe([("Neck", (.05, .53, .28), (-.05, .53, .28), 7, (0, -.5, 1), (0, -1, -.2)), ("Root", (.04, .45, -.12), (.05, .43, .10), 7, (.4, -1, 0), (0, -.8, -1)), ("Root", (-.04, .45, -.12), (-.05, .43, .10), 7, (-.4, -1, 0), (0, -.8, -1)), ("Root", (.07, .56, -.36), (.09, .42, -.29), 5, (.5, 0, -1), (0, -1, -.6)), ("Root", (-.07, .56, -.36), (-.09, .42, -.29), 5, (-.5, 0, -1), (0, -1, -.6))], .017, .05, .2, 10)
    r = np.random.RandomState(11); spots = []
    while len(spots) < 330:  # pintas espalhadas sem encostar umas nas outras
        q = r.uniform((0, .08, -.42), (.17, .70, .34))
        if abs(b.field(q[None])[0]) < .018 and all(np.linalg.norm(q - z) > .046 for z in spots[-400:]): spots.append(q)
        elif r.rand() < .0002: break
    spots = np.array(spots)

    def paint(p, n, lg, st):
        c = mix((.45, .285, .145), (.31, .185, .095), smooth(.3, 1, n[:, 1]) * .8 + smooth(.1, .9, st) * .25)
        c = mix(c, (.78, .72, .62), smooth(-.2, -.75, n[:, 1]) * (1 - lg))
        q = both(p); d = np.full(len(p), 9.0)
        for z in spots: d = np.minimum(d, np.linalg.norm((q - z) * V(1, 1.15, .72), axis=1))
        c = mix(c, (.060, .038, .026), smooth(.0145, .0095, d + st * .0035) * (n[:, 1] > -.5) * smooth(.36, .31, p[:, 2]) * .92)
        c = mix(c, (.84, .79, .70), np.clip(blob(p, (0, .650, .505), (.055, .026, .045)) * 1.4, 0, 1) + 0)
        ruff = smooth(.60, .64, q[:, 1]) * 0 + smooth(.69, .66, q[:, 1]) * smooth(.045, .065, q[:, 0]) * smooth(.30, .34, p[:, 2])
        c = mix(c, (.80, .75, .67), ruff)
        for a, e in (((.082, .672, .41), (.082, .600, .375)), ((.066, .640, .425), (.062, .585, .395))):  # riscos da juba
            a, e = V(*a), V(*e); t = np.clip(((q - a) @ (e - a)) / ((e - a) @ (e - a)), 0, 1)
            c = mix(c, (.035, .026, .022), smooth(.013, .006, np.linalg.norm(q - a - t[:, None] * (e - a), axis=1)))
        c = mix(c, (.82, .77, .68), blob(q, (.036, .690, .478), (.018, .010, .02)) * .9 + blob(q, (.030, .738, .465), (.014, .010, .02)) * .8)
        stripes = smooth(.72, .75, p[:, 1]) * smooth(.004, .0015, np.abs(q[:, 0] - .016 - (p[:, 1] - .73) * .25)) * smooth(.36, .40, p[:, 2])
        c = mix(c, (.05, .035, .025), stripes)
        c = mouth(c, p, (.6545, .528), (.655, .488), w=.002)
        c = mix(c, (.018, .014, .013), smooth(.515, .500, p[:, 1]) * smooth(-.405, -.415, p[:, 2]))
        return rim(c, p, s, (.018, .013, .011), .97, 1.45)
    return b, .0094, 5000, .020, 1024, paint, (.0058, .020, .30)


# ------------------------------------------------------------------ ave e serpente

def perdiz():
    b = Body()
    b.bone("Root", None, (0, .165, 0)); b.bone("Neck", "Root", (0, .205, .075)); b.bone("Head", "Neck", (0, .268, .108)); b.bone("Tail1", "Root", (0, .165, -.10))
    for s, n in ((1, "L"), (-1, "R")):
        b.bone("Wing" + n, "Root", (.052 * s, .205, .045)); b.bone("Tip" + n, "Wing" + n, (.165 * s, .208, .04))
        b.bone("H%s_U" % n, "Root", (.035 * s, .125, .0)); b.bone("H%s_L" % n, "H%s_U" % n, (.035 * s, .062, -.012))
    b.chain([((0, .155, -.215), .010, "Tail1", 2.6), ((0, .162, -.15), .026, "Tail1", 1.7), ((0, .166, -.09), .055, "Root", 1.05), ((0, .160, .0), .080, "Root", .95), ((0, .175, .055), .070, "Neck", .92), ((0, .225, .092), .041, "Neck", .95), ((0, .262, .108), .028, "Head", 1.0)], .02)
    b.add("Head", (0, .279, .112), (0, .277, .126), .0285, .0245, k=.012)
    rust, leg = (.40, .12, .05), (.50, .13, .06)
    for s, n in ((1, "L"), (-1, "R")):
        b.add("H%s_U" % n, (.038 * s, .135, .0), (.036 * s, .072, -.01), .030, .012, k=.018)
        b.tube("H%s_L" % n, [(.036 * s, .080, -.010), (.036 * s, .045, -.010), (.036 * s, .010, -.004)], [.0075, .0055, .006], leg, 6)
        for a in (-.55, 0, .55, np.pi):
            L = .04 if a < 3 else .018
            b.tube("H%s_L" % n, [(.036 * s, .010, -.004), (.036 * s + np.sin(a) * L * .55, .010, -.004 + L * .55 * np.cos(a)), (.036 * s + np.sin(a) * L, .002, L * np.cos(a) - .004)], [.0055, .0042, .0015], leg, 5)
        for part, bone, ox, i0, i1 in ((0, "Wing" + n, 0, 0, 8), (1, "Tip" + n, 0, 7, 17)):  # penas uma a uma, em leque
            for layer in (0, 1):
                for i in range(i0, i1):
                    t = i / 16; a = lerp(-.20, 1.32, t ** 1.4); L = (lerp(.125, .175, np.sin(np.pi * min(t * .9 + .1, 1))) if t > .4 else lerp(.10, .135, t / .4)) * (1 - layer * .48)
                    root = V(.052 + lerp(.0, .125, min(t * 1.55, 1)), .2065 + layer * .0035 + i * .0004, .045 - .004 * np.sin(t * 6))
                    d = V(np.sin(a), 0, -np.cos(a)); side = V(np.cos(a), 0, np.sin(a)) * (.0135 if layer == 0 else .0125)
                    q = [root - side * .5, root + side * .5, root + d * L * .8 + side, root + d * L * .8 - side, root + d * L]
                    pts = np.array([z * V(s, 1, 1) for z in q]); tri = np.array([(0, 1, 2), (0, 2, 3), (3, 2, 4)])
                    if s < 0: tri = tri[:, ::-1]
                    o = root * V(s, 1, 1); dd = d * V(s, 1, 1)

                    def feather(p, o=o, dd=dd, L=L, layer=layer, i=i):
                        u = ((p - o) @ dd) / L; w = np.linalg.norm((p - o) - dd * ((p - o) @ dd)[:, None], axis=1)
                        c = mix((.24, .165, .10) if layer else (.135, .092, .06), (.42, .31, .20), smooth(.25, .75, .5 + .5 * np.sin(u * 26 + i)) * (.7 if layer else .45))
                        c = mix(c, (.30, .22, .145), smooth(.0016, .0006, w) * .6); c = mix(c, (.40, .30, .20), smooth(.86, .97, u) * .7)
                        return c * (.8 + .4 * noise(p, 400))[:, None]
                    b.extra.append((np.concatenate([pts, pts - V(0, .0016, 0)]), np.concatenate([tri, tri[:, ::-1] + 5]), bone, feather, 1.0))
    b.tube("Head", [(0, .274, .143), (0, .272, .158), (0, .264, .171)], [.0105, .008, .001], (.45, .08, .04), 7)
    for m in (1, -1):
        b.eye(V(.0215 * m, .284, .1285), .0066, (.32, .10, .04), V(m, .1, .35))
    ring = lambda p: np.exp(-((p[:, 1] - .226 + (p[:, 2] - .10) * .55) / .0075) ** 2) * smooth(.06, .085, p[:, 2])

    def paint(p, n, lg, st):
        z, y = p[:, 2], p[:, 1]
        c = mix((.33, .245, .165), (.20, .135, .085), smooth(0, .8, n[:, 1]) * .7 + .3 * smooth(-.2, .6, st))
        c = mix(c, (.33, .35, .38), smooth(.03, .08, z) * smooth(.235, .215, y))
        flank = smooth(.030, .050, np.abs(p[:, 0])) * smooth(.20, .185, y) * smooth(.055, .03, z) * smooth(-.105, -.08, z)
        w = np.sin(z * 235 + (y - .15) * 60)
        c = mix(c, mix((.36, .37, .39), (.78, .70, .57), smooth(-.2, .1, w)), flank); c = mix(c, (.045, .02, .014), flank * smooth(.55, .75, w)); c = mix(c, (.30, .10, .04), flank * smooth(-.6, -.85, w))
        c = mix(c, (.50, .28, .14), smooth(-.4, -.85, n[:, 1]) * smooth(.05, -.03, z))
        c = mix(c, (.90, .86, .77), smooth(.098, .112, z) * smooth(.285, .274, y) * smooth(.226, .234, y))
        c = mix(c, (.016, .013, .012), np.clip(ring(p) * 1.5, 0, 1))
        c = mix(c, (.016, .013, .012), smooth(.0045, .002, np.abs(y - .284 - (.13 - z) * .4)) * smooth(.095, .105, z))
        speck = smooth(.66, .72, noise(p, 210)) * smooth(.20, .215, y) * smooth(.255, .235, y) * smooth(.04, .07, z)
        c = mix(c, (.03, .024, .02), speck * .8)
        c = mix(c, rust, smooth(-.135, -.155, z) * .9)
        return rim(c, p, dict(eye=(.0205, .284, .1285, .0050)), (.42, .06, .03), .9, 1.6)
    return b, .0052, 2300, .010, 512, paint, (.005, .008, .20)


def vibora():
    b = Body(); n = 16; L = .92
    zs = [.10 - i * L / n for i in range(n + 1)]
    r = lambda t: .0270 * min(1, .55 + t * 2.6) * (1 if t < .6 else max(1 - ((t - .6) / .4) ** 1.7, .12))
    b.bone("Root", None, (0, .03, zs[0]))
    for i in range(1, n):
        b.bone("S%d" % i, "Root" if i == 1 else "S%d" % (i - 1), (0, .03, zs[i]))
    b.bone("Head", "Root", (0, .032, zs[0]))
    b.chain([((0, .030, .115), .0150, "Root", 1.05)] + [((0, .030 - .012 * max(0, i / n - .6), zs[i]), r(i / n), "Root" if i == 0 else "S%d" % i, 1.12) for i in range(n)] + [((0, .018, zs[n]), .003, "S%d" % (n - 1), 1)], .012, 3)
    b.add("Head", (0, .032, .112), (0, .033, .130), .021, .0275, (1.18, .66, 1), .012)
    b.pair("Head", V(.017, .031, .118), V(.013, .032, .135), .0145, .0135, (1, .8, 1), .010)
    b.add("Head", (0, .033, .135), (0, .032, .176), .0235, .0155, (1.05, .70, 1), .012)
    b.pair("Head", V(.0165, .0445, .150), V(.0125, .0425, .166), .0052, .0045, k=.006)
    for m in (1, -1):
        b.eye(V(.0195 * m, .0390, .1575), .0056, (.62, .20, .03), V(m, .05, .45), True)
    b.tube("Head", [(0, .024, .186), (0, .023, .205), (0, .024, .214)], [.0016, .0013, .0004], (.10, .012, .012), 4)

    def paint(p, n_, lg, st):
        z = p[:, 2]
        cell = np.abs(np.sin(z * 520)) * np.abs(np.sin(np.arctan2(p[:, 0], p[:, 1] - .025) * 11 + np.floor(z * 520 / np.pi) * np.pi / 2))
        c = mix((.33, .285, .215), (.235, .195, .145), noise(p, 60))
        c = c * (.72 + .42 * smooth(.05, .45, cell))[:, None]
        tri = np.abs(((z * 13) % 2) - 1) * 2 - 1
        zig = np.abs(p[:, 0] - .0095 * tri) - .0075 * smooth(-.78, -.6, z)
        c = mix(c, (.022, .015, .012), smooth(.0022, 0, zig) * smooth(.15, .45, n_[:, 1]) * smooth(.105, .095, z))
        tri2 = np.abs(((z * 13 + 1) % 2) - 1)
        c = mix(c, (.045, .032, .024), smooth(.5, .7, tri2) * np.exp(-((n_[:, 1] - .05) / .22) ** 2) * .85 * smooth(.09, .07, z))
        c = mix(c, (.50, .43, .33), smooth(-.45, -.8, n_[:, 1]))
        v = np.abs(np.abs(p[:, 0]) - (.166 - z) * .30) - .0022
        c = mix(c, (.03, .02, .015), smooth(.002, 0, v) * smooth(.095, .105, z) * smooth(.165, .16, z) * (n_[:, 1] > .35))
        c = mix(c, (.03, .02, .016), smooth(.0045, .002, np.abs(p[:, 1] - .037 - (z - .157) * .22)) * smooth(.155, .148, z) * smooth(.085, .10, z) * (np.abs(n_[:, 1]) < .7))
        return mouth(c, p, (.0285, .188), (.0270, .128), w=.0011)
    return b, .0042, 3200, .007, 512, paint, (.004, .001, .10)


ALL = dict(lebre=lebre, perdiz=perdiz, corco=corco, raposa=raposa, javali=javali, lobo=lobo, ursa=ursa, lince=lince, vibora=vibora)

if __name__ == "__main__":
    for name in sys.argv[2:] or ALL:
        b, vox, faces, soft, size, paint, fur = ALL[name]()
        b.build(vox, faces, soft, size, paint, fur, "%s/%s" % (sys.argv[1], name))
