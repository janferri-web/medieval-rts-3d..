# Custo por quadro na mesma cena: python perf.py PORT -> json
import sys, json
from playwright.sync_api import sync_playwright
port=sys.argv[1]
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
  p=b.new_page(viewport={'width':844,'height':390},device_scale_factor=1)
  p.set_default_timeout(300000)
  p.add_init_script("""{let s=20261215;Math.random=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
   window.__calls=0;window.__tris=0;const P=WebGL2RenderingContext.prototype;
   for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){const o=P[k];P[k]=function(...a){__calls++;return o.apply(this,a)}}}""")
  p.goto(f"http://localhost:{port}/"); p.wait_for_function("!!window.inspectGame")
  def run(code):
    return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
  run("a.action('realm-2');a.action('startHero');document.querySelector('#pause').click()")
  p.wait_for_timeout(3000)
  scenes={
   'estrada':"Object.assign(h,{x:0,z:43});return h",
   'cerco':"const b=s.sites.find(b=>b.type==='salao'&&b.team===1);const n=s.units.find(u=>u.kind==='hero'&&u.team===1);Object.assign(h,{x:b.gate.x,z:b.gate.z+5});if(n)Object.assign(n,{x:b.gate.x,z:b.gate.z+2,stun:300});s.units.filter(u=>u.team===1&&u.kind!=='hero').slice(0,6).forEach((u,j)=>Object.assign(u,{kind:'sw',x:b.gate.x-3+j,z:b.gate.z+1,stun:300}));return {x:(h.x+b.x)/2,z:(h.z+b.z)/2}",
  }
  res={}
  for name,code in scenes.items():
    res[name]=p.evaluate("""(code)=>{const a=inspectGame,s=a.state,v=a.v,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');s.teams.forEach(t=>t.auto=false);
      const c=new Function('a','s','v','h',code)(a,s,v,h);a.advance(.25);v.refresh(s);
      const gl=document.querySelector('#scene').getContext('webgl2'),px=new Uint8Array(4);
      const times=[],calls=[];
      for(let i=0;i<45;i++){v.panTo(c);__calls=0;const t0=performance.now();v.draw(s,new Set([h.id]),null,1/60,(i%15)/60);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const dt=performance.now()-t0;if(i>=5){times.push(dt);calls.push(__calls)}}
      times.sort((a,b)=>a-b);calls.sort((a,b)=>a-b);
      return {mediana_ms:+times[times.length>>1].toFixed(1),p95_ms:+times[Math.floor(times.length*.95)].toFixed(1),chamadas:calls[calls.length>>1]}}""",code)
  print(json.dumps(res))
  b.close()
