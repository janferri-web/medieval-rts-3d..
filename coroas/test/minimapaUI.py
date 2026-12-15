# Minimapa: ameaças legíveis. Rivais perto da praça acendem o alerta (anel
# vermelho pulsante + borda), herói rival aparece em losango e o nosso em anel.
# Uso: servidor de desenvolvimento na porta 5198; python3 test/minimapaUI.py
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/minimapa")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
errors = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    p = b.new_page(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True, device_scale_factor=2)
    p.set_default_timeout(150000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(f"http://localhost:{port}/")
    p.wait_for_function("!!window.inspectGame")
    p.evaluate("()=>{inspectGame.action('startHero');document.querySelector('#pause').click()}")
    p.wait_for_timeout(600)
    calm = p.evaluate("()=>document.querySelector('#map').classList.contains('alert')")
    p.locator("#map").screenshot(path=str(out / "calmo.png"))
    assert not calm, "alerta sem ameaça"
    # Quatro soldados rivais a 30 m da nossa praça; herói rival a 12 m do nosso.
    # Avança até os rivais terem soldados (a praça própria fica em paz até aqui).
    p.evaluate("()=>{const a=inspectGame,s=a.state;let n=0;while(n<1200&&!s.units.some(u=>u.team!==s.player&&u.kind!=='w'&&u.kind!=='hero'&&u.hp>0)){a.advance(5);n+=5}}")
    p.evaluate("""()=>{const a=inspectGame,s=a.state,w=a.w,f=s.teams[s.player],t=w.towns[f.id];
      const foes=s.units.filter(u=>u.team!==f.id&&u.team!=null&&u.kind!=='w'&&u.kind!=='hero'&&u.hp>0).slice(0,4);
      if(!foes.length)throw new Error('rivais sem soldados');
      foes.forEach((u,i)=>{Object.assign(u,w.near({x:t.x+30*Math.cos(i),z:t.z+30*Math.sin(i)}));u.prevX=u.x;u.prevZ=u.z});
      const h=s.units.find(u=>u.team===f.id&&u.kind==='hero');Object.assign(h,w.near({x:t.x-70,z:t.z+40}));h.prevX=h.x;h.prevZ=h.z;
      const rh=s.units.find(u=>u.team!==f.id&&u.kind==='hero'&&u.hp>0);Object.assign(rh,w.near({x:h.x+12,z:h.z}));rh.prevX=rh.x;rh.prevZ=rh.z;
      a.advance(.25)}""")
    p.wait_for_timeout(900)
    alert = p.evaluate("()=>document.querySelector('#map').classList.contains('alert')")
    p.locator("#map").screenshot(path=str(out / "praca-atacada.png"))
    p.screenshot(path=str(out / "tela-praca-atacada.png"))
    print("calmo sem alerta:", not calm, "· praça atacada com alerta:", alert)
    assert alert, "praça atacada sem alerta"
    assert not errors, errors
    b.close()
print("minimapa OK")
