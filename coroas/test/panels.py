run("""s.teams.forEach(f=>f.auto=false);s.sites.forEach(b=>b.ready=true);s.time=190;v.refresh(s);window.ev=[];for(let type of ['pointerdown','pointerup','click'])window.addEventListener(type,e=>window.ev.push([type,e.target.id,e.clientX,e.clientY]),true);""")
def frame():
 p.evaluate("new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res(true))))")
frame()
for i in [0,1,2,3,9,10,11,12,13,14]:
 run(f"act('close');v.panTo(s.sites[{i}]);window.ev=[]")
 frame()
 run(f"const b=s.sites[{i}];return [b.type,v.focus.toArray(),v.hitSite(460,260),v.pick(460,260),document.elementFromPoint(460,260).id]")
 p.mouse.click(460,260)
 run("return [window.ev,panel.innerText.slice(0,64),panel.querySelector('img:not(.insignia)')?.naturalWidth]")
 if i==2: shot('stable-final')
