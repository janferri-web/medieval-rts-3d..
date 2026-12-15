# Cena C: cerco contra Nadir. python cerco.py PORT OUT
import sys
from playwright.sync_api import sync_playwright
port,out=sys.argv[1],sys.argv[2]
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
  p=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True,device_scale_factor=2)
  p.set_default_timeout(180000)
  p.add_init_script("{let s=20261215;Math.random=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}")
  p.goto(f"http://localhost:{port}/"); p.wait_for_function("!!window.inspectGame")
  def run(code):
    return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
  run("a.action('realm-2');a.action('startHero');document.querySelector('#pause').click()")
  p.wait_for_timeout(2500)
  print(run("""a.advance(2);const b=s.sites.find(b=>b.type==='salao'&&b.team===1);s.teams.forEach(t=>t.auto=false);
   const n=s.units.find(u=>u.kind==='hero'&&u.team===1);
   const dx=b.gate.x-b.x,dz=b.gate.z-b.z,l=Math.hypot(dx,dz),ux=dx/l,uz=dz/l;
   Object.assign(h,{x:b.gate.x+ux*5,z:b.gate.z+uz*5,angle:Math.atan2(-ux,-uz)});
   if(n)Object.assign(n,{x:b.gate.x+ux*2.2,z:b.gate.z+uz*2.2,angle:Math.atan2(ux,uz),stun:300});
   const mine=s.units.filter(u=>u.team===s.player&&u.kind!=='hero').slice(0,3);
   mine.forEach((u,j)=>Object.assign(u,{kind:['sw','sp','ar'][j],hp:155,x:h.x+ux*2.5+(j-1)*2*uz,z:h.z+uz*2.5-(j-1)*2*ux,angle:h.angle,mode:'idle',dest:null,wp:null}));
   const foe=s.units.filter(u=>u.team===1&&u.kind!=='hero').slice(0,3);
   foe.forEach((u,j)=>Object.assign(u,{kind:['sw','sp','sw'][j],hp:155,x:b.gate.x+ux*0.5+(j-1)*2.6*uz,z:b.gate.z+uz*0.5-(j-1)*2.6*ux,angle:n?n.angle:0,stun:300}));
   h.focus=b.id;a.advance(.25);
   return [!!n,b.id,Math.round(ux*100)/100,Math.round(uz*100)/100]"""))
  run("v.refresh(s);const c={x:h.x*.6+s.sites.find(b=>b.type==='salao'&&b.team===1).x*.4,z:h.z*.6+s.sites.find(b=>b.type==='salao'&&b.team===1).z*.4};v.panTo(c);v.draw(s,new Set([h.id]),null,.05,.1);v.panTo(c);v.draw(s,new Set([h.id]),null,.05,.1)")
  p.screenshot(path=out)
  b.close()
