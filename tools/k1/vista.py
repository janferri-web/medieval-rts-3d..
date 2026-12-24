"""Foto de conferencia de um ou mais GLBs: blender -b -P vista.py -- saida.png giro inclinacao a.glb [b.glb...]"""
import bpy, sys, math
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
out, yaw, pit = a[0], math.radians(float(a[1])), math.radians(float(a[2]))
x = 0.0
los, his = [], []
for f in a[3:]:
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in old]
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == "MESH" for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    for o in new:
        if not o.parent:
            o.location.x += x - lo.x
            o.location.z -= lo.z
    los.append(Vector((x, lo.y, 0)))
    his.append(Vector((x + hi.x - lo.x, hi.y, hi.z - lo.z)))
    x += hi.x - lo.x + 0.15
lo = Vector([min(p[i] for p in los) for i in range(3)])
hi = Vector([max(p[i] for p in his) for i in range(3)])
mid, size = (lo + hi) / 2, (hi - lo).length
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = 12
sc.cycles.use_denoising = False
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.66, 0.72, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.7
s = bpy.data.objects.new("s", bpy.data.lights.new("s", "AREA"))
s.data.energy = 60 * size * size
s.data.size = size
s.location = mid + Vector((-0.9, -0.9, 1.2)) * size
s.rotation_euler = (mid - s.location).to_track_quat("-Z", "Y").to_euler()
sc.collection.objects.link(s)
bpy.ops.mesh.primitive_plane_add(size=size * 9, location=(mid.x, mid.y, 0))
c = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
sc.collection.objects.link(c)
sc.camera = c
c.data.lens = 60
d = Vector((math.sin(yaw) * math.cos(pit), -math.cos(yaw) * math.cos(pit), math.sin(pit)))
c.location = mid + d * size * 1.75
c.rotation_euler = (mid - c.location).to_track_quat("-Z", "Y").to_euler()
sc.render.resolution_x = sc.render.resolution_y = 640
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
