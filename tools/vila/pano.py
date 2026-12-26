"""Mascara do pano: diz, no atlas da plateia, o que e a roupa principal de cada
figura (branco) e o que nao muda de cor: rosto, maos, cabelo e couro (preto).
Uso: python3 tools/vila/pano.py   (grava assets/vila/pano.png)"""
import json
import struct

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

LOOKS = ["artesa", "carregador", "mercadora", "pescador", "guarda", "camponesa", "moleiro", "viuva", "ferreiro", "menina", "monge", "taverneiro"]


def heads(look):
    """Triangulos do atlas que ficam na cabeca (cabelo e gorro nao mudam de cor)."""
    raw = open("assets/torneio/plateia/plateia_%s.glb" % look, "rb").read()
    n = struct.unpack("<I", raw[12:16])[0]
    g, blob = json.loads(raw[20:20 + n]), raw[28 + n:]

    def read(i):
        a = g["accessors"][i]
        v = g["bufferViews"][a["bufferView"]]
        t = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[a["componentType"]]
        k = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        at = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        step = v.get("byteStride", 0) or np.dtype(t).itemsize * k
        return np.stack([np.frombuffer(blob, t, k, at + j * step) for j in range(a["count"])])

    p = g["meshes"][0]["primitives"][0]
    uv, bone, w = (read(p["attributes"][x]) for x in ("TEXCOORD_0", "JOINTS_0", "WEIGHTS_0"))
    top = bone[np.arange(len(bone)), w.argmax(1)]
    names = [g["nodes"][j]["name"] for j in g["skins"][0]["joints"]]
    head = np.array([names[b].endswith(":Head") for b in top])
    tri = read(p["indices"]).reshape(-1, 3)
    return uv[tri[head[tri].any(1)]] * 1024

# matiz (r, g sobre a soma) do pano de cada celula do atlas, 4 x 3
CLOTH = [(.522, .255), (.369, .342), (.397, .230), (.216, .330), (.320, .320), (.433, .370),
         (.351, .335), (.294, .277), (.532, .248), (.225, .368), (.457, .321), (.360, .335)]
im = np.asarray(Image.open("assets/torneio/plateia/atlas.png").convert("RGB")).astype(float) / 255
q = im ** 1.1
hue = (q / (q.sum(-1, keepdims=True) + .02))[..., :2]
out = np.zeros((1024, 1024))
for i, c in enumerate(CLOTH):
    y, x = i // 4 * 340, i % 4 * 256
    d = np.linalg.norm(hue[y:y + 340, x:x + 256] - np.array(c), axis=-1)
    out[y:y + 340, x:x + 256] = 1 - np.clip((d - .03) / .025, 0, 1)
im = Image.fromarray((out * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))
pen = ImageDraw.Draw(im)
for look in LOOKS:
    for t in heads(look):
        pen.polygon([tuple(p) for p in t], fill=0, outline=0, width=3)
im.resize((512, 512), Image.BOX).save("assets/vila/pano.png", optimize=True)
