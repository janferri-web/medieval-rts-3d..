from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path("verificacao/jornada");out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
 errors=[]
 def error(e):
  errors.append(str(e));print('ERROR',str(e)[:350],flush=True)
 p.on('pageerror',error)
 p.on('console',lambda m:error(m.text) if m.type=='error' else None)
 p.set_default_timeout(95000)
 p.goto('http://localhost:5194/')
 def run(code):
  return p.evaluate('()=>{const a=inspectGame,s=a.state,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
 def shot(name):
  p.screenshot(path=str(out/(name+'.png')));print(name)
 def tap(id):
  p.locator('[data-act="'+id+'"]:visible').first.tap()
 p.wait_for_selector('[data-act=startHero]')
 shot('entrada')
 tap('startHero')
 p.locator('#pause').tap()
 assert run("return f.heroMode&&f.auto&&!f.civilOnly")
 assert not p.locator('#stats').is_visible()
 shot('controles')
 tap('escort')
 for k in ['ar','sp','lc']:tap('add-'+k)
 shot('escolta')
 tap('sendEscort')
 print(run('a.advance(150);return [f.squad,s.units.filter(u=>u.escort).map(u=>u.kind),h.x,h.z]'))
 run('h.xp=f.heroXP=100;h.rank=2;a.advance(0)')
 tap('skills');tap('learn-2');tap('learn-2')
 assert run('return f.runes[2]===2')
 shot('habilidades')
 tap('resume')
 tap('protect')
 assert run('return h.braceUntil>s.time')
 box=p.locator('#stick').bounding_box()
 x,y=box['x']+box['width']/2,box['y']+box['height']/2
 before=run("return [h.x,h.z]")
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+40,y)
 after=run("a.advance(1.5);return [h.x,h.z]")
 p.mouse.up()
 print('analógico',before,after)
 assert after[0]>before[0]+1
 run("a.advance(40)")
 shot('campo')
 tap('cast-2')
 p.touchscreen.tap(398,133)
 print(run("return [h.cool,f.auto,f.civilOnly]"))
 assert run('return h.cool?.[2]>s.time&&f.auto&&!f.civilOnly')
 p.locator('#menu').tap();tap('save')
 p.locator('#menu').tap();tap('togglePilot')
 assert p.locator('#stats').is_visible()
 p.locator('#menu').tap();tap('load')
 assert run('return f.heroMode&&f.runes[2]===2&&f.squad.length===3')
 assert not errors
 print('OK');b.close()
