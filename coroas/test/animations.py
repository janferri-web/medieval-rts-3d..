def frame():
 p.evaluate("new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res(true))))")
frame()
run("""s.teams.forEach(f=>f.auto=false);act("idle");act("task-madeira")""")
for site,clip in [(13,'chop'),(11,'mine'),(12,'reap'),(10,'mine')]:
 run(f"""const b=s.sites[{site}];act("crew-"+s.units[0].job);act("task-"+b.type);
 for(let i=0;i<720&&!s.units.slice(0,10).some(u=>u.mode===b.type);i++)a.advance(.25);
 v.panTo(b);return [b.type,s.time]""")
 frame()
 run("""const clips=Array.from(v.actors.values()).filter(u=>u.root.visible).map(u=>u.currentName);if(!clips.includes('"""+clip+"""'))throw Error('clipe ausente '+clips);return clips""")
run("""act('crew-10');act('build-casa');act('confirmPlot');const b=s.sites[3];for(let i=0;i<700&&!s.units.some(u=>u.mode==="build");i++)a.advance(.25);v.panTo(b);return [b.started,b.progress]""")
frame()
run("""return Array.from(v.actors.values()).filter(u=>u.root.visible).map(u=>u.currentName)""")
run("""s.time=360;act('close');for(let f=0;f<3;f++)for(let i=0;i<4;i++){
const u=s.units[f*10+i];u.kind=['lc','hc','ha','hero'][i];u.hp=statsFor(i);u.x=f*10-13+(i%2)*4;u.z=i<2?3:-2;u.angle=0;u.mode='idle';u.wp=null;u.job=null;u.bag=null;u.dest=null}
function statsFor(i){return [142,218,103,290][i]}
v.panTo({x:0,z:1});v.rts.zoom=v.rts.zoomGoal=0;v.rts.tilt=v.rts.tiltGoal=-18""")
frame()
shot('realm-armies')
run("""for(let f=0;f<2;f++)for(let i=0;i<7;i++){
const u=s.units[f*10+i];u.kind=['lc','hc','hero','sw','sp','ar','ha'][i];u.hp=100;u.x=i*4-12;u.z=(f===0?1:-1)*(i>=5?6:1.5);u.angle=f?0:Math.PI;u.mode='idle';u.wp=null;u.job=null;u.bag=null;u.dest=null}
s.units.filter(u=>u.team===2).forEach(u=>Object.assign(u,w.towns[2]));a.advance(.25)""")
for i in range(5):
 frame()
 run("""return Array.from(v.actors).filter(([k,u])=>k<=7).map(([k,u])=>[k,u.currentName,Math.round(u.current.time*100)/100,u.root.matrixWorld.elements.every(Number.isFinite)])""")
 if i==2:shot('battle-final')
 run("a.advance(.25)")
