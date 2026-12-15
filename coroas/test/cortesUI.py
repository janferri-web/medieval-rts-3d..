# Modo Herói: nenhum texto de poder, loja ou HUD aparece cortado (reticências ou
# linhas escondidas), nos três heróis e em telas pequenas e grandes.
# Uso: servidor de desenvolvimento na porta 5198; python3 test/cortesUI.py
import sys
from pathlib import Path
out = Path('verificacao/cortes'); out.mkdir(exist_ok=True, parents=True)
bad = []
from playwright.sync_api import sync_playwright
ARGS = ["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-dev-shm-usage"]
SIZES=[(568,320),(667,375),(844,390),(1280,720)]
CUT="""()=>{const out=[];for(const e of document.querySelectorAll('#modal *, #pilot span, #pilot b, #heroDock *, #goal *, #toasts *')){
 const st=getComputedStyle(e);if(st.display==='none'||!e.offsetParent)continue;
 const t=(e.innerText||'').trim();if(!t||e.children.length>3)continue;
 const hid=/hidden|clip/.test(st.overflow+st.overflowX+st.overflowY)||st.textOverflow==='ellipsis'||st.webkitLineClamp!=='none';
 if(hid&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2))out.push((e.className||e.tagName)+': '+t.slice(0,60).replace(/\\n/g,' / '));}
 return [...new Set(out)];}"""
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path="/usr/bin/chromium",args=ARGS)
  for hero in (0,1,2):
    p=b.new_page(viewport={"width":844,"height":390},has_touch=True,is_mobile=True)
    p.set_default_timeout(150000)
    p.goto("http://localhost:5198/");p.wait_for_function("!!window.inspectGame")
    p.evaluate("(i)=>{const a=inspectGame;a.state.player=i;a.action('startHero');document.querySelector('#pause').click()}",hero)
    p.evaluate("""()=>{const a=inspectGame,s=a.state,f=s.teams[s.player];f.heroXP=200;s.units.find(u=>u.team===s.player&&u.kind==='hero').xp=200;f.coins=999;a.advance(.25)}""")
    for (w,h) in SIZES:
      p.set_viewport_size({"width":w,"height":h});p.wait_for_timeout(200)
      r=p.evaluate(CUT)
      if r: print(hero,w,h,"hud",r); bad.append(r)
      for d in ("skills","shop"):
        p.evaluate("(d)=>inspectGame.action(d)",d);p.wait_for_timeout(150)
        r=p.evaluate(CUT)
        if r: print(hero,w,h,d,r); bad.append(r)
        if (w,h)==(568,320): p.screenshot(path=str(out / f"h{hero}-{d}-568x320.png"))
        p.evaluate("()=>inspectGame.action('resume')")
    p.close()
  b.close()
  print("textos cortados:", len(bad)); sys.exit(1 if bad else 0)
