"""Cabeca e pele do protagonista na medida dos trajes.

Os trajes e as pecas usam o esqueleto do samurai antigo; o protagonista tem os
mesmos ossos com outros comprimentos. Aqui ele e trazido para essas medidas.

Uso: python3 tools/trajes/cabeca.py viajante sombra general
Troca a cabeca dos trajes prontos pela do protagonista e acerta o tom da pele.
Traje novo (vestir.py) ja sai com a cabeca certa.
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree

from glb import BASE, REPO, Glb

HERO = os.path.join(REPO, "assets/characters/protagonista/protagonista.glb")
DIR = os.path.join(REPO, "assets/characters/trajes")
SKIN = {"viajante": "tudo", "sombra": "maos"}  # onde o traje mostra pele
SKIN_UV_Y = 1.43  # altura do colo, de onde sai a cor da pele


def spots(g):
    s = g.j["skins"][0]
    inv = g.acc(s["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
    return {g.j["nodes"][i]["name"].split(":")[-1]: np.linalg.inv(m)[:3, 3] for i, m in zip(s["joints"], inv)}


class Hero:
    def __init__(self):
        g = Glb(HERO)
        a, b = spots(Glb(BASE)), spots(g)
        self.names = list(b)
        gap = np.array([a[k] - b[k] for k in self.names])
        self.part = []
        for p in g.j["meshes"][0]["primitives"]:
            v = {k: g.acc(i) for k, i in p["attributes"].items()}
            P, W, J = v["POSITION"].astype(float), v["WEIGHTS_0"].astype(float), v["JOINTS_0"].astype(int)
            P = P + (gap[J] * W[..., None]).sum(1)
            self.part.append((P, v["NORMAL"], v["TEXCOORD_0"], J, W, g.acc(p["indices"]).reshape(-1, 3).astype(int)))
        self.image = np.asarray(g.image(0).convert("RGB")).astype(float)
        P, _, U = self.part[0][:3]
        chest = np.linalg.norm(P - [0.09, SKIN_UV_Y - .1, .09], axis=1)
        near = np.argsort(chest)[:60]
        self.tone = np.median(self.pick(U[near]), 0)
        self.uv = {"pele": U[near[np.argmin(np.abs(self.pick(U[near]) - self.tone).sum(1))]]}
        legs = np.flatnonzero((P[:, 1] > .55) & (P[:, 1] < .7))
        self.uv["pano"] = U[legs[np.argmin(np.abs(self.pick(U[legs]) - [30, 31, 32]).sum(1))]]

    def pick(self, uv):
        h, w = self.image.shape[:2]
        return self.image[(uv[..., 1] % 1 * (h - 1)).astype(int), (uv[..., 0] % 1 * (w - 1)).astype(int)]

    def head(self, gola):
        """A cabeca cortada num plano acima do colar, mais o pescoco que entra na gola."""
        P, N, U, J, W, I = self.part[1]
        full = np.zeros((len(P), len(self.names)))
        for i in range(4):
            full[np.arange(len(P)), J[:, i]] += W[:, i]
        high = P[:, 1] - (1.53 - .18 * (P[:, 2] + .03))
        V = [np.concatenate([p, n, u, w]) for p, n, u, w in zip(P, N, U, full)]
        made, tris, rim = {}, [], []

        def cross(a, b):
            k = (min(a, b), max(a, b))
            if k not in made:
                f = high[k[0]] / (high[k[0]] - high[k[1]])
                V.append(V[k[0]] * (1 - f) + V[k[1]] * f)
                made[k] = len(V) - 1
            return made[k]
        for t in I:
            up = high[t] > 0
            if up.all():
                tris.append(t)
            elif up.any():
                poly = []
                for a, b in zip(t, np.roll(t, -1)):
                    if high[a] > 0:
                        poly.append(a)
                    if (high[a] > 0) != (high[b] > 0):
                        poly.append(cross(a, b))
                        rim.append(poly[-1])
                tris += [[poly[0], poly[i], poly[i + 1]] for i in range(1, len(poly) - 1)]
        V, tris = np.array(V), np.array(tris)
        # so o pescoco: o cabelo da nuca que desce ate aqui nao conta
        r = V[np.unique(rim)]
        n = 28
        a = np.arange(n + 1) * 2 * np.pi / n
        ang, far = np.arctan2(r[:, 0], r[:, 2] + .03), np.hypot(r[:, 0], r[:, 2] + .03)
        edge = np.array([np.median(far[np.abs((ang - x + np.pi) % (2 * np.pi) - np.pi) < .2]) for x in a])
        edge = nd.gaussian_filter1d(edge[:-1], .6, mode="wrap")
        edge = np.append(edge, edge[0]) - .0012  # um fio por dentro, sem brigar com a pele
        top = np.stack([np.sin(a) * edge, 1.53 - .18 * np.cos(a) * edge + .006, np.cos(a) * edge - .03], 1)
        rows = [top]
        for y, rx, rz, k in [(1.512, .060, .064, .85), (1.495, .061, .065, .6), (1.47, .067, .068, .3), (1.445, .085, .076, .1), (1.415, .118, .092, 0), (1.375, .135, .105, 0)]:
            q = np.stack([np.sin(a) * rx, np.full(n + 1, y), np.cos(a) * rz - .014], 1)
            rows.append(q + (np.stack([top[:, 0], q[:, 1] + (top[:, 1] - 1.53) * .6, top[:, 2]], 1) - q) * k)
        T = np.concatenate(rows)
        TI = np.array([x for r in range(len(rows) - 1) for i in range(n) for b in [r * (n + 1) + i] for x in ([b, b + n + 2, b + 1], [b, b + n + 1, b + n + 2])])
        TN = np.zeros_like(T)
        f = np.cross(T[TI[:, 1]] - T[TI[:, 0]], T[TI[:, 2]] - T[TI[:, 0]])
        for c in range(3):
            np.add.at(TN, TI[:, c], f)
        TN[::n + 1] = TN[n::n + 1] = TN[::n + 1] + TN[n::n + 1]
        TN /= np.linalg.norm(TN, axis=1, keepdims=True)
        spot = self.uv[gola]
        if gola == "pele":  # a cor do pescoco dele, para nao aparecer a emenda
            c = self.pick(r[:, 6:8])
            spot = r[np.argmin(np.abs(c - np.median(c, 0)).sum(1)), 6:8]
        k = np.clip((T[:, 1] - 1.42) / .09, 0, 1)
        k = k * k * (3 - 2 * k)
        TW = np.zeros((len(T), len(self.names)))
        TW[:, self.names.index("Spine2")], TW[:, self.names.index("Neck")] = 1 - k, k
        edge_w = np.array([r[np.argmin(np.linalg.norm(r[:, :3] - p, axis=1)), 8:] for p in top])
        TW[:n + 1] = edge_w
        V = np.concatenate([V, np.concatenate([T, TN, np.tile(spot, (len(T), 1)), TW], 1)])
        tris = np.concatenate([tris, TI + len(V) - len(T)])
        used, tris = np.unique(tris, return_inverse=True)
        V, tris = V[used], tris.reshape(-1, 3)
        J = np.argsort(-V[:, 8:], 1)[:, :4]
        W = np.take_along_axis(V[:, 8:], J, 1)
        return V[:, :3], V[:, 3:6], V[:, 6:8], J, W / W.sum(1, keepdims=True), tris

    def cloud(self, keep):
        """Pontos densos da pele e a cor de cada um; keep escolhe os triangulos pelo centro."""
        P, _, U, _, _, I = self.part[0]
        I = I[keep(P[I].mean(1))]
        k = 7
        w = np.array([[i, j, k - i - j] for i in range(k + 1) for j in range(k + 1 - i)]) / k
        at = np.einsum("wc,tcx->twx", w, P[I]).reshape(-1, 3)
        return cKDTree(at), self.pick(np.einsum("wc,tcx->twx", w, U[I]).reshape(-1, 2))


def tan(a, mask, tone):
    """Leva a pele de uma textura para o tom do protagonista, guardando o relevo."""
    was = np.median(a[mask > .5], 0)
    k = (a / was).mean(-1, keepdims=True) ** .8
    return a + (np.clip(tone * k, 0, 255) - a) * mask[..., None]


def flesh(a):
    """Onde a textura tem a cor da pele antiga (rosada); corda, couro e pano ficam de fora."""
    a = nd.gaussian_filter(a, (2, 2, 0)) + 1
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    ok = (r > 70) & (r / g > 1.13) & (r / g < 1.4) & (g / b > .98) & (g / b < 1.22)
    ok = nd.binary_closing(nd.binary_opening(ok, iterations=3), iterations=4)
    lab, n = nd.label(ok)
    size = np.bincount(lab.ravel())
    ok &= size[lab] > ok.size * .0004  # manchinhas de terra na barra da calca
    return nd.gaussian_filter(ok.astype(float), 1.5)


def hands(P, U, I, shape):
    """Mascara das maos na textura."""
    C = P[I].mean(1)
    h, w = shape[:2]
    m = Image.new("L", (w, h))
    d = ImageDraw.Draw(m)
    for t in I[(np.abs(C[:, 0]) > .465) & (C[:, 1] < 1.0)]:
        d.polygon([(float(u % 1 * w), float(v % 1 * h)) for u, v in U[t]], fill=255, outline=255)
    return nd.gaussian_filter(nd.binary_dilation(np.asarray(m) > 0, iterations=2).astype(float), 1.0)


def swap(name, hero):
    path = os.path.join(DIR, name + ".glb")
    g = Glb(path)
    order = [g.j["nodes"][i]["name"].split(":")[-1] for i in g.j["skins"][0]["joints"]]
    body, old = g.j["meshes"][0]["primitives"][:2]
    o = {k: g.acc(i) for k, i in old["attributes"].items()}
    done = g.j["asset"].get("extras", {}).get("gola")
    if not done:  # a cor do pescoco antigo diz se a gola e aberta
        im = np.asarray(Glb(BASE).image(0).convert("RGB")).astype(float)
        u = o["TEXCOORD_0"][-1] % 1
        g.j["asset"]["extras"] = {"gola": "pele" if im[int(u[1] * (im.shape[0] - 1)), int(u[0] * (im.shape[1] - 1))].sum() > 180 else "pano"}
    gola = g.j["asset"]["extras"]["gola"]
    P, N, U, J, W, I = hero.head(gola)
    new = {"POSITION": P, "NORMAL": N, "TEXCOORD_0": U, "JOINTS_0": np.array([order.index(k) for k in hero.names])[J], "WEIGHTS_0": W}
    data = {}  # vista -> bytes novos
    j = g.j

    def put(i, arr):
        a = j["accessors"][i]
        arr = np.ascontiguousarray(arr.astype({5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[a["componentType"]]))
        j["bufferViews"].append({"buffer": 0})
        a.update(bufferView=len(j["bufferViews"]) - 1, count=len(arr))
        a.pop("byteOffset", None)
        if "min" in a:
            a.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
        data[a["bufferView"]] = arr.tobytes()
    for k, arr in new.items():
        put(old["attributes"][k], arr)
    put(old["indices"], I.reshape(-1, 1))
    # tom da pele do corpo (so na primeira vez)
    if not done and name in SKIN:
        t = j["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"]["index"]
        im = np.asarray(g.image(t).convert("RGB")).astype(float)
        v = {k: g.acc(body["attributes"][k]) for k in ("POSITION", "TEXCOORD_0")}
        m = flesh(im) if SKIN[name] == "tudo" else hands(v["POSITION"], v["TEXCOORD_0"], g.acc(body["indices"]).reshape(-1, 3).astype(int), im.shape)
        f = io.BytesIO()
        Image.fromarray(np.clip(tan(im, m, hero.tone), 0, 255).astype("uint8")).save(f, "JPEG", quality=92)
        data[j["images"][j["textures"][t]["source"]]["bufferView"]] = f.getvalue()
    # regrava so o que ainda tem dono
    live = sorted({a["bufferView"] for a in j["accessors"]} | {i["bufferView"] for i in j["images"]})
    blob, views = bytearray(), []
    for i in live:
        v = dict(j["bufferViews"][i])
        raw = data.get(i)
        if raw is None:
            at = g.o + v.get("byteOffset", 0)
            raw = g.b[at:at + v["byteLength"]]
        blob.extend(b"\0" * (-len(blob) % 4))
        v.update(byteOffset=len(blob), byteLength=len(raw))
        blob.extend(raw)
        views.append(v)
    for x in j["accessors"] + j["images"]:
        x["bufferView"] = live.index(x["bufferView"])
    blob.extend(b"\0" * (-len(blob) % 4))
    j["bufferViews"], j["buffers"] = views, [{"byteLength": len(blob)}]
    text = json.dumps(j, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    print("ok:", name, "gola de", gola)


if __name__ == "__main__":
    h = Hero()
    print("pele", h.tone.round())
    for n in sys.argv[1:]:
        swap(n, h)
