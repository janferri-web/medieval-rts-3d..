# Cenário da Mata Sem Volta: paredes de mata (troncos, espinheiros, bambu, pedras, raízes) ao longo do
# labirinto, vegetação da Floresta reaproveitada, marcos altos, Pedras de Descanso, ruínas e fitas.
import math
import random

import numpy as np

import nucleo as N
import zonas as ZN

# espécies que têm tronco/volume (não ficam dentro da trilha)
SOLIDAS = {"cedar", "cedarYoung", "pine", "maple", "bamboo", "mossRock", "log", "stump", "shrub"}

# fatia: cenário só até esta distância (m) do chão andável
FATIA_MARGEM = 12.0

# pedaços de construção reaproveitados (peças GLB do kit já exportadas)
CONS = "res://assets/cenario/construcoes/"


def camadas(B, nmax=12):
    """Para cada célula bloqueada (1), a distância em células até a célula livre mais perto (1..nmax);
    0 = livre ou longe. Para as livres, a distância até a parede, negativa (−1..−nmax)."""
    W = B == 0
    P = B == 1
    K = np.zeros(B.shape, np.int16)
    fr = W.copy()
    for k in range(1, nmax + 1):
        nv = N.dilatar(fr, 1)
        anel = nv & ~fr
        K[anel & P] = k
        fr = nv
    fr = ~W
    for k in range(1, nmax + 1):
        nv = N.dilatar(fr, 1)
        anel = nv & ~fr
        K[anel & W] = -k
        fr = nv
    return K


class Espalhador:
    """Aceita pontos com espaçamento mínimo por classe (hash em grade)."""

    def __init__(self):
        self.g = {}

    def livre(self, cls, x, z, r):
        c = int(math.floor(x / r)), int(math.floor(z / r))
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for (px, pz) in self.g.get((cls, r, c[0] + di, c[1] + dj), ()):
                    if (px - x) ** 2 + (pz - z) ** 2 < r * r:
                        return False
        return True

    def por(self, cls, x, z, r):
        c = int(math.floor(x / r)), int(math.floor(z / r))
        self.g.setdefault((cls, r, c[0], c[1]), []).append((x, z))


def na_zona(zonas, tipo, x, z):
    for zn in zonas:
        if zn["tipo"] == tipo and (x - zn["x"]) ** 2 + (z - zn["z"]) ** 2 < zn["r"] ** 2:
            return True
    return False


# variantes de modelo por espécie: espécie → grupo que recebe todas (dict = por variante; None = tira)
UNIR = {
    "cedar": {"cedar_0": "cedar_0", "cedar_1": "cedar_0", "cedar_2": "cedar_2"},
    "maple": None,
}


def montar(planta, Mlab, H_novo, H_velho, cen_flo, rng):
    """Devolve (cenario dict, obstáculos novos, paredes novas, superfícies novas, estatísticas)."""
    B = Mlab["B"]
    K = camadas(B)
    NOS = planta.NOS
    est = {}

    # ------------------------------------------------------------ grupos da Floresta (tons e campos)
    grupos = {}
    for k, g in cen_flo["instancias"].items():
        grupos[k] = {kk: vv for kk, vv in g.items() if kk != "dados"}
        grupos[k]["dados"] = []
    tons = {k: g["dados"] for k, g in cen_flo["instancias"].items()}

    def cel(x, z):
        i, j = N.ij(x, z)
        if 0 <= i < N.BX and 0 <= j < N.BZ:
            return int(B[j, i]), int(K[j, i])
        return 1, 12

    # pontos dos marcos: copa aberta ao redor (para se verem de longe)
    marcos = [(NOS[k][0], NOS[k][1], r) for k, r in (("T", 16), ("TO", 18)) if k in NOS] + [(planta.TORRE[0], planta.TORRE[1], 15)]

    # fatia: nada de cenário além de FATIA_MARGEM m do chão andável (a névoa fecha antes; orçamento do celular)
    if planta.FATIA:
        perto_fatia = N.dilatar(B == 0, int(FATIA_MARGEM / N.BC))
    else:
        perto_fatia = None

    def longe_da_fatia(x, z):
        if perto_fatia is None:
            return False
        i, j = N.ij(x, z)
        return not (0 <= i < N.BX and 0 <= j < N.BZ and perto_fatia[j, i])

    def perto_marco(x, z):
        return any((x - a) ** 2 + (z - b) ** 2 < r * r for a, b, r in marcos)

    # ------------------------------------------------------------ vegetação da Floresta reaproveitada
    tirados = 0
    for k, g in cen_flo["instancias"].items():
        esp = g["especie"]
        campos = g["campos"]
        for row in g["dados"]:
            x, y, z = row[0], row[1], row[2]
            b, kk = cel(x, z)
            if longe_da_fatia(x, z):
                tirados += 1
                continue
            if esp in SOLIDAS:
                if b != 1 or kk < 2:
                    tirados += 1
                    continue
                if esp in ("cedar", "pine", "cedarYoung", "maple") and perto_marco(x, z):
                    tirados += 1
                    continue
            else:
                if b == 1 and kk == 0:
                    pass
            dy = N.chao(H_novo, x, z) - N.chao(H_velho, x, z)
            r2 = list(row)
            r2[1] = round(y + dy, 3)
            grupos[k]["dados"].append(r2)
    est["floresta_tiradas"] = tirados

    # afundamento de cada grupo (y já traz o `sink` da espécie): mediana de (chão − y)/escala
    afund = {}
    for k, g in cen_flo["instancias"].items():
        campos = g["campos"]
        iS = campos.index("sy") if "sy" in campos else campos.index("s")
        v = sorted((N.chao(H_velho, r[0], r[2]) - r[1]) / max(r[iS], 0.05) for r in g["dados"][:400])
        afund[k] = v[len(v) // 2] if v else 0.0

    # ------------------------------------------------------------ paredes novas
    E = Espalhador()
    novos = {k: 0 for k in grupos}

    def tom(gk, escurece=1.0, folha=None):
        base = rng.choice(tons[gk])
        campos = grupos[gk]["campos"]
        i0 = campos.index("r0") if "r0" in campos else None
        out = []
        if i0 is None:
            return out
        n = (len(campos) - i0) // 3
        if "baixa" in campos:
            n = (campos.index("baixa") - i0) // 3
        for p in range(n):
            c = base[i0 + 3 * p: i0 + 3 * p + 3]
            if folha is not None and (p == 1 or n == 1):
                c = folha
            out += [round(v * escurece, 3) for v in c]
        return out

    def poe(gk, x, z, yaw, s, sink=None, folha=None, escurece=0.92):
        g = grupos[gk]
        campos = g["campos"]
        if sink is None:
            sink = afund.get(gk, 0.0)
        y = round(N.chao(H_novo, x, z) - sink * (s if isinstance(s, float) else s[1]), 3)
        if "sx" in campos:
            row = [round(x, 3), y, round(z, 3), round(yaw, 4), round(s[0], 3), round(s[1], 3), round(s[2], 3)]
        else:
            row = [round(x, 3), y, round(z, 3), round(yaw, 4), round(s, 3)]
        row += tom(gk, escurece, folha)
        if "baixa" in campos:
            row.append(1 if rng.random() < 0.5 else 0)
        g["dados"].append(row)
        novos[gk] += 1

    ys, xs = np.nonzero((K > 0) & (K <= 11))
    ordem = rng.sample(range(len(ys)), len(ys))
    zonas = planta.ZONAS
    for idx in ordem:
        j, i = ys[idx], xs[idx]
        k = int(K[j, i])
        x, z = N.centro(i, j)
        x += rng.uniform(-0.2, 0.2)
        z += rng.uniform(-0.2, 0.2)
        if Mlab["ravina"][j, i] or Mlab["deck"][j, i]:
            continue
        zn = ZN.em(x, z)
        vj, vi = int(z - N.Z0), int(x - N.X0)
        vista = ZN.VISTA is not None and 0 <= vj < N.NZ and 0 <= vi < N.NX and bool(ZN.VISTA[vj, vi])
        bambu = zn == "orlaBambu" or na_zona(zonas, "bambuzal", x, z)
        rocha = zn in ("pedreiras", "penhasco") or na_zona(zonas, "rochoso", x, z)
        espinho = zn == "campoBatalha" or na_zona(zonas, "espinheiro", x, z)
        palido = zn == "bosqueNevoa"
        campina = zn == "campina"
        velha = zn == "mataVelha"
        yaw = rng.uniform(-math.pi, math.pi)
        # tons por zona: pálido no bosque da névoa, cinza no campo de batalha, seco nas pedreiras
        folha_z = [0.78, 0.8, 0.74] if palido else ([0.55, 0.52, 0.48] if espinho else ([0.7, 0.66, 0.42] if rocha else None))
        if k <= 2:
            if vista:
                pass
            elif bambu and E.livre("bambu", x, z, 1.5):
                poe("bamboo_%d" % rng.randrange(3), x, z, yaw, rng.uniform(0.8, 1.05))
                E.por("bambu", x, z, 1.5)
            elif campina and E.livre("capim", x, z, 1.1):
                # parede da campina: capim alto e denso com moitas (a vista passa por cima)
                poe("grassTall_%d" % rng.randrange(2), x, z, yaw, rng.uniform(1.3, 1.8), folha=[0.86, 0.74, 0.38])
                E.por("capim", x, z, 1.1)
                if E.livre("borda", x, z, 3.2):
                    poe("shrub_%d" % rng.randrange(3), x, z, yaw, rng.uniform(1.1, 1.6), folha=[0.7, 0.62, 0.34])
                    E.por("borda", x, z, 3.2)
            elif rocha and E.livre("pedra", x, z, 2.4):
                sc = rng.uniform(1.3, 2.6)
                poe("mossRock_%d" % rng.randrange(4), x, z, yaw, (sc * rng.uniform(0.9, 1.3), sc * rng.uniform(0.8, 1.5), sc), sink=0.0,
                    folha=[0.62, 0.6, 0.56])
                E.por("pedra", x, z, 2.4)
            elif E.livre("borda", x, z, 1.7):
                folha = [0.62, 0.38, 0.3] if espinho else folha_z
                poe("shrub_%d" % rng.randrange(3), x, z, yaw, rng.uniform(0.9, 1.5), folha=folha,
                    escurece=0.8 if espinho else 0.95)
                E.por("borda", x, z, 1.7)
            if k == 2 and not rocha and not vista and rng.random() < 0.05 and E.livre("pedra", x, z, 7.0):
                sc = rng.uniform(0.7, 1.4)
                poe("mossRock_%d" % rng.randrange(4), x, z, yaw, (sc * rng.uniform(0.9, 1.2), sc * rng.uniform(0.8, 1.3), sc), sink=0.0)
                E.por("pedra", x, z, 7.0)
            # raízes: muitas na mata velha
            if k == 2 and not vista and E.livre("raiz", x, z, 5.0 if velha else 9.0) and rng.random() < (0.6 if velha else 0.25):
                poe("stump_2", x, z, yaw, rng.uniform(1.2, 1.9) if velha else rng.uniform(0.9, 1.4))
                E.por("raiz", x, z, 5.0 if velha else 9.0)
        elif k in (3, 4):
            if vista:
                if rocha and E.livre("pedra", x, z, 6.0) and rng.random() < 0.3:
                    sc = rng.uniform(0.8, 1.6)
                    poe("mossRock_%d" % rng.randrange(4), x, z, yaw, (sc, sc, sc), sink=0.0, folha=[0.62, 0.6, 0.56])
                    E.por("pedra", x, z, 6.0)
            elif bambu:
                if E.livre("bambu", x, z, 1.6):
                    poe("bamboo_%d" % rng.randrange(3), x, z, yaw, rng.uniform(0.9, 1.15))
                    E.por("bambu", x, z, 1.6)
            elif campina:
                # poucas árvores: pinheiros soltos; o capim e as moitas fecham a parede
                if E.livre("capim", x, z, 1.2):
                    poe("grassTall_%d" % rng.randrange(2), x, z, yaw, rng.uniform(1.4, 1.9), folha=[0.86, 0.74, 0.38])
                    E.por("capim", x, z, 1.2)
                if E.livre("borda", x, z, 2.6):
                    poe("shrub_%d" % rng.randrange(3), x, z, yaw, rng.uniform(1.4, 2.0), folha=[0.62, 0.58, 0.32])
                    E.por("borda", x, z, 2.6)
                if E.livre("tronco", x, z, 9.0) and not perto_marco(x, z) and rng.random() < 0.3:
                    poe("pine_%d" % rng.randrange(3), x, z, yaw, rng.uniform(0.9, 1.2), escurece=0.9)
                    E.por("tronco", x, z, 9.0)
            elif rocha:
                # pedreira: rochas grandes e pinheiros tortos (escala desigual), pouco verde
                if E.livre("pedra", x, z, 3.0):
                    sc = rng.uniform(1.6, 3.0)
                    poe("mossRock_%d" % rng.randrange(4), x, z, yaw, (sc * rng.uniform(0.8, 1.3), sc * rng.uniform(0.9, 1.7), sc), sink=0.0,
                        folha=[0.6, 0.58, 0.55])
                    E.por("pedra", x, z, 3.0)
                elif E.livre("tronco", x, z, 4.0) and not perto_marco(x, z):
                    poe("pine_%d" % rng.randrange(3), x, z, yaw, rng.uniform(0.7, 1.1), escurece=0.8, folha=[0.6, 0.62, 0.4])
                    E.por("tronco", x, z, 4.0)
            elif E.livre("tronco", x, z, (4.2 if planta.FATIA else 3.2) if velha else 2.6) and not perto_marco(x, z):
                r = rng.random()
                if velha or r < 0.42:
                    # mata velha: cedros gigantes e escuros
                    gk, s_ = "cedar_%d" % rng.randrange(3), (rng.uniform(1.2, 1.7) if velha else rng.uniform(0.7, 1.05))
                elif r < 0.72:
                    gk, s_ = "pine_%d" % rng.randrange(3), rng.uniform(0.8, 1.2)
                else:
                    gk, s_ = "cedarYoung_%d" % rng.randrange(3), rng.uniform(0.9, 1.3)
                if palido and rng.random() < 0.5:
                    gk, s_ = "cedarYoung_%d" % rng.randrange(3), rng.uniform(0.7, 1.1)
                poe(gk, x, z, yaw, s_, escurece=0.7 if velha else 0.88, folha=folha_z)
                E.por("tronco", x, z, (4.2 if planta.FATIA else 3.2) if velha else 2.6)
            if k == 3 and not vista and E.livre("tora", x, z, 8.0 if espinho else 14.0) and rng.random() < (0.2 if espinho else 0.08):
                poe("log_%d" % rng.randrange(3), x, z, yaw, rng.uniform(0.9, 1.3))
                E.por("tora", x, z, 8.0 if espinho else 14.0)
        elif 8 <= k <= 11:
            if vista or campina:
                if campina and not vista and E.livre("fundo", x, z, 14.0) and rng.random() < 0.3:
                    poe("pine_%d" % rng.randrange(3), x, z, yaw, rng.uniform(0.9, 1.3), escurece=0.85)
                    E.por("fundo", x, z, 14.0)
            elif E.livre("fundo", x, z, 7.0 if planta.FATIA else 4.8) and not perto_marco(x, z):
                if bambu:
                    gk = "bamboo_%d" % rng.randrange(3)
                elif rocha:
                    gk = "pine_%d" % rng.randrange(3)
                else:
                    gk = ("cedar_%d" if rng.random() < 0.6 else "pine_%d") % rng.randrange(3)
                poe(gk, x, z, yaw, rng.uniform(1.2, 1.6) if velha else rng.uniform(0.85, 1.2), escurece=0.85, folha=folha_z)
                E.por("fundo", x, z, 7.0 if planta.FATIA else 4.8)
    # samambaia rente à parede, do lado da trilha
    ys, xs = np.nonzero(K == -1)
    for idx in rng.sample(range(len(ys)), len(ys) // 3):
        x, z = N.centro(xs[idx], ys[idx])
        if ZN.em(x, z) == "bosqueNevoa" and E.livre("flor", x, z, 2.0):
            poe("flowers_%d" % rng.randrange(4), x, z, rng.uniform(-3, 3), rng.uniform(0.9, 1.3), folha=[0.85, 0.12, 0.1])
            E.por("flor", x, z, 2.0)
        elif E.livre("fern", x, z, 2.2):
            poe("fern_%d" % rng.randrange(3), x, z, rng.uniform(-3, 3), rng.uniform(0.8, 1.2))
            E.por("fern", x, z, 2.2)
    # juncos na beira da água funda cavada
    W2 = (B == 2) & N.dilatar(B == 0, 2)
    ys, xs = np.nonzero(W2)
    for idx in rng.sample(range(len(ys)), len(ys) // 2):
        x, z = N.centro(xs[idx], ys[idx])
        if E.livre("junco", x, z, 1.8):
            poe("reeds_%d" % rng.randrange(2), x, z, rng.uniform(-3, 3), rng.uniform(0.9, 1.3))
            E.por("junco", x, z, 1.8)
    # pedras na beira da garganta
    ys, xs = np.nonzero(Mlab["ravina"] & (B == 1))
    for idx in rng.sample(range(len(ys)), len(ys) // 6):
        x, z = N.centro(xs[idx], ys[idx])
        if E.livre("pedraRav", x, z, 4.0) and rng.random() < 0.6:
            sc = rng.uniform(1.2, 2.6)
            poe("mossRock_%d" % rng.randrange(4), x, z, rng.uniform(-3, 3), (sc, sc * rng.uniform(0.8, 1.4), sc * rng.uniform(0.8, 1.2)))
            E.por("pedraRav", x, z, 4.0)
    est["novas"] = {k: v for k, v in novos.items() if v}

    # ------------------------------------------------------------ peças únicas, obstáculos, pisos
    pecas = {k: v for k, v in cen_flo["pecas"].items() if k in grupos or any(g.get("lod") == k for g in grupos.values())}
    unicas = []
    obst = []
    paredes = []
    sups = []
    luzes = []

    def unica(peca, arq, x, z, yaw, escala=1.0, tipo=None, uid=None, y=None, **extra):
        pecas[peca] = CONS + arq + ".glb" if not arq.startswith("res://") else arq
        u = {"peca": peca, "x": round(x, 3), "y": round(N.chao(H_novo, x, z) if y is None else y, 4), "z": round(z, 3),
             "yaw": round(yaw, 4), "escala": escala, "tipo": tipo or arq}
        if uid:
            u["id"] = uid
        u.update(extra)
        unicas.append(u)
        return u

    # construções da Floresta mantidas (ponte, templo) e a água
    for u in cen_flo["unicas"]:
        dentro = any(xa <= u["x"] <= xb and za <= u["z"] <= zb for xa, za, xb, zb in planta.MANTER.values())
        if (u["peca"] == "agua" or dentro) and not (u["peca"] != "agua" and longe_da_fatia(u["x"], u["z"])):
            pecas[u["peca"]] = cen_flo["pecas"][u["peca"]]
            unicas.append(dict(u))
    for L in cen_flo.get("luzes", []):
        if any(xa <= L["x"] <= xb and za <= L["z"] <= zb for xa, za, xb, zb in planta.MANTER.values()):
            luzes.append(L)

    # pontes de tronco: log_2 (8,7 m) em escala, piso arqueado por cima
    for pid, P in planta.PONTES.items():
        if P["tipo"] != "tronco":
            continue
        (ax, az), (bx, bz) = P["a"], P["b"]
        L = math.hypot(bx - ax, bz - az)
        ux, uz = (bx - ax) / L, (bz - az) / L
        h = max(N.chao(H_novo, ax, az), N.chao(H_novo, bx, bz)) + 0.1
        s = (L + 1.5) / 8.7
        mx, mz = (ax + bx) / 2, (az + bz) / 2
        yaw = math.atan2(-uz, ux)
        rot = math.atan2(ux, uz)
        arco = 0.35
        y_log = h + arco - 1.0 * s + 0.15
        unica("ponte_" + pid, "res://assets/cenario/vegetacao/log_2.glb", mx, mz, yaw, round(s, 3), tipo="troncoPonte", uid=pid, y=round(y_log, 3))
        R = math.hypot(P["largura"], L) / 2 + 1
        sups.append({"tipo": "piso", "x": round(mx, 3), "z": round(mz, 3), "w": P["largura"], "d": round(L, 3), "rot": round(rot, 6),
                     "h": round(h, 3), "arco": arco, "eixo": "z", "caixa": [round(mx - R, 3), round(mz - R, 3), round(mx + R, 3), round(mz + R, 3)],
                     "dono": pid})
        # galhos nas pontas (leitura do tronco caído)
        for (px, pz) in ((ax - ux * 1.5, az - uz * 1.5), (bx + ux * 1.5, bz + uz * 1.5)):
            poe("stump_2", px + uz * 2.2, pz - ux * 2.2, rng.uniform(-3, 3), 1.1)

    # Pedras de Descanso: santuário do kit + rocha grande com musgo ao lado
    sants = []
    glbs = ["santuarioEntrada", "santuarioPonte", "santuarioClareira", "santuarioAldeia", "santuarioEscadaria", "santuarioDojo"]
    pedras = [k for k, v in NOS.items() if v[3] == "pedra" or v[3] == "inicio"]
    pedras.sort(key=lambda k: (NOS[k][1], NOS[k][0]))
    for n, nid in enumerate(pedras):
        x0, z0, r, _ = NOS[nid]
        ang = 2.4 + n * 1.3
        x = x0 + math.cos(ang) * r * 0.55
        z = z0 + math.sin(ang) * r * 0.55
        rot = math.atan2(x0 - x, z0 - z)
        pid = "pd%d" % (n + 1)
        # a pedra (rocha com corda e fita, chama ao acender) é desenhada pela cena; aqui só o colisor
        obst.append({"x": round(x, 3), "z": round(z, 3), "r": 0.95, "kind": "pedra", "dono": pid})
        sants.append({"id": pid, "no": nid, "x": round(x, 3), "z": round(z, 3), "rot": round(rot, 4), "r": 3})

    # marcos altos: desenhados pela cena (objetos_mata.gd, a partir de `marcosAltos` e `fim` da missão);
    # aqui só os colisores, nas mesmas medidas
    if "T" in NOS:
        T = NOS["T"]
        xt, zt = T[0] + 3, T[1] + 4
        obst.append({"x": xt, "z": zt, "r": 2.2, "kind": "tronco", "dono": "arvoreMorta"})
        for a in range(5):   # raízes abertas (a cena põe 5, a 2 m, inclinadas para fora)
            ang = math.tau * a / 5.0 + 0.3
            obst.append({"x": round(xt + math.sin(ang) * 3.0, 3), "z": round(zt + math.cos(ang) * 3.0, 3), "r": 0.7, "kind": "raiz", "dono": "arvoreMorta"})
    TOn = NOS.get("TO")
    yaw_t = planta.TORII_YAW
    for sx in ((-2.3, 2.3) if TOn else ()):
        px = TOn[0] + math.cos(yaw_t) * sx * planta.TORII_ESCALA
        pz = TOn[1] - math.sin(yaw_t) * sx * planta.TORII_ESCALA
        obst.append({"x": round(px, 3), "z": round(pz, 3), "r": round(0.55 * planta.TORII_ESCALA, 3), "kind": "toriiGate", "dono": "toriiTorto"})
    G = NOS["G"]
    TX, TZ = planta.TORRE
    pp = planta.TORRE_PERNAS
    for sx in (-1, 1):
        for sz in (-1, 1):
            obst.append({"x": round(TX + sx * pp, 3), "z": round(TZ + sz * pp, 3), "r": 0.4, "kind": "pernaTorre", "dono": "fim"})
        obst.append({"x": round(TX + sx * planta.TORRE_BRASEIRO, 3), "z": round(TZ + planta.TORRE_BRASEIRO, 3), "r": 0.6, "kind": "campfire", "dono": "fim"})
    # caminho de lanternas e estátuas diante da Torre
    F = NOS["F"]
    for n, (sx, sz) in enumerate(((-6, 6), (6, 6), (-6, -2), (6, -2))):
        unica("lanternaFim%d" % (n + 1), "stoneLantern_0%d" % (n % 5 + 1), F[0] + sx, F[1] + sz, 0.0, 1.2, tipo="stoneLantern")
        obst.append({"x": F[0] + sx, "z": F[1] + sz, "r": 0.5, "kind": "stoneLantern"})
    for n, sx in enumerate((-12, 12)):
        unica("budaFim%d" % (n + 1), "buddhaStatue_0%d" % (n + 2), F[0] + sx, F[1] + 8, math.pi + (0.4 if sx < 0 else -0.4), 1.3, tipo="buddhaStatue")
        obst.append({"x": F[0] + sx, "z": F[1] + 8, "r": 1.4, "kind": "buddhaStatue"})

    # ruínas e santuários pequenos nas clareiras (borda da clareira, fora do meio da luta)
    decor = [
        ("c1", "jizo_01", 0.75, 1.0, 0.3), ("c1", "jizo_02", 0.8, 1.0, 0.3),
        ("w2", "smallShrine_01", 0.7, 1.0, 0.9), ("w2", "stoneLantern_02", 0.65, 1.0, 0.4),
        ("w6", "watchTower_01", 0.7, 1.0, 1.9), ("c2", "stoneWall_01", 0.85, 0.45, None),
        ("c7", "buddhaStatue_01", 0.72, 1.1, 1.3), ("e2", "stoneLantern_03", 0.7, 1.0, 0.4),
        ("e8", "stoneWall_01", 0.85, 0.4, None), ("w10", "altarGruta", 0.75, 1.0, 1.4),
        ("rN", "stoneWall_01", 0.85, 0.5, None), ("w4", "smallShrine_02", 0.7, 1.0, 0.9),
        ("c9", "smallShrine_03", 0.75, 1.0, 0.9), ("rC", "jizo_01", 0.6, 1.0, 0.3), ("d7", "buddhaStatue_03", 0.4, 1.0, 1.3),
        ("ef2", "jizo_02", 0.5, 1.0, 0.3), ("ef4", "jizo_01", 0.5, 1.0, 0.3), ("ef1", "jizo_02", 0.5, 1.0, 0.3),
        ("ef3", "jizo_01", 0.5, 1.0, 0.3), ("d1", "stoneLantern_04", 0.4, 1.0, 0.4), ("x2", "jizo_01", 0.2, 1.0, 0.3),
        # Campo da Batalha Velha (c8): estandartes quebrados, armas enferrujadas no suporte, carroça e tenda rasgada
        ("c8", "bannerPole_01", 0.6, 1.0, 0.25), ("c8", "bannerPole_02", 0.7, 1.0, 0.25), ("c8", "bannerPole_01", 0.5, 0.9, 0.25),
        ("c8", "weaponRack_01", 0.65, 1.0, 0.6), ("c8", "woodenCart_01", 0.75, 1.0, 1.2), ("c8", "tent_03", 0.8, 1.0, 1.6),
        ("c5", "stoneLantern_07", 0.85, 1.0, 0.4),
    ]
    contagem = {}
    for nid, arq, fr, esc, r_ob in decor:
        if nid not in NOS:
            continue
        x0, z0, r, _ = NOS[nid]
        ang = rng.uniform(-math.pi, math.pi)
        if r_ob is None:
            # muro em ruína: meio enterrado na mata da borda (nunca atravessa trilha nem clareira):
            # o segmento inteiro, inflado pelo raio de quem anda, fica em célula de parede (k ≥ 3)
            hl = 13.1 * esc
            achou = None
            for q in range(72):
                a2 = ang + q * 0.29
                for extra in (2.0, 3.5, 5.0):
                    x = x0 + math.cos(a2) * (r + extra)
                    z = z0 + math.sin(a2) * (r + extra)
                    yaw = math.atan2(x0 - x, z0 - z)
                    c, s_ = math.cos(yaw), math.sin(yaw)
                    ok = True
                    for t in range(-6, 7):
                        px, pz = x + c * hl * t / 6, z - s_ * hl * t / 6
                        b, kk = cel(px, pz)
                        if b != 1 or 0 < kk < 3:
                            ok = False
                            break
                    if ok:
                        achou = (x, z, yaw)
                        break
                if achou:
                    break
            if achou is None:
                continue
            x, z, yaw = achou
            c, s_ = math.cos(yaw), math.sin(yaw)
            contagem[arq] = contagem.get(arq, 0) + 1
            nome = "%s_%s_%d" % (arq, nid, contagem[arq])
            unica(nome, arq, x, z, yaw, esc, tipo=arq.split("_")[0])
            paredes.append({"x1": round(x - c * hl, 3), "z1": round(z + s_ * hl, 3), "x2": round(x + c * hl, 3), "z2": round(z - s_ * hl, 3),
                            "r": 0.5, "dono": nome})
            continue
        # procura um ponto livre na borda da clareira
        for _ in range(40):
            x = x0 + math.cos(ang) * r * fr
            z = z0 + math.sin(ang) * r * fr
            b, _k = cel(x, z)
            if b == 0 and _k <= -3:
                break
            ang += 0.37
        yaw = math.atan2(x0 - x, z0 - z)
        contagem[arq] = contagem.get(arq, 0) + 1
        nome = "%s_%s_%d" % (arq, nid, contagem[arq])
        unica(nome, arq, x, z, yaw, esc, tipo=arq.split("_")[0])
        if r_ob is not None:
            obst.append({"x": round(x, 3), "z": round(z, 3), "r": r_ob * esc, "kind": arq.split("_")[0]})
        else:
            # muro em ruína: segmento de 26 m × escala, eixo x local
            hl = 13.1 * esc
            c, s = math.cos(yaw), math.sin(yaw)
            paredes.append({"x1": round(x - c * hl, 3), "z1": round(z + s * hl, 3), "x2": round(x + c * hl, 3), "z2": round(z - s * hl, 3),
                            "r": 0.5, "dono": nome})

    # pedras de cobertura dentro das arenas grandes (quebram a linha de visão dos arqueiros)
    for nid, v in NOS.items():
        if v[3] != "arena" or v[2] < 10:
            continue
        for q in range(2):
            ang = rng.uniform(-math.pi, math.pi)
            x = v[0] + math.cos(ang) * v[2] * 0.45
            z = v[1] + math.sin(ang) * v[2] * 0.45
            b, _k = cel(x, z)
            if b != 0 or _k > -4:
                continue
            sc = rng.uniform(1.3, 1.8)
            poe("mossRock_%d" % rng.randrange(4), x, z, ang, (sc, sc * 1.2, sc))
            obst.append({"x": round(x, 3), "z": round(z, 3), "r": round(1.0 * sc, 2), "kind": "pedra"})

    # fitas caídas nos troncos (candidatos marcaram o caminho): ao longo das rotas principais
    fitas = []
    cores = ["#b8322a", "#d8c9a0", "#3b5f8a", "#c9a12a"]
    for nome, rota in planta.ROTAS.items():
        acc = 0.0
        prox = 25.0
        for a, b in zip(rota[:-1], rota[1:]):
            linha = Mlab["linhas"].get((a, b)) or list(reversed(Mlab["linhas"][(b, a)]))
            am, comp = N.amostrar(linha, 1.0)
            for x, z, s in am:
                if acc + s >= prox:
                    prox += rng.uniform(32, 48)
                    # o tronco de parede mais perto, de um lado
                    melhor = None
                    for ang in (0, math.pi / 2, math.pi, -math.pi / 2):
                        for d in np.arange(1.5, 6.0, 0.5):
                            px, pz = x + math.cos(ang) * d, z + math.sin(ang) * d
                            bb, kk = cel(px, pz)
                            if bb == 1:
                                if melhor is None or d < melhor[0]:
                                    melhor = (d, px, pz, ang)
                                break
                    if melhor:
                        d, px, pz, ang = melhor
                        caida = rng.random() < 0.6
                        fitas.append({"x": round(px, 2), "y": round(N.chao(H_novo, px, pz) + (0.05 if caida else rng.uniform(1.2, 1.8)), 2),
                                      "z": round(pz, 2), "yaw": round(ang + math.pi, 3), "cor": rng.choice(cores),
                                      "caida": caida, "rota": nome})
            acc += comp

    # orçamento do celular (diretor, item 16: ≤ 200 draw calls): cada grupo vira uma MultiMesh por célula,
    # nível e superfície na cena, então menos grupos = menos draw calls. As variantes de modelo de cada
    # espécie viram uma só (a variação fica no giro, na escala e na cor); o cedro, que é a parede principal,
    # mantém 2 variantes. O bordo (5 árvores) sai.
    destino = {}
    unir = dict(UNIR)
    if planta.FATIA:
        # fatia: um cedro só (menos MultiMesh no celular)
        unir["cedar"] = {"cedar_0": "cedar_0", "cedar_1": "cedar_0", "cedar_2": "cedar_0"}
    for k, g in grupos.items():
        esp = g["especie"]
        alvo = unir.get(esp, "%s_0" % esp)
        if alvo is None:
            destino[k] = None
            continue
        if isinstance(alvo, dict):
            alvo = alvo.get(k, k)
        destino[k] = alvo if alvo in grupos and grupos[alvo]["campos"] == g["campos"] else k
    est["variantesUnidas"] = {}
    for k in list(grupos):
        alvo = destino.get(k, k)
        if alvo == k:
            continue
        if alvo is not None:
            grupos[alvo]["dados"].extend(grupos[k]["dados"])
            est["variantesUnidas"][k] = alvo
        else:
            est["variantesUnidas"][k] = "fora"
        del grupos[k]
    # longe menor (a mata fecha a vista e a névoa acaba antes; orçamento do celular)
    for k, g in grupos.items():
        if g["especie"] in ("cedar", "pine", "cedarYoung", "maple", "bamboo"):
            g["longe"] = min(g["longe"], 150)
        g["n"] = len(g["dados"])
    est["instancias"] = sum(g["n"] for g in grupos.values())
    est["porGrupo"] = {k: g["n"] for k, g in grupos.items()}
    est["unicas"] = len(unicas)
    est["fitas"] = len(fitas)
    cen = {
        "formato": 1,
        "regiao": "A Mata Sem Volta",
        "gerador": "tools/mata_sem_volta/gerar.py",
        "pecas": pecas,
        "unicas": unicas,
        "instancias": grupos,
        "luzes": luzes,
        "animadas": {u["peca"]: (["fx_halo", "fx_fumaca"] if u.get("tipo") == "restShrine" else ["fx_fogo"])
                     for u in unicas if u.get("tipo") in ("restShrine", "campfire")},
        "materiais": cen_flo["materiais"],
        "fitas": fitas,
    }
    return cen, obst, paredes, sups, sants, est
