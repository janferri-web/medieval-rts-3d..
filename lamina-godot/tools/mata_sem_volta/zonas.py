# Zonas da Mata Sem Volta (BRIEF §3b): 8 áreas com relevo, vegetação, cor e luz próprios.
#
# Saída (para a cena, o Ambiente e o Desempenho): data/mata_sem_volta/zonas.u8, uma grade de 2 m
# (x0 −200, z0 −215, 201 × 226 células, linha a linha em z, u8 = índice em IDS; 0 = fora do labirinto),
# descrita em regiao.json → "zonas" junto com os polígonos de projeto e as cores do mapa.
# A zona de um ponto: Z[floor((z − z0)/2), floor((x − x0)/2)].
import math

import numpy as np

import nucleo as N

IDS = ["fora", "orlaBambu", "mataVelha", "campina", "rio", "pedreiras", "penhasco", "campoBatalha", "bosqueNevoa"]
NOMES = {"orlaBambu": "Orla de bambu", "mataVelha": "Mata velha", "campina": "Campina aberta", "rio": "Rio e riachos",
         "pedreiras": "Pedreiras", "penhasco": "Penhasco", "campoBatalha": "Campo de batalha antigo",
         "bosqueNevoa": "Bosque da névoa"}
CORES = {"orlaBambu": (150, 190, 90), "mataVelha": (40, 90, 50), "campina": (205, 185, 90), "rio": (70, 130, 200),
         "pedreiras": (150, 140, 130), "penhasco": (110, 90, 80), "campoBatalha": (120, 105, 110), "bosqueNevoa": (200, 200, 215)}
CEL = 2.0
ZX0, ZZ0 = N.X0, N.Z0
ZNX, ZNZ = int(math.ceil(N.NX / CEL)), int(math.ceil(N.NZ / CEL))

# polígonos de projeto, em ordem (o de baixo pinta por cima); a mata velha é o fundo
POLIGONOS = [
    ("orlaBambu", [(-175, -215), (175, -215), (175, -142), (-175, -142)]),
    ("campina", [(-175, -142), (-52, -142), (-52, -40), (-40, 0), (-60, 14), (-175, 14)]),
    ("pedreiras", [(56, -142), (175, -142), (175, 140), (100, 140), (70, 118), (56, 80)]),
    ("campoBatalha", [(-16, 58), (44, 58), (46, 102), (-16, 104)]),
    ("bosqueNevoa", [(-120, 132), (24, 132), (24, 200), (-120, 200)]),
]
# o penhasco: a trilha rN → e11 → e12 na beira de um paredão; por fora sobe a rocha, por dentro despenca
PENHASCO = {"pontos": [(58, 170), (12, 172)], "meia": 6.0, "parede": 11.0, "queda": 10.0,
            "largura": 7.0, "dentro": (40.0, 120.0)}
CACHOEIRA = (-118.8, 38.5, 26.0)


def _dentro(px, pz, pol):
    """Máscara ponto-em-polígono (par-ímpar) para arrays."""
    m = np.zeros(px.shape, bool)
    n = len(pol)
    for k in range(n):
        x1, z1 = pol[k]
        x2, z2 = pol[(k + 1) % n]
        cruza = ((z1 > pz) != (z2 > pz)) & (px < (x2 - x1) * (pz - z1) / ((z2 - z1) or 1e-9) + x1)
        m ^= cruza
    return m


def _lado(px, pz, pts, ref):
    """+1 do lado de fora da polilinha (longe de `ref`), −1 do lado de dentro; e a distância."""
    best = np.full(px.shape, 1e9)
    lado = np.zeros(px.shape)
    for (ax, az), (bx, bz) in zip(pts[:-1], pts[1:]):
        dx, dz = bx - ax, bz - az
        L2 = dx * dx + dz * dz
        t = np.clip(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1)
        qx, qz = ax + t * dx, az + t * dz
        d = np.hypot(px - qx, pz - qz)
        nx, nz = -dz, dx
        if (ref[0] - ax) * nx + (ref[1] - az) * nz > 0:
            nx, nz = -nx, -nz
        s = np.sign((px - qx) * nx + (pz - qz) * nz)
        m = d < best
        best = np.where(m, d, best)
        lado = np.where(m, s, lado)
    return best, lado


def penhasco(H):
    """Relevo do penhasco: paredão por fora da trilha, queda por dentro. Devolve H novo e a máscara (1 m)
    da vista (a queda, onde não nasce árvore para a Torre aparecer)."""
    P = PENHASCO
    xs = N.X0 + np.arange(N.NX)
    zs = N.Z0 + np.arange(N.NZ)
    PX, PZ = np.meshgrid(xs, zs)
    d, lado = _lado(PX, PZ, P["pontos"], P["dentro"])
    k = np.clip((d - P["meia"]) / P["largura"], 0, 1) ** 0.7
    sobe = (lado > 0) * k * P["parede"]
    desce = (lado < 0) * k * P["queda"]
    # some nas pontas (não corta as clareiras rN e e12 ao meio)
    # distância ao longo da trilha até a ponta mais perto (projeção na polilinha; fora dela = sem efeito)
    ao_longo = np.full(PX.shape, -1.0)
    tot = 0.0
    segs = list(zip(P["pontos"][:-1], P["pontos"][1:]))
    Ltot = sum(math.hypot(bx - ax, bz - az) for (ax, az), (bx, bz) in segs)
    best = np.full(PX.shape, 1e9)
    for (ax, az), (bx, bz) in segs:
        dx, dz = bx - ax, bz - az
        L = math.hypot(dx, dz)
        t = ((PX - ax) * dx + (PZ - az) * dz) / (L * L)
        dd = np.hypot(PX - (ax + np.clip(t, 0, 1) * dx), PZ - (az + np.clip(t, 0, 1) * dz))
        m = dd < best
        s_ = np.where((t > 0) & (t < 1), tot + t * L, -1.0)
        ao_longo = np.where(m, s_, ao_longo)
        best = np.where(m, dd, best)
        tot += L
    pontas = np.where(ao_longo >= 0, np.minimum(ao_longo, Ltot - ao_longo), -1.0)
    f = np.clip((pontas - 8) / 5, 0, 1)
    perto = d < P["meia"] + P["largura"] + 1
    H2 = H + np.where(perto, (sobe - desce) * f, 0.0)
    vista = perto & (lado < 0) & (d > P["meia"] + 1) & (f > 0.3)
    return H2, vista


def mapa(A, H):
    """Grade de zonas (ZNZ × ZNX, u8) a partir dos polígonos, do rio (água) e do penhasco."""
    xs = ZX0 + (np.arange(ZNX) + 0.5) * CEL
    zs = ZZ0 + (np.arange(ZNZ) + 0.5) * CEL
    PX, PZ = np.meshgrid(xs, zs)
    Z = np.full((ZNZ, ZNX), IDS.index("mataVelha"), np.uint8)
    for nome, pol in POLIGONOS:
        Z[_dentro(PX, PZ, pol)] = IDS.index(nome)
    # rio: até 12 m da água (rio, riachos, lagoa) e a cachoeira
    agua = np.isfinite(A) & (A > H + 0.05)
    ag2 = agua[:ZNZ * 2:2, :ZNX * 2:2]
    ag2 = np.pad(ag2, ((0, ZNZ - ag2.shape[0]), (0, ZNX - ag2.shape[1])))
    rio = N.dilatar(ag2, 6)
    cx, cz, cr = CACHOEIRA
    rio |= np.hypot(PX - cx, PZ - cz) < cr
    rio &= Z != IDS.index("bosqueNevoa")
    Z[rio] = IDS.index("rio")
    d, _ = _lado(PX, PZ, PENHASCO["pontos"], PENHASCO["dentro"])
    Z[d < PENHASCO["meia"] + PENHASCO["largura"] + 2] = IDS.index("penhasco")
    fora = (PX < -172) | (PX > 172) | (PZ < -206) | (PZ > 200)
    Z[fora] = 0
    return Z


_Z = None
VISTA = None


def usar(Z):
    global _Z
    _Z = Z


def em(x, z):
    """Nome da zona no ponto (x, z)."""
    i = int((x - ZX0) // CEL)
    j = int((z - ZZ0) // CEL)
    if _Z is None or not (0 <= i < ZNX and 0 <= j < ZNZ):
        return "fora"
    return IDS[_Z[j, i]]


def descrever(Z):
    cont = {IDS[k]: int((Z == k).sum()) for k in range(len(IDS))}
    return {
        "arquivo": "zonas.u8", "x0": ZX0, "z0": ZZ0, "cell": CEL, "nx": ZNX, "nz": ZNZ, "ordem": "linhas em z, u8",
        "ids": IDS, "nomes": NOMES, "cores": {k: "#%02x%02x%02x" % v for k, v in CORES.items()},
        "poligonos": [{"zona": n, "pontos": [list(p) for p in pol]} for n, pol in POLIGONOS],
        "penhasco": {"trilha": [list(p) for p in PENHASCO["pontos"]], "quedaLado": "dentro (sul/oeste)",
                     "altura": PENHASCO["queda"], "nota": "queda mata (BRIEF §3b); a sim ainda não derruba ninguém"},
        "areaM2": {k: v * CEL * CEL for k, v in cont.items()},
    }
