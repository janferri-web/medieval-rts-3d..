# Custo por quadro (desenho + simulação) com exército grande e Varkor: python perf2.py PORT ROTULO -> json
import sys, json
from playwright.sync_api import sync_playwright
port, label, extra = sys.argv[1], sys.argv[2], sys.argv[3]
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
  out={'versao':label}
  for vp in [{'width':844,'height':390}]:
    p=b.new_page(viewport=vp,device_scale_factor=1)
    p.set_default_timeout(300000)
    p.add_init_script("""{let s=20261215;Math.random=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
     window.__calls=0;const P=WebGL2RenderingContext.prototype;
     for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){const o=P[k];P[k]=function(...a){__calls++;return o.apply(this,a)}}}""")
    p.goto(f"http://127.0.0.1:{port}/"); p.wait_for_function("!!window.inspectGame")
    p.evaluate("()=>{inspectGame.action('realm-0');inspectGame.action('startHero')}")
    p.wait_for_timeout(2500)
    p.evaluate("()=>{const b=document.querySelector('#pause');if(b)b.click()}")
    p.wait_for_timeout(500)
    setup = p.evaluate("""(EXTRA)=>{const a=inspectGame,s=a.state;
      const e=s.events.find(e=>e.index===6); e.spawn=s.time-0.25;
      a.advance(.5);
      const g=e.guard; if(g) g.hp=60000; const h=s.units.find(u=>u.team===s.player&&u.kind==='hero');
      Object.assign(h,{x:e.x+12,z:e.z});
      let id=Math.max(...s.units.map(u=>u.id))+1;
      const tpl=[0,1,2].map(t=>s.units.find(u=>u.team===t&&u.kind!=='hero'&&u.kind!=='w')||s.units.find(u=>u.team===t&&u.kind!=='hero'));
      const add=[];
      for(let t=0;t<3;t++)for(let j=0;j<EXTRA;j++){const u=structuredClone(tpl[t]);const ang=(t*2.1)+(j%10)*0.07, r=8+Math.floor(j/10)*2.5;
        Object.assign(u,{id:id++,kind:['sw','sp','ar','hc'][j%4],x:e.x+Math.cos(ang)*r,z:e.z+Math.sin(ang)*r,dest:null,hp:u.max||u.hp||100});add.push(u)}
      s.units.push(...add);
      return {unidades:s.units.length,varkor:!!g,hp:g&&g.hp}}""", int(extra))
    # mede passos de simulação reais (com combate em torno de Varkor) e quadros desenhados
    res=p.evaluate("""()=>{const a=inspectGame,s=a.state,v=a.v,h=s.units.find(u=>u.team===s.player&&u.kind==='hero');
      const e=s.events.find(e=>e.index===6);const c={x:e.x,z:e.z};
      const gl=document.querySelector('#scene').getContext('webgl2'),px=new Uint8Array(4);
      const sim=[],frame=[],calls=[];
      for(let i=0;i<30;i++){const t0=performance.now();a.advance(.25);const t1=performance.now();
        v.panTo(c);__calls=0;v.draw(s,new Set([h.id]),null,1/60,(i%15)/60);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const t2=performance.now();
        if(i>=10){sim.push(t1-t0);frame.push(t2-t1);calls.push(__calls)}}
      const q=(x,k)=>{x=[...x].sort((a,b)=>a-b);return +x[Math.min(x.length-1,Math.floor(x.length*k))].toFixed(2)};
      return {simMed_ms:q(sim,.5),simP95_ms:q(sim,.95),quadroMed_ms:q(frame,.5),quadroP95_ms:q(frame,.95),chamadasMed:q(calls,.5),vivos:s.units.filter(u=>u.hp>0).length,varkorHp:e.guard&&Math.round(e.guard.hp)}}""")
    out[f"{vp['width']}x{vp['height']}"]={**setup,**res}
    p.close()
  b.close()
print(json.dumps(out,ensure_ascii=False))
