# 2.0 — Batalha grande renderizada: fotos e custo por quadro aos 90, 300 e 560 s.
# Uso: servidor na porta 5198; python3 test/batalhaValdoria.py verificacao/guerra
import json, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/home/user/medieval-rts-3d../coroas/test')
CAREER = {"versao": 1, "vitorias": 1, "partidas": 1, "campanha": {"regioes": ["coroas", "valdoria"], "vencidos": [0], "pendente": False, "revelada": True}}
HOOK = """{window.__calls=0;window.__tris=0;const P=WebGL2RenderingContext.prototype;
 for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){const o=P[k];P[k]=function(...a){__calls++;
  const n=(k.startsWith('drawArrays')?a[2]:a[1])*(k.endsWith('Instanced')?a[a.length-1]:1);if(a[0]===4)__tris+=n/3;return o.apply(this,a)}}}"""
MEASURE = open(__file__.replace('batalhaValdoria.py', 'desempenhoValdoria.py')).read().split('MEASURE = """')[1].split('"""')[0]
out = sys.argv[1]
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"])
    ctx = b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=1)
    ctx.add_init_script(HOOK + "localStorage.setItem('tres-coroas-carreira'," + json.dumps(json.dumps(CAREER)) + ");localStorage.setItem('tres-coroas-capitulo'," + json.dumps(json.dumps({"capitulo": 2, "reino": 0})) + ");")
    p = ctx.new_page(); p.set_default_timeout(600000)
    p.goto("http://127.0.0.1:5198/"); p.wait_for_function("!!window.inspectGame")
    p.evaluate("()=>{inspectGame.action('startHero');document.querySelector('#pause').click()}")
    p.wait_for_timeout(2000)
    res = {}
    for t in (90, 300, 560):
        c = p.evaluate(f"""()=>{{const a=inspectGame,s=a.state,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');h.hp=99999;
          while(s.time<{t}&&s.winner==null){{a.advance(5);h.hp=99999}}
          const me=s.units.filter(u=>u.team===s.player&&u.hp>0&&u.kind!=='w'&&u.kind!=='hero'&&u.tower==null);
          // ponto com mais soldados (dos dois lados) num raio de 30 m
          let best=null,bn=-1;for(const u of me){{const n=s.units.filter(q=>q.hp>0&&q.kind!=='w'&&Math.hypot(q.x-u.x,q.z-u.z)<30).length;if(n>bn){{bn=n;best=u}}}}const near=s.units.filter(q=>q.hp>0&&q.kind!=='w'&&q.tower==null&&Math.hypot(q.x-best.x,q.z-best.z)<30);best={{x:near.reduce((a,q)=>a+q.x,0)/near.length,z:near.reduce((a,q)=>a+q.z,0)/near.length}};
          Object.assign(h,{{x:best.x,z:best.z+18,prevX:best.x,prevZ:best.z+18,dest:null,wp:null}});a.advance(.25);
          return {{at:{{x:best.x,z:best.z}},n:bn,total:s.units.filter(u=>u.hp>0&&u.kind!=='w').length}}}}""")
        for zoom in (0.25, 0.6):
            r = p.evaluate(MEASURE, {"at": c["at"], "zoom": zoom})
            r.update(soldadosNaArea=c["n"], soldadosNoMapa=c["total"])
            res[f"batalha-{t}s-zoom{zoom}"] = r
            print(t, zoom, r, flush=True)
            p.wait_for_timeout(600)
            p.screenshot(path=f"{out}/batalha-{t}s-{zoom}.png")
    json.dump(res, open(f"{out}/batalha.json", "w"), indent=1)
    b.close()
