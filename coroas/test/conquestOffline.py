from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/Tres-Coroas.html'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':960,'height':540},device_scale_factor=.7)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:print(m.text[:200]) if m.type=='error' else None)
 blocked=[]
 def only_html(r):
  if r.request.url==url: r.continue_()
  else:
   blocked.append(r.request.url)
   r.abort()
 p.route("http**/*",only_html)
 p.set_default_timeout(120000)
 p.goto(url)
 p.context.set_offline(True)
 p.wait_for_selector('[data-act=start]')
 print('Carregado',errors,flush=True)
 p.evaluate('''()=>{document.querySelector('[data-act="start"]').click();document.querySelector('#pause').click()}''')
 p.wait_for_selector('#heroDock .face')
 assert p.locator('#heroDock img').evaluate('(el)=>el.naturalWidth>0')
 p.keyboard.press('i')
 p.wait_for_selector('.pair')
 assert p.locator('.relic').count()==6
 assert p.locator('.inspect button.gold').is_enabled()
 p.locator('.inspect button.gold').click()
 assert p.locator('[data-act="sell-0"]').count()==1
 p.screenshot(path='verificacao/conquista/offline.png')
 p.keyboard.press('Escape')
 assert p.locator('#modal').is_hidden()
 print('Offline OK',errors)
 print(blocked[:5])
 assert not errors and not blocked
 b.close()
 server.shutdown()
