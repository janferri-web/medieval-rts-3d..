"""Liga o mapa de ossos na importacao de um modelo (o Godot renomeia os ossos).
Uso: patch_import.py <arquivo.glb|fbx> <mapa.tres> [caminho do esqueleto]
No .glb o caminho sai do proprio arquivo (cada modelo tem um nome de raiz)."""
import json
import struct
import sys

path, bone_map = sys.argv[1:3]
if len(sys.argv) > 3:
    skel = sys.argv[3]
else:
    data = open(path, "rb").read()
    size = struct.unpack("<I", data[12:16])[0]
    j = json.loads(data[20:20 + size])
    skel = j["nodes"][j["scenes"][0]["nodes"][0]]["name"] + "/Skeleton3D"
imp = path + ".import"
s = open(imp).read()
if "_subresources={}" in s:
    sub = ('_subresources={"nodes": {"PATH:%s": {"retarget/bone_map": Resource("res://%s"), '
           '"retarget/rest_fixer/retarget_method": 0, "retarget/rest_fixer/normalize_position_tracks": false}}}') % (skel, bone_map)
    open(imp, "w").write(s.replace("_subresources={}", sub))
