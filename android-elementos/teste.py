from pathlib import Path
from urllib.parse import unquote,urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
import mimetypes
import sys
apk=ZipFile(sys.argv[1] if len(sys.argv)>1 else '../entrega/Tres-Coroas-1.16.0-vida-unica-teste.apk')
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
 if '--treino' in sys.argv:
  p.wait_for_selector('[data-act=piratePractice]')
  p.evaluate("localStorage.setItem('imperio.coroas.2','{}')")
  print('Treino disponível no início')
  p.locator('[data-act=piratePractice]').tap()
  p.wait_for_selector('#stick')
  p.evaluate('window.pausarAndroid()')
  print('Cenário iniciado',p.url)
  assert p.url.endswith('#treino-piratas')
  p.screenshot(path='build/treino.png')
  p.locator('#menu').tap()
  p.locator('[data-act=save]').tap()
  data=p.evaluate('JSON.parse(localStorage["imperio.coroas.2.treino-piratas"])')
  assert p.evaluate('localStorage["imperio.coroas.2"]')=='{}'
  print('Treino separado',data['time'],len(data['raid']['crew']),'piratas',data['sites'][data['raid']['site']]['type'])
  assert len(data['raid']['crew'])==3
  assert sorted(u['crewSlot'] for u in data['raid']['crew']) == [0,1,2]
  for role in ['capitao','saqueador','veterano']:
   for ext in ['.gltf.json','_albedo.webp','_orm.webp','_normal.webp']:
    assert '/characters/pirata_'+role+ext in paths
  p.locator('#menu').tap()
  p.locator('[data-act=leavePractice]').tap()
  p.wait_for_selector('[data-act=piratePractice]')
  assert p.url==host+'/index.html'
  assert p.locator('[data-act=load]').is_visible()
  print('Retorno à tela inicial OK',errors)
  assert not errors
  b.close()
  sys.exit(0)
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
 # 1.17: loja com a vitrine 3D do herói e as ilustrações vindas do APK.
 tap('shop')
 p.wait_for_selector('#vitrine')
 p.wait_for_timeout(3500)
 px=p.evaluate("(()=>{const c=document.getElementById('vitrine');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return n})()")
 icons=[x for x in paths if '/equipamentos/icones/' in x]
 p.screenshot(path='build/loja.png')
 assert px>2000 and len(icons)>=3,(px,icons)
 print('Loja • vitrine 3D',px,'pixels e',len(icons),'ilustrações OK')
 tap('resume')
 # 2.1: esquiva com duas cargas (pontos no botão) e contador de série presente.
 assert p.locator('#pilot .evade .pips u').count()==2 and p.locator('#series').count()==1
 p.locator('#pilot .evade').tap()
 p.wait_for_timeout(700)
 ch=p.evaluate("document.querySelector('#pilot .evade').dataset.charges")
 print('Combate de Lâmina • esquiva no APK, cargas restantes:',ch)
 assert ch=='1',ch
 save()
 a=hero(saved())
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
 tap('gemBag')
 assert p.locator('.gemTile').count()==3
 for name in ('Esmeralda', 'Rubi', 'Diamante'):
  assert name in p.locator('.gemSheet').inner_text()
 p.screenshot(path='build/gemas.png')
 assert p.evaluate("window.voltarAndroid()")
 assert not p.locator('.gemSheet').is_visible()
 assert len(saved()['gems'])==3
 print("Inventário, salvamento e botão voltar OK")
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
 # 2.0 • Capítulo 2: Valdória carrega os modelos compactados (WebAssembly).
 import json
 c2=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True,device_scale_factor=1)
 c2.route('https://**/*',route)
 c2.route('http://**/*',route)
 c2.on('pageerror',error)
 c2.on('console',lambda m:error(m.text) if m.type=='error' else None)
 c2.set_default_timeout(240000)
 career={"versao":1,"vitorias":1,"partidas":1,"campanha":{"regioes":["coroas","valdoria"],"vencidos":[0],"pendente":False,"revelada":True}}
 c2.add_init_script("localStorage.setItem('tres-coroas-carreira',"+json.dumps(json.dumps(career))+");localStorage.setItem('tres-coroas-capitulo',"+json.dumps(json.dumps({"capitulo":2,"reino":0}))+");")
 c2.goto(host+'/index.html')
 # A CSP do APK proíbe eval e a versão final não expõe inspectGame: tudo
 # pela própria página (botão Marchar, cartão da guerra, modelos pedidos).
 def poll(js, n=480):
  for _ in range(n):
   if c2.evaluate(js): return True
   c2.wait_for_timeout(500)
  return False
 assert poll("!!document.querySelector('[data-act=startHero]')"),'botão Marchar do capítulo 2'
 c2.evaluate("document.querySelector('[data-act=startHero]').click()")
 assert poll("!!document.querySelector('#goal .warCard')"),'cartão da Guerra Imperial'
 war=c2.evaluate("document.querySelector('#goal .warCard').innerText")
 c2.wait_for_timeout(4000)
 for n in ['palacio','portao','muralha','casa_torre']:
  assert any(x.endswith('/08_Valdoria/'+n+'.glb') for x in paths),n
 px=c2.evaluate("(()=>{const c=document.querySelector('canvas');return c?c.width*c.height:0})()")
 assert px>0
 city=' '.join(war.split())
 # Na guerra a escolta também pede catapultas de apoio.
 c2.evaluate("document.querySelector('#pilot [data-act=escort]').click()")
 assert poll("!!document.querySelector('#modal .support [data-act=add-catapulta]')",60),'faixa das catapultas na escolta'
 c2.evaluate("document.querySelector('#modal .support [data-act=add-catapulta]').click()")
 assert poll("document.querySelector('#modal .support section b')?.textContent==='1'",20)
 c2.evaluate("document.querySelector('#modal [data-act=sendEscort]').click()")
 assert poll("document.getElementById('modal').hidden",20),'escolta fechada'
 c2.wait_for_timeout(3000)
 c2.evaluate("document.querySelector('#pilot [data-act=escort]').click()")
 assert poll("document.querySelector('#modal .support section b')?.textContent==='1'",20),'pedido de catapulta guardado'
 support=' '.join(c2.evaluate("document.querySelector('#modal .support small').innerText").split())
 c2.evaluate("document.querySelector('#modal [data-act=resume]').click()")
 c2.screenshot(path='build/valdoria.png')
 print('Capítulo 2 (Valdória) no APK: modelos carregados, guerra:',city,'· catapulta de apoio:',support,'· Erros',errors)
 assert not errors
 b.close()
