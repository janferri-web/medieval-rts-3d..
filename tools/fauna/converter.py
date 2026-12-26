"""Traz os animais do Tripo para o esqueleto do jogo.

Uso: python3 -I tools/fauna/converter.py <pasta com especie.glb> <saida> [especies...]
- endireita a cabeca, escala para a medida do bicho e refaz as juntas das patas
  onde a perna dobra de verdade (cotovelo, punho, joelho, jarrete);
- junta os ossos do Tripo nos nossos (BeastRig calcula todo o movimento) e
  separa as orelhas;
- grava cor e relevo em 1024 (512 nos pequenos) e o corco branco.
No fim mostra as medidas que entram em BeastRig.SHAPE.
"""
import io, json, os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "cavalos"))
from esculpir import Body
from preparar import read, acc, image

# len = comprimento final (m). ear = altura da base, meia largura minima, z minimo, altura maxima
KIND = {
    "lince": {"scale": 1.08, "yaw": 7, "ear": (.755, .028, .34, 2)},
    "lobo": {"scale": 1.58, "yaw": 25, "ear": (.515, .018, .37, 2)},
    "ursa": {"scale": 2.15, "yaw": -37, "ear": (.405, .045, .22, 2)},
    "javali": {"scale": 1.58, "ear": (.515, .058, .22, 2)},
    "corco": {"scale": 1.26, "ear": (.745, .042, .22, .845)},
    "raposa": {"scale": 0.95, "ear": (.545, .018, .33, 2)},
    "lebre": {"scale": 0.56},
    "perdiz": {"scale": 0.42},
    "vibora": {"scale": 0.68},
}


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rot(axis, a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]) if axis == "y" else np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


class Beast:
    def __init__(self, path):
        g, d = read(path); self.name = os.path.basename(path)[:-4]
        p = g["meshes"][0]["primitives"][0]; a = p["attributes"]
        self.P = acc(g, d, a["POSITION"]).astype(float); self.N = acc(g, d, a["NORMAL"]).astype(float)
        self.UV = acc(g, d, a["TEXCOORD_0"]).astype(float); self.T = acc(g, d, p["indices"]).reshape(-1, 3).astype(int)
        J = acc(g, d, a["JOINTS_0"]).astype(int); W = acc(g, d, a["WEIGHTS_0"]).astype(float)
        s = g["skins"][0]; self.names = [g["nodes"][k]["name"] for k in s["joints"]]
        inv = acc(g, d, s["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        self.at = {n: np.linalg.inv(m)[:3, 3] for n, m in zip(self.names, inv.astype(float))}
        self.w = np.zeros((len(self.P), len(self.names)))
        np.add.at(self.w, (np.arange(len(J))[:, None], J), W); self.w /= self.w.sum(1, keepdims=True)
        m = g["materials"][0]; tex = lambda t: image(g, d, g["textures"][t["index"]]["source"]).convert("RGB")
        self.color = tex(m["pbrMetallicRoughness"]["baseColorTexture"]); self.normal = tex(m["normalTexture"])

    def sum(self, *keys):
        return sum((self.w[:, i] for i, n in enumerate(self.names) if any(k in n for k in keys)), np.zeros(len(self.P)))

    def turn(self, R, at, w, joints=()):
        """Gira em volta de um ponto, com peso por vertice; as juntas vao junto."""
        q = (self.P - at) @ R.T + at
        self.P += (q - self.P) * w[:, None]
        self.N += (self.N @ R.T - self.N) * w[:, None]; self.N /= np.linalg.norm(self.N, axis=1, keepdims=True) + 1e-9
        for j in joints:
            self.at[j] = R @ (self.at[j] - at) + at


def straight(b, yaw):
    """Corpo no meio e focinho para a frente. yaw = graus dados a olho (juba e pescoco grosso enganam a conta)."""
    line = [b.at[k] for k in ("Pelvis", "Spine", "Chest", "Neck")]
    off = np.interp(b.P[:, 2], [q[2] for q in line], [q[0] for q in line])
    b.P[:, 0] -= off
    dx = np.interp([b.at[n][2] for n in b.names], [q[2] for q in line], [q[0] for q in line])
    for n, x in zip(b.names, dx): b.at[n] = b.at[n] - [x, 0, 0]
    ears = [n for n in b.names if n.startswith("Ear")]
    hd = b.sum("Head", "Ear"); nk = np.clip(b.sum("Neck") + hd, 0, 1)
    a = b.at["Head"] - b.at["Neck"]
    b.turn(rot("y", -np.arctan2(a[0], a[2])), b.at["Neck"], nk, ["Head"] + ears)
    # a cabeca esta reta quando o lado esquerdo e o espelho do direito
    x = b.at["Head"].copy(); Q = b.P[hd > .9] - x; Q = Q[:: max(1, len(Q) // 1500)]; best = (9, 0, 0)
    for grid in (np.arange(-60, 61, 5), np.arange(-4, 5, 1)):
        base = best[1]
        for deg in base + grid:
            q = Q @ rot("y", np.radians(deg)).T; tree = cKDTree(q); c0 = (np.percentile(q[:, 0], 2) + np.percentile(q[:, 0], 98)) / 2
            for c in c0 + np.arange(-.02, .021, .005):
                e = np.mean(np.minimum(tree.query(q * [-1, 1, 1] + [2 * c, 0, 0])[0], .05))
                if e < best[0]: best = (e, deg, c)
    if yaw is not None:
        best = (0, yaw, 0)
    ang = np.radians(best[1]); print("   %s: cabeca virada %d graus, fora do meio %.3f (erro %.4f)" % (b.name, best[1], best[2], best[0]))
    b.turn(rot("y", ang), x, hd, ears); b.turn(rot("y", ang * .35), x, nk - hd)
    b.P[:, 0] -= best[2] * hd


def leg(b, key, side, hare):
    """Juntas de uma perna no meio da carne: quadril, joelho, jarrete e sola."""
    s = 1 if side == "L" else -1; fore = key == "F"
    w = b.sum(("Front_%s_" if fore else "Hind_%s_") % side)
    top = b.at[("Front_%s_Shoulder" if fore else "Hind_%s_Hip") % side].copy()
    H = top[1]; m = (w > .6) & (b.P[:, 0] * s > -.005); P = b.P[m]

    def cut(y, h=.045):
        q = P[np.abs(P[:, 1] - y) < h * H]
        z0, z1 = np.percentile(q[:, 2], [4, 96]); x0, x1 = np.percentile(q[:, 0], [4, 96])
        return (x0 + x1) / 2, z0, z1
    sole = P[P[:, 1] < .03]; tip = np.array([np.median(sole[:, 0]), 0, (np.percentile(sole[:, 2], 5) + np.percentile(sole[:, 2], 95)) / 2])
    if fore:
        x, z0, z1 = cut(.27 * H); foot = np.array([x, .27 * H, (z0 + z1) / 2])
        y = .60 * H; x, z0, z1 = cut(y); z = min((z0 + z1) / 2, (foot[2] + top[2]) / 2 - .035 * H)
        mid = np.array([x, y, max(z, z0 + .2 * (z1 - z0))])
    else:
        band = P[(P[:, 1] > (.02 if hare else .24) * H) & (P[:, 1] < (.3 if hare else .48) * H)]
        y = np.median(band[np.argsort(band[:, 2])[:max(6, len(band) // 40)]][:, 1]); x, z0, z1 = cut(y)
        foot = np.array([x, y, z0 + min(.35 * (z1 - z0), .06 * H)])
        # coxa e canela do mesmo tamanho: com a canela maior, o joelho subia pelas costas na corrida
        def knee(r):
            x, z0, z1 = cut(r * H); z = z0 + (.84 if hare else .68) * (z1 - z0)
            return np.array([x, r * H, max(z, foot[2] + (top[2] - foot[2]) * (r * H - foot[1]) / (top[1] - foot[1]) + .12 * H)])
        for r, up in [(.68, 1), (.65, 1), (.62, 1), (.62, 1.05), (.6, 1.1), (.57, 1.12), (.54, 1.15), (.5, 1.18), (.46, 1.2), (.42, 1.22)]:
            top[1] = up * H; mid = knee(r)
            if np.linalg.norm(mid - top) >= .97 * np.linalg.norm(mid - foot): break
        print("   joelho %.2f quadril %.2f  coxa %.2f canela %.2f" % (r, up, np.linalg.norm(mid - top), np.linalg.norm(mid - foot)))
    top[0] = (top[0] + mid[0]) / 2
    return [top, mid, foot], tip, w


def split(P, q, tip, w, H):
    """Reparte a perna entre coxa, canela e pe, com dobra macia em cada junta."""
    out = [w.copy()]
    for a, j, c, soft in ((q[0], q[1], q[2], .085), (q[1], q[2], tip, .05)):
        d = (j - a) / np.linalg.norm(j - a) + (c - j) / np.linalg.norm(c - j); d /= np.linalg.norm(d)
        k = step(-soft * H, soft * H, (P - j) @ d)
        out.append(out[-1] * k); out[-2] = out[-2] - out[-1]
    return out


def claim(b, legs):
    """A pele de dentro da perna vinha presa ao quadril ou a cauda: e da perna."""
    out = {}
    for n, (q, tip, w) in legs.items():
        H = q[0][1]; line = [q[0], q[1], q[2], tip]; d = np.full(len(b.P), 9.)
        for a, c in zip(line, line[1:]):
            t = np.clip((b.P - a) @ (c - a) / ((c - a) @ (c - a)), 0, 1); d = np.minimum(d, np.linalg.norm(b.P - a - t[:, None] * (c - a), axis=1))
        side = step(-.004, .012, b.P[:, 0] * (1 if n[1] == "L" else -1))
        near = (1 - step(.13 * H, .24 * H, d)) * (1 - step(.50 * H, .68 * H, b.P[:, 1])) * side * (b.sum("Tail") < .6)
        out[n] = np.maximum(w * np.maximum(side, .0), near)
    return out


def smooth(b, W, times=5):
    """Alisa os pesos pela malha (pontos repetidos na costura contam como um)."""
    _, k = np.unique(b.P.round(5), axis=0, return_inverse=True); k = k.ravel(); n = k.max() + 1
    e = k[np.concatenate([b.T[:, [0, 1]], b.T[:, [1, 2]], b.T[:, [2, 0]]])]; e = np.unique(np.sort(e, 1), axis=0); e = e[e[:, 0] != e[:, 1]]
    A = csr_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)); deg = np.maximum(np.asarray(A.sum(1)), 1)
    V = np.zeros((n, W.shape[1])); np.add.at(V, k, W); V /= np.bincount(k)[:, None]
    for _ in range(times): V = V * .5 + (A @ V) / deg * .5
    return V[k]


def pack(b, names, cols):
    W = np.stack([cols[n] for n in names], 1); W = np.clip(W, 0, None)
    if len(names) == 20: W = smooth(b, W)
    J = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, J, 1); w /= w.sum(1, keepdims=True)
    J[w < 1e-4] = 0; w[w < 1e-4] = 0
    return J, w


def quad(b, k, name):
    straight(b, k.get("yaw"))
    c = {}; body = Body(); at = b.at; hare = name == "lebre"
    legs = {f + s: leg(b, f, s, hare) for f in "FH" for s in "LR"}
    for f in "FH":  # os dois lados iguais
        l, r = legs[f + "L"], legs[f + "R"]
        for i in range(3):
            m = (l[0][i] + r[0][i] * [-1, 1, 1]) / 2; l[0][i] = m; r[0][i] = m * [-1, 1, 1]
    spine = b.sum("Spine"); c["Root"] = b.sum("Pelvis") + b.sum("Root") + spine * .5; c["Chest"] = spine * .5 + b.sum("Chest")
    c["Neck"] = b.sum("Neck"); hd = b.sum("Head"); c["Tail1"] = b.w[:, b.names.index("Tail")]; c["Tail2"] = b.sum("TailTip")
    body.bone("Root", None, at["Pelvis"]); body.bone("Chest", "Root", (at["Spine"] + at["Chest"]) / 2)
    body.bone("Neck", "Chest", at["Neck"]); body.bone("Head", "Neck", at["Head"])
    body.bone("Tail1", "Root", at["Tail"]); body.bone("Tail2", "Tail1", at["TailTip"])
    for s, sg in (("L", 1), ("R", -1)):
        if hare:
            e = b.sum("Ear_" + s); base = at["Ear_" + s]
        else:
            y, x, z, yt = k["ear"]
            e = hd * step(y - .012, y + .03, b.P[:, 1]) * step(x * .6, x * 1.4, b.P[:, 0] * sg) * (b.P[:, 2] > z) * (b.P[:, 1] < yt)
            m = e > .3; base = b.P[m & (b.P[:, 1] < y + .04)].mean(0); base[1] = y; hd = hd - e
        c["Ear" + s] = e; body.bone("Ear" + s, "Head", base)
    c["Head"] = hd
    toes = []; own = claim(b, legs)
    total = sum(own.values()); own = {n: w / np.maximum(total, 1) for n, w in own.items()}; total = np.minimum(total, 1)
    rest = sum(c.values()); keep = (1 - total) / np.maximum(rest, 1e-6)
    lost = rest < 1e-3; c = {n: x * keep for n, x in c.items()}; c["Root"] = c["Root"] + lost * (1 - total)
    for f in "FH":
        for s in "LR":
            q, tip, w = legs[f + s]; n = f + s; w = own[n]
            for i, x in enumerate(split(b.P, q, tip, w, q[0][1])): c[n + "_" + "ULF"[i]] = x
            body.bone(n + "_U", "Chest" if f == "F" else "Root", q[0]); body.bone(n + "_L", n + "_U", q[1]); body.bone(n + "_F", n + "_L", q[2])
        toes.append((legs[f + "L"][1][2] + legs[f + "R"][1][2]) / 2 - legs[f + "L"][0][2][2])
    return body, c, toes


def bird(b):
    """Corpo deitado para a frente; asas abertas com as penas para tras."""
    at = b.at; c = {}; body = Body(); hip = at["Pelvis"].copy()
    wing = {s: b.sum("Wing_%s_" % s) for s in "LR"}; legs = b.sum("Leg_"); hd = b.sum("Head"); nk = b.sum("Neck")
    p = np.radians(38)
    js = [n for n in b.names if not n.startswith(("Leg", "Root", "Pelvis"))]
    b.turn(rot("x", p), hip, 1 - legs, js)
    b.turn(rot("x", -p * .55), at["Neck"].copy(), nk + hd, ["Head"]); b.turn(rot("x", -p * .45), at["Head"].copy(), hd)
    for s in "LR":
        b.turn(rot("x", np.radians(42)), at["Wing_%s_Shoulder" % s].copy(), wing[s], [n for n in b.names if n.startswith("Wing_%s_" % s)])
    c["Root"] = b.sum("Pelvis", "Spine", "Chest", "Root"); c["Neck"] = nk; c["Head"] = hd; c["Tail1"] = b.sum("Tail")
    body.bone("Root", None, hip); body.bone("Neck", "Root", at["Neck"]); body.bone("Head", "Neck", at["Head"]); body.bone("Tail1", "Root", at["Tail"])
    for s in "LR":
        fa = b.sum("Wing_%s_Forearm" % s); c["Tip" + s] = b.sum("Wing_%s_Tip" % s) + fa * .5; c["Wing" + s] = wing[s] - c["Tip" + s]
        body.bone("Wing" + s, "Root", at["Wing_%s_Shoulder" % s]); body.bone("Tip" + s, "Wing" + s, at["Wing_%s_Forearm" % s])
        n = "H" + s; c[n + "_U"] = b.sum("Leg_%s_Hip" % s, "Leg_%s_Upper" % s); c[n + "_L"] = b.sum("Leg_%s_" % s) - c[n + "_U"]
        body.bone(n + "_U", "Root", at["Leg_%s_Hip" % s]); body.bone(n + "_L", n + "_U", at["Leg_%s_Lower" % s])
    return body, c, []


def snake(b):
    P = b.P; z1 = P[:, 2].max(); L = z1 - P[:, 2].min(); neck = z1 - .125 * L; gap = (L - .125 * L) / 15.6
    body = Body(); c = {}; y = .045; js = [neck - gap * i for i in range(1, 16)]
    body.bone("Root", None, (0, y, neck))
    for i, z in enumerate(js): body.bone("S%d" % (i + 1), "Root" if i == 0 else "S%d" % i, (0, y, z))
    body.bone("Head", "Root", (0, y, neck))
    P[:, 2] += 0
    hd = step(neck - gap * .5, neck + gap * .5, P[:, 2]); c["Head"] = hd; rest = 1 - hd; c["Root"] = np.zeros(len(P))
    prev = rest
    for i, z in enumerate(js):
        k = prev if i == 14 else prev * step(js[i + 1] - gap * .5, js[i + 1] + gap * .5, P[:, 2])
        c["S%d" % (i + 1)] = k; prev = prev - k
    move = np.array([0, 0, .10 / KIND["vibora"]["scale"] - neck])  # a cabeca comeca 10 cm a frente do meio
    b.P += move; body.bones = [(n, p, a + move) for n, p, a in body.bones]
    return body, c, []


def pale(im, b, ear):
    """Corco de marfim, com uma orelha escura."""
    a = np.asarray(im).astype(float) / 255; g = a @ [.3, .59, .11]; low = np.asarray(im.convert("L").filter(ImageFilter.GaussianBlur(24))).astype(float) / 255
    keep = step(.10, .22, g)  # focinho, olhos e cascos continuam escuros
    lum = np.clip(.80 + (g - low) * .9 + (low - .4) * .22, .3, .97)
    ivory = lum[..., None] * [1, .965, .895]
    out = a * .8 * (1 - keep[..., None]) + ivory * keep[..., None]
    n = im.size[0]; mask = Image.new("L", im.size); from PIL import ImageDraw
    d = ImageDraw.Draw(mask)
    for t in b.T[(ear[b.T] > .4).all(1)]: d.polygon([tuple(x) for x in b.UV[t] * n], fill=255)
    m = np.asarray(mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(2))).astype(float)[..., None] / 255
    out = out * (1 - m) + out * [.34, .28, .24] * m
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype("u1"))


def main():
    src, dst = sys.argv[1:3]
    for name in sys.argv[3:] or KIND:
        k = KIND[name]; b = Beast(os.path.join(src, name + ".glb"))
        toes = []
        body, c, toes = snake(b) if name == "vibora" else bird(b) if name == "perdiz" else quad(b, k, name)
        names = [x[0] for x in body.bones]; J, W = pack(b, names, c); s = k["scale"]
        P = b.P * s; body.bones = [(n, p, np.asarray(a, float) * s) for n, p, a in body.bones]
        size = 512 if name in ("lebre", "perdiz", "vibora") else 1024; f = os.path.join(dst, name)
        im = b.color.resize((1024, 1024), Image.LANCZOS)
        if name == "vibora":  # as escamas em 2048 viravam chuvisco
            im = Image.blend(im.filter(ImageFilter.GaussianBlur(1.6)), Image.new("RGB", im.size, (104, 98, 84)), .22)
        im.save(f + ".png", optimize=True)
        if name == "corco": pale(im, b, c["EarR"]).save(f + "_branco.png", optimize=True)
        n = np.asarray(b.normal.resize((size, size), Image.BOX)).astype(float) / 127.5 - 1; n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-9
        Image.fromarray(((n + 1) * 127.5 + .5).astype("u1")).save(f + "_normal.png", optimize=True)
        body.save(f + ".glb", P, b.N, b.UV, J, W, b.T)
        hd = c["Head"] > .8; q = P[hd]; nose = q[np.argsort(-q[:, 2])[:10]].mean(0)
        trunk = (c["Root"] + c.get("Chest", 0)) > .8
        if name != "vibora": print('   "nose": Vector2(%.3f, %.3f), "wide": %.3f, "toe": Vector2(%s)   topo %.2f' % (nose[1], nose[2], np.percentile(np.abs(P[trunk, 0]), 98), ", ".join("%.3f" % (t * s) for t in toes), P[:, 1].max()))
        print("   " + " ".join("%s(%.2f,%.2f,%.2f)" % (n, *a) for n, p, a in body.bones if not n[1:2] == "R"))


main()
