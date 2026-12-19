# Estimativa de draw calls e triângulos da região, do jeito que game/cenario_floresta.gd monta a cena:
# uma MultiMesh por (célula, nível de detalhe, superfície) com faixas de visibilidade, e cada peça única
# com as suas primitivas. Câmeras ao longo das rotas principais, olhando para a frente.
# É uma OBSERVAÇÃO para comparar com a Floresta (mesmo método), não a medida do aparelho.
import json
import math
import os
import struct

import nucleo as N

HFOV = math.radians(88)       # fov vertical 55° em 16:9
SOMBRA = 80.0                 # directional_shadow_max_distance (ambiente.json)
K_CEL = 0.75                  # distâncias no celular (cenario_floresta.gd)
SUB = {"fern", "grassTall", "flowers", "shrub", "reeds"}

_glb = {}


def glb_info(res):
    """(primitivas, triângulos) de um GLB res://…"""
    if res in _glb:
        return _glb[res]
    p = os.path.join(N.RAIZ, res.replace("res://", ""))
    try:
        b = open(p, "rb").read()
        n = struct.unpack("<I", b[12:16])[0]
        J = json.loads(b[20:20 + n])
        prim = 0
        tri = 0
        for m in J.get("meshes", []):
            for pr in m["primitives"]:
                prim += 1
                a = J["accessors"][pr["indices"]] if "indices" in pr else J["accessors"][pr["attributes"]["POSITION"]]
                tri += a["count"] // 3
        _glb[res] = (prim, tri)
    except OSError:
        _glb[res] = (1, 0)
    return _glb[res]


def montar_celulas(cen, celular):
    cels = []
    k = K_CEL if celular else 1.0
    for gk, g in cen["instancias"].items():
        esp = g["especie"]
        campos = g["campos"]
        iB = campos.index("baixa") if "baixa" in campos else -1
        lod = g.get("lod")
        cel = 32.0 if lod else float(g.get("celula", 40))
        partes = len(g["partes"])
        tri0 = glb_info(cen["pecas"][gk])[1]
        tri1 = glb_info(cen["pecas"][lod])[1] if lod else 0
        por = {}
        for r in g["dados"]:
            if celular and iB >= 0 and (esp not in SUB or r[iB] < 0.5):
                continue
            key = (math.floor(r[0] / cel), math.floor(r[2] / cel))
            por.setdefault(key, 0)
            por[key] += 1
        longe = g["longe"] * k
        lodd = (g["lodDist"] or 0) * k
        for (ci, cj), n in por.items():
            cx, cz = (ci + 0.5) * cel, (cj + 0.5) * cel
            rad = cel * 0.71 + 6
            if lod:
                cels.append((cx, cz, rad, 0, lodd, partes, esp not in SUB, n * tri0 / max(partes, 1)))
                cels.append((cx, cz, rad, lodd, longe, partes, False, n * tri1 / max(partes, 1)))
            else:
                cels.append((cx, cz, rad, 0, longe, partes, esp not in SUB, n * tri0 / max(partes, 1)))
    return cels


def contar(cels, unicas, cam, celular, longe_cons):
    x, z, fx, fz = cam
    dc = 0
    tri = 0
    sombra = 0
    for (cx, cz, rad, d0, d1, partes, sombreia, tri_s) in cels:
        dx, dz = cx - x, cz - z
        d = math.hypot(dx, dz)
        if d - rad > d1 or d + rad < d0:
            continue
        if sombreia and d0 == 0 and d - rad < SOMBRA:
            sombra += partes
        if d > rad:
            ang = math.acos(max(-1, min(1, (dx * fx + dz * fz) / d)))
            if ang > HFOV / 2 + math.atan(rad / d):
                continue
        dc += partes
        tri += tri_s * partes
    for (ux, uz, prim, t) in unicas:
        dx, dz = ux - x, uz - z
        d = math.hypot(dx, dz)
        if d > longe_cons:
            continue
        if d > 15:
            ang = math.acos(max(-1, min(1, (dx * fx + dz * fz) / d)))
            if ang > HFOV / 2 + 0.3:
                continue
        dc += prim
        tri += t
    return dc, sombra, tri


def cameras(trilhas, passo=20.0):
    out = []
    for nome, pts in trilhas.items():
        P = [(p["x"], p["z"]) for p in pts]
        am, L = N.amostrar(P, 1.0)
        s = 0.0
        for k in range(0, len(am) - 3, int(passo)):
            x, z, _ = am[k]
            x2, z2, _ = am[min(k + 3, len(am) - 1)]
            L2 = math.hypot(x2 - x, z2 - z) or 1
            out.append((x, z, (x2 - x) / L2, (z2 - z) / L2))
    return out


def medir(cen, trilhas, celular, longe_cons):
    cels = montar_celulas(cen, celular)
    unicas = []
    for u in cen["unicas"]:
        if u["peca"] == "agua":
            continue
        prim, t = glb_info(cen["pecas"][u["peca"]])
        unicas.append((u["x"], u["z"], prim, t))
    res = [contar(cels, unicas, c, celular, longe_cons) for c in cameras(trilhas)]
    dc = [r[0] for r in res]
    sb = [r[1] for r in res]
    tr = [r[2] for r in res]
    return {"cameras": len(res), "drawMedia": round(sum(dc) / len(dc)), "drawMax": max(dc),
            "sombraMedia": round(sum(sb) / len(sb)), "sombraMax": max(sb),
            "triMedia": round(sum(tr) / len(tr)), "triMax": round(max(tr)), "multimeshes": len(cels)}


def estimar(cen, reg, M):
    out = {}
    out["mata_celular"] = medir(cen, reg["trilhas"], True, 170 * K_CEL)
    out["mata_pc"] = medir(cen, reg["trilhas"], False, 170)
    flo_c = json.load(open(os.path.join(N.FLORESTA, "cenario.json"), encoding="utf-8"))
    flo_r = json.load(open(os.path.join(N.FLORESTA, "regiao.json"), encoding="utf-8"))
    tr = {"principal": flo_r["trilhas"]["principal"]}
    out["floresta_celular"] = medir(flo_c, tr, True, 230 * K_CEL)
    out["floresta_pc"] = medir(flo_c, tr, False, 230)
    m, f = out["mata_celular"], out["floresta_celular"]
    out["resumo"] = ("celular: %d draw calls em média (máx. %d) + %d de sombra (máx. %d), %d mil tri (máx. %d mil); "
                     "Floresta pelo mesmo método: %d (máx. %d) + %d de sombra. PC: mata %d / Floresta %d (Floresta medida no PC ≈ 160)" % (
                         m["drawMedia"], m["drawMax"], m["sombraMedia"], m["sombraMax"], m["triMedia"] // 1000, m["triMax"] // 1000,
                         f["drawMedia"], f["drawMax"], f["sombraMedia"], out["mata_pc"]["drawMedia"], out["floresta_pc"]["drawMedia"]))
    return out
