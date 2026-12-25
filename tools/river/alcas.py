"""Alcas do tunel do cais (roda no Blender):
blender -b --python-exit-code 1 -P tools/river/alcas.py -- <p3_alca_inteira.glb> <p3_alca_cortada.glb> <pasta de saida>
As duas pecas dividem ferragem, no e textura: junta tudo num atlas so e exporta
a inteira, a inteira com um rebite trocado (_b) e a cortada."""
import bpy, sys, os

WHOLE, CUT, OUT = sys.argv[sys.argv.index("--") + 1:][:3]
SIDE = 1024
bpy.ops.wm.read_factory_settings(use_empty=True)


def load(path):
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in old]
    bpy.context.view_layer.update()
    obs = [o for o in new if o.type == "MESH"]
    place = {o: o.matrix_world.copy() for o in obs}
    for o in obs:
        o.data = o.data.copy()
        o.parent = None
        o.data.transform(place[o])
        o.matrix_world = o.matrix_world.Identity(4)
        for i, l in enumerate(o.data.uv_layers):
            l.name = "UVMap" if i == 0 else "UV%d" % i
    return obs


cut = load(CUT)
whole = load(WHOLE)
rope = next(o for o in whole if o.name.startswith("Alça contínua"))
for o in whole:
    if o is not rope:
        bpy.data.objects.remove(o)
OWN = ("Fragmento", "Ponta curta", "Retalho", "Remendo", "Ponto diagonal", "Borda")
shared = [o for o in cut if not o.name.startswith(OWN)]
own = [o for o in cut if o.name.startswith(OWN)]
rivet = next(o for o in shared if o.name.startswith("Rebite de ferro.003"))
every = shared + own + [rope]


def pick(obs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


for o in every:  # o cordao fininho da uniao nao precisa de tantas faces
    if o.name.startswith(("União", "Ponto diagonal")):
        pick([o])
        m = o.modifiers.new("d", "DECIMATE")
        m.ratio = 0.5
        bpy.ops.object.modifier_apply(modifier="d")
    o.data.uv_layers.new(name="atlas")
    o.data.uv_layers["atlas"].active = True
pick(every)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004)
bpy.ops.object.mode_set(mode="OBJECT")

col = bpy.data.images.new("cor", SIDE, SIDE)
nor = bpy.data.images.new("relevo", SIDE, SIDE)
nor.colorspace_settings.name = "Non-Color"
targets = []
for m in {s.material for o in every for s in o.material_slots}:
    nt = m.node_tree
    pr = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    for n in nt.nodes:  # as texturas seguem lendo a UV original
        if n.type == "TEX_IMAGE" and not n.inputs[0].links:
            u = nt.nodes.new("ShaderNodeUVMap")
            u.uv_map = "UVMap"
            nt.links.new(u.outputs[0], n.inputs[0])
        if n.type == "UVMAP" or n.type == "NORMAL_MAP":
            n.uv_map = "UVMap"
    em = nt.nodes.new("ShaderNodeEmission")
    base = pr.inputs["Base Color"]
    if base.links:
        src = base.links[0].from_socket
    else:
        c = nt.nodes.new("ShaderNodeRGB")
        c.outputs[0].default_value = base.default_value
        src = c.outputs[0]
    if m.name.startswith("Cânhamo"):  # o meio da corda, liso e claro de tanta mao
        geo, sep = nt.nodes.new("ShaderNodeNewGeometry"), nt.nodes.new("ShaderNodeSeparateXYZ")
        ramp, mix = nt.nodes.new("ShaderNodeMapRange"), nt.nodes.new("ShaderNodeMixRGB")
        nt.links.new(geo.outputs["Position"], sep.inputs[0])
        nt.links.new(sep.outputs["Z"], ramp.inputs["Value"])
        for k, v in zip(("From Min", "From Max", "To Min", "To Max"), (-0.27, -0.375, 0.0, 0.6)):
            ramp.inputs[k].default_value = v
        nt.links.new(ramp.outputs[0], mix.inputs[0])
        nt.links.new(src, mix.inputs[1])
        mix.inputs[2].default_value = (0.6, 0.47, 0.3, 1)
        src = mix.outputs[0]
    nt.links.new(src, em.inputs[0])
    img = nt.nodes.new("ShaderNodeTexImage")
    nt.nodes.active = img
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    targets.append((nt, pr, em, img, out))
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = 1
sc.cycles.use_denoising = False
sc.render.bake.margin = 32  # sem fundo preto entre as pecas: de longe escureceria as beiras
pick(every)  # uma peca so na pintura: a margem de uma nao cobre a vizinha
bpy.ops.object.duplicate()
bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
bpy.ops.object.join()
whole_set = bpy.context.view_layer.objects.active
for image, kind in ((col, "EMIT"), (nor, "NORMAL")):
    for nt, pr, em, img, out in targets:
        img.image = image
        nt.links.new((em if kind == "EMIT" else pr).outputs[0], out.inputs[0])
    bpy.ops.object.bake(type=kind)
bpy.data.objects.remove(whole_set)
sc.render.image_settings.file_format = "JPEG"
sc.render.image_settings.quality = 92
for image, name in ((col, "cor"), (nor, "relevo")):
    image.filepath_raw = os.path.join(OUT, "p3_alca_%s.jpg" % name)
    image.file_format = "JPEG"
    image.save()


def export(obs, name, new_rivet=False):
    pick(obs)
    bpy.ops.object.duplicate()
    dup = list(bpy.context.selected_objects)
    if new_rivet:
        r = next(o for o in dup if o.name.startswith("Rebite de ferro.") and (o.data.vertices[0].co - rivet.data.vertices[0].co).length < 1e-5)
        n = len(r.data.vertices)
        mid = sum((v.co for v in r.data.vertices), r.data.vertices[0].co * 0) / n
        for v in r.data.vertices:  # maior, quase quadrado: outro ferreiro
            d = v.co - mid
            k = max(abs(d.x), abs(d.z)) / max((d.x ** 2 + d.z ** 2) ** 0.5, 1e-6)
            v.co = mid + type(d)((d.x * 1.3 / max(k, 0.7), d.y * 1.15, d.z * 1.3 / max(k, 0.7)))
    bpy.context.view_layer.objects.active = dup[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.data.uv_layers.remove(ob.data.uv_layers["UVMap"])
    ob.data.materials.clear()
    for a in list(ob.data.color_attributes):
        ob.data.color_attributes.remove(a)
    ob.name = ob.data.name = name
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB", use_selection=True, export_materials="NONE", export_tangents=False, export_yup=True)
    print("OK", name, sum(len(p.vertices) - 2 for p in ob.data.polygons))
    bpy.data.objects.remove(ob)


export(shared + [rope], "p3_alca_inteira")
export(shared + [rope], "p3_alca_inteira_b", True)
export(shared + own, "p3_alca_cortada")
