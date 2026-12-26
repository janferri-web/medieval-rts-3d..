"""Faz as pecas avulsas (tronco, pernas, cintura e bracos) a partir dos recortes
da Bellavalle: tubos nas medidas do samurai, pintados com a propria foto.
A frente vem da foto; as costas, da mesma foto espelhada, sem os enfeites.

Uso: python3 tools/trajes/pecas.py [codigo ...]     (sem codigo: todas e a pele)
Entrada: docs/catalogo/pecas/<codigo>.png (tools/trajes/recorta.py).
Saida: assets/characters/pecas/<id>.glb. Depois: godot --headless --import
As medidas de cada peca (pontos da foto) estao em pecas_medidas.py.
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from glb import BASE, KIND, REPO, Glb  # noqa: E402
from pecas_medidas import CELL, PIECES  # noqa: E402

OUT = os.path.join(REPO, "assets/characters/pecas")
BODY = Glb(os.path.join(REPO, "assets/characters/trajes/viajante.glb"))
SKIN = BODY.j["skins"][0]
NAMES = [BODY.j["nodes"][i]["name"].split(":")[-1] for i in SKIN["joints"]]
SHOULDER, ELBOW, WRIST = np.array([.183, 1.378, -.042]), np.array([.323, 1.174, -.042]), np.array([.45, 1.013, .028])
HIP, KNEE, ANKLE = np.array([.112, .9, .007]), np.array([.148, .464, -.021]), np.array([.176, .098, -.049])

# corpo por baixo da roupa: altura, meia largura, frente, costas
TORSO = np.array([[.80, .185, .118, -.130], [.88, .182, .118, -.128], [.96, .172, .115, -.118], [1.04, .158, .112, -.106], [1.10, .154, .115, -.106],
                  [1.20, .166, .125, -.122], [1.30, .178, .128, -.134], [1.37, .190, .110, -.136], [1.41, .178, .088, -.130], [1.44, .132, .072, -.118],
                  [1.465, .090, .062, -.104], [1.50, .072, .056, -.092], [1.56, .070, .054, -.090]])
ARM = np.array([[-.06, .055], [.0, .066], [.05, .067], [.12, .055], [.19, .049], [.247, .043], [.29, .047], [.34, .045], [.41, .034], [.47, .0285], [.52, .029]])
LEG = np.array([[.0, .036], [.10, .037], [.18, .042], [.28, .057], [.36, .056], [.44, .053], [.50, .058], [.62, .07]])


def S(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def at(tab, x):
    return [np.interp(x, tab[:, 0], tab[:, i]) for i in range(1, tab.shape[1])]


def along(poly, t):
    """Ponto na fracao t (0..1) do comprimento de uma linha quebrada."""
    p = np.asarray(poly, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return np.stack([np.interp(t, d / d[-1], p[:, i]) for i in range(p.shape[1])], -1)


# ------------------------------------------------------------------ pesos

def weights(p, arm=0.0, hang=1.0):
    """Pesos pela posicao: a mesma conta para todas as pecas, para que ande tudo junto.
    arm: 0 = tronco, 1 = manga ja solta do ombro. hang: quanto segue as pernas."""
    w = np.zeros((len(p), len(NAMES)))
    X, Y = p[:, 0], p[:, 1]
    k = {n: i for i, n in enumerate(NAMES)}
    # tronco: cada osso manda no meio da sua altura
    stops = [("Hips", .985), ("Spine", 1.10), ("Spine1", 1.22), ("Spine2", 1.36), ("Neck", 1.50)]
    for i, (n, y) in enumerate(stops):
        up = S((Y - y) / (stops[i + 1][1] - y)) if i + 1 < len(stops) else 0
        dn = S((Y - stops[i - 1][1]) / (y - stops[i - 1][1])) if i else 1
        w[:, k[n]] = np.where(Y > y, 1 - up, dn)
    # pernas
    leg = S((1.0 - Y) / .2) * hang
    side = S((X + .05) / .10)
    knee = S((.464 + .075 - Y) / .15)
    foot = S((.115 - Y) / .05)
    w *= (1 - leg)[:, None]
    for n, q in (("Left", side), ("Right", 1 - side)):
        w[:, k[n + "UpLeg"]] += leg * q * (1 - knee)
        w[:, k[n + "Leg"]] += leg * q * knee * (1 - foot)
        w[:, k[n + "Foot"]] += leg * q * knee * foot
    # ombros e bracos
    for sg, n in ((1, "Left"), (-1, "Right")):
        q = p * [sg, 1, 1]
        d1 = (ELBOW - SHOULDER) / np.linalg.norm(ELBOW - SHOULDER)
        s = (q - SHOULDER) @ d1
        a = S((s + .07) / .15) * S((Y - 1.20) / .15) * S((q[:, 0] - .10) / .07) * .75
        a = np.where(q[:, 0] > 0, np.maximum(a, arm), 0)
        cl = S((q[:, 0] - .05) / .11) * S((Y - 1.24) / .13) * .55 * (1 - a) * (q[:, 0] > 0)
        w *= (1 - a - cl)[:, None]
        w[:, k[n + "Shoulder"]] += cl
        bis = d1 + (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
        e = S(((q - ELBOW) @ (bis / np.linalg.norm(bis)) + .055) / .11)
        w[:, k[n + "Arm"]] += a * (1 - e)
        w[:, k[n + "ForeArm"]] += a * e
    return w


def hand_weights(p, w):
    """Do punho para baixo, a mao toma conta."""
    for sg, n in ((1, "Left"), (-1, "Right")):
        q = p * [sg, 1, 1]
        d = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
        h = S(((q - WRIST) @ d + .02) / .045) * (q[:, 0] > .3)
        w *= (1 - h)[:, None]
        w[:, NAMES.index(n + "Hand")] += h
    return w


# ------------------------------------------------------------------ foto

class Photo:
    def __init__(self, code, spec):
        im = Image.open(os.path.join(REPO, "docs/catalogo/pecas/%s.png" % code)).convert("RGBA")
        a = np.asarray(im).astype(float)
        self.o = np.array(CELL(code), float)
        self.a = a[..., 3] / 255.0
        # cor puxada para fora do recorte, para nao entrar papel nas bordas
        inner = nd.binary_erosion(self.a > .9, iterations=4)
        ix = nd.distance_transform_edt(~inner, return_distances=False, return_indices=True)
        self.rgb = a[..., :3][tuple(ix)]
        self.hole = np.zeros(self.a.shape, bool)
        for poly in spec.get("holes", []):
            self.hole |= self.mask(poly)
        x0, y0, x1, y1 = (np.array(spec["tile"], float) - np.tile(self.o, 2)).astype(int)
        t = self.rgb[y0:y1, x0:x1]
        self.weave = t / nd.gaussian_filter(t, (5, 5, 0), mode="nearest")
        self.plain = np.median(t.reshape(-1, 3), 0)
        # o avesso: sem lacos, botoes e remendos
        self.back = self.rgb.copy()
        for x0, y0, x1, y1 in spec.get("erase", []):
            yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
            xx, yy = xx + self.o[0], yy + self.o[1]
            f = np.minimum(np.minimum(xx - x0, x1 - xx), np.minimum(yy - y0, y1 - yy))
            f = np.clip(f / 8 + 1, 0, 1)[..., None]
            tone = self.plain
            if spec.get("fade"):  # tecido em degrade: a cor vem da altura
                fy, c0, c1 = spec["fade"]
                k = np.clip((yy - fy[0]) / (fy[1] - fy[0]), 0, 1)[..., None]
                tone = np.array(c0) * (1 - k) + np.array(c1) * k
            fold = 1 + .10 * np.sin(xx * .11 + np.sin(yy * .02) * 2.0) + .05 * np.sin(xx * .23 + 1.0)
            self.back = self.back * (1 - f) + self.cloth(xx, yy) * tone * fold[..., None] * f
        g = nd.gaussian_filter(self.rgb.mean(2), 1.5)
        self.relief = np.clip((g - nd.gaussian_filter(g, 14)) / 30.0, -1, 1)
        g = nd.gaussian_filter(self.back.mean(2), 1.5)
        self.back_relief = np.clip((g - nd.gaussian_filter(g, 14)) / 30.0, -1, 1)

    def mask(self, poly):
        m = Image.new("L", (self.a.shape[1], self.a.shape[0]))
        ImageDraw.Draw(m).polygon([tuple(np.array(p, float) - self.o) for p in poly], fill=1)
        return np.asarray(m) > 0

    def cloth(self, x, y):
        h, w = self.weave.shape[:2]
        x, y = np.asarray(x) % (2 * w), np.asarray(y) % (2 * h)
        x = np.where(x < w, x, 2 * w - 1 - x).astype(int).clip(0, w - 1)
        y = np.where(y < h, y, 2 * h - 1 - y).astype(int).clip(0, h - 1)
        return self.weave[y, x]

    def pick(self, field, x, y, order=1):
        c = [np.clip(y - self.o[1], 0, field.shape[0] - 1), np.clip(x - self.o[0], 0, field.shape[1] - 1)]
        if field.ndim == 2:
            return nd.map_coordinates(field.astype(float), c, order=order)
        return np.stack([nd.map_coordinates(field[..., i], c, order=order) for i in range(3)], -1)


# ------------------------------------------------------------------ peca

class Piece:
    def __init__(self, code, spec):
        self.ph = Photo(code, spec) if "tile" in spec else None
        self.parts = []  # P, N, W, uv(0..1 no retalho), I, imagem

    def grid(self, P, xy, front, W, size, wrap=True, puff=.006, alpha=True, flip=False, shade=None, under=None, behind=None, keep=None):
        """Malha nv x nu. xy: ponto da foto em cada vertice; front: 1 = frente, 0 = costas."""
        ph = self.ph
        nv, nu = P.shape[:2]
        N = normals(P, wrap, flip)
        r = ph.pick(ph.relief, xy[..., 0], xy[..., 1]) * front + ph.pick(ph.back_relief, xy[..., 0], xy[..., 1]) * (1 - front)
        if under is not None:
            r = r * (1 - under)
        P = P + N * (r * puff)[..., None]
        N = normals(P, wrap, flip)
        w, h = size
        gy, gx = np.meshgrid(np.linspace(0, nv - 1, h), np.linspace(0, nu - 1, w), indexing="ij")
        def up(f):
            return nd.map_coordinates(f, [gy, gx], order=1)
        X, Y, F = up(xy[..., 0]), up(xy[..., 1]), up(front)
        F = S((F - .3) / .4)[..., None]
        Xb, Yb = (X, Y) if behind is None else (up(behind[..., 0]), up(behind[..., 1]))
        img = ph.pick(ph.rgb, X, Y) * F + ph.pick(ph.back, Xb, Yb) * (1 - F)
        if shade is not None:
            img = img * up(shade)[..., None]
        al = np.ones((h, w))
        if alpha:
            hole = ph.pick(ph.hole, X, Y)
            al = np.where(F[..., 0] > .5, 1 - hole, 1.0)
            if alpha == "cut":  # a barra e a do recorte
                al = np.minimum(al, ph.pick(ph.a, X, Y))
        if keep is not None:
            al = np.minimum(al, up(keep))
        u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
        self.add(P, N, W, np.stack([u, v], -1), quads(nv, nu, flip), np.dstack([img, al * 255]))

    def add(self, P, N, W, uv, I, img):
        self.parts.append([P.reshape(-1, 3), N.reshape(-1, 3), W, uv.reshape(-1, 2), I, img])

    def save(self, name, look):
        # atlas em prateleiras
        side = look.get("atlas", 1024)
        order = sorted(range(len(self.parts)), key=lambda i: -self.parts[i][5].shape[0])
        x = y = tall = 0
        spots = {}
        for i in order:
            h, w = self.parts[i][5].shape[:2]
            if x + w + 4 > side:
                x, y, tall = 0, y + tall, 0
            spots[i] = (x + 2, y + 2)
            x += w + 4
            tall = max(tall, h + 4)
        high = int(np.ceil((y + tall) / 64) * 64)
        at_ = np.zeros((high, side, 4))
        P, N, W, U, I, n = [], [], [], [], [], 0
        for i, (p, nn, w, uv, ix, img) in enumerate(self.parts):
            X, Y = spots[i]
            h, k = img.shape[:2]
            at_[Y - 2:Y + h + 2, X - 2:X + k + 2] = np.pad(img, ((2, 2), (2, 2), (0, 0)), mode="edge")
            P.append(p); N.append(nn); W.append(w); I.append(ix + n)
            U.append((uv * [k - 1, h - 1] + [X + .5, Y + .5]) / [side, high])
            n += len(p)
        write(name, [[np.concatenate(z) for z in (P, N, U, W, I)]], [at_], look)
        print("ok: %s, %d pontos, atlas %dx%d" % (name, n, side, high))


def normals(P, wrap, flip=False):
    if wrap:
        du = np.roll(P[:, :-1], -1, 1) - np.roll(P[:, :-1], 1, 1)
        du = np.concatenate([du, du[:, :1]], 1)
    else:
        du = np.gradient(P, axis=1)
    N = np.cross(du, np.gradient(P, axis=0)) * (-1 if flip else 1)
    N = N / np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    return N


def quads(nv, nu, flip=False):
    a = (np.arange(nv - 1)[:, None] * nu + np.arange(nu - 1)[None]).ravel()
    I = np.concatenate([np.stack([a, a + nu, a + 1], 1), np.stack([a + 1, a + nu, a + nu + 1], 1)])
    # np.cross(du, dv) aponta para fora: face anti-horaria vista de fora
    return I[:, ::-1] if not flip else I


def write(name, parts, images, look):
    blob, views, accs = bytearray(), [], []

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
    prims, mats, ims = [], [], []
    for i, (P, N, U, W, I) in enumerate(parts):
        J = np.argsort(-W, 1)[:, :4]
        w = np.take_along_axis(W, J, 1)
        w /= w.sum(1, keepdims=True)
        prims.append({"attributes": {"POSITION": acc(P, "VEC3", "<f4", 34962, True), "NORMAL": acc(N, "VEC3", "<f4", 34962), "TEXCOORD_0": acc(U, "VEC2", "<f4", 34962),
                                     "JOINTS_0": acc(J, "VEC4", "<u2", 34962), "WEIGHTS_0": acc(w, "VEC4", "<f4", 34962)},
                      "indices": acc(I.reshape(-1, 1), "SCALAR", "<u4", 34963), "material": i})
    j = {"asset": {"version": "2.0", "generator": "tools/trajes/pecas.py"}, "scene": BODY.j.get("scene", 0), "scenes": BODY.j["scenes"], "nodes": BODY.j["nodes"],
         "skins": [{**SKIN, "inverseBindMatrices": acc(BODY.acc(SKIN["inverseBindMatrices"]), "MAT4", "<f4")}],
         "meshes": [{"name": BODY.j["meshes"][0].get("name", "Mesh_0"), "primitives": prims}], "samplers": [{}], "textures": []}
    for i, img in enumerate(images):
        cut = img.shape[2] == 4 and (img[..., 3] < 128).any()
        o = io.BytesIO()
        im = Image.fromarray(np.clip(img, 0, 255).astype("uint8"))
        if cut:
            a = np.asarray(im).copy()
            a[..., :3] = a[..., :3] & 0xFC  # o jogo comprime mais que isto; o arquivo fica bem menor
            a[a[..., 3] == 0] = np.r_[a[a[..., 3] > 0][:, :3].mean(0).astype("uint8"), 0]
            Image.fromarray(a).save(o, "PNG", optimize=True)
        else:
            im.convert("RGB").save(o, "JPEG", quality=92)
        ims.append({"name": "cor" + ("" if i == 0 else str(i)), "mimeType": "image/png" if cut else "image/jpeg", "bufferView": add(o.getvalue())})
        j["textures"].append({"sampler": 0, "source": i})
        m = {"name": "peca", "doubleSided": look.get("double", True), "pbrMetallicRoughness": {"metallicFactor": 0.0, "roughnessFactor": look.get("rough", .92), "baseColorTexture": {"index": i}}}
        if cut:
            m.update(alphaMode="MASK", alphaCutoff=.5)
        mats.append(m)
    j.update(images=ims, materials=mats, bufferViews=views, accessors=accs)
    while len(blob) % 4:
        blob.append(0)
    j["buffers"] = [{"byteLength": len(blob)}]
    text = json.dumps(j, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + ".glb")
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)))
        f.write(struct.pack("<I4s", len(text), b"JSON") + text)
        f.write(struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    if not os.path.exists(path + ".import"):
        t = open(BASE + ".import").read()
        open(path + ".import", "w").write('[remap]\n\nimporter="scene"\nimporter_version=1\ntype="PackedScene"\n\n[deps]\n\nsource_file="res://assets/characters/pecas/%s.glb"\n\n' % name + t[t.index("[params]"):])


# ------------------------------------------------------------------ formas

def ring(n):
    """Angulos em volta, comecando atras; frente (+Z) no meio."""
    return np.linspace(-np.pi, np.pi, n + 1)


def squash(a, k=.86):
    """Seno e cosseno um pouco quadrados, como um tronco."""
    s, c = np.sin(a), np.cos(a)
    return np.sign(s) * np.abs(s) ** k, np.sign(c) * np.abs(c) ** k


def side(a):
    """-1..1 de um lado ao outro da foto: pela largura e pelo angulo, para a lateral nao esticar."""
    b = np.arcsin(np.sin(a)) / (np.pi / 2)
    return .4 * np.sin(a) + .6 * b


def torso(pc, sp):
    """left/right: contorno do corpo na foto, de cima para baixo; ys/Ys: alturas."""
    L, R = np.array(sp["left"], float), np.array(sp["right"], float)
    ys, Ys = sp["ys"]
    nv, nu = 74, 72
    y = np.linspace(ys[0], ys[-1], nv)
    Y = np.interp(y, ys, Ys)
    xl, xr = np.interp(y, L[:, 1], L[:, 0]), np.interp(y, R[:, 1], R[:, 0])
    k = sp["scale"]
    hw, zf, zb = at(TORSO, Y)
    ease = sp.get("ease", .012)
    wide = np.maximum(hw + ease, (xr - xl) / 2 * k)
    wide = nd.gaussian_filter1d(np.where(Y > 1.35, hw + ease + sp.get("collar", 0) * S((Y - 1.42) / .05), wide), 1.5)
    more = (wide - hw - ease) * .55
    zf, zb = zf + ease + more + sp.get("collar", 0) * S((Y - 1.42) / .05), zb - ease - more - sp.get("collar", 0) * S((Y - 1.42) / .05)
    wide, zf, zb = [z + g * .012 * S((1.04 - Y) / .08) for z, g in ((wide, 1), (zf, 1), (zb, -1))]
    a = ring(nu)
    s, c = squash(a[None], sp.get("square", .86))
    zc, zr = (zf + zb) / 2, (zf - zb) / 2
    P = np.stack([wide[:, None] * s, np.broadcast_to(Y[:, None], (nv, nu + 1)), zc[:, None] + zr[:, None] * c], -1)
    f = np.broadcast_to((side(a)[None] * (-1 if sp.get("rear") else 1) + 1) / 2 * .95 + .025, (nv, nu + 1))
    x = xl[:, None] + (xr - xl)[:, None] * f
    xy = np.stack([x, np.broadcast_to(y[:, None], x.shape)], -1)
    front = np.broadcast_to(S((np.cos(a) * (-1 if sp.get("rear") else 1) + .12) / .24)[None], x.shape)
    keep = None
    if sp.get("open"):  # aberto na frente, mais embaixo
        keep = (np.abs(a)[None] > np.interp(Y, [.7, 1.3, 1.45, 1.55], sp["open"])[:, None]).astype(float)
    ao = 1 - .28 * S((np.abs(s) - .75) / .25) * S((Y[:, None] - 1.12) / .1) * S((1.36 - Y[:, None]) / .06)  # sombra debaixo do braco
    pc.grid(P, xy, front, weights(P.reshape(-1, 3), hang=.35 if sp.get("rear") else 1.0), sp.get("size", (720, 560)), alpha="cut" if sp.get("cut") else True, shade=np.broadcast_to(ao, x.shape), keep=keep, under=np.broadcast_to((.8 * S((1.02 - Y) / .06))[:, None], x.shape))


def path_arm(s):
    """Ponto e direcao do braco esquerdo a s metros do ombro (curva macia no cotovelo)."""
    l1 = np.linalg.norm(ELBOW - SHOULDER)
    d1, d2 = (ELBOW - SHOULDER) / l1, (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
    p = np.where((s < l1)[:, None], SHOULDER + d1 * s[:, None], ELBOW + d2 * (s - l1)[:, None])
    p = np.where((s < 0)[:, None], SHOULDER + np.array([1.2, .15, 0]) * s[:, None], p)  # antes do ombro, para dentro do peito
    k = S((s - l1 + .05) / .10)[:, None]
    d = d1 * (1 - k) + d2 * k
    k = S((s + .07) / .11)[:, None]
    d = np.array([1.0, -.15, 0]) * (1 - k) + d * k
    return p, d / np.linalg.norm(d, axis=1, keepdims=True)


def tube_arm(s, rad, out, flat, nu, sg, face):
    """Tubo em volta do braco. out: quanto o lado de cima se afasta do osso; o resto pende."""
    c, d = path_arm(s)
    up = np.cross(np.cross(d, np.array([.824, .566, 0])), d)
    up = up / np.linalg.norm(up, axis=1, keepdims=True)
    up = up * np.sign((up * [.824, .566, 0]).sum(1))[:, None]  # lado de fora do braco
    fr = np.cross(up, d)
    fr = fr * np.sign(fr[:, 2])[:, None]
    a = ring(nu)
    ca, sa = np.cos(a)[None, :, None], np.sin(a)[None, :, None]
    r, z = np.asarray(rad)[:, None, None], np.asarray(flat)[:, None, None]
    c = c + up * (np.asarray(out) - rad)[:, None]
    if face == "frente":  # a=0 olha para +Z; seno positivo = lado de fora
        P = c[:, None] + fr[:, None] * ca * z + up[:, None] * sa * r
    else:  # dorso do braco
        P = c[:, None] + up[:, None] * ca * r + fr[:, None] * -sa * z
    return P * [sg, 1, 1]


def sleeve(pc, sp, sg):
    """outer/inner: bordas da manga na foto, do ombro ao punho."""
    n, nu = sp.get("rows", 34), 40
    s = np.linspace(-.07, sp["reach"][1], n)
    t = np.clip((s - sp["reach"][0]) / (sp["reach"][1] - sp["reach"][0]), 0, 1)
    o, i = along(sp["outer"], t), along(sp["inner"], t)
    arm = at(ARM, s)[0]
    r = np.maximum(np.linalg.norm(o - i, axis=1) / 2 * sp["scale"], arm + sp.get("room", .012))
    if sp.get("hug"):
        r = arm + .008
    r = np.minimum(r, sp.get("most", 1))
    cap = S((.045 - s) / .115)  # o alto da manga fecha dentro do ombro
    r = r * (1 - cap) + .05 * cap
    out = np.minimum(r, arm + sp.get("lift", .018) - .004 * cap)
    flat = np.minimum(r, arm + sp.get("deep", .035))
    P = tube_arm(s, r, out, flat, nu, sg, "frente")
    a = ring(nu)
    f = (1 - side(a)) / 2 * .92 + .04
    bow = np.array(sp.get("bow", (0, 0)), float)  # curva da barra na foto
    q = o[:, None] * (1 - f)[None, :, None] + i[:, None] * f[None, :, None] + bow * (t[:, None] * 4 * (f * (1 - f))[None])[..., None]
    front = np.broadcast_to(S((np.cos(a) * (-1 if sp.get("rear") else 1) + .12) / .24)[None], P.shape[:2])
    W = weights(P.reshape(-1, 3), np.repeat(S((s + .01) / .09), nu + 1))
    pc.grid(P, q, front, W, sp.get("size", (300, 300)), alpha=False if sp.get("hug") or sp.get("solid") else ("cut" if sp.get("cut") else True), flip=sg < 0, under=tail(P))
    lip(pc, P, W, nu, sg < 0, .25 if sp.get("hug") else 1.0)


def tail(P, both=False):
    """Sem relevo na borda, para a bainha fechar."""
    k = np.arange(len(P))
    e = np.maximum(S((k - len(P) + 4) / 3), S((3 - k) / 3) if both else 0)
    return np.broadcast_to(e[:, None], P.shape[:2])


def lip(pc, P, W, nu, flip, deep=1.0):
    """Bainha: a borda dobra para dentro, escura."""
    e = P[-1]
    mid = e[:-1].mean(0)
    back = (P[-4] - P[-1]) * .9 * deep
    Q = np.stack([e, mid + (e - mid) * .93 + back * .15, mid + (e - mid) * .90 + back * 1.6])
    pc.add(Q, normals(Q, True, flip) * .999, np.tile(W.reshape(-1, W.shape[1])[-(nu + 1):], (3, 1)), np.stack(np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, 3)), -1),
           quads(3, nu + 1, flip), np.dstack([np.tile((pc.ph.plain * .35)[None, None], (4, 8, 1)), np.full((4, 8), 255.0)]))


def leg(pc, sp, sg):
    """Uma perna da calca, da cintura a barra. outer/inner na foto (inner = meio, acima do gancho)."""
    n, nu = 78, 48
    ys, Ys = sp["ys"]
    y = np.linspace(ys[0], ys[-1], n)
    Y = np.interp(y, ys, Ys)
    key = "left" if sg < 0 else "right"
    O, I_ = np.array(sp[key][0], float), np.array(sp[key][1], float)
    xo, xi = np.interp(y, O[:, 1], O[:, 0]), np.interp(y, I_[:, 1], I_[:, 0])
    mid = sp["mid"]
    k = sp["scale"]
    # eixo e grossura da perna de verdade
    ax = np.where(Y > KNEE[1], np.interp(Y, [KNEE[1], HIP[1]], [KNEE[0], HIP[0]]), np.interp(Y, [ANKLE[1], KNEE[1]], [ANKLE[0], KNEE[0]]))
    az = np.where(Y > KNEE[1], np.interp(Y, [KNEE[1], HIP[1]], [KNEE[2], HIP[2]]), np.interp(Y, [ANKLE[1], KNEE[1]], [ANKLE[2], KNEE[2]]))
    fat = np.interp(Y, [.05, .10, .18, .30, .44, .50, .62, .80, 1.0], [.044, .043, .05, .066, .063, .068, .08, .088, .088]) + .008
    out = np.maximum(abs(xo - mid) * k, 0)
    hw, zf, zb = at(TORSO, Y)
    lim = np.interp(Y, [.4, .75], [sp.get("wide", .30), .27])
    out = np.clip(out, np.where(Y > .84, hw + .004, ax + fat), lim)
    out = np.where(Y > 1.0, np.minimum(out, hw + .004), out)
    inn = np.clip(abs(xi - mid) * k, .006, np.maximum(ax - fat, .006))
    out, inn = nd.gaussian_filter1d(out, 1.2), nd.gaussian_filter1d(inn, 1.2)
    # em cima (b=1) meia bacia; embaixo (b=0) um tubo em volta da perna
    crotch = sp.get("crotch", .74)
    b = S((Y - crotch + .10) / .10)[:, None]
    u = np.linspace(0, 1, nu + 1)
    v = np.clip(u / .72, 0, 1)
    w = np.clip((u - .72) / .28, 0, 1)
    phi = v * np.pi
    Xa = np.where(u < .72, np.sin(phi) ** .86, 0)[None] * out[:, None]
    c = np.cos(phi)
    c = np.sign(c) * np.abs(c) ** .86
    za, zd = (zf + zb) / 2, (zf - zb) / 2 + .006
    Za = np.where(u < .72, za[:, None] + zd[:, None] * c, za[:, None] + zd[:, None] * (-1 + 2 * w))
    cx, hx = (out + inn) / 2, (out - inn) / 2
    deep = np.clip(hx * sp.get("round", .95), fat, .135)
    psi = np.where(u < .72, -.75 + v * (np.pi + 1.5), np.pi + .75 + w * (np.pi - 1.5))
    Xb = cx[:, None] + hx[:, None] * np.sin(psi)
    Zb = (az + .012)[:, None] + deep[:, None] * np.cos(psi)
    X, Z = Xa * b + Xb * (1 - b), Za * b + Zb * (1 - b)
    P = np.stack([X * sg, np.broadcast_to(Y[:, None], X.shape), Z], -1)
    fr = np.where(u < .72, S((np.cos(phi) + .12) / .24), S((w - .5) / .24 + .5))[None]
    front = fr * b + S((np.cos(psi) + .12) / .24)[None] * (1 - b)
    fa = np.where(u < .72, .4 * np.sin(phi) + .6 * np.arcsin(np.clip(np.sin(phi), 0, 1)) / (np.pi / 2), 0)[None]
    fb = (side(psi)[None] + 1) / 2
    f = np.clip(fa * b + fb * (1 - b), 0, 1) * .93 + .03
    x = (xi[:, None] + (xo - xi)[:, None] * f)
    drop = sp.get("sag", 0) * S((y - ys[-1] + 60) / 60)[:, None] * 4 * f * (1 - f)
    xy = np.stack([x, y[:, None] + drop], -1)
    W = weights(P.reshape(-1, 3))
    ao = 1 - .3 * S((.35 - f) / .35) * S((Y[:, None] - .35) / .3) * (1 - b)
    pc.grid(P, xy, front, W, sp.get("size", (360, 620)), flip=sg < 0, shade=ao, under=np.maximum((.9 * S((Y - .84) / .05))[:, None], tail(P)))
    lip(pc, P, W, nu, sg < 0, .25 if sp.get("hug") else 1.0)


def belt(pc, sp):
    """top/bottom: bordas da frente da faixa na foto, da esquerda para a direita."""
    T, B = np.array(sp["top"], float), np.array(sp["bottom"], float)
    nv, nu = sp.get("rows", 13), 96
    a = ring(nu)
    Y0, Y1 = sp["Y"]
    t = np.linspace(0, 1, nv)
    x0, x1 = T[0, 0], T[-1, 0]
    s, c = np.sin(a), np.cos(a)
    x = x0 + (x1 - x0) * ((s + 1) / 2 * .97 + .015)
    yt, yb = np.interp(x, T[:, 0], T[:, 1]), np.interp(x, B[:, 0], B[:, 1])
    xy = np.stack([np.broadcast_to(x, (nv, nu + 1)), yt + (yb - yt) * t[:, None]], -1)
    # atras: vai e volta no trecho limpo da frente, sem fivela nem bolsa
    c0, c1 = sp["clean"]
    k = np.abs((x - (x0 + x1) / 2 + (c1 - c0) / 2) % (2 * (c1 - c0)) - (c1 - c0))
    xb = c1 - k
    yt2, yb2 = np.interp(xb, T[:, 0], T[:, 1]), np.interp(xb, B[:, 0], B[:, 1])
    behind = np.stack([np.broadcast_to(xb, (nv, nu + 1)), yt2 + (yb2 - yt2) * t[:, None]], -1)
    bulge = sp.get("thick", .010) * np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1)) + .004
    R = np.stack([(.165 + bulge)[:, None] * s, np.broadcast_to((Y1 + (Y0 - Y1) * t)[:, None], (nv, nu + 1)), (.125 + bulge)[:, None] * c], -1)
    front = np.broadcast_to(S((c + .1) / .2)[None], (nv, nu + 1))
    pc.grid(R, xy, front, weights(R.reshape(-1, 3), hang=.25), sp.get("size", (900, 150)), puff=.004, behind=behind)
    for e in sp.get("plates", []):
        plate(pc, sp, e, (x0, x1, T, B, Y0, Y1))


def plate(pc, sp, e, frame):
    """Bolsa, no ou ponta de faixa: recorte da foto, inflado pela distancia ate a borda."""
    ph = pc.ph
    x0, x1, T, B, Y0, Y1 = frame
    p = np.array(e["poly"], float)
    lo, hi = p.min(0) - 3, p.max(0) + 3
    m = ph.mask(e["poly"]) & (ph.a > .5)
    d = nd.distance_transform_edt(m)
    n = e.get("grid", (26, 26))
    X, Y = np.meshgrid(np.linspace(lo[0], hi[0], n[0]), np.linspace(lo[1], hi[1], n[1]))
    far = e.get("edge", 12)
    d = np.clip(ph.pick(d, X, Y) / far, 0, 1)
    thick = e["thick"] * np.sqrt(1 - (1 - d) ** 2)
    cx = (x0 + x1) / 2
    k = (Y1 - Y0) / (np.interp(cx, B[:, 0], B[:, 1]) - np.interp(cx, T[:, 0], T[:, 1]))  # metros por ponto
    scale = 2 * .175 / (x1 - x0)
    size = e.get("scale", 1.0)
    mx, my = e.get("pin", ((lo[0] + hi[0]) / 2, lo[1]))
    s0 = np.clip((mx - cx) / ((x1 - x0) / 2), -.999, .999)
    a0 = np.arcsin(s0)
    # largura da peca ao longo da volta do cinto
    ang = a0 + (X - mx) * scale * size / .15
    top = np.interp(mx, T[:, 0], T[:, 1])
    Yw = Y1 - (my - top) * k - (Y - my) * scale * size
    off = .013 + e.get("off", .004) + thick + np.clip(Y0 - Yw, 0, 1) * e.get("slant", .10)
    P = np.stack([(.165 + off) * np.sin(ang), Yw, (.125 + off) * np.cos(ang)], -1)
    xy = np.stack([X, Y], -1)
    if e.get("soft"):
        W = weights(P.reshape(-1, 3), hang=.6)
    else:
        W = np.repeat(weights(np.array([[(.165) * np.sin(a0), Y0 - .02, 0]]), hang=.35), X.size, 0)
    hole = ph.hole
    ph.hole = ~m
    pc.grid(P, xy, np.ones(X.shape), W, e.get("size", (180, 180)), wrap=False, puff=.003)
    ph.hole = hole


def cuff(pc, sp, sg):
    """Punho, bracal ou manga: a/b sao as bordas na foto, do cotovelo para a mao."""
    n, nu = sp.get("rows", 26), 40
    t = np.linspace(0, 1, n)
    A, B = along(sp["a"], t), along(sp["b"], t)
    s = .247 + np.interp(t, [0, 1], sp["reach"])
    arm = at(ARM, s)[0]
    r = np.maximum(arm + .006, np.linalg.norm(A - B, axis=1) / 2 * sp["scale"]) if "scale" in sp else arm + .008
    r = r + sp.get("flare", 0) * (1 - t)
    P = tube_arm(s, r, r, r * .98, nu, sg, "dorso")
    a = ring(nu)
    f = (np.sin(a) * (1 if sg > 0 else 1) + 1) / 2 * .96 + .02
    b0, b1 = np.array(sp.get("bow", ((0, 0), (0, 0))), float)
    q = A[:, None] * (1 - f)[None, :, None] + B[:, None] * f[None, :, None] + ((b0 * (1 - t)[:, None] + b1 * t[:, None])[:, None] * (4 * f * (1 - f))[None, :, None])
    front = np.broadcast_to(S((np.cos(a) + .12) / .24)[None], P.shape[:2])
    W = hand_weights(P.reshape(-1, 3), weights(P.reshape(-1, 3), np.ones(P.shape[0] * P.shape[1])))
    pc.grid(P, q, front, W, sp.get("size", (400, 300)), alpha="cut" if sp.get("cut") else True, puff=sp.get("puff", .004), flip=sg < 0, under=tail(P, True))
    lip(pc, P, W, nu, sg < 0, .25 if sp.get("hug") else 1.0)
    lip(pc, P[::-1], W.reshape(n, nu + 1, -1)[::-1].reshape(len(W), -1), nu, sg > 0)


def bone(n, name):
    w = np.zeros((n, len(NAMES)))
    w[:, NAMES.index(name)] = 1
    return w


def hat(pc, sp):
    """left/right: bordas na foto do alto ate a aba. form: (t, altura, meia largura, frente, costas)."""
    n, nu = sp.get("rows", 40), 56
    t = np.linspace(0, 1, n)
    L, R = along(sp["left"], t), along(sp["right"], t)
    Y, w, zf, zb = at(np.array(sp["form"], float), t)
    a = ring(nu)
    s, c = np.sin(a)[None], np.cos(a)[None]
    P = np.stack([w[:, None] * s, np.broadcast_to(Y[:, None], (n, nu + 1)), ((zf - zb) / 2)[:, None] * c + ((zf + zb) / 2)[:, None]], -1)
    dip = np.array(sp.get("dip", (0, 0)), float)  # a barra desce atras (metros) e nos lados
    P[..., 1] -= (t[:, None] ** 2) * (dip[0] * (1 - c) / 2 + dip[1] * np.abs(s))
    f = (side(a)[None, :, None] + 1) / 2 * .94 + .03
    q = L[:, None] * (1 - f) + R[:, None] * f
    q[..., 1] += np.array(sp.get("sag", 0)) * t[:, None] ** 2 * (4 * f * (1 - f))[..., 0]
    if sp.get("turn"):  # foto de perfil, olhando para a esquerda: a meia largura vira comprimento
        P = np.stack([P[..., 2], P[..., 1], -P[..., 0]], -1)
    front = np.broadcast_to(S((c + .12) / .24), P.shape[:2])
    P = P + np.array([0, 0, sp.get("z", 0.0)])
    pc.grid(P, q, front, bone(n * (nu + 1), "Head"), sp.get("size", (640, 420)), puff=sp.get("puff", .004), under=tail(P))
    lip(pc, P, bone(n * (nu + 1), "Head"), nu, False)
    for e in sp.get("plates", []):
        card(pc, e, "Head")


def headband(pc, sp):
    T, B = np.array(sp["top"], float), np.array(sp["bottom"], float)
    nv, nu = 9, 64
    a = ring(nu)
    t = np.linspace(0, 1, nv)
    x = T[0, 0] + (T[-1, 0] - T[0, 0]) * ((side(a) + 1) / 2 * .96 + .02)
    yt, yb = np.interp(x, T[:, 0], T[:, 1]), np.interp(x, B[:, 0], B[:, 1])
    q = np.stack([np.broadcast_to(x, (nv, nu + 1)), yt + (yb - yt) * t[:, None]], -1)
    th = .003 + .003 * np.sin(np.pi * t)
    Y = sp["Y"][1] + (sp["Y"][0] - sp["Y"][1]) * t[:, None] - .006 * (1 - np.cos(a))
    P = np.stack([(.082 + th)[:, None] * np.sin(a), Y, (.1035 + th)[:, None] * np.cos(a) - .004], -1)
    pc.grid(P, q, np.broadcast_to(S((np.cos(a) + .12) / .24), P.shape[:2]), bone(P.shape[0] * P.shape[1], "Head"), (600, 90), puff=.002)
    for e in sp.get("plates", []):
        card(pc, e, "Head")


def card(pc, e, name):
    """Recorte solto e inflado: poly na foto; at = onde fica o pino; u e v = eixos no espaco, em metros."""
    ph = pc.ph
    p = np.array(e["poly"], float)
    lo, hi = p.min(0) - 3, p.max(0) + 3
    m = ph.mask(e["poly"]) & (ph.a > .5)
    d = nd.distance_transform_edt(m)
    n = e.get("grid", (28, 34))
    X, Y = np.meshgrid(np.linspace(lo[0], hi[0], n[0]), np.linspace(lo[1], hi[1], n[1]))
    d = np.clip(ph.pick(d, X, Y) / e.get("edge", 10), 0, 1)
    thick = e["thick"] * np.sqrt(1 - (1 - d) ** 2)
    U, V = np.array(e["u"], float), np.array(e["v"], float)
    U, V = U / np.linalg.norm(U), V / np.linalg.norm(V)
    N = np.cross(U, V)
    k = e["scale"]
    bend = e.get("bend", 0) * ((Y - e["pin"][1]) * k) ** 2
    P = np.array(e["at"], float) + ((X - e["pin"][0]) * k)[..., None] * U - ((Y - e["pin"][1]) * k)[..., None] * V + (thick + bend)[..., None] * N
    hole = ph.hole
    ph.hole = ~m
    pc.grid(P, np.stack([X, Y], -1), np.ones(X.shape), bone(X.size, name), e.get("size", (200, 240)), wrap=False, puff=.002)
    ph.hole = hole


# manto: altura, meia largura (por cima dos bracos abertos), frente, costas
OVER = np.array([[.40, .40, .20, -.25], [.80, .385, .19, -.24], [1.0, .375, .175, -.235], [1.10, .365, .165, -.235], [1.20, .335, .158, -.225], [1.30, .292, .148, -.195],
                 [1.38, .250, .125, -.160], [1.42, .205, .106, -.146], [1.44, .160, .090, -.130], [1.465, .105, .078, -.112], [1.50, .086, .070, -.104], [1.56, .084, .068, -.102]])


def cape(pc, sp):
    """left/right como no tronco. span: ate que angulo o pano fecha, (altura, angulo) a partir do lado fotografado."""
    L, R = np.array(sp["left"], float), np.array(sp["right"], float)
    ys, Ys = sp["ys"]
    nv, nu = 66, 80
    y = np.linspace(ys[0], ys[-1], nv)
    Y = np.interp(y, ys, Ys)
    xl, xr = np.interp(y, L[:, 1], L[:, 0]), np.interp(y, R[:, 1], R[:, 0])
    hw, zf, zb = at(OVER, Y)
    grow = np.interp(Y, [.7, 1.2, 1.44], [sp.get("flare", 0), 0, 0])
    hw, zf, zb = hw * sp.get("wide", 1) + grow, zf + grow * .4, zb - grow * .8
    rear = -1 if sp.get("rear") else 1
    full = "span" not in sp
    lim = np.full(nv, np.pi) if full else np.interp(Y, *zip(*sorted(sp["span"])))
    g = np.linspace(-1, 1, nu + 1)
    a = lim[:, None] * g[None]
    wave = sp.get("wave", .008) * np.sin(a * sp.get("folds", 11) + 1.0) * S((1.36 - Y) / .4)[:, None]
    s, c = np.sin(a), np.cos(a)
    zc, zr = (zf + zb) / 2, (zf - zb) / 2
    X = (hw[:, None] + wave) * s
    Z = zc[:, None] + (zr[:, None] + wave) * c * rear
    if not full:  # capa so nas costas: as beiras ficam atras dos bracos
        tuck = S((1.38 - Y) / .12)[:, None]
        Z = Z * (1 - tuck) + tuck * (-.10 - (np.abs(zb)[:, None] + wave - .10) * np.clip(c, 0, 1) ** .8)
    P = np.stack([X * rear, np.broadcast_to(Y[:, None], X.shape), Z], -1)
    if full:
        h = side(a)
    else:
        h = side(a) / side(np.minimum(lim, np.pi / 2))[:, None]  # no ombro a foto volta espelhada
    mid = sp.get("mid")
    m = np.full(nv, mid) if mid else (xl + xr) / 2
    x = np.where(h < 0, m[:, None] + (m - xl)[:, None] * h, m[:, None] + (xr - m)[:, None] * h)
    x = m[:, None] + (x - m[:, None]) * .97
    front = np.broadcast_to(S((c + .12) / .24) if full else np.ones_like(c), x.shape)
    W = weights(P.reshape(-1, 3), hang=sp.get("hang", .35))
    pc.grid(P, np.stack([x, np.broadcast_to(y[:, None], x.shape)], -1), front, W, sp.get("size", (860, 620)), wrap=full, alpha="cut" if sp.get("cut", True) else True, puff=.006, flip=rear < 0 and False)
    for e in sp.get("plates", []):
        card(pc, e, "Spine2")


# pe calcado, de perfil: o tubo vai do bico ao cano. (alto z,y) (baixo z,y) meia largura
def shoe(pc, sp, sg):
    """axes: a foto de tres quartos vira projecao (origem e tres eixos em pontos da foto)."""
    top = sp.get("shaft", .16)
    prof = np.array([[.184, .016, .184, .0155, .0006], [.176, .038, .180, .004, .026], [.160, .050, .172, .000, .042], [.130, .062, .140, .000, .050], [.095, .073, .095, .000, .053], [.055, .086, .045, .000, .050],
                     [.025, .100, -.010, .000, .045], [.008, .112, -.060, .000, .044], [.002, .122, -.092, .010, .044], [.000, .132, -.104, .050, .045], [.002, .146, -.103, .095, .047], [.004, .165, -.100, .150, .050]], float)
    if sp.get("curl"):  # bico virado para cima
        prof = np.r_[[[.204, .067, .203, .0665, .0006], [.214, .050, .205, .040, .010], [.204, .034, .206, .012, .020]], prof[1:]]
    d = np.r_[0, np.cumsum(np.hypot(*np.diff((prof[:, :2] + prof[:, 2:4]) / 2, axis=0).T) + .01)]
    q = np.linspace(0, d[-1], 40)
    pr = np.stack([np.interp(q, d, prof[:, i]) for i in range(5)], 1)
    pr = nd.gaussian_filter1d(pr, 1.0, axis=0, mode="nearest")
    pr[0, 4] = .0006
    pr[0, 1] = pr[0, 3] + .0005
    if top != .16:  # cano mais curto ou mais comprido
        k = S((np.arange(40) / 39 - .72) / .28)
        pr[:, 1] += (top - .165) * k
        pr[:, 3] += (top - .150) * k
    fat = sp.get("fat", .004)
    nu = 36
    a = ring(nu)
    s, c = np.sin(a)[None], np.cos(a)[None]
    mz, my = (pr[:, 0] + pr[:, 2]) / 2, (pr[:, 1] + pr[:, 3]) / 2
    vz, vy = (pr[:, 0] - pr[:, 2]) / 2, (pr[:, 1] - pr[:, 3]) / 2
    ln = np.hypot(vz, vy)
    fatt = np.minimum(fat, np.arange(40) * .003)  # o bico fecha
    vz, vy = vz * (ln + fatt) / np.maximum(ln, 1e-5), vy * (ln + fatt) / np.maximum(ln, 1e-5)
    cc = np.sign(c) * np.abs(c) ** .85
    lx = (pr[:, 4] + fatt)[:, None] * np.sign(s) * np.abs(s) ** .8
    lz = mz[:, None] + vz[:, None] * cc
    ly = np.maximum(my[:, None] + vy[:, None] * cc, .001)
    rng = sp.get("range", (0, 40))
    lx, ly, lz = (z[rng[0]:rng[1]] for z in (lx, ly, lz))
    if sp.get("bare"):
        lift = sp["sole"]["high"] - .002
        foot(pc, sg, lx * .90, ly * .93 + lift, lz * .96, nu)
        ly = ly + lift
    img = project(sp["axes"], np.abs(lx), ly, lz)
    pc_shoe(pc, sp, sg, lx, ly, lz, img, nu)
    if sp.get("sole"):
        sole(pc, sp, sg)
    if sp.get("anklet"):
        anklet(pc, sp, sg)


def outward(P):
    """Vira a malha se as normais apontam para dentro."""
    mid = P[:, :-1].mean(1, keepdims=True)
    return ((P - mid) * normals(P, True)).sum() < 0


def anklet(pc, sp, sg):
    """Corda em volta do tornozelo."""
    e = sp["anklet"]
    a = ring(32)
    t = np.linspace(0, 1, 9)
    r = .042 + .006 * np.sin(np.pi * t)
    x0, y0, x1, y1 = e
    P = np.stack([sg * (.168 + r[:, None] * np.sin(a)), np.broadcast_to((.155 - .035 * t)[:, None], (9, 33)), -.045 + (r[:, None] + .004) * np.cos(a)], -1)
    q = np.stack([np.broadcast_to(x0 + (x1 - x0) * (side(a) + 1) / 2, (9, 33)), np.broadcast_to((y0 + (y1 - y0) * t)[:, None], (9, 33))], -1)
    pc.grid(P, q, np.ones((9, 33)), feet_weights(P.reshape(-1, 3)), (200, 60), alpha=False, puff=.003, flip=outward(P))


def foot(pc, sg, lx, ly, lz, nu):
    """Pe descalco das sandalias, com os dedos marcados."""
    P = place(lx, ly, lz, sg)
    h, w = 260, 200
    gy, gx = np.meshgrid(np.linspace(0, 39, h), np.linspace(0, nu, w), indexing="ij")
    X, Y, Z = (nd.map_coordinates(q, [gy, gx], order=1) for q in (lx, ly, lz))
    dark = np.zeros((h, w))
    for edge in (-.016, .000, .014, .026):  # entre um dedo e outro (o dedao fica do lado de dentro)
        dark = np.maximum(dark, np.exp(-((X - edge) / .0016) ** 2) * S((Z - .125) / .012) * S((Y - .03) / .01))
    nail = np.zeros((h, w))
    for mid, z in ((-.027, .163), (-.008, .160), (.007, .152), (.020, .143), (.031, .132)):
        nail = np.maximum(nail, S(1.6 - np.hypot((X - mid) / .005, (Z - z) / .006)) * (Y > .035))
    img = np.array([121, 97, 84.]) * (1 - .55 * dark + .16 * nail)[..., None] * (.7 + .3 * S((Y - .02) / .03))[..., None]
    u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, 40))
    f = outward(P)
    pc.add(P, normals(P, True, f), feet_weights(P.reshape(-1, 3)), np.stack([u, v], -1), quads(40, nu + 1, f), np.dstack([img, np.full((h, w), 255.0)]))


def project(ax, x, y, z):
    o, X, Y, Z = (np.array(v, float) for v in ax)  # origem no calcanhar; x: lado de fora; y: alto; z: bico
    return o + x[..., None] / .05 * X + y[..., None] / .15 * Y + ((z + .10) / .28)[..., None] * Z


HEEL, TOE = np.array([.137, -.09]), np.array([.178, .165])


def place(lx, ly, lz, sg):
    """Do molde para o pe do samurai, um pouco aberto para fora."""
    d = (TOE - HEEL) / np.linalg.norm(TOE - HEEL)
    o = HEEL + d * .09
    t = S((ly - .07) / .06)  # o cano segue o tornozelo
    X = (o[0] + d[0] * lz) * (1 - t) + (np.interp(ly, [.10, .3], [.158, .160]) + d[0] * lz * .3) * t + d[1] * lx
    Z = o[1] + d[1] * lz - d[0] * lx - .012 * t
    return np.stack([X * sg, ly, Z], -1)


def feet_weights(P):
    w = np.zeros((len(P), len(NAMES)))
    toe = S((P[:, 2] - .05) / .06)
    up = S((P[:, 1] - .085) / .055)
    for sg, n in ((1, "Left"), (-1, "Right")):
        on = P[:, 0] * sg > 0
        w[on, NAMES.index(n + "Leg")] = up[on]
        w[on, NAMES.index(n + "Foot")] = ((1 - up) * (1 - toe))[on]
        w[on, NAMES.index(n + "ToeBase")] = ((1 - up) * toe)[on]
    return w


def pc_shoe(pc, sp, sg, lx, ly, lz, img, nu):
    P = place(lx, ly, lz, sg)
    # sola: mais escura embaixo
    sh = .45 + .55 * S(ly / .012)
    if sp.get("strap"):  # so as tiras: o resto do molde some
        hole = pc.ph.hole
        pc.ph.hole = ~pc.ph.mask(sp["strap"])
    pc.grid(P, img, np.ones(P.shape[:2]), feet_weights(P.reshape(-1, 3)), sp.get("size", (320, 420)), alpha=bool(sp.get("strap")), puff=.003, flip=outward(P), shade=sh, under=tail(P, True))
    if sp.get("strap"):
        pc.ph.hole = hole
    else:
        lip(pc, P, feet_weights(P.reshape(-1, 3)), nu, outward(P))


def sole(pc, sp, sg):
    """Sola grossa de sandalia: uma laje com o contorno do pe."""
    e = sp["sole"]
    h = e["high"]
    nu = 48
    a = np.linspace(0, 2 * np.pi, nu + 1)
    z = .040 + .150 * np.sin(a)
    half = np.interp(z, [-.11, -.06, 0, .06, .12, .17, .19], [.030, .044, .043, .050, .056, .046, .03])
    x = half * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .55
    rows = [(0, .0), (.96, .0), (1, .004), (1, h - .004), (.97, h), (0, h + .001)]
    lx = np.stack([x * k for k, _ in rows])
    lz = np.stack([.04 + (z - .04) * k for k, _ in rows])
    ly = np.stack([np.full(nu + 1, y) for _, y in rows])
    top = project(sp["axes"], np.abs(lx), ly, lz)
    rim = np.array(e["rim"], float)
    u = np.linspace(0, 1, nu + 1)
    tt = np.abs((u * 6) % 2 - 1)
    img = top.copy()
    for r, v in ((0, 1), (1, 1), (2, 1), (3, 0)):
        img[r] = rim[0] + (rim[1] - rim[0]) * tt[:, None] + np.array([0, e.get("tall", 14)]) * v
    P = place(lx, ly, lz, sg)
    pc.grid(P, img, np.ones(lx.shape), feet_weights(P.reshape(-1, 3)), (420, 260), alpha=False, puff=0, flip=outward(P))


# ------------------------------------------------------------------ pele

def skin():
    """Bracos e pernas nus: maos e pes do viajante, o resto em tubos da mesma cor."""
    pr = BODY.j["meshes"][0]["primitives"][0]
    g = {k: BODY.acc(v) for k, v in pr["attributes"].items()}
    P, N, U = g["POSITION"].astype(float), g["NORMAL"].astype(float), g["TEXCOORD_0"].astype(float) % 1
    W = np.zeros((len(P), len(NAMES)))
    for i in range(4):
        W[np.arange(len(P)), g["JOINTS_0"][:, i].astype(int)] += g["WEIGHTS_0"][:, i]
    I = BODY.acc(pr["indices"]).reshape(-1, 3).astype(int)
    im = BODY.image(BODY.j["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"]["index"]).convert("RGB")
    a = np.asarray(im).astype(float)
    C = P[I].mean(1)
    u = U[I].mean(1)
    col = nd.gaussian_filter(a, (2, 2, 0))[(u[:, 1] * (a.shape[0] - 1)).astype(int), (u[:, 0] * (a.shape[1] - 1)).astype(int)]
    flesh = (col[:, 0] - col[:, 2] > 12) & (col[:, 0] > 60)
    Q = np.abs(C * [1, 0, 0]) + C * [0, 1, 1]
    d = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
    s = (Q - ELBOW) @ d
    off = np.linalg.norm(Q - ELBOW - np.outer(s, d), axis=1)
    hands = (s > .185) & (Q[:, 0] > .3) & flesh & (off < .085)
    shin = np.interp(C[:, 1], [ANKLE[1], KNEE[1]], [ANKLE[0], KNEE[0]])
    feet = (C[:, 1] < .115) & (np.hypot(Q[:, 0] - shin, C[:, 2] - .03) < .16)
    out = []
    side = 1024
    tex = np.asarray(im.resize((side, side), Image.LANCZOS)).astype(float)
    from cabeca import Hero  # o viajante ja vem no tom dele
    hero = Hero()
    tone = hero.tone
    tall = 512
    rnd = np.random.default_rng(3)
    grain = nd.gaussian_filter(rnd.normal(size=(tall, side)), 1.2) * 5 + nd.gaussian_filter(rnd.normal(size=(tall, side)), 9) * 40
    pores = tone + grain[..., None] * [1, .9, .85]
    for keep, limb in ((hands, "arm"), (feet, "leg")):
        img = np.concatenate([tex, pores])
        parts = [[P, N, U * [1, side / (side + tall)], W, big_isles(I[keep], P)]]
        for sg in (1, -1):
            nu = 24
            an = ring(nu)
            if limb == "arm":
                s_ = np.linspace(-.05, .478, 40)
                r = at(ARM, s_)[0]
                G = tube_arm(s_, r, r, r, nu, sg, "dorso")
                # musculos: deltoide, biceps e o volume do antebraco
                dors = np.cos(an)[None]
                bump = .010 * np.exp(-((s_ - .05) / .05) ** 2)[:, None] * np.clip(dors, 0, 1) + .008 * np.exp(-((s_ - .14) / .05) ** 2)[:, None] * np.clip(-dors, 0, 1) + .006 * np.exp(-((s_ - .30) / .05) ** 2)[:, None] * np.clip(dors, 0, 1)
                G = G + normals(G, True, sg < 0) * bump[..., None]
                w = weights(G.reshape(-1, 3), np.repeat(S((s_ + .01) / .09), nu + 1))
                w = hand_weights(G.reshape(-1, 3), w)
            else:
                Y = np.linspace(.62, .075, 34)
                r = at(LEG, Y)[0]
                ax, az = np.interp(Y, [.098, .464, .9], [.176, .148, .112]), np.interp(Y, [.098, .464, .9], [-.049, -.021, .007])
                calf = .016 * np.exp(-((Y - .31) / .07) ** 2)
                G = np.stack([(ax[:, None] + r[:, None] * np.sin(an)) * sg, np.repeat(Y[:, None], nu + 1, 1), az[:, None] + (r[:, None] + calf[:, None] * np.clip(-np.cos(an), 0, 1)) * np.cos(an)], -1)
                w = weights(G.reshape(-1, 3))
            uv = np.stack(np.meshgrid(np.linspace(.02 if sg > 0 else .52, .46 if sg > 0 else .96, nu + 1), np.linspace((side + 8) / (side + tall), .995, len(G))), -1)
            if limb == "arm":  # a tatuagem e as munhequeiras vem do braco dele
                x0, x1 = (int(v * side) for v in ((.0, .48) if sg > 0 else (.5, .98)))
                gx = (np.arange(x0, x1) / side - uv[0, 0, 0]) / (uv[0, -1, 0] - uv[0, 0, 0]) * nu
                gy = np.linspace(0, len(G) - 1, tall - 8)
                yy, xx = np.meshgrid(gy, np.clip(gx, 0, nu), indexing="ij")
                spot = np.stack([nd.map_coordinates(G[..., c], [yy, xx], order=1) for c in range(3)], -1)
                tree, color = hero.cloud(lambda c: (c[:, 0] * sg > .05) & (c[:, 1] > .9))
                near = tree.query(spot.reshape(-1, 3), k=4)[1]
                img[side + 8:, x0:x1] = color[near].mean(1).reshape(spot.shape)
                img[side:side + 8, x0:x1] = img[side + 8, x0:x1]
            parts.append([G.reshape(-1, 3), normals(G, True, sg < 0).reshape(-1, 3), uv.reshape(-1, 2), w, quads(len(G), nu + 1, sg < 0)])
        n = 0
        acc = [[], [], [], [], []]
        for q in parts:
            used = np.unique(q[4])
            back = np.full(len(q[0]), -1)
            back[used] = np.arange(len(used))
            for z, v in zip(acc, (q[0][used], q[1][used], q[2][used], q[3][used], back[q[4]] + n)):
                z.append(v)
            n += len(used)
        write("pele_" + ("bracos" if limb == "arm" else "pernas"), [[np.concatenate(z) for z in acc]], [img], {"rough": .7, "double": False})
        print("ok: pele", limb, n, "pontos")


def big_isles(I, P):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, weld = np.unique(P.round(4), axis=0, return_inverse=True)
    weld = weld.ravel()
    J = weld[I]
    n = weld.max() + 1
    _, lab = connected_components(coo_matrix((np.ones(len(J) * 2), (np.r_[J[:, 0], J[:, 1]], np.r_[J[:, 1], J[:, 2]])), (n, n)), directed=False)
    size = np.bincount(lab[J[:, 0]], minlength=lab.max() + 1)
    return I[size[lab[J[:, 0]]] > 40]


def main():
    want = sys.argv[1:]
    if not want or "pele" in want:
        skin()
    for code, sp in PIECES.items():
        if want and code not in want:
            continue
        pc = Piece(code, sp)
        if code[0] == "T":
            torso(pc, sp)
            for sg, key in ((-1, "sleeve_l"), (1, "sleeve_r")):
                if key in sp:
                    sleeve(pc, {**sp.get("sleeve", {}), **sp[key], "scale": sp["scale"]}, sg)
        elif code[0] == "P":
            leg(pc, sp, -1)
            leg(pc, sp, 1)
        elif code[0] == "C":
            belt(pc, sp)
        elif code[0] == "H" and "form" in sp:
            hat(pc, sp)
        elif code[0] == "H":
            headband(pc, sp)
        elif code == "M06":
            torso(pc, sp)
            for sg, key in ((1, "sleeve_l"), (-1, "sleeve_r")):
                sleeve(pc, {**sp["sleeve"], **sp[key], "scale": sp["scale"], "rear": True}, sg)
        elif code[0] == "M":
            cape(pc, sp)
        elif code[0] == "S":
            for sg in (1, -1):
                shoe(pc, sp, sg)
        else:
            cuff(pc, sp, -1)
            cuff(pc, sp, 1)
        pc.save(sp["id"], sp)
        if sp.get("hand"):  # pano das luvas: ladrilho sem emenda
            t = pc.ph.weave * pc.ph.plain
            t = np.concatenate([t, t[::-1]])
            t = np.concatenate([t, t[:, ::-1]], 1)
            Image.fromarray(np.clip(t, 0, 255).astype("uint8")).resize((128, 128), Image.LANCZOS).save(os.path.join(OUT, sp["id"] + "_mao.webp"), quality=92)


if __name__ == "__main__":
    main()
