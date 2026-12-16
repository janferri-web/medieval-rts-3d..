from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path("verificacao/coroa")
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
 errors=[]
 p.on('pageerror',lambda e:(errors.append(str(e)),print(str(e)[:200])))
 p.on('console',lambda e:print(e.text[:180]) if e.type=="error" else None)
 p.set_default_timeout(120000)
 p.goto("http://localhost:5198/")
 p.wait_for_function("!!window.inspectGame")
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
 def shot(name):
  p.screenshot(path=str(out/(name+'.png')));print(name)
 def act(name):
  scope='#modal ' if p.locator('#modal [data-act="'+name+'"]:visible').count() else ''
  p.locator(scope+'[data-act="'+name+'"]:visible').first.tap(timeout=35000)
 act('realm-2');shot("reinos")
 act('startHero')
 run("document.querySelector('#pause').click();f.coins=350;f.heroXP=h.xp=130;h.rank=2;h.level=8")
 assert run("return f.id===2&&f.heroMode")
 act('shop');act('buy-espada_real');act('slot-elmo');act('buy-elmo_real');act('slot-arma');act('buy-sol_imperial')
 assert run("return f.coins===40 && f.gear.arma==='sol_imperial' && f.gear.elmo==='elmo_real' && f.owned.length===3")
 shot('loja')
 act('skills');act("perk-0-1");act("perk-1-0");shot("talentos");act('resume')
 shot('controle')
 run("Object.assign(h,{x:0,z:43,hp:400});v.panTo(h);const u=s.units.find(t=>t.team===0&&t.kind==='w');Object.assign(u,{x:0,z:56,kind:'sw',stun:500,hp:500});s.teams.forEach(t=>t.auto=false);v.refresh(s);a.action('strike');a.advance(.25)")
 def render(name):
  import base64
  frame=run("""v.draw(s,new Set([h.id]),null,.18,.05);return document.querySelector('#scene').toDataURL().split(',')[1]""")
  (out/(name+'.png')).write_bytes(base64.b64decode(frame))
  print(name)
 render('elara')
 assert run("return v.actors.get(h.id).currentName==='arShoot' && s.strikes.some(a=>a.from===h.id&&a.travel>0)")
 run("a.advance(1);a.action('roll')")
 render('esquiva')
 assert run("return v.actors.get(h.id).currentName==='klDodgeB'")
 for i in (0,1,2,3,6):
  run(f"const e=s.events[{i}];h.x=e.x;h.z=e.z+6;h.roll=null;h.mark=h.focus=h.dest=h.wp=null;s.time=s.events[6].spawn+1+{i};a.advance(.25);v.panTo(e);v.rts.zoom=v.rts.zoomGoal=0;v.refresh(s)")
  render("sitio"+str(i))
  assert run(f"const actor=v.actors.get(h.id);return v.vision.visible(s.events[{i}])&&actor.bow.obj.visible&&!actor.getSlot('shield').visible")
 assert not errors,errors
 b.close()
