# Monta o labirinto (bloqueio.u8) a partir da planta e valida a topologia.
import math

import numpy as np

import nucleo as N


def raio_disco(no):
    return no[2] * 1.18 + 1.5


def montar(planta, H, Bn, Bflo):
    """Devolve dict com B (final), linhas {aresta: [(x, z), ...]}, cavado (máscara), deck (máscara)."""
    NOS = planta.NOS
    cav = np.zeros((N.BZ, N.BX), bool)          # células cavadas (trilha/clareira)
    deck = np.zeros((N.BZ, N.BX), bool)         # tabuleiros das pontes (sempre livres)
    linhas = {}
    larguras = {}
    sem = 7
    # ravina: só passa pelo tronco
    rav = np.zeros((N.BZ, N.BX), bool)
    xs = N.X0 + (np.arange(N.BX) + 0.5) * N.BC
    zs = N.Z0 + (np.arange(N.BZ) + 0.5) * N.BC
    PX, PZ = np.meshgrid(xs, zs)
    rav = N.dist_polilinha(PX, PZ, planta.RAVINA["pontos"]) < planta.RAVINA["meia"] + 0.5

    principais = set()
    for rota in planta.ROTAS.values():
        principais |= set(zip(rota[:-1], rota[1:])) | set(zip(rota[1:], rota[:-1]))
    for k, (a, b, w, op) in enumerate(planta.ARESTAS):
        sem += 1
        pa = (NOS[a][0], NOS[a][1])
        pb = (NOS[b][0], NOS[b][1])
        # o que já foi cavado, longe das pontas desta aresta, é evitado (paredes entre trilhas)
        ev = N.dilatar(cav, 10)
        for p, no in ((pa, NOS[a]), (pb, NOS[b])):
            livre = np.zeros_like(ev)
            N.carimbar_disco(livre, p[0], p[1], raio_disco(no) + 9)
            ev &= ~livre
        ev1 = ev[0::2, 0::2]
        pon = op.get("ponte")
        via = op.get("via", [])
        if op.get("reto"):
            pts = [pa] + list(via) + [pb]
            partes = [(pts, False)]
        elif pon:
            p0, p1 = via[0], via[1]
            partes = [(N.rotear(Bn, pa, p0, evitar=ev1), False), ([p0, p1], True), (N.rotear(Bn, p1, pb, evitar=ev1), False)]
        else:
            cadeia = [pa] + list(via) + [pb]
            amp = op.get("serpente", planta.SERPENTE.get("padrao", 0) if (a, b) in principais else 0)
            if amp and not via:
                cadeia = serpente(pa, pb, amp, planta.SERPENTE.get("passo", 22.0), sem, NOS[a][2], NOS[b][2])
            partes = []
            for p, q in zip(cadeia[:-1], cadeia[1:]):
                partes.append((N.rotear(Bn, p, q, evitar=ev1), False))
        linha = []
        for pts, eh_deck in partes:
            if linha and pts[0] == linha[-1]:
                pts = pts[1:]
            linha += list(pts)
        linhas[(a, b)] = linha
        larguras[(a, b)] = w
        # cava
        for pts, eh_deck in partes:
            if eh_deck or (pon and op.get("reto")):
                continue
            am, _ = N.amostrar(pts, 0.5)
            for x, z, s in am:
                ww = max(4.6, w * (0.88 + 0.24 * N.ruido1(s / 9.0, sem))) if w >= 4 else w
                N.carimbar_disco(cav, x, z, ww / 2)
        if op.get("reto") and pon:
            # aproximações das cabeceiras (largura normal) e o vão só pelo tabuleiro
            N.retangulo(cav, pa, via[0], 5.0)
            N.retangulo(cav, via[-1], pb, 5.0)
            N.carimbar_disco(cav, via[0][0], via[0][1], 2.5)
            N.carimbar_disco(cav, via[-1][0], via[-1][1], 2.5)
        if pon:
            P = planta.PONTES[pon]
            N.retangulo(deck, via[0], via[-1], P.get("largura", 3.0))
            N.carimbar_disco(cav, via[0][0], via[0][1], 2.5)
            N.carimbar_disco(cav, via[-1][0], via[-1][1], 2.5)
    for nid, no in NOS.items():
        sem += 1
        N.carimbar_clareira(cav, no[0], no[1], no[2], sem)

    B = np.ones((N.BZ, N.BX), np.uint8)
    B[cav & (Bn == 0)] = 0
    B[cav & (Bn == 2)] = 2
    B[cav & rav & ~deck] = 1          # nunca descer na garganta
    B[deck] = 0
    # construções mantidas: o bloqueio da Floresta (com os colisores do kit) dentro da caixa cavada
    for nome, (xa, za, xb, zb) in planta.MANTER.items():
        i0, j0 = N.ij(xa, za)
        i1, j1 = N.ij(xb, zb)
        sub = (slice(j0, j1 + 1), slice(i0, i1 + 1))
        c = cav[sub] | deck[sub]
        B[sub] = np.where(c, Bflo[sub], 1)
    # bolsões que não se alcançam do início viram parede
    L, n = N.rotular(B == 0)
    i, j = N.ij(NOS["S"][0], NOS["S"][1])
    princ = L[j, i]
    bols = (L != princ) & (L > 0)
    nb = int(bols.sum())
    B[bols] = 1
    return {"B": B, "linhas": linhas, "larguras": larguras, "cavado": cav, "deck": deck, "ravina": rav,
            "bolsoes": nb}


def serpente(pa, pb, amp, passo, sem, ra, rb):
    """Pontos de passagem em zigue-zague entre pa e pb (a trilha serpenteia, não vai reta)."""
    L = math.hypot(pb[0] - pa[0], pb[1] - pa[1])
    util = L - ra - rb - 6
    n = int(util // passo)
    if n < 1:
        return [pa, pb]
    ux, uz = (pb[0] - pa[0]) / L, (pb[1] - pa[1]) / L
    nx, nz = -uz, ux
    out = [pa]
    lado = 1 if N.ruido1(sem * 0.37, sem) > 0.5 else -1
    for k in range(n):
        t = (ra + 3 + passo * (k + 0.5) + (util - n * passo) / 2) / L
        a = amp * (0.75 + 0.5 * N.ruido1(k * 1.3, sem)) * lado
        out.append((pa[0] + (pb[0] - pa[0]) * t + nx * a, pa[1] + (pb[1] - pa[1]) * t + nz * a))
        lado = -lado
    out.append(pb)
    return out


# ------------------------------------------------------------------------- validações
def validar(planta, M, verbose=True):
    """Topologia, rotas, becos e larguras. Devolve (erros, estatísticas)."""
    NOS = planta.NOS
    B = M["B"]
    W = B == 0
    erros = []
    est = {}
    discos = {}
    todos = np.zeros_like(W)
    for nid, no in NOS.items():
        d = np.zeros_like(W)
        N.carimbar_disco(d, no[0], no[1], raio_disco(no))
        discos[nid] = d
        todos |= d
    resto = W & ~todos
    L, n = N.rotular(resto)
    # que nós cada componente toca
    tocam = {}
    for nid, d in discos.items():
        viz = N.dilatar(d, 2) & resto
        for lab in np.unique(L[viz]):
            if lab:
                tocam.setdefault(int(lab), set()).add(nid)
    tamanho = np.bincount(L.ravel())
    arestas_vistas = {}
    for lab in range(1, n + 1):
        t = tocam.get(lab, set())
        if len(t) >= 3:
            erros.append("trilhas fundidas: componente %d toca %s" % (lab, sorted(t)))
        elif len(t) == 2:
            par = tuple(sorted(t))
            arestas_vistas.setdefault(par, []).append(lab)
        elif len(t) == 0 and tamanho[lab] > 40:
            erros.append("bolsão solto de %d células" % tamanho[lab])
    esperadas = {tuple(sorted((a, b))) for a, b, _, _ in planta.ARESTAS}
    # nós que se tocam direto (discos sobrepostos) também contam como ligação
    for a, b, _, _ in planta.ARESTAS:
        if (discos[a] & N.dilatar(discos[b], 1)).any():
            arestas_vistas.setdefault(tuple(sorted((a, b))), []).append(0)
    for par in esperadas - set(arestas_vistas):
        erros.append("trilha não aberta: %s–%s" % par)
    for par in set(arestas_vistas) - esperadas:
        erros.append("ligação a mais (parede vazou): %s–%s" % par)
    for par, labs in arestas_vistas.items():
        if len([l for l in labs if l]) > 1:
            erros.append("ligação dupla: %s–%s (%d trilhas)" % (par[0], par[1], len(labs)))
    # grafo real
    viz = {k: set() for k in NOS}
    for a, b in arestas_vistas:
        viz[a].add(b)
        viz[b].add(a)
    est["grafo"] = viz
    # flood-fill do início ao Portão, no todo e por rota
    def alcanca(mask, a, b):
        Lm, _ = N.rotular(mask)
        ia, ja = N.ij(NOS[a][0], NOS[a][1])
        ib, jb = N.ij(NOS[b][0], NOS[b][1])
        return Lm[ja, ia] != 0 and Lm[ja, ia] == Lm[jb, ib]
    if not alcanca(W, "S", "G"):
        erros.append("a Torre Final não se alcança do início")
    est["rotas"] = {}
    for nome, rota in planta.ROTAS.items():
        m = np.zeros_like(W)
        for nid in rota:
            m |= discos[nid]
        for a, b in zip(rota[:-1], rota[1:]):
            par = tuple(sorted((a, b)))
            for lab in arestas_vistas.get(par, []):
                if lab:
                    m |= L == lab
        m = N.dilatar(m, 1) & W
        ok = alcanca(m, "S", "G")
        if not ok:
            erros.append("rota %s não liga o início à Torre sozinha" % nome)
        est["rotas"][nome] = ok
    # becos: grau 1 e o flood-fill a partir da ponta, sem o nó-pai, não chega a outro nó
    becos = [k for k, v in NOS.items() if v[3] in ("beco", "nevoa")]
    est["becos"] = {}
    for bnid in becos:
        if len(viz[bnid]) != 1:
            erros.append("beco %s tem %d saídas" % (bnid, len(viz[bnid])))
            continue
        pai = next(iter(viz[bnid]))
        m = W & ~discos[pai]
        Lm, _ = N.rotular(m)
        i, j = N.ij(NOS[bnid][0], NOS[bnid][1])
        lab = Lm[j, i]
        outros = [k for k in NOS if k not in (bnid, pai) and (Lm[discos[k]] == lab).any()]
        if lab == 0 or outros:
            erros.append("beco %s vaza para %s" % (bnid, outros))
        est["becos"][bnid] = pai
    # larguras: um disco de 2 m de raio cabe em todo ponto da linha central (fora das pontes)
    pior = {}
    for (a, b), linha in M["linhas"].items():
        op = next(o for x, y, _, o in planta.ARESTAS if (x, y) == (a, b))
        if op.get("ponte") or (a, b) == ("tp0", "tp"):
            continue
        am, comp = N.amostrar(linha, 1.0)
        mn = 99.0
        for x, z, s in am:
            if any(math.hypot(x - NOS[k][0], z - NOS[k][1]) < raio_disco(NOS[k]) for k in (a, b)):
                continue
            r = raio_livre(W, x, z)
            mn = min(mn, r)
        pior[(a, b)] = 2 * mn
        if mn < 2.0:
            erros.append("trilha %s–%s estreita: %.1f m" % (a, b, 2 * mn))
    est["larguraMin"] = pior
    # paredes: trilhas diferentes a ≥ 3 m uma da outra (fora dos nós)
    finas = []
    labs_aresta = {lab: par for par, ls in arestas_vistas.items() for lab in ls if lab}
    for lab, par in labs_aresta.items():
        ys, xs = np.nonzero(L == lab)
        y0, y1 = max(ys.min() - 8, 0), min(ys.max() + 8, N.BZ - 1)
        x0, x1 = max(xs.min() - 8, 0), min(xs.max() + 8, N.BX - 1)
        sub = L[y0:y1 + 1, x0:x1 + 1]
        dil = N.dilatar(sub == lab, 6)
        outros = set(np.unique(sub[dil])) - {0, lab}
        for o in outros:
            if o in labs_aresta and labs_aresta[o] != par and not (set(labs_aresta[o]) & set(par)):
                finas.append((par, labs_aresta[o]))
    est["paredesFinas"] = finas
    for f in finas:
        erros.append("parede com menos de 3 m entre %s e %s" % f)
    return erros, est


def raio_livre(W, x, z, rmax=4.0):
    """Maior raio (passo 0,25 m) de um disco livre centrado em (x, z)."""
    i, j = N.ij(x, z)
    R = int(rmax / N.BC) + 1
    j0, j1 = max(j - R, 0), min(j + R, N.BZ - 1)
    i0, i1 = max(i - R, 0), min(i + R, N.BX - 1)
    sub = W[j0:j1 + 1, i0:i1 + 1]
    ys, xs = np.nonzero(~sub)
    if len(ys) == 0:
        return rmax
    cx = N.X0 + (xs + i0 + 0.5) * N.BC
    cz = N.Z0 + (ys + j0 + 0.5) * N.BC
    d = np.hypot(cx - x, cz - z).min() - N.BC * 0.5
    return max(0.0, min(rmax, d))
