"""Versao leve da pedra do rio (mesma textura), para as muitas pedras pequenas
do leito. Uso: blender -b --python-exit-code 1 -P tools/river/pedra_leve.py -- assets/river"""
import bpy, sys

OUT = sys.argv[sys.argv.index("--") + 1]
FACES = 120

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=OUT + "/r1_pedra_rio.glb")
o = next(o for o in bpy.context.scene.objects if o.type == "MESH")
bpy.context.view_layer.objects.active = o
o.select_set(True)
m = o.modifiers.new("leve", "DECIMATE")
m.ratio = FACES / sum(len(p.vertices) - 2 for p in o.data.polygons)
bpy.ops.object.modifier_apply(modifier=m.name)
o.data.materials.clear()
print("faces", sum(len(p.vertices) - 2 for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=OUT + "/r1_pedra_leve.glb", export_format="GLB", use_selection=True, export_materials="NONE")
