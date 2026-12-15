# Redesenho do Modo Herói renderizado: zona rica com Guardião, conselho do rei
# na tela, ficha de técnicas com preço em ouro e painel Caça e zonas.
# Uso: servidor de desenvolvimento na porta 5198.
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/redesenho")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]


def run(p, code):
    return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");' + code + "}")


def shot(p, name):
    p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))")
    p.screenshot(path=str(out / (name + ".png")))
    print(name, flush=True)


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    errors = []
    p = b.new_page(viewport={"width": 1152, "height": 648}, has_touch=True, device_scale_factor=1)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda m: errors.append(m.text[:250]) if m.type == "error" else None)
    p.set_default_timeout(150000)
    p.goto(f"http://localhost:{port}/")
    p.wait_for_function("!!window.inspectGame")
    run(p, "a.action('startHero')")
    # 1. Zona rica: herói a 14 m do Guardião; o rei sugere libertá-la.
    run(p, """s.teams.forEach(t=>t.auto=t.id===f.id);const z=s.events.find(e=>e.index===1);
      Object.assign(h,a.w.near({x:z.x,z:z.z+14}),{angle:Math.PI});h.prevX=h.x;h.prevZ=h.z;
      f.royalVoice={};for(let i=0;i<8;i++)a.advance(.25);v.refresh(s)""")
    p.wait_for_timeout(400)
    shot(p, "zona")
    said = run(p, "return s.log.filter(l=>l.msg.startsWith('Rei · ')).map(l=>l.msg)")
    assert any(m.startswith("Rei · Liberte ") for m in said), said
    toast = p.locator("#toast, .toast, #notice").first.inner_text() if p.locator("#toast, .toast, #notice").count() else ""
    print("toast:", toast)
    # 2. Toca com lobo alfa no centro.
    run(p, """const e=s.events[10];Object.assign(h,a.w.near({x:e.x,z:e.z+12}));h.prevX=h.x;h.prevZ=h.z;
      for(let i=0;i<4;i++)a.advance(.25);v.refresh(s)""")
    shot(p, "toca")
    # 3. Ficha de técnicas: nível 4, 1 ponto, ouro insuficiente e depois suficiente.
    run(p, "f.heroXP=35;h.xp=35;f.coins=20;a.action('skills')")
    shot(p, "tecnicas-sem-ouro")
    txt = p.locator(".arts-sheet").inner_text()
    assert "Falta ouro · 30" in txt, txt
    run(p, "f.coins=40;a.action('skills')")
    txt = p.locator(".arts-sheet").inner_text()
    assert "Evoluir · 1 ponto + 30 ouro" in txt, txt
    p.locator("[data-act=learn-2]").click()
    assert run(p, "return f.runes[2]===1&&f.coins===10")
    shot(p, "tecnicas-evoluida")
    run(p, "a.action('resume')")
    assert not errors, errors
    print("redesenhoUI OK • zona + conselho do rei, toca, ficha de técnicas (ouro), evolução paga")
    b.close()
