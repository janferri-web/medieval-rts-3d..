"""Veste o samurai: pega um corpo vestido (GLB do Meshy, sem rig, em pose A) e
devolve um GLB com o esqueleto, os pesos e a cabeca do samurai. Assim todas as
animacoes servem e o rosto e sempre o mesmo.

Uso: python3 tools/trajes/vestir.py <entrada.glb> <id do traje> [opcoes]
  --altura 1.80   altura que o corpo inteiro deve ter (com o coque ou elmo)
  --corte 1.47    altura do pescoco onde a cabeca antiga sai
  --raio 0.13     largura em volta do pescoco que sai acima do corte
  --textura 1024  lado das texturas
  --gola pele     pescoco de pele (gola aberta) ou de pano (camisa de gola alta)
  --elmo          a cabeca do modelo e um elmo: sai em <id>_elmo.glb, como peca separada
Precisa de numpy, scipy e pillow. Depois: godot --headless --import
"""
import argparse
import io
import json
import os
import struct

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(HERE, "..", "..")
BASE = os.path.join(REPO, "assets/characters/samurai/samurai.glb")
OUT = os.path.join(REPO, "assets/characters/trajes")
KIND = {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class Glb:
    def __init__(self, path):
        self.b = open(path, "rb").read()
        n = struct.unpack("<I", self.b[12:16])[0]
        self.j = json.loads(self.b[20:20 + n])
        self.o = 20 + n + 8

    def acc(self, i):
        a = self.j["accessors"][i]
        v = self.j["bufferViews"][a["bufferView"]]
        dt = np.dtype(KIND[a["componentType"]])
        k = WIDE[a["type"]]
        step = v.get("byteStride", dt.itemsize * k)
        at = self.o + v.get("byteOffset", 0) + a.get("byteOffset", 0)
        out = np.ndarray((a["count"], k), dt, self.b, at, (step, dt.itemsize)).copy()
        if a.get("normalized"):
            out = out.astype("f4") / np.iinfo(dt).max
        return out

    def image(self, tex):
        t = self.j["textures"][tex]
        src = t.get("source", t.get("extensions", {}).get("EXT_texture_webp", {}).get("source"))
        im = self.j["images"][src]
        v = self.j["bufferViews"][im["bufferView"]]
        at = self.o + v.get("byteOffset", 0)
        return Image.open(io.BytesIO(self.b[at:at + v["byteLength"]]))

    def matrix(self, i):
        d = self.j["nodes"][i]
        if "matrix" in d:
            return np.array(d["matrix"], float).reshape(4, 4).T
        m = np.eye(4)
        x, y, z, w = d.get("rotation", [0, 0, 0, 1])
        m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                              [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                              [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(d.get("scale", [1, 1, 1]))
        m[:3, 3] = d.get("translation", [0, 0, 0])
        return m

    def meshes(self):
        """Todas as malhas em coordenadas do mundo (com rig, vale a pose original)."""
        found = []

        def walk(i, up):
            d = self.j["nodes"][i]
            m = up @ self.matrix(i)
            if "mesh" in d:
                found.append((d["mesh"], np.eye(4) if "skin" in d else m))
            for c in d.get("children", []):
                walk(c, m)
        for r in self.j["scenes"][self.j.get("scene", 0)]["nodes"]:
            walk(r, np.eye(4))
        return found


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def save_helm(q, g, helm, look, tex_of):
    """A parte de cima do modelo vira uma peca rigida, ja na altura da cabeca."""
    P, N, U, T = helm
    keep = np.unique(T)
    T = np.searchsorted(keep, T)
    blob, views, accs = bytearray(), [], []

    def add(data):
        blob.extend(b"\0" * (-len(blob) % 4))
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)})
        blob.extend(data)
        return len(views) - 1

    def acc(arr, kind, code):
        arr = np.ascontiguousarray(arr.astype(KIND[code]))
        accs.append({"bufferView": add(arr.tobytes()), "componentType": code, "count": len(arr), "type": kind, "min": arr.min(0).tolist(), "max": arr.max(0).tolist()})
        return len(accs) - 1
    prim = {"attributes": {"POSITION": acc(P[keep], "VEC3", 5126), "NORMAL": acc(N[keep], "VEC3", 5126), "TEXCOORD_0": acc(U[keep], "VEC2", 5126)}, "indices": acc(T.reshape(-1, 1), "SCALAR", 5125), "material": 0}
    images = []

    def tex(ref):
        o = io.BytesIO()
        g.image(ref["index"]).convert("RGB").resize((512, 512), Image.LANCZOS).save(o, "JPEG", quality=90)
        images.append({"mimeType": "image/jpeg", "bufferView": add(o.getvalue())})
        return {"index": len(images) - 1}
    pbr, old = tex_of
    m = {"name": "elmo", "doubleSided": True, "pbrMetallicRoughness": {k: v for k, v in look["pbrMetallicRoughness"].items() if not k.endswith("Texture")}}
    for k in ("baseColorTexture", "metallicRoughnessTexture"):
        if k in pbr:
            m["pbrMetallicRoughness"][k] = tex(pbr[k])
    if "normalTexture" in old:
        m["normalTexture"] = tex(old["normalTexture"])
    blob.extend(b"\0" * (-len(blob) % 4))
    j = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"name": "Elmo", "mesh": 0}], "meshes": [{"primitives": [prim]}], "materials": [m],
         "samplers": [{}], "images": images, "textures": [{"sampler": 0, "source": i} for i in range(len(images))], "bufferViews": views, "accessors": accs, "buffers": [{"byteLength": len(blob)}]}
    text = json.dumps(j, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    path = os.path.join(OUT, q.id + "_elmo.glb")
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    print("elmo: %s, %d triangulos" % (path, len(T)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("id")
    ap.add_argument("--altura", type=float, default=1.80)
    ap.add_argument("--corte", type=float, default=1.47)
    ap.add_argument("--raio", type=float, default=0.13)
    ap.add_argument("--textura", type=int, default=1024)
    ap.add_argument("--gola", choices=["pele", "pano"], default="pano")
    ap.add_argument("--elmo", action="store_true")
    q = ap.parse_args()

    # ---- samurai
    s = Glb(BASE)
    sp = s.j["meshes"][0]["primitives"][0]
    sa = sp["attributes"]
    P0, N0, U0 = (s.acc(sa[k]).astype(float) for k in ["POSITION", "NORMAL", "TEXCOORD_0"])
    J0, W0 = s.acc(sa["JOINTS_0"]).astype(int), s.acc(sa["WEIGHTS_0"]).astype(float)
    I0 = s.acc(sp["indices"]).reshape(-1, 3).astype(int)
    skin = s.j["skins"][0]
    names = [s.j["nodes"][i]["name"].split(":")[-1] for i in skin["joints"]]
    inv = s.acc(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
    joint = {n: np.linalg.inv(inv[i])[:3, 3] for i, n in enumerate(names)}
    nb = len(names)
    F0 = np.zeros((len(P0), nb))
    np.add.at(F0, (np.arange(len(P0))[:, None], J0), W0)
    F0 /= F0.sum(1, keepdims=True)

    # ---- corpo novo
    g = Glb(q.src)
    P, N, U, I, mats = [], [], [], [], []
    at = 0
    for mi, m in g.meshes():
        for pr in g.j["meshes"][mi]["primitives"]:
            a = pr["attributes"]
            p = g.acc(a["POSITION"]).astype(float) @ m[:3, :3].T + m[:3, 3]
            n = (g.acc(a["NORMAL"]).astype(float) if "NORMAL" in a else np.zeros_like(p)) @ np.linalg.inv(m[:3, :3])
            P.append(p)
            N.append(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9))
            U.append(g.acc(a["TEXCOORD_0"]).astype(float))
            I.append(g.acc(pr["indices"]).reshape(-1, 3).astype(int) + at)
            mats.append(pr.get("material", 0))
            at += len(p)
    if len(set(mats)) > 1:
        raise SystemExit("O modelo tem mais de um material: exporte com uma textura so.")
    P, N, U, I = map(np.concatenate, (P, N, U, I))
    P[:, 1] -= P[:, 1].min()
    k = q.altura / P[:, 1].max()
    P *= k
    legs = P[P[:, 1] < 0.5]
    P[:, [0, 2]] -= (legs[:, [0, 2]].max(0) + legs[:, [0, 2]].min(0)) / 2

    # bracos: gira e estica em volta do ombro ate as maos cairem nas do samurai
    for side, sg in (("Left", 1.0), ("Right", -1.0)):
        sh = joint[side + "Arm"]
        sg = np.sign(sh[0])

        def tip(V):  # centro da ponta da mao
            far = np.linalg.norm((V - sh)[:, :2], axis=1) * (V[:, 0] * sg > sg * sh[0] + 0.1) * (V[:, 1] > 0.6)
            return V[far > far.max() - 0.06].mean(0)
        a, b = tip(P) - sh, tip(P0) - sh
        turn = np.arctan2(b[1], b[0]) - np.arctan2(a[1], a[0])
        turn = (turn + np.pi) % (2 * np.pi) - np.pi
        long = np.linalg.norm(b[:2]) / np.linalg.norm(a[:2])
        d = P - sh
        ax = a[:2] / np.linalg.norm(a[:2])
        along = d[:, 0] * ax[0] + d[:, 1] * ax[1]
        off = np.abs(d[:, 0] * ax[1] - d[:, 1] * ax[0])  # longe do braco (tronco e pernas) nao gira
        w = smooth((along + 0.02) / 0.16) * smooth((d[:, 0] * sg + 0.02) / 0.05) * smooth((0.24 + 0.12 * along - off) / 0.1)
        print("%s: gira %.1f graus, comprimento x%.3f" % (side, np.degrees(turn), long))
        ang = turn * w
        c, si = np.cos(ang), np.sin(ang)
        grow = 1 + (long - 1) * w
        P[:, 0], P[:, 1] = sh[0] + (d[:, 0] * c - d[:, 1] * si) * grow, sh[1] + (d[:, 0] * si + d[:, 1] * c) * grow
        P[:, 2] += (b[2] - a[2]) * smooth(along / 0.6) * w
        N[:, 0], N[:, 1] = N[:, 0] * c - N[:, 1] * si, N[:, 0] * si + N[:, 1] * c

    # a cabeca antiga sai; a do samurai entra com o pescoco inteiro
    neck = joint["Neck"]
    out = (P[:, 1] > q.corte) & (np.hypot(P[:, 0] - neck[0], (P[:, 2] - neck[2]) * 0.8) < q.raio + np.clip((P[:, 1] - q.corte - 0.1) * 3, 0, 1))
    top = I[out[I].any(1)]
    I = I[~out[I].any(1)]
    helm = (P, N, U, top)
    head = F0[:, names.index("Head")] + F0[:, names.index("Neck")]
    is_head = (head > 0.5) & (P0[:, 1] > neck[1] - 0.05) & (np.hypot(P0[:, 0], P0[:, 2] - neck[2]) < 0.2)
    is_head &= ~((P0[:, 1] < 1.555) & (np.abs(P0[:, 0]) > 0.066)) & ~((P0[:, 1] < 1.5) & (np.hypot(P0[:, 0], P0[:, 2] - neck[2]) > 0.076))  # sem a gola
    ring = np.hypot(P0[:, 0], P0[:, 2] - neck[2])
    is_head &= ~((P0[:, 1] < 1.535) & (P0[:, 2] < 0.03) & (ring > 0.062))
    H = I0[is_head[I0].all(1)]

    # pesos: media dos pontos mais proximos da pele do samurai, com a normal parecida
    keep = np.unique(I)
    P, N, U = P[keep], N[keep], U[keep]
    I = np.searchsorted(keep, I)
    body = np.where(F0[:, names.index("Head")] < 0.5)[0]
    dist, near = cKDTree(np.hstack([P0[body], N0[body] * 0.05])).query(np.hstack([P, N * 0.05]), 12)
    w = 1.0 / (dist + 0.004) ** 2
    F = (F0[body][near] * w[..., None]).sum(1) / w.sum(1, keepdims=True)
    # alisa pela malha (pontos no mesmo lugar contam como um)
    _, weld = np.unique(np.round(P, 4), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    nw = weld.max() + 1
    A = np.zeros((nw, nb))
    np.add.at(A, weld, F)
    A /= np.bincount(weld, minlength=nw)[:, None]
    e = np.unique(np.sort(np.concatenate([weld[I[:, [0, 1]]], weld[I[:, [1, 2]]], weld[I[:, [2, 0]]]]), 1), axis=0)
    e = e[e[:, 0] != e[:, 1]]
    G = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (nw, nw)).tocsr()
    mean = diags(1 / np.maximum(np.asarray(G.sum(1)).ravel(), 1)) @ G
    # quem esta colado na pele sabe de que osso e; pano solto (manga, saia) aprende
    # com os vizinhos da malha, e nao com o que estiver perto (a manga nao gruda no tronco)
    c = np.zeros(nw)
    np.maximum.at(c, weld, np.exp(-(np.maximum(dist[:, 0] - 0.02, 0) / 0.025) ** 2))
    c = c[:, None]
    seed = A.copy()
    for _ in range(220):
        A = c * seed + (1 - c) * (mean @ A)
    for _ in range(8):
        A = 0.5 * A + 0.5 * (mean @ A)
    # vizinhos presos a ossos muito diferentes rasgam a malha: espalha o salto em volta
    for _ in range(160):
        jump = np.abs(A[e[:, 0]] - A[e[:, 1]]).sum(1) > 0.3
        if not jump.any():
            break
        soft = np.zeros(nw)
        soft[e[jump].ravel()] = 1
        soft = np.maximum(soft, (mean @ soft) > 0)[:, None]
        A = A + 0.5 * soft * (mean @ A - A)
    # ilhas: lasca longe do corpo sai; placa pequena anda inteira, sem entortar
    _, isle = connected_components(G, directed=False)
    PW = np.zeros((nw, 3))
    PW[weld] = P
    big = np.bincount(isle)
    main_part = big[isle] > 0.02 * nw
    core = cKDTree(PW[main_part])
    lost = np.zeros(nw, bool)
    order = np.argsort(isle, kind="stable")
    for g_ in np.split(order, np.cumsum(big)[:-1]):
        if main_part[g_[0]]:
            continue
        gap = core.query(PW[g_])[0]
        if gap.min() > 0.02 or len(g_) < 30:
            lost[g_] = True
        elif np.ptp(PW[g_], 0).max() < 0.16:
            A[g_] = A[g_].mean(0)
    print("ilhas: %d, lascas fora: %d pontos" % (len(big), lost.sum()))
    I = I[~lost[weld[I]].any(1)]
    # so cabem 4 ossos por ponto. Corta e alisa varias vezes so onde o corte abriu um
    # salto entre vizinhos, para que eles acabem com os mesmos quatro.
    # (dedo em pano solto nao faz falta: conta como mao)
    for side in ("Left", "Right"):
        hand = names.index(side + "Hand")
        for k_, n_ in enumerate(names):
            if n_.startswith(side + "Hand") and k_ != hand:
                move = A[:, k_] * (c[:, 0] < 0.5)
                A[:, hand] += move
                A[:, k_] -= move

    def four(M):
        small = np.sort(M, 1)[:, -4][:, None]
        M = np.where(M >= small, M, 0)
        return M / M.sum(1, keepdims=True)

    kids = {i: [skin["joints"].index(x) for x in s.j["nodes"][n].get("children", []) if x in skin["joints"]] for i, n in enumerate(skin["joints"])}

    def chain(i):
        return [i] + [x for y in kids[i] for x in chain(y)]

    def stretch(M):
        """Quanto cada aresta cresce, no pior giro de um braco ou perna."""
        out = np.zeros(len(e))
        for limb in ("LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftUpLeg", "RightUpLeg"):
            share = M[:, chain(names.index(limb))].sum(1)[:, None]
            d = PW - joint[limb]
            for ax in range(3):
                for turn in (-1.6, 1.6):
                    R = np.eye(3)
                    u, v = [(1, 2), (2, 0), (0, 1)][ax]
                    R[u, u] = R[v, v] = np.cos(turn)
                    R[u, v], R[v, u] = -np.sin(turn), np.sin(turn)
                    Q = PW + share * (d @ R.T - d)
                    out = np.maximum(out, np.linalg.norm(Q[e[:, 0]] - Q[e[:, 1]], axis=1) - np.linalg.norm(PW[e[:, 0]] - PW[e[:, 1]], axis=1))
        return out
    A = four(A)
    first = (stretch(A) > 0.09).sum()
    for _ in range(40):
        bad = stretch(A) > 0.07
        if not bad.any():
            break
        soft = np.zeros(nw)
        soft[e[bad].ravel()] = 1
        for _ in range(3):
            soft = np.maximum(soft, (mean @ soft) > 0)
        for _ in range(4):
            A = A + 0.6 * soft[:, None] * (mean @ A - A)
        A = four(A)
    print("arestas que esticam demais: %d -> %d" % (first, (stretch(A) > 0.09).sum()))
    F = A[weld]
    J = np.argsort(-F, 1)[:, :4]
    W = np.take_along_axis(F, J, 1)
    W /= W.sum(1, keepdims=True)

    used = np.unique(H)
    HP, HN, HU, HJ, HW, HI = P0[used], N0[used], U0[used], J0[used], W0[used], np.searchsorted(used, H)

    # pescoco inteirico por baixo da gola, para nao sobrar vao entre a cabeca e o traje
    im = np.asarray(s.image(s.j["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"]["index"]).convert("RGB")).astype(float)
    tint = im[(U0[:, 1] % 1 * (im.shape[0] - 1)).astype(int), (U0[:, 0] % 1 * (im.shape[1] - 1)).astype(int)]
    tone = np.array([122, 99, 91] if q.gola == "pele" else [24, 25, 26])
    spot = U0[np.argmin(np.abs(tint - tone).sum(1) + 1e3 * (P0[:, 1] < 1.4))]
    prof = [(1.375, 0.135, 0.105), (1.415, 0.118, 0.092), (1.445, 0.085, 0.076), (1.47, 0.066, 0.067), (1.495, 0.059, 0.063), (1.52, 0.0585, 0.0625), (1.53, 0.0585, 0.0635), (1.528, 0.05, 0.054)]
    n = 28
    a = np.arange(n + 1) * 2 * np.pi / n
    TP = np.array([[np.sin(x) * rx, y + 0.012 * np.cos(x) * (y < 1.5) * -1, np.cos(x) * rz - 0.014] for y, rx, rz in prof for x in a])
    TI = np.array([t for r in range(len(prof) - 1) for i in range(n) for b in [r * (n + 1) + i] for t in ([b, b + 1, b + n + 2], [b, b + n + 2, b + n + 1])])
    TN = np.zeros_like(TP)
    f = np.cross(TP[TI[:, 1]] - TP[TI[:, 0]], TP[TI[:, 2]] - TP[TI[:, 0]])
    for c in range(3):
        np.add.at(TN, TI[:, c], f)
    TN[::n + 1] = TN[n::n + 1] = TN[::n + 1] + TN[n::n + 1]
    TN /= np.linalg.norm(TN, axis=1, keepdims=True)
    k = smooth((TP[:, 1] - 1.42) / 0.09)
    TJ = np.tile([names.index("Spine2"), names.index("Neck"), 0, 0], (len(TP), 1))
    TW = np.stack([1 - k, k, 0 * k, 0 * k], 1)
    HI = np.concatenate([HI, TI + len(HP)])
    HP, HN, HU, HJ, HW = (np.concatenate(z) for z in ((HP, TP), (HN, TN), (HU, np.tile(spot, (len(TP), 1))), (HJ, TJ), (HW, TW)))
    parts = [(P, N, U, J, W, I), (HP, HN, HU, HJ, HW, HI)]

    # ---- grava
    blob = bytearray()
    views, accs = [], []

    def add(data, target=None):
        while len(blob) % 4:
            blob.append(0)
        v = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)}
        if target:
            v["target"] = target
        blob.extend(data)
        views.append(v)
        return len(views) - 1

    def acc(arr, kind, dt, target=None, box=False):
        arr = np.ascontiguousarray(arr.astype(dt))
        d = {"bufferView": add(arr.tobytes(), target), "componentType": {v: k for k, v in KIND.items()}[dt], "count": len(arr), "type": kind}
        if box:
            d["min"], d["max"] = arr.min(0).tolist(), arr.max(0).tolist()
        accs.append(d)
        return len(accs) - 1

    prims = []
    for n, (p, nn, u, j, w, ix) in enumerate(parts):
        prims.append({"attributes": {"POSITION": acc(p, "VEC3", "<f4", 34962, True), "NORMAL": acc(nn, "VEC3", "<f4", 34962), "TEXCOORD_0": acc(u, "VEC2", "<f4", 34962),
                                     "JOINTS_0": acc(j, "VEC4", "<u2", 34962), "WEIGHTS_0": acc(w, "VEC4", "<f4", 34962)},
                      "indices": acc(ix.reshape(-1, 1), "SCALAR", "<u4", 34963), "material": n})
    j = {"asset": {"version": "2.0", "generator": "tools/trajes/vestir.py"}, "scene": s.j.get("scene", 0), "scenes": s.j["scenes"], "nodes": s.j["nodes"],
         "skins": [{**skin, "inverseBindMatrices": acc(s.acc(skin["inverseBindMatrices"]), "MAT4", "<f4")}],
         "meshes": [{"name": s.j["meshes"][0].get("name", "Mesh_0"), "primitives": prims}], "samplers": [{}], "images": [], "textures": []}
    old = g.j["materials"][mats[0]]
    pbr = old.get("pbrMetallicRoughness", {})
    new = {"name": "traje", "pbrMetallicRoughness": {"metallicFactor": pbr.get("metallicFactor", 1.0), "roughnessFactor": pbr.get("roughnessFactor", 1.0)}}

    def tex(ref, name):
        im = g.image(ref["index"]).convert("RGB").resize((q.textura, q.textura), Image.LANCZOS)
        o = io.BytesIO()
        im.save(o, "JPEG", quality=90)
        j["images"].append({"name": name, "mimeType": "image/jpeg", "bufferView": add(o.getvalue())})
        j["textures"].append({"sampler": 0, "source": len(j["images"]) - 1})
        return {"index": len(j["textures"]) - 1}
    if "baseColorTexture" in pbr:
        new["pbrMetallicRoughness"]["baseColorTexture"] = tex(pbr["baseColorTexture"], "cor")
    if "metallicRoughnessTexture" in pbr:
        new["pbrMetallicRoughness"]["metallicRoughnessTexture"] = tex(pbr["metallicRoughnessTexture"], "orm")
    if "normalTexture" in old:
        new["normalTexture"] = tex(old["normalTexture"], "relevo")
    j["materials"] = [new, {"name": "cabeca"}]  # o jogo poe aqui o material do samurai
    j["bufferViews"], j["accessors"] = views, accs
    while len(blob) % 4:
        blob.append(0)
    j["buffers"] = [{"byteLength": len(blob)}]
    if q.elmo:
        save_helm(q, g, helm, new, tex_of=(pbr, old))
    text = json.dumps(j, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, q.id + ".glb")
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)))
        f.write(struct.pack("<I4s", len(text), b"JSON") + text)
        f.write(struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    # a importacao do Godot usa o mesmo mapa de ossos do samurai
    imp = path + ".import"
    if not os.path.exists(imp):
        t = open(BASE + ".import").read()
        cut = t.index("[deps]")
        params = t[t.index("[params]"):]
        open(imp, "w").write('[remap]\n\nimporter="scene"\nimporter_version=1\ntype="PackedScene"\n\n[deps]\n\nsource_file="res://assets/characters/trajes/%s.glb"\n\n' % q.id + params)
    print("ok: %s, %d triangulos no corpo, %d na cabeca, %.1f MB" % (path, len(I), len(H), (len(blob) + len(text)) / 1e6))


main()
