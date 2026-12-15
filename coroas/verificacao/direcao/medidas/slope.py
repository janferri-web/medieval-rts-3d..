import sys,json
from playwright.sync_api import sync_playwright
port=sys.argv[1]
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
  p=b.new_page(viewport={'width':844,'height':390})
  p.set_default_timeout(180000)
  p.goto(f"http://localhost:{port}/"); p.wait_for_function("!!window.inspectGame")
  p.evaluate("()=>{inspectGame.action('realm-0');inspectGame.action('startHero');document.querySelector('#pause').click()}")
  p.wait_for_timeout(3000)
  print(p.evaluate("""()=>{const a=inspectGame,s=a.state,v=a.v,w=a.w,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');
   // procura o trecho mais inclinado do mapa
   let best=[];for(let x=-280;x<=280;x+=4)for(let z=-280;z<=280;z+=4){const g=Math.hypot(w.h(x+1,z)-w.h(x-1,z),w.h(x,z+1)-w.h(x,z-1))/2;best.push([g,x,z])}
   best.sort((a,b)=>b[0]-a[0]);const out=[];
   for(const [g,x,z] of best.slice(0,400).filter((_,i)=>i%40===0)){
     Object.assign(h,{x,z});a.advance(.25);v.panTo({x,z});v.draw(s,new Set([h.id]),null,.05,.1);v.panTo({x,z});v.draw(s,new Set([h.id]),null,.05,.1);
     let worst=0,n=0,ww=0;
     for(let dx=-12;dx<=12;dx+=3)for(let dz=-12;dz<=12;dz+=3){const P={x:x+dx,z:z+dz};const walk=!w.blocked[(Math.round(P.z)+320)*640+Math.round(P.x)+320];const q=v.project(P,0);if(!q.visible)continue;const r=v.pick(q.x,q.z);if(!r)continue;const rq=v.project(r,0);const e=Math.hypot(rq.x-q.x,rq.z-q.z);worst=Math.max(worst,e);if(walk)ww=Math.max(ww,e);n++}
     out.push([Math.round(g*100)/100,x,z,n,Math.round(worst*100)/100,Math.round(ww*100)/100])}
   return out}"""))
  b.close()
