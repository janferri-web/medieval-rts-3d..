"""Fabrica de cobras para as invocacoes (malha, ossos e texturas proprias).
Uso: python3 tools/cobras/cobra.py sucuri
Cada cobra e uma receita em COBRAS: medidas, contorno da cabeca e cores.

A cobra nasce reta, olhando para +Z, com a junta do pescoco na origem: a cabeca
vai para a frente e o corpo para tras. Os ossos sao soltos (sem pai entre si):
quem os poe no lugar a cada quadro e scripts/invocacoes/cobra_rig.gd.
"""
import json, os, struct, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

W = 2048  # atlas de cor
STRIP, ROWS = 3, 400  # corpo em 3 faixas de 400 linhas
HEAD_Y = STRIP * ROWS
HEAD_H = W - HEAD_Y
PAD = 6

COBRAS = {
    "sucuri": dict(
        length=7.6, bones=36,
        # grossura do corpo: distancia do pescoco -> raio
        girth=[(0, .32), (.4, .34), (.9, .43), (1.5, .56), (2.3, .67), (3.3, .72), (4.3, .7), (5.3, .56), (6.3, .34), (7.0, .17), (7.45, .07), (7.6, .012)],
        head=1.24,  # aumento da cabeca
        base=(56, 63, 27), flank=(124, 108, 42), belly=(196, 176, 112),
        spot=(16, 17, 12), ring=(190, 146, 36), mark=(20, 20, 13), stripe=(190, 124, 38),
        mouth=(190, 84, 92), throat=(70, 16, 26), tooth=(236, 226, 196),
        eye=(255, 176, 22), step=.52, seed=11),
    # aneis em triades (vermelho; preto, creme, preto, creme, preto), como a coral-verdadeira
    "coral": dict(
        length=5.2, bones=30,
        girth=[(0, .205), (.35, .205), (.9, .225), (1.8, .25), (3.0, .25), (3.9, .22), (4.5, .16), (4.9, .10), (5.1, .055), (5.2, .012)],
        head=.80, slim=.84, paint="aneis", tex=1024, shared_scales=True,
        fine=dict(around=20, seg=33, up=(40, 28, 6), low=(34, 20, 6), eye=(9, 13)),
        base=(196, 26, 16), flank=(196, 26, 16), belly=(214, 52, 34), pale=(236, 218, 170),
        spot=(15, 13, 14), ring=(236, 218, 170), mark=(12, 10, 12), stripe=(12, 10, 12),
        mouth=(196, 92, 96), throat=(70, 16, 26), tooth=(240, 232, 206),
        eye=(255, 190, 40), step=.95, seed=23),
    # filhote da ninhada: a mesma pintura num corpo curto, gordinho e bem mais leve
    "coral_mini": dict(
        length=3.3, bones=14,
        girth=[(0, .215), (.3, .22), (.9, .26), (1.7, .27), (2.3, .22), (2.8, .14), (3.1, .075), (3.3, .012)],
        head=.86, slim=.90, few=True, only_mesh=True,
        fine=dict(around=10, seg=9, up=(21, 14, 4), low=(17, 10, 4), eye=(6, 9))),
}
FULL = dict(around=26, seg=45, up=(52, 40, 12), low=(44, 28, 12), eye=(11, 17))


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def curve(pts, x):
    """Curva suave (Hermite monotona) por pontos."""
    from scipy.interpolate import PchipInterpolator
    p = np.array(pts, float)
    return PchipInterpolator(p[:, 0], p[:, 1])(np.clip(x, p[0, 0], p[-1, 0]))


def noise2(h, w, sx, sy, rng, wrap_y=False):
    n = rng.standard_normal((h, w))
    n = gaussian_filter(n, (sy, sx), mode=("wrap" if wrap_y else "reflect", "reflect"))
    return n / n.std()


# --------------------------------------------------------------------- malha

class Mesh:
    def __init__(self):
        self.p, self.uv, self.uv2, self.j, self.w, self.f = [], [], [], [], [], []
        self.n = 0

    def grid(self, P, UV, UV2, J, Wt, close=False, flip=None):
        a, b = P.shape[:2]
        i = np.arange(a * b).reshape(a, b) + self.n
        c = np.roll(i, -1, 1) if close else i[:, 1:]
        i0 = i if close else i[:, :-1]
        q = np.stack([i0[:-1], c[:-1], c[1:], i0[1:]], -1).reshape(-1, 4)
        t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        if flip is None:  # peca fechada: as faces olham para fora do eixo dela
            q3 = P.reshape(-1, 3)
            mid = np.repeat(P.mean(1), b, 0)
            t0 = t - self.n
            nn = np.cross(q3[t0[:, 1]] - q3[t0[:, 0]], q3[t0[:, 2]] - q3[t0[:, 0]])
            flip = (nn * (q3[t0[:, 0]] - mid[t0[:, 0]])).sum() < 0
        if flip:
            t = t[:, ::-1]
        self.f.append(t)
        for L, x, k in ((self.p, P, 3), (self.uv, UV, 2), (self.uv2, UV2, 2), (self.j, J, 4), (self.w, Wt, 4)):
            L.append(np.asarray(x, float).reshape(-1, k))
        self.n += a * b

    def done(self):
        r = [np.concatenate(x) for x in (self.p, self.uv, self.uv2, self.j, self.w)]
        f = np.concatenate(self.f)
        p = r[0]
        # tira os triangulos sem area (pontas fechadas)
        ar = np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1)
        return r + [f[ar > 1e-9]]


def normals(p, f):
    """Normais suaves; vertices no mesmo lugar (emendas) dividem a normal."""
    fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    key = np.unique(np.round(p, 5), axis=0, return_inverse=True)[1].ravel()
    n = np.zeros((key.max() + 1, 3))
    for k in range(3):
        np.add.at(n, key[f[:, k]], fn)
    n = n[key]
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


# contorno da cabeca (z a partir da junta do pescoco, em medidas de cabeca = 1 m)
WIDE = [(-.12, .19), (-.05, .245), (.02, .290), (.14, .36), (.27, .415), (.42, .405), (.60, .335), (.78, .27), (.94, .232), (1.03, .19), (1.09, .115), (1.12, .012)]
TOP = [(-.12, .18), (-.05, .235), (.02, .272), (.16, .285), (.34, .292), (.52, .285), (.66, .262), (.80, .205), (.95, .158), (1.04, .118), (1.09, .07), (1.12, .01)]
LIP = [(-.12, -.05), (.10, -.075), (.24, -.085), (.42, -.045), (.62, -.02), (.82, -.022), (1.0, -.035), (1.12, -.035)]
DEEP = [(-.12, .12), (-.05, .175), (.02, .205), (.14, .19), (.30, .168), (.5, .135), (.75, .105), (.92, .085), (1.02, .06), (1.075, .03), (1.10, .006)]
EYE = np.array([.262, .132, .695])
HINGE = np.array([0, -.075, .20])


def head_upper(nz=52, no=40, ni=12):
    z = np.concatenate([np.linspace(-.12, .92, nz - 12), 1.12 - .20 * np.cos(np.linspace(0, np.pi / 2, 13))[1:]])
    z[-1] = 1.12
    w, t, l = curve(WIDE, z), curve(TOP, z), curve(LIP, z)
    th = np.linspace(0, np.pi, no + 1)
    e = 2 / 2.35  # secao meio quadrada
    c, s = np.cos(th), np.sin(th)
    X = w[:, None] * np.sign(c) * np.abs(c) ** e
    # labio de cima com uma beirada saliente
    Y = l[:, None] + (t - l)[:, None] * s ** e
    Z = np.repeat(z[:, None], no + 1, 1)
    # relevo: dito como um empurrao para fora (dx, dy)
    a = np.abs(X)
    side = np.sign(X)
    g = lambda u, u0, su: np.exp(-((u - u0) / su) ** 2)
    ang = np.minimum(th, np.pi - th)[None, :]  # 0 no labio, pi/2 no alto
    # testa pesada: desce para a frente e faz sombra no olho (cara de brava)
    brow = g(Z, .635, .15) * g(ang, .94 - (Z - .635) * 1.15, .15)
    Y += .050 * brow
    X += side * .082 * brow
    crest = g(Z, .84, .13) * g(ang, .92, .20)  # quina do olho ao nariz
    Y += .016 * crest
    X += side * .018 * crest
    sock = g(Z, EYE[2] + .005, .070) * g(ang, .62, .20)
    X -= side * .040 * sock
    cheek = g(Z, .30, .16) * g(ang, .42, .34)  # musculo da mandibula
    X += side * .034 * cheek
    Y -= .040 * g(Z, .42, .28) * g(ang, np.pi / 2, .30)  # vinco no alto da cabeca
    Y -= .018 * g(Z, .86, .12) * g(ang, np.pi / 2, .30)
    nos = g(Z, 1.015, .026) * g(ang, .98, .16)
    X -= side * .026 * nos
    Y -= .026 * nos
    lipk = np.exp(-((ang - .13) / .13) ** 2) * smooth(.12, .30, Z) * smooth(1.12, 1.03, Z)
    X += side * .014 * lipk
    # placas do labio
    X += side * .0045 * lipk * np.cos(Z * 2 * np.pi / .072)
    out = np.stack([X, Y, Z], -1)
    # ceu da boca: volta por dentro, abaulado para cima
    k = np.linspace(0, 1, ni + 1)[1:]
    xi = X[:, -1:] + (X[:, :1] - X[:, -1:]) * k
    rise = np.sin(np.pi * k) * np.minimum(.085, (t - l) * .45)[:, None]
    lipin = .02 * np.minimum(1, np.minimum(k, 1 - k) / .1)
    yi = l[:, None] + rise + lipin * (t - l)[:, None]
    inn = np.stack([xi, yi, np.repeat(z[:, None], ni, 1)], -1)
    P = np.concatenate([out, inn], 1)
    v = np.concatenate([th / np.pi * .74, .74 + k * .26])
    return P, z, v, no


def head_lower(nz=44, no=28, ni=12):
    z = np.concatenate([np.linspace(-.12, .92, nz - 10), 1.10 - .18 * np.cos(np.linspace(0, np.pi / 2, 11))[1:]])
    z[-1] = 1.10
    w = curve(WIDE, np.minimum(z * 1.018, 1.12)) * .955
    l, d = curve(LIP, z) - .004, curve(DEEP, z)
    th = np.linspace(0, np.pi, no + 1)
    e = 2 / 2.5
    c, s = np.cos(th), np.sin(th)
    X = -w[:, None] * np.sign(c) * np.abs(c) ** e
    Y = l[:, None] - d[:, None] * s ** e
    Z = np.repeat(z[:, None], no + 1, 1)
    ang = np.minimum(th, np.pi - th)[None, :]
    lipk = np.exp(-((ang - .16) / .15) ** 2) * smooth(.14, .32, Z) * smooth(1.10, 1.0, Z)
    X += np.sign(X) * (.012 + .004 * np.cos(Z * 2 * np.pi / .072 + 1)) * lipk
    Y += .012 * np.exp(-((ang - np.pi / 2) / .16) ** 2) * smooth(.35, .6, Z)  # sulco do queixo
    out = np.stack([X, Y, Z], -1)
    k = np.linspace(0, 1, ni + 1)[1:]
    xi = X[:, -1:] + (X[:, :1] - X[:, -1:]) * k
    sink = np.sin(np.pi * k) * np.minimum(.05, d * .45)[:, None]
    yi = l[:, None] - sink - .02 * d[:, None] * np.minimum(1, np.minimum(k, 1 - k) / .1)
    P = np.concatenate([out, np.stack([xi, yi, np.repeat(z[:, None], ni, 1)], -1)], 1)
    v = np.concatenate([th / np.pi * .74, .74 + k * .26])
    return P, z, v, no


def one(j, n):
    J = np.zeros((n, 4)); J[:, 0] = j
    Wt = np.zeros((n, 4)); Wt[:, 0] = 1
    return J, Wt


def build(c):
    m, eye = Mesh(), Mesh()
    N, L, H = c["bones"], c["length"], c["head"]
    q_ = c.get("fine", FULL)
    HS = H * np.array([c.get("slim", 1), 1, 1])  # cabeca mais estreita
    UP, LOW = head_upper(*q_["up"]), head_lower(*q_["low"])
    nu, nl = q_["up"][1], q_["low"][1]
    HEAD, JAW, T1, FANG = N, N + 1, N + 2, N + 5
    gap = L / (N - 1)
    uv_body = lambda s, v: np.stack([np.clip(s / L * STRIP - np.minimum(np.floor(s / L * STRIP), STRIP - 1), 0, 1), v], -1)
    # --- corpo: um tubo por faixa do atlas
    around = q_["around"]
    a = np.linspace(0, 2 * np.pi, around + 1)  # 0 = barriga, pi = costas
    for k in range(STRIP):
        s = np.linspace(k * L / STRIP, (k + 1) * L / STRIP, q_["seg"])
        if k == 0:  # entra na cabeca
            s = np.concatenate([[-.24, -.12], s])
        r = curve(c["girth"], s)
        r = np.where(s < 0, r * .86, r)
        x = np.sin(a)[None] * r[:, None] * 1.05
        y = -np.cos(a)[None] * r[:, None]
        y = np.where(y < 0, y * .86, y * (1 + .05 * np.exp(-((np.abs(a - np.pi)) / .35) ** 2)))  # barriga chata, lombo marcado
        P = np.stack([x, y, -np.repeat(s[:, None], around + 1, 1)], -1)
        u = np.clip((s - k * L / STRIP) / (L / STRIP), 0, 1)
        U = (PAD + u * (W - 2 * PAD)) / W
        V = (k * ROWS + PAD + a / (2 * np.pi) * (ROWS - 2 * PAD)) / W
        UV = np.stack(np.broadcast_arrays(U[:, None], V[None]), -1)
        UV2 = np.stack(np.broadcast_arrays((s / .9)[:, None], (a / (2 * np.pi) * .96)[None]), -1)
        b = np.clip(s / gap, 0, N - 1)
        i0 = np.minimum(np.floor(b), N - 2)
        f = b - i0
        J = np.zeros((len(s), around + 1, 4)); Wt = np.zeros_like(J)
        J[..., 0], J[..., 1] = i0[:, None], i0[:, None] + 1
        f = smooth(0, 1, f) * .5 + f * .5
        Wt[..., 0], Wt[..., 1] = 1 - f[:, None], f[:, None]
        m.grid(P, UV, UV2, J, Wt)
        if k == 0:  # fundo da garganta: um funil escuro
            q = np.array([1, .75, .4, .001])[:, None, None]
            F_ = P[0][None] * [1, 1, 0] * q + np.array([0, 0, .24]) - np.array([0, 0, .22]) * (1 - q)
            J, Wt = one(HEAD, 4 * (around + 1))
            m.grid(F_, np.broadcast_to(PATCH["throat"], F_.shape[:2] + (2,)), np.broadcast_to([0, .985], F_.shape[:2] + (2,)), J, Wt, flip=THROAT)
    # --- cabeca
    for (P, z, v, no), jb, x0 in ((UP, HEAD, 0), (LOW, JAW, W // 2)):
        n1, n2 = P.shape[:2]
        U = (x0 + PAD + (z + .12) / 1.24 * (W // 2 - 2 * PAD)) / W
        V = (HEAD_Y + PAD + v * (HEAD_H - 2 * PAD)) / W
        UV = np.stack(np.broadcast_arrays(U[:, None], V[None]), -1)
        v2 = np.full(n2, .985)  # a cabeca tem as placas dela: sem as escamas do corpo
        UV2 = np.stack(np.broadcast_arrays((-z * H / .62)[:, None], v2[None]), -1).copy()
        J = np.zeros((n1, n2, 4)); Wt = np.zeros_like(J)
        J[..., 0], Wt[..., 0] = jb, 1
        if jb == JAW:  # a garganta acompanha metade da mandibula
            k = smooth(-.10, .30, z)
            Wt[..., 0], J[..., 1], Wt[..., 1] = k[:, None], HEAD, 1 - k[:, None]
        m.grid(P * HS, UV, UV2, J, Wt)
    # --- pele esticada no canto da boca
    pu, pl = UP[0], LOW[0]
    zu, zl = UP[1], LOW[1]
    for sd in (0, 1):
        zz = np.linspace(.17, .50, 8)
        up = np.stack([np.interp(zz, zu, pu[:, 0 if sd == 0 else nu, q]) for q in range(3)], -1)
        lo = np.stack([np.interp(zz, zl, pl[:, nl if sd == 0 else 0, q]) for q in range(3)], -1)
        ks = np.linspace(0, 1, 6)
        fold = np.sin(np.pi * ks)[None, :, None] * np.array([.10, 0, 0]) * (-1 if sd == 0 else 1)
        P = (up[:, None] * (1 - ks[None, :, None]) + lo[:, None] * ks[None, :, None])
        P = P * [.93, 1, 1] + fold * np.linspace(.25, 1.0, 8)[:, None, None]
        J = np.zeros((8, 6, 4)); Wt = np.zeros_like(J)
        J[..., 0], J[..., 1] = HEAD, JAW
        # a frente da pele fica no fundo da boca: so estica perto do canto
        Wt[..., 0], Wt[..., 1] = 1 - ks[None], ks[None]
        P[..., 2] -= np.sin(np.pi * ks)[None] * np.linspace(0, .16, 8)[:, None]
        UV = np.broadcast_to(PATCH["mouth"], (8, 6, 2))
        for fl in (False, True):
            m.grid(P * HS, UV, np.broadcast_to([.0, .985], (8, 6, 2)), J, Wt, flip=fl)
    # --- dentes: quatro presas e uma fileira recurvada
    def cone(at, dr, ln, r, back, bone):
        nr = 7
        t = np.linspace(0, 1, 5)
        an = np.linspace(0, 2 * np.pi, nr + 1)
        ax = at + np.outer(t, dr) * ln + np.outer(t ** 2, [0, 0, -back * ln])
        rr = r * (1 - t) ** .8
        rr[-1] = 0
        P = ax[:, None] + np.stack([np.outer(rr, np.cos(an)), np.zeros((5, nr + 1)), np.outer(rr, np.sin(an))], -1)
        J, Wt = one(bone, 5 * (nr + 1))
        UV = np.broadcast_to(PATCH["tooth"], P.shape[:2] + (2,))
        m.grid(P * HS, UV, np.broadcast_to([0, .985], UV.shape), J, Wt)
    for sd in (-1, 1):
        for i, z0 in enumerate(np.linspace(.42, 1.0, 9)):
            big = {7: 1.0, 5: .55}.get(i, .32)
            if c.get("few") and i != 7:
                continue  # so as presas
            if c.get("slim") and i == 8:
                continue  # no focinho estreito o da ponta furava o labio
            x0 = np.interp(z0, zu, np.abs(pu[:, 0, 0])) * .86
            y0 = np.interp(z0, zu, pu[:, 0, 1]) + .018
            cone(np.array([sd * x0, y0, z0]), np.array([0, -1., 0]), .05 + .15 * big, .014 + .020 * big, .45, FANG)
            x0 = np.interp(z0 - .02, zl, np.abs(pl[:, 0, 0])) * .84
            y0 = np.interp(z0 - .02, zl, pl[:, 0, 1]) - .016
            big = {8: .55}.get(i, .24)
            cone(np.array([sd * x0, y0, z0 - .02]), np.array([0, 1., 0]), .05 + .11 * big, .012 + .014 * big, .4, JAW)
    # --- lingua partida
    for sd in (-1, 1):
        t = np.linspace(0, 1, 13)
        zt = .55 + t * .95
        wd = np.interp(t, [0, .55, .62, 1], [.034, .026, .016, .002])
        cx = sd * (np.where(t < .55, wd * .5, .013 + (t - .55) / .45 * .10))
        P = np.stack([np.stack([cx + s_ * wd * .55, np.full_like(t, -.075) + (.006 if abs(s_) < .1 else 0), zt], -1) for s_ in (-1., 0., 1.)], 1)
        J = np.zeros((13, 3, 4)); Wt = np.zeros_like(J)
        q = np.clip(t * 2.999, 0, 2)
        i0 = np.minimum(np.floor(q), 1)
        J[..., 0], J[..., 1] = (T1 + i0)[:, None], (T1 + i0 + 1)[:, None]
        Wt[..., 0], Wt[..., 1] = (1 - (q - i0))[:, None], (q - i0)[:, None]
        for fl in (False, True):
            m.grid(P * H, np.broadcast_to(PATCH["tongue"], (13, 3, 2)), np.broadcast_to([0, .985], (13, 3, 2)), J, Wt, flip=fl)
    # --- olhos
    for sd in (-1, 1):
        la, lo = np.linspace(0, np.pi, q_["eye"][0]), np.linspace(0, 2 * np.pi, q_["eye"][1])
        axis = np.array([sd * .93, .16, .33]); axis /= np.linalg.norm(axis)
        up = np.array([0, 1., 0]); s1 = np.cross(up, axis); s1 /= np.linalg.norm(s1); up = np.cross(axis, s1)
        d = np.cos(la)[:, None, None] * axis + np.sin(la)[:, None, None] * (np.cos(lo)[None, :, None] * s1 + np.sin(lo)[None, :, None] * up)
        P = EYE * [sd * c.get("slim", 1), 1, 1] + d * .061
        UV = .5 + .5 * np.stack([np.sin(la)[:, None] * np.cos(lo)[None], -np.sin(la)[:, None] * np.sin(lo)[None]], -1)
        UV = np.where((la > np.pi / 2)[:, None, None], .5 + (UV - .5) / np.maximum(np.linalg.norm(UV - .5, axis=-1, keepdims=True), 1e-6) * .5, UV)
        J, Wt = one(HEAD, len(la) * len(lo))
        eye.grid(P * H, UV, UV, J, Wt)
    rest = [np.array([0, 0, -i * gap]) for i in range(N)]
    rest += [np.zeros(3), HINGE * H] + [np.array([0, -.075, z_]) * H for z_ in (.55, 1.02, 1.5)] + [np.array([0, -.02, .7]) * H]
    names = ["Corpo_%02d" % i for i in range(N)] + ["Cabeca", "Mandibula", "Lingua_1", "Lingua_2", "Lingua_3", "Presas"]
    return m, eye, rest, names


THROAT = False  # o funil da garganta olha para a boca


def spot_uv(x, y):
    return np.array([(x + .5) / W, (y + .5) / W])


# amostras de cor lisa: um quadradinho no fim da faixa 3 (ponta da cauda, invisivel)
PATCH = {k: spot_uv(W - 24, HEAD_Y - 24 - 40 * i) for i, k in enumerate(["mouth", "tooth", "tongue", "throat"])}


# ------------------------------------------------------------------ texturas

def height_to_normal(h, k, wrap=False):
    if wrap:
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
        dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    else:
        dy, dx = np.gradient(h); dx = dx * 2 * k; dy = dy * 2 * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * .5 + .5) * 255).round().astype(np.uint8)


def mixc(a, b, k):
    return a + (np.asarray(b, float) - a) * k[..., None]


def body_paint(c, s, a, rng):
    """s em metros a partir do pescoco, a = 0 barriga .. pi costas .. 2pi"""
    h, w = s.shape
    back = np.abs(a - np.pi)  # 0 nas costas, pi na barriga
    sgn = np.sign(a - np.pi)
    r = curve(c["girth"], s)
    n1, n2, n3 = (noise2(h, w, q, q * .55, rng, True) for q in (26, 9, 60))
    col = np.empty((h, w, 3)); col[:] = c["base"]
    col = mixc(col, c["flank"], smooth(.85, 1.75, back + .10 * n1) * .85)
    col = mixc(col, c["belly"], smooth(1.95, 2.35, back + .06 * n1))
    col *= (1 + .09 * n3 + .05 * n2)[..., None]
    st = c["step"] * np.clip(r / .45, .35, 1.1)
    # fase que respeita a grossura: manchas menores na cauda
    fine = np.linspace(-.3, c["length"], 4000)
    cum = np.cumsum(1 / (c["step"] * np.clip(curve(c["girth"], np.maximum(fine, 0)) / .45, .35, 1.1))) * (fine[1] - fine[0])
    ph = np.interp(s, fine, cum)
    warp = .07 * n1
    def blob(phase, b0, rx, ry, side):
        q = ph + phase
        k = np.round(q)
        jit = np.sin(k * 12.9898 + side * 4.1)  # cada mancha um pouco diferente
        dx = (q - k + .10 * jit + warp * .7) / rx
        dy = (back * np.where(sgn == side, 1, -1) - b0 - .07 * jit) / (ry * (1 + .16 * np.sin(k * 7.7)))
        return np.sqrt(dx ** 2 + dy ** 2) + .10 * n2
    black = np.array(c["spot"], float)
    for side, phase in ((1, 0.0), (-1, .5)):
        d = blob(phase, .47, .37, .43, side)  # duas fileiras alternadas nas costas
        col = mixc(col, np.array(c["base"]) * .62, smooth(1.32, 1.02, d) * .7)
        col = mixc(col, black, smooth(1.03, .90, d))
        col = mixc(col, np.array(c["base"]) * .55, smooth(.55, .15, d) * .55)
        e = blob(phase + .5, 1.47, .29, .235, side)  # olhos amarelos no flanco
        col = mixc(col, black, smooth(1.42, 1.28, e))
        col = mixc(col, c["ring"], smooth(1.0, .84, e))
        col = mixc(col, np.array(c["ring"]) * .60, smooth(.45, .10, e) * .8)
    # placas da barriga com marcas escuras espalhadas
    bl = smooth(2.15, 2.4, back)
    q = ph * 2.0 + np.where(sgn > 0, .5, 0)
    bk = np.floor(q)
    on = np.sin(bk * 78.233 + sgn * 3) > .05
    dd = np.maximum(np.abs(q - bk - .5) / .30, np.abs(back - 2.68) / .30) + .16 * n2
    col = mixc(col, black * 1.6, smooth(1.0, .8, dd) * on * bl * .85)
    return col


def rings(ph, wob):
    """Cor dos aneis: 0 vermelho, 1 preto, 2 creme (fase 0..1 = uma triade)."""
    q = (ph + wob) % 1
    edge = [(.0, 0), (.44, 1), (.565, 2), (.640, 1), (.795, 2), (.870, 1), (1.0, 0)]
    red, blk, pal = np.zeros(q.shape), np.zeros(q.shape), np.zeros(q.shape)
    for (a, k), (b, _) in zip(edge[:-1], edge[1:]):
        on = smooth(a - .006, a + .006, q) * (1 - smooth(b - .006, b + .006, q))
        (red, blk, pal)[k][:] += on
    return red, blk, pal


def ring_paint(c, s, a, rng):
    h, w = s.shape
    n1, n2, n3 = (noise2(h, w, q, q * .55, rng, True) for q in (22, 5, 60))
    red, blk, pal = rings((s + .02) / c["step"], .006 * n1 + .003 * n2)
    back = np.abs(a - np.pi)
    col = np.empty((h, w, 3)); col[:] = c["base"]
    col = mixc(col, c["belly"], smooth(1.9, 2.5, back) * .6)
    # escamas vermelhas de ponta escura nas costas
    col = mixc(col, (92, 10, 8), np.clip(.30 + .34 * n2, 0, .8) * smooth(1.9, .7, back))
    col = mixc(col, c["pale"], np.clip(pal, 0, 1))
    col = mixc(col, c["spot"], np.clip(blk, 0, 1))
    return col * (1 + .07 * n3 + .04 * n2)[..., None]


def ring_head(c, z, ang, n1, n2, n3):
    """Focinho preto, faixa creme, capuz preto com os olhos, gola creme e a nuca vermelha."""
    col = np.empty(z.shape + (3,)); col[:] = c["base"]
    e = z + .012 * n1 + .05 * np.cos(ang * 2)  # as faixas dobram para a frente no alto
    band = lambda a, b: smooth(a - .008, a + .008, e) * (1 - smooth(b - .008, b + .008, e))
    col = mixc(col, c["pale"], band(.14, .27))
    col = mixc(col, c["spot"], band(.27, .78))
    col = mixc(col, c["pale"], band(.78, .93))
    col = mixc(col, c["spot"], band(.93, 2.0))
    return col * (1 + .07 * n3 + .05 * n2)[..., None]


def scales(c, rng):
    """Uma volta de escamas em 0,9 m de corpo: repete ao longo do comprimento."""
    w, h = 512, 1024
    y, x = np.mgrid[0:h, 0:w]
    u, v = x / w, y / h / .96  # v: 0 barriga .. .5 costas .. 1
    H_ = np.zeros((h, w)); tone = np.ones((h, w))
    ac, al = 34, 10  # escamas em volta / no comprimento
    best = np.full((h, w), 9.0); hh = np.zeros((h, w)); tn = np.zeros((h, w))
    r = rng.random((ac * 2 + 4, al * 2))
    for oy in (0, .5):  # losangos em fileiras alternadas, cada um cobrindo o de tras
        q1, q2 = u * al + oy, v * ac + oy
        k1, k2 = np.floor(q1), np.floor(q2)
        dx, dy = q1 - k1 - .5, q2 - k2 - .5
        d = np.abs(dx) + np.abs(dy)  # losango
        d = .72 * d * 2 + .28 * 2 * np.sqrt(dx ** 2 + dy ** 2)
        cap = np.clip(1 - d ** 3.2, 0, 1)
        ht = cap * (.80 + .35 * dx) + .16 * np.exp(-(dy / .06) ** 2) * cap  # quilha leve
        take = d < best
        best = np.where(take, d, best)
        hh = np.where(take, ht, hh)
        tn = np.where(take, r[(k2 * 2 + (oy > 0)).astype(int) % (ac * 2), (k1 * 2 + (oy > 0)).astype(int) % (al * 2)], tn)
    H_ = hh
    tone = .72 + .26 * smooth(.0, .5, hh) + .10 * (tn - .5)
    # barriga: placas largas, atravessadas
    bv = np.minimum(v, 1 - v)
    bk = smooth(.135, .120, bv)
    q = u * 8
    f = q - np.floor(q)
    plate = smooth(0, .10, f) * (1 - .55 * f)
    H_ = H_ * (1 - bk) + plate * bk
    tone = tone * (1 - bk) + (.74 + .24 * smooth(0, .14, f)) * bk
    H_[y / h > .965] = .5
    tone[y / h > .965] = 1
    nm = height_to_normal(gaussian_filter(H_, .8, mode="wrap") * 1.0, 5.5, True)
    nm[y / h > .972] = (128, 128, 255)
    return (np.clip(tone, 0, 1) * 255).astype(np.uint8), nm


def save_scales(c, rng, out):
    tone, nd = scales(c, rng)
    # a transparencia diz quanto as escamas valem: nada na faixa lisa (cabeca, boca)
    al = np.full(tone.shape, 218, np.uint8)
    al[int(1024 * .962):] = 0
    Image.fromarray(np.dstack([tone, tone, tone, al])).save(out + "_escamas.png", optimize=True)
    Image.fromarray(nd).save(out + "_escamas_relevo.png", optimize=True)


def paint(c, out):
    rng = np.random.default_rng(c["seed"])
    img = np.zeros((W, W, 3)); hei = np.zeros((W, W)); L = c["length"]
    for k in range(STRIP):
        y, x = np.mgrid[0:ROWS, 0:W]
        s = (k + (x - PAD) / (W - 2 * PAD)) * L / STRIP
        a = np.clip((y - PAD) / (ROWS - 2 * PAD), 0, 1) * 2 * np.pi
        img[k * ROWS:(k + 1) * ROWS] = (ring_paint if c.get("paint") == "aneis" else body_paint)(c, s, a, rng)
        # musculos: ondas largas sob a pele
        back = np.abs(a - np.pi)
        hei[k * ROWS:(k + 1) * ROWS] = 5 * np.sin(s * 2 * np.pi / .30 + np.cos(a) * 1.2) * smooth(.3, 1.2, back) * smooth(2.3, 1.7, back) + 3 * noise2(ROWS, W, 14, 8, rng, True)
    # --- cabeca
    HW = W // 2
    y, x = np.mgrid[0:HEAD_H, 0:HW]
    z = (x - PAD) / (HW - 2 * PAD) * 1.24 - .12
    v = np.clip((y - PAD) / (HEAD_H - 2 * PAD), 0, 1)
    n1, n2, n3 = (noise2(HEAD_H, HW, q, q, rng) for q in (30, 7, 70))
    base, black = np.array(c["base"], float), np.array(c["spot"], float)
    pink = mixc(np.full((HEAD_H, HW, 3), c["throat"], float), c["mouth"], smooth(.02, .50, z)) * (1 + .07 * n1)[..., None]
    for part in (0, 1):
        o = np.clip(v / .74, 0, 1)
        ang = np.minimum(o, 1 - o) * np.pi  # 0 no labio .. pi/2 no meio
        if part == 0:
            col = np.empty((HEAD_H, HW, 3)); col[:] = base * 1.02
            col = mixc(col, np.array(c["flank"]) * .95, smooth(.75, .22, ang) * .9)
            col = mixc(col, c["belly"], smooth(.30, .10, ang) * .75)
            col *= (1 + .08 * n3 + .05 * n2)[..., None]
            # alto da cabeca: escudo escuro em forma de lanca
            sh = smooth(.0, .07, .30 + .28 * smooth(1.05, .1, z) - (np.pi / 2 - ang) + .02 * n1) * smooth(1.06, .90, z)
            col = mixc(col, black * 1.7, sh * .80)
            col = mixc(col, base * 1.25, smooth(.045, .0, np.abs(np.pi / 2 - ang)) * smooth(.95, .6, z) * .8)
            # faixa escura atras do olho, com filete ocre, como na sucuri de verdade
            line = .62 - (EYE[2] - z) * .72
            wd = .085 + .20 * np.clip((EYE[2] - z) / .6, 0, 1)
            d = np.abs(ang - line + .015 * n1) / wd
            on = smooth(EYE[2] + .02, EYE[2] - .04, z) * smooth(.02, .16, z)
            col = mixc(col, c["stripe"], smooth(1.75, 1.55, d) * on)
            col = mixc(col, np.array(c["mark"], float), smooth(1.12, .96, d) * on)
            # risco escuro que desce da frente do olho ate o labio
            d = np.abs(z - (EYE[2] + .065 + (.62 - ang) * .16)) / (.012 + .026 * smooth(.05, .62, ang))
            col = mixc(col, np.array(c["mark"], float), smooth(1.15, .85, d) * (ang < .70))
            d = np.hypot((z - EYE[2]) / .098, (ang - .62) / .30)  # orbita
            col = mixc(col, np.array(c["mark"]) * .55, smooth(1.18, .95, d))
            lab = np.abs(((z / .072) % 1) - .5) * 2
            col = mixc(col, black * 1.5, smooth(.80, .97, 1 - lab + 0) * smooth(.36, .28, ang) * smooth(.2, .32, z) * .75)
            nd = np.hypot((z - 1.015) / .022, (ang - .98) / .13)
            col = mixc(col, black, smooth(1.2, .8, nd))
            for i in range(5):  # fossetas de calor
                pd = np.hypot((z - (.78 + i * .056)) / .013, (ang - .20) / .055)
                col = mixc(col, black, smooth(1.2, .7, pd) * .9)
        else:
            col = np.empty((HEAD_H, HW, 3)); col[:] = c["belly"]
            col *= (1 + .06 * n3 + .04 * n2)[..., None]
            col = mixc(col, np.array(c["flank"]) * .9, smooth(.55, .15, ang) * .8)
            lab = np.abs(((z / .072 + .5) % 1) - .5) * 2
            col = mixc(col, black * 1.5, smooth(.80, .97, 1 - lab) * smooth(.42, .32, ang) * smooth(.2, .32, z) * .75)
            for z0, a0 in ((.35, .7), (.52, .95), (.70, .75), (.2, 1.1), (.86, 1.0)):
                col = mixc(col, black * 1.6, smooth(1.2, .85, np.hypot((z - z0) / .055, (ang - a0) / .17) + .12 * n2) * .85)
        if c.get("paint") == "aneis":
            col = ring_head(c, z, ang, n1, n2, n3)
            if part == 0:
                d = np.hypot((z - EYE[2]) / .098, (ang - .62) / .30)
                col = mixc(col, (4, 3, 4), smooth(1.18, .95, d))
                nd = np.hypot((z - 1.015) / .022, (ang - .98) / .13)
                col = mixc(col, (4, 3, 4), smooth(1.2, .8, nd))
        # relevo: placas irregulares
        pts = np.stack([rng.uniform(-60, HW + 60, 900), rng.uniform(-60, HEAD_H * .74 + 30, 900)], -1)
        for _ in range(3):  # espalha por igual
            g = np.stack(np.meshgrid(np.arange(0, HW, 6), np.arange(0, int(HEAD_H * .74), 6)), -1).reshape(-1, 2)
            near = cKDTree(pts).query(g)[1]
            cnt = np.bincount(near, minlength=len(pts))
            ok = cnt > 0
            for q in (0, 1):
                pts[ok, q] = (np.bincount(near, g[:, q], len(pts))[ok] / cnt[ok])
        d, _ = cKDTree(pts).query(np.stack([x, y], -1).reshape(-1, 2), 2)
        cell = smooth(0, 9, (d[:, 1] - d[:, 0]).reshape(x.shape))
        rel = cell * 5
        col *= (.80 + .20 * cell)[..., None]
        inside = smooth(.735, .745, v)
        edge = smooth(.715, .74, v) + smooth(.028, .0, v)
        col = mixc(col, np.array(c["mouth"]) * .8, np.clip(edge, 0, 1))
        ribs = .5 + .5 * np.sin(z * 2 * np.pi / .055)
        pk = pink * (.86 + .14 * ribs)[..., None]
        col = col * (1 - inside[..., None]) + pk * inside[..., None]
        rel = rel * (1 - np.clip(edge + inside, 0, 1)) + ribs * 4 * inside
        x0 = part * HW
        img[HEAD_Y:, x0:x0 + HW] = col
        hei[HEAD_Y:, x0:x0 + HW] = rel
    for k, name in (("mouth", "mouth"), ("tooth", "tooth"), ("tongue", None), ("throat", "throat")):
        cc = c[name] if name else (96, 20, 26)
        px, py = (PATCH[k] * W).astype(int)
        img[py - 18:py + 18, px - 20:px + 20] = cc
        hei[py - 18:py + 18, px - 20:px + 20] = 0
    cor = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    if c.get("tex"):
        cor = cor.resize((c["tex"],) * 2, Image.LANCZOS)
    cor.save(out + "_cor.png", optimize=True)
    nm = height_to_normal(gaussian_filter(hei, .8), .22)
    Image.fromarray(nm).resize((1024, 1024), Image.LANCZOS).save(out + "_relevo.png", optimize=True)
    if not c.get("shared_scales"):  # senao usa as da sucuri (ver "scales" na ficha)
        save_scales(c, rng, out)
    # olho: ambar com a fenda
    y, x = (np.mgrid[0:128, 0:128] + .5) / 64 - 1
    r = np.hypot(x, y)
    e = np.empty((128, 128, 3)); e[:] = c["eye"]
    an = np.arctan2(y, x)
    e *= (.80 + .2 * np.sin(an * 23) * smooth(.2, .8, r))[..., None]
    e = mixc(e, np.array(c["eye"]) * [.75, .30, .1], smooth(.35, .80, r))
    e = mixc(e, (18, 4, 6), smooth(.78, .92, r))
    slit = np.abs(x) / np.maximum(.15 * np.sqrt(np.clip(1 - (y / .86) ** 2, 0, 1)), 1e-3)
    e = mixc(e, (4, 2, 4), smooth(1.15, .85, slit) * (np.abs(y) < .86))
    Image.fromarray(np.clip(e, 0, 255).astype(np.uint8)).save(out + "_olho.png")


# ---------------------------------------------------------------------- glb

def write(path, m, eye, rest, names):
    buf, views, acc = b"", [], []

    def add(a, typ, comp, target=None, mm=False):
        nonlocal buf
        buf += b"\0" * (-len(buf) % 4)
        raw = a.tobytes()
        views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(raw), **({"target": target} if target else {})})
        d = {"bufferView": len(views) - 1, "componentType": comp, "count": len(a), "type": typ}
        if mm:
            d["min"], d["max"] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(d)
        buf += raw
        return len(acc) - 1
    prims, tris = [], 0
    for i, part in enumerate((m, eye)):
        p, uv, uv2, j, w, f = part.done()
        n = normals(p, f)
        tris += len(f)
        F = np.float32
        prims.append({"attributes": {
            "POSITION": add(p.astype(F), "VEC3", 5126, 34962, True), "NORMAL": add(n.astype(F), "VEC3", 5126, 34962),
            "TEXCOORD_0": add(uv.astype(F), "VEC2", 5126, 34962), "TEXCOORD_1": add(uv2.astype(F), "VEC2", 5126, 34962),
            "JOINTS_0": add(j.astype(np.uint8), "VEC4", 5121, 34962), "WEIGHTS_0": add(w.astype(F), "VEC4", 5126, 34962)},
            "indices": add(f.astype(np.uint32).reshape(-1), "SCALAR", 5125, 34963), "material": i})
    inv = np.repeat(np.eye(4)[None], len(rest), 0)
    inv[:, 3, :3] = -np.array(rest)  # por colunas, como o gltf pede
    ib = add(inv.astype(np.float32), "MAT4", 5126)
    nb = len(rest)
    nodes = [{"name": n, "translation": [float(q) for q in r]} for n, r in zip(names, rest)]
    nodes += [{"name": "Raiz", "children": list(range(nb))}, {"name": "Cobra", "mesh": 0, "skin": 0}]
    g = {"asset": {"version": "2.0", "generator": "tools/cobras/cobra.py"}, "scene": 0,
         "scenes": [{"nodes": [nb, nb + 1]}], "nodes": nodes,
         "skins": [{"joints": [nb] + list(range(nb)), "inverseBindMatrices": None, "skeleton": nb}],
         "meshes": [{"name": "Cobra", "primitives": prims}],
         "materials": [{"name": "Pele"}, {"name": "Olho"}], "accessors": acc, "bufferViews": views, "buffers": [{}]}
    # a raiz tambem e uma junta (nao mexe em nada): os numeros dos ossos andam um
    inv = np.concatenate([np.eye(4)[None], inv])
    g["skins"][0]["inverseBindMatrices"] = add(inv.astype(np.float32), "MAT4", 5126)
    g["buffers"][0]["byteLength"] = len(buf)
    js = json.dumps(g, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    buf += b"\0" * (-len(buf) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(buf), 0x004E4942) + buf)
    print(path, tris, "triangulos", nb, "ossos")


if __name__ == "__main__":
    who = sys.argv[1]
    c = COBRAS[who]
    d = "assets/characters/cobras/%s/" % who
    os.makedirs(d, exist_ok=True)
    m, eye, rest, names = build(c)
    for part in (m, eye):  # conta a raiz
        part.j = [j + (w > 0) for j, w in zip(part.j, part.w)]
    write(d + who + ".glb", m, eye, rest, names)
    if "--malha" not in sys.argv and not c.get("only_mesh"):
        paint(c, d + who)
