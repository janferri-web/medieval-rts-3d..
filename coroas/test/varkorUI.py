# Melhoria 7 — sinais de Varkor renderizados: segundo despertar (anel das
# asas e abertura), aviso da mordida, disputa do Coração, aviso do rei e
# captura. Uso: servidor na porta 5198; python3 test/varkorUI.py
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/varkor7")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
PRE = ('const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],e=s.events[6],g=e.guard,'
       'h=s.units.find(u=>u.team===s.player&&u.kind==="hero"),'
       'mine=s.units.filter(u=>u.team===s.player&&u.kind!=="w"&&u.kind!=="hero"),'
       'rival=s.units.filter(u=>u.team===(s.player+1)%3&&u.kind!=="w");'
       'const put=(u,dx,dz,x={})=>Object.assign(u,{x:e.x+dx,z:e.z+dz,prevX:e.x+dx,prevZ:e.z+dz,dest:null,wp:null,chase:null,focus:null,expedition:null},x);')
errors = []
log = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    for realm, vw, vh, touch in [(0, 844, 390, True), (1, 1280, 720, False), (2, 844, 390, True)]:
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
        # Primeiro Coração já tomado por um rival: o segundo despertar vem em outra caldeira.
        first = run("""s.teams.forEach(t=>t.auto=false);e.owner=(s.player+2)%3;e.returnAt=s.time+35.25;
          const r=e.region;a.advance(.25);return [r,s.events[6].region,s.events[6].cycle]""")
        assert first[0] != first[1] and first[2] == 2, first
        assert run("return s.log.some(l=>l.msg.includes('Varkor retorna')&&l.msg.includes('asas'))")
        run("""s.time=e.spawn-.25;a.advance(.25)""")
        run("""put(h,5,0,{hp:9999});mine.slice(0,3).forEach((u,i)=>put(u,-6,i*2-2,{stun:s.time+99}));
          g.breath=s.time+99;g.next=s.time+99;g.wingNext=s.time;a.advance(.25);
          v.panTo(e);v.rts.zoom=v.rts.zoomGoal=0;v.refresh(s)""")
        assert run("return !!g.wing")
        run("a.advance(.75)")
        shot("asas-aviso")
        dodge = run("return [...document.querySelectorAll('[data-act=dodge], .evade')].map(b=>b.textContent.trim()).join('|')")
        run("a.advance(.5)")
        assert run("return !g.wing && g.exposed>s.time")
        shot("asas-abertura")
        run("g.next=s.time;a.advance(.5)")
        assert run("return g.bite!=null && s.time-g.bite<" + "0.75")
        shot("mordida-aviso")
        # Queda e disputa.
        run("s.strikes.push({at:s.time+.25,travel:.25,from:h.id,team:s.player,target:-7,d:9999});a.advance(.25);a.advance(1.5)")
        assert run("return g.hp<=0 && e.slain===s.player")
        run("""put(h,2,0);rival.slice(0,2).forEach((u,i)=>put(u,-2,i,{stun:s.time+99,hp:9999}));a.advance(.75);v.refresh(s)""")
        assert run("return e.contested && e.claim===0")
        shot("disputa")
        # O jogador sai do anel; o rival toma: o rei avisa.
        # O aviso aparece com o jogo correndo (pausado, o selo PAUSADO cobre a faixa).
        run("put(h,16,0);v.refresh(s)")
        p.click("#pause")
        p.wait_for_function("document.getElementById('toasts').textContent.includes('Coração em risco')", timeout=8000)
        p.screenshot(path=str(out / f"aviso-rei-{realm}-{vw}.png"))
        toast = p.locator("#toasts").inner_text()
        p.click("#pause")
        note = run("return s.log.slice(0,3).map(l=>l.msg)")
        assert any(m.startswith("Coração em risco") for m in note), note
        # Volta, contesta, expulsa o rival e toma.
        run("put(h,2,0);rival.forEach(u=>put(u,70,0));a.advance(6.25);v.refresh(s)")
        assert run("return e.owner===s.player && f.heart>s.time")
        shot("captura")
        log.append((realm, vw, first, dodge, note[0]))
        p.close()
    for row in log:
        print(row)
    print("erros:", errors)
    assert not errors, errors
    b.close()
print("Varkor renderizado OK")
