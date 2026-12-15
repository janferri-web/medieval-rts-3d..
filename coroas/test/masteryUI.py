from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path("verificacao/maestria")
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1152,'height':648},has_touch=True,device_scale_factor=0.75)
 errors=[]
 def error(e):
  errors.append(str(e));print('ERROR',e,flush=True)
 p.on('pageerror',error)
 p.on('console',lambda m:error(m.text[:250]) if m.type=='error' else None)
 p.set_default_timeout(60000)
 p.goto('http://localhost:5173/')
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,act=a.action,h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
 def shot(name):
  p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
  p.screenshot(path=str(out/(name+".png")))
  print(name,flush=True)
 def tap(action):
  p.locator('[data-act="'+action+'"]').first.tap(timeout=90000)
 def scene(team):
  run("s.player="+str(team)+";act('start');")
  run("""document.getElementById('pause').click();s.time=190;s.teams.forEach(f=>f.auto=false);
  const f=s.teams[s.player];f.stock[2]=400;
  const hero=s.units.find(u=>u.team===s.player&&u.kind==="hero");
  Object.assign(hero,{x:0,z:43,hp:273,kind:'hero',rank:2,xp:115,angle:0});f.heroXP=115;
  s.units.filter(u=>u.team!==s.player).slice(0,3).forEach((u,i)=>Object.assign(u,{kind:'sw',x:i*3-3,z:52,hp:155,angle:Math.PI}));
  v.panTo({x:0,z:47});v.rts.zoom=v.rts.zoomGoal=.22;v.refresh(s);act('decree-harvest');act('close');act('findHero');v.panTo({x:0,z:47});""")
 def use(slot,team):
  tap("cast-"+str(slot))
  x,y=run("const q=v.project({x:0,z:52});return [q.x,q.z]")
  p.mouse.move(x,y)
  if not team: shot('mira'+str(slot))
  p.touchscreen.tap(x,y)
  assert run("return h.cool?.["+str(slot)+"]>s.time"),run('return [h.x,h.z,h.cool,document.querySelector("#toasts").innerText]')
  run("a.advance("+(".25" if slot==2 else ".75")+");v.refresh(s)")
  shot(str(team)+('linha' if slot==2 else 'suprema'))
  run("a.advance(1);v.refresh(s)")
  if not team:shot("impacto"+str(slot))
 p.wait_for_selector('[data-act=start]',timeout=100000)
 run("act('start')")
 scene(0)
 shot('heroi')
 p.locator('#heroDock .openBag').tap()
 shot('escolha')
 tap('path-0')
 assert run('return s.teams[0].path===0')
 tap('returnHero')
 p.locator('#heroDock .openBag').tap()
 tap('buy-0')
 tap('item-1')
 shot('par')
 tap('buy-1')
 assert run('return s.teams[0].stock[2]===210')
 p.set_viewport_size({'width':844,'height':390})
 shot('mobile')
 tap('sell-1');tap('returnHero')
 assert run('return s.teams[0].stock[2]===269')
 shot('campo')
 p.locator('#heroDock .vitals').tap()
 shot('livro');tap('returnHero')
 run("act('save');act('load');document.getElementById('pause').click()")
 assert run('return s.teams[0].path===0&&s.teams[0].items[0]===0')
 p.set_viewport_size({'width':1152,'height':648})
 for team in range(3):
  scene(team)
  run("a.advance(.25);v.refresh(s)")
  p.locator('#heroDock .openBag').tap()
  tap('path-1');tap('returnHero')
  run("const e=s.units.find(u=>u.team!==s.player&&u.kind==='sw');Object.assign(e,{kind:'hero',hp:1})")
  use(2,team)
  assert run('return s.teams[s.player].chronicle.casts[2]===1')
  if not team: shot('triunfo')
 run("s.winner=s.player;s.reason='Domínio';act('new');act('cancel')")
 p.locator('.chronicle summary').tap()
 shot('fim')
 assert not errors
 b.close()
