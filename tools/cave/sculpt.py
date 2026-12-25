"""Esculpe a rocha da Caverna das Profundezas (forma geral, sem decoracao).

Cada camara e cada tunel e uma mancha vista de cima (com chao e teto proprios);
a uniao de todas e o vazio, o resto e pedra. A superficie sai em pedacos, um por
regiao. Uso: python3 tools/cave/sculpt.py <pasta de saida> ; depois
godot --headless -s res://tools/cave/pack.gd -- <pasta> ; depois see.gd (o que se ve de onde)
Eixos: x = direita, z = para a entrada, y = altura. A agua do lago fica em 0."""
import sys, json
import numpy as np

OUT = sys.argv[1]
V = 1.0  # tamanho do cubinho, em metros
X = np.arange(-98, 98 + V, V, dtype=np.float32)
Y = np.arange(-7, 46 + V, V, dtype=np.float32)
Z = np.arange(-152, 130 + V, V, dtype=np.float32)
xx, zz = np.meshgrid(X, Z, indexing="ij")
rng = np.random.default_rng(7)


def ss(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


_tab = rng.random((64, 64, 64), dtype=np.float32) * 2 - 1


def noise(x, y, z, f):
    x, y, z = x * f, y * f, z * f
    i, j, k = np.floor(x).astype(int), np.floor(y).astype(int), np.floor(z).astype(int)
    u, v, w = x - i, y - j, z - k
    u, v, w = (t * t * (3 - 2 * t) for t in (u, v, w))
    g = lambda a, b, c: _tab[(i + a) & 63, (j + b) & 63, (k + c) & 63]
    r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                r = r + g(a, b, c) * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
    return r


def fbm(x, y, z, f, octaves=3):
    r, amp = 0, 1.0
    for o in range(octaves):
        r = r + noise(x + o * 17.3, y + o * 5.1, z + o * 9.7, f * 2**o) * amp
        amp *= 0.5
    return r / 1.6


# ------------------------------------------------------------------ planta
# camaras: nome, centro x z, meia largura x z, chao, altura do teto, irregularidade
ROOMS = [
    ("gruta_solar", 0, 62, 19.5, 21, 12.0, 20, 3.0),
    ("mina", -58, 48, 24, 18, 8.0, 13.5, 3.0),
    ("ametistas", 0, 12, 18.5, 18.5, 8.0, 15, 3.4),
    ("estalactitas", 62, 10, 13.5, 21, 6.0, 12, 3.0),
    ("ninho", -60, 2, 15.5, 18.5, 5.0, 11.5, 3.2),
    ("lago", 0, -45, 32, 27, 1.2, 25, 3.0),
    ("santuario", 0, -112, 24, 24, 1.6, 23, 1.6),
    ("lago", -45, -52, 5.5, 5.0, 1.2, 6, 0.8),  # camara secreta atras da cachoeira
]
# prisao: salao comprido e sete celas cavadas na parede
BOXES = [("prisao", 56, 50, 15, 5, 10.0, 7.5)]
CELLS = [(45, 57.6), (51.5, 57.6), (58, 57.6), (64.5, 57.6), (48, 42.4), (54.5, 42.4), (61, 42.4)]
BOXES += [("prisao", x, z, 2.35, 3.0, 10.0, 3.6) for x, z in CELLS]
# tuneis: regiao, [(x, z, chao, meia largura, altura)]
WAYS = [
    ("entrada", [(0, 134, 14, 3.4, 6), (0, 118, 14, 3.0, 5.5), (6, 108, 13.6, 2.6, 5), (-4, 98, 13, 2.8, 5.5), (3, 88, 12.4, 3.2, 6.5), (1, 77, 12, 4.4, 9)]),
    ("mina", [(-14, 62, 12, 3.6, 6), (-24, 66, 11, 3.0, 5.5), (-31, 60, 9.5, 3.0, 5.5), (-40, 54, 8, 3.8, 6)]),
    ("ametistas", [(2, 46, 12, 3.4, 6), (6, 38, 13.6, 2.9, 5.5), (2, 30, 11, 2.9, 5.5), (1, 22, 8, 3.6, 7)]),
    ("prisao", [(14, 60, 12, 3.4, 6), (26, 63, 11.5, 2.8, 5.5), (35, 56, 10.5, 2.8, 5.5), (43, 50, 10, 3.0, 5.5)]),
    ("mina", [(-40, 40, 8, 2.6, 5), (-31, 30, 9, 2.2, 5), (-24, 20, 9, 2.2, 5), (-13, 14, 8, 2.8, 5.4)]),
    ("ninho", [(-62, 34, 8, 3.2, 5), (-69, 27, 7, 2.6, 4.6), (-64, 20, 5.8, 2.6, 4.6), (-61, 12, 5, 3.4, 6)]),
    ("lago", [(2, -2, 8, 3.6, 6.5), (10, -9, 6.4, 3.0, 6), (7, -17, 3.6, 3.2, 6.5), (3, -25, 1.2, 4.2, 9)]),
    ("lago", [(-55, -10, 5, 3.4, 6), (-47, -20, 3.6, 2.8, 5.5), (-38, -26, 2, 3.2, 6), (-25, -34, 1.2, 4.2, 9)]),
    ("estalactitas", [(68, 48, 10, 3.0, 5.5), (77, 43, 9.4, 2.8, 5.2), (75, 34, 8, 2.8, 5.2), (66, 25, 7, 3.6, 6)]),
    ("lago", [(59, -6, 5.2, 3.4, 6), (52, -16, 5.5, 2.9, 5.8), (44, -22, 6, 2.9, 6), (34, -30, 6, 3.4, 9)]),
    ("lago", [(34, -30, 6, 2.8, 12), (34.5, -45, 6, 2.8, 12), (30, -57, 3.6, 2.8, 12), (20, -63, 1.2, 3.4, 12)]),  # varanda alta a leste
    ("lago", [(-28, -48, 1.2, 1.7, 3.2), (-37, -49, 1.2, 1.3, 2.7), (-45, -52, 1.2, 1.7, 3.4)]),  # atras da cachoeira
    ("santuario", [(0, -64, 1.2, 7, 14), (0, -71, 1.2, 7, 13), (0, -75, -4, 7.5, 13), (0, -90, -4, 7.5, 14), (0, -94.5, 1.6, 8, 15), (0, -98, 1.6, 8, 16)]),  # vao da ponte grande
    ("santuario", [(0, -126, 1.6, 4.5, 9), (0, -138, 2.6, 3.4, 6.5), (0, -147, 2.6, 2.8, 5)]),  # portao e saida
    ("ninho", [(-74, -4, 5, 2.2, 4), (-82, -8, 5.4, 1.9, 3.2)]), ("ninho", [(-50, 10, 5, 2.0, 3.6), (-41, 8, 5.4, 1.8, 3.2)]), ("ninho", [(-70, -10, 5, 1.9, 3.4), (-74, -19, 5.2, 1.7, 3)]),
    ("mina", [(-78, 58, 8, 2.4, 4), (-88, 62, 8.4, 2.0, 3.4)]), ("ametistas", [(15, 4, 8, 2.0, 3.6), (24, 0, 8.4, 2.0, 3.6)]),
]
NAMES = ["entrada", "gruta_solar", "mina", "ametistas", "prisao", "estalactitas", "ninho", "lago", "santuario"]

shapes = []  # (regiao, distancia 2D, chao 2D, altura, meia largura, aspereza)
wob = fbm(xx, 3.0, zz, 0.075)
for n, cx, cz, hx, hz, fy, H, rough in ROOMS:
    px, pz = np.abs(xx - cx) / hx, np.abs(zz - cz) / hz
    p = 2.4
    r = (px**p + pz**p) ** (1 / p)
    d = (r - 1) * min(hx, hz) + wob * rough
    shapes.append((n, d, np.full_like(xx, fy), H, min(hx, hz), 1.5 if n != "santuario" else 1.1))
for n, cx, cz, hx, hz, fy, H in BOXES:
    qx, qz = np.abs(xx - cx) - hx, np.abs(zz - cz) - hz
    d = np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) + wob * (0.5 if hx > 5 else 0.0)
    shapes.append((n, d, np.full_like(xx, fy), H, min(hx, hz), 0.9 if hx > 5 else 0.25))
for n, pts in WAYS:
    for a, b in zip(pts[:-1], pts[1:]):
        ax, az, bx, bz = a[0], a[1], b[0], b[1]
        L = (bx - ax) ** 2 + (bz - az) ** 2
        t = np.clip(((xx - ax) * (bx - ax) + (zz - az) * (bz - az)) / L, 0, 1)
        w = a[3] + (b[3] - a[3]) * t
        d = np.hypot(xx - ax - (bx - ax) * t, zz - az - (bz - az) * t) - w + wob * 0.7
        shapes.append((n, d, a[2] + (b[2] - a[2]) * t, (a[4] + b[4]) / 2, (a[3] + b[3]) / 2, 0.8))

# --- chao: cada forma puxa para a sua altura
num = den = 0
for n, d, f, H, R, g in shapes:
    w = np.exp(-np.clip(d, -2.5, 25) * 1.5)
    num, den = num + w * f, den + w
F = num / den
F += fbm(xx, 0.0, zz, 0.16, 2) * 0.16

circ = lambda x, z, r: np.hypot(xx - x, zz - z) - r


def line(pts):
    best = np.full_like(xx, 1e3)
    for (ax, az), (bx, bz) in zip(pts[:-1], pts[1:]):
        t = np.clip(((xx - ax) * (bx - ax) + (zz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
        best = np.minimum(best, np.hypot(xx - ax - (bx - ax) * t, zz - az - (bz - az) * t))
    return best


# gruta solar: lagoa rasa e patamares na parede da cachoeira
F -= 0.75 * (1 - ss(-2.5, 1.0, np.hypot((xx + 5) / 1.25, zz - 64) - 5.5 + wob * 1.5))
F += 2.2 * (1 - ss(-1.5, 1.5, circ(-13, 73, 5.5))) + 2.2 * (1 - ss(-1.5, 1.2, circ(-15, 76, 3.8)))
# mina: vala funda no meio, com as pontas em rampa
vala = line([(-73, 58), (-68, 48), (-66, 39)])
F -= 2.6 * (1 - ss(1.2, 2.6, vala + wob)) * ss(0.0, 7.0, np.minimum(np.hypot(xx + 74, zz - 60), np.hypot(xx + 65.5, zz - 37)))
# ametistas: um degrau alto a direita e pocas
F += 1.7 * (1 - ss(-3.0, 3.0, circ(12, 20, 7)))
F -= 0.45 * (1 - ss(-1.5, 0.8, circ(-7, 7, 3.4))) + 0.4 * (1 - ss(-1.5, 0.8, circ(6, 2, 2.6)))
# estalactitas: o chao cai para o lago, com um riacho e desniveis
F += (1 - ss(-1, 3, shapes[3][1])) * ((zz - 10) / 38.0 * 2.2 + fbm(xx, 9.0, zz, 0.12, 2) * 0.55)
F -= 0.4 * (1 - ss(0.5, 1.5, line([(70, 24), (68, 12), (63, 1), (57, -6)]) + wob)) * (1 - ss(-1, 3, shapes[3][1]))
# lago: agua funda no meio, margem em volta, ilhas
water = (np.hypot((xx) / 24.0, (zz + 45) / 19.0) - 1) * 19 + wob * 2.5
deep = ss(0.0, 3.2, -water)
F = F * (1 - deep) + (-4.2) * deep
for x, z, r, h in [(0, -44, 5.0, 1.7), (13, -52, 2.6, 1.0), (-13, -38, 2.4, 0.9), (-9, -56, 1.9, 0.8), (15, -35, 1.8, 0.9)]:
    k = 1 - ss(-0.8, 2.0, circ(x, z, r) + wob * 0.6)
    F = np.maximum(F, F * (1 - k) + h * k)
# santuario: arena chata e redonda, agua dos lados
rr = np.hypot(xx, zz + 112)
sid = ss(0.42, 0.62, np.abs(xx) / np.maximum(rr, 1)) * (zz < -88)
moat = ss(16.8, 18.6, rr) * sid * (np.hypot(xx, zz + 112) < 30)
F = F * (1 - moat) + (-3.6) * moat
flat = 1 - ss(15.6, 16.8, rr)
F = F * (1 - flat) + 1.6 * flat

# --- colunas e rochas que sobem do chao ao teto: x, z, raio embaixo, raio no meio
COLS = [
    (-8, 20, 2.4, 1.7), (9, 9, 2.8, 2.0), (-10, 1, 1.9, 1.3), (3, 14, 1.5, 1.0),
    (60, 16, 4.6, 3.2), (63, 9, 4.2, 3.0), (54, 5, 2.0, 1.2), (69, 3, 2.2, 1.4), (70, 19, 1.7, 1.1), (53, 21, 1.6, 1.0),
    (-66, 7, 1.7, 1.2), (-52, -7, 1.6, 1.1), (-48, 56, 2.2, 1.6), (-60, 58, 1.6, 1.2),
    (-20, -29, 2.2, 1.4), (22, -56, 1.9, 1.3),
]
# estalagmites grandes que tapam a visao: x, z, raio, altura
MITES = [(56, 12, 1.3, 4.0), (66, 13, 1.2, 3.4), (57, -1, 1.2, 3.6), (65, -5, 1.0, 3.0), (58, 26, 1.2, 3.8), (71, 10, 1.2, 4.2), (13, -52, 1.7, 7.0), (-13, -38, 1.5, 6.0), (-9, -56, 1.1, 4.2), (15, -35, 1.1, 4.6), (-26, -58, 1.5, 6.5), (-5, 28, 1.0, 3.0)]
# pontes naturais: (x, altura do piso, z), meia largura
ARCH = [([(3, 1.3, -26), (2.6, 2.9, -33), (0.5, 1.75, -40.5)], 1.7), ([(-27, 1.3, -40), (-20, 2.7, -40.5), (-13, 2.9, -42), (-4.5, 1.75, -44)], 1.6)]
# claraboias: x, z, raio, a partir de que altura
SKY = [(-3, 60, 8.5, 26), (-17, -57, 3.4, 20), (0, -117, 3.2, 19)]

S = np.empty((len(X), len(Y), len(Z)), np.float32)  # > 0 pedra
walk = None
for j, y in enumerate(Y):
    void = np.full_like(xx, 1e3)
    amp = np.full_like(xx, 1.5)
    up = y - F
    for n, d, f, H, R, g in shapes:
        t = up / H
        q = np.clip((t - 0.3) / 0.7, 0, 1)
        dome = 1 - np.sqrt(1 - q * q) + np.maximum(t - 1, 0) * 5
        e = d + (R + 0.5) * dome - 0.5 * np.sin(np.pi * np.clip(t, 0, 0.6) / 0.6)
        k = 1.6
        h = np.clip(0.5 + (void - e) / (2 * k), 0, 1)
        amp = amp + (g - amp) * h
        void = void + (e - void) * h - k * h * (1 - h)
    n3 = fbm(xx, y * 1.0, zz, 0.13) * amp * (0.35 + 0.65 * ss(0.5, 4, up))
    n3 += (0.5 - np.abs(fbm(xx, y * 1.7, zz, 0.27, 2))) * 1.3 * ss(1.0, 4.0, up)  # quinas e fendas na parede
    r = np.maximum(void + n3, -up)
    wide = 1 + 0.9 * np.exp(-np.maximum(up, 0) / 1.6)
    for x, z, rb, rm in COLS:
        e = np.hypot(xx - x, zz - z)
        if e.min() < 8:
            top = np.exp(-np.maximum(11 - up, 0) / 2.5)
            r = np.maximum(r, rm + (rb - rm) * (wide - 1) / 0.9 + top * 1.2 + n3 * 0.35 - e)
    for x, z, rb, hh in MITES:
        r = np.maximum(r, np.minimum(rb * (1 - np.clip(up / hh, 0, 1) ** 0.8) + n3 * 0.15, hh - up) - np.hypot(xx - x, zz - z) * 1.0)
    for pts, w in ARCH:
        for (ax, ay, az), (bx, by, bz) in zip(pts[:-1], pts[1:]):
            t = np.clip(((xx - ax) * (bx - ax) + (zz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
            la = np.hypot(xx - ax - (bx - ax) * t, zz - az - (bz - az) * t) - w
            top = ay + (by - ay) * t
            r = np.maximum(r, -np.maximum(la, np.maximum(y - top, top - 1.5 + la * 0.3 - y)))
    for x, z, rad, y0 in SKY:
        r = np.minimum(r, np.maximum(circ(x, z, rad) + n3 * 0.8, y0 - y))
    S[:, j, :] = r

# ------------------------------------------------------------------ superficie (surface nets)
neg = S < 0
nx, ny, nz = (s - 1 for s in S.shape)
acc = np.zeros((nx, ny, nz, 3), np.float32)
cnt = np.zeros((nx, ny, nz), np.int8)
corner = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
cut = lambda A, c: A[c[0]:c[0] + nx, c[1]:c[1] + ny, c[2]:c[2] + nz]
for a in corner:
    for ax in range(3):
        if a[ax]:
            continue
        b = tuple(v + (i == ax) for i, v in enumerate(a))
        sa, sb = cut(S, a), cut(S, b)
        m = cut(neg, a) != cut(neg, b)
        t = np.where(m, sa / np.where(m, sa - sb, 1), 0)
        for i in range(3):
            acc[..., i] += np.where(m, a[i] + (t if i == ax else 0), 0)
        cnt += m
has = cnt > 0
ids = np.full(has.shape, -1, np.int32)
ids[has] = np.arange(has.sum())
cell = np.argwhere(has)
P = (cell + acc[has] / cnt[has][:, None]).astype(np.float32)
quads = []
for ax in range(3):
    o = [slice(1, n) for n in (nx, ny, nz)]
    o[ax] = slice(0, (nx, ny, nz)[ax])
    nxt = list(o)
    nxt[ax] = slice(1, (nx, ny, nz)[ax] + 1)
    A, B = neg[tuple(o)], neg[tuple(nxt)]
    at = np.argwhere(A != B) + [s.start for s in o]
    flip = A[A != B]
    u, v = [(1, 2), (2, 0), (0, 1)][ax]
    q = []
    for du, dv in ((1, 1), (0, 1), (0, 0), (1, 0)):
        c = at.copy()
        c[:, u] -= du
        c[:, v] -= dv
        q.append(ids[c[:, 0], c[:, 1], c[:, 2]])
    q = np.stack(q, 1)
    q[flip] = q[flip][:, ::-1]
    quads.append(q)
Q = np.concatenate(quads)
# normal: aponta para o vazio
G = np.stack(np.gradient(S), -1)
pi = np.clip(np.round(P).astype(int), 0, np.array(S.shape) - 1)
N = -G[pi[:, 0], pi[:, 1], pi[:, 2]]
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
W = P * V + np.array([X[0], Y[0], Z[0]])

# regiao de cada ponto da planta
who = np.zeros((len(NAMES),) + xx.shape, np.float32) + 1e3
for n, d, *_ in shapes:
    i = NAMES.index(n)
    who[i] = np.minimum(who[i], d)
reg = who.argmin(0)
ci = np.clip(np.round(P[:, [0, 2]]).astype(int), 0, [len(X) - 1, len(Z) - 1])
vreg = reg[ci[:, 0], ci[:, 1]]
up = W[:, 1] - F[ci[:, 0], ci[:, 1]]

TONE = {"entrada": (.50, .46, .41), "gruta_solar": (.50, .50, .40), "mina": (.52, .42, .32), "ametistas": (.47, .41, .54), "prisao": (.47, .44, .42),
        "estalactitas": (.42, .47, .54), "ninho": (.42, .37, .34), "lago": (.38, .46, .49), "santuario": (.46, .42, .50)}
base = np.array([TONE[n] for n in NAMES], np.float32)[vreg]
grain = fbm(W[:, 0], W[:, 1], W[:, 2], 0.35, 2)[:, None]
floor = (ss(0.3, 1.0, N[:, 1]) * (up < 3))[:, None]
C = base * (0.86 + grain * 0.14) * (1 - floor) + (base * 1.12 + 0.04) * (1 + grain * 0.06) * floor
C = np.clip(C, 0, 1).astype(np.float32)

qreg = vreg[Q[:, 0]]
info = {}
tri = 0
for i, n in enumerate(NAMES):
    q = Q[qreg == i]
    # diagonal mais curta: menos dentes
    d0 = np.linalg.norm(W[q[:, 0]] - W[q[:, 2]], axis=1)
    d1 = np.linalg.norm(W[q[:, 1]] - W[q[:, 3]], axis=1)
    s = d0 <= d1
    T = np.concatenate([q[s][:, [0, 1, 2]], q[s][:, [0, 2, 3]], q[~s][:, [0, 1, 3]], q[~s][:, [1, 2, 3]]])
    # sentido dos triangulos: o Godot mostra a face no sentido horario
    fn = np.cross(W[T[:, 1]] - W[T[:, 0]], W[T[:, 2]] - W[T[:, 0]])
    if ((fn * N[T].sum(1)).sum(1) > 0).mean() > 0.5:  # vale para todos: assim nao sobra furo
        T = T[:, [0, 2, 1]]
    use, inv = np.unique(T, return_inverse=True)
    for name, arr in (("v", W[use].astype("<f4")), ("n", N[use].astype("<f4")), ("c", C[use].astype("<f4")), ("i", inv.reshape(-1).astype("<i4"))):
        arr.tofile(f"{OUT}/{n}.{name}")
    info[n] = [len(use), len(T)]
    tri += len(T)
air = np.stack([np.minimum(d, 99) for _, d, *_ in shapes]).min(0)
sub = slice(None, None, 2)
reg[sub, sub].T.astype("u1").tofile(f"{OUT}/region.b")
F[sub, sub].T.astype("<f4").tofile(f"{OUT}/floor.f")
air[sub, sub].T.astype("<f4").tofile(f"{OUT}/air.f")
info["_grid"] = [float(X[0]), float(Z[0]), len(X[sub]), len(Z[sub])]
json.dump(info, open(f"{OUT}/info.json", "w"))
print(info, "triangulos:", tri)
