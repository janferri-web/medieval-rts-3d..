"""Prepara os cavalos do Tripo para o jogo.

Uso: python3 tools/cavalos/preparar.py <pasta com cavalo_X.glb> <saida>
- diminui as texturas de normal e de rugosidade (celular);
- iguala os ossos das pernas dos quatro modelos e refaz os pesos delas;
- pinta, para cada cavalo, uma mascara no mesmo UV:
  R = pelo que muda de cor, G = crina, cauda e pernas escuras,
  B = altura das marcas brancas (meias nas patas, estrela na testa),
  A = manchas do malhado (255 = sem, 128 = mancha).
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

M = 1024


def read(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    g = json.loads(b[20:20 + n])
    return g, bytearray(b[20 + n + 8:])


def acc(g, d, i):
    a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]
    ty = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a["componentType"]]
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    off = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    st = v.get("byteStride", 0) or n * ty().nbytes
    raw = np.frombuffer(bytes(d[off:off + st * (a["count"] - 1) + n * ty().nbytes]), np.uint8)
    idx = np.arange(a["count"])[:, None] * st + np.arange(n * ty().nbytes)[None]
    return raw[idx].copy().view(ty).reshape(a["count"], n)


def image(g, d, i):
    v = g["bufferViews"][g["images"][i]["bufferView"]]; o = v.get("byteOffset", 0)
    return Image.open(io.BytesIO(bytes(d[o:o + v["byteLength"]])))


def bake(uv, tri, vals):
    """Interpola valores por vertice em cada texel."""
    out = np.zeros((M, M, vals.shape[1]), np.float32); hit = np.zeros((M, M), bool)
    p = uv * M - .5
    # triangulos esticados no UV (defeito do modelo) cobrem os outros: pinta-os
    # primeiro, do mais esticado ao mais certo
    U = p[tri]; V3 = vals[tri][:, :, :3]
    E1 = U[:, 1] - U[:, 0]; E2 = U[:, 2] - U[:, 0]; au = np.abs(E1[:, 0] * E2[:, 1] - E1[:, 1] * E2[:, 0]); a3 = np.linalg.norm(np.cross(V3[:, 1] - V3[:, 0], V3[:, 2] - V3[:, 0]), axis=1)
    for t in tri[np.argsort(-au / np.maximum(a3, 1e-9))]:
        a, b, c = p[t]
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, M - 1), min(y1, M - 1)
        if x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < .4: continue  # triangulo sem area no UV
        w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den
        w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den
        w2 = 1 - w0 - w1
        k = (w0 > -.35) & (w1 > -.35) & (w2 > -.35)
        if not k.any(): continue
        v = w0[k][:, None] * vals[t[0]] + w1[k][:, None] * vals[t[1]] + w2[k][:, None] * vals[t[2]]
        out[Y[k], X[k]] = v; hit[Y[k], X[k]] = True
    return out, hit


def put(g, d, i, arr):
    a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]
    off = v.get("byteOffset", 0) + a.get("byteOffset", 0); st = v.get("byteStride", 0) or arr.itemsize * arr.shape[1]
    raw = np.frombuffer(arr.tobytes(), np.uint8).reshape(len(arr), -1)
    for k in range(len(arr)): d[off + k * st:off + k * st + raw.shape[1]] = raw[k].tobytes()


def fix_rig(kind, g, d):
    """Deixa os quatro esqueletos iguais e refaz os pesos das pernas.

    No selvagem e no amaldicoado os ossos da frente vem um degrau acima (cotovelo,
    joelho, boleto); aqui passam a ser joelho, boleto e casco, como no de guerra.
    Abaixo do cotovelo e do jarrete, o peso sai da posicao ao longo do osso.
    """
    q = g["meshes"][0]["primitives"][0]; at = q["attributes"]; skin = g["skins"][0]
    pos = acc(g, d, at["POSITION"]); J = acc(g, d, at["JOINTS_0"]); W = acc(g, d, at["WEIGHTS_0"])
    tri = acc(g, d, q["indices"]).reshape(-1, 3).astype(int); n = len(pos)
    names = [g["nodes"][k]["name"] for k in skin["joints"]]; B = len(names); ix = {b: i for i, b in enumerate(names)}
    ibm = acc(g, d, skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(np.float64)
    G = np.linalg.inv(ibm)
    F = np.zeros((n, B), np.float32)
    for i in range(4): np.add.at(F, (np.arange(n), J[:, i].astype(int)), W[:, i])
    if G[ix["Foreleg_L_Lower"], 1, 3] > .7:
        for s in "LR":
            u, l, p, h = [ix[b.format(s)] for b in ("Foreleg_{}_Upper", "Foreleg_{}_Lower", "Foreleg_{}_Pastern", "Forehoof_{}")]
            knee, fet = G[p, :3, 3].copy(), G[h, :3, 3].copy()
            G[l, :3, 3] = knee; G[p, :3, 3] = fet; G[h, :3, 3] = [fet[0], .085, fet[2] + .045]
            F[:, u] += F[:, l]; F[:, l] = 0
            for c, par in ((l, u), (p, l), (h, p)):
                nd = g["nodes"][skin["joints"][c]]; m = np.linalg.inv(G[par]) @ G[c]
                nd.pop("matrix", None); nd["translation"] = [float(v) for v in m[:3, 3]]; nd["rotation"] = quat(m[:3, :3]); nd["scale"] = [1, 1, 1]
        put(g, d, skin["inverseBindMatrices"], np.linalg.inv(G).transpose(0, 2, 1).reshape(-1, 16).astype(np.float32))
    x, y, z = pos.T
    tail = np.array([b.startswith("Tail") for b in names]); limb = np.array(["leg_" in b or "hoof_" in b for b in names])
    hair = F[:, tail].sum(1) > .05
    hair &= np.abs(x) < {"guerra": .112, "blindado": .15}.get(kind, 9)
    hair &= (z < {"blindado": -.80}.get(kind, 9)) | (y > 1.0)
    F[np.ix_(hair & (y < 1.0), limb)] = 0; F[np.ix_(~hair, tail)] = 0
    for fore in (True, False):
        for s, sg in (("L", 1), ("R", -1)):
            a = "Fore" if fore else "Hind"
            ch = [ix[f"{a}leg_{s}_Upper"], ix[f"{a}leg_{s}_Lower"], ix[f"{a}leg_{s}_Pastern"], ix[f"{a}hoof_{s}"]]
            p = G[ch, :3, 3]; end = p[3] + [0, -.08, .03]; pts = np.vstack([p, end])
            top = (p[1][1] + .24, p[1][1] + .42) if fore else (p[1][1] - .02, p[1][1] + .14)
            own = ~hair & (x * sg > 0) & ((z > 0) == fore) & (y < top[1])
            w = []
            for k, b in ((1, .06), (2, .045 if fore else .06), (3, .025 if fore else .04)):
                u = pts[k] - pts[k - 1]; v = pts[k + 1] - pts[k]; m = u / np.linalg.norm(u) + v / np.linalg.norm(v); m /= np.linalg.norm(m)
                w.append(step(-b, b, (pos[own] - pts[k]) @ m))
            N = np.zeros((own.sum(), B), np.float32)
            N[:, ch[0]] = 1 - w[0]; N[:, ch[1]] = w[0] * (1 - w[1]); N[:, ch[2]] = w[0] * w[1] * (1 - w[2]); N[:, ch[3]] = w[0] * w[1] * w[2]
            # so o que esta em volta do osso: a barriga e o estribo ficam com o tronco
            axis = np.interp(-y[own], -pts[:4, 1], pts[:4, 2]); far = np.abs(z[own] - axis)
            up = step(p[1][1] + (.12 if fore else -.1), p[1][1] + (.2 if fore else .0), y[own])
            keep = up * np.maximum(step(.10, .17, far), step(.07, .02, np.abs(x[own])))
            k = np.maximum(step(top[0], top[1], y[own]), keep)[:, None]; old = F[own] / np.maximum(F[own].sum(1, keepdims=True), 1e-6)
            F[own] = old * k + N * (1 - k)
    # embaixo do rabo, no meio: fica com a bacia (senao cada perna puxa um pedaco)
    c = (step(.10, .04, np.abs(x)) * step(-.5, -.6, z) * step(.72, .8, y) * step(1.35, 1.25, y) * ~hair)[:, None]
    F = F / np.maximum(F.sum(1, keepdims=True), 1e-6) * (1 - c); F[:, ix["Pelvis"]] += c[:, 0]
    # a malha veio colada onde o rabo encosta na perna: solta (some o triangulo)
    h3 = hair[tri]; glued = h3.any(1) & ~h3.all(1) & (y[tri].max(1) < 1.05)
    tri[glued] = tri[glued][:, :1]
    put(g, d, q["indices"], tri.reshape(-1, 1).astype({5123: np.uint16, 5125: np.uint32}[g["accessors"][q["indices"]]["componentType"]]))
    # suaviza entre vizinhos (pontos soldados pela posicao); pelo da cauda a parte
    _, w = np.unique(np.round(pos, 4), axis=0, return_inverse=True); w = w.ravel(); m = w.max() + 1
    A = np.zeros((m, B), np.float32); np.add.at(A, w, F); A /= np.maximum(A.sum(1, keepdims=True), 1e-6)
    T = np.zeros(m, bool); T[w[hair]] = True
    e = np.unique(np.sort(np.concatenate([w[tri[:, [0, 1]]], w[tri[:, [1, 2]]], w[tri[:, [2, 0]]]]), 1), axis=0); e = e[(e[:, 0] != e[:, 1]) & (T[e[:, 0]] == T[e[:, 1]])]
    for _ in range(4):
        N = np.zeros_like(A); c = np.zeros((m, 1), np.float32)
        np.add.at(N, e[:, 0], A[e[:, 1]]); np.add.at(N, e[:, 1], A[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1)
        A = np.where(c > 0, A * .5 + N / np.maximum(c, 1) * .5, A)
    F = A[w]; bad = F.sum(1) < .01
    if bad.any(): print("  pontos sem peso:", bad.sum()); F[bad, ix["Pelvis"]] = 1
    o = np.argsort(-F, 1)[:, :4]; V = np.take_along_axis(F, o, 1); V /= V.sum(1, keepdims=True)
    put(g, d, at["JOINTS_0"], o.astype(J.dtype)); put(g, d, at["WEIGHTS_0"], V.astype(np.float32))


def quat(m):
    w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2; x = np.sqrt(max(0, 1 + m[0, 0] - m[1, 1] - m[2, 2])) / 2
    y = np.sqrt(max(0, 1 - m[0, 0] + m[1, 1] - m[2, 2])) / 2; z = np.sqrt(max(0, 1 - m[0, 0] - m[1, 1] + m[2, 2])) / 2
    return [float(np.copysign(x, m[2, 1] - m[1, 2])), float(np.copysign(y, m[0, 2] - m[2, 0])), float(np.copysign(z, m[1, 0] - m[0, 1])), float(w)]


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def noise3(p, f, seed):
    rng = np.random.default_rng(seed); G = rng.random((32, 32, 32)).astype(np.float32)
    q = p * f + 16; i = np.floor(q).astype(int); r = q - i; r = r * r * (3 - 2 * r); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = np.where(a, r[..., 0], 1 - r[..., 0]) * np.where(b, r[..., 1], 1 - r[..., 1]) * np.where(c, r[..., 2], 1 - r[..., 2])
                o = o + w * G[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32]
    return o


def soft(m, r):
    return np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


def clean(m, n=5):
    im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.MedianFilter(n)), np.float32) / 255


def masks(kind, g, d):
    q = g["meshes"][0]["primitives"][0]; at = q["attributes"]
    pos = acc(g, d, at["POSITION"]); uv = acc(g, d, at["TEXCOORD_0"]); tri = acc(g, d, q["indices"]).reshape(-1, 3).astype(int)
    J = acc(g, d, at["JOINTS_0"]).astype(int); W = acc(g, d, at["WEIGHTS_0"]).astype(np.float32)
    names = [g["nodes"][j]["name"] for j in g["skins"][0]["joints"]]
    part = lambda f: (W * np.array([f(n) for n in names], np.float32)[J]).sum(1)
    tail = part(lambda n: n.startswith("Tail")); low = part(lambda n: "Lower" in n or "Pastern" in n or "hoof" in n)
    leg = part(lambda n: "leg" in n or "hoof" in n); head = part(lambda n: n in ("Head", "Jaw")); neck = part(lambda n: n.startswith("Neck"))
    V, hit = bake(uv, tri, np.concatenate([pos, np.stack([tail, low, leg, head, neck], 1)], 1))
    P = V[..., :3]; tail, low, leg, head, neck = [V[..., 3 + i] for i in range(5)]
    mat = g["materials"][0]["pbrMetallicRoughness"]
    tex = lambda i: np.asarray(image(g, d, g["textures"][i]["source"]).convert("RGB").resize((M, M), Image.LANCZOS), np.float32) / 255
    C = tex(mat["baseColorTexture"]["index"])
    lum = C @ np.array([.3, .59, .11], np.float32); mx = C.max(-1); mn = C.min(-1); sat = (mx - mn) / np.maximum(mx, .02)
    warm = C[..., 0] - C[..., 2]
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    hoof = step(.13, .09, y)
    tail = step(.45, .6, tail)
    return dict(P=P, C=C, lum=lum, sat=sat, warm=warm, x=x, y=y, z=z, hoof=hoof, tail=tail, low=low, leg=leg, head=head, neck=neck, hit=hit)


def classify(kind, v):
    lum, sat, warm, x, y, z, leg, low, head, neck, tail = [v[k] for k in "lum sat warm x y z leg low head neck tail".split()]
    legs = step(.35, .6, leg) * step(1.0, .85, y)
    if kind == "selvagem":
        hide = step(.30, .18, clean(sat)) * step(.16, .3, clean(lum))
        dark = step(.3, .2, clean(lum)) * np.maximum(step(.3, .6, neck), step(1.72, 1.78, y) * step(.05, .3, head)) + step(.3, .2, clean(lum)) * step(1.5, 1.55, y) * step(.14, .1, np.abs(x)) * step(.16, .2, z) * step(.3, .15, clean(sat)) + legs * step(.42, .28, soft(lum, 4))
        coat = np.maximum(hide, legs)
    elif kind == "amaldicoado":
        iron = step(.27, .285, np.abs(x)) * step(-.02, 0, z) * step(.28, .26, z) * step(.87, .88, y) * step(1.12, 1.08, y)
        coat = np.maximum(step(.24, .36, clean(lum)) * (1 - iron), legs); dark = np.zeros_like(lum)
    elif kind == "blindado":
        coat = np.maximum(step(.07, .13, clean(warm)) * step(.42, .56, clean(sat)), legs)
        dark = legs * step(.32, .2, soft(lum, 4))
    else:
        # contorno da manta e da sela visto de lado (z, y), medido no modelo
        outline = [(.385, 1.54), (.425, 1.45), (.468, 1.25), (.47, 1.2), (.425, 1.105), (.35, 1.075), (.2, 1.05), (.1, 1.055), (-.03, 1.08),
            (-.155, 1.085), (-.172, 1.1), (-.192, 1.4), (-.188, 1.48), (-.18, 1.72), (.34, 1.72), (.345, 1.54)]
        im = Image.new("L", (1200, 1200)); ImageDraw.Draw(im).polygon([((a + .6) * 800, (2.0 - b) * 800) for a, b in outline], fill=255)
        im = np.asarray(im.filter(ImageFilter.GaussianBlur(3)), np.float32) / 255
        saddle = im[np.clip(((2.0 - y) * 800).astype(int), 0, 1199), np.clip(((z + .6) * 800).astype(int), 0, 1199)]
        iron = step(.262, .275, np.abs(x)) * step(.235, .25, z) * step(.41, .4, z) * step(.84, .85, y) * step(1.12, 1.08, y)
        belt = step(.05, .04, np.abs(y - (1.32 + (.6 - z) * .65))) * step(.42, .43, z) * step(.80, .78, z) * step(.1, .16, np.abs(x)) * (1 - low)
        saddle = np.maximum(np.maximum(saddle, iron), belt)
        coat = np.maximum(1 - saddle, legs); dark = np.zeros_like(lum)
    dark = np.clip(np.maximum(dark, tail), 0, 1)
    coat = np.clip(coat, 0, 1) * (1 - v["hoof"]) * (1 - dark)
    dark = dark * (1 - v["hoof"])
    n = noise3(v["P"], 9.0, 3)
    sock = np.clip(1 - (y - .1) / .75, 0, 1) * step(.3, .6, low)  # 1 no casco, 0 no joelho
    # estrela e faixa: frente da cara, no meio
    top = head * step(.055, .03, np.abs(x) + (n - .5) * .02) * step(-.2, .1, -np.abs(x) + .1)
    face = v["face"] * top
    mark = np.where(sock > 0, sock, 0) * .5 + face
    p = noise3(v["P"], 2.3, 11) * .75 + noise3(v["P"], 6.0, 5) * .25
    patch = step(.5, .54, p) * step(1.25, 1.05, y + head * 9)
    patch = np.maximum(patch, step(.5, .54, p) * step(.4, .2, head))
    m = np.stack([coat, dark, mark, 1 - .5 * patch], -1)  # alfa nunca 0: o importador mexeria no RGB
    return m


def fill(m, hit):
    """Estende as bordas para o UV nao mostrar emenda."""
    im = m.copy(); h = hit.copy()
    for _ in range(6):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            r = np.roll(np.roll(im, dx, 1), dy, 0); rh = np.roll(np.roll(h, dx, 1), dy, 0); k = rh & ~h
            im[k] = r[k]; h[k] = True
    im[~h] = 0
    return im


def write(g, d, path):
    """Regrava o GLB com normal e rugosidade menores, em JPG."""
    mat = g["materials"][0]; keep = {g["textures"][mat["pbrMetallicRoughness"]["baseColorTexture"]["index"]]["source"]: 2048}
    new = bytearray()
    size = {}
    for i in range(len(g["images"])):
        im = image(g, d, i).convert("RGB"); s = min(im.width, keep.get(i, 1024))
        f = io.BytesIO(); im.resize((s, s), Image.LANCZOS).save(f, "JPEG", quality=90); size[g["images"][i]["bufferView"]] = f.getvalue(); g["images"][i]["mimeType"] = "image/jpeg"
    names = {mat["pbrMetallicRoughness"]["baseColorTexture"]["index"]: "cor", mat["normalTexture"]["index"]: "normal", mat["pbrMetallicRoughness"]["metallicRoughnessTexture"]["index"]: "rm"}
    if "emissiveTexture" in mat: names[mat["emissiveTexture"]["index"]] = "brilho"
    for t, n in names.items(): g["images"][g["textures"][t]["source"]]["name"] = n
    mat["name"] = "Cavalo"
    for i, v in enumerate(g["bufferViews"]):
        o = v.get("byteOffset", 0); raw = size.get(i, bytes(d[o:o + v["byteLength"]]))
        while len(new) % 4: new.append(0)
        v["byteOffset"] = len(new); v["byteLength"] = len(raw); new += raw
    while len(new) % 4: new.append(0)
    g["buffers"] = [{"byteLength": len(new)}]
    j = json.dumps(g, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(j) + 8 + len(new)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(new), b"BIN\0") + new)


def main():
    src, out = sys.argv[1:3]
    for kind in (sys.argv[3:] or ["guerra", "blindado", "selvagem", "amaldicoado"]):
        g, d = read(os.path.join(src, kind, f"cavalo_{kind}.glb"))
        fix_rig(kind, g, d)
        v = masks(kind, g, d)
        # frente da cara: normal geometrica aproximada pela posicao ao longo da cabeca
        hn = [n for n in g["nodes"] if n.get("name") == "Head"][0]
        H = v["head"] > .5; Y, Z = v["y"], v["z"]
        lo, hi = Z[H].min(), Z[H].max(); face = np.zeros_like(Y)
        bins = np.clip(((v["y"] - Y[H].min()) / (Y[H].max() - Y[H].min()) * 40).astype(int), 0, 39)
        for b in range(8, 34):
            k = H & (bins == b)
            if k.sum() > 20:
                front = np.percentile(Z[k], 97); face[k] = step(front - .06, front - .035, Z[k])
        v["face"] = face
        m = fill(classify(kind, v), v["hit"])
        Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8), "RGBA").save(os.path.join(out, f"{kind}_mascara.png"), optimize=True)
        write(g, d, os.path.join(out, f"{kind}.glb"))
        cor = np.asarray(image(*read(os.path.join(src, kind, f"cavalo_{kind}.glb")), g["textures"][g["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"]["index"]]["source"]).convert("RGB").resize((M, M)), np.float32) / 255
        lin = (cor ** 2.2) @ np.array([.3, .59, .11])
        print("  luz media do pelo %.4f, da crina %.4f" % (lin[m[..., 0] > .7].mean(), lin[m[..., 1] > .7].mean()))
        print(kind, os.path.getsize(os.path.join(out, f"{kind}.glb")) // 1024, "KB")


if __name__ == "__main__":
    main()
