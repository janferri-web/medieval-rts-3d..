from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path("verificacao/conquista")
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1152,'height':648},has_touch=True,device_scale_factor=0.75)
 errors=[]
 def error(e):
  errors.append(str(e));print('ERROR',e,flush=True)
 p.on('pageerror',error)
 p.on('console',lambda m:error(m.text[:250]) if m.type=='error' else None)
 p.set_default_timeout(120000)
 p.goto('http://localhost:5186/')
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,act=a.action,h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
 def shot(name):
  p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
  p.screenshot(path=str(out/(name+".png")))
  print(name,flush=True)
 def tap(action):
  p.locator('[data-act="'+action+'"]').first.tap(timeout=90000)
 p.wait_for_selector('[data-act=start]',timeout=150000)
 run("""act('start');document.querySelector('#pause').click();s.teams.forEach(f=>f.auto=false);a.advance(0)""")
 assert run("return s.units.filter(u=>u.kind=='hero').length===3&&s.units.length===39")
 shot('abertura')
 p.locator('#heroDock .face').tap()
 assert run("return a.selected()[0]===h")
 p.locator('#goal button').tap()
 shot('objetivo')
 assert run("return s.fort===undefined&&!document.querySelector('[data-act=visitFort]')")
 run("act('save');act('load');document.querySelector('#pause').click()")
 assert run("return s.fort===undefined&&s.units.filter(u=>u.kind==='hero').length===3")
 p.set_viewport_size({'width':844,'height':390})
 run("s.time=1499.75;a.advance(.25);v.refresh(s)")
 assert run('return s.winner===null')
 shot('guerra')
 tap('army')
 p.locator('.reserveNote').evaluate('e=>e.scrollIntoView({block:"end"})')
 assert 'reserva sugerida' in p.locator('.reserveNote').inner_text()
 shot('reserva')
 run("act('close');s.sites.filter(b=>b.team!==0&&b.type==='salao').forEach(b=>b.hp=0);a.advance(.25);act('new');act('cancel')")
 assert run("return s.winner===0&&s.reason==='Conquista'")
 shot('vitoria')
 assert not errors
 b.close()
