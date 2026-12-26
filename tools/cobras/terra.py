"""Chao arrebentado por onde as cobras saem. Uso: python3 tools/cobras/terra.py"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

N = 1024
rng = np.random.default_rng(9)
y, x = (np.mgrid[0:N, 0:N] + .5) / N * 2 - 1
r, a = np.hypot(x, y), np.arctan2(y, x)
n = lambda s: (lambda q: q / q.std())(gaussian_filter(rng.standard_normal((N, N)), s * N / 512))
n1, n2, n3 = n(3), n(10), n(28)
S = lambda p, q, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - p) / (q - p), 0, 1))
# placas de terra: menores perto do buraco
pts = []
for k in range(420):
    q = rng.uniform(.18, 1.05) ** 1.0; t = rng.uniform(0, 2 * np.pi)
    pts.append((q * np.cos(t), q * np.sin(t)))
d, i = cKDTree(np.array(pts)).query(np.stack([x + .02 * n2, y + .02 * n1 * .4], -1).reshape(-1, 2), 2)
edge = (d[:, 1] - d[:, 0]).reshape(N, N)
tone = np.random.default_rng(2).uniform(.75, 1.15, len(pts))[i[:, 0]].reshape(N, N)
crack = S(.030 * np.clip(1.15 - r, .1, 1), .0, edge - .004)
earth = np.array([112, 90, 64.]) * (tone * (1 + .07 * n1 + .10 * n2 + .10 * rng.standard_normal((N, N))))[..., None]
earth = earth * (1 - .68 * crack)[..., None]
hole = S(.34, .24, r + .02 * n2)
rim = np.exp(-((r - .40) / .07) ** 2)
earth = earth * (1 + .25 * rim)[..., None] * (1 - .88 * hole)[..., None]
reach = .80 + .10 * np.sin(a * 5 + n3 * .6) + .06 * n3
solid = S(.0, .22, reach - r)
alpha = np.clip(solid * .97 + crack * S(1.0, .55, r) * .8, 0, 1) * S(1.0, .92, r)
Image.fromarray(np.dstack([np.clip(earth, 0, 255), alpha * 255]).astype(np.uint8)).save("assets/characters/cobras/terra.png", optimize=True)
