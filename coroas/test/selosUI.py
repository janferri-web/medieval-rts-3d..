from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path("verificacao/selos")
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda e:errors.append(e.text) if e.type=="error" else None)
 p.set_default_timeout(120000)
 p.goto("http://localhost:5198/")
 p.wait_for_function("!!window.inspectGame")
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
 run("a.action('startHero');document.querySelector('#pause').click()")
 run("Object.assign(h,{x:0,z:43,angle:0});v.panTo(h);v.refresh(s)")
 # Dragão d'água persegue um inimigo: um soldado imóvel na linha da mira.
 run("Object.assign(s.units.find(u=>u.team!==s.player&&u.kind==='w'),{x:0,z:52,kind:'sw',hp:900,stun:999,mode:'idle'})")
 assert "Trégua" not in p.locator("body").inner_text()
 assert p.locator(".strike span").inner_text()=="Atacar"
 print("ataque inicial OK")
 c=p.context.new_cdp_session(p)
 def center(key,n):
  r=p.locator(key).bounding_box()
  return {'x':r['x']+r['width']/2,'y':r['y']+r['height']/2,'id':n}
 def event(kind,points):
  c.send('Input.dispatchTouchEvent',{'type':'touch'+kind,'touchPoints':points})
 assert p.locator('.orb.cast').count()==2
 def shot(name):
  p.screenshot(path=str(out/(name+".png")));print(name)
 def draw():
  run("v.refresh(s);v.draw(s,new Set([h.id]),null,.08,.05)")
 g=center('.protect',3)
 event("Start",[g])
 assert run("return h.bracing")
 run('a.advance(1)')
 draw()
 assert run("return v.actors.get(h.id).currentName==='swBlock'")
 shot("guarda")
 event("End",[])
 assert run('return !h.bracing')
 p.locator('.learn').tap()
 assert p.locator('.arts button').count()==2
 shot("tecnicas")
 p.locator('#modal [data-act=resume]').first.tap()
 def drag(orb,cancel=False):
  a=center('#stick',1)
  a['x']+=32
  o=center(orb,2)
  event('Start',[a])
  event('Start',[a,o])
  event('Move',[a,dict(o,y=o['y']+56)])
  assert p.locator(orb).get_attribute('aria-pressed')=='true'
  assert p.locator('#stick').evaluate("s=>s.classList.contains('held')")
  if cancel:event('Move',[a,o])
  event('End',[a])
  event('End',[])
 drag('.c2',True)
 assert run("return !h.cool?.[2] && !s.magic?.length")
 print('cancelamento sem recarga OK')
 drag('.c2')
 assert run("return h.cool[2]>s.time && s.magic.length===1 && s.magic[0].end.z>h.z")
 print('movimento + mira e soltura OK')
 run("a.advance(1);h.rank=1;f.heroXP=50;a.action('findHero')")
 p.locator(".c3").tap()
 assert run("return h.cool[3]>s.time && s.magic.at(-1).key==='duplo'")
 print("clone em um toque OK")
 for width,height in [(568,320),(640,360),(844,390),(1024,600)]:
  p.set_viewport_size({'width':width,'height':height})
  collisions=p.evaluate("""()=>{const nodes=[...document.querySelectorAll('#duel button:not([hidden]),#squad button,#stick')];
   const issues=[];for(let i=0;i<nodes.length;i++){
    const a=nodes[i],r=a.getBoundingClientRect();
    if (r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)issues.push(a.className+' fora');
    const center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    if(!a.contains(center))issues.push(a.className+' coberto por '+center.id);
    for(const b of nodes.slice(i+1)){
      const q=b.getBoundingClientRect();
      if(a.classList.contains('orb')&&b.classList.contains('orb')){
       if(Math.hypot(r.x+r.width/2-q.x-q.width/2,r.y+r.height/2-q.y-q.height/2)<(r.width+q.width)/2)issues.push(a.className+' x '+b.className)
      }else if(r.left<q.right&&q.left<r.right&&q.top<r.bottom&&r.top<q.bottom)issues.push(a.innerText+' x '+b.innerText)
    }
   }return issues}""")
  print(width,height,collisions)
  assert not collisions
 p.set_viewport_size({'width':844,'height':390})
 run("a.advance(2);const b=s.sites.find(b=>b.type==='salao'&&b.team===1);s.teams.forEach(t=>t.auto=false);Object.assign(h,{x:b.gate.x,z:b.gate.z});a.advance(.25);v.panTo(b);v.refresh(s)")
 draw()
 q=run("const b=s.sites.find(b=>b.type==='salao'&&b.team===1);const p=v.project(b,4);return [p.x,p.z,b.id,v.hitSite(p.x,p.z),b.hp]")
 print('alvo',q)
 p.touchscreen.tap(*q[:2])
 assert run('return h.focus')==q[2],run("return [h.focus,h.mark,h.dest]")
 run("a.advance(2)")
 assert run('return s.sites[h.focus]?.hp')<q[4]
 shot('cerco')
 print("toque no edifício e dano OK")
 run("a.action('realm-2');a.action('startHero');document.querySelector('#pause').click()")
 p.wait_for_timeout(3000)
 run("""Object.assign(h,{x:0,z:43});s.teams.forEach(t=>t.auto=t.id===f.id);
 for(const [j,u] of s.units.filter(u=>u.team!==s.player&&u.kind==='w').slice(0,3).entries())Object.assign(u,{x:j,z:48,kind:'sw',hp:320,stun:300});
 for(const u of s.units.filter(u=>u.team===s.player&&u.kind==='w').slice(0,10))Object.assign(u,{kind:'sw',hp:155,mode:'idle'});
 v.panTo(h);a.advance(1);v.refresh(s);v.draw(s,new Set([h.id]),null,.06,.08)""")
 message=p.locator('#toasts').inner_text()
 print(message,run("return [s.time,f.supportState,s.log.slice(0,2)]"))
 # Aviso do rei: retrato, título e frase curta no campo; frase completa no histórico.
 assert 'enviando reforços' in message and 'rei de' in message.lower() and p.locator('#toasts .kingFace').count()==1, message
 assert run("return s.log.some(e=>e.msg.startsWith('Rei · Enviei'))")
 shot('rei')
 p.locator('.c2').tap()
 assert p.locator('.c2').get_attribute('aria-pressed')=='true'
 # Investida relâmpago: um toque longe (29 m) avança só até o alcance de 12 m.
 far=run("const q=v.project({x:h.x-29,z:h.z});return q.visible?q:v.project({x:h.x,z:h.z-29})")
 assert far['visible'],far
 p.touchscreen.tap(far['x'],far['z'])
 assert run("const m=s.magic.at(-1);return h.cool[2]>s.time&&m.key==='investida'&&m.distance<=12.01")
 print('Investida limitada ao alcance OK')
 assert run("return document.querySelector('.swap').getBoundingClientRect().width>0")
 for width,height in [(568,320),(640,360),(844,390),(1024,600)]:
  p.set_viewport_size({'width':width,'height':height})
  assert p.evaluate("""()=>[...document.querySelectorAll('#duel button:not([hidden]),#squad button,#stick')].every(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})""")
 assert not errors,errors
 b.close()
