# Torres de defesa renderizadas no jogo: herói ergue, abriga e os arqueiros
# atiram do alto. Uso: servidor de desenvolvimento na porta 5198.
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/torres")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]


def run(p, code):
    return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");' + code + "}")


def shot(p, name):
    p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))")
    p.screenshot(path=str(out / (name + ".png")))
    print(name, flush=True)


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    errors = []
    p = b.new_page(viewport={"width": 1152, "height": 648}, has_touch=True, device_scale_factor=1)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda m: errors.append(m.text[:250]) if m.type == "error" else None)
    p.set_default_timeout(150000)
    p.goto(f"http://localhost:{port}/")
    p.wait_for_function("!!window.inspectGame")
    run(p, "a.action('startHero');document.querySelector('#pause').click()")
    run(p, """s.teams.forEach(t=>t.auto=t.id===f.id);f.stock=[900,900,900,900];
      const t=a.w.towns[f.id];Object.assign(h,a.w.near({x:t.x*0.6,z:t.z*0.6}),{angle:Math.PI});h.prevX=h.x;h.prevZ=h.z;
      a.advance(.25);v.panTo(h);v.refresh(s)""")
    label = p.locator("#squad .tower span").inner_text()
    assert label == "Erguer", label
    p.locator("[data-act=tower]").first.tap()
    assert run(p, "return s.sites.filter(b=>b.field&&b.team===f.id).length") == 1
    run(p, "for(let i=0;i<40;i++)a.advance(.25);v.refresh(s)")
    shot(p, "obra")
    run(p, "for(let i=0;i<40;i++)a.advance(.25);v.refresh(s)")
    assert run(p, "return s.sites.find(b=>b.field&&b.team===f.id).ready")
    # Soldados do reino perto da torre: três arqueiros e um espadachim.
    run(p, """const {stats}=window.__stats||{};const b=s.sites.find(b=>b.field&&b.team===f.id);
      const kinds=['ar','ar','ar','sw'];
      s.units.filter(u=>u.team===f.id&&u.kind==='w').slice(0,4).forEach((u,j)=>Object.assign(u,a.w.near({x:b.gate.x+j-1.5,z:b.gate.z+3}),{kind:kinds[j],hp:120,job:null,bag:null,mode:'idle',dest:null,wp:null}));
      a.advance(.25)""")
    p.locator("[data-act=tower]").first.tap()
    run(p, "for(let i=0;i<60;i++)a.advance(.25)")
    n = run(p, "const b=s.sites.find(b=>b.field&&b.team===f.id);return s.units.filter(u=>u.tower===b.id).length")
    assert n == 4, n
    # Um rival a ~30 m: os arqueiros do alto atiram.
    run(p, """const b=s.sites.find(b=>b.field&&b.team===f.id),t=a.w.towns[f.id];
      const dx=b.x-t.x,dz=b.z-t.z,l=Math.hypot(dx,dz);
      const foe=s.units.find(u=>u.team!==f.id&&u.kind==='w');s.teams[foe.team].auto=false;
      Object.assign(foe,a.w.near({x:b.x+dx/l*28,z:b.z+dz/l*28}),{kind:'sw',hp:900,stun:9999,job:null,bag:null,mode:'idle',dest:null,wp:null});
      foe.prevX=foe.x;foe.prevZ=foe.z;window.__foe=foe.id;
      for(let i=0;i<9;i++)a.advance(.25);
      Object.assign(h,a.w.near({x:b.x-dx/l*10,z:b.z-dz/l*10}));h.prevX=h.x;h.prevZ=h.z;
      v.panTo({x:(b.x+foe.x)/2,z:(b.z+foe.z)/2});v.refresh(s)""")
    hp = run(p, "return s.units.find(u=>u.id===window.__foe).hp")
    shot(p, "abrigados")
    assert hp < 900, hp
    assert p.locator("#squad .tower span").inner_text() == "Esvaziar"
    # Painel da torre no modo reino.
    run(p, "const b=s.sites.find(b=>b.field&&b.team===f.id);a.action('site-'+b.id)")
    run(p, "act=a.action")
    p.set_viewport_size({"width": 844, "height": 390})
    shot(p, "celular")
    run(p, "act('save');act('load');document.querySelector('#pause').click()")
    assert run(p, "return s.units.filter(u=>u.tower!=null).length") == 4
    assert not errors, errors
    print("torresUI OK • erguer, obra, abrigar 4, tiro do alto (rival", 900 - hp, "PV), save/load")
    b.close()
