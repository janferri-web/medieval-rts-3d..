"""Leitura de GLB, usada por vestir.py e pecas.py."""
import io
import json
import os
import struct

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(HERE, "..", "..")
BASE = os.path.join(REPO, "assets/characters/samurai/samurai.glb")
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
