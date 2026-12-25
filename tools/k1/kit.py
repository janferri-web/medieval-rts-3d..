"""Oficina dos moveis da K1 (roda no Blender 4.0): pecas simples em malha,
materiais procedurais e a passagem de tudo para um GLB com texturas PBR.
Metros, Z para cima, frente para -Y (vira +Z no jogo)."""
import bpy, bmesh, json, math, os, random, struct
import numpy as np
from mathutils import Vector, Matrix, Euler

TAU = math.tau
rnd = random.Random(7)


def hexc(h, k=1.0):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((((x + 0.055) / 1.055) ** 2.4 if x > 0.04 else x / 12.92) * k for x in c) + (1,)


# ---------------------------------------------------------------- materiais

class S:
    """Saida de no com contas: a + b, a * 2, etc."""
    def __init__(self, g, sock):
        self.g, self.sock = g, sock

    def _m(self, op, *a):
        return self.g.math(op, *a)
    def __add__(self, o): return self._m("ADD", self, o)
    def __radd__(self, o): return self._m("ADD", o, self)
    def __sub__(self, o): return self._m("SUBTRACT", self, o)
    def __rsub__(self, o): return self._m("SUBTRACT", o, self)
    def __mul__(self, o): return self._m("MULTIPLY", self, o)
    def __rmul__(self, o): return self._m("MULTIPLY", o, self)
    def __truediv__(self, o): return self._m("DIVIDE", self, o)


class G:
    def __init__(self, nt):
        self.nt = nt
        self._at = {}

    def node(self, kind, **kw):
        n = self.nt.nodes.new(kind)
        for k, v in kw.items():
            setattr(n, k, v)
        return n

    def put(self, inp, v):
        if isinstance(v, S):
            self.nt.links.new(v.sock, inp)
        elif isinstance(v, (tuple, list)) and hasattr(inp.default_value, "__len__"):
            inp.default_value = tuple(v)[:len(inp.default_value)]
        else:
            inp.default_value = v

    def math(self, op, *a):
        n = self.node("ShaderNodeMath", operation=op)
        for i, x in enumerate(a):
            self.put(n.inputs[i], x)
        return S(self, n.outputs[0])

    def step(self, x, a, b, y0=0.0, y1=1.0):
        n = self.node("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for i, q in enumerate((x, a, b, y0, y1)):
            self.put(n.inputs[i], q)
        return S(self, n.outputs[0])

    def mix(self, f, a, b, mode="MIX"):
        n = self.node("ShaderNodeMixRGB", blend_type=mode)
        for i, q in enumerate((f, a, b)):
            self.put(n.inputs[i], q)
        return S(self, n.outputs[0])

    def grain(self):
        """Coordenada da peca: x ao longo do veio."""
        if "g" not in self._at:
            self._at["g"] = S(self, self.node("ShaderNodeAttribute", attribute_name="grain").outputs["Vector"])
        return self._at["g"]

    def axes(self, v=None):
        n = self.node("ShaderNodeSeparateXYZ")
        self.put(n.inputs[0], v or self.grain())
        return [S(self, n.outputs[i]) for i in range(3)]

    def vec(self, x, y, z):
        n = self.node("ShaderNodeCombineXYZ")
        for i, q in enumerate((x, y, z)):
            self.put(n.inputs[i], q)
        return S(self, n.outputs[0])

    def scaled(self, k):
        n = self.node("ShaderNodeVectorMath", operation="MULTIPLY")
        self.put(n.inputs[0], self.grain())
        n.inputs[1].default_value = k
        return S(self, n.outputs[0])

    def noise(self, k, detail=4.0, rough=0.55, v=None):
        n = self.node("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = 1.0
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough
        self.put(n.inputs["Vector"], v or self.scaled(k if isinstance(k, tuple) else (k, k, k)))
        return S(self, n.outputs["Fac"])

    def edge(self, r=0.006):
        """1 nas quinas vivas."""
        b = self.node("ShaderNodeBevel", samples=6)
        b.inputs[0].default_value = r
        g = self.node("ShaderNodeNewGeometry")
        d = self.node("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        self.nt.links.new(b.outputs[0], d.inputs[0])
        self.nt.links.new(g.outputs["Normal"], d.inputs[1])
        return self.step(S(self, d.outputs["Value"]), 0.995, 0.8)

    def up(self):
        g = self.node("ShaderNodeNewGeometry")
        n = self.node("ShaderNodeSeparateXYZ")
        self.nt.links.new(g.outputs["Normal"], n.inputs[0])
        return S(self, n.outputs[2])

    def pos(self):
        return self.axes(S(self, self.node("ShaderNodeNewGeometry").outputs["Position"]))

    def ao(self, dist=0.12):
        n = self.node("ShaderNodeAmbientOcclusion", samples=12)
        n.inputs["Distance"].default_value = dist
        return S(self, n.outputs["AO"])

    def image(self, path):
        n = self.node("ShaderNodeTexImage", extension="EXTEND")
        n.image = bpy.data.images.load(path)
        u = self.node("ShaderNodeUVMap", uv_map="img")
        self.nt.links.new(u.outputs[0], n.inputs[0])
        return S(self, n.outputs[0])


MATS = {}


def material(name, build, dust=0.25, ao=0.12, bevel=0.004):
    """build(g) -> cor, aspereza, metal, altura (m)."""
    if name in MATS:
        return name
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    g = G(nt)
    col, rough, metal, height = build(g)
    shade = g.ao(ao)
    top = g.step(g.up(), 0.55, 0.97) * g.step(g.noise(9.0), 0.35, 0.75) * dust
    col = g.mix(g.step(shade, 0.9, 0.25) * 0.55, col, (0.02, 0.016, 0.013, 1))
    col = g.mix(top, col, (0.33, 0.29, 0.235, 1))
    rough = g.math("MINIMUM", g.math("MAXIMUM", rough + top * 0.4 if isinstance(rough, S) else top * 0.4 + rough, 0.05), 1.0)
    em = g.node("ShaderNodeEmission")
    orm = g.node("ShaderNodeCombineRGB")
    for i, q in enumerate((g.step(shade, 0.0, 1.0, 0.12, 1.0), rough, metal)):
        g.put(orm.inputs[i], q)
    pr = g.node("ShaderNodeBsdfDiffuse")
    bv = g.node("ShaderNodeBevel", samples=6)
    bv.inputs[0].default_value = bevel
    nrm = bv.outputs[0]
    if height is not None:
        bp = g.node("ShaderNodeBump")
        bp.inputs["Strength"].default_value = 1.0
        bp.inputs["Distance"].default_value = 1.0
        g.put(bp.inputs["Height"], height)
        nt.links.new(nrm, bp.inputs["Normal"])
        nrm = bp.outputs[0]
    nt.links.new(nrm, pr.inputs["Normal"])
    out = g.node("ShaderNodeOutputMaterial")
    tgt = g.node("ShaderNodeTexImage")
    MATS[name] = dict(m=m, g=g, col=col, orm=S(g, orm.outputs[0]), em=em, pr=pr, out=out, tgt=tgt)
    return name


def wood(dark, light, rough=0.55, wear="#A98A66", gap=0.0012, wax=None, damp=None):
    def f(g):
        n = g.noise((1.3, 16.0, 16.0), 5.0)
        ring = g.math("SINE", (g.noise((0.7, 5.0, 5.0), 2.0) * 34.0)) * 0.5 + 0.5
        pore = g.step(g.noise((5.0, 210.0, 210.0), 2.0), 0.56, 0.72)
        t = n * 0.6 + ring * 0.4
        c = g.mix(g.step(t, 0.25, 0.75), hexc(dark), hexc(light))
        c = g.mix(pore * 0.5, c, hexc(dark, 0.35))
        c = g.mix(g.noise(2.1, 2.0) * 0.5, c, hexc(dark, 0.55), "MIX")
        e = g.edge() * g.step(g.noise(26.0), 0.35, 0.7)
        c = g.mix(e * 0.6, c, hexc(wear))
        r = rough + 0.18 * pore - 0.1 * ring
        if wax:
            r = wax(g, r)
        if damp:
            c = g.mix(damp(g), c, hexc(dark, 0.3))
        return c, r, 0.0, (n * 0.0016 + ring * 0.0005 - pore * gap)
    return f


def iron(base="#23262A", bright="#6F747A", rust="#5B3A26", rough=0.5, rusty=0.35):
    def f(g):
        n = g.noise(24.0)
        c = g.mix(g.step(n, 0.3, 0.75), hexc(base), hexc(base, 1.7))
        ru = g.step(g.noise(11.0, 6.0, 0.7), 0.55, 0.7) * rusty
        e = g.edge(0.004)
        c = g.mix(e * 0.7, c, hexc(bright))
        c = g.mix(ru, c, hexc(rust))
        return c, n * 0.25 + rough - 0.12 + ru * 0.3, (1.0 - ru) * 0.85, n * 0.0012
    return f


def bronze(g):
    n = g.noise(30.0)
    c = g.mix(g.step(n, 0.3, 0.7), hexc("#6B5130"), hexc("#94713F"))
    c = g.mix(g.step(g.noise(14.0), 0.55, 0.75) * 0.5, c, hexc("#3E4B3B"))
    c = g.mix(g.edge(0.003) * 0.6, c, hexc("#C7A163"))
    return c, n * 0.25 + 0.34, 0.85, n * 0.0006


def cloth(base, fold=None, pitch=420.0, fade=0.25, rough=0.95, depth=0.0005):
    """Trama de fio: x e y da peca em metros."""
    def f(g):
        x, y, z = g.axes()
        a = g.math("SINE", x * pitch * TAU / 6.283)
        b = g.math("SINE", y * pitch * TAU / 6.283)
        w = a * b
        n = g.noise(7.0, 5.0)
        c = g.mix(g.step(n, 0.3, 0.75), hexc(base, 0.72), hexc(base, 1.12))
        c = g.mix(g.step(w, -0.2, 1.0) * 0.22, c, hexc(base, 0.45))
        c = g.mix(g.step(g.noise(3.0), 0.5, 0.8) * fade, c, hexc("#B4A68C"))
        c = g.mix(g.edge(0.006) * 0.25, c, hexc(base, 1.6))
        return c, rough, 0.0, w * depth + g.noise(60.0, 2.0) * depth * 3.0
    return f


def picture(path, rough=0.8, tint=None, paper=0.0004):
    def f(g):
        c = g.image(path)
        if tint:
            c = g.mix(1.0, c, tint, "MULTIPLY")
        return c, rough, 0.0, g.noise(220.0, 3.0) * paper
    return f


# ---------------------------------------------------------------- malha

class Part:
    def __init__(self, vs, fs, mat, grain, group="", res=1.0, img=None, smooth=True, own=None):
        self.vs, self.fs, self.mat, self.grain = vs, fs, mat, grain
        self.group, self.res, self.img, self.smooth, self.own = group, res, img, smooth, own


class Piece:
    def __init__(self, name):
        self.name = name
        self.parts = []
        self.group = ""
        self.xf = Matrix.Identity(4)

    def add(self, vs, fs, mat, grain=None, res=1.0, img=None, smooth=True, own=None):
        off = Vector((rnd.uniform(-9, 9), rnd.uniform(-9, 9), rnd.uniform(-9, 9)))
        grain = [Vector(v) + off for v in (grain or vs)]
        if own == "exato":
            grain = [g - off for g in grain]
        self.parts.append(Part([self.xf @ Vector(v) for v in vs], fs, mat, grain, self.group, res, img, smooth))
        return self.parts[-1]

    def box(self, size, at, mat, rot=(0, 0, 0), bevel=0.004, res=1.0, taper=None, img=None, long=None):
        """Caixa com o centro em `at`. O veio corre pelo lado mais comprido."""
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1.0)
        for v in b.verts:
            k = 1.0
            if taper and v.co.z > 0:
                k = taper
            v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
        if bevel:
            bmesh.ops.bevel(b, geom=list(b.edges), offset=min(bevel, min(size) * 0.45), segments=1, affect="EDGES", profile=0.5)
        order = sorted(range(3), key=lambda i: -size[i])
        if long is not None:
            order = [long] + [i for i in order if i != long]
        b.verts.index_update()
        grain = [Vector((v.co[order[0]], v.co[order[1]], v.co[order[2]])) for v in b.verts]
        m = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
        vs = [m @ v.co for v in b.verts]
        fs = [[v.index for v in f.verts] for f in b.faces]
        b.free()
        return self.add(vs, fs, mat, grain, res, img, smooth=False)

    def tube(self, pts, rad, mat, sides=8, caps=True, oval=1.0, up=None, res=1.0, closed=False, twist=0.0):
        """Varre um circulo (ou oval) por uma linha. rad: numero ou lista."""
        pts = [Vector(p) for p in pts]
        n = len(pts)
        rad = [rad] * n if not hasattr(rad, "__len__") else list(rad)
        vs, gr, fs = [], [], []
        run = 0.0
        last = None
        for i, p in enumerate(pts):
            d = (pts[(i + 1) % n] - pts[i - 1]) if closed else (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])
            d.normalize()
            if last is None:
                a = Vector(up) if up else (Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0)))
            else:
                a = last
            a = (a - d * a.dot(d)).normalized()
            last = a
            b = d.cross(a)
            if i:
                run += (p - pts[i - 1]).length
            for s in range(sides):
                t = TAU * s / sides + twist * i
                vs.append(p + (a * math.cos(t) + b * math.sin(t) * oval) * rad[i])
                gr.append(Vector((run, math.cos(t) * rad[i], math.sin(t) * rad[i])))
        for i in range(n if closed else n - 1):
            for s in range(sides):
                a0, a1 = i * sides + s, i * sides + (s + 1) % sides
                b0, b1 = ((i + 1) % n) * sides + s, ((i + 1) % n) * sides + (s + 1) % sides
                fs.append([a0, a1, b1, b0])
        if caps and not closed:
            fs.append(list(range(sides))[::-1])
            fs.append([(n - 1) * sides + s for s in range(sides)])
        return self.add(vs, fs, mat, gr, res)

    def lathe(self, prof, at, mat, sides=16, sx=1.0, sy=1.0, res=1.0, wob=None, arc=(0, TAU)):
        """Gira o perfil [(raio, z), ...] em volta de z."""
        full = abs(arc[1] - arc[0] - TAU) < 1e-6
        cols = sides if full else sides + 1
        vs, gr, fs = [], [], []
        run = 0.0
        for i, (r, z) in enumerate(prof):
            if i:
                run += math.hypot(r - prof[i - 1][0], z - prof[i - 1][1])
            for s in range(cols):
                t = arc[0] + (arc[1] - arc[0]) * s / sides
                q = wob(t, z) if wob else 1.0
                vs.append(Vector(at) + Vector((math.cos(t) * r * sx * q, math.sin(t) * r * sy * q, z)))
                gr.append(Vector((t * max(p[0] for p in prof), run, 0)))
        for i in range(len(prof) - 1):
            for s in range(sides):
                a, b = i * cols + s, i * cols + (s + 1) % cols
                fs.append([a, b, b + cols, a + cols])
        return self.add(vs, fs, mat, gr, res)

    def sheet(self, fn, nu, nv, mat, thick=0.0, us=None, vs_=None, grain=None, res=1.0, img=False, own=None, cheap=False):
        """Folha fn(u, v) -> ponto, com ou sem espessura. A frente e du x dv."""
        us = us or [i / nu for i in range(nu + 1)]
        vv = vs_ or [i / nv for i in range(nv + 1)]
        nu, nv = len(us) - 1, len(vv) - 1
        P = [[Vector(fn(u, v)) for v in vv] for u in us]
        vs, gr, fs, uv = [], [], [], []
        w = nv + 1
        for i in range(nu + 1):
            for j in range(w):
                vs.append(P[i][j])
                gr.append(Vector(grain(us[i], vv[j])) if grain else Vector((us[i], vv[j], 0)))
                uv.append((us[i], vv[j]))
        for i in range(nu):
            for j in range(nv):
                a = i * w + j
                fs.append([a, a + w, a + w + 1, a + 1])
        if thick and cheap:  # avesso simples: so a primeira e a ultima fileira
            m = len(vs)
            for i in range(nu + 1):
                du = P[min(i + 1, nu)][nv // 2] - P[max(i - 1, 0)][nv // 2]
                n = du.cross(P[i][nv] - P[i][0]).normalized()
                for j in (0, nv):
                    vs.append(P[i][j] - n * thick)
                    gr.append(gr[i * w + j] + Vector((0, 0, thick)))
                    uv.append(uv[i * w + j])
            for i in range(nu):
                a, b = m + i * 2, m + i * 2 + 2
                fs.append([a, a + 1, b + 1, b])
                fs.append([i * w, a, b, (i + 1) * w])
                fs.append([(i + 1) * w + nv, b + 1, a + 1, i * w + nv])
            fs.append([j for j in range(w)] + [m + 1, m])
            fs.append(([nu * w + j for j in range(w)] + [m + nu * 2 + 1, m + nu * 2])[::-1])
        elif thick:
            m = len(vs)
            for i in range(nu + 1):
                for j in range(w):
                    du = P[min(i + 1, nu)][j] - P[max(i - 1, 0)][j]
                    dv = P[i][min(j + 1, nv)] - P[i][max(j - 1, 0)]
                    n = du.cross(dv)
                    n = n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))
                    vs.append(P[i][j] - n * thick)
                    gr.append(gr[i * w + j] + Vector((0, 0, thick)))
                    uv.append(uv[i * w + j])
            for i in range(nu):
                for j in range(nv):
                    a = m + i * w + j
                    fs.append([a, a + 1, a + w + 1, a + w])
            for i in range(nu):
                for j, flip in ((0, 0), (nv, 1)):
                    a, b = i * w + j, (i + 1) * w + j
                    q = [a, m + a, m + b, b]
                    fs.append(q[::-1] if flip else q)
            for j in range(nv):
                for i, flip in ((0, 1), (nu, 0)):
                    a, b = i * w + j, i * w + j + 1
                    q = [a, m + a, m + b, b]
                    fs.append(q[::-1] if flip else q)
        return self.add(vs, fs, mat, gr, res, uv if img else None, own=own)

    # ------------------------------------------------------------ saida

    def tris(self):
        return sum(len(f) - 2 for p in self.parts for f in p.fs)

    def bake(self, out, side=1024, samples=6, art=None, groups=None, texel_margin=0.004, quality=90):
        """Junta, abre as UVs, pinta as texturas e grava <out>/<nome>.glb.
        art: {grupo: imagem} usa a propria imagem, com UV inteira.
        groups: {grupo: (origem, pai)} pecas soltas no arquivo."""
        art = art or {}
        groups = groups or {}
        me = bpy.data.meshes.new(self.name)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        vs, fs, mi, sm, own, grs, imgs, res = [], [], [], [], [], [], [], []
        names = []
        tags = [""] + [g for g in dict.fromkeys(p.group for p in self.parts) if g]
        for p in self.parts:
            if p.mat not in names:
                names.append(p.mat)
            o = len(vs)
            vs += [v[:] for v in p.vs]
            grs += [g[:] for g in p.grain]
            imgs += p.img if p.img else [(0, 0)] * len(p.vs)
            for f in p.fs:
                fs.append([o + i for i in f])
                mi.append(names.index(p.mat))
                sm.append(p.smooth)
                own.append(tags.index(p.group))
                res.append(p.res)
        me.from_pydata(vs, [], fs)
        me.polygons.foreach_set("material_index", mi)
        me.polygons.foreach_set("use_smooth", sm)
        for n in names:
            me.materials.append(MATS[n]["m"])
        a = me.attributes.new("grain", "FLOAT_VECTOR", "POINT")
        a.data.foreach_set("vector", np.array(grs, np.float32).ravel())
        a = me.attributes.new("dono", "INT", "FACE")
        a.data.foreach_set("value", own)
        im = me.uv_layers.new(name="img")
        at = me.uv_layers.new(name="atlas")
        for l in me.loops:
            im.data[l.index].uv = imgs[l.vertex_index]
        me.update()
        me.use_auto_smooth = True
        me.auto_smooth_angle = 0.75
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        at.active = True
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=0.0)
        bpy.ops.object.mode_set(mode="OBJECT")
        at = me.uv_layers["atlas"]
        art_ids = [tags.index(g) for g in art]
        for p in me.polygons:  # quem precisa de mais detalhe ocupa mais lugar
            k = 0.02 if own[p.index] in art_ids else res[p.index]
            if k != 1.0:
                for l in p.loop_indices:
                    at.data[l].uv = at.data[l].uv * k
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=texel_margin, margin_method="FRACTION")
        bpy.ops.object.mode_set(mode="OBJECT")
        sc = bpy.context.scene
        sc.render.engine = "CYCLES"
        sc.cycles.device = "CPU"
        sc.cycles.use_denoising = False
        sc.render.bake.margin = 12
        paths = {}
        for kind in ("cor", "orm", "relevo"):
            img = bpy.data.images.new(self.name + "_" + kind, side, side)
            if kind != "cor":
                img.colorspace_settings.name = "Non-Color"
            sc.cycles.samples = samples if kind != "relevo" else max(2, samples // 2)
            for n in names:
                q = MATS[n]
                nt = q["m"].node_tree
                q["tgt"].image = img
                nt.nodes.active = q["tgt"]
                if kind == "relevo":
                    nt.links.new(q["pr"].outputs[0], q["out"].inputs[0])
                else:
                    q["g"].put(q["em"].inputs[0], q["col"] if kind == "cor" else q["orm"])
                    nt.links.new(q["em"].outputs[0], q["out"].inputs[0])
            bpy.ops.object.bake(type="NORMAL" if kind == "relevo" else "EMIT", margin=12)
            sc.render.image_settings.file_format = "JPEG"
            sc.render.image_settings.quality = quality
            path = os.path.join(out, "tex", "%s_%s.jpg" % (self.name, kind))
            os.makedirs(os.path.dirname(path), exist_ok=True)
            img.filepath_raw = path
            img.file_format = "JPEG"
            img.save()
            paths[kind] = path
        # material final, so com imagens
        def final(name, cor, orm=None, rel=None, rough=0.8):
            m = bpy.data.materials.new(name)
            m.use_nodes = True
            nt = m.node_tree
            pr = nt.nodes["Principled BSDF"]
            pr.inputs["Roughness"].default_value = rough
            def tex(path, data):
                t = nt.nodes.new("ShaderNodeTexImage")
                t.image = bpy.data.images.load(path)
                if data:
                    t.image.colorspace_settings.name = "Non-Color"
                return t
            nt.links.new(tex(cor, False).outputs[0], pr.inputs["Base Color"])
            if orm:
                s = nt.nodes.new("ShaderNodeSeparateColor")
                nt.links.new(tex(orm, True).outputs[0], s.inputs[0])
                nt.links.new(s.outputs[1], pr.inputs["Roughness"])
                nt.links.new(s.outputs[2], pr.inputs["Metallic"])
            if rel:
                nm = nt.nodes.new("ShaderNodeNormalMap")
                nt.links.new(tex(rel, True).outputs[0], nm.inputs["Color"])
                nt.links.new(nm.outputs[0], pr.inputs["Normal"])
            return m
        main = final(self.name, paths["cor"], paths["orm"], paths["relevo"])
        made = {}
        for ti, tag in enumerate(tags):
            b = bmesh.new()
            b.from_mesh(me)
            lay = b.faces.layers.int["dono"]
            bmesh.ops.delete(b, geom=[f for f in b.faces if f[lay] != ti], context="FACES")
            if not b.faces:
                b.free()
                continue
            org = Vector(groups[tag][0]) if tag in groups else Vector((0, 0, 0))
            for v in b.verts:
                v.co -= org
            nm = bpy.data.meshes.new(tag or self.name)
            b.to_mesh(nm)
            b.free()
            nm.materials.clear()
            nm.materials.append(final(self.name + "_" + tag, art[tag]) if tag in art else main)
            nm.polygons.foreach_set("material_index", [0] * len(nm.polygons))
            nm.uv_layers.remove(nm.uv_layers["atlas" if tag in art else "img"])
            for x in ("grain", "dono"):
                nm.attributes.remove(nm.attributes[x])
            nm.use_auto_smooth = True
            nm.auto_smooth_angle = 0.75
            o = bpy.data.objects.new(tag or self.name, nm)
            sc.collection.objects.link(o)
            o.location = org
            made[tag] = o
        for tag, o in made.items():
            up = made.get(groups[tag][1]) if tag in groups else (made.get("") if tag else None)
            if up:
                o.parent = up
                over = groups[tag][1] if tag in groups else ""
                if over:
                    o.location = o.location - Vector(groups[over][0])
        bpy.data.objects.remove(ob)
        bpy.ops.object.select_all(action="DESELECT")
        for o in made.values():
            o.select_set(True)
        glb = os.path.join(out, self.name + ".glb")
        bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_image_format="JPEG", export_jpeg_quality=quality, export_yup=True, export_apply=True)
        occlude(glb)
        lo = np.array([v[:] for p in self.parts for v in p.vs])
        size = np.ptp(lo, axis=0)
        print("OK %s tris %d  LxPxA %.3f x %.3f x %.3f  min %s" % (self.name, self.tris(), size[0], size[1], size[2], lo.min(0).round(3)))
        for o in made.values():
            bpy.data.objects.remove(o)


def occlude(path):
    """Diz ao GLB que o vermelho da textura de aspereza e a sombra de contato."""
    d = open(path, "rb").read()
    n = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20:20 + n])
    for m in j["materials"]:
        t = m.get("pbrMetallicRoughness", {}).get("metallicRoughnessTexture")
        if t:
            m["occlusionTexture"] = {"index": t["index"]}
    s = json.dumps(j, separators=(",", ":")).encode()
    s += b" " * (-len(s) % 4)
    rest = d[20 + n:]
    open(path, "wb").write(d[:8] + struct.pack("<I", 20 + len(s) + len(rest)) + struct.pack("<I", len(s)) + b"JSON" + s + rest)


def begin():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def extrude(piece, poly, depth, at, mat, m=None, axis="y", res=1.0, shear=0.0, long=0):
    """Contorno 2D (x, z) com espessura em y, centrado. shear: abre a base (x += shear * -z)."""
    n = len(poly)
    vs, gr = [], []
    for s in (-0.5, 0.5):
        for x, z in poly:
            v = Vector((x, s * depth, z)) if axis == "y" else Vector((s * depth, x, z))
            if shear:
                if axis == "y":
                    v.x += shear * -z
                else:
                    v.x += shear * -z
            if m:
                v = m @ v
            vs.append(v + Vector(at))
            gr.append(Vector((z, x, s * depth)) if long else Vector((x, z, s * depth)))
    area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    front = list(range(n)) if (area > 0) == (axis == "y") else list(range(n))[::-1]
    fs = [front, [n + i for i in front][::-1]]
    for k in range(n):
        a, b = front[k], front[(k + 1) % n]
        fs.append([b, a, n + a, n + b])
    return piece.add(vs, fs, mat, gr, res, smooth=False)


def ribbon(piece, pts, wide, mat, normal=None, thick=0.0025, res=1.0, lace=False):
    """Tira chata seguindo os pontos. normal: lista de direcoes para fora."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    vs, gr, fs = [], [], []
    run = 0.0
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        o = Vector(normal[i] if isinstance(normal, list) else normal or (0, -1, 0))
        o = (o - d * o.dot(d)).normalized()
        s = d.cross(o)
        if i:
            run += (p - pts[i - 1]).length
        for a, b in ((-1, 1), (1, 1), (1, 0), (-1, 0)):
            vs.append(p + s * a * wide / 2 + o * b * thick)
            gr.append(Vector((run, a * wide / 2, b * thick)))
    for i in range(n - 1):
        for k in ((3, 0, 1) if lace else range(4)):
            a, b = i * 4 + k, i * 4 + (k + 1) % 4
            fs.append([a, b, b + 4, a + 4])
    if lace:
        return piece.add(vs, fs, mat, gr, res)
    fs.append([3, 2, 1, 0])
    fs.append([(n - 1) * 4 + k for k in range(4)])
    return piece.add(vs, fs, mat, gr, res)
