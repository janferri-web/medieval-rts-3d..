# 2.0 — Capítulo 2: Valdória renderizada (chegada com a cidade ao longe,
# muralha, portões, palácio, catapultas). Uso: servidor na porta 5198;
# python3 test/valdoriaUI.py [porta]
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/valdoria")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
PRE = 'const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'
CAREER = {
    "versao": 1, "vitorias": 1, "partidas": 1,
    "campanha": {"regioes": ["coroas", "valdoria"], "vencidos": [0], "pendente": False, "revelada": True},
}
INIT = (
    "localStorage.setItem('tres-coroas-carreira'," + json.dumps(json.dumps(CAREER)) + ");"
    "localStorage.setItem('tres-coroas-capitulo'," + json.dumps(json.dumps({"capitulo": 2, "reino": 0})) + ");"
)
errors = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    sizes = [(844, 390)] if "--rapido" in sys.argv else [(844, 390), (568, 320)]
    for vw, vh in sizes:
        ctx = b.new_context(viewport={"width": vw, "height": vh}, has_touch=True, is_mobile=True)
        ctx.add_init_script(INIT)
        p = ctx.new_page()
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: m.type == "error" and errors.append(m.text))
        p.set_default_timeout(240000)
        p.goto(f"http://127.0.0.1:{port}/")
        p.wait_for_function("!!window.inspectGame")
        run = lambda code: p.evaluate("()=>{" + PRE + code + "}")
        assert run("return s.chapter") == 2, "capítulo 2 não abriu"
        p.wait_for_timeout(800)
        p.screenshot(path=str(out / f"abertura-{vw}.png"))
        box = run("const r=document.querySelector('[data-act=startHero]').getBoundingClientRect();return {y:r.y,height:r.height}")
        assert box and box["y"] + box["height"] <= vh, ("botão Marchar fora da tela", box)
        run("a.action('startHero')")
        p.wait_for_timeout(1500)
        p.screenshot(path=str(out / f"chegada-{vw}.png"))
        card = run("const c=document.querySelector('#goal .warCard');if(!c)return null;const r=c.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,vis:getComputedStyle(document.getElementById('goal')).visibility}")
        assert card and card["x"] >= 0 and card["x"] + card["width"] <= vw, ("indicador da guerra", card)
        if vw == 844:
            run("document.querySelector('#pause').click();a.follow(false)")
            shots = [
                ("muralha-sul", {"x": 0, "z": -95}, 1, None),
                ("portao-sul", {"x": 0, "z": -66}, 0.25, None),
                ("cidade", {"x": 0, "z": -150}, 1, None),
                ("portao-perto", {"x": 0, "z": -70}, 0.1, {"x": 2, "z": -52}),
                ("palacio", {"x": 0, "z": -196}, 0.4, {"x": 0, "z": -176}),
                ("catedral", {"x": -40, "z": -172}, 0.3, {"x": -22, "z": -170}),
                ("basilica", {"x": 46, "z": -172}, 0.3, {"x": 24, "z": -170}),
                ("menagem", {"x": 0, "z": -228}, 0.35, {"x": 14, "z": -222}),
                ("mercado", {"x": 0, "z": -126}, 0.25, {"x": 0, "z": -112}),
                ("povoado", {"x": -208, "z": -150}, 0.35, {"x": -196, "z": -140}),
            ]
            for name, at, zoom, hero in shots:
                if hero:
                    run(f"Object.assign(h,{json.dumps(hero)},{{prevX:{hero['x']},prevZ:{hero['z']},dest:null,wp:null}});s.units.forEach(u=>{{if(u.team!==s.player&&Math.hypot(u.x-h.x,u.z-h.z)<40)u.stun=99}});a.advance(.25)")
                run(f"v.panTo({json.dumps(at)});v.rts.zoom=v.rts.zoomGoal={zoom};v.refresh(s)")
                p.wait_for_timeout(900)
                p.screenshot(path=str(out / f"{name}.png"))
            # Guerra adiantada: catapultas em posição e, depois, o portão que cai.
            run("Object.assign(h,{x:0,z:200,prevX:0,prevZ:200,dest:null,wp:null});a.follow(false)")
            found = None
            for _ in range(60):
                found = run("a.advance(30);const c=(s.war.engines||[]).find(c=>c.hp>0&&c.state==='arma');return c?{x:c.x,z:c.z,t:s.time,phase:s.war.phase}:null")
                if found or run("return s.winner!=null"):
                    break
            print("catapulta em posição:", found)
            if found:
                run(f"Object.assign(h,{{x:{found['x']}+6,z:{found['z']}+8,prevX:{found['x']}+6,prevZ:{found['z']}+8,dest:null,wp:null,hp:99999}});a.advance(7.5);h.hp=Math.min(h.hp,400)")
                run(f"v.panTo({{x:{found['x']},z:{found['z']}-12}});v.rts.zoom=v.rts.zoomGoal=0.3;v.refresh(s)")
                p.wait_for_timeout(900)
                p.screenshot(path=str(out / "catapultas.png"))
            gate = None
            for _ in range(60):
                gate = run("Object.assign(h,{x:0,z:205,prevX:0,prevZ:205,dest:null,wp:null,chase:null,focus:null});a.advance(30);const g=s.sites.find(b=>b.type==='portao'&&s.war.breached.includes(b.portao));return g?{x:g.x,z:g.z,t:s.time,phase:s.war.phase}:null")
                if gate or run("return s.winner!=null"):
                    break
            print("portão rompido:", gate, "fase", run("return s.war.phase"), "vencedor", run("return s.winner"))
            if gate:
                run(f"Object.assign(h,{{x:{gate['x']},z:{gate['z']}+16,prevX:{gate['x']},prevZ:{gate['z']}+16,dest:null,wp:null,hp:9999}});a.advance(.5)")
                run(f"v.panTo({{x:{gate['x']},z:{gate['z']}}});v.rts.zoom=v.rts.zoomGoal=0.3;v.refresh(s)")
                p.wait_for_timeout(900)
                p.screenshot(path=str(out / "brecha.png"))
        ctx.close()
    print("erros:", errors)
    b.close()
assert not errors, errors
print("Valdória renderizada")
