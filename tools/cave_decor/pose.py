"""Poe um personagem com esqueleto Mixamo numa pose parada e exporta a malha
ja dobrada (sem ossos: e so decoracao). O original nao e alterado.
Uso: blender -b -P pose.py -- entrada.glb saida.glb prisioneiro|conselheiro|aranha
Eixos do Blender: Z para cima, o personagem olha para -Y, a esquerda dele e +X."""
import sys
import bpy
from mathutils import Vector, Matrix, Quaternion

SRC, OUT, WHO = sys.argv[sys.argv.index("--") + 1:][:3]
V = Vector

# osso -> para onde ele aponta. A ordem importa: pai antes do filho.
POSES = {
    # sentado junto a parede, joelho direito erguido, ombros baixos, queixo firme
    "prisioneiro": {
        "hips": (0.0, 0.0, 0.165),
        "lean": -9.0,  # o tronco encosta para tras (graus)
        "bones": [
            ("Spine1", (0.0, -0.02, 1.0)), ("Spine2", (0.0, -0.16, 1.0)),
            ("Neck", (0.02, -0.28, 0.96)), ("Head", (0.03, -0.03, 1.0)),
            ("LeftShoulder", (0.95, 0.0, -0.05)), ("RightShoulder", (-0.95, 0.0, -0.05)),
            ("RightUpLeg", (-0.2, -0.70, 0.69)), ("RightLeg", (0.0, -0.50, -0.87)), ("RightFoot", (-0.1, -0.9, -0.42)),
            ("LeftUpLeg", (0.50, -0.86, -0.06)), ("LeftLeg", (-0.86, -0.50, -0.03)), ("LeftFoot", (-0.6, -0.75, 0.25)),
            ("RightArm", (-0.28, -0.70, -0.66)), ("RightForeArm", (0.10, -0.90, 0.42)), ("RightHand", (0.0, -0.55, -0.83)),
            ("LeftArm", (0.42, -0.06, -0.90)), ("LeftForeArm", (-0.02, -0.92, -0.38)), ("LeftHand", (-0.05, -0.95, -0.25)),
        ],
        "curl": {"Right": 38.0, "Left": 16.0},
    },
    # de pe, vertical e imovel; bracos junto ao casaco
    "conselheiro": {
        "hips": (0.0, 0.02, 1.02),
        "lean": 0.0,
        "bones": [
            ("LeftShoulder", (0.97, 0.0, -0.12)), ("RightShoulder", (-0.97, 0.0, -0.12)),
            ("LeftArm", (0.17, 0.0, -0.985)), ("LeftForeArm", (0.10, -0.10, -0.99)), ("LeftHand", (0.02, -0.16, -0.987)),
            ("RightArm", (-0.17, 0.0, -0.985)), ("RightForeArm", (-0.08, -0.28, -0.956)), ("RightHand", (0.0, -0.3, -0.954)),
            ("Head", (0.0, -0.03, 1.0)),
        ],
        "curl": {"Right": 22.0, "Left": 30.0},
    },
}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
mesh = next(o for o in bpy.data.objects if o.type == "MESH" and o.find_armature())
pose = POSES.get(WHO)


def bone(name):
    return arm.pose.bones["mixamorig:" + name]


def turn(pb, q):
    """Gira o osso (e os filhos) em volta da propria raiz."""
    head = pb.head.copy()
    pb.matrix = Matrix.Translation(head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-head) @ pb.matrix
    bpy.context.view_layer.update()


def aim(name, to):
    pb = bone(name)
    turn(pb, (pb.tail - pb.head).rotation_difference(V(to).normalized()))


def spider():
    """Recolhida: joelhos altos, pontas voltadas para dentro, abdomen erguido."""
    bpy.context.view_layer.update()
    aim2 = lambda pb, to: turn(pb, (pb.tail - pb.head).rotation_difference(V(to).normalized()))
    ab = arm.pose.bones["Abdomen"]
    aim2(ab, (0.0, 0.8, 0.6))
    up = V((0, 0, 1))
    for side in "RL":
        for n in range(1, 5):
            legs = [arm.pose.bones["Leg_%s%d_%s" % (side, n, p)] for p in ("Coxa", "Femur", "Tibia", "Tarsus")]
            u = legs[3].tail - legs[0].head
            u.z = 0
            u.normalize()
            aim2(legs[1], u * 0.42 + up * 0.9)
            aim2(legs[2], u * 0.72 - up * 0.7)
            aim2(legs[3], u * -0.05 - up)
            for k, pb in ((2, legs[2]), (4, legs[3])):
                q = pb.head if k == 2 else pb.tail
                print("PONTO %s%d_%d (%.3f, %.3f, %.3f)" % (side, n, k, q.x, q.z, -q.y))


if WHO == "aranha":
    spider()
else:
    hips = bone("Hips")
    m = hips.matrix.copy()
    m.translation = V(pose["hips"])
    hips.matrix = m
    bpy.context.view_layer.update()
    turn(hips, Quaternion((1, 0, 0), pose["lean"] * 3.14159 / 180.0))
    # as pernas nao acompanham a inclinacao: sao apontadas depois
    for name, to in pose["bones"]:
        aim(name, to)
    for side, deg in pose["curl"].items():  # dedos meio fechados
        for finger in ("Index", "Middle", "Ring", "Pinky"):
            for joint in (1, 2, 3):
                pb = bone("%sHand%s%d" % (side, finger, joint))
                d = (pb.tail - pb.head).normalized()
                down = V((0, 0, -1)) - d * d.dot(V((0, 0, -1)))
                if down.length > 0.05:
                    turn(pb, Quaternion(d.cross(down.normalized()), deg * 3.14159 / 180.0))

    for name in ("LeftHand", "RightHand", "Head", "LeftArm", "LeftForeArm"):
        h = bone(name).head
        print("PONTO", name, "(%.3f, %.3f, %.3f)" % (h.x, h.z, -h.y))  # ja nos eixos do Godot

deps = bpy.context.evaluated_depsgraph_get()
baked = bpy.data.meshes.new_from_object(mesh.evaluated_get(deps), depsgraph=deps)
baked.transform(mesh.matrix_world)
obj = bpy.data.objects.new(WHO, baked)
bpy.context.scene.collection.objects.link(obj)
for o in list(bpy.data.objects):
    if o is not obj:
        bpy.data.objects.remove(o)
low = min(v.co.z for v in baked.vertices)
print("PONTO chao", "%.3f" % low, "tris", sum(len(p.vertices) - 2 for p in baked.polygons))
for img in bpy.data.images:
    if img.size[0] > 1024:
        img.scale(1024, 1024)
        img.pack()
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=88, export_yup=True)
