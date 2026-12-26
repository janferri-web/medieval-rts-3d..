"""Pinta as pistas do chao e as peles do mercado: python3 tools/fauna/texturas.py assets/textures/fauna
Precisa de numpy, scipy e pillow."""
import sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image

OUT = sys.argv[1]
rng = np.random.default_rng(11)


def grid(n):
    y, x = np.mgrid[0:n, 0:n]
    return (x + .5) / n * 2 - 1, (y + .5) / n * 2 - 1


def noise(n, s):
    a = gaussian_filter(rng.normal(size=(n, n)), s, mode="wrap")
    return a / a.std()


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ell(x, y, cx, cy, rx, ry, ang=0.0):
    c, s = np.cos(ang), np.sin(ang)
    u, v = (x - cx) * c + (y - cy) * s, -(x - cx) * s + (y - cy) * c
    return np.sqrt((u / rx) ** 2 + (v / ry) ** 2)


def save(name, rgb, a):
    im = np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)])
    Image.fromarray((im * 255).astype(np.uint8), "RGBA").save(f"{OUT}/{name}.png")


# ---------------------------------------------------- marcas no chao (o de baixo da imagem e a frente)
def mark(name, field, n=128, lip=.85):
    """field: distancia normalizada (<1 = dentro da pegada). Fundo escuro e borda de terra clara."""
    x, y = grid(n)
    f = field(x, y) + noise(n, 2.0) * .05
    inside = 1 - step(.72, 1.02, f)
    rim = np.exp(-((f - 1.16) / .16) ** 2) * lip
    soil = np.array([.115, .08, .05]); pale = np.array([.52, .43, .30])
    a = np.clip(inside * .88 + rim * .6, 0, 1) * step(1.0, .86, np.maximum(abs(x), abs(y)))
    k = (inside / (inside + rim + 1e-4))[..., None]
    rgb = soil * k + pale * (1 - k)
    rgb = rgb * (1 + noise(n, 1.0) * .10)[..., None]
    save(name, rgb, a)


def join(*fs):
    return lambda x, y: np.min([f(x, y) for f in fs], 0)


def e(cx, cy, rx, ry, ang=0.0):
    return lambda x, y: ell(x, y, cx, cy, rx, ry, ang)


mark("pegada_casco", join(e(-.22, .02, .19, .62, -.10), e(.22, .02, .19, .62, .10)))
mark("pegada_lebre", join(e(-.33, .30, .13, .36, .06), e(.33, .30, .13, .36, -.06), e(-.09, -.42, .10, .19), e(.12, -.70, .10, .19)))
pads = lambda big, toe, claw: join(e(0, -.28, .34 * big, .28 * big), e(-.40, .14, .13 * toe, .2 * toe, .35), e(-.15, .42, .13 * toe, .21 * toe, .1),
    e(.15, .42, .13 * toe, .21 * toe, -.1), e(.40, .14, .13 * toe, .2 * toe, -.35), *([e(-.17, .74, .035, .09), e(.17, .74, .035, .09), e(-.5, .42, .035, .08, .35), e(.5, .42, .035, .08, -.35)] if claw else []))
mark("pegada_pata", pads(1.0, 1.05, True))
mark("pegada_linha", pads(.72, .9, True))
mark("pegada_lince", pads(1.1, 1.0, False))
mark("arranhao", join(e(0, -.32, .56, .36), *[e(-.48 + i * .24, .22 + .1 * (1 - abs(i - 2) / 2), .12, .16) for i in range(5)], *[e(-.5 + i * .25, .72 + .08 * (1 - abs(i - 2) / 2), .03, .12) for i in range(5)]))
mark("rastro", lambda x, y: abs(x - .42 * np.sin(y * np.pi)) / .15 + .0 * y, lip=.8)

n = 256  # terra revolvida: torroes e raizes
x, y = grid(n)
r = np.sqrt(x * x + y * y) + noise(n, 14) * .09
h = noise(n, 5) * .6 + noise(n, 2.2) * .5
gx, gy = np.gradient(gaussian_filter(h, 1))
light = np.clip(.62 + (gx * 1.6 - gy * 1.1) * 1.4, .18, 1.3)
rgb = np.array([.15, .115, .08]) * light[..., None]
for _ in range(9):
    a0 = rng.uniform(0, 6.28); p = np.array([rng.uniform(-.4, .4), rng.uniform(-.4, .4)]); d = np.zeros((n, n)) + 9
    for t in range(40):
        q = p + np.array([np.cos(a0), np.sin(a0)]) * t * .013; a0 += rng.normal() * .09
        d = np.minimum(d, np.hypot(x - q[0], y - q[1]))
    m = (1 - step(.008, .018, d))[..., None]
    rgb = rgb * (1 - m) + np.array([.34, .28, .19]) * m
save("terra_revolvida", rgb, step(.92, .62, r) * .97)

n = 128  # pena curta, castanha com barras
x, y = grid(n)
cx = .12 * (y ** 2)
w = .24 * np.sqrt(np.clip(1 - ((y - .12) / .74) ** 2, 0, 1)) * (1 - .25 * y)
u = (x - cx) / (w + 1e-3)
barb = .5 + .5 * np.sin((y - abs(u) * .16) * 120)
bars = step(.35, .65, .5 + .5 * np.sin((y + abs(u) * .12) * 17))
rgb = (np.array([.50, .33, .20]) * (1 - bars[..., None]) + np.array([.80, .70, .54]) * bars[..., None]) * (.84 + .2 * barb)[..., None]
q = (1 - step(.018, .035, abs(x - cx))) * (abs(y) < .92)
rgb = rgb * (1 - q[..., None]) + np.array([.86, .80, .68]) * q[..., None]
save("penas", rgb, np.maximum((abs(u) < 1) * (.9 + .1 * barb) * (w > .02), q))


# ---------------------------------------------------- peles esticadas
def pelt_shape(x, y, legs, neck, tail):
    """distancia assinada aproximada (<0 dentro): tronco, quatro patas, pescoco e cauda."""
    d = ell(x, y, 0, .02, .47, .62) - 1
    d = np.minimum(d, ell(x, y, 0, -.62, .22 * neck, .26) - 1)
    for sx in (-1, 1):
        d = np.minimum(d, ell(x, y, sx * .50, -.40, .34 * legs, .15, sx * -.35) - 1)
        d = np.minimum(d, ell(x, y, sx * .50, .50, .36 * legs, .16, sx * .55) - 1)
    if tail:
        d = np.minimum(d, ell(x, y, 0, .82, tail, .17) - 1)
    return d


def pelt(name, back, side, belly, legs=1.0, neck=1.0, tail=.0, spots=None, rough=1.0, tip=None, hide=False, n=512):
    x, y = grid(n)
    d = pelt_shape(x, y, legs, neck, tail) + noise(n, 9) * .035
    # sentido do pelo: da espinha para fora e para tras
    vx, vy = x * 1.5 + noise(n, 24) * .10, np.full_like(x, .55) + noise(n, 24) * .10
    m = np.hypot(vx, vy); vx /= m; vy /= m
    src = rng.random((n, n)); acc = np.zeros((n, n)); L = int(11 * rough) + 4
    ii, jj = np.mgrid[0:n, 0:n].astype(float)
    for s in (-1, 1):
        px, py = jj.copy(), ii.copy()
        for _ in range(L):
            acc += map_coordinates(src, [py, px], order=1, mode="wrap")
            px += s * map_coordinates(vx, [py, px], order=1, mode="nearest"); py += s * map_coordinates(vy, [py, px], order=1, mode="nearest")
    acc = (acc - acc.mean()) / acc.std()
    t = np.clip(abs(x) / .5 + noise(n, 18) * .06, 0, 1.3)
    c = lambda q: np.array(q)[None, None, :]
    k1 = step(.05, .5, t)[..., None]; k2 = step(.62, 1.05, t)[..., None]
    rgb = (c(back) * (1 - k1) + c(side) * k1) * (1 - k2) + c(belly) * k2
    if tip is not None:
        k = step(.74, .86, y)[..., None]; rgb = rgb * (1 - k) + c(tip) * k
    if spots:
        n_s, size, col = spots
        f = np.zeros((n, n))
        for _ in range(n_s):
            p = rng.uniform(-.8, .8, 2)
            if pelt_shape(np.array(p[0]), np.array(p[1]), legs, neck, tail) > -.12:
                continue
            f = np.maximum(f, 1 - step(.55, 1.15, ell(x, y, p[0], p[1], size * rng.uniform(.6, 1.2), size * rng.uniform(.8, 1.7), p[0] * .8) + acc * .1))
        rgb = rgb * (1 - f[..., None] * .85) + c(col) * f[..., None] * .85
    if hide:  # couro curtido: liso, com rugas
        wr = noise(n, 3) * .035 + noise(n, 12) * .05 + acc * .018
        rgb = rgb * (1 + wr)[..., None]
    else:
        rgb = rgb * (1 + acc * .13 * rough + noise(n, 6) * .05)[..., None]
    edge = step(-.16, -.02, d)[..., None]
    rgb = rgb * (1 - edge * .45) + c([.62, .50, .38]) * edge * .22
    fr = 0 if hide else acc * .03
    save(name, rgb, (d + fr < 0) * 1.0)


pelt("pele_lebre", [.33, .24, .16], [.46, .36, .25], [.80, .75, .66], legs=.85, tail=.05)
pelt("couro_corco", [.48, .24, .11], [.60, .34, .18], [.76, .56, .38], legs=1.1, neck=1.1, hide=True)
pelt("pele_raposa", [.52, .19, .06], [.66, .30, .10], [.88, .80, .70], legs=.8, tail=.13, tip=[.92, .88, .80], rough=1.3)
pelt("couro_javali", [.13, .10, .08], [.23, .17, .13], [.33, .26, .20], legs=.7, neck=1.35, rough=1.5)
pelt("pele_lobo", [.20, .19, .19], [.42, .39, .36], [.72, .68, .62], legs=.95, tail=.11, tip=[.12, .11, .11], rough=1.35)
pelt("pele_urso", [.15, .085, .05], [.26, .155, .09], [.36, .24, .15], legs=1.15, neck=1.3, rough=1.6)
pelt("pele_lince", [.47, .35, .23], [.62, .49, .35], [.88, .82, .73], legs=1.05, tail=.08, tip=[.08, .06, .05], spots=(230, .026, [.14, .09, .06]), rough=1.1)
pelt("pele_clara", [.82, .77, .67], [.89, .85, .76], [.95, .93, .88], legs=1.1, neck=1.1, rough=.9)

n = 256  # muda de vibora: escamas com o zigue-zague
x, y = grid(n)
v = y * 13; u = x * 4.2 + (np.floor(v) % 2) * .5
su, sv = (u % 1) - .5, v % 1
sc = np.sqrt((su * 1.9) ** 2 + ((sv - .1) * 1.05) ** 2)
base = np.array([.50, .42, .27]); dark = np.array([.11, .08, .06])
zz = abs(x - .22 * np.sign(np.sin(y * 9)) * np.minimum(abs(np.sin(y * 9)) * 2.2, 1)) < .26
rgb = np.where(zz[..., None], dark, base) * (1.12 - .55 * step(.55, .98, sc))[..., None] * (1 + noise(n, 2) * .05)[..., None]
save("escama_vibora", rgb, np.ones((n, n)))
