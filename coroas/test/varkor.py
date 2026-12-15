from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
folder=Path(sys.argv[1] if len(sys.argv)>1 else 'verificacao/varkor')
folder.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1152,'height':648})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda e:errors.append(e.text[:450]) if e.type=='error' or 'falha no GLB' in e.text else None)
 p.set_default_timeout(100000)
 p.goto('http://localhost:5173/')
 p.wait_for_selector('[data-act=start]')
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,w=a.w,act=a.action,e=s.events[6],g=e.guard;'+code+'}')
 def shot(n):
  p.evaluate("new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res(true))))")
  p.screenshot(path=str(folder/(n+'.png')))
  print(n,run('return [s.time,g?.hp,g?.cast?.at,g?.blast?.at,e.owner]'),errors,flush=True)
 run("act('start');document.getElementById('pause').click()")
 run("""s.teams.forEach(f=>f.auto=false);s.time=e.spawn-.25
 for(const [i,u] of s.units.filter(u=>u.team===s.player).sort((a,b)=>Number(b.kind==='hero')-Number(a.kind==='hero')).slice(0,6).entries()){
 const [x,z]=[[0,5],[8,6],[11,2],[-9,4],[-7,9],[5,8]][i];
 Object.assign(u,{x:e.x+x,z:e.z+z,hp:i?85:290,kind:i?'ar':'hero',wp:null,job:null,dest:null})}
 a.advance(.25);v.refresh(s);act('decree-'+(s.time<270?'march':'harvest'));act('close');v.panTo(e);v.rts.zoom=v.rts.zoomGoal=0;v.rts.yaw=v.rts.yawGoal=.48;v.rts.tilt=v.rts.tiltGoal=-7""")
 shot('arena')
 hit=run("const q=v.project(e,2.8);return [q.x,q.z,v.hitDragon(q.x,q.z)]")
 print('malha clicável',hit,flush=True)
 assert hit[2]
 p.mouse.click(hit[0],hit[1])
 assert run("return !!panelOpen();function panelOpen(){return document.querySelector('#panel [data-act=quest-6]')}")
 run("act('close');act('allArmy')")
 p.mouse.click(hit[0],hit[1])
 assert run("return s.units.filter(u=>u.expedition===6).length===6")
 
 run("a.advance(1.5)")
 shot('mordida')
 run("a.advance(3.5)")
 shot('aviso')
 p.keyboard.press("x")
 assert run("return s.units.some(u=>u.evading>s.time)")
 run("a.advance(1)")
 shot('sopro')
 run("a.advance(.5)")
 shot('impacto')
 run("for(let i=0;i<120&&g.hp>0;i++)a.advance(.25)")
 shot('derrota')
 run("a.advance(1)")
 shot('queda')
 run("a.advance(2)")
 shot('coracao')
 run("a.advance(6)")
 print('captura',run('return [e.gold,e.owner,s.teams[0].heart,s.awards]'),errors,flush=True)
 assert run('return e.owner===0 && e.gold[0]===150 && s.teams[0].heroXP===60')
 assert not errors
 b.close()
