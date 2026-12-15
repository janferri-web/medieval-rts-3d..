from playwright.sync_api import sync_playwright
import sys,time
pw=sync_playwright().start()
browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
p=browser.new_page(viewport={'width':920,'height':540})
p.on('pageerror',lambda e:print('ERR',str(e)[:720],flush=True))
p.on('console',lambda m:print(m.type,m.text[:980],flush=True) if m.type in ['error','warning'] else None)
p.set_default_timeout(90000)
p.goto('http://localhost:5173/')
p.wait_for_selector('[data-act=start]')
def run(code):
 r=p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,w=a.w,act=a.action,panel=document.getElementById("panel");'+code+'}')
 if r!=None: print(r,flush=True)
def shot(name):
 p.wait_for_timeout(280)
 p.screenshot(path=name+'.png')
run("act('start');document.getElementById('pause').click()")
def frame():
 p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))")
run("a.advance(31);act('king');act('open-laws');if(panel.querySelectorAll('.edicts button').length!==3)throw Error('decrees');return panel.innerText")
frame()
shot('royal-final')
run("""act('decree-eyes');act('close');const e=s.events[6];s.teams.forEach(f=>f.auto=false);s.time=e.spawn-.25
for(const [i,u] of s.units.filter(u=>u.team===s.player).sort((a,b)=>Number(b.kind==='hero')-Number(a.kind==='hero')).slice(0,5).entries()){
Object.assign(u,{x:e.x+6*Math.sin(i*1.6),z:e.z+6*Math.cos(i*1.6),hp:145,kind:i?'sw':'hero',wp:null,job:null,dest:null})}
a.advance(4.5); v.refresh(s);act("findHero");act("ward");act("close");v.panTo(e);v.rts.zoom=v.rts.zoomGoal=.32;return [e.guard,s.wards]""")
frame()
shot("varkor-final")
run("""act('dodge');a.advance(2);act('open-dragon');return panel.innerText""")
frame()
shot("panel-final")
run("act('quest-6');a.advance(18);return [s.events[6].gold,s.teams[s.player].heart,s.awards]")
run("act('save');act('load');document.getElementById('pause').click();return [s.events.length,s.wards.length,s.teams[s.player].history]")
run("""act("open-intel");v.panTo(w.towns[s.player]);panel.querySelector('[data-act=beacon-0]').click();const post=s.wards[0];const d=Math.hypot(post.x-v.focus.x,post.z-v.focus.z);if(d>2)throw Error('atalho de vigia '+d);return 'vigia OK'""")
run("""act('alerts');const info=s.log.findIndex(e=>e.point);act('locate-'+info);if(!document.querySelector('#modal').hidden)throw Error('Aviso');return 'avisos OK'""")
p.set_viewport_size({'width':844,'height':390})
run("""act("open-hunt");return panel.querySelectorAll(".seal").length""")
frame()
shot("dragon-mobile")

browser.close()
