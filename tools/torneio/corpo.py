"""Prepara um modelo do Tripo/Meshy para o jogo: confere esqueleto e faces e reduz
as texturas embutidas. Uso: corpo.py entrada.glb saida.glb [lado da textura=1024]"""
import io
import json
import struct
import sys

from PIL import Image

src, out = sys.argv[1:3]
side = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
data = open(src, "rb").read()
size = struct.unpack("<I", data[12:16])[0]
j = json.loads(data[20:20 + size])
blob = data[28 + size:]
joints = [j["nodes"][i].get("name", "") for s in j.get("skins", []) for i in s["joints"]]
tris = sum(j["accessors"][p["indices"]]["count"] // 3 for m in j["meshes"] for p in m["primitives"])
print("faces %d, ossos %d, malhas %d, materiais %d" % (tris, len(joints), len(j["meshes"]), len(j.get("materials", []))))
need = ["Hips", "Spine", "Head", "LeftArm", "LeftHand", "RightArm", "RightHand", "LeftUpLeg", "LeftFoot", "RightUpLeg", "RightFoot"]
lack = [n for n in need if "mixamorig:" + n not in joints]
if lack:
    sys.exit("esqueleto sem nomes Mixamo, faltam: " + ", ".join(lack))
swap = {}
for im in j.get("images", []):
    v = j["bufferViews"][im["bufferView"]]
    o = v.get("byteOffset", 0)
    pic = Image.open(io.BytesIO(blob[o:o + v["byteLength"]])).convert("RGB")
    if max(pic.size) > side:
        pic = pic.resize((side, side), Image.LANCZOS)
    if im.get("name", "").endswith("_rm"):  # pele, couro e pano nao brilham como plastico; metal fica
        r, g, m = pic.split()
        dull = g.point(lambda v: max(v, 150))
        pic = Image.merge("RGB", (r, Image.composite(g, dull, m.point(lambda v: 255 if v > 110 else 0)), m))
    b = io.BytesIO()
    if "normal" in im.get("name", ""):  # relevo sem perda; cor e aspereza em jpg
        pic.save(b, "PNG", optimize=True)
        im["mimeType"] = "image/png"
    else:
        pic.save(b, "JPEG", quality=92, subsampling=0)
        im["mimeType"] = "image/jpeg"
    im["name"] = {"normal": "relevo", "basecolor": "cor", "rm": "aspereza"}.get(im.get("name", "").rsplit("_", 1)[-1], im.get("name", "imagem"))
    swap[im["bufferView"]] = b.getvalue()
new = b""
for i, v in enumerate(j["bufferViews"]):
    o = v.get("byteOffset", 0)
    part = swap.get(i, blob[o:o + v["byteLength"]])
    v["byteOffset"], v["byteLength"] = len(new), len(part)
    new += part + b"\0" * (-len(part) % 4)
j["buffers"] = [{"byteLength": len(new)}]
j["animations"] = []
del j["animations"]
head = json.dumps(j, separators=(",", ":")).encode()
head += b" " * (-len(head) % 4)
open(out, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(new)) + struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(new), b"BIN\0") + new)
print("%d KB -> %d KB" % (len(data) // 1024, (28 + len(head) + len(new)) // 1024))
