# Gera public/equipamentos/icones/<id>.webp a partir dos GLBs (com o dev server
# em 127.0.0.1:5198). Ferramenta: rode só quando mudar modelos ou tons.
import base64, json, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
out = root / "public/equipamentos/icones"; out.mkdir(parents=True, exist_ok=True)
ids = json.loads(subprocess.check_output(["node", "-e", "import('./src/config/melhorias.js').then(m=>console.log(JSON.stringify(Object.keys(m.EQUIPAMENTOS))))"], cwd=root))
with sync_playwright() as p:
  b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
  pg = b.new_page(viewport={"width": 300, "height": 300})
  pg.on("console", lambda m: print("console:", m.text))
  pg.goto("http://127.0.0.1:5198/tools/icones-equipamento.html")
  pg.wait_for_function("window.ready", timeout=60000)
  only = sys.argv[1:]
  for i in ids:
    if only and i not in only: continue
    url = pg.evaluate("id=>icon(id)", i)
    (out / (i + ".webp")).write_bytes(base64.b64decode(url.split(",")[1]))
    print(i)
  b.close()
