# Melhoria 2 — menu radial da escolta renderizado no jogo (toque e mouse).
# Uso: servidor de desenvolvimento na porta 5198; python3 test/escoltaUI.py
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/escolta")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
SETUP = """async ()=>{const {requestEscort}=await import('/src/pilot.js');const {stats}=await import('/src/game.js');
 const a=inspectGame,s=a.state,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==='hero');
 Object.assign(h,{x:0,z:40,angle:0});s.teams.forEach(t=>t.auto=t.id===f.id);
 const kinds=['sp','sw','ar','ar','lc','hc'];
 s.units.filter(u=>u.team===f.id&&u.kind==='w').slice(0,6).forEach((u,j)=>Object.assign(u,{kind:kinds[j],hp:stats[kinds[j]][0],job:null,x:j-2.5,z:37,mode:'idle'}));
 const foe=s.units.find(u=>u.team!==f.id&&u.kind==='w');Object.assign(foe,{kind:'sw',hp:900,stun:9999,x:3,z:50,job:null,mode:'idle'});
 requestEscort(a.w,s,kinds);a.advance(1);a.v.panTo(h);a.v.refresh(s);a.v.draw(s,new Set([h.id]),null,.06,.05);return f.squad.length}"""


def run(p, code):
    return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");' + code + "}")


def box(p, sel):
    r = p.locator(sel).bounding_box()
    return r["x"] + r["width"] / 2, r["y"] + r["height"] / 2


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    errors = []
    # Toque (celular na horizontal).
    p = b.new_page(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(120000)
    p.goto(f"http://localhost:{port}/")
    p.wait_for_function("!!window.inspectGame")
    run(p, "a.action('startHero');document.querySelector('#pause').click()")
    assert p.evaluate(SETUP) == 6
    c = p.context.new_cdp_session(p)

    def touch(kind, x=None, y=None):
        pts = [] if x is None else [{"x": x, "y": y, "id": 7}]
        c.send("Input.dispatchTouchEvent", {"type": "touch" + kind, "touchPoints": pts})

    ex, ey = box(p, "[data-act=escort]")
    # Toque curto: continua abrindo a ficha de seleção por tipo.
    touch("Start", ex, ey); p.wait_for_timeout(90); touch("End")
    p.wait_for_timeout(150)
    assert p.locator("#modal .heroSheet h1").inner_text() == "Escolta"
    p.locator("#modal [data-act=resume]").first.tap()
    # Segurar abre o radial; arrastar até Focar e soltar dá a ordem.
    touch("Start", ex, ey); p.wait_for_timeout(550)
    assert p.evaluate("()=>!document.querySelector('#radial').hidden")
    fx, fy = box(p, "#radial [data-order=focar]")
    touch("Move", fx, fy); p.wait_for_timeout(60)
    assert "chosen" in p.locator("#radial [data-order=focar]").get_attribute("class")
    p.screenshot(path=str(out / "radial-toque.png"))
    touch("End"); p.wait_for_timeout(120)
    assert p.evaluate("()=>document.querySelector('#radial').hidden")
    assert run(p, "return f.escortOrder?.kind") == "focar"
    assert p.locator("[data-act=escort] span").inner_text() == "Focar"
    assert p.evaluate("()=>document.getElementById('modal').hidden"), "toque longo não abre a ficha"
    # Voltar ao centro cancela.
    touch("Start", ex, ey); p.wait_for_timeout(550)
    rx, ry = box(p, "#radial [data-order=recuar]")
    touch("Move", rx, ry); p.wait_for_timeout(40)
    cx, cy = box(p, "#radial > i")
    touch("Move", cx, cy); p.wait_for_timeout(40)
    assert "cancel" in p.locator("#radial").get_attribute("class")
    touch("End"); p.wait_for_timeout(120)
    assert run(p, "return f.escortOrder?.kind") == "focar"
    # Emboscar perto de capim e Proteger de volta pelo teclado.
    run(p, "a.advance(.5);v.refresh(s);v.draw(s,new Set([h.id]),null,.06,.05)")
    p.screenshot(path=str(out / "ordem-focar.png"))
    sizes = []
    for width, height in [(568, 320), (640, 360), (844, 390), (1024, 600)]:
        p.set_viewport_size({"width": width, "height": height})
        ex, ey = box(p, "[data-act=escort]")
        touch("Start", ex, ey); p.wait_for_timeout(500)
        inside = p.evaluate("""()=>[...document.querySelectorAll('#radial > span')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})""")
        touch("End"); p.wait_for_timeout(80)
        sizes.append((width, height, inside))
    assert all(x[2] for x in sizes), sizes
    p.close()
    # Mouse (computador): mesmo gesto com o botão do mouse.
    p = b.new_page(viewport={"width": 1280, "height": 720})
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(f"http://localhost:{port}/")
    p.wait_for_function("!!window.inspectGame")
    run(p, "a.action('startHero');document.querySelector('#pause').click()")
    assert p.evaluate(SETUP) == 6
    ex, ey = box(p, "[data-act=escort]")
    p.mouse.move(ex, ey); p.mouse.down(); p.wait_for_timeout(550)
    mx, my = box(p, "#radial [data-order=manter]")
    p.mouse.move(mx, my, steps=4)
    p.screenshot(path=str(out / "radial-mouse.png"))
    p.mouse.up(); p.wait_for_timeout(120)
    assert run(p, "return f.escortOrder?.kind") == "manter"
    assert p.evaluate("()=>document.getElementById('modal').hidden")
    p.keyboard.press("z")
    assert run(p, "return f.escortOrder?.kind") == "proteger"
    p.close()
    print("telas:", sizes)
    print("erros:", errors)
    assert not errors, errors
    b.close()
print("Radial da escolta OK • toque curto abre a ficha, segurar e arrastar dá a ordem, centro cancela, mouse e teclado")
