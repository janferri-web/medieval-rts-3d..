"""Mamba-negra: o modelo do usuario (parado, em S, sem ossos) vira uma cobra de
invocacao: endireita o corpo, engrossa, corta a boca, faz o lado de dentro dela,
presas, lingua e olhos, e poe os mesmos ossos de tools/cobras/cobra.py.
Uso: python3 tools/cobras/mamba.py modelo.glb
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cobra import Mesh, curve, smooth, write

LENGTH, BONES = 6.0, 36  # corpo, do pescoco a ponta da cauda
NECK = .150  # onde acaba a cabeca, em medidas do modelo original
HK = 5.6  # aumento da cabeca
ROLL = .087
# raio do corpo ja pronto (metros a partir do pescoco): a mesma lista vai na ficha
GIRTH = [(0, .205), (.35, .20), (.9, .225), (1.7, .27), (2.7, .285), (3.6, .265), (4.5, .20), (5.2, .125), (5.7, .06), (6.0, .015)]
MOUTH = [(-.045, -.0160), (-.02, -.0140), (.02, -.0085), (.066, -.0030)]  # linha da boca: s -> altura
CORNER = .066
EDGE = .155  # arestas maiores que isto (m) sao partidas, para arredondar
T = 1024
PATCH = {"mouth": (503, 88, 40, (30, 31, 40)), "tooth": (946, 399, 34, (238, 232, 208)), "tongue": (959, 796, 30, (34, 26, 32)), "throat": (604, 970, 26, (9, 9, 13))}


def read(src):
    b = open(src, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    o = 28 + n

    def acc(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        t = {5126: "f4", 5125: "u4", 5123: "u2"}[a["componentType"]]
        k = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        return np.frombuffer(b, "<" + t, a["count"] * k, o + v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, k)
    p = j["meshes"][0]["primitives"][0]
    im = []
    for i in j["images"]:
        v = j["bufferViews"][i["bufferView"]]
        im.append(Image.open(io.BytesIO(b[o + v.get("byteOffset", 0):][:v["byteLength"]])).convert("RGB"))
    return acc(p["attributes"]["POSITION"]).astype(float), acc(p["attributes"]["TEXCOORD_0"]).astype(float), acc(p["indices"]).reshape(-1, 3).astype(int), im


def straighten(P, F):
    """(lado, altura, s) de cada vertice em volta da linha central; s = 0 perto do focinho."""
    u, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True)
    inv = inv.ravel()
    f = inv[F]
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    G = coo_matrix((np.linalg.norm(u[e[:, 0]] - u[e[:, 1]], axis=1), (e[:, 0], e[:, 1])), shape=(len(u),) * 2).tocsr()
    G = G.maximum(G.T)
    far = lambda i: dijkstra(G, indices=i)
    tail = far(u[:, 1].argmax()).argmax()
    dt = far(tail)
    nose = dt.argmax()
    dn = far(nose)
    geo = (dn + dn.max() - dt) / 2
    ks = np.linspace(geo.min() + .02, geo.max() - .004, 70)
    C = np.array([u[abs(geo - k) < .018].mean(0) if (abs(geo - k) < .018).sum() > 3 else u[abs(geo - k).argsort()[:4]].mean(0) for k in ks])
    for _ in range(4):  # centro de cada corte
        t = np.gradient(gaussian_filter1d(C, 1.0, axis=0, mode="nearest"), axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        for i in range(1, len(C) - 1):
            a = ((u - C[i]) @ t[i])[f]
            seg = []
            for q in np.where((abs(geo[f].mean(1) - ks[i]) < .10) & (a.min(1) < 0) & (a.max(1) > 0))[0]:
                pt = [u[f[q, k]] + (u[f[q, k - 2]] - u[f[q, k]]) * (a[q, k] / (a[q, k] - a[q, k - 2])) for k in range(3) if (a[q, k] < 0) != (a[q, k - 2] < 0)]
                if len(pt) == 2:
                    seg.append(pt)
            if len(seg) > 3:
                seg = np.array(seg)
                w = np.linalg.norm(seg[:, 0] - seg[:, 1], axis=1)
                C[i] = (seg.mean(1) * w[:, None]).sum(0) / w.sum()
        C = gaussian_filter1d(C, .8, axis=0, mode="nearest")
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    sp = CubicSpline(L, C)
    s = np.linspace(0, L[-1], 2400)
    c, t = sp(s), -sp(s, 1)
    t /= np.linalg.norm(t, axis=1)[:, None]
    up = np.array([0, 1., 0]) - t * t[:, 1:2]
    up /= np.linalg.norm(up, axis=1)[:, None]
    x = np.cross(up, t)
    d = np.linalg.norm(P[:, None] - c[None, ::8], axis=2) + abs(geo[inv][:, None] - geo.min() - s[None, ::8] * (geo.max() - geo.min()) / L[-1]) * .25
    i = d.argmin(1) * 8
    best = np.full(len(P), 1e9)
    bi = i.copy()
    for k in range(-30, 31):
        q = np.clip(i + k, 0, len(s) - 1)
        dd = abs(np.einsum("ij,ij->i", P - c[q], t[q]))
        m = dd < best
        best[m], bi[m] = dd[m], q[m]
    o = P - c[bi]
    return np.stack([np.einsum("ij,ij->i", o, x[bi]), np.einsum("ij,ij->i", o, up[bi]), s[bi] - np.einsum("ij,ij->i", o, t[bi])], 1)


def shape(Q):
    """Medidas do jogo: cabeca maior por igual; corpo no comprimento e na grossura da ficha."""
    a, b, s = Q.T
    end = s.max()
    # a cabeca veio um pouco torta: tira a inclinacao e poe o meio dela no meio
    k = 1 - smooth(NECK - .05, NECK + .08, s)
    a, b = a * np.cos(ROLL * k) + b * np.sin(ROLL * k), b * np.cos(ROLL * k) - a * np.sin(ROLL * k)
    ks = np.linspace(s.min(), NECK + .1, 26)
    mid = gaussian_filter1d(np.array([(lambda q: (q.min() + q.max()) / 2)(a[abs(s - q) < .016]) for q in ks]), 1.2, mode="nearest")
    a = a - np.interp(s, ks, mid) * k
    kz = LENGTH / (end - NECK)
    z = np.where(s < NECK, (NECK - s) * HK, -(s - NECK) * kz)
    r = np.hypot(a, b)
    ks = np.linspace(NECK - .01, end, 60)
    mean = np.array([r[abs(s - k) < .035].mean() for k in ks])
    mean = gaussian_filter1d(mean, 2, mode="nearest")
    want = curve(GIRTH, np.maximum((s - NECK) * kz, 0))
    k = want / np.maximum(np.interp(s, ks, mean), .004)
    k = HK + (k - HK) * smooth(NECK - .055, NECK + .02, s)
    return np.stack([a * k, b * k, z], 1)


def mouth_y(z):
    p = np.array(MOUTH)
    return np.interp(NECK - z / HK, p[:, 0], p[:, 1]) * HK


def split(P, UV, F, cut):
    """Parte as arestas marcadas por cut(a, b) -> fracao ou nan; malha sem furos."""
    u, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True)
    inv = inv.ravel()
    P, UV = list(P), list(UV)
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    k = np.sort(inv[e], axis=1)
    k, first = np.unique(k, axis=0, return_index=True)
    frac = cut(u[k[:, 0]], u[k[:, 1]])
    mark = {tuple(q): (g, pt) for q, g, pt in zip(k[~np.isnan(frac[0])].tolist(), frac[0][~np.isnan(frac[0])], frac[1][~np.isnan(frac[0])])}
    new = {}

    def mid(i, j):
        q = (inv[i], inv[j])
        w = mark.get((min(q), max(q)))
        if w is None:
            return -1
        if (i, j) not in new:
            g = w[0] if q[0] < q[1] else 1 - w[0]
            P.append(w[1])
            UV.append(UV[i] * (1 - g) + UV[j] * g)
            new[(i, j)] = new[(j, i)] = len(P) - 1
        return new[(i, j)]
    out = []
    for a, b, c in F.tolist():
        m = [mid(a, b), mid(b, c), mid(c, a)]
        n = sum(q >= 0 for q in m)
        if n == 0:
            out.append((a, b, c))
        elif n == 3:
            out += [(a, m[0], m[2]), (m[0], b, m[1]), (m[2], m[1], c), (m[0], m[1], m[2])]
        else:
            while not (m[0] >= 0 and m[2] < 0):
                a, b, c, m = b, c, a, [m[1], m[2], m[0]]
            if n == 1:
                out += [(a, m[0], c), (m[0], b, c)]
            else:  # ab e bc
                out += [(m[0], b, m[1]), (a, m[0], m[1]), (a, m[1], c)]
    return np.array(P), np.array(UV), np.array(out)


def round_cut(limit):
    def f(a, b):
        ra, rb = np.hypot(a[:, 0], a[:, 1]), np.hypot(b[:, 0], b[:, 1])
        m = (a + b) / 2
        d = m[:, :2] / np.maximum(np.hypot(m[:, 0], m[:, 1]), 1e-6)[:, None]
        k = np.hypot(m[:, 0], m[:, 1]) / np.maximum((ra + rb) / 2, 1e-6)
        body = (k > .75) * smooth(.45, .0, m[:, 2])  # so no corpo: a cabeca fica como veio
        m[:, :2] += (d * ((ra + rb) / 2)[:, None] - m[:, :2]) * body[:, None]
        long = np.linalg.norm(a - b, axis=1) > np.where(m[:, 2] < -4.0, limit * 1.7, limit)
        return np.where(long, .5, np.nan), m
    return f


def jaw_cut(a, b):
    ha, hb = a[:, 1] - mouth_y(a[:, 2]), b[:, 1] - mouth_y(b[:, 2])
    g = ha / np.where(abs(ha - hb) < 1e-9, 1, ha - hb)
    m = a + (b - a) * g[:, None]
    ok = (ha * hb < 0) & (m[:, 2] > (NECK - CORNER) * HK - .10)
    m[:, 1] = mouth_y(m[:, 2])
    return np.where(ok, g, np.nan), m


def patch(k, shp):
    x, y, _, _ = PATCH[k]
    return np.broadcast_to([(x + .5) / T, (y + .5) / T], shp + (2,))


def build(src):
    P, UV, F, im = read(src)
    P = shape(straighten(P, F))
    for limit in (EDGE * 1.6, EDGE):
        P, UV, F = split(P, UV, F, round_cut(limit))
    P, UV, F = split(P, UV, F, jaw_cut)
    N = BONES
    HEAD, JAW, T1, FANG = N, N + 1, N + 2, N + 5
    gap = LENGTH / (N - 1)
    zc = (NECK - CORNER) * HK
    hinge = np.array([0, mouth_y(zc), zc])
    tip = P[:, 2].max()
    m, eye = Mesh(), Mesh()
    # --- pele: cada canto de triangulo com o seu lado da boca
    cen = P[F].mean(1)
    low = np.repeat((cen[:, 1] < mouth_y(cen[:, 2])) & (cen[:, 2] > zc - .36), 3)
    c = F.reshape(-1)
    p, uv = P[c], UV[c]
    ang = (np.arctan2(p[:, 0], -p[:, 1]) % (2 * np.pi)).reshape(-1, 3)
    ang = np.where((np.ptp(ang, axis=1) > np.pi)[:, None] & (ang < np.pi), 2 * np.pi, ang).reshape(-1)
    v2 = ang / (2 * np.pi) * .96
    headz = np.repeat(cen[:, 2] > .12, 3)
    uv2 = np.stack([-p[:, 2] / .62, np.where(headz, .985, v2)], -1)
    J, Wt = np.zeros((len(p), 4)), np.zeros((len(p), 4))
    b = np.clip(-p[:, 2] / gap, 0, N - 1)
    i0 = np.minimum(np.floor(b), N - 2)
    f = b - i0
    f = smooth(0, 1, f) * .5 + f * .5
    J[:, 0], J[:, 1], Wt[:, 0], Wt[:, 1] = i0, i0 + 1, 1 - f, f
    front = p[:, 2] > 0
    J[front, 0], J[front, 1], Wt[front, 0], Wt[front, 1] = HEAD, JAW, 1, 0
    deep = smooth(0, .035, mouth_y(p[:, 2]) - p[:, 1])
    jw = np.where(low & front, np.where(p[:, 2] >= zc, 1.0, smooth(zc - .34, zc, p[:, 2]) * deep), 0)
    Wt[front, 1], Wt[front, 0] = jw[front], 1 - jw[front]
    key = np.round(np.concatenate([p, uv, uv2, J, Wt], 1), 5)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    m.p.append(p[first]); m.uv.append(uv[first]); m.uv2.append(uv2[first]); m.j.append(J[first]); m.w.append(Wt[first])
    m.f.append(inv.reshape(-1, 3)); m.n = len(first)
    # --- dentro da boca: das bordas do corte ate o meio, ceu da boca e assoalho
    lip = np.unique(np.round(P[(abs(P[:, 1] - mouth_y(P[:, 2])) < 1e-5) & (P[:, 2] >= zc - .012)], 5), axis=0)
    order = np.argsort(np.arctan2(lip[:, 0], (lip[:, 2] - zc) * .6 + .02))
    lip = lip[order]
    corner = lambda sd: np.array([[np.interp(zc, *(lambda q: (q[q[:, 2].argsort(), 2], q[q[:, 2].argsort(), 0]))(lip[lip[:, 0] * sd > 0])) * .97, mouth_y(zc), zc]])
    lip = np.concatenate([corner(-1), lip[lip[:, 2] > zc + .004], corner(1)])
    kk = np.linspace(0, 1, 6)
    for bone, sg, dp in ((HEAD, 1, .105), (JAW, -1, .075)):
        d = dp * smooth(tip + .005, tip - .20, lip[:, 2])
        G = np.stack([np.stack([lip[:, 0] * (1 - k), lip[:, 1] + sg * d * np.sin(k ** .7 * np.pi / 2), lip[:, 2] - .012 * np.sin(np.pi * k)], -1) for k in kk], 1)
        J, Wt = one(bone, G.shape[:2])
        nn = np.cross(G[1:, :-1] - G[:-1, :-1], G[:-1, 1:] - G[:-1, :-1])[..., 1].sum()
        # o ceu olha para baixo, o assoalho para cima
        m.grid(G, patch("mouth", G.shape[:2]), np.broadcast_to([0, .985], G.shape[:2] + (2,)), J, Wt, flip=bool((nn * sg) < 0))
        if sg > 0:
            up = np.concatenate([G[0], G[-1][-2::-1]])
        else:
            dn = np.concatenate([G[0], G[-1][-2::-1]])
    qs = np.linspace(0, 1, 6)
    inn = (1 - abs(up[:, 0]) / abs(up[:, 0]).max())[:, None] ** .6  # as beiradas ficam no canto da boca
    G = np.stack([up * (1 - q) + dn * q - np.array([0, 0, .16]) * inn * np.sin(np.pi * q) for q in qs])
    J, Wt = one(HEAD, G.shape[:2])
    J[..., 1] = JAW
    Wt[..., 0], Wt[..., 1] = (1 - qs)[:, None], qs[:, None]
    for fl in (False, True):
        m.grid(G, patch("throat", G.shape[:2]), np.broadcast_to([0, .985], G.shape[:2] + (2,)), J, Wt, flip=fl)

    # --- duas presas de verdade e dentes miudos
    def cone(at, dr, ln, r, back, bone):
        nr = 7
        t = np.linspace(0, 1, 5)
        an = np.linspace(0, 2 * np.pi, nr + 1)
        ax = at + np.outer(t, dr) * ln + np.outer(t ** 2, [0, 0, -back * ln])
        rr = r * (1 - t) ** .8
        Q = ax[:, None] + np.stack([np.outer(rr, np.cos(an)), np.zeros((5, nr + 1)), np.outer(rr, np.sin(an))], -1)
        J, Wt = one(bone, Q.shape[:2])
        m.grid(Q, patch("tooth", Q.shape[:2]), np.broadcast_to([0, .985], Q.shape[:2] + (2,)), J, Wt)
    for sd in (-1, 1):
        side = lip[lip[:, 0] * sd > 0] * [sd, 1, 1]
        side = side[side[:, 2].argsort()]
        for i, z0 in enumerate(np.linspace(zc + .12, tip - .07, 7)):
            x0 = np.interp(z0, side[:, 2], side[:, 0])
            y0 = mouth_y(z0)
            if i == 5:
                cone(np.array([sd * x0 * .72, y0 + .03, z0]), np.array([0, -1., 0]), .165, .024, .4, FANG)
            elif i < 5:
                cone(np.array([sd * x0 * .84, y0 + .012, z0]), np.array([0, -1., 0]), .055, .011, .4, FANG)
            if i < 6:
                cone(np.array([sd * x0 * .80, y0 - .012, z0 - .02]), np.array([0, 1., 0]), .05 if i < 5 else .085, .011 if i < 5 else .014, .4, JAW)
    # --- lingua partida
    TK = .62  # tamanho dela perto da da sucuri
    z1 = zc + .28
    for sd in (-1, 1):
        t = np.linspace(0, 1, 13)
        wd = np.interp(t, [0, .55, .62, 1], [.030, .023, .014, .002])
        cx = sd * np.where(t < .55, wd * .5, .012 + (t - .55) / .45 * .085)
        Q = np.stack([np.stack([cx + s_ * wd * .55, np.full_like(t, mouth_y(z1) - .012) + (.006 if abs(s_) < .1 else 0), z1 + t * 1.17 * TK], -1) for s_ in (-1., 0., 1.)], 1)
        J, Wt = one(T1, Q.shape[:2])
        q = np.clip(t * 2.999, 0, 2)
        i0 = np.minimum(np.floor(q), 1)
        J[..., 0], J[..., 1] = (T1 + i0)[:, None], (T1 + i0 + 1)[:, None]
        Wt[..., 0], Wt[..., 1] = (1 - (q - i0))[:, None], (q - i0)[:, None]
        for fl in (False, True):
            m.grid(Q, patch("tongue", Q.shape[:2]), np.broadcast_to([0, .985], Q.shape[:2] + (2,)), J, Wt, flip=fl)
    # --- olhos, em cima dos que vieram pintados
    for sd, s0, b0 in ((-1, .0165, .0107), (1, .0175, .0107)):
        want = np.array([0, b0 * HK, (NECK - s0) * HK])
        near = P[(P[:, 0] * sd > 0) & (np.linalg.norm(P[:, 1:] - want[1:], axis=1) < .09)]
        w = 1 / (np.linalg.norm(near[:, 1:] - want[1:], axis=1) + .01) ** 2
        want[0] = (near[:, 0] * w).sum() / w.sum() - sd * .020
        la, lo = np.linspace(0, np.pi, 11), np.linspace(0, 2 * np.pi, 17)
        axis = np.array([sd * .90, .22, .38]); axis /= np.linalg.norm(axis)
        s1 = np.cross([0, 1., 0], axis); s1 /= np.linalg.norm(s1); u1 = np.cross(axis, s1)
        d = np.cos(la)[:, None, None] * axis + np.sin(la)[:, None, None] * (np.cos(lo)[None, :, None] * s1 + np.sin(lo)[None, :, None] * u1)
        U = .5 + .5 * np.stack([np.sin(la)[:, None] * np.cos(lo)[None], -np.sin(la)[:, None] * np.sin(lo)[None]], -1)
        U = np.where((la > np.pi / 2)[:, None, None], .5 + (U - .5) / np.maximum(np.linalg.norm(U - .5, axis=-1, keepdims=True), 1e-6) * .5, U)
        J, Wt = one(HEAD, U.shape[:2])
        eye.grid(want + d * .047, U, U, J, Wt)
    ty = mouth_y(z1) - .012
    rest = [np.array([0, 0, -i * gap]) for i in range(N)]
    rest += [np.zeros(3), hinge] + [np.array([0, ty, z1 + q * TK]) for q in (0, .58, 1.17)] + [np.array([0, mouth_y(tip - .2), tip - .2])]
    names = ["Corpo_%02d" % i for i in range(N)] + ["Cabeca", "Mandibula", "Lingua_1", "Lingua_2", "Lingua_3", "Presas"]
    print("focinho %.2f  canto %.2f  labio %d pontos" % (tip, zc, len(lip)))
    return m, eye, rest, names, im


def one(bone, shp):
    J, Wt = np.zeros(shp + (4,)), np.zeros(shp + (4,))
    J[..., 0], Wt[..., 0] = bone, 1
    return J, Wt


def paint(im, out):
    a = np.asarray(im[0].resize((T, T), Image.LANCZOS)).astype(float)
    # um pouco mais escura e com mais contraste entre dorso e ventre
    l = a.mean(-1, keepdims=True) / 255
    a = a * np.array([.92, .94, 1.0]) * (.50 + .24 * smooth(.30, .72, l))
    n = np.asarray(im[2].resize((T, T), Image.LANCZOS)).copy()
    for x, y, r, col in PATCH.values():
        a[y - r:y + r, x - r:x + r] = col
        n[y - r:y + r, x - r:x + r] = (128, 128, 255)
    Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(out + "_cor.png", optimize=True)
    Image.fromarray(n).save(out + "_relevo.png", optimize=True)
    # olho: brasa com a pupila em fenda
    k = 128
    y, x = (np.mgrid[:k, :k] + .5) / k * 2 - 1
    r = np.hypot(x, y)
    g = smooth(0, 1, r)[..., None]
    rng = np.random.default_rng(5)
    ray = gaussian_filter(rng.standard_normal((k, k)), 1.2)
    ang = np.arctan2(y, x)
    ray = ray[((ang + np.pi) / (2 * np.pi) * (k - 1)).astype(int), (r * 8).clip(0, k - 1).astype(int)][..., None] * .5
    e = np.array([255, 176, 40]) * (1 - g) + np.array([214, 58, 12]) * g
    e = e * (1 + ray)
    e *= (1 - smooth(.80, 1.0, r))[..., None] * .95 + .05
    slit = smooth(.17, .10, np.hypot(x / 1.0, y * .16))[..., None]
    e = e * (1 - slit) + np.array([8, 4, 4]) * slit
    h = np.exp(-((x + .32) ** 2 + (y + .36) ** 2) / .012)[..., None]
    Image.fromarray((e * (1 - h) + 255 * h).clip(0, 255).astype(np.uint8)).save(out + "_olho.png")


if __name__ == "__main__":
    d = "assets/characters/cobras/mamba/"
    os.makedirs(d, exist_ok=True)
    m, eye, rest, names, im = build(sys.argv[1])
    for part in (m, eye):  # conta a raiz
        part.j = [j + (w > 0) for j, w in zip(part.j, part.w)]
    write(d + "mamba.glb", m, eye, rest, names)
    paint(im, d + "mamba")
