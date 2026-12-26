"""Tres premios de pano do Livro dos Procurados, a partir de pecas da loja (que nao mudam):
no_cais (C01), fita_rubra (C03) e capa_portao (M03). So cor e comprimento.
Uso: python tools/procurados/premios.py   (precisa de numpy e pillow)"""
import colorsys, io, json, struct
import numpy as np
from PIL import Image

DIR = "assets/characters/pecas/"


def load(name):
    b = open(DIR + name + ".glb", "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def view(j, blob, i):
    v = j["bufferViews"][i]
    o = v.get("byteOffset", 0)
    return blob[o:o + v["byteLength"]]


def array(j, blob, i, width):
    a = j["accessors"][i]
    o = j["bufferViews"][a["bufferView"]].get("byteOffset", 0) + a.get("byteOffset", 0)
    return np.frombuffer(blob, "<f4", a["count"] * width, o).reshape(-1, width).copy(), o


def save(name, j, blob, img, pos=None):
    blob = bytearray(blob)
    if pos is not None:
        p, o, i = pos
        blob[o:o + p.nbytes] = p.astype("<f4").tobytes()
        j["accessors"][i]["min"] = [float(x) for x in p.min(0)]
        j["accessors"][i]["max"] = [float(x) for x in p.max(0)]
    out = io.BytesIO()
    img.save(out, "PNG", optimize=True)
    png = out.getvalue()
    k = j["images"][0]["bufferView"]
    parts, at = [], 0
    for i, v in enumerate(j["bufferViews"]):
        o = v.get("byteOffset", 0)
        data = png if i == k else bytes(blob[o:o + v["byteLength"]])
        v["byteOffset"], v["byteLength"] = at, len(data)
        data += b"\0" * (-len(data) % 4)
        parts.append(data)
        at += len(data)
    body = b"".join(parts)
    j["buffers"][0]["byteLength"] = len(body)
    head = json.dumps(j, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    with open(DIR + name + ".glb", "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(body)))
        f.write(struct.pack("<I4s", len(head), b"JSON") + head)
        f.write(struct.pack("<I4s", len(body), b"BIN\0") + body)
    print(name, 28 + len(head) + len(body))


def dye(img, rule):
    """rule(h, s, v) -> h, s, v, tudo em vetores."""
    im = img.convert("RGBA")
    a = np.asarray(im).astype(float) / 255
    hsv = np.asarray(im.convert("RGB").convert("HSV")).astype(float) / 255
    h, s, v = rule(hsv[..., 0], hsv[..., 1], hsv[..., 2])
    c = np.stack([h % 1.0, np.clip(s, 0, 1), np.clip(v, 0, 1)], -1)
    rgb = np.asarray(Image.fromarray((c * 255).astype("uint8"), "HSV").convert("RGB"))
    return Image.fromarray(np.dstack([rgb, (a[..., 3] * 255).astype("uint8")]), "RGBA")


def parts(name):
    j, blob = load(name)
    img = Image.open(io.BytesIO(view(j, blob, j["images"][0]["bufferView"])))
    at = j["meshes"][0]["primitives"][0]["attributes"]
    p, o = array(j, blob, at["POSITION"], 3)
    uv, _ = array(j, blob, at["TEXCOORD_0"], 2)
    return j, blob, img, p, o, uv, at["POSITION"]


def blend(k, a, b):
    return a * (1 - k) + b * k


# Nó do Cais: pano indigo, corda com fio de cobre
j, blob, img, p, o, uv, i = parts("no_marinheiro")
def cais(h, s, v):
    rope = np.clip((v - .38) / .2, 0, 1) * ((h < .2) | (h > .9))
    strand = .5 + .5 * np.sin(np.add.outer(np.arange(h.shape[0]), np.arange(h.shape[1])) * .55)
    return blend(rope, .635, .052), blend(rope, .72, .5 + .28 * strand), blend(rope, v * 1.1 + .03, v * (.62 + .2 * (1 - strand)))
save("no_cais", j, blob, dye(img, cais))

# Fita Rubra: escarlate, uma ponta comprida e outra curta
j, blob, img, p, o, uv, i = parts("faixa_luta")
def rubra(h, s, v):
    trim = np.clip((s - .5) / .2, 0, 1) * (v > .3)
    return np.full_like(h, .995), blend(trim, .86, .75), blend(trim, np.clip(v * 1.9 + .12, 0, .62), v * .4)
flap = (uv[:, 1] < .47) & (uv[:, 0] < .36)
top = p[flap, 1].max()
for left, k in ((True, 1.55), (False, .72)):
    m = flap & ((uv[:, 0] < .172) == left)
    p[m, 1] = top - (top - p[m, 1]) * k
save("fita_rubra", j, blob, dye(img, rubra), (p, o, i))

# Meia-capa do Portao: azul, mais curta, bronze no lugar do ouro
j, blob, img, p, o, uv, i = parts("meia_capa")
def portao(h, s, v):
    metal = ((h > .04) & (h < .2) & (v > .3)).astype(float)
    return blend(metal, .6, .075), blend(metal, s * .8, .6), blend(metal, v * .95, v * .72)
low = 1.36
m = p[:, 1] < low
p[m, 1] = low - (low - p[m, 1]) * .66
save("capa_portao", j, blob, dye(img, portao), (p, o, i))
