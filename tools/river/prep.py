"""Prepara os modelos do rio para o celular (roda no Blender):
blender -b -P tools/river/prep.py -- <pasta com os GLBs> <pasta de saida> [nomes]
Cada peca vira uma malha leve (GLB sem imagem) + textura de cor + textura de relevo."""
import bpy, sys, os
import numpy as np

SRC, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
ONLY = sys.argv[sys.argv.index("--") + 3:]
# nome: (triangulos, lado da textura, escala por eixo do glTF, nome da textura)
SET = {
    "r1_peixe_prateado": (520, 512, (1, 1, 1), None),
    "r1_peixe_cobre": (700, 512, (1, 1, 1), None),
    "r1_carpa_branca": (3200, 1024, (1, 1, 1), None),
    "r1_cagado": (2600, 512, (1, 1, 1), None),
    "r1_caranguejo": (2000, 512, (1, 1, 1), None),
    "r1_lagostim": (2000, 512, (1, 1, 1), None),
    "r1_raiz_arqueada": (5200, 1024, (1, 1, 1), "r1_madeira"),
    "r1_tronco_musgo": (1800, 1024, (1, 2.1, 2.2), "r1_madeira"),
    "r1_pedra_rio": (700, 1024, (1, 1, 1), None),
    "r1_carroca_ponte": (6500, 1024, (1, 1, 1), None),
    "r2_leao_proa": (3600, 1024, (1, 1, 1), None),
    "r2_caixa_carga": (1000, 1024, (1, 1, 1), None),
    "r2_barril": (1500, 1024, (1, 1, 1), None),
    "r2_anfora": (1000, 512, (1, 1, 1), None),
    "r2_machado_guerra": (1000, 512, (1, 1, 1), None),
    "r2_machado_leao": (4200, 1024, (1, 1, 1), None),
    "r2_armadura": (3000, 1024, (1, 1, 1), None),
    "r2_escudo_leao": (2800, 1024, (1, 1, 1), None),
    "r2_bau_fechado": (2400, 1024, (1, 1, 1), "r2_bau"),
    "r2_bau_aberto": (3000, 1024, (1, 1, 1), "r2_bau"),
    "r2_algas_casco": (320, 64, (1, 1, 1), None),
    "r2_moedas_gemas": (2200, 512, (1, 1, 1), None),
    "r3_deusa_concha": (10000, 2048, (1, 1, 1), None),
    "r3_fragmento_marmore": (600, 512, (1, 1, 1), None),
    "r3_raiz_coluna": (2600, 512, (1, 1, 1), None),
    "r3_raizes_arco": (1312, 512, (1, 1, 1), None),
    "r3_perola_deusa": (2000, 256, (1, 1, 1), None),
}
# pecas de ferro e ouro: levam tambem a textura de brilho (G aspereza, B metal)
METAL = ["r2_machado_guerra", "r2_machado_leao", "r2_armadura", "r2_escudo_leao", "r2_moedas_gemas", "r2_leao_proa", "r2_bau_aberto"]
# forros e alcas de outro material passam a usar um pedaco liso da textura principal (u, v, largura, altura)
PATCH = {"r2_bau_aberto": (0.545, 0.60, 0.095, 0.14), "r2_escudo_leao": (0.05, 0.565, 0.5, 0.04)}


def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)  # linha 0 = v 0


def fix_color(name, img, oak):
    """Consertos de cor, sobre a textura original."""
    a = pixels(img)
    h, w = a.shape[:2]
    if name == "r2_caixa_carga":  # apaga as letras gravadas: cobre com a mesma tabua, mais abaixo
        for u0, u1 in [(0.012, 0.152), (0.238, 0.375)]:
            x0, x1 = int(u0 * w), int(u1 * w)
            y0, y1 = int((1 - 0.852) * h), int((1 - 0.712) * h)
            up = a[int((1 - 0.712 + 0.004) * h):int((1 - 0.712 + 0.004) * h) + (y1 - y0), x0:x1].copy()
            k = np.minimum(np.minimum(np.linspace(0, 12, x1 - x0), np.linspace(12, 0, x1 - x0))[None, :], np.minimum(np.linspace(0, 12, y1 - y0), np.linspace(12, 0, y1 - y0))[:, None]).clip(0, 1)[..., None]
            a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - k) + up * k
    if name.startswith("r2_bau"):  # ferrugem laranja acesa vira ferrugem velha
        c = a[..., :3]
        top, low = c.max(-1), c.min(-1)
        k = np.clip(((top - low) / (top + 1e-4) - 0.38) / 0.22, 0, 1) * np.clip((top - 0.22) / 0.14, 0, 1)
        old = (c.mean(-1, keepdims=True) * 0.45 + 0.06) * np.array([1.25, 0.95, 0.7], np.float32)
        a[..., :3] = c * (1 - k[..., None]) + old * k[..., None]
        if oak:
            o = pixels(oak)
            u, v, du, dv = PATCH["r2_bau_aberto"]
            ys, xs = np.arange(int(v * h), int((v + dv) * h)), np.arange(int(u * w), int((u + du) * w))
            t = o[(np.arange(len(ys)) * o.shape[0] // len(ys))][:, (np.arange(len(xs)) * o.shape[1] // len(xs))]
            a[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1] = t
    img.pixels.foreach_set(a.ravel())


def both_sides(ob):
    """O leao so existe num lado da lamina: repete esse lado no verso."""
    v = np.array([q.co[:] for q in ob.data.vertices])
    edge = v[v[:, 0] < v[:, 0].min() + 0.02]  # fio da lamina = meio da espessura
    mid = float(np.median(edge[:, 1]))
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.mesh.bisect(plane_co=(0, mid, 0), plane_no=(0, 1, 0), clear_outer=True, use_fill=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for q in ob.data.vertices:
        q.co.y -= mid
    m = ob.modifiers.new("m", "MIRROR")
    m.use_axis = (False, True, False)
    m.use_clip = True
    m.merge_threshold = 0.0008
    bpy.ops.object.modifier_apply(modifier="m")


def emblem(ob, out):
    """Leao pequeno, recortado do relevo do escudo: vai nos baus e nas armaduras."""
    import bmesh
    b = bmesh.new()
    b.from_mesh(ob.data)
    b.verts.ensure_lookup_table()
    ys = np.array([q.co.y for q in b.verts])
    print("escudo y", ys.min(), ys.max())
    # a chapa do escudo e curva: relevo = acima da frente medida na faixa vermelha
    keep = []
    for f in b.faces:
        c = f.calc_center_median()
        e = ((c.x / 0.165) ** 2 + ((c.z - EMB_Z) / 0.24) ** 2)
        if not (f.material_index == 0 and e < 1.0 and c.y < EMB_Y):
            keep.append(f)
    bmesh.ops.delete(b, geom=keep, context="FACES")
    me = bpy.data.meshes.new("r2_leao_pequeno")
    b.to_mesh(me)
    o = bpy.data.objects.new("r2_leao_pequeno", me)
    bpy.context.scene.collection.objects.link(o)
    v = np.array([q.co[:] for q in me.vertices])
    lo, hi = v.min(0), v.max(0)
    for q in me.vertices:  # 1 m de altura, costas em y = 0
        q.co = ((q.co.x - (lo[0] + hi[0]) / 2) / (hi[2] - lo[2]), (q.co.y - hi[1]) / (hi[2] - lo[2]), (q.co.z - (lo[2] + hi[2]) / 2) / (hi[2] - lo[2]))
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = min(1.0, 700 / max(1, sum(len(p.vertices) - 2 for p in me.polygons)))
    bpy.ops.object.modifier_apply(modifier="d")
    bpy.ops.object.shade_smooth()
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_materials="NONE", export_tangents=False, export_yup=True)
    print("OK r2_leao_pequeno", len(o.data.polygons))
    bpy.data.objects.remove(o)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


EMB_Y, EMB_Z = -0.03, 0.0


def hug(ob, radius):
    """A raiz veio como espiral solta: puxa cada trecho ate encostar num fuste de raio dado."""
    v = np.array([q.co[:] for q in ob.data.vertices])
    v0 = v.copy()
    for i in range(len(v)):  # engrossa em volta do proprio miolo
        near = np.linalg.norm(v0 - v0[i], axis=1) < 0.12
        m = v0[near].mean(0)
        v[i] = m + (v0[i] - m) * 1.7
    best = None
    for cx in np.linspace(-0.2, 0.2, 21):  # eixo em que a volta e mais redonda
        for cy in np.linspace(-0.2, 0.2, 21):
            s = np.hypot(v[:, 0] - cx, v[:, 1] - cy).std()
            if best is None or s < best[0]:
                best = (s, cx, cy)
    v[:, 0] -= best[1]
    v[:, 1] -= best[2]
    r, t = np.hypot(v[:, 0], v[:, 1]), np.arctan2(v[:, 1], v[:, 0])
    low = np.empty(len(v))
    for i in range(len(v)):  # face interna perto deste ponto
        d = np.abs((t - t[i] + np.pi) % (2 * np.pi) - np.pi) * r[i]
        low[i] = r[np.hypot(d, v[:, 2] - v[i, 2]) < 0.13].min()
    soft = np.empty(len(v))
    for i in range(len(v)):
        d = np.abs((t - t[i] + np.pi) % (2 * np.pi) - np.pi) * r[i]
        soft[i] = low[np.hypot(d, v[:, 2] - v[i, 2]) < 0.1].mean()
    out = radius - 0.012 + (r - soft)
    print("raiz: raio interno", low.min().round(3), low.max().round(3), "->", out.min().round(3), out.max().round(3))
    for q, a, b, z in zip(ob.data.vertices, out, t, v[:, 2]):
        q.co = (a * np.cos(b), a * np.sin(b), z)


def rounder(ob, k):
    """Perola quase esferica."""
    v = np.array([q.co[:] for q in ob.data.vertices])
    v -= (v.max(0) + v.min(0)) / 2
    r = np.linalg.norm(v, axis=1, keepdims=True)
    v *= (1 - k) + k * np.median(r) / r
    for q, p in zip(ob.data.vertices, v):
        q.co = p


def crumbs(ob, few):
    """Tira farelos soltos, menores que `few` faces."""
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.object.mode_set(mode="OBJECT")
    import bmesh
    b = bmesh.new()
    b.from_mesh(ob.data)
    seen, bad = set(), []
    for f in b.faces:
        if f in seen:
            continue
        isle, todo = [], [f]
        seen.add(f)
        while todo:
            g = todo.pop()
            isle.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h not in seen:
                        seen.add(h)
                        todo.append(h)
        if len(isle) < few:
            bad += isle
    print("farelos", len(bad))
    bmesh.ops.delete(b, geom=bad, context="FACES")
    b.to_mesh(ob.data)


def save(img, side, path):
    c = img  # uma copia perderia os consertos de cor
    c.scale(side, side)
    s = bpy.context.scene.render.image_settings
    s.file_format = "JPEG"
    s.quality = 92
    c.filepath_raw = path
    c.file_format = "JPEG"
    c.save()


for name, (tris, side, scale, tex) in SET.items():
    if ONLY and name not in ONLY:
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name + ".glb"))
    obs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    main = max(obs, key=lambda o: len(o.data.polygons))
    bpy.context.view_layer.update()
    place = {o: o.matrix_world.copy() for o in obs}  # tampa e dobradicas penduradas em outros nos
    for o in obs:
        o.data = o.data.copy()
        o.parent = None
        o.data.transform(place[o])
        o.matrix_world = o.matrix_world.Identity(4)
    bpy.context.view_layer.objects.active = main
    mat = main.data.materials[0]
    if len(obs) > 1:
        for o in obs:  # as UVs so se juntam com o mesmo nome
            for i, l in enumerate(o.data.uv_layers):
                l.name = "UVMap" if i == 0 else "UV%d" % i
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.scale = [a * b for a, b in zip(ob.scale, (scale[0], scale[2], scale[1]))]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # imagens do material principal
    col = nor = met = None
    for l in mat.node_tree.links:
        if l.to_node.type == "BSDF_PRINCIPLED" and l.to_socket.name == "Base Color":
            n = l.from_node
            while n.type != "TEX_IMAGE":
                n = n.inputs[0].links[0].from_node if n.inputs[0].links else n.inputs[6].links[0].from_node
            col = n.image
        if l.to_node.type == "NORMAL_MAP" and l.from_node.type == "TEX_IMAGE":
            nor = l.from_node.image
        if l.to_node.type == "SEPARATE_COLOR" and l.from_node.type == "TEX_IMAGE":
            met = l.from_node.image
    base = os.path.join(OUT, tex or name)
    if name.startswith("r2"):
        fix_color(name, col, next((i for i in bpy.data.images if "oak" in i.name), None))
    if name != "r2_bau_fechado":  # os dois baus dividem as texturas (o aberto traz tambem o forro)
        save(col, side, base + "_cor.jpg")
        if nor:
            save(nor, side, base + "_relevo.jpg")
        if name == "r2_bau_aberto":  # o forro e madeira: sem brilho de ferro
            m = pixels(met)
            u, w, du, dw = PATCH[name]
            h, l = m.shape[:2]
            m[int(w * h):int((w + dw) * h) + 1, int(u * l):int((u + du) * l) + 1, :3] = (0, 0.9, 0)
            met.pixels.foreach_set(m.ravel())
        if name in METAL:
            save(met, 512, base + "_metal.jpg")
    if name in PATCH:
        u, w, du, dw = PATCH[name]
        uv = ob.data.uv_layers.active.data
        co = np.array([q.co[:] for q in ob.data.vertices])
        lo, size = co.min(0), np.ptp(co, axis=0)
        main_i = ob.data.materials.find(mat.name)
        for p in ob.data.polygons:
            if p.material_index != main_i:
                k = int(np.argmax(np.abs(p.normal[:])))
                ax = [(1, 2), (0, 2), (0, 1)][k]
                for l in p.loop_indices:
                    t = (co[ob.data.loops[l].vertex_index] - lo) / size
                    uv[l].uv = (u + t[ax[0]] * du, w + t[ax[1]] * dw)
    if name == "r3_raiz_coluna":
        hug(ob, 0.53)
    if name == "r3_perola_deusa":
        rounder(ob, 0.8)
    if name == "r3_deusa_concha":
        crumbs(ob, 40)
    if name == "r2_machado_leao":
        both_sides(ob)
    if name == "r2_escudo_leao":
        emblem(ob, os.path.join(OUT, "r2_leao_pequeno.glb"))
    # solda as emendas (sem perder as UVs) e simplifica
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.object.mode_set(mode="OBJECT")
    now = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if now > tris:
        m = ob.modifiers.new("d", "DECIMATE")
        m.ratio = tris / now
        bpy.ops.object.modifier_apply(modifier="d")
    ob.data.materials.clear()
    for a in list(ob.data.color_attributes):
        ob.data.color_attributes.remove(a)
    ob.name = ob.data.name = name
    bpy.ops.object.shade_smooth()
    ob.data.use_auto_smooth = True
    ob.data.auto_smooth_angle = 1.05
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB", export_materials="NONE", export_tangents=False, export_yup=True)
    v = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3)
    print("OK", name, now, "->", sum(len(p.vertices) - 2 for p in ob.data.polygons), col.size[0], (v.max(0) - v.min(0)).round(2), v.min(0).round(2))
