# Modo Herói: nenhum botão de toque se sobrepõe a outro, nos três heróis e em
# telas pequenas e grandes. Mede as caixas renderizadas (sem adivinhar).
# Uso: servidor de desenvolvimento na porta 5198; python3 test/sobreposicaoUI.py
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/sobreposicao")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
SIZES = [(568, 320), (640, 360), (667, 375), (740, 360), (844, 390), (915, 412), (1280, 720)]
MEASURE = """()=>{
 const sel='#pilot button:not([hidden]), #pilot #stick, #heroDock button, #minimap, #mini, .hud button';
 const els=[...document.querySelectorAll(sel)].filter(e=>{const r=e.getBoundingClientRect();const st=getComputedStyle(e);return r.width>0&&r.height>0&&st.visibility!=='hidden'&&st.display!=='none'&&e.offsetParent!==null});
 const box=e=>{const r=e.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height,name:(e.dataset.act||e.id||e.className||'').toString().slice(0,24)}};
 const b=els.map(box),bad=[];
 for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++){
   const p=b[i],q=b[j];
   if(els[i].contains(els[j])||els[j].contains(els[i]))continue;
   const ox=Math.min(p.x+p.w,q.x+q.w)-Math.max(p.x,q.x),oy=Math.min(p.y+p.h,q.y+q.h)-Math.max(p.y,q.y);
   if(ox>2&&oy>2)bad.push(p.name+' × '+q.name+' ('+Math.round(ox)+'×'+Math.round(oy)+')');
 }
 const off=b.filter(r=>r.x<-1||r.y<-1||r.x+r.w>innerWidth+1||r.y+r.h>innerHeight+1).map(r=>r.name+' fora da tela');
 return bad.concat(off);
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    fails = []
    total = 0
    for hero in (0, 1, 2):
        p = b.new_page(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True, device_scale_factor=2)
        p.set_default_timeout(150000)
        p.goto(f"http://localhost:{port}/")
        p.wait_for_function("!!window.inspectGame")
        p.evaluate("""(i)=>{const a=inspectGame;a.state.player=i;a.action('startHero');document.querySelector('#pause').click()}""", hero)
        p.evaluate("""()=>{const a=inspectGame,s=a.state,f=s.teams[s.player];
          // Pior caso: técnica suprema liberada, troca de arma (Elara) e escolta pedida.
          f.heroXP=60;s.units.find(u=>u.team===s.player&&u.kind==='hero').xp=60;
          f.escortRequested=true;f.coins=(f.coins||0)+500;a.advance(.25)}""")
        for (wd, ht) in SIZES:
            p.set_viewport_size({"width": wd, "height": ht})
            p.wait_for_timeout(250)
            p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            bad = p.evaluate(MEASURE)
            total += 1
            name = f"h{hero}-{wd}x{ht}"
            if bad:
                fails.append((name, bad))
                p.screenshot(path=str(out / (name + ".png")))
            if (wd, ht) in ((568, 320), (740, 360)):
                p.screenshot(path=str(out / (name + ".png")))
            print(name, "OK" if not bad else bad, flush=True)
        p.close()
    b.close()
    print(f"{total - len(fails)}/{total} combinações sem sobreposição")
    sys.exit(1 if fails else 0)
