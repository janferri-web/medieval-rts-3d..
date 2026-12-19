#!/usr/bin/env python3
# Gera a região «A Mata Sem Volta» (Missão 1 v2, design/missao1/BRIEF.md) em data/mata_sem_volta/,
# a missão data/missoes/m1_prova.json e o mapa design/missao1/mapa-labirinto.png.
#
#   python3 lamina-godot/tools/mata_sem_volta/gerar.py            # tudo (semente fixa: sempre igual)
#   python3 lamina-godot/tools/mata_sem_volta/gerar.py --so-validar
#   python3 lamina-godot/tools/mata_sem_volta/gerar.py --fatia      # a Fatia Jogável do celular, à parte:
#       data/mata_fatia/, data/missoes/m1_fatia.json e design/missao1/mapa-fatia.png (a missão inteira fica)
#
# Entrada: data/floresta/ (relevo, água, bloqueio, cenário, ambiente) e assets/cenario/terreno/t3d_*.
# Planta (nós, trilhas, pontes, ravina, zonas): planta.py. Encontros e corredores: missao.py.
# Sai com código 1 se alguma validação falhar (nada é escrito).
import json
import math
import os
import random
import shutil
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nucleo as N          # noqa: E402
import labirinto as LB      # noqa: E402
import planta as P          # noqa: E402
import cenario as C         # noqa: E402
import zonas as ZN          # noqa: E402

SEMENTE = 1919
SAIDA = os.path.join(N.RAIZ, "data", "mata_sem_volta")
TER = os.path.join(N.RAIZ, "assets", "cenario", "terreno")
REPO = os.path.normpath(os.path.join(N.RAIZ, ".."))


def j(o):
    return json.dumps(o, ensure_ascii=False, separators=(",", ":"))


def controle_t3d(B, Mlab, A):
    """Mapa de controle do Terrain3D (formato de docs/FORMATO-DADOS.md) com as trilhas pintadas:
    trilha batida no meio, chão de floresta nas paredes, rocha na garganta; água e bordas da Floresta
    ficam como estavam."""
    ctl = np.fromfile(os.path.join(TER, "t3d_controle.u32"), "<u4").reshape(512, 512).copy()
    W = B == 0
    # distância (m) até a parede, por célula livre de 0,5 m → grade de 1 m
    K = C.camadas(B, 8)
    K1 = K[0::2, 0::2]
    W1 = W[0::2, 0::2]
    rav1 = Mlab["ravina"][0::2, 0::2]
    seco = ~np.isfinite(A)
    for jj in range(N.NZ - 1):
        z = N.Z0 + jj
        tj = z + 256
        if not (0 <= tj < 512):
            continue
        for ii in range(N.NX - 1):
            x = N.X0 + ii
            ti = x + 256
            if not (0 <= ti < 512) or not seco[jj, ii]:
                continue
            if not (-170 <= x <= 170 and -200 <= z <= 205):
                continue
            k = int(K1[jj, ii])
            if rav1[jj, ii] and not W1[jj, ii]:
                base, over, bl = 3, 1, 60
            elif W1[jj, ii]:
                d = -k * 0.5          # m até a parede
                base, over = 2, 1
                bl = int(np.clip(255 - d * 70, 30, 255)) if d < 3.6 else 30
                if d < 1.0:
                    base, over, bl = 1, 2, 110
            else:
                zn = ZN.em(x + 0.5, z + 0.5)
                if zn in ("pedreiras", "penhasco"):
                    base, over, bl = 3, 1, 90        # rocha nua
                elif zn == "campina":
                    base, over, bl = 0, 1, 60        # capim
                elif zn == "campoBatalha":
                    base, over, bl = 2, 3, 120       # terra batida e cinza
                elif zn == "bosqueNevoa":
                    base, over, bl = 1, 3, 80
                else:
                    base, over, bl = 1, 0, 70
            ctl[tj, ti] = (base << 27) | (over << 22) | (bl << 14)
    return ctl


def ambiente(amb):
    """Ambiente da Floresta um pouco mais escuro e com mais névoa («mata da morte»), mesmas chaves."""
    a = json.loads(json.dumps(amb))
    S = a["sol"]
    S["cor"] = "#e9c49a"
    S["intensidade"] = 1.9
    S["energiaGodot"] = 0.66
    a["hemisferio"].update({"ceu": "#8fa2b1", "chao": "#4d4a38", "intensidade": 1.0, "energiaGodot": 0.33})
    Nb = a["neblina"]
    Nb.update({"cor": "#8e998f", "densidade": 0.014, "densidadeCelular": 0.017, "fundo": "#8c978f"})
    Nb["godot"].update({"fim": 120, "fimCelular": 100, "curva": 0.62})
    a["ceu"].update({"baixo": "#b9c2bc", "meio": "#a4b2ba", "topo": "#7f93a6",
                     "baixo_lin": [0.49, 0.54, 0.51], "meio_lin": [0.37, 0.45, 0.49], "topo_lin": [0.21, 0.29, 0.38],
                     "nuvem_lin": [0.7, 0.72, 0.72]})
    a["raiosDeLuz"].update({"quantidade": 5, "quantidadeCelular": 3, "alpha": 0.06})
    a["render"]["exposicao"] = 0.95
    V = a["vegetacao"]
    for k in ("cedar", "cedarYoung", "pine", "maple", "bamboo"):
        V["longe"][k] = min(V["longe"][k], 150)
    V["construcoesLonge"] = 170
    # celular (lidas por game/cenario_floresta.gd): teto de distância, LOD mais perto, células maiores
    # (menos MultiMesh) e construções que somem antes; a névoa do celular acaba em 100 m
    V["longeCelular"] = 80
    V["lodCelular"] = 30
    V["celulaCelular"] = 64
    V["construcoesLongeCelular"] = 90
    # árvores com LOD (cedros, pinheiros, bambu): célula menor no celular, para a troca de malha valer perto
    # do herói (MAP-06); na fatia, a malha cheia só a < 22 m
    V["celulaLodCelular"] = 40
    if P.FATIA:
        V["lodCelular"] = 14
    a["folhasCaindo"] = []
    for nid, alt, raio, alto, q, qc in (("T", 20, 22, 16, 220, 100), ("TO", 14, 20, 12, 150, 70)):
        if nid in P.NOS:
            v = P.NOS[nid]
            a["folhasCaindo"].append({"centro": [v[0], alt, v[1]], "raio": raio, "altura": alto, "quantidade": q,
                                      "quantidadeCelular": qc, "cor": "red", "tamanho": 0.11})
    G = P.NOS["G"]
    a["folhasCaindo"].append({"centro": [G[0], 55, G[1] - 12], "raio": 26, "altura": 14, "quantidade": 200,
                              "quantidadeCelular": 90, "cor": "red", "tamanho": 0.11})
    a["nota_m1"] = ("Mata Sem Volta (Missão 1 v2): cópia do ambiente da Floresta, sol e céu mais fracos e frios, "
                    "névoa mais densa e mais perto (fim 120 m, 100 m no celular), vegetação cortada a 150 m. "
                    "Gerado por tools/mata_sem_volta/gerar.py.")
    a["fonte"] = "data/floresta/ambiente.json (tools/mata_sem_volta/gerar.py)"
    return a


def regiao_json(R, Mlab, obst_novos, paredes_novas, sups_novas, sants):
    """regiao.json no formato da Floresta (FORMATO-DADOS.md), com o terreno novo."""
    T = dict(R["terreno"])
    caixas = list(P.MANTER.values())

    def na_caixa(x, z, m=0.0):
        return any(xa - m <= x <= xb + m and za - m <= z <= zb + m for xa, za, xb, zb in caixas)

    sup = [s for s in T["superficies"] if na_caixa((s["caixa"][0] + s["caixa"][2]) / 2, (s["caixa"][1] + s["caixa"][3]) / 2)]
    T["superficies"] = sup + sups_novas
    T["obstaculos"] = [o for o in T["obstaculos"] if o.get("kit") and na_caixa(o["x"], o["z"])] + obst_novos
    T["paredes"] = [p for p in T["paredes"] if na_caixa((p["x1"] + p["x2"]) / 2, (p["z1"] + p["z2"]) / 2)] + paredes_novas
    T["bloqueioRecalculado"] = False
    T["gerador"] = "tools/mata_sem_volta/gerar.py"
    nomes = {
        "S": "Portão Sul da Prova", "c1": "Clareira dos Jizō", "c2": "Muro Partido", "w2": "Altar do Musgo",
        "e2": "Lanternas Apagadas", "e4": "Pedra do Espinheiro", "c5": "Clareira das Cinzas", "w6": "Torre Caída",
        "w8": "Lagoa da Cachoeira", "T": "Árvore Morta", "TO": "Torii Torto", "tp": "Templo Abandonado",
        "c7": "Buda de Musgo", "c9": "Toca do Javali", "w10": "Gruta da Garganta", "rN": "Covil do Urso",
        "rC": "Cratera das Aranhas", "pd5": "Pedra da Crista", "c8": "Campo da Batalha Velha", "w7": "Covil da Cachoeira", "rW": "Morro do Anel", "F": "Clareira da Centopeia", "G": "Torre Final",
        "e11": "Pedra do Norte",
    }
    if P.FATIA:
        nomes["F"] = "Portão da Torre"
        nomes["G"] = "Torre (provisória)"
    nomes = {k: v for k, v in nomes.items() if k in P.NOS}
    locais = []
    for n, (k, nome) in enumerate(nomes.items()):
        x, z, r, _ = P.NOS[k]
        locais.append({"id": k, "n": n + 1, "nome": nome, "x": x, "z": z, "r": max(r, 8)})
    ini = P.NOS["S"]
    out = {
        "formato": 1,
        "nome": "A Mata Sem Volta",
        "terreno": T,
        "locais": locais,
        "encontros": [],
        "itens": [],
        # B1: na Mata as Pedras (m1_prova.json) são o único descanso; sem santuário, Mundo.renascer
        # volta ao início da região e a prova leva à última Pedra tocada.
        "santuarios": [],
        "inicio": {"x": ini[0], "z": ini[1] - 4, "yaw": 0, "santuario": None},
        "construcoes": [],
        "rio": R["rio"], "riachoAlto": R["riachoAlto"], "cachoeira": R["cachoeira"], "pedrasRio": R["pedrasRio"],
        "trilhas": trilhas(Mlab),
        "escadaria": [],
        "labirinto": {
            "nos": {k: {"x": v[0], "z": v[1], "r": v[2], "papel": v[3]} for k, v in P.NOS.items()},
            "arestas": [[a, b] for a, b, _, _ in P.ARESTAS],
            "rotas": P.ROTAS,
        },
    }
    return out


def trilhas(Mlab):
    """Linhas centrais das rotas principais (o capim perto do herói some numa faixa em volta)."""
    out = {}
    for nome, rota in P.ROTAS.items():
        pts = []
        for a, b in zip(rota[:-1], rota[1:]):
            linha = Mlab["linhas"].get((a, b)) or list(reversed(Mlab["linhas"][(b, a)]))
            red = linha[::3] + [linha[-1]]
            if pts and red and pts[-1]["x"] == round(red[0][0], 2):
                red = red[1:]
            pts += [{"x": round(x, 2), "z": round(z, 2), "y": 0} for x, z in red]
        out[nome] = pts
    return out


def principal(argv):
    so_validar = "--so-validar" in argv
    global SAIDA
    # `--fatia`: a Fatia Jogável (plano-fatia-jogavel.md) em pasta e missão próprias; sem ela, a Missão 1 inteira
    fatia = "--fatia" in argv
    if fatia:
        P.recortar_fatia()
        SAIDA = os.path.join(N.RAIZ, "data", "mata_fatia")
        print("FATIA JOGÁVEL: orla de bambu + mata velha, largada → Pedra 2 → Torre provisória → data/mata_fatia, m1_fatia.json")
    rng = random.Random(SEMENTE)
    H0, A, Bflo, R = N.ler_floresta()
    H1 = N.alisar_relevo(H0, P.ALISAR)
    H2, _ = N.cavar_ravina(H1, P.RAVINA)
    H, vista = ZN.penhasco(H2)          # paredão e queda ao longo da trilha rN → e11 → e12
    Z = ZN.mapa(A, H)
    ZN.usar(Z)
    ZN.VISTA = vista
    Bn = N.bloqueio_natural(H, A)
    print("labirinto…")
    Mlab = LB.montar(P, H, Bn, Bflo)
    erros, est = LB.validar(P, Mlab)
    if erros:
        for e in erros:
            print("ERRO:", e)
        print("validação falhou: nada foi escrito")
        return 1
    print("validação ok: %d nós, %d trilhas, %d bolsões fechados" % (len(P.NOS), len(P.ARESTAS), Mlab["bolsoes"]))
    for nome, ok in est["rotas"].items():
        print("  rota %-7s liga início → Torre sozinha: %s" % (nome, "sim" if ok else "NÃO"))
    if so_validar:
        return 0
    # relevo e água: H novo, agua.f32 igual (a garganta não toca a água)
    os.makedirs(SAIDA, exist_ok=True)
    H.astype("<f4").tofile(os.path.join(SAIDA, "altura.f32"))
    shutil.copyfile(os.path.join(N.FLORESTA, "agua.f32"), os.path.join(SAIDA, "agua.f32"))
    Mlab["B"].astype("u1").tofile(os.path.join(SAIDA, "bloqueio.u8"))
    print("cenário…")
    cen_flo = json.load(open(os.path.join(N.FLORESTA, "cenario.json"), encoding="utf-8"))
    cen, obst, paredes, sups, sants, est_c = C.montar(P, Mlab, H, H0, cen_flo, rng)
    with open(os.path.join(SAIDA, "cenario.json"), "w", encoding="utf-8") as f:
        f.write(j(cen))
    reg = regiao_json(R, Mlab, obst, paredes, sups, sants)
    reg["zonas"] = ZN.descrever(Z)
    Z.astype("u1").tofile(os.path.join(SAIDA, "zonas.u8"))
    with open(os.path.join(SAIDA, "regiao.json"), "w", encoding="utf-8") as f:
        f.write(j(reg))
    amb = json.load(open(os.path.join(N.FLORESTA, "ambiente.json"), encoding="utf-8"))
    with open(os.path.join(SAIDA, "ambiente.json"), "w", encoding="utf-8") as f:
        json.dump(ambiente(amb), f, ensure_ascii=False, indent=1)
    print("Terrain3D…")
    controle_t3d(Mlab["B"], Mlab, A).astype("<u4").tofile(os.path.join(SAIDA, "t3d_controle.u32"))
    shutil.copyfile(os.path.join(TER, "t3d_cor.png"), os.path.join(SAIDA, "t3d_cor.png"))
    # missão e mapa
    import missao as MI       # noqa: E402
    import mapa as MP         # noqa: E402
    import orcamento as OR    # noqa: E402
    if P.FATIA:
        MI.usar_fatia()
    print("missão…")
    M, est_m = MI.gerar(P, Mlab, sants, H, rng)
    with open(os.path.join(N.RAIZ, "data", "missoes", "m1_fatia.json" if fatia else "m1_prova.json"), "w", encoding="utf-8") as f:
        json.dump(M, f, ensure_ascii=False, indent=1)
    print("mapa…")
    MP.desenhar(P, Mlab, M, cen, os.path.join(REPO, "design", "missao1", "mapa-fatia.png" if fatia else "mapa-labirinto.png"))
    orc = OR.estimar(cen, reg, M)
    # ------------------------------------------------------------ estatísticas
    print("\n== Estatísticas ==")
    for nome, v in est_m["rotas"].items():
        print("tempo até a torre, rota %-7s %2d:%02d (andar %d s, lutas %d s, ramos %d s, repostas %d s, corredores %d s, %d mortes %d s)" % (
            nome, v["tTotal"] // 60, v["tTotal"] % 60, v["tAndar"], v["tLuta"], v["tLaterais"], v["tRepoe"], v["tDuelos"], MI.N_MORTES, v["tMortes"]))
        print("    corredores encontrados: %s" % ", ".join("%s em %s (%d:%02d)" % (c[0], c[1], c[2] // 60, c[2] % 60) for c in v["corredoresVistos"]))
    for nome, v in est_m["rotas"].items():
        print("rota %-7s %5.0f m · %2d encontros · intervalo %3.0f–%3.0f m (média %3.0f m ≈ %2.0f s a %.1f m/s) · sossego %s" % (
            nome, v["comp"], v["n"], v["gapMin"], v["gapMax"], v["gapMedia"], v["gapMedia"] / MI.V_EXPLORAR, MI.V_EXPLORAR,
            ", ".join("%.0f–%.0f m" % s for s in v["sossego"]) or "—"))
    larg = est["larguraMin"]
    print("largura mínima das trilhas (fora das pontes): %.1f m; média das mínimas %.1f m" % (min(larg.values()), sum(larg.values()) / len(larg)))
    becos = [k for k, v in P.NOS.items() if v[3] == "beco"]
    print("becos sem saída: %d (%s); trilhas enfeitiçadas: %d" % (len(becos), ", ".join(becos), len(P.ENFEITICADAS)))
    V = len(P.NOS)
    E = len(P.ARESTAS)
    print("laços independentes no grafo (E − V + 1): %d" % (E - V + 1))
    print("instâncias de vegetação: %d (novas %d, da Floresta mantidas %d, tiradas %d); peças únicas %d; fitas %d" % (
        est_c["instancias"], sum(est_c["novas"].values()), est_c["instancias"] - sum(est_c["novas"].values()),
        est_c["floresta_tiradas"], est_c["unicas"], est_c["fitas"]))
    print("orçamento (estimativa por câmera nas rotas): %s" % orc["resumo"])
    print("chegadas dos corredores sem Haruki (registro; a M1 não tem pressa):")
    print("embates: hora roteirizada × passagem do rival pelo nó (sem Haruki):")
    for eid, lado, tp in est_m.get("embatesPassagem", []):
        print("  %s  %-10s passa em %4d s" % (eid, lado, tp))
    for c in est_m["chegadas"]:
        print("  %-11s %s  (%s)" % (c[0], "%d:%02d" % divmod(int(c[1]), 60), c[2]))
    with open(os.path.join(SAIDA, "estatisticas.json"), "w", encoding="utf-8") as f:
        json.dump({"rotas": est_m["rotas"], "larguraMin": {"%s-%s" % k: round(v, 2) for k, v in larg.items()},
                   "becos": becos, "enfeiticadas": len(P.ENFEITICADAS), "lacos": E - V + 1,
                   "vegetacao": est_c, "orcamento": orc, "chegadas": est_m["chegadas"],
                   "densidade": est_m.get("densidade"), "embatesPassagem": est_m.get("embatesPassagem")}, f, ensure_ascii=False, indent=1, default=str)
    return 0


if __name__ == "__main__":
    sys.exit(principal(sys.argv[1:]))
