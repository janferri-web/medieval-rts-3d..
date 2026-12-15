# Melhoria 6 — preço discreto pela cabeça: retrato do jogador e rótulo do
# herói rival. Uso: servidor na porta 5198; python3 test/recompensaUI.py
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/recompensa")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
PRE = 'const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'
errors = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    for vw, vh, touch in [(844, 390, True), (1280, 720, False)]:
        p = b.new_page(viewport={"width": vw, "height": vh}, has_touch=touch, is_mobile=touch)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(180000)
        p.goto(f"http://localhost:{port}/")
        p.wait_for_function("!!window.inspectGame")
        run = lambda code: p.evaluate("()=>{" + PRE + code + "}")
        run("a.action('realm-1');a.action('startHero');document.querySelector('#pause').click()")
        assert p.locator(".face em.bounty").count() == 0
        run("""s.teams.forEach(t=>t.auto=false);f.streak=5;s.teams[0].streak=7;
          const r=s.units.find(u=>u.team===0&&u.kind==='hero');
          Object.assign(h,{x:0,z:40,prevX:0,prevZ:40,dest:null});Object.assign(r,{x:6,z:44,prevX:6,prevZ:44,stun:999,dest:null});
          a.advance(.25);v.panTo({x:3,z:42});v.rts.zoom=v.rts.zoomGoal=0;v.refresh(s)""")
        p.wait_for_timeout(500)
        badge = p.locator(".face em.bounty")
        assert badge.count() == 1 and badge.inner_text() == "100", badge.count()
        bb = badge.bounding_box()
        assert bb["x"] >= 0 and bb["y"] >= 0, bb
        p.screenshot(path=str(out / f"cabeca-{vw}.png"))
        p.close()
    print("erros:", errors)
    assert not errors, errors
    b.close()
print("Recompensa renderizada OK")
