"""Limita o tamanho das texturas pelo que aparece na tela do celular. Mexe so nos
.import (os originais ficam como estao). O protagonista e o mapa nao mudam.
Uso, na raiz do projeto: python tools/leve/texturas.py ; godot --headless --import"""
import glob, os, re

KEEP = ("assets/characters/protagonista/", "assets/textures/", "assets/ui/", "assets/characters/trajes/")
# chefes ficam com o relevo inteiro: a luta e de perto
BOSS = re.compile(r"enemies/(general|dama|aranha|conselheiro|pranteadora|monge)/|c9_aranha|c9_conselheiro")
GUIDE = re.compile(r"normal|relevo|orm|aspereza|rough|metal|_mr\b|_rm\b", re.I)
SMALL_WEAR = re.compile(r"faixa|fita|fio_|punho|bracais|bracos|luvas|botas|sola|sapat|passo|cinto|corda|no_|ataduras|lenco|gorro|tranca|pluma|mangas")
n = 0
for f in sorted(glob.glob("assets/**/*.import", recursive=True)):
    if f.startswith(KEEP) or BOSS.search(f):
        continue
    t = open(f).read()
    if "process/size_limit" not in t or "compress/mode=2" not in t:
        continue
    name = os.path.basename(f)
    guide = GUIDE.search(name) or "compress/normal_map=1" in t
    if f.startswith("assets/characters/pecas/"):
        limit = 512 if SMALL_WEAR.search(name) and not name.startswith("pele_") else 0
    elif f.startswith("assets/characters/samurai/"):
        limit = 1024
    else:
        limit = 512 if guide else 0
    now = int(re.search(r"process/size_limit=(\d+)", t)[1])
    if limit and (now == 0 or now > limit):
        open(f, "w").write(re.sub(r"process/size_limit=\d+", f"process/size_limit={limit}", t))
        n += 1
print(n, "texturas")
