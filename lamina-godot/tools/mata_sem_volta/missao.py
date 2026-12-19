# Missão 1 v2 («A Mata Sem Volta»): monta data/missoes/m1_prova.json (BRIEF §7) a partir da planta e
# das linhas centrais das trilhas: encontros, perigos, corredores, embates e o ritmo.
import json
import math
import os

import nucleo as N

AQUI = os.path.dirname(os.path.abspath(__file__))

VEL_BASE = 1.0          # «passo de prova» dos corredores (m/s × ritmo), F1 do GDD
JUNTA = 20.0            # m: perigo e luta a menos disto contam como um encontro (a armadilha acorda o grupo)
V_EXPLORAR = 3.0        # m/s médios do jogador explorando (para, olha a bifurcação, anda com cuidado)

# ---------------------------------------------------------------------------- encontros por rota
# Cada evento: (onde, tipo, dados). onde = "no:<id>" | "ar:<a>:<b>:<t>" (fração t da trilha a→b).
# tipo: criatura | grupo | perigo | rival | embate | pedra | chefe.  Os ids batem com as listas abaixo.

# criaturas: id → (tipo, n, onde, raio, extras)
CRIATURAS = {
    "cr.viboras1": ("cobra", 2, "ar:e1:e2:0.55", 6, {}),
    "cr.lobos1":   ("lobo", 4, "ar:w3:w4:0.5", 16, {}),
    "cr.lobos2":   ("lobo", 3, "no:d3", 14, {"emboscada": True}),
    "cr.viboras3": ("cobra", 2, "no:w5", 5, {}),
    "cr.lobos3":   ("lobo", 5, "no:e7", 18, {}),
    "cr.viboras2": ("cobra", 3, "ar:c6:c7:0.55", 6, {}),
    "cr.lobos4":   ("lobo", 4, "ar:c8:c9:0.5", 16, {}),
    "cr.javali":   ("javali", 1, "no:c9", 14, {"chefe": "mini"}),
    "cr.aranhas1": ("aranha", 3, "no:w10", 14, {"descem": True}),
    "cr.aranhas2": ("aranha", 4, "no:rC", 15, {"descem": True}),
    "cr.aranhas3": ("aranha", 2, "no:d6", 10, {"descem": True, "emboscada": True}),
    "cr.aranhas4": ("aranha", 2, "no:e10", 10, {"descem": True}),
    "cr.lobos5":   ("lobo", 3, "no:w11", 14, {}),
    "cr.viboras4": ("cobra", 3, "no:d4", 6, {}),
    "cr.urso":     ("urso", 1, "no:rN", 14, {"chefe": "mini"}),
    "cr.lobos6":   ("lobo", 3, "no:d1", 12, {"guardam": "recompensa"}),
    "cr.aranhas5": ("aranha", 2, "no:d7", 10, {"descem": True}),
    "cr.lobos7":   ("lobo", 3, "no:d8", 12, {"guardam": "recompensa"}),
    "cr.centopeia": ("centopeia", 1, "no:F", 16, {"chefe": "missao", "guarda": "fim"}),
    # ---- pedido de 19/12 (mais criaturas, ~1,6×): habitats
    "cr.urso2":    ("urso", 1, "no:w7", 13, {"chefe": "mini", "nome": "Urso da Cachoeira"}),
    "cr.javali2":  ("javali", 1, "ar:w4:w5:0.7", 10, {"lamaçal": "pg.lamacal2"}),          # baixada de lama
    "cr.viboras5": ("cobra", 3, "no:c4", 6, {"agua": True}),                                 # cabeceira norte da ponte de pedra
    "cr.viboras6": ("cobra", 3, "no:e5", 6, {"agua": True}),                                 # margem do rio, tronco caído
    "cr.aranhas6": ("aranha", 2, "ar:w4:ef1:0.6", 10, {"descem": True, "nevoa": "ef1"}),
    "cr.aranhas7": ("aranha", 3, "ar:c7:ef2:0.35", 12, {"descem": True, "nevoa": "ef2"}),
    "cr.aranhas8": ("aranha", 2, "ar:rN:ef3:0.6", 10, {"descem": True, "nevoa": "ef3"}),
    "cr.aranhas9": ("aranha", 2, "ar:w11:ef4:0.6", 10, {"descem": True, "nevoa": "ef4"}),
    "cr.lobos8":   ("lobo", 3, "no:wl2", 12, {"laco": "sudoeste"}),
    "cr.lobos9":   ("lobo", 4, "no:d5", 12, {"emboscada": True, "guardam": "recompensa"}),
    # matilhas que rondam entre nós (vão e voltam pela trilha a passo de 1,6 m/s; acordam como as outras)
    "cr.lobosR1":  ("lobo", 3, "ar:w9:c7:0.5", 14, {"patrulha": ["c7", "w9", "w8", "T"], "patrulhaVeloc": 1.6}),
    "cr.lobosR2":  ("lobo", 4, "no:rSE", 14, {"patrulha": ["e8", "rSE", "e9", "TO", "e8"], "patrulhaVeloc": 1.6}),
}

# Mortos da Mata (samurais mortos-vivos, aparência de zumbi): guardam POSTOS nos gargalos das rotas.
# Atacam quando Haruki passa a ≤ 9 m do posto, caçam até 20 m do posto e voltam a ele. Quase todo posto
# tem um desvio por outra trilha do labirinto (lutar ou contornar). id → (onde, n, olha para o nó, lugar, desvio)
MORTOS = {
    "cr.mortos1": ("ar:c3:c4:0.9", 2, "c3", "ponte de pedra (cabeceira norte)", "x1 → oeste ou x2 → leste"),
    "cr.mortos2": ("ar:e5:e6:0.88", 2, "e5", "tronco caído do rio (margem norte)", "x2 → c2 → ponte de pedra"),
    "cr.mortos3": ("ar:w9:w10:0.12", 2, "w9", "tronco caído da garganta (sul)", "w9 → c7 → centro"),
    "cr.mortos4": ("no:w6", 1, "w5", "ruína da Torre Caída", "w6 → c5 → centro"),
    "cr.mortos5": ("no:c8", 3, "c7", "Campo da Batalha Velha", "c7 → w9 ou c6 → TO"),
    "cr.mortos6": ("no:c10", 2, "c9", "entrada do Bosque da Névoa (centro)", "c9 → pd5 → w11"),
    "cr.mortos7": ("no:w12", 1, "w11", "entrada do Bosque da Névoa (oeste)", "—"),
    "cr.mortos8": ("ar:e11:e12:0.4", 2, "e11", "trilha do penhasco", "e10 → c9"),
    "cr.mortos9": ("ar:tp0:tp:0.55", 2, "tp0", "escada do Templo Abandonado (ruína)", "o templo é beco: só vai quem quer o prêmio"),
}
RAIO_POSTO = 9
RAIO_CACA = 20

# limite de desempenho (celular): criaturas ativas perto de Haruki ao mesmo tempo; o resto dorme
DESEMPENHO = {"criaturasAtivasMax": 12, "acordaA": 40, "dormeA": 70, "prioridade": "maisPerto"}
# criaturas da área voltam devagar depois que Haruki morre (BRIEF §2): um grupo por vez
CRIATURAS_VOLTAM = {"intervalo": 150, "longeDeHaruki": 40, "porVez": 1}

# perigos: id → (tipo, onde, extras).  rot = direção da peça (0 = eixo x); fio e tora atravessam a trilha
PERIGOS = {
    "pg.fosso1":   ("fosso", "ar:a1:c1:0.55", {"r": 1.6, "dano": 30}),
    "pg.vespeiro1": ("vespeiro", "ar:e3:e4:0.5", {"r": 1.5}),
    "pg.lamacal1": ("lamacal", "ar:c2:d3:0.6", {"r": 5.0, "veloc": 0.5}),
    "pg.rede1":    ("rede", "ar:c4:c5:0.25", {"r": 1.2, "prende": 2.0, "acorda": "g.hasunuma"}),
    "pg.capim1":   ("capimSeco", "ar:c6:c7:0.6", {"r": 12, "fogo": {"espalha": 0.8, "raioMax": 10, "queima": 12, "dps": 8}}),
    "pg.tora1":    ("tora", "ar:c8:d6:0.5", {"dano": 34, "periodo": 3.2, "ciclos": 3}),
    "pg.fio1":     ("fioSino", "ar:c9:pd5:0.35", {"comp": 5, "acorda": "g.tomori"}),
    "pg.nevoa1":   ("nevoaVenenosa", "ar:c10:F:0.45", {"r": 9, "dosePor": 3, "dosesMax": 2, "visao": 12}),
    "pg.lamacal2": ("lamacal", "ar:w4:w5:0.6", {"r": 5.0, "veloc": 0.5}),
    "pg.tora2":    ("tora", "ar:w1:w2:0.5", {"dano": 34, "periodo": 3.2, "ciclos": 3}),
    "pg.fio2":     ("fioSino", "ar:w9:w10:0.25", {"comp": 5, "acorda": "cr.aranhas1"}),
    "pg.pedras1":  ("pedras", "ar:w11:w12:0.5", {"largura": 1.2, "intervalo": [4, 6], "aviso": 1.2, "veloc": 9, "dano": 26}),
    "pg.vespeiro2": ("vespeiro", "ar:w12:F:0.4", {"r": 1.5}),
    "pg.fosso2":   ("fosso", "ar:e2:e3:0.5", {"r": 1.6, "dano": 30}),
    "pg.troncos":  ("aguaTroncos", "ar:e5:e6:0.5", {"r": 9, "arrasta": 10, "dano": 8, "saida": "e5"}),
    "pg.rede2":    ("rede", "ar:e7:e8:0.7", {"r": 1.2, "prende": 2.0, "acorda": "g.somaya"}),
    "pg.pedras2":  ("pedras", "ar:e12:F:0.4", {"largura": 1.2, "intervalo": [4, 6], "aviso": 1.2, "veloc": 9, "dano": 26}),
    "pg.vespeiro3": ("vespeiro", "no:d2", {"r": 1.5}),
    "pg.pedras3":  ("pedras", "ar:rSE:d5:0.6", {"largura": 1.2, "intervalo": [3, 5], "aviso": 1.2, "veloc": 9, "dano": 26}),
    "pg.fosso3":   ("fosso", "ar:x2:e4:0.4", {"r": 1.6, "dano": 30}),
    "pg.capim2":   ("capimSeco", "no:TO", {"r": 10, "fogo": {"espalha": 0.8, "raioMax": 10, "queima": 12, "dps": 8}}),
}

# grupos de candidatos genéricos (10 clãs, nenhum Shirahane): id → (clã, papel, onde, modelos, rota, ritmo, largada)
GRUPOS = {
    "g.kuroha1":  ("kuroha", "emboscada", "no:c1", ["ronin", "lanceiroBandido"], None, 0, 0),
    "g.iwafune":  ("iwafune", "embate", "no:c2", ["soldado", "soldado"], None, 0, 0),
    "g.hasunuma": ("hasunuma", "emboscada", "ar:c4:c5:0.45", ["shinobi", "lanceiroBandido", "arqueiro"], None, 0, 0),
    "g.hibana":   ("hibana", "acampamento", "no:c7", ["arqueiro", "ronin"], None, 0, 0),
    "g.tomori":   ("tomori", "acampamento", "ar:c9:pd5:0.6", ["sohei", "lanceiro"], None, 0, 0),
    "g.yamabe":   ("yamabe", "briga", "no:w2", ["arqueiro", "ronin"], None, 0, 0),
    "g.kuroha2":  ("kuroha", "briga", "no:w2", ["ronin", "sohei"], None, 0, 0),
    "g.himuro":   ("himuro", "embate", "no:w6", ["soldado", "lanceiro"], None, 0, 0),
    "g.somaya":   ("somaya", "emboscada", "no:e8", ["bruto", "soldado"], None, 0, 0),
    "g.shiose":   ("shiose", "corredor", "no:S", ["shinobi", "ronin"],
                   ["S", "w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "w9", "w10", "w11", "w12", "F"], 0.62, 50),
    "g.kanaya":   ("kanaya", "corredor", "no:S", ["lanceiro", "lanceiroBandido"],
                   ["S", "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "TO", "e9", "rW", "e10", "rN", "e11", "e12", "F"], 0.5, 58),
    "g.himuro2":  ("himuro", "corredor", "no:S", ["soldado", "lanceiro"],
                   ["S", "a1", "c1", "c2", "c3", "c4", "c5", "T", "w8", "w9", "c7", "c8", "c9", "c10", "F"], None, 66),
}
# chegada-alvo (s) dos grupos corredores que chegam se ninguém os parar (o ritmo sai daqui)
ALVO_GRUPO = {"g.himuro2": [1590, 1610]}

# Todos os guerreiros têm rota (ninguém fica parado para sempre): os grupos de posto nascem no posto
# ("posto") ou entram pela largada atrás de Haruki ("S", com largada); esperam no posto até `ate` e depois
# seguem para a torre. id → (entra, largada, ate, ritmo)
ENTRADA = {
    "g.kuroha1":  ("posto", 0, 1080, 0.8),
    "g.iwafune":  ("S", 150, 1200, 0.8),     # chegam ao Muro Partido ~4:20 e esperam Daigo (E1)
    "g.hasunuma": ("posto", 0, 1140, 0.8),
    "g.hibana":   ("posto", 0, 1200, 0.8),
    "g.tomori":   ("posto", 0, 1260, 0.8),
    "g.yamabe":   ("S", 100, 1000, 0.8),     # chegam à clareira dos Jizō ~3:20 e brigam com os Kuroha
    "g.kuroha2":  ("posto", 0, 1000, 0.8),
    "g.himuro":   ("posto", 0, 1300, 0.8),
    "g.somaya":   ("posto", 0, 1320, 0.8),
}
# largada justa (diretor): Haruki sai sozinho; o primeiro guerreiro só larga depois de 45 s
LARGADA_MIN = 45


def caminho_grafo(P, Ls, a, b):
    """Menor caminho no grafo (nós), sem passar por becos, névoas nem pela Torre."""
    import heapq
    proib = {k for k, v in P.NOS.items() if v[3] in ("beco", "nevoa")} | {"G"}
    viz = {}
    for x, y, _, _ in P.ARESTAS:
        viz.setdefault(x, []).append(y)
        viz.setdefault(y, []).append(x)
    dist = {a: 0.0}
    ant = {}
    fila = [(0.0, a)]
    while fila:
        d, u = heapq.heappop(fila)
        if u == b:
            break
        if d > dist.get(u, 1e18):
            continue
        for v in viz.get(u, []):
            if v in proib and v != b:
                continue
            nd = d + Ls.comp(u, v)
            if nd < dist.get(v, 1e18):
                dist[v] = nd
                ant[v] = u
                heapq.heappush(fila, (nd, v))
    out = [b]
    while out[-1] != a:
        out.append(ant[out[-1]])
    return out[::-1]

# rivais nomeados: id → (rota, chegada-alvo s, largada, postos [(nó, até)], nota)
RIVAIS = {
    "rv.jun":     (["S", "w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "w9", "w10", "w11", "w12", "F"], 780, 0, [],
                   "o mais rápido: rota oeste direta, sem erro"),
    "rv.reiko":   (["S", "a1", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "F"], 900, 0, [("c5", 420)],
                   "medita na Clareira das Cinzas até 7:00 (duelo provável com Haruki no centro)"),
    "rv.mizuchi": (["S", "e1", "e2", "e3", "e4", "e5", "e6", "tp0", "tp", "tp0", "e6", "e7", "e8", "TO", "e9", "rW", "e10", "c9", "c10", "F"],
                   1020, 0, [("tp", 540)], "erra para o Templo Abandonado (beco) e espera lá até 9:00; foge, nunca morre"),
    "rv.tetsu":   (["S", "e1", "e2", "e3", "d2", "e3", "e4", "e5", "e6", "e7", "e8", "TO", "e9", "rW", "e10", "rN", "e11", "e12", "F"],
                   1140, 0, [], "erra o caminho no beco do vespeiro (d2) e volta"),
    "rv.akane":   (["S", "w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "w9", "w10", "d7", "w10", "w11", "w12", "F"],
                   1260, 0, [("w10", 840)], "tocaia na Gruta da Garganta até 14:00; depois erra no beco d7 e volta"),
    "rv.gorou":   (["S", "a1", "c1", "x1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "w9", "w10", "w11", "w12", "F"],
                   1380, 0, [], "começa pelo centro e corta para o oeste pela travessa x1"),
    "rv.hotaru":  (["S", "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "TO", "e9", "rW", "e10", "rN", "e11", "e12", "F"],
                   1500, 0, [("TO", 720)], "ateia o capim do Torii até 12:00; morre no Covil do Urso (E5) se Haruki não chegar antes"),
    "rv.daigo":   (["S", "a1", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "F"], 1530, 0, [],
                   "lento; vence os Iwafune no Muro Partido (E1) e chega ferido"),
    "rv.ren":     (["S", "a1", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "ef2", "c7", "c8", "c9", "pd5", "w11", "w12", "F"], 1650, 30, [],
                   "perde-se na névoa (entra na trilha enfeitiçada ef2 e volta) e sobe pela Pedra da Crista"),
    "rv.sango":   (["S", "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "TO", "e9", "rW", "e10", "rN", "e11", "e12", "F"],
                   1770, 0, [("e5", 600)], "espera na água do tronco caído (rio) até 10:00"),
}

EMBATES = [
    {"id": "E1", "t": 330, "no": "c2", "a": "rv.daigo", "b": ["g.iwafune"], "vence": "a", "custo": {"rv.daigo": {"vida": -0.3}},
     "nota": "Muro Partido: Daigo mata a dupla Iwafune e segue ferido"},
    {"id": "E2", "t": 385, "no": "e4", "a": "rv.tetsu", "b": ["g.kanaya"], "vence": "a",
     "nota": "Pedra do Espinheiro: Tetsu elimina os rivais do próprio clã que correm na frente"},
    {"id": "E3", "t": 670, "no": "w6", "a": "rv.gorou", "b": ["g.himuro"], "vence": "a",
     "nota": "Torre Caída: Gorou quebra a dupla Himuro com o escudo"},
    {"id": "E4", "t": 670, "no": "w10", "a": "cr.aranhas1", "b": ["g.shiose"], "vence": "a",
     "nota": "Gruta da Garganta: as aranhas descem sobre a dupla Shiose"},
    {"id": "E6", "t": 700, "no": "e8", "a": "cr.lobosR2", "b": ["g.somaya"], "vence": "b", "custo": {"g.somaya": {"vida": -0.4}},
     "ouHarukiA": 45, "nota": "Arena do Espinheiro Leste: a matilha que ronda ataca a dupla Somaya; os Somaya vencem feridos"},
    {"id": "E7", "t": 760, "no": "c7", "a": "cr.aranhas7", "b": ["g.hibana"], "vence": "a",
     "ouHarukiA": 45, "nota": "Buda de Musgo: as aranhas da névoa descem sobre o acampamento Hibana"},
    {"id": "E5", "t": 1185, "no": "rN", "a": "cr.urso", "b": ["rv.hotaru"], "vence": "a",
     "nota": "Covil do Urso: Hotaru morre se Haruki não chegar antes"},
]

RECOMPENSAS = [
    ("d1", "erva", 2), ("d1", "moedas", 30), ("d2", "antidoto", 1), ("d4", "erva", 1), ("d4", "moedas", 20),
    ("d5", "moedas", 40), ("d7", "erva", 2), ("d8", "antidoto", 1), ("d8", "moedas", 30), ("rC", "remedio", 1),
    ("rC", "moedas", 50), ("tp", "erva", 1), ("tp", "moedas", 40), ("d3", "antidoto", 1), ("d6", "erva", 1),
]

# tempo de luta do jogador médio por tipo (s) — base do ajuste 15–20 min (GDD §3, F5)
T_LUTA_ID = {"cr.javali2": 50}   # javali comum (sem regras de chefe): luta curta
T_LUTA = {"morto": 14, "lobo": 9, "cobra": 4, "javali": 120, "urso": 130, "aranha": 12, "centopeia": 150,
          "candidato": 20, "rival": 70, "fosso": 6, "rede": 6, "tora": 5, "pedras": 8, "lamacal": 6,
          "vespeiro": 10, "nevoaVenenosa": 12, "capimSeco": 10, "fioSino": 0, "aguaTroncos": 6}
T_MORTE = 55.0          # cada morte: volta da Pedra e refaz o caminho
N_MORTES = 3            # o jogador médio morre 2–4 vezes (BRIEF §2)
EXTRA_EXPLORAR = 1.4    # fração a mais de caminho do jogador médio (becos, voltas, névoa): ~2,4× a rota
VISITA_BECOS = 0.5      # fração dos ramos laterais da rota que o jogador médio visita (e luta lá)
REPOE = 0.3             # criaturas que voltam (BRIEF §2) e são lutadas de novo nas voltas e depois das mortes
JANELA_ENCONTRO = 60.0  # s: corredor e Haruki no mesmo nó com essa diferença = encontro (duelo ou briga)
P_DUELO = 0.7           # chance de o encontro virar luta


# ---------------------------------------------------------------- Fatia Jogável (plano-fatia-jogavel.md)
# Inimigos da fatia: matilhas de lobos, 1 javali, guerreiros de 2 clãs (Kuroha e Iwafune) e 2 postos de
# Mortos da Mata. Sem rivais nomeados, sem embates roteirizados, sem névoa enfeitiçada (fica para depois).
FATIA_CRIATURAS = {
    "cr.lobosE2": ("lobo", 4, "no:e2", 12, {"guardam": "recompensa"}),       # beco da orla leste
    "cr.lobos6":  ("lobo", 3, "no:d1", 12, {"guardam": "recompensa"}),       # beco da orla oeste
    "cr.lobos2":  ("lobo", 3, "no:d3", 12, {"emboscada": True}),             # beco da mata velha
    "cr.lobosC4": ("lobo", 3, "ar:c4:c5:0.55", 14, {}),                      # depois da ponte, na subida à Pedra
    "cr.lobosX2": ("lobo", 2, "no:x2", 10, {"guardam": "recompensa"}),       # beco da travessa leste
    "cr.javali":  ("javali", 1, "no:c2", 11, {"lamaçal": "pg.lamacal1"}),    # Muro Partido (arena)
}
FATIA_MORTOS = {
    "cr.mortos1": ("ar:c3:c4:0.9", 2, "c3", "ponte de pedra (cabeceira norte)", "não há: a ponte é o único caminho"),
    "cr.mortos2": ("ar:c5:F:0.55", 2, "c5", "portão da Torre (subida da Clareira das Cinzas)", "não há: guardam a Torre"),
}
FATIA_PERIGOS = {
    "pg.fosso1":   ("fosso", "ar:a1:c1:0.55", {"r": 1.6, "dano": 30}),
    "pg.lamacal1": ("lamacal", "ar:c2:d3:0.6", {"r": 5.0, "veloc": 0.5}),
    "pg.tora2":    ("tora", "ar:w1:w2:0.5", {"dano": 34, "periodo": 3.2, "ciclos": 3}),
}
FATIA_GRUPOS = {
    "g.kuroha1":  ("kuroha", "emboscada", "no:c1", ["ronin", "lanceiroBandido"], None, 0, 0),
    "g.kuroha2":  ("kuroha", "briga", "no:w2", ["ronin", "sohei"], None, 0, 0),
    "g.iwafune":  ("iwafune", "embate", "no:c3", ["soldado", "soldado"], None, 0, 0),
}
FATIA_ENTRADA = {
    "g.kuroha1":  ("posto", 0, 900, 0.8),
    "g.kuroha2":  ("posto", 0, 900, 0.8),
    "g.iwafune":  ("posto", 0, 900, 0.8),
}
FATIA_RECOMPENSAS = [("d1", "erva", 2), ("d1", "moedas", 30), ("d3", "antidoto", 1), ("e2", "erva", 1),
                     ("e2", "moedas", 30), ("x2", "erva", 1)]


def usar_fatia():
    """Troca as tabelas pelas da fatia (chamado por gerar.py junto com planta.recortar_fatia)."""
    global CRIATURAS, MORTOS, PERIGOS, GRUPOS, ENTRADA, RIVAIS, EMBATES, RECOMPENSAS, ALVO_GRUPO
    CRIATURAS = dict(FATIA_CRIATURAS)
    MORTOS = dict(FATIA_MORTOS)
    PERIGOS = dict(FATIA_PERIGOS)
    GRUPOS = dict(FATIA_GRUPOS)
    ENTRADA = dict(FATIA_ENTRADA)
    RIVAIS = {}
    EMBATES = []
    RECOMPENSAS = list(FATIA_RECOMPENSAS)
    ALVO_GRUPO = {}


# Veteranos (Mestre de Combate, golpe E1 «fúria»): só quem tem `veterano: true` enfurece. Um por grupo
# de posto (o primeiro membro, o líder); os corredores e os grupos de briga entram sem fúria.
VETERANOS = {"g.kuroha1": [0], "g.kuroha2": [0], "g.iwafune": [0], "g.hasunuma": [0], "g.hibana": [1],
             "g.tomori": [0], "g.himuro": [0], "g.somaya": [0]}


def nascer_longe(P, Ls, rota):
    """B7 (plano-celular §3.2): quem larga depois (largada > 0) não nasce no portão S, a 4 m de Haruki.
    Nasce no primeiro nó da rota a mais de 20 m do início (fora da percepção) e larga dali; devolve
    (rota sem o trecho anterior, x, z). Sem esse nó, fica como está."""
    ix, iz = P.NOS["S"][0], P.NOS["S"][1] - 4
    for k, nn in enumerate(rota):
        x, z = P.NOS[nn][0], P.NOS[nn][1]
        if math.hypot(x - ix, z - iz) > 24.0:
            return rota[k:], x, z
    return rota, None, None

class Linhas:
    def __init__(self, Mlab, NOS):
        self.L = Mlab["linhas"]
        self.NOS = NOS
        self.cache = {}

    def linha(self, a, b):
        if (a, b) in self.L:
            return self.L[(a, b)]
        return list(reversed(self.L[(b, a)]))

    def amostra(self, a, b):
        if (a, b) not in self.cache:
            self.cache[(a, b)] = N.amostrar(self.linha(a, b), 0.5)
        return self.cache[(a, b)]

    def comp(self, a, b):
        return self.amostra(a, b)[1]

    def ponto(self, onde):
        """(x, z, direção da trilha θ = atan2(dz, dx)) do lugar `onde`."""
        p = onde.split(":")
        if p[0] == "no":
            v = self.NOS[p[1]]
            return v[0], v[1], 0.0
        a, b, t = p[1], p[2], float(p[3])
        am, L = self.amostra(a, b)
        s = L * t
        k = min(range(len(am)), key=lambda i: abs(am[i][2] - s))
        k2 = min(k + 2, len(am) - 1)
        k1 = max(k - 2, 0)
        th = math.atan2(am[k2][1] - am[k1][1], am[k2][0] - am[k1][0])
        return am[k][0], am[k][1], th


def ritmo_para(L, alvo, largada, esperas=0.0):
    return L / (VEL_BASE * max(alvo - largada - esperas, 1.0))


def agenda(Ls, rota, ritmo, largada, postos):
    """F1: tempo em que o corredor passa por cada nó da rota (lista de (nó, t))."""
    t = largada
    pst = dict(postos)
    if rota[0] in pst and pst[rota[0]] is not None:
        t = max(t, pst.pop(rota[0]))
    out = [(rota[0], t)]
    for a, b in zip(rota[:-1], rota[1:]):
        t += Ls.comp(a, b) / (VEL_BASE * ritmo)
        if b in pst and pst[b] is not None:
            t = max(t, pst.pop(b))
        out.append((b, t))
    return out


def gerar(P, Mlab, sants, H, rng):
    NOS = P.NOS
    Ls = Linhas(Mlab, NOS)
    fichas = json.load(open(os.path.join(AQUI, "fichas.json"), encoding="utf-8"))
    cores = fichas["cores"]
    cores["corvos"] = "#6d6d6d"
    est = {}

    # ---------------- grafo
    nos = [{"id": k, "x": v[0], "z": v[1], "r": v[2], "papel": v[3]} for k, v in NOS.items()]
    arestas = []
    for a, b, w, op in P.ARESTAS:
        e = [a, b]
        arestas.append(e)
    comp_ar = {"%s-%s" % (a, b): round(Ls.comp(a, b), 1) for a, b, _, _ in P.ARESTAS}
    larg_ar = {"%s-%s" % (a, b): w for a, b, w, _ in P.ARESTAS}

    # ---------------- criaturas
    criaturas = []
    for cid, (tipo, n, onde, r, ex) in CRIATURAS.items():
        x, z, th = Ls.ponto(onde)
        c = {"id": cid, "tipo": tipo, "n": n, "x": round(x, 2), "z": round(z, 2), "r": r}
        if tipo == "cobra":
            pts = []
            for k in range(n):
                ang = th + (k - (n - 1) / 2) * 0.9
                d = 2.5 + 1.5 * k
                px, pz = x + math.cos(th) * (k - 1) * 3.0, z + math.sin(th) * (k - 1) * 3.0
                px += math.cos(th + math.pi / 2) * (1.2 if k % 2 else -1.2)
                pz += math.sin(th + math.pi / 2) * (1.2 if k % 2 else -1.2)
                pts.append([round(px, 2), round(pz, 2)])
            c["pontos"] = pts
        c.update(ex)
        if "patrulha" in ex:
            c["patrulhaNos"] = list(ex["patrulha"])
            c["patrulha"] = [[NOS[q][0], NOS[q][1]] for q in ex["patrulha"]]
        if ex.get("chefe"):
            c["arena"] = {"x": round(x, 2), "z": round(z, 2), "r": NOS[onde.split(":")[1]][2]}
        c["onde"] = onde
        criaturas.append(c)

    for mid, (onde, n_, olha, lugar, desvio) in MORTOS.items():
        x, z, _ = Ls.ponto(onde)
        ox, oz = NOS[olha][0], NOS[olha][1]
        criaturas.append({"id": mid, "tipo": "morto", "n": n_, "x": round(x, 2), "z": round(z, 2), "r": RAIO_POSTO,
                          "posto": {"x": round(x, 2), "z": round(z, 2), "yaw": round(math.atan2(ox - x, oz - z), 3)},
                          "raioCaca": RAIO_CACA, "lugar": lugar, "desvio": desvio, "onde": onde})

    # ---------------- perigos
    perigos = []
    for pid, (tipo, onde, ex) in PERIGOS.items():
        x, z, th = Ls.ponto(onde)
        h = {"id": pid, "tipo": tipo, "x": round(x, 2), "z": round(z, 2), "rot": round(th + math.pi / 2, 4)}
        if tipo == "pedras":
            # rolam de um lado da trilha para o outro, a partir da parede
            nx, nz = math.cos(th + math.pi / 2), math.sin(th + math.pi / 2)
            h["de"] = [round(x + nx * 9, 2), round(z + nz * 9, 2)]
            h["ate"] = [round(x - nx * 9, 2), round(z - nz * 9, 2)]
        if tipo == "tora":
            h["gatilho"] = [round(x - math.cos(th) * 3.5, 2), round(z - math.sin(th) * 3.5, 2)]
        if tipo == "aguaTroncos" and "saida" in ex:
            ex = dict(ex)
            sx, sz, _ = Ls.ponto("no:" + ex["saida"])
            ex["saida"] = [sx, sz]
        h.update(ex)
        h["onde"] = onde
        perigos.append(h)

    # ---------------- candidatos
    candidatos = []
    grupos = []
    n = 0
    for gid, (cla, papel, onde, modelos, rota, ritmo, largada) in GRUPOS.items():
        x, z, th = Ls.ponto(onde)
        membros = []
        for k, mod in enumerate(modelos):
            n += 1
            cid = "cd.%02d" % n
            membros.append(cid)
            ang = th + 2 * math.pi * k / len(modelos)
            px, pz = x + math.cos(ang) * 2.2, z + math.sin(ang) * 2.2
            c = {"id": cid, "modelo": mod, "clan": cla, "cor": cores[cla], "grupo": gid}
            if k in VETERANOS.get(gid, []):
                c["veterano"] = True
            if rota:
                c["rota"] = rota
                L = sum(Ls.comp(a, b) for a, b in zip(rota[:-1], rota[1:])) + Ls.comp("F", "G")
                if gid in ALVO_GRUPO:
                    alvo = ALVO_GRUPO[gid][k]
                    c["ritmo"] = round(ritmo_para(L, alvo, largada + k * 4), 4)
                else:
                    c["ritmo"] = round(ritmo * (1 - 0.03 * k), 4)
                c["largada"] = largada + k * 4
                if c["largada"] > 0:
                    c["rota"], sx, sz = nascer_longe(P, Ls, rota)
                    if sx is not None:
                        c["x"], c["z"] = round(sx + (k - 0.5) * 1.6, 2), round(sz, 2)
            else:
                c["x"], c["z"] = round(px, 2), round(pz, 2)
                c["yaw"] = round(math.atan2(x - px, z - pz), 3)
                entra, larg, ate, rit = ENTRADA[gid]
                q = onde.split(":")
                base = [q[1]] if q[0] == "no" else [q[1], q[2]]
                ida = base if entra == "posto" else caminho_grafo(P, Ls, "S", base[0]) + base[1:]
                volta = caminho_grafo(P, Ls, ida[-1], "F")
                c["rota"] = ida + volta[1:]
                c["ritmo"] = rit
                c["largada"] = larg + k * 3 if entra != "posto" else 0
                c["postos"] = [{"no": ida[-1], "x": c["x"], "z": c["z"], "ate": ate + k * 6}]
                if entra != "posto":
                    # B7: entra pela trilha, longe do portão (nasce fora da percepção de Haruki)
                    c["rota"], sx, sz = nascer_longe(P, Ls, c["rota"])
                    if sx is not None:
                        c["x"], c["z"] = round(sx + (k - 0.5) * 1.6, 2), round(sz, 2)
            candidatos.append(c)
        grupos.append({"id": gid, "clan": cla, "papel": papel, "membros": membros, "x": round(x, 2), "z": round(z, 2), "onde": onde})
    est["candidatos"] = n

    # ---------------- rivais
    rivais = []
    chegadas = []
    passagens = {}
    for ir, (rid, (rota, alvo, largada, postos, nota)) in enumerate(RIVAIS.items()):
        largada = max(largada, LARGADA_MIN + 5 * ir)
        # B7: nasce no primeiro nó da rota a > 20 m de Haruki, não no portão
        rota, nx_, nz_ = nascer_longe(P, Ls, rota)
        f = fichas["rivais"][rid]
        L = sum(Ls.comp(a, b) for a, b in zip(rota[:-1], rota[1:])) + Ls.comp("F", "G")
        # ritmo por bisseção (os postos esperam até `ate`)
        lo, hi = 0.2, 3.0
        for _ in range(60):
            mid = (lo + hi) / 2
            ag = agenda(Ls, rota + ["G"], mid, largada, postos)
            if ag[-1][1] > alvo:
                lo = mid
            else:
                hi = mid
        ritmo = round(hi, 4)
        ag = agenda(Ls, rota + ["G"], ritmo, largada, postos)
        passagens[rid] = ag
        r = {"id": rid, "nome": f["nome"], "modelo": f["modelo"], "clan": f["clan"], "cor": f["cor"], "rota": rota,
             "ritmo": ritmo, "largada": largada, "luta": f["luta"], "rendeSe": f["aoPerder"] == "rende",
             "aoPerder": f["aoPerder"], "solta": f.get("solta"), "comprimento": round(L, 1),
             "chegadaSemHaruki": round(ag[-1][1]), "nota": nota}
        if nx_ is not None:
            # espalhados na clareira do nó (não em fila no meio da trilha)
            ang = ir * 2.39996
            rr = min(P.NOS[rota[0]][2] * 0.6, 3.5)
            r["x"], r["z"] = round(nx_ + math.cos(ang) * rr, 2), round(nz_ + math.sin(ang) * rr, 2)
        if rid == "rv.gorou":
            r["escudo"] = True
        if rid == "rv.hotaru":
            r["bombas"] = True
        if postos:
            r["postos"] = [{"no": nn, "x": NOS[nn][0], "z": NOS[nn][1], "ate": ate} for nn, ate in postos]
        rivais.append(r)
    # mortes nos embates (sem Haruki)
    mortos = set()
    for e in EMBATES:
        perde = e["b"] if e["vence"] == "a" else [e["a"]]
        for p in perde:
            mortos.add(p)
    mortos_ids = set()
    for r in rivais:
        if r["id"] in mortos:
            r["chegadaSemHaruki"] = None
            mortos_ids.add(r["id"])
    for r in rivais:
        if r["chegadaSemHaruki"] is not None:
            chegadas.append((r["id"], r["chegadaSemHaruki"], "rival, rota %s" % rota_nome(P, r["rota"])))
    for c in candidatos:
        if c.get("ritmo") and c["grupo"] not in mortos:
            rota = c["rota"]
            ag = agenda(Ls, rota + ["G"], c["ritmo"], c["largada"], [(po["no"], po["ate"]) for po in c.get("postos", [])])
            c["chegadaSemHaruki"] = round(ag[-1][1])
            chegadas.append((c["id"], c["chegadaSemHaruki"], "candidato %s" % c["clan"]))
        elif c.get("ritmo"):
            c["chegadaSemHaruki"] = None
    chegadas.sort(key=lambda c: c[1])
    est["chegadas"] = chegadas
    # conferência: o rival (ou o grupo corredor) passa no nó do embate perto da hora
    for c in candidatos:
        if c.get("ritmo") and c["grupo"] not in passagens:
            passagens[c["grupo"]] = agenda(Ls, c["rota"] + ["G"], c["ritmo"], c["largada"], [(po["no"], po["ate"]) for po in c.get("postos", [])])
    # embates de corredor: a hora é a da chegada do último lado ao nó (+5 s), recalculada a cada geração
    for e in EMBATES:
        if e["id"] not in ("E1", "E2", "E3", "E4", "E5"):
            continue
        ts = []
        for lado in ([e["a"]] if isinstance(e["a"], str) else e["a"]) + e["b"]:
            if lado in passagens and lado not in ENTRADA:   # quem espera no posto já está lá
                tt = [t for nn, t in passagens[lado] if nn == e["no"]]
                if tt:
                    ts.append(tt[0])
        if ts:
            e["t"] = int(round(max(ts))) + 5
    confere = []
    for e in EMBATES:
        for lado in ([e["a"]] if isinstance(e["a"], str) else e["a"]) + e["b"]:
            if lado in passagens:
                ts = [t for nn, t in passagens[lado] if nn == e["no"]]
                if ts:
                    confere.append((e["id"], lado, round(min(ts, key=lambda t: abs(t - e["t"])))))
    est["embatesPassagem"] = confere

    # ---------------- pedras, enfeitiçadas, marcos, recompensas, zonas de névoa
    pedras = [{"id": s["id"], "no": s["no"], "x": s["x"], "z": s["z"], "r": 3} for s in sants]
    enf = []
    zonas = []
    for E in P.ENFEITICADAS:
        x, z, r, _ = NOS[E["no"]]
        sx, sz, sr, _ = NOS[E["saida"]]
        # sai na borda da clareira, virado para o meio
        pai = [b for a, b, _, _ in P.ARESTAS if a == E["no"]] + [a for a, b, _, _ in P.ARESTAS if b == E["no"]]
        enf.append({"id": E["id"], "entrada": {"x": x, "z": z, "r": 4}, "saida": {"x": sx, "z": sz, "yaw": 0.0},
                    "saidaNo": E["saida"], "pai": pai[0], "nevoa": {"r": 10, "cor": "#e8ecea", "semPassaros": True}})
        zonas.append({"id": "z.nevoa_" + E["id"], "tipo": "nevoa", "x": x, "z": z, "r": 12, "visao": 6, "enfeiticada": True})
    marcos = []
    if "T" in NOS:
        T = NOS["T"]
        marcos.append({"tipo": "arvoreMorta", "x": T[0] + 3, "z": T[1] + 4, "altura": P.ARVORE_MORTA_ALTURA})
    if "TO" in NOS:
        TO = NOS["TO"]
        marcos.append({"tipo": "toriiTorto", "x": TO[0], "z": TO[1], "yaw": P.TORII_YAW, "escala": P.TORII_ESCALA, "altura": 20, "inclina": 0.14})
    if not P.FATIA:
        marcos.append({"tipo": "cachoeira", "x": -118.8, "z": 38.5, "altura": 27})
    marcos.append({"tipo": "torreFinal", "id": "fim", "x": P.TORRE[0], "z": P.TORRE[1], "altura": 32, "provisoria": bool(P.FATIA)})
    recomp = []
    for k, (nid, item, q) in enumerate(RECOMPENSAS):
        x, z, r, _ = NOS[nid]
        ang = k * 2.1
        recomp.append({"id": "it.%s.%s" % (nid, item), "item": item, "qtd": q, "x": round(x + math.cos(ang) * r * 0.4, 2),
                       "z": round(z + math.sin(ang) * r * 0.4, 2), "no": nid})

    # ---------------- ritmo por rota (distância ao longo da rota de cada evento)
    eventos = []
    for c in criaturas:
        eventos.append((c["onde"], c["tipo"], c["id"], c["n"]))
    for h in perigos:
        eventos.append((h["onde"], h["tipo"], h["id"], 1))
    for g in grupos:
        if g["papel"] != "corredor":
            eventos.append((g["onde"], "candidato", g["id"], len(g["membros"])))
    rotas_est = {}
    for nome, rota in P.ROTAS.items():
        dist_no = {rota[0]: 0.0}
        acc = 0.0
        ar_s = {}
        for a, b in zip(rota[:-1], rota[1:]):
            ar_s[(a, b)] = (acc, Ls.comp(a, b), False)
            ar_s[(b, a)] = (acc, Ls.comp(a, b), True)
            acc += Ls.comp(a, b)
            dist_no[b] = acc
        lista = []
        for onde, tipo, eid, qt in eventos:
            p = onde.split(":")
            if p[0] == "no" and p[1] in dist_no:
                lista.append((dist_no[p[1]], tipo, eid, qt))
            elif p[0] == "ar" and (p[1], p[2]) in ar_s:
                s0, L, inv = ar_s[(p[1], p[2])]
                t = float(p[3])
                lista.append((s0 + L * (1 - t if inv else t), tipo, eid, qt))
        # rivais que esperam num posto da rota contam como encontro
        for r in rivais:
            for po in r.get("postos", []):
                if po["no"] in dist_no:
                    lista.append((dist_no[po["no"]], "rival", r["id"], 1))
        lista.sort()
        # junta eventos a menos de 12 m (um encontro só)
        blocos = []
        for ev in lista:
            if blocos and ev[0] - blocos[-1][0] < JUNTA:
                blocos[-1][1].append(ev)
            else:
                blocos.append([ev[0], [ev]])
        pos = [b[0] for b in blocos]
        gaps = [b - a for a, b in zip([0.0] + pos[:-1], pos)]
        soss = [(a, b) for a, b in zip([0.0] + pos[:-1], pos) if b - a >= 100]
        # tempo do jogador médio (F5): andar + lutas da rota + lutas dos ramos laterais visitados + mortes
        def t_ev(tipo, qt, eid=""):
            if eid in T_LUTA_ID:
                return T_LUTA_ID[eid]
            if tipo in ("lobo", "cobra", "aranha", "candidato", "morto"):
                return T_LUTA[tipo] * qt
            return T_LUTA.get(tipo, 10)
        t_luta = sum(t_ev(e[1], e[3], e[2]) for _, evs in blocos for e in evs)
        rset = set(rota)
        laterais = []
        for k, v in NOS.items():
            if v[3] not in ("beco", "nevoa"):
                continue
            # o ramo sai de um nó da rota (direto ou por um passo intermediário)
            viz = [b for a, b, _, _ in P.ARESTAS if a == k] + [a for a, b, _, _ in P.ARESTAS if b == k]
            ok = any(x in rset for x in viz) or any(
                y in rset for x in viz for y in ([b for a, b, _, _ in P.ARESTAS if a == x] + [a for a, b, _, _ in P.ARESTAS if b == x]))
            if ok:
                laterais.append(k)
        t_lat = 0.0
        for onde, tipo, eid, qt in eventos:
            p = onde.split(":")
            alvo = [p[1]] if p[0] == "no" else [p[1], p[2]]
            if any(a in laterais for a in alvo):
                t_lat += t_ev(tipo, qt)
        t_lat *= VISITA_BECOS
        t_anda = acc / V_EXPLORAR * (1 + EXTRA_EXPLORAR)
        t_morte = T_MORTE * N_MORTES
        t_repoe = REPOE * sum(t_ev(e[1], e[3]) for _, evs in blocos for e in evs if e[1] in ("lobo", "cobra", "aranha"))
        # encontros com corredores (rivais e candidatos que correm): Haruki avança na rota em ritmo
        # constante até a torre; um corredor que passa no mesmo nó a ±JANELA s vira luta (P_DUELO)
        t_base = t_anda + t_luta + t_lat + t_morte + t_repoe
        ja = {r["id"] for r in rivais for po in r.get("postos", []) if po["no"] in dist_no}   # já contados como evento
        corr = [(r["id"], passagens[r["id"]]) for r in rivais if r["id"] not in mortos_ids and r["id"] not in ja]
        for _ in range(3):
            vistos = []
            for rid, ag in corr:
                ant = None
                for nn, tr in ag:
                    if nn not in dist_no or dist_no[nn] < 60 or nn in ("F", "G"):
                        continue
                    dif = t_base * dist_no[nn] / acc - tr
                    # Haruki alcança o corredor (troca de sinal) ou chegam juntos ao nó
                    if abs(dif) <= JANELA_ENCONTRO or (ant is not None and (ant < 0) != (dif < 0)):
                        vistos.append((rid, nn, round(t_base * dist_no[nn] / acc), round(tr)))
                        break
                    ant = dif
            t_duelos = P_DUELO * T_LUTA["rival"] * len(vistos)
            t_base = t_anda + t_luta + t_lat + t_morte + t_repoe + t_duelos
        rotas_est[nome] = {
            "comp": round(acc, 1), "n": len(blocos), "gapMin": round(min(gaps), 1), "gapMax": round(max(gaps), 1),
            "gapMedia": round(acc / max(len(blocos), 1), 1), "sossego": [(round(a), round(b)) for a, b in soss],
            "eventos": [(round(b[0]), "+".join(sorted({e[1] for e in b[1]})), ",".join(e[2] for e in b[1])) for b in blocos],
            "tAndar": round(t_anda), "tLuta": round(t_luta), "tLaterais": round(t_lat), "laterais": laterais,
            "tMortes": round(t_morte), "tRepoe": round(t_repoe), "tDuelos": round(t_duelos), "corredoresVistos": vistos,
            "tTotal": round(t_base), "nos": {k: round(v) for k, v in dist_no.items()},
        }
    est["rotas"] = rotas_est

    M = {
        "id": "m1.fatia" if P.FATIA else "m1.prova", "versao": 2,
        "canon": "Provisório", "regiao": "mata_fatia" if P.FATIA else "mata_sem_volta", "vagas": 6, "semPressa": True,
        "nome": "A Mata Sem Volta",
        # fatia do celular (plano-fatia-jogavel.md): só até a Pedra 2, só estas zonas; a cena e a sim leem
        # o arquivo inteiro como uma missão comum (data/missoes/m1_fatia.json, região data/mata_fatia)
        **({"fatia": {"ate": "pd2", "zonas": ["orlaBambu", "mataVelha"], "de": "m1.prova"}} if P.FATIA else {}),
        "cartoes": {"titulo": "A Mata Sem Volta", "linha": "Chegue vivo à torre.", "resultado": "chegouVivo", "registro": "ordemDeChegada"},
        "velBase": VEL_BASE,
        "inicio": {"x": NOS["S"][0], "z": NOS["S"][1] - 4, "yaw": 0},
        "fim": {"id": "fim", "nome": "Torre Final", "x": P.TORRE[0], "z": P.TORRE[1], "r": 6.5, "yaw": 0.0, "no": "G"},
        "pedras": pedras,
        "grafo": {"nos": nos, "arestas": arestas, "comprimento": comp_ar, "largura": larg_ar, "rotas": P.ROTAS},
        "enfeiticadas": enf,
        "marcosAltos": marcos,
        "rivais": rivais,
        "candidatos": candidatos,
        "grupos": grupos,
        "criaturas": criaturas,
        "perigos": perigos,
        "zonas": zonas,
        "embates": EMBATES,
        "recompensas": recomp,
        "regras": {
            "vivoSeAproxima": 30,
            "semPressa": True,
            "morteHaruki": {"volta": "ultimaPedra", "vidaCheia": True, "mortosFicam": True,
                            "criaturasVoltam": CRIATURAS_VOLTAM},
            "desempenho": DESEMPENHO,
            "rende": [r["id"] for r in rivais if r["aoPerder"] == "rende"],
            "foge": [r["id"] for r in rivais if r["aoPerder"] == "foge"],
            "pedra": {"cura": True, "naoRepoeInimigosPerto": 30},
            "enfeiticada": {"fade": 1.2, "semTexto": True},
        },
        "ritmoMissao": {
            "vExplorar": V_EXPLORAR, "extraExplorar": EXTRA_EXPLORAR, "visitaBecos": VISITA_BECOS, "tLuta": T_LUTA,
            "tMorte": T_MORTE, "nMortes": N_MORTES, "repoe": REPOE,
            "janelaEncontro": JANELA_ENCONTRO, "pDuelo": P_DUELO, "junta": JUNTA,
            "rotas": {k: {kk: v[kk] for kk in ("comp", "n", "gapMedia", "sossego", "tAndar", "tLuta", "tLaterais", "tRepoe", "tDuelos", "tMortes", "tTotal")} for k, v in rotas_est.items()},
            "chegadas": [{"id": c[0], "t": c[1]} for c in chegadas],
        },
    }
    return M, est


def rota_nome(P, rota):
    s = set(rota)
    melhor = max(P.ROTAS, key=lambda k: len(s & set(P.ROTAS[k])))
    return melhor
