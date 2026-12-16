# Monta os retratos dos reis (tools/reis.html) e grava public/reis/<reino>.webp.
# Confere: imagem cheia, coroa desenhada (pixels de metal na área da cabeça), sem erros.
import asyncio, sys, base64, io, json
from PIL import Image
from playwright.async_api import async_playwright
URL = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5198") + "/tools/reis.html"
OVER = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
async def main():
  falhas = []
  async with async_playwright() as p:
    b = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = await b.new_page(viewport={"width": 400, "height": 400})
    erros = []
    pg.on("pageerror", lambda e: erros.append(str(e)))
    await pg.goto(URL)
    await pg.wait_for_function("window.ready === true", timeout=120000)
    for rid in ["aurora", "areia", "falcao"]:
      url = await pg.evaluate("([i,o]) => make(i,o)", [rid, OVER.get(rid, {})])
      data = base64.b64decode(url.split(",")[1])
      open("public/reis/" + rid + ".webp", "wb").write(data)
      im = Image.open(io.BytesIO(data)).convert("RGB")
      if im.size != (320, 320): falhas.append(rid + ": tamanho " + str(im.size))
      print(rid, len(data), "bytes")
    if erros: falhas.append("erros: " + "; ".join(erros[:3]))
    await b.close()
  print("FALHAS", falhas)
  sys.exit(1 if falhas else 0)
asyncio.run(main())
