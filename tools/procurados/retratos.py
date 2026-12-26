"""Passa as fotos do retratos.gd para tinta e aquarela (fundo transparente).
Uso: python tools/procurados/retratos.py pasta   (precisa de numpy, scipy e pillow)"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

OUT = "assets/ui/procurados/"
WASH = {"LP01": (.17, .29, .62), "LP02": (.74, .14, .12), "LP03": (.2, .37, .62), "LP04": (.33, .45, .18), "LP05": (.55, .08, .14), "LP06": (.62, .08, .08), "heroi": (.24, .3, .42)}
rng = np.random.default_rng(7)


def noise(shape, s):
    n = nd.gaussian_filter(rng.standard_normal(shape), s)
    return (n - n.min()) / (n.max() - n.min())


def blot(a, r):
    """mancha de aquarela: cor lisa com borda firme"""
    return np.dstack([nd.median_filter(a[..., i], r) for i in range(3)])


def paint(src, name, size, wash, bust):
    im = Image.open(src).convert("RGB")
    a = np.asarray(im.resize(size, Image.LANCZOS)).astype(float) / 255
    h, w = a.shape[:2]
    key = (a[..., 1] > .55) & (a[..., 0] < .45) & (a[..., 2] < .45)
    body = nd.gaussian_filter((~key).astype(float), .7)
    solid = np.clip(body * 1.6 - .5, 0, 1)
    a[..., 1] = np.minimum(a[..., 1], np.maximum(a[..., 0], a[..., 2]) * 1.08 + .02)  # sem verde na borda
    lum = a @ np.array([.3, .59, .11])
    lo, hi = np.percentile(lum[~key], [3, 97])
    lum = np.clip((lum - lo) / max(hi - lo, .05), 0, 1) ** .8
    soft = nd.gaussian_filter(lum, 1.1)
    # tinta: contorno, dobras e sombras fundas
    dog = nd.gaussian_filter(lum, .8) - nd.gaussian_filter(lum, 2.6)
    line = np.clip((-dog - .022) * 17, 0, 1)
    rim = np.clip(nd.morphological_gradient(body, 3) * 1.1, 0, 1)
    tex = noise((h, w), 1.0) * .5 + noise((h, w), 5) * .5
    deep = np.clip((.2 - soft) * 6, 0, 1) * (.55 + .45 * (tex > .45))
    hatch = (np.sin((np.arange(w)[None] + np.arange(h)[:, None]) * .75 + noise((h, w), 9) * 5) > .35) * np.clip((.42 - soft) * 3.2, 0, 1) * .45
    ink = np.clip(np.maximum.reduce([line, rim, deep, hatch]), 0, 1) * solid
    # aquarela: a cor do modelo, clara, em tres tons
    flat = blot(a, 9)
    g = flat.mean(-1, keepdims=True)
    tone = np.clip((nd.gaussian_filter(lum, 2.2)[..., None] - .5) * .7 + .72, .3, 1.02)
    tone = np.round(tone * 6 + (tex[..., None] - .5) * .8) / 6
    col = np.clip(flat / np.maximum(g, .06), .35, 2.1)
    col = np.clip((.55 + .45 * col) * tone * .92, 0, 1)
    paper = np.array([.9, .84, .7])
    col = col * paper * 1.06
    sheet = np.ones_like(a) * paper
    alpha = solid.copy()
    if bust:  # mancha da cor da pessoa atras, e o peito some em pinceladas
        yy, xx = np.mgrid[0:h, 0:w]
        d = np.hypot((xx - w * .53) / (w * .46), (yy - h * .43) / (h * .42)) + (noise((h, w), 26) - .5) * .9 + (tex - .5) * .12
        halo = np.clip((1.0 - d) * 9, 0, 1) * (.42 + .3 * noise((h, w), 40)) + np.exp(-((d - 1.0) / .035) ** 2) * .2
        halo = np.clip(halo, 0, .8)
        wc = np.array(wash)
        fade = np.clip((h * .97 - yy + (noise((h, w), 14) - .5) * h * .3) / (h * .1), 0, 1)
        edge = np.minimum(xx, w - 1 - xx) + (noise((h, w), 10) - .5) * w * .1
        fade *= np.clip(edge / (w * .06), 0, 1)
        solid *= fade
        ink *= fade
        sheet = sheet * (1 - halo[..., None]) + wc * halo[..., None]
        alpha = np.maximum(solid, halo)
        # respingos
        for _ in range(26):
            cx, cy, r = rng.uniform(.04, .96) * w, rng.uniform(.05, .95) * h, rng.uniform(1.2, 5)
            s = np.clip((r - np.hypot(xx - cx, yy - cy)), 0, 1) * .7
            sheet = np.where(s[..., None] > alpha[..., None], wc, sheet)
            alpha = np.maximum(alpha, s)
    out = np.where(solid[..., None] > 0, sheet * (1 - solid[..., None]) + col * solid[..., None], sheet) if bust else col
    out = out * (1 - ink[..., None] * .93) + np.array([.075, .05, .05]) * ink[..., None] * .93
    alpha = np.clip(np.maximum(alpha, ink), 0, 1)
    rgba = (np.dstack([np.clip(out, 0, 1), alpha]) * 255).astype("uint8")
    Image.fromarray(rgba, "RGBA").save(OUT + name + ".webp", quality=88, method=6)
    print(name, rgba.shape)


for k, c in WASH.items():
    paint(f"{sys.argv[1]}/{k}.png", k.lower(), (512, 640), c, True)
for k in list(WASH)[:6]:
    paint(f"{sys.argv[1]}/arma_{k}.png", "arma_" + k.lower(), (720, 252), WASH[k], False)
