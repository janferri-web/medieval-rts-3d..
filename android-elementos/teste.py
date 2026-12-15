from pathlib import Path
from urllib.parse import unquote,urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
import mimetypes
import sys
apk=ZipFile(sys.argv[1] if len(sys.argv)>1 else '../entrega/Tres-Coroas-1.11.0-redesenho-teste.apk')
assert apk.testzip() is None
for src in Path('build/web/dist').rglob('*'):
 if src.is_file():assert apk.read('assets/game/'+str(src.relative_to('build/web/dist')))==src.read_bytes()
print('APK íntegro, todos os arquivos presentes.')
host='https://appassets.androidplatform.net'
paths=set()
errors=[]
def route(r):
 url=r.request.url
 path=unquote(urlsplit(url).path)
 name='assets/game'+path
 if not url.startswith(host+'/') or name not in apk.namelist():
  print('URL inválida',url[:150]);errors.append(url[:150]);r.abort();return
 paths.add(path)
 r.fulfill(status=200,body=apk.read(name),content_type={'.js':'application/javascript','.glb':'model/gltf-binary','.bin':'application/octet-stream'}.get(Path(name).suffix)or mimetypes.guess_type(path)[0])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True,device_scale_factor=1)
 p.route('https://**/*',route)
 p.route('http://**/*',route)
 def error(m):
  print('ERRO',str(m)[:300])
  errors.append(str(m)[:300])
 p.on('pageerror',error)
 p.on('console',lambda m:error(m.text) if m.type=='error' else None)
 p.set_default_timeout(150000)
 p.goto(host+'/index.html')
 p.wait_for_selector('[data-act=start]')
 print('Início',len(paths),'recursos',p.locator('article h1').inner_text())
 p.screenshot(path='build/inicio.png')
 def tap(i):
  p.locator('[data-act="'+i+'"]:visible').first.tap(timeout=45000)
 def saved():
  return p.evaluate("JSON.parse(localStorage['imperio.coroas.2'])")
 def save():
  p.locator('#menu').tap();tap('save')
 def hero(s):return next(u for u in s['units'] if u['team']==s['player'] and u['kind']=='hero')
 tap('startHero')
 p.wait_for_selector('#stick')
 assert not p.locator('#stats').is_visible()
 save()
 a=hero(saved())
 print('Modo Herói • entrada OK')
 pad=p.locator('#stick').bounding_box()
 cdp=p.context.new_cdp_session(p)
 touch={'x':pad['x']+pad['width']*.8,'y':pad['y']+pad['height']*.5,'id':1}
 cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[touch]})
 p.wait_for_timeout(2300)
 cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 p.evaluate("window.pausarAndroid()")
 save()
 bhero=hero(saved())
 print('Deslocamento por toque',a['x'],bhero['x'])
 assert bhero['x']>a['x']
 tap('escort')
 for kind in ['sw','ar','ar','sp','lc','hc']:tap('add-'+kind)
 p.screenshot(path='build/escolta.png')
 assert p.locator('[data-act=add-sp]').is_disabled()
 tap('sendEscort')
 tap('protect')
 save()
 s=saved()
 f=s['teams'][s['player']]
 assert f['squad']==['sw','ar','ar','sp','lc','hc'] and f['heroMode'] and f['auto'] and not f['civilOnly']
 assert hero(s)['braceUntil']>s['time']
 tap('skills')
 assert p.evaluate("window.voltarAndroid()")
 p.screenshot(path='build/partida.png')
 print("Escolta, defesa e botão voltar OK")
 p.locator('#menu').tap();tap('togglePilot')
 assert p.locator('#stats').is_visible()
 tap('build')
 assert p.locator('[data-act=build-casa]').is_visible()
 assert p.evaluate("window.voltarAndroid()")
 p.locator('#menu').tap();tap('load')
 p.wait_for_selector('#stick')
 p.evaluate("window.pausarAndroid()")
 tap('escort')
 assert '6 / 6' in p.locator('.headHero').inner_text()
 tap('dismiss')
 save()
 assert not saved()['teams'][s['player']]['escortRequested']
 print('Clássico, retorno ao salvamento e dispensa OK. Erros',errors)
 assert not errors
 b.close()
