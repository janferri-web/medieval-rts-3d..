# Melhoria 5 — toque curto x toque longo no minimapa, menu do batedor,
# torre de observação e batedor renderizados (toque e desktop).
# Uso: servidor de desenvolvimento na porta 5198; python3 test/visaoUI.py
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/visao")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
PRE = 'const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'


def run(p, code):
    return p.evaluate("()=>{" + PRE + code + "}")


def start(p, realm):
    p.goto(f"http://localhost:{port}/")
    p.wait_for_function("!!window.inspectGame")
    run(p, f"a.action('realm-{realm}');a.action('startHero');document.querySelector('#pause').click()")
    run(p, "s.teams.forEach(t=>t.auto=false);f.stock=[200,200,200,200];a.advance(.25)")


def mini_xy(p, x, z):
    r = p.locator("#mini").bounding_box()
    return r["x"] + (x + 320) / 640 * r["width"], r["y"] + (z + 320) / 640 * r["height"]


errors = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    # 1. Toque (celular na horizontal).
    p = b.new_page(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(180000)
    start(p, 0)
    c = p.context.new_cdp_session(p)

    def touch(kind, x=None, y=None):
        pts = [] if x is None else [{"x": x, "y": y, "id": 3}]
        c.send("Input.dispatchTouchEvent", {"type": "touch" + kind, "touchPoints": pts})

    target = run(p, "const t=a.w.towns[f.id];return {x:t.x-40,z:t.z-50}")
    mx, my = mini_xy(p, target["x"], target["z"])
    # Toque curto: o herói marcha, nenhum menu.
    touch("Start", mx, my); p.wait_for_timeout(80); touch("End")
    p.wait_for_timeout(150)
    assert p.evaluate("()=>document.getElementById('miniMenu').hidden")
    assert run(p, "return !!h.dest||!!h.wp"), "toque curto move o herói"
    run(p, "h.dest=h.wp=null")
    # Toque longo: menu com custo, duração e recarga; o herói não anda.
    touch("Start", mx, my); p.wait_for_timeout(int(0.5 * 1000) + 200)
    assert not p.evaluate("()=>document.getElementById('miniMenu').hidden"), "toque longo abre o menu"
    touch("End"); p.wait_for_timeout(150)
    assert run(p, "return !h.dest&&!h.wp"), "toque longo não move"
    text = p.locator("#miniMenu").inner_text()
    assert "Batedor" in text and "45 s" in text and "60 s" in text, text
    box = p.locator("#miniMenu").bounding_box()
    assert box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["width"] <= 844 and box["y"] + box["height"] <= 390, box
    p.screenshot(path=str(out / "menu-toque.png"))
    p.locator("#miniMenu [data-mini=scout]").tap()
    p.wait_for_timeout(150)
    assert p.evaluate("()=>document.getElementById('miniMenu').hidden")
    assert run(p, "return s.units.filter(u=>u.team===f.id&&u.batedor).length") == 1
    # Segundo pedido: botão desabilitado com o motivo.
    touch("Start", mx, my); p.wait_for_timeout(700); touch("End"); p.wait_for_timeout(120)
    assert p.locator("#miniMenu [data-mini=scout]").is_disabled()
    assert "Batedor em campo" in p.locator("#miniMenu [data-mini=scout]").inner_text()
    # Arrastar o dedo cancela o toque longo.
    run(p, "document.getElementById('miniMenu').hidden=true")
    touch("Start", mx, my); p.wait_for_timeout(150); touch("Move", mx + 30, my + 20); p.wait_for_timeout(600); touch("End")
    p.wait_for_timeout(120)
    assert p.evaluate("()=>document.getElementById('miniMenu').hidden"), "arrastar cancela"
    # Batedor andando: minimapa com o raio.
    run(p, "for(let k=0;k<16;k++)a.advance(.25);v.refresh(s)")
    p.wait_for_timeout(300)
    p.screenshot(path=str(out / "batedor-minimapa.png"))
    p.close()

    # 2. Desktop: clique direito abre o menu; clique comum move.
    p = b.new_page(viewport={"width": 1280, "height": 720})
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(180000)
    start(p, 2)
    target = run(p, "const t=a.w.towns[f.id];return {x:t.x-50,z:t.z+30}")
    mx, my = mini_xy(p, target["x"], target["z"])
    p.mouse.click(mx, my, button="right")
    p.wait_for_timeout(150)
    assert not p.evaluate("()=>document.getElementById('miniMenu').hidden")
    p.screenshot(path=str(out / "menu-desktop.png"))
    p.locator("#miniMenu [data-mini=move]").click()
    p.wait_for_timeout(150)
    assert run(p, "return !!h.dest||!!h.wp"), "Mover aqui move o herói"
    # Depois do clique direito, o clique comum continua movendo.
    run(p, "h.dest=h.wp=null")
    p.mouse.click(mx + 8, my + 8)
    p.wait_for_timeout(150)
    assert run(p, "return !!h.dest||!!h.wp"), "clique comum move depois do menu"
    p.close()

    # 3. Torre de observação em 3D, em captura, para cada reino.
    for realm in range(3):
        p = b.new_page(viewport={"width": 960, "height": 540})
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(180000)
        start(p, realm)
        run(p, f"""const t=s.lookouts[{realm}];Object.assign(h,{{x:t.x+5,z:t.z+1,prevX:t.x+5,prevZ:t.z+1,dest:null}});
          for(let k=0;k<12;k++)a.advance(.25);v.panTo({{x:t.x,z:t.z}});v.rts.yaw=v.rts.yawGoal=0.6;v.rts.zoom=v.rts.zoomGoal=0;v.refresh(s)""")
        p.wait_for_timeout(400)
        claim = run(p, f"return s.lookouts[{realm}].claim")
        assert claim > 0, claim
        p.screenshot(path=str(out / f"torre-captura-{realm}.png"))
        run(p, "for(let k=0;k<16;k++)a.advance(.25);v.refresh(s)")
        assert run(p, f"return s.lookouts[{realm}].owner") == realm
        p.wait_for_timeout(400)
        p.screenshot(path=str(out / f"torre-dono-{realm}.png"))
        p.close()
    print("erros:", errors)
    assert not errors, errors
    b.close()
print("Visão e reconhecimento renderizados OK")
