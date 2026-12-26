"""Poe um personagem com esqueleto Mixamo nos eixos do esqueleto do samurai.

As animacoes do jogo sao rotacoes gravadas para o samurai. Aqui cada osso do modelo
novo ganha a direcao e os eixos do osso igual do samurai, mas guarda o comprimento
dele: o corpo continua com as proporcoes originais e se mexe com tudo o que ja existe.

Uso: python3 tools/protagonista/converter.py <entrada.glb> <saida.glb>
Saem duas superficies: 0 = corpo, 1 = cabeca e pescoco (que os trajes aproveitam).
Precisa de numpy e pillow. Depois: godot --headless --import
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "trajes"))
from glb import BASE, KIND, Glb  # noqa: E402

NEXT = {"Spine": "Spine1", "Spine1": "Spine2", "Spine2": "Neck", "Neck": "Head"}
for _s in ("Left", "Right"):
    NEXT.update({_s + a: _s + b for a, b in (("Shoulder", "Arm"), ("Arm", "ForeArm"), ("ForeArm", "Hand"), ("UpLeg", "Leg"), ("Leg", "Foot"))})
    for _f in ("Thumb", "Index", "Middle", "Ring", "Pinky"):
        NEXT.update({"%sHand%s%d" % (_s, _f, i): "%sHand%s%d" % (_s, _f, i + 1) for i in (1, 2)})


def joints(g):
    """nome -> matriz do osso parado, e a ordem e os pais."""
    nodes = g.j["nodes"]
    up = {c: i for i, d in enumerate(nodes) for c in d.get("children", [])}

    def world(i):
        return (world(up[i]) if i in up else np.eye(4)) @ g.matrix(i)
    ids = g.j["skins"][0]["joints"]
    name = {i: nodes[i]["name"].split(":")[-1] for i in ids}
    return {name[i]: world(i) for i in ids}, [name[i] for i in ids], {name[i]: name.get(up.get(i)) for i in ids}


def unit(v):
    return v / np.linalg.norm(v)


def swing(a, b):
    """Menor giro que leva a direcao a para b."""
    a, b = unit(a), unit(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def frame(a, b):
    x = unit(a)
    z = unit(np.cross(x, b))
    return np.stack([x, np.cross(z, x), z], 1)


def main(src, dst):
    base, g = Glb(BASE), Glb(src)
    A, _, _ = joints(base)
    B, order, up = joints(g)
    a = {k: m[:3, 3] for k, m in A.items()}
    b = {k: m[:3, 3] for k, m in B.items()}
    turn = {}
    for k in order:
        if k in NEXT:
            turn[k] = swing(b[NEXT[k]] - b[k], a[NEXT[k]] - a[k])
        elif k.endswith("Hand"):  # direcao dos dedos e lado da palma
            def f(p):
                return frame(p[k + "Middle1"] - p[k], p[k + "Index1"] - p[k + "Pinky1"])
            turn[k] = f(a) @ f(b).T
        elif k.endswith("Foot"):  # so o rumo do pe: a sola fica no chao
            t = k.replace("Foot", "ToeBase")
            flat = np.array([1, 0, 1])
            turn[k] = swing((b[t] - b[k]) * flat, (a[t] - a[k]) * flat)
        else:  # quadril e cabeca ficam; pontas acompanham o pai
            turn[k] = np.eye(3) if k in ("Hips", "Head") else turn[up[k]]
    at = {}
    for k in order:
        at[k] = b[k] if up[k] is None else at[up[k]] + turn[up[k]] @ (b[k] - b[up[k]])

    p = g.j["meshes"][0]["primitives"][0]
    at_ = p["attributes"]
    P, N, U = (g.acc(at_[k]).astype(float) for k in ("POSITION", "NORMAL", "TEXCOORD_0"))
    J, W = g.acc(at_["JOINTS_0"]).astype(int), g.acc(at_["WEIGHTS_0"]).astype(float)
    W /= W.sum(1, keepdims=True)
    I = g.acc(p["indices"]).reshape(-1, 3).astype(int)
    R = np.stack([turn[k] for k in order])
    T = np.stack([at[k] - turn[k] @ b[k] for k in order])
    Q = sum(W[:, i, None] * (np.einsum("nij,nj->ni", R[J[:, i]], P) + T[J[:, i]]) for i in range(4))
    M = sum(W[:, i, None] * np.einsum("nij,nj->ni", R[J[:, i]], N) for i in range(4))
    M /= np.linalg.norm(M, axis=1, keepdims=True)
    low = Q[:, 1].min()
    # pes no chao e o tronco no mesmo prumo do samurai
    go = np.array([0, -low, np.mean([a[k][2] - at[k][2] for k in ("LeftUpLeg", "RightUpLeg", "Neck", "LeftArm", "RightArm")])])
    Q += go
    at = {k: v + go for k, v in at.items()}
    at["Hips"] = a["Hips"]  # os movimentos gravam a posicao do quadril do samurai
    print("altura %.3f; coxa a %.3f (samurai %.3f)" % (Q[:, 1].max(), at["LeftUpLeg"][1], a["LeftUpLeg"][1]))

    # eixo da cabeca a mesma distancia do rosto que no samurai: elmos e mascaras contam com isso
    at["Head"] = at["Head"] - [0, 0, .025]
    for k in ("Neck", "Head", "LeftArm", "LeftForeArm", "LeftHand", "LeftUpLeg", "LeftLeg", "LeftFoot"):
        print("%-12s" % k, at[k].round(3), a[k].round(3))

    blob, views, accs = bytearray(), [], []

    def add(data):
        blob.extend(b"\0" * (-len(blob) % 4))
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)})
        blob.extend(data)
        return len(views) - 1

    def acc(arr, kind, code):
        arr = np.ascontiguousarray(np.asarray(arr).astype(KIND[code]))
        d = {"bufferView": add(arr.tobytes()), "componentType": code, "count": len(arr), "type": kind}
        if kind == "VEC3":
            d.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
        accs.append(d)
        return len(accs) - 1

    # esqueleto: os nos do samurai (mesmos nomes, eixos e caminho), nas medidas do novo
    nodes = json.loads(json.dumps(base.j["nodes"]))
    ids = base.j["skins"][0]["joints"]
    up_b = {c: i for i, d in enumerate(nodes) for c in d.get("children", [])}
    rest, binds = {}, []
    for i in ids:
        k = nodes[i]["name"].split(":")[-1]
        m = np.eye(4)
        m[:3, :3] = A[k][:3, :3] / np.linalg.norm(A[k][:3, :3], axis=0)
        m[:3, 3] = at[k]
        rest[i] = m
    for i in ids:
        if up_b.get(i) in rest:
            nodes[i].pop("matrix", None)
            nodes[i]["translation"] = (np.linalg.inv(rest[up_b[i]]) @ rest[i])[:3, 3].tolist()
        binds.append(np.linalg.inv(rest[i]).T.reshape(-1))
    slot = {nodes[i]["name"].split(":")[-1]: n for n, i in enumerate(ids)}
    J = np.array([slot[k] for k in order])[J]

    # cabeca e pescoco: a parte que sai da gola dos trajes
    C = Q[I].mean(1)
    neck = at["Neck"]
    r = np.hypot(C[:, 0], C[:, 2] - neck[2])
    head = (C[:, 1] > neck[1] + .055) & (np.abs(C[:, 0]) < .16) | (C[:, 1] > neck[1] - .06) & (r < .088)
    prims = []
    for keep in (~head, head):
        tri = I[keep]
        use, tri = np.unique(tri, return_inverse=True)
        prims.append({"attributes": {"POSITION": acc(Q[use], "VEC3", 5126), "NORMAL": acc(M[use], "VEC3", 5126), "TEXCOORD_0": acc(U[use], "VEC2", 5126),
                                     "JOINTS_0": acc(J[use], "VEC4", 5123), "WEIGHTS_0": acc(W[use], "VEC4", 5126)},
                      "indices": acc(tri.reshape(-1, 1), "SCALAR", 5125), "material": 0 if keep is not head else 1})
    images = []

    def tex(ref):
        o = io.BytesIO()
        im = np.asarray(g.image(ref["index"]).convert("RGB")).astype(float)
        if len(images) == 1:  # a pele veio polida demais: brilhava como plastico
            im[..., 1] = 255 - (255 - im[..., 1]) * .5
        Image.fromarray(im.round().astype("uint8")).save(o, "JPEG", quality=94)
        images.append({"name": ("cor", "orm", "relevo")[len(images)], "mimeType": "image/jpeg", "bufferView": add(o.getvalue())})
        return {"index": len(images) - 1}
    old = g.j["materials"][p["material"]]
    pbr = old["pbrMetallicRoughness"]
    look = {"pbrMetallicRoughness": {"baseColorTexture": tex(pbr["baseColorTexture"]), "metallicRoughnessTexture": tex(pbr["metallicRoughnessTexture"])}, "normalTexture": tex(old["normalTexture"])}
    j = {"asset": {"version": "2.0", "generator": "converter.py"}, "scene": 0, "scenes": base.j["scenes"], "nodes": nodes,
         "meshes": [{"name": "Protagonista", "primitives": prims}], "materials": [{"name": "corpo", **look}, {"name": "cabeca", **look}],
         "skins": [{**base.j["skins"][0], "inverseBindMatrices": acc(np.array(binds), "MAT4", 5126)}],
         "samplers": [{}], "textures": [{"source": i, "sampler": 0} for i in range(len(images))], "images": images,
         "accessors": accs, "bufferViews": views}
    blob.extend(b"\0" * (-len(blob) % 4))
    j["buffers"] = [{"byteLength": len(blob)}]
    text = json.dumps(j, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(dst, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    print("ok: %s, %d triangulos no corpo, %d na cabeca" % (dst, (~head).sum(), head.sum()))


if __name__ == "__main__":
    main(*sys.argv[1:3])
