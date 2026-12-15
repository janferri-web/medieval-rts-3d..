from pathlib import Path
from base64 import b64decode
from playwright.sync_api import sync_playwright
out=Path("verificacao/ginga");out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':768,'height':384},has_touch=True,is_mobile=True)
 errors=[]
 def error(e):
  errors.append(str(e));print('ERROR',str(e)[:300],flush=True)
 p.on('pageerror',error)
 p.on('console',lambda m:error(m.text) if m.type=='error' else None)
 p.set_default_timeout(150000)
 p.goto('http://localhost:5196/')
 def run(code):
  return p.evaluate('async()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");'+code+'}')
 p.wait_for_selector('[data-act=startHero]')
 run("a.action('startHero');document.querySelector('#pause').click()")
 assert "Ataques bloqueados" not in p.locator('#goal').inner_text()
 assert p.locator('#pilot .strike span').inner_text()=='Atacar'
 print('ataque liberado')
 script="""const game=await import('/src/game.js');
 s.time=190;
 s.teams.forEach(team=>team.auto=false);
 const hs=s.units.filter(u=>u.kind==="hero")
 s.units=hs;
 hs.forEach((u,i)=>Object.assign(u,{x:[-5,0,5][i],z:46,angle:.32,mode:'idle',prevX:[-5,0,5][i],prevZ:46}));
 v.panTo(hs[1]);v.rts.zoom=v.rts.zoomGoal=0;v.rts.tilt=v.rts.tiltGoal=-18;
 v.refresh(s);
 const draw=(time,dt)=>{v.draw(s,new Set([h.id]),null,dt,time);
 return hs.map(u=>{const actor=v.actors.get(u.id);if(!actor||!actor.root.visible)throw Error('faltou ator '+u.team);
 for(const b of actor.inst.bones.values())if(!b.matrixWorld.elements.every(Number.isFinite))throw Error('pose inválida')
 return actor.currentName})};
 draw(0,.01);
 const names=[],frames=[];
 const snap=()=>frames.push(document.querySelector('#scene').toDataURL('image/png').split(',')[1]);
 for(let i=0;i<3;i++){
 for(const u of hs)Object.assign(u,{mode:'attack',hit:s.time,contact:s.time+.375,swing:i+1});
 names.push(draw(.21,.16));draw(.345,.135);draw(.375,.03);snap();
 s.time+=1.25;
 }
 for(const u of hs)Object.assign(u,{guard:s.time+3,mode:'idle'});
 names.push(draw(0,.16));
 for(const u of hs)Object.assign(u,{block:true,hurt:s.time});
 names.push(draw(.13,.13));snap();
 s.time+=.75;
 const turns=[];
 for(const u of hs){
   s.player=u.team;
   for(const f of s.teams) f.heroMode=f.id===s.player;
   u.mode='walk';u.runSpeed=7.8;u.angle=0;
   draw(.12,.12);
   const actor=v.actors.get(u.id);
   if(actor.currentName!=='~loco'||!actor.blend.acts.has('crownRun'))throw Error('sem corrida');
   snap();
   u.angle=1.57;draw(.16,.04);
   turns.push([u.team,actor.torso.roll,actor.torso.yaw,actor.locoPhase]);
   const chest=actor.inst.bones.get('chest'),q=chest.quaternion.clone();
   const yaw=actor.root.rotation.y;
   draw(.16,0);draw(.16,0);
   if(yaw!==actor.root.rotation.y)throw Error('pausa altera ângulo');
   if(q.angleTo(chest.quaternion)>.0001)throw Error('pausa altera pose');
   u.mode='idle';s.time+=.25;
 }
 s.player=h.team;s.teams.forEach(f=>f.heroMode=f.id===s.player);
 hs[1].x=10;hs[2].x=15;v.panTo(h);
 let acc=0,positions=[]
 for(let i=0;i<5;i++){
 acc=game.advanceFrame(a.w,s,acc,1/60,{x:1,z:0});draw(acc,1/60);
 const actor=v.actors.get(h.id);
 positions.push([h.x,actor.root.position.x,actor.updateInterval,actor.locoPhase]);
 }
 return {names,positions,frames,turns};"""
 result=run(script)
 for i,frame in enumerate(result.pop("frames")):
  (out/("pose%d.png"%i)).write_bytes(b64decode(frame))
 print(result)
 assert result['names']==[[clip]*3 for clip in ['crownCut1','crownCut2','crownCut3','swBlock','crownParry']]
 assert all(abs(x-y)<.001 and t==0 and ph>=0 for x,y,t,ph in result['positions'])
 assert all(r<0 and y>0 and phase>0 for i,r,y,phase in result["turns"])
 assert not errors
 print('clipes e posição renderizada OK')
 b.close()
