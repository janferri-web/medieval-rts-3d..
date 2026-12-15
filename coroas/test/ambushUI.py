from playwright.sync_api import sync_playwright
from pathlib import Path
out=Path("verificacao/automatico")
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text[:250]) if m.type=='error' else None)
 p.set_default_timeout(60000)
 p.goto('http://localhost:5173/')
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,act=a.action;'+code+'}')
 def shot(name):
  p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
  print(name,errors,flush=True)
  p.screenshot(path=str(out/(name+".png")))
 def tap(action):
  p.locator('[data-act='+action+']').tap(timeout=16000)
 p.wait_for_selector('[data-act=start]',timeout=100000)
 tap('start')
 run("""document.getElementById('pause').click();s.time=181;s.teams.forEach(f=>f.auto=false);
 s.units.slice(0,5).forEach((u,i)=>Object.assign(u,{kind:i<3?'ar':'sp',x:-7+i,z:53,hp:i<3?85:132}));
 v.panTo({x:-11,z:43});v.rts.zoom=v.rts.zoomGoal=.12;
 v.refresh(s); act('decree-harvest');act('close')""")
 tap('army')
 shot("exercito")
 tap("ambushArmy")
 tap("manualMode")
 shot("escolha")
 box=p.locator('#mini').bounding_box()
 p.touchscreen.tap(box['x']+box['width']*(320-11)/640,box['y']+box['height']*(320+43)/640)
 print('order',run("return s.units.filter(u=>u.ambush).length"),flush=True)
 assert run("return s.units.filter(u=>u.ambush).length") ==5
 run("a.advance(7);v.panTo({x:-7,z:43});v.refresh(s)")
 shot("pronta")
 assert run("return s.units.filter(u=>u.ambush?.ready).length") == 5
 run("Object.assign(s.units.find(u=>u.team===1),{kind:'sw',x:0,z:43,hp:155});a.advance(1);v.refresh(s)")
 assert run("return !s.strikes.length && s.units.filter(u=>u.ambush?.manual).length===5")
 shot("sinal")
 tap('signal')
 run('a.advance(.25);v.refresh(s)')
 assert run('return !!s.strikes.length')
 shot('expostos')
 run('const e=s.units.find(u=>u.team===1);e.x=60;e.z=51;s.strikes=[];a.advance(4);v.refresh(s)')
 assert not run("return s.units.some(u=>u.ambush)")
 p.set_viewport_size({'width':1152,'height':648})
 run("act('allArmy');v.rts.zoom=v.rts.zoomGoal=0")
 p.keyboard.press("b")
 tap("manualMode")
 shot('atalho')
 x,y=run("const q=v.project({x:-11,z:43});return [q.x,q.z]")
 p.mouse.click(x,y)
 assert run("return s.units.some(u=>u.ambush)")
 run("v.panTo({x:-7,z:43});a.advance(4);Object.assign(s.units.find(u=>u.team===1),{kind:'lc',x:0,z:43,hp:142});a.advance(.5);v.refresh(s)")
 shot("capim")
 assert run("return s.units.filter(u=>u.ambush?.ready).length") == 5
 # Ao trocar a perspectiva no teste, aguarda o fim do aviso privado de Aurora.
 p.wait_for_function("document.querySelector('#toasts').textContent===''")
 run("s.player=1;s.log=[];v.refresh(s);a.advance(.25)")
 shot("rival")
 assert run("return !s.units.some(u=>u.ambush&&v.vision.visible(u))")
 run("act('allArmy')")
 tap("grassWard")
 run("act('close');a.advance(.25);v.refresh(s)")
 shot("detectada")
 assert run("return s.units.filter(u=>u.ambush&&v.vision.visible(u)).length===5&&s.log.some(e=>e.msg.includes('rivais no capim'))")
 run("s.player=0;const e=s.units.find(u=>u.team===1);e.x=0;a.advance(.25);v.refresh(s)")
 assert run("return !s.strikes.length && !!s.units.find(u=>u.ambush)")
 p.keyboard.press('f')
 run("a.advance(.25);v.refresh(s)")
 shot("interceptacao")
 assert run("return s.teams[0].intercepts===2&&!s.units.some(u=>u.ambush)")
 # Reinicia o mapa para testar a configuração padrão, sem sinal nem vigia.
 run("act('start')")
 run("""document.getElementById('pause').click();s.time=181;s.teams.forEach(f=>f.auto=false);
 s.units.slice(0,5).forEach((u,i)=>Object.assign(u,{kind:i<3?'ar':'sp',x:-7+i,z:53,hp:i<3?85:132}));
 v.panTo({x:-11,z:43});v.rts.zoom=v.rts.zoomGoal=.08;
 v.refresh(s);act('decree-harvest');act('close');act('allArmy')""")
 assert run('return new Set(s.fieldIds).size===12')
 p.keyboard.press('b')
 shot('padrao')
 x,y=run("const q=v.project({x:-11,z:43});return [q.x,q.z]")
 p.mouse.click(x,y)
 run("""a.advance(7);
 v.panTo({x:-6,z:41});
 Object.assign(s.units.find(u=>u.team===1),{kind:'lc',hp:142,x:0,z:33,dest:{x:0,z:59},wp:null,angle:0});
 v.refresh(s)""")
 assert run("return s.units.filter(u=>u.ambush?.ready&&!u.ambush.manual).length===5")
 shot("aguarda")
 run("a.advance(1);v.refresh(s)")
 print("Automático",run("return [s.teams[0].intercepts,s.strikes.length,s.units.find(u=>u.team===1).z]"),flush=True)
 assert run("return s.teams[0].intercepts===1&&s.strikes.some(a=>a.target===s.units.find(u=>u.team===1).id)")
 shot("disparo")
 run("a.advance(1.5);v.refresh(s)")
 assert run("return s.units.find(u=>u.team===1).hp<142")
 shot("dano")
 assert not errors
 b.close()
