"""Junta as texturas CC0 em duas colecoes (4 colunas de quadros de 1024):
map_color.webp (cor + altura no alfa) e map_normal.webp (normal xy + aspereza).
Uso: pack.py <pasta com nome_diff/nor_gl/rough/disp.jpg> <nomes na ordem das camadas> <saida>"""
import sys, os
from PIL import Image
import numpy as np
src, names, out = sys.argv[1], sys.argv[2].split(","), sys.argv[3]
T = 1024
ROWS = (len(names) + 3) // 4
TINTED = {4, 5, 6, 7, 8, 9}  # a cor vem da peca
col = np.zeros((T * ROWS, T * 4, 4), np.uint8); nor = np.zeros((T * ROWS, T * 4, 3), np.uint8)
def get(n, k, mode):
    return np.asarray(Image.open(os.path.join(src, f"{n}_{k}.jpg")).convert(mode).resize((T, T), Image.LANCZOS)).astype(np.float32)
for i, n in enumerate(names):
    y, x = i // 4 * T, i % 4 * T
    c = get(n, "diff", "RGB"); h = get(n, "disp", "L")
    lo, hi = np.percentile(h, 1), np.percentile(h, 99); h = ((h - lo) / max(hi - lo, 1)).clip(0, 1) * 255
    print(n, "media", c.mean((0, 1)).round())
    if i in TINTED or i == 2:
        # superficies tingidas pela cor da peca: brilho medio igual, pouca cor propria
        g = c.mean(-1, keepdims=True); c = g + (c - c.mean((0, 1)) - (g - g.mean())) * 0.6
        c = (c * (128 / max(c.mean(), 1))) if i in TINTED else get(n, "diff", "RGB")
    col[y:y+T, x:x+T, :3] = c.clip(0, 255); col[y:y+T, x:x+T, 3] = h
    nor[y:y+T, x:x+T, :2] = get(n, "nor_gl", "RGB")[..., :2]; nor[y:y+T, x:x+T, 2] = get(n, "rough", "L")
Image.fromarray(col, "RGBA").save(out + "/map_color.webp", quality=88, exact=True)
Image.fromarray(nor, "RGB").save(out + "/map_normal.webp", quality=90)
