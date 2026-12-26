"""Junta as 12 figuras da plateia (feitas por gente.py) num atlas de 1024 e grava
cada uma com o esqueleto do seu corpo. Uso: plateia.py pasta_npz pasta_saida [com]
com = poe a textura dentro de cada glb, so para conferir."""
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from malha import Glb, save  # noqa: E402

LOOKS = ["artesa", "carregador", "mercadora", "pescador", "guarda", "camponesa", "moleiro", "viuva", "ferreiro", "menina", "monge", "taverneiro"]
src, out = sys.argv[1:3]
atlas = np.zeros((1024, 1024, 3), np.float32)
people = []
for i, who in enumerate(LOOKS):
    d = np.load(src + "/plateia_%s.npz" % who)
    x, y = i % 4 * 256, i // 4 * 340
    atlas[y:y + 340, x:x + 256] = d["im"]
    people.append((who, d, d["uv"] * [256, 340] / 1024 + np.array([x, y]) / 1024))
im = Image.fromarray((atlas.clip(0, 1) * 255 + .5).astype(np.uint8))
im.save(out + "/atlas.png", optimize=True)
im.resize((512, 512), Image.LANCZOS).save(out + "/atlas_eco.png", optimize=True)
flat = np.tile(np.float32([.5, .5, 1]), (4, 4, 1))
for who, d, uv in people:
    pics = [atlas, flat, np.tile(np.float32([0, .95, 0]), (4, 4, 1))] if len(sys.argv) > 3 else None
    save(Glb(str(d["base"])), "%s/plateia_%s.glb" % (out, who), d["p"], d["n"], uv, d["w"], d["t"], pics)
