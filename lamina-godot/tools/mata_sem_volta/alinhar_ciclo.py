#!/usr/bin/env python3
"""Alinha as áreas de `data/mata_sem_volta/ambiente_ciclo.json` (zonas.lista[*].areas) com o mapa de zonas
que o gerador escreve (`zonas.u8`). Só troca `areas`/`linhas` e acrescenta `mapa` e `idMapa`; tintas, névoa,
paletas e o ciclo ficam como estão (o arquivo é escrito à mão; o gerador NÃO o escreve).

    python3 lamina-godot/tools/mata_sem_volta/alinhar_ciclo.py

As áreas são círculos [x, z, r] gulosos: o ponto mais fundo da zona (transformada de distância), raio =
essa profundidade, apaga, repete. A cena pode ler o mapa exato (`zonas.mapa`) e usar os círculos só como
reserva.
"""
import json
import os
import sys

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import zonas as ZN  # noqa: E402

PASTA = os.path.normpath(os.path.join(AQUI, "..", "..", "data", "mata_sem_volta"))
# id do ambiente_ciclo.json → id do zonas.u8
MAPA_IDS = {"orla_bambu": "orlaBambu", "mata_velha": "mataVelha", "campina": "campina", "rio": "rio",
            "pedreiras": "pedreiras", "penhasco": "penhasco", "campo_batalha": "campoBatalha",
            "bosque_nevoa": "bosqueNevoa"}
MAX_CIRC = {"rio": 14}


def distancia(m):
    """Distância (em células) até fora da máscara, por varreduras de chanfro 3-4."""
    INF = 10 ** 6
    d = np.where(m, INF, 0).astype(np.int64)
    nz, nx = d.shape
    for j in range(nz):
        for i in range(nx):
            if d[j, i]:
                v = d[j, i]
                if j > 0:
                    v = min(v, d[j - 1, i] + 3)
                    if i > 0:
                        v = min(v, d[j - 1, i - 1] + 4)
                    if i < nx - 1:
                        v = min(v, d[j - 1, i + 1] + 4)
                if i > 0:
                    v = min(v, d[j, i - 1] + 3)
                d[j, i] = v
    for j in range(nz - 1, -1, -1):
        for i in range(nx - 1, -1, -1):
            if d[j, i]:
                v = d[j, i]
                if j < nz - 1:
                    v = min(v, d[j + 1, i] + 3)
                    if i > 0:
                        v = min(v, d[j + 1, i - 1] + 4)
                    if i < nx - 1:
                        v = min(v, d[j + 1, i + 1] + 4)
                if i < nx - 1:
                    v = min(v, d[j, i + 1] + 3)
                d[j, i] = v
    return d / 3.0


def circulos(m, n_max, cel):
    m = m.copy()
    out = []
    total = m.sum()
    while len(out) < n_max and m.sum() > total * 0.08:
        d = distancia(m)
        j, i = np.unravel_index(np.argmax(d), d.shape)
        r = float(d[j, i]) * cel
        if r < 4.0:
            break
        x = ZN.ZX0 + (i + 0.5) * cel
        z = ZN.ZZ0 + (j + 0.5) * cel
        out.append([round(x), round(z), round(r)])
        jj, ii = np.mgrid[0:m.shape[0], 0:m.shape[1]]
        m &= np.hypot((ii - i) * cel, (jj - j) * cel) > r * 1.25
    return out


def principal():
    Z = np.fromfile(os.path.join(PASTA, "zonas.u8"), np.uint8).reshape(ZN.ZNZ, ZN.ZNX)
    caminho = os.path.join(PASTA, "ambiente_ciclo.json")
    A = json.load(open(caminho, encoding="utf-8"))
    zs = A["zonas"]
    zs["mapa"] = {"arquivo": "zonas.u8", "x0": ZN.ZX0, "z0": ZN.ZZ0, "celula": ZN.CEL, "nx": ZN.ZNX, "nz": ZN.ZNZ,
                  "ids": ZN.IDS, "busca": "ids[Z[floor((z - z0)/celula)][floor((x - x0)/celula)]]"}
    for L in zs["lista"]:
        idm = MAPA_IDS[L["id"]]
        L["idMapa"] = idm
        m = Z == ZN.IDS.index(idm)
        L["areas"] = circulos(m, MAX_CIRC.get(L["id"], 5), ZN.CEL)
        L.pop("linhas", None)
        L.pop("meia_largura", None)
        print("%-14s %5.0f m²  %s" % (L["id"], m.sum() * ZN.CEL ** 2, L["areas"]))
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(A, f, ensure_ascii=False, indent=1)
        f.write("\n")


if __name__ == "__main__":
    principal()
