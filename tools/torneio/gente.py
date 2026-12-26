"""Monta pessoas novas com os corpos do elenco: corpo de um, cabeca de outro, roupa
feita por cima e pintura propria. Nenhum modelo de origem e alterado.
Uso, na raiz: python tools/torneio/gente.py pasta_de_saida id [id...]
Os ids e as receitas estao em RECEITAS."""
import sys

import numpy as np

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from malha import Mesh, bend, bleed, body, box, join, pull, raster, save, smooth, tube  # noqa: E402

EYE = {"bento": .09, "lia": .09, "martim": .11, "rosa": .096, "nilo": .1, "ina": .106, "raul": .07, "mara": .096}
BEARD = ("martim", "nilo", "raul")


def lum(c):
    return c @ np.array([.3, .59, .11])


def hexa(s):
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)]) / 255


def noise(p, s):
    """Manchas suaves presas ao corpo (-1 a 1)."""
    q = p * s
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for k in range(8):
        o = np.array([k & 1, k >> 1 & 1, k >> 2 & 1])
        h = (i + o) @ np.array([73856093, 19349663, 83492791])
        h = (h ^ (h >> 13)) * 1274126177
        v = ((h ^ (h >> 16)) & 0xffff) / 32767.5 - 1
        out = out + v * np.prod(np.where(o, f, 1 - f), axis=1)
    return out


def tinge(c, to, k=1.0, mid=None):
    """Troca a cor e conserva dobras e sujeira do original."""
    g = lum(c)
    mid = mid or max(np.median(g), .02)
    return np.clip(np.clip(g / mid, .3, 1.35)[:, None] ** k * to, 0, 1)


def mix(a, b, m):
    m = np.reshape(m, (-1, 1))
    return a * (1 - m) + b * m


class Person:
    def __init__(self, corpo, cabeca=None, size=1.0, wide=1.0, drop=0.0, cut=0.5, bare=0.0):
        self.g, m = body(corpo)
        self.r = self.g.rest
        self.hw = lambda w, b=self.g.bones: w[:, b.index("Head")] + w[:, b.index("Neck")]
        self.corpo, self.cabeca = corpo, cabeca or corpo
        self.src = {corpo: self.g}
        self.H = self.r["Head"] + np.array([0, drop, 0])
        self.size = size * np.array([wide, 1, 1])
        if cabeca:
            g2, h = body(cabeca)
            self.src[cabeca] = g2
            hw = h.w[:, g2.bones.index("Head")] + h.w[:, g2.bones.index("Neck")]
            loc = h.p - g2.rest["Head"]
            hair = (np.abs(loc[:, 0]) < .2) & (loc[:, 1] > -.32) & (loc[:, 2] < -.06) if cabeca in ("rosa", "mara", "ina") else np.zeros(len(loc), bool)
            keep = np.where(hair, np.maximum(hw, .0), hw) - .35
            bend(h, g2, self.g)
            low = g2.rest["Neck"][1] - g2.rest["Head"][1] - bare
            self.head = self._cut2(h, keep, lambda p: p[:, 1] - g2.rest["Head"][1] - low)
            self.head.p = (self.head.p - g2.rest["Head"]) * self.size + self.H
            self.head.part = "cabeca"
            # o corpo perde cabeca e pescoco
            f = cut - self.hw(m.w)
            f = np.minimum(f, self.r["Head"][1] + .1 - m.p[:, 1])
            m.clip(f)
        else:
            f = self.hw(m.w) - .5
            self.head = m.copy("cabeca").clip(f)
            m.clip(-f)
        self.body = m
        self.parts = [m, self.head]
        self.solid_p, self.solid_w = m.p.copy(), m.w.copy()  # antes de qualquer corte
        self._refs()

    @staticmethod
    def _cut2(m, f, plane):
        m.w = np.hstack([m.w, f[:, None]])
        m.clip(plane(m.p))
        f = m.w[:, -1].copy()
        m.w = m.w[:, :-1]
        return m.clip(f)

    def loc(self, p):
        return (p - self.H) / self.size

    def _refs(self):
        """Cor tipica de pele e de cabelo desta cabeca."""
        l, c = self.loc(self.head.p), pull(self.src[self.cabeca].pics[0], self.head.uv)
        e = EYE[self.cabeca]
        s = (np.abs(l[:, 0]) < .05) & (np.abs(l[:, 1] - e + .035) < .02) & (l[:, 2] > .06)
        self.skin = np.median(c[s], 0)
        if self.cabeca == "martim":
            h = (np.abs(l[:, 0]) < .05) & (l[:, 1] < e - .075) & (l[:, 1] > e - .13) & (l[:, 2] > .06)
        else:
            h = l[:, 1] > e + .085
        self.hair = np.median(c[h], 0)

    def hairy(self, p, c):
        """Quanto cada ponto da cabeca e cabelo, barba ou sobrancelha."""
        l = self.loc(p)
        d = self.hair - self.skin
        m = smooth(.38, .72, (c - self.skin) @ d / (d @ d))
        e = EYE[self.cabeca]
        eye = smooth(1.0, .7, np.hypot((np.abs(l[:, 0]) - .033) / .021, (l[:, 1] - e) / .013)) * (l[:, 2] > .04)
        mouth = 0 if self.cabeca in BEARD else smooth(1.0, .7, np.hypot(l[:, 0] / .035, (l[:, 1] - e + .068) / .016)) * (l[:, 2] > .05)
        line = {"nilo": .07, "raul": .085, "bento": .075, "rosa": .095, "ina": .07, "mara": .09, "lia": .085}.get(self.cabeca, 9)
        m = np.maximum(m, smooth(e + line, e + line + .012, l[:, 1]))
        return m * (1 - np.maximum(eye, mouth)), eye

    def face(self, p, c, hair, skin=None, rosy=0.0):
        h, eye = self.hairy(p, c)
        l = self.loc(p)
        if self.cabeca == "raul":  # sem a ferida
            red = smooth(.08, .2, c[:, 0] - c[:, 1] * 1.0 - (self.skin[0] - self.skin[1])) * (1 - eye)
            clean = self.skin * np.clip(lum(c) / lum(self.skin), .8, 1.1)[:, None]
            c = mix(c, clean, np.maximum(red, .55 * (l[:, 2] > .02) * (1 - h) * (1 - eye)))
        skin_new = c if skin is None else c / self.skin * skin
        if rosy:
            k = np.exp(-(((np.abs(l[:, 0]) - .045) / .022) ** 2 + ((l[:, 1] - EYE[self.cabeca] + .035) / .02) ** 2)) * (l[:, 2] > .04)
            skin_new = mix(skin_new, skin_new * [1.12, .82, .78], k * rosy)
        return mix(skin_new, tinge(c, hair, .8, lum(self.hair)), h)

    def flesh(self, p, c, now, skin):
        """Peito, bracos e pes do corpo no mesmo tom do rosto novo."""
        m = smooth(.17, .23, c[:, 0] - c[:, 2]) * smooth(.3, .38, c[:, 0]) * (np.abs(p[:, 1] - 1.0) > .18)
        ref = np.median(c[m > .8], 0) if (m > .8).sum() > 50 else self.skin
        return mix(now, c / ref * skin, m)

    def add(self, m):
        self.parts.append(m)
        return m

    # ---------------------------------------------------------------- pecas

    def cap(self, brow, back, tilt=0.0, puff=.012, top=0.0, slump=0.0, part="gorro"):
        """Gorro: casca do cranio acima da linha brow (testa) .. back (nuca)."""
        def f(p):
            l = self.loc(p)
            z = np.clip((l[:, 2] + .09) / .2, 0, 1)
            return l[:, 1] - (back + (brow - back) * z + tilt * l[:, 0])

        def out(p):
            l = self.loc(p)
            k = np.clip((l[:, 1] - min(brow, back)) / .12, 0, 1)
            c = np.array([0, .1, -.015])
            d = l - c
            d /= np.maximum(np.linalg.norm(d, axis=1), 1e-6)[:, None]
            want = np.array([.098, .128, .125])  # cranio liso, sem mechas por baixo
            e = 1 / np.sqrt(((d / want) ** 2).sum(1))
            r = np.maximum(np.linalg.norm(l - c, axis=1), e) + puff + top * np.sin(np.pi * np.clip(k, 0, 1) * .8)
            q = c + d * r[:, None]
            q[:, 0] += slump * k ** 2
            return (q * self.size + self.H) - p
        hat = self.head.shell(part, f, out)
        self.head.clip(.014 - f(self.head.p))  # nada do cranio fica por baixo
        return self.add(hat)

    def wrap(self, part, f, out):
        m = self.body.shell(part, f, out)
        self.body.clip(.014 - f(self.body.p))
        return self.add(m)

    def band(self, part, mid, axis, wide, out=.008, lift=0.0, seg=44, arms=.25):
        """Tira de pano esticada em volta do tronco: contorno convexo do corpo em
        cada borda. axis = normal do plano da tira."""
        from scipy.spatial import ConvexHull, cKDTree
        g = self.g.bones
        arm = self.solid_w[:, [i for i, b in enumerate(g) if "Arm" in b or "Hand" in b]].sum(1)
        q = self.solid_p[(arm < arms)]
        qw = self.solid_w[(arm < arms)]
        a = np.array(axis, float) / np.linalg.norm(axis)
        u = np.cross(a, [0, 0, 1])
        u /= np.linalg.norm(u)
        v = np.cross(a, u)
        rings = []
        for side in (-.5, -.2, .2, .5):
            l = q - (np.array(mid) + a * wide * side)
            s = np.abs(l @ a) < .016
            f = np.stack([l[s] @ u, l[s] @ v], 1)
            f = f[ConvexHull(f).vertices]
            c = f.mean(0)
            k = np.linspace(0, 2 * np.pi, seg, endpoint=False)
            x = f - c
            ring = []
            for t in k:
                d = np.array([np.cos(t), np.sin(t)])
                e = np.roll(x, -1, 0) - x
                den = d[0] * e[:, 1] - d[1] * e[:, 0]
                with np.errstate(all="ignore"):
                    r = (x[:, 0] * e[:, 1] - x[:, 1] * e[:, 0]) / den
                    z = (x[:, 0] * d[1] - x[:, 1] * d[0]) / den
                ring.append(d * r[(r > 0) & (z >= -1e-6) & (z <= 1 + 1e-6)].max())
            ring = np.array(ring)
            ring *= 1 + (out + (lift if abs(side) < .3 else 0)) / np.linalg.norm(ring, axis=1)[:, None]
            ring += c
            rings.append(np.array(mid) + a * wide * side + ring[:, :1] * u + ring[:, 1:] * v)
        inner = [(r - (r - r.mean(0)) / np.linalg.norm(r - r.mean(0), axis=1)[:, None] * .02) for r in (rings[0], rings[-1])]
        rows = [inner[0]] + rings + [inner[1]]
        k = np.arange(seg + 1) % seg
        p = np.vstack([r[k] for r in rows])
        uv = np.vstack([np.stack([np.linspace(0, 1, seg + 1), np.full(seg + 1, i * .03)], 1) for i in range(len(rows))])
        t = []
        for i in range(len(rows) - 1):
            for j in range(seg):
                b = i * (seg + 1) + j
                t += [(b, b + 1, b + seg + 1), (b + 1, b + seg + 2, b + seg + 1)]
        t = np.array(t)
        d = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        if np.einsum("ij,ij->i", d, p[t].mean(1) - np.array(mid)).sum() < 0:
            t = t[:, ::-1]
        near, ix = cKDTree(q).query(p, k=6)
        w = qw[ix].mean(1)
        return self.add(Mesh(p, p * 0, uv, w, t, part, None).normals())

    # -------------------------------------------------------------- acabamento

    def finish(self, paint, side, gain=None):
        p, n, uv, w, t, tag = join(self.parts)
        gain = gain or {}
        uv2 = pack([m.uv for m in self.parts], self.parts, gain, side)
        big = side * 2
        own, bar = raster(uv2, t, big)
        ok = own >= 0
        i, b = own[ok], bar[ok][:, :, None]
        tri = t[i]
        q = {k: (v[tri] * b).sum(1) for k, v in (("p", p), ("uv", uv), ("w", w))}
        layers = [np.zeros((len(i), 3)) for _ in range(3)]
        for k, m in enumerate(self.parts):
            s = tag[i] == k
            if not s.any():
                continue
            if m.src:
                got = [pull(x, q["uv"][s]) for x in self.src[m.src].pics]
            else:
                z = s.sum()
                got = [np.full((z, 3), .5), np.tile([.5, .5, 1.], (z, 1)), np.tile([0, .85, 0], (z, 1))]
            c = np.clip(paint(m.part, q["p"][s], got[0], q["w"][s]), 0, 1)
            if m.part != "corpo" and m.part != "cabeca":
                got[2] = got[2] * [1, 0, 0] + [0, .88, 0]
            for a, v in zip(layers, (c, got[1], got[2])):
                a[s] = v
        out = []
        for a in layers:
            im = np.zeros((big, big, 3), np.float32)
            im[ok] = a
            im = bleed(im, ok)
            out.append(im.reshape(side, 2, side, 2, 3).mean((1, 3)))
        return p, n, uv2, w, t, out


def pack(uvs, parts, gain, side):
    """Arruma as ilhas das pecas numa textura so, sem girar (o relevo continua certo)."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p, _, uv, _, t, tag = join(parts)
    me = bpy.data.meshes.new("m")
    # so junta vertices que tambem dividem a textura: cada ilha fica separada
    me.from_pydata(p.tolist(), [], t.tolist())
    lay = me.uv_layers.new(name="uv")
    loops = np.zeros(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", loops)
    a3 = np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1).sum()
    out = uv.copy()
    for i, m in enumerate(parts):
        s = tag == i
        a = p[t[s]]
        b = uv[t[s]]
        want = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1).sum()
        d1, d2 = b[:, 1] - b[:, 0], b[:, 2] - b[:, 0]
        have = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum()
        v = np.unique(t[s])
        if have < 1e-9:  # caixa e tubo: cada face vira um quadradinho de cor
            out[v] = np.stack([np.arange(len(v)) % 3 * .004, np.arange(len(v)) // 3 % 3 * .004], 1) + i * .01
        else:
            out[v] = uv[v] * np.sqrt(want / have / a3) * gain.get(m.part, 1.0) + i * 3.0
    flat = out[loops].astype(np.float32)
    lay.data.foreach_set("uv", flat.reshape(-1))
    o = bpy.data.objects.new("m", me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=False, scale=True, margin_method="FRACTION", margin=3.0 / side, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    got = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get("uv", got)
    new = np.zeros_like(uv)
    new[loops] = got.reshape(-1, 2)
    return new


# -------------------------------------------------------------------- receitas

def bluish(c):
    return smooth(-.03, .03, c[:, 2] - c[:, 0])


def redish(c):
    return smooth(.1, .2, (c[:, 0] - c[:, 1]) / np.maximum(c[:, 0], .05) - .22)


def escrivao():
    """Corpo do Nilo mais franzino, cabeca do Martim: colete de la aberto, gorro
    mole, bolsa de placas a tiracolo e dedos com tinta."""
    h = Person("nilo", "martim", size=.93, wide=.93, bare=.02)
    r = h.r
    front = lambda p: p[:, 2] > -.03

    def vest(p):
        gap = np.where(front(p), np.abs(p[:, 0]) - (.035 + .11 * np.clip((p[:, 1] - 1.12) / .3, 0, 1)), .2)
        return np.minimum.reduce([p[:, 1] - .8, .205 - np.abs(p[:, 0]), gap, 1.47 - p[:, 1]])
    h.wrap("colete", vest, .013)
    h.cap(.165, .06, tilt=.12, puff=.006, top=.022, slump=.03)
    d = np.array([.62, .78, 0]) / np.hypot(.62, .78)
    h.band("alca", [0, 1.17, 0], [d[1], -d[0], 0], .034, .017)
    h.add(box(h.g, "Hips", "bolsa", [-.235, .86, .02], [.075, .2, .23]))
    h.add(box(h.g, "Hips", "aba", [-.243, .925, .02], [.082, .1, .238]))
    for k in range(3):  # placas de madeira saindo da bolsa
        h.add(box(h.g, "Hips", "placa", [-.245 + .02 * k, .965 + .012 * k, .02 - .03 * k], [.012, .1, .13]))

    def paint(part, p, c, w):
        n = noise(p, 45) * .06 + noise(p, 11) * .07 + 1
        if part == "cabeca":
            return h.face(p, c, hexa("5b4636"), hexa("bd8b6c"))
        if part == "corpo":
            m = smooth(.17, .09, c[:, 0] - c[:, 2]) * smooth(.705, .715, p[:, 1]) * (np.abs(p[:, 0]) < .47)
            c2 = mix(c, tinge(c, hexa("a89c80"), .5), m)
            legs = smooth(.72, .70, p[:, 1]) * (1 - m) * smooth(.42, .47, p[:, 1])
            c2 = mix(c2, tinge(c, hexa("4b3f35"), .9), legs)
            c2 = h.flesh(p, c, c2, hexa("bd8b6c"))
            ink = smooth(.05, .1, np.abs(p[:, 0]) - abs(r["RightHand"][0]) - .03) * (.5 + .5 * smooth(-.2, .3, noise(p, 90))) * (p[:, 0] < 0)
            return mix(c2, np.array([.07, .07, .13]), ink * .85)
        tone = {"colete": "4a5638", "gorro": "5b2430", "alca": "5a3b22", "bolsa": "6b4526", "aba": "543419", "placa": "b08a55"}[part]
        if part in ("bolsa", "aba", "placa"):
            return hexa(tone) * n[:, None]
        k = tinge(c, hexa(tone), .45) * n[:, None]
        if part == "colete":  # debrum
            e = vest(p)
            k = mix(k, hexa("2c321f"), smooth(.02, .012, e))
            k = mix(k, c, smooth(.1, .16, c[:, 0] - c[:, 2]))  # a corda do cinto por cima
        return k
    return h, paint


def arbitro():
    """Casaco do Raul em grafite, cabeca do Nilo grisalha: faixa marfim cruzada,
    e baqueta de madeira na mao."""
    h = Person("raul", "nilo", size=1.0, wide=1.03)
    r = h.r
    d = np.array([.7, .72]) / np.hypot(.7, .72)
    off = lambda p: np.abs((p[:, :2] - [0, 1.19]) @ np.array([d[1], -d[0]]))
    h.band("faixa", [0, 1.19, 0], [d[1], -d[0], 0], .085, .016, .003)
    hand = r["RightHand"] + (r["RightHand"] - r["RightForeArm"]) / np.linalg.norm(r["RightHand"] - r["RightForeArm"]) * .085
    a = hand + [0, -.035, .0]
    h.add(tube(h.g, "RightHand", "baqueta", a + [0, 0, -.09], a + [0, 0, .36], .011, .008))
    h.add(tube(h.g, "RightHand", "ponta", a + [0, 0, .33], a + [0, 0, .4], .024, .02))

    def paint(part, p, c, w):
        n = noise(p, 45) * .05 + noise(p, 11) * .06 + 1
        if part == "cabeca":
            return h.face(p, c, hexa("77746f"), hexa("bf8871"))
        if part == "corpo":
            m = redish(c) * (np.abs(p[:, 0]) < abs(r["RightHand"][0]) - .02)
            return mix(c, tinge(c, hexa("34363c"), .8, .2), m)
        if part == "faixa":  # um fio vinho em cada borda
            k = hexa("b9ad8e") * n[:, None]
            k = mix(k, hexa("6b1f2c"), smooth(.026, .029, off(p)) * smooth(.037, .034, off(p)))
            return k
        return hexa("8a5a30" if part == "baqueta" else "5a3418") * n[:, None]
    return h, paint


# ------------------------------------------------------------------- plateia
# De longe e aos montes: cada um vira uma figura de ~900 faces numa textura comum.

def simple(corpo, cabeca, hair, skin, cloth, legs, size=1.0, wide=1.0, more=None, only=None, scarf=None, rosy=.4):
    """Morador com o pano principal, as pernas, a pele e o cabelo trocados.
    more(h) faz as pecas extras e devolve {peca: cor ou funcao}; only(c, p) = onde
    esta o pano principal (senao tudo que nao e pele)."""
    def make():
        h = Person(corpo, cabeca, size=size, wide=wide, bare=.02)
        if scarf:
            n = h.r["Neck"]
            h.add(tube(h.g, "Neck", "lenco", n + [0, -.05, .004], h.H + [0, .005, .012], .088, .064, 10, False))
        tones = more(h) if more else {}

        def paint(part, p, c, w):
            n = (noise(p, 40) * .07 + noise(p, 10) * .1 + 1)[:, None]
            if part == "cabeca":
                return h.face(p, c, hexa(hair), hexa(skin), rosy)
            if part == "corpo":
                flesh = smooth(.17, .23, c[:, 0] - c[:, 2]) * smooth(.3, .38, c[:, 0])
                up = smooth(LEGS[corpo] - .01, LEGS[corpo] + .01, p[:, 1])
                m = only(c, p) if only else (1 - flesh) * up
                k = mix(c, tinge(c, hexa(cloth), .7), m)
                k = mix(k, tinge(c, hexa(legs), .7), (1 - up) * smooth(.36, .4, p[:, 1]) * (1 - flesh))
                k = h.flesh(p, c, k, hexa(skin)) if corpo in ("bento", "martim", "nilo") else k
                return tones["corpo"](p, k) if "corpo" in tones else k
            if part == "lenco":
                return hexa(scarf) * n
            tone = tones[part]
            return tone(p, c) * n if callable(tone) else tinge(c, hexa(tone), .4) * n
        return h, paint
    return make


LEGS = {"bento": .705, "lia": .66, "martim": .62, "rosa": .72, "nilo": .71, "ina": .66, "raul": .5, "mara": .62}


def with_vest(tone, hat=None):
    def f(h):
        lap = h.r["Hips"][1] - .1
        h.wrap("colete", lambda p: np.minimum.reduce([p[:, 1] - lap, .2 - np.abs(p[:, 0]), np.where(p[:, 2] > -.03, np.abs(p[:, 0]) - .05, .2), h.r["Neck"][1] + .02 - p[:, 1]]), .014)
        out = {"colete": tone}
        if hat:
            h.cap(*hat[0], **hat[1])
            out["gorro"] = hat[2]
        return out
    return f


def with_cap(brow, back, tone, **k):
    def f(h):
        h.cap(brow, back, **k)
        return {"gorro": tone}
    return f


def apron(tone, half=.13, top=.02):
    """Avental pintado na frente do corpo, do peito ao joelho."""
    def f(h, out=None):
        hi = h.r["Neck"][1] - .12
        def on(p, k):
            m = smooth(half + .01, half, np.abs(p[:, 0])) * smooth(hi + .01, hi, p[:, 1]) * smooth(.55, .57, p[:, 1]) * (p[:, 2] > .02)
            m = np.maximum(m, smooth(.03, .02, np.abs(p[:, 1] - h.r["Hips"][1] - .13)) * .9)
            m = np.maximum(m, smooth(.018, .012, np.abs(np.abs(p[:, 0]) - .1)) * (p[:, 1] >= hi) * (p[:, 1] < hi + .2))
            return mix(k, tinge(k, hexa(tone), .35), m)
        return dict(out or {}, corpo=on)
    return f


def shawl(tone, trim, low=.2):
    def f(h):
        y = h.r["Neck"][1]
        edge = lambda p: np.minimum(p[:, 1] - (y - low) + .28 * np.abs(p[:, 0]) - .03, .27 - np.abs(p[:, 0]))
        h.wrap("xale", edge, .022)
        return {"xale": lambda p, c: mix(tinge(c, hexa(tone), .35), hexa(trim), smooth(.03, .022, edge(p)))}
    return f


def both(a, b):
    return lambda h: b(h, a(h))


def veil(tone):
    def f(h):
        h.cap(.185, -.06, puff=.012)
        return {"gorro": tone}
    return f


coat = lambda c, p: redish(c)
yellow = lambda c, p: np.maximum(smooth(.12, .2, c[:, 1] - c[:, 2]), smooth(.04, .1, c[:, 1] - c[:, 0])) * (np.abs(p[:, 0]) < .55)
blue = lambda c, p: smooth(.02, .1, c[:, 2] - c[:, 0])
PLATEIA = {
    "artesa": simple("mara", "rosa", "6a3a20", "c08d72", "7c4030", "43302a", more=both(with_cap(.16, .0, "b3a588", puff=.006), apron("5b3d26")), scarf="b3a588"),
    "carregador": simple("nilo", "bento", "2b211b", "a9704f", "9c8b6b", "4a3d30", more=with_vest("5a3b24")),
    "mercadora": simple("lia", "mara", "54341f", "c39478", "573049", "3a2636", only=yellow, more=shawl("a8752c", "5e2a26")),
    "pescador": simple("nilo", "raul", "8f8b84", "b77a5b", "31506a", "3d3a35", more=with_cap(.14, .04, "8a4a2a", top=.02, puff=.01), scarf="2d3f4c"),
    "guarda": simple("rosa", "nilo", "3a281a", "b98466", "6b1f2c", "33302e", only=blue),
    "camponesa": simple("mara", "lia", "a37f3e", "c8977a", "8d7437", "5c4c2b", scarf="8a4632", more=shawl("6b7a4e", "4a5736", .14)),
    "moleiro": simple("bento", "martim", "6f6051", "c2937a", "aaa08a", "6e614c", wide=1.05, more=both(with_cap(.155, .06, "b9b19d", top=.03), apron("b4ab95", .15))),
    "viuva": simple("raul", "ina", "85817c", "b99381", "2b2930", "2b2930", only=coat, more=veil("26242b"), rosy=.1),
    "ferreiro": simple("martim", "bento", "1f1916", "8a5a41", "6d6a62", "38322c", size=1.06, only=lambda c, p: smooth(.17, .09, c[:, 0] - c[:, 2]) * smooth(.62, .66, p[:, 1])),
    "menina": simple("mara", "ina", "4a2c1a", "cf9f83", "41696c", "5a4a3a", size=1.14, scarf="cdbf9f", more=with_cap(.17, .09, "8c2f35", puff=.004), rosy=.6),
    "monge": simple("raul", "martim", "8a8378", "bb8a6f", "5a4128", "4a3521", only=coat),
    "taverneiro": simple("martim", "raul", "7a3d20", "c08568", "5f262d", "3b332b", size=1.04, wide=1.08, only=lambda c, p: smooth(.17, .09, c[:, 0] - c[:, 2]) * smooth(.62, .66, p[:, 1]),
                         more=lambda h: {"corpo": lambda p, k: mix(k, tinge(k, hexa("aa9c7e"), .35), (np.abs(p[:, 0]) < .19) * (p[:, 2] > .03) * smooth(.45, .47, p[:, 1]) * (p[:, 1] < 1.4))}, scarf="aa9c7e"),
}


def crowd(who, faces, cell):
    """Figura leve: reduz a malha pronta e passa a pintura para uma celula do atlas."""
    import bpy
    from scipy.spatial import cKDTree
    h, paint = PLATEIA[who]()
    rng = np.random.default_rng(7)
    pts, nrm, col, wei = [], [], [], []
    for m in h.parts:
        a = m.p[m.t]
        area = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1)
        k = int(90000 * area.sum() * (4 if m.part in ("cabeca", "gorro") else 1)) + 500
        i = rng.choice(len(a), k, p=area / area.sum())
        b = rng.dirichlet([1, 1, 1], k)[:, :, None]
        q = {n: (getattr(m, n)[m.t[i]] * b).sum(1) for n in ("p", "n", "uv", "w")}
        c = pull(h.src[m.src].pics[0], q["uv"]) if m.src else np.full((k, 3), .5)
        pts.append(q["p"]), nrm.append(q["n"]), wei.append(q["w"])
        c = np.clip(paint(m.part, q["p"], c, q["w"]), 0, 1)
        col.append(mix(c, lum(c)[:, None] * np.ones(3), .18) * .9)  # pano lavado e sol: menos cor que o elenco
    pts, nrm, col, wei = map(np.vstack, (pts, nrm, col, wei))
    tree = cKDTree(np.hstack([pts, nrm * .03]))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.collection.children  # noqa: B018
    obs = []
    top = [m for m in h.parts if m.part in ("cabeca", "gorro")]
    for group, want in ((top, faces * .3), ([m for m in h.parts if m not in top], faces * .7)):
        p, _, _, _, t, _ = join(group)
        me = bpy.data.meshes.new("m")
        me.from_pydata(p.tolist(), [], t.tolist())
        o = bpy.data.objects.new("m", me)
        bpy.context.scene.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.remove_doubles(threshold=.0015)
        bpy.ops.object.mode_set(mode="OBJECT")
        for _ in range(3):
            if len(me.polygons) > want * 1.03:
                d = o.modifiers.new("d", "DECIMATE")
                d.ratio = want / len(me.polygons)
                d.use_collapse_triangulate = True
                bpy.ops.object.modifier_apply(modifier="d")
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0.0)
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.average_islands_scale()
        bpy.ops.object.mode_set(mode="OBJECT")
        uv = np.zeros(len(me.loops) * 2, np.float32)
        me.uv_layers[0].data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        co = np.array([v.co for v in me.vertices])
        tt = np.array([list(q.vertices) for q in me.polygons])
        a = co[tt]
        area = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1).sum()
        z = uv.reshape(-1, 3, 2)
        d1, d2 = z[:, 1] - z[:, 0], z[:, 2] - z[:, 0]
        have = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum()
        uv = uv * np.sqrt(area / have) * (1.9 if group is top else 1.0) + (0 if group is top else 5)
        me.uv_layers[0].data.foreach_set("uv", uv.astype(np.float32).reshape(-1))
        o.select_set(False)
        obs.append(o)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    me = o.data
    asp = cell[0] / cell[1]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=1.6 / cell[0], shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    li = np.zeros(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", li)
    co = np.array([v.co for v in me.vertices])
    _, first, back = np.unique(np.hstack([li[:, None], np.round(uv * 4096).astype(int)]), axis=0, return_index=True, return_inverse=True)
    m = Mesh(co[li[first]], np.zeros((len(first), 3)), uv[first], np.zeros((len(first), 1)), back.reshape(-1, 3), "x", None).normals()
    big = (cell[0] * 3, cell[1] * 3)
    side = max(big)
    own, bar = raster(m.uv * [big[0] / side, big[1] / side], m.t, side)
    own, bar = own[:big[1], :big[0]], bar[:big[1], :big[0]]
    ok = own >= 0
    tri, b = m.t[own[ok]], bar[ok][:, :, None]
    q = np.hstack([(m.p[tri] * b).sum(1), (m.n[tri] * b).sum(1) * .03])
    _, near = tree.query(q, k=3, workers=2)
    im = np.zeros((big[1], big[0], 3), np.float32)
    im[ok] = col[near].mean(1)
    im = bleed(im, ok).reshape(cell[1], 3, cell[0], 3, 3).mean((1, 3))
    _, near = tree.query(np.hstack([m.p, m.n * .03]), k=8)
    return h, m, wei[near].mean(1), im


RECEITAS = {"torneio_escrivao": escrivao, "torneio_arbitro": arbitro}


if __name__ == "__main__":
    out, ids = sys.argv[1], sys.argv[2:]
    for who in ids:
        if who in PLATEIA:  # so a celula; plateia.py junta o atlas
            h, m, w, im = crowd(who, 900, (256, 340))
            np.savez(out + "/plateia_%s.npz" % who, p=m.p, n=m.n, uv=m.uv, t=m.t, w=w, im=im, base=h.corpo)
            print(who, "corpo", h.corpo, "cabeca", h.cabeca, len(m.t), "faces")
            continue
        h, paint = RECEITAS[who]()
        p, n, uv, w, t, pics = h.finish(paint, 1024, {"cabeca": 1.9})
        save(h.g, "%s/%s.glb" % (out, who), p, n, uv, w, t, pics)
        print(who, "corpo", h.corpo, "cabeca", h.cabeca, len(t), "faces", len(p), "vertices")
