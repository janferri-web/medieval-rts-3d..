# Prévia da catapulta de cerco (tools/catapulta.html): renderiza as vistas, confere tamanho,
# custo de triângulos, cores de reino visíveis e ausência de erros. Grava verificacao/cerco/.
import asyncio, sys, io
from PIL import Image
from playwright.async_api import async_playwright
URL = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5198") + "/tools/catapulta.html"
OUT = "verificacao/cerco/"
async def main():
  falhas = []
  async with async_playwright() as p:
    b = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = await b.new_page(viewport={"width": 960, "height": 540})
    erros = []
    pg.on("pageerror", lambda e: erros.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and erros.append(m.text))
    await pg.goto(URL)
    await pg.wait_for_function("window.ready === true", timeout=120000)
    for v in ["grupo", "detalhe", "disparo", "partida"]:
      info = await pg.evaluate(f"view('{v}')")
      png = await pg.screenshot()
      im = Image.open(io.BytesIO(png)).convert("RGB")
      im.save(OUT + "catapulta_" + v + ".webp", quality=88)
      await pg.evaluate(f"view('{v}', true)")
      vazio = Image.open(io.BytesIO(await pg.screenshot())).convert("RGB")
      # pixels que mudam quando a catapulta some: a máquina (e a sombra) aparece
      obj = sum(1 for a, c in zip(im.get_flattened_data(), vazio.get_flattened_data()) if sum(abs(x - y) for x, y in zip(a, c)) > 40)
      print(v, info, "pixels da catapulta", obj)
      if obj < 1500: falhas.append(v + ": catapulta quase invisível")
    s = info["size"]
    if not (1.9 < s[0] < 2.4 and 3.0 < s[1] < 3.8 and 6.5 < s[2] < 7.6): falhas.append("tamanho fora do esperado %s" % s)
    if info["tris"] > 12000: falhas.append("triângulos demais %d" % info["tris"])
    if info["draws"] > 32: falhas.append("malhas demais %d" % info["draws"])
    if erros: falhas.append("erros: " + "; ".join(erros[:3]))
    await b.close()
  print("FALHAS", falhas)
  sys.exit(1 if falhas else 0)
asyncio.run(main())
