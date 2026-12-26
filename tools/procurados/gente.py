"""Os seis do Livro dos Procurados, montados com os corpos do elenco: corpo de um,
cabeca de outro, roupa pintada de novo e os sinais de cada um feitos em malha.
Nenhum modelo de origem e alterado. Uso, na raiz:
python tools/procurados/gente.py pasta_de_saida [id...]   (numpy, scipy, pillow e bpy)"""
import sys

import numpy as np

sys.path.insert(0, __file__.rsplit("/", 2)[0] + "/torneio")
from gente import EYE, Person, hexa, lum, mix, noise, redish, tinge  # noqa: E402
from malha import box, save, smooth, solid, tube  # noqa: E402


def sweep(g, bone, part, pts, rad, sides=8, flat=1.0):
    """Cordao liso por uma linha de pontos; rad = raio em cada ponto; flat achata."""
    p = np.array(pts, float)
    rad = np.broadcast_to(np.array(rad, float), (len(p),))
    d = np.gradient(p, axis=0)
    d /= np.maximum(np.linalg.norm(d, axis=1), 1e-9)[:, None]
    ref = np.array([0, 0, 1.0]) if abs(d[0][2]) < .8 else np.array([1.0, 0, 0])
    k = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    v, u0 = [], None
    for q, e, r in zip(p, d, rad):
        u = np.cross(e, ref) if u0 is None else u0 - e * (u0 @ e)
        u /= np.linalg.norm(u)
        u0 = u
        w = np.cross(e, u)
        v.append(q + (np.cos(k)[:, None] * u + np.sin(k)[:, None] * w * flat) * r)
    n = len(p)
    v = np.vstack(v + [p[:1], p[-1:]])
    t = []
    for i in range(n - 1):
        for j in range(sides):
            o = (j + 1) % sides
            t += [(i * sides + j, i * sides + o, (i + 1) * sides + j), (i * sides + o, (i + 1) * sides + o, (i + 1) * sides + j)]
    for j in range(sides):
        o = (j + 1) % sides
        t += [(n * sides, o, j), (n * sides + 1, (n - 1) * sides + j, (n - 1) * sides + o)]
    return solid(g, bone, part, v, t)


def line(a, *more, n=24):
    """Curva suave (Catmull-Rom) pelos pontos dados."""
    p = np.array([a, *more], float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for s in np.linspace(0, len(p) - 1.0001, n):
        i = int(s)
        f = s - i
        a, b, c, d = q[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(out)


def braid(h, part, pts, r, n=40, knots=9):
    """Tranca: cordao com gomos."""
    k = np.linspace(0, 1, n)
    rad = r * (.72 + .28 * np.abs(np.sin(k * np.pi * knots))) * (1 - .35 * k)
    return h.add(sweep(h.g, "Head" if part.endswith("_alta") else "UpperChest" if "UpperChest" in h.g.bones else "Spine2", part, line(*pts, n=n), rad, 8))


def ring(mid, axis, rx, ry, n=25, start=0.0, end=2 * np.pi):
    a = np.array(axis, float) / np.linalg.norm(axis)
    u = np.cross(a, [0, 0, 1.0] if abs(a[2]) < .9 else [1.0, 0, 0])
    u /= np.linalg.norm(u)
    v = np.cross(a, u)
    k = np.linspace(start, end, n)
    return np.array(mid) + np.cos(k)[:, None] * u * rx + np.sin(k)[:, None] * v * ry


def at(h, x, y, z):
    """Ponto na medida da cabeca."""
    return np.array([x, y, z]) * h.size + h.H


def cloth(c, k, tone, w=.7, mid=None):
    return tinge(c, hexa(tone), w, mid) if k is None else mix(c, tinge(c, hexa(tone), w, mid), k)


def flesh_of(c):
    return smooth(.17, .23, c[:, 0] - c[:, 2]) * smooth(.3, .38, c[:, 0])


def grain(p):
    return (noise(p, 45) * .06 + noise(p, 11) * .08 + 1)[:, None]


def dario():
    """Corpo do Nilo, cabeca do Bento: lenco indigo, brinco de anzol, corda azul no ombro."""
    h = Person("nilo", "bento", size=1.02, wide=.97, bare=.02)
    n, r = h.r["Neck"], h.r
    h.add(sweep(h.g, "Neck", "lenco", ring(n + [0, -.015, .022], [0, 1, .28], .092, .088), .026, 8, 1.0))
    h.add(sweep(h.g, "Neck", "lenco", line(n + [-.03, -.03, .1], n + [-.045, -.09, .125], n + [-.05, -.16, .12], n=8), [.02, .034, .03, .026, .02, .014, .008, .002], 6, .4))
    e = at(h, .083, .055, -.005)  # argola e gancho na orelha esquerda
    h.add(sweep(h.g, "Head", "brinco", [e, e + [.004, -.012, 0], e + [.004, -.034, 0], e + [.004, -.045, .006], e + [.004, -.046, .015], e + [.004, -.036, .02], e + [.004, -.03, .017]], .0028, 5))
    s = (r["LeftArm"] if "LeftArm" in r else r["LeftUpperArm"])
    for i in range(3):  # corda enrolada, do ombro esquerdo ao lado direito
        d = np.array([.60, .80, 0])
        h.band("corda", [.0, 1.2 + .024 * i, 0], [d[1] * .8 + .1, -d[0] - .1, 0], .02, .012 + .004 * (i % 2), .006)
    legs = .71

    def paint(part, p, c, w):
        if part == "cabeca":
            return h.face(p, c, hexa("1d1714"), hexa("a9704e"))
        if part == "corpo":
            f = flesh_of(c)
            up = smooth(legs - .01, legs + .01, p[:, 1])
            k = cloth(c, (1 - f) * up, "8a6a44", .75)
            k = cloth(k, (1 - up) * (1 - f) * smooth(.36, .4, p[:, 1]), "3b3a3d", .9)
            k = h.flesh(p, c, k, hexa("a9704e"))
            tar = smooth(.1, .5, noise(p, 7)) * up * (1 - f)  # manchas de breu e sal
            return mix(k, k * .62, tar * .5)
        if part == "corda":
            t = .5 + .5 * np.sin((p[:, 0] * .8 + p[:, 1] - p[:, 2] * .7) * 330)
            return hexa("2f5f9e") * (.62 + .5 * t)[:, None]
        if part == "brinco":
            return hexa("d8a24a") * np.ones((len(p), 1))
        dot = smooth(.62, .7, np.sin(p[:, 0] * 190) * np.sin(p[:, 1] * 190))
        return mix(hexa("27346f") * grain(p), hexa("c9cbd6"), dot * .8)
    return h, paint


def lena():
    """Corpo da Ina, cabeca da Rosa: tranca ruiva, sardas, fita escarlate de dois nos."""
    h = Person("ina", "rosa", size=.98, bare=.02)
    c0 = at(h, .02, .13, -.115)
    braid(h, "tranca", [c0, at(h, .055, .05, -.135), at(h, .1, -.09, -.1), h.r["Neck"] + [.115, -.04, .06], h.r["Neck"] + [.105, -.15, .165], h.r["Neck"] + [.095, -.29, .185]], .034, 60, 12)
    tip = h.r["Neck"] + [.095, -.29, .185]
    for y in (.0, .055):  # os dois nos
        q = tip + [0, y, -.003 + y * -.1]
        h.add(sweep(h.g, "Spine2" if "Spine2" in h.g.bones else "UpperChest", "fita", ring(q, [0, 1, -.15], .028, .028, 13), .009, 6))
        for sg in (-1, 1):
            h.add(sweep(h.g, "Spine2" if "Spine2" in h.g.bones else "UpperChest", "fita", line(q + [0, 0, .025], q + [.02 * sg, .004, .034], q + [.032 * sg, -.02 - .012 * (sg > 0), .03], q + [.036 * sg, -.05 - .02 * (sg > 0), .026], n=8), [.005, .009, .012, .012, .011, .011, .010, .008], 6, .3))
    h.band("cinto", [0, h.r["Hips"][1] + .07, 0], [0, 1, 0], .06, .014, .006)
    for sg, l in ((-1, .24), (1, .34)):
        b = h.r["Hips"] + [.1 + .012 * sg, .06, .115]
        h.add(sweep(h.g, "Hips", "cinto", line(b, b + [.01 * sg, -l * .5, .025], b + [.025 * sg, -l, .0], n=7), [.016, .024, .026, .026, .026, .026, .024], 6, .22))
    h.add(tube(h.g, "Hips", "tubo", h.r["Hips"] + [-.2, .02, -.12], h.r["Hips"] + [.06, .1, -.17], .026, None, 10))
    h.add(tube(h.g, "Hips", "tampa", h.r["Hips"] + [-.215, .015, -.118], h.r["Hips"] + [-.18, .026, -.124], .031, None, 10))

    def paint(part, p, c, w):
        if part == "cabeca":
            k = h.face(p, c, hexa("8a3416"), hexa("dcaa8c"), .35)
            l = h.loc(p)
            f = smooth(.35, .55, noise(p, 420)) * smooth(.055, .03, np.abs(l[:, 1] - EYE["rosa"] + .035)) * (l[:, 2] > .05) * smooth(.07, .05, np.abs(l[:, 0]))
            return mix(k, k * [.72, .52, .4], f * .8)
        if part == "corpo":
            green = smooth(.03, .09, c[:, 1] - np.maximum(c[:, 0], c[:, 2]) + .02)
            k = cloth(c, green, "b9a47c", .6)
            brown = (1 - green) * (1 - flesh_of(c))
            return mix(k, tinge(c, hexa("5d4634"), .8), brown * smooth(.66, .7, p[:, 1]) * .6)
        if part == "tranca":
            z = .5 + .5 * np.sin(p[:, 1] * 210 + np.sin(p[:, 0] * 160) * 1.6)
            return hexa("8a3416") * (.55 + .6 * z)[:, None]
        if part in ("tubo", "tampa"):
            return hexa("6b4a2e" if part == "tubo" else "b98f4e") * grain(p)
        return hexa("c01f2b") * grain(p)
    return h, paint


def bras():
    """Corpo do Raul alargado, cabeca do Martim sem barba: bigode grisalho, manto
    azul e as duas metades da fivela de bronze."""
    h = Person("raul", "martim", size=1.06, wide=1.1, bare=.02)
    e = EYE["martim"]
    for sg in (-1, 1):  # bigode
        a = at(h, .003 * sg, e - .058, .117)
        h.add(sweep(h.g, "Head", "bigode", line(a, a + [.022 * sg, -.004, -.003], a + [.043 * sg, -.02, -.016], a + [.05 * sg, -.045, -.026], n=9), [.010, .014, .015, .014, .013, .012, .010, .007, .003], 7, .8))
    y = h.r["Neck"][1] - .1
    for sg in (-1, 1):  # fivela partida: duas meias-luas que nao se encontram
        c0 = np.array([.05 * sg + .012, y + .012 * sg, .165])
        k = np.linspace(-np.pi / 2, np.pi / 2, 9)
        h.add(sweep(h.g, "Spine2" if "Spine2" in h.g.bones else "UpperChest", "fivela", [c0 + [np.cos(a) * .034 * sg, np.sin(a) * .042, 0] for a in k], .0085, 6))
        h.add(sweep(h.g, "Spine2" if "Spine2" in h.g.bones else "UpperChest", "fivela", [c0 + [.03 * sg, 0, 0], c0 + [.075 * sg, .012, -.022]], .008, 6))

    def paint(part, p, c, w):
        if part == "cabeca":
            k = h.face(p, c, hexa("6e6a64"), hexa("b98468"))
            l = h.loc(p)
            hair, _ = h.hairy(p, c)
            beard = hair * smooth(e - .02, e - .045, l[:, 1])
            skin = hexa("b98468") * (.86 + noise(p, 60) * .03 + noise(p, 300) * .03)[:, None]
            return mix(k, mix(skin, hexa("7e6a5e"), .28 * np.ones(len(p))), beard * .93)  # barba feita, sombra
        if part == "corpo":
            m = redish(c)
            k = mix(c, tinge(c, hexa("2b3850"), .92, .1) * .8, m)
            hem = m * smooth(.5, .47, p[:, 1])
            return mix(k, k * .6, hem * .5)
        if part == "bigode":
            return hexa("8d8a86") * (.75 + .35 * np.abs(np.sin(p[:, 0] * 900)))[:, None]
        return hexa("a86c2c") * grain(p)
    return h, paint


def vera():
    """Corpo da Lia, cabeca da Mara: capuz musgo, trancas com mecha clara, duas
    penas de coruja do mesmo lado e aljava de costura branca."""
    h = Person("lia", "mara", size=1.0, bare=.02)
    ub = "Spine2" if "Spine2" in h.g.bones else "UpperChest"
    n = h.r["Neck"]
    h.cap(.17, -.07, puff=.02, top=.012, slump=0.0, part="capuz")
    h.add(sweep(h.g, "Neck", "capuz", ring(n + [0, .005, -.012], [0, 1, .35], .105, .1), .036, 10, 1.0))
    for sg in (-1, 1):
        braid(h, "tranca%d" % (sg > 0), [at(h, .075 * sg, .07, .0), at(h, .085 * sg, .0, .02), n + [.1 * sg, .03, .08], n + [.1 * sg, -.1, .165], n + [.09 * sg, -.25, .185]], .02, 48, 11)
    for i in range(2):  # penas atras da orelha esquerda
        a = at(h, .1, .11 + .02 * i, -.03 - .02 * i)
        b = a + np.array([.05 + .02 * i, .17 - .05 * i, -.09 - .03 * i])
        h.add(sweep(h.g, "Head", "pena", line(a, (a + b) / 2 + [.012, 0, .01], b, n=9), [.004, .012, .019, .022, .023, .021, .017, .01, .001], 6, .16))
    a, b = np.array([.02, n[1] - .5, -.17]), np.array([-.15, n[1] + .03, -.2])
    h.add(tube(h.g, ub, "aljava", a, b, .045, .06, 12))
    d = (b - a) / np.linalg.norm(b - a)
    for i in range(5):
        q = b + np.array([.018 * np.cos(i * 1.3), 0, .022 * np.sin(i * 1.3)])
        h.add(tube(h.g, ub, "haste", q - d * .02, q + d * (.12 + .01 * i), .004, None, 5))
        h.add(sweep(h.g, ub, "flecha", [q + d * (.06 + .01 * i), q + d * (.09 + .01 * i), q + d * (.13 + .01 * i)], [.004, .017, .011], 5, .25))
    side = np.cross(d, [0, 0, 1.0])
    side /= np.linalg.norm(side)

    def paint(part, p, c, w):
        if part == "cabeca":
            return h.face(p, c, hexa("2c211b"), hexa("b5815f"))
        if part == "corpo":
            y = np.maximum(smooth(.12, .2, c[:, 1] - c[:, 2]), smooth(.04, .1, c[:, 1] - c[:, 0])) * (np.abs(p[:, 0]) < .55)
            red = smooth(.12, .2, c[:, 0] - c[:, 1] * 1.25) * smooth(.0, .04, c[:, 0] - c[:, 1] - .06) * (p[:, 1] > h.r["Hips"][1] + .15) * (np.abs(p[:, 0]) < .3)
            k = mix(cloth(c, y, "56613a", .75), tinge(c, hexa("2f2620"), .8), red * (1 - y))
            hem = y * smooth(.0, .5, noise(p, 9))
            k = mix(k, k * .66, hem * .6)
            return mix(k, tinge(c, hexa("4a3b2a"), .8), (1 - y) * (1 - flesh_of(c)) * .5)
        if part == "capuz":
            return hexa("4c5831") * grain(p) * (.8 + .3 * smooth(-.4, .4, noise(p, 22)))[:, None]
        if part.startswith("tranca"):
            z = (.6 + .5 * np.abs(np.sin(p[:, 1] * 130)))[:, None]
            k = hexa("2c211b") * z * 1.3
            return mix(k, hexa("d9cdb4") * z, .8 * np.ones(len(p))) if part == "tranca1" else k
        if part == "pena":
            return mix(hexa("e6dcc6") * np.ones((len(p), 1)), hexa("6b4a2f"), smooth(.1, .4, np.sin(p[:, 1] * 230)))
        if part == "aljava":
            q = p - a
            t = q @ d
            s = q @ side
            seam = smooth(.007, .004, np.abs(s - .018 * np.sign(np.sin(t * 210)))) * (p[:, 2] < -.19)
            return mix(hexa("3c281b") * grain(p), hexa("efe9da"), seam)
        return hexa("8a6a44" if part == "haste" else "e6dcc6") * np.ones((len(p), 1))
    return h, paint


def ren():
    """Corpo e cabeca do Nilo, de preto e sem barba: coque alto, cicatriz na sobrancelha,
    gola escura de forro vermelho."""
    h = Person("nilo", "nilo", size=1.0, wide=.95, bare=.02)
    n = h.r["Neck"]
    top = at(h, 0, .205, -.06)
    h.add(sweep(h.g, "Head", "cabelo", line(top + [0, -.03, .01], top + [0, .012, 0], top + [0, .04, -.012], top + [0, .068, -.02], n=9), [.034, .028, .02, .028, .037, .039, .034, .022, .004], 9))
    h.add(sweep(h.g, "Head", "no", ring(top + [0, .012, 0], [0, 1, -.2], .021, .021, 13), .007, 6))
    for sg in (-1, 1):  # gola alta cruzada: fora carvao, dentro vermelho
        a = n + np.array([-.02 * sg, -.2, .14 - .006 * sg])
        pts = line(a, n + [.055 * sg, -.07, .125], n + [.095 * sg, .035, .035], n + [.06 * sg, .06, -.075], n + [0, .062, -.095], n=16)
        h.add(sweep(h.g, "Neck", "gola", pts, .03, 8, .35))
        h.add(sweep(h.g, "Neck", "forro", pts + (n - pts) * [.13, 0, .13] + [0, .012, 0], .022, 8, .35))
    h.band("faixa", [0, h.r["Hips"][1] + .1, 0], [0, 1, 0], .1, .014, .004)
    e = EYE["nilo"]

    def paint(part, p, c, w):
        if part == "cabeca":
            k = h.face(p, c, hexa("17151a"), hexa("c39276"))
            l = h.loc(p)
            hair, _ = h.hairy(p, c)
            low = hair * smooth(e - .005, e - .03, l[:, 1])
            k = mix(k, hexa("a88470") * (.93 + noise(p, 300) * .05 + noise(p, 50) * .04)[:, None], low * .93)
            # risco claro atravessando a sobrancelha direita dele
            s = np.abs((l[:, 0] + .036) - (l[:, 1] - e - .02) * .35)
            scar = smooth(.0055, .003, s) * smooth(.045, .035, np.abs(l[:, 1] - e - .015)) * (l[:, 2] > .05)
            return mix(k, hexa("e3b8a4"), scar)
        if part == "corpo":
            f = flesh_of(c)
            up = smooth(.70, .72, p[:, 1])
            k = cloth(c, (1 - f) * up, "2e2d33", .8)
            k = cloth(k, (1 - up) * (1 - f) * smooth(.36, .4, p[:, 1]), "3a2f33", .9)
            return h.flesh(p, c, k, hexa("c39276"))
        tone = {"cabelo": "17151a", "no": "8e1f2a", "gola": "26252b", "forro": "9c1c28", "faixa": "5c1b26"}[part]
        return hexa(tone) * grain(p)
    return h, paint


def copista():
    """Corpo do Raul, esguio e escuro, mascara lisa cor de osso com um risco vermelho,
    tiras de papel na gola e dedos de tinta."""
    h = Person("raul", "nilo", size=.98, wide=.95, bare=.02)
    ub = "Spine2" if "Spine2" in h.g.bones else "UpperChest"
    n = h.r["Neck"]

    def face(p):
        l = h.loc(p)
        return np.minimum.reduce([l[:, 2] - .022 + .25 * np.minimum(l[:, 1] - .03, 0), l[:, 1] + .045, .172 - l[:, 1]])

    def out(p):
        l = h.loc(p)
        c = np.array([0, .065, .0])
        d = l - c
        d /= np.maximum(np.linalg.norm(d, axis=1), 1e-6)[:, None]
        want = np.array([.093, .132, .142])
        r = np.maximum(1 / np.sqrt(((d / want) ** 2).sum(1)), np.linalg.norm(l - c, axis=1) + .004)
        return ((c + d * r[:, None]) * h.size + h.H) - p
    h.add(h.head.shell("mascara", face, out))
    h.cap(.165, -.05, puff=.014, top=.01, part="capuz")
    h.add(sweep(h.g, "Neck", "capuz", ring(n + [0, .0, -.01], [0, 1, .3], .1, .096), .034, 10))
    rng = np.random.default_rng(3)
    for i in range(7):  # tiras de papel dobradas na gola
        a = -1.2 + i * .4
        q = n + [np.sin(a) * .165, -.0, np.cos(a) * .15 + .01]
        d = np.array([np.sin(a), 0, np.cos(a)])
        l = .13 + rng.random() * .09
        h.add(sweep(h.g, ub, "papel", [q, q + d * .035 + [0, -.03, 0], q + d * .055 + [0, -l * .6, 0], q + d * .06 + [0, -l, 0]], [.017, .019, .019, .018], 4, .12))
    hand = abs(h.r["RightHand"][0])

    def paint(part, p, c, w):
        if part == "mascara":
            l = h.loc(p)
            k = hexa("e4d9bf") * (1 + noise(p, 30) * .04)[:, None]
            eye = smooth(1.0, .75, np.hypot((np.abs(l[:, 0]) - .036) / .021, (l[:, 1] - EYE["nilo"] - .1 * (np.abs(l[:, 0]) - .036)) / .0058))
            red = smooth(.0085, .006, np.abs(l[:, 0] + .0 * l[:, 1]) + .003 * np.abs(noise(p, 160)))
            edge = smooth(.01, .003, face((p - h.H) + h.H))
            k = mix(k, hexa("a5141f"), red)
            k = mix(k, hexa("9b8d70"), edge * .6)
            return mix(k, hexa("0b090a"), eye)
        if part == "cabeca":
            return mix(h.face(p, c, hexa("16130f"), hexa("b48e78")), hexa("15151b"), smooth(.02, .0, h.loc(p)[:, 1]))
        if part == "corpo":
            m = redish(c)
            k = mix(c, tinge(c, hexa("1f1f27"), .8, .2), m)
            k = mix(k, tinge(c, hexa("37333a"), .8), (1 - m) * (1 - flesh_of(c)) * .7)
            splash = smooth(.3, .5, noise(p, 34)) * smooth(.9, .6, np.abs(p[:, 0]) / hand)
            k = mix(k, hexa("08080f"), splash * .5)
            ink = smooth(hand + .03, hand + .09, np.abs(p[:, 0])) * (.55 + .45 * smooth(-.2, .3, noise(p, 90)))
            return mix(k, hexa("0f1020"), ink * .9)
        if part == "papel":
            t = smooth(.2, .6, np.sin(p[:, 1] * 420)) * smooth(-.1, .3, noise(p, 120))
            return mix(hexa("d9cba4") * grain(p), hexa("2b2622"), t * .6)
        return hexa("17171d") * grain(p)
    return h, paint


SEIS = {"dario": dario, "lena": lena, "bras": bras, "vera": vera, "ren": ren, "copista": copista}

if __name__ == "__main__":
    out = sys.argv[1]
    for who in sys.argv[2:] or list(SEIS):
        h, paint = SEIS[who]()
        p, n, uv, w, t, pics = h.finish(paint, 1024, {"cabeca": 1.9, "mascara": 2.2})
        save(h.g, "%s/procurado_%s.glb" % (out, who), p, n, uv, w, t, pics)
        print(who, "corpo", h.corpo, "cabeca", h.cabeca, len(t), "faces", len(p), "vertices")
