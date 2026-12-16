# 2.0 — Corte da Lua Cheia renderizado: botão no modo herói (sem sobrepor),
# rastro de água, cutelo, meia-lua, respingos e anéis de Encharcado; cartão
# nas habilidades e a cerimônia da vitória imperial.
# Uso: servidor na porta 5198; python3 test/luaUI.py [porta]
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/lua")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
PRE = 'const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'
CAREER = {
    "versao": 1, "vitorias": 1, "partidas": 1,
    "campanha": {"regioes": ["coroas", "valdoria"], "vencidos": [0], "pendente": False, "revelada": True, "lua": True},
}
INIT = (
    "localStorage.setItem('tres-coroas-carreira'," + json.dumps(json.dumps(CAREER)) + ");"
    "localStorage.setItem('tres-coroas-capitulo'," + json.dumps(json.dumps({"capitulo": 2, "reino": 0})) + ");"
)
ORBS = "return [...document.querySelectorAll('#pilot .orb')].filter(e=>!e.hidden&&getComputedStyle(e).display!=='none').map(e=>{const r=e.getBoundingClientRect();return {k:e.dataset.act||e.className,x:r.x,y:r.y,w:r.width,h:r.height}})"


def overlap(a, b):
    return a["x"] < b["x"] + b["w"] - 1 and b["x"] < a["x"] + a["w"] - 1 and a["y"] < b["y"] + b["h"] - 1 and b["y"] < a["y"] + a["h"] - 1


errors = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for vw, vh in [(844, 390), (568, 320)]:
        ctx = b.new_context(viewport={"width": vw, "height": vh}, has_touch=True, is_mobile=True)
        ctx.add_init_script(INIT)
        p = ctx.new_page()
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: m.type == "error" and errors.append(m.text))
        p.set_default_timeout(240000)
        p.goto(f"http://127.0.0.1:{port}/")
        p.wait_for_function("!!window.inspectGame")
        run = lambda code: p.evaluate("()=>{" + PRE + code + "}")
        run("a.action('startHero')")
        p.wait_for_timeout(1500)
        assert run("return !!f.lua"), "Corte da Lua não liberado pela carreira"
        orbs = run(ORBS)
        lua = next((o for o in orbs if o["k"] == "lua"), None)
        assert lua, ("botão da Lua ausente", orbs)
        assert lua["x"] >= 0 and lua["x"] + lua["w"] <= vw and lua["y"] + lua["h"] <= vh, ("botão fora da tela", lua)
        clash = [o["k"] for o in orbs if o is not lua and overlap(o, lua)]
        assert not clash, ("botão da Lua sobrepõe", clash, lua)
        print(vw, "botão Lua", {k: round(v) for k, v in lua.items() if k != "k"})
        # Inimigos à frente do herói, longe da muralha e parados.
        run("document.querySelector('#pause').click();"
            "Object.assign(h,{x:0,z:150,prevX:0,prevZ:150,dest:null,wp:null,hp:99999,luaCool:0});"
            "const foes=s.units.filter(u=>u.team!==s.player&&u.hp>0&&u.kind!=='w'&&u.kind!=='hero'&&!u.dead).slice(0,5);"
            "foes.forEach((u,i)=>Object.assign(u,{x:-4+i*2,z:140-(i%2)*1.5,prevX:-4+i*2,prevZ:140-(i%2)*1.5,dest:null,wp:null,stun:99,hp:Math.max(u.hp,400)}));"
            "s.units.forEach(u=>{if(u.team!==s.player&&!foes.includes(u)&&Math.hypot(u.x-h.x,u.z-h.z)<60){u.x+=200;u.prevX=u.x}});"
            "a.advance(.25);a.follow(false);v.panTo({x:0,z:146});v.rts.zoom=v.rts.zoomGoal=0.12;v.refresh(s)")
        p.wait_for_timeout(700)
        before = run("return s.units.filter(u=>u.team!==s.player&&Math.hypot(u.x,u.z-140)<8).map(u=>u.hp)")
        p.touchscreen.tap(lua["x"] + lua["w"] / 2, lua["y"] + lua["h"] / 2)
        p.wait_for_timeout(100)
        cast = run("return (s.magic||[]).some(m=>m.key==='lua')")
        assert cast, ("toque no botão não lançou o corte", run("return document.querySelector('#toast')?.textContent"))
        run("a.follow(false);v.panTo({x:0,z:146});v.rts.zoom=v.rts.zoomGoal=0.12")
        names = ["lua-avanco", "lua-corte", "lua-meialua", "lua-encharcado"]
        for i, name in enumerate(names):
            run("a.advance(.25);v.refresh(s)")
            p.wait_for_timeout(450)
            if vw == 844 or name == "lua-corte":
                p.screenshot(path=str(out / f"{name}-{vw}.png"))
        after = run("return {hp:s.units.filter(u=>u.team!==s.player&&Math.hypot(u.x,u.z-140)<14).map(u=>u.hp),soaked:s.units.filter(u=>u.soaked>s.time).length,cool:+(h.luaCool-s.time).toFixed(1)}")
        print(vw, "antes", before, "depois", after)
        assert after["soaked"] > 0, "ninguém ficou Encharcado"
        assert after["cool"] > 5, "recarga não começou"
        cls = run("return document.querySelector('[data-act=lua]').className")
        assert "ready" not in cls.split(), ("botão segue pronto na recarga", cls)
        if vw == 844:
            run("a.action('skills')")
            p.wait_for_timeout(700)
            card = run("const c=document.querySelector('#modal .art-card.moon');if(!c)return null;c.scrollIntoView({block:'center'});return c.textContent.slice(0,120)")
            assert card, "cartão da Lua ausente nas habilidades"
            print("cartão:", card)
            p.wait_for_timeout(400)
            p.screenshot(path=str(out / "habilidades-lua.png"))
        ctx.close()
    # Cerimônia: vitória do herói no capítulo 2, uma vez só.
    ctx = b.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    career = dict(CAREER, campanha=dict(CAREER["campanha"], lua=False))
    ctx.add_init_script(
        "localStorage.setItem('tres-coroas-carreira'," + json.dumps(json.dumps(career)) + ");"
        "localStorage.setItem('tres-coroas-capitulo'," + json.dumps(json.dumps({"capitulo": 2, "reino": 0})) + ");"
    )
    p = ctx.new_page()
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(240000)
    p.goto(f"http://127.0.0.1:{port}/")
    p.wait_for_function("!!window.inspectGame")
    run = lambda code: p.evaluate("()=>{" + PRE + code + "}")
    run("a.action('startHero')")
    p.wait_for_timeout(1200)
    assert not run("return !!f.lua"), "Lua liberada antes da vitória"
    run("const pal=s.sites.find(b=>b.type==='salao'&&b.team!==s.player);pal.hp=0;a.advance(1)")
    p.wait_for_timeout(2500)
    won = run("return {w:s.winner,p:s.player,lua:!!f.lua,txt:document.querySelector('#modal').innerText.slice(0,400)}")
    print("vitória:", {k: v for k, v in won.items() if k != "txt"})
    p.screenshot(path=str(out / "cerimonia-imperial.png"))
    assert won["w"] == won["p"], ("vitória imperial não aconteceu", won)
    assert "império caiu" in won["txt"].lower(), ("cerimônia ausente", won["txt"])
    saved = json.loads(p.evaluate("localStorage.getItem('tres-coroas-carreira')"))
    print("carreira:", {k: saved["campanha"].get(k) for k in ("lua", "imperio")})
    assert saved["campanha"].get("lua") and saved["campanha"].get("imperio"), saved["campanha"]
    ctx.close()
    print("erros:", errors)
    b.close()
assert not errors, errors
print("Corte da Lua Cheia renderizado")
