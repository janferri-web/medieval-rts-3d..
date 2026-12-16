# 1.18 • Rosto de cada herói (o rei tem retrato próprio): o modelo 3D do herói,
# sem peças, enquadrado na cabeça pela vitrine. Grava public/herois/<reino>.webp.
import base64, json, pathlib, sys, io
from PIL import Image
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
out = root / "public/herois"; out.mkdir(parents=True, exist_ok=True)
IDS = ["aurora", "areia", "falcao"]
# enquadramento por herói: [altura relativa do centro, altura visível], giro
POSE = {0: ([0.885, 0.3], -0.35), 1: ([0.885, 0.3], -0.35), 2: ([0.875, 0.3], -0.35)}
# fundo: degradê no pano do reino (heraldry.js)
PANO = [(36, 56, 150), (176, 78, 26), (139, 20, 57)]
if len(sys.argv) > 1: POSE.update({int(k): v for k, v in json.loads(sys.argv[1]).items()})
falhas = []
with sync_playwright() as pw:
  b = pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
  p = b.new_page(viewport={"width": 600, "height": 600})
  erros = []
  p.on("pageerror", lambda e: erros.append(str(e)))
  p.goto("http://127.0.0.1:5198/"); p.wait_for_function("!!window.inspectGame")
  p.evaluate("()=>{const a=inspectGame;a.state.player=0;a.action('startHero');document.querySelector('#pause').click()}")
  p.evaluate("()=>{const c=document.createElement('canvas');c.id='cap';c.style.cssText='position:fixed;left:0;top:0;width:256px;height:256px;z-index:99';document.body.append(c)}")
  for t in (0, 1, 2):
    zoom, yaw = POSE[t]
    url = p.evaluate("async([t,z,y])=>{const c=document.getElementById('cap');await inspectGame.v.showcase(c,t,{},{still:true,clip:'swIdle',at:.3,yaw:y,zoom:z});return c.toDataURL('image/webp',.9)}", [t, zoom, yaw])
    data = base64.b64decode(url.split(",")[1])
    rgba = Image.open(io.BytesIO(data)).convert("RGBA")
    W, H = rgba.size
    fundo = Image.new("RGB", (W, H))
    c0 = PANO[t]
    for y in range(H):
      k = 0.55 + 0.45 * (1 - y / H)
      fundo.paste(tuple(int(v * k * 0.75 + 18) for v in c0), (0, y, W, y + 1))
    fundo.paste(rgba, (0, 0), rgba)
    im = fundo
    # o rosto precisa ocupar o quadro: pouco fundo liso no centro
    cx = im.crop((im.width // 4, im.height // 4, 3 * im.width // 4, 3 * im.height // 4))
    cores = len(set(cx.resize((32, 32)).getdata()))
    print(t, im.size, "variedade no centro", cores)
    if cores < 200: falhas.append(f"herói {t}: rosto não aparece")
    im.resize((256, 256), Image.LANCZOS).save(out / (IDS[t] + ".webp"), quality=90)
  if erros: falhas.append("erros: " + "; ".join(erros[:3]))
  b.close()
print("FALHAS", falhas)
sys.exit(1 if falhas else 0)
