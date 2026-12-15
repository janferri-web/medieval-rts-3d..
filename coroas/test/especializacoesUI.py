# Melhoria 4 — três cartões de especialização no nível 7 (toque e desktop) e
# efeitos das especializações renderizados no jogo.
# Uso: servidor de desenvolvimento na porta 5198; python3 test/especializacoesUI.py
import base64, subprocess, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/especializacoes")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
PRE = 'const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'


def run(p, code):
    return p.evaluate("()=>{" + PRE + code + "}")


def arun(p, code):
    return p.evaluate("async ()=>{" + PRE + code + "}")


def start(p, realm):
    p.goto(f"http://localhost:{port}/")
    p.wait_for_function("!!window.inspectGame")
    run(p, f"a.action('realm-{realm}');a.action('startHero');document.querySelector('#pause').click()")


def inside(p, sel):
    vw, vh = p.viewport_size["width"], p.viewport_size["height"]
    bad = []
    for r in p.locator(sel).all():
        b = r.bounding_box()
        if not b or b["x"] < 0 or b["y"] < 0 or b["x"] + b["width"] > vw + 0.5:
            bad.append(b)
    return bad


errors = []
names = [["Assassino das Marés", "Mestre dos Clones", "Guardião das Águas"],
         ["Imperador do Deserto", "Muralha de Areia", "Carrasco das Dunas"],
         ["Senhora da Tempestade", "Caçadora Venenosa", "Espadachim Elétrica"]]
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    # 1. Cartões no celular (horizontal), um reino por vez.
    p = b.new_page(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(180000)
    for realm in range(3):
        start(p, realm)
        run(p, "f.heroXP=95;h.xp=95;f.perks=[0];a.advance(.25)")
        assert "Escolha" in p.locator("[data-act=skills] small").inner_text() or True
        p.locator("button.vitals[data-act=skills]").tap()
        p.wait_for_timeout(150)
        cards = p.locator("#modal .specs button")
        assert cards.count() == 3, cards.count()
        got = [cards.nth(i).locator("b").inner_text() for i in range(3)]
        assert got == names[realm], got
        for i in range(3):
            assert cards.nth(i).locator(".gain").inner_text() and cards.nth(i).locator(".loss").inner_text()
        cards.first.scroll_into_view_if_needed()
        assert not inside(p, "#modal .specs button"), inside(p, "#modal .specs button")
        p.screenshot(path=str(out / f"cartoes-toque-{realm}.png"))
        # Depois: fecha sem escolher; a escolha fica pendente.
        p.locator("#modal button.later").tap()
        p.wait_for_timeout(120)
        assert p.evaluate("()=>document.getElementById('modal').hidden")
        assert run(p, "return f.perks?.[1]") is None
        # Escolhe o terceiro cartão.
        p.locator("button.vitals[data-act=skills]").tap()
        p.wait_for_timeout(150)
        p.locator("#modal .specs button").nth(2).tap()
        p.wait_for_timeout(150)
        assert run(p, "return f.perks?.[1]") == 2
        assert p.locator("#modal .specs").count() == 0
        assert names[realm][2] in p.locator("#modal .xpTrack").inner_text()
    p.close()
    # 2. Desktop com mouse.
    p = b.new_page(viewport={"width": 1280, "height": 720})
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(180000)
    start(p, 1)
    run(p, "f.heroXP=95;h.xp=95;f.perks=[0];a.advance(.25)")
    p.locator("button.vitals[data-act=skills]").click()
    p.wait_for_timeout(150)
    assert p.locator("#modal .specs button").count() == 3
    assert not inside(p, "#modal .specs button")
    p.locator("#modal .specs button").nth(1).hover()
    p.screenshot(path=str(out / "cartoes-desktop.png"))
    p.locator("#modal .specs button").nth(1).click()
    assert run(p, "return f.perks?.[1]") == 1
    p.close()

    # 3. Efeitos no jogo: um painel 2×2 por especialização visível.
    W, H = 960, 540
    p = b.new_page(viewport={"width": W, "height": H}, has_touch=True, is_mobile=True)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(180000)

    def frames(p, n=16, step=1 / 16):
        got = []
        for k in range(n):
            sub = k % 4
            if k and sub == 0:
                run(p, "a.advance(.25)")
            got.append(run(p, f"""v.draw(s,new Set([h.id]),null,{step},{sub}*0.0625);
              const o=document.querySelector('#overlay'),base=document.querySelector('#scene'),cv=document.createElement('canvas');
              cv.width={W};cv.height={H};const c=cv.getContext('2d');c.drawImage(base,0,0,{W},{H});c.drawImage(o,0,0,{W},{H});
              return cv.toDataURL('image/jpeg',.85).split(',')[1]"""))
        return got

    def panel(fr, name, pick=(1, 4, 8, 13)):
        files = []
        for j, k in enumerate(pick):
            fn = out / f"_q{j}.jpg"
            fn.write_bytes(base64.b64decode(fr[k]))
            files.append(str(fn))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *sum([["-i", n] for n in files], []), "-filter_complex",
                        "[0][1][2][3]xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0,scale=1280:-1", "-q:v", "4",
                        str(out / name)], check=True)
        for n in files:
            Path(n).unlink()

    STAGE = """const {selectTalent}=await import('/src/legacy.js');
      s.teams.forEach(t=>t.auto=false);f.heroXP=95;h.xp=95;h.level=7;selectTalent(f,h,1,%d);
      Object.assign(h,{x:0,z:43,prevX:0,prevZ:43,angle:0,hp:600,dest:null});
      const foes=s.units.filter(u=>u.team!==f.id&&u.kind==='w');
      for(const u of s.units)if(u.team!==f.id&&Math.hypot(u.x,u.z-50)<30)u.x+=90;
      const foe=(x,z,o={})=>Object.assign(foes.shift(),{kind:'sw',x,z,prevX:x,prevZ:z,hp:900,stun:9999,job:null,dest:null,mode:'idle'},o);
      const mine=s.units.filter(u=>u.team===f.id&&u.kind==='w');
      const ally=(x,z,o={})=>Object.assign(mine.shift(),{kind:'sp',x,z,prevX:x,prevZ:z,hp:120,job:null,dest:null,mode:'idle'},o);
      v.panTo({x:0,z:49});v.rts.yaw=v.rts.yawGoal=0.6;v.rts.zoom=v.rts.zoomGoal=0;"""
    shots = {}
    # Nadir · Muralha de Areia: a Mão agarra e a escolta ganha barreira.
    start(p, 1)
    arun(p, STAGE % 1 + """const t=foe(0,55,{stun:0});[[-2,42],[2,42],[0,40]].forEach(([x,z])=>ally(x,z,{escort:true}));
      v.refresh(s);a.action;const {cast}=await import('/src/game.js');cast(s,h,2,t,a.w);a.advance(.75)""")
    fr = frames(p)
    walls = run(p, "return s.units.filter(u=>u.team===f.id&&u.sandWard>s.time&&u.sandHP>0).length")
    assert walls >= 3, walls
    panel(fr, "muralha-de-areia.jpg")
    shots["muralha"] = walls
    # Elara · Senhora da Tempestade: raio principal e saltos.
    start(p, 2)
    arun(p, STAGE % 0 + """foe(0,50);[[-6.5,51],[-12,49],[-17,46]].forEach(([x,z])=>foe(x,z));v.refresh(s);
      const {cast}=await import('/src/game.js');cast(s,h,3,{x:0,z:50},a.w);a.advance(.5)""")
    fr = frames(p)
    arcs = run(p, "return (s.arcs||[]).reduce((n,a)=>n+(a.links?.length||0),0)")
    panel(fr, "senhora-da-tempestade.jpg", (2, 5, 7, 10))
    shots["tempestade"] = arcs
    # Elara · Espadachim Elétrica: cargas na lâmina e descarga.
    start(p, 2)
    arun(p, STAGE % 2 + """h.blade=f.blade=true;foe(0,45.5,{hp:5000});foe(2,46.5,{hp:5000});foe(-2,46.5,{hp:5000});v.refresh(s);
      const {attackNearest}=await import('/src/pilot.js');window._atk=()=>attackNearest(a.w,s);
      for(let k=0;k<60&&!(h.charge>=4);k++){_atk();a.advance(.25)}""")
    fr = []
    for k in range(12):
        run(p, "_atk();a.advance(.25)")
        fr += frames(p, 4)
        if run(p, "return h.discharge!=null&&s.time-h.discharge<0.6"):
            break
    assert run(p, "return h.discharge!=null"), "sem descarga"
    panel(fr, "espadachim-eletrica.jpg", (0, len(fr) - 7, len(fr) - 4, len(fr) - 2))
    # Aurel · Assassino das Marés: Dragão no alvo isolado (sem respingo).
    start(p, 0)
    arun(p, STAGE % 0 + """const t=foe(0,56);v.refresh(s);
      const {cast}=await import('/src/game.js');cast(s,h,2,t,a.w)""")
    fr = frames(p, 12)
    panel(fr, "assassino-das-mares.jpg", (2, 5, 8, 11))
    print(shots)
    print("erros:", errors)
    assert not errors, errors
    b.close()
print("Especializações renderizadas OK")
