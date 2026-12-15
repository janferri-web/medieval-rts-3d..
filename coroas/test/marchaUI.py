from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path("verificacao/vanguarda")
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':844,'height':390},has_touch=True,device_scale_factor=1)
 errors=[]
 def error(e):
  errors.append(str(e));print('ERROR',e,flush=True)
 p.on('pageerror',error)
 p.on('console',lambda m:error(m.text[:250]) if m.type=='error' else None)
 p.set_default_timeout(120000)
 p.goto('http://localhost:5194/')
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,act=a.action,h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
 def shot(name):
  p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
  p.screenshot(path=str(out/(name+".png")))
  print(name,flush=True)
 def tap(action):
  p.locator('[data-act="'+action+'"]').first.tap(timeout=90000)
 p.wait_for_selector('[data-act=start]',timeout=150000)
 run("""act('start');document.querySelector('#pause').click();a.state.teams.forEach(f=>f.auto=false);a.advance(0)""")
 assert run("return s.units.filter(u=>u.kind=='hero').length===3&&s.units.length===39")
 def touch(code):
  pos=run("const pt="+code+";return [pt.x,pt.z]")
  print("touch",pos,flush=True)
  p.touchscreen.tap(*pos)
 def frame():
  p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
 shot('inicio')
 assert run("return v.actors.get(s.units[0].id).root.scale.x===1.80 && h.hp===320 && v.rts.zoom===0.5")
 run("act('build');act('build-quartel');act('confirmPlot');a.advance(32);v.panTo(a.w.towns[0]);act('army')")
 assert run("return s.sites.find(b=>b.type==='quartel').ready")
 tap("train-sp")
 assert run("return s.time===32 && a.selected().length===1 && a.selected()[0].kind==='sp' && !a.selected()[0].train")
 tap("train-ar")
 assert run("return s.time===32 && a.selected().map(u=>u.kind).join(',')==='sp,ar'")
 shot('prontos')
 touch('v.project({x:7,z:200})')
 assert run("return !a.selected().length && s.units.slice(-2).every(u=>u.dest)")
 run('a.advance(3)')
 shot('marcha')
 assert run("return s.units.slice(-2).every(u=>u.z<205)")
 run("s.teams[0].stock.fill(500);act('build');act('build-estabulo');act('confirmPlot');a.advance(45);act('army')")
 tap("train-lc")
 tap("train-hc")
 tap("train-ha")
 assert run("return a.selected().map(u=>u.kind).join(',')==='lc,hc,ha'")
 shot('cavalaria')
 p.locator('#mini').tap(position={'x':50,'y':50})
 assert run("return !a.selected().length && s.units.slice(-3).every(u=>u.dest || u.expedition!=null)")
 run("""act('close');a.advance(22);s.time=181;const m=s.sites.find(b=>b.team===1&&b.type==='ouro'),e=s.units.find(u=>u.team===1&&u.kind==='w');if(e.kind!=='w'||e.train)throw Error('O alvo precisa ser trabalhador');
 Object.assign(e,m.gate,{job:m.id,slot:0,mode:'ouro'});
 Object.assign(h,m.slots.find(t=>Math.hypot(t.x-e.x,t.z-e.z)>4&&Math.hypot(t.x-e.x,t.z-e.z)<8));
 v.refresh(s);act('findHero');v.panTo(e)""")
 frame()
 touch("v.project(s.units.find(u=>u.team===1&&u.kind==='w'),1.55)")
 assert run("return h.mark===s.units.find(u=>u.team===1&&u.kind==='w').id")
 shot('alvo')
 print(run("const e=s.units.find(u=>u.team===1&&u.kind==='w');for(let j=0;j<20&&e.damageAt==null;j++)a.advance(.25);return [e.kind,e.hp,s.time]"))
 shot("impacto")
 print(run("return [s.units.find(u=>u.id===h.mark).hp,v.actors.get(h.mark).currentName]"))
 assert run("return v.actors.get(h.mark).currentName==='arHit'")
 run("const id=h.mark;for(let j=0;j<18&&s.units.some(u=>u.id===id);j++)a.advance(.25);a.advance(.75)")
 shot('queda')
 assert run("return s.fallen.some(u=>u.kind==='w'&&v.actors.get(u.id).currentName==='arDeath')")
 assert not errors
 b.close()
