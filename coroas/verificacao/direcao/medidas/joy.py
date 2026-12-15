# Joystick após girar a câmera: o herói deve andar para onde o dedo aponta NA TELA.
import sys,json,math
from playwright.sync_api import sync_playwright
port=sys.argv[1]
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
  p=b.new_page(viewport={'width':844,'height':390})
  p.set_default_timeout(240000)
  p.add_init_script("{const raf=window.requestAnimationFrame.bind(window);let vt=0,lr=null;window.requestAnimationFrame=(cb)=>raf((r)=>{if(lr!==r){lr=r;vt+=1000/60}cb(vt)})}")
  p.goto(f"http://localhost:{port}/"); p.wait_for_function("!!window.inspectGame")
  p.evaluate("()=>{inspectGame.action('realm-1');inspectGame.action('startHero')}")
  p.wait_for_timeout(6000)
  r=p.locator('#stick').bounding_box(); cx=r['x']+r['width']/2; cy=r['y']+r['height']/2
  out=[]
  for yaw in [0,1.1,-2.2,3.0]:
    for dx,dy in [(0,-40),(40,0),(-28,28)]:
      st=p.evaluate(f"""()=>{{const a=inspectGame,s=a.state,v=a.v,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');Object.assign(h,{{x:0,z:43,dest:null}});s.teams.forEach(t=>t.auto=false);v.rts.yaw=v.rts.yawGoal={yaw};window.__n=0;const f=()=>{{__n++;if(__n<99999)requestAnimationFrame(f)}};requestAnimationFrame(f);return [h.x,h.z]}}""")
      p.wait_for_function("window.__n>=3")
      p.mouse.move(cx,cy); p.mouse.down(); p.mouse.move(cx+dx,cy+dy,steps=3)
      p.evaluate("()=>{window.__n=0}")
      p.wait_for_function("window.__n>=40")
      res=p.evaluate("""(st)=>{const a=inspectGame,s=a.state,v=a.v,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');const q0=v.project({x:st[0],z:st[1]},0),q1=v.project(h,0);return [q1.x-q0.x,q1.z-q0.z,Math.hypot(h.x-st[0],h.z-st[1])]}""",st)
      p.mouse.up()
      ang=math.degrees(math.atan2(res[1],res[0])-math.atan2(dy,dx)); ang=(ang+180)%360-180
      out.append((yaw,(dx,dy),round(res[2],2),round(ang,1)))
      p.wait_for_timeout(300)
  b.close()
print(json.dumps(out))
