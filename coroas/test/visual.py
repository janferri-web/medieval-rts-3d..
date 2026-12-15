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
 p.screenshot(path='verificacao/'+name+'.png')
run("act('start');document.getElementById('pause').click()")
if len(sys.argv)!=2 or sys.argv[1] not in ["animations","panels"]:
 raise ValueError("Use animations ou panels")
from pathlib import Path
exec(Path(__file__).with_name(sys.argv[1]+".py").read_text())
browser.close()
