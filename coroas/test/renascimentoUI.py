# Melhoria 9 — espera do renascimento renderizada: contagem pelo nível,
# barra, ◀ ▶ para observar aliados, "Escolta" repetindo o último pedido e
# controles/câmera restaurados na volta. Toque (844 × 390) e desktop.
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/renascimento")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
PRE = ('const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],'
       'h=s.units.find(u=>u.team===s.player&&u.kind==="hero"&&u.hp>0);')
errors = []
rows = []


def overlap(a, b):
    return not (a["x"] + a["width"] <= b["x"] or b["x"] + b["width"] <= a["x"] or
                a["y"] + a["height"] <= b["y"] or b["y"] + b["height"] <= a["y"])


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    for realm, vw, vh, touch, lvl in [(0, 844, 390, True, 10), (1, 1280, 720, False, 4), (2, 844, 390, True, 13)]:
        p = b.new_page(viewport={"width": vw, "height": vh}, has_touch=touch, is_mobile=touch)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(180000)
        p.goto(f"http://localhost:{port}/")
        p.wait_for_function("!!window.inspectGame")
        run = lambda code: p.evaluate("()=>{" + PRE + code + "}")
        tap = (lambda loc: loc.tap()) if touch else (lambda loc: loc.click())

        def shot(name):
            p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
            p.wait_for_timeout(250)
            p.screenshot(path=str(out / f"{name}-{realm}-{vw}.png"))

        run(f"a.action('realm-{realm}');a.action('startHero');document.querySelector('#pause').click()")
        # Nível escolhido e uma escolta de três já formada.
        run(f"""s.teams.forEach(t=>t.auto=false);f.heroXP=[0,10,20,35,50,70,95,120,150,185,225,265,310,355,405][{lvl}-1];h.xp=f.heroXP;
          const kinds=['sw','sw','ar'];s.units.filter(u=>u.team===f.id&&u.kind==='w').slice(0,3).forEach((u,j)=>Object.assign(u,{{kind:kinds[j],hp:150,job:null,mode:'idle'}}));
          f.squad=kinds.slice();f.escortRequested=true;a.advance(1);
          const q=a.w.near({{x:0,z:40}});Object.assign(h,{{x:q.x,z:q.z,prevX:q.x,prevZ:q.z,dest:null}});h.hp=0;a.advance(.25);v.refresh(s)""")
        want = {1: 15, 4: 20, 10: 35, 13: 45}[lvl]
        panel = p.locator("#returning")
        p.wait_for_function("document.querySelector('#returning').textContent.includes('Renasce')")
        text = panel.inner_text()
        assert f"Renasce em {want} s" in text, text
        assert p.locator("#pilot").evaluate("e=>e.classList.contains('down')")
        box = panel.bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= vw and box["y"] + box["height"] <= vh, box
        for sel in ["#map", "#heroDock", "header"]:
            o = p.locator(sel).first
            if o.count() and o.is_visible():
                assert not overlap(box, o.bounding_box()), sel
        shot("espera")
        # Observar aliados: a câmera vai até o primeiro aliado vivo.
        tap(p.locator("[data-act=watch-next]"))
        p.wait_for_timeout(600)
        near = run("const ally=s.units.filter(u=>u.team===f.id&&u.hp>0&&u.kind!=='w').sort((a,b)=>a.id-b.id)[0];return Math.hypot(v.focus.x-ally.x,v.focus.z-ally.z)")
        tap(p.locator("[data-act=watch-next]"))
        tap(p.locator("[data-act=watch-prev]"))
        # Escolta repetida ao renascer.
        again = p.locator("[data-act=reEscort]")
        assert again.is_visible() and "×3" in again.inner_text(), again.inner_text()
        tap(again)
        assert run("return f.reEscort===true")
        p.wait_for_function("document.querySelector('[data-act=reEscort]').getAttribute('aria-pressed')==='true'")
        shot("aliados")
        # Pausa real congela a contagem.
        before = run("return f.revive-s.time")
        p.wait_for_timeout(1200)
        assert run("return f.revive-s.time") == before
        # Volta: controles e câmera restaurados, escolta pedida de novo.
        run(f"a.advance({want});v.refresh(s)")
        p.wait_for_function("!document.querySelector('#pilot').classList.contains('down')")
        p.wait_for_timeout(700)
        back = run("const k=s.units.find(u=>u.team===s.player&&u.kind==='hero'&&u.hp>0);return [!!k, f.escortRequested, f.squad.join(), Math.round(Math.hypot(v.focus.x-k.x,v.focus.z-k.z))]")
        assert back[0] and back[1] and back[2] == "sw,sw,ar", back
        assert back[3] < 12, back
        assert p.locator("#duel .strike").is_visible()
        shot("volta")
        rows.append((realm, vw, lvl, text.split("\n")[0], round(near, 1), back))
        p.close()
    for r in rows:
        print(r)
    print("erros:", errors)
    assert not errors, errors
    b.close()
print("Renascimento renderizado OK")
