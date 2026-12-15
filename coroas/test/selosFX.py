from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path("verificacao/selos")
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda e: (print(e.text[:1000]),errors.append(e.text)) if e.type=="error" else None)
 p.set_default_timeout(120000)
 p.goto("http://localhost:5198/")
 p.wait_for_function("!!window.inspectGame")
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
 import base64
 for i in [1,2,0]:
  run(f"a.action('realm-{i}');a.action('startHero');document.querySelector('#pause').click()")
  run("""Object.assign(h,{x:0,z:43,angle:0,rank:1,xp:50,level:5});f.heroXP=50;
   s.teams.forEach(t=>t.auto=false);
   const units=s.units.filter(u=>u.team!==f.id&&u.kind==='w').slice(0,4);
   units.forEach((u,j)=>Object.assign(u,{kind:'sw',hp:400,stun:300,x:[0,2,-2,0][j],z:48+j}));
   v.panTo({x:0,z:48});v.rts.zoom=v.rts.zoomGoal=.08;
   a.advance(.25);v.refresh(s)""")
  p.evaluate("""async ()=>{const {cast}=await import('/src/game.js');window.fireSeal=(s,h,i)=>cast(s,h,i,{x:0,z:50},inspectGame.w)}""")
  def draw(k):
   frame=run("""v.draw(s,new Set([h.id]),null,.13,.18);const o=document.querySelector('#overlay'),base=document.querySelector('#scene'),cv=document.createElement('canvas');cv.width=844;cv.height=390;const ctx=cv.getContext('2d');ctx.drawImage(base,0,0,844,390);ctx.drawImage(o,0,0,844,390);return cv.toDataURL().split(',')[1]""")
   (out/(str(i)+k+'.png')).write_bytes(base64.b64decode(frame))
   print(i,k,run("return [f.id,v.actors.get(h.id).currentName]"))
  run("a.action('protect');a.advance(.25)")
  draw('guarda')
  assert run("const actor=v.actors.get(h.id);return actor.currentName==='swBlock'&&actor.getSlot('shield').visible&&(!actor.bow||actor.bowStowed)")
  assert run("a.advance(.5);return fireSeal(s,h,2)")
  run("a.advance(.25)")
  draw('tecnica')
  assert run("return v.actors.get(h.id).currentName") == ['tideCut','sandLift','arShoot'][i]
  if i==2:assert run("const actor=v.actors.get(h.id);return actor.currentName==='arShoot'&&!actor.getSlot('main').visible&&!actor.bowStowed&&actor.getSlot('sheathed').visible")
  if i==0:
   run("a.advance(.5)")
   draw("salto")
   assert run("return !!h.flash&&h.cool[2]>s.time")
  if i==1:
   run("a.advance(.25)");draw('manto')
  if i==2:
   run('a.advance(.25)');draw('flecha');run('a.advance(.5)');draw('veneno');assert run('return s.poison?.length>=3')
  assert run("a.advance(1);return fireSeal(s,h,3)")
  if i==2:
   run("a.advance(.5)");draw("espadaRaio")
  elif i==1:
   run("a.advance(.25)");draw("subida");run("a.advance(.5)")
  else:run("a.advance(s.magic.at(-1).delay-.25)")
  draw('suprema')
  assert run("return v.actors.get(h.id).currentName") == ['tideCall','sandBind','voltDrive'][i]
  if i==2: assert run("const b=v.actors.get(h.id);return b.bowStowed&&b.getSlot('main').visible&&!b.getSlot('sheathed').visible")
  run("a.advance(.25)");draw("impacto");run("a.advance(.25)")
  if i==0:
   run("a.advance(1);v.panTo(h)");draw('clone')
   assert run("return s.tide?.swing>0 && v.actors.get(s.tide.id)?.root.visible")
   run("a.advance(9)");draw("fim")
   assert run("return !s.tide&&!v.actors.has(-15)")
  run("a.advance(1.5)")
  draw("volta")
  assert run("const b=v.actors.get(h.id);return f.id===2?b.bow.obj.visible&&!b.getSlot('main').visible&&!b.getSlot('shield').visible:b.getSlot('main').visible&&b.getSlot('shield').visible")
  if i==2:
   assert run("const b=v.actors.get(h.id);return !b.bowStowed&&b.getSlot('sheathed').visible")
   p.locator('.swap').tap()
   draw("troca")
   run("a.advance(.5)");draw('espada')
   assert run("const b=v.actors.get(h.id);return h.blade&&b.bowStowed&&!b.getSlot('sheathed').visible&&b.getSlot('main').visible")
   p.locator('.swap').tap();run("a.advance(.5)");draw('arco')
   assert run("const b=v.actors.get(h.id);return !h.blade&&!b.bowStowed&&b.getSlot('sheathed').visible&&!b.getSlot('main').visible")
 assert not errors,errors
 b.close()
