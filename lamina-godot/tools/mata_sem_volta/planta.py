# Planta da Mata Sem Volta (Missão 1 v2): nós, trilhas, pontes, ravina e zonas do cenário.
# Coordenadas no espaço do terreno da Floresta (x leste, z norte), em metros.
# Lido por gerar.py. Mudou um nó? Rode `python3 tools/mata_sem_volta/gerar.py` e veja as validações.

# ---------------------------------------------------------------- nós
# id: (x, z, raio da clareira, papel)
#   papel: inicio · fim · arena (luta, 15–30 m) · pedra (Pedra de Descanso) · cruz (cruzamento)
#          · beco (ponta de beco sem saída) · nevoa (ponta de trilha enfeitiçada) · marco · passo (curva)
NOS = {
    # ---------- sul (largada até o rio)
    "S":   (0, -184, 11, "inicio"),
    "a1":  (2, -160, 5, "cruz"),
    "c1":  (-8, -133, 10, "arena"),
    "c2":  (8, -106, 11, "arena"),
    "c3":  (0, -84, 7, "cruz"),        # cabeceira sul da ponte de pedra
    "w1":  (-38, -170, 5, "cruz"),
    "w2":  (-72, -150, 10, "arena"),
    "w3":  (-104, -118, 6, "cruz"),
    "w4":  (-84, -92, 9, "arena"),
    "wl1": (-126, -166, 6, "cruz"),    # laço sudoeste
    "wl2": (-134, -132, 5, "passo"),
    "e1":  (40, -172, 5, "cruz"),
    "e2":  (78, -152, 10, "arena"),
    "e3":  (110, -124, 6, "cruz"),
    "e4":  (80, -100, 10, "pedra"),
    "e5":  (60, -84, 6, "cruz"),       # cabeceira sul do tronco caído do rio
    "x1":  (-40, -142, 4, "passo"),    # travessa c1–w2
    "x2":  (44, -116, 4, "passo"),     # travessa c2–e4
    "d1":  (-96, -179, 6, "beco"),    # recompensa
    "d2":  (134, -150, 7, "beco"),     # emboscada
    "d3":  (-36, -104, 7, "beco"),     # emboscada (lobos)
    "ef1": (-126, -84, 5, "nevoa"),
    # ---------- meio (rio até a subida)
    "c4":  (0, -40, 7, "cruz"),        # cabeceira norte da ponte de pedra
    "c5":  (-6, -10, 14, "pedra"),     # Clareira das Cinzas
    "c6":  (14, 18, 6, "cruz"),
    "c7":  (2, 48, 12, "arena"),
    "w5":  (-72, -62, 6, "passo"),     # contorno da ponta oeste do rio
    "w6":  (-64, -28, 11, "arena"),
    "w7":  (-96, 2, 10, "arena"),     # Urso da Cachoeira (a cachoeira fica a noroeste)
    "w8":  (-92, 40, 11, "pedra"),     # Lagoa da Cachoeira
    "w9":  (-60, 60, 7, "cruz"),
    "T":   (-40, 20, 13, "marco"),     # Clareira da Árvore Morta
    "e6":  (60, -44, 6, "cruz"),       # cabeceira norte do tronco caído
    "e7":  (100, -26, 6, "cruz"),
    "e8":  (104, 14, 10, "arena"),
    "TO":  (72, 30, 13, "marco"),      # Torii Torto
    "e9":  (62, 58, 6, "cruz"),
    "tp":  (64, -16, 12, "beco"),      # Templo Abandonado (pátio; beco com recompensa)
    "tp0": (37, -36, 4, "passo"),      # pé da escada do templo
    "d4":  (-132, -22, 6, "beco"),     # recompensa
    "d5":  (148, 30, 6, "beco"),       # emboscada
    "ef2": (-24, 70, 5, "nevoa"),
    # ---------- norte (subida, anel e Portão do Fim)
    "c8":  (14, 80, 10, "arena"),
    "c9":  (22, 110, 13, "arena"),     # Javali
    "c10": (2, 136, 5, "cruz"),
    "w10": (-68, 112, 10, "arena"),
    "w11": (-76, 140, 7, "cruz"),
    "w12": (-52, 162, 4, "passo"),
    "rW":  (58, 96, 8, "pedra"),      # Morro do Anel: boca oeste da cratera (Pedra de Descanso do leste)
    "e10": (46, 130, 5, "cruz"),       # passagem a oeste da crista
    "rC":  (98, 100, 13, "beco"),      # Covil das Aranhas (dentro da cratera; beco com recompensa)
    "rN":  (86, 148, 12, "arena"),     # Urso de Cicatriz
    "rSE": (122, 50, 6, "cruz"),       # volta leste (laço e8–TO–e9–rSE)
    "e11": (58, 170, 6, "cruz"),
    "e12": (12, 172, 4, "passo"),     # fim da trilha do penhasco
    "F":   (-22, 156, 16, "fim"),        # arena da Centopeia diante da Torre
    "G":   (-22, 175, 9, "fim"),         # diante da Torre Final (id `fim` na missão)
    "pd5": (-30, 118, 8, "pedra"),
    "d6":  (-8, 100, 6, "beco"),        # emboscada (aranhas)
    "d7":  (-114, 122, 7, "beco"),     # recompensa
    "d8":  (146, 132, 6, "beco"),      # recompensa
    "ef3": (122, 176, 5, "nevoa"),
    "ef4": (-104, 166, 5, "nevoa"),
}

# ---------------------------------------------------------------- trilhas
# (a, b, largura média em m, opções). Opções: "via": [(x, z), ...] pontos de passagem;
# "ponte": id da ponte (trecho reto sobre o vão); "reto": sem A*, linha pelos pontos.

# a Torre Final fica atrás do nó G (o nó e o `fim` ficam livres diante dela; obstáculo r 6,08 m)
TORRE = (-22.0, 181.0)
# os marcos altos são desenhados pela cena (game/prova/objetos_mata.gd); aqui só as medidas para os colisores
TORRE_PERNAS = 1.76            # pernas em (±1,76, ±1,76) m (TORRE.vao 3,2 × 0,55 na cena)
TORRE_BRASEIRO = 3.8           # braseiros em (±3,8, +3,8) m
TORII_ESCALA = 3.4             # toriiGate_03 × 3,4: pilares em ±2,3 × 3,4 m, raio 0,55 × 3,4
TORII_YAW = -0.762             # vão do torii de frente para a trilha e8 → e9 (atan2(dx, dz))
ARVORE_MORTA_ALTURA = 45.0

ARESTAS = [
    # sul
    ("S", "a1", 6.5, {}), ("a1", "c1", 6.0, {}), ("c1", "c2", 6.0, {}), ("c2", "c3", 6.0, {}),
    ("S", "w1", 5.5, {}), ("w1", "w2", 5.5, {}), ("w2", "w3", 5.5, {}), ("w3", "w4", 5.5, {}),
    ("w2", "wl1", 5.0, {}), ("wl1", "wl2", 5.0, {}), ("wl2", "w3", 5.0, {}),
    ("wl1", "d1", 4.8, {}),
    ("S", "e1", 5.5, {}), ("e1", "e2", 5.5, {}), ("e2", "e3", 5.5, {}), ("e3", "e4", 5.5, {}),
    ("e4", "e5", 5.5, {}),
    ("e3", "d2", 4.8, {}),
    ("c1", "x1", 4.8, {}), ("x1", "w2", 4.8, {}),
    ("c2", "x2", 4.8, {}), ("x2", "e4", 4.8, {}),
    ("c2", "d3", 4.8, {}),
    ("w4", "ef1", 4.8, {}),
    # rio
    ("c3", "c4", 3.0, {"ponte": "pontePedra", "reto": True, "via": [(0, -74), (0, -50)]}),
    ("e5", "e6", 2.0, {"ponte": "troncoRio", "reto": True, "via": [(60, -76), (60, -48)]}),
    ("w4", "w5", 5.5, {}), ("w5", "w6", 5.5, {}),
    # meio
    ("c4", "c5", 6.0, {}), ("c5", "c6", 6.0, {}), ("c6", "c7", 6.0, {}),
    ("w6", "w7", 5.5, {}), ("w7", "w8", 5.5, {}), ("w8", "w9", 5.5, {}),
    ("w6", "c5", 5.0, {}),            # travessa (laço c5–w6–T)
    ("c5", "T", 5.0, {}), ("T", "w8", 5.0, {}),
    ("w9", "c7", 4.8, {}),            # travessa
    ("w7", "d4", 4.8, {}),
    ("c7", "ef2", 4.8, {}),
    ("e6", "e7", 5.5, {}), ("e7", "e8", 5.5, {}), ("e8", "TO", 5.5, {}), ("TO", "e9", 5.5, {}),
    ("e6", "tp0", 4.8, {}), ("tp0", "tp", 3.0, {"reto": True, "via": [(42, -31.5), (52, -27), (58, -22)]}),
    ("c6", "TO", 4.8, {}),            # travessa
    ("rSE", "d5", 4.8, {}),
    # norte
    ("c7", "c8", 6.0, {}), ("c8", "c9", 6.0, {}), ("c9", "c10", 6.0, {}), ("c10", "F", 6.0, {}),
    ("w9", "w10", 5.5, {"ponte": "troncoRavina", "via": [(-64, 74), (-66, 96)]}),
    ("w10", "w11", 5.5, {}), ("w11", "w12", 5.5, {}), ("w12", "F", 5.5, {}),
    ("e9", "rW", 5.5, {}), ("rW", "e10", 5.5, {}), ("e10", "rN", 5.5, {}), ("rW", "rC", 4.8, {}),
    ("c9", "e10", 4.8, {}),           # travessa centro–leste
    ("e8", "rSE", 5.0, {}), ("rSE", "e9", 5.0, {}),   # laço leste (volta ao cruzamento e9)
    ("rN", "e11", 5.5, {}), ("e11", "e12", 5.0, {"reto": True}), ("e12", "F", 5.5, {}),   # trilha do penhasco (paredão ao norte, queda ao sul)
    ("F", "G", 7.0, {"reto": True}),
    ("c9", "pd5", 4.8, {}), ("pd5", "w11", 4.8, {}),   # travessa centro–oeste pela Pedra
    ("c8", "d6", 4.8, {}),
    ("w10", "d7", 4.8, {}),
    ("rN", "d8", 4.8, {}),
    ("rN", "ef3", 4.8, {}),
    ("w11", "ef4", 4.8, {}),
]

# ---------------------------------------------------------------- rotas principais (nós em ordem)
ROTAS = {
    "oeste":  ["S", "w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "w9", "w10", "w11", "w12", "F", "G"],
    "centro": ["S", "a1", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "F", "G"],
    "leste":  ["S", "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "TO", "e9", "rW", "e10", "rN", "e11", "e12", "F", "G"],
}

# trilhas das rotas principais serpenteiam (amplitude em m, passo em m) — mais caminho, menos linha reta
SERPENTE = {"padrao": 8.0, "passo": 20.0}

# ---------------------------------------------------------------- trilhas enfeitiçadas
# entrada = ponta de névoa; saída = clareira já visitada (o jogador sai virado para `yaw`)
ENFEITICADAS = [
    {"id": "ef1", "no": "ef1", "saida": "w2"},
    {"id": "ef2", "no": "ef2", "saida": "c5"},
    {"id": "ef3", "no": "ef3", "saida": "e8"},
    {"id": "ef4", "no": "ef4", "saida": "w8"},
]

# ---------------------------------------------------------------- pontes
# tipo: pedra (a ponte da Floresta, mantida) · tronco (log_2 em escala, piso arqueado por cima).
# a/b = os pontos "via" da aresta (o tabuleiro vai de a até b).
PONTES = {
    "pontePedra":   {"tipo": "pedra", "a": (0, -74), "b": (0, -50), "largura": 3.0},
    "troncoRio":    {"tipo": "tronco", "a": (60, -76), "b": (60, -48), "largura": 2.0},
    "troncoRavina": {"tipo": "tronco", "a": (-64, 74), "b": (-66, 96), "largura": 2.0},
}

# ---------------------------------------------------------------- ravina (Garganta do Eco)
# pontos (x, z); afunda o relevo até `fundo` m numa faixa de meia largura `meia`
RAVINA = {"pontos": [(-132, 70), (-110, 78), (-86, 84), (-64, 86), (-44, 90), (-30, 96)],
          "meia": 7.5, "fundo": 6.0}

# ---------------------------------------------------------------- zonas do cenário (paredes)
# bambuzal: as paredes viram bambu denso; rochoso: mais pedras e raízes; espinheiro: arbusto escuro
# as zonas antigas (bambuzal/rochoso/espinheiro em círculos) saíram: o visual por zona vem de zonas.py
# (zonas.u8, as 8 zonas do BRIEF §3b), o mesmo mapa que ambiente_ciclo.json usa (alinhar_ciclo.py).
ZONAS = []

# relevo alisado (x0, z0, x1, z1, borda): os aterros da escadaria e do pátio do dojo saíram
ALISAR = [(-32, 58, 50, 175, 8), (28, 104, 72, 126, 6)]

# construções da Floresta mantidas (caixa x0, z0, x1, z1): bloqueio, pisos, paredes e peças
MANTER = {
    "ponte": (-4, -76, 4, -48),
    "templo": (42, -36, 80, 0),
}


# ---------------------------------------------------------------- Fatia Jogável (plano-fatia-jogavel.md)
# Escopo congelado da fatia do celular: 2 zonas completas — orla de bambu (largada) e mata velha
# (labirinto) — da largada até a 2ª Pedra de Descanso (c5, depois da ponte de pedra), com a Torre
# provisória logo adiante. O resto do grafo some (vira mata fechada); `gerar.py --completa` gera tudo.
FATIA = False
FATIA_NOS = ["S", "a1", "w1", "w2", "wl1", "d1", "e1", "e2", "x1", "c1", "c2", "x2", "d3", "c3", "c4", "c5"]
# fim provisório: a clareira da Torre ao norte da Clareira das Cinzas (c5), no meio da mata velha
FATIA_FIM = {"F": (10, 22, 10, "fim"), "G": (10, 41, 8, "fim")}
FATIA_TORRE = (10.0, 47.0)
FATIA_PAPEL = {"x2": "beco", "e2": "beco"}      # as travessas cortadas viram becos (com prêmio e matilha)


def recortar_fatia():
    """Troca a planta pela da fatia (chamado por gerar.py antes de tudo)."""
    global NOS, ARESTAS, ROTAS, ENFEITICADAS, PONTES, TORRE, FATIA, MANTER
    FATIA = True
    novos = {k: NOS[k] for k in FATIA_NOS}
    for k, p in FATIA_PAPEL.items():
        x, z, r, _ = novos[k]
        novos[k] = (x, z, r, p)
    novos.update(FATIA_FIM)
    ok = set(novos)
    ar = [e for e in ARESTAS if e[0] in ok and e[1] in ok and e[:2] != ("F", "G")]
    ar += [("c5", "F", 6.0, {}), ("F", "G", 7.0, {"reto": True})]
    NOS = novos
    ARESTAS = ar
    ROTAS = {
        "oeste":  ["S", "w1", "w2", "x1", "c1", "c2", "c3", "c4", "c5", "F", "G"],
        "centro": ["S", "a1", "c1", "c2", "c3", "c4", "c5", "F", "G"],
    }
    ENFEITICADAS = []
    PONTES = {k: v for k, v in PONTES.items() if k == "pontePedra"}
    MANTER = {k: v for k, v in MANTER.items() if k == "ponte"}
    TORRE = FATIA_TORRE
