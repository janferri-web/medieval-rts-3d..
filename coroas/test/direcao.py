# Direção visual: cenas de referência com a câmera padrão, HUD inteiro e medições.
# Uso: python test/direcao.py <rotulo> [largura altura]
import sys, json, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
label = sys.argv[1] if len(sys.argv) > 1 else "antes"
W, H = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (844, 390)
PORT = int(sys.argv[4]) if len(sys.argv) > 4 else 5198
# Mesma semente em todas as execuções: Math.random determinístico antes do jogo carregar.
SEED = "(()=>{let x=20261215;Math.random=()=>((x=(1664525*x+1013904223)>>>0)/4294967296)})()"
out = Path("verificacao/direcao") / label
out.mkdir(parents=True, exist_ok=True)
SETUP = """
Object.assign(h,{x:0,z:43,angle:0,rank:1,xp:50,level:5,hp:h.hp});f.heroXP=50;
s.teams.forEach(t=>t.auto=false);
const mine=s.units.filter(u=>u.team===f.id&&u.kind==='w').slice(0,6);
mine.forEach((u,j)=>Object.assign(u,{kind:['sw','sp','ar','sw','sp','ar'][j],x:-3+2.4*(j%3),z:40.5-1.8*Math.floor(j/3),angle:0,mode:'idle',escort:h.id}));
const foes=s.units.filter(u=>u.team!==f.id&&u.kind==='w').slice(0,10);
foes.forEach((u,j)=>Object.assign(u,{kind:['sw','sp','ar','sw','sw','sp','ar','sw','sp','sw'][j],hp:300,x:-6+1.4*j,z:48.5+1.3*(j%3),angle:Math.PI,mode:'idle'}));
v.panTo(h);a.advance(.5);v.refresh(s);
"""
MEASURE = """
const actor=v.actors.get(h.id);actor.root.updateMatrixWorld(true);
const head=actor.inst.bones.get('head').getWorldPosition(new v.focus.constructor());
const feet=actor.root.getWorldPosition(new v.focus.constructor());
const cam=v.rts.camera;
const top=head.clone();top.y+=0.16*1.98*1.15;
const P=(p)=>{const n=p.clone().project(cam);return [(n.x+1)*innerWidth/2,(1-n.y)*innerHeight/2]};
const a1=P(top),b1=P(feet);
const nominal=feet.clone();nominal.y+=1.8*1.98*1.15;const n1=P(nominal);
// alcance de 24 m nas quatro direções da tela (de baixo para cima etc.)
const reach={};
for(const [k,dx,dz] of [['norte',0,-24],['sul',0,24],['leste',24,0],['oeste',-24,0]]){
  const q={x:h.x+dx,z:h.z+dz};const p=v.project(q);reach[k]=[Math.round(p.x),Math.round(p.z),p.visible];
}
return {heroPx:Math.round(Math.hypot(a1[0]-b1[0],a1[1]-b1[1])*10)/10,nominalPx:Math.round(Math.hypot(n1[0]-b1[0],n1[1]-b1[1])*10)/10,feet:b1.map(Math.round),
  dist:+v.rts.distance.toFixed(1),pitch:+(v.rts.pitchFor(v.rts.zoom)*180/Math.PI).toFixed(1),fov:cam.fov,zoom:v.rts.zoom,reach};
"""
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
    p = b.new_page(viewport={'width': W, 'height': H}, has_touch=True, is_mobile=True)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda e: errors.append(e.text) if e.type == "error" else None)
    p.set_default_timeout(240000)
    p.add_init_script(SEED)
    p.goto(f"http://localhost:{PORT}/")
    p.wait_for_function("!!window.inspectGame")
    def run(code):
        return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");' + code + '}')
    report = {}
    for i in [0, 1, 2]:
        run(f"a.action('realm-{i}');a.action('startHero');document.querySelector('#pause').click()")
        run("a.advance(.25);v.refresh(s);v.draw(s,new Set(),null,.016,0)")
        p.wait_for_timeout(300)
        p.screenshot(path=str(out / f"{i}-inicio.png"))
        run(SETUP)
        for k in range(5):
            run("v.rts.update(.05,false);v.draw(s,new Set(),null,.05,%f)" % (k * 0.05))
        p.wait_for_timeout(200)
        p.screenshot(path=str(out / f"{i}-grupo.png"))
        report[i] = run(MEASURE)
        print(i, json.dumps(report[i]))
    (out / "medidas.json").write_text(json.dumps(report, indent=1))
    print("erros", errors[:5])
    b.close()
