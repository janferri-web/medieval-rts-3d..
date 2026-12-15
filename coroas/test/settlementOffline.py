from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/Tres-Coroas.html'

out=Path('verificacao/aldeia')
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':960,'height':540},device_scale_factor=1)
 errors=[]
 def error(e):
  errors.append(str(e));print('ERROR',str(e)[:240],flush=True)
 p.on('pageerror',error)
 p.on('console',lambda m:error(m.text[:250]) if m.type=='error' else None)
 p.route("http**/*",lambda r:r.continue_() if r.request.url==url else (error(r.request.url),r.abort()))
 p.set_default_timeout(150000)
 p.goto(url)
 p.context.set_offline(True)
 server.shutdown()
 p.wait_for_selector('[data-act=start]')
 print('Carregado',errors,flush=True)
 def click(id):
  p.locator('[data-act="'+id+'"]').first.click()
 p.evaluate('''()=>{document.querySelector('[data-act="start"]').click();document.querySelector('#pause').click()}''')
 p.wait_for_selector('#heroDock .face')
 click('build')
 click('build-lavoura')
 assert p.locator('[data-act=confirmPlot]').is_enabled()
 click('rotatePlot')
 click('cancelPlot')
 click('build')
 click('build-casa')
 click('confirmPlot')
 assert p.locator('[data-act=confirmPlot]').count()==0
 print('Obra OK',flush=True)
 click('king')
 click('open-hunt')
 click('open-dragon')
 p.wait_for_function("document.querySelector('.dragonTitle img')?.naturalWidth>0")
 p.screenshot(path=str(out/'offline.png'))
 assert p.locator('.boons>div').count()==4
 assert not errors
 print('HTML único sem requisições adicionais OK',flush=True)
 b.close()
