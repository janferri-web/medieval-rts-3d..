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
}


def save(img, side, path):
    c = img.copy()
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
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    ob.scale = [a * b for a, b in zip(ob.scale, (scale[0], scale[2], scale[1]))]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # imagens do material principal
    mat = ob.data.materials[0]
    col = nor = None
    for l in mat.node_tree.links:
        if l.to_node.type == "BSDF_PRINCIPLED" and l.to_socket.name == "Base Color":
            n = l.from_node
            while n.type != "TEX_IMAGE":
                n = n.inputs[0].links[0].from_node if n.inputs[0].links else n.inputs[6].links[0].from_node
            col = n.image
        if l.to_node.type == "NORMAL_MAP" and l.from_node.type == "TEX_IMAGE":
            nor = l.from_node.image
    base = os.path.join(OUT, tex or name)
    save(col, side, base + "_cor.jpg")
    save(nor, side, base + "_relevo.jpg")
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
