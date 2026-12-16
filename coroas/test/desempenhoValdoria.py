# 2.0 — Custo por quadro do Capítulo 2 (cidade + floresta) comparado à ilha.
# Mede no SwiftShader (CPU): serve para comparar cenas, não é o FPS do celular.
# Uso: servidor na porta 5198; python3 test/desempenhoValdoria.py [porta]
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
CAREER = {"versao": 1, "vitorias": 1, "partidas": 1,
          "campanha": {"regioes": ["coroas", "valdoria"], "vencidos": [0], "pendente": False, "revelada": True}}
HOOK = """{window.__calls=0;window.__tris=0;const P=WebGL2RenderingContext.prototype;
 for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){const o=P[k];P[k]=function(...a){__calls++;
  const n=(k.startsWith('drawArrays')?a[2]:a[1])*(k.endsWith('Instanced')?a[a.length-1]:1);if(a[0]===4)__tris+=n/3;return o.apply(this,a)}}}"""
MEASURE = """(c)=>{const a=inspectGame,s=a.state,v=a.v,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');
 a.follow(false);v.panTo(c.at);v.rts.zoom=v.rts.zoomGoal=c.zoom;v.refresh(s);
 const gl=document.querySelector('#scene').getContext('webgl2'),px=new Uint8Array(4);const times=[],calls=[],tris=[];
 for(let i=0;i<40;i++){__calls=0;__tris=0;const t0=performance.now();v.draw(s,new Set([h.id]),null,1/60,(i%15)/60);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
  const dt=performance.now()-t0;if(i>=8){times.push(dt);calls.push(__calls);tris.push(__tris)}}
 const med=x=>x.sort((p,q)=>p-q)[x.length>>1];return {mediana_ms:+med(times).toFixed(1),chamadas:med(calls),triangulos:Math.round(med(tris))}}"""
res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    for chapter in (1, 2):
        ctx = b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=1)
        init = HOOK
        if chapter == 2:
            init += ("localStorage.setItem('tres-coroas-carreira'," + json.dumps(json.dumps(CAREER)) + ");"
                     "localStorage.setItem('tres-coroas-capitulo'," + json.dumps(json.dumps({"capitulo": 2, "reino": 0})) + ");")
        ctx.add_init_script(init)
        p = ctx.new_page()
        p.set_default_timeout(300000)
        p.goto(f"http://127.0.0.1:{port}/")
        p.wait_for_function("!!window.inspectGame")
        p.evaluate("()=>{inspectGame.action('startHero');document.querySelector('#pause').click()}")
        p.wait_for_timeout(2500)
        if chapter == 1:
            scenes = {"ilha-heroi": {"at": "hero", "zoom": 0}, "ilha-longe": {"at": "hero", "zoom": 1}}
        else:
            scenes = {
                "acampamento": {"at": "hero", "zoom": 0},
                "cidade-ao-longe": {"at": {"x": 0, "z": -40}, "zoom": 1},
                "portao": {"at": {"x": 0, "z": -70}, "zoom": 0.25},
                "palacio": {"at": {"x": 0, "z": -196}, "zoom": 0.4},
                "floresta": {"at": {"x": -200, "z": 120}, "zoom": 0.6},
            }
        for name, c in scenes.items():
            if c["at"] == "hero":
                c["at"] = p.evaluate("()=>{const s=inspectGame.state,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');return {x:h.x,z:h.z}}")
            if chapter == 2 and name != "acampamento":
                # O herói vai junto para a área ficar visível (névoa).
                p.evaluate("(c)=>{const s=inspectGame.state,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');Object.assign(h,{x:c.x,z:c.z+20,prevX:c.x,prevZ:c.z+20,dest:null,wp:null,hp:99999});s.units.forEach(u=>{if(u.team!==s.player)u.stun=99});inspectGame.advance(.25)}", c["at"])
            res[name] = p.evaluate(MEASURE, c)
            print(name, res[name], flush=True)
        ctx.close()
    b.close()
Path("verificacao/desempenho/valdoria.json").write_text(json.dumps(res, indent=1, ensure_ascii=False))
