# Melhoria 8 — botão Retornar renderizado: toque (844 × 390) e desktop
# (1280 × 720, tecla T). Canal com anel no botão e no chão, pausa real
# congelando o canal, cancelar com novo toque, interrupção por movimento,
# chegada à praça e nenhum recorte/sobreposição dos botões.
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/retorno")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
PRE = ('const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],'
       'h=s.units.find(u=>u.team===s.player&&u.kind==="hero"),'
       'hall=s.sites.find(b=>b.team===s.player&&b.type==="salao");')
errors = []
rows = []


def overlap(a, b):
    return not (a["x"] + a["width"] <= b["x"] or b["x"] + b["width"] <= a["x"] or
                a["y"] + a["height"] <= b["y"] or b["y"] + b["height"] <= a["y"])


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    for realm, vw, vh, touch in [(0, 844, 390, True), (2, 1280, 720, False), (1, 844, 390, True)]:
        p = b.new_page(viewport={"width": vw, "height": vh}, has_touch=touch, is_mobile=touch)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(180000)
        p.goto(f"http://localhost:{port}/")
        p.wait_for_function("!!window.inspectGame")
        run = lambda code: p.evaluate("()=>{" + PRE + code + "}")

        def shot(name):
            p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
            p.wait_for_timeout(250)
            p.screenshot(path=str(out / f"{name}-{realm}-{vw}.png"))

        run(f"a.action('realm-{realm}');a.action('startHero');document.querySelector('#pause').click()")
        run("""s.teams.forEach(t=>t.auto=false);const q=a.w.near({x:0,z:40});
          Object.assign(h,{x:q.x,z:q.z,prevX:q.x,prevZ:q.z,dest:null,wp:null,hp:h.hp-80});
          a.advance(.25);v.panTo(h);v.rts.zoom=v.rts.zoomGoal=0;v.refresh(s)""")
        btn = p.locator("#squad .recall")
        assert btn.is_visible()
        box = btn.bounding_box()
        assert box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["width"] <= vw and box["y"] + box["height"] <= vh, box
        others = ["#squad [data-act=escort]", "#squad [data-act=halt]", "#stick", "#duel .evade", "#duel .protect", "#duel .strike", "#map"]
        for sel in others:
            o = p.locator(sel).first
            if o.is_visible():
                assert not overlap(box, o.bounding_box()), sel
        # Inicia: toque no toque, tecla T no desktop.
        if touch:
            btn.tap()
        else:
            p.keyboard.press("t")
        assert run("return !!f.recall"), "canal iniciado"
        run("a.advance(3);v.refresh(s)")
        label = btn.inner_text()
        assert label.strip().endswith("3 s"), label
        shot("canal")
        # Pausa real: o relógio de parede corre, a simulação e o canal não.
        before = run("return [s.time, f.recall.until]")
        p.wait_for_timeout(1500)
        assert run("return [s.time, f.recall.until]") == before
        # Cancela com novo toque/tecla.
        if touch:
            btn.tap()
        else:
            p.keyboard.press("t")
        assert run("return !f.recall"), "cancelado"
        assert btn.inner_text().strip() == "Retornar"
        # Movimento interrompe (analógico/WASD no jogo correndo).
        if touch:
            btn.tap()
        else:
            p.keyboard.press("t")
        assert run("return !!f.recall")
        run("h.x+=1;a.advance(.25)")
        assert run("return !f.recall && s.log[0].msg.startsWith('Retorno interrompido')"), run("return s.log[0]")
        moved = run("return s.log[0].msg")
        # Completa e chega à praça.
        if touch:
            btn.tap()
        else:
            p.keyboard.press("t")
        run("a.advance(6);v.panTo(h);v.refresh(s)")
        assert run("return !f.recall && f.recalls===1 && Math.hypot(h.x-hall.gate.x,h.z-hall.gate.z)<9.5")
        shot("chegada")
        rows.append((realm, vw, label.strip(), moved, run("return s.log[0].msg")))
        p.close()
    for r in rows:
        print(r)
    print("erros:", errors)
    assert not errors, errors
    b.close()
print("Retorno renderizado OK")
