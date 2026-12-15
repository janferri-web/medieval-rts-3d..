from playwright.sync_api import sync_playwright
from pathlib import Path
import base64,time
out=Path('verificacao/selos/frames');out.mkdir(parents=True,exist_ok=True)
start=time.monotonic()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':768,'height':432},has_touch=True,is_mobile=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda e:errors.append(e.text) if e.type=='error' else None)
 p.set_default_timeout(240000)
 p.goto('http://localhost:5198/')
 p.wait_for_function("!!window.inspectGame")
 p.evaluate("""async()=>{window.requestAnimationFrame=()=>0;window.launch=(await import('/src/game.js')).cast}""")
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,v=a.v,s=a.state,f=s.teams[s.player],h=s.units.find(u=>u.kind==="hero"&&u.team===f.id);'+code+'}')
 for i in [1,2,0]:
  run(f"a.action('realm-{i}');a.action('startHero');document.querySelector('#pause').click()")
  run("""Object.assign(h,{x:0,z:41,angle:0,rank:1,xp:50,level:5});f.heroXP=50;s.teams.forEach(t=>t.auto=false);
    s.units.filter(u=>u.team!==f.id&&u.kind==='w').slice(0,4).forEach((u,j)=>Object.assign(u,{kind:j===3?'sw':'ar',hp:530,stun:0,x:[0,2.6,-2.85,3.2][j],z:50+1.22*j,angle:Math.PI,mode:'idle'}));
    v.rts.yaw=v.rts.yawGoal=-1.16;v.panTo({x:0,z:46});v.rts.zoom=v.rts.zoomGoal=0;
    a.advance(.25);v.refresh(s);""")
  for j in range(78 if i==0 else 66):
   if j and j%6==0:run("a.advance(.25)")
   if j in (6,30):
    k=2 if j==6 else 3
    assert run(f"return launch(s,h,{k},{{x:0,z:51}},a.w)")
   data=run("""v.draw(s,new Set([h.id]),null,1/24,"""+str(j%6/24)+""");const o=document.querySelector('#overlay'),base=document.querySelector('#scene'),cv=document.createElement('canvas');cv.width=768;cv.height=432;const ctx=cv.getContext('2d');ctx.drawImage(base,0,0,768,432);ctx.drawImage(o,0,0,768,432);return cv.toDataURL('image/jpeg',.968).split(',')[1]""")
   (out/f"{i}-{j:03d}.jpg").write_bytes(base64.b64decode(data))
   if j%12==0:print(i,j,round(time.monotonic()-start,1))
   assert not errors,errors
 b.close()
