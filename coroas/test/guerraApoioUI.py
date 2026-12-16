# 2.0 • Apoio na Guerra Imperial pela interface: linha "Catapulta" na
# escolta (só na guerra), pedido só de catapultas, catapultas seguindo o
# herói e atirando, botão Acampar e acampamento de guerra erguido na frente.
# Uso: servidor na porta 5198; python3 test/guerraApoioUI.py [porta]
import json
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/apoio")
out.mkdir(exist_ok=True, parents=True)
port = next((a for a in sys.argv[1:] if a.isdigit()), "5198")
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
PRE = 'const a=inspectGame,s=a.state,v=a.v,w=a.w,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero"),e=s.teams.find(t=>t.imperial);'
CAREER = {
    "versao": 1, "vitorias": 1, "partidas": 1,
    "campanha": {"regioes": ["coroas", "valdoria"], "vencidos": [0], "pendente": False, "revelada": True},
}
INIT = (
    "localStorage.setItem('tres-coroas-carreira'," + json.dumps(json.dumps(CAREER)) + ");"
    "localStorage.setItem('tres-coroas-capitulo'," + json.dumps(json.dumps({"capitulo": 2, "reino": 0})) + ");"
)
errors = []
report = {}


def inside(box, vw, vh):
    return box and box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["width"] <= vw + 0.5 and box["y"] + box["height"] <= vh + 0.5


with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for vw, vh in [(844, 390)] if "--rapido" in sys.argv else [(844, 390), (568, 320)]:
        ctx = b.new_context(viewport={"width": vw, "height": vh}, has_touch=True, is_mobile=True)
        ctx.add_init_script(INIT)
        p = ctx.new_page()
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: m.type == "error" and errors.append(m.text))
        p.set_default_timeout(240000)
        p.goto(f"http://127.0.0.1:{port}/")
        p.wait_for_function("!!window.inspectGame")
        run = lambda code: p.evaluate("()=>{" + PRE + code + "}")
        assert run("return s.chapter") == 2
        run("a.action('startHero')")
        p.wait_for_timeout(1200)
        # Guerra em andamento; o herói fica num ponto calmo diante da aldeia.
        run("a.advance(60);const t=w.towns[f.id];Object.assign(h,w.near({x:t.x,z:t.z-60}),{dest:null,wp:null});h.prevX=h.x;h.prevZ=h.z;a.advance(.5)")

        # 1) Escolta: linha da catapulta, dentro da tela, até 2.
        p.locator("#pilot [data-act=escort]").tap()
        p.wait_for_timeout(500)
        row = p.locator("#modal .support")
        assert row.is_visible(), "linha da catapulta na escolta"
        assert row.locator("svg use").first.get_attribute("href") == "#art-catapult"
        for sel in ["[data-act=add-catapulta]", "[data-act=drop-catapulta]", "[data-act=sendEscort]"]:
            bb = p.locator("#modal " + sel).bounding_box()
            assert inside(bb, vw, vh), (sel, bb)
        p.locator("#modal [data-act=add-catapulta]").tap()
        p.locator("#modal [data-act=add-catapulta]").tap()
        p.wait_for_timeout(300)
        assert p.locator("#modal .support section b").text_content() == "2"
        assert p.locator("#modal [data-act=add-catapulta]").is_disabled(), "limite de 2"
        assert not p.locator("#modal [data-act=sendEscort]").is_disabled(), "confirma só com catapultas"
        p.screenshot(path=str(out / f"escolta-catapultas-{vw}.png"))
        p.locator("#modal [data-act=sendEscort]").tap()
        p.wait_for_timeout(400)
        assert run("return s.war.support") == 2
        # Reabrindo, o pedido aparece; pedir de novo não duplica.
        p.locator("#pilot [data-act=escort]").tap()
        p.wait_for_timeout(300)
        assert p.locator("#modal .support section b").text_content() == "2"
        p.locator("#modal [data-act=sendEscort]").tap()
        p.wait_for_timeout(300)
        run("let n=0;while(s.war.engines.filter(c=>c.escort&&c.hp>0).length<2&&n<400){a.advance(.25);n++}h.hp=Math.max(h.hp,300);a.advance(30)")
        live = run("return s.war.engines.filter(c=>c.escort&&c.hp>0).map(c=>Math.round(Math.hypot(c.x-h.x,c.z-h.z)))")
        assert len(live) == 2 and all(d < 18 for d in live), live
        report["apoio_seguindo_" + str(vw)] = live

        if vw == 844:
            # 2) Catapultas atrás do herói. Jogo pausado: o tempo só anda com advance.
            p.locator("#pause").click()
            run("h.angle=Math.PI;a.follow(false);v.panTo({x:h.x,z:h.z-4});v.rts.zoom=v.rts.zoomGoal=0.75;v.refresh(s)")
            p.wait_for_timeout(1200)
            p.screenshot(path=str(out / "catapultas-seguem.png"))
            # 3) Tiro: grupo imperial diante do herói; foto com a pedra no ar e depois a poeira.
            run("const P={x:h.x,z:h.z-22};s.units.forEach(u=>{if(u!==h&&u.hp>0&&Math.hypot(u.x-P.x,u.z-P.z)<30&&u.team!==s.player)u.x+=150});h.stun=99")
            # Soldados imperiais trazidos para perto (os que existem: nada criado fora do motor).
            n = run("""const P={x:h.x,z:h.z-22};const list=s.units.filter(u=>u.team===e.id&&u.hp>0&&['sw','sp','ar','lc','hc'].includes(u.kind)&&u.tower==null).slice(0,4);
              list.forEach((u,i)=>{Object.assign(u,w.near({x:P.x+(i%2),z:P.z+(i>>1)}),{stun:99,dest:null,wp:null,prevX:P.x,prevZ:P.z});});
              window.__pack=list.map(u=>[u.id,u.hp]);return list.length""")
            assert n >= 3, n
            shot = None
            for _ in range(60):
                shot = run("a.advance(.25);h.hp=Math.max(h.hp,300);const c=s.war.engines.filter(c=>c.escort).map(c=>c.id);const p=s.war.shots.filter(p=>c.includes(p.engine)&&s.time-p.at<0.3).pop();return p?{at:p.at,low:!!p.low,tx:p.to.x,tz:p.to.z,now:s.time,pack:window.__pack.map(([id])=>{const u=s.units.find(q=>q.id===id);return u&&[+u.x.toFixed(1),+u.z.toFixed(1)]}),others:s.units.filter(u=>u.team===e.id&&u.hp>0&&u.kind!=='w'&&u.tower==null&&Math.hypot(u.x-h.x,u.z-h.z)<30).length}:null")
                if shot:
                    break
            assert shot and shot["low"], shot
            run("a.advance(.5);v.panTo({x:h.x,z:h.z-4});v.refresh(s)")
            p.wait_for_timeout(900)
            p.screenshot(path=str(out / "catapulta-pedra-no-ar.png"))
            run("a.advance(1.25);v.panTo({x:h.x,z:h.z-4});v.refresh(s)")
            p.wait_for_timeout(700)
            p.screenshot(path=str(out / "catapulta-impacto.png"))
            hit = run("return window.__pack.map(([id,hp])=>{const u=s.units.find(q=>q.id===id);return u?Math.round(hp-u.hp):'morto'})")
            assert sum(1 for x in hit if x == 'morto' or x > 0) >= 3, ("acertou o grupo", hit, shot, run("return [s.time,(s.war.impacts||[]).length]"))
            report["pedra_dano"] = hit
            run("h.stun=0")
            p.locator("#pause").click()

            # 4) Acampamento de guerra pelo botão: toque no lugar da base avançada.
            btn = p.locator("#pilot [data-act=camp]")
            assert btn.is_visible(), "botão Acampar na guerra"
            run("f.stock=f.stock.map(n=>Math.max(n,400))")
            P = run("const t=w.towns[f.id],g=s.sites.find(b=>b.type==='portao'&&b.portao==='sul');const d=Math.hypot(t.x-g.x,t.z-g.z),k=165/d;const P=w.near({x:Math.round(g.x+(t.x-g.x)*k-(t.z-g.z)/d*16),z:Math.round(g.z+(t.z-g.z)*k+(t.x-g.x)/d*16)});Object.assign(h,w.near({x:P.x,z:P.z+14}),{dest:null,wp:null});h.prevX=h.x;h.prevZ=h.z;return P")
            btn.tap()
            run(f"a.follow(false);v.panTo({json.dumps(P)});v.refresh(s)")
            time.sleep(2)
            q = run(f"const r=v.project({json.dumps(P)},0);return [r.x,r.z,r.visible]")
            p.locator("#pause").click()
            time.sleep(0.6)
            stock0 = run("return f.stock.slice()")
            p.touchscreen.tap(q[0], q[1])
            time.sleep(0.8)
            stock1 = run("return f.stock.slice()")
            p.locator("#pause").click()
            site = run("const b=s.sites.find(b=>b.type==='acampamento'&&b.team===f.id&&b.started);return b?{x:b.x,z:b.z,id:b.id}:null")
            assert site, ("acampamento de guerra aceito", run("return s.log.slice(0,4).map(l=>l.msg)"))
            assert [round(a - c, 6) for a, c in zip(stock0, stock1)] == [70, 40, 0, 0], (stock0, stock1)
            ready = run("const b=s.sites.find(b=>b.type==='acampamento'&&b.team===f.id);let n=0;while(!b.ready&&n<1600){a.advance(.25);h.hp=Math.max(h.hp,300);n++;}return [b.ready,Math.round(n/4)]")
            assert ready[0], ready
            report["acampamento_pronto_s"] = ready[1]
            run(f"v.panTo({{x:{site['x']},z:{site['z']}-14}});v.rts.zoom=v.rts.zoomGoal=0.45;a.follow(false);v.refresh(s)")
            p.wait_for_timeout(1200)
            p.screenshot(path=str(out / "acampamento-de-guerra.png"))
            # Catapultas de apoio repostas saem da base avançada.
            run("s.war.support=0;a.advance(1);s.war.support=1;a.advance(2)")
            d = run(f"const c=s.war.engines.find(c=>c.escort&&c.hp>0);return c?Math.round(Math.hypot(c.x-({site['x']}),c.z-({site['z']}))):null")
            assert d is not None and d < 30, d
            report["apoio_sai_da_base"] = d
        ctx.close()
    b.close()
print(json.dumps(report))
print("Erros", errors)
assert not errors, errors
print("Apoio na guerra pela interface OK")
