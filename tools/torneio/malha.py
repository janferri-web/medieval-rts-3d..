"""Ferramentas de malha para montar gente nova com os corpos que o jogo ja tem:
ler e gravar glb com pele, cortar, juntar cabeca e corpo, criar roupa por cima do
corpo e pintar a textura final. Tudo em T, metros, olhando para +Z."""
import io
import json
import struct

import numpy as np
from PIL import Image

BASE = "assets/characters/enemies/torneio_%s/torneio_%s.glb"
KIND = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Glb:
    def __init__(self, who):
        d = open(BASE % (who, who), "rb").read()
        n = struct.unpack("<I", d[12:16])[0]
        self.j = json.loads(d[20:20 + n])
        self.blob = d[28 + n:]
        j = self.j
        self.bones = [j["nodes"][i]["name"].split(":")[-1] for i in j["skins"][0]["joints"]]
        inv = self.read(j["skins"][0]["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        self.rest = {b: np.linalg.inv(inv[i])[:3, 3] for i, b in enumerate(self.bones)}
        m = j["materials"][0]
        pbr = m["pbrMetallicRoughness"]
        self.pics = [self.image(t["index"]) for t in (pbr["baseColorTexture"], m["normalTexture"], pbr["metallicRoughnessTexture"])]

    def read(self, i):
        a = self.j["accessors"][i]
        v = self.j["bufferViews"][a["bufferView"]]
        o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        w = WIDE[a["type"]]
        return np.frombuffer(self.blob, KIND[a["componentType"]], a["count"] * w, o).reshape(-1, w).copy()

    def image(self, t):
        v = self.j["bufferViews"][self.j["images"][self.j["textures"][t]["source"]]["bufferView"]]
        o = v.get("byteOffset", 0)
        return np.asarray(Image.open(io.BytesIO(self.blob[o:o + v["byteLength"]])).convert("RGB"), np.float32) / 255


class Mesh:
    """p posicao, n normal, uv, w pesos (vertices x ossos), t faces, part = nome da
    peca de cada face, src = corpo de onde vem a textura (ou None: so a pintura)."""

    def __init__(self, p, n, uv, w, t, part, src):
        self.p, self.n, self.uv, self.w, self.t = p, n, uv, w, t
        self.part, self.src = part, src

    def copy(self, part=None):
        return Mesh(self.p.copy(), self.n.copy(), self.uv.copy(), self.w.copy(), self.t.copy(), part or self.part, self.src)

    def trim(self):
        used, back = np.unique(self.t, return_inverse=True)
        self.p, self.n, self.uv, self.w = self.p[used], self.n[used], self.uv[used], self.w[used]
        self.t = back.reshape(-1, 3)
        return self

    def clip(self, f):
        """Guarda o lado f > 0, partindo as faces na linha exata."""
        f = np.where(np.abs(f) < 1e-6, 1e-6, f)
        pos = f[self.t] > 0
        k = pos.sum(1)
        out = [self.t[k == 3]]
        cuts = {}
        new = []
        base = len(self.p)

        def mid(a, b):
            key = (min(a, b), max(a, b))
            if key not in cuts:
                a, b = key
                cuts[key] = base + len(new)
                new.append((a, b, f[a] / (f[a] - f[b])))
            return cuts[key]
        extra = []
        for i in np.nonzero((k == 1) | (k == 2))[0]:
            t = self.t[i]
            q = pos[i]
            r = int(np.nonzero(q)[0][0]) if k[i] == 1 else int(np.nonzero(~q)[0][0])
            a, b, c = t[r], t[(r + 1) % 3], t[(r + 2) % 3]
            x, y = mid(a, b), mid(a, c)
            extra += [(a, x, y)] if k[i] == 1 else [(x, b, c), (x, c, y)]
        if new:
            a = np.array([e[0] for e in new])
            b = np.array([e[1] for e in new])
            h = np.array([e[2] for e in new])[:, None]
            for g in ("p", "n", "uv", "w"):
                v = getattr(self, g)
                setattr(self, g, np.vstack([v, v[a] * (1 - h) + v[b] * h]).astype(np.float64))
            out.append(np.array(extra, int))
        self.t = np.vstack(out)
        return self.trim()

    def weld(self):
        """Indice comum dos vertices repetidos nas emendas da textura."""
        return np.unique(np.round(self.p, 5), axis=0, return_inverse=True)[1].reshape(-1)

    def shell(self, part, f, out, src=True):
        """Pano por cima da pele: recorta onde f > 0, afasta `out` metros (numero
        ou funcao dos pontos) e fecha a borda ate a superficie de baixo."""
        m = self.copy(part)
        m.clip(f(m.p) if callable(f) else f)
        g = m.weld()
        nn = np.zeros((g.max() + 1, 3))
        np.add.at(nn, g, m.n)
        nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]
        n = nn[g]
        low = m.p - n * 0.004
        d = out(m.p) if callable(out) else out
        m.p = m.p + (n * np.reshape(d, (-1, 1)) if np.ndim(d) < 2 else d)
        e = np.concatenate([m.t[:, [0, 1]], m.t[:, [1, 2]], m.t[:, [2, 0]]])
        ge = np.sort(g[e], axis=1)
        key = ge[:, 0].astype(np.int64) * (g.max() + 1) + ge[:, 1]
        _, first, cnt = np.unique(key, return_index=True, return_counts=True)
        rim = e[first[cnt == 1]]
        if len(rim):
            k = len(m.p)
            a, b = rim[:, 0], rim[:, 1]
            r = np.arange(len(rim))
            m.p = np.vstack([m.p, m.p[a], m.p[b], low[a], low[b]])
            side = np.cross(m.p[b] - m.p[a], low[a] - m.p[a])
            side /= np.maximum(np.linalg.norm(side, axis=1), 1e-9)[:, None]
            m.n = np.vstack([m.n, side, side, side, side])
            z = len(rim)
            m.w = np.vstack([m.w, m.w[a], m.w[b], m.w[a], m.w[b]])
            m.uv = np.vstack([m.uv, m.uv[a], m.uv[b], m.uv[a] + 0.004, m.uv[b] + 0.004])
            m.t = np.vstack([m.t, np.stack([k + r, k + 2 * z + r, k + z + r], 1), np.stack([k + z + r, k + 2 * z + r, k + 3 * z + r], 1)])
        if not src:
            m.src = None
        return m

    def normals(self):
        g = self.weld()
        fn = np.cross(self.p[self.t[:, 1]] - self.p[self.t[:, 0]], self.p[self.t[:, 2]] - self.p[self.t[:, 0]])
        nn = np.zeros((g.max() + 1, 3))
        for i in range(3):
            np.add.at(nn, g[self.t[:, i]], fn)
        nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-12)[:, None]
        self.n = nn[g]
        return self


def body(who):
    g = Glb(who)
    at = g.j["meshes"][0]["primitives"][0]
    a = at["attributes"]
    p = g.read(a["POSITION"]).astype(np.float64)
    j, w = g.read(a["JOINTS_0"]).astype(int), g.read(a["WEIGHTS_0"]).astype(np.float64)
    full = np.zeros((len(p), len(g.bones)))
    np.add.at(full, (np.arange(len(p))[:, None], j), w)
    m = Mesh(p, g.read(a["NORMAL"]).astype(np.float64), g.read(a["TEXCOORD_0"]).astype(np.float64), full,
             g.read(at["indices"]).reshape(-1, 3).astype(int), "corpo", who)
    return g, m


def bend(m, g, to):
    """Passa os pesos para a ordem de ossos do corpo `to`."""
    w = np.zeros((len(m.p), len(to.bones)))
    for i, b in enumerate(g.bones):
        w[:, to.bones.index(b) if b in to.bones else to.bones.index("Head")] += m.w[:, i]
    m.w = w
    return m


def solid(g, bone, part, p, t):
    p = np.asarray(p, float)
    w = np.zeros((len(p), len(g.bones)))
    w[:, g.bones.index(bone)] = 1
    m = Mesh(p, np.zeros_like(p), np.zeros((len(p), 2)), w, np.asarray(t, int), part, None)
    return m.normals()


def tube(g, bone, part, a, b, ra, rb=None, sides=8, cap=True):
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    u = np.cross(d, [0, 0, 1] if abs(d[2]) < 0.9 else [1, 0, 0])
    u /= np.linalg.norm(u)
    v = np.cross(d, u)
    k = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = np.cos(k)[:, None] * u + np.sin(k)[:, None] * v
    p = np.vstack([a + ring * ra, b + ring * (ra if rb is None else rb), a[None], b[None]])
    t = []
    for i in range(sides):
        o = (i + 1) % sides
        t += [(i, o, sides + i), (o, sides + o, sides + i)]
        if cap:
            t += [(2 * sides, o, i), (2 * sides + 1, sides + i, sides + o)]
    return solid(g, bone, part, p, t)


def box(g, bone, part, mid, size, round_=0.25, yaw=0.0):
    """Caixa de cantos gastos (cada face com os cantos puxados para dentro)."""
    s = np.array(size) / 2
    k = min(s) * round_
    p, t = [], []
    for ax in range(3):
        for sg in (-1, 1):
            o = [i for i in range(3) if i != ax]
            b = len(p)
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                v = np.zeros(3)
                v[ax] = sg * s[ax]
                v[o[0]], v[o[1]] = x * (s[o[0]] - k), y * (s[o[1]] - k)
                p.append(v)
            t += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    p = np.array(p)
    from scipy.spatial import ConvexHull
    h = ConvexHull(p)
    t = h.simplices.copy()
    out = np.einsum("ij,ij->i", np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), p[t].mean(1)) < 0
    t[out] = t[out][:, ::-1]
    c, z = np.cos(yaw), np.sin(yaw)
    p = p @ np.array([[c, 0, -z], [0, 1, 0], [z, 0, c]]) + mid
    return solid(g, bone, part, p, t)


def join(parts):
    k = 0
    p, n, uv, w, t, tag = [], [], [], [], [], []
    for i, m in enumerate(parts):
        p.append(m.p), n.append(m.n), uv.append(m.uv), w.append(m.w), t.append(m.t + k)
        tag.append(np.full(len(m.t), i))
        k += len(m.p)
    return np.vstack(p), np.vstack(n), np.vstack(uv), np.vstack(w), np.vstack(t), np.concatenate(tag)


def pull(img, uv):
    """Amostra bilinear com repeticao."""
    h, w = img.shape[:2]
    x, y = uv[:, 0] * w - 0.5, uv[:, 1] * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    a = lambda i, j: img[(y0 + j) % h, (x0 + i) % w]
    return (a(0, 0) * (1 - fx) + a(1, 0) * fx) * (1 - fy) + (a(0, 1) * (1 - fx) + a(1, 1) * fx) * fy


def raster(uv, t, side):
    """Para cada ponto da textura: face dona e coordenadas dentro dela."""
    own = np.full((side, side), -1, np.int32)
    bar = np.zeros((side, side, 3), np.float32)
    q = uv[t] * side - 0.5
    for i, (a, b, c) in enumerate(q):
        x0, y0 = np.maximum(np.ceil(np.minimum(np.minimum(a, b), c)), 0).astype(int)
        x1, y1 = np.minimum(np.floor(np.maximum(np.maximum(a, b), c)), side - 1).astype(int)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if x1 < x0 or y1 < y0 or abs(d) < 1e-9:
            continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d
        v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
        ok = (u >= -1e-4) & (v >= -1e-4) & (u + v <= 1.0001)
        own[y[ok], x[ok]] = i
        bar[y[ok], x[ok]] = np.stack([1 - u[ok] - v[ok], u[ok], v[ok]], 1)
    return own, bar


def bleed(img, full):
    """Estende a cor para fora das ilhas (sem risco na emenda ao longe)."""
    from scipy.ndimage import distance_transform_edt
    i = distance_transform_edt(~full, return_distances=False, return_indices=True)
    return img[i[0], i[1]]


def save(base, path, p, n, uv, w, t, pics=None, names=("cor", "relevo", "aspereza")):
    """Grava com o esqueleto do corpo de base, sem mexer nele."""
    j = {k: json.loads(json.dumps(v)) for k, v in base.j.items() if k in ("asset", "scene", "scenes", "nodes", "skins")}
    blob = bytearray()
    views, acc = [], []

    def put(a, kind, comp, box_=False):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": a.nbytes})
        acc.append({"bufferView": len(views) - 1, "componentType": comp, "count": len(a) if kind != "SCALAR" else a.size, "type": kind})
        if box_:
            acc[-1]["min"], acc[-1]["max"] = a.min(0).tolist(), a.max(0).tolist()
        blob.extend(a.tobytes())
        return len(acc) - 1
    top = np.argsort(-w, axis=1)[:, :4]
    ww = np.take_along_axis(w, top, 1)
    ww = ww / np.maximum(ww.sum(1), 1e-9)[:, None]
    top = np.where(ww > 0, top, 0)
    at = {"POSITION": put(p.astype("<f4"), "VEC3", 5126, True), "NORMAL": put(n.astype("<f4"), "VEC3", 5126),
          "TEXCOORD_0": put(uv.astype("<f4"), "VEC2", 5126), "JOINTS_0": put(top.astype("<u2"), "VEC4", 5123),
          "WEIGHTS_0": put(ww.astype("<f4"), "VEC4", 5126)}
    ix = put(t.astype("<u4").reshape(-1), "SCALAR", 5125)
    inv = base.read(base.j["skins"][0]["inverseBindMatrices"])
    j["skins"][0]["inverseBindMatrices"] = put(inv.astype("<f4"), "MAT4", 5126)
    who = path.rsplit("/", 1)[-1][:-4]
    for node in j["nodes"]:
        if "mesh" in node:
            node["name"] = who
    mat = {"name": who, "doubleSided": True, "pbrMetallicRoughness": {"metallicFactor": 0.0, "roughnessFactor": 0.9}}
    if pics is not None:
        j["images"], j["textures"] = [], []
        for name, im in zip(names, pics):
            b = io.BytesIO()
            im = Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8))
            im.save(b, "PNG", optimize=True) if name == "relevo" else im.save(b, "JPEG", quality=92, subsampling=0)
            while len(blob) % 4:
                blob.append(0)
            views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(b.getvalue())})
            blob.extend(b.getvalue())
            j["images"].append({"name": name, "bufferView": len(views) - 1, "mimeType": "image/png" if name == "relevo" else "image/jpeg"})
            j["textures"].append({"source": len(j["images"]) - 1})
        mat["normalTexture"] = {"index": 1}
        mat["pbrMetallicRoughness"] = {"baseColorTexture": {"index": 0}, "metallicRoughnessTexture": {"index": 2}}
    j["materials"] = [mat]
    j["meshes"] = [{"name": who, "primitives": [{"attributes": at, "indices": ix, "material": 0}]}]
    j["accessors"], j["bufferViews"] = acc, views
    while len(blob) % 4:
        blob.append(0)
    j["buffers"] = [{"byteLength": len(blob)}]
    head = json.dumps(j, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(blob)) + struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))
