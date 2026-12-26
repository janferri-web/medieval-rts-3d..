"""Diminui as faces dos personagens sem mexer em vertice, peso, osso nem textura: so
a lista de faces muda (os vertices que sobram saem do arquivo). O samurai nao entra.
Uso, na raiz: python tools/leve/corpos.py saida arquivo.glb:faces [...]
Os originais ficam no historico do git (commit 730109d)."""
import json
import struct
import sys

import numpy as np
import meshoptimizer as mo
import ctypes as c
from meshoptimizer._loader import lib

F, U, Z = c.POINTER(c.c_float), c.POINTER(c.c_uint), c.c_size_t  # a biblioteca nao declara estes tipos
lib.meshopt_simplifyWithAttributes.argtypes = [U, U, Z, F, Z, Z, F, Z, F, Z, c.POINTER(c.c_ubyte), Z, c.c_float, c.c_uint, F]
lib.meshopt_simplifyWithAttributes.restype = Z

SIZE = {5121: 1, 5123: 2, 5125: 4, 5126: 4}
KIND = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def slim(path, out, want):
    d = open(path, "rb").read()
    n = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20:20 + n])
    blob = d[28 + n:]

    def read(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        w = WIDE[a["type"]]
        o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        s = v.get("byteStride", 0)
        k = KIND[a["componentType"]]
        if s and s != w * SIZE[a["componentType"]]:
            raw = np.frombuffer(blob, np.uint8, s * (a["count"] - 1) + w * SIZE[a["componentType"]], o)
            return np.stack([raw[i * s:i * s + w * SIZE[a["componentType"]]] for i in range(a["count"])]).copy().view(k)
        return np.frombuffer(blob, k, a["count"] * w, o).reshape(-1, w).copy()
    p = j["meshes"][0]["primitives"][0]
    old = read(p["indices"]).reshape(-1).astype(np.uint32)
    if len(old) // 3 <= want:
        return
    at = {k: read(i) for k, i in p["attributes"].items()}
    pos = np.ascontiguousarray(at["POSITION"].astype(np.float32))
    # rosto e maos pesam mais: a normal e a textura entram na conta do erro
    extra = np.ascontiguousarray(np.hstack([at["NORMAL"], at["TEXCOORD_0"]]).astype(np.float32))
    dst = np.zeros_like(old)
    err = np.zeros(1, np.float32)
    k = mo.simplify_with_attributes(dst, old, pos, extra, np.array([.6, .6, .6, .4, .4], np.float32), target_index_count=want * 3, target_error=.05, result_error=err)
    new = dst[:k]
    used, new = np.unique(new, return_inverse=True)
    swap = {p["indices"]: new.reshape(-1, 1).astype(np.uint32)}
    for name, i in p["attributes"].items():
        swap[i] = at[name][used]
    body, views, back = bytearray(), [], {}
    imgs = {im["bufferView"] for im in j.get("images", [])}
    for i, a in enumerate(j["accessors"]):
        v = swap.get(i, read(i))
        while len(body) % 4:
            body.append(0)
        views.append({"buffer": 0, "byteOffset": len(body), "byteLength": v.nbytes})
        body += v.tobytes()
        a["bufferView"], a["count"] = len(views) - 1, (v.size if a["type"] == "SCALAR" else len(v))
        a.pop("byteOffset", None)
        if i == p["indices"]:
            a["componentType"] = 5125
        if "min" in a and i in swap:
            a["min"], a["max"] = v.min(0).tolist(), v.max(0).tolist()
    for b in sorted(imgs):
        v = j["bufferViews"][b]
        while len(body) % 4:
            body.append(0)
        back[b] = len(views)
        views.append({"buffer": 0, "byteOffset": len(body), "byteLength": v["byteLength"]})
        o = v.get("byteOffset", 0)
        body += blob[o:o + v["byteLength"]]
    for im in j.get("images", []):
        im["bufferView"] = back[im["bufferView"]]
    while len(body) % 4:
        body.append(0)
    j["bufferViews"], j["buffers"] = views, [{"byteLength": len(body)}]
    head = json.dumps(j, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    open(out, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(body)) + struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(body), b"BIN\0") + bytes(body))
    print("%-28s %6d -> %6d faces, erro %.4f" % (path.split("/")[-1], len(old) // 3, k // 3, err[0]))


for a in sys.argv[2:]:
    f, want = a.rsplit(":", 1)
    slim(f, sys.argv[1] + "/" + f.split("/")[-1], int(want))
