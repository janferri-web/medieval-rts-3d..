# Núcleo do gerador da Mata Sem Volta: relevo, bloqueio natural, roteamento das trilhas, escavação
# do labirinto e validações. Sem dependências além de numpy (o gerar.py chama na ordem).
import heapq
import json
import math
import os

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.normpath(os.path.join(AQUI, "..", ".."))          # lamina-godot/
FLORESTA = os.path.join(RAIZ, "data", "floresta")

X0, Z0, NX, NZ = -200, -215, 401, 451     # grade de 1 m (altura, água)
BC = 0.5                                  # célula do bloqueio
BX, BZ = 800, 900
DECLIVE = 0.42                            # mesmo limite do terreno.js
FUNDA = 0.85


# ------------------------------------------------------------------------- utilidades
def ij(x, z):
    """Célula do bloqueio (i, j) que contém (x, z)."""
    return int(math.floor((x - X0) / BC)), int(math.floor((z - Z0) / BC))


def centro(i, j):
    return X0 + (i + 0.5) * BC, Z0 + (j + 0.5) * BC


def ruido1(t, sem):
    """Ruído de valor 1D suave e determinístico (para variar larguras e bordas)."""
    i = math.floor(t)
    f = t - i
    def h(n):
        n = (n * 374761393 + sem * 668265263) & 0xFFFFFFFF
        n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0
    u = f * f * (3 - 2 * f)
    return h(i) * (1 - u) + h(i + 1) * u


def dilatar(M, r):
    """Dilatação booleana com disco de raio r células (numpy, sem scipy)."""
    out = M.copy()
    for di in range(-r, r + 1):
        for dj in range(-r, r + 1):
            if di * di + dj * dj > r * r or (di == 0 and dj == 0):
                continue
            sh = np.zeros_like(M)
            ys = slice(max(dj, 0), M.shape[0] + min(dj, 0))
            yd = slice(max(-dj, 0), M.shape[0] + min(-dj, 0))
            xs = slice(max(di, 0), M.shape[1] + min(di, 0))
            xd = slice(max(-di, 0), M.shape[1] + min(-di, 0))
            sh[yd, xd] = M[ys, xs]
            out |= sh
    return out


def rotular(M):
    """Componentes conexos (4 vizinhos) de uma máscara booleana. Devolve (rótulos, n)."""
    L = np.zeros(M.shape, np.int32)
    n = 0
    H, W = M.shape
    flat = M.ravel()
    Lf = L.ravel()
    for start in np.flatnonzero(flat):
        if Lf[start]:
            continue
        n += 1
        Lf[start] = n
        pilha = [start]
        while pilha:
            p = pilha.pop()
            y, x = divmod(p, W)
            for q, ok in ((p - 1, x > 0), (p + 1, x < W - 1), (p - W, y > 0), (p + W, y < H - 1)):
                if ok and flat[q] and not Lf[q]:
                    Lf[q] = n
                    pilha.append(q)
    return L, n


# ------------------------------------------------------------------------- relevo
def ler_floresta():
    H = np.fromfile(os.path.join(FLORESTA, "altura.f32"), "<f4").reshape(NZ, NX).astype(np.float64)
    A = np.fromfile(os.path.join(FLORESTA, "agua.f32"), "<f4").reshape(NZ, NX)
    B = np.fromfile(os.path.join(FLORESTA, "bloqueio.u8"), "u1").reshape(BZ, BX)
    R = json.load(open(os.path.join(FLORESTA, "regiao.json"), encoding="utf-8"))
    return H, A, B, R


def dist_polilinha(px, pz, pts):
    """Distância de cada ponto (arrays) à polilinha; devolve também o parâmetro ao longo (0–1)."""
    best = np.full(px.shape, 1e9)
    for (ax, az), (bx, bz) in zip(pts[:-1], pts[1:]):
        dx, dz = bx - ax, bz - az
        L2 = dx * dx + dz * dz
        t = np.clip(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1)
        d = np.hypot(px - (ax + t * dx), pz - (az + t * dz))
        best = np.minimum(best, d)
    return best


def cavar_ravina(H, rav):
    """Afunda o relevo numa garganta (perfil em U de paredes íngremes). Devolve H novo e a máscara (1 m)."""
    xs = X0 + np.arange(NX)
    zs = Z0 + np.arange(NZ)
    PX, PZ = np.meshgrid(xs, zs)
    d = dist_polilinha(PX, PZ, rav["pontos"])
    meia = rav["meia"]
    # varia a meia largura ao longo, para não parecer canal
    k = np.clip(1 - d / meia, 0, 1)
    perfil = np.clip(k * 1.8, 0, 1) ** 0.6
    H2 = H - rav["fundo"] * perfil
    return H2, d < meia


def _caixa_blur(H, r):
    """Média móvel separável de raio r (bordas repetidas)."""
    P = np.pad(H, r, mode="edge")
    c = np.cumsum(np.pad(P, ((0, 0), (1, 0))), axis=1)
    P = (c[:, 2 * r + 1:] - c[:, :-2 * r - 1]) / (2 * r + 1)
    c = np.cumsum(np.pad(P, ((1, 0), (0, 0))), axis=0)
    return (c[2 * r + 1:, :] - c[:-2 * r - 1, :]) / (2 * r + 1)


def alisar_relevo(H, caixas):
    """Alisa o relevo dentro de cada caixa (x0, z0, x1, z1, borda): tira os taludes das construções
    da Floresta que saíram (escadaria, aterros) sem mudar a subida geral."""
    Hb = H
    for _ in range(3):
        Hb = _caixa_blur(Hb, 5)
    xs = X0 + np.arange(NX)
    zs = Z0 + np.arange(NZ)
    PX, PZ = np.meshgrid(xs, zs)
    w = np.zeros_like(H)
    for x0, z0, x1, z1, borda in caixas:
        dx = np.maximum(np.maximum(x0 - PX, PX - x1), 0)
        dz = np.maximum(np.maximum(z0 - PZ, PZ - z1), 0)
        w = np.maximum(w, np.clip(1 - np.hypot(dx, dz) / borda, 0, 1))
    return H * (1 - w) + Hb * w


def chao_vertices(H):
    """Altura bilinear do chão nos vértices da grade de 0,5 m (BZ+1 × BX+1)."""
    xs = np.arange(BX + 1) * BC
    zs = np.arange(BZ + 1) * BC
    i = np.clip(np.floor(xs).astype(int), 0, NX - 2)
    j = np.clip(np.floor(zs).astype(int), 0, NZ - 2)
    u = xs - i
    v = zs - j
    I, J = np.meshgrid(i, j)
    U, V = np.meshgrid(u, v)
    return H[J, I] * (1 - U) * (1 - V) + H[J, I + 1] * U * (1 - V) + H[J + 1, I] * (1 - U) * V + H[J + 1, I + 1] * U * V


def chao(H, x, z):
    fx = x - X0
    fz = z - Z0
    i = min(max(int(math.floor(fx)), 0), NX - 2)
    j = min(max(int(math.floor(fz)), 0), NZ - 2)
    u = fx - i
    v = fz - j
    return float(H[j, i] * (1 - u) * (1 - v) + H[j, i + 1] * u * (1 - v) + H[j + 1, i] * (1 - u) * v + H[j + 1, i + 1] * u * v)


def bloqueio_natural(H, A):
    """0 anda, 1 declive, 2 água funda — a regra de terreno.js sem construções."""
    V = chao_vertices(H)
    a, b, c, d = V[:-1, :-1], V[:-1, 1:], V[1:, :-1], V[1:, 1:]
    dh = np.maximum.reduce([abs(a - b), abs(a - c), abs(b - d), abs(c - d), abs(a - d) / 1.414, abs(b - c) / 1.414])
    B = (dh > DECLIVE).astype(np.uint8)
    cx = (np.arange(BX) + 0.5) * BC
    cz = (np.arange(BZ) + 0.5) * BC
    W = A[np.clip(np.round(cz).astype(int), 0, NZ - 1)][:, np.clip(np.round(cx).astype(int), 0, NX - 1)].astype(np.float64)
    G = (a + b + c + d) / 4
    prof = W - G
    B[np.isfinite(W) & (prof > FUNDA) & (B == 0)] = 2
    return B


# ------------------------------------------------------------------------- roteamento
def rotear(Bn, a, b, margem=26.0, evitar=None):
    try:
        return _rotear(Bn, a, b, margem, evitar)
    except RuntimeError:
        return _rotear(Bn, a, b, margem + 50.0, evitar)


def _rotear(Bn, a, b, margem, evitar):
    """A* numa grade de 1 m (célula livre = as 4 de 0,5 m livres), custo maior perto de bloqueios
    naturais e de `evitar` (trilhas já cavadas, para não se fundirem). Devolve [(x, z), ...]."""
    livre = (Bn == 0)
    L1 = livre[0::2, 0::2] & livre[1::2, 0::2] & livre[0::2, 1::2] & livre[1::2, 1::2]   # 450 × 400
    x0 = max(int(min(a[0], b[0]) - margem - X0), 1)
    x1 = min(int(max(a[0], b[0]) + margem - X0), 398)
    z0 = max(int(min(a[1], b[1]) - margem - Z0), 1)
    z1 = min(int(max(a[1], b[1]) + margem - Z0), 448)
    sub = L1[z0:z1, x0:x1]
    perto = dilatar(~sub, 3) & sub          # a menos de 3 m de um bloqueio
    custo = np.where(perto, 4.0, 1.0)
    if evitar is not None:
        ev = evitar[z0:z1, x0:x1][:sub.shape[0], :sub.shape[1]]
        custo = custo + np.where(ev, 30.0, 0.0)
    Hh, Ww = sub.shape

    def no(p):
        i = int(round(p[0] - X0)) - x0
        j = int(round(p[1] - Z0)) - z0
        if 0 <= i < Ww and 0 <= j < Hh and sub[j, i]:
            return (i, j)
        best = None
        for r in range(1, 12):
            for di in range(-r, r + 1):
                for dj in range(-r, r + 1):
                    ii, jj = i + di, j + dj
                    if 0 <= ii < Ww and 0 <= jj < Hh and sub[jj, ii]:
                        dd = di * di + dj * dj
                        if best is None or dd < best[0]:
                            best = (dd, (ii, jj))
            if best:
                return best[1]
        raise RuntimeError("ponto sem chão livre: %s" % (p,))

    s, g = no(a), no(b)
    dist = {s: 0.0}
    prev = {}
    pq = [(0.0, 0.0, s)]
    while pq:
        f, dcur, u = heapq.heappop(pq)
        if u == g:
            break
        if dcur > dist.get(u, 1e18):
            continue
        for di, dj, c in ((1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414)):
            v = (u[0] + di, u[1] + dj)
            if not (0 <= v[0] < Ww and 0 <= v[1] < Hh) or not sub[v[1], v[0]]:
                continue
            if di and dj and not (sub[u[1], v[0]] and sub[v[1], u[0]]):
                continue
            nd = dcur + c * custo[v[1], v[0]]
            if nd < dist.get(v, 1e18):
                dist[v] = nd
                prev[v] = u
                heapq.heappush(pq, (nd + math.hypot(v[0] - g[0], v[1] - g[1]), nd, v))
    if g not in dist:
        raise RuntimeError("sem caminho natural entre %s e %s" % (a, b))
    p = [g]
    while p[-1] != s:
        p.append(prev[p[-1]])
    p.reverse()
    pts = [(x0 + i + X0, z0 + j + Z0) for i, j in p]
    pts = [tuple(a)] + pts[1:-1] + [tuple(b)]
    return suavizar(pts)


def suavizar(pts, passo=5):
    """Reduz e suaviza (Chaikin, 2 passadas) mantendo as pontas."""
    if len(pts) <= 2:
        return pts
    red = pts[::passo]
    if red[-1] != pts[-1]:
        red.append(pts[-1])
    for _ in range(2):
        out = [red[0]]
        for p, q in zip(red[:-1], red[1:]):
            out.append((0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]))
            out.append((0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]))
        out.append(red[-1])
        red = out
    return red


def amostrar(pts, passo=0.5):
    """Pontos a cada `passo` m ao longo da polilinha, com o comprimento acumulado."""
    out = []
    acc = 0.0
    for (ax, az), (bx, bz) in zip(pts[:-1], pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        n = max(1, int(L / passo))
        for k in range(n):
            t = k / n
            out.append((ax + (bx - ax) * t, az + (bz - az) * t, acc + L * t))
        acc += L
    out.append((pts[-1][0], pts[-1][1], acc))
    return out, acc


# ------------------------------------------------------------------------- escavação
def carimbar_disco(M, x, z, r):
    i0, j0 = ij(x - r, z - r)
    i1, j1 = ij(x + r, z + r)
    i0, j0 = max(i0, 0), max(j0, 0)
    i1, j1 = min(i1, BX - 1), min(j1, BZ - 1)
    if i1 < i0 or j1 < j0:
        return
    ii = np.arange(i0, i1 + 1)
    jj = np.arange(j0, j1 + 1)
    cx = X0 + (ii + 0.5) * BC
    cz = Z0 + (jj + 0.5) * BC
    CX, CZ = np.meshgrid(cx, cz)
    M[j0:j1 + 1, i0:i1 + 1] |= (CX - x) ** 2 + (CZ - z) ** 2 <= r * r


def carimbar_clareira(M, x, z, r, sem):
    """Clareira de borda irregular (raio × 0,85–1,15 conforme o ângulo)."""
    R = r * 1.18 + 1
    i0, j0 = ij(x - R, z - R)
    i1, j1 = ij(x + R, z + R)
    i0, j0 = max(i0, 0), max(j0, 0)
    i1, j1 = min(i1, BX - 1), min(j1, BZ - 1)
    ii = np.arange(i0, i1 + 1)
    jj = np.arange(j0, j1 + 1)
    CX, CZ = np.meshgrid(X0 + (ii + 0.5) * BC, Z0 + (jj + 0.5) * BC)
    ang = np.arctan2(CZ - z, CX - x)
    t = (ang + math.pi) / (2 * math.pi) * 7
    f = np.vectorize(lambda tt: ruido1(tt % 7 if tt < 7 else 0, sem))(t)
    # fecha o laço do ruído
    rr = r * (0.85 + 0.3 * f)
    M[j0:j1 + 1, i0:i1 + 1] |= (CX - x) ** 2 + (CZ - z) ** 2 <= rr * rr


def retangulo(M, a, b, larg, valor=True):
    """Marca as células dentro do retângulo de eixo a→b e largura larg."""
    ax, az = a
    bx, bz = b
    L = math.hypot(bx - ax, bz - az)
    ux, uz = (bx - ax) / L, (bz - az) / L
    R = L / 2 + larg
    mx, mz = (ax + bx) / 2, (az + bz) / 2
    i0, j0 = ij(mx - R, mz - R)
    i1, j1 = ij(mx + R, mz + R)
    ii = np.arange(max(i0, 0), min(i1, BX - 1) + 1)
    jj = np.arange(max(j0, 0), min(j1, BZ - 1) + 1)
    CX, CZ = np.meshgrid(X0 + (ii + 0.5) * BC, Z0 + (jj + 0.5) * BC)
    lx = (CX - mx) * ux + (CZ - mz) * uz
    lz = -(CX - mx) * uz + (CZ - mz) * ux
    dentro = (np.abs(lx) <= L / 2) & (np.abs(lz) <= larg / 2)
    sub = M[jj[0]:jj[-1] + 1, ii[0]:ii[-1] + 1]
    sub[dentro] = valor
