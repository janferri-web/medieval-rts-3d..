# Tremor de câmera: python jitter.py PORT -> resíduo de alta frequência (px) da posição do herói na tela
import sys, json, statistics
from playwright.sync_api import sync_playwright
port=sys.argv[1]
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
  p=b.new_page(viewport={'width':844,'height':390})
  p.set_default_timeout(180000)
  p.add_init_script("{const raf=window.requestAnimationFrame.bind(window);let vt=0,lr=null;window.requestAnimationFrame=(cb)=>raf((r)=>{if(lr!==r){lr=r;vt+=1000/60}cb(vt)})}")
  p.goto(f"http://localhost:{port}/"); p.wait_for_function("!!window.inspectGame")
  p.evaluate("()=>{inspectGame.action('realm-0');inspectGame.action('startHero')}")
  p.wait_for_timeout(8000)
  p.evaluate("""()=>{const a=inspectGame,s=a.state,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');Object.assign(h,{x:0,z:43});s.teams.forEach(t=>t.auto=false)}""")
  r=p.locator('#stick').bounding_box(); cx=r['x']+r['width']/2; cy=r['y']+r['height']/2
  res=[]
  for name,(dx,dy) in [('norte',(0,-40)),('diagonal',(32,-32)),('leste',(40,0))]:
    p.evaluate("()=>{window.__rec=[];const v=inspectGame.v,s=inspectGame.state,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');const f=(now)=>{const a=v.actors.get(h.id);if(a){const q=v.project({x:a.root.position.x,z:a.root.position.z},1);__rec.push([now,q.x,q.z])}if(__rec.length<400)window.__raf=requestAnimationFrame(f)};window.__raf=requestAnimationFrame(f)}")
    p.mouse.move(cx,cy); p.mouse.down(); p.mouse.move(cx+dx,cy+dy,steps=4)
    p.wait_for_function('window.__rec.length>=160',timeout=240000)
    p.mouse.up()
    rec=p.evaluate("()=>{cancelAnimationFrame(__raf);return __rec}")
    rec=rec[len(rec)//4:]  # descarta a aceleração inicial
    xs=[q[1] for q in rec]; zs=[q[2] for q in rec]
    def resid(a):
      out=[]
      for i in range(2,len(a)-2):
        out.append(abs(a[i]-sum(a[i-2:i+3])/5))
      return out
    rr=[max(x,z) for x,z in zip(resid(xs),resid(zs))]
    dts=[rec[i+1][0]-rec[i][0] for i in range(len(rec)-1)]
    res.append((name,len(rec),round(statistics.median(dts),1),round(statistics.mean(rr),3),round(sorted(rr)[int(.95*len(rr))],3),round(max(xs)-min(xs),1),round(max(zs)-min(zs),1)))
    p.wait_for_timeout(800)
  b.close()
print(json.dumps(res))
