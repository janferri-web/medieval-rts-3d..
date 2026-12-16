# 1.19 • Acampamento pela interface: botão ilustrado, toque no terreno,
# resposta do rei com retrato (recusa e aprovação), obra e minimapa.
# Uso: python test/acampamentoUI.py [porta]
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

port = sys.argv[1] if len(sys.argv) > 1 else "5198"
out = Path("verificacao/acampamento")
out.mkdir(parents=True, exist_ok=True)
errors = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"])
    for W, H in [(844, 390), (568, 320)]:
        p = b.new_page(viewport={"width": W, "height": H}, has_touch=True, is_mobile=True)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda e: errors.append(e.text) if e.type == "error" else None)
        p.set_default_timeout(240000)
        p.goto(f"http://127.0.0.1:{port}/")
        p.wait_for_function("!!window.inspectGame")

        def run(code):
            return p.evaluate('async ()=>{const a=inspectGame,s=a.state,v=a.v,w=a.w,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");' + code + "}")

        run("a.action('realm-0');a.action('startHero')")
        time.sleep(1)
        run("""const G=await import('/src/game.js');
          f.stock=[900,900,900,900];
          const t=w.towns[f.id];
          const kinds=['ar','ar','sw','sp','sw','sw'];
          G.workers(s,f).slice(0,6).forEach((u,j)=>Object.assign(u,w.near({x:t.x+12+j,z:t.z+12}),{kind:kinds[j],hp:G.stats[kinds[j]][0],mode:'idle',job:null,bag:null,dest:null,wp:null}));""")
        btn = p.locator("#pilot [data-act=camp]")
        assert btn.is_visible(), "botão Acampar visível"
        assert btn.locator("svg use").get_attribute("href") == "#art-tent", "ícone ilustrado"
        box = btn.bounding_box()
        # sem sobreposição com os vizinhos da barra
        for other in p.locator("#pilot #squad button").all():
            if other.get_attribute("data-act") == "camp" or not other.is_visible():
                continue
            o = other.bounding_box()
            if o is None:
                continue
            inter = max(0, min(box["x"] + box["width"], o["x"] + o["width"]) - max(box["x"], o["x"])) * max(
                0, min(box["y"] + box["height"], o["y"] + o["height"]) - max(box["y"], o["y"])
            )
            assert inter < 4, ("sobreposição", other.get_attribute("data-act"))

        # Registra cada aviso no instante em que aparece (o render por software é lento
        # demais para pegar o aviso de 3,5 s por amostragem).
        p.evaluate("""()=>{window.__seenToasts=[];const el=document.querySelector('#toasts');
          new MutationObserver(()=>{ if(el.querySelector('.kingFace')) window.__seenToasts.push({text:el.innerText,king:true,cls:el.className}); else if(el.innerText) window.__seenToasts.push({text:el.innerText,king:false,cls:el.className}); }).observe(el,{childList:true,subtree:true,characterData:true,attributes:true});}""")

        def wait_toast(part):
            for _ in range(120):
                seen = p.evaluate("window.__seenToasts")
                hit = [x for x in seen if part.lower() in x["text"].lower() and x["king"] and "king" in x["cls"]]
                if hit:
                    return hit[-1]["text"]
                time.sleep(0.25)
            raise AssertionError("aviso não apareceu: " + part + " / " + str(p.evaluate("window.__seenToasts")[-3:]) + " / " + str(run("return s.log.slice(0,4).map(l=>l.msg)")))

        # 1) Recusa: perto da aldeia.
        btn.tap()
        assert "Onde" in btn.text_content()
        q = run("const t=w.towns[f.id];const len=Math.hypot(t.x,t.z);const P={x:t.x-t.x/len*14,z:t.z-t.z/len*14};v.panTo(P);return 1")
        time.sleep(2)
        q = run("const t=w.towns[f.id];const len=Math.hypot(t.x,t.z);const P={x:t.x-t.x/len*14,z:t.z-t.z/len*14};const r=v.project(P,0);return [r.x,r.z,r.visible]")
        p.locator("#pause").click()
        time.sleep(1)
        p.touchscreen.tap(q[0], q[1])
        msg = wait_toast("Perto demais")
        p.screenshot(path=str(out / f"ui_recusa_{W}.png"))
        p.locator("#pause").click()
        assert run("return s.sites.filter(b=>b.type==='acampamento').length") == 0
        # 2) Aprovação: 80 m rumo ao centro.
        time.sleep(3)
        btn.tap()
        run("const t=w.towns[f.id];const len=Math.hypot(t.x,t.z);const P={x:t.x-t.x/len*80,z:t.z-t.z/len*80};h.x=P.x+t.x/len*12;h.z=P.z+t.z/len*12;h.prevX=h.x;h.prevZ=h.z;v.panTo(P);return 1")
        time.sleep(3)
        q = run("const t=w.towns[f.id];const len=Math.hypot(t.x,t.z);const P={x:t.x-t.x/len*80,z:t.z-t.z/len*80};const r=v.project(P,0);return [r.x,r.z,r.visible]")
        p.locator("#pause").click()
        time.sleep(1)
        stock0 = run("return f.stock.slice()")
        p.touchscreen.tap(q[0], q[1])
        time.sleep(1)
        stock1 = run("return f.stock.slice()")
        msg = wait_toast("Destacamento a caminho")
        p.screenshot(path=str(out / f"ui_aprovado_{W}.png"))
        p.locator("#pause").click()
        camp = run("const b=s.sites.find(b=>b.type==='acampamento');return b&&[b.started,b.ready,b.progress]")
        assert camp and camp[0] and not camp[1], camp
        assert [round(a - c, 6) for a, c in zip(stock0, stock1)] == [90, 40, 40, 10], (stock0, stock1)
        # 3) Obra até o fim, minimapa e painel do acampamento.
        run("const b=s.sites.find(b=>b.type==='acampamento');let n=0;while(!b.ready&&n<800){a.advance(.25);n++;}return b.ready")
        time.sleep(4)
        assert "Acampar 1/2" in btn.text_content(), btn.text_content()
        p.screenshot(path=str(out / f"ui_pronto_{W}.png"))
        print(W, "ok:", msg.replace("\n", " "))
        p.close()
print("ERROS", errors[:5])
assert not errors, errors
print("Acampamento pela interface OK")
