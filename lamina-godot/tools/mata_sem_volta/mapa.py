# Desenha design/missao1/mapa-labirinto.png: paredes, trilhas, água, garganta, rotas principais em cor,
# becos, laços, trilhas enfeitiçadas (seta da entrada à saída), Pedras, encontros, marcos e a Torre Final.
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import nucleo as N
import zonas as ZN

X0, X1, Z0, Z1 = -168, 168, -200, 192
ESC = 3                    # px por metro
LEG = 420                  # largura da legenda

COR_ROTA = {"oeste": (40, 110, 230), "centro": (220, 40, 40), "leste": (240, 150, 0)}


def fonte(t, negrito=False):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if negrito else ""), t)
    except OSError:
        return ImageFont.load_default()


def px(x, z):
    return (x - X0) * ESC, (Z1 - z) * ESC


def desenhar(P, Mlab, M, cen, saida):
    global X0, X1, Z0, Z1
    if P.FATIA:
        X0, X1, Z0, Z1 = -130, 110, -200, 64      # só o trecho da fatia
    B = Mlab["B"]
    W = int((X1 - X0) * ESC)
    Hh = int((Z1 - Z0) * ESC)
    # fundo: recorte da grade de 0,5 m
    i0, j0 = N.ij(X0, Z0)
    i1, j1 = N.ij(X1, Z1)
    sub = B[j0:j1, i0:i1]
    rav = Mlab["ravina"][j0:j1, i0:i1]
    img = np.zeros(sub.shape + (3,), np.uint8)
    img[:] = (34, 58, 38)                      # mata (parede)
    # zonas (BRIEF §3b): a parede de cada zona puxa para a cor dela (zonas.u8, células de 2 m)
    if ZN._Z is not None:
        jj, ii = np.mgrid[j0:j1, i0:i1]
        zx = ((N.X0 + (ii + 0.5) * 0.5 - ZN.ZX0) // ZN.CEL).astype(int).clip(0, ZN.ZNX - 1)
        zz = ((N.Z0 + (jj + 0.5) * 0.5 - ZN.ZZ0) // ZN.CEL).astype(int).clip(0, ZN.ZNZ - 1)
        zi = ZN._Z[zz, zx]
        for k, nome in enumerate(ZN.IDS):
            if nome in ZN.CORES:
                m = zi == k
                img[m] = (np.array((34, 58, 38)) * 0.45 + np.array(ZN.CORES[nome]) * 0.55).astype(np.uint8)
        if ZN.VISTA is not None:
            vv = ZN.VISTA[(jj // 2).clip(0, N.NZ - 1), (ii // 2).clip(0, N.NX - 1)]
            img[vv & (sub != 0)] = (70, 50, 45)    # queda do penhasco
    img[sub == 0] = (226, 214, 178)            # trilha
    img[sub == 2] = (60, 110, 200)             # água funda
    img[rav & (sub != 0)] = (110, 84, 60)      # garganta
    img[Mlab["deck"][j0:j1, i0:i1]] = (150, 95, 40)
    base = Image.fromarray(img[::-1]).resize((W, Hh), Image.NEAREST)
    im = Image.new("RGB", (W + LEG, Hh), (245, 242, 232))
    im.paste(base, (0, 0))
    d = ImageDraw.Draw(im)
    f9, f11, f13, f16 = fonte(11), fonte(13), fonte(15, True), fonte(20, True)
    NOS = P.NOS
    # grade de 50 m
    for x in range(-150, 151, 50):
        a = px(x, Z0)
        b = px(x, Z1)
        d.line([a, b], fill=(70, 90, 70), width=1)
        d.text((a[0] + 2, Hh - 14), "x %d" % x, fill=(200, 200, 190), font=f9)
    for z in range(-200, 191, 50):
        a = px(X0, z)
        b = px(X1, z)
        d.line([a, b], fill=(70, 90, 70), width=1)
        d.text((2, a[1] + 2), "z %d" % z, fill=(200, 200, 190), font=f9)
    # rotas principais (linhas centrais, deslocadas um pouco onde se sobrepõem)
    for k, (nome, rota) in enumerate(P.ROTAS.items()):
        off = (k - 1) * 1.2
        for a, b in zip(rota[:-1], rota[1:]):
            linha = Mlab["linhas"].get((a, b)) or list(reversed(Mlab["linhas"][(b, a)]))
            pts = [px(x + off, z + off) for x, z in linha]
            d.line(pts, fill=COR_ROTA[nome], width=4)
    # laços: rótulo no meio de cada ciclo marcado
    lacos = [("laço SO", ("w2", "wl1", "wl2", "w3")), ("laço do meio", ("c5", "w6", "w7", "w8", "T")),
             ("laço leste", ("e8", "rSE", "e9", "TO")), ("laço T–c7", ("T", "c5", "c6", "c7", "w9", "w8"))]
    lacos = [L for L in lacos if all(n in NOS for n in L[1])]
    if P.FATIA:
        lacos = [("laço da largada", ("S", "a1", "c1", "x1", "w2", "w1"))]
    for rot, ns in lacos:
        cx = sum(NOS[n][0] for n in ns) / len(ns)
        cz = sum(NOS[n][1] for n in ns) / len(ns)
        p = px(cx, cz)
        d.ellipse([p[0] - 16, p[1] - 16, p[0] + 16, p[1] + 16], outline=(150, 230, 150), width=2)
        d.text((p[0] - 30, p[1] + 18), rot, fill=(170, 240, 170), font=f9)
        d.text((p[0] - 6, p[1] - 9), "↻", fill=(170, 240, 170), font=f13)
    # trilhas enfeitiçadas: seta da entrada (névoa) à saída
    for E in M["enfeiticadas"]:
        a = px(E["entrada"]["x"], E["entrada"]["z"])
        b = px(E["saida"]["x"], E["saida"]["z"])
        d.ellipse([a[0] - 14, a[1] - 14, a[0] + 14, a[1] + 14], fill=(235, 235, 245), outline=(150, 80, 200), width=3)
        seta(d, a, b, (170, 60, 220))
        d.text((a[0] + 14, a[1] - 18), E["id"], fill=(220, 180, 255), font=f11)
    # becos
    for k, v in NOS.items():
        if v[3] == "beco":
            p = px(v[0], v[1])
            d.line([p[0] - 8, p[1] - 8, p[0] + 8, p[1] + 8], fill=(20, 20, 20), width=4)
            d.line([p[0] - 8, p[1] + 8, p[0] + 8, p[1] - 8], fill=(20, 20, 20), width=4)
            d.text((p[0] + 9, p[1] + 2), k, fill=(255, 255, 255), font=f9)
    # recompensas
    for r in M["recompensas"]:
        p = px(r["x"], r["z"])
        d.ellipse([p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4], fill=(250, 210, 40), outline=(90, 60, 0))
    # encontros
    for c in M["criaturas"]:
        if c.get("patrulha"):
            nos_p = c.get("patrulhaNos", [])
            pts = []
            for a, b in zip(nos_p[:-1], nos_p[1:]):
                lin = Mlab["linhas"].get((a, b)) or list(reversed(Mlab["linhas"].get((b, a), [])))
                pts += [px(q[0], q[1]) for q in lin]
            if not pts:
                pts = [px(q[0], q[1]) for q in c["patrulha"]]
            for a, b in zip(pts[:-1], pts[1:]):
                n = max(2, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 10))
                for k in range(0, n, 2):
                    t0, t1 = k / n, min(1.0, (k + 1) / n)
                    d.line([(a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0), (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1)],
                           fill=(230, 70, 70), width=3)
    for c in M["criaturas"]:
        p = px(c["x"], c["z"])
        if c.get("chefe"):
            estrela(d, p, 15, (180, 0, 0))
            d.text((p[0] + 14, p[1] - 8), c.get("nome") or {"javali": "Javali", "urso": "Urso", "centopeia": "Centopeia"}[c["tipo"]],
                   fill=(255, 230, 230), font=f13)
        else:
            cor = {"lobo": (200, 40, 40), "cobra": (120, 170, 40), "aranha": (130, 40, 160), "javali": (150, 95, 40), "morto": (205, 205, 190)}[c["tipo"]]
            d.ellipse([p[0] - 8, p[1] - 8, p[0] + 8, p[1] + 8], fill=cor, outline=(0, 0, 0), width=2)
            d.text((p[0] - 4, p[1] - 7), str(c["n"]), fill=(20, 20, 20) if c["tipo"] == "morto" else (255, 255, 255), font=f11)
    for g in M["grupos"]:
        if g["papel"] == "corredor":
            continue
        p = px(g["x"], g["z"])
        tri = [(p[0], p[1] - 10), (p[0] - 9, p[1] + 7), (p[0] + 9, p[1] + 7)]
        d.polygon(tri, fill=(90, 60, 170), outline=(0, 0, 0))
        d.text((p[0] - 3, p[1] - 6), str(len(g["membros"])), fill=(255, 255, 255), font=f9)
    for h in M["perigos"]:
        p = px(h["x"], h["z"])
        d.rectangle([p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6], fill=(250, 220, 40), outline=(0, 0, 0), width=2)
        d.text((p[0] + 7, p[1] - 6), ABREV.get(h["tipo"], h["tipo"]), fill=(255, 250, 200), font=f9)
    for r in M["rivais"]:
        for po in r.get("postos", []):
            p = px(po["x"] + 4, po["z"] - 4)
            d.polygon([(p[0], p[1] - 9), (p[0] + 9, p[1]), (p[0], p[1] + 9), (p[0] - 9, p[1])], fill=r["cor"], outline=(0, 0, 0))
            d.text((p[0] + 10, p[1] - 6), r["id"][3:], fill=(255, 255, 255), font=f9)
    for e in M["embates"]:
        x, z = NOS[e["no"]][0], NOS[e["no"]][1]
        p = px(x - 5, z + 5)
        d.text((p[0] - 8, p[1] - 8), "⚔", fill=(255, 120, 120), font=f13)
        d.text((p[0] + 6, p[1] - 6), e["id"], fill=(255, 190, 190), font=f9)
    # Pedras de Descanso
    for s in M["pedras"]:
        p = px(s["x"], s["z"])
        d.polygon([(p[0], p[1] - 11), (p[0] + 9, p[1]), (p[0], p[1] + 11), (p[0] - 9, p[1])], fill=(40, 200, 120), outline=(0, 60, 20), width=2)
        d.text((p[0] - 9, p[1] + 11), s["id"], fill=(190, 255, 220), font=f9)
    # marcos altos e Torre
    for mk in M["marcosAltos"]:
        p = px(mk["x"], mk["z"])
        rot = {"arvoreMorta": "Árvore Morta", "toriiTorto": "Torii Torto", "cachoeira": "Cachoeira", "torreFinal": "TORRE FINAL"}[mk["tipo"]]
        if mk["tipo"] == "torreFinal":
            estrela(d, p, 20, (255, 215, 0))
            d.text((p[0] + 20, p[1] - 12), rot, fill=(255, 235, 120), font=f16)
        else:
            d.ellipse([p[0] - 10, p[1] - 10, p[0] + 10, p[1] + 10], outline=(255, 255, 255), width=3)
            d.text((p[0] + 12, p[1] - 8), rot, fill=(255, 255, 255), font=f13)
    # início
    S = M["inicio"]
    p = px(S["x"], S["z"])
    d.polygon([(p[0], p[1] - 14), (p[0] + 12, p[1] + 10), (p[0] - 12, p[1] + 10)], fill=(255, 255, 255), outline=(0, 0, 0), width=2)
    d.text((p[0] + 14, p[1] - 4), "LARGADA", fill=(255, 255, 255), font=f13)
    # pontes
    for pid, PP in P.PONTES.items():
        a, b = PP["a"], PP["b"]
        m = px((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        d.text((m[0] + 8, m[1] - 6), "ponte de pedra" if PP["tipo"] == "pedra" else "tronco caído", fill=(255, 220, 160), font=f9)
    # legenda
    lx = W + 16
    y = 14
    d.text((lx, y), "A Mata Sem Volta — " + ("Fatia Jogável" if P.FATIA else "Missão 1 v2"), fill=(20, 20, 20), font=f16)
    y += 28
    d.text((lx, y), "labirinto gerado por tools/mata_sem_volta/gerar.py", fill=(80, 80, 80), font=f9)
    y += 22
    for nome, cor in COR_ROTA.items():
        if nome not in M["ritmoMissao"]["rotas"]:
            continue
        v = M["ritmoMissao"]["rotas"][nome]
        d.line([lx, y + 8, lx + 30, y + 8], fill=cor, width=5)
        d.text((lx + 38, y), "rota %s · %d m · %d encontros · ~%d min" % (nome, v["comp"], v["n"], round(v["tTotal"] / 60)),
               fill=(20, 20, 20), font=f11)
        y += 22
    itens = [
        ("trilha (anda)", lambda p: d.rectangle([p[0], p[1], p[0] + 24, p[1] + 14], fill=(226, 214, 178))),
        ("mata densa (parede)", lambda p: d.rectangle([p[0], p[1], p[0] + 24, p[1] + 14], fill=(34, 58, 38))),
        ("água funda", lambda p: d.rectangle([p[0], p[1], p[0] + 24, p[1] + 14], fill=(60, 110, 200))),
        ("garganta (ravina)", lambda p: d.rectangle([p[0], p[1], p[0] + 24, p[1] + 14], fill=(110, 84, 60))),
        ("ponte / tronco caído", lambda p: d.rectangle([p[0], p[1], p[0] + 24, p[1] + 14], fill=(150, 95, 40))),
        ("beco sem saída", lambda p: (d.line([p[0] + 4, p[1], p[0] + 20, p[1] + 14], fill=(20, 20, 20), width=4),
                                      d.line([p[0] + 4, p[1] + 14, p[0] + 20, p[1]], fill=(20, 20, 20), width=4))),
        ("trilha enfeitiçada (névoa → saída)", lambda p: (d.ellipse([p[0], p[1], p[0] + 14, p[1] + 14], fill=(235, 235, 245), outline=(150, 80, 200), width=2),
                                                          d.line([p[0] + 14, p[1] + 7, p[0] + 30, p[1] + 7], fill=(170, 60, 220), width=3))),
        ("laço (volta ao cruzamento)", lambda p: d.ellipse([p[0] + 2, p[1], p[0] + 16, p[1] + 14], outline=(90, 160, 90), width=2)),
        ("Pedra de Descanso", lambda p: d.polygon([(p[0] + 10, p[1]), (p[0] + 18, p[1] + 7), (p[0] + 10, p[1] + 14), (p[0] + 2, p[1] + 7)], fill=(40, 200, 120))),
        ("criaturas (nº): lobos", lambda p: d.ellipse([p[0] + 4, p[1], p[0] + 18, p[1] + 14], fill=(200, 40, 40))),
        ("víboras", lambda p: d.ellipse([p[0] + 4, p[1], p[0] + 18, p[1] + 14], fill=(120, 170, 40))),
        ("aranhas da névoa", lambda p: d.ellipse([p[0] + 4, p[1], p[0] + 18, p[1] + 14], fill=(130, 40, 160))),
        ("Mortos da Mata (samurais mortos-vivos)", lambda p: d.ellipse([p[0] + 4, p[1], p[0] + 18, p[1] + 14], fill=(205, 205, 190))),
        ("javali (baixada de lama)", lambda p: d.ellipse([p[0] + 4, p[1], p[0] + 18, p[1] + 14], fill=(150, 95, 40))),
        ("matilha que ronda (percurso)", lambda p: d.line([(p[0] + 2, p[1] + 7), (p[0] + 10, p[1] + 7)], fill=(230, 70, 70), width=3) or d.line([(p[0] + 16, p[1] + 7), (p[0] + 24, p[1] + 7)], fill=(230, 70, 70), width=3)),
        ("mini-chefe / chefe", lambda p: estrela(d, (p[0] + 11, p[1] + 7), 9, (180, 0, 0))),
        ("candidatos de outros clãs (nº)", lambda p: d.polygon([(p[0] + 11, p[1]), (p[0] + 3, p[1] + 14), (p[0] + 19, p[1] + 14)], fill=(90, 60, 170))),
        ("rival esperando (posto)", lambda p: d.polygon([(p[0] + 10, p[1]), (p[0] + 18, p[1] + 7), (p[0] + 10, p[1] + 14), (p[0] + 2, p[1] + 7)], fill=(160, 160, 160))),
        ("embate roteirizado", lambda p: d.text((p[0] + 4, p[1] - 2), "⚔", fill=(200, 40, 40), font=f13)),
        ("perigo", lambda p: d.rectangle([p[0] + 4, p[1], p[0] + 18, p[1] + 14], fill=(250, 220, 40), outline=(0, 0, 0))),
        ("recompensa (erva, antídoto, moedas)", lambda p: d.ellipse([p[0] + 6, p[1] + 3, p[0] + 15, p[1] + 12], fill=(250, 210, 40))),
    ]
    y += 8
    for rot, f in itens:
        f((lx, y))
        d.text((lx + 38, y), rot, fill=(20, 20, 20), font=f11)
        y += 21
    y += 4
    zx = lx
    for nome in ZN.IDS:
        if nome not in ZN.CORES:
            continue
        cor = tuple(int(c * 0.55 + b * 0.45) for c, b in zip(ZN.CORES[nome], (34, 58, 38)))
        d.rectangle([zx, y, zx + 14, y + 12], fill=cor, outline=(40, 40, 40))
        d.text((zx + 18, y - 1), ZN.NOMES[nome], fill=(20, 20, 20), font=f9)
        zx += 190
        if zx > lx + 300:
            zx = lx
            y += 16
    d.rectangle([lx, y + 2, lx + 14, y + 14], fill=(70, 50, 45))
    d.text((lx + 18, y + 1), "queda do penhasco (mata)", fill=(20, 20, 20), font=f9)
    y += 22
    for linha in quebrar("Perigos: " + " · ".join("%s = %s" % (v, k) for k, v in ABREV_NOME.items()), 62):
        d.text((lx, y), linha, fill=(60, 60, 60), font=f9)
        y += 13
    y += 4
    sossego = ("Fatia: orla de bambu e mata velha, da largada à Pedra 2 (c5) e à Torre provisória. Sossego: "
               "a orla da largada (Haruki sozinho nos primeiros ~45 s)." if P.FATIA else None)
    for linha in quebrar(sossego or "Sossego (Haruki sozinho): leste, do Torii Torto ao Morro do Anel (e9–rW, ~35 s); oeste, só um "
                         "respiro na Lagoa da Cachoeira (w8→w9, depois do Urso). Centro: sem trégua.", 58):
        d.text((lx, y), linha, fill=(30, 90, 50), font=f11)
        y += 16
    y += 8
    d.text((lx, y), "Chegada dos corredores sem Haruki (registro):", fill=(20, 20, 20), font=f11)
    y += 18
    for c in M["ritmoMissao"]["chegadas"][:12]:
        d.text((lx + 8, y), "%-11s %2d:%02d" % (c["id"], c["t"] // 60, c["t"] % 60), fill=(50, 50, 50), font=fonte(11))
        y += 15
    # rosa dos ventos
    d.text((W - 30, 10), "N ↑", fill=(255, 255, 255), font=f13)
    im.save(saida, optimize=True)


ABREV = {"fosso": "fo", "rede": "re", "tora": "to", "pedras": "pe", "lamacal": "la", "vespeiro": "ve",
         "nevoaVenenosa": "nv", "capimSeco": "ca", "aguaTroncos": "ag", "fioSino": "fi"}
ABREV_NOME = {"fosso de estacas": "fo", "rede": "re", "tora": "to", "pedras rolando": "pe", "lamaçal": "la",
              "vespeiro": "ve", "névoa venenosa": "nv", "capim em chamas": "ca", "água com troncos": "ag", "fio com sininhos": "fi"}


def quebrar(t, n):
    out, cur = [], ""
    for w in t.split():
        if len(cur) + len(w) + 1 > n:
            out.append(cur)
            cur = w
        else:
            cur = (cur + " " + w).strip()
    out.append(cur)
    return out


def seta(d, a, b, cor):
    d.line([a, b], fill=cor, width=3)
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    for s in (2.6, -2.6):
        d.line([b, (b[0] + 16 * math.cos(ang + s), b[1] + 16 * math.sin(ang + s))], fill=cor, width=3)


def estrela(d, p, r, cor):
    pts = []
    for k in range(10):
        rr = r if k % 2 == 0 else r * 0.45
        a = -math.pi / 2 + k * math.pi / 5
        pts.append((p[0] + rr * math.cos(a), p[1] + rr * math.sin(a)))
    d.polygon(pts, fill=cor, outline=(0, 0, 0))
