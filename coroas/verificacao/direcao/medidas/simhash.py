# Simulação idêntica: python simhash.py PORT -> hashes do estado após N passos
import sys, json
from playwright.sync_api import sync_playwright
port=sys.argv[1]
out={}
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
  for seed in [11, 20261215, 777]:
    for mode in ['classico','heroi']:
      for realm in [0,2]:
        p=b.new_page(viewport={'width':844,'height':390})
        p.set_default_timeout(300000)
        p.add_init_script("{let s=%d;Math.random=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}"%seed)
        p.goto(f"http://localhost:{port}/"); p.wait_for_function("!!window.inspectGame")
        r=p.evaluate("""([mode,realm,seed])=>{const a=inspectGame;a.action('realm-'+realm);const R=Math.random;Math.random=()=>(seed%9999)/9999;a.action(mode==='heroi'?'startHero':'start');Math.random=R;
          const s=a.state;document.querySelector('#pause')?.click();s.teams.forEach(t=>t.auto=true);
          for(let i=0;i<8;i++)a.advance(15);
          const seen=new WeakSet();const j=JSON.stringify(s,(k,v)=>{if(typeof v==='function')return undefined;if(v&&typeof v==='object'){if(seen.has(v))return '#';seen.add(v)}return typeof v==='number'?Math.round(v*1e6)/1e6:v});
          let h=0;for(let i=0;i<j.length;i++)h=(h*31+j.charCodeAt(i))|0;
          return [h,j.length,s.seed,Math.round(s.time),s.units.length,s.teams.map(t=>t.stock.map(Math.round).join('/')).join(' ')]}""",[mode,realm,seed])
        out[f"{seed}-{mode}-{realm}"]=r
        p.close()
  b.close()
print(json.dumps(out))
