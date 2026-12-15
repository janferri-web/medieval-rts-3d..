from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path("verificacao/vinculo")
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda e:errors.append(e.text) if e.type=="error" else None)
 p.set_default_timeout(120000)
 p.goto("http://localhost:5197/")
 p.wait_for_function("!!window.inspectGame")
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
 run("a.action('startHero');document.querySelector('#pause').click()")
 run("Object.assign(h,{x:0,z:43,angle:0});v.panTo(h);v.refresh(s)")
 assert "Trégua" not in p.locator("body").inner_text()
 assert p.locator(".strike span").inner_text()=="Atacar"
 print("ataque inicial OK")
 c=p.context.new_cdp_session(p)
 def center(key,n):
  r=p.locator(key).bounding_box()
  return {'x':r['x']+r['width']/2,'y':r['y']+r['height']/2,'id':n}
 def event(kind,points):
  c.send('Input.dispatchTouchEvent',{'type':'touch'+kind,'touchPoints':points})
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
 assert p.locator('.c3').get_attribute('aria-pressed')=='true'
 pt=run("return v.project({x:h.x+3,z:h.z-4})")
 p.touchscreen.tap(pt['x'],pt['z'])
 assert run("return h.cool[3]>s.time && s.magic.at(-1).key==='sun'")
 print("suprema com toque duplo no botão e terreno OK")
 for width,height in [(568,320),(640,360),(844,390),(1024,600)]:
  p.set_viewport_size({'width':width,'height':height})
  collisions=p.evaluate("""()=>{const nodes=[...document.querySelectorAll('#duel button,#squad button,#stick')];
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
 assert not errors,errors
 b.close()
