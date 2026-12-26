"""Recorta as pecas das pranchas de seis (B, C, P e T) com fundo transparente.
Uso: python3 tools/trajes/recorta.py <pasta com B.png C.png P.png P2.png ...> [codigo ...]
Sai em docs/catalogo/pecas/<codigo>.png (tamanho original) e assets/ui/catalogo/<id>.webp.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
IDS = {"B": ["punhos_cais", "bracais_caca", "ataduras_luta", "luvas_vulto", "punhos_volga", "mangas_garca"],
       "C": ["no_marinheiro", "cinto_caca", "faixa_luta", "cinto_vulto", "tranca_volga", "mar_seda"],
       "P": ["mare_baixa", "trilha", "arena", "passo_noturno", "caminho_volga", "asa_garca"],
       "P2": ["companhia_livre", "corte_vinho", "vento_sul", "areia_indigo", "telhados", "praca_festa"],
       "P3": ["caminho_sol", "estocada", "jardim_bambu", "pele_serpente", "fio_ametista", "serra_cinzas"],
       "S": ["corda_cais", "botas_trilha", "sola_treino", "passo_vulto", "sapatilhas_rus", "ondas_seda"],
       "H": ["lenco_cais", "pluma_bosque", "faixa_brasa", "capuz_vulto", "gorro_volga", "bambu_garca"],
       "M": ["bruma_cais", "folha_seca", "meia_capa", "voo_noturno", "bosque_volga", "garca_luar"],
       "T": ["brisa_cais", "batedor", "punho_brasa", "vulto", "linho_volga", "garca_azul"]}
ROWS = {"B": [(62, 472), (541, 946)], "C": [(62, 452), (541, 942)], "P": [(60, 456), (532, 942)], "T": [(62, 472), (541, 950)],
        "P2": [(60, 462), (532, 945)], "P3": [(60, 462), (532, 945)], "S": [(62, 474), (541, 945)], "H": [(62, 474), (541, 950)], "M": [(62, 474), (541, 958)]}
COLS = [(28, 515), (515, 1019), (1019, 1510)]
WIDE = {"H02": (520, 985), "H03": (1000, 1524), "H06": (995, 1524), "S01": (28, 540), "S02": (532, 1019)}


# creme sobre papel creme: contorno a mao, em pontos da prancha
HAND = {
    "T01": [[(450, 40), (540, 45), (640, 55), (745, 45), (790, 65), (815, 105), (880, 130), (965, 185), (1000, 235), (1035, 320), (1058, 420), (1090, 455), (1085, 490), (1120, 510), (1125, 550), (1095, 605), (1040, 650), (960, 693), (925, 690), (890, 655), (888, 690), (878, 740), (905, 790), (910, 850), (895, 890), (920, 960), (940, 1020), (968, 1110), (935, 1135), (800, 1180), (700, 1198), (580, 1207), (480, 1180), (330, 1172), (265, 1150), (245, 1090), (250, 1010), (295, 880), (270, 830), (275, 790), (320, 710), (295, 650), (265, 690), (225, 700), (150, 680), (75, 640), (30, 575), (38, 490), (80, 470), (78, 420), (110, 365), (125, 310), (165, 235), (205, 190), (290, 135), (400, 95), (425, 50)]],
    "T05": [[(510, 30), (600, 28), (700, 38), (790, 42), (815, 75), (845, 115), (920, 145), (1005, 190), (1030, 235), (1070, 350), (1110, 450), (1160, 560), (1185, 650), (1170, 735), (1183, 810), (1130, 855), (1030, 882), (1005, 870), (975, 795), (940, 760), (915, 710), (915, 800), (930, 870), (945, 930), (970, 1030), (995, 1130), (930, 1160), (830, 1180), (680, 1192), (500, 1185), (380, 1165), (262, 1132), (280, 1060), (310, 960), (325, 860), (330, 800), (355, 730), (335, 640), (315, 690), (290, 750), (240, 785), (205, 865), (150, 855), (60, 820), (28, 790), (45, 725), (28, 660), (40, 600), (90, 470), (130, 350), (180, 260), (250, 185), (340, 140), (450, 95), (490, 50)]],
    "B05": [[(60, 200), (120, 170), (240, 150), (380, 160), (460, 185), (505, 220), (510, 260), (505, 315), (540, 335), (545, 380), (520, 415), (495, 420), (495, 500), (512, 520), (508, 545), (497, 555), (497, 650), (460, 665), (380, 675), (250, 678), (120, 665), (50, 640), (25, 610), (30, 530), (40, 400), (50, 280)],
            [(470, 50), (560, 22), (660, 15), (780, 35), (850, 65), (855, 110), (845, 165), (885, 200), (885, 235), (850, 268), (845, 330), (858, 345), (850, 370), (840, 380), (838, 470), (810, 485), (740, 495), (620, 500), (500, 480), (500, 420), (520, 400), (545, 360), (520, 325), (505, 315), (510, 230), (450, 180), (445, 150), (455, 90)]]}
HAND["M01"] = [[(232, 78), (245, 72), (355, 72), (362, 80), (362, 95), (385, 105), (420, 130), (435, 160), (450, 185), (476, 212), (470, 262), (440, 275), (400, 268), (380, 300), (340, 345), (300, 390), (275, 420), (260, 452), (245, 430), (235, 395), (215, 365), (200, 325), (175, 325), (170, 290), (150, 275), (130, 235), (105, 262), (76, 278), (80, 240), (92, 222), (78, 205), (90, 196), (120, 178), (160, 130), (205, 108), (225, 95)]]
HAND["M05"] = [[(728, 552), (765, 547), (802, 552), (808, 572), (855, 592), (877, 638), (905, 710), (945, 795), (962, 838), (976, 872), (940, 898), (925, 910), (860, 925), (820, 930), (745, 934), (700, 926), (620, 920), (580, 905), (545, 880), (562, 840), (580, 800), (620, 712), (653, 638), (672, 595), (720, 572)]]
HAND["P15+"] = [[(1267, 408), (1300, 405), (1390, 386), (1399, 418), (1350, 436), (1300, 441), (1268, 438)]]
HAND["H06+"] = [[(1270, 645), (1310, 650), (1390, 640), (1420, 740), (1270, 745)]]
ZOOM = {"M01": (1, 0, 0), "M05": (1, 0, 0), "P15+": (1, 0, 0), "H06+": (1, 0, 0), "T01": (3, 90, 60), "T05": (3, 560, 540), "B05": (2, 540, 560)}


def by_hand(code, x0, y0, size):
    k, ox, oy = ZOOM[code]
    m = Image.new("L", size)
    for p in HAND[code]:
        ImageDraw.Draw(m).polygon([(x / k + ox - x0, y / k + oy - y0) for x, y in p], fill=255)
    return np.asarray(m) > 0


def cut(a, soft):
    h, w = a.shape[:2]
    yy, xx = np.mgrid[:h, :w]
    m = np.zeros((h, w), bool)
    m[:14] = m[:, :10] = m[:, -10:] = True
    base = np.median(a[m], 0)
    m &= np.abs(a - base).max(2) < 16
    A = np.c_[np.ones(m.sum()), xx[m], yy[m]]
    B = np.stack([np.tensordot(np.linalg.lstsq(A, a[..., c][m], rcond=None)[0], np.stack([np.ones((h, w)), xx, yy]), 1) for c in range(3)], 2)
    # sombra no chao = o papel mais escuro, com a mesma cor: compara a cor sem o brilho
    k = (a * B).sum(2) / (B * B).sum(2)
    hue = np.abs(a - B * k[..., None]).max(2)
    edge = nd.gaussian_gradient_magnitude(a.mean(2), 1.0)
    paper = (np.abs(k - 1) < 0.035) & (hue < 9)
    shade = (k < 1.0) & (k > 0.42) & (hue < 12) & (edge < soft)
    free = paper | shade
    lab, _ = nd.label(nd.binary_opening(free, iterations=1))
    rim = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    out = np.isin(lab, rim[rim > 0])
    # buracos com papel no meio (cinto, entre as pernas)
    big = np.bincount(lab.ravel())
    for i in np.where(big > 500)[0]:
        if i and np.median(k[lab == i]) > 0.86:
            out |= lab == i
    fig = nd.binary_opening(~out, iterations=2)
    lab, n = nd.label(fig)
    size = np.bincount(lab.ravel())
    size[0] = 0
    fig = np.isin(lab, np.where(size > max(900, size.max() * 0.06))[0])
    holes = nd.binary_fill_holes(fig) & ~fig
    lab, n = nd.label(holes)
    size = np.bincount(lab.ravel())
    size[0] = 10 ** 9
    return fig | (size[lab] < 500)


def main():
    src = sys.argv[1]
    os.makedirs(os.path.join(REPO, "docs/catalogo/pecas"), exist_ok=True)
    for s, ids in IDS.items():
        im = Image.open(os.path.join(src, s + ".png")).convert("RGB")
        for i, id_ in enumerate(ids):
            code = "%s%02d" % (s[0], i + 1 + 6 * (int(s[1:] or 1) - 1))
            (x0, x1), (y0, y1) = WIDE.get(code, COLS[i % 3]), ROWS[s][i // 3]
            c = im.crop((x0, y0, x1, y1))
            if len(sys.argv) > 2 and code not in sys.argv[2:]:
                continue
            m = by_hand(code, x0, y0, c.size) if code in HAND else cut(np.asarray(c).astype(float), 9.0)
            if code + "+" in HAND:
                m = m | by_hand(code + "+", x0, y0, c.size)
            al = Image.fromarray((m * 255).astype("uint8")).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
            c.putalpha(al)
            c.save(os.path.join(REPO, "docs/catalogo/pecas/%s.png" % code))
            t = c.crop(al.getbbox())
            t.thumbnail((420, 420), Image.LANCZOS)
            t.save(os.path.join(REPO, "assets/ui/catalogo/%s.webp" % id_), quality=88)


main()
